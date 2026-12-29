import { useQuery, useMutation } from '@tanstack/react-query';
import { CreditCard, CheckCircle2, HardDrive, Users, Sparkles, Loader2, ExternalLink, AlertTriangle } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

interface PlanCatalogItem {
  code: 'free' | 'casa' | 'casa_pro';
  name: string;
  priceBrl: number;
  maxAdults: number;
  storageLimitMb: number;
  allowTablet: boolean;
  allowOpenFinance: boolean;
  features: string[];
}

interface BillingStatus {
  plan_code: string;
  effective_plan: string;
  subscription_status: 'trialing' | 'active' | 'past_due' | 'canceled' | 'lifetime';
  trial_expired: boolean;
  trial_ends_at: string | null;
  current_period_end: string | null;
  storage_used_mb: number;
  storage_limit_mb: number;
  adults_count: number;
  mp_configured: boolean;
  catalog: PlanCatalogItem[];
}

const STATUS_LABELS: Record<string, { label: string; className: string }> = {
  lifetime: { label: 'Vitalício / Cortesia', className: 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30' },
  active: { label: 'Assinatura Ativa', className: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' },
  trialing: { label: 'Período de Teste (14 dias)', className: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30' },
  past_due: { label: 'Pagamento Pendente', className: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' },
  canceled: { label: 'Cancelada', className: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30' },
};

export default function BillingPlanPanel() {
  const { isAdmin } = useAuth();

  const { data, isLoading } = useQuery({
    queryKey: ['billing-status'],
    queryFn: () => api.get<BillingStatus>('/api/billing/status'),
  });

  const checkoutMutation = useMutation({
    mutationFn: (plan_code: 'casa' | 'casa_pro') =>
      api.post<{ init_point: string }>('/api/billing/mercadopago/checkout', { plan_code }),
    onSuccess: (res) => {
      if (res.init_point) {
        window.location.href = res.init_point;
      }
    },
    onError: (err: any) => {
      toast.error(err.message || 'Erro ao iniciar assinatura no Mercado Pago.');
    },
  });

  if (isLoading || !data) {
    return <div className="py-10 text-center text-xs text-muted-foreground">Carregando informações do plano...</div>;
  }

  const badge = STATUS_LABELS[data.subscription_status] || STATUS_LABELS.trialing;
  const pctStorage = Math.min(100, Math.round((data.storage_used_mb / Math.max(1, data.storage_limit_mb)) * 100));

  return (
    <div className="space-y-6">
      {/* Resumo atual */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-lg flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-teal-600" /> Plano &amp; Assinatura da Casa
              </CardTitle>
              <CardDescription>
                Acompanhe o status da sua assinatura, uso de armazenamento e faça upgrade via Mercado Pago.
              </CardDescription>
            </div>
            <Badge variant="outline" className={badge.className}>
              {badge.label}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {data.trial_expired && (
            <div className="p-3 rounded-xl border border-amber-500/40 bg-amber-500/10 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                Seu período de teste de 14 dias terminou. A casa está operando com os limites do plano Grátis até escolher um plano.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-3.5 rounded-xl border bg-muted/20">
              <p className="text-[11px] font-bold uppercase text-muted-foreground">Plano Efetivo</p>
              <p className="text-lg font-black mt-0.5">
                {data.catalog.find((p) => p.code === data.effective_plan)?.name || data.effective_plan}
              </p>
              {data.trial_ends_at && data.subscription_status === 'trialing' && !data.trial_expired && (
                <p className="text-[11px] text-sky-600 dark:text-sky-400 mt-0.5">
                  Teste até {new Date(data.trial_ends_at).toLocaleDateString('pt-BR')}
                </p>
              )}
            </div>

            <div className="p-3.5 rounded-xl border bg-muted/20">
              <p className="text-[11px] font-bold uppercase text-muted-foreground flex items-center gap-1">
                <Users className="w-3.5 h-3.5" /> Adultos na Casa
              </p>
              <p className="text-lg font-black mt-0.5">
                {data.adults_count} / {data.catalog.find((p) => p.code === data.effective_plan)?.maxAdults || 50}
              </p>
            </div>

            <div className="p-3.5 rounded-xl border bg-muted/20 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase text-muted-foreground">
                <span className="flex items-center gap-1"><HardDrive className="w-3.5 h-3.5" /> Armazenamento</span>
                <span>{pctStorage}%</span>
              </div>
              <p className="text-sm font-black">
                {data.storage_used_mb} MB <span className="font-normal text-muted-foreground">de {data.storage_limit_mb} MB</span>
              </p>
              <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                <div className="h-full bg-teal-600 rounded-full" style={{ width: `${pctStorage}%` }} />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Grade de Planos */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {data.catalog.map((plan) => {
          const isCurrent = data.effective_plan === plan.code;
          const isPro = plan.code === 'casa_pro';
          return (
            <Card
              key={plan.code}
              className={`flex flex-col justify-between ${
                isPro ? 'border-teal-500/60 shadow-md ring-1 ring-teal-500/20' : ''
              }`}
            >
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base font-black">{plan.name}</CardTitle>
                  {isCurrent && <Badge className="bg-teal-600 text-white text-[10px]">Atual</Badge>}
                  {!isCurrent && isPro && (
                    <Badge variant="outline" className="text-teal-600 border-teal-500/40 text-[10px] gap-1">
                      <Sparkles className="w-3 h-3" /> Completo
                    </Badge>
                  )}
                </div>
                <div className="pt-1">
                  <span className="text-2xl font-black">
                    {plan.priceBrl === 0 ? 'Grátis' : `R$ ${plan.priceBrl.toFixed(2).replace('.', ',')}`}
                  </span>
                  {plan.priceBrl > 0 && <span className="text-xs text-muted-foreground"> / mês</span>}
                </div>
              </CardHeader>

              <CardContent className="flex-1 flex flex-col justify-between space-y-4">
                <ul className="space-y-2 text-xs text-muted-foreground">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>

                {plan.code !== 'free' && isAdmin && data.subscription_status !== 'lifetime' && (
                  <Button
                    type="button"
                    disabled={checkoutMutation.isPending || (isCurrent && data.subscription_status === 'active')}
                    onClick={() => checkoutMutation.mutate(plan.code as 'casa' | 'casa_pro')}
                    className={`w-full gap-1.5 font-bold ${
                      isPro ? 'bg-teal-600 hover:bg-teal-700 text-white' : ''
                    }`}
                    variant={isPro ? 'default' : 'outline'}
                  >
                    {checkoutMutation.isPending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ExternalLink className="w-4 h-4" />
                    )}
                    {isCurrent && data.subscription_status === 'active'
                      ? 'Plano Ativo'
                      : `Assinar ${plan.name} (Mercado Pago)`}
                  </Button>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {!data.mp_configured && (
        <p className="text-[11px] text-muted-foreground text-center">
          Integração Mercado Pago pronta para ativação: basta configurar <code>MP_ACCESS_TOKEN</code> no <code>.env</code> de produção.
        </p>
      )}
    </div>
  );
}
