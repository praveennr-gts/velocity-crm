// Authentication via our Velocity backend (JWT).
// Supports two flows:
//   1. Normal login: email + password → POST /api/auth/login
//   2. Token handoff: username='__token__', password=existingJWT
//      Used when the user is already logged into the Vite CRM app — reads
//      their JWT from localStorage and exchanges it for a NextAuth session
//      without requiring a second login.

export const UserAuth = async (email?: string, password?: string) => {
    try {
        if (!email || !password) return { token: null, user: null };

        const endpoint = process.env.VELOCITY_API_ENDPOINT;
        if (!endpoint) throw new Error("VELOCITY_API_ENDPOINT not configured");

        // Token handoff flow: an existing Velocity JWT is passed as the password.
        // We call POST /api/auth/reissue to exchange it for a fresh token pair that
        // reflects current DB values (e.g. id_app_user populated after a migration).
        // Reusing the old token is wrong — it carries stale claims forever.
        if (email === "__token__") {
            const reissueRes = await fetch(`${endpoint}/api/auth/reissue`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${password}`,
                },
                cache: "no-store",
            });

            if (!reissueRes.ok) return { token: null, user: null };

            const tokens = await reissueRes.json() as {
                accessToken: string; refreshToken: string;
                accessTokenExpiresAt: string; refreshTokenExpiresAt: string;
            };
            const accessToken = tokens.accessToken;
            if (!accessToken) return { token: null, user: null };

            const meRes = await fetch(`${endpoint}/api/auth/me`, {
                method:  "GET",
                headers: { "Authorization": `Bearer ${accessToken}` },
                cache:   "no-store",
            });

            if (!meRes.ok) return { token: null, user: null };

            const user = await meRes.json() as {
                id: string; name: string; email: string; orgId: string; role: string;
                userType?: string; permissions: string[];
                platformRole?: string; canImpersonate?: boolean;
                idWebsite?: number; idAccountGroup?: number; idAccount?: number;
                idAppUser?: number; authenticationToken?: string; idAppUserContext?: number;
                idAgent?: string; accountHierarchy?: string;
            };

            return {
                token:                accessToken,
                refreshToken:         tokens.refreshToken,
                accessTokenExpiresAt: tokens.accessTokenExpiresAt,
                user,
            };
        }

        // Normal login flow — .NET returns TokenPair { accessToken, refreshToken }
        const loginRes = await fetch(`${endpoint}/api/auth/login`, {
            method:  "POST",
            headers: { "Content-Type": "application/json" },
            body:    JSON.stringify({ email, password }),
            cache:   "no-store",
        });

        if (!loginRes.ok) return { token: null, user: null };

        const tokens = await loginRes.json() as {
            accessToken: string; refreshToken: string;
            accessTokenExpiresAt: string; refreshTokenExpiresAt: string;
        };
        const accessToken = tokens.accessToken;
        if (!accessToken) return { token: null, user: null };

        // Fetch user identity from /api/auth/me using the access token.
        const meRes = await fetch(`${endpoint}/api/auth/me`, {
            method:  "GET",
            headers: { "Authorization": `Bearer ${accessToken}` },
            cache:   "no-store",
        });

        if (!meRes.ok) return { token: null, user: null };

        const user = await meRes.json() as {
            id: string; name: string; email: string; orgId: string; role: string;
            permissions: string[];
            platformRole?: string; canImpersonate?: boolean;
            idWebsite?: number; idAccountGroup?: number; idAccount?: number;
            idAppUser?: number; authenticationToken?: string; idAppUserContext?: number;
            idAgent?: string; accountHierarchy?: string;
        };

        return {
            token:                accessToken,
            refreshToken:         tokens.refreshToken,
            accessTokenExpiresAt: tokens.accessTokenExpiresAt,
            user,
        };
    } catch (error) {
        console.error("UserAuth error:", error);
        return { token: null, user: null };
    }
};

export const UserSignOut = async (): Promise<{ success: boolean }> => {
    return { success: true };
};
