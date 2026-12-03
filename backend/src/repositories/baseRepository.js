/**
 * Repositorio base genérico sobre Sequelize ORM.
 * Centraliza operaciones comunes de persistencia sin consultas SQL crudas.
 */
export class BaseRepository {
  constructor(model) {
    this.model = model;
  }

  findById(id, options = {}) {
    return this.model.findByPk(id, options);
  }

  findOne(where, options = {}) {
    return this.model.findOne({ where, ...options });
  }

  findAll(options = {}) {
    return this.model.findAll(options);
  }

  create(data, options = {}) {
    return this.model.create(data, options);
  }

  findOrCreate(where, defaults = {}, options = {}) {
    return this.model.findOrCreate({ where, defaults, ...options });
  }

  async updateById(id, data, options = {}) {
    const record = await this.model.findByPk(id, options);
    if (!record) return null;
    return record.update(data, options);
  }

  async deleteById(id, options = {}) {
    const record = await this.model.findByPk(id, options);
    if (!record) return false;
    await record.destroy(options);
    return true;
  }

  count(options = {}) {
    return this.model.count(options);
  }
}

export default BaseRepository;
