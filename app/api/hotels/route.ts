import { NextRequest } from 'next/server';
import { searchHotels } from '@/lib/flyai';

export async function POST(req: NextRequest) {
  const { destName, checkInDate, checkOutDate, hotelStars, sort, maxPrice } = await req.json();

  if (!destName) {
    return Response.json({ error: '目的地不能为空' }, { status: 400 });
  }

  try {
    const hotels = await searchHotels({
      destName,
      checkInDate,
      checkOutDate,
      hotelStars,
      sort: sort ?? 'rate_desc',
      maxPrice,
    });
    return Response.json({ hotels });
  } catch (err) {
    console.error('Hotel search error:', err);
    const message = err instanceof Error ? err.message : String(err);
    return Response.json({ error: message, hotels: [] }, { status: 502 });
  }
}
