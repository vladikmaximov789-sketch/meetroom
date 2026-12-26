import bcrypt from 'bcryptjs';
import { query } from '../db.js';
import { createError, EMAIL_RE, publicUser } from '../utils/helpers.js';

export default async function authRoutes(app) {
  app.post('/register', async (req, reply) => {
    const { name, email, password } = req.body || {};
    const fields = {};
    if (!name || name.trim().length < 2) fields.name = 'Имя: минимум 2 символа';
    if (!email || !EMAIL_RE.test(email)) fields.email = 'Введите корректный email';
    if (!password || password.length < 8) fields.password = 'Пароль: минимум 8 символов';
    if (Object.keys(fields).length) {
      throw createError(400, 'VALIDATION_ERROR', 'Проверьте поля формы', fields);
    }

    const exists = await query('SELECT id FROM users WHERE email = $1', [email.toLowerCase()]);
    if (exists.rows.length) {
      throw createError(409, 'EMAIL_TAKEN', 'Пользователь с таким email уже зарегистрирован', { email: 'уже занят' });
    }

    const { rows: [user] } = await query(
      `INSERT INTO users (name, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, name, email, role`,
      [name.trim(), email.toLowerCase(), await bcrypt.hash(password, 10)],
    );
    const token = app.jwt.sign({ id: user.id, role: user.role });
    reply.code(201).send({ token, user: publicUser(user) });
  });

  app.post('/login', async (req) => {
    const { email, password } = req.body || {};
    const { rows: [user] } = await query('SELECT * FROM users WHERE email = $1', [(email || '').toLowerCase()]);
    if (!user || !(await bcrypt.compare(password || '', user.password_hash))) {
      throw createError(401, 'BAD_CREDENTIALS', 'Неверный email или пароль');
    }
    const token = app.jwt.sign({ id: user.id, role: user.role });
    return { token, user: publicUser(user) };
  });

  app.get('/me', { preHandler: [app.authenticate] }, async (req) => {
    const { rows: [user] } = await query('SELECT id, name, email, role FROM users WHERE id = $1', [req.user.id]);
    return { user: publicUser(user) };
  });
}
