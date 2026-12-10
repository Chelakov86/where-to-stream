import { ProviderRef } from '@/app/types';

export type ProviderLinkKind = 'search' | 'home' | 'tmdb';

export interface ResolvedProviderLink {
  url: string;
  kind: ProviderLinkKind;
}

type ProviderResolver = (encodedTitle: string, countryCode: string) => ResolvedProviderLink;

const AMAZON_STOREFRONT_HOSTS: Record<string, string> = {
  US: 'www.amazon.com',
  DE: 'www.amazon.de',
  GB: 'www.amazon.co.uk',
  CA: 'www.amazon.ca',
  JP: 'www.amazon.co.jp',
};

const normalizeCountryCode = (countryCode: string): string => {
  const normalized = countryCode.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(normalized) ? normalized : 'US';
};

const isSafeHttpsUrl = (rawUrl: string | undefined): rawUrl is string => {
  if (!rawUrl) return false;
  try {
    return new URL(rawUrl).protocol === 'https:';
  } catch {
    return false;
  }
};

const searchLink = (url: string): ResolvedProviderLink => ({ url, kind: 'search' });
const homeLink = (url: string): ResolvedProviderLink => ({ url, kind: 'home' });

const amazonSearch: ProviderResolver = (encodedTitle, countryCode) => {
  const host = AMAZON_STOREFRONT_HOSTS[countryCode];
  if (host) {
    return searchLink(`https://${host}/s?i=instant-video&k=${encodedTitle}`);
  }
  return searchLink(`https://www.primevideo.com/search?phrase=${encodedTitle}`);
};

const appleTvSearch: ProviderResolver = (encodedTitle, countryCode) =>
  searchLink(`https://tv.apple.com/${countryCode.toLowerCase()}/search?term=${encodedTitle}`);

const netflixSearch: ProviderResolver = (encodedTitle) =>
  searchLink(`https://www.netflix.com/search?q=${encodedTitle}`);

const huluSearch: ProviderResolver = (encodedTitle) =>
  searchLink(`https://www.hulu.com/search?q=${encodedTitle}`);

const youtubeSearch: ProviderResolver = (encodedTitle) =>
  searchLink(`https://www.youtube.com/results?search_query=${encodedTitle}`);

const googlePlaySearch: ProviderResolver = (encodedTitle) =>
  searchLink(`https://play.google.com/store/search?q=${encodedTitle}&c=movies`);

const crunchyrollSearch: ProviderResolver = (encodedTitle) =>
  searchLink(`https://www.crunchyroll.com/search?q=${encodedTitle}`);

const tubiSearch: ProviderResolver = (encodedTitle) =>
  searchLink(`https://tubitv.com/search/${encodedTitle}`);

const plexSearch: ProviderResolver = (encodedTitle) =>
  searchLink(`https://watch.plex.tv/search?q=${encodedTitle}`);

const mubiSearch: ProviderResolver = (encodedTitle) =>
  searchLink(`https://mubi.com/search?query=${encodedTitle}`);

const fandangoSearch: ProviderResolver = (encodedTitle) =>
  searchLink(`https://athome.fandango.com/content/browse/search?searchString=${encodedTitle}`);

const rokuSearch: ProviderResolver = (encodedTitle) =>
  searchLink(`https://therokuchannel.roku.com/search/${encodedTitle}`);

const shudderSearch: ProviderResolver = (encodedTitle) =>
  searchLink(`https://www.shudder.com/search?q=${encodedTitle}`);

const britboxSearch: ProviderResolver = (encodedTitle) =>
  searchLink(`https://www.britbox.com/search?q=${encodedTitle}`);

const skyGoSearch: ProviderResolver = (encodedTitle, countryCode) => {
  if (countryCode === 'DE' || countryCode === 'AT' || countryCode === 'CH') {
    return searchLink(`https://www.sky.de/suche?q=${encodedTitle}`);
  }
  if (countryCode === 'GB' || countryCode === 'IE') {
    return searchLink(`https://www.sky.com/watch/search?q=${encodedTitle}`);
  }
  return homeLink('https://www.sky.com/watch');
};

const skyStoreSearch: ProviderResolver = (encodedTitle, countryCode) => {
  if (countryCode === 'DE' || countryCode === 'AT') {
    return searchLink(`https://store.sky.de/search?q=${encodedTitle}`);
  }
  return searchLink(`https://www.skystore.com/search?q=${encodedTitle}`);
};

const nowTvSearch: ProviderResolver = (encodedTitle) =>
  searchLink(`https://www.nowtv.com/watch/search?q=${encodedTitle}`);

const rtlPlusSearch: ProviderResolver = (encodedTitle) =>
  searchLink(`https://plus.rtl.de/suche?term=${encodedTitle}`);

