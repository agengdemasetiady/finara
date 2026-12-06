'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Lock, Plus, Trash } from '@phosphor-icons/react';
import { useToast } from '@/components/ui/ToastProvider';
import {
  AVAILABLE_COLORS,
  AVAILABLE_ICONS,
  CategoryIconChip,
  renderPhosphorIcon,
} from '@/components/ui/CategoryIcon';
import { getFinaraStore, subscribeFinaraStore, updateFinaraStore } from './AppShell';
import type { JenisTrx, Kategori } from '@/lib/types/database';

export function KategoriClient({ categories }: { categories: Kategori[] }) {
  const { showToast } = useToast();
  const [storeTick, setStoreTick] = useState(0);
  const [tab, setTab] = useState<JenisTrx>('PENGELUARAN');
  const [nama, setNama] = useState('');
  const [ikon, setIkon] = useState('ForkKnife');
  const [warna, setWarna] = useState('#0B5C46');

  useEffect(() => {
    return subscribeFinaraStore(() => setStoreTick((t) => t + 1));
  }, []);

  const effectiveCategories = useMemo(() => {
    void storeTick;
    const store = getFinaraStore().categories;
    const deletedSet = new Set(store.deletedIds);
    const base = categories.filter((c) => !deletedSet.has(c.id));
    const baseIds = new Set(base.map((c) => c.id));
    const extra = store.added.filter((c) => !baseIds.has(c.id) && !deletedSet.has(c.id));
    return [...base, ...extra].sort((a, b) => {
      if (a.is_bawaan !== b.is_bawaan) return a.is_bawaan ? -1 : 1;
      return a.nama.localeCompare(b.nama);
    });
  }, [categories, storeTick]);

  const filtered = effectiveCategories.filter((c) => c.jenis === tab);

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (nama.trim().length < 2) {
      showToast('Nama kategori minimal 2 karakter.', 'error');
      return;
    }

    const cleanNama = nama.trim();
    const tempId = `temp-${Date.now()}`;
    const optimisticKat: Kategori = {
      id: tempId,
      nama: cleanNama,
      jenis: tab,
      ikon,
      warna,
      profil_target: 'semua',
      is_bawaan: false,
      id_pengguna: 'temp',
    };

    updateFinaraStore((store) => {
      store.categories.added.push(optimisticKat);
    });

    setNama('');
    showToast('Kategori berhasil ditambahkan.', 'success');

    void fetch('/api/quick-actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        action: 'create_category',
        payload: {
          nama: cleanNama,
          jenis: optimisticKat.jenis,
          ikon: optimisticKat.ikon,
          warna: optimisticKat.warna,
        },
      }),
    })
      .then((r) => r.json())
      .then((res) => {
        if (!res.ok) {
          updateFinaraStore((store) => {
            store.categories.added = store.categories.added.filter((c) => c.id !== tempId);
          });
          showToast(res.message || 'Gagal menambahkan kategori.', 'error');
          return;
        }
        if (res.category) {
          updateFinaraStore((store) => {
            store.categories.added = store.categories.added.map((c) =>
              c.id === tempId ? res.category : c
            );
          });
        }
      })
      .catch(() => {
        updateFinaraStore((store) => {
          store.categories.added = store.categories.added.filter((c) => c.id !== tempId);
        });
        showToast('Gagal menambahkan kategori.', 'error');
      });
  }

  function handleDelete(id: string) {
    if (id.startsWith('temp-')) return;

    updateFinaraStore((store) => {
      store.categories.added = store.categories.added.filter((c) => c.id !== id);
      if (!store.categories.deletedIds.includes(id)) {
        store.categories.deletedIds.push(id);
      }
    });
    showToast('Kategori dihapus.', 'success');

    void fetch('/api/quick-actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({ action: 'delete_category', id }),
    })
      .then((r) => r.json())
      .then((res) => {
        if (!res.ok) {
          updateFinaraStore((store) => {
            store.categories.deletedIds = store.categories.deletedIds.filter((item) => item !== id);
          });
          showToast(res.message || 'Gagal menghapus kategori.', 'error');
        }
      })
      .catch(() => {
        updateFinaraStore((store) => {
          store.categories.deletedIds = store.categories.deletedIds.filter((item) => item !== id);
        });
        showToast('Gagal menghapus kategori.', 'error');
      });
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Segmented Tabs */}
      <div
        className="inline-flex p-1 rounded-full self-start"
        style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
      >
        {(['PENGELUARAN', 'PEMASUKAN'] as const).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setTab(item)}
            className="px-4 py-2 rounded-full text-xs sm:text-sm font-semibold cursor-pointer"
            style={{
              backgroundColor: tab === item ? 'var(--primary)' : 'transparent',
              color: tab === item ? 'var(--on-primary)' : 'var(--muted)',
            }}
          >
            {item === 'PENGELUARAN' ? 'Pengeluaran' : 'Pemasukan'}
          </button>
        ))}
      </div>

      {/* Form Tambah Kategori Kustom */}
      <form onSubmit={handleAdd} className="fn-card p-5 flex flex-col gap-4">
        <h2 className="fn-display text-base font-semibold">
          Tambah kategori {tab === 'PENGELUARAN' ? 'pengeluaran' : 'pemasukan'} pribadi
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--muted)' }}>
              Nama kategori
            </label>
            <input
              type="text"
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              placeholder="Contoh: Kopi & Nongkrong"
              className="fn-input"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--muted)' }}>
              Warna
            </label>
            <div className="flex flex-wrap gap-2 pt-1">
              {AVAILABLE_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setWarna(hex)}
                  aria-label={`Pilih warna ${hex}`}
                  className="w-8 h-8 rounded-full border-2 transition-transform cursor-pointer"
                  style={{
                    backgroundColor: hex,
                    borderColor: warna === hex ? 'var(--ink)' : 'transparent',
                    transform: warna === hex ? 'scale(1.12)' : 'scale(1)',
                  }}
                />
              ))}
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--muted)' }}>
            Pilih ikon
          </label>
          <div className="grid grid-cols-6 sm:grid-cols-13 gap-2">
            {AVAILABLE_ICONS.map((ic) => {
              const active = ikon === ic.name;
              return (
                <button
                  key={ic.name}
                  type="button"
                  onClick={() => setIkon(ic.name)}
                  title={ic.label}
                  className="h-10 rounded-xl border inline-flex items-center justify-center cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--primary-soft)' : 'var(--bg)',
                    borderColor: active ? 'var(--primary)' : 'var(--border)',
                    color: active ? 'var(--primary)' : 'var(--ink)',
                  }}
                >
                  {renderPhosphorIcon(ic.name, 20)}
                </button>
              );
            })}
          </div>
        </div>

        <button type="submit" className="fn-btn fn-btn-primary self-start active:scale-95 transition-transform">
          <Plus size={18} weight="bold" />
          <span>Tambah kategori</span>
        </button>
      </form>

      {/* Daftar Kategori */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {filtered.map((kat) => {
          const isTemp = kat.id.startsWith('temp-');
          return (
            <div key={kat.id} className="fn-card p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <CategoryIconChip ikon={kat.ikon} warna={kat.warna} size={40} />
                <div className="min-w-0">
                  <p className="font-semibold text-sm truncate">{kat.nama}</p>
                  <p className="text-xs" style={{ color: 'var(--muted)' }}>
                    {kat.is_bawaan ? 'Kategori bawaan' : 'Kategori pribadi'}
                  </p>
                </div>
              </div>

              {kat.is_bawaan ? (
                <span title="Kategori bawaan tidak dapat dihapus" style={{ color: 'var(--muted)' }}>
                  <Lock size={16} />
                </span>
              ) : (
                <button
                  type="button"
                  disabled={isTemp}
                  onClick={() => handleDelete(kat.id)}
                  aria-label={`Hapus kategori ${kat.nama}`}
                  className="p-2 rounded-xl border hover:opacity-80 cursor-pointer disabled:opacity-40"
                  style={{ borderColor: 'var(--border)', color: 'var(--danger)' }}
                >
                  <Trash size={16} />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}