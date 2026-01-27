const envBaseUrl = import.meta.env.VITE_API_BASE_URL;

const inferredBaseUrl = (() => {
  if (typeof window === 'undefined') return 'http://localhost:3000';

  const { protocol, hostname, port, origin } = window.location;

  // When the frontend is served from a different port (e.g. Vite on 5173/4173),
  // assume the API is on the backend's default port.
  if (port && port !== '3000') return `${protocol}//${hostname}:3000`;

  return origin;
})();

const withApiPrefix = (base) => {
  if (!base) return base;
  const normalized = base.replace(/\/$/, '');
  if (normalized.endsWith('/api')) return normalized;
  return `${normalized}/api`;
};

const API_BASE_URL = withApiPrefix(envBaseUrl || inferredBaseUrl);

export default API_BASE_URL;
