import React, { Suspense, cache } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  Lightbulb,
  Plus,
  Receipt,
  PiggyBank,
  Wallet,
} from '@phosphor-icons/react/dist/ssr';
import { subMonths, format, differenceInCalendarDays, parseISO } from 'date-fns';
import { getCurrentUserAkun } from '@/lib/supabase/server';
import { sinkronkanNotifikasiTagihan } from '@/lib/actions/tagihan';
import {
  hitungRingkasan,
  hitungPengeluaranPerKategori,
  hitungPengeluaran7Hari,
  hitungTrenBulanan,
} from '@/lib/domain/ringkasan';
import { hitungProgresAnggaran } from '@/lib/domain/anggaran';
import { hitungProgresTabungan } from '@/lib/domain/tabungan';
import { buatInsight } from '@/lib/domain/insight';
import { formatRupiah, getNamaBulan, getTodayISO, formatTanggal } from '@/lib/format';
import { CategoryIconChip } from '@/components/ui/CategoryIcon';
import { SevenDayChart, MonthlyTrendChart } from '@/components/app/DashboardCharts';
import { DashboardGreeting } from '@/components/app/DashboardGreeting';
import { DashboardSaldoCard } from '@/components/app/DashboardSaldoCard';
import type { ProfilTipe } from '@/lib/types/database';

export const metadata: Metadata = {
  title: 'Beranda',
};

const getDashboardCoreData = cache(async (userId: string, bulan: number, tahun: number) => {
  const { supabase } = await getCurrentUserAkun();

  const startCurrent = `${tahun}-${String(bulan).padStart(2, '0')}-01`;
  const endCurrent =
    bulan === 12 ? `${tahun + 1}-01-01` : `${tahun}-${String(bulan + 1).padStart(2, '0')}-01`;

  const prevAnchor = subMonths(new Date(tahun, bulan - 1, 1), 1);
  const startPrev = format(prevAnchor, 'yyyy-MM-01');
  const sixMonthsStart = format(subMonths(new Date(tahun, bulan - 1, 1), 5), 'yyyy-MM-01');

  const [{ data: trx6Bulan }, { data: kategoriList }, { data: anggaranList }] = await Promise.all([
    supabase
      .from('transaksi')
      .select('id, jumlah, jenis, tanggal, catatan, id_kategori')
      .eq('id_pengguna', userId)
      .gte('tanggal', sixMonthsStart)
      .lt('tanggal', endCurrent)
      .order('tanggal', { ascending: false }),
    supabase
      .from('kategori')
      .select('id, nama, jenis, ikon, warna')
      .or(`is_bawaan.eq.true,id_pengguna.eq.${userId}`),
    supabase
      .from('anggaran')
      .select('id, id_kategori, batas_jumlah')
      .eq('id_pengguna', userId)
      .eq('bulan', bulan)
      .eq('tahun', tahun),
  ]);

  const allTrx = trx6Bulan || [];
  const trxBulanIni = allTrx.filter((t) => t.tanggal >= startCurrent && t.tanggal < endCurrent);
  const trxBulanLalu = allTrx.filter((t) => t.tanggal >= startPrev && t.tanggal < startCurrent);
  const kats = kategoriList || [];

  return {
    allTrx,
    trxBulanIni,
    trxBulanLalu,
    kats,
    anggaranList: anggaranList || [],
  };
});

const getDashboardTagihanData = cache(async (userId: string) => {
  const { supabase } = await getCurrentUserAkun();
  await sinkronkanNotifikasiTagihan();

  const { data: tagihanList } = await supabase
    .from('pengingat_tagihan')
    .select('id, nama, jumlah, tanggal_jatuh_tempo, aktif')
    .eq('id_pengguna', userId)
    .eq('aktif', true)
    .order('tanggal_jatuh_tempo', { ascending: true })
    .limit(3);

  const todayISO = getTodayISO();
  return (tagihanList || []).map((t) => ({
    ...t,
    selisihHari: differenceInCalendarDays(parseISO(t.tanggal_jatuh_tempo), parseISO(todayISO)),
  }));
});

/* ==================== SKELETON KECIL PER BAGIAN DATA ==================== */

function GreetingSkeleton({ subtitle }: { subtitle: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="h-8 w-56 rounded-xl animate-pulse" style={{ backgroundColor: 'var(--border)' }} />
      <p className="text-sm" style={{ color: 'var(--muted)' }}>
        {subtitle}
      </p>
    </div>
  );
}

