-- Client reads remain filtered by existing messaging RLS policies.
-- Backend messaging writes use service_role.
GRANT SELECT ON TABLE public.conversations, public.conversation_participants, public.messages
  TO anon, authenticated, service_role;

GRANT INSERT, UPDATE, DELETE ON TABLE public.conversations, public.conversation_participants, public.messages
  TO service_role;
