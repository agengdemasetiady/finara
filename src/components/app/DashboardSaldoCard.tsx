'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Eye, EyeSlash } from '@phosphor-icons/react';
import { formatRupiah } from '@/lib/format';
import { getFinaraStore, subscribeFinaraStore } from './AppShell';

interface DashboardSaldoCardProps {
  labelSaldo: string;
  saldo: number;
  pemasukan: number;
  pengeluaran: number;
  bulan: number;
  tahun: number;
  serverTrxIds?: string[];
}

function RollingRupiah({ value }: { value: number }) {
  const target = Math.round(value);
  const [display, setDisplay] = useState<number>(target);
  const currentValRef = useRef<number>(target);

  useEffect(() => {
    const startVal = currentValRef.current;
    if (startVal === target) {
      setDisplay(target);
      return;
    }

    let rafId = 0;
    const duration = 600;
    const startTime = performance.now();

    const step = (now: number) => {
      const progress = Math.min((now - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Math.round(startVal + (target - startVal) * eased);
      currentValRef.current = next;
      setDisplay(next);

      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        currentValRef.current = target;
        setDisplay(target);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [target]);

  return <>{formatRupiah(display)}</>;
}

export function DashboardSaldoCard({
  labelSaldo,
  saldo,
  pemasukan,
  pengeluaran,
  bulan,
  tahun,
  serverTrxIds = [],
}: DashboardSaldoCardProps) {
  const [hidden, setHidden] = useState(false);
  const [storeTick, setStoreTick] = useState(0);

  useEffect(() => {
    try {
      if (localStorage.getItem('finara-hide-saldo') === '1') {
        setHidden(true);
      }
    } catch {
    }
    return subscribeFinaraStore(() => setStoreTick((t) => t + 1));
  }, []);

  function toggleHidden() {
    setHidden((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('finara-hide-saldo', next ? '1' : '0');
      } catch {
      }
      return next;
    });
  }

  const { effectiveSaldo, effectivePemasukan, effectivePengeluaran } = useMemo(() => {
    void storeTick;
    const store = getFinaraStore().trx;
    const serverIdSet = new Set(serverTrxIds);
    const startCurrent = `${tahun}-${String(bulan).padStart(2, '0')}-01`;
    const endCurrent =
      bulan === 12 ? `${tahun + 1}-01-01` : `${tahun}-${String(bulan + 1).padStart(2, '0')}-01`;

    let extraMasuk = 0;
    let extraKeluar = 0;

    for (const item of store.added) {
      if (!serverIdSet.has(item.id) && item.tanggal >= startCurrent && item.tanggal < endCurrent) {
        const amt = Math.round(Number(item.jumlah));
        if (item.jenis === 'PEMASUKAN') extraMasuk += amt;
        else extraKeluar += amt;
      }
    }

    for (const [id, item] of Object.entries(store.deleted)) {
      if (serverIdSet.has(id) && item.tanggal >= startCurrent && item.tanggal < endCurrent) {
        const amt = Math.round(Number(item.jumlah));
        if (item.jenis === 'PEMASUKAN') extraMasuk -= amt;
        else extraKeluar -= amt;
      }
    }

    for (const [id, upd] of Object.entries(store.updated)) {
      if (!serverIdSet.has(id)) continue;
      const orig = store.originals[id];
      if (orig && orig.tanggal >= startCurrent && orig.tanggal < endCurrent) {
        const origAmt = Math.round(Number(orig.jumlah));
        if (orig.jenis === 'PEMASUKAN') extraMasuk -= origAmt;
        else extraKeluar -= origAmt;
      }
      if (upd.tanggal >= startCurrent && upd.tanggal < endCurrent) {
        const updAmt = Math.round(Number(upd.jumlah));
        if (upd.jenis === 'PEMASUKAN') extraMasuk += updAmt;
        else extraKeluar += updAmt;
      }
    }

    return {
      effectivePemasukan: pemasukan + extraMasuk,
      effectivePengeluaran: pengeluaran + extraKeluar,
      effectiveSaldo: saldo + extraMasuk - extraKeluar,
    };
  }, [saldo, pemasukan, pengeluaran, bulan, tahun, serverTrxIds, storeTick]);

  return (
    <section
      aria-labelledby="card-saldo-title"
      className="fn-card p-5 sm:p-6 md:col-span-3 flex flex-col justify-between gap-5"
    >
      <div>
        <p
          id="card-saldo-title"
          className="text-xs font-semibold uppercase tracking-wide"
          style={{ color: 'var(--muted)' }}
        >
          {labelSaldo}
        </p>

        <div className="mt-2 flex items-center justify-between gap-3">
          <p className="fn-display text-3xl sm:text-4xl font-bold fn-num min-w-0 truncate">
            {hidden ? 'Rp ••••••' : <RollingRupiah value={effectiveSaldo} />}
          </p>

          <button
            type="button"
            onClick={toggleHidden}
            aria-label={hidden ? `Tampilkan ${labelSaldo}` : `Sembunyikan ${labelSaldo}`}
            aria-pressed={hidden}
            title={hidden ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
            className="w-9 h-9 sm:w-10 sm:h-10 shrink-0 rounded-full inline-flex items-center justify-center border active:scale-95 transition-all cursor-pointer"
            style={{
              backgroundColor: hidden ? 'var(--primary-soft)' : 'var(--bg)',
              borderColor: hidden ? 'var(--primary)' : 'var(--border)',
              color: hidden ? 'var(--primary)' : 'var(--muted)',
            }}
          >
            {hidden ? <EyeSlash size={18} weight="bold" /> : <Eye size={18} />}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl p-3.5" style={{ backgroundColor: 'var(--bg)' }}>
          <div className="flex items-center gap-1.5 text-xs font-medium" style={{ color: 'var(--muted)' }}>
            <ArrowDownRight size={16} weight="bold" style={{ color: 'var(--primary)' }} />
            <span>Pemasukan</span>
          </div>
          <p className="text-base sm:text-lg font-semibold mt-1 fn-num">
            {hidden ? 'Rp ••••••' : <RollingRupiah value={effectivePemasukan} />}
          </p>
        </div>

        <div className="rounded-2xl p-3.5" style={{ backgroundColor: 'var(--bg)' }}>
          <div className="flex items-center gap-1.5 text-xs font-medium" style={{ color: 'var(--muted)' }}>
            <ArrowUpRight size={16} weight="bold" style={{ color: 'var(--accent-strong)' }} />
            <span>Pengeluaran</span>
          </div>
          <p className="text-base sm:text-lg font-semibold mt-1 fn-num">
            {hidden ? 'Rp ••••••' : <RollingRupiah value={effectivePengeluaran} />}
          </p>
        </div>
      </div>
    </section>
  );
}