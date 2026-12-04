import { useCallback } from 'react';
import { extractApiError } from '../middlewares/httpAuthMiddleware.js';
import { catalogService } from '../services/catalogService.js';
import { integrationService } from '../services/integrationService.js';

export const studio3dController = {
  extractError(error) {
    return extractApiError(error);
  },

  async loadStudioVehicles() {
    const res = await catalogService.listVehicles({ limit: 50 });
    return Array.isArray(res?.items) ? res.items : [];
  },

  async loadBikeTechnicalParts(params = {}) {
    const res = await catalogService.listParts(params);
    return Array.isArray(res?.items) ? res.items : [];
  },

  async consult3DNodeCompatibility({ mesh_node_id, part_id, oem_code, system_name }) {
    return integrationService.consultAgent(3, {
      mesh_node_id: mesh_node_id || 'engine_block',
      part_id: part_id || undefined,
      oem_code,
      system_name,
    });
  },

  async searchYoutubeRepairTutorials(query, maxResults = 6) {
    return integrationService.searchYoutubeTutorials(query, maxResults);
  },
};

export function useStudio3DController() {
  const loadStudioVehicles = useCallback(studio3dController.loadStudioVehicles, []);
  const loadBikeTechnicalParts = useCallback(studio3dController.loadBikeTechnicalParts, []);
  const consult3DNodeCompatibility = useCallback(
    studio3dController.consult3DNodeCompatibility,
    []
  );
  const searchYoutubeRepairTutorials = useCallback(
    studio3dController.searchYoutubeRepairTutorials,
    []
  );

  return {
    ...studio3dController,
    loadStudioVehicles,
    loadBikeTechnicalParts,
    consult3DNodeCompatibility,
    searchYoutubeRepairTutorials,
  };
}

export default studio3dController;
