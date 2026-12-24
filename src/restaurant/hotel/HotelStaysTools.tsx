import React, { useCallback, useEffect, useState } from 'react';
import {
  FileText,
  Mail,
  Moon,
  Printer,
  Send,
  X,
} from 'lucide-react';
import { apiFetch, getStoredToken } from '../../services/api';
import { useToast } from '../../components/Toast';
import { formatFcfa } from '../../utils/format';
import {
  HOTEL_BOARD_PLAN_LABELS,
  HOTEL_FOLIO_CATEGORY_LABELS,
  HOTEL_MESSAGE_EVENT_LABELS,
  HOTEL_PAYMENT_METHOD_LABELS,
  type HotelMessageChannel,
  type HotelMessageEventType,
  type HotelMessageLog,
  type HotelNightAudit,
  type HotelSettings,
  type HotelStay,
} from '../../shared/hotel';
import { formatShortDateFr, todayIsoDate } from './hotelUi';

export async function downloadPoliceRegisterCsv(): Promise<void> {
  const token = getStoredToken();
  const res = await fetch('/api/restaurant/hotel/police-register.csv', {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    credentials: 'include',
  });
  if (!res.ok) throw new Error('Export registre de police impossible.');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `registre-voyageurs-${todayIsoDate()}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

interface InvoicePayload {
  invoiceNumber: string;
  issuedAt: string;
  settings: HotelSettings;
  stay: HotelStay;
  hotelItems?: HotelStay['folioItems'];
  restaurantItems?: HotelStay['folioItems'];
  hotelSubtotalXof?: number;
  restaurantSubtotalXof?: number;
  htAmountXof: number;
  vatRatePercent: number;
  vatAmountXof: number;
  cityTaxTotalXof: number;
  grandTotalXof: number;
  balanceWithTaxXof: number;
}

export function HotelInvoiceModal({
  stayId,
  onClose,
}: {
  stayId: string;
  onClose: () => void;
}) {
  const { notify } = useToast();
  const [data, setData] = useState<InvoicePayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiFetch<{ invoice: InvoicePayload }>(`/api/restaurant/hotel/stays/${stayId}/invoice`)
      .then((res) => setData(res.invoice))
      .catch((err) => {
        notify(err instanceof Error ? err.message : 'Erreur chargement facture.', 'error');
        onClose();
      })
      .finally(() => setLoading(false));
  }, [stayId, notify, onClose]);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 overflow-y-auto">
      <div className="w-full max-w-2xl rounded-2xl border border-[var(--rm-border)] bg-white text-slate-900 shadow-2xl overflow-hidden my-6">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50 print:hidden">
          <div className="flex items-center gap-2 font-extrabold text-sm">
            <FileText className="w-4 h-4 text-[#2E8A73] dark:text-[#56C0A6]" />
            <span>Facture Folio imprimable / PDF</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#2E8A73] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#23725E]"
            >
              <Printer className="w-3.5 h-3.5" />
              Imprimer / Enregistrer PDF
            </button>
            <button type="button" onClick={onClose} className="p-1 text-slate-500">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {loading || !data ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Préparation de la facture...
          </div>
        ) : (
          <div className="p-6 space-y-5 text-xs">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  {data.settings.hotelName}
                </h2>
                <p className="text-slate-600">{data.settings.hotelAddress}</p>
                <p className="text-slate-600">
                  {data.settings.hotelPhone}
                  {data.settings.hotelEmail ? ` • ${data.settings.hotelEmail}` : ''}
                </p>
              </div>
              <div className="text-right">
                <div className="text-sm font-extrabold text-slate-900">
                  FACTURE {data.invoiceNumber}
                </div>
                <div className="text-slate-500">
                  Émise le {formatShortDateFr(data.issuedAt)}
                </div>
                <div className="text-slate-500">Séjour : {data.stay.reference}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 bg-slate-50 rounded-xl p-3.5">
              <div>
                <div className="text-[10px] font-bold uppercase text-slate-500">Client</div>
                <div className="font-extrabold text-sm">{data.stay.guestName}</div>
                <div className="text-slate-600">
                  {data.stay.guestPhone} {data.stay.guestEmail ? `• ${data.stay.guestEmail}` : ''}
                </div>
                {data.stay.guestIdNumber && (
                  <div className="text-slate-600">
                    Pièce : {data.stay.guestIdType} {data.stay.guestIdNumber}
                  </div>
                )}
              </div>
              <div className="text-right">
                <div className="text-[10px] font-bold uppercase text-slate-500">Séjour</div>
                <div className="font-extrabold">
                  Chambre {data.stay.roomNumber} ({data.stay.roomTypeName})
                </div>
                <div className="text-slate-600">
                  {formatShortDateFr(data.stay.checkInDate)} →{' '}
                  {formatShortDateFr(data.stay.checkOutDate)} ({data.stay.nightsCount} nuit
                  {data.stay.nightsCount > 1 ? 's' : ''})
                </div>
                <div className="text-slate-600">
                  Formule : {HOTEL_BOARD_PLAN_LABELS[data.stay.boardPlan || 'RO']}
                </div>
              </div>
            </div>

            {(() => {
              const allItems = data.stay.folioItems || [];
              const restoItems =
                data.restaurantItems ||
                allItems.filter(
                  (i) =>
                    Boolean(i.linkedOrderId) ||
                    i.category === 'ROOM_SERVICE' ||
                    i.category === 'BREAKFAST' ||
                    i.category === 'MINIBAR',
                );
              const hotelItems =
                data.hotelItems ||
                allItems.filter(
                  (i) =>
                    !i.linkedOrderId &&
                    i.category !== 'ROOM_SERVICE' &&
                    i.category !== 'BREAKFAST' &&
                    i.category !== 'MINIBAR',
                );
              const hotelSub =
                data.hotelSubtotalXof ?? hotelItems.reduce((s, i) => s + Number(i.totalXof || 0), 0);
              const restoSub =
                data.restaurantSubtotalXof ?? restoItems.reduce((s, i) => s + Number(i.totalXof || 0), 0);

              return (
                <div className="space-y-4">
                  <div>
                    <div className="flex items-center justify-between border-b border-teal-200 pb-1 mb-1">
                      <span className="text-[11px] font-extrabold uppercase text-teal-700">
                        Hébergement & Prestations Hôtel
                      </span>
                      <span className="font-extrabold text-teal-800">{formatFcfa(hotelSub)}</span>
                    </div>
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                          <th className="py-1.5">Prestation</th>
                          <th className="py-1.5 text-center">Qté</th>
                          <th className="py-1.5 text-right">P.U.</th>
                          <th className="py-1.5 text-right">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {hotelItems.map((item) => (
                          <tr key={item.id}>
                            <td className="py-1.5">
                              <div className="font-semibold">{item.description}</div>
                              <div className="text-[10px] text-slate-500">
                                {HOTEL_FOLIO_CATEGORY_LABELS[item.category]}
                              </div>
                            </td>
                            <td className="py-1.5 text-center">{item.quantity}</td>
                            <td className="py-1.5 text-right">{formatFcfa(item.unitPriceXof)}</td>
                            <td className="py-1.5 text-right font-bold">{formatFcfa(item.totalXof)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {restoItems.length > 0 && (
                    <div>
                      <div className="flex items-center justify-between border-b border-orange-200 pb-1 mb-1">
                        <span className="text-[11px] font-extrabold uppercase text-orange-700">
                          Prestations Restauration (Imputées sur la chambre)
                        </span>
                        <span className="font-extrabold text-orange-800">{formatFcfa(restoSub)}</span>
                      </div>
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                            <th className="py-1.5">Prestation / Commande</th>
                            <th className="py-1.5 text-center">Qté</th>
                            <th className="py-1.5 text-right">P.U.</th>
                            <th className="py-1.5 text-right">Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {restoItems.map((item) => (
                            <tr key={item.id}>
                              <td className="py-1.5">
                                <div className="font-semibold">{item.description}</div>
                                <div className="text-[10px] text-slate-500">
                                  {HOTEL_FOLIO_CATEGORY_LABELS[item.category]}
                                  {item.linkedOrderId ? ` • Réf. resto : ${item.linkedOrderId}` : ''}
                                </div>
                              </td>
                              <td className="py-1.5 text-center">{item.quantity}</td>
                              <td className="py-1.5 text-right">{formatFcfa(item.unitPriceXof)}</td>
                              <td className="py-1.5 text-right font-bold">{formatFcfa(item.totalXof)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <div className="flex justify-end">
                    <div className="w-full max-w-xs space-y-1.5 border-t border-slate-200 pt-3">
                      <div className="flex justify-between text-slate-700 font-semibold">
                        <span>Sous-total Hôtel</span>
                        <span>{formatFcfa(hotelSub)}</span>
                      </div>
                      {restoSub > 0 && (
                        <div className="flex justify-between text-orange-700 font-semibold">
                          <span>Sous-total Restauration</span>
                          <span>{formatFcfa(restoSub)}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-slate-600">
                        <span>Total HT</span>
                        <span>{formatFcfa(data.htAmountXof)}</span>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span>TVA ({data.vatRatePercent}%)</span>
                        <span>{formatFcfa(data.vatAmountXof)}</span>
                      </div>
                      {data.cityTaxTotalXof > 0 && (
                        <div className="flex justify-between text-slate-600">
                          <span>Taxe de séjour</span>
                          <span>{formatFcfa(data.cityTaxTotalXof)}</span>
                        </div>
                      )}
                      <div className="flex justify-between font-extrabold text-sm border-t border-slate-300 pt-1.5">
                        <span>Total Global Séjour TTC</span>
                        <span>{formatFcfa(data.grandTotalXof)}</span>
                      </div>
                      <div className="flex justify-between text-emerald-700 font-bold">
                        <span>Total payé</span>
                        <span>{formatFcfa(data.stay.totalPaidXof)}</span>
                      </div>
                      <div className="flex justify-between font-extrabold text-rose-600">
                        <span>Solde restant</span>
                        <span>{formatFcfa(data.balanceWithTaxXof)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {(data.stay.payments || []).length > 0 && (
              <div className="border-t border-slate-200 pt-3">
                <div className="text-[10px] font-bold uppercase text-slate-500 mb-1.5">
                  Paiements reçus
                </div>
                <div className="space-y-1">
                  {(data.stay.payments || []).map((p) => (
                    <div key={p.id} className="flex justify-between text-slate-600">
                      <span>
                        {formatShortDateFr(p.createdAt)} — {HOTEL_PAYMENT_METHOD_LABELS[p.method]}
                        {p.reference ? ` (${p.reference})` : ''}
                      </span>
                      <span className="font-bold text-slate-900">{formatFcfa(p.amountXof)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {data.settings.receiptFooter && (
              <div className="border-t border-slate-200 pt-3 text-center text-[10px] text-slate-500">
                {data.settings.receiptFooter}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function HotelNightAuditModal({
  onClose,
  onRun,
}: {
  onClose: () => void;
  onRun: () => void;
}) {
  const { notify } = useToast();
  const [audits, setAudits] = useState<HotelNightAudit[]>([]);
  const [auditDate, setAuditDate] = useState(todayIsoDate());
  const [markNoShows, setMarkNoShows] = useState(true);
  const [notes, setNotes] = useState('');
  const [running, setRunning] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<{ audits: HotelNightAudit[] }>(
        '/api/restaurant/hotel/night-audits',
      );
      setAudits(res.audits || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setRunning(true);
      await apiFetch('/api/restaurant/hotel/night-audits', {
        method: 'POST',
        body: JSON.stringify({ auditDate, markNoShows, notes }),
      });
      notify('Clôture de nuit exécutée avec succès.', 'success');
      setNotes('');
      await load();
      onRun();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Clôture impossible.', 'error');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-2xl rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--rm-border)]">
          <div className="flex items-center gap-2">
            <Moon className="w-4 h-4 text-[#2E8A73] dark:text-[#56C0A6]" />
            <h3 className="text-sm font-extrabold text-[var(--rm-ink)]">
              Clôture de nuit (Night Audit)
            </h3>
          </div>
          <button type="button" onClick={onClose}>
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[78vh] overflow-y-auto text-xs">
          <form
            onSubmit={handleRun}
            className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-surface-muted)]/40 p-4 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold mb-1">Date de clôture</label>
                <input
                  type="date"
                  value={auditDate}
                  onChange={(e) => setAuditDate(e.target.value)}
                  className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2"
                />
              </div>
              <div className="flex items-end pb-1">
                <label className="inline-flex items-center gap-2 font-bold">
                  <input
                    type="checkbox"
                    checked={markNoShows}
                    onChange={(e) => setMarkNoShows(e.target.checked)}
                    className="accent-[#2E8A73]"
                  />
                  Marquer les arrivées non présentées en No-Show
                </label>
              </div>
            </div>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Observations de garde / réception..."
              className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2"
            />
            <button
              type="submit"
              disabled={running}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2E8A73] px-4 py-2 font-bold text-white hover:bg-[#23725E] disabled:opacity-60"
            >
              <Moon className="w-3.5 h-3.5" />
              {running ? 'Exécution...' : 'Lancer la clôture de nuit'}
            </button>
          </form>

          <div className="space-y-2">
            <h4 className="font-extrabold text-[var(--rm-ink)]">Historique des clôtures</h4>
            {audits.length === 0 ? (
              <p className="text-[var(--rm-ink-muted)] py-3">Aucune clôture enregistrée.</p>
            ) : (
              <div className="divide-y divide-[var(--rm-border)] rounded-xl border border-[var(--rm-border)]">
                {audits.map((a) => (
                  <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                    <div>
                      <div className="font-extrabold">{formatShortDateFr(a.auditDate)}</div>
                      <div className="text-[11px] text-[var(--rm-ink-muted)]">
                        {a.occupiedRoomsCount}/{a.totalRoomsCount} chambres ({a.occupancyRatePercent}%) • {a.noShowsMarked} no-show(s)
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-[#1B5B4B] dark:text-[#56C0A6]">
                        Revenu nuit : {formatFcfa(a.nightRevenueXof)}
                      </div>
                      <div className="text-[11px] text-rose-600">
                        Créances : {a.pendingBalancesCount} ({formatFcfa(a.pendingBalancesTotalXof)})
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function HotelStayMessagesModal({
  stay,
  onClose,
}: {
  stay: HotelStay;
  onClose: () => void;
}) {
  const { notify } = useToast();
  const [messages, setMessages] = useState<HotelMessageLog[]>([]);
  const [channel, setChannel] = useState<HotelMessageChannel>('WHATSAPP');
  const [eventType, setEventType] = useState<HotelMessageEventType>('BOOKING_CONFIRM');
  const [recipient, setRecipient] = useState(stay.guestPhone || stay.guestEmail || '');
  const [body, setBody] = useState(
    `Bonjour ${stay.guestName}, votre séjour ${stay.reference} (chambre ${stay.roomNumber}, du ${formatShortDateFr(stay.checkInDate)} au ${formatShortDateFr(stay.checkOutDate)}) est confirmé. À très bientôt !`,
  );
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<{ messages: HotelMessageLog[] }>(
        `/api/restaurant/hotel/messages?stayId=${stay.id}`,
      );
      setMessages(res.messages || []);
    } catch {
      // ignore
    }
  }, [stay.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const applyTemplate = (ev: HotelMessageEventType) => {
    setEventType(ev);
    if (ev === 'BOOKING_CONFIRM') {
      setBody(
        `Bonjour ${stay.guestName}, votre réservation ${stay.reference} (ch. ${stay.roomNumber}, ${formatShortDateFr(stay.checkInDate)} → ${formatShortDateFr(stay.checkOutDate)}) est confirmée.`,
      );
    } else if (ev === 'PRE_ARRIVAL') {
      setBody(
        `Bonjour ${stay.guestName}, nous vous attendons le ${formatShortDateFr(stay.checkInDate)} pour votre séjour (réf. ${stay.reference}). Merci de préparer votre pièce d’identité.`,
      );
    } else if (ev === 'CHECK_OUT_RECEIPT') {
      setBody(
        `Merci pour votre séjour ${stay.guestName} ! Facturé : ${formatFcfa(stay.totalChargesXof)}, Payé : ${formatFcfa(stay.totalPaidXof)}, Solde : ${formatFcfa(stay.balanceDueXof)}.`,
      );
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSending(true);
      await apiFetch('/api/restaurant/hotel/messages', {
        method: 'POST',
        body: JSON.stringify({
          stayId: stay.id,
          channel,
          eventType,
          recipient,
          subject: HOTEL_MESSAGE_EVENT_LABELS[eventType],
          body,
        }),
      });
      notify('Message enregistré dans le journal client.', 'success');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Envoi impossible.', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-[var(--rm-border)] bg-[var(--rm-surface)] overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--rm-border)]">
          <div className="flex items-center gap-2 text-sm font-extrabold">
            <Mail className="w-4 h-4 text-[#2E8A73] dark:text-[#56C0A6]" />
            <span>Notifications client — {stay.reference}</span>
          </div>
          <button type="button" onClick={onClose}>
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
          <form onSubmit={handleSend} className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={channel}
                onChange={(e) => {
                  const ch = e.target.value as HotelMessageChannel;
                  setChannel(ch);
                  setRecipient(ch === 'EMAIL' ? stay.guestEmail : stay.guestPhone);
                }}
                className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2"
              >
                <option value="WHATSAPP">WhatsApp</option>
                <option value="SMS">SMS</option>
                <option value="EMAIL">E-mail</option>
              </select>
              <select
                value={eventType}
                onChange={(e) => applyTemplate(e.target.value as HotelMessageEventType)}
                className="rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2"
              >
                {Object.entries(HOTEL_MESSAGE_EVENT_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <input
              required
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              placeholder="Téléphone ou email"
              className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2"
            />
            <textarea
              required
              rows={3}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="w-full rounded-xl border border-[var(--rm-border)] bg-[var(--rm-bg)] px-3 py-2"
            />
            <button
              type="submit"
              disabled={sending}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2E8A73] px-4 py-2 font-bold text-white"
            >
              <Send className="w-3.5 h-3.5" />
              {sending ? 'Envoi...' : 'Enregistrer & envoyer'}
            </button>
          </form>

          <div className="space-y-1.5 border-t border-[var(--rm-border)] pt-3">
            <div className="font-bold text-[var(--rm-ink-muted)]">Historique ({messages.length})</div>
            {messages.map((m) => (
              <div
                key={m.id}
                className="rounded-xl border border-[var(--rm-border)] p-2.5 space-y-1"
              >
                <div className="flex justify-between font-bold">
                  <span>
                    {m.channel} • {HOTEL_MESSAGE_EVENT_LABELS[m.eventType]}
                  </span>
                  <span className="text-[10px] text-[var(--rm-ink-muted)]">
                    {formatShortDateFr(m.createdAt)}
                  </span>
                </div>
                <div className="text-[var(--rm-ink-muted)]">{m.body}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
