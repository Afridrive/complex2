import { Router } from 'express';
import { requireAnyPermission, requirePermission } from '../auth.ts';
import { validateBody, validateQuery } from '../validation/validate.ts';
import { handleControllerError, AppError } from '../services/errors.ts';
import {
  addFolioItem,
  addHotelPayment,
  cancelStay,
  checkAvailability,
  checkAvailabilityConflict,
  checkInStay,
  checkOutStay,
  createMultiRoomStay,
  createRoom,
  createRoomBlock,
  createRoomType,
  createStay,
  deleteRoom,
  deleteRoomType,
  getHotelDashboard,
  getStayDetail,
  getStayHistory,
  listRoomBlocks,
  listRooms,
  listRoomTypes,
  listStays,
  releaseRoomBlock,
  removeFolioItem,
  updateHousekeepingStatus,
  updateRoom,
  updateRoomType,
  updateStay,
} from '../services/restaurant/hotelService.ts';
import {
  createHotelExpense,
  deleteHotelExpense,
  exportHotelFinanceCsv,
  getHotelFinanceSummary,
  listHotelExpenses,
  updateHotelExpense,
} from '../services/restaurant/hotelFinanceService.ts';
import {
  getHotelSettings,
  updateHotelSettings,
} from '../services/restaurant/hotelSettingsService.ts';
import {
  createHotelB2bInvoice,
  createHotelPayrollEntry,
  createHotelPurchaseOrder,
  createHotelSupplier,
  deleteHotelB2bInvoice,
  deleteHotelPayrollEntry,
  deleteHotelPurchaseOrder,
  deleteHotelSupplier,
  getHotelCashierWorkspace,
  getHotelFinanceWorkspace,
  openHotelCashSession,
  closeHotelCashSession,
  updateHotelB2bInvoice,
  updateHotelPayrollEntry,
  updateHotelPurchaseOrder,
  updateHotelSupplier,
} from '../services/restaurant/hotelFinanceWorkspaceService.ts';
import {
  calculatePriceQuote,
  chargeRestaurantOrderToRoom,
  createCompany,
  createGuest,
  createHotelRestaurantOrder,
  createIcalFeed,
  createInventoryItem,
  createMaintenanceTicket,
  createRateRule,
  createServiceRequest,
  deleteCompany,
  deleteGuest,
  deleteIcalFeed,
  deleteInventoryItem,
  deleteMaintenanceTicket,
  deleteRateRule,
  exportPoliceRegisterCsv,
  getStayInvoicePayload,
  listActiveOccupiedStaysForPos,
  listCompanies,
  listGuests,
  listHotelMessages,
  listIcalFeeds,
  listInventoryItems,
  listInventoryMovements,
  getRoomMaintenanceHistory,
  listMaintenanceTickets,
  validateMaintenanceReturnToService,
  listNightAudits,
  listRateRules,
  listServiceRequests,
  recordInventoryMovement,
  runNightAudit,
  sendHotelMessage,
  syncIcalFeed,
  updateCompany,
  updateGuest,
  updateInventoryItem,
  updateMaintenanceTicket,
  updateRateRule,
  updateServiceRequestStatus,
} from '../services/restaurant/hotelSuiteService.ts';
import {
  billComplexOrderToFolio,
  createComplexServiceOrder,
  createHousekeepingTask,
  createLostAndFound,
  deleteComplexCatalogItem,
  getOperationsSummary,
  inspectHousekeepingTask,
  listAssignableHotelStaff,
  listComplexCatalog,
  listComplexServiceOrders,
  listHousekeepingLogs,
  listHousekeepingTasks,
  listLostAndFound,
  listOpsNotifications,
  markAllOpsNotificationsRead,
  markOpsNotificationRead,
  reportHousekeepingAnomaly,
  updateComplexServiceOrder,
  updateHousekeepingTask,
  updateLostAndFound,
  upsertComplexCatalogItem,
} from '../services/restaurant/hotelOperationsService.ts';
import {
  createIntercompanySettlement,
  createInterEntityRequest,
  getBreakfastForecast,
  getComplexDirectionOverview,
  getComplexLivePulse,
  listInterEntityRequests,
  updateInterEntityRequestStatus,
} from '../services/restaurant/complexDirectionService.ts';
import {
  createHotelEmployee,
  deleteHotelEmployee,
  listHotelEmployees,
  updateHotelEmployee,
  upsertHotelEmployeeAccess,
} from '../services/restaurant/hotelStaffService.ts';
import {
  cancelHotelStaySchema,
  checkOutHotelStaySchema,
  createHotelExpenseSchema,
  createHotelFolioItemSchema,
  createHotelPaymentSchema,
  createHotelRoomBlockSchema,
  createHotelRoomSchema,
  createHotelRoomTypeSchema,
  createHotelStaySchema,
  createMultiRoomStaySchema,
  hotelAvailabilityConflictQuerySchema,
  hotelAvailabilityQuerySchema,
  hotelDashboardQuerySchema,
  hotelFinanceQuerySchema,
  listHotelStaysQuerySchema,
  updateHotelExpenseSchema,
  updateHotelHousekeepingSchema,
  updateHotelRoomSchema,
  updateHotelRoomTypeSchema,
  updateHotelSettingsSchema,
  updateHotelStaySchema,
  createHotelGuestSchema,
  updateHotelGuestSchema,
  createHotelCompanySchema,
  updateHotelCompanySchema,
  createHotelRateRuleSchema,
  updateHotelRateRuleSchema,
  hotelPriceQuoteQuerySchema,
  createHotelMaintenanceTicketSchema,
  updateHotelMaintenanceTicketSchema,
  createHotelInventoryItemSchema,
  updateHotelInventoryItemSchema,
  createHotelInventoryMovementSchema,
  createHotelServiceRequestSchema,
  updateHotelServiceRequestSchema,
  createHotelIcalFeedSchema,
  runHotelNightAuditSchema,
  sendHotelMessageSchema,
  chargeOrderToRoomSchema,
  createHotelRestaurantOrderSchema,
  createHotelSupplierSchema,
  updateHotelSupplierSchema,
  createHotelPurchaseOrderSchema,
  updateHotelPurchaseOrderSchema,
  openHotelCashSessionSchema,
  closeHotelCashSessionSchema,
  createHotelPayrollSchema,
  updateHotelPayrollSchema,
  createHotelB2bInvoiceSchema,
  updateHotelB2bInvoiceSchema,
  createIntercompanySettlementSchema,
  createInterEntityRequestSchema,
  updateInterEntityRequestSchema,
  createHotelEmployeeSchema,
  updateHotelEmployeeSchema,
  upsertHotelEmployeeAccessSchema,
  validateMaintenanceReturnSchema,
  createHousekeepingTaskSchema,
  updateHousekeepingTaskSchema,
  inspectHousekeepingTaskSchema,
  reportHousekeepingAnomalySchema,
  createLostAndFoundSchema,
  updateLostAndFoundSchema,
  upsertComplexCatalogItemSchema,
  createComplexServiceOrderSchema,
  updateComplexServiceOrderSchema,
  billComplexOrderToFolioSchema,
} from '../validation/hotelSchemas.ts';
import type {
  HotelComplexServiceCategory,
  HotelComplexServiceOrderStatus,
  HotelExpenseCategory,
  HotelHousekeepingTaskStatus,
  HotelLostItemStatus,
  HotelMaintenanceStatus,
  HotelOpsNotificationTargetDept,
  HotelServiceRequestStatus,
  HotelStayStatus,
} from '../../shared/hotel.ts';

