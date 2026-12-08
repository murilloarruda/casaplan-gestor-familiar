import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ShoppingCart,
  UtensilsCrossed,
  StickyNote,
  Phone,
  Plus,
  Trash2,
  CheckCircle2,
  Circle,
  Receipt,
  Send,
  PhoneCall,
  BookOpen,
  Sparkles,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { PageHeader } from '@/components/PageHeader';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const DAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const SHOP_CATEGORIES = ['Mercado', 'Hortifruti', 'Açougue', 'Padaria', 'Limpeza', 'Farmácia', 'Pet', 'Outros'];
const NOTE_COLORS = ['#fef08a', '#bfdbfe', '#bbf7d0', '#fbcfe8', '#fed7aa'];
const CONTACT_CATEGORIES = ['Emergência', 'Casa', 'Saúde', 'Escola', 'Condomínio', 'Pet', 'Outros'];

export default function HomeRoutinePage({
  embeddedSection,
}: {
  embeddedSection?: 'notes' | 'contacts';
} = {}) {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlTab = searchParams.get('tab');
  const activeKitchenTab =
    urlTab && ['shopping', 'meals', 'recipes'].includes(urlTab) ? urlTab : 'shopping';

  // Compras
  const [itemName, setItemName] = useState('');
  const [itemQty, setItemQty] = useState('1 un');
  const [itemCat, setItemCat] = useState('Mercado');
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutAmount, setCheckoutAmount] = useState('');
  const [checkoutTitle, setCheckoutTitle] = useState('Compras de Supermercado');
  const [checkoutSplit, setCheckoutSplit] = useState('proportional');

  // Cardápio
  const [mealModal, setMealModal] = useState<{ day: number; type: 'lunch' | 'dinner'; title: string; ingredients: string } | null>(null);

  // Recados
  const [noteContent, setNoteContent] = useState('');
  const [noteColor, setNoteColor] = useState('#fef08a');

  // Contatos
  const [contactForm, setContactForm] = useState({ name: '', category: 'Casa', phone: '', notes: '' });

  // Livro de Receitas
  const [recipeForm, setRecipeForm] = useState({ title: '', category: 'Prato Principal', prep_time: '30 min', ingredients: '', instructions: '' });

  // Itens Fixos da Casa (Reposição em 1 toque)
  const [stapleName, setStapleName] = useState('');
  const [stapleQty, setStapleQty] = useState('1 un');
  const [stapleCat, setStapleCat] = useState('Mercado');
  const [showAddStaple, setShowAddStaple] = useState(false);

  const { data: shopData } = useQuery({
    queryKey: ['shopping'],
    queryFn: () => api.get<{ items: any[] }>('/api/shopping'),
  });
  const { data: mealsData } = useQuery({
    queryKey: ['meals'],
    queryFn: () => api.get<{ meals: any[] }>('/api/meals'),
  });
  const { data: notesData } = useQuery({
    queryKey: ['notes'],
    queryFn: () => api.get<{ notes: any[] }>('/api/notes'),
  });
  const { data: contactsData } = useQuery({
    queryKey: ['contacts'],
    queryFn: () => api.get<{ contacts: any[] }>('/api/contacts'),
  });
  const { data: recipesData } = useQuery({
    queryKey: ['recipes'],
    queryFn: () => api.get<{ recipes: any[] }>('/api/recipes'),
  });
  const { data: staplesData } = useQuery({
    queryKey: ['pantry-staples'],
    queryFn: () => api.get<{ items: any[] }>('/api/pantry/staples'),
  });

  const shopItems = shopData?.items || [];
  const checkedCount = shopItems.filter((i) => i.is_checked).length;
  const meals = mealsData?.meals || [];
  const notes = notesData?.notes || [];
  const contacts = contactsData?.contacts || [];
  const recipes = recipesData?.recipes || [];
  const staples = staplesData?.items || [];

  const sendStapleMutation = useMutation({
    mutationFn: (id: string) => api.post(`/api/pantry/staples/${id}/to-shopping`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['shopping'] });
      toast.success('Adicionado à Lista de Compras!');
    },
  });

  const addStapleMutation = useMutation({
    mutationFn: () => api.post('/api/pantry/staples', { name: stapleName, quantity: stapleQty, category: stapleCat }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pantry-staples'] });
      setStapleName('');
      setStapleQty('1 un');
      setShowAddStaple(false);
      toast.success('Item fixo salvo!');
    },
  });

  const deleteStapleMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/pantry/staples/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['pantry-staples'] }),
  });

  const addRecipeMutation = useMutation({
    mutationFn: () => api.post('/api/recipes', recipeForm),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recipes'] });
      setRecipeForm({ title: '', category: 'Prato Principal', prep_time: '30 min', ingredients: '', instructions: '' });
      toast.success('Receita salva no livro da família!');
    },
  });

  const deleteRecipeMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/recipes/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['recipes'] }),
  });

  const addShopMutation = useMutation({
    mutationFn: () => api.post('/api/shopping', { name: itemName, quantity: itemQty, category: itemCat }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['shopping'] });
      setItemName('');
      setItemQty('1 un');
      toast.success('Item adicionado à lista!');
    },
  });

  const toggleShopMutation = useMutation({
    mutationFn: (it: any) => api.patch(`/api/shopping/${it.id}`, { is_checked: !it.is_checked }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['shopping'] }),
  });

  const deleteShopMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/shopping/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['shopping'] }),
  });

  const checkoutMutation = useMutation({
    mutationFn: () =>
      api.post('/api/shopping/checkout', {
        total_amount: Number(checkoutAmount),
        title: checkoutTitle,
        split_type: checkoutSplit,
        clear_checked: true,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['shopping'] });
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['finance-summary'] });
      toast.success('Compra lançada no Financeiro e carrinho limpo!');
      setCheckoutOpen(false);
      setCheckoutAmount('');
    },
    onError: (err: any) => toast.error(err.message),
  });

  const saveMealMutation = useMutation({
    mutationFn: () =>
      api.put('/api/meals', {
        day_of_week: mealModal?.day,
        meal_type: mealModal?.type,
        title: mealModal?.title,
        ingredients: mealModal?.ingredients,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['meals'] });
      queryClient.invalidateQueries({ queryKey: ['wallboard'] });
      toast.success('Cardápio atualizado!');
      setMealModal(null);
    },
  });

  const sendIngredientsMutation = useMutation({
    mutationFn: (ingredients: string) => api.post<{ added: number }>('/api/meals/to-shopping', { ingredients }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['shopping'] });
      toast.success(`${res.added} ingrediente(s) enviados para a Lista de Compras!`);
    },
  });

  const addNoteMutation = useMutation({
    mutationFn: () => api.post('/api/notes', { content: noteContent, color: noteColor }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notes'] });
      queryClient.invalidateQueries({ queryKey: ['wallboard'] });
      setNoteContent('');
      toast.success('Recado fixado no mural!');
    },
  });

  const deleteNoteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/notes/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notes'] });
      queryClient.invalidateQueries({ queryKey: ['wallboard'] });
    },
  });

  const addContactMutation = useMutation({
    mutationFn: () => api.post('/api/contacts', contactForm),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contacts'] });
      setContactForm({ name: '', category: 'Casa', phone: '', notes: '' });
      toast.success('Contato salvo!');
    },
  });

  const deleteContactMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/contacts/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['contacts'] }),
  });

  const getMeal = (day: number, type: 'lunch' | 'dinner') =>
    meals.find((m) => m.day_of_week === day && m.meal_type === type);

  return (
    <div className={embeddedSection ? '' : 'min-h-screen'}>
      {!embeddedSection && (
        <PageHeader
          title="Mercado & Cozinha"
          subtitle="Lista de compras integrada ao financeiro, cardápio semanal e livro de receitas da família"
        />
      )}

      <div className={embeddedSection ? '' : 'max-w-7xl mx-auto p-4 sm:p-6'}>
        <Tabs
          value={embeddedSection || activeKitchenTab}
          onValueChange={(v) => {
            if (!embeddedSection) setSearchParams({ tab: v }, { replace: true });
          }}
          className="space-y-5"
        >
          {!embeddedSection && (
            <TabsList className="flex overflow-x-auto no-scrollbar sm:grid sm:grid-cols-3 w-full max-w-xl h-auto gap-1 p-1">
              <TabsTrigger value="shopping" className="gap-1.5 py-2">
                <ShoppingCart className="w-4 h-4" /> Compras ({shopItems.length - checkedCount})
              </TabsTrigger>
              <TabsTrigger value="meals" className="gap-1.5 py-2">
                <UtensilsCrossed className="w-4 h-4" /> Cardápio
              </TabsTrigger>
              <TabsTrigger value="recipes" className="gap-1.5 py-2">
                <BookOpen className="w-4 h-4" /> Receitas ({recipes.length})
              </TabsTrigger>
            </TabsList>
          )}

          {/* ABA 1: LISTA DE COMPRAS */}
          <TabsContent value="shopping" className="space-y-4">
            <Card>
              <CardContent className="p-4">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (itemName.trim()) addShopMutation.mutate();
                  }}
                  className="flex flex-wrap gap-2"
                >
                  <Input
                    value={itemName}
                    onChange={(e) => setItemName(e.target.value)}
                    placeholder="O que está faltando? Ex: Café, Leite, Detergente..."
                    className="flex-1 min-w-[200px] h-11"
                    required
                  />
                  <Input
                    value={itemQty}
                    onChange={(e) => setItemQty(e.target.value)}
                    placeholder="Qtd"
                    className="w-24 h-11"
                  />
                  <Select value={itemCat} onValueChange={setItemCat}>
                    <SelectTrigger className="w-36 h-11"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {SHOP_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <Button type="submit" className="h-11 bg-teal-600 hover:bg-teal-700 text-white gap-1.5">
                    <Plus className="w-4 h-4" /> Adicionar
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* Itens Fixos da Casa — Reposição em 1 Toque */}
            <Card className="border-orange-500/25 bg-orange-500/[0.03]">
              <CardContent className="p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-orange-800 dark:text-orange-300 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" /> Itens Fixos da Casa (Reposição em 1 Toque)
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 text-xs gap-1"
                    onClick={() => setShowAddStaple((v) => !v)}
                  >
                    <Plus className="w-3.5 h-3.5" /> {showAddStaple ? 'Fechar' : 'Novo Fixo'}
                  </Button>
                </div>

                {showAddStaple && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (stapleName.trim()) addStapleMutation.mutate();
                    }}
                    className="flex flex-wrap gap-2 pb-1"
                  >
                    <Input
                      value={stapleName}
                      onChange={(e) => setStapleName(e.target.value)}
                      placeholder="Ex: Fralda P, Iogurte, Azeite..."
                      className="flex-1 min-w-[160px] h-8 text-xs"
                      required
                    />
                    <Input
                      value={stapleQty}
                      onChange={(e) => setStapleQty(e.target.value)}
                      placeholder="Qtd"
                      className="w-20 h-8 text-xs"
                    />
                    <Select value={stapleCat} onValueChange={setStapleCat}>
                      <SelectTrigger className="w-32 h-8 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {SHOP_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <Button type="submit" size="sm" className="h-8 text-xs bg-orange-600 hover:bg-orange-700 text-white">
                      Salvar
                    </Button>
                  </form>
                )}

                <div className="flex flex-wrap gap-1.5">
                  {staples.map((st) => (
                    <div
                      key={st.id}
                      className="inline-flex items-center rounded-xl border bg-card hover:border-orange-500/50 transition-colors overflow-hidden shadow-2xs"
                    >
                      <button
                        type="button"
                        onClick={() => sendStapleMutation.mutate(st.id)}
                        className="px-2.5 py-1 text-xs font-semibold hover:bg-orange-500/10 flex items-center gap-1 cursor-pointer"
                        title={`Adicionar ${st.name} (${st.quantity}) à Lista de Compras`}
                      >
                        <Plus className="w-3 h-3 text-orange-600" />
                        <span>{st.name}</span>
                        <span className="text-[10px] text-muted-foreground">({st.quantity})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteStapleMutation.mutate(st.id)}
                        className="px-1.5 py-1 text-muted-foreground hover:text-destructive hover:bg-destructive/10 cursor-pointer"
                        title="Remover item fixo"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {checkedCount > 0 && (
              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-medium text-emerald-800 dark:text-emerald-300">
                  <strong>{checkedCount}</strong> item(ns) no carrinho. Terminou no caixa?
                </p>
                <Button size="sm" onClick={() => setCheckoutOpen(true)} className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5">
                  <Receipt className="w-4 h-4" /> Finalizar & Lançar no Financeiro
                </Button>
              </div>
            )}

            <Card>
              <CardContent className="p-0 divide-y divide-border">
                {shopItems.length === 0 ? (
                  <p className="p-10 text-center text-sm text-muted-foreground">Lista vazia! Tudo abastecido em casa.</p>
                ) : (
                  shopItems.map((it) => (
                    <div key={it.id} className="p-3.5 flex items-center justify-between gap-3 hover:bg-muted/30">
                      <button
                        type="button"
                        onClick={() => toggleShopMutation.mutate(it)}
                        className="flex items-center gap-3 flex-1 text-left min-w-0"
                      >
                        {it.is_checked ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                        ) : (
                          <Circle className="w-5 h-5 text-muted-foreground shrink-0" />
                        )}
                        <div className="min-w-0">
                          <p className={`text-sm font-medium truncate ${it.is_checked ? 'line-through text-muted-foreground' : ''}`}>
                            {it.name} <span className="text-xs text-muted-foreground font-normal">({it.quantity})</span>
                          </p>
                          <div className="flex items-center gap-2 mt-0.5">
                            <Badge variant="outline" className="text-[10px]">{it.category}</Badge>
                            {it.added_by_name && <span className="text-[11px] text-muted-foreground">por {it.added_by_name}</span>}
                          </div>
                        </div>
                      </button>
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => deleteShopMutation.mutate(it.id)}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* ABA 2: CARDÁPIO SEMANAL */}
          <TabsContent value="meals">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {DAYS.map((dayName, dayIdx) => {
                const lunch = getMeal(dayIdx, 'lunch');
                const dinner = getMeal(dayIdx, 'dinner');
                return (
                  <Card key={dayName}>
                    <CardHeader className="pb-2.5">
                      <CardTitle className="text-base">{dayName}</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {(['lunch', 'dinner'] as const).map((type) => {
                        const meal = type === 'lunch' ? lunch : dinner;
                        return (
                          <div key={type} className="p-3 rounded-lg border bg-muted/20 space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                                {type === 'lunch' ? '☀️ Almoço' : '🌙 Jantar'}
                              </span>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-6 text-[11px] px-2"
                                onClick={() =>
                                  setMealModal({
                                    day: dayIdx,
                                    type,
                                    title: meal?.title || '',
                                    ingredients: meal?.ingredients || '',
                                  })
                                }
                              >
                                {meal ? 'Editar' : '+ Definir'}
                              </Button>
                            </div>
                            <p className="text-sm font-medium">{meal?.title || <span className="text-muted-foreground font-normal">Não definido</span>}</p>
                            {meal?.ingredients && (
                              <div className="pt-1 flex items-center justify-between gap-2">
                                <p className="text-[11px] text-muted-foreground truncate">{meal.ingredients}</p>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-6 text-[10px] px-2 shrink-0 gap-1"
                                  onClick={() => sendIngredientsMutation.mutate(meal.ingredients)}
                                >
                                  <ShoppingCart className="w-3 h-3" /> + Compras
                                </Button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </TabsContent>

          {/* ABA LIVRO DE RECEITAS */}
          <TabsContent value="recipes" className="space-y-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Adicionar Receita da Família</CardTitle>
                <CardDescription>Envie os ingredientes direto para a Lista de Compras em 1 toque</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={(e) => { e.preventDefault(); addRecipeMutation.mutate(); }} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <Input value={recipeForm.title} onChange={(e) => setRecipeForm({ ...recipeForm, title: e.target.value })} placeholder="Nome da receita (ex: Lasanha da Vó)" required />
                    <Input value={recipeForm.category} onChange={(e) => setRecipeForm({ ...recipeForm, category: e.target.value })} placeholder="Categoria (Prato, Sobremesa...)" />
                    <Input value={recipeForm.prep_time} onChange={(e) => setRecipeForm({ ...recipeForm, prep_time: e.target.value })} placeholder="Tempo (ex: 40 min)" />
                  </div>
                  <Input value={recipeForm.ingredients} onChange={(e) => setRecipeForm({ ...recipeForm, ingredients: e.target.value })} placeholder="Ingredientes separados por vírgula (ex: Massa, Carne moída, Molho, Queijo)" required />
                  <Textarea rows={2} value={recipeForm.instructions} onChange={(e) => setRecipeForm({ ...recipeForm, instructions: e.target.value })} placeholder="Modo de preparo..." />
                  <Button type="submit" className="bg-teal-600 hover:bg-teal-700 text-white gap-1"><Plus className="w-4 h-4" /> Salvar Receita</Button>
                </form>
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {recipes.map((r) => (
                <Card key={r.id}>
                  <CardHeader className="pb-2 flex flex-row items-start justify-between">
                    <div>
                      <CardTitle className="text-base">{r.title}</CardTitle>
                      <CardDescription>{r.category} {r.prep_time ? `• ⏱️ ${r.prep_time}` : ''}</CardDescription>
                    </div>
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => deleteRecipeMutation.mutate(r.id)}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </CardHeader>
                  <CardContent className="space-y-2.5 text-xs">
                    <p><strong>Ingredientes:</strong> {r.ingredients}</p>
                    {r.instructions && <p className="text-muted-foreground whitespace-pre-wrap">{r.instructions}</p>}
                    <div className="pt-1 flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" className="h-7 text-xs gap-1" onClick={() => sendIngredientsMutation.mutate(r.ingredients)}>
                        <ShoppingCart className="w-3.5 h-3.5" /> Enviar ingredientes p/ Compras
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs gap-1"
                        onClick={() => setMealModal({ day: new Date().getDay(), type: 'lunch', title: r.title, ingredients: r.ingredients })}
                      >
                        <UtensilsCrossed className="w-3.5 h-3.5" /> Colocar no Cardápio
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          {/* ABA 3: MURAL DE RECADOS (POST-ITS) */}
          <TabsContent value="notes" className="space-y-4">
            <Card>
              <CardContent className="p-4 space-y-3">
                <Textarea
                  rows={2}
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  placeholder="Deixe um recado no mural do Tablet... Ex: Chego às 20h hoje! / Não esquecer o guarda-chuva."
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">Cor do post-it:</span>
                    {NOTE_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setNoteColor(c)}
                        className={`w-6 h-6 rounded-full border-2 ${noteColor === c ? 'border-foreground scale-110' : 'border-black/10'}`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                  <Button
                    onClick={() => noteContent.trim() && addNoteMutation.mutate()}
                    className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5"
                  >
                    <Send className="w-4 h-4" /> Fixar no Mural
                  </Button>
                </div>
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {notes.map((n) => (
                <div
                  key={n.id}
                  className="p-4 rounded-2xl shadow-sm border border-black/10 text-slate-900 flex flex-col justify-between min-h-[130px]"
                  style={{ backgroundColor: n.color || '#fef08a' }}
                >
                  <p className="text-sm font-medium whitespace-pre-wrap">{n.content}</p>
                  <div className="flex items-center justify-between pt-3 mt-3 border-t border-black/10 text-xs text-slate-700">
                    <span className="font-semibold">— {n.author_name}</span>
                    <button type="button" onClick={() => deleteNoteMutation.mutate(n.id)} className="hover:text-red-700">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </TabsContent>

          {/* ABA 4: CONTATOS ÚTEIS */}
          <TabsContent value="contacts" className="space-y-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Adicionar Contato Útil da Casa</CardTitle>
                <CardDescription>Eletricista, encanador, pediatra, veterinário, síndico, portaria...</CardDescription>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    addContactMutation.mutate();
                  }}
                  className="grid grid-cols-1 sm:grid-cols-4 gap-2"
                >
                  <Input value={contactForm.name} onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })} placeholder="Nome (ex: João Eletricista)" required />
                  <Select value={contactForm.category} onValueChange={(v) => setContactForm({ ...contactForm, category: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {CONTACT_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <Input value={contactForm.phone} onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })} placeholder="Telefone / WhatsApp" required />
                  <Button type="submit" className="bg-teal-600 hover:bg-teal-700 text-white gap-1">
                    <Plus className="w-4 h-4" /> Salvar
                  </Button>
                </form>
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {contacts.map((c) => {
                const digits = String(c.phone || '').replace(/\D/g, '');
                return (
                  <Card key={c.id}>
                    <CardContent className="p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <Badge variant="outline" className="text-[10px] mb-1">{c.category}</Badge>
                        <p className="font-semibold text-sm truncate">{c.name}</p>
                        <p className="text-xs text-muted-foreground">{c.phone}</p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <a href={`tel:${digits}`} className="p-2 rounded-lg bg-teal-600/10 text-teal-700 dark:text-teal-300 hover:bg-teal-600/20" title="Ligar">
                          <PhoneCall className="w-4 h-4" />
                        </a>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => deleteContactMutation.mutate(c.id)}>
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </TabsContent>
        </Tabs>
      </div>

      {/* Modal Checkout Compras -> Financeiro */}
      <Dialog open={checkoutOpen} onOpenChange={setCheckoutOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Lançar Compra no Financeiro</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              checkoutMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label>Descrição</Label>
              <Input value={checkoutTitle} onChange={(e) => setCheckoutTitle(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label>Valor Total da Nota (R$)</Label>
              <Input
                type="number"
                inputMode="decimal"
                step="0.01"
                value={checkoutAmount}
                onChange={(e) => setCheckoutAmount(e.target.value)}
                placeholder="0,00"
                required
                autoFocus
              />
            </div>
            <div className="space-y-1.5">
              <Label>Rateio entre membros</Label>
              <Select value={checkoutSplit} onValueChange={setCheckoutSplit}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="proportional">Proporcional ao salário</SelectItem>
                  <SelectItem value="equal">Dividir igualmente</SelectItem>
                  <SelectItem value="none">Sem rateio</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCheckoutOpen(false)}>Cancelar</Button>
              <Button type="submit" className="bg-emerald-600 hover:bg-emerald-700 text-white">Confirmar & Lançar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Editar Refeição */}
      <Dialog open={Boolean(mealModal)} onOpenChange={(o) => !o && setMealModal(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {mealModal ? `${DAYS[mealModal.day]} — ${mealModal.type === 'lunch' ? 'Almoço' : 'Jantar'}` : ''}
            </DialogTitle>
          </DialogHeader>
          {mealModal && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveMealMutation.mutate();
              }}
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <Label>Prato Principal</Label>
                <Input
                  value={mealModal.title}
                  onChange={(e) => setMealModal({ ...mealModal, title: e.target.value })}
                  placeholder="Ex: Strogonoff de Frango com Arroz"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Ingredientes (separados por vírgula — p/ enviar às Compras)</Label>
                <Textarea
                  rows={2}
                  value={mealModal.ingredients}
                  onChange={(e) => setMealModal({ ...mealModal, ingredients: e.target.value })}
                  placeholder="Ex: Peito de frango, Creme de leite, Champignon, Batata palha"
                />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setMealModal(null)}>Cancelar</Button>
                <Button type="submit" className="bg-teal-600 hover:bg-teal-700 text-white">Salvar</Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
