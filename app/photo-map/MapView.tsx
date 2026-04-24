'use client';

import { useEffect, useRef, useState } from 'react';
import type { PhotoInfo } from './page';

interface Props {
  photos: PhotoInfo[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export default function MapView({ photos, selectedId, onSelect }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import('leaflet').Map | null>(null);
  const LRef = useRef<typeof import('leaflet') | null>(null);
  const markersRef = useRef<Map<string, import('leaflet').Marker>>(new Map());
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const init = async () => {
      const L = (await import('leaflet')).default;
      LRef.current = L;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      delete (L.Icon.Default.prototype as any)._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
        iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
        shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
      });

      const map = L.map(containerRef.current!, {
        center: [35.86166, 104.195397],
        zoom: 4,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        maxZoom: 19,
      }).addTo(map);

      mapRef.current = map;
      setReady(true);
    };

    init();

    return () => {
      mapRef.current?.remove();
      mapRef.current = null;
      LRef.current = null;
      markersRef.current.clear();
      setReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync markers whenever photos or map readiness changes
  useEffect(() => {
    const L = LRef.current;
    const map = mapRef.current;
    if (!ready || !L || !map) return;

    const currentIds = new Set(photos.map((p) => p.id));

    for (const [id, marker] of markersRef.current) {
      if (!currentIds.has(id)) {
        marker.remove();
        markersRef.current.delete(id);
      }
    }

    const withGps = photos.filter((p) => p.lat != null && p.lng != null);

    for (const photo of withGps) {
      if (markersRef.current.has(photo.id)) continue;

      const icon = L.divIcon({
        className: '',
        html: `<div style="
          width:44px;height:44px;border-radius:50% 50% 50% 0;
          background:#3b82f6;border:3px solid #fff;
          box-shadow:0 2px 8px rgba(0,0,0,0.35);
          transform:rotate(-45deg);overflow:hidden;
        ">
          <img src="${photo.dataUrl}" style="
            width:100%;height:100%;object-fit:cover;
            transform:rotate(45deg) scale(1.4);
          " />
        </div>`,
        iconSize: [44, 44],
        iconAnchor: [22, 44],
        popupAnchor: [0, -48],
      });

      const marker = L.marker([photo.lat!, photo.lng!], { icon })
        .addTo(map)
        .bindPopup(
          `<div style="text-align:center;min-width:160px;font-family:system-ui,sans-serif">
            <img src="${photo.dataUrl}" style="width:160px;height:110px;object-fit:cover;border-radius:8px;margin-bottom:8px;display:block" />
            <div style="font-size:13px;font-weight:600;color:#1e293b;margin-bottom:2px">${photo.locationName || '未知地点'}</div>
            <div style="font-size:11px;color:#64748b">${photo.dateStr || '日期未知'}</div>
            <div style="font-size:11px;color:#94a3b8;margin-top:2px">${photo.name}</div>
          </div>`,
          { maxWidth: 200 }
        );

      marker.on('click', () => onSelectRef.current(photo.id));
      markersRef.current.set(photo.id, marker);
    }

    // Auto-fit bounds when first photos with GPS are added
    if (withGps.length > 0 && markersRef.current.size === withGps.length) {
      const bounds = L.latLngBounds(withGps.map((p) => [p.lat!, p.lng!]));
      if (withGps.length === 1) {
        map.setView([withGps[0].lat!, withGps[0].lng!], 10);
      } else {
        map.fitBounds(bounds, { padding: [40, 40] });
      }
    }
  }, [photos, ready]);

  // Pan to selected marker
  useEffect(() => {
    if (!selectedId || !mapRef.current) return;
    const marker = markersRef.current.get(selectedId);
    if (marker) {
      mapRef.current.setView(marker.getLatLng(), Math.max(mapRef.current.getZoom(), 10), {
        animate: true,
      });
      marker.openPopup();
    }
  }, [selectedId]);

  return (
    <div className="relative w-full h-full" style={{ minHeight: 400 }}>
      <link
        rel="stylesheet"
        href="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css"
      />
      <div ref={containerRef} className="w-full h-full rounded-2xl overflow-hidden" />
      {!ready && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-100 rounded-2xl">
          <span className="text-slate-400 text-sm">地图加载中…</span>
        </div>
      )}
    </div>
  );
}