function requireRid(req: import('express').Request): string {
  const rid = req.auth?.restaurantId;
  if (!rid) {
    throw new AppError(403, 'Aucun établissement actif dans la session.');
  }
  return rid;
}

export const hotelRouter = Router();

// Tableau de bord hôtel
hotelRouter.get(
  '/dashboard',
  requirePermission('hotel:read'),
  validateQuery(hotelDashboardQuerySchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const q = res.locals.validatedQuery as { date?: string };
      const summary = await getHotelDashboard(rid, q?.date);
      res.json(summary);
    } catch (err) {
      handleControllerError(res, err, 'Impossible de charger le tableau de bord hôtel.');
    }
  },
);

// Disponibilité sur une plage de dates
hotelRouter.get(
  '/availability',
  requirePermission('hotel:read'),
  validateQuery(hotelAvailabilityQuerySchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const q = res.locals.validatedQuery as {
        checkIn: string;
        checkOut: string;
        roomTypeId?: string;
      };
      const rooms = await checkAvailability(rid, q);
      res.json({ rooms });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de vérifier les disponibilités.');
    }
  },
);

// Détection de conflit temps réel sur une chambre
hotelRouter.get(
  '/availability/conflict',
  requirePermission('hotel:read'),
  validateQuery(hotelAvailabilityConflictQuerySchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const q = res.locals.validatedQuery as {
        roomId: string;
        checkIn: string;
        checkOut: string;
        excludeStayId?: string;
      };
      const result = await checkAvailabilityConflict(rid, q);
      res.json(result);
    } catch (err) {
      handleControllerError(res, err, 'Impossible de vérifier les conflits.');
    }
  },
);

// Blocages de chambres (indisponibilité planifiée)
hotelRouter.get('/room-blocks', requirePermission('hotel:read'), async (req, res) => {
  try {
    const rid = requireRid(req);
    const roomId = typeof req.query.roomId === 'string' && req.query.roomId ? req.query.roomId : undefined;
    const activeOnly = req.query.activeOnly === 'true' || req.query.activeOnly === '1';
    const blocks = await listRoomBlocks(rid, { roomId, status: activeOnly ? 'ACTIVE' : undefined });
    res.json({ blocks });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de charger les blocages de chambres.');
  }
});

hotelRouter.post(
  '/room-blocks',
  requirePermission('hotel:write'),
  validateBody(createHotelRoomBlockSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const block = await createRoomBlock(rid, req.auth!, req.body);
      res.status(201).json({ block });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de bloquer la chambre.');
    }
  },
);

hotelRouter.post(
  '/room-blocks/:id/release',
  requirePermission('hotel:write'),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const block = await releaseRoomBlock(rid, req.auth!, String(req.params.id));
      res.json({ block });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de lever le blocage.');
    }
  },
);

// Types de chambres
hotelRouter.get('/room-types', requirePermission('hotel:read'), async (req, res) => {
  try {
    const rid = requireRid(req);
    const roomTypes = await listRoomTypes(rid);
    res.json({ roomTypes });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de charger les types de chambres.');
  }
});

hotelRouter.post(
  '/room-types',
  requirePermission('hotel:manage'),
  validateBody(createHotelRoomTypeSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const roomType = await createRoomType(rid, req.auth!, req.body);
      res.status(201).json({ roomType });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de créer le type de chambre.');
    }
  },
);

hotelRouter.patch(
  '/room-types/:id',
  requirePermission('hotel:manage'),
  validateBody(updateHotelRoomTypeSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const roomType = await updateRoomType(rid, req.auth!, String(req.params.id), req.body);
      res.json({ roomType });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de modifier le type de chambre.');
    }
  },
);

hotelRouter.delete('/room-types/:id', requirePermission('hotel:manage'), async (req, res) => {
  try {
    const rid = requireRid(req);
    await deleteRoomType(rid, req.auth!, String(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de supprimer le type de chambre.');
  }
});

// Chambres & Housekeeping
hotelRouter.get('/rooms', requirePermission('hotel:read'), async (req, res) => {
  try {
    const rid = requireRid(req);
    const rooms = await listRooms(rid);
    res.json({ rooms });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de charger les chambres.');
  }
});

hotelRouter.post(
  '/rooms',
  requirePermission('hotel:manage'),
  validateBody(createHotelRoomSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const room = await createRoom(rid, req.auth!, req.body);
      res.status(201).json({ room });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de créer la chambre.');
    }
  },
);

hotelRouter.patch(
  '/rooms/:id',
  requirePermission('hotel:manage'),
  validateBody(updateHotelRoomSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const room = await updateRoom(rid, req.auth!, String(req.params.id), req.body);
      res.json({ room });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de modifier la chambre.');
    }
  },
);

hotelRouter.patch(
  '/rooms/:id/housekeeping',
  requirePermission('hotel:write'),
  validateBody(updateHotelHousekeepingSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const room = await updateHousekeepingStatus(rid, req.auth!, String(req.params.id), req.body);
      res.json({ room });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de mettre à jour le statut ménage.');
    }
  },
);

hotelRouter.delete('/rooms/:id', requirePermission('hotel:manage'), async (req, res) => {
  try {
    const rid = requireRid(req);
    await deleteRoom(rid, req.auth!, String(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de supprimer la chambre.');
  }
});

// Séjours & Réservations
hotelRouter.get(
  '/stays',
  requirePermission('hotel:read'),
  validateQuery(listHotelStaysQuerySchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const q = res.locals.validatedQuery as {
        status?: HotelStayStatus;
        search?: string;
        from?: string;
        to?: string;
      };
      const stays = await listStays(rid, q);
      res.json({ stays });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de charger les séjours.');
    }
  },
);

hotelRouter.get('/stays/:id', requirePermission('hotel:read'), async (req, res) => {
  try {
    const rid = requireRid(req);
    const stay = await getStayDetail(rid, String(req.params.id));
    res.json({ stay });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de charger le détail du séjour.');
  }
});

hotelRouter.get('/stays/:id/history', requirePermission('hotel:read'), async (req, res) => {
  try {
    const rid = requireRid(req);
    const history = await getStayHistory(rid, String(req.params.id));
    res.json({ history });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de charger l’historique du séjour.');
  }
});

hotelRouter.post(
  '/stays/multi',
  requirePermission('hotel:write'),
  validateBody(createMultiRoomStaySchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const idempotencyKey =
        req.get('Idempotency-Key') || req.body?.idempotencyKey || undefined;
      const result = await createMultiRoomStay(rid, req.auth!, {
        ...req.body,
        idempotencyKey,
      });
      res.status(201).json(result);
    } catch (err) {
      handleControllerError(res, err, 'Impossible de créer la réservation multi-chambres.');
    }
  },
);

