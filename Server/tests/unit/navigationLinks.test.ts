import { describe, expect, it } from 'vitest';
import { OpenStreetMapService } from '../../src/services/openStreetMap.service';

const service = new OpenStreetMapService();
const stop = (i: number) => ({ latitude: 23.7 + i / 100, longitude: 90.4 + i / 100 });

describe('OpenStreetMap navigation links', () => {
  it('opens the next stop on the OpenStreetMap map on every platform', () => {
    const links = service.buildNextStopLinks({ latitude: 23.7575, longitude: 90.39 });
    const url = new URL(links.universal);

    expect(url.origin).toBe('https://www.openstreetmap.org');
    expect(url.searchParams.get('mlat')).toBe('23.757500');
    expect(url.searchParams.get('mlon')).toBe('90.390000');
    expect(links.android).toBe(links.universal);
  });

  it('builds an OSRM directions route with every stop in order', () => {
    const url = new URL(service.buildWholeTripLink([stop(1), stop(2), stop(3)])!);

    expect(url.origin).toBe('https://www.openstreetmap.org');
    expect(url.pathname).toBe('/directions');
    expect(url.searchParams.get('engine')).toBe('fossgis_osrm_car');
    expect(url.searchParams.get('route')).toBe('23.710000,90.410000;23.720000,90.420000;23.730000,90.430000');
  });

  it('uses a map point for a single stop and returns no links for an empty trip', () => {
    expect(service.buildWholeTripLink([stop(1)])).toContain('openstreetmap.org/?mlat=');
    expect(service.buildWholeTripLink([])).toBeNull();
    expect(service.buildOverviewLink([])).toBeNull();
  });
});
