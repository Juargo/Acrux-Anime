import type {
  DramaCatalogRepository,
  DramaRow,
  Origin,
  World,
} from '../repositories/drama-catalog.repository.js';

export const DRAMA_PAGE_SIZE = 50;

export interface DramaFilters {
  search?: string;
  origin?: Origin;
  genres: string[];
}

export interface DramaPage {
  items: DramaRow[];
  nextPage: number | null;
}

export interface DramaLookup {
  items: DramaRow[];
  // Ids the table does not serve: unknown ones, and adult ones.
  missing: number[];
}

// One service for the two worlds of the table: Dramas and Series.
export interface DramaService {
  browse(world: World, filters: DramaFilters, page: number): Promise<DramaPage>;
  // Of any world: a mark points at a show, whatever its world.
  byIds(ids: readonly number[]): Promise<DramaLookup>;
  genres(world: World): Promise<string[]>;
}

export function createDramaService(repository: DramaCatalogRepository): DramaService {
  return {
    browse: async (world, filters, page) => {
      // One row more than the page tells whether another page follows.
      const rows = await repository.browse({
        world,
        ...filters,
        offset: (page - 1) * DRAMA_PAGE_SIZE,
        limit: DRAMA_PAGE_SIZE + 1,
      });
      return {
        items: rows.slice(0, DRAMA_PAGE_SIZE),
        nextPage: rows.length > DRAMA_PAGE_SIZE ? page + 1 : null,
      };
    },

    byIds: async (ids) => {
      const items = await repository.byIds(ids);
      const found = new Set(items.map((item) => item.id));
      return { items, missing: ids.filter((id) => !found.has(id)) };
    },

    genres: (world) => repository.genres(world),
  };
}
