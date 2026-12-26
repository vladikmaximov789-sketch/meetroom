import 'dotenv/config';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import { config } from './config.js';
import { query } from './db.js';
import authRoutes from './routes/auth.js';
import roomRoutes from './routes/rooms.js';
import bookingRoutes from './routes/bookings.js';
import userRoutes from './routes/users.js';

const app = Fastify({ logger: true });

app.setErrorHandler((err, req, reply) => {
  const status = err.statusCode || 500;
  if (status >= 500) app.log.error(err);
  reply.code(status).send({
    error: {
      code: err.code || (status === 500 ? 'INTERNAL_ERROR' : 'BAD_REQUEST'),
      message: status === 500 ? 'Внутренняя ошибка сервера' : err.message,
      fields: err.fields,
    },
  });
});

app.register(cors, { origin: config.corsOrigin, credentials: true });
app.register(jwt, { secret: config.jwtSecret });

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

app.register(authRoutes, { prefix: '/api/auth' });
app.register(roomRoutes, { prefix: '/api/rooms' });
app.register(bookingRoutes, { prefix: '/api/bookings' });
app.register(userRoutes, { prefix: '/api/users' });

app.get('/api/health', async () => {
  await query('SELECT 1');
  return { status: 'ok' };
});

const start = async () => {
  if (!config.pgUri || !config.jwtSecret) {
    console.error('Заполните .env по образцу .env.example');
    process.exit(1);
  }
  await query('SELECT 1');
  console.log('PostgreSQL подключена');
  await app.listen({ port: config.port, host: '0.0.0.0' });
};

start();
