'use server';

import { revalidatePath } from 'next/cache';
import { subDays } from 'date-fns';
import { createClient } from '@/lib/supabase/server';
import type { ActionResult } from './auth';

const RETENTION_DAYS = 60;

export async function tandaiNotifikasiDibaca(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { ok: false, message: 'Sesi berakhir.' };

  const { error } = await supabase
    .from('notifikasi')
    .update({ sudah_dibaca: true })
    .eq('id', id)
    .eq('id_pengguna', user.id);

  if (error) return { ok: false, message: 'Gagal memperbarui notifikasi.' };

  revalidatePath('/notifikasi');
  revalidatePath('/dashboard');
  return { ok: true, message: 'Ditandai sudah dibaca.' };
}

export async function tandaiSemuaNotifikasiDibaca(): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { ok: false, message: 'Sesi berakhir.' };

  const { error } = await supabase
    .from('notifikasi')
    .update({ sudah_dibaca: true })
    .eq('id_pengguna', user.id)
    .eq('sudah_dibaca', false);

  if (error) return { ok: false, message: 'Gagal memperbarui notifikasi.' };

  revalidatePath('/notifikasi');
  revalidatePath('/dashboard');
  return { ok: true, message: 'Semua notifikasi ditandai sudah dibaca.' };
}

export async function hapusNotifikasi(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { ok: false, message: 'Sesi berakhir.' };

  const { error } = await supabase
    .from('notifikasi')
    .delete()
    .eq('id', id)
    .eq('id_pengguna', user.id)
    .eq('sudah_dibaca', true);

  if (error) return { ok: false, message: 'Gagal menghapus notifikasi.' };

  revalidatePath('/notifikasi');
  revalidatePath('/dashboard');
  return { ok: true, message: 'Notifikasi dihapus.' };
}

export async function hapusSemuaNotifikasiDibaca(): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { ok: false, message: 'Sesi berakhir.' };

  const { error } = await supabase
    .from('notifikasi')
    .delete()
    .eq('id_pengguna', user.id)
    .eq('sudah_dibaca', true);

  if (error) return { ok: false, message: 'Gagal membersihkan notifikasi.' };

  revalidatePath('/notifikasi');
  revalidatePath('/dashboard');
  return { ok: true, message: 'Notifikasi yang sudah dibaca dibersihkan.' };
}

export async function bersihkanNotifikasiLama() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return;

  const cutoffISO = subDays(new Date(), RETENTION_DAYS).toISOString();

  await supabase
    .from('notifikasi')
    .delete()
    .eq('id_pengguna', user.id)
    .eq('sudah_dibaca', true)
    .lt('dibuat_pada', cutoffISO);
}