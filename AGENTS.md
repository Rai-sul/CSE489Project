# Repository Guide

RidePool is reduced to five rider capabilities: account/profile management, pickup and drop-off requests (including GPS pickup), CAR/CNG selection, regular/female-only options, and pool discovery, matching, joining, and leaving.

## Structure

- `Server/` — Express API, Supabase access, pool matching, and server tests.
- `Client/CarPoolApp/` — Android Expo rider app.
- `shared/src/` — shared TypeScript contracts.
- `Server/supabase/migrations/` — database schema history; preserve existing migrations and data.

There is no root npm workspace. Install and run packages from their own directories.

## Commands

```sh
cd Server
npm ci
npm run dev
npm run build
npm run test:unit
```

```sh
cd Client/CarPoolApp
npm ci
npx expo start
npx tsc --noEmit
npm test -- --runInBand
npm run lint
```

## Conventions

- Follow the existing TypeScript style: 2-space indentation and single quotes in server code.
- Keep server behavior layered as routes → controllers → services → Supabase.
- Put shared domain/API contracts in `shared/src/`.
- Validate server input with Zod and use the existing auth, rate-limit, and response helpers.
- Do not add features outside the five listed above or commit environment secrets.
- After changing code, run the smallest relevant build, test, and lint checks.
