import 'dotenv/config';
import { test, before, after } from 'node:test';
import assert from 'node:assert';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import pg from 'pg';
import authRoutes from '../src/routes/auth.js';
import roomRoutes from '../src/routes/rooms.js';
import bookingRoutes from '../src/routes/bookings.js';
import userRoutes from '../src/routes/users.js';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const pool = new pg.Pool({
  connectionString: process.env.PG_URI || process.env.DATABASE_URL,
});

const app = Fastify();
app.register(cors);
app.register(jwt, { secret: 'test-secret' });
app.decorate('authenticate', async (req, reply) => {
  try {
    await req.jwtVerify();
  } catch {
    reply.code(401).send({ error: { code: 'UNAUTHORIZED', message: 'Требуется авторизация' } });
  }
});
app.decorate('requireAdmin', async (req, reply) => {
  await req.jwtVerify();
  if (req.user.role !== 'admin') {
    reply.code(403).send({ error: { code: 'FORBIDDEN', message: 'Доступ только для администратора' } });
  }
});
app.setErrorHandler((err, req, reply) => {
  const status = err.statusCode || 500;
  reply.code(status).send({
    error: {
      code: err.code || (status === 500 ? 'INTERNAL_ERROR' : 'BAD_REQUEST'),
      message: status === 500 ? 'Внутренняя ошибка сервера' : err.message,
      fields: err.fields,
    },
  });
});
app.register(authRoutes, { prefix: '/api/auth' });
app.register(roomRoutes, { prefix: '/api/rooms' });
app.register(bookingRoutes, { prefix: '/api/bookings' });
app.register(userRoutes, { prefix: '/api/users' });

// --- помощники ---

function errCode(res) {
  return (res.json().error || {}).code;
}

function errFields(res) {
  return (res.json().error || {}).fields || {};
}

function idOf(obj) {
  return obj.id ?? obj._id;
}

// регистрирует пользователя; если role === 'admin', поднимает роль в базе
// и делает повторный вход, чтобы токен был подписан уже с ролью admin
async function registerUser(email, role) {
  const res = await app.inject({
    method: 'POST',
    url: '/api/auth/register',
    payload: { name: 'Тест', email, password: 'password123' },
  });
  assert.ok(res.json().token, `регистрация ${email} не удалась: ${res.body}`);
  if (role === 'admin') {
    await pool.query("UPDATE users SET role = 'admin' WHERE email = $1", [email.toLowerCase()]);
    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email, password: 'password123' },
    });
    return login.json().token;
  }
  return res.json().token;
}

// --- подготовка и уборка ---

before(async () => {
  await pool.query('TRUNCATE users, rooms, bookings RESTART IDENTITY CASCADE');
  await app.ready();
});

after(async () => {
  await pool.end();
  await app.close();
});

// --- тесты ---

test('T-01 регистрация с валидными данными — 201 и токен', async () => {
  const res = await app.inject({
    method: 'POST',
    url: '/api/auth/register',
    payload: { name: 'Анна', email: 't01@example.com', password: 'password123' },
  });
  assert.equal(res.statusCode, 201);
  assert.ok(res.json().token);
});

test('T-02 регистрация с коротким паролем и кривым email — 400', async () => {
  const res = await app.inject({
    method: 'POST',
    url: '/api/auth/register',
    payload: { name: 'И', email: 'not-an-email', password: '123' },
  });
  assert.equal(res.statusCode, 400);
  assert.equal(errCode(res), 'VALIDATION_ERROR');
  assert.ok(errFields(res).email);
  assert.ok(errFields(res).password);
});

test('T-03 повторный email — 409 EMAIL_TAKEN', async () => {
  const res = await app.inject({
    method: 'POST',
    url: '/api/auth/register',
    payload: { name: 'Дубль', email: 't01@example.com', password: 'password123' },
  });
  assert.equal(res.statusCode, 409);
  assert.equal(errCode(res), 'EMAIL_TAKEN');
});

test('T-04 вход: верные данные — 200, неверные — 401', async () => {
  const ok = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { email: 't01@example.com', password: 'password123' },
  });
  assert.equal(ok.statusCode, 200);
  const bad = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { email: 't01@example.com', password: 'wrongpass' },
  });
  assert.equal(bad.statusCode, 401);
});

test('T-05 обычный пользователь не может создать комнату — 403', async () => {
  const token = await registerUser('t05@example.com', 'user');
  const res = await app.inject({
    method: 'POST',
    url: '/api/rooms',
    headers: { authorization: 'Bearer ' + token },
    payload: { name: 'Комната X', capacity: 5 },
  });
  assert.equal(res.statusCode, 403);
});

test('T-06 админ создаёт комнату — 201, она видна в списке', async () => {
  const token = await registerUser('t06@example.com', 'admin');
  const created = await app.inject({
    method: 'POST',
    url: '/api/rooms',
    headers: { authorization: 'Bearer ' + token },
    payload: { name: 'Комната Админа', capacity: 10 },
  });
  assert.equal(created.statusCode, 201);
  const list = await app.inject({ method: 'GET', url: '/api/rooms' });
  const names = list.json().data.map((r) => r.name);
  assert.ok(names.includes('Комната Админа'));
});

