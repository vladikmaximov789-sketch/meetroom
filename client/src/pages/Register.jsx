import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../api.js';

export default function Register() {
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [fields, setFields] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setFields({});
    try {
      const res = await api.post('/auth/register', form);
      localStorage.setItem('token', res.data.token);
      localStorage.setItem('user', JSON.stringify(res.data.user));
      navigate('/');
      window.location.reload();
    } catch (err) {
      const data = err.response?.data?.error;
      setError(data?.message || 'Ошибка регистрации');
      setFields(data?.fields || {});
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} style={formStyle}>
      <h2>Регистрация</h2>
      {error && <p style={{ color: 'crimson' }}>{error}</p>}
      <input
        placeholder="Имя" value={form.name}
        onChange={(e) => setForm({ ...form, name: e.target.value })}
      />
      {fields.name && <span style={{ color: 'crimson', fontSize: 13 }}>{fields.name}</span>}
      <input
        type="email" placeholder="Email" value={form.email}
        onChange={(e) => setForm({ ...form, email: e.target.value })}
      />
      {fields.email && <span style={{ color: 'crimson', fontSize: 13 }}>{fields.email}</span>}
      <input
        type="password" placeholder="Пароль (минимум 8 символов)" value={form.password}
        onChange={(e) => setForm({ ...form, password: e.target.value })}
      />
      {fields.password && <span style={{ color: 'crimson', fontSize: 13 }}>{fields.password}</span>}
      <button disabled={busy}>{busy ? 'Создаём…' : 'Зарегистрироваться'}</button>
      <p style={{ fontSize: 14 }}>Уже есть аккаунт? <Link to="/login">Войти</Link></p>
    </form>
  );
}

const formStyle = {
  display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 320,
};
