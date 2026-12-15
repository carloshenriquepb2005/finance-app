-- Prisma's migration history must not be exposed through PostgREST.
ALTER TABLE public._prisma_migrations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public._prisma_migrations FROM anon, authenticated;

-- The signup function is intended exclusively for the auth.users trigger.
-- Trigger execution is unaffected by revoking direct RPC access.
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
