import React, { useEffect, useMemo, useState } from 'react';
import {
  X, Layers, Plus, Minus, AlertTriangle, CheckCircle2,
  Search, Package, Sparkles, DollarSign
} from 'lucide-react';
import { Product, SmartCombo } from '../../types';
import {
  ExtraComboProductInput,
  GroupOptionSelectionMap,
  OptionalItemSwapMap,
  calculateComboPricingAndCost,
  computeOptionAdditionalPerUnit,
  getDefaultGroupSelections,
  validateComboStock,
} from '../../utils/smartCombos';

interface SmartComboSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  combo: SmartCombo | null;
  products: Product[];
  alreadyReservedUnits: Map<string, number>;
  onConfirmAddCombo: (payload: {
    combo: SmartCombo;
    quantity: number;
    pricing: ReturnType<typeof calculateComboPricingAndCost>;
  }) => void;
}

export const SmartComboSelectorModal: React.FC<SmartComboSelectorModalProps> = ({
  isOpen,
  onClose,
  combo,
  products,
  alreadyReservedUnits,
  onConfirmAddCombo,
}) => {
  const [groupSelections, setGroupSelections] = useState<GroupOptionSelectionMap>({});
  const [optionalSwaps, setOptionalSwaps] = useState<OptionalItemSwapMap>({});
  const [extras, setExtras] = useState<ExtraComboProductInput[]>([]);
  const [comboQty, setComboQty] = useState<number>(1);
  const [extraSearch, setExtraSearch] = useState('');
  const [showExtraPicker, setShowExtraPicker] = useState(false);

  useEffect(() => {
    if (isOpen && combo) {
      setGroupSelections(getDefaultGroupSelections(combo, products));
      setOptionalSwaps({});
      setExtras([]);
      setComboQty(1);
      setExtraSearch('');
      setShowExtraPicker(false);
    }
  }, [isOpen, combo]);

  const prodById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const pricing = useMemo(() => {
    if (!combo) return null;
    return calculateComboPricingAndCost(combo, products, groupSelections, optionalSwaps, extras);
  }, [combo, products, groupSelections, optionalSwaps, extras]);

  const stockValidation = useMemo(() => {
    if (!combo || !pricing) return { valid: true, message: '', missing: [] };
    return validateComboStock(comboQty, pricing.chosenComponents, products, alreadyReservedUnits);
  }, [combo, pricing, comboQty, products, alreadyReservedUnits]);

  // Verifica se todos os grupos com limite > 0 foram preenchidos exatamente ou dentro do limite
  const incompleteGroups = useMemo(() => {
    if (!combo) return [];
    return (combo.choiceGroups || []).filter((g) => {
      if (!g.options || g.options.length === 0) return false;
      const sel: Record<string, number> = groupSelections[g.id] || {};
      const sum = Object.values(sel).reduce((acc: number, q: number) => acc + (Number(q) || 0), 0);
      return sum !== g.limitQty;
    });
  }, [combo, groupSelections]);

  const availableExtraProducts = useMemo(() => {
    const q = extraSearch.trim().toLowerCase();
    return products
      .filter((p) => p.tipoProduto !== 'COMBO' && !p.id.startsWith('combo-') && p.category !== 'SERVICOS')
      .filter((p) => !q || p.name.toLowerCase().includes(q) || (p.barcode || '').includes(q));
  }, [products, extraSearch]);

  if (!isOpen || !combo || !pricing) return null;

  const handleAdjustGroupOption = (groupId: string, productId: string, delta: number, limitQty: number) => {
    setGroupSelections((prev) => {
      const groupMap: Record<string, number> = { ...(prev[groupId] || {}) };
      const currentTotal = Object.values(groupMap).reduce((acc: number, n: number) => acc + (Number(n) || 0), 0);
      const currentVal = Number(groupMap[productId]) || 0;
      const nextVal = Math.max(0, currentVal + delta);

      if (delta > 0 && currentTotal >= limitQty) {
        return prev;
      }
      if (nextVal === 0) {
        delete groupMap[productId];
      } else {
        groupMap[productId] = nextVal;
      }
      return { ...prev, [groupId]: groupMap };
    });
  };

  const handleAddExtraProduct = (productId: string) => {
    setExtras((prev) => {
      const idx = prev.findIndex((e) => e.productId === productId);
      if (idx > -1) {
        return prev.map((e, i) => (i === idx ? { ...e, quantity: e.quantity + 1 } : e));
      }
      return [...prev, { productId, quantity: 1 }];
    });
  };

  const handleAdjustExtraQty = (productId: string, delta: number) => {
    setExtras((prev) =>
      prev
        .map((e) => (e.productId === productId ? { ...e, quantity: e.quantity + delta } : e))
        .filter((e) => e.quantity > 0)
    );
  };

  const canConfirm = stockValidation.valid && incompleteGroups.length === 0;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl max-w-3xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-800 bg-zinc-950 flex items-start justify-between gap-3 shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/30">
                {combo.category}
              </span>
              <span className="text-[10px] font-mono text-emerald-400 font-bold">
                Preço Base: R$ {combo.basePrice.toFixed(2)}
              </span>
            </div>
            <h2 className="text-lg font-bold text-zinc-100 font-serif mt-1">{combo.name}</h2>
            {combo.description && (
              <p className="text-xs text-zinc-400 mt-0.5 whitespace-pre-line">{combo.description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* Itens Inclusos (Obrigatórios e Opcionais) */}
          {(combo.items || []).length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                Itens Inclusos no Combo
              </h3>
              <div className="space-y-2">
                {combo.items.map((item) => {
                  const baseProd = prodById.get(item.productId);
                  const chosenId = item.type === 'OPCIONAL' ? (optionalSwaps[item.id] || item.productId) : item.productId;
                  const chosenProd = prodById.get(chosenId) || baseProd;
                  const candidates =
                    item.type === 'OPCIONAL'
                      ? products.filter(
                          (p) =>
                            p.tipoProduto !== 'COMBO' &&
                            !p.id.startsWith('combo-') &&
                            p.category !== 'SERVICOS' &&
                            (!item.groupName ||
                              p.id === item.productId ||
                              p.name.toLowerCase().includes(item.groupName.toLowerCase()) ||
                              (p.category || '').toLowerCase().includes(item.groupName.toLowerCase()) ||
                              (p.subcategory || '').toLowerCase().includes(item.groupName.toLowerCase()))
                        )
                      : [];
                  const additional =
                    item.type === 'OPCIONAL' && chosenId !== item.productId
                      ? computeOptionAdditionalPerUnit(
                          chosenProd,
                          baseProd,
                          item.adjustmentRule || 'DIFERENCA_PRODUTO',
                          item.fixedAdditionalPrice
                        )
                      : 0;

                  return (
                    <div
                      key={item.id}
                      className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                          <span className="text-xs font-bold text-zinc-100">
                            {item.quantity}x {chosenProd?.name || item.productName}
                          </span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300">
                            {item.type === 'OBRIGATORIO' ? 'Obrigatório' : 'Opcional / Trocável'}
                          </span>
                        </div>
                        <span className="text-[10px] text-zinc-500 font-mono ml-6 block">
                          Estoque disponível: {chosenProd?.stockUnits ?? 0} un
                          {additional > 0 ? ` • Adicional: +R$ ${(additional * item.quantity).toFixed(2)}` : ''}
                        </span>
                      </div>

                      {item.type === 'OPCIONAL' && candidates.length > 1 && (
                        <select
                          value={chosenId}
                          onChange={(e) => setOptionalSwaps((prev) => ({ ...prev, [item.id]: e.target.value }))}
                          className="bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100"
                        >
                          {candidates.map((cand) => (
                            <option key={cand.id} value={cand.id}>
                              {cand.name} (R$ {(cand.price || 0).toFixed(2)} | Est: {cand.stockUnits})
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Grupos de Escolha */}
          {(combo.choiceGroups || []).map((group) => {
            const selMap: Record<string, number> = groupSelections[group.id] || {};
            const currentSum = Object.values(selMap).reduce((acc: number, q: number) => acc + (Number(q) || 0), 0);
            const baseProd = group.baseProductId ? prodById.get(group.baseProductId) : undefined;
            const isComplete = currentSum === group.limitQty;

            return (
              <div key={group.id} className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Escolha seus {group.name}</span>
                  </h3>
                  <span
                    className={`text-xs font-mono font-bold px-2.5 py-0.5 rounded-full border ${
                      isComplete
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                    }`}
                  >
                    {currentSum} / {group.limitQty} un
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(group.options || []).map((opt) => {
                    const optProd = prodById.get(opt.productId);
                    const qtySelected = Number(selMap[opt.productId]) || 0;
                    const additionalPerUnit = computeOptionAdditionalPerUnit(
                      optProd,
                      baseProd || (group.options[0] ? prodById.get(group.options[0].productId) : undefined),
                      opt.adjustmentRule,
                      opt.fixedAdditionalPrice
                    );
                    const stockAvail = Math.max(0, Number(optProd?.stockUnits) || 0);

                    return (
                      <div
                        key={opt.id}
                        className={`p-3 rounded-xl border flex items-center justify-between gap-2 transition-all ${
                          qtySelected > 0
                            ? 'bg-emerald-500/10 border-emerald-500/40'
                            : 'bg-zinc-950 border-zinc-800'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-zinc-100 truncate">
                            {qtySelected > 0 ? '✅ ' : ''}
                            {optProd?.name || opt.productName}
                          </div>
                          <div className="text-[10px] font-mono text-zinc-400">
                            Estoque: {stockAvail} un •{' '}
                            {additionalPerUnit > 0 ? (
                              <span className="text-amber-300 font-bold">+R$ {additionalPerUnit.toFixed(2)}/un</span>
                            ) : (
                              <span className="text-emerald-400">Incluso no combo</span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleAdjustGroupOption(group.id, opt.productId, -1, group.limitQty)}
                            disabled={qtySelected <= 0}
                            className="w-7 h-7 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-zinc-200 flex items-center justify-center cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-6 text-center font-mono font-bold text-xs text-zinc-100">
                            {qtySelected}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleAdjustGroupOption(group.id, opt.productId, 1, group.limitQty)}
                            disabled={currentSum >= group.limitQty}
                            className="w-7 h-7 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-zinc-800 disabled:text-zinc-500 text-zinc-950 flex items-center justify-center cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* ITENS EXTRAS */}
          <div className="space-y-2.5 pt-2 border-t border-zinc-800">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-purple-300 flex items-center gap-1.5">
                  <Package className="w-3.5 h-3.5" />
                  <span>Itens Extras (Cobrança Adicional Normal)</span>
                </h3>
                <p className="text-[11px] text-zinc-500">
                  Inclua produtos extras (ex: +2 Red Bulls, +1 Gelo Extra) somando o valor unitário normal.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowExtraPicker((v) => !v)}
                className="px-3 py-1.5 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 border border-purple-500/40 text-purple-300 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Adicionar Item Extra</span>
              </button>
            </div>

            {showExtraPicker && (
              <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={extraSearch}
                    onChange={(e) => setExtraSearch(e.target.value)}
                    placeholder="Buscar produto extra para adicionar..."
                    className="w-full pl-8 pr-3 py-1.5 bg-zinc-900 border border-zinc-800 rounded-lg text-xs text-zinc-100"
                  />
                </div>
                <div className="max-h-40 overflow-y-auto space-y-1">
                  {availableExtraProducts.slice(0, 20).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleAddExtraProduct(p.id)}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-zinc-800 flex items-center justify-between text-xs cursor-pointer"
                    >
                      <span className="text-zinc-200 truncate">
                        {p.name} <span className="text-zinc-500">(Est: {p.stockUnits})</span>
                      </span>
                      <span className="font-mono font-bold text-purple-300">+ R$ {(p.price || 0).toFixed(2)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {extras.length > 0 && (
              <div className="space-y-1.5">
                {extras.map((ex) => {
                  const p = prodById.get(ex.productId);
                  if (!p) return null;
                  return (
                    <div
                      key={ex.productId}
                      className="p-2.5 rounded-xl bg-zinc-950 border border-purple-500/30 flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-semibold text-zinc-100">{p.name}</span>
                        <span className="text-[11px] text-purple-300 font-mono ml-2">
                          R$ {(p.price || 0).toFixed(2)}/un → +R$ {((p.price || 0) * ex.quantity).toFixed(2)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleAdjustExtraQty(ex.productId, -1)}
                          className="w-6 h-6 rounded bg-zinc-800 text-zinc-200 flex items-center justify-center cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-5 text-center font-mono font-bold">{ex.quantity}</span>
                        <button
                          type="button"
                          onClick={() => handleAdjustExtraQty(ex.productId, 1)}
                          className="w-6 h-6 rounded bg-purple-500 text-white flex items-center justify-center cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* ALERTA DE ESTOQUE INSUFICIENTE */}
          {!stockValidation.valid && (
            <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-xs">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{stockValidation.message}</span>
              </div>
              <ul className="text-[11px] font-mono space-y-0.5 pl-6 list-disc">
                {stockValidation.missing.map((m) => (
                  <li key={m.productId}>
                    {m.productName}: necessário {m.required} un (disponível {m.available} un)
                  </li>
                ))}
              </ul>
            </div>
          )}

          {incompleteGroups.length > 0 && (
            <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-300 text-xs font-semibold">
              Complete a escolha exata de unidades para: {incompleteGroups.map((g) => `${g.name} (${g.limitQty} un)`).join(', ')}.
            </div>
          )}
        </div>

        {/* Footer & Totais */}
        <div className="px-5 py-4 border-t border-zinc-800 bg-zinc-950 space-y-3 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3 font-mono">
              <span className="text-zinc-400">
                Base: <strong className="text-zinc-200">R$ {pricing.basePrice.toFixed(2)}</strong>
              </span>
              <span className="text-amber-300">
                Adicionais: <strong>R$ {pricing.adjustmentTotal.toFixed(2)}</strong>
              </span>
              <span className="text-purple-300">
                Extras: <strong>R$ {pricing.extrasTotal.toFixed(2)}</strong>
              </span>
              <span className="text-zinc-500 hidden sm:inline">
                (Custo R$ {pricing.totalCost.toFixed(2)} | Lucro R$ {pricing.grossProfit.toFixed(2)})
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-zinc-400">Qtd Combos:</span>
              <button
                type="button"
                onClick={() => setComboQty((q) => Math.max(1, q - 1))}
                className="w-7 h-7 rounded-lg bg-zinc-800 text-zinc-200 flex items-center justify-center cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="w-6 text-center font-mono font-bold text-sm">{comboQty}</span>
              <button
                type="button"
                onClick={() => setComboQty((q) => q + 1)}
                className="w-7 h-7 rounded-lg bg-zinc-800 text-zinc-200 flex items-center justify-center cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <DollarSign className="w-5 h-5 text-emerald-400" />
              <span className="text-xs text-zinc-400">Total do Combo:</span>
              <span className="text-xl font-bold font-mono text-emerald-400">
                R$ {(pricing.finalUnitPrice * comboQty).toFixed(2)}
              </span>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-zinc-300 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!canConfirm}
                onClick={() => {
                  onConfirmAddCombo({ combo, quantity: comboQty, pricing });
                  onClose();
                }}
                className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-zinc-800 disabled:text-zinc-500 text-zinc-950 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Layers className="w-4 h-4" />
                <span>Adicionar Combo ao Carrinho</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
