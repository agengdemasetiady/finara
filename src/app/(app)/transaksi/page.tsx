import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentUserAkun } from '@/lib/supabase/server';
import { getNamaBulan } from '@/lib/format';
import { TransaksiClient } from '@/components/app/TransaksiClient';

export const metadata: Metadata = {
  title: 'Transaksi',
};

function TransaksiSkeleton() {
  return (
    <div className="flex flex-col gap-4 animate-pulse">
      {/* Strip Ringkasan Pemasukan / Pengeluaran / Selisih */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="fn-card p-4 flex flex-col gap-2"
          >
            <div className="h-3 w-24 rounded" style={{ backgroundColor: 'var(--border)' }} />
            <div className="h-6 w-36 rounded-lg" style={{ backgroundColor: 'var(--border)' }} />
          </div>
        ))}
      </div>

      {/* Bar Pencarian & Filter */}
      <div className="fn-card p-4 flex flex-col sm:flex-row gap-3">
        <div className="h-10 flex-1 rounded-xl" style={{ backgroundColor: 'var(--bg)' }} />
        <div className="flex gap-2">
          <div className="h-10 w-20 rounded-xl" style={{ backgroundColor: 'var(--bg)' }} />
          <div className="h-10 w-24 rounded-xl" style={{ backgroundColor: 'var(--bg)' }} />
        </div>
      </div>

      {/* Daftar Baris Transaksi */}
      <div className="fn-card divide-y overflow-hidden" style={{ borderColor: 'var(--border)' }}>
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div
                className="w-10 h-10 rounded-2xl shrink-0"
                style={{ backgroundColor: 'var(--primary-soft)' }}
              />
              <div className="space-y-2 flex-1 max-w-xs">
                <div className="h-3.5 w-2/3 rounded" style={{ backgroundColor: 'var(--border)' }} />
                <div className="h-3 w-1/2 rounded" style={{ backgroundColor: 'var(--bg)' }} />
              </div>
            </div>
            <div className="h-4 w-24 rounded" style={{ backgroundColor: 'var(--border)' }} />
          </div>
        ))}
      </div>
    </div>
  );
}

async function TransaksiDataSection({
  userId,
  profil,
  bulan,
  tahun,
}: {
  userId: string;
  profil: string;
  bulan: number;
  tahun: number;
}) {
  const { supabase } = await getCurrentUserAkun();

  const startDate = `${tahun}-${String(bulan).padStart(2, '0')}-01`;
  const endDate =
    bulan === 12 ? `${tahun + 1}-01-01` : `${tahun}-${String(bulan + 1).padStart(2, '0')}-01`;

  const [{ data: transaksiList }, { data: kategoriList }] = await Promise.all([
    supabase
      .from('transaksi')
      .select('id, jumlah, jenis, tanggal, catatan, id_kategori')
      .eq('id_pengguna', userId)
      .gte('tanggal', startDate)
      .lt('tanggal', endDate)
      .order('tanggal', { ascending: false })
      .order('dibuat_pada', { ascending: false }),
    supabase
      .from('kategori')
      .select('id, nama, jenis, ikon, warna')
      .or(`and(is_bawaan.eq.true,profil_target.in.(semua,${profil})),id_pengguna.eq.${userId}`)
      .order('nama', { ascending: true }),
  ]);

  return (
    <TransaksiClient
      transactions={(transaksiList || []).map((t) => ({
        ...t,
        jumlah: Number(t.jumlah),
      }))}
      categories={kategoriList || []}
    />
  );
}

export default async function TransaksiPage({
  searchParams,
}: {
  searchParams: Promise<{ bulan?: string; tahun?: string }>;
}) {
  const { user, akun } = await getCurrentUserAkun();
  if (!user) redirect('/masuk');
  if (akun?.peran === 'admin') redirect('/admin');

  const resolvedParams = await searchParams;
  const now = new Date();
  const bulan = Math.min(12, Math.max(1, parseInt(resolvedParams.bulan || String(now.getMonth() + 1), 10)));
  const tahun = Math.min(2100, Math.max(2020, parseInt(resolvedParams.tahun || String(now.getFullYear()), 10)));
  const profil = akun?.profil || 'kos';

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="fn-display text-2xl sm:text-3xl font-semibold">Riwayat Transaksi</h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--muted)' }}>
          Catatan pemasukan dan pengeluaran {getNamaBulan(bulan)} {tahun}
        </p>
      </div>

      <Suspense key={`${bulan}-${tahun}`} fallback={<TransaksiSkeleton />}>
        <TransaksiDataSection
          userId={user.id}
          profil={profil}
          bulan={bulan}
          tahun={tahun}
        />
      </Suspense>
    </div>
  );
}