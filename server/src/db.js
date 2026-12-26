import pg from 'pg';
import { config } from './config.js';

export function createPool(uri) {
  return new pg.Pool({ connectionString: uri });
}

export const pool = createPool(config.pgUri);

export function query(text, params) {
  return pool.query(text, params);
}
