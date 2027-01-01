import { lazy, Suspense } from 'react';
import { PageHeader } from '@/components/PageHeader';

const VaultHealthPage = lazy(() => import('@/pages/VaultHealthPage'));

const TabLoader = () => (
  <div className="py-12 text-center text-xs text-muted-foreground">Carregando arquivo...</div>
);

export default function VaultDocumentsPage() {
  return (
    <div className="min-h-screen">
      <PageHeader
        title="Arquivo"
        subtitle="Documentos pessoais, contratos, notas fiscais e garantias da família"
      />
      <div className="max-w-7xl mx-auto p-4 sm:p-6">
        <Suspense fallback={<TabLoader />}>
          <VaultHealthPage embeddedSection="vault" />
        </Suspense>
      </div>
    </div>
  );
}
