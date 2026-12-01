// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Profile } from '../profile-api';
import { Home } from '../routes/Home';
import { signedInRoutes } from '../routes/signed-in-routes';

const profile: Profile = {
  displayName: 'Camila',
  avatarUrl: null,
  avatarPreset: 'lavanda',
  locale: 'es',
  listVisibility: 'private',
  counterMode: 'franchise',
  handle: 'camila',
  shownTotal: null,
  shownMode: null,
  cardShared: false,
  createdAt: '2026-11-01T12:00:00.000Z',
  analyticsId: null,
};

const requested: string[] = [];

function api(input: RequestInfo | URL): Response {
  const url = new URL(String(input), 'http://localhost');
  requested.push(`${url.pathname}${url.search}`);
  if (url.pathname === '/api/v1/dramas') {
    return Response.json({
      items: [
        {
          id: 1,
          title: 'Crash Landing on You',
          coverUrl: null,
          origin: 'KR',
          year: 2019,
          seasons: null,
          episodes: null,
          genres: [],
        },
      ],
      nextPage: null,
    });
  }
  if (url.pathname === '/api/v1/series') {
    return Response.json({
      items: [
        {
          id: 100,
          title: 'Breaking Bad',
          coverUrl: null,
          origin: 'US',
          year: 2008,
          seasons: null,
          episodes: null,
          genres: [],
        },
      ],
      nextPage: null,
    });
  }
  if (url.pathname === '/api/v1/series/genres') {
    return Response.json({ items: ['Romance', 'Thriller'] });
  }
  if (url.pathname === '/api/v1/catalog/anime') {
    return Response.json({
      items: [
        {
          id: 154587,
          title: 'Sousou no Frieren',
          titleEnglish: null,
          titleJapanese: null,
          coverUrl: null,
          format: 'TV',
          startDate: '2023-09-29',
          year: 2023,
          episodes: 28,
          durationMinutes: 24,
          genres: [],
          relations: [],
        },
      ],
      chain: [],
      related: [],
      nextPage: null,
    });
  }
  if (url.pathname === '/api/v1/catalog/franchise-years') return Response.json({ years: [] });
  if (url.pathname === '/api/v1/catalog/genres') {
    return Response.json({ items: ['Romance', 'Sci-Fi'] });
  }
  if (url.pathname === '/api/v1/dramas/genres') {
    return Response.json({ items: ['Romance', 'Thriller'] });
  }
  return Response.json({ items: [] });
}

beforeEach(() => {
  requested.length = 0;
  window.localStorage.clear();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => api(input)),
  );
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function renderAt(path: string) {
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: (
          <Home
            profile={profile}
            onSignOut={vi.fn()}
            signingOut={false}
            signOutFailed={false}
            getToken={async () => 'jwt'}
          />
        ),
        children: signedInRoutes,
      },
    ],
    { initialEntries: [path] },
  );
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

