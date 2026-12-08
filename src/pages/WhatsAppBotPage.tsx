import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Bot,
  QrCode,
  Send,
  Plus,
  Trash2,
  Sparkles,
  ShieldCheck,
  Wifi,
  WifiOff,
  LogOut,
  MessageSquare,
} from 'lucide-react';
import { api, Member } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { PageHeader } from '@/components/PageHeader';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const QUICK_EXAMPLES = [
  'Resumo',
  'Saldo',
  'Gastei 85 no mercado',
  'Comprar leite, café e pão',
  'Tarefa lavar o carro',
  'Recado chego às 20h',
  'Escola',
  'Cardápio',
];

export default function WhatsAppBotPage({ embedded = false }: { embedded?: boolean } = {}) {
  const { isAdmin } = useAuth();
  const queryClient = useQueryClient();

  const [chatInput, setChatInput] = useState('');
  const [chatHistory, setChatHistory] = useState<Array<{ from: 'user' | 'bot'; text: string }>>([
    {
      from: 'bot',
      text: '🏠 Olá! Sou o Bot do CasaPlan. Teste qualquer comando aqui abaixo — eu realmente leio e gravo no banco da sua família!',
    },
  ]);

  const [contactForm, setContactForm] = useState({ label: '', phone: '', member_id: 'none' });
  const [geminiKey, setGeminiKey] = useState('');

  const { data: statusData } = useQuery({
    queryKey: ['wa-status'],
    queryFn: () => api.get<any>('/api/whatsapp/status'),
    refetchInterval: (query) => {
      const st = query.state.data?.status;
      return st === 'connecting' || st === 'qr' ? 2500 : 15000;
    },
  });

  const { data: contactsData } = useQuery({
    queryKey: ['wa-contacts'],
    queryFn: () => api.get<{ contacts: any[] }>('/api/whatsapp/contacts'),
  });

  const { data: membersData } = useQuery({
    queryKey: ['members'],
    queryFn: () => api.get<{ members: Member[] }>('/api/members'),
  });

  const { data: logsData } = useQuery({
    queryKey: ['wa-logs'],
    queryFn: () => api.get<{ logs: any[] }>('/api/whatsapp/logs'),
  });

  const connectMutation = useMutation({
    mutationFn: () => api.post('/api/whatsapp/connect'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wa-status'] });
      toast.info('Iniciando conexão WhatsApp... Aguarde o QR Code aparecer.');
    },
    onError: (err: any) => toast.error(err.message),
  });

  const disconnectMutation = useMutation({
    mutationFn: (clearSession: boolean) => api.post('/api/whatsapp/disconnect', { clearSession }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wa-status'] });
      toast.success('Bot desconectado.');
    },
  });

  const saveConfigMutation = useMutation({
    mutationFn: (payload: any) => api.put('/api/whatsapp/config', payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wa-status'] });
      setGeminiKey('');
      toast.success('Configuração do Bot salva!');
    },
  });

  const addContactMutation = useMutation({
    mutationFn: () =>
      api.post('/api/whatsapp/contacts', {
        label: contactForm.label,
        phone: contactForm.phone,
        member_id: contactForm.member_id === 'none' ? null : contactForm.member_id,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wa-contacts'] });
      setContactForm({ label: '', phone: '', member_id: 'none' });
      toast.success('Número autorizado adicionado!');
    },
    onError: (err: any) => toast.error(err.message),
  });

  const deleteContactMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/whatsapp/contacts/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['wa-contacts'] }),
  });

  const simulateMutation = useMutation({
    mutationFn: (text: string) => api.post<{ reply: string; action: string }>('/api/whatsapp/simulate', { text }),
    onSuccess: (res, text) => {
      setChatHistory((prev) => [...prev, { from: 'user', text }, { from: 'bot', text: res.reply }]);
      setChatInput('');
      queryClient.invalidateQueries();
    },
    onError: (err: any) => toast.error(err.message),
  });

  const sendSim = (msg: string) => {
    if (!msg.trim() || simulateMutation.isPending) return;
    simulateMutation.mutate(msg.trim());
  };

  const status = statusData?.status || 'disconnected';
  const contacts = contactsData?.contacts || [];
  const members = membersData?.members || [];
  const logs = logsData?.logs || [];

  return (
    <div className={embedded ? '' : 'min-h-screen'}>
      {!embedded && (
        <PageHeader
          title="Bot de WhatsApp da Casa"
          subtitle="Um contato inteligente da família para consultar informações e lançar contas, compras, tarefas e recados pelo WhatsApp"
        />
      )}

      <div className={embedded ? 'space-y-6' : 'max-w-7xl mx-auto p-4 sm:p-6 space-y-6'}>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* COLUNA 1: CONEXÃO QR CODE + CONFIGURAÇÃO IA */}
          <div className="space-y-6">
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <QrCode className="w-5 h-5 text-emerald-600" />
                    Conexão WhatsApp (QR Code)
                  </CardTitle>
                  <Badge
                    className={
                      status === 'connected'
                        ? 'bg-emerald-600 text-white'
                        : status === 'qr' || status === 'connecting'
                          ? 'bg-amber-500 text-white'
                          : ''
                    }
                    variant={status === 'disconnected' || status === 'error' ? 'secondary' : 'default'}
                  >
                    {status === 'connected' ? (
                      <span className="flex items-center gap-1"><Wifi className="w-3 h-3" /> Conectado</span>
                    ) : status === 'qr' ? (
                      'Leia o QR Code'
                    ) : status === 'connecting' ? (
                      'Conectando...'
                    ) : (
                      <span className="flex items-center gap-1"><WifiOff className="w-3 h-3" /> Desconectado</span>
                    )}
                  </Badge>
                </div>
                <CardDescription>
                  Conecte um chip secundário da casa ou seu próprio WhatsApp (Aparelhos Conectados → Conectar aparelho).
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                {status === 'qr' && statusData?.qrDataUrl && (
                  <div className="flex flex-col items-center p-4 rounded-2xl bg-white border shadow-sm">
                    <img src={statusData.qrDataUrl} alt="QR Code WhatsApp" className="w-56 h-56" />
                    <p className="text-xs text-slate-600 mt-2 text-center">
                      Abra o WhatsApp no celular → <strong>Aparelhos Conectados</strong> → aponte a câmera aqui.
                    </p>
                  </div>
                )}

                {status === 'connected' && (
                  <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-sm text-emerald-800 dark:text-emerald-300">
                    ✅ Bot ativo e escutando mensagens no número <strong>+{statusData?.connectedPhone}</strong>!
                  </div>
                )}

                {statusData?.lastError && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300">
                    ⚠️ {statusData.lastError}
                  </div>
                )}

                {isAdmin && (
                  <div className="flex flex-wrap items-center gap-2">
                    {status !== 'connected' ? (
                      <Button onClick={() => connectMutation.mutate()} className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5" disabled={connectMutation.isPending}>
                        <QrCode className="w-4 h-4" /> Gerar QR Code / Conectar
                      </Button>
                    ) : (
                      <Button variant="destructive" size="sm" onClick={() => disconnectMutation.mutate(true)} className="gap-1.5">
                        <LogOut className="w-4 h-4" /> Desconectar e Limpar Sessão
                      </Button>
                    )}
                  </div>
                )}

                {isAdmin && (
                  <label className="flex items-center gap-2 text-xs pt-2 border-t cursor-pointer">
                    <Checkbox
                      checked={statusData?.allowSelfChat ?? true}
                      onCheckedChange={(v) => saveConfigMutation.mutate({ whatsapp_allow_self_chat: Boolean(v) })}
                    />
                    <span>Permitir mandar comandos no chat "Você (Mensagem para mim mesmo)"</span>
                  </label>
                )}
              </CardContent>
            </Card>

            {/* Números Autorizados da Família */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-teal-600" />
                  Números Autorizados da Família
                </CardTitle>
                <CardDescription>
                  Somente os números abaixo podem consultar ou gravar dados pelo WhatsApp (com DDD + 55, ex: 5511999998888).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {isAdmin && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      addContactMutation.mutate();
                    }}
                    className="grid grid-cols-1 sm:grid-cols-3 gap-2"
                  >
                    <Input value={contactForm.label} onChange={(e) => setContactForm({ ...contactForm, label: e.target.value })} placeholder="Nome (ex: Pai)" required />
                    <Input value={contactForm.phone} onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })} placeholder="5511999998888" required />
                    <Select value={contactForm.member_id} onValueChange={(v) => setContactForm({ ...contactForm, member_id: v })}>
                      <SelectTrigger><SelectValue placeholder="Vincular membro" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Sem vínculo</SelectItem>
                        {members.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <Button type="submit" size="sm" className="sm:col-span-3 bg-teal-600 hover:bg-teal-700 text-white gap-1">
                      <Plus className="w-4 h-4" /> Autorizar Número
                    </Button>
                  </form>
                )}

                <div className="divide-y divide-border">
                  {contacts.length === 0 ? (
                    <p className="text-xs text-muted-foreground py-3 text-center">Nenhum número cadastrado ainda.</p>
                  ) : (
                    contacts.map((c) => (
                      <div key={c.id} className="py-2 flex items-center justify-between text-xs">
                        <div>
                          <p className="font-semibold">{c.label} <span className="font-mono text-muted-foreground">+{c.phone}</span></p>
                          {c.member_name && <p className="text-[11px] text-muted-foreground">Membro: {c.member_name}</p>}
                        </div>
                        {isAdmin && (
                          <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => deleteContactMutation.mutate(c.id)}>
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Gemini AI Opcional */}
            {isAdmin && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-violet-600" />
                    Inteligência Artificial (Gemini AI — Opcional)
                  </CardTitle>
                  <CardDescription>
                    O Bot já funciona 100% grátis localmente. Cole uma chave gratuita do Google AI Studio para conversas naturais avançadas.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Input
                      type="password"
                      value={geminiKey}
                      onChange={(e) => setGeminiKey(e.target.value)}
                      placeholder={statusData?.geminiConfigured ? 'Chave configurada (digite para trocar)' : 'Cole sua GEMINI_API_KEY...'}
                    />
                    <Button
                      variant="outline"
                      onClick={() => saveConfigMutation.mutate({ gemini_api_key: geminiKey })}
                      disabled={!geminiKey.trim()}
                    >
                      Salvar
                    </Button>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Webhook REST pronto para Evolution API / n8n: <code>POST http://localhost:8086/api/whatsapp/webhook</code>
                  </p>
                </CardContent>
              </Card>
            )}
          </div>

          {/* COLUNA 2: SIMULADOR DE CHAT AO VIVO */}
          <Card className="flex flex-col h-[640px]">
            <CardHeader className="pb-3 border-b bg-emerald-600/10">
              <CardTitle className="text-base flex items-center gap-2">
                <Bot className="w-5 h-5 text-emerald-600" />
                Testar Conversa com o Bot (Ao Vivo)
              </CardTitle>
              <CardDescription>
                Tudo que você testar aqui executa de verdade no banco de dados do CasaPlan!
              </CardDescription>
            </CardHeader>

            <CardContent className="flex-1 overflow-y-auto p-4 space-y-3 bg-muted/20">
              {chatHistory.map((m, idx) => (
                <div key={idx} className={`flex ${m.from === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm whitespace-pre-wrap shadow-xs ${
                      m.from === 'user'
                        ? 'bg-emerald-600 text-white rounded-br-sm'
                        : 'bg-card border rounded-bl-sm'
                    }`}
                  >
                    {m.text}
                  </div>
                </div>
              ))}
            </CardContent>

            <div className="p-3 border-t space-y-2.5 bg-card">
              <div className="flex flex-wrap gap-1.5">
                {QUICK_EXAMPLES.map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => sendSim(ex)}
                    className="text-[11px] px-2.5 py-1 rounded-full border bg-muted/40 hover:bg-muted transition-colors"
                  >
                    {ex}
                  </button>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendSim(chatInput);
                }}
                className="flex gap-2"
              >
                <Input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder='Ex: "Gastei 65 no açougue" ou "O que falta comprar?"'
                />
                <Button type="submit" className="bg-emerald-600 hover:bg-emerald-700 text-white" disabled={simulateMutation.isPending}>
                  <Send className="w-4 h-4" />
                </Button>
              </form>
            </div>
          </Card>
        </div>

        {/* Histórico de Mensagens */}
        {logs.length > 0 && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-teal-600" />
                Últimas Interações com o Bot ({logs.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-border max-h-64 overflow-y-auto">
              {logs.map((l) => (
                <div key={l.id} className="py-2.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold">{l.sender_name || l.phone}:</span> "{l.incoming_text}"
                  </div>
                  <Badge variant="outline" className="text-[10px] w-fit">{l.action_taken || 'info'}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
