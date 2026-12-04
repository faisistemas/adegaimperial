import React, { useMemo, useState } from 'react';
import {
  Layers, Plus, Trash2, Edit2, Power, BarChart3, Search,
  CheckCircle2, AlertTriangle, Package, DollarSign, TrendingUp,
  Sliders, Sparkles, Copy, ArrowLeft
} from 'lucide-react';
import { useAdega } from '../../context/AdegaContext';
import {
  ComboAdjustmentRule,
  Product,
  SmartCombo,
  SmartComboChoiceGroup,
  SmartComboItemType,
  SmartComboProductItem,
} from '../../types';
import {
  SMART_COMBO_CATEGORIES,
  aggregateSmartComboReports,
  calculateComboPricingAndCost,
  computeMaxAssemblableCombos,
  getDefaultGroupSelections,
} from '../../utils/smartCombos';

type CombosSubTab = 'LISTAR' | 'FORM' | 'STATUS' | 'RELATORIOS';

const ADJUSTMENT_RULE_LABELS: Record<ComboAdjustmentRule, string> = {
  SEM_AJUSTE: 'Sem Ajuste',
  DIFERENCA_PRODUTO: 'Cobrar Diferença do Produto',
  VALOR_ADICIONAL_FIXO: 'Valor Adicional Fixo',
};

