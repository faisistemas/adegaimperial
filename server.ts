import express, { Request, Response } from 'express';
import path from 'path';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { getSupabaseServerClient, getSupabaseConfigStatus } from './server/supabase';

dotenv.config({ path: '.env.local' });
dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  // JSON Body parser
  app.use(express.json({ limit: '10mb' }));

  // ========================================================
  // API Routes: Supabase Status & Backend Persistence
  // ========================================================

  // Health check
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // Supabase Configuration Status
  app.get('/api/supabase/status', async (_req: Request, res: Response) => {
    const status = getSupabaseConfigStatus();
    const supabase = getSupabaseServerClient();

    if (!supabase) {
      return res.json({
        ...status,
        connected: false,
        message: 'Variáveis de ambiente do Supabase (SUPABASE_URL e SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY) não detectadas.',
      });
    }

    try {
      // Test basic connection
      const { error } = await supabase.from('produtos').select('count', { count: 'exact', head: true });
      if (error) {
        // Table might not exist yet, but connection was made to the project
        return res.json({
          ...status,
          connected: true,
          schemaReady: false,
          message: `Conectado ao Supabase! Porém tabela 'produtos' retornou: ${error.message}. Execute o script SQL para criar as tabelas.`,
        });
      }

      return res.json({
        ...status,
        connected: true,
        schemaReady: true,
        message: 'Conectado com sucesso ao banco de dados Supabase.',
      });
    } catch (err: any) {
      return res.json({
        ...status,
        connected: false,
        message: `Falha ao consultar Supabase: ${err.message || String(err)}`,
      });
    }
  });

  // Teste de tabelas no Supabase
  app.get('/api/test-tables', async (_req: Request, res: Response) => {
    const supabase = getSupabaseServerClient();
    if (!supabase) return res.json({ error: 'No supabase client' });

    const [produtos, pedidos, sessoes, mesas, comandas, clientes] = await Promise.all([
      supabase.from('produtos').select('count', { count: 'exact', head: true }),
      supabase.from('pedidos').select('count', { count: 'exact', head: true }),
      supabase.from('caixa_sessoes').select('count', { count: 'exact', head: true }),
      supabase.from('mesas').select('count', { count: 'exact', head: true }),
      supabase.from('comandas').select('count', { count: 'exact', head: true }),
      supabase.from('clientes').select('count', { count: 'exact', head: true })
    ]);

    return res.json({
      produtos: { error: produtos.error?.message, count: produtos.count },
      pedidos: { error: pedidos.error?.message, count: pedidos.count },
      sessoes: { error: sessoes.error?.message, count: sessoes.count },
      mesas: { error: mesas.error?.message, count: mesas.count },
      comandas: { error: comandas.error?.message, count: comandas.count },
      clientes: { error: clientes.error?.message, count: clientes.count },
    });
  });

  // Proxy: Buscar Produtos do Supabase (com fallback)
  app.get('/api/products', async (_req: Request, res: Response) => {
    const supabase = getSupabaseServerClient();
    if (!supabase) {
      return res.status(200).json({ source: 'local', products: [] });
    }

    try {
      const { data, error } = await supabase
        .from('produtos')
        .select('*')
        .order('name', { ascending: true });

      if (error) {
        return res.status(200).json({ source: 'local', error: error.message, products: [] });
      }

      const formatted = (data || []).map((p: any) => ({
        id: p.id,
        name: p.name,
        barcode: p.barcode,
        category: p.category,
        subcategory: p.subcategory,
        price: Number(p.price),
        costPrice: Number(p.cost_price || 0),
        stockUnits: Number(p.stock_units || 0),
        image: p.image,
        isFractionable: Boolean(p.is_fractionable),
        bottleVolumeMl: p.bottle_volume_ml,
        doseVolumeMl: p.dose_volume_ml,
        pricePerDose: p.price_per_dose ? Number(p.price_per_dose) : undefined,
        openBottleVolumeMl: p.open_bottle_volume_ml,
        isWeighed: Boolean(p.is_weighed),
        pricePerKg: p.price_per_kg ? Number(p.price_per_kg) : undefined,
        minStockAlert: p.min_stock_alert ?? 5,
        ncm: p.ncm,
        cest: p.cest,
        cfop: p.cfop,
        cstIcms: p.cst_icms,
      }));

      return res.json({ source: 'supabase', products: formatted });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  // Proxy: Salvar / Atualizar Produto no Supabase
  app.post('/api/products', async (req: Request, res: Response) => {
    const supabase = getSupabaseServerClient();
    if (!supabase) {
      return res.status(200).json({ savedLocal: true, message: 'Operando localmente. Configure Supabase para persistir em nuvem.' });
    }

    try {
      const product = req.body;
      const { data, error } = await supabase
        .from('produtos')
        .upsert({
          id: product.id,
          name: product.name,
          barcode: product.barcode || `BAR-${product.id}`,
          category: product.category || 'GERAL',
          subcategory: product.subcategory || null,
          price: Number(product.price) || 0,
          cost_price: Number(product.costPrice ?? product.cost_price) || 0,
          stock_units: Number(product.stockUnits ?? product.stock_units) || 0,
          image: product.image || null,
          is_fractionable: Boolean(product.isFractionable),
          bottle_volume_ml: product.bottleVolumeMl || null,
          dose_volume_ml: product.doseVolumeMl || null,
          price_per_dose: product.pricePerDose || null,
          open_bottle_volume_ml: product.openBottleVolumeMl || null,
          is_weighed: Boolean(product.isWeighed),
          price_per_kg: product.pricePerKg || null,
          min_stock_alert: product.minStockAlert ?? 5,
          ncm: product.ncm || '2208.90.00',
          cest: product.cest || null,
          cfop: product.cfop || '5.405',
          cst_icms: product.cstIcms || '500',
          updated_at: new Date().toISOString(),
        })
        .select()
        .single();

      if (error) {
        console.error('[Supabase Product Error]', error);
        return res.status(400).json({ error: error.message });
      }

      return res.json({ success: true, product: data });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  // Proxy: Remover Produto no Supabase
  app.delete('/api/products/:id', async (req: Request, res: Response) => {
    const supabase = getSupabaseServerClient();
    if (!supabase) return res.json({ success: true });
    try {
      const { id } = req.params;
      await supabase.from('produtos').delete().eq('id', id);
      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  // Proxy: Buscar Pedidos / Vendas do Supabase
  app.get('/api/orders', async (_req: Request, res: Response) => {
    const supabase = getSupabaseServerClient();
    if (!supabase) {
      return res.status(200).json({ source: 'local', orders: [] });
    }

    try {
      const { data, error } = await supabase
        .from('pedidos')
        .select('*')
        .not('id', 'like', 'SYS_CONFIG_%')
        .order('created_at', { ascending: false });

      if (error) {
        return res.status(200).json({ source: 'local', error: error.message, orders: [] });
      }

      const formattedOrders = (data || []).map((row: any) => {
        const totalVal = Number(row.total || 0);
        const discountVal = Number(row.discount || 0);
        const paymentDetails = row.payment_details && typeof row.payment_details === 'object' ? row.payment_details : {};
        return {
          id: row.id,
          code: row.code || (row.nfce_number ? `#${row.nfce_number}` : `#${row.id.replace(/\D/g, '') || row.id}`),
          storeId: row.store_id || 'store-1',
          createdAt: row.created_at,
          items: Array.isArray(row.items) ? row.items : [],
          subtotal: row.subtotal !== null && row.subtotal !== undefined ? Number(row.subtotal) : (totalVal + discountVal),
          discount: discountVal,
          serviceFee: Number(row.service_fee || 0),
          deliveryFee: Number(row.delivery_fee || 0),
          total: totalVal,
          payment: {
            method: row.payment_method || 'DINHEIRO',
            amount: totalVal,
            ...paymentDetails,
          },
          status: row.status || 'COMPLETED',
          orderType: row.order_type || row.type || 'PDV_BALCAO',
          tableNumber: row.table_number ?? undefined,
          comandaNumber: row.comanda_number ?? undefined,
          customerName: row.customer_name,
          customerCpf: row.customer_cpf,
          operatorName: row.operator_name || 'Operador',
          nfceKey: row.nfce_key,
          nfceProtocol: row.nfce_protocol || undefined,
          devolucoes: Array.isArray(paymentDetails.devolucoes) ? paymentDetails.devolucoes : undefined,
        };
      });

      return res.json({ source: 'supabase', orders: formattedOrders });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  // Proxy: Salvar Nova Venda / Pedido no Supabase
  app.post('/api/orders', async (req: Request, res: Response) => {
    const supabase = getSupabaseServerClient();
    if (!supabase) {
      return res.status(200).json({ savedLocal: true, message: 'Gravado no armazenamento local.' });
    }

    try {
      const order = req.body;
      const dbOrder = {
        id: order.id,
        code: order.code || null,
        store_id: order.storeId || 'store-1',
        subtotal: Number(order.subtotal ?? ((Number(order.total) || 0) + (Number(order.discount) || 0))),
        discount: Number(order.discount) || 0,
        service_fee: Number(order.serviceFee) || 0,
        delivery_fee: Number(order.deliveryFee) || 0,
        total: Number(order.total) || 0,
        status: order.status || 'COMPLETED',
        type: order.orderType || order.type || 'PDV_BALCAO',
        order_type: order.orderType || order.type || 'PDV_BALCAO',
        table_number: order.tableNumber ?? null,
        comanda_number: order.comandaNumber ?? null,
        customer_name: order.customerName || null,
        customer_cpf: order.customerCpf || null,
        operator_name: order.operatorName || null,
        nfce_number: order.code ? String(order.code).replace(/\D/g, '') : null,
        nfce_key: order.nfceKey || null,
        nfce_protocol: order.nfceProtocol || null,
        payment_method: order.payment?.method || order.paymentMethod || 'DINHEIRO',
        payment_details: order.payment || null,
        items: order.items || [],
        created_at: new Date().toISOString(),
      };

      const { data, error } = await supabase
        .from('pedidos')
        .upsert(dbOrder)
        .select()
        .single();

      if (error) {
        console.error('[Supabase Order Error]', error);
        return res.status(400).json({ error: error.message });
      }

      // Sincroniza / atualiza os produtos vendidos na tabela produtos do Supabase
      if (Array.isArray(order.stockUpdates)) {
        for (const p of order.stockUpdates) {
          if (!p || !p.id) continue;
          try {
            await supabase
              .from('produtos')
              .update({
                stock_units: Math.max(0, Number(p.stockUnits) || 0),
                open_bottle_volume_ml: p.openBottleVolumeMl ?? null,
                updated_at: new Date().toISOString(),
              })
              .eq('id', p.id);
          } catch (errProd: any) {
            console.warn('[Sync Stock Warning]', errProd.message);
          }
        }
      } else if (Array.isArray(order.items) && order.items.length > 0) {
        for (const item of order.items) {
          if (item.comboSelection && Array.isArray(item.comboSelection.chosenComponents)) {
            const comboQty = Math.max(1, Number(item.quantity) || 1);
            for (const comp of item.comboSelection.chosenComponents) {
              if (!comp?.productId) continue;
              try {
                const { data: existingComp } = await supabase
                  .from('produtos')
                  .select('stock_units')
                  .eq('id', comp.productId)
                  .maybeSingle();
                if (!existingComp) continue;
                const deduct = (Number(comp.quantityPerCombo) || 0) * comboQty;
                const nextStock = Math.max(0, Number(existingComp.stock_units || 0) - deduct);
                await supabase
                  .from('produtos')
                  .update({ stock_units: nextStock, updated_at: new Date().toISOString() })
                  .eq('id', comp.productId);
              } catch (errComp: any) {
                console.warn('[Sync Combo Stock Warning]', errComp.message);
              }
            }
            continue;
          }
          if (item.copaoSnapshot && Array.isArray(item.copaoSnapshot.composicao)) {
            const copaoQty = Math.max(1, Number(item.quantity) || 1);
            for (const comp of item.copaoSnapshot.composicao) {
              if (!comp?.produtoId || comp.controleEstoqueAtivo === false) continue;
              try {
                const { data: existingComp } = await supabase
                  .from('produtos')
                  .select('stock_units, open_bottle_volume_ml, bottle_volume_ml')
                  .eq('id', comp.produtoId)
                  .maybeSingle();
                if (!existingComp) continue;
                const deduct = (Number(comp.quantidade) || 0) * copaoQty;
                if (deduct <= 0) continue;

                if (comp.unidadeMedida === 'ML') {
                  const bottleVol = Number(existingComp.bottle_volume_ml) || Number(item.copaoSnapshot.bottleVolumeMl) || 1000;
                  let openMl = Math.max(0, Number(existingComp.open_bottle_volume_ml) || 0);
                  let sealed = Math.max(0, Number(existingComp.stock_units) || 0);
                  if (openMl >= deduct) {
                    openMl -= deduct;
                  } else {
                    const deficit = deduct - openMl;
                    const toOpen = Math.ceil(deficit / bottleVol);
                    if (sealed >= toOpen) {
                      sealed -= toOpen;
                      openMl = toOpen * bottleVol - deficit;
                    } else {
                      sealed = 0;
                      openMl = 0;
                    }
                  }
                  await supabase
                    .from('produtos')
                    .update({ stock_units: sealed, open_bottle_volume_ml: openMl, updated_at: new Date().toISOString() })
                    .eq('id', comp.produtoId);
                } else {
                  const nextStock = Math.max(0, Number(existingComp.stock_units || 0) - deduct);
                  await supabase
                    .from('produtos')
                    .update({ stock_units: nextStock, updated_at: new Date().toISOString() })
                    .eq('id', comp.produtoId);
                }
              } catch (errComp: any) {
                console.warn('[Sync Copao Stock Warning]', errComp.message);
              }
            }
            continue;
          }
          if (item.product && item.product.id && !String(item.product.id).startsWith('scombo-sale-') && !String(item.product.id).startsWith('copao-sale-')) {
            const p = item.product;
            try {
              const { data: existingProd } = await supabase
                .from('produtos')
                .select('stock_units')
                .eq('id', p.id)
                .maybeSingle();

              const currentStock = existingProd
                ? Number(existingProd.stock_units)
                : Number(p.stockUnits || 0);

              const isPackSale = item.saleMode === 'FARDO';
              const packFactor = isPackSale
                ? Math.max(1, Number(item.unitsPerPack || p.unitsPerPackage || p.fatorConversaoEmbalagem || 1))
                : 1;
              const newStock = Math.max(0, currentStock - (Number(item.quantity) || 1) * packFactor);

              await supabase.from('produtos').upsert({
                id: p.id,
                name: p.name,
                barcode: p.barcode || `AUTO-${p.id}`,
                category: p.category || 'GERAL',
                subcategory: p.subcategory || null,
                price: Number(p.price) || 0,
                cost_price: Number(p.costPrice || 0),
                stock_units: newStock,
                image: p.image || null,
                is_fractionable: Boolean(p.isFractionable),
                bottle_volume_ml: p.bottleVolumeMl || null,
                dose_volume_ml: p.doseVolumeMl || null,
                price_per_dose: p.pricePerDose || null,
                open_bottle_volume_ml: p.openBottleVolumeMl || null,
                is_weighed: Boolean(p.isWeighed),
                price_per_kg: p.pricePerKg || null,
                min_stock_alert: p.minStockAlert ?? 5,
                ncm: p.ncm || '2208.90.00',
                cest: p.cest || null,
                cfop: p.cfop || '5.405',
                cst_icms: p.cstIcms || '500',
                updated_at: new Date().toISOString(),
              });
            } catch (errProd: any) {
              console.warn('[Sync Stock Warning]', errProd.message);
            }
          }
        }
      }

      return res.json({ success: true, order: data });
    } catch (err: any) {
      console.error('[API Orders Error]', err);
      return res.status(500).json({ error: err.message });
    }
  });

  // Proxy: Persistir Devolução de Venda no Supabase (status + histórico de devoluções)
  app.post('/api/orders/return', async (req: Request, res: Response) => {
    const supabase = getSupabaseServerClient();
    if (!supabase) {
      return res.status(200).json({ savedLocal: true });
    }

    try {
      const { orderId, status, paymentDetails, devolucoes } = req.body || {};
      if (!orderId || !status) {
        return res.status(400).json({ error: 'orderId e status são obrigatórios.' });
      }

      const { error: orderErr } = await supabase
        .from('pedidos')
        .update({
          status,
          payment_details: paymentDetails || null,
        })
        .eq('id', orderId);

      if (orderErr) {
        console.warn('[Supabase Return Order Update Error]', orderErr.message);
      }

      if (Array.isArray(devolucoes)) {
        const { error: devErr } = await supabase.from('pedidos').upsert({
          id: 'SYS_CONFIG_DEVOLUCOES',
          payment_method: 'SYSTEM',
          status: 'SYSTEM_CONFIG',
          items: devolucoes,
        });
        if (devErr) {
          console.warn('[Supabase Return List Upsert Error]', devErr.message);
        }
      }

      return res.json({ success: true });
    } catch (err: any) {
      console.error('[API Orders Return Error]', err);
      return res.status(500).json({ error: err.message });
    }
  });

  // ========================================================
  // Proxy: Usuários do Sistema (Supabase)
  // ========================================================
  app.get('/api/users', async (_req: Request, res: Response) => {
    const supabase = getSupabaseServerClient();
    if (!supabase) return res.status(200).json({ source: 'local', users: [] });

    try {
      const { data, error } = await supabase
        .from('usuarios')
        .select('*')
        .order('name', { ascending: true });

      if (error) {
        return res.status(200).json({ source: 'local', error: error.message, users: [] });
      }

      const formatted = (data || []).map((u: any) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        avatar: u.avatar || '/logo.jpg',
        pin: u.pin,
        storeId: u.store_id || 'store-1',
        phone: u.phone,
        whatsapp: u.whatsapp,
        cpfCnpj: u.cpf_cnpj,
      }));

      return res.json({ source: 'supabase', users: formatted });
    } catch (err: any) {
      return res.status(200).json({ source: 'local', error: err.message, users: [] });
    }
  });

  app.post('/api/users', async (req: Request, res: Response) => {
    const supabase = getSupabaseServerClient();
    const user = req.body;
    if (!user || !user.name) {
      return res.status(400).json({ error: 'Dados do usuário inválidos.' });
    }

    if (!supabase) {
      return res.status(200).json({ savedLocal: true, message: 'Operando localmente.' });
    }

    try {
      const dbUser = {
        id: user.id || `u-${Date.now()}`,
        name: user.name,
        email: user.email || '',
        role: user.role || 'WAITER',
        avatar: user.avatar || '/logo.jpg',
        pin: String(user.pin || ''),
        store_id: user.storeId || 'store-1',
        updated_at: new Date().toISOString(),
      };

      const { data, error } = await supabase
        .from('usuarios')
        .upsert(dbUser)
        .select()
        .single();

      if (error) {
        console.warn('[Supabase Users Upsert Warning]:', error.message);
        return res.status(200).json({ savedLocal: true, error: error.message });
      }

      return res.json({ success: true, user: data });
    } catch (err: any) {
      return res.status(200).json({ savedLocal: true, error: err.message });
    }
  });

  app.delete('/api/users/:id', async (req: Request, res: Response) => {
    const supabase = getSupabaseServerClient();
    const { id } = req.params;

    if (!supabase) return res.status(200).json({ savedLocal: true });

    try {
      const { error } = await supabase.from('usuarios').delete().eq('id', id);
      if (error) {
        return res.status(200).json({ savedLocal: true, error: error.message });
      }
      return res.json({ success: true });
    } catch (err: any) {
      return res.status(200).json({ savedLocal: true, error: err.message });
    }
  });

  // ========================================================
  // Proxy: Clientes (Supabase)
  // ========================================================
  app.get('/api/customers', async (_req: Request, res: Response) => {
    const supabase = getSupabaseServerClient();
    if (!supabase) return res.status(200).json({ source: 'local', customers: [] });

    try {
      const { data, error } = await supabase.from('clientes').select('*').order('name', { ascending: true });
      if (error) return res.status(200).json({ source: 'local', error: error.message, customers: [] });

      const formatted = (data || []).map((c: any) => ({
        id: c.id,
        name: c.name,
        cpf: c.cpf_cnpj || '',
        phone: c.phone || '',
        email: c.email || '',
        logradouro: c.address || '',
        totalSpent: Number(c.total_spent || 0),
        ordersCount: Number(c.orders_count || 0),
        saldoCreditoAtual: Number(c.credit_balance || 0),
        limiteCredito: Number(c.credit_balance || 500),
        loyaltyPoints: Number(c.loyalty_points || 0),
        status: 'ATIVO',
        nivelFidelidade: 'BRONZE',
        saldoCashback: 0,
        lastPurchaseDate: '-',
      }));

      return res.json({ source: 'supabase', customers: formatted });
    } catch (err: any) {
      return res.status(200).json({ source: 'local', error: err.message, customers: [] });
    }
  });

  app.post('/api/customers', async (req: Request, res: Response) => {
    const supabase = getSupabaseServerClient();
    const customer = req.body;
    if (!customer || !customer.name) return res.status(400).json({ error: 'Dados do cliente inválidos.' });
    if (!supabase) return res.status(200).json({ savedLocal: true });

    try {
      const formattedAddress =
        customer.address ||
        [customer.logradouro, customer.numero, customer.bairro, customer.cidade].filter(Boolean).join(', ');
      const dbCustomer = {
        id: customer.id || `cust-${Date.now()}`,
        name: customer.name,
        cpf_cnpj: customer.cpf || customer.cnpj || customer.cpfCnpj || null,
        phone: customer.phone || null,
        email: customer.email || null,
        address: formattedAddress || null,
        total_spent: customer.totalSpent || 0,
        orders_count: customer.ordersCount || 0,
        credit_balance: customer.saldoCreditoAtual ?? customer.creditBalance ?? 0,
        loyalty_points: customer.loyaltyPoints || 0,
        updated_at: new Date().toISOString(),
      };

      const { data, error } = await supabase.from('clientes').upsert(dbCustomer).select().single();
      if (error) return res.status(200).json({ savedLocal: true, error: error.message });

      return res.json({ success: true, customer: data });
    } catch (err: any) {
      return res.status(200).json({ savedLocal: true, error: err.message });
    }
  });

  // ========================================================
  // Sincronização em Lote de Todo o Sistema (Supabase)
  // ========================================================
  app.post('/api/sync', async (req: Request, res: Response) => {
    const supabase = getSupabaseServerClient();
    if (!supabase) {
      return res.json({
        synced: false,
        message: 'Supabase não configurado. Defina SUPABASE_URL e SUPABASE_ANON_KEY / SERVICE_ROLE_KEY.',
      });
    }

    try {
      const { products, orders, users, customers, tables, comandas } = req.body;
      let productsCount = 0;
      let ordersCount = 0;
      let usersCount = 0;
      let customersCount = 0;

      // 1. Produtos
      if (Array.isArray(products) && products.length > 0) {
        const formatted = products.map((p) => ({
          id: p.id,
          name: p.name,
          barcode: p.barcode || `BAR-${p.id}`,
          category: p.category || 'GERAL',
          subcategory: p.subcategory || null,
          price: Number(p.price) || 0,
          cost_price: Number(p.costPrice ?? p.cost_price) || 0,
          stock_units: Number(p.stockUnits ?? p.stock_units) || 0,
          image: p.image || null,
          is_fractionable: Boolean(p.isFractionable),
          bottle_volume_ml: p.bottleVolumeMl || null,
          dose_volume_ml: p.doseVolumeMl || null,
          price_per_dose: p.pricePerDose || null,
          open_bottle_volume_ml: p.openBottleVolumeMl || null,
          is_weighed: Boolean(p.isWeighed),
          price_per_kg: p.pricePerKg || null,
          min_stock_alert: p.minStockAlert ?? 5,
          ncm: p.ncm || '2208.90.00',
          cest: p.cest || null,
          cfop: p.cfop || '5.405',
          cst_icms: p.cstIcms || '500',
          updated_at: new Date().toISOString(),
        }));

        const { error: prodErr } = await supabase.from('produtos').upsert(formatted);
        if (!prodErr) productsCount = formatted.length;
        else console.warn('[Sync Produtos Error]', prodErr.message);
      }

      // 2. Pedidos
      if (Array.isArray(orders) && orders.length > 0) {
        const formattedOrders = orders
          .filter((o) => !o.id?.startsWith('SYS_CONFIG_'))
          .map((o) => ({
            id: o.id,
            customer_name: o.customerName || null,
            customer_cpf: o.customerCpf || null,
            items: o.items || [],
            total: Number(o.total) || 0,
            discount: Number(o.discount) || 0,
            payment_method: o.payment?.method || o.paymentMethod || 'DINHEIRO',
            status: o.status || 'COMPLETED',
            type: o.orderType || o.type || 'PDV_BALCAO',
            nfce_number: o.code ? String(o.code).replace(/\D/g, '') : null,
            nfce_key: o.nfceKey || null,
            created_at: o.createdAt ? new Date(o.createdAt).toISOString() : new Date().toISOString(),
          }));

        if (formattedOrders.length > 0) {
          const { error: ordErr } = await supabase.from('pedidos').upsert(formattedOrders);
          if (!ordErr) ordersCount = formattedOrders.length;
          else console.warn('[Sync Pedidos Error]', ordErr.message);
        }
      }

      // 3. Usuários
      if (Array.isArray(users) && users.length > 0) {
        const formattedUsers = users.map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email || '',
          role: u.role || 'WAITER',
          avatar: u.avatar || '/logo.jpg',
          pin: String(u.pin || ''),
          store_id: u.storeId || 'store-1',
          phone: u.phone || null,
          whatsapp: u.whatsapp || null,
          cpf_cnpj: u.cpfCnpj || null,
          updated_at: new Date().toISOString(),
        }));

        const { error: userErr } = await supabase.from('usuarios').upsert(formattedUsers);
        if (!userErr) usersCount = formattedUsers.length;
      }

      // 4. Clientes
      if (Array.isArray(customers) && customers.length > 0) {
        const formattedCustomers = customers.map((c) => ({
          id: c.id,
          name: c.name,
          cpf_cnpj: c.cpfCnpj || null,
          phone: c.phone || null,
          email: c.email || null,
          address: c.address || null,
          total_spent: c.totalSpent || 0,
          orders_count: c.ordersCount || 0,
          credit_balance: c.creditBalance || 0,
          loyalty_points: c.loyaltyPoints || 0,
          updated_at: new Date().toISOString(),
        }));

        const { error: custErr } = await supabase.from('clientes').upsert(formattedCustomers);
        if (!custErr) customersCount = formattedCustomers.length;
      }

      // 5. Mesas
      if (Array.isArray(tables) && tables.length > 0) {
        const formattedTables = tables.map((t) => ({
          id: t.id,
          number: t.number,
          name: t.name,
          status: t.status,
          guests_count: t.guestsCount || 0,
          total_amount: t.totalAmount || 0,
          waiter_name: t.waiterName || null,
          items: t.items || [],
          updated_at: new Date().toISOString(),
        }));
        await supabase.from('mesas').upsert(formattedTables);
      }

      // 6. Comandas
      if (Array.isArray(comandas) && comandas.length > 0) {
        const formattedComandas = comandas.map((c) => ({
          id: c.id,
          number: c.number,
          customer_name: c.customerName,
          customer_cpf: c.customerCpf || null,
          status: c.status,
          total_amount: c.totalAmount || 0,
          opened_at: c.openedAt || new Date().toISOString(),
          closed_at: c.closedAt || null,
          items: c.items || [],
        }));
        await supabase.from('comandas').upsert(formattedComandas);
      }

      return res.json({
        synced: true,
        productsCount,
        ordersCount,
        usersCount,
        customersCount,
        timestamp: new Date().toISOString(),
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  // ========================================================
  // Vite Integration & Static Serving
  // ========================================================
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Express Backend] Rodando na porta ${PORT} com suporte ao Supabase.`);
  });
}

startServer();
