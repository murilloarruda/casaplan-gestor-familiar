import { useState, useMemo, useEffect } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Plus, Trash2, CheckCircle2, AlertTriangle, Clock, Layers, Loader2, Sparkles } from 'lucide-react';
import { api } from '@/lib/api';
import { formatDateBR } from '@/lib/format';
import {
  VACCINE_CATALOG,
  VaccineCatalogDose,
  VaccineCatalogEntry,
  VaccineDoseRecord,
  VaccineProfile,
  findCatalogEntryByNameAndDose,
} from '@/lib/vaccines-pni';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface VaccineDoseOption {
  key: string;
  label: string;
  network: 'sus' | 'private';
  vaccineName: string;
  doseLabel: string;
  scheduleCode: string | null;
  coverageSummary?: string;
}

interface DoseDraft {
  taken: boolean;
  applied_date: string;
  network_type: 'sus' | 'private';
  option_key: string;
  lot_number: string;
}

interface BatchBlock {
  uid: string;
  catalogId: string;
  doses: Record<string, DoseDraft>;
}

function addMonthsISO(birthDateStr: string, months: number): string {
  const [y, m, d] = birthDateStr.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return new Date().toISOString().slice(0, 10);
  const dt = new Date(y, m - 1 + months, d);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function getTodayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getDoseOptions(entry: VaccineCatalogEntry, dose: VaccineCatalogDose): VaccineDoseOption[] {
  const base: VaccineDoseOption = {
    key: `self:${dose.id}`,
    label: `${entry.shortName} — ${dose.label}`,
    network: entry.network === 'private' ? 'private' : 'sus',
    vaccineName: entry.name,
    doseLabel: dose.label,
    scheduleCode: dose.scheduleCode,
  };

  if (entry.id === 'hepb') {
    if (dose.id === 'hepb_2') {
      return [
        {
          key: 'hexa_d1',
          label: 'Hexavalente Acelular (1ª dose — Privada)',
          network: 'private',
          vaccineName: 'Hexavalente Acelular (DTPa + VIP + Hib + HB)',
          doseLabel: '1ª dose',
          scheduleCode: null,
          coverageSummary: 'Cobre automaticamente: Difteria, Tétano, Coqueluche, Poliomielite (VIP), Hib e Hepatite B.',
        },
        {
          key: 'penta_d1',
          label: 'Penta (1ª dose — SUS)',
          network: 'sus',
          vaccineName: 'Penta (DTP + Hib + Hepatite B)',
          doseLabel: '1ª dose',
          scheduleCode: 'penta_d1',
          coverageSummary: 'Cobre automaticamente: Difteria, Tétano, Coqueluche, Hib e Hepatite B.',
        },
        base,
      ];
    }
    if (dose.id === 'hepb_3') {
      return [
        {
          key: 'hexa_d3',
          label: 'Hexavalente Acelular (3ª dose — Privada)',
          network: 'private',
          vaccineName: 'Hexavalente Acelular (DTPa + VIP + Hib + HB)',
          doseLabel: '3ª dose',
          scheduleCode: null,
          coverageSummary: 'Cobre automaticamente: Difteria, Tétano, Coqueluche, Poliomielite (VIP), Hib e Hepatite B.',
        },
        {
          key: 'penta_d3',
          label: 'Penta (3ª dose — SUS)',
          network: 'sus',
          vaccineName: 'Penta (DTP + Hib + Hepatite B)',
          doseLabel: '3ª dose',
          scheduleCode: 'penta_d3',
          coverageSummary: 'Cobre automaticamente: Difteria, Tétano, Coqueluche, Hib e Hepatite B.',
        },
        base,
      ];
    }
  }

  if ((entry.id === 'penta_sus' || entry.id === 'vip_sus') && (dose.label === '1ª dose' || dose.label === '2ª dose' || dose.label === '3ª dose')) {
    return [
      base,
      {
        key: `hexa:${dose.label}`,
        label: `Hexavalente Acelular (${dose.label} — Privada)`,
        network: 'private',
        vaccineName: 'Hexavalente Acelular (DTPa + VIP + Hib + HB)',
        doseLabel: dose.label,
        scheduleCode: null,
        coverageSummary: 'Cobre automaticamente: Difteria, Tétano, Coqueluche, Poliomielite (VIP), Hib e Hepatite B.',
      },
      {
        key: `pacel:${dose.label}`,
        label: `Pentavalente Acelular (${dose.label} — Privada)`,
        network: 'private',
        vaccineName: 'Pentavalente Acelular (DTPa + VIP + Hib)',
        doseLabel: dose.label,
        scheduleCode: null,
        coverageSummary: 'Cobre automaticamente: Difteria, Tétano, Coqueluche, Poliomielite (VIP) e Hib.',
      },
    ];
  }

  if (entry.id === 'pneumo10_sus') {
    return [
      base,
      {
        key: `pneumo_priv:${dose.label}`,
        label: `Pneumocócica VPC15 / VPC20 (${dose.label} — Privada)`,
        network: 'private',
        vaccineName: 'Pneumocócica 15 ou 20-valente (VPC15 / VPC20)',
        doseLabel: dose.label,
        scheduleCode: null,
        coverageSummary: 'Esquema da rede privada (VPC15/20); já cobre a Pneumo 10 (VPC10) do SUS.',
      },
    ];
  }

  if (entry.id === 'meningo_c_sus') {
    const isRef = dose.label === 'Reforço';
    return [
      base,
      {
        key: `acwy:${dose.label}`,
        label: `Meningocócica ACWY (${isRef ? 'Reforço 12m' : dose.label} — Privada / SUS 12m)`,
        network: 'private',
        vaccineName: 'Meningocócica ACWY (Conjugada)',
        doseLabel: isRef ? 'Reforço (12 meses)' : dose.label,
        scheduleCode: isRef ? 'meningo_ref' : null,
        coverageSummary: 'Protege contra os sorogrupos A, C, W e Y e já cobre a Meningo C do PNI.',
      },
    ];
  }

  if (entry.id === 'meningo_acwy_priv' && (dose.id === 'acwy_d1' || dose.id === 'acwy_d2')) {
    return [
      base,
      {
        key: `mengoc:${dose.label}`,
        label: `Meningocócica C (${dose.label} — SUS)`,
        network: 'sus',
        vaccineName: 'Meningocócica C (Conjugada)',
        doseLabel: dose.label,
        scheduleCode: dose.id === 'acwy_d1' ? 'meningo_d1' : 'meningo_d2',
        coverageSummary: 'Protege contra o sorogrupo C (esquema básico SUS).',
      },
    ];
  }

  if (entry.id === 'rotavirus_sus') {
    return [
      base,
      {
        key: `rv5:${dose.label}`,
        label: `Rotavírus Pentavalente RV5 (${dose.label} — Privada)`,
        network: 'private',
        vaccineName: 'Rotavírus Pentavalente (RV5)',
        doseLabel: dose.label,
        scheduleCode: dose.scheduleCode,
      },
    ];
  }

  if (entry.id === 'hepa_sus') {
    return [
      base,
      {
        key: 'hepa_priv_d1',
        label: 'Hepatite A (1ª dose — Privada 2 doses)',
        network: 'private',
        vaccineName: 'Hepatite A (Inativada — Esquema 2 Doses)',
        doseLabel: '1ª dose',
        scheduleCode: null,
        coverageSummary: 'Esquema de 2 doses da rede privada; já cobre a dose do SUS.',
      },
      {
        key: 'hab_d1',
        label: 'Hepatite A + B Combinada (Twinrix — Privada)',
        network: 'private',
        vaccineName: 'Hepatite A + B Combinada (Twinrix)',
        doseLabel: '1ª dose',
        scheduleCode: null,
        coverageSummary: 'Protege contra Hepatite A e Hepatite B na mesma aplicação.',
      },
    ];
  }

  return [base];
}

function buildDosesForEntry(entry: VaccineCatalogEntry, birthDate: string): Record<string, DoseDraft> {
  const today = getTodayISO();
  const out: Record<string, DoseDraft> = {};
  for (const dose of entry.doses) {
    const suggested = typeof dose.targetMonths === 'number' ? addMonthsISO(birthDate, dose.targetMonths) : today;
    const defaultNetwork: 'sus' | 'private' = entry.network === 'private' ? 'private' : 'sus';
    const opts = getDoseOptions(entry, dose);
    const preferred = opts.find((o) => o.network === defaultNetwork) || opts[0];
    out[dose.id] = {
      taken: false,
      applied_date: suggested <= today ? suggested : today,
      network_type: preferred.network,
      option_key: preferred.key,
      lot_number: '',
    };
  }
  return out;
}

export function VaccineBatchModal({
  open,
  onOpenChange,
  profile,
  existingDoses,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  profile: VaccineProfile;
  existingDoses: VaccineDoseRecord[];
  onSaved: () => void;
}) {
  const today = getTodayISO();
  const [blocks, setBlocks] = useState<BatchBlock[]>([]);

  // Mapa de códigos PNI já cobertos (por doses salvas no banco + equivalências como Hexavalente -> Penta + VIP)
  const coveredPniMap = useMemo(() => {
    const map = new Map<string, { label: string; applied_date: string }>();

    const registerCoverage = (code: string, label: string, applied_date: string) => {
      if (!map.has(code)) map.set(code, { label, applied_date });
    };

    for (const d of existingDoses) {
      if (d.schedule_code) {
        registerCoverage(d.schedule_code, d.vaccine_name, d.applied_date);
      }
      const match = findCatalogEntryByNameAndDose(d.vaccine_name, d.dose_label, d.network_type);
      if (match?.dose?.scheduleCode) {
        registerCoverage(match.dose.scheduleCode, match.entry.shortName, d.applied_date);
      }
      if (match?.dose?.satisfiesPniCodes) {
        for (const pniCode of match.dose.satisfiesPniCodes) {
          registerCoverage(pniCode, match.entry.shortName, d.applied_date);
        }
      }
    }

    // Também considera doses marcadas como "Tomei" neste mesmo lote em aberto
    for (const block of blocks) {
      const entry = VACCINE_CATALOG.find((v) => v.id === block.catalogId);
      if (!entry) continue;
      for (const dose of entry.doses) {
        const draft = block.doses[dose.id];
        if (!draft?.taken) continue;
        const dt = draft.applied_date || today;
        const opts = getDoseOptions(entry, dose);
        const chosen = opts.find((o) => o.key === draft.option_key) || opts[0];
        if (chosen.scheduleCode) registerCoverage(chosen.scheduleCode, chosen.vaccineName, dt);
        const match = findCatalogEntryByNameAndDose(chosen.vaccineName, chosen.doseLabel, draft.network_type);
        if (match?.dose?.scheduleCode) registerCoverage(match.dose.scheduleCode, match.entry.shortName, dt);
        if (match?.dose?.satisfiesPniCodes) {
          for (const pniCode of match.dose.satisfiesPniCodes) {
            registerCoverage(pniCode, match.entry.shortName, dt);
          }
        }
      }
    }

    return map;
  }, [existingDoses, blocks, today]);

  const getDoseCoverage = (
    entry: VaccineCatalogEntry,
    dose: VaccineCatalogDose
  ): { kind: 'saved' | 'equivalent'; label: string; date: string } | null => {
    // 1. Correspondência direta no banco
    const direct =
      (dose.scheduleCode && existingDoses.find((d) => d.schedule_code === dose.scheduleCode)) ||
      existingDoses.find(
        (d) =>
          (d.vaccine_name.toLowerCase().includes(entry.shortName.toLowerCase()) ||
            d.vaccine_name.toLowerCase() === entry.name.toLowerCase()) &&
          d.dose_label.toLowerCase() === dose.label.toLowerCase()
      );
    if (direct) {
      return { kind: 'saved', label: direct.vaccine_name, date: direct.applied_date };
    }

    // 2. Cobertura por equivalência direta (ex: Hexavalente cobrindo Penta + VIP)
    if (dose.scheduleCode && coveredPniMap.has(dose.scheduleCode)) {
      const cov = coveredPniMap.get(dose.scheduleCode)!;
      return { kind: 'equivalent', label: cov.label, date: cov.applied_date };
    }

    // 3. Se todos os códigos PNI que esta dose combinada satisfaz já estão cobertos (ex: Penta + VIP já tomados -> Hexa coberta)
    if (dose.satisfiesPniCodes && dose.satisfiesPniCodes.length > 0) {
      const hits = dose.satisfiesPniCodes.map((c) => coveredPniMap.get(c)).filter(Boolean) as Array<{
        label: string;
        applied_date: string;
      }>;
      if (hits.length === dose.satisfiesPniCodes.length) {
        return { kind: 'equivalent', label: hits.map((h) => h.label).join(' + '), date: hits[0].applied_date };
      }
    }

    // 4. Hepatite B isolada (2ª / 3ª dose) é coberta pela Penta / Hexavalente (2m e 6m)
    if (dose.id === 'hepb_2' && coveredPniMap.has('penta_d1')) {
      const cov = coveredPniMap.get('penta_d1')!;
      return { kind: 'equivalent', label: cov.label, date: cov.applied_date };
    }
    if (dose.id === 'hepb_3' && coveredPniMap.has('penta_d3')) {
      const cov = coveredPniMap.get('penta_d3')!;
      return { kind: 'equivalent', label: cov.label, date: cov.applied_date };
    }

    return null;
  };

  useEffect(() => {
    if (!open) return;
    const firstPending =
      VACCINE_CATALOG.find((v) =>
        v.doses.some((d) => !getDoseCoverage(v, d))
      ) || VACCINE_CATALOG[0];
    setBlocks([
      {
        uid: `b-${Date.now()}`,
        catalogId: firstPending.id,
        doses: buildDosesForEntry(firstPending, profile.birth_date),
      },
    ]);
  }, [open, profile.id]);

  const addBlock = () => {
    const usedIds = new Set(blocks.map((b) => b.catalogId));
    const nextEntry =
      VACCINE_CATALOG.find(
        (v) =>
          !usedIds.has(v.id) &&
          v.doses.some((d) => !getDoseCoverage(v, d))
      ) ||
      VACCINE_CATALOG.find((v) => !usedIds.has(v.id)) ||
      VACCINE_CATALOG[0];

    setBlocks((prev) => [
      ...prev,
      {
        uid: `b-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        catalogId: nextEntry.id,
        doses: buildDosesForEntry(nextEntry, profile.birth_date),
      },
    ]);
  };

  const loadAllPendingPni = () => {
    const pendingEntries = VACCINE_CATALOG.filter(
      (v) =>
        v.network !== 'private' &&
        v.doses.some((d) => !getDoseCoverage(v, d))
    );
    if (pendingEntries.length === 0) {
      toast.info('Todas as vacinas do calendário PNI já estão registradas!');
      return;
    }
    setBlocks(
      pendingEntries.map((entry, idx) => ({
        uid: `b-all-${idx}-${Date.now()}`,
        catalogId: entry.id,
        doses: buildDosesForEntry(entry, profile.birth_date),
      }))
    );
    toast.success(`${pendingEntries.length} vacina(s) pendente(s) carregada(s). Marque as doses que já foram tomadas!`);
  };

  const changeBlockVaccine = (uid: string, newCatalogId: string) => {
    const entry = VACCINE_CATALOG.find((v) => v.id === newCatalogId);
    if (!entry) return;
    setBlocks((prev) =>
      prev.map((b) =>
        b.uid === uid
          ? { ...b, catalogId: newCatalogId, doses: buildDosesForEntry(entry, profile.birth_date) }
          : b
      )
    );
  };

  const updateDoseDraft = (uid: string, doseId: string, patch: Partial<DoseDraft>) => {
    setBlocks((prev) =>
      prev.map((b) =>
        b.uid === uid
          ? {
              ...b,
              doses: {
                ...b.doses,
                [doseId]: { ...b.doses[doseId], ...patch },
              },
            }
          : b
      )
    );
  };

  const removeBlock = (uid: string) => {
    setBlocks((prev) => prev.filter((b) => b.uid !== uid));
  };

  const selectedItems = useMemo(() => {
    const items: Array<{
      schedule_code: string | null;
      vaccine_name: string;
      dose_label: string;
      applied_date: string;
      network_type: 'sus' | 'private';
      lot_number: string | null;
    }> = [];

    for (const block of blocks) {
      const entry = VACCINE_CATALOG.find((v) => v.id === block.catalogId);
      if (!entry) continue;
      for (const dose of entry.doses) {
        const draft = block.doses[dose.id];
        if (!draft?.taken) continue;
        const cov = getDoseCoverage(entry, dose);
        if (cov?.kind === 'saved') continue;
        const opts = getDoseOptions(entry, dose);
        const chosen = opts.find((o) => o.key === draft.option_key) || opts[0];
        items.push({
          schedule_code: chosen.scheduleCode,
          vaccine_name: chosen.vaccineName,
          dose_label: chosen.doseLabel,
          applied_date: draft.applied_date || today,
          network_type: draft.network_type,
          lot_number: draft.lot_number.trim() || null,
        });
      }
    }
    return items;
  }, [blocks, today]);

  const saveBatchMutation = useMutation({
    mutationFn: () =>
      api.post('/api/vaccines/doses/batch', {
        profile_id: profile.id,
        items: selectedItems,
      }),
    onSuccess: (res: any) => {
      toast.success(`${res?.saved || selectedItems.length} dose(s) registrada(s) na caderneta!`);
      onSaved();
      onOpenChange(false);
    },
    onError: (err: any) => toast.error(err.message || 'Erro ao salvar vacinas em lote.'),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
            <div>
              <DialogTitle className="flex items-center gap-2">
                <Layers className="w-5 h-5 text-teal-600" />
                Preencher Caderneta em Lote — {profile.name}
              </DialogTitle>
              <DialogDescription className="text-xs mt-0.5">
                Selecione as vacinas, marque as doses que já foram tomadas com a data e deixe o restante como pendente ou atrasada.
              </DialogDescription>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={loadAllPendingPni}
              className="gap-1.5 text-xs font-bold border-teal-600/40 text-teal-700 dark:text-teal-300"
            >
              <Sparkles className="w-3.5 h-3.5" /> Carregar PNI Pendentes
            </Button>
          </div>
        </DialogHeader>

        <div className="space-y-4 py-1">
          {blocks.map((block, bIdx) => {
            const entry = VACCINE_CATALOG.find((v) => v.id === block.catalogId) || VACCINE_CATALOG[0];
            return (
              <div key={block.uid} className="rounded-2xl border bg-muted/20 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-1 min-w-[220px]">
                    <Badge variant="outline" className="font-mono text-[11px] shrink-0">
                      #{bIdx + 1}
                    </Badge>
                    <Select value={block.catalogId} onValueChange={(v) => changeBlockVaccine(block.uid, v)}>
                      <SelectTrigger className="h-9 font-bold text-xs sm:text-sm bg-background">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {VACCINE_CATALOG.map((v) => (
                          <SelectItem key={v.id} value={v.id}>
                            {v.shortName} — {v.schemeBadge} ({v.doses.length} {v.doses.length === 1 ? 'dose' : 'doses'})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {blocks.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-rose-600 shrink-0"
                      onClick={() => removeBlock(block.uid)}
                      title="Remover vacina da lista"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  )}
                </div>

                {/* Doses da vacina selecionada */}
                <div className="space-y-2">
                  {entry.doses.map((dose) => {
                    const draft = block.doses[dose.id];
                    const coverage = draft?.taken ? null : getDoseCoverage(entry, dose);
                    const dueDate =
                      typeof dose.targetMonths === 'number'
                        ? addMonthsISO(profile.birth_date, dose.targetMonths)
                        : null;
                    const isOverdue = Boolean(dueDate && dueDate < today);

                    if (coverage) {
                      return (
                        <div
                          key={dose.id}
                          className="p-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span className="font-bold">{dose.label}</span>
                            <span className="text-muted-foreground">({dose.milestoneHint})</span>
                          </div>
                          <Badge variant="outline" className="bg-background text-emerald-700 dark:text-emerald-300 border-emerald-500/40 text-[10px]">
                            {coverage.kind === 'saved'
                              ? `Já registrada em ${formatDateBR(coverage.date)}`
                              : `Coberta por ${coverage.label} (${formatDateBR(coverage.date)})`}
                          </Badge>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={dose.id}
                        className={cn(
                          'p-2.5 rounded-xl border transition-all space-y-2',
                          draft?.taken
                            ? 'bg-teal-500/10 border-teal-500/45'
                            : isOverdue
                            ? 'bg-rose-500/[0.06] border-rose-500/30'
                            : 'bg-background border-border'
                        )}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="flex items-center gap-2.5 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={Boolean(draft?.taken)}
                              onChange={(e) =>
                                updateDoseDraft(block.uid, dose.id, { taken: e.target.checked })
                              }
                              className="w-4 h-4 rounded border-slate-400 text-teal-600 focus:ring-teal-500"
                            />
                            <div>
                              <span className="text-xs sm:text-sm font-bold">
                                {entry.id === 'hepb' && dose.id === 'hepb_2'
                                  ? '2ª dose (via Hexa / Penta ou isolada)'
                                  : entry.id === 'hepb' && dose.id === 'hepb_3'
                                  ? '3ª dose (via Hexa / Penta ou isolada)'
                                  : dose.label}
                              </span>
                              <span className="text-[11px] text-muted-foreground ml-1.5">({dose.milestoneHint})</span>
                            </div>
                          </label>

                          {!draft?.taken && (() => {
                            const opts = getDoseOptions(entry, dose);
                            const susOpt = opts.find((o) => o.network === 'sus');
                            const privOpt = opts.find((o) => o.network === 'private');
                            return (
                              <div className="flex flex-wrap items-center gap-1.5">
                                {isOverdue ? (
                                  <Badge variant="destructive" className="text-[10px] gap-1">
                                    <AlertTriangle className="w-3 h-3" /> Atrasada ({formatDateBR(dueDate!)})
                                  </Badge>
                                ) : (
                                  <Badge variant="secondary" className="text-[10px] gap-1">
                                    <Clock className="w-3 h-3" /> Pendente {dueDate ? `(${formatDateBR(dueDate)})` : ''}
                                  </Badge>
                                )}
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  className="h-6 px-2 text-[10.5px] font-bold border-teal-600/40 text-teal-700 dark:text-teal-300 hover:bg-teal-500/10"
                                  onClick={() =>
                                    updateDoseDraft(block.uid, dose.id, {
                                      taken: true,
                                      network_type: 'sus',
                                      option_key: (susOpt || opts[0]).key,
                                    })
                                  }
                                >
                                  + SUS
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  className="h-6 px-2 text-[10.5px] font-bold border-indigo-600/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/10"
                                  onClick={() =>
                                    updateDoseDraft(block.uid, dose.id, {
                                      taken: true,
                                      network_type: 'private',
                                      option_key: (privOpt || opts[0]).key,
                                    })
                                  }
                                >
                                  + Privada{privOpt?.key.startsWith('hexa') ? ' (Hexa)' : ''}
                                </Button>
                              </div>
                            );
                          })()}
                        </div>

                        {draft?.taken && (() => {
                          const opts = getDoseOptions(entry, dose);
                          const chosen = opts.find((o) => o.key === draft.option_key) || opts[0];
                          return (
                            <div className="space-y-2 pt-1 pl-6">
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                <div className="space-y-1">
                                  <Label className="text-[11px]">Data da aplicação *</Label>
                                  <Input
                                    type="date"
                                    value={draft.applied_date}
                                    onChange={(e) =>
                                      updateDoseDraft(block.uid, dose.id, { applied_date: e.target.value })
                                    }
                                    className="h-8 text-xs"
                                    required
                                  />
                                </div>
                                <div className="space-y-1">
                                  <Label className="text-[11px]">Rede</Label>
                                  <Select
                                    value={draft.network_type}
                                    onValueChange={(v) => {
                                      const net = v as 'sus' | 'private';
                                      const matchNet = opts.find((o) => o.network === net) || opts[0];
                                      updateDoseDraft(block.uid, dose.id, {
                                        network_type: net,
                                        option_key: matchNet.key,
                                      });
                                    }}
                                  >
                                    <SelectTrigger className="h-8 text-xs">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="sus">SUS (Posto)</SelectItem>
                                      <SelectItem value="private">Privada</SelectItem>
                                    </SelectContent>
                                  </Select>
                                </div>
                                <div className="space-y-1">
                                  <Label className="text-[11px]">Lote (opcional)</Label>
                                  <Input
                                    value={draft.lot_number}
                                    onChange={(e) =>
                                      updateDoseDraft(block.uid, dose.id, { lot_number: e.target.value })
                                    }
                                    placeholder="Ex: AB123"
                                    className="h-8 text-xs"
                                  />
                                </div>
                              </div>

                              {opts.length > 1 && (
                                <div className="space-y-1">
                                  <Label className="text-[11px]">Vacina aplicada nesta dose</Label>
                                  <Select
                                    value={chosen.key}
                                    onValueChange={(k) => {
                                      const picked = opts.find((o) => o.key === k) || opts[0];
                                      updateDoseDraft(block.uid, dose.id, {
                                        option_key: picked.key,
                                        network_type: picked.network,
                                      });
                                    }}
                                  >
                                    <SelectTrigger className="h-8 text-xs bg-background">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {opts.map((o) => (
                                        <SelectItem key={o.key} value={o.key}>
                                          {o.label}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                  {chosen.coverageSummary && (
                                    <p className="text-[10.5px] text-teal-700 dark:text-teal-300 font-medium">
                                      ✓ {chosen.coverageSummary}
                                    </p>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <Button
            type="button"
            variant="outline"
            onClick={addBlock}
            className="w-full border-dashed border-2 h-10 gap-1.5 font-bold text-xs text-teal-700 dark:text-teal-300 hover:bg-teal-500/10"
          >
            <Plus className="w-4 h-4" /> Adicionar outra vacina
          </Button>
        </div>

        <DialogFooter className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <span className="text-xs text-muted-foreground">
            {selectedItems.length} {selectedItems.length === 1 ? 'dose marcada' : 'doses marcadas'} para salvar
          </span>
          <div className="flex gap-2 justify-end">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={selectedItems.length === 0 || saveBatchMutation.isPending}
              onClick={() => saveBatchMutation.mutate()}
              className="bg-teal-600 hover:bg-teal-700 text-white font-bold gap-1.5"
            >
              {saveBatchMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              Salvar {selectedItems.length} dose(s)
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
