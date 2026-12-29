import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Home, ShieldCheck, Users, Scale, Copy, CheckCircle2, Loader2, ArrowRight, Sparkles } from 'lucide-react';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function OnboardingWizardModal() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const isWelcome = searchParams.get('welcome') === '1';

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [saving, setSaving] = useState(false);

  // Passo 1: Casa & PIN
  const [city, setCity] = useState('São Paulo');
  const [pin, setPin] = useState('');

  // Passo 2: Convite Rápido
  const [inviteName, setInviteName] = useState('');
  const [inviteUrl, setInviteUrl] = useState('');

  // Passo 3: Regra Financeira
  const [splitMode, setSplitMode] = useState<'proportional' | 'equal'>('proportional');

  if (!isWelcome) return null;

  const closeWizard = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('welcome');
    setSearchParams(next, { replace: true });
  };

  const handleSaveStep1 = async () => {
    setSaving(true);
    try {
      const settings: Record<string, string> = {};
      if (city.trim()) settings.weather_city = city.trim();
      const cleanPin = pin.replace(/\D/g, '').slice(0, 4);
      if (cleanPin.length === 4) settings.parental_pin = cleanPin;
      if (Object.keys(settings).length > 0) {
        await api.put('/api/settings', { settings });
        queryClient.invalidateQueries({ queryKey: ['settings'] });
      }
      setStep(2);
    } catch (err: any) {
      toast.error(err.message || 'Erro ao salvar configurações iniciais.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateQuickInvite = async () => {
    if (!inviteName.trim()) {
      setStep(3);
      return;
    }
    setSaving(true);
    try {
      const res = await api.post<{ inviteUrl: string }>('/api/invites', {
        name: inviteName.trim(),
        relationship: 'Cônjuge / Familiar',
        role: 'member',
      });
      setInviteUrl(res.inviteUrl);
      toast.success('Link de convite gerado!');
    } catch (err: any) {
      toast.error(err.message || 'Não foi possível gerar o convite.');
    } finally {
      setSaving(false);
    }
  };

  const handleFinish = async () => {
    setSaving(true);
    try {
      await api.put('/api/settings', {
        settings: {
          finance_default_split: splitMode,
          default_split_mode: splitMode,
        },
      });
      queryClient.invalidateQueries({ queryKey: ['settings'] });
      toast.success('Casa configurada! Bem-vindos ao CasaPlan.');
      closeWizard();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao salvar preferência financeira.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={isWelcome} onOpenChange={(open) => !open && closeWizard()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <div className="flex items-center justify-between pr-6">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-teal-500/10 text-teal-700 dark:text-teal-300 border border-teal-500/25">
              <Sparkles className="w-3 h-3" /> Passo {step} de 3
            </span>
          </div>
          <DialogTitle className="flex items-center gap-2 pt-1">
            {step === 1 && <><Home className="w-5 h-5 text-teal-600" /> Configurar sua Casa</>}
            {step === 2 && <><Users className="w-5 h-5 text-indigo-600" /> Convidar Cônjuge ou Familiar</>}
            {step === 3 && <><Scale className="w-5 h-5 text-emerald-600" /> Regra do Rateio Financeiro</>}
          </DialogTitle>
          <DialogDescription>
            {step === 1 && 'Defina sua cidade para a previsão do tempo e, se desejar, um PIN de 4 dígitos para proteger Bancos e Cofre no Tablet.'}
            {step === 2 && 'Gere um link rápido para enviar pelo WhatsApp. A pessoa cria a própria senha e entra na casa.'}
            {step === 3 && 'Como as contas compartilhadas da casa devem ser divididas por padrão?'}
          </DialogDescription>
        </DialogHeader>

        {step === 1 && (
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label>Cidade (widget de clima do Painel)</Label>
              <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Ex: São Paulo, Curitiba..." />
            </div>
            <div className="space-y-1.5">
              <Label className="flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-teal-600" /> PIN de 4 dígitos do Tablet (opcional)
              </Label>
              <Input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="Ex: 1234 (deixe vazio se já definiu)"
              />
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label>Nome de quem você quer convidar (opcional)</Label>
              <div className="flex gap-2">
                <Input
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="Ex: Maria"
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving || !inviteName.trim()}
                  onClick={handleCreateQuickInvite}
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Gerar Link'}
                </Button>
              </div>
            </div>

            {inviteUrl && (
              <div className="p-3 rounded-xl border border-teal-500/30 bg-teal-500/10 space-y-2">
                <p className="text-xs font-bold text-teal-800 dark:text-teal-200 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> Link pronto! Envie no WhatsApp:
                </p>
                <div className="flex gap-2">
                  <Input readOnly value={inviteUrl} className="text-xs font-mono h-8" />
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 shrink-0 gap-1"
                    onClick={() => {
                      navigator.clipboard.writeText(inviteUrl);
                      toast.success('Link copiado!');
                    }}
                  >
                    <Copy className="w-3.5 h-3.5" /> Copiar
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {step === 3 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 py-2">
            <button
              type="button"
              onClick={() => setSplitMode('proportional')}
              className={`p-4 rounded-xl border text-left transition-all ${
                splitMode === 'proportional'
                  ? 'border-teal-600 bg-teal-500/10 ring-1 ring-teal-600'
                  : 'hover:bg-muted/50'
              }`}
            >
              <p className="font-bold text-sm">Proporcional à Renda</p>
              <p className="text-xs text-muted-foreground mt-1">
                Quem ganha mais contribui com uma fatia proporcional nas despesas coletivas.
              </p>
            </button>
            <button
              type="button"
              onClick={() => setSplitMode('equal')}
              className={`p-4 rounded-xl border text-left transition-all ${
                splitMode === 'equal'
                  ? 'border-teal-600 bg-teal-500/10 ring-1 ring-teal-600'
                  : 'hover:bg-muted/50'
              }`}
            >
              <p className="font-bold text-sm">Divisão 50% / 50%</p>
              <p className="text-xs text-muted-foreground mt-1">
                Divide todas as contas da casa igualmente entre os adultos.
              </p>
            </button>
          </div>
        )}

        <DialogFooter className="flex items-center justify-between sm:justify-between gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={closeWizard}>
            Pular configuração
          </Button>
          <div className="flex gap-2">
            {step > 1 && (
              <Button type="button" variant="outline" size="sm" onClick={() => setStep((s) => (s === 3 ? 2 : 1))}>
                Voltar
              </Button>
            )}
            {step === 1 && (
              <Button type="button" disabled={saving} onClick={handleSaveStep1} className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5">
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                Próximo <ArrowRight className="w-4 h-4" />
              </Button>
            )}
            {step === 2 && (
              <Button type="button" onClick={() => setStep(3)} className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5">
                Próximo <ArrowRight className="w-4 h-4" />
              </Button>
            )}
            {step === 3 && (
              <Button type="button" disabled={saving} onClick={handleFinish} className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5">
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                Concluir e Usar
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
