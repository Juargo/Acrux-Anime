import { Prisma, type PrismaClient } from '../../../generated/prisma/client.js';
import { searchKey } from '../search-key.js';

// The read side of the drama table (ADR-0046). The API role can only SELECT from it. The
// table holds every scripted show of TVmaze, and two worlds read it: Dramas, the shows of
// six Asian countries, and Series, every other show. Nothing stored says the world of a row.
export const WORLDS = ['dramas', 'series'] as const;
export type World = (typeof WORLDS)[number];

const DRAMA_ORIGINS = ['KR', 'JP', 'CN', 'TH', 'TW', 'HK'] as const;
// The countries of the Series world that have a door; the others have no origin.
const SERIES_ORIGINS = ['US', 'GB', 'ES', 'MX', 'TR', 'FR'] as const;
export const ORIGINS = [...DRAMA_ORIGINS, ...SERIES_ORIGINS] as const;
export type Origin = (typeof ORIGINS)[number];
export const WORLD_ORIGINS: Record<World, readonly Origin[]> = {
  dramas: DRAMA_ORIGINS,
  series: SERIES_ORIGINS,
};

// TVmaze has no adult flag, only this genre. RF-11: adult content is never served.
const ADULT_GENRE = 'Adult';
// The language tells the origin of a drama whose network has no country. Taiwan and Hong
// Kong have none of their own: Chinese without a country counts as China. A series without
// country has no origin: English or Spanish do not tell one country.
const ORIGIN_LANGUAGE: Partial<Record<Origin, string>> = {
  KR: 'Korean',
  JP: 'Japanese',
  CN: 'Chinese',
  TH: 'Thai',
};
const DRAMA_LANGUAGES = Object.values(ORIGIN_LANGUAGE);

export interface DramaRow {
  id: number;
  title: string;
  aliases: string[];
  summary: string | null;
  coverUrl: string | null;
  tvmazeUrl: string;
  country: string | null;
  language: string | null;
  // Derived: the country when it is one of ORIGINS, else the language when there is no country.
  origin: Origin | null;
  year: number | null;
  seasons: number | null;
  episodes: number | null;
  genres: string[];
}

export interface DramaBrowseQuery {
  world: World;
  // Part of the title or of an alias; case, accents and tone marks do not count.
  search?: string;
  origin?: Origin;
  genres: string[];
  offset: number;
  limit: number;
}

export interface DramaCatalogRepository {
  // The shows of one world, most popular first. Adult ones never come out.
  browse(query: DramaBrowseQuery): Promise<DramaRow[]>;
  // The shows the table holds among the ids, of any world, adult ones left out.
  byIds(ids: readonly number[]): Promise<DramaRow[]>;
  // The genres of the shows served in one world, in alphabetical order.
  genres(world: World): Promise<string[]>;
}

const select = {
  id: true,
  title: true,
  aliases: true,
  summary: true,
  coverUrl: true,
  tvmazeUrl: true,
  country: true,
  language: true,
  year: true,
  seasons: true,
  episodes: true,
  genres: true,
} as const;

const isOrigin = (value: string | null): value is Origin =>
  ORIGINS.some((origin) => origin === value);

function originOf(country: string | null, language: string | null): Origin | null {
  if (isOrigin(country)) return country;
  if (country !== null || language === null) return null;
  return ORIGINS.find((origin) => ORIGIN_LANGUAGE[origin] === language) ?? null;
}

const notAdult: Prisma.DramaWhereInput = { NOT: { genres: { has: ADULT_GENRE } } };

// A show is a drama by its country, or by its language when it has no country. Every other
// show is a series; that side is spelled out because NOT would drop the rows with a null.
const WORLD_ROWS: Record<World, Prisma.DramaWhereInput> = {
  dramas: {
    OR: [
      { country: { in: [...DRAMA_ORIGINS] } },
      { country: null, language: { in: DRAMA_LANGUAGES } },
    ],
  },
  series: {
    OR: [
      { country: { notIn: [...DRAMA_ORIGINS] } },
      { country: null, language: null },
      { country: null, language: { notIn: DRAMA_LANGUAGES } },
    ],
  },
};

// The same rule in SQL, for the query Prisma cannot build.
const IS_DRAMA = Prisma.sql`(
  COALESCE("country" = ANY(${[...DRAMA_ORIGINS]}), FALSE)
  OR ("country" IS NULL AND COALESCE("language" = ANY(${DRAMA_LANGUAGES}), FALSE))
)`;
const WORLD_SQL: Record<World, Prisma.Sql> = {
  dramas: IS_DRAMA,
  series: Prisma.sql`NOT ${IS_DRAMA}`,
};

function inOrigin(origin: Origin): Prisma.DramaWhereInput {
  const language = ORIGIN_LANGUAGE[origin];
  if (language === undefined) return { country: origin };
  return { OR: [{ country: origin }, { country: null, language }] };
}

// search_text holds search keys; LIKE wildcards in the name are plain characters.
function named(search: string): Prisma.DramaWhereInput {
  return { searchText: { contains: searchKey(search).replace(/[\\%_]/g, '\\$&') } };
}

function toRow(row: Omit<DramaRow, 'origin'>): DramaRow {
  return { ...row, origin: originOf(row.country, row.language) };
}

export function createDramaCatalogRepository(prisma: PrismaClient): DramaCatalogRepository {
  return {
    browse: async ({ world, search, origin, genres, offset, limit }) => {
      const rows = await prisma.drama.findMany({
        where: {
          AND: [
            notAdult,
            WORLD_ROWS[world],
            ...(search === undefined ? [] : [named(search)]),
            ...(origin === undefined ? [] : [inOrigin(origin)]),
            ...(genres.length === 0 ? [] : [{ genres: { hasSome: genres } }]),
          ],
        },
        orderBy: [{ weight: 'desc' }, { id: 'asc' }],
        skip: offset,
        take: limit,
        select,
      });
      return rows.map(toRow);
    },

    byIds: async (ids) => {
      const rows = await prisma.drama.findMany({
        where: { AND: [notAdult, { id: { in: [...ids] } }] },
        select,
      });
      return rows.map(toRow);
    },

    genres: async (world) => {
      const rows = await prisma.$queryRaw<{ genre: string }[]>`
        SELECT DISTINCT unnest("genres") AS genre FROM "drama"
        WHERE NOT ${ADULT_GENRE} = ANY("genres") AND ${WORLD_SQL[world]} ORDER BY genre
      `;
      return rows.map((row) => row.genre);
    },
  };
}
