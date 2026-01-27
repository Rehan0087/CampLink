import API_BASE_URL from '../api/config';

const SERVER_ORIGIN = API_BASE_URL.replace(/\/api\/?$/, '');

export const resolveServerUrl = (value) => {
  if (!value) return null;
  const s = String(value).trim();
  if (!s) return null;
  if (s.startsWith('http://') || s.startsWith('https://')) return s;
  if (s.startsWith('/')) return `${SERVER_ORIGIN}${s}`;
  return `${SERVER_ORIGIN}/${s}`;
};

