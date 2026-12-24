import { z } from 'zod';

const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Format de date invalide (attendu YYYY-MM-DD).');

export const hotelRoomStatusSchema = z.enum([
  'AVAILABLE',
  'OCCUPIED',
  'DIRTY',
  'CLEANING',
  'MAINTENANCE',
]);

export const hotelStayStatusSchema = z.enum([
  'RESERVED',
  'CHECKED_IN',
  'CHECKED_OUT',
  'CANCELLED',
  'NO_SHOW',
]);

export const hotelFolioCategorySchema = z.enum([
  'ROOM_NIGHT',
  'MINIBAR',
  'BREAKFAST',
  'ROOM_SERVICE',
  'LAUNDRY',
  'PARKING',
  'OTHER',
]);

export const hotelPaymentMethodSchema = z.enum([
  'CASH',
  'WAVE',
  'ORANGE_MONEY',
  'MTN_MOMO',
  'CARD',
]);

export const createHotelRoomTypeSchema = z.object({
  name: z.string().trim().min(2, 'Le nom du type de chambre est requis.').max(120),
  code: z.string().trim().max(40).optional().default(''),
  description: z.string().trim().max(1000).optional().default(''),
  baseRateXof: z.coerce.number().int().min(0).max(50_000_000),
  capacityAdults: z.coerce.number().int().min(1).max(20).optional().default(2),
  capacityChildren: z.coerce.number().int().min(0).max(20).optional().default(0),
  amenities: z.array(z.string().trim().min(1).max(60)).max(30).optional().default([]),
  active: z.boolean().optional().default(true),
});

export const updateHotelRoomTypeSchema = createHotelRoomTypeSchema.partial();

export const createHotelRoomSchema = z.object({
  roomTypeId: z.string().trim().min(1, 'Type de chambre requis.').max(120),
  number: z.string().trim().min(1, 'Numéro de chambre requis.').max(40),
  floor: z.string().trim().max(40).optional().default('RDC'),
  status: hotelRoomStatusSchema.optional().default('AVAILABLE'),
  housekeepingNote: z.string().trim().max(500).optional().default(''),
  active: z.boolean().optional().default(true),
});

export const updateHotelRoomSchema = createHotelRoomSchema.partial();

export const updateHotelHousekeepingSchema = z.object({
  status: z.enum(['AVAILABLE', 'DIRTY', 'CLEANING', 'MAINTENANCE']),
  housekeepingNote: z.string().trim().max(500).optional(),
});

export const hotelAvailabilityQuerySchema = z
  .object({
    checkIn: isoDateSchema,
    checkOut: isoDateSchema,
    roomTypeId: z.string().trim().max(120).optional(),
  })
  .refine((data) => data.checkOut > data.checkIn, {
    message: 'La date de départ doit être postérieure à la date d’arrivée.',
  });

export const listHotelStaysQuerySchema = z.object({
  status: hotelStayStatusSchema.optional(),
  search: z.string().trim().max(120).optional(),
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
});

export const createHotelStaySchema = z
  .object({
    roomId: z.string().trim().min(1, 'Chambre requise.').max(120),
    guestName: z.string().trim().min(2, 'Nom du client requis.').max(160),
    guestPhone: z.string().trim().max(60).optional().default(''),
    guestEmail: z
      .union([z.string().trim().email('Email client invalide.'), z.literal('')])
      .optional()
      .default(''),
    guestIdType: z.string().trim().max(40).optional().default(''),
    guestIdNumber: z.string().trim().max(80).optional().default(''),
    adults: z.coerce.number().int().min(1).max(20).optional().default(1),
    children: z.coerce.number().int().min(0).max(20).optional().default(0),
    checkInDate: isoDateSchema,
    checkOutDate: isoDateSchema,
    nightlyRateXof: z.coerce.number().int().min(0).max(50_000_000).optional(),
    source: z.string().trim().max(40).optional().default('DIRECT'),
    boardPlan: z.enum(['RO', 'BB', 'HB', 'FB']).optional().default('RO'),
    guestId: z.string().trim().max(120).optional().nullable(),
    companyId: z.string().trim().max(120).optional().nullable(),
    promoCode: z.string().trim().max(60).optional().default(''),
    discountXof: z.coerce.number().int().min(0).max(50_000_000).optional().default(0),
    notes: z.string().trim().max(1000).optional().default(''),
    checkInNow: z.boolean().optional().default(false),
    depositAmountXof: z.coerce.number().int().min(0).max(50_000_000).optional().default(0),
    depositMethod: hotelPaymentMethodSchema.optional().default('CASH'),
  })
  .refine((data) => data.checkOutDate > data.checkInDate, {
    message: 'La date de départ doit être postérieure à la date d’arrivée.',
  });

