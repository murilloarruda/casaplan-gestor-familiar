import { useEffect, useState, useCallback, useRef } from "react";
import { RefreshCw, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";

declare const __APP_BUILD_ID__: string | undefined;

const CURRENT_BUILD_ID = typeof __APP_BUILD_ID__ !== "undefined" ? __APP_BUILD_ID__ : "";
const CHECK_THROTTLE_MS = 20_000; // No máximo 1 checagem a cada 20s ao focar o app
const PERIODIC_CHECK_MS = 5 * 60_000; // Checagem silenciosa a cada 5 minutos

/**
 * Rotas onde o enfermeiro pode estar digitando dados clínicos longos ou usando cronômetro crítico.
 * Nessas rotas, em vez de recarregar sozinho, exibimos uma pílula discreta de 1 toque.
 */
function isSensitiveFormRoute(pathname: string): boolean {
  return (
    pathname.startsWith("/avaliacao/") ||
    pathname.startsWith("/ferramentas/construtor-evolucao") ||
    pathname.startsWith("/ferramentas/isbar") ||
    pathname.startsWith("/ferramentas/pcr") ||
    pathname.startsWith("/ferramentas/pcr-pediatrica") ||
    pathname.startsWith("/admin")
  );
}

function isUserTypingInInput(): boolean {
  if (typeof document === "undefined") return false;
  const active = document.activeElement;
  if (!active) return false;
  const tag = active.tagName.toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select") return true;
  if (active.getAttribute("contenteditable") === "true") return true;
  return false;
}

async function purgeOutdatedStaticCaches(): Promise<void> {
  if (typeof window === "undefined" || !("caches" in window)) return;
  try {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter(
          (k) =>
            k.includes("workbox-precache") ||
            k.includes("static-resources")
        )
        .map((k) => caches.delete(k))
    );
  } catch {
    // ignore cache deletion errors
  }
}

async function activateWaitingServiceWorker(): Promise<void> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return;
    await reg.update().catch(() => {});
    if (reg.waiting) {
      reg.waiting.postMessage({ type: "SKIP_WAITING" });
    }
  } catch {
    // ignore SW errors
  }
}

export const PwaUpdateManager = () => {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const lastCheckAtRef = useRef<number>(0);
  const appOpenedAtRef = useRef<number>(Date.now());

  const applyUpdateNow = useCallback(async (targetBuildId?: string) => {
    setIsApplying(true);
    try {
      if (targetBuildId) {
        sessionStorage.setItem("enfplus_last_applied_build", targetBuildId);
      }
      await activateWaitingServiceWorker();
      await purgeOutdatedStaticCaches();
    } finally {
      window.location.reload();
    }
  }, []);

  const checkServerVersion = useCallback(
    async (isStartupOrResume = false) => {
      if (typeof window === "undefined" || !navigator.onLine) return;

      const now = Date.now();
      if (now - lastCheckAtRef.current < CHECK_THROTTLE_MS) return;
      lastCheckAtRef.current = now;

      // Solicita ao navegador conferência assíncrona do Service Worker
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker
          .getRegistration()
          .then((reg) => reg?.update())
          .catch(() => {});
      }

      if (!CURRENT_BUILD_ID) return;

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3500);

      try {
        const res = await fetch(`/version.json?t=${now}`, {
          cache: "no-store",
          headers: {
            "Cache-Control": "no-cache, no-store, must-revalidate",
            Pragma: "no-cache",
          },
          signal: controller.signal,
        });

        if (!res.ok) return;
        const data = await res.json();
        const serverBuildId = data?.buildId ? String(data.buildId) : "";

        if (!serverBuildId || serverBuildId === CURRENT_BUILD_ID) return;

        // Evita loop caso o CDN ainda esteja propagando o index.html
        const lastApplied = sessionStorage.getItem("enfplus_last_applied_build");
        if (lastApplied === serverBuildId) return;

        const pathname = window.location.pathname;
        const justOpenedApp = Date.now() - appOpenedAtRef.current < 8000;
        const canAutoReloadSilently =
          (isStartupOrResume || justOpenedApp) &&
          !isSensitiveFormRoute(pathname) &&
          !isUserTypingInInput();

        if (canAutoReloadSilently) {
          await applyUpdateNow(serverBuildId);
        } else {
          setUpdateAvailable(true);
          setDismissed(false);
        }
      } catch {
        // Falha silenciosa se estiver em rede hospitalar instável — não afeta a fluidez do app
      } finally {
        clearTimeout(timeoutId);
      }
    },
    [applyUpdateNow]
  );

  useEffect(() => {
    // 1. Auto-recuperação quando uma rota lazy mudou de hash no servidor após deploy (vite:preloadError)
    const handlePreloadError = (event: Event) => {
      if (!navigator.onLine) return;
      const lastReload = Number(sessionStorage.getItem("enfplus_chunk_reload_ts") || "0");
      const now = Date.now();
      if (now - lastReload > 15_000) {
        event.preventDefault?.();
        sessionStorage.setItem("enfplus_chunk_reload_ts", String(now));
        purgeOutdatedStaticCaches().finally(() => {
          window.location.reload();
        });
      }
    };

    window.addEventListener("vite:preloadError", handlePreloadError);

    // 2. Checagem inicial 1.2s após a abertura (0ms de impacto no carregamento inicial do PWA)
    const initialTimer = setTimeout(() => {
      checkServerVersion(true);
    }, 1200);

    // 3. Checagem sempre que o usuário reabre o PWA no celular (volta do segundo plano)
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        appOpenedAtRef.current = Date.now();
        checkServerVersion(true);
      }
    };

    const handleOnline = () => {
      checkServerVersion(false);
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("online", handleOnline);

    // 4. Checagem periódica leve em segundo plano
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        checkServerVersion(false);
      }
    }, PERIODIC_CHECK_MS);

    return () => {
      window.removeEventListener("vite:preloadError", handlePreloadError);
      clearTimeout(initialTimer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("online", handleOnline);
      clearInterval(interval);
    };
  }, [checkServerVersion]);

  if (!updateAvailable || dismissed) return null;

  return (
    <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[100] w-[calc(100%-1.5rem)] max-w-md animate-in fade-in slide-in-from-top-2 duration-200 pointer-events-auto print:hidden">
      <div className="bg-card/95 backdrop-blur-md border border-primary/40 shadow-xl rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-black text-foreground truncate">
              Nova atualização disponível
            </p>
            <p className="text-[10px] text-muted-foreground truncate">
              Toque para carregar as melhorias mais recentes
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <Button
            type="button"
            size="sm"
            disabled={isApplying}
            onClick={() => applyUpdateNow()}
            className="h-7 px-2.5 text-[11px] font-bold rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground gap-1 cursor-pointer shadow-2xs"
          >
            <RefreshCw className={`w-3 h-3 ${isApplying ? "animate-spin" : ""}`} />
            <span>{isApplying ? "Atualizando..." : "Atualizar"}</span>
          </Button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            title="Mais tarde"
            className="h-7 w-7 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

