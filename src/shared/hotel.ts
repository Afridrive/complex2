export type HotelRoomStatus =
  | 'AVAILABLE'
  | 'OCCUPIED'
  | 'DIRTY'
  | 'CLEANING'
  | 'MAINTENANCE';

export type HotelStayStatus =
  | 'RESERVED'
  | 'CHECKED_IN'
  | 'CHECKED_OUT'
  | 'CANCELLED'
  | 'NO_SHOW';

export type HotelFolioCategory =
  | 'ROOM_NIGHT'
  | 'MINIBAR'
  | 'BREAKFAST'
  | 'ROOM_SERVICE'
  | 'LAUNDRY'
  | 'PARKING'
  | 'OTHER';

export type HotelPaymentMethod =
  | 'CASH'
  | 'WAVE'
  | 'ORANGE_MONEY'
  | 'MTN_MOMO'
  | 'CARD';

export type HotelIdType = 'CNI' | 'PASSPORT' | 'RESIDENCE' | 'DRIVER_LICENSE' | 'OTHER';

export interface HotelRoomType {
  id: string;
  restaurantId: string;
  name: string;
  code: string;
  description: string;
  baseRateXof: number;
  capacityAdults: number;
  capacityChildren: number;
  amenities: string[];
  active: boolean;
  roomsCount?: number;
  availableRoomsCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface HotelRoom {
  id: string;
  restaurantId: string;
  roomTypeId: string;
  roomTypeName?: string;
  roomTypeCode?: string;
  baseRateXof?: number;
  number: string;
  floor: string;
  status: HotelRoomStatus;
  housekeepingNote: string;
  lastCleanedAt: string | null;
  active: boolean;
  currentStayId?: string | null;
  currentGuestName?: string | null;
  currentCheckOutDate?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface HotelFolioItem {
  id: string;
  restaurantId: string;
  stayId: string;
  category: HotelFolioCategory;
  description: string;
  quantity: number;
  unitPriceXof: number;
  totalXof: number;
  linkedOrderId: string | null;
  postedByUserId: string | null;
  signatureDataUrl?: string | null;
  signedByName?: string | null;
  signedAt?: string | null;
  createdAt: string;
}

export interface HotelPayment {
  id: string;
  restaurantId: string;
  stayId: string;
  amountXof: number;
  method: HotelPaymentMethod;
  reference: string;
  notes: string;
  receivedByUserId: string | null;
  createdAt: string;
}

export interface HotelStay {
  id: string;
  restaurantId: string;
  roomId: string;
  roomNumber?: string;
  roomFloor?: string;
  roomStatus?: HotelRoomStatus;
  roomTypeId: string;
  roomTypeName?: string;
  reference: string;
  guestName: string;
  guestPhone: string;
  guestEmail: string;
  guestIdType: string;
  guestIdNumber: string;
  adults: number;
  children: number;
  checkInDate: string;
  checkOutDate: string;
  actualCheckInAt: string | null;
  actualCheckOutAt: string | null;
  nightlyRateXof: number;
  nightsCount: number;
  status: HotelStayStatus;
  source: string;
  boardPlan?: HotelBoardPlan;
  guestId?: string | null;
  companyId?: string | null;
  promoCode?: string;
  discountXof?: number;
  notes: string;
  totalChargesXof: number;
  totalPaidXof: number;
  balanceDueXof: number;
  createdByUserId: string | null;
  createdAt: string;
  updatedAt: string;
  folioItems?: HotelFolioItem[];
  payments?: HotelPayment[];
}

export interface HotelDashboardSummary {
  date: string;
  totalRooms: number;
  availableRooms: number;
  occupiedRooms: number;
  dirtyRooms: number;
  cleaningRooms: number;
  maintenanceRooms: number;
  occupancyRatePercent: number;
  arrivalsToday: number;
  departuresToday: number;
  activeStaysCount: number;
  reservedUpcomingCount: number;
  roomRevenueXof: number;
  extrasRevenueXof: number;
  totalCollectedXof: number;
  pendingBalanceXof: number;
  todayArrivals: HotelStay[];
  todayDepartures: HotelStay[];
  rooms: HotelRoom[];
}

export const HOTEL_ROOM_STATUS_LABELS: Record<HotelRoomStatus, string> = {
  AVAILABLE: 'Libre & propre',
  OCCUPIED: 'Occupée',
  DIRTY: 'À nettoyer',
  CLEANING: 'Nettoyage en cours',
  MAINTENANCE: 'Maintenance',
};

export const HOTEL_STAY_STATUS_LABELS: Record<HotelStayStatus, string> = {
  RESERVED: 'Réservée',
  CHECKED_IN: 'En séjour',
  CHECKED_OUT: 'Clôturée',
  CANCELLED: 'Annulée',
  NO_SHOW: 'No-show',
};

export const HOTEL_FOLIO_CATEGORY_LABELS: Record<HotelFolioCategory, string> = {
  ROOM_NIGHT: 'Nuitée(s)',
  MINIBAR: 'Minibar',
  BREAKFAST: 'Petit-déjeuner',
  ROOM_SERVICE: 'Room Service',
  LAUNDRY: 'Blanchisserie',
  PARKING: 'Parking',
  OTHER: 'Autre prestation',
};

export const HOTEL_PAYMENT_METHOD_LABELS: Record<HotelPaymentMethod, string> = {
  CASH: 'Espèces',
  WAVE: 'Wave',
  ORANGE_MONEY: 'Orange Money',
  MTN_MOMO: 'MTN MoMo',
  CARD: 'Carte bancaire',
};

export const HOTEL_ID_TYPE_LABELS: Record<HotelIdType, string> = {
  CNI: 'CNI / Carte d’identité',
  PASSPORT: 'Passeport',
  RESIDENCE: 'Carte de séjour',
  DRIVER_LICENSE: 'Permis de conduire',
  OTHER: 'Autre pièce',
};

export type HotelExpenseCategory =
  | 'HOUSEKEEPING'
  | 'MAINTENANCE'
  | 'UTILITIES'
  | 'AMENITIES'
  | 'STAFF'
  | 'TAXES'
  | 'MARKETING'
  | 'OTHER';

export interface HotelExpense {
  id: string;
  restaurantId: string;
  category: HotelExpenseCategory;
  description: string;
  supplier: string;
  amountXof: number;
  paymentMethod: HotelPaymentMethod;
  reference: string;
  expenseDate: string;
  notes: string;
  createdByUserId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface HotelFinancePaymentEntry {
  id: string;
  stayId: string;
  stayReference: string;
  guestName: string;
  roomNumber: string;
  amountXof: number;
  method: HotelPaymentMethod;
  reference: string;
  notes: string;
  createdAt: string;
}

export interface HotelFinanceCategoryBreakdown {
  category: string;
  label: string;
  amountXof: number;
  count: number;
  sharePercent: number;
}

export interface HotelFinanceRoomTypePerf {
  roomTypeId: string;
  roomTypeName: string;
  nightsSold: number;
  staysCount: number;
  revenueXof: number;
  avgRateXof: number;
}

export interface HotelFinanceDailyPoint {
  date: string;
  collectedXof: number;
  expensesXof: number;
  netXof: number;
}

export interface HotelFinanceSummary {
  from: string;
  to: string;
  daysCount: number;
  sellableRooms: number;
  roomRevenueXof: number;
  extrasRevenueXof: number;
  billedTotalXof: number;
  collectedTotalXof: number;
  expensesTotalXof: number;
  netCashFlowXof: number;
  netOperatingMarginXof: number;
  marginPercent: number;
  collectionRatePercent: number;
  pendingBalanceXof: number;
  pendingStaysCount: number;
  nightsSold: number;
  staysCount: number;
  adrXof: number;
  revParXof: number;
  avgStayValueXof: number;
  revenueByCategory: HotelFinanceCategoryBreakdown[];
  paymentsByMethod: HotelFinanceCategoryBreakdown[];
  expensesByCategory: HotelFinanceCategoryBreakdown[];
  roomTypePerformance: HotelFinanceRoomTypePerf[];
  dailySeries: HotelFinanceDailyPoint[];
  payments: HotelFinancePaymentEntry[];
  expenses: HotelExpense[];
  pendingStays: HotelStay[];
}

export const HOTEL_EXPENSE_CATEGORY_LABELS: Record<HotelExpenseCategory, string> = {
  HOUSEKEEPING: 'Ménage & blanchisserie',
  MAINTENANCE: 'Maintenance & technique',
  UTILITIES: 'Énergie, eau & internet',
  AMENITIES: 'Accueil, minibar & consommables',
  STAFF: 'Personnel hôtelier',
  TAXES: 'Taxes de séjour & fiscales',
  MARKETING: 'Commercial & plateformes OTA',
  OTHER: 'Autre charge',
};

export interface HotelSettings {
  restaurantId: string;
  hotelName: string;
  hotelPhone: string;
  hotelEmail: string;
  hotelAddress: string;
  starRating: number;
  defaultCheckInTime: string;
  defaultCheckOutTime: string;
  lateCheckOutFeePercent: number;
  requireGuestIdOnCheckIn: boolean;
  allowPendingBalanceCheckOut: boolean;
  autoDirtyOnCheckOut: boolean;
  cityTaxPerNightXof: number;
  vatRatePercent: number;
  invoicePrefix: string;
  receiptFooter: string;
  cancellationPolicy: string;
  acceptedPaymentMethods: HotelPaymentMethod[];
  updatedAt: string;
}

export const ALL_HOTEL_PAYMENT_METHODS: HotelPaymentMethod[] = [
  'CASH',
  'WAVE',
  'ORANGE_MONEY',
  'MTN_MOMO',
  'CARD',
];

export type HotelBoardPlan = 'RO' | 'BB' | 'HB' | 'FB';
export type HotelStaySource = 'DIRECT' | 'WALK_IN' | 'ONLINE' | 'ICAL' | 'COMPANY';

export const HOTEL_BOARD_PLAN_LABELS: Record<HotelBoardPlan, string> = {
  RO: 'Chambre seule',
  BB: 'Petit-déjeuner inclus (BB)',
  HB: 'Demi-pension (HB)',
  FB: 'Pension complète (FB)',
};

export const HOTEL_BOARD_PLAN_SHORT: Record<HotelBoardPlan, string> = {
  RO: 'RO',
  BB: 'BB',
  HB: 'HB',
  FB: 'FB',
};

export const HOTEL_STAY_SOURCE_LABELS: Record<HotelStaySource, string> = {
  DIRECT: 'Réception / Direct',
  WALK_IN: 'Walk-in',
  ONLINE: 'Réservation en ligne',
  ICAL: 'OTA / iCal',
  COMPANY: 'Entreprise / Agence',
};

export interface HotelGuest {
  id: string;
  restaurantId: string;
  fullName: string;
  phone: string;
  email: string;
  idType: HotelIdType;
  idNumber: string;
  nationality: string;
  vipStatus: boolean;
  blacklisted: boolean;
  preferences: string;
  notes: string;
  staysCount?: number;
  totalSpentXof?: number;
  lastStayDate?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface HotelCompany {
  id: string;
  restaurantId: string;
  name: string;
  contactName: string;
  email: string;
  phone: string;
  taxId: string;
  discountPercent: number;
  creditLimitXof: number;
  billingAddress: string;
  notes: string;
  active: boolean;
  staysCount?: number;
  outstandingBalanceXof?: number;
  totalBilledXof?: number;
  createdAt: string;
  updatedAt: string;
}

export type HotelRateRuleType = 'SEASON' | 'WEEKEND' | 'LONG_STAY' | 'PROMO';
export type HotelRateModifierType = 'PERCENT' | 'FIXED_DELTA';

export interface HotelRateRule {
  id: string;
  restaurantId: string;
  name: string;
  ruleType: HotelRateRuleType;
  roomTypeId: string | null;
  roomTypeName?: string;
  startDate: string | null;
  endDate: string | null;
  daysOfWeek: number[];
  minNights: number;
  promoCode: string;
  modifierType: HotelRateModifierType;
  modifierValue: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export const HOTEL_RATE_RULE_TYPE_LABELS: Record<HotelRateRuleType, string> = {
  SEASON: 'Saison',
  WEEKEND: 'Week-end',
  LONG_STAY: 'Long séjour',
  PROMO: 'Code promo',
};

export type HotelMaintenanceCategory =
  | 'PLUMBING'
  | 'ELECTRICAL'
  | 'AC'
  | 'LOCK'
  | 'FURNITURE'
  | 'OTHER';
export type HotelMaintenancePriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
export type HotelMaintenanceStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';

export interface HotelMaintenanceTicket {
  id: string;
  restaurantId: string;
  roomId: string;
  roomNumber?: string;
  title: string;
  description: string;
  category: HotelMaintenanceCategory;
  priority: HotelMaintenancePriority;
  status: HotelMaintenanceStatus;
  assignedTo: string;
  photoUrl: string;
  blockRoom: boolean;
  reportedAt: string;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export const HOTEL_MAINTENANCE_CATEGORY_LABELS: Record<HotelMaintenanceCategory, string> = {
  PLUMBING: 'Plomberie',
  ELECTRICAL: 'Électricité',
  AC: 'Climatisation',
  LOCK: 'Serrure / Accès',
  FURNITURE: 'Mobilier',
  OTHER: 'Autre',
};

export const HOTEL_MAINTENANCE_PRIORITY_LABELS: Record<HotelMaintenancePriority, string> = {
  LOW: 'Basse',
  MEDIUM: 'Normale',
  HIGH: 'Haute',
  URGENT: 'Urgente',
};

export const HOTEL_MAINTENANCE_STATUS_LABELS: Record<HotelMaintenanceStatus, string> = {
  OPEN: 'Ouvert',
  IN_PROGRESS: 'En cours',
  RESOLVED: 'Résolu',
};

export type HotelInventoryCategory = 'LINEN' | 'AMENITIES' | 'MINIBAR' | 'CLEANING' | 'OTHER';
export type HotelInventoryMovementType = 'IN' | 'OUT' | 'ADJUST' | 'LAUNDRY_OUT' | 'LAUNDRY_IN';

export interface HotelInventoryItem {
  id: string;
  restaurantId: string;
  name: string;
  category: HotelInventoryCategory;
  unit: string;
  quantity: number;
  minThreshold: number;
  unitCostXof: number;
  notes: string;
  lowStock?: boolean;
  updatedAt: string;
}

export interface HotelInventoryMovement {
  id: string;
  restaurantId: string;
  itemId: string;
  itemName?: string;
  movementType: HotelInventoryMovementType;
  quantityDelta: number;
  reason: string;
  roomId: string | null;
  roomNumber?: string | null;
  createdByUserId: string | null;
  createdAt: string;
}

export const HOTEL_INVENTORY_CATEGORY_LABELS: Record<HotelInventoryCategory, string> = {
  LINEN: 'Linge & draps',
  AMENITIES: 'Produits d’accueil',
  MINIBAR: 'Minibar',
  CLEANING: 'Produits ménage',
  OTHER: 'Autre stock',
};

export const HOTEL_INVENTORY_MOVEMENT_LABELS: Record<HotelInventoryMovementType, string> = {
  IN: 'Entrée / Réappro',
  OUT: 'Sortie / Conso',
  ADJUST: 'Ajustement',
  LAUNDRY_OUT: 'Envoi blanchisserie',
  LAUNDRY_IN: 'Retour blanchisserie',
};

export type HotelServiceRequestType =
  | 'HOUSEKEEPING'
  | 'WAKE_UP'
  | 'ROOM_SERVICE'
  | 'MAINTENANCE'
  | 'OTHER';
export type HotelServiceRequestStatus = 'PENDING' | 'IN_PROGRESS' | 'DONE' | 'CANCELLED';

export interface HotelServiceRequest {
  id: string;
  restaurantId: string;
  roomId: string;
  roomNumber?: string;
  stayId: string | null;
  guestName?: string | null;
  requestType: HotelServiceRequestType;
  message: string;
  wakeUpTime: string | null;
  status: HotelServiceRequestStatus;
  createdAt: string;
  updatedAt: string;
}

export const HOTEL_SERVICE_REQUEST_TYPE_LABELS: Record<HotelServiceRequestType, string> = {
  HOUSEKEEPING: 'Demande de ménage',
  WAKE_UP: 'Réveil téléphonique',
  ROOM_SERVICE: 'Room service',
  MAINTENANCE: 'Incident technique',
  OTHER: 'Autre demande',
};

export const HOTEL_SERVICE_REQUEST_STATUS_LABELS: Record<HotelServiceRequestStatus, string> = {
  PENDING: 'En attente',
  IN_PROGRESS: 'En cours',
  DONE: 'Traitée',
  CANCELLED: 'Annulée',
};

export type HotelIcalProvider = 'BOOKING' | 'AIRBNB' | 'EXPEDIA' | 'OTHER';

export interface HotelIcalFeed {
  id: string;
  restaurantId: string;
  roomId: string;
  roomNumber?: string;
  provider: HotelIcalProvider;
  feedUrl: string;
  exportToken: string;
  lastSyncedAt: string | null;
  lastSyncStatus: string;
  createdAt: string;
  updatedAt: string;
}

export interface HotelNightAudit {
  id: string;
  restaurantId: string;
  auditDate: string;
  noShowsMarked: number;
  pendingBalancesCount: number;
  pendingBalancesTotalXof: number;
  occupiedRoomsCount: number;
  totalRoomsCount: number;
  occupancyRatePercent: number;
  nightRevenueXof: number;
  notes: string;
  createdByUserId: string | null;
  createdAt: string;
}

export type HotelMessageChannel = 'EMAIL' | 'SMS' | 'WHATSAPP';
export type HotelMessageEventType =
  | 'BOOKING_CONFIRM'
  | 'PRE_ARRIVAL'
  | 'CHECK_OUT_RECEIPT'
  | 'CUSTOM';

export interface HotelMessageLog {
  id: string;
  restaurantId: string;
  stayId: string | null;
  channel: HotelMessageChannel;
  eventType: HotelMessageEventType;
  recipient: string;
  subject: string;
  body: string;
  status: 'SENT' | 'LOGGED';
  createdAt: string;
}

export const HOTEL_MESSAGE_EVENT_LABELS: Record<HotelMessageEventType, string> = {
  BOOKING_CONFIRM: 'Confirmation de réservation',
  PRE_ARRIVAL: 'Rappel avant arrivée',
  CHECK_OUT_RECEIPT: 'Reçu / Facture départ',
  CUSTOM: 'Message libre',
};

export interface HotelPriceQuote {
  roomTypeId: string;
  checkInDate: string;
  checkOutDate: string;
  nightsCount: number;
  baseNightlyRateXof: number;
  subtotalXof: number;
  appliedRules: { name: string; amountXof: number }[];
  discountXof: number;
  totalXof: number;
  avgNightlyRateXof: number;
  cityTaxTotalXof: number;
}

export interface HotelSupplier {
  id: string;
  restaurantId: string;
  name: string;
  category: HotelExpenseCategory;
  contactName: string;
  phone: string;
  email: string;
  taxId: string;
  notes: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export type HotelPurchaseOrderStatus = 'ORDERED' | 'RECEIVED' | 'PARTIAL' | 'PAID' | 'CANCELLED';

export interface HotelPurchaseOrder {
  id: string;
  restaurantId: string;
  supplierId: string | null;
  supplierName?: string;
  reference: string;
  description: string;
  amountXof: number;
  paidXof: number;
  balanceDueXof: number;
  status: HotelPurchaseOrderStatus;
  orderDate: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export const HOTEL_PO_STATUS_LABELS: Record<HotelPurchaseOrderStatus, string> = {
  ORDERED: 'Commandé',
  RECEIVED: 'Reçu',
  PARTIAL: 'Partiel',
  PAID: 'Payé',
  CANCELLED: 'Annulé',
};

export interface HotelCashSession {
  id: string;
  restaurantId: string;
  openedByName: string;
  closedByName: string;
  openingFloatXof: number;
  expectedCashXof: number;
  countedCashXof: number | null;
  varianceXof: number;
  status: 'OPEN' | 'CLOSED';
  notes: string;
  openedAt: string;
  closedAt: string | null;
}

export interface HotelPayrollEntry {
  id: string;
  restaurantId: string;
  staffName: string;
  roleLabel: string;
  periodMonth: string;
  baseSalaryXof: number;
  bonusXof: number;
  deductionXof: number;
  netXof: number;
  status: 'DRAFT' | 'PAID';
  paymentMethod: string;
  paidAt: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type HotelB2bDocType = 'PROFORMA' | 'INVOICE' | 'CREDIT_NOTE';
export type HotelB2bDocStatus = 'DRAFT' | 'ISSUED' | 'PAID' | 'CANCELLED';

export interface HotelB2bInvoiceLine {
  description: string;
  quantity: number;
  unitPriceXof: number;
}

export interface HotelB2bInvoice {
  id: string;
  restaurantId: string;
  companyId: string | null;
  stayId: string | null;
  docNumber: string;
  docType: HotelB2bDocType;
  clientName: string;
  clientCompany: string;
  clientTaxId: string;
  clientEmail: string;
  clientPhone: string;
  subtotalXof: number;
  taxRatePercent: number;
  taxXof: number;
  cityTaxXof: number;
  totalXof: number;
  paidXof: number;
  status: HotelB2bDocStatus;
  fneReference: string;
  dueDate: string;
  lines: HotelB2bInvoiceLine[];
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface HotelRestaurantTransfer {
  orderId: string;
  orderNumber: string;
  stayId: string;
  stayReference: string;
  guestName: string;
  roomNumber: string;
  serviceLabel: string;
  totalXof: number;
  paidXof: number;
  status: string;
  hotelChargeStatus: string;
  createdAt: string;
}

export interface HotelAuditEntry {
  id: string;
  action: string;
  targetType: string;
  targetId: string;
  actorEmail: string;
  details: string;
  createdAt: string;
}

export interface HotelFinanceWorkspaceData {
  summary: HotelFinanceSummary;
  hotelOwnRevenueXof: number;
  restaurantChargedTotalXof: number;
  restaurantSettledTotalXof: number;
  restaurantPendingTotalXof: number;
  restaurantTransfers: HotelRestaurantTransfer[];
  suppliers: HotelSupplier[];
  purchaseOrders: HotelPurchaseOrder[];
  totalPayablesXof: number;
  cashSessions: HotelCashSession[];
  payrollEntries: HotelPayrollEntry[];
  payrollTotalNetXof: number;
  b2bInvoices: HotelB2bInvoice[];
  b2bTotalInvoicedXof: number;
  b2bPendingXof: number;
  guests: HotelGuest[];
  companies: HotelCompany[];
  openMaintenanceCount: number;
  lowStockCount: number;
  auditLogs: HotelAuditEntry[];
}

export function computeHotelNights(checkInDate: string, checkOutDate: string): number {
  const start = Date.parse(`${checkInDate}T00:00:00Z`);
  const end = Date.parse(`${checkOutDate}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    return 0;
  }
  return Math.max(1, Math.round((end - start) / 86_400_000));
}
