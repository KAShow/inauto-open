-- v2: story triggers, flow steps (postback), broadcasts, AI replies.
-- Follows the existing pattern: GRANTs for authenticated + service_role,
-- RLS scoped with auth.uid() = user_id.

-- 1) Story replies / mentions as campaign triggers.
ALTER TABLE public.campaigns DROP CONSTRAINT campaigns_trigger_type_check;
ALTER TABLE public.campaigns
  ADD CONSTRAINT campaigns_trigger_type_check
  CHECK (trigger_type IN ('comment', 'dm', 'story_reply', 'story_mention'));

-- 2) Broadcasts (one-off DM to many contacts).
CREATE TABLE public.broadcasts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  account_id UUID NOT NULL REFERENCES public.instagram_accounts(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  message JSONB NOT NULL DEFAULT '{}',
  audience TEXT NOT NULL DEFAULT 'recent' CHECK (audience IN ('recent', 'all')),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sending', 'sent', 'failed')),
  total_count INTEGER NOT NULL DEFAULT 0,
  sent_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at TIMESTAMPTZ
);

CREATE INDEX broadcasts_user_id_created_at_idx ON public.broadcasts (user_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.broadcasts TO authenticated;
GRANT ALL ON public.broadcasts TO service_role;

ALTER TABLE public.broadcasts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own broadcasts" ON public.broadcasts FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can create their own broadcasts" ON public.broadcasts FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own broadcasts" ON public.broadcasts FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete their own broadcasts" ON public.broadcasts FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- 3) New log event types + link logs to broadcasts.
ALTER TABLE public.automation_logs DROP CONSTRAINT automation_logs_event_type_check;
ALTER TABLE public.automation_logs
  ADD CONSTRAINT automation_logs_event_type_check
  CHECK (event_type IN ('comment', 'message', 'story_reply', 'story_mention', 'postback', 'broadcast'));
ALTER TABLE public.automation_logs
  ADD COLUMN broadcast_id UUID REFERENCES public.broadcasts(id) ON DELETE SET NULL;

CREATE INDEX automation_logs_broadcast_id_idx ON public.automation_logs (broadcast_id);

-- 4) AI reply settings per connected account.
ALTER TABLE public.instagram_accounts
  ADD COLUMN ai_enabled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN ai_system_prompt TEXT,
  ADD COLUMN ai_model TEXT NOT NULL DEFAULT 'claude-opus-5';

-- Column grants are explicit on this table (token column is server-only), so
-- the new columns must be added to the authenticated grants.
GRANT SELECT (ai_enabled, ai_system_prompt, ai_model) ON public.instagram_accounts TO authenticated;
GRANT UPDATE (ai_enabled, ai_system_prompt, ai_model) ON public.instagram_accounts TO authenticated;
