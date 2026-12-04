import {
  ComboAdjustmentRule,
  DevolucaoVenda,
  Order,
  Product,
  SmartCombo,
  SmartComboChosenComponent,
} from '../types';

export const SMART_COMBO_CATEGORIES = [
  'Combo Gin',
  'Combo Whisky',
  'Combo Vodka',
  'Combo Cerveja',
  'Combo Energético',
  'Combo Festa',
] as const;

export interface GroupOptionSelectionMap {
  [groupId: string]: {
    [productId: string]: number;
  };
}

export interface OptionalItemSwapMap {
  [comboItemId: string]: string; // selected productId (defaults to item.productId)
}

export interface ExtraComboProductInput {
  productId: string;
  quantity: number;
}

export interface ComboPricingSummary {
  basePrice: number;
  adjustmentTotal: number;
  extrasTotal: number;
  finalUnitPrice: number;
  totalCost: number;
  grossProfit: number;
  markupPercent: number;
  marginPercent: number;
  individualRetailTotal: number;
  customerSavings: number;
  chosenComponents: SmartComboChosenComponent[];
}

export interface ComboMissingStockItem {
  productId: string;
  productName: string;
  required: number;
  available: number;
}

export interface ComboStockValidation {
  valid: boolean;
  message: string;
  missing: ComboMissingStockItem[];
}

export function computeOptionAdditionalPerUnit(
  chosenProduct: Product | undefined,
  baseProduct: Product | undefined,
  rule: ComboAdjustmentRule = 'SEM_AJUSTE',
  fixedAdditionalPrice: number = 0
): number {
  if (!chosenProduct) return 0;
  if (rule === 'VALOR_ADICIONAL_FIXO') {
    return Math.max(0, Number(fixedAdditionalPrice) || 0);
  }
  if (rule === 'DIFERENCA_PRODUTO') {
    const basePrice = Number(baseProduct?.price) || 0;
    const chosenPrice = Number(chosenProduct.price) || 0;
    return Math.max(0, Number((chosenPrice - basePrice).toFixed(2)));
  }
  return 0;
}

export function getDefaultGroupSelections(combo: SmartCombo, products: Product[]): GroupOptionSelectionMap {
  const result: GroupOptionSelectionMap = {};
  (combo.choiceGroups || []).forEach((group) => {
    const map: Record<string, number> = {};
    const limit = Math.max(0, Math.floor(Number(group.limitQty) || 0));
    if (limit > 0 && group.options && group.options.length > 0) {
      // Pre-select base product if present in options, otherwise first available with stock or first option
      const baseOpt = group.baseProductId
        ? group.options.find((o) => o.productId === group.baseProductId)
        : undefined;
      const inStockOpt = group.options.find((o) => {
        const p = products.find((prod) => prod.id === o.productId);
        return (Number(p?.stockUnits) || 0) >= limit;
      });
      const defaultOpt = baseOpt || inStockOpt || group.options[0];
      if (defaultOpt) {
        map[defaultOpt.productId] = limit;
      }
    }
    result[group.id] = map;
  });
  return result;
}

