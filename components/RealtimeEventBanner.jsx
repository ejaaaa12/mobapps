'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

export default function RealtimeEventBanner({ initialEvents = [] }) {
  const [events, setEvents] = useState(initialEvents);
  const [newAlert, setNewAlert] = useState(null);

  useEffect(() => {
    const channel = supabase
      .channel('realtime-events')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'events',
        },
        (payload) => {
          const createdEvent = payload.new;
          setEvents((prev) => [createdEvent, ...prev]);
          setNewAlert(`Jadwal Baru: ${createdEvent.title}`);

          // Hilangkan pop-up toast setelah 6 detik
          setTimeout(() => setNewAlert(null), 6000);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const upcomingEvent = events[0]; // Jadwal terdekat

  return (
    <div className="space-y-3">
      {/* Pop-up Toast Realtime jika Admin baru saja input jadwal */}
      {newAlert && (
        <div className="p-3 bg-amber-500 text-white text-sm font-medium rounded-lg shadow-md animate-bounce">
          🔔 {newAlert}
        </div>
      )}

      {/* Banner Jadwal Terdekat */}
      {upcomingEvent && (
        <div className="p-4 bg-indigo-600 text-white rounded-xl shadow">
          <p className="text-xs uppercase tracking-wider text-indigo-200 font-semibold">
            Agenda Rapat Terdekat
          </p>
          <h3 className="text-lg font-bold mt-1">{upcomingEvent.title}</h3>
          <p className="text-sm text-indigo-100 mt-0.5">
            📅{' '}
            {new Date(upcomingEvent.event_date).toLocaleDateString('id-ID', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </p>
        </div>
      )}
    </div>
  );
}