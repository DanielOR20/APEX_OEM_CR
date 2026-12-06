import { useCallback } from 'react';
import { extractApiError } from '../middlewares/httpAuthMiddleware.js';
import { normalizeOemPart } from '../models/oemPartModel.js';
import { catalogService } from '../services/catalogService.js';
import { integrationService } from '../services/integrationService.js';
import { paymentAndLoyaltyService } from '../services/paymentAndLoyaltyService.js';

export const ITEMS_PER_PAGE = 9;

export const catalogController = {
  extractError(error) {
    return extractApiError(error);
  },

  async loadLandingCatalogData({ partsLimit = 8 } = {}) {
    const [partsRes, bccrRes, agreementsRes] = await Promise.allSettled([
      catalogService.listParts({ limit: partsLimit }),
      integrationService.getCurrentBccrRate(),
      paymentAndLoyaltyService.listPublicAgreements(),
    ]);

    const parts = partsRes.status === 'fulfilled' ? partsRes.value?.items || [] : [];
    const bccrRate = bccrRes.status === 'fulfilled' ? bccrRes.value : null;
    const agreements = agreementsRes.status === 'fulfilled' ? agreementsRes.value || [] : [];

    return {
      parts,
      bccrRate,
      agreements,
    };
  },

  async loadCatalogExplorerDependencies({ isBuyer = false, limit = ITEMS_PER_PAGE } = {}) {
    const [vehiclesRes, partsRes, kitsRes, hardwareRes, garageRes, wishlistRes] =
      await Promise.allSettled([
        catalogService.listVehicles({ limit: 100 }),
        catalogService.listParts({ limit, page: 1 }),
        catalogService.listKits({ limit: 24 }),
        catalogService.listCompatibleHardware(),
        isBuyer ? catalogService.listGarage() : Promise.resolve([]),
        isBuyer ? catalogService.listWishlist() : Promise.resolve([]),
      ]);

    return {
      vehicles: vehiclesRes.status === 'fulfilled' ? vehiclesRes.value?.items || [] : [],
      parts: partsRes.status === 'fulfilled' ? partsRes.value?.items || [] : [],
      partsTotal: partsRes.status === 'fulfilled' ? Number(partsRes.value?.total || 0) : 0,
      kits: kitsRes.status === 'fulfilled' ? kitsRes.value || [] : [],
      compatibleHardware: hardwareRes.status === 'fulfilled' ? hardwareRes.value || [] : [],
      garage: garageRes.status === 'fulfilled' ? garageRes.value || [] : [],
      wishlist: wishlistRes.status === 'fulfilled' ? wishlistRes.value || [] : [],
    };
  },

  async searchCatalogParts(params = {}) {
    const queryParams = {
      page: 1,
      limit: ITEMS_PER_PAGE,
      ...params,
    };
    const res = await catalogService.listParts(queryParams);
    return {
      ...res,
      items: Array.isArray(res?.items) ? res.items.map(normalizeOemPart).filter(Boolean) : [],
      total: Number(res?.total || 0),
      page: Number(res?.page || queryParams.page || 1),
      limit: Number(res?.limit || queryParams.limit || ITEMS_PER_PAGE),
      exchange_rate: res?.exchange_rate || null,
    };
  },

  async loadPublicAgreements() {
    return paymentAndLoyaltyService.listPublicAgreements();
  },

  async loadCurrentBccrRate() {
    return integrationService.getCurrentBccrRate();
  },

  async listGarageVehicles() {
    return catalogService.listGarage();
  },

  async listCatalogVehicles(params = { limit: 100 }) {
    return catalogService.listVehicles(params);
  },

  async listWishlistEntries() {
    return catalogService.listWishlist();
  },

  async listMaintenanceKits(params = {}) {
    return catalogService.listKits(params);
  },

  async listCompatibleHardware(params = {}) {
    return catalogService.listCompatibleHardware(params);
  },

  async getPartDetail(partId) {
    return catalogService.getPartDetail(partId);
  },

  async loadPartDetailWorkspace(partId, { relatedLimit = 40 } = {}) {
    const [detailRes, garageRes, wishlistRes, relatedRes] = await Promise.allSettled([
      catalogService.getPartDetail(partId),
      catalogService.listGarage(),
      catalogService.listWishlist(),
      catalogService.listParts({ limit: relatedLimit }),
    ]);

    if (detailRes.status === 'rejected') {
      throw detailRes.reason;
    }

    return {
      detail: detailRes.value,
      garage: garageRes.status === 'fulfilled' ? garageRes.value || [] : [],
      wishlist: wishlistRes.status === 'fulfilled' ? wishlistRes.value || [] : [],
      relatedParts: relatedRes.status === 'fulfilled' ? relatedRes.value?.items || [] : [],
    };
  },

  async calculatePricingEstimate(payload) {
    return paymentAndLoyaltyService.calculatePricing(payload);
  },

  async savePartToWishlist(oemPartId, options = { notifyLocalStock: true }) {
    return catalogService.addToWishlist(oemPartId, options);
  },

  async consultPartPriceAndSpecAdvisor(payload) {
    return integrationService.consultAgent(4, payload);
  },

  async sendWhatsAppPartInquiry(payload) {
    return integrationService.sendWhatsAppBotMessage(payload);
  },

  buildWhatsAppDirectLink(opts) {
    return integrationService.buildWhatsAppDirectUrl(opts);
  },

  async identifyPartByPhoto(payload) {
    return catalogService.identifyPartByImage(payload);
  },

  async searchFederatedCatalog(params = {}) {
    return catalogService.federatedSearch(params);
  },
};

