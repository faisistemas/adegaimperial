import { CopaoItem, CopaoRecord, DevolucaoVenda, Order, Product } from '../types';

export function getEffectiveBottleVolumeMl(
  product?: Partial<Product>,
  volumeGarrafaOverrideMl?: number
): number {
  const prodVol = Number(product?.bottleVolumeMl);
  if (Number.isFinite(prodVol) && prodVol > 0) return prodVol;
  const overrideVol = Number(volumeGarrafaOverrideMl);
  if (Number.isFinite(overrideVol) && overrideVol > 0) return overrideVol;
  return 1000;
}

export function getAvailableProductMl(
  product: Product,
  volumeGarrafaOverrideMl?: number
): number {
  const bottleVol = getEffectiveBottleVolumeMl(product, volumeGarrafaOverrideMl);
  const sealedUnits = Math.max(0, Number(product.stockUnits) || 0);
  const openMl = Math.max(0, Number(product.openBottleVolumeMl) || 0);
  return sealedUnits * bottleVol + openMl;
}

export function computeCopaoItemCost(
  item: Pick<CopaoItem, 'produtoId' | 'quantidade' | 'unidadeMedida'>,
  products: Product[],
  volumeGarrafaOverrideMl?: number
): number {
  const prod = (products || []).find((p) => p.id === item.produtoId);
  if (!prod) return 0;
  const unitCost = Math.max(0, Number(prod.costPrice) || 0);
  const qty = Math.max(0, Number(item.quantidade) || 0);
  if (item.unidadeMedida === 'ML') {
    const bottleVol = getEffectiveBottleVolumeMl(prod, volumeGarrafaOverrideMl);
    return Number(((unitCost / bottleVol) * qty).toFixed(2));
  }
  return Number((unitCost * qty).toFixed(2));
}

export function computeCopaoTotalCost(
  copao: Pick<CopaoRecord, 'itens' | 'volumeGarrafaMl' | 'bebidaPrincipalId'>,
  products: Product[]
): number {
  const total = (copao.itens || []).reduce((acc, item) => {
    const override = item.produtoId === copao.bebidaPrincipalId ? copao.volumeGarrafaMl : undefined;
    return acc + computeCopaoItemCost(item, products, override);
  }, 0);
  return Number(total.toFixed(2));
}

export interface CopaoStockMissingItem {
  produtoId: string;
  produtoNome: string;
  unidadeMedida: 'ML' | 'UN';
  required: number;
  available: number;
}

export interface CopaoStockValidationResult {
  valid: boolean;
  maxAssemblable: number;
  missing: CopaoStockMissingItem[];
  message?: string;
}

export function validateCopaoStock(
  copao: CopaoRecord,
  quantityToSell: number,
  products: Product[],
  reservedUnitsMap?: Map<string, number>,
  reservedMlMap?: Map<string, number>
): CopaoStockValidationResult {
  const safeQty = Math.max(1, Math.floor(Number(quantityToSell) || 1));
  if (!copao.ativo) {
    return {
      valid: false,
      maxAssemblable: 0,
      missing: [],
      message: `O Copão "${copao.nome}" está inativo e não pode ser vendido.`,
    };
  }

  const activeItems = (copao.itens || []).filter((it) => it.controleEstoqueAtivo !== false);
  if (activeItems.length === 0) {
    return { valid: true, maxAssemblable: 999, missing: [] };
  }

  // Agrupa demanda por produto+unidade caso o mesmo insumo apareça mais de uma vez
  const requiredByKey = new Map<string, { item: CopaoItem; perCopao: number }>();
  for (const it of activeItems) {
    const key = `${it.produtoId}::${it.unidadeMedida}`;
    const prev = requiredByKey.get(key);
    const qty = Math.max(0, Number(it.quantidade) || 0);
    if (prev) {
      prev.perCopao += qty;
    } else {
      requiredByKey.set(key, { item: it, perCopao: qty });
    }
  }

  let minAssemblable = Infinity;
  const missing: CopaoStockMissingItem[] = [];

  requiredByKey.forEach(({ item, perCopao }) => {
    if (perCopao <= 0) return;
    const prod = (products || []).find((p) => p.id === item.produtoId);
    if (!prod) {
      minAssemblable = 0;
      missing.push({
        produtoId: item.produtoId,
        produtoNome: item.produtoNome,
        unidadeMedida: item.unidadeMedida,
        required: perCopao * safeQty,
        available: 0,
      });
      return;
    }

    const overrideVol = item.produtoId === copao.bebidaPrincipalId ? copao.volumeGarrafaMl : undefined;

    if (item.unidadeMedida === 'ML') {
      const reservedUnits = reservedUnitsMap?.get(prod.id) || 0;
      const reservedMl = reservedMlMap?.get(prod.id) || 0;
      const bottleVol = getEffectiveBottleVolumeMl(prod, overrideVol);
      const effectiveUnits = Math.max(0, (Number(prod.stockUnits) || 0) - reservedUnits);
      const totalAvailableMl = Math.max(0, effectiveUnits * bottleVol + Math.max(0, Number(prod.openBottleVolumeMl) || 0) - reservedMl);

      const canMake = Math.floor(totalAvailableMl / perCopao);
      minAssemblable = Math.min(minAssemblable, canMake);
      if (totalAvailableMl < perCopao * safeQty) {
        missing.push({
          produtoId: prod.id,
          produtoNome: prod.name,
          unidadeMedida: 'ML',
          required: perCopao * safeQty,
          available: Math.floor(totalAvailableMl),
        });
      }
    } else {
      const reservedUnits = reservedUnitsMap?.get(prod.id) || 0;
      const totalAvailableUn = Math.max(0, Math.floor((Number(prod.stockUnits) || 0) - reservedUnits));
      const canMake = Math.floor(totalAvailableUn / perCopao);
      minAssemblable = Math.min(minAssemblable, canMake);
      if (totalAvailableUn < perCopao * safeQty) {
        missing.push({
          produtoId: prod.id,
          produtoNome: prod.name,
          unidadeMedida: 'UN',
          required: perCopao * safeQty,
          available: totalAvailableUn,
        });
      }
    }
  });

  const maxAssemblable = Number.isFinite(minAssemblable) ? Math.max(0, minAssemblable) : 0;
  if (missing.length > 0) {
    return {
      valid: false,
      maxAssemblable,
      missing,
      message: `Estoque insuficiente para montar ${safeQty}x "${copao.nome}".`,
    };
  }

  return { valid: true, maxAssemblable, missing: [] };
}

