import React from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentUserAkun } from '@/lib/supabase/server';
import { PengaturanClient } from '@/components/app/PengaturanClient';
import type { ProfilTipe } from '@/lib/types/database';

export const metadata: Metadata = {
  title: 'Pengaturan',
};

export default async function PengaturanPage() {
  const { user, akun } = await getCurrentUserAkun();
  if (!user || !akun) redirect('/masuk');

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="fn-display text-2xl sm:text-3xl font-semibold">Pengaturan Akun</h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--muted)' }}>
          Perbarui profil pengguna, keamanan akun, atau tema tampilan.
        </p>
      </div>

      <PengaturanClient
        initialNama={akun.nama || ''}
        email={akun.email}
        initialProfil={(akun.profil as ProfilTipe) || 'kos'}
      />
    </div>
  );
}