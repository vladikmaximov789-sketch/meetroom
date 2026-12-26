import axios from 'axios';

const api = axios.create({ baseURL: '/api' });

// подставляем токен из localStorage, если пользователь вошёл
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export default api;
