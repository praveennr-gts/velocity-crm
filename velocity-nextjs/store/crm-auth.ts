import { create } from "zustand";
import { persist } from "zustand/middleware";

// CRM Auth store — JWT + user object from POST /api/auth/login.
// Synced from NextAuth session via SessionSync component.
// Used by all vApi/vDotnetApi/vPortfolioApi calls for Bearer token.

export interface AuthUser {
	id: string;
	orgId: string;
	name: string;
	email: string;
	role: string;
	userType: string;
	permissions: string[];
	platformRole?: string;
	idWebsite?: number;
	idAccountGroup?: number;
}

interface AuthState {
	token: string | null;
	user: AuthUser | null;
	login: (token: string, user: AuthUser) => void;
	logout: () => void;
}

export const useAuth = create<AuthState>()(
	persist(
		(set) => ({
			token: null,
			user: null,
			login: (token, user) => set({ token, user }),
			logout: () => set({ token: null, user: null }),
		}),
		{
			name: "velocity-auth",
			partialize: (s) => ({ token: s.token, user: s.user }),
		}
	)
);

export const getToken = () => useAuth.getState().token;
export const getUser = () => useAuth.getState().user;

// Non-reactive permission check (use in event handlers, async code).
// Returns false if not logged in or permission not granted.
export const hasPermission = (key: string): boolean =>
	useAuth.getState().user?.permissions?.includes(key) ?? false;

// Reactive hook version — use in render functions.
export const useHasPermission = (key: string): boolean =>
	useAuth((s) => s.user?.permissions?.includes(key) ?? false);
