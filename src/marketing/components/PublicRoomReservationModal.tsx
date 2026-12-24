import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BedDouble,
  Calendar,
  CheckCircle2,
  ExternalLink,
  MapPin,
  Search,
  ShieldCheck,
  Star,
  Tag,
  Users,
  X,
} from 'lucide-react';
import {
  HOTEL_BOARD_PLAN_LABELS,
  type HotelBoardPlan,
  type HotelPriceQuote,
} from '../../shared/hotel';
import { getCsrfCookieToken } from '../../services/api';
import {
  formatFcfa,
  parseIntInput,
  preventDecimalKeyDown,
} from '../../utils/format';

async function fetchWithCsrf(url: string, init: RequestInit): Promise<Response> {
  const buildHeaders = (csrfToken: string | null): HeadersInit => ({
    ...(init.headers as Record<string, string> | undefined),
    'X-CSRF-Token': csrfToken || '',
  });
  const csrfBefore = getCsrfCookieToken();
  const res = await fetch(url, {
    ...init,
    credentials: 'include',
    headers: buildHeaders(csrfBefore),
  });
  if (res.status === 403 && !csrfBefore) {
    const bootstrapped = getCsrfCookieToken();
    if (bootstrapped) {
      return fetch(url, {
        ...init,
        credentials: 'include',
        headers: buildHeaders(bootstrapped),
      });
    }
  }
  return res;
}

interface PublicHotelProperty {
  restaurantId: string;
  slug: string;
  hotelName: string;
  city: string;
  address: string;
  phone: string;
  starRating: number;
  defaultCheckInTime: string;
  defaultCheckOutTime: string;
  cancellationPolicy: string;
  cityTaxPerNightXof: number;
  roomTypesCount: number;
  totalRooms: number;
  minRateXof: number;
  roomTypeNames: string[];
}

interface PublicRoomType {
  id: string;
  name: string;
  code: string;
  description: string;
  baseRateXof: number;
  capacityAdults: number;
  capacityChildren: number;
  amenities: string[];
  totalRooms: number;
  availableRooms?: number;
}

interface PublicHotelDetail {
  restaurantId: string;
  slug: string;
  hotelName: string;
  city: string;
  phone: string;
  email: string;
  address: string;
  starRating: number;
  defaultCheckInTime: string;
  defaultCheckOutTime: string;
  cancellationPolicy: string;
  cityTaxPerNightXof: number;
  roomTypes: PublicRoomType[];
}

interface RoomBookingReceipt {
  id: string;
  reference: string;
  roomNumber: string;
  roomTypeName?: string;
  checkInDate: string;
  checkOutDate: string;
  nightsCount: number;
  totalXof: number;
  cityTaxTotalXof: number;
  discountXof?: number;
  hotelName: string;
  slug?: string;
}

interface PublicRoomReservationModalProps {
  open: boolean;
  onClose: () => void;
}