hotelRouter.post(
  '/stays',
  requirePermission('hotel:write'),
  validateBody(createHotelStaySchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const idempotencyKey =
        req.get('Idempotency-Key') || req.body?.idempotencyKey || undefined;
      const stay = await createStay(rid, req.auth!, {
        ...req.body,
        idempotencyKey,
      });
      res.status(201).json({ stay });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de créer le séjour.');
    }
  },
);

hotelRouter.patch(
  '/stays/:id',
  requirePermission('hotel:write'),
  validateBody(updateHotelStaySchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const stay = await updateStay(rid, req.auth!, String(req.params.id), req.body);
      res.json({ stay });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de modifier le séjour.');
    }
  },
);

hotelRouter.post(
  '/stays/:id/check-in',
  requirePermission('hotel:write'),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const stay = await checkInStay(rid, req.auth!, String(req.params.id));
      res.json({ stay });
    } catch (err) {
      handleControllerError(res, err, 'Impossible d’effectuer le check-in.');
    }
  },
);

hotelRouter.post(
  '/stays/:id/check-out',
  requirePermission('hotel:write'),
  validateBody(checkOutHotelStaySchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const stay = await checkOutStay(rid, req.auth!, String(req.params.id), req.body);
      res.json({ stay });
    } catch (err) {
      handleControllerError(res, err, 'Impossible d’effectuer le check-out.');
    }
  },
);

hotelRouter.post(
  '/stays/:id/cancel',
  requirePermission('hotel:write'),
  validateBody(cancelHotelStaySchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const stay = await cancelStay(
        rid,
        req.auth!,
        String(req.params.id),
        'CANCELLED',
        req.body?.reason,
      );
      res.json({ stay });
    } catch (err) {
      handleControllerError(res, err, 'Impossible d’annuler la réservation.');
    }
  },
);

hotelRouter.post(
  '/stays/:id/no-show',
  requirePermission('hotel:write'),
  validateBody(cancelHotelStaySchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const stay = await cancelStay(
        rid,
        req.auth!,
        String(req.params.id),
        'NO_SHOW',
        req.body?.reason,
      );
      res.json({ stay });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de marquer le séjour en no-show.');
    }
  },
);

// Folio (nuitées, extras, room service)
hotelRouter.post(
  '/stays/:id/folio-items',
  requirePermission('hotel:write'),
  validateBody(createHotelFolioItemSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const stay = await addFolioItem(rid, req.auth!, String(req.params.id), req.body);
      res.status(201).json({ stay });
    } catch (err) {
      handleControllerError(res, err, 'Impossible d’ajouter la prestation au folio.');
    }
  },
);

hotelRouter.delete(
  '/stays/:id/folio-items/:itemId',
  requirePermission('hotel:write'),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const stay = await removeFolioItem(
        rid,
        req.auth!,
        String(req.params.id),
        String(req.params.itemId),
      );
      res.json({ stay });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de supprimer la prestation.');
    }
  },
);

// Paiements hôteliers
hotelRouter.post(
  '/stays/:id/payments',
  requirePermission('hotel:write'),
  validateBody(createHotelPaymentSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const stay = await addHotelPayment(rid, req.auth!, String(req.params.id), req.body);
      res.status(201).json({ stay });
    } catch (err) {
      handleControllerError(res, err, 'Impossible d’enregistrer le paiement.');
    }
  },
);

// =========================================================================
// ESPACE FINANCIER HÔTEL DÉDIÉ
// =========================================================================

hotelRouter.get(
  '/finance/summary',
  requirePermission('finance:read'),
  validateQuery(hotelFinanceQuerySchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const q = res.locals.validatedQuery as { from?: string; to?: string };
      const summary = await getHotelFinanceSummary(rid, q);
      res.json(summary);
    } catch (err) {
      handleControllerError(res, err, 'Impossible de charger la synthèse financière de l’hôtel.');
    }
  },
);

hotelRouter.get(
  '/finance/export.csv',
  requirePermission('finance:read'),
  validateQuery(hotelFinanceQuerySchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const q = res.locals.validatedQuery as { from?: string; to?: string };
      const csv = await exportHotelFinanceCsv(rid, q);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${csv.filename}"`);
      res.send(csv.content);
    } catch (err) {
      handleControllerError(res, err, 'Impossible d’exporter les finances hôtel.');
    }
  },
);

hotelRouter.get(
  '/finance/expenses',
  requirePermission('finance:read'),
  validateQuery(hotelFinanceQuerySchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const q = res.locals.validatedQuery as {
        from?: string;
        to?: string;
        category?: HotelExpenseCategory;
      };
      const expenses = await listHotelExpenses(rid, q);
      res.json({ expenses });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de charger les dépenses hôtelières.');
    }
  },
);

hotelRouter.post(
  '/finance/expenses',
  requirePermission('finance:write'),
  validateBody(createHotelExpenseSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const expense = await createHotelExpense(rid, req.auth!, req.body);
      res.status(201).json({ expense });
    } catch (err) {
      handleControllerError(res, err, 'Impossible d’enregistrer la dépense hôtelière.');
    }
  },
);

hotelRouter.patch(
  '/finance/expenses/:id',
  requirePermission('finance:write'),
  validateBody(updateHotelExpenseSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const expense = await updateHotelExpense(rid, req.auth!, String(req.params.id), req.body);
      res.json({ expense });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de modifier la dépense hôtelière.');
    }
  },
);

hotelRouter.delete(
  '/finance/expenses/:id',
  requirePermission('finance:write'),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      await deleteHotelExpense(rid, req.auth!, String(req.params.id));
      res.json({ ok: true });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de supprimer la dépense hôtelière.');
    }
  },
);

// =========================================================================
// PARAMÈTRES HÔTEL DÉDIÉS
// =========================================================================

hotelRouter.get(
  '/settings',
  requirePermission('settings:read'),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const settings = await getHotelSettings(rid);
      res.json({ settings });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de charger les paramètres de l’hôtel.');
    }
  },
);

