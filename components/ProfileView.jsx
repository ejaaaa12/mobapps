'use client';

import { useState, useRef } from 'react';
import { supabase } from '@/lib/supabase';

export default function ProfileView({ user, onUpdateUser, onLogout }) {
  const [avatarUrl, setAvatarUrl] = useState(user?.avatar_url || null);
  const [uploading, setUploading] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [message, setMessage] = useState('');
  const fileInputRef = useRef(null);

  // Upload Foto Profil ke Supabase Storage ('avatars')
  const handleAvatarUpload = async (e) => {
    try {
      setUploading(true);
      setMessage('');
      const file = e.target.files?.[0];
      if (!file) return;

      const fileExt = file.name.split('.').pop();
      const filePath = `${user.kode_asisten}-${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(filePath, file, { upsert: true });

      if (uploadError) throw uploadError;

      const { data: publicUrlData } = supabase.storage
        .from('avatars')
        .getPublicUrl(filePath);

      const newUrl = publicUrlData.publicUrl;

      // Simpan URL ke tabel users
      const { error: updateError } = await supabase
        .from('users')
        .update({ avatar_url: newUrl })
        .eq('id', user.id);

      if (updateError) throw updateError;

      setAvatarUrl(newUrl);
      if (onUpdateUser) onUpdateUser({ ...user, avatar_url: newUrl });
      setMessage('Foto profil berhasil diperbarui!');
    } catch (err) {
      setMessage('Gagal upload foto: ' + err.message);
    } finally {
      setUploading(false);
    }
  };

  // Ganti Password
  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      setMessage('Password minimal 6 karakter');
      return;
    }

    const { error } = await supabase
      .from('users')
      .update({ password_hash: newPassword })
      .eq('id', user.id);

    if (!error) {
      setMessage('Password berhasil diubah!');
      setNewPassword('');
      setShowPasswordModal(false);
    } else {
      setMessage('Gagal mengubah password');
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 pb-24">
      {/* Header Kuning */}
      <div className="bg-amber-400 px-5 pt-6 pb-12 rounded-b-3xl shadow-sm">
        <h1 className="text-xl font-bold text-slate-900">Profil</h1>
      </div>

      {/* Kartu Utama Profil */}
      <div className="px-5 -mt-8">
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex flex-col items-center text-center">
          {/* Avatar + Tombol Kamera */}
          <div className="relative">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={user?.nama}
                className="w-24 h-24 rounded-full object-cover border-4 border-amber-400 shadow"
              />
            ) : (
              <div className="w-24 h-24 rounded-full bg-amber-400 flex items-center justify-center text-2xl font-extrabold text-slate-900 border-4 border-white shadow">
                {user?.kode_asisten || 'EJA'}
              </div>
            )}

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="absolute bottom-0 right-0 bg-slate-900 text-white p-2 rounded-full shadow hover:bg-slate-800 transition text-xs"
              title="Ganti Foto Profil"
            >
              📷
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleAvatarUpload}
              className="hidden"
            />
          </div>

          <h2 className="mt-4 text-lg font-bold text-slate-900">
            {user?.nama || 'Dimas Reza Maulana'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {user?.kode_asisten} • {user?.nim}
          </p>

          {/* Badge Divisi & Role Admin */}
          <div className="flex flex-wrap justify-center gap-2 mt-3">
            <span className="px-3 py-1 bg-amber-100 text-amber-800 text-xs font-semibold rounded-full">
              Asisten Divisi {user?.asisten_divisi || 'IOT'}
            </span>
            {user?.is_admin && (
              <span className="px-3 py-1 bg-slate-900 text-amber-400 text-xs font-semibold rounded-full">
                Admin • {user?.admin_divisi?.replace('_', ' ')}
              </span>
            )}
          </div>

          {message && (
            <p className="mt-3 text-xs font-medium text-emerald-600 bg-emerald-50 px-3 py-1.5 rounded-lg">
              {message}
            </p>
          )}
        </div>

        {/* Menu Pengaturan Akun */}
        <div className="mt-4 bg-white rounded-2xl shadow-sm border border-gray-100 divide-y divide-gray-100">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-gray-50 transition"
          >
            <span className="text-sm font-medium text-slate-700">
              {uploading ? 'Mengunggah foto...' : 'Ubah Foto Profil'}
            </span>
            <span className="text-slate-400 text-sm">›</span>
          </button>

          <button
            onClick={() => setShowPasswordModal(!showPasswordModal)}
            className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-gray-50 transition"
          >
            <span className="text-sm font-medium text-slate-700">
              Ganti Password Akun
            </span>
            <span className="text-slate-400 text-sm">›</span>
          </button>

          {showPasswordModal && (
            <form onSubmit={handleChangePassword} className="p-4 bg-gray-50 space-y-3">
              <input
                type="password"
                placeholder="Masukkan password baru (min. 6 karakter)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm border rounded-lg text-slate-900"
                required
              />
              <button
                type="submit"
                className="w-full py-2 bg-amber-400 text-slate-900 font-semibold text-sm rounded-lg"
              >
                Simpan Password Baru
              </button>
            </form>
          )}
        </div>

        {/* Tombol Keluar */}
        <button
          onClick={onLogout}
          className="mt-6 w-full py-3 bg-white border border-red-200 text-red-600 font-semibold text-sm rounded-2xl shadow-sm hover:bg-red-50 transition"
        >
          Keluar dari Akun
        </button>
      </div>
    </div>
  );
}