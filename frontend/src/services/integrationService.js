import { apiClient } from './apiClient.js';

export const DEFAULT_WHATSAPP_NUMBER = '50680002739';

export const integrationService = {
  async getCurrentBccrRate() {
    const { data } = await apiClient.get('/integrations/bccr/current');
    return data?.data || null;
  },

  buildWhatsAppDirectUrl({ phone = DEFAULT_WHATSAPP_NUMBER, message = '' } = {}) {
    const cleanPhone = String(phone || DEFAULT_WHATSAPP_NUMBER).replace(/\D/g, '') || DEFAULT_WHATSAPP_NUMBER;
    return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(String(message || '').trim())}`;
  },

  async sendWhatsAppBotMessage({
    phone = '50688880000',
    sender_name = 'Comprador APEX',
    message,
    oem_code,
    part_id,
    channel = 'web_chat',
  }) {
    const { data } = await apiClient.post('/integrations/whatsapp/webhook', {
      phone,
      sender_name,
      message,
      oem_code,
      part_id,
      channel,
    });
    return data?.data || null;
  },

  async lookupCivilRegistry(cedula) {
    const clean = String(cedula || '').replace(/\D/g, '');
    const { data } = await apiClient.get(`/integrations/civil-registry/${encodeURIComponent(clean)}`);
    return data?.data || null;
  },

  async sendGmailConfirmation(payload) {
    const { data } = await apiClient.post('/integrations/gmail/send-confirmation', payload);
    return data?.data || null;
  },

  async searchYoutubeTutorials(query, maxResults = 6) {
    const { data } = await apiClient.get('/integrations/youtube/tutorials', {
      params: { q: query, maxResults },
    });
    return data?.data || { videos: [] };
  },

  async consultAgent(agentNumber, payload = {}) {
    const { data } = await apiClient.post(`/ai/agents/${agentNumber}/execute`, payload);
    return data?.data || null;
  },

  async listSpecializedAgents() {
    const { data } = await apiClient.get('/ai/specialized');
    return data?.data?.agents || [];
  },

  async executeSpecializedAgent(payload = {}) {
    const { data } = await apiClient.post('/ai/specialized/execute', payload);
    return data?.data || null;
  },

  async chatWithAssistant(payload = {}) {
    const { data } = await apiClient.post('/ai/assistant/chat', payload);
    return data?.data || null;
  },

  async getAdminDailyReport() {
    const { data } = await apiClient.get('/ai/assistant/daily-report');
    return data?.data || null;
  },
};

export default integrationService;
