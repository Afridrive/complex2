import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  KeyRound,
  Plus,
  RefreshCw,
  Shield,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { RestaurantLayout } from '../RestaurantLayout';
import { useAuth } from '../../app/providers/AuthProvider';
import { useToast } from '../../components/Toast';
import { LoadErrorBanner } from '../../components/LoadErrorBanner';
import { PasswordInput } from '../../components/PasswordInput';
import { apiFetch } from '../../services/api';
import { getRoleLabel } from '../../utils/format';
import type { Permission, Role, StaffMember } from '../../types';

const HOTEL_PERM_META: {
  key: Permission;
  label: string;
  description: string;
  group: 'hotel' | 'direction';
}[] = [
  {
    key: 'hotel:read',
    label: 'Accès PMS & consultation',
    description: 'Voir l’aperçu hôtel, les séjours, les chambres et le ménage.',
    group: 'hotel',
  },
  {
    key: 'hotel:write',
    label: 'Réception & housekeeping',
    description: 'Créer des réservations, check-in/out, folios, paiements et statuts ménage.',
    group: 'hotel',
  },
  {
    key: 'hotel:manage',
    label: 'Direction hôtel & tarifs',
    description: 'Créer/modifier les types de chambres, tarifs et chambres physiques.',
    group: 'hotel',
  },
  {
    key: 'finance:read',
    label: 'Lecture Finances Hôtel',
    description: 'Consulter les KPIs ADR/RevPAR, encaissements, dépenses et créances.',
    group: 'direction',
  },
  {
    key: 'finance:write',
    label: 'Écriture Finances Hôtel',
    description: 'Ajouter, modifier ou supprimer les dépenses hôtelières.',
    group: 'direction',
  },
  {
    key: 'settings:read',
    label: 'Lecture Paramètres Hôtel',
    description: 'Consulter les horaires, taxes et règles de séjour de l’hôtel.',
    group: 'direction',
  },
  {
    key: 'settings:write',
    label: 'Modification Paramètres Hôtel',
    description: 'Mettre à jour la configuration générale et fiscale de l’hôtel.',
    group: 'direction',
  },
];

const HOTEL_ROLE_OPTIONS: { role: Role; label: string; hint: string }[] = [
  {
    role: 'MANAGER',
    label: 'Directeur / Gérant Hôtel',
    hint: 'Accès complet PMS, tarifs, finances, équipe et lecture des réglages.',
  },
  {
    role: 'CASHIER',
    label: 'Réceptionniste / Caisse',
    hint: 'Check-in/out, réservations, folios, paiements et statuts ménage.',
  },
  {
    role: 'WAITER',
    label: 'Agent d’accueil / Lecture',
    hint: 'Consultation du planning et des disponibilités de chambres.',
  },
];

function suggestUsername(fullName: string): string {
  return fullName
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/(^\.|\.$)/g, '')
    .slice(0, 30);
}

