import { useState, useMemo, useEffect } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  CheckCircle2,
  AlertTriangle,
  Clock,
  Layers,
  Loader2,
  CalendarDays,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import { api } from '@/lib/api';
import { formatDateBR } from '@/lib/format';
import {
  VaccineDoseRecord,
  VaccineProfile,
  findCatalogEntryByNameAndDose,
} from '@/lib/vaccines-pni';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';

interface BatchDosePayload {
  schedule_code: string | null;
  vaccine_name: string;
  dose_label: string;
  network_type: 'sus' | 'private';
}

interface MilestoneSlot {
  id: string;
  title: string;
  subtitle?: string;
  checkCodes: string[]; // códigos PNI ou nome+dose para saber se já foi registrada
  susDoses?: BatchDosePayload[];
  privDoses?: BatchDosePayload[];
  susLabel?: string;
  privLabel?: string;
}

interface MilestoneGroup {
  id: string;
  title: string;
  months: number;
  slots: MilestoneSlot[];
}

const MILESTONE_GROUPS: MilestoneGroup[] = [
  {
    id: 'm0',
    title: 'Ao Nascer',
    months: 0,
    slots: [
      {
        id: 'm0_bcg',
        title: 'BCG',
        subtitle: 'Dose única',
        checkCodes: ['bcg_du'],
        susLabel: 'SUS',
        privLabel: 'Privada',
        susDoses: [{ schedule_code: 'bcg_du', vaccine_name: 'BCG (Bacilo Calmette-Guérin)', dose_label: 'Dose única', network_type: 'sus' }],
        privDoses: [{ schedule_code: 'bcg_du', vaccine_name: 'BCG (Bacilo Calmette-Guérin)', dose_label: 'Dose única', network_type: 'private' }],
      },
      {
        id: 'm0_hepb',
        title: 'Hepatite B',
        subtitle: 'Dose ao nascer',
        checkCodes: ['hepb_d0'],
        susLabel: 'SUS',
        privLabel: 'Privada',
        susDoses: [{ schedule_code: 'hepb_d0', vaccine_name: 'Hepatite B (Recombinante)', dose_label: 'Dose ao nascer', network_type: 'sus' }],
        privDoses: [{ schedule_code: 'hepb_d0', vaccine_name: 'Hepatite B (Recombinante)', dose_label: 'Dose ao nascer', network_type: 'private' }],
      },
    ],
  },
  {
    id: 'm2',
    title: '2 Meses',
    months: 2,
    slots: [
      {
        id: 'm2_combo',
        title: 'Penta + VIP (SUS) ou Hexavalente (Privada)',
        subtitle: 'Difteria, Tétano, Coqueluche, Hib, Hepatite B e Pólio',
        checkCodes: ['penta_d1', 'vip_d1'],
        susLabel: 'SUS (Penta + VIP)',
        privLabel: 'Privada (Hexavalente)',
        susDoses: [
          { schedule_code: 'penta_d1', vaccine_name: 'Penta (DTP + Hib + Hepatite B)', dose_label: '1ª dose', network_type: 'sus' },
          { schedule_code: 'vip_d1', vaccine_name: 'VIP (Poliomielite Inativada)', dose_label: '1ª dose', network_type: 'sus' },
        ],
        privDoses: [
          { schedule_code: null, vaccine_name: 'Hexavalente Acelular (DTPa + VIP + Hib + HB)', dose_label: '1ª dose', network_type: 'private' },
        ],
      },
      {
        id: 'm2_pneumo',
        title: 'Pneumocócica (1ª dose)',
        checkCodes: ['pneumo10_d1'],
        susLabel: 'SUS (VPC10)',
        privLabel: 'Privada (VPC15/20)',
        susDoses: [{ schedule_code: 'pneumo10_d1', vaccine_name: 'Pneumocócica 10-valente (VPC10)', dose_label: '1ª dose', network_type: 'sus' }],
        privDoses: [{ schedule_code: null, vaccine_name: 'Pneumocócica 15 ou 20-valente (VPC15 / VPC20)', dose_label: '1ª dose', network_type: 'private' }],
      },
      {
        id: 'm2_rota',
        title: 'Rotavírus (1ª dose oral)',
        checkCodes: ['rotavirus_d1'],
        susLabel: 'SUS (Mono)',
        privLabel: 'Privada (RV5)',
        susDoses: [{ schedule_code: 'rotavirus_d1', vaccine_name: 'Rotavírus Humano Monovalente (VRH)', dose_label: '1ª dose', network_type: 'sus' }],
        privDoses: [{ schedule_code: null, vaccine_name: 'Rotavírus Pentavalente (RV5)', dose_label: '1ª dose', network_type: 'private' }],
      },
    ],
  },
  {
    id: 'm3',
    title: '3 Meses',
    months: 3,
    slots: [
      {
        id: 'm3_meningo',
        title: 'Meningocócica (1ª dose)',
        checkCodes: ['meningo_d1'],
        susLabel: 'SUS (Meningo C)',
        privLabel: 'Privada (ACWY)',
        susDoses: [{ schedule_code: 'meningo_d1', vaccine_name: 'Meningocócica C (Conjugada)', dose_label: '1ª dose', network_type: 'sus' }],
        privDoses: [{ schedule_code: null, vaccine_name: 'Meningocócica ACWY (Conjugada)', dose_label: '1ª dose', network_type: 'private' }],
      },
      {
        id: 'm3_menb',
        title: 'Meningocócica B (1ª dose)',
        subtitle: 'Exclusiva rede privada',
        checkCodes: ['menb_d1'],
        privLabel: 'Privada (Bexsero)',
        privDoses: [{ schedule_code: null, vaccine_name: 'Meningocócica B (Bexsero)', dose_label: '1ª dose', network_type: 'private' }],
      },
    ],
  },
  {
    id: 'm4',
    title: '4 Meses',
    months: 4,
    slots: [
      {
        id: 'm4_combo',
        title: 'Penta + VIP (SUS) ou Hexavalente (Privada)',
        subtitle: '2ª dose do esquema básico',
        checkCodes: ['penta_d2', 'vip_d2'],
        susLabel: 'SUS (Penta + VIP)',
        privLabel: 'Privada (Hexavalente)',
        susDoses: [
          { schedule_code: 'penta_d2', vaccine_name: 'Penta (DTP + Hib + Hepatite B)', dose_label: '2ª dose', network_type: 'sus' },
          { schedule_code: 'vip_d2', vaccine_name: 'VIP (Poliomielite Inativada)', dose_label: '2ª dose', network_type: 'sus' },
        ],
        privDoses: [
          { schedule_code: null, vaccine_name: 'Hexavalente Acelular (DTPa + VIP + Hib + HB)', dose_label: '2ª dose', network_type: 'private' },
        ],
      },
      {
        id: 'm4_pneumo',
        title: 'Pneumocócica (2ª dose)',
        checkCodes: ['pneumo10_d2'],
        susLabel: 'SUS (VPC10)',
        privLabel: 'Privada (VPC15/20)',
        susDoses: [{ schedule_code: 'pneumo10_d2', vaccine_name: 'Pneumocócica 10-valente (VPC10)', dose_label: '2ª dose', network_type: 'sus' }],
        privDoses: [{ schedule_code: null, vaccine_name: 'Pneumocócica 15 ou 20-valente (VPC15 / VPC20)', dose_label: '2ª dose', network_type: 'private' }],
      },
      {
        id: 'm4_rota',
        title: 'Rotavírus (2ª dose oral)',
        checkCodes: ['rotavirus_d2'],
        susLabel: 'SUS (Mono)',
        privLabel: 'Privada (RV5)',
        susDoses: [{ schedule_code: 'rotavirus_d2', vaccine_name: 'Rotavírus Humano Monovalente (VRH)', dose_label: '2ª dose', network_type: 'sus' }],
        privDoses: [{ schedule_code: null, vaccine_name: 'Rotavírus Pentavalente (RV5)', dose_label: '2ª dose', network_type: 'private' }],
      },
    ],
  },
  {
    id: 'm5',
    title: '5 Meses',
    months: 5,
    slots: [
      {
        id: 'm5_meningo',
        title: 'Meningocócica (2ª dose)',
        checkCodes: ['meningo_d2'],
        susLabel: 'SUS (Meningo C)',
        privLabel: 'Privada (ACWY)',
        susDoses: [{ schedule_code: 'meningo_d2', vaccine_name: 'Meningocócica C (Conjugada)', dose_label: '2ª dose', network_type: 'sus' }],
        privDoses: [{ schedule_code: null, vaccine_name: 'Meningocócica ACWY (Conjugada)', dose_label: '2ª dose', network_type: 'private' }],
      },
      {
        id: 'm5_menb',
        title: 'Meningocócica B (2ª dose)',
        subtitle: 'Exclusiva rede privada',
        checkCodes: ['menb_d2'],
        privLabel: 'Privada (Bexsero)',
        privDoses: [{ schedule_code: null, vaccine_name: 'Meningocócica B (Bexsero)', dose_label: '2ª dose', network_type: 'private' }],
      },
    ],
  },
  {
    id: 'm6',
    title: '6 Meses',
    months: 6,
    slots: [
      {
        id: 'm6_combo',
        title: 'Penta + VIP (SUS) ou Hexavalente (Privada)',
        subtitle: '3ª dose (completa Hepatite B e esquema básico)',
        checkCodes: ['penta_d3', 'vip_d3'],
        susLabel: 'SUS (Penta + VIP)',
        privLabel: 'Privada (Hexavalente)',
        susDoses: [
          { schedule_code: 'penta_d3', vaccine_name: 'Penta (DTP + Hib + Hepatite B)', dose_label: '3ª dose', network_type: 'sus' },
          { schedule_code: 'vip_d3', vaccine_name: 'VIP (Poliomielite Inativada)', dose_label: '3ª dose', network_type: 'sus' },
        ],
        privDoses: [
          { schedule_code: null, vaccine_name: 'Hexavalente Acelular (DTPa + VIP + Hib + HB)', dose_label: '3ª dose', network_type: 'private' },
        ],
      },
      {
        id: 'm6_pneumo3',
        title: 'Pneumocócica (3ª dose)',
        subtitle: 'Esquema 3+1 da rede privada',
        checkCodes: ['ppriv_d3'],
        privLabel: 'Privada (VPC15/20)',
        privDoses: [{ schedule_code: null, vaccine_name: 'Pneumocócica 15 ou 20-valente (VPC15 / VPC20)', dose_label: '3ª dose', network_type: 'private' }],
      },
      {
        id: 'm6_rota3',
        title: 'Rotavírus (3ª dose oral)',
        subtitle: 'Esquema RV5 da rede privada',
        checkCodes: ['rv5_d3'],
        privLabel: 'Privada (RV5)',
        privDoses: [{ schedule_code: null, vaccine_name: 'Rotavírus Pentavalente (RV5)', dose_label: '3ª dose', network_type: 'private' }],
      },
      {
        id: 'm6_flu1',
        title: 'Gripe / Influenza (1ª dose)',
        checkCodes: ['influenza_d1'],
        susLabel: 'SUS (3V)',
        privLabel: 'Privada (4V)',
        susDoses: [{ schedule_code: 'influenza_d1', vaccine_name: 'Influenza Trivalente (Gripe — SUS)', dose_label: '1ª dose', network_type: 'sus' }],
        privDoses: [{ schedule_code: null, vaccine_name: 'Influenza Tetravalente (Gripe 4V — Privada)', dose_label: '1ª dose', network_type: 'private' }],
      },
    ],
  },
  {
    id: 'm9',
    title: '9 Meses',
    months: 9,
    slots: [
      {
        id: 'm9_fa',
        title: 'Febre Amarela (1ª dose)',
        checkCodes: ['febre_amarela_d1'],
        susLabel: 'SUS',
        privLabel: 'Privada',
        susDoses: [{ schedule_code: 'febre_amarela_d1', vaccine_name: 'Febre Amarela (Atenuada)', dose_label: '1ª dose', network_type: 'sus' }],
        privDoses: [{ schedule_code: 'febre_amarela_d1', vaccine_name: 'Febre Amarela (Atenuada)', dose_label: '1ª dose', network_type: 'private' }],
      },
    ],
  },
  {
    id: 'm12',
    title: '12 Meses (1 Ano)',
    months: 12,
    slots: [
      {
        id: 'm12_scr',
        title: 'Tríplice Viral — SCR (1ª dose)',
        checkCodes: ['triplice_viral_d1'],
        susLabel: 'SUS',
        privLabel: 'Privada',
        susDoses: [{ schedule_code: 'triplice_viral_d1', vaccine_name: 'Tríplice Viral (SCR)', dose_label: '1ª dose', network_type: 'sus' }],
        privDoses: [{ schedule_code: 'triplice_viral_d1', vaccine_name: 'Tríplice Viral (SCR)', dose_label: '1ª dose', network_type: 'private' }],
      },
      {
        id: 'm12_pneumo_ref',
        title: 'Pneumocócica (Reforço)',
        checkCodes: ['pneumo10_ref'],
        susLabel: 'SUS (VPC10)',
        privLabel: 'Privada (VPC15/20)',
        susDoses: [{ schedule_code: 'pneumo10_ref', vaccine_name: 'Pneumocócica 10-valente (VPC10)', dose_label: 'Reforço', network_type: 'sus' }],
        privDoses: [{ schedule_code: null, vaccine_name: 'Pneumocócica 15 ou 20-valente (VPC15 / VPC20)', dose_label: 'Reforço', network_type: 'private' }],
      },
      {
        id: 'm12_meningo_ref',
        title: 'Meningocócica (Reforço 12 meses)',
        checkCodes: ['meningo_ref'],
        susLabel: 'SUS (C / ACWY)',
        privLabel: 'Privada (ACWY)',
        susDoses: [{ schedule_code: 'meningo_ref', vaccine_name: 'Meningocócica C (Conjugada)', dose_label: 'Reforço', network_type: 'sus' }],
        privDoses: [{ schedule_code: 'meningo_ref', vaccine_name: 'Meningocócica ACWY (Conjugada)', dose_label: 'Reforço (12 meses)', network_type: 'private' }],
      },
      {
        id: 'm12_hepa',
        title: 'Hepatite A (1ª dose / SUS)',
        checkCodes: ['hepa_du'],
        susLabel: 'SUS (Dose única)',
        privLabel: 'Privada (1ª de 2)',
        susDoses: [{ schedule_code: 'hepa_du', vaccine_name: 'Hepatite A (Inativada — SUS)', dose_label: 'Dose única', network_type: 'sus' }],
        privDoses: [{ schedule_code: null, vaccine_name: 'Hepatite A (Inativada — Esquema 2 Doses)', dose_label: '1ª dose', network_type: 'private' }],
      },
    ],
  },
  {
    id: 'm15',
    title: '15 Meses',
    months: 15,
    slots: [
      {
        id: 'm15_tetra',
        title: 'Tetra Viral — SCRV (Sarampo, Caxumba, Rubéola e Varicela)',
        checkCodes: ['tetra_viral_du'],
        susLabel: 'SUS',
        privLabel: 'Privada',
        susDoses: [{ schedule_code: 'tetra_viral_du', vaccine_name: 'Tetra Viral (SCRV)', dose_label: 'Dose única', network_type: 'sus' }],
        privDoses: [{ schedule_code: 'tetra_viral_du', vaccine_name: 'Tetra Viral (SCRV)', dose_label: 'Dose única', network_type: 'private' }],
      },
      {
        id: 'm15_dtp_vip',
        title: 'DTP + VIP (SUS) ou DTPa-VIP (Privada)',
        subtitle: '1º reforço aos 15 meses',
        checkCodes: ['dtp_ref1', 'vip_ref'],
        susLabel: 'SUS (DTP + VIP)',
        privLabel: 'Privada (DTPa-VIP)',
        susDoses: [
          { schedule_code: 'dtp_ref1', vaccine_name: 'DTP (Tríplice Bacteriana)', dose_label: '1º reforço', network_type: 'sus' },
          { schedule_code: 'vip_ref', vaccine_name: 'VIP (Poliomielite Inativada)', dose_label: 'Reforço (15 meses)', network_type: 'sus' },
        ],
        privDoses: [
          { schedule_code: null, vaccine_name: 'DTPa-VIP / dTpa-VIP (Tríplice Acelular + Pólio)', dose_label: '1º reforço', network_type: 'private' },
        ],
      },
    ],
  },
  {
    id: 'm48',
    title: '4 Anos',
    months: 48,
    slots: [
      {
        id: 'm48_dtp',
        title: 'DTP (2º reforço)',
        checkCodes: ['dtp_ref2'],
        susLabel: 'SUS (DTP)',
        privLabel: 'Privada (DTPa-VIP)',
        susDoses: [{ schedule_code: 'dtp_ref2', vaccine_name: 'DTP (Tríplice Bacteriana)', dose_label: '2º reforço', network_type: 'sus' }],
        privDoses: [{ schedule_code: null, vaccine_name: 'DTPa-VIP / dTpa-VIP (Tríplice Acelular + Pólio)', dose_label: '2º reforço', network_type: 'private' }],
      },
      {
        id: 'm48_fa',
        title: 'Febre Amarela (Reforço 4 anos)',
        checkCodes: ['febre_amarela_ref'],
        susLabel: 'SUS',
        privLabel: 'Privada',
        susDoses: [{ schedule_code: 'febre_amarela_ref', vaccine_name: 'Febre Amarela (Atenuada)', dose_label: 'Reforço (4 anos)', network_type: 'sus' }],
        privDoses: [{ schedule_code: 'febre_amarela_ref', vaccine_name: 'Febre Amarela (Atenuada)', dose_label: 'Reforço (4 anos)', network_type: 'private' }],
      },
      {
        id: 'm48_varicela',
        title: 'Varicela (2ª dose)',
        checkCodes: ['varicela_d2'],
        susLabel: 'SUS',
        privLabel: 'Privada',
        susDoses: [{ schedule_code: 'varicela_d2', vaccine_name: 'Varicela (Catapora — Monovalente)', dose_label: '2ª dose', network_type: 'sus' }],
        privDoses: [{ schedule_code: 'varicela_d2', vaccine_name: 'Varicela (Catapora — Monovalente)', dose_label: '2ª dose', network_type: 'private' }],
      },
    ],
  },
];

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

