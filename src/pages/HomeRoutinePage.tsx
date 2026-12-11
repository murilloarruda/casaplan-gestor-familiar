import { useState, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ShoppingCart,
  UtensilsCrossed,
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
  Copy,
  Pencil,
  Search,
  Pin,
  MessageCircle,
  Eraser,
  LayoutGrid,
  Table2,
  ShoppingBag,
} from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { PageHeader } from '@/components/PageHeader';
import { useConfirm } from '@/components/ConfirmDialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const DAYS_ORDERED = [
  { idx: 1, name: 'Segunda-feira' },
  { idx: 2, name: 'Terça-feira' },
  { idx: 3, name: 'Quarta-feira' },
  { idx: 4, name: 'Quinta-feira' },
  { idx: 5, name: 'Sexta-feira' },
  { idx: 6, name: 'Sábado' },
  { idx: 0, name: 'Domingo' },
];
const SHOP_CATEGORIES = ['Hortifruti', 'Açougue', 'Padaria', 'Mercado', 'Limpeza', 'Farmácia', 'Pet', 'Outros'];
const SHOP_EMOJI: Record<string, string> = {
  Hortifruti: '🥬',
  Açougue: '🥩',
  Padaria: '🥖',
  Mercado: '🛒',
  Limpeza: '🧽',
  Farmácia: '💊',
  Pet: '🐾',
  Outros: '📦',
};
const NOTE_COLORS = ['#fef08a', '#bfdbfe', '#bbf7d0', '#fbcfe8', '#fed7aa'];
const CONTACT_CATEGORIES = ['Emergência', 'Casa', 'Saúde', 'Escola', 'Condomínio', 'Pet', 'Outros'];

