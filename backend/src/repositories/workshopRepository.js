import { Workshop } from '../models/index.js';

export const workshopRepository = {
  async findByLegalId(legalId, { transaction } = {}) {
    return Workshop.findOne({
      where: { legal_id: String(legalId).trim() },
      transaction,
    });
  },

  async createWorkshop(data, { transaction } = {}) {
    return Workshop.create(data, { transaction });
  },
};

export default workshopRepository;
