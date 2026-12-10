import 'server-only';
import { headers } from 'next/headers';
import { serverEnv } from '@/lib/env';
import type { SiteSettings } from '@/lib/types';

export async function visitorCountry(): Promise<string | null> {
  const h = await headers();
  return (h.get('x-vercel-ip-country') ?? h.get('cf-ipcountry') ?? h.get('x-winnet-country'))?.toUpperCase() ?? null;
}

/** Returns an error message if participation is not allowed from the visitor's location. */
export async function geoBlockReason(settings: Pick<SiteSettings, 'blocked_countries' | 'allowed_countries'>) {
  const country = await visitorCountry();
  if (!country) return null; // local dev / unknown: DB profile checks still apply
  const blocked = new Set([...serverEnv().blockedCountries, ...settings.blocked_countries.map((c) => c.toUpperCase())]);
  if (blocked.has(country)) return 'Participation is not available in your location.';
  if (settings.allowed_countries.length && !settings.allowed_countries.map((c) => c.toUpperCase()).includes(country)) {
    return 'Participation is not available in your location.';
  }
  return null;
}
