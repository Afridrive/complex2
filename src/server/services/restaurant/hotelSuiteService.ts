import crypto from 'node:crypto';
import type { Knex } from 'knex';
import { type AuthContext, recordAudit } from '../../auth.ts';
import { runWithBypassRls, withTransaction } from '../../knex.ts';
import { broadcastRestaurantEvent } from '../../ws.ts';
import { AppError } from '../errors.ts';
import { assertTenantId, escapeCsvCell } from './shared.ts';
import { addFolioItem, getStayDetail, listStays, recalcStayTotals } from './hotelService.ts';
import { getHotelSettings } from './hotelSettingsService.ts';
import {
  assertNoRoomOverlapOrBlock,
  assertValidStayDates,
  mapBookingDbError,
} from './hotelStayStateMachine.ts';
import {
  buildPricingColumnValues,
  calculateServerPriceQuote,
  CITY_TAX_LINE_PREFIX,
  computeStayPriceQuoteInTrx,
  roundXof,
  syncStayPricingFolioLines,
} from './hotelPricingService.ts';
import { restaurantRepository } from '../../repositories/restaurantRepository.ts';
import {
  computeHotelNights,
  HOTEL_SERVICE_REQUEST_TYPE_LABELS,
  type HotelCompany,
  type HotelGuest,
  type HotelIcalFeed,
  type HotelIcalProvider,
  type HotelIdType,
  type HotelInventoryCategory,
  type HotelInventoryItem,
  type HotelInventoryMovement,
  type HotelInventoryMovementType,
  type HotelMaintenanceCategory,
  type HotelMaintenancePriority,
  type HotelMaintenanceStatus,
  type HotelMaintenanceTicket,
  type HotelMessageChannel,
  type HotelMessageEventType,
  type HotelMessageLog,
  type HotelNightAudit,
  type HotelPriceQuote,
  type HotelRateModifierType,
  type HotelRateRule,
  type HotelRateRuleType,
  type HotelServiceRequest,
  type HotelServiceRequestStatus,
  type HotelServiceRequestType,
  type HotelStay,
} from '../../../shared/hotel.ts';

function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

function toBool(v: unknown, fallback = false): boolean {
  if (v === undefined || v === null) return fallback;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  return String(v) === '1' || String(v).toLowerCase() === 'true';
}

function isSafeExternalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host.endsWith('.internal') ||
      host.endsWith('.local')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

// =========================================================================
// 1. CRM CLIENTS HÔTEL
// =========================================================================

function mapGuestRow(row: Record<string, unknown>): HotelGuest {
  return {
    id: String(row.id),
    restaurantId: String(row.restaurant_id),
    fullName: String(row.full_name),
    phone: String(row.phone || ''),
    email: String(row.email || ''),
    idType: String(row.id_type || 'CNI') as HotelIdType,
    idNumber: String(row.id_number || ''),
    nationality: String(row.nationality || ''),
    vipStatus: toBool(row.vip_status),
    blacklisted: toBool(row.blacklisted),
    preferences: String(row.preferences || ''),
    notes: String(row.notes || ''),
    staysCount: Number(row.stays_count ?? 0),
    totalSpentXof: Math.round(Number(row.total_spent_xof ?? 0)),
    lastStayDate: row.last_stay_date ? String(row.last_stay_date) : null,
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
  };
}

export async function listGuests(rid: string, search?: string): Promise<HotelGuest[]> {
  assertTenantId(rid);
  const { rows, staysRows } = await withTransaction(async (trx) => {
    let query = trx('hotel_guests').where({ restaurant_id: rid }).orderBy('full_name', 'asc');
    if (search && search.trim()) {
      const like = `%${search.trim().toLowerCase()}%`;
      query = query.andWhere((qb) => {
        qb.whereRaw('LOWER(full_name) LIKE ?', [like])
          .orWhereRaw('LOWER(phone) LIKE ?', [like])
          .orWhereRaw('LOWER(email) LIKE ?', [like])
          .orWhereRaw('LOWER(id_number) LIKE ?', [like]);
      });
    }
    const gRows = (await query) as Record<string, unknown>[];
    const sRows = (await trx('hotel_stays')
      .where({ restaurant_id: rid })
      .whereNotIn('status', ['CANCELLED'])
      .select('guest_id', 'guest_phone', 'guest_name', 'total_charges_xof', 'check_in_date')) as Record<
      string,
      unknown
    >[];
    return { rows: gRows, staysRows: sRows };
  });

  const statsByGuestId = new Map<string, { count: number; total: number; lastDate: string | null }>();
  for (const s of staysRows) {
    const gid = s.guest_id ? String(s.guest_id) : '';
    if (!gid) continue;
    const prev = statsByGuestId.get(gid) || { count: 0, total: 0, lastDate: null };
    prev.count += 1;
    prev.total += Math.round(Number(s.total_charges_xof || 0));
    const d = String(s.check_in_date || '');
    if (!prev.lastDate || d > prev.lastDate) prev.lastDate = d;
    statsByGuestId.set(gid, prev);
  }

  return rows.map((row) => {
    const g = mapGuestRow(row);
    const st = statsByGuestId.get(g.id);
    if (st) {
      g.staysCount = st.count;
      g.totalSpentXof = st.total;
      g.lastStayDate = st.lastDate;
    }
    return g;
  });
}

export async function createGuest(
  rid: string,
  auth: AuthContext,
  input: Partial<HotelGuest> & { fullName: string },
): Promise<HotelGuest> {
  assertTenantId(rid);
  const id = newId('hgu');
  const now = new Date().toISOString();
  const row = {
    id,
    restaurant_id: rid,
    full_name: input.fullName.trim(),
    phone: (input.phone || '').trim(),
    email: (input.email || '').trim(),
    id_type: input.idType || 'CNI',
    id_number: (input.idNumber || '').trim(),
    nationality: (input.nationality || '').trim(),
    vip_status: input.vipStatus ? 1 : 0,
    blacklisted: input.blacklisted ? 1 : 0,
    preferences: (input.preferences || '').trim(),
    notes: (input.notes || '').trim(),
    created_at: now,
    updated_at: now,
  };
  await withTransaction(async (trx) => {
    await trx('hotel_guests').insert(row);
    await recordAudit(trx, {
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.role,
      restaurantId: rid,
      action: 'HOTEL_GUEST_CREATED',
      targetType: 'HOTEL_GUEST',
      targetId: id,
      details: row.full_name,
    });
  });
  return mapGuestRow(row);
}

export async function updateGuest(
  rid: string,
  auth: AuthContext,
  id: string,
  input: Partial<HotelGuest>,
): Promise<HotelGuest> {
  assertTenantId(rid);
  const updated = await withTransaction(async (trx) => {
    const existing = (await trx('hotel_guests').where({ id, restaurant_id: rid }).first()) as
      | Record<string, unknown>
      | undefined;
    if (!existing) throw new AppError(404, 'Fiche client introuvable.');
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (input.fullName !== undefined) patch.full_name = input.fullName.trim();
    if (input.phone !== undefined) patch.phone = input.phone.trim();
    if (input.email !== undefined) patch.email = input.email.trim();
    if (input.idType !== undefined) patch.id_type = input.idType;
    if (input.idNumber !== undefined) patch.id_number = input.idNumber.trim();
    if (input.nationality !== undefined) patch.nationality = input.nationality.trim();
    if (input.vipStatus !== undefined) patch.vip_status = input.vipStatus ? 1 : 0;
    if (input.blacklisted !== undefined) patch.blacklisted = input.blacklisted ? 1 : 0;
    if (input.preferences !== undefined) patch.preferences = input.preferences.trim();
    if (input.notes !== undefined) patch.notes = input.notes.trim();
    await trx('hotel_guests').where({ id, restaurant_id: rid }).update(patch);
    const next = (await trx('hotel_guests').where({ id, restaurant_id: rid }).first()) as Record<
      string,
      unknown
    >;
    await recordAudit(trx, {
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.role,
      restaurantId: rid,
      action: 'HOTEL_GUEST_UPDATED',
      targetType: 'HOTEL_GUEST',
      targetId: id,
      details: String(next.full_name),
    });
    return next;
  });
  return mapGuestRow(updated);
}

export async function deleteGuest(rid: string, auth: AuthContext, id: string): Promise<void> {
  assertTenantId(rid);
  await withTransaction(async (trx) => {
    const existing = await trx('hotel_guests').where({ id, restaurant_id: rid }).first();
    if (!existing) throw new AppError(404, 'Fiche client introuvable.');
    await trx('hotel_stays').where({ restaurant_id: rid, guest_id: id }).update({ guest_id: null });
    await trx('hotel_guests').where({ id, restaurant_id: rid }).del();
    await recordAudit(trx, {
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.role,
      restaurantId: rid,
      action: 'HOTEL_GUEST_DELETED',
      targetType: 'HOTEL_GUEST',
      targetId: id,
      details: 'Fiche client supprimée',
    });
  });
}

// =========================================================================
// 2. COMPTES ENTREPRISES & AGENCES
// =========================================================================

function mapCompanyRow(row: Record<string, unknown>): HotelCompany {
  return {
    id: String(row.id),
    restaurantId: String(row.restaurant_id),
    name: String(row.name),
    contactName: String(row.contact_name || ''),
    email: String(row.email || ''),
    phone: String(row.phone || ''),
    taxId: String(row.tax_id || ''),
    discountPercent: Number(row.discount_percent || 0),
    creditLimitXof: Math.round(Number(row.credit_limit_xof || 0)),
    billingAddress: String(row.billing_address || ''),
    notes: String(row.notes || ''),
    active: toBool(row.active, true),
    staysCount: 0,
    outstandingBalanceXof: 0,
    totalBilledXof: 0,
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
  };
}

export async function listCompanies(rid: string): Promise<HotelCompany[]> {
  assertTenantId(rid);
  const { rows, stays } = await withTransaction(async (trx) => {
    const cRows = (await trx('hotel_companies')
      .where({ restaurant_id: rid })
      .orderBy('name', 'asc')) as Record<string, unknown>[];
    const sRows = (await trx('hotel_stays')
      .where({ restaurant_id: rid })
      .whereNotNull('company_id')
      .whereNotIn('status', ['CANCELLED'])
      .select('company_id', 'total_charges_xof', 'total_paid_xof')) as Record<string, unknown>[];
    return { rows: cRows, stays: sRows };
  });

  const agg = new Map<string, { count: number; billed: number; outstanding: number }>();
  for (const s of stays) {
    const cid = String(s.company_id || '');
    if (!cid) continue;
    const prev = agg.get(cid) || { count: 0, billed: 0, outstanding: 0 };
    const billed = Math.round(Number(s.total_charges_xof || 0));
    const paid = Math.round(Number(s.total_paid_xof || 0));
    prev.count += 1;
    prev.billed += billed;
    prev.outstanding += Math.max(0, billed - paid);
    agg.set(cid, prev);
  }

  return rows.map((row) => {
    const c = mapCompanyRow(row);
    const st = agg.get(c.id);
    if (st) {
      c.staysCount = st.count;
      c.totalBilledXof = st.billed;
      c.outstandingBalanceXof = st.outstanding;
    }
    return c;
  });
}

export async function createCompany(
  rid: string,
  auth: AuthContext,
  input: Partial<HotelCompany> & { name: string },
): Promise<HotelCompany> {
  assertTenantId(rid);
  const id = newId('hcp');
  const now = new Date().toISOString();
  const row = {
    id,
    restaurant_id: rid,
    name: input.name.trim(),
    contact_name: (input.contactName || '').trim(),
    email: (input.email || '').trim(),
    phone: (input.phone || '').trim(),
    tax_id: (input.taxId || '').trim(),
    discount_percent: Number(input.discountPercent || 0),
    credit_limit_xof: Math.round(Number(input.creditLimitXof || 0)),
    billing_address: (input.billingAddress || '').trim(),
    notes: (input.notes || '').trim(),
    active: input.active !== undefined ? (input.active ? 1 : 0) : 1,
    created_at: now,
    updated_at: now,
  };
  await withTransaction(async (trx) => {
    await trx('hotel_companies').insert(row);
    await recordAudit(trx, {
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.role,
      restaurantId: rid,
      action: 'HOTEL_COMPANY_CREATED',
      targetType: 'HOTEL_COMPANY',
      targetId: id,
      details: row.name,
    });
  });
  return mapCompanyRow(row);
}

