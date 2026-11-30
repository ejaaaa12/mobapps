import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { jwtVerify } from 'jose';
import { supabase } from '@/lib/supabase';

function getSecretKey() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET belum dikonfigurasi');
  }
  return new TextEncoder().encode(secret);
}

export async function GET() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('mobcom_session')?.value;

    if (!token) {
      return NextResponse.json({ error: 'Belum login' }, { status: 401 });
    }

    const { payload } = await jwtVerify(token, getSecretKey());

    // Ambil data terbaru dari tabel users berdasarkan NIM di token
    const { data: user, error } = await supabase
      .from('users')
      .select('id, nim, kode_asisten, nama, asisten_divisi, is_admin, admin_divisi, avatar_url')
      .eq('nim', payload.nim)
      .single();

    if (error || !user) {
      return NextResponse.json({ error: 'User tidak ditemukan' }, { status: 404 });
    }

    return NextResponse.json({ user });
  } catch (err) {
    return NextResponse.json({ error: 'Sesi tidak valid' }, { status: 401 });
  }
}