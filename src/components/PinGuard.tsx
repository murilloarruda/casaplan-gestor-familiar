import { ReactNode, useCallback, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Lock, Delete, ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api, clearPinToken, setPinToken } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

const SESSION_TS_KEY = 'casaplan_pin_unlocked_at';
// Auto-bloqueia áreas sensíveis após 3 minutos sem interação (essencial para Tablet compartilhado na casa)
export const PIN_AUTO_LOCK_MS = 3 * 60_000;

export function isPinCurrentlyUnlocked(): boolean {
  try {
    const raw = sessionStorage.getItem(SESSION_TS_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    if (!Number.isFinite(ts)) return false;
    if (Date.now() - ts > PIN_AUTO_LOCK_MS) {
      sessionStorage.removeItem(SESSION_TS_KEY);
      clearPinToken();
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function touchPinActivity() {
  try {
    if (isPinCurrentlyUnlocked()) {
      sessionStorage.setItem(SESSION_TS_KEY, String(Date.now()));
    }
  } catch {
    // ignore
  }
}

export function lockParentalPin(notify = true) {
  try {
    sessionStorage.removeItem(SESSION_TS_KEY);
    sessionStorage.removeItem('casaplan_pin_unlocked');
    clearPinToken();
    window.dispatchEvent(new Event('casaplan-pin-change'));
    if (notify) toast.info('🔒 Áreas protegidas trancadas com PIN.');
  } catch {
    // ignore
  }
}

function unlockParentalPin(pinToken?: string) {
  try {
    sessionStorage.setItem(SESSION_TS_KEY, String(Date.now()));
    if (pinToken) setPinToken(pinToken);
    window.dispatchEvent(new Event('casaplan-pin-change'));
  } catch {
    // ignore
  }
}

export const PinGuard = ({ children }: { children: ReactNode }) => {
  const { isTabletUser } = useAuth();
  const [digits, setDigits] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [unlocked, setUnlocked] = useState(() => isPinCurrentlyUnlocked());

  const { data } = useQuery({
    queryKey: ['settings'],
    queryFn: () => api.get<{ settings: Record<string, string> }>('/api/settings'),
    staleTime: 60_000,
  });

  const hasConfiguredPin =
    data?.settings?.has_parental_pin === '1' ||
    Boolean((data?.settings?.parental_pin || '').trim());

  const handleDigit = useCallback(async (d: string) => {
    if (verifying) return;
    setDigits((prev) => {
      if (prev.length >= 4) return prev;
      const next = prev + d;
      if (next.length === 4) {
        setVerifying(true);
        api
          .post<{ valid: boolean; pin_token?: string }>('/api/auth/verify-pin', { pin: next })
          .then((res) => {
            if (res?.valid) {
              unlockParentalPin(res.pin_token);
              setUnlocked(true);
              setDigits('');
              toast.success('Área desbloqueada (bloqueio automático após 3 min sem uso).');
            } else {
              toast.error('PIN incorreto.');
              setTimeout(() => setDigits(''), 250);
            }
          })
          .catch(() => {
            toast.error('PIN incorreto.');
            setTimeout(() => setDigits(''), 250);
          })
          .finally(() => setVerifying(false));
      }
      return next;
    });
  }, [verifying]);

  // Sincroniza bloqueio manual, expiração por inatividade ou 403 PIN_REQUIRED do servidor
  useEffect(() => {
    const syncState = () => setUnlocked(isPinCurrentlyUnlocked());
    const handlePinRequired = () => {
      lockParentalPin(false);
      setUnlocked(false);
    };
    window.addEventListener('casaplan-pin-change', syncState);
    window.addEventListener('casaplan-pin-required', handlePinRequired);

    if (!hasConfiguredPin || !unlocked) {
      return () => {
        window.removeEventListener('casaplan-pin-change', syncState);
        window.removeEventListener('casaplan-pin-required', handlePinRequired);
      };
    }

    const onActivity = () => touchPinActivity();
    window.addEventListener('pointerdown', onActivity, { passive: true });
    window.addEventListener('keydown', onActivity, { passive: true });

    const interval = setInterval(() => {
      if (!isPinCurrentlyUnlocked()) {
        setUnlocked(false);
        clearPinToken();
        window.dispatchEvent(new Event('casaplan-pin-change'));
      }
    }, 15_000);

    return () => {
      window.removeEventListener('casaplan-pin-change', syncState);
      window.removeEventListener('casaplan-pin-required', handlePinRequired);
      window.removeEventListener('pointerdown', onActivity);
      window.removeEventListener('keydown', onActivity);
      clearInterval(interval);
    };
  }, [hasConfiguredPin, unlocked]);

  // Suporte completo a teclado físico (0-9, Backspace, Escape) — A11Y-002
  useEffect(() => {
    if (!hasConfiguredPin || unlocked) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        setDigits((d) => d.slice(0, -1));
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setDigits('');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hasConfiguredPin, unlocked, handleDigit]);

  // No usuário Tablet da Casa, mesmo que o adulto ainda não tenha cadastrado PIN, bloqueia áreas financeiras/sensíveis
  if (!hasConfiguredPin && isTabletUser) {
    return (
      <div className="min-h-[75vh] flex items-center justify-center p-4">
        <Card className="w-full max-w-sm shadow-lg border-amber-500/40">
          <CardHeader className="text-center pb-3">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-600 flex items-center justify-center mx-auto mb-2">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <CardTitle className="text-lg">Área Restrita no Tablet</CardTitle>
            <CardDescription className="text-xs">
              Para proteger bancos, finanças e documentos de visitantes ou babás, o acesso pelo Tablet exige um <strong>PIN Parental de 4 dígitos</strong>.
              <br />
              <br />
              Defina o PIN no celular ou computador do Administrador em <strong>Configurações → Membros / Segurança</strong>.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link to="/">
              <Button className="w-full bg-teal-600 hover:bg-teal-700 text-white font-bold">
                Voltar ao Painel da Casa
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!hasConfiguredPin || unlocked) {
    return <>{children}</>;
  }

  return (
    <div className="min-h-[75vh] flex items-center justify-center p-4">
      <Card className="w-full max-w-xs shadow-lg border-b-[3px]">
        <CardHeader className="text-center pb-3">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-teal-600/10 text-teal-600 flex items-center justify-center mb-2">
            <Lock className="w-6 h-6" />
          </div>
          <CardTitle className="text-lg">Área Protegida (PIN)</CardTitle>
          <CardDescription>Digite ou tecle o PIN de 4 dígitos dos pais para acessar</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div
            className="flex justify-center gap-3"
            role="status"
            aria-live="polite"
            aria-label={`${digits.length} de 4 dígitos inseridos`}
          >
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className={`w-4 h-4 rounded-full border-2 transition-colors ${
                  digits.length > idx ? 'bg-teal-600 border-teal-600' : 'border-muted-foreground/40'
                }`}
              />
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => (
              <Button
                key={n}
                variant="outline"
                className="h-14 text-xl font-bold"
                disabled={verifying}
                aria-label={`Dígito ${n}`}
                onClick={() => handleDigit(n)}
              >
                {n}
              </Button>
            ))}
            <div />
            <Button
              variant="outline"
              className="h-14 text-xl font-bold"
              disabled={verifying}
              aria-label="Dígito 0"
              onClick={() => handleDigit('0')}
            >
              0
            </Button>
            <Button
              variant="ghost"
              className="h-14"
              disabled={verifying}
              aria-label="Apagar último dígito"
              onClick={() => setDigits((d) => d.slice(0, -1))}
            >
              <Delete className="w-5 h-5" />
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