describe('the map of worlds', () => {
  it('is where Explorar opens while no world was visited yet (S2)', async () => {
    const router = renderAt('/');

    expect(await screen.findByRole('heading', { level: 1, name: 'Elige un mundo' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/mundos');
    // The map asks for no catalog.
    expect(requested.filter((path) => path.startsWith('/api/v1/catalog/anime'))).toEqual([]);
    expect(requested.filter((path) => path.startsWith('/api/v1/dramas'))).toEqual([]);
  });

  it('has a door to Anime, one to Dramas and one to Series, with no locked world (S1)', async () => {
    renderAt('/mundos');
    await screen.findByRole('heading', { level: 1, name: 'Elige un mundo' });

    expect(screen.getByRole('link', { name: 'Entrar a Anime' }).getAttribute('href')).toBe(
      '/anime',
    );
    expect(screen.getByRole('link', { name: 'Entrar a Dramas' }).getAttribute('href')).toBe(
      '/dramas',
    );
    expect(screen.getByRole('link', { name: 'Entrar a Series' }).getAttribute('href')).toBe(
      '/series',
    );
    expect(screen.queryByText('Mundo bloqueado')).toBeNull();
  });

  it('has one door per country of Series, in order, with the name and no tag (S2, S3)', async () => {
    renderAt('/mundos');
    await screen.findByRole('heading', { level: 1, name: 'Elige un mundo' });

    const series = screen.getByRole('heading', { level: 2, name: 'Series' }).closest('section');
    const doors = within(series as HTMLElement)
      .getAllByRole('link')
      .filter((link) => link.getAttribute('href')?.includes('origin='));
    expect(doors.map((door) => [door.textContent, door.getAttribute('href')])).toEqual([
      ['Estados Unidos', '/series?origin=US'],
      ['Reino Unido', '/series?origin=GB'],
      ['España', '/series?origin=ES'],
      ['México', '/series?origin=MX'],
      ['Turquía', '/series?origin=TR'],
      ['Francia', '/series?origin=FR'],
    ]);
  });

  it('keeps Explorar current in the navigation (S1)', async () => {
    renderAt('/mundos');
    await screen.findByRole('heading', { level: 1, name: 'Elige un mundo' });

    expect(screen.getByRole('link', { name: 'Explorar' }).getAttribute('aria-current')).toBe(
      'page',
    );
  });
});

describe('the last world', () => {
  it('reopens Dramas after a visit to Dramas (S2)', async () => {
    renderAt('/dramas');
    await screen.findByText('Crash Landing on You');
    cleanup();

    const router = renderAt('/');

    expect(await screen.findByText('Crash Landing on You')).toBeTruthy();
    expect(router.state.location.pathname).toBe('/dramas');
  });

  it('reopens Anime after a visit to Anime (S2)', async () => {
    renderAt('/anime');
    await screen.findByText('Sousou no Frieren');
    cleanup();

    const router = renderAt('/');

    expect(await screen.findByText('Sousou no Frieren')).toBeTruthy();
    expect(router.state.location.pathname).toBe('/anime');
  });

  it('is the last one visited, not the first (S2)', async () => {
    renderAt('/dramas');
    await screen.findByText('Crash Landing on You');
    cleanup();
    renderAt('/anime');
    await screen.findByText('Sousou no Frieren');
    cleanup();

    const router = renderAt('/');

    await waitFor(() => expect(router.state.location.pathname).toBe('/anime'));
  });

  it('is not changed by a visit to the map (S2)', async () => {
    renderAt('/dramas');
    await screen.findByText('Crash Landing on You');
    cleanup();
    renderAt('/mundos');
    await screen.findByRole('heading', { level: 1, name: 'Elige un mundo' });
    cleanup();

    const router = renderAt('/');

    await waitFor(() => expect(router.state.location.pathname).toBe('/dramas'));
  });

  it('falls back to the map when what the device kept is not a world (S4)', async () => {
    window.localStorage.setItem('acrux.lastWorld', 'manga');

    const router = renderAt('/');

    expect(await screen.findByRole('heading', { level: 1, name: 'Elige un mundo' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/mundos');
  });

  it('falls back to the map when the device gives no storage (S4)', async () => {
    renderAt('/dramas');
    await screen.findByText('Crash Landing on You');
    cleanup();
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation((key) => {
      if (key === 'acrux.lastWorld') throw new Error('denied');
      return null;
    });

    const router = renderAt('/');

    expect(await screen.findByRole('heading', { level: 1, name: 'Elige un mundo' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/mundos');
  });
});

describe('a world', () => {
  it('names Anime in its header and has the way back to the map (S5)', async () => {
    renderAt('/anime');
    await screen.findByText('Sousou no Frieren');

    expect(screen.getByRole('heading', { level: 1, name: 'Anime' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Volver a los mundos' }).getAttribute('href')).toBe(
      '/mundos',
    );
    expect(screen.queryByRole('group', { name: 'Qué explorar' })).toBeNull();
  });

  it('names Dramas in its header and has the way back to the map (S5)', async () => {
    renderAt('/dramas');
    await screen.findByText('Crash Landing on You');

    expect(screen.getByRole('heading', { level: 1, name: 'Dramas' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Volver a los mundos' }).getAttribute('href')).toBe(
      '/mundos',
    );
    expect(screen.queryByRole('group', { name: 'Qué explorar' })).toBeNull();
  });
});

const catalogRequests = () =>
  requested
    .filter((path) => path.startsWith('/api/v1/catalog/anime'))
    .map((path) => decodeURIComponent(path));
const dramaRequests = () => requested.filter((path) => path.startsWith('/api/v1/dramas?'));
const seriesRequests = () => requested.filter((path) => path.startsWith('/api/v1/series?'));

describe('the doors by level', () => {
  it('has one door per era on the map, in order, each into the Anime world (S6)', async () => {
    renderAt('/mundos');
    await screen.findByRole('heading', { level: 1, name: 'Elige un mundo' });

    const anime = screen.getByRole('heading', { level: 2, name: 'Anime' }).closest('section');
    const doors = within(anime as HTMLElement)
      .getAllByRole('link')
      .filter((link) => link.getAttribute('href')?.includes('era='));
    expect(
      doors.map((door) => [door.getAttribute('aria-label'), door.getAttribute('href')]),
    ).toEqual([
      ['Pioneros, 1917–1959', '/anime?era=pioneers'],
      ['Era Tezuka, 1960–1979', '/anime?era=tezuka'],
      ['Boom OVA, 1980–1994', '/anime?era=ovaBoom'],
      ['Edad de oro, 1995–2005', '/anime?era=goldenAge'],
      ['Era digital, 2006–2014', '/anime?era=digital'],
      ['Streaming, 2015–hoy', '/anime?era=streaming'],
    ]);
  });

  it('has one door per country on the map, each into the Dramas world (S6)', async () => {
    renderAt('/mundos');
    await screen.findByRole('heading', { level: 1, name: 'Elige un mundo' });

    const dramas = screen.getByRole('heading', { level: 2, name: 'Dramas' }).closest('section');
    const doors = within(dramas as HTMLElement)
      .getAllByRole('link')
      .filter((link) => link.getAttribute('href')?.includes('origin='));
    expect(doors.map((door) => [door.textContent, door.getAttribute('href')])).toEqual([
      ['CoreaK-drama', '/dramas?origin=KR'],
      ['ChinaC-drama', '/dramas?origin=CN'],
      ['JapónJ-drama', '/dramas?origin=JP'],
      ['TailandiaLakorn', '/dramas?origin=TH'],
      ['TaiwánTW-drama', '/dramas?origin=TW'],
      ['Hong KongHK-drama', '/dramas?origin=HK'],
    ]);
  });

  it('opens the Anime world on the years of the era of its door (S6)', async () => {
    renderAt('/anime?era=goldenAge');
    await screen.findByText('Sousou no Frieren');

    expect(catalogRequests().at(-1)).toContain(
      'years=1995,1996,1997,1998,1999,2000,2001,2002,2003,2004,2005',
    );
    // The stop of the era is taken, and its years are in view as the whole era.
    expect(
      screen.getByRole('button', { name: 'Edad de oro, 1995–2005' }).getAttribute('aria-pressed'),
    ).toBe('true');
    const years = within(screen.getByRole('region', { name: 'Edad de oro' }));
    expect(years.getByRole('button', { name: 'Todos' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('opens the Anime world on every year without a door, or with an unknown one', async () => {
    for (const path of ['/anime', '/anime?era=manga']) {
      requested.length = 0;
      renderAt(path);
      await screen.findByText('Sousou no Frieren');

      expect(catalogRequests().length).toBeGreaterThan(0);
      expect(catalogRequests().filter((request) => request.includes('years='))).toEqual([]);
      cleanup();
    }
  });

  it('opens the Dramas world on the country of its door (S6)', async () => {
    renderAt('/dramas?origin=KR');
    await screen.findByText('Crash Landing on You');

    expect(dramaRequests().at(-1)).toContain('origin=KR');
    expect(screen.getByRole('button', { name: 'Corea' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('heading', { level: 2, name: 'Dramas de Corea' })).toBeTruthy();
  });

  it('opens the Dramas world on every country without a door, or with an unknown one', async () => {
    for (const path of ['/dramas', '/dramas?origin=AR']) {
      requested.length = 0;
      renderAt(path);
      await screen.findByText('Crash Landing on You');

      expect(dramaRequests().length).toBeGreaterThan(0);
      expect(dramaRequests().filter((request) => request.includes('origin='))).toEqual([]);
      cleanup();
    }
  });
});

describe('crossing the worlds by genre (S9)', () => {
  it('offers the crossings on the map, each one a door to its genre', async () => {
    renderAt('/mundos');
    await screen.findByRole('heading', { level: 1, name: 'Elige un mundo' });

    const crossings = within(
      screen.getByRole('navigation', { name: 'Cruza los mundos por género' }),
    );
    expect(
      crossings.getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')]),
    ).toEqual([
      ['Romance', '/mundos/genero/romance'],
      ['Misterio', '/mundos/genero/mystery'],
      ['Comedia', '/mundos/genero/comedy'],
      ['Fantasía', '/mundos/genero/fantasy'],
    ]);
  });

  it('shows one genre in every world, asking each catalog by the name it uses', async () => {
    renderAt('/mundos/genero/sci-fi');

    expect(await screen.findByRole('heading', { level: 1, name: 'Ciencia ficción' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Volver a los mundos' }).getAttribute('href')).toBe(
      '/mundos',
    );

    const anime = within(screen.getByRole('region', { name: 'En Anime' }));
    const frieren = await anime.findByRole('link', { name: 'Sousou no Frieren' });
    expect(frieren.getAttribute('href')).toBe('/franquicia/154587');
    expect(anime.getByRole('link', { name: 'Ir al mundo Anime' }).getAttribute('href')).toBe(
      '/anime?genre=Sci-Fi',
    );

    const dramas = within(screen.getByRole('region', { name: 'En Dramas' }));
    expect((await dramas.findByText('Crash Landing on You')).closest('li')?.textContent).toContain(
      'Corea · 2019',
    );
    expect(dramas.getByRole('link', { name: 'Ir al mundo Dramas' }).getAttribute('href')).toBe(
      '/dramas?genre=Science-Fiction',
    );

    expect(catalogRequests().at(-1)).toContain('genres=Sci-Fi');
    expect(dramaRequests().at(-1)).toContain('genres=Science-Fiction');
    // Series reads its own world with the genre name of the dramas; both sources are credited.
    const series = within(screen.getByRole('region', { name: 'En Series' }));
    expect(await series.findByText('Breaking Bad')).toBeTruthy();
    expect(series.getByRole('link', { name: 'Ir al mundo Series' }).getAttribute('href')).toBe(
      '/series?genre=Science-Fiction',
    );
    expect(seriesRequests().at(-1)).toContain('genres=Science-Fiction');
    expect(screen.queryByText('Mundo bloqueado')).toBeNull();
    expect(screen.getByRole('link', { name: 'MyAnimeList' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'TVmaze' })).toBeTruthy();
  });

  it('moves between genres from the crossing, with the one in view marked', async () => {
    renderAt('/mundos/genero/romance');
    await screen.findByRole('heading', { level: 1, name: 'Romance' });

    const genres = within(screen.getByRole('navigation', { name: 'Géneros' }));
    expect(genres.getByRole('link', { name: 'Romance' }).getAttribute('aria-current')).toBe('page');
    expect(genres.getByRole('link', { name: 'Suspenso' }).getAttribute('href')).toBe(
      '/mundos/genero/suspense',
    );
    expect(genres.getByRole('link', { name: 'Suspenso' }).getAttribute('aria-current')).toBeNull();
  });

  it('says so when a world has nothing of the genre', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) =>
        String(input).includes('/api/v1/dramas?')
          ? Response.json({ items: [], nextPage: null })
          : api(input),
      ),
    );
    renderAt('/mundos/genero/romance');

    const dramas = within(await screen.findByRole('region', { name: 'En Dramas' }));
    expect(await dramas.findByText('Nada de este género por aquí todavía.')).toBeTruthy();
  });

  it('goes back to the map for a genre that crosses no world', async () => {
    renderAt('/mundos/genero/ecchi');

    expect(await screen.findByRole('heading', { level: 1, name: 'Elige un mundo' })).toBeTruthy();
  });

  it('opens each world on the genre of the crossing', async () => {
    renderAt('/anime?genre=Sci-Fi');
    await screen.findByText('Sousou no Frieren');
    expect(catalogRequests().at(-1)).toContain('genres=Sci-Fi');
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Género' }).checked).toBe(true);
    expect(
      (await screen.findByRole('button', { name: 'Ciencia ficción' })).getAttribute('aria-pressed'),
    ).toBe('true');
    cleanup();

    renderAt('/dramas?genre=Thriller');
    await screen.findByText('Crash Landing on You');
    expect(dramaRequests().at(-1)).toContain('genres=Thriller');
    expect(
      (await screen.findByRole('button', { name: 'Thriller' })).getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('opens a world unfiltered for a genre it does not have', async () => {
    renderAt('/anime?genre=Thriller');
    await screen.findByText('Sousou no Frieren');

    expect(catalogRequests().filter((request) => request.includes('genres='))).toEqual([]);
  });
});

describe('searching across the worlds (S9)', () => {
  const searchField = () => screen.getByRole('searchbox', { name: 'Buscar en todos los mundos' });

  it('searches every world from the map', async () => {
    const router = renderAt('/mundos');
    await screen.findByRole('heading', { level: 1, name: 'Elige un mundo' });

    await userEvent.type(searchField(), ' frieren {Enter}');

    expect(await screen.findByRole('heading', { level: 1, name: 'Búsqueda' })).toBeTruthy();
    expect(`${router.state.location.pathname}${router.state.location.search}`).toBe(
      '/mundos/buscar?q=frieren',
    );
    expect(searchField()).toHaveProperty('value', 'frieren');

    const anime = within(screen.getByRole('region', { name: 'En Anime' }));
    expect(
      (await anime.findByRole('link', { name: 'Sousou no Frieren' })).getAttribute('href'),
    ).toBe('/franquicia/154587');
    expect(anime.getByRole('link', { name: 'Ir al mundo Anime' }).getAttribute('href')).toBe(
      '/anime?q=frieren',
    );
    const dramas = within(screen.getByRole('region', { name: 'En Dramas' }));
    expect(await dramas.findByText('Crash Landing on You')).toBeTruthy();
    expect(dramas.getByRole('link', { name: 'Ir al mundo Dramas' }).getAttribute('href')).toBe(
      '/dramas?q=frieren',
    );

    expect(catalogRequests().at(-1)).toContain('search=frieren');
    expect(dramaRequests().at(-1)).toContain('search=frieren');
    const series = within(screen.getByRole('region', { name: 'En Series' }));
    expect((await series.findByText('Breaking Bad')).closest('li')?.textContent).toContain(
      'Estados Unidos · 2008',
    );
    expect(series.getByRole('link', { name: 'Ir al mundo Series' }).getAttribute('href')).toBe(
      '/series?q=frieren',
    );
    expect(seriesRequests().at(-1)).toContain('search=frieren');
    expect(screen.queryByText('Mundo bloqueado')).toBeNull();
    expect(screen.getByRole('link', { name: 'MyAnimeList' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'TVmaze' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Volver a los mundos' }).getAttribute('href')).toBe(
      '/mundos',
    );
  });

  it('stays on the map when there is nothing to search', async () => {
    const router = renderAt('/mundos');
    await screen.findByRole('heading', { level: 1, name: 'Elige un mundo' });

    await userEvent.type(searchField(), '   {Enter}');
    await userEvent.click(screen.getByRole('button', { name: 'Buscar' }));

    expect(router.state.location.pathname).toBe('/mundos');
    expect(catalogRequests()).toEqual([]);
  });

  it('searches again from the results, with the button as well', async () => {
    const router = renderAt('/mundos/buscar?q=frieren');
    await screen.findByRole('heading', { level: 1, name: 'Búsqueda' });

    await userEvent.clear(searchField());
    await userEvent.type(searchField(), 'one piece');
    await userEvent.click(screen.getByRole('button', { name: 'Buscar' }));

    await waitFor(() => expect(router.state.location.search).toBe('?q=one+piece'));
    await waitFor(() => expect(catalogRequests().at(-1)).toContain('search=one+piece'));
    expect(screen.getByRole('link', { name: 'Ir al mundo Dramas' }).getAttribute('href')).toBe(
      '/dramas?q=one+piece',
    );
  });

  it('says what each world did not find, and that drama titles are international', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) =>
        /\/api\/v1\/(dramas|catalog\/anime)\?/.test(String(input))
          ? Response.json({ items: [], chain: [], related: [], nextPage: null })
          : api(input),
      ),
    );
    renderAt('/mundos/buscar?q=zzz');

    const anime = within(await screen.findByRole('region', { name: 'En Anime' }));
    expect(await anime.findByText('No encontramos animes para «zzz».')).toBeTruthy();
    const dramas = within(screen.getByRole('region', { name: 'En Dramas' }));
    expect(await dramas.findByText('No encontramos dramas para «zzz».')).toBeTruthy();
    expect(dramas.getByText(/versión internacional/)).toBeTruthy();
  });

  it('goes back to the map without anything to search', async () => {
    renderAt('/mundos/buscar?q=%20');

    expect(await screen.findByRole('heading', { level: 1, name: 'Elige un mundo' })).toBeTruthy();
    expect(catalogRequests()).toEqual([]);
  });

  it('opens each world on the search, with its search box in view', async () => {
    renderAt('/anime?q=frieren');
    await screen.findByText('Sousou no Frieren');
    expect(screen.getByRole('searchbox', { name: 'Buscar anime' })).toHaveProperty(
      'value',
      'frieren',
    );
    expect(catalogRequests().at(-1)).toContain('search=frieren');
    cleanup();

    renderAt('/dramas?q=crash');
    await screen.findByText('Crash Landing on You');
    expect(screen.getByRole('searchbox', { name: 'Buscar dramas' })).toHaveProperty(
      'value',
      'crash',
    );
    expect(dramaRequests().at(-1)).toContain('search=crash');
  });
});

describe('the Series world', () => {
  it('reads /api/v1/series on the country of its door and names the series, not dramas (S2, S3)', async () => {
    renderAt('/series?origin=MX');
    await screen.findByText('Breaking Bad');

    expect(seriesRequests().at(-1)).toContain('origin=MX');
    expect(requested.filter((path) => path.startsWith('/api/v1/dramas?'))).toEqual([]);
    expect(screen.getByRole('heading', { level: 1, name: 'Series' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Series de México' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'México' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(screen.getByRole('list', { name: 'Series' })).toBeTruthy();
  });

  it('shows the six countries as tiles with no tag, one taken at most (S2, S3)', async () => {
    renderAt('/series');
    await screen.findByText('Breaking Bad');

    const tiles = within(screen.getByRole('group', { name: 'País' })).getAllByRole('button');
    expect(tiles.map((tile) => tile.textContent)).toEqual([
      'Estados Unidos',
      'Reino Unido',
      'España',
      'México',
      'Turquía',
      'Francia',
    ]);
    await userEvent.click(screen.getByRole('button', { name: 'Reino Unido' }));
    await userEvent.click(screen.getByRole('button', { name: 'Francia' }));
    expect(
      tiles
        .filter((tile) => tile.getAttribute('aria-pressed') === 'true')
        .map((t) => t.textContent),
    ).toEqual(['Francia']);
    expect(seriesRequests().at(-1)).toContain('origin=FR');
  });

  it('opens on the genre and on the search of its doors, and ignores a Dramas country', async () => {
    renderAt('/series?genre=Thriller&origin=KR');
    await screen.findByText('Breaking Bad');

    expect(seriesRequests().at(-1)).toContain('genres=Thriller');
    expect(seriesRequests().at(-1)).not.toContain('origin=');
    cleanup();

    renderAt('/series?q=breaking');
    await screen.findByText('Breaking Bad');
    expect(seriesRequests().at(-1)).toContain('search=breaking');
  });

  it('keeps Dramas on its own route, tiles and copy', async () => {
    renderAt('/dramas');
    await screen.findByText('Crash Landing on You');

    expect(requested.filter((path) => path.startsWith('/api/v1/series'))).toEqual([]);
    expect(dramaRequests().length).toBeGreaterThan(0);
    expect(screen.getByRole('heading', { level: 2, name: 'Todos los dramas' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Tailandia' }).textContent).toContain('Lakorn');
    expect(screen.queryByRole('button', { name: 'Estados Unidos' })).toBeNull();
  });

  it('reopens Series after a visit to Series (S2)', async () => {
    renderAt('/series');
    await screen.findByText('Breaking Bad');
    cleanup();

    const router = renderAt('/');

    expect(await screen.findByText('Breaking Bad')).toBeTruthy();
    expect(router.state.location.pathname).toBe('/series');
  });

  it('keeps the Series query keys apart from the Dramas ones in one session', async () => {
    renderAt('/dramas');
    await screen.findByText('Crash Landing on You');
    cleanup();
    renderAt('/series');

    expect(await screen.findByText('Breaking Bad')).toBeTruthy();
    expect(screen.queryByText('Crash Landing on You')).toBeNull();
  });
});
