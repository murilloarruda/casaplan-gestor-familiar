import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { useLocation } from 'react-router-dom';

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
}

const SidebarContext = createContext<SidebarContextType | undefined>(undefined);
const STORAGE_KEY = 'casaplan_sidebar_collapsed';

export const SidebarProvider = ({ children }: { children: ReactNode }) => {
  const [isOpenMobile, setIsOpenMobile] = useState(false);
  const [isKioskMode, setIsKioskMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('tablet') === '1';
  });
  const [isCollapsed, setIsCollapsedState] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const location = useLocation();

  useEffect(() => {
    setIsOpenMobile(false);
    // Ao sair da rota raiz '/', desativa o modo kiosk automaticamente
    if (location.pathname !== '/') {
      setIsKioskMode(false);
    } else if (new URLSearchParams(location.search).get('tablet') === '1') {
      setIsKioskMode(true);
    }
  }, [location.pathname, location.search]);

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement && new URLSearchParams(window.location.search).get('tablet') !== '1') {
        setIsKioskMode(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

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
