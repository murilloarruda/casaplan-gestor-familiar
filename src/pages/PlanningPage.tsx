import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  PiggyBank,
  Gauge,
  Repeat,
  Upload,
  Plus,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  Landmark,
  Sparkles,
  Receipt,
} from 'lucide-react';
import { InsightsAndAnnualPanel, IrpfAndReimbursementsPanel } from '@/components/finance/FinancialIntelligenceExtras';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { api, CreditCard } from '@/lib/api';
import { formatCurrency, formatDateBR, formatMonthLabel, getCurrentMonth, shiftMonth } from '@/lib/format';
import { toast } from 'sonner';
import { PageHeader } from '@/components/PageHeader';
import { useConfirm } from '@/components/ConfirmDialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export default function PlanningPage() {
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();
  const [month, setMonth] = useState(getCurrentMonth());

  // Cofrinhos
  const [goalOpen, setGoalOpen] = useState(false);
  const [goalForm, setGoalForm] = useState({ title: '', target_amount: '', current_amount: '0', target_date: '', color: '#0f766e' });
  const [contribGoal, setContribGoal] = useState<any | null>(null);
  const [contribAmount, setContribAmount] = useState('');
  const [contribNote, setContribNote] = useState('');

  // Teto de gastos
  const [editingLimits, setEditingLimits] = useState<Record<string, string>>({});

  // CSV
  const [csvItems, setCsvItems] = useState<Array<{ due_date: string; title: string; amount: number; type: 'expense' | 'income' }>>([]);
  const [csvCardId, setCsvCardId] = useState('none');
  const [csvSplit, setCsvSplit] = useState('none');

  // Patrimônio / Contas Bancárias
  const [accForm, setAccForm] = useState({ name: '', account_type: 'checking', institution: '', balance: '' });
  const [editingBal, setEditingBal] = useState<Record<string, string>>({});

  const { data: goalsData } = useQuery({
    queryKey: ['goals'],
    queryFn: () => api.get<{ goals: any[] }>('/api/goals'),
  });

  const { data: budgetsData } = useQuery({
    queryKey: ['budgets', month],
    queryFn: () => api.get<{ budgets: any[] }>(`/api/budgets?month=${month}`),
  });

  const { data: radarData } = useQuery({
    queryKey: ['subscriptions-radar'],
    queryFn: () => api.get<{ items: any[]; totalMonthly: number; totalYearly: number }>('/api/finance/subscriptions-radar'),
  });

  const { data: cardsData } = useQuery({
    queryKey: ['credit-cards', month],
    queryFn: () => api.get<{ cards: CreditCard[] }>(`/api/credit-cards?month=${month}`),
  });

  const { data: forecastData } = useQuery({
    queryKey: ['finance-forecast'],
    queryFn: () => api.get<{ forecast: any[]; baseSalarySum: number; recurringBaseline: number }>('/api/finance/forecast?months=12'),
  });

  const { data: accountsData } = useQuery({
    queryKey: ['bank-accounts'],
    queryFn: () => api.get<{ accounts: any[]; summary: any }>('/api/accounts'),
  });

  const createAccMutation = useMutation({
    mutationFn: () => api.post('/api/accounts', { ...accForm, balance: Number(accForm.balance || 0) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bank-accounts'] });
      setAccForm({ name: '', account_type: 'checking', institution: '', balance: '' });
      toast.success('Conta / Patrimônio adicionado!');
    },
  });

  const updateAccBalMutation = useMutation({
    mutationFn: ({ id, balance }: { id: string; balance: number }) => api.put(`/api/accounts/${id}`, { balance }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bank-accounts'] });
      toast.success('Saldo atualizado!');
    },
  });

  const deleteAccMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/accounts/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['bank-accounts'] }),
  });

  const goals = goalsData?.goals || [];
  const budgets = budgetsData?.budgets || [];
  const radarItems = radarData?.items || [];
  const cards = cardsData?.cards || [];
  const forecast = forecastData?.forecast || [];
  const accounts = accountsData?.accounts || [];
  const accSummary = accountsData?.summary || { totalLiquid: 0, totalInvested: 0, totalAssets: 0, netWorth: 0 };

  const createGoalMutation = useMutation({
    mutationFn: () =>
      api.post('/api/goals', {
        ...goalForm,
        target_amount: Number(goalForm.target_amount),
        current_amount: Number(goalForm.current_amount || 0),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['goals'] });
      toast.success('Cofrinho criado!');
      setGoalOpen(false);
      setGoalForm({ title: '', target_amount: '', current_amount: '0', target_date: '', color: '#0f766e' });
    },
  });

  const contributeMutation = useMutation({
    mutationFn: () =>
      api.post(`/api/goals/${contribGoal.id}/contribute`, {
        amount: Number(contribAmount),
        note: contribNote,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['goals'] });
      toast.success('Aporte registrado no cofrinho!');
      setContribGoal(null);
      setContribAmount('');
      setContribNote('');
    },
  });

  const deleteGoalMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/goals/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['goals'] }),
  });

  const saveBudgetMutation = useMutation({
    mutationFn: ({ categoryId, limit }: { categoryId: string; limit: number }) =>
      api.put(`/api/budgets/${categoryId}`, { monthly_limit: limit }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['budgets', month] });
      toast.success('Teto de gastos salvo!');
    },
  });

  const importCsvMutation = useMutation({
    mutationFn: () =>
      api.post<{ imported: number }>('/api/transactions/import-csv', {
        items: csvItems,
        credit_card_id: csvCardId === 'none' ? null : csvCardId,
        split_type: csvSplit,
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['finance-summary'] });
      toast.success(`${res.imported} lançamento(s) importado(s) com sucesso!`);
      setCsvItems([]);
    },
    onError: (err: any) => toast.error(err.message),
  });

  const parseCsvText = (text: string) => {
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const parsed: Array<{ due_date: string; title: string; amount: number; type: 'expense' | 'income' }> = [];

    for (const line of lines) {
      const sep = line.includes(';') ? ';' : ',';
      const cols = line.split(sep).map((c) => c.replace(/^"|"$/g, '').trim());
      if (cols.length < 3) continue;

      let dateStr = cols[0];
      // Converte DD/MM/YYYY -> YYYY-MM-DD
      if (/^\d{2}\/\d{2}\/\d{4}$/.test(dateStr)) {
        const [d, m, y] = dateStr.split('/');
        dateStr = `${y}-${m}-${d}`;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) continue;

      const title = cols[1];
      const rawVal = cols[2].replace(/[R$\s.]/g, '').replace(',', '.');
      const num = Number(rawVal);
      if (!title || isNaN(num) || num === 0) continue;

      parsed.push({
        due_date: dateStr,
        title,
        amount: Math.abs(num),
        type: num > 0 && cols.length === 3 && rawVal.startsWith('+') ? 'income' : 'expense',
      });
    }

    setCsvItems(parsed);
    if (parsed.length === 0) {
      toast.error('Nenhuma linha válida encontrada. Use o formato: Data (DD/MM/AAAA ou AAAA-MM-DD), Descrição, Valor.');
    } else {
      toast.success(`${parsed.length} lançamento(s) lido(s) do CSV!`);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => parseCsvText(String(reader.result || ''));
    reader.readAsText(file, 'utf-8');
  };

  return (
    <div className="min-h-screen">
      <PageHeader
        title="Inteligência Financeira"
        subtitle="Cofrinhos e metas, teto de gastos por categoria, radar de custo fixo e importação CSV"
      />

      <div className="max-w-7xl mx-auto p-4 sm:p-6">
        <Tabs defaultValue="insights" className="space-y-5">
          <TabsList className="flex overflow-x-auto no-scrollbar sm:grid sm:grid-cols-8 w-full h-auto gap-1 p-1">
            <TabsTrigger value="insights" className="gap-1 py-2 text-xs"><Sparkles className="w-3.5 h-3.5" /> Insights &amp; Anuais</TabsTrigger>
            <TabsTrigger value="irpf" className="gap-1 py-2 text-xs"><Receipt className="w-3.5 h-3.5" /> IRPF &amp; Convênio</TabsTrigger>
            <TabsTrigger value="networth" className="gap-1 py-2 text-xs"><Landmark className="w-3.5 h-3.5" /> Patrimônio</TabsTrigger>
            <TabsTrigger value="forecast" className="gap-1 py-2 text-xs"><TrendingUp className="w-3.5 h-3.5" /> Previsão 12M</TabsTrigger>
            <TabsTrigger value="goals" className="gap-1 py-2 text-xs"><PiggyBank className="w-3.5 h-3.5" /> Cofrinhos</TabsTrigger>
            <TabsTrigger value="budgets" className="gap-1 py-2 text-xs"><Gauge className="w-3.5 h-3.5" /> Teto</TabsTrigger>
            <TabsTrigger value="radar" className="gap-1 py-2 text-xs"><Repeat className="w-3.5 h-3.5" /> Assinaturas</TabsTrigger>
            <TabsTrigger value="csv" className="gap-1 py-2 text-xs"><Upload className="w-3.5 h-3.5" /> CSV</TabsTrigger>
          </TabsList>

          {/* ABA INSIGHTS & CONTAS ANUAIS */}
          <TabsContent value="insights" className="space-y-4">
            <InsightsAndAnnualPanel month={month} />
          </TabsContent>

          {/* ABA IRPF & REEMBOLSOS */}
          <TabsContent value="irpf" className="space-y-4">
            <IrpfAndReimbursementsPanel />
          </TabsContent>

          {/* ABA PATRIMÔNIO & CONTAS BANCÁRIAS */}
          <TabsContent value="networth" className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <Card className="bg-teal-600/10 border-teal-600/30">
                <CardContent className="p-4">
                  <p className="text-xs text-muted-foreground">Patrimônio Líquido Total</p>
                  <p className="text-xl font-bold text-teal-700 dark:text-teal-300 mt-1">{formatCurrency(accSummary.netWorth)}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <p className="text-xs text-muted-foreground">Contas & Liquidez</p>
                  <p className="text-xl font-bold text-emerald-600 mt-1">{formatCurrency(accSummary.totalLiquid)}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <p className="text-xs text-muted-foreground">Investimentos</p>
                  <p className="text-xl font-bold text-indigo-600 mt-1">{formatCurrency(accSummary.totalInvested)}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <p className="text-xs text-muted-foreground">Bens (Imóveis/Carros)</p>
                  <p className="text-xl font-bold mt-1">{formatCurrency(accSummary.totalAssets)}</p>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardContent className="p-4">
                <form onSubmit={(e) => { e.preventDefault(); createAccMutation.mutate(); }} className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                  <Input value={accForm.name} onChange={(e) => setAccForm({ ...accForm, name: e.target.value })} placeholder="Nome (ex: Nubank, Tesouro, Carro)" required />
                  <Select value={accForm.account_type} onValueChange={(v) => setAccForm({ ...accForm, account_type: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="checking">Conta Corrente</SelectItem>
                      <SelectItem value="savings">Poupança</SelectItem>
                      <SelectItem value="investment">Investimento</SelectItem>
                      <SelectItem value="cash">Dinheiro / Reserva</SelectItem>
                      <SelectItem value="asset">Bem (Imóvel/Veículo)</SelectItem>
                    </SelectContent>
                  </Select>
                  <Input value={accForm.institution} onChange={(e) => setAccForm({ ...accForm, institution: e.target.value })} placeholder="Banco / Instituição" />
                  <Input type="number" step="0.01" value={accForm.balance} onChange={(e) => setAccForm({ ...accForm, balance: e.target.value })} placeholder="Saldo Atual R$" required />
                  <Button type="submit" className="bg-teal-600 hover:bg-teal-700 text-white gap-1"><Plus className="w-4 h-4" /> Adicionar</Button>
                </form>
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {accounts.map((a) => {
                const val = editingBal[a.id] ?? String(a.balance);
                return (
                  <Card key={a.id}>
                    <CardContent className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <Badge variant="outline" className="text-[10px] mb-1">
                            {a.account_type === 'checking' ? 'Conta Corrente' : a.account_type === 'savings' ? 'Poupança' : a.account_type === 'investment' ? 'Investimento' : a.account_type === 'asset' ? 'Bem' : 'Dinheiro'}
                          </Badge>
                          <p className="font-semibold text-sm">{a.name}</p>
                          <p className="text-xs text-muted-foreground">{a.institution || a.owner_name}</p>
                        </div>
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => deleteAccMutation.mutate(a.id)}>
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                      <div className="flex items-center gap-2">
                        <Input
                          type="number"
                          step="0.01"
                          value={val}
                          onChange={(e) => setEditingBal((p) => ({ ...p, [a.id]: e.target.value }))}
                          className="h-8 text-xs font-semibold"
                        />
                        <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => updateAccBalMutation.mutate({ id: a.id, balance: Number(val || 0) })}>
                          Atualizar
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </TabsContent>

          {/* ABA 0: PREVISÃO 12 MESES */}
          <TabsContent value="forecast" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Previsão Financeira dos Próximos 12 Meses</CardTitle>
                <CardDescription>
                  Combina lançamentos agendados, parcelas de cartão e sua linha de base mensal (Salários base: {formatCurrency(forecastData?.baseSalarySum || 0)} • Custo fixo: {formatCurrency(forecastData?.recurringBaseline || 0)})
                </CardDescription>
              </CardHeader>
              <CardContent className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={forecast}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(v: any) => formatCurrency(v)} />
                    <Bar dataKey="income" name="Receitas Previstas" fill="#10b981" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="expense" name="Despesas Previstas" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-0 overflow-x-auto">
                <table className="w-full text-xs sm:text-sm">
                  <thead className="bg-muted/40 border-b">
                    <tr className="text-left">
                      <th className="p-3">Mês</th>
                      <th className="p-3">Receitas</th>
                      <th className="p-3">Despesas</th>
                      <th className="p-3 hidden sm:table-cell">Parcelas</th>
                      <th className="p-3">Saldo do Mês</th>
                      <th className="p-3">Acumulado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {forecast.map((row) => (
                      <tr key={row.month} className="hover:bg-muted/20">
                        <td className="p-3 font-semibold capitalize">{formatMonthLabel(row.month)}</td>
                        <td className="p-3 text-emerald-600 font-medium">{formatCurrency(row.income)}</td>
                        <td className="p-3 text-rose-600 font-medium">{formatCurrency(row.expense)}</td>
                        <td className="p-3 hidden sm:table-cell text-muted-foreground">{formatCurrency(row.installments)}</td>
                        <td className={`p-3 font-bold ${row.balance >= 0 ? 'text-teal-600' : 'text-rose-600'}`}>{formatCurrency(row.balance)}</td>
                        <td className={`p-3 font-semibold ${row.cumulative >= 0 ? 'text-foreground' : 'text-rose-600'}`}>{formatCurrency(row.cumulative)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ABA 1: COFRINHOS & METAS */}
          <TabsContent value="goals" className="space-y-4">
            <div className="flex justify-end">
              <Button onClick={() => setGoalOpen(true)} className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5">
                <Plus className="w-4 h-4" /> Novo Cofrinho / Meta
              </Button>
            </div>

            {goals.length === 0 ? (
              <Card>
                <CardContent className="p-10 text-center text-sm text-muted-foreground">
                  Crie seu primeiro cofrinho (ex: Reserva de Emergência, Viagem em Família, Troca do Carro).
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {goals.map((g) => {
                  const pct = g.target_amount > 0 ? Math.min(100, Math.round((g.current_amount / g.target_amount) * 100)) : 0;
                  return (
                    <Card key={g.id} className="flex flex-col">
                      <CardHeader className="pb-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <CardTitle className="text-base">{g.title}</CardTitle>
                            <CardDescription>
                              {g.target_date ? `Meta até ${formatDateBR(g.target_date)}` : 'Sem data limite'}
                            </CardDescription>
                          </div>
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={async () => {
                            if (await confirmDialog({ title: `Remover cofrinho "${g.title}"?`, confirmText: 'Excluir' })) deleteGoalMutation.mutate(g.id);
                          }}>
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-3 flex-1 flex flex-col justify-between">
                        <div className="space-y-2">
                          <div className="flex justify-between text-sm">
                            <span className="font-bold text-teal-700 dark:text-teal-300">{formatCurrency(g.current_amount)}</span>
                            <span className="text-muted-foreground">de {formatCurrency(g.target_amount)}</span>
                          </div>
                          <Progress value={pct} className="h-2.5" />
                          <p className="text-xs text-muted-foreground text-right">{pct}% alcançado</p>
                        </div>

                        <Button size="sm" variant="outline" className="w-full gap-1.5" onClick={() => setContribGoal(g)}>
                          <Plus className="w-4 h-4" /> Registrar Aporte
                        </Button>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </TabsContent>

          {/* ABA 2: TETO DE GASTOS POR CATEGORIA */}
          <TabsContent value="budgets" className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">Defina tetos mensais e receba alertas ao atingir 80% ou 100%.</p>
              <div className="flex items-center gap-1 bg-card border rounded-lg p-1">
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft className="w-4 h-4" /></Button>
                <span className="text-xs font-semibold px-2 capitalize">{formatMonthLabel(month)}</span>
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight className="w-4 h-4" /></Button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {budgets.map((b) => {
                const val = editingLimits[b.category_id] ?? String(b.monthly_limit || '');
                const isOver = b.monthly_limit > 0 && b.percentage >= 100;
                const isWarn = b.monthly_limit > 0 && b.percentage >= 80 && b.percentage < 100;
                return (
                  <Card key={b.category_id} className={isOver ? 'border-rose-500/50' : isWarn ? 'border-amber-500/50' : ''}>
                    <CardContent className="p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="w-3 h-3 rounded-full" style={{ backgroundColor: b.color }} />
                          <span className="font-semibold text-sm">{b.category_name}</span>
                        </div>
                        {isOver ? (
                          <Badge variant="destructive" className="text-[10px] gap-1"><AlertTriangle className="w-3 h-3" /> Estourado ({b.percentage}%)</Badge>
                        ) : isWarn ? (
                          <Badge className="bg-amber-500 text-white text-[10px]">Atenção ({b.percentage}%)</Badge>
                        ) : b.monthly_limit > 0 ? (
                          <Badge variant="outline" className="text-[10px] text-emerald-600"><CheckCircle2 className="w-3 h-3 mr-1" /> {b.percentage}%</Badge>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground whitespace-nowrap">Teto R$:</span>
                        <Input
                          type="number"
                          step="10"
                          value={val}
                          onChange={(e) => setEditingLimits((p) => ({ ...p, [b.category_id]: e.target.value }))}
                          className="h-8 text-xs"
                          placeholder="Sem limite"
                        />
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs"
                          onClick={() => saveBudgetMutation.mutate({ categoryId: b.category_id, limit: Number(val || 0) })}
                        >
                          Salvar
                        </Button>
                      </div>

                      {b.monthly_limit > 0 && (
                        <div className="space-y-1">
                          <Progress value={Math.min(100, b.percentage)} className="h-2" />
                          <div className="flex justify-between text-[11px] text-muted-foreground">
                            <span>Gasto: {formatCurrency(b.spent)}</span>
                            <span>Restante: {formatCurrency(Math.max(0, b.monthly_limit - b.spent))}</span>
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </TabsContent>

          {/* ABA 3: RADAR DE ASSINATURAS & CUSTO FIXO */}
          <TabsContent value="radar" className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Card className="bg-teal-600/5 border-teal-600/20">
                <CardContent className="p-5">
                  <p className="text-xs text-muted-foreground">Custo Fixo Mensal (Recorrências)</p>
                  <p className="text-3xl font-bold text-teal-700 dark:text-teal-300 mt-1">{formatCurrency(radarData?.totalMonthly || 0)}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-5">
                  <p className="text-xs text-muted-foreground">Impacto Anual Projetado (12 meses)</p>
                  <p className="text-3xl font-bold text-rose-600 mt-1">{formatCurrency(radarData?.totalYearly || 0)}</p>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Assinaturas e Contas Fixas Identificadas ({radarItems.length})</CardTitle>
                <CardDescription>Alimentado automaticamente pelas despesas marcadas como "Recorrente" em Contas & Salários</CardDescription>
              </CardHeader>
              <CardContent className="divide-y divide-border">
                {radarItems.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">Nenhuma conta fixa/recorrente cadastrada ainda.</p>
                ) : (
                  radarItems.map((it, idx) => (
                    <div key={idx} className="py-3 flex items-center justify-between gap-3 text-sm">
                      <div>
                        <p className="font-semibold">{it.title}</p>
                        <p className="text-xs text-muted-foreground">{it.category_name} • Frequência: {it.interval}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold">{formatCurrency(it.monthly_equivalent)}/mês</p>
                        <p className="text-[11px] text-muted-foreground">{formatCurrency(it.yearly_equivalent)}/ano</p>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* ABA 4: IMPORTADOR CSV */}
          <TabsContent value="csv" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Importar Extrato Bancário ou Fatura (.CSV)</CardTitle>
                <CardDescription>
                  Selecione um arquivo CSV com 3 colunas: <code>Data, Descrição, Valor</code> (ex: <code>15/11/2026;Supermercado;245,90</code>).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <Label>Arquivo CSV</Label>
                    <Input type="file" accept=".csv,.txt" onChange={handleFileUpload} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Vincular a Cartão (opcional)</Label>
                    <Select value={csvCardId} onValueChange={setCsvCardId}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Conta / Débito</SelectItem>
                        {cards.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Rateio padrão</Label>
                    <Select value={csvSplit} onValueChange={setCsvSplit}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Sem rateio</SelectItem>
                        <SelectItem value="equal">Igualitário</SelectItem>
                        <SelectItem value="proportional">Proporcional</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {csvItems.length > 0 && (
                  <div className="space-y-3 pt-2">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold">{csvItems.length} lançamento(s) pronto(s) para importar</p>
                      <Button onClick={() => importCsvMutation.mutate()} className="bg-teal-600 hover:bg-teal-700 text-white">
                        Confirmar Importação
                      </Button>
                    </div>
                    <div className="max-h-64 overflow-y-auto border rounded-lg divide-y">
                      {csvItems.map((it, i) => (
                        <div key={i} className="p-2.5 flex items-center justify-between text-xs">
                          <span>{formatDateBR(it.due_date)} — <strong>{it.title}</strong></span>
                          <span className="font-semibold text-rose-600">{formatCurrency(it.amount)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Modal Novo Cofrinho */}
      <Dialog open={goalOpen} onOpenChange={setGoalOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Novo Cofrinho / Meta Familiar</DialogTitle></DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); createGoalMutation.mutate(); }} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Nome da Meta</Label>
              <Input value={goalForm.title} onChange={(e) => setGoalForm({ ...goalForm, title: e.target.value })} placeholder="Ex: Reserva de Emergência, Viagem Disney" required />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Valor Alvo (R$)</Label>
                <Input type="number" step="0.01" value={goalForm.target_amount} onChange={(e) => setGoalForm({ ...goalForm, target_amount: e.target.value })} required />
              </div>
              <div className="space-y-1.5">
                <Label>Saldo Inicial (R$)</Label>
                <Input type="number" step="0.01" value={goalForm.current_amount} onChange={(e) => setGoalForm({ ...goalForm, current_amount: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Data Alvo (opcional)</Label>
              <Input type="date" value={goalForm.target_date} onChange={(e) => setGoalForm({ ...goalForm, target_date: e.target.value })} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setGoalOpen(false)}>Cancelar</Button>
              <Button type="submit" className="bg-teal-600 hover:bg-teal-700 text-white">Criar Meta</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Aporte */}
      <Dialog open={Boolean(contribGoal)} onOpenChange={(o) => !o && setContribGoal(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Registrar Aporte — {contribGoal?.title}</DialogTitle></DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); contributeMutation.mutate(); }} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Valor do Aporte (R$)</Label>
              <Input type="number" inputMode="decimal" step="0.01" value={contribAmount} onChange={(e) => setContribAmount(e.target.value)} required autoFocus />
            </div>
            <div className="space-y-1.5">
              <Label>Observação (opcional)</Label>
              <Input value={contribNote} onChange={(e) => setContribNote(e.target.value)} placeholder="Ex: Sobrou do salário de novembro" />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setContribGoal(null)}>Cancelar</Button>
              <Button type="submit" className="bg-teal-600 hover:bg-teal-700 text-white">Salvar Aporte</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
