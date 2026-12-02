'use client';

import { useState, useEffect, useRef } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { supabase } from '@/lib/supabase';
import { TULT_COORDS, checkLocationWithinTULT } from '@/lib/locationConfig';

export default function AttendanceScanner({ user, onSuccess, onClose }) {
  // CHOICE | PERMISSION | SCAN_QR | SELFIE | LEAVE_FORM | SUBMITTING | DONE
  const [step, setStep] = useState('CHOICE');
  const [coords, setCoords] = useState(null);
  const [distance, setDistance] = useState(0);
  const [matchedEvent, setMatchedEvent] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  // State khusus untuk Izin / Sakit
  const [leaveStatus, setLeaveStatus] = useState('IZIN'); // 'IZIN' | 'SAKIT'
  const [activeEvents, setActiveEvents] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [reason, setReason] = useState('');
  const [loadingEvents, setLoadingEvents] = useState(false);

  const qrScannerRef = useRef(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  // Buka Form Izin / Sakit & muat daftar agenda aktif
  const openLeaveForm = async (type) => {
    setErrorMsg('');
    setLeaveStatus(type);
    setStep('LEAVE_FORM');
    setLoadingEvents(true);

    try {
      const nowIso = new Date().toISOString();
      const { data, error } = await supabase
        .from('events')
        .select('id, title, qr_expires_at')
        .gte('qr_expires_at', nowIso)
        .order('qr_expires_at', { ascending: true });

      if (error) throw error;
      setActiveEvents(data || []);
      if (data && data.length > 0) {
        setSelectedEventId(data[0].id);
      }
    } catch {
      setErrorMsg('Gagal memuat daftar agenda aktif.');
    } finally {
      setLoadingEvents(false);
    }
  };

  // Kirim pengajuan Izin / Sakit tanpa scan QR
  const submitLeaveRequest = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!selectedEventId) {
      setErrorMsg('Pilih agenda/event terlebih dahulu.');
      return;
    }
    if (!reason.trim()) {
      setErrorMsg('Harap isi keterangan atau alasan ketidakhadiran.');
      return;
    }

    setStep('SUBMITTING');

    const saveLeaveData = async (lat = null, lng = null, dist = null) => {
      try {
        const chosenEvent = activeEvents.find((ev) => ev.id === selectedEventId);

        const { error: insertError } = await supabase.from('attendances').insert({
          event_id: selectedEventId,
          user_id: user.id,
          user_lat: lat,
          user_lng: lng,
          distance_meters: dist,
          selfie_url: null,
          status: leaveStatus,
          reason: reason.trim(),
        });

        if (insertError) {
          if (insertError.code === '23505') {
            throw new Error('Kamu sudah mengisi absensi/izin untuk agenda ini.');
          }
          throw insertError;
        }

        setMatchedEvent(chosenEvent || { title: 'Agenda Lab' });
        setStep('DONE');
        if (onSuccess) onSuccess();
      } catch (err) {
        setErrorMsg(err.message || 'Gagal mengirim pengajuan izin/sakit.');
        setStep('LEAVE_FORM');
      }
    };

    // Ambil GPS opsional untuk mencatat lokasi pengajuan izin/sakit
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const check = checkLocationWithinTULT(
            pos.coords.latitude,
            pos.coords.longitude
          );
          saveLeaveData(
            pos.coords.latitude,
            pos.coords.longitude,
            check.distance
          );
        },
        () => saveLeaveData(null, null, null),
        { enableHighAccuracy: true, timeout: 5000 }
      );
    } else {
      saveLeaveData(null, null, null);
    }
  };

  // Langkah 1 (Mode Hadir): Minta izin Lokasi GPS & Kunci Radius 100m TULT
  const requestLocationAndStartScan = () => {
    setErrorMsg('');
    if (!navigator.geolocation) {
      setErrorMsg('Browser tidak mendukung fitur GPS.');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const userLat = position.coords.latitude;
        const userLng = position.coords.longitude;
        const { distance: dist, isAllowed, maxRadius } = checkLocationWithinTULT(
          userLat,
          userLng
        );

        if (!isAllowed) {
          setErrorMsg(
            `Lokasi di luar jangkauan! Jarak kamu ${dist}m dari ${TULT_COORDS.name} (maksimal ${maxRadius}m).`
          );
          return;
        }

        setCoords({ lat: userLat, lng: userLng });
        setDistance(dist);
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

  // Langkah 2 (Mode Hadir): Jalankan Kamera Belakang untuk Scan QR
  useEffect(() => {
    if (step !== 'SCAN_QR') return;

    const html5QrCode = new Html5Qrcode('qr-reader');
    qrScannerRef.current = html5QrCode;

    html5QrCode
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        async (decodedText) => {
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

  // Validasi Token QR & Jarak Terkunci ke TULT (Maks 100m)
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

      const { distance: dist, isAllowed, maxRadius } = checkLocationWithinTULT(
        coords.lat,
        coords.lng
      );

      if (!isAllowed) {
        setErrorMsg(
          `Kamu berada di luar area TULT (${dist}m dari TULT, maksimal ${maxRadius}m).`
        );
        setStep('PERMISSION');
        return;
      }

      setDistance(dist);
      setMatchedEvent(event);
      setStep('SELFIE');
    } catch {
      setErrorMsg('Terjadi kesalahan saat memvalidasi QR.');
      setStep('PERMISSION');
    }
  };

  // Langkah 3 (Mode Hadir): Nyalakan Kamera Depan untuk Verifikasi Selfie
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

  // Jepret Selfie & Kirim Absensi Hadir ke Supabase
  const captureAndSubmitAttendance = async () => {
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

      streamRef.current?.getTracks().forEach((track) => track.stop());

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

      const { error: insertError } = await supabase.from('attendances').insert({
        event_id: matchedEvent.id,
        user_id: user.id,
        user_lat: coords.lat,
        user_lng: coords.lng,
        distance_meters: distance,
        selfie_url: urlData.publicUrl,
        status: 'HADIR',
        reason: null,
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
    <div className="fixed inset-0 z-50 bg-slate-900/95 flex flex-col justify-between p-5 text-white overflow-y-auto">
      {/* Header Modal */}
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-amber-400">Presensi Kehadiran</h2>
        <button
          onClick={onClose}
          className="px-3 py-1 bg-slate-800 rounded-lg text-sm text-gray-300"
        >
          Tutup ✕
        </button>
      </div>

      {/* Konten Utama */}
      <div className="my-auto flex flex-col items-center text-center py-4">
        {errorMsg && (
          <div className="mb-4 p-3 bg-red-500/20 border border-red-500 text-red-200 text-xs rounded-xl max-w-sm">
            {errorMsg}
          </div>
        )}

        {/* Pilihan Awal Sebelum Scan QR */}
        {step === 'CHOICE' && (
          <div className="bg-slate-800 p-6 rounded-2xl w-full max-w-sm space-y-4">
            <h3 className="text-base font-bold text-white">
              Pilih Status Kehadiran
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Pilih <b>Hadir</b> untuk validasi GPS area TULT (maks. 100m) &
              Scan QR, atau pilih <b>Izin / Sakit</b> jika berhalangan hadir.
            </p>

            <button
              onClick={() => {
                setErrorMsg('');
                setStep('PERMISSION');
              }}
              className="w-full py-3.5 bg-amber-400 text-slate-900 font-bold text-sm rounded-xl flex items-center justify-center gap-2"
            >
              <span>📍</span> Hadir (Scan QR & Selfie)
            </button>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                onClick={() => openLeaveForm('IZIN')}
                className="py-3 bg-blue-500/20 border border-blue-500/50 text-blue-200 font-semibold text-xs rounded-xl hover:bg-blue-500/30"
              >
                📝 Ajukan Izin
              </button>
              <button
                onClick={() => openLeaveForm('SAKIT')}
                className="py-3 bg-rose-500/20 border border-rose-500/50 text-rose-200 font-semibold text-xs rounded-xl hover:bg-rose-500/30"
              >
                🏥 Ajukan Sakit
              </button>
            </div>
          </div>
        )}

        {/* Form Pengajuan Izin / Sakit */}
        {step === 'LEAVE_FORM' && (
          <form
            onSubmit={submitLeaveRequest}
            className="bg-slate-800 p-6 rounded-2xl w-full max-w-sm space-y-4 text-left"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-amber-400">
                Form Keterangan {leaveStatus === 'SAKIT' ? 'Sakit' : 'Izin'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setStep('CHOICE');
                }}
                className="text-xs text-slate-400 hover:text-white"
              >
                ← Kembali
              </button>
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">
                Pilih Agenda / Rapat Aktif
              </label>
              {loadingEvents ? (
                <p className="text-xs text-slate-400">Memuat agenda...</p>
              ) : activeEvents.length === 0 ? (
                <p className="text-xs text-rose-300 bg-rose-500/10 p-2.5 rounded-lg border border-rose-500/30">
                  Belum ada agenda aktif yang dibuka oleh Admin saat ini.
                </p>
              ) : (
                <select
                  value={selectedEventId}
                  onChange={(e) => setSelectedEventId(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
                >
                  {activeEvents.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.title}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">
                Alasan / Keterangan {leaveStatus === 'SAKIT' ? 'Sakit' : 'Izin'}
              </label>
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={
                  leaveStatus === 'SAKIT'
                    ? 'Contoh: Demam tinggi dan sedang istirahat di kos'
                    : 'Contoh: Ada jadwal bimbingan skripsi / urusan keluarga'
                }
                className="w-full p-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
              />
            </div>

            <button
              type="submit"
              disabled={activeEvents.length === 0}
              className="w-full py-3 bg-amber-400 disabled:opacity-40 text-slate-900 font-bold text-sm rounded-xl"
            >
              Kirim Keterangan {leaveStatus === 'SAKIT' ? 'Sakit' : 'Izin'}
            </button>
          </form>
        )}

        {/* Validasi Lokasi & Kamera (Mode Hadir) */}
        {step === 'PERMISSION' && (
          <div className="bg-slate-800 p-6 rounded-2xl max-w-sm space-y-4">
            <div className="text-4xl">📍📷</div>
            <h3 className="text-base font-bold">Validasi Lokasi & Kamera</h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Sistem akan mengunci titik GPS kamu (maksimal <b>100m</b> dari{' '}
              <b>TULT</b>) sebelum memindai QR Code.
            </p>
            <button
              onClick={requestLocationAndStartScan}
              className="w-full py-3 bg-amber-400 text-slate-900 font-bold text-sm rounded-xl"
            >
              Izinkan & Mulai Scan QR
            </button>
            <button
              onClick={() => {
                setErrorMsg('');
                setStep('CHOICE');
              }}
              className="w-full py-2 text-xs text-slate-400 hover:text-white"
            >
              ← Kembali ke Pilihan Status
            </button>
          </div>
        )}

        {step === 'SCAN_QR' && (
          <div className="w-full max-w-sm space-y-3">
            <p className="text-xs text-amber-300">
              GPS Valid ({distance}m dari TULT) • Arahkan kamera ke QR Absen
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
              ✓ Lokasi valid ({distance}m dari TULT) untuk{' '}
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
            Menyimpan data kehadiran...
          </p>
        )}

        {step === 'DONE' && (
          <div className="bg-slate-800 p-6 rounded-2xl max-w-sm space-y-4">
            <div className="text-4xl">✅</div>
            <h3 className="text-lg font-bold text-emerald-400">
              Presensi Tercatat!
            </h3>
            <p className="text-xs text-slate-300">
              Status kehadiran kamu pada <b>{matchedEvent?.title}</b> telah
              tersimpan secara realtime.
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
        MobcomApps • TULT Geofencing (Max 100m) & Live Verification
      </div>
    </div>
  );
}