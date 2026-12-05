-- The backend creates ride requests and updates their pool membership state.
-- RLS is bypassed by service_role, but PostgreSQL table privileges are still required.
GRANT SELECT, INSERT, UPDATE ON TABLE public.rides
  TO service_role;
