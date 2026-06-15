"use client";
// SessionSync — bridges NextAuth session → Zustand crm-auth store.
// Mounted once in the root layout. When the NextAuth session loads,
// it syncs the JWT token + user into the Zustand store so all existing
// vApi/vDotnetApi/vPortfolioApi calls continue to work unchanged.
import { useEffect } from "react";
import { useSession } from "next-auth/react";
import { useAuth } from "@/store/crm-auth";

export default function SessionSync() {
	const { data: session, status } = useSession();
	const login  = useAuth((s) => s.login);
	const logout = useAuth((s) => s.logout);

	useEffect(() => {
		if (status === "authenticated" && (session?.user as any)?.token) {
			const u = session.user as any;
			login(u.token, {
				id:       u.id       ?? "",
				name:     u.name     ?? "",
				email:    u.email    ?? "",
				orgId:    u.orgId    ?? "",
				role:     u.role     ?? "",
				roleName: u.roleName ?? undefined,
			});
		} else if (status === "unauthenticated") {
			logout();
		}
	}, [status, session, login, logout]);

	return null;
}
