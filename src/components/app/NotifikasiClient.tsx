'use client';

import React, { useEffect, useState } from 'react';
import { Bell, Check, Checks, Trash, Warning } from '@phosphor-icons/react';
import { useToast } from '@/components/ui/ToastProvider';
import { formatTanggal } from '@/lib/format';
import type { Notifikasi } from '@/lib/types/database';

declare global {
  interface Window {
    __finaraDirty?: boolean;
    __finaraPendingSyncCount?: number;
  }
}

function trackPendingSync(delta: number) {
  if (typeof window === 'undefined') return;
  const next = Math.max(0, (window.__finaraPendingSyncCount || 0) + delta);
  window.__finaraPendingSyncCount = next;
  if (next === 0) {
    window.dispatchEvent(new CustomEvent('finara:mutation-settled'));
  }
}

export function NotifikasiClient({ items }: { items: Notifikasi[] }) {
  const { showToast } = useToast();
  const [localItems, setLocalItems] = useState<Notifikasi[]>(items);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmClearRead, setConfirmClearRead] = useState(false);

  useEffect(() => {
    setLocalItems(items);
  }, [items]);

  useEffect(() => {
    function onNotifAdded(e: Event) {
      const item = (e as CustomEvent<Notifikasi>).detail;
      if (!item?.id) return;
      setLocalItems((prev) => {
        if (prev.some((n) => n.id === item.id || (item.kunci_unik && n.kunci_unik === item.kunci_unik))) {
          return prev;
        }
        return [item, ...prev];
      });
    }

    function onNotifRead(e: Event) {
      const id = (e as CustomEvent<{ id: string }>).detail?.id;
      if (!id) return;
      setLocalItems((prev) =>
        prev.map((n) => (n.id === id ? { ...n, sudah_dibaca: true } : n))
      );
    }

    function onNotifReadAll() {
      setLocalItems((prev) => prev.map((n) => ({ ...n, sudah_dibaca: true })));
    }

    window.addEventListener('finara:notif-added', onNotifAdded);
    window.addEventListener('finara:notif-read', onNotifRead);
    window.addEventListener('finara:notif-read-all', onNotifReadAll);
    return () => {
      window.removeEventListener('finara:notif-added', onNotifAdded);
      window.removeEventListener('finara:notif-read', onNotifRead);
      window.removeEventListener('finara:notif-read-all', onNotifReadAll);
    };
  }, []);

  const unreadCount = localItems.filter((n) => !n.sudah_dibaca).length;
  const readCount = localItems.length - unreadCount;

  function handleReadOne(notif: Notifikasi) {
    if (notif.sudah_dibaca) return;
    const snapshot = localItems;

    window.__finaraDirty = true;
    trackPendingSync(1);

    setLocalItems((prev) =>
      prev.map((n) => (n.id === notif.id ? { ...n, sudah_dibaca: true } : n))
    );
    window.dispatchEvent(new CustomEvent('finara:notif-read', { detail: { id: notif.id } }));

    void fetch('/api/quick-actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({ action: 'read_notif', id: notif.id }),
    })
      .then((r) => r.json())
      .then((res) => {
        if (!res.ok) {
          setLocalItems(snapshot);
          showToast(res.message || 'Gagal memperbarui notifikasi.', 'error');
        }
      })
      .catch(() => {
        setLocalItems(snapshot);
        showToast('Gagal memperbarui notifikasi.', 'error');
      })
      .finally(() => {
        trackPendingSync(-1);
      });
  }

  function handleReadAll() {
    if (unreadCount === 0) return;
    const snapshot = localItems;

    window.__finaraDirty = true;
    trackPendingSync(1);

    setLocalItems((prev) => prev.map((n) => ({ ...n, sudah_dibaca: true })));
    window.dispatchEvent(new CustomEvent('finara:notif-read-all'));
    showToast('Semua notifikasi ditandai sudah dibaca.', 'success');

    void fetch('/api/quick-actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({ action: 'read_all_notifs' }),
    })
      .then((r) => r.json())
      .then((res) => {
        if (!res.ok) {
          setLocalItems(snapshot);
          showToast(res.message || 'Gagal memperbarui notifikasi.', 'error');
        }
      })
      .catch(() => {
        setLocalItems(snapshot);
        showToast('Gagal memperbarui notifikasi.', 'error');
      })
      .finally(() => {
        trackPendingSync(-1);
      });
  }

  function handleDeleteOne(id: string) {
    const snapshot = localItems;
    window.__finaraDirty = true;
    trackPendingSync(1);

    setConfirmDeleteId(null);
    setLocalItems((prev) => prev.filter((n) => n.id !== id));
    window.dispatchEvent(new CustomEvent('finara:notif-deleted', { detail: { id } }));
    showToast('Notifikasi dihapus.', 'success');

    void fetch('/api/quick-actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({ action: 'delete_notif', id }),
    })
      .then((r) => r.json())
      .then((res) => {
        if (!res.ok) {
          setLocalItems(snapshot);
          showToast(res.message || 'Gagal menghapus notifikasi.', 'error');
        }
      })
      .catch(() => {
        setLocalItems(snapshot);
        showToast('Gagal menghapus notifikasi.', 'error');
      })
      .finally(() => {
        trackPendingSync(-1);
      });
  }

  function handleClearAllRead() {
    if (readCount === 0) return;
    const snapshot = localItems;
    window.__finaraDirty = true;
    trackPendingSync(1);

    setConfirmClearRead(false);
    setLocalItems((prev) => prev.filter((n) => !n.sudah_dibaca));
    window.dispatchEvent(new CustomEvent('finara:notif-cleared-read'));
    showToast('Notifikasi yang sudah dibaca dibersihkan.', 'success');

    void fetch('/api/quick-actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({ action: 'clear_read_notifs' }),
    })
      .then((r) => r.json())
      .then((res) => {
        if (!res.ok) {
          setLocalItems(snapshot);
          showToast(res.message || 'Gagal membersihkan notifikasi.', 'error');
        }
      })
      .catch(() => {
        setLocalItems(snapshot);
        showToast('Gagal membersihkan notifikasi.', 'error');
      })
      .finally(() => {
        trackPendingSync(-1);
      });
  }

  return (
    <div className="flex flex-col gap-4">
      {(unreadCount > 0 || readCount > 0) && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {unreadCount > 0 && (
            <button type="button" onClick={handleReadAll} className="fn-btn fn-btn-ghost text-xs py-2">
              <Checks size={16} weight="bold" />
              <span>Tandai semua dibaca ({unreadCount})</span>
            </button>
          )}

          {readCount > 0 && (
            confirmClearRead ? (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleClearAllRead}
                  className="px-3 py-2 rounded-full text-xs font-semibold text-white cursor-pointer active:scale-95 transition-transform"
                  style={{ backgroundColor: 'var(--danger)' }}
                >
                  Ya, hapus ({readCount})
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearRead(false)}
                  className="px-3 py-2 rounded-full text-xs font-semibold border cursor-pointer active:scale-95 transition-transform"
                  style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
                >
                  Batal
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearRead(true)}
                className="fn-btn fn-btn-ghost text-xs py-2"
                style={{ color: 'var(--danger)' }}
              >
                <Trash size={15} />
                <span>Hapus yang sudah dibaca ({readCount})</span>
              </button>
            )
          )}
        </div>
      )}

      {localItems.length === 0 ? (
        <div className="fn-card p-8 text-center">
          <p className="fn-display text-lg font-semibold">Belum ada notifikasi</p>
          <p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>
            Peringatan anggaran (80% dan 100%) serta pengingat tagihan akan muncul di sini.
          </p>
        </div>
      ) : (
        <div className="fn-card overflow-hidden">
          <ul className="divide-y" style={{ borderColor: 'var(--border)' }}>
            {localItems.map((n) => {
              const isAnggaran = n.jenis === 'PERINGATAN_ANGGARAN';
              return (
                <li
                  key={n.id}
                  onClick={() => handleReadOne(n)}
                  className={`p-4 sm:px-5 flex items-center justify-between gap-3 transition-colors ${
                    n.sudah_dibaca ? 'cursor-default' : 'cursor-pointer'
                  }`}
                  style={{
                    backgroundColor: n.sudah_dibaca ? 'transparent' : 'var(--primary-soft)',
                  }}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span
                      className="p-2.5 rounded-2xl shrink-0 mt-0.5"
                      style={{
                        backgroundColor: isAnggaran ? 'var(--accent-soft)' : 'var(--surface)',
                        color: isAnggaran ? 'var(--accent-strong)' : 'var(--primary)',
                      }}
                    >
                      {isAnggaran ? <Warning size={20} weight="fill" /> : <Bell size={20} weight="fill" />}
                    </span>
                    <div>
                      <p className={`text-sm ${n.sudah_dibaca ? 'font-normal' : 'font-semibold'}`}>
                        {n.pesan}
                      </p>
                      <p className="text-xs mt-0.5" style={{ color: 'var(--muted)' }}>
                        {isAnggaran ? 'Peringatan Anggaran' : 'Pengingat Tagihan'} •{' '}
                        {formatTanggal(n.dibuat_pada)}
                      </p>
                    </div>
                  </div>

                  {!n.sudah_dibaca ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleReadOne(n);
                      }}
                      aria-label="Tandai dibaca"
                      className="p-2 rounded-full border shrink-0 cursor-pointer active:scale-95 transition-transform"
                      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
                    >
                      <Check size={16} weight="bold" style={{ color: 'var(--primary)' }} />
                    </button>
                  ) : confirmDeleteId === n.id ? (
                    <div
                      className="flex items-center gap-1.5 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => handleDeleteOne(n.id)}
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
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmDeleteId(n.id);
                      }}
                      aria-label="Hapus notifikasi"
                      title="Hapus notifikasi"
                      className="p-2 rounded-xl border shrink-0 hover:opacity-80 active:scale-95 transition-all cursor-pointer"
                      style={{ borderColor: 'var(--border)', color: 'var(--danger)' }}
                    >
                      <Trash size={15} />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}