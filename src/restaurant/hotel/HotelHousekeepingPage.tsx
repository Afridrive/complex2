import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Brush,
  CheckCircle2,
  RefreshCw,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { RestaurantLayout } from '../RestaurantLayout';
import { useAuth } from '../../app/providers/AuthProvider';
import { useToast } from '../../components/Toast';
import { apiFetch } from '../../services/api';
import {
  HOTEL_ROOM_STATUS_LABELS,
  type HotelRoom,
  type HotelRoomStatus,
} from '../../shared/hotel';
import { ROOM_CARD_BORDER, ROOM_STATUS_BADGE } from './hotelUi';
import {
  HotelInventoryPanel,
  MaintenanceTicketsPanel,
  RoomServiceRequestsPanel,
} from './HotelOpsExtras';

type OpsTab = 'housekeeping' | 'maintenance' | 'inventory' | 'requests';

const STATUS_FILTERS: Array<{ value: 'ALL' | HotelRoomStatus; label: string }> = [
  { value: 'ALL', label: 'Toutes' },
  { value: 'DIRTY', label: 'À nettoyer' },
  { value: 'CLEANING', label: 'En cours' },
  { value: 'AVAILABLE', label: 'Propres & libres' },
  { value: 'OCCUPIED', label: 'Occupées' },
  { value: 'MAINTENANCE', label: 'Maintenance' },
];

