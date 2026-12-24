import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Ban,
  CheckCircle2,
  CreditCard,
  Download,
  FileText,
  LogIn,
  LogOut,
  Mail,
  Moon,
  PenLine,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  isSafeSignatureDataUrl,
  SignatureViewerModal,
} from '../../components/SignaturePad';
import {
  downloadPoliceRegisterCsv,
  HotelInvoiceModal,
  HotelNightAuditModal,
  HotelStayMessagesModal,
} from './HotelStaysTools';
import { RestaurantLayout } from '../RestaurantLayout';
import { useAuth } from '../../app/providers/AuthProvider';
import { useToast } from '../../components/Toast';
import { apiFetch } from '../../services/api';
import { formatFcfa } from '../../utils/format';
import {
  computeHotelNights,
  HOTEL_BOARD_PLAN_LABELS,
  HOTEL_FOLIO_CATEGORY_LABELS,
  HOTEL_ID_TYPE_LABELS,
  HOTEL_PAYMENT_METHOD_LABELS,
  HOTEL_STAY_STATUS_LABELS,
  type HotelBoardPlan,
  type HotelFolioCategory,
  type HotelFolioItem,
  type HotelIdType,
  type HotelPaymentMethod,
  type HotelRoom,
  type HotelStay,
  type HotelStayStatus,
} from '../../shared/hotel';
import {
  addDaysIsoDate,
  formatShortDateFr,
  STAY_STATUS_BADGE,
  todayIsoDate,
} from './hotelUi';

