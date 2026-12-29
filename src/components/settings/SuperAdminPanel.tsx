import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Crown, Users, HardDrive, Building2, CheckCircle2 } from 'lucide-react';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

interface SaasFamilyRow {
  id: string;
  name: string;
  plan_code: 'free' | 'casa' | 'casa_pro';
  subscription_status: 'trialing' | 'active' | 'past_due' | 'canceled' | 'lifetime';
  trial_ends_at: string | null;
  storage_limit_mb: number;
  storage_used_mb: number;
  adults_count: number;
  tablets_count: number;
  created_at: string;
}

export default function SuperAdminPanel() {
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['super-admin-families'],
    queryFn: () => api.get<{ families: SaasFamilyRow[] }>('/api/super-admin/families'),
  });

  const updatePlanMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, any> }) =>
      api.put(`/api/super-admin/families/${id}/plan`, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['super-admin-families'] });
      queryClient.invalidateQueries({ queryKey: ['billing-status'] });
      toast.success('Plano da família atualizado!');
    },
    onError: (err: any) => toast.error(err.message || 'Erro ao atualizar plano.'),
  });

  const families = data?.families || [];
  const totalAdults = families.reduce((acc, f) => acc + f.adults_count, 0);
  const totalStorageMb = families.reduce((acc, f) => acc + f.storage_used_mb, 0);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-teal-500/10 text-teal-600"><Building2 className="w-5 h-5" /></div>
            <div>
              <p className="text-[11px] font-bold uppercase text-muted-foreground">Famílias Cadastradas</p>
              <p className="text-xl font-black">{families.length}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-600"><Users className="w-5 h-5" /></div>
            <div>
              <p className="text-[11px] font-bold uppercase text-muted-foreground">Usuários Adultos</p>
              <p className="text-xl font-black">{totalAdults}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-600"><HardDrive className="w-5 h-5" /></div>
            <div>
              <p className="text-[11px] font-bold uppercase text-muted-foreground">Disco Total Usado</p>
              <p className="text-xl font-black">{totalStorageMb.toFixed(2)} MB</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Crown className="w-5 h-5 text-amber-500" /> Gestão de Casas (Super-Admin)
          </CardTitle>
          <CardDescription>
            Controle planos, cortesias vitalícias e períodos de teste das famílias hospedadas no servidor.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-xs text-muted-foreground py-6 text-center">Carregando famílias...</p>
          ) : (
            <div className="space-y-3">
              {families.map((fam) => (
                <div
                  key={fam.id}
                  className="p-3.5 rounded-xl border bg-muted/20 flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm">{fam.name}</span>
                      <Badge variant="outline" className="text-[10px] font-mono">{fam.id}</Badge>
                      <Badge className="text-[10px] bg-teal-600 text-white">{fam.plan_code}</Badge>
                      <Badge variant="secondary" className="text-[10px]">{fam.subscription_status}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {fam.adults_count} adulto(s) • {fam.tablets_count} tablet(s) • Disco: {fam.storage_used_mb} / {fam.storage_limit_mb} MB
                      {fam.trial_ends_at && fam.subscription_status === 'trialing'
                        ? ` • Trial até ${new Date(fam.trial_ends_at).toLocaleDateString('pt-BR')}`
                        : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs gap-1"
                      disabled={updatePlanMutation.isPending}
                      onClick={() =>
                        updatePlanMutation.mutate({
                          id: fam.id,
                          payload: { plan_code: 'casa_pro', subscription_status: 'lifetime', storage_limit_mb: 5120 },
                        })
                      }
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-teal-600" /> Vitalício
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs"
                      disabled={updatePlanMutation.isPending}
                      onClick={() =>
                        updatePlanMutation.mutate({
                          id: fam.id,
                          payload: { plan_code: 'casa_pro', subscription_status: 'trialing', extra_trial_days: 14 },
                        })
                      }
                    >
                      +14d Trial
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs"
                      disabled={updatePlanMutation.isPending}
                      onClick={() =>
                        updatePlanMutation.mutate({
                          id: fam.id,
                          payload: { plan_code: 'casa', subscription_status: 'active' },
                        })
                      }
                    >
                      Ativar Casa
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
