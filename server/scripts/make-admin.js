import { Pool } from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const email = process.argv[2];
if (!email) {
  console.error('Использование: node scripts/make-admin.js <email>');
  process.exit(1);
}

const pool = new Pool({ connectionString: process.env.PG_URI });

try {
  const { rows } = await pool.query(
    "UPDATE users SET role = 'admin' WHERE email = $1 RETURNING id, name, email, role",
    [email],
  );
  if (!rows.length) {
    console.log(`Пользователь с email ${email} не найден. Сначала зарегистрируйте его в приложении.`);
  } else {
    const { id, name, email: mail, role } = rows[0];
    console.log(`Готово: ${name} <${mail}> (id=${id}) теперь имеет роль "${role}". Перелогиньтесь в приложении.`);
  }
} finally {
  await pool.end();
}
