import React, { useState, useEffect, useRef } from 'react';
import { 
  Search, Barcode, ShoppingCart, Trash2, Plus, Minus, 
  Scale, Printer, ArrowRight, ArrowLeft, Droplets, CheckCircle2,
  Sparkles, Tag, DollarSign, Wine, Beer, GlassWater,
  ArrowDownCircle, ArrowUpCircle, Lock, ShieldAlert, Cpu,
  ChevronLeft, ChevronRight, Layers
} from 'lucide-react';
import { useAdega } from '../../context/AdegaContext';
import { CartItem, CartSaleMode, Product, Order, PaymentDetails, SmartCombo, CopaoRecord } from '../../types';
import {
  getStockBreakdown,
  canSellByUnit,
  canSellByPack,
  getPackLabel,
  getNormalPackPrice,
  resolvePackPricing,
} from '../../utils/packaging';
import {
  calculateComboPricingAndCost,
  computeMaxAssemblableCombos,
  validateComboStock,
} from '../../utils/smartCombos';
import {
  computeMaxCopoesDisponiveis,
  validateCopaoStock,
} from '../../utils/copaoUtils';
import { ScaleModal } from './ScaleModal';
import { CheckoutModal } from './CheckoutModal';
import { ThermalReceiptModal } from './ThermalReceiptModal';
import { SangriaModal } from './SangriaModal';
import { SuprimentoModal } from './SuprimentoModal';
import { BlindCashCloseModal } from './BlindCashCloseModal';
import { ManagerAuthModal } from './ManagerAuthModal';
import { SmartComboSelectorModal } from './SmartComboSelectorModal';
import { playScannerBeep, playSuccessBeep, playErrorBuzz } from '../../utils/peripheralUtils';

