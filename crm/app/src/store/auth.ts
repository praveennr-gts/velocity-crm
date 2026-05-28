import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// Auth store — JWT + user object from POST /api/auth/login, persisted
// to localStorage. Per Jeya's backend brief: keys "velocity_token" and
// "velocity_user". Bearer token is attached to every CRM API call by
// the api-client. On 401 → logout() + redirect to /login.

export interface AuthUser {
  id: string;
  orgId: string;
  name: string;
  email: string;
  role: string;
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
      name: 'velocity-auth',                // localStorage key for the store wrapper
      partialize: (s) => ({ token: s.token, user: s.user }),
    }
  )
);

// Convenience helpers for direct (non-React) reads — the api-client
// pulls the current token without subscribing to the store.
export const getToken = () => useAuth.getState().token;
export const getUser = () => useAuth.getState().user;