hotelRouter.patch(
  '/settings',
  requirePermission('settings:write'),
  validateBody(updateHotelSettingsSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const settings = await updateHotelSettings(rid, req.auth!, req.body);
      res.json({ settings });
    } catch (err) {
      handleControllerError(res, err, 'Impossible d’enregistrer les paramètres de l’hôtel.');
    }
  },
);

// =========================================================================
// FACTURE FOLIO & REGISTRE DE POLICE
// =========================================================================

hotelRouter.get('/stays/:id/invoice', requirePermission('hotel:read'), async (req, res) => {
  try {
    const rid = requireRid(req);
    const invoice = await getStayInvoicePayload(rid, String(req.params.id));
    res.json({ invoice });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de générer la facture folio.');
  }
});

hotelRouter.get('/police-register.csv', requirePermission('hotel:read'), async (req, res) => {
  try {
    const rid = requireRid(req);
    const from = typeof req.query.from === 'string' ? req.query.from : undefined;
    const to = typeof req.query.to === 'string' ? req.query.to : undefined;
    const csv = await exportPoliceRegisterCsv(rid, { from, to }, req.auth!);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${csv.filename}"`);
    res.send(csv.content);
  } catch (err) {
    handleControllerError(res, err, 'Impossible d’exporter le registre de police.');
  }
});

// =========================================================================
// SYNERGIE RESTAURANT POS -> CHAMBRE (ROOM CHARGE)
// =========================================================================

hotelRouter.get('/pos/occupied-rooms', requirePermission('hotel:read'), async (req, res) => {
  try {
    const rid = requireRid(req);
    const stays = await listActiveOccupiedStaysForPos(rid);
    res.json({ stays });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de charger les chambres occupées.');
  }
});

hotelRouter.post(
  '/pos/charge-room',
  requirePermission('hotel:write'),
  validateBody(chargeOrderToRoomSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const stay = await chargeRestaurantOrderToRoom(rid, req.auth!, req.body);
      res.status(201).json({ stay });
    } catch (err) {
      handleControllerError(res, err, 'Impossible d’imputer l’addition sur la chambre.');
    }
  },
);

hotelRouter.get('/cashier/workspace', requirePermission('hotel:read'), async (req, res) => {
  try {
    const rid = requireRid(req);
    const workspace = await getHotelCashierWorkspace(rid);
    res.json(workspace);
  } catch (err) {
    handleControllerError(res, err, 'Impossible de charger la caisse hôtelière.');
  }
});

// =========================================================================
// CRM CLIENTS HÔTEL
// =========================================================================

hotelRouter.get('/guests', requirePermission('hotel:read'), async (req, res) => {
  try {
    const rid = requireRid(req);
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const guests = await listGuests(rid, search);
    res.json({ guests });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de charger les fiches clients.');
  }
});

hotelRouter.post(
  '/guests',
  requirePermission('hotel:write'),
  validateBody(createHotelGuestSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const guest = await createGuest(rid, req.auth!, req.body);
      res.status(201).json({ guest });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de créer la fiche client.');
    }
  },
);

hotelRouter.patch(
  '/guests/:id',
  requirePermission('hotel:write'),
  validateBody(updateHotelGuestSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const guest = await updateGuest(rid, req.auth!, String(req.params.id), req.body);
      res.json({ guest });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de modifier la fiche client.');
    }
  },
);

hotelRouter.delete('/guests/:id', requirePermission('hotel:manage'), async (req, res) => {
  try {
    const rid = requireRid(req);
    await deleteGuest(rid, req.auth!, String(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de supprimer la fiche client.');
  }
});

// =========================================================================
// COMPTES ENTREPRISES & AGENCES
// =========================================================================

hotelRouter.get('/companies', requirePermission('hotel:read'), async (req, res) => {
  try {
    const rid = requireRid(req);
    const companies = await listCompanies(rid);
    res.json({ companies });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de charger les comptes entreprises.');
  }
});

hotelRouter.post(
  '/companies',
  requirePermission('hotel:manage'),
  validateBody(createHotelCompanySchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const company = await createCompany(rid, req.auth!, req.body);
      res.status(201).json({ company });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de créer le compte entreprise.');
    }
  },
);

hotelRouter.patch(
  '/companies/:id',
  requirePermission('hotel:manage'),
  validateBody(updateHotelCompanySchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const company = await updateCompany(rid, req.auth!, String(req.params.id), req.body);
      res.json({ company });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de modifier le compte entreprise.');
    }
  },
);

hotelRouter.delete('/companies/:id', requirePermission('hotel:manage'), async (req, res) => {
  try {
    const rid = requireRid(req);
    await deleteCompany(rid, req.auth!, String(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de supprimer le compte entreprise.');
  }
});

// =========================================================================
// TARIFICATION DYNAMIQUE, SAISONS & CODES PROMO
// =========================================================================

hotelRouter.get('/rate-rules', requirePermission('hotel:read'), async (req, res) => {
  try {
    const rid = requireRid(req);
    const rules = await listRateRules(rid);
    res.json({ rules });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de charger les règles tarifaires.');
  }
});

hotelRouter.get(
  '/price-quote',
  requirePermission('hotel:read'),
  validateQuery(hotelPriceQuoteQuerySchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const q = res.locals.validatedQuery as {
        roomTypeId: string;
        checkInDate: string;
        checkOutDate: string;
        promoCode?: string;
        companyId?: string;
        overrideNightlyRateXof?: number;
        manualDiscountXof?: number;
      };
      const quote = await calculatePriceQuote(rid, q, req.auth!);
      res.json({ quote });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de calculer le devis.');
    }
  },
);

hotelRouter.post(
  '/rate-rules',
  requirePermission('hotel:manage'),
  validateBody(createHotelRateRuleSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const rule = await createRateRule(rid, req.auth!, req.body);
      res.status(201).json({ rule });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de créer la règle tarifaire.');
    }
  },
);

hotelRouter.patch(
  '/rate-rules/:id',
  requirePermission('hotel:manage'),
  validateBody(updateHotelRateRuleSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const rule = await updateRateRule(rid, req.auth!, String(req.params.id), req.body);
      res.json({ rule });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de modifier la règle tarifaire.');
    }
  },
);

