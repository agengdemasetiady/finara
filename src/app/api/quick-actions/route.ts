import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import {
  transaksiSchema,
  tagihanSchema,
  anggaranSchema,
  targetTabunganSchema,
  setoranTabunganSchema,
  kategoriSchema,
} from '@/lib/validation/schemas';
import { evaluasiPeringatanAnggaran } from '@/lib/domain/anggaran';
import { cekTagihanJatuhTempo } from '@/lib/domain/tagihan';
import { getTodayISO } from '@/lib/format';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const processedNonces = new Map<string, number>();
const NONCE_TTL_MS = 30_000;

function registerNonceOnce(key: string): boolean {
  const now = Date.now();
  for (const [k, exp] of processedNonces.entries()) {
    if (exp <= now) processedNonces.delete(k);
  }
  if (processedNonces.has(key)) return false;
  processedNonces.set(key, now + NONCE_TTL_MS);
  return true;
}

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

    const nonce =
      typeof body?.payload?.idempotencyKey === 'string'
        ? body.payload.idempotencyKey.trim()
        : '';
    if (nonce && nonce.length <= 80 && !registerNonceOnce(`${user.id}:${nonce}`)) {
      return NextResponse.json({ ok: true, message: 'Transaksi sudah diproses.' });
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

    const warning =
      rpcResult && typeof rpcResult === 'object' && 'peringatan' in rpcResult
        ? (rpcResult as { peringatan?: string | null }).peringatan
        : null;

    const [{ data: latestTrx }, { data: latestNotif }] = await Promise.all([
      supabase
        .from('transaksi')
        .select('id, jumlah, jenis, tanggal, catatan, id_kategori')
        .eq('id_pengguna', user.id)
        .eq('id_kategori', id_kategori)
        .eq('tanggal', tanggal)
        .eq('jumlah', jumlah)
        .order('dibuat_pada', { ascending: false })
        .limit(1)
        .maybeSingle(),
      warning
        ? supabase
            .from('notifikasi')
            .select('id, jenis, pesan, sudah_dibaca, dibuat_pada, id_pengguna, kunci_unik')
            .eq('id_pengguna', user.id)
            .eq('jenis', 'PERINGATAN_ANGGARAN')
            .order('dibuat_pada', { ascending: false })
            .limit(1)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    return NextResponse.json({
      ok: true,
      message: 'Transaksi tersimpan.',
      warning: warning || null,
      transaction: latestTrx || null,
      newNotification: latestNotif || null,
    });
  }

  if (action === 'edit_transaction') {
    const id = String(body?.id || '');
    const parsed = transaksiSchema.safeParse(body?.payload);
    if (!UUID_REGEX.test(id) || !parsed.success) {
      return NextResponse.json(
        { ok: false, message: parsed.error?.issues[0]?.message || 'Data perubahan belum valid.' },
        { status: 400 }
      );
    }

    const { jumlah, jenis, tanggal, catatan, id_kategori } = parsed.data;
    const { data: kat } = await supabase
      .from('kategori')
      .select('id, nama, jenis, is_bawaan, id_pengguna')
      .eq('id', id_kategori)
      .single();

    if (!kat || (!kat.is_bawaan && kat.id_pengguna !== user.id) || kat.jenis !== jenis) {
      return NextResponse.json({ ok: false, message: 'Kategori tidak valid.' }, { status: 400 });
    }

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

    let warning: string | null = null;
    let newNotification = null;

    if (jenis === 'PENGELUARAN') {
      const [yStr, mStr] = tanggal.split('-');
      const tahun = parseInt(yStr, 10);
      const bulan = parseInt(mStr, 10);

      const { data: ang } = await supabase
        .from('anggaran')
        .select('batas_jumlah')
        .eq('id_pengguna', user.id)
        .eq('id_kategori', id_kategori)
        .eq('bulan', bulan)
        .eq('tahun', tahun)
        .maybeSingle();

      if (ang) {
        const startDate = `${tahun}-${String(bulan).padStart(2, '0')}-01`;
        const endDate =
          bulan === 12 ? `${tahun + 1}-01-01` : `${tahun}-${String(bulan + 1).padStart(2, '0')}-01`;

        const { data: trxList } = await supabase
          .from('transaksi')
          .select('jumlah')
          .eq('id_pengguna', user.id)
          .eq('id_kategori', id_kategori)
          .eq('jenis', 'PENGELUARAN')
          .gte('tanggal', startDate)
          .lt('tanggal', endDate);

        const terpakai = (trxList || []).reduce((acc, item) => acc + Math.round(Number(item.jumlah)), 0);
        const evaluasi = evaluasiPeringatanAnggaran({
          idKategori: id_kategori,
          namaKategori: kat.nama,
          bulan,
          tahun,
          terpakai,
          batasJumlah: ang.batas_jumlah,
        });

        if (evaluasi) {
          warning = evaluasi.pesan;
          const { data: notifRow } = await supabase
            .from('notifikasi')
            .upsert(
              {
                jenis: 'PERINGATAN_ANGGARAN',
                pesan: evaluasi.pesan,
                id_pengguna: user.id,
                kunci_unik: evaluasi.kunciUnik,
              },
              { onConflict: 'id_pengguna,kunci_unik', ignoreDuplicates: true }
            )
            .select('id, jenis, pesan, sudah_dibaca, dibuat_pada, id_pengguna, kunci_unik')
            .maybeSingle();
          newNotification = notifRow || null;
        }
      }
    }

    return NextResponse.json({
      ok: true,
      message: 'Transaksi diperbarui.',
      warning,
      newNotification,
    });
  }

  if (action === 'delete_transaction') {
    const id = String(body?.id || '');
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json({ ok: false, message: 'ID transaksi tidak valid.' }, { status: 400 });
    }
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
      .select('*')
      .single();

    if (error || !createdBill) {
      return NextResponse.json({ ok: false, message: 'Gagal membuat pengingat tagihan.' }, { status: 400 });
    }

    let newNotification = null;
    if (createdBill.aktif) {
      const terpicu = cekTagihanJatuhTempo([createdBill], getTodayISO(), 7);
      if (terpicu.length > 0) {
        const { data: notifRow } = await supabase
          .from('notifikasi')
          .upsert(
            {
              jenis: 'PENGINGAT_TAGIHAN',
              pesan: terpicu[0].pesan,
              id_pengguna: user.id,
              kunci_unik: terpicu[0].kunciUnik,
            },
            { onConflict: 'id_pengguna,kunci_unik', ignoreDuplicates: true }
          )
          .select('id, jenis, pesan, sudah_dibaca, dibuat_pada, id_pengguna, kunci_unik')
          .maybeSingle();
        newNotification = notifRow || null;
      }
    }

    return NextResponse.json({
      ok: true,
      message: 'Pengingat tagihan ditambahkan.',
      bill: {
        id: createdBill.id,
        nama: createdBill.nama,
        jumlah: createdBill.jumlah,
        tanggal_jatuh_tempo: createdBill.tanggal_jatuh_tempo,
        berulang: createdBill.berulang,
        aktif: createdBill.aktif,
      },
      newNotification,
    });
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

  if (action === 'save_budget') {
    const parsed = anggaranSchema.safeParse(body?.payload);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, message: parsed.error.issues[0]?.message || 'Data anggaran belum valid.' },
        { status: 400 }
      );
    }

    const { id_kategori, bulan, tahun, batas_jumlah } = parsed.data;
    const { data: kat } = await supabase
      .from('kategori')
      .select('id, jenis, is_bawaan, id_pengguna')
      .eq('id', id_kategori)
      .single();

    if (!kat || kat.jenis !== 'PENGELUARAN' || (!kat.is_bawaan && kat.id_pengguna !== user.id)) {
      return NextResponse.json({ ok: false, message: 'Kategori pengeluaran tidak valid.' }, { status: 400 });
    }

    const { data: savedBudget, error } = await supabase
      .from('anggaran')
      .upsert(
        {
          id_kategori,
          bulan,
          tahun,
          batas_jumlah,
          id_pengguna: user.id,
        },
        { onConflict: 'id_pengguna,id_kategori,bulan,tahun' }
      )
      .select('id, id_kategori, batas_jumlah')
      .single();

    if (error) {
      return NextResponse.json({ ok: false, message: 'Gagal menyimpan anggaran.' }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      message: 'Anggaran tersimpan.',
      budget: savedBudget,
    });
  }

  if (action === 'delete_budget') {
    const id = String(body?.id || '');
    const { error } = await supabase
      .from('anggaran')
      .delete()
      .eq('id', id)
      .eq('id_pengguna', user.id);

    if (error) {
      return NextResponse.json({ ok: false, message: 'Gagal menghapus anggaran.' }, { status: 400 });
    }
    return NextResponse.json({ ok: true, message: 'Anggaran dihapus.' });
  }

  if (action === 'create_savings_target') {
    const parsed = targetTabunganSchema.safeParse(body?.payload);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, message: parsed.error.issues[0]?.message || 'Data target tabungan belum valid.' },
        { status: 400 }
      );
    }

    const { data: savedTarget, error } = await supabase
      .from('target_tabungan')
      .insert({
        nama: parsed.data.nama,
        target_jumlah: parsed.data.target_jumlah,
        tanggal: parsed.data.tanggal || null,
        id_pengguna: user.id,
      })
      .select('id, nama, target_jumlah, tanggal')
      .single();

    if (error) {
      return NextResponse.json({ ok: false, message: 'Gagal membuat target tabungan.' }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      message: 'Target tabungan dibuat.',
      target: savedTarget,
    });
  }

  if (action === 'deposit_savings') {
    const parsed = setoranTabunganSchema.safeParse(body?.payload);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, message: parsed.error.issues[0]?.message || 'Nominal setoran tidak valid.' },
        { status: 400 }
      );
    }

    const { data: ownTarget } = await supabase
      .from('target_tabungan')
      .select('id')
      .eq('id', parsed.data.id_target)
      .eq('id_pengguna', user.id)
      .single();

    if (!ownTarget) {
      return NextResponse.json({ ok: false, message: 'Target tabungan tidak ditemukan.' }, { status: 404 });
    }

    const { data: savedDeposit, error } = await supabase
      .from('setoran_tabungan')
      .insert({
        id_target: parsed.data.id_target,
        jumlah: parsed.data.jumlah,
        tanggal: parsed.data.tanggal,
      })
      .select('id, jumlah, tanggal')
      .single();

    if (error) {
      return NextResponse.json({ ok: false, message: 'Gagal mencatat setoran.' }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      message: 'Setoran tabungan dicatat.',
      deposit: savedDeposit,
    });
  }

  if (action === 'delete_savings_target') {
    const id = String(body?.id || '');
    const { error } = await supabase
      .from('target_tabungan')
      .delete()
      .eq('id', id)
      .eq('id_pengguna', user.id);

    if (error) {
      return NextResponse.json({ ok: false, message: 'Gagal menghapus target tabungan.' }, { status: 400 });
    }
    return NextResponse.json({ ok: true, message: 'Target tabungan dihapus.' });
  }

  if (action === 'create_category') {
    const parsed = kategoriSchema.safeParse(body?.payload);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, message: parsed.error.issues[0]?.message || 'Data kategori belum valid.' },
        { status: 400 }
      );
    }

    const { data: savedCategory, error } = await supabase
      .from('kategori')
      .insert({
        nama: parsed.data.nama,
        jenis: parsed.data.jenis,
        ikon: parsed.data.ikon,
        warna: parsed.data.warna,
        profil_target: 'semua',
        is_bawaan: false,
        id_pengguna: user.id,
      })
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ ok: false, message: 'Gagal menambahkan kategori.' }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      message: 'Kategori berhasil ditambahkan.',
      category: savedCategory,
    });
  }

  if (action === 'delete_category') {
    const id = String(body?.id || '');
    const { error } = await supabase
      .from('kategori')
      .delete()
      .eq('id', id)
      .eq('id_pengguna', user.id)
      .eq('is_bawaan', false);

    if (error) {
      return NextResponse.json(
        {
          ok: false,
          message: 'Kategori tidak dapat dihapus karena masih dipakai pada transaksi atau anggaran.',
        },
        { status: 400 }
      );
    }
    return NextResponse.json({ ok: true, message: 'Kategori dihapus.' });
  }

  if (action === 'read_notif') {
    const id = String(body?.id || '');
    const { error } = await supabase
      .from('notifikasi')
      .update({ sudah_dibaca: true })
      .eq('id', id)
      .eq('id_pengguna', user.id);

    if (error) {
      return NextResponse.json({ ok: false, message: 'Gagal memperbarui notifikasi.' }, { status: 400 });
    }
    return NextResponse.json({ ok: true, message: 'Ditandai sudah dibaca.' });
  }

  if (action === 'read_all_notifs') {
    const { error } = await supabase
      .from('notifikasi')
      .update({ sudah_dibaca: true })
      .eq('id_pengguna', user.id)
      .eq('sudah_dibaca', false);

    if (error) {
      return NextResponse.json({ ok: false, message: 'Gagal memperbarui notifikasi.' }, { status: 400 });
    }
    return NextResponse.json({ ok: true, message: 'Semua notifikasi ditandai sudah dibaca.' });
  }

  if (action === 'delete_notif') {
    const id = String(body?.id || '');
    const { error } = await supabase
      .from('notifikasi')
      .delete()
      .eq('id', id)
      .eq('id_pengguna', user.id)
      .eq('sudah_dibaca', true);

    if (error) {
      return NextResponse.json({ ok: false, message: 'Gagal menghapus notifikasi.' }, { status: 400 });
    }
    return NextResponse.json({ ok: true, message: 'Notifikasi dihapus.' });
  }

  if (action === 'clear_read_notifs') {
    const { error } = await supabase
      .from('notifikasi')
      .delete()
      .eq('id_pengguna', user.id)
      .eq('sudah_dibaca', true);

    if (error) {
      return NextResponse.json({ ok: false, message: 'Gagal membersihkan notifikasi.' }, { status: 400 });
    }
    return NextResponse.json({ ok: true, message: 'Notifikasi yang sudah dibaca dibersihkan.' });
  }

  return NextResponse.json({ ok: false, message: 'Aksi tidak dikenal.' }, { status: 400 });
}