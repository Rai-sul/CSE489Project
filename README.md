# RidePool

RidePool is a rider app for requesting and sharing rides. The retained product scope is:

1. User registration, authentication, and profile management.
2. Ride requests with pickup/drop-off locations, including current-location pickup.
3. CAR and CNG ride selection.
4. Regular and female-only ride options.
5. Pool discovery, matching, joining, and leaving.

## Packages

- `Server/` — Express and Supabase API.
- `Client/CarPoolApp/` — Android Expo rider app.
- `shared/src/` — shared TypeScript contracts.

Each package is installed independently; there is no root npm workspace. See [local setup](.github/SETUP.md) for configuration and run commands. Backend migrations are retained under `Server/supabase/migrations/`.
