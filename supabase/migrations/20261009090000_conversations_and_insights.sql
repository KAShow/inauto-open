-- Full DM conversations per contact + AI lead insights (suggestions only;
-- nothing is sent automatically). Run in Lovable Cloud -> SQL editor BEFORE
-- publishing the code that uses it. Re-runnable.

-- Every message in a contact's thread: theirs, the automation's, and the
-- owner's own replies (Instagram echoes). Written by server code only.
CREATE TABLE IF NOT EXISTS public.conversation_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  account_id UUID NOT NULL REFERENCES public.instagram_accounts(id) ON DELETE CASCADE,
  contact_id UUID NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
  author TEXT NOT NULL CHECK (author IN ('contact', 'bot', 'owner')),
  kind TEXT NOT NULL DEFAULT 'text'
    CHECK (kind IN ('text', 'quick_reply', 'postback', 'attachment', 'comment', 'story')),
  text TEXT NOT NULL DEFAULT '',
  mid TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS conversation_messages_mid_idx
  ON public.conversation_messages (account_id, mid) WHERE mid IS NOT NULL;
CREATE INDEX IF NOT EXISTS conversation_messages_contact_idx
  ON public.conversation_messages (contact_id, created_at);

ALTER TABLE public.conversation_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.conversation_messages FROM anon, authenticated;
GRANT SELECT ON public.conversation_messages TO authenticated;
GRANT ALL ON public.conversation_messages TO service_role;
DROP POLICY IF EXISTS "Users read own messages" ON public.conversation_messages;
CREATE POLICY "Users read own messages" ON public.conversation_messages
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

-- Latest AI reading of each lead.
ALTER TABLE public.campaign_leads
  ADD COLUMN IF NOT EXISTS heat TEXT CHECK (heat IN ('cold', 'warm', 'hot')),
  ADD COLUMN IF NOT EXISTS heat_reason TEXT,
  ADD COLUMN IF NOT EXISTS stage TEXT
    CHECK (stage IN ('exploring', 'tried_gift', 'asking_price', 'ready_to_register')),
  ADD COLUMN IF NOT EXISTS concerns TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS suggested_replies JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS next_step TEXT
    CHECK (next_step IN ('send_snoonu_link', 'send_gift', 'offer_call', 'wait')),
  ADD COLUMN IF NOT EXISTS analyzed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS analysis_due_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS analysis_error TEXT;

CREATE INDEX IF NOT EXISTS campaign_leads_analysis_idx
  ON public.campaign_leads (analysis_due_at) WHERE analysis_due_at IS NOT NULL;

-- Atomically claims leads whose analysis is due (safe when runs overlap).
-- Clearing analysis_due_at is the claim; a message arriving meanwhile sets it
-- again, so the lead is re-analysed with the newer conversation.
CREATE OR REPLACE FUNCTION public.claim_due_analyses(max_rows INTEGER)
RETURNS SETOF public.campaign_leads
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RETURN QUERY
  UPDATE public.campaign_leads AS l
  SET analysis_due_at = NULL
  WHERE l.id IN (
    SELECT q.id FROM public.campaign_leads AS q
    WHERE q.analysis_due_at IS NOT NULL AND q.analysis_due_at <= now()
    ORDER BY q.analysis_due_at
    LIMIT max_rows
    FOR UPDATE SKIP LOCKED
  )
  RETURNING l.*;
END;
$$;
REVOKE ALL ON FUNCTION public.claim_due_analyses(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_due_analyses(INTEGER) TO service_role;