export const updateHotelStaySchema = z.object({
  roomId: z.string().trim().min(1).max(120).optional(),
  guestName: z.string().trim().min(2).max(160).optional(),
  guestPhone: z.string().trim().max(60).optional(),
  guestEmail: z
    .union([z.string().trim().email('Email client invalide.'), z.literal('')])
    .optional(),
  guestIdType: z.string().trim().max(40).optional(),
  guestIdNumber: z.string().trim().max(80).optional(),
  adults: z.coerce.number().int().min(1).max(20).optional(),
  children: z.coerce.number().int().min(0).max(20).optional(),
  checkInDate: isoDateSchema.optional(),
  checkOutDate: isoDateSchema.optional(),
  nightlyRateXof: z.coerce.number().int().min(0).max(50_000_000).optional(),
  boardPlan: z.enum(['RO', 'BB', 'HB', 'FB']).optional(),
  guestId: z.string().trim().max(120).optional().nullable(),
  companyId: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(1000).optional(),
});

export const checkOutHotelStaySchema = z.object({
  paymentAmountXof: z.coerce.number().int().min(0).max(50_000_000).optional().default(0),
  paymentMethod: hotelPaymentMethodSchema.optional().default('CASH'),
  paymentReference: z.string().trim().max(120).optional().default(''),
  allowPendingBalance: z.boolean().optional().default(false),
  notes: z.string().trim().max(500).optional().default(''),
});

export const signatureDataUrlSchema = z
  .string()
  .trim()
  .max(350_000, 'La signature est trop volumineuse (max 250 Ko).')
  .regex(
    /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/,
    'Format de signature numérique invalide.',
  );

export const createHotelFolioItemSchema = z.object({
  category: hotelFolioCategorySchema,
  description: z.string().trim().min(2, 'Libellé de prestation requis.').max(200),
  quantity: z.coerce.number().int().min(1).max(500).optional().default(1),
  unitPriceXof: z.coerce.number().int().min(0).max(50_000_000),
  linkedOrderId: z.string().trim().max(120).optional().nullable(),
  signatureDataUrl: signatureDataUrlSchema.optional().nullable(),
  signedByName: z.string().trim().max(160).optional().nullable(),
});

export const createHotelPaymentSchema = z.object({
  amountXof: z.coerce.number().int().min(1, 'Montant strictement positif requis.').max(50_000_000),
  method: hotelPaymentMethodSchema,
  reference: z.string().trim().max(120).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
});

export const hotelDashboardQuerySchema = z.object({
  date: isoDateSchema.optional(),
});

export const hotelExpenseCategorySchema = z.enum([
  'HOUSEKEEPING',
  'MAINTENANCE',
  'UTILITIES',
  'AMENITIES',
  'STAFF',
  'TAXES',
  'MARKETING',
  'OTHER',
]);

export const hotelFinanceQuerySchema = z
  .object({
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
    category: hotelExpenseCategorySchema.optional(),
  })
  .refine((data) => !data.from || !data.to || data.to >= data.from, {
    message: 'La date de fin doit être postérieure ou égale à la date de début.',
  });

export const createHotelExpenseSchema = z.object({
  category: hotelExpenseCategorySchema,
  description: z.string().trim().min(2, 'Libellé de dépense requis.').max(240),
  supplier: z.string().trim().max(160).optional().default(''),
  amountXof: z.coerce.number().int().min(1, 'Montant strictement positif requis.').max(100_000_000),
  paymentMethod: hotelPaymentMethodSchema.optional().default('CASH'),
  reference: z.string().trim().max(120).optional().default(''),
  expenseDate: isoDateSchema,
  notes: z.string().trim().max(1000).optional().default(''),
});

