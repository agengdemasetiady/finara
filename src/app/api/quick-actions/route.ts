import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { transaksiSchema, tagihanSchema } from '@/lib/validation/schemas';

export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ ok: false, message: 'Sesi berakhir.' }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const action = body?.action as string | undefined;

  if (action === 'create_transaction') {
    const parsed = transaksiSchema.safeParse(body?.payload);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, message: parsed.error.issues[0]?.message || 'Data transaksi belum valid.' },
        { status: 400 }
      );
    }

    const { jumlah, jenis, tanggal, catatan, id_kategori } = parsed.data;
    const { data: rpcResult, error } = await supabase.rpc('catat_transaksi_dan_cek_anggaran', {
      p_jumlah: jumlah,
      p_jenis: jenis,
      p_tanggal: tanggal,
      p_catatan: catatan || null,
      p_id_kategori: id_kategori,
    });

    if (error) {
      return NextResponse.json({ ok: false, message: 'Gagal menyimpan transaksi.' }, { status: 400 });
    }

    const { data: latestTrx } = await supabase
      .from('transaksi')
      .select('id, jumlah, jenis, tanggal, catatan, id_kategori')
      .eq('id_pengguna', user.id)
      .eq('id_kategori', id_kategori)
      .eq('tanggal', tanggal)
      .eq('jumlah', jumlah)
      .order('dibuat_pada', { ascending: false })
      .limit(1)
      .maybeSingle();

    const warning =
      rpcResult && typeof rpcResult === 'object' && 'peringatan' in rpcResult
        ? (rpcResult as { peringatan?: string | null }).peringatan
        : null;

    return NextResponse.json({
      ok: true,
      message: 'Transaksi tersimpan.',
      warning: warning || null,
      transaction: latestTrx || null,
    });
  }

  if (action === 'edit_transaction') {
    const id = String(body?.id || '');
    const parsed = transaksiSchema.safeParse(body?.payload);
    if (!id || !parsed.success) {
      return NextResponse.json(
        { ok: false, message: parsed.error?.issues[0]?.message || 'Data perubahan belum valid.' },
        { status: 400 }
      );
    }

    const { jumlah, jenis, tanggal, catatan, id_kategori } = parsed.data;
    const { error } = await supabase
      .from('transaksi')
      .update({
        jumlah,
        jenis,
        tanggal,
        catatan: catatan || null,
        id_kategori,
      })
      .eq('id', id)
      .eq('id_pengguna', user.id);

    if (error) {
      return NextResponse.json({ ok: false, message: 'Gagal memperbarui transaksi.' }, { status: 400 });
    }
    return NextResponse.json({ ok: true, message: 'Transaksi diperbarui.' });
  }

  if (action === 'delete_transaction') {
    const id = String(body?.id || '');
    const { error } = await supabase
      .from('transaksi')
      .delete()
      .eq('id', id)
      .eq('id_pengguna', user.id);

    if (error) {
      return NextResponse.json({ ok: false, message: 'Gagal menghapus transaksi.' }, { status: 400 });
    }
    return NextResponse.json({ ok: true, message: 'Transaksi dihapus.' });
  }

  if (action === 'toggle_bill') {
    const id = String(body?.id || '');
    const aktif = Boolean(body?.aktif);
    const { error } = await supabase
      .from('pengingat_tagihan')
      .update({ aktif })
      .eq('id', id)
      .eq('id_pengguna', user.id);

    if (error) {
      return NextResponse.json({ ok: false, message: 'Gagal mengubah status tagihan.' }, { status: 400 });
    }
    return NextResponse.json({
      ok: true,
      message: aktif ? 'Pengingat diaktifkan.' : 'Pengingat dijeda.',
    });
  }

  if (action === 'delete_bill') {
    const id = String(body?.id || '');
    const { error } = await supabase
      .from('pengingat_tagihan')
      .delete()
      .eq('id', id)
      .eq('id_pengguna', user.id);

    if (error) {
      return NextResponse.json({ ok: false, message: 'Gagal menghapus pengingat tagihan.' }, { status: 400 });
    }
    return NextResponse.json({ ok: true, message: 'Pengingat tagihan dihapus.' });
  }

  if (action === 'create_bill') {
    const parsed = tagihanSchema.safeParse(body?.payload);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, message: parsed.error.issues[0]?.message || 'Data tagihan belum valid.' },
        { status: 400 }
      );
    }

    const { data: createdBill, error } = await supabase
      .from('pengingat_tagihan')
      .insert({
        nama: parsed.data.nama,
        jumlah: parsed.data.jumlah && parsed.data.jumlah > 0 ? parsed.data.jumlah : null,
        tanggal_jatuh_tempo: parsed.data.tanggal_jatuh_tempo,
        berulang: parsed.data.berulang,
        aktif: parsed.data.aktif,
        id_pengguna: user.id,
      })
      .select('id, nama, jumlah, tanggal_jatuh_tempo, berulang, aktif')
      .single();

    if (error) {
      return NextResponse.json({ ok: false, message: 'Gagal membuat pengingat tagihan.' }, { status: 400 });
    }
    return NextResponse.json({
      ok: true,
      message: 'Pengingat tagihan ditambahkan.',
      bill: createdBill,
    });
  }

  return NextResponse.json({ ok: false, message: 'Aksi tidak dikenal.' }, { status: 400 });
}