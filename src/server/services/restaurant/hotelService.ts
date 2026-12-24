import crypto from 'node:crypto';
import type { Knex } from 'knex';
import { type AuthContext, recordAudit } from '../../auth.ts';
import { getKnex, withTransaction } from '../../knex.ts';
import { broadcastRestaurantEvent } from '../../ws.ts';
import { AppError } from '../errors.ts';
import { assertTenantId } from './shared.ts';
import {
  computeHotelNights,
  type HotelDashboardSummary,
  type HotelFolioCategory,
  type HotelFolioItem,
  type HotelPayment,
  type HotelPaymentMethod,
  type HotelRoom,
  type HotelRoomStatus,
  type HotelRoomType,
  type HotelStay,
  type HotelStayStatus,
} from '../../../shared/hotel.ts';

function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function parseAmenities(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.filter((v): v is string => typeof v === 'string');
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.filter((v): v is string => typeof v === 'string')
        : [];
    } catch {
      return [];
    }
  }
  return [];
}

function mapRoomTypeRow(row: Record<string, unknown>): HotelRoomType {
  return {
    id: String(row.id),
    restaurantId: String(row.restaurant_id),
    name: String(row.name),
    code: String(row.code || ''),
    description: String(row.description || ''),
    baseRateXof: Number(row.base_rate_xof || 0),
    capacityAdults: Number(row.capacity_adults || 2),
    capacityChildren: Number(row.capacity_children || 0),
    amenities: parseAmenities(row.amenities_json),
    active: Number(row.active ?? 1) === 1,
    roomsCount: row.rooms_count !== undefined ? Number(row.rooms_count) : undefined,
    availableRoomsCount:
      row.available_rooms_count !== undefined
        ? Number(row.available_rooms_count)
        : undefined,
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
  };
}

function mapRoomRow(row: Record<string, unknown>): HotelRoom {
  return {
    id: String(row.id),
    restaurantId: String(row.restaurant_id),
    roomTypeId: String(row.room_type_id),
    roomTypeName: row.room_type_name ? String(row.room_type_name) : undefined,
    roomTypeCode: row.room_type_code ? String(row.room_type_code) : undefined,
    baseRateXof: row.base_rate_xof !== undefined ? Number(row.base_rate_xof) : undefined,
    number: String(row.number),
    floor: String(row.floor || 'RDC'),
    status: String(row.status || 'AVAILABLE') as HotelRoomStatus,
    housekeepingNote: String(row.housekeeping_note || ''),
    lastCleanedAt: row.last_cleaned_at ? String(row.last_cleaned_at) : null,
    active: Number(row.active ?? 1) === 1,
    currentStayId: row.current_stay_id ? String(row.current_stay_id) : null,
    currentGuestName: row.current_guest_name ? String(row.current_guest_name) : null,
    currentCheckOutDate: row.current_check_out_date
      ? String(row.current_check_out_date)
      : null,
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
  };
}

function mapFolioItemRow(row: Record<string, unknown>): HotelFolioItem {
  return {
    id: String(row.id),
    restaurantId: String(row.restaurant_id),
    stayId: String(row.stay_id),
    category: String(row.category || 'OTHER') as HotelFolioCategory,
    description: String(row.description),
    quantity: Number(row.quantity || 1),
    unitPriceXof: Number(row.unit_price_xof || 0),
    totalXof: Number(row.total_xof || 0),
    linkedOrderId: row.linked_order_id ? String(row.linked_order_id) : null,
    postedByUserId: row.posted_by_user_id ? String(row.posted_by_user_id) : null,
    signatureDataUrl: row.signature_data_url ? String(row.signature_data_url) : null,
    signedByName: row.signed_by_name ? String(row.signed_by_name) : null,
    signedAt: row.signed_at ? String(row.signed_at) : null,
    createdAt: String(row.created_at || ''),
  };
}

function mapPaymentRow(row: Record<string, unknown>): HotelPayment {
  return {
    id: String(row.id),
    restaurantId: String(row.restaurant_id),
    stayId: String(row.stay_id),
    amountXof: Number(row.amount_xof || 0),
    method: String(row.method || 'CASH') as HotelPaymentMethod,
    reference: String(row.reference || ''),
    notes: String(row.notes || ''),
    receivedByUserId: row.received_by_user_id ? String(row.received_by_user_id) : null,
    createdAt: String(row.created_at || ''),
  };
}

function mapStayRow(row: Record<string, unknown>): HotelStay {
  const totalChargesXof = Number(row.total_charges_xof || 0);
  const totalPaidXof = Number(row.total_paid_xof || 0);
  return {
    id: String(row.id),
    restaurantId: String(row.restaurant_id),
    roomId: String(row.room_id),
    roomNumber: row.room_number ? String(row.room_number) : undefined,
    roomFloor: row.room_floor ? String(row.room_floor) : undefined,
    roomStatus: row.room_status ? (String(row.room_status) as HotelRoomStatus) : undefined,
    roomTypeId: String(row.room_type_id),
    roomTypeName: row.room_type_name ? String(row.room_type_name) : undefined,
    reference: String(row.reference),
    guestName: String(row.guest_name),
    guestPhone: String(row.guest_phone || ''),
    guestEmail: String(row.guest_email || ''),
    guestIdType: String(row.guest_id_type || ''),
    guestIdNumber: String(row.guest_id_number || ''),
    adults: Number(row.adults || 1),
    children: Number(row.children || 0),
    checkInDate: String(row.check_in_date),
    checkOutDate: String(row.check_out_date),
    actualCheckInAt: row.actual_check_in_at ? String(row.actual_check_in_at) : null,
    actualCheckOutAt: row.actual_check_out_at ? String(row.actual_check_out_at) : null,
    nightlyRateXof: Number(row.nightly_rate_xof || 0),
    nightsCount: Number(row.nights_count || 1),
    status: String(row.status || 'RESERVED') as HotelStayStatus,
    source: String(row.source || 'DIRECT'),
    boardPlan: (row.board_plan ? String(row.board_plan) : 'RO') as 'RO' | 'BB' | 'HB' | 'FB',
    guestId: row.guest_id ? String(row.guest_id) : null,
    companyId: row.company_id ? String(row.company_id) : null,
    promoCode: row.promo_code ? String(row.promo_code) : '',
    discountXof: Math.round(Number(row.discount_xof || 0)),
    notes: String(row.notes || ''),
    totalChargesXof,
    totalPaidXof,
    balanceDueXof: Math.max(0, totalChargesXof - totalPaidXof),
    createdByUserId: row.created_by_user_id ? String(row.created_by_user_id) : null,
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
  };
}

export async function recalcStayTotals(
  trx: Knex.Transaction,
  rid: string,
  stayId: string,
): Promise<{ totalChargesXof: number; totalPaidXof: number; balanceDueXof: number }> {
  const chargesRow = await trx('hotel_folio_items')
    .where({ restaurant_id: rid, stay_id: stayId })
    .sum<{ total: string | number | null }[]>('total_xof as total')
    .first();
  const paymentsRow = await trx('hotel_payments')
    .where({ restaurant_id: rid, stay_id: stayId })
    .sum<{ total: string | number | null }[]>('amount_xof as total')
    .first();

  const totalChargesXof = Math.round(Number(chargesRow?.total || 0));
  const totalPaidXof = Math.round(Number(paymentsRow?.total || 0));
  const balanceDueXof = Math.max(0, totalChargesXof - totalPaidXof);

  await trx('hotel_stays')
    .where({ id: stayId, restaurant_id: rid })
    .update({
      total_charges_xof: totalChargesXof,
      total_paid_xof: totalPaidXof,
      updated_at: new Date().toISOString(),
    });

  return { totalChargesXof, totalPaidXof, balanceDueXof };
}

