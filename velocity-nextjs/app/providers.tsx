"use client";

import React, { useEffect } from "react";
import { NextUIProvider } from "@nextui-org/system";
import { useRouter } from "next/navigation";
import { ThemeProvider as NextThemesProvider } from "next-themes";
import { ThemeProviderProps } from "next-themes/dist/types";
import { Session } from "next-auth";
import { SessionProvider, useSession } from "next-auth/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import SessionSync from "@/components/crm/SessionSync";
import StoreProvider from "@/store/StoreProvider";
import { ProviderProvider } from "@/store/provider";
import { useAppStore } from "@/store/hooks";
import { setUser, clearUser } from "@/store/slices/UserState";
import { setUserContext, clearUserContext } from "@/store/slices/UserContextState";
import { setUserDetail, clearUserDetail } from "@/store/slices/UserDetailState";
import { setSiteSettings, clearSiteSettings } from "@/store/slices/SiteSettingsState";

const queryClient = new QueryClient({
	defaultOptions: { queries: { staleTime: 30_000 } },
});

export interface ProvidersProps {
	children: React.ReactNode;
	themeProps?: ThemeProviderProps;
	authSession: Session | null;
}

export function Providers({ children, themeProps, authSession }: ProvidersProps) {
	const router = useRouter();
	return (
		<SessionProvider session={authSession} refetchOnWindowFocus={true}>
			<StoreProvider>
				<QueryClientProvider client={queryClient}>
					<UserProvider>
						<ProviderProvider>
							<SessionSync />
							<NextUIProvider navigate={router.push}>
								<NextThemesProvider {...themeProps}>
									{children}
								</NextThemesProvider>
							</NextUIProvider>
						</ProviderProvider>
					</UserProvider>
				</QueryClientProvider>
			</StoreProvider>
		</SessionProvider>
	);
}

// UserProvider — loads user identity from our JWT session.
// No legacy backend calls. Uses NextAuth session + our /api/auth/me endpoint.
const UserProvider = ({ children }: { children: React.ReactNode }) => {
	const { data: session, status } = useSession();
	const store = useAppStore();

	useEffect(() => {
		if (status === "loading") return;

		if (!session?.user) {
			store.dispatch(clearUser());
			store.dispatch(clearUserContext());
			store.dispatch(clearUserDetail());
			store.dispatch(clearSiteSettings());
			return;
		}

		const u = session.user as any;

		// Populate Redux user state from JWT claims — no legacy backend needed.
		store.dispatch(setUser({
			id:    u.id    ?? "",
			name:  u.name  ?? "",
			email: u.email ?? "",
			token: u.token ?? "",
			orgId: u.orgId ?? "",
			role:  u.role  ?? "agent",
		} as any));

		// Populate a minimal userContext so permission-gated nav items show correctly.
		// Full permission system will come from our .NET API in a follow-up sprint.
		store.dispatch(setUserContext({
			IdAppUserContext: u.id ?? "",
			IdAppUser:        u.id ?? "",
			Name:             u.name ?? "",
			Permissions:      ["website-design-studio", "view-mylistingnew-menuitem",
			                   "view-bws-teams", "view-bws-offices"],
			Roles:            [],
			IsDefault:        true,
			IsActive:         true,
		} as any));

		// Populate minimal userDetail from session claims.
		store.dispatch(setUserDetail({
			user: {
				Name:      u.name      ?? "",
				Email:     u.email     ?? "",
				IdWebsite:    u.idWebsite    ?? null,
				PlatformRole: u.platformRole ?? null,
			},
		} as any));

		// Populate siteSettings so the Navbar logo renders.
		store.dispatch(setSiteSettings({
			Data: {
				SiteSettings: {
					LogoUrl: "https://s3.amazonaws.com/gabriels-velocity.xcelerate-us/assets/gabriels_logowhite.png",
					BrandingHeight: 40,
				},
			},
		} as any));

	}, [status, session]);

	return <>{children}</>;
};
