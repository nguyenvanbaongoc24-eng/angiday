import { roundCoord3 } from './settings-contract';

export interface NominatimPlace {
  placeId: string;
  displayName: string;
  lat: number;
  lng: number;
}

interface RawNominatimItem {
  place_id?: number | string;
  display_name?: string;
  lat?: string;
  lon?: string;
}

const MIN_INTERVAL_MS = 1100;
let lastRequestAt = 0;

export function parseNominatimResults(payload: unknown): NominatimPlace[] {
  if (!Array.isArray(payload)) return [];
  const results: NominatimPlace[] = [];

  for (const raw of payload as RawNominatimItem[]) {
    const lat = Number.parseFloat(raw.lat ?? '');
    const lng = Number.parseFloat(raw.lon ?? '');
    if (
      !raw.display_name ||
      Number.isNaN(lat) ||
      Number.isNaN(lng)
    ) {
      continue;
    }
    results.push({
      placeId: String(raw.place_id ?? `${lat},${lng}`),
      displayName: raw.display_name,
      lat: roundCoord3(lat),
      lng: roundCoord3(lng),
    });
  }

  return results;
}

/**
 * Geocodes a Vietnamese address via OpenStreetMap Nominatim.
 * Complies with Nominatim Usage Policy:
 * - Only triggered explicitly by user action (never auto-searched per keystroke).
 * - Client-side rate limit >= 1.1s between requests.
 * - Coordinates immediately rounded to 3 decimal places.
 */
export async function searchNominatim(
  query: string,
  fetchImpl: typeof fetch = fetch,
): Promise<NominatimPlace[]> {
  const trimmed = query.trim();
  if (trimmed.length < 3) return [];

  const now = Date.now();
  const waitMs = MIN_INTERVAL_MS - (now - lastRequestAt);
  if (waitMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, waitMs));
  }
  lastRequestAt = Date.now();

  const params = new URLSearchParams({
    q: trimmed,
    format: 'jsonv2',
    countrycodes: 'vn',
    limit: '5',
    addressdetails: '0',
  });

  const response = await fetchImpl(
    `https://nominatim.openstreetmap.org/search?${params.toString()}`,
    {
      headers: {
        Accept: 'application/json',
        'Accept-Language': 'vi',
      },
    },
  );

  if (!response.ok) {
    throw new Error(`Nominatim HTTP ${response.status}`);
  }

  const data: unknown = await response.json();
  return parseNominatimResults(data);
}