async function settleLinkedRestaurantOrdersIfPaid(
  trx: Knex.Transaction,
  rid: string,
  auth: AuthContext,
  stayId: string,
  stayReference: string,
  balanceDueXof: number,
  now: string,
): Promise<string[]> {
  if (balanceDueXof > 0) return [];
  const linkedOrders = (await trx('orders')
    .where({ restaurant_id: rid, hotel_stay_id: stayId })
    .andWhere('hotel_charge_status', 'CHARGED_TO_ROOM')
    .select('id', 'total_xof', 'paid_xof', 'order_number')) as Array<Record<string, unknown>>;

  const settledIds: string[] = [];
  for (const ord of linkedOrders) {
    const orderId = String(ord.id);
    const totalXof = Math.round(Number(ord.total_xof || 0));
    const alreadyPaidXof = Math.round(Number(ord.paid_xof || 0));
    const remaining = Math.max(0, totalXof - alreadyPaidXof);

    await trx('orders')
      .where({ id: orderId, restaurant_id: rid })
      .update({
        hotel_charge_status: 'SETTLED_BY_HOTEL',
        paid_xof: totalXof,
        updated_at: now,
      });

    if (remaining > 0) {
      const ref = `HOTEL-${stayReference}`;
      const existingTrace = await trx('payments')
        .where({ restaurant_id: rid, order_id: orderId, method: 'HOTEL_TRANSFER', reference: ref })
        .first();
      if (!existingTrace) {
        await trx('payments').insert({
          id: newId('pay'),
          restaurant_id: rid,
          order_id: orderId,
          amount_xof: remaining,
          method: 'HOTEL_TRANSFER',
          status: 'PAID',
          mode: 'LIVE',
          reference: ref,
          created_by_user_id: auth.userId,
          created_at: now,
          currency: 'XOF',
          provider: 'HOTEL_PMS',
          refunded_amount_xof: 0,
          refund_reason: '',
          confirmed_at: now,
          updated_at: now,
        });
      }
    }

    await recordAudit(trx, {
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.role,
      restaurantId: rid,
      action: 'HOTEL_RESTAURANT_ORDER_SETTLED',
      targetType: 'ORDER',
      targetId: orderId,
      details: `Commande ${String(ord.order_number || orderId)} réglée via séjour ${stayReference} (${remaining} XOF)`,
    });
    settledIds.push(orderId);
  }
  return settledIds;
}

async function assertNoRoomOverlap(
  trx: Knex.Transaction,
  rid: string,
  roomId: string,
  checkInDate: string,
  checkOutDate: string,
  excludeStayId?: string,
): Promise<void> {
  let query = trx('hotel_stays')
    .where({ restaurant_id: rid, room_id: roomId })
    .whereIn('status', ['RESERVED', 'CHECKED_IN'])
    .andWhere('check_in_date', '<', checkOutDate)
    .andWhere('check_out_date', '>', checkInDate);

  if (excludeStayId) {
    query = query.andWhereNot('id', excludeStayId);
  }

  const conflict = (await query.first()) as Record<string, unknown> | undefined;
  if (conflict) {
    throw new AppError(
      409,
      `Conflit de dates : la chambre est déjà réservée ou occupée par ${String(conflict.guest_name)} (${String(conflict.check_in_date)} → ${String(conflict.check_out_date)}).`,
    );
  }
}

async function generateStayReference(
  trx: Knex.Transaction,
  rid: string,
): Promise<string> {
  const year = new Date().getUTCFullYear();
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  const candidate = `HTL-${year}-${suffix}`;
  const existing = await trx('hotel_stays')
    .where({ restaurant_id: rid, reference: candidate })
    .first();
  if (!existing) return candidate;
  return `HTL-${year}-${Date.now().toString(36).toUpperCase().slice(-6)}`;
}

// =========================================================================
// TYPES DE CHAMBRES
// =========================================================================

export async function listRoomTypes(rid: string): Promise<HotelRoomType[]> {
  assertTenantId(rid);
  const kx = getKnex();
  const rows = (await kx('hotel_room_types')
    .where({ restaurant_id: rid })
    .orderBy('name', 'asc')) as Array<Record<string, unknown>>;

  const roomStats = (await kx('hotel_rooms')
    .where({ restaurant_id: rid, active: 1 })
    .select('room_type_id', 'status')) as Array<{
    room_type_id: string;
    status: string;
  }>;

  const counts = new Map<string, { total: number; available: number }>();
  for (const r of roomStats) {
    const entry = counts.get(r.room_type_id) || { total: 0, available: 0 };
    entry.total += 1;
    if (r.status === 'AVAILABLE') entry.available += 1;
    counts.set(r.room_type_id, entry);
  }

  return rows.map((row) => {
    const mapped = mapRoomTypeRow(row);
    const stat = counts.get(mapped.id) || { total: 0, available: 0 };
    mapped.roomsCount = stat.total;
    mapped.availableRoomsCount = stat.available;
    return mapped;
  });
}

export async function createRoomType(
  rid: string,
  auth: AuthContext,
  input: {
    name: string;
    code?: string;
    description?: string;
    baseRateXof: number;
    capacityAdults?: number;
    capacityChildren?: number;
    amenities?: string[];
    active?: boolean;
  },
): Promise<HotelRoomType> {
  assertTenantId(rid);
  const now = new Date().toISOString();
  const id = newId('hrt');
  const row = await withTransaction(async (trx) => {
    const record = {
      id,
      restaurant_id: rid,
      name: input.name.trim(),
      code: (input.code || input.name.slice(0, 6)).trim().toUpperCase(),
      description: (input.description || '').trim(),
      base_rate_xof: Math.round(input.baseRateXof),
      capacity_adults: input.capacityAdults ?? 2,
      capacity_children: input.capacityChildren ?? 0,
      amenities_json: JSON.stringify(input.amenities || []),
      active: input.active === false ? 0 : 1,
      created_at: now,
      updated_at: now,
    };
    await trx('hotel_room_types').insert(record);
    await recordAudit(trx, {
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.role,
      restaurantId: rid,
      action: 'HOTEL_ROOM_TYPE_CREATED',
      targetType: 'HOTEL_ROOM_TYPE',
      targetId: id,
      details: `${record.name} (${record.base_rate_xof} XOF)`,
    });
    return record;
  });
  broadcastRestaurantEvent(rid, 'hotel:updated', { scope: 'room_types', id });
  return mapRoomTypeRow(row);
}

