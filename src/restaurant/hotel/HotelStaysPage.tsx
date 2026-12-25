import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Edit3,
  FileText,
  History,
  Lock,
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
  Users,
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
  type HotelCompany,
  type HotelFolioCategory,
  type HotelFolioItem,
  type HotelIdType,
  type HotelPaymentMethod,
  type HotelPriceQuote,
  type HotelRoom,
  type HotelStay,
  type HotelStayHistoryEntry,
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
  const canManage = can('hotel:manage');
  const [searchParams, setSearchParams] = useSearchParams();

  const initialStatus = (searchParams.get('status') as HotelStayStatus | null) || 'ALL';
  const [statusFilter, setStatusFilter] = useState<'ALL' | HotelStayStatus>(
    initialStatus || 'ALL',
  );
  const [search, setSearch] = useState('');
  const [stays, setStays] = useState<HotelStay[]>([]);
  const [rooms, setRooms] = useState<HotelRoom[]>([]);
  const [companies, setCompanies] = useState<HotelCompany[]>([]);
  const [loading, setLoading] = useState(true);

  // Create stay modal
  const [createOpen, setCreateOpen] = useState(false);
  const [bookingMode, setBookingMode] = useState<'SINGLE' | 'MULTI'>('SINGLE');
  const [selectedRoomIds, setSelectedRoomIds] = useState<string[]>([]);
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [availableRooms, setAvailableRooms] = useState<HotelRoom[]>([]);
  const [checkingAvail, setCheckingAvail] = useState(false);
  const [conflictInfo, setConflictInfo] = useState<{
    conflict: boolean;
    message?: string;
  } | null>(null);
  const [liveQuote, setLiveQuote] = useState<HotelPriceQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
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
    overrideNightlyRateXof: '' as string,
    manualDiscountXof: 0,
    manualDiscountReason: '',
    promoCode: '',
    companyId: '',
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

  // Edit stay, cancel reason & history modals
  const [editStayOpen, setEditStayOpen] = useState(false);
  const [editStayForm, setEditStayForm] = useState({
    roomId: '',
    checkInDate: '',
    checkOutDate: '',
    promoCode: '',
    companyId: '',
    notes: '',
  });
  const [cancelModal, setCancelModal] = useState<{
    action: 'cancel' | 'no-show';
    stayId: string;
    reference: string;
  } | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [historyModal, setHistoryModal] = useState<{
    reference: string;
    entries: HotelStayHistoryEntry[];
  } | null>(null);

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
      const [staysRes, roomsRes, companiesRes] = await Promise.all([
        apiFetch<{ stays: HotelStay[] }>(
          `/api/restaurant/hotel/stays${qs.toString() ? `?${qs.toString()}` : ''}`,
        ),
        apiFetch<{ rooms: HotelRoom[] }>('/api/restaurant/hotel/rooms'),
        apiFetch<{ companies: HotelCompany[] }>('/api/restaurant/hotel/companies').catch(() => ({
          companies: [] as HotelCompany[],
        })),
      ]);
      setStays(staysRes.stays);
      setRooms(roomsRes.rooms.filter((r) => r.active));
      setCompanies((companiesRes.companies || []).filter((c) => c.active));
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
      setIdempotencyKey(`stay_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`);
      setBookingMode('SINGLE');
      setSelectedRoomIds(roomIdParam ? [roomIdParam] : []);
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

  // Real-time conflict check on selected room
  useEffect(() => {
    if (!createOpen || bookingMode !== 'SINGLE' || !stayForm.roomId) {
      setConflictInfo(null);
      return;
    }
    if (!stayForm.checkInDate || !stayForm.checkOutDate || stayForm.checkOutDate <= stayForm.checkInDate) {
      setConflictInfo(null);
      return;
    }
    let cancelled = false;
    apiFetch<{ available: boolean; conflictMessage?: string | null }>(
      `/api/restaurant/hotel/availability/conflict?roomId=${encodeURIComponent(stayForm.roomId)}&checkIn=${encodeURIComponent(stayForm.checkInDate)}&checkOut=${encodeURIComponent(stayForm.checkOutDate)}`,
    )
      .then((res) => {
        if (cancelled) return;
        setConflictInfo({
          conflict: res.available === false,
          message: res.conflictMessage || undefined,
        });
      })
      .catch(() => {
        if (!cancelled) setConflictInfo(null);
      });
    return () => {
      cancelled = true;
    };
  }, [createOpen, bookingMode, stayForm.roomId, stayForm.checkInDate, stayForm.checkOutDate]);

  // Debounced live certified price quote
  useEffect(() => {
    if (!createOpen || !stayForm.checkInDate || !stayForm.checkOutDate || stayForm.checkOutDate <= stayForm.checkInDate) {
      setLiveQuote(null);
      setQuoteError(null);
      return;
    }
    const targetRoomId = bookingMode === 'MULTI' ? selectedRoomIds[0] : stayForm.roomId;
    const roomObj = rooms.find((r) => r.id === targetRoomId) || availableRooms.find((r) => r.id === targetRoomId);
    if (!roomObj?.roomTypeId) {
      setLiveQuote(null);
      return;
    }
    const timer = window.setTimeout(() => {
      const qs = new URLSearchParams({
        roomTypeId: roomObj.roomTypeId,
        checkInDate: stayForm.checkInDate,
        checkOutDate: stayForm.checkOutDate,
      });
      if (stayForm.promoCode.trim()) qs.set('promoCode', stayForm.promoCode.trim());
      if (stayForm.companyId) qs.set('companyId', stayForm.companyId);
      if (canManage && stayForm.overrideNightlyRateXof !== '') {
        qs.set('overrideNightlyRateXof', String(Math.max(0, Math.round(Number(stayForm.overrideNightlyRateXof)))));
      }
      if (canManage && Number(stayForm.manualDiscountXof) > 0) {
        qs.set('manualDiscountXof', String(Math.round(Number(stayForm.manualDiscountXof))));
      }
      setQuoteLoading(true);
      setQuoteError(null);
      apiFetch<{ quote: HotelPriceQuote }>(`/api/restaurant/hotel/price-quote?${qs.toString()}`)
        .then((res) => {
          setLiveQuote(res.quote);
        })
        .catch((err) => {
          setLiveQuote(null);
          setQuoteError(err instanceof Error ? err.message : 'Erreur calcul devis.');
        })
        .finally(() => setQuoteLoading(false));
    }, 260);
    return () => window.clearTimeout(timer);
  }, [
    createOpen,
    bookingMode,
    selectedRoomIds,
    stayForm.roomId,
    stayForm.checkInDate,
    stayForm.checkOutDate,
    stayForm.promoCode,
    stayForm.companyId,
    stayForm.overrideNightlyRateXof,
    stayForm.manualDiscountXof,
    canManage,
    rooms,
    availableRooms,
  ]);

  const previewNights = useMemo(
    () => computeHotelNights(stayForm.checkInDate, stayForm.checkOutDate),
    [stayForm.checkInDate, stayForm.checkOutDate],
  );
  const previewTotal = liveQuote
    ? liveQuote.grandTotalXof ?? liveQuote.totalXof + liveQuote.cityTaxTotalXof
    : previewNights * Number(stayForm.nightlyRateXof || 0);

  const openCreateModal = () => {
    setIdempotencyKey(`stay_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`);
    setBookingMode('SINGLE');
    setSelectedRoomIds([]);
    setConflictInfo(null);
    setLiveQuote(null);
    setQuoteError(null);
    setCreateOpen(true);
  };

  const handleCreateStay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    try {
      setBusy(true);
      const overrideVal =
        canManage && stayForm.overrideNightlyRateXof !== ''
          ? Math.max(0, Math.round(Number(stayForm.overrideNightlyRateXof)))
          : null;
      const manualDiscVal =
        canManage && Number(stayForm.manualDiscountXof) > 0
          ? Math.round(Number(stayForm.manualDiscountXof))
          : 0;

      const commonPayload = {
        guestName: stayForm.guestName,
        guestPhone: stayForm.guestPhone,
        guestEmail: stayForm.guestEmail,
        guestIdType: stayForm.guestIdType,
        guestIdNumber: stayForm.guestIdNumber,
        adults: Number(stayForm.adults),
        children: Number(stayForm.children),
        checkInDate: stayForm.checkInDate,
        checkOutDate: stayForm.checkOutDate,
        overrideNightlyRateXof: overrideVal,
        manualDiscountXof: manualDiscVal,
        manualDiscountReason: stayForm.manualDiscountReason,
        promoCode: stayForm.promoCode.trim(),
        companyId: stayForm.companyId || null,
        source: stayForm.source,
        boardPlan: stayForm.boardPlan,
        notes: stayForm.notes,
        idempotencyKey,
      };

      if (bookingMode === 'MULTI') {
        if (selectedRoomIds.length < 2) {
          notify('Sélectionnez au moins 2 chambres pour une réservation groupe.', 'error');
          return;
        }
        const res = await apiFetch<{ groupReference: string; stays: HotelStay[] }>(
          '/api/restaurant/hotel/stays/multi',
          {
            method: 'POST',
            headers: { 'Idempotency-Key': idempotencyKey },
            body: JSON.stringify({
              ...commonPayload,
              roomIds: selectedRoomIds,
            }),
          },
        );
        notify(
          `Groupe ${res.groupReference} créé (${res.stays.length} chambres réservées).`,
          'success',
        );
        setCreateOpen(false);
        setSelectedRoomIds([]);
        await loadData();
        if (res.stays[0]) {
          setSelectedStay(res.stays[0]);
          setPaymentForm((prev) => ({ ...prev, amountXof: res.stays[0].balanceDueXof }));
        }
      } else {
        const res = await apiFetch<{ stay: HotelStay }>('/api/restaurant/hotel/stays', {
          method: 'POST',
          headers: { 'Idempotency-Key': idempotencyKey },
          body: JSON.stringify({
            ...commonPayload,
            roomId: stayForm.roomId,
            checkInNow: stayForm.checkInNow,
            depositAmountXof: Number(stayForm.depositAmountXof || 0),
            depositMethod: stayForm.depositMethod,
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
          promoCode: '',
          companyId: '',
          overrideNightlyRateXof: '',
          manualDiscountXof: 0,
          manualDiscountReason: '',
          notes: '',
          depositAmountXof: 0,
          checkInNow: false,
        }));
        await loadData();
        setSelectedStay(res.stay);
        setPaymentForm((prev) => ({ ...prev, amountXof: res.stay.balanceDueXof }));
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Création impossible.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleStayAction = async (
    stayId: string,
    action: 'check-in' | 'cancel' | 'no-show',
    reason?: string,
  ) => {
    try {
      setBusy(true);
      const res = await apiFetch<{ stay: HotelStay }>(
        `/api/restaurant/hotel/stays/${stayId}/${action}`,
        {
          method: 'POST',
          body:
            action === 'cancel' || action === 'no-show'
              ? JSON.stringify({ reason: reason || '' })
              : undefined,
        },
      );
      notify(
        action === 'check-in'
          ? 'Check-in validé.'
          : action === 'cancel'
            ? 'Réservation annulée.'
            : 'Séjour marqué en no-show.',
        'success',
      );
      setCancelModal(null);
      setCancelReason('');
      setSelectedStay(res.stay);
      await loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Action impossible.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenEditStay = () => {
    if (!selectedStay) return;
    setEditStayForm({
      roomId: selectedStay.roomId,
      checkInDate: selectedStay.checkInDate,
      checkOutDate: selectedStay.checkOutDate,
      promoCode: selectedStay.promoCode || '',
      companyId: selectedStay.companyId || '',
      notes: selectedStay.notes || '',
    });
    setEditStayOpen(true);
  };

  const handleUpdateStay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStay) return;
    try {
      setBusy(true);
      const res = await apiFetch<{ stay: HotelStay }>(
        `/api/restaurant/hotel/stays/${selectedStay.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            roomId: editStayForm.roomId,
            checkInDate: editStayForm.checkInDate,
            checkOutDate: editStayForm.checkOutDate,
            promoCode: editStayForm.promoCode.trim(),
            companyId: editStayForm.companyId || null,
            notes: editStayForm.notes,
          }),
        },
      );
      setSelectedStay(res.stay);
      setEditStayOpen(false);
      setPaymentForm((prev) => ({ ...prev, amountXof: res.stay.balanceDueXof }));
      notify('Séjour modifié et tarification recalculée.', 'success');
      await loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Modification impossible.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenHistory = async (stay: HotelStay) => {
    try {
      const res = await apiFetch<{ history: HotelStayHistoryEntry[] }>(
        `/api/restaurant/hotel/stays/${stay.id}/history`,
      );
      setHistoryModal({ reference: stay.reference, entries: res.history || [] });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Impossible de charger l’historique.', 'error');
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
              onClick={openCreateModal}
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
              {/* Mode simple / multi-chambres */}
              <div className="inline-flex items-center p-0.5 rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)]">
                <button
                  type="button"
                  onClick={() => setBookingMode('SINGLE')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    bookingMode === 'SINGLE'
                      ? 'bg-[var(--rm-surface)] text-[var(--rm-ink)] shadow-sm'
                      : 'text-[var(--rm-ink-muted)]'
                  }`}
                >
                  Chambre unique
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBookingMode('MULTI');
                    if (selectedRoomIds.length === 0 && stayForm.roomId) {
                      setSelectedRoomIds([stayForm.roomId]);
                    }
                  }}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    bookingMode === 'MULTI'
                      ? 'bg-[var(--rm-surface)] text-[var(--rm-ink)] shadow-sm'
                      : 'text-[var(--rm-ink-muted)]'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Multi-chambres</span>
                </button>
              </div>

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

              {bookingMode === 'SINGLE' ? (
                <div className="space-y-2">
                  <label className="block font-semibold text-[var(--rm-ink)]">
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
                  {conflictInfo?.conflict && (
                    <div className="flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-[11px] font-bold text-rose-700 dark:text-rose-300">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{conflictInfo.message || 'Conflit détecté sur cette chambre.'}</span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label className="block font-semibold text-[var(--rm-ink)]">
                    Sélectionnez les chambres ({selectedRoomIds.length} choisie{selectedRoomIds.length > 1 ? 's' : ''})
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-36 overflow-y-auto rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] p-2">
                    {availableRooms.length === 0 ? (
                      <span className="col-span-full text-[var(--rm-ink-muted)] py-2 text-center">
                        Aucune chambre disponible sur cette période.
                      </span>
                    ) : (
                      availableRooms.map((r) => {
                        const checked = selectedRoomIds.includes(r.id);
                        return (
                          <label
                            key={r.id}
                            className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 cursor-pointer ${
                              checked
                                ? 'border-[#2E8A73] bg-[#2E8A73]/10 font-bold text-[var(--rm-ink)]'
                                : 'border-[var(--rm-border)] bg-[var(--rm-surface)] text-[var(--rm-ink-muted)]'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                setSelectedRoomIds((prev) =>
                                  e.target.checked
                                    ? [...prev, r.id]
                                    : prev.filter((id) => id !== r.id),
                                );
                              }}
                            />
                            <span className="truncate">Ch. {r.number}</span>
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {/* Tarification certifiée, code promo & société */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[var(--rm-ink)] mb-1">
                    Compte société / agence (optionnel)
                  </label>
                  <select
                    value={stayForm.companyId}
                    onChange={(e) => setStayForm({ ...stayForm, companyId: e.target.value })}
                    className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2 text-[var(--rm-ink)]"
                  >
                    <option value="">Tarif individuel standard</option>
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.discountPercent > 0 ? `(-${c.discountPercent}%)` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[var(--rm-ink)] mb-1">
                    Code promo (optionnel)
                  </label>
                  <input
                    type="text"
                    value={stayForm.promoCode}
                    onChange={(e) => setStayForm({ ...stayForm, promoCode: e.target.value.toUpperCase() })}
                    placeholder="EX: BIENVENUE10"
                    className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2 text-[var(--rm-ink)] uppercase"
                  />
                </div>
              </div>

              {canManage ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)]/60 p-3">
                  <div>
                    <label className="block font-semibold text-[var(--rm-ink)] mb-1">
                      Tarif dérogatoire / nuit
                    </label>
                    <input
                      min={0}
                      type="number"
                      placeholder="Automatique"
                      value={stayForm.overrideNightlyRateXof}
                      onChange={(e) =>
                        setStayForm({ ...stayForm, overrideNightlyRateXof: e.target.value })
                      }
                      className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface)] px-3 py-1.5 text-[var(--rm-ink)] tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[var(--rm-ink)] mb-1">
                      Remise manuelle (XOF)
                    </label>
                    <input
                      min={0}
                      type="number"
                      value={stayForm.manualDiscountXof}
                      onChange={(e) =>
                        setStayForm({ ...stayForm, manualDiscountXof: Number(e.target.value) })
                      }
                      className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface)] px-3 py-1.5 text-[var(--rm-ink)] tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[var(--rm-ink)] mb-1">
                      Motif remise
                    </label>
                    <input
                      type="text"
                      placeholder="Ex: geste commercial"
                      value={stayForm.manualDiscountReason}
                      onChange={(e) =>
                        setStayForm({ ...stayForm, manualDiscountReason: e.target.value })
                      }
                      className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface)] px-3 py-1.5 text-[var(--rm-ink)]"
                    />
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2 text-[11px] text-[var(--rm-ink-muted)]">
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>Tarification calculée automatiquement par le serveur (droit direction requis pour dérogation ou remise manuelle).</span>
                </div>
              )}

              {/* Devis certifié temps réel */}
              <div className="rounded-xl bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-500/30 px-4 py-3 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-teal-900 dark:text-teal-200">
                    Devis serveur certifié ({previewNights} nuit{previewNights > 1 ? 's' : ''})
                    {quoteLoading && <span className="ml-1.5 font-normal opacity-75">calcul…</span>}
                  </span>
                  <span className="text-sm font-extrabold text-teal-900 dark:text-teal-200 tabular-nums">
                    {formatFcfa(previewTotal)}
                  </span>
                </div>
                {quoteError && (
                  <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                    {quoteError}
                  </p>
                )}
                {liveQuote && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-[11px] text-teal-900/90 dark:text-teal-100/90 tabular-nums border-t border-teal-200/70 dark:border-teal-500/20">
                    <div>Base : <strong>{formatFcfa(liveQuote.baseSubtotalXof ?? liveQuote.subtotalXof)}</strong></div>
                    <div>Major./Rem. : <strong>{formatFcfa((liveQuote.surchargeXof ?? 0) - liveQuote.discountXof)}</strong></div>
                    <div>TVA ({liveQuote.vatRatePercent ?? 18}%) : <strong>{formatFcfa(liveQuote.vatAmountXof ?? 0)}</strong></div>
                    <div>Taxe séjour : <strong>{formatFcfa(liveQuote.cityTaxTotalXof)}</strong></div>
                  </div>
                )}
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
                  disabled={
                    busy ||
                    availableRooms.length === 0 ||
                    (bookingMode === 'SINGLE' && Boolean(conflictInfo?.conflict)) ||
                    (bookingMode === 'MULTI' && selectedRoomIds.length < 2)
                  }
                  className="rounded-xl bg-[#1F6F5C] px-5 py-2 font-bold text-white hover:bg-[#185849] disabled:opacity-50 cursor-pointer"
                >
                  {busy
                    ? 'Enregistrement…'
                    : bookingMode === 'MULTI'
                      ? `Créer groupe (${selectedRoomIds.length} ch.)`
                      : 'Créer le séjour'}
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
              <div className="flex flex-wrap items-center gap-2 no-print">
                <button
                  type="button"
                  onClick={() => void handleOpenHistory(selectedStay)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--rm-border)] px-2.5 py-1.5 text-xs font-semibold text-[var(--rm-ink)] hover:bg-[var(--rm-surface-soft)] cursor-pointer"
                >
                  <History className="w-3.5 h-3.5" />
                  <span>Historique</span>
                </button>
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

              {/* Décomposition tarifaire certifiée */}
              <div className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)]/70 p-3 space-y-1.5">
                <div className="text-[11px] font-extrabold text-[var(--rm-ink)]">
                  Tarification certifiée (snapshot serveur XOF)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-[11px] tabular-nums">
                  <div>
                    <span className="text-[var(--rm-ink-muted)] block">Sous-total base</span>
                    <strong>{formatFcfa(selectedStay.baseSubtotalXof ?? 0)}</strong>
                  </div>
                  <div>
                    <span className="text-[var(--rm-ink-muted)] block">Majorations</span>
                    <strong>{formatFcfa(selectedStay.surchargeXof ?? 0)}</strong>
                  </div>
                  <div>
                    <span className="text-[var(--rm-ink-muted)] block">Remises</span>
                    <strong className="text-emerald-600 dark:text-emerald-400">
                      -{formatFcfa(selectedStay.discountXof ?? 0)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[var(--rm-ink-muted)] block">Hébergement TTC</span>
                    <strong>{formatFcfa(selectedStay.roomTotalXof ?? 0)}</strong>
                  </div>
                  <div>
                    <span className="text-[var(--rm-ink-muted)] block">TVA ({selectedStay.vatRatePercent ?? 18}%)</span>
                    <strong>{formatFcfa(selectedStay.vatAmountXof ?? 0)}</strong>
                  </div>
                  <div>
                    <span className="text-[var(--rm-ink-muted)] block">Taxe séjour</span>
                    <strong>{formatFcfa(selectedStay.cityTaxTotalXof ?? 0)}</strong>
                  </div>
                </div>
                {selectedStay.cancellationReason && (
                  <p className="text-[11px] text-rose-700 dark:text-rose-300 pt-1 border-t border-[var(--rm-border)]">
                    Motif ({HOTEL_STAY_STATUS_LABELS[selectedStay.status]}) : {selectedStay.cancellationReason}
                  </p>
                )}
              </div>

              {/* Actions rapides cycle de vie */}
              {canWrite && (selectedStay.status === 'RESERVED' || selectedStay.status === 'CHECKED_IN') && (
                <div className="flex flex-wrap items-center gap-2 no-print">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleOpenEditStay}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface)] px-3 py-2 font-bold text-[var(--rm-ink)] hover:bg-[var(--rm-surface-soft)] cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Modifier dates / chambre</span>
                  </button>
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
                        onClick={() => {
                          setCancelReason('');
                          setCancelModal({
                            action: 'no-show',
                            stayId: selectedStay.id,
                            reference: selectedStay.reference,
                          });
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 font-bold text-amber-800 dark:text-amber-300 cursor-pointer"
                      >
                        <span>No-show</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setCancelReason('');
                          setCancelModal({
                            action: 'cancel',
                            stayId: selectedStay.id,
                            reference: selectedStay.reference,
                          });
                        }}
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

              {/* Séjour clôturé : lecture seule */}
              {(selectedStay.status === 'CHECKED_OUT' ||
                selectedStay.status === 'CANCELLED' ||
                selectedStay.status === 'NO_SHOW') && (
                <div className="flex items-center gap-2 rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2 text-[11px] font-semibold text-[var(--rm-ink-muted)] no-print">
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>Ce séjour est clôturé ({HOTEL_STAY_STATUS_LABELS[selectedStay.status]}) et ne peut plus être modifié ni rouvert.</span>
                </div>
              )}

              {/* Panneau inline d'édition dates / chambre */}
              {editStayOpen && (
                <form
                  onSubmit={handleUpdateStay}
                  className="rounded-xl border border-[#2E8A73]/40 bg-[#2E8A73]/5 p-3 space-y-3 no-print"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-[var(--rm-ink)]">
                      Modifier la réservation (recalcul tarifaire automatique)
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditStayOpen(false)}
                      className="text-[var(--rm-ink-muted)] hover:text-[var(--rm-ink)] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select
                      required
                      value={editStayForm.roomId}
                      onChange={(e) => setEditStayForm({ ...editStayForm, roomId: e.target.value })}
                      className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface)] px-2.5 py-2 text-[var(--rm-ink)]"
                    >
                      {rooms.map((r) => (
                        <option key={r.id} value={r.id}>
                          Ch. {r.number} — {r.roomTypeName}
                        </option>
                      ))}
                    </select>
                    <input
                      required
                      type="date"
                      value={editStayForm.checkInDate}
                      onChange={(e) =>
                        setEditStayForm({ ...editStayForm, checkInDate: e.target.value })
                      }
                      className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface)] px-2.5 py-2 text-[var(--rm-ink)]"
                    />
                    <input
                      required
                      type="date"
                      value={editStayForm.checkOutDate}
                      onChange={(e) =>
                        setEditStayForm({ ...editStayForm, checkOutDate: e.target.value })
                      }
                      className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface)] px-2.5 py-2 text-[var(--rm-ink)]"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditStayOpen(false)}
                      className="rounded-xl border border-[var(--rm-border)] px-3 py-1.5 font-semibold text-[var(--rm-ink)] cursor-pointer"
                    >
                      Annuler
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-xl bg-[#1F6F5C] px-4 py-1.5 font-bold text-white cursor-pointer"
                    >
                      Enregistrer
                    </button>
                  </div>
                </form>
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

      {/* Modal motif d'annulation / no-show */}
      {cancelModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] shadow-2xl p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[var(--rm-ink)]">
                {cancelModal.action === 'cancel' ? 'Annuler la réservation' : 'Marquer en No-show'} ({cancelModal.reference})
              </h3>
              <button
                type="button"
                onClick={() => setCancelModal(null)}
                className="p-1 text-[var(--rm-ink-muted)] hover:text-[var(--rm-ink)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block font-semibold text-[var(--rm-ink)] mb-1">
                Motif (journalisé dans l’audit)
              </label>
              <textarea
                rows={3}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Ex. Désistement client, report de vol..."
                className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2 text-[var(--rm-ink)]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelModal(null)}
                className="rounded-xl border border-[var(--rm-border)] px-4 py-2 font-semibold text-[var(--rm-ink)] cursor-pointer"
              >
                Retour
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleStayAction(cancelModal.stayId, cancelModal.action, cancelReason)}
                className={`rounded-xl px-4 py-2 font-bold text-white cursor-pointer ${
                  cancelModal.action === 'cancel' ? 'bg-rose-600 hover:bg-rose-700' : 'bg-amber-600 hover:bg-amber-700'
                }`}
              >
                Confirmer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal historique d'audit */}
      {historyModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] shadow-2xl p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-[var(--rm-border)] pb-3">
              <h3 className="text-sm font-extrabold text-[var(--rm-ink)] flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#2E8A73]" />
                <span>Historique — {historyModal.reference}</span>
              </h3>
              <button
                type="button"
                onClick={() => setHistoryModal(null)}
                className="p-1 text-[var(--rm-ink-muted)] hover:text-[var(--rm-ink)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto space-y-2">
              {historyModal.entries.length === 0 ? (
                <p className="text-center text-[var(--rm-ink-muted)] py-6">
                  Aucun événement d’audit enregistré pour ce séjour.
                </p>
              ) : (
                historyModal.entries.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2 space-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[var(--rm-ink)]">{entry.action}</span>
                      <span className="text-[10px] text-[var(--rm-ink-muted)] tabular-nums">
                        {entry.createdAt ? new Date(entry.createdAt).toLocaleString('fr-FR') : ''}
                      </span>
                    </div>
                    {entry.details && (
                      <p className="text-[11px] text-[var(--rm-ink-muted)]">{entry.details}</p>
                    )}
                    <p className="text-[10px] text-[var(--rm-ink-muted)]">
                      Par : {entry.actorEmail || 'Système'} ({entry.actorRole || '—'})
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </RestaurantLayout>
  );
}
