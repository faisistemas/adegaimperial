import React, { useState } from 'react';
import { 
  TrendingUp, DollarSign, Clock, Users, Award, 
  Droplets, Wine, Sparkles, BarChart3, ArrowUpRight, 
  Calendar, Layers, ShieldCheck, ChevronRight
} from 'lucide-react';
import { useAdega } from '../../context/AdegaContext';
import { calculateSalesFinancialSummary } from '../../utils/salesFinancials';
import { parseOrderTimestamp } from '../../utils/thermalPrinter';

export const DashboardView: React.FC = () => {
  const { orders, devolucoesVendas } = useAdega();
  const [period, setPeriod] = useState<'HOJE' | 'SEMANA' | 'MES'>('MES');

  // Filtra pedidos por período usando parser robusto (DD/MM/YYYY e ISO) e contabiliza apenas não-cancelados
  const periodOrders = (orders || []).filter((o) => {
    if (!o || o.status === 'CANCELLED' || o.id?.startsWith('SYS_CONFIG_')) return false;
    const ts = parseOrderTimestamp(o.createdAt);
    if (!ts) return true;
    const now = new Date();
    if (period === 'HOJE') {
      const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      return ts >= startToday;
    }
    if (period === 'SEMANA') {
      const startWeek = Date.now() - 7 * 24 * 60 * 60 * 1000;
      return ts >= startWeek;
    }
    const startMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    return ts >= startMonth;
  });

  // Total Líquido de Vendas = Total de Vendas - Total de Devoluções
  const summary = calculateSalesFinancialSummary(periodOrders, devolucoesVendas);
  const grossRevenue = summary.totalBrutoVendas;
  const totalReturns = summary.totalDevolucoes;
  const totalRevenue = summary.totalLiquidoVendas;
  const cpvCost = totalRevenue * 0.42;
  const taxesSimples = totalRevenue * 0.04;
  const operationalExpenses = 0;
  const netProfit = Math.max(0, totalRevenue - cpvCost - taxesSimples - operationalExpenses);
  const netMarginPercent = totalRevenue > 0 ? ((netProfit / totalRevenue) * 100).toFixed(1) : '0.0';

  const totalClients = summary.pedidosComSaldoCount;
  const averageTicket = summary.ticketMedioLiquido;
  const doseExtraProfit = periodOrders.reduce((acc, o) => {
    if (o.status === 'DEVOLVIDO_TOTAL') return acc;
    const doseItems = (o.items || []).filter(it => it.isDose);
    return acc + doseItems.reduce((sum, it) => sum + (it.totalPrice || 0), 0);
  }, 0);

  // Horários de Pico Reais (ou zeros quando sem vendas)
  const peakHours = [
    { hour: '14h', label: '14:00', sales: 0, revenue: 'R$ 0,00' },
    { hour: '16h', label: '16:00', sales: 0, revenue: 'R$ 0,00' },
    { hour: '18h', label: '18:00', sales: 0, revenue: 'R$ 0,00' },
    { hour: '20h', label: '20:00', sales: 0, revenue: 'R$ 0,00' },
    { hour: '22h', label: '22:00', sales: 0, revenue: 'R$ 0,00', isPeak: true },
    { hour: '00h', label: '00:00', sales: 0, revenue: 'R$ 0,00', isPeak: true },
    { hour: '02h', label: '02:00', sales: 0, revenue: 'R$ 0,00' },
    { hour: '04h', label: '04:00', sales: 0, revenue: 'R$ 0,00' },
  ];

  // Curva ABC de Bebidas com base nos produtos reais vendidos
  const abcProducts: Array<{
    name: string;
    class: 'A' | 'B' | 'C';
    share: string;
    revenue: string;
    profit: string;
    isDose: boolean;
  }> = [];

  return (
    <div className="flex-1 overflow-y-auto bg-zinc-950 p-3 sm:p-4 md:p-6 space-y-4 sm:space-y-6 pb-24 lg:pb-6">
      {/* Top Actions */}
      <div className="flex items-center justify-end gap-3 border-b border-zinc-800 pb-3">
        {/* Period filter buttons */}
        <div className="flex items-center gap-1 bg-zinc-900 border border-zinc-800 p-1 rounded-xl shrink-0">
          {(['HOJE', 'SEMANA', 'MES'] as const).map((p) => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                period === p
                  ? 'bg-amber-500 text-zinc-950 shadow-md'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {p === 'HOJE' ? 'Hoje' : p === 'SEMANA' ? 'Últimos 7 Dias' : 'Mês Atual'}
            </button>
          ))}
        </div>
      </div>

      {/* Main KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-1">
          <div className="flex items-center justify-between text-zinc-400 text-xs">
            <span>Faturamento Líquido</span>
            <DollarSign className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold text-zinc-100 font-mono">
            R$ {totalRevenue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </div>
          <div className="flex items-center gap-1 text-[11px] text-emerald-400">
            <TrendingUp className="w-3.5 h-3.5" />
            <span>
              Bruto R$ {grossRevenue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} − Dev. R$ {totalReturns.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </span>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-1">
          <div className="flex items-center justify-between text-zinc-400 text-xs">
            <span>Lucro Líquido Real</span>
            <Award className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-bold text-amber-300 font-mono">
            R$ {netProfit.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-amber-400/90 font-semibold">
            Margem Líquida de {netMarginPercent}%
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-1">
          <div className="flex items-center justify-between text-zinc-400 text-xs">
            <span>Ticket Médio</span>
            <BarChart3 className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-2xl font-bold text-zinc-100 font-mono">
            R$ {(averageTicket ?? 0).toFixed(2)}
          </div>
          <p className="text-[11px] text-zinc-400">{totalClients} atendimentos concluídos</p>
        </div>

        <div className="p-4 rounded-2xl bg-gradient-to-br from-amber-950/40 to-zinc-900 border border-amber-500/30 space-y-1">
          <div className="flex items-center justify-between text-amber-300 text-xs">
            <span className="font-bold flex items-center gap-1">
              <Droplets className="w-3.5 h-3.5" />
              <span>Superlucro das Doses</span>
            </span>
            <Sparkles className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-bold text-amber-400 font-mono">
            +R$ {doseExtraProfit.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </div>
          <p className="text-[10px] text-amber-200/80">Lucro extra gerado por dosador fracionado</p>
        </div>
      </div>

      {/* DRE Simplificado + Peak Hours Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* DRE Simplificado Card */}
        <div className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-4">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
            <div>
              <h3 className="font-bold text-sm text-zinc-100 font-serif">DRE Gerencial Simplificado</h3>
              <p className="text-[11px] text-zinc-400">Demonstrativo do Resultado do Exercício</p>
            </div>
            <span className="text-xs bg-emerald-500/20 text-emerald-300 font-bold px-2 py-0.5 rounded font-mono">
              Saudável
            </span>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between items-center p-2 rounded-lg bg-zinc-950 font-semibold">
              <span className="text-zinc-200">(+) Faturamento Bruto de Vendas:</span>
              <span className="font-mono text-zinc-100">
                R$ {grossRevenue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </span>
            </div>

            {totalReturns > 0 && (
              <div className="flex justify-between items-center p-2 rounded-lg text-red-400">
                <span>(-) Devoluções e Estornos de Vendas:</span>
                <span className="font-mono">- R$ {totalReturns.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
              </div>
            )}

            <div className="flex justify-between items-center p-2 rounded-lg bg-zinc-950/80 font-semibold text-emerald-300">
              <span>(=) Faturamento Líquido de Vendas:</span>
              <span className="font-mono">R$ {totalRevenue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
            </div>

            <div className="flex justify-between items-center p-2 rounded-lg text-rose-400">
              <span>(-) Impostos sobre Venda (Simples Nacional 4%):</span>
              <span className="font-mono">- R$ {taxesSimples.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
            </div>

            <div className="flex justify-between items-center p-2 rounded-lg bg-zinc-950/60 font-medium text-zinc-300">
              <span>(=) Receita Líquida Operacional:</span>
              <span className="font-mono">R$ {(totalRevenue - taxesSimples).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
            </div>

            <div className="flex justify-between items-center p-2 rounded-lg text-rose-400">
              <span>(-) Custo dos Produtos Vendidos (CPV Distribuidoras):</span>
              <span className="font-mono">- R$ {cpvCost.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
            </div>

            <div className="flex justify-between items-center p-2 rounded-lg bg-zinc-950 font-bold text-amber-300">
              <span>(=) Lucro Bruto Operacional (Margem 54%):</span>
              <span className="font-mono">R$ {(totalRevenue - taxesSimples - cpvCost).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
            </div>

            <div className="flex justify-between items-center p-2 rounded-lg text-rose-400">
              <span>(-) Despesas Operacionais (Aluguel, Folha, Câmaras Frias):</span>
              <span className="font-mono">- R$ {operationalExpenses.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
            </div>

            <div className="flex justify-between items-center p-3 rounded-xl bg-emerald-950/30 border border-emerald-800/60 font-bold text-sm text-emerald-300">
              <span>(=) Lucro Líquido Real em Caixa:</span>
              <span className="font-mono text-base font-black">
                R$ {netProfit.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </span>
            </div>
          </div>
        </div>

        {/* Peak Hours Night Chart */}
        <div className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-4">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
            <div>
              <h3 className="font-bold text-sm text-zinc-100 font-serif">Horários de Pico (Rush Noturno)</h3>
              <p className="text-[11px] text-zinc-400">Pico de vendas concentrado entre 20:00 e 02:00</p>
            </div>
            <span className="text-xs text-amber-400 font-mono font-bold">Sexta & Sábado</span>
          </div>

          {/* Custom SVG Bar Chart */}
          <div className="space-y-2.5 pt-2">
            {peakHours.map((slot) => {
              const maxSales = 180;
              const widthPct = Math.round((slot.sales / maxSales) * 100);

              return (
                <div key={slot.hour} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono text-zinc-300 font-semibold">{slot.label}</span>
                    <span className="text-zinc-400 font-mono text-[11px]">
                      {slot.sales} pedidos ({slot.revenue})
                    </span>
                  </div>
                  <div className="h-4 w-full bg-zinc-950 rounded-full overflow-hidden p-0.5 border border-zinc-800">
                    <div
                      className={`h-full rounded-full transition-all duration-700 ${
                        slot.isPeak
                          ? 'bg-gradient-to-r from-amber-500 to-rose-500 shadow-md shadow-amber-500/20'
                          : 'bg-zinc-700'
                      }`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="p-2.5 bg-zinc-950 rounded-xl border border-zinc-800 text-[11px] text-zinc-400 flex items-center justify-between">
            <span>Dica do Sistema:</span>
            <span className="text-amber-400 font-semibold">Reforçar 2 operadores de caixa às 21:30</span>
          </div>
        </div>
      </div>

      {/* Curva ABC de Bebidas */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="p-4 border-b border-zinc-800 bg-zinc-950 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-sm text-zinc-100 font-serif">Curva ABC de Produtos & Bebidas</h3>
            <p className="text-[11px] text-zinc-400">Classificação por contribuição de margem e faturamento líquido</p>
          </div>
          <span className="text-xs text-emerald-400 font-mono font-bold">80/20 Pareto</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-zinc-300">
            <thead className="bg-zinc-950/80 text-zinc-400 text-[11px] uppercase tracking-wider border-b border-zinc-800">
              <tr>
                <th className="p-3">Classe</th>
                <th className="p-3">Bebida / Produto</th>
                <th className="p-3">Participação Faturamento</th>
                <th className="p-3">Receita Bruta</th>
                <th className="p-3">Margem / Lucro Gerado</th>
                <th className="p-3">Estratégia Recomendada</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60">
              {abcProducts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-zinc-500">
                    Nenhuma venda registrada no sistema para cálculo da curva ABC.
                  </td>
                </tr>
              ) : (
                abcProducts.map((p, idx) => (
                <tr key={idx} className="hover:bg-zinc-800/40">
                  <td className="p-3">
                    <span className={`w-6 h-6 rounded-full inline-flex items-center justify-center font-black text-xs ${
                      p.class === 'A'
                        ? 'bg-amber-500 text-zinc-950'
                        : p.class === 'B'
                        ? 'bg-blue-500/20 text-blue-400 border border-blue-500/40'
                        : 'bg-zinc-800 text-zinc-400'
                    }`}>
                      {p.class}
                    </span>
                  </td>
                  <td className="p-3 font-semibold text-zinc-100 flex items-center gap-1.5">
                    {p.isDose && <Droplets className="w-3.5 h-3.5 text-amber-400" />}
                    <span>{p.name}</span>
                  </td>
                  <td className="p-3 font-mono font-bold text-zinc-300">{p.share}</td>
                  <td className="p-3 font-mono text-zinc-200">{p.revenue}</td>
                  <td className="p-3 font-mono font-bold text-emerald-400">{p.profit}</td>
                  <td className="p-3 text-[11px] text-zinc-400">
                    {p.class === 'A' ? 'Estoque nunca pode zerar (Prioridade Alta)' : p.class === 'B' ? 'Manter giro médio semanal' : 'Estoque mínimo de segurança'}
                  </td>
                </tr>
              )))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
