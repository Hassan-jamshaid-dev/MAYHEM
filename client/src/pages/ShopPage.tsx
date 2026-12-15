import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { COSMETICS_CATALOG, type CosmeticItem } from '@mayhem/shared';
import ChunkyButton from '../components/ui/ChunkyButton';
import ScreenShell from '../components/ui/ScreenShell';
import { IconCart, IconCoin } from '../components/ui/Icons';
import { useGuest } from '../state/GuestContext';
import { equipCosmetic, getShopCatalog, purchaseCosmetic } from '../lib/api';

const TABS: Array<CosmeticItem['type'] | 'all'> = ['all', 'color', 'skin', 'trail', 'victory'];

export default function ShopPage() {
  const { profile, applyProfile } = useGuest();
  const [items, setItems] = useState<CosmeticItem[]>(COSMETICS_CATALOG);
  const [tab, setTab] = useState<(typeof TABS)[number]>('all');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    getShopCatalog()
      .then((r) => setItems(r.items))
      .catch(() => setItems(COSMETICS_CATALOG));
  }, []);

  const filtered = useMemo(
    () => (tab === 'all' ? items : items.filter((i) => i.type === tab)),
    [items, tab]
  );

  if (!profile) {
    return (
      <ScreenShell confetti={10}>
        <div className="flex flex-1 items-center justify-center">
          <p className="font-display text-xl font-bold text-white text-outline">Loading shop…</p>
        </div>
      </ScreenShell>
    );
  }

  const unlocked = new Set(profile.unlockedCosmeticIds);
  const equipped = new Set([
    profile.equippedColor,
    profile.equippedSkin,
    profile.equippedTrail,
    profile.equippedVictory,
  ]);

  const buy = async (item: CosmeticItem) => {
    setBusy(item.id);
    setMessage('');
    try {
      const next = await purchaseCosmetic(profile.id, item.id);
      applyProfile(next);
      setMessage(`Unlocked ${item.name}!`);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Purchase failed');
    } finally {
      setBusy(null);
    }
  };

  const equip = async (item: CosmeticItem) => {
    setBusy(item.id);
    setMessage('');
    try {
      const next = await equipCosmetic(profile.id, item.id);
      applyProfile(next);
      setMessage(`Equipped ${item.name}`);
    } catch {
      const key =
        item.type === 'color'
          ? 'equippedColor'
          : item.type === 'skin'
            ? 'equippedSkin'
            : item.type === 'trail'
              ? 'equippedTrail'
              : 'equippedVictory';
      applyProfile({ ...profile, [key]: item.id });
      setMessage(`Equipped ${item.name} (local)`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <ScreenShell confetti={22}>
      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-3 py-5 sm:px-4 sm:py-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl border-[3px] border-black bg-mayhem-yellow text-white shadow-chunky-sm sm:h-12 sm:w-12">
              <IconCart size={24} />
            </span>
            <h2 className="font-display text-3xl font-bold text-white text-outline sm:text-4xl">
              Shop
            </h2>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="status-pill flex items-center gap-2 px-3 py-2 font-display font-bold sm:px-4">
              <IconCoin size={22} />
              {profile.coins}
            </div>
            <Link to="/">
              <ChunkyButton variant="white" className="min-h-[44px]">
                ← Home
              </ChunkyButton>
            </Link>
          </div>
        </div>

        <div className="mb-4 flex flex-wrap gap-2">
          {TABS.map((t) => (
            <ChunkyButton
              key={t}
              size="sm"
              className="min-h-[44px] capitalize"
              variant={tab === t ? 'purple' : 'white'}
              onClick={() => setTab(t)}
            >
              {t}
            </ChunkyButton>
          ))}
        </div>

        {message && (
          <p className="mb-3 rounded-xl border-[3px] border-black bg-white px-3 py-2 font-bold text-mayhem-navy shadow-chunky-sm">
            {message}
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => {
            const owned = unlocked.has(item.id);
            const isEquipped = equipped.has(item.id);
            return (
              <div
                key={item.id}
                className="panel-arcade p-4 transition duration-150 active:translate-y-0.5 [@media(hover:hover)_and_(pointer:fine)]:hover:-translate-y-0.5"
              >
                <div className="mb-3 flex h-20 items-center justify-center rounded-2xl border-[3px] border-black/10 bg-gradient-to-b from-mayhem-sky/50 to-mayhem-purple/20">
                  {item.type === 'color' ? (
                    <div
                      className="h-14 w-14 rounded-full border-[3.5px] border-black shadow-chunky-sm"
                      style={{ background: item.preview }}
                    />
                  ) : (
                    <span className="font-display text-lg font-bold uppercase text-mayhem-navy">
                      {item.preview}
                    </span>
                  )}
                </div>
                <div className="font-display text-lg font-bold text-mayhem-navy">{item.name}</div>
                <div className="text-sm font-semibold capitalize text-mayhem-navy/60">
                  {item.type}
                </div>
                <div className="mt-3 flex gap-2">
                  {!owned ? (
                    <ChunkyButton
                      size="sm"
                      variant="yellow"
                      disabled={busy === item.id}
                      onClick={() => void buy(item)}
                    >
                      Buy ${item.price}
                    </ChunkyButton>
                  ) : (
                    <ChunkyButton
                      size="sm"
                      variant={isEquipped ? 'green' : 'blue'}
                      disabled={busy === item.id || isEquipped}
                      onClick={() => void equip(item)}
                    >
                      {isEquipped ? 'Equipped' : 'Equip'}
                    </ChunkyButton>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ScreenShell>
  );
}