export async function updateRoomType(
  rid: string,
  auth: AuthContext,
  id: string,
  input: {
    name?: string;
    code?: string;
    description?: string;
    baseRateXof?: number;
    capacityAdults?: number;
    capacityChildren?: number;
    amenities?: string[];
    active?: boolean;
  },
): Promise<HotelRoomType> {
  assertTenantId(rid);
  const updated = await withTransaction(async (trx) => {
    const existing = (await trx('hotel_room_types')
      .where({ id, restaurant_id: rid })
      .first()) as Record<string, unknown> | undefined;
    if (!existing) {
      throw new AppError(404, 'Type de chambre introuvable.');
    }

    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (input.name !== undefined) patch.name = input.name.trim();
    if (input.code !== undefined) patch.code = input.code.trim().toUpperCase();
    if (input.description !== undefined) patch.description = input.description.trim();
    if (input.baseRateXof !== undefined) patch.base_rate_xof = Math.round(input.baseRateXof);
    if (input.capacityAdults !== undefined) patch.capacity_adults = input.capacityAdults;
    if (input.capacityChildren !== undefined) patch.capacity_children = input.capacityChildren;
    if (input.amenities !== undefined) patch.amenities_json = JSON.stringify(input.amenities);
    if (input.active !== undefined) patch.active = input.active ? 1 : 0;

    await trx('hotel_room_types').where({ id, restaurant_id: rid }).update(patch);
    await recordAudit(trx, {
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.role,
      restaurantId: rid,
      action: 'HOTEL_ROOM_TYPE_UPDATED',
      targetType: 'HOTEL_ROOM_TYPE',
      targetId: id,
      details: String(patch.name || existing.name),
    });
    return (await trx('hotel_room_types')
      .where({ id, restaurant_id: rid })
      .first()) as Record<string, unknown>;
  });
  broadcastRestaurantEvent(rid, 'hotel:updated', { scope: 'room_types', id });
  return mapRoomTypeRow(updated);
}

export async function deleteRoomType(
  rid: string,
  auth: AuthContext,
  id: string,
): Promise<void> {
  assertTenantId(rid);
  await withTransaction(async (trx) => {
    const existing = await trx('hotel_room_types')
      .where({ id, restaurant_id: rid })
      .first();
    if (!existing) throw new AppError(404, 'Type de chambre introuvable.');

    const roomUsing = await trx('hotel_rooms')
      .where({ restaurant_id: rid, room_type_id: id })
      .first();
    if (roomUsing) {
      throw new AppError(
        409,
        'Impossible de supprimer ce type : des chambres y sont encore rattachées.',
      );
    }

    await trx('hotel_room_types').where({ id, restaurant_id: rid }).delete();
    await recordAudit(trx, {
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.role,
      restaurantId: rid,
      action: 'HOTEL_ROOM_TYPE_DELETED',
      targetType: 'HOTEL_ROOM_TYPE',
      targetId: id,
      details: String(existing.name),
    });
  });
  broadcastRestaurantEvent(rid, 'hotel:updated', { scope: 'room_types', id });
}

// =========================================================================
// CHAMBRES & HOUSEKEEPING
// =========================================================================

export async function listRooms(rid: string): Promise<HotelRoom[]> {
  assertTenantId(rid);
  const kx = getKnex();
  const rows = (await kx('hotel_rooms as r')
    .leftJoin('hotel_room_types as rt', 'rt.id', 'r.room_type_id')
    .where('r.restaurant_id', rid)
    .select(
      'r.*',
      'rt.name as room_type_name',
      'rt.code as room_type_code',
      'rt.base_rate_xof',
    )
    .orderBy('r.floor', 'asc')
    .orderBy('r.number', 'asc')) as Array<Record<string, unknown>>;

  const activeStays = (await kx('hotel_stays')
    .where({ restaurant_id: rid, status: 'CHECKED_IN' })
    .select('id', 'room_id', 'guest_name', 'check_out_date')) as Array<{
    id: string;
    room_id: string;
    guest_name: string;
    check_out_date: string;
  }>;
  const stayByRoom = new Map(activeStays.map((s) => [s.room_id, s]));

  return rows.map((row) => {
    const mapped = mapRoomRow(row);
    const activeStay = stayByRoom.get(mapped.id);
    if (activeStay) {
      mapped.currentStayId = activeStay.id;
      mapped.currentGuestName = activeStay.guest_name;
      mapped.currentCheckOutDate = activeStay.check_out_date;
    }
    return mapped;
  });
}

export async function createRoom(
  rid: string,
  auth: AuthContext,
  input: {
    roomTypeId: string;
    number: string;
    floor?: string;
    status?: HotelRoomStatus;
    housekeepingNote?: string;
    active?: boolean;
  },
): Promise<HotelRoom> {
  assertTenantId(rid);
  const now = new Date().toISOString();
  const id = newId('hrm');
  const created = await withTransaction(async (trx) => {
    const roomType = await trx('hotel_room_types')
      .where({ id: input.roomTypeId, restaurant_id: rid })
      .first();
    if (!roomType) {
      throw new AppError(404, 'Type de chambre introuvable.');
    }

    const dup = await trx('hotel_rooms')
      .where({ restaurant_id: rid, number: input.number.trim() })
      .first();
    if (dup) {
      throw new AppError(409, `Le numéro de chambre "${input.number.trim()}" existe déjà.`);
    }

    await trx('hotel_rooms').insert({
      id,
      restaurant_id: rid,
      room_type_id: input.roomTypeId,
      number: input.number.trim(),
      floor: (input.floor || 'RDC').trim(),
      status: input.status || 'AVAILABLE',
      housekeeping_note: (input.housekeepingNote || '').trim(),
      last_cleaned_at: input.status === 'AVAILABLE' ? now : null,
      active: input.active === false ? 0 : 1,
      created_at: now,
      updated_at: now,
    });

    await recordAudit(trx, {
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.role,
      restaurantId: rid,
      action: 'HOTEL_ROOM_CREATED',
      targetType: 'HOTEL_ROOM',
      targetId: id,
      details: `Chambre ${input.number.trim()} (${String(roomType.name)})`,
    });

    return (await trx('hotel_rooms as r')
      .leftJoin('hotel_room_types as rt', 'rt.id', 'r.room_type_id')
      .where('r.id', id)
      .andWhere('r.restaurant_id', rid)
      .select(
        'r.*',
        'rt.name as room_type_name',
        'rt.code as room_type_code',
        'rt.base_rate_xof',
      )
      .first()) as Record<string, unknown>;
  });

  broadcastRestaurantEvent(rid, 'hotel:updated', { scope: 'rooms', id });
  return mapRoomRow(created);
}

export async function updateRoom(
  rid: string,
  auth: AuthContext,
  id: string,
  input: {
    roomTypeId?: string;
    number?: string;
    floor?: string;
    status?: HotelRoomStatus;
    housekeepingNote?: string;
    active?: boolean;
  },
): Promise<HotelRoom> {
  assertTenantId(rid);
  const updated = await withTransaction(async (trx) => {
    const existing = (await trx('hotel_rooms')
      .where({ id, restaurant_id: rid })
      .first()) as Record<string, unknown> | undefined;
    if (!existing) throw new AppError(404, 'Chambre introuvable.');

    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (input.roomTypeId !== undefined) {
      const rt = await trx('hotel_room_types')
        .where({ id: input.roomTypeId, restaurant_id: rid })
        .first();
      if (!rt) throw new AppError(404, 'Type de chambre introuvable.');
      patch.room_type_id = input.roomTypeId;
    }
    if (input.number !== undefined) {
      const cleanNumber = input.number.trim();
      const dup = await trx('hotel_rooms')
        .where({ restaurant_id: rid, number: cleanNumber })
        .andWhereNot('id', id)
        .first();
      if (dup) throw new AppError(409, `Le numéro de chambre "${cleanNumber}" existe déjà.`);
      patch.number = cleanNumber;
    }
    if (input.floor !== undefined) patch.floor = input.floor.trim();
    if (input.housekeepingNote !== undefined) {
      patch.housekeeping_note = input.housekeepingNote.trim();
    }
    if (input.status !== undefined) {
      patch.status = input.status;
      if (input.status === 'AVAILABLE') {
        patch.last_cleaned_at = new Date().toISOString();
      }
    }
    if (input.active !== undefined) patch.active = input.active ? 1 : 0;

    await trx('hotel_rooms').where({ id, restaurant_id: rid }).update(patch);
    await recordAudit(trx, {
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.role,
      restaurantId: rid,
      action: 'HOTEL_ROOM_UPDATED',
      targetType: 'HOTEL_ROOM',
      targetId: id,
      details: `Chambre ${String(patch.number || existing.number)}`,
    });

    return (await trx('hotel_rooms as r')
      .leftJoin('hotel_room_types as rt', 'rt.id', 'r.room_type_id')
      .where('r.id', id)
      .andWhere('r.restaurant_id', rid)
      .select(
        'r.*',
        'rt.name as room_type_name',
        'rt.code as room_type_code',
        'rt.base_rate_xof',
      )
      .first()) as Record<string, unknown>;
  });

  broadcastRestaurantEvent(rid, 'hotel:updated', { scope: 'rooms', id });
  return mapRoomRow(updated);
}

