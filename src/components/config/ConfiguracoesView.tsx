import React, { useState, useEffect } from 'react';
import { 
  Settings, Building2, Clock, Calendar, Bell, 
  Shield, Save, CheckCircle2, Plus, Trash2, Wine,
  ShoppingCart, Truck, Droplets, LayoutGrid, FileText,
  UtensilsCrossed, Bike, ReceiptText, DollarSign, TrendingUp,
  BarChart3, Printer, Cpu, KeyRound, Check, RotateCcw, Lock, Upload, Layers
} from 'lucide-react';
import { useAdega, DEFAULT_MODULE_PERMISSIONS } from '../../context/AdegaContext';
import { UserRole } from '../../types';

interface DadosAdeGaswg {
  nome: string;
  cnpj: string;
  telefone: string;
  horarioFuncionamento: string;
  endereco: string;
  cidade?: string;
  estado?: string;
  logoUrl?: string;
}

const LEGACY_MOCK_VALUES = new Set([
  '12.345.678/0001-90',
  '(11) 98765-4321',
  '(11) 3088-9900',
  'Av. Paulista, 1500 - Bela Vista, São Paulo - SP',
  'Alameda Lorena, 1420 - Jardins',
  'Alameda Lorena, 1420 - Jardins, São Paulo - SP',
  'Alameda Lorena, 1420 - Jardins, São Paulo-SP',
]);

const sanitizeConfigValue = (val?: string) => {
  const trimmed = (val || '').trim();
  return LEGACY_MOCK_VALUES.has(trimmed) ? '' : trimmed;
};

interface HorarioDia {
  dia: string;
  abertura: string;
  fechamento: string;
  ativo: boolean;
}

interface FeriadoItem {
  id: string;
  data: string;
  descricao: string;
  aberto: boolean;
}

interface ModuleDef {
  id: string;
  label: string;
  description: string;
  badge?: string;
  icon: React.ElementType;
  defaultRoles: UserRole[];
}

const SYSTEM_MODULES: ModuleDef[] = [
  {
    id: 'vendas',
    label: 'Vendas e Clientes',
    description: 'PDV, Devoluções, CRM e Reservas',
    badge: 'Principal',
    icon: ShoppingCart,
    defaultRoles: ['SUPER_ADMIN', 'STORE_MANAGER', 'CASHIER'],
  },
  {
    id: 'combos',
    label: 'Combos Inteligentes',
    description: 'Cadastro de combos, grupos, adicionais e relatórios',
    badge: 'Novo',
    icon: Layers,
    defaultRoles: ['SUPER_ADMIN', 'STORE_MANAGER', 'CASHIER'],
  },
  {
    id: 'compras',
    label: 'Compras & Fornecedores',
    description: 'Fornecedores, Pedidos e Recebimento',
    badge: 'Novo',
    icon: Truck,
    defaultRoles: ['SUPER_ADMIN', 'STORE_MANAGER'],
  },
  {
    id: 'estoque',
    label: 'Produtos & Estoque',
    description: 'Lotes, Kardex e transferências',
    badge: 'Core',
    icon: Droplets,
    defaultRoles: ['SUPER_ADMIN', 'STORE_MANAGER'],
  },
  {
    id: 'mesas',
    label: 'Salão & Mesas',
    description: 'Mapa virtual de mesas e consumo',
    icon: LayoutGrid,
    defaultRoles: ['SUPER_ADMIN', 'STORE_MANAGER', 'CASHIER', 'WAITER'],
  },
  {
    id: 'comandas',
    label: 'Comandas',
    description: 'Fichas individuais por CPF',
    icon: FileText,
    defaultRoles: ['SUPER_ADMIN', 'STORE_MANAGER', 'CASHIER', 'WAITER'],
  },
  {
    id: 'kds',
    label: 'KDS Bar & Cozinha',
    description: 'Preparo com tempos e alertas',
    badge: 'Módulo 4',
    icon: UtensilsCrossed,
    defaultRoles: ['SUPER_ADMIN', 'STORE_MANAGER', 'CASHIER', 'WAITER'],
  },
  {
    id: 'delivery',
    label: 'Delivery & Motoboy',
    description: 'Despacho, rotas e taxa de entrega',
    icon: Bike,
    defaultRoles: ['SUPER_ADMIN', 'STORE_MANAGER', 'CASHIER', 'DELIVERY_COURIER'],
  },
  {
    id: 'fiscal',
    label: 'Fiscal & Sped',
    description: 'NFC-e, Sped .txt e Sintegra',
    badge: 'Brasil',
    icon: ReceiptText,
    defaultRoles: ['SUPER_ADMIN', 'STORE_MANAGER'],
  },
  {
    id: 'financeiro',
    label: 'Financeiro & Gestão',
    description: 'Caixa, Contas, Dashboard, Relatórios e Configurações',
    badge: 'Gestão',
    icon: DollarSign,
    defaultRoles: ['SUPER_ADMIN', 'STORE_MANAGER', 'CASHIER'],
  },
  {
    id: 'backoffice',
    label: 'Backoffice & DRE',
    description: 'DRE, Curva ABC, OFX e Compras',
    badge: 'Módulo 6',
    icon: TrendingUp,
    defaultRoles: ['SUPER_ADMIN', 'STORE_MANAGER'],
  },
  {
    id: 'dashboard',
    label: 'Rentabilidade',
    description: 'Doses vs Garrafas e Margens',
    icon: BarChart3,
    defaultRoles: ['SUPER_ADMIN', 'STORE_MANAGER'],
  },
  {
    id: 'impressoras',
    label: 'Impressoras Térmicas',
    description: 'PDV, Cozinha e Bar via Browser',
    badge: 'ESC/POS',
    icon: Printer,
    defaultRoles: ['SUPER_ADMIN', 'STORE_MANAGER', 'CASHIER'],
  },
  {
    id: 'perifericos',
    label: 'Periféricos & Balança',
    description: 'Toledo, ESC/POS e Leitor Barcode',
    badge: 'Módulo 2',
    icon: Cpu,
    defaultRoles: ['SUPER_ADMIN', 'STORE_MANAGER'],
  },
  {
    id: 'configuracoes',
    label: 'Configurações',
    description: 'Dados da AdeGaswg, horários e notificações',
    badge: 'Geral',
    icon: Settings,
    defaultRoles: ['SUPER_ADMIN', 'STORE_MANAGER'],
  },
];

