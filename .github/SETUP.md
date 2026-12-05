# Local Setup

RidePool has separate server and rider-app packages; there is no root npm workspace. Use Node.js 20 and install dependencies in each package directory.

1. Copy `Server/.env.example` to `Server/.env` and add Supabase and Google Maps server configuration.
2. In `Server/`, run `npm ci` and then `npm run dev`.
3. Copy `Client/CarPoolApp/.env.example` to `Client/CarPoolApp/.env`. Set the API URL reachable from the Android device/emulator, Supabase public configuration, and Android Maps SDK key.
4. In `Client/CarPoolApp/`, run `npm ci` and `npx expo start`.

For checks, run `npm run build` and `npm run test:unit` in `Server/`; run `npx tsc --noEmit`, `npm test -- --runInBand`, and `npm run lint` in `Client/CarPoolApp/`.

Never put service-role keys, private API keys, or other secrets in client-side `EXPO_PUBLIC_` variables or commit `.env` files.
