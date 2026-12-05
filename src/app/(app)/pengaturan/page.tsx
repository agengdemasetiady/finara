import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentUserAkun } from '@/lib/supabase/server';
import { PengaturanClient } from '@/components/app/PengaturanClient';
import type { ProfilTipe } from '@/lib/types/database';

export const metadata: Metadata = {
  title: 'Pengaturan',
};

function PengaturanSkeleton() {
  return (
    <div className="flex flex-col gap-4 animate-pulse">
      <div className="fn-card p-6 space-y-4">
        <div className="h-4 w-32 rounded" style={{ backgroundColor: 'var(--border)' }} />
        <div className="h-11 w-full rounded-xl" style={{ backgroundColor: 'var(--bg)' }} />
        <div className="h-11 w-full rounded-xl" style={{ backgroundColor: 'var(--bg)' }} />
      </div>
      <div className="fn-card p-6 space-y-3">
        <div className="h-4 w-36 rounded" style={{ backgroundColor: 'var(--border)' }} />
        <div className="h-11 w-full rounded-xl" style={{ backgroundColor: 'var(--bg)' }} />
      </div>
    </div>
  );
}

async function PengaturanDataSection() {
  const { user, akun } = await getCurrentUserAkun();
  if (!user || !akun) redirect('/masuk');

  return (
    <PengaturanClient
      initialNama={akun.nama || ''}
      email={akun.email}
      initialProfil={(akun.profil as ProfilTipe) || 'kos'}
    />
  );
}

export default function PengaturanPage() {
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="fn-display text-2xl sm:text-3xl font-semibold">Pengaturan Akun</h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--muted)' }}>
          Perbarui profil pengguna, keamanan akun, atau tema tampilan.
        </p>
      </div>

      <Suspense fallback={<PengaturanSkeleton />}>
        <PengaturanDataSection />
      </Suspense>
    </div>
  );
}