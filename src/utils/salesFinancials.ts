import { DevolucaoVenda, Order } from '../types';
import { parseOrderTimestamp } from './thermalPrinter';

export interface OrderReturnSummary {
  returnedTotal: number;
  netTotal: number;
  returnedItemsQty: number;
  originalItemsQty: number;
  returns: DevolucaoVenda[];
}

export interface SalesFinancialSummary {
  totalBrutoVendas: number;
  totalDevolucoes: number;
  totalLiquidoVendas: number;
  pedidosConcluidosCount: number;
  pedidosComSaldoCount: number;
  pedidosDevolvidosTotalCount: number;
  pedidosDevolvidosParcialCount: number;
  ticketMedioLiquido: number;
}

/**
 * Coleta as devoluções vinculadas a um pedido sem duplicidade (entre `order.devolucoes` e `devolucoesVendas`).
 */
export function getReturnsForOrder(order: Order, allReturns: DevolucaoVenda[] = []): DevolucaoVenda[] {
  const byId = new Map<string, DevolucaoVenda>();
  (order.devolucoes || []).forEach((dev) => {
    if (dev && dev.id) byId.set(dev.id, dev);
  });
  (allReturns || []).forEach((dev) => {
    if (!dev || !dev.id) return;
    if (dev.orderId === order.id || (order.code && dev.orderCode === order.code && !dev.orderId)) {
      byId.set(dev.id, dev);
    }
  });
  return Array.from(byId.values());
}

/**
 * Calcula o valor estornado, valor líquido e quantidades já devolvidas de um pedido específico.
 */
export function getOrderReturnSummary(order: Order, allReturns: DevolucaoVenda[] = []): OrderReturnSummary {
  const orderTotal = Math.max(0, Number(order.total) || 0);
  const originalItemsQty = (order.items || []).reduce(
    (sum, it) => sum + Math.max(0, Number(it?.quantity) || 0),
    0
  );

  if (order.status === 'CANCELLED') {
    return {
      returnedTotal: 0,
      netTotal: 0,
      returnedItemsQty: 0,
      originalItemsQty,
      returns: [],
    };
  }

  const linkedReturns = getReturnsForOrder(order, allReturns);
  const summedReturns = linkedReturns.reduce(
    (sum, dev) => sum + Math.max(0, Number(dev.valorTotalDevolvido) || 0),
    0
  );

  // Caso um pedido antigo venha marcado como DEVOLVIDO_TOTAL sem registro vinculado, garante abatimento integral
  const effectiveReturned =
    order.status === 'DEVOLVIDO_TOTAL' && summedReturns === 0
      ? orderTotal
      : Math.min(orderTotal, Number(summedReturns.toFixed(2)));

  const returnedItemsQty = linkedReturns.reduce(
    (sum, dev) =>
      sum +
      (dev.itens || []).reduce((iSum, it) => iSum + Math.max(0, Number(it?.quantidade) || 0), 0),
    0
  );

  const netTotal = Math.max(0, Number((orderTotal - effectiveReturned).toFixed(2)));

  return {
    returnedTotal: effectiveReturned,
    netTotal,
    returnedItemsQty,
    originalItemsQty,
    returns: linkedReturns,
  };
}

/**
 * Calcula o resumo financeiro líquido garantindo:
 * Total Líquido de Vendas = Total de Vendas - Total de Devoluções
 */
