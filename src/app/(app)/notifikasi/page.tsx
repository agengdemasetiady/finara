import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentUserAkun } from '@/lib/supabase/server';
import { NotifikasiClient } from '@/components/app/NotifikasiClient';
import type { Notifikasi } from '@/lib/types/database';

export const metadata: Metadata = {
  title: 'Notifikasi',
};

function NotifikasiSkeleton() {
  return (
    <div className="fn-card divide-y overflow-hidden animate-pulse" style={{ borderColor: 'var(--border)' }}>
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="p-4 sm:p-5 flex items-start gap-3.5">
          <div
            className="w-10 h-10 rounded-2xl shrink-0"
            style={{ backgroundColor: 'var(--primary-soft)' }}
          />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-3/4 rounded" style={{ backgroundColor: 'var(--border)' }} />
            <div className="h-3 w-32 rounded" style={{ backgroundColor: 'var(--bg)' }} />
          </div>
        </div>
      ))}
    </div>
  );
}

async function NotifikasiDataSection({ userId }: { userId: string }) {
  const { supabase } = await getCurrentUserAkun();

  const { data: items } = await supabase
    .from('notifikasi')
    .select('*')
    .eq('id_pengguna', userId)
    .order('dibuat_pada', { ascending: false })
    .limit(50);

  return <NotifikasiClient items={(items as Notifikasi[]) || []} />;
}

export default async function NotifikasiPage() {
  const { user } = await getCurrentUserAkun();
  if (!user) redirect('/masuk');

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="fn-display text-2xl sm:text-3xl font-semibold">Pusat Notifikasi</h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--muted)' }}>
          Peringatan batas anggaran dan jadwal tagihan jatuh tempo.
        </p>
      </div>

      <Suspense fallback={<NotifikasiSkeleton />}>
        <NotifikasiDataSection userId={user.id} />
      </Suspense>
    </div>
  );
}