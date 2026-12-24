import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Briefcase,
  Download,
  Edit3,
  FileSpreadsheet,
  Lock,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { RestaurantLayout } from '../RestaurantLayout';
import { useAuth } from '../../app/providers/AuthProvider';
import { useToast } from '../../components/Toast';
import { apiFetch, getStoredToken } from '../../services/api';
import { HotelFinanceSuite, type HotelFinanceSectionKey } from './HotelFinanceSuite';
import {
  VALID_MANAGEMENT_SECTIONS,
  type ManagementSectionKey,
} from '../management/managementTypes';
import { formatFcfa } from '../../utils/format';
import {
  HOTEL_EXPENSE_CATEGORY_LABELS,
  HOTEL_PAYMENT_METHOD_LABELS,
  HOTEL_STAY_STATUS_LABELS,
  type HotelExpense,
  type HotelExpenseCategory,
  type HotelFinanceCategoryBreakdown,
  type HotelFinanceSummary,
  type HotelPaymentMethod,
} from '../../shared/hotel';
import {
  addDaysIsoDate,
  formatShortDateFr,
  STAY_STATUS_BADGE,
  todayIsoDate,
} from './hotelUi';

type FinanceTab = 'overview' | 'expenses' | 'payments' | 'receivables';
type HotelFinanceViewMode = 'hotel' | 'management' | 'b2b';

