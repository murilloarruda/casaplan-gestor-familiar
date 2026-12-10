import { lazy, Suspense } from 'react';
import { PageHeader } from '@/components/PageHeader';

const VaultHealthPage = lazy(() => import('@/pages/VaultHealthPage'));

const TabLoader = () => (
  <div className="py-12 text-center text-xs text-muted-foreground">Carregando cofre...</div>
);

export default function VaultDocumentsPage() {
  return (
    <div className="min-h-screen">
      <PageHeader
        title="Cofre & Garantias"
        subtitle="Documentos pessoais, contratos, escrituras, notas fiscais e controle de garantias protegidos por PIN"
      />
      <div className="max-w-7xl mx-auto p-4 sm:p-6">
        <Suspense fallback={<TabLoader />}>
          <VaultHealthPage embeddedSection="vault" />
        </Suspense>
      </div>
    </div>
  );
}
