import { ReactNode, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Lock, Delete } from 'lucide-react';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

const SESSION_KEY = 'casaplan_pin_unlocked';

export function lockParentalPin() {
  sessionStorage.removeItem(SESSION_KEY);
}

export const PinGuard = ({ children }: { children: ReactNode }) => {
  const [digits, setDigits] = useState('');
  const [unlocked, setUnlocked] = useState(() => sessionStorage.getItem(SESSION_KEY) === 'true');

  const { data } = useQuery({
    queryKey: ['settings'],
    queryFn: () => api.get<{ settings: Record<string, string> }>('/api/settings'),
    staleTime: 60_000,
  });

  const configuredPin = (data?.settings?.parental_pin || '').trim();
  if (!configuredPin || unlocked) {
    return <>{children}</>;
  }

  const handleDigit = (d: string) => {
    if (digits.length >= 4) return;
    const next = digits + d;
    setDigits(next);
    if (next.length === 4) {
      if (next === configuredPin) {
        sessionStorage.setItem(SESSION_KEY, 'true');
        setUnlocked(true);
        toast.success('Área desbloqueada!');
      } else {
        toast.error('PIN incorreto.');
        setTimeout(() => setDigits(''), 250);
      }
    }
  };

  return (
    <div className="min-h-[75vh] flex items-center justify-center p-4">
      <Card className="w-full max-w-xs shadow-lg">
        <CardHeader className="text-center pb-3">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-teal-600/10 text-teal-600 flex items-center justify-center mb-2">
            <Lock className="w-6 h-6" />
          </div>
          <CardTitle className="text-lg">Área Protegida (PIN)</CardTitle>
          <CardDescription>Digite o PIN de 4 dígitos dos pais para acessar</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Bolinhas do PIN */}
          <div className="flex justify-center gap-3">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className={`w-4 h-4 rounded-full border-2 transition-colors ${
                  digits.length > idx ? 'bg-teal-600 border-teal-600' : 'border-muted-foreground/40'
                }`}
              />
            ))}
          </div>

          {/* Teclado numérico */}
          <div className="grid grid-cols-3 gap-2">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => (
              <Button key={n} variant="outline" className="h-12 text-lg font-bold" onClick={() => handleDigit(n)}>
                {n}
              </Button>
            ))}
            <div />
            <Button variant="outline" className="h-12 text-lg font-bold" onClick={() => handleDigit('0')}>
              0
            </Button>
            <Button variant="ghost" className="h-12" onClick={() => setDigits((d) => d.slice(0, -1))}>
              <Delete className="w-5 h-5" />
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
