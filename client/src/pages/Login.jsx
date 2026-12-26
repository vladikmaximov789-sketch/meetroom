import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../api.js';

export default function Login() {
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await api.post('/auth/login', form);
      localStorage.setItem('token', res.data.token);
      localStorage.setItem('user', JSON.stringify(res.data.user));
      navigate('/');
      window.location.reload();
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Ошибка входа');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} style={formStyle}>
      <h2>Вход</h2>
      {error && <p style={{ color: 'crimson' }}>{error}</p>}
      <input
        type="email" placeholder="Email" required value={form.email}
        onChange={(e) => setForm({ ...form, email: e.target.value })}
      />
      <input
        type="password" placeholder="Пароль" required value={form.password}
        onChange={(e) => setForm({ ...form, password: e.target.value })}
      />
      <button disabled={busy}>{busy ? 'Входим…' : 'Войти'}</button>
      <p style={{ fontSize: 14 }}>Нет аккаунта? <Link to="/register">Зарегистрируйтесь</Link></p>
    </form>
  );
}

const formStyle = {
  display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 320,
};
