import { PREFERRED_COUNTRIES } from '@/app/config';
import {
  COUNTRY_NAMES,
  TMDB_WATCH_REGIONS,
  TMDB_WATCH_REGION_SET,
  getCountryFlagUrl,
  getCountryName,
  getCountryNameWithArticle,
} from '@/app/utils/countries';
import { isCountryCode } from '@/app/utils/preferences';

describe('countries', () => {
  it.each([
    ['US', 'the United States'],
    ['GB', 'the United Kingdom'],
    ['NL', 'the Netherlands'],
    ['CZ', 'the Czech Republic'],
    ['CD', 'the Democratic Republic of the Congo'],
    ['PH', 'the Philippines'],
    ['AX', 'the Åland Islands'],
    ['GM', 'the Gambia'],
    ['IM', 'the Isle of Man'],
    ['DE', 'Germany'],
    ['SV', 'El Salvador'],
    ['XX', 'XX'],
  ])('formats %s as %s in prose', (code, name) => {
    expect(getCountryNameWithArticle(code)).toBe(name);
  });

  it('keeps bare names available for labels', () => {
    expect(getCountryName('US')).toBe('United States');
    expect(getCountryName('NL')).toBe('Netherlands');
  });

  it('curates TMDB watch regions using valid ISO codes without duplicates', () => {
    expect(TMDB_WATCH_REGIONS.length).toBeGreaterThan(100);
    expect(TMDB_WATCH_REGION_SET.size).toBe(TMDB_WATCH_REGIONS.length);

    for (const code of TMDB_WATCH_REGIONS) {
      expect(COUNTRY_NAMES[code]).toBeDefined();
      expect(TMDB_WATCH_REGION_SET.has(code)).toBe(true);
    }

    for (const code of PREFERRED_COUNTRIES) {
      expect(TMDB_WATCH_REGION_SET.has(code)).toBe(true);
    }
  });

  it('excludes uninhabited territories from TMDB_WATCH_REGIONS while keeping COUNTRY_NAMES intact', () => {
    const unsupported = ['AQ', 'BV', 'GS', 'HM', 'IO', 'PN', 'SJ', 'TF', 'UM'];

    for (const code of unsupported) {
      expect(TMDB_WATCH_REGION_SET.has(code)).toBe(false);
      expect(COUNTRY_NAMES[code]).toBeDefined();
      expect(isCountryCode(code)).toBe(true);
    }

    expect(getCountryName('AQ')).toBe('Antarctica');
    expect(getCountryFlagUrl('US')).toBe('https://flagcdn.com/w40/us.png');
    expect(getCountryFlagUrl('')).toBe('');
  });
});
