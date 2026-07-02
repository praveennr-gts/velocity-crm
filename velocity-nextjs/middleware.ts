// Middleware — JWT auth guard + route permission map.
// Uses our Velocity JWT (stored by NextAuth) — no FedAuth dependency.

import { getToken } from "next-auth/jwt";
import { NextRequest, NextResponse } from "next/server";

const secret = process.env.NEXTAUTH_SECRET;

// Public routes — no auth required. Always allowed through.
const PUBLIC_PREFIXES = [
    "/login",
    "/invite",
    "/forgot-password",
    "/reset-password",
    "/verify-email",
];

// Routes that require a specific JWT permission key.
// Authenticated users without the permission are redirected to /access-denied.
// Extend this as new permissions are seeded in public.permissions.
const PERMISSION_ROUTES: Array<{ prefix: string; permission: string }> = [
    // { prefix: "/admin", permission: "manage-org-settings" },
];

// Routes blocked for agent role (not broker-level access).
const AGENT_BLOCKED: string[] = [
    "/agentmanager",
    "/teamsmanager",
    "/officemanager",
    "/mlsintegration",
    "/mlsdashboard",
    "/enterlisting",
    "/inactivelistingmanager",
    "/websites",
    "/website",
    "/company",
];

// Routes restricted to org admins (roles owner/admin). Mirrors the .NET
// "RequireAdmin" policy that guards the underlying user-management mutations,
// so managers/agents are redirected before the page renders. Migrate to a
// PERMISSION_ROUTES entry (e.g. "manage-users") once that key is seeded.
const ADMIN_ROLES = ["owner", "admin"];
const ADMIN_ONLY: string[] = [
    "/usermanagement",
];

export async function middleware(req: NextRequest) {
    const { pathname } = req.nextUrl;
    const lower = pathname.toLowerCase();

    // 1. Public routes — allow unconditionally.
    if (PUBLIC_PREFIXES.some(p => lower.startsWith(p))) {
        const token = await getToken({ req, secret });
        // Redirect already-authenticated users away from login.
        if (lower.startsWith("/login") && token?.sub) {
            const dest = (token as any).platformRole === "mls_coordinator"
                ? "/mlsintegration"
                : "/dashboard";
            return NextResponse.redirect(new URL(dest, req.url));
        }
        return NextResponse.next();
    }

    // 2. Require authentication for all other matched routes.
    const token = await getToken({ req, secret });
    const callback = encodeURIComponent(pathname + req.nextUrl.search);

    if (!token?.sub) {
        return NextResponse.redirect(new URL(`/login?callback=${callback}`, req.url));
    }

    const platformRole = (token as any).platformRole as string | undefined;
    const role         = (token as any).role         as string | undefined;
    const permissions  = (token as any).permissions  as string[] | undefined ?? [];

    // 3. MLS coordinator — confined to /mlsintegration.
    if (platformRole === "mls_coordinator" && !pathname.startsWith("/mlsintegration")) {
        return NextResponse.redirect(new URL("/mlsintegration", req.url));
    }

    // 4. Agent role — block broker-only routes.
    if (role === "agent" && AGENT_BLOCKED.some(p => pathname.startsWith(p))) {
        return NextResponse.redirect(new URL("/access-denied", req.url));
    }

    // 4b. Admin-only routes — restrict to owner/admin (mirrors RequireAdmin).
    if (ADMIN_ONLY.some(p => pathname.startsWith(p)) && !ADMIN_ROLES.includes(role ?? "")) {
        return NextResponse.redirect(new URL("/access-denied", req.url));
    }

    // 5. Permission-gated routes — check JWT permissions array.
    for (const { prefix, permission } of PERMISSION_ROUTES) {
        if (pathname.startsWith(prefix) && !permissions.includes(permission)) {
            return NextResponse.redirect(new URL("/access-denied", req.url));
        }
    }

    return NextResponse.next();
}

export const config = {
    matcher: [
        // Public — explicitly matched so login-redirect works for authenticated users.
        "/login",
        "/invite/:path*",
        "/forgot-password",
        "/reset-password",
        "/verify-email",
        // Protected — require authentication.
        "/",
        "/dashboard/:path*",
        "/contacts/:path*",
        "/marketing/:path*",
        "/websites/:path*",
        "/company/:path*",
        "/agentmanager/:path*",
        "/officemanager/:path*",
        "/teamsmanager/:path*",
        "/mlsintegration/:path*",
        "/mylistingmanagernew/:path*",
        "/listings/:path*",
        "/enterlisting/:path*",
        "/inactivelistingmanager/:path*",
        "/mlsdashboard/:path*",
        "/usermanagement/:path*",
        "/myaccount/:path*",
        "/help/:path*",
        "/supportservice/:path*",
        "/website/:path*",
        "/access-denied",
    ],
};