export const updateHotelExpenseSchema = createHotelExpenseSchema.partial();

const hhmmSchema = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Format horaire invalide (HH:MM attendu).');

export const updateHotelSettingsSchema = z
  .object({
    hotelName: z.string().trim().max(160),
    hotelPhone: z.string().trim().max(60),
    hotelEmail: z
      .string()
      .trim()
      .max(160)
      .refine((v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), {
        message: 'Adresse e-mail hôtel invalide.',
      }),
    hotelAddress: z.string().trim().max(240),
    starRating: z.coerce.number().int().min(1).max(5),
    defaultCheckInTime: hhmmSchema,
    defaultCheckOutTime: hhmmSchema,
    lateCheckOutFeePercent: z.coerce.number().int().min(0).max(200),
    requireGuestIdOnCheckIn: z.boolean(),
    allowPendingBalanceCheckOut: z.boolean(),
    autoDirtyOnCheckOut: z.boolean(),
    cityTaxPerNightXof: z.coerce.number().int().min(0).max(500_000),
    vatRatePercent: z.coerce.number().min(0).max(50),
    invoicePrefix: z
      .string()
      .trim()
      .min(1, 'Préfixe de facture requis.')
      .max(16)
      .regex(/^[A-Za-z0-9_-]+$/, 'Lettres, chiffres, tiret ou underscore uniquement.'),
    receiptFooter: z.string().trim().max(1000),
    cancellationPolicy: z.string().trim().max(1000),
    acceptedPaymentMethods: z
      .array(hotelPaymentMethodSchema)
      .min(1, 'Sélectionnez au moins un moyen de paiement.'),
  })
  .partial();

// CRM Clients
export const createHotelGuestSchema = z.object({
  fullName: z.string().trim().min(2, 'Nom client requis.').max(160),
  phone: z.string().trim().max(60).optional().default(''),
  email: z.string().trim().max(160).optional().default(''),
  idType: z.enum(['CNI', 'PASSPORT', 'RESIDENCE', 'DRIVER_LICENSE', 'OTHER']).optional().default('CNI'),
  idNumber: z.string().trim().max(100).optional().default(''),
  nationality: z.string().trim().max(80).optional().default(''),
  vipStatus: z.boolean().optional().default(false),
  blacklisted: z.boolean().optional().default(false),
  preferences: z.string().trim().max(1000).optional().default(''),
  notes: z.string().trim().max(1000).optional().default(''),
});
export const updateHotelGuestSchema = createHotelGuestSchema.partial();

// Entreprises & agences
export const createHotelCompanySchema = z.object({
  name: z.string().trim().min(2, 'Nom entreprise requis.').max(160),
  contactName: z.string().trim().max(160).optional().default(''),
  email: z.string().trim().max(160).optional().default(''),
  phone: z.string().trim().max(60).optional().default(''),
  taxId: z.string().trim().max(80).optional().default(''),
  discountPercent: z.coerce.number().min(0).max(100).optional().default(0),
  creditLimitXof: z.coerce.number().int().min(0).max(500_000_000).optional().default(0),
  billingAddress: z.string().trim().max(240).optional().default(''),
  notes: z.string().trim().max(1000).optional().default(''),
  active: z.boolean().optional().default(true),
});
export const updateHotelCompanySchema = createHotelCompanySchema.partial();

// Tarification dynamique & codes promo
export const createHotelRateRuleSchema = z.object({
  name: z.string().trim().min(2, 'Libellé requis.').max(160),
  ruleType: z.enum(['SEASON', 'WEEKEND', 'LONG_STAY', 'PROMO']),
  roomTypeId: z.string().trim().max(120).optional().nullable(),
  startDate: isoDateSchema.optional().nullable(),
  endDate: isoDateSchema.optional().nullable(),
  daysOfWeek: z.array(z.coerce.number().int().min(0).max(6)).optional().default([]),
  minNights: z.coerce.number().int().min(1).max(365).optional().default(1),
  promoCode: z.string().trim().max(60).optional().default(''),
  modifierType: z.enum(['PERCENT', 'FIXED_DELTA']).optional().default('PERCENT'),
  modifierValue: z.coerce.number().min(-50_000_000).max(50_000_000),
  active: z.boolean().optional().default(true),
});
export const updateHotelRateRuleSchema = createHotelRateRuleSchema.partial();

