import { z } from 'zod';
import { coverUrl, getJson } from '../catalog-source/client';

// Dramas and series come from our own API too (ADR-0046); the browser never calls TVmaze.
// Nothing here is stored: TanStack Query keeps the answers in memory only.
const DRAMAS_PATH = '/api/v1/dramas';

// The two worlds the shows of TVmaze are read by. A show belongs to one; its shape is the same.
export type ShowWorld = 'dramas' | 'series';
const WORLD_PATH: Record<ShowWorld, string> = { dramas: DRAMAS_PATH, series: '/api/v1/series' };

// The countries the API names: the six of the Dramas world, then the six of Series.
export const ORIGINS = [
  'KR',
  'JP',
  'CN',
  'TH',
  'TW',
  'HK',
  'US',
  'GB',
  'ES',
  'MX',
  'TR',
  'FR',
] as const;
export type Origin = (typeof ORIGINS)[number];

export const dramaSchema = z.object({
  id: z.number().int().positive(),
  // The international title, as TVmaze names the show.
  title: z.string(),
  coverUrl,
  // The country, or null when the API cannot tell.
  origin: z.enum(ORIGINS).nullable(),
  year: z.number().int().nullable(),
  // Null until the loader reads the detail of the show: never shown as zero.
  seasons: z.number().int().nonnegative().nullable(),
  episodes: z.number().int().nonnegative().nullable(),
  genres: z.array(z.string()),
});

export type Drama = z.infer<typeof dramaSchema>;

const dramaPageSchema = z.object({
  items: z.array(dramaSchema),
  nextPage: z.number().int().nullable(),
});
const genresSchema = z.object({ items: z.array(z.string()) });
// The ids the catalog does not serve come in "missing"; nothing here needs them.
const byIdsSchema = z.object({ items: z.array(dramaSchema) });
// The most ids the API takes in one request.
const BY_IDS_BATCH = 100;

export type DramaPage = z.infer<typeof dramaPageSchema>;

export interface DramaBrowseParams {
  search?: string | undefined;
  // One country, or none for all of them.
  origin?: Origin | undefined;
  genres: readonly string[];
}

export interface DramaClient {
  // The world browse and genres read; it also keeps the cached answers of each world apart.
  readonly world: ShowWorld;
  browse(params: DramaBrowseParams, page: number): Promise<DramaPage>;
  // The shows the catalog serves among the ids, of any world and in no particular order.
  byIds(ids: readonly number[]): Promise<Drama[]>;
  genres(): Promise<string[]>;
}

export function createDramaClient(
  options: { fetch?: typeof fetch; world?: ShowWorld } = {},
): DramaClient {
  const fetchFn = options.fetch ?? ((input, init) => fetch(input, init));
  const world = options.world ?? 'dramas';
  const path = WORLD_PATH[world];
  return {
    world,
    browse(params, page) {
      const query = new URLSearchParams();
      if (params.search) query.set('search', params.search);
      if (params.origin) query.set('origin', params.origin);
      if (params.genres.length > 0) query.set('genres', params.genres.join(','));
      query.set('page', String(page));
      return getJson(fetchFn, `${path}?${query}`, dramaPageSchema);
    },
    async byIds(ids) {
      const unique = [...new Set(ids)];
      const batches: number[][] = [];
      for (let start = 0; start < unique.length; start += BY_IDS_BATCH) {
        batches.push(unique.slice(start, start + BY_IDS_BATCH));
      }
      // Marks point at a show of any world, and the drama route serves them all.
      const pages = await Promise.all(
        batches.map((batch) =>
          getJson(fetchFn, `${DRAMAS_PATH}/by-ids?ids=${batch.join(',')}`, byIdsSchema),
        ),
      );
      return pages.flatMap((page) => page.items);
    },
    async genres() {
      return (await getJson(fetchFn, `${path}/genres`, genresSchema)).items;
    },
  };
}
