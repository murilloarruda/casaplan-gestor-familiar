import { createContext, useContext, useEffect, useState, useCallback, ReactNode } from 'react';
import { api, clearAuthToken, getAuthToken, Member, setAuthToken } from '@/lib/api';

interface AuthContextType {
  user: Member | null;
  familyName: string;
  loading: boolean;
  isAdmin: boolean;
  login: (email: string, password: string) => Promise<void>;
  setupFamily: (payload: {
    name: string;
    email: string;
    password: string;
    familyName: string;
    relationship?: string;
    monthly_income?: number;
  }) => Promise<void>;
  refreshUser: () => Promise<void>;
  signOut: () => void;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  familyName: 'Nossa Família',
  loading: true,
  isAdmin: false,
  login: async () => {},
  setupFamily: async () => {},
  refreshUser: async () => {},
  signOut: () => {},
});

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<Member | null>(null);
  const [familyName, setFamilyName] = useState<string>('Nossa Família');
  const [loading, setLoading] = useState(true);

  const loadFamilyStatus = useCallback(async () => {
    try {
      const status = await api.get<{ hasUsers: boolean; familyName: string }>('/api/auth/status');
      if (status.familyName) setFamilyName(status.familyName);
    } catch {
      // ignora se offline
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const token = getAuthToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const data = await api.get<{ user: Member }>('/api/auth/me');
      setUser(data.user);
      await loadFamilyStatus();
    } catch {
      clearAuthToken();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [loadFamilyStatus]);

  useEffect(() => {
    refreshUser();
    const handleUnauthorized = () => setUser(null);
    window.addEventListener('casaplan-unauthorized', handleUnauthorized);
    return () => window.removeEventListener('casaplan-unauthorized', handleUnauthorized);
  }, [refreshUser]);

  const login = async (email: string, password: string) => {
    const data = await api.post<{ token: string; user: Member }>('/api/auth/login', { email, password });
    setAuthToken(data.token);
    setUser(data.user);
    await loadFamilyStatus();
  };

  const setupFamily = async (payload: {
    name: string;
    email: string;
    password: string;
    familyName: string;
    relationship?: string;
    monthly_income?: number;
  }) => {
    const data = await api.post<{ token: string; user: Member }>('/api/auth/setup', payload);
    setAuthToken(data.token);
    setUser(data.user);
    if (payload.familyName) setFamilyName(payload.familyName);
  };

  const signOut = () => {
    clearAuthToken();
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        familyName,
        loading,
        isAdmin: user?.role === 'admin',
        login,
        setupFamily,
        refreshUser,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
