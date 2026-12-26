import { query } from '../db.js';
import { createError, paginated, parsePagination } from '../utils/helpers.js';

function fmt(date) {
  return date.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

async function validateBooking({ roomId, startAt, endAt }, excludeId) {
  const start = new Date(startAt);
  const end = new Date(endAt);
  const fields = {};
  if (isNaN(start)) fields.startAt = 'Укажите корректную дату начала';
  if (isNaN(end)) fields.endAt = 'Укажите корректную дату окончания';

  if (!Object.keys(fields).length) {
    if (end <= start) fields.endAt = 'Окончание должно быть позже начала';
    else if (!excludeId && start < new Date(Date.now() - 60_000)) fields.startAt = 'Нельзя бронировать прошедшее время';
    else if (end - start > 8 * 3600 * 1000) fields.endAt = 'Максимальная длительность брони — 8 часов';
  }
  if (Object.keys(fields).length) {
    throw createError(400, 'VALIDATION_ERROR', 'Проверьте поля формы', fields);
  }

  const { rows: [room] } = await query(
    'SELECT id, name FROM rooms WHERE id = $1 AND is_active = true', [roomId],
  );
  if (!room) throw createError(404, 'NOT_FOUND', 'Комната не найдена');

  const params = [roomId, end, start];
  const { rows: [overlap] } = await query(
    `SELECT b.start_at, b.end_at, r.name AS room_name
     FROM bookings b JOIN rooms r ON r.id = b.room_id
     WHERE b.room_id = $1 AND b.status = 'active' AND b.start_at < $2 AND b.end_at > $3
       ${excludeId ? 'AND b.id <> $4' : ''}
     LIMIT 1`,
    excludeId ? [...params, excludeId] : params,
  );
  if (overlap) {
    throw createError(409, 'ROOM_BUSY', `Комната «${overlap.room_name}» занята с ${fmt(overlap.start_at)} до ${fmt(overlap.end_at)}`);
  }
  return { room, start, end };
}

const BOOKING_SELECT = `
  SELECT b.id, b.user_id, b.room_id, b.start_at, b.end_at, b.status, b.comment, b.created_at,
         r.name AS room_name, r.capacity AS room_capacity
  FROM bookings b JOIN rooms r ON r.id = b.room_id`;

export default async function bookingRoutes(app) {
  app.get('/room/:roomId', async (req) => {
    const dayStart = new Date(req.query.date);
    if (isNaN(dayStart)) throw createError(400, 'VALIDATION_ERROR', 'Передайте дату в формате ?date=YYYY-MM-DD');
    const dayEnd = new Date(dayStart);
    dayEnd.setDate(dayEnd.getDate() + 1);
    const { rows } = await query(
      `SELECT id, start_at, end_at FROM bookings
       WHERE room_id = $1 AND status = 'active' AND start_at < $2 AND end_at > $3
       ORDER BY start_at`,
      [req.params.roomId, dayEnd, dayStart],
    );
    return { data: rows };
  });

  app.get('/mine', { preHandler: [app.authenticate] }, async (req) => {
    const { rows } = await query(
      `SELECT b.id, b.room_id, b.start_at, b.end_at, r.name AS room_name
       FROM bookings b JOIN rooms r ON r.id = b.room_id
       WHERE b.user_id = $1 AND b.status = 'active'
       ORDER BY b.start_at DESC`,
      [req.user.id],
    );
    return {
      data: rows.map((b) => ({
        id: b.id,
        roomId: b.room_id,
        room: { name: b.room_name },
        startAt: b.start_at,
        endAt: b.end_at,
      })),
    };
  });

  app.get('/', { preHandler: [app.authenticate] }, async (req) => {
    const { page, perPage, skip } = parsePagination(req.query);
    const conds = [];
    const params = [];
    if (req.user.role !== 'admin') {
      params.push(req.user.id);
      conds.push(`b.user_id = $${params.length}`);
    } else if (req.query.userId) {
      params.push(Number(req.query.userId));
      conds.push(`b.user_id = $${params.length}`);
    }
    if (req.query.roomId) {
      params.push(Number(req.query.roomId));
      conds.push(`b.room_id = $${params.length}`);
    }
    if (req.query.status) {
      params.push(req.query.status);
      conds.push(`b.status = $${params.length}`);
    }
    if (req.query.upcoming === 'true') conds.push('b.start_at >= now()');
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';

    const { rows: data } = await query(
      `${BOOKING_SELECT} ${where} ORDER BY b.start_at LIMIT ${perPage} OFFSET ${skip}`, params,
    );
    const { rows: [{ total }] } = await query(
      `SELECT count(*)::int AS total FROM bookings b ${where}`, params,
    );
    return paginated(data, total, { page, perPage });
  });

  app.post('/', { preHandler: [app.authenticate] }, async (req, reply) => {
    const { roomId, startAt, endAt, comment } = req.body || {};
    const { start, end } = await validateBooking({ roomId, startAt, endAt });
    const { rows: [booking] } = await query(
      `INSERT INTO bookings (user_id, room_id, start_at, end_at, comment)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [req.user.id, roomId, start, end, comment || ''],
    );
    const { rows: [full] } = await query(`${BOOKING_SELECT} WHERE b.id = $1`, [booking.id]);
    reply.code(201).send({ data: full });
  });

  app.put('/:id', { preHandler: [app.authenticate] }, async (req) => {
    const { rows: [booking] } = await query('SELECT * FROM bookings WHERE id = $1', [req.params.id]);
    if (!booking) throw createError(404, 'NOT_FOUND', 'Бронь не найдена');
    if (booking.user_id !== req.user.id && req.user.role !== 'admin') {
      throw createError(403, 'FORBIDDEN', 'Можно изменять только свои брони');
    }
    const { roomId, startAt, endAt, comment } = req.body || {};
    const { start, end } = await validateBooking({ roomId, startAt, endAt }, booking.id);
    await query(
      'UPDATE bookings SET room_id = $1, start_at = $2, end_at = $3, comment = $4 WHERE id = $5',
      [roomId, start, end, comment || '', booking.id],
    );
    const { rows: [full] } = await query(`${BOOKING_SELECT} WHERE b.id = $1`, [booking.id]);
    return { data: full };
  });

  app.delete('/:id', { preHandler: [app.authenticate] }, async (req) => {
    const { rows: [booking] } = await query('SELECT * FROM bookings WHERE id = $1', [req.params.id]);
    if (!booking) throw createError(404, 'NOT_FOUND', 'Бронь не найдена');
    if (booking.user_id !== req.user.id && req.user.role !== 'admin') {
      throw createError(403, 'FORBIDDEN', 'Можно отменять только свои брони');
    }
    const { rows: [updated] } = await query(
      "UPDATE bookings SET status = 'cancelled' WHERE id = $1 RETURNING *", [booking.id],
    );
    return { data: updated };
  });
}
