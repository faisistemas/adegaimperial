import React, { useMemo, useState } from 'react';
import {
  Wine, Plus, Search, Edit2, Copy, Power, Trash2, CheckCircle2,
  AlertTriangle, Package, DollarSign, Layers, X, History
} from 'lucide-react';
import { useAdega } from '../../context/AdegaContext';
import { CopaoItem, CopaoRecord, Product } from '../../types';
import {
  aggregateCopaoSalesReports,
  computeCopaoItemCost,
  computeCopaoTotalCost,
  computeMaxCopoesDisponiveis,
  getEffectiveBottleVolumeMl,
} from '../../utils/copaoUtils';

export const CopaoTab: React.FC = () => {
  const {
    copoes,
    salvarCopao,
    duplicarCopao,
    toggleCopaoAtivo,
    excluirCopao,
    products,
    orders,
    devolucoesVendas,
  } = useAdega();

  const availableProducts = useMemo(
    () =>
      (products || []).filter(
        (p) =>
          p.tipoProduto !== 'COMBO' &&
          !p.id.startsWith('combo-') &&
          !p.id.startsWith('scombo-sale-') &&
          !p.id.startsWith('copao-sale-')
      ),
    [products]
  );

  const [searchList, setSearchList] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nome, setNome] = useState('');
  const [volumeGarrafaMl, setVolumeGarrafaMl] = useState<number>(1000);
  const [volumeDoseMl, setVolumeDoseMl] = useState<number>(60);
  const [precoCopao, setPrecoCopao] = useState<number>(35.0);
  const [ativo, setAtivo] = useState<boolean>(true);
  const [bebidaPrincipalId, setBebidaPrincipalId] = useState<string>('');
  const [itens, setItens] = useState<CopaoItem[]>([]);
  const [productSearchQuery, setProductSearchQuery] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const showFeedback = (msg: string) => {
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg(null), 4000);
  };

  const reportSummary = useMemo(
    () => aggregateCopaoSalesReports(copoes || [], orders || [], devolucoesVendas || []),
    [copoes, orders, devolucoesVendas]
  );

  const filteredCopoes = useMemo(() => {
    const q = searchList.trim().toLowerCase();
    if (!q) return copoes || [];
    return (copoes || []).filter(
      (c) =>
        c.nome.toLowerCase().includes(q) ||
        c.bebidaPrincipalNome.toLowerCase().includes(q) ||
        c.itens.some((it) => it.produtoNome.toLowerCase().includes(q))
    );
  }, [copoes, searchList]);

  const searchedStockProducts = useMemo(() => {
    const q = productSearchQuery.trim().toLowerCase();
    const list = q
      ? availableProducts.filter(
          (p) => p.name.toLowerCase().includes(q) || (p.barcode || '').toLowerCase().includes(q)
        )
      : availableProducts;
    return list.slice(0, 12);
  }, [availableProducts, productSearchQuery]);

  const openCreateModal = () => {
    const defaultDrink =
      availableProducts.find((p) => p.isFractionable) || availableProducts[0];
    const bottleVol = defaultDrink ? getEffectiveBottleVolumeMl(defaultDrink) : 1000;
    const doseVol = defaultDrink?.doseVolumeMl || 60;

    setEditingId(null);
    setNome('');
    setVolumeGarrafaMl(bottleVol);
    setVolumeDoseMl(doseVol);
    setPrecoCopao(35.0);
    setAtivo(true);
    setBebidaPrincipalId(defaultDrink?.id || '');
    setProductSearchQuery('');
    setFormError(null);

    if (defaultDrink) {
      setItens([
        {
          id: `citem-${Date.now()}-0`,
          produtoId: defaultDrink.id,
          produtoNome: defaultDrink.name,
          papel: 'OBRIGATORIO',
          quantidade: doseVol,
          unidadeMedida: 'ML',
          controleEstoqueAtivo: true,
          custoUnitarioEstimado: computeCopaoItemCost(
            { produtoId: defaultDrink.id, quantidade: doseVol, unidadeMedida: 'ML' },
            availableProducts,
            bottleVol
          ),
        },
      ]);
    } else {
      setItens([]);
    }
    setModalOpen(true);
  };

  const openEditModal = (copao: CopaoRecord) => {
    setEditingId(copao.id);
    setNome(copao.nome);
    setVolumeGarrafaMl(copao.volumeGarrafaMl || 1000);
    setVolumeDoseMl(copao.volumeDoseMl || 60);
    setPrecoCopao(copao.precoCopao);
    setAtivo(copao.ativo);
    setBebidaPrincipalId(copao.bebidaPrincipalId);
    setItens((copao.itens || []).map((it) => ({ ...it })));
    setProductSearchQuery('');
    setFormError(null);
    setModalOpen(true);
  };

  const handleSelectMainDrink = (prodId: string) => {
    setBebidaPrincipalId(prodId);
    const prod = availableProducts.find((p) => p.id === prodId);
    if (!prod) return;

    const bottleVol = getEffectiveBottleVolumeMl(prod, volumeGarrafaMl);
    const doseVol = prod.doseVolumeMl || volumeDoseMl || 60;
    setVolumeGarrafaMl(bottleVol);
    setVolumeDoseMl(doseVol);

    setItens((prev) => {
      const existingObrIndex = prev.findIndex((it) => it.papel === 'OBRIGATORIO');
      const updatedItem: CopaoItem = {
        id: existingObrIndex >= 0 ? prev[existingObrIndex].id : `citem-${Date.now()}`,
        produtoId: prod.id,
        produtoNome: prod.name,
        papel: 'OBRIGATORIO',
        quantidade: doseVol,
        unidadeMedida: 'ML',
        controleEstoqueAtivo: true,
        custoUnitarioEstimado: computeCopaoItemCost(
          { produtoId: prod.id, quantidade: doseVol, unidadeMedida: 'ML' },
          availableProducts,
          bottleVol
        ),
      };
      if (existingObrIndex >= 0) {
        return prev.map((it, i) => (i === existingObrIndex ? updatedItem : it));
      }
      return [updatedItem, ...prev];
    });
  };

  const handleAddComponentFromSearch = (prod: Product, papel: 'OBRIGATORIO' | 'OPCIONAL' = 'OPCIONAL') => {
    const isMl = prod.isFractionable || prod.name.toLowerCase().includes('2l');
    const unit: 'ML' | 'UN' = papel === 'OBRIGATORIO' ? 'ML' : isMl && prod.isFractionable ? 'ML' : 'UN';
    const qty = unit === 'ML' ? (papel === 'OBRIGATORIO' ? volumeDoseMl || 60 : 250) : 1;

    if (papel === 'OBRIGATORIO') {
      handleSelectMainDrink(prod.id);
      return;
    }

    const newItem: CopaoItem = {
      id: `citem-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      produtoId: prod.id,
      produtoNome: prod.name,
      papel: 'OPCIONAL',
      quantidade: qty,
      unidadeMedida: unit,
      controleEstoqueAtivo: true,
      custoUnitarioEstimado: computeCopaoItemCost(
        { produtoId: prod.id, quantidade: qty, unidadeMedida: unit },
        availableProducts,
        prod.id === bebidaPrincipalId ? volumeGarrafaMl : undefined
      ),
    };
    setItens((prev) => [...prev, newItem]);
  };

  const updateItemRow = (idx: number, patch: Partial<CopaoItem>) => {
    setItens((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const merged = { ...row, ...patch };
        if (patch.produtoId) {
          const found = availableProducts.find((p) => p.id === patch.produtoId);
          if (found) merged.produtoNome = found.name;
        }
        merged.custoUnitarioEstimado = computeCopaoItemCost(
          merged,
          availableProducts,
          merged.produtoId === bebidaPrincipalId ? volumeGarrafaMl : undefined
        );
        return merged;
      })
    );
  };

  const removeItemRow = (idx: number) => {
    setItens((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!nome.trim()) {
      setFormError('Informe o Nome do Copão (ex: Copão Red Bull + Whisky).');
      return;
    }
    if (precoCopao <= 0) {
      setFormError('Informe o Preço do Copão (R$) maior que zero.');
      return;
    }
    if (itens.length === 0) {
      setFormError('Adicione pelo menos a bebida principal (item obrigatório) ao Copão.');
      return;
    }
    const obrigatorio = itens.find((it) => it.papel === 'OBRIGATORIO') || itens[0];
    const principalProd = availableProducts.find((p) => p.id === (bebidaPrincipalId || obrigatorio.produtoId));

    const saved = salvarCopao({
      id: editingId || undefined,
      nome: nome.trim(),
      categoria: 'Copão',
      ativo,
      bebidaPrincipalId: principalProd?.id || obrigatorio.produtoId,
      bebidaPrincipalNome: principalProd?.name || obrigatorio.produtoNome,
      volumeGarrafaMl: Math.max(1, Number(volumeGarrafaMl) || 1000),
      volumeDoseMl: Math.max(1, Number(volumeDoseMl) || 60),
      precoCopao: Number(precoCopao) || 0,
      itens: itens.map((it) => ({
        ...it,
        quantidade: Math.max(0.01, Number(it.quantidade) || 1),
      })),
    });

    setModalOpen(false);
    showFeedback(`Copão "${saved.nome}" salvo (R$ ${saved.precoCopao.toFixed(2)}) e integrado ao estoque e PDV!`);
  };

  const custoReferenciaForm = useMemo(
    () =>
      computeCopaoTotalCost(
        { itens, volumeGarrafaMl, bebidaPrincipalId },
        availableProducts
      ),
    [itens, volumeGarrafaMl, bebidaPrincipalId, availableProducts]
  );

  return (
    <div className="space-y-6">
      {/* Header da Aba ▶ Copão */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-zinc-900 border border-zinc-800 p-5 rounded-2xl shadow-lg">
        <div>
          <h3 className="font-bold text-base text-white flex items-center gap-2">
            <Wine className="w-5 h-5 text-amber-400" />
            <span>▶ Copão — 5. Especialidades da Adega (Doses & Cascos)</span>
          </h3>
          <p className="text-xs text-zinc-400 mt-1">
            Cadastre copões com preço fixo definido manualmente e baixa automática da dose (ml), copo, gelo, energético e complementos no estoque.
          </p>
        </div>

        <button
          type="button"
          id="btn-novo-copao"
          onClick={openCreateModal}
          className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs flex items-center gap-2 shadow-lg shadow-amber-500/20 cursor-pointer shrink-0 self-start md:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Novo Copão</span>
        </button>
      </div>

      {feedbackMsg && (
        <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-400 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedbackMsg}</span>
        </div>
      )}

      {/* KPIs de Copão */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-zinc-900/80 border border-zinc-800 rounded-xl p-4">
          <span className="text-[11px] text-zinc-400 uppercase font-semibold block">Copões Cadastrados</span>
          <span className="text-xl font-black font-mono text-white mt-1 block">{(copoes || []).length}</span>
        </div>
        <div className="bg-zinc-900/80 border border-zinc-800 rounded-xl p-4">
          <span className="text-[11px] text-zinc-400 uppercase font-semibold block">Ativos no PDV</span>
          <span className="text-xl font-black font-mono text-emerald-400 mt-1 block">
            {(copoes || []).filter((c) => c.ativo).length}
          </span>
        </div>
        <div className="bg-zinc-900/80 border border-zinc-800 rounded-xl p-4">
          <span className="text-[11px] text-zinc-400 uppercase font-semibold block">Copões Vendidos (Líq.)</span>
          <span className="text-xl font-black font-mono text-amber-400 mt-1 block">
            {reportSummary.totalCopoesVendidos}
          </span>
        </div>
        <div className="bg-zinc-900/80 border border-zinc-800 rounded-xl p-4">
          <span className="text-[11px] text-zinc-400 uppercase font-semibold block">Faturamento em Copões</span>
          <span className="text-xl font-black font-mono text-emerald-400 mt-1 block">
            R$ {reportSummary.totalFaturamentoCopoes.toFixed(2)}
          </span>
        </div>
      </div>

      {/* Filtro de Busca */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={searchList}
          onChange={(e) => setSearchList(e.target.value)}
          placeholder="Buscar copão por nome, bebida ou ingrediente..."
          className="w-full bg-zinc-900 border border-zinc-800 rounded-xl pl-9 pr-3 py-2 text-xs text-zinc-100 focus:border-amber-500 outline-none"
        />
      </div>

      {/* Lista de Copões */}
      {filteredCopoes.length === 0 ? (
        <div className="bg-zinc-900 border border-dashed border-zinc-800 rounded-2xl p-10 text-center space-y-3">
          <Wine className="w-10 h-10 text-zinc-600 mx-auto" />
          <p className="text-sm font-semibold text-zinc-300">Nenhum Copão cadastrado ainda.</p>
          <p className="text-xs text-zinc-500 max-w-md mx-auto">
            Clique em &quot;Novo Copão&quot; para montar combinações como Copão Red Bull + Whisky (60ml + 1 Red Bull + copo + gelo) com preço fixo.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredCopoes.map((copao) => {
            const maxDisp = computeMaxCopoesDisponiveis(copao, products);
            const custoRef = computeCopaoTotalCost(copao, products);
            return (
              <div
                key={copao.id}
                className={`bg-zinc-900 border rounded-2xl p-5 space-y-4 transition-all ${
                  copao.ativo ? 'border-zinc-800 hover:border-amber-500/40' : 'border-zinc-800/60 opacity-65'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-bold uppercase">
                        Categoria: Copão
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                          copao.ativo
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            : 'bg-zinc-800 text-zinc-400 border-zinc-700'
                        }`}
                      >
                        {copao.ativo ? 'Ativo' : 'Inativo'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold border ${
                          maxDisp > 0
                            ? 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30'
                            : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                        }`}
                      >
                        {maxDisp > 0 ? `${maxDisp} montáveis` : 'Sem estoque'}
                      </span>
                    </div>
                    <h4 className="font-bold text-sm text-white mt-2 truncate">{copao.nome}</h4>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      Bebida base: <strong className="text-zinc-200">{copao.bebidaPrincipalNome}</strong> • Garrafa {copao.volumeGarrafaMl}ml • Dose {copao.volumeDoseMl}ml
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="text-[10px] text-zinc-400 uppercase block">Preço Copão</span>
                    <span className="text-lg font-black font-mono text-emerald-400">
                      R$ {copao.precoCopao.toFixed(2)}
                    </span>
                    <span className="text-[10px] text-zinc-500 block font-mono">
                      Custo est.: R$ {custoRef.toFixed(2)}
                    </span>
                  </div>
                </div>

                {/* Composição */}
                <div className="bg-zinc-950/70 border border-zinc-800/80 rounded-xl divide-y divide-zinc-800/60">
                  {copao.itens.map((it) => {
                    const refProd = products.find((p) => p.id === it.produtoId);
                    return (
                      <div key={it.id} className="px-3 py-2 flex items-center justify-between text-xs gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase shrink-0 ${
                              it.papel === 'OBRIGATORIO'
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                : 'bg-zinc-800 text-zinc-300 border border-zinc-700'
                            }`}
                          >
                            {it.papel === 'OBRIGATORIO' ? 'Obrigatório' : 'Opcional'}
                          </span>
                          <span className="text-zinc-200 font-medium truncate">{it.produtoNome}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 font-mono text-[11px]">
                          <span className="text-cyan-300 font-bold">
                            {it.quantidade} {it.unidadeMedida}
                          </span>
                          <span className="text-zinc-500">
                            ({refProd ? `${refProd.stockUnits} un` : 'N/D'})
                          </span>
                          {!it.controleEstoqueAtivo && (
                            <span className="text-[9px] text-zinc-500 border border-zinc-700 px-1 rounded">
                              Sem baixa
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Ações */}
                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-zinc-800/70">
                  <button
                    type="button"
                    onClick={() => openEditModal(copao)}
                    className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>Editar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const dup = duplicarCopao(copao.id);
                      if (dup) showFeedback(`Copão duplicado: "${dup.nome}".`);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-cyan-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Duplicar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleCopaoAtivo(copao.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                      copao.ativo
                        ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30'
                        : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                    <span>{copao.ativo ? 'Desativar' : 'Ativar'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm(`Deseja excluir o Copão "${copao.nome}"?`)) {
                        excluirCopao(copao.id);
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-rose-500/20 text-zinc-400 hover:text-rose-400 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Excluir</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Relatório & Histórico de Vendas de Copão */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden shadow-lg">
        <div className="p-4 border-b border-zinc-800 bg-zinc-950 flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-bold text-sm text-white flex items-center gap-2">
            <History className="w-4 h-4 text-amber-400" />
            <span>Relatório de Vendas & Histórico de Composição (Copões)</span>
          </h4>
          <span className="text-xs font-mono text-zinc-400">
            {reportSummary.history.length} venda(s) com Copão
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-zinc-300 min-w-[680px]">
            <thead className="bg-zinc-950/70 text-zinc-400 uppercase text-[11px] border-b border-zinc-800">
              <tr>
                <th className="p-3.5">Pedido / Data</th>
                <th className="p-3.5">Nome do Copão Vendido</th>
                <th className="p-3.5 text-center">Qtd.</th>
                <th className="p-3.5 text-right">Valor de Venda</th>
                <th className="p-3.5">Composição Utilizada na Venda</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70">
              {reportSummary.history.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-zinc-500">
                    Nenhuma venda de Copão registrada até o momento.
                  </td>
                </tr>
              ) : (
                reportSummary.history.map((row, idx) => (
                  <tr key={`${row.orderId}-${idx}`} className="hover:bg-zinc-800/30">
                    <td className="p-3.5 font-mono text-[11px] whitespace-nowrap">
                      <span className="text-amber-300 font-bold block">{row.orderCode}</span>
                      <span className="text-zinc-500">{row.createdAt}</span>
                    </td>
                    <td className="p-3.5 font-bold text-white">{row.copaoName}</td>
                    <td className="p-3.5 text-center font-mono font-bold text-cyan-300">
                      {row.quantityNet}
                    </td>
                    <td className="p-3.5 text-right font-mono font-bold text-emerald-400">
                      R$ {row.revenueNet.toFixed(2)}
                    </td>
                    <td className="p-3.5 text-[11px] text-zinc-300">
                      {row.composicao.map((c) => `${c.quantidade * row.quantityNet}${c.unidadeMedida} ${c.produtoNome}`).join(' + ')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Cadastro / Edição de Copão */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-2xl max-h-[92dvh] overflow-y-auto shadow-2xl flex flex-col">
            <div className="p-4 sm:p-5 border-b border-zinc-800 bg-zinc-950 flex items-center justify-between sticky top-0 z-10">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400">
                  <Wine className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-white">
                    {editingId ? 'Editar Copão' : '▶ Novo Copão (Especialidades da Adega)'}
                  </h3>
                  <p className="text-[11px] text-zinc-400">
                    Preço final definido manualmente • baixa automática de cada componente no estoque
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-5 text-xs">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* 1, 2, 3, 4: Campos Principais */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="text-[11px] font-bold text-zinc-300 block mb-1">
                    1. Nome do Copão *
                  </label>
                  <input
                    type="text"
                    required
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    placeholder="Ex: Copão Red Bull + Whisky"
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white focus:border-amber-500 outline-none"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-zinc-300 block mb-1">
                    2. Volume da Garrafa (ml) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={volumeGarrafaMl}
                    onChange={(e) => setVolumeGarrafaMl(Math.max(1, Number(e.target.value) || 1000))}
                    placeholder="Ex: 1000, 750, 500"
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white font-mono focus:border-amber-500 outline-none"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-zinc-300 block mb-1">
                    3. Volume da Dose (ml) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={volumeDoseMl}
                    onChange={(e) => {
                      const nextDose = Math.max(1, Number(e.target.value) || 50);
                      setVolumeDoseMl(nextDose);
                      setItens((prev) =>
                        prev.map((it) =>
                          it.papel === 'OBRIGATORIO' && it.unidadeMedida === 'ML'
                            ? { ...it, quantidade: nextDose }
                            : it
                        )
                      );
                    }}
                    placeholder="Ex: 50, 60, 100"
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white font-mono focus:border-amber-500 outline-none"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-emerald-400 block mb-1">
                    4. Preço do Copão (R$) — Valor Fixo Final *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min={0.01}
                    required
                    value={precoCopao}
                    onChange={(e) => setPrecoCopao(Number(e.target.value))}
                    placeholder="Ex: 35.00"
                    className="w-full bg-zinc-950 border border-emerald-500/50 rounded-xl px-3 py-2 text-sm text-emerald-400 font-mono font-black focus:border-emerald-400 outline-none"
                  />
                  <span className="text-[10px] text-zinc-500 mt-1 block">
                    Custo estimado dos itens: R$ {custoReferenciaForm.toFixed(2)} (não altera o preço de venda)
                  </span>
                </div>

                <div className="flex flex-col justify-between">
                  <label className="text-[11px] font-bold text-zinc-300 block mb-1">
                    Bebida Principal (Item Obrigatório)
                  </label>
                  <select
                    value={bebidaPrincipalId}
                    onChange={(e) => handleSelectMainDrink(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white focus:border-amber-500 outline-none"
                  >
                    <option value="">Selecionar bebida do estoque...</option>
                    {availableProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.stockUnits} un)
                      </option>
                    ))}
                  </select>
                  <label className="flex items-center gap-2 text-xs text-zinc-300 mt-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ativo}
                      onChange={(e) => setAtivo(e.target.checked)}
                      className="rounded text-amber-500"
                    />
                    <span>Copão ativo para venda no PDV</span>
                  </label>
                </div>
              </div>

              {/* 5. Itens do Copão com Busca no Estoque */}
              <div className="space-y-3 border-t border-zinc-800 pt-4">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-bold text-xs text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5" />
                    <span>5. Itens do Copão (Composição & Baixa Automática)</span>
                  </h4>
                  <span className="text-[11px] text-zinc-400">{itens.length} item(ns)</span>
                </div>

                {/* Busca de Produtos do Estoque */}
                <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3 space-y-2.5">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={productSearchQuery}
                      onChange={(e) => setProductSearchQuery(e.target.value)}
                      placeholder="Buscar produto no estoque (ex: Red Bull, Copo, Gelo, Vodka, Energético)..."
                      className="w-full bg-zinc-900 border border-zinc-700 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white focus:border-amber-500 outline-none"
                    />
                  </div>
                  <div className="max-h-36 overflow-y-auto divide-y divide-zinc-800/60">
                    {searchedStockProducts.length === 0 ? (
                      <p className="text-[11px] text-zinc-500 py-2 text-center">Nenhum produto encontrado no estoque.</p>
                    ) : (
                      searchedStockProducts.map((p) => (
                        <div key={p.id} className="py-1.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <span className="text-xs text-zinc-200 font-medium truncate block">{p.name}</span>
                            <span className="text-[10px] text-zinc-500 font-mono">
                              Estoque: {p.stockUnits} un{p.isFractionable ? ` • Garrafa ${p.bottleVolumeMl || 1000}ml` : ''}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleAddComponentFromSearch(p, 'OBRIGATORIO')}
                              className="px-2 py-1 rounded bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-[10px] font-bold cursor-pointer"
                            >
                              + Dose Principal
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAddComponentFromSearch(p, 'OPCIONAL')}
                              className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 text-[10px] font-bold cursor-pointer"
                            >
                              + Complemento
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Lista Editável da Composição */}
                <div className="space-y-2">
                  {itens.map((it, idx) => (
                    <div
                      key={it.id}
                      className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
                    >
                      <div className="sm:col-span-4 min-w-0">
                        <span className="text-xs font-bold text-white truncate block">{it.produtoNome}</span>
                        <select
                          value={it.papel}
                          onChange={(e) =>
                            updateItemRow(idx, { papel: e.target.value as 'OBRIGATORIO' | 'OPCIONAL' })
                          }
                          className="mt-1 bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-[10px] text-amber-300 font-semibold"
                        >
                          <option value="OBRIGATORIO">Obrigatório (Dose)</option>
                          <option value="OPCIONAL">Opcional (Complemento)</option>
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="text-[10px] text-zinc-500 block">Qtd.</label>
                        <input
                          type="number"
                          step="1"
                          min={0.1}
                          value={it.quantidade}
                          onChange={(e) =>
                            updateItemRow(idx, { quantidade: Math.max(0.1, Number(e.target.value) || 1) })
                          }
                          className="w-full bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-xs text-white font-mono"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="text-[10px] text-zinc-500 block">Unidade</label>
                        <select
                          value={it.unidadeMedida}
                          onChange={(e) => updateItemRow(idx, { unidadeMedida: e.target.value as 'ML' | 'UN' })}
                          className="w-full bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-xs text-white font-mono"
                        >
                          <option value="ML">ML</option>
                          <option value="UN">UN</option>
                        </select>
                      </div>

                      <div className="sm:col-span-3 flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={it.controleEstoqueAtivo}
                          onChange={(e) => updateItemRow(idx, { controleEstoqueAtivo: e.target.checked })}
                          className="rounded text-emerald-500"
                        />
                        <span className="text-[11px] text-zinc-300">Baixar estoque</span>
                      </div>

                      <div className="sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => removeItemRow(idx)}
                          className="p-1.5 rounded bg-zinc-900 hover:bg-rose-500/20 text-zinc-400 hover:text-rose-400 cursor-pointer"
                          title="Remover item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-zinc-800 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold shadow-lg shadow-amber-500/20 cursor-pointer"
                >
                  {editingId ? 'Salvar Alterações do Copão' : 'Cadastrar Copão'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
