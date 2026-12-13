import type { NextRequest } from 'next/server';

interface BucketEntry {
  timestamps: number[];
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const rateBuckets = new Map<string, BucketEntry>();
const responseCache = new Map<string, CacheEntry<unknown>>();
const MAX_BUCKETS = 4000;
const MAX_CACHE_ENTRIES = 500;

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
  headers: Record<string, string>;
}

/**
 * Extracts best-effort client identifier (X-Forwarded-For / X-Real-IP / fallback).
 */
export function getClientIdentifier(req: NextRequest | Request, extraKey?: string): string {
  const headers = req.headers;
  const forwarded = headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const realIp = headers.get('x-real-ip')?.trim();
  const ip = forwarded || realIp || 'local-client';
  return extraKey ? `${ip}:${extraKey}` : ip;
}

/**
 * Sliding-Window Rate Limiter (Redis/Upstash-compatible interface).
 * Protects LLM, PDF CPU, Awards, and Auth endpoints from DoS & wallet-draining bursts.
 */
export function checkRateLimit(params: {
  req: NextRequest | Request;
  bucket: string;
  maxRequests: number;
  windowMs: number;
  identity?: string;
}): RateLimitResult {
  const { req, bucket, maxRequests, windowMs, identity } = params;
  const now = Date.now();
  const cutoff = now - windowMs;
  const key = `${bucket}:${getClientIdentifier(req, identity)}`;

  // Opportunistic memory guard
  if (rateBuckets.size > MAX_BUCKETS) {
    for (const [k, v] of rateBuckets.entries()) {
      if (v.timestamps.length === 0 || v.timestamps[v.timestamps.length - 1] < cutoff) {
        rateBuckets.delete(k);
      }
    }
  }

  const entry = rateBuckets.get(key) || { timestamps: [] };
  entry.timestamps = entry.timestamps.filter((ts) => ts > cutoff);

  if (entry.timestamps.length >= maxRequests) {
    const oldest = entry.timestamps[0] || now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    rateBuckets.set(key, entry);
    return {
      allowed: false,
      limit: maxRequests,
      remaining: 0,
      retryAfterSeconds,
      headers: {
        'X-RateLimit-Limit': String(maxRequests),
        'X-RateLimit-Remaining': '0',
        'Retry-After': String(retryAfterSeconds),
      },
    };
  }

  entry.timestamps.push(now);
  rateBuckets.set(key, entry);
  const remaining = Math.max(0, maxRequests - entry.timestamps.length);

  return {
    allowed: true,
    limit: maxRequests,
    remaining,
    retryAfterSeconds: 0,
    headers: {
      'X-RateLimit-Limit': String(maxRequests),
      'X-RateLimit-Remaining': String(remaining),
    },
  };
}

/**
 * Lightweight Semantic TTL Cache for AI & Moderation responses (avoids paying twice for identical prompts).
 */
export function getCachedResponse<T>(key: string): T | null {
  const item = responseCache.get(key);
  if (!item) return null;
  if (Date.now() > item.expiresAt) {
    responseCache.delete(key);
    return null;
  }
  return item.value as T;
}

export function setCachedResponse<T>(key: string, value: T, ttlMs: number): void {
  if (responseCache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = responseCache.keys().next().value;
    if (firstKey) responseCache.delete(firstKey);
  }
  responseCache.set(key, { value, expiresAt: Date.now() + ttlMs });
}
