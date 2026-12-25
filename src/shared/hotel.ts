export type HotelRoomStatus =
  | 'AVAILABLE'
  | 'OCCUPIED'
  | 'DIRTY'
  | 'CLEANING'
  | 'INSPECTION'
  | 'MAINTENANCE';

export type HotelStayStatus =
  | 'RESERVED'
  | 'CHECKED_IN'
  | 'CHECKED_OUT'
  | 'CANCELLED'
  | 'NO_SHOW';

export type HotelFolioCategory =
  | 'ROOM_NIGHT'
  | 'CITY_TAX'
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
  lastInspectedAt?: string | null;
  lastInspectedBy?: string;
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
  baseSubtotalXof?: number;
  surchargeXof?: number;
  roomTotalXof?: number;
  cityTaxTotalXof?: number;
  vatRatePercent?: number;
  vatAmountXof?: number;
  pricingSnapshotJson?: string;
  idempotencyKey?: string | null;
  cancellationReason?: string;
  groupReference?: string | null;
  cancelledAt?: string | null;
  cancelledByUserId?: string | null;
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

export interface HotelRoomBlock {
  id: string;
  restaurantId: string;
  roomId: string;
  roomNumber?: string;
  startDate: string;
  endDate: string;
  reason: string;
  status: 'ACTIVE' | 'RELEASED';
  createdByUserId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface HotelStayHistoryEntry {
  id: string;
  action: string;
  actorEmail: string;
  actorRole: string;
  details: string;
  createdAt: string;
}

export interface HotelDashboardSummary {
  date: string;
  totalRooms: number;
  availableRooms: number;
  occupiedRooms: number;
  dirtyRooms: number;
  cleaningRooms: number;
  inspectionRooms?: number;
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
  INSPECTION: 'Contrôle qualité',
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
  CITY_TAX: 'Taxe de séjour',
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

export interface HotelTicketAttachment {
  name: string;
  url: string;
  mimeType?: string;
  uploadedAt?: string;
}

export interface HotelMaintenancePart {
  name: string;
  quantity: number;
  unitCostXof: number;
  inventoryItemId?: string | null;
}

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
  assignedEmployeeId?: string | null;
  photoUrl: string;
  attachments?: HotelTicketAttachment[];
  blockRoom: boolean;
  slaDueAt?: string | null;
  startedAt?: string | null;
  laborCostXof?: number;
  partsCostXof?: number;
  totalCostXof?: number;
  partsUsed?: HotelMaintenancePart[];
  resolutionNotes?: string;
  validatedByUserId?: string | null;
  validatedByName?: string;
  validatedAt?: string | null;
  returnToServiceStatus?: string | null;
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

export interface HotelAppliedPriceRule {
  id?: string;
  name: string;
  ruleType?: 'SEASON' | 'WEEKEND' | 'LONG_STAY' | 'PROMO' | 'COMPANY';
  modifierType?: HotelRateModifierType;
  modifierValue?: number;
  amountXof: number;
  impactXof?: number;
  promoCode?: string;
}

export interface HotelPriceQuote {
  currency?: 'XOF';
  roundingPolicy?: 'HALF_UP_INT_XOF';
  roomTypeId: string;
  roomTypeName?: string;
  checkInDate: string;
  checkOutDate: string;
  nightsCount: number;
  nights?: number;
  baseNightlyRateXof: number;
  subtotalXof: number;
  baseSubtotalXof?: number;
  surchargeXof?: number;
  rulesDiscountXof?: number;
  companyDiscountXof?: number;
  manualDiscountXof?: number;
  manualDiscountReason?: string;
  overrideNightlyRateXof?: number | null;
  appliedRules: HotelAppliedPriceRule[];
  discountXof: number;
  roomTotalXof?: number;
  totalXof: number;
  avgNightlyRateXof: number;
  effectiveNightlyRateXof?: number;
  vatRatePercent?: number;
  htAmountXof?: number;
  vatAmountXof?: number;
  cityTaxPerNightXof?: number;
  cityTaxTotalXof: number;
  grandTotalXof?: number;
  promoCode?: string;
  companyId?: string | null;
  companyName?: string | null;
  nightlyBreakdown?: {
    date: string;
    baseRateXof: number;
    finalRateXof: number;
    appliedRuleNames: string[];
  }[];
  computedAt?: string;
  snapshotJson?: string;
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
  employeeId?: string | null;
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

export type HotelStaffDepartment =
  | 'DIRECTION'
  | 'RECEPTION'
  | 'NIGHT_AUDIT'
  | 'HOUSEKEEPING'
  | 'CONCIERGE'
  | 'MAINTENANCE'
  | 'SECURITY'
  | 'COMMERCIAL'
  | 'SPA_LEISURE';

export const HOTEL_STAFF_DEPARTMENTS: HotelStaffDepartment[] = [
  'DIRECTION',
  'RECEPTION',
  'NIGHT_AUDIT',
  'HOUSEKEEPING',
  'CONCIERGE',
  'MAINTENANCE',
  'SECURITY',
  'COMMERCIAL',
  'SPA_LEISURE',
];

export const HOTEL_STAFF_DEPARTMENT_LABELS: Record<HotelStaffDepartment, string> = {
  DIRECTION: 'Direction Hôtel',
  RECEPTION: 'Réception & Accueil',
  NIGHT_AUDIT: 'Veille de nuit',
  HOUSEKEEPING: 'Étages & Ménage',
  CONCIERGE: 'Conciergerie & Bagagerie',
  MAINTENANCE: 'Maintenance technique',
  SECURITY: 'Sécurité',
  COMMERCIAL: 'Commercial & Séminaires',
  SPA_LEISURE: 'Spa & Loisirs',
};

export const HOTEL_POSITIONS_BY_DEPARTMENT: Record<HotelStaffDepartment, string[]> = {
  DIRECTION: [
    'Directeur d’hôtel',
    'Directeur adjoint hébergement',
    'Responsable qualité & opérations',
    'Contrôleur de gestion hôtel',
  ],
  RECEPTION: [
    'Chef de réception',
    'Réceptionniste',
    'Réceptionniste senior',
    'Caissier Hôtel',
    'Chargé de réservations',
    'Agent d’accueil',
  ],
  NIGHT_AUDIT: [
    'Veilleur de nuit (Night Auditor)',
    'Réceptionniste de nuit',
    'Superviseur de nuit',
  ],
  HOUSEKEEPING: [
    'Gouvernante générale',
    'Gouvernante d’étage',
    'Femme / Valet de chambre',
    'Équipier d’étage',
    'Lingère / Buanderie',
  ],
  CONCIERGE: [
    'Chef concierge',
    'Concierge',
    'Concierge / Bagagiste',
    'Bagagiste / Chasseur',
    'Chauffeur navette aéroport',
  ],
  MAINTENANCE: [
    'Chef maintenance',
    'Technicien de maintenance',
    'Électricien / Climatisation',
    'Plombier / Entretien général',
    'Jardinier / Pisciniste',
  ],
  SECURITY: [
    'Chef de sécurité',
    'Agent de sécurité',
    'Agent contrôle d’accès & parking',
    'Opérateur vidéosurveillance',
  ],
  COMMERCIAL: [
    'Responsable commercial & séminaires',
    'Chargé comptes entreprises (B2B)',
    'Revenue manager',
    'Coordinateur événements & banquets',
  ],
  SPA_LEISURE: [
    'Responsable Spa & bien-être',
    'Esthéticien(ne) / Masseur(se)',
    'Maître-nageur / Piscine',
    'Animateur loisirs',
  ],
};

export type HotelContractType = 'CDI' | 'CDD' | 'STAGE' | 'EXTRA' | 'INTERIM';

export const HOTEL_CONTRACT_TYPE_LABELS: Record<HotelContractType, string> = {
  CDI: 'CDI',
  CDD: 'CDD',
  STAGE: 'Stage',
  EXTRA: 'Extra / Vacataire',
  INTERIM: 'Intérim',
};

export type HotelEmploymentStatus = 'ACTIVE' | 'ON_LEAVE' | 'INACTIVE';

export const HOTEL_EMPLOYMENT_STATUS_LABELS: Record<HotelEmploymentStatus, string> = {
  ACTIVE: 'Actif',
  ON_LEAVE: 'En congé',
  INACTIVE: 'Inactif',
};

export const HOTEL_SHIFT_PRESETS: string[] = [
  'Matin (06h-14h)',
  'Soir (14h-22h)',
  'Nuit (22h-06h)',
  'Journée (08h-17h)',
  'Coupure',
  'Rotation',
];

export interface HotelEmployeeAccess {
  userId: string;
  memberId: string;
  role: string;
  username: string | null;
  email: string | null;
  status: string;
  hasPin: boolean;
  customPermissions: string[];
  entityScope: string;
}

export interface HotelEmployee {
  id: string;
  restaurantId: string;
  matricule: string;
  fullName: string;
  department: HotelStaffDepartment;
  jobTitle: string;
  contractType: HotelContractType;
  employmentStatus: HotelEmploymentStatus;
  baseSalaryXof: number;
  shiftLabel: string;
  phone: string;
  email: string;
  hireDate: string;
  emergencyContact: string;
  notes: string;
  linkedUserId: string | null;
  linkedMemberId: string | null;
  access: HotelEmployeeAccess | null;
  createdAt: string;
  updatedAt: string;
}

export interface HotelStaffSummary {
  totalCount: number;
  activeCount: number;
  onLeaveCount: number;
  inactiveCount: number;
  withAccessCount: number;
  monthlyPayrollXof: number;
  byDepartment: Array<{
    department: HotelStaffDepartment;
    label: string;
    count: number;
    payrollXof: number;
  }>;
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

// =========================================================================
// OPÉRATIONS HÔTELIÈRES PRO (HOUSEKEEPING, QUALITÉ, OBJETS OUBLIÉS, COMPLEXE)
// =========================================================================

export type HotelHousekeepingTaskType =
  | 'CHECKOUT'
  | 'STAYOVER'
  | 'DEEP_CLEAN'
  | 'TURNDOWN'
  | 'INSPECTION';

export type HotelHousekeepingPriority =
  | 'LOW'
  | 'NORMAL'
  | 'HIGH'
  | 'VIP'
  | 'ARRIVAL_URGENT';

export type HotelHousekeepingTaskStatus =
  | 'DIRTY'
  | 'CLEANING'
  | 'INSPECTION'
  | 'AVAILABLE'
  | 'CANCELLED';

export interface HotelHousekeepingChecklistItem {
  label: string;
  checked: boolean;
}

export interface HotelHousekeepingTask {
  id: string;
  restaurantId: string;
  roomId: string;
  roomNumber?: string;
  roomFloor?: string;
  roomStatus?: HotelRoomStatus;
  roomTypeName?: string;
  scheduledDate: string;
  taskType: HotelHousekeepingTaskType;
  priority: HotelHousekeepingPriority;
  status: HotelHousekeepingTaskStatus;
  assignedEmployeeId: string | null;
  assignedUserId: string | null;
  assignedName: string;
  startedAt: string | null;
  completedAt: string | null;
  durationMinutes: number | null;
  checklist: HotelHousekeepingChecklistItem[];
  qualityScore: number | null;
  qualityPassed: boolean | null;
  inspectedByUserId: string | null;
  inspectedByName: string;
  inspectedAt: string | null;
  inspectionNotes: string;
  anomalyReported: boolean;
  anomalyNotes: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export const HOTEL_HK_TASK_TYPE_LABELS: Record<HotelHousekeepingTaskType, string> = {
  CHECKOUT: 'Départ (blanc)',
  STAYOVER: 'Recouche',
  DEEP_CLEAN: 'Grand ménage',
  TURNDOWN: 'Couverture soir',
  INSPECTION: 'Contrôle seul',
};

export const HOTEL_HK_PRIORITY_LABELS: Record<HotelHousekeepingPriority, string> = {
  LOW: 'Basse',
  NORMAL: 'Normale',
  HIGH: 'Haute',
  VIP: 'VIP',
  ARRIVAL_URGENT: 'Arrivée urgente',
};

export const HOTEL_HK_TASK_STATUS_LABELS: Record<HotelHousekeepingTaskStatus, string> = {
  DIRTY: 'À nettoyer',
  CLEANING: 'En cours',
  INSPECTION: 'À contrôler',
  AVAILABLE: 'Validée / Prête',
  CANCELLED: 'Annulée',
};

export const DEFAULT_HOUSEKEEPING_CHECKLIST: HotelHousekeepingChecklistItem[] = [
  { label: 'Literie & draps changés', checked: false },
  { label: 'Salle de bain désinfectée', checked: false },
  { label: 'Serviettes & produits d’accueil', checked: false },
  { label: 'Sols aspirés & lavés', checked: false },
  { label: 'Minibar & télécommandes vérifiés', checked: false },
  { label: 'Odeur fraîche & éclairage OK', checked: false },
];

export interface HotelHousekeepingLog {
  id: string;
  restaurantId: string;
  roomId: string;
  roomNumber?: string;
  taskId: string | null;
  action: string;
  fromStatus: string | null;
  toStatus: string | null;
  durationMinutes: number | null;
  qualityPassed: boolean | null;
  notes: string;
  actorUserId: string | null;
  actorName: string;
  actorRole: string;
  createdAt: string;
}

export type HotelLostItemCategory =
  | 'ELECTRONICS'
  | 'CLOTHING'
  | 'DOCUMENTS'
  | 'JEWELRY'
  | 'LUGGAGE'
  | 'OTHER';

export type HotelLostItemStatus = 'FOUND' | 'CLAIMED' | 'DISPOSED';

export interface HotelLostAndFoundItem {
  id: string;
  restaurantId: string;
  roomId: string | null;
  roomNumber?: string;
  category: HotelLostItemCategory;
  itemName: string;
  description: string;
  storageLocation: string;
  status: HotelLostItemStatus;
  foundByName: string;
  foundAt: string;
  guestName: string;
  claimedAt: string | null;
  claimedNotes: string;
  photoUrl: string;
  createdAt: string;
  updatedAt: string;
}

export const HOTEL_LOST_CATEGORY_LABELS: Record<HotelLostItemCategory, string> = {
  ELECTRONICS: 'Électronique',
  CLOTHING: 'Vêtements',
  DOCUMENTS: 'Documents / Papiers',
  JEWELRY: 'Bijoux / Objets valeur',
  LUGGAGE: 'Bagages / Sacs',
  OTHER: 'Autre',
};

export const HOTEL_LOST_STATUS_LABELS: Record<HotelLostItemStatus, string> = {
  FOUND: 'Conservé',
  CLAIMED: 'Restitué',
  DISPOSED: 'Clôturé / Cédé',
};

export type HotelComplexServiceCategory =
  | 'ROOM_SERVICE'
  | 'LAUNDRY'
  | 'SPA'
  | 'POOL'
  | 'ACTIVITY'
  | 'EVENT'
  | 'OTHER';

export type HotelComplexServiceOrderStatus =
  | 'PENDING'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED';

export interface HotelComplexServiceCatalogItem {
  id: string;
  restaurantId: string;
  category: HotelComplexServiceCategory;
  name: string;
  description: string;
  unitPriceXof: number;
  unitLabel: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface HotelComplexServiceOrder {
  id: string;
  restaurantId: string;
  catalogItemId: string | null;
  category: HotelComplexServiceCategory;
  roomId: string | null;
  roomNumber?: string;
  stayId: string | null;
  stayReference?: string;
  guestName: string;
  title: string;
  notes: string;
  quantity: number;
  unitPriceXof: number;
  totalXof: number;
  scheduledAt: string | null;
  assignedTo: string;
  status: HotelComplexServiceOrderStatus;
  billedToFolio: boolean;
  folioItemId: string | null;
  createdAt: string;
  updatedAt: string;
}

export const HOTEL_COMPLEX_SERVICE_CATEGORY_LABELS: Record<HotelComplexServiceCategory, string> = {
  ROOM_SERVICE: 'Room service',
  LAUNDRY: 'Blanchisserie',
  SPA: 'Spa & bien-être',
  POOL: 'Piscine',
  ACTIVITY: 'Activités & excursions',
  EVENT: 'Événementiel',
  OTHER: 'Prestation annexe',
};

export const HOTEL_COMPLEX_SERVICE_STATUS_LABELS: Record<HotelComplexServiceOrderStatus, string> = {
  PENDING: 'À traiter',
  IN_PROGRESS: 'En cours',
  COMPLETED: 'Terminée',
  CANCELLED: 'Annulée',
};

export type HotelOpsNotificationSeverity = 'INFO' | 'WARNING' | 'URGENT' | 'SUCCESS';
export type HotelOpsNotificationTargetDept =
  | 'ALL'
  | 'RECEPTION'
  | 'HOUSEKEEPING'
  | 'MAINTENANCE'
  | 'DIRECTION';

export interface HotelOpsNotification {
  id: string;
  restaurantId: string;
  eventType: string;
  severity: HotelOpsNotificationSeverity;
  title: string;
  message: string;
  targetDepartment: HotelOpsNotificationTargetDept;
  targetEmployeeId: string | null;
  targetUserId: string | null;
  entityType: string;
  entityId: string;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface HotelAssignableStaffMember {
  id: string;
  fullName: string;
  department: HotelStaffDepartment;
  jobTitle: string;
  linkedUserId: string | null;
  employmentStatus: HotelEmploymentStatus;
}

export interface HotelOperationsSummary {
  date: string;
  roomsByStatus: Record<HotelRoomStatus, number>;
  tasksTodayTotal: number;
  tasksTodayCompleted: number;
  tasksPendingInspection: number;
  tasksWithAnomalies: number;
  avgCleaningMinutes: number;
  openMaintenanceTickets: number;
  overdueMaintenanceTickets: number;
  maintenanceTotalCostXof: number;
  lostItemsOpenCount: number;
  complexServicesPendingCount: number;
  complexServicesRevenueXof: number;
  unreadNotificationsCount: number;
}

export type HotelOpsRoleView =
  | 'RECEPTION'
  | 'GOUVERNANTE'
  | 'AGENT'
  | 'TECHNICIEN'
  | 'DIRECTION';

export const HOTEL_OPS_ROLE_VIEW_LABELS: Record<HotelOpsRoleView, string> = {
  RECEPTION: 'Réception',
  GOUVERNANTE: 'Gouvernante',
  AGENT: 'Agent de nettoyage',
  TECHNICIEN: 'Technicien',
  DIRECTION: 'Direction',
};

