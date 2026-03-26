/**
 * FlyAI MCP Client
 * Calls the Fliggy travel platform via the MCP API used by @fly-ai/flyai-cli
 */

import crypto from 'node:crypto';
import zlib from 'node:zlib';
import os from 'node:os';

const MCP_URL = process.env.FLYAI_MCP_URL ?? 'https://flyai.open.fliggy.com/mcp';
const API_KEY = process.env.FLYAI_API_KEY ?? 'sk-faRn8Kp2QzXvLm9YtA4EjHcWbS7oUdG5iF3xNqV6rZ';
const SIGN_SECRET = process.env.FLYAI_SIGN_SECRET ?? 'XSbdYnucPARDc9knhD8+X6hxdD1Nh6ZGI6Hadg25kBw=';
const CLIENT_ID = 'ai2c(sk.clawhub)';
const VERSION = '1.0.0';

function sha256hex(s: string): string {
  return crypto.createHash('sha256').update(s, 'utf8').digest('hex');
}

function buildDeviceFingerprint(): string {
  const cpus = os.cpus();
  const memGB = Math.round(os.totalmem() / 1073741824);
  const memTier = memGB <= 2 ? 2 : memGB <= 4 ? 4 : memGB <= 8 ? 8 : 16;
  const platform = os.platform();
  const fingerprint = {
    machine: {
      platform,
      arch: os.arch(),
      cpus: cpus.length,
      memoryTierGB: memTier,
      osType: os.type(),
      nodeVersion: process.version,
      osReleaseMajor: os.release().split('.')[0] ?? '0',
    },
    fingerprint: {
      language: 'zh',
      platform: platform === 'darwin' ? 'Macintosh' : platform === 'win32' ? 'Windows' : 'Linux',
      userAgent: `flyai-cli/${VERSION} (Node.js ${process.version}; ${platform} ${os.arch()})`,
      hardwareConcurrency: cpus.length,
      deviceMemory: Math.min(8, Math.max(2, memTier)),
      clientSurface: 'cli',
      timezoneOffset: -new Date().getTimezoneOffset(),
      deviceId: 'web-app',
    },
  };

  const json = JSON.stringify(fingerprint);
  const gzipped = zlib.gzipSync(Buffer.from(json, 'utf-8'));

  // Encrypt with sign secret if available
  const secret = SIGN_SECRET.trim();
  if (!secret) return gzipped.toString('base64');

  const key = crypto.createHash('sha256').update(secret, 'utf8').digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(gzipped), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([Buffer.from([1]), iv, encrypted, tag]).toString('base64');
}

function buildSignHeaders(body: string, authorization: string): Record<string, string> {
  const secret = SIGN_SECRET.trim();
  if (!secret) return {};

  const nonce = crypto.randomBytes(16).toString('hex');
  const ts = Date.now().toString();
  const authHeader = authorization.startsWith('Bearer ') ? authorization : `Bearer ${authorization}`;
  const bodyHash = sha256hex(body);
  const authHash = sha256hex(authHeader);
  const pathname = new URL(MCP_URL).pathname || '/';
  const message = `POST\n${pathname}\n${ts}\n${nonce}\n${bodyHash}\n${authHash}`;
  const sign = crypto.createHmac('sha256', secret).update(message, 'utf8').digest('base64url');

  return {
    'x-flyai-sign-ver': '7',
    'x-flyai-sign-alg': 'hmac-sha256',
    'x-flyai-ts': ts,
    'x-flyai-nonce': nonce,
    'x-flyai-sign': sign,
  };
}

async function callMcp<T>(toolName: string, args: Record<string, unknown>): Promise<T | null> {
  const authorization = `Bearer ${API_KEY}`;
  const body = JSON.stringify({
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: { name: toolName, arguments: args },
  });

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
    Authorization: authorization,
    'x-ff-ctx': buildDeviceFingerprint(),
    'x-ttid': CLIENT_ID,
    'User-Agent': `flyai-cli/${VERSION} (Node.js ${process.version}; ${os.platform()} ${os.arch()})`,
    ...buildSignHeaders(body, authorization),
  };

  const res = await fetch(MCP_URL, {
    method: 'POST',
    headers,
    body,
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`MCP HTTP ${res.status}: ${text.slice(0, 200)}`);
  }

  const contentType = (res.headers.get('Content-Type') ?? '').toLowerCase();

  let result: unknown;
  if (contentType.includes('text/event-stream')) {
    result = await parseSSE(res);
  } else {
    const json = await res.json();
    result = json?.result ?? null;
  }

  // Unwrap MCP content text if needed
  if (result && typeof result === 'object') {
    const r = result as Record<string, unknown>;
    const content = r.content;
    if (Array.isArray(content) && content.length > 0) {
      const first = content[0] as Record<string, unknown>;
      if (typeof first.text === 'string') {
        try {
          return JSON.parse(first.text) as T;
        } catch {
          return result as T;
        }
      }
    }
  }
  return result as T;
}