hotelRouter.delete('/rate-rules/:id', requirePermission('hotel:manage'), async (req, res) => {
  try {
    const rid = requireRid(req);
    await deleteRateRule(rid, req.auth!, String(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de supprimer la règle tarifaire.');
  }
});

// =========================================================================
// TICKETS DE MAINTENANCE
// =========================================================================

hotelRouter.get('/maintenance', requirePermission('hotel:read'), async (req, res) => {
  try {
    const rid = requireRid(req);
    const status =
      typeof req.query.status === 'string' && req.query.status
        ? (req.query.status as HotelMaintenanceStatus)
        : undefined;
    const tickets = await listMaintenanceTickets(rid, status);
    res.json({ tickets });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de charger les tickets de maintenance.');
  }
});

hotelRouter.post(
  '/maintenance',
  requirePermission('hotel:write'),
  validateBody(createHotelMaintenanceTicketSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const ticket = await createMaintenanceTicket(rid, req.auth!, req.body);
      res.status(201).json({ ticket });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de créer le ticket de maintenance.');
    }
  },
);

hotelRouter.patch(
  '/maintenance/:id',
  requirePermission('hotel:write'),
  validateBody(updateHotelMaintenanceTicketSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const ticket = await updateMaintenanceTicket(
        rid,
        req.auth!,
        String(req.params.id),
        req.body,
      );
      res.json({ ticket });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de mettre à jour le ticket de maintenance.');
    }
  },
);

hotelRouter.get('/maintenance/rooms/:roomId/history', requirePermission('hotel:read'), async (req, res) => {
  try {
    const rid = requireRid(req);
    const tickets = await getRoomMaintenanceHistory(rid, String(req.params.roomId));
    res.json({ tickets });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de charger l’historique maintenance.');
  }
});

hotelRouter.post(
  '/maintenance/:id/validate-return',
  requirePermission('hotel:write'),
  validateBody(validateMaintenanceReturnSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const ticket = await validateMaintenanceReturnToService(
        rid,
        req.auth!,
        String(req.params.id),
        req.body,
      );
      res.json({ ticket });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de valider la remise en service.');
    }
  },
);

hotelRouter.delete('/maintenance/:id', requirePermission('hotel:manage'), async (req, res) => {
  try {
    const rid = requireRid(req);
    await deleteMaintenanceTicket(rid, req.auth!, String(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de supprimer le ticket.');
  }
});

// =========================================================================
// STOCKS HÔTEL, LINGE & MINIBAR
// =========================================================================

hotelRouter.get('/inventory', requirePermission('hotel:read'), async (req, res) => {
  try {
    const rid = requireRid(req);
    const [items, movements] = await Promise.all([
      listInventoryItems(rid),
      listInventoryMovements(rid),
    ]);
    res.json({ items, movements });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de charger les stocks hôtel.');
  }
});

hotelRouter.post(
  '/inventory',
  requirePermission('hotel:write'),
  validateBody(createHotelInventoryItemSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const item = await createInventoryItem(rid, req.auth!, req.body);
      res.status(201).json({ item });
    } catch (err) {
      handleControllerError(res, err, 'Impossible d’ajouter l’article.');
    }
  },
);

hotelRouter.patch(
  '/inventory/:id',
  requirePermission('hotel:write'),
  validateBody(updateHotelInventoryItemSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const item = await updateInventoryItem(rid, req.auth!, String(req.params.id), req.body);
      res.json({ item });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de modifier l’article.');
    }
  },
);

hotelRouter.delete('/inventory/:id', requirePermission('hotel:manage'), async (req, res) => {
  try {
    const rid = requireRid(req);
    await deleteInventoryItem(rid, req.auth!, String(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de supprimer l’article.');
  }
});

hotelRouter.post(
  '/inventory/:id/movements',
  requirePermission('hotel:write'),
  validateBody(createHotelInventoryMovementSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const item = await recordInventoryMovement(
        rid,
        req.auth!,
        String(req.params.id),
        req.body,
      );
      res.status(201).json({ item });
    } catch (err) {
      handleControllerError(res, err, 'Impossible d’enregistrer le mouvement de stock.');
    }
  },
);

// =========================================================================
// DEMANDES QR EN CHAMBRE
// =========================================================================

hotelRouter.get('/service-requests', requirePermission('hotel:read'), async (req, res) => {
  try {
    const rid = requireRid(req);
    const status =
      typeof req.query.status === 'string' && req.query.status
        ? (req.query.status as HotelServiceRequestStatus)
        : undefined;
    const requests = await listServiceRequests(rid, status);
    res.json({ requests });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de charger les demandes en chambre.');
  }
});

hotelRouter.post(
  '/service-requests',
  requirePermission('hotel:write'),
  validateBody(createHotelServiceRequestSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const request = await createServiceRequest(rid, req.body);
      res.status(201).json({ request });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de créer la demande en chambre.');
    }
  },
);

hotelRouter.patch(
  '/service-requests/:id',
  requirePermission('hotel:write'),
  validateBody(updateHotelServiceRequestSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const request = await updateServiceRequestStatus(
        rid,
        req.auth!,
        String(req.params.id),
        req.body.status,
      );
      res.json({ request });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de mettre à jour la demande.');
    }
  },
);

// =========================================================================
// SYNCHRONISATION iCal (BOOKING / AIRBNB / EXPEDIA)
// =========================================================================

hotelRouter.get('/ical-feeds', requirePermission('hotel:read'), async (req, res) => {
  try {
    const rid = requireRid(req);
    const feeds = await listIcalFeeds(rid);
    res.json({ feeds });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de charger les flux iCal.');
  }
});

hotelRouter.post(
  '/ical-feeds',
  requirePermission('hotel:manage'),
  validateBody(createHotelIcalFeedSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const feed = await createIcalFeed(rid, req.auth!, req.body);
      res.status(201).json({ feed });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de créer le flux iCal.');
    }
  },
);

hotelRouter.post('/ical-feeds/:id/sync', requirePermission('hotel:manage'), async (req, res) => {
  try {
    const rid = requireRid(req);
    const result = await syncIcalFeed(rid, req.auth!, String(req.params.id));
    res.json(result);
  } catch (err) {
    handleControllerError(res, err, 'Synchronisation iCal impossible.');
  }
});

hotelRouter.delete('/ical-feeds/:id', requirePermission('hotel:manage'), async (req, res) => {
  try {
    const rid = requireRid(req);
    await deleteIcalFeed(rid, req.auth!, String(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de supprimer le flux iCal.');
  }
});

// =========================================================================
// CLÔTURE DE NUIT (NIGHT AUDIT)
// =========================================================================

hotelRouter.get('/night-audits', requirePermission('hotel:read'), async (req, res) => {
  try {
    const rid = requireRid(req);
    const audits = await listNightAudits(rid);
    res.json({ audits });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de charger les clôtures de nuit.');
  }
});

hotelRouter.post(
  '/night-audits',
  requirePermission('hotel:manage'),
  validateBody(runHotelNightAuditSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const audit = await runNightAudit(rid, req.auth!, req.body);
      res.status(201).json({ audit });
    } catch (err) {
      handleControllerError(res, err, 'Impossible d’exécuter la clôture de nuit.');
    }
  },
);

// =========================================================================
// NOTIFICATIONS AUTOMATISÉES (WHATSAPP / SMS / EMAIL)
// =========================================================================

hotelRouter.get('/messages', requirePermission('hotel:read'), async (req, res) => {
  try {
    const rid = requireRid(req);
    const stayId = typeof req.query.stayId === 'string' ? req.query.stayId : undefined;
    const messages = await listHotelMessages(rid, stayId);
    res.json({ messages });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de charger le journal des messages.');
  }
});

hotelRouter.post(
  '/messages',
  requirePermission('hotel:write'),
  validateBody(sendHotelMessageSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const message = await sendHotelMessage(rid, req.auth!, req.body);
      res.status(201).json({ message });
    } catch (err) {
      handleControllerError(res, err, 'Impossible d’enregistrer le message.');
    }
  },
);

