import { providerLinkDescription, resolveProviderLink } from '@/app/utils/providerLinks';

describe('resolveProviderLink', () => {
  it('resolves major global query-capable services with URL-encoded titles', () => {
    expect(resolveProviderLink({ id: 8, name: 'Netflix' }, 'Fight Club', 'US')).toEqual({
      url: 'https://www.netflix.com/search?q=Fight%20Club',
      kind: 'search',
    });
    expect(
      resolveProviderLink({ id: 1796, name: 'Netflix Standard with Ads' }, 'Fight Club', 'DE')
    ).toEqual({
      url: 'https://www.netflix.com/search?q=Fight%20Club',
      kind: 'search',
    });
    expect(resolveProviderLink({ id: 15, name: 'Hulu' }, 'Fight Club', 'US')).toEqual({
      url: 'https://www.hulu.com/search?q=Fight%20Club',
      kind: 'search',
    });
    expect(resolveProviderLink({ id: 192, name: 'YouTube' }, 'Fight Club', 'US')).toEqual({
      url: 'https://www.youtube.com/results?search_query=Fight%20Club',
      kind: 'search',
    });
    expect(resolveProviderLink({ id: 3, name: 'Google Play Movies' }, 'Fight Club', 'US')).toEqual({
      url: 'https://play.google.com/store/search?q=Fight%20Club&c=movies',
      kind: 'search',
    });
    expect(resolveProviderLink({ id: 283, name: 'Crunchyroll' }, 'Demon Slayer', 'US')).toEqual({
      url: 'https://www.crunchyroll.com/search?q=Demon%20Slayer',
      kind: 'search',
    });
    expect(resolveProviderLink({ id: 73, name: 'Tubi' }, 'Fight Club', 'US')).toEqual({
      url: 'https://tubitv.com/search/Fight%20Club',
      kind: 'search',
    });
  });

  it('uses country-aware domains and paths for Amazon, Apple TV, Sky, and Arte', () => {
    expect(resolveProviderLink({ id: 9, name: 'Amazon Prime Video' }, 'Fight Club', 'US')).toEqual({
      url: 'https://www.amazon.com/s?i=instant-video&k=Fight%20Club',
      kind: 'search',
    });
    expect(resolveProviderLink({ id: 9, name: 'Amazon Prime Video' }, 'Fight Club', 'DE')).toEqual({
      url: 'https://www.amazon.de/s?i=instant-video&k=Fight%20Club',
      kind: 'search',
    });
    expect(resolveProviderLink({ id: 10, name: 'Amazon Video' }, 'Fight Club', 'GB')).toEqual({
      url: 'https://www.amazon.co.uk/s?i=instant-video&k=Fight%20Club',
      kind: 'search',
    });
    expect(
      resolveProviderLink({ id: 2100, name: 'Amazon Prime Video with Ads' }, 'Fight Club', 'CA')
    ).toEqual({
      url: 'https://www.amazon.ca/s?i=instant-video&k=Fight%20Club',
      kind: 'search',
    });
    expect(
      resolveProviderLink({ id: 119, name: 'Amazon Prime Video' }, 'Fight Club', 'JP')
    ).toEqual({
      url: 'https://www.amazon.co.jp/s?i=instant-video&k=Fight%20Club',
      kind: 'search',
    });
    expect(
      resolveProviderLink({ id: 119, name: 'Amazon Prime Video' }, 'Fight Club', 'FR')
    ).toEqual({
      url: 'https://www.primevideo.com/search?phrase=Fight%20Club',
      kind: 'search',
    });

    expect(resolveProviderLink({ id: 2, name: 'Apple TV' }, 'Fight Club', 'DE')).toEqual({
      url: 'https://tv.apple.com/de/search?term=Fight%20Club',
      kind: 'search',
    });
    expect(resolveProviderLink({ id: 350, name: 'Apple TV+' }, 'Severance', 'gb')).toEqual({
      url: 'https://tv.apple.com/gb/search?term=Severance',
      kind: 'search',
    });
    expect(resolveProviderLink({ id: 2, name: 'Apple TV' }, 'Fight Club', 'invalid')).toEqual({
      url: 'https://tv.apple.com/us/search?term=Fight%20Club',
      kind: 'search',
    });

    expect(resolveProviderLink({ id: 29, name: 'Sky Go' }, 'Dark', 'DE')).toEqual({
      url: 'https://www.sky.de/suche?q=Dark',
      kind: 'search',
    });
    expect(resolveProviderLink({ id: 29, name: 'Sky Go' }, 'Dark', 'GB')).toEqual({
      url: 'https://www.sky.com/watch/search?q=Dark',
      kind: 'search',
    });
    expect(resolveProviderLink({ id: 234, name: 'Arte' }, 'Amélie', 'DE')).toEqual({
      url: 'https://www.arte.tv/de/search/?q=Am%C3%A9lie',
      kind: 'search',
    });
    expect(resolveProviderLink({ id: 234, name: 'Arte' }, 'Amélie', 'FR')).toEqual({
      url: 'https://www.arte.tv/fr/search/?q=Am%C3%A9lie',
      kind: 'search',
    });
  });

  it('resolves DE, GB, and CA regional services', () => {
    expect(resolveProviderLink({ id: 298, name: 'RTL+' }, 'Fight Club', 'DE')).toEqual({
      url: 'https://plus.rtl.de/suche?term=Fight%20Club',
      kind: 'search',
    });
    expect(resolveProviderLink({ id: 304, name: 'Joyn' }, 'Fight Club', 'DE')).toEqual({
      url: 'https://www.joyn.de/suche?q=Fight%20Club',
      kind: 'search',
    });
    expect(resolveProviderLink({ id: 219, name: 'ARD Mediathek' }, 'Tatort', 'DE')).toEqual({
      url: 'https://www.ardmediathek.de/suche/Tatort',
      kind: 'search',
    });
    expect(resolveProviderLink({ id: 537, name: 'ZDF' }, 'Tatort', 'DE')).toEqual({
      url: 'https://www.zdf.de/suche?q=Tatort',
      kind: 'search',
    });
    expect(resolveProviderLink({ id: 30, name: 'WOW' }, 'Succession', 'DE')).toEqual({
      url: 'https://www.wowtv.de/suche',
      kind: 'home',
    });

    expect(resolveProviderLink({ id: 38, name: 'BBC iPlayer' }, 'Sherlock', 'GB')).toEqual({
      url: 'https://www.bbc.co.uk/iplayer/search?q=Sherlock',
      kind: 'search',
    });
    expect(resolveProviderLink({ id: 41, name: 'ITVX' }, 'Broadchurch', 'GB')).toEqual({
      url: 'https://www.itv.com/watch/search?q=Broadchurch',
      kind: 'search',
    });
    expect(resolveProviderLink({ id: 103, name: 'Channel 4' }, 'Taskmaster', 'GB')).toEqual({
      url: 'https://www.channel4.com/search?q=Taskmaster',
      kind: 'search',
    });

    expect(resolveProviderLink({ id: 230, name: 'Crave' }, 'Game of Thrones', 'CA')).toEqual({
      url: 'https://www.crave.ca/en/search?q=Game%20of%20Thrones',
      kind: 'search',
    });
    expect(resolveProviderLink({ id: 314, name: 'CBC Gem' }, 'Schitts Creek', 'CA')).toEqual({
      url: 'https://gem.cbc.ca/search?q=Schitts%20Creek',
      kind: 'search',
    });
  });

  it('routes host-platform channel variants to the host search URL', () => {
    expect(
      resolveProviderLink({ id: 582, name: 'Paramount+ Amazon Channel' }, 'Fight Club', 'DE')
    ).toEqual({
      url: 'https://www.amazon.de/s?i=instant-video&k=Fight%20Club',
      kind: 'search',
    });
    expect(
      resolveProviderLink(
        { id: 99901, name: 'MGM+ Amazon Prime Video Channel' },
        'Fight Club',
        'FR'
      )
    ).toEqual({
      url: 'https://www.primevideo.com/search?phrase=Fight%20Club',
      kind: 'search',
    });
    expect(
      resolveProviderLink({ id: 1853, name: 'Paramount Plus Apple TV Channel' }, 'Fight Club', 'GB')
    ).toEqual({
      url: 'https://tv.apple.com/gb/search?term=Fight%20Club',
      kind: 'search',
    });
    expect(
      resolveProviderLink({ id: 633, name: 'Paramount+ Roku Premium Channel' }, 'Fight Club', 'US')
    ).toEqual({
      url: 'https://therokuchannel.roku.com/search/Fight%20Club',
      kind: 'search',
    });
  });

  it('links non-query services directly to their search/home page with kind home', () => {
    expect(resolveProviderLink({ id: 337, name: 'Disney Plus' }, 'Andor', 'US')).toEqual({
      url: 'https://www.disneyplus.com/search',
      kind: 'home',
    });
    expect(resolveProviderLink({ id: 531, name: 'Paramount Plus' }, 'Halo', 'US')).toEqual({
      url: 'https://www.paramountplus.com/search/',
      kind: 'home',
    });
    expect(resolveProviderLink({ id: 1899, name: 'Max' }, 'Dune', 'US')).toEqual({
      url: 'https://play.max.com/search',
      kind: 'home',
    });
    expect(resolveProviderLink({ id: 386, name: 'Peacock Premium' }, 'Oppenheimer', 'US')).toEqual({
      url: 'https://www.peacocktv.com/watch/search',
      kind: 'home',
    });
  });

  it('properly encodes special characters in title names', () => {
    const resolved = resolveProviderLink(
      { id: 8, name: 'Netflix' },
      '  Amélie & Friends? #1/2  ',
      'US'
    );
    expect(resolved).toEqual({
      url: 'https://www.netflix.com/search?q=Am%C3%A9lie%20%26%20Friends%3F%20%231%2F2',
      kind: 'search',
    });
    expect(new URL(resolved!.url).searchParams.get('q')).toBe('Amélie & Friends? #1/2');
  });

  it('falls back to TMDB watchLink for unmapped providers and returns null when missing or unsafe', () => {
    const tmdbWatchLink = 'https://www.themoviedb.org/movie/550/watch?locale=US';

    expect(
      resolveProviderLink({ id: 99999, name: 'Indie Stream' }, 'Fight Club', 'US', tmdbWatchLink)
    ).toEqual({
      url: tmdbWatchLink,
      kind: 'tmdb',
    });
    expect(resolveProviderLink({ id: 99999, name: 'Indie Stream' }, 'Fight Club', 'US')).toBeNull();
    expect(
      resolveProviderLink(
        { id: 99999, name: 'Indie Stream' },
        'Fight Club',
        'US',
        'javascript:alert(1)'
      )
    ).toBeNull();
    expect(
      resolveProviderLink(
        { id: 99999, name: 'Indie Stream' },
        'Fight Club',
        'US',
        'http://insecure.example.com/watch'
      )
    ).toBeNull();
  });

  it('handles empty title names cleanly', () => {
    const tmdbWatchLink = 'https://www.themoviedb.org/movie/550/watch?locale=US';
    expect(resolveProviderLink({ id: 337, name: 'Disney Plus' }, '   ', 'US')).toEqual({
      url: 'https://www.disneyplus.com/search',
      kind: 'home',
    });
    expect(resolveProviderLink({ id: 8, name: 'Netflix' }, '   ', 'US', tmdbWatchLink)).toEqual({
      url: tmdbWatchLink,
      kind: 'tmdb',
    });
    expect(resolveProviderLink({ id: 8, name: 'Netflix' }, '   ', 'US')).toBeNull();
  });
});

describe('providerLinkDescription', () => {
  it('returns accurate accessible descriptions for each link kind', () => {
    expect(providerLinkDescription('Netflix', 'search')).toBe(
      '(search on Netflix, opens in a new tab)'
    );
    expect(providerLinkDescription('Disney Plus', 'home')).toBe(
      '(open Disney Plus, opens in a new tab)'
    );
    expect(providerLinkDescription('Indie Stream', 'tmdb')).toBe(
      '(view watch options on TMDB, opens in a new tab)'
    );
  });
});
