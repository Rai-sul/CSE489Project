import { z } from 'zod';

/**
 * Pool-matching rules and the OSRM connection, read from the environment.
 *
 * Every rule number lives here so it can change without a code change: set
 * the variable on the server and restart. Values are checked once at startup
 * and a bad one stops the server. A plain parseInt would turn a typo into
 * NaN, and NaN comparisons pass silently.
 */

export interface MatchingConfig {
  /** Extra in-vehicle time a rider may lose: minutes cap */
  maxExtraMinutes: number;
  /** Extra in-vehicle time a rider may lose: % of their solo time */
  maxExtraPercent: number;
  /** Extra driving a new rider may add: % of their solo trip distance */
  maxAddedDrivingPercent: number;
  /** H3 res-7 rings around a member's trip line that still count as nearby */
  shortlistRing: number;
  /** Most pools sent to OSRM per search */
  osrmCandidates: number;
}

export interface OsrmConfig {
  carUrl: string;
  cngUrl: string;
  usingDemoServer: boolean;
  /** Goes into cache keys, so a rebuilt dataset never reuses old tables */
  datasetVersion: string;
  timeoutMs: number;
  snapRadiusMeters: number;
  approach: 'curb' | 'unrestricted';
  /** Minimum gap between OSRM requests; the demo server allows 1 per second */
  minIntervalMs: number;
}

/** Public OSRM demo server: development only, non-commercial, at most 1 request/s. */
export const OSRM_DEMO_URL = 'https://router.project-osrm.org';

type Env = Record<string, string | undefined>;

const numberAtLeast = (min: number) => z.string().transform(Number).pipe(z.number().min(min));
const integerAtLeast = (min: number) => z.string().transform(Number).pipe(z.number().int().min(min));
const httpUrl = z.string().refine((value) => {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}, 'must be an http(s) URL');

/** Read one variable; an unset or empty value gives the fallback. */
function read<T>(env: Env, name: string, schema: z.ZodType<T, string>, fallback: T, issues: string[]): T {
  const raw = env[name]?.trim();
  if (raw === undefined || raw === '') return fallback;

  const result = schema.safeParse(raw);
  if (!result.success) {
    const reasons = result.error.issues
      .map((issue) => (issue.path.length > 0 ? `${issue.path.join('.')}: ${issue.message}` : issue.message))
      .join('; ');
    issues.push(`${name}=${JSON.stringify(raw)} (${reasons})`);
    return fallback;
  }
  return result.data;
}

function fail(scope: string, issues: string[]): never {
  throw new Error(`Invalid ${scope} configuration:\n  ${issues.join('\n  ')}`);
}

export function parseMatchingConfig(env: Env): MatchingConfig {
  const issues: string[] = [];
  const cfg: MatchingConfig = {
    maxExtraMinutes: read(env, 'MATCH_MAX_EXTRA_MINUTES', numberAtLeast(0), 7, issues),
    maxExtraPercent: read(env, 'MATCH_MAX_EXTRA_PERCENT', numberAtLeast(0), 25, issues),
    maxAddedDrivingPercent: read(env, 'MATCH_MAX_ADDED_DRIVING_PERCENT', numberAtLeast(0), 75, issues),
    shortlistRing: read(env, 'MATCH_SHORTLIST_RING', integerAtLeast(0), 3, issues),
    osrmCandidates: read(env, 'MATCH_OSRM_CANDIDATES', integerAtLeast(1), 8, issues),
  };
  if (issues.length > 0) fail('matching', issues);
  return cfg;
}

const isDemoServer = (url: string): boolean => new URL(url).hostname === new URL(OSRM_DEMO_URL).hostname;
const withoutTrailingSlash = (url: string): string => url.replace(/\/+$/, '');

export function parseOsrmConfig(env: Env, nodeEnv: string): OsrmConfig {
  const issues: string[] = [];

  if (nodeEnv === 'production' && !env.OSRM_CAR_URL?.trim()) {
    issues.push('OSRM_CAR_URL is required in production (the public demo server is for development only)');
  }

  const carUrl = withoutTrailingSlash(read(env, 'OSRM_CAR_URL', httpUrl, OSRM_DEMO_URL, issues));
  const cngUrl = withoutTrailingSlash(read(env, 'OSRM_CNG_URL', httpUrl, carUrl, issues));
  const usingDemoServer = isDemoServer(carUrl) || isDemoServer(cngUrl);

  const cfg: OsrmConfig = {
    carUrl,
    cngUrl,
    usingDemoServer,
    datasetVersion: read(
      env,
      'OSRM_DATASET_VERSION',
      z.string().regex(/^[A-Za-z0-9._-]+$/, 'letters, digits, dot, dash or underscore only'),
      usingDemoServer ? 'demo' : 'default',
      issues
    ),
    timeoutMs: read(env, 'OSRM_TIMEOUT_MS', integerAtLeast(1), 3000, issues),
    snapRadiusMeters: read(env, 'OSRM_SNAP_RADIUS_M', numberAtLeast(1), 75, issues),
    // The demo server applies curb for right-hand traffic (checked 2026-09-27):
    // in Dhaka it would put every stop on the wrong side of the road.
    approach: read(env, 'OSRM_APPROACH', z.enum(['curb', 'unrestricted']), usingDemoServer ? 'unrestricted' : 'curb', issues),
    minIntervalMs: read(env, 'OSRM_MIN_INTERVAL_MS', integerAtLeast(0), usingDemoServer ? 1000 : 0, issues),
  };
  if (issues.length > 0) fail('OSRM', issues);
  return cfg;
}
