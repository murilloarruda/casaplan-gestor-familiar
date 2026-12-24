import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Landmark,
  RefreshCw,
  Plus,
  Trash2,
  KeyRound,
  CreditCard,
  Wallet,
  CheckCircle2,
  FileSearch,
  ExternalLink,
  HelpCircle,
  Loader2,
  ArrowDownCircle,
  ArrowUpCircle,
  ShieldCheck,
} from 'lucide-react';
import { api, Category } from '@/lib/api';
import { formatCurrency, formatDateBR, formatMonthLabel } from '@/lib/format';
import { toast } from 'sonner';
import { useConfirm } from '@/components/ConfirmDialog';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface OpenFinanceOverview {
  members: Array<{ id: string; name: string; color?: string; role?: string }>;
  credentials: Array<{
    id: string;
    member_id: string;
    provider: string;
    label: string;
    client_id_masked: string;
    updated_at: string;
  }>;
  connections: Array<{
    id: string;
    member_id: string;
    credential_id: string;
    item_id: string;
    institution_name: string | null;
    institution_logo: string | null;
    status: string;
    last_sync_at: string | null;
    member_name: string;
    member_color?: string;
  }>;
  accounts: Array<{
    id: string;
    connection_id: string;
    member_id: string;
    pluggy_account_id: string;
    account_type: 'BANK' | 'CREDIT';
    subtype: string | null;
    name: string;
    number_mask: string | null;
    balance: number;
    credit_limit: number | null;
    available_credit_limit: number | null;
    currency_code: string;
    synced_at: string | null;
    institution_name: string | null;
    member_name: string;
  }>;
  totals: {
    totalBankBalance: number;
    totalCreditBalance: number;
    byMember: Array<{
      member_id: string;
      name: string;
      color?: string;
      bankBalance: number;
      creditBalance: number;
      accountsCount: number;
    }>;
  };
}

interface ReviewItem {
  external_id: string;
  raw_description: string;
  title: string;
  type: 'expense' | 'income';
  amount: number;
  due_date: string;
  payment_method: string;
  category_id: string;
  split_type: 'proportional' | 'equal' | 'none';
  visibility: 'family' | 'private';
  already_imported: boolean;
  is_internal_transfer?: boolean;
  selected: boolean;
}