export async function updateCompany(
  rid: string,
  auth: AuthContext,
  id: string,
  input: Partial<HotelCompany>,
): Promise<HotelCompany> {
  assertTenantId(rid);
  const updated = await withTransaction(async (trx) => {
    const existing = await trx('hotel_companies').where({ id, restaurant_id: rid }).first();
    if (!existing) throw new AppError(404, 'Compte entreprise introuvable.');
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (input.name !== undefined) patch.name = input.name.trim();
    if (input.contactName !== undefined) patch.contact_name = input.contactName.trim();
    if (input.email !== undefined) patch.email = input.email.trim();
    if (input.phone !== undefined) patch.phone = input.phone.trim();
    if (input.taxId !== undefined) patch.tax_id = input.taxId.trim();
    if (input.discountPercent !== undefined) patch.discount_percent = Number(input.discountPercent);
    if (input.creditLimitXof !== undefined) patch.credit_limit_xof = Math.round(input.creditLimitXof);
    if (input.billingAddress !== undefined) patch.billing_address = input.billingAddress.trim();
    if (input.notes !== undefined) patch.notes = input.notes.trim();
    if (input.active !== undefined) patch.active = input.active ? 1 : 0;
    await trx('hotel_companies').where({ id, restaurant_id: rid }).update(patch);
    const next = (await trx('hotel_companies').where({ id, restaurant_id: rid }).first()) as Record<
      string,
      unknown
    >;
    await recordAudit(trx, {
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.role,
      restaurantId: rid,
      action: 'HOTEL_COMPANY_UPDATED',
      targetType: 'HOTEL_COMPANY',
      targetId: id,
      details: String(next.name),
    });
    return next;
  });
  return mapCompanyRow(updated);
}

export async function deleteCompany(rid: string, auth: AuthContext, id: string): Promise<void> {
  assertTenantId(rid);
  await withTransaction(async (trx) => {
    const existing = await trx('hotel_companies').where({ id, restaurant_id: rid }).first();
    if (!existing) throw new AppError(404, 'Compte entreprise introuvable.');
    await trx('hotel_stays').where({ restaurant_id: rid, company_id: id }).update({ company_id: null });
    await trx('hotel_companies').where({ id, restaurant_id: rid }).del();
    await recordAudit(trx, {
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.role,
      restaurantId: rid,
      action: 'HOTEL_COMPANY_DELETED',
      targetType: 'HOTEL_COMPANY',
      targetId: id,
      details: 'Compte entreprise supprimé',
    });
  });
}

// =========================================================================
// 3. TARIFICATION DYNAMIQUE, SAISONS & CODES PROMO
// =========================================================================

function mapRateRuleRow(row: Record<string, unknown>): HotelRateRule {
  let days: number[] = [];
  try {
    const parsed = JSON.parse(String(row.days_of_week_json || '[]'));
    if (Array.isArray(parsed)) days = parsed.map((n) => Number(n)).filter((n) => n >= 0 && n <= 6);
  } catch {
    days = [];
  }
  return {
    id: String(row.id),
    restaurantId: String(row.restaurant_id),
    name: String(row.name),
    ruleType: String(row.rule_type || 'SEASON') as HotelRateRuleType,
    roomTypeId: row.room_type_id ? String(row.room_type_id) : null,
    roomTypeName: row.room_type_name ? String(row.room_type_name) : undefined,
    startDate: row.start_date ? String(row.start_date) : null,
    endDate: row.end_date ? String(row.end_date) : null,
    daysOfWeek: days,
    minNights: Number(row.min_nights || 1),
    promoCode: String(row.promo_code || ''),
    modifierType: String(row.modifier_type || 'PERCENT') as HotelRateModifierType,
    modifierValue: Number(row.modifier_value || 0),
    active: toBool(row.active, true),
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
  };
}

export async function listRateRules(rid: string): Promise<HotelRateRule[]> {
  assertTenantId(rid);
  return withTransaction(async (trx) => {
    const rows = (await trx('hotel_rate_rules as rr')
      .leftJoin('hotel_room_types as rt', 'rt.id', 'rr.room_type_id')
      .where({ 'rr.restaurant_id': rid })
      .select('rr.*', 'rt.name as room_type_name')
      .orderBy('rr.created_at', 'desc')) as Record<string, unknown>[];
    return rows.map(mapRateRuleRow);
  });
}

export async function createRateRule(
  rid: string,
  auth: AuthContext,
  input: Partial<HotelRateRule> & { name: string; ruleType: HotelRateRuleType; modifierValue: number },
): Promise<HotelRateRule> {
  assertTenantId(rid);
  const id = newId('hrr');
  const now = new Date().toISOString();
  const row = {
    id,
    restaurant_id: rid,
    name: input.name.trim(),
    rule_type: input.ruleType,
    room_type_id: input.roomTypeId || null,
    start_date: input.startDate || null,
    end_date: input.endDate || null,
    days_of_week_json: JSON.stringify(input.daysOfWeek || []),
    min_nights: Math.max(1, Number(input.minNights || 1)),
    promo_code: (input.promoCode || '').trim().toUpperCase(),
    modifier_type: input.modifierType || 'PERCENT',
    modifier_value: Number(input.modifierValue),
    active: input.active !== undefined ? (input.active ? 1 : 0) : 1,
    created_at: now,
    updated_at: now,
  };
  await withTransaction(async (trx) => {
    if (row.room_type_id) {
      const rt = await trx('hotel_room_types')
        .where({ id: row.room_type_id, restaurant_id: rid })
        .first();
      if (!rt) throw new AppError(404, 'Type de chambre introuvable pour cet établissement.');
    }
    await trx('hotel_rate_rules').insert(row);
    await recordAudit(trx, {
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.role,
      restaurantId: rid,
      action: 'HOTEL_RATE_RULE_CREATED',
      targetType: 'HOTEL_RATE_RULE',
      targetId: id,
      details: row.name,
    });
  });
  return mapRateRuleRow(row);
}

export async function updateRateRule(
  rid: string,
  auth: AuthContext,
  id: string,
  input: Partial<HotelRateRule>,
): Promise<HotelRateRule> {
  assertTenantId(rid);
  const updated = await withTransaction(async (trx) => {
    const existing = await trx('hotel_rate_rules').where({ id, restaurant_id: rid }).first();
    if (!existing) throw new AppError(404, 'Règle tarifaire introuvable.');
    if (input.roomTypeId) {
      const rt = await trx('hotel_room_types')
        .where({ id: input.roomTypeId, restaurant_id: rid })
        .first();
      if (!rt) throw new AppError(404, 'Type de chambre introuvable pour cet établissement.');
    }
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (input.name !== undefined) patch.name = input.name.trim();
    if (input.ruleType !== undefined) patch.rule_type = input.ruleType;
    if (input.roomTypeId !== undefined) patch.room_type_id = input.roomTypeId || null;
    if (input.startDate !== undefined) patch.start_date = input.startDate || null;
    if (input.endDate !== undefined) patch.end_date = input.endDate || null;
    if (input.daysOfWeek !== undefined) patch.days_of_week_json = JSON.stringify(input.daysOfWeek);
    if (input.minNights !== undefined) patch.min_nights = Math.max(1, input.minNights);
    if (input.promoCode !== undefined) patch.promo_code = input.promoCode.trim().toUpperCase();
    if (input.modifierType !== undefined) patch.modifier_type = input.modifierType;
    if (input.modifierValue !== undefined) patch.modifier_value = input.modifierValue;
    if (input.active !== undefined) patch.active = input.active ? 1 : 0;
    await trx('hotel_rate_rules').where({ id, restaurant_id: rid }).update(patch);
    const next = (await trx('hotel_rate_rules').where({ id, restaurant_id: rid }).first()) as Record<
      string,
      unknown
    >;
    await recordAudit(trx, {
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.role,
      restaurantId: rid,
      action: 'HOTEL_RATE_RULE_UPDATED',
      targetType: 'HOTEL_RATE_RULE',
      targetId: id,
      details: String(next.name),
    });
    return next;
  });
  return mapRateRuleRow(updated);
}

export async function deleteRateRule(rid: string, auth: AuthContext, id: string): Promise<void> {
  assertTenantId(rid);
  await withTransaction(async (trx) => {
    const existing = await trx('hotel_rate_rules').where({ id, restaurant_id: rid }).first();
    if (!existing) throw new AppError(404, 'Règle tarifaire introuvable.');
    await trx('hotel_rate_rules').where({ id, restaurant_id: rid }).del();
    await recordAudit(trx, {
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.role,
      restaurantId: rid,
      action: 'HOTEL_RATE_RULE_DELETED',
      targetType: 'HOTEL_RATE_RULE',
      targetId: id,
      details: 'Règle tarifaire supprimée',
    });
  });
}

export async function calculatePriceQuote(
  rid: string,
  params: {
    roomTypeId: string;
    checkInDate: string;
    checkOutDate: string;
    promoCode?: string;
    companyId?: string;
    overrideNightlyRateXof?: number | null;
    manualDiscountXof?: number | null;
    manualDiscountReason?: string | null;
  },
  actor?: AuthContext,
): Promise<HotelPriceQuote> {
  return calculateServerPriceQuote(rid, params, actor);
}

// =========================================================================
// 4. TICKETS DE MAINTENANCE
// =========================================================================

function safeParseJsonArray<T>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function mapMaintenanceRow(row: Record<string, unknown>): HotelMaintenanceTicket {
  const laborCostXof = Math.round(Number(row.labor_cost_xof || 0));
  const partsCostXof = Math.round(Number(row.parts_cost_xof || 0));
  const totalCostXof = Math.round(Number(row.total_cost_xof || laborCostXof + partsCostXof));
  return {
    id: String(row.id),
    restaurantId: String(row.restaurant_id),
    roomId: String(row.room_id),
    roomNumber: row.room_number ? String(row.room_number) : undefined,
    title: String(row.title),
    description: String(row.description || ''),
    category: String(row.category || 'OTHER') as HotelMaintenanceCategory,
    priority: String(row.priority || 'MEDIUM') as HotelMaintenancePriority,
    status: String(row.status || 'OPEN') as HotelMaintenanceStatus,
    assignedTo: String(row.assigned_to || ''),
    assignedEmployeeId: row.assigned_employee_id ? String(row.assigned_employee_id) : null,
    photoUrl: String(row.photo_url || ''),
    attachments: safeParseJsonArray(row.attachments_json),
    blockRoom: toBool(row.block_room),
    slaDueAt: row.sla_due_at ? String(row.sla_due_at) : null,
    startedAt: row.started_at ? String(row.started_at) : null,
    laborCostXof,
    partsCostXof,
    totalCostXof,
    partsUsed: safeParseJsonArray(row.parts_used_json),
    resolutionNotes: String(row.resolution_notes || ''),
    validatedByUserId: row.validated_by_user_id ? String(row.validated_by_user_id) : null,
    validatedByName: String(row.validated_by_name || ''),
    validatedAt: row.validated_at ? String(row.validated_at) : null,
    returnToServiceStatus: row.return_to_service_status
      ? String(row.return_to_service_status)
      : null,
    reportedAt: String(row.reported_at || ''),
    resolvedAt: row.resolved_at ? String(row.resolved_at) : null,
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
  };
}

export async function listMaintenanceTickets(
  rid: string,
  status?: HotelMaintenanceStatus,
): Promise<HotelMaintenanceTicket[]> {
  assertTenantId(rid);
  return withTransaction(async (trx) => {
    let query = trx('hotel_maintenance_tickets as mt')
      .leftJoin('hotel_rooms as r', 'r.id', 'mt.room_id')
      .where({ 'mt.restaurant_id': rid })
      .select('mt.*', 'r.number as room_number')
      .orderBy('mt.created_at', 'desc');
    if (status) query = query.andWhere('mt.status', status);
    const rows = (await query) as Record<string, unknown>[];
    return rows.map(mapMaintenanceRow);
  });
}

export async function getRoomMaintenanceHistory(
  rid: string,
  roomId: string,
): Promise<HotelMaintenanceTicket[]> {
  assertTenantId(rid);
  return withTransaction(async (trx) => {
    const room = await trx('hotel_rooms').where({ id: roomId, restaurant_id: rid }).first();
    if (!room) throw new AppError(404, 'Chambre introuvable.');
    const rows = (await trx('hotel_maintenance_tickets as mt')
      .leftJoin('hotel_rooms as r', 'r.id', 'mt.room_id')
      .where({ 'mt.restaurant_id': rid, 'mt.room_id': roomId })
      .select('mt.*', 'r.number as room_number')
      .orderBy('mt.created_at', 'desc')) as Record<string, unknown>[];
    return rows.map(mapMaintenanceRow);
  });
}

function computePartsCost(
  parts: Array<{ name: string; quantity: number; unitCostXof: number }>,
): number {
  return parts.reduce(
    (sum, p) => sum + Math.max(0, Math.round(Number(p.quantity || 0) * Number(p.unitCostXof || 0))),
    0,
  );
}

