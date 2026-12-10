import {
  DEFAULT_SEARCH_PAGE_STATE,
  activeFilterCount,
  effectiveSort,
  parseSearchPageState,
  personSearchHref,
  returnLabel,
  serializeSearchPageState,
  titleHref,
  safeSearchReturn,
  toSearchRequestParams,
} from '@/app/utils/searchPageState';

const parse = (query: string) => parseSearchPageState(new URLSearchParams(query));

describe('parseSearchPageState', () => {
  it('returns defaults for an empty URL', () => {
    expect(parse('')).toEqual({ ...DEFAULT_SEARCH_PAGE_STATE });
    expect(parseSearchPageState(null)).toEqual({ ...DEFAULT_SEARCH_PAGE_STATE });
  });

  it('reads every field', () => {
    expect(
      parse(
        'q=%20dune%20&type=movie&genre=28,12&from=2000&to=2020&rating=7&lang=de&sort=rating&page=3&mine=1'
      )
    ).toEqual({
      query: 'dune',
      type: 'movie',
      genreIds: [28, 12],
      yearFrom: 2000,
      yearTo: 2020,
      minRating: 7,
      language: 'de',
      sort: 'rating',
      page: 3,
      mine: true,
    });
  });

  it('ignores invalid values', () => {
    expect(
      parse(
        'type=anime&genre=x,-1,5&from=abc&rating=42&sort=random&page=0&mine=yes&person=0&personName=Ghost'
      )
    ).toEqual({
      ...DEFAULT_SEARCH_PAGE_STATE,
      genreIds: [5],
    });
  });

  it('parses person and personName, dropping orphan personName when person is absent', () => {
    expect(parse('person=1892&personName=%20Matt%20Damon%20')).toEqual({
      ...DEFAULT_SEARCH_PAGE_STATE,
      personId: 1892,
      personName: 'Matt Damon',
    });
    expect(parse('person=1892')).toEqual({
      ...DEFAULT_SEARCH_PAGE_STATE,
      personId: 1892,
    });
    expect(parse('personName=Matt+Damon')).toEqual({
      ...DEFAULT_SEARCH_PAGE_STATE,
    });
  });
});

describe('serializeSearchPageState', () => {
  it('omits defaults', () => {
    expect(serializeSearchPageState(DEFAULT_SEARCH_PAGE_STATE)).toBe('');
  });

  it('round-trips through parse and keeps a country override', () => {
    const state = parse(
      'q=dune&person=1892&personName=Matt+Damon&type=tv&genre=18&from=1990&rating=6&lang=en&sort=newest&page=2&mine=1'
    );
    const serialized = serializeSearchPageState(state, 'GB');
    expect(new URLSearchParams(serialized).get('country')).toBe('GB');
    expect(parse(serialized)).toEqual(state);
  });

  it('omits personName when personId is unset', () => {
    expect(serializeSearchPageState({ ...DEFAULT_SEARCH_PAGE_STATE, personName: 'Orphan' })).toBe(
      ''
    );
  });
});

describe('effectiveSort', () => {
  it('defaults to most popular when browsing and best match when searching', () => {
    expect(effectiveSort(parse(''))).toBe('popularity');
    expect(effectiveSort(parse('q=dune'))).toBe('relevance');
  });

  it('keeps an explicit sort, except best match while browsing', () => {
    expect(effectiveSort(parse('sort=rating'))).toBe('rating');
    expect(effectiveSort(parse('sort=relevance'))).toBe('popularity');
    expect(effectiveSort(parse('q=dune&sort=title'))).toBe('title');
  });
});

describe('activeFilterCount', () => {
  it('counts genres, years, rating and language but not type, sort or mine', () => {
    expect(activeFilterCount(parse('type=tv&sort=rating&mine=1'))).toBe(0);
    expect(activeFilterCount(parse('genre=1,2&from=2000&to=2010&rating=5&lang=en'))).toBe(6);
  });
});

describe('toSearchRequestParams', () => {
  it('maps page state to API parameters for the country', () => {
    expect(
      toSearchRequestParams(parse('q=dune&genre=878&from=2020&rating=7&lang=en'), 'DE', [])
    ).toEqual({
      query: 'dune',
      type: 'all',
      watchRegion: 'DE',
      sort: 'relevance',
      genreIds: [878],
      yearFrom: 2020,
      minRating: 7,
      language: 'en',
    });
  });

  it('only filters by services when "mine" is on and services are selected', () => {
    expect(toSearchRequestParams(parse('mine=1'), 'DE', [8]).providerIds).toEqual([8]);
    expect(toSearchRequestParams(parse('mine=1'), 'DE', [])).not.toHaveProperty('providerIds');
    expect(toSearchRequestParams(parse(''), 'DE', [8])).not.toHaveProperty('providerIds');
  });

  it('forwards personId when present', () => {
    expect(toSearchRequestParams(parse('person=1892&personName=Matt+Damon'), 'DE', [])).toEqual({
      query: '',
      type: 'all',
      watchRegion: 'DE',
      sort: 'popularity',
      personId: 1892,
    });
  });
});

