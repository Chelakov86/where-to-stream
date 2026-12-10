import {
  hasStreamingOffer,
  providersOnMyServices,
  rankCountries,
  summarizeOtherCountries,
  verdictFor,
} from '@/app/utils/availability';
import { AvailabilityByCountry, CountryAvailability } from '@/app/types';

const netflix = { id: 8, name: 'Netflix' };
const disney = { id: 337, name: 'Disney Plus' };
const tubi = { id: 73, name: 'Tubi' };
const appleTv = { id: 2, name: 'Apple TV' };
const googlePlay = { id: 3, name: 'Google Play' };

const entry = (
  countryCode: string,
  offers: Partial<Pick<CountryAvailability, 'flatrate' | 'free' | 'rent' | 'buy'>>,
  countryName = countryCode
): CountryAvailability => ({
  countryCode,
  countryName,
  flatrate: [],
  free: [],
  rent: [],
  buy: [],
  ...offers,
});

describe('verdictFor', () => {
  it('reports no data when the title has no availability anywhere', () => {
    const verdict = verdictFor({}, 'DE', []);
    expect(verdict.status).toBe('nodata');
    expect(verdict.entry).toBeNull();
  });

  it('reports unavailable with the number of other countries', () => {
    const availability = { US: entry('US', { flatrate: [netflix] }) };
    const verdict = verdictFor(availability, 'DE', []);
    expect(verdict.status).toBe('unavailable');
    expect(verdict.detail).toContain('1 other country');
  });

  it('prefers the user services over free and subscription offers', () => {
    const availability = { DE: entry('DE', { flatrate: [netflix, disney], free: [tubi] }) };
    const verdict = verdictFor(availability, 'de', [337]);
    expect(verdict.status).toBe('mine');
    expect(verdict.matched).toEqual([disney]);
    expect(verdict.detail).toBe('Watch now on Disney Plus.');
  });

  it('counts free providers the user selected as their services', () => {
    const availability = { DE: entry('DE', { free: [tubi] }) };
    expect(verdictFor(availability, 'DE', [73]).status).toBe('mine');
  });

  it('reports free when free offers exist but none are the user services', () => {
    const availability = { DE: entry('DE', { flatrate: [netflix], free: [tubi] }) };
    const verdict = verdictFor(availability, 'DE', [999]);
    expect(verdict.status).toBe('free');
    expect(verdict.matched).toEqual([tubi]);
  });

  it('reports subscription streaming', () => {
    const availability = { DE: entry('DE', { flatrate: [netflix] }) };
    expect(verdictFor(availability, 'DE', []).status).toBe('stream');
  });

  it('names up to three unique providers when both rent and buy offers exist', () => {
    const availability = {
      DE: entry('DE', {
        rent: [appleTv],
        buy: [{ ...appleTv, name: 'Apple TV Store' }, googlePlay, netflix, disney],
      }),
    };
    const verdict = verdictFor(availability, 'DE', []);
    expect(verdict.status).toBe('paid');
    expect(verdict.detail).toBe('Available to rent or buy from Apple TV, Google Play, Netflix.');
  });

  it('names rent when there is nothing to buy', () => {
    const availability = { DE: entry('DE', { rent: [appleTv] }) };
    expect(verdictFor(availability, 'DE', []).detail).toBe('Available to rent from Apple TV.');
  });

  it('names buy when there is nothing to rent', () => {
    const availability = { DE: entry('DE', { buy: [googlePlay] }) };
    expect(verdictFor(availability, 'DE', []).detail).toBe('Available to buy from Google Play.');
  });

  it('reports unavailable when the country entry has no offers in any tier', () => {
    const availability = { DE: entry('DE', {}) };
    const verdict = verdictFor(availability, 'DE', []);
    expect(verdict.status).toBe('unavailable');
    expect(verdict.detail).not.toContain('undefined');
  });
});

describe('providersOnMyServices', () => {
  it('matches subscription and free providers but not rentals', () => {
    const country = entry('US', { flatrate: [netflix], free: [tubi], rent: [appleTv] });
    expect(providersOnMyServices(country, [8, 73, 2])).toEqual([netflix, tubi]);
  });
});

