import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck, FileText } from 'lucide-react';
import { CasaPlanIcon } from '@/components/CasaPlanLogo';
import { Button } from '@/components/ui/button';

export default function LegalPage({ type }: { type: 'terms' | 'privacy' }) {
  const isTerms = type === 'terms';

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card/80 backdrop-blur-sm sticky top-0 z-20">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 font-black text-base">
            <CasaPlanIcon className="w-7 h-7 rounded-lg" />
            <span>CasaPlan</span>
          </Link>
          <Button asChild variant="ghost" size="sm" className="gap-1.5">
            <Link to="/login">
              <ArrowLeft className="w-4 h-4" /> Voltar
            </Link>
          </Button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400">
            {isTerms ? <FileText className="w-6 h-6" /> : <ShieldCheck className="w-6 h-6" />}
          </div>
          <div>
            <h1 className="text-2xl font-black tracking-tight">
              {isTerms ? 'Termos de Uso — CasaPlan' : 'Política de Privacidade & LGPD — CasaPlan'}
            </h1>
            <p className="text-xs text-muted-foreground">Última atualização: Dezembro de 2026</p>
          </div>
        </div>

        {isTerms ? (
          <div className="space-y-4 text-sm leading-relaxed text-muted-foreground">
            <section className="space-y-1.5">
              <h2 className="text-base font-bold text-foreground">1. Objeto do Serviço</h2>
              <p>
                O CasaPlan é uma plataforma de organização doméstica e familiar (finanças compartilhadas, rotinas, alimentação, manutenção e registros pessoais de saúde) operada em ambiente isolado por família.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-base font-bold text-foreground">2. Cadastro e Responsabilidade da Conta</h2>
              <p>
                Cada família possui um ou mais administradores responsáveis pelos membros convidados e pelo uso do PIN de proteção em dispositivos compartilhados (Modo Tablet). Você é responsável pela guarda de sua senha e por manter seus dados de acesso atualizados.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-base font-bold text-foreground">3. Caráter Informativo em Saúde e Finanças</h2>
              <p>
                Os registros de vacinas, sintomas, doses e cálculos financeiros têm finalidade exclusivamente organizacional e não substituem orientação médica, farmacêutica ou contábil profissional.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-base font-bold text-foreground">4. Exportação e Encerramento</h2>
              <p>
                O administrador da família pode exportar os dados da casa em formato JSON através do módulo de Configurações &amp; Backup a qualquer momento.
              </p>
            </section>
          </div>
        ) : (
          <div className="space-y-4 text-sm leading-relaxed text-muted-foreground">
            <section className="space-y-1.5">
              <h2 className="text-base font-bold text-foreground">1. Isolamento Estrito por Família</h2>
              <p>
                Todos os registros financeiros, documentos do Cofre, anexos, exames, vacinas e rotinas são vinculados ao identificador exclusivo da sua família (`family_id`). Arquivos enviados só podem ser acessados por membros autenticados da própria casa.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-base font-bold text-foreground">2. Dados Sensíveis e Segurança</h2>
              <p>
                Senhas são armazenadas com hash irreversível (`bcrypt`), credenciais de integrações financeiras são criptografadas com AES-256-GCM e telas sensíveis no Modo Tablet exigem validação do PIN de 4 dígitos no servidor.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-base font-bold text-foreground">3. Uso de Dados (LGPD — Lei nº 13.709/2018)</h2>
              <p>
                O CasaPlan não vende, compartilha ou utiliza dados familiares, financeiros ou de saúde para publicidade ou treinamento de modelos externos. Os dados são tratados unicamente para executar as funcionalidades contratadas pela família.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-base font-bold text-foreground">4. Direitos do Titular</h2>
              <p>
                Você pode visualizar, corrigir, exportar (backup) ou excluir seus registros diretamente pelo sistema ou solicitar ao administrador da sua família.
              </p>
            </section>
          </div>
        )}

        <div className="pt-4 border-t flex gap-4 text-xs">
          <Link to={isTerms ? '/privacidade' : '/termos'} className="text-teal-600 dark:text-teal-400 font-semibold hover:underline">
            {isTerms ? 'Ler Política de Privacidade →' : 'Ler Termos de Uso →'}
          </Link>
        </div>
      </main>
    </div>
  );
}