// =========================================================================
// PONT HÔTEL -> RESTAURANT (COMMANDE CHAMBRE)
// =========================================================================

hotelRouter.post(
  '/stays/:id/restaurant-order',
  requirePermission('hotel:write'),
  validateBody(createHotelRestaurantOrderSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const result = await createHotelRestaurantOrder(rid, req.auth!, String(req.params.id), req.body);
      res.status(201).json(result);
    } catch (err) {
      handleControllerError(res, err, 'Impossible de transmettre la commande au restaurant.');
    }
  },
);

// =========================================================================
// WORKSPACE FINANCE 100% HÔTEL (12 MODULES + B2B & FNE ISOLÉS)
// =========================================================================

hotelRouter.get(
  '/finance/workspace',
  requirePermission('finance:read'),
  validateQuery(hotelFinanceQuerySchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const q = res.locals.validatedQuery as { from?: string; to?: string };
      const workspace = await getHotelFinanceWorkspace(rid, q);
      res.json(workspace);
    } catch (err) {
      handleControllerError(res, err, 'Impossible de charger l’espace financier hôtel.');
    }
  },
);

// Fournisseurs hôtel
hotelRouter.post(
  '/finance/suppliers',
  requirePermission('finance:write'),
  validateBody(createHotelSupplierSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const supplier = await createHotelSupplier(rid, req.auth!, req.body);
      res.status(201).json({ supplier });
    } catch (err) {
      handleControllerError(res, err, 'Impossible d’ajouter le fournisseur hôtel.');
    }
  },
);

hotelRouter.patch(
  '/finance/suppliers/:id',
  requirePermission('finance:write'),
  validateBody(updateHotelSupplierSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const supplier = await updateHotelSupplier(rid, req.auth!, String(req.params.id), req.body);
      res.json({ supplier });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de modifier le fournisseur hôtel.');
    }
  },
);

hotelRouter.delete('/finance/suppliers/:id', requirePermission('finance:write'), async (req, res) => {
  try {
    const rid = requireRid(req);
    await deleteHotelSupplier(rid, req.auth!, String(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de supprimer le fournisseur hôtel.');
  }
});

// Bons de commande hôtel
hotelRouter.post(
  '/finance/purchase-orders',
  requirePermission('finance:write'),
  validateBody(createHotelPurchaseOrderSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const purchaseOrder = await createHotelPurchaseOrder(rid, req.auth!, req.body);
      res.status(201).json({ purchaseOrder });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de créer le bon de commande hôtel.');
    }
  },
);

hotelRouter.patch(
  '/finance/purchase-orders/:id',
  requirePermission('finance:write'),
  validateBody(updateHotelPurchaseOrderSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const purchaseOrder = await updateHotelPurchaseOrder(rid, req.auth!, String(req.params.id), req.body);
      res.json({ purchaseOrder });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de modifier le bon de commande hôtel.');
    }
  },
);

hotelRouter.delete('/finance/purchase-orders/:id', requirePermission('finance:write'), async (req, res) => {
  try {
    const rid = requireRid(req);
    await deleteHotelPurchaseOrder(rid, req.auth!, String(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de supprimer le bon de commande hôtel.');
  }
});

// Caisses réception hôtel
hotelRouter.post(
  '/finance/cash-sessions/open',
  requirePermission('finance:write'),
  validateBody(openHotelCashSessionSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const session = await openHotelCashSession(rid, req.auth!, req.body);
      res.status(201).json({ session });
    } catch (err) {
      handleControllerError(res, err, 'Impossible d’ouvrir la caisse réception.');
    }
  },
);

hotelRouter.post(
  '/finance/cash-sessions/:id/close',
  requirePermission('finance:write'),
  validateBody(closeHotelCashSessionSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const session = await closeHotelCashSession(rid, req.auth!, String(req.params.id), req.body);
      res.json({ session });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de clôturer la caisse réception.');
    }
  },
);

// Personnel & paie hôtel
hotelRouter.post(
  '/finance/payroll',
  requirePermission('finance:write'),
  validateBody(createHotelPayrollSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const entry = await createHotelPayrollEntry(rid, req.auth!, req.body);
      res.status(201).json({ entry });
    } catch (err) {
      handleControllerError(res, err, 'Impossible d’enregistrer la rémunération hôtel.');
    }
  },
);

hotelRouter.patch(
  '/finance/payroll/:id',
  requirePermission('finance:write'),
  validateBody(updateHotelPayrollSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const entry = await updateHotelPayrollEntry(rid, req.auth!, String(req.params.id), req.body);
      res.json({ entry });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de modifier la fiche de paie hôtel.');
    }
  },
);

hotelRouter.delete('/finance/payroll/:id', requirePermission('finance:write'), async (req, res) => {
  try {
    const rid = requireRid(req);
    await deleteHotelPayrollEntry(rid, req.auth!, String(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de supprimer la fiche de paie hôtel.');
  }
});

// Factures B2B & FNE hôtel
hotelRouter.post(
  '/finance/b2b-invoices',
  requirePermission('finance:write'),
  validateBody(createHotelB2bInvoiceSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const invoice = await createHotelB2bInvoice(rid, req.auth!, req.body);
      res.status(201).json({ invoice });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de créer le document B2B hôtel.');
    }
  },
);

hotelRouter.patch(
  '/finance/b2b-invoices/:id',
  requirePermission('finance:write'),
  validateBody(updateHotelB2bInvoiceSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const invoice = await updateHotelB2bInvoice(rid, req.auth!, String(req.params.id), req.body);
      res.json({ invoice });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de modifier le document B2B hôtel.');
    }
  },
);

hotelRouter.delete('/finance/b2b-invoices/:id', requirePermission('finance:write'), async (req, res) => {
  try {
    const rid = requireRid(req);
    await deleteHotelB2bInvoice(rid, req.auth!, String(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de supprimer le document B2B hôtel.');
  }
});

// =========================================================================
// DIRECTION DU COMPLEXE & FLUX BIDIRECTIONNELS HÔTEL ↔ RESTAURANT
// =========================================================================

hotelRouter.get(
  '/direction/live-pulse',
  requireAnyPermission(['hotel:read', 'finance:read', 'dashboard:read']),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const pulse = await getComplexLivePulse(rid);
      res.json(pulse);
    } catch (err) {
      handleControllerError(res, err, 'Impossible de charger les indicateurs temps réel du complexe.');
    }
  },
);

