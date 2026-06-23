// Middleware — JWT auth guard for all migrated module pages.
// Uses our Velocity JWT (stored by NextAuth) — no FedAuth dependency.

import { getToken } from "next-auth/jwt";
import { NextRequest, NextResponse } from "next/server";

const secret = process.env.NEXTAUTH_SECRET;

export async function middleware(req: NextRequest) {
    const token = await getToken({ req, secret });
    const { pathname } = req.nextUrl;
    const callback = encodeURIComponent(pathname + req.nextUrl.search);

    // Allow login page through (case-insensitive); redirect authenticated users away from it.
    if (pathname.toLowerCase().startsWith("/login")) {
        if (token?.sub) {
            const dest = (token as any).platformRole === "mls_coordinator"
                ? "/mlsintegration"
                : "/dashboard";
            return NextResponse.redirect(new URL(dest, req.url));
        }
        return NextResponse.next();
    }

    // Coordinator must stay within /mlsintegration.
    if ((token as any)?.platformRole === "mls_coordinator" && !pathname.startsWith("/mlsintegration")) {
        return NextResponse.redirect(new URL("/mlsintegration", req.url));
    }

    // Require auth for all other pages.
    if (!token?.sub) {
        return NextResponse.redirect(
            new URL(`/login?callback=${callback}`, req.url),
        );
    }

    // Agent users — block broker-only routes.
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
    if ((token as any)?.role === "agent" && AGENT_BLOCKED.some(p => pathname.startsWith(p))) {
        return NextResponse.redirect(new URL("/access-denied", req.url));
    }

    return NextResponse.next();
}

export const config = {
    matcher: [
        '/',
        '/dashboard/:path*',
        '/contacts/:path*',
        '/marketing/:path*',
        '/websites/:path*',
        '/company/:path*',
        '/agentmanager/:path*',
        '/officemanager/:path*',
        '/teamsmanager/:path*',
        '/mlsintegration/:path*',
        '/mylistingmanagernew/:path*',
        '/listings/:path*',
        '/enterlisting/:path*',
        '/inactivelistingmanager/:path*',
        '/mlsdashboard/:path*',
        '/myaccount/:path*',
        '/help/:path*',
        '/supportservice/:path*',
        '/website/:path*',
        '/access-denied',
    ],
};