export const CombosView: React.FC = () => {
  const {
    smartCombos,
    saveSmartCombo,
    toggleSmartComboStatus,
    deleteSmartCombo,
    products,
    orders,
    devolucoesVendas,
    movimentacoesEstoque,
  } = useAdega();

  const availableProducts = useMemo(
    () => (products || []).filter((p) => p.tipoProduto !== 'COMBO' && !p.id.startsWith('combo-') && p.category !== 'SERVICOS'),
    [products]
  );

  const [activeSubTab, setActiveSubTab] = useState<CombosSubTab>('LISTAR');
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('TODAS');
  const [feedback, setFeedback] = useState<string | null>(null);

  // Estado do formulário de criação / edição
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formCategory, setFormCategory] = useState<string>(SMART_COMBO_CATEGORIES[0]);
  const [customCategory, setCustomCategory] = useState<string>('');
  const [formName, setFormName] = useState<string>('');
  const [formDescription, setFormDescription] = useState<string>('');
  const [formBasePrice, setFormBasePrice] = useState<number>(189.90);
  const [formActive, setFormActive] = useState<boolean>(true);
  const [formItems, setFormItems] = useState<SmartComboProductItem[]>([]);
  const [formGroups, setFormGroups] = useState<SmartComboChoiceGroup[]>([]);

  // Modal de seleção de produto para adicionar ao combo
  const [productPickerTarget, setProductPickerTarget] = useState<
    | { mode: 'COMBO_ITEM' }
    | { mode: 'GROUP_OPTION'; groupId: string }
    | null
  >(null);
  const [pickerSearch, setPickerSearch] = useState('');

  const showToast = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 3500);
  };

  const resetFormForCreate = () => {
    setEditingId(null);
    setFormCategory(SMART_COMBO_CATEGORIES[0]);
    setCustomCategory('');
    setFormName('');
    setFormDescription('');
    setFormBasePrice(189.90);
    setFormActive(true);
    setFormItems([]);
    setFormGroups([]);
    setActiveSubTab('FORM');
  };

  const openEditCombo = (combo: SmartCombo) => {
    setEditingId(combo.id);
    const isPreset = (SMART_COMBO_CATEGORIES as readonly string[]).includes(combo.category);
    setFormCategory(isPreset ? combo.category : '__CUSTOM__');
    setCustomCategory(isPreset ? '' : combo.category);
    setFormName(combo.name);
    setFormDescription(combo.description);
    setFormBasePrice(Number(combo.basePrice) || 0);
    setFormActive(combo.active);
    setFormItems((combo.items || []).map((it) => ({ ...it })));
    setFormGroups(
      (combo.choiceGroups || []).map((g) => ({
        ...g,
        options: (g.options || []).map((o) => ({ ...o })),
      }))
    );
    setActiveSubTab('FORM');
  };

  const handleDuplicateCombo = (combo: SmartCombo) => {
    saveSmartCombo({
      category: combo.category,
      name: `${combo.name} (Cópia)`,
      description: combo.description,
      basePrice: combo.basePrice,
      active: combo.active,
      items: (combo.items || []).map((it, idx) => ({ ...it, id: `ci-${Date.now()}-${idx}` })),
      choiceGroups: (combo.choiceGroups || []).map((g, gIdx) => ({
        ...g,
        id: `cg-${Date.now()}-${gIdx}`,
        options: (g.options || []).map((o, oIdx) => ({ ...o, id: `cgo-${Date.now()}-${gIdx}-${oIdx}` })),
      })),
    });
    showToast(`Combo "${combo.name}" duplicado com sucesso.`);
  };

  const handleSelectProductInPicker = (prod: Product) => {
    if (!productPickerTarget) return;
    if (productPickerTarget.mode === 'COMBO_ITEM') {
      const newItem: SmartComboProductItem = {
        id: `ci-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        productId: prod.id,
        productName: prod.name,
        quantity: 1,
        type: 'OBRIGATORIO',
        groupName: '',
        adjustmentRule: 'SEM_AJUSTE',
        fixedAdditionalPrice: 0,
      };
      setFormItems((prev) => [...prev, newItem]);
    } else if (productPickerTarget.mode === 'GROUP_OPTION') {
      const targetGroupId = productPickerTarget.groupId;
      setFormGroups((prev) =>
        prev.map((g) => {
          if (g.id !== targetGroupId) return g;
          if (g.options.some((o) => o.productId === prod.id)) return g;
          return {
            ...g,
            baseProductId: g.baseProductId || prod.id,
            baseProductName: g.baseProductName || prod.name,
            options: [
              ...g.options,
              {
                id: `cgo-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
                productId: prod.id,
                productName: prod.name,
                adjustmentRule: 'DIFERENCA_PRODUTO',
                fixedAdditionalPrice: 0,
              },
            ],
          };
        })
      );
    }
    setPickerSearch('');
    setProductPickerTarget(null);
  };

  const handleAddChoiceGroup = () => {
    const firstProd = availableProducts[0];
    const newGroup: SmartComboChoiceGroup = {
      id: `cg-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: `Grupo ${formGroups.length + 1}`,
      limitQty: 5,
      baseProductId: firstProd?.id,
      baseProductName: firstProd?.name,
      options: [],
    };
    setFormGroups((prev) => [...prev, newGroup]);
  };

  // Preview financeiro em tempo real enquanto cadastra/edita
  const formPricingPreview = useMemo(() => {
    const tempCombo: SmartCombo = {
      id: editingId || 'preview',
      category: formCategory === '__CUSTOM__' ? customCategory || 'Combo' : formCategory,
      name: formName || 'Novo Combo',
      description: formDescription,
      basePrice: formBasePrice,
      active: formActive,
      items: formItems,
      choiceGroups: formGroups,
      createdAt: '',
      updatedAt: '',
    };
    const defaultSel = getDefaultGroupSelections(tempCombo, products);
    return calculateComboPricingAndCost(tempCombo, products, defaultSel);
  }, [editingId, formCategory, customCategory, formName, formDescription, formBasePrice, formActive, formItems, formGroups, products]);

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = formName.trim();
    if (!trimmedName) {
      showToast('Informe o Nome do Combo.');
      return;
    }
    if (formItems.length === 0 && formGroups.length === 0) {
      showToast('Adicione pelo menos um produto ou grupo de escolha ao combo.');
      return;
    }

    const resolvedCategory =
      formCategory === '__CUSTOM__'
        ? customCategory.trim() || 'Combo Personalizado'
        : formCategory;

    saveSmartCombo({
      id: editingId || undefined,
      category: resolvedCategory,
      name: trimmedName,
      description: formDescription.trim(),
      basePrice: Math.max(0, Number(formBasePrice) || 0),
      active: formActive,
      items: formItems,
      choiceGroups: formGroups,
    });

    showToast(editingId ? `Combo "${trimmedName}" atualizado!` : `Combo "${trimmedName}" criado!`);
    setActiveSubTab('LISTAR');
  };

  const filteredCombos = useMemo(() => {
    return (smartCombos || []).filter((c) => {
      const matchesCat = categoryFilter === 'TODAS' || c.category === categoryFilter;
      const matchesSearch =
        !searchTerm.trim() ||
        c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.category.toLowerCase().includes(searchTerm.toLowerCase());
      return matchesCat && matchesSearch;
    });
  }, [smartCombos, categoryFilter, searchTerm]);

  const usedCategories = useMemo(() => {
    const set = new Set<string>(SMART_COMBO_CATEGORIES);
    smartCombos.forEach((c) => {
      if (c.category) set.add(c.category);
    });
    return Array.from(set);
  }, [smartCombos]);

  const reportMetrics = useMemo(
    () => aggregateSmartComboReports(smartCombos, orders, products, devolucoesVendas),
    [smartCombos, orders, products, devolucoesVendas]
  );

  const comboMovements = useMemo(
    () => (movimentacoesEstoque || []).filter((m) => (m.motivo || '').toLowerCase().includes('combo')).slice(0, 20),
    [movimentacoesEstoque]
  );

  const pickerFilteredProducts = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return availableProducts.filter(
      (p) => !q || p.name.toLowerCase().includes(q) || (p.barcode || '').includes(q)
    );
  }, [availableProducts, pickerSearch]);

  return (
    <div className="flex-1 overflow-y-auto bg-zinc-950 p-3 sm:p-5 md:p-6 pb-24 lg:pb-8 space-y-5">
      {/* Header + Submenus */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-zinc-800 pb-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-zinc-100 font-serif flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400">
              <Layers className="w-5 h-5" />
            </div>
            <span>Combos Inteligentes</span>
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Preço promocional manual, grupos customizáveis, adicionais automáticos e baixa individual no estoque (sem estoque próprio).
          </p>
        </div>

        {/* Submenus solicitados */}
        <div className="flex flex-wrap items-center gap-1.5 bg-zinc-900 p-1.5 rounded-2xl border border-zinc-800">
          <button
            type="button"
            onClick={() => setActiveSubTab('LISTAR')}
            className={`px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeSubTab === 'LISTAR'
                ? 'bg-amber-500 text-zinc-950 shadow'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800'
            }`}
          >
            Listar Combos ({smartCombos.length})
          </button>
          <button
            type="button"
            onClick={resetFormForCreate}
            className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1 transition-all cursor-pointer ${
              activeSubTab === 'FORM' && !editingId
                ? 'bg-amber-500 text-zinc-950 shadow'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Novo Combo</span>
          </button>
          {activeSubTab === 'FORM' && editingId && (
            <span className="px-3 py-2 rounded-xl text-xs font-bold bg-amber-500 text-zinc-950 shadow">
              Editar Combo
            </span>
          )}
          <button
            type="button"
            onClick={() => setActiveSubTab('STATUS')}
            className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1 transition-all cursor-pointer ${
              activeSubTab === 'STATUS'
                ? 'bg-amber-500 text-zinc-950 shadow'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800'
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            <span>Ativar/Inativar Combo</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('RELATORIOS')}
            className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1 transition-all cursor-pointer ${
              activeSubTab === 'RELATORIOS'
                ? 'bg-amber-500 text-zinc-950 shadow'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Relatórios de Combos</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* SUBMENU 1: LISTAR COMBOS */}
      {activeSubTab === 'LISTAR' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar combo por nome, descrição ou categoria..."
                className="w-full pl-9 pr-3 py-2 bg-zinc-900 border border-zinc-800 rounded-xl text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setCategoryFilter('TODAS')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap ${
                  categoryFilter === 'TODAS'
                    ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                    : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Todas
              </button>
              {usedCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap ${
                    categoryFilter === cat
                      ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                      : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {filteredCombos.length === 0 ? (
            <div className="bg-zinc-900/60 border border-dashed border-zinc-800 rounded-2xl p-10 text-center space-y-3">
              <Layers className="w-10 h-10 text-zinc-700 mx-auto" />
              <p className="text-sm font-semibold text-zinc-300">Nenhum combo inteligente cadastrado ainda.</p>
              <p className="text-xs text-zinc-500 max-w-md mx-auto">
                Crie combos promocionais com preço base manual, itens obrigatórios, grupos de escolha (Energéticos, Gelos, etc.) e regras de cobrança de diferença.
              </p>
              <button
                type="button"
                onClick={resetFormForCreate}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Criar Primeiro Combo</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredCombos.map((combo) => {
                const defaultSel = getDefaultGroupSelections(combo, products);
                const pricing = calculateComboPricingAndCost(combo, products, defaultSel);
                const maxPossible = computeMaxAssemblableCombos(combo, products);

                return (
                  <div
                    key={combo.id}
                    className={`bg-zinc-900/90 border rounded-2xl p-4 flex flex-col justify-between gap-3 transition-all ${
                      combo.active ? 'border-zinc-800 hover:border-amber-500/40' : 'border-zinc-800/50 opacity-65'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-purple-500/15 text-purple-300 border border-purple-500/30">
                            {combo.category}
                          </span>
                          <h3 className="font-bold text-base text-zinc-100 mt-1.5">{combo.name}</h3>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            combo.active
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              : 'bg-zinc-800 text-zinc-400 border-zinc-700'
                          }`}
                        >
                          {combo.active ? 'ATIVO' : 'INATIVO'}
                        </span>
                      </div>

                      {combo.description && (
                        <p className="text-xs text-zinc-400 whitespace-pre-line leading-relaxed bg-zinc-950/60 p-2.5 rounded-xl border border-zinc-800/70">
                          {combo.description}
                        </p>
                      )}

                      {/* Resumo dos vínculos */}
                      <div className="space-y-1.5 text-xs">
                        {(combo.items || []).map((it) => (
                          <div key={it.id} className="flex items-center justify-between text-zinc-300">
                            <span className="truncate">
                              • {it.quantity}x {it.productName}
                            </span>
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                                it.type === 'OBRIGATORIO'
                                  ? 'bg-amber-500/15 text-amber-300'
                                  : 'bg-cyan-500/15 text-cyan-300'
                              }`}
                            >
                              {it.type === 'OBRIGATORIO' ? 'Obrigatório' : `Opcional${it.groupName ? ` (${it.groupName})` : ''}`}
                            </span>
                          </div>
                        ))}
                        {(combo.choiceGroups || []).map((g) => (
                          <div key={g.id} className="flex items-center justify-between text-cyan-300">
                            <span className="truncate">
                              • Grupo {g.name} (Escolha {g.limitQty} un)
                            </span>
                            <span className="text-[10px] text-zinc-400">{g.options.length} opções</span>
                          </div>
                        ))}
                      </div>

                      {/* Custos, Markup e Preço Base */}
                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-zinc-800 text-xs">
                        <div className="p-2 rounded-xl bg-zinc-950 border border-zinc-800/80">
                          <span className="text-[10px] text-zinc-500 block">Preço Base (Oficial)</span>
                          <span className="font-mono font-bold text-sm text-emerald-400">
                            R$ {(combo.basePrice || 0).toFixed(2)}
                          </span>
                          {pricing.customerSavings > 0 && (
                            <span className="text-[10px] text-zinc-500 block">
                              Avulso: R$ {pricing.individualRetailTotal.toFixed(2)} (-R$ {pricing.customerSavings.toFixed(2)})
                            </span>
                          )}
                        </div>
                        <div className="p-2 rounded-xl bg-zinc-950 border border-zinc-800/80">
                          <span className="text-[10px] text-zinc-500 block">Custo / Lucro / Markup</span>
                          <span className="font-mono font-semibold text-zinc-200 block">
                            Custo: R$ {pricing.totalCost.toFixed(2)}
                          </span>
                          <span className="font-mono text-[11px] text-amber-300">
                            Lucro R$ {pricing.grossProfit.toFixed(2)} ({pricing.marginPercent}% | MK {pricing.markupPercent}%)
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[11px] px-1">
                        <span className="text-zinc-500">Montagem pelo estoque atual:</span>
                        <span className={`font-mono font-bold ${maxPossible > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {maxPossible > 0 ? `${maxPossible} combo(s) disponíveis` : 'Sem estoque nos insumos'}
                        </span>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditCombo(combo)}
                          className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-zinc-200 flex items-center gap-1 cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5 text-amber-400" />
                          <span>Editar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleSmartComboStatus(combo.id)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1 cursor-pointer ${
                            combo.active
                              ? 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:text-amber-300'
                              : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                          }`}
                        >
                          <Power className="w-3.5 h-3.5" />
                          <span>{combo.active ? 'Inativar' : 'Ativar'}</span>
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDuplicateCombo(combo)}
                          title="Duplicar combo"
                          className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteSmartCombo(combo.id)}
                          title="Excluir combo"
                          className="p-1.5 rounded-lg bg-zinc-800 hover:bg-rose-500/20 text-zinc-400 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUBMENU 2: NOVO / EDITAR COMBO */}
      {activeSubTab === 'FORM' && (
        <form onSubmit={handleSaveForm} className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-8 space-y-5">
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  <h2 className="font-bold text-sm text-zinc-100">
                    {editingId ? 'Editar Combo Inteligente' : 'Cadastro de Novo Combo Inteligente'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSubTab('LISTAR')}
                  className="text-xs text-zinc-400 hover:text-zinc-200 flex items-center gap-1 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Voltar</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-medium text-zinc-400 block mb-1">Categoria do Combo</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-amber-500"
                  >
                    {SMART_COMBO_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                    <option value="__CUSTOM__">Outra Categoria...</option>
                  </select>
                  {formCategory === '__CUSTOM__' && (
                    <input
                      type="text"
                      value={customCategory}
                      onChange={(e) => setCustomCategory(e.target.value)}
                      placeholder="Digite o nome da categoria"
                      className="mt-2 w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-amber-500"
                    />
                  )}
                </div>

                <div>
                  <label className="text-xs font-medium text-zinc-400 block mb-1">Nome do Combo *</label>
                  <input
                    type="text"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="Ex: Combo Bombay, Combo Jack Daniels..."
                    required
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-zinc-400 block mb-1">
                  Descrição do Combo (exibida para vendedor e cliente)
                </label>
                <textarea
                  rows={3}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Ex: 1 Gin Bombay + 5 Energéticos e 5 Gelos saborizados à escolha"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                <div>
                  <label className="text-xs font-medium text-amber-300 block mb-1">
                    Preço Base do Combo (R$) — Valor Oficial Promocional
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={formBasePrice}
                    onChange={(e) => setFormBasePrice(parseFloat(e.target.value) || 0)}
                    className="w-full bg-zinc-950 border border-amber-500/40 rounded-xl px-3 py-2 text-sm font-mono font-bold text-emerald-400 focus:outline-none focus:border-amber-400"
                  />
                  <span className="text-[10px] text-zinc-500 block mt-1">
                    Este valor nunca é recalculado automaticamente pela soma dos produtos avulsos.
                  </span>
                </div>

                <label className="flex items-center gap-2 p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formActive}
                    onChange={(e) => setFormActive(e.target.checked)}
                    className="accent-emerald-500"
                  />
                  <span className="text-xs font-semibold text-zinc-200">
                    Combo Ativo para vendas no PDV
                  </span>
                </label>
              </div>
            </div>

            {/* PRODUTOS VINCULADOS AO COMBO */}
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                <div>
                  <h3 className="font-bold text-sm text-zinc-100 flex items-center gap-2">
                    <Package className="w-4 h-4 text-emerald-400" />
                    <span>Produtos do Combo (Obrigatórios & Opcionais)</span>
                  </h3>
                  <p className="text-[11px] text-zinc-500">
                    Todos os itens serão baixados individualmente do estoque. O combo não possui estoque próprio.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setProductPickerTarget({ mode: 'COMBO_ITEM' })}
                  className="px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Adicionar Produto</span>
                </button>
              </div>

              {formItems.length === 0 ? (
                <p className="text-xs text-zinc-500 text-center py-4">
                  Nenhum produto vinculado diretamente ainda. Clique em &quot;Adicionar Produto&quot; acima.
                </p>
              ) : (
                <div className="space-y-3">
                  {formItems.map((item) => {
                    const linkedProd = products.find((p) => p.id === item.productId);
                    return (
                      <div
                        key={item.id}
                        className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end"
                      >
                        <div className="md:col-span-4">
                          <span className="text-[10px] text-zinc-500 block">Produto</span>
                          <div className="text-xs font-bold text-zinc-100 truncate">{item.productName}</div>
                          <span className="text-[10px] font-mono text-zinc-400">
                            Venda: R$ {(linkedProd?.price ?? 0).toFixed(2)} | Custo: R$ {(linkedProd?.costPrice ?? 0).toFixed(2)} | Estoque: {linkedProd?.stockUnits ?? 0} un
                          </span>
                        </div>

                        <div className="md:col-span-2">
                          <label className="text-[10px] text-zinc-400 block mb-1">Quantidade</label>
                          <input
                            type="number"
                            min={1}
                            value={item.quantity}
                            onChange={(e) =>
                              setFormItems((prev) =>
                                prev.map((it) =>
                                  it.id === item.id ? { ...it, quantity: Math.max(1, Number(e.target.value) || 1) } : it
                                )
                              )
                            }
                            className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1.5 text-xs text-zinc-100 font-mono"
                          />
                        </div>

                        <div className="md:col-span-2">
                          <label className="text-[10px] text-zinc-400 block mb-1">Tipo</label>
                          <select
                            value={item.type}
                            onChange={(e) =>
                              setFormItems((prev) =>
                                prev.map((it) =>
                                  it.id === item.id ? { ...it, type: e.target.value as SmartComboItemType } : it
                                )
                              )
                            }
                            className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1.5 text-xs text-zinc-100"
                          >
                            <option value="OBRIGATORIO">Obrigatório</option>
                            <option value="OPCIONAL">Opcional</option>
                          </select>
                        </div>

                        <div className="md:col-span-3">
                          <label className="text-[10px] text-zinc-400 block mb-1">Grupo (ex: Energéticos)</label>
                          <input
                            type="text"
                            value={item.groupName || ''}
                            onChange={(e) =>
                              setFormItems((prev) =>
                                prev.map((it) => (it.id === item.id ? { ...it, groupName: e.target.value } : it))
                              )
                            }
                            placeholder="Opcional: nome do grupo"
                            className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1.5 text-xs text-zinc-100"
                          />
                        </div>

                        <div className="md:col-span-1 flex justify-end">
                          <button
                            type="button"
                            onClick={() => setFormItems((prev) => prev.filter((it) => it.id !== item.id))}
                            className="p-2 rounded-lg bg-zinc-900 hover:bg-rose-500/20 text-zinc-400 hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        {item.type === 'OPCIONAL' && (
                          <div className="md:col-span-12 pt-2 border-t border-zinc-800/80 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label className="text-[10px] text-cyan-400 block mb-1">Regra de Ajuste na Troca</label>
                              <select
                                value={item.adjustmentRule || 'DIFERENCA_PRODUTO'}
                                onChange={(e) =>
                                  setFormItems((prev) =>
                                    prev.map((it) =>
                                      it.id === item.id
                                        ? { ...it, adjustmentRule: e.target.value as ComboAdjustmentRule }
                                        : it
                                    )
                                  )
                                }
                                className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1.5 text-xs text-zinc-100"
                              >
                                <option value="SEM_AJUSTE">Sem Ajuste</option>
                                <option value="DIFERENCA_PRODUTO">Cobrar Diferença do Produto</option>
                                <option value="VALOR_ADICIONAL_FIXO">Valor Adicional Fixo</option>
                              </select>
                            </div>
                            {item.adjustmentRule === 'VALOR_ADICIONAL_FIXO' && (
                              <div>
                                <label className="text-[10px] text-amber-300 block mb-1">Valor Adicional Fixo (R$)</label>
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  value={item.fixedAdditionalPrice || 0}
                                  onChange={(e) =>
                                    setFormItems((prev) =>
                                      prev.map((it) =>
                                        it.id === item.id
                                          ? { ...it, fixedAdditionalPrice: parseFloat(e.target.value) || 0 }
                                          : it
                                      )
                                    )
                                  }
                                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1.5 text-xs text-zinc-100 font-mono"
                                />
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* GRUPOS DE ESCOLHA CUSTOMIZÁVEIS */}
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                <div>
                  <h3 className="font-bold text-sm text-zinc-100 flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-cyan-400" />
                    <span>Grupos de Escolha (ex: Energéticos, Gelos, Copos)</span>
                  </h3>
                  <p className="text-[11px] text-zinc-500">
                    Defina grupos com limite de unidades (ex: 5 unidades) e configure cobrança automática de diferença ou adicional fixo.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddChoiceGroup}
                  className="px-3 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-300 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Adicionar Grupo</span>
                </button>
              </div>

              {formGroups.length === 0 ? (
                <p className="text-xs text-zinc-500 text-center py-4">
                  Nenhum grupo de escolha adicionado. Crie grupos como &quot;Energéticos (Limite: 5)&quot; ou &quot;Gelos (Limite: 5)&quot;.
                </p>
              ) : (
                <div className="space-y-4">
                  {formGroups.map((group) => (
                    <div key={group.id} className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                        <div className="sm:col-span-5">
                          <label className="text-[10px] text-zinc-400 block mb-1">Nome do Grupo</label>
                          <input
                            type="text"
                            value={group.name}
                            onChange={(e) =>
                              setFormGroups((prev) =>
                                prev.map((g) => (g.id === group.id ? { ...g, name: e.target.value } : g))
                              )
                            }
                            placeholder="Ex: Energéticos, Gelos..."
                            className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="text-[10px] text-zinc-400 block mb-1">Limite (unid.)</label>
                          <input
                            type="number"
                            min={1}
                            value={group.limitQty}
                            onChange={(e) =>
                              setFormGroups((prev) =>
                                prev.map((g) =>
                                  g.id === group.id ? { ...g, limitQty: Math.max(1, Number(e.target.value) || 1) } : g
                                )
                              )
                            }
                            className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 font-mono"
                          />
                        </div>

                        <div className="sm:col-span-4">
                          <label className="text-[10px] text-zinc-400 block mb-1">Produto Base p/ Diferença</label>
                          <select
                            value={group.baseProductId || ''}
                            onChange={(e) => {
                              const p = products.find((prod) => prod.id === e.target.value);
                              setFormGroups((prev) =>
                                prev.map((g) =>
                                  g.id === group.id
                                    ? { ...g, baseProductId: p?.id, baseProductName: p?.name }
                                    : g
                                )
                              );
                            }}
                            className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100"
                          >
                            <option value="">-- Selecione o produto base --</option>
                            {availableProducts.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} (R$ {(p.price || 0).toFixed(2)})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="sm:col-span-1 flex justify-end">
                          <button
                            type="button"
                            onClick={() => setFormGroups((prev) => prev.filter((g) => g.id !== group.id))}
                            className="p-2 rounded-lg bg-zinc-900 hover:bg-rose-500/20 text-zinc-400 hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="space-y-2 pt-2 border-t border-zinc-800/80">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-zinc-300">Produtos disponíveis no grupo:</span>
                          <button
                            type="button"
                            onClick={() => setProductPickerTarget({ mode: 'GROUP_OPTION', groupId: group.id })}
                            className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs text-amber-300 font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Vincular Opção</span>
                          </button>
                        </div>

                        {group.options.length === 0 ? (
                          <p className="text-[11px] text-zinc-500 italic">Nenhum produto vinculado neste grupo ainda.</p>
                        ) : (
                          group.options.map((opt) => {
                            const optProd = products.find((p) => p.id === opt.productId);
                            const baseProd = products.find((p) => p.id === group.baseProductId);
                            const diff =
                              opt.adjustmentRule === 'DIFERENCA_PRODUTO' && optProd && baseProd
                                ? Math.max(0, (optProd.price || 0) - (baseProd.price || 0))
                                : opt.adjustmentRule === 'VALOR_ADICIONAL_FIXO'
                                ? Number(opt.fixedAdditionalPrice || 0)
                                : 0;

                            return (
                              <div
                                key={opt.id}
                                className="p-2.5 rounded-lg bg-zinc-900/80 border border-zinc-800 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                              >
                                <div className="sm:col-span-4">
                                  <div className="text-xs font-semibold text-zinc-100 truncate">{opt.productName}</div>
                                  <span className="text-[10px] font-mono text-zinc-400">
                                    Venda R$ {(optProd?.price ?? 0).toFixed(2)} | Adicional: +R$ {diff.toFixed(2)}/un
                                  </span>
                                </div>
                                <div className="sm:col-span-4">
                                  <select
                                    value={opt.adjustmentRule}
                                    onChange={(e) =>
                                      setFormGroups((prev) =>
                                        prev.map((g) =>
                                          g.id === group.id
                                            ? {
                                                ...g,
                                                options: g.options.map((o) =>
                                                  o.id === opt.id
                                                    ? { ...o, adjustmentRule: e.target.value as ComboAdjustmentRule }
                                                    : o
                                                ),
                                              }
                                            : g
                                        )
                                      )
                                    }
                                    className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2 py-1 text-[11px] text-zinc-100"
                                  >
                                    {Object.entries(ADJUSTMENT_RULE_LABELS).map(([k, label]) => (
                                      <option key={k} value={k}>
                                        {label}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div className="sm:col-span-3">
                                  {opt.adjustmentRule === 'VALOR_ADICIONAL_FIXO' ? (
                                    <input
                                      type="number"
                                      step="0.01"
                                      min="0"
                                      value={opt.fixedAdditionalPrice || 0}
                                      onChange={(e) =>
                                        setFormGroups((prev) =>
                                          prev.map((g) =>
                                            g.id === group.id
                                              ? {
                                                  ...g,
                                                  options: g.options.map((o) =>
                                                    o.id === opt.id
                                                      ? { ...o, fixedAdditionalPrice: parseFloat(e.target.value) || 0 }
                                                      : o
                                                  ),
                                                }
                                              : g
                                          )
                                        )
                                      }
                                      placeholder="R$ fixo"
                                      className="w-full bg-zinc-950 border border-amber-500/40 rounded-lg px-2 py-1 text-xs font-mono text-amber-300"
                                    />
                                  ) : (
                                    <span className="text-[10px] text-zinc-500 block">
                                      {opt.adjustmentRule === 'DIFERENCA_PRODUTO'
                                        ? 'Calcula diferença automática'
                                        : 'Sem cobrança extra'}
                                    </span>
                                  )}
                                </div>
                                <div className="sm:col-span-1 flex justify-end">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setFormGroups((prev) =>
                                        prev.map((g) =>
                                          g.id === group.id
                                            ? { ...g, options: g.options.filter((o) => o.id !== opt.id) }
                                            : g
                                        )
                                      )
                                    }
                                    className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-400 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* PAINEL LATERAL: CUSTOS, MARKUP E SALVAR */}
          <div className="xl:col-span-4 space-y-4">
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4 sticky top-4">
              <div className="flex items-center gap-2 border-b border-zinc-800 pb-3">
                <DollarSign className="w-4 h-4 text-emerald-400" />
                <h3 className="font-bold text-sm text-zinc-100">Custos & Lucratividade (Tempo Real)</h3>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between p-2.5 rounded-xl bg-zinc-950 border border-zinc-800">
                  <span className="text-zinc-400">Preço Base do Combo:</span>
                  <span className="font-mono font-bold text-emerald-400">R$ {formPricingPreview.basePrice.toFixed(2)}</span>
                </div>
                <div className="flex justify-between p-2.5 rounded-xl bg-zinc-950 border border-zinc-800">
                  <span className="text-zinc-400">Soma Avulsa dos Produtos:</span>
                  <span className="font-mono text-zinc-300">R$ {formPricingPreview.individualRetailTotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between p-2.5 rounded-xl bg-zinc-950 border border-zinc-800">
                  <span className="text-zinc-400">Economia do Cliente:</span>
                  <span className="font-mono font-semibold text-cyan-400">R$ {formPricingPreview.customerSavings.toFixed(2)}</span>
                </div>
                <div className="flex justify-between p-2.5 rounded-xl bg-zinc-950 border border-zinc-800">
                  <span className="text-zinc-400">Custo Total dos Produtos:</span>
                  <span className="font-mono font-bold text-rose-300">R$ {formPricingPreview.totalCost.toFixed(2)}</span>
                </div>
                <div className="flex justify-between p-2.5 rounded-xl bg-zinc-950 border border-zinc-800">
                  <span className="text-zinc-400">Lucro Bruto Estimado:</span>
                  <span
                    className={`font-mono font-bold ${
                      formPricingPreview.grossProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    R$ {formPricingPreview.grossProfit.toFixed(2)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-center">
                    <span className="text-[10px] text-zinc-500 block">Markup</span>
                    <span className="font-mono font-bold text-amber-300">{formPricingPreview.markupPercent.toFixed(1)}%</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-center">
                    <span className="text-[10px] text-zinc-500 block">Margem de Lucro</span>
                    <span className="font-mono font-bold text-emerald-300">{formPricingPreview.marginPercent.toFixed(1)}%</span>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-sm shadow-lg shadow-amber-500/20 cursor-pointer"
              >
                {editingId ? 'Salvar Alterações do Combo' : 'Cadastrar Combo Inteligente'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* SUBMENU 3: ATIVAR / INATIVAR COMBO */}
      {activeSubTab === 'STATUS' && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-zinc-800 flex items-center justify-between">
            <h2 className="font-bold text-sm text-zinc-100">Ativar ou Inativar Combos no PDV</h2>
            <span className="text-xs text-zinc-400">
              Ativos: {smartCombos.filter((c) => c.active).length} / {smartCombos.length}
            </span>
          </div>
          {smartCombos.length === 0 ? (
            <p className="p-8 text-center text-xs text-zinc-500">Nenhum combo cadastrado para gerenciar.</p>
          ) : (
            <div className="divide-y divide-zinc-800">
              {smartCombos.map((combo) => (
                <div key={combo.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-zinc-100">{combo.name}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-zinc-800 text-zinc-300">{combo.category}</span>
                    </div>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Preço Base: R$ {combo.basePrice.toFixed(2)} • {combo.items.length} item(ns) • {combo.choiceGroups.length} grupo(s)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleSmartComboStatus(combo.id)}
                    className={`px-4 py-2 rounded-xl text-xs font-bold border cursor-pointer transition-all ${
                      combo.active
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-rose-500/15 hover:border-rose-500/40 hover:text-rose-300'
                        : 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:bg-emerald-500/15 hover:text-emerald-300'
                    }`}
                  >
                    {combo.active ? 'Ativo — Clique para Inativar' : 'Inativo — Clique para Ativar'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUBMENU 4: RELATÓRIOS DE COMBOS */}
      {activeSubTab === 'RELATORIOS' && (
        <div className="space-y-5">
          {/* Cards de KPI */}
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
              <span className="text-[11px] text-zinc-400 block">Combos Vendidos</span>
              <span className="text-xl font-bold font-mono text-zinc-100">{reportMetrics.totalCombosSold}</span>
            </div>
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
              <span className="text-[11px] text-zinc-400 block">Faturamento Total</span>
              <span className="text-xl font-bold font-mono text-emerald-400">
                R$ {reportMetrics.totalRevenue.toFixed(2)}
              </span>
            </div>
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
              <span className="text-[11px] text-zinc-400 block">Custo Real Insumos</span>
              <span className="text-xl font-bold font-mono text-rose-300">
                R$ {reportMetrics.totalCost.toFixed(2)}
              </span>
            </div>
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
              <span className="text-[11px] text-zinc-400 block">Lucro Bruto Combos</span>
              <span className="text-xl font-bold font-mono text-amber-400">
                R$ {reportMetrics.totalProfit.toFixed(2)}
              </span>
            </div>
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
              <span className="text-[11px] text-zinc-400 block">Adicionais Vendidos</span>
              <span className="text-xl font-bold font-mono text-cyan-400">
                R$ {reportMetrics.totalAdjustmentsSold.toFixed(2)}
              </span>
            </div>
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
              <span className="text-[11px] text-zinc-400 block">Extras Vendidos</span>
              <span className="text-xl font-bold font-mono text-purple-300">
                R$ {reportMetrics.totalExtrasSold.toFixed(2)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Combos mais vendidos + Faturamento e Lucro */}
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
              <h3 className="font-bold text-sm text-zinc-100 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-amber-400" />
                <span>Desempenho e Ranking por Combo</span>
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-zinc-800 text-zinc-400">
                    <tr>
                      <th className="py-2">Combo</th>
                      <th className="py-2 text-right">Qtd</th>
                      <th className="py-2 text-right">Adic.</th>
                      <th className="py-2 text-right">Extras</th>
                      <th className="py-2 text-right">Faturamento</th>
                      <th className="py-2 text-right">Lucro</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/80">
                    {reportMetrics.byCombo.map((row) => (
                      <tr key={row.comboId}>
                        <td className="py-2">
                          <div className="font-semibold text-zinc-100">{row.comboName}</div>
                          <div className="text-[10px] text-zinc-500">{row.category}</div>
                        </td>
                        <td className="py-2 text-right font-mono font-bold text-zinc-200">{row.quantitySold}</td>
                        <td className="py-2 text-right font-mono text-cyan-300">R$ {row.adjustmentsTotal.toFixed(2)}</td>
                        <td className="py-2 text-right font-mono text-purple-300">R$ {row.extrasTotal.toFixed(2)}</td>
                        <td className="py-2 text-right font-mono font-semibold text-emerald-400">R$ {row.revenue.toFixed(2)}</td>
                        <td className="py-2 text-right font-mono font-bold text-amber-300">R$ {row.profit.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Produtos mais utilizados e Consumo de estoque */}
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
              <h3 className="font-bold text-sm text-zinc-100 flex items-center gap-2">
                <Package className="w-4 h-4 text-emerald-400" />
                <span>Produtos Mais Utilizados & Consumo de Estoque em Combos</span>
              </h3>
              {reportMetrics.topProductsUsed.length === 0 ? (
                <p className="text-xs text-zinc-500 py-6 text-center">
                  Nenhuma venda de combo registrada ainda para computar consumo de estoque.
                </p>
              ) : (
                <div className="space-y-2">
                  {reportMetrics.topProductsUsed.map((u) => (
                    <div
                      key={u.productId}
                      className="p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-semibold text-zinc-100">{u.productName}</div>
                        <div className="text-[10px] text-zinc-500">Papel: {u.roleBreakdown}</div>
                      </div>
                      <span className="font-mono font-bold text-amber-300">-{u.unitsConsumed} un baixadas</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Movimentações no histórico de estoque geradas por combos */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
            <h3 className="font-bold text-sm text-zinc-100">Histórico de Estoque Gerado por Combos (Kardex)</h3>
            {comboMovements.length === 0 ? (
              <p className="text-xs text-zinc-500 py-4">Nenhuma baixa de combo registrada no Kardex ainda.</p>
            ) : (
              <div className="divide-y divide-zinc-800 text-xs">
                {comboMovements.map((m) => (
                  <div key={m.id} className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <div>
                      <span className="font-semibold text-zinc-100">{m.produtoNome}</span>
                      <span className="text-zinc-500 ml-2 text-[11px]">{m.motivo}</span>
                    </div>
                    <div className="font-mono text-[11px] text-zinc-300">
                      <span className={m.quantidade < 0 ? 'text-rose-400 font-bold' : 'text-emerald-400 font-bold'}>
                        {m.quantidade > 0 ? `+${m.quantidade}` : m.quantidade} un
                      </span>
                      <span className="text-zinc-500 ml-2">
                        ({m.saldoAnterior} → {m.saldoPosterior}) • {m.dataHora}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL SELETOR DE PRODUTOS PARA O COMBO */}
      {productPickerTarget && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-zinc-800 flex items-center justify-between bg-zinc-950">
              <h3 className="font-bold text-sm text-zinc-100">Selecionar Produto Cadastrado no Sistema</h3>
              <button
                type="button"
                onClick={() => setProductPickerTarget(null)}
                className="text-xs text-zinc-400 hover:text-white px-2 py-1"
              >
                Fechar
              </button>
            </div>
            <div className="p-3 border-b border-zinc-800">
              <div className="relative">
                <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  autoFocus
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                  placeholder="Filtrar produto por nome ou código de barras..."
                  className="w-full pl-9 pr-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-zinc-100"
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {pickerFilteredProducts.length === 0 ? (
                <p className="text-xs text-zinc-500 text-center py-8">Nenhum produto encontrado.</p>
              ) : (
                pickerFilteredProducts.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelectProductInPicker(p)}
                    className="w-full text-left p-3 rounded-xl bg-zinc-950 hover:bg-zinc-800/80 border border-zinc-800 flex items-center justify-between gap-3 cursor-pointer transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-xs text-zinc-100 truncate">{p.name}</div>
                      <div className="text-[10px] text-zinc-500 font-mono">
                        Estoque: {p.stockUnits} un | Custo: R$ {(p.costPrice || 0).toFixed(2)} | Venda: R$ {(p.price || 0).toFixed(2)}
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300 text-xs font-bold shrink-0">
                      Selecionar
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
