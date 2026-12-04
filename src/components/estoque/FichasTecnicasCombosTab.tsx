import React, { useState, useMemo } from 'react';
import {
  Layers, Plus, Trash2, CheckCircle2, Package, Wine,
  Coffee, Edit2, AlertTriangle, ShoppingBag, X
} from 'lucide-react';
import { useAdega } from '../../context/AdegaContext';
import { FichaTecnicaCombo, Product } from '../../types';

interface InsumoFormRow {
  insumoProdutoId: string;
  insumoNome: string;
  quantidadeConsumida: number;
  unidadeDesconto: 'ML' | 'UN';
  custoUnitarioEstimado: number;
}

export const FichasTecnicasCombosTab: React.FC = () => {
  const { fichasTecnicas, salvarFichaTecnica, excluirFichaTecnica, products } = useAdega();

  const availableInsumos = useMemo(
    () => (products || []).filter((p) => p.tipoProduto !== 'COMBO' && !p.id.startsWith('combo-')),
    [products]
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editingComboId, setEditingComboId] = useState<string | null>(null);
  const [novoNome, setNovoNome] = useState('');
  const [novoPrecoVenda, setNovoPrecoVenda] = useState<number>(35.00);
  const [copoIncluso, setCopoIncluso] = useState(true);
  const [geloIncluso, setGeloIncluso] = useState(true);
  const [itensForm, setItensForm] = useState<InsumoFormRow[]>([]);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const computeInsumoCost = (prod: Product | undefined, qty: number, unit: 'ML' | 'UN'): number => {
    if (!prod) return 0;
    const cost = Number(prod.costPrice) || 0;
    const q = Math.max(0, Number(qty) || 0);
    if (unit === 'ML') {
      const bottleVol = prod.bottleVolumeMl || 1000;
      return Number(((cost / bottleVol) * q).toFixed(2));
    }
    return Number((cost * q).toFixed(2));
  };

  const computeComboStock = (ficha: FichaTecnicaCombo): number => {
    if (!ficha.itens || ficha.itens.length === 0) return 0;
    let minUnits = Infinity;
    for (const insumo of ficha.itens) {
      const prod = products.find((p) => p.id === insumo.insumoProdutoId);
      if (!prod) return 0;
      const qty = Number(insumo.quantidadeConsumida) || 0;
      if (qty <= 0) continue;
      if (insumo.unidadeDesconto === 'ML') {
        const bottleVol = prod.bottleVolumeMl || 1000;
        const totalMl = Math.max(0, Number(prod.stockUnits) || 0) * bottleVol + (prod.openBottleVolumeMl ?? 0);
        minUnits = Math.min(minUnits, Math.floor(totalMl / qty));
      } else {
        minUnits = Math.min(minUnits, Math.floor(Math.max(0, Number(prod.stockUnits) || 0) / qty));
      }
    }
    return Number.isFinite(minUnits) ? Math.max(0, minUnits) : 0;
  };

  const openCreateModal = () => {
    const firstProd = availableInsumos[0] || products[0];
    const secondProd = availableInsumos[1] || firstProd;
    const defaultRows: InsumoFormRow[] = [];

    if (firstProd) {
      const unit: 'ML' | 'UN' = firstProd.isFractionable ? 'ML' : 'UN';
      const qty = unit === 'ML' ? 100 : 1;
      defaultRows.push({
        insumoProdutoId: firstProd.id,
        insumoNome: firstProd.name,
        quantidadeConsumida: qty,
        unidadeDesconto: unit,
        custoUnitarioEstimado: computeInsumoCost(firstProd, qty, unit),
      });
    }
    if (secondProd && secondProd.id !== firstProd?.id) {
      defaultRows.push({
        insumoProdutoId: secondProd.id,
        insumoNome: secondProd.name,
        quantidadeConsumida: 1,
        unidadeDesconto: 'UN',
        custoUnitarioEstimado: computeInsumoCost(secondProd, 1, 'UN'),
      });
    }

    setEditingComboId(null);
    setNovoNome('');
    setNovoPrecoVenda(35.00);
    setCopoIncluso(true);
    setGeloIncluso(true);
    setItensForm(defaultRows);
    setModalOpen(true);
  };

  const openEditModal = (ficha: FichaTecnicaCombo) => {
    setEditingComboId(ficha.produtoCompostoId);
    setNovoNome(ficha.produtoCompostoNome);
    setNovoPrecoVenda(Number(ficha.precoVenda) || 0);
    setCopoIncluso(Boolean(ficha.copoDescartavelIncluso));
    setGeloIncluso(Boolean(ficha.geloIncluso));
    setItensForm(
      (ficha.itens || []).map((it) => ({
        insumoProdutoId: it.insumoProdutoId,
        insumoNome: it.insumoNome,
        quantidadeConsumida: Number(it.quantidadeConsumida) || 1,
        unidadeDesconto: it.unidadeDesconto,
        custoUnitarioEstimado: Number(it.custoUnitarioEstimado) || 0,
      }))
    );
    setModalOpen(true);
  };

  const handleAddItem = () => {
    const fallbackProd = availableInsumos[0] || products[0];
    if (!fallbackProd) return;
    setItensForm((prev) => [
      ...prev,
      {
        insumoProdutoId: fallbackProd.id,
        insumoNome: fallbackProd.name,
        quantidadeConsumida: 1,
        unidadeDesconto: 'UN',
        custoUnitarioEstimado: computeInsumoCost(fallbackProd, 1, 'UN'),
      },
    ]);
  };

  const handleRemoveItem = (index: number) => {
    setItensForm((prev) => prev.filter((_, i) => i !== index));
  };

  const updateItemRow = (index: number, patch: Partial<InsumoFormRow>) => {
    setItensForm((prev) =>
      prev.map((row, idx) => {
        if (idx !== index) return row;
        const nextRow = { ...row, ...patch };
        const prod = products.find((p) => p.id === nextRow.insumoProdutoId);
        if (patch.insumoProdutoId !== undefined && prod) {
          nextRow.insumoNome = prod.name;
        }
        if (
          patch.insumoProdutoId !== undefined ||
          patch.quantidadeConsumida !== undefined ||
          patch.unidadeDesconto !== undefined
        ) {
          nextRow.custoUnitarioEstimado = computeInsumoCost(
            prod,
            nextRow.quantidadeConsumida,
            nextRow.unidadeDesconto
          );
        }
        return nextRow;
      })
    );
  };

  const custoTotalInsumosCalc =
    itensForm.reduce((acc, it) => acc + (Number(it.custoUnitarioEstimado) || 0), 0) +
    (copoIncluso ? 0.80 : 0) +
    (geloIncluso ? 1.20 : 0);
  const lucroEstimadoCalc = novoPrecoVenda - custoTotalInsumosCalc;
  const margemPercentCalc = novoPrecoVenda > 0 ? (lucroEstimadoCalc / novoPrecoVenda) * 100 : 0;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = novoNome.trim();
    if (!trimmedName || itensForm.length === 0) return;

    const comboId = editingComboId || `combo-${Date.now()}`;
    const novaFicha: FichaTecnicaCombo = {
      produtoCompostoId: comboId,
      produtoCompostoNome: trimmedName,
      categoria: 'combos',
      precoVenda: Number(novoPrecoVenda) || 0,
      custoTotalInsumos: Number(custoTotalInsumosCalc.toFixed(2)),
      margemBrutaPercent: Number(margemPercentCalc.toFixed(1)),
      lucroEstimado: Number(lucroEstimadoCalc.toFixed(2)),
      copoDescartavelIncluso: copoIncluso,
      geloIncluso,
      itens: itensForm.map((it, idx) => ({
        id: `fi-${Date.now()}-${idx}`,
        produtoCompostoId: comboId,
        insumoProdutoId: it.insumoProdutoId,
        insumoNome: it.insumoNome,
        quantidadeConsumida: Number(it.quantidadeConsumida) || 1,
        unidadeDesconto: it.unidadeDesconto,
        custoUnitarioEstimado: Number(it.custoUnitarioEstimado) || 0,
      })),
    };

    salvarFichaTecnica(novaFicha);
    setModalOpen(false);
    setEditingComboId(null);
    setNovoNome('');
    setFeedbackMsg(`Combo "${novaFicha.produtoCompostoNome}" salvo no banco e publicado na categoria Combos & Kits do PDV!`);
    setTimeout(() => setFeedbackMsg(null), 4000);
  };

  const handleDeleteCombo = (ficha: FichaTecnicaCombo) => {
    excluirFichaTecnica(ficha.produtoCompostoId);
    setFeedbackMsg(`Combo "${ficha.produtoCompostoNome}" removido.`);
    setTimeout(() => setFeedbackMsg(null), 3500);
  };

  return (
    <div className="space-y-5">
      {feedbackMsg && (
        <div className="bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 px-4 py-3 rounded-xl text-xs font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{feedbackMsg}</span>
          </div>
          <button type="button" onClick={() => setFeedbackMsg(null)} className="text-zinc-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top Actions */}
      <div className="bg-zinc-900/80 border border-zinc-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Layers className="w-4 h-4 text-amber-400" />
            <span>Combos, Copões & Fichas Técnicas</span>
          </h3>
          <p className="text-xs text-zinc-400 mt-0.5">
            Todo combo criado aqui entra automaticamente no PDV (aba Combos & Kits) e dá baixa proporcional nos insumos ao vender.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          disabled={availableInsumos.length === 0}
          className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 disabled:bg-zinc-800 disabled:text-zinc-500 text-zinc-950 font-bold rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 transition-all cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Novo Combo / Copão</span>
        </button>
      </div>

      {availableInsumos.length === 0 && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4 text-xs text-amber-300 flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          <span>Cadastre pelo menos 1 produto simples na aba Produtos antes de montar um combo.</span>
        </div>
      )}

      {/* Empty State */}
      {(fichasTecnicas || []).length === 0 ? (
        <div className="bg-zinc-900/60 border border-dashed border-zinc-800 rounded-2xl p-10 text-center space-y-3">
          <ShoppingBag className="w-10 h-10 text-zinc-600 mx-auto" />
          <div className="space-y-1">
            <h4 className="text-sm font-bold text-zinc-200">Nenhum combo ou copão cadastrado ainda</h4>
            <p className="text-xs text-zinc-400 max-w-md mx-auto">
              Monte combinações (ex: Copão Whisky + Energético + Gelo) para vender com 1 toque no PDV e debitar automaticamente os insumos do estoque.
            </p>
          </div>
          {availableInsumos.length > 0 && (
            <button
              type="button"
              onClick={openCreateModal}
              className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold rounded-xl text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Criar Primeiro Combo</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {(fichasTecnicas || []).map((ficha) => {
            const availableQty = computeComboStock(ficha);
            return (
              <div
                key={ficha.produtoCompostoId}
                className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 hover:border-zinc-700 transition-all flex flex-col justify-between"
              >
                <div>
                  {/* Header */}
                  <div className="flex justify-between items-start gap-3 mb-3">
                    <div className="min-w-0">
                      <h4 className="text-base font-bold text-white flex items-center gap-2 truncate">
                        <Wine className="w-4 h-4 text-amber-400 shrink-0" />
                        <span className="truncate">{ficha.produtoCompostoNome}</span>
                      </h4>
                      <p className="text-xs text-zinc-400 mt-0.5">
                        {(ficha.itens || []).length} insumos vinculados para baixa automática
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 font-mono">
                        R$ {(ficha.precoVenda ?? 0).toFixed(2)}
                      </span>
                      <button
                        type="button"
                        onClick={() => openEditModal(ficha)}
                        title="Editar combo"
                        className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-amber-400 transition-colors cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCombo(ficha)}
                        title="Excluir combo"
                        className="p-1.5 rounded-lg bg-zinc-800 hover:bg-rose-500/20 text-zinc-400 hover:text-rose-400 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Financial Metrics Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-zinc-950 p-3 rounded-lg border border-zinc-800/80 mb-4">
                    <div>
                      <p className="text-[10px] text-zinc-400 uppercase font-semibold">Custo (CMV)</p>
                      <p className="text-sm font-bold text-zinc-200 font-mono">R$ {(ficha.custoTotalInsumos ?? 0).toFixed(2)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-zinc-400 uppercase font-semibold">Lucro</p>
                      <p className="text-sm font-bold text-emerald-400 font-mono">+R$ {(ficha.lucroEstimado ?? 0).toFixed(2)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-zinc-400 uppercase font-semibold">Margem</p>
                      <p className="text-sm font-bold text-amber-400 font-mono">{ficha.margemBrutaPercent ?? 0}%</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-zinc-400 uppercase font-semibold">Montáveis</p>
                      <p className={`text-sm font-bold font-mono ${availableQty > 0 ? 'text-cyan-400' : 'text-rose-400'}`}>
                        {availableQty} un
                      </p>
                    </div>
                  </div>

                  {/* Ingredients Breakdown Table */}
                  <div className="space-y-1.5 mb-4">
                    <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                      Composição da Baixa no PDV:
                    </p>
                    <div className="bg-zinc-950/60 rounded-lg border border-zinc-800/60 divide-y divide-zinc-800/60 overflow-hidden">
                      {(ficha.itens || []).map((insumo) => {
                        const prodRef = products.find((p) => p.id === insumo.insumoProdutoId);
                        return (
                          <div key={insumo.id} className="p-2.5 flex items-center justify-between text-xs gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`px-1.5 py-0.5 text-[10px] font-bold rounded shrink-0 ${
                                  insumo.unidadeDesconto === 'ML'
                                    ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                                    : 'bg-blue-500/10 text-blue-400 border border-blue-500/20'
                                }`}
                              >
                                {insumo.quantidadeConsumida} {insumo.unidadeDesconto}
                              </span>
                              <span className="text-zinc-300 font-medium truncate">
                                {prodRef?.name || insumo.insumoNome}
                              </span>
                            </div>
                            <span className="text-zinc-400 font-mono shrink-0">
                              Custo: R$ {(insumo.custoUnitarioEstimado ?? 0).toFixed(2)}
                            </span>
                          </div>
                        );
                      })}

                      {ficha.copoDescartavelIncluso && (
                        <div className="p-2.5 flex items-center justify-between text-xs bg-zinc-900/30">
                          <div className="flex items-center gap-2 text-zinc-400">
                            <Package className="w-3.5 h-3.5 text-zinc-500" />
                            <span>Embalagem: Copo 700ml Acrílico + Tampa</span>
                          </div>
                          <span className="text-zinc-500 font-mono">Incluso</span>
                        </div>
                      )}

                      {ficha.geloIncluso && (
                        <div className="p-2.5 flex items-center justify-between text-xs bg-zinc-900/30">
                          <div className="flex items-center gap-2 text-zinc-400">
                            <Coffee className="w-3.5 h-3.5 text-zinc-500" />
                            <span>Gelo de Água de Coco Saborizado</span>
                          </div>
                          <span className="text-zinc-500 font-mono">Incluso</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Footer Tag */}
                <div className="pt-3 border-t border-zinc-800 flex items-center justify-between text-xs text-zinc-400">
                  <span className="flex items-center gap-1 text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Ativo no PDV (Combos & Kits)
                  </span>
                  <span className="text-[11px] text-zinc-500 font-mono">
                    ID: {ficha.produtoCompostoId}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: Criar / Editar Ficha Técnica */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 max-w-2xl w-full my-8 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center border-b border-zinc-800 pb-3">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Layers className="w-5 h-5 text-amber-500" />
                <span>{editingComboId ? 'Editar Ficha Técnica / Combo' : 'Criar Ficha Técnica de Combo / Copão'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-zinc-300 font-semibold mb-1 block">
                    Nome Comercial do Copão / Combo *
                  </label>
                  <input
                    type="text"
                    value={novoNome}
                    onChange={(e) => setNovoNome(e.target.value)}
                    placeholder="Ex: Copão 700ml Whisky + Red Bull"
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                    required
                  />
                </div>

                <div>
                  <label className="text-xs text-zinc-300 font-semibold mb-1 block">
                    Preço de Venda no PDV (R$) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={0.01}
                    value={novoPrecoVenda}
                    onChange={(e) => setNovoPrecoVenda(Number(e.target.value))}
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white font-mono focus:outline-none focus:border-amber-500"
                    required
                  />
                </div>
              </div>

              {/* Insumos List */}
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <label className="text-xs text-zinc-300 font-semibold">
                    Insumos Consumidos (Baixa Automática do Estoque):
                  </label>
                  <button
                    type="button"
                    onClick={handleAddItem}
                    className="text-xs text-amber-400 hover:text-amber-300 flex items-center gap-1 font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Adicionar Insumo
                  </button>
                </div>

                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {itensForm.map((item, idx) => (
                    <div key={idx} className="bg-zinc-950 p-2.5 rounded-lg border border-zinc-800 flex flex-wrap sm:flex-nowrap items-center gap-2">
                      <select
                        value={item.insumoProdutoId}
                        onChange={(e) => updateItemRow(idx, { insumoProdutoId: e.target.value })}
                        className="flex-1 min-w-[180px] bg-zinc-900 border border-zinc-700 text-xs text-white rounded p-1.5"
                      >
                        {availableInsumos.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.stockUnits} un)
                          </option>
                        ))}
                      </select>

                      <input
                        type="number"
                        min={0.1}
                        step="any"
                        value={item.quantidadeConsumida}
                        onChange={(e) => updateItemRow(idx, { quantidadeConsumida: Number(e.target.value) })}
                        className="w-20 bg-zinc-900 border border-zinc-700 text-xs text-white rounded p-1.5 text-center font-mono"
                        placeholder="Qtd"
                      />

                      <select
                        value={item.unidadeDesconto}
                        onChange={(e) => updateItemRow(idx, { unidadeDesconto: e.target.value as 'ML' | 'UN' })}
                        className="w-16 bg-zinc-900 border border-zinc-700 text-xs text-white rounded p-1.5"
                      >
                        <option value="ML">ML</option>
                        <option value="UN">UN</option>
                      </select>

                      <input
                        type="number"
                        min={0}
                        step={0.01}
                        value={item.custoUnitarioEstimado}
                        onChange={(e) => updateItemRow(idx, { custoUnitarioEstimado: Number(e.target.value) })}
                        className="w-24 bg-zinc-900 border border-zinc-700 text-xs text-white rounded p-1.5 text-right font-mono"
                        placeholder="R$ Custo"
                      />

                      {itensForm.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(idx)}
                          className="text-zinc-500 hover:text-rose-400 p-1 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Embalagens adicionais */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer bg-zinc-950 p-2.5 rounded-lg border border-zinc-800">
                  <input
                    type="checkbox"
                    checked={copoIncluso}
                    onChange={(e) => setCopoIncluso(e.target.checked)}
                    className="rounded border-zinc-700 text-amber-500 focus:ring-amber-500"
                  />
                  Incluir Copo 700ml (+R$ 0,80)
                </label>

                <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer bg-zinc-950 p-2.5 rounded-lg border border-zinc-800">
                  <input
                    type="checkbox"
                    checked={geloIncluso}
                    onChange={(e) => setGeloIncluso(e.target.checked)}
                    className="rounded border-zinc-700 text-amber-500 focus:ring-amber-500"
                  />
                  Incluir Gelo de Coco (+R$ 1,20)
                </label>
              </div>

              {/* Real-time Summary Box */}
              <div className="bg-amber-500/10 border border-amber-500/30 p-3 rounded-lg flex flex-wrap justify-between items-center gap-2 text-xs">
                <div>
                  <span className="text-zinc-400">Custo Total:</span>
                  <span className="text-white font-bold font-mono ml-1">R$ {custoTotalInsumosCalc.toFixed(2)}</span>
                </div>
                <div>
                  <span className="text-zinc-400">Lucro:</span>
                  <span className={`font-bold font-mono ml-1 ${lucroEstimadoCalc >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {lucroEstimadoCalc >= 0 ? '+' : ''}R$ {lucroEstimadoCalc.toFixed(2)}
                  </span>
                </div>
                <div>
                  <span className="text-zinc-400">Margem:</span>
                  <span className="text-amber-400 font-bold font-mono ml-1">{margemPercentCalc.toFixed(1)}%</span>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-lg text-sm cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold rounded-lg text-sm cursor-pointer"
                >
                  {editingComboId ? 'Atualizar Combo' : 'Salvar Combo e Publicar no PDV'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