export async function createMaintenanceTicket(
  rid: string,
  auth: AuthContext,
  input: {
    roomId: string;
    title: string;
    description?: string;
    category?: HotelMaintenanceCategory;
    priority?: HotelMaintenancePriority;
    assignedTo?: string;
    assignedEmployeeId?: string | null;
    photoUrl?: string;
    attachments?: Array<{ name: string; url: string; mimeType?: string }>;
    slaDueAt?: string | null;
    laborCostXof?: number;
    partsUsed?: Array<{ name: string; quantity: number; unitCostXof: number; inventoryItemId?: string | null }>;
    blockRoom?: boolean;
  },
): Promise<HotelMaintenanceTicket> {
  assertTenantId(rid);
  const id = newId('hmt');
  const now = new Date().toISOString();

  const row = await withTransaction(async (trx) => {
    const room = await trx('hotel_rooms').where({ id: input.roomId, restaurant_id: rid }).first();
    if (!room) throw new AppError(404, 'Chambre introuvable.');

    let assignedTo = (input.assignedTo || '').trim();
    let assignedUserId: string | null = null;
    if (input.assignedEmployeeId && (await trx.schema.hasTable('hotel_employees'))) {
      const emp = (await trx('hotel_employees')
        .where({ id: input.assignedEmployeeId, restaurant_id: rid })
        .first()) as Record<string, unknown> | undefined;
      if (!emp) throw new AppError(404, 'Technicien introuvable.');
      assignedTo = String(emp.full_name || assignedTo);
      assignedUserId = emp.linked_user_id ? String(emp.linked_user_id) : null;
    }

    const partsUsed = Array.isArray(input.partsUsed) ? input.partsUsed : [];
    const laborCostXof = Math.max(0, Math.round(Number(input.laborCostXof || 0)));
    const partsCostXof = computePartsCost(partsUsed);
    const totalCostXof = laborCostXof + partsCostXof;
    const attachments = Array.isArray(input.attachments)
      ? input.attachments.map((a) => ({ ...a, uploadedAt: now }))
      : [];
    const photoUrl = (input.photoUrl || attachments[0]?.url || '').trim();

    await trx('hotel_maintenance_tickets').insert({
      id,
      restaurant_id: rid,
      room_id: input.roomId,
      title: input.title.trim(),
      description: (input.description || '').trim(),
      category: input.category || 'OTHER',
      priority: input.priority || 'MEDIUM',
      status: 'OPEN',
      assigned_to: assignedTo,
      assigned_employee_id: input.assignedEmployeeId || null,
      photo_url: photoUrl,
      attachments_json: JSON.stringify(attachments),
      block_room: input.blockRoom ? 1 : 0,
      sla_due_at: input.slaDueAt || null,
      started_at: null,
      labor_cost_xof: laborCostXof,
      parts_cost_xof: partsCostXof,
      total_cost_xof: totalCostXof,
      parts_used_json: JSON.stringify(partsUsed),
      resolution_notes: '',
      validated_by_user_id: null,
      validated_by_name: '',
      validated_at: null,
      return_to_service_status: null,
      reported_at: now,
      resolved_at: null,
      created_at: now,
      updated_at: now,
    });

    if (input.blockRoom) {
      const activeStay = await trx('hotel_stays')
        .where({ restaurant_id: rid, room_id: input.roomId, status: 'CHECKED_IN' })
        .first();
      if (!activeStay) {
        await trx('hotel_rooms')
          .where({ id: input.roomId, restaurant_id: rid })
          .update({
            status: 'MAINTENANCE',
            housekeeping_note: `Maintenance : ${input.title.trim()}`,
            updated_at: now,
          });
      }
    }

    if (await trx.schema.hasTable('hotel_ops_notifications')) {
      await trx('hotel_ops_notifications').insert({
        id: newId('hon'),
        restaurant_id: rid,
        event_type: 'MAINTENANCE_ASSIGNED',
        severity:
          input.priority === 'URGENT' || input.priority === 'HIGH' ? 'URGENT' : 'INFO',
        title: `Maintenance Ch. ${String(room.number)} : ${input.title.trim()}`,
        message: assignedTo ? `Attribué à ${assignedTo}` : 'À attribuer à un technicien',
        target_department: 'MAINTENANCE',
        target_employee_id: input.assignedEmployeeId || null,
        target_user_id: assignedUserId,
        entity_type: 'MAINTENANCE_TICKET',
        entity_id: id,
        is_read: 0,
        read_at: null,
        created_at: now,
      });
    }

    await recordAudit(trx, {
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.role,
      restaurantId: rid,
      action: 'HOTEL_MAINTENANCE_CREATED',
      targetType: 'HOTEL_MAINTENANCE',
      targetId: id,
      details: `${input.title} (blocage: ${Boolean(input.blockRoom)}, coût: ${totalCostXof} XOF)`,
    });

    return (await trx('hotel_maintenance_tickets as mt')
      .leftJoin('hotel_rooms as r', 'r.id', 'mt.room_id')
      .where({ 'mt.id': id, 'mt.restaurant_id': rid })
      .select('mt.*', 'r.number as room_number')
      .first()) as Record<string, unknown>;
  });

  broadcastRestaurantEvent(rid, 'hotel:updated', { scope: 'maintenance', id });
  return mapMaintenanceRow(row);
}

export async function updateMaintenanceTicket(
  rid: string,
  auth: AuthContext,
  id: string,
  input: {
    title?: string;
    description?: string;
    category?: HotelMaintenanceCategory;
    priority?: HotelMaintenancePriority;
    status?: HotelMaintenanceStatus;
    assignedTo?: string;
    assignedEmployeeId?: string | null;
    photoUrl?: string;
    attachments?: Array<{ name: string; url: string; mimeType?: string }>;
    slaDueAt?: string | null;
    laborCostXof?: number;
    partsUsed?: Array<{ name: string; quantity: number; unitCostXof: number; inventoryItemId?: string | null }>;
    resolutionNotes?: string;
    blockRoom?: boolean;
    releaseRoomStatus?: 'AVAILABLE' | 'DIRTY' | 'INSPECTION';
  },
): Promise<HotelMaintenanceTicket> {
  assertTenantId(rid);
  const now = new Date().toISOString();

  const row = await withTransaction(async (trx) => {
    const existing = (await trx('hotel_maintenance_tickets')
      .where({ id, restaurant_id: rid })
      .first()) as Record<string, unknown> | undefined;
    if (!existing) throw new AppError(404, 'Ticket de maintenance introuvable.');

    const patch: Record<string, unknown> = { updated_at: now };
    if (input.title !== undefined) patch.title = input.title.trim();
    if (input.description !== undefined) patch.description = input.description.trim();
    if (input.category !== undefined) patch.category = input.category;
    if (input.priority !== undefined) patch.priority = input.priority;
    if (input.slaDueAt !== undefined) patch.sla_due_at = input.slaDueAt;
    if (input.resolutionNotes !== undefined) patch.resolution_notes = input.resolutionNotes.trim();
    if (input.photoUrl !== undefined) patch.photo_url = input.photoUrl.trim();
    if (input.attachments !== undefined) {
      patch.attachments_json = JSON.stringify(
        input.attachments.map((a) => ({ ...a, uploadedAt: now })),
      );
    }

    if (input.assignedEmployeeId !== undefined) {
      if (input.assignedEmployeeId && (await trx.schema.hasTable('hotel_employees'))) {
        const emp = (await trx('hotel_employees')
          .where({ id: input.assignedEmployeeId, restaurant_id: rid })
          .first()) as Record<string, unknown> | undefined;
        if (!emp) throw new AppError(404, 'Technicien introuvable.');
        patch.assigned_employee_id = input.assignedEmployeeId;
        patch.assigned_to = String(emp.full_name || '');
      } else {
        patch.assigned_employee_id = null;
        if (input.assignedTo !== undefined) patch.assigned_to = input.assignedTo.trim();
      }
    } else if (input.assignedTo !== undefined) {
      patch.assigned_to = input.assignedTo.trim();
    }

    const nextLabor =
      input.laborCostXof !== undefined
        ? Math.max(0, Math.round(Number(input.laborCostXof || 0)))
        : Math.round(Number(existing.labor_cost_xof || 0));
    const nextParts =
      input.partsUsed !== undefined
        ? input.partsUsed
        : safeParseJsonArray<{ name: string; quantity: number; unitCostXof: number }>(
            existing.parts_used_json,
          );
    const nextPartsCost = computePartsCost(nextParts);
    if (input.laborCostXof !== undefined || input.partsUsed !== undefined) {
      patch.labor_cost_xof = nextLabor;
      patch.parts_cost_xof = nextPartsCost;
      patch.total_cost_xof = nextLabor + nextPartsCost;
      if (input.partsUsed !== undefined) {
        patch.parts_used_json = JSON.stringify(input.partsUsed);
      }
    }

    if (input.blockRoom !== undefined) patch.block_room = input.blockRoom ? 1 : 0;
    if (input.status !== undefined) {
      patch.status = input.status;
      if (input.status === 'IN_PROGRESS' && !existing.started_at) {
        patch.started_at = now;
      }
      if (input.status === 'RESOLVED') {
        patch.resolved_at = now;
        if (input.releaseRoomStatus) {
          patch.return_to_service_status = input.releaseRoomStatus;
        }
      } else {
        patch.resolved_at = null;
      }
    }

    await trx('hotel_maintenance_tickets').where({ id, restaurant_id: rid }).update(patch);

    const roomId = String(existing.room_id);
    if (input.status === 'RESOLVED') {
      const otherBlocking = await trx('hotel_maintenance_tickets')
        .where({ restaurant_id: rid, room_id: roomId })
        .andWhere('block_room', '!=', 0)
        .whereNot({ id })
        .whereNot({ status: 'RESOLVED' })
        .first();
      if (!otherBlocking && toBool(existing.block_room)) {
        await trx('hotel_rooms')
          .where({ id: roomId, restaurant_id: rid, status: 'MAINTENANCE' })
          .update({
            status: input.releaseRoomStatus || 'DIRTY',
            housekeeping_note: 'Maintenance terminée',
            updated_at: now,
          });
      }
    } else if (input.blockRoom === true) {
      const activeStay = await trx('hotel_stays')
        .where({ restaurant_id: rid, room_id: roomId, status: 'CHECKED_IN' })
        .first();
      if (!activeStay) {
        await trx('hotel_rooms')
          .where({ id: roomId, restaurant_id: rid })
          .update({ status: 'MAINTENANCE', updated_at: now });
      }
    }

    await recordAudit(trx, {
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.role,
      restaurantId: rid,
      action: 'HOTEL_MAINTENANCE_UPDATED',
      targetType: 'HOTEL_MAINTENANCE',
      targetId: id,
      details: `status=${input.status ?? String(existing.status)}`,
    });

    return (await trx('hotel_maintenance_tickets as mt')
      .leftJoin('hotel_rooms as r', 'r.id', 'mt.room_id')
      .where({ 'mt.id': id, 'mt.restaurant_id': rid })
      .select('mt.*', 'r.number as room_number')
      .first()) as Record<string, unknown>;
  });

  broadcastRestaurantEvent(rid, 'hotel:updated', { scope: 'maintenance', id });
  return mapMaintenanceRow(row);
}

