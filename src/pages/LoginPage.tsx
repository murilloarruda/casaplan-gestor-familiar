import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, Mail, User, Users, Wallet, Loader2, Sparkles } from 'lucide-react';
import { CasaPlanIcon } from '@/components/CasaPlanLogo';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function LoginPage() {
  const { user, login, setupFamily } = useAuth();
  const navigate = useNavigate();

  const [checkingStatus, setCheckingStatus] = useState(true);
  const [hasUsers, setHasUsers] = useState(true);
  const [familyNameDisplay, setFamilyNameDisplay] = useState('CasaPlan');
  const [submitting, setSubmitting] = useState(false);

  // Campos
  const [familyName, setFamilyName] = useState('Nossa Família');
  const [name, setName] = useState('');
  const [relationship, setRelationship] = useState('Administrador');
  const [monthlyIncome, setMonthlyIncome] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  useEffect(() => {
    if (user) {
      navigate('/', { replace: true });
      return;
    }
    api.get<{ hasUsers: boolean; familyName: string }>('/api/auth/status')
      .then((res) => {
        setHasUsers(res.hasUsers);
        if (res.familyName) setFamilyNameDisplay(res.familyName);
      })
      .catch(() => {
        toast.error('Não foi possível conectar à API CasaPlan (porta 8086). Verifique se o servidor está rodando.');
      })
      .finally(() => setCheckingStatus(false));
  }, [user, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (!hasUsers) {
        await setupFamily({
          name,
          email,
          password,
          familyName,
          relationship,
          monthly_income: Number(monthlyIncome || 0),
        });
        toast.success('Família configurada com sucesso! Bem-vindo ao CasaPlan.');
      } else {
        await login(email, password);
        toast.success('Login realizado com sucesso!');
      }
      navigate('/', { replace: true });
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
        <CardHeader className="text-center space-y-2.5 pb-4">
          <div className="mx-auto flex items-center justify-center">
            <CasaPlanIcon className="w-16 h-16 rounded-2xl shadow-lg shadow-teal-900/30" />
          </div>
          <div className="inline-flex items-center gap-1.5 mx-auto px-2.5 py-0.5 rounded-full bg-teal-500/10 border border-teal-500/25 text-[11px] font-bold text-teal-700 dark:text-teal-300">
            <Sparkles className="w-3 h-3" /> Painel Digital Familiar
          </div>
          <CardTitle className="text-2xl font-black tracking-tight">
            {hasUsers ? familyNameDisplay : 'Configurar CasaPlan'}
          </CardTitle>
          <CardDescription>
            {hasUsers
              ? 'Finanças, rotina guiada, escola, mercado e agenda em um único painel.'
              : 'Primeiro acesso: crie a conta do Administrador da família para começar.'}
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {!hasUsers && (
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

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="name">Seu Nome</Label>
                    <div className="relative">
                      <User className="w-4 h-4 text-muted-foreground absolute left-3 top-3" />
                      <Input
                        id="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Seu nome"
                        className="pl-9"
                        required
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="relationship">Parentesco / Papel</Label>
                    <Input
                      id="relationship"
                      value={relationship}
                      onChange={(e) => setRelationship(e.target.value)}
                      placeholder="Ex: Pai, Mãe, Esposo"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="monthlyIncome">Salário / Renda Mensal Base (opcional, p/ rateio)</Label>
                  <div className="relative">
                    <Wallet className="w-4 h-4 text-muted-foreground absolute left-3 top-3" />
                    <Input
                      id="monthlyIncome"
                      type="number"
                      step="0.01"
                      min="0"
                      value={monthlyIncome}
                      onChange={(e) => setMonthlyIncome(e.target.value)}
                      placeholder="0,00"
                      className="pl-9"
                    />
                  </div>
                </div>
              </>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="email">E-mail</Label>
              <div className="relative">
                <Mail className="w-4 h-4 text-muted-foreground absolute left-3 top-3" />
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seu@email.com"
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
                  placeholder="••••••"
                  className="pl-9"
                  minLength={6}
                  required
                />
              </div>
            </div>

            <Button type="submit" className="w-full bg-teal-600 hover:bg-teal-700 text-white" disabled={submitting}>
              {submitting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              {hasUsers ? 'Entrar no CasaPlan' : 'Criar Família e Entrar'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