export const hotelPriceQuoteQuerySchema = z.object({
  roomTypeId: z.string().trim().min(1).max(120),
  checkInDate: isoDateSchema,
  checkOutDate: isoDateSchema,
  promoCode: z.string().trim().max(60).optional(),
  companyId: z.string().trim().max(120).optional(),
});

// Maintenance tickets
export const createHotelMaintenanceTicketSchema = z.object({
  roomId: z.string().trim().min(1, 'Chambre requise.').max(120),
  title: z.string().trim().min(2, 'Titre requis.').max(200),
  description: z.string().trim().max(1000).optional().default(''),
  category: z
    .enum(['PLUMBING', 'ELECTRICAL', 'AC', 'LOCK', 'FURNITURE', 'OTHER'])
    .optional()
    .default('OTHER'),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional().default('MEDIUM'),
  assignedTo: z.string().trim().max(120).optional().default(''),
  photoUrl: z.string().trim().max(500).optional().default(''),
  blockRoom: z.boolean().optional().default(false),
});

export const updateHotelMaintenanceTicketSchema = z.object({
  title: z.string().trim().min(2).max(200).optional(),
  description: z.string().trim().max(1000).optional(),
  category: z.enum(['PLUMBING', 'ELECTRICAL', 'AC', 'LOCK', 'FURNITURE', 'OTHER']).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
  status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED']).optional(),
  assignedTo: z.string().trim().max(120).optional(),
  blockRoom: z.boolean().optional(),
  releaseRoomStatus: z.enum(['AVAILABLE', 'DIRTY']).optional(),
});

// Stocks hôtel, linge & minibar
export const createHotelInventoryItemSchema = z.object({
  name: z.string().trim().min(2, 'Nom d’article requis.').max(160),
  category: z.enum(['LINEN', 'AMENITIES', 'MINIBAR', 'CLEANING', 'OTHER']).optional().default('AMENITIES'),
  unit: z.string().trim().min(1).max(40).optional().default('unité'),
  quantity: z.coerce.number().int().min(0).max(1_000_000).optional().default(0),
  minThreshold: z.coerce.number().int().min(0).max(100_000).optional().default(5),
  unitCostXof: z.coerce.number().int().min(0).max(10_000_000).optional().default(0),
  notes: z.string().trim().max(500).optional().default(''),
});
export const updateHotelInventoryItemSchema = createHotelInventoryItemSchema.partial();

export const createHotelInventoryMovementSchema = z.object({
  movementType: z.enum(['IN', 'OUT', 'ADJUST', 'LAUNDRY_OUT', 'LAUNDRY_IN']),
  quantityDelta: z.coerce.number().int().min(-100_000).max(100_000),
  reason: z.string().trim().max(240).optional().default(''),
  roomId: z.string().trim().max(120).optional().nullable(),
});

// Demandes QR chambre
export const createHotelServiceRequestSchema = z.object({
  roomNumber: z.string().trim().min(1).max(40).optional(),
  roomId: z.string().trim().max(120).optional(),
  requestType: z
    .enum(['HOUSEKEEPING', 'WAKE_UP', 'ROOM_SERVICE', 'MAINTENANCE', 'OTHER'])
    .optional()
    .default('HOUSEKEEPING'),
  message: z.string().trim().max(1000).optional().default(''),
  wakeUpTime: z.string().trim().max(20).optional().nullable(),
});

export const updateHotelServiceRequestSchema = z.object({
  status: z.enum(['PENDING', 'IN_PROGRESS', 'DONE', 'CANCELLED']),
});

