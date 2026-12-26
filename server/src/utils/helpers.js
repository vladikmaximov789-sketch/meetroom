export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function createError(status, code, message, fields) {
  const err = new Error(message);
  err.statusCode = status;
  err.code = code;
  err.fields = fields;
  return err;
}

export function parsePagination(query, defaults = { page: 1, perPage: 20 }) {
  const page = Math.max(1, parseInt(query.page, 10) || defaults.page);
  const perPage = Math.min(100, Math.max(1, parseInt(query.perPage, 10) || defaults.perPage));
  return { page, perPage, skip: (page - 1) * perPage };
}

export function paginated(data, total, { page, perPage }) {
  return { data, meta: { page, perPage, total } };
}

export function escapeLike(str) {
  return str.replace(/[\\%_]/g, '\\$&');
}

export function publicUser(row) {
  return { id: row.id, name: row.name, email: row.email, role: row.role };
}
