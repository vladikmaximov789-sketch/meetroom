import { useEffect, useState } from 'react';
import api from '../api.js';

export default function Admin() {
  const [rooms, setRooms] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [form, setForm] = useState({ name: '', capacity: 4 });
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const load = () => {
    Promise.all([api.get('/rooms'), api.get('/bookings?perPage=20')])
      .then(([r, b]) => {
        setRooms(r.data.data);
        setBookings(b.data.data);
      })
      .catch(() => setError('Не удалось загрузить данные'));
  };

  useEffect(load, []);

  const addRoom = async (e) => {
    e.preventDefault();
    setMsg('');
    setError('');
    try {
      await api.post('/rooms', {
        name: form.name,
        capacity: Number(form.capacity),
      });
      setMsg(`Комната «${form.name}» добавлена`);
      setForm({ name: '', capacity: 4 });
      load();
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Не удалось создать комнату');
    }
  };

  return (
    <div>
      <h2>Админ-панель</h2>
      {msg && <p style={{ color: 'green' }}>{msg}</p>}
      {error && <p style={{ color: 'crimson' }}>{error}</p>}

      <h3>Добавить комнату</h3>
      <form onSubmit={addRoom} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
        <input
          placeholder="Название"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          required
        />
        <input
          type="number" min="1"
          placeholder="Вместимость"
          value={form.capacity}
          onChange={(e) => setForm({ ...form, capacity: e.target.value })}
          required
        />
        <button type="submit">Добавить</button>
      </form>

      <h3>Комнаты ({rooms.length})</h3>
      <ul style={{ paddingLeft: 20 }}>
        {rooms.map((r) => (
          <li key={r.id}>{r.name} — вместимость {r.capacity}</li>
        ))}
      </ul>

      <h3>Все брони</h3>
      {bookings.length === 0 && <p style={{ color: '#666' }}>Броней пока нет.</p>}
      <ul style={{ paddingLeft: 20 }}>
        {bookings.map((b) => (
          <li key={b.id} style={{ marginBottom: 8 }}>
            <b>{b.room?.name || b.room_name}</b>
            {' — '}
            {new Date(b.startAt).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}
            {' — '}
            {b.user?.name || `пользователь #${b.user_id || b.userId}`}
          </li>
        ))}
      </ul>
    </div>
  );
}
