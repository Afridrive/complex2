import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  History,
  Play,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import { apiFetch } from '../../services/api';
import { useToast } from '../../components/Toast';
import { formatTimeFr } from '../../utils/format';
import {
  DEFAULT_HOUSEKEEPING_CHECKLIST,
  HOTEL_HK_PRIORITY_LABELS,
  HOTEL_HK_TASK_STATUS_LABELS,
  HOTEL_HK_TASK_TYPE_LABELS,
  HOTEL_LOST_CATEGORY_LABELS,
  HOTEL_LOST_STATUS_LABELS,
  HOTEL_MAINTENANCE_CATEGORY_LABELS,
  HOTEL_MAINTENANCE_PRIORITY_LABELS,
  type HotelAssignableStaffMember,
  type HotelHousekeepingChecklistItem,
  type HotelHousekeepingLog,
  type HotelHousekeepingPriority,
  type HotelHousekeepingTask,
  type HotelHousekeepingTaskStatus,
  type HotelHousekeepingTaskType,
  type HotelLostAndFoundItem,
  type HotelLostItemCategory,
  type HotelMaintenanceCategory,
  type HotelMaintenancePriority,
  type HotelRoom,
} from '../../shared/hotel';
import { todayIsoDate } from './hotelUi';

interface HousekeepingProPanelProps {
  rooms: HotelRoom[];
  staff: HotelAssignableStaffMember[];
  canWrite: boolean;
  canInspect: boolean;
  agentOnly?: boolean;
  refreshTick: number;
  onChanged: () => void;
}

type SubView = 'planning' | 'history' | 'lost';

