import { useEffect, useState } from 'react';
import api from '../api.js';

export default function MyBookings() {
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  const load = () => {
    api.get('/bookings/mine')
      .then((res) => setItems(res.data.data))
      .catch(() => setError('Не удалось загрузить брони — сервер запущен?'));
  };

  useEffect(load, []);

  const cancel = async (id) => {
    setMsg('');
    setError('');
    try {
      await api.delete(`/bookings/${id}`);
      setMsg('Бронь отменена');
      load();
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Не удалось отменить бронь');
    }
  };

  return (
    <div>
      <h2>Мои брони</h2>
      {msg && <p style={{ color: 'green' }}>{msg}</p>}
      {error && <p style={{ color: 'crimson' }}>{error}</p>}
      {items.length === 0 && !error && <p style={{ color: '#666' }}>Пока нет ни одной брони.</p>}
      <ul style={{ paddingLeft: 20 }}>
        {items.map((b) => (
          <li key={b.id} style={{ marginBottom: 8 }}>
            <b>{b.room?.name || `Комната #${b.roomId}`}</b>
            {' — '}
            {new Date(b.startAt).toLocaleString('ru-RU', {
              day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit',
            })}
            {' — '}
            {new Date(b.endAt).toLocaleTimeString('ru-RU', {
              hour: '2-digit', minute: '2-digit',
            })}
            {' '}
            <button onClick={() => cancel(b.id)}>Отменить</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
