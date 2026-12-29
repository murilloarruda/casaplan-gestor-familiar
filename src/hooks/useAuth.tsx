import { createContext, useContext, useEffect, useState, useCallback, ReactNode } from 'react';
import { api, clearAuthToken, getAuthToken, Member, setAuthToken } from '@/lib/api';

interface AuthContextType {
  user: Member | null;
  familyName: string;
  loading: boolean;
  isAdmin: boolean;
  isTabletUser: boolean;
  login: (email: string, password: string) => Promise<void>;
  pairTablet: (code: string) => Promise<void>;
  setupFamily: (payload: {
    name: string;
    email: string;
    password: string;
    familyName: string;
    relationship?: string;
    monthly_income?: number;
    parental_pin?: string;
    acceptTerms?: boolean;
  }) => Promise<void>;
  acceptInvite: (payload: {
    token: string;
    name: string;
    email: string;
    password: string;
    monthly_income?: number;
    acceptTerms: boolean;
  }) => Promise<void>;
  refreshUser: () => Promise<void>;
  signOut: () => void;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  familyName: 'Nossa Família',
  loading: true,
  isAdmin: false,
  isTabletUser: false,
  login: async () => {},
  pairTablet: async () => {},
  setupFamily: async () => {},
  acceptInvite: async () => {},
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
      const data = await api.get<{ user: Member; familyName?: string | null }>('/api/auth/me');
      setUser(data.user);
      if (data.familyName) {
        setFamilyName(data.familyName);
      } else {
        await loadFamilyStatus();
      }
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

  const activateTabletBrowserFlags = (member: Member | null) => {
    if (member?.role !== 'tablet') return;
    try {
      localStorage.setItem('casaplan_is_tablet_device', 'true');
      localStorage.setItem('casaplan_privacy_mode', 'true');
    } catch {
      // ignore
    }
  };

  const login = async (email: string, password: string) => {
    const data = await api.post<{ token: string; user: Member }>('/api/auth/login', { email, password });
    setAuthToken(data.token);
    activateTabletBrowserFlags(data.user);
    setUser(data.user);
    await loadFamilyStatus();
  };

  const pairTablet = async (code: string) => {
    const data = await api.post<{ token: string; user: Member }>('/api/auth/tablet/pair', { code });
    setAuthToken(data.token);
    activateTabletBrowserFlags(data.user);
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
    parental_pin?: string;
    acceptTerms?: boolean;
  }) => {
    const data = await api.post<{ token: string; user: Member; familyName?: string }>('/api/auth/setup', payload);
    setAuthToken(data.token);
    setUser(data.user);
    if (payload.familyName) setFamilyName(payload.familyName);
  };

  const acceptInvite = async (payload: {
    token: string;
    name: string;
    email: string;
    password: string;
    monthly_income?: number;
    acceptTerms: boolean;
  }) => {
    const data = await api.post<{ token: string; user: Member; familyName?: string }>('/api/auth/accept-invite', payload);
    setAuthToken(data.token);
    setUser(data.user);
    if (data.familyName) setFamilyName(data.familyName);
  };

  const signOut = () => {
    api.post('/api/auth/logout', {}).catch(() => {});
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
        isTabletUser: user?.role === 'tablet',
        login,
        pairTablet,
        setupFamily,
        acceptInvite,
        refreshUser,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
