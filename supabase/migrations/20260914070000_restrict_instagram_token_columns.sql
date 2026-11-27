-- access_token_enc is server-only: authenticated users can read/update every
-- column except the encrypted token. Server code reads it via service_role.
REVOKE SELECT, UPDATE ON public.instagram_accounts FROM authenticated;
GRANT SELECT (id, user_id, ig_user_id, username, token_expires_at, status, connected_at, updated_at)
  ON public.instagram_accounts TO authenticated;
GRANT UPDATE (username, status, updated_at)
  ON public.instagram_accounts TO authenticated;
