import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Home, Lock, Mail, User, Users, Wallet, Loader2 } from 'lucide-react';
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
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-teal-50 via-background to-slate-100 dark:from-slate-950 dark:via-background dark:to-teal-950/30 p-4">
      <Card className="w-full max-w-md shadow-xl border-border/70">
        <CardHeader className="text-center space-y-2 pb-4">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-teal-600 text-white flex items-center justify-center shadow-md">
            <Home className="w-7 h-7" />
          </div>
          <CardTitle className="text-2xl font-bold tracking-tight">
            {hasUsers ? familyNameDisplay : 'Configurar CasaPlan'}
          </CardTitle>
          <CardDescription>
            {hasUsers
              ? 'Acesse o painel financeiro, tarefas, projetos e agenda da família.'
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
