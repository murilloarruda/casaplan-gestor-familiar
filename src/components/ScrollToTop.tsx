import { useEffect } from "react";
import { useLocation } from "react-router-dom";

/**
 * Componente que garante que o scroll da página seja resetado para o topo
 * sempre que o usuário navegar para uma nova rota e previne a abertura
 * involuntária do teclado virtual no celular ao carregar páginas com campos de texto.
 */
export default function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    // 1. Remove imediatamente o foco de qualquer campo ativo da tela anterior
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    window.scrollTo(0, 0);

    // 2. No celular, toques anteriores na tela (ghost clicks) ou comportamentos de autofill
    // podem focar automaticamente o primeiro campo montado na nova rota.
    // Desfocamos de forma segura nos primeiros milissegundos pós-montagem.
    const isMobileOrTouch = typeof window !== "undefined" && (window.innerWidth < 768 || 'ontouchstart' in window);
    if (isMobileOrTouch) {
      const timers = [50, 150, 300].map(delay =>
        setTimeout(() => {
          const el = document.activeElement;
          if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
            el.blur();
          }
        }, delay)
      );

      return () => {
        timers.forEach(clearTimeout);
      };
    }
  }, [pathname]);

  return null;
}