export function useCatalogController() {
  const loadLandingCatalogData = useCallback(catalogController.loadLandingCatalogData, []);
  const loadCatalogExplorerDependencies = useCallback(
    catalogController.loadCatalogExplorerDependencies,
    []
  );
  const searchCatalogParts = useCallback(catalogController.searchCatalogParts, []);
  const listMaintenanceKits = useCallback(catalogController.listMaintenanceKits, []);
  const listCompatibleHardware = useCallback(catalogController.listCompatibleHardware, []);
  const getPartDetail = useCallback(catalogController.getPartDetail, []);
  const loadPartDetailWorkspace = useCallback(catalogController.loadPartDetailWorkspace, []);
  const calculatePricingEstimate = useCallback(catalogController.calculatePricingEstimate, []);
  const savePartToWishlist = useCallback(catalogController.savePartToWishlist, []);
  const consultPartPriceAndSpecAdvisor = useCallback(
    catalogController.consultPartPriceAndSpecAdvisor,
    []
  );
  const sendWhatsAppPartInquiry = useCallback(catalogController.sendWhatsAppPartInquiry, []);
  const buildWhatsAppDirectLink = useCallback(catalogController.buildWhatsAppDirectLink, []);
  const identifyPartByPhoto = useCallback(catalogController.identifyPartByPhoto, []);
  const searchFederatedCatalog = useCallback(catalogController.searchFederatedCatalog, []);

  const loadPublicAgreements = useCallback(catalogController.loadPublicAgreements, []);
  const loadCurrentBccrRate = useCallback(catalogController.loadCurrentBccrRate, []);
  const listGarageVehicles = useCallback(catalogController.listGarageVehicles, []);
  const listCatalogVehicles = useCallback(catalogController.listCatalogVehicles, []);
  const listWishlistEntries = useCallback(catalogController.listWishlistEntries, []);

  return {
    ...catalogController,
    loadLandingCatalogData,
    loadCatalogExplorerDependencies,
    searchCatalogParts,
    loadPublicAgreements,
    getPartDetail,
    loadCurrentBccrRate,
    listGarageVehicles,
    listCatalogVehicles,
    listWishlistEntries,
    listMaintenanceKits,
    listCompatibleHardware,
    loadPartDetailWorkspace,
    calculatePricingEstimate,
    savePartToWishlist,
    consultPartPriceAndSpecAdvisor,
    sendWhatsAppPartInquiry,
    buildWhatsAppDirectLink,
    identifyPartByPhoto,
    searchFederatedCatalog,
  };
}

export default catalogController;
