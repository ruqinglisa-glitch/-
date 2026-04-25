'use client';

import { useState, useRef, useCallback, useId } from 'react';
import dynamic from 'next/dynamic';

const MapView = dynamic(() => import('./MapView'), { ssr: false });

// ─── Types ────────────────────────────────────────────────────────────────────

export interface PhotoInfo {
  id: string;
  name: string;
  dataUrl: string;
  lat?: number;
  lng?: number;
  dateStr?: string;
  timestamp?: number;
  locationName?: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function extractExif(file: File): Promise<{ lat?: number; lng?: number; dateStr?: string; timestamp?: number }> {
  try {
    const exifr = (await import('exifr')).default;
    const data = await exifr.parse(file, {
      gps: true,
      exif: true,
      tiff: true,
      pick: ['latitude', 'longitude', 'DateTimeOriginal', 'CreateDate', 'GPSLatitude', 'GPSLongitude'],
    });
    if (!data) return {};

    const lat = data.latitude as number | undefined;
    const lng = data.longitude as number | undefined;
    const rawDate = data.DateTimeOriginal ?? data.CreateDate;
    let dateStr: string | undefined;
    let timestamp: number | undefined;

    if (rawDate) {
      const d = rawDate instanceof Date ? rawDate : new Date(String(rawDate).replace(/^(\d{4}):(\d{2}):(\d{2})/, '$1-$2-$3'));
      if (!isNaN(d.getTime())) {
        timestamp = d.getTime();
        dateStr = d.toLocaleString('zh-CN', {
          year: 'numeric', month: '2-digit', day: '2-digit',
          hour: '2-digit', minute: '2-digit',
        });
      }
    }

    return { lat, lng, dateStr, timestamp };
  } catch {
    return {};
  }
}

async function readDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function reverseGeocode(lat: number, lng: number): Promise<string> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&accept-language=zh`,
      { headers: { 'User-Agent': 'PhotoMapApp/1.0' } }
    );
    const data = await res.json();
    const addr = data.address ?? {};
    return (
      addr.city ?? addr.county ?? addr.state ?? addr.country ?? '未知地点'
    );
  } catch {
    return '未知地点';
  }
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function PhotoCard({
  photo,
  selected,
  onClick,
}: {
  photo: PhotoInfo;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`w-full text-left rounded-xl overflow-hidden border transition-all ${
        selected
          ? 'border-blue-500 ring-2 ring-blue-300 shadow-md'
          : 'border-slate-100 hover:border-blue-200 hover:shadow-sm'
      } bg-white`}
    >
      <div className="relative h-24 bg-slate-100">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={photo.dataUrl}
          alt={photo.name}
          className="w-full h-full object-cover"
        />
        {photo.lat != null ? (
          <span className="absolute top-1.5 right-1.5 bg-blue-500 text-white text-[10px] px-1.5 py-0.5 rounded-full font-semibold shadow">
            有坐标
          </span>
        ) : (
          <span className="absolute top-1.5 right-1.5 bg-slate-400 text-white text-[10px] px-1.5 py-0.5 rounded-full font-semibold shadow">
            无坐标
          </span>
        )}
      </div>
      <div className="px-2.5 py-2">
        <p className="text-xs font-semibold text-slate-700 truncate">{photo.locationName || '—'}</p>
        <p className="text-[11px] text-slate-400 mt-0.5 truncate">{photo.dateStr || '日期未知'}</p>
        <p className="text-[10px] text-slate-300 mt-0.5 truncate">{photo.name}</p>
      </div>
    </button>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function PhotoMapPage() {
  const [photos, setPhotos] = useState<PhotoInfo[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [processing, setProcessing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uid = useId();

  const processFiles = useCallback(async (files: FileList | File[]) => {
    const imageFiles = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length === 0) return;

    setProcessing(true);
    try {
      const newPhotos: PhotoInfo[] = await Promise.all(
        imageFiles.map(async (file) => {
          const id = `${uid}-${file.name}-${file.lastModified}`;
          const [dataUrl, exif] = await Promise.all([readDataUrl(file), extractExif(file)]);
          return {
            id,
            name: file.name,
            dataUrl,
            lat: exif.lat,
            lng: exif.lng,
            dateStr: exif.dateStr,
            timestamp: exif.timestamp,
            locationName: undefined,
          };
        })
      );

      setPhotos((prev) => {
        const existingIds = new Set(prev.map((p) => p.id));
        return [...prev, ...newPhotos.filter((p) => !existingIds.has(p.id))];
      });

      // Geocode photos with GPS in background
      for (const photo of newPhotos) {
        if (photo.lat != null && photo.lng != null) {
          reverseGeocode(photo.lat, photo.lng).then((name) => {
            setPhotos((prev) =>
              prev.map((p) => (p.id === photo.id ? { ...p, locationName: name } : p))
            );
          });
        }
      }
    } finally {
      setProcessing(false);
    }
  }, [uid]);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      processFiles(e.dataTransfer.files);
    },
    [processFiles]
  );

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files) {
        processFiles(e.target.files);
        e.target.value = '';
      }
    },
    [processFiles]
  );

  const sorted = [...photos].sort((a, b) => (a.timestamp ?? 0) - (b.timestamp ?? 0));
  const withGps = sorted.filter((p) => p.lat != null);
  const withoutGps = sorted.filter((p) => p.lat == null);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* Header */}
      <header className="bg-gradient-to-br from-slate-800 via-slate-900 to-blue-900 text-white py-10 px-4 shadow-lg">
        <div className="max-w-6xl mx-auto">
          <p className="text-blue-300 text-xs font-semibold tracking-widest uppercase mb-2">照片地图</p>
          <h1 className="text-3xl font-bold mb-2">照片时光地图</h1>
          <p className="text-slate-300 text-sm">上传带 GPS 信息的照片，自动识别拍摄地点与时间，标注在中国地图上</p>
        </div>
      </header>

      <main className="max-w-6xl mx-auto w-full px-4 py-6 flex-1 flex flex-col gap-6">
        {/* Upload zone */}
        <div
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`border-2 border-dashed rounded-2xl px-6 py-10 text-center cursor-pointer transition-all select-none
            ${dragging
              ? 'border-blue-400 bg-blue-50 scale-[1.01]'
              : 'border-slate-300 bg-white hover:border-blue-300 hover:bg-blue-50/40'
            }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={handleFileChange}
          />
          <div className="flex flex-col items-center gap-3 pointer-events-none">
            <svg className="w-12 h-12 text-blue-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
              />
            </svg>
            {processing ? (
              <p className="text-blue-500 font-semibold text-sm">正在解析 EXIF 数据…</p>
            ) : (
              <>
                <p className="text-slate-600 font-semibold">拖拽照片到此处，或点击选择</p>
                <p className="text-slate-400 text-xs">支持 JPEG / HEIC 等含 GPS 信息的格式，可批量上传</p>
              </>
            )}
          </div>
        </div>

