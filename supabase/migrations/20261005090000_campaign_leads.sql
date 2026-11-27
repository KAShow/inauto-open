-- Lead tracking for comment campaigns: one private reply per person, a
-- delayed (queued) first reply, hand-off to the owner after the flow, and a
-- permanent opt-out. Run in Lovable Cloud -> SQL editor BEFORE publishing the
-- code that uses it. Re-runnable.

-- Campaigns stop matching after this time (null = no end).
ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS ends_at TIMESTAMPTZ;

-- Set when the contact replies "إيقاف" / "لا": no automation ever messages them again.
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS opted_out_at TIMESTAMPTZ;

-- One row per (campaign, contact). The row is also the send queue: status
-- 'queued' + reply_due_at is picked up by /api/public/cron/send-queued.
CREATE TABLE IF NOT EXISTS public.campaign_leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  account_id UUID NOT NULL REFERENCES public.instagram_accounts(id) ON DELETE CASCADE,
  campaign_id UUID NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  contact_id UUID NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
  comment_id TEXT,
  comment_text TEXT,
  commented_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN (
    'queued', 'sending', 'dm_sent', 'dm_failed', 'tapped', 'needs_reply',
    'handled', 'opted_out', 'cancelled'
  )),
  reply_due_at TIMESTAMPTZ,
  dm_error TEXT,
  public_reply_sent_at TIMESTAMPTZ,
  steps_sent TEXT[] NOT NULL DEFAULT '{}',
  tapped_at TIMESTAMPTZ,
  answer_text TEXT,
  answered_at TIMESTAMPTZ,
  last_message TEXT,
  last_message_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (campaign_id, contact_id)
);

CREATE INDEX IF NOT EXISTS campaign_leads_queue_idx
  ON public.campaign_leads (reply_due_at) WHERE status = 'queued';
CREATE INDEX IF NOT EXISTS campaign_leads_contact_idx
  ON public.campaign_leads (contact_id, created_at DESC);
CREATE INDEX IF NOT EXISTS campaign_leads_user_idx
  ON public.campaign_leads (user_id, created_at DESC);

-- Users read their own leads; every write goes through server code
-- (service_role), so the queue and hand-off state cannot be forged.
ALTER TABLE public.campaign_leads ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.campaign_leads FROM anon, authenticated;
GRANT SELECT ON public.campaign_leads TO authenticated;
GRANT ALL ON public.campaign_leads TO service_role;
DROP POLICY IF EXISTS "Users read own leads" ON public.campaign_leads;
CREATE POLICY "Users read own leads" ON public.campaign_leads
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

-- Atomically claims due queued leads (safe when two runs overlap). A lead
-- stuck in 'sending' for 10 minutes is marked failed rather than resent:
-- Meta allows one private reply per comment, and it may have gone out.
CREATE OR REPLACE FUNCTION public.claim_due_leads(max_rows INTEGER)
RETURNS SETOF public.campaign_leads
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  UPDATE public.campaign_leads
  SET status = 'dm_failed', dm_error = 'interrupted', updated_at = now()
  WHERE status = 'sending' AND updated_at < now() - interval '10 minutes';

  RETURN QUERY
  UPDATE public.campaign_leads AS l
  SET status = 'sending', updated_at = now()
  WHERE l.id IN (
    SELECT q.id FROM public.campaign_leads AS q
    WHERE q.status = 'queued' AND q.reply_due_at <= now()
    ORDER BY q.reply_due_at
    LIMIT max_rows
    FOR UPDATE SKIP LOCKED
  )
  RETURNING l.*;
END;
$$;
REVOKE ALL ON FUNCTION public.claim_due_leads(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_due_leads(INTEGER) TO service_role;