export async function updateHousekeepingStatus(
  rid: string,
  auth: AuthContext,
  id: string,
  input: {
    status: 'AVAILABLE' | 'DIRTY' | 'CLEANING' | 'MAINTENANCE';
    housekeepingNote?: string;
  },
): Promise<HotelRoom> {
  assertTenantId(rid);
  const now = new Date().toISOString();
  const updated = await withTransaction(async (trx) => {
    const existing = (await trx('hotel_rooms')
      .where({ id, restaurant_id: rid })
      .first()) as Record<string, unknown> | undefined;
    if (!existing) throw new AppError(404, 'Chambre introuvable.');

    const activeStay = await trx('hotel_stays')
      .where({ restaurant_id: rid, room_id: id, status: 'CHECKED_IN' })
      .first();
    if (activeStay && (input.status === 'AVAILABLE' || input.status === 'MAINTENANCE')) {
      throw new AppError(
        409,
        `Chambre occupée par ${String(activeStay.guest_name)} : effectuez d’abord le check-out.`,
      );
    }

    const patch: Record<string, unknown> = {
      status: input.status,
      updated_at: now,
    };
    if (input.housekeepingNote !== undefined) {
      patch.housekeeping_note = input.housekeepingNote.trim();
    }
    if (input.status === 'AVAILABLE') {
      patch.last_cleaned_at = now;
    }

    await trx('hotel_rooms').where({ id, restaurant_id: rid }).update(patch);
    await recordAudit(trx, {
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.role,
      restaurantId: rid,
      action: 'HOTEL_HOUSEKEEPING_UPDATED',
      targetType: 'HOTEL_ROOM',
      targetId: id,
      details: `Chambre ${String(existing.number)} → ${input.status}`,
    });

    return (await trx('hotel_rooms as r')
      .leftJoin('hotel_room_types as rt', 'rt.id', 'r.room_type_id')
      .where('r.id', id)
      .andWhere('r.restaurant_id', rid)
      .select(
        'r.*',
        'rt.name as room_type_name',
        'rt.code as room_type_code',
        'rt.base_rate_xof',
      )
      .first()) as Record<string, unknown>;
  });

  broadcastRestaurantEvent(rid, 'hotel:updated', { scope: 'housekeeping', id });
  return mapRoomRow(updated);
}

export async function deleteRoom(
  rid: string,
  auth: AuthContext,
  id: string,
): Promise<void> {
  assertTenantId(rid);
  await withTransaction(async (trx) => {
    const existing = await trx('hotel_rooms')
      .where({ id, restaurant_id: rid })
      .first();
    if (!existing) throw new AppError(404, 'Chambre introuvable.');

    const stayUsing = await trx('hotel_stays')
      .where({ restaurant_id: rid, room_id: id })
      .first();
    if (stayUsing) {
      throw new AppError(
        409,
        'Impossible de supprimer cette chambre : un historique de séjours y est rattaché. Désactivez-la plutôt.',
      );
    }

    await trx('hotel_rooms').where({ id, restaurant_id: rid }).delete();
    await recordAudit(trx, {
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.role,
      restaurantId: rid,
      action: 'HOTEL_ROOM_DELETED',
      targetType: 'HOTEL_ROOM',
      targetId: id,
      details: `Chambre ${String(existing.number)}`,
    });
  });
  broadcastRestaurantEvent(rid, 'hotel:updated', { scope: 'rooms', id });
}

// =========================================================================
// DISPONIBILITÉ
// =========================================================================

export async function checkAvailability(
  rid: string,
  params: { checkIn: string; checkOut: string; roomTypeId?: string },
): Promise<HotelRoom[]> {
  assertTenantId(rid);
  if (params.checkOut <= params.checkIn) {
    throw new AppError(
      400,
      'La date de départ doit être postérieure à la date d’arrivée.',
    );
  }
  const kx = getKnex();
  let roomsQuery = kx('hotel_rooms as r')
    .leftJoin('hotel_room_types as rt', 'rt.id', 'r.room_type_id')
    .where({ 'r.restaurant_id': rid, 'r.active': 1 })
    .whereNot('r.status', 'MAINTENANCE')
    .select(
      'r.*',
      'rt.name as room_type_name',
      'rt.code as room_type_code',
      'rt.base_rate_xof',
    )
    .orderBy('r.floor', 'asc')
    .orderBy('r.number', 'asc');

  if (params.roomTypeId) {
    roomsQuery = roomsQuery.andWhere('r.room_type_id', params.roomTypeId);
  }

  const rooms = (await roomsQuery) as Array<Record<string, unknown>>;
  const conflicts = (await kx('hotel_stays')
    .where({ restaurant_id: rid })
    .whereIn('status', ['RESERVED', 'CHECKED_IN'])
    .andWhere('check_in_date', '<', params.checkOut)
    .andWhere('check_out_date', '>', params.checkIn)
    .select('room_id')) as Array<{ room_id: string }>;

  const busyIds = new Set(conflicts.map((c) => c.room_id));
  return rooms
    .filter((r) => !busyIds.has(String(r.id)))
    .map(mapRoomRow);
}

// =========================================================================
// SÉJOURS, CHECK-IN, CHECK-OUT, FOLIO & PAIEMENTS
// =========================================================================

export async function listStays(
  rid: string,
  filters: {
    status?: HotelStayStatus;
    search?: string;
    from?: string;
    to?: string;
  } = {},
): Promise<HotelStay[]> {
  assertTenantId(rid);
  const kx = getKnex();
  let query = kx('hotel_stays as s')
    .leftJoin('hotel_rooms as r', 'r.id', 's.room_id')
    .leftJoin('hotel_room_types as rt', 'rt.id', 's.room_type_id')
    .where('s.restaurant_id', rid)
    .select(
      's.*',
      'r.number as room_number',
      'r.floor as room_floor',
      'r.status as room_status',
      'rt.name as room_type_name',
    )
    .orderBy('s.check_in_date', 'desc')
    .orderBy('s.created_at', 'desc');

  if (filters.status) {
    query = query.andWhere('s.status', filters.status);
  }
  if (filters.from) {
    query = query.andWhere('s.check_out_date', '>=', filters.from);
  }
  if (filters.to) {
    query = query.andWhere('s.check_in_date', '<=', filters.to);
  }
  if (filters.search) {
    const pattern = `%${filters.search.trim().toLowerCase()}%`;
    query = query.andWhere((qb) => {
      qb.whereRaw('LOWER(s.guest_name) LIKE ?', [pattern])
        .orWhereRaw('LOWER(s.reference) LIKE ?', [pattern])
        .orWhereRaw('LOWER(s.guest_phone) LIKE ?', [pattern])
        .orWhereRaw('LOWER(r.number) LIKE ?', [pattern]);
    });
  }

  const rows = (await query) as Array<Record<string, unknown>>;
  return rows.map(mapStayRow);
}