function SaldoSkeleton() {
  return (
    <div className="fn-card p-5 sm:p-6 md:col-span-3 flex flex-col justify-between gap-4 animate-pulse">
      <div className="space-y-2.5">
        <div className="h-3.5 w-28 rounded-lg" style={{ backgroundColor: 'var(--border)' }} />
        <div className="h-9 w-48 rounded-xl" style={{ backgroundColor: 'var(--border)' }} />
      </div>
      <div className="grid grid-cols-2 gap-3 pt-2">
        <div className="h-14 rounded-2xl" style={{ backgroundColor: 'var(--primary-soft)' }} />
        <div className="h-14 rounded-2xl" style={{ backgroundColor: 'var(--primary-soft)' }} />
      </div>
    </div>
  );
}

function SevenDayDataSkeleton() {
  return (
    <div className="flex flex-col justify-between gap-3 flex-1 animate-pulse">
      <div className="h-4 w-24 rounded-lg self-end -mt-8" style={{ backgroundColor: 'var(--border)' }} />
      <div className="h-36 w-full rounded-2xl mt-2" style={{ backgroundColor: 'var(--primary-soft)' }} />
    </div>
  );
}

function ListRowsSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-3 animate-pulse">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl shrink-0" style={{ backgroundColor: 'var(--border)' }} />
          <div className="flex-1 space-y-1.5">
            <div className="h-3 w-2/3 rounded" style={{ backgroundColor: 'var(--border)' }} />
            <div className="h-2 w-full rounded-full" style={{ backgroundColor: 'var(--primary-soft)' }} />
          </div>
        </div>
      ))}
    </div>
  );
}

function TextLinesSkeleton() {
  return (
    <div className="space-y-2 animate-pulse mt-1">
      <div className="h-3.5 w-full rounded" style={{ backgroundColor: 'var(--border)' }} />
      <div className="h-3.5 w-5/6 rounded" style={{ backgroundColor: 'var(--border)' }} />
      <div className="h-3.5 w-2/3 rounded" style={{ backgroundColor: 'var(--border)' }} />
    </div>
  );
}

function TrendChartSkeleton() {
  return (
    <div
      className="h-52 w-full rounded-2xl animate-pulse"
      style={{ backgroundColor: 'var(--primary-soft)' }}
    />
  );
}

/* ==================== ASYNC DATA SECTIONS ==================== */

async function GreetingSection({ bulan, tahun }: { bulan: number; tahun: number }) {
  const { user, akun } = await getCurrentUserAkun();
  if (!user || !akun) redirect('/masuk');
  if (akun.peran === 'admin') redirect('/admin');

  return (
    <DashboardGreeting
      nama={akun.nama || 'Teman Finara'}
      subtitle={`Ringkasan keuangan ${getNamaBulan(bulan)} ${tahun}`}
    />
  );
}

async function EmptyBannerSection({ bulan, tahun }: { bulan: number; tahun: number }) {
  const { user } = await getCurrentUserAkun();
  if (!user) return null;

  const { trxBulanIni } = await getDashboardCoreData(user.id, bulan, tahun);
  if (trxBulanIni.length > 0) return null;

  return (
    <div
      className="fn-card p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
      style={{ backgroundColor: 'var(--primary-soft)', borderColor: 'var(--border-strong)' }}
    >
      <div>
        <h2 className="fn-display text-lg font-semibold" style={{ color: 'var(--primary)' }}>
          Belum ada catatan di {getNamaBulan(bulan)} {tahun}
        </h2>
        <p className="text-sm mt-1" style={{ color: 'var(--ink)' }}>
          Catat pemasukan atau pengeluaran pertamamu dalam 3 langkah. Gunakan tombol Catat di atas atau tekan tombol N.
        </p>
      </div>
      <Link href="/transaksi" prefetch={true} className="fn-btn fn-btn-primary shrink-0">
        <Plus size={18} weight="bold" />
        <span>Buka Transaksi</span>
      </Link>
    </div>
  );
}

