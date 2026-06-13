// NextAuth configuration — uses our Velocity JWT system.
// Single login for all modules (Velocity CRM + migrated modules).
// Implements silent token refresh: when the access token is within
// 5 minutes of expiry, the jwt callback exchanges the refresh token
// for a new pair via POST /api/auth/refresh.

import { getServerSession, type NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { UserAuth } from "@/services/UserAuth";

const SESSION_MAX_AGE = 7 * 24 * 60 * 60; // 7 days
const REFRESH_BUFFER  = 5 * 60;            // refresh when <5 min left

async function refreshAccessToken(refreshToken: string) {
    const endpoint = process.env.VELOCITY_API_ENDPOINT;
    const res = await fetch(`${endpoint}/api/auth/refresh`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ refreshToken }),
        cache:   "no-store",
    });
    if (!res.ok) return null;
    return res.json() as Promise<{
        accessToken: string; refreshToken: string; accessTokenExpiresAt: string;
    }>;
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
                    idWebsite:            result.user.idWebsite,
                    idAccountGroup:       result.user.idAccountGroup,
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
                token.idWebsite           = (user as any).idWebsite;
                token.idAccountGroup      = (user as any).idAccountGroup;
                return token;
            }

            // Subsequent calls — refresh if expiring within REFRESH_BUFFER seconds.
            const expiry = (token.accessTokenExpiry as number) ?? 0;
            const now    = Math.floor(Date.now() / 1000);
            if (expiry - now > REFRESH_BUFFER) return token;

            const refreshed = await refreshAccessToken(token.refreshToken as string);
            if (!refreshed) {
                // Refresh failed — force re-login by dropping tokens.
                return { ...token, accessToken: null, error: "RefreshTokenExpired" };
            }

            return {
                ...token,
                accessToken:       refreshed.accessToken,
                refreshToken:      refreshed.refreshToken,
                accessTokenExpiry: Math.floor(
                    new Date(refreshed.accessTokenExpiresAt).getTime() / 1000
                ),
            };
        },

        async session({ session, token }) {
            (session.user as any).id             = token.sub;
            (session.user as any).token          = token.accessToken;
            (session.user as any).orgId          = token.orgId;
            (session.user as any).role           = token.role;
            (session.user as any).idWebsite      = token.idWebsite;
            (session.user as any).idAccountGroup = token.idAccountGroup;
            (session as any).error               = (token as any).error;
            return session;
        },
    },

    pages: {
        signIn: "/Login",
    },
};

const getSession = () => getServerSession(options);

export { getSession, options };