        {photos.length > 0 && (
          <div className="flex gap-4 text-sm">
            <span className="bg-white border border-slate-200 rounded-full px-4 py-1.5 text-slate-600 shadow-sm">
              共 {photos.length} 张照片
            </span>
            <span className="bg-blue-50 border border-blue-200 rounded-full px-4 py-1.5 text-blue-700 shadow-sm">
              {withGps.length} 张有 GPS 坐标
            </span>
            {withoutGps.length > 0 && (
              <span className="bg-slate-100 border border-slate-200 rounded-full px-4 py-1.5 text-slate-500 shadow-sm">
                {withoutGps.length} 张无坐标
              </span>
            )}
            <button
              onClick={() => { setPhotos([]); setSelectedId(null); }}
              className="ml-auto text-xs text-red-400 hover:text-red-600 border border-red-100 hover:border-red-300 rounded-full px-4 py-1.5 transition-colors"
            >
              清空全部
            </button>
          </div>
        )}

        {/* Map + photo list */}
        {photos.length > 0 && (
          <div className="flex gap-4 flex-col lg:flex-row" style={{ minHeight: 520 }}>
            {/* Map */}
            <div className="flex-1 rounded-2xl overflow-hidden shadow-md border border-slate-200 bg-slate-100" style={{ minHeight: 480 }}>
              <MapView
                photos={withGps}
                selectedId={selectedId}
                onSelect={setSelectedId}
              />
            </div>

            {/* Photo list */}
            <div className="lg:w-72 flex flex-col gap-3">
              {withGps.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">
                    有 GPS 坐标 · 按时间排序
                  </p>
                  <div className="grid grid-cols-2 lg:grid-cols-1 gap-2 max-h-[400px] overflow-y-auto pr-0.5">
                    {withGps.map((photo) => (
                      <PhotoCard
                        key={photo.id}
                        photo={photo}
                        selected={selectedId === photo.id}
                        onClick={() => setSelectedId(selectedId === photo.id ? null : photo.id)}
                      />
                    ))}
                  </div>
                </div>
              )}

              {withoutGps.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">
                    无 GPS 坐标
                  </p>
                  <div className="grid grid-cols-2 lg:grid-cols-1 gap-2 max-h-48 overflow-y-auto pr-0.5">
                    {withoutGps.map((photo) => (
                      <PhotoCard
                        key={photo.id}
                        photo={photo}
                        selected={false}
                        onClick={() => {}}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Empty state */}
        {photos.length === 0 && !processing && (
          <div className="flex flex-col items-center gap-4 py-16 text-center">
            <div className="w-20 h-20 rounded-full bg-blue-50 flex items-center justify-center">
              <svg className="w-10 h-10 text-blue-200" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                  d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7"
                />
              </svg>
            </div>
            <div>
              <p className="text-slate-500 font-semibold text-lg">上传照片，开始时光之旅</p>
              <p className="text-slate-400 text-sm mt-1">照片中的 GPS 信息将自动提取并标注在地图上</p>
            </div>
            <div className="bg-amber-50 border border-amber-100 rounded-xl px-5 py-3 text-xs text-amber-700 max-w-sm">
              提示：大多数智能手机拍摄的照片默认包含 GPS 信息，单反相机需开启 GPS 功能或连接 GPS 设备。
            </div>
          </div>
        )}
      </main>

      <footer className="text-center py-5 text-xs text-slate-400 border-t border-slate-100 mt-auto">
        所有照片数据仅在浏览器本地处理，不上传至服务器 · 地图数据来自 OpenStreetMap
      </footer>
    </div>
  );
}
