import { describe, it, expect } from 'vitest';
import { parseMatchingConfig, parseOsrmConfig, OSRM_DEMO_URL } from '../../src/config/matching';

/**
 * Every matching rule is read from the environment and checked at startup.
 * A typo must stop the server instead of becoming NaN, because NaN
 * comparisons pass silently.
 */

describe('parseMatchingConfig', () => {
  it('uses the agreed defaults when nothing is set', () => {
    expect(parseMatchingConfig({})).toEqual({
      maxExtraMinutes: 7,
      maxExtraPercent: 25,
      maxAddedDrivingPercent: 75,
      shortlistRing: 2,
      osrmCandidates: 8,
    });
  });

  it('treats an empty value as unset', () => {
    expect(parseMatchingConfig({ MATCH_MAX_EXTRA_MINUTES: '' }).maxExtraMinutes).toBe(7);
  });

  it('reads every rule from its variable', () => {
    const cfg = parseMatchingConfig({
      MATCH_MAX_EXTRA_MINUTES: '9',
      MATCH_MAX_EXTRA_PERCENT: '30.5',
      MATCH_MAX_ADDED_DRIVING_PERCENT: '60',
      MATCH_SHORTLIST_RING: '3',
      MATCH_OSRM_CANDIDATES: '4',
    });
    expect(cfg).toMatchObject({
      maxExtraMinutes: 9,
      maxExtraPercent: 30.5,
      maxAddedDrivingPercent: 60,
      shortlistRing: 3,
      osrmCandidates: 4,
    });
  });

  it.each([
    ['MATCH_MAX_EXTRA_MINUTES', 'abc'],
    ['MATCH_MAX_EXTRA_PERCENT', '-1'],
    ['MATCH_MAX_ADDED_DRIVING_PERCENT', 'Infinity'],
    ['MATCH_OSRM_CANDIDATES', '0'],
    ['MATCH_SHORTLIST_RING', '-2'],
  ])('refuses %s=%s and names the variable', (name, value) => {
    expect(() => parseMatchingConfig({ [name]: value })).toThrow(name);
  });

  it('lists every bad variable in one error', () => {
    let message = '';
    try {
      parseMatchingConfig({ MATCH_MAX_EXTRA_MINUTES: 'abc', MATCH_MAX_EXTRA_PERCENT: '-1' });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toContain('MATCH_MAX_EXTRA_MINUTES');
    expect(message).toContain('MATCH_MAX_EXTRA_PERCENT');
  });
});

describe('parseOsrmConfig', () => {
  it('uses the throttled demo server outside production, without kerb-side stops', () => {
    // The demo server applies approach=curb for right-hand traffic: in Dhaka
    // it would put every stop on the wrong side of the road.
    expect(parseOsrmConfig({}, 'development')).toEqual({
      carUrl: OSRM_DEMO_URL,
      cngUrl: OSRM_DEMO_URL,
      usingDemoServer: true,
      datasetVersion: 'demo',
      timeoutMs: 3000,
      snapRadiusMeters: 75,
      approach: 'unrestricted',
      minIntervalMs: 1000,
    });
  });

  it('refuses to start in production without OSRM_CAR_URL', () => {
    expect(() => parseOsrmConfig({}, 'production')).toThrow('OSRM_CAR_URL');
  });

  it('uses our own server without a throttle, and CNG falls back to it', () => {
    expect(parseOsrmConfig({ OSRM_CAR_URL: 'http://osrm.internal:5000/' }, 'production')).toEqual({
      carUrl: 'http://osrm.internal:5000',
      cngUrl: 'http://osrm.internal:5000',
      usingDemoServer: false,
      datasetVersion: 'default',
      timeoutMs: 3000,
      snapRadiusMeters: 75,
      approach: 'curb',
      minIntervalMs: 0,
    });
  });

  it('reads the CNG server, dataset version and tuning values', () => {
    const cfg = parseOsrmConfig({
      OSRM_CAR_URL: 'http://osrm.internal:5000',
      OSRM_CNG_URL: 'http://osrm.internal:5001',
      OSRM_DATASET_VERSION: 'bd-2026-09-27',
      OSRM_TIMEOUT_MS: '1500',
      OSRM_SNAP_RADIUS_M: '50',
      OSRM_APPROACH: 'unrestricted',
      OSRM_MIN_INTERVAL_MS: '100',
    }, 'production');
    expect(cfg).toEqual({
      carUrl: 'http://osrm.internal:5000',
      cngUrl: 'http://osrm.internal:5001',
      usingDemoServer: false,
      datasetVersion: 'bd-2026-09-27',
      timeoutMs: 1500,
      snapRadiusMeters: 50,
      approach: 'unrestricted',
      minIntervalMs: 100,
    });
  });

  it.each([
    ['OSRM_CAR_URL', 'not a url'],
    ['OSRM_CNG_URL', 'ftp://osrm.internal'],
    ['OSRM_APPROACH', 'sideways'],
    ['OSRM_TIMEOUT_MS', '0'],
    ['OSRM_SNAP_RADIUS_M', 'far'],
    ['OSRM_MIN_INTERVAL_MS', '-1'],
  ])('refuses %s=%s and names the variable', (name, value) => {
    expect(() => parseOsrmConfig({ [name]: value }, 'development')).toThrow(name);
  });
});