function addDaysIso(base: Date, days: number): string {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function PublicRoomReservationModal({
  open,
  onClose,
}: PublicRoomReservationModalProps) {
  const todayIso = useMemo(() => todayIsoDate(), []);
  const [properties, setProperties] = useState<PublicHotelProperty[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSlug, setSelectedSlug] = useState('');

  const [detail, setDetail] = useState<PublicHotelDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState('');

  const [checkInDate, setCheckInDate] = useState(() => addDaysIso(new Date(), 1));
  const [checkOutDate, setCheckOutDate] = useState(() => addDaysIso(new Date(), 3));
  const [selectedRoomTypeId, setSelectedRoomTypeId] = useState('');
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [boardPlan, setBoardPlan] = useState<HotelBoardPlan>('RO');
  const [promoCode, setPromoCode] = useState('');

  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [acceptedPolicy, setAcceptedPolicy] = useState(false);

  const [quote, setQuote] = useState<HotelPriceQuote | null>(null);
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [receipt, setReceipt] = useState<RoomBookingReceipt | null>(null);

  const loadProperties = useCallback(async () => {
    setLoadingList(true);
    setListError('');
    try {
      const res = await fetch('/api/public/hotel/properties');
      const json = (await res.json().catch(() => ({}))) as {
        properties?: PublicHotelProperty[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || 'Impossible de charger les hôtels partenaires.');
      }
      const list = json.properties || [];
      setProperties(list);
      setSelectedSlug((prev) =>
        prev && list.some((p) => p.slug === prev) ? prev : list[0]?.slug || '',
      );
    } catch (err) {
      setListError(
        err instanceof Error
          ? err.message
          : 'Erreur réseau lors du chargement des hôtels.',
      );
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void loadProperties();
  }, [open, loadProperties]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const loadHotelDetail = useCallback(async () => {
    if (!selectedSlug) {
      setDetail(null);
      return;
    }
    setLoadingDetail(true);
    setDetailError('');
    try {
      const qs = new URLSearchParams();
      if (checkInDate && checkOutDate && checkOutDate > checkInDate) {
        qs.set('checkInDate', checkInDate);
        qs.set('checkOutDate', checkOutDate);
      }
      const queryStr = qs.toString();
      const res = await fetch(
        `/api/public/hotel/${encodeURIComponent(selectedSlug)}${queryStr ? `?${queryStr}` : ''}`,
      );
      const json = (await res.json().catch(() => ({}))) as {
        hotel?: PublicHotelDetail;
        error?: string;
      };
      if (!res.ok || !json.hotel) {
        throw new Error(json.error || 'Impossible de charger les chambres.');
      }
      const hotelData = json.hotel;
      setDetail(hotelData);
      setSelectedRoomTypeId((prev) => {
        const stillValid = hotelData.roomTypes.find(
          (rt) => rt.id === prev && (rt.availableRooms ?? rt.totalRooms) > 0,
        );
        if (stillValid) return prev;
        const firstAvailable = hotelData.roomTypes.find(
          (rt) => (rt.availableRooms ?? rt.totalRooms) > 0,
        );
        return firstAvailable?.id || hotelData.roomTypes[0]?.id || '';
      });
    } catch (err) {
      setDetailError(
        err instanceof Error ? err.message : 'Erreur lors du chargement des disponibilités.',
      );
    } finally {
      setLoadingDetail(false);
    }
  }, [selectedSlug, checkInDate, checkOutDate]);

  useEffect(() => {
    if (!open || !selectedSlug) return;
    void loadHotelDetail();
  }, [open, selectedSlug, loadHotelDetail]);

  const loadQuote = useCallback(async () => {
    if (
      !selectedSlug ||
      !selectedRoomTypeId ||
      !checkInDate ||
      !checkOutDate ||
      checkOutDate <= checkInDate
    ) {
      setQuote(null);
      return;
    }
    setLoadingQuote(true);
    try {
      const qs = new URLSearchParams({
        roomTypeId: selectedRoomTypeId,
        checkInDate,
        checkOutDate,
      });
      if (promoCode.trim()) qs.set('promoCode', promoCode.trim().toUpperCase());
      const res = await fetch(
        `/api/public/hotel/${encodeURIComponent(selectedSlug)}/quote?${qs.toString()}`,
      );
      if (!res.ok) {
        setQuote(null);
        return;
      }
      const json = (await res.json().catch(() => ({}))) as {
        quote?: HotelPriceQuote;
      };
      setQuote(json.quote || null);
    } catch {
      setQuote(null);
    } finally {
      setLoadingQuote(false);
    }
  }, [selectedSlug, selectedRoomTypeId, checkInDate, checkOutDate, promoCode]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => void loadQuote(), 220);
    return () => window.clearTimeout(timer);
  }, [open, loadQuote]);

  const filteredProperties = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return properties;
    return properties.filter(
      (p) =>
        p.hotelName.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q) ||
        p.address.toLowerCase().includes(q),
    );
  }, [properties, searchQuery]);

  const selectedRoomType = useMemo(
    () => detail?.roomTypes.find((rt) => rt.id === selectedRoomTypeId) || null,
    [detail, selectedRoomTypeId],
  );

  const dateRangeValid =
    Boolean(checkInDate && checkOutDate) &&
    checkInDate >= todayIso &&
    checkOutDate > checkInDate;

  const selectedRoomAvailable = selectedRoomType
    ? (selectedRoomType.availableRooms ?? selectedRoomType.totalRooms) > 0
    : false;

  const handleSelectProperty = (slug: string) => {
    setSelectedSlug(slug);
    setSelectedRoomTypeId('');
    setAcceptedPolicy(false);
    setSubmitError('');
    setQuote(null);
  };

  const handleResetAndClose = () => {
    setReceipt(null);
    setSubmitError('');
    onClose();
  };

  const handleStartNew = () => {
    setReceipt(null);
    setSubmitError('');
    setAcceptedPolicy(false);
    setNotes('');
    setPromoCode('');
    setCheckInDate(addDaysIso(new Date(), 1));
    setCheckOutDate(addDaysIso(new Date(), 3));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    if (!detail || !selectedSlug) {
      setSubmitError('Veuillez d’abord choisir un hôtel dans la liste.');
      return;
    }
    if (!dateRangeValid) {
      setSubmitError(
        'Vérifiez vos dates : arrivée à partir d’aujourd’hui et départ postérieur à l’arrivée.',
      );
      return;
    }
    if (!selectedRoomTypeId || !selectedRoomType) {
      setSubmitError('Veuillez sélectionner une catégorie de chambre.');
      return;
    }
    if (!selectedRoomAvailable) {
      setSubmitError(
        'Cette catégorie est complète sur les dates choisies. Veuillez en sélectionner une autre.',
      );
      return;
    }
    if (guestName.trim().length < 2) {
      setSubmitError('Veuillez saisir votre nom complet.');
      return;
    }
    if (guestPhone.replace(/[^\d]/g, '').length < 6) {
      setSubmitError('Veuillez saisir un numéro de téléphone / WhatsApp valide.');
      return;
    }
    if (guestEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail.trim())) {
      setSubmitError('Veuillez saisir une adresse e-mail valide.');
      return;
    }
    if (!acceptedPolicy) {
      setSubmitError('Veuillez accepter les conditions de séjour pour confirmer.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetchWithCsrf(
        `/api/public/hotel/${encodeURIComponent(selectedSlug)}/book`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            roomTypeId: selectedRoomTypeId,
            guestName: guestName.trim(),
            guestPhone: guestPhone.trim(),
            guestEmail: guestEmail.trim(),
            adults,
            children,
            checkInDate,
            checkOutDate,
            boardPlan,
            promoCode: promoCode.trim().toUpperCase(),
            notes: notes.trim(),
          }),
        },
      );
      const json = (await res.json().catch(() => ({}))) as {
        booking?: RoomBookingReceipt;
        error?: string;
      };
      if (!res.ok || !json.booking) {
        throw new Error(
          json.error || 'Impossible d’enregistrer votre réservation de chambre.',
        );
      }
      setReceipt(json.booking);
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Erreur réseau lors de la réservation.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#1D2623]/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="public-room-reservation-title"
      data-testid="public-room-reservation-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleResetAndClose();
      }}
    >
      <div className="w-full max-w-5xl max-h-[92vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 sm:px-7 py-4 border-b border-slate-200 bg-[#1D2623] text-white flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#2E8A73] text-[#111926] flex items-center justify-center shrink-0">
              <BedDouble className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="public-room-reservation-title"
                className="text-base sm:text-lg font-bold tracking-tight truncate"
              >
                Réserver une chambre dans un hôtel partenaire
              </h2>
              <p className="text-xs text-slate-300 truncate">
                Disponibilités en temps réel, tarif calculé en FCFA et confirmation immédiate.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleResetAndClose}
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            aria-label="Fermer la fenêtre de réservation de chambre"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-7 bg-[#F5F5F1]">
          {receipt ? (
            <div
              className="max-w-2xl mx-auto bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6"
              data-testid="public-room-reservation-receipt"
            >
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-xl bg-[#2E8A73]/15 text-[#1B5B4B] flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#1B5B4B]">
                    Séjour réservé
                  </p>
                  <h3 className="text-xl font-extrabold text-[#1D2623] mt-0.5">
                    Merci {guestName}, votre chambre est réservée !
                  </h3>
                  <p className="text-xs text-[#5B6662] mt-1 font-mono tabular-nums">
                    Référence : {receipt.reference}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-[#F5F5F1] border border-slate-200 text-sm">
                <div>
                  <p className="text-xs font-semibold text-[#5B6662]">
                    Établissement & chambre
                  </p>
                  <p className="font-bold text-[#1D2623] mt-0.5">
                    {receipt.hotelName}
                  </p>
                  <p className="text-xs text-[#1D2623] mt-0.5">
                    {receipt.roomTypeName ? `${receipt.roomTypeName} · ` : ''}
                    Chambre {receipt.roomNumber}
                  </p>
                  {detail?.address && (
                    <p className="text-xs text-[#5B6662] mt-0.5">
                      {detail.address}
                      {detail.city ? `, ${detail.city}` : ''}
                    </p>
                  )}
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#5B6662]">
                    Dates du séjour
                  </p>
                  <p className="font-bold text-[#1D2623] mt-0.5 tabular-nums">
                    {receipt.checkInDate} → {receipt.checkOutDate}
                  </p>
                  <p className="text-xs text-[#1D2623] mt-0.5 tabular-nums">
                    {receipt.nightsCount} nuit{receipt.nightsCount > 1 ? 's' : ''} ·{' '}
                    {HOTEL_BOARD_PLAN_LABELS[boardPlan]}
                  </p>
                  <p className="text-xs text-[#5B6662] mt-0.5">
                    Check-in {detail?.defaultCheckInTime || '14:00'} · Check-out{' '}
                    {detail?.defaultCheckOutTime || '12:00'}
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-[#2E8A73]/30 bg-[#2E8A73]/5">
                <div>
                  <p className="text-xs font-semibold text-[#1D2623]">
                    Total estimé du séjour (règlement à l’arrivée)
                  </p>
                  <p className="text-xs text-[#5B6662] tabular-nums">
                    {receipt.discountXof && receipt.discountXof > 0
                      ? `Remise appliquée : -${formatFcfa(receipt.discountXof)} · `
                      : ''}
                    {receipt.cityTaxTotalXof > 0
                      ? `Inclut ${formatFcfa(receipt.cityTaxTotalXof)} de taxe de séjour`
                      : 'Taxe de séjour non applicable'}
                  </p>
                </div>
                <p className="text-lg font-extrabold text-[#1B5B4B] tabular-nums">
                  {formatFcfa(receipt.totalXof)}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                {receipt.slug || selectedSlug ? (
                  <Link
                    to={`/hotel/${encodeURIComponent(receipt.slug || selectedSlug)}`}
                    onClick={handleResetAndClose}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D2623] hover:text-[#1F6F5C] transition-colors"
                  >
                    <span>Ouvrir la page dédiée de l’hôtel</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                ) : (
                  <span />
                )}
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleStartNew}
                    className="px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#1D2623] text-xs font-semibold cursor-pointer"
                  >
                    Nouvelle réservation
                  </button>
                  <button
                    type="button"
                    onClick={handleResetAndClose}
                    className="px-5 py-2.5 rounded-lg bg-[#1F6F5C] hover:bg-[#185849] text-white text-xs font-semibold cursor-pointer"
                  >
                    Fermer
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left Column: Hotel Picker + Room Types */}
              <div className="lg:col-span-5 flex flex-col gap-3">
                <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#1D2623] flex items-center gap-2">
                      <BedDouble className="w-4 h-4 text-[#1B5B4B]" />
                      <span>1. Choisissez votre hôtel</span>
                    </h3>
                    <span className="text-xs text-[#5B6662] tabular-nums">
                      {filteredProperties.length} disponible
                      {filteredProperties.length > 1 ? 's' : ''}
                    </span>
                  </div>

                  {properties.length > 1 && (
                    <div className="relative">
                      <Search className="w-4 h-4 text-[#5B6662] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Rechercher par nom ou ville..."
                        className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-xs text-[#1D2623] placeholder:text-slate-400 focus:outline-none focus:border-[#1B5B4B]"
                      />
                    </div>
                  )}

                  {loadingList ? (
                    <p className="text-xs text-[#5B6662] py-3">
                      Chargement des hôtels partenaires…
                    </p>
                  ) : listError ? (
                    <div className="text-xs text-red-700 space-y-2 py-2">
                      <p>{listError}</p>
                      <button
                        type="button"
                        onClick={() => void loadProperties()}
                        className="font-semibold underline cursor-pointer"
                      >
                        Réessayer
                      </button>
                    </div>
                  ) : filteredProperties.length === 0 ? (
                    <p className="text-xs text-[#5B6662] py-3">
                      Aucun hôtel-restaurant ouvert à la réservation en ligne actuellement.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-44 overflow-y-auto pr-0.5">
                      {filteredProperties.map((p) => {
                        const active = p.slug === selectedSlug;
                        return (
                          <button
                            key={p.restaurantId}
                            type="button"
                            onClick={() => handleSelectProperty(p.slug)}
                            data-testid={`room-reservation-hotel-${p.slug}`}
                            className={`w-full text-left rounded-xl border p-3.5 transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#F5F5F1] border-[#1B5B4B] ring-1 ring-[#1B5B4B]/25'
                                : 'bg-white border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-[#1D2623] truncate">
                                  {p.hotelName}
                                </p>
                                <p className="text-xs text-[#5B6662] mt-0.5 flex items-center gap-1">
                                  <MapPin className="w-3 h-3 shrink-0 text-[#1F6F5C]" />
                                  <span className="truncate">
                                    {p.city}
                                    {p.address ? ` · ${p.address}` : ''}
                                  </span>
                                </p>
                              </div>
                              <div className="text-right shrink-0">
                                <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#5B6662]">
                                  À partir de
                                </span>
                                <span className="text-sm font-extrabold text-[#1D2623] tabular-nums">
                                  {formatFcfa(p.minRateXof)}
                                </span>
                              </div>
                            </div>
                            <p className="mt-2 text-[11px] text-[#5B6662] flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                              <span className="inline-flex items-center gap-0.5 text-[#185849] font-semibold">
                                <Star className="w-3 h-3 fill-[#1F6F5C] text-[#1F6F5C]" />
                                {p.starRating || 3}★
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>
                                {p.totalRooms} chambre{p.totalRooms > 1 ? 's' : ''}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>
                                {p.roomTypesCount} catégorie{p.roomTypesCount > 1 ? 's' : ''}
                              </span>
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Room Type Selection */}
                <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#1D2623]">
                      2. Choisissez votre catégorie
                    </h3>
                    {detail && (
                      <Link
                        to={`/hotel/${encodeURIComponent(detail.slug)}`}
                        onClick={handleResetAndClose}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1B5B4B] hover:underline whitespace-nowrap"
                      >
                        <span>Page dédiée</span>
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    )}
                  </div>

                  {loadingDetail ? (
                    <p className="text-xs text-[#5B6662] py-4">
                      Vérification des disponibilités…
                    </p>
                  ) : detailError ? (
                    <p className="text-xs text-red-700 py-2">{detailError}</p>
                  ) : !detail || detail.roomTypes.length === 0 ? (
                    <p className="text-xs text-[#5B6662] py-4">
                      Sélectionnez un établissement pour voir ses chambres.
                    </p>
                  ) : (
                    <div className="space-y-2.5 max-h-[36vh] overflow-y-auto pr-0.5">
                      {detail.roomTypes.map((rt) => {
                        const avail = rt.availableRooms ?? rt.totalRooms;
                        const soldOut = dateRangeValid && avail === 0;
                        const active = selectedRoomTypeId === rt.id;
                        return (
                          <button
                            key={rt.id}
                            type="button"
                            disabled={soldOut}
                            onClick={() => {
                              setSelectedRoomTypeId(rt.id);
                              setSubmitError('');
                            }}
                            data-testid={`room-type-${rt.code || rt.id}`}
                            className={`w-full text-left rounded-xl border p-3.5 transition-colors ${
                              soldOut
                                ? 'bg-slate-50 border-slate-200 opacity-60 cursor-not-allowed'
                                : active
                                  ? 'bg-white border-[#1F6F5C] ring-2 ring-[#1F6F5C]/20 cursor-pointer'
                                  : 'bg-white border-slate-200 hover:border-slate-300 cursor-pointer'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-[#1D2623]">
                                  {rt.name}
                                </p>
                                {rt.description && (
                                  <p className="text-[11px] text-[#5B6662] mt-0.5 line-clamp-2">
                                    {rt.description}
                                  </p>
                                )}
                              </div>
                              <div className="text-right shrink-0">
                                <p className="text-sm font-extrabold text-[#1D2623] tabular-nums">
                                  {formatFcfa(rt.baseRateXof)}
                                </p>
                                <p className="text-[10px] text-[#5B6662]">/ nuit</p>
                              </div>
                            </div>
                            <div className="mt-2 pt-2 border-t border-slate-100 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[#5B6662] tabular-nums">
                              <span className="inline-flex items-center gap-1">
                                <Users className="w-3 h-3" />
                                {rt.capacityAdults} ad.
                                {rt.capacityChildren > 0 ? ` + ${rt.capacityChildren} enf.` : ''}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span
                                className={
                                  soldOut
                                    ? 'font-semibold text-red-700'
                                    : 'font-semibold text-[#1B5B4B]'
                                }
                              >
                                {soldOut
                                  ? 'Complet sur ces dates'
                                  : `${avail} libre${avail > 1 ? 's' : ''}`}
                              </span>
                              {rt.amenities.length > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="truncate max-w-[200px]">
                                    {rt.amenities.slice(0, 3).join(', ')}
                                  </span>
                                </>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column: Dates, Options, Guest Form & Quote */}
              <form
                onSubmit={handleSubmit}
                className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <h3 className="text-sm font-bold text-[#1D2623] flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-[#1F6F5C]" />
                      <span>3. Dates, voyageurs & coordonnées</span>
                    </h3>
                    <p className="text-xs text-[#5B6662] mt-0.5">
                      {detail
                        ? `${detail.hotelName}${selectedRoomType ? ` · ${selectedRoomType.name}` : ''}`
                        : 'Sélectionnez un établissement à gauche'}
                    </p>
                  </div>
                  {quote && (
                    <div className="text-right">
                      <p className="text-[11px] text-[#5B6662] tabular-nums">
                        {quote.nightsCount} nuit{quote.nightsCount > 1 ? 's' : ''} estimées
                      </p>
                      <p className="text-base font-extrabold text-[#1F6F5C] tabular-nums">
                        {formatFcfa(quote.totalXof)}
                      </p>
                    </div>
                  )}
                </div>

                {/* Dates & Occupancy */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#1D2623] mb-1">
                      Arrivée *
                    </label>
                    <input
                      type="date"
                      required
                      min={todayIso}
                      value={checkInDate}
                      onChange={(e) => {
                        const next = e.target.value;
                        setCheckInDate(next);
                        if (next && checkOutDate <= next) {
                          const d = new Date(`${next}T00:00:00`);
                          if (!Number.isNaN(d.getTime())) {
                            setCheckOutDate(addDaysIso(d, 1));
                          }
                        }
                      }}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm text-[#1D2623] tabular-nums focus:outline-none focus:border-[#1F6F5C]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#1D2623] mb-1">
                      Départ *
                    </label>
                    <input
                      type="date"
                      required
                      min={checkInDate || todayIso}
                      value={checkOutDate}
                      onChange={(e) => setCheckOutDate(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm text-[#1D2623] tabular-nums focus:outline-none focus:border-[#1F6F5C]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#1D2623] mb-1">
                      Adultes *
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      step={1}
                      min={1}
                      max={20}
                      required
                      value={adults}
                      onKeyDown={(e) => preventDecimalKeyDown(e)}
                      onChange={(e) => setAdults(parseIntInput(e.target.value, 1, 1, 20))}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-sm text-[#1D2623] tabular-nums focus:outline-none focus:border-[#1F6F5C]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#1D2623] mb-1">
                      Enfants
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      step={1}
                      min={0}
                      max={20}
                      value={children}
                      onKeyDown={(e) => preventDecimalKeyDown(e)}
                      onChange={(e) => setChildren(parseIntInput(e.target.value, 0, 0, 20))}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-sm text-[#1D2623] tabular-nums focus:outline-none focus:border-[#1F6F5C]"
                    />
                  </div>
                </div>

                {/* Board plan & Promo code */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#1D2623] mb-1">
                      Formule / Pension
                    </label>
                    <select
                      value={boardPlan}
                      onChange={(e) => setBoardPlan(e.target.value as HotelBoardPlan)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm text-[#1D2623] focus:outline-none focus:border-[#1F6F5C]"
                    >
                      {(Object.entries(HOTEL_BOARD_PLAN_LABELS) as Array<[HotelBoardPlan, string]>).map(
                        ([key, label]) => (
                          <option key={key} value={key}>
                            {label}
                          </option>
                        ),
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="flex items-center gap-1 text-xs font-semibold text-[#1D2623] mb-1">
                      <Tag className="w-3.5 h-3.5 text-[#1F6F5C]" />
                      <span>Code promo (optionnel)</span>
                    </label>
                    <input
                      type="text"
                      value={promoCode}
                      onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                      placeholder="EX. BIENVENUE10"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono text-[#1D2623] focus:outline-none focus:border-[#1F6F5C]"
                    />
                  </div>
                </div>

                {/* Live Server Quote Breakdown */}
                {(quote || loadingQuote) && (
                  <div className="rounded-xl bg-[#F5F5F1] border border-slate-200 p-3.5 space-y-1.5 text-xs">
                    {loadingQuote && !quote ? (
                      <p className="text-[#5B6662]">Calcul du tarif en cours…</p>
                    ) : quote ? (
                      <>
                        <div className="flex justify-between gap-2">
                          <span className="text-[#526071] tabular-nums">
                            {quote.nightsCount} nuit{quote.nightsCount > 1 ? 's' : ''} ×{' '}
                            {formatFcfa(quote.avgNightlyRateXof)}
                          </span>
                          <span className="font-semibold text-[#1D2623] tabular-nums">
                            {formatFcfa(quote.subtotalXof)}
                          </span>
                        </div>
                        {quote.discountXof > 0 && (
                          <div className="flex justify-between gap-2 text-[#1B5B4B]">
                            <span>Remise / Promo</span>
                            <span className="font-semibold tabular-nums">
                              -{formatFcfa(quote.discountXof)}
                            </span>
                          </div>
                        )}
                        {quote.cityTaxTotalXof > 0 && (
                          <div className="flex justify-between gap-2 text-[#5B6662]">
                            <span>Taxe de séjour</span>
                            <span className="tabular-nums">
                              {formatFcfa(quote.cityTaxTotalXof)}
                            </span>
                          </div>
                        )}
                        <div className="flex justify-between gap-2 pt-1.5 border-t border-slate-200 text-sm font-extrabold text-[#1D2623]">
                          <span>Total estimé (payable à l’hôtel)</span>
                          <span className="tabular-nums">{formatFcfa(quote.totalXof)}</span>
                        </div>
                      </>
                    ) : null}
                  </div>
                )}

                {/* Guest Details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#1D2623] mb-1">
                      Nom complet *
                    </label>
                    <input
                      type="text"
                      required
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder="Ex: Kouadio Jean-Luc"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-[#1D2623] focus:outline-none focus:border-[#1F6F5C]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#1D2623] mb-1">
                      Téléphone / WhatsApp *
                    </label>
                    <input
                      type="tel"
                      required
                      value={guestPhone}
                      onChange={(e) => setGuestPhone(e.target.value)}
                      placeholder="+225 07 00 00 00 00"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-[#1D2623] focus:outline-none focus:border-[#1F6F5C]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#1D2623] mb-1">
                      Adresse e-mail (optionnel)
                    </label>
                    <input
                      type="email"
                      value={guestEmail}
                      onChange={(e) => setGuestEmail(e.target.value)}
                      placeholder="vous@exemple.ci"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-[#1D2623] focus:outline-none focus:border-[#1F6F5C]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#1D2623] mb-1">
                      Demandes particulières (optionnel)
                    </label>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Heure d’arrivée estimée, lit bébé, étage calme..."
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-[#1D2623] focus:outline-none focus:border-[#1F6F5C]"
                    />
                  </div>
                </div>

                {/* Cancellation / stay conditions */}
                {detail && (
                  <div className="rounded-xl border border-slate-200 bg-[#F5F5F1] p-3.5 space-y-2.5">
                    <div className="flex items-start gap-2.5">
                      <ShieldCheck className="w-4 h-4 text-[#1B5B4B] shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <p className="text-xs font-bold text-[#1D2623]">
                          Conditions de séjour · Check-in {detail.defaultCheckInTime} / Check-out{' '}
                          {detail.defaultCheckOutTime}
                        </p>
                        <p className="text-xs text-[#5B6662] leading-relaxed">
                          {detail.cancellationPolicy ||
                            'Règlement directement à la réception lors de votre arrivée. Merci de prévenir en cas de modification ou d’annulation.'}
                        </p>
                      </div>
                    </div>
                    <label className="flex items-start gap-2.5 text-xs text-[#1D2623] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={acceptedPolicy}
                        onChange={(e) => setAcceptedPolicy(e.target.checked)}
                        className="mt-0.5"
                      />
                      <span>
                        J’accepte les conditions de réservation de{' '}
                        <strong>{detail.hotelName}</strong>.
                      </span>
                    </label>
                  </div>
                )}

                {submitError && (
                  <div
                    role="alert"
                    className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700"
                  >
                    {submitError}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={handleResetAndClose}
                    className="px-4 py-2.5 rounded-lg border border-slate-300 text-xs font-semibold text-[#5B6662] hover:text-[#1D2623] cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || !detail || !selectedRoomTypeId || !selectedRoomAvailable}
                    data-testid="submit-public-room-reservation-btn"
                    className="px-6 py-2.5 rounded-lg bg-[#1F6F5C] hover:bg-[#185849] disabled:opacity-50 text-white text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap tabular-nums"
                  >
                    {submitting
                      ? 'Confirmation en cours…'
                      : quote
                        ? `Confirmer (${formatFcfa(quote.totalXof)})`
                        : 'Confirmer la réservation'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
