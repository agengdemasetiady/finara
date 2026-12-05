import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentUserAkun } from '@/lib/supabase/server';
import { AdminKategoriClient } from '@/components/app/AdminKategoriClient';
import type { Kategori } from '@/lib/types/database';

export const metadata: Metadata = {
  title: 'Kategori Bawaan',
};

function AdminKategoriSkeleton() {
  return (
    <div className="flex flex-col gap-4 animate-pulse">
      <div className="fn-card p-5 flex items-center justify-between gap-4">
        <div className="h-9 w-48 rounded-xl" style={{ backgroundColor: 'var(--bg)' }} />
        <div className="h-10 w-40 rounded-full" style={{ backgroundColor: 'var(--primary-soft)' }} />
      </div>
      <div className="fn-card divide-y overflow-hidden" style={{ borderColor: 'var(--border)' }}>
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className="w-9 h-9 rounded-xl shrink-0"
                style={{ backgroundColor: 'var(--primary-soft)' }}
              />
              <div className="h-4 w-36 rounded" style={{ backgroundColor: 'var(--border)' }} />
            </div>
            <div className="h-6 w-20 rounded-full" style={{ backgroundColor: 'var(--bg)' }} />
          </div>
        ))}
      </div>
    </div>
  );
}

async function AdminKategoriDataSection() {
  const { supabase } = await getCurrentUserAkun();

  const { data: categories } = await supabase
    .from('kategori')
    .select('*')
    .eq('is_bawaan', true)
    .order('profil_target', { ascending: true })
    .order('nama', { ascending: true });

  return <AdminKategoriClient categories={(categories as Kategori[]) || []} />;
}

export default async function AdminKategoriPage() {
  const { user, akun } = await getCurrentUserAkun();
  if (!user) redirect('/masuk');
  if (akun?.peran !== 'admin') redirect('/dashboard');

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="fn-display text-2xl sm:text-3xl font-semibold">Kategori Bawaan Sistem</h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--muted)' }}>
          Kategori bawaan otomatis tersedia bagi pengguna sesuai profil yang dipilih.
        </p>
      </div>

      <Suspense fallback={<AdminKategoriSkeleton />}>
        <AdminKategoriDataSection />
      </Suspense>
    </div>
  );
}