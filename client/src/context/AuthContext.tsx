import { useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api, refreshSession, setAccessToken, setSignedOutHandler } from "../lib/api";

interface User { id: string; name: string; email: string }
interface Session { user: User; accessToken: string }
interface Auth {
  user: User | null;
  loading: boolean;
  login: (body: { email: string; password: string }) => Promise<void>;
  register: (body: { name: string; email: string; password: string }) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setSignedOutHandler(() => { queryClient.clear(); setUser(null); });
    // Restore the session from the refresh cookie after a page reload.
    refreshSession()
      .then(async (ok) => { if (ok) setUser((await api<{ user: User }>("/auth/me")).user); })
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, [queryClient]);

  const start = async (path: string, body: unknown) => {
    const session = await api<Session>(path, "POST", body);
    queryClient.clear();
    setAccessToken(session.accessToken);
    setUser(session.user);
  };

  const value: Auth = {
    user,
    loading,
    login: (body) => start("/auth/login", body),
    register: (body) => start("/auth/register", body),
    logout: async () => {
      await api("/auth/logout", "POST");
      setAccessToken(null);
      queryClient.clear();
      setUser(null);
    },
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("useAuth must be used inside AuthProvider");
  return auth;
}
