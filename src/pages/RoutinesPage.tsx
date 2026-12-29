import { PageHeader } from '@/components/PageHeader';
import { RoutinesHabitsPanel } from '@/components/routines/RoutinesHabitsPanel';

export default function RoutinesPage() {
  return (
    <div className="min-h-screen">
      <PageHeader
        title="Rotinas & Hábitos"
        subtitle="Horários diários, hábitos recorrentes e monitor de consistência por membro da família"
      />
      <div className="max-w-7xl mx-auto p-4 sm:p-6">
        <RoutinesHabitsPanel />
      </div>
    </div>
  );
}