export function HotelHousekeepingPage() {
  const { can } = useAuth();
  const { notify } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (() => {
    const raw = searchParams.get('tab');
    return raw === 'maintenance' || raw === 'inventory' || raw === 'requests'
      ? raw
      : 'housekeeping';
  })();
  const [tab, setTab] = useState<OpsTab>(initialTab);
  const [requestsRefreshTick, setRequestsRefreshTick] = useState(0);
  const [rooms, setRooms] = useState<HotelRoom[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'ALL' | HotelRoomStatus>('ALL');
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadRooms = useCallback(async () => {
    try {
      setLoading(true);
      const data = await apiFetch<{ rooms: HotelRoom[] }>('/api/restaurant/hotel/rooms');
      setRooms(data.rooms.filter((r) => r.active));
      setNotesDraft((prev) => {
        const next = { ...prev };
        for (const r of data.rooms) {
          if (next[r.id] === undefined) next[r.id] = r.housekeepingNote || '';
        }
        return next;
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur de chargement.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadRooms();
  }, [loadRooms]);

  const handleRealtime = useCallback(
    (eventType: string) => {
      if (eventType === 'hotel:updated') {
        void loadRooms();
        setRequestsRefreshTick((tick) => tick + 1);
      }
    },
    [loadRooms],
  );

  const updateStatus = async (
    room: HotelRoom,
    nextStatus: 'AVAILABLE' | 'DIRTY' | 'CLEANING' | 'MAINTENANCE',
  ) => {
    try {
      setBusyId(room.id);
      const note = notesDraft[room.id] ?? room.housekeepingNote;
      await apiFetch(`/api/restaurant/hotel/rooms/${room.id}/housekeeping`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: nextStatus,
          housekeepingNote: note,
        }),
      });
      notify(
        `Chambre ${room.number} → ${HOTEL_ROOM_STATUS_LABELS[nextStatus]}`,
        'success',
      );
      await loadRooms();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Mise à jour impossible.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const counts = useMemo(() => {
    const map: Record<string, number> = { ALL: rooms.length };
    for (const r of rooms) {
      map[r.status] = (map[r.status] || 0) + 1;
    }
    return map;
  }, [rooms]);

  const filteredRooms = useMemo(
    () => (filter === 'ALL' ? rooms : rooms.filter((r) => r.status === filter)),
    [rooms, filter],
  );

  return (
    <RestaurantLayout
      title="Hôtel — Ménage & Maintenance"
      onRealtimeEvent={handleRealtime}
      actions={
        <button
          type="button"
          onClick={() => void loadRooms()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface)] px-3 py-2 text-xs font-semibold text-[var(--rm-ink)] hover:bg-[var(--rm-surface-soft)] cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualiser</span>
        </button>
      }
    >
      <div className="space-y-5">
        <div className="inline-flex flex-wrap rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-1 gap-1">
          {([
            { id: 'housekeeping', label: `Ménage (${rooms.length})` },
            { id: 'maintenance', label: 'Maintenance' },
            { id: 'inventory', label: 'Stocks & Linge' },
            { id: 'requests', label: 'Demandes QR' },
          ] as Array<{ id: OpsTab; label: string }>).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                const next = new URLSearchParams(searchParams);
                if (item.id === 'housekeeping') next.delete('tab');
                else next.set('tab', item.id);
                setSearchParams(next, { replace: true });
              }}
              className={`rounded-lg px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
                tab === item.id
                  ? 'bg-[#1D2623] text-white dark:bg-[#2E8A73]'
                  : 'text-[var(--rm-ink-muted)] hover:text-[var(--rm-ink)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab === 'maintenance' ? (
          <MaintenanceTicketsPanel
            rooms={rooms}
            canWrite={can('hotel:write')}
            onRoomsChanged={() => void loadRooms()}
          />
        ) : tab === 'inventory' ? (
          <HotelInventoryPanel canWrite={can('hotel:write')} />
        ) : tab === 'requests' ? (
          <RoomServiceRequestsPanel
            canWrite={can('hotel:write')}
            refreshTick={requestsRefreshTick}
          />
        ) : (
        <>
        <div className="flex flex-wrap gap-2">
          {STATUS_FILTERS.map((item) => {
            const active = filter === item.value;
            return (
              <button
                key={item.value}
                type="button"
                onClick={() => setFilter(item.value)}
                className={`rounded-xl border px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#1D2623] text-white border-[#1D2623] dark:bg-[#1F6F5C] dark:border-[#3BA38A]'
                    : 'bg-[var(--rm-surface)] text-[var(--rm-ink)] border-[var(--rm-border)] hover:bg-[var(--rm-surface-soft)]'
                }`}
              >
                {item.label}{' '}
                <span className="ml-1 opacity-75">({counts[item.value] || 0})</span>
              </button>
            );
          })}
        </div>

        {filteredRooms.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredRooms.map((room) => {
              const isOccupied = room.status === 'OCCUPIED';
              const isBusy = busyId === room.id;
              return (
                <div
                  key={room.id}
                  className={`rounded-2xl border-2 bg-[var(--rm-surface)] p-4 space-y-3 ${ROOM_CARD_BORDER[room.status]}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-lg font-extrabold text-[var(--rm-ink)]">
                          Chambre {room.number}
                        </p>
                        <span className="text-xs font-semibold text-[var(--rm-ink-muted)]">
                          {room.floor}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--rm-ink-muted)]">
                        {room.roomTypeName}
                        {room.currentGuestName ? ` · ${room.currentGuestName}` : ''}
                      </p>
                    </div>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-bold shrink-0 ${ROOM_STATUS_BADGE[room.status]}`}
                    >
                      {HOTEL_ROOM_STATUS_LABELS[room.status]}
                    </span>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--rm-ink-muted)] mb-1">
                      Note ménage / maintenance
                    </label>
                    <input
                      type="text"
                      value={notesDraft[room.id] ?? ''}
                      onChange={(e) =>
                        setNotesDraft((prev) => ({
                          ...prev,
                          [room.id]: e.target.value,
                        }))
                      }
                      disabled={!can('hotel:write')}
                      placeholder="Ex. Draps à changer, fuite robinet…"
                      className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2 text-xs text-[var(--rm-ink)] outline-none focus:border-[#2E8A73]"
                    />
                  </div>

                  {can('hotel:write') && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {!isOccupied && room.status !== 'CLEANING' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void updateStatus(room, 'CLEANING')}
                          className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-amber-600 disabled:opacity-50 cursor-pointer"
                        >
                          <Brush className="w-3.5 h-3.5" />
                          <span>En cours</span>
                        </button>
                      )}
                      {!isOccupied && room.status !== 'AVAILABLE' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void updateStatus(room, 'AVAILABLE')}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Propre & libre</span>
                        </button>
                      )}
                      {room.status !== 'DIRTY' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void updateStatus(room, 'DIRTY')}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/30 px-2.5 py-1.5 text-xs font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>À nettoyer</span>
                        </button>
                      )}
                      {!isOccupied && room.status !== 'MAINTENANCE' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void updateStatus(room, 'MAINTENANCE')}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-2.5 py-1.5 text-xs font-bold text-[var(--rm-ink)] hover:bg-[var(--rm-surface-muted)] disabled:opacity-50 cursor-pointer"
                        >
                          <Wrench className="w-3.5 h-3.5" />
                          <span>Maintenance</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-[var(--rm-border)] bg-[var(--rm-surface)] p-10 text-center text-sm text-[var(--rm-ink-muted)]">
            Aucune chambre ne correspond à ce filtre.
          </div>
        )}
        </>
        )}
      </div>
    </RestaurantLayout>
  );
}
