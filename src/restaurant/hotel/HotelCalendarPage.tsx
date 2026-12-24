import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { RestaurantLayout } from '../RestaurantLayout';
import { useToast } from '../../components/Toast';
import { apiFetch } from '../../services/api';
import { formatFcfa } from '../../utils/format';
import {
  HOTEL_BOARD_PLAN_SHORT,
  HOTEL_STAY_STATUS_LABELS,
  type HotelRoom,
  type HotelStay,
} from '../../shared/hotel';
import { addDaysIsoDate, formatShortDateFr, todayIsoDate } from './hotelUi';

const DAYS_VISIBLE = 14;

export function HotelCalendarPage() {
  const navigate = useNavigate();
  const { notify } = useToast();

  const [startDate, setStartDate] = useState(addDaysIsoDate(todayIsoDate(), -2));
  const [rooms, setRooms] = useState<HotelRoom[]>([]);
  const [stays, setStays] = useState<HotelStay[]>([]);
  const [loading, setLoading] = useState(true);

  const days = useMemo(
    () => Array.from({ length: DAYS_VISIBLE }, (_, i) => addDaysIsoDate(startDate, i)),
    [startDate],
  );
  const endDate = days[days.length - 1];
  const today = todayIsoDate();

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const [roomsRes, staysRes] = await Promise.all([
        apiFetch<{ rooms: HotelRoom[] }>('/api/restaurant/hotel/rooms'),
        apiFetch<{ stays: HotelStay[] }>(
          `/api/restaurant/hotel/stays?from=${startDate}&to=${addDaysIsoDate(endDate, 1)}`,
        ),
      ]);
      setRooms(roomsRes.rooms || []);
      setStays(
        (staysRes.stays || []).filter(
          (s) => s.status === 'RESERVED' || s.status === 'CHECKED_IN' || s.status === 'CHECKED_OUT',
        ),
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur chargement planning.', 'error');
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, notify]);

  useEffect(() => {
    void load();
  }, [load]);

  const stayForCell = (roomId: string, day: string): HotelStay | undefined =>
    stays.find(
      (s) => s.roomId === roomId && s.checkInDate <= day && s.checkOutDate > day,
    );

  const barStyle = (stay: HotelStay) => {
    if (stay.status === 'CHECKED_IN') {
      return 'bg-[#2E8A73] text-white border-[#23725E]';
    }
    if (stay.status === 'RESERVED') {
      return 'bg-sky-500 text-white border-sky-600';
    }
    return 'bg-slate-400 text-white border-slate-500';
  };

  const weekdayShort = (iso: string) => {
    const dt = new Date(`${iso}T00:00:00Z`);
    return dt.toLocaleDateString('fr-FR', { weekday: 'short', timeZone: 'UTC' }).slice(0, 3);
  };

  return (
    <RestaurantLayout
      title="Planning visuel"
      actions={
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center p-0.5 rounded-lg border border-[var(--rm-border)] bg-[var(--rm-canvas)] no-print">
            <Link
              to="/app/hotel/stays"
              className="px-2.5 py-1 rounded-md text-xs font-medium text-[var(--rm-ink-muted)] hover:text-[var(--rm-ink)] transition-colors"
            >
              Séjours
            </Link>
            <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-[var(--rm-surface)] text-[var(--rm-accent)] shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
              Planning
            </span>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface)] px-3 py-2 text-xs font-bold text-[var(--rm-ink)]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Actualiser</span>
          </button>
          <Link
            to="/app/hotel/stays?new=1"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2E8A73] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#23725E]"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Réserver</span>
          </Link>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] px-4 py-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setStartDate(addDaysIsoDate(startDate, -7))}
              className="rounded-lg border border-[var(--rm-border)] p-1.5 text-[var(--rm-ink)] hover:bg-[var(--rm-surface-muted)]"
              aria-label="Semaine précédente"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setStartDate(addDaysIsoDate(todayIsoDate(), -2))}
              className="rounded-lg border border-[var(--rm-border)] px-3 py-1.5 text-xs font-bold text-[var(--rm-ink)] hover:bg-[var(--rm-surface-muted)]"
            >
              Aujourd’hui
            </button>
            <button
              type="button"
              onClick={() => setStartDate(addDaysIsoDate(startDate, 7))}
              className="rounded-lg border border-[var(--rm-border)] p-1.5 text-[var(--rm-ink)] hover:bg-[var(--rm-surface-muted)]"
              aria-label="Semaine suivante"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <span className="ml-2 text-xs font-bold text-[var(--rm-ink)]">
              {formatShortDateFr(startDate)} → {formatShortDateFr(endDate)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-[var(--rm-ink-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#2E8A73]" />
              En séjour
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-sky-500" />
              Réservée
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-slate-400" />
              Clôturée
            </span>
          </div>
        </div>

        {/* Tape chart grid */}
        <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] overflow-x-auto">
          <table className="w-full min-w-[960px] border-collapse text-xs">
            <thead>
              <tr className="bg-[var(--rm-surface-muted)] border-b border-[var(--rm-border)]">
                <th className="sticky left-0 z-10 bg-[var(--rm-surface-muted)] px-3 py-2.5 text-left font-extrabold text-[var(--rm-ink)] border-r border-[var(--rm-border)] w-44">
                  Chambre
                </th>
                {days.map((d) => {
                  const isToday = d === today;
                  return (
                    <th
                      key={d}
                      className={`px-1 py-2 text-center font-bold border-r border-[var(--rm-border)]/60 ${
                        isToday
                          ? 'bg-[#2E8A73]/15 text-[#1B5B4B] dark:text-[#5EEAD4]'
                          : 'text-[var(--rm-ink-muted)]'
                      }`}
                    >
                      <div className="text-[10px] uppercase">{weekdayShort(d)}</div>
                      <div className="text-xs font-extrabold">{d.slice(8, 10)}/{d.slice(5, 7)}</div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--rm-border)]">
              {loading && rooms.length === 0 ? (
                <tr>
                  <td
                    colSpan={DAYS_VISIBLE + 1}
                    className="px-4 py-10 text-center text-[var(--rm-ink-muted)]"
                  >
                    Chargement du planning...
                  </td>
                </tr>
              ) : rooms.length === 0 ? (
                <tr>
                  <td
                    colSpan={DAYS_VISIBLE + 1}
                    className="px-4 py-10 text-center text-[var(--rm-ink-muted)]"
                  >
                    Aucune chambre configurée.{' '}
                    <Link to="/app/hotel/rooms" className="text-[#2E8A73] dark:text-[#56C0A6] font-bold underline">
                      Créer vos chambres
                    </Link>
                  </td>
                </tr>
              ) : (
                rooms.map((room) => (
                  <tr key={room.id} className="hover:bg-[var(--rm-surface-muted)]/30">
                    <td className="sticky left-0 z-10 bg-[var(--rm-surface)] px-3 py-2.5 border-r border-[var(--rm-border)]">
                      <div className="font-extrabold text-[var(--rm-ink)]">
                        Ch. {room.number}
                        {room.status === 'MAINTENANCE' && (
                          <span className="ml-1.5 rounded bg-rose-500/15 px-1 py-0.5 text-[9px] font-bold text-rose-700">
                            MAINT.
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-[var(--rm-ink-muted)] truncate">
                        {room.roomTypeName || 'Standard'} • {room.floor || 'RDC'}
                      </div>
                    </td>
                    {days.map((d) => {
                      const stay = stayForCell(room.id, d);
                      const isToday = d === today;
                      if (!stay) {
                        return (
                          <td
                            key={d}
                            className={`p-1 border-r border-[var(--rm-border)]/40 text-center ${
                              isToday ? 'bg-[#2E8A73]/5' : ''
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                navigate(
                                  `/app/hotel/stays?new=1&roomId=${encodeURIComponent(room.id)}&checkIn=${d}`,
                                )
                              }
                              title={`Réserver ch. ${room.number} dès le ${formatShortDateFr(d)}`}
                              className="h-9 w-full rounded-md border border-transparent hover:border-[#2E8A73]/50 hover:bg-[#2E8A73]/10 text-[10px] text-transparent hover:text-[#1B5B4B] font-bold transition-colors"
                            >
                              +
                            </button>
                          </td>
                        );
                      }

                      const isStart = stay.checkInDate === d || d === startDate;
                      return (
                        <td
                          key={d}
                          className={`p-0.5 border-r border-[var(--rm-border)]/40 ${
                            isToday ? 'bg-[#2E8A73]/5' : ''
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => navigate(`/app/hotel/stays?stayId=${stay.id}`)}
                            title={`${stay.guestName} • ${HOTEL_STAY_STATUS_LABELS[stay.status]} • ${formatShortDateFr(stay.checkInDate)} → ${formatShortDateFr(stay.checkOutDate)} • ${formatFcfa(stay.totalChargesXof)}`}
                            className={`h-9 w-full rounded-md border px-1.5 text-left text-[10px] font-bold leading-tight overflow-hidden transition-opacity hover:opacity-90 ${barStyle(stay)}`}
                          >
                            {isStart ? (
                              <div className="truncate">
                                {stay.guestName.split(' ')[0]}
                                {stay.boardPlan && stay.boardPlan !== 'RO' && (
                                  <span className="ml-1 opacity-85">
                                    [{HOTEL_BOARD_PLAN_SHORT[stay.boardPlan]}]
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="opacity-40">•</span>
                            )}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </RestaurantLayout>
  );
}
