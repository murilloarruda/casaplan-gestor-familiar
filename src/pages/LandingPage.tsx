import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  Wallet,
  HeartPulse,
  Tablet,
  Utensils,
  CheckCircle2,
  ArrowRight,
  Lock,
  Sparkles,
  CalendarDays,
  Users,
} from 'lucide-react';
import { CasaPlanIcon } from '@/components/CasaPlanLogo';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

const FEATURES = [
  {
    icon: Wallet,
    color: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10',
    title: 'Finanças & Rateio Justo',
    desc: 'Controle proventos, contas fixas, cartões e dívidas coletivas com divisão proporcional à renda ou 50/50 e fechamento Pix do mês.',
  },
  {
    icon: HeartPulse,
    color: 'text-rose-600 dark:text-rose-400 bg-rose-500/10',
    title: 'Prontuário, Vacinas & Farmacinha',
    desc: 'Linha do tempo clínica para adultos, crianças e pets, caderneta PNI completa, registro de sintomas e cartão S.O.S. de emergência.',
  },
  {
    icon: Tablet,
    color: 'text-teal-600 dark:text-teal-400 bg-teal-500/10',
    title: 'Modo Tablet da Casa + PIN',
    desc: 'Deixe um tablet na parede ou cozinha com tarefas, compras e recados visíveis, protegendo bancos e cofre com PIN de 4 dígitos.',
  },
  {
    icon: Utensils,
    color: 'text-amber-600 dark:text-amber-400 bg-amber-500/10',
    title: 'Alimentação, Rotinas & Manutenção',
    desc: 'Cardápio semanal, lista de compras integrada, hábitos com sequência diária, veículos, revisões e patrimônio da casa.',
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Header */}
      <header className="border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5">
            <CasaPlanIcon className="w-9 h-9 rounded-xl shadow-md" />
            <div>
              <span className="font-black text-lg tracking-tight text-white">CasaPlan</span>
              <span className="hidden sm:inline-block ml-2 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-teal-500/15 text-teal-300 border border-teal-500/30">
                Gestor Familiar
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex text-slate-200 hover:text-white hover:bg-slate-800">
              <Link to="/login?mode=tablet">Conectar Tablet</Link>
            </Button>
            <Button asChild variant="outline" size="sm" className="border-slate-700 bg-slate-900 text-slate-100 hover:bg-slate-800 px-2.5 sm:px-3 text-xs sm:text-sm">
              <Link to="/login">Entrar</Link>
            </Button>
            <Button asChild size="sm" className="bg-teal-600 hover:bg-teal-500 text-white font-bold px-2.5 sm:px-3 text-xs sm:text-sm">
              <Link to="/login?mode=create">
                Criar <span className="hidden sm:inline ml-1">minha Casa</span><span className="sm:hidden ml-1">Casa</span>
              </Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden py-16 sm:py-24 px-4 sm:px-6">
        <div className="pointer-events-none absolute -top-24 left-1/4 w-96 h-96 rounded-full bg-teal-500/15 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 right-1/4 w-96 h-96 rounded-full bg-sky-500/10 blur-3xl" />

        <div className="max-w-4xl mx-auto text-center space-y-6 relative z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-500/10 border border-teal-500/30 text-xs font-bold text-teal-300">
            <Sparkles className="w-3.5 h-3.5" /> Um painel único e privado para organizar toda a sua casa
          </div>

          <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white leading-tight">
            Finanças, Saúde, Rotinas e Manutenção da Família em um só lugar
          </h1>

          <p className="text-base sm:text-lg text-slate-300 max-w-2xl mx-auto leading-relaxed">
            Chega de planilhas soltas, cadernetas perdidas e contas misturadas. Cada família tem seu ambiente 100% isolado, pronto para usar no celular, computador ou tablet na parede.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Button asChild size="lg" className="bg-teal-600 hover:bg-teal-500 text-white font-bold gap-2 h-12 px-6">
              <Link to="/login?mode=create">
                Criar minha Casa Grátis <ArrowRight className="w-4 h-4" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="border-slate-700 bg-slate-900/80 text-slate-100 hover:bg-slate-800 h-12 px-6">
              <Link to="/login">Já tenho uma conta</Link>
            </Button>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 pt-4 text-xs text-slate-400">
            <span className="flex items-center gap-1.5"><Lock className="w-3.5 h-3.5 text-teal-400" /> Dados isolados por família</span>
            <span className="flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5 text-teal-400" /> PIN para proteger Bancos &amp; Cofre</span>
            <span className="flex items-center gap-1.5"><Users className="w-3.5 h-3.5 text-teal-400" /> Convite por link para o cônjuge</span>
            <span className="flex items-center gap-1.5"><CalendarDays className="w-3.5 h-3.5 text-teal-400" /> Sincronização com Google Calendar</span>
          </div>
        </div>
      </section>

      {/* Pilares */}
      <section className="py-12 px-4 sm:px-6 border-t border-slate-800/70 bg-slate-900/40">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-10 space-y-2">
            <h2 className="text-2xl sm:text-3xl font-black text-white">Tudo o que uma casa precisa no dia a dia</h2>
            <p className="text-sm text-slate-400">Projetado para adultos gerenciarem de qualquer lugar e para a família acompanhar no Tablet.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <Card key={f.title} className="bg-slate-900/80 border-slate-800 text-slate-100">
                  <CardContent className="p-6 flex items-start gap-4">
                    <div className={`p-3 rounded-xl shrink-0 ${f.color}`}>
                      <Icon className="w-6 h-6" />
                    </div>
                    <div className="space-y-1.5">
                      <h3 className="font-bold text-base text-white">{f.title}</h3>
                      <p className="text-sm text-slate-300 leading-relaxed">{f.desc}</p>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* Planos */}
      <section className="py-12 px-4 sm:px-6 border-t border-slate-800/70">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-10 space-y-2">
            <h2 className="text-2xl sm:text-3xl font-black text-white">Planos simples para cada tamanho de casa</h2>
            <p className="text-sm text-slate-400">Comece com 14 dias grátis no Casa Pro para testar tudo sem compromisso.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <Card className="bg-slate-900/80 border-slate-800 text-slate-100 flex flex-col justify-between">
              <CardContent className="p-6 space-y-4">
                <div>
                  <h3 className="font-bold text-base text-white">Grátis</h3>
                  <p className="text-2xl font-black mt-1">R$ 0</p>
                </div>
                <ul className="space-y-2 text-xs text-slate-300">
                  <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" /> Até 2 adultos na casa</li>
                  <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" /> Tarefas, Compras e Calendário</li>
                  <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" /> 50 MB para anexos</li>
                </ul>
                <Button asChild variant="outline" className="w-full border-slate-700 bg-slate-950 text-slate-100 hover:bg-slate-800">
                  <Link to="/login?mode=create">Criar conta</Link>
                </Button>
              </CardContent>
            </Card>

            <Card className="bg-slate-900/80 border-slate-700 text-slate-100 flex flex-col justify-between">
              <CardContent className="p-6 space-y-4">
                <div>
                  <h3 className="font-bold text-base text-white">Plano Casa</h3>
                  <p className="text-2xl font-black mt-1">R$ 19,90 <span className="text-xs font-normal text-slate-400">/ mês</span></p>
                </div>
                <ul className="space-y-2 text-xs text-slate-300">
                  <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" /> Até 6 adultos + crianças e pets</li>
                  <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" /> Modo Tablet da Casa + PIN</li>
                  <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" /> Finanças, Rateio, Saúde e Cofre (512 MB)</li>
                </ul>
                <Button asChild className="w-full bg-slate-800 hover:bg-slate-700 text-white font-bold">
                  <Link to="/login?mode=create">Testar 14 dias grátis</Link>
                </Button>
              </CardContent>
            </Card>

            <Card className="bg-slate-900 border-teal-500/60 text-slate-100 flex flex-col justify-between ring-1 ring-teal-500/20">
              <CardContent className="p-6 space-y-4">
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-base text-white">Casa Pro</h3>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-500/20 text-teal-300">Recomendado</span>
                  </div>
                  <p className="text-2xl font-black mt-1">R$ 34,90 <span className="text-xs font-normal text-slate-400">/ mês</span></p>
                </div>
                <ul className="space-y-2 text-xs text-slate-300">
                  <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" /> Tudo do Plano Casa + Open Finance</li>
                  <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" /> 2 GB para laudos e documentos</li>
                  <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" /> Membros sem limite prático</li>
                </ul>
                <Button asChild className="w-full bg-teal-600 hover:bg-teal-500 text-white font-bold">
                  <Link to="/login?mode=create">Começar 14 dias grátis</Link>
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Segurança e Privacidade */}
      <section className="py-12 px-4 sm:px-6 border-t border-slate-800/70">
        <div className="max-w-4xl mx-auto rounded-2xl border border-teal-500/25 bg-teal-500/5 p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-2">
            <h3 className="text-lg font-black text-white flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-teal-400" /> Privacidade familiar em primeiro lugar
            </h3>
            <ul className="space-y-1.5 text-sm text-slate-300">
              <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" /> Documentos, exames e comprovantes acessíveis apenas pela sua casa.</li>
              <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" /> Senhas e tokens criptografados e protegidos por PIN no Tablet.</li>
              <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" /> Exportação completa em JSON (backup) para você nunca ficar refém.</li>
            </ul>
          </div>
          <Button asChild size="lg" className="w-full sm:w-auto bg-teal-600 hover:bg-teal-500 text-white font-bold shrink-0">
            <Link to="/login?mode=create">Começar agora</Link>
          </Button>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t border-slate-800/80 py-6 px-4 sm:px-6 text-xs text-slate-400">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
          <span>© {new Date().getFullYear()} CasaPlan — Gestor Familiar. Todos os direitos reservados.</span>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
            <Link to="/termos" className="hover:text-white underline-offset-4 hover:underline">Termos de Uso</Link>
            <Link to="/privacidade" className="hover:text-white underline-offset-4 hover:underline">Política de Privacidade (LGPD)</Link>
            <Link to="/login" className="hover:text-white underline-offset-4 hover:underline">Entrar</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
