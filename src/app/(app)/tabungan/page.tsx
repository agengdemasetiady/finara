import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentUserAkun } from '@/lib/supabase/server';
import { hitungProgresTabungan } from '@/lib/domain/tabungan';
import { TabunganClient } from '@/components/app/TabunganClient';

export const metadata: Metadata = {
  title: 'Tabungan',
};

function TabunganSkeleton() {
  return (
    <div className="flex flex-col gap-4 animate-pulse">
      <div className="fn-card p-5 flex items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-3.5 w-32 rounded" style={{ backgroundColor: 'var(--border)' }} />
          <div className="h-7 w-44 rounded-xl" style={{ backgroundColor: 'var(--border)' }} />
        </div>
        <div className="h-10 w-36 rounded-full" style={{ backgroundColor: 'var(--primary-soft)' }} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[0, 1].map((i) => (
          <div key={i} className="fn-card p-5 flex flex-col gap-3.5">
            <div className="flex justify-between items-center">
              <div className="h-4 w-36 rounded" style={{ backgroundColor: 'var(--border)' }} />
              <div className="h-6 w-14 rounded-full" style={{ backgroundColor: 'var(--bg)' }} />
            </div>
            <div className="h-6 w-48 rounded-lg" style={{ backgroundColor: 'var(--border)' }} />
            <div className="h-2.5 w-full rounded-full" style={{ backgroundColor: 'var(--primary-soft)' }} />
            <div className="h-9 w-full rounded-xl mt-1" style={{ backgroundColor: 'var(--bg)' }} />
          </div>
        ))}
      </div>
    </div>
  );
}

async function TabunganDataSection({ userId }: { userId: string }) {
  const { supabase } = await getCurrentUserAkun();
  const [{ data: targetList }, { data: setoranList }] = await Promise.all([
    supabase
      .from('target_tabungan')
      .select('id, nama, target_jumlah, tanggal')
      .eq('id_pengguna', userId),
    supabase
      .from('setoran_tabungan')
      .select('id, id_target, jumlah, tanggal')
      .order('tanggal', { ascending: false }),
  ]);

  const targets = (targetList || []).map((t) => {
    const setoran = (setoranList || [])
      .filter((s) => s.id_target === t.id)
      .map((s) => ({
        id: s.id,
        jumlah: Number(s.jumlah),
        tanggal: s.tanggal,
      }));
    const prog = hitungProgresTabungan(t.target_jumlah, setoran);
    return {
      id: t.id,
      nama: t.nama,
      tanggal: t.tanggal,
      ...prog,
      setoran,
    };
  });

  return <TabunganClient targets={targets} />;
}

export default async function TabunganPage() {
  const { user } = await getCurrentUserAkun();
  if (!user) redirect('/masuk');

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="fn-display text-2xl sm:text-3xl font-semibold">Target Tabungan</h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--muted)' }}>
          Pisahkan tujuan tabunganmu dan catat setiap setoran.
        </p>
      </div>

      <Suspense fallback={<TabunganSkeleton />}>
        <TabunganDataSection userId={user.id} />
      </Suspense>
    </div>
  );
}