hotelRouter.get(
  '/direction/overview',
  requirePermission('finance:read'),
  validateQuery(hotelFinanceQuerySchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const q = res.locals.validatedQuery as { from?: string; to?: string };
      const overview = await getComplexDirectionOverview(rid, q);
      res.json(overview);
    } catch (err) {
      handleControllerError(res, err, 'Impossible de charger le cockpit Direction Complexe.');
    }
  },
);

hotelRouter.get(
  '/direction/breakfast-forecast',
  requireAnyPermission(['hotel:read', 'orders:read', 'kitchen:read']),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const forecast = await getBreakfastForecast(rid);
      res.json({ forecast });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de charger la prévision petits-déjeuners.');
    }
  },
);

hotelRouter.get(
  '/direction/requests',
  requireAnyPermission(['hotel:read', 'orders:read', 'kitchen:read']),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const direction = typeof req.query.direction === 'string' ? req.query.direction : undefined;
      const requests = await listInterEntityRequests(rid, { status, direction });
      res.json({ requests });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de charger les demandes inter-entités.');
    }
  },
);

hotelRouter.post(
  '/direction/requests',
  requireAnyPermission(['hotel:write', 'orders:write']),
  validateBody(createInterEntityRequestSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const request = await createInterEntityRequest(rid, req.auth!, req.body);
      res.status(201).json({ request });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de créer la demande inter-entités.');
    }
  },
);

hotelRouter.patch(
  '/direction/requests/:id',
  requireAnyPermission(['hotel:write', 'orders:write']),
  validateBody(updateInterEntityRequestSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const request = await updateInterEntityRequestStatus(
        rid,
        req.auth!,
        String(req.params.id),
        req.body.status,
      );
      res.json({ request });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de mettre à jour la demande inter-entités.');
    }
  },
);

hotelRouter.post(
  '/direction/settlements',
  requirePermission('finance:write'),
  validateBody(createIntercompanySettlementSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const settlement = await createIntercompanySettlement(rid, req.auth!, req.body);
      res.status(201).json({ settlement });
    } catch (err) {
      handleControllerError(res, err, 'Impossible d’enregistrer la rétrocession inter-entités.');
    }
  },
);

// =========================================================================
// PERSONNEL HÔTELIER DÉDIÉ (STRICTEMENT ISOLÉ DU RESTAURANT)
// =========================================================================

hotelRouter.get(
  '/staff',
  requireAnyPermission(['staff:read', 'hotel:manage', 'finance:read']),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const department = typeof req.query.department === 'string' ? req.query.department : undefined;
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const result = await listHotelEmployees(rid, { department, status, search });
      res.json(result);
    } catch (err) {
      handleControllerError(res, err, 'Impossible de charger le personnel hôtelier.');
    }
  },
);

hotelRouter.post(
  '/staff',
  requirePermission('staff:manage'),
  validateBody(createHotelEmployeeSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const employee = await createHotelEmployee(rid, req.auth!, req.body);
      res.status(201).json({ employee });
    } catch (err) {
      handleControllerError(res, err, 'Impossible d’ajouter le collaborateur hôtel.');
    }
  },
);

hotelRouter.patch(
  '/staff/:id',
  requirePermission('staff:manage'),
  validateBody(updateHotelEmployeeSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const employee = await updateHotelEmployee(rid, req.auth!, String(req.params.id), req.body);
      res.json({ employee });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de modifier le collaborateur hôtel.');
    }
  },
);

hotelRouter.put(
  '/staff/:id/access',
  requirePermission('staff:manage'),
  validateBody(upsertHotelEmployeeAccessSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const employee = await upsertHotelEmployeeAccess(rid, req.auth!, String(req.params.id), req.body);
      res.json({ employee });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de mettre à jour l’accès PMS hôtel.');
    }
  },
);

hotelRouter.delete(
  '/staff/:id',
  requirePermission('staff:manage'),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      await deleteHotelEmployee(rid, req.auth!, String(req.params.id));
      res.json({ ok: true });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de supprimer le collaborateur hôtel.');
    }
  },
);

// =========================================================================
// OPÉRATIONS HÔTELIÈRES PRO (HOUSEKEEPING, OBJETS OUBLIÉS, COMPLEXE, NOTIFS)
// =========================================================================

hotelRouter.get('/operations/summary', requirePermission('hotel:read'), async (req, res) => {
  try {
    const rid = requireRid(req);
    const date = typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
      ? req.query.date
      : undefined;
    const summary = await getOperationsSummary(rid, req.auth!, date);
    res.json({ summary });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de charger la synthèse des opérations.');
  }
});

hotelRouter.get('/operations/assignable-staff', requirePermission('hotel:read'), async (req, res) => {
  try {
    const rid = requireRid(req);
    const staff = await listAssignableHotelStaff(rid);
    res.json({ staff });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de charger la liste du personnel.');
  }
});

// Notifications opérations
hotelRouter.get('/operations/notifications', requirePermission('hotel:read'), async (req, res) => {
  try {
    const rid = requireRid(req);
    const unreadOnly = req.query.unreadOnly === 'true' || req.query.unreadOnly === '1';
    const department =
      typeof req.query.department === 'string' && req.query.department
        ? (req.query.department as HotelOpsNotificationTargetDept)
        : undefined;
    const notifications = await listOpsNotifications(rid, req.auth!, { unreadOnly, department });
    res.json({ notifications });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de charger les notifications.');
  }
});

hotelRouter.post('/operations/notifications/read-all', requirePermission('hotel:read'), async (req, res) => {
  try {
    const rid = requireRid(req);
    const count = await markAllOpsNotificationsRead(rid, req.auth!);
    res.json({ ok: true, count });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de marquer les notifications comme lues.');
  }
});

