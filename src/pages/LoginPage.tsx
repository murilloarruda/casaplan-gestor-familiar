import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Lock,
  Mail,
  User,
  Users,
  Wallet,
  Loader2,
  Sparkles,
  Tablet,
  KeyRound,
  ShieldCheck,
  LogIn,
  UserPlus,
} from 'lucide-react';
import { CasaPlanIcon } from '@/components/CasaPlanLogo';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

type AuthMode = 'login' | 'create' | 'tablet';

export default function LoginPage() {
  const { user, login, pairTablet, setupFamily } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [checkingStatus, setCheckingStatus] = useState(true);
  const [hasUsers, setHasUsers] = useState(true);
  const [familyNameDisplay, setFamilyNameDisplay] = useState('CasaPlan');
  const [submitting, setSubmitting] = useState(false);

  const pairParam = (searchParams.get('pair') || '').replace(/\D/g, '').slice(0, 6);
  const [mode, setMode] = useState<AuthMode>(() => (pairParam ? 'tablet' : 'login'));

  // Campos Login / Criar Família
  const [familyName, setFamilyName] = useState('Nossa Família');
  const [name, setName] = useState('');
  const [relationship, setRelationship] = useState('Administrador');
  const [monthlyIncome, setMonthlyIncome] = useState('');
  const [parentalPin, setParentalPin] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Campos Conectar Tablet
  const [tabletMethod, setTabletMethod] = useState<'code' | 'credentials'>('code');
  const [pairCode, setPairCode] = useState(pairParam);

  useEffect(() => {
    if (user) {
      navigate('/', { replace: true });
      return;
    }
    api
      .get<{ hasUsers: boolean; familyName: string }>('/api/auth/status')
      .then((res) => {
        setHasUsers(res.hasUsers);
        if (res.familyName) setFamilyNameDisplay(res.familyName);
        if (!res.hasUsers && !pairParam) {
          setMode('create');
        }
      })
      .catch(() => {
        toast.error('Não foi possível conectar à API CasaPlan (porta 8086). Verifique se o servidor está rodando.');
      })
      .finally(() => setCheckingStatus(false));
  }, [user, navigate, pairParam]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (mode === 'create') {
        await setupFamily({
          name,
          email,
          password,
          familyName,
          relationship,
          monthly_income: Number(monthlyIncome || 0),
          parental_pin: parentalPin.replace(/\D/g, '').slice(0, 4) || undefined,
        });
        toast.success('Família criada com sucesso! Cadastre os outros membros em Configurações → Membros.');
        navigate('/', { replace: true });
        return;
      }

      if (mode === 'tablet' && tabletMethod === 'code') {
        await pairTablet(pairCode);
        toast.success('Tablet da Casa conectado! Modo Tablet e Modo Visitas ativados.');
        navigate('/?tablet=1', { replace: true });
        return;
      }

      // Login tradicional (Adulto ou Usuário Tablet via e-mail + senha)
      await login(email, password);
      toast.success('Login realizado com sucesso!');
      navigate(mode === 'tablet' ? '/?tablet=1' : '/', { replace: true });
    } catch (err: any) {
      toast.error(err.message || 'Erro ao autenticar.');
    } finally {
      setSubmitting(false);
    }
  };

  if (checkingStatus) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="w-6 h-6 animate-spin text-teal-600" />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 relative overflow-hidden p-4">
      {/* Aurora digital de fundo */}
      <div className="pointer-events-none absolute -top-32 -left-32 w-96 h-96 rounded-full bg-teal-500/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -right-32 w-96 h-96 rounded-full bg-sky-500/20 blur-3xl" />

      <Card className="w-full max-w-md shadow-2xl border-slate-200/90 dark:border-slate-800 relative z-10">
        <CardHeader className="text-center space-y-2.5 pb-3">
          <div className="mx-auto flex items-center justify-center">
            <CasaPlanIcon className="w-16 h-16 rounded-2xl shadow-lg shadow-teal-900/30" />
          </div>
          <div className="inline-flex items-center gap-1.5 mx-auto px-2.5 py-0.5 rounded-full bg-teal-500/10 border border-teal-500/25 text-[11px] font-bold text-teal-700 dark:text-teal-300">
            <Sparkles className="w-3 h-3" /> Painel Digital Familiar
          </div>
          <CardTitle className="text-2xl font-black tracking-tight">
            {hasUsers ? familyNameDisplay : 'CasaPlan'}
          </CardTitle>
          <CardDescription className="text-xs">
            Escolha como deseja acessar: entrar com sua conta, criar uma nova família ou conectar o Tablet da Casa.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Seletor de 3 caminhos claros */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-muted/70 border" role="tablist" aria-label="Modo de acesso">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => setMode('login')}
              className={`min-h-[40px] py-2.5 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition-all ${
                mode === 'login' ? 'bg-teal-600 text-white shadow-xs' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" /> Entrar
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'create'}
              onClick={() => setMode('create')}
              className={`min-h-[40px] py-2.5 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition-all ${
                mode === 'create' ? 'bg-teal-600 text-white shadow-xs' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" /> Criar Família
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'tablet'}
              onClick={() => setMode('tablet')}
              className={`min-h-[40px] py-2.5 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition-all ${
                mode === 'tablet' ? 'bg-teal-600 text-white shadow-xs' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Tablet className="w-3.5 h-3.5" /> Tablet
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
              {/* ==================== CRIAR FAMÍLIA (1º ACESSO) ==================== */}
              {mode === 'create' && (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="familyName">Nome da Família</Label>
                    <div className="relative">
                      <Users className="w-4 h-4 text-muted-foreground absolute left-3 top-3" />
                      <Input
                        id="familyName"
                        value={familyName}
                        onChange={(e) => setFamilyName(e.target.value)}
                        placeholder="Ex: Família Silva"
                        className="pl-9"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="name">Seu Nome (Administrador)</Label>
                    <div className="relative">
                      <User className="w-4 h-4 text-muted-foreground absolute left-3 top-3" />
                      <Input
                        id="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Ex: Murillo"
                        className="pl-9"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="relationship">Papel</Label>
                      <Input
                        id="relationship"
                        value={relationship}
                        onChange={(e) => setRelationship(e.target.value)}
                        placeholder="Pai, Mãe..."
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="income">Renda Mensal (R$)</Label>
                      <div className="relative">
                        <Wallet className="w-4 h-4 text-muted-foreground absolute left-3 top-3" />
                        <Input
                          id="income"
                          type="number"
                          step="0.01"
                          value={monthlyIncome}
                          onChange={(e) => setMonthlyIncome(e.target.value)}
                          placeholder="0,00"
                          className="pl-9"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="parentalPin">PIN de Proteção para o Tablet (4 dígitos — opcional)</Label>
                    <div className="relative">
                      <ShieldCheck className="w-4 h-4 text-muted-foreground absolute left-3 top-3" />
                      <Input
                        id="parentalPin"
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={parentalPin}
                        onChange={(e) => setParentalPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        placeholder="Ex: 1234 (protege Bancos e Cofre no Tablet)"
                        className="pl-9"
                      />
                    </div>
                  </div>
                </>
              )}

              {/* ==================== CONECTAR TABLET DA CASA ==================== */}
              {mode === 'tablet' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-muted/50 border text-xs">
                    <button
                      type="button"
                      onClick={() => setTabletMethod('code')}
                      className={`touch-compact py-1.5 px-2 rounded-lg font-bold transition-all ${
                        tabletMethod === 'code'
                          ? 'bg-background text-teal-700 dark:text-teal-300 shadow-2xs border'
                          : 'text-muted-foreground'
                      }`}
                    >
                      Código de 6 dígitos
                    </button>
                    <button
                      type="button"
                      onClick={() => setTabletMethod('credentials')}
                      className={`touch-compact py-1.5 px-2 rounded-lg font-bold transition-all ${
                        tabletMethod === 'credentials'
                          ? 'bg-background text-teal-700 dark:text-teal-300 shadow-2xs border'
                          : 'text-muted-foreground'
                      }`}
                    >
                      Usuário &amp; Senha
                    </button>
                  </div>

                  {tabletMethod === 'code' && (
                    <div className="space-y-2">
                      <Label htmlFor="pairCode">Código gerado no celular/PC do Administrador</Label>
                      <div className="relative">
                        <KeyRound className="w-4 h-4 text-muted-foreground absolute left-3 top-3.5" />
                        <Input
                          id="pairCode"
                          inputMode="numeric"
                          value={pairCode}
                          onChange={(e) => setPairCode(e.target.value.replace(/[^\d-]/g, '').slice(0, 7))}
                          placeholder="000-000"
                          className="pl-9 h-12 text-center text-xl font-mono font-black tracking-[0.25em]"
                          required
                        />
                      </div>
                      <p className="text-[11px] text-muted-foreground leading-snug">
                        No celular ou computador, acesse <strong>Configurações → Membros → Conectar Tablet da Casa</strong> para gerar o código.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* ==================== E-MAIL & SENHA (LOGIN, CRIAR OU TABLET VIA SENHA) ==================== */}
              {(mode === 'login' || mode === 'create' || (mode === 'tablet' && tabletMethod === 'credentials')) && (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="email">
                      {mode === 'tablet' ? 'E-mail do Usuário Tablet' : 'E-mail'}
                    </Label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-muted-foreground absolute left-3 top-3" />
                      <Input
                        id="email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder={mode === 'tablet' ? 'tablet@casa.local' : 'voce@email.com'}
                        className="pl-9"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="password">Senha</Label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-muted-foreground absolute left-3 top-3" />
                      <Input
                        id="password"
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Mínimo 6 caracteres"
                        className="pl-9"
                        required
                      />
                    </div>
                  </div>
                </>
              )}

              <Button
                type="submit"
                disabled={submitting}
                className="w-full h-11 bg-teal-600 hover:bg-teal-700 text-white font-bold gap-2"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {mode === 'create'
                  ? 'Criar Família e Começar'
                  : mode === 'tablet'
                  ? 'Conectar Tablet da Casa'
                  : 'Entrar no CasaPlan'}
              </Button>
            </form>
        </CardContent>
      </Card>
    </div>
  );
}
