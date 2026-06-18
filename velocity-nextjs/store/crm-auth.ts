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