async function parseSSE(res: Response): Promise<unknown> {
  const reader = res.body?.getReader();
  if (!reader) return null;

  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let finalResult: unknown = null;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        const trimmed = line.endsWith('\r') ? line.slice(0, -1) : line;
        let data = trimmed.startsWith('data:') ? trimmed.slice(5).trim() : trimmed.trim();
        if (!data || data === '[DONE]') continue;
        try {
          const parsed = JSON.parse(data) as Record<string, unknown>;
          if (parsed.result !== undefined) finalResult = parsed.result;
        } catch {
          // ignore
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
  return finalResult;
}

// ─── Public API ──────────────────────────────────────────────────────────────

export interface Hotel {
  hotelId?: string;
  name: string;
  brand?: string;
  address?: string;
  star?: number;
  score?: number;
  price?: number;
  priceDesc?: string;
  checkInDate?: string;
  checkOutDate?: string;
  picUrl?: string;
  detailUrl?: string;
  jumpUrl?: string;
  nearbyDesc?: string;
  reviewSummary?: string;
}

export interface Poi {
  id?: string;
  name: string;
  address?: string;
  mainPic?: string;
  jumpUrl?: string;
  freePoiStatus?: string;
  ticketInfo?: { price?: string; date?: string; ticketType?: string };
}

export interface FastSearchItem {
  title: string;
  price?: string;
  picUrl?: string;
  jumpUrl?: string;
  scoreDesc?: string;
  star?: string;
  tags?: string[];
}

export async function searchHotels(params: {
  destName: string;
  checkInDate?: string;
  checkOutDate?: string;
  poiName?: string;
  hotelStars?: string;
  sort?: string;
  maxPrice?: number;
  hotelTypes?: string;
}): Promise<Hotel[]> {
  const args: Record<string, unknown> = {
    destName: params.destName,
    limit: 10,
  };
  if (params.checkInDate) args.checkInDate = params.checkInDate;
  if (params.checkOutDate) args.checkOutDate = params.checkOutDate;
  if (params.poiName) args.poiName = params.poiName;
  if (params.hotelStars) args.hotelStars = params.hotelStars;
  if (params.sort) args.sort = params.sort;
  if (params.maxPrice) args.maxPrice = params.maxPrice;
  if (params.hotelTypes) args.hotelTypes = params.hotelTypes;

  const result = await callMcp<{ data?: { hotelList?: Hotel[] } } | Hotel[]>('search_hotels', args);
  if (!result) return [];
  if (Array.isArray(result)) return result;
  if (typeof result === 'object' && 'data' in result) {
    return (result as { data?: { hotelList?: Hotel[] } }).data?.hotelList ?? [];
  }
  return [];
}

export async function searchPoi(params: {
  cityName: string;
  keyword?: string;
  category?: string;
  poiLevel?: number;
}): Promise<Poi[]> {
  const args: Record<string, unknown> = { cityName: params.cityName };
  if (params.keyword) args.keyword = params.keyword;
  if (params.category) args.category = params.category;
  if (params.poiLevel) args.poiLevel = params.poiLevel;

  const result = await callMcp<{ data?: { itemList?: Poi[] } } | Poi[]>('search_poi', args);
  if (!result) return [];
  if (Array.isArray(result)) return result;
  if (typeof result === 'object' && 'data' in result) {
    return (result as { data?: { itemList?: Poi[] } }).data?.itemList ?? [];
  }
  return [];
}

export async function fastSearch(query: string): Promise<FastSearchItem[]> {
  const result = await callMcp<{
    data?: { itemList?: Array<{ info?: FastSearchItem }> };
  }>('fliggy_fast_search', { query });
  if (!result || typeof result !== 'object') return [];
  const items = (result as { data?: { itemList?: Array<{ info?: FastSearchItem }> } }).data?.itemList ?? [];
  return items.map((item) => item.info).filter(Boolean) as FastSearchItem[];
}
