'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  PiggyBank,
  Plus,
  Trash,
  ClockCounterClockwise,
  X,
} from '@phosphor-icons/react';
import { useToast } from '@/components/ui/ToastProvider';
import { formatAngka, formatRupiah, formatTanggal, getTodayISO } from '@/lib/format';
import { getFinaraStore, subscribeFinaraStore, updateFinaraStore } from './AppShell';

export interface TargetTabunganView {
  id: string;
  nama: string;
  targetJumlah: number;
  tanggal: string | null;
  terkumpul: number;
  kurang: number;
  persentase: number;
  tercapai: boolean;
  setoran: Array<{ id: string; jumlah: number; tanggal: string }>;
}

export function TabunganClient({ targets }: { targets: TargetTabunganView[] }) {
  const { showToast } = useToast();
  const [storeTick, setStoreTick] = useState(0);
  const [removingIds, setRemovingIds] = useState<Record<string, boolean>>({});

  const [nama, setNama] = useState('');
  const [targetDigits, setTargetDigits] = useState('');
  const [tenggat, setTenggat] = useState('');

  const [depositTarget, setDepositTarget] = useState<TargetTabunganView | null>(null);
  const [depositDigits, setDepositDigits] = useState('');
  const [depositDate, setDepositDate] = useState(getTodayISO());

  const [historyTarget, setHistoryTarget] = useState<TargetTabunganView | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    return subscribeFinaraStore(() => setStoreTick((t) => t + 1));
  }, []);

  const effectiveTargets = useMemo(() => {
    void storeTick;
    const store = getFinaraStore().savings;
    const deletedSet = new Set(store.deletedIds);
    const base = targets.filter((t) => !deletedSet.has(t.id));
    const baseIds = new Set(base.map((t) => t.id));
    const extra = store.added.filter((t) => !baseIds.has(t.id) && !deletedSet.has(t.id));

    return [...base, ...extra].map((item) => {
      const extraDeposits = store.deposits[item.id] || [];
      if (extraDeposits.length === 0) return item;

      const existingIds = new Set(item.setoran.map((s) => s.id));
      const newDeposits = extraDeposits.filter((d) => !existingIds.has(d.id));
      if (newDeposits.length === 0) return item;

      const setoran = [...newDeposits, ...item.setoran];
      const terkumpul = setoran.reduce((sum, s) => sum + Math.round(Number(s.jumlah)), 0);
      const kurang = Math.max(0, item.targetJumlah - terkumpul);
      const persentase =
        item.targetJumlah > 0
          ? Math.min(100, Math.round((terkumpul / item.targetJumlah) * 100))
          : 0;
      const tercapai = terkumpul >= item.targetJumlah;
      return { ...item, terkumpul, kurang, persentase, tercapai, setoran };
    });
  }, [targets, storeTick]);

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();

    const targetJumlah = parseInt(targetDigits || '0', 10);
    if (nama.trim().length < 2) {
      showToast('Nama target minimal 2 karakter.', 'error');
      return;
    }
    if (targetJumlah <= 0) {
      showToast('Nominal target harus lebih dari 0.', 'error');
      return;
    }

    const namaTrim = nama.trim();
    const tanggalVal = tenggat || null;
    const tempId = `temp-${Date.now()}`;

    const optimisticTarget: TargetTabunganView = {
      id: tempId,
      nama: namaTrim,
      targetJumlah,
      tanggal: tanggalVal,
      terkumpul: 0,
      kurang: targetJumlah,
      persentase: 0,
      tercapai: false,
      setoran: [],
    };

    updateFinaraStore((store) => {
      store.savings.added.push(optimisticTarget);
    });

    setNama('');
    setTargetDigits('');
    setTenggat('');
    showToast('Target tabungan dibuat.', 'success');

    void fetch('/api/quick-actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        action: 'create_savings_target',
        payload: {
          nama: namaTrim,
          target_jumlah: targetJumlah,
          tanggal: tanggalVal,
        },
      }),
    })
      .then((r) => r.json())
      .then((res) => {
        if (!res.ok) {
          updateFinaraStore((store) => {
            store.savings.added = store.savings.added.filter((item) => item.id !== tempId);
          });
          showToast(res.message || 'Gagal membuat target tabungan.', 'error');
          return;
        }
        if (res.target?.id) {
          updateFinaraStore((store) => {
            store.savings.added = store.savings.added.map((item) =>
              item.id === tempId ? { ...item, id: res.target.id } : item
            );
          });
        }
      })
      .catch(() => {
        updateFinaraStore((store) => {
          store.savings.added = store.savings.added.filter((item) => item.id !== tempId);
        });
        showToast('Gagal membuat target tabungan.', 'error');
      });
  }

  function handleDeposit(e: React.FormEvent) {
    e.preventDefault();
    if (!depositTarget || depositTarget.id.startsWith('temp-')) return;

    const jumlah = parseInt(depositDigits || '0', 10);
    if (jumlah <= 0) {
      showToast('Nominal setoran harus lebih dari 0.', 'error');
      return;
    }

    const targetId = depositTarget.id;
    const tanggalVal = depositDate;
    const tempDepositId = `temp-${Date.now()}`;

    updateFinaraStore((store) => {
      if (!store.savings.deposits[targetId]) {
        store.savings.deposits[targetId] = [];
      }
      store.savings.deposits[targetId].unshift({
        id: tempDepositId,
        jumlah,
        tanggal: tanggalVal,
      });
    });

    setDepositTarget(null);
    setDepositDigits('');
    showToast('Setoran tabungan dicatat.', 'success');

    void fetch('/api/quick-actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        action: 'deposit_savings',
        payload: {
          id_target: targetId,
          jumlah,
          tanggal: tanggalVal,
        },
      }),
    })
      .then((r) => r.json())
      .then((res) => {
        if (!res.ok) {
          updateFinaraStore((store) => {
            if (store.savings.deposits[targetId]) {
              store.savings.deposits[targetId] = store.savings.deposits[targetId].filter(
                (s) => s.id !== tempDepositId
              );
            }
          });
          showToast(res.message || 'Gagal mencatat setoran.', 'error');
          return;
        }
        if (res.deposit?.id) {
          updateFinaraStore((store) => {
            if (store.savings.deposits[targetId]) {
              store.savings.deposits[targetId] = store.savings.deposits[targetId].map((s) =>
                s.id === tempDepositId ? { ...s, id: res.deposit.id } : s
              );
            }
          });
        }
      })
      .catch(() => {
        updateFinaraStore((store) => {
          if (store.savings.deposits[targetId]) {
            store.savings.deposits[targetId] = store.savings.deposits[targetId].filter(
              (s) => s.id !== tempDepositId
            );
          }
        });
        showToast('Gagal mencatat setoran.', 'error');
      });
  }

  function handleDelete(id: string) {
    if (id.startsWith('temp-')) return;

    setDeletingId(null);
    setRemovingIds((prev) => ({ ...prev, [id]: true }));
    showToast('Target tabungan dihapus.', 'success');

    window.setTimeout(() => {
      updateFinaraStore((store) => {
        store.savings.added = store.savings.added.filter((item) => item.id !== id);
        if (!store.savings.deletedIds.includes(id)) {
          store.savings.deletedIds.push(id);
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
      body: JSON.stringify({ action: 'delete_savings_target', id }),
    })
      .then((r) => r.json())
      .then((res) => {
        if (!res.ok) {
          updateFinaraStore((store) => {
            store.savings.deletedIds = store.savings.deletedIds.filter((item) => item !== id);
          });
          showToast(res.message || 'Gagal menghapus target tabungan.', 'error');
        }
      })
      .catch(() => {
        updateFinaraStore((store) => {
          store.savings.deletedIds = store.savings.deletedIds.filter((item) => item !== id);
        });
        showToast('Gagal menghapus target tabungan.', 'error');
      });
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Form Buat Target Baru */}
      <form onSubmit={handleCreate} className="fn-card p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
        <div>
          <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--muted)' }}>
            Nama tujuan
          </label>
          <input
            type="text"
            value={nama}
            onChange={(e) => setNama(e.target.value)}
            placeholder="Contoh: Sepeda baru"
            className="fn-input"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--muted)' }}>
            Target nominal (Rp)
          </label>
          <input
            type="text"
            inputMode="numeric"
            value={targetDigits ? formatAngka(targetDigits) : ''}
            onChange={(e) => setTargetDigits(e.target.value.replace(/\D/g, '').slice(0, 12))}
            placeholder="Contoh: 2.000.000"
            className="fn-input fn-num"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--muted)' }}>
            Tenggat (opsional)
          </label>
          <input
            type="date"
            value={tenggat}
            onChange={(e) => setTenggat(e.target.value)}
            className="fn-input"
          />
        </div>

        <button
          type="submit"
          className="fn-btn fn-btn-primary w-full active:scale-95 transition-transform"
        >
          <Plus size={18} weight="bold" />
          <span>Buat target</span>
        </button>
      </form>

      {/* Kartu Kantong Tabungan */}
      {effectiveTargets.length === 0 ? (
        <div className="fn-card p-8 text-center">
          <p className="fn-display text-lg font-semibold">Belum ada target tabungan</p>
          <p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>
            Buat target pertamamu di atas dan catat setoran tiap kali menyisihkan uang.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {effectiveTargets.map((t) => {
            const isRemoving = Boolean(removingIds[t.id]);
            const isTemp = t.id.startsWith('temp-');
            return (
              <article
                key={t.id}
                className={`fn-card p-5 flex flex-col justify-between gap-4 transition-all duration-200 ${
                  isRemoving ? 'opacity-0 scale-95 pointer-events-none' : 'opacity-100 scale-100'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-11 h-11 rounded-2xl inline-flex items-center justify-center shrink-0"
                      style={{ backgroundColor: 'var(--primary-soft)', color: 'var(--primary)' }}
                    >
                      <PiggyBank size={24} weight="duotone" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="fn-display text-lg font-semibold truncate">{t.nama}</h2>
                      {t.tanggal && (
                        <p className="text-xs" style={{ color: 'var(--muted)' }}>
                          Tenggat {formatTanggal(t.tanggal)}
                        </p>
                      )}
                    </div>
                  </div>

                  {deletingId === t.id ? (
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
                      onClick={() => setDeletingId(t.id)}
                      aria-label={`Hapus target ${t.nama}`}
                      className="p-2 rounded-xl border hover:opacity-80 active:scale-95 transition-all duration-150 cursor-pointer shrink-0 disabled:opacity-40 disabled:pointer-events-none"
                      style={{ borderColor: 'var(--border)', color: 'var(--danger)' }}
                    >
                      <Trash size={16} />
                    </button>
                  )}
                </div>

                <div>
                  <p className="fn-display text-2xl font-bold fn-num">
                    {formatRupiah(t.terkumpul)}{' '}
                    <span className="text-xs font-normal" style={{ color: 'var(--muted)' }}>
                      dari {formatRupiah(t.targetJumlah)}
                    </span>
                  </p>

                  <div className="h-2.5 rounded-full overflow-hidden mt-2.5" style={{ backgroundColor: 'var(--primary-soft)' }}>
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${t.persentase}%`, backgroundColor: 'var(--primary)' }}
                    />
                  </div>

                  <div className="flex justify-between text-xs mt-1.5" style={{ color: 'var(--muted)' }}>
                    <strong style={{ color: 'var(--ink)' }}>{t.persentase}% terkumpul</strong>
                    <span className="fn-num">
                      {t.tercapai ? 'Target tercapai!' : `Kurang ${formatRupiah(t.kurang)}`}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={isTemp}
                    onClick={() => {
                      if (document.activeElement instanceof HTMLElement) {
                        document.activeElement.blur();
                      }
                      setDepositTarget(t);
                      setDepositDigits('');
                      setDepositDate(getTodayISO());
                    }}
                    className="fn-btn fn-btn-primary flex-1 text-xs py-2.5 active:scale-95 transition-transform disabled:opacity-50 disabled:pointer-events-none"
                  >
                    <Plus size={16} weight="bold" />
                    <span>Setoran</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setHistoryTarget(t)}
                    className="fn-btn fn-btn-ghost text-xs py-2.5 px-3.5 active:scale-95 transition-transform"
                  >
                    <ClockCounterClockwise size={16} />
                    <span>Riwayat ({t.setoran.length})</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal Tambah Setoran */}
      {depositTarget && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(13, 23, 19, 0.55)', backdropFilter: 'blur(4px)' }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setDepositTarget(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-sm rounded-3xl p-6 border shadow-xl"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="fn-display text-lg font-semibold">Setoran: {depositTarget.nama}</h3>
              <button
                type="button"
                onClick={() => setDepositTarget(null)}
                className="w-8 h-8 rounded-full inline-flex items-center justify-center cursor-pointer"
                style={{ backgroundColor: 'var(--bg)' }}
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleDeposit} className="flex flex-col gap-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1">Nominal setoran (Rp)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={depositDigits ? formatAngka(depositDigits) : ''}
                  onChange={(e) => setDepositDigits(e.target.value.replace(/\D/g, '').slice(0, 12))}
                  placeholder="Contoh: 50.000"
                  className="fn-input fn-num font-semibold"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Tanggal</label>
                <input
                  type="date"
                  value={depositDate}
                  onChange={(e) => setDepositDate(e.target.value)}
                  className="fn-input"
                />
              </div>

              <button
                type="submit"
                className="fn-btn fn-btn-primary w-full mt-1 active:scale-95 transition-transform"
              >
                Simpan setoran
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Riwayat Setoran */}
      {historyTarget && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(13, 23, 19, 0.55)', backdropFilter: 'blur(4px)' }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setHistoryTarget(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-3xl p-6 border shadow-xl max-h-[80vh] flex flex-col"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="fn-display text-lg font-semibold">Riwayat: {historyTarget.nama}</h3>
              <button
                type="button"
                onClick={() => setHistoryTarget(null)}
                className="w-8 h-8 rounded-full inline-flex items-center justify-center cursor-pointer"
                style={{ backgroundColor: 'var(--bg)' }}
              >
                <X size={16} />
              </button>
            </div>

            {historyTarget.setoran.length === 0 ? (
              <p className="text-sm py-6 text-center" style={{ color: 'var(--muted)' }}>
                Belum ada setoran untuk target ini.
              </p>
            ) : (
              <ul className="divide-y overflow-y-auto" style={{ borderColor: 'var(--border)' }}>
                {historyTarget.setoran.map((s) => (
                  <li key={s.id} className="py-3 flex items-center justify-between text-sm">
                    <span style={{ color: 'var(--muted)' }}>{formatTanggal(s.tanggal)}</span>
                    <span className="font-semibold fn-num" style={{ color: 'var(--primary)' }}>
                      +{formatRupiah(s.jumlah)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}