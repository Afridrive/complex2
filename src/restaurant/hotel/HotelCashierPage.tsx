import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Banknote,
  BedDouble,
  CheckCircle2,
  Coffee,
  CreditCard,
  FileText,
  LogIn,
  LogOut,
  Mail,
  PenLine,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  Search,
  Shirt,
  Smartphone,
  Trash2,
  UtensilsCrossed,
  Wallet,
  X,
} from 'lucide-react';
import {
  isSafeSignatureDataUrl,
  SignaturePad,
  SignatureViewerModal,
} from '../../components/SignaturePad';
import { RestaurantLayout } from '../RestaurantLayout';
import { useAuth } from '../../app/providers/AuthProvider';
import { useToast } from '../../components/Toast';
import { apiFetch } from '../../services/api';
import {
  formatFcfa,
  parseIntInput,
  preventDecimalKeyDown,
} from '../../utils/format';
import {
  HOTEL_BOARD_PLAN_LABELS,
  HOTEL_FOLIO_CATEGORY_LABELS,
  HOTEL_PAYMENT_METHOD_LABELS,
  HOTEL_STAY_STATUS_LABELS,
  type HotelCashSession,
  type HotelFolioCategory,
  type HotelFolioItem,
  type HotelPaymentMethod,
  type HotelStay,
} from '../../shared/hotel';
import { formatShortDateFr, STAY_STATUS_BADGE, todayIsoDate } from './hotelUi';
import { HotelInvoiceModal, HotelStayMessagesModal } from './HotelStaysTools';

type StayFilterTab = 'CHECKED_IN' | 'DEPARTURES' | 'UNPAID' | 'RESERVED' | 'ALL';
type FolioTab = 'folio' | 'extras' | 'restaurant';

interface CashierOpenSession extends HotelCashSession {
  cashCollectedXof: number;
  totalCollectedXof: number;
  paymentsCount: number;
  paymentsByMethod: Record<string, number>;
}

interface OpenRestaurantOrder {
  id: string;
  orderNumber: string;
  customerName: string;
  type: string;
  status: string;
  totalXof: number;
  paidXof: number;
  remainingXof: number;
  notes: string;
  createdAt: string;
}

interface RecentHotelPayment {
  id: string;
  stayId: string;
  stayReference: string;
  guestName: string;
  roomNumber: string;
  amountXof: number;
  method: string;
  reference: string;
  notes: string;
  createdAt: string;
}

interface CashierWorkspace {
  openSession: CashierOpenSession | null;
  recentClosedSessions: HotelCashSession[];
  openRestaurantOrders: OpenRestaurantOrder[];
  recentPayments: RecentHotelPayment[];
}

interface QuickExtraPreset {
  id: string;
  category: HotelFolioCategory;
  label: string;
  defaultPriceXof: number;
  icon: typeof Coffee;
  useNightlyRate?: boolean;
}

const QUICK_EXTRAS: QuickExtraPreset[] = [
  { id: 'breakfast', category: 'BREAKFAST', label: 'Petit-déjeuner continental', defaultPriceXof: 6500, icon: Coffee },
  { id: 'room_service', category: 'ROOM_SERVICE', label: 'Room service repas', defaultPriceXof: 8500, icon: UtensilsCrossed },
  { id: 'water_minibar', category: 'MINIBAR', label: 'Pack eau & minibar', defaultPriceXof: 3000, icon: Wallet },
  { id: 'laundry', category: 'LAUNDRY', label: 'Blanchisserie express', defaultPriceXof: 5000, icon: Shirt },
  { id: 'parking', category: 'PARKING', label: 'Parking sécurisé (24h)', defaultPriceXof: 3000, icon: CreditCard },
  { id: 'late_checkout', category: 'OTHER', label: 'Late check-out (16h)', defaultPriceXof: 15000, icon: LogOut },
  { id: 'airport_transfer', category: 'OTHER', label: 'Navette / Transfert aéroport', defaultPriceXof: 25000, icon: Banknote },
  { id: 'extra_night', category: 'ROOM_NIGHT', label: 'Nuitée supplémentaire', defaultPriceXof: 35000, icon: BedDouble, useNightlyRate: true },
];

const PAYMENT_METHODS: Array<{ id: HotelPaymentMethod; label: string; icon: typeof Banknote }> = [
  { id: 'CASH', label: 'Espèces', icon: Banknote },
  { id: 'WAVE', label: 'Wave', icon: Smartphone },
  { id: 'ORANGE_MONEY', label: 'Orange Money', icon: Smartphone },
  { id: 'MTN_MOMO', label: 'MTN MoMo', icon: Smartphone },
  { id: 'CARD', label: 'Carte', icon: CreditCard },
];

const QUICK_CASH_DENOMINATIONS = [5000, 10000, 20000, 50000, 100000];