export function HousekeepingProPanel({
  rooms,
  staff,
  canWrite,
  canInspect,
  agentOnly = false,
  refreshTick,
  onChanged,
}: HousekeepingProPanelProps) {
  const { notify } = useToast();
  const [subView, setSubView] = useState<SubView>('planning');
  const [dateFilter, setDateFilter] = useState(todayIsoDate());
  const [statusFilter, setStatusFilter] = useState<'ALL' | HotelHousekeepingTaskStatus>('ALL');
  const [tasks, setTasks] = useState<HotelHousekeepingTask[]>([]);
  const [logs, setLogs] = useState<HotelHousekeepingLog[]>([]);
  const [lostItems, setLostItems] = useState<HotelLostAndFoundItem[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Create task form
  const [showCreate, setShowCreate] = useState(false);
  const [taskForm, setTaskForm] = useState({
    roomId: rooms[0]?.id || '',
    scheduledDate: todayIsoDate(),
    taskType: 'CHECKOUT' as HotelHousekeepingTaskType,
    priority: 'NORMAL' as HotelHousekeepingPriority,
    assignedEmployeeId: '',
    notes: '',
  });

  // Inspection modal
  const [inspectTarget, setInspectTarget] = useState<HotelHousekeepingTask | null>(null);
  const [inspectChecklist, setInspectChecklist] = useState<HotelHousekeepingChecklistItem[]>([]);
  const [inspectScore, setInspectScore] = useState(100);
  const [inspectNotes, setInspectNotes] = useState('');

  // Anomaly modal
  const [anomalyTarget, setAnomalyTarget] = useState<HotelHousekeepingTask | null>(null);
  const [anomalyNotes, setAnomalyNotes] = useState('');
  const [anomalyCreateTicket, setAnomalyCreateTicket] = useState(true);
  const [anomalyCategory, setAnomalyCategory] = useState<HotelMaintenanceCategory>('PLUMBING');
  const [anomalyPriority, setAnomalyPriority] = useState<HotelMaintenancePriority>('HIGH');
  const [anomalyBlockRoom, setAnomalyBlockRoom] = useState(false);

  // Lost & found form
  const [lostForm, setLostForm] = useState({
    roomId: '',
    category: 'OTHER' as HotelLostItemCategory,
    itemName: '',
    description: '',
    storageLocation: 'Réception — Consigne',
    guestName: '',
  });

  const housekeepingStaff = useMemo(
    () =>
      staff.filter((s) => s.department === 'HOUSEKEEPING').length > 0
        ? staff.filter((s) => s.department === 'HOUSEKEEPING')
        : staff,
    [staff],
  );

  const loadData = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (dateFilter) qs.set('date', dateFilter);
      if (statusFilter !== 'ALL') qs.set('status', statusFilter);
      if (agentOnly) qs.set('mineOnly', 'true');
      const [tasksRes, logsRes, lostRes] = await Promise.all([
        apiFetch<{ tasks: HotelHousekeepingTask[] }>(
          `/api/restaurant/hotel/housekeeping/tasks?${qs.toString()}`,
        ),
        apiFetch<{ logs: HotelHousekeepingLog[] }>('/api/restaurant/hotel/housekeeping/logs'),
        apiFetch<{ items: HotelLostAndFoundItem[] }>(
          '/api/restaurant/hotel/housekeeping/lost-and-found',
        ),
      ]);
      setTasks(tasksRes.tasks || []);
      setLogs(logsRes.logs || []);
      setLostItems(lostRes.items || []);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur chargement housekeeping.', 'error');
    }
  }, [agentOnly, dateFilter, notify, statusFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData, refreshTick]);

  useEffect(() => {
    if (!taskForm.roomId && rooms[0]?.id) {
      setTaskForm((p) => ({ ...p, roomId: rooms[0].id }));
    }
  }, [rooms, taskForm.roomId]);

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setBusyId('create');
      await apiFetch('/api/restaurant/hotel/housekeeping/tasks', {
        method: 'POST',
        body: JSON.stringify({
          roomId: taskForm.roomId,
          scheduledDate: taskForm.scheduledDate,
          taskType: taskForm.taskType,
          priority: taskForm.priority,
          assignedEmployeeId: taskForm.assignedEmployeeId || null,
          notes: taskForm.notes,
        }),
      });
      notify('Tâche ajoutée au planning ménage.', 'success');
      setShowCreate(false);
      setTaskForm((p) => ({ ...p, notes: '', assignedEmployeeId: '' }));
      await loadData();
      onChanged();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Impossible de créer la tâche.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const transitionTask = async (task: HotelHousekeepingTask, status: HotelHousekeepingTaskStatus) => {
    try {
      setBusyId(task.id);
      await apiFetch(`/api/restaurant/hotel/housekeeping/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      notify(`Ch. ${task.roomNumber} → ${HOTEL_HK_TASK_STATUS_LABELS[status]}`, 'success');
      await loadData();
      onChanged();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Changement de statut impossible.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const openInspection = (task: HotelHousekeepingTask) => {
    setInspectTarget(task);
    setInspectChecklist(
      task.checklist.length > 0
        ? task.checklist.map((i) => ({ ...i }))
        : DEFAULT_HOUSEKEEPING_CHECKLIST.map((i) => ({ ...i })),
    );
    setInspectScore(100);
    setInspectNotes('');
  };

  const submitInspection = async (passed: boolean) => {
    if (!inspectTarget) return;
    try {
      setBusyId(inspectTarget.id);
      await apiFetch(`/api/restaurant/hotel/housekeeping/tasks/${inspectTarget.id}/inspect`, {
        method: 'POST',
        body: JSON.stringify({
          passed,
          qualityScore: inspectScore,
          inspectionNotes: inspectNotes,
          checklist: inspectChecklist,
        }),
      });
      notify(
        passed
          ? `Ch. ${inspectTarget.roomNumber} validée et disponible.`
          : `Ch. ${inspectTarget.roomNumber} renvoyée en reprise ménage.`,
        passed ? 'success' : 'info',
      );
      setInspectTarget(null);
      await loadData();
      onChanged();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Contrôle qualité impossible.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const submitAnomaly = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!anomalyTarget) return;
    try {
      setBusyId(anomalyTarget.id);
      await apiFetch(`/api/restaurant/hotel/housekeeping/tasks/${anomalyTarget.id}/anomaly`, {
        method: 'POST',
        body: JSON.stringify({
          anomalyNotes,
          createMaintenanceTicket: anomalyCreateTicket,
          maintenanceCategory: anomalyCategory,
          maintenancePriority: anomalyPriority,
          blockRoom: anomalyBlockRoom,
        }),
      });
      notify('Anomalie signalée à l’équipe.', 'success');
      setAnomalyTarget(null);
      setAnomalyNotes('');
      await loadData();
      onChanged();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur signalement anomalie.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const submitLostItem = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setBusyId('lost');
      await apiFetch('/api/restaurant/hotel/housekeeping/lost-and-found', {
        method: 'POST',
        body: JSON.stringify({
          roomId: lostForm.roomId || null,
          category: lostForm.category,
          itemName: lostForm.itemName,
          description: lostForm.description,
          storageLocation: lostForm.storageLocation,
          guestName: lostForm.guestName,
        }),
      });
      notify('Objet oublié enregistré et réception notifiée.', 'success');
      setLostForm({
        roomId: '',
        category: 'OTHER',
        itemName: '',
        description: '',
        storageLocation: 'Réception — Consigne',
        guestName: '',
      });
      await loadData();
      onChanged();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur enregistrement objet.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const updateLostStatus = async (item: HotelLostAndFoundItem, status: 'CLAIMED' | 'DISPOSED') => {
    try {
      setBusyId(item.id);
      await apiFetch(`/api/restaurant/hotel/housekeeping/lost-and-found/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      notify(`Objet marqué : ${HOTEL_LOST_STATUS_LABELS[status]}.`, 'success');
      await loadData();
      onChanged();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Action impossible.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const openLostCount = lostItems.filter((i) => i.status === 'FOUND').length;

  return (
    <div className="space-y-5">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-xl bg-[var(--rm-surface-muted)] p-1">
          {([
            { id: 'planning', label: `Planning (${tasks.length})` },
            ...(!agentOnly ? [{ id: 'history', label: `Historique (${logs.length})` }] : []),
            { id: 'lost', label: `Objets oubliés (${openLostCount})` },
          ] as Array<{ id: SubView; label: string }>).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubView(item.id)}
              className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                subView === item.id
                  ? 'bg-[var(--rm-surface)] text-[var(--rm-ink)] shadow-sm'
                  : 'text-[var(--rm-ink-muted)] hover:text-[var(--rm-ink)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {subView === 'planning' && canWrite && !agentOnly && (
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#1D2623] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 dark:bg-[#2E8A73] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Planifier une chambre</span>
          </button>
        )}
      </div>

      {/* Create Task Form */}
      {subView === 'planning' && showCreate && canWrite && !agentOnly && (
        <form
          onSubmit={handleCreateTask}
          className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[var(--rm-ink)]">
              Nouvelle tâche de nettoyage
            </h3>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-lg p-1.5 text-[var(--rm-ink-muted)] hover:bg-[var(--rm-surface-soft)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-medium text-[var(--rm-ink-muted)]">Chambre</span>
              <select
                required
                value={taskForm.roomId}
                onChange={(e) => setTaskForm((p) => ({ ...p, roomId: e.target.value }))}
                className="w-full min-h-[42px] rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2 text-[var(--rm-ink)]"
              >
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    Ch. {r.number} ({r.floor})
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-medium text-[var(--rm-ink-muted)]">Date</span>
              <input
                type="date"
                required
                value={taskForm.scheduledDate}
                onChange={(e) => setTaskForm((p) => ({ ...p, scheduledDate: e.target.value }))}
                className="w-full min-h-[42px] rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2 text-[var(--rm-ink)]"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-[var(--rm-ink-muted)]">Type</span>
              <select
                value={taskForm.taskType}
                onChange={(e) =>
                  setTaskForm((p) => ({ ...p, taskType: e.target.value as HotelHousekeepingTaskType }))
                }
                className="w-full min-h-[42px] rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2 text-[var(--rm-ink)]"
              >
                {Object.entries(HOTEL_HK_TASK_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-medium text-[var(--rm-ink-muted)]">Priorité</span>
              <select
                value={taskForm.priority}
                onChange={(e) =>
                  setTaskForm((p) => ({ ...p, priority: e.target.value as HotelHousekeepingPriority }))
                }
                className="w-full min-h-[42px] rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2 text-[var(--rm-ink)]"
              >
                {Object.entries(HOTEL_HK_PRIORITY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-medium text-[var(--rm-ink-muted)]">Agent affecté</span>
              <select
                value={taskForm.assignedEmployeeId}
                onChange={(e) =>
                  setTaskForm((p) => ({ ...p, assignedEmployeeId: e.target.value }))
                }
                className="w-full min-h-[42px] rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2 text-[var(--rm-ink)]"
              >
                <option value="">Non assigné</option>
                {housekeepingStaff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} — {s.jobTitle}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              placeholder="Consignes particulières (ex. lit bébé, arrivée VIP 14h…)"
              value={taskForm.notes}
              onChange={(e) => setTaskForm((p) => ({ ...p, notes: e.target.value }))}
              className="flex-1 min-h-[42px] rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2 text-xs text-[var(--rm-ink)]"
            />
            <button
              type="submit"
              disabled={busyId === 'create'}
              className="min-h-[42px] rounded-xl bg-[#2E8A73] px-5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              Affecter au planning
            </button>
          </div>
        </form>
      )}

      {/* Planning View */}
      {subView === 'planning' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="min-h-[40px] rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface)] px-3 py-2 text-xs font-medium text-[var(--rm-ink)]"
            />
            <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[var(--rm-surface-muted)] p-1">
              {([
                { value: 'ALL', label: 'Tous' },
                { value: 'DIRTY', label: 'À nettoyer' },
                { value: 'CLEANING', label: 'En cours' },
                { value: 'INSPECTION', label: 'Contrôle' },
                { value: 'AVAILABLE', label: 'Validées' },
              ] as Array<{ value: 'ALL' | HotelHousekeepingTaskStatus; label: string }>).map((f) => (
                <button
                  key={f.value}
                  type="button"
                  onClick={() => setStatusFilter(f.value)}
                  className={`min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer ${
                    statusFilter === f.value
                      ? 'bg-[var(--rm-surface)] text-[var(--rm-ink)] shadow-sm'
                      : 'text-[var(--rm-ink-muted)] hover:text-[var(--rm-ink)]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {tasks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--rm-border)] bg-[var(--rm-surface)] p-10 text-center text-sm text-[var(--rm-ink-muted)]">
              {agentOnly
                ? 'Aucune chambre assignée pour cette date.'
                : 'Aucune tâche planifiée pour cette date.'}
            </div>
          ) : (
            <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] divide-y divide-[var(--rm-border)]">
              {tasks.map((task) => {
                const isBusy = busyId === task.id;
                const urgent = task.priority === 'ARRIVAL_URGENT' || task.priority === 'VIP';
                return (
                  <div
                    key={task.id}
                    className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="text-base font-semibold text-[var(--rm-ink)] tabular-nums">
                          Chambre {task.roomNumber || '—'}
                        </span>
                        <span
                          className={`text-xs font-semibold ${
                            urgent
                              ? 'text-rose-700 dark:text-rose-300'
                              : task.priority === 'HIGH'
                                ? 'text-amber-700 dark:text-amber-300'
                                : 'text-[var(--rm-ink-muted)]'
                          }`}
                        >
                          {HOTEL_HK_PRIORITY_LABELS[task.priority]}
                        </span>
                        <span className="text-xs text-[var(--rm-ink-muted)]">·</span>
                        <span className="text-xs font-medium text-[var(--rm-ink)]">
                          {HOTEL_HK_TASK_STATUS_LABELS[task.status]}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--rm-ink-muted)]">
                        <span>{HOTEL_HK_TASK_TYPE_LABELS[task.taskType]}</span>
                        <span aria-hidden="true">·</span>
                        <span>{task.assignedName || 'Non assignée'}</span>
                        {task.roomFloor && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{task.roomFloor}</span>
                          </>
                        )}
                        {task.durationMinutes !== null && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{task.durationMinutes} min</span>
                          </>
                        )}
                        {task.qualityScore !== null && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">
                              Qualité {task.qualityScore}/100
                            </span>
                          </>
                        )}
                      </div>
                      {(task.notes || task.anomalyNotes || task.inspectionNotes) && (
                        <p className="text-xs text-[var(--rm-ink-muted)] pt-0.5 leading-relaxed">
                          {task.anomalyReported && task.anomalyNotes
                            ? `Anomalie : ${task.anomalyNotes}`
                            : task.inspectionNotes || task.notes}
                        </p>
                      )}
                    </div>

                    {canWrite && task.status !== 'CANCELLED' && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {task.status === 'DIRTY' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void transitionTask(task, 'CLEANING')}
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50 cursor-pointer"
                          >
                            <Play className="h-3.5 w-3.5" />
                            <span>Démarrer</span>
                          </button>
                        )}
                        {(task.status === 'DIRTY' || task.status === 'CLEANING') && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void transitionTask(task, 'INSPECTION')}
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-800 disabled:opacity-50 cursor-pointer"
                          >
                            <ClipboardCheck className="h-3.5 w-3.5" />
                            <span>À contrôler</span>
                          </button>
                        )}
                        {canInspect && task.status === 'INSPECTION' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => openInspection(task)}
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#2E8A73] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Contrôle qualité</span>
                          </button>
                        )}
                        {task.status !== 'AVAILABLE' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setAnomalyTarget(task);
                              setAnomalyNotes('');
                            }}
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-soft)] px-3 py-2 text-xs font-semibold text-[var(--rm-ink)] hover:bg-[var(--rm-surface-muted)] disabled:opacity-50 cursor-pointer"
                          >
                            <AlertTriangle className="h-3.5 w-3.5" />
                            <span>Anomalie</span>
                          </button>
                        )}
                        {canInspect && task.status === 'AVAILABLE' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void transitionTask(task, 'DIRTY')}
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[var(--rm-border)] px-3 py-2 text-xs font-semibold text-[var(--rm-ink-muted)] hover:text-[var(--rm-ink)] cursor-pointer"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Reprise</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* History View */}
      {subView === 'history' && (
        <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--rm-border)] text-[var(--rm-ink-muted)]">
              <tr>
                <th className="px-4 py-3 font-medium">Heure</th>
                <th className="px-4 py-3 font-medium">Chambre</th>
                <th className="px-4 py-3 font-medium">Action</th>
                <th className="px-4 py-3 font-medium">Transition</th>
                <th className="px-4 py-3 font-medium text-right">Durée</th>
                <th className="px-4 py-3 font-medium">Par</th>
                <th className="px-4 py-3 font-medium">Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--rm-border)]">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-[var(--rm-ink-muted)]">
                    <History className="mx-auto mb-2 h-5 w-5 opacity-40" />
                    Aucun historique enregistré.
                  </td>
                </tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-3 tabular-nums text-[var(--rm-ink-muted)] whitespace-nowrap">
                      {l.createdAt.slice(0, 10)} · {formatTimeFr(l.createdAt)}
                    </td>
                    <td className="px-4 py-3 font-semibold text-[var(--rm-ink)] tabular-nums">
                      {l.roomNumber || '—'}
                    </td>
                    <td className="px-4 py-3 text-[var(--rm-ink)]">{l.action}</td>
                    <td className="px-4 py-3 text-[var(--rm-ink-muted)] whitespace-nowrap">
                      {l.fromStatus && l.toStatus ? `${l.fromStatus} → ${l.toStatus}` : l.toStatus || '—'}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-[var(--rm-ink)]">
                      {l.durationMinutes ? `${l.durationMinutes} min` : '—'}
                    </td>
                    <td className="px-4 py-3 text-[var(--rm-ink-muted)]">{l.actorName || l.actorRole}</td>
                    <td className="px-4 py-3 text-[var(--rm-ink-muted)] max-w-xs truncate">
                      {l.notes || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Lost & Found View */}
      {subView === 'lost' && (
        <div className="space-y-4">
          {canWrite && (
            <form
              onSubmit={submitLostItem}
              className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs"
            >
              <select
                value={lostForm.roomId}
                onChange={(e) => setLostForm((p) => ({ ...p, roomId: e.target.value }))}
                className="min-h-[42px] rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2 text-[var(--rm-ink)]"
              >
                <option value="">Zone commune</option>
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    Ch. {r.number}
                  </option>
                ))}
              </select>
              <select
                value={lostForm.category}
                onChange={(e) =>
                  setLostForm((p) => ({ ...p, category: e.target.value as HotelLostItemCategory }))
                }
                className="min-h-[42px] rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2 text-[var(--rm-ink)]"
              >
                {Object.entries(HOTEL_LOST_CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <input
                required
                placeholder="Objet (ex. Chargeur USB-C)"
                value={lostForm.itemName}
                onChange={(e) => setLostForm((p) => ({ ...p, itemName: e.target.value }))}
                className="lg:col-span-2 min-h-[42px] rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2 text-[var(--rm-ink)]"
              />
              <input
                placeholder="Lieu consigne"
                value={lostForm.storageLocation}
                onChange={(e) => setLostForm((p) => ({ ...p, storageLocation: e.target.value }))}
                className="min-h-[42px] rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2 text-[var(--rm-ink)]"
              />
              <button
                type="submit"
                disabled={busyId === 'lost'}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#2E8A73] px-4 py-2 font-semibold text-white cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Signaler</span>
              </button>
            </form>
          )}

          <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] divide-y divide-[var(--rm-border)]">
            {lostItems.length === 0 ? (
              <div className="p-10 text-center text-xs text-[var(--rm-ink-muted)]">
                <Briefcase className="mx-auto mb-2 h-5 w-5 opacity-40" />
                Aucun objet oublié déclaré.
              </div>
            ) : (
              lostItems.map((item) => (
                <div
                  key={item.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-[var(--rm-ink)]">{item.itemName}</p>
                    <p className="text-[var(--rm-ink-muted)]">
                      {HOTEL_LOST_CATEGORY_LABELS[item.category]} ·{' '}
                      {item.roomNumber ? `Ch. ${item.roomNumber}` : 'Zone commune'} ·{' '}
                      {item.storageLocation} · {HOTEL_LOST_STATUS_LABELS[item.status]}
                    </p>
                  </div>
                  {canWrite && !agentOnly && item.status === 'FOUND' && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => void updateLostStatus(item, 'CLAIMED')}
                        className="min-h-[38px] rounded-xl bg-emerald-700 px-3.5 py-1.5 font-semibold text-white cursor-pointer"
                      >
                        Restitué au client
                      </button>
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => void updateLostStatus(item, 'DISPOSED')}
                        className="min-h-[38px] rounded-xl border border-[var(--rm-border)] px-3 py-1.5 font-semibold text-[var(--rm-ink-muted)] cursor-pointer"
                      >
                        Clôturer
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Quality Inspection Modal */}
      {inspectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-[var(--rm-ink)]">
                  Contrôle qualité — Chambre {inspectTarget.roomNumber}
                </h3>
                <p className="text-xs text-[var(--rm-ink-muted)]">
                  Vérifiez chaque point avant de libérer la chambre pour la réception.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectTarget(null)}
                className="rounded-lg p-1.5 text-[var(--rm-ink-muted)] hover:bg-[var(--rm-surface-soft)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto">
              {inspectChecklist.map((item, idx) => (
                <label
                  key={item.label}
                  className="flex min-h-[42px] items-center gap-3 rounded-xl bg-[var(--rm-surface-soft)] px-3 py-2 text-xs text-[var(--rm-ink)] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={item.checked}
                    onChange={(e) => {
                      const next = inspectChecklist.map((it, i) =>
                        i === idx ? { ...it, checked: e.target.checked } : it,
                      );
                      setInspectChecklist(next);
                      const checkedCount = next.filter((x) => x.checked).length;
                      setInspectScore(Math.round((checkedCount / Math.max(1, next.length)) * 100));
                    }}
                    className="h-4 w-4 accent-[#2E8A73]"
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-medium text-[var(--rm-ink-muted)]">Score / 100</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={inspectScore}
                  onChange={(e) => setInspectScore(Number(e.target.value || 0))}
                  className="w-full min-h-[42px] rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2 tabular-nums text-[var(--rm-ink)]"
                />
              </label>
              <label className="sm:col-span-2 space-y-1">
                <span className="font-medium text-[var(--rm-ink-muted)]">Observations</span>
                <input
                  type="text"
                  placeholder="RAS ou détail à reprendre…"
                  value={inspectNotes}
                  onChange={(e) => setInspectNotes(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2 text-[var(--rm-ink)]"
                />
              </label>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={busyId === inspectTarget.id}
                onClick={() => void submitInspection(false)}
                className="min-h-[42px] rounded-xl border border-rose-300 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-800 dark:bg-rose-950/40 dark:text-rose-300 cursor-pointer"
              >
                Refuser (reprise ménage)
              </button>
              <button
                type="button"
                disabled={busyId === inspectTarget.id}
                onClick={() => void submitInspection(true)}
                className="min-h-[42px] rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
              >
                Valider & libérer la chambre
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Anomaly Report Modal */}
      {anomalyTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={submitAnomaly}
            className="w-full max-w-md rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-5 space-y-4"
          >
            <div className="flex items-start justify-between">
              <h3 className="text-base font-semibold text-[var(--rm-ink)]">
                Signaler une anomalie — Ch. {anomalyTarget.roomNumber}
              </h3>
              <button
                type="button"
                onClick={() => setAnomalyTarget(null)}
                className="rounded-lg p-1.5 text-[var(--rm-ink-muted)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <textarea
              required
              rows={3}
              placeholder="Décrivez précisément le problème constaté…"
              value={anomalyNotes}
              onChange={(e) => setAnomalyNotes(e.target.value)}
              className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] p-3 text-xs text-[var(--rm-ink)]"
            />
            <label className="flex items-center gap-2 text-xs font-medium text-[var(--rm-ink)]">
              <input
                type="checkbox"
                checked={anomalyCreateTicket}
                onChange={(e) => setAnomalyCreateTicket(e.target.checked)}
                className="h-4 w-4 accent-[#2E8A73]"
              />
              Ouvrir automatiquement un ticket de maintenance
            </label>
            {anomalyCreateTicket && (
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <select
                  value={anomalyCategory}
                  onChange={(e) => setAnomalyCategory(e.target.value as HotelMaintenanceCategory)}
                  className="min-h-[40px] rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-2.5 py-2 text-[var(--rm-ink)]"
                >
                  {Object.entries(HOTEL_MAINTENANCE_CATEGORY_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
                <select
                  value={anomalyPriority}
                  onChange={(e) => setAnomalyPriority(e.target.value as HotelMaintenancePriority)}
                  className="min-h-[40px] rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-2.5 py-2 text-[var(--rm-ink)]"
                >
                  {Object.entries(HOTEL_MAINTENANCE_PRIORITY_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
                <label className="col-span-2 flex items-center gap-2 text-xs text-[var(--rm-ink)]">
                  <input
                    type="checkbox"
                    checked={anomalyBlockRoom}
                    onChange={(e) => setAnomalyBlockRoom(e.target.checked)}
                    className="h-4 w-4 accent-rose-600"
                  />
                  Bloquer la chambre en Maintenance
                </label>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAnomalyTarget(null)}
                className="min-h-[40px] rounded-xl border border-[var(--rm-border)] px-4 py-2 text-xs font-semibold text-[var(--rm-ink)] cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={busyId === anomalyTarget.id}
                className="min-h-[40px] rounded-xl bg-rose-700 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Envoyer le signalement
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
