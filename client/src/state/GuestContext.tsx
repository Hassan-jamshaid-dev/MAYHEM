import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { GuestProfile } from '@mayhem/shared';
import { validateDisplayName } from '@mayhem/shared';
import { getGuest, upsertGuest } from '../lib/api';
import {
  generateLocalGuestId,
  loadGuestId,
  loadGuestName,
  saveGuestId,
  saveGuestName,
} from '../lib/guestStorage';

interface GuestContextValue {
  profile: GuestProfile | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  setDisplayName: (name: string) => Promise<void>;
  applyProfile: (p: GuestProfile) => void;
}

const GuestContext = createContext<GuestContextValue | null>(null);

function offlineProfile(id: string, name: string): GuestProfile {
  const now = new Date().toISOString();
  return {
    id,
    displayName: name,
    coins: 250,
    wins: 0,
    equippedColor: 'color_blue',
    equippedSkin: 'skin_classic',
    equippedTrail: 'trail_none',
    equippedVictory: 'victory_wave',
    unlockedCosmeticIds: [
      'color_blue',
      'color_yellow',
      'color_red',
      'color_green',
      'skin_classic',
      'trail_none',
      'victory_wave',
    ],
    createdAt: now,
    updatedAt: now,
  };
}

export function GuestProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<GuestProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const bootstrap = useCallback(async () => {
    setLoading(true);
    setError(null);
    let id = loadGuestId();
    const name = validateDisplayName(loadGuestName()) || 'Player';
    if (!id) {
      id = generateLocalGuestId();
      saveGuestId(id);
    }
    saveGuestName(name);

    try {
      const remote = await upsertGuest({ id, displayName: name });
      saveGuestId(remote.id);
      saveGuestName(remote.displayName);
      setProfile(remote);
    } catch {
      try {
        const existing = id ? await getGuest(id) : null;
        if (existing) {
          setProfile(existing);
        } else {
          setProfile(offlineProfile(id!, name));
        }
      } catch {
        setProfile(offlineProfile(id!, name));
        setError('Playing offline — server unreachable');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  const setDisplayName = useCallback(async (name: string) => {
    const valid = validateDisplayName(name);
    if (!valid) throw new Error('Name must be 2–16 letters, numbers, or spaces');
    saveGuestName(valid);
    const id = profile?.id || loadGuestId() || generateLocalGuestId();
    saveGuestId(id);
    try {
      const remote = await upsertGuest({ id, displayName: valid });
      setProfile(remote);
    } catch {
      setProfile((prev) =>
        prev
          ? { ...prev, displayName: valid }
          : offlineProfile(id, valid)
      );
    }
  }, [profile?.id]);

  const applyProfile = useCallback((p: GuestProfile) => {
    setProfile(p);
    saveGuestId(p.id);
    saveGuestName(p.displayName);
  }, []);

  const value = useMemo(
    () => ({
      profile,
      loading,
      error,
      refresh: bootstrap,
      setDisplayName,
      applyProfile,
    }),
    [profile, loading, error, bootstrap, setDisplayName, applyProfile]
  );

  return <GuestContext.Provider value={value}>{children}</GuestContext.Provider>;
}

export function useGuest() {
  const ctx = useContext(GuestContext);
  if (!ctx) throw new Error('useGuest must be used within GuestProvider');
  return ctx;
}
