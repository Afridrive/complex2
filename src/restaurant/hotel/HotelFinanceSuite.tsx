import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Banknote,
  BarChart3,
  BookOpen,
  Building2,
  ClipboardCheck,
  Coins,
  CreditCard,
  Download,
  FileSpreadsheet,
  LayoutDashboard,
  Package,
  Plus,
  Receipt,
  RefreshCw,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  TrendingUp,
  Users,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react';
import { useToast } from '../../components/Toast';
import { apiFetch, getStoredToken } from '../../services/api';
import { formatFcfa } from '../../utils/format';
import {
  HOTEL_EXPENSE_CATEGORY_LABELS,
  HOTEL_PAYMENT_METHOD_LABELS,
  HOTEL_PO_STATUS_LABELS,
  HOTEL_STAY_STATUS_LABELS,
  type HotelB2bDocStatus,
  type HotelB2bDocType,
  type HotelB2bInvoice,
  type HotelEmployee,
  type HotelExpenseCategory,
  type HotelFinanceWorkspaceData,
  type HotelPaymentMethod,
  type HotelPurchaseOrderStatus,
  type HotelSettings,
} from '../../shared/hotel';
import { HotelInventoryPanel } from './HotelOpsExtras';
import { FinanceAccountingTab } from '../finance/FinanceAccountingTab';
import { formatShortDateFr, STAY_STATUS_BADGE, todayIsoDate } from './hotelUi';

export type HotelFinanceSectionKey =
  | 'dashboard'
  | 'treasury'
  | 'register'
  | 'expenses'
  | 'suppliers'
  | 'stocks'
  | 'payroll'
  | 'customers'
  | 'accounting'
  | 'reports'
  | 'controls'
  | 'settings';

const HOTEL_MODULES: Array<{
  key: HotelFinanceSectionKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
  { key: 'treasury', label: 'Finances et trésorerie', icon: Wallet },
  { key: 'register', label: 'Caisses et encaissements', icon: Coins },
  { key: 'expenses', label: 'Dépenses et charges', icon: Receipt },
  { key: 'suppliers', label: 'Achats et fournisseurs', icon: ShoppingBag },
  { key: 'stocks', label: 'Stocks et inventaires', icon: Package },
  { key: 'payroll', label: 'Personnel et rémunérations', icon: Users },
  { key: 'customers', label: 'Clients, crédits et fidélité', icon: Building2 },
  { key: 'accounting', label: 'Comptabilité SYSCOHADA', icon: BookOpen },
  { key: 'reports', label: 'Rapports et statistiques', icon: BarChart3 },
  { key: 'controls', label: 'Contrôles et journal d’audit', icon: ShieldCheck },
  { key: 'settings', label: 'Paramètres financiers', icon: Settings },
];

const B2B_DOC_TYPE_LABELS: Record<HotelB2bDocType, string> = {
  PROFORMA: 'Proforma',
  INVOICE: 'Facture',
  CREDIT_NOTE: 'Avoir',
};

const B2B_STATUS_LABELS: Record<HotelB2bDocStatus, string> = {
  DRAFT: 'Brouillon',
  ISSUED: 'Émise',
  PAID: 'Payée',
  CANCELLED: 'Annulée',
};

