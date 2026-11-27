-- Self-hosting helpers used by the app's Setup page.
--
-- Both functions are service_role only, and also check the caller inside their
-- body: tools that copy a database structure do not always copy GRANT/REVOKE.

CREATE OR REPLACE FUNCTION public.assert_server_caller()
RETURNS VOID
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' AND session_user <> 'postgres' THEN
    RAISE EXCEPTION 'not allowed';
  END IF;
END;
$$;

-- The owner of an instance is the first confirmed account.
CREATE OR REPLACE FUNCTION public.is_instance_owner(uid UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM public.assert_server_caller();
  RETURN COALESCE(
    uid = (
      SELECT u.id FROM auth.users AS u
      WHERE u.email_confirmed_at IS NOT NULL
      ORDER BY u.created_at
      LIMIT 1
    ),
    false
  );
END;
$$;

-- When each scheduled job last reached the app. The Setup page reads it, so the
-- status is true however the jobs were created.
CREATE TABLE IF NOT EXISTS public.job_heartbeats (
  job TEXT PRIMARY KEY,
  last_run_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.job_heartbeats ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.job_heartbeats FROM anon, authenticated;
GRANT ALL ON public.job_heartbeats TO service_role;

REVOKE ALL ON FUNCTION public.assert_server_caller() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.is_instance_owner(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assert_server_caller() TO service_role;
GRANT EXECUTE ON FUNCTION public.is_instance_owner(UUID) TO service_role;