async function SaldoSection({ bulan, tahun }: { bulan: number; tahun: number }) {
  const { user, akun } = await getCurrentUserAkun();
  if (!user) return null;

  const profil = (akun?.profil as ProfilTipe | null) || null;
  const { trxBulanIni } = await getDashboardCoreData(user.id, bulan, tahun);
  const ringkasan = hitungRingkasan(trxBulanIni, profil);

  return (
    <DashboardSaldoCard
      labelSaldo={ringkasan.labelSaldo}
      saldo={ringkasan.saldo}
      pemasukan={ringkasan.pemasukan}
      pengeluaran={ringkasan.pengeluaran}
      bulan={bulan}
      tahun={tahun}
      serverTrxIds={trxBulanIni.map((t) => t.id)}
    />
  );
}

async function SevenDayDataSection({ bulan, tahun }: { bulan: number; tahun: number }) {
  const { user } = await getCurrentUserAkun();
  if (!user) return null;

  const { allTrx } = await getDashboardCoreData(user.id, bulan, tahun);
  const data7Hari = hitungPengeluaran7Hari(allTrx, getTodayISO(), 'PENGELUARAN');
  const total7Hari = data7Hari.reduce((s, d) => s + d.total, 0);

  return (
    <>
      <span className="text-sm font-semibold fn-num self-end -mt-9">
        {formatRupiah(total7Hari)}
      </span>
      <SevenDayChart data={data7Hari} />
    </>
  );
}

