import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { query, pool } from './db.js';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role          VARCHAR(20)  NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rooms (
  id          SERIAL PRIMARY KEY,
  name        VARCHAR(100) NOT NULL UNIQUE,
  capacity    INT          NOT NULL CHECK (capacity >= 1),
  description VARCHAR(500) NOT NULL DEFAULT '',
  is_active   BOOLEAN      NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bookings (
  id         SERIAL PRIMARY KEY,
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  room_id    INT NOT NULL REFERENCES rooms(id),
  start_at   TIMESTAMPTZ NOT NULL,
  end_at     TIMESTAMPTZ NOT NULL,
  status     VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled')),
  comment    VARCHAR(500) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ  NOT NULL DEFAULT now(),
  CHECK (end_at > start_at)
);

CREATE INDEX IF NOT EXISTS idx_bookings_room_start ON bookings (room_id, start_at);
`;

await query(SCHEMA);

const adminEmail = process.env.ADMIN_EMAIL;
const adminPassword = process.env.ADMIN_PASSWORD;
if (!adminEmail || !adminPassword) {
  console.error('Задайте ADMIN_EMAIL и ADMIN_PASSWORD в .env');
  process.exit(1);
}

await query(
  `INSERT INTO users (name, email, password_hash, role)
   VALUES ($1, $2, $3, 'admin')
   ON CONFLICT (email) DO NOTHING`,
  ['Администратор', adminEmail, await bcrypt.hash(adminPassword, 10)],
);

const { rows: [{ count }] } = await query('SELECT count(*)::int AS count FROM rooms');
if (count === 0) {
  await query(
    `INSERT INTO rooms (name, capacity, description) VALUES
     ('Переговорная «Ясень»', 4, 'Тихая комната с доской'),
     ('Переговорная «Дуб»', 8, 'Проектор и видеосвязь'),
     ('Аудитория «Секвойя»', 16, 'Большой экран, подходит для митапов')`,
  );
}

console.log('Готово: таблицы, админ и стартовые комнаты созданы');
await pool.end();