export async function validateMaintenanceReturnToService(
  rid: string,
  auth: AuthContext,
  id: string,
  input: {
    releaseRoomStatus: 'DIRTY' | 'INSPECTION' | 'AVAILABLE';
    resolutionNotes?: string;
  },
): Promise<HotelMaintenanceTicket> {
  assertTenantId(rid);
  const now = new Date().toISOString();

  const row = await withTransaction(async (trx) => {
    const existing = (await trx('hotel_maintenance_tickets')
      .where({ id, restaurant_id: rid })
      .first()) as Record<string, unknown> | undefined;
    if (!existing) throw new AppError(404, 'Ticket de maintenance introuvable.');

    const roomId = String(existing.room_id);
    const otherBlocking = await trx('hotel_maintenance_tickets')
      .where({ restaurant_id: rid, room_id: roomId })
      .andWhere('block_room', '!=', 0)
      .whereNot({ id })
      .whereNot({ status: 'RESOLVED' })
      .first();
    if (otherBlocking) {
      throw new AppError(
        409,
        `Impossible de remettre la chambre en service : un autre ticket bloquant est ouvert (${String(otherBlocking.title)}).`,
      );
    }

    const activeStay = await trx('hotel_stays')
      .where({ restaurant_id: rid, room_id: roomId, status: 'CHECKED_IN' })
      .first();
    if (activeStay && input.releaseRoomStatus === 'AVAILABLE') {
      throw new AppError(409, 'Chambre occupée : effectuez d’abord le check-out.');
    }

    await trx('hotel_maintenance_tickets')
      .where({ id, restaurant_id: rid })
      .update({
        status: 'RESOLVED',
        resolved_at: existing.resolved_at || now,
        resolution_notes:
          input.resolutionNotes !== undefined
            ? input.resolutionNotes.trim()
            : String(existing.resolution_notes || ''),
        validated_by_user_id: auth.userId,
        validated_by_name: auth.fullName || auth.email || '',
        validated_at: now,
        return_to_service_status: input.releaseRoomStatus,
        updated_at: now,
      });

    if (!activeStay) {
      await trx('hotel_rooms')
        .where({ id: roomId, restaurant_id: rid })
        .update({
          status: input.releaseRoomStatus,
          housekeeping_note: `Remise en service validée (${input.releaseRoomStatus})`,
          ...(input.releaseRoomStatus === 'AVAILABLE'
            ? { last_cleaned_at: now, last_inspected_at: now, last_inspected_by: auth.fullName || auth.email || '' }
            : {}),
          updated_at: now,
        });
    }

    const room = (await trx('hotel_rooms')
      .where({ id: roomId, restaurant_id: rid })
      .first()) as Record<string, unknown> | undefined;

    if (await trx.schema.hasTable('hotel_ops_notifications')) {
      await trx('hotel_ops_notifications').insert({
        id: newId('hon'),
        restaurant_id: rid,
        event_type: 'MAINTENANCE_RESOLVED',
        severity: 'SUCCESS',
        title: `Remise en service Ch. ${String(room?.number || '')}`,
        message: `Ticket "${String(existing.title)}" validé → ${input.releaseRoomStatus}`,
        target_department: input.releaseRoomStatus === 'AVAILABLE' ? 'RECEPTION' : 'HOUSEKEEPING',
        target_employee_id: null,
        target_user_id: null,
        entity_type: 'MAINTENANCE_TICKET',
        entity_id: id,
        is_read: 0,
        read_at: null,
        created_at: now,
      });
    }

    await recordAudit(trx, {
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.role,
      restaurantId: rid,
      action: 'HOTEL_MAINTENANCE_VALIDATED',
      targetType: 'HOTEL_MAINTENANCE',
      targetId: id,
      details: `Remise en service → ${input.releaseRoomStatus}`,
    });

    return (await trx('hotel_maintenance_tickets as mt')
      .leftJoin('hotel_rooms as r', 'r.id', 'mt.room_id')
      .where({ 'mt.id': id, 'mt.restaurant_id': rid })
      .select('mt.*', 'r.number as room_number')
      .first()) as Record<string, unknown>;
  });

  broadcastRestaurantEvent(rid, 'hotel:updated', { scope: 'maintenance', id });
  return mapMaintenanceRow(row);
}

export async function deleteMaintenanceTicket(
  rid: string,
  auth: AuthContext,
  id: string,
): Promise<void> {
  assertTenantId(rid);
  await withTransaction(async (trx) => {
    const existing = await trx('hotel_maintenance_tickets').where({ id, restaurant_id: rid }).first();
    if (!existing) throw new AppError(404, 'Ticket de maintenance introuvable.');
    await trx('hotel_maintenance_tickets').where({ id, restaurant_id: rid }).del();
    await recordAudit(trx, {
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.role,
      restaurantId: rid,
      action: 'HOTEL_MAINTENANCE_DELETED',
      targetType: 'HOTEL_MAINTENANCE',
      targetId: id,
      details: 'Ticket supprimé',
    });
  });
  broadcastRestaurantEvent(rid, 'hotel:updated', { scope: 'maintenance', id });
}

// =========================================================================
// 5. STOCKS HÔTEL, LINGE & MINIBAR
// =========================================================================

function mapInventoryItem(row: Record<string, unknown>): HotelInventoryItem {
  const quantity = Math.round(Number(row.quantity || 0));
  const minThreshold = Math.round(Number(row.min_threshold || 0));
  return {
    id: String(row.id),
    restaurantId: String(row.restaurant_id),
    name: String(row.name),
    category: String(row.category || 'AMENITIES') as HotelInventoryCategory,
    unit: String(row.unit || 'unité'),
    quantity,
    minThreshold,
    unitCostXof: Math.round(Number(row.unit_cost_xof || 0)),
    notes: String(row.notes || ''),
    lowStock: quantity <= minThreshold,
    updatedAt: String(row.updated_at || ''),
  };
}

export async function listInventoryItems(rid: string): Promise<HotelInventoryItem[]> {
  assertTenantId(rid);
  return withTransaction(async (trx) => {
    const rows = (await trx('hotel_inventory_items')
      .where({ restaurant_id: rid })
      .orderBy('category', 'asc')
      .orderBy('name', 'asc')) as Record<string, unknown>[];
    return rows.map(mapInventoryItem);
  });
}

export async function listInventoryMovements(rid: string): Promise<HotelInventoryMovement[]> {
  assertTenantId(rid);
  return withTransaction(async (trx) => {
    const rows = (await trx('hotel_inventory_movements as m')
      .leftJoin('hotel_inventory_items as i', 'i.id', 'm.item_id')
      .leftJoin('hotel_rooms as r', 'r.id', 'm.room_id')
      .where({ 'm.restaurant_id': rid })
      .select('m.*', 'i.name as item_name', 'r.number as room_number')
      .orderBy('m.created_at', 'desc')
      .limit(100)) as Record<string, unknown>[];
    return rows.map((row) => ({
      id: String(row.id),
      restaurantId: String(row.restaurant_id),
      itemId: String(row.item_id),
      itemName: row.item_name ? String(row.item_name) : undefined,
      movementType: String(row.movement_type) as HotelInventoryMovementType,
      quantityDelta: Math.round(Number(row.quantity_delta || 0)),
      reason: String(row.reason || ''),
      roomId: row.room_id ? String(row.room_id) : null,
      roomNumber: row.room_number ? String(row.room_number) : null,
      createdByUserId: row.created_by_user_id ? String(row.created_by_user_id) : null,
      createdAt: String(row.created_at || ''),
    }));
  });
}

export async function createInventoryItem(
  rid: string,
  auth: AuthContext,
  input: Partial<HotelInventoryItem> & { name: string },
): Promise<HotelInventoryItem> {
  assertTenantId(rid);
  const id = newId('hiv');
  const now = new Date().toISOString();
  const row = {
    id,
    restaurant_id: rid,
    name: input.name.trim(),
    category: input.category || 'AMENITIES',
    unit: (input.unit || 'unité').trim(),
    quantity: Math.max(0, Math.round(input.quantity || 0)),
    min_threshold: Math.max(0, Math.round(input.minThreshold ?? 5)),
    unit_cost_xof: Math.max(0, Math.round(input.unitCostXof || 0)),
    notes: (input.notes || '').trim(),
    updated_at: now,
  };
  await withTransaction(async (trx) => {
    await trx('hotel_inventory_items').insert(row);
    await recordAudit(trx, {
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.role,
      restaurantId: rid,
      action: 'HOTEL_INVENTORY_CREATED',
      targetType: 'HOTEL_INVENTORY',
      targetId: id,
      details: `${row.name} (${row.quantity} ${row.unit})`,
    });
  });
  return mapInventoryItem(row);
}

export async function updateInventoryItem(
  rid: string,
  auth: AuthContext,
  id: string,
  input: Partial<HotelInventoryItem>,
): Promise<HotelInventoryItem> {
  assertTenantId(rid);
  const updated = await withTransaction(async (trx) => {
    const existing = await trx('hotel_inventory_items').where({ id, restaurant_id: rid }).first();
    if (!existing) throw new AppError(404, 'Article introuvable.');
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (input.name !== undefined) patch.name = input.name.trim();
    if (input.category !== undefined) patch.category = input.category;
    if (input.unit !== undefined) patch.unit = input.unit.trim();
    if (input.quantity !== undefined) patch.quantity = Math.max(0, Math.round(input.quantity));
    if (input.minThreshold !== undefined) {
      patch.min_threshold = Math.max(0, Math.round(input.minThreshold));
    }
    if (input.unitCostXof !== undefined) {
      patch.unit_cost_xof = Math.max(0, Math.round(input.unitCostXof));
    }
    if (input.notes !== undefined) patch.notes = input.notes.trim();
    await trx('hotel_inventory_items').where({ id, restaurant_id: rid }).update(patch);
    return (await trx('hotel_inventory_items')
      .where({ id, restaurant_id: rid })
      .first()) as Record<string, unknown>;
  });
  return mapInventoryItem(updated);
}

export async function deleteInventoryItem(
  rid: string,
  auth: AuthContext,
  id: string,
): Promise<void> {
  assertTenantId(rid);
  await withTransaction(async (trx) => {
    const existing = await trx('hotel_inventory_items').where({ id, restaurant_id: rid }).first();
    if (!existing) throw new AppError(404, 'Article introuvable.');
    await trx('hotel_inventory_items').where({ id, restaurant_id: rid }).del();
    await recordAudit(trx, {
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.role,
      restaurantId: rid,
      action: 'HOTEL_INVENTORY_DELETED',
      targetType: 'HOTEL_INVENTORY',
      targetId: id,
      details: 'Article stock hôtel supprimé',
    });
  });
}

export async function recordInventoryMovement(
  rid: string,
  auth: AuthContext,
  itemId: string,
  input: {
    movementType: HotelInventoryMovementType;
    quantityDelta: number;
    reason?: string;
    roomId?: string | null;
  },
): Promise<HotelInventoryItem> {
  assertTenantId(rid);
  const now = new Date().toISOString();
  let signedDelta = Math.round(input.quantityDelta);
  if (
    (input.movementType === 'OUT' || input.movementType === 'LAUNDRY_OUT') &&
    signedDelta > 0
  ) {
    signedDelta = -signedDelta;
  }
  if (
    (input.movementType === 'IN' || input.movementType === 'LAUNDRY_IN') &&
    signedDelta < 0
  ) {
    signedDelta = Math.abs(signedDelta);
  }

  let updatedRow!: Record<string, unknown>;
  await withTransaction(async (trx) => {
    const item = (await trx('hotel_inventory_items')
      .where({ id: itemId, restaurant_id: rid })
      .first()) as Record<string, unknown> | undefined;
    if (!item) throw new AppError(404, 'Article introuvable.');
    const nextQty =
      input.movementType === 'ADJUST'
        ? Math.max(0, Math.round(input.quantityDelta))
        : Math.max(0, Math.round(Number(item.quantity || 0)) + signedDelta);
    const effectiveDelta = nextQty - Math.round(Number(item.quantity || 0));

    await trx('hotel_inventory_items')
      .where({ id: itemId, restaurant_id: rid })
      .update({ quantity: nextQty, updated_at: now });

    await trx('hotel_inventory_movements').insert({
      id: newId('him'),
      restaurant_id: rid,
      item_id: itemId,
      movement_type: input.movementType,
      quantity_delta: effectiveDelta,
      reason: (input.reason || '').trim(),
      room_id: input.roomId || null,
      created_by_user_id: auth.userId,
      created_at: now,
    });

    updatedRow = (await trx('hotel_inventory_items')
      .where({ id: itemId, restaurant_id: rid })
      .first()) as Record<string, unknown>;
  });

  return mapInventoryItem(updatedRow);
}

// =========================================================================
// 6. DEMANDES QR EN CHAMBRE
// =========================================================================

function mapServiceRequestRow(row: Record<string, unknown>): HotelServiceRequest {
  return {
    id: String(row.id),
    restaurantId: String(row.restaurant_id),
    roomId: String(row.room_id),
    roomNumber: row.room_number ? String(row.room_number) : undefined,
    stayId: row.stay_id ? String(row.stay_id) : null,
    guestName: row.guest_name ? String(row.guest_name) : null,
    requestType: String(row.request_type || 'HOUSEKEEPING') as HotelServiceRequestType,
    message: String(row.message || ''),
    wakeUpTime: row.wake_up_time ? String(row.wake_up_time) : null,
    status: String(row.status || 'PENDING') as HotelServiceRequestStatus,
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
  };
}

