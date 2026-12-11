export { bccrIntegration, createBccrIntegration, parseBccrXml } from './bccrIntegration.js';
export {
  haciendaIntegration,
  createHaciendaIntegration,
  validateTaxId,
} from './haciendaIntegration.js';
export {
  costaRicaRegistryClient,
  createCostaRicaRegistryClient,
  normalizeCostaRicaCedula,
  toSpanishTitleCase,
} from './costaRicaRegistryClient.js';
export {
  nhtsaClient,
  createNhtsaClient,
  normalizeVehicleMake,
  parseDisplacementCc,
} from './nhtsaClient.js';
export {
  whatsappClient,
  createWhatsAppClient,
  buildWhatsAppDirectLink,
  extractIncomingWhatsAppPayload,
} from './whatsappClient.js';
export {
  gmailClient,
  createGmailClient,
  renderOrderConfirmationHtml,
  renderQuoteEmailHtml,
  renderPrivacyBackupHtml,
} from './gmailClient.js';
export {
  youtubeClient,
  createYouTubeClient,
  CURATED_MOTO_TUTORIALS,
} from './youtubeClient.js';
export {
  partVisionIdentifier,
  createPartVisionIdentifier,
  normalizeSearchText,
} from './partVisionIdentifier.js';
export { n8nClient, createN8nClient } from './n8nClient.js';