export function calculateComboPricingAndCost(
  combo: SmartCombo,
  products: Product[],
  groupSelections: GroupOptionSelectionMap = {},
  optionalSwaps: OptionalItemSwapMap = {},
  extras: ExtraComboProductInput[] = []
): ComboPricingSummary {
  const prodById = new Map<string, Product>(products.map((p) => [p.id, p]));
  const chosenComponents: SmartComboChosenComponent[] = [];

  let adjustmentTotal = 0;
  let extrasTotal = 0;
  let totalCost = 0;
  let individualRetailTotal = 0;

  // 1. Produtos vinculados diretamente (Obrigatórios e Opcionais individuais)
  (combo.items || []).forEach((item) => {
    const qty = Math.max(0, Number(item.quantity) || 0);
    if (qty <= 0) return;

    const baseProd = prodById.get(item.productId);
    const chosenProductId =
      item.type === 'OPCIONAL' && optionalSwaps[item.id]
        ? optionalSwaps[item.id]
        : item.productId;
    const chosenProd = prodById.get(chosenProductId) || baseProd;

    const unitCost = Number(chosenProd?.costPrice) || 0;
    const unitPrice = Number(chosenProd?.price) || 0;
    const additionalPerUnit =
      item.type === 'OPCIONAL' && chosenProductId !== item.productId
        ? computeOptionAdditionalPerUnit(
            chosenProd,
            baseProd,
            item.adjustmentRule || 'DIFERENCA_PRODUTO',
            item.fixedAdditionalPrice
          )
        : 0;

    adjustmentTotal += additionalPerUnit * qty;
    totalCost += unitCost * qty;
    individualRetailTotal += unitPrice * qty;

    chosenComponents.push({
      productId: chosenProd?.id || chosenProductId,
      productName: chosenProd?.name || item.productName,
      quantityPerCombo: qty,
      unitPrice,
      unitCost,
      additionalPerUnit,
      role: item.type === 'OBRIGATORIO' ? 'OBRIGATORIO' : 'OPCIONAL',
      groupName: item.groupName,
    });
  });

  // 2. Grupos de Escolha customizáveis
  (combo.choiceGroups || []).forEach((group) => {
    const baseProd = group.baseProductId ? prodById.get(group.baseProductId) : undefined;
    const selectedMap = groupSelections[group.id] || {};

    (group.options || []).forEach((opt) => {
      const qty = Math.max(0, Math.floor(Number(selectedMap[opt.productId]) || 0));
      if (qty <= 0) return;

      const chosenProd = prodById.get(opt.productId);
      const unitCost = Number(chosenProd?.costPrice) || 0;
      const unitPrice = Number(chosenProd?.price) || 0;
      const additionalPerUnit = computeOptionAdditionalPerUnit(
        chosenProd,
        baseProd || (group.options[0] ? prodById.get(group.options[0].productId) : undefined),
        opt.adjustmentRule,
        opt.fixedAdditionalPrice
      );

      adjustmentTotal += additionalPerUnit * qty;
      totalCost += unitCost * qty;
      individualRetailTotal += unitPrice * qty;

      chosenComponents.push({
        productId: chosenProd?.id || opt.productId,
        productName: chosenProd?.name || opt.productName,
        quantityPerCombo: qty,
        unitPrice,
        unitCost,
        additionalPerUnit,
        role: 'GRUPO',
        groupName: group.name,
      });
    });
  });

  // 3. Itens Extras adicionados na venda
  extras.forEach((extra) => {
    const qty = Math.max(0, Math.floor(Number(extra.quantity) || 0));
    if (qty <= 0) return;
    const extraProd = prodById.get(extra.productId);
    if (!extraProd) return;

    const unitCost = Number(extraProd.costPrice) || 0;
    const unitPrice = Number(extraProd.price) || 0;

    extrasTotal += unitPrice * qty;
    totalCost += unitCost * qty;
    individualRetailTotal += unitPrice * qty;

    chosenComponents.push({
      productId: extraProd.id,
      productName: extraProd.name,
      quantityPerCombo: qty,
      unitPrice,
      unitCost,
      additionalPerUnit: unitPrice,
      role: 'EXTRA',
      groupName: 'Extras',
    });
  });

  const basePrice = Math.max(0, Number(combo.basePrice) || 0);
  const finalUnitPrice = Number((basePrice + adjustmentTotal + extrasTotal).toFixed(2));
  const roundedCost = Number(totalCost.toFixed(2));
  const roundedAdjustment = Number(adjustmentTotal.toFixed(2));
  const roundedExtras = Number(extrasTotal.toFixed(2));
  const grossProfit = Number((finalUnitPrice - roundedCost).toFixed(2));
  const markupPercent = roundedCost > 0 ? Number((((finalUnitPrice - roundedCost) / roundedCost) * 100).toFixed(1)) : 0;
  const marginPercent = finalUnitPrice > 0 ? Number(((grossProfit / finalUnitPrice) * 100).toFixed(1)) : 0;
  const roundedIndividual = Number(individualRetailTotal.toFixed(2));
  const customerSavings = Math.max(0, Number((roundedIndividual - finalUnitPrice).toFixed(2)));

  return {
    basePrice,
    adjustmentTotal: roundedAdjustment,
    extrasTotal: roundedExtras,
    finalUnitPrice,
    totalCost: roundedCost,
    grossProfit,
    markupPercent,
    marginPercent,
    individualRetailTotal: roundedIndividual,
    customerSavings,
    chosenComponents,
  };
}

