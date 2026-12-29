import { lazy, Suspense } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';

const TasksPage = lazy(() => import('@/pages/TasksPage'));

/**
 * Rota /tarefas agora exibe somente Tarefas da Casa.
 * Mantém redirecionamentos de compatibilidade para links antigos (?tab=rotinas, recados, contatos, engajamento).
 */
export default function TasksFamilyHubPage() {
  const [searchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');

  if (rawTab === 'rotinas') {
    return <Navigate to="/rotinas" replace />;
  }
  if (rawTab === 'recados') {
    return <Navigate to="/recados" replace />;
  }
  if (rawTab === 'contatos') {
    return <Navigate to="/manutencao?tab=contatos" replace />;
  }
  if (rawTab === 'engajamento') {
    return <Navigate to="/viagens-datas?tab=familia" replace />;
  }

  return (
    <Suspense fallback={<div className="py-12 text-center text-xs text-muted-foreground">Carregando...</div>}>
      <TasksPage />
    </Suspense>
  );
}
