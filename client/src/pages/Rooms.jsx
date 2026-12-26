import { useEffect, useState } from 'react';
import api from '../api.js';

export default function Rooms() {
  const [rooms, setRooms] = useState([]);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState({ date: '', timeStart: '', timeEnd: '', comment: '' });
  const [msg, setMsg] = useState('');
  const [fields, setFields] = useState({});

  useEffect(() => {
    api.get('/rooms')
      .then((res) => setRooms(res.data.data))
      .catch(() => setError('Не удалось загрузить комнаты — сервер запущен?'));
  }, []);

  const book = async (e) => {
    e.preventDefault();
    setMsg('');
    setFields({});
    try {
      await api.post('/bookings', {
        roomId: selected,
        startAt: new Date(`${form.date}T${form.timeStart}:00`).toISOString(),
        endAt: new Date(`${form.date}T${form.timeEnd}:00`).toISOString(),
        comment: form.comment,
      });
      setMsg('Бронь создана!');
      setForm({ date: '', timeStart: '', timeEnd: '', comment: '' });
    } catch (err) {
      const data = err.response?.data?.error;
      setMsg(data?.message || 'Не удалось забронировать');
      setFields(data?.fields || {});
    }
  };

  const room = rooms.find((r) => r.id === selected);

  return (
    <>
      {error && <p style={{ color: 'crimson' }}>{error}</p>}
      <ul style={{ paddingLeft: 20 }}>
        {rooms.map((r) => (
          <li key={r.id} style={{ marginBottom: 8 }}>
            <b>{r.name}</b> — вместимость {r.capacity}
            {' '}
            <button
              onClick={() => { setSelected(r.id); setMsg(''); setFields({}); }}
              disabled={!localStorage.getItem('token')}
            >
              Забронировать
            </button>
          </li>
        ))}
      </ul>
      {!localStorage.getItem('token') && (
        <p style={{ fontSize: 14, color: '#666' }}>
          Чтобы бронировать, войдите в аккаунт.
        </p>
      )}

      {room && (
        <form onSubmit={book} style={formStyle}>
          <h3>Бронь: {room.name}</h3>
          {msg && <p style={{ color: msg === 'Бронь создана!' ? 'green' : 'crimson' }}>{msg}</p>}
          <input type="date" required value={form.date}
            onChange={(e) => setForm({ ...form, date: e.target.value })} />
          {fields.startAt && <span style={{ color: 'crimson', fontSize: 13 }}>{fields.startAt}</span>}
          <label style={{ fontSize: 14 }}>Начало:</label>
          <input type="time" required value={form.timeStart}
            onChange={(e) => setForm({ ...form, timeStart: e.target.value })} />
          <label style={{ fontSize: 14 }}>Окончание:</label>
          <input type="time" required value={form.timeEnd}
            onChange={(e) => setForm({ ...form, timeEnd: e.target.value })} />
          {fields.endAt && <span style={{ color: 'crimson', fontSize: 13 }}>{fields.endAt}</span>}
          <input placeholder="Комментарий (необязательно)" value={form.comment}
            onChange={(e) => setForm({ ...form, comment: e.target.value })} />
          <button disabled={!form.date || !form.timeStart || !form.timeEnd}>Забронировать</button>
        </form>
      )}
    </>
  );
}

const formStyle = {
  display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 320, marginTop: 16,
};
