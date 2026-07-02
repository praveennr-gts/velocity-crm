"use client";
// SessionSync — bridges NextAuth session → Zustand crm-auth store.
// Mounted once in the root layout. When the NextAuth session loads,
// it syncs the JWT token + user into the Zustand store so all existing
// vApi/vDotnetApi/vPortfolioApi calls continue to work unchanged.
import { useEffect } from "react";
import { useSession } from "next-auth/react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/store/crm-auth";

export default function SessionSync() {
	const { data: session, status } = useSession();
	const pathname = usePathname();
	const login  = useAuth((s) => s.login);
	const logout = useAuth((s) => s.logout);

	useEffect(() => {
		if (status === "authenticated" && (session?.user as any)?.token) {
			const u = session.user as any;
			login(u.token, {
				id:          u.id                                      ?? "",
				name:        u.name                                    ?? "",
				email:       u.email                                   ?? "",
				orgId:       u.orgId                                   ?? "",
				role:        u.role                                    ?? "",
				userType:    u.userType                                ?? "agent",
				permissions: Array.isArray(u.permissions) ? u.permissions : [],
				platformRole: u.platformRole                           ?? undefined,
			});
		} else if (status === "unauthenticated" && pathname === "/login") {
			// Only clear the (persisted) store when we're actually on /login — i.e.
			// a real sign-out or a middleware redirect landed us there. We must NOT
			// clear it on a transient `unauthenticated` while sitting on an app page:
			// refetchOnWindowFocus re-polls the session when the PC wakes / tab
			// refocuses, and if connectivity is briefly down (e.g. VPN dropped on
			// sleep) that poll resolves unauthenticated for a moment. Clearing here
			// would null `user`, unmount the global header, and strand the user on a
			// headerless page. Riding it out is safe: NextAuth recovers to
			// `authenticated` on the next successful poll, and a GENUINELY dead
			// session is still caught — the background sync poller's next CRM call
			// 401s and lib/crm/client.ts redirects to /login (and any navigation hits
			// the middleware auth guard).
			logout();
		}
	}, [status, session, pathname, login, logout]);

	return null;
}
