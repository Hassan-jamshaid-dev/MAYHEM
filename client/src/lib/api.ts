import type { CosmeticItem, DailyChallenge, GuestProfile } from '@mayhem/shared';
import { apiPath } from './config';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(apiPath(path), {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export function upsertGuest(payload: {
  id?: string;
  displayName: string;
}): Promise<GuestProfile> {
  return request('/api/guest', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function getGuest(id: string): Promise<GuestProfile> {
  return request(`/api/guest/${encodeURIComponent(id)}`);
}

export function getShopCatalog(): Promise<{ items: CosmeticItem[] }> {
  return request('/api/shop/catalog');
}

export function purchaseCosmetic(guestId: string, cosmeticId: string): Promise<GuestProfile> {
  return request('/api/shop/purchase', {
    method: 'POST',
    body: JSON.stringify({ guestId, cosmeticId }),
  });
}

export function equipCosmetic(
  guestId: string,
  cosmeticId: string
): Promise<GuestProfile> {
  return request('/api/shop/equip', {
    method: 'POST',
    body: JSON.stringify({ guestId, cosmeticId }),
  });
}

export function getDailyChallenge(): Promise<DailyChallenge> {
  return request('/api/daily');
}

export function healthCheck(): Promise<{ ok: boolean }> {
  return request('/health');
}