const joynSearch: ProviderResolver = (encodedTitle) =>
  searchLink(`https://www.joyn.de/suche?q=${encodedTitle}`);

const ardMediathekSearch: ProviderResolver = (encodedTitle) =>
  searchLink(`https://www.ardmediathek.de/suche/${encodedTitle}`);

const zdfSearch: ProviderResolver = (encodedTitle) =>
  searchLink(`https://www.zdf.de/suche?q=${encodedTitle}`);

const arteSearch: ProviderResolver = (encodedTitle, countryCode) => {
  if (countryCode === 'DE' || countryCode === 'AT' || countryCode === 'CH') {
    return searchLink(`https://www.arte.tv/de/search/?q=${encodedTitle}`);
  }
  if (countryCode === 'FR' || countryCode === 'BE') {
    return searchLink(`https://www.arte.tv/fr/search/?q=${encodedTitle}`);
  }
  return searchLink(`https://www.arte.tv/en/search/?q=${encodedTitle}`);
};

const maxdomeSearch: ProviderResolver = (encodedTitle) =>
  searchLink(`https://store.maxdome.de/suche/${encodedTitle}`);

const bbcIplayerSearch: ProviderResolver = (encodedTitle) =>
  searchLink(`https://www.bbc.co.uk/iplayer/search?q=${encodedTitle}`);

const itvxSearch: ProviderResolver = (encodedTitle) =>
  searchLink(`https://www.itv.com/watch/search?q=${encodedTitle}`);

const channel4Search: ProviderResolver = (encodedTitle) =>
  searchLink(`https://www.channel4.com/search?q=${encodedTitle}`);

const my5Search: ProviderResolver = (encodedTitle) =>
  searchLink(`https://www.channel5.com/search?q=${encodedTitle}`);

const bfiPlayerSearch: ProviderResolver = (encodedTitle) =>
  searchLink(`https://player.bfi.org.uk/search/rentals?q=${encodedTitle}`);

const craveSearch: ProviderResolver = (encodedTitle) =>
  searchLink(`https://www.crave.ca/en/search?q=${encodedTitle}`);

const cbcGemSearch: ProviderResolver = (encodedTitle) =>
  searchLink(`https://gem.cbc.ca/search?q=${encodedTitle}`);

const ctvSearch: ProviderResolver = (encodedTitle) =>
  searchLink(`https://www.ctv.ca/search?q=${encodedTitle}`);

const cineplexSearch: ProviderResolver = (encodedTitle) =>
  searchLink(`https://store.cineplex.com/store/search?q=${encodedTitle}`);

const disneyPlusHome: ProviderResolver = () => homeLink('https://www.disneyplus.com/search');
const paramountPlusHome: ProviderResolver = () => homeLink('https://www.paramountplus.com/search/');
const maxHome: ProviderResolver = () => homeLink('https://play.max.com/search');
const peacockHome: ProviderResolver = () => homeLink('https://www.peacocktv.com/watch/search');
const plutoTvHome: ProviderResolver = () => homeLink('https://pluto.tv/search');
const starzHome: ProviderResolver = () => homeLink('https://www.starz.com/us/en/search');
const mgmPlusHome: ProviderResolver = () => homeLink('https://www.mgmplus.com/search');
const discoveryPlusHome: ProviderResolver = () => homeLink('https://www.discoveryplus.com/');
const rakutenTvHome: ProviderResolver = () => homeLink('https://www.rakuten.tv/');
const wowHome: ProviderResolver = () => homeLink('https://www.wowtv.de/suche');
const magentaTvHome: ProviderResolver = () => homeLink('https://web.magentatv.de/suche');
const hollywoodSuiteHome: ProviderResolver = () => homeLink('https://hollywoodsuite.ca/');

/**
 * Curated TMDB watch provider ID -> direct service link resolver.
 * Covers major global platforms plus DE, GB, US, and CA regional services,
 * including ad-tier and rent/buy ID variants.
 */
