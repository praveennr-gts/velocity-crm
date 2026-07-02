// NextAuth configuration — uses our Velocity JWT system.
// Single login for all modules (Velocity CRM + migrated modules).
// Implements silent token refresh: when the access token is within
// 5 minutes of expiry, the jwt callback exchanges the refresh token
// for a new pair via POST /api/auth/refresh.

import { getServerSession, type NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { UserAuth } from "@/services/UserAuth";

// Parse the payload of a Velocity-issued JWT without verifying the signature.
// Used only to read identity claims from freshly-issued access tokens in the
// refresh path — the .NET API already validated the token before issuing it.
// Returns Record<string, unknown> because multi-value claims (e.g. "permission")
// are serialized as arrays.
function parseJwtPayload(token: string): Record<string, unknown> {
    try {
        const payload = token.split(".")[1];
        if (!payload) return {};
        const json = Buffer.from(payload, "base64url").toString("utf-8");
        return JSON.parse(json) as Record<string, unknown>;
    } catch {
        return {};
    }
}

// Extract the "permission" multi-value claim from a parsed JWT payload.
// ASP.NET Core serializes multiple same-type claims as a JSON array.
function parsePermissions(claims: Record<string, unknown>): string[] {
    const v = claims["permission"];
    if (Array.isArray(v)) return v.filter((x): x is string => typeof x === "string");
    if (typeof v === "string") return [v];
    return [];
}

const SESSION_MAX_AGE = 7 * 24 * 60 * 60; // 7 days
const REFRESH_BUFFER  = 5 * 60;            // refresh when <5 min left

interface RefreshData { accessToken: string; refreshToken: string; accessTokenExpiresAt: string; }
type RefreshResult =
    | { ok: true; data: RefreshData }
    | { ok: false; transient: boolean };

// Returns ok+data on success. On failure, `transient` distinguishes a
// recoverable backend hiccup (fetch threw / 5xx / 429 — e.g. the dev SSH
// tunnel or VPN blipped) from a genuine rejection (4xx — the refresh token is
// actually invalid). Transient failures must NOT drop the session, or a momentary
// network blip logs the user out and unmounts the auth-gated UI (the whole nav
// header). The bare `fetch` here previously threw on a network error, which
// surfaced as a NextAuth JWT_SESSION_ERROR and killed the session.
async function refreshAccessToken(refreshToken: string): Promise<RefreshResult> {
    const endpoint = process.env.VELOCITY_API_ENDPOINT;
    try {
        const res = await fetch(`${endpoint}/api/auth/refresh`, {
            method:  "POST",
            headers: { "Content-Type": "application/json" },
            body:    JSON.stringify({ refreshToken }),
            cache:   "no-store",
        });
        if (res.ok) return { ok: true, data: (await res.json()) as RefreshData };
        // 5xx / 429 = backend temporarily unhappy → transient. 4xx (esp. 401) =
        // the refresh token is rejected → terminal, force re-login.
        return { ok: false, transient: res.status >= 500 || res.status === 429 };
    } catch {
        // fetch threw → backend unreachable (tunnel/VPN blip). Recoverable.
        return { ok: false, transient: true };
    }
}

const options: NextAuthOptions = {
    providers: [
        CredentialsProvider({
            name: "Credentials",
            credentials: {
                username: { label: "Email",    type: "text",     placeholder: "Email" },
                password: { label: "Password", type: "password", placeholder: "Password" },
            },
            async authorize(credentials) {
                const result = await UserAuth(
                    credentials?.username,
                    credentials?.password,
                );

                if (!result.token || !result.user) return null;

                return {
                    id:                   result.user.id,
                    name:                 result.user.name,
                    email:                result.user.email,
                    token:                result.token,
                    orgId:                result.user.orgId,
                    role:                 result.user.role,
                    userType:             result.user.userType ?? "agent",
                    idWebsite:            result.user.idWebsite,
                    idAccountGroup:       result.user.idAccountGroup,
                    idAccount:            result.user.idAccount,
                    idAppUser:            result.user.idAppUser,
                    authenticationToken:  result.user.authenticationToken,
                    idAppUserContext:     result.user.idAppUserContext,
                    idAgent:              result.user.idAgent,
                    accountHierarchy:     result.user.accountHierarchy,
                    platformRole:         result.user.platformRole,
                    permissions:          result.user.permissions ?? [],
                    refreshToken:         (result as any).refreshToken ?? "",
                    accessTokenExpiresAt: (result as any).accessTokenExpiresAt ?? "",
                };
            },
        }),
    ],

    session: {
        strategy: "jwt",
        maxAge:   SESSION_MAX_AGE,
    },

    callbacks: {
        async jwt({ token, user }) {
            // First sign-in — persist everything from authorize().
            if (user) {
                token.accessToken         = (user as any).token;
                token.refreshToken        = (user as any).refreshToken;
                token.accessTokenExpiry   = (user as any).accessTokenExpiresAt
                    ? Math.floor(new Date((user as any).accessTokenExpiresAt).getTime() / 1000)
                    : 0;
                token.orgId               = (user as any).orgId;
                token.role                = (user as any).role;
                token.userType            = (user as any).userType ?? "agent";
                token.idWebsite           = (user as any).idWebsite;
                token.idAccountGroup      = (user as any).idAccountGroup;
                token.idAccount           = (user as any).idAccount;
                token.idAppUser           = (user as any).idAppUser;
                token.authenticationToken = (user as any).authenticationToken;
                token.idAppUserContext    = (user as any).idAppUserContext;
                token.idAgent             = (user as any).idAgent;
                token.accountHierarchy    = (user as any).accountHierarchy;
                token.platformRole        = (user as any).platformRole;
                token.permissions         = (user as any).permissions ?? [];
                return token;
            }

            // Subsequent calls — refresh if expiring within REFRESH_BUFFER seconds.
            const expiry = (token.accessTokenExpiry as number) ?? 0;
            const now    = Math.floor(Date.now() / 1000);
            if (expiry - now > REFRESH_BUFFER) return token;

            const refreshed = await refreshAccessToken(token.refreshToken as string);
            if (!refreshed.ok) {
                if (refreshed.transient) {
                    // Backend momentarily unreachable (tunnel/VPN blip). Keep the
                    // current session and retry on the next callback — do NOT force
                    // logout, which would unmount the auth-gated UI on a transient
                    // error. The access token may be briefly stale; the API client's
                    // own 401 handler covers the rare case it's actually expired.
                    return token;
                }
                // Genuine rejection — refresh token invalid/expired. Force re-login.
                return { ...token, accessToken: null, error: "RefreshTokenExpired" };
            }

            // Parse the new access token so identity claims (idAppUser, etc.) stay
            // in sync with the DB — important after data migrations or account updates.
            const claims = parseJwtPayload(refreshed.data.accessToken);
            const toInt  = (v: string | undefined, fallback: number | unknown) =>
                v != null ? (parseInt(v, 10) || 0) || (fallback ?? 0) : fallback;

            return {
                ...token,
                accessToken:       refreshed.data.accessToken,
                refreshToken:      refreshed.data.refreshToken,
                accessTokenExpiry: Math.floor(
                    new Date(refreshed.data.accessTokenExpiresAt).getTime() / 1000
                ),
                error:                undefined,
                orgId:              claims.org_id             ?? token.orgId,
                idAppUser:          toInt(claims.id_app_user,          token.idAppUser),
                idWebsite:          toInt(claims.id_website,           token.idWebsite),
                idAccountGroup:     toInt(claims.id_account_group,     token.idAccountGroup),
                idAccount:          toInt(claims.id_account,           token.idAccount),
                idAppUserContext:   toInt(claims.id_app_user_context,  token.idAppUserContext),
                authenticationToken: claims.authentication_token ?? token.authenticationToken,
                idAgent:             claims.id_agent             ?? token.idAgent,
                accountHierarchy:    claims.account_hierarchy    ?? token.accountHierarchy,
                platformRole:        claims.platform_role        ?? token.platformRole,
                permissions:         parsePermissions(claims),
                userType:            claims.user_type        ?? token.userType,
            };
        },

        async session({ session, token }) {
            (session.user as any).id                  = token.sub;
            (session.user as any).token               = token.accessToken;
            (session.user as any).orgId               = token.orgId;
            (session.user as any).role                = token.role;
            (session.user as any).userType            = token.userType ?? "agent";
            (session.user as any).idWebsite           = token.idWebsite;
            (session.user as any).idAccountGroup      = token.idAccountGroup;
            (session.user as any).idAccount           = token.idAccount;
            (session.user as any).idAppUser           = token.idAppUser;
            (session.user as any).authenticationToken = token.authenticationToken;
            (session.user as any).idAppUserContext    = token.idAppUserContext;
            (session.user as any).idAgent             = token.idAgent;
            (session.user as any).accountHierarchy    = token.accountHierarchy;
            (session.user as any).platformRole        = token.platformRole;
            (session.user as any).permissions         = token.permissions ?? [];
            (session as any).error                    = (token as any).error;
            return session;
        },
    },

    pages: {
        signIn: "/login",
    },
};

const getSession = () => getServerSession(options);

export { getSession, options };
