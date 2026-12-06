import { federatedPartsClient } from '../integrations/federatedPartsClient.js';

export function createExternalCatalogController({ client = federatedPartsClient } = {}) {
  return {
    async federatedSearch(req, res, next) {
      try {
        const result = await client.searchFederatedParts({
          q: req.query?.q || req.query?.search || '',
          bike: req.query?.bike || '',
          only_mx_enduro: req.query?.only_mx_enduro !== 'false',
        });
        return res.status(200).json({
          success: true,
          data: result,
        });
      } catch (error) {
        return next(error);
      }
    },

    async listSupplierSources(_req, res, next) {
      try {
        const sources = await client.listSupplierSources();
        return res.status(200).json({
          success: true,
          data: sources,
        });
      } catch (error) {
        return next(error);
      }
    },

    async registerSupplierSource(req, res, next) {
      try {
        const created = await client.registerSupplierSource(req.body);
        return res.status(201).json({
          success: true,
          data: created,
        });
      } catch (error) {
        return next(error);
      }
    },
  };
}

export const externalCatalogController = createExternalCatalogController();
export const federatedSearch = (...args) => externalCatalogController.federatedSearch(...args);
export const listSupplierSources = (...args) =>
  externalCatalogController.listSupplierSources(...args);
export const registerSupplierSource = (...args) =>
  externalCatalogController.registerSupplierSource(...args);

export default externalCatalogController;
