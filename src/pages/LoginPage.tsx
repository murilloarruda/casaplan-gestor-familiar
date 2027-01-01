import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Lock,
  Mail,
  User,
  Home,
  Loader2,
  Sparkles,
  Tablet,
  KeyRound,
  LogIn,
  UserPlus,
  Eye,
  EyeOff,
} from 'lucide-react';
import { CasaPlanIcon } from '@/components/CasaPlanLogo';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

type AuthMode = 'login' | 'create' | 'tablet' | 'forgot' | 'reset' | 'invite';

export default function LoginPage() {
  const { user, login, pairTablet, setupFamily, acceptInvite } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [checkingStatus, setCheckingStatus] = useState(true);
  const [hasUsers, setHasUsers] = useState(true);
  const [familyNameDisplay, setFamilyNameDisplay] = useState('CasaPlan');
  const [submitting, setSubmitting] = useState(false);

  const pairParam = (searchParams.get('pair') || '').replace(/\D/g, '').slice(0, 6);
  const resetParam = (searchParams.get('reset') || '').trim();
  const inviteParam = (searchParams.get('invite') || '').trim();
  const modeParam = searchParams.get('mode');
  const [mode, setMode] = useState<AuthMode>(() =>
    inviteParam
      ? 'invite'
      : resetParam
      ? 'reset'
      : pairParam || modeParam === 'tablet'
      ? 'tablet'
      : modeParam === 'create'
      ? 'create'
      : 'login'
  );

  // Campos Login / Criar Família / Recuperação / Convite
  const [familyName, setFamilyName] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [forgotSentMsg, setForgotSentMsg] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [inviteInfo, setInviteInfo] = useState<{
    name: string;
    email?: string | null;
    role: string;
    relationship?: string | null;
    familyName: string;
  } | null>(null);
  const [inviteError, setInviteError] = useState('');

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
        if (!res.hasUsers && !pairParam && !resetParam && !inviteParam && !modeParam) {
          setMode('create');
        }
      })
      .catch(() => {
        toast.error('Não foi possível conectar à API CasaPlan (porta 8086). Verifique se o servidor está rodando.');
      })
      .finally(() => setCheckingStatus(false));
  }, [user, navigate, pairParam, resetParam, inviteParam, modeParam]);

  useEffect(() => {
    if (!inviteParam) return;
    setInviteError('');
    api
      .get<{ invite: { name: string; email?: string | null; role: string; relationship?: string | null; familyName: string } }>(
        `/api/auth/invite/${encodeURIComponent(inviteParam)}`
      )
      .then((res) => {
        setInviteInfo(res.invite);
        setName(res.invite.name || '');
        if (res.invite.email) setEmail(res.invite.email);
      })
      .catch((err: any) => {
        setInviteError(err.message || 'Convite inválido ou expirado.');
      });
  }, [inviteParam]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (mode === 'forgot') {
        const res = await api.post<{ ok: boolean; message: string }>('/api/auth/forgot-password', { email });
        setForgotSentMsg(res.message || 'Se o e-mail estiver cadastrado, enviaremos as instruções.');
        toast.success('Solicitação processada!');
        return;
      }

      if (mode === 'reset') {
        if (password.length < 6) {
          toast.error('A nova senha deve ter pelo menos 6 caracteres.');
          return;
        }
        if (password !== confirmPassword) {
          toast.error('As senhas não coincidem.');
          return;
        }
        const res = await api.post<{ ok: boolean; message: string }>('/api/auth/reset-password', {
          token: resetParam,
          password,
        });
        toast.success(res.message || 'Senha redefinida com sucesso!');
        setPassword('');
        setConfirmPassword('');
        setSearchParams({}, { replace: true });
        setMode('login');
        return;
      }

      if (mode === 'invite') {
        if (!acceptTerms) {
          toast.error('Aceite os Termos de Uso e a Política de Privacidade para continuar.');
          return;
        }
        await acceptInvite({
          token: inviteParam,
          name,
          email,
          password,
          acceptTerms: true,
        });
        toast.success(`Bem-vindo(a) à família ${inviteInfo?.familyName || 'CasaPlan'}!`);
        navigate('/', { replace: true });
        return;
      }

      if (mode === 'create') {
        if (!acceptTerms) {
          toast.error('Aceite os Termos de Uso e a Política de Privacidade para criar sua casa.');
          return;
        }
        await setupFamily({
          name,
          email,
          password,
          familyName: familyName.trim() || 'Nossa Família',
          relationship: 'Administrador',
          acceptTerms: true,
        });
        toast.success('Família criada com sucesso!');
        navigate('/?welcome=1', { replace: true });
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
            <Sparkles className="w-3 h-3" />{' '}
            {mode === 'create' ? '14 dias grátis no Casa Pro' : 'Painel Digital Familiar'}
          </div>
          <CardTitle className="text-2xl font-black tracking-tight">
            {mode === 'create' ? 'Criar minha Casa' : hasUsers ? familyNameDisplay : 'CasaPlan'}
          </CardTitle>
          <CardDescription className="text-xs">
            {mode === 'create'
              ? 'Preencha apenas o essencial. Cidade, PIN do Tablet e membros você ajusta depois no guia inicial.'
              : mode === 'tablet'
              ? 'Conecte o Tablet da parede por código de 6 dígitos ou usuário dedicado.'
              : 'Acesse sua casa ou alterne para criar uma nova família.'}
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
              className={`min-h-[40px] py-2 px-1.5 sm:px-2 rounded-lg text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 whitespace-nowrap transition-all ${
                mode === 'login' ? 'bg-teal-600 text-white shadow-xs' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" /> Entrar
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'create'}
              onClick={() => setMode('create')}
              className={`min-h-[40px] py-2 px-1.5 sm:px-2 rounded-lg text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 whitespace-nowrap transition-all ${
                mode === 'create' ? 'bg-teal-600 text-white shadow-xs' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5 shrink-0" /> Criar <span className="hidden sm:inline">Família</span><span className="sm:hidden">Casa</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'tablet'}
              onClick={() => setMode('tablet')}
              className={`min-h-[40px] py-2 px-1.5 sm:px-2 rounded-lg text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 whitespace-nowrap transition-all ${
                mode === 'tablet' ? 'bg-teal-600 text-white shadow-xs' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Tablet className="w-3.5 h-3.5 shrink-0" /> Tablet
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
              {/* ==================== CRIAR FAMÍLIA (CADASTRO ENXUTO) ==================== */}
              {mode === 'create' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="familyName">Nome da Casa</Label>
                    <div className="relative">
                      <Home className="w-4 h-4 text-muted-foreground absolute left-3 top-3" />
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
                    <Label htmlFor="name">Seu Nome</Label>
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
                </div>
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

              {/* ==================== CONVITE DE FAMÍLIA ==================== */}
              {mode === 'invite' && (
                <div className="space-y-3">
                  {inviteError ? (
                    <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300">
                      {inviteError}
                    </div>
                  ) : inviteInfo ? (
                    <div className="rounded-xl border border-teal-500/30 bg-teal-500/10 p-3 text-xs text-teal-800 dark:text-teal-200 space-y-0.5">
                      <p className="font-bold">Convite para entrar em: {inviteInfo.familyName}</p>
                      <p className="opacity-85">Complete seu nome, e-mail e escolha sua senha pessoal.</p>
                    </div>
                  ) : (
                    <div className="text-xs text-muted-foreground">Validando convite...</div>
                  )}

                  <div className="space-y-1.5">
                    <Label htmlFor="inviteName">Seu Nome</Label>
                    <div className="relative">
                      <User className="w-4 h-4 text-muted-foreground absolute left-3 top-3" />
                      <Input
                        id="inviteName"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Seu nome"
                        className="pl-9"
                        required
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* ==================== E-MAIL & SENHA (LOGIN, CRIAR, CONVITE, ESQUECI OU TABLET VIA SENHA) ==================== */}
              {(mode === 'login' || mode === 'create' || mode === 'invite' || mode === 'forgot' || (mode === 'tablet' && tabletMethod === 'credentials')) && (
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
              )}

              {(mode === 'login' || mode === 'create' || mode === 'invite' || mode === 'reset' || (mode === 'tablet' && tabletMethod === 'credentials')) && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="password">{mode === 'reset' ? 'Nova senha' : 'Senha'}</Label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => {
                          setForgotSentMsg('');
                          setMode('forgot');
                        }}
                        className="touch-compact text-[11px] font-semibold text-teal-600 dark:text-teal-400 hover:underline"
                      >
                        Esqueci minha senha
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-muted-foreground absolute left-3 top-3" />
                    <Input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Mínimo 6 caracteres"
                      className="pl-9 pr-10"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="touch-compact absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-1.5"
                      tabIndex={-1}
                      aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              {mode === 'reset' && (
                <div className="space-y-1.5">
                  <Label htmlFor="confirmPassword">Confirmar nova senha</Label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-muted-foreground absolute left-3 top-3" />
                    <Input
                      id="confirmPassword"
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repita a nova senha"
                      className="pl-9"
                      required
                    />
                  </div>
                </div>
              )}

              {mode === 'forgot' && forgotSentMsg && (
                <div className="rounded-xl border border-teal-500/30 bg-teal-500/10 p-3 text-xs text-teal-800 dark:text-teal-200 leading-relaxed">
                  {forgotSentMsg}
                </div>
              )}

              {(mode === 'create' || mode === 'invite') && (
                <label className="flex items-start gap-2.5 text-xs text-muted-foreground leading-snug cursor-pointer select-none pt-1">
                  <input
                    type="checkbox"
                    checked={acceptTerms}
                    onChange={(e) => setAcceptTerms(e.target.checked)}
                    className="mt-0.5 rounded border-slate-400 text-teal-600 focus:ring-teal-500"
                  />
                  <span>
                    Li e aceito os{' '}
                    <Link to="/termos" target="_blank" className="text-teal-600 dark:text-teal-400 font-semibold hover:underline">
                      Termos de Uso
                    </Link>{' '}
                    e a{' '}
                    <Link to="/privacidade" target="_blank" className="text-teal-600 dark:text-teal-400 font-semibold hover:underline">
                      Política de Privacidade (LGPD)
                    </Link>.
                  </span>
                </label>
              )}

              <Button
                type="submit"
                disabled={submitting || (mode === 'invite' && Boolean(inviteError))}
                className="w-full h-11 bg-teal-600 hover:bg-teal-700 text-white font-bold gap-2"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {mode === 'create'
                  ? 'Criar Família e Começar'
                  : mode === 'invite'
                  ? 'Aceitar Convite e Entrar'
                  : mode === 'tablet'
                  ? 'Conectar Tablet da Casa'
                  : mode === 'forgot'
                  ? 'Enviar link de recuperação'
                  : mode === 'reset'
                  ? 'Salvar nova senha'
                  : 'Entrar no CasaPlan'}
              </Button>

              {(mode === 'forgot' || mode === 'reset' || mode === 'invite') && (
                <button
                  type="button"
                  onClick={() => {
                    if (mode === 'reset' || mode === 'invite') setSearchParams({}, { replace: true });
                    setMode('login');
                  }}
                  className="w-full text-center text-xs font-semibold text-muted-foreground hover:text-foreground py-1"
                >
                  ← Voltar para Entrar
                </button>
              )}

              <div className="pt-2 border-t text-center">
                <Link to="/apresentacao" className="text-[11px] text-muted-foreground hover:text-foreground">
                  ← Conhecer o CasaPlan
                </Link>
              </div>
            </form>
        </CardContent>
      </Card>
    </div>
  );
}