export function computeMaxCopoesDisponiveis(copao: CopaoRecord, products: Product[]): number {
  return validateCopaoStock(copao, 1, products).maxAssemblable;
}

export interface CopaoSaleHistoryEntry {
  orderId: string;
  orderCode: string;
  createdAt: string;
  copaoId: string;
  copaoName: string;
  quantityNet: number;
  unitPrice: number;
  revenueNet: number;
  composicao: CopaoItem[];
}

export interface CopaoReportSummaryRow {
  copaoId: string;
  copaoName: string;
  quantitySold: number;
  revenueTotal: number;
  lastSoldAt?: string;
}

export interface CopaoSalesReportAggregate {
  totalCopoesVendidos: number;
  totalFaturamentoCopoes: number;
  byCopao: CopaoReportSummaryRow[];
  history: CopaoSaleHistoryEntry[];
}

export function aggregateCopaoSalesReports(
  copoes: CopaoRecord[],
  orders: Order[],
  devolucoesVendas: DevolucaoVenda[] = []
): CopaoSalesReportAggregate {
  const byCopaoMap = new Map<string, CopaoReportSummaryRow>();
  (copoes || []).forEach((c) => {
    byCopaoMap.set(c.id, {
      copaoId: c.id,
      copaoName: c.nome,
      quantitySold: 0,
      revenueTotal: 0,
    });
  });

  const history: CopaoSaleHistoryEntry[] = [];
  let totalCopoesVendidos = 0;
  let totalFaturamentoCopoes = 0;

  (orders || []).forEach((order) => {
    if (!order || order.id?.startsWith('SYS_CONFIG_') || order.status === 'CANCELLED') return;

    const orderReturns =
      order.devolucoes && order.devolucoes.length > 0
        ? order.devolucoes
        : (devolucoesVendas || []).filter((d) => d.orderId === order.id);

    const returnedByProdId = new Map<string, number>();
    orderReturns.forEach((dev) => {
      (dev.itens || []).forEach((it) => {
        returnedByProdId.set(
          it.produtoId,
          (returnedByProdId.get(it.produtoId) || 0) + (Number(it.quantidade) || 0)
        );
      });
    });

    (order.items || []).forEach((item) => {
      const snap = item.copaoSnapshot;
      if (!snap) return;

      const rawQty = Math.max(1, Number(item.quantity) || 1);
      const returnedQty = Math.min(rawQty, returnedByProdId.get(item.product?.id || '') || 0);
      if (order.status === 'DEVOLVIDO_TOTAL' && returnedQty === 0) return;

      const netQty = Math.max(0, rawQty - returnedQty);
      if (netQty <= 0) return;

      const unitPrice = Number(snap.precoVenda || item.unitPrice || 0);
      const netRevenue = Number((unitPrice * netQty).toFixed(2));

      totalCopoesVendidos += netQty;
      totalFaturamentoCopoes += netRevenue;

      const existing = byCopaoMap.get(snap.copaoId) || {
        copaoId: snap.copaoId,
        copaoName: snap.copaoName,
        quantitySold: 0,
        revenueTotal: 0,
      };
      existing.quantitySold += netQty;
      existing.revenueTotal = Number((existing.revenueTotal + netRevenue).toFixed(2));
      existing.lastSoldAt = order.createdAt;
      byCopaoMap.set(snap.copaoId, existing);

      history.push({
        orderId: order.id,
        orderCode: order.code,
        createdAt: order.createdAt,
        copaoId: snap.copaoId,
        copaoName: snap.copaoName,
        quantityNet: netQty,
        unitPrice,
        revenueNet: netRevenue,
        composicao: snap.composicao || [],
      });
    });
  });

  const byCopao = Array.from(byCopaoMap.values()).sort(
    (a, b) => b.quantitySold - a.quantitySold || b.revenueTotal - a.revenueTotal
  );

  return {
    totalCopoesVendidos,
    totalFaturamentoCopoes: Number(totalFaturamentoCopoes.toFixed(2)),
    byCopao,
    history,
  };
}