export default function HomeRoutinePage({
  embeddedSection,
}: {
  embeddedSection?: 'notes' | 'contacts';
} = {}) {
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlTab = searchParams.get('tab');
  const activeKitchenTab =
    urlTab && ['shopping', 'meals', 'recipes'].includes(urlTab) ? urlTab : 'shopping';

  const todayDow = new Date().getDay();

  // Compras
  const [cartMode, setCartMode] = useState(() => searchParams.get('cart') === '1');
  const [itemName, setItemName] = useState('');
  const [itemQty, setItemQty] = useState('1 un');
  const [itemCat, setItemCat] = useState('Mercado');
  const [editingShop, setEditingShop] = useState<{ id: string; name: string; quantity: string; category: string } | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutAmount, setCheckoutAmount] = useState('');
  const [checkoutTitle, setCheckoutTitle] = useState('Compras de Supermercado');
  const [checkoutSplit, setCheckoutSplit] = useState('proportional');

  // Cardápio
  const [mealModal, setMealModal] = useState<{ day: number; type: 'lunch' | 'dinner'; title: string; ingredients: string } | null>(null);
  const [mealsViewMode, setMealsViewMode] = useState<'cards' | 'grid'>('cards');
  const [gridDrafts, setGridDrafts] = useState<Record<string, string>>({});
  const [savingMealKey, setSavingMealKey] = useState<string | null>(null);

  // Recados
  const [noteContent, setNoteContent] = useState('');
  const [noteColor, setNoteColor] = useState('#fef08a');
  const [editingNote, setEditingNote] = useState<{ id: string; content: string; color: string } | null>(null);

  // Contatos
  const [contactSearch, setContactSearch] = useState('');
  const [contactCatFilter, setContactCatFilter] = useState('all');
  const [editingContactId, setEditingContactId] = useState<string | null>(null);
  const [contactForm, setContactForm] = useState({ name: '', category: 'Casa', phone: '', notes: '' });

  // Livro de Receitas
  const [recipeSearch, setRecipeSearch] = useState('');
  const [editingRecipeId, setEditingRecipeId] = useState<string | null>(null);
  const [recipeForm, setRecipeForm] = useState({ title: '', category: 'Prato Principal', prep_time: '30 min', ingredients: '', instructions: '' });

  // Itens Fixos da Casa
  const [stapleName, setStapleName] = useState('');
  const [stapleQty, setStapleQty] = useState('1 un');
  const [stapleCat, setStapleCat] = useState('Mercado');
  const [showAddStaple, setShowAddStaple] = useState(false);

  const isKitchen = !embeddedSection;

  const { data: shopData } = useQuery({
    queryKey: ['shopping'],
    queryFn: () => api.get<{ items: any[] }>('/api/shopping'),
    enabled: isKitchen,
  });
  const { data: mealsData } = useQuery({
    queryKey: ['meals'],
    queryFn: () => api.get<{ meals: any[] }>('/api/meals'),
    enabled: isKitchen,
  });
  const { data: recipesData } = useQuery({
    queryKey: ['recipes'],
    queryFn: () => api.get<{ recipes: any[] }>('/api/recipes'),
    enabled: isKitchen,
  });
  const { data: staplesData } = useQuery({
    queryKey: ['pantry-staples'],
    queryFn: () => api.get<{ items: any[] }>('/api/pantry/staples'),
    enabled: isKitchen,
  });
  const { data: notesData } = useQuery({
    queryKey: ['notes'],
    queryFn: () => api.get<{ notes: any[] }>('/api/notes'),
    enabled: embeddedSection === 'notes',
  });
  const { data: contactsData } = useQuery({
    queryKey: ['contacts'],
    queryFn: () => api.get<{ contacts: any[] }>('/api/contacts'),
    enabled: embeddedSection === 'contacts',
  });

  const shopItems = shopData?.items || [];
  const openShopItems = useMemo(() => shopItems.filter((i) => !i.is_checked), [shopItems]);
  const checkedShopItems = useMemo(() => shopItems.filter((i) => i.is_checked), [shopItems]);
  const checkedCount = checkedShopItems.length;

  // Agrupamento inteligente por Corredor / Categoria para itens a comprar
  const groupedByAisle = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const it of openShopItems) {
      const cat = it.category || 'Outros';
      const list = map.get(cat) || [];
      list.push(it);
      map.set(cat, list);
    }
    return SHOP_CATEGORIES.filter((c) => map.has(c))
      .map((c) => ({ category: c, items: map.get(c)! }))
      .concat(
        Array.from(map.entries())
          .filter(([c]) => !SHOP_CATEGORIES.includes(c))
          .map(([category, items]) => ({ category, items }))
      );
  }, [openShopItems]);

  const meals = mealsData?.meals || [];
  const notes = notesData?.notes || [];
  const contacts = contactsData?.contacts || [];
  const recipes = recipesData?.recipes || [];
  const staples = staplesData?.items || [];

  const filteredRecipes = useMemo(() => {
    const q = recipeSearch.trim().toLowerCase();
    if (!q) return recipes;
    return recipes.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        (r.ingredients || '').toLowerCase().includes(q) ||
        (r.category || '').toLowerCase().includes(q)
    );
  }, [recipes, recipeSearch]);

  const filteredContacts = useMemo(() => {
    const q = contactSearch.trim().toLowerCase();
    return contacts.filter((c) => {
      if (contactCatFilter !== 'all' && c.category !== contactCatFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q) ||
        (c.notes || '').toLowerCase().includes(q) ||
        (c.category || '').toLowerCase().includes(q)
      );
    });
  }, [contacts, contactSearch, contactCatFilter]);

  // Mutations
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

  const saveRecipeMutation = useMutation({
    mutationFn: () =>
      editingRecipeId
        ? api.put(`/api/recipes/${editingRecipeId}`, recipeForm)
        : api.post('/api/recipes', recipeForm),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recipes'] });
      setEditingRecipeId(null);
      setRecipeForm({ title: '', category: 'Prato Principal', prep_time: '30 min', ingredients: '', instructions: '' });
      toast.success(editingRecipeId ? 'Receita atualizada!' : 'Receita salva no livro da família!');
    },
  });

  const deleteRecipeMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/recipes/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recipes'] });
      toast.success('Receita removida.');
    },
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

  const updateShopMutation = useMutation({
    mutationFn: () => {
      if (!editingShop) return Promise.resolve();
      return api.patch(`/api/shopping/${editingShop.id}`, {
        name: editingShop.name,
        quantity: editingShop.quantity,
        category: editingShop.category,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['shopping'] });
      setEditingShop(null);
      toast.success('Item atualizado!');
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

  const clearCheckedMutation = useMutation({
    mutationFn: () => api.delete('/api/shopping/checked'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['shopping'] });
      toast.success('Itens já comprados removidos da lista!');
    },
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
      queryClient.invalidateQueries({ queryKey: ['transactions-hub'] });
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

  const quickSaveMealMutation = useMutation({
    mutationFn: (payload: { day_of_week: number; meal_type: 'lunch' | 'dinner'; title: string; ingredients: string }) =>
      api.put('/api/meals', payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['meals'] });
      queryClient.invalidateQueries({ queryKey: ['wallboard'] });
    },
  });

  const handleQuickMealCommit = async (dayIdx: number, type: 'lunch' | 'dinner') => {
    const key = `${dayIdx}-${type}`;
    if (!(key in gridDrafts)) return;
    const nextTitle = (gridDrafts[key] || '').trim();
    const existing = getMeal(dayIdx, type);
    const prevTitle = (existing?.title || '').trim();
    if (nextTitle === prevTitle) {
      setGridDrafts((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      return;
    }

    const matchedRecipe = recipes.find((r) => r.title.trim().toLowerCase() === nextTitle.toLowerCase());
    const nextIngredients = matchedRecipe ? matchedRecipe.ingredients || '' : existing?.ingredients || '';

    setSavingMealKey(key);
    try {
      await quickSaveMealMutation.mutateAsync({
        day_of_week: dayIdx,
        meal_type: type,
        title: nextTitle,
        ingredients: nextIngredients,
      });
      toast.success(matchedRecipe ? `Salvo com ingredientes de "${matchedRecipe.title}"!` : 'Cardápio salvo!');
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao salvar refeição');
    } finally {
      setSavingMealKey(null);
      setGridDrafts((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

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

  const updateNoteMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: any }) => api.put(`/api/notes/${id}`, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notes'] });
      queryClient.invalidateQueries({ queryKey: ['wallboard'] });
      setEditingNote(null);
      toast.success('Recado atualizado!');
    },
  });

  const deleteNoteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/notes/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notes'] });
      queryClient.invalidateQueries({ queryKey: ['wallboard'] });
    },
  });

  const saveContactMutation = useMutation({
    mutationFn: () =>
      editingContactId
        ? api.put(`/api/contacts/${editingContactId}`, contactForm)
        : api.post('/api/contacts', contactForm),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contacts'] });
      setEditingContactId(null);
      setContactForm({ name: '', category: 'Casa', phone: '', notes: '' });
      toast.success(editingContactId ? 'Contato atualizado!' : 'Contato salvo!');
    },
  });

  const deleteContactMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/contacts/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contacts'] });
      toast.success('Contato removido.');
    },
  });

  const getMeal = (day: number, type: 'lunch' | 'dinner') =>
    meals.find((m) => m.day_of_week === day && m.meal_type === type);

  const copyShoppingWhatsApp = () => {
    if (openShopItems.length === 0) {
      toast.info('Nenhum item pendente na lista.');
      return;
    }
    const lines = ['🛒 *Lista de Compras da Casa*', ''];
    for (const grp of groupedByAisle) {
      lines.push(`${SHOP_EMOJI[grp.category] || '📦'} *${grp.category}*`);
      grp.items.forEach((it) => lines.push(`• ${it.name} (${it.quantity})`));
      lines.push('');
    }
    navigator.clipboard.writeText(lines.join('\n').trim());
    toast.success('Lista agrupada por corredor copiada para o WhatsApp!');
  };

  const sendAllWeekIngredients = () => {
    const all = meals
      .map((m) => m.ingredients)
      .filter(Boolean)
      .join(', ');
    if (!all.trim()) {
      toast.info('Nenhum ingrediente preenchido no cardápio da semana.');
      return;
    }
    sendIngredientsMutation.mutate(all);
  };

  return (
    <div className={embeddedSection ? '' : 'min-h-screen'}>
      {!embeddedSection && (
        <PageHeader
          title="Mercado & Cozinha"
          subtitle="Lista de compras por corredor integrada ao financeiro, cardápio semanal e livro de receitas da família"
          actions={
            activeKitchenTab === 'shopping' ? (
              <div className="flex items-center gap-2">
                {(openShopItems.length > 0 || checkedCount > 0) && (
                  <Button
                    size="sm"
                    variant={cartMode ? 'default' : 'outline'}
                    onClick={() => setCartMode((v) => !v)}
                    className={cn(
                      'gap-1.5 h-8 text-xs font-bold',
                      cartMode && 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    )}
                  >
                    <ShoppingBag className="w-3.5 h-3.5" /> {cartMode ? 'Sair do Carrinho' : 'Modo Carrinho'}
                  </Button>
                )}
                {openShopItems.length > 0 && (
                  <Button size="sm" variant="outline" onClick={copyShoppingWhatsApp} className="gap-1.5 h-8 text-xs font-bold">
                    <Copy className="w-3.5 h-3.5" /> Copiar Lista
                  </Button>
                )}
              </div>
            ) : activeKitchenTab === 'meals' ? (
              <Button size="sm" variant="outline" onClick={sendAllWeekIngredients} className="gap-1.5 h-8 text-xs font-bold">
                <ShoppingCart className="w-3.5 h-3.5 text-teal-600" /> Enviar Semana p/ Compras
              </Button>
            ) : null
          }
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
              <TabsTrigger value="shopping" className="gap-1.5 py-2 font-bold">
                <ShoppingCart className="w-4 h-4 text-teal-600" /> Compras ({openShopItems.length})
              </TabsTrigger>
              <TabsTrigger value="meals" className="gap-1.5 py-2 font-bold">
                <UtensilsCrossed className="w-4 h-4 text-amber-600" /> Cardápio
              </TabsTrigger>
              <TabsTrigger value="recipes" className="gap-1.5 py-2 font-bold">
                <BookOpen className="w-4 h-4 text-indigo-600" /> Receitas ({recipes.length})
              </TabsTrigger>
            </TabsList>
          )}

          {/* ==================== ABA 1: LISTA DE COMPRAS POR CORREDOR ==================== */}
          <TabsContent value="shopping" className="space-y-4">
            {cartMode && (
              <div className="p-4 rounded-2xl bg-emerald-600 text-white flex flex-wrap items-center justify-between gap-3 shadow-sm">
                <div className="space-y-0.5">
                  <p className="text-sm font-black flex items-center gap-2">
                    <ShoppingBag className="w-4 h-4" /> Modo Carrinho Ativo (Supermercado)
                  </p>
                  <p className="text-xs text-emerald-100">
                    Toque em qualquer linha para marcar no carrinho • <strong>{checkedCount}</strong> de{' '}
                    <strong>{openShopItems.length + checkedCount}</strong> itens pegos
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setCartMode(false)}
                  className="bg-white/15 hover:bg-white/25 text-white border-0 font-bold"
                >
                  Sair do Modo Carrinho
                </Button>
              </div>
            )}

            {!cartMode && (
            <Card className="border-b-[3px]">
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
                    placeholder="O que está faltando? Ex: Café, Leite, Banana, Detergente..."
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
                      {SHOP_CATEGORIES.map((c) => (
                        <SelectItem key={c} value={c}>{SHOP_EMOJI[c]} {c}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button type="submit" className="h-11 bg-teal-600 hover:bg-teal-700 text-white gap-1.5 font-bold">
                    <Plus className="w-4 h-4" /> Adicionar
                  </Button>
                </form>
              </CardContent>
            </Card>
            )}

            {/* Itens Fixos da Casa — Reposição em 1 Toque */}
            {!cartMode && (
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
            )}

            {/* Barra de Carrinho / Finalização */}
            {checkedCount > 0 && (
              <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">
                  <strong>{checkedCount}</strong> item(ns) no carrinho. Terminou no caixa?
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => clearCheckedMutation.mutate()}
                    className="gap-1.5 text-xs font-bold"
                  >
                    <Eraser className="w-3.5 h-3.5" /> Só Limpar Carrinho
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => setCheckoutOpen(true)}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 text-xs font-bold"
                  >
                    <Receipt className="w-4 h-4" /> Finalizar &amp; Lançar no Financeiro
                  </Button>
                </div>
              </div>
            )}

            {/* LISTA AGRUPADA POR CORREDOR / CATEGORIA */}
            {openShopItems.length === 0 && checkedCount === 0 ? (
              <Card>
                <CardContent className="p-10 text-center text-sm text-muted-foreground">
                  Lista vazia! Tudo abastecido em casa. 🎉
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-4">
                {groupedByAisle.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {groupedByAisle.map((aisle) => (
                      <Card key={aisle.category} className="border-b-[3px] overflow-hidden">
                        <div className="px-4 py-2.5 bg-muted/40 border-b flex items-center justify-between">
                          <span className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                            <span>{SHOP_EMOJI[aisle.category] || '📦'}</span>
                            <span>{aisle.category}</span>
                          </span>
                          <Badge variant="secondary" className="text-[10px] font-bold">
                            {aisle.items.length}
                          </Badge>
                        </div>
                        <CardContent className="p-0 divide-y divide-border">
                          {aisle.items.map((it) =>
                            cartMode ? (
                              <button
                                key={it.id}
                                type="button"
                                onClick={() => toggleShopMutation.mutate(it)}
                                className="w-full min-h-[60px] px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-emerald-500/10 active:bg-emerald-500/15 transition-colors cursor-pointer"
                              >
                                <div className="flex items-center gap-3.5 min-w-0">
                                  <Circle className="w-6 h-6 text-teal-600 shrink-0" />
                                  <span className="text-base font-bold truncate">{it.name}</span>
                                </div>
                                <Badge variant="secondary" className="text-xs font-bold shrink-0 px-2.5 py-1">
                                  {it.quantity}
                                </Badge>
                              </button>
                            ) : (
                              <div key={it.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-muted/30">
                                <button
                                  type="button"
                                  onClick={() => toggleShopMutation.mutate(it)}
                                  className="flex items-center gap-2.5 flex-1 text-left min-w-0 cursor-pointer"
                                >
                                  <Circle className="w-5 h-5 text-muted-foreground hover:text-teal-600 shrink-0" />
                                  <div className="min-w-0">
                                    <p className="text-sm font-semibold truncate">
                                      {it.name} <span className="text-xs text-muted-foreground font-normal">({it.quantity})</span>
                                    </p>
                                    {it.added_by_name && (
                                      <p className="text-[10px] text-muted-foreground">por {it.added_by_name}</p>
                                    )}
                                  </div>
                                </button>
                                <div className="flex items-center gap-0.5 shrink-0">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7 text-muted-foreground"
                                    onClick={() =>
                                      setEditingShop({
                                        id: it.id,
                                        name: it.name,
                                        quantity: it.quantity || '1 un',
                                        category: it.category || 'Mercado',
                                      })
                                    }
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7 text-destructive"
                                    onClick={() => deleteShopMutation.mutate(it.id)}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </Button>
                                </div>
                              </div>
                            )
                          )}
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}

                {checkedShopItems.length > 0 && (
                  <Card className="opacity-85">
                    <div className="px-4 py-2 bg-emerald-500/10 border-b flex items-center justify-between text-xs font-bold text-emerald-800 dark:text-emerald-300">
                      <span>✓ Já no Carrinho ({checkedShopItems.length})</span>
                    </div>
                    <CardContent className="p-0 divide-y divide-border">
                      {checkedShopItems.map((it) =>
                        cartMode ? (
                          <button
                            key={it.id}
                            type="button"
                            onClick={() => toggleShopMutation.mutate(it)}
                            className="w-full min-h-[52px] px-4 py-3 flex items-center gap-3 text-left hover:bg-muted/40 cursor-pointer"
                          >
                            <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
                            <span className="text-sm line-through text-muted-foreground truncate">
                              {it.name} ({it.quantity}) • {it.category}
                            </span>
                          </button>
                        ) : (
                          <div key={it.id} className="px-3.5 py-2 flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => toggleShopMutation.mutate(it)}
                              className="flex items-center gap-2.5 flex-1 text-left min-w-0 cursor-pointer"
                            >
                              <CheckCircle2 className="w-4.5 h-4.5 text-emerald-600 shrink-0" />
                              <span className="text-xs line-through text-muted-foreground truncate">
                                {it.name} ({it.quantity}) • {it.category}
                              </span>
                            </button>
                            <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => deleteShopMutation.mutate(it.id)}>
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        )
                      )}
                    </CardContent>
                  </Card>
                )}
              </div>
            )}
          </TabsContent>

          {/* ==================== ABA 2: CARDÁPIO SEMANAL INTELIGENTE ==================== */}
          <TabsContent value="meals" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-card/80 border border-border/70 rounded-2xl p-3">
              <div className="inline-flex rounded-xl bg-muted/60 p-1 gap-1">
                <button
                  type="button"
                  onClick={() => setMealsViewMode('cards')}
                  className={cn(
                    'px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all',
                    mealsViewMode === 'cards' ? 'bg-teal-600 text-white shadow-sm' : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <LayoutGrid className="w-3.5 h-3.5" /> Cards
                </button>
                <button
                  type="button"
                  onClick={() => setMealsViewMode('grid')}
                  className={cn(
                    'px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all',
                    mealsViewMode === 'grid' ? 'bg-teal-600 text-white shadow-sm' : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <Table2 className="w-3.5 h-3.5" /> Grade Rápida (PC)
                </button>
              </div>
              {mealsViewMode === 'grid' && (
                <p className="text-xs text-muted-foreground">
                  Digite o prato ou escolha uma receita da família e aperte <strong>Enter</strong> (ou saia do campo) para salvar na hora.
                </p>
              )}
            </div>

            <datalist id="family-recipes-datalist">
              {recipes.map((r) => (
                <option key={r.id} value={r.title} />
              ))}
            </datalist>

            {mealsViewMode === 'grid' ? (
              <Card className="border-b-[3px] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm border-collapse">
                    <thead>
                      <tr className="bg-muted/50 border-b text-xs uppercase tracking-wider text-muted-foreground">
                        <th className="text-left px-4 py-3 font-bold w-44">Dia da Semana</th>
                        <th className="text-left px-4 py-3 font-bold">☀️ Almoço</th>
                        <th className="text-left px-4 py-3 font-bold">🌙 Jantar</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {DAYS_ORDERED.map(({ idx: dayIdx, name: dayName }) => {
                        const isToday = dayIdx === todayDow;
                        return (
                          <tr key={dayIdx} className={cn(isToday && 'bg-teal-500/[0.04]')}>
                            <td className="px-4 py-2.5 align-middle font-bold whitespace-nowrap">
                              <div className="flex items-center gap-2">
                                <span>{dayName}</span>
                                {isToday && <Badge className="bg-teal-600 text-white text-[10px]">Hoje</Badge>}
                              </div>
                            </td>
                            {(['lunch', 'dinner'] as const).map((type) => {
                              const meal = getMeal(dayIdx, type);
                              const key = `${dayIdx}-${type}`;
                              const val = key in gridDrafts ? gridDrafts[key] : meal?.title || '';
                              const isSaving = savingMealKey === key;
                              return (
                                <td key={type} className="px-3 py-2 align-middle">
                                  <div className="flex items-center gap-1.5">
                                    <Input
                                      list="family-recipes-datalist"
                                      value={val}
                                      disabled={isSaving}
                                      placeholder={type === 'lunch' ? 'Ex: Arroz, feijão e frango...' : 'Ex: Sopa, omelete, pizza...'}
                                      className="h-9 text-xs bg-background"
                                      onChange={(e) =>
                                        setGridDrafts((prev) => ({ ...prev, [key]: e.target.value }))
                                      }
                                      onBlur={() => handleQuickMealCommit(dayIdx, type)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                          e.currentTarget.blur();
                                        }
                                      }}
                                    />
                                    <Button
                                      type="button"
                                      size="icon"
                                      variant="ghost"
                                      className="h-8 w-8 shrink-0 text-muted-foreground hover:text-foreground"
                                      title="Editar ingredientes / detalhes"
                                      onClick={() =>
                                        setMealModal({
                                          day: dayIdx,
                                          type,
                                          title: meal?.title || '',
                                          ingredients: meal?.ingredients || '',
                                        })
                                      }
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </Button>
                                    {meal?.ingredients && (
                                      <Button
                                        type="button"
                                        size="icon"
                                        variant="outline"
                                        className="h-8 w-8 shrink-0 text-teal-600"
                                        title={`Enviar ingredientes p/ Compras: ${meal.ingredients}`}
                                        onClick={() => sendIngredientsMutation.mutate(meal.ingredients)}
                                      >
                                        <ShoppingCart className="w-3.5 h-3.5" />
                                      </Button>
                                    )}
                                  </div>
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </Card>
            ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {DAYS_ORDERED.map(({ idx: dayIdx, name: dayName }) => {
                const lunch = getMeal(dayIdx, 'lunch');
                const dinner = getMeal(dayIdx, 'dinner');
                const isToday = dayIdx === todayDow;
                return (
                  <Card key={dayName} className={cn('border-b-[3px]', isToday && 'border-teal-500 ring-1 ring-teal-500/25')}>
                    <CardHeader className="pb-2.5 flex flex-row items-center justify-between">
                      <CardTitle className="text-base">{dayName}</CardTitle>
                      {isToday && <Badge className="bg-teal-600 text-white text-[10px] font-bold">Hoje</Badge>}
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {(['lunch', 'dinner'] as const).map((type) => {
                        const meal = type === 'lunch' ? lunch : dinner;
                        return (
                          <div key={type} className="p-3 rounded-xl border bg-muted/20 space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                                {type === 'lunch' ? '☀️ Almoço' : '🌙 Jantar'}
                              </span>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-6 text-[11px] px-2 font-bold"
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
                            <p className="text-sm font-semibold">{meal?.title || <span className="text-muted-foreground font-normal">Não definido</span>}</p>
                            {meal?.ingredients && (
                              <div className="pt-1 flex items-center justify-between gap-2">
                                <p className="text-[11px] text-muted-foreground truncate">{meal.ingredients}</p>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-6 text-[10px] px-2 shrink-0 gap-1 font-bold"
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
            )}
          </TabsContent>

          {/* ==================== ABA 3: LIVRO DE RECEITAS (BUSCA + EDIÇÃO + CONFIRMAÇÃO) ==================== */}
          <TabsContent value="recipes" className="space-y-4">
            <Card className="border-b-[3px]">
              <CardHeader className="pb-3 flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-base">
                    {editingRecipeId ? 'Editar Receita da Família' : 'Adicionar Receita da Família'}
                  </CardTitle>
                  <CardDescription>Envie os ingredientes direto para a Lista de Compras ou para o Cardápio</CardDescription>
                </div>
                {editingRecipeId && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setEditingRecipeId(null);
                      setRecipeForm({ title: '', category: 'Prato Principal', prep_time: '30 min', ingredients: '', instructions: '' });
                    }}
                  >
                    Cancelar edição
                  </Button>
                )}
              </CardHeader>
              <CardContent>
                <form onSubmit={(e) => { e.preventDefault(); saveRecipeMutation.mutate(); }} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <Input value={recipeForm.title} onChange={(e) => setRecipeForm({ ...recipeForm, title: e.target.value })} placeholder="Nome da receita (ex: Lasanha da Vó)" required />
                    <Input value={recipeForm.category} onChange={(e) => setRecipeForm({ ...recipeForm, category: e.target.value })} placeholder="Categoria (Prato, Sobremesa...)" />
                    <Input value={recipeForm.prep_time} onChange={(e) => setRecipeForm({ ...recipeForm, prep_time: e.target.value })} placeholder="Tempo (ex: 40 min)" />
                  </div>
                  <Input value={recipeForm.ingredients} onChange={(e) => setRecipeForm({ ...recipeForm, ingredients: e.target.value })} placeholder="Ingredientes separados por vírgula (ex: Massa, Carne moída, Molho, Queijo)" required />
                  <Textarea rows={2} value={recipeForm.instructions} onChange={(e) => setRecipeForm({ ...recipeForm, instructions: e.target.value })} placeholder="Modo de preparo..." />
                  <Button type="submit" className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5 font-bold">
                    <Plus className="w-4 h-4" /> {editingRecipeId ? 'Salvar Alterações' : 'Salvar Receita'}
                  </Button>
                </form>
              </CardContent>
            </Card>

            {recipes.length > 0 && (
              <div className="relative max-w-md">
                <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-2.5" />
                <Input
                  value={recipeSearch}
                  onChange={(e) => setRecipeSearch(e.target.value)}
                  placeholder="Buscar receita por nome ou ingrediente..."
                  className="pl-9 h-9 text-xs"
                />
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredRecipes.map((r) => (
                <Card key={r.id} className="border-b-[3px]">
                  <CardHeader className="pb-2 flex flex-row items-start justify-between gap-2">
                    <div>
                      <CardTitle className="text-base">{r.title}</CardTitle>
                      <CardDescription>{r.category} {r.prep_time ? `• ⏱️ ${r.prep_time}` : ''}</CardDescription>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground"
                        onClick={() => {
                          setEditingRecipeId(r.id);
                          setRecipeForm({
                            title: r.title,
                            category: r.category || 'Prato Principal',
                            prep_time: r.prep_time || '',
                            ingredients: r.ingredients || '',
                            instructions: r.instructions || '',
                          });
                        }}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-destructive"
                        onClick={async () => {
                          const ok = await confirmDialog({
                            title: 'Excluir receita?',
                            description: `Remover "${r.title}" do Livro de Receitas da família?`,
                            confirmText: 'Excluir',
                            variant: 'destructive',
                          });
                          if (ok) deleteRecipeMutation.mutate(r.id);
                        }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-2.5 text-xs">
                    <p><strong>Ingredientes:</strong> {r.ingredients}</p>
                    {r.instructions && <p className="text-muted-foreground whitespace-pre-wrap">{r.instructions}</p>}
                    <div className="pt-1 flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" className="h-7 text-xs gap-1 font-bold" onClick={() => sendIngredientsMutation.mutate(r.ingredients)}>
                        <ShoppingCart className="w-3.5 h-3.5" /> Enviar p/ Compras
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs gap-1 font-bold"
                        onClick={() => setMealModal({ day: todayDow, type: 'lunch', title: r.title, ingredients: r.ingredients })}
                      >
                        <UtensilsCrossed className="w-3.5 h-3.5" /> Colocar no Cardápio
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          {/* ==================== MURAL DE RECADOS (PIN + EDIÇÃO + CONFIRMAÇÃO) ==================== */}
          <TabsContent value="notes" className="space-y-4">
            <Card className="border-b-[3px]">
              <CardContent className="p-4 space-y-3">
                <Textarea
                  rows={2}
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  placeholder="Deixe um recado no mural da casa / Tablet... Ex: Chego às 20h hoje! / Não esquecer a mochila."
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">Cor do post-it:</span>
                    {NOTE_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setNoteColor(c)}
                        className={`w-6 h-6 rounded-full border-2 cursor-pointer ${noteColor === c ? 'border-foreground scale-110' : 'border-black/10'}`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                  <Button
                    onClick={() => noteContent.trim() && addNoteMutation.mutate()}
                    className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5 font-bold"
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
                  className={cn(
                    'p-4 rounded-2xl shadow-sm border text-slate-900 flex flex-col justify-between min-h-[135px]',
                    n.is_pinned ? 'border-slate-900/40 ring-2 ring-slate-900/15' : 'border-black/10'
                  )}
                  style={{ backgroundColor: n.color || '#fef08a' }}
                >
                  <p className="text-sm font-medium whitespace-pre-wrap">{n.content}</p>
                  <div className="flex items-center justify-between pt-3 mt-3 border-t border-black/10 text-xs text-slate-700">
                    <span className="font-semibold flex items-center gap-1">
                      {n.is_pinned ? '📌 ' : ''}— {n.author_name}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateNoteMutation.mutate({ id: n.id, payload: { is_pinned: !n.is_pinned } })}
                        className="hover:text-slate-950 cursor-pointer"
                        title={n.is_pinned ? 'Desafixar do topo' : 'Fixar no topo'}
                      >
                        <Pin className={cn('w-3.5 h-3.5', n.is_pinned && 'fill-slate-900')} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingNote({ id: n.id, content: n.content, color: n.color || '#fef08a' })}
                        className="hover:text-slate-950 cursor-pointer"
                        title="Editar recado"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await confirmDialog({
                            title: 'Apagar recado?',
                            description: 'Este recado será removido do mural da casa.',
                            confirmText: 'Apagar',
                            variant: 'destructive',
                          });
                          if (ok) deleteNoteMutation.mutate(n.id);
                        }}
                        className="hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </TabsContent>

          {/* ==================== CONTATOS ÚTEIS (BUSCA + WHATSAPP + EDIÇÃO + CONFIRMAÇÃO) ==================== */}
          <TabsContent value="contacts" className="space-y-4">
            <Card className="border-b-[3px]">
              <CardHeader className="pb-3 flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-base">
                    {editingContactId ? 'Editar Contato Útil' : 'Adicionar Contato Útil da Casa'}
                  </CardTitle>
                  <CardDescription>Eletricista, encanador, pediatra, veterinário, síndico, portaria...</CardDescription>
                </div>
                {editingContactId && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setEditingContactId(null);
                      setContactForm({ name: '', category: 'Casa', phone: '', notes: '' });
                    }}
                  >
                    Cancelar
                  </Button>
                )}
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveContactMutation.mutate();
                  }}
                  className="grid grid-cols-1 sm:grid-cols-4 gap-2.5"
                >
                  <Input
                    value={contactForm.name}
                    onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                    placeholder="Nome / Serviço *"
                    required
                  />
                  <Select value={contactForm.category} onValueChange={(v) => setContactForm({ ...contactForm, category: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {CONTACT_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <Input
                    value={contactForm.phone}
                    onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })}
                    placeholder="Telefone / WhatsApp *"
                    required
                  />
                  <Button type="submit" className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5 font-bold">
                    <Plus className="w-4 h-4" /> {editingContactId ? 'Atualizar' : 'Salvar'}
                  </Button>
                  <Input
                    className="sm:col-span-4"
                    value={contactForm.notes}
                    onChange={(e) => setContactForm({ ...contactForm, notes: e.target.value })}
                    placeholder="Observações (ex: atende 24h, ramal da portaria, endereço...)"
                  />
                </form>
              </CardContent>
            </Card>

            {/* Busca & Filtro de Contatos */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[200px] max-w-md">
                <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-2.5" />
                <Input
                  value={contactSearch}
                  onChange={(e) => setContactSearch(e.target.value)}
                  placeholder="Buscar por nome, serviço ou telefone..."
                  className="pl-9 h-9 text-xs"
                />
              </div>
              <Select value={contactCatFilter} onValueChange={setContactCatFilter}>
                <SelectTrigger className="w-36 h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas categorias</SelectItem>
                  {CONTACT_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {filteredContacts.map((c) => {
                const digits = String(c.phone || '').replace(/\D/g, '');
                const waNumber = digits.length >= 10 && !digits.startsWith('55') ? `55${digits}` : digits;
                return (
                  <Card key={c.id} className="border-b-[3px]">
                    <CardContent className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <Badge variant="outline" className="text-[10px] mb-1">{c.category}</Badge>
                          <p className="font-extrabold text-sm truncate">{c.name}</p>
                          <p className="text-xs font-semibold text-muted-foreground tabular-nums">{c.phone}</p>
                          {c.notes && <p className="text-[11px] text-muted-foreground mt-1">{c.notes}</p>}
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-muted-foreground"
                            onClick={() => {
                              setEditingContactId(c.id);
                              setContactForm({ name: c.name, category: c.category || 'Casa', phone: c.phone, notes: c.notes || '' });
                            }}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-destructive"
                            onClick={async () => {
                              const ok = await confirmDialog({
                                title: 'Excluir contato?',
                                description: `Remover "${c.name}" dos Contatos Úteis da casa?`,
                                confirmText: 'Excluir',
                                variant: 'destructive',
                              });
                              if (ok) deleteContactMutation.mutate(c.id);
                            }}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-2 border-t">
                        <a
                          href={`tel:${digits}`}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-xl border bg-background hover:bg-muted text-xs font-bold"
                        >
                          <PhoneCall className="w-3.5 h-3.5 text-teal-600" /> Ligar
                        </a>
                        {waNumber.length >= 10 && (
                          <a
                            href={`https://wa.me/${waNumber}`}
                            target="_blank"
                            rel="noreferrer"
                            className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                          >
                            <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                          </a>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </TabsContent>
        </Tabs>
      </div>

      {/* Modal Checkout de Compras -> Financeiro */}
      <Dialog open={checkoutOpen} onOpenChange={setCheckoutOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Finalizar Compras &amp; Lançar no Financeiro</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Descrição da despesa</Label>
              <Input value={checkoutTitle} onChange={(e) => setCheckoutTitle(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Valor total da nota (R$)</Label>
              <Input type="number" step="0.01" value={checkoutAmount} onChange={(e) => setCheckoutAmount(e.target.value)} placeholder="Ex: 385.50" />
            </div>
            <div className="space-y-1.5">
              <Label>Rateio familiar</Label>
              <Select value={checkoutSplit} onValueChange={setCheckoutSplit}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="proportional">Proporcional ao salário</SelectItem>
                  <SelectItem value="equal">Dividir igualmente (50/50)</SelectItem>
                  <SelectItem value="none">Sem rateio</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCheckoutOpen(false)}>Cancelar</Button>
            <Button className="bg-emerald-600 hover:bg-emerald-700 text-white" onClick={() => checkoutMutation.mutate()} disabled={!checkoutAmount || checkoutMutation.isPending}>
              Confirmar &amp; Lançar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Editar Item da Lista de Compras */}
      <Dialog open={Boolean(editingShop)} onOpenChange={(o) => !o && setEditingShop(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Editar Item da Lista</DialogTitle></DialogHeader>
          {editingShop && (
            <div className="space-y-3">
              <div>
                <Label>Item</Label>
                <Input value={editingShop.name} onChange={(e) => setEditingShop({ ...editingShop, name: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label>Quantidade</Label>
                  <Input value={editingShop.quantity} onChange={(e) => setEditingShop({ ...editingShop, quantity: e.target.value })} />
                </div>
                <div>
                  <Label>Corredor</Label>
                  <Select value={editingShop.category} onValueChange={(v) => setEditingShop({ ...editingShop, category: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {SHOP_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{SHOP_EMOJI[c]} {c}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingShop(null)}>Cancelar</Button>
            <Button onClick={() => updateShopMutation.mutate()} className="bg-teal-600 hover:bg-teal-700 text-white">Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Definir Cardápio (com seletor de Receita salva!) */}
      <Dialog open={Boolean(mealModal)} onOpenChange={(o) => !o && setMealModal(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {mealModal
                ? `${DAYS_ORDERED.find((d) => d.idx === mealModal.day)?.name || ''} — ${mealModal.type === 'lunch' ? 'Almoço' : 'Jantar'}`
                : ''}
            </DialogTitle>
          </DialogHeader>
          {mealModal && (
            <div className="space-y-3.5">
              {recipes.length > 0 && (
                <div className="space-y-1">
                  <Label className="text-xs text-teal-700 dark:text-teal-300 font-bold">Puxar do Livro de Receitas (opcional)</Label>
                  <Select
                    value="none"
                    onValueChange={(id) => {
                      const rec = recipes.find((r) => r.id === id);
                      if (rec) {
                        setMealModal({ ...mealModal, title: rec.title, ingredients: rec.ingredients || '' });
                      }
                    }}
                  >
                    <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Escolher uma receita salva..." /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Digitar manualmente</SelectItem>
                      {recipes.map((r) => <SelectItem key={r.id} value={r.id}>📖 {r.title}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div className="space-y-1">
                <Label>Prato / Refeição</Label>
                <Input
                  value={mealModal.title}
                  onChange={(e) => setMealModal({ ...mealModal, title: e.target.value })}
                  placeholder="Ex: Frango grelhado com arroz e salada"
                />
              </div>
              <div className="space-y-1">
                <Label>Ingredientes (separados por vírgula — gera lista de compras)</Label>
                <Textarea
                  rows={2}
                  value={mealModal.ingredients}
                  onChange={(e) => setMealModal({ ...mealModal, ingredients: e.target.value })}
                  placeholder="Ex: Peito de frango, Alface, Tomate, Arroz"
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setMealModal(null)}>Cancelar</Button>
            <Button className="bg-teal-600 hover:bg-teal-700 text-white" onClick={() => saveMealMutation.mutate()}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Editar Recado */}
      <Dialog open={Boolean(editingNote)} onOpenChange={(o) => !o && setEditingNote(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Editar Recado</DialogTitle></DialogHeader>
          {editingNote && (
            <div className="space-y-3">
              <Textarea rows={3} value={editingNote.content} onChange={(e) => setEditingNote({ ...editingNote, content: e.target.value })} />
              <div className="flex items-center gap-2">
                {NOTE_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setEditingNote({ ...editingNote, color: c })}
                    className={`w-6 h-6 rounded-full border-2 cursor-pointer ${editingNote.color === c ? 'border-foreground scale-110' : 'border-black/10'}`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingNote(null)}>Cancelar</Button>
            <Button
              className="bg-teal-600 hover:bg-teal-700 text-white"
              onClick={() => editingNote && updateNoteMutation.mutate({ id: editingNote.id, payload: { content: editingNote.content, color: editingNote.color } })}
            >
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