export async function getStayDetail(
  rid: string,
  stayId: string,
): Promise<HotelStay> {
  assertTenantId(rid);
  const kx = getKnex();
  const row = (await kx('hotel_stays as s')
    .leftJoin('hotel_rooms as r', 'r.id', 's.room_id')
    .leftJoin('hotel_room_types as rt', 'rt.id', 's.room_type_id')
    .where({ 's.id': stayId, 's.restaurant_id': rid })
    .select(
      's.*',
      'r.number as room_number',
      'r.floor as room_floor',
      'r.status as room_status',
      'rt.name as room_type_name',
    )
    .first()) as Record<string, unknown> | undefined;

  if (!row) throw new AppError(404, 'Séjour introuvable.');

  const [folioRows, paymentRows] = await Promise.all([
    kx('hotel_folio_items')
      .where({ restaurant_id: rid, stay_id: stayId })
      .orderBy('created_at', 'asc'),
    kx('hotel_payments')
      .where({ restaurant_id: rid, stay_id: stayId })
      .orderBy('created_at', 'asc'),
  ]);

  const stay = mapStayRow(row);
  stay.folioItems = (folioRows as Array<Record<string, unknown>>).map(mapFolioItemRow);
  stay.payments = (paymentRows as Array<Record<string, unknown>>).map(mapPaymentRow);
  return stay;
}

export async function createStay(
  rid: string,
  auth: AuthContext,
  input: {
    roomId: string;
    guestName: string;
    guestPhone?: string;
    guestEmail?: string;
    guestIdType?: string;
    guestIdNumber?: string;
    adults?: number;
    children?: number;
    checkInDate: string;
    checkOutDate: string;
    nightlyRateXof?: number;
    source?: string;
    boardPlan?: 'RO' | 'BB' | 'HB' | 'FB';
    guestId?: string | null;
    companyId?: string | null;
    promoCode?: string;
    discountXof?: number;
    notes?: string;
    checkInNow?: boolean;
    depositAmountXof?: number;
    depositMethod?: HotelPaymentMethod;
  },
): Promise<HotelStay> {
  assertTenantId(rid);
  const nightsCount = computeHotelNights(input.checkInDate, input.checkOutDate);
  if (nightsCount <= 0) {
    throw new AppError(
      400,
      'La date de départ doit être postérieure à la date d’arrivée.',
    );
  }

  const stayId = newId('hst');
  const now = new Date().toISOString();

  await withTransaction(async (trx) => {
    const room = (await trx('hotel_rooms as r')
      .leftJoin('hotel_room_types as rt', 'rt.id', 'r.room_type_id')
      .where({ 'r.id': input.roomId, 'r.restaurant_id': rid })
      .select('r.*', 'rt.base_rate_xof', 'rt.name as room_type_name')
      .first()) as Record<string, unknown> | undefined;
    if (!room) throw new AppError(404, 'Chambre introuvable.');
    if (Number(room.active ?? 1) !== 1) {
      throw new AppError(409, 'Cette chambre est désactivée.');
    }
    if (String(room.status) === 'MAINTENANCE') {
      throw new AppError(409, 'Cette chambre est actuellement en maintenance.');
    }

    await assertNoRoomOverlap(
      trx,
      rid,
      input.roomId,
      input.checkInDate,
      input.checkOutDate,
    );

    const nightlyRateXof =
      input.nightlyRateXof !== undefined
        ? Math.round(input.nightlyRateXof)
        : Math.round(Number(room.base_rate_xof || 0));
    const roomChargesTotal = nightlyRateXof * nightsCount;
    const status: HotelStayStatus = input.checkInNow ? 'CHECKED_IN' : 'RESERVED';
    const reference = await generateStayReference(trx, rid);

    await trx('hotel_stays').insert({
      id: stayId,
      restaurant_id: rid,
      room_id: input.roomId,
      room_type_id: String(room.room_type_id),
      reference,
      guest_name: input.guestName.trim(),
      guest_phone: (input.guestPhone || '').trim(),
      guest_email: (input.guestEmail || '').trim(),
      guest_id_type: (input.guestIdType || '').trim(),
      guest_id_number: (input.guestIdNumber || '').trim(),
      adults: input.adults ?? 1,
      children: input.children ?? 0,
      check_in_date: input.checkInDate,
      check_out_date: input.checkOutDate,
      actual_check_in_at: input.checkInNow ? now : null,
      actual_check_out_at: null,
      nightly_rate_xof: nightlyRateXof,
      nights_count: nightsCount,
      status,
      source: (input.source || 'DIRECT').trim().toUpperCase(),
      board_plan: (input.boardPlan || 'RO').trim().toUpperCase(),
      guest_id: input.guestId || null,
      company_id: input.companyId || null,
      promo_code: (input.promoCode || '').trim().toUpperCase(),
      discount_xof: Math.max(0, Math.round(input.discountXof || 0)),
      notes: (input.notes || '').trim(),
      total_charges_xof: roomChargesTotal,
      total_paid_xof: 0,
      created_by_user_id: auth.userId,
      created_at: now,
      updated_at: now,
    });

    await trx('hotel_folio_items').insert({
      id: newId('hfi'),
      restaurant_id: rid,
      stay_id: stayId,
      category: 'ROOM_NIGHT',
      description: `Chambre ${String(room.number)} — ${nightsCount} nuit${nightsCount > 1 ? 's' : ''} (${input.checkInDate} → ${input.checkOutDate})`,
      quantity: nightsCount,
      unit_price_xof: nightlyRateXof,
      total_xof: roomChargesTotal,
      linked_order_id: null,
      posted_by_user_id: auth.userId,
      created_at: now,
    });

    if (input.depositAmountXof && input.depositAmountXof > 0) {
      await trx('hotel_payments').insert({
        id: newId('hpy'),
        restaurant_id: rid,
        stay_id: stayId,
        amount_xof: Math.round(input.depositAmountXof),
        method: input.depositMethod || 'CASH',
        reference: `ACOMPTE-${reference}`,
        notes: 'Acompte à la réservation',
        received_by_user_id: auth.userId,
        created_at: now,
      });
    }

    if (input.checkInNow) {
      await trx('hotel_rooms')
        .where({ id: input.roomId, restaurant_id: rid })
        .update({ status: 'OCCUPIED', updated_at: now });
    }

    await recalcStayTotals(trx, rid, stayId);

    await recordAudit(trx, {
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.role,
      restaurantId: rid,
      action: input.checkInNow ? 'HOTEL_STAY_CHECKED_IN' : 'HOTEL_STAY_CREATED',
      targetType: 'HOTEL_STAY',
      targetId: stayId,
      details: `${reference} · ${input.guestName.trim()} · Chambre ${String(room.number)}`,
    });
  });

  broadcastRestaurantEvent(rid, 'hotel:updated', { scope: 'stays', id: stayId });
  return getStayDetail(rid, stayId);
}

