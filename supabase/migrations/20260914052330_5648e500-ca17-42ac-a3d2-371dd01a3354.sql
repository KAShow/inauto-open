-- Instagram automation (ManyChat alternative MVP).
-- Follows the existing campaigns migration pattern:
-- GRANTs for authenticated + service_role, RLS scoped with auth.uid() = user_id.

-- Linked Instagram Business/Creator accounts (one row per connected account).
CREATE TABLE public.instagram_accounts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  ig_user_id TEXT NOT NULL UNIQUE,
  username TEXT NOT NULL,
  access_token_enc TEXT NOT NULL,
  token_expires_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'expired', 'disconnected')),
  connected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX instagram_accounts_user_id_idx ON public.instagram_accounts (user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.instagram_accounts TO authenticated;
GRANT ALL ON public.instagram_accounts TO service_role;

ALTER TABLE public.instagram_accounts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own instagram accounts" ON public.instagram_accounts FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can create their own instagram accounts" ON public.instagram_accounts FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own instagram accounts" ON public.instagram_accounts FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete their own instagram accounts" ON public.instagram_accounts FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- People who interacted with a connected account (comments / DMs).
CREATE TABLE public.contacts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  account_id UUID NOT NULL REFERENCES public.instagram_accounts(id) ON DELETE CASCADE,
  igsid TEXT NOT NULL,
  username TEXT,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (account_id, igsid)
);

CREATE INDEX contacts_user_id_idx ON public.contacts (user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.contacts TO authenticated;
GRANT ALL ON public.contacts TO service_role;

ALTER TABLE public.contacts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own contacts" ON public.contacts FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can create their own contacts" ON public.contacts FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own contacts" ON public.contacts FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete their own contacts" ON public.contacts FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- Log of every automation event and what happened to it.
CREATE TABLE public.automation_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  account_id UUID REFERENCES public.instagram_accounts(id) ON DELETE CASCADE,
  campaign_id UUID REFERENCES public.campaigns(id) ON DELETE SET NULL,
  contact_id UUID REFERENCES public.contacts(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('comment', 'message')),
  status TEXT NOT NULL CHECK (status IN ('received', 'matched', 'sent', 'failed', 'skipped')),
  payload JSONB NOT NULL DEFAULT '{}',
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX automation_logs_user_id_created_at_idx ON public.automation_logs (user_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.automation_logs TO authenticated;
GRANT ALL ON public.automation_logs TO service_role;

ALTER TABLE public.automation_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own automation logs" ON public.automation_logs FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can create their own automation logs" ON public.automation_logs FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own automation logs" ON public.automation_logs FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete their own automation logs" ON public.automation_logs FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- Webhook idempotency keys. service_role only: no grants for authenticated,
-- no user RLS policies.
CREATE TABLE public.webhook_events (
  event_key TEXT PRIMARY KEY,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT ALL ON public.webhook_events TO service_role;

ALTER TABLE public.webhook_events ENABLE ROW LEVEL SECURITY;

-- Automation fields on campaigns.
ALTER TABLE public.campaigns
  ADD COLUMN account_id UUID REFERENCES public.instagram_accounts(id) ON DELETE CASCADE,
  ADD COLUMN trigger_type TEXT NOT NULL DEFAULT 'comment' CHECK (trigger_type IN ('comment', 'dm')),
  ADD COLUMN keywords TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN match_mode TEXT NOT NULL DEFAULT 'contains' CHECK (match_mode IN ('contains', 'exact')),
  ADD COLUMN media_ids TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN actions JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
