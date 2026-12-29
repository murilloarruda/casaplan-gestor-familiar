import { lazy, Suspense } from 'react';
import { PageHeader } from '@/components/PageHeader';

const HomeRoutinePage = lazy(() => import('@/pages/HomeRoutinePage'));

export default function NotesPage() {
  return (
    <div className="min-h-screen">
      <PageHeader
        title="Mural de Recados"
        subtitle="Avisos rápidos, lembretes fixados no topo e post-its compartilhados com o tablet da casa"
      />
      <div className="max-w-7xl mx-auto p-4 sm:p-6">
        <Suspense fallback={<div className="py-12 text-center text-xs text-muted-foreground">Carregando...</div>}>
          <HomeRoutinePage embeddedSection="notes" />
        </Suspense>
      </div>
    </div>
  );
}