export async function updateStay(
  rid: string,
  auth: AuthContext,
  stayId: string,
  input: {
    roomId?: string;
    guestName?: string;
    guestPhone?: string;
    guestEmail?: string;
    guestIdType?: string;
    guestIdNumber?: string;
    adults?: number;
    children?: number;
    checkInDate?: string;
    checkOutDate?: string;
    nightlyRateXof?: number;
    notes?: string;
  },
): Promise<HotelStay> {
  assertTenantId(rid);
  const now = new Date().toISOString();

  await withTransaction(async (trx) => {
    const existing = (await trx('hotel_stays')
      .where({ id: stayId, restaurant_id: rid })
      .first()) as Record<string, unknown> | undefined;
    if (!existing) throw new AppError(404, 'Séjour introuvable.');

    const currentStatus = String(existing.status) as HotelStayStatus;
    if (
      currentStatus === 'CHECKED_OUT' ||
      currentStatus === 'CANCELLED' ||
      currentStatus === 'NO_SHOW'
    ) {
      throw new AppError(409, 'Impossible de modifier un séjour clôturé ou annulé.');
    }

    const nextRoomId = input.roomId || String(existing.room_id);
    const nextCheckIn = input.checkInDate || String(existing.check_in_date);
    const nextCheckOut = input.checkOutDate || String(existing.check_out_date);
    const nightsCount = computeHotelNights(nextCheckIn, nextCheckOut);
    if (nightsCount <= 0) {
      throw new AppError(
        400,
        'La date de départ doit être postérieure à la date d’arrivée.',
      );
    }

    const room = (await trx('hotel_rooms')
      .where({ id: nextRoomId, restaurant_id: rid })
      .first()) as Record<string, unknown> | undefined;
    if (!room) throw new AppError(404, 'Chambre cible introuvable.');
    if (nextRoomId !== String(existing.room_id) && String(room.status) === 'MAINTENANCE') {
      throw new AppError(409, 'La chambre cible est en maintenance.');
    }

    await assertNoRoomOverlap(trx, rid, nextRoomId, nextCheckIn, nextCheckOut, stayId);

    const nextNightlyRate =
      input.nightlyRateXof !== undefined
        ? Math.round(input.nightlyRateXof)
        : Number(existing.nightly_rate_xof || 0);

    const patch: Record<string, unknown> = {
      room_id: nextRoomId,
      room_type_id: String(room.room_type_id),
      check_in_date: nextCheckIn,
      check_out_date: nextCheckOut,
      nights_count: nightsCount,
      nightly_rate_xof: nextNightlyRate,
      updated_at: now,
    };
    if (input.guestName !== undefined) patch.guest_name = input.guestName.trim();
    if (input.guestPhone !== undefined) patch.guest_phone = input.guestPhone.trim();
    if (input.guestEmail !== undefined) patch.guest_email = input.guestEmail.trim();
    if (input.guestIdType !== undefined) patch.guest_id_type = input.guestIdType.trim();
    if (input.guestIdNumber !== undefined) patch.guest_id_number = input.guestIdNumber.trim();
    if (input.adults !== undefined) patch.adults = input.adults;
    if (input.children !== undefined) patch.children = input.children;
    if (input.notes !== undefined) patch.notes = input.notes.trim();
    if ('boardPlan' in input && input.boardPlan !== undefined) {
      patch.board_plan = String(input.boardPlan).toUpperCase();
    }
    if ('guestId' in input && input.guestId !== undefined) {
      patch.guest_id = input.guestId || null;
    }
    if ('companyId' in input && input.companyId !== undefined) {
      patch.company_id = input.companyId || null;
    }

    await trx('hotel_stays').where({ id: stayId, restaurant_id: rid }).update(patch);

    // Changement de chambre en cours de séjour
    if (currentStatus === 'CHECKED_IN' && nextRoomId !== String(existing.room_id)) {
      await trx('hotel_rooms')
        .where({ id: String(existing.room_id), restaurant_id: rid })
        .update({ status: 'DIRTY', updated_at: now });
      await trx('hotel_rooms')
        .where({ id: nextRoomId, restaurant_id: rid })
        .update({ status: 'OCCUPIED', updated_at: now });
    }

    // Resynchroniser la ligne ROOM_NIGHT principale si dates, chambre ou tarif ont changé
    const stayTimingChanged =
      nextRoomId !== String(existing.room_id) ||
      nextCheckIn !== String(existing.check_in_date) ||
      nextCheckOut !== String(existing.check_out_date) ||
      nextNightlyRate !== Number(existing.nightly_rate_xof || 0);

    if (stayTimingChanged) {
      const mainNightLine = await trx('hotel_folio_items')
        .where({ restaurant_id: rid, stay_id: stayId, category: 'ROOM_NIGHT' })
        .orderBy('created_at', 'asc')
        .first();
      const totalRoom = nightsCount * nextNightlyRate;
      const desc = `Chambre ${String(room.number)} — ${nightsCount} nuit${nightsCount > 1 ? 's' : ''} (${nextCheckIn} → ${nextCheckOut})`;
      if (mainNightLine) {
        await trx('hotel_folio_items')
          .where({ id: String(mainNightLine.id), restaurant_id: rid })
          .update({
            description: desc,
            quantity: nightsCount,
            unit_price_xof: nextNightlyRate,
            total_xof: totalRoom,
          });
      } else {
        await trx('hotel_folio_items').insert({
          id: newId('hfi'),
          restaurant_id: rid,
          stay_id: stayId,
          category: 'ROOM_NIGHT',
          description: desc,
          quantity: nightsCount,
          unit_price_xof: nextNightlyRate,
          total_xof: totalRoom,
          linked_order_id: null,
          posted_by_user_id: auth.userId,
          created_at: now,
        });
      }
      await recalcStayTotals(trx, rid, stayId);
    }

    await recordAudit(trx, {
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.role,
      restaurantId: rid,
      action: 'HOTEL_STAY_UPDATED',
      targetType: 'HOTEL_STAY',
      targetId: stayId,
      details: String(existing.reference),
    });
  });

  broadcastRestaurantEvent(rid, 'hotel:updated', { scope: 'stays', id: stayId });
  return getStayDetail(rid, stayId);
}

export async function checkInStay(
  rid: string,
  auth: AuthContext,
  stayId: string,
): Promise<HotelStay> {
  assertTenantId(rid);
  const now = new Date().toISOString();

  await withTransaction(async (trx) => {
    const stay = (await trx('hotel_stays')
      .where({ id: stayId, restaurant_id: rid })
      .first()) as Record<string, unknown> | undefined;
    if (!stay) throw new AppError(404, 'Séjour introuvable.');
    if (String(stay.status) !== 'RESERVED') {
      throw new AppError(409, 'Seule une réservation en attente peut être enregistrée (check-in).');
    }

    const room = (await trx('hotel_rooms')
      .where({ id: String(stay.room_id), restaurant_id: rid })
      .first()) as Record<string, unknown> | undefined;
    if (!room) throw new AppError(404, 'Chambre introuvable.');
    if (String(room.status) === 'OCCUPIED') {
      throw new AppError(
        409,
        `La chambre ${String(room.number)} est encore occupée. Effectuez d’abord le check-out précédent.`,
      );
    }
    if (String(room.status) === 'MAINTENANCE') {
      throw new AppError(409, `La chambre ${String(room.number)} est en maintenance.`);
    }

    await trx('hotel_stays')
      .where({ id: stayId, restaurant_id: rid })
      .update({
        status: 'CHECKED_IN',
        actual_check_in_at: now,
        updated_at: now,
      });

    await trx('hotel_rooms')
      .where({ id: String(stay.room_id), restaurant_id: rid })
      .update({ status: 'OCCUPIED', updated_at: now });

    await recordAudit(trx, {
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.role,
      restaurantId: rid,
      action: 'HOTEL_STAY_CHECKED_IN',
      targetType: 'HOTEL_STAY',
      targetId: stayId,
      details: `${String(stay.reference)} · Chambre ${String(room.number)}`,
    });
  });

  broadcastRestaurantEvent(rid, 'hotel:updated', { scope: 'stays', id: stayId });
  return getStayDetail(rid, stayId);
}