describe('rankCountries', () => {
  const availability: AvailabilityByCountry = {
    AT: entry('AT', { flatrate: [netflix] }, 'Austria'),
    BR: entry('BR', { flatrate: [netflix] }, 'Brazil'),
    CA: entry('CA', { flatrate: [netflix] }, 'Canada'),
    DE: entry('DE', { flatrate: [netflix] }, 'Germany'),
    GB: entry('GB', { flatrate: [netflix] }, 'United Kingdom'),
  };

  it('puts the current country first, then pinned in pin order, then the rest by name', () => {
    expect(rankCountries(availability, ['GB', 'CA'], 'de')).toEqual(['DE', 'GB', 'CA', 'AT', 'BR']);
  });

  it('ignores pinned countries that have no availability', () => {
    expect(rankCountries(availability, ['FR'], 'US')).toEqual(['AT', 'BR', 'CA', 'DE', 'GB']);
  });
});

describe('hasStreamingOffer', () => {
  it('returns true for subscription or free offers and false for rent/buy only', () => {
    expect(hasStreamingOffer(entry('US', { flatrate: [netflix] }))).toBe(true);
    expect(hasStreamingOffer(entry('US', { free: [tubi] }))).toBe(true);
    expect(hasStreamingOffer(entry('US', { flatrate: [netflix], free: [tubi] }))).toBe(true);
    expect(hasStreamingOffer(entry('DE', { rent: [appleTv], buy: [googlePlay] }))).toBe(false);
    expect(hasStreamingOffer(entry('FR', {}))).toBe(false);
  });
});

describe('summarizeOtherCountries', () => {
  it('prioritizes other countries matching the user services and excludes the active country', () => {
    const availability: AvailabilityByCountry = {
      US: entry('US', { flatrate: [netflix] }, 'United States'),
      GB: entry('GB', { flatrate: [netflix] }, 'United Kingdom'),
      CA: entry('CA', { free: [tubi] }, 'Canada'),
      AU: entry('AU', { flatrate: [netflix] }, 'Australia'),
      DE: entry('DE', { rent: [appleTv] }, 'Germany'),
    };

    const many = summarizeOtherCountries(availability, 'us', [8, 73]);
    expect(many).toEqual({
      kind: 'mine',
      totalCountries: 5,
      onMyServicesCount: 3,
      streamableCount: 3,
      label: 'On your services in 3 other countries',
    });

    const single = summarizeOtherCountries(availability, 'US', [73]);
    expect(single).toEqual({
      kind: 'mine',
      totalCountries: 5,
      onMyServicesCount: 1,
      streamableCount: 3,
      label: 'On your services in 1 other country',
    });
  });

  it('falls back to other streamable countries when the user service only matches locally', () => {
    const availability: AvailabilityByCountry = {
      US: entry('US', { flatrate: [netflix] }, 'United States'),
      GB: entry('GB', { flatrate: [disney] }, 'United Kingdom'),
      CA: entry('CA', { free: [tubi] }, 'Canada'),
      DE: entry('DE', { rent: [appleTv] }, 'Germany'),
    };

    const summary = summarizeOtherCountries(availability, 'US', [8]);
    expect(summary).toEqual({
      kind: 'stream',
      totalCountries: 4,
      onMyServicesCount: 0,
      streamableCount: 2,
      label: 'Stream in 2 other countries',
    });

    const single = summarizeOtherCountries(
      { US: availability.US, GB: availability.GB, DE: availability.DE },
      'US',
      []
    );
    expect(single).toEqual({
      kind: 'stream',
      totalCountries: 3,
      onMyServicesCount: 0,
      streamableCount: 1,
      label: 'Stream in 1 other country',
    });
  });

  it('falls back to Compare Y countries when no other country has streaming or free offers', () => {
    const rentOnlyElsewhere: AvailabilityByCountry = {
      US: entry('US', { flatrate: [netflix] }, 'United States'),
      DE: entry('DE', { rent: [appleTv], buy: [googlePlay] }, 'Germany'),
    };
    expect(summarizeOtherCountries(rentOnlyElsewhere, 'US', [8])).toEqual({
      kind: 'all',
      totalCountries: 2,
      onMyServicesCount: 0,
      streamableCount: 0,
      label: 'Compare 2 countries',
    });

    const localOnly: AvailabilityByCountry = {
      CA: entry('CA', { flatrate: [netflix] }, 'Canada'),
    };
    expect(summarizeOtherCountries(localOnly, 'CA', [8])).toEqual({
      kind: 'all',
      totalCountries: 1,
      onMyServicesCount: 0,
      streamableCount: 0,
      label: 'Compare 1 country',
    });
  });
});
