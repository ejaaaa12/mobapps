'use client';

import { useState, useEffect, useRef } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { supabase } from '@/lib/supabase';

// Rumus Haversine untuk menghitung jarak koordinat GPS (dalam meter)
function calculateDistanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371e3; // Radius bumi dalam meter
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export default function AttendanceScanner({ user, onSuccess, onClose }) {
  const [step, setStep] = useState('PERMISSION'); // PERMISSION | SCAN_QR | SELFIE | SUBMITTING | DONE
  const [coords, setCoords] = useState(null);
  const [distance, setDistance] = useState(0);
  const [matchedEvent, setMatchedEvent] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const qrScannerRef = useRef(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  // Langkah 1: Minta izin Lokasi GPS
  const requestLocationAndStartScan = () => {
    setErrorMsg('');
    if (!navigator.geolocation) {
      setErrorMsg('Browser tidak mendukung fitur GPS.');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setCoords({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
        setStep('SCAN_QR');
      },
      () => {
        setErrorMsg(
          'Izin lokasi ditolak! Aktifkan GPS dan izinkan lokasi di browser untuk absen.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Langkah 2: Jalankan Kamera Belakang untuk Scan QR
  useEffect(() => {
    if (step !== 'SCAN_QR') return;

    const html5QrCode = new Html5Qrcode('qr-reader');
    qrScannerRef.current = html5QrCode;

    html5QrCode
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        async (decodedText) => {
          // Hentikan scanner segera setelah QR terbaca
          await html5QrCode.stop();
          await validateQrAndLocation(decodedText);
        },
        () => {}
      )
      .catch(() => {
        setErrorMsg('Gagal mengakses kamera belakang. Pastikan izin kamera aktif.');
      });

    return () => {
      if (qrScannerRef.current?.isScanning) {
        qrScannerRef.current.stop().catch(() => {});
      }
    };
  }, [step]);

  // Validasi Token QR & Jarak Geofencing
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

      // Cek apakah QR sudah kadaluarsa
      if (new Date(event.qr_expires_at) < new Date()) {
        setErrorMsg('QR Code absensi sudah kadaluarsa.');
        setStep('PERMISSION');
        return;
      }

      // Hitung jarak posisi asisten dengan lokasi rapat
      const dist = calculateDistanceMeters(
        coords.lat,
        coords.lng,
        event.target_lat,
        event.target_lng
      );

      if (dist > event.radius_meters) {
        setErrorMsg(
          `Kamu berada di luar area absen (${Math.round(
            dist
          )}m dari lokasi, maksimal ${event.radius_meters}m).`
        );
        setStep('PERMISSION');
        return;
      }

      // Lolos validasi QR & GPS -> Lanjut ke Selfie Kamera Depan
      setDistance(dist);
      setMatchedEvent(event);
      setStep('SELFIE');
    } catch (err) {
      setErrorMsg('Terjadi kesalahan saat memvalidasi QR.');
      setStep('PERMISSION');
    }
  };

  // Langkah 3: Nyalakan Kamera Depan untuk Verifikasi Selfie
  useEffect(() => {
    if (step !== 'SELFIE') return;

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'user' }, audio: false })
      .then((stream) => {
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      })
      .catch(() => {
        setErrorMsg('Gagal membuka kamera depan untuk verifikasi selfie.');
      });

    return () => {
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, [step]);

  // Jepret Selfie dari Video Canvas & Kirim Absensi ke Supabase
  const captureAndSubmitAttendance = async () => {
    if (!videoRef.current || !canvasRef.current) return;
    setStep('SUBMITTING');

    try {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      canvas.width = video.videoWidth || 480;
      canvas.height = video.videoHeight || 640;

      const ctx = canvas.getContext('2d');
      // Mirror horizontal agar hasil selfie natural
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      // Matikan kamera depan
      streamRef.current?.getTracks().forEach((track) => track.stop());

      // Convert canvas ke Blob JPG
      const blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.8)
      );

      const fileName = `${matchedEvent.id}-${user.kode_asisten}-${Date.now()}.jpg`;
      const { error: uploadError } = await supabase.storage
        .from('selfies')
        .upload(fileName, blob, { contentType: 'image/jpeg' });

      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage
        .from('selfies')
        .getPublicUrl(fileName);

      // Simpan data absensi ke tabel attendances (memicu realtime di layar Admin)
      const { error: insertError } = await supabase.from('attendances').insert({
        event_id: matchedEvent.id,
        user_id: user.id,
        user_lat: coords.lat,
        user_lng: coords.lng,
        distance_meters: distance,
        selfie_url: urlData.publicUrl,
        status: 'HADIR',
      });

      if (insertError) {
        if (insertError.code === '23505') {
          throw new Error('Kamu sudah melakukan absensi untuk agenda ini.');
        }
        throw insertError;
      }

      setStep('DONE');
      if (onSuccess) onSuccess();
    } catch (err) {
      setErrorMsg(err.message || 'Gagal menyimpan absensi.');
      setStep('PERMISSION');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/95 flex flex-col justify-between p-5 text-white">
      {/* Header Modal */}
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-amber-400">Absensi QR & Lokasi</h2>
        <button
          onClick={onClose}
          className="px-3 py-1 bg-slate-800 rounded-lg text-sm text-gray-300"
        >
          Tutup ✕
        </button>
      </div>

      {/* Konten Utama */}
      <div className="my-auto flex flex-col items-center text-center">
        {errorMsg && (
          <div className="mb-4 p-3 bg-red-500/20 border border-red-500 text-red-200 text-xs rounded-xl max-w-sm">
            {errorMsg}
          </div>
        )}

        {step === 'PERMISSION' && (
          <div className="bg-slate-800 p-6 rounded-2xl max-w-sm space-y-4">
            <div className="text-4xl">📍📷</div>
            <h3 className="text-base font-bold">Izin Kamera & Lokasi Diperlukan</h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Sistem akan mengecek titik GPS kamu untuk memastikan berada di area
              Mobile Communication Lab sebelum memindai QR Code.
            </p>
            <button
              onClick={requestLocationAndStartScan}
              className="w-full py-3 bg-amber-400 text-slate-900 font-bold text-sm rounded-xl"
            >
              Izinkan Lokasi & Mulai Scan
            </button>
          </div>
        )}

        {step === 'SCAN_QR' && (
          <div className="w-full max-w-sm space-y-3">
            <p className="text-xs text-amber-300">
              GPS Terkunci ({coords?.lat.toFixed(5)}, {coords?.lng.toFixed(5)}) •
              Arahkan kamera ke QR Absen
            </p>
            <div
              id="qr-reader"
              className="w-full rounded-2xl overflow-hidden border-2 border-amber-400"
            />
          </div>
        )}

        {step === 'SELFIE' && (
          <div className="w-full max-w-sm space-y-4">
            <div className="bg-emerald-500/20 border border-emerald-500 p-2.5 rounded-xl text-xs text-emerald-200">
              ✓ Lokasi valid ({Math.round(distance)}m dari titik lab) untuk{' '}
              <b>{matchedEvent?.title}</b>
            </div>
            <p className="text-xs text-slate-300">
              Ambil selfie kamera depan untuk verifikasi kehadiran
            </p>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              className="w-64 h-64 mx-auto rounded-full object-cover border-4 border-amber-400 scale-x-[-1]"
            />
            <canvas ref={canvasRef} className="hidden" />
            <button
              onClick={captureAndSubmitAttendance}
              className="w-full py-3 bg-amber-400 text-slate-900 font-bold text-sm rounded-xl"
            >
              📸 Ambil Foto & Konfirmasi Hadir
            </button>
          </div>
        )}

        {step === 'SUBMITTING' && (
          <p className="text-sm text-amber-400 animate-pulse">
            Mengunggah verifikasi selfie & mencatat kehadiran...
          </p>
        )}

        {step === 'DONE' && (
          <div className="bg-slate-800 p-6 rounded-2xl max-w-sm space-y-4">
            <div className="text-4xl">✅</div>
            <h3 className="text-lg font-bold text-emerald-400">Absensi Berhasil!</h3>
            <p className="text-xs text-slate-300">
              Kehadiran kamu di <b>{matchedEvent?.title}</b> telah tercatat secara
              realtime.
            </p>
            <button
              onClick={onClose}
              className="w-full py-2.5 bg-amber-400 text-slate-900 font-bold text-sm rounded-xl"
            >
              Kembali ke Beranda
            </button>
          </div>
        )}
      </div>

      <div className="text-center text-[11px] text-slate-400">
        MobcomApps • Anti-Fake GPS & Live Camera Verification
      </div>
    </div>
  );
}