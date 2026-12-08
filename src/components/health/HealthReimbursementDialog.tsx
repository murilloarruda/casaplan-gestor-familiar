import { useState, useEffect } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Receipt, CheckCircle2 } from 'lucide-react';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export interface ReimbursementSeed {
  patient_name: string;
  provider_name: string;
  procedure_title: string;
  service_date: string;
  notes?: string;
}

export function HealthReimbursementDialog({
  seed,
  onClose,
}: {
  seed: ReimbursementSeed | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    patient_name: '',
    provider_name: '',
    procedure_title: '',
    service_date: '',
    amount_paid: '',
    expected_refund: '',
    protocol_number: '',
    notes: '',
  });

  useEffect(() => {
    if (seed) {
      setForm({
        patient_name: seed.patient_name,
        provider_name: seed.provider_name || 'Plano de Saúde',
        procedure_title: seed.procedure_title,
        service_date: seed.service_date || new Date().toISOString().slice(0, 10),
        amount_paid: '',
        expected_refund: '',
        protocol_number: '',
        notes: seed.notes || '',
      });
    }
  }, [seed]);

  const createMutation = useMutation({
    mutationFn: () =>
      api.post('/api/finance/reimbursements', {
        ...form,
        amount_paid: Number(String(form.amount_paid || '0').replace(',', '.')),
        expected_refund: Number(String(form.expected_refund || form.amount_paid || '0').replace(',', '.')),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reimbursements'] });
      toast.success('Enviado para a fila de Reembolsos do Convênio (/planejamento)!');
      onClose();
    },
    onError: (err: any) => toast.error(err.message),
  });

  return (
    <Dialog open={Boolean(seed)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Receipt className="w-5 h-5 text-teal-600" />
            Solicitar Reembolso ao Convênio
          </DialogTitle>
          <DialogDescription>
            Registra este atendimento direto no pipeline de reembolsos financeiros para você acompanhar até o pagamento cair na conta.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Paciente</Label>
              <Input value={form.patient_name} onChange={(e) => setForm((p) => ({ ...p, patient_name: e.target.value }))} />
            </div>
            <div>
              <Label>Convênio / Plano</Label>
              <Input
                placeholder="Ex: Unimed, Bradesco..."
                value={form.provider_name}
                onChange={(e) => setForm((p) => ({ ...p, provider_name: e.target.value }))}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2">
              <Label>Procedimento / Consulta *</Label>
              <Input
                value={form.procedure_title}
                onChange={(e) => setForm((p) => ({ ...p, procedure_title: e.target.value }))}
              />
            </div>
            <div>
              <Label>Data</Label>
              <Input
                type="date"
                value={form.service_date}
                onChange={(e) => setForm((p) => ({ ...p, service_date: e.target.value }))}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Valor Pago (R$) *</Label>
              <Input
                placeholder="Ex: 450,00"
                value={form.amount_paid}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    amount_paid: e.target.value,
                    expected_refund: p.expected_refund || e.target.value,
                  }))
                }
              />
            </div>
            <div>
              <Label>Reembolso Previsto (R$)</Label>
              <Input
                placeholder="Ex: 380,00"
                value={form.expected_refund}
                onChange={(e) => setForm((p) => ({ ...p, expected_refund: e.target.value }))}
              />
            </div>
          </div>

          <div>
            <Label>Nº Protocolo (se já enviou ao plano)</Label>
            <Input
              placeholder="Opcional"
              value={form.protocol_number}
              onChange={(e) => setForm((p) => ({ ...p, protocol_number: e.target.value }))}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button
            disabled={createMutation.isPending || !form.procedure_title.trim() || !form.amount_paid.trim()}
            onClick={() => createMutation.mutate()}
            className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5"
          >
            <CheckCircle2 className="w-4 h-4" /> Lançar Reembolso
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
