import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentUserAkun } from '@/lib/supabase/server';
import { hitungProgresAnggaran } from '@/lib/domain/anggaran';
import { getNamaBulan } from '@/lib/format';
import { AnggaranClient } from '@/components/app/AnggaranClient';

export const metadata: Metadata = {
  title: 'Anggaran',
};

function AnggaranSkeleton() {
  return (
    <div className="flex flex-col gap-4 animate-pulse">
      <div className="fn-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-3.5 w-32 rounded" style={{ backgroundColor: 'var(--border)' }} />
          <div className="h-7 w-48 rounded-xl" style={{ backgroundColor: 'var(--border)' }} />
        </div>
        <div className="h-10 w-36 rounded-full" style={{ backgroundColor: 'var(--primary-soft)' }} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="fn-card p-5 flex flex-col gap-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className="w-10 h-10 rounded-2xl shrink-0"
                  style={{ backgroundColor: 'var(--primary-soft)' }}
                />
                <div className="space-y-1.5">
                  <div className="h-4 w-28 rounded" style={{ backgroundColor: 'var(--border)' }} />
                  <div className="h-3 w-20 rounded" style={{ backgroundColor: 'var(--bg)' }} />
                </div>
              </div>
              <div className="h-6 w-14 rounded-full" style={{ backgroundColor: 'var(--bg)' }} />
            </div>
            <div className="h-2.5 w-full rounded-full" style={{ backgroundColor: 'var(--primary-soft)' }} />
            <div className="flex justify-between">
              <div className="h-3 w-24 rounded" style={{ backgroundColor: 'var(--border)' }} />
              <div className="h-3 w-24 rounded" style={{ backgroundColor: 'var(--border)' }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

async function AnggaranDataSection({
  bulan,
  tahun,
}: {
  bulan: number;
  tahun: number;
}) {
  const { supabase, user, akun } = await getCurrentUserAkun();
  if (!user) redirect('/masuk');
  if (akun?.peran === 'admin') redirect('/admin');

  const profil = akun?.profil || 'kos';
  const startDate = `${tahun}-${String(bulan).padStart(2, '0')}-01`;
  const endDate =
    bulan === 12 ? `${tahun + 1}-01-01` : `${tahun}-${String(bulan + 1).padStart(2, '0')}-01`;

  const [{ data: anggaranList }, { data: transaksiList }, { data: kategoriList }] = await Promise.all([
    supabase
      .from('anggaran')
      .select('id, id_kategori, batas_jumlah')
      .eq('id_pengguna', user.id)
      .eq('bulan', bulan)
      .eq('tahun', tahun),
    supabase
      .from('transaksi')
      .select('id_kategori, jumlah, jenis')
      .eq('id_pengguna', user.id)
      .eq('jenis', 'PENGELUARAN')
      .gte('tanggal', startDate)
      .lt('tanggal', endDate),
    supabase
      .from('kategori')
      .select('id, nama, jenis, ikon, warna')
      .eq('jenis', 'PENGELUARAN')
      .or(`and(is_bawaan.eq.true,profil_target.in.(semua,${profil})),id_pengguna.eq.${user.id}`)
      .order('nama', { ascending: true }),
  ]);

  const kats = kategoriList || [];
  const katMap = new Map(kats.map((k) => [k.id, k]));

  const items = (anggaranList || []).map((a) => {
    const kat = katMap.get(a.id_kategori);
    const trxKat = (transaksiList || []).filter((t) => t.id_kategori === a.id_kategori);
    const prog = hitungProgresAnggaran(a.batas_jumlah, trxKat);
    return {
      id: a.id,
      idKategori: a.id_kategori,
      nama: kat?.nama || 'Kategori',
      ikon: kat?.ikon || 'Wallet',
      warna: kat?.warna || '#0B5C46',
      ...prog,
    };
  });

  return (
    <AnggaranClient
      bulan={bulan}
      tahun={tahun}
      items={items}
      expenseCategories={kats.map((k) => {
        const terpakai = (transaksiList || [])
          .filter((t) => t.id_kategori === k.id)
          .reduce((sum, t) => sum + Math.round(Number(t.jumlah)), 0);
        return {
          id: k.id,
          nama: k.nama,
          ikon: k.ikon || 'Wallet',
          warna: k.warna || '#0B5C46',
          terpakai,
        };
      })}
    />
  );
}

export default async function AnggaranPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const resolvedParams = await searchParams;
  const now = new Date();
  const bulanRaw = Array.isArray(resolvedParams.bulan) ? resolvedParams.bulan[0] : resolvedParams.bulan;
  const tahunRaw = Array.isArray(resolvedParams.tahun) ? resolvedParams.tahun[0] : resolvedParams.tahun;

  const bulan = Math.min(12, Math.max(1, parseInt(bulanRaw || String(now.getMonth() + 1), 10)));
  const tahun = Math.min(2100, Math.max(2020, parseInt(tahunRaw || String(now.getFullYear()), 10)));

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="fn-display text-2xl sm:text-3xl font-semibold">Anggaran per Kategori</h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--muted)' }}>
          Atur batas pengeluaran {getNamaBulan(bulan)} {tahun}. Peringatan aktif otomatis di 80% dan 100%.
        </p>
      </div>

      <Suspense key={`${bulan}-${tahun}`} fallback={<AnggaranSkeleton />}>
        <AnggaranDataSection bulan={bulan} tahun={tahun} />
      </Suspense>
    </div>
  );
}