export function HotelStaysPage() {
  const { can } = useAuth();
  const { notify } = useToast();
  const canWrite = can('hotel:write');
  const [searchParams, setSearchParams] = useSearchParams();

  const initialStatus = (searchParams.get('status') as HotelStayStatus | null) || 'ALL';
  const [statusFilter, setStatusFilter] = useState<'ALL' | HotelStayStatus>(
    initialStatus || 'ALL',
  );
  const [search, setSearch] = useState('');
  const [stays, setStays] = useState<HotelStay[]>([]);
  const [rooms, setRooms] = useState<HotelRoom[]>([]);
  const [loading, setLoading] = useState(true);

  // Create stay modal
  const [createOpen, setCreateOpen] = useState(false);
  const [availableRooms, setAvailableRooms] = useState<HotelRoom[]>([]);
  const [checkingAvail, setCheckingAvail] = useState(false);
  const [stayForm, setStayForm] = useState({
    roomId: '',
    guestName: '',
    guestPhone: '',
    guestEmail: '',
    guestIdType: 'CNI' as HotelIdType,
    guestIdNumber: '',
    adults: 1,
    children: 0,
    checkInDate: todayIsoDate(),
    checkOutDate: addDaysIsoDate(todayIsoDate(), 1),
    nightlyRateXof: 0,
    source: 'DIRECT',
    boardPlan: 'RO' as HotelBoardPlan,
    notes: '',
    checkInNow: false,
    depositAmountXof: 0,
    depositMethod: 'CASH' as HotelPaymentMethod,
  });
  const [invoiceStayId, setInvoiceStayId] = useState<string | null>(null);
  const [nightAuditOpen, setNightAuditOpen] = useState(false);
  const [messageStay, setMessageStay] = useState<HotelStay | null>(null);
  const [viewingSignatureItem, setViewingSignatureItem] = useState<HotelFolioItem | null>(null);

  // Folio / detail modal
  const [selectedStay, setSelectedStay] = useState<HotelStay | null>(null);
  const [folioForm, setFolioForm] = useState({
    category: 'LAUNDRY' as HotelFolioCategory,
    description: '',
    quantity: 1,
    unitPriceXof: 5000,
  });
  const [restoOrderForm, setRestoOrderForm] = useState({
    category: 'ROOM_SERVICE' as 'ROOM_SERVICE' | 'BREAKFAST' | 'MINIBAR' | 'OTHER',
    description: '',
    quantity: 1,
    unitPriceXof: 5000,
    notes: '',
  });
  const [paymentForm, setPaymentForm] = useState({
    amountXof: 0,
    method: 'WAVE' as HotelPaymentMethod,
    reference: '',
    notes: '',
  });
  const [allowPendingBalance, setAllowPendingBalance] = useState(false);
  const [busy, setBusy] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const qs = new URLSearchParams();
      if (statusFilter !== 'ALL') qs.set('status', statusFilter);
      if (search.trim()) qs.set('search', search.trim());
      const [staysRes, roomsRes] = await Promise.all([
        apiFetch<{ stays: HotelStay[] }>(
          `/api/restaurant/hotel/stays${qs.toString() ? `?${qs.toString()}` : ''}`,
        ),
        apiFetch<{ rooms: HotelRoom[] }>('/api/restaurant/hotel/rooms'),
      ]);
      setStays(staysRes.stays);
      setRooms(roomsRes.rooms.filter((r) => r.active));
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur de chargement.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify, statusFilter, search]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openStayDetail = useCallback(
    async (stayId: string) => {
      try {
        const res = await apiFetch<{ stay: HotelStay }>(
          `/api/restaurant/hotel/stays/${stayId}`,
        );
        setSelectedStay(res.stay);
        setPaymentForm((prev) => ({ ...prev, amountXof: res.stay.balanceDueXof || 0 }));
        setAllowPendingBalance(false);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Impossible d’ouvrir le folio.', 'error');
      }
    },
    [notify],
  );

  // Check URL query params (?new=1, ?roomId=..., ?stayId=...)
  useEffect(() => {
    const stayIdParam = searchParams.get('stayId');
    const newParam = searchParams.get('new');
    const roomIdParam = searchParams.get('roomId');
    if (stayIdParam) {
      void openStayDetail(stayIdParam);
      const next = new URLSearchParams(searchParams);
      next.delete('stayId');
      setSearchParams(next, { replace: true });
    } else if (newParam === '1' && canWrite) {
      const targetRoom = roomIdParam ? rooms.find((r) => r.id === roomIdParam) : undefined;
      setStayForm((prev) => ({
        ...prev,
        roomId: roomIdParam || prev.roomId,
        nightlyRateXof: targetRoom?.baseRateXof ?? prev.nightlyRateXof,
      }));
      setCreateOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('new');
      next.delete('roomId');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams, openStayDetail, canWrite, rooms]);

  // Availability check inside creation modal
  useEffect(() => {
    if (!createOpen) return;
    if (!stayForm.checkInDate || !stayForm.checkOutDate) return;
    if (stayForm.checkOutDate <= stayForm.checkInDate) {
      setAvailableRooms([]);
      return;
    }
    let cancelled = false;
    setCheckingAvail(true);
    apiFetch<{ rooms: HotelRoom[] }>(
      `/api/restaurant/hotel/availability?checkIn=${encodeURIComponent(stayForm.checkInDate)}&checkOut=${encodeURIComponent(stayForm.checkOutDate)}`,
    )
      .then((res) => {
        if (cancelled) return;
        setAvailableRooms(res.rooms);
        if (res.rooms.length > 0 && !res.rooms.some((r) => r.id === stayForm.roomId)) {
          setStayForm((prev) => ({
            ...prev,
            roomId: res.rooms[0].id,
            nightlyRateXof: res.rooms[0].baseRateXof || 0,
          }));
        }
      })
      .catch(() => {
        if (!cancelled) setAvailableRooms([]);
      })
      .finally(() => {
        if (!cancelled) setCheckingAvail(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [createOpen, stayForm.checkInDate, stayForm.checkOutDate]);

  const previewNights = useMemo(
    () => computeHotelNights(stayForm.checkInDate, stayForm.checkOutDate),
    [stayForm.checkInDate, stayForm.checkOutDate],
  );
  const previewTotal = previewNights * Number(stayForm.nightlyRateXof || 0);

  const handleCreateStay = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setBusy(true);
      const res = await apiFetch<{ stay: HotelStay }>('/api/restaurant/hotel/stays', {
        method: 'POST',
        body: JSON.stringify({
          ...stayForm,
          adults: Number(stayForm.adults),
          children: Number(stayForm.children),
          nightlyRateXof: Number(stayForm.nightlyRateXof),
          depositAmountXof: Number(stayForm.depositAmountXof || 0),
        }),
      });
      notify(
        stayForm.checkInNow
          ? 'Séjour enregistré et check-in effectué.'
          : 'Réservation créée avec succès.',
        'success',
      );
      setCreateOpen(false);
      setStayForm((prev) => ({
        ...prev,
        guestName: '',
        guestPhone: '',
        guestEmail: '',
        guestIdNumber: '',
        notes: '',
        depositAmountXof: 0,
        checkInNow: false,
      }));
      await loadData();
      setSelectedStay(res.stay);
      setPaymentForm((prev) => ({ ...prev, amountXof: res.stay.balanceDueXof }));
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Création impossible.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleStayAction = async (
    stayId: string,
    action: 'check-in' | 'cancel' | 'no-show',
  ) => {
    try {
      setBusy(true);
      const res = await apiFetch<{ stay: HotelStay }>(
        `/api/restaurant/hotel/stays/${stayId}/${action}`,
        { method: 'POST' },
      );
      notify(
        action === 'check-in'
          ? 'Check-in validé.'
          : action === 'cancel'
            ? 'Réservation annulée.'
            : 'Séjour marqué en no-show.',
        'success',
      );
      setSelectedStay(res.stay);
      await loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Action impossible.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAddFolio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStay) return;
    try {
      setBusy(true);
      const res = await apiFetch<{ stay: HotelStay }>(
        `/api/restaurant/hotel/stays/${selectedStay.id}/folio-items`,
        {
          method: 'POST',
          body: JSON.stringify({
            category: folioForm.category,
            description: folioForm.description,
            quantity: Number(folioForm.quantity),
            unitPriceXof: Number(folioForm.unitPriceXof),
          }),
        },
      );
      setSelectedStay(res.stay);
      setFolioForm({ ...folioForm, description: '', quantity: 1 });
      setPaymentForm((prev) => ({ ...prev, amountXof: res.stay.balanceDueXof }));
      notify('Prestation ajoutée au folio.', 'success');
      await loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Ajout impossible.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSendRestaurantOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStay) return;
    try {
      setBusy(true);
      const res = await apiFetch<{ stay: HotelStay; orderNumber: string }>(
        `/api/restaurant/hotel/stays/${selectedStay.id}/restaurant-order`,
        {
          method: 'POST',
          body: JSON.stringify({
            category: restoOrderForm.category,
            description: restoOrderForm.description,
            quantity: Number(restoOrderForm.quantity),
            unitPriceXof: Number(restoOrderForm.unitPriceXof),
            notes: restoOrderForm.notes,
          }),
        },
      );
      setSelectedStay(res.stay);
      setRestoOrderForm({ ...restoOrderForm, description: '', quantity: 1, notes: '' });
      setPaymentForm((prev) => ({ ...prev, amountXof: res.stay.balanceDueXof }));
      notify(
        `Commande ${res.orderNumber} transmise au restaurant (Ch. ${selectedStay.roomNumber || '?'}) et ajoutée au folio.`,
        'success',
      );
      await loadData();
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Impossible de transmettre la commande au restaurant.',
        'error',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteFolio = async (itemId: string) => {
    if (!selectedStay) return;
    try {
      setBusy(true);
      const res = await apiFetch<{ stay: HotelStay }>(
        `/api/restaurant/hotel/stays/${selectedStay.id}/folio-items/${itemId}`,
        { method: 'DELETE' },
      );
      setSelectedStay(res.stay);
      setPaymentForm((prev) => ({ ...prev, amountXof: res.stay.balanceDueXof }));
      notify('Ligne retirée du folio.', 'success');
      await loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Suppression impossible.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAddPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStay) return;
    try {
      setBusy(true);
      const res = await apiFetch<{ stay: HotelStay }>(
        `/api/restaurant/hotel/stays/${selectedStay.id}/payments`,
        {
          method: 'POST',
          body: JSON.stringify({
            ...paymentForm,
            amountXof: Number(paymentForm.amountXof),
          }),
        },
      );
      setSelectedStay(res.stay);
      setPaymentForm({
        ...paymentForm,
        amountXof: res.stay.balanceDueXof,
        reference: '',
        notes: '',
      });
      notify('Encaissement enregistré.', 'success');
      await loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Paiement refusé.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckOut = async () => {
    if (!selectedStay) return;
    try {
      setBusy(true);
      const res = await apiFetch<{ stay: HotelStay }>(
        `/api/restaurant/hotel/stays/${selectedStay.id}/check-out`,
        {
          method: 'POST',
          body: JSON.stringify({
            paymentAmountXof: 0,
            allowPendingBalance,
          }),
        },
      );
      setSelectedStay(res.stay);
      notify('Check-out effectué : chambre passée en « À nettoyer ».', 'success');
      await loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Check-out impossible.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <RestaurantLayout
      title="Hôtel — Réservations & Séjours"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-0.5 rounded-lg border border-[var(--rm-border)] bg-[var(--rm-canvas)] no-print">
            <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-[var(--rm-surface)] text-[var(--rm-accent)] shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
              Séjours
            </span>
            <Link
              to="/app/hotel/calendar"
              className="px-2.5 py-1 rounded-md text-xs font-medium text-[var(--rm-ink-muted)] hover:text-[var(--rm-ink)] transition-colors"
            >
              Planning
            </Link>
          </div>
          <button
            type="button"
            onClick={() =>
              void downloadPoliceRegisterCsv().catch((err) =>
                notify(err instanceof Error ? err.message : 'Export impossible.', 'error'),
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface)] px-3 py-2 text-xs font-semibold text-[var(--rm-ink)] hover:bg-[var(--rm-surface-soft)] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Registre police</span>
          </button>
          {can('hotel:manage') && (
            <button
              type="button"
              onClick={() => setNightAuditOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface)] px-3 py-2 text-xs font-semibold text-[var(--rm-ink)] hover:bg-[var(--rm-surface-soft)] cursor-pointer"
            >
              <Moon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Clôture nuit</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface)] px-3 py-2 text-xs font-semibold text-[var(--rm-ink)] hover:bg-[var(--rm-surface-soft)] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualiser</span>
          </button>
          {canWrite && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1F6F5C] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#185849] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nouvelle réservation</span>
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-4">
        {/* Filtres & recherche */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(['ALL', 'RESERVED', 'CHECKED_IN', 'CHECKED_OUT', 'CANCELLED', 'NO_SHOW'] as const).map(
              (st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                    statusFilter === st
                      ? 'bg-[#1D2623] text-white border-[#1D2623] dark:bg-[#1F6F5C] dark:border-[#3BA38A]'
                      : 'bg-[var(--rm-surface)] text-[var(--rm-ink)] border-[var(--rm-border)] hover:bg-[var(--rm-surface-soft)]'
                  }`}
                >
                  {st === 'ALL' ? 'Tous' : HOTEL_STAY_STATUS_LABELS[st]}
                </button>
              ),
            )}
          </div>
          <div className="relative w-full md:w-72">
            <Search className="w-3.5 h-3.5 text-[var(--rm-ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Client, réf., tél. ou chambre…"
              className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface)] pl-9 pr-3 py-2 text-xs text-[var(--rm-ink)] outline-none focus:border-[#2E8A73]"
            />
          </div>
        </div>

        {/* Table des séjours */}
        <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--rm-surface-soft)] text-[var(--rm-ink-muted)] border-b border-[var(--rm-border)]">
                <tr>
                  <th className="px-4 py-3 font-bold">Référence</th>
                  <th className="px-4 py-3 font-bold">Client</th>
                  <th className="px-4 py-3 font-bold">Chambre</th>
                  <th className="px-4 py-3 font-bold">Dates</th>
                  <th className="px-4 py-3 font-bold">Statut</th>
                  <th className="px-4 py-3 font-bold text-right">Total</th>
                  <th className="px-4 py-3 font-bold text-right">Solde dû</th>
                  <th className="px-4 py-3 font-bold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--rm-border)]">
                {stays.length > 0 ? (
                  stays.map((stay) => (
                    <tr key={stay.id} className="hover:bg-[var(--rm-surface-soft)]/50">
                      <td className="px-4 py-3 font-mono font-bold text-[var(--rm-ink)]">
                        {stay.reference}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-bold text-[var(--rm-ink)]">{stay.guestName}</p>
                        <p className="text-[11px] text-[var(--rm-ink-muted)]">
                          {stay.guestPhone || stay.guestEmail || '—'}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-extrabold text-[var(--rm-ink)]">
                          Ch. {stay.roomNumber}
                        </span>
                        <p className="text-[11px] text-[var(--rm-ink-muted)]">
                          {stay.roomTypeName}
                        </p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-[var(--rm-ink)]">
                        {formatShortDateFr(stay.checkInDate)} →{' '}
                        {formatShortDateFr(stay.checkOutDate)}
                        <p className="text-[11px] text-[var(--rm-ink-muted)]">
                          {stay.nightsCount} nuit{stay.nightsCount > 1 ? 's' : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-bold ${STAY_STATUS_BADGE[stay.status]}`}
                        >
                          {HOTEL_STAY_STATUS_LABELS[stay.status]}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-[var(--rm-ink)]">
                        {formatFcfa(stay.totalChargesXof)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span
                          className={`font-extrabold ${
                            stay.balanceDueXof > 0
                              ? 'text-[#1F6F5C] dark:text-[#56C0A6]'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {formatFcfa(stay.balanceDueXof)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => void openStayDetail(stay.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#2E8A73] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#23725E] cursor-pointer"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          <span>Gérer folio</span>
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-10 text-center text-[var(--rm-ink-muted)]"
                    >
                      Aucun séjour trouvé pour ces critères.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Modal Création Réservation / Walk-in */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] shadow-2xl my-8">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--rm-border)]">
              <h3 className="text-sm font-extrabold text-[var(--rm-ink)]">
                Nouvelle réservation / Check-in direct
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1 text-[var(--rm-ink-muted)] hover:text-[var(--rm-ink)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateStay} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[var(--rm-ink)] mb-1">
                    Date d’arrivée
                  </label>
                  <input
                    required
                    type="date"
                    value={stayForm.checkInDate}
                    onChange={(e) =>
                      setStayForm({ ...stayForm, checkInDate: e.target.value })
                    }
                    className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2 text-[var(--rm-ink)]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[var(--rm-ink)] mb-1">
                    Date de départ
                  </label>
                  <input
                    required
                    type="date"
                    value={stayForm.checkOutDate}
                    onChange={(e) =>
                      setStayForm({ ...stayForm, checkOutDate: e.target.value })
                    }
                    className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2 text-[var(--rm-ink)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[var(--rm-ink)] mb-1">
                    Chambre disponible{' '}
                    {checkingAvail && (
                      <span className="text-[var(--rm-ink-muted)]">(vérification…)</span>
                    )}
                  </label>
                  <select
                    required
                    value={stayForm.roomId}
                    onChange={(e) => {
                      const chosen = availableRooms.find((r) => r.id === e.target.value);
                      setStayForm({
                        ...stayForm,
                        roomId: e.target.value,
                        nightlyRateXof: chosen?.baseRateXof ?? stayForm.nightlyRateXof,
                      });
                    }}
                    className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2 text-[var(--rm-ink)]"
                  >
                    {availableRooms.length === 0 ? (
                      <option value="">Aucune chambre libre sur ces dates</option>
                    ) : (
                      availableRooms.map((r) => (
                        <option key={r.id} value={r.id}>
                          Ch. {r.number} — {r.roomTypeName} ({formatFcfa(r.baseRateXof || 0)})
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[var(--rm-ink)] mb-1">
                    Tarif par nuit (FCFA)
                  </label>
                  <input
                    required
                    min={0}
                    type="number"
                    value={stayForm.nightlyRateXof}
                    onChange={(e) =>
                      setStayForm({
                        ...stayForm,
                        nightlyRateXof: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2 text-[var(--rm-ink)]"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-500/30 px-4 py-2.5 flex items-center justify-between">
                <span className="font-semibold text-teal-900 dark:text-teal-200">
                  Estimation hébergement ({previewNights} nuit
                  {previewNights > 1 ? 's' : ''})
                </span>
                <span className="text-sm font-extrabold text-teal-900 dark:text-teal-200">
                  {formatFcfa(previewTotal)}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[var(--rm-ink)] mb-1">
                    Nom complet du client
                  </label>
                  <input
                    required
                    type="text"
                    value={stayForm.guestName}
                    onChange={(e) =>
                      setStayForm({ ...stayForm, guestName: e.target.value })
                    }
                    className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2 text-[var(--rm-ink)]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[var(--rm-ink)] mb-1">
                    Téléphone
                  </label>
                  <input
                    type="text"
                    value={stayForm.guestPhone}
                    onChange={(e) =>
                      setStayForm({ ...stayForm, guestPhone: e.target.value })
                    }
                    placeholder="+225 07 00 00 00 00"
                    className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2 text-[var(--rm-ink)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-[var(--rm-ink)] mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    value={stayForm.guestEmail}
                    onChange={(e) =>
                      setStayForm({ ...stayForm, guestEmail: e.target.value })
                    }
                    className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2 text-[var(--rm-ink)]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[var(--rm-ink)] mb-1">
                    Pièce d’identité
                  </label>
                  <select
                    value={stayForm.guestIdType}
                    onChange={(e) =>
                      setStayForm({
                        ...stayForm,
                        guestIdType: e.target.value as HotelIdType,
                      })
                    }
                    className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2 text-[var(--rm-ink)]"
                  >
                    {(Object.keys(HOTEL_ID_TYPE_LABELS) as HotelIdType[]).map((k) => (
                      <option key={k} value={k}>
                        {HOTEL_ID_TYPE_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[var(--rm-ink)] mb-1">
                    Numéro de pièce
                  </label>
                  <input
                    type="text"
                    value={stayForm.guestIdNumber}
                    onChange={(e) =>
                      setStayForm({ ...stayForm, guestIdNumber: e.target.value })
                    }
                    className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2 text-[var(--rm-ink)]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[var(--rm-ink)] mb-1">
                  Formule / Pension
                </label>
                <select
                  value={stayForm.boardPlan}
                  onChange={(e) =>
                    setStayForm({ ...stayForm, boardPlan: e.target.value as HotelBoardPlan })
                  }
                  className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2 text-[var(--rm-ink)]"
                >
                  {Object.entries(HOTEL_BOARD_PLAN_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-semibold text-[var(--rm-ink)] mb-1">
                    Adultes
                  </label>
                  <input
                    min={1}
                    max={20}
                    type="number"
                    value={stayForm.adults}
                    onChange={(e) =>
                      setStayForm({ ...stayForm, adults: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2 text-[var(--rm-ink)]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[var(--rm-ink)] mb-1">
                    Enfants
                  </label>
                  <input
                    min={0}
                    max={20}
                    type="number"
                    value={stayForm.children}
                    onChange={(e) =>
                      setStayForm({ ...stayForm, children: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2 text-[var(--rm-ink)]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[var(--rm-ink)] mb-1">
                    Acompte (FCFA)
                  </label>
                  <input
                    min={0}
                    type="number"
                    value={stayForm.depositAmountXof}
                    onChange={(e) =>
                      setStayForm({
                        ...stayForm,
                        depositAmountXof: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2 text-[var(--rm-ink)]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[var(--rm-ink)] mb-1">
                    Mode acompte
                  </label>
                  <select
                    value={stayForm.depositMethod}
                    onChange={(e) =>
                      setStayForm({
                        ...stayForm,
                        depositMethod: e.target.value as HotelPaymentMethod,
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

              <div>
                <label className="block font-semibold text-[var(--rm-ink)] mb-1">
                  Notes
                </label>
                <input
                  type="text"
                  value={stayForm.notes}
                  onChange={(e) => setStayForm({ ...stayForm, notes: e.target.value })}
                  placeholder="Demandes particulières, heure d’arrivée…"
                  className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2 text-[var(--rm-ink)]"
                />
              </div>

              <label className="inline-flex items-center gap-2 font-bold text-[var(--rm-ink)]">
                <input
                  type="checkbox"
                  checked={stayForm.checkInNow}
                  onChange={(e) =>
                    setStayForm({ ...stayForm, checkInNow: e.target.checked })
                  }
                />
                <span>Effectuer le check-in immédiatement (chambre → Occupée)</span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-xl border border-[var(--rm-border)] px-4 py-2 font-semibold text-[var(--rm-ink)] cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={busy || availableRooms.length === 0}
                  className="rounded-xl bg-[#1F6F5C] px-5 py-2 font-bold text-white hover:bg-[#185849] disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'Enregistrement…' : 'Créer le séjour'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Détail Séjour / Folio / Paiements / Check-out */}
      {selectedStay && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <div className="w-full max-w-3xl rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] shadow-2xl my-6">
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-[var(--rm-border)]">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-extrabold text-[var(--rm-ink)]">
                    Folio {selectedStay.reference}
                  </h3>
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${STAY_STATUS_BADGE[selectedStay.status]}`}
                  >
                    {HOTEL_STAY_STATUS_LABELS[selectedStay.status]}
                  </span>
                </div>
                <p className="text-xs text-[var(--rm-ink-muted)] mt-0.5">
                  {selectedStay.guestName} · Ch. {selectedStay.roomNumber} ({selectedStay.roomTypeName}) · {formatShortDateFr(selectedStay.checkInDate)} → {formatShortDateFr(selectedStay.checkOutDate)}
                </p>
              </div>
              <div className="flex items-center gap-2 no-print">
                <button
                  type="button"
                  onClick={() => setMessageStay(selectedStay)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--rm-border)] px-2.5 py-1.5 text-xs font-semibold text-[var(--rm-ink)] hover:bg-[var(--rm-surface-soft)] cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Message</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInvoiceStayId(selectedStay.id)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#2E8A73] px-2.5 py-1.5 text-xs font-bold text-white hover:bg-[#23725E] cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Facture PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--rm-border)] px-2.5 py-1.5 text-xs font-semibold text-[var(--rm-ink)] hover:bg-[var(--rm-surface-soft)] cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimer</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedStay(null)}
                  className="p-1 text-[var(--rm-ink-muted)] hover:text-[var(--rm-ink)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-5 space-y-5 text-xs max-h-[80vh] overflow-y-auto">
              {/* Synthèse financière */}
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] p-3">
                  <p className="text-[11px] font-semibold text-[var(--rm-ink-muted)]">
                    Total facturé
                  </p>
                  <p className="mt-1 text-base font-extrabold text-[var(--rm-ink)]">
                    {formatFcfa(selectedStay.totalChargesXof)}
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] p-3">
                  <p className="text-[11px] font-semibold text-[var(--rm-ink-muted)]">
                    Total encaissé
                  </p>
                  <p className="mt-1 text-base font-extrabold text-emerald-600 dark:text-emerald-400">
                    {formatFcfa(selectedStay.totalPaidXof)}
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] p-3">
                  <p className="text-[11px] font-semibold text-[var(--rm-ink-muted)]">
                    Reste dû
                  </p>
                  <p
                    className={`mt-1 text-base font-extrabold ${
                      selectedStay.balanceDueXof > 0
                        ? 'text-[#1F6F5C] dark:text-[#56C0A6]'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {formatFcfa(selectedStay.balanceDueXof)}
                  </p>
                </div>
              </div>

              {/* Actions rapides cycle de vie */}
              {canWrite && (selectedStay.status === 'RESERVED' || selectedStay.status === 'CHECKED_IN') && (
                <div className="flex flex-wrap items-center gap-2 no-print">
                  {selectedStay.status === 'RESERVED' && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleStayAction(selectedStay.id, 'check-in')}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#2E8A73] px-4 py-2 font-bold text-white hover:bg-[#23725E] disabled:opacity-50 cursor-pointer"
                      >
                        <LogIn className="w-3.5 h-3.5" />
                        <span>Effectuer le Check-in</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleStayAction(selectedStay.id, 'no-show')}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 font-bold text-amber-800 dark:text-amber-300 cursor-pointer"
                      >
                        <span>No-show</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleStayAction(selectedStay.id, 'cancel')}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 font-bold text-rose-700 dark:text-rose-300 cursor-pointer"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>Annuler</span>
                      </button>
                    </>
                  )}
                  {selectedStay.status === 'CHECKED_IN' && (
                    <div className="flex flex-wrap items-center gap-3 w-full rounded-xl border border-[var(--rm-accent-border)] bg-[var(--rm-accent-soft)] p-3">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleCheckOut()}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#1F6F5C] px-4 py-2 font-bold text-white hover:bg-[#185849] disabled:opacity-50 cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Clôturer le séjour (Check-out)</span>
                      </button>
                      {selectedStay.balanceDueXof > 0 && (
                        <label className="inline-flex items-center gap-2 font-semibold text-[var(--rm-ink)]">
                          <input
                            type="checkbox"
                            checked={allowPendingBalance}
                            onChange={(e) => setAllowPendingBalance(e.target.checked)}
                          />
                          <span>Autoriser le départ avec solde en attente</span>
                        </label>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Prestations du folio */}
              <div className="space-y-2.5">
                <h4 className="font-extrabold text-[var(--rm-ink)]">
                  Détail des prestations & consommations
                </h4>
                <div className="rounded-xl border border-[var(--rm-border)] overflow-hidden">
                  <table className="w-full text-left">
                    <thead className="bg-[var(--rm-surface-soft)] text-[var(--rm-ink-muted)] border-b border-[var(--rm-border)]">
                      <tr>
                        <th className="px-3 py-2 font-bold">Catégorie</th>
                        <th className="px-3 py-2 font-bold">Description</th>
                        <th className="px-3 py-2 font-bold text-right">Qté</th>
                        <th className="px-3 py-2 font-bold text-right">PU</th>
                        <th className="px-3 py-2 font-bold text-right">Total</th>
                        {canWrite && selectedStay.status !== 'CHECKED_OUT' && (
                          <th className="px-3 py-2 w-10 no-print" />
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--rm-border)]">
                      {(selectedStay.folioItems || []).map((item) => (
                        <tr key={item.id}>
                          <td className="px-3 py-2 font-semibold text-[var(--rm-ink-muted)]">
                            {HOTEL_FOLIO_CATEGORY_LABELS[item.category]}
                          </td>
                          <td className="px-3 py-2 text-[var(--rm-ink)]">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span>{item.description}</span>
                              {isSafeSignatureDataUrl(item.signatureDataUrl) && (
                                <button
                                  type="button"
                                  onClick={() => setViewingSignatureItem(item)}
                                  className="inline-flex items-center gap-1 rounded bg-[#2E8A73]/12 px-1.5 py-0.5 text-[10px] font-bold text-[#1B5B4B] dark:text-[#5EEAD4] hover:bg-[#2E8A73]/20 cursor-pointer no-print"
                                >
                                  <PenLine className="w-2.5 h-2.5" />
                                  <span>Signé</span>
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2 text-right">{item.quantity}</td>
                          <td className="px-3 py-2 text-right">{formatFcfa(item.unitPriceXof)}</td>
                          <td className="px-3 py-2 text-right font-bold text-[var(--rm-ink)]">
                            {formatFcfa(item.totalXof)}
                          </td>
                          {canWrite && selectedStay.status !== 'CHECKED_OUT' && (
                            <td className="px-3 py-2 text-right no-print">
                              {item.category !== 'ROOM_NIGHT' && (
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteFolio(item.id)}
                                  className="text-rose-500 hover:text-rose-700 cursor-pointer"
                                  aria-label="Supprimer la ligne"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {canWrite &&
                  (selectedStay.status === 'RESERVED' ||
                    selectedStay.status === 'CHECKED_IN') && (
                    <form
                      onSubmit={handleAddFolio}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1 no-print"
                    >
                      <select
                        value={folioForm.category}
                        onChange={(e) =>
                          setFolioForm({
                            ...folioForm,
                            category: e.target.value as HotelFolioCategory,
                          })
                        }
                        className="sm:col-span-3 rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-2.5 py-2 text-[var(--rm-ink)]"
                      >
                        {(
                          [
                            'ROOM_SERVICE',
                            'BREAKFAST',
                            'MINIBAR',
                            'LAUNDRY',
                            'PARKING',
                            'OTHER',
                          ] as HotelFolioCategory[]
                        ).map((cat) => (
                          <option key={cat} value={cat}>
                            {HOTEL_FOLIO_CATEGORY_LABELS[cat]}
                          </option>
                        ))}
                      </select>
                      <input
                        required
                        type="text"
                        placeholder="Ex. Dîner room service"
                        value={folioForm.description}
                        onChange={(e) =>
                          setFolioForm({ ...folioForm, description: e.target.value })
                        }
                        className="sm:col-span-4 rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-2.5 py-2 text-[var(--rm-ink)]"
                      />
                      <input
                        min={1}
                        type="number"
                        value={folioForm.quantity}
                        onChange={(e) =>
                          setFolioForm({
                            ...folioForm,
                            quantity: Number(e.target.value),
                          })
                        }
                        className="sm:col-span-1 rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-2 py-2 text-[var(--rm-ink)]"
                      />
                      <input
                        min={0}
                        type="number"
                        value={folioForm.unitPriceXof}
                        onChange={(e) =>
                          setFolioForm({
                            ...folioForm,
                            unitPriceXof: Number(e.target.value),
                          })
                        }
                        className="sm:col-span-2 rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-2.5 py-2 text-[var(--rm-ink)]"
                      />
                      <button
                        type="submit"
                        disabled={busy}
                        className="sm:col-span-2 rounded-xl bg-[#1D2623] dark:bg-[#1F6F5C] px-3 py-2 font-bold text-white cursor-pointer"
                      >
                        + Extra
                      </button>
                    </form>
                  )}

                {canWrite &&
                  (selectedStay.status === 'RESERVED' ||
                    selectedStay.status === 'CHECKED_IN') && (
                    <form
                      onSubmit={handleSendRestaurantOrder}
                      className="rounded-xl border border-[var(--rm-accent-border)] bg-[var(--rm-accent-soft)] p-3 space-y-2 no-print"
                    >
                      <div className="text-[11px] font-extrabold text-orange-700 dark:text-orange-400">
                        Commander au restaurant (Chambre {selectedStay.roomNumber || '?'}) — Enregistrement restaurant + facture globale
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <select
                          value={restoOrderForm.category}
                          onChange={(e) =>
                            setRestoOrderForm({
                              ...restoOrderForm,
                              category: e.target.value as 'ROOM_SERVICE' | 'BREAKFAST' | 'MINIBAR' | 'OTHER',
                            })
                          }
                          className="sm:col-span-3 rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface)] px-2.5 py-2 text-[var(--rm-ink)]"
                        >
                          <option value="ROOM_SERVICE">Room Service</option>
                          <option value="BREAKFAST">Petit-déjeuner</option>
                          <option value="MINIBAR">Minibar</option>
                          <option value="OTHER">Autre resto</option>
                        </select>
                        <input
                          required
                          type="text"
                          placeholder="Plat / Boisson commandé"
                          value={restoOrderForm.description}
                          onChange={(e) =>
                            setRestoOrderForm({ ...restoOrderForm, description: e.target.value })
                          }
                          className="sm:col-span-4 rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface)] px-2.5 py-2 text-[var(--rm-ink)]"
                        />
                        <input
                          min={1}
                          type="number"
                          value={restoOrderForm.quantity}
                          onChange={(e) =>
                            setRestoOrderForm({
                              ...restoOrderForm,
                              quantity: Number(e.target.value),
                            })
                          }
                          className="sm:col-span-1 rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface)] px-2 py-2 text-[var(--rm-ink)]"
                        />
                        <input
                          min={1}
                          type="number"
                          value={restoOrderForm.unitPriceXof}
                          onChange={(e) =>
                            setRestoOrderForm({
                              ...restoOrderForm,
                              unitPriceXof: Number(e.target.value),
                            })
                          }
                          className="sm:col-span-2 rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface)] px-2.5 py-2 text-[var(--rm-ink)]"
                        />
                        <button
                          type="submit"
                          disabled={busy}
                          className="sm:col-span-2 rounded-xl bg-[#1F6F5C] px-3 py-2 font-bold text-white cursor-pointer"
                        >
                          Envoyer
                        </button>
                      </div>
                    </form>
                  )}
              </div>

              {/* Paiements */}
              <div className="space-y-2.5">
                <h4 className="font-extrabold text-[var(--rm-ink)]">
                  Historique des encaissements
                </h4>
                {(selectedStay.payments || []).length > 0 ? (
                  <div className="space-y-1.5">
                    {(selectedStay.payments || []).map((pay) => (
                      <div
                        key={pay.id}
                        className="flex items-center justify-between rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2"
                      >
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                          <span className="font-bold text-[var(--rm-ink)]">
                            {HOTEL_PAYMENT_METHOD_LABELS[pay.method]}
                          </span>
                          {pay.reference && (
                            <span className="font-mono text-[11px] text-[var(--rm-ink-muted)]">
                              ({pay.reference})
                            </span>
                          )}
                        </div>
                        <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                          {formatFcfa(pay.amountXof)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[var(--rm-ink-muted)]">
                    Aucun règlement enregistré pour ce séjour.
                  </p>
                )}

                {canWrite && selectedStay.balanceDueXof > 0 && (
                  <form
                    onSubmit={handleAddPayment}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1 no-print"
                  >
                    <input
                      required
                      min={1}
                      type="number"
                      value={paymentForm.amountXof}
                      onChange={(e) =>
                        setPaymentForm({
                          ...paymentForm,
                          amountXof: Number(e.target.value),
                        })
                      }
                      placeholder="Montant"
                      className="sm:col-span-3 rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-2.5 py-2 text-[var(--rm-ink)]"
                    />
                    <select
                      value={paymentForm.method}
                      onChange={(e) =>
                        setPaymentForm({
                          ...paymentForm,
                          method: e.target.value as HotelPaymentMethod,
                        })
                      }
                      className="sm:col-span-3 rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-2.5 py-2 text-[var(--rm-ink)]"
                    >
                      {(Object.keys(HOTEL_PAYMENT_METHOD_LABELS) as HotelPaymentMethod[]).map(
                        (m) => (
                          <option key={m} value={m}>
                            {HOTEL_PAYMENT_METHOD_LABELS[m]}
                          </option>
                        ),
                      )}
                    </select>
                    <input
                      type="text"
                      placeholder="Réf. paiement"
                      value={paymentForm.reference}
                      onChange={(e) =>
                        setPaymentForm({ ...paymentForm, reference: e.target.value })
                      }
                      className="sm:col-span-3 rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-2.5 py-2 text-[var(--rm-ink)]"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="sm:col-span-3 inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 font-bold text-white hover:bg-emerald-700 cursor-pointer"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>Encaisser</span>
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {invoiceStayId && (
        <HotelInvoiceModal stayId={invoiceStayId} onClose={() => setInvoiceStayId(null)} />
      )}
      {nightAuditOpen && (
        <HotelNightAuditModal
          onClose={() => setNightAuditOpen(false)}
          onRun={() => void loadData()}
        />
      )}
      {messageStay && (
        <HotelStayMessagesModal
          stay={messageStay}
          onClose={() => setMessageStay(null)}
        />
      )}
      <SignatureViewerModal
        open={Boolean(viewingSignatureItem)}
        onClose={() => setViewingSignatureItem(null)}
        title={viewingSignatureItem?.description || ''}
        amountXof={viewingSignatureItem?.totalXof || 0}
        signatureDataUrl={viewingSignatureItem?.signatureDataUrl}
        signedByName={viewingSignatureItem?.signedByName}
        signedAt={viewingSignatureItem?.signedAt}
      />
    </RestaurantLayout>
  );
}
