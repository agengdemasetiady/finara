import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { differenceInCalendarDays, parseISO } from 'date-fns';
import { getCurrentUserAkun } from '@/lib/supabase/server';
import { getTodayISO } from '@/lib/format';
import { TagihanClient } from '@/components/app/TagihanClient';

export const metadata: Metadata = {
  title: 'Tagihan',
};

function TagihanSkeleton() {
  return (
    <div className="flex flex-col gap-4 animate-pulse">
      <div className="fn-card p-5 flex items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-3.5 w-28 rounded" style={{ backgroundColor: 'var(--border)' }} />
          <div className="h-6 w-40 rounded-lg" style={{ backgroundColor: 'var(--border)' }} />
        </div>
        <div className="h-10 w-36 rounded-full" style={{ backgroundColor: 'var(--primary-soft)' }} />
      </div>

      <div className="fn-card divide-y overflow-hidden" style={{ borderColor: 'var(--border)' }}>
        {[0, 1, 2].map((i) => (
          <div key={i} className="p-4 flex items-center justify-between gap-3">
            <div className="space-y-2 flex-1 max-w-xs">
              <div className="h-4 w-40 rounded" style={{ backgroundColor: 'var(--border)' }} />
              <div className="h-3 w-28 rounded" style={{ backgroundColor: 'var(--bg)' }} />
            </div>
            <div className="h-7 w-24 rounded-full" style={{ backgroundColor: 'var(--primary-soft)' }} />
          </div>
        ))}
      </div>
    </div>
  );
}

async function TagihanDataSection({ userId }: { userId: string }) {
  const { supabase } = await getCurrentUserAkun();

  const { data: tagihanList } = await supabase
    .from('pengingat_tagihan')
    .select('id, nama, jumlah, tanggal_jatuh_tempo, berulang, aktif')
    .eq('id_pengguna', userId)
    .order('tanggal_jatuh_tempo', { ascending: true });

  const todayISO = getTodayISO();
  const items = (tagihanList || []).map((t) => ({
    id: t.id,
    nama: t.nama,
    jumlah: t.jumlah !== null ? Number(t.jumlah) : null,
    tanggal_jatuh_tempo: t.tanggal_jatuh_tempo,
    berulang: t.berulang,
    aktif: t.aktif,
    selisihHari: differenceInCalendarDays(parseISO(t.tanggal_jatuh_tempo), parseISO(todayISO)),
  }));

  return <TagihanClient items={items} />;
}

export default async function TagihanPage() {
  const { user } = await getCurrentUserAkun();
  if (!user) redirect('/masuk');

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="fn-display text-2xl sm:text-3xl font-semibold">Pengingat Tagihan</h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--muted)' }}>
          Notifikasi dikirim otomatis maksimal 7 hari sebelum jatuh tempo.
        </p>
      </div>

      <Suspense fallback={<TagihanSkeleton />}>
        <TagihanDataSection userId={user.id} />
      </Suspense>
    </div>
  );
}