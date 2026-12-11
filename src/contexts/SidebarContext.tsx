import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { QuickMode } from '@/components/QuickActionSheet';

interface SidebarContextType {
  isOpenMobile: boolean;
  setIsOpenMobile: (open: boolean) => void;
  toggleMobile: () => void;
  closeMobile: () => void;
  isCollapsed: boolean;
  setIsCollapsed: (collapsed: boolean) => void;
  toggleDesktop: () => void;
  toggleSidebar: () => void;
  isKioskMode: boolean;
  setIsKioskMode: (kiosk: boolean) => void;
  isTabletDevice: boolean;
  setIsTabletDevice: (val: boolean) => void;
  isPrivacyMode: boolean;
  setIsPrivacyMode: (val: boolean) => void;
  togglePrivacyMode: () => void;
  isStandbyClock: boolean;
  setIsStandbyClock: (val: boolean) => void;
  quickActionOpen: boolean;
  setQuickActionOpen: (open: boolean) => void;
  quickActionMode: QuickMode;
  openQuickAction: (mode?: QuickMode) => void;
}

const SidebarContext = createContext<SidebarContextType | undefined>(undefined);
const STORAGE_KEY = 'casaplan_sidebar_collapsed';
const TABLET_DEVICE_KEY = 'casaplan_is_tablet_device';
const PRIVACY_MODE_KEY = 'casaplan_privacy_mode';

export const SidebarProvider = ({ children }: { children: ReactNode }) => {
  const location = useLocation();
  const navigate = useNavigate();

  const [isOpenMobile, setIsOpenMobile] = useState(false);
  const [quickActionOpen, setQuickActionOpen] = useState(false);
  const [quickActionMode, setQuickActionMode] = useState<QuickMode>('menu');
  const [isStandbyClock, setIsStandbyClock] = useState(false);

  const [isTabletDevice, setIsTabletDeviceState] = useState<boolean>(() => {
    try {
      return localStorage.getItem(TABLET_DEVICE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [isKioskMode, setIsKioskMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      if (localStorage.getItem(TABLET_DEVICE_KEY) === 'true') return true;
    } catch {
      // ignore
    }
    return new URLSearchParams(window.location.search).get('tablet') === '1';
  });

  const [isPrivacyMode, setIsPrivacyModeState] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(PRIVACY_MODE_KEY);
      if (saved !== null) return saved === 'true';
      return localStorage.getItem(TABLET_DEVICE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [isCollapsed, setIsCollapsedState] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const setIsTabletDevice = useCallback((val: boolean) => {
    setIsTabletDeviceState(val);
    try {
      localStorage.setItem(TABLET_DEVICE_KEY, String(val));
    } catch {
      // ignore
    }
    if (val) {
      setIsKioskMode(true);
    }
  }, []);

  const setIsPrivacyMode = useCallback((val: boolean) => {
    setIsPrivacyModeState(val);
    try {
      localStorage.setItem(PRIVACY_MODE_KEY, String(val));
    } catch {
      // ignore
    }
  }, []);

  const togglePrivacyMode = useCallback(() => {
    setIsPrivacyMode(!isPrivacyMode);
  }, [isPrivacyMode, setIsPrivacyMode]);

  const openQuickAction = useCallback((mode: QuickMode = 'menu') => {
    setQuickActionMode(mode);
    setQuickActionOpen(true);
  }, []);

  useEffect(() => {
    setIsOpenMobile(false);
    const params = new URLSearchParams(location.search);
    if (params.get('tablet') === '1') {
      setIsKioskMode(true);
    }
    const quickParam = params.get('quick');
    if (
      quickParam &&
      ['expense', 'income', 'task', 'event', 'shopping', 'fever', 'note', 'photo'].includes(quickParam)
    ) {
      setQuickActionMode(quickParam as QuickMode);
      setQuickActionOpen(true);
      params.delete('quick');
      const nextSearch = params.toString();
      navigate(
        { pathname: location.pathname, search: nextSearch ? `?${nextSearch}` : '' },
        { replace: true }
      );
    }
    // Importante: não desmontamos mais o Modo Tablet ao navegar para Mercado/Tarefas!
  }, [location.pathname, location.search, navigate]);

  // Auto-retorno ao Painel (2 min sem toque quando fora de '/') e Relógio Noturno OLED (3 min à noite 22h–06h) no Modo Tablet
  useEffect(() => {
    if (!isKioskMode) {
      setIsStandbyClock(false);
      return;
    }

    let returnTimer: ReturnType<typeof setTimeout> | null = null;
    let standbyTimer: ReturnType<typeof setTimeout> | null = null;

    const armTimers = () => {
      if (returnTimer) clearTimeout(returnTimer);
      if (standbyTimer) clearTimeout(standbyTimer);

      if (location.pathname !== '/' && location.pathname !== '/login') {
        returnTimer = setTimeout(() => {
          setQuickActionOpen(false);
          navigate('/');
        }, 120_000); // 2 minutos sem interação volta sozinho para o Painel Digital
      }

      const hour = new Date().getHours();
      const isNightHours = hour >= 22 || hour < 6;
      if (isNightHours && location.pathname === '/') {
        standbyTimer = setTimeout(() => {
          setIsStandbyClock(true);
        }, 180_000); // 3 minutos à noite entra em Relógio Noturno OLED
      }
    };

    armTimers();
    const onActivity = () => armTimers();
    window.addEventListener('pointerdown', onActivity, { passive: true });
    window.addEventListener('keydown', onActivity, { passive: true });

    return () => {
      if (returnTimer) clearTimeout(returnTimer);
      if (standbyTimer) clearTimeout(standbyTimer);
      window.removeEventListener('pointerdown', onActivity);
      window.removeEventListener('keydown', onActivity);
    };
  }, [isKioskMode, location.pathname, navigate]);

  const setIsCollapsed = useCallback((collapsed: boolean) => {
    setIsCollapsedState(collapsed);
    try {
      localStorage.setItem(STORAGE_KEY, String(collapsed));
    } catch {
      // ignore
    }
  }, []);

  const toggleDesktop = useCallback(() => setIsCollapsed(!isCollapsed), [isCollapsed, setIsCollapsed]);
  const toggleMobile = useCallback(() => setIsOpenMobile((p) => !p), []);
  const closeMobile = useCallback(() => setIsOpenMobile(false), []);
  const toggleSidebar = useCallback(() => {
    if (window.innerWidth < 1024) toggleMobile();
    else toggleDesktop();
  }, [toggleDesktop, toggleMobile]);

  return (
    <SidebarContext.Provider
      value={{
        isOpenMobile,
        setIsOpenMobile,
        toggleMobile,
        closeMobile,
        isCollapsed,
        setIsCollapsed,
        toggleDesktop,
        toggleSidebar,
        isKioskMode,
        setIsKioskMode,
        isTabletDevice,
        setIsTabletDevice,
        isPrivacyMode,
        setIsPrivacyMode,
        togglePrivacyMode,
        isStandbyClock,
        setIsStandbyClock,
        quickActionOpen,
        setQuickActionOpen,
        quickActionMode,
        openQuickAction,
      }}
    >
      {children}
    </SidebarContext.Provider>
  );
};

export const useAppSidebar = () => {
  const ctx = useContext(SidebarContext);
  if (!ctx) throw new Error('useAppSidebar deve ser usado dentro de SidebarProvider');
  return ctx;
};