export async function listServiceRequests(
  rid: string,
  status?: HotelServiceRequestStatus,
): Promise<HotelServiceRequest[]> {
  assertTenantId(rid);
  return withTransaction(async (trx) => {
    let query = trx('hotel_service_requests as sr')
      .leftJoin('hotel_rooms as r', 'r.id', 'sr.room_id')
      .leftJoin('hotel_stays as s', 's.id', 'sr.stay_id')
      .where({ 'sr.restaurant_id': rid })
      .select('sr.*', 'r.number as room_number', 's.guest_name as guest_name')
      .orderBy('sr.created_at', 'desc')
      .limit(100);
    if (status) query = query.andWhere('sr.status', status);
    const rows = (await query) as Record<string, unknown>[];
    return rows.map(mapServiceRequestRow);
  });
}

export async function createServiceRequest(
  rid: string,
  input: {
    roomId?: string;
    roomNumber?: string;
    requestType: HotelServiceRequestType;
    message?: string;
    wakeUpTime?: string | null;
  },
): Promise<HotelServiceRequest> {
  assertTenantId(rid);
  const id = newId('hsr');
  const now = new Date().toISOString();
  const cleanMessage = (input.message || '').trim();
  const row = await withTransaction(async (trx) => {
    const room = (await trx('hotel_rooms')
      .where({ restaurant_id: rid })
      .andWhere((qb) => {
        if (input.roomId) qb.where({ id: input.roomId });
        else if (input.roomNumber) qb.where({ number: input.roomNumber });
        else qb.whereRaw('1 = 0');
      })
      .first()) as Record<string, unknown> | undefined;
    if (!room) throw new AppError(404, 'Chambre introuvable.');

    const activeStay = (await trx('hotel_stays')
      .where({ restaurant_id: rid, room_id: String(room.id), status: 'CHECKED_IN' })
      .first()) as Record<string, unknown> | undefined;

    await trx('hotel_service_requests').insert({
      id,
      restaurant_id: rid,
      room_id: String(room.id),
      stay_id: activeStay ? String(activeStay.id) : null,
      request_type: input.requestType,
      message: cleanMessage,
      wake_up_time: input.wakeUpTime || null,
      status: 'PENDING',
      created_at: now,
      updated_at: now,
    });

    return (await trx('hotel_service_requests as sr')
      .leftJoin('hotel_rooms as r', 'r.id', 'sr.room_id')
      .leftJoin('hotel_stays as s', 's.id', 'sr.stay_id')
      .where({ 'sr.id': id, 'sr.restaurant_id': rid })
      .select('sr.*', 'r.number as room_number', 's.guest_name as guest_name')
      .first()) as Record<string, unknown>;
  });
  const mappedRequest = mapServiceRequestRow(row);

  const typeLabel =
    HOTEL_SERVICE_REQUEST_TYPE_LABELS[input.requestType] || input.requestType;
  const guestLabel = mappedRequest.guestName
    ? `${mappedRequest.guestName}`
    : 'Client en chambre';
  const wakeUpSuffix = input.wakeUpTime ? ` (${input.wakeUpTime})` : '';
  const notifMessage = (
    cleanMessage
      ? `${guestLabel} — ${cleanMessage}`
      : `${guestLabel} demande : ${typeLabel}${wakeUpSuffix}`
  ).slice(0, 400);

  const createdNotification = await restaurantRepository.createNotification({
    rid,
    type: 'HOTEL_SERVICE_REQUEST',
    title: `Chambre ${mappedRequest.roomNumber} · ${typeLabel}${wakeUpSuffix}`,
    message: notifMessage,
    stockId: null,
    targetUserId: null,
    orderId: null,
    tableId: null,
    emailDispatched: false,
    emailRecipients: '',
    emailStatus: 'SKIPPED',
  });
  const notification = { ...createdNotification, orderDetails: null };

  broadcastRestaurantEvent(rid, 'hotel:updated', { scope: 'service_request', id });
  broadcastRestaurantEvent(rid, 'hotel:service_request', {
    request: mappedRequest,
    notification,
  });
  broadcastRestaurantEvent(rid, 'notifications:updated', {
    id: notification.id,
  });
  return mappedRequest;
}

export async function updateServiceRequestStatus(
  rid: string,
  auth: AuthContext,
  id: string,
  status: HotelServiceRequestStatus,
): Promise<HotelServiceRequest> {
  assertTenantId(rid);
  const row = await withTransaction(async (trx) => {
    const existing = await trx('hotel_service_requests').where({ id, restaurant_id: rid }).first();
    if (!existing) throw new AppError(404, 'Demande introuvable.');
    await trx('hotel_service_requests')
      .where({ id, restaurant_id: rid })
      .update({ status, updated_at: new Date().toISOString() });
    await recordAudit(trx, {
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.role,
      restaurantId: rid,
      action: 'HOTEL_SERVICE_REQUEST_UPDATED',
      targetType: 'HOTEL_SERVICE_REQUEST',
      targetId: id,
      details: `status=${status}`,
    });
    return (await trx('hotel_service_requests as sr')
      .leftJoin('hotel_rooms as r', 'r.id', 'sr.room_id')
      .leftJoin('hotel_stays as s', 's.id', 'sr.stay_id')
      .where({ 'sr.id': id, 'sr.restaurant_id': rid })
      .select('sr.*', 'r.number as room_number', 's.guest_name as guest_name')
      .first()) as Record<string, unknown>;
  });
  broadcastRestaurantEvent(rid, 'hotel:updated', { scope: 'service_request', id });
  return mapServiceRequestRow(row);
}

// =========================================================================
// 7. SYNCHRONISATION iCal (Booking, Airbnb, Expedia)
// =========================================================================

function mapIcalRow(row: Record<string, unknown>): HotelIcalFeed {
  return {
    id: String(row.id),
    restaurantId: String(row.restaurant_id),
    roomId: String(row.room_id),
    roomNumber: row.room_number ? String(row.room_number) : undefined,
    provider: String(row.provider || 'BOOKING') as HotelIcalProvider,
    feedUrl: String(row.feed_url || ''),
    exportToken: String(row.export_token),
    lastSyncedAt: row.last_synced_at ? String(row.last_synced_at) : null,
    lastSyncStatus: String(row.last_sync_status || ''),
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
  };
}

export async function listIcalFeeds(rid: string): Promise<HotelIcalFeed[]> {
  assertTenantId(rid);
  return withTransaction(async (trx) => {
    const rows = (await trx('hotel_ical_feeds as f')
      .leftJoin('hotel_rooms as r', 'r.id', 'f.room_id')
      .where({ 'f.restaurant_id': rid })
      .select('f.*', 'r.number as room_number')
      .orderBy('f.created_at', 'desc')) as Record<string, unknown>[];
    return rows.map(mapIcalRow);
  });
}

export async function createIcalFeed(
  rid: string,
  auth: AuthContext,
  input: { roomId: string; provider: HotelIcalProvider; feedUrl?: string },
): Promise<HotelIcalFeed> {
  assertTenantId(rid);
  const cleanUrl = (input.feedUrl || '').trim();
  if (cleanUrl && !isSafeExternalUrl(cleanUrl)) {
    throw new AppError(400, 'URL iCal invalide ou non autorisée.');
  }
  const id = newId('hic');
  const exportToken = crypto.randomBytes(18).toString('hex');
  const now = new Date().toISOString();
  const row = await withTransaction(async (trx) => {
    const room = await trx('hotel_rooms').where({ id: input.roomId, restaurant_id: rid }).first();
    if (!room) throw new AppError(404, 'Chambre introuvable.');
    await trx('hotel_ical_feeds').insert({
      id,
      restaurant_id: rid,
      room_id: input.roomId,
      provider: input.provider,
      feed_url: cleanUrl,
      export_token: exportToken,
      last_synced_at: null,
      last_sync_status: 'En attente de synchronisation',
      created_at: now,
      updated_at: now,
    });
    await recordAudit(trx, {
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.role,
      restaurantId: rid,
      action: 'HOTEL_ICAL_FEED_CREATED',
      targetType: 'HOTEL_ICAL_FEED',
      targetId: id,
      details: `${input.provider} (${String((room as Record<string, unknown>).number)})`,
    });
    return (await trx('hotel_ical_feeds as f')
      .leftJoin('hotel_rooms as r', 'r.id', 'f.room_id')
      .where({ 'f.id': id, 'f.restaurant_id': rid })
      .select('f.*', 'r.number as room_number')
      .first()) as Record<string, unknown>;
  });
  return mapIcalRow(row);
}

export async function deleteIcalFeed(rid: string, auth: AuthContext, id: string): Promise<void> {
  assertTenantId(rid);
  await withTransaction(async (trx) => {
    const existing = await trx('hotel_ical_feeds').where({ id, restaurant_id: rid }).first();
    if (!existing) throw new AppError(404, 'Flux iCal introuvable.');
    await trx('hotel_ical_feeds').where({ id, restaurant_id: rid }).del();
    await recordAudit(trx, {
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.role,
      restaurantId: rid,
      action: 'HOTEL_ICAL_FEED_DELETED',
      targetType: 'HOTEL_ICAL_FEED',
      targetId: id,
      details: 'Flux iCal supprimé',
    });
  });
}

function parseIcalDate(raw: string): string | null {
  const m = raw.trim().match(/^(\d{4})(\d{2})(\d{2})/);
  if (!m) return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

export async function syncIcalFeed(
  rid: string,
  auth: AuthContext,
  id: string,
): Promise<{ imported: number; skipped: number; feed: HotelIcalFeed }> {
  assertTenantId(rid);
  // Phase 1: short read transaction for feed metadata
  const feedRow = await withTransaction(async (trx) => {
    const row = (await trx('hotel_ical_feeds').where({ id, restaurant_id: rid }).first()) as
      | Record<string, unknown>
      | undefined;
    if (!row) throw new AppError(404, 'Flux iCal introuvable.');
    return row;
  });

  const feedUrl = String(feedRow.feed_url || '').trim();
  if (!feedUrl) {
    throw new AppError(400, 'Aucune URL d’import configurée sur ce flux (export uniquement).');
  }
  if (!isSafeExternalUrl(feedUrl)) {
    throw new AppError(400, 'URL iCal externe non autorisée.');
  }

  // Phase 2: external HTTP fetch strictly outside database transaction
  let icsText = '';
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const resp = await fetch(feedUrl, { signal: controller.signal });
    clearTimeout(timer);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    icsText = await resp.text();
  } catch (err) {
    const msg = `Échec import : ${err instanceof Error ? err.message : 'réseau indisponible'}`;
    await withTransaction(async (trx) => {
      await trx('hotel_ical_feeds')
        .where({ id, restaurant_id: rid })
        .update({
          last_synced_at: new Date().toISOString(),
          last_sync_status: msg,
          updated_at: new Date().toISOString(),
        });
    });
    throw new AppError(502, msg);
  }

  // Phase 3: write transaction with overlap/block guard & certified pricing
  const events = icsText.split('BEGIN:VEVENT').slice(1);
  const { imported, skipped, updated } = await withTransaction(async (trx) => {
    let imp = 0;
    let skip = 0;
    const roomId = String(feedRow.room_id);
    const room = (await trx('hotel_rooms as r')
      .leftJoin('hotel_room_types as rt', 'rt.id', 'r.room_type_id')
      .where({ 'r.id': roomId, 'r.restaurant_id': rid })
      .select('r.*', 'rt.base_rate_xof')
      .first()) as Record<string, unknown> | undefined;
    if (!room) throw new AppError(404, 'Chambre liée introuvable.');

    for (const chunk of events) {
      const body = chunk.split('END:VEVENT')[0] || '';
      const uid = (body.match(/^UID[^:]*:(.+)$/m)?.[1] || '').trim();
      const dtStartRaw = (body.match(/^DTSTART[^:]*:(.+)$/m)?.[1] || '').trim();
      const dtEndRaw = (body.match(/^DTEND[^:]*:(.+)$/m)?.[1] || '').trim();
      const summary = (body.match(/^SUMMARY[^:]*:(.+)$/m)?.[1] || 'Réservation OTA').trim();
      const checkIn = parseIcalDate(dtStartRaw);
      const checkOut = parseIcalDate(dtEndRaw);
      if (!checkIn || !checkOut || checkOut <= checkIn) {
        skip += 1;
        continue;
      }
      if (uid) {
        const dup = await trx('hotel_stays')
          .where({ restaurant_id: rid, external_uid: uid })
          .first();
        if (dup) {
          skip += 1;
          continue;
        }
      }
      try {
        await assertNoRoomOverlapOrBlock(trx, rid, {
          roomId,
          checkInDate: checkIn,
          checkOutDate: checkOut,
        });
      } catch {
        skip += 1;
        continue;
      }

      const quote = await computeStayPriceQuoteInTrx(
        trx,
        rid,
        {
          roomTypeId: String(room.room_type_id),
          checkInDate: checkIn,
          checkOutDate: checkOut,
        },
        { enforceOverrideRbac: false },
      );

      const stayId = newId('hst');
      const now = new Date().toISOString();
      await trx('hotel_stays').insert({
        id: stayId,
        restaurant_id: rid,
        room_id: roomId,
        room_type_id: String(room.room_type_id),
        reference: `OTA-${Date.now().toString(36).toUpperCase()}-${imp + 1}`,
        guest_name: `${summary} (${String(feedRow.provider)})`.slice(0, 160),
        guest_phone: '',
        guest_email: '',
        guest_id_type: '',
        guest_id_number: '',
        adults: 1,
        children: 0,
        check_in_date: checkIn,
        check_out_date: checkOut,
        actual_check_in_at: null,
        actual_check_out_at: null,
        ...buildPricingColumnValues(quote),
        status: 'RESERVED',
        source: 'ICAL',
        board_plan: 'RO',
        external_uid: uid,
        notes: `Importé via iCal (${String(feedRow.provider)})`,
        total_charges_xof: quote.grandTotalXof,
        total_paid_xof: 0,
        created_by_user_id: auth.userId,
        created_at: now,
        updated_at: now,
      });
      await syncStayPricingFolioLines(
        trx,
        rid,
        stayId,
        quote,
        String(room.number || ''),
        auth.userId,
        now,
      );
      imp += 1;
    }

    const now = new Date().toISOString();
    const statusMsg = `${imp} importée(s), ${skip} ignorée(s)`;
    await trx('hotel_ical_feeds')
      .where({ id, restaurant_id: rid })
      .update({ last_synced_at: now, last_sync_status: statusMsg, updated_at: now });

    const updatedFeed = (await trx('hotel_ical_feeds as f')
      .leftJoin('hotel_rooms as r', 'r.id', 'f.room_id')
      .where({ 'f.id': id, 'f.restaurant_id': rid })
      .select('f.*', 'r.number as room_number')
      .first()) as Record<string, unknown>;
    return { imported: imp, skipped: skip, updated: updatedFeed };
  });

  broadcastRestaurantEvent(rid, 'hotel:updated', { scope: 'ical', id });
  return { imported, skipped, feed: mapIcalRow(updated) };
}