const PROVIDER_RESOLVERS: Record<number, ProviderResolver> = {
  // Global & US
  2: appleTvSearch, // Apple TV (rent/buy)
  3: googlePlaySearch, // Google Play Movies
  7: fandangoSearch, // Fandango At Home
  8: netflixSearch, // Netflix
  9: amazonSearch, // Amazon Prime Video
  10: amazonSearch, // Amazon Video (rent/buy)
  11: mubiSearch, // MUBI
  15: huluSearch, // Hulu
  34: mgmPlusHome, // MGM Plus
  35: rakutenTvHome, // Rakuten TV
  43: starzHome, // Starz
  73: tubiSearch, // Tubi TV
  99: shudderSearch, // Shudder
  119: amazonSearch, // Amazon Prime Video (international ID)
  151: britboxSearch, // BritBox (US/CA)
  175: netflixSearch, // Netflix Kids
  188: youtubeSearch, // YouTube Premium
  192: youtubeSearch, // YouTube (rent/buy)
  207: rokuSearch, // The Roku Channel
  235: youtubeSearch, // YouTube Free
  283: crunchyrollSearch, // Crunchyroll
  300: plutoTvHome, // Pluto TV
  337: disneyPlusHome, // Disney Plus
  350: appleTvSearch, // Apple TV+
  380: britboxSearch, // BritBox (UK/international)
  384: maxHome, // HBO Max
  385: peacockHome, // Peacock
  386: peacockHome, // Peacock Premium
  387: peacockHome, // Peacock Premium Plus
  520: discoveryPlusHome, // Discovery Plus (US)
  524: discoveryPlusHome, // Discovery+ (EU/DE/GB)
  531: paramountPlusHome, // Paramount Plus
  538: plexSearch, // Plex
  613: amazonSearch, // Amazon Prime Video Free with Ads
  1796: netflixSearch, // Netflix Standard with Ads
  1899: maxHome, // Max
  2077: plexSearch, // Plex Channel
  2100: amazonSearch, // Amazon Prime Video with Ads
  2303: paramountPlusHome, // Paramount Plus Premium
  2528: youtubeSearch, // YouTube TV
  2616: paramountPlusHome, // Paramount Plus Essential

  // Germany (DE)
  20: maxdomeSearch, // maxdome Store
  29: skyGoSearch, // Sky Go
  30: wowHome, // WOW
  130: skyStoreSearch, // Sky Store
  178: magentaTvHome, // MagentaTV
  219: ardMediathekSearch, // ARD Mediathek
  234: arteSearch, // Arte
  298: rtlPlusSearch, // RTL+
  304: joynSearch, // Joyn
  421: joynSearch, // Joyn Plus
  537: zdfSearch, // ZDF

  // United Kingdom (GB)
  38: bbcIplayerSearch, // BBC iPlayer
  39: nowTvSearch, // Now TV
  41: itvxSearch, // ITVX
  103: channel4Search, // Channel 4
  224: bfiPlayerSearch, // BFI Player
  333: my5Search, // My5

  // Canada (CA)
  140: cineplexSearch, // Cineplex
  182: hollywoodSuiteHome, // Hollywood Suite
  230: craveSearch, // Crave
  314: cbcGemSearch, // CBC Gem
  326: ctvSearch, // CTV
};

const CHANNEL_HOST_PATTERNS: [RegExp, ProviderResolver][] = [
  [/\bamazon(?:\s+prime\s+video)?\s+channel\b/i, amazonSearch],
  [/\bapple\s+tv\+?\s+channel\b/i, appleTvSearch],
  [/\broku\s+premium\s+channel\b/i, rokuSearch],
  [/\byoutube\s+primetime\s+channel\b/i, youtubeSearch],
];

const resolveChannelHost = (providerName: string): ProviderResolver | undefined => {
  for (const [pattern, resolver] of CHANNEL_HOST_PATTERNS) {
    if (pattern.test(providerName)) {
      return resolver;
    }
  }
  return undefined;
};

/**
 * Resolves a direct streaming service link for a TMDB watch provider, falling back
 * to TMDB's country watch page for unmapped providers.
 *
 * Guarantees every returned URL is a safe `https://` URL.
 */
export function resolveProviderLink(
  provider: Pick<ProviderRef, 'id' | 'name'>,
  titleName: string,
  countryCode: string,
  fallbackWatchLink?: string
): ResolvedProviderLink | null {
  const trimmedTitle = titleName.trim();
  const normalizedCountry = normalizeCountryCode(countryCode);
  const resolver = PROVIDER_RESOLVERS[provider.id] ?? resolveChannelHost(provider.name);

  if (resolver) {
    const candidate = resolver(encodeURIComponent(trimmedTitle), normalizedCountry);
    if (candidate.kind === 'home' && isSafeHttpsUrl(candidate.url)) {
      return candidate;
    }
    if (candidate.kind === 'search' && trimmedTitle.length > 0 && isSafeHttpsUrl(candidate.url)) {
      return candidate;
    }
  }

  const trimmedFallback = fallbackWatchLink?.trim();
  if (isSafeHttpsUrl(trimmedFallback)) {
    return { url: trimmedFallback, kind: 'tmdb' };
  }

  return null;
}

/**
 * Returns the screen-reader description for a resolved provider link.
 */
export function providerLinkDescription(providerName: string, kind: ProviderLinkKind): string {
  switch (kind) {
    case 'search':
      return `(search on ${providerName}, opens in a new tab)`;
    case 'home':
      return `(open ${providerName}, opens in a new tab)`;
    case 'tmdb':
      return '(view watch options on TMDB, opens in a new tab)';
  }
}
