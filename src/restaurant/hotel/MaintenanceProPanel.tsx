import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  History,
  Paperclip,
  Plus,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { apiFetch } from '../../services/api';
import { useToast } from '../../components/Toast';
import {
  HOTEL_MAINTENANCE_CATEGORY_LABELS,
  HOTEL_MAINTENANCE_PRIORITY_LABELS,
  HOTEL_MAINTENANCE_STATUS_LABELS,
  type HotelAssignableStaffMember,
  type HotelMaintenanceCategory,
  type HotelMaintenancePart,
  type HotelMaintenancePriority,
  type HotelMaintenanceTicket,
  type HotelRoom,
  type HotelTicketAttachment,
} from '../../shared/hotel';

interface MaintenanceProPanelProps {
  rooms: HotelRoom[];
  staff: HotelAssignableStaffMember[];
  canWrite: boolean;
  canValidateReturn: boolean;
  refreshTick: number;
  onRoomsChanged: () => void;
}

export function MaintenanceProPanel({
  rooms,
  staff,
  canWrite,
  canValidateReturn,
  refreshTick,
  onRoomsChanged,
}: MaintenanceProPanelProps) {
  const { notify } = useToast();
  const [tickets, setTickets] = useState<HotelMaintenanceTicket[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'OPEN' | 'IN_PROGRESS' | 'RESOLVED'>('ALL');
  const [busyId, setBusyId] = useState<string | null>(null);

  const [form, setForm] = useState({
    roomId: rooms[0]?.id || '',
    title: '',
    description: '',
    category: 'PLUMBING' as HotelMaintenanceCategory,
    priority: 'MEDIUM' as HotelMaintenancePriority,
    assignedEmployeeId: '',
    slaDueAt: '',
    laborCostXof: 0,
    blockRoom: true,
    photoUrl: '',
  });
  const [formParts, setFormParts] = useState<HotelMaintenancePart[]>([]);
  const [formAttachments, setFormAttachments] = useState<HotelTicketAttachment[]>([]);

  // Return-to-service validation modal
  const [validateTarget, setValidateTarget] = useState<HotelMaintenanceTicket | null>(null);
  const [releaseStatus, setReleaseStatus] = useState<'DIRTY' | 'INSPECTION' | 'AVAILABLE'>('DIRTY');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [closeLaborCost, setCloseLaborCost] = useState(0);
  const [closeParts, setCloseParts] = useState<HotelMaintenancePart[]>([]);

  // Room history modal
  const [historyRoom, setHistoryRoom] = useState<HotelRoom | null>(null);
  const [roomHistory, setRoomHistory] = useState<HotelMaintenanceTicket[]>([]);

  const technicians = useMemo(
    () =>
      staff.filter((s) => s.department === 'MAINTENANCE').length > 0
        ? staff.filter((s) => s.department === 'MAINTENANCE')
        : staff,
    [staff],
  );

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<{ tickets: HotelMaintenanceTicket[] }>(
        '/api/restaurant/hotel/maintenance',
      );
      setTickets(res.tickets || []);
    } catch {
      // keep previous state
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshTick]);

  useEffect(() => {
    if (!form.roomId && rooms[0]?.id) {
      setForm((p) => ({ ...p, roomId: rooms[0].id }));
    }
  }, [rooms, form.roomId]);

  const handleFileAttach = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_200_000) {
      notify('Image trop volumineuse (max 1,2 Mo).', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setFormAttachments((prev) => [
          ...prev,
          { name: file.name, url: reader.result as string, mimeType: file.type },
        ]);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setBusyId('create');
      await apiFetch('/api/restaurant/hotel/maintenance', {
        method: 'POST',
        body: JSON.stringify({
          roomId: form.roomId,
          title: form.title,
          description: form.description,
          category: form.category,
          priority: form.priority,
          assignedEmployeeId: form.assignedEmployeeId || null,
          slaDueAt: form.slaDueAt ? new Date(form.slaDueAt).toISOString() : null,
          laborCostXof: form.laborCostXof,
          partsUsed: formParts.filter((p) => p.name.trim()),
          attachments: formAttachments,
          photoUrl: form.photoUrl || formAttachments[0]?.url || '',
          blockRoom: form.blockRoom,
        }),
      });
      notify('Ticket de maintenance créé et équipe notifiée.', 'success');
      setShowCreate(false);
      setForm((p) => ({
        ...p,
        title: '',
        description: '',
        assignedEmployeeId: '',
        slaDueAt: '',
        laborCostXof: 0,
        photoUrl: '',
      }));
      setFormParts([]);
      setFormAttachments([]);
      await load();
      onRoomsChanged();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur création ticket.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const startTicket = async (ticket: HotelMaintenanceTicket) => {
    try {
      setBusyId(ticket.id);
      await apiFetch(`/api/restaurant/hotel/maintenance/${ticket.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'IN_PROGRESS' }),
      });
      notify(`Intervention démarrée — Ch. ${ticket.roomNumber}`, 'success');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Action impossible.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const openValidateModal = (ticket: HotelMaintenanceTicket) => {
    setValidateTarget(ticket);
    setReleaseStatus('DIRTY');
    setResolutionNotes(ticket.resolutionNotes || '');
    setCloseLaborCost(ticket.laborCostXof || 0);
    setCloseParts(ticket.partsUsed ? ticket.partsUsed.map((p) => ({ ...p })) : []);
  };

  const submitValidation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateTarget) return;
    try {
      setBusyId(validateTarget.id);
      await apiFetch(`/api/restaurant/hotel/maintenance/${validateTarget.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          laborCostXof: closeLaborCost,
          partsUsed: closeParts.filter((p) => p.name.trim()),
          resolutionNotes,
        }),
      });
      await apiFetch(`/api/restaurant/hotel/maintenance/${validateTarget.id}/validate-return`, {
        method: 'POST',
        body: JSON.stringify({
          releaseRoomStatus: releaseStatus,
          resolutionNotes,
        }),
      });
      notify('Intervention clôturée et remise en service validée.', 'success');
      setValidateTarget(null);
      await load();
      onRoomsChanged();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Validation impossible.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const openRoomHistory = async (roomId: string) => {
    const room = rooms.find((r) => r.id === roomId);
    if (!room) return;
    setHistoryRoom(room);
    try {
      const res = await apiFetch<{ tickets: HotelMaintenanceTicket[] }>(
        `/api/restaurant/hotel/maintenance/rooms/${roomId}/history`,
      );
      setRoomHistory(res.tickets || []);
    } catch {
      setRoomHistory([]);
    }
  };

  const visibleTickets = useMemo(
    () => (statusFilter === 'ALL' ? tickets : tickets.filter((t) => t.status === statusFilter)),
    [statusFilter, tickets],
  );

  const nowIso = new Date().toISOString();

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[var(--rm-surface-muted)] p-1">
          {([
            { id: 'ALL', label: `Tous (${tickets.length})` },
            { id: 'OPEN', label: 'Ouverts' },
            { id: 'IN_PROGRESS', label: 'En cours' },
            { id: 'RESOLVED', label: 'Résolus' },
          ] as const).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setStatusFilter(item.id)}
              className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                statusFilter === item.id
                  ? 'bg-[var(--rm-surface)] text-[var(--rm-ink)] shadow-sm'
                  : 'text-[var(--rm-ink-muted)] hover:text-[var(--rm-ink)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {canWrite && (
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#1D2623] px-4 py-2 text-xs font-semibold text-white dark:bg-[#2E8A73] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Nouveau ticket</span>
          </button>
        )}
      </div>

      {showCreate && canWrite && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-4 sm:p-5 space-y-4 text-xs"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[var(--rm-ink)]">Signaler une panne</h3>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-lg p-1.5 text-[var(--rm-ink-muted)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <select
              required
              value={form.roomId}
              onChange={(e) => setForm((p) => ({ ...p, roomId: e.target.value }))}
              className="min-h-[42px] rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2 text-[var(--rm-ink)]"
            >
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  Ch. {r.number} ({r.floor})
                </option>
              ))}
            </select>
            <input
              required
              placeholder="Titre de la panne (ex. Fuite clim)"
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              className="lg:col-span-2 min-h-[42px] rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2 text-[var(--rm-ink)]"
            />
            <select
              value={form.category}
              onChange={(e) => setForm((p) => ({ ...p, category: e.target.value as HotelMaintenanceCategory }))}
              className="min-h-[42px] rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2 text-[var(--rm-ink)]"
            >
              {Object.entries(HOTEL_MAINTENANCE_CATEGORY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <select
              value={form.priority}
              onChange={(e) => setForm((p) => ({ ...p, priority: e.target.value as HotelMaintenancePriority }))}
              className="min-h-[42px] rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2 text-[var(--rm-ink)]"
            >
              {Object.entries(HOTEL_MAINTENANCE_PRIORITY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <select
              value={form.assignedEmployeeId}
              onChange={(e) => setForm((p) => ({ ...p, assignedEmployeeId: e.target.value }))}
              className="min-h-[42px] rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2 text-[var(--rm-ink)]"
            >
              <option value="">Technicien non assigné</option>
              {technicians.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName} — {s.jobTitle}
                </option>
              ))}
            </select>
            <input
              type="datetime-local"
              value={form.slaDueAt}
              onChange={(e) => setForm((p) => ({ ...p, slaDueAt: e.target.value }))}
              title="Délai d’intervention cible (SLA)"
              className="min-h-[42px] rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2 text-[var(--rm-ink)]"
            />
            <input
              type="number"
              min={0}
              placeholder="Coût main-d’œuvre (XOF)"
              value={form.laborCostXof || ''}
              onChange={(e) => setForm((p) => ({ ...p, laborCostXof: Number(e.target.value || 0) }))}
              className="min-h-[42px] rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2 tabular-nums text-[var(--rm-ink)]"
            />
          </div>

          <textarea
            rows={2}
            placeholder="Détails techniques, diagnostic initial…"
            value={form.description}
            onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
            className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] p-3 text-[var(--rm-ink)]"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 font-medium text-[var(--rm-ink)]">
                <input
                  type="checkbox"
                  checked={form.blockRoom}
                  onChange={(e) => setForm((p) => ({ ...p, blockRoom: e.target.checked }))}
                  className="h-4 w-4 accent-rose-600"
                />
                Bloquer la chambre en Maintenance
              </label>
              <label className="inline-flex items-center gap-1.5 font-semibold text-[var(--rm-accent)] cursor-pointer">
                <Paperclip className="h-3.5 w-3.5" />
                <span>Joindre photo ({formAttachments.length})</span>
                <input type="file" accept="image/*" onChange={handleFileAttach} className="hidden" />
              </label>
            </div>
            <button
              type="submit"
              disabled={busyId === 'create'}
              className="min-h-[42px] rounded-xl bg-[#2E8A73] px-5 py-2 font-semibold text-white cursor-pointer"
            >
              Créer le ticket
            </button>
          </div>
        </form>
      )}

      <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] divide-y divide-[var(--rm-border)]">
        {visibleTickets.length === 0 ? (
          <div className="p-10 text-center text-xs text-[var(--rm-ink-muted)]">
            <Wrench className="mx-auto mb-2 h-5 w-5 opacity-40" />
            Aucun ticket de maintenance.
          </div>
        ) : (
          visibleTickets.map((t) => {
            const overdue = Boolean(t.status !== 'RESOLVED' && t.slaDueAt && t.slaDueAt < nowIso);
            const totalCost = Math.round(Number(t.totalCostXof || 0));
            return (
              <div
                key={t.id}
                className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className="text-base font-semibold text-[var(--rm-ink)] tabular-nums">
                      Ch. {t.roomNumber || '—'} — {t.title}
                    </span>
                    <span
                      className={`font-semibold ${
                        t.priority === 'URGENT' || t.priority === 'HIGH'
                          ? 'text-rose-700 dark:text-rose-300'
                          : 'text-[var(--rm-ink-muted)]'
                      }`}
                    >
                      {HOTEL_MAINTENANCE_PRIORITY_LABELS[t.priority]}
                    </span>
                    {overdue && (
                      <span className="font-semibold text-rose-700 dark:text-rose-300">
                        · SLA dépassé
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[var(--rm-ink-muted)]">
                    <span>{HOTEL_MAINTENANCE_CATEGORY_LABELS[t.category]}</span>
                    <span aria-hidden="true">·</span>
                    <span>{HOTEL_MAINTENANCE_STATUS_LABELS[t.status]}</span>
                    {t.assignedTo && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Technicien : {t.assignedTo}</span>
                      </>
                    )}
                    {totalCost > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums font-medium text-[var(--rm-ink)]">
                          {totalCost.toLocaleString('fr-FR')} XOF
                        </span>
                      </>
                    )}
                    {t.attachments && t.attachments.length > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{t.attachments.length} pièce(s) jointe(s)</span>
                      </>
                    )}
                    {t.validatedByName && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Validé par {t.validatedByName}</span>
                      </>
                    )}
                  </div>
                  {t.description && (
                    <p className="text-[var(--rm-ink-muted)] leading-relaxed">{t.description}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void openRoomHistory(t.roomId)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--rm-border)] px-3 py-1.5 font-semibold text-[var(--rm-ink-muted)] hover:text-[var(--rm-ink)] cursor-pointer"
                  >
                    <History className="h-3.5 w-3.5" />
                    <span>Historique</span>
                  </button>
                  {canWrite && t.status === 'OPEN' && (
                    <button
                      type="button"
                      disabled={busyId === t.id}
                      onClick={() => void startTicket(t)}
                      className="min-h-[40px] rounded-xl bg-amber-600 px-3.5 py-1.5 font-semibold text-white cursor-pointer"
                    >
                      Prendre en charge
                    </button>
                  )}
                  {canValidateReturn && t.status !== 'RESOLVED' && (
                    <button
                      type="button"
                      disabled={busyId === t.id}
                      onClick={() => openValidateModal(t)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-1.5 font-semibold text-white cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Clôturer & valider</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Validation & Costs Modal */}
      {validateTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={submitValidation}
            className="w-full max-w-lg rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5 space-y-4 text-xs"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-semibold text-[var(--rm-ink)]">
                  Remise en service — Ch. {validateTarget.roomNumber}
                </h3>
                <p className="text-[var(--rm-ink-muted)]">{validateTarget.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setValidateTarget(null)}
                className="rounded-lg p-1.5 text-[var(--rm-ink-muted)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-medium text-[var(--rm-ink-muted)]">Coût main-d’œuvre (XOF)</span>
                <input
                  type="number"
                  min={0}
                  value={closeLaborCost}
                  onChange={(e) => setCloseLaborCost(Number(e.target.value || 0))}
                  className="w-full min-h-[42px] rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2 tabular-nums text-[var(--rm-ink)]"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-[var(--rm-ink-muted)]">Statut de sortie chambre</span>
                <select
                  value={releaseStatus}
                  onChange={(e) =>
                    setReleaseStatus(e.target.value as 'DIRTY' | 'INSPECTION' | 'AVAILABLE')
                  }
                  className="w-full min-h-[42px] rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2 text-[var(--rm-ink)]"
                >
                  <option value="DIRTY">À nettoyer (passage ménage)</option>
                  <option value="INSPECTION">Contrôle qualité gouvernante</option>
                  <option value="AVAILABLE">Libre & prête immédiatement</option>
                </select>
              </label>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-medium text-[var(--rm-ink-muted)]">Pièces utilisées</span>
                <button
                  type="button"
                  onClick={() =>
                    setCloseParts((p) => [...p, { name: '', quantity: 1, unitCostXof: 0 }])
                  }
                  className="font-semibold text-[var(--rm-accent)] hover:underline cursor-pointer"
                >
                  + Ajouter une pièce
                </button>
              </div>
              {closeParts.map((part, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    placeholder="Désignation"
                    value={part.name}
                    onChange={(e) =>
                      setCloseParts((p) =>
                        p.map((it, i) => (i === idx ? { ...it, name: e.target.value } : it)),
                      )
                    }
                    className="col-span-6 min-h-[38px] rounded-lg border border-[var(--rm-border)] bg-[var(--rm-bg)] px-2.5 text-[var(--rm-ink)]"
                  />
                  <input
                    type="number"
                    min={1}
                    value={part.quantity}
                    onChange={(e) =>
                      setCloseParts((p) =>
                        p.map((it, i) =>
                          i === idx ? { ...it, quantity: Number(e.target.value || 1) } : it,
                        ),
                      )
                    }
                    className="col-span-2 min-h-[38px] rounded-lg border border-[var(--rm-border)] bg-[var(--rm-bg)] px-2 tabular-nums text-[var(--rm-ink)]"
                  />
                  <input
                    type="number"
                    min={0}
                    placeholder="PU XOF"
                    value={part.unitCostXof}
                    onChange={(e) =>
                      setCloseParts((p) =>
                        p.map((it, i) =>
                          i === idx ? { ...it, unitCostXof: Number(e.target.value || 0) } : it,
                        ),
                      )
                    }
                    className="col-span-3 min-h-[38px] rounded-lg border border-[var(--rm-border)] bg-[var(--rm-bg)] px-2 tabular-nums text-[var(--rm-ink)]"
                  />
                  <button
                    type="button"
                    onClick={() => setCloseParts((p) => p.filter((_, i) => i !== idx))}
                    className="col-span-1 text-[var(--rm-ink-muted)] hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              <p className="text-right font-semibold tabular-nums text-[var(--rm-ink)]">
                Total intervention :{' '}
                {(
                  closeLaborCost +
                  closeParts.reduce((s, p) => s + p.quantity * p.unitCostXof, 0)
                ).toLocaleString('fr-FR')}{' '}
                XOF
              </p>
            </div>

            <textarea
              rows={2}
              placeholder="Compte-rendu de réparation…"
              value={resolutionNotes}
              onChange={(e) => setResolutionNotes(e.target.value)}
              className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] p-3 text-[var(--rm-ink)]"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setValidateTarget(null)}
                className="min-h-[42px] rounded-xl border border-[var(--rm-border)] px-4 py-2 font-semibold text-[var(--rm-ink)] cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={busyId === validateTarget.id}
                className="min-h-[42px] rounded-xl bg-emerald-700 px-4 py-2 font-semibold text-white cursor-pointer"
              >
                Valider la remise en service
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Room Maintenance History Modal */}
      {historyRoom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[var(--rm-ink)]">
                Historique maintenance — Chambre {historyRoom.number}
              </h3>
              <button
                type="button"
                onClick={() => setHistoryRoom(null)}
                className="rounded-lg p-1.5 text-[var(--rm-ink-muted)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto divide-y divide-[var(--rm-border)] text-xs">
              {roomHistory.length === 0 ? (
                <p className="py-8 text-center text-[var(--rm-ink-muted)]">
                  Aucune intervention enregistrée sur cette chambre.
                </p>
              ) : (
                roomHistory.map((h) => (
                  <div key={h.id} className="py-3 space-y-0.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-semibold text-[var(--rm-ink)]">{h.title}</span>
                      <span className="tabular-nums text-[var(--rm-ink-muted)]">
                        {h.reportedAt.slice(0, 10)}
                      </span>
                    </div>
                    <p className="text-[var(--rm-ink-muted)]">
                      {HOTEL_MAINTENANCE_CATEGORY_LABELS[h.category]} ·{' '}
                      {HOTEL_MAINTENANCE_STATUS_LABELS[h.status]} ·{' '}
                      {Math.round(Number(h.totalCostXof || 0)).toLocaleString('fr-FR')} XOF
                    </p>
                    {h.resolutionNotes && (
                      <p className="text-[var(--rm-ink)]">{h.resolutionNotes}</p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
