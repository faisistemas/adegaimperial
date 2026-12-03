import { Product, ProductSaleType } from '../types';

export function getUnitsPerPackage(product: Partial<Product>): number {
  const raw = Number(product.unitsPerPackage ?? product.fatorConversaoEmbalagem ?? 1);
  if (!Number.isFinite(raw) || raw < 1) return 1;
  return Math.floor(raw);
}

export function getSaleType(product: Partial<Product>): ProductSaleType {
  if (product.saleType) return product.saleType;
  const unitsPerPack = getUnitsPerPackage(product);
  if (unitsPerPack > 1 || (Number(product.packPrice) || 0) > 0) {
    return product.tipoEmbalagem === 'CAIXA' ? 'CAIXA' : 'AMBOS';
  }
  return 'UNIDADE';
}

export function canSellByUnit(product: Partial<Product>): boolean {
  const saleType = getSaleType(product);
  return saleType === 'UNIDADE' || saleType === 'AMBOS';
}

export function canSellByPack(product: Partial<Product>): boolean {
  const saleType = getSaleType(product);
  return (saleType === 'FARDO' || saleType === 'CAIXA' || saleType === 'AMBOS') && getUnitsPerPackage(product) > 1;
}

export function getPackLabel(product: Partial<Product>): 'Caixa' | 'Fardo' {
  const saleType = getSaleType(product);
  if (saleType === 'CAIXA' || product.tipoEmbalagem === 'CAIXA') return 'Caixa';
  return 'Fardo';
}

export function getNormalPackPrice(product: Partial<Product>): number {
  const explicitPackPrice = Number(product.packPrice);
  if (Number.isFinite(explicitPackPrice) && explicitPackPrice > 0) {
    return Number(explicitPackPrice.toFixed(2));
  }
  const units = getUnitsPerPackage(product);
  const unitPrice = Number(product.price) || 0;
  return Number((unitPrice * units).toFixed(2));
}

export function getWholesalePackPrice(product: Partial<Product>): number {
  const explicitWholesale = Number(product.wholesalePrice);
  if (Number.isFinite(explicitWholesale) && explicitWholesale > 0) {
    return Number(explicitWholesale.toFixed(2));
  }
  return getNormalPackPrice(product);
}

export function getMinWholesaleQty(product: Partial<Product>): number {
  const raw = Number(product.minWholesaleQty ?? 2);
  if (!Number.isFinite(raw) || raw < 1) return 2;
  return Math.floor(raw);
}

export function getStockBreakdown(product: Partial<Product>): {
  totalUnits: number;
  unitsPerPackage: number;
  fullPacks: number;
  remainingUnits: number;
} {
  const totalUnits = Math.max(0, Math.floor(Number(product.stockUnits) || 0));
  const unitsPerPackage = getUnitsPerPackage(product);
  const fullPacks = unitsPerPackage > 1 ? Math.floor(totalUnits / unitsPerPackage) : 0;
  const remainingUnits = unitsPerPackage > 1 ? totalUnits % unitsPerPackage : totalUnits;
  return { totalUnits, unitsPerPackage, fullPacks, remainingUnits };
}

export function resolvePackPricing(
  product: Partial<Product>,
  packQty: number,
  forceWholesale: boolean = false
): {
  unitPrice: number;
  isWholesaleApplied: boolean;
  minWholesaleQty: number;
  unitsPerPackage: number;
  unitsDeducted: number;
  totalPrice: number;
} {
  const safeQty = Math.max(1, Math.floor(Number(packQty) || 1));
  const unitsPerPackage = getUnitsPerPackage(product);
  const minWholesaleQty = getMinWholesaleQty(product);
  const hasWholesale = Number(product.wholesalePrice) > 0;
  const isWholesaleApplied = hasWholesale && (forceWholesale || safeQty >= minWholesaleQty);
  const unitPrice = isWholesaleApplied ? getWholesalePackPrice(product) : getNormalPackPrice(product);

  return {
    unitPrice,
    isWholesaleApplied,
    minWholesaleQty,
    unitsPerPackage,
    unitsDeducted: safeQty * unitsPerPackage,
    totalPrice: Number((safeQty * unitPrice).toFixed(2)),
  };
}