// Flux iCal
export const createHotelIcalFeedSchema = z.object({
  roomId: z.string().trim().min(1, 'Chambre requise.').max(120),
  provider: z.enum(['BOOKING', 'AIRBNB', 'EXPEDIA', 'OTHER']).optional().default('BOOKING'),
  feedUrl: z.string().trim().max(1000).optional().default(''),
});

// Clôture de nuit (Night Audit)
export const runHotelNightAuditSchema = z.object({
  auditDate: isoDateSchema.optional(),
  markNoShows: z.boolean().optional().default(true),
  notes: z.string().trim().max(1000).optional().default(''),
});

// Messages automatisés
export const sendHotelMessageSchema = z.object({
  stayId: z.string().trim().max(120).optional().nullable(),
  channel: z.enum(['EMAIL', 'SMS', 'WHATSAPP']).optional().default('WHATSAPP'),
  eventType: z
    .enum(['BOOKING_CONFIRM', 'PRE_ARRIVAL', 'CHECK_OUT_RECEIPT', 'CUSTOM'])
    .optional()
    .default('CUSTOM'),
  recipient: z.string().trim().min(2, 'Destinataire requis.').max(160),
  subject: z.string().trim().max(200).optional().default(''),
  body: z.string().trim().min(2, 'Message requis.').max(2000),
});

// Imputation restaurant -> chambre (Room Charge)
export const chargeOrderToRoomSchema = z.object({
  stayId: z.string().trim().min(1, 'Séjour requis.').max(120),
  orderId: z.string().trim().max(120).optional().nullable(),
  description: z.string().trim().min(2, 'Libellé requis.').max(200),
  amountXof: z.coerce.number().int().min(1, 'Montant strictement positif requis.').max(50_000_000),
  category: z.enum(['ROOM_SERVICE', 'BREAKFAST', 'MINIBAR', 'OTHER']).optional().default('ROOM_SERVICE'),
  signatureDataUrl: signatureDataUrlSchema.optional().nullable(),
  signedByName: z.string().trim().max(160).optional().nullable(),
});

// Réservation publique en ligne
export const publicHotelBookingSchema = z
  .object({
    roomTypeId: z.string().trim().min(1, 'Type de chambre requis.').max(120),
    guestName: z.string().trim().min(2, 'Nom complet requis.').max(160),
    guestPhone: z.string().trim().min(6, 'Téléphone requis.').max(60),
    guestEmail: z.string().trim().max(160).optional().default(''),
    adults: z.coerce.number().int().min(1).max(20).optional().default(2),
    children: z.coerce.number().int().min(0).max(20).optional().default(0),
    checkInDate: isoDateSchema,
    checkOutDate: isoDateSchema,
    boardPlan: z.enum(['RO', 'BB', 'HB', 'FB']).optional().default('RO'),
    promoCode: z.string().trim().max(60).optional().default(''),
    notes: z.string().trim().max(1000).optional().default(''),
  })
  .refine((data) => data.checkOutDate > data.checkInDate, {
    message: 'La date de départ doit être postérieure à la date d’arrivée.',
  });

// Commande restaurant passée depuis l'hôtel (imputation chambre automatique)
export const createHotelRestaurantOrderSchema = z.object({
  category: z.enum(['ROOM_SERVICE', 'BREAKFAST', 'MINIBAR', 'OTHER']).optional().default('ROOM_SERVICE'),
  description: z.string().trim().min(2, 'Libellé de commande requis.').max(200),
  quantity: z.coerce.number().int().min(1).max(200).optional().default(1),
  unitPriceXof: z.coerce.number().int().min(1, 'Prix unitaire strictement positif requis.').max(50_000_000),
  notes: z.string().trim().max(500).optional().default(''),
});

// Fournisseurs hôtel (isolés)
export const createHotelSupplierSchema = z.object({
  name: z.string().trim().min(2, 'Nom du fournisseur requis.').max(160),
  category: hotelExpenseCategorySchema.optional().default('OTHER'),
  contactName: z.string().trim().max(160).optional().default(''),
  phone: z.string().trim().max(60).optional().default(''),
  email: z.string().trim().max(160).optional().default(''),
  taxId: z.string().trim().max(80).optional().default(''),
  notes: z.string().trim().max(1000).optional().default(''),
  active: z.boolean().optional().default(true),
});
export const updateHotelSupplierSchema = createHotelSupplierSchema.partial();

