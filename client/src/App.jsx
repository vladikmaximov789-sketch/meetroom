import { Routes, Route, Link, useNavigate } from 'react-router-dom';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import Rooms from './pages/Rooms.jsx';
import MyBookings from './pages/MyBookings.jsx';
import Admin from './pages/Admin.jsx';

export default function App() {
  const token = localStorage.getItem('token');
  const user = JSON.parse(localStorage.getItem('user') || 'null');
  const navigate = useNavigate();

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    navigate('/');
    window.location.reload();
  };

  return (
    <div style={{ maxWidth: 700, margin: '30px auto', fontFamily: 'sans-serif' }}>
      <nav style={{ display: 'flex', gap: 16, alignItems: 'center', marginBottom: 24, flexWrap: 'wrap' }}>
        <Link to="/">Комнаты</Link>
        {token ? (
          <>
            {user?.role === 'admin' && <Link to="/admin">Админ</Link>}
            <span style={{ marginLeft: 'auto', fontSize: 14 }}>
              {user?.name} {user?.role === 'admin' && '(админ)'}
            </span>
            <Link to="/my">Мои брони</Link>
            <button onClick={logout}>Выйти</button>
          </>
        ) : (
          <span style={{ marginLeft: 'auto' }}>
            <Link to="/login">Вход</Link>{' '}·{' '}<Link to="/register">Регистрация</Link>
          </span>
        )}
      </nav>

      <h1>MeetRoom</h1>

      <Routes>
        <Route path="/" element={<Rooms />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/my" element={<MyBookings />} />
        <Route path="/admin" element={<Admin />} />
      </Routes>
    </div>
  );
}
