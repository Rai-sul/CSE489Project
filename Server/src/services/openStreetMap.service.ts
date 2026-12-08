import { Location } from '../types';

export class OpenStreetMapService {
  buildNextStopLinks(stop: Location): { universal: string; android: string } {
    const url = this.pointLink(stop);
    return { universal: url, android: url };
  }

  buildWholeTripLink(stops: Location[]): string | null {
    if (stops.length === 0) return null;
    if (stops.length === 1) return this.pointLink(stops[0]);

    const url = new URL('https://www.openstreetmap.org/directions');
    url.searchParams.set('engine', 'fossgis_osrm_car');
    url.searchParams.set(
      'route',
      stops.map(({ latitude, longitude }) => `${latitude.toFixed(6)},${longitude.toFixed(6)}`).join(';')
    );
    return url.toString();
  }

  buildOverviewLink(stops: Location[]): string | null {
    return this.buildWholeTripLink(stops);
  }

  private pointLink(point: Location): string {
    const latitude = point.latitude.toFixed(6);
    const longitude = point.longitude.toFixed(6);
    return `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=16/${latitude}/${longitude}`;
  }
}

export const openStreetMapService = new OpenStreetMapService();