export function validateComboStock(
  comboQuantity: number,
  chosenComponents: SmartComboChosenComponent[],
  products: Product[],
  alreadyReservedUnits: Map<string, number> = new Map()
): ComboStockValidation {
  const qtyMultiplier = Math.max(1, Math.floor(Number(comboQuantity) || 1));
  const prodById = new Map<string, Product>(products.map((p) => [p.id, p]));
  const requiredMap = new Map<string, { name: string; required: number }>();

  chosenComponents.forEach((comp) => {
    const req = Math.max(0, Number(comp.quantityPerCombo) || 0) * qtyMultiplier;
    if (req <= 0) return;
    const prev = requiredMap.get(comp.productId);
    requiredMap.set(comp.productId, {
      name: comp.productName,
      required: (prev?.required || 0) + req,
    });
  });

  const missing: ComboMissingStockItem[] = [];
  requiredMap.forEach((info, productId) => {
    const prod = prodById.get(productId);
    const totalStock = Math.max(0, Number(prod?.stockUnits) || 0);
    const reserved = Math.max(0, alreadyReservedUnits.get(productId) || 0);
    const available = Math.max(0, totalStock - reserved);

    if (available < info.required) {
      missing.push({
        productId,
        productName: prod?.name || info.name,
        required: info.required,
        available,
      });
    }
  });

  return {
    valid: missing.length === 0,
    message: missing.length > 0 ? 'Estoque insuficiente para montar este combo.' : '',
    missing,
  };
}

export function computeMaxAssemblableCombos(combo: SmartCombo, products: Product[]): number {
  const defaults = getDefaultGroupSelections(combo, products);
  const pricing = calculateComboPricingAndCost(combo, products, defaults);
  if (pricing.chosenComponents.length === 0) return 0;

  const prodById = new Map<string, Product>(products.map((p) => [p.id, p]));
  const perComboReq = new Map<string, number>();

  pricing.chosenComponents.forEach((comp) => {
    perComboReq.set(comp.productId, (perComboReq.get(comp.productId) || 0) + comp.quantityPerCombo);
  });

  let minCombos = Infinity;
  perComboReq.forEach((reqPerCombo, productId) => {
    if (reqPerCombo <= 0) return;
    const prod = prodById.get(productId);
    const stock = Math.max(0, Number(prod?.stockUnits) || 0);
    minCombos = Math.min(minCombos, Math.floor(stock / reqPerCombo));
  });

  return Number.isFinite(minCombos) ? Math.max(0, minCombos) : 0;
}

export interface SmartComboReportMetrics {
  totalCombosSold: number;
  totalRevenue: number;
  totalCost: number;
  totalProfit: number;
  totalAdjustmentsSold: number;
  totalExtrasSold: number;
  byCombo: Array<{
    comboId: string;
    comboName: string;
    category: string;
    quantitySold: number;
    revenue: number;
    cost: number;
    profit: number;
    adjustmentsTotal: number;
    extrasTotal: number;
  }>;
  topProductsUsed: Array<{
    productId: string;
    productName: string;
    unitsConsumed: number;
    combosCount: number;
    roleBreakdown: string;
  }>;
}

