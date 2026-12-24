import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  Plus,
  RefreshCw,
  Search,
  Star,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { RestaurantLayout } from '../RestaurantLayout';
import { useAuth } from '../../app/providers/AuthProvider';
import { useToast } from '../../components/Toast';
import { apiFetch } from '../../services/api';
import { formatFcfa } from '../../utils/format';
import {
  HOTEL_ID_TYPE_LABELS,
  type HotelCompany,
  type HotelGuest,
  type HotelIdType,
} from '../../shared/hotel';

type CrmTab = 'guests' | 'companies';

export function HotelGuestsPage() {
  const { can } = useAuth();
  const { notify } = useToast();
  const canWrite = can('hotel:write');
  const canManage = can('hotel:manage');

  const [tab, setTab] = useState<CrmTab>('guests');
  const [search, setSearch] = useState('');
  const [guests, setGuests] = useState<HotelGuest[]>([]);
  const [companies, setCompanies] = useState<HotelCompany[]>([]);
  const [loading, setLoading] = useState(true);

  // Guest modal
  const [guestModal, setGuestModal] = useState(false);
  const [editingGuest, setEditingGuest] = useState<HotelGuest | null>(null);
  const [guestForm, setGuestForm] = useState({
    fullName: '',
    phone: '',
    email: '',
    idType: 'CNI' as HotelIdType,
    idNumber: '',
    nationality: '',
    vipStatus: false,
    blacklisted: false,
    preferences: '',
    notes: '',
  });

  // Company modal
  const [companyModal, setCompanyModal] = useState(false);
  const [editingCompany, setEditingCompany] = useState<HotelCompany | null>(null);
  const [companyForm, setCompanyForm] = useState({
    name: '',
    contactName: '',
    email: '',
    phone: '',
    taxId: '',
    discountPercent: 0,
    creditLimitXof: 0,
    billingAddress: '',
    notes: '',
    active: true,
  });

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      const [gRes, cRes] = await Promise.all([
        apiFetch<{ guests: HotelGuest[] }>(`/api/restaurant/hotel/guests${qs}`),
        apiFetch<{ companies: HotelCompany[] }>('/api/restaurant/hotel/companies'),
      ]);
      setGuests(gRes.guests || []);
      setCompanies(cRes.companies || []);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur chargement CRM.', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, notify]);

  useEffect(() => {
    void load();
  }, [load]);

  const openNewGuest = () => {
    setEditingGuest(null);
    setGuestForm({
      fullName: '',
      phone: '',
      email: '',
      idType: 'CNI',
      idNumber: '',
      nationality: '',
      vipStatus: false,
      blacklisted: false,
      preferences: '',
      notes: '',
    });
    setGuestModal(true);
  };

  const openEditGuest = (g: HotelGuest) => {
    setEditingGuest(g);
    setGuestForm({
      fullName: g.fullName,
      phone: g.phone,
      email: g.email,
      idType: g.idType,
      idNumber: g.idNumber,
      nationality: g.nationality,
      vipStatus: g.vipStatus,
      blacklisted: g.blacklisted,
      preferences: g.preferences,
      notes: g.notes,
    });
    setGuestModal(true);
  };

  const saveGuest = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingGuest) {
        await apiFetch(`/api/restaurant/hotel/guests/${editingGuest.id}`, {
          method: 'PATCH',
          body: JSON.stringify(guestForm),
        });
        notify('Fiche client mise à jour.', 'success');
      } else {
        await apiFetch('/api/restaurant/hotel/guests', {
          method: 'POST',
          body: JSON.stringify(guestForm),
        });
        notify('Client ajouté au CRM.', 'success');
      }
      setGuestModal(false);
      void load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Enregistrement impossible.', 'error');
    }
  };

  const removeGuest = async (id: string) => {
    try {
      await apiFetch(`/api/restaurant/hotel/guests/${id}`, { method: 'DELETE' });
      notify('Fiche supprimée.', 'info');
      void load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Suppression impossible.', 'error');
    }
  };

  const openNewCompany = () => {
    setEditingCompany(null);
    setCompanyForm({
      name: '',
      contactName: '',
      email: '',
      phone: '',
      taxId: '',
      discountPercent: 10,
      creditLimitXof: 500000,
      billingAddress: '',
      notes: '',
      active: true,
    });
    setCompanyModal(true);
  };

  const openEditCompany = (c: HotelCompany) => {
    setEditingCompany(c);
    setCompanyForm({
      name: c.name,
      contactName: c.contactName,
      email: c.email,
      phone: c.phone,
      taxId: c.taxId,
      discountPercent: c.discountPercent,
      creditLimitXof: c.creditLimitXof,
      billingAddress: c.billingAddress,
      notes: c.notes,
      active: c.active,
    });
    setCompanyModal(true);
  };

  const saveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingCompany) {
        await apiFetch(`/api/restaurant/hotel/companies/${editingCompany.id}`, {
          method: 'PATCH',
          body: JSON.stringify(companyForm),
        });
        notify('Compte entreprise mis à jour.', 'success');
      } else {
        await apiFetch('/api/restaurant/hotel/companies', {
          method: 'POST',
          body: JSON.stringify(companyForm),
        });
        notify('Compte entreprise créé.', 'success');
      }
      setCompanyModal(false);
      void load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Enregistrement impossible.', 'error');
    }
  };

  const removeCompany = async (id: string) => {
    try {
      await apiFetch(`/api/restaurant/hotel/companies/${id}`, { method: 'DELETE' });
      notify('Compte entreprise supprimé.', 'info');
      void load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Suppression impossible.', 'error');
    }
  };

  return (
    <RestaurantLayout
      title="Clients & Entreprises"
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface)] px-3 py-2 text-xs font-bold text-[var(--rm-ink)]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          {tab === 'guests' && canWrite && (
            <button
              type="button"
              onClick={openNewGuest}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2E8A73] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#23725E]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nouveau client</span>
            </button>
          )}
          {tab === 'companies' && canManage && (
            <button
              type="button"
              onClick={openNewCompany}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2E8A73] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#23725E]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nouvelle entreprise</span>
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-muted)] p-1">
            <button
              type="button"
              onClick={() => setTab('guests')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold ${
                tab === 'guests'
                  ? 'bg-[var(--rm-surface)] text-[var(--rm-ink)] shadow-sm'
                  : 'text-[var(--rm-ink-muted)]'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              Clients ({guests.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('companies')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold ${
                tab === 'companies'
                  ? 'bg-[var(--rm-surface)] text-[var(--rm-ink)] shadow-sm'
                  : 'text-[var(--rm-ink-muted)]'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              Entreprises & Agences ({companies.length})
            </button>
          </div>

          {tab === 'guests' && (
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[var(--rm-ink-muted)]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher nom, tél., pièce..."
                className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface)] pl-8 pr-3 py-2 text-xs text-[var(--rm-ink)]"
              />
            </div>
          )}
        </div>

        {tab === 'guests' ? (
          <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--rm-surface-muted)] text-[11px] font-bold uppercase text-[var(--rm-ink-muted)]">
                <tr>
                  <th className="px-4 py-3">Client</th>
                  <th className="px-4 py-3">Pièce & nationalité</th>
                  <th className="px-4 py-3">Préférences</th>
                  <th className="px-4 py-3 text-right">Séjours / CA</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--rm-border)]">
                {guests.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[var(--rm-ink-muted)]">
                      Aucune fiche client enregistrée.
                    </td>
                  </tr>
                ) : (
                  guests.map((g) => (
                    <tr key={g.id} className="hover:bg-[var(--rm-surface-muted)]/30">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 font-extrabold text-[var(--rm-ink)]">
                          <span>{g.fullName}</span>
                          {g.vipStatus && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-700">
                              <Star className="w-2.5 h-2.5 fill-current" /> VIP
                            </span>
                          )}
                          {g.blacklisted && (
                            <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] text-rose-700">
                              Bloqué
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[var(--rm-ink-muted)]">
                          {g.phone || '—'} {g.email ? `• ${g.email}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[var(--rm-ink-muted)]">
                        <div>
                          {HOTEL_ID_TYPE_LABELS[g.idType]} {g.idNumber || '—'}
                        </div>
                        <div>{g.nationality || '—'}</div>
                      </td>
                      <td className="px-4 py-3 text-[var(--rm-ink-muted)] max-w-xs truncate">
                        {g.preferences || '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="font-bold text-[var(--rm-ink)]">
                          {g.staysCount || 0} séjour{(g.staysCount || 0) > 1 ? 's' : ''}
                        </div>
                        <div className="text-[11px] text-[#1B5B4B] dark:text-[#56C0A6]">
                          {formatFcfa(g.totalSpentXof || 0)}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          {canWrite && (
                            <button
                              type="button"
                              onClick={() => openEditGuest(g)}
                              className="rounded-lg border border-[var(--rm-border)] px-2.5 py-1 font-bold hover:bg-[var(--rm-surface-muted)]"
                            >
                              Modifier
                            </button>
                          )}
                          {canManage && (
                            <button
                              type="button"
                              onClick={() => void removeGuest(g.id)}
                              className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                              title="Supprimer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--rm-surface-muted)] text-[11px] font-bold uppercase text-[var(--rm-ink-muted)]">
                <tr>
                  <th className="px-4 py-3">Entreprise / Agence</th>
                  <th className="px-4 py-3">Remise & plafond</th>
                  <th className="px-4 py-3 text-right">Facturé / Créances</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--rm-border)]">
                {companies.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-[var(--rm-ink-muted)]">
                      Aucun compte entreprise créé.
                    </td>
                  </tr>
                ) : (
                  companies.map((c) => (
                    <tr key={c.id} className="hover:bg-[var(--rm-surface-muted)]/30">
                      <td className="px-4 py-3">
                        <div className="font-extrabold text-[var(--rm-ink)]">
                          {c.name}{' '}
                          {!c.active && (
                            <span className="ml-1 rounded bg-slate-200 px-1.5 py-0.5 text-[10px]">
                              Inactif
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[var(--rm-ink-muted)]">
                          {c.contactName || '—'} • {c.phone || c.email || '—'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-[#1B5B4B] dark:text-[#56C0A6]">-{c.discountPercent}% négocié</div>
                        <div className="text-[11px] text-[var(--rm-ink-muted)]">
                          Plafond crédit : {formatFcfa(c.creditLimitXof)}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="font-bold text-[var(--rm-ink)]">
                          {formatFcfa(c.totalBilledXof || 0)}
                        </div>
                        <div
                          className={`text-[11px] font-bold ${
                            (c.outstandingBalanceXof || 0) > 0
                              ? 'text-rose-600'
                              : 'text-emerald-600'
                          }`}
                        >
                          Reste : {formatFcfa(c.outstandingBalanceXof || 0)}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {canManage && (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEditCompany(c)}
                              className="rounded-lg border border-[var(--rm-border)] px-2.5 py-1 font-bold hover:bg-[var(--rm-surface-muted)]"
                            >
                              Modifier
                            </button>
                            <button
                              type="button"
                              onClick={() => void removeCompany(c.id)}
                              className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Guest Modal */}
      {guestModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={saveGuest}
            className="w-full max-w-lg rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] overflow-hidden shadow-xl"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--rm-border)]">
              <h3 className="text-sm font-extrabold">
                {editingGuest ? 'Modifier fiche client' : 'Nouvelle fiche client'}
              </h3>
              <button type="button" onClick={() => setGuestModal(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  placeholder="Nom complet *"
                  value={guestForm.fullName}
                  onChange={(e) => setGuestForm({ ...guestForm, fullName: e.target.value })}
                  className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2"
                />
                <input
                  placeholder="Téléphone"
                  value={guestForm.phone}
                  onChange={(e) => setGuestForm({ ...guestForm, phone: e.target.value })}
                  className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="email"
                  placeholder="Email"
                  value={guestForm.email}
                  onChange={(e) => setGuestForm({ ...guestForm, email: e.target.value })}
                  className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2"
                />
                <input
                  placeholder="Nationalité"
                  value={guestForm.nationality}
                  onChange={(e) => setGuestForm({ ...guestForm, nationality: e.target.value })}
                  className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={guestForm.idType}
                  onChange={(e) =>
                    setGuestForm({ ...guestForm, idType: e.target.value as HotelIdType })
                  }
                  className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2"
                >
                  {Object.entries(HOTEL_ID_TYPE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
                <input
                  placeholder="N° pièce d’identité"
                  value={guestForm.idNumber}
                  onChange={(e) => setGuestForm({ ...guestForm, idNumber: e.target.value })}
                  className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2"
                />
              </div>
              <textarea
                rows={2}
                placeholder="Préférences (étage calme, lit king, allergies...)"
                value={guestForm.preferences}
                onChange={(e) => setGuestForm({ ...guestForm, preferences: e.target.value })}
                className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2"
              />
              <div className="flex items-center gap-4">
                <label className="inline-flex items-center gap-1.5 font-bold">
                  <input
                    type="checkbox"
                    checked={guestForm.vipStatus}
                    onChange={(e) => setGuestForm({ ...guestForm, vipStatus: e.target.checked })}
                    className="accent-amber-500"
                  />
                  Client VIP
                </label>
                <label className="inline-flex items-center gap-1.5 font-bold text-rose-600">
                  <input
                    type="checkbox"
                    checked={guestForm.blacklisted}
                    onChange={(e) =>
                      setGuestForm({ ...guestForm, blacklisted: e.target.checked })
                    }
                    className="accent-rose-600"
                  />
                  Liste noire
                </label>
              </div>
            </div>
            <div className="flex justify-end gap-2 px-5 py-3 border-t border-[var(--rm-border)]">
              <button
                type="button"
                onClick={() => setGuestModal(false)}
                className="rounded-xl border border-[var(--rm-border)] px-3.5 py-2 text-xs font-bold"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#2E8A73] px-4 py-2 text-xs font-bold text-white"
              >
                Enregistrer
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Company Modal */}
      {companyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={saveCompany}
            className="w-full max-w-lg rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] overflow-hidden shadow-xl"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--rm-border)]">
              <h3 className="text-sm font-extrabold">
                {editingCompany ? 'Modifier entreprise' : 'Nouveau compte entreprise'}
              </h3>
              <button type="button" onClick={() => setCompanyModal(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  placeholder="Raison sociale *"
                  value={companyForm.name}
                  onChange={(e) => setCompanyForm({ ...companyForm, name: e.target.value })}
                  className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2"
                />
                <input
                  placeholder="Interlocuteur"
                  value={companyForm.contactName}
                  onChange={(e) =>
                    setCompanyForm({ ...companyForm, contactName: e.target.value })
                  }
                  className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  placeholder="Téléphone"
                  value={companyForm.phone}
                  onChange={(e) => setCompanyForm({ ...companyForm, phone: e.target.value })}
                  className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2"
                />
                <input
                  type="email"
                  placeholder="Email facturation"
                  value={companyForm.email}
                  onChange={(e) => setCompanyForm({ ...companyForm, email: e.target.value })}
                  className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-[var(--rm-ink-muted)] mb-1">
                    Remise négociée (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={companyForm.discountPercent}
                    onChange={(e) =>
                      setCompanyForm({
                        ...companyForm,
                        discountPercent: Number(e.target.value || 0),
                      })
                    }
                    className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-[var(--rm-ink-muted)] mb-1">
                    Plafond crédit (FCFA)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={companyForm.creditLimitXof}
                    onChange={(e) =>
                      setCompanyForm({
                        ...companyForm,
                        creditLimitXof: Number(e.target.value || 0),
                      })
                    }
                    className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2"
                  />
                </div>
              </div>
              <input
                placeholder="Compte contribuable / RCCM"
                value={companyForm.taxId}
                onChange={(e) => setCompanyForm({ ...companyForm, taxId: e.target.value })}
                className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2"
              />
            </div>
            <div className="flex justify-end gap-2 px-5 py-3 border-t border-[var(--rm-border)]">
              <button
                type="button"
                onClick={() => setCompanyModal(false)}
                className="rounded-xl border border-[var(--rm-border)] px-3.5 py-2 text-xs font-bold"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#2E8A73] px-4 py-2 text-xs font-bold text-white"
              >
                Enregistrer
              </button>
            </div>
          </form>
        </div>
      )}
    </RestaurantLayout>
  );
}