export function HotelFinanceSuite({
  mode,
  from,
  to,
  canWrite,
  activeSection,
  onSectionChange,
  onDataChanged,
}: {
  mode: 'management' | 'b2b';
  from: string;
  to: string;
  canWrite: boolean;
  activeSection: HotelFinanceSectionKey;
  onSectionChange: (section: HotelFinanceSectionKey) => void;
  onDataChanged?: () => void;
}) {
  const { notify } = useToast();
  const [data, setData] = useState<HotelFinanceWorkspaceData | null>(null);
  const [settings, setSettings] = useState<HotelSettings | null>(null);
  const [hotelEmployees, setHotelEmployees] = useState<HotelEmployee[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Forms
  const today = todayIsoDate();
  const currentMonth = today.slice(0, 7);

  const [expenseForm, setExpenseForm] = useState({
    category: 'HOUSEKEEPING' as HotelExpenseCategory,
    description: '',
    supplier: '',
    amountXof: 10000,
    paymentMethod: 'CASH' as HotelPaymentMethod,
    expenseDate: today,
    reference: '',
  });
  const [supplierForm, setSupplierForm] = useState({
    name: '',
    category: 'HOUSEKEEPING' as HotelExpenseCategory,
    contactName: '',
    phone: '',
    email: '',
    taxId: '',
  });
  const [poForm, setPoForm] = useState({
    supplierId: '',
    description: '',
    amountXof: 25000,
    paidXof: 0,
    status: 'ORDERED' as HotelPurchaseOrderStatus,
    orderDate: today,
  });
  const [cashOpenFloat, setCashOpenFloat] = useState(0);
  const [cashOpenNotes, setCashOpenNotes] = useState('');
  const [cashCloseCounted, setCashCloseCounted] = useState(0);
  const [cashCloseNotes, setCashCloseNotes] = useState('');
  const [payrollForm, setPayrollForm] = useState({
    employeeId: '',
    staffName: '',
    roleLabel: 'Réception',
    periodMonth: currentMonth,
    baseSalaryXof: 150000,
    bonusXof: 0,
    deductionXof: 0,
    status: 'DRAFT' as 'DRAFT' | 'PAID',
    paymentMethod: 'TRANSFER',
  });
  const [b2bForm, setB2bForm] = useState({
    docType: 'INVOICE' as HotelB2bDocType,
    companyId: '',
    clientName: '',
    clientCompany: '',
    clientTaxId: '',
    clientEmail: '',
    clientPhone: '',
    description: 'Séjour hôtelier & prestations',
    quantity: 1,
    unitPriceXof: 50000,
    taxRatePercent: 18,
    cityTaxXof: 0,
    fneReference: '',
    dueDate: '',
  });

  const loadWorkspace = useCallback(async () => {
    try {
      setLoading(true);
      const qs = new URLSearchParams({ from, to });
      const [ws, st, empRes] = await Promise.all([
        apiFetch<HotelFinanceWorkspaceData>(`/api/restaurant/hotel/finance/workspace?${qs.toString()}`),
        apiFetch<{ settings: HotelSettings }>('/api/restaurant/hotel/settings').catch(() => ({ settings: null })),
        apiFetch<{ employees: HotelEmployee[] }>('/api/restaurant/hotel/staff').catch(() => ({ employees: [] })),
      ]);
      setData(ws);
      setHotelEmployees(empRes.employees || []);
      if (st.settings) {
        setSettings(st.settings);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Impossible de charger les finances hôtel.', 'error');
    } finally {
      setLoading(false);
    }
  }, [from, to, notify]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const refreshAll = async () => {
    await loadWorkspace();
    onDataChanged?.();
  };

  const handleExportCsv = async () => {
    try {
      const token = getStoredToken();
      const res = await fetch(
        `/api/restaurant/hotel/finance/export.csv?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          credentials: 'include',
        },
      );
      if (!res.ok) throw new Error('Export impossible.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `finances-hotel-${from}-${to}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Export CSV impossible.', 'error');
    }
  };

  const openSession = useMemo(
    () => data?.cashSessions.find((s) => s.status === 'OPEN') || null,
    [data],
  );

  const cashVariancesCount = useMemo(
    () => (data?.cashSessions || []).filter((s) => s.status === 'CLOSED' && s.varianceXof !== 0).length,
    [data],
  );

  // Handlers
  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      await apiFetch('/api/restaurant/hotel/finance/expenses', {
        method: 'POST',
        body: JSON.stringify(expenseForm),
      });
      setExpenseForm((p) => ({ ...p, description: '', supplier: '', reference: '' }));
      notify('Dépense hôtel enregistrée.', 'success');
      await refreshAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur dépense hôtel.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteExpense = async (id: string) => {
    try {
      await apiFetch(`/api/restaurant/hotel/finance/expenses/${id}`, { method: 'DELETE' });
      notify('Dépense supprimée.', 'success');
      await refreshAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Suppression impossible.', 'error');
    }
  };

  const handleCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      await apiFetch('/api/restaurant/hotel/finance/suppliers', {
        method: 'POST',
        body: JSON.stringify(supplierForm),
      });
      setSupplierForm({ name: '', category: 'HOUSEKEEPING', contactName: '', phone: '', email: '', taxId: '' });
      notify('Fournisseur hôtel ajouté.', 'success');
      await refreshAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Ajout fournisseur impossible.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSupplier = async (id: string) => {
    try {
      await apiFetch(`/api/restaurant/hotel/finance/suppliers/${id}`, { method: 'DELETE' });
      notify('Fournisseur supprimé.', 'success');
      await refreshAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Suppression impossible.', 'error');
    }
  };

  const handleCreatePo = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      await apiFetch('/api/restaurant/hotel/finance/purchase-orders', {
        method: 'POST',
        body: JSON.stringify({
          ...poForm,
          supplierId: poForm.supplierId || null,
        }),
      });
      setPoForm((p) => ({ ...p, description: '', amountXof: 25000, paidXof: 0 }));
      notify('Bon de commande hôtel créé.', 'success');
      await refreshAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Création achat impossible.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleMarkPoPaid = async (id: string, amountXof: number) => {
    try {
      await apiFetch(`/api/restaurant/hotel/finance/purchase-orders/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'PAID', paidXof: amountXof }),
      });
      notify('Achat hôtel soldé.', 'success');
      await refreshAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Mise à jour impossible.', 'error');
    }
  };

  const handleOpenCash = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      await apiFetch('/api/restaurant/hotel/finance/cash-sessions/open', {
        method: 'POST',
        body: JSON.stringify({ openingFloatXof: cashOpenFloat, notes: cashOpenNotes }),
      });
      setCashOpenNotes('');
      notify('Caisse réception ouverte.', 'success');
      await refreshAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Ouverture impossible.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCloseCash = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!openSession) return;
    try {
      setSaving(true);
      await apiFetch(`/api/restaurant/hotel/finance/cash-sessions/${openSession.id}/close`, {
        method: 'POST',
        body: JSON.stringify({ countedCashXof: cashCloseCounted, notes: cashCloseNotes }),
      });
      setCashCloseNotes('');
      notify('Caisse réception clôturée.', 'success');
      await refreshAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Clôture impossible.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCreatePayroll = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      await apiFetch('/api/restaurant/hotel/finance/payroll', {
        method: 'POST',
        body: JSON.stringify({
          ...payrollForm,
          employeeId: payrollForm.employeeId || null,
        }),
      });
      setPayrollForm((p) => ({ ...p, employeeId: '', staffName: '', bonusXof: 0, deductionXof: 0 }));
      notify('Fiche de paie hôtel ajoutée.', 'success');
      await refreshAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Ajout paie impossible.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePayrollPaid = async (id: string) => {
    try {
      await apiFetch(`/api/restaurant/hotel/finance/payroll/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'PAID' }),
      });
      notify('Rémunération marquée payée.', 'success');
      await refreshAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Mise à jour impossible.', 'error');
    }
  };

  const handleCreateB2b = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      await apiFetch('/api/restaurant/hotel/finance/b2b-invoices', {
        method: 'POST',
        body: JSON.stringify({
          docType: b2bForm.docType,
          companyId: b2bForm.companyId || null,
          clientName: b2bForm.clientName,
          clientCompany: b2bForm.clientCompany,
          clientTaxId: b2bForm.clientTaxId,
          clientEmail: b2bForm.clientEmail,
          clientPhone: b2bForm.clientPhone,
          taxRatePercent: b2bForm.taxRatePercent,
          cityTaxXof: b2bForm.cityTaxXof,
          fneReference: b2bForm.fneReference,
          dueDate: b2bForm.dueDate,
          lines: [
            {
              description: b2bForm.description,
              quantity: b2bForm.quantity,
              unitPriceXof: b2bForm.unitPriceXof,
            },
          ],
        }),
      });
      setB2bForm((p) => ({
        ...p,
        clientName: '',
        clientCompany: '',
        clientTaxId: '',
        fneReference: '',
      }));
      notify('Document B2B hôtel créé.', 'success');
      await refreshAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Création B2B impossible.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleMarkB2bPaid = async (doc: HotelB2bInvoice) => {
    try {
      await apiFetch(`/api/restaurant/hotel/finance/b2b-invoices/${doc.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'PAID', paidXof: doc.totalXof }),
      });
      notify(`Document ${doc.docNumber} marqué payé.`, 'success');
      await refreshAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Mise à jour impossible.', 'error');
    }
  };

  const handleDeleteB2b = async (id: string) => {
    try {
      await apiFetch(`/api/restaurant/hotel/finance/b2b-invoices/${id}`, { method: 'DELETE' });
      notify('Document B2B supprimé.', 'success');
      await refreshAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Suppression impossible.', 'error');
    }
  };

  if (loading && !data) {
    return (
      <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-10 text-center text-xs text-[var(--rm-ink-muted)]">
        Chargement de l’espace financier dédié à l’hôtel…
      </div>
    );
  }

  if (!data) return null;

  const { summary } = data;
  const vatRate = settings?.vatRatePercent ?? 18;
  const htHotel = vatRate > 0 ? Math.round(data.hotelOwnRevenueXof / (1 + vatRate / 100)) : data.hotelOwnRevenueXof;
  const vatHotel = Math.max(0, data.hotelOwnRevenueXof - htHotel);
  const estCityTax = (settings?.cityTaxPerNightXof ?? 0) * summary.nightsSold;

  if (mode === 'b2b') {
    return (
      <div className="space-y-5">
        <div className="rounded-2xl border border-teal-200 dark:border-teal-800/50 bg-teal-50/70 dark:bg-teal-950/20 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-[var(--rm-ink)]">
            <span className="font-extrabold">Facturation B2B & FNE Hôtel (Données 100% Hôtel)</span> — Aucune vente restaurant hors chambre n’est incluse dans cette vue.
          </div>
          <button
            type="button"
            onClick={() => void loadWorkspace()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--rm-border)] bg-[var(--rm-surface)] px-2.5 py-1 text-xs font-bold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Actualiser</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-4">
            <p className="text-xs text-[var(--rm-ink-muted)] font-semibold">Facturé B2B Hôtel</p>
            <p className="text-xl font-extrabold text-[var(--rm-ink)] mt-1">{formatFcfa(data.b2bTotalInvoicedXof)}</p>
          </div>
          <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-4">
            <p className="text-xs text-[var(--rm-ink-muted)] font-semibold">Créances B2B Hôtel</p>
            <p className="text-xl font-extrabold text-amber-600 mt-1">{formatFcfa(data.b2bPendingXof)}</p>
          </div>
          <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-4">
            <p className="text-xs text-[var(--rm-ink-muted)] font-semibold">Restauration → Chambres</p>
            <p className="text-xl font-extrabold text-[var(--rm-ink)] mt-1">{formatFcfa(data.restaurantChargedTotalXof)}</p>
            <p className="text-[11px] text-[var(--rm-ink-muted)] mt-0.5">{data.restaurantTransfers.length} commande(s) liée(s)</p>
          </div>
          <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-4">
            <p className="text-xs text-[var(--rm-ink-muted)] font-semibold">Rétrocédé / En attente (Resto)</p>
            <p className="text-sm font-extrabold text-emerald-600 mt-1">{formatFcfa(data.restaurantSettledTotalXof)} réglé</p>
            <p className="text-xs font-bold text-amber-600">{formatFcfa(data.restaurantPendingTotalXof)} en attente</p>
          </div>
        </div>

        {/* Formulaire création facture B2B / Proforma / FNE Hôtel */}
        {canWrite && (
          <form onSubmit={handleCreateB2b} className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5 space-y-4">
            <h3 className="text-sm font-extrabold text-[var(--rm-ink)] flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-[#2E8A73] dark:text-[#56C0A6]" />
              <span>Nouveau document B2B / Proforma / FNE Hôtel</span>
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
              <select
                value={b2bForm.docType}
                onChange={(e) => setB2bForm((p) => ({ ...p, docType: e.target.value as HotelB2bDocType }))}
                className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2"
              >
                <option value="INVOICE">Facture</option>
                <option value="PROFORMA">Proforma</option>
                <option value="CREDIT_NOTE">Avoir</option>
              </select>
              <select
                value={b2bForm.companyId}
                onChange={(e) => {
                  const cid = e.target.value;
                  const comp = data.companies.find((c) => c.id === cid);
                  setB2bForm((p) => ({
                    ...p,
                    companyId: cid,
                    clientCompany: comp ? comp.name : p.clientCompany,
                    clientName: comp ? comp.contactName || comp.name : p.clientName,
                    clientTaxId: comp ? comp.taxId : p.clientTaxId,
                    clientEmail: comp ? comp.email : p.clientEmail,
                    clientPhone: comp ? comp.phone : p.clientPhone,
                  }));
                }}
                className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2"
              >
                <option value="">Compte entreprise (optionnel)</option>
                {data.companies.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <input
                required
                placeholder="Nom client / contact *"
                value={b2bForm.clientName}
                onChange={(e) => setB2bForm((p) => ({ ...p, clientName: e.target.value }))}
                className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2"
              />
              <input
                placeholder="Société / Agence"
                value={b2bForm.clientCompany}
                onChange={(e) => setB2bForm((p) => ({ ...p, clientCompany: e.target.value }))}
                className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2"
              />
              <input
                placeholder="NCC / IFU"
                value={b2bForm.clientTaxId}
                onChange={(e) => setB2bForm((p) => ({ ...p, clientTaxId: e.target.value }))}
                className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2"
              />
              <input
                placeholder="Réf. FNE (si certifiée)"
                value={b2bForm.fneReference}
                onChange={(e) => setB2bForm((p) => ({ ...p, fneReference: e.target.value }))}
                className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2"
              />
              <input
                type="date"
                value={b2bForm.dueDate}
                onChange={(e) => setB2bForm((p) => ({ ...p, dueDate: e.target.value }))}
                className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2"
              />
              <input
                type="number"
                min={0}
                placeholder="Taxe séjour (XOF)"
                value={b2bForm.cityTaxXof}
                onChange={(e) => setB2bForm((p) => ({ ...p, cityTaxXof: Number(e.target.value) }))}
                className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2"
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
              <input
                required
                placeholder="Désignation prestation *"
                value={b2bForm.description}
                onChange={(e) => setB2bForm((p) => ({ ...p, description: e.target.value }))}
                className="md:col-span-2 rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2"
              />
              <input
                type="number"
                min={1}
                placeholder="Qté"
                value={b2bForm.quantity}
                onChange={(e) => setB2bForm((p) => ({ ...p, quantity: Number(e.target.value) }))}
                className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2"
              />
              <input
                type="number"
                min={0}
                placeholder="Prix unit. HT (XOF)"
                value={b2bForm.unitPriceXof}
                onChange={(e) => setB2bForm((p) => ({ ...p, unitPriceXof: Number(e.target.value) }))}
                className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D2623] dark:bg-[#2E8A73] px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Émettre le document hôtel</span>
              </button>
            </div>
          </form>
        )}

        {/* Liste des factures B2B & FNE Hôtel */}
        <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5 space-y-3">
          <h3 className="text-sm font-extrabold text-[var(--rm-ink)]">Documents B2B & FNE de l’hôtel ({data.b2bInvoices.length})</h3>
          {data.b2bInvoices.length === 0 ? (
            <p className="text-xs text-[var(--rm-ink-muted)] py-6 text-center">Aucun document B2B hôtel pour le moment.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[var(--rm-ink-muted)] border-b border-[var(--rm-border)]">
                    <th className="py-2 pr-3">Numéro</th>
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 pr-3">Client / Société</th>
                    <th className="py-2 pr-3">Réf. FNE</th>
                    <th className="py-2 pr-3 text-right">Total TTC</th>
                    <th className="py-2 pr-3">Statut</th>
                    {canWrite && <th className="py-2 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--rm-border)]">
                  {data.b2bInvoices.map((doc) => (
                    <tr key={doc.id}>
                      <td className="py-2.5 pr-3 font-extrabold text-[var(--rm-ink)]">{doc.docNumber}</td>
                      <td className="py-2.5 pr-3">{B2B_DOC_TYPE_LABELS[doc.docType]}</td>
                      <td className="py-2.5 pr-3">
                        <div className="font-bold text-[var(--rm-ink)]">{doc.clientCompany || doc.clientName}</div>
                        {doc.clientTaxId && <div className="text-[11px] text-[var(--rm-ink-muted)]">NCC : {doc.clientTaxId}</div>}
                      </td>
                      <td className="py-2.5 pr-3 text-[var(--rm-ink-muted)]">{doc.fneReference || '—'}</td>
                      <td className="py-2.5 pr-3 text-right font-extrabold">{formatFcfa(doc.totalXof)}</td>
                      <td className="py-2.5 pr-3 font-bold">{B2B_STATUS_LABELS[doc.status]}</td>
                      {canWrite && (
                        <td className="py-2.5 text-right space-x-2">
                          {doc.status !== 'PAID' && (
                            <button
                              type="button"
                              onClick={() => void handleMarkB2bPaid(doc)}
                              className="text-emerald-600 font-bold hover:underline cursor-pointer"
                            >
                              Solder
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleDeleteB2b(doc.id)}
                            className="text-rose-600 font-bold hover:underline cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5 inline" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Rapprochement Transferts Restauration -> Chambres */}
        <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-[var(--rm-ink)] flex items-center gap-2">
              <UtensilsCrossed className="w-4 h-4 text-[#1F6F5C] dark:text-[#56C0A6]" />
              <span>Rapprochement Restauration → Chambres ({data.restaurantTransfers.length})</span>
            </h3>
            <span className="text-[11px] font-semibold text-[var(--rm-ink-muted)]">
              Trace financière partagée avec le restaurant
            </span>
          </div>
          {data.restaurantTransfers.length === 0 ? (
            <p className="text-xs text-[var(--rm-ink-muted)] py-6 text-center">
              Aucune commande restaurant imputée en chambre pour le moment.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[var(--rm-ink-muted)] border-b border-[var(--rm-border)]">
                    <th className="py-2 pr-3">Commande</th>
                    <th className="py-2 pr-3">Chambre & Service</th>
                    <th className="py-2 pr-3">Séjour / Client</th>
                    <th className="py-2 pr-3 text-right">Montant</th>
                    <th className="py-2 pr-3">Statut financier</th>
                    <th className="py-2 text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--rm-border)]">
                  {data.restaurantTransfers.map((tr) => (
                    <tr key={tr.orderId}>
                      <td className="py-2.5 pr-3 font-extrabold text-[var(--rm-ink)]">{tr.orderNumber}</td>
                      <td className="py-2.5 pr-3 font-semibold">Ch. {tr.roomNumber || '?'} · {tr.serviceLabel}</td>
                      <td className="py-2.5 pr-3">{tr.stayReference} · {tr.guestName}</td>
                      <td className="py-2.5 pr-3 text-right font-extrabold">{formatFcfa(tr.totalXof)}</td>
                      <td className="py-2.5 pr-3 font-bold">
                        <span className={tr.hotelChargeStatus === 'SETTLED_BY_HOTEL' ? 'text-emerald-600' : 'text-amber-600'}>
                          {tr.hotelChargeStatus === 'SETTLED_BY_HOTEL' ? 'Réglé par Hôtel' : 'Imputé chambre'}
                        </span>
                      </td>
                      <td className="py-2.5 text-right text-[var(--rm-ink-muted)]">{formatShortDateFr(tr.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Bannière d'isolation */}
      <div className="rounded-2xl border border-teal-200 dark:border-teal-800/50 bg-teal-50/70 dark:bg-teal-950/20 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-[var(--rm-ink)]">
          <span className="font-extrabold">Gestion intégrée Hôtel (12 modules isolés)</span> — Données exclusivement hôtel. Seules les commandes restaurant imputées en chambre apparaissent en rapprochement.
        </div>
        <button
          type="button"
          onClick={() => void loadWorkspace()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--rm-border)] bg-[var(--rm-surface)] px-2.5 py-1 text-xs font-bold cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Actualiser</span>
        </button>
      </div>

      {/* Navigation des 12 modules */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-2">
        {HOTEL_MODULES.map((mod) => {
          const Icon = mod.icon;
          const active = activeSection === mod.key;
          return (
            <button
              key={mod.key}
              type="button"
              onClick={() => onSectionChange(mod.key)}
              className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition-colors cursor-pointer ${
                active
                  ? 'border-[#2E8A73] bg-[#1D2623] dark:bg-[#2E8A73] text-white'
                  : 'border-[var(--rm-border)] bg-[var(--rm-surface)] text-[var(--rm-ink)] hover:border-[#2E8A73]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{mod.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. TABLEAU DE BORD */}
      {activeSection === 'dashboard' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5">
              <p className="text-xs text-[var(--rm-ink-muted)] font-semibold">Revenus Hôtel propres</p>
              <p className="text-2xl font-extrabold text-[var(--rm-ink)] mt-2">{formatFcfa(data.hotelOwnRevenueXof)}</p>
              <p className="text-[11px] text-[var(--rm-ink-muted)] mt-1">Hébergement, blanchisserie, parking, extras hôtel</p>
            </div>
            <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5">
              <p className="text-xs text-[var(--rm-ink-muted)] font-semibold">Restauration imputée en chambre</p>
              <p className="text-2xl font-extrabold text-[#1F6F5C] dark:text-[#56C0A6] mt-2">{formatFcfa(data.restaurantChargedTotalXof)}</p>
              <p className="text-[11px] text-[var(--rm-ink-muted)] mt-1">
                {formatFcfa(data.restaurantSettledTotalXof)} réglé · {formatFcfa(data.restaurantPendingTotalXof)} dû
              </p>
            </div>
            <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5">
              <p className="text-xs text-[var(--rm-ink-muted)] font-semibold">Charges Hôtel</p>
              <p className="text-2xl font-extrabold text-rose-600 mt-2">{formatFcfa(summary.expensesTotalXof)}</p>
              <p className="text-[11px] text-[var(--rm-ink-muted)] mt-1">Marge nette : {formatFcfa(summary.netOperatingMarginXof)}</p>
            </div>
            <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5">
              <p className="text-xs text-[var(--rm-ink-muted)] font-semibold">ADR / RevPAR Hôtel</p>
              <p className="text-2xl font-extrabold text-[var(--rm-ink)] mt-2">{formatFcfa(summary.adrXof)}</p>
              <p className="text-[11px] text-[var(--rm-ink-muted)] mt-1">RevPAR : {formatFcfa(summary.revParXof)} · {summary.nightsSold} nuit(s)</p>
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5">
            <h3 className="text-sm font-extrabold text-[var(--rm-ink)] mb-3">Synthèse des pôles hôteliers</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="rounded-xl bg-[var(--rm-surface-soft)] p-3">
                <p className="text-[var(--rm-ink-muted)]">Encaissements séjours</p>
                <p className="font-extrabold text-[var(--rm-ink)] mt-1">{formatFcfa(summary.collectedTotalXof)}</p>
              </div>
              <div className="rounded-xl bg-[var(--rm-surface-soft)] p-3">
                <p className="text-[var(--rm-ink-muted)]">Dettes fournisseurs hôtel</p>
                <p className="font-extrabold text-[var(--rm-ink)] mt-1">{formatFcfa(data.totalPayablesXof)}</p>
              </div>
              <div className="rounded-xl bg-[var(--rm-surface-soft)] p-3">
                <p className="text-[var(--rm-ink-muted)]">Masse salariale hôtel</p>
                <p className="font-extrabold text-[var(--rm-ink)] mt-1">{formatFcfa(data.payrollTotalNetXof)}</p>
              </div>
              <div className="rounded-xl bg-[var(--rm-surface-soft)] p-3">
                <p className="text-[var(--rm-ink-muted)]">Créances séjours</p>
                <p className="font-extrabold text-amber-600 mt-1">{formatFcfa(summary.pendingBalanceXof)}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. FINANCES ET TRÉSORERIE */}
      {activeSection === 'treasury' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5">
              <p className="text-xs font-semibold text-[var(--rm-ink-muted)]">Flux net trésorerie Hôtel</p>
              <p className="text-2xl font-extrabold text-[var(--rm-ink)] mt-2">{formatFcfa(summary.netCashFlowXof)}</p>
              <p className="text-[11px] text-[var(--rm-ink-muted)] mt-1">
                Entrées {formatFcfa(summary.collectedTotalXof)} − Sorties {formatFcfa(summary.expensesTotalXof)}
              </p>
            </div>
            <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5">
              <p className="text-xs font-semibold text-[var(--rm-ink-muted)]">Rétrocession Restaurant réglée</p>
              <p className="text-2xl font-extrabold text-emerald-600 mt-2">{formatFcfa(data.restaurantSettledTotalXof)}</p>
              <p className="text-[11px] text-[var(--rm-ink-muted)] mt-1">Prestations resto encaissées via folios soldés</p>
            </div>
            <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5">
              <p className="text-xs font-semibold text-[var(--rm-ink-muted)]">Rétrocession Restaurant en attente</p>
              <p className="text-2xl font-extrabold text-amber-600 mt-2">{formatFcfa(data.restaurantPendingTotalXof)}</p>
              <p className="text-[11px] text-[var(--rm-ink-muted)] mt-1">Séjours en cours avec consommations resto</p>
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[var(--rm-ink)]">Répartition des encaissements Hôtel</h3>
            {summary.paymentsByMethod.length === 0 ? (
              <p className="text-xs text-[var(--rm-ink-muted)] py-4">Aucun encaissement hôtel sur la période.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                {summary.paymentsByMethod.map((item) => (
                  <div key={item.category} className="rounded-xl border border-[var(--rm-border)] p-3 flex items-center justify-between">
                    <span className="font-bold">{item.label} ({item.count})</span>
                    <span className="font-extrabold">{formatFcfa(item.amountXof)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. CAISSES ET ENCAISSEMENTS (RÉCEPTION HÔTEL) */}
      {activeSection === 'register' && (
        <div className="space-y-4">
          {canWrite && (
            <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-[var(--rm-ink)] flex items-center gap-2">
                <Banknote className="w-4 h-4 text-[#2E8A73] dark:text-[#56C0A6]" />
                <span>{openSession ? 'Clôturer la caisse réception ouverte' : 'Ouvrir une caisse réception hôtel'}</span>
              </h3>
              {!openSession ? (
                <form onSubmit={handleOpenCash} className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <input
                    type="number"
                    min={0}
                    placeholder="Fond de caisse initial (XOF)"
                    value={cashOpenFloat}
                    onChange={(e) => setCashOpenFloat(Number(e.target.value))}
                    className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2"
                  />
                  <input
                    placeholder="Notes d'ouverture"
                    value={cashOpenNotes}
                    onChange={(e) => setCashOpenNotes(e.target.value)}
                    className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2"
                  />
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-xl bg-[#1D2623] dark:bg-[#2E8A73] px-4 py-2 font-bold text-white cursor-pointer"
                  >
                    Ouvrir la caisse réception
                  </button>
                </form>
              ) : (
                <form onSubmit={handleCloseCash} className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs items-center">
                  <div className="rounded-xl bg-teal-50 dark:bg-teal-950/30 p-2.5">
                    <span className="text-[var(--rm-ink-muted)]">Ouverte le {formatShortDateFr(openSession.openedAt)}</span>
                    <div className="font-extrabold">Fond : {formatFcfa(openSession.openingFloatXof)}</div>
                  </div>
                  <input
                    type="number"
                    min={0}
                    required
                    placeholder="Espèces comptées (XOF)"
                    value={cashCloseCounted}
                    onChange={(e) => setCashCloseCounted(Number(e.target.value))}
                    className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2"
                  />
                  <input
                    placeholder="Notes de clôture"
                    value={cashCloseNotes}
                    onChange={(e) => setCashCloseNotes(e.target.value)}
                    className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2"
                  />
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-xl bg-[#1F6F5C] px-4 py-2 font-bold text-white cursor-pointer"
                  >
                    Clôturer et calculer l’écart
                  </button>
                </form>
              )}
            </div>
          )}

          <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[var(--rm-ink)]">Historique des sessions de caisse réception ({data.cashSessions.length})</h3>
            {data.cashSessions.length === 0 ? (
              <p className="text-xs text-[var(--rm-ink-muted)] py-4 text-center">Aucune session de caisse hôtel enregistrée.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-[var(--rm-ink-muted)] border-b border-[var(--rm-border)]">
                      <th className="py-2 pr-3">Ouverture</th>
                      <th className="py-2 pr-3">Statut</th>
                      <th className="py-2 pr-3 text-right">Fond</th>
                      <th className="py-2 pr-3 text-right">Attendu</th>
                      <th className="py-2 pr-3 text-right">Compté</th>
                      <th className="py-2 text-right">Écart</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--rm-border)]">
                    {data.cashSessions.map((cs) => (
                      <tr key={cs.id}>
                        <td className="py-2 pr-3">{formatShortDateFr(cs.openedAt)} · {cs.openedByName}</td>
                        <td className="py-2 pr-3 font-bold">{cs.status === 'OPEN' ? 'Ouverte' : 'Clôturée'}</td>
                        <td className="py-2 pr-3 text-right">{formatFcfa(cs.openingFloatXof)}</td>
                        <td className="py-2 pr-3 text-right">{formatFcfa(cs.expectedCashXof)}</td>
                        <td className="py-2 pr-3 text-right">{cs.countedCashXof !== null ? formatFcfa(cs.countedCashXof) : '—'}</td>
                        <td className={`py-2 text-right font-extrabold ${cs.varianceXof === 0 ? 'text-emerald-600' : 'text-amber-600'}`}>
                          {formatFcfa(cs.varianceXof)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. DÉPENSES ET CHARGES */}
      {activeSection === 'expenses' && (
        <div className="space-y-4">
          {canWrite && (
            <form onSubmit={handleCreateExpense} className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5 grid grid-cols-1 md:grid-cols-6 gap-3 text-xs">
              <select
                value={expenseForm.category}
                onChange={(e) => setExpenseForm((p) => ({ ...p, category: e.target.value as HotelExpenseCategory }))}
                className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2"
              >
                {Object.entries(HOTEL_EXPENSE_CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
              <input
                required
                placeholder="Libellé dépense hôtel *"
                value={expenseForm.description}
                onChange={(e) => setExpenseForm((p) => ({ ...p, description: e.target.value }))}
                className="md:col-span-2 rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2"
              />
              <input
                placeholder="Fournisseur"
                value={expenseForm.supplier}
                onChange={(e) => setExpenseForm((p) => ({ ...p, supplier: e.target.value }))}
                className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2"
              />
              <input
                type="number"
                min={1}
                required
                value={expenseForm.amountXof}
                onChange={(e) => setExpenseForm((p) => ({ ...p, amountXof: Number(e.target.value) }))}
                className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2"
              />
              <button type="submit" disabled={saving} className="rounded-xl bg-[#1F6F5C] text-white font-bold px-3 py-2 cursor-pointer">
                Ajouter
              </button>
            </form>
          )}
          <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[var(--rm-ink)]">Charges Hôtel ({summary.expenses.length})</h3>
            {summary.expenses.length === 0 ? (
              <p className="text-xs text-[var(--rm-ink-muted)] py-4 text-center">Aucune dépense hôtel sur cette période.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-[var(--rm-ink-muted)] border-b border-[var(--rm-border)]">
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 pr-3">Catégorie</th>
                      <th className="py-2 pr-3">Description</th>
                      <th className="py-2 pr-3">Fournisseur</th>
                      <th className="py-2 pr-3 text-right">Montant</th>
                      {canWrite && <th className="py-2 text-right">Action</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--rm-border)]">
                    {summary.expenses.map((exp) => (
                      <tr key={exp.id}>
                        <td className="py-2 pr-3">{formatShortDateFr(exp.expenseDate)}</td>
                        <td className="py-2 pr-3">{HOTEL_EXPENSE_CATEGORY_LABELS[exp.category]}</td>
                        <td className="py-2 pr-3 font-semibold">{exp.description}</td>
                        <td className="py-2 pr-3 text-[var(--rm-ink-muted)]">{exp.supplier || '—'}</td>
                        <td className="py-2 pr-3 text-right font-extrabold">{formatFcfa(exp.amountXof)}</td>
                        {canWrite && (
                          <td className="py-2 text-right">
                            <button type="button" onClick={() => void handleDeleteExpense(exp.id)} className="text-rose-600 cursor-pointer">
                              <Trash2 className="w-3.5 h-3.5 inline" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 5. ACHATS ET FOURNISSEURS */}
      {activeSection === 'suppliers' && (
        <div className="space-y-4">
          {canWrite && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <form onSubmit={handleCreateSupplier} className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5 space-y-3 text-xs">
                <h3 className="text-sm font-extrabold text-[var(--rm-ink)]">Nouveau fournisseur hôtel</h3>
                <div className="grid grid-cols-2 gap-2">
                  <input required placeholder="Nom *" value={supplierForm.name} onChange={(e) => setSupplierForm((p) => ({ ...p, name: e.target.value }))} className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2" />
                  <select value={supplierForm.category} onChange={(e) => setSupplierForm((p) => ({ ...p, category: e.target.value as HotelExpenseCategory }))} className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2">
                    {Object.entries(HOTEL_EXPENSE_CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                  <input placeholder="Contact" value={supplierForm.contactName} onChange={(e) => setSupplierForm((p) => ({ ...p, contactName: e.target.value }))} className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2" />
                  <input placeholder="Téléphone" value={supplierForm.phone} onChange={(e) => setSupplierForm((p) => ({ ...p, phone: e.target.value }))} className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2" />
                </div>
                <button type="submit" disabled={saving} className="rounded-xl bg-[#1D2623] dark:bg-[#2E8A73] text-white font-bold px-4 py-2 cursor-pointer">
                  Ajouter fournisseur hôtel
                </button>
              </form>

              <form onSubmit={handleCreatePo} className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5 space-y-3 text-xs">
                <h3 className="text-sm font-extrabold text-[var(--rm-ink)]">Nouveau bon de commande hôtel</h3>
                <div className="grid grid-cols-2 gap-2">
                  <select value={poForm.supplierId} onChange={(e) => setPoForm((p) => ({ ...p, supplierId: e.target.value }))} className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2">
                    <option value="">Fournisseur (optionnel)</option>
                    {data.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                  <input type="date" value={poForm.orderDate} onChange={(e) => setPoForm((p) => ({ ...p, orderDate: e.target.value }))} className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2" />
                  <input required placeholder="Désignation achat *" value={poForm.description} onChange={(e) => setPoForm((p) => ({ ...p, description: e.target.value }))} className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2" />
                  <input type="number" min={1} required placeholder="Montant XOF" value={poForm.amountXof} onChange={(e) => setPoForm((p) => ({ ...p, amountXof: Number(e.target.value) }))} className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2" />
                </div>
                <button type="submit" disabled={saving} className="rounded-xl bg-[#1F6F5C] text-white font-bold px-4 py-2 cursor-pointer">
                  Créer bon de commande
                </button>
              </form>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5 space-y-2">
              <h3 className="text-sm font-extrabold">Fournisseurs hôtel ({data.suppliers.length})</h3>
              {data.suppliers.length === 0 ? (
                <p className="text-xs text-[var(--rm-ink-muted)] py-3">Aucun fournisseur enregistré.</p>
              ) : (
                <div className="divide-y divide-[var(--rm-border)] text-xs">
                  {data.suppliers.map((s) => (
                    <div key={s.id} className="py-2 flex items-center justify-between gap-2">
                      <div>
                        <p className="font-bold">{s.name}</p>
                        <p className="text-[11px] text-[var(--rm-ink-muted)]">{HOTEL_EXPENSE_CATEGORY_LABELS[s.category]} {s.phone ? `· ${s.phone}` : ''}</p>
                      </div>
                      {canWrite && (
                        <button type="button" onClick={() => void handleDeleteSupplier(s.id)} className="text-rose-600 cursor-pointer">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5 space-y-2">
              <h3 className="text-sm font-extrabold">Bons de commande hôtel ({data.purchaseOrders.length})</h3>
              {data.purchaseOrders.length === 0 ? (
                <p className="text-xs text-[var(--rm-ink-muted)] py-3">Aucun bon de commande.</p>
              ) : (
                <div className="divide-y divide-[var(--rm-border)] text-xs">
                  {data.purchaseOrders.map((po) => (
                    <div key={po.id} className="py-2 flex items-center justify-between gap-2">
                      <div>
                        <p className="font-bold">{po.reference} · {po.description}</p>
                        <p className="text-[11px] text-[var(--rm-ink-muted)]">{po.supplierName || 'Fournisseur libre'} · {HOTEL_PO_STATUS_LABELS[po.status]}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-extrabold">{formatFcfa(po.amountXof)}</p>
                        {canWrite && po.status !== 'PAID' && po.status !== 'CANCELLED' && (
                          <button type="button" onClick={() => void handleMarkPoPaid(po.id, po.amountXof)} className="text-[11px] font-bold text-emerald-600 hover:underline cursor-pointer">
                            Marquer payé
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 6. STOCKS ET INVENTAIRES (100% HÔTEL : linge, accueil, minibar) */}
      {activeSection === 'stocks' && <HotelInventoryPanel canWrite={canWrite} />}

      {/* 7. PERSONNEL ET RÉMUNÉRATIONS HÔTEL */}
      {activeSection === 'payroll' && (
        <div className="space-y-4">
          {canWrite && (
            <form onSubmit={handleCreatePayroll} className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold text-[var(--rm-ink)]">Nouvelle fiche de paie hôtel</p>
                <Link to="/app/hotel/staff" className="font-bold text-[#2E8A73] dark:text-[#56C0A6] hover:underline">
                  Gérer l’équipe & les postes →
                </Link>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-6 gap-3">
                <select
                  value={payrollForm.employeeId}
                  onChange={(e) => {
                    const id = e.target.value;
                    const emp = hotelEmployees.find((item) => item.id === id);
                    if (emp) {
                      setPayrollForm((p) => ({
                        ...p,
                        employeeId: emp.id,
                        staffName: emp.fullName,
                        roleLabel: emp.jobTitle,
                        baseSalaryXof: emp.baseSalaryXof,
                      }));
                    } else {
                      setPayrollForm((p) => ({ ...p, employeeId: '' }));
                    }
                  }}
                  className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2"
                >
                  <option value="">Sélectionner un employé hôtel…</option>
                  {hotelEmployees
                    .filter((emp) => emp.employmentStatus !== 'INACTIVE')
                    .map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.fullName} ({emp.jobTitle})
                      </option>
                    ))}
                </select>
                <input required placeholder="Nom collaborateur *" value={payrollForm.staffName} onChange={(e) => setPayrollForm((p) => ({ ...p, staffName: e.target.value }))} className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2" />
                <input placeholder="Poste hôtel *" value={payrollForm.roleLabel} onChange={(e) => setPayrollForm((p) => ({ ...p, roleLabel: e.target.value }))} className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2" />
                <input type="month" required value={payrollForm.periodMonth} onChange={(e) => setPayrollForm((p) => ({ ...p, periodMonth: e.target.value }))} className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2" />
                <input type="number" min={0} placeholder="Salaire base" value={payrollForm.baseSalaryXof} onChange={(e) => setPayrollForm((p) => ({ ...p, baseSalaryXof: Number(e.target.value) }))} className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2 tabular-nums" />
                <button type="submit" disabled={saving} className="rounded-xl bg-[#1D2623] dark:bg-[#2E8A73] text-white font-bold px-3 py-2 cursor-pointer">
                  Enregistrer
                </button>
              </div>
            </form>
          )}
          <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5 space-y-3">
            <h3 className="text-sm font-extrabold">Paie Hôtel ({data.payrollEntries.length}) · Total net : {formatFcfa(data.payrollTotalNetXof)}</h3>
            {data.payrollEntries.length === 0 ? (
              <p className="text-xs text-[var(--rm-ink-muted)] py-4 text-center">Aucune fiche de paie hôtel.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-[var(--rm-ink-muted)] border-b border-[var(--rm-border)]">
                      <th className="py-2 pr-3">Collaborateur</th>
                      <th className="py-2 pr-3">Poste</th>
                      <th className="py-2 pr-3">Période</th>
                      <th className="py-2 pr-3 text-right">Net à payer</th>
                      <th className="py-2 pr-3">Statut</th>
                      {canWrite && <th className="py-2 text-right">Action</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--rm-border)]">
                    {data.payrollEntries.map((pr) => (
                      <tr key={pr.id}>
                        <td className="py-2 pr-3 font-bold">{pr.staffName}</td>
                        <td className="py-2 pr-3">{pr.roleLabel}</td>
                        <td className="py-2 pr-3">{pr.periodMonth}</td>
                        <td className="py-2 pr-3 text-right font-extrabold">{formatFcfa(pr.netXof)}</td>
                        <td className="py-2 pr-3 font-bold">{pr.status === 'PAID' ? 'Payé' : 'Brouillon'}</td>
                        {canWrite && (
                          <td className="py-2 text-right">
                            {pr.status !== 'PAID' && (
                              <button type="button" onClick={() => void handleTogglePayrollPaid(pr.id)} className="text-emerald-600 font-bold hover:underline cursor-pointer">
                                Marquer payé
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 8. CLIENTS, CRÉDITS ET FIDÉLITÉ */}
      {activeSection === 'customers' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5 space-y-2">
            <h3 className="text-sm font-extrabold">Clients Hôtel ({data.guests.length})</h3>
            <div className="divide-y divide-[var(--rm-border)] text-xs max-h-80 overflow-y-auto">
              {data.guests.length === 0 ? (
                <p className="text-[var(--rm-ink-muted)] py-3">Aucune fiche client.</p>
              ) : (
                data.guests.map((g) => (
                  <div key={g.id} className="py-2 flex items-center justify-between">
                    <div>
                      <p className="font-bold">{g.fullName} {g.vipStatus ? '★ VIP' : ''}</p>
                      <p className="text-[11px] text-[var(--rm-ink-muted)]">{g.phone || g.email || '—'}</p>
                    </div>
                    <span className="text-[11px] font-semibold text-[var(--rm-ink-muted)]">{g.staysCount ?? 0} séjour(s)</span>
                  </div>
                ))
              )}
            </div>
          </div>
          <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5 space-y-2">
            <h3 className="text-sm font-extrabold">Créances séjours ({summary.pendingStays.length})</h3>
            <div className="divide-y divide-[var(--rm-border)] text-xs max-h-80 overflow-y-auto">
              {summary.pendingStays.length === 0 ? (
                <p className="text-[var(--rm-ink-muted)] py-3">Aucun solde en attente.</p>
              ) : (
                summary.pendingStays.map((s) => (
                  <div key={s.id} className="py-2 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-bold">{s.reference} · {s.guestName}</p>
                      <span className={`inline-block mt-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full ${STAY_STATUS_BADGE[s.status]}`}>
                        {HOTEL_STAY_STATUS_LABELS[s.status]}
                      </span>
                    </div>
                    <span className="font-extrabold text-amber-600">{formatFcfa(s.balanceDueXof)}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* 9. COMPTABILITÉ SYSCOHADA ET RENTABILITÉ */}
      {activeSection === 'accounting' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5 space-y-4">
            <h3 className="text-sm font-extrabold text-[var(--rm-ink)] flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#2E8A73] dark:text-[#56C0A6]" />
              <span>Compte de résultat Hôtel ({from} → {to})</span>
            </h3>
            <div className="divide-y divide-[var(--rm-border)] text-xs">
              <div className="py-2.5 flex justify-between"><span>Produits Hébergement & extras propres Hôtel (TTC)</span><span className="font-extrabold">{formatFcfa(data.hotelOwnRevenueXof)}</span></div>
              <div className="py-2.5 flex justify-between pl-4 text-[var(--rm-ink-muted)]"><span>Dont base HT ({vatRate}%)</span><span>{formatFcfa(htHotel)}</span></div>
              <div className="py-2.5 flex justify-between pl-4 text-[var(--rm-ink-muted)]"><span>TVA collectée Hôtel estimée</span><span>{formatFcfa(vatHotel)}</span></div>
              <div className="py-2.5 flex justify-between"><span>Taxe de séjour estimée ({summary.nightsSold} nuitées)</span><span className="font-bold">{formatFcfa(estCityTax)}</span></div>
              <div className="py-2.5 flex justify-between text-[#1F6F5C] dark:text-[#56C0A6]"><span>Prestations Restauration refacturées (compte tiers)</span><span className="font-extrabold">{formatFcfa(data.restaurantChargedTotalXof)}</span></div>
              <div className="py-2.5 flex justify-between text-rose-600"><span>Charges d’exploitation Hôtel</span><span className="font-extrabold">− {formatFcfa(summary.expensesTotalXof)}</span></div>
              <div className="py-3 flex justify-between text-sm font-extrabold"><span>Résultat opérationnel net Hôtel</span><span className={data.hotelOwnRevenueXof - summary.expensesTotalXof >= 0 ? 'text-emerald-600' : 'text-rose-600'}>{formatFcfa(data.hotelOwnRevenueXof - summary.expensesTotalXof)}</span></div>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-teal-200 dark:border-teal-800/50 bg-teal-50/70 dark:bg-teal-950/20 px-4 py-3">
            <div className="text-xs text-[var(--rm-ink)]">
              <span className="font-extrabold">
                Périmètre strict : Hôtel uniquement (PMS, folios, encaissements, paie & charges hôtel)
              </span>
            </div>
            <Link
              to="/app/direction?tab=accounting"
              className="text-xs font-bold text-[#1F6F5C] dark:text-[#56C0A6] hover:underline"
            >
              Comptabilité consolidée Groupe →
            </Link>
          </div>
          <FinanceAccountingTab
            canWriteFinance={canWrite}
            startDate={from}
            endDate={to}
            scope="HOTEL"
          />
        </div>
      )}

      {/* 10. RAPPORTS ET STATISTIQUES */}
      {activeSection === 'reports' && (
        <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold">Performance par catégorie de chambre</h3>
            <button
              type="button"
              onClick={() => void handleExportCsv()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-1.5 text-xs font-bold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#2E8A73] dark:text-[#56C0A6]" />
              <span>Export CSV Hôtel</span>
            </button>
          </div>
          {summary.roomTypePerformance.length === 0 ? (
            <p className="text-xs text-[var(--rm-ink-muted)] py-4 text-center">Aucune donnée de séjour sur la période.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[var(--rm-ink-muted)] border-b border-[var(--rm-border)]">
                    <th className="py-2 pr-3">Catégorie</th>
                    <th className="py-2 pr-3 text-right">Séjours</th>
                    <th className="py-2 pr-3 text-right">Nuitées</th>
                    <th className="py-2 pr-3 text-right">Tarif moyen</th>
                    <th className="py-2 text-right">CA Hébergement</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--rm-border)]">
                  {summary.roomTypePerformance.map((rt) => (
                    <tr key={rt.roomTypeId}>
                      <td className="py-2 pr-3 font-bold">{rt.roomTypeName}</td>
                      <td className="py-2 pr-3 text-right">{rt.staysCount}</td>
                      <td className="py-2 pr-3 text-right">{rt.nightsSold}</td>
                      <td className="py-2 pr-3 text-right">{formatFcfa(rt.avgRateXof)}</td>
                      <td className="py-2 text-right font-extrabold">{formatFcfa(rt.revenueXof)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 11. CONTRÔLES ET JOURNAL D'AUDIT */}
      {activeSection === 'controls' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-4 flex items-center gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0" />
              <div><p className="font-bold">Folios impayés</p><p className="text-[var(--rm-ink-muted)]">{summary.pendingStaysCount} séjour(s)</p></div>
            </div>
            <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-4 flex items-center gap-3">
              <ClipboardCheck className="w-5 h-5 text-rose-500 shrink-0" />
              <div><p className="font-bold">Écarts caisse réception</p><p className="text-[var(--rm-ink-muted)]">{cashVariancesCount} session(s)</p></div>
            </div>
            <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-4 flex items-center gap-3">
              <Settings className="w-5 h-5 text-sky-500 shrink-0" />
              <div><p className="font-bold">Maintenance ouverte</p><p className="text-[var(--rm-ink-muted)]">{data.openMaintenanceCount} ticket(s)</p></div>
            </div>
            <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-4 flex items-center gap-3">
              <Package className="w-5 h-5 text-orange-500 shrink-0" />
              <div><p className="font-bold">Stocks hôtel bas</p><p className="text-[var(--rm-ink-muted)]">{data.lowStockCount} article(s)</p></div>
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5 space-y-2">
            <h3 className="text-sm font-extrabold">Journal d’audit Hôtel ({data.auditLogs.length})</h3>
            {data.auditLogs.length === 0 ? (
              <p className="text-xs text-[var(--rm-ink-muted)] py-4 text-center">Aucune action hôtel tracée.</p>
            ) : (
              <div className="divide-y divide-[var(--rm-border)] text-xs max-h-96 overflow-y-auto">
                {data.auditLogs.map((log) => (
                  <div key={log.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-extrabold text-[var(--rm-ink)]">{log.action}</span>{' '}
                      <span className="text-[var(--rm-ink-muted)]">— {log.details}</span>
                    </div>
                    <span className="text-[11px] text-[var(--rm-ink-muted)]">{formatShortDateFr(log.createdAt)} · {log.actorEmail}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 12. PARAMÈTRES FINANCIERS HÔTEL */}
      {activeSection === 'settings' && (
        <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-[#2E8A73] dark:text-[#56C0A6]" />
              <span>Paramètres financiers de l’hôtel</span>
            </h3>
            <Link
              to="/app/hotel/settings"
              className="rounded-xl bg-[#1D2623] dark:bg-[#2E8A73] text-white font-bold px-3.5 py-2"
            >
              Modifier dans Réglages Hôtel
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl bg-[var(--rm-surface-soft)] p-3">
              <p className="text-[var(--rm-ink-muted)]">TVA Hôtel</p>
              <p className="font-extrabold text-sm mt-1">{settings?.vatRatePercent ?? 18}%</p>
            </div>
            <div className="rounded-xl bg-[var(--rm-surface-soft)] p-3">
              <p className="text-[var(--rm-ink-muted)]">Taxe de séjour / nuit</p>
              <p className="font-extrabold text-sm mt-1">{formatFcfa(settings?.cityTaxPerNightXof ?? 0)}</p>
            </div>
            <div className="rounded-xl bg-[var(--rm-surface-soft)] p-3">
              <p className="text-[var(--rm-ink-muted)]">Préfixe factures</p>
              <p className="font-extrabold text-sm mt-1">{settings?.invoicePrefix || 'HTL'}</p>
            </div>
            <div className="rounded-xl bg-[var(--rm-surface-soft)] p-3">
              <p className="text-[var(--rm-ink-muted)]">Moyens acceptés</p>
              <p className="font-bold mt-1">
                {(settings?.acceptedPaymentMethods || ['CASH']).map((m) => HOTEL_PAYMENT_METHOD_LABELS[m] || m).join(', ')}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