// Bons de commande hôtel (isolés)
export const hotelPoStatusSchema = z.enum(['ORDERED', 'RECEIVED', 'PARTIAL', 'PAID', 'CANCELLED']);
export const createHotelPurchaseOrderSchema = z.object({
  supplierId: z.string().trim().max(120).optional().nullable(),
  reference: z.string().trim().max(80).optional().default(''),
  description: z.string().trim().min(2, 'Libellé d’achat requis.').max(240),
  amountXof: z.coerce.number().int().min(1, 'Montant strictement positif requis.').max(500_000_000),
  paidXof: z.coerce.number().int().min(0).max(500_000_000).optional().default(0),
  status: hotelPoStatusSchema.optional(),
  orderDate: isoDateSchema,
  notes: z.string().trim().max(1000).optional().default(''),
});
export const updateHotelPurchaseOrderSchema = createHotelPurchaseOrderSchema.partial();

// Caisses réception hôtel (isolées)
export const openHotelCashSessionSchema = z.object({
  openingFloatXof: z.coerce.number().int().min(0).max(500_000_000).default(0),
  notes: z.string().trim().max(500).optional().default(''),
});
export const closeHotelCashSessionSchema = z.object({
  countedCashXof: z.coerce.number().int().min(0).max(500_000_000),
  notes: z.string().trim().max(500).optional().default(''),
});

// Personnel & paie hôtel (isolés)
export const createHotelPayrollSchema = z.object({
  staffName: z.string().trim().min(2, 'Nom du collaborateur requis.').max(160),
  roleLabel: z.string().trim().max(100).optional().default('Réception'),
  periodMonth: z.string().regex(/^\d{4}-\d{2}$/, 'Format mois attendu YYYY-MM.'),
  baseSalaryXof: z.coerce.number().int().min(0).max(500_000_000),
  bonusXof: z.coerce.number().int().min(0).max(500_000_000).optional().default(0),
  deductionXof: z.coerce.number().int().min(0).max(500_000_000).optional().default(0),
  status: z.enum(['DRAFT', 'PAID']).optional().default('DRAFT'),
  paymentMethod: z.string().trim().max(40).optional().default('TRANSFER'),
  notes: z.string().trim().max(500).optional().default(''),
});
export const updateHotelPayrollSchema = createHotelPayrollSchema.partial();

// Factures B2B & FNE hôtel (isolées)
export const hotelB2bLineSchema = z.object({
  description: z.string().trim().min(1).max(200),
  quantity: z.coerce.number().int().min(1).max(1000).default(1),
  unitPriceXof: z.coerce.number().int().min(0).max(500_000_000),
});
export const createHotelB2bInvoiceSchema = z.object({
  companyId: z.string().trim().max(120).optional().nullable(),
  stayId: z.string().trim().max(120).optional().nullable(),
  docType: z.enum(['PROFORMA', 'INVOICE', 'CREDIT_NOTE']).optional().default('INVOICE'),
  clientName: z.string().trim().min(2, 'Nom client requis.').max(160),
  clientCompany: z.string().trim().max(160).optional().default(''),
  clientTaxId: z.string().trim().max(80).optional().default(''),
  clientEmail: z.string().trim().max(160).optional().default(''),
  clientPhone: z.string().trim().max(60).optional().default(''),
  taxRatePercent: z.coerce.number().min(0).max(50).optional().default(18),
  cityTaxXof: z.coerce.number().int().min(0).max(50_000_000).optional().default(0),
  paidXof: z.coerce.number().int().min(0).max(500_000_000).optional().default(0),
  status: z.enum(['DRAFT', 'ISSUED', 'PAID', 'CANCELLED']).optional(),
  fneReference: z.string().trim().max(120).optional().default(''),
  dueDate: z.string().trim().max(20).optional().default(''),
  lines: z.array(hotelB2bLineSchema).min(1, 'Au moins une ligne requise.').max(100),
  notes: z.string().trim().max(1000).optional().default(''),
});
export const updateHotelB2bInvoiceSchema = z.object({
  status: z.enum(['DRAFT', 'ISSUED', 'PAID', 'CANCELLED']).optional(),
  paidXof: z.coerce.number().int().min(0).max(500_000_000).optional(),
  fneReference: z.string().trim().max(120).optional(),
  dueDate: z.string().trim().max(20).optional(),
  notes: z.string().trim().max(1000).optional(),
});