export function HotelStaffPage() {
  const { can } = useAuth();
  const { notify } = useToast();
  const canManage = can('staff:manage');

  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [ceilings, setCeilings] = useState<Record<string, Permission[]>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<'HOTEL' | 'ALL'>('HOTEL');

  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    fullName: '',
    username: '',
    email: '',
    phone: '',
    role: 'CASHIER' as Role,
    password: '',
    pin: '',
  });

  const [editingMember, setEditingMember] = useState<StaffMember | null>(null);
  const [selectedPerms, setSelectedPerms] = useState<Permission[]>([]);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const res = await apiFetch<{
        staff: StaffMember[];
        roleCeilings: Record<string, Permission[]>;
      }>('/api/restaurant/staff');
      setStaff(res.staff || []);
      setCeilings(res.roleCeilings || {});
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Impossible de charger l’équipe hôtel.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const getEffectivePerms = useCallback(
    (m: StaffMember): Permission[] => {
      const ceiling = ceilings[m.role] || [];
      if (m.role === 'OWNER' || m.role === 'SUPER_ADMIN') {
        return ceiling;
      }
      if (Array.isArray(m.customPermissions) && m.customPermissions.length > 0) {
        return m.customPermissions.filter((p) => ceiling.includes(p));
      }
      return ceiling;
    },
    [ceilings],
  );

  const hasPerm = useCallback(
    (m: StaffMember, perm: Permission) => getEffectivePerms(m).includes(perm),
    [getEffectivePerms],
  );

  const hotelMembers = useMemo(
    () => staff.filter((m) => hasPerm(m, 'hotel:read')),
    [staff, hasPerm],
  );

  const displayedMembers = useMemo(() => {
    if (filterMode === 'ALL') return staff;
    return hotelMembers;
  }, [filterMode, hotelMembers, staff]);

  const stats = useMemo(() => {
    const manageCount = hotelMembers.filter((m) => hasPerm(m, 'hotel:manage')).length;
    const writeCount = hotelMembers.filter(
      (m) => hasPerm(m, 'hotel:write') && !hasPerm(m, 'hotel:manage'),
    ).length;
    const readOnlyCount = hotelMembers.filter(
      (m) => !hasPerm(m, 'hotel:write') && !hasPerm(m, 'hotel:manage'),
    ).length;
    return { total: hotelMembers.length, manageCount, writeCount, readOnlyCount };
  }, [hotelMembers, hasPerm]);

  const openPermissions = (member: StaffMember) => {
    setEditingMember(member);
    setSelectedPerms([...getEffectivePerms(member)]);
  };

  const togglePerm = (perm: Permission) => {
    setSelectedPerms((prev) => {
      const has = prev.includes(perm);
      let next = has ? prev.filter((p) => p !== perm) : [...prev, perm];
      // Enabling write or manage automatically ensures read access
      if (!has && (perm === 'hotel:write' || perm === 'hotel:manage')) {
        if (!next.includes('hotel:read')) next.push('hotel:read');
      }
      if (has && perm === 'hotel:read') {
        next = next.filter((p) => p !== 'hotel:write' && p !== 'hotel:manage');
      }
      return next;
    });
  };

  const handleSavePermissions = async () => {
    if (!editingMember) return;
    try {
      setSaving(true);
      await apiFetch(`/api/restaurant/staff/${editingMember.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ customPermissions: selectedPerms }),
      });
      notify(`Droits hôtel mis à jour pour ${editingMember.fullName}.`, 'success');
      setEditingMember(null);
      void load();
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Erreur lors de la mise à jour des droits.',
        'error',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (member: StaffMember) => {
    const next = member.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    try {
      await apiFetch(`/api/restaurant/staff/${member.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: next }),
      });
      notify(
        next === 'SUSPENDED'
          ? `${member.fullName} suspendu.`
          : `${member.fullName} réactivé.`,
        'info',
      );
      void load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Action impossible.', 'error');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      const payload = {
        fullName: form.fullName.trim(),
        username: (form.username.trim() || suggestUsername(form.fullName)).toLowerCase(),
        phone: form.phone.trim(),
        role: form.role,
        password: form.password,
        pin: form.pin.trim() || undefined,
        ...(form.email.trim() ? { email: form.email.trim() } : {}),
      };
      await apiFetch('/api/restaurant/staff', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      notify('Membre ajouté à l’équipe hôtel.', 'success');
      setShowAdd(false);
      setForm({
        fullName: '',
        username: '',
        email: '',
        phone: '',
        role: 'CASHIER',
        password: '',
        pin: '',
      });
      void load();
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Impossible d’ajouter le collaborateur.',
        'error',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <RestaurantLayout
      title="Équipe Hôtel"
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface)] px-3 py-2 text-xs font-bold text-[var(--rm-ink)] hover:bg-[var(--rm-surface-muted)]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualiser</span>
          </button>
          {canManage && (
            <button
              type="button"
              onClick={() => setShowAdd(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2E8A73] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#23725E]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Ajouter un membre</span>
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-6">
        {loadError && <LoadErrorBanner message={loadError} onRetry={() => void load()} />}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-4">
            <div className="flex items-center justify-between text-[var(--rm-ink-muted)] text-xs font-semibold">
              <span>Accès hôtel actifs</span>
              <Users className="w-4 h-4 text-[#2E8A73] dark:text-[#56C0A6]" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-[var(--rm-ink)]">{stats.total}</p>
            <p className="mt-1 text-[11px] text-[var(--rm-ink-muted)]">
              Sur {staff.length} compte{staff.length > 1 ? 's' : ''} du complexe
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-4">
            <div className="flex items-center justify-between text-[var(--rm-ink-muted)] text-xs font-semibold">
              <span>Direction hôtel</span>
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-[var(--rm-ink)]">
              {stats.manageCount}
            </p>
            <p className="mt-1 text-[11px] text-[var(--rm-ink-muted)]">
              Chambres, types & tarifs
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-4">
            <div className="flex items-center justify-between text-[var(--rm-ink-muted)] text-xs font-semibold">
              <span>Réception & ménage</span>
              <KeyRound className="w-4 h-4 text-amber-500" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-[var(--rm-ink)]">
              {stats.writeCount}
            </p>
            <p className="mt-1 text-[11px] text-[var(--rm-ink-muted)]">
              Séjours, folios & statuts
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] p-4">
            <div className="flex items-center justify-between text-[var(--rm-ink-muted)] text-xs font-semibold">
              <span>Consultation seule</span>
              <UserCheck className="w-4 h-4 text-sky-500" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-[var(--rm-ink)]">
              {stats.readOnlyCount}
            </p>
            <p className="mt-1 text-[11px] text-[var(--rm-ink-muted)]">
              Planning & disponibilités
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-[var(--rm-border)]">
            <div>
              <h2 className="text-sm font-extrabold text-[var(--rm-ink)]">
                Collaborateurs & habilitations PMS
              </h2>
              <p className="text-xs text-[var(--rm-ink-muted)]">
                Gérez les accès dédiés à la réception, au housekeeping et à la direction hôtelière.
              </p>
            </div>
            <div className="inline-flex rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-muted)] p-1">
              <button
                type="button"
                onClick={() => setFilterMode('HOTEL')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                  filterMode === 'HOTEL'
                    ? 'bg-[var(--rm-surface)] text-[var(--rm-ink)] shadow-sm'
                    : 'text-[var(--rm-ink-muted)] hover:text-[var(--rm-ink)]'
                }`}
              >
                Équipe hôtel ({hotelMembers.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('ALL')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                  filterMode === 'ALL'
                    ? 'bg-[var(--rm-surface)] text-[var(--rm-ink)] shadow-sm'
                    : 'text-[var(--rm-ink-muted)] hover:text-[var(--rm-ink)]'
                }`}
              >
                Tout le complexe ({staff.length})
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[var(--rm-surface-muted)] text-[11px] font-bold uppercase tracking-wider text-[var(--rm-ink-muted)]">
                <tr>
                  <th className="px-5 py-3">Collaborateur</th>
                  <th className="px-4 py-3">Rôle</th>
                  <th className="px-4 py-3">Droits Hôtel</th>
                  <th className="px-4 py-3">Statut</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--rm-border)]">
                {loading ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-5 py-8 text-center text-xs text-[var(--rm-ink-muted)]"
                    >
                      Chargement de l’équipe hôtel...
                    </td>
                  </tr>
                ) : displayedMembers.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-5 py-8 text-center text-xs text-[var(--rm-ink-muted)]"
                    >
                      Aucun collaborateur trouvé dans cette vue.
                    </td>
                  </tr>
                ) : (
                  displayedMembers.map((member) => {
                    const canReadHotel = hasPerm(member, 'hotel:read');
                    const canWriteHotel = hasPerm(member, 'hotel:write');
                    const canManageHotel = hasPerm(member, 'hotel:manage');
                    const isOwner = member.role === 'OWNER';
                    const roleCeiling = ceilings[member.role] || [];
                    const supportsHotel = roleCeiling.includes('hotel:read');

                    return (
                      <tr
                        key={member.id}
                        className="hover:bg-[var(--rm-surface-muted)]/40 transition-colors"
                      >
                        <td className="px-5 py-3.5">
                          <div className="font-bold text-[var(--rm-ink)]">
                            {member.fullName}
                          </div>
                          <div className="text-[11px] text-[var(--rm-ink-muted)]">
                            {member.email || member.username || '—'}
                            {member.phone ? ` • ${member.phone}` : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-xs font-semibold text-[var(--rm-ink)]">
                          {getRoleLabel(member.role)}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap gap-1.5">
                            {canManageHotel ? (
                              <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/10 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                                <CheckCircle2 className="w-3 h-3" />
                                Direction
                              </span>
                            ) : canWriteHotel ? (
                              <span className="inline-flex items-center gap-1 rounded-lg bg-[#2E8A73]/15 px-2 py-0.5 text-[11px] font-bold text-[#1B5B4B] dark:text-[#5EEAD4]">
                                Réception
                              </span>
                            ) : canReadHotel ? (
                              <span className="inline-flex items-center gap-1 rounded-lg bg-sky-500/10 px-2 py-0.5 text-[11px] font-bold text-sky-700 dark:text-sky-300">
                                Lecture
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-lg bg-slate-500/10 px-2 py-0.5 text-[11px] font-semibold text-[var(--rm-ink-muted)]">
                                {supportsHotel ? 'Non attribué' : 'Hors périmètre hôtel'}
                              </span>
                            )}
                            {hasPerm(member, 'finance:read') && (
                              <span className="rounded-lg bg-amber-500/10 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                                Finances
                              </span>
                            )}
                            {hasPerm(member, 'settings:write') && (
                              <span className="rounded-lg bg-violet-500/10 px-2 py-0.5 text-[11px] font-bold text-violet-700 dark:text-violet-300">
                                Réglages
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                              member.status === 'ACTIVE'
                                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                : 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {member.status === 'ACTIVE' ? 'Actif' : 'Suspendu'}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          {canManage && !isOwner ? (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => openPermissions(member)}
                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--rm-border)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--rm-ink)] hover:bg-[var(--rm-surface-muted)]"
                              >
                                <Shield className="w-3.5 h-3.5 text-[#2E8A73] dark:text-[#56C0A6]" />
                                <span>Droits</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleToggleStatus(member)}
                                className="rounded-lg border border-[var(--rm-border)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--rm-ink-muted)] hover:text-[var(--rm-ink)] hover:bg-[var(--rm-surface-muted)]"
                              >
                                {member.status === 'ACTIVE' ? 'Suspendre' : 'Réactiver'}
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-[var(--rm-ink-muted)]">
                              {isOwner ? 'Propriétaire' : '—'}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] px-5 py-4">
          <p className="text-xs text-[var(--rm-ink-muted)]">
            Besoin d’ajuster la politique de check-in, la taxe de séjour ou les finances ?
          </p>
          <div className="flex items-center gap-2">
            {can('finance:read') && (
              <Link
                to="/app/hotel/finance"
                className="rounded-xl border border-[var(--rm-border)] px-3 py-1.5 text-xs font-bold text-[var(--rm-ink)] hover:bg-[var(--rm-surface-muted)]"
              >
                Finances Hôtel
              </Link>
            )}
            {can('settings:read') && (
              <Link
                to="/app/hotel/settings"
                className="rounded-xl bg-[#2E8A73]/15 px-3 py-1.5 text-xs font-bold text-[#1B5B4B] dark:text-[#5EEAD4] hover:bg-[#2E8A73]/25"
              >
                Paramètres Hôtel
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Modal: Permissions hôtel */}
      {editingMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--rm-border)]">
              <div>
                <h3 className="text-sm font-extrabold text-[var(--rm-ink)]">
                  Droits hôtel — {editingMember.fullName}
                </h3>
                <p className="text-[11px] text-[var(--rm-ink-muted)]">
                  Rôle : {getRoleLabel(editingMember.role)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="p-1.5 rounded-lg text-[var(--rm-ink-muted)] hover:bg-[var(--rm-surface-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-2.5 max-h-[65vh] overflow-y-auto">
              {HOTEL_PERM_META.map((meta) => {
                const roleCeiling = ceilings[editingMember.role] || [];
                const allowedByRole = roleCeiling.includes(meta.key);
                const checked = selectedPerms.includes(meta.key);
                return (
                  <label
                    key={meta.key}
                    className={`flex items-start gap-3 rounded-xl border p-3 transition-colors ${
                      allowedByRole
                        ? checked
                          ? 'border-[#2E8A73] bg-[#2E8A73]/5 cursor-pointer'
                          : 'border-[var(--rm-border)] hover:bg-[var(--rm-surface-muted)]/50 cursor-pointer'
                        : 'border-[var(--rm-border)] opacity-50 cursor-not-allowed'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!allowedByRole}
                      onChange={() => togglePerm(meta.key)}
                      className="mt-0.5 h-4 w-4 accent-[#2E8A73]"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[var(--rm-ink)]">{meta.label}</div>
                      <div className="text-[11px] text-[var(--rm-ink-muted)]">
                        {meta.description}
                        {!allowedByRole && ' (Non disponible pour ce rôle)'}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
            <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-[var(--rm-border)] bg-[var(--rm-surface-muted)]/40">
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="rounded-xl border border-[var(--rm-border)] px-3.5 py-2 text-xs font-bold text-[var(--rm-ink)]"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSavePermissions()}
                className="rounded-xl bg-[#2E8A73] px-4 py-2 text-xs font-bold text-white hover:bg-[#23725E] disabled:opacity-60"
              >
                {saving ? 'Enregistrement...' : 'Enregistrer les droits'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Nouveau membre hôtel */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-lg rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] shadow-xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--rm-border)]">
              <h3 className="text-sm font-extrabold text-[var(--rm-ink)]">
                Ajouter un collaborateur hôtel
              </h3>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="p-1.5 rounded-lg text-[var(--rm-ink-muted)] hover:bg-[var(--rm-surface-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-[var(--rm-ink-muted)] mb-1">
                    Nom complet *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.fullName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setForm((prev) => ({
                        ...prev,
                        fullName: val,
                        username: prev.username || suggestUsername(val),
                      }));
                    }}
                    className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2 text-sm text-[var(--rm-ink)]"
                    placeholder="Ex. Awa Diallo"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[var(--rm-ink-muted)] mb-1">
                    Identifiant de connexion *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.username}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, username: e.target.value }))
                    }
                    className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2 text-sm text-[var(--rm-ink)]"
                    placeholder="ex. awa.reception"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-[var(--rm-ink-muted)] mb-1">
                    Téléphone
                  </label>
                  <input
                    type="tel"
                    value={form.phone}
                    onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
                    className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2 text-sm text-[var(--rm-ink)]"
                    placeholder="+225 07..."
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[var(--rm-ink-muted)] mb-1">
                    E-mail (optionnel)
                  </label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
                    className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2 text-sm text-[var(--rm-ink)]"
                    placeholder="awa@hotel.ci"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[var(--rm-ink-muted)] mb-1.5">
                  Profil hôtel *
                </label>
                <div className="space-y-2">
                  {HOTEL_ROLE_OPTIONS.map((opt) => (
                    <label
                      key={opt.role}
                      className={`flex items-start gap-2.5 rounded-xl border p-2.5 cursor-pointer ${
                        form.role === opt.role
                          ? 'border-[#2E8A73] bg-[#2E8A73]/5'
                          : 'border-[var(--rm-border)]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="hotelRole"
                        checked={form.role === opt.role}
                        onChange={() => setForm((prev) => ({ ...prev, role: opt.role }))}
                        className="mt-0.5 accent-[#2E8A73]"
                      />
                      <div>
                        <div className="text-xs font-bold text-[var(--rm-ink)]">{opt.label}</div>
                        <div className="text-[11px] text-[var(--rm-ink-muted)]">{opt.hint}</div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-[var(--rm-ink-muted)] mb-1">
                    Mot de passe *
                  </label>
                  <PasswordInput
                    required
                    minLength={8}
                    value={form.password}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, password: e.target.value }))
                    }
                    className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2 text-sm text-[var(--rm-ink)]"
                    placeholder="Min. 8 caractères"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[var(--rm-ink-muted)] mb-1">
                    Code PIN rapide (4 chiffres)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={form.pin}
                    onChange={(e) => setForm((prev) => ({ ...prev, pin: e.target.value }))}
                    className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2 text-sm text-[var(--rm-ink)]"
                    placeholder="Optionnel"
                  />
                </div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-[var(--rm-border)] bg-[var(--rm-surface-muted)]/40">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="rounded-xl border border-[var(--rm-border)] px-3.5 py-2 text-xs font-bold text-[var(--rm-ink)]"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[#2E8A73] px-4 py-2 text-xs font-bold text-white hover:bg-[#23725E] disabled:opacity-60"
              >
                {saving ? 'Création...' : 'Créer le compte'}
              </button>
            </div>
          </form>
        </div>
      )}
    </RestaurantLayout>
  );
}
