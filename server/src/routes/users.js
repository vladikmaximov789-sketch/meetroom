import { query } from '../db.js';
import { createError, paginated, parsePagination, publicUser } from '../utils/helpers.js';

export default async function userRoutes(app) {
  app.get('/', { preHandler: [app.requireAdmin] }, async (req) => {
    const { page, perPage, skip } = parsePagination(req.query);
    const { rows } = await query(
      `SELECT id, name, email, role FROM users ORDER BY created_at DESC LIMIT ${perPage} OFFSET ${skip}`,
    );
    const { rows: [{ total }] } = await query('SELECT count(*)::int AS total FROM users');
    return paginated(rows.map(publicUser), total, { page, perPage });
  });

  app.patch('/:id/role', { preHandler: [app.requireAdmin] }, async (req) => {
    const { role } = req.body || {};
    if (!['user', 'admin'].includes(role)) {
      throw createError(400, 'VALIDATION_ERROR', 'Роль должна быть user или admin', { role: 'неверное значение' });
    }
    const { rows: [user] } = await query(
      'UPDATE users SET role = $1 WHERE id = $2 RETURNING id, name, email, role',
      [role, req.params.id],
    );
    if (!user) throw createError(404, 'NOT_FOUND', 'Пользователь не найден');
    return { data: publicUser(user) };
  });
}
