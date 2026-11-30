'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Home, Calendar, Clock, User, Bell, QrCode, Lock, UserCheck,
  Eye, EyeOff, ArrowLeft, ChevronRight,
  Crown, LogOut, FileText, Camera, RefreshCw, ShieldCheck
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { Html5Qrcode } from 'html5-qrcode';
import { supabase } from '../lib/supabase';

/* -------------------------------------------------------------------- */
/*  Helper: Auto Deteksi Divisi dari NIM & Perhitungan Jarak GPS        */
/* -------------------------------------------------------------------- */

const NIM_DIVISION_MAP = {
  // CN
  '101012330149': 'CN',
  '101012330157': 'CN',
  '101012300402': 'CN',
  '101012330062': 'CN',
  '101012300183': 'CN',
  '101012300217': 'CN',
  '101012400041': 'CN',
  '101012400278': 'CN',
  '101012400295': 'CN',
  '101012430032': 'CN',
  '101012400328': 'CN',
  '101012400087': 'CN',
  '101012400189': 'CN',
  '101012400112': 'CN',
  '101012530006': 'CN',
  // IOT
  '101012300214': 'IOT',
  '101012330263': 'IOT',
  '101012300108': 'IOT',
  '101052300066': 'IOT',
  '101022300270': 'IOT',
  '101012330057': 'IOT',
  '101012300291': 'IOT',
  '101022300280': 'IOT',
  '101012300192': 'IOT',
  '101012400063': 'IOT',
  '101012400081': 'IOT',
  '101012400227': 'IOT',
  '101012400375': 'IOT',
  '101012530037': 'IOT',
};

function resolveDivisionFromNim(nim, dbDivision) {
  if (dbDivision === 'IOT' || dbDivision === 'CN') return dbDivision;
  return NIM_DIVISION_MAP[String(nim || '').trim()] || 'IOT';
}

function getDisplayLabel(user) {
  if (user?.kode_asisten) return user.kode_asisten;
  if (user?.nama) return user.nama.split(' ')[0];
  return user?.nim || 'Asisten';
}

function getInitials(user) {
  if (user?.kode_asisten) return user.kode_asisten;
  if (user?.nama) {
    const parts = user.nama.trim().split(' ');
    return parts.length > 1
      ? (parts[0][0] + parts[1][0]).toUpperCase()
      : parts[0].slice(0, 2).toUpperCase();
  }
  return 'MB';
}

function calculateDistanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371e3;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function formatTanggalWIB(isoString) {
  if (!isoString) return '-';
  const d = new Date(isoString);
  return (
    d.toLocaleDateString('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }) + ' WIB'
  );
}

function badgeParts(isoString) {
  const d = new Date(isoString);
  return {
    day: String(d.getDate()).padStart(2, '0'),
    month: d.toLocaleDateString('en-US', { month: 'short' }).toUpperCase(),
  };
}

/* -------------------------------------------------------------------- */
/*  Komponen UI Dasar                                                    */
/* -------------------------------------------------------------------- */

function Logo({ size = 28, wide = false }) {
  if (wide) {
    return (
      <img
        src="/Logo MobileComm Lab.png"
        alt="MobileComm Laboratory"
        className="h-16 w-auto object-contain"
      />
    );
  }

  return (
    <img
      src="/mobapps-icon.png"
      alt="MobApps"
      style={{ width: size, height: size }}
      className="object-contain shrink-0"
    />
  );
}

function BrandBar({ user, activeMode, onSwitchMode }) {
  return (
    <div className="flex items-center justify-between px-5 py-3 bg-white border-b border-neutral-100">
      <div className="flex items-center gap-2">
        <Logo size={28} />
        <span className="text-sm font-bold text-neutral-900 tracking-tight">MobApps</span>
      </div>
      {user?.is_admin && (
        <button
          onClick={onSwitchMode}
          className="flex items-center gap-1.5 text-[11px] font-bold px-3 py-1.5 rounded-full bg-neutral-900 text-yellow-400 hover:bg-neutral-800 transition"
        >
          <RefreshCw size={12} />
          {activeMode === 'admin' ? 'Mode Asisten' : `Admin (${user.admin_divisi?.replace('_', ' ')})`}
        </button>
      )}
    </div>
  );
}

function TopBar({ title, onBack, right }) {
  return (
    <div className="flex items-center justify-between px-5 py-4 bg-yellow-400">
      <div className="flex items-center gap-3">
        {onBack && (
          <button onClick={onBack} className="p-1 -ml-1 text-neutral-900">
            <ArrowLeft size={22} />
          </button>
        )}
        <span className="text-lg font-bold text-neutral-900">{title}</span>
      </div>
      {right}
    </div>
  );
}

function StatChip({ label, value, tone = 'neutral' }) {
  const toneClasses = {
    neutral: 'text-neutral-900',
    green: 'text-emerald-600',
    red: 'text-red-500',
  };
  return (
    <div className="flex-1 rounded-xl bg-white border border-neutral-200 py-3 text-center">
      <div className={`text-xl font-bold ${toneClasses[tone]}`}>{value}</div>
      <div className="text-xs text-neutral-500 mt-0.5">{label}</div>
    </div>
  );
}

function BottomNav({ tabs, active, onChange }) {
  return (
    <div className="grid border-t border-neutral-200 bg-white px-2 py-2" style={{ gridTemplateColumns: `repeat(${tabs.length}, 1fr)` }}>
      {tabs.map((tab) => {
        const isActive = active === tab.key;
        const Icon = tab.icon;
        return (
          <button key={tab.key} onClick={() => onChange(tab.key)} className="flex flex-col items-center gap-1 py-1">
            <Icon size={22} className={isActive ? 'text-yellow-500' : 'text-neutral-400'} />
            <span className={`text-[11px] ${isActive ? 'text-yellow-600 font-semibold' : 'text-neutral-400'}`}>
              {tab.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------- */
/*  Layar Login + Wajib Ganti Password Awal + Pilihan Role Dual-Access   */
/* -------------------------------------------------------------------- */

function LoginScreen({ onLoginSuccess }) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [loading, setLoading] = useState(false);

  // State khusus saat user masih pakai password bawaan (NIM)
  const [userNeedsPasswordChange, setUserNeedsPasswordChange] = useState(null);
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [savingNewPass, setSavingNewPass] = useState(false);

  // State khusus saat akun dual-role memilih masuk sebagai Asisten / Admin
  const [pendingAdminUser, setPendingAdminUser] = useState(null);

  const proceedAfterPasswordCheck = (userObj) => {
    window.localStorage.setItem('mobcom_user', JSON.stringify(userObj));
    if (userObj.is_admin) {
      setPendingAdminUser(userObj);
    } else {
      onLoginSuccess(userObj, 'asisten');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setLoading(true);

    try {
      const cleanId = identifier.trim();
      const { data: user, error } = await supabase
        .from('users')
        .select('*')
        .or(`nim.eq.${cleanId},kode_asisten.ilike.${cleanId}`)
        .single();

      if (error || !user) {
        setErrorMessage('NIM tidak terdaftar di sistem!');
        setLoading(false);
        return;
      }

      if (user.password_hash !== password.trim()) {
        setErrorMessage('Password salah!');
        setLoading(false);
        return;
      }

      const enrichedUser = {
        ...user,
        asisten_divisi: resolveDivisionFromNim(user.nim, user.asisten_divisi),
      };

      // Cek apakah password masih default (sama dengan NIM)
      if (enrichedUser.password_hash === enrichedUser.nim) {
        setUserNeedsPasswordChange(enrichedUser);
        setLoading(false);
        return;
      }

      proceedAfterPasswordCheck(enrichedUser);
    } catch {
      setErrorMessage('Gagal terhubung ke database.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveInitialPassword = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    if (newPass.trim().length < 6) {
      setErrorMessage('Password baru minimal 6 karakter.');
      return;
    }
    if (newPass.trim() === userNeedsPasswordChange.nim) {
      setErrorMessage('Password baru tidak boleh sama dengan NIM.');
      return;
    }
    if (newPass.trim() !== confirmPass.trim()) {
      setErrorMessage('Konfirmasi password tidak cocok.');
      return;
    }

    setSavingNewPass(true);
    try {
      const { error } = await supabase
        .from('users')
        .update({ password_hash: newPass.trim() })
        .eq('id', userNeedsPasswordChange.id);

      if (error) throw error;

      const updatedUser = { ...userNeedsPasswordChange, password_hash: newPass.trim() };
      setUserNeedsPasswordChange(null);
      proceedAfterPasswordCheck(updatedUser);
    } catch {
      setErrorMessage('Gagal menyimpan password baru. Coba lagi.');
    } finally {
      setSavingNewPass(false);
    }
  };

  // Langkah 1 (Jika Login Pertama): Wajib Buat Password Baru
  if (userNeedsPasswordChange) {
    return (
      <div className="min-h-full flex flex-col justify-center px-7 bg-white">
        <div className="text-center mb-6">
          <div className="w-14 h-14 rounded-2xl bg-yellow-400 text-neutral-900 flex items-center justify-center mx-auto mb-3 shadow-sm">
            <ShieldCheck size={28} />
          </div>
          <h2 className="text-lg font-bold text-neutral-900">Amankan Akun Kamu</h2>
          <p className="text-xs text-neutral-500 mt-1 leading-relaxed">
            Halo <b>{userNeedsPasswordChange.nama}</b>, karena ini login pertama menggunakan password bawaan NIM, silakan buat password baru terlebih dahulu.
          </p>
        </div>

        <form onSubmit={handleSaveInitialPassword} className="space-y-3.5">
          <div>
            <label className="text-xs font-semibold text-neutral-600 block mb-1">Username (NIM Tetap)</label>
            <input
              value={userNeedsPasswordChange.nim}
              disabled
              className="w-full border border-neutral-200 bg-neutral-100 text-neutral-500 rounded-xl px-4 py-2.5 text-sm font-mono"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-neutral-600 block mb-1">Password Baru</label>
            <input
              type="password"
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
              placeholder="Minimal 6 karakter"
              className="w-full border border-neutral-200 rounded-xl px-4 py-3 text-sm outline-none focus:border-yellow-400"
              required
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-neutral-600 block mb-1">Ulangi Password Baru</label>
            <input
              type="password"
              value={confirmPass}
              onChange={(e) => setConfirmPass(e.target.value)}
              placeholder="Ketik ulang password baru"
              className="w-full border border-neutral-200 rounded-xl px-4 py-3 text-sm outline-none focus:border-yellow-400"
              required
            />
          </div>

          {errorMessage && <p className="text-xs text-red-500">{errorMessage}</p>}

          <button
            type="submit"
            disabled={savingNewPass}
            className="w-full bg-yellow-400 hover:bg-yellow-500 text-neutral-900 font-bold py-3.5 rounded-xl text-sm transition"
          >
            {savingNewPass ? 'Menyimpan...' : 'Simpan Password & Lanjut'}
          </button>
        </form>
      </div>
    );
  }

  // Langkah 2 (Khusus Dual-Access): Pilih Masuk sebagai Asisten atau Admin
  if (pendingAdminUser) {
    return (
      <div className="min-h-full flex flex-col justify-center px-7 bg-white">
        <div className="text-center mb-6">
          <div className="w-16 h-16 rounded-2xl bg-yellow-400 text-neutral-900 font-black text-xl flex items-center justify-center mx-auto mb-3 shadow-sm">
            {getInitials(pendingAdminUser)}
          </div>
          <h2 className="text-xl font-bold text-neutral-900">
            Halo, {pendingAdminUser.nama}
          </h2>
          <p className="text-xs text-neutral-500 mt-1">
            Akun kamu memiliki 2 hak akses. Pilih mode masuk untuk sesi ini:
          </p>
        </div>

        <div className="space-y-3">
          <button
            onClick={() => onLoginSuccess(pendingAdminUser, 'asisten')}
            className="w-full p-4 rounded-2xl border-2 border-neutral-200 hover:border-yellow-400 bg-white text-left flex items-center justify-between transition group"
          >
            <div>
              <p className="font-bold text-neutral-900 text-sm">
                Masuk sebagai Asisten Lab
              </p>
              <p className="text-xs text-neutral-500 mt-0.5">
                Divisi {pendingAdminUser.asisten_divisi} &middot; Scan QR Absensi &amp; Jadwal
              </p>
            </div>
            <ChevronRight size={20} className="text-neutral-400 group-hover:text-yellow-500" />
          </button>

          <button
            onClick={() => onLoginSuccess(pendingAdminUser, 'admin')}
            className="w-full p-4 rounded-2xl bg-neutral-900 hover:bg-neutral-800 text-left flex items-center justify-between transition shadow-md"
          >
            <div>
              <p className="font-bold text-yellow-400 text-sm flex items-center gap-1.5">
                <Crown size={15} /> Masuk sebagai Admin
              </p>
              <p className="text-xs text-neutral-300 mt-0.5">
                Divisi {pendingAdminUser.admin_divisi?.replace('_', ' ')} &middot; Buat Rapat, QR &amp; Laporan
              </p>
            </div>
            <ChevronRight size={20} className="text-yellow-400" />
          </button>
        </div>

        <button
          onClick={() => {
            window.localStorage.removeItem('mobcom_user');
            setPendingAdminUser(null);
          }}
          className="mt-6 text-xs text-neutral-400 hover:text-neutral-600 text-center"
        >
          &larr; Gunakan akun lain
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-full flex flex-col bg-white">
      <div className="flex-1 flex flex-col justify-center px-8 pb-10">
        <div className="flex flex-col items-center mb-8">
          <Logo wide />
          <h1 className="text-2xl font-black text-neutral-900 mt-4 tracking-tight">MOBCOMS</h1>
          <p className="text-sm text-neutral-500 text-center mt-1">
            Manajemen Operasional &amp; Komunikasi Laboratorium
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-sm font-medium text-neutral-700 mb-1.5 block">NIM</label>
            <div className="flex items-center gap-2 border border-neutral-200 rounded-xl px-4 py-3">
              <UserCheck size={18} className="text-neutral-400" />
              <input
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="Masukkan NIM kamu"
                className="flex-1 outline-none text-sm"
                required
              />
            </div>
          </div>

          <div>
            <label className="text-sm font-medium text-neutral-700 mb-1.5 block">Password</label>
            <div className="flex items-center gap-2 border border-neutral-200 rounded-xl px-4 py-3">
              <Lock size={18} className="text-neutral-400" />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password"
                className="flex-1 outline-none text-sm"
                required
              />
              <button type="button" onClick={() => setShowPassword((s) => !s)}>
                {showPassword ? <EyeOff size={18} className="text-neutral-400" /> : <Eye size={18} className="text-neutral-400" />}
              </button>
            </div>
          </div>

          {errorMessage && <p className="text-sm text-red-500">{errorMessage}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-yellow-400 hover:bg-yellow-500 transition-colors text-neutral-900 font-bold py-3.5 rounded-xl disabled:opacity-50"
          >
            {loading ? 'Memverifikasi...' : 'Login'}
          </button>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------- */
/*  Komponen Scan QR + Geofencing GPS + Selfie Kamera Depan              */
/* -------------------------------------------------------------------- */

function AsistenScan({ user, onBack, onAttendanceSuccess }) {
  const [step, setStep] = useState('PERMISSION');
  const [coords, setCoords] = useState(null);
  const [distance, setDistance] = useState(0);
  const [matchedEvent, setMatchedEvent] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const qrScannerRef = useRef(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  const requestLocationAndStartScan = () => {
    setErrorMsg('');
    if (!navigator.geolocation) {
      setErrorMsg('Browser tidak mendukung GPS.');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setStep('SCAN_QR');
      },
      () => {
        setErrorMsg('Izin lokasi ditolak! Aktifkan GPS & izinkan lokasi untuk absen.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  useEffect(() => {
    if (step !== 'SCAN_QR') return;

    const html5QrCode = new Html5Qrcode('qr-reader');
    qrScannerRef.current = html5QrCode;

    html5QrCode
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        async (decodedText) => {
          await html5QrCode.stop();
          await validateQrAndLocation(decodedText);
        },
        () => {}
      )
      .catch(() => {
        setErrorMsg('Gagal membuka kamera belakang. Pastikan izin kamera diizinkan.');
      });

    return () => {
      if (qrScannerRef.current?.isScanning) {
        qrScannerRef.current.stop().catch(() => {});
      }
    };
  }, [step]);

  const validateQrAndLocation = async (qrToken) => {
    try {
      const { data: event, error } = await supabase
        .from('events')
        .select('*')
        .eq('qr_token', qrToken.trim())
        .single();

      if (error || !event) {
        setErrorMsg('QR Code tidak valid atau jadwal tidak ditemukan.');
        setStep('PERMISSION');
        return;
      }

      if (new Date(event.qr_expires_at) < new Date()) {
        setErrorMsg('QR Code absensi sudah kadaluarsa.');
        setStep('PERMISSION');
        return;
      }

      const dist = calculateDistanceMeters(coords.lat, coords.lng, event.target_lat, event.target_lng);
      if (dist > event.radius_meters) {
        setErrorMsg(`Kamu di luar area lab (${Math.round(dist)}m dari titik rapat, maksimal ${event.radius_meters}m).`);
        setStep('PERMISSION');
        return;
      }

      setDistance(dist);
      setMatchedEvent(event);
      setStep('SELFIE');
    } catch {
      setErrorMsg('Terjadi kesalahan validasi QR.');
      setStep('PERMISSION');
    }
  };

  useEffect(() => {
    if (step !== 'SELFIE') return;

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'user' }, audio: false })
      .then((stream) => {
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
      })
      .catch(() => {
        setErrorMsg('Gagal membuka kamera depan untuk selfie.');
      });

    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [step]);

  const captureAndSubmit = async () => {
    if (!videoRef.current || !canvasRef.current) return;
    setStep('SUBMITTING');

    try {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      canvas.width = video.videoWidth || 480;
      canvas.height = video.videoHeight || 640;

      const ctx = canvas.getContext('2d');
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      streamRef.current?.getTracks().forEach((t) => t.stop());

      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.8));
      const identifierTag = user.kode_asisten || user.nim;
      const fileName = `${matchedEvent.id}-${identifierTag}-${Date.now()}.jpg`;

      const { error: uploadErr } = await supabase.storage
        .from('selfies')
        .upload(fileName, blob, { contentType: 'image/jpeg' });

      if (uploadErr) throw uploadErr;

      const { data: urlData } = supabase.storage.from('selfies').getPublicUrl(fileName);

      const { error: insertErr } = await supabase.from('attendances').insert({
        event_id: matchedEvent.id,
        user_id: user.id,
        user_lat: coords.lat,
        user_lng: coords.lng,
        distance_meters: distance,
        selfie_url: urlData.publicUrl,
        status: 'HADIR',
      });

      if (insertErr) {
        if (insertErr.code === '23505') throw new Error('Kamu sudah absen untuk rapat ini.');
        throw insertErr;
      }

      setStep('DONE');
      if (onAttendanceSuccess) onAttendanceSuccess();
    } catch (err) {
      setErrorMsg(err.message || 'Gagal mengirim absensi.');
      setStep('PERMISSION');
    }
  };

  return (
    <div className="min-h-full flex flex-col bg-neutral-900 text-white">
      <TopBar title="Scan QR Absensi" onBack={onBack} />
      <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
        {errorMsg && (
          <div className="mb-4 p-3 bg-red-500/20 border border-red-500 text-red-200 text-xs rounded-xl">
            {errorMsg}
          </div>
        )}

        {step === 'PERMISSION' && (
          <div className="bg-neutral-800 p-6 rounded-2xl space-y-4 w-full">
            <div className="text-4xl">📍📷</div>
            <h3 className="text-base font-bold">Validasi Lokasi &amp; Kamera</h3>
            <p className="text-xs text-neutral-300 leading-relaxed">
              Izinkan akses GPS dan Kamera untuk memastikan kamu berada di area Mobile Communication Lab.
            </p>
            <button onClick={requestLocationAndStartScan} className="w-full py-3 bg-yellow-400 text-neutral-900 font-bold text-sm rounded-xl">
              Izinkan &amp; Mulai Scan QR
            </button>
          </div>
        )}

        {step === 'SCAN_QR' && (
          <div className="w-full space-y-3">
            <p className="text-xs text-yellow-400">
              GPS Terkunci ({coords?.lat.toFixed(5)}, {coords?.lng.toFixed(5)})
            </p>
            <div id="qr-reader" className="w-full rounded-2xl overflow-hidden border-2 border-yellow-400" />
            <p className="text-xs text-neutral-400">Arahkan kamera ke QR Code rapat yang ditampilkan Admin</p>
          </div>
        )}

        {step === 'SELFIE' && (
          <div className="w-full space-y-4">
            <div className="bg-emerald-500/20 border border-emerald-500 p-2.5 rounded-xl text-xs text-emerald-200">
              ✓ Lokasi valid ({Math.round(distance)}m) &middot; <b>{matchedEvent?.title}</b>
            </div>
            <video ref={videoRef} autoPlay playsInline className="w-56 h-56 mx-auto rounded-full object-cover border-4 border-yellow-400 scale-x-[-1]" />
            <canvas ref={canvasRef} className="hidden" />
            <button onClick={captureAndSubmit} className="w-full py-3 bg-yellow-400 text-neutral-900 font-bold text-sm rounded-xl">
              📸 Ambil Selfie &amp; Konfirmasi Hadir
            </button>
          </div>
        )}

        {step === 'SUBMITTING' && (
          <p className="text-sm text-yellow-400 animate-pulse">Mengunggah selfie &amp; mencatat kehadiran...</p>
        )}

        {step === 'DONE' && (
          <div className="bg-neutral-800 p-6 rounded-2xl space-y-4 w-full">
            <div className="text-4xl">✅</div>
            <h3 className="text-lg font-bold text-emerald-400">Absensi Berhasil!</h3>
            <p className="text-xs text-neutral-300">Kehadiran kamu di <b>{matchedEvent?.title}</b> telah tercatat realtime.</p>
            <button onClick={onBack} className="w-full py-3 bg-yellow-400 text-neutral-900 font-bold text-sm rounded-xl">
              Selesai
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------- */
/*  Layar Profil Asisten (NIM Tetap, Edit Nama, Foto Profil, Password)   */
/* -------------------------------------------------------------------- */

function AsistenProfil({ user, onUpdateUser, onLogout }) {
  const [avatarUrl, setAvatarUrl] = useState(user?.avatar_url || null);
  const [uploading, setUploading] = useState(false);

  const [showEditProfile, setShowEditProfile] = useState(false);
  const [editedName, setEditedName] = useState(user?.nama || '');

  const [showPassForm, setShowPassForm] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const fileInputRef = useRef(null);

  const divisi = resolveDivisionFromNim(user?.nim, user?.asisten_divisi);

  const handleUploadAvatar = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setStatusMsg('');
    try {
      const ext = file.name.split('.').pop();
      const identifierTag = user.kode_asisten || user.nim;
      const filePath = `${identifierTag}-${Date.now()}.${ext}`;

      const { error: uploadErr } = await supabase.storage
        .from('avatar')
        .upload(filePath, file, { upsert: true });

      if (uploadErr) throw uploadErr;

      const { data: urlData } = supabase.storage.from('avatar').getPublicUrl(filePath);
      const publicUrl = urlData.publicUrl;

      const { error: dbErr } = await supabase
        .from('users')
        .update({ avatar_url: publicUrl })
        .eq('id', user.id);

      if (dbErr) throw dbErr;

      setAvatarUrl(publicUrl);
      const updatedUser = { ...user, avatar_url: publicUrl };
      window.localStorage.setItem('mobcom_user', JSON.stringify(updatedUser));
      onUpdateUser(updatedUser);
      setStatusMsg('Foto profil berhasil diperbarui!');
    } catch (err) {
      setStatusMsg('Gagal upload foto: ' + err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleUpdateName = async (e) => {
    e.preventDefault();
    if (!editedName.trim()) return;

    const { error } = await supabase
      .from('users')
      .update({ nama: editedName.trim() })
      .eq('id', user.id);

    if (!error) {
      const updatedUser = { ...user, nama: editedName.trim() };
      window.localStorage.setItem('mobcom_user', JSON.stringify(updatedUser));
      onUpdateUser(updatedUser);
      setStatusMsg('Nama profil berhasil diperbarui!');
      setShowEditProfile(false);
    } else {
      setStatusMsg('Gagal memperbarui nama.');
    }
  };

  const handleUpdatePassword = async (e) => {
    e.preventDefault();
    if (newPassword.trim().length < 6) {
      setStatusMsg('Password minimal 6 karakter.');
      return;
    }
    if (newPassword.trim() === user.nim) {
      setStatusMsg('Password baru tidak boleh sama dengan NIM.');
      return;
    }

    const { error } = await supabase
      .from('users')
      .update({ password_hash: newPassword.trim() })
      .eq('id', user.id);

    if (!error) {
      const updatedUser = { ...user, password_hash: newPassword.trim() };
      window.localStorage.setItem('mobcom_user', JSON.stringify(updatedUser));
      onUpdateUser(updatedUser);
      setStatusMsg('Password berhasil diubah!');
      setNewPassword('');
      setShowPassForm(false);
    } else {
      setStatusMsg('Gagal mengubah password.');
    }
  };

  return (
    <div className="px-5 pt-6 pb-8 flex flex-col items-center">
      <div className="relative mb-3">
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt={user?.nama}
            className="w-24 h-24 rounded-full object-cover border-4 border-yellow-400 shadow"
          />
        ) : (
          <div className="w-24 h-24 rounded-full bg-yellow-400 flex items-center justify-center text-neutral-900 text-2xl font-bold shadow">
            {getInitials(user)}
          </div>
        )}
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="absolute bottom-0 right-0 p-2 rounded-full bg-neutral-900 text-yellow-400 shadow hover:bg-neutral-800"
          title="Ubah Foto Profil"
        >
          <Camera size={15} />
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleUploadAvatar}
          className="hidden"
        />
      </div>

      <p className="font-bold text-neutral-900 text-lg text-center">{user?.nama}</p>
      <p className="text-xs text-neutral-500 mt-0.5 font-mono">
        {user?.kode_asisten ? `${user.kode_asisten} · ` : ''}NIM {user?.nim}
      </p>

      <div className="flex flex-wrap justify-center gap-2 mt-3 mb-5">
        <span className="px-3 py-1 rounded-full bg-yellow-100 text-yellow-800 text-xs font-bold">
          Divisi {divisi}
        </span>
        {user?.is_admin && (
          <span className="px-3 py-1 rounded-full bg-neutral-900 text-yellow-400 text-xs font-bold">
            Admin &middot; {user?.admin_divisi?.replace('_', ' ')}
          </span>
        )}
      </div>

      {statusMsg && (
        <div className="w-full mb-4 p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs text-center">
          {statusMsg}
        </div>
      )}

      <div className="w-full bg-white border border-neutral-200 rounded-2xl divide-y divide-neutral-100 mb-5">
        <button
          onClick={() => fileInputRef.current?.click()}
          className="w-full px-4 py-3.5 flex items-center justify-between text-left text-sm font-medium text-neutral-800 hover:bg-neutral-50"
        >
          <span>{uploading ? 'Mengunggah foto...' : 'Edit Foto Profil'}</span>
          <ChevronRight size={16} className="text-neutral-400" />
        </button>

        <button
          onClick={() => setShowEditProfile((s) => !s)}
          className="w-full px-4 py-3.5 flex items-center justify-between text-left text-sm font-medium text-neutral-800 hover:bg-neutral-50"
        >
          <span>Edit Data Profil</span>
          <ChevronRight size={16} className="text-neutral-400" />
        </button>
        {showEditProfile && (
          <form onSubmit={handleUpdateName} className="p-4 bg-neutral-50 space-y-2.5">
            <div>
              <label className="text-[11px] font-semibold text-neutral-500 block mb-1">NIM (Tidak dapat diubah)</label>
              <input
                value={user?.nim}
                disabled
                className="w-full border border-neutral-200 rounded-xl px-3 py-2 text-xs bg-neutral-100 text-neutral-500 font-mono"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-neutral-500 block mb-1">Nama Lengkap</label>
              <input
                type="text"
                value={editedName}
                onChange={(e) => setEditedName(e.target.value)}
                className="w-full border border-neutral-200 rounded-xl px-3 py-2 text-sm outline-none bg-white"
                required
              />
            </div>
            <button type="submit" className="w-full py-2 bg-yellow-400 text-neutral-900 font-bold text-xs rounded-xl">
              Simpan Perubahan Profil
            </button>
          </form>
        )}

        <button
          onClick={() => setShowPassForm((s) => !s)}
          className="w-full px-4 py-3.5 flex items-center justify-between text-left text-sm font-medium text-neutral-800 hover:bg-neutral-50"
        >
          <span>Ubah Password</span>
          <ChevronRight size={16} className="text-neutral-400" />
        </button>
        {showPassForm && (
          <form onSubmit={handleUpdatePassword} className="p-4 bg-neutral-50 space-y-2.5">
            <input
              type="password"
              placeholder="Password baru (min. 6 karakter)"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full border border-neutral-200 rounded-xl px-3 py-2 text-sm outline-none bg-white"
              required
            />
            <button type="submit" className="w-full py-2 bg-yellow-400 text-neutral-900 font-bold text-xs rounded-xl">
              Simpan Password Baru
            </button>
          </form>
        )}
      </div>

      <button
        onClick={onLogout}
        className="w-full flex items-center justify-center gap-2 text-red-500 font-semibold text-sm border border-red-200 bg-white rounded-xl py-3"
      >
        <LogOut size={16} /> Keluar
      </button>
    </div>
  );
}

/* -------------------------------------------------------------------- */
/*  Asisten App (Beranda, Jadwal, Riwayat, Profil)                       */
/* -------------------------------------------------------------------- */

function AsistenApp({ user, onUpdateUser, events, myAttendances, onRefreshData, onSwitchMode, onLogout }) {
  const [tab, setTab] = useState('beranda');
  const [showScan, setShowScan] = useState(false);

  if (showScan) {
    return (
      <AsistenScan
        user={user}
        onBack={() => setShowScan(false)}
        onAttendanceSuccess={onRefreshData}
      />
    );
  }

  const upcomingEvents = events.filter((e) => new Date(e.event_date) >= new Date());
  const nearest = upcomingEvents[0] || events[0] || null;
  const titles = { jadwal: 'Jadwal Rapat', riwayat: 'Riwayat Absensi', profil: 'Profil' };

  return (
    <div className="flex flex-col h-full bg-neutral-50">
      <BrandBar user={user} activeMode="asisten" onSwitchMode={onSwitchMode} />
      {tab !== 'beranda' && <TopBar title={titles[tab]} />}

      <div className="flex-1 overflow-y-auto">
        {tab === 'beranda' && (
          <div className="pb-4">
            <div className="bg-yellow-400 px-5 pt-6 pb-8 rounded-b-3xl">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-neutral-900 font-bold text-lg">Halo, {getDisplayLabel(user)} 👋</p>
                  <p className="text-neutral-800/80 text-xs font-medium">
                    Asisten Divisi {resolveDivisionFromNim(user?.nim, user?.asisten_divisi)}
                  </p>
                </div>
                <button className="p-2 bg-white/40 rounded-full">
                  <Bell size={20} className="text-neutral-900" />
                </button>
              </div>
            </div>

            <div className="px-5 -mt-5 space-y-4">
              <div className="bg-white rounded-2xl border border-neutral-200 p-4 shadow-sm">
                <p className="text-xs font-semibold text-neutral-400 mb-2">RAPAT TERDEKAT</p>
                {nearest ? (
                  <>
                    <p className="font-bold text-neutral-900 text-sm mb-1">{nearest.title}</p>
                    <div className="flex items-start gap-2 text-xs text-neutral-600 mb-3">
                      <Calendar size={14} className="mt-0.5 text-yellow-500 shrink-0" />
                      <span>{formatTanggalWIB(nearest.event_date)}</span>
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-neutral-400 mb-3">Belum ada jadwal rapat.</p>
                )}
                <button onClick={() => setTab('jadwal')} className="w-full bg-yellow-400 text-neutral-900 font-semibold py-2.5 rounded-xl text-sm">
                  Lihat Semua Jadwal
                </button>
              </div>

              <div>
                <p className="text-sm font-semibold text-neutral-700 mb-2">Statistik Kehadiran</p>
                <div className="flex gap-3">
                  <StatChip label="Hadir" value={myAttendances.length} tone="green" />
                  <StatChip label="Izin" value="0" />
                  <StatChip label="Alpha" value="0" tone="red" />
                </div>
              </div>

              <button onClick={() => setShowScan(true)} className="w-full bg-neutral-900 text-white font-semibold py-3.5 rounded-xl flex items-center justify-center gap-2 shadow">
                <QrCode size={18} className="text-yellow-400" />
                Scan QR Absensi
              </button>
            </div>
          </div>
        )}

        {tab === 'jadwal' && (
          <div className="px-5 mt-4 space-y-3 pb-4">
            {events.length === 0 && <p className="text-center text-sm text-neutral-400 py-10">Belum ada rapat dijadwalkan.</p>}
            {events.map((ev) => {
              const { day, month } = badgeParts(ev.event_date);
              return (
                <div key={ev.id} className="flex items-center gap-4 bg-white border border-neutral-200 rounded-2xl p-4">
                  <div className="flex flex-col items-center justify-center bg-yellow-100 text-neutral-900 rounded-xl w-14 h-14 shrink-0">
                    <span className="text-lg font-bold leading-none">{day}</span>
                    <span className="text-[11px] font-semibold">{month}</span>
                  </div>
                  <div>
                    <p className="font-semibold text-neutral-900 text-sm">{ev.title}</p>
                    <p className="text-xs text-neutral-500 mt-0.5">{formatTanggalWIB(ev.event_date)}</p>
                    {ev.description && <p className="text-xs text-neutral-400 mt-0.5">{ev.description}</p>}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'riwayat' && (
          <div className="px-5 pt-5 space-y-3 pb-4">
            {myAttendances.length === 0 && (
              <p className="text-center text-sm text-neutral-400 py-10">Belum ada riwayat absensi.</p>
            )}
            {myAttendances.map((att) => (
              <div key={att.id} className="flex items-center justify-between bg-white border border-neutral-200 rounded-xl px-4 py-3">
                <div>
                  <p className="text-sm font-semibold text-neutral-900">{att.events?.title || 'Rapat Lab'}</p>
                  <p className="text-xs text-neutral-500">{formatTanggalWIB(att.scan_time)}</p>
                </div>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700">
                  {att.status}
                </span>
              </div>
            ))}
          </div>
        )}

        {tab === 'profil' && (
          <AsistenProfil user={user} onUpdateUser={onUpdateUser} onLogout={onLogout} />
        )}
      </div>

      <BottomNav
        tabs={[
          { key: 'beranda', label: 'Beranda', icon: Home },
          { key: 'jadwal', label: 'Jadwal', icon: Calendar },
          { key: 'riwayat', label: 'Riwayat', icon: Clock },
          { key: 'profil', label: 'Profil', icon: User },
        ]}
        active={tab}
        onChange={setTab}
      />
    </div>
  );
}

/* -------------------------------------------------------------------- */
/*  Admin App (Buat Rapat + Auto GPS, Generate QR Asli, Live Absensi)    */
/* -------------------------------------------------------------------- */

function AdminApp({ user, events, liveAttendances, onSwitchMode, onLogout }) {
  const [view, setView] = useState('dashboard');
  const [judul, setJudul] = useState('Pleno 1: BAHAS OPEN RECRUITMENT');
  const [tanggal, setTanggal] = useState('2026-12-01');
  const [waktu, setWaktu] = useState('19:00');
  const [deskripsi, setDeskripsi] = useState('');
  const [radius, setRadius] = useState(50);
  const [savingEvent, setSavingEvent] = useState(false);

  const activeEvent = events[0] || null;

  const handleCreateEvent = async () => {
    if (!judul || !tanggal || !waktu) return;
    setSavingEvent(true);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const eventDate = new Date(`${tanggal}T${waktu}:00`).toISOString();
        const qrExpires = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
        const qrToken = `MOBCOM-${Date.now()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;

        await supabase.from('events').insert({
          title: judul.trim(),
          description: deskripsi.trim(),
          event_date: eventDate,
          created_by: user.id,
          qr_token: qrToken,
          qr_expires_at: qrExpires,
          target_lat: pos.coords.latitude,
          target_lng: pos.coords.longitude,
          radius_meters: Number(radius) || 50,
        });

        setSavingEvent(false);
        setView('qrRapat');
      },
      () => {
        alert('Aktifkan izin lokasi GPS di browser untuk menentukan titik lokasi rapat!');
        setSavingEvent(false);
      },
      { enableHighAccuracy: true }
    );
  };

  return (
    <div className="flex flex-col h-full bg-neutral-50">
      <BrandBar user={user} activeMode="admin" onSwitchMode={onSwitchMode} />

      <div className="flex-1 overflow-y-auto">
        {view === 'dashboard' && (
          <div className="pb-4">
            <div className="bg-yellow-400 px-5 pt-6 pb-8 rounded-b-3xl">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <p className="text-neutral-900 font-bold text-lg flex items-center gap-1.5">
                    Halo, {getDisplayLabel(user)} <Crown size={16} />
                  </p>
                  <p className="text-neutral-800/80 text-xs font-semibold">
                    Admin Divisi {user?.admin_divisi?.replace('_', ' ')}
                  </p>
                </div>
              </div>
              <div className="flex gap-3">
                <div className="flex-1 bg-white/80 rounded-xl py-2.5 text-center">
                  <p className="text-lg font-bold text-neutral-900">{events.length}</p>
                  <p className="text-[11px] text-neutral-700">Total Rapat</p>
                </div>
                <div className="flex-1 bg-white/80 rounded-xl py-2.5 text-center">
                  <p className="text-lg font-bold text-emerald-700">{liveAttendances.length}</p>
                  <p className="text-[11px] text-neutral-700">Absen Masuk</p>
                </div>
              </div>
            </div>

            <div className="px-5 -mt-5 space-y-5">
              <div className="bg-white rounded-2xl border border-neutral-200 p-4 shadow-sm">
                <p className="text-xs font-semibold text-neutral-400 mb-1">QR RAPAT AKTIF</p>
                {activeEvent ? (
                  <>
                    <p className="font-bold text-neutral-900 text-sm">{activeEvent.title}</p>
                    <p className="text-xs text-neutral-500 mb-3">{formatTanggalWIB(activeEvent.event_date)}</p>
                  </>
                ) : (
                  <p className="text-sm text-neutral-400 mb-3">Belum ada rapat aktif.</p>
                )}
                <button onClick={() => setView('qrRapat')} className="w-full bg-yellow-400 text-neutral-900 font-semibold py-2.5 rounded-xl text-sm">
                  Tampilkan QR Code Absensi
                </button>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <button onClick={() => setView('buatRapat')} className="flex flex-col items-center gap-1.5 bg-white p-3 rounded-2xl border border-neutral-200">
                  <Calendar size={20} className="text-yellow-600" />
                  <span className="text-[11px] font-semibold text-neutral-700">Buat Rapat</span>
                </button>
                <button onClick={() => setView('qrRapat')} className="flex flex-col items-center gap-1.5 bg-white p-3 rounded-2xl border border-neutral-200">
                  <QrCode size={20} className="text-yellow-600" />
                  <span className="text-[11px] font-semibold text-neutral-700">QR Absen</span>
                </button>
                <button onClick={() => setView('dataAbsensi')} className="flex flex-col items-center gap-1.5 bg-white p-3 rounded-2xl border border-neutral-200">
                  <FileText size={20} className="text-yellow-600" />
                  <span className="text-[11px] font-semibold text-neutral-700">Live Laporan</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {view === 'buatRapat' && (
          <div>
            <TopBar title="Buat Jadwal Rapat" onBack={() => setView('dashboard')} />
            <div className="px-5 py-5 space-y-4">
              <div>
                <label className="text-xs font-semibold text-neutral-600 block mb-1">Judul Rapat</label>
                <input value={judul} onChange={(e) => setJudul(e.target.value)} className="w-full border border-neutral-200 rounded-xl px-4 py-3 text-sm bg-white" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-neutral-600 block mb-1">Tanggal</label>
                  <input type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} className="w-full border border-neutral-200 rounded-xl px-3 py-3 text-sm bg-white" />
                </div>
                <div>
                  <label className="text-xs font-semibold text-neutral-600 block mb-1">Waktu</label>
                  <input type="time" value={waktu} onChange={(e) => setWaktu(e.target.value)} className="w-full border border-neutral-200 rounded-xl px-3 py-3 text-sm bg-white" />
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-neutral-600 block mb-1">Radius Maksimal Absen (Meter)</label>
                <input type="number" value={radius} onChange={(e) => setRadius(e.target.value)} className="w-full border border-neutral-200 rounded-xl px-4 py-3 text-sm bg-white" />
              </div>
              <div>
                <label className="text-xs font-semibold text-neutral-600 block mb-1">Deskripsi</label>
                <textarea value={deskripsi} onChange={(e) => setDeskripsi(e.target.value)} rows={2} placeholder="Catatan agenda rapat..." className="w-full border border-neutral-200 rounded-xl px-4 py-3 text-sm bg-white" />
              </div>
              <button
                onClick={handleCreateEvent}
                disabled={savingEvent}
                className="w-full bg-yellow-400 text-neutral-900 font-bold py-3.5 rounded-xl text-sm"
              >
                {savingEvent ? 'Mengunci GPS & Membuat QR...' : 'Simpan Jadwal & Generate QR'}
              </button>
            </div>
          </div>
        )}

        {view === 'qrRapat' && (
          <div>
            <TopBar title="QR Absensi Realtime" onBack={() => setView('dashboard')} />
            <div className="px-5 py-5">
              {activeEvent ? (
                <div className="bg-white border border-neutral-200 rounded-2xl p-5 text-center space-y-3">
                  <span className="inline-block text-xs font-semibold px-3 py-1 rounded-full bg-emerald-100 text-emerald-700">
                    Siap Di-Scan Asisten
                  </span>
                  <p className="font-bold text-neutral-900">{activeEvent.title}</p>
                  <p className="text-xs text-neutral-500">{formatTanggalWIB(activeEvent.event_date)}</p>

                  <div className="p-4 bg-white border-2 border-neutral-900 rounded-2xl inline-block mx-auto">
                    <QRCodeSVG value={activeEvent.qr_token} size={180} />
                  </div>

                  <p className="text-[11px] text-neutral-400">
                    Radius Geofencing: {activeEvent.radius_meters}m dari titik lokasi
                  </p>
                </div>
              ) : (
                <p className="text-center text-sm text-neutral-400 py-10">Buat rapat terlebih dahulu untuk memunculkan QR.</p>
              )}
            </div>
          </div>
        )}

        {view === 'dataAbsensi' && (
          <div>
            <TopBar title="Laporan Absensi Realtime" onBack={() => setView('dashboard')} />
            <div className="px-5 py-4 space-y-3">
              {liveAttendances.length === 0 && (
                <p className="text-center text-sm text-neutral-400 py-10">Belum ada asisten yang melakukan scan absen.</p>
              )}
              {liveAttendances.map((item) => (
                <div key={item.id} className="flex items-center justify-between bg-white border border-neutral-200 rounded-xl p-3">
                  <div className="flex items-center gap-3">
                    <img src={item.selfie_url} alt="Selfie" className="w-11 h-11 rounded-full object-cover border" />
                    <div>
                      <p className="text-sm font-bold text-neutral-900">
                        {item.users?.kode_asisten ? `${item.users.kode_asisten} - ` : ''}{item.users?.nama}
                      </p>
                      <p className="text-[11px] text-neutral-500">
                        Divisi {item.users?.asisten_divisi} &middot; Jarak {Math.round(item.distance_meters)}m
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700">
                    {item.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {view === 'dashboard' && (
        <div className="px-5 py-3 border-t border-neutral-200 bg-white">
          <button onClick={onLogout} className="w-full flex items-center justify-center gap-2 text-red-500 font-semibold text-sm">
            <LogOut size={16} /> Keluar
          </button>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------- */
/*  Root Component (Realtime Subscription Supabase)                      */
/* -------------------------------------------------------------------- */

export default function MobcomApp() {
  const [user, setUser] = useState(null);
  const [mode, setMode] = useState('asisten');
  const [events, setEvents] = useState([]);
  const [liveAttendances, setLiveAttendances] = useState([]);
  const [myAttendances, setMyAttendances] = useState([]);

  useEffect(() => {
    const saved = window.localStorage.getItem('mobcom_user');
    if (saved) {
      try {
        setUser(JSON.parse(saved));
      } catch {}
    }
  }, []);

  const fetchAllData = async (currentUser) => {
    const { data: evData } = await supabase
      .from('events')
      .select('*')
      .order('created_at', { ascending: false });
    if (evData) setEvents(evData);

    const { data: attData } = await supabase
      .from('attendances')
      .select('*, users(nama, kode_asisten, nim, asisten_divisi), events(title)')
      .order('scan_time', { ascending: false });
    if (attData) {
      setLiveAttendances(attData);
      if (currentUser) {
        setMyAttendances(attData.filter((a) => a.user_id === currentUser.id));
      }
    }
  };

  useEffect(() => {
    if (!user) return;
    fetchAllData(user);

    const channel = supabase
      .channel('mobcom-realtime-all')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'events' }, () => {
        fetchAllData(user);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attendances' }, () => {
        fetchAllData(user);
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user]);

  const handleLogout = () => {
    window.localStorage.removeItem('mobcom_user');
    setUser(null);
    setMode('asisten');
  };

  return (
    <div className="min-h-screen bg-neutral-200 flex items-center justify-center py-6">
      <div className="w-full max-w-[400px] h-[820px] bg-white rounded-[2rem] shadow-xl overflow-hidden flex flex-col">
        {!user && (
          <LoginScreen
            onLoginSuccess={(loggedUser, selectedMode = 'asisten') => {
              setUser(loggedUser);
              setMode(selectedMode);
            }}
          />
        )}
        {user && mode === 'asisten' && (
          <AsistenApp
            user={user}
            onUpdateUser={setUser}
            events={events}
            myAttendances={myAttendances}
            onRefreshData={() => fetchAllData(user)}
            onSwitchMode={() => setMode('admin')}
            onLogout={handleLogout}
          />
        )}
        {user && mode === 'admin' && (
          <AdminApp
            user={user}
            events={events}
            liveAttendances={liveAttendances}
            onSwitchMode={() => setMode('asisten')}
            onLogout={handleLogout}
          />
        )}
      </div>
    </div>
  );
}