import { PREFERRED_COUNTRIES } from '@/app/config';
import {
  COUNTRY_NAMES,
  TMDB_WATCH_REGIONS,
  TMDB_WATCH_REGION_SET,
  getCountryFlagUrl,
  getCountryName,
} from '@/app/utils/countries';
import { isCountryCode } from '@/app/utils/preferences';

describe('countries', () => {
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
