'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash, ArrowsClockwise } from '@phosphor-icons/react';
import { differenceInCalendarDays, parseISO } from 'date-fns';
import { useToast } from '@/components/ui/ToastProvider';
import { formatAngka, formatRupiah, formatTanggal, getTodayISO } from '@/lib/format';
import { getFinaraStore, subscribeFinaraStore, updateFinaraStore } from './AppShell';

export interface TagihanViewItem {
  id: string;
  nama: string;
  jumlah: number | null;
  tanggal_jatuh_tempo: string;
  berulang: boolean;
  aktif: boolean;
  selisihHari: number;
}

export function TagihanClient({ items }: { items: TagihanViewItem[] }) {
  const { showToast } = useToast();
  const [storeTick, setStoreTick] = useState(0);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [removingIds, setRemovingIds] = useState<Record<string, boolean>>({});

  const [nama, setNama] = useState('');
  const [jumlahDigits, setJumlahDigits] = useState('');
  const [jatuhTempo, setJatuhTempo] = useState('');
  const [berulang, setBerulang] = useState(true);

  useEffect(() => {
    return subscribeFinaraStore(() => setStoreTick((t) => t + 1));
  }, []);

  const effectiveItems = useMemo(() => {
    void storeTick;
    const store = getFinaraStore().bills;
    const deletedSet = new Set(store.deletedIds);
    const base = items
      .filter((t) => !deletedSet.has(t.id))
      .map((t) => (t.id in store.toggled ? { ...t, aktif: store.toggled[t.id] } : t));
    const baseIds = new Set(base.map((t) => t.id));
    const extra = store.added
      .filter((t) => !baseIds.has(t.id) && !deletedSet.has(t.id))
      .map((t) => (t.id in store.toggled ? { ...t, aktif: store.toggled[t.id] } : t));

    return [...base, ...extra].sort((a, b) =>
      a.tanggal_jatuh_tempo.localeCompare(b.tanggal_jatuh_tempo)
    );
  }, [items, storeTick]);

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (nama.trim().length < 2) {
      showToast('Nama tagihan minimal 2 karakter.', 'error');
      return;
    }
    if (!jatuhTempo) {
      showToast('Pilih tanggal jatuh tempo.', 'error');
      return;
    }

    const tempId = `temp-${Date.now()}`;
    const nominal = jumlahDigits ? parseInt(jumlahDigits, 10) : null;
    const cleanNama = nama.trim();
    const selisihHari = differenceInCalendarDays(
      parseISO(jatuhTempo),
      parseISO(getTodayISO())
    );

    const optimisticBill: TagihanViewItem = {
      id: tempId,
      nama: cleanNama,
      jumlah: nominal && nominal > 0 ? nominal : null,
      tanggal_jatuh_tempo: jatuhTempo,
      berulang,
      aktif: true,
      selisihHari,
    };

    updateFinaraStore((store) => {
      store.bills.added.push(optimisticBill);
    });

    setNama('');
    setJumlahDigits('');
    setJatuhTempo('');
    showToast('Pengingat tagihan ditambahkan.', 'success');

    void fetch('/api/quick-actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        action: 'create_bill',
        payload: {
          nama: cleanNama,
          jumlah: nominal,
          tanggal_jatuh_tempo: optimisticBill.tanggal_jatuh_tempo,
          berulang: optimisticBill.berulang,
          aktif: true,
        },
      }),
    })
      .then((r) => r.json())
      .then((res) => {
        if (!res.ok) {
          updateFinaraStore((store) => {
            store.bills.added = store.bills.added.filter((item) => item.id !== tempId);
          });
          showToast(res.message || 'Gagal membuat pengingat tagihan.', 'error');
          return;
        }
        updateFinaraStore((store) => {
          if (res.bill) {
            store.bills.added = store.bills.added.map((item) =>
              item.id === tempId ? { ...res.bill, selisihHari } : item
            );
          }
          if (res.newNotification) {
            const exists = store.notifications.added.some(
              (n) =>
                n.id === res.newNotification.id ||
                (res.newNotification.kunci_unik && n.kunci_unik === res.newNotification.kunci_unik)
            );
            if (!exists) {
              store.notifications.added = [res.newNotification, ...store.notifications.added];
            }
          }
        });
      })
      .catch(() => {
        updateFinaraStore((store) => {
          store.bills.added = store.bills.added.filter((item) => item.id !== tempId);
        });
        showToast('Gagal terhubung ke server.', 'error');
      });
  }

  function handleToggle(id: string, targetAktif: boolean) {
    if (id.startsWith('temp-')) return;
    const prevVal = getFinaraStore().bills.toggled[id];

    updateFinaraStore((store) => {
      store.bills.toggled[id] = targetAktif;
    });
    showToast(targetAktif ? 'Pengingat diaktifkan.' : 'Pengingat dijeda.', 'success');

    void fetch('/api/quick-actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({ action: 'toggle_bill', id, aktif: targetAktif }),
    })
      .then((r) => r.json())
      .then((res) => {
        if (!res.ok) {
          updateFinaraStore((store) => {
            if (prevVal === undefined) delete store.bills.toggled[id];
            else store.bills.toggled[id] = prevVal;
          });
          showToast(res.message, 'error');
        }
      })
      .catch(() => {
        updateFinaraStore((store) => {
          if (prevVal === undefined) delete store.bills.toggled[id];
          else store.bills.toggled[id] = prevVal;
        });
        showToast('Gagal mengubah status tagihan.', 'error');
      });
  }

  function handleDelete(id: string) {
    if (id.startsWith('temp-')) return;

    setConfirmDeleteId(null);
    setRemovingIds((prev) => ({ ...prev, [id]: true }));
    showToast('Pengingat tagihan dihapus.', 'success');

    window.setTimeout(() => {
      updateFinaraStore((store) => {
        store.bills.added = store.bills.added.filter((item) => item.id !== id);
        if (!store.bills.deletedIds.includes(id)) {
          store.bills.deletedIds.push(id);
        }
      });
      setRemovingIds((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }, 150);

    void fetch('/api/quick-actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({ action: 'delete_bill', id }),
    })
      .then((r) => r.json())
      .then((res) => {
        if (!res.ok) {
          updateFinaraStore((store) => {
            store.bills.deletedIds = store.bills.deletedIds.filter((item) => item !== id);
          });
          showToast(res.message, 'error');
        }
      })
      .catch(() => {
        updateFinaraStore((store) => {
          store.bills.deletedIds = store.bills.deletedIds.filter((item) => item !== id);
        });
        showToast('Gagal menghapus pengingat tagihan.', 'error');
      });
  }

  return (
    <div className="flex flex-col gap-5">
      <form onSubmit={handleCreate} className="fn-card p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
        <div>
          <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--muted)' }}>
            Nama tagihan
          </label>
          <input
            type="text"
            value={nama}
            onChange={(e) => setNama(e.target.value)}
            placeholder="Contoh: Bayar Kos"
            className="fn-input"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--muted)' }}>
            Nominal perkiraan (opsional)
          </label>
          <input
            type="text"
            inputMode="numeric"
            value={jumlahDigits ? formatAngka(jumlahDigits) : ''}
            onChange={(e) => setJumlahDigits(e.target.value.replace(/\D/g, '').slice(0, 12))}
            placeholder="Contoh: 750.000"
            className="fn-input fn-num"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--muted)' }}>
            Tanggal jatuh tempo
          </label>
          <input
            type="date"
            value={jatuhTempo}
            onChange={(e) => setJatuhTempo(e.target.value)}
            className="fn-input"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={berulang}
              onChange={(e) => setBerulang(e.target.checked)}
              className="w-4 h-4 accent-[#0B5C46]"
            />
            <span>Bulanan</span>
          </label>

          <button
            type="submit"
            className="fn-btn fn-btn-primary active:scale-95 transition-transform"
          >
            <Plus size={18} weight="bold" />
            <span>Tambah</span>
          </button>
        </div>
      </form>

      {effectiveItems.length === 0 ? (
        <div className="fn-card p-8 text-center">
          <p className="fn-display text-lg font-semibold">Belum ada pengingat tagihan</p>
          <p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>
            Tambahkan jadwal kos, listrik, internet, atau langganan agar tidak terlambat bayar.
          </p>
        </div>
      ) : (
        <div className="fn-card overflow-hidden">
          <ul className="divide-y" style={{ borderColor: 'var(--border)' }}>
            {effectiveItems.map((t) => {
              const isRemoving = Boolean(removingIds[t.id]);
              const isTemp = t.id.startsWith('temp-');
              return (
                <li
                  key={t.id}
                  className={`p-4 sm:px-5 flex items-center justify-between gap-3 flex-wrap transition-all duration-200 ${
                    isRemoving ? 'opacity-0 scale-[0.98] pointer-events-none' : 'scale-100'
                  }`}
                  style={{ opacity: isRemoving ? 0 : t.aktif ? 1 : 0.8 }}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-sm">{t.nama}</p>
                      {t.berulang && (
                        <span
                          className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full"
                          style={{ backgroundColor: 'var(--primary-soft)', color: 'var(--primary)' }}
                        >
                          <ArrowsClockwise size={12} />
                          <span>Bulanan</span>
                        </span>
                      )}
                    </div>
                    <p className="text-xs mt-0.5 fn-num" style={{ color: 'var(--muted)' }}>
                      Jatuh tempo {formatTanggal(t.tanggal_jatuh_tempo)}
                      {t.jumlah ? ` • ${formatRupiah(t.jumlah)}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 sm:gap-2.5">
                    <span
                      className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-md fn-num select-none"
                      style={{
                        backgroundColor: !t.aktif
                          ? 'var(--bg)'
                          : t.selisihHari <= 3
                            ? 'var(--accent-soft)'
                            : 'var(--primary-soft)',
                        color: !t.aktif
                          ? 'var(--muted)'
                          : t.selisihHari <= 3
                            ? 'var(--accent-strong)'
                            : 'var(--primary)',
                      }}
                    >
                      <span>
                        {!t.aktif
                          ? 'Dijeda'
                          : t.selisihHari < 0
                            ? 'Lewat tempo'
                            : t.selisihHari === 0
                              ? 'Hari ini'
                              : `${t.selisihHari} hari lagi`}
                      </span>
                    </span>

                    <button
                      type="button"
                      disabled={isTemp}
                      onClick={() => handleToggle(t.id, !t.aktif)}
                      className="inline-flex items-center justify-center min-w-[82px] px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer active:scale-95 transition-all duration-150 disabled:opacity-50"
                      style={{
                        backgroundColor: t.aktif ? 'var(--surface)' : 'var(--primary-soft)',
                        borderColor: t.aktif ? 'var(--border-strong)' : 'var(--primary)',
                        color: t.aktif ? 'inherit' : 'var(--primary)',
                      }}
                    >
                      <span>{t.aktif ? 'Jeda' : 'Aktifkan'}</span>
                    </button>

                    {confirmDeleteId === t.id ? (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleDelete(t.id)}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer active:scale-95 transition-transform"
                          style={{ backgroundColor: 'var(--danger)' }}
                        >
                          Hapus
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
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
                        onClick={() => setConfirmDeleteId(t.id)}
                        aria-label={`Hapus tagihan ${t.nama}`}
                        className="p-2 rounded-xl border hover:opacity-80 active:scale-95 transition-all duration-150 cursor-pointer disabled:opacity-40"
                        style={{ borderColor: 'var(--border)', color: 'var(--danger)' }}
                      >
                        <Trash size={16} />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}