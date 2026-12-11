const GUEST_ID_KEY = 'mayhem_guest_id';
const GUEST_NAME_KEY = 'mayhem_guest_name';

export function loadGuestId(): string | null {
  return localStorage.getItem(GUEST_ID_KEY);
}

export function saveGuestId(id: string) {
  localStorage.setItem(GUEST_ID_KEY, id);
}

export function loadGuestName(): string {
  return localStorage.getItem(GUEST_NAME_KEY) || 'Player';
}

export function saveGuestName(name: string) {
  localStorage.setItem(GUEST_NAME_KEY, name);
}

export function generateLocalGuestId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `g_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}
