import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentUserAkun } from '@/lib/supabase/server';
import { KategoriClient } from '@/components/app/KategoriClient';
import type { Kategori } from '@/lib/types/database';

export const metadata: Metadata = {
  title: 'Kategori',
};

function KategoriSkeleton() {
  return (
    <div className="flex flex-col gap-4 animate-pulse">
      <div className="fn-card p-5 flex items-center justify-between gap-4">
        <div className="h-9 w-48 rounded-xl" style={{ backgroundColor: 'var(--bg)' }} />
        <div className="h-10 w-36 rounded-full" style={{ backgroundColor: 'var(--primary-soft)' }} />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="fn-card p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className="w-10 h-10 rounded-2xl shrink-0"
                style={{ backgroundColor: 'var(--primary-soft)' }}
              />
              <div className="space-y-1.5">
                <div className="h-3.5 w-28 rounded" style={{ backgroundColor: 'var(--border)' }} />
                <div className="h-3 w-16 rounded" style={{ backgroundColor: 'var(--bg)' }} />
              </div>
            </div>
            <div className="h-6 w-14 rounded-full" style={{ backgroundColor: 'var(--bg)' }} />
          </div>
        ))}
      </div>
    </div>
  );
}

async function KategoriDataSection({
  userId,
  profil,
}: {
  userId: string;
  profil: string;
}) {
  const { supabase } = await getCurrentUserAkun();

  const { data: categories } = await supabase
    .from('kategori')
    .select('*')
    .or(`and(is_bawaan.eq.true,profil_target.in.(semua,${profil})),id_pengguna.eq.${userId}`)
    .order('is_bawaan', { ascending: false })
    .order('nama', { ascending: true });

  return <KategoriClient categories={(categories as Kategori[]) || []} />;
}

export default async function KategoriPage() {
  const { user, akun } = await getCurrentUserAkun();
  if (!user) redirect('/masuk');

  const profil = akun?.profil || 'kos';

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="fn-display text-2xl sm:text-3xl font-semibold">Kategori Transaksi</h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--muted)' }}>
          Kategori bawaan menyesuaikan profilmu. Kamu juga dapat menambah kategori pribadi.
        </p>
      </div>

      <Suspense fallback={<KategoriSkeleton />}>
        <KategoriDataSection userId={user.id} profil={profil} />
      </Suspense>
    </div>
  );
}