-- AI replies for lead campaigns: Claude answers a lead's messages from the
-- campaign facts sheet and hands the person to the owner when needed.
-- Run in Lovable Cloud -> SQL editor BEFORE publishing. Re-runnable.

-- Set once the AI hands a person over (or the owner replies in person): from
-- then on only the owner answers them.
ALTER TABLE public.campaign_leads
  ADD COLUMN IF NOT EXISTS ai_handoff_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS ai_handoff_reason TEXT;

-- New lead status: the AI answered their last message.
ALTER TABLE public.campaign_leads DROP CONSTRAINT IF EXISTS campaign_leads_status_check;
ALTER TABLE public.campaign_leads ADD CONSTRAINT campaign_leads_status_check CHECK (status IN (
  'queued', 'sending', 'dm_sent', 'dm_failed', 'tapped', 'needs_reply',
  'handled', 'opted_out', 'cancelled', 'ai_replied'
));

-- New message author: replies written by the AI.
ALTER TABLE public.conversation_messages
  DROP CONSTRAINT IF EXISTS conversation_messages_author_check;
ALTER TABLE public.conversation_messages
  ADD CONSTRAINT conversation_messages_author_check
  CHECK (author IN ('contact', 'bot', 'owner', 'ai'));
