import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Play,
  Plus,
  Receipt,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '../../services/api';
import { useToast } from '../../components/Toast';
import { formatFcfa, formatTimeFr } from '../../utils/format';
import {
  HOTEL_COMPLEX_SERVICE_CATEGORY_LABELS,
  HOTEL_COMPLEX_SERVICE_STATUS_LABELS,
  type HotelComplexServiceCatalogItem,
  type HotelComplexServiceCategory,
  type HotelComplexServiceOrder,
  type HotelRoom,
  type HotelStay,
} from '../../shared/hotel';

interface ComplexOperationsPanelProps {
  rooms: HotelRoom[];
  activeStays: HotelStay[];
  canWrite: boolean;
  canManage: boolean;
  refreshTick: number;
  onChanged: () => void;
}

type SubView = 'orders' | 'catalog';

const CATEGORY_OPTIONS: Array<{ value: 'ALL' | HotelComplexServiceCategory; label: string }> = [
  { value: 'ALL', label: 'Toutes' },
  { value: 'ROOM_SERVICE', label: 'Room service' },
  { value: 'LAUNDRY', label: 'Blanchisserie' },
  { value: 'SPA', label: 'Spa' },
  { value: 'POOL', label: 'Piscine' },
  { value: 'ACTIVITY', label: 'Activités' },
  { value: 'EVENT', label: 'Événementiel' },
  { value: 'OTHER', label: 'Annexes' },
];

const ORDER_STATUS_TEXT: Record<HotelComplexServiceOrder['status'], string> = {
  PENDING: 'text-amber-700 dark:text-amber-300',
  IN_PROGRESS: 'text-sky-700 dark:text-sky-300',
  COMPLETED: 'text-emerald-700 dark:text-emerald-300',
  CANCELLED: 'text-[var(--rm-ink-muted)]',
};