hotelRouter.post('/operations/notifications/:id/read', requirePermission('hotel:read'), async (req, res) => {
  try {
    const rid = requireRid(req);
    await markOpsNotificationRead(rid, req.auth!, String(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de marquer la notification comme lue.');
  }
});

// Tâches Housekeeping & planning quotidien
hotelRouter.get('/housekeeping/tasks', requirePermission('hotel:read'), async (req, res) => {
  try {
    const rid = requireRid(req);
    const date = typeof req.query.date === 'string' && req.query.date ? req.query.date : undefined;
    const status =
      typeof req.query.status === 'string' && req.query.status
        ? (req.query.status as HotelHousekeepingTaskStatus)
        : undefined;
    const roomId = typeof req.query.roomId === 'string' && req.query.roomId ? req.query.roomId : undefined;
    const assignedEmployeeId =
      typeof req.query.assignedEmployeeId === 'string' && req.query.assignedEmployeeId
        ? req.query.assignedEmployeeId
        : undefined;
    const mineOnly = req.query.mineOnly === 'true' || req.query.mineOnly === '1';
    const tasks = await listHousekeepingTasks(rid, req.auth!, {
      date,
      status,
      roomId,
      assignedEmployeeId,
      mineOnly,
    });
    res.json({ tasks });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de charger les tâches ménage.');
  }
});

hotelRouter.post(
  '/housekeeping/tasks',
  requirePermission('hotel:write'),
  validateBody(createHousekeepingTaskSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const task = await createHousekeepingTask(rid, req.auth!, req.body);
      res.status(201).json({ task });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de créer la tâche de ménage.');
    }
  },
);

hotelRouter.patch(
  '/housekeeping/tasks/:id',
  requirePermission('hotel:write'),
  validateBody(updateHousekeepingTaskSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const task = await updateHousekeepingTask(rid, req.auth!, String(req.params.id), req.body);
      res.json({ task });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de mettre à jour la tâche de ménage.');
    }
  },
);

hotelRouter.post(
  '/housekeeping/tasks/:id/inspect',
  requirePermission('hotel:write'),
  validateBody(inspectHousekeepingTaskSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const task = await inspectHousekeepingTask(rid, req.auth!, String(req.params.id), req.body);
      res.json({ task });
    } catch (err) {
      handleControllerError(res, err, 'Impossible d’enregistrer le contrôle qualité.');
    }
  },
);

hotelRouter.post(
  '/housekeeping/tasks/:id/anomaly',
  requirePermission('hotel:write'),
  validateBody(reportHousekeepingAnomalySchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const result = await reportHousekeepingAnomaly(rid, req.auth!, String(req.params.id), req.body);
      res.status(201).json(result);
    } catch (err) {
      handleControllerError(res, err, 'Impossible de signaler l’anomalie.');
    }
  },
);

hotelRouter.get('/housekeeping/logs', requirePermission('hotel:read'), async (req, res) => {
  try {
    const rid = requireRid(req);
    const roomId = typeof req.query.roomId === 'string' && req.query.roomId ? req.query.roomId : undefined;
    const logs = await listHousekeepingLogs(rid, { roomId });
    res.json({ logs });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de charger l’historique de nettoyage.');
  }
});

// Objets oubliés (Lost & Found)
hotelRouter.get('/housekeeping/lost-and-found', requirePermission('hotel:read'), async (req, res) => {
  try {
    const rid = requireRid(req);
    const status =
      typeof req.query.status === 'string' && req.query.status
        ? (req.query.status as HotelLostItemStatus)
        : undefined;
    const items = await listLostAndFound(rid, status);
    res.json({ items });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de charger les objets oubliés.');
  }
});

hotelRouter.post(
  '/housekeeping/lost-and-found',
  requirePermission('hotel:write'),
  validateBody(createLostAndFoundSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const item = await createLostAndFound(rid, req.auth!, req.body);
      res.status(201).json({ item });
    } catch (err) {
      handleControllerError(res, err, 'Impossible d’enregistrer l’objet oublié.');
    }
  },
);

hotelRouter.patch(
  '/housekeeping/lost-and-found/:id',
  requirePermission('hotel:write'),
  validateBody(updateLostAndFoundSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const item = await updateLostAndFound(rid, req.auth!, String(req.params.id), req.body);
      res.json({ item });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de mettre à jour l’objet oublié.');
    }
  },
);

// Opérations du complexe (Room Service, Blanchisserie, Spa, Piscine, Activités, Événementiel)
hotelRouter.get('/complex-services/catalog', requirePermission('hotel:read'), async (req, res) => {
  try {
    const rid = requireRid(req);
    const category =
      typeof req.query.category === 'string' && req.query.category
        ? (req.query.category as HotelComplexServiceCategory)
        : undefined;
    const items = await listComplexCatalog(rid, category);
    res.json({ items });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de charger le catalogue des prestations.');
  }
});

hotelRouter.post(
  '/complex-services/catalog',
  requirePermission('hotel:manage'),
  validateBody(upsertComplexCatalogItemSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const item = await upsertComplexCatalogItem(rid, req.auth!, req.body);
      res.status(201).json({ item });
    } catch (err) {
      handleControllerError(res, err, 'Impossible d’enregistrer la prestation au catalogue.');
    }
  },
);

hotelRouter.delete('/complex-services/catalog/:id', requirePermission('hotel:manage'), async (req, res) => {
  try {
    const rid = requireRid(req);
    await deleteComplexCatalogItem(rid, String(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de supprimer la prestation.');
  }
});

hotelRouter.get('/complex-services/orders', requirePermission('hotel:read'), async (req, res) => {
  try {
    const rid = requireRid(req);
    const category =
      typeof req.query.category === 'string' && req.query.category
        ? (req.query.category as HotelComplexServiceCategory)
        : undefined;
    const status =
      typeof req.query.status === 'string' && req.query.status
        ? (req.query.status as HotelComplexServiceOrderStatus)
        : undefined;
    const stayId = typeof req.query.stayId === 'string' && req.query.stayId ? req.query.stayId : undefined;
    const orders = await listComplexServiceOrders(rid, { category, status, stayId });
    res.json({ orders });
  } catch (err) {
    handleControllerError(res, err, 'Impossible de charger les prestations commandées.');
  }
});

hotelRouter.post(
  '/complex-services/orders',
  requirePermission('hotel:write'),
  validateBody(createComplexServiceOrderSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const order = await createComplexServiceOrder(rid, req.auth!, req.body);
      res.status(201).json({ order });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de créer la prestation.');
    }
  },
);

hotelRouter.patch(
  '/complex-services/orders/:id',
  requirePermission('hotel:write'),
  validateBody(updateComplexServiceOrderSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const order = await updateComplexServiceOrder(rid, req.auth!, String(req.params.id), req.body);
      res.json({ order });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de mettre à jour la prestation.');
    }
  },
);

hotelRouter.post(
  '/complex-services/orders/:id/bill-folio',
  requirePermission('hotel:write'),
  validateBody(billComplexOrderToFolioSchema),
  async (req, res) => {
    try {
      const rid = requireRid(req);
      const order = await billComplexOrderToFolio(
        rid,
        req.auth!,
        String(req.params.id),
        req.body?.stayId,
      );
      res.json({ order });
    } catch (err) {
      handleControllerError(res, err, 'Impossible de facturer cette prestation sur le folio.');
    }
  },
);