export function calculateSalesFinancialSummary(
  orders: Order[] = [],
  allReturns: DevolucaoVenda[] = []
): SalesFinancialSummary {
  let totalBrutoVendas = 0;
  let totalDevolucoes = 0;
  let pedidosConcluidosCount = 0;
  let pedidosComSaldoCount = 0;
  let pedidosDevolvidosTotalCount = 0;
  let pedidosDevolvidosParcialCount = 0;

  const countedReturnIds = new Set<string>();

  (orders || []).forEach((order) => {
    if (!order || order.id?.startsWith('SYS_CONFIG_') || order.status === 'CANCELLED') return;

    const orderTotal = Math.max(0, Number(order.total) || 0);
    const summary = getOrderReturnSummary(order, allReturns);

    totalBrutoVendas += orderTotal;
    totalDevolucoes += summary.returnedTotal;
    pedidosConcluidosCount += 1;

    if (summary.netTotal > 0.009) {
      pedidosComSaldoCount += 1;
    }
    if (order.status === 'DEVOLVIDO_TOTAL' || (summary.returnedTotal >= orderTotal && orderTotal > 0)) {
      pedidosDevolvidosTotalCount += 1;
    } else if (order.status === 'DEVOLVIDO_PARCIAL' || summary.returnedTotal > 0) {
      pedidosDevolvidosParcialCount += 1;
    }

    summary.returns.forEach((r) => countedReturnIds.add(r.id));
  });

  // Garante abatimento de devoluções avulsas caso o pedido original tenha sido removido/arquivado
  (allReturns || []).forEach((dev) => {
    if (!dev || !dev.id || countedReturnIds.has(dev.id)) return;
    totalDevolucoes += Math.max(0, Number(dev.valorTotalDevolvido) || 0);
  });

  const roundedBruto = Number(totalBrutoVendas.toFixed(2));
  const roundedDevolucoes = Number(totalDevolucoes.toFixed(2));
  const totalLiquidoVendas = Math.max(0, Number((roundedBruto - roundedDevolucoes).toFixed(2)));
  const ticketMedioLiquido =
    pedidosComSaldoCount > 0 ? Number((totalLiquidoVendas / pedidosComSaldoCount).toFixed(2)) : 0;

  return {
    totalBrutoVendas: roundedBruto,
    totalDevolucoes: roundedDevolucoes,
    totalLiquidoVendas,
    pedidosConcluidosCount,
    pedidosComSaldoCount,
    pedidosDevolvidosTotalCount,
    pedidosDevolvidosParcialCount,
    ticketMedioLiquido,
  };
}

/**
 * Calcula a quantidade já devolvida e restante por produto dentro de um pedido,
 * considerando descontos proporcionais da venda original.
 */
export function getReturnableQuantitiesByProduct(
  order: Order,
  allReturns: DevolucaoVenda[] = []
): {
  returnedQtyByProduct: Map<string, number>;
  discountRatio: number;
  alreadyReturnedAmount: number;
  remainingRefundableAmount: number;
} {
  const returns = getReturnsForOrder(order, allReturns);
  const returnedQtyByProduct = new Map<string, number>();

  returns.forEach((dev) => {
    (dev.itens || []).forEach((it) => {
      if (!it?.produtoId) return;
      returnedQtyByProduct.set(
        it.produtoId,
        (returnedQtyByProduct.get(it.produtoId) || 0) + (Number(it.quantidade) || 0)
      );
    });
  });

  const orderTotal = Math.max(0, Number(order.total) || 0);
  const rawItemsTotal = (order.items || []).reduce((sum, it) => {
    const unit = Number(it.unitPrice) || ((Number(it.totalPrice) || 0) / Math.max(1, Number(it.quantity) || 1));
    return sum + unit * (Number(it.quantity) || 1);
  }, 0);

  const discountRatio =
    rawItemsTotal > 0 && orderTotal < rawItemsTotal
      ? Number((orderTotal / rawItemsTotal).toFixed(6))
      : 1;

  const alreadyReturnedAmount = Math.min(
    orderTotal,
    returns.reduce((sum, d) => sum + Math.max(0, Number(d.valorTotalDevolvido) || 0), 0)
  );
  const remainingRefundableAmount = Math.max(0, Number((orderTotal - alreadyReturnedAmount).toFixed(2)));

  return {
    returnedQtyByProduct,
    discountRatio,
    alreadyReturnedAmount,
    remainingRefundableAmount,
  };
}

/**
 * Converte string de data/hora de pedido ("DD/MM/YYYY HH:MM" ou ISO) para "YYYY-MM-DD" no fuso local.
 */
export function getOrderLocalDateKey(createdAt?: string): string {
  const ts = parseOrderTimestamp(createdAt);
  if (!ts) return '';
  const d = new Date(ts);
  if (isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}