const ROLES_LIST: { id: UserRole; label: string; handle: string; description: string }[] = [
  {
    id: 'SUPER_ADMIN',
    label: 'Administrador',
    handle: 'admin',
    description: 'Acesso total irrestrito a todos os módulos da adega',
  },
  {
    id: 'STORE_MANAGER',
    label: 'Gerente / Loja',
    handle: 'gerente',
    description: 'Gestão de estoque, compras, sangrias e relatórios',
  },
  {
    id: 'CASHIER',
    label: 'Operador de Caixa',
    handle: 'caixa',
    description: 'Frente de caixa (PDV Touch), recebimentos e emissão fiscal',
  },
  {
    id: 'WAITER',
    label: 'Garçom / Atendente',
    handle: 'garcom',
    description: 'Atendimento a mesas, comandas e lançamento rápido no salão',
  },
  {
    id: 'DELIVERY_COURIER',
    label: 'Motoboy / Delivery',
    handle: 'motoboy',
    description: 'Despacho de pedidos, rotas de entrega e confirmações',
  },
];

const STORAGE_KEY = 'adegaswg_configuracoes';

export const ConfiguracoesView: React.FC = () => {
  const { modulePermissions, updateModulePermissions, systemLogo, updateSystemLogo, activeStore, updateStoreConfig } = useAdega();
  const [activeSubTab, setActiveSubTab] = useState<'geral' | 'horarios' | 'feriados' | 'notificacoes' | 'auditoria' | 'permissoes'>('geral');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isSavingConfig, setIsSavingConfig] = useState(false);
  const [hasUnsavedDadosChanges, setHasUnsavedDadosChanges] = useState(false);

  // Estado de controle de permissões por cargo
  const [selectedRole, setSelectedRole] = useState<UserRole>('WAITER');
  const [hasUnsavedPermChanges, setHasUnsavedPermChanges] = useState(false);
  const [permFeedback, setPermFeedback] = useState<string | null>(null);
  const [tempPermissions, setTempPermissions] = useState<Record<string, UserRole[]>>(() => {
    return modulePermissions || DEFAULT_MODULE_PERMISSIONS;
  });

  useEffect(() => {
    if (modulePermissions && !hasUnsavedPermChanges) {
      setTempPermissions(modulePermissions);
    }
  }, [modulePermissions, hasUnsavedPermChanges]);

  const togglePermission = (moduleId: string) => {
    if (selectedRole === 'SUPER_ADMIN' && moduleId === 'configuracoes') {
      setPermFeedback('O cargo Administrador mantém acesso obrigatório a Configurações para evitar bloqueio do sistema.');
      setTimeout(() => setPermFeedback(null), 3500);
      return;
    }

    setTempPermissions((prev) => {
      const currentList = prev[moduleId] ?? SYSTEM_MODULES.find(m => m.id === moduleId)?.defaultRoles ?? [];
      const isCurrentlyAllowed = currentList.includes(selectedRole);
      const nextList = isCurrentlyAllowed
        ? currentList.filter(r => r !== selectedRole)
        : [...currentList, selectedRole];
      return {
        ...prev,
        [moduleId]: nextList,
      };
    });
    setHasUnsavedPermChanges(true);
  };

  const handleLiberarTodosCargo = () => {
    setTempPermissions((prev) => {
      const next = { ...prev };
      SYSTEM_MODULES.forEach((m) => {
        const cur = next[m.id] ?? m.defaultRoles;
        if (!cur.includes(selectedRole)) {
          next[m.id] = [...cur, selectedRole];
        }
      });
      return next;
    });
    setHasUnsavedPermChanges(true);
  };

  const handleBloquearTodosCargo = () => {
    setTempPermissions((prev) => {
      const next = { ...prev };
      SYSTEM_MODULES.forEach((m) => {
        if (selectedRole === 'SUPER_ADMIN' && m.id === 'configuracoes') {
          const cur = next[m.id] ?? m.defaultRoles;
          next[m.id] = cur.includes('SUPER_ADMIN') ? cur : [...cur, 'SUPER_ADMIN'];
          return;
        }
        const cur = next[m.id] ?? m.defaultRoles;
        next[m.id] = cur.filter(r => r !== selectedRole);
      });
      return next;
    });
    setHasUnsavedPermChanges(true);
  };

  const handleRestaurarPadraoCargo = () => {
    setTempPermissions((prev) => {
      const next = { ...prev };
      SYSTEM_MODULES.forEach((m) => {
        const cur = next[m.id] ?? m.defaultRoles;
        const shouldAllow = m.defaultRoles.includes(selectedRole);
        if (shouldAllow && !cur.includes(selectedRole)) {
          next[m.id] = [...cur, selectedRole];
        } else if (!shouldAllow && cur.includes(selectedRole)) {
          next[m.id] = cur.filter(r => r !== selectedRole);
        }
      });
      return next;
    });
    setHasUnsavedPermChanges(true);
  };

  const handleSalvarPermissoes = (e?: React.SyntheticEvent) => {
    if (e) e.preventDefault();
    updateModulePermissions(tempPermissions);
    setHasUnsavedPermChanges(false);
    const msg = 'Permissões de acesso por tipo de usuário salvas e sincronizadas com sucesso!';
    setFeedback(msg);
    setPermFeedback(msg);
    setTimeout(() => {
      setFeedback(null);
      setPermFeedback(null);
    }, 3500);
  };

  // 1. Dados Gerais da AdeGaswg
  const [dados, setDados] = useState<DadosAdeGaswg>(() => {
    let base: DadosAdeGaswg = {
      nome: activeStore?.name || 'AdeGaswg',
      cnpj: sanitizeConfigValue(activeStore?.cnpj),
      telefone: sanitizeConfigValue(activeStore?.phone),
      horarioFuncionamento: 'Seg a Dom: 10:00 - 02:00',
      endereco: sanitizeConfigValue(activeStore?.address),
      cidade: activeStore?.city || '',
      estado: activeStore?.state || '',
      logoUrl: systemLogo || '/logo.jpg',
    };
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_dados`) || localStorage.getItem(`adega_imperial_configuracoes_dados`);
      if (saved) {
        const parsed = JSON.parse(saved);
        base = {
          ...base,
          ...parsed,
          cnpj: sanitizeConfigValue(parsed.cnpj ?? base.cnpj),
          telefone: sanitizeConfigValue(parsed.telefone ?? base.telefone),
          endereco: sanitizeConfigValue(parsed.endereco ?? base.endereco),
        };
      }
    } catch (e) {
      // fallback
    }
    return base;
  });

  // Sincroniza dados da loja caso atualize do Supabase (enquanto não houver edição manual pendente)
  useEffect(() => {
    if (!activeStore || hasUnsavedDadosChanges) return;
    setDados((prev) => {
      const nextEndereco = sanitizeConfigValue(activeStore.address);
      const nextCnpj = sanitizeConfigValue(activeStore.cnpj);
      const nextTel = sanitizeConfigValue(activeStore.phone);
      const nextNome = activeStore.name || prev.nome;
      const nextCidade = activeStore.city || '';
      const nextEstado = activeStore.state || '';
      if (
        prev.nome === nextNome &&
        prev.cnpj === nextCnpj &&
        prev.telefone === nextTel &&
        prev.endereco === nextEndereco &&
        (prev.cidade || '') === nextCidade &&
        (prev.estado || '') === nextEstado
      ) {
        return prev;
      }
      return {
        ...prev,
        nome: nextNome,
        cnpj: nextCnpj,
        telefone: nextTel,
        endereco: nextEndereco,
        cidade: nextCidade,
        estado: nextEstado,
      };
    });
  }, [activeStore, hasUnsavedDadosChanges]);

  const updateDadosField = (patch: Partial<DadosAdeGaswg>) => {
    setHasUnsavedDadosChanges(true);
    setDados((prev) => ({ ...prev, ...patch }));
  };

  // Sincroniza logo caso mude externamente
  useEffect(() => {
    if (systemLogo && systemLogo !== dados.logoUrl) {
      setDados((prev) => ({ ...prev, logoUrl: systemLogo }));
    }
  }, [systemLogo]);

  // Upload da Logomarca
  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      alert('Por favor, selecione um arquivo de imagem válido (PNG, JPG, WEBP, SVG).');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result as string;
      if (!result) return;

      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_DIM = 600;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_DIM) {
            height = Math.round((height * MAX_DIM) / width);
            width = MAX_DIM;
          }
        } else {
          if (height > MAX_DIM) {
            width = Math.round((width * MAX_DIM) / height);
            height = MAX_DIM;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
          setDados((prev) => ({ ...prev, logoUrl: dataUrl }));
          updateSystemLogo(dataUrl);
        } else {
          setDados((prev) => ({ ...prev, logoUrl: result }));
          updateSystemLogo(result);
        }
        setFeedback('Logomarca atualizada com sucesso!');
        setTimeout(() => setFeedback(null), 3000);
      };
      img.onerror = () => {
        setDados((prev) => ({ ...prev, logoUrl: result }));
        updateSystemLogo(result);
        setFeedback('Logomarca atualizada!');
        setTimeout(() => setFeedback(null), 3000);
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // 2. Horários de Atendimento da Adega & Salão
  const [horarios, setHorarios] = useState<HorarioDia[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_horarios`);
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return [
      { dia: 'Segunda-feira', abertura: '10:00', fechamento: '00:00', ativo: true },
      { dia: 'Terça-feira', abertura: '10:00', fechamento: '00:00', ativo: true },
      { dia: 'Quarta-feira', abertura: '10:00', fechamento: '01:00', ativo: true },
      { dia: 'Quinta-feira', abertura: '10:00', fechamento: '02:00', ativo: true },
      { dia: 'Sexta-feira', abertura: '10:00', fechamento: '03:00', ativo: true },
      { dia: 'Sábado', abertura: '11:00', fechamento: '04:00', ativo: true },
      { dia: 'Domingo', abertura: '12:00', fechamento: '23:00', ativo: true },
    ];
  });

  // 3. Feriados e Datas Especiais
  const [feriados, setFeriados] = useState<FeriadoItem[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_feriados`);
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return [
      { id: '1', data: '2026-01-01', descricao: 'Confraternização Universal (Ano Novo)', aberto: false },
      { id: '2', data: '2026-04-21', descricao: 'Tiradentes - Degustação Especial', aberto: true },
      { id: '3', data: '2026-05-01', descricao: 'Dia do Trabalho', aberto: true },
      { id: '4', data: '2026-09-07', descricao: 'Independência do Brasil', aberto: true },
      { id: '5', data: '2026-11-15', descricao: 'Proclamação da República', aberto: true },
      { id: '6', data: '2026-12-25', descricao: 'Natal', aberto: false },
    ];
  });

  // 4. Notificações do Sistema da Adega
  const [notificacoes, setNotificacoes] = useState(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_notificacoes`);
      if (saved) return JSON.parse(saved);
    } catch {}
    return {
      notifWhatsapp: true,
      notifSms: false,
      alertaEstoqueBaixo: true,
      alertaFechamentoCaixa: true,
      relatorioDiarioEmail: true,
    };
  });

  // Salvar Dados
  const handleSalvar = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsSavingConfig(true);
    try {
      // Nunca guarda base64 gigante da logo dentro de _dados para evitar QuotaExceededError
      const { logoUrl: _omitLogo, ...dadosLeves } = dados;
      try {
        localStorage.setItem(`${STORAGE_KEY}_dados`, JSON.stringify(dadosLeves));
      } catch (errStorage) {
        console.warn('[Storage _dados Warning]', errStorage);
      }
      try {
        localStorage.setItem(`${STORAGE_KEY}_horarios`, JSON.stringify(horarios));
      } catch {}
      try {
        localStorage.setItem(`${STORAGE_KEY}_feriados`, JSON.stringify(feriados));
      } catch {}
      try {
        localStorage.setItem(`${STORAGE_KEY}_notificacoes`, JSON.stringify(notificacoes));
      } catch {}

      const result = await updateStoreConfig({
        name: dados.nome.trim() || activeStore.name,
        cnpj: dados.cnpj.trim(),
        phone: dados.telefone.trim(),
        address: dados.endereco.trim(),
        city: (dados.cidade || '').trim(),
        state: (dados.estado || '').trim().toUpperCase(),
      });

      if (dados.logoUrl) {
        updateSystemLogo(dados.logoUrl);
      }

      setHasUnsavedDadosChanges(false);
      setFeedback(
        result.cloudSynced
          ? 'Configurações da Adega salvas e sincronizadas no banco de dados!'
          : 'Configurações da Adega salvas com sucesso!'
      );
      setTimeout(() => setFeedback(null), 4000);
    } catch (err) {
      setFeedback('Erro ao salvar configurações.');
      setTimeout(() => setFeedback(null), 4000);
    } finally {
      setIsSavingConfig(false);
    }
  };

  return (
    <div id="modulo-configuracoes-sistema" className="flex-1 min-h-0 h-full bg-zinc-950 text-zinc-100 overflow-y-auto">
      <div className="p-3 sm:p-6 pb-32 lg:pb-12 space-y-4 sm:space-y-6">
      {/* Cabeçalho da Tela (Adaptado para AdeGaswg) */}
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-white font-sans flex items-center gap-2">
          Configurações
        </h1>
        <p className="text-xs sm:text-sm text-zinc-400">
          Dados da AdeGaswg, horários de atendimento, feriados e notificações
        </p>
      </div>

      {/* Sub-abas de Navegação Ampliada */}
      <div className="bg-zinc-900/70 p-1.5 rounded-2xl border border-zinc-800/90 w-full max-w-4xl shadow-lg">
        <div className="flex items-center justify-between sm:justify-start gap-1 sm:gap-2 overflow-x-auto scrollbar-none">
          <button
            onClick={() => setActiveSubTab('geral')}
            className={`flex-1 sm:flex-initial px-4 sm:px-6 py-2.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-all whitespace-nowrap ${
              activeSubTab === 'geral'
                ? 'bg-zinc-800 text-white shadow-md border border-zinc-700/60'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/40'
            }`}
          >
            <Building2 className="w-4 h-4 text-emerald-400" />
            <span>Geral</span>
          </button>

          <button
            onClick={() => setActiveSubTab('horarios')}
            className={`flex-1 sm:flex-initial px-4 sm:px-6 py-2.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-all whitespace-nowrap ${
              activeSubTab === 'horarios'
                ? 'bg-zinc-800 text-white shadow-md border border-zinc-700/60'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/40'
            }`}
          >
            <Clock className="w-4 h-4 text-amber-400" />
            <span>Horários</span>
          </button>

          <button
            onClick={() => setActiveSubTab('feriados')}
            className={`flex-1 sm:flex-initial px-4 sm:px-6 py-2.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-all whitespace-nowrap ${
              activeSubTab === 'feriados'
                ? 'bg-zinc-800 text-white shadow-md border border-zinc-700/60'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/40'
            }`}
          >
            <Calendar className="w-4 h-4 text-purple-400" />
            <span>Feriados</span>
          </button>

          <button
            onClick={() => setActiveSubTab('notificacoes')}
            className={`flex-1 sm:flex-initial px-4 sm:px-6 py-2.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-all whitespace-nowrap ${
              activeSubTab === 'notificacoes'
                ? 'bg-zinc-800 text-white shadow-md border border-zinc-700/60'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/40'
            }`}
          >
            <Bell className="w-4 h-4 text-blue-400" />
            <span>Notificações</span>
          </button>

          <button
            onClick={() => setActiveSubTab('auditoria')}
            className={`flex-1 sm:flex-initial px-4 sm:px-6 py-2.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-all whitespace-nowrap ${
              activeSubTab === 'auditoria'
                ? 'bg-zinc-800 text-white shadow-md border border-zinc-700/60'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/40'
            }`}
          >
            <Shield className="w-4 h-4 text-emerald-400" />
            <span>Auditoria</span>
          </button>

          <button
            onClick={() => setActiveSubTab('permissoes')}
            className={`flex-1 sm:flex-initial px-4 sm:px-6 py-2.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-all whitespace-nowrap ${
              activeSubTab === 'permissoes'
                ? 'bg-zinc-800 text-white shadow-md border border-zinc-700/60'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/40'
            }`}
          >
            <KeyRound className="w-4 h-4 text-amber-400" />
            <span>Permissões</span>
          </button>
        </div>
      </div>

      {/* Alerta de Feedback */}
      {feedback && (
        <div className="p-3 bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-semibold rounded-xl flex items-center gap-2 w-fit">
          <CheckCircle2 className="w-4 h-4" />
          <span>{feedback}</span>
        </div>
      )}

      {/* CONTEÚDO DA ABA GERAL (AdeGaswg) */}
      {activeSubTab === 'geral' && (
        <form onSubmit={handleSalvar} className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5 sm:p-7 space-y-6 max-w-4xl shadow-xl">
          {/* Card Header com Ícone de Engrenagem Verde */}
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 shrink-0">
              <Settings className="w-4 h-4" />
            </div>
            <h2 className="font-bold text-sm text-white font-sans">
              Dados da AdeGaswg
            </h2>
          </div>

          {/* Campos do Formulário */}
          <div className="space-y-4">
            {/* Linha 1: Nome da Adega + CNPJ */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-zinc-400 block mb-1.5 font-medium">
                  Nome da Adega (Razão Social / Nome Fantasia)
                </label>
                <input
                  type="text"
                  value={dados.nome}
                  onChange={(e) => updateDadosField({ nome: e.target.value })}
                  placeholder="AdeGaswg LTDA"
                  className="w-full bg-zinc-950 border border-zinc-800/90 rounded-lg px-3.5 py-2.5 text-xs text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-emerald-500 transition-colors"
                />
              </div>

              <div>
                <label className="text-xs text-zinc-400 block mb-1.5 font-medium">
                  CNPJ
                </label>
                <input
                  type="text"
                  value={dados.cnpj}
                  onChange={(e) => updateDadosField({ cnpj: e.target.value })}
                  placeholder="00.000.000/0001-00"
                  className="w-full bg-zinc-950 border border-zinc-800/90 rounded-lg px-3.5 py-2.5 text-xs text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-emerald-500 transition-colors font-mono"
                />
              </div>
            </div>

            {/* Linha 2: Telefone/WhatsApp + Horário de Funcionamento */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-zinc-400 block mb-1.5 font-medium">
                  Telefone / WhatsApp Comercial
                </label>
                <input
                  type="text"
                  value={dados.telefone}
                  onChange={(e) => updateDadosField({ telefone: e.target.value })}
                  placeholder="(11) 99999-9999"
                  className="w-full bg-zinc-950 border border-zinc-800/90 rounded-lg px-3.5 py-2.5 text-xs text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-emerald-500 transition-colors"
                />
              </div>

              <div>
                <label className="text-xs text-zinc-400 block mb-1.5 font-medium">
                  Horário de Funcionamento (Adega & Salão)
                </label>
                <input
                  type="text"
                  value={dados.horarioFuncionamento}
                  onChange={(e) => updateDadosField({ horarioFuncionamento: e.target.value })}
                  placeholder="Seg a Dom: 10:00 - 02:00"
                  className="w-full bg-zinc-950 border border-zinc-800/90 rounded-lg px-3.5 py-2.5 text-xs text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-emerald-500 transition-colors"
                />
              </div>
            </div>

            {/* Linha 3: Endereço, Cidade e UF */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-7">
                <label className="text-xs text-zinc-400 block mb-1.5 font-medium">
                  Endereço Completo (Rua, Número, Bairro)
                </label>
                <input
                  type="text"
                  value={dados.endereco}
                  onChange={(e) => updateDadosField({ endereco: e.target.value })}
                  placeholder="Ex: Rua Exemplo, 123 - Centro"
                  className="w-full bg-zinc-950 border border-zinc-800/90 rounded-lg px-3.5 py-2.5 text-xs text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-emerald-500 transition-colors"
                />
              </div>
              <div className="md:col-span-3">
                <label className="text-xs text-zinc-400 block mb-1.5 font-medium">
                  Cidade
                </label>
                <input
                  type="text"
                  value={dados.cidade || ''}
                  onChange={(e) => updateDadosField({ cidade: e.target.value })}
                  placeholder="Sua Cidade"
                  className="w-full bg-zinc-950 border border-zinc-800/90 rounded-lg px-3.5 py-2.5 text-xs text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-emerald-500 transition-colors"
                />
              </div>
              <div className="md:col-span-2">
                <label className="text-xs text-zinc-400 block mb-1.5 font-medium">
                  UF
                </label>
                <input
                  type="text"
                  maxLength={2}
                  value={dados.estado || ''}
                  onChange={(e) => updateDadosField({ estado: e.target.value.toUpperCase() })}
                  placeholder="UF"
                  className="w-full bg-zinc-950 border border-zinc-800/90 rounded-lg px-3.5 py-2.5 text-xs text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-emerald-500 transition-colors uppercase font-mono"
                />
              </div>
            </div>

            {/* Linha 4: Logomarca da Adega */}
            <div>
              <label className="text-xs text-zinc-400 block mb-1.5 font-medium">
                Logomarca / Logotipo da Adega
              </label>
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3.5 p-3.5 bg-zinc-950 border border-zinc-800/90 rounded-lg">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-14 h-14 rounded-xl overflow-hidden border border-amber-500/40 bg-zinc-900 flex items-center justify-center shrink-0 shadow-md ring-1 ring-amber-500/20">
                    <img
                      src={dados.logoUrl || systemLogo || '/logo.jpg'}
                      alt="Logomarca da Adega"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <span className="text-xs font-semibold text-zinc-200 block truncate">
                      Logomarca Atual
                    </span>
                    <span className="text-[11px] text-zinc-500 block truncate">
                      {dados.logoUrl && dados.logoUrl.startsWith('data:image')
                        ? '✓ Imagem personalizada carregada'
                        : 'Formatos suportados: PNG, JPG, WEBP, SVG'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <label className="px-3.5 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 hover:text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 border border-zinc-700/60 shadow-sm">
                    <Upload className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Subir Logomarca</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleLogoUpload}
                      className="hidden"
                    />
                  </label>
                  {dados.logoUrl && dados.logoUrl !== '/logo.jpg' && (
                    <button
                      type="button"
                      onClick={() => {
                        setDados({ ...dados, logoUrl: '/logo.jpg' });
                        updateSystemLogo('/logo.jpg');
                      }}
                      className="px-2.5 py-2 text-zinc-400 hover:text-rose-400 text-xs transition-colors cursor-pointer"
                      title="Restaurar logotipo padrão"
                    >
                      Padrão
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Botão de Salvar Verde + Feedback Visível */}
          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              id="btn-salvar-configuracoes-gerais"
              type="submit"
              disabled={isSavingConfig}
              onClick={(e) => {
                e.preventDefault();
                void handleSalvar();
              }}
              className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-zinc-950 font-bold rounded-lg text-xs flex items-center gap-2 shadow-lg transition-all cursor-pointer active:scale-95"
            >
              <Save className="w-4 h-4" />
              <span>{isSavingConfig ? 'Salvando...' : 'Salvar Configurações'}</span>
            </button>
            {feedback && (
              <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                {feedback}
              </span>
            )}
          </div>
        </form>
      )}

      {/* CONTEÚDO DA ABA HORÁRIOS */}
      {activeSubTab === 'horarios' && (
        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5 sm:p-7 space-y-6 max-w-4xl shadow-xl">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
              <Clock className="w-4 h-4" />
            </div>
            <h2 className="font-bold text-sm text-white">
              Grade Semanal de Horários da Adega & Salão
            </h2>
          </div>

          <div className="space-y-3">
            {horarios.map((item, index) => (
              <div key={index} className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-3 bg-zinc-950 rounded-xl border border-zinc-800 gap-3 text-xs">
                <span className="font-semibold text-white min-w-[140px]">{item.dia}</span>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-zinc-500">Abertura:</span>
                  <input
                    type="time"
                    value={item.abertura}
                    onChange={(e) => {
                      const next = [...horarios];
                      next[index].abertura = e.target.value;
                      setHorarios(next);
                    }}
                    className="bg-zinc-900 border border-zinc-700 px-2 py-1 rounded text-white font-mono"
                  />
                  <span className="text-zinc-500">Fechamento:</span>
                  <input
                    type="time"
                    value={item.fechamento}
                    onChange={(e) => {
                      const next = [...horarios];
                      next[index].fechamento = e.target.value;
                      setHorarios(next);
                    }}
                    className="bg-zinc-900 border border-zinc-700 px-2 py-1 rounded text-white font-mono"
                  />
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={item.ativo}
                    onChange={(e) => {
                      const next = [...horarios];
                      next[index].ativo = e.target.checked;
                      setHorarios(next);
                    }}
                    className="rounded text-emerald-500 bg-zinc-900 border-zinc-700"
                  />
                  <span className="text-zinc-300">Adega em funcionamento</span>
                </label>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={handleSalvar}
            className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold rounded-lg text-xs flex items-center gap-2 shadow-lg transition-all"
          >
            <Save className="w-4 h-4" />
            <span>Salvar Horários da Adega</span>
          </button>
        </div>
      )}

      {/* CONTEÚDO DA ABA FERIADOS */}
      {activeSubTab === 'feriados' && (
        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5 sm:p-7 space-y-6 max-w-4xl shadow-xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                <Calendar className="w-4 h-4" />
              </div>
              <h2 className="font-bold text-sm text-white">
                Feriados e Datas Especiais da Adega
              </h2>
            </div>
            <button
              onClick={() => {
                const novoFeriado: FeriadoItem = {
                  id: String(Date.now()),
                  data: new Date().toISOString().split('T')[0],
                  descricao: 'Novo Evento / Feriado Especial',
                  aberto: true,
                };
                setFeriados([...feriados, novoFeriado]);
              }}
              className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-lg text-xs font-semibold flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5 text-emerald-400" />
              Adicionar Data
            </button>
          </div>

          <div className="space-y-2">
            {feriados.map((f, i) => (
              <div key={f.id} className="flex items-center justify-between p-3 bg-zinc-950 rounded-xl border border-zinc-800 text-xs gap-3">
                <input
                  type="date"
                  value={f.data}
                  onChange={(e) => {
                    const next = [...feriados];
                    next[i].data = e.target.value;
                    setFeriados(next);
                  }}
                  className="bg-zinc-900 border border-zinc-700 px-2.5 py-1 rounded text-white font-mono"
                />
                <input
                  type="text"
                  value={f.descricao}
                  onChange={(e) => {
                    const next = [...feriados];
                    next[i].descricao = e.target.value;
                    setFeriados(next);
                  }}
                  className="flex-1 bg-zinc-900 border border-zinc-700 px-3 py-1 rounded text-white"
                />
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={f.aberto}
                    onChange={(e) => {
                      const next = [...feriados];
                      next[i].aberto = e.target.checked;
                      setFeriados(next);
                    }}
                    className="rounded text-emerald-500 bg-zinc-900 border-zinc-700"
                  />
                  <span className={f.aberto ? 'text-emerald-400' : 'text-zinc-500'}>
                    {f.aberto ? 'Aberta normal' : 'Fechada'}
                  </span>
                </label>
                <button
                  onClick={() => setFeriados(feriados.filter(item => item.id !== f.id))}
                  className="p-1 text-zinc-500 hover:text-red-400"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={handleSalvar}
            className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold rounded-lg text-xs flex items-center gap-2 shadow-lg transition-all"
          >
            <Save className="w-4 h-4" />
            <span>Salvar Feriados</span>
          </button>
        </div>
      )}

      {/* CONTEÚDO DA ABA NOTIFICAÇÕES */}
      {activeSubTab === 'notificacoes' && (
        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5 sm:p-7 space-y-6 max-w-4xl shadow-xl">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
              <Bell className="w-4 h-4" />
            </div>
            <h2 className="font-bold text-sm text-white">
              Canais e Notificações da Adega
            </h2>
          </div>

          <div className="space-y-3 text-xs">
            <label className="flex items-center justify-between p-3.5 bg-zinc-950 rounded-xl border border-zinc-800 cursor-pointer">
              <div>
                <span className="font-bold text-white block">WhatsApp para Clientes (Reservas & Mesas)</span>
                <span className="text-zinc-400 text-[11px]">Envia confirmação instantânea de reservas de mesas e degustações guiadas</span>
              </div>
              <input
                type="checkbox"
                checked={notificacoes.notifWhatsapp}
                onChange={(e) => setNotificacoes({ ...notificacoes, notifWhatsapp: e.target.checked })}
                className="w-4 h-4 rounded text-emerald-500 bg-zinc-900 border-zinc-700"
              />
            </label>

            <label className="flex items-center justify-between p-3.5 bg-zinc-950 rounded-xl border border-zinc-800 cursor-pointer">
              <div>
                <span className="font-bold text-white block">Alerta de Estoque Mínimo de Rótulos & Bebidas</span>
                <span className="text-zinc-400 text-[11px]">Avisa quando garrafas ou barris atingirem o ponto de pedido ao fornecedor</span>
              </div>
              <input
                type="checkbox"
                checked={notificacoes.alertaEstoqueBaixo}
                onChange={(e) => setNotificacoes({ ...notificacoes, alertaEstoqueBaixo: e.target.checked })}
                className="w-4 h-4 rounded text-emerald-500 bg-zinc-900 border-zinc-700"
              />
            </label>

            <label className="flex items-center justify-between p-3.5 bg-zinc-950 rounded-xl border border-zinc-800 cursor-pointer">
              <div>
                <span className="font-bold text-white block">Resumo do Fechamento de Caixa por E-mail</span>
                <span className="text-zinc-400 text-[11px]">Envia relatório financeiro e quebras de caixa ao gestor da adega ao fim do turno</span>
              </div>
              <input
                type="checkbox"
                checked={notificacoes.alertaFechamentoCaixa}
                onChange={(e) => setNotificacoes({ ...notificacoes, alertaFechamentoCaixa: e.target.checked })}
                className="w-4 h-4 rounded text-emerald-500 bg-zinc-900 border-zinc-700"
              />
            </label>
          </div>

          <button
            type="button"
            onClick={() => void handleSalvar()}
            disabled={isSavingConfig}
            className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-zinc-950 font-bold rounded-lg text-xs flex items-center gap-2 shadow-lg transition-all cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{isSavingConfig ? 'Salvando...' : 'Salvar Notificações'}</span>
          </button>
        </div>
      )}

      {/* CONTEÚDO DA ABA AUDITORIA */}
      {activeSubTab === 'auditoria' && (
        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5 sm:p-7 space-y-4 max-w-4xl shadow-xl text-xs">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
              <Shield className="w-4 h-4" />
            </div>
            <h2 className="font-bold text-sm text-white">
              Trilha de Auditoria de Parâmetros da AdeGaswg
            </h2>
          </div>

          <div className="p-6 text-center text-zinc-500 bg-zinc-950 rounded-xl border border-zinc-800">
            Nenhum registro de auditoria no momento.
          </div>
        </div>
      )}

      {/* CONTEÚDO DA ABA PERMISSÕES POR TIPO DE USUÁRIO */}
      {activeSubTab === 'permissoes' && (
        <form onSubmit={handleSalvarPermissoes} className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5 sm:p-7 space-y-6 max-w-4xl shadow-xl">
          {/* Cabeçalho do Card */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-800/80">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-400 shrink-0">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-bold text-white">
                  Controle de Permissões por Tipo de Usuário
                </h2>
                <p className="text-xs text-zinc-400">
                  Libere ou bloqueie cada uma das 14 funções do menu lateral para cada tipo de usuário cadastrado.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={handleLiberarTodosCargo}
                className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-semibold flex items-center gap-1.5 transition-colors border border-zinc-700/60 cursor-pointer"
                title="Liberar todos os 14 módulos para o cargo selecionado"
              >
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span>Liberar Todos</span>
              </button>
              <button
                type="button"
                onClick={handleBloquearTodosCargo}
                className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-zinc-100 text-xs font-semibold flex items-center gap-1.5 transition-colors border border-zinc-700/60 cursor-pointer"
                title="Bloquear todos os módulos para o cargo selecionado"
              >
                <Lock className="w-3.5 h-3.5 text-rose-400" />
                <span>Bloquear Todos</span>
              </button>
              <button
                type="button"
                onClick={handleRestaurarPadraoCargo}
                className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-zinc-200 text-xs font-semibold flex items-center gap-1.5 transition-colors border border-zinc-700/60 cursor-pointer"
                title="Restaurar padrão do sistema para este cargo"
              >
                <RotateCcw className="w-3.5 h-3.5 text-zinc-400" />
                <span>Padrão</span>
              </button>
              <button
                id="btn-salvar-permissoes-topo"
                type="button"
                onClick={handleSalvarPermissoes}
                className="px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-zinc-950 font-bold text-xs flex items-center gap-1.5 transition-all shadow-md cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Salvar Permissões</span>
              </button>
            </div>
          </div>

          {/* Seleção do Tipo de Usuário (Cargos) */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-zinc-300 uppercase tracking-wider block">
              1. Selecione o Tipo de Usuário (Cargo):
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 sm:gap-2.5">
              {ROLES_LIST.map((role) => {
                const isSelected = selectedRole === role.id;
                const allowedCount = SYSTEM_MODULES.filter((m) => {
                  const allowed = tempPermissions[m.id] || m.defaultRoles;
                  return allowed.includes(role.id);
                }).length;

                return (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => setSelectedRole(role.id)}
                    className={`p-3 rounded-xl border text-left transition-all flex flex-col justify-between gap-1.5 cursor-pointer ${
                      isSelected
                        ? 'bg-amber-500/10 border-amber-500/70 text-white shadow-md shadow-amber-950/30 ring-1 ring-amber-500/30'
                        : 'bg-zinc-950/70 border-zinc-800/80 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className={`text-xs font-bold ${isSelected ? 'text-amber-400' : 'text-zinc-200'}`}>
                        {role.label}
                      </span>
                      {isSelected && <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />}
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className={isSelected ? 'text-amber-300/80 font-medium' : 'text-zinc-500'}>
                        {allowedCount} de {SYSTEM_MODULES.length} liberados
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-zinc-400">
              Editando permissões para: <strong className="text-amber-400 font-semibold">{ROLES_LIST.find(r => r.id === selectedRole)?.label}</strong> — <span className="text-zinc-500">{ROLES_LIST.find(r => r.id === selectedRole)?.description}</span>
            </p>
          </div>

          {/* Grid dos 14 Módulos do Menu Lateral */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-zinc-300 uppercase tracking-wider">
                2. Funções do Menu Lateral ({SYSTEM_MODULES.length} Módulos):
              </label>
              <span className="text-[11px] text-zinc-500 hidden sm:inline">
                Clique para alternar entre Liberado e Bloqueado
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {SYSTEM_MODULES.map((mod) => {
                const allowedRoles = tempPermissions[mod.id] || mod.defaultRoles;
                const isAllowed = allowedRoles.includes(selectedRole);
                const IconComponent = mod.icon;

                return (
                  <div
                    key={mod.id}
                    onClick={() => togglePermission(mod.id)}
                    className={`flex items-center justify-between p-3.5 rounded-xl border transition-all cursor-pointer select-none ${
                      isAllowed
                        ? 'bg-zinc-950/90 border-emerald-500/40 hover:border-emerald-500/70 shadow-sm'
                        : 'bg-zinc-950/40 border-zinc-800/60 opacity-60 hover:opacity-90'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 pr-2">
                      <div className={`p-2.5 rounded-xl shrink-0 ${
                        isAllowed
                          ? 'bg-amber-500/10 border border-amber-500/20 text-amber-400'
                          : 'bg-zinc-900 border border-zinc-800 text-zinc-600'
                      }`}>
                        <IconComponent className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`text-xs font-bold truncate ${isAllowed ? 'text-zinc-100' : 'text-zinc-400'}`}>
                            {mod.label}
                          </span>
                          {mod.badge && (
                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-zinc-800 text-amber-400/90 font-mono font-medium border border-zinc-700/50">
                              {mod.badge}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-zinc-500 truncate">
                          {mod.description}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        togglePermission(mod.id);
                      }}
                      className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors border cursor-pointer ${
                        isAllowed
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/25'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-300'
                      }`}
                    >
                      {isAllowed ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Liberado</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-3.5 h-3.5 text-zinc-500" />
                          <span>Bloqueado</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Botão de Salvar Permissões (sempre visível e clicável) */}
          <div className="pt-3 border-t border-zinc-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-[11px] text-zinc-400">
                As permissões salvas são aplicadas automaticamente no menu lateral e sincronizadas com a nuvem.
              </p>
              {hasUnsavedPermChanges && (
                <p className="text-[11px] text-amber-400 font-semibold">
                  Você tem alterações pendentes — clique em &quot;Salvar Permissões&quot; para aplicar.
                </p>
              )}
              {permFeedback && (
                <p className="text-xs text-emerald-400 font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{permFeedback}</span>
                </p>
              )}
            </div>
            <button
              id="btn-salvar-permissoes"
              type="button"
              onClick={handleSalvarPermissoes}
              className="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-zinc-950 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all shadow-lg shadow-emerald-950/40 cursor-pointer shrink-0 relative z-10"
            >
              <Save className="w-4 h-4" />
              <span>Salvar Permissões</span>
            </button>
          </div>
        </form>
      )}
      </div>
    </div>
  );
};
