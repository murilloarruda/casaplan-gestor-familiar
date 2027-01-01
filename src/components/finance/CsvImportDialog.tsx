import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FileSpreadsheet, Loader2, Upload } from 'lucide-react';
import { api, Category, CreditCard } from '@/lib/api';
import { formatCurrency, formatDateBR, getLocalTodayISO } from '@/lib/format';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';

interface ParsedCsvRow {
  id: string;
  selected: boolean;
  date: string;
  title: string;
  amount: number;
  type: 'expense' | 'income';
  possibleDuplicate?: boolean;
}

function parseBrDate(raw: string): string | null {
  const s = raw.trim().replace(/^["']|["']$/g, '');
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const br = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  return null;
}

function parseMoney(raw: string): number | null {
  let s = raw.trim().replace(/^["']|["']$/g, '').replace(/R\$\s*/gi, '').replace(/\s+/g, '');
  if (!s) return null;
  // Formato BR (1.234,56) vs US (1234.56)
  if (s.includes(',') && s.includes('.')) {
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (s.includes(',')) {
    s = s.replace(',', '.');
  }
  const n = Number(s);
  return Number.isFinite(n) && n !== 0 ? n : null;
}

export function parseCsvStatement(text: string): ParsedCsvRow[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const sep = lines[0].includes(';') ? ';' : ',';
  const splitLine = (line: string) =>
    line.split(sep).map((c) => c.trim().replace(/^["']|["']$/g, ''));

  const firstCells = splitLine(lines[0]).map((c) => c.toLowerCase());
  const hasHeader = firstCells.some(
    (c) =>
      c.includes('data') ||
      c.includes('date') ||
      c.includes('descri') ||
      c.includes('title') ||
      c.includes('valor') ||
      c.includes('amount')
  );

  let dateIdx = firstCells.findIndex((c) => c.includes('data') || c.includes('date'));
  let titleIdx = firstCells.findIndex(
    (c) => c.includes('descri') || c.includes('title') || c.includes('estabelec') || c.includes('hist') || c.includes('lan')
  );
  let amountIdx = firstCells.findIndex((c) => c.includes('valor') || c.includes('amount'));

  const dataLines = hasHeader ? lines.slice(1) : lines;
  const rows: ParsedCsvRow[] = [];

  dataLines.forEach((line, i) => {
    const cols = splitLine(line);
    if (cols.length < 2) return;

    let dIdx = dateIdx >= 0 ? dateIdx : cols.findIndex((c) => parseBrDate(c) !== null);
    if (dIdx < 0) dIdx = 0;
    const parsedDate = parseBrDate(cols[dIdx]) || getLocalTodayISO();

    let aIdx = amountIdx >= 0 ? amountIdx : cols.findIndex((c, idx) => idx !== dIdx && parseMoney(c) !== null);
    if (aIdx < 0) aIdx = cols.length - 1;
    const parsedAmt = parseMoney(cols[aIdx]);
    if (parsedAmt === null) return;

    let tIdx = titleIdx >= 0 ? titleIdx : cols.findIndex((_, idx) => idx !== dIdx && idx !== aIdx);
    if (tIdx < 0) tIdx = 1;
    const title = (cols[tIdx] || 'Lançamento importado').slice(0, 120);

    // Em faturas de cartão (ex: Nubank), valores positivos são gastos; em extrato de conta, negativos são gastos
    const type: 'expense' | 'income' = parsedAmt < 0 ? 'expense' : 'expense';

    rows.push({
      id: `csv-${i}-${parsedDate}`,
      selected: true,
      date: parsedDate,
      title,
      amount: Math.abs(parsedAmt),
      type,
    });
  });

  return rows;
}

interface CsvImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: Category[];
  cards: CreditCard[];
  existingTransactions?: Array<{ amount: number; due_date: string }>;
}

function isPossibleDuplicate(
  row: { date: string; amount: number },
  existing: Array<{ amount: number; due_date: string }>
): boolean {
  const rowMs = new Date(`${row.date}T12:00:00`).getTime();
  return existing.some((tx) => {
    if (Math.abs(Number(tx.amount) - row.amount) >= 0.02) return false;
    const txDate = String(tx.due_date || '').slice(0, 10);
    const txMs = new Date(`${txDate}T12:00:00`).getTime();
    return Number.isFinite(txMs) && Math.abs(rowMs - txMs) <= 2 * 86400000;
  });
}

export function CsvImportDialog({ open, onOpenChange, categories, cards, existingTransactions = [] }: CsvImportDialogProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [rows, setRows] = useState<ParsedCsvRow[]>([]);
  const [categoryId, setCategoryId] = useState<string>('');
  const [cardId, setCardId] = useState<string>('');
  const [splitType, setSplitType] = useState<'personal' | 'proportional'>('proportional');

  const selectedRows = useMemo(() => rows.filter((r) => r.selected), [rows]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseCsvStatement(text).map((r) => {
      const dup = isPossibleDuplicate(r, existingTransactions);
      return { ...r, possibleDuplicate: dup, selected: !dup };
    });
    if (parsed.length === 0) {
      toast.error('Não foi possível identificar lançamentos nesse CSV. Verifique as colunas Data, Descrição e Valor.');
      return;
    }
    const dupCount = parsed.filter((p) => p.possibleDuplicate).length;
    setRows(parsed);
    toast.success(
      dupCount > 0
        ? `${parsed.length} lançamento(s) detectado(s) (${dupCount} possível duplicata desmarcada).`
        : `${parsed.length} lançamento(s) detectado(s) no CSV.`
    );
  };

  const importMutation = useMutation({
    mutationFn: async () => {
      let imported = 0;
      for (const r of selectedRows) {
        await api.post('/api/transactions', {
          title: r.title,
          amount: r.amount,
          type: r.type,
          due_date: r.date,
          status: cardId ? 'pending' : 'paid',
          category_id: categoryId || null,
          credit_card_id: cardId || null,
          payment_method: cardId ? 'credito' : 'pix',
          split_type: r.type === 'expense' ? splitType : 'personal',
          owner_id: user?.id,
          visibility: splitType === 'personal' ? 'shared' : 'shared',
        });
        imported++;
      }
      return imported;
    },
    onSuccess: (count) => {
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['finance-summary'] });
      toast.success(`${count} lançamento(s) importado(s) com sucesso!`);
      setRows([]);
      onOpenChange(false);
    },
    onError: (err: any) => toast.error(err.message || 'Erro ao importar CSV.'),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[88vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
            Importar Extrato ou Fatura (CSV)
          </DialogTitle>
          <DialogDescription>
            Envie o arquivo `.csv` exportado do seu banco ou cartão (colunas Data, Descrição e Valor) e revise antes de salvar.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 overflow-y-auto pr-1">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <Label className="text-xs font-bold">Arquivo CSV</Label>
              <label className="mt-1 flex items-center justify-center gap-2 h-9 px-3 rounded-xl border border-dashed border-teal-500/50 bg-teal-500/5 hover:bg-teal-500/10 text-xs font-bold text-teal-700 dark:text-teal-300 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Escolher .csv</span>
                <Input type="file" accept=".csv,text/csv" onChange={handleFileChange} className="hidden" />
              </label>
            </div>

            <div>
              <Label className="text-xs font-bold">Categoria padrão</Label>
              <Select value={categoryId || 'none'} onValueChange={(v) => setCategoryId(v === 'none' ? '' : v)}>
                <SelectTrigger className="mt-1 h-9 text-xs">
                  <SelectValue placeholder="Opcional" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sem categoria</SelectItem>
                  {categories.filter((c) => c.type === 'expense').map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label className="text-xs font-bold">Cartão (se for fatura)</Label>
              <Select value={cardId || 'none'} onValueChange={(v) => setCardId(v === 'none' ? '' : v)}>
                <SelectTrigger className="mt-1 h-9 text-xs">
                  <SelectValue placeholder="Conta corrente / PIX" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Conta corrente / PIX</SelectItem>
                  {cards.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {rows.length > 0 && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary">{selectedRows.length} de {rows.length} selecionado(s)</Badge>
                  <button
                    type="button"
                    onClick={() => setRows((prev) => prev.map((r) => ({ ...r, selected: true })))}
                    className="touch-compact text-teal-600 font-bold hover:underline cursor-pointer"
                  >
                    Marcar todos
                  </button>
                  <button
                    type="button"
                    onClick={() => setRows((prev) => prev.map((r) => ({ ...r, selected: false })))}
                    className="touch-compact text-muted-foreground font-semibold hover:underline cursor-pointer"
                  >
                    Limpar
                  </button>
                </div>

                <Select value={splitType} onValueChange={(v: 'personal' | 'proportional') => setSplitType(v)}>
                  <SelectTrigger className="h-8 w-full sm:w-40 text-[11px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="proportional">Rateio da Casa</SelectItem>
                    <SelectItem value="personal">Gasto Individual</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="border rounded-xl divide-y max-h-[280px] overflow-y-auto">
                {rows.map((r) => (
                  <label key={r.id} className="flex items-center justify-between gap-3 px-3 py-2 text-xs hover:bg-muted/40 cursor-pointer">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Checkbox
                        checked={r.selected}
                        onCheckedChange={(v) =>
                          setRows((prev) => prev.map((it) => (it.id === r.id ? { ...it, selected: Boolean(v) } : it)))
                        }
                      />
                      <span className="text-[11px] text-muted-foreground tabular-nums shrink-0">{formatDateBR(r.date)}</span>
                      <span className="font-semibold truncate">{r.title}</span>
                      {r.possibleDuplicate && (
                        <Badge className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/35 text-[9.5px] shrink-0">
                          Possível duplicata
                        </Badge>
                      )}
                    </div>
                    <span className="font-black tabular-nums text-rose-600 shrink-0">
                      {formatCurrency(r.amount)}
                    </span>
                  </label>
                ))}
              </div>
            </>
          )}
        </div>

        <DialogFooter className="pt-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={() => importMutation.mutate()}
            disabled={selectedRows.length === 0 || importMutation.isPending}
            className="bg-teal-600 hover:bg-teal-700 text-white font-bold gap-1.5"
          >
            {importMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
            Importar {selectedRows.length} lançamento(s)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
