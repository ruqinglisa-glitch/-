import { NextRequest } from 'next/server';
import { searchPoi } from '@/lib/flyai';

export async function POST(req: NextRequest) {
  const { cityName, keyword, category } = await req.json();

  if (!cityName) {
    return Response.json({ error: '城市名不能为空' }, { status: 400 });
  }

  try {
    const pois = await searchPoi({ cityName, keyword, category });
    return Response.json({ pois });
  } catch (err) {
    console.error('POI search error:', err);
    const message = err instanceof Error ? err.message : String(err);
    return Response.json({ error: message, pois: [] }, { status: 502 });
  }
}