function firstDayOfMonthIso(): string {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-01`;
}

function BreakdownList({
  title,
  items,
  emptyLabel,
  barColor,
}: {
  title: string;
  items: HotelFinanceCategoryBreakdown[];
  emptyLabel: string;
  barColor: string;
}) {
  return (
    <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5 space-y-3.5">
      <h3 className="text-sm font-extrabold text-[var(--rm-ink)]">{title}</h3>
      {items.length > 0 ? (
        <div className="space-y-3">
          {items.map((item) => {
            const pct = Math.max(0, Math.min(100, item.sharePercent));
            return (
              <div key={item.category} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[var(--rm-ink)] truncate">
                    {item.label}{' '}
                    <span className="text-[var(--rm-ink-muted)] font-normal">
                      ({item.count})
                    </span>
                  </span>
                  <span className="font-extrabold text-[var(--rm-ink)] shrink-0">
                    {formatFcfa(item.amountXof)}{' '}
                    <span className="text-[11px] font-semibold text-[var(--rm-ink-muted)]">
                      {pct}%
                    </span>
                  </span>
                </div>
                <svg
                  className="w-full h-2 rounded-full overflow-hidden bg-[var(--rm-surface-muted)]"
                  viewBox="0 0 100 4"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <rect x="0" y="0" width={pct} height="4" rx="2" className={barColor} />
                </svg>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-xs text-[var(--rm-ink-muted)] py-4 text-center">{emptyLabel}</p>
      )}
    </div>
  );
}

export function HotelFinancePage() {
  const { can, hasFeature } = useAuth();
  const { notify } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const canWrite = can('finance:write');
  const hasFinanceSuite = hasFeature('finance_accounting');

  const rawView = searchParams.get('view');
  const viewMode: HotelFinanceViewMode =
    rawView === 'management' || rawView === 'b2b' ? rawView : 'hotel';
  const rawSection = searchParams.get('section') as ManagementSectionKey | null;
  const managementSection: ManagementSectionKey =
    rawSection && VALID_MANAGEMENT_SECTIONS.has(rawSection) ? rawSection : 'dashboard';

  const switchViewMode = useCallback(
    (next: HotelFinanceViewMode, extra?: { section?: ManagementSectionKey }) => {
      const nextParams = new URLSearchParams(searchParams);
      if (next === 'hotel') {
        nextParams.delete('view');
        nextParams.delete('section');
        nextParams.delete('tab');
      } else {
        nextParams.set('view', next);
        if (next === 'management') {
          nextParams.delete('tab');
          if (extra?.section) nextParams.set('section', extra.section);
        } else {
          nextParams.delete('section');
        }
      }
      setSearchParams(nextParams, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const handleManagementSectionChange = useCallback(
    (section: HotelFinanceSectionKey) => {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.set('view', 'management');
      if (section === 'dashboard') nextParams.delete('section');
      else nextParams.set('section', section);
      setSearchParams(nextParams, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const today = todayIsoDate();
  const [from, setFrom] = useState(addDaysIsoDate(today, -29));
  const [to, setTo] = useState(today);
  const [activeTab, setActiveTab] = useState<FinanceTab>('overview');
  const [expenseCategoryFilter, setExpenseCategoryFilter] = useState<
    'ALL' | HotelExpenseCategory
  >('ALL');

  const [summary, setSummary] = useState<HotelFinanceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  // Expense modal state
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<HotelExpense | null>(null);
  const [expenseForm, setExpenseForm] = useState({
    category: 'HOUSEKEEPING' as HotelExpenseCategory,
    description: '',
    supplier: '',
    amountXof: 10000,
    paymentMethod: 'CASH' as HotelPaymentMethod,
    reference: '',
    expenseDate: today,
    notes: '',
  });
  const [confirmDelete, setConfirmDelete] = useState<HotelExpense | null>(null);
  const [saving, setSaving] = useState(false);

  const loadSummary = useCallback(async () => {
    try {
      setLoading(true);
      const qs = new URLSearchParams({ from, to });
      const data = await apiFetch<HotelFinanceSummary>(
        `/api/restaurant/hotel/finance/summary?${qs.toString()}`,
      );
      setSummary(data);
    } catch (err) {
      notify(
        err instanceof Error
          ? err.message
          : 'Impossible de charger les finances de l’hôtel.',
        'error',
      );
    } finally {
      setLoading(false);
    }
  }, [from, to, notify]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const handleRealtime = useCallback(
    (eventType: string) => {
      if (eventType === 'hotel:updated') {
        void loadSummary();
      }
    },
    [loadSummary],
  );

  const applyPreset = (preset: '7d' | '30d' | '90d' | 'month') => {
    const end = todayIsoDate();
    if (preset === '7d') setFrom(addDaysIsoDate(end, -6));
    else if (preset === '30d') setFrom(addDaysIsoDate(end, -29));
    else if (preset === '90d') setFrom(addDaysIsoDate(end, -89));
    else setFrom(firstDayOfMonthIso());
    setTo(end);
  };

  const handleExportCsv = async () => {
    try {
      setExporting(true);
      const token = getStoredToken();
      const res = await fetch(
        `/api/restaurant/hotel/finance/export.csv?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          credentials: 'include',
        },
      );
      if (!res.ok) {
        throw new Error('Export CSV impossible.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `finances-hotel-${from}-${to}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify('Export CSV téléchargé.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur export CSV.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const openNewExpense = () => {
    setEditingExpense(null);
    setExpenseForm({
      category: 'HOUSEKEEPING',
      description: '',
      supplier: '',
      amountXof: 10000,
      paymentMethod: 'CASH',
      reference: '',
      expenseDate: todayIsoDate(),
      notes: '',
    });
    setExpenseModalOpen(true);
  };

  const openEditExpense = (exp: HotelExpense) => {
    setEditingExpense(exp);
    setExpenseForm({
      category: exp.category,
      description: exp.description,
      supplier: exp.supplier,
      amountXof: exp.amountXof,
      paymentMethod: exp.paymentMethod,
      reference: exp.reference,
      expenseDate: exp.expenseDate,
      notes: exp.notes,
    });
    setExpenseModalOpen(true);
  };

  const submitExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      const payload = {
        ...expenseForm,
        amountXof: Number(expenseForm.amountXof),
      };
      if (editingExpense) {
        await apiFetch(`/api/restaurant/hotel/finance/expenses/${editingExpense.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        notify('Dépense hôtelière mise à jour.', 'success');
      } else {
        await apiFetch('/api/restaurant/hotel/finance/expenses', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify('Dépense hôtelière enregistrée.', 'success');
      }
      setExpenseModalOpen(false);
      await loadSummary();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Enregistrement impossible.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteExpense = async () => {
    if (!confirmDelete) return;
    try {
      setSaving(true);
      await apiFetch(`/api/restaurant/hotel/finance/expenses/${confirmDelete.id}`, {
        method: 'DELETE',
      });
      notify('Dépense supprimée.', 'success');
      setConfirmDelete(null);
      await loadSummary();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Suppression impossible.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const filteredExpenses = useMemo(() => {
    if (!summary) return [];
    if (expenseCategoryFilter === 'ALL') return summary.expenses;
    return summary.expenses.filter((e) => e.category === expenseCategoryFilter);
  }, [summary, expenseCategoryFilter]);

  const maxDailyValue = useMemo(() => {
    if (!summary || summary.dailySeries.length === 0) return 1;
    return Math.max(
      1,
      ...summary.dailySeries.map((d) => Math.max(d.collectedXof, d.expensesXof)),
    );
  }, [summary]);

  const viewTitle =
    viewMode === 'management'
      ? 'Hôtel — Gestion intégrée (12 modules)'
      : viewMode === 'b2b'
        ? 'Hôtel — Finances, B2B & FNE'
        : 'Hôtel — Finances & Trésorerie';

  return (
    <RestaurantLayout
      title={viewTitle}
      onRealtimeEvent={handleRealtime}
      actions={
        viewMode === 'hotel' ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadSummary()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface)] px-3 py-2 text-xs font-semibold text-[var(--rm-ink)] hover:bg-[var(--rm-surface-soft)] cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Actualiser</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              data-testid="hotel-finance-print-btn"
              className="inline-flex items-center gap-1.5 h-8 rounded-lg border border-[var(--rm-border)] bg-[var(--rm-canvas)] px-3 text-xs font-medium text-[var(--rm-ink)] hover:bg-[var(--rm-surface-hover)] cursor-pointer whitespace-nowrap no-print"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimer</span>
            </button>
            <button
              type="button"
              disabled={exporting}
              onClick={() => void handleExportCsv()}
              className="inline-flex items-center gap-1.5 h-8 rounded-lg border border-[var(--rm-border)] bg-[var(--rm-canvas)] px-3 text-xs font-medium text-[var(--rm-ink)] hover:bg-[var(--rm-surface-hover)] disabled:opacity-50 cursor-pointer whitespace-nowrap no-print"
            >
              <Download className="w-3.5 h-3.5 text-[#2E8A73] dark:text-[#56C0A6]" />
              <span>Export CSV</span>
            </button>
            {canWrite && (
              <button
                type="button"
                onClick={openNewExpense}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1F6F5C] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#185849] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nouvelle dépense</span>
              </button>
            )}
          </div>
        ) : undefined
      }
    >
      <div className="space-y-5">
        {/* Sélecteur principal : Finances Hôtel / Gestion intégrée (12 modules) / Finances, B2B & FNE */}
        <div
          data-testid="hotel-finance-mode-switch"
          className="inline-flex flex-wrap p-1 rounded-xl bg-[var(--rm-surface)] border border-[var(--rm-border)] gap-1"
        >
          <button
            type="button"
            data-testid="hotel-finance-mode-hotel"
            onClick={() => switchViewMode('hotel')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              viewMode === 'hotel'
                ? 'bg-[#1D2623] dark:bg-[#2E8A73] text-white'
                : 'text-[var(--rm-ink-muted)] hover:text-[var(--rm-ink)]'
            }`}
          >
            <Wallet className="w-3.5 h-3.5" />
            <span>Finances Hôtel</span>
          </button>
          <button
            type="button"
            data-testid="hotel-finance-mode-management"
            onClick={() => switchViewMode('management', { section: 'dashboard' })}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              viewMode === 'management' && managementSection !== 'accounting'
                ? 'bg-[#1D2623] dark:bg-[#1F6F5C] text-white'
                : 'text-[var(--rm-ink-muted)] hover:text-[var(--rm-ink)]'
            }`}
          >
            <Briefcase className="w-3.5 h-3.5" />
            <span>Gestion intégrée (12 modules)</span>
          </button>
          <button
            type="button"
            data-testid="hotel-finance-mode-accounting"
            onClick={() => switchViewMode('management', { section: 'accounting' })}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              viewMode === 'management' && managementSection === 'accounting'
                ? 'bg-[#1D2623] dark:bg-[#2E8A73] text-white'
                : 'text-[var(--rm-ink-muted)] hover:text-[var(--rm-ink)]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Comptabilité SYSCOHADA</span>
          </button>
          <button
            type="button"
            data-testid="hotel-finance-mode-b2b"
            onClick={() => switchViewMode('b2b')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              viewMode === 'b2b'
                ? 'bg-[#1D2623] dark:bg-[#1F6F5C] text-white'
                : 'text-[var(--rm-ink-muted)] hover:text-[var(--rm-ink)]'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Finances, B2B & FNE</span>
          </button>
        </div>

        {(viewMode === 'management' || viewMode === 'b2b') && !hasFinanceSuite ? (
          <div className="rounded-2xl border border-amber-300/60 bg-amber-50 dark:bg-amber-950/20 p-8 text-center space-y-2">
            <Lock className="w-7 h-7 mx-auto text-amber-600" />
            <h3 className="text-sm font-extrabold text-[var(--rm-ink)]">
              Option « Comptabilité & Finance » requise
            </h3>
            <p className="text-xs text-[var(--rm-ink-muted)] max-w-md mx-auto">
              Les 12 modules de gestion intégrée et la facturation B2B & FNE nécessitent
              l’activation de l’option Comptabilité & Finance sur votre abonnement.
            </p>
          </div>
        ) : viewMode === 'management' ? (
          <HotelFinanceSuite
            mode="management"
            from={from}
            to={to}
            canWrite={canWrite}
            activeSection={managementSection as HotelFinanceSectionKey}
            onSectionChange={handleManagementSectionChange}
            onDataChanged={() => void loadSummary()}
          />
        ) : viewMode === 'b2b' ? (
          <HotelFinanceSuite
            mode="b2b"
            from={from}
            to={to}
            canWrite={canWrite}
            activeSection={managementSection as HotelFinanceSectionKey}
            onSectionChange={handleManagementSectionChange}
            onDataChanged={() => void loadSummary()}
          />
        ) : (
        <>
        {/* Barre de période */}
        <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: '7d', label: '7 jours' },
                { id: '30d', label: '30 jours' },
                { id: 'month', label: 'Mois en cours' },
                { id: '90d', label: '90 jours' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id)}
                className="rounded-lg border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-2.5 py-1.5 text-xs font-semibold text-[var(--rm-ink)] hover:border-[#2E8A73] cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="text-[var(--rm-ink-muted)] font-semibold">Du</label>
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="rounded-lg border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-2.5 py-1.5 text-[var(--rm-ink)]"
            />
            <label className="text-[var(--rm-ink-muted)] font-semibold">au</label>
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="rounded-lg border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-2.5 py-1.5 text-[var(--rm-ink)]"
            />
          </div>
        </div>

        {/* KPIs Financiers principaux */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[var(--rm-ink-muted)]">
                CA Hôtel facturé
              </p>
              <span className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/40 text-[#2E8A73] dark:text-[#56C0A6] flex items-center justify-center">
                <BarChart3 className="w-4 h-4" />
              </span>
            </div>
            <p className="mt-3 text-2xl font-extrabold text-[var(--rm-ink)]">
              {summary ? formatFcfa(summary.billedTotalXof) : '—'}
            </p>
            <p className="mt-1 text-[11px] text-[var(--rm-ink-muted)]">
              Nuitées : {formatFcfa(summary?.roomRevenueXof ?? 0)} · Extras :{' '}
              {formatFcfa(summary?.extrasRevenueXof ?? 0)}
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[var(--rm-ink-muted)]">
                Encaissements reçus
              </p>
              <span className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 flex items-center justify-center">
                <ArrowUpRight className="w-4 h-4" />
              </span>
            </div>
            <p className="mt-3 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
              {summary ? formatFcfa(summary.collectedTotalXof) : '—'}
            </p>
            <p className="mt-1 text-[11px] text-[var(--rm-ink-muted)]">
              Taux de recouvrement :{' '}
              <span className="font-bold text-[var(--rm-ink)]">
                {summary?.collectionRatePercent ?? 0}%
              </span>
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[var(--rm-ink-muted)]">
                Dépenses & charges Hôtel
              </p>
              <span className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 flex items-center justify-center">
                <ArrowDownRight className="w-4 h-4" />
              </span>
            </div>
            <p className="mt-3 text-2xl font-extrabold text-rose-600 dark:text-rose-400">
              {summary ? formatFcfa(summary.expensesTotalXof) : '—'}
            </p>
            <p className="mt-1 text-[11px] text-[var(--rm-ink-muted)]">
              {summary?.expenses.length ?? 0} dépense(s) enregistrée(s)
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[var(--rm-ink-muted)]">
                Trésorerie nette Hôtel
              </p>
              <span className="w-9 h-9 rounded-xl bg-[var(--rm-accent-soft)] text-[#1F6F5C] dark:text-[#56C0A6] flex items-center justify-center">
                <Wallet className="w-4 h-4" />
              </span>
            </div>
            <p
              className={`mt-3 text-2xl font-extrabold ${
                (summary?.netCashFlowXof ?? 0) >= 0
                  ? 'text-[var(--rm-ink)]'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {summary ? formatFcfa(summary.netCashFlowXof) : '—'}
            </p>
            <p className="mt-1 text-[11px] text-[var(--rm-ink-muted)]">
              Marge exploit. : {formatFcfa(summary?.netOperatingMarginXof ?? 0)} (
              {summary?.marginPercent ?? 0}%)
            </p>
          </div>
        </div>

        {/* KPIs Hôteliers ADR / RevPAR / Créances */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface)] px-4 py-3">
            <p className="text-[11px] font-semibold text-[var(--rm-ink-muted)]">
              ADR (Prix moy. / nuit)
            </p>
            <p className="mt-1 text-base font-extrabold text-[var(--rm-ink)]">
              {formatFcfa(summary?.adrXof ?? 0)}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface)] px-4 py-3">
            <p className="text-[11px] font-semibold text-[var(--rm-ink-muted)]">
              RevPAR (Rev. / ch. dispo.)
            </p>
            <p className="mt-1 text-base font-extrabold text-[var(--rm-ink)]">
              {formatFcfa(summary?.revParXof ?? 0)}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface)] px-4 py-3">
            <p className="text-[11px] font-semibold text-[var(--rm-ink-muted)]">
              Nuitées / Séjours
            </p>
            <p className="mt-1 text-base font-extrabold text-[var(--rm-ink)]">
              {summary?.nightsSold ?? 0} nuits · {summary?.staysCount ?? 0} séj.
            </p>
          </div>
          <div className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface)] px-4 py-3">
            <p className="text-[11px] font-semibold text-[var(--rm-ink-muted)]">
              Créances clients à encaisser
            </p>
            <p className="mt-1 text-base font-extrabold text-[#1F6F5C] dark:text-[#56C0A6]">
              {formatFcfa(summary?.pendingBalanceXof ?? 0)}
            </p>
          </div>
        </div>

        {/* Onglets */}
        <div className="inline-flex flex-wrap rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-1 gap-1">
          {(
            [
              { id: 'overview', label: 'Synthèse & analyses' },
              {
                id: 'expenses',
                label: `Dépenses Hôtel (${summary?.expenses.length ?? 0})`,
              },
              {
                id: 'payments',
                label: `Encaissements (${summary?.payments.length ?? 0})`,
              },
              {
                id: 'receivables',
                label: `Créances (${summary?.pendingStaysCount ?? 0})`,
              },
            ] as Array<{ id: FinanceTab; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer ${
                activeTab === t.id
                  ? 'bg-[#1D2623] text-white dark:bg-[#2E8A73]'
                  : 'text-[var(--rm-ink-muted)] hover:text-[var(--rm-ink)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Onglet Synthèse */}
        {activeTab === 'overview' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <BreakdownList
                title="Revenus par catégorie de folio"
                items={summary?.revenueByCategory || []}
                emptyLabel="Aucun revenu facturé sur cette période."
                barColor="fill-[#2E8A73]"
              />
              <BreakdownList
                title="Encaissements par moyen de paiement"
                items={summary?.paymentsByMethod || []}
                emptyLabel="Aucun encaissement sur cette période."
                barColor="fill-emerald-500"
              />
              <BreakdownList
                title="Dépenses par poste hôtelier"
                items={summary?.expensesByCategory || []}
                emptyLabel="Aucune dépense saisie sur cette période."
                barColor="fill-[#1F6F5C]"
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Flux journalier */}
              <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-[var(--rm-ink)] flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-[#2E8A73] dark:text-[#56C0A6]" />
                    <span>Encaissements vs Dépenses (par jour)</span>
                  </h3>
                  <div className="flex items-center gap-3 text-[11px] font-semibold text-[var(--rm-ink-muted)]">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-sm bg-[#2E8A73]" />
                      Entrées
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-sm bg-[#1F6F5C]" />
                      Sorties
                    </span>
                  </div>
                </div>
                {summary && summary.dailySeries.length > 0 ? (
                  <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                    {summary.dailySeries.map((pt) => {
                      const inPct = Math.round((pt.collectedXof / maxDailyValue) * 100);
                      const outPct = Math.round((pt.expensesXof / maxDailyValue) * 100);
                      return (
                        <div key={pt.date} className="space-y-1 text-[11px]">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-[var(--rm-ink)]">
                              {formatShortDateFr(pt.date)}
                            </span>
                            <span className="text-[var(--rm-ink-muted)]">
                              <span className="font-semibold text-teal-600 dark:text-teal-400">
                                +{formatFcfa(pt.collectedXof)}
                              </span>{' '}
                              / {' '}
                              <span className="font-semibold text-[#1F6F5C] dark:text-[#56C0A6]">
                                -{formatFcfa(pt.expensesXof)}
                              </span>
                            </span>
                          </div>
                          <div className="space-y-0.5">
                            <svg
                              className="w-full h-1.5 rounded bg-[var(--rm-surface-muted)]"
                              viewBox="0 0 100 4"
                              preserveAspectRatio="none"
                              aria-hidden="true"
                            >
                              <rect
                                x="0"
                                y="0"
                                width={inPct}
                                height="4"
                                rx="2"
                                className="fill-[#2E8A73]"
                              />
                            </svg>
                            <svg
                              className="w-full h-1.5 rounded bg-[var(--rm-surface-muted)]"
                              viewBox="0 0 100 4"
                              preserveAspectRatio="none"
                              aria-hidden="true"
                            >
                              <rect
                                x="0"
                                y="0"
                                width={outPct}
                                height="4"
                                rx="2"
                                className="fill-[#1F6F5C]"
                              />
                            </svg>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-[var(--rm-ink-muted)] py-6 text-center">
                    Aucun mouvement financier enregistré sur cette période.
                  </p>
                )}
              </div>

              {/* Performance par type de chambre */}
              <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5 space-y-3">
                <h3 className="text-sm font-extrabold text-[var(--rm-ink)]">
                  Performance par type de chambre
                </h3>
                {summary && summary.roomTypePerformance.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="text-[var(--rm-ink-muted)] border-b border-[var(--rm-border)]">
                        <tr>
                          <th className="py-2 font-bold">Catégorie</th>
                          <th className="py-2 font-bold text-right">Séjours</th>
                          <th className="py-2 font-bold text-right">Nuitées</th>
                          <th className="py-2 font-bold text-right">Tarif moy.</th>
                          <th className="py-2 font-bold text-right">CA Nuitées</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--rm-border)]">
                        {summary.roomTypePerformance.map((rt) => (
                          <tr key={rt.roomTypeId}>
                            <td className="py-2.5 font-bold text-[var(--rm-ink)]">
                              {rt.roomTypeName}
                            </td>
                            <td className="py-2.5 text-right">{rt.staysCount}</td>
                            <td className="py-2.5 text-right">{rt.nightsSold}</td>
                            <td className="py-2.5 text-right">
                              {formatFcfa(rt.avgRateXof)}
                            </td>
                            <td className="py-2.5 text-right font-extrabold text-[#2E8A73] dark:text-[#56C0A6]">
                              {formatFcfa(rt.revenueXof)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-xs text-[var(--rm-ink-muted)] py-6 text-center">
                    Aucun séjour comptabilisé sur cette période.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Onglet Dépenses Hôtel */}
        {activeTab === 'expenses' && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setExpenseCategoryFilter('ALL')}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                  expenseCategoryFilter === 'ALL'
                    ? 'bg-[#1F6F5C] text-white border-[#1F6F5C]'
                    : 'bg-[var(--rm-surface)] text-[var(--rm-ink)] border-[var(--rm-border)]'
                }`}
              >
                Toutes
              </button>
              {(Object.keys(HOTEL_EXPENSE_CATEGORY_LABELS) as HotelExpenseCategory[]).map(
                (cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setExpenseCategoryFilter(cat)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                      expenseCategoryFilter === cat
                        ? 'bg-[#1F6F5C] text-white border-[#1F6F5C]'
                        : 'bg-[var(--rm-surface)] text-[var(--rm-ink)] border-[var(--rm-border)]'
                    }`}
                  >
                    {HOTEL_EXPENSE_CATEGORY_LABELS[cat]}
                  </button>
                ),
              )}
            </div>

            <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[var(--rm-surface-soft)] text-[var(--rm-ink-muted)] border-b border-[var(--rm-border)]">
                    <tr>
                      <th className="px-4 py-3 font-bold">Date</th>
                      <th className="px-4 py-3 font-bold">Catégorie</th>
                      <th className="px-4 py-3 font-bold">Description</th>
                      <th className="px-4 py-3 font-bold">Fournisseur</th>
                      <th className="px-4 py-3 font-bold">Paiement</th>
                      <th className="px-4 py-3 font-bold text-right">Montant</th>
                      {canWrite && (
                        <th className="px-4 py-3 font-bold text-right">Actions</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--rm-border)]">
                    {filteredExpenses.length > 0 ? (
                      filteredExpenses.map((exp) => (
                        <tr key={exp.id} className="hover:bg-[var(--rm-surface-soft)]/50">
                          <td className="px-4 py-3 whitespace-nowrap text-[var(--rm-ink)]">
                            {formatShortDateFr(exp.expenseDate)}
                          </td>
                          <td className="px-4 py-3 font-semibold text-[var(--rm-ink-muted)]">
                            {HOTEL_EXPENSE_CATEGORY_LABELS[exp.category]}
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-bold text-[var(--rm-ink)]">
                              {exp.description}
                            </p>
                            {exp.reference && (
                              <p className="font-mono text-[10px] text-[var(--rm-ink-muted)]">
                                Réf. {exp.reference}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 text-[var(--rm-ink-muted)]">
                            {exp.supplier || '—'}
                          </td>
                          <td className="px-4 py-3 text-[var(--rm-ink)]">
                            {HOTEL_PAYMENT_METHOD_LABELS[exp.paymentMethod]}
                          </td>
                          <td className="px-4 py-3 text-right font-extrabold text-rose-600 dark:text-rose-400">
                            {formatFcfa(exp.amountXof)}
                          </td>
                          {canWrite && (
                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditExpense(exp)}
                                  className="rounded-lg border border-[var(--rm-border)] p-1.5 text-[var(--rm-ink)] hover:bg-[var(--rm-surface-muted)] cursor-pointer"
                                  aria-label="Modifier la dépense"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDelete(exp)}
                                  className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                                  aria-label="Supprimer la dépense"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td
                          colSpan={canWrite ? 7 : 6}
                          className="px-4 py-10 text-center text-[var(--rm-ink-muted)]"
                        >
                          Aucune dépense hôtelière enregistrée sur cette période.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Onglet Encaissements */}
        {activeTab === 'payments' && (
          <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--rm-surface-soft)] text-[var(--rm-ink-muted)] border-b border-[var(--rm-border)]">
                  <tr>
                    <th className="px-4 py-3 font-bold">Date</th>
                    <th className="px-4 py-3 font-bold">Séjour</th>
                    <th className="px-4 py-3 font-bold">Client</th>
                    <th className="px-4 py-3 font-bold">Chambre</th>
                    <th className="px-4 py-3 font-bold">Mode</th>
                    <th className="px-4 py-3 font-bold">Référence</th>
                    <th className="px-4 py-3 font-bold text-right">Montant</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--rm-border)]">
                  {summary && summary.payments.length > 0 ? (
                    summary.payments.map((p) => (
                      <tr key={p.id} className="hover:bg-[var(--rm-surface-soft)]/50">
                        <td className="px-4 py-3 whitespace-nowrap text-[var(--rm-ink)]">
                          {formatShortDateFr(p.createdAt)}
                        </td>
                        <td className="px-4 py-3">
                          <Link
                            to={`/app/hotel/stays?stayId=${p.stayId}`}
                            className="font-mono font-bold text-[#2E8A73] dark:text-[#56C0A6] hover:underline"
                          >
                            {p.stayReference}
                          </Link>
                        </td>
                        <td className="px-4 py-3 font-bold text-[var(--rm-ink)]">
                          {p.guestName}
                        </td>
                        <td className="px-4 py-3 text-[var(--rm-ink-muted)]">
                          {p.roomNumber ? `Ch. ${p.roomNumber}` : '—'}
                        </td>
                        <td className="px-4 py-3 text-[var(--rm-ink)]">
                          {HOTEL_PAYMENT_METHOD_LABELS[p.method]}
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-[var(--rm-ink-muted)]">
                          {p.reference || '—'}
                        </td>
                        <td className="px-4 py-3 text-right font-extrabold text-emerald-600 dark:text-emerald-400">
                          {formatFcfa(p.amountXof)}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-10 text-center text-[var(--rm-ink-muted)]"
                      >
                        Aucun encaissement hôtelier sur cette période.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Onglet Créances clients */}
        {activeTab === 'receivables' && (
          <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--rm-surface-soft)] text-[var(--rm-ink-muted)] border-b border-[var(--rm-border)]">
                  <tr>
                    <th className="px-4 py-3 font-bold">Référence</th>
                    <th className="px-4 py-3 font-bold">Client</th>
                    <th className="px-4 py-3 font-bold">Chambre</th>
                    <th className="px-4 py-3 font-bold">Départ</th>
                    <th className="px-4 py-3 font-bold">Statut</th>
                    <th className="px-4 py-3 font-bold text-right">Facturé</th>
                    <th className="px-4 py-3 font-bold text-right">Payé</th>
                    <th className="px-4 py-3 font-bold text-right">Reste dû</th>
                    <th className="px-4 py-3 font-bold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--rm-border)]">
                  {summary && summary.pendingStays.length > 0 ? (
                    summary.pendingStays.map((s) => (
                      <tr key={s.id} className="hover:bg-[var(--rm-surface-soft)]/50">
                        <td className="px-4 py-3 font-mono font-bold text-[var(--rm-ink)]">
                          {s.reference}
                        </td>
                        <td className="px-4 py-3 font-bold text-[var(--rm-ink)]">
                          {s.guestName}
                        </td>
                        <td className="px-4 py-3 text-[var(--rm-ink-muted)]">
                          Ch. {s.roomNumber}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {formatShortDateFr(s.checkOutDate)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-block rounded-md border px-2 py-0.5 text-[10px] font-bold ${STAY_STATUS_BADGE[s.status]}`}
                          >
                            {HOTEL_STAY_STATUS_LABELS[s.status]}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {formatFcfa(s.totalChargesXof)}
                        </td>
                        <td className="px-4 py-3 text-right text-emerald-600 dark:text-emerald-400">
                          {formatFcfa(s.totalPaidXof)}
                        </td>
                        <td className="px-4 py-3 text-right font-extrabold text-[#1F6F5C] dark:text-[#56C0A6]">
                          {formatFcfa(s.balanceDueXof)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Link
                            to={`/app/hotel/stays?stayId=${s.id}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#2E8A73] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#23725E]"
                          >
                            <Receipt className="w-3 h-3" />
                            <span>Encaisser</span>
                          </Link>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td
                        colSpan={9}
                        className="px-4 py-10 text-center text-[var(--rm-ink-muted)]"
                      >
                        <div className="inline-flex items-center gap-2">
                          <AlertCircle className="w-4 h-4 text-emerald-500" />
                          <span>Aucune créance en attente : tous les folios sont soldés.</span>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
        </>
        )}
      </div>

      {/* Modal Dépense Hôtelière */}
      {expenseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--rm-border)]">
              <h3 className="text-sm font-extrabold text-[var(--rm-ink)]">
                {editingExpense
                  ? 'Modifier la dépense hôtelière'
                  : 'Nouvelle dépense hôtelière'}
              </h3>
              <button
                type="button"
                onClick={() => setExpenseModalOpen(false)}
                className="p-1 text-[var(--rm-ink-muted)] hover:text-[var(--rm-ink)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={submitExpense} className="p-5 space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[var(--rm-ink)] mb-1">
                    Catégorie
                  </label>
                  <select
                    value={expenseForm.category}
                    onChange={(e) =>
                      setExpenseForm({
                        ...expenseForm,
                        category: e.target.value as HotelExpenseCategory,
                      })
                    }
                    className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2 text-[var(--rm-ink)]"
                  >
                    {(
                      Object.keys(HOTEL_EXPENSE_CATEGORY_LABELS) as HotelExpenseCategory[]
                    ).map((cat) => (
                      <option key={cat} value={cat}>
                        {HOTEL_EXPENSE_CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[var(--rm-ink)] mb-1">
                    Date
                  </label>
                  <input
                    required
                    type="date"
                    value={expenseForm.expenseDate}
                    onChange={(e) =>
                      setExpenseForm({ ...expenseForm, expenseDate: e.target.value })
                    }
                    className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2 text-[var(--rm-ink)]"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[var(--rm-ink)] mb-1">
                  Description / Libellé
                </label>
                <input
                  required
                  type="text"
                  value={expenseForm.description}
                  onChange={(e) =>
                    setExpenseForm({ ...expenseForm, description: e.target.value })
                  }
                  placeholder="Ex. Blanchisserie draps et serviettes"
                  className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2 text-[var(--rm-ink)]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[var(--rm-ink)] mb-1">
                    Montant (FCFA)
                  </label>
                  <input
                    required
                    min={1}
                    type="number"
                    value={expenseForm.amountXof}
                    onChange={(e) =>
                      setExpenseForm({
                        ...expenseForm,
                        amountXof: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2 text-[var(--rm-ink)]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[var(--rm-ink)] mb-1">
                    Mode de paiement
                  </label>
                  <select
                    value={expenseForm.paymentMethod}
                    onChange={(e) =>
                      setExpenseForm({
                        ...expenseForm,
                        paymentMethod: e.target.value as HotelPaymentMethod,
                      })
                    }
                    className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2 text-[var(--rm-ink)]"
                  >
                    {(Object.keys(HOTEL_PAYMENT_METHOD_LABELS) as HotelPaymentMethod[]).map(
                      (m) => (
                        <option key={m} value={m}>
                          {HOTEL_PAYMENT_METHOD_LABELS[m]}
                        </option>
                      ),
                    )}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[var(--rm-ink)] mb-1">
                    Fournisseur
                  </label>
                  <input
                    type="text"
                    value={expenseForm.supplier}
                    onChange={(e) =>
                      setExpenseForm({ ...expenseForm, supplier: e.target.value })
                    }
                    className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2 text-[var(--rm-ink)]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[var(--rm-ink)] mb-1">
                    Référence facture / reçu
                  </label>
                  <input
                    type="text"
                    value={expenseForm.reference}
                    onChange={(e) =>
                      setExpenseForm({ ...expenseForm, reference: e.target.value })
                    }
                    className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2 text-[var(--rm-ink)]"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[var(--rm-ink)] mb-1">
                  Notes
                </label>
                <textarea
                  rows={2}
                  value={expenseForm.notes}
                  onChange={(e) =>
                    setExpenseForm({ ...expenseForm, notes: e.target.value })
                  }
                  className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2 text-[var(--rm-ink)]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setExpenseModalOpen(false)}
                  className="rounded-xl border border-[var(--rm-border)] px-4 py-2 font-semibold text-[var(--rm-ink)] cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#1F6F5C] px-4 py-2 font-bold text-white hover:bg-[#185849] disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Enregistrement…' : 'Enregistrer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Confirmation Suppression */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5 space-y-4 shadow-2xl">
            <h3 className="text-sm font-extrabold text-[var(--rm-ink)]">
              Supprimer cette dépense ?
            </h3>
            <p className="text-xs text-[var(--rm-ink-muted)]">
              « {confirmDelete.description} » ({formatFcfa(confirmDelete.amountXof)}) sera
              définitivement retirée des charges de l’hôtel.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="rounded-xl border border-[var(--rm-border)] px-4 py-2 text-xs font-semibold text-[var(--rm-ink)] cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleDeleteExpense()}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
              >
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}
    </RestaurantLayout>
  );
}
