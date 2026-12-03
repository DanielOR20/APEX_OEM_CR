export { bccrIntegration, createBccrIntegration, parseBccrXml } from './bccrIntegration.js';
export {
  haciendaIntegration,
  createHaciendaIntegration,
  validateTaxId,
} from './haciendaIntegration.js';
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
