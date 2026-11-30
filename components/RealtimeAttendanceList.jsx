'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

export default function RealtimeAttendanceList({ eventId, initialData = [] }) {
  const [attendances, setAttendances] = useState(initialData);

  useEffect(() => {
    // Subscribe ke perubahan tabel 'attendances' khusus untuk eventId yang sedang aktif
    const channel = supabase
      .channel(`realtime-absen-${eventId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'attendances',
          filter: `event_id=eq.${eventId}`,
        },
        async (payload) => {
          // Ambil detail user (nama & divisi IoT/CN) berdasarkan user_id dari payload baru
          const { data: userData } = await supabase
            .from('users')
            .select('nama, nim, divisi')
            .eq('id', payload.new.user_id)
            .single();

          const newRecord = {
            ...payload.new,
            users: userData,
          };

          // Tambahkan data baru ke urutan paling atas tanpa reload halaman
          setAttendances((prev) => [newRecord, ...prev]);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [eventId]);

  return (
    <div className="bg-white p-6 rounded-xl shadow-sm border">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-bold text-gray-800">
          Live Absensi Masuk ({attendances.length})
        </h2>
        <span className="flex items-center gap-2 text-xs font-medium text-emerald-600 bg-emerald-50 px-3 py-1 rounded-full">
          <span className="w-2 h-2 bg-emerald-500 rounded-full animate-ping" />
          Realtime Aktif
        </span>
      </div>

      <div className="space-y-3">
        {attendances.map((item) => (
          <div
            key={item.id}
            className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border"
          >
            <div className="flex items-center gap-3">
              <img
                src={item.selfie_url}
                alt={item.users?.nama}
                className="w-12 h-12 rounded-full object-cover border"
              />
              <div>
                <p className="font-semibold text-gray-900">{item.users?.nama}</p>
                <div className="flex items-center gap-2 text-xs text-gray-500">
                  <span className="px-2 py-0.5 bg-blue-100 text-blue-700 rounded font-medium">
                    Divisi {item.users?.divisi}
                  </span>
                  <span>• Jarak: {Math.round(item.distance_meters)}m</span>
                </div>
              </div>
            </div>
            <span className="text-xs font-medium text-gray-500">
              {new Date(item.scan_time).toLocaleTimeString('id-ID', {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}