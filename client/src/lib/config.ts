const isDev = import.meta.env.DEV;

export const API_URL =
  import.meta.env.VITE_API_URL?.replace(/\/$/, '') ||
  (isDev ? '' : 'http://localhost:2567');

export const COLYSEUS_URL =
  import.meta.env.VITE_COLYSEUS_URL ||
  (isDev ? `ws://${window.location.hostname}:2567` : 'ws://localhost:2567');

export function apiPath(path: string): string {
  const p = path.startsWith('/') ? path : `/${path}`;
  return `${API_URL}${p}`;
}
