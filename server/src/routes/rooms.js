import { query } from '../db.js';
import { createError, escapeLike, paginated, parsePagination } from '../utils/helpers.js';

export default async function roomRoutes(app) {
  app.get('/', async (req) => {
    const { page, perPage, skip } = parsePagination(req.query);
    const conds = [];
    const params = [];
    if (req.query.activeOnly !== 'false') conds.push('is_active = true');
    if (req.query.q) {
      params.push(`%${escapeLike(req.query.q)}%`);
      conds.push(`name ILIKE $${params.length} ESCAPE '\\'`);
    }
    if (req.query.minCapacity) {
      params.push(Number(req.query.minCapacity));
      conds.push(`capacity >= $${params.length}`);
    }
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';

    const { rows: data } = await query(
      `SELECT id, name, capacity, description, is_active, created_at
       FROM rooms ${where} ORDER BY name LIMIT ${perPage} OFFSET ${skip}`,
      params,
    );
    const { rows: [{ total }] } = await query(
      `SELECT count(*)::int AS total FROM rooms ${where}`, params,
    );
    return paginated(data, total, { page, perPage });
  });

  app.get('/:id', async (req) => {
    const { rows: [room] } = await query('SELECT * FROM rooms WHERE id = $1', [req.params.id]);
    if (!room) throw createError(404, 'NOT_FOUND', 'Комната не найдена');
    return { data: room };
  });

  app.post('/', { preHandler: [app.requireAdmin] }, async (req, reply) => {
    const { name, capacity, description } = req.body || {};
    const fields = {};
    if (!name || name.trim().length < 3) fields.name = 'Название: минимум 3 символа';
    if (!Number.isInteger(capacity) || capacity < 1) fields.capacity = 'Вместимость: целое число от 1';
    if (Object.keys(fields).length) {
      throw createError(400, 'VALIDATION_ERROR', 'Проверьте поля формы', fields);
    }
    const { rows: [room] } = await query(
      `INSERT INTO rooms (name, capacity, description) VALUES ($1, $2, $3)
       RETURNING id, name, capacity, description, is_active, created_at`,
      [name.trim(), capacity, description || ''],
    );
    reply.code(201).send({ data: room });
  });

  app.put('/:id', { preHandler: [app.requireAdmin] }, async (req) => {
    const { name, capacity, description } = req.body || {};
    const fields = {};
    if (!name || name.trim().length < 3) fields.name = 'Название: минимум 3 символа';
    if (!Number.isInteger(capacity) || capacity < 1) fields.capacity = 'Вместимость: целое число от 1';
    if (Object.keys(fields).length) {
      throw createError(400, 'VALIDATION_ERROR', 'Проверьте поля формы', fields);
    }
    const { rows: [room] } = await query(
      `UPDATE rooms SET name = $1, capacity = $2, description = $3 WHERE id = $4
       RETURNING id, name, capacity, description, is_active, created_at`,
      [name.trim(), capacity, description || '', req.params.id],
    );
    if (!room) throw createError(404, 'NOT_FOUND', 'Комната не найдена');
    return { data: room };
  });

  app.delete('/:id', { preHandler: [app.requireAdmin] }, async (req) => {
    const { rows: [room] } = await query(
      'UPDATE rooms SET is_active = false WHERE id = $1 RETURNING *', [req.params.id],
    );
    if (!room) throw createError(404, 'NOT_FOUND', 'Комната не найдена');
    return { data: room };
  });
}
