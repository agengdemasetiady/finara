import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentUserAkun } from '@/lib/supabase/server';
import { AdminPenggunaClient } from '@/components/app/AdminPenggunaClient';
import type { Akun } from '@/lib/types/database';

export const metadata: Metadata = {
  title: 'Kelola Pengguna',
};

function AdminPenggunaSkeleton() {
  return (
    <div className="fn-card divide-y overflow-hidden animate-pulse" style={{ borderColor: 'var(--border)' }}>
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="p-4 flex items-center justify-between gap-3">
          <div className="space-y-2 flex-1 max-w-sm">
            <div className="h-4 w-40 rounded" style={{ backgroundColor: 'var(--border)' }} />
            <div className="h-3 w-52 rounded" style={{ backgroundColor: 'var(--bg)' }} />
          </div>
          <div className="h-7 w-20 rounded-full" style={{ backgroundColor: 'var(--primary-soft)' }} />
        </div>
      ))}
    </div>
  );
}

async function AdminPenggunaDataSection() {
  const { supabase } = await getCurrentUserAkun();

  const { data: users } = await supabase
    .from('akun')
    .select('id, email, nama, profil, peran, aktif, dibuat_pada')
    .order('dibuat_pada', { ascending: false });

  return <AdminPenggunaClient users={(users as Akun[]) || []} />;
}

export default async function AdminPenggunaPage() {
  const { user, akun } = await getCurrentUserAkun();
  if (!user) redirect('/masuk');
  if (akun?.peran !== 'admin') redirect('/dashboard');

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="fn-display text-2xl sm:text-3xl font-semibold">Kelola Akun Pengguna</h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--muted)' }}>
          Admin hanya melihat identitas akun dan status aktif, tanpa akses ke transaksi pengguna.
        </p>
      </div>

      <Suspense fallback={<AdminPenggunaSkeleton />}>
        <AdminPenggunaDataSection />
      </Suspense>
    </div>
  );
}