'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash, Warning } from '@phosphor-icons/react';
import { useToast } from '@/components/ui/ToastProvider';
import { CategoryIconChip } from '@/components/ui/CategoryIcon';
import { formatAngka, formatRupiah, getNamaBulan } from '@/lib/format';
import { getFinaraStore, subscribeFinaraStore, updateFinaraStore } from './AppShell';
import type { StatusAnggaran } from '@/lib/domain/anggaran';

export interface AnggaranItemView {
  id: string;
  idKategori: string;
  nama: string;
  ikon: string;
  warna: string;
  batas: number;
  terpakai: number;
  sisa: number;
  persentase: number;
  status: StatusAnggaran;
}

export interface ExpenseCategoryOption {
  id: string;
  nama: string;
  ikon?: string;
  warna?: string;
  terpakai?: number;
}

function hitungProgresLokal(batas: number, terpakai: number) {
  const sisa = batas - terpakai;
  const persentase = batas > 0 ? Math.round((terpakai / batas) * 100) : 0;
  const status: StatusAnggaran =
    persentase >= 100 ? 'terlampaui' : persentase >= 80 ? 'hampir_habis' : 'aman';
  return { batas, terpakai, sisa, persentase, status };
}

export function AnggaranClient({
  bulan,
  tahun,
  items,
  expenseCategories,
}: {
  bulan: number;
  tahun: number;
  items: AnggaranItemView[];
  expenseCategories: ExpenseCategoryOption[];
}) {
  const { showToast } = useToast();
  const [storeTick, setStoreTick] = useState(0);
  const [removingIds, setRemovingIds] = useState<Record<string, boolean>>({});
  const [selectedKat, setSelectedKat] = useState(expenseCategories[0]?.id || '');
  const [batasDigits, setBatasDigits] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    return subscribeFinaraStore(() => setStoreTick((t) => t + 1));
  }, []);

  const effectiveExpenseCats = useMemo(() => {
    void storeTick;
    const catStore = getFinaraStore().categories;
    const deletedSet = new Set(catStore.deletedIds);
    const base = expenseCategories.filter((c) => !deletedSet.has(c.id));
    const baseIds = new Set(base.map((c) => c.id));
    const extra: ExpenseCategoryOption[] = catStore.added
      .filter((c) => c.jenis === 'PENGELUARAN' && !baseIds.has(c.id) && !deletedSet.has(c.id))
      .map((c) => ({
        id: c.id,
        nama: c.nama,
        ikon: c.ikon || 'Wallet',
        warna: c.warna || '#0B5C46',
        terpakai: 0,
      }));
    return [...base, ...extra].sort((a, b) => a.nama.localeCompare(b.nama));
  }, [expenseCategories, storeTick]);

  useEffect(() => {
    if (effectiveExpenseCats.length > 0 && !effectiveExpenseCats.some((c) => c.id === selectedKat)) {
      setSelectedKat(effectiveExpenseCats[0].id);
    }
  }, [effectiveExpenseCats, selectedKat]);

  const periodKey = `${tahun}-${bulan}`;

  const effectiveItems = useMemo(() => {
    void storeTick;
    const store = getFinaraStore();
    const bStore = store.budgets[periodKey];
    const startDate = `${tahun}-${String(bulan).padStart(2, '0')}-01`;
    const endDate =
      bulan === 12 ? `${tahun + 1}-01-01` : `${tahun}-${String(bulan + 1).padStart(2, '0')}-01`;

    const trxDeltaByKat = new Map<string, number>();
    for (const t of store.trx.added) {
      if (t.jenis === 'PENGELUARAN' && t.tanggal >= startDate && t.tanggal < endDate) {
        trxDeltaByKat.set(t.id_kategori, (trxDeltaByKat.get(t.id_kategori) || 0) + Math.round(t.jumlah));
      }
    }
    for (const t of Object.values(store.trx.deleted)) {
      if (t.jenis === 'PENGELUARAN' && t.tanggal >= startDate && t.tanggal < endDate) {
        trxDeltaByKat.set(t.id_kategori, (trxDeltaByKat.get(t.id_kategori) || 0) - Math.round(t.jumlah));
      }
    }
    for (const [id, upd] of Object.entries(store.trx.updated)) {
      const orig = store.trx.originals[id];
      if (orig && orig.jenis === 'PENGELUARAN' && orig.tanggal >= startDate && orig.tanggal < endDate) {
        trxDeltaByKat.set(orig.id_kategori, (trxDeltaByKat.get(orig.id_kategori) || 0) - Math.round(orig.jumlah));
      }
      if (upd.jenis === 'PENGELUARAN' && upd.tanggal >= startDate && upd.tanggal < endDate) {
        trxDeltaByKat.set(upd.id_kategori, (trxDeltaByKat.get(upd.id_kategori) || 0) + Math.round(upd.jumlah));
      }
    }

    const deletedIds = new Set(bStore?.deletedIds || []);
    const deletedKatIds = new Set(bStore?.deletedKatIds || []);
    const upsertedMap = bStore?.upserted || {};

    const mergedMap = new Map<string, AnggaranItemView>();
    for (const item of items) {
      if (deletedIds.has(item.id) || deletedKatIds.has(item.idKategori)) continue;
      const override = upsertedMap[item.idKategori];
      const baseItem = override
        ? { ...item, id: override.id, batas: override.batas }
        : item;
      const terpakai = Math.max(0, baseItem.terpakai + (trxDeltaByKat.get(item.idKategori) || 0));
      mergedMap.set(item.idKategori, {
        ...baseItem,
        ...hitungProgresLokal(baseItem.batas, terpakai),
      });
    }

    for (const [katId, upItem] of Object.entries(upsertedMap)) {
      if (deletedKatIds.has(katId) || mergedMap.has(katId)) continue;
      const terpakai = Math.max(0, upItem.terpakai + (trxDeltaByKat.get(katId) || 0));
      mergedMap.set(katId, {
        ...upItem,
        ...hitungProgresLokal(upItem.batas, terpakai),
      });
    }

    return Array.from(mergedMap.values());
  }, [items, periodKey, bulan, tahun, storeTick]);

  function handleSave(e: React.FormEvent) {
    e.preventDefault();

    const batas = parseInt(batasDigits || '0', 10);
    if (!selectedKat) {
      showToast('Pilih kategori pengeluaran.', 'error');
      return;
    }
    if (batas <= 0) {
      showToast('Batas anggaran harus lebih dari 0.', 'error');
      return;
    }

    const targetKat = selectedKat;
    const cat = effectiveExpenseCats.find((c) => c.id === targetKat);
    const existing = effectiveItems.find((item) => item.idKategori === targetKat);
    const tempId = existing ? existing.id : `temp-${Date.now()}`;
    const terpakaiBase = existing ? existing.terpakai : (cat?.terpakai ?? 0);
    const prog = hitungProgresLokal(batas, terpakaiBase);

    const prevStoreSlice = JSON.parse(
      JSON.stringify(getFinaraStore().budgets[periodKey] || { upserted: {}, deletedIds: [], deletedKatIds: [] })
    );

    const optimisticItem: AnggaranItemView = {
      id: tempId,
      idKategori: targetKat,
      nama: existing?.nama || cat?.nama || 'Kategori',
      ikon: existing?.ikon || cat?.ikon || 'Wallet',
      warna: existing?.warna || cat?.warna || '#0B5C46',
      ...prog,
    };

    updateFinaraStore((store) => {
      if (!store.budgets[periodKey]) {
        store.budgets[periodKey] = { upserted: {}, deletedIds: [], deletedKatIds: [] };
      }
      store.budgets[periodKey].deletedKatIds = store.budgets[periodKey].deletedKatIds.filter(
        (k) => k !== targetKat
      );
      store.budgets[periodKey].upserted[targetKat] = optimisticItem;
    });

    setBatasDigits('');
    showToast('Anggaran tersimpan.', 'success');

    void fetch('/api/quick-actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        action: 'save_budget',
        payload: {
          id_kategori: targetKat,
          bulan,
          tahun,
          batas_jumlah: batas,
        },
      }),
    })
      .then((r) => r.json())
      .then((res) => {
        if (!res.ok) {
          updateFinaraStore((store) => {
            store.budgets[periodKey] = prevStoreSlice;
          });
          showToast(res.message || 'Gagal menyimpan anggaran.', 'error');
          return;
        }
        if (res.budget?.id) {
          updateFinaraStore((store) => {
            if (store.budgets[periodKey]?.upserted[targetKat]) {
              store.budgets[periodKey].upserted[targetKat].id = res.budget.id;
            }
          });
        }
      })
      .catch(() => {
        updateFinaraStore((store) => {
          store.budgets[periodKey] = prevStoreSlice;
        });
        showToast('Gagal menyimpan anggaran.', 'error');
      });
  }

  function handleDelete(item: AnggaranItemView) {
    if (item.id.startsWith('temp-')) return;

    const prevStoreSlice = JSON.parse(
      JSON.stringify(getFinaraStore().budgets[periodKey] || { upserted: {}, deletedIds: [], deletedKatIds: [] })
    );

    setDeletingId(null);
    setRemovingIds((prev) => ({ ...prev, [item.id]: true }));
    showToast('Anggaran dihapus.', 'success');

    window.setTimeout(() => {
      updateFinaraStore((store) => {
        if (!store.budgets[periodKey]) {
          store.budgets[periodKey] = { upserted: {}, deletedIds: [], deletedKatIds: [] };
        }
        if (!store.budgets[periodKey].deletedIds.includes(item.id)) {
          store.budgets[periodKey].deletedIds.push(item.id);
        }
        if (!store.budgets[periodKey].deletedKatIds.includes(item.idKategori)) {
          store.budgets[periodKey].deletedKatIds.push(item.idKategori);
        }
        delete store.budgets[periodKey].upserted[item.idKategori];
      });
      setRemovingIds((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
    }, 150);

    void fetch('/api/quick-actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({ action: 'delete_budget', id: item.id }),
    })
      .then((r) => r.json())
      .then((res) => {
        if (!res.ok) {
          updateFinaraStore((store) => {
            store.budgets[periodKey] = prevStoreSlice;
          });
          showToast(res.message || 'Gagal menghapus anggaran.', 'error');
        }
      })
      .catch(() => {
        updateFinaraStore((store) => {
          store.budgets[periodKey] = prevStoreSlice;
        });
        showToast('Gagal menghapus anggaran.', 'error');
      });
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Form Atur Batas Anggaran */}
      <form onSubmit={handleSave} className="fn-card p-5 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
        <div className="flex-1">
          <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--muted)' }}>
            Kategori pengeluaran
          </label>
          <select
            value={selectedKat}
            onChange={(e) => setSelectedKat(e.target.value)}
            className="fn-input"
          >
            {effectiveExpenseCats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nama}
              </option>
            ))}
          </select>
        </div>

        <div className="flex-1">
          <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--muted)' }}>
            Batas bulanan (Rp)
          </label>
          <input
            type="text"
            inputMode="numeric"
            value={batasDigits ? formatAngka(batasDigits) : ''}
            onChange={(e) => setBatasDigits(e.target.value.replace(/\D/g, '').slice(0, 12))}
            placeholder="Contoh: 500.000"
            className="fn-input fn-num"
          />
        </div>

        <button
          type="submit"
          className="fn-btn fn-btn-primary shrink-0 active:scale-95 transition-transform"
        >
          <Plus size={18} weight="bold" />
          <span>Simpan batas</span>
        </button>
      </form>

      {/* Kartu Anggaran per Kategori */}
      {effectiveItems.length === 0 ? (
        <div className="fn-card p-8 text-center">
          <p className="fn-display text-lg font-semibold">
            Belum ada anggaran untuk {getNamaBulan(bulan)} {tahun}
          </p>
          <p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>
            Pilih kategori di atas dan masukkan batas pengeluaran bulananmu.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {effectiveItems.map((item) => {
            const isRemoving = Boolean(removingIds[item.id]);
            const isTemp = item.id.startsWith('temp-');
            const barColor =
              item.status === 'terlampaui'
                ? 'var(--danger)'
                : item.status === 'hampir_habis'
                  ? 'var(--accent-strong)'
                  : 'var(--primary)';

            return (
              <article
                key={item.idKategori}
                className={`fn-card p-5 flex flex-col gap-3.5 transition-all duration-200 ${
                  isRemoving ? 'opacity-0 scale-95 pointer-events-none' : 'opacity-100 scale-100'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <CategoryIconChip ikon={item.ikon} warna={item.warna} size={40} />
                    <div className="min-w-0">
                      <h2 className="fn-display text-base font-semibold truncate">{item.nama}</h2>
                      <p className="text-xs fn-num" style={{ color: 'var(--muted)' }}>
                        Terpakai {formatRupiah(item.terpakai)} dari {formatRupiah(item.batas)}
                      </p>
                    </div>
                  </div>

                  {deletingId === item.id ? (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleDelete(item)}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer active:scale-95 transition-transform"
                        style={{ backgroundColor: 'var(--danger)' }}
                      >
                        Hapus
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingId(null)}
                        className="px-2 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer active:scale-95 transition-transform"
                        style={{ borderColor: 'var(--border)' }}
                      >
                        Batal
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isTemp}
                      onClick={() => setDeletingId(item.id)}
                      aria-label={`Hapus anggaran ${item.nama}`}
                      className="p-2 rounded-xl border hover:opacity-80 active:scale-95 transition-all duration-150 cursor-pointer shrink-0 disabled:opacity-40 disabled:pointer-events-none"
                      style={{ borderColor: 'var(--border)', color: 'var(--danger)' }}
                    >
                      <Trash size={16} />
                    </button>
                  )}
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1.5 fn-num">
                    <span style={{ color: barColor }}>{item.persentase}% terpakai</span>
                    <span style={{ color: item.sisa < 0 ? 'var(--danger)' : 'var(--muted)' }}>
                      {item.sisa >= 0
                        ? `Sisa ${formatRupiah(item.sisa)}`
                        : `Lebih ${formatRupiah(Math.abs(item.sisa))}`}
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--primary-soft)' }}>
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.min(100, item.persentase)}%`,
                        backgroundColor: barColor,
                      }}
                    />
                  </div>
                </div>

                {item.status !== 'aman' && (
                  <div
                    className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium"
                    style={{
                      backgroundColor:
                        item.status === 'terlampaui'
                          ? 'color-mix(in srgb, var(--danger) 12%, transparent)'
                          : 'var(--accent-soft)',
                      color: item.status === 'terlampaui' ? 'var(--danger)' : 'var(--accent-strong)',
                    }}
                  >
                    <Warning size={16} weight="fill" className="shrink-0" />
                    <span>
                      {item.status === 'terlampaui'
                        ? 'Pengeluaran sudah melewati batas anggaran.'
                        : 'Pengeluaran sudah mencapai 80% dari batas anggaran.'}
                    </span>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}