export const createHotelRoomMenuOrderSchema = z.object({
  customerName: z.string().trim().max(60).optional().default(''),
  customerPhone: z.string().trim().max(30).optional().default(''),
  notes: z.string().trim().max(220).optional().default(''),
  billingPreference: z.enum(['ROOM_FOLIO', 'ON_DELIVERY']).optional().default('ROOM_FOLIO'),
  idempotencyKey: z.string().trim().max(80).optional(),
  items: z
    .array(
      z.object({
        menuItemId: z.string().trim().min(1).max(120).optional(),
        comboId: z.string().trim().min(1).max(120).optional(),
        portionId: z.string().trim().max(120).optional(),
        quantity: z.coerce.number().int().min(1).max(50).default(1),
        optionIds: z.array(z.string().trim().max(120)).max(25).optional(),
        notes: z.string().trim().max(200).optional(),
      }),
    )
    .max(50)
    .optional()
    .default([]),
  combos: z
    .array(
      z.object({
        comboId: z.string().trim().min(1).max(120),
        quantity: z.coerce.number().int().min(1).max(50).default(1),
        notes: z.string().trim().max(200).optional(),
      }),
    )
    .max(20)
    .optional()
    .default([]),
});

// Direction Complexe & flux bidirectionnels Hôtel ↔ Restaurant
export const interEntityDirectionSchema = z.enum([
  'HOTEL_TO_RESTAURANT',
  'RESTAURANT_TO_HOTEL',
]);

export const createIntercompanySettlementSchema = z.object({
  direction: interEntityDirectionSchema,
  category: z.enum([
    'ROOM_CHARGE_RETROCESSION',
    'CASH_COLLECTION_ON_BEHALF',
    'SHARED_EXPENSE_REBILL',
    'TREASURY_ADVANCE',
    'EVENT_CATERING',
  ]),
  amountXof: z.coerce
    .number()
    .int()
    .min(1, 'Le montant doit être strictement positif.')
    .max(500_000_000),
  paymentMethod: z.enum([
    'TRANSFER',
    'CASH',
    'WAVE',
    'ORANGE_MONEY',
    'MTN_MOMO',
    'CARD',
    'INTERNAL_CLEARING',
  ]),
  linkedOrderIds: z.array(z.string().trim().min(1).max(120)).max(200).optional().default([]),
  notes: z.string().trim().max(600).optional().default(''),
  settlementDate: isoDateSchema.optional(),
});

export const createInterEntityRequestSchema = z.object({
  direction: interEntityDirectionSchema,
  category: z.enum([
    'BREAKFAST_FORECAST',
    'ROOM_SERVICE_READY',
    'ROOM_CHARGE_VERIFY',
    'VIP_ARRIVAL',
    'BANQUET_CATERING',
    'HOUSEKEEPING_EVENT',
    'STOCK_TRANSFER',
    'GENERAL',
  ]),
  priority: z.enum(['NORMAL', 'HIGH', 'URGENT']).optional().default('NORMAL'),
  subject: z.string().trim().min(3, 'Objet requis (min. 3 caractères).').max(180),
  message: z.string().trim().max(1000).optional().default(''),
  referenceCode: z.string().trim().max(60).optional().default(''),
  targetDate: isoDateSchema.optional().nullable(),
  headcount: z.coerce.number().int().min(0).max(5000).optional().nullable(),
});

export const updateInterEntityRequestSchema = z.object({
  status: z.enum(['OPEN', 'ACKNOWLEDGED', 'DONE', 'CANCELLED']),
});