export function aggregateSmartComboReports(
  combos: SmartCombo[],
  orders: Order[],
  _products: Product[],
  allReturns: DevolucaoVenda[] = []
): SmartComboReportMetrics {
  const comboMap = new Map<string, SmartComboReportMetrics['byCombo'][number]>();
  combos.forEach((c) => {
    comboMap.set(c.id, {
      comboId: c.id,
      comboName: c.name,
      category: c.category,
      quantitySold: 0,
      revenue: 0,
      cost: 0,
      profit: 0,
      adjustmentsTotal: 0,
      extrasTotal: 0,
    });
  });

  const productUsageMap = new Map<
    string,
    { productId: string; productName: string; unitsConsumed: number; orderIds: Set<string>; roles: Set<string> }
  >();

  let totalCombosSold = 0;
  let totalRevenue = 0;
  let totalCost = 0;
  let totalAdjustmentsSold = 0;
  let totalExtrasSold = 0;

  (orders || []).forEach((order) => {
    if (!order || order.status === 'CANCELLED') return;
    const orderReturns = (order.devolucoes && order.devolucoes.length > 0)
      ? order.devolucoes
      : (allReturns || []).filter((d) => d.orderId === order.id);
    const returnedQtyByComboProdId = new Map<string, number>();
    orderReturns.forEach((dev) => {
      (dev.itens || []).forEach((it) => {
        returnedQtyByComboProdId.set(
          it.produtoId,
          (returnedQtyByComboProdId.get(it.produtoId) || 0) + (Number(it.quantidade) || 0)
        );
      });
    });

    (order.items || []).forEach((item) => {
      const sel = item.comboSelection;
      if (!sel) return;

      const rawQty = Math.max(1, Number(item.quantity) || 1);
      const returnedQty = Math.min(rawQty, returnedQtyByComboProdId.get(item.product?.id || '') || 0);
      if (order.status === 'DEVOLVIDO_TOTAL' && returnedQty === 0) return;
      const qty = Math.max(0, rawQty - returnedQty);
      if (qty <= 0) return;

      const unitPriceVal = Number(item.unitPrice) || ((Number(item.totalPrice) || 0) / rawQty);
      const rev = Number((unitPriceVal * qty).toFixed(2));
      const cost = (Number(sel.totalCost) || 0) * qty;
      const adj = (Number(sel.adjustmentTotal) || 0) * qty;
      const ext = (Number(sel.extrasTotal) || 0) * qty;
      const profit = rev - cost;

      totalCombosSold += qty;
      totalRevenue += rev;
      totalCost += cost;
      totalAdjustmentsSold += adj;
      totalExtrasSold += ext;

      const existing = comboMap.get(sel.comboId) || {
        comboId: sel.comboId,
        comboName: sel.comboName,
        category: sel.comboCategory || 'Combo',
        quantitySold: 0,
        revenue: 0,
        cost: 0,
        profit: 0,
        adjustmentsTotal: 0,
        extrasTotal: 0,
      };
      existing.quantitySold += qty;
      existing.revenue += rev;
      existing.cost += cost;
      existing.profit += profit;
      existing.adjustmentsTotal += adj;
      existing.extrasTotal += ext;
      comboMap.set(sel.comboId, existing);

      (sel.chosenComponents || []).forEach((comp) => {
        const consumed = (Number(comp.quantityPerCombo) || 0) * qty;
        const cur = productUsageMap.get(comp.productId) || {
          productId: comp.productId,
          productName: comp.productName,
          unitsConsumed: 0,
          orderIds: new Set<string>(),
          roles: new Set<string>(),
        };
        cur.unitsConsumed += consumed;
        cur.orderIds.add(`${order.id}-${sel.comboId}`);
        cur.roles.add(comp.role);
        productUsageMap.set(comp.productId, cur);
      });
    });
  });

  const byCombo = Array.from(comboMap.values()).sort((a, b) => b.quantitySold - a.quantitySold || b.revenue - a.revenue);
  const topProductsUsed = Array.from(productUsageMap.values())
    .map((u) => ({
      productId: u.productId,
      productName: u.productName,
      unitsConsumed: u.unitsConsumed,
      combosCount: u.orderIds.size,
      roleBreakdown: Array.from(u.roles).join(', '),
    }))
    .sort((a, b) => b.unitsConsumed - a.unitsConsumed);

  return {
    totalCombosSold,
    totalRevenue: Number(totalRevenue.toFixed(2)),
    totalCost: Number(totalCost.toFixed(2)),
    totalProfit: Number((totalRevenue - totalCost).toFixed(2)),
    totalAdjustmentsSold: Number(totalAdjustmentsSold.toFixed(2)),
    totalExtrasSold: Number(totalExtrasSold.toFixed(2)),
    byCombo,
    topProductsUsed,
  };
}