export async function checkOutStay(
  rid: string,
  auth: AuthContext,
  stayId: string,
  input: {
    paymentAmountXof?: number;
    paymentMethod?: HotelPaymentMethod;
    paymentReference?: string;
    allowPendingBalance?: boolean;
    notes?: string;
  } = {},
): Promise<HotelStay> {
  assertTenantId(rid);
  const now = new Date().toISOString();

  let settledOrderIds: string[] = [];
  await withTransaction(async (trx) => {
    const stay = (await trx('hotel_stays')
      .where({ id: stayId, restaurant_id: rid })
      .first()) as Record<string, unknown> | undefined;
    if (!stay) throw new AppError(404, 'Séjour introuvable.');
    if (String(stay.status) !== 'CHECKED_IN') {
      throw new AppError(409, 'Seul un séjour en cours peut être clôturé (check-out).');
    }

    if (input.paymentAmountXof && input.paymentAmountXof > 0) {
      await trx('hotel_payments').insert({
        id: newId('hpy'),
        restaurant_id: rid,
        stay_id: stayId,
        amount_xof: Math.round(input.paymentAmountXof),
        method: input.paymentMethod || 'CASH',
        reference: (input.paymentReference || '').trim(),
        notes: (input.notes || 'Règlement au check-out').trim(),
        received_by_user_id: auth.userId,
        created_at: now,
      });
    }

    const totals = await recalcStayTotals(trx, rid, stayId);
    if (totals.balanceDueXof > 0 && !input.allowPendingBalance) {
      throw new AppError(
        409,
        `Solde restant dû : ${totals.balanceDueXof.toLocaleString('fr-FR')} FCFA. Encaissez le solde ou confirmez un départ avec solde en attente.`,
      );
    }

    settledOrderIds = await settleLinkedRestaurantOrdersIfPaid(
      trx,
      rid,
      auth,
      stayId,
      String(stay.reference),
      totals.balanceDueXof,
      now,
    );

    await trx('hotel_stays')
      .where({ id: stayId, restaurant_id: rid })
      .update({
        status: 'CHECKED_OUT',
        actual_check_out_at: now,
        updated_at: now,
      });

    await trx('hotel_rooms')
      .where({ id: String(stay.room_id), restaurant_id: rid })
      .update({
        status: 'DIRTY',
        housekeeping_note: `Départ client (${String(stay.guest_name)}) — à remettre en état`,
        updated_at: now,
      });

    await recordAudit(trx, {
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.role,
      restaurantId: rid,
      action: 'HOTEL_STAY_CHECKED_OUT',
      targetType: 'HOTEL_STAY',
      targetId: stayId,
      details: `${String(stay.reference)} · Solde restant: ${totals.balanceDueXof} XOF`,
    });
  });

  broadcastRestaurantEvent(rid, 'hotel:updated', { scope: 'stays', id: stayId });
  for (const oid of settledOrderIds) {
    broadcastRestaurantEvent(rid, 'order:updated', { id: oid, hotelChargeStatus: 'SETTLED_BY_HOTEL' });
  }
  return getStayDetail(rid, stayId);
}

export async function cancelStay(
  rid: string,
  auth: AuthContext,
  stayId: string,
  nextStatus: 'CANCELLED' | 'NO_SHOW' = 'CANCELLED',
): Promise<HotelStay> {
  assertTenantId(rid);
  const now = new Date().toISOString();

  await withTransaction(async (trx) => {
    const stay = (await trx('hotel_stays')
      .where({ id: stayId, restaurant_id: rid })
      .first()) as Record<string, unknown> | undefined;
    if (!stay) throw new AppError(404, 'Séjour introuvable.');
    if (String(stay.status) !== 'RESERVED') {
      throw new AppError(409, 'Seule une réservation non enregistrée peut être annulée ou marquée no-show.');
    }

    await trx('hotel_stays')
      .where({ id: stayId, restaurant_id: rid })
      .update({ status: nextStatus, updated_at: now });

    await recordAudit(trx, {
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.role,
      restaurantId: rid,
      action: nextStatus === 'NO_SHOW' ? 'HOTEL_STAY_NO_SHOW' : 'HOTEL_STAY_CANCELLED',
      targetType: 'HOTEL_STAY',
      targetId: stayId,
      details: String(stay.reference),
    });
  });

  broadcastRestaurantEvent(rid, 'hotel:updated', { scope: 'stays', id: stayId });
  return getStayDetail(rid, stayId);
}

export async function addFolioItem(
  rid: string,
  auth: AuthContext,
  stayId: string,
  input: {
    category: HotelFolioCategory;
    description: string;
    quantity?: number;
    unitPriceXof: number;
    linkedOrderId?: string | null;
    signatureDataUrl?: string | null;
    signedByName?: string | null;
  },
): Promise<HotelStay> {
  assertTenantId(rid);
  const now = new Date().toISOString();

  await withTransaction(async (trx) => {
    const stay = (await trx('hotel_stays')
      .where({ id: stayId, restaurant_id: rid })
      .first()) as Record<string, unknown> | undefined;
    if (!stay) throw new AppError(404, 'Séjour introuvable.');
    if (String(stay.status) === 'CANCELLED' || String(stay.status) === 'NO_SHOW') {
      throw new AppError(409, 'Impossible d’ajouter une prestation sur un séjour annulé.');
    }

    if (input.linkedOrderId) {
      const order = await trx('orders')
        .where({ id: input.linkedOrderId, restaurant_id: rid })
        .first();
      if (!order) {
        throw new AppError(404, 'Commande restaurant liée introuvable.');
      }
    }

    const quantity = Math.max(1, Math.round(input.quantity ?? 1));
    const unitPriceXof = Math.round(input.unitPriceXof);
    const totalXof = quantity * unitPriceXof;
    const cleanSignature = input.signatureDataUrl?.trim() || null;
    const cleanSigner = cleanSignature
      ? (input.signedByName?.trim() || String(stay.guest_name || 'Client')).slice(0, 160)
      : null;

    await trx('hotel_folio_items').insert({
      id: newId('hfi'),
      restaurant_id: rid,
      stay_id: stayId,
      category: input.category,
      description: input.description.trim(),
      quantity,
      unit_price_xof: unitPriceXof,
      total_xof: totalXof,
      linked_order_id: input.linkedOrderId || null,
      posted_by_user_id: auth.userId,
      signature_data_url: cleanSignature,
      signed_by_name: cleanSigner,
      signed_at: cleanSignature ? now : null,
      created_at: now,
    });

    await recalcStayTotals(trx, rid, stayId);
    await recordAudit(trx, {
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.role,
      restaurantId: rid,
      action: 'HOTEL_FOLIO_ITEM_ADDED',
      targetType: 'HOTEL_STAY',
      targetId: stayId,
      details: `${input.category}: ${input.description.trim()} (${totalXof} XOF)${
        cleanSignature ? ` · signé par ${cleanSigner}` : ''
      }`,
    });
  });

  broadcastRestaurantEvent(rid, 'hotel:updated', { scope: 'folio', id: stayId });
  return getStayDetail(rid, stayId);
}