export function HotelCashierPage() {
  const { can } = useAuth();
  const { notify } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const canWrite = can('hotel:write');
  const canManageCash = can('finance:write');
  const todayIso = useMemo(() => todayIsoDate(), []);

  const [stays, setStays] = useState<HotelStay[]>([]);
  const [workspace, setWorkspace] = useState<CashierWorkspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [filterTab, setFilterTab] = useState<StayFilterTab>('CHECKED_IN');
  const [search, setSearch] = useState('');
  const [selectedStayId, setSelectedStayId] = useState<string>('');
  const [selectedStay, setSelectedStay] = useState<HotelStay | null>(null);
  const [folioTab, setFolioTab] = useState<FolioTab>('folio');
  const [pendingChargeOrder, setPendingChargeOrder] = useState<OpenRestaurantOrder | null>(null);
  const [chargeSignatureUrl, setChargeSignatureUrl] = useState<string | null>(null);
  const [chargeSignerName, setChargeSignerName] = useState('');
  const [viewingSignatureItem, setViewingSignatureItem] = useState<HotelFolioItem | null>(null);

  // Extra custom form
  const [extraForm, setExtraForm] = useState({
    category: 'OTHER' as HotelFolioCategory,
    description: '',
    quantity: 1,
    unitPriceXof: 5000,
  });

  // Quick room-service restaurant order form
  const [restoForm, setRestoForm] = useState({
    category: 'ROOM_SERVICE' as 'ROOM_SERVICE' | 'BREAKFAST' | 'MINIBAR' | 'OTHER',
    description: '',
    quantity: 1,
    unitPriceXof: 8000,
    notes: '',
  });

  // Cashier payment form
  const [payAmountXof, setPayAmountXof] = useState<number>(0);
  const [payMethod, setPayMethod] = useState<HotelPaymentMethod>('CASH');
  const [cashTenderedXof, setCashTenderedXof] = useState<number>(0);
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [allowPendingBalance, setAllowPendingBalance] = useState(false);

  // Modals
  const [invoiceStayId, setInvoiceStayId] = useState<string | null>(null);
  const [messageStay, setMessageStay] = useState<HotelStay | null>(null);
  const [cashDrawerOpen, setCashDrawerOpen] = useState(false);
  const [openingFloatXof, setOpeningFloatXof] = useState(50000);
  const [countedCashXof, setCountedCashXof] = useState(0);
  const [shiftNotes, setShiftNotes] = useState('');

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      const [staysRes, wsRes] = await Promise.all([
        apiFetch<{ stays: HotelStay[] }>('/api/restaurant/hotel/stays'),
        apiFetch<CashierWorkspace>('/api/restaurant/hotel/cashier/workspace'),
      ]);
      const activeStays = (staysRes.stays || []).filter(
        (s) => s.status !== 'CANCELLED' && s.status !== 'NO_SHOW',
      );
      setStays(activeStays);
      setWorkspace(wsRes);
      if (wsRes.openSession) {
        setCountedCashXof(wsRes.openSession.expectedCashXof);
      }
      setSelectedStayId((prev) => {
        if (prev && activeStays.some((s) => s.id === prev)) return prev;
        const checkedIn = activeStays.find((s) => s.status === 'CHECKED_IN');
        return checkedIn?.id || activeStays[0]?.id || '';
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur chargement caisse hôtel.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  const loadStayDetail = useCallback(
    async (stayId: string) => {
      if (!stayId) {
        setSelectedStay(null);
        return;
      }
      try {
        const res = await apiFetch<{ stay: HotelStay }>(
          `/api/restaurant/hotel/stays/${encodeURIComponent(stayId)}`,
        );
        setSelectedStay(res.stay);
        const due = res.stay.balanceDueXof || 0;
        setPayAmountXof(due);
        setCashTenderedXof(due);
        setAllowPendingBalance(false);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Impossible d’ouvrir le folio.', 'error');
      }
    },
    [notify],
  );

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    const stayIdParam = searchParams.get('stayId');
    if (stayIdParam) {
      setSelectedStayId(stayIdParam);
      const next = new URLSearchParams(searchParams);
      next.delete('stayId');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    if (selectedStayId) {
      void loadStayDetail(selectedStayId);
    } else {
      setSelectedStay(null);
    }
  }, [selectedStayId, loadStayDetail]);

  const handleRealtime = useCallback(
    (eventType: string) => {
      if (eventType === 'hotel:updated' || eventType === 'order:updated') {
        void loadAll();
        if (selectedStayId) void loadStayDetail(selectedStayId);
      }
    },
    [loadAll, loadStayDetail, selectedStayId],
  );

  const filteredStays = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stays.filter((s) => {
      if (filterTab === 'CHECKED_IN' && s.status !== 'CHECKED_IN') return false;
      if (filterTab === 'DEPARTURES' && !(s.status === 'CHECKED_IN' && s.checkOutDate <= todayIso))
        return false;
      if (filterTab === 'UNPAID' && s.balanceDueXof <= 0) return false;
      if (filterTab === 'RESERVED' && s.status !== 'RESERVED') return false;
      if (!q) return true;
      return (
        (s.roomNumber || '').toLowerCase().includes(q) ||
        s.guestName.toLowerCase().includes(q) ||
        s.reference.toLowerCase().includes(q) ||
        s.guestPhone.toLowerCase().includes(q)
      );
    });
  }, [stays, filterTab, search, todayIso]);

  const stats = useMemo(() => {
    const checkedIn = stays.filter((s) => s.status === 'CHECKED_IN');
    const unpaid = stays.filter((s) => s.balanceDueXof > 0);
    return {
      occupiedCount: checkedIn.length,
      departuresCount: checkedIn.filter((s) => s.checkOutDate <= todayIso).length,
      unpaidTotalXof: unpaid.reduce((sum, s) => sum + s.balanceDueXof, 0),
      unpaidCount: unpaid.length,
    };
  }, [stays, todayIso]);

  const cashChangeXof =
    payMethod === 'CASH' && cashTenderedXof > payAmountXof
      ? cashTenderedXof - payAmountXof
      : 0;

  const isWritableStay =
    canWrite &&
    selectedStay != null &&
    (selectedStay.status === 'RESERVED' || selectedStay.status === 'CHECKED_IN');

  const syncStayState = (updated: HotelStay) => {
    setSelectedStay(updated);
    const due = updated.balanceDueXof || 0;
    setPayAmountXof(due);
    setCashTenderedXof(due);
    void loadAll();
  };

  const handleAddQuickExtra = async (preset: QuickExtraPreset) => {
    if (!selectedStay || !isWritableStay) return;
    const price = preset.useNightlyRate
      ? selectedStay.nightlyRateXof || preset.defaultPriceXof
      : preset.defaultPriceXof;
    try {
      setBusy(true);
      const res = await apiFetch<{ stay: HotelStay }>(
        `/api/restaurant/hotel/stays/${selectedStay.id}/folio-items`,
        {
          method: 'POST',
          body: JSON.stringify({
            category: preset.category,
            description: preset.label,
            quantity: 1,
            unitPriceXof: price,
          }),
        },
      );
      syncStayState(res.stay);
      notify(`Ajouté : ${preset.label} (${formatFcfa(price)})`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Ajout impossible.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAddCustomExtra = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStay || !isWritableStay) return;
    if (extraForm.description.trim().length < 2) {
      notify('Saisissez un libellé de prestation.', 'error');
      return;
    }
    try {
      setBusy(true);
      const res = await apiFetch<{ stay: HotelStay }>(
        `/api/restaurant/hotel/stays/${selectedStay.id}/folio-items`,
        {
          method: 'POST',
          body: JSON.stringify({
            category: extraForm.category,
            description: extraForm.description.trim(),
            quantity: Math.max(1, Number(extraForm.quantity)),
            unitPriceXof: Math.max(0, Number(extraForm.unitPriceXof)),
          }),
        },
      );
      syncStayState(res.stay);
      setExtraForm({ ...extraForm, description: '', quantity: 1 });
      notify('Extra ajouté au compte de la chambre.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Ajout impossible.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteFolioItem = async (itemId: string) => {
    if (!selectedStay || !isWritableStay) return;
    try {
      setBusy(true);
      const res = await apiFetch<{ stay: HotelStay }>(
        `/api/restaurant/hotel/stays/${selectedStay.id}/folio-items/${itemId}`,
        { method: 'DELETE' },
      );
      syncStayState(res.stay);
      notify('Ligne retirée du folio.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Suppression impossible.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const openChargeSignatureModal = (ord: OpenRestaurantOrder) => {
    if (!selectedStay || !isWritableStay) return;
    setPendingChargeOrder(ord);
    setChargeSignatureUrl(null);
    setChargeSignerName(selectedStay.guestName || '');
  };

  const handleChargeRestaurantOrder = async () => {
    if (!selectedStay || !isWritableStay || !pendingChargeOrder) return;
    if (!chargeSignatureUrl) {
      notify('La signature numérique du client est requise.', 'error');
      return;
    }
    const signer = (chargeSignerName || selectedStay.guestName || 'Client').trim();
    if (signer.length < 2) {
      notify('Veuillez saisir le nom du signataire.', 'error');
      return;
    }
    const ord = pendingChargeOrder;
    try {
      setBusy(true);
      const res = await apiFetch<{ stay: HotelStay }>('/api/restaurant/hotel/pos/charge-room', {
        method: 'POST',
        body: JSON.stringify({
          stayId: selectedStay.id,
          orderId: ord.id,
          description: `Addition restaurant ${ord.orderNumber} (${ord.customerName})`,
          amountXof: ord.remainingXof,
          category: 'ROOM_SERVICE',
          signatureDataUrl: chargeSignatureUrl,
          signedByName: signer,
        }),
      });
      syncStayState(res.stay);
      setPendingChargeOrder(null);
      setChargeSignatureUrl(null);
      notify(
        `Commande ${ord.orderNumber} signée par ${signer} et imputée sur la chambre ${selectedStay.roomNumber || ''}.`,
        'success',
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Imputation impossible.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSendRoomService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStay || !isWritableStay) return;
    if (restoForm.description.trim().length < 2) {
      notify('Saisissez la description de la commande.', 'error');
      return;
    }
    try {
      setBusy(true);
      const res = await apiFetch<{ stay: HotelStay; orderNumber: string }>(
        `/api/restaurant/hotel/stays/${selectedStay.id}/restaurant-order`,
        {
          method: 'POST',
          body: JSON.stringify({
            category: restoForm.category,
            description: restoForm.description.trim(),
            quantity: Math.max(1, Number(restoForm.quantity)),
            unitPriceXof: Math.max(1, Number(restoForm.unitPriceXof)),
            notes: restoForm.notes.trim(),
          }),
        },
      );
      syncStayState(res.stay);
      setRestoForm({ ...restoForm, description: '', quantity: 1, notes: '' });
      notify(`Ticket ${res.orderNumber} transmis et ajouté au folio.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Impossible d’envoyer la commande.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRecordPayment = async () => {
    if (!selectedStay || !canWrite) return;
    if (payAmountXof <= 0) {
      notify('Saisissez un montant supérieur à 0 FCFA.', 'error');
      return;
    }
    try {
      setBusy(true);
      const res = await apiFetch<{ stay: HotelStay }>(
        `/api/restaurant/hotel/stays/${selectedStay.id}/payments`,
        {
          method: 'POST',
          body: JSON.stringify({
            amountXof: Math.round(payAmountXof),
            method: payMethod,
            reference: payRef.trim(),
            notes: payNotes.trim(),
          }),
        },
      );
      syncStayState(res.stay);
      setPayRef('');
      setPayNotes('');
      notify(`Encaissement ${formatFcfa(payAmountXof)} enregistré.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Encaissement refusé.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handlePayAndCheckOut = async () => {
    if (!selectedStay || !canWrite) return;
    const due = selectedStay.balanceDueXof || 0;
    const payNow = due > 0 ? Math.max(0, Math.round(payAmountXof)) : 0;
    try {
      setBusy(true);
      const res = await apiFetch<{ stay: HotelStay }>(
        `/api/restaurant/hotel/stays/${selectedStay.id}/check-out`,
        {
          method: 'POST',
          body: JSON.stringify({
            paymentAmountXof: payNow,
            paymentMethod: payMethod,
            paymentReference: payRef.trim(),
            allowPendingBalance,
            notes: payNotes.trim(),
          }),
        },
      );
      syncStayState(res.stay);
      setPayRef('');
      setPayNotes('');
      notify(
        'Check-out validé : chambre passée en « À nettoyer » et folio clôturé.',
        'success',
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Check-out impossible.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickCheckIn = async () => {
    if (!selectedStay || !canWrite) return;
    try {
      setBusy(true);
      const res = await apiFetch<{ stay: HotelStay }>(
        `/api/restaurant/hotel/stays/${selectedStay.id}/check-in`,
        { method: 'POST' },
      );
      syncStayState(res.stay);
      notify('Check-in effectué : chambre passée en occupée.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Check-in impossible.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenCashSession = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setBusy(true);
      await apiFetch('/api/restaurant/hotel/finance/cash-sessions/open', {
        method: 'POST',
        body: JSON.stringify({
          openingFloatXof: Math.max(0, Math.round(openingFloatXof)),
          notes: shiftNotes.trim(),
        }),
      });
      setShiftNotes('');
      notify('Caisse réception ouverte.', 'success');
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Ouverture impossible.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCloseCashSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace?.openSession) return;
    try {
      setBusy(true);
      const res = await apiFetch<{ session: HotelCashSession }>(
        `/api/restaurant/hotel/finance/cash-sessions/${workspace.openSession.id}/close`,
        {
          method: 'POST',
          body: JSON.stringify({
            countedCashXof: Math.max(0, Math.round(countedCashXof)),
            notes: shiftNotes.trim(),
          }),
        },
      );
      setShiftNotes('');
      setCashDrawerOpen(false);
      notify(
        `Caisse clôturée (écart : ${formatFcfa(res.session.varianceXof)}).`,
        'success',
      );
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Clôture impossible.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const openSession = workspace?.openSession || null;
  const shiftVariancePreview = openSession ? countedCashXof - openSession.expectedCashXof : 0;

  return (
    <RestaurantLayout
      title="Caisse Hôtelière & Facturation"
      onRealtimeEvent={handleRealtime}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (openSession) setCountedCashXof(openSession.expectedCashXof);
              setCashDrawerOpen(true);
            }}
            data-testid="hotel-cash-drawer-btn"
            className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer transition-colors ${
              openSession
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950/30 dark:text-emerald-300'
                : 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-300'
            }`}
          >
            <Wallet className="w-3.5 h-3.5" />
            <span className="tabular-nums">
              {openSession
                ? `Caisse ouverte · ${formatFcfa(openSession.expectedCashXof)}`
                : 'Caisse fermée'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            data-testid="hotel-cashier-print-btn"
            className="inline-flex items-center gap-1.5 h-8 rounded-lg border border-[var(--rm-border)] bg-[var(--rm-canvas)] px-3 text-xs font-medium text-[var(--rm-ink)] hover:bg-[var(--rm-surface-hover)] cursor-pointer whitespace-nowrap no-print"
          >
            <Printer className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Imprimer</span>
          </button>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 h-8 rounded-lg border border-[var(--rm-border)] bg-[var(--rm-canvas)] px-3 text-xs font-medium text-[var(--rm-ink)] hover:bg-[var(--rm-surface-hover)] cursor-pointer whitespace-nowrap no-print"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Actualiser</span>
          </button>
          {canWrite && (
            <Link
              to="/app/hotel/stays?new=1"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1F6F5C] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#185849]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nouveau séjour</span>
            </Link>
          )}
        </div>
      }
    >
      <div className="space-y-4">
        {/* Compact operational KPI bar */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface)] px-4 py-3">
            <p className="text-[11px] font-semibold text-[var(--rm-ink-muted)]">
              Chambres occupées
            </p>
            <p className="mt-0.5 text-xl font-extrabold text-[var(--rm-ink)] tabular-nums">
              {stats.occupiedCount}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface)] px-4 py-3">
            <p className="text-[11px] font-semibold text-[var(--rm-ink-muted)]">
              Départs du jour
            </p>
            <p className="mt-0.5 text-xl font-extrabold text-[#1F6F5C] dark:text-[#56C0A6] tabular-nums">
              {stats.departuresCount}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface)] px-4 py-3">
            <p className="text-[11px] font-semibold text-[var(--rm-ink-muted)]">
              Encours à encaisser ({stats.unpaidCount})
            </p>
            <p className="mt-0.5 text-xl font-extrabold text-[#1D2623] dark:text-white tabular-nums">
              {formatFcfa(stats.unpaidTotalXof)}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface)] px-4 py-3">
            <p className="text-[11px] font-semibold text-[var(--rm-ink-muted)]">
              Tickets resto en attente
            </p>
            <p className="mt-0.5 text-xl font-extrabold text-[#2E8A73] dark:text-[#56C0A6] tabular-nums">
              {workspace?.openRestaurantOrders.length ?? 0}
            </p>
          </div>
        </div>

        {/* Unified 3-column POS / PMS Cashier Workspace */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* Column 1: Stay / Room Selector */}
          <aside className="xl:col-span-3 rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-3.5 space-y-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--rm-ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Chambre, client, réf…"
                className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] pl-8 pr-3 py-2 text-xs text-[var(--rm-ink)] outline-none focus:border-[#2E8A73]"
              />
            </div>

            <div className="flex flex-wrap gap-1">
              {(
                [
                  { id: 'CHECKED_IN', label: 'Occupées' },
                  { id: 'DEPARTURES', label: 'Départs' },
                  { id: 'UNPAID', label: 'Soldes' },
                  { id: 'RESERVED', label: 'Arrivées' },
                  { id: 'ALL', label: 'Tous' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterTab(tab.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer transition-colors ${
                    filterTab === tab.id
                      ? 'bg-[#1D2623] text-white dark:bg-[#1F6F5C]'
                      : 'bg-[var(--rm-surface-soft)] text-[var(--rm-ink-muted)] hover:text-[var(--rm-ink)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="space-y-2 max-h-[62vh] overflow-y-auto pr-0.5">
              {filteredStays.length > 0 ? (
                filteredStays.map((stay) => {
                  const active = stay.id === selectedStayId;
                  return (
                    <button
                      key={stay.id}
                      type="button"
                      onClick={() => setSelectedStayId(stay.id)}
                      data-testid={`cashier-stay-${stay.reference}`}
                      className={`w-full text-left rounded-xl border p-3 transition-colors cursor-pointer ${
                        active
                          ? 'border-[#2E8A73] bg-[#2E8A73]/8 ring-1 ring-[#2E8A73]/30'
                          : 'border-[var(--rm-border)] bg-[var(--rm-surface-soft)] hover:border-[#2E8A73]/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-extrabold text-[var(--rm-ink)]">
                            Ch. {stay.roomNumber || '—'}
                          </p>
                          <p className="text-xs font-semibold text-[var(--rm-ink)] truncate">
                            {stay.guestName}
                          </p>
                        </div>
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-bold shrink-0 ${STAY_STATUS_BADGE[stay.status]}`}
                        >
                          {HOTEL_STAY_STATUS_LABELS[stay.status]}
                        </span>
                      </div>
                      <div className="mt-2 pt-2 border-t border-[var(--rm-border)] flex items-center justify-between gap-2 text-[11px] tabular-nums">
                        <span className="text-[var(--rm-ink-muted)] truncate">
                          {formatShortDateFr(stay.checkInDate)} → {formatShortDateFr(stay.checkOutDate)}
                        </span>
                        <span
                          className={`font-extrabold shrink-0 ${
                            stay.balanceDueXof > 0
                              ? 'text-[#1F6F5C] dark:text-[#56C0A6]'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {stay.balanceDueXof > 0
                            ? formatFcfa(stay.balanceDueXof)
                            : 'Soldé'}
                        </span>
                      </div>
                    </button>
                  );
                })
              ) : (
                <div className="rounded-xl border border-dashed border-[var(--rm-border)] p-6 text-center text-xs text-[var(--rm-ink-muted)]">
                  Aucun séjour dans cette vue.
                </div>
              )}
            </div>
          </aside>

          {/* Column 2: Folio Details, Quick Extras & Restaurant Room Charge */}
          <section className="xl:col-span-5 rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] overflow-hidden">
            {!selectedStay ? (
              <div className="p-12 text-center space-y-2">
                <BedDouble className="w-8 h-8 mx-auto text-[var(--rm-ink-muted)]" />
                <p className="text-sm font-bold text-[var(--rm-ink)]">
                  Sélectionnez une chambre ou un séjour
                </p>
                <p className="text-xs text-[var(--rm-ink-muted)]">
                  Ajoutez des extras, imputez des additions restaurant et encaissez le folio ici.
                </p>
              </div>
            ) : (
              <div>
                {/* Room header */}
                <div className="px-5 py-4 border-b border-[var(--rm-border)] bg-[var(--rm-surface-soft)] flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-extrabold text-[var(--rm-ink)]">
                        Chambre {selectedStay.roomNumber || '—'} · {selectedStay.guestName}
                      </h2>
                      <span
                        className={`rounded border px-2 py-0.5 text-[10px] font-bold ${STAY_STATUS_BADGE[selectedStay.status]}`}
                      >
                        {HOTEL_STAY_STATUS_LABELS[selectedStay.status]}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[var(--rm-ink-muted)] tabular-nums">
                      {selectedStay.reference} · {selectedStay.roomTypeName} ·{' '}
                      {formatShortDateFr(selectedStay.checkInDate)} →{' '}
                      {formatShortDateFr(selectedStay.checkOutDate)} ({selectedStay.nightsCount}{' '}
                      nuit{selectedStay.nightsCount > 1 ? 's' : ''}) ·{' '}
                      {HOTEL_BOARD_PLAN_LABELS[selectedStay.boardPlan]}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {canWrite && selectedStay.status === 'RESERVED' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleQuickCheckIn()}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#2E8A73] px-2.5 py-1.5 text-xs font-bold text-white hover:bg-[#23725E] cursor-pointer"
                      >
                        <LogIn className="w-3.5 h-3.5" />
                        <span>Check-in</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setMessageStay(selectedStay)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--rm-border)] bg-[var(--rm-surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--rm-ink)] cursor-pointer"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Reçu</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setInvoiceStayId(selectedStay.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#1D2623] px-2.5 py-1.5 text-xs font-bold text-white dark:bg-[#2E8A73] cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Facture PDF</span>
                    </button>
                  </div>
                </div>

                {/* Sub-tabs */}
                <div className="flex border-b border-[var(--rm-border)] px-4 gap-2 bg-[var(--rm-surface)]">
                  {(
                    [
                      { id: 'folio', label: `Folio (${selectedStay.folioItems?.length || 0})`, icon: Receipt },
                      { id: 'extras', label: 'Ajouter un extra', icon: Plus },
                      {
                        id: 'restaurant',
                        label: `Restaurant (${workspace?.openRestaurantOrders.length || 0})`,
                        icon: UtensilsCrossed,
                      },
                    ] as const
                  ).map((t) => {
                    const Icon = t.icon;
                    const active = folioTab === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setFolioTab(t.id)}
                        className={`inline-flex items-center gap-1.5 py-3 px-2 text-xs font-bold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'border-[#1F6F5C] text-[#1F6F5C] dark:text-[#56C0A6]'
                            : 'border-transparent text-[var(--rm-ink-muted)] hover:text-[var(--rm-ink)]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{t.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="p-4 text-xs">
                  {folioTab === 'folio' && (
                    <div className="space-y-3">
                      <div className="rounded-xl border border-[var(--rm-border)] overflow-x-auto">
                        <table className="w-full text-left">
                          <thead className="bg-[var(--rm-surface-soft)] text-[var(--rm-ink-muted)] border-b border-[var(--rm-border)]">
                            <tr>
                              <th className="px-3 py-2 font-bold">Prestation</th>
                              <th className="px-3 py-2 font-bold text-right">Qté</th>
                              <th className="px-3 py-2 font-bold text-right">Total</th>
                              {isWritableStay && <th className="px-2 py-2 w-8" />}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--rm-border)]">
                            {(selectedStay.folioItems || []).length > 0 ? (
                              selectedStay.folioItems!.map((item) => (
                                <tr key={item.id}>
                                  <td className="px-3 py-2.5">
                                    <p className="font-semibold text-[var(--rm-ink)]">
                                      {item.description}
                                    </p>
                                    <p className="text-[10px] text-[var(--rm-ink-muted)] mt-0.5 tabular-nums flex flex-wrap items-center gap-1.5">
                                      <span>
                                        {HOTEL_FOLIO_CATEGORY_LABELS[item.category]} ·{' '}
                                        {formatFcfa(item.unitPriceXof)}
                                        {item.linkedOrderId ? ' · Lié au POS restaurant' : ''}
                                      </span>
                                      {isSafeSignatureDataUrl(item.signatureDataUrl) && (
                                        <button
                                          type="button"
                                          onClick={() => setViewingSignatureItem(item)}
                                          className="inline-flex items-center gap-1 rounded bg-[#2E8A73]/12 px-1.5 py-0.5 text-[10px] font-bold text-[#1B5B4B] dark:text-[#5EEAD4] hover:bg-[#2E8A73]/20 cursor-pointer"
                                        >
                                          <PenLine className="w-2.5 h-2.5" />
                                          <span>Signé · voir</span>
                                        </button>
                                      )}
                                    </p>
                                  </td>
                                  <td className="px-3 py-2.5 text-right tabular-nums text-[var(--rm-ink)]">
                                    {item.quantity}
                                  </td>
                                  <td className="px-3 py-2.5 text-right font-bold tabular-nums text-[var(--rm-ink)]">
                                    {formatFcfa(item.totalXof)}
                                  </td>
                                  {isWritableStay && (
                                    <td className="px-2 py-2.5 text-right">
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => void handleDeleteFolioItem(item.id)}
                                        aria-label="Retirer cette ligne"
                                        className="p-1 text-[var(--rm-ink-muted)] hover:text-rose-600 cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </td>
                                  )}
                                </tr>
                              ))
                            ) : (
                              <tr>
                                <td
                                  colSpan={isWritableStay ? 4 : 3}
                                  className="px-4 py-8 text-center text-[var(--rm-ink-muted)]"
                                >
                                  Aucune ligne facturée sur ce compte.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>

                      {isWritableStay && (
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => setFolioTab('extras')}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-1.5 text-xs font-bold text-[var(--rm-ink)] hover:border-[#1F6F5C] cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5 text-[#1F6F5C] dark:text-[#56C0A6]" />
                            <span>Ajouter un extra</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setFolioTab('restaurant')}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-1.5 text-xs font-bold text-[var(--rm-ink)] hover:border-[#2E8A73] cursor-pointer"
                          >
                            <UtensilsCrossed className="w-3.5 h-3.5 text-[#2E8A73] dark:text-[#56C0A6]" />
                            <span>Imputer une addition resto</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {folioTab === 'extras' && (
                    <div className="space-y-4">
                      {!isWritableStay ? (
                        <p className="rounded-xl border border-dashed border-[var(--rm-border)] p-6 text-center text-[var(--rm-ink-muted)]">
                          Ce séjour est clôturé : ajout d’extras désactivé.
                        </p>
                      ) : (
                        <>
                          <div>
                            <p className="font-bold text-[var(--rm-ink)] mb-2">
                              Ajout en 1 clic sur la chambre {selectedStay.roomNumber}
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {QUICK_EXTRAS.map((preset) => {
                                const Icon = preset.icon;
                                const price = preset.useNightlyRate
                                  ? selectedStay.nightlyRateXof || preset.defaultPriceXof
                                  : preset.defaultPriceXof;
                                return (
                                  <button
                                    key={preset.id}
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleAddQuickExtra(preset)}
                                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] p-2.5 text-left hover:border-[#1F6F5C] cursor-pointer disabled:opacity-50"
                                  >
                                    <span className="inline-flex items-center gap-2 min-w-0">
                                      <Icon className="w-4 h-4 text-[#1F6F5C] dark:text-[#56C0A6] shrink-0" />
                                      <span className="font-semibold text-[var(--rm-ink)] truncate">
                                        {preset.label}
                                      </span>
                                    </span>
                                    <span className="font-extrabold text-[var(--rm-ink)] tabular-nums shrink-0">
                                      {formatFcfa(price)}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <form
                            onSubmit={handleAddCustomExtra}
                            className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] p-3.5 space-y-3"
                          >
                            <p className="font-bold text-[var(--rm-ink)]">
                              Extra personnalisé
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <select
                                value={extraForm.category}
                                onChange={(e) =>
                                  setExtraForm({
                                    ...extraForm,
                                    category: e.target.value as HotelFolioCategory,
                                  })
                                }
                                className="rounded-lg border border-[var(--rm-border)] bg-[var(--rm-surface)] px-2.5 py-2 text-[var(--rm-ink)]"
                              >
                                {(Object.keys(HOTEL_FOLIO_CATEGORY_LABELS) as HotelFolioCategory[]).map(
                                  (c) => (
                                    <option key={c} value={c}>
                                      {HOTEL_FOLIO_CATEGORY_LABELS[c]}
                                    </option>
                                  ),
                                )}
                              </select>
                              <input
                                type="text"
                                required
                                value={extraForm.description}
                                onChange={(e) =>
                                  setExtraForm({ ...extraForm, description: e.target.value })
                                }
                                placeholder="Ex: Pressing costume, cocktail…"
                                className="rounded-lg border border-[var(--rm-border)] bg-[var(--rm-surface)] px-2.5 py-2 text-[var(--rm-ink)]"
                              />
                              <input
                                type="number"
                                min={1}
                                step={1}
                                onKeyDown={preventDecimalKeyDown}
                                value={extraForm.quantity}
                                onChange={(e) =>
                                  setExtraForm({
                                    ...extraForm,
                                    quantity: parseIntInput(e.target.value, 1, 1, 500),
                                  })
                                }
                                placeholder="Quantité"
                                className="rounded-lg border border-[var(--rm-border)] bg-[var(--rm-surface)] px-2.5 py-2 text-[var(--rm-ink)] tabular-nums"
                              />
                              <input
                                type="number"
                                min={0}
                                step={1}
                                onKeyDown={preventDecimalKeyDown}
                                value={extraForm.unitPriceXof}
                                onChange={(e) =>
                                  setExtraForm({
                                    ...extraForm,
                                    unitPriceXof: parseIntInput(e.target.value, 0, 0, 50_000_000),
                                  })
                                }
                                placeholder="Prix unitaire FCFA"
                                className="rounded-lg border border-[var(--rm-border)] bg-[var(--rm-surface)] px-2.5 py-2 text-[var(--rm-ink)] tabular-nums"
                              />
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-[var(--rm-ink-muted)] tabular-nums">
                                Total :{' '}
                                {formatFcfa(extraForm.quantity * extraForm.unitPriceXof)}
                              </span>
                              <button
                                type="submit"
                                disabled={busy}
                                className="rounded-lg bg-[#1F6F5C] px-4 py-2 font-bold text-white hover:bg-[#185849] disabled:opacity-50 cursor-pointer"
                              >
                                Ajouter au folio
                              </button>
                            </div>
                          </form>
                        </>
                      )}
                    </div>
                  )}

                  {folioTab === 'restaurant' && (
                    <div className="space-y-4">
                      <div>
                        <p className="font-bold text-[var(--rm-ink)] mb-2">
                          Additions restaurant ouvertes à transférer
                        </p>
                        {(workspace?.openRestaurantOrders || []).length > 0 ? (
                          <div className="space-y-2 max-h-56 overflow-y-auto pr-0.5">
                            {workspace!.openRestaurantOrders.map((ord) => (
                              <div
                                key={ord.id}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] p-3"
                              >
                                <div className="min-w-0">
                                  <p className="font-bold text-[var(--rm-ink)] font-mono">
                                    {ord.orderNumber} · {ord.customerName}
                                  </p>
                                  <p className="text-[11px] text-[var(--rm-ink-muted)] tabular-nums">
                                    Reste à imputer : {formatFcfa(ord.remainingXof)}
                                  </p>
                                </div>
                                {isWritableStay && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => openChargeSignatureModal(ord)}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#2E8A73] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#23725E] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                                  >
                                    <PenLine className="w-3 h-3" />
                                    <span>Signer & imputer Ch. {selectedStay.roomNumber}</span>
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="rounded-xl border border-dashed border-[var(--rm-border)] p-4 text-center text-[var(--rm-ink-muted)]">
                            Aucune addition restaurant ouverte non liée actuellement.
                          </p>
                        )}
                      </div>

                      {isWritableStay && (
                        <form
                          onSubmit={handleSendRoomService}
                          className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] p-3.5 space-y-3"
                        >
                          <p className="font-bold text-[var(--rm-ink)]">
                            Nouveau bon Room Service / Bar vers le restaurant
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <select
                              value={restoForm.category}
                              onChange={(e) =>
                                setRestoForm({
                                  ...restoForm,
                                  category: e.target.value as
                                    | 'ROOM_SERVICE'
                                    | 'BREAKFAST'
                                    | 'MINIBAR'
                                    | 'OTHER',
                                })
                              }
                              className="rounded-lg border border-[var(--rm-border)] bg-[var(--rm-surface)] px-2.5 py-2 text-[var(--rm-ink)]"
                            >
                              <option value="ROOM_SERVICE">Room Service</option>
                              <option value="BREAKFAST">Petit-déjeuner</option>
                              <option value="MINIBAR">Bar / Minibar</option>
                              <option value="OTHER">Autre restaurant</option>
                            </select>
                            <input
                              type="text"
                              required
                              value={restoForm.description}
                              onChange={(e) =>
                                setRestoForm({ ...restoForm, description: e.target.value })
                              }
                              placeholder="Ex: Poulet braisé + 2 Bissap"
                              className="rounded-lg border border-[var(--rm-border)] bg-[var(--rm-surface)] px-2.5 py-2 text-[var(--rm-ink)]"
                            />
                            <input
                              type="number"
                              min={1}
                              step={1}
                              onKeyDown={preventDecimalKeyDown}
                              value={restoForm.quantity}
                              onChange={(e) =>
                                setRestoForm({
                                  ...restoForm,
                                  quantity: parseIntInput(e.target.value, 1, 1, 200),
                                })
                              }
                              className="rounded-lg border border-[var(--rm-border)] bg-[var(--rm-surface)] px-2.5 py-2 text-[var(--rm-ink)] tabular-nums"
                            />
                            <input
                              type="number"
                              min={1}
                              step={1}
                              onKeyDown={preventDecimalKeyDown}
                              value={restoForm.unitPriceXof}
                              onChange={(e) =>
                                setRestoForm({
                                  ...restoForm,
                                  unitPriceXof: parseIntInput(e.target.value, 1, 1, 50_000_000),
                                })
                              }
                              className="rounded-lg border border-[var(--rm-border)] bg-[var(--rm-surface)] px-2.5 py-2 text-[var(--rm-ink)] tabular-nums"
                            />
                          </div>
                          <input
                            type="text"
                            value={restoForm.notes}
                            onChange={(e) =>
                              setRestoForm({ ...restoForm, notes: e.target.value })
                            }
                            placeholder="Instructions cuisine / livraison chambre…"
                            className="w-full rounded-lg border border-[var(--rm-border)] bg-[var(--rm-surface)] px-2.5 py-2 text-[var(--rm-ink)]"
                          />
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-[var(--rm-ink-muted)] tabular-nums">
                              Total : {formatFcfa(restoForm.quantity * restoForm.unitPriceXof)}
                            </span>
                            <button
                              type="submit"
                              disabled={busy}
                              className="rounded-lg bg-[#2E8A73] px-4 py-2 font-bold text-white hover:bg-[#23725E] disabled:opacity-50 cursor-pointer"
                            >
                              Envoyer & facturer
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Column 3: Cashier Terminal (Encaissement & Check-out) */}
          <aside className="xl:col-span-4 rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--rm-border)]">
              <h3 className="text-sm font-extrabold text-[var(--rm-ink)] flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#1F6F5C] dark:text-[#56C0A6]" />
                <span>Encaissement & Check-out</span>
              </h3>
              {selectedStay && (
                <span className="text-xs font-mono font-bold text-[var(--rm-ink-muted)]">
                  Ch. {selectedStay.roomNumber || '—'}
                </span>
              )}
            </div>

            {!selectedStay ? (
              <p className="text-xs text-[var(--rm-ink-muted)] py-8 text-center">
                Sélectionnez un séjour pour encaisser.
              </p>
            ) : (
              <div className="space-y-4 text-xs">
                {/* Summary numbers */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-xl bg-[var(--rm-surface-soft)] border border-[var(--rm-border)] p-2.5">
                    <p className="text-[10px] font-semibold text-[var(--rm-ink-muted)]">
                      Facturé
                    </p>
                    <p className="mt-0.5 text-sm font-extrabold text-[var(--rm-ink)] tabular-nums">
                      {formatFcfa(selectedStay.totalChargesXof)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[var(--rm-surface-soft)] border border-[var(--rm-border)] p-2.5">
                    <p className="text-[10px] font-semibold text-[var(--rm-ink-muted)]">
                      Encaissé
                    </p>
                    <p className="mt-0.5 text-sm font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {formatFcfa(selectedStay.totalPaidXof)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[var(--rm-surface-soft)] border border-[var(--rm-border)] p-2.5">
                    <p className="text-[10px] font-semibold text-[var(--rm-ink-muted)]">
                      Reste dû
                    </p>
                    <p
                      className={`mt-0.5 text-sm font-extrabold tabular-nums ${
                        selectedStay.balanceDueXof > 0
                          ? 'text-[#1F6F5C] dark:text-[#56C0A6]'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {formatFcfa(selectedStay.balanceDueXof)}
                    </p>
                  </div>
                </div>

                {selectedStay.balanceDueXof === 0 && selectedStay.status === 'CHECKED_IN' && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-950/30 p-3.5 space-y-2.5">
                    <p className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Compte intégralement soldé</span>
                    </p>
                    {canWrite && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handlePayAndCheckOut()}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#1F6F5C] px-4 py-2.5 font-bold text-white hover:bg-[#185849] disabled:opacity-50 cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>Valider le Check-out</span>
                      </button>
                    )}
                  </div>
                )}

                {selectedStay.balanceDueXof > 0 && canWrite && selectedStay.status !== 'CHECKED_OUT' && (
                  <div className="space-y-3">
                    {/* Quick split amount buttons */}
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setPayAmountXof(selectedStay.balanceDueXof);
                          setCashTenderedXof(selectedStay.balanceDueXof);
                        }}
                        className="rounded-lg border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--rm-ink)] hover:border-[#2E8A73] cursor-pointer"
                      >
                        100% ({formatFcfa(selectedStay.balanceDueXof)})
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const half = Math.round(selectedStay.balanceDueXof / 2);
                          setPayAmountXof(half);
                          setCashTenderedXof(half);
                        }}
                        className="rounded-lg border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--rm-ink)] hover:border-[#2E8A73] cursor-pointer"
                      >
                        50%
                      </button>
                      {selectedStay.nightlyRateXof > 0 &&
                        selectedStay.nightlyRateXof < selectedStay.balanceDueXof && (
                          <button
                            type="button"
                            onClick={() => {
                              setPayAmountXof(selectedStay.nightlyRateXof);
                              setCashTenderedXof(selectedStay.nightlyRateXof);
                            }}
                            className="rounded-lg border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--rm-ink)] hover:border-[#2E8A73] cursor-pointer"
                          >
                            1 nuit
                          </button>
                        )}
                    </div>

                    <div>
                      <label className="block font-semibold text-[var(--rm-ink)] mb-1">
                        Montant à encaisser (FCFA)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={1}
                        onKeyDown={preventDecimalKeyDown}
                        value={payAmountXof}
                        onChange={(e) => {
                          const v = parseIntInput(e.target.value, 0, 0, 50_000_000);
                          setPayAmountXof(v);
                          if (payMethod === 'CASH') setCashTenderedXof(v);
                        }}
                        className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2.5 text-base font-extrabold text-[var(--rm-ink)] tabular-nums focus:border-[#2E8A73] outline-none"
                      />
                    </div>

                    {/* Payment methods */}
                    <div className="grid grid-cols-2 gap-1.5">
                      {PAYMENT_METHODS.map((m) => {
                        const Icon = m.icon;
                        const active = payMethod === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setPayMethod(m.id);
                              if (m.id === 'CASH') setCashTenderedXof(payAmountXof);
                            }}
                            className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-[11px] font-bold cursor-pointer transition-colors ${
                              active
                                ? 'bg-[#1D2623] text-white border-[#1D2623] dark:bg-[#2E8A73] dark:border-[#3BA38A]'
                                : 'bg-[var(--rm-surface-soft)] text-[var(--rm-ink)] border-[var(--rm-border)] hover:border-[#2E8A73]'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{m.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Cash quick denominations & change calculator */}
                    {payMethod === 'CASH' && (
                      <div className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[var(--rm-ink-muted)]">
                            Espèces reçues
                          </span>
                          <span className="font-extrabold text-[#2E8A73] dark:text-[#56C0A6] tabular-nums">
                            Monnaie : {formatFcfa(cashChangeXof)}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          <button
                            type="button"
                            onClick={() => setCashTenderedXof(payAmountXof)}
                            className="rounded-md bg-white dark:bg-slate-800 border border-[var(--rm-border)] px-2 py-1 text-[10px] font-bold text-[var(--rm-ink)] cursor-pointer"
                          >
                            Exact
                          </button>
                          {QUICK_CASH_DENOMINATIONS.map((val) => (
                            <button
                              key={val}
                              type="button"
                              onClick={() => setCashTenderedXof(val)}
                              className="rounded-md bg-white dark:bg-slate-800 border border-[var(--rm-border)] px-2 py-1 text-[10px] font-bold text-[var(--rm-ink)] tabular-nums cursor-pointer"
                            >
                              {val.toLocaleString('fr-FR')}
                            </button>
                          ))}
                        </div>
                        <input
                          type="number"
                          min={0}
                          step={1}
                          onKeyDown={preventDecimalKeyDown}
                          value={cashTenderedXof}
                          onChange={(e) =>
                            setCashTenderedXof(parseIntInput(e.target.value, 0, 0, 100_000_000))
                          }
                          className="w-full rounded-lg border border-[var(--rm-border)] bg-[var(--rm-surface)] px-2.5 py-1.5 text-xs font-bold text-[var(--rm-ink)] tabular-nums"
                        />
                      </div>
                    )}

                    <input
                      type="text"
                      value={payRef}
                      onChange={(e) => setPayRef(e.target.value)}
                      placeholder="Réf. transaction Wave / OM / TPE (optionnel)"
                      className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2 text-[var(--rm-ink)]"
                    />

                    <button
                      type="button"
                      disabled={busy || payAmountXof <= 0}
                      onClick={() => void handleRecordPayment()}
                      data-testid="hotel-cashier-pay-btn"
                      className="w-full rounded-xl bg-[#2E8A73] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#23725E] disabled:opacity-50 cursor-pointer tabular-nums"
                    >
                      {busy ? 'Traitement…' : `Encaisser ${formatFcfa(payAmountXof)}`}
                    </button>

                    {selectedStay.status === 'CHECKED_IN' && (
                      <div className="space-y-2 pt-2 border-t border-[var(--rm-border)]">
                        {payAmountXof < selectedStay.balanceDueXof && (
                          <label className="flex items-start gap-2 text-[11px] text-[var(--rm-ink-muted)] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={allowPendingBalance}
                              onChange={(e) => setAllowPendingBalance(e.target.checked)}
                              className="mt-0.5"
                            />
                            <span>Autoriser le départ avec un solde restant dû</span>
                          </label>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handlePayAndCheckOut()}
                          data-testid="hotel-cashier-checkout-btn"
                          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#1F6F5C] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#185849] disabled:opacity-50 cursor-pointer"
                        >
                          <LogOut className="w-4 h-4" />
                          <span>
                            {payAmountXof > 0
                              ? `Encaisser & Check-out (${formatFcfa(payAmountXof)})`
                              : 'Clôturer le séjour (Check-out)'}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Payments recorded on this stay */}
                <div className="pt-3 border-t border-[var(--rm-border)] space-y-2">
                  <p className="font-bold text-[var(--rm-ink)]">
                    Règlements de ce séjour ({selectedStay.payments?.length || 0})
                  </p>
                  {(selectedStay.payments || []).length > 0 ? (
                    <div className="space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
                      {selectedStay.payments!.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between gap-2 rounded-lg bg-[var(--rm-surface-soft)] px-2.5 py-2"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-[var(--rm-ink)]">
                              {HOTEL_PAYMENT_METHOD_LABELS[p.method] || p.method}
                            </p>
                            <p className="text-[10px] text-[var(--rm-ink-muted)] truncate">
                              {p.reference || formatShortDateFr(p.createdAt)}
                            </p>
                          </div>
                          <span className="font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0">
                            +{formatFcfa(p.amountXof)}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-[var(--rm-ink-muted)]">
                      Aucun règlement enregistré pour le moment.
                    </p>
                  )}
                </div>
              </div>
            )}
          </aside>
        </div>

        {/* Recent Shift Payments Ledger */}
        <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[var(--rm-border)] flex items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-[var(--rm-ink)]">
              Journal des derniers encaissements caisse hôtel
            </h3>
            <Link
              to="/app/hotel/finance"
              className="text-xs font-semibold text-[#2E8A73] dark:text-[#56C0A6] hover:underline"
            >
              Finances & B2B →
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--rm-surface-soft)] text-[var(--rm-ink-muted)] border-b border-[var(--rm-border)]">
                <tr>
                  <th className="px-4 py-2.5 font-bold">Chambre</th>
                  <th className="px-4 py-2.5 font-bold">Client / Réf.</th>
                  <th className="px-4 py-2.5 font-bold">Mode</th>
                  <th className="px-4 py-2.5 font-bold">Référence</th>
                  <th className="px-4 py-2.5 font-bold text-right">Montant</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--rm-border)]">
                {(workspace?.recentPayments || []).length > 0 ? (
                  workspace!.recentPayments.slice(0, 10).map((p) => (
                    <tr
                      key={p.id}
                      onClick={() => setSelectedStayId(p.stayId)}
                      className="hover:bg-[var(--rm-surface-soft)]/60 cursor-pointer"
                    >
                      <td className="px-4 py-2.5 font-bold text-[var(--rm-ink)]">
                        Ch. {p.roomNumber || '—'}
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="font-semibold text-[var(--rm-ink)]">{p.guestName}</span>
                        <span className="ml-1.5 text-[11px] font-mono text-[var(--rm-ink-muted)]">
                          {p.stayReference}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-[var(--rm-ink)]">
                        {HOTEL_PAYMENT_METHOD_LABELS[p.method as HotelPaymentMethod] || p.method}
                      </td>
                      <td className="px-4 py-2.5 text-[var(--rm-ink-muted)] font-mono">
                        {p.reference || '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {formatFcfa(p.amountXof)}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-8 text-center text-[var(--rm-ink-muted)]"
                    >
                      Aucun encaissement enregistré pour l’instant.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Reception Cash Drawer Modal */}
      {cashDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--rm-border)] bg-[#1D2623] text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#2E8A73] dark:text-[#56C0A6]" />
                <h3 className="text-sm font-extrabold">Caisse Réception Hôtel</h3>
              </div>
              <button
                type="button"
                onClick={() => setCashDrawerOpen(false)}
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              {openSession ? (
                <form onSubmit={handleCloseCashSession} className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl bg-[var(--rm-surface-soft)] border border-[var(--rm-border)] p-3">
                      <p className="text-[11px] text-[var(--rm-ink-muted)]">Fond initial</p>
                      <p className="mt-0.5 text-base font-extrabold text-[var(--rm-ink)] tabular-nums">
                        {formatFcfa(openSession.openingFloatXof)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[var(--rm-surface-soft)] border border-[var(--rm-border)] p-3">
                      <p className="text-[11px] text-[var(--rm-ink-muted)]">Espèces attendues</p>
                      <p className="mt-0.5 text-base font-extrabold text-[#2E8A73] dark:text-[#56C0A6] tabular-nums">
                        {formatFcfa(openSession.expectedCashXof)}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-[var(--rm-border)] p-3 space-y-1.5">
                    <p className="font-bold text-[var(--rm-ink)] mb-1">
                      Encaissements du shift ({openSession.paymentsCount})
                    </p>
                    {PAYMENT_METHODS.map((m) => (
                      <div key={m.id} className="flex justify-between tabular-nums">
                        <span className="text-[var(--rm-ink-muted)]">{m.label}</span>
                        <span className="font-bold text-[var(--rm-ink)]">
                          {formatFcfa(openSession.paymentsByMethod[m.id] || 0)}
                        </span>
                      </div>
                    ))}
                    <div className="flex justify-between pt-1.5 border-t border-[var(--rm-border)] font-extrabold tabular-nums">
                      <span>Total tous modes</span>
                      <span className="text-[#1F6F5C] dark:text-[#56C0A6]">
                        {formatFcfa(openSession.totalCollectedXof)}
                      </span>
                    </div>
                  </div>

                  {canManageCash ? (
                    <>
                      <div>
                        <label className="block font-semibold text-[var(--rm-ink)] mb-1">
                          Espèces comptées en caisse (FCFA)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={1}
                          onKeyDown={preventDecimalKeyDown}
                          value={countedCashXof}
                          onChange={(e) =>
                            setCountedCashXof(parseIntInput(e.target.value, 0, 0, 500_000_000))
                          }
                          className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2 text-sm font-extrabold text-[var(--rm-ink)] tabular-nums"
                        />
                        <p
                          className={`mt-1 text-[11px] font-bold tabular-nums ${
                            shiftVariancePreview === 0
                              ? 'text-emerald-600'
                              : 'text-[#1F6F5C] dark:text-[#56C0A6]'
                          }`}
                        >
                          Écart constaté : {formatFcfa(shiftVariancePreview)}
                        </p>
                      </div>
                      <input
                        type="text"
                        value={shiftNotes}
                        onChange={(e) => setShiftNotes(e.target.value)}
                        placeholder="Note de clôture (optionnel)"
                        className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2 text-[var(--rm-ink)]"
                      />
                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full rounded-xl bg-[#1F6F5C] py-2.5 font-bold text-white hover:bg-[#185849] disabled:opacity-50 cursor-pointer"
                      >
                        {busy ? 'Clôture…' : 'Clôturer la caisse réception'}
                      </button>
                    </>
                  ) : (
                    <p className="text-[11px] text-[var(--rm-ink-muted)]">
                      La clôture de caisse nécessite le droit de gestion financière.
                    </p>
                  )}
                </form>
              ) : canManageCash ? (
                <form onSubmit={handleOpenCashSession} className="space-y-4">
                  <p className="text-[var(--rm-ink-muted)]">
                    Ouvrez un shift de caisse réception isolé de la caisse restaurant pour suivre
                    les espèces attendues et les écarts.
                  </p>
                  <div>
                    <label className="block font-semibold text-[var(--rm-ink)] mb-1">
                      Fond de caisse initial (FCFA)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      onKeyDown={preventDecimalKeyDown}
                      value={openingFloatXof}
                      onChange={(e) =>
                        setOpeningFloatXof(parseIntInput(e.target.value, 0, 0, 500_000_000))
                      }
                      className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2 text-sm font-extrabold text-[var(--rm-ink)] tabular-nums"
                    />
                  </div>
                  <input
                    type="text"
                    value={shiftNotes}
                    onChange={(e) => setShiftNotes(e.target.value)}
                    placeholder="Note d’ouverture (optionnel)"
                    className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2 text-[var(--rm-ink)]"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-xl bg-[#2E8A73] py-2.5 font-bold text-white hover:bg-[#23725E] disabled:opacity-50 cursor-pointer"
                  >
                    {busy ? 'Ouverture…' : 'Ouvrir la caisse réception'}
                  </button>
                </form>
              ) : (
                <p className="text-[var(--rm-ink-muted)] py-4 text-center">
                  Aucune caisse réception ouverte. Demandez à un manager d’ouvrir le shift.
                </p>
              )}

              {(workspace?.recentClosedSessions || []).length > 0 && (
                <div className="pt-3 border-t border-[var(--rm-border)] space-y-1.5">
                  <p className="font-bold text-[var(--rm-ink)]">Dernières clôtures</p>
                  {workspace!.recentClosedSessions.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between text-[11px] bg-[var(--rm-surface-soft)] rounded-lg px-2.5 py-1.5 tabular-nums"
                    >
                      <span className="text-[var(--rm-ink-muted)]">
                        {formatShortDateFr(s.closedAt || s.openedAt)} · Compté{' '}
                        {formatFcfa(s.countedCashXof || 0)}
                      </span>
                      <span
                        className={`font-bold ${
                          s.varianceXof === 0 ? 'text-emerald-600' : 'text-[#1F6F5C] dark:text-[#56C0A6]'
                        }`}
                      >
                        Écart {formatFcfa(s.varianceXof)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {invoiceStayId && (
        <HotelInvoiceModal
          stayId={invoiceStayId}
          onClose={() => setInvoiceStayId(null)}
        />
      )}

      {messageStay && (
        <HotelStayMessagesModal
          stay={messageStay}
          onClose={() => setMessageStay(null)}
        />
      )}

      {pendingChargeOrder && selectedStay && (
        <div
          className="fixed inset-0 z-50 bg-[#0F1413]/70 flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
          aria-label="Signature client pour imputation chambre"
        >
          <div className="w-full max-w-md rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#2E8A73] dark:text-[#56C0A6]">
                  Validation sur folio — Ch. {selectedStay.roomNumber}
                </p>
                <h3 className="text-base font-bold text-[var(--rm-ink)] mt-0.5">
                  Imputer {pendingChargeOrder.orderNumber}
                </h3>
                <p className="text-xs text-[var(--rm-ink-muted)] mt-0.5 tabular-nums">
                  Montant : <strong className="text-[var(--rm-ink)]">{formatFcfa(pendingChargeOrder.remainingXof)}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPendingChargeOrder(null);
                  setChargeSignatureUrl(null);
                }}
                aria-label="Fermer"
                className="p-1.5 rounded-lg text-[var(--rm-ink-muted)] hover:bg-[var(--rm-surface-soft)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-[var(--rm-ink)]">Nom du client signataire</span>
              <input
                type="text"
                value={chargeSignerName}
                onChange={(e) => setChargeSignerName(e.target.value)}
                className="w-full rounded-lg border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2 text-sm text-[var(--rm-ink)]"
              />
            </label>

            <SignaturePad
              onChange={setChargeSignatureUrl}
              disabled={busy}
              label={`Signature client — Bon pour accord ${formatFcfa(pendingChargeOrder.remainingXof)}`}
            />

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setPendingChargeOrder(null);
                  setChargeSignatureUrl(null);
                }}
                className="flex-1 rounded-xl border border-[var(--rm-border)] px-3 py-2.5 text-xs font-bold text-[var(--rm-ink)] cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={busy || !chargeSignatureUrl || chargeSignerName.trim().length < 2}
                onClick={() => void handleChargeRestaurantOrder()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2E8A73] hover:bg-[#23725E] px-3 py-2.5 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
              >
                <PenLine className="w-3.5 h-3.5" />
                <span>{busy ? 'Imputation…' : 'Valider & Imputer'}</span>
              </button>
            </div>
          </div>
        </div>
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
