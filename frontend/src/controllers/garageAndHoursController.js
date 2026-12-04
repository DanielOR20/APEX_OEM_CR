import { useCallback } from 'react';
import { extractApiError } from '../middlewares/httpAuthMiddleware.js';
import { catalogService } from '../services/catalogService.js';
import { integrationService } from '../services/integrationService.js';
import {
  motorHoursService,
  readOfflineMotorHoursQueue,
} from '../services/motorHoursService.js';

export const garageAndHoursController = {
  extractError(error) {
    return extractApiError(error);
  },

  async loadGarageWorkspace() {
    await motorHoursService.flushOfflineQueue().catch(() => null);

    const [garageList, vehiclesRes, partsRes] = await Promise.all([
      catalogService.listGarage(),
      catalogService.listVehicles({ limit: 100 }),
      catalogService.listParts({ limit: 100 }),
    ]);

    const vehicles = Array.isArray(vehiclesRes?.items) ? vehiclesRes.items : [];
    const catalogParts = Array.isArray(partsRes?.items) ? partsRes.items : [];
    const uniqueMotoIds = [
      ...new Set(
        (garageList || [])
          .map((item) => Number(item.motorcycle_id))
          .filter((id) => Number.isFinite(id) && id > 0)
      ),
    ];

    const telemetryEntries = await Promise.all(
      uniqueMotoIds.map(async (motoId) => {
        try {
          const telemetry = await motorHoursService.getMotorcycleTelemetry(motoId);
          return [motoId, telemetry];
        } catch {
          return [motoId, null];
        }
      })
    );

    return {
      garage: garageList || [],
      vehicles,
      catalogParts,
      telemetryByMoto: Object.fromEntries(telemetryEntries),
      offlineQueueCount: readOfflineMotorHoursQueue().length,
    };
  },

  async fetchNhtsaModelsByMakeAndYear(make, year) {
    return catalogService.searchNhtsaModels(make, year);
  },

  async decodeNhtsaVinCode(vin) {
    return catalogService.decodeNhtsaVin(vin);
  },

  async addMotorcycleToGarage(payload) {
    return catalogService.addGarageVehicle(payload);
  },

  async updateMotorcyclePhoto(garageEntryId, photoFile) {
    return catalogService.updateGarageVehiclePhoto(garageEntryId, photoFile);
  },

  async removeMotorcycleFromGarage(garageEntryId) {
    return catalogService.removeGarageVehicle(garageEntryId);
  },

  async validateGaragePartCompatibility({ motorcycle_id, oem_part_id, oem_code }) {
    return integrationService.consultAgent(2, {
      motorcycle_id: Number(motorcycle_id),
      oem_part_id: oem_part_id ? Number(oem_part_id) : undefined,
      oem_code: oem_code || undefined,
    });
  },

  async getMotorcycleTelemetry(motorcycleId) {
    return motorHoursService.getMotorcycleTelemetry(Number(motorcycleId));
  },

  async syncMotorHoursReading(payload) {
    return motorHoursService.syncReading(payload);
  },

  async flushOfflineMotorHoursQueue() {
    return motorHoursService.flushOfflineQueue();
  },

  getOfflineQueueLength() {
    return readOfflineMotorHoursQueue().length;
  },

  async saveCustomMaintenancePlan(payload) {
    return motorHoursService.upsertMaintenancePlan(payload);
  },

  async recordMaintenanceServiceAndRefresh({ motorcycle_id, plan_id, service_hours, notes }) {
    await motorHoursService.recordExecutedService({
      motorcycle_id: Number(motorcycle_id),
      plan_id: Number(plan_id),
      service_hours,
      notes,
    });
    return motorHoursService.getMotorcycleTelemetry(Number(motorcycle_id));
  },
};

export function useGarageAndHoursController() {
  const loadGarageWorkspace = useCallback(garageAndHoursController.loadGarageWorkspace, []);
  const fetchNhtsaModelsByMakeAndYear = useCallback(
    garageAndHoursController.fetchNhtsaModelsByMakeAndYear,
    []
  );
  const decodeNhtsaVinCode = useCallback(garageAndHoursController.decodeNhtsaVinCode, []);
  const addMotorcycleToGarage = useCallback(garageAndHoursController.addMotorcycleToGarage, []);
  const updateMotorcyclePhoto = useCallback(garageAndHoursController.updateMotorcyclePhoto, []);
  const removeMotorcycleFromGarage = useCallback(
    garageAndHoursController.removeMotorcycleFromGarage,
    []
  );
  const validateGaragePartCompatibility = useCallback(
    garageAndHoursController.validateGaragePartCompatibility,
    []
  );
  const getMotorcycleTelemetry = useCallback(garageAndHoursController.getMotorcycleTelemetry, []);
  const syncMotorHoursReading = useCallback(garageAndHoursController.syncMotorHoursReading, []);
  const flushOfflineMotorHoursQueue = useCallback(
    garageAndHoursController.flushOfflineMotorHoursQueue,
    []
  );
  const getOfflineQueueLength = useCallback(garageAndHoursController.getOfflineQueueLength, []);
  const saveCustomMaintenancePlan = useCallback(
    garageAndHoursController.saveCustomMaintenancePlan,
    []
  );
  const recordMaintenanceServiceAndRefresh = useCallback(
    garageAndHoursController.recordMaintenanceServiceAndRefresh,
    []
  );

  return {
    ...garageAndHoursController,
    loadGarageWorkspace,
    fetchNhtsaModelsByMakeAndYear,
    decodeNhtsaVinCode,
    addMotorcycleToGarage,
    updateMotorcyclePhoto,
    removeMotorcycleFromGarage,
    validateGaragePartCompatibility,
    getMotorcycleTelemetry,
    syncMotorHoursReading,
    flushOfflineMotorHoursQueue,
    getOfflineQueueLength,
    saveCustomMaintenancePlan,
    recordMaintenanceServiceAndRefresh,
  };
}

export default garageAndHoursController;