export function ComplexOperationsPanel({
  rooms,
  activeStays,
  canWrite,
  canManage,
  refreshTick,
  onChanged,
}: ComplexOperationsPanelProps) {
  const { notify } = useToast();
  const [subView, setSubView] = useState<SubView>('orders');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | HotelComplexServiceCategory>('ALL');
  const [orders, setOrders] = useState<HotelComplexServiceOrder[]>([]);
  const [catalog, setCatalog] = useState<HotelComplexServiceCatalogItem[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showCreateOrder, setShowCreateOrder] = useState(false);
  const [showCreateCatalog, setShowCreateCatalog] = useState(false);

  const [orderForm, setOrderForm] = useState({
    catalogItemId: '',
    category: 'SPA' as HotelComplexServiceCategory,
    stayId: '',
    roomId: '',
    guestName: '',
    title: '',
    notes: '',
    quantity: 1,
    unitPriceXof: 15000,
    scheduledAt: '',
    assignedTo: '',
    billToFolioNow: false,
  });

  const [catalogForm, setCatalogForm] = useState({
    category: 'SPA' as HotelComplexServiceCategory,
    name: '',
    description: '',
    unitPriceXof: 15000,
    unitLabel: 'prestation',
  });

  const [billModalOrder, setBillModalOrder] = useState<HotelComplexServiceOrder | null>(null);
  const [billStayId, setBillStayId] = useState('');

  const loadData = useCallback(async () => {
    try {
      const catQuery = categoryFilter !== 'ALL' ? `?category=${categoryFilter}` : '';
      const [ordersRes, catalogRes] = await Promise.all([
        apiFetch<{ orders: HotelComplexServiceOrder[] }>(
          `/api/restaurant/hotel/complex-services/orders${catQuery}`,
        ),
        apiFetch<{ items: HotelComplexServiceCatalogItem[] }>(
          `/api/restaurant/hotel/complex-services/catalog${catQuery}`,
        ),
      ]);
      setOrders(ordersRes.orders || []);
      setCatalog(catalogRes.items || []);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur de chargement.', 'error');
    }
  }, [categoryFilter, notify]);

  useEffect(() => {
    void loadData();
  }, [loadData, refreshTick]);

  const handleSelectCatalogItem = (itemId: string) => {
    const found = catalog.find((c) => c.id === itemId);
    if (!found) {
      setOrderForm((prev) => ({ ...prev, catalogItemId: '' }));
      return;
    }
    setOrderForm((prev) => ({
      ...prev,
      catalogItemId: found.id,
      category: found.category,
      title: found.name,
      unitPriceXof: found.unitPriceXof,
    }));
  };

  const handleSelectStay = (stayId: string) => {
    const stay = activeStays.find((s) => s.id === stayId);
    setOrderForm((prev) => ({
      ...prev,
      stayId,
      roomId: stay?.roomId || prev.roomId,
      guestName: stay?.guestName || prev.guestName,
    }));
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderForm.title.trim()) {
      notify('Veuillez saisir le libellé de la prestation.', 'error');
      return;
    }
    try {
      setBusyId('create-order');
      await apiFetch('/api/restaurant/hotel/complex-services/orders', {
        method: 'POST',
        body: JSON.stringify({
          catalogItemId: orderForm.catalogItemId || null,
          category: orderForm.category,
          stayId: orderForm.stayId || null,
          roomId: orderForm.roomId || null,
          guestName: orderForm.guestName.trim(),
          title: orderForm.title.trim(),
          notes: orderForm.notes.trim(),
          quantity: Math.max(1, Number(orderForm.quantity) || 1),
          unitPriceXof: Math.max(0, Math.round(Number(orderForm.unitPriceXof) || 0)),
          scheduledAt: orderForm.scheduledAt || null,
          assignedTo: orderForm.assignedTo.trim(),
          billToFolioNow: Boolean(orderForm.billToFolioNow && orderForm.stayId),
        }),
      });
      notify('Prestation enregistrée.', 'success');
      setShowCreateOrder(false);
      setOrderForm({
        catalogItemId: '',
        category: 'SPA',
        stayId: '',
        roomId: '',
        guestName: '',
        title: '',
        notes: '',
        quantity: 1,
        unitPriceXof: 15000,
        scheduledAt: '',
        assignedTo: '',
        billToFolioNow: false,
      });
      await loadData();
      onChanged();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Création impossible.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateStatus = async (
    order: HotelComplexServiceOrder,
    status: 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED',
  ) => {
    try {
      setBusyId(order.id);
      await apiFetch(`/api/restaurant/hotel/complex-services/orders/${order.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      notify(`Prestation → ${HOTEL_COMPLEX_SERVICE_STATUS_LABELS[status]}`, 'success');
      await loadData();
      onChanged();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Mise à jour impossible.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleBillToFolio = async (order: HotelComplexServiceOrder, stayId?: string) => {
    const resolvedStayId = stayId || order.stayId || '';
    if (!resolvedStayId) {
      setBillModalOrder(order);
      setBillStayId(activeStays[0]?.id || '');
      return;
    }
    try {
      setBusyId(order.id);
      await apiFetch(`/api/restaurant/hotel/complex-services/orders/${order.id}/bill-folio`, {
        method: 'POST',
        body: JSON.stringify({ stayId: resolvedStayId }),
      });
      notify('Prestation facturée sur le folio client.', 'success');
      setBillModalOrder(null);
      await loadData();
      onChanged();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Facturation folio impossible.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveCatalogItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catalogForm.name.trim()) {
      notify('Veuillez indiquer un nom.', 'error');
      return;
    }
    try {
      setBusyId('create-catalog');
      await apiFetch('/api/restaurant/hotel/complex-services/catalog', {
        method: 'POST',
        body: JSON.stringify({
          category: catalogForm.category,
          name: catalogForm.name.trim(),
          description: catalogForm.description.trim(),
          unitPriceXof: Math.max(0, Math.round(Number(catalogForm.unitPriceXof) || 0)),
          unitLabel: catalogForm.unitLabel.trim() || 'prestation',
        }),
      });
      notify('Prestation ajoutée au catalogue.', 'success');
      setShowCreateCatalog(false);
      setCatalogForm({
        category: 'SPA',
        name: '',
        description: '',
        unitPriceXof: 15000,
        unitLabel: 'prestation',
      });
      await loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur d’enregistrement.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteCatalogItem = async (item: HotelComplexServiceCatalogItem) => {
    try {
      setBusyId(item.id);
      await apiFetch(`/api/restaurant/hotel/complex-services/catalog/${item.id}`, {
        method: 'DELETE',
      });
      notify('Prestation retirée du catalogue.', 'success');
      await loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Suppression impossible.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const totals = useMemo(() => {
    const active = orders.filter((o) => o.status !== 'CANCELLED');
    const revenue = active.reduce((sum, o) => sum + (o.totalXof || 0), 0);
    const billed = active.filter((o) => o.billedToFolio).reduce((sum, o) => sum + (o.totalXof || 0), 0);
    const pending = active.filter((o) => o.status === 'PENDING' || o.status === 'IN_PROGRESS').length;
    return { revenue, billed, pending };
  }, [orders]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--rm-ink-muted)] tabular-nums">
          <span>
            En cours : <strong className="text-[var(--rm-ink)]">{totals.pending}</strong>
          </span>
          <span>·</span>
          <span>
            CA prestations :{' '}
            <strong className="text-[var(--rm-ink)]">{formatFcfa(totals.revenue)}</strong>
          </span>
          <span>·</span>
          <span>
            Facturé au folio :{' '}
            <strong className="text-emerald-700 dark:text-emerald-300">
              {formatFcfa(totals.billed)}
            </strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-1 gap-1">
            <button
              type="button"
              onClick={() => setSubView('orders')}
              className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold transition-colors cursor-pointer ${
                subView === 'orders'
                  ? 'bg-[#1D2623] text-white dark:bg-[#2E8A73]'
                  : 'text-[var(--rm-ink-muted)] hover:text-[var(--rm-ink)]'
              }`}
            >
              Prestations ({orders.length})
            </button>
            <button
              type="button"
              onClick={() => setSubView('catalog')}
              className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold transition-colors cursor-pointer ${
                subView === 'catalog'
                  ? 'bg-[#1D2623] text-white dark:bg-[#2E8A73]'
                  : 'text-[var(--rm-ink-muted)] hover:text-[var(--rm-ink)]'
              }`}
            >
              Catalogue ({catalog.length})
            </button>
          </div>

          {subView === 'orders' && canWrite && (
            <button
              type="button"
              onClick={() => setShowCreateOrder((v) => !v)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#1D2623] dark:bg-[#2E8A73] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-95 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Nouvelle prestation</span>
            </button>
          )}
          {subView === 'catalog' && canManage && (
            <button
              type="button"
              onClick={() => setShowCreateCatalog((v) => !v)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#1D2623] dark:bg-[#2E8A73] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-95 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Ajouter au catalogue</span>
            </button>
          )}
        </div>
      </div>

      {/* Filtre par pôle */}
      <div className="flex flex-wrap gap-1.5">
        {CATEGORY_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => setCategoryFilter(opt.value)}
            className={`min-h-[36px] rounded-lg border px-3 text-xs font-semibold transition-colors cursor-pointer ${
              categoryFilter === opt.value
                ? 'border-[#1D2623] bg-[#1D2623] text-white dark:border-[#2E8A73] dark:bg-[#2E8A73]'
                : 'border-[var(--rm-border)] bg-[var(--rm-surface)] text-[var(--rm-ink-muted)] hover:text-[var(--rm-ink)]'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Formulaire de création commande prestation */}
      {subView === 'orders' && showCreateOrder && canWrite && (
        <form
          onSubmit={handleCreateOrder}
          className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-4 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[var(--rm-ink)]">
              Enregistrer une prestation complexe
            </h3>
            <button
              type="button"
              onClick={() => setShowCreateOrder(false)}
              className="p-1 text-[var(--rm-ink-muted)] hover:text-[var(--rm-ink)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-semibold text-[var(--rm-ink-muted)]">Prestation du catalogue</span>
              <select
                value={orderForm.catalogItemId}
                onChange={(e) => handleSelectCatalogItem(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 text-[var(--rm-ink)] outline-none focus:border-[#2E8A73]"
              >
                <option value="">Saisie libre</option>
                {catalog.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({formatFcfa(c.unitPriceXof)})
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-[var(--rm-ink-muted)]">Catégorie</span>
              <select
                value={orderForm.category}
                onChange={(e) =>
                  setOrderForm((prev) => ({
                    ...prev,
                    category: e.target.value as HotelComplexServiceCategory,
                  }))
                }
                className="min-h-[42px] w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 text-[var(--rm-ink)] outline-none focus:border-[#2E8A73]"
              >
                {(Object.keys(HOTEL_COMPLEX_SERVICE_CATEGORY_LABELS) as HotelComplexServiceCategory[]).map(
                  (key) => (
                    <option key={key} value={key}>
                      {HOTEL_COMPLEX_SERVICE_CATEGORY_LABELS[key]}
                    </option>
                  ),
                )}
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-[var(--rm-ink-muted)]">Séjour client actif</span>
              <select
                value={orderForm.stayId}
                onChange={(e) => handleSelectStay(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 text-[var(--rm-ink)] outline-none focus:border-[#2E8A73]"
              >
                <option value="">Aucun séjour lié (client externe)</option>
                {activeStays.map((s) => (
                  <option key={s.id} value={s.id}>
                    Ch. {s.roomNumber} · {s.guestName} ({s.reference})
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-[var(--rm-ink-muted)]">Libellé</span>
              <input
                type="text"
                required
                value={orderForm.title}
                onChange={(e) => setOrderForm((prev) => ({ ...prev, title: e.target.value }))}
                placeholder="Ex. Massage relaxant 60 min"
                className="min-h-[42px] w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 text-[var(--rm-ink)] outline-none focus:border-[#2E8A73]"
              />
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-[var(--rm-ink-muted)]">Chambre (optionnel)</span>
              <select
                value={orderForm.roomId}
                onChange={(e) => setOrderForm((prev) => ({ ...prev, roomId: e.target.value }))}
                className="min-h-[42px] w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 text-[var(--rm-ink)] outline-none focus:border-[#2E8A73]"
              >
                <option value="">—</option>
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    Chambre {r.number}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-[var(--rm-ink-muted)]">Nom du client</span>
              <input
                type="text"
                value={orderForm.guestName}
                onChange={(e) => setOrderForm((prev) => ({ ...prev, guestName: e.target.value }))}
                placeholder="Ex. M. Koné"
                className="min-h-[42px] w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 text-[var(--rm-ink)] outline-none focus:border-[#2E8A73]"
              />
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-[var(--rm-ink-muted)]">Quantité</span>
              <input
                type="number"
                min={1}
                max={500}
                value={orderForm.quantity}
                onChange={(e) =>
                  setOrderForm((prev) => ({ ...prev, quantity: Math.max(1, Number(e.target.value) || 1) }))
                }
                className="min-h-[42px] w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 text-[var(--rm-ink)] tabular-nums outline-none focus:border-[#2E8A73]"
              />
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-[var(--rm-ink-muted)]">Prix unitaire (FCFA)</span>
              <input
                type="number"
                min={0}
                value={orderForm.unitPriceXof}
                onChange={(e) =>
                  setOrderForm((prev) => ({ ...prev, unitPriceXof: Math.max(0, Number(e.target.value) || 0) }))
                }
                className="min-h-[42px] w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 text-[var(--rm-ink)] tabular-nums outline-none focus:border-[#2E8A73]"
              />
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-[var(--rm-ink-muted)]">Intervenant</span>
              <input
                type="text"
                value={orderForm.assignedTo}
                onChange={(e) => setOrderForm((prev) => ({ ...prev, assignedTo: e.target.value }))}
                placeholder="Ex. Praticienne Spa"
                className="min-h-[42px] w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 text-[var(--rm-ink)] outline-none focus:border-[#2E8A73]"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-[var(--rm-ink)]">
              <input
                type="checkbox"
                checked={orderForm.billToFolioNow}
                disabled={!orderForm.stayId}
                onChange={(e) =>
                  setOrderForm((prev) => ({ ...prev, billToFolioNow: e.target.checked }))
                }
                className="h-4 w-4 accent-[#2E8A73]"
              />
              <span>Facturer immédiatement sur le folio client</span>
            </label>

            <div className="flex items-center gap-3">
              <span className="text-xs text-[var(--rm-ink-muted)] tabular-nums">
                Total :{' '}
                <strong className="text-sm text-[var(--rm-ink)]">
                  {formatFcfa(orderForm.quantity * orderForm.unitPriceXof)}
                </strong>
              </span>
              <button
                type="submit"
                disabled={busyId === 'create-order'}
                className="min-h-[42px] rounded-xl bg-[#1D2623] dark:bg-[#2E8A73] px-4 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                Enregistrer
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Formulaire ajout catalogue */}
      {subView === 'catalog' && showCreateCatalog && canManage && (
        <form
          onSubmit={handleSaveCatalogItem}
          className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[var(--rm-ink)]">
              Nouvelle offre au catalogue
            </h3>
            <button
              type="button"
              onClick={() => setShowCreateCatalog(false)}
              className="p-1 text-[var(--rm-ink-muted)] hover:text-[var(--rm-ink)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-semibold text-[var(--rm-ink-muted)]">Catégorie</span>
              <select
                value={catalogForm.category}
                onChange={(e) =>
                  setCatalogForm((prev) => ({
                    ...prev,
                    category: e.target.value as HotelComplexServiceCategory,
                  }))
                }
                className="min-h-[42px] w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 text-[var(--rm-ink)]"
              >
                {(Object.keys(HOTEL_COMPLEX_SERVICE_CATEGORY_LABELS) as HotelComplexServiceCategory[]).map(
                  (key) => (
                    <option key={key} value={key}>
                      {HOTEL_COMPLEX_SERVICE_CATEGORY_LABELS[key]}
                    </option>
                  ),
                )}
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-[var(--rm-ink-muted)]">Nom</span>
              <input
                type="text"
                required
                value={catalogForm.name}
                onChange={(e) => setCatalogForm((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="Ex. Pressing costume"
                className="min-h-[42px] w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 text-[var(--rm-ink)]"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-[var(--rm-ink-muted)]">Tarif (FCFA)</span>
              <input
                type="number"
                min={0}
                value={catalogForm.unitPriceXof}
                onChange={(e) =>
                  setCatalogForm((prev) => ({ ...prev, unitPriceXof: Math.max(0, Number(e.target.value) || 0) }))
                }
                className="min-h-[42px] w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 text-[var(--rm-ink)] tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-[var(--rm-ink-muted)]">Unité</span>
              <input
                type="text"
                value={catalogForm.unitLabel}
                onChange={(e) => setCatalogForm((prev) => ({ ...prev, unitLabel: e.target.value }))}
                placeholder="séance, pièce, journée…"
                className="min-h-[42px] w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 text-[var(--rm-ink)]"
              />
            </label>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busyId === 'create-catalog'}
              className="min-h-[42px] rounded-xl bg-[#1D2623] dark:bg-[#2E8A73] px-4 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              Enregistrer l’offre
            </button>
          </div>
        </form>
      )}

      {/* Liste des commandes */}
      {subView === 'orders' ? (
        <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] divide-y divide-[var(--rm-border)]">
          {orders.length === 0 ? (
            <div className="p-10 text-center text-xs text-[var(--rm-ink-muted)]">
              <Sparkles className="mx-auto mb-2 h-6 w-6 opacity-40" />
              Aucune prestation enregistrée pour cette catégorie.
            </div>
          ) : (
            orders.map((order) => (
              <div
                key={order.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 text-xs"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-semibold text-[var(--rm-ink)] text-sm">
                      {order.title}
                    </span>
                    <span className={`font-semibold ${ORDER_STATUS_TEXT[order.status]}`}>
                      {HOTEL_COMPLEX_SERVICE_STATUS_LABELS[order.status]}
                    </span>
                    {order.billedToFolio && (
                      <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                        · Facturée folio
                      </span>
                    )}
                  </div>
                  <div className="text-[var(--rm-ink-muted)] flex flex-wrap items-center gap-x-1.5 gap-y-0.5 tabular-nums">
                    <span>{HOTEL_COMPLEX_SERVICE_CATEGORY_LABELS[order.category]}</span>
                    {order.roomNumber && (
                      <>
                        <span>·</span>
                        <span>Ch. {order.roomNumber}</span>
                      </>
                    )}
                    {order.guestName && (
                      <>
                        <span>·</span>
                        <span>{order.guestName}</span>
                      </>
                    )}
                    {order.assignedTo && (
                      <>
                        <span>·</span>
                        <span>{order.assignedTo}</span>
                      </>
                    )}
                    <span>·</span>
                    <span>
                      {order.quantity} × {formatFcfa(order.unitPriceXof)}
                    </span>
                    <span>·</span>
                    <span className="font-mono">{formatTimeFr(order.createdAt)}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <span className="text-sm font-bold text-[var(--rm-ink)] tabular-nums mr-1">
                    {formatFcfa(order.totalXof)}
                  </span>

                  {canWrite && order.status === 'PENDING' && (
                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={() => void handleUpdateStatus(order, 'IN_PROGRESS')}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-2.5 text-xs font-semibold text-[var(--rm-ink)] hover:bg-[var(--rm-surface-muted)] cursor-pointer"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>Démarrer</span>
                    </button>
                  )}

                  {canWrite && (order.status === 'PENDING' || order.status === 'IN_PROGRESS') && (
                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={() => void handleUpdateStatus(order, 'COMPLETED')}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Terminer</span>
                    </button>
                  )}

                  {canWrite && !order.billedToFolio && order.status !== 'CANCELLED' && (
                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={() => void handleBillToFolio(order)}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-[#1D2623] dark:bg-[#2E8A73] px-2.5 text-xs font-semibold text-white hover:opacity-95 cursor-pointer"
                    >
                      <Receipt className="h-3.5 w-3.5" />
                      <span>Facturer au folio</span>
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] divide-y divide-[var(--rm-border)]">
          {catalog.length === 0 ? (
            <div className="p-10 text-center text-xs text-[var(--rm-ink-muted)]">
              Aucune prestation configurée dans le catalogue.
            </div>
          ) : (
            catalog.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <p className="text-sm font-semibold text-[var(--rm-ink)]">{item.name}</p>
                  <p className="text-[var(--rm-ink-muted)]">
                    {HOTEL_COMPLEX_SERVICE_CATEGORY_LABELS[item.category]} · par {item.unitLabel}
                    {item.description ? ` · ${item.description}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-sm font-bold text-[var(--rm-ink)] tabular-nums">
                    {formatFcfa(item.unitPriceXof)}
                  </span>
                  {canManage && (
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void handleDeleteCatalogItem(item)}
                      className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                      title="Supprimer du catalogue"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Modal sélection séjour pour facturation folio */}
      {billModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[var(--rm-ink)]">
                  Facturer sur un folio client
                </h3>
                <p className="text-xs text-[var(--rm-ink-muted)]">
                  {billModalOrder.title} · {formatFcfa(billModalOrder.totalXof)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBillModalOrder(null)}
                className="p-1 text-[var(--rm-ink-muted)] hover:text-[var(--rm-ink)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {activeStays.length === 0 ? (
              <p className="text-xs text-rose-700 dark:text-rose-300">
                Aucun séjour actuellement en cours (check-in) pour imputer cette prestation.
              </p>
            ) : (
              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-[var(--rm-ink-muted)]">Séjour destinataire</span>
                <select
                  value={billStayId}
                  onChange={(e) => setBillStayId(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 text-[var(--rm-ink)]"
                >
                  {activeStays.map((s) => (
                    <option key={s.id} value={s.id}>
                      Ch. {s.roomNumber} · {s.guestName} ({s.reference})
                    </option>
                  ))}
                </select>
              </label>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBillModalOrder(null)}
                className="min-h-[40px] rounded-xl border border-[var(--rm-border)] px-3.5 text-xs font-semibold text-[var(--rm-ink)] cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={!billStayId || busyId === billModalOrder.id}
                onClick={() => void handleBillToFolio(billModalOrder, billStayId)}
                className="min-h-[40px] rounded-xl bg-[#1D2623] dark:bg-[#2E8A73] px-4 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
              >
                Imputer au folio
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