describe('personSearchHref', () => {
  it('carries over active filters from a prior search returnTo while clearing q and page and keeping active country', () => {
    const href = personSearchHref(
      { id: 1892, name: 'Matt Damon' },
      {
        country: 'DE',
        returnTo:
          '/?q=bourne&type=movie&genre=28,18&from=2000&to=2020&rating=7&lang=en&sort=rating&page=3&mine=1&country=US',
        hasServices: true,
      }
    );
    const params = new URLSearchParams(href.slice(2));
    expect(href.startsWith('/?')).toBe(true);
    expect(params.get('person')).toBe('1892');
    expect(params.get('personName')).toBe('Matt Damon');
    expect(params.get('q')).toBeNull();
    expect(params.get('page')).toBeNull();
    expect(params.get('type')).toBe('movie');
    expect(params.get('genre')).toBe('28,18');
    expect(params.get('from')).toBe('2000');
    expect(params.get('to')).toBe('2020');
    expect(params.get('rating')).toBe('7');
    expect(params.get('lang')).toBe('en');
    expect(params.get('sort')).toBe('rating');
    expect(params.get('mine')).toBe('1');
    expect(params.get('country')).toBe('DE');
  });

  it('preserves mine=false from a prior search even when services are configured and drops relevance sort', () => {
    const href = personSearchHref(
      { id: 819, name: 'Edward Norton' },
      {
        country: 'US',
        returnTo: '/?q=fight&sort=relevance&country=US',
        hasServices: true,
      }
    );
    const params = new URLSearchParams(href.slice(2));
    expect(params.get('person')).toBe('819');
    expect(params.get('personName')).toBe('Edward Norton');
    expect(params.get('mine')).toBeNull();
    expect(params.get('sort')).toBeNull();
    expect(params.get('q')).toBeNull();
    expect(params.get('country')).toBe('US');
  });

  it('defaults mine=1 on direct visit or /saved when services are configured', () => {
    const direct = new URLSearchParams(
      personSearchHref(
        { id: 1892, name: 'Matt Damon' },
        { country: 'DE', returnTo: null, hasServices: true }
      ).slice(2)
    );
    expect(direct.get('mine')).toBe('1');
    expect(direct.get('country')).toBe('DE');

    const fromSaved = new URLSearchParams(
      personSearchHref(
        { id: 1892, name: 'Matt Damon' },
        { country: 'GB', returnTo: '/saved?country=US', hasServices: true }
      ).slice(2)
    );
    expect(fromSaved.get('mine')).toBe('1');
    expect(fromSaved.get('country')).toBe('GB');

    const noServices = new URLSearchParams(
      personSearchHref(
        { id: 1892, name: 'Matt Damon' },
        { country: 'DE', returnTo: null, hasServices: false }
      ).slice(2)
    );
    expect(noServices.get('mine')).toBeNull();
  });

  it('treats unsafe returnTo as no prior search', () => {
    const href = personSearchHref(
      { id: 1892, name: 'Matt Damon' },
      { country: 'US', returnTo: 'https://evil.test/?type=movie', hasServices: true }
    );
    const params = new URLSearchParams(href.slice(2));
    expect(params.get('type')).toBeNull();
    expect(params.get('mine')).toBe('1');
  });
});

describe('titleHref', () => {
  it('links to the title page with the country', () => {
    expect(titleHref('tv', 1399, 'DE')).toBe('/title/tv/1399?country=DE');
  });
});

describe('search return locations', () => {
  it.each([
    'https://evil.test',
    'https://evil.test/saved',
    '//evil.test',
    '//saved',
    '/other',
    '/saved/',
    '/saved2',
    '/title/movie/550',
    '/\\evil.test',
    '/\\saved',
    '/?q=%zz',
    '/saved?country=%zz',
    '/#evil',
    '/saved#evil',
    '/saved?country=DE#evil',
    '/?q=x\n',
    '/saved?country=DE\n',
  ])('rejects %s', (value) => {
    expect(safeSearchReturn(value)).toBe('/');
  });

  it('preserves encoded search state through title links', () => {
    const target = '/?q=hello%20%26%20world&type=movie&genre=18&sort=rating&page=3&country=DE';
    const href = titleHref('movie', 550, 'DE', target);
    expect(new URL(href, 'https://app.test').searchParams.get('returnTo')).toBe(target);
    expect(safeSearchReturn(target)).toBe(target);
    expect(safeSearchReturn(null)).toBe('/');
  });

  it('accepts /saved with or without a query string', () => {
    expect(safeSearchReturn('/saved')).toBe('/saved');
    expect(safeSearchReturn('/saved?country=DE')).toBe('/saved?country=DE');
    const href = titleHref('movie', 550, 'DE', '/saved?country=DE');
    expect(new URL(href, 'https://app.test').searchParams.get('returnTo')).toBe(
      '/saved?country=DE'
    );
  });

  it('derives the return link label from the sanitized destination', () => {
    expect(returnLabel('/saved')).toBe('Back to saved');
    expect(returnLabel('/saved?country=DE')).toBe('Back to saved');
    expect(returnLabel('/')).toBe('Back to search');
    expect(returnLabel('/?q=dune&country=DE')).toBe('Back to search');
    expect(returnLabel('/saved-other')).toBe('Back to search');
    expect(returnLabel('https://evil.test/saved')).toBe('Back to search');
    expect(returnLabel(null)).toBe('Back to search');
  });
});
