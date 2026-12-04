import { 
  Customer, 
  Product, 
  Store, 
  Table, 
  User, 
  DevolucaoVenda, 
  ReservaMesaAmbiente,
  Fornecedor,
  PedidoCompra,
  RecebimentoMercadoria
} from '../types';

export const INITIAL_STORES: Store[] = [
  {
    id: 'store-1',
    name: 'AdeGaswg',
    cnpj: '',
    ie: '',
    address: '',
    city: '',
    state: '',
    phone: '',
    isHeadquarter: true,
  },
];

export const INITIAL_USERS: User[] = [
  {
    id: 'u-1',
    name: 'Administrador',
    email: 'admin@adegaswg.com.br',
    role: 'SUPER_ADMIN',
    avatar: '/logo.jpg',
    pin: '#Adegaswg2027*',
    storeId: 'store-1',
  },
];

export const INITIAL_PRODUCTS: Product[] = [];

export const INITIAL_TABLES: Table[] = Array.from({ length: 12 }, (_, i) => ({
  id: i + 1,
  number: i + 1,
  name: `Mesa ${String(i + 1).padStart(2, '0')} - ${i < 3 ? 'Salão' : i < 6 ? 'Deck Externo' : i < 9 ? 'Balcão VIP' : 'VIP Mezanino'}`,
  status: 'FREE',
  guestsCount: 0,
  capacity: i < 3 ? 4 : i < 6 ? 6 : i < 9 ? 2 : 8,
  totalAmount: 0,
  sector: i < 3 ? 'SALAO_PRINCIPAL' : i < 6 ? 'DECK_EXTERNO' : i < 9 ? 'BALCAO_VIP' : 'MEZANINO',
  posX: 120 + (i % 4) * 160,
  posY: 100 + Math.floor(i / 4) * 140,
  items: []
}));

export const INITIAL_CUSTOMERS: Customer[] = [];

export const INITIAL_DEVOLUCOES: DevolucaoVenda[] = [];

export const INITIAL_RESERVAS: ReservaMesaAmbiente[] = [];

export const INITIAL_FORNECEDORES: Fornecedor[] = [];

export const INITIAL_PEDIDOS_COMPRA: PedidoCompra[] = [];

export const INITIAL_RECEBIMENTOS_MERCADORIA: RecebimentoMercadoria[] = [];
