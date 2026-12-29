import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Erro inesperado na interface.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[CasaPlan ErrorBoundary]', error, info.componentStack);
  }

  handleReload = async () => {
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {
      // ignore cache cleanup error
    }
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-6">
        <div className="max-w-md w-full rounded-2xl border bg-card p-6 text-center space-y-4 shadow-lg">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-600 flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-black">Ops! Algo saiu do esperado</h2>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Ocorreu uma falha temporária ao renderizar esta tela. Recarregue o CasaPlan para continuar.
            </p>
          </div>
          <Button onClick={this.handleReload} className="w-full bg-teal-600 hover:bg-teal-700 text-white font-bold gap-2">
            <RefreshCw className="w-4 h-4" /> Recarregar CasaPlan
          </Button>
        </div>
      </div>
    );
  }
}