async function KategoriBreakdownSection({ bulan, tahun }: { bulan: number; tahun: number }) {
  const { user } = await getCurrentUserAkun();
  if (!user) return null;

  const { trxBulanIni, kats } = await getDashboardCoreData(user.id, bulan, tahun);
  const breakdown = hitungPengeluaranPerKategori(trxBulanIni, kats);

  if (breakdown.length === 0) {
    return (
      <p className="text-sm py-6 text-center" style={{ color: 'var(--muted)' }}>
        Belum ada pengeluaran tercatat pada periode ini.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {breakdown.slice(0, 4).map((item) => (
        <div key={item.idKategori} className="flex items-center gap-3">
          <CategoryIconChip ikon={item.ikon} warna={item.warna} size={34} />
          <div className="flex-1 min-w-0">
            <div className="flex items-baseline justify-between gap-2 text-xs font-semibold mb-1">
              <span className="truncate">{item.nama}</span>
              <span className="fn-num shrink-0">
                {formatRupiah(item.total)} ({item.persentase}%)
              </span>
            </div>
            <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--primary-soft)' }}>
              <div
                className="h-full rounded-full"
                style={{
                  width: `${Math.min(100, item.persentase)}%`,
                  backgroundColor: item.warna || 'var(--primary)',
                }}
              />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

async function AnggaranSection({ bulan, tahun }: { bulan: number; tahun: number }) {
  const { user } = await getCurrentUserAkun();
  if (!user) return null;

  const { trxBulanIni, kats, anggaranList } = await getDashboardCoreData(user.id, bulan, tahun);
  const katMap = new Map(kats.map((k) => [k.id, k]));

  const anggaranItems = anggaranList.map((a) => {
    const kat = katMap.get(a.id_kategori);
    const trxKat = trxBulanIni.filter((t) => t.id_kategori === a.id_kategori);
    const prog = hitungProgresAnggaran(a.batas_jumlah, trxKat);
    return {
      id: a.id,
      nama: kat?.nama || 'Kategori',
      ...prog,
    };
  });

  if (anggaranItems.length === 0) {
    return (
      <div className="py-4 flex flex-col items-start gap-2">
        <p className="text-sm" style={{ color: 'var(--muted)' }}>
          Tetapkan batas bulanan agar pengeluaran tiap kategori terkendali.
        </p>
        <Link href="/anggaran" prefetch={true} className="fn-btn fn-btn-ghost text-xs py-2 px-4 min-h-[38px]">
          <Wallet size={16} />
          <span>Buat anggaran</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3.5">
      {anggaranItems.slice(0, 3).map((ang) => {
        const barColor =
          ang.status === 'terlampaui'
            ? 'var(--danger)'
            : ang.status === 'hampir_habis'
              ? 'var(--accent-strong)'
              : 'var(--primary)';
        return (
          <div key={ang.id}>
            <div className="flex items-baseline justify-between text-xs font-semibold mb-1">
              <span>{ang.nama}</span>
              <span className="fn-num" style={{ color: barColor }}>
                {formatRupiah(ang.terpakai)} / {formatRupiah(ang.batas)} ({ang.persentase}%)
              </span>
            </div>
            <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--primary-soft)' }}>
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${Math.min(100, ang.persentase)}%`,
                  backgroundColor: barColor,
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

async function InsightDataSection({ bulan, tahun }: { bulan: number; tahun: number }) {
  const { user, akun } = await getCurrentUserAkun();
  if (!user) return null;

  const profil = (akun?.profil as ProfilTipe | null) || null;
  const [{ trxBulanIni, trxBulanLalu, kats, anggaranList }, tagihanItems] = await Promise.all([
    getDashboardCoreData(user.id, bulan, tahun),
    getDashboardTagihanData(user.id),
  ]);

  const ringkasan = hitungRingkasan(trxBulanIni, profil);
  const ringkasanLalu = hitungRingkasan(trxBulanLalu, profil);
  const breakdown = hitungPengeluaranPerKategori(trxBulanIni, kats);

  const anggaranItems = anggaranList.map((a) => {
    const trxKat = trxBulanIni.filter((t) => t.id_kategori === a.id_kategori);
    return hitungProgresAnggaran(a.batas_jumlah, trxKat);
  });

  const totalBatasAnggaran = anggaranItems.reduce((s, a) => s + a.batas, 0);
  const totalTerpakaiAnggaran = anggaranItems.reduce((s, a) => s + a.terpakai, 0);

  const bahanBakuKatIds = new Set(
    kats.filter((k) => k.nama.toLowerCase().includes('bahan baku')).map((k) => k.id)
  );
  const biayaBahanBakuBulanIni = trxBulanIni
    .filter((t) => t.jenis === 'PENGELUARAN' && bahanBakuKatIds.has(t.id_kategori))
    .reduce((s, t) => s + Math.round(Number(t.jumlah)), 0);
  const biayaBahanBakuBulanLalu = trxBulanLalu
    .filter((t) => t.jenis === 'PENGELUARAN' && bahanBakuKatIds.has(t.id_kategori))
    .reduce((s, t) => s + Math.round(Number(t.jumlah)), 0);

  const insight = buatInsight({
    profil,
    pemasukanBulanIni: ringkasan.pemasukan,
    pengeluaranBulanIni: ringkasan.pengeluaran,
    pengeluaranBulanLalu: ringkasanLalu.pengeluaran,
    breakdownKategori: breakdown,
    totalBatasAnggaran,
    totalTerpakaiAnggaran,
    tanggalReferensiISO: getTodayISO(),
    tagihanTerdekat: tagihanItems[0]
      ? { nama: tagihanItems[0].nama, selisihHari: tagihanItems[0].selisihHari }
      : null,
    biayaBahanBakuBulanIni,
    biayaBahanBakuBulanLalu,
  });

  return <p className="text-sm mt-1.5 leading-relaxed">{insight.ringkas}</p>;
}

async function TabunganSection() {
  const { supabase, user } = await getCurrentUserAkun();
  if (!user) return null;

  const [{ data: targetList }, { data: setoranList }] = await Promise.all([
    supabase
      .from('target_tabungan')
      .select('id, nama, target_jumlah, tanggal')
      .eq('id_pengguna', user.id)
      .limit(1),
    supabase.from('setoran_tabungan').select('id, id_target, jumlah, tanggal'),
  ]);

  const primaryTarget = (targetList || [])[0] || null;
  const primaryProgres = primaryTarget
    ? hitungProgresTabungan(
        primaryTarget.target_jumlah,
        (setoranList || []).filter((s) => s.id_target === primaryTarget.id)
      )
    : null;

  if (!primaryTarget || !primaryProgres) {
    return (
      <div className="flex flex-col items-start gap-2">
        <p className="text-sm" style={{ color: 'var(--muted)' }}>
          Belum ada target tabungan aktif.
        </p>
        <Link href="/tabungan" prefetch={true} className="fn-btn fn-btn-ghost text-xs py-2 px-4 min-h-[38px]">
          <PiggyBank size={16} />
          <span>Tambah target</span>
        </Link>
      </div>
    );
  }

  return (
    <div>
      <p className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
        {primaryTarget.nama}
      </p>
      <p className="fn-display text-xl font-bold mt-1 fn-num">
        {formatRupiah(primaryProgres.terkumpul)}{' '}
        <span className="text-xs font-normal" style={{ color: 'var(--muted)' }}>
          dari {formatRupiah(primaryProgres.targetJumlah)}
        </span>
      </p>
      <div className="h-2 rounded-full overflow-hidden mt-2.5" style={{ backgroundColor: 'var(--primary-soft)' }}>
        <div
          className="h-full rounded-full"
          style={{ width: `${primaryProgres.persentase}%`, backgroundColor: 'var(--primary)' }}
        />
      </div>
      <div className="flex justify-between text-xs mt-1.5" style={{ color: 'var(--muted)' }}>
        <strong style={{ color: 'var(--ink)' }}>{primaryProgres.persentase}% terkumpul</strong>
        <span className="fn-num">Kurang {formatRupiah(primaryProgres.kurang)}</span>
      </div>
    </div>
  );
}

async function TagihanSection() {
  const { user } = await getCurrentUserAkun();
  if (!user) return null;

  const tagihanItems = await getDashboardTagihanData(user.id);

  if (tagihanItems.length === 0) {
    return (
      <div className="flex flex-col items-start gap-2">
        <p className="text-sm" style={{ color: 'var(--muted)' }}>
          Tidak ada pengingat tagihan aktif.
        </p>
        <Link href="/tagihan" prefetch={true} className="fn-btn fn-btn-ghost text-xs py-2 px-4 min-h-[38px]">
          <Receipt size={16} />
          <span>Tambah pengingat</span>
        </Link>
      </div>
    );
  }

  return (
    <ul className="flex flex-col gap-2.5">
      {tagihanItems.map((t) => (
        <li
          key={t.id}
          className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs"
          style={{ backgroundColor: 'var(--bg)' }}
        >
          <div className="min-w-0">
            <p className="font-semibold truncate">{t.nama}</p>
            <p style={{ color: 'var(--muted)' }}>{formatTanggal(t.tanggal_jatuh_tempo)}</p>
          </div>
          <span
            className="font-semibold px-2.5 py-1 rounded-full shrink-0 fn-num"
            style={{
              backgroundColor: t.selisihHari <= 3 ? 'var(--accent-soft)' : 'var(--primary-soft)',
              color: t.selisihHari <= 3 ? 'var(--accent-strong)' : 'var(--primary)',
            }}
          >
            {t.selisihHari < 0
              ? 'Lewat tempo'
              : t.selisihHari === 0
                ? 'Hari ini'
                : `${t.selisihHari} hari lagi`}
          </span>
        </li>
      ))}
    </ul>
  );
}

async function TrendSection({ bulan, tahun }: { bulan: number; tahun: number }) {
  const { user } = await getCurrentUserAkun();
  if (!user) return null;

  const { allTrx } = await getDashboardCoreData(user.id, bulan, tahun);
  const tren6Bulan = hitungTrenBulanan(allTrx, bulan, tahun, 6);
  return <MonthlyTrendChart data={tren6Bulan} />;
}

/* ==================== HALAMAN UTAMA (SHELL LANGSUNG TAMPIL DI 0MS) ==================== */

export default async function DashboardPage({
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
  const subtitle = `Ringkasan keuangan ${getNamaBulan(bulan)} ${tahun}`;

  return (
    <div className="flex flex-col gap-5">
      <Suspense fallback={<GreetingSkeleton subtitle={subtitle} />}>
        <GreetingSection bulan={bulan} tahun={tahun} />
      </Suspense>

      <Suspense key={`empty-${bulan}-${tahun}`} fallback={null}>
        <EmptyBannerSection bulan={bulan} tahun={tahun} />
      </Suspense>

      <div className="grid grid-cols-1 md:grid-cols-6 gap-4">
        <Suspense key={`saldo-${bulan}-${tahun}`} fallback={<SaldoSkeleton />}>
          <SaldoSection bulan={bulan} tahun={tahun} />
        </Suspense>

        <section
          aria-labelledby="card-7hari-title"
          className="fn-card p-5 sm:p-6 md:col-span-3 flex flex-col justify-between gap-3"
        >
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h2 id="card-7hari-title" className="fn-display text-base font-semibold">
                Pengeluaran 7 hari
              </h2>
              <p className="text-xs" style={{ color: 'var(--muted)' }}>
                7 hari terakhir hingga hari ini
              </p>
            </div>
          </div>

          <Suspense key={`7hari-${bulan}-${tahun}`} fallback={<SevenDayDataSkeleton />}>
            <SevenDayDataSection bulan={bulan} tahun={tahun} />
          </Suspense>
        </section>

        <section
          aria-labelledby="card-kat-title"
          className="fn-card p-5 sm:p-6 md:col-span-3 flex flex-col justify-between gap-4"
        >
          <div className="flex items-center justify-between">
            <h2 id="card-kat-title" className="fn-display text-base font-semibold">
              Pengeluaran per kategori
            </h2>
            <Link href="/transaksi" prefetch={true} className="text-xs font-semibold hover:underline" style={{ color: 'var(--primary)' }}>
              Semua transaksi
            </Link>
          </div>

          <Suspense key={`kat-${bulan}-${tahun}`} fallback={<ListRowsSkeleton rows={4} />}>
            <KategoriBreakdownSection bulan={bulan} tahun={tahun} />
          </Suspense>
        </section>

        <section
          aria-labelledby="card-ang-title"
          className="fn-card p-5 sm:p-6 md:col-span-3 flex flex-col justify-between gap-4"
        >
          <div className="flex items-center justify-between">
            <h2 id="card-ang-title" className="fn-display text-base font-semibold">
              Anggaran bulan ini
            </h2>
            <Link href="/anggaran" prefetch={true} className="text-xs font-semibold hover:underline" style={{ color: 'var(--primary)' }}>
              Atur anggaran
            </Link>
          </div>

          <Suspense key={`ang-${bulan}-${tahun}`} fallback={<ListRowsSkeleton rows={3} />}>
            <AnggaranSection bulan={bulan} tahun={tahun} />
          </Suspense>
        </section>

        <section
          aria-labelledby="card-insight-title"
          className="fn-card p-5 sm:p-6 md:col-span-2 flex flex-col justify-between gap-4"
          style={{ backgroundColor: 'var(--primary-soft)', borderColor: 'var(--border-strong)' }}
        >
          <div className="flex items-start gap-3">
            <span
              className="p-2.5 rounded-2xl shrink-0"
              style={{ backgroundColor: 'var(--primary)', color: 'var(--on-primary)' }}
            >
              <Lightbulb size={22} weight="fill" />
            </span>
            <div className="flex-1">
              <h2 id="card-insight-title" className="fn-display text-base font-semibold">
                Insight otomatis
              </h2>
              <Suspense key={`insight-${bulan}-${tahun}`} fallback={<TextLinesSkeleton />}>
                <InsightDataSection bulan={bulan} tahun={tahun} />
              </Suspense>
            </div>
          </div>

          <Link href="/insight" prefetch={true} className="text-xs font-semibold hover:underline self-start" style={{ color: 'var(--primary)' }}>
            Lihat analisis lengkap →
          </Link>
        </section>

        <section
          aria-labelledby="card-tabungan-title"
          className="fn-card p-5 sm:p-6 md:col-span-2 flex flex-col justify-between gap-4"
        >
          <div className="flex items-center justify-between">
            <h2 id="card-tabungan-title" className="fn-display text-base font-semibold">
              Target tabungan
            </h2>
            <Link href="/tabungan" prefetch={true} className="text-xs font-semibold hover:underline" style={{ color: 'var(--primary)' }}>
              Semua target
            </Link>
          </div>

          <Suspense fallback={<TextLinesSkeleton />}>
            <TabunganSection />
          </Suspense>
        </section>

        <section
          aria-labelledby="card-tagihan-title"
          className="fn-card p-5 sm:p-6 md:col-span-2 flex flex-col justify-between gap-4"
        >
          <div className="flex items-center justify-between">
            <h2 id="card-tagihan-title" className="fn-display text-base font-semibold">
              Tagihan terdekat
            </h2>
            <Link href="/tagihan" prefetch={true} className="text-xs font-semibold hover:underline" style={{ color: 'var(--primary)' }}>
              Kelola
            </Link>
          </div>

          <Suspense fallback={<ListRowsSkeleton rows={2} />}>
            <TagihanSection />
          </Suspense>
        </section>

        <section aria-labelledby="card-tren-title" className="fn-card p-5 sm:p-6 md:col-span-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-3">
            <div>
              <h2 id="card-tren-title" className="fn-display text-base font-semibold">
                Tren 6 bulan terakhir
              </h2>
              <p className="text-xs" style={{ color: 'var(--muted)' }}>
                Perbandingan pemasukan dan pengeluaran bulanan
              </p>
            </div>
          </div>
          <Suspense key={`tren-${bulan}-${tahun}`} fallback={<TrendChartSkeleton />}>
            <TrendSection bulan={bulan} tahun={tahun} />
          </Suspense>
        </section>
      </div>
    </div>
  );
}