test('T-07 бронь на занятый слот — 409 ROOM_BUSY', async () => {
  const token = await registerUser('t07@example.com', 'user');
  const rooms = await app.inject({ method: 'GET', url: '/api/rooms' });
  const roomId = idOf(rooms.json().data[0]);

  const start = new Date(Date.now() + 24 * 3600 * 1000);
  start.setUTCHours(10, 0, 0, 0);
  const end = new Date(start.getTime() + 3600 * 1000);

  const first = await app.inject({
    method: 'POST',
    url: '/api/bookings',
    headers: { authorization: 'Bearer ' + token },
    payload: { roomId, startAt: start.toISOString(), endAt: end.toISOString() },
  });
  assert.equal(first.statusCode, 201);

  const conflict = await app.inject({
    method: 'POST',
    url: '/api/bookings',
    headers: { authorization: 'Bearer ' + token },
    payload: { roomId, startAt: start.toISOString(), endAt: end.toISOString() },
  });
  assert.equal(conflict.statusCode, 409);
  assert.equal(errCode(conflict), 'ROOM_BUSY');
});

test('T-08 endAt <= startAt — 400', async () => {
  const token = await registerUser('t08@example.com', 'user');
  const rooms = await app.inject({ method: 'GET', url: '/api/rooms' });
  const roomId = idOf(rooms.json().data[0]);
  const start = new Date(Date.now() + 48 * 3600 * 1000).toISOString();
  const end = new Date(Date.now() + 47 * 3600 * 1000).toISOString();
  const res = await app.inject({
    method: 'POST',
    url: '/api/bookings',
    headers: { authorization: 'Bearer ' + token },
    payload: { roomId, startAt: start, endAt: end },
  });
  assert.equal(res.statusCode, 400);
  assert.equal(errCode(res), 'VALIDATION_ERROR');
  assert.ok(errFields(res).endAt);
});

test('T-09 бронь на прошедшее время — 400', async () => {
  const token = await registerUser('t09@example.com', 'user');
  const rooms = await app.inject({ method: 'GET', url: '/api/rooms' });
  const roomId = idOf(rooms.json().data[0]);
  const res = await app.inject({
    method: 'POST',
    url: '/api/bookings',
    headers: { authorization: 'Bearer ' + token },
    payload: {
      roomId,
      startAt: '2020-01-01T10:00:00.000Z',
      endAt: '2020-01-01T11:00:00.000Z',
    },
  });
  assert.equal(res.statusCode, 400);
  assert.ok(errFields(res).startAt);
});

test('T-10 бронь видна в расписании комнаты на дату', async () => {
  const token = await registerUser('t10@example.com', 'user');
  const rooms = await app.inject({ method: 'GET', url: '/api/rooms' });
  const roomId = idOf(rooms.json().data[0]);

  const start = new Date(Date.now() + 72 * 3600 * 1000);
  start.setUTCHours(14, 0, 0, 0);
  const end = new Date(start.getTime() + 3600 * 1000);
  await app.inject({
    method: 'POST',
    url: '/api/bookings',
    headers: { authorization: 'Bearer ' + token },
    payload: { roomId, startAt: start.toISOString(), endAt: end.toISOString() },
  });

  const date = start.toISOString().slice(0, 10);
  const slots = await app.inject({
    method: 'GET',
    url: `/api/bookings/room/${roomId}?date=${date}`,
  });
  assert.equal(slots.statusCode, 200);
  const found = slots.json().data.some(
    (s) => new Date(s.start_at ?? s.startAt).getTime() === start.getTime(),
  );
  assert.ok(found);
});

test('T-11 пользователь видит только свои брони, админ — все', async () => {
  const userToken = await registerUser('t11a@example.com', 'user');
  const adminToken = await registerUser('t11b@example.com', 'admin');
  const rooms = await app.inject({ method: 'GET', url: '/api/rooms' });
  const roomId = idOf(rooms.json().data[0]);
  const start = new Date(Date.now() + 96 * 3600 * 1000).toISOString();
  const end = new Date(Date.now() + 96 * 3600 * 1000 + 1800 * 1000).toISOString();
  await app.inject({
    method: 'POST',
    url: '/api/bookings',
    headers: { authorization: 'Bearer ' + userToken },
    payload: { roomId, startAt: start, endAt: end },
  });

  const mine = await app.inject({
    method: 'GET',
    url: '/api/bookings',
    headers: { authorization: 'Bearer ' + userToken },
  });
  assert.equal(mine.json().data.length, 1);

  const all = await app.inject({
    method: 'GET',
    url: '/api/bookings',
    headers: { authorization: 'Bearer ' + adminToken },
  });
  assert.ok(all.json().data.length >= mine.json().data.length);
});

test('T-12 отмена чужой брони обычным пользователем — 403', async () => {
  const ownerToken = await registerUser('t12a@example.com', 'user');
  const otherToken = await registerUser('t12b@example.com', 'user');
  const rooms = await app.inject({ method: 'GET', url: '/api/rooms' });
  const roomId = idOf(rooms.json().data[0]);
  const start = new Date(Date.now() + 120 * 3600 * 1000).toISOString();
  const end = new Date(Date.now() + 120 * 3600 * 1000 + 1800 * 1000).toISOString();
  const created = await app.inject({
    method: 'POST',
    url: '/api/bookings',
    headers: { authorization: 'Bearer ' + ownerToken },
    payload: { roomId, startAt: start, endAt: end },
  });
  const id = idOf(created.json().data);
  const res = await app.inject({
    method: 'DELETE',
    url: '/api/bookings/' + id,
    headers: { authorization: 'Bearer ' + otherToken },
  });
  assert.equal(res.statusCode, 403);
});
