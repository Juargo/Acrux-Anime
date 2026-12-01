import type { Origin, ShowWorld } from '../drama-source/client';

// The countries of the Dramas world in the order of the boards, not the one of the API.
const DRAMA_COUNTRIES = ['KR', 'CN', 'JP', 'TH', 'TW', 'HK'] as const satisfies readonly Origin[];
type DramaCountry = (typeof DRAMA_COUNTRIES)[number];

// The countries with a door in each world. Any other country of Series has no door: its shows
// are reached by the search and with no country taken.
export const COUNTRIES: Record<ShowWorld, readonly Origin[]> = {
  dramas: DRAMA_COUNTRIES,
  series: ['US', 'GB', 'ES', 'MX', 'TR', 'FR'],
};

/** Whether a country carries a tag («K-drama»): the ones of the Dramas world do. */
export const hasTag = (country: Origin): country is DramaCountry =>
  (DRAMA_COUNTRIES as readonly Origin[]).includes(country);

/** The country a world opens on, when the address names one of its own. */
export const doorOrigin = (world: ShowWorld, origin: string | null) =>
  COUNTRIES[world].find((country) => country === origin);