export async function buildIcsByExportToken(exportToken: string): Promise<string | null> {
  return runWithBypassRls(async () =>
    withTransaction(async (trx) => {
      const feed = (await trx('hotel_ical_feeds as f')
        .leftJoin('hotel_rooms as r', 'r.id', 'f.room_id')
        .where({ 'f.export_token': exportToken })
        .select('f.*', 'r.number as room_number')
        .first()) as Record<string, unknown> | undefined;
      if (!feed) return null;

      const stays = (await trx('hotel_stays')
        .where({ restaurant_id: String(feed.restaurant_id), room_id: String(feed.room_id) })
        .whereIn('status', ['RESERVED', 'CHECKED_IN'])) as Record<string, unknown>[];

      const lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//RestoMAX Hotel PMS//FR',
        `X-WR-CALNAME:Chambre ${String(feed.room_number || '')}`,
      ];
      for (const s of stays) {
        const start = String(s.check_in_date).replace(/-/g, '');
        const end = String(s.check_out_date).replace(/-/g, '');
        lines.push(
          'BEGIN:VEVENT',
          `UID:${String(s.id)}@restomax-hotel`,
          `DTSTART;VALUE=DATE:${start}`,
          `DTEND;VALUE=DATE:${end}`,
          `SUMMARY:Réservé — ${String(s.reference)}`,
          'END:VEVENT',
        );
      }
      lines.push('END:VCALENDAR');
      return lines.join('\r\n');
    }),
  );
}

// =========================================================================
// 8. CLÔTURE DE NUIT (NIGHT AUDIT)
// =========================================================================

function mapNightAuditRow(row: Record<string, unknown>): HotelNightAudit {
  return {
    id: String(row.id),
    restaurantId: String(row.restaurant_id),
    auditDate: String(row.audit_date),
    noShowsMarked: Math.round(Number(row.no_shows_marked || 0)),
    pendingBalancesCount: Math.round(Number(row.pending_balances_count || 0)),
    pendingBalancesTotalXof: Math.round(Number(row.pending_balances_total_xof || 0)),
    occupiedRoomsCount: Math.round(Number(row.occupied_rooms_count || 0)),
    totalRoomsCount: Math.round(Number(row.total_rooms_count || 0)),
    occupancyRatePercent: Number(row.occupancy_rate_percent || 0),
    nightRevenueXof: Math.round(Number(row.night_revenue_xof || 0)),
    notes: String(row.notes || ''),
    createdByUserId: row.created_by_user_id ? String(row.created_by_user_id) : null,
    createdAt: String(row.created_at || ''),
  };
}

export async function listNightAudits(rid: string): Promise<HotelNightAudit[]> {
  assertTenantId(rid);
  return withTransaction(async (trx) => {
    const rows = (await trx('hotel_night_audits')
      .where({ restaurant_id: rid })
      .orderBy('audit_date', 'desc')
      .limit(60)) as Record<string, unknown>[];
    return rows.map(mapNightAuditRow);
  });
}

export async function runNightAudit(
  rid: string,
  auth: AuthContext,
  input: { auditDate?: string; markNoShows?: boolean; notes?: string },
): Promise<HotelNightAudit> {
  assertTenantId(rid);
  const auditDate = input.auditDate || new Date().toISOString().slice(0, 10);
  const now = new Date().toISOString();
  let savedRow!: Record<string, unknown>;

  await withTransaction(async (trx) => {
    let noShowsMarked = 0;
    if (input.markNoShows !== false) {
      const overdue = (await trx('hotel_stays')
        .where({ restaurant_id: rid, status: 'RESERVED' })
        .andWhere('check_in_date', '<=', auditDate)) as Record<string, unknown>[];
      for (const s of overdue) {
        await trx('hotel_stays')
          .where({ id: String(s.id), restaurant_id: rid })
          .update({
            status: 'NO_SHOW',
            cancellation_reason: 'No-show constaté lors de la clôture de nuit',
            cancelled_at: now,
            cancelled_by_user_id: auth.userId,
            updated_at: now,
          });
        await recordAudit(trx, {
          actorUserId: auth.userId,
          actorEmail: auth.email,
          actorRole: auth.role,
          restaurantId: rid,
          action: 'HOTEL_STAY_NO_SHOW',
          targetType: 'HOTEL_STAY',
          targetId: String(s.id),
          details: `Clôture de nuit ${auditDate}`,
        });
        noShowsMarked += 1;
      }
    }

    const activeRooms = (await trx('hotel_rooms')
      .where({ restaurant_id: rid, active: 1 })
      .whereNot({ status: 'MAINTENANCE' })) as Record<string, unknown>[];
    const checkedInStays = (await trx('hotel_stays')
      .where({ restaurant_id: rid, status: 'CHECKED_IN' })) as Record<string, unknown>[];

    const occupiedCount = checkedInStays.length;
    const totalCount = activeRooms.length;
    const occRate =
      totalCount > 0 ? Math.round((occupiedCount / totalCount) * 1000) / 10 : 0;
    const nightRevenue = checkedInStays.reduce((sum, s) => {
      const roomTotal = Number(s.room_total_xof || 0);
      const nights = Math.max(1, Number(s.nights_count || 1));
      const perNight = roomTotal > 0 ? roundXof(roomTotal / nights) : roundXof(Number(s.nightly_rate_xof || 0));
      return sum + perNight;
    }, 0);

    const openBalances = (await trx('hotel_stays')
      .where({ restaurant_id: rid })
      .whereIn('status', ['CHECKED_IN', 'CHECKED_OUT'])
      .select('total_charges_xof', 'total_paid_xof')) as Record<string, unknown>[];
    let pendingCount = 0;
    let pendingTotal = 0;
    for (const b of openBalances) {
      const due = Math.max(0, Number(b.total_charges_xof || 0) - Number(b.total_paid_xof || 0));
      if (due > 0) {
        pendingCount += 1;
        pendingTotal += Math.round(due);
      }
    }

    const existing = await trx('hotel_night_audits')
      .where({ restaurant_id: rid, audit_date: auditDate })
      .first();
    const payload = {
      no_shows_marked: noShowsMarked,
      pending_balances_count: pendingCount,
      pending_balances_total_xof: pendingTotal,
      occupied_rooms_count: occupiedCount,
      total_rooms_count: totalCount,
      occupancy_rate_percent: occRate,
      night_revenue_xof: nightRevenue,
      notes: (input.notes || '').trim(),
      created_by_user_id: auth.userId,
      created_at: now,
    };

    if (existing) {
      await trx('hotel_night_audits')
        .where({ id: String((existing as Record<string, unknown>).id), restaurant_id: rid })
        .update(payload);
      savedRow = (await trx('hotel_night_audits')
        .where({ id: String((existing as Record<string, unknown>).id), restaurant_id: rid })
        .first()) as Record<string, unknown>;
    } else {
      const id = newId('hna');
      await trx('hotel_night_audits').insert({ id, restaurant_id: rid, audit_date: auditDate, ...payload });
      savedRow = (await trx('hotel_night_audits')
        .where({ id, restaurant_id: rid })
        .first()) as Record<string, unknown>;
    }

    await recordAudit(trx, {
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.role,
      restaurantId: rid,
      action: 'HOTEL_NIGHT_AUDIT_RUN',
      targetType: 'HOTEL_NIGHT_AUDIT',
      targetId: String(savedRow.id),
      details: `${auditDate}: occ=${occRate}%, noShows=${noShowsMarked}`,
    });
  });

  broadcastRestaurantEvent(rid, 'hotel:updated', { scope: 'night_audit' });
  return mapNightAuditRow(savedRow);
}

// =========================================================================
// 9. NOTIFICATIONS AUTOMATISÉES (WHATSAPP / SMS / EMAIL)
// =========================================================================

function mapMessageRow(row: Record<string, unknown>): HotelMessageLog {
  return {
    id: String(row.id),
    restaurantId: String(row.restaurant_id),
    stayId: row.stay_id ? String(row.stay_id) : null,
    channel: String(row.channel || 'WHATSAPP') as HotelMessageChannel,
    eventType: String(row.event_type || 'CUSTOM') as HotelMessageEventType,
    recipient: String(row.recipient || ''),
    subject: String(row.subject || ''),
    body: String(row.body || ''),
    status: String(row.status || 'LOGGED') as 'SENT' | 'LOGGED',
    createdAt: String(row.created_at || ''),
  };
}

export async function listHotelMessages(rid: string, stayId?: string): Promise<HotelMessageLog[]> {
  assertTenantId(rid);
  return withTransaction(async (trx) => {
    let query = trx('hotel_messages')
      .where({ restaurant_id: rid })
      .orderBy('created_at', 'desc')
      .limit(100);
    if (stayId) query = query.andWhere('stay_id', stayId);
    const rows = (await query) as Record<string, unknown>[];
    return rows.map(mapMessageRow);
  });
}

export async function sendHotelMessage(
  rid: string,
  auth: AuthContext,
  input: {
    stayId?: string | null;
    channel: HotelMessageChannel;
    eventType: HotelMessageEventType;
    recipient: string;
    subject?: string;
    body: string;
  },
): Promise<HotelMessageLog> {
  assertTenantId(rid);
  const id = newId('hmg');
  const now = new Date().toISOString();
  const row = {
    id,
    restaurant_id: rid,
    stay_id: input.stayId || null,
    channel: input.channel,
    event_type: input.eventType,
    recipient: input.recipient.trim(),
    subject: (input.subject || '').trim(),
    body: input.body.trim(),
    status: 'LOGGED',
    created_at: now,
  };
  await withTransaction(async (trx) => {
    if (row.stay_id) {
      const stay = await trx('hotel_stays')
        .where({ id: row.stay_id, restaurant_id: rid })
        .first();
      if (!stay) throw new AppError(404, 'Séjour introuvable pour cet établissement.');
    }
    await trx('hotel_messages').insert(row);
    await recordAudit(trx, {
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.role,
      restaurantId: rid,
      action: 'HOTEL_MESSAGE_LOGGED',
      targetType: 'HOTEL_MESSAGE',
      targetId: id,
      details: `${input.channel} -> ${row.recipient}`,
    });
  });
  return mapMessageRow(row);
}

// =========================================================================
// 10. REGISTRE / FICHES DE POLICE (CSV)
// =========================================================================

