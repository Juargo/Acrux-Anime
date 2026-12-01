// The drama and series API intercepted with context.route() (ADR-0046): the browser's calls to
// /api/v1/dramas/** and /api/v1/series/** get fixed answers with the same shapes as
// apps/api/src/modules/dramas. Nothing loads TVmaze data into the test database:
// support/start-api.ts only writes the rows of DRAMAS and SERIES, so the real API can mark them
// (#154). Covers come from the host that installCatalog already answers.
import type { BrowserContext, Route } from '@playwright/test';

interface Drama {
  id: number;
  title: string;
  origin: 'KR' | 'JP' | 'CN' | 'TH' | 'TW' | 'HK' | 'US' | 'GB' | 'ES' | 'MX' | 'TR' | 'FR' | null;
  year: number | null;
  // Null until the loader reads the detail of the show.
  seasons: number | null;
  episodes: number | null;
  genres: string[];
}

export const DRAMAS: Drama[] = [
  {
    id: 38963,
    title: 'Crash Landing on You',
    origin: 'KR',
    year: 2019,
    seasons: 1,
    episodes: 16,
    genres: ['Drama', 'Romance'],
  },
  {
    id: 52341,
    title: 'Alice in Borderland',
    origin: 'JP',
    year: 2020,
    seasons: 3,
    episodes: 24,
    genres: ['Drama', 'Thriller'],
  },
  // Listed by TVmaze but its detail is not read yet: no seasons and no episodes.
  {
    id: 71002,
    title: 'The Untold Palace',
    origin: 'CN',
    year: 2023,
    seasons: null,
    episodes: null,
    genres: ['Drama'],
  },
];

// The Series world: the shows outside the Dramas world, read from their own routes.
export const SERIES: Drama[] = [
  {
    id: 169,
    title: 'Breaking Bad',
    origin: 'US',
    year: 2008,
    seasons: 5,
    episodes: 62,
    genres: ['Crime', 'Drama', 'Thriller'],
  },
  {
    id: 27436,
    title: 'La casa de papel',
    origin: 'ES',
    year: 2017,
    seasons: 3,
    episodes: 41,
    genres: ['Action', 'Crime', 'Thriller'],
  },
];

const coverOf = (id: number) => `https://covers.e2e.test/dramas/e2e-${id}.png`;

function toJson(drama: Drama) {
  return {
    ...drama,
    aliases: [],
    summary: null,
    coverUrl: coverOf(drama.id),
    tvmazeUrl: `https://www.tvmaze.com/shows/${drama.id}`,
    country: drama.origin,
    language: null,
  };
}

const WORLDS = [
  { path: '/api/v1/dramas', shows: DRAMAS },
  { path: '/api/v1/series', shows: SERIES },
];

export function answer(url: URL): unknown {
  const { pathname, searchParams: params } = url;
  const world = WORLDS.find((it) => pathname === it.path || pathname === `${it.path}/genres`);
  if (world && pathname === world.path) {
    const search = params.get('search')?.toLowerCase();
    const origin = params.get('origin');
    const genres = params.get('genres')?.split(',') ?? [];
    const items = world.shows.filter(
      (drama) =>
        (!search || drama.title.toLowerCase().includes(search)) &&
        (!origin || drama.origin === origin) &&
        genres.every((genre) => drama.genres.includes(genre)),
    );
    return { items: items.map(toJson), nextPage: null };
  }
  if (pathname === '/api/v1/dramas/by-ids') {
    // A mark points at a show of any world, so this route serves both.
    const shows = [...DRAMAS, ...SERIES];
    const ids = (params.get('ids') ?? '').split(',').map(Number);
    return {
      items: shows.filter((drama) => ids.includes(drama.id)).map(toJson),
      missing: ids.filter((id) => !shows.some((drama) => drama.id === id)),
    };
  }
  if (world) {
    return { items: [...new Set(world.shows.flatMap((show) => show.genres))].sort() };
  }
  throw new Error(`Unknown drama route: ${pathname}`);
}

async function dramas(route: Route) {
  try {
    return await route.fulfill({ status: 200, json: answer(new URL(route.request().url())) });
  } catch (error) {
    return route.fulfill({
      status: 400,
      json: { code: 'dramas.invalid_query', detail: String(error) },
    });
  }
}

export async function installDramas(context: BrowserContext) {
  await context.route((url) => WORLDS.some((world) => url.pathname.startsWith(world.path)), dramas);
}