export async function removeFolioItem(
  rid: string,
  auth: AuthContext,
  stayId: string,
  itemId: string,
): Promise<HotelStay> {
  assertTenantId(rid);
  await withTransaction(async (trx) => {
    const item = (await trx('hotel_folio_items')
      .where({ id: itemId, stay_id: stayId, restaurant_id: rid })
      .first()) as Record<string, unknown> | undefined;
    if (!item) throw new AppError(404, 'Ligne de folio introuvable.');

    const stay = (await trx('hotel_stays')
      .where({ id: stayId, restaurant_id: rid })
      .first()) as Record<string, unknown> | undefined;
    if (!stay || String(stay.status) === 'CHECKED_OUT') {
      throw new AppError(409, 'Impossible de supprimer une prestation sur un séjour clôturé.');
    }

    await trx('hotel_folio_items')
      .where({ id: itemId, stay_id: stayId, restaurant_id: rid })
      .delete();

    await recalcStayTotals(trx, rid, stayId);
    await recordAudit(trx, {
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.role,
      restaurantId: rid,
      action: 'HOTEL_FOLIO_ITEM_REMOVED',
      targetType: 'HOTEL_STAY',
      targetId: stayId,
      details: String(item.description),
    });
  });

  broadcastRestaurantEvent(rid, 'hotel:updated', { scope: 'folio', id: stayId });
  return getStayDetail(rid, stayId);
}

export async function addHotelPayment(
  rid: string,
  auth: AuthContext,
  stayId: string,
  input: {
    amountXof: number;
    method: HotelPaymentMethod;
    reference?: string;
    notes?: string;
  },
): Promise<HotelStay> {
  assertTenantId(rid);
  const now = new Date().toISOString();

  let settledOrderIds: string[] = [];
  await withTransaction(async (trx) => {
    const stay = (await trx('hotel_stays')
      .where({ id: stayId, restaurant_id: rid })
      .first()) as Record<string, unknown> | undefined;
    if (!stay) throw new AppError(404, 'Séjour introuvable.');

    const amountXof = Math.round(input.amountXof);
    await trx('hotel_payments').insert({
      id: newId('hpy'),
      restaurant_id: rid,
      stay_id: stayId,
      amount_xof: amountXof,
      method: input.method,
      reference: (input.reference || '').trim(),
      notes: (input.notes || '').trim(),
      received_by_user_id: auth.userId,
      created_at: now,
    });

    const totals = await recalcStayTotals(trx, rid, stayId);
    settledOrderIds = await settleLinkedRestaurantOrdersIfPaid(
      trx,
      rid,
      auth,
      stayId,
      String(stay.reference),
      totals.balanceDueXof,
      now,
    );

    await recordAudit(trx, {
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRole: auth.role,
      restaurantId: rid,
      action: 'HOTEL_PAYMENT_RECORDED',
      targetType: 'HOTEL_STAY',
      targetId: stayId,
      details: `${amountXof} XOF via ${input.method}`,
    });
  });

  broadcastRestaurantEvent(rid, 'hotel:updated', { scope: 'payments', id: stayId });
  for (const oid of settledOrderIds) {
    broadcastRestaurantEvent(rid, 'order:updated', { id: oid, hotelChargeStatus: 'SETTLED_BY_HOTEL' });
  }
  return getStayDetail(rid, stayId);
}

// =========================================================================
// DASHBOARD HÔTEL
// =========================================================================

export async function getHotelDashboard(
  rid: string,
  dateParam?: string,
): Promise<HotelDashboardSummary> {
  assertTenantId(rid);
  const date = dateParam || todayIsoDate();
  const kx = getKnex();

  const [rooms, staysRows, folioSums, paymentsSum] = await Promise.all([
    listRooms(rid),
    kx('hotel_stays as s')
      .leftJoin('hotel_rooms as r', 'r.id', 's.room_id')
      .leftJoin('hotel_room_types as rt', 'rt.id', 's.room_type_id')
      .where('s.restaurant_id', rid)
      .select(
        's.*',
        'r.number as room_number',
        'r.floor as room_floor',
        'r.status as room_status',
        'rt.name as room_type_name',
      )
      .orderBy('s.check_in_date', 'asc'),
    kx('hotel_folio_items')
      .where({ restaurant_id: rid })
      .select('category')
      .sum<{ category: string; total: string | number | null }[]>('total_xof as total')
      .groupBy('category'),
    kx('hotel_payments')
      .where({ restaurant_id: rid })
      .sum<{ total: string | number | null }[]>('amount_xof as total')
      .first(),
  ]);

  const activeRooms = rooms.filter((r) => r.active);
  const totalRooms = activeRooms.length;
  const availableRooms = activeRooms.filter((r) => r.status === 'AVAILABLE').length;
  const occupiedRooms = activeRooms.filter((r) => r.status === 'OCCUPIED').length;
  const dirtyRooms = activeRooms.filter((r) => r.status === 'DIRTY').length;
  const cleaningRooms = activeRooms.filter((r) => r.status === 'CLEANING').length;
  const maintenanceRooms = activeRooms.filter((r) => r.status === 'MAINTENANCE').length;
  const sellableRooms = Math.max(0, totalRooms - maintenanceRooms);
  const occupancyRatePercent =
    sellableRooms > 0 ? Math.round((occupiedRooms / sellableRooms) * 100) : 0;

  const stays = (staysRows as Array<Record<string, unknown>>).map(mapStayRow);
  const todayArrivals = stays.filter(
    (s) => s.status === 'RESERVED' && s.checkInDate <= date,
  );
  const todayDepartures = stays.filter(
    (s) => s.status === 'CHECKED_IN' && s.checkOutDate <= date,
  );
  const activeStaysCount = stays.filter((s) => s.status === 'CHECKED_IN').length;
  const reservedUpcomingCount = stays.filter((s) => s.status === 'RESERVED').length;
  const pendingBalanceXof = stays
    .filter((s) => s.status === 'RESERVED' || s.status === 'CHECKED_IN' || s.status === 'CHECKED_OUT')
    .reduce((acc, s) => acc + s.balanceDueXof, 0);

  let roomRevenueXof = 0;
  let extrasRevenueXof = 0;
  for (const row of folioSums as Array<{ category: string; total: string | number | null }>) {
    const amount = Math.round(Number(row.total || 0));
    if (row.category === 'ROOM_NIGHT') {
      roomRevenueXof += amount;
    } else {
      extrasRevenueXof += amount;
    }
  }

  return {
    date,
    totalRooms,
    availableRooms,
    occupiedRooms,
    dirtyRooms,
    cleaningRooms,
    maintenanceRooms,
    occupancyRatePercent,
    arrivalsToday: todayArrivals.length,
    departuresToday: todayDepartures.length,
    activeStaysCount,
    reservedUpcomingCount,
    roomRevenueXof,
    extrasRevenueXof,
    totalCollectedXof: Math.round(Number(paymentsSum?.total || 0)),
    pendingBalanceXof,
    todayArrivals,
    todayDepartures,
    rooms: activeRooms,
  };
}