export async function exportPoliceRegisterCsv(
  rid: string,
  filters: { from?: string; to?: string },
  auth?: AuthContext,
): Promise<{ filename: string; content: string }> {
  assertTenantId(rid);
  const stays = await listStays(rid, filters);
  if (auth) {
    await withTransaction(async (trx) => {
      await recordAudit(trx, {
        actorUserId: auth.userId,
        actorEmail: auth.email,
        actorRole: auth.role,
        restaurantId: rid,
        action: 'HOTEL_POLICE_REGISTER_EXPORTED',
        targetType: 'HOTEL_POLICE_REGISTER',
        targetId: rid,
        details: `${stays.length} fiche(s) exportée(s) (${filters.from || 'début'} → ${filters.to || 'fin'})`,
      });
    });
  }
  const headers = [
    'Référence',
    'Chambre',
    'Nom complet',
    'Téléphone',
    'Email',
    'Type pièce',
    'N° pièce identité',
    'Arrivée',
    'Départ',
    'Adultes',
    'Enfants',
    'Formule',
    'Statut',
    'Origine',
  ];
  const lines = [
    headers.map(escapeCsvCell).join(';'),
    ...stays.map((s) =>
      [
        s.reference,
        s.roomNumber || '',
        s.guestName,
        s.guestPhone,
        s.guestEmail,
        s.guestIdType,
        s.guestIdNumber,
        s.checkInDate,
        s.checkOutDate,
        String(s.adults),
        String(s.children),
        s.boardPlan || 'RO',
        s.status,
        s.source,
      ]
        .map(escapeCsvCell)
        .join(';'),
    ),
  ];
  const stamp = new Date().toISOString().slice(0, 10);
  return {
    filename: `registre-voyageurs-${stamp}.csv`,
    content: `\uFEFF${lines.join('\r\n')}`,
  };
}

// =========================================================================
// 11. FACTURE FOLIO IMPRIMABLE / PDF DATA
// =========================================================================

function isRestaurantFolioItem(item: { category: string; linkedOrderId?: string | null }): boolean {
  return Boolean(item.linkedOrderId) || item.category === 'ROOM_SERVICE' || item.category === 'BREAKFAST' || item.category === 'MINIBAR';
}

const HOTEL_SERVICE_LABELS: Record<string, string> = {
  ROOM_SERVICE: 'Room Service',
  BREAKFAST: 'Petit-déjeuner',
  MINIBAR: 'Minibar',
  OTHER: 'Prestation Restaurant',
};

function isCityTaxFolioItem(item: { category: string; description?: string }): boolean {
  return (
    item.category === 'CITY_TAX' ||
    String(item.description || '').startsWith(CITY_TAX_LINE_PREFIX)
  );
}

export async function getStayInvoicePayload(rid: string, stayId: string) {
  assertTenantId(rid);
  const [stay, settings] = await Promise.all([
    getStayDetail(rid, stayId),
    getHotelSettings(rid),
  ]);
  const allItems = stay.folioItems || [];
  const cityTaxItems = allItems.filter(isCityTaxFolioItem);
  const restaurantItems = allItems.filter(isRestaurantFolioItem);
  const hotelItems = allItems.filter(
    (item) => !isRestaurantFolioItem(item) && !isCityTaxFolioItem(item),
  );
  const hotelSubtotalXof = hotelItems.reduce((sum, i) => sum + roundXof(Number(i.totalXof || 0)), 0);
  const restaurantSubtotalXof = restaurantItems.reduce(
    (sum, i) => sum + roundXof(Number(i.totalXof || 0)),
    0,
  );
  const folioCityTaxXof = cityTaxItems.reduce(
    (sum, i) => sum + roundXof(Number(i.totalXof || 0)),
    0,
  );

  // Certified taxable base strictly excludes CITY_TAX folio lines (no double-counting!)
  const taxableSubtotalXof = hotelSubtotalXof + restaurantSubtotalXof;
  const cityTaxTotal =
    folioCityTaxXof > 0
      ? folioCityTaxXof
      : Number(stay.cityTaxTotalXof || 0) > 0
        ? roundXof(Number(stay.cityTaxTotalXof))
        : roundXof(settings.cityTaxPerNightXof * stay.nightsCount);

  const vatRate =
    stay.vatRatePercent !== undefined && Number.isFinite(stay.vatRatePercent)
      ? Math.max(0, Number(stay.vatRatePercent))
      : settings.vatRatePercent;
  const htAmount =
    vatRate > 0 ? roundXof(taxableSubtotalXof / (1 + vatRate / 100)) : taxableSubtotalXof;
  const vatAmount = Math.max(0, taxableSubtotalXof - htAmount);
  const grandTotal = taxableSubtotalXof + cityTaxTotal;

  return {
    invoiceNumber: `${settings.invoicePrefix}-${stay.reference}`,
    issuedAt: new Date().toISOString(),
    settings,
    stay,
    hotelItems,
    restaurantItems,
    cityTaxItems,
    hotelSubtotalXof,
    restaurantSubtotalXof,
    baseSubtotalXof: roundXof(Number(stay.baseSubtotalXof || 0)),
    surchargeXof: roundXof(Number(stay.surchargeXof || 0)),
    roomTotalXof: roundXof(Number(stay.roomTotalXof || hotelSubtotalXof)),
    vatBaseXof: taxableSubtotalXof,
    htAmountXof: htAmount,
    vatRatePercent: vatRate,
    vatAmountXof: vatAmount,
    cityTaxTotalXof: cityTaxTotal,
    grandTotalXof: grandTotal,
    balanceWithTaxXof: Math.max(0, grandTotal - stay.totalPaidXof),
  };
}

// =========================================================================
// 12. SYNERGIE RESTAURANT POS <-> CHAMBRE (ROOM CHARGE & COMMANDE HÔTEL)
// =========================================================================

export async function listActiveOccupiedStaysForPos(rid: string): Promise<HotelStay[]> {
  assertTenantId(rid);
  return listStays(rid, { status: 'CHECKED_IN' });
}

export async function chargeRestaurantOrderToRoom(
  rid: string,
  auth: AuthContext,
  input: {
    stayId: string;
    orderId?: string | null;
    description: string;
    amountXof: number;
    category?: 'ROOM_SERVICE' | 'BREAKFAST' | 'MINIBAR' | 'OTHER';
    signatureDataUrl?: string | null;
    signedByName?: string | null;
  },
): Promise<HotelStay> {
  assertTenantId(rid);
  const category = input.category || 'ROOM_SERVICE';
  const serviceLabel = HOTEL_SERVICE_LABELS[category] || 'Room Service';
  const stayBefore = await getStayDetail(rid, input.stayId);
  const roomNumber = stayBefore.roomNumber || '';

  let authoritativeAmountXof = Math.round(input.amountXof);
  let authoritativeDescription = input.description;
  let ord: Record<string, unknown> | undefined;

  if (input.orderId) {
    ord = await withTransaction(async (trx) => {
      return (await trx('orders')
        .where({ id: input.orderId, restaurant_id: rid })
        .first()) as Record<string, unknown> | undefined;
    });
    if (!ord) {
      throw new AppError(404, 'Commande restaurant introuvable.');
    }
    if (ord.hotel_stay_id && String(ord.hotel_charge_status || '') === 'CHARGED_TO_ROOM') {
      throw new AppError(409, 'Cette commande est déjà imputée sur une chambre.');
    }
    const orderTotal = Math.round(Number(ord.total_xof || 0));
    const orderPaid = Math.round(Number(ord.paid_xof || 0));
    const remaining = Math.max(0, orderTotal - orderPaid);
    if (remaining <= 0) {
      throw new AppError(409, 'Cette commande est déjà intégralement réglée.');
    }
    authoritativeAmountXof = remaining;
    if (!authoritativeDescription.trim()) {
      authoritativeDescription = `Addition restaurant ${String(ord.order_number || input.orderId)}`;
    }
  }

  const stay = await addFolioItem(rid, auth, input.stayId, {
    category,
    description: authoritativeDescription,
    quantity: 1,
    unitPriceXof: authoritativeAmountXof,
    linkedOrderId: input.orderId || null,
    signatureDataUrl: input.signatureDataUrl || null,
    signedByName: input.signedByName || null,
  });

  if (input.orderId && ord) {
    const sigTag = input.signatureDataUrl
      ? ` · Signé par ${(input.signedByName || stayBefore.guestName || 'Client').trim()}`
      : '';
    const tag = `[Hôtel · Ch. ${roomNumber || '?'} · ${serviceLabel} · Séjour ${stay.reference}${sigTag}]`;
    const existingNotes = String(ord.notes || '').trim();
    const nextNotes = existingNotes.includes(stay.reference)
      ? existingNotes
      : existingNotes
        ? `${existingNotes} | ${tag}`
        : tag;
    await withTransaction(async (trx) => {
      await trx('orders')
        .where({ id: input.orderId, restaurant_id: rid })
        .update({
          hotel_stay_id: input.stayId,
          hotel_room_number: roomNumber,
          hotel_service_label: serviceLabel,
          hotel_charge_status: 'CHARGED_TO_ROOM',
          notes: nextNotes,
          updated_at: new Date().toISOString(),
        });
    });
    broadcastRestaurantEvent(rid, 'order:updated', {
      id: input.orderId,
      hotelRoomNumber: roomNumber,
      hotelServiceLabel: serviceLabel,
      hotelChargeStatus: 'CHARGED_TO_ROOM',
    });
  }
  return stay;
}

export async function createHotelRestaurantOrder(
  rid: string,
  auth: AuthContext,
  stayId: string,
  input: {
    category: 'ROOM_SERVICE' | 'BREAKFAST' | 'MINIBAR' | 'OTHER';
    description: string;
    quantity: number;
    unitPriceXof: number;
    notes?: string;
  },
): Promise<{ stay: HotelStay; orderId: string; orderNumber: string }> {
  assertTenantId(rid);
  const now = new Date().toISOString();
  const serviceLabel = HOTEL_SERVICE_LABELS[input.category] || 'Room Service';
  const quantity = Math.max(1, Math.round(input.quantity));
  const unitPriceXof = Math.max(0, Math.round(input.unitPriceXof));
  const lineTotalXof = quantity * unitPriceXof;

  const orderId = newId('ord');
  const orderNumber = `HTL-${now.slice(2, 10).replace(/-/g, '')}-${crypto.randomInt(1000, 9999)}`;

  await withTransaction(async (trx) => {
    const stay = (await trx('hotel_stays as s')
      .leftJoin('hotel_rooms as r', 'r.id', 's.room_id')
      .where({ 's.id': stayId, 's.restaurant_id': rid })
      .select('s.*', 'r.number as room_number')
      .first()) as Record<string, unknown> | undefined;
    if (!stay) throw new AppError(404, 'Séjour introuvable.');
    if (String(stay.status) === 'CHECKED_OUT' || String(stay.status) === 'CANCELLED' || String(stay.status) === 'NO_SHOW') {
      throw new AppError(409, 'Impossible de commander au restaurant pour un séjour clôturé ou annulé.');
    }

    const roomNumber = String(stay.room_number || '');
    const stayRef = String(stay.reference || '');
    const guestName = String(stay.guest_name || 'Client Hôtel');
    const cleanDesc = input.description.trim();
    const extraNotes = (input.notes || '').trim();
    const fullNote = `[Hôtel · Ch. ${roomNumber || '?'} · ${serviceLabel} · Séjour ${stayRef}]${extraNotes ? ` ${extraNotes}` : ''}`;

    await trx('orders').insert({
      id: orderId,
      restaurant_id: rid,
      order_number: orderNumber,
      order_type: 'ROOM_SERVICE',
      table_id: null,
      customer_name: `${guestName} (Ch. ${roomNumber || '?'})`,
      customer_phone: String(stay.guest_phone || ''),
      status: 'PENDING',
      subtotal_xof: lineTotalXof,
      discount_xof: 0,
      tax_xof: 0,
      total_xof: lineTotalXof,
      paid_xof: 0,
      notes: fullNote,
      created_by_user_id: auth.userId,
      created_at: now,
      updated_at: now,
      service_status: 'OPEN',
      hotel_stay_id: stayId,
      hotel_room_number: roomNumber,
      hotel_service_label: serviceLabel,
      hotel_charge_status: 'CHARGED_TO_ROOM',
    });

    await trx('order_items').insert({
      id: newId('oi'),
      order_id: orderId,
      menu_item_id: 'HOTEL_CUSTOM',
      name: cleanDesc,
      station: 'KITCHEN',
      unit_price_xof: unitPriceXof,
      options_summary: `${serviceLabel} · Ch. ${roomNumber || '?'}`,
      options_delta_xof: 0,
      quantity,
      line_total_xof: lineTotalXof,
      notes: extraNotes,
      prep_status: 'PENDING',
    });

    await trx('hotel_folio_items').insert({
      id: newId('hfi'),
      restaurant_id: rid,
      stay_id: stayId,
      category: input.category,
      description: `${cleanDesc} (Cmd ${orderNumber})`,
      quantity,
      unit_price_xof: unitPriceXof,
      total_xof: lineTotalXof,
      linked_order_id: orderId,
      created_at: now,
    });

    await recalcStayTotals(trx, rid, stayId);

    await recordAudit(trx, {
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.role,
      restaurantId: rid,
      action: 'HOTEL_RESTAURANT_ORDER_CREATED',
      targetType: 'ORDER',
      targetId: orderId,
      details: `${orderNumber} · Ch. ${roomNumber || '?'} · ${serviceLabel} · ${cleanDesc} (${lineTotalXof} XOF)`,
    });
  });

  broadcastRestaurantEvent(rid, 'hotel:updated', { scope: 'folio', id: stayId });
  broadcastRestaurantEvent(rid, 'order:created', {
    id: orderId,
    orderNumber,
    hotelStayId: stayId,
    source: 'HOTEL',
  });

  const stay = await getStayDetail(rid, stayId);
  return { stay, orderId, orderNumber };
}

