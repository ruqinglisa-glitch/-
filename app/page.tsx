'use client';

import { useState, useRef, useCallback } from 'react';
import type { Hotel } from '@/lib/flyai';

// ─── Types ────────────────────────────────────────────────────────────────────

interface DayPlan {
  day: number;
  date: string;
  theme: string;
  morning: { activity: string; description: string; tips?: string };
  afternoon: { activity: string; description: string; tips?: string };
  evening: { activity: string; description: string; tips?: string };
  meals: { breakfast?: string; lunch?: string; dinner?: string };
  transport?: string;
}

interface Itinerary {
  summary: string;
  highlights: string[];
  days: DayPlan[];
  hotelArea: string;
  tips: string[];
  budget?: { min: number; max: number };
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function StarRating({ score }: { score?: number }) {
  const stars = Math.round((score ?? 0) / 1.0);
  return (
    <div className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((i) => (
        <svg
          key={i}
          className={`w-3.5 h-3.5 ${i <= stars ? 'text-amber-400' : 'text-gray-200'}`}
          fill="currentColor"
          viewBox="0 0 20 20"
        >
          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
        </svg>
      ))}
    </div>
  );
}

function HotelCard({ hotel }: { hotel: Hotel }) {
  const bookingUrl = hotel.jumpUrl ?? hotel.detailUrl;
  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden flex flex-col hover:shadow-md transition-shadow">
      {hotel.picUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={hotel.picUrl}
          alt={hotel.name}
          className="w-full h-44 object-cover"
          onError={(e) => {
            (e.target as HTMLImageElement).style.display = 'none';
          }}
        />
      ) : (
        <div className="w-full h-44 bg-gradient-to-br from-blue-100 to-indigo-100 flex items-center justify-center">
          <span className="text-4xl">🏨</span>
        </div>
      )}
      <div className="p-4 flex flex-col flex-1 gap-2">
        <div>
          <h3 className="font-semibold text-slate-800 text-sm leading-snug">{hotel.name}</h3>
          {hotel.brand && <p className="text-xs text-slate-400 mt-0.5">{hotel.brand}</p>}
        </div>

        <div className="flex items-center gap-2">
          {hotel.star && hotel.star > 0 && <StarRating score={hotel.star} />}
          {hotel.score && (
            <span className="text-xs font-medium text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded">
              {hotel.score.toFixed(1)}分
            </span>
          )}
        </div>

        {hotel.address && (
          <p className="text-xs text-slate-500 flex gap-1 items-start">
            <svg className="w-3.5 h-3.5 mt-0.5 shrink-0 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            <span className="line-clamp-2">{hotel.address}</span>
          </p>
        )}

        {hotel.nearbyDesc && (
          <p className="text-xs text-slate-400 line-clamp-1">{hotel.nearbyDesc}</p>
        )}

        {hotel.reviewSummary && (
          <p className="text-xs text-slate-500 italic line-clamp-2">&quot;{hotel.reviewSummary}&quot;</p>
        )}

        <div className="mt-auto pt-2 flex items-center justify-between">
          <div>
            {hotel.price ? (
              <div>
                <span className="text-lg font-bold text-orange-500">¥{hotel.price}</span>
                <span className="text-xs text-slate-400">/晚</span>
              </div>
            ) : hotel.priceDesc ? (
              <span className="text-sm font-semibold text-orange-500">{hotel.priceDesc}</span>
            ) : null}
          </div>
          {bookingUrl && (
            <a
              href={bookingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold px-4 py-2 rounded-xl transition-colors"
            >
              立即预订
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

function DayCard({ plan }: { plan: DayPlan }) {
  const timeSlots = [
    { key: 'morning', label: '上午', icon: '🌅', data: plan.morning },
    { key: 'afternoon', label: '下午', icon: '☀️', data: plan.afternoon },
    { key: 'evening', label: '晚上', icon: '🌙', data: plan.evening },
  ] as const;

  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
      <div className="bg-gradient-to-r from-blue-500 to-indigo-600 px-5 py-3 flex items-center justify-between">
        <div>
          <span className="text-white font-bold text-sm">第 {plan.day} 天</span>
          <span className="text-blue-100 text-xs ml-2">{plan.date}</span>
        </div>
        <span className="text-white text-sm font-medium">{plan.theme}</span>
      </div>

      <div className="p-4 space-y-3">
        {timeSlots.map(({ key, label, icon, data }) => (
          <div key={key} className="flex gap-3">
            <div className="flex flex-col items-center">
              <span className="text-lg">{icon}</span>
              <div className="w-0.5 flex-1 bg-slate-100 mt-1" />
            </div>
            <div className="flex-1 pb-2">
              <div className="flex items-baseline gap-2 mb-1">
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wide">{label}</span>
                <span className="text-sm font-semibold text-slate-800">{data.activity}</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">{data.description}</p>
              {data.tips && (
                <p className="text-xs text-amber-600 mt-1 flex gap-1 items-start">
                  <span>💡</span>
                  <span>{data.tips}</span>
                </p>
              )}
            </div>
          </div>
        ))}

        <div className="bg-slate-50 rounded-xl p-3 mt-2">
          <p className="text-xs font-semibold text-slate-500 mb-2">🍽 今日美食</p>
          <div className="grid grid-cols-3 gap-2 text-xs text-slate-600">
            {plan.meals.breakfast && (
              <div><span className="text-slate-400">早：</span>{plan.meals.breakfast}</div>
            )}
            {plan.meals.lunch && (
              <div><span className="text-slate-400">午：</span>{plan.meals.lunch}</div>
            )}
            {plan.meals.dinner && (
              <div><span className="text-slate-400">晚：</span>{plan.meals.dinner}</div>
            )}
          </div>
          {plan.transport && (
            <p className="text-xs text-slate-500 mt-2 flex gap-1">
              <span>🚌</span>
              <span>{plan.transport}</span>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function TypingIndicator() {
  return (
    <div className="flex items-center gap-1 px-4 py-3 bg-white rounded-2xl border border-slate-100 shadow-sm w-fit">
      <span className="text-xs text-slate-400 mr-1">AI 正在规划行程</span>
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="typing-dot w-1.5 h-1.5 bg-blue-400 rounded-full inline-block"
          style={{ animationDelay: `${i * 0.2}s` }}
        />
      ))}
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function TripPlannerPage() {
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [days, setDays] = useState('3');
  const [startDate, setStartDate] = useState('');
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');

  const [loading, setLoading] = useState(false);
  const [streamText, setStreamText] = useState('');
  const [itinerary, setItinerary] = useState<Itinerary | null>(null);
  const [hotels, setHotels] = useState<Hotel[]>([]);
  const [hotelLoading, setHotelLoading] = useState(false);
  const [hotelError, setHotelError] = useState('');
  const [error, setError] = useState('');

  const abortRef = useRef<AbortController | null>(null);

  const fetchHotels = useCallback(async (destName: string) => {
    setHotelLoading(true);
    setHotelError('');
    try {
      const res = await fetch('/api/hotels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ destName, checkInDate: checkIn, checkOutDate: checkOut }),
      });
      const data = await res.json();
      if (data.hotels && data.hotels.length > 0) {
        setHotels(data.hotels);
      } else if (data.error) {
        setHotelError(data.error);
      }
    } catch {
      setHotelError('酒店搜索失败，请稍后重试');
    } finally {
      setHotelLoading(false);
    }
  }, [checkIn, checkOut]);

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    if (!origin.trim() || !destination.trim()) return;

    setLoading(true);
    setStreamText('');
    setItinerary(null);
    setHotels([]);
    setHotelError('');
    setError('');

    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    try {
      const res = await fetch('/api/itinerary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ origin, destination, days, startDate }),
        signal: ctrl.signal,
      });

      if (!res.ok) throw new Error(`请求失败: ${res.statusText}`);

      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let accumulated = '';

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        accumulated += decoder.decode(value, { stream: true });
        setStreamText(accumulated);
      }

      const jsonMatch = accumulated.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]) as Itinerary;
        setItinerary(parsed);
        fetchHotels(parsed.hotelArea || destination);
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setError((err as Error).message || '生成行程失败，请重试');
      }
    } finally {
      setLoading(false);
    }
  }, [origin, destination, days, startDate, fetchHotels]);

  const hasResult = itinerary !== null;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Hero */}
      <header className="bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800 text-white py-12 px-4">
        <div className="max-w-3xl mx-auto text-center">
          <p className="text-blue-200 text-sm font-medium tracking-widest uppercase mb-3">AI 行程规划 · 飞猪酒店直订</p>
          <h1 className="text-4xl font-bold mb-3">去哪儿，我来规划</h1>
          <p className="text-blue-200 text-base">输入出发地和目的地，AI 为你生成完整行程 + 推荐酒店，一键直达预订</p>
        </div>
      </header>

      {/* Form */}
      <div className="max-w-3xl mx-auto w-full px-4 -mt-8 z-10">
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-3xl shadow-xl border border-slate-100 p-6"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">
                出发地
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                  </svg>
                </span>
                <input
                  type="text"
                  value={origin}
                  onChange={(e) => setOrigin(e.target.value)}
                  placeholder="如：北京"
                  required
                  className="w-full pl-9 pr-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 focus:border-transparent"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">
                目的地
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                </span>
                <input
                  type="text"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder="如：杭州"
                  required
                  className="w-full pl-9 pr-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 focus:border-transparent"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">
                行程天数
              </label>
              <select
                value={days}
                onChange={(e) => setDays(e.target.value)}
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 bg-white"
              >
                {[1, 2, 3, 4, 5, 6, 7, 10, 14].map((d) => (
                  <option key={d} value={d}>{d} 天</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">
                出发日期（可选）
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setCheckIn(e.target.value);
                  if (e.target.value) {
                    const d = new Date(e.target.value);
                    d.setDate(d.getDate() + Number(days));
                    setCheckOut(d.toISOString().slice(0, 10));
                  }
                }}
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || !origin.trim() || !destination.trim()}
            className="mt-5 w-full bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-semibold py-3 rounded-2xl text-sm transition-colors flex items-center justify-center gap-2"
          >
            {loading ? (
              <>
                <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                </svg>
                生成中…
              </>
            ) : (
              <>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
                生成行程 + 搜索酒店
              </>
            )}
          </button>
        </form>
      </div>

      {/* Main content */}
      <main className="max-w-3xl mx-auto w-full px-4 py-8 flex-1">
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-2xl p-4 text-red-700 text-sm mb-6">
            {error}
          </div>
        )}

        {loading && !itinerary && (
          <div className="mb-6">
            <TypingIndicator />
            {streamText && (
              <div className="mt-3 bg-white rounded-2xl border border-slate-100 shadow-sm p-4 max-h-48 overflow-auto">
                <pre className="text-xs text-slate-500 whitespace-pre-wrap font-mono">{streamText}</pre>
              </div>
            )}
          </div>
        )}

        {hasResult && (
          <section className="mb-8">
            <div className="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-2xl p-5 mb-5 border border-blue-100">
              <h2 className="text-lg font-bold text-slate-800 mb-2">
                {origin} → {destination} · {days}天行程
              </h2>
              <p className="text-sm text-slate-600 mb-3">{itinerary.summary}</p>
              <div className="flex flex-wrap gap-2">
                {itinerary.highlights.map((h, i) => (
                  <span key={i} className="bg-white text-blue-700 text-xs font-medium px-3 py-1 rounded-full border border-blue-100 shadow-sm">
                    ✨ {h}
                  </span>
                ))}
              </div>
              {itinerary.budget && (
                <p className="text-xs text-slate-500 mt-3">
                  💰 人均预算：¥{itinerary.budget.min} – ¥{itinerary.budget.max}
                </p>
              )}
            </div>

            <div className="space-y-4 mb-5">
              {itinerary.days.map((day) => (
                <DayCard key={day.day} plan={day} />
              ))}
            </div>

            {itinerary.tips.length > 0 && (
              <div className="bg-amber-50 border border-amber-100 rounded-2xl p-4">
                <p className="text-sm font-semibold text-amber-800 mb-2">🗺 旅行贴士</p>
                <ul className="space-y-1">
                  {itinerary.tips.map((tip, i) => (
                    <li key={i} className="text-xs text-amber-700 flex gap-2">
                      <span className="text-amber-400">•</span>
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        {(hotelLoading || hotels.length > 0 || hotelError) && (
          <section>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-800">
                🏨 推荐酒店
                {itinerary?.hotelArea && (
                  <span className="ml-2 text-sm font-normal text-slate-400">· {itinerary.hotelArea}</span>
                )}
              </h2>
              {hotels.length > 0 && (
                <span className="text-xs text-slate-400">数据来源：飞猪</span>
              )}
            </div>

            {hotelLoading && (
              <div className="flex items-center gap-2 text-sm text-slate-500 py-8 justify-center">
                <svg className="animate-spin w-4 h-4 text-blue-500" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                </svg>
                正在从飞猪搜索酒店…
              </div>
            )}

            {hotelError && !hotelLoading && (
              <div className="bg-orange-50 border border-orange-100 rounded-2xl p-4 text-orange-700 text-sm">
                <p className="font-semibold mb-1">酒店搜索暂时不可用</p>
                <p className="text-xs">{hotelError}</p>
                <p className="text-xs mt-2 text-orange-500">
                  提示：飞猪 API 需要从中国大陆网络访问，请确认网络环境或配置 FLYAI_API_KEY。
                </p>
              </div>
            )}

            {hotels.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {hotels.map((hotel, i) => (
                  <HotelCard key={hotel.hotelId ?? i} hotel={hotel} />
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      <footer className="text-center py-6 text-xs text-slate-400 border-t border-slate-100 mt-auto">
        行程由 Claude AI 生成 · 酒店数据由飞猪提供 · 预订跳转至飞猪官方页面
      </footer>
    </div>
  );
}