type SlotChoice = 'none' | 'sus' | 'private';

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
  const [visitDates, setVisitDates] = useState<Record<string, string>>({});
  const [slotChoices, setSlotChoices] = useState<Record<string, SlotChoice>>({});
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

  // Mapeia todos os códigos PNI e vacinas já salvas na caderneta
  const savedMap = useMemo(() => {
    const map = new Map<string, { label: string; date: string }>();
    for (const d of existingDoses) {
      if (d.schedule_code && !map.has(d.schedule_code)) {
        map.set(d.schedule_code, { label: d.vaccine_name, date: d.applied_date });
      }
      const match = findCatalogEntryByNameAndDose(d.vaccine_name, d.dose_label, d.network_type);
      if (match?.dose?.id && !map.has(match.dose.id)) {
        map.set(match.dose.id, { label: match.entry.shortName, date: d.applied_date });
      }
      if (match?.dose?.scheduleCode && !map.has(match.dose.scheduleCode)) {
        map.set(match.dose.scheduleCode, { label: match.entry.shortName, date: d.applied_date });
      }
      if (match?.dose?.satisfiesPniCodes) {
        for (const c of match.dose.satisfiesPniCodes) {
          if (!map.has(c)) map.set(c, { label: match.entry.shortName, date: d.applied_date });
        }
      }
    }
    return map;
  }, [existingDoses]);

  const getSlotSaved = (slot: MilestoneSlot) => {
    for (const code of slot.checkCodes) {
      const hit = savedMap.get(code);
      if (hit) return hit;
    }
    return null;
  };

  useEffect(() => {
    if (!open) return;
    const dates: Record<string, string> = {};
    const exp: Record<string, boolean> = {};
    for (const grp of MILESTONE_GROUPS) {
      const suggested = addMonthsISO(profile.birth_date, grp.months);
      dates[grp.id] = suggested <= today ? suggested : today;
      // Expande automaticamente idades que já chegaram (ou têm pendência até hoje)
      exp[grp.id] = suggested <= today;
    }
    setVisitDates(dates);
    setSlotChoices({});
    setExpandedGroups(exp);
  }, [open, profile.id, profile.birth_date, today]);

  const markGroupAll = (grp: MilestoneGroup, net: 'sus' | 'private') => {
    setSlotChoices((prev) => {
      const next = { ...prev };
      for (const s of grp.slots) {
        if (getSlotSaved(s)) continue;
        if (net === 'sus' && s.susDoses) next[s.id] = 'sus';
        else if (net === 'private' && s.privDoses) next[s.id] = 'private';
        else if (s.privDoses) next[s.id] = 'private';
        else if (s.susDoses) next[s.id] = 'sus';
      }
      return next;
    });
  };

  const itemsToSave = useMemo(() => {
    const out: Array<BatchDosePayload & { applied_date: string }> = [];
    for (const grp of MILESTONE_GROUPS) {
      const dt = visitDates[grp.id] || today;
      for (const s of grp.slots) {
        if (getSlotSaved(s)) continue;
        const choice = slotChoices[s.id] || 'none';
        if (choice === 'none') continue;
        const payloads = choice === 'sus' ? s.susDoses : s.privDoses;
        if (!payloads) continue;
        for (const p of payloads) {
          out.push({ ...p, applied_date: dt });
        }
      }
    }
    return out;
  }, [visitDates, slotChoices, savedMap, today]);

  const saveBatchMutation = useMutation({
    mutationFn: () =>
      api.post('/api/vaccines/doses/batch', {
        profile_id: profile.id,
        items: itemsToSave,
      }),
    onSuccess: (res: any) => {
      toast.success(`${res?.saved || itemsToSave.length} vacina(s) registrada(s) na caderneta!`);
      onSaved();
      onOpenChange(false);
    },
    onError: (err: any) => toast.error(err.message || 'Erro ao salvar vacinas em lote.'),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-teal-600" />
            Preencher Caderneta por Idade — {profile.name}
          </DialogTitle>
          <DialogDescription className="text-xs">
            Siga os marcos da caderneta de vacinação, informe a data da visita e clique em <strong>SUS</strong> ou <strong>Privada</strong> nas doses já tomadas. O que não for marcado continua como pendente/atrasado.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-1">
          {MILESTONE_GROUPS.map((grp) => {
            const expectedDate = addMonthsISO(profile.birth_date, grp.months);
            const isPastDue = expectedDate < today;
            const savedCount = grp.slots.filter((s) => Boolean(getSlotSaved(s))).length;
            const pendingCount = grp.slots.length - savedCount;
            const isExpanded = Boolean(expandedGroups[grp.id]);

            return (
              <div key={grp.id} className="rounded-2xl border bg-muted/20 overflow-hidden">
                {/* Cabeçalho da Idade */}
                <div className="p-3 bg-card/80 flex flex-wrap items-center justify-between gap-2 border-b border-border/60">
                  <button
                    type="button"
                    onClick={() => setExpandedGroups((p) => ({ ...p, [grp.id]: !p[grp.id] }))}
                    className="flex items-center gap-2 text-left cursor-pointer"
                  >
                    {isExpanded ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
                    <span className="font-extrabold text-sm">{grp.title}</span>
                    <Badge variant={pendingCount === 0 ? 'default' : isPastDue ? 'destructive' : 'secondary'} className="text-[10px]">
                      {pendingCount === 0
                        ? 'Completa ✓'
                        : `${pendingCount} pendente(s)`}
                    </Badge>
                  </button>

                  {isExpanded && pendingCount > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <div className="flex items-center gap-1">
                        <CalendarDays className="w-3.5 h-3.5 text-muted-foreground" />
                        <Input
                          type="date"
                          value={visitDates[grp.id] || today}
                          onChange={(e) => setVisitDates((p) => ({ ...p, [grp.id]: e.target.value }))}
                          className="h-7 text-xs w-36"
                          title="Data em que tomou as vacinas desta idade"
                        />
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => markGroupAll(grp, 'sus')}
                        className="h-7 px-2 text-[11px] font-bold border-teal-600/40 text-teal-700 dark:text-teal-300"
                      >
                        Todas SUS
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => markGroupAll(grp, 'private')}
                        className="h-7 px-2 text-[11px] font-bold border-indigo-600/40 text-indigo-700 dark:text-indigo-300"
                      >
                        Todas Privada
                      </Button>
                    </div>
                  )}
                </div>

                {/* Vacinas daquela idade */}
                {isExpanded && (
                  <div className="p-3 space-y-2">
                    {grp.slots.map((slot) => {
                      const already = getSlotSaved(slot);
                      const choice = slotChoices[slot.id] || 'none';

                      if (already) {
                        return (
                          <div
                            key={slot.id}
                            className="p-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                              <span className="font-bold truncate">{slot.title}</span>
                            </div>
                            <Badge variant="outline" className="bg-background text-emerald-700 dark:text-emerald-300 border-emerald-500/40 text-[10px]">
                              {already.label} • {formatDateBR(already.date)}
                            </Badge>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={slot.id}
                          className={cn(
                            'p-2.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-all',
                            choice !== 'none'
                              ? 'bg-teal-500/10 border-teal-500/45'
                              : isPastDue
                              ? 'bg-background border-rose-500/30'
                              : 'bg-background border-border'
                          )}
                        >
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-bold leading-snug">{slot.title}</p>
                            {slot.subtitle && (
                              <p className="text-[11px] text-muted-foreground">{slot.subtitle}</p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            {choice === 'none' && (
                              isPastDue ? (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-600 mr-1">
                                  <AlertTriangle className="w-3 h-3" /> Atrasada
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-muted-foreground mr-1">
                                  <Clock className="w-3 h-3" /> Pendente
                                </span>
                              )
                            )}

                            {slot.susDoses && (
                              <Button
                                type="button"
                                size="sm"
                                variant={choice === 'sus' ? 'default' : 'outline'}
                                onClick={() =>
                                  setSlotChoices((p) => ({
                                    ...p,
                                    [slot.id]: choice === 'sus' ? 'none' : 'sus',
                                  }))
                                }
                                className={cn(
                                  'h-7 px-2.5 text-[11px] font-bold',
                                  choice === 'sus'
                                    ? 'bg-teal-600 hover:bg-teal-700 text-white'
                                    : 'border-teal-600/40 text-teal-700 dark:text-teal-300'
                                )}
                              >
                                {choice === 'sus' ? '✓ ' : ''}
                                {slot.susLabel || 'SUS'}
                              </Button>
                            )}

                            {slot.privDoses && (
                              <Button
                                type="button"
                                size="sm"
                                variant={choice === 'private' ? 'default' : 'outline'}
                                onClick={() =>
                                  setSlotChoices((p) => ({
                                    ...p,
                                    [slot.id]: choice === 'private' ? 'none' : 'private',
                                  }))
                                }
                                className={cn(
                                  'h-7 px-2.5 text-[11px] font-bold',
                                  choice === 'private'
                                    ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
                                    : 'border-indigo-600/40 text-indigo-700 dark:text-indigo-300'
                                )}
                              >
                                {choice === 'private' ? '✓ ' : ''}
                                {slot.privLabel || 'Privada'}
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <DialogFooter className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-2">
          <span className="text-xs text-muted-foreground">
            {itemsToSave.length} {itemsToSave.length === 1 ? 'registro será salvo' : 'registros serão salvos'}
          </span>
          <div className="flex gap-2 justify-end">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={itemsToSave.length === 0 || saveBatchMutation.isPending}
              onClick={() => saveBatchMutation.mutate()}
              className="bg-teal-600 hover:bg-teal-700 text-white font-bold gap-1.5"
            >
              {saveBatchMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              Salvar ({itemsToSave.length})
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