// =========================================================================
// 13. PORTAIL PUBLIC RÉSERVATION EN LIGNE & QR CHAMBRE
// =========================================================================

export async function listPublicHotelProperties() {
  return runWithBypassRls(async () =>
    withTransaction(async (trx) => {
      const restaurants = (await trx('restaurants')
        .whereIn('status', ['ACTIVE', 'TRIAL'])
        .whereNull('deleted_at')
        .orderBy('name', 'asc')) as Record<string, unknown>[];

      const results: Array<{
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
      }> = [];

      for (const rest of restaurants) {
        const rid = String(rest.id);
        const roomTypes = (await trx('hotel_room_types')
          .where({ restaurant_id: rid, active: 1 })
          .orderBy('base_rate_xof', 'asc')) as Record<string, unknown>[];
        if (roomTypes.length === 0) continue;

        const rooms = (await trx('hotel_rooms')
          .where({ restaurant_id: rid, active: 1 })
          .whereNotIn('status', ['MAINTENANCE', 'DIRTY', 'CLEANING', 'INSPECTION'])) as Record<string, unknown>[];
        if (rooms.length === 0) continue;

        const settings = await getHotelSettings(rid);
        const validTypeIds = new Set(rooms.map((r) => String(r.room_type_id)));
        const bookableTypes = roomTypes.filter((rt) => validTypeIds.has(String(rt.id)));
        if (bookableTypes.length === 0) continue;

        const minRateXof = Math.min(
          ...bookableTypes.map((rt) => Math.round(Number(rt.base_rate_xof || 0))),
        );

        results.push({
          restaurantId: rid,
          slug: String(rest.slug),
          hotelName: settings.hotelName || String(rest.name),
          city: String(rest.city || ''),
          address: settings.hotelAddress || String(rest.address || ''),
          phone: settings.hotelPhone || String(rest.phone || ''),
          starRating: settings.starRating,
          defaultCheckInTime: settings.defaultCheckInTime,
          defaultCheckOutTime: settings.defaultCheckOutTime,
          cancellationPolicy: settings.cancellationPolicy,
          cityTaxPerNightXof: settings.cityTaxPerNightXof,
          roomTypesCount: bookableTypes.length,
          totalRooms: rooms.length,
          minRateXof,
          roomTypeNames: bookableTypes.slice(0, 4).map((rt) => String(rt.name)),
        });
      }

      return results;
    }),
  );
}

export async function getPublicHotelContext(
  slug: string,
  dateRange?: { checkInDate?: string; checkOutDate?: string },
) {
  return withTransaction(async (trx) => {
    const rest = (await trx('restaurants')
      .where({ slug })
      .whereIn('status', ['ACTIVE', 'TRIAL'])
      .whereNull('deleted_at')
      .first()) as Record<string, unknown> | undefined;
    if (!rest) return null;
    const rid = String(rest.id);
    const settings = await getHotelSettings(rid);
    const roomTypes = (await trx('hotel_room_types')
      .where({ restaurant_id: rid, active: 1 })
      .orderBy('base_rate_xof', 'asc')) as Record<string, unknown>[];
    const rooms = (await trx('hotel_rooms')
      .where({ restaurant_id: rid, active: 1 })
      .whereNotIn('status', ['MAINTENANCE', 'DIRTY', 'CLEANING', 'INSPECTION'])) as Record<string, unknown>[];

    const hasValidRange = Boolean(
      dateRange?.checkInDate &&
        dateRange?.checkOutDate &&
        dateRange.checkOutDate > dateRange.checkInDate,
    );
    const busyRoomIds = new Set<string>();
    if (hasValidRange && dateRange?.checkInDate && dateRange?.checkOutDate) {
      const overlapping = (await trx('hotel_stays')
        .where({ restaurant_id: rid })
        .whereIn('status', ['RESERVED', 'CHECKED_IN'])
        .andWhere('check_in_date', '<', dateRange.checkOutDate)
        .andWhere('check_out_date', '>', dateRange.checkInDate)
        .select('room_id')) as Array<{ room_id: string }>;
      for (const row of overlapping) {
        busyRoomIds.add(String(row.room_id));
      }
      const hasBlocksTable = await trx.schema.hasTable('hotel_room_blocks');
      if (hasBlocksTable) {
        const blocks = (await trx('hotel_room_blocks')
          .where({ restaurant_id: rid, status: 'ACTIVE' })
          .andWhere('start_date', '<', dateRange.checkOutDate)
          .andWhere('end_date', '>', dateRange.checkInDate)
          .select('room_id')) as Array<{ room_id: string }>;
        for (const b of blocks) {
          busyRoomIds.add(String(b.room_id));
        }
      }
    }

    return {
      restaurantId: rid,
      slug: String(rest.slug),
      hotelName: settings.hotelName || String(rest.name),
      city: String(rest.city || ''),
      phone: settings.hotelPhone || String(rest.phone || ''),
      email: settings.hotelEmail || String(rest.email || ''),
      address: settings.hotelAddress || String(rest.address || ''),
      starRating: settings.starRating,
      defaultCheckInTime: settings.defaultCheckInTime,
      defaultCheckOutTime: settings.defaultCheckOutTime,
      cancellationPolicy: settings.cancellationPolicy,
      cityTaxPerNightXof: settings.cityTaxPerNightXof,
      acceptedPaymentMethods: settings.acceptedPaymentMethods,
      roomTypes: roomTypes.map((rt) => {
        let amenities: string[] = [];
        try {
          const parsed = JSON.parse(String(rt.amenities_json || '[]'));
          if (Array.isArray(parsed)) amenities = parsed.map(String);
        } catch {
          amenities = [];
        }
        const matchingRooms = rooms.filter(
          (r) => String(r.room_type_id) === String(rt.id),
        );
        const availableRooms = hasValidRange
          ? matchingRooms.filter((r) => !busyRoomIds.has(String(r.id))).length
          : matchingRooms.length;
        return {
          id: String(rt.id),
          name: String(rt.name),
          code: String(rt.code || ''),
          description: String(rt.description || ''),
          baseRateXof: Math.round(Number(rt.base_rate_xof || 0)),
          capacityAdults: Number(rt.capacity_adults || 2),
          capacityChildren: Number(rt.capacity_children || 0),
          amenities,
          totalRooms: matchingRooms.length,
          availableRooms,
        };
      }),
    };
  });
}

export async function createPublicHotelBooking(
  slug: string,
  input: {
    roomTypeId: string;
    guestName: string;
    guestPhone: string;
    guestEmail?: string;
    adults: number;
    children: number;
    checkInDate: string;
    checkOutDate: string;
    boardPlan?: 'RO' | 'BB' | 'HB' | 'FB';
    promoCode?: string;
    notes?: string;
  },
) {
  assertValidStayDates(input.checkInDate, input.checkOutDate);
  const todayIso = new Date().toISOString().slice(0, 10);
  if (input.checkInDate < todayIso) {
    throw new AppError(400, 'La date d’arrivée ne peut pas être antérieure à aujourd’hui.');
  }

  const ctx = await getPublicHotelContext(slug);
  if (!ctx) throw new AppError(404, 'Établissement introuvable.');
  const rid = ctx.restaurantId;

  const selectedType = ctx.roomTypes.find((rt) => rt.id === input.roomTypeId);
  if (!selectedType) {
    throw new AppError(404, 'Catégorie de chambre introuvable pour cet établissement.');
  }

  const stayId = newId('hst');
  const reference = `WEB-${Date.now().toString(36).toUpperCase().slice(-6)}`;
  const now = new Date().toISOString();

  let bookingResult!: {
    chosenRoom: Record<string, unknown>;
    quote: Awaited<ReturnType<typeof computeStayPriceQuoteInTrx>>;
  };

  try {
    bookingResult = await withTransaction(async (trx: Knex.Transaction) => {
      const candidateRooms = (await trx('hotel_rooms')
        .where({ restaurant_id: rid, room_type_id: input.roomTypeId, active: 1 })
        .whereNotIn('status', ['MAINTENANCE', 'DIRTY', 'CLEANING', 'INSPECTION'])
        .orderBy('number', 'asc')) as Record<string, unknown>[];

      let availableRoom: Record<string, unknown> | undefined;
      for (const r of candidateRooms) {
        try {
          await assertNoRoomOverlapOrBlock(trx, rid, {
            roomId: String(r.id),
            checkInDate: input.checkInDate,
            checkOutDate: input.checkOutDate,
          });
          availableRoom = r;
          break;
        } catch {
          continue;
        }
      }
      if (!availableRoom) {
        throw new AppError(
          409,
          'Aucune chambre disponible pour ces dates sur cette catégorie.',
        );
      }

      const quote = await computeStayPriceQuoteInTrx(
        trx,
        rid,
        {
          roomTypeId: input.roomTypeId,
          checkInDate: input.checkInDate,
          checkOutDate: input.checkOutDate,
          promoCode: input.promoCode,
        },
        { enforceOverrideRbac: false },
      );

      await trx('hotel_stays').insert({
        id: stayId,
        restaurant_id: rid,
        room_id: String(availableRoom.id),
        room_type_id: input.roomTypeId,
        reference,
        guest_name: input.guestName.trim(),
        guest_phone: input.guestPhone.trim(),
        guest_email: (input.guestEmail || '').trim(),
        guest_id_type: '',
        guest_id_number: '',
        adults: input.adults,
        children: input.children,
        check_in_date: input.checkInDate,
        check_out_date: input.checkOutDate,
        actual_check_in_at: null,
        actual_check_out_at: null,
        ...buildPricingColumnValues(quote),
        status: 'RESERVED',
        source: 'ONLINE',
        board_plan: input.boardPlan || 'RO',
        promo_code: quote.promoCode,
        notes: (input.notes || '').trim(),
        total_charges_xof: quote.grandTotalXof,
        total_paid_xof: 0,
        created_by_user_id: null,
        created_at: now,
        updated_at: now,
      });

      await syncStayPricingFolioLines(
        trx,
        rid,
        stayId,
        quote,
        String(availableRoom.number),
        null,
        now,
      );

      await trx('hotel_messages').insert({
        id: newId('hmg'),
        restaurant_id: rid,
        stay_id: stayId,
        channel: 'WHATSAPP',
        event_type: 'BOOKING_CONFIRM',
        recipient: input.guestPhone.trim(),
        subject: `Confirmation ${reference}`,
        body: `Bonjour ${input.guestName.trim()}, votre réservation ${reference} (${input.checkInDate} → ${input.checkOutDate}) à ${ctx.hotelName} est confirmée. Montant total TTC + taxes : ${quote.grandTotalXof} FCFA.`,
        status: 'LOGGED',
        created_at: now,
      });

      return { chosenRoom: availableRoom, quote };
    });
  } catch (err) {
    throw mapBookingDbError(err);
  }

  broadcastRestaurantEvent(rid, 'hotel:updated', { scope: 'online_booking', id: stayId });
  return {
    id: stayId,
    reference,
    roomNumber: String(bookingResult.chosenRoom.number),
    roomTypeName: selectedType.name,
    checkInDate: input.checkInDate,
    checkOutDate: input.checkOutDate,
    nightsCount: bookingResult.quote.nightsCount,
    totalXof: bookingResult.quote.roomTotalXof,
    cityTaxTotalXof: bookingResult.quote.cityTaxTotalXof,
    grandTotalXof: bookingResult.quote.grandTotalXof,
    discountXof: bookingResult.quote.discountXof,
    hotelName: ctx.hotelName,
    slug: ctx.slug,
  };
}
