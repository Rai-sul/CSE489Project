import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import express, { Express } from 'express';
import type { Server } from 'http';
import type { AddressInfo } from 'net';
import { AuthApiError, AuthInvalidJwtError } from '@supabase/supabase-js';

const { auth } = vi.hoisted(() => ({
  auth: { getClaims: vi.fn(), getUser: vi.fn() },
}));

vi.mock('../../src/config/env', () => ({
  config: {
    trustProxy: false,
    rateLimit: { ipMaxPer15Min: 10000, userMaxPer15Min: 10000 },
    maps: { requestsPerMinutePerUser: 60 },
  },
}));

vi.mock('../../src/config/supabase', () => ({ supabase: { auth }, supabaseAdmin: {} }));

import { authenticate, authenticateStrict, optionalAuth } from '../../src/middleware/auth';

// Tokens: 'token-<name>' is a live session of user-<name>. 'token-signedout' is
// correctly signed, but Supabase has ended its session. 'expired' makes
// getClaims throw, as supabase-js 2.90.1 does. 'no-user' is signed but has no
// `sub`. 'forged' fails the signature check.
const nowSeconds = () => Math.floor(Date.now() / 1000);

const claimsOf = (name: string) => ({
  iss: 'https://project.supabase.co/auth/v1',
  sub: `user-${name}`,
  aud: 'authenticated',
  exp: nowSeconds() + 3600,
  iat: nowSeconds(),
  email: `${name}@example.com`,
  phone: '',
  app_metadata: { provider: 'email', providers: ['email'] },
  user_metadata: { full_name: name },
  role: 'authenticated',
  aal: 'aal1',
  amr: [{ method: 'password', timestamp: nowSeconds() }],
  session_id: `session-${name}`,
  is_anonymous: false,
});

const claimsResult = (claims: object) => ({
  data: { claims, header: { alg: 'ES256', kid: 'key-1', typ: 'JWT' }, signature: new Uint8Array(64) },
  error: null,
});

const userOf = (name: string) => ({
  id: `user-${name}`,
  aud: 'authenticated',
  role: 'authenticated',
  email: `${name}@example.com`,
  phone: '',
  app_metadata: { provider: 'email', providers: ['email'] },
  user_metadata: { full_name: name },
  identities: [],
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  is_anonymous: false,
});

beforeEach(() => {
  auth.getClaims.mockImplementation(async (jwt: string) => {
    if (jwt === 'expired') throw new Error('JWT has expired');
    if (jwt === 'forged') return { data: null, error: new AuthInvalidJwtError('Invalid JWT signature') };
    if (jwt === 'no-user') {
      return claimsResult({ iss: 'supabase', role: 'anon', iat: nowSeconds(), exp: nowSeconds() + 3600 });
    }
    return claimsResult(claimsOf(jwt.replace('token-', '')));
  });
  auth.getUser.mockImplementation(async (jwt: string) => {
    if (jwt === 'token-signedout' || !jwt.startsWith('token-')) {
      return {
        data: { user: null },
        error: new AuthApiError('Session from session_id claim in JWT does not exist', 403, 'session_not_found'),
      };
    }
    return { data: { user: userOf(jwt.replace('token-', '')) }, error: null };
  });
});
const servers: Server[] = [];

async function startApp(addRoutes: (app: Express) => void): Promise<string> {
  const app = express();
  app.use(express.json());
  addRoutes(app);
  const server = await new Promise<Server>((resolve) => {
    const started = app.listen(0, '127.0.0.1', () => resolve(started));
  });
  servers.push(server);
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

afterEach(async () => {
  vi.clearAllMocks();
  await Promise.all(servers.splice(0).map((server) => new Promise((resolve) => server.close(resolve))));
});

const withToken = (token: string) => ({ headers: { Authorization: `Bearer ${token}` } });

describe('authenticate', () => {
  const start = () => startApp((app) => app.get('/who', authenticate, (req: any, res) => res.json({ user: req.user })));

  it('checks the token locally and attaches only the user id and email', async () => {
    const url = await start();

    const response = await fetch(`${url}/who`, withToken('token-alice'));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ user: { id: 'user-alice', email: 'alice@example.com' } });
    expect(auth.getClaims).toHaveBeenCalledWith('token-alice');
    expect(auth.getUser).not.toHaveBeenCalled();
  });

  it('answers 401, not a server error, for an expired token', async () => {
    const url = await start();

    expect((await fetch(`${url}/who`, withToken('expired'))).status).toBe(401);
  });

  it('refuses a token whose signature does not check out', async () => {
    const url = await start();

    expect((await fetch(`${url}/who`, withToken('forged'))).status).toBe(401);
  });

  it('refuses a signed token that names no user', async () => {
    const url = await start();

    expect((await fetch(`${url}/who`, withToken('no-user'))).status).toBe(401);
  });

  it('refuses a request without a bearer token', async () => {
    const url = await start();

    expect((await fetch(`${url}/who`)).status).toBe(401);
  });
});

describe('authenticateStrict', () => {
  const start = () => startApp((app) => app.get('/who', authenticateStrict, (req: any, res) => res.json({ user: req.user })));

  it('refuses a session Supabase has ended, even though the token is correctly signed', async () => {
    const url = await start();

    expect((await fetch(`${url}/who`, withToken('token-signedout'))).status).toBe(401);
  });

  it('attaches only the user id and email', async () => {
    const url = await start();

    const response = await fetch(`${url}/who`, withToken('token-bob'));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ user: { id: 'user-bob', email: 'bob@example.com' } });
  });
});

describe('optionalAuth', () => {
  const start = () =>
    startApp((app) => app.get('/maybe', optionalAuth, (req: any, res) => res.json({ user: req.user ?? null })));

  it('attaches the user for a valid token without asking Supabase Auth', async () => {
    const url = await start();

    const response = await fetch(`${url}/maybe`, withToken('token-carol'));

    expect(await response.json()).toEqual({ user: { id: 'user-carol', email: 'carol@example.com' } });
    expect(auth.getUser).not.toHaveBeenCalled();
  });

  it('carries on without a user when the token is expired', async () => {
    const url = await start();

    const response = await fetch(`${url}/maybe`, withToken('expired'));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ user: null });
  });
});