export function OpenFinancePanel({
  month,
  defaultSplitMode = 'proportional',
}: {
  month: string;
  defaultSplitMode?: 'proportional' | 'equal' | 'none';
}) {
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();
  const [showGuide, setShowGuide] = useState(false);

  // Modal de Credenciais Meu Pluggy (por membro)
  const [credModalMember, setCredModalMember] = useState<{ id: string; name: string } | null>(null);
  const [credForm, setCredForm] = useState({ label: 'Meu Pluggy', client_id: '', client_secret: '' });

  // Modal de Vincular Banco (Item ID)
  const [connModalMember, setConnModalMember] = useState<{ id: string; name: string } | null>(null);
  const [itemIdInput, setItemIdInput] = useState('');

  // Modal de Revisão de Transações antes de Importar
  const [reviewAccount, setReviewAccount] = useState<{
    id: string;
    name: string;
    institution_name: string | null;
    member_id: string;
    member_name: string;
  } | null>(null);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewItems, setReviewItems] = useState<ReviewItem[]>([]);
  const [hideAlreadyImported, setHideAlreadyImported] = useState(true);

  const { data: overview, isLoading } = useQuery({
    queryKey: ['openfinance-overview'],
    queryFn: () => api.get<OpenFinanceOverview>('/api/openfinance/overview'),
  });

  const { data: catData } = useQuery({
    queryKey: ['categories'],
    queryFn: () => api.get<{ categories: Category[] }>('/api/categories'),
  });

  const categories = catData?.categories || [];
  const members = overview?.members || [];
  const credentials = overview?.credentials || [];
  const connections = overview?.connections || [];
  const accounts = overview?.accounts || [];

  const saveCredMutation = useMutation({
    mutationFn: () =>
      api.post('/api/openfinance/credentials', {
        member_id: credModalMember?.id,
        label: credForm.label || `Meu Pluggy — ${credModalMember?.name}`,
        client_id: credForm.client_id.trim(),
        client_secret: credForm.client_secret.trim(),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['openfinance-overview'] });
      toast.success('Credenciais Meu Pluggy validadas e salvas!');
      setCredModalMember(null);
      setCredForm({ label: 'Meu Pluggy', client_id: '', client_secret: '' });
    },
    onError: (err: any) => toast.error(err.message || 'Erro ao validar credenciais na Pluggy.'),
  });

  const addConnMutation = useMutation({
    mutationFn: () =>
      api.post<{ institution_name: string; accounts_count: number }>('/api/openfinance/connections', {
        member_id: connModalMember?.id,
        item_id: itemIdInput.trim(),
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['openfinance-overview'] });
      toast.success(`Banco "${res.institution_name}" conectado (${res.accounts_count} conta(s) encontrada(s))!`);
      setConnModalMember(null);
      setItemIdInput('');
    },
    onError: (err: any) => toast.error(err.message || 'Não foi possível conectar este Item ID.'),
  });

  const deleteConnMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/openfinance/connections/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['openfinance-overview'] });
      toast.success('Conexão bancária removida.');
    },
  });

  const syncAllMutation = useMutation({
    mutationFn: (payload?: { connection_id?: string; member_id?: string }) =>
      api.post<{ synced: number; total: number }>('/api/openfinance/sync', payload || {}),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['openfinance-overview'] });
      toast.success(`Saldos atualizados! (${res.synced}/${res.total} banco(s) sincronizado(s))`);
    },
    onError: (err: any) => toast.error(err.message || 'Erro ao sincronizar saldos.'),
  });

  const importMutation = useMutation({
    mutationFn: () => {
      const selected = reviewItems.filter((i) => i.selected && !i.already_imported);
      return api.post<{ imported: number; skipped: number }>('/api/openfinance/import', {
        member_id: reviewAccount?.member_id,
        items: selected.map((i) => ({
          external_id: i.external_id,
          title: i.title.trim() || i.raw_description,
          raw_description: i.raw_description,
          institution_name: reviewAccount?.institution_name || '',
          type: i.type,
          amount: i.amount,
          due_date: i.due_date,
          category_id: i.category_id || null,
          payment_method: i.payment_method,
          split_type: i.type === 'expense' ? i.split_type : 'none',
          visibility: i.visibility,
        })),
      });
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['transactions-hub'] });
      queryClient.invalidateQueries({ queryKey: ['finance-summary'] });
      toast.success(`${res.imported} lançamento(s) importado(s) com sucesso!`);
      setReviewAccount(null);
      setReviewItems([]);
    },
    onError: (err: any) => toast.error(err.message || 'Erro ao importar lançamentos.'),
  });

  const openReviewModal = async (acc: OpenFinanceOverview['accounts'][number]) => {
    setReviewAccount({
      id: acc.id,
      name: acc.name,
      institution_name: acc.institution_name,
      member_id: acc.member_id,
      member_name: acc.member_name,
    });
    setReviewLoading(true);
    setReviewItems([]);
    try {
      const res = await api.get<{
        transactions: Array<{
          external_id: string;
          raw_description: string;
          suggested_title: string;
          type: 'expense' | 'income';
          amount: number;
          due_date: string;
          payment_method: string;
          suggested_category_id: string | null;
          already_imported: boolean;
          is_internal_transfer?: boolean;
        }>;
      }>(`/api/openfinance/accounts/${acc.id}/preview-transactions?month=${month}`);

      const items: ReviewItem[] = (res.transactions || []).map((t) => ({
        external_id: t.external_id,
        raw_description: t.raw_description,
        title: t.suggested_title,
        type: t.type,
        amount: t.amount,
        due_date: t.due_date,
        payment_method: t.payment_method,
        category_id: t.suggested_category_id || '',
        split_type: t.type === 'expense' ? defaultSplitMode : 'none',
        visibility: 'family',
        already_imported: t.already_imported,
        is_internal_transfer: Boolean(t.is_internal_transfer),
        selected: !t.already_imported && !t.is_internal_transfer,
      }));
      setReviewItems(items);
    } catch (err: any) {
      toast.error(err.message || 'Não foi possível buscar o extrato deste banco.');
      setReviewAccount(null);
    } finally {
      setReviewLoading(false);
    }
  };

  const visibleReviewItems = useMemo(
    () => (hideAlreadyImported ? reviewItems.filter((i) => !i.already_imported) : reviewItems),
    [reviewItems, hideAlreadyImported]
  );

  const selectedCount = useMemo(
    () => reviewItems.filter((i) => i.selected && !i.already_imported).length,
    [reviewItems]
  );

  const updateReviewItem = (extId: string, patch: Partial<ReviewItem>) => {
    setReviewItems((prev) => prev.map((it) => (it.external_id === extId ? { ...it, ...patch } : it)));
  };

  return (
    <div className="space-y-5">
      {/* Banner Topo + Saldo Consolidado da Família */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        <Card className="border-emerald-500/30 bg-gradient-to-br from-emerald-500/10 via-card to-card">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                Saldo em Contas (Família)
              </p>
              <Wallet className="w-4 h-4 text-emerald-600" />
            </div>
            <p className="text-2xl font-black tabular-nums mt-1 text-emerald-700 dark:text-emerald-300">
              {formatCurrency(overview?.totals?.totalBankBalance || 0)}
            </p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Soma de contas correntes e poupanças sincronizadas
            </p>
          </CardContent>
        </Card>

        <Card className="border-amber-500/30 bg-gradient-to-br from-amber-500/10 via-card to-card">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                Faturas em Aberto (Cartões)
              </p>
              <CreditCard className="w-4 h-4 text-amber-600" />
            </div>
            <p className="text-2xl font-black tabular-nums mt-1 text-amber-700 dark:text-amber-300">
              {formatCurrency(overview?.totals?.totalCreditBalance || 0)}
            </p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Total atual informado pelos bancos via Open Finance
            </p>
          </CardContent>
        </Card>

        <Card className="border-teal-500/30">
          <CardContent className="p-4 flex flex-col justify-between h-full gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold flex items-center gap-1.5 text-teal-700 dark:text-teal-300">
                <ShieldCheck className="w-4 h-4" /> Open Finance Gratuito
              </span>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs gap-1 text-muted-foreground"
                onClick={() => setShowGuide((v) => !v)}
              >
                <HelpCircle className="w-3.5 h-3.5" /> {showGuide ? 'Ocultar Guia' : 'Como conectar?'}
              </Button>
            </div>
            <Button
              onClick={() => syncAllMutation.mutate({})}
              disabled={syncAllMutation.isPending || connections.length === 0}
              className="w-full bg-teal-600 hover:bg-teal-700 text-white font-bold gap-2"
            >
              <RefreshCw className={`w-4 h-4 ${syncAllMutation.isPending ? 'animate-spin' : ''}`} />
              Atualizar Saldos da Família
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Guia Rápido Meu Pluggy (100% gratuito por adulto) */}
      {(showGuide || credentials.length === 0) && (
        <Card className="border-sky-500/30 bg-sky-500/[0.04]">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2 text-sky-800 dark:text-sky-300">
              <Landmark className="w-4 h-4" /> Como conectar cada adulto gratuitamente via Meu Pluggy
            </CardTitle>
            <CardDescription className="text-xs">
              Cada adulto da família cria sua conta pessoal gratuita no Meu Pluggy (Open Finance regulado pelo Banco Central — você nunca digita senha de banco aqui).
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-background border space-y-1">
              <p className="font-extrabold text-sky-700 dark:text-sky-300">1. Conectar bancos no Meu Pluggy</p>
              <p className="text-muted-foreground">
                Acesse{' '}
                <a href="https://meu.pluggy.ai" target="_blank" rel="noreferrer" className="text-teal-600 font-bold hover:underline inline-flex items-center gap-0.5">
                  meu.pluggy.ai <ExternalLink className="w-3 h-3" />
                </a>
                , crie sua conta gratuita e conecte seus bancos (Nubank, Itaú, Inter, BB, etc.).
              </p>
            </div>
            <div className="p-3 rounded-xl bg-background border space-y-1">
              <p className="font-extrabold text-sky-700 dark:text-sky-300">2. Pegar Client ID e Secret</p>
              <p className="text-muted-foreground">
                Entre em{' '}
                <a href="https://dashboard.pluggy.ai" target="_blank" rel="noreferrer" className="text-teal-600 font-bold hover:underline inline-flex items-center gap-0.5">
                  dashboard.pluggy.ai <ExternalLink className="w-3 h-3" />
                </a>{' '}
                com o mesmo e-mail, crie uma Aplicação e copie o <strong>Client ID</strong> e <strong>Client Secret</strong>.
              </p>
            </div>
            <div className="p-3 rounded-xl bg-background border space-y-1">
              <p className="font-extrabold text-sky-700 dark:text-sky-300">3. Vincular Item ID e Revisar</p>
              <p className="text-muted-foreground">
                Cole o <strong>Item ID</strong> de cada banco conectado abaixo. Os saldos atualizam na hora e você <strong>revisa e renomeia</strong> cada gasto antes de importar!
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Lista por Membro da Família */}
      {isLoading ? (
        <div className="py-12 text-center text-xs text-muted-foreground">Carregando conexões Open Finance...</div>
      ) : (
        <div className="space-y-4">
          {members.map((member) => {
            const cred = credentials.find((c) => c.member_id === member.id);
            const memberConns = connections.filter((c) => c.member_id === member.id);
            const memberAccounts = accounts.filter((a) => a.member_id === member.id);
            const memberTotals = overview?.totals?.byMember?.find((b) => b.member_id === member.id);

            return (
              <Card key={member.id} className="border-b-[3px] overflow-hidden">
                <CardHeader className="pb-3 bg-muted/25 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      className="w-9 h-9 rounded-xl text-white font-black text-sm flex items-center justify-center shrink-0 shadow-xs"
                      style={{ backgroundColor: member.color || '#0d9488' }}
                    >
                      {member.name.slice(0, 2).toUpperCase()}
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle className="text-base">{member.name}</CardTitle>
                        {cred ? (
                          <Badge className="bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[10px]">
                            ✓ Meu Pluggy ativo ({cred.client_id_masked})
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-[10px] text-muted-foreground">
                            Não configurado
                          </Badge>
                        )}
                      </div>
                      {memberTotals && memberTotals.accountsCount > 0 && (
                        <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
                          Saldo em conta: <strong className="text-emerald-700 dark:text-emerald-400">{formatCurrency(memberTotals.bankBalance)}</strong>
                          {memberTotals.creditBalance > 0 && (
                            <>
                              {' • '}Faturas: <strong className="text-amber-700 dark:text-amber-400">{formatCurrency(memberTotals.creditBalance)}</strong>
                            </>
                          )}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 text-xs font-bold gap-1.5"
                      onClick={() => {
                        setCredModalMember({ id: member.id, name: member.name });
                        setCredForm({
                          label: cred?.label || `Meu Pluggy — ${member.name}`,
                          client_id: '',
                          client_secret: '',
                        });
                      }}
                    >
                      <KeyRound className="w-3.5 h-3.5 text-teal-600" />
                      {cred ? 'Trocar Chaves' : 'Configurar Meu Pluggy'}
                    </Button>

                    {cred && (
                      <Button
                        size="sm"
                        className="h-8 text-xs font-bold gap-1.5 bg-teal-600 hover:bg-teal-700 text-white"
                        onClick={() => {
                          setConnModalMember({ id: member.id, name: member.name });
                          setItemIdInput('');
                        }}
                      >
                        <Plus className="w-3.5 h-3.5" /> Vincular Banco
                      </Button>
                    )}
                  </div>
                </CardHeader>

                <CardContent className="p-4 space-y-3">
                  {memberConns.length === 0 ? (
                    <p className="text-xs text-muted-foreground py-3 text-center">
                      {cred
                        ? 'Nenhum banco vinculado ainda. Clique em "+ Vincular Banco" e cole o Item ID do Meu Pluggy.'
                        : 'Configure as chaves gratuitas do Meu Pluggy deste membro para sincronizar saldos e extratos.'}
                    </p>
                  ) : (
                    memberConns.map((conn) => {
                      const connAccounts = memberAccounts.filter((a) => a.connection_id === conn.id);
                      return (
                        <div key={conn.id} className="rounded-2xl border bg-background p-3.5 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b">
                            <div className="flex items-center gap-2.5">
                              {conn.institution_logo ? (
                                <img
                                  src={conn.institution_logo}
                                  alt={conn.institution_name || 'Banco'}
                                  className="w-7 h-7 rounded-lg object-contain bg-white p-0.5 border"
                                />
                              ) : (
                                <div className="w-7 h-7 rounded-lg bg-teal-500/15 text-teal-600 flex items-center justify-center">
                                  <Landmark className="w-4 h-4" />
                                </div>
                              )}
                              <div>
                                <p className="text-sm font-extrabold leading-tight">
                                  {conn.institution_name || 'Banco Conectado'}
                                </p>
                                <p className="text-[11px] text-muted-foreground">
                                  {conn.last_sync_at
                                    ? `Atualizado em ${new Date(conn.last_sync_at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`
                                    : 'Aguardando sincronização'}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-xs gap-1"
                                disabled={syncAllMutation.isPending}
                                onClick={() => syncAllMutation.mutate({ connection_id: conn.id })}
                              >
                                <RefreshCw className={`w-3 h-3 ${syncAllMutation.isPending ? 'animate-spin' : ''}`} />
                                Atualizar
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-destructive"
                                title="Desvincular banco"
                                aria-label={`Desvincular banco ${conn.institution_name}`}
                                onClick={async () => {
                                  const ok = await confirmDialog({
                                    title: `Desvincular "${conn.institution_name}"?`,
                                    description: 'As contas vinculadas sairão do painel do Open Finance (seus lançamentos já importados continuam intactos).',
                                    confirmText: 'Desvincular',
                                    variant: 'destructive',
                                  });
                                  if (ok) deleteConnMutation.mutate(conn.id);
                                }}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                            {connAccounts.map((acc) => (
                              <div
                                key={acc.id}
                                className="p-3 rounded-xl border bg-muted/20 flex flex-col justify-between gap-2.5"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      {acc.account_type === 'CREDIT' ? (
                                        <CreditCard className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                      ) : (
                                        <Wallet className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                      )}
                                      <p className="text-xs font-bold truncate">{acc.name}</p>
                                    </div>
                                    {acc.number_mask && (
                                      <p className="text-[10px] text-muted-foreground font-mono mt-0.5">
                                        {acc.number_mask}
                                      </p>
                                    )}
                                  </div>
                                  <div className="text-right shrink-0">
                                    <p
                                      className={`text-sm font-black tabular-nums ${
                                        acc.account_type === 'CREDIT'
                                          ? 'text-amber-700 dark:text-amber-400'
                                          : 'text-emerald-700 dark:text-emerald-400'
                                      }`}
                                    >
                                      {formatCurrency(acc.balance)}
                                    </p>
                                    {acc.account_type === 'CREDIT' && acc.available_credit_limit != null && (
                                      <p className="text-[10px] text-muted-foreground tabular-nums">
                                        Disp.: {formatCurrency(acc.available_credit_limit)}
                                      </p>
                                    )}
                                  </div>
                                </div>

                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="w-full h-8 text-xs font-bold gap-1.5 border-teal-500/40 text-teal-700 dark:text-teal-300 hover:bg-teal-500/10"
                                  onClick={() => openReviewModal(acc)}
                                >
                                  <FileSearch className="w-3.5 h-3.5" />
                                  Revisar &amp; Importar ({formatMonthLabel(month)})
                                </Button>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* ==================== MODAL 1: CREDENCIAIS MEU PLUGGY POR MEMBRO ==================== */}
      <Dialog open={Boolean(credModalMember)} onOpenChange={(o) => !o && setCredModalMember(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Meu Pluggy — {credModalMember?.name}</DialogTitle>
            <DialogDescription className="text-xs">
              Informe o Client ID e Client Secret da aplicação gratuita criada em dashboard.pluggy.ai. Validaremos na hora antes de salvar.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveCredMutation.mutate();
            }}
            className="space-y-3.5"
          >
            <div className="space-y-1.5">
              <Label>Identificação (opcional)</Label>
              <Input
                value={credForm.label}
                onChange={(e) => setCredForm({ ...credForm, label: e.target.value })}
                placeholder="Ex: Meu Pluggy — Murillo"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Client ID *</Label>
              <Input
                value={credForm.client_id}
                onChange={(e) => setCredForm({ ...credForm, client_id: e.target.value })}
                placeholder="Cole o Client ID do dashboard.pluggy.ai"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Client Secret *</Label>
              <Input
                type="password"
                value={credForm.client_secret}
                onChange={(e) => setCredForm({ ...credForm, client_secret: e.target.value })}
                placeholder="Cole o Client Secret"
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCredModalMember(null)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={saveCredMutation.isPending} className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5">
                {saveCredMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                Validar &amp; Salvar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ==================== MODAL 2: VINCULAR BANCO (ITEM ID) ==================== */}
      <Dialog open={Boolean(connModalMember)} onOpenChange={(o) => !o && setConnModalMember(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Vincular Banco — {connModalMember?.name}</DialogTitle>
            <DialogDescription className="text-xs">
              Após conectar seu banco em meu.pluggy.ai, copie o <strong>Item ID</strong> (código UUID da conexão) no Dashboard da Pluggy e cole abaixo.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addConnMutation.mutate();
            }}
            className="space-y-3.5"
          >
            <div className="space-y-1.5">
              <Label>Item ID do Banco (Pluggy) *</Label>
              <Input
                value={itemIdInput}
                onChange={(e) => setItemIdInput(e.target.value)}
                placeholder="Ex: 5f8a2b1c-4d3e-4f5a-9b8c-1d2e3f4a5b6c"
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setConnModalMember(null)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={addConnMutation.isPending} className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5">
                {addConnMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                Conectar &amp; Puxar Saldos
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ==================== MODAL 3: REVISÃO DE TRANSAÇÕES ANTES DE IMPORTAR ==================== */}
      <Dialog open={Boolean(reviewAccount)} onOpenChange={(o) => !o && setReviewAccount(null)}>
        <DialogContent
          className="max-w-4xl max-h-[90vh] flex flex-col p-4 sm:p-6"
          onPointerDownOutside={(e) => {
            if (reviewItems.some((it) => it.selected && !it.already_imported)) {
              e.preventDefault();
            }
          }}
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base sm:text-lg">
              <FileSearch className="w-5 h-5 text-teal-600" />
              Revisar Lançamentos — {reviewAccount?.institution_name} ({reviewAccount?.name})
            </DialogTitle>
            <DialogDescription className="text-xs">
              Renomeie estabelecimentos para algo fácil de entender, ajuste categoria e rateio e desmarque o que não quiser lançar em{' '}
              <strong className="capitalize">{formatMonthLabel(month)}</strong>.
            </DialogDescription>
          </DialogHeader>

          {reviewLoading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="w-6 h-6 animate-spin text-teal-600" />
              <span>Consultando extrato no Open Finance (Meu Pluggy)...</span>
            </div>
          ) : (
            <>
              {/* Barra de controles do Modal de Revisão */}
              <div className="flex flex-wrap items-center justify-between gap-2 py-2 border-y text-xs">
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-1.5 cursor-pointer font-medium">
                    <Checkbox
                      checked={hideAlreadyImported}
                      onCheckedChange={(v) => setHideAlreadyImported(Boolean(v))}
                    />
                    <span>Ocultar já importados</span>
                  </label>
                  <Badge variant="secondary" className="font-bold">
                    {selectedCount} selecionado(s)
                  </Badge>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 text-xs"
                    onClick={() =>
                      setReviewItems((prev) =>
                        prev.map((i) => (i.already_imported ? i : { ...i, selected: true }))
                      )
                    }
                  >
                    Marcar novos
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 text-xs"
                    onClick={() => setReviewItems((prev) => prev.map((i) => ({ ...i, selected: false })))}
                  >
                    Desmarcar todos
                  </Button>
                </div>
              </div>

              {/* Lista editável de transações */}
              <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 py-2">
                {visibleReviewItems.length === 0 ? (
                  <div className="py-12 text-center text-sm text-muted-foreground">
                    Nenhum lançamento novo encontrado para {formatMonthLabel(month)}. 🎉
                  </div>
                ) : (
                  visibleReviewItems.map((item) => {
                    const rawItemCats = categories.filter((c) => c.type === item.type);
                    const itemCats: Array<Category & { displayLabel: string }> = [];
                    const parents = rawItemCats.filter((c) => !c.parent_id);
                    for (const p of parents) {
                      itemCats.push({ ...p, displayLabel: p.name });
                      for (const sub of rawItemCats.filter((c) => c.parent_id === p.id)) {
                        itemCats.push({ ...sub, displayLabel: `${p.name} › ${sub.name}` });
                      }
                    }
                    const seenIds = new Set(itemCats.map((x) => x.id));
                    for (const rest of rawItemCats) {
                      if (!seenIds.has(rest.id)) itemCats.push({ ...rest, displayLabel: rest.name });
                    }
                    return (
                      <div
                        key={item.external_id}
                        className={`p-3 rounded-2xl border space-y-2.5 transition-all ${
                          item.already_imported
                            ? 'bg-muted/30 opacity-65'
                            : item.selected
                            ? 'bg-card border-teal-500/40 shadow-2xs'
                            : 'bg-muted/15 opacity-75'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                          <div className="flex items-center gap-2.5 flex-1 min-w-0">
                            <Checkbox
                              disabled={item.already_imported}
                              checked={item.selected}
                              onCheckedChange={(v) =>
                                updateReviewItem(item.external_id, { selected: Boolean(v) })
                              }
                            />
                            <div className="flex-1 min-w-0 space-y-1">
                              <Input
                                value={item.title}
                                disabled={item.already_imported}
                                onChange={(e) =>
                                  updateReviewItem(item.external_id, { title: e.target.value })
                                }
                                placeholder="Nome amigável do estabelecimento"
                                className="h-9 text-sm font-bold"
                              />
                              <p className="text-[11px] text-muted-foreground truncate">
                                Original do banco: <span className="font-mono">{item.raw_description}</span> •{' '}
                                {formatDateBR(item.due_date)}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 pl-7 sm:pl-0">
                            {item.already_imported && (
                              <Badge className="bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 text-[10px] gap-1">
                                <CheckCircle2 className="w-3 h-3" /> Já importado
                              </Badge>
                            )}
                            {!item.already_imported && item.is_internal_transfer && (
                              <Badge className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/35 text-[10px]">
                                ⚠️ Pagto Fatura / Transf. interna
                              </Badge>
                            )}
                            <span
                              className={`inline-flex items-center gap-1 text-sm font-black tabular-nums ${
                                item.type === 'income' ? 'text-emerald-600' : 'text-rose-600'
                              }`}
                            >
                              {item.type === 'income' ? (
                                <ArrowUpCircle className="w-4 h-4" />
                              ) : (
                                <ArrowDownCircle className="w-4 h-4" />
                              )}
                              {formatCurrency(item.amount)}
                            </span>
                          </div>
                        </div>

                        {!item.already_imported && item.selected && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pl-7">
                            <Select
                              value={item.category_id || 'none'}
                              onValueChange={(v) =>
                                updateReviewItem(item.external_id, { category_id: v === 'none' ? '' : v })
                              }
                            >
                              <SelectTrigger className="h-8 text-xs">
                                <SelectValue placeholder="Categoria..." />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="none">Sem categoria</SelectItem>
                                {itemCats.map((c) => (
                                  <SelectItem key={c.id} value={c.id}>
                                    {c.displayLabel}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>

                            {item.type === 'expense' ? (
                              <Select
                                value={
                                  item.visibility === 'private'
                                    ? 'private'
                                    : item.split_type === 'equal'
                                    ? 'equal'
                                    : item.split_type === 'proportional'
                                    ? 'proportional'
                                    : 'individual_family'
                                }
                                onValueChange={(v) => {
                                  if (v === 'private') {
                                    updateReviewItem(item.external_id, { split_type: 'none', visibility: 'private' });
                                  } else if (v === 'individual_family') {
                                    updateReviewItem(item.external_id, { split_type: 'none', visibility: 'family' });
                                  } else {
                                    updateReviewItem(item.external_id, {
                                      split_type: v as 'proportional' | 'equal',
                                      visibility: 'family',
                                    });
                                  }
                                }}
                              >
                                <SelectTrigger className="h-8 text-xs">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="proportional">Casa — Dividir Proporcional</SelectItem>
                                  <SelectItem value="equal">Casa — Dividir 50/50</SelectItem>
                                  <SelectItem value="individual_family">Individual (sem rateio)</SelectItem>
                                  <SelectItem value="private">Individual Privado (só eu)</SelectItem>
                                </SelectContent>
                              </Select>
                            ) : (
                              <div className="h-8 px-3 rounded-md border bg-emerald-500/5 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center">
                                Entrada / Recebimento de {reviewAccount?.member_name}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              <DialogFooter className="pt-2 border-t gap-2">
                <Button type="button" variant="outline" onClick={() => setReviewAccount(null)}>
                  Cancelar
                </Button>
                <Button
                  type="button"
                  disabled={selectedCount === 0 || importMutation.isPending}
                  onClick={() => importMutation.mutate()}
                  className="bg-teal-600 hover:bg-teal-700 text-white font-bold gap-1.5"
                >
                  {importMutation.isPending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  Importar {selectedCount} Lançamento(s)
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