export const PdvView: React.FC = () => {
  const { 
    products, 
    smartCombos,
    copoes,
    categories: contextCategories,
    completeSale, 
    activeStore, 
    orders, 
    cashSession, 
    lockScreen,
    currentUser,
    peripheralSettings
  } = useAdega();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [discountPercent, setDiscountPercent] = useState<number>(0);
  const [mobileTab, setMobileTab] = useState<'CATALOG' | 'CART'>('CATALOG');
  const [stockAlert, setStockAlert] = useState<string | null>(null);

  // Modal de seleção Unidade / Fardo ao clicar no produto
  const [saleSelectorProduct, setSaleSelectorProduct] = useState<Product | null>(null);
  const [selectorMode, setSelectorMode] = useState<CartSaleMode>('UNIDADE');
  const [selectorQty, setSelectorQty] = useState<number>(1);
  const [selectedSmartCombo, setSelectedSmartCombo] = useState<SmartCombo | null>(null);

  // Modals state
  const [scaleModalOpen, setScaleModalOpen] = useState(false);
  const [scaleProduct, setScaleProduct] = useState<Product | null>(null);
  const [checkoutModalOpen, setCheckoutModalOpen] = useState(false);
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [lastCompletedOrder, setLastCompletedOrder] = useState<Order | null>(orders[0] || null);

  useEffect(() => {
    if (!lastCompletedOrder && orders.length > 0) {
      setLastCompletedOrder(orders[0]);
    }
  }, [orders, lastCompletedOrder]);

  // Cash & Security Modals
  const [sangriaModalOpen, setSangriaModalOpen] = useState(false);
  const [suprimentoModalOpen, setSuprimentoModalOpen] = useState(false);
  const [blindCloseModalOpen, setBlindCloseModalOpen] = useState(false);
  const [managerAuthOpen, setManagerAuthOpen] = useState(false);
  const [pendingCancelItemIndex, setPendingCancelItemIndex] = useState<number | null>(null);

  // Barcode HID scanner buffer tracking
  const barcodeBufferRef = useRef<string>('');
  const lastKeyTimeRef = useRef<number>(0);
  const categoriesRef = useRef<HTMLDivElement>(null);

  const handleScrollCategories = (direction: 'left' | 'right') => {
    if (categoriesRef.current) {
      const scrollAmount = direction === 'left' ? -220 : 220;
      categoriesRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  // Global Keydown Handler (F-Keys and HID Barcode Scanners)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Functional Hotkeys
      if (e.key === 'F2') {
        e.preventDefault();
        setSangriaModalOpen(true);
        return;
      }
      if (e.key === 'F3') {
        e.preventDefault();
        setSuprimentoModalOpen(true);
        return;
      }
      if (e.key === 'F4') {
        e.preventDefault();
        setBlindCloseModalOpen(true);
        return;
      }
      if (e.key === 'F8') {
        e.preventDefault();
        lockScreen();
        return;
      }
      if (e.key === 'F9') {
        e.preventDefault();
        const weighed = products.find((p) => p.isWeighed);
        if (weighed) handleOpenScale(weighed);
        return;
      }

      // Barcode Scanner detection (Rapid keystrokes or Enter termination)
      const now = Date.now();
      const timeDiff = now - lastKeyTimeRef.current;
      lastKeyTimeRef.current = now;

      // If active target is an input or textarea, let normal typing happen
      const activeTagName = (document.activeElement?.tagName || '').toLowerCase();
      const isInputFocused = activeTagName === 'input' || activeTagName === 'textarea';

      if (e.key === 'Enter') {
        const potentialBarcode = barcodeBufferRef.current.trim();
        barcodeBufferRef.current = '';

        if (potentialBarcode.length >= 6) {
          const matchedProduct = products.find(
            (p) =>
              p.barcode === potentialBarcode ||
              p.packagingBarcode === potentialBarcode ||
              p.name.toLowerCase().includes(potentialBarcode.toLowerCase())
          );

          if (matchedProduct) {
            playScannerBeep();
            const isPackBarcode = Boolean(
              matchedProduct.packagingBarcode && matchedProduct.packagingBarcode === potentialBarcode
            );
            if (matchedProduct.isWeighed && peripheralSettings?.scale?.autoPriceWeighedProducts) {
              handleOpenScale(matchedProduct);
            } else {
              const mode: CartSaleMode =
                isPackBarcode && canSellByPack(matchedProduct)
                  ? 'FARDO'
                  : !canSellByUnit(matchedProduct) && canSellByPack(matchedProduct)
                  ? 'FARDO'
                  : 'UNIDADE';
              handleAddToCart(matchedProduct, false, undefined, mode, 1);
            }
          }
        }
        return;
      }

      // Append printable alphanumeric characters into buffer
      if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
        if (timeDiff > 200) {
          // If slow typing, restart buffer
          barcodeBufferRef.current = e.key;
        } else {
          barcodeBufferRef.current += e.key;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [products, peripheralSettings?.scale?.autoPriceWeighedProducts]);

  // Filter products
  const filteredProducts = products.filter((prod) => {
    const prodCategory = (prod.category || '').toLowerCase();
    const matchesCategory =
      selectedCategory === 'all' ||
      prodCategory === selectedCategory.toLowerCase();
    const matchesSearch = 
      prod.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (prod.barcode || '').includes(searchQuery) ||
      (prod.packagingBarcode && prod.packagingBarcode.includes(searchQuery));
    return matchesCategory && matchesSearch;
  });

  const filteredSmartCombos = (smartCombos || []).filter((combo) => {
    if (!combo.active) return false;
    const matchesCat =
      selectedCategory === 'all' ||
      selectedCategory.toLowerCase() === 'combos' ||
      combo.category.toLowerCase().includes(selectedCategory.toLowerCase());
    const matchesSearch =
      !searchQuery.trim() ||
      combo.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      combo.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      combo.category.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCat && matchesSearch;
  });

  const filteredCopoes = (copoes || []).filter((copao) => {
    if (!copao.ativo) return false;
    const matchesCat =
      selectedCategory === 'all' ||
      selectedCategory.toLowerCase() === 'copao' ||
      selectedCategory.toLowerCase() === 'combos';
    const matchesSearch =
      !searchQuery.trim() ||
      copao.nome.toLowerCase().includes(searchQuery.toLowerCase()) ||
      copao.bebidaPrincipalNome.toLowerCase().includes(searchQuery.toLowerCase()) ||
      copao.itens.some((it) => it.produtoNome.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesCat && matchesSearch;
  });

  const showStockAlert = (msg: string) => {
    setStockAlert(msg);
    setTimeout(() => setStockAlert(null), 3500);
  };

  const getCartReservedUnitsMap = (items: CartItem[]): Map<string, number> => {
    const map = new Map<string, number>();
    items.forEach((it) => {
      if (it.comboSelection) {
        const comboQty = Math.max(1, Number(it.quantity) || 1);
        it.comboSelection.chosenComponents.forEach((comp) => {
          const used = (Number(comp.quantityPerCombo) || 0) * comboQty;
          if (used > 0) map.set(comp.productId, (map.get(comp.productId) || 0) + used);
        });
        return;
      }
      if (it.copaoSnapshot) {
        const copaoQty = Math.max(1, Number(it.quantity) || 1);
        it.copaoSnapshot.composicao.forEach((comp) => {
          if (comp.controleEstoqueAtivo === false || comp.unidadeMedida !== 'UN') return;
          const used = (Number(comp.quantidade) || 0) * copaoQty;
          if (used > 0) map.set(comp.produtoId, (map.get(comp.produtoId) || 0) + used);
        });
        return;
      }
      if (it.isDose || it.weightKg) return;
      const factor = it.saleMode === 'FARDO'
        ? Math.max(1, Number(it.unitsPerPack) || 1)
        : 1;
      map.set(it.product.id, (map.get(it.product.id) || 0) + it.quantity * factor);
    });
    return map;
  };

  const getCartReservedMlMap = (items: CartItem[]): Map<string, number> => {
    const map = new Map<string, number>();
    items.forEach((it) => {
      if (it.copaoSnapshot) {
        const copaoQty = Math.max(1, Number(it.quantity) || 1);
        it.copaoSnapshot.composicao.forEach((comp) => {
          if (comp.controleEstoqueAtivo === false || comp.unidadeMedida !== 'ML') return;
          const usedMl = (Number(comp.quantidade) || 0) * copaoQty;
          if (usedMl > 0) map.set(comp.produtoId, (map.get(comp.produtoId) || 0) + usedMl);
        });
      }
    });
    return map;
  };

  const handleAddCopaoToCart = (copao: CopaoRecord) => {
    const existingIdx = cartItems.findIndex(
      (it) => it.copaoSnapshot && it.copaoSnapshot.copaoId === copao.id
    );
    const nextQty = existingIdx >= 0 ? cartItems[existingIdx].quantity + 1 : 1;
    const otherItems = existingIdx >= 0 ? cartItems.filter((_, i) => i !== existingIdx) : cartItems;
    const reservedUnits = getCartReservedUnitsMap(otherItems);
    const reservedMl = getCartReservedMlMap(otherItems);

    const validation = validateCopaoStock(copao, nextQty, products, reservedUnits, reservedMl);
    if (!validation.valid) {
      playErrorBuzz();
      const missingStr = validation.missing
        .map((m) => `${m.produtoNome} (precisa ${m.required}${m.unidadeMedida}, disp. ${m.available}${m.unidadeMedida})`)
        .join(', ');
      showStockAlert(`${validation.message}${missingStr ? ` Faltam: ${missingStr}` : ''}`);
      return;
    }

    playSuccessBeep();
    if (existingIdx >= 0) {
      setCartItems((prev) =>
        prev.map((it, idx) =>
          idx === existingIdx
            ? {
                ...it,
                quantity: nextQty,
                totalPrice: Number((nextQty * copao.precoCopao).toFixed(2)),
              }
            : it
        )
      );
      return;
    }

    const baseProdImg =
      products.find((p) => p.id === copao.bebidaPrincipalId)?.image ||
      'https://images.unsplash.com/photo-1514362545857-3bc16c4c7d1b?w=500&auto=format&fit=crop&q=80';

    const virtualCopaoProduct: Product = {
      id: `copao-sale-${copao.id}-${Date.now()}`,
      name: copao.nome,
      barcode: copao.id,
      category: 'copao',
      subcategory: 'Copão',
      price: copao.precoCopao,
      costPrice: 0,
      image: baseProdImg,
      tipoProduto: 'COMBO',
      tipoEmbalagem: 'COMBO',
      isFractionable: false,
      stockUnits: 0,
      minStockAlert: 0,
      ncm: '2208.90.00',
      cfop: '5.405',
      cstIcms: '500',
    };

    setCartItems((prev) => [
      ...prev,
      {
        product: virtualCopaoProduct,
        quantity: 1,
        isDose: false,
        unitPrice: copao.precoCopao,
        discount: 0,
        totalPrice: Number(copao.precoCopao.toFixed(2)),
        notes: copao.itens.map((c) => `${c.quantidade}${c.unidadeMedida} ${c.produtoNome}`).join(' + '),
        copaoSnapshot: {
          copaoId: copao.id,
          copaoName: copao.nome,
          bottleVolumeMl: copao.volumeGarrafaMl,
          doseVolumeMl: copao.volumeDoseMl,
          precoVenda: copao.precoCopao,
          composicao: copao.itens.map((it) => ({ ...it })),
        },
      },
    ]);
  };

  const getCartUnitsUsedForProduct = (productId: string, items: CartItem[]) => {
    return getCartReservedUnitsMap(items).get(productId) || 0;
  };

  const handleConfirmSmartCombo = ({
    combo,
    quantity,
    pricing,
  }: {
    combo: SmartCombo;
    quantity: number;
    pricing: ReturnType<typeof calculateComboPricingAndCost>;
  }) => {
    playSuccessBeep();
    const firstProdImg =
      products.find((p) => p.id === pricing.chosenComponents[0]?.productId)?.image ||
      'https://images.unsplash.com/photo-1514362545857-3bc16c4c7d1b?w=500&auto=format&fit=crop&q=80';

    const virtualComboProduct: Product = {
      id: `scombo-sale-${combo.id}-${Date.now()}`,
      name: combo.name,
      barcode: combo.id,
      category: 'combos',
      subcategory: combo.category,
      price: pricing.finalUnitPrice,
      costPrice: pricing.totalCost,
      image: firstProdImg,
      tipoProduto: 'COMBO',
      tipoEmbalagem: 'COMBO',
      isFractionable: false,
      stockUnits: 0, // O combo não possui estoque próprio
      minStockAlert: 0,
      ncm: '2208.90.00',
      cfop: '5.405',
      cstIcms: '500',
    };

    const summaryNotes = pricing.chosenComponents
      .map((c) => `${c.quantityPerCombo}x ${c.productName}${c.role === 'EXTRA' ? ' (Extra)' : ''}`)
      .join(' + ');

    setCartItems((prev) => [
      ...prev,
      {
        product: virtualComboProduct,
        quantity,
        isDose: false,
        unitPrice: pricing.finalUnitPrice,
        discount: 0,
        totalPrice: Number((pricing.finalUnitPrice * quantity).toFixed(2)),
        notes: summaryNotes,
        comboSelection: {
          comboId: combo.id,
          comboName: combo.name,
          comboCategory: combo.category,
          basePrice: pricing.basePrice,
          adjustmentTotal: pricing.adjustmentTotal,
          extrasTotal: pricing.extrasTotal,
          totalCost: pricing.totalCost,
          chosenComponents: pricing.chosenComponents,
        },
      },
    ]);
  };

  const openProductSaleSelector = (product: Product) => {
    const allowUnit = canSellByUnit(product);
    const allowPack = canSellByPack(product);
    const initialMode: CartSaleMode = !allowUnit && allowPack ? 'FARDO' : 'UNIDADE';
    setSelectorMode(initialMode);
    setSelectorQty(1);
    setSaleSelectorProduct(product);
  };

  // Cart operations (suporta Unidade e Fardo/Caixa com conversão automática de estoque)
  const handleAddToCart = (
    product: Product,
    isDose: boolean = false,
    weightKg?: number,
    explicitMode?: CartSaleMode,
    qtyToAdd: number = 1
  ) => {
    // If product is weighed and no weight specified yet, open the Toledo Scale modal automatically
    if (product.isWeighed && !weightKg && peripheralSettings?.scale?.autoPriceWeighedProducts) {
      handleOpenScale(product);
      return;
    }

    const addQty = Math.max(1, Math.floor(Number(qtyToAdd) || 1));

    if (isDose || weightKg) {
      playSuccessBeep();
      const unitPrice = isDose
        ? (product.pricePerDose || 20.00)
        : (product.pricePerKg || product.price) * (weightKg || 1);
      const existingIndex = cartItems.findIndex(
        (item) => item.product.id === product.id && item.isDose === isDose && item.weightKg === weightKg
      );
      if (existingIndex > -1 && !weightKg) {
        setCartItems((prev) =>
          prev.map((item, idx) =>
            idx === existingIndex
              ? { ...item, quantity: item.quantity + addQty, totalPrice: (item.quantity + addQty) * item.unitPrice }
              : item
          )
        );
      } else {
        setCartItems((prev) => [
          ...prev,
          {
            product,
            quantity: addQty,
            isDose,
            saleMode: 'UNIDADE',
            unitsPerPack: 1,
            weightKg,
            unitPrice,
            discount: 0,
            totalPrice: unitPrice * addQty,
          },
        ]);
      }
      return;
    }

    const allowUnit = canSellByUnit(product);
    const allowPack = canSellByPack(product);
    let targetMode: CartSaleMode = explicitMode || 'UNIDADE';
    if (targetMode === 'UNIDADE' && !allowUnit && allowPack) {
      targetMode = 'FARDO';
    }
    if (targetMode === 'FARDO' && !allowPack) {
      targetMode = 'UNIDADE';
    }

    const isPackTransaction = targetMode === 'FARDO' && allowPack;
    const unitsPerPack = isPackTransaction ? Math.max(1, getStockBreakdown(product).unitsPerPackage) : 1;
    const unitsNeeded = addQty * unitsPerPack;
    const availableUnits = Math.max(0, Number(product.stockUnits) || 0);
    const alreadyInCartUnits = getCartUnitsUsedForProduct(product.id, cartItems);

    if (availableUnits > 0 && alreadyInCartUnits + unitsNeeded > availableUnits) {
      playErrorBuzz();
      showStockAlert(
        `Estoque insuficiente para "${product.name}": disponível ${availableUnits} un (${unitsNeeded} un solicitadas + ${alreadyInCartUnits} un no carrinho).`
      );
      return;
    }

    playSuccessBeep();

    const existingIndex = cartItems.findIndex((item) => {
      if (item.product.id !== product.id || item.isDose || item.weightKg) return false;
      const itemIsPack = item.saleMode === 'FARDO';
      if (isPackTransaction) return itemIsPack;
      return item.saleMode !== 'FARDO';
    });

    if (existingIndex > -1) {
      setCartItems((prev) =>
        prev.map((item, idx) => {
          if (idx !== existingIndex) return item;
          const newQty = item.quantity + addQty;
          if (isPackTransaction) {
            const pricing = resolvePackPricing(product, newQty);
            return {
              ...item,
              quantity: newQty,
              saleMode: 'FARDO',
              unitsPerPack: pricing.unitsPerPackage,
              unitPrice: pricing.unitPrice,
              totalPrice: pricing.totalPrice,
            };
          }
          return {
            ...item,
            quantity: newQty,
            totalPrice: Number((newQty * item.unitPrice).toFixed(2)),
          };
        })
      );
    } else if (isPackTransaction) {
      const pricing = resolvePackPricing(product, addQty);
      setCartItems((prev) => [
        ...prev,
        {
          product,
          quantity: addQty,
          isDose: false,
          saleMode: 'FARDO',
          unitsPerPack: pricing.unitsPerPackage,
          unitPrice: pricing.unitPrice,
          discount: 0,
          totalPrice: pricing.totalPrice,
        },
      ]);
    } else {
      const unitPrice = Number(product.price) || 0;
      setCartItems((prev) => [
        ...prev,
        {
          product,
          quantity: addQty,
          isDose: false,
          saleMode: 'UNIDADE',
          unitsPerPack: 1,
          unitPrice,
          discount: 0,
          totalPrice: Number((unitPrice * addQty).toFixed(2)),
        },
      ]);
    }
  };

  const handleUpdateQuantity = (index: number, delta: number) => {
    setCartItems((prev) => {
      const targetItem = prev[index];
      if (!targetItem) return prev;
      const newQty = targetItem.quantity + delta;
      if (newQty <= 0) {
        return prev.filter((_, i) => i !== index);
      }

      if (targetItem.comboSelection && delta > 0) {
        const otherItems = prev.filter((_, i) => i !== index);
        const reserved = getCartReservedUnitsMap(otherItems);
        const validation = validateComboStock(
          newQty,
          targetItem.comboSelection.chosenComponents,
          products,
          reserved
        );
        if (!validation.valid) {
          playErrorBuzz();
          const missingText = validation.missing.map((m) => `${m.productName} (disp: ${m.available})`).join(', ');
          showStockAlert(`${validation.message} Faltam: ${missingText}`);
          return prev;
        }
      } else if (targetItem.copaoSnapshot && delta > 0) {
        const copaoRef = (copoes || []).find((c) => c.id === targetItem.copaoSnapshot?.copaoId) || {
          id: targetItem.copaoSnapshot.copaoId,
          nome: targetItem.copaoSnapshot.copaoName,
          categoria: 'Copão' as const,
          ativo: true,
          bebidaPrincipalId: targetItem.copaoSnapshot.composicao[0]?.produtoId || '',
          bebidaPrincipalNome: targetItem.copaoSnapshot.composicao[0]?.produtoNome || '',
          volumeGarrafaMl: targetItem.copaoSnapshot.bottleVolumeMl,
          volumeDoseMl: targetItem.copaoSnapshot.doseVolumeMl,
          precoCopao: targetItem.copaoSnapshot.precoVenda,
          itens: targetItem.copaoSnapshot.composicao,
          createdAt: '',
          updatedAt: '',
        };
        const otherItems = prev.filter((_, i) => i !== index);
        const validation = validateCopaoStock(
          copaoRef,
          newQty,
          products,
          getCartReservedUnitsMap(otherItems),
          getCartReservedMlMap(otherItems)
        );
        if (!validation.valid) {
          playErrorBuzz();
          const missingStr = validation.missing
            .map((m) => `${m.produtoNome} (disp. ${m.available}${m.unidadeMedida})`)
            .join(', ');
          showStockAlert(`${validation.message} Faltam: ${missingStr}`);
          return prev;
        }
      } else if (!targetItem.isDose && !targetItem.weightKg && delta > 0) {
        const factor =
          targetItem.saleMode === 'FARDO'
            ? Math.max(1, Number(targetItem.unitsPerPack) || 1)
            : 1;
        const availableUnits = Math.max(0, Number(targetItem.product.stockUnits) || 0);
        const otherCartUnits = getCartUnitsUsedForProduct(
          targetItem.product.id,
          prev.filter((_, i) => i !== index)
        );

        if (availableUnits > 0 && otherCartUnits + newQty * factor > availableUnits) {
          playErrorBuzz();
          showStockAlert(`Limite de estoque atingido para "${targetItem.product.name}" (${availableUnits} un disponíveis).`);
          return prev;
        }
      }

      return prev.map((item, i) => {
        if (i !== index) return item;
        const isPackLine =
          item.saleMode === 'FARDO' &&
          canSellByPack(item.product);
        if (isPackLine) {
          const pricing = resolvePackPricing(item.product, newQty);
          return {
            ...item,
            quantity: newQty,
            saleMode: 'FARDO',
            unitsPerPack: pricing.unitsPerPackage,
            unitPrice: pricing.unitPrice,
            totalPrice: pricing.totalPrice,
          };
        }
        return {
          ...item,
          quantity: newQty,
          totalPrice: Number((newQty * item.unitPrice).toFixed(2)),
        };
      });
    });
  };

  const requestRemoveItem = (index: number) => {
    // If cashier, require manager authorization to cancel an item
    if (currentUser.role === 'CASHIER') {
      setPendingCancelItemIndex(index);
      setManagerAuthOpen(true);
    } else {
      handleRemoveItem(index);
    }
  };

  const handleRemoveItem = (index: number) => {
    playErrorBuzz();
    setCartItems((prev) => prev.filter((_, i) => i !== index));
    setPendingCancelItemIndex(null);
  };

  const handleClearCart = () => {
    if (cartItems.length === 0) return;
    if (currentUser.role === 'CASHIER') {
      setPendingCancelItemIndex(-1); // -1 signifies clearing all cart
      setManagerAuthOpen(true);
    } else {
      setCartItems([]);
      setDiscountPercent(0);
    }
  };

  // Calculations
  const rawSubtotal = cartItems.reduce((acc, item) => acc + item.totalPrice, 0);
  const discountValue = (rawSubtotal * discountPercent) / 100;
  const grandTotal = Math.max(0, rawSubtotal - discountValue);

  const handleOpenScale = (product: Product) => {
    setScaleProduct(product);
    setScaleModalOpen(true);
  };

  const handleConfirmWeight = (product: Product, weightKg: number) => {
    handleAddToCart(product, false, weightKg);
  };

  const handleFinishCheckout = (payment: PaymentDetails, customerCpf?: string, customerName?: string) => {
    const newOrder = completeSale(
      cartItems,
      payment,
      'PDV_BALCAO',
      undefined,
      undefined,
      customerCpf,
      customerName,
      undefined,
      undefined,
      undefined,
      discountValue
    );

    setLastCompletedOrder(newOrder);
    setCheckoutModalOpen(false);
    setReceiptModalOpen(true);
    setCartItems([]);
    setDiscountPercent(0);
  };

  const getCategoryIcon = (slug: string) => {
    switch (slug.toLowerCase()) {
      case 'destilados':
        return Droplets;
      case 'cervejas':
        return Beer;
      case 'vinhos':
        return Wine;
      case 'combos':
        return Sparkles;
      case 'gelo_petiscos':
        return Scale;
      default:
        return Tag;
    }
  };

  const categories = [
    { id: 'all', label: 'Todas Bebidas', icon: undefined },
    ...(contextCategories || []).map((cat) => ({
      id: cat.slug,
      label: cat.name,
      icon: getCategoryIcon(cat.slug),
    })),
  ];

  return (
    <div className="flex-1 flex flex-col lg:flex-row h-full min-h-0 overflow-hidden bg-zinc-950">
      {/* Products Selection Section (Left / Center) */}
      <div className={`${mobileTab === 'CATALOG' ? 'flex' : 'hidden lg:flex'} flex-1 flex-col min-w-0 min-h-0 h-full overflow-hidden border-r border-zinc-800/80`}>
        {/* Cash Status & Peripheral Quick Actions Bar */}
        <div className="px-3 sm:px-4 py-2 border-b border-zinc-800/80 bg-zinc-950 flex flex-wrap items-center justify-end gap-2 text-xs shrink-0">

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0 scrollbar-none">
            <button
              onClick={() => setSangriaModalOpen(true)}
              className="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 flex items-center gap-1 font-mono text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0"
              title="Retirada de Dinheiro da Gaveta [F2]"
            >
              <ArrowDownCircle className="w-3.5 h-3.5" />
              <span>Sangria [F2]</span>
            </button>

            <button
              onClick={() => setSuprimentoModalOpen(true)}
              className="px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1 font-mono text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0"
              title="Entrada de Troco na Gaveta [F3]"
            >
              <ArrowUpCircle className="w-3.5 h-3.5" />
              <span>Suprimento [F3]</span>
            </button>

            <button
              onClick={() => setBlindCloseModalOpen(true)}
              className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 flex items-center gap-1 font-mono text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0"
              title="Fechamento Cego de Caixa [F4]"
            >
              <Lock className="w-3.5 h-3.5 text-amber-400" />
              <span>Fechar [F4]</span>
            </button>

            <button
              onClick={lockScreen}
              className="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-zinc-200 border border-zinc-700 flex items-center gap-1 font-mono text-[11px] transition-colors whitespace-nowrap shrink-0"
              title="Bloquear Terminal [F8]"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>[F8]</span>
            </button>
          </div>
        </div>

        {/* Mobile & Tablet Segmented Tab Switcher */}
        <div className="lg:hidden px-3 py-2 bg-zinc-900/90 border-b border-zinc-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800 w-full">
            <button
              type="button"
              onClick={() => setMobileTab('CATALOG')}
              className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                mobileTab === 'CATALOG'
                  ? 'bg-amber-500 text-zinc-950 font-bold shadow'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Wine className="w-3.5 h-3.5" />
              <span>Catálogo ({filteredProducts.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileTab('CART')}
              className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                mobileTab === 'CART'
                  ? 'bg-amber-500 text-zinc-950 font-bold shadow'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <ShoppingCart className="w-3.5 h-3.5" />
              <span>Carrinho ({cartItems.reduce((acc, it) => acc + (it.weightKg ? 1 : it.quantity), 0)})</span>
              {cartItems.length > 0 && (
                <span className="text-[10px] font-mono font-bold bg-zinc-900 text-amber-400 px-1.5 py-0.5 rounded ml-0.5">
                  R$ {grandTotal.toFixed(2)}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Top Search & Filter Bar */}
        <div className="p-4 border-b border-zinc-800 bg-zinc-900/50 flex flex-col sm:flex-row items-center gap-3 shrink-0">
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              id="input-search-product"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Escanear código de barras (EAN) ou buscar pelo nome..."
              className="w-full pl-9 pr-4 py-2 bg-zinc-900 border border-zinc-700/80 rounded-xl text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-amber-500 transition-colors font-mono"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              onClick={() => {
                const weighed = products.find((p) => p.isWeighed);
                if (weighed) handleOpenScale(weighed);
              }}
              className="px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200 border border-zinc-700 flex items-center gap-1.5 transition-colors whitespace-nowrap"
              title="Abrir Balança Digital Toledo/Filizola [F9]"
            >
              <Scale className="w-3.5 h-3.5 text-amber-400" />
              <span>Balança [F9]</span>
            </button>

            {lastCompletedOrder && (
              <button
                onClick={() => setReceiptModalOpen(true)}
                className="px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200 border border-zinc-700 flex items-center gap-1.5 transition-colors whitespace-nowrap"
                title="Reimprimir último cupom emitido"
              >
                <Printer className="w-3.5 h-3.5 text-zinc-300" />
                <span>Último Cupom</span>
              </button>
            )}
          </div>
        </div>

        {/* Categories Bar with Navigation Arrows */}
        <div className="border-b border-zinc-800/80 bg-zinc-950 flex items-center shrink-0 px-2 sm:px-3 relative">
          <button
            type="button"
            onClick={() => handleScrollCategories('left')}
            className="p-1.5 sm:p-2 rounded-lg bg-zinc-900 hover:bg-zinc-850 active:scale-95 text-zinc-400 hover:text-amber-400 border border-zinc-800 transition-all shrink-0 shadow-sm z-10 mr-1.5"
            title="Voltar categorias"
            aria-label="Voltar categorias"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div
            ref={categoriesRef}
            className="flex-1 py-2.5 overflow-x-auto flex items-center gap-2 scrollbar-none scroll-smooth"
          >
            {(categories || []).map((cat) => {
              const isSelected = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all flex items-center gap-1.5 shrink-0 ${
                    isSelected
                      ? 'bg-amber-500 text-zinc-950 font-bold shadow-md shadow-amber-500/20'
                      : 'bg-zinc-900 hover:bg-zinc-850 text-zinc-400 hover:text-zinc-200 border border-zinc-800'
                  }`}
                >
                  {cat.icon && <cat.icon className="w-3.5 h-3.5" />}
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => handleScrollCategories('right')}
            className="p-1.5 sm:p-2 rounded-lg bg-zinc-900 hover:bg-zinc-850 active:scale-95 text-zinc-400 hover:text-amber-400 border border-zinc-800 transition-all shrink-0 shadow-sm z-10 ml-1.5"
            title="Avançar categorias"
            aria-label="Avançar categorias"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Alerta de estoque insuficiente */}
        {stockAlert && (
          <div className="mx-3 sm:mx-4 mt-2 px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-semibold flex items-center justify-between gap-2 shrink-0">
            <span>{stockAlert}</span>
            <button type="button" onClick={() => setStockAlert(null)} className="text-rose-300 hover:text-white cursor-pointer">×</button>
          </div>
        )}

        {/* Product Touch Grid */}
        <div className="flex-1 min-h-0 p-2.5 sm:p-4 pb-28 sm:pb-32 lg:pb-4 overflow-y-auto overscroll-contain grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-2.5 sm:gap-3 content-start">
          {/* Cards de Combos Inteligentes Ativos */}
          {filteredSmartCombos.map((combo) => {
            const maxCombos = computeMaxAssemblableCombos(combo, products);
            return (
              <div
                key={combo.id}
                onClick={() => setSelectedSmartCombo(combo)}
                className="bg-gradient-to-b from-purple-950/35 to-zinc-900 border border-purple-500/40 hover:border-amber-400/70 rounded-2xl p-3 flex flex-col justify-between transition-all cursor-pointer group shadow-sm hover:shadow-lg"
              >
                <div>
                  <div className="flex items-center justify-between gap-1.5 mb-2">
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-purple-500/25 text-purple-200 border border-purple-500/40 truncate">
                      {combo.category}
                    </span>
                    <span
                      className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md border shrink-0 ${
                        maxCombos > 0
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                          : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                      }`}
                    >
                      {maxCombos > 0 ? `${maxCombos} disp.` : 'Falta item'}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-zinc-950/80 border border-zinc-800/80 mb-2">
                    <div className="flex items-center gap-1.5 text-amber-300 mb-1">
                      <Layers className="w-4 h-4 shrink-0" />
                      <h3 className="font-bold text-xs text-zinc-100 line-clamp-2 leading-tight">{combo.name}</h3>
                    </div>
                    {combo.description && (
                      <p className="text-[10px] text-zinc-400 line-clamp-3 leading-snug">{combo.description}</p>
                    )}
                  </div>
                </div>

                <div className="pt-2.5 border-t border-zinc-800/80 flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] text-purple-300 block">Combo Promocional:</span>
                    <span className="text-sm font-bold font-mono text-emerald-400">
                      R$ {(combo.basePrice || 0).toFixed(2)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedSmartCombo(combo);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Montar</span>
                  </button>
                </div>
              </div>
            );
          })}

          {/* Cards de Copões (5. Especialidades da Adega) */}
          {filteredCopoes.map((copao) => {
            const maxCopoes = computeMaxCopoesDisponiveis(copao, products);
            return (
              <div
                key={copao.id}
                onClick={() => handleAddCopaoToCart(copao)}
                className="bg-gradient-to-b from-amber-950/35 to-zinc-900 border border-amber-500/40 hover:border-amber-400 rounded-2xl p-3 flex flex-col justify-between transition-all cursor-pointer group shadow-sm hover:shadow-lg"
              >
                <div>
                  <div className="flex items-center justify-between gap-1.5 mb-2">
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 border border-amber-500/40 truncate">
                      Copão ({copao.volumeDoseMl}ml)
                    </span>
                    <span
                      className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md border shrink-0 ${
                        maxCopoes > 0
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                          : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                      }`}
                    >
                      {maxCopoes > 0 ? `${maxCopoes} disp.` : 'Sem estoque'}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-zinc-950/80 border border-zinc-800/80 mb-2">
                    <div className="flex items-center gap-1.5 text-amber-300 mb-1">
                      <Wine className="w-4 h-4 shrink-0" />
                      <h3 className="font-bold text-xs text-zinc-100 line-clamp-2 leading-tight">{copao.nome}</h3>
                    </div>
                    <p className="text-[10px] text-zinc-400 line-clamp-2 leading-snug">
                      {copao.itens.map((c) => `${c.quantidade}${c.unidadeMedida} ${c.produtoNome}`).join(' + ')}
                    </p>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-zinc-800/80 flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] text-amber-300 block">Preço Copão:</span>
                    <span className="text-sm font-bold font-mono text-emerald-400">
                      R$ {copao.precoCopao.toFixed(2)}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={maxCopoes <= 0}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleAddCopaoToCart(copao);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-zinc-800 disabled:text-zinc-500 text-zinc-950 font-bold text-xs flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Vender</span>
                  </button>
                </div>
              </div>
            );
          })}

          {(filteredProducts || []).map((product) => {
            const openBottlePercent = product.isFractionable && product.bottleVolumeMl 
              ? Math.round(((product.openBottleVolumeMl || 0) / product.bottleVolumeMl) * 100)
              : 0;
            const breakdown = getStockBreakdown(product);
            const allowUnit = canSellByUnit(product);
            const allowPack = canSellByPack(product);
            const packLabel = getPackLabel(product);
            const normalPackPrice = getNormalPackPrice(product);

            return (
              <div
                key={product.id}
                onClick={() => {
                  if (product.isWeighed) {
                    handleOpenScale(product);
                  } else if (allowPack) {
                    openProductSaleSelector(product);
                  }
                }}
                className={`bg-zinc-900 border border-zinc-800 rounded-2xl p-3 flex flex-col justify-between hover:border-zinc-700 transition-all group shadow-sm hover:shadow-lg ${
                  (allowPack || product.isWeighed) ? 'cursor-pointer' : ''
                }`}
              >
                <div>
                  <div className="relative h-32 w-full rounded-xl overflow-hidden mb-2.5 bg-zinc-950">
                    <img
                      src={product.image}
                      alt={product.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute top-2 right-2 bg-zinc-950/85 backdrop-blur-md px-2 py-0.5 rounded-md text-[10px] font-mono text-zinc-200 border border-zinc-800 text-right">
                      <div>{breakdown.totalUnits} un</div>
                      {breakdown.unitsPerPackage > 1 && (
                        <div className="text-[9px] text-cyan-300 font-semibold">
                          {breakdown.fullPacks} {packLabel.toLowerCase()}{breakdown.fullPacks === 1 ? '' : 's'}
                        </div>
                      )}
                    </div>

                    {product.isWeighed && (
                      <div className="absolute top-2 left-2 bg-amber-500/90 text-zinc-950 px-2 py-0.5 rounded-md text-[10px] font-bold font-mono shadow">
                        Balança Kg
                      </div>
                    )}

                    {product.isFractionable && (
                      <div className="absolute bottom-2 left-2 right-2 bg-zinc-950/90 backdrop-blur-md px-2 py-1 rounded-lg border border-amber-500/40 text-[10px]">
                        <div className="flex items-center justify-between text-amber-300 font-semibold mb-0.5">
                          <span className="flex items-center gap-1">
                            <Droplets className="w-3 h-3 text-amber-400" />
                            <span>Garrafa Aberta:</span>
                          </span>
                          <span>{product.openBottleVolumeMl}ml ({openBottlePercent}%)</span>
                        </div>
                        <div className="w-full bg-zinc-800 h-1.5 rounded-full overflow-hidden">
                          <div
                            className="bg-amber-500 h-full rounded-full transition-all"
                            style={{ width: `${openBottlePercent}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <h3 className="font-semibold text-xs text-zinc-100 line-clamp-2 leading-tight">
                    {product.name}
                  </h3>
                  <p className="text-[10px] text-zinc-500 font-mono mt-0.5">
                    EAN: {product.barcode}
                    {breakdown.unitsPerPackage > 1 ? ` • ${breakdown.unitsPerPackage} un/${packLabel.toLowerCase()}` : ''}
                  </p>
                </div>

                <div
                  className="pt-3 border-t border-zinc-800/80 mt-2 space-y-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  {product.isWeighed ? (
                    <div className="flex items-center justify-between gap-1.5">
                      <div>
                        <span className="text-[10px] text-zinc-400 block">Preço por Kg:</span>
                        <span className="text-sm font-bold font-mono text-zinc-100">
                          R$ {Number(product.pricePerKg || product.price || 0).toFixed(2)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleOpenScale(product)}
                        className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs flex items-center gap-1 transition-colors shadow-md cursor-pointer"
                      >
                        <Scale className="w-3.5 h-3.5" />
                        <span>Pesar</span>
                      </button>
                    </div>
                  ) : (
                    <>
                      {/* Linha Principal: Unidade (ou Fardo se exclusivo de fardo/caixa) */}
                      {allowUnit && (
                        <div className="flex items-center justify-between gap-1.5">
                          <div>
                            <span className="text-[10px] text-zinc-400 block">
                              {product.category === 'combos' || product.tipoProduto === 'COMBO' ? 'Combo:' : 'Unidade:'}
                            </span>
                            <span className="text-sm font-bold font-mono text-zinc-100">
                              R$ {Number(product.price || 0).toFixed(2)}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleAddToCart(product, false, undefined, 'UNIDADE', 1)}
                            className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs flex items-center gap-1 transition-colors shadow-md shadow-amber-500/10 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>{allowPack ? 'Unidade' : 'Adicionar'}</span>
                          </button>
                        </div>
                      )}

                      {/* Linha Fardo / Caixa */}
                      {allowPack && (
                        <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-zinc-800/40">
                          <div>
                            <span className="text-[10px] text-amber-300/90 block">
                              {packLabel} ({breakdown.unitsPerPackage} un):
                            </span>
                            <span className="text-xs font-bold font-mono text-amber-200">
                              R$ {normalPackPrice.toFixed(2)}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleAddToCart(product, false, undefined, 'FARDO', 1)}
                            className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-amber-300 border border-amber-500/30 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>{packLabel}</span>
                          </button>
                        </div>
                      )}
                    </>
                  )}

                  {/* Dose Button if fractionable */}
                  {product.isFractionable && product.pricePerDose && (
                    <div className="flex items-center justify-between pt-1 border-t border-zinc-800/40">
                      <div>
                        <span className="text-[10px] text-amber-400/90 block">
                          Dose ({product.doseVolumeMl}ml):
                        </span>
                        <span className="text-xs font-bold font-mono text-amber-300">
                          R$ {(product.pricePerDose ?? 0).toFixed(2)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAddToCart(product, true)}
                        className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-amber-400 border border-amber-500/30 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <Droplets className="w-3 h-3" />
                        <span>+ Dose</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        {/* Floating Mobile Cart Bar when in Catalog mode */}
        {cartItems.length > 0 && (
          <div className="lg:hidden p-3 mb-14 sm:mb-16 bg-zinc-950/95 border-t border-zinc-800 flex items-center justify-between gap-3 shadow-2xl shrink-0 backdrop-blur-md">
            <div>
              <div className="text-[11px] text-zinc-400 font-medium">
                {cartItems.reduce((acc, it) => acc + (it.weightKg ? 1 : it.quantity), 0)} itens no carrinho
              </div>
              <div className="text-base font-bold font-mono text-emerald-400">
                R$ {grandTotal.toFixed(2)}
              </div>
            </div>
            <button
              onClick={() => setMobileTab('CART')}
              className="py-2 px-3.5 bg-amber-500 hover:bg-amber-400 active:scale-95 text-zinc-950 font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-lg transition-transform cursor-pointer"
            >
              <ShoppingCart className="w-4 h-4" />
              <span>Ver Carrinho</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Dynamic Cart Panel (Right) */}
      <div className={`${mobileTab === 'CART' ? 'flex flex-1' : 'hidden lg:flex'} w-full lg:w-[340px] xl:w-96 bg-zinc-900 border-t lg:border-t-0 lg:border-l border-zinc-800 flex-col justify-between shrink-0 shadow-2xl h-full min-h-0 overflow-hidden`}>
        {/* Cart Header */}
        <div className="p-3 sm:p-4 border-b border-zinc-800 bg-zinc-950 shrink-0">
          <div className="flex items-center justify-between mb-2.5 lg:hidden">
            <button
              onClick={() => setMobileTab('CATALOG')}
              className="flex items-center gap-1.5 text-xs text-amber-400 hover:text-amber-300 font-bold py-1 px-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar ao Catálogo</span>
            </button>
            <span className="text-xs font-mono text-zinc-400">
              Total: <strong className="text-emerald-400">R$ {grandTotal.toFixed(2)}</strong>
            </span>
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-4 h-4 text-amber-400" />
              <h2 className="font-bold text-sm text-zinc-100 font-serif">Comanda Frente de Caixa</h2>
              <span className="text-[10px] bg-amber-500/20 text-amber-400 px-1.5 py-0.2 rounded font-bold">
                {cartItems.length}
              </span>
            </div>

            {cartItems.length > 0 && (
              <button
                onClick={handleClearCart}
                className="text-zinc-400 hover:text-rose-400 text-xs flex items-center gap-1 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Limpar</span>
              </button>
            )}
          </div>
        </div>

        {/* Cart Item List */}
        <div className="flex-1 min-h-0 p-2.5 sm:p-3 overflow-y-auto overscroll-contain space-y-2">
          {cartItems.length === 0 ? (
            <div className="h-full min-h-[100px] flex flex-col items-center justify-center text-center p-3 sm:p-4 text-zinc-500 space-y-1.5">
              <ShoppingCart className="w-8 h-8 sm:w-10 sm:h-10 text-zinc-700 stroke-[1.5]" />
              <p className="text-xs font-medium">O carrinho do caixa está vazio.</p>
              <p className="text-[11px] text-zinc-600 max-w-[240px]">
                Toque nos produtos, aponte o leitor de código de barras ou use a balança.
              </p>
            </div>
          ) : (
            (cartItems || []).map((item, index) => (
              <div
                key={index}
                className="p-2.5 rounded-xl bg-zinc-950/80 border border-zinc-800/80 flex items-center justify-between gap-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-xs text-zinc-100 truncate">
                      {item.product.name}
                    </span>
                  </div>
                  <div className="flex items-center flex-wrap gap-1.5 text-[11px] mt-0.5">
                    {item.isDose ? (
                      <span className="text-amber-400 font-medium flex items-center gap-0.5">
                        <Droplets className="w-3 h-3" />
                        Dose {item.product.doseVolumeMl}ml
                      </span>
                    ) : item.weightKg ? (
                      <span className="text-cyan-400 font-medium font-mono">
                        {(item.weightKg ?? 0).toFixed(3)}kg (Balança)
                      </span>
                    ) : item.copaoSnapshot ? (
                      <span className="text-amber-300 font-semibold flex items-center gap-1">
                        <Wine className="w-3 h-3" />
                        Copão ({item.copaoSnapshot.doseVolumeMl}ml / {item.copaoSnapshot.bottleVolumeMl}ml)
                      </span>
                    ) : item.comboSelection ? (
                      <span className="text-purple-300 font-semibold flex items-center gap-1">
                        <Layers className="w-3 h-3" />
                        Combo (Base R$ {item.comboSelection.basePrice.toFixed(2)}
                        {item.comboSelection.adjustmentTotal > 0 ? ` + Adic R$ ${item.comboSelection.adjustmentTotal.toFixed(2)}` : ''}
                        {item.comboSelection.extrasTotal > 0 ? ` + Extras R$ ${item.comboSelection.extrasTotal.toFixed(2)}` : ''})
                      </span>
                    ) : item.saleMode === 'FARDO' ? (
                      <span className="text-amber-300 font-semibold">
                        {getPackLabel(item.product)} ({item.unitsPerPack || 1} un → {item.quantity * (item.unitsPerPack || 1)} un)
                      </span>
                    ) : (
                      <span className="text-zinc-400">Unidade</span>
                    )}
                    <span className="text-zinc-500 font-mono">
                      x R$ {(item.unitPrice ?? 0).toFixed(2)}
                    </span>
                  </div>
                  {item.comboSelection && (
                    <div className="text-[10px] text-zinc-400 mt-1 leading-tight">
                      {item.comboSelection.chosenComponents.map((c, idx) => (
                        <span key={idx} className="inline-block mr-2">
                          • {c.quantityPerCombo * item.quantity}x {c.productName}
                        </span>
                      ))}
                    </div>
                  )}
                  {item.copaoSnapshot && (
                    <div className="text-[10px] text-zinc-400 mt-1 leading-tight">
                      {item.copaoSnapshot.composicao.map((c, idx) => (
                        <span key={idx} className="inline-block mr-2">
                          • {c.quantidade * item.quantity}{c.unidadeMedida} {c.produtoNome}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Quantity Controls */}
                {!item.weightKg ? (
                  <div className="flex items-center gap-1 bg-zinc-900 border border-zinc-700 rounded-lg p-0.5">
                    <button
                      onClick={() => handleUpdateQuantity(index, -1)}
                      className="p-1 text-zinc-400 hover:text-zinc-200"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-6 text-center text-xs font-mono font-bold text-zinc-100">
                      {item.quantity}
                    </span>
                    <button
                      onClick={() => handleUpdateQuantity(index, 1)}
                      className="p-1 text-zinc-400 hover:text-zinc-200"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => requestRemoveItem(index)}
                    className="text-zinc-500 hover:text-rose-400 p-1"
                    title="Cancelar item pesado"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}

                <div className="text-right font-mono font-bold text-xs text-zinc-100 min-w-[65px]">
                  R$ {(item.totalPrice ?? 0).toFixed(2)}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Cart Summary & Checkout Action */}
        <div className="p-3 sm:p-4 pb-24 lg:pb-4 border-t border-zinc-800 bg-zinc-950 space-y-2 sm:space-y-3 shrink-0">
          {/* Quick Discounts */}
          <div className="flex items-center justify-between text-xs">
            <span className="text-zinc-400 flex items-center gap-1">
              <Tag className="w-3.5 h-3.5 text-zinc-500" />
              <span>Desconto:</span>
            </span>
            <div className="flex items-center gap-1">
              {[0, 5, 10].map((pct) => (
                <button
                  key={pct}
                  onClick={() => setDiscountPercent(pct)}
                  className={`px-2 py-0.5 rounded text-[10px] font-semibold transition-colors ${
                    discountPercent === pct
                      ? 'bg-amber-500 text-zinc-950 font-bold'
                      : 'bg-zinc-800 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {pct === 0 ? '0%' : `${pct}%`}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1 text-xs">
            <div className="flex justify-between text-zinc-400">
              <span>Subtotal:</span>
              <span className="font-mono">R$ {(rawSubtotal ?? 0).toFixed(2)}</span>
            </div>
            {discountValue > 0 && (
              <div className="flex justify-between text-emerald-400 font-medium">
                <span>Desconto Aplicado ({discountPercent}%):</span>
                <span className="font-mono">- R$ {(discountValue ?? 0).toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between items-center text-sm sm:text-base font-bold text-zinc-100 pt-1.5 border-t border-zinc-800">
              <span>Total a Receber:</span>
              <span className="text-amber-400 font-mono text-base sm:text-lg">
                R$ {(grandTotal ?? 0).toFixed(2)}
              </span>
            </div>
          </div>

          <button
            id="btn-open-checkout"
            onClick={() => setCheckoutModalOpen(true)}
            disabled={cartItems.length === 0}
            className={`w-full py-2.5 sm:py-3 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all ${
              cartItems.length === 0
                ? 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                : 'bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-zinc-950 shadow-lg shadow-amber-950/50 cursor-pointer active:scale-[0.99]'
            }`}
          >
            <span>Cobrar & Emitir NFC-e</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Modal de Seleção: Unidade / Fardo com Conversão Automática */}
      {saleSelectorProduct && (() => {
        const prod = saleSelectorProduct;
        const breakdown = getStockBreakdown(prod);
        const allowUnit = canSellByUnit(prod);
        const allowPack = canSellByPack(prod);
        const packLabel = getPackLabel(prod);
        const safeQty = Math.max(1, Math.floor(Number(selectorQty) || 1));

        const isPackMode = selectorMode === 'FARDO' && allowPack;
        const packPricing = resolvePackPricing(prod, safeQty);
        const unitPriceSelected = isPackMode
          ? packPricing.unitPrice
          : Number(prod.price) || 0;
        const unitsToDeduct = isPackMode ? packPricing.unitsDeducted : safeQty;
        const totalSelected = Number((safeQty * unitPriceSelected).toFixed(2));
        const remainingAfterCart = Math.max(0, breakdown.totalUnits - getCartUnitsUsedForProduct(prod.id, cartItems));
        const exceedsStock = breakdown.totalUnits > 0 && unitsToDeduct > remainingAfterCart;

        return (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4">
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl max-w-md w-full max-h-[92dvh] overflow-y-auto shadow-2xl animate-in fade-in zoom-in-95 duration-150">
              <div className="px-5 py-4 border-b border-zinc-800 bg-zinc-950 flex items-center justify-between">
                <div className="min-w-0 pr-3">
                  <p className="text-[11px] uppercase tracking-wider font-bold text-amber-400">Selecionar Tipo de Venda</p>
                  <h3 className="text-sm font-bold text-white truncate">{prod.name}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSaleSelectorProduct(null)}
                  className="text-zinc-400 hover:text-white text-sm px-2 py-1 rounded-lg bg-zinc-800 cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs">
                {/* Estoque em unidades e equivalente em fardos */}
                <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3 flex items-center justify-between">
                  <div>
                    <span className="text-zinc-400 block text-[11px]">Estoque disponível:</span>
                    <span className="text-sm font-bold text-white font-mono">
                      {breakdown.totalUnits} unidades
                    </span>
                    {breakdown.unitsPerPackage > 1 && (
                      <span className="text-cyan-300 font-semibold ml-1.5">
                        ({breakdown.fullPacks} {packLabel.toLowerCase()}{breakdown.fullPacks === 1 ? '' : 's'})
                      </span>
                    )}
                  </div>
                  {breakdown.unitsPerPackage > 1 && (
                    <span className="px-2 py-1 rounded bg-zinc-900 border border-zinc-800 text-[10px] font-mono text-amber-300">
                      1 {packLabel.toLowerCase()} = {breakdown.unitsPerPackage} un
                    </span>
                  )}
                </div>

                {/* Tipo de Venda */}
                <div className="space-y-2">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 block">
                    Tipo de Venda:
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={!allowUnit}
                      onClick={() => setSelectorMode('UNIDADE')}
                      className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        selectorMode === 'UNIDADE'
                          ? 'bg-amber-500/15 border-amber-500 text-amber-300 font-bold'
                          : 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                      }`}
                    >
                      <div className="text-xs">Unidade</div>
                      <div className="font-mono text-[11px] mt-0.5">R$ {Number(prod.price || 0).toFixed(2)}</div>
                    </button>

                    <button
                      type="button"
                      disabled={!allowPack}
                      onClick={() => setSelectorMode('FARDO')}
                      className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        selectorMode === 'FARDO'
                          ? 'bg-amber-500/15 border-amber-500 text-amber-300 font-bold'
                          : 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                      }`}
                    >
                      <div className="text-xs">{packLabel}</div>
                      <div className="font-mono text-[11px] mt-0.5">
                        {allowPack ? `R$ ${getNormalPackPrice(prod).toFixed(2)}` : 'N/A'}
                      </div>
                    </button>
                  </div>
                </div>

                {/* Quantidade */}
                <div className="flex items-center justify-between bg-zinc-950 border border-zinc-800 rounded-xl p-3">
                  <div>
                    <span className="text-zinc-300 font-semibold block">
                      Quantidade ({isPackMode ? `${packLabel.toLowerCase()}(s)` : 'unidade(s)'}):
                    </span>
                    <span className="text-[11px] text-zinc-400">
                      Baixa no estoque: <strong className="text-white font-mono">{unitsToDeduct} unidades</strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectorQty((q) => Math.max(1, q - 1))}
                      className="w-8 h-8 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white font-bold flex items-center justify-center cursor-pointer"
                    >
                      -
                    </button>
                    <input
                      type="number"
                      min={1}
                      value={safeQty}
                      onChange={(e) => setSelectorQty(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
                      className="w-16 text-center bg-zinc-900 border border-zinc-700 rounded-lg py-1.5 text-sm font-mono font-bold text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setSelectorQty((q) => q + 1)}
                      className="w-8 h-8 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white font-bold flex items-center justify-center cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>

                {exceedsStock && (
                  <div className="p-2.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-300 text-[11px] font-semibold">
                    A quantidade selecionada ({unitsToDeduct} un) excede o estoque disponível ({remainingAfterCart} un restantes).
                  </div>
                )}

                {/* Total */}
                <div className="flex items-center justify-between pt-2 border-t border-zinc-800">
                  <div>
                    <span className="text-[11px] text-zinc-400 block">Total:</span>
                    <span className="text-lg font-black font-mono text-emerald-400">
                      R$ {totalSelected.toFixed(2)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSaleSelectorProduct(null)}
                      className="px-3.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-semibold cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={exceedsStock}
                      onClick={() => {
                        handleAddToCart(prod, false, undefined, selectorMode, safeQty);
                        setSaleSelectorProduct(null);
                      }}
                      className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-zinc-700 disabled:text-zinc-400 text-zinc-950 font-bold cursor-pointer"
                    >
                      Adicionar ao Carrinho
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Peripherals & Checkout Modals */}
      <ScaleModal
        isOpen={scaleModalOpen}
        onClose={() => setScaleModalOpen(false)}
        product={scaleProduct}
        onConfirmWeight={handleConfirmWeight}
      />

      <CheckoutModal
        isOpen={checkoutModalOpen}
        onClose={() => setCheckoutModalOpen(false)}
        cartItems={cartItems}
        subtotal={rawSubtotal}
        discount={discountValue}
        total={grandTotal}
        onConfirmSale={handleFinishCheckout}
      />

      <ThermalReceiptModal
        isOpen={receiptModalOpen}
        onClose={() => setReceiptModalOpen(false)}
        order={lastCompletedOrder}
        store={activeStore}
      />

      <SmartComboSelectorModal
        isOpen={Boolean(selectedSmartCombo)}
        onClose={() => setSelectedSmartCombo(null)}
        combo={selectedSmartCombo}
        products={products}
        alreadyReservedUnits={getCartReservedUnitsMap(cartItems)}
        onConfirmAddCombo={handleConfirmSmartCombo}
      />

      {/* Cash Movement Modals */}
      <SangriaModal
        isOpen={sangriaModalOpen}
        onClose={() => setSangriaModalOpen(false)}
      />

      <SuprimentoModal
        isOpen={suprimentoModalOpen}
        onClose={() => setSuprimentoModalOpen(false)}
      />

      <BlindCashCloseModal
        isOpen={blindCloseModalOpen}
        onClose={() => setBlindCloseModalOpen(false)}
      />

      <ManagerAuthModal
        isOpen={managerAuthOpen}
        title="Autorização para Cancelamento"
        description="O cancelamento de itens na comanda requer autorização e PIN do Gerente de Turno ou Super Admin."
        onAuthorized={() => {
          if (pendingCancelItemIndex === -1) {
            setCartItems([]);
            setDiscountPercent(0);
          } else if (pendingCancelItemIndex !== null) {
            handleRemoveItem(pendingCancelItemIndex);
          }
        }}
        onClose={() => {
          setManagerAuthOpen(false);
          setPendingCancelItemIndex(null);
        }}
      />
    </div>
  );
};
