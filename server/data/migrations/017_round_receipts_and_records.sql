-- Old Practice rows cannot distinguish drills. Keep them in History only.
ALTER TABLE public.round_history
  ADD COLUMN IF NOT EXISTS drill_id text,
  ADD COLUMN IF NOT EXISTS verified boolean;
ALTER TABLE public.consumed_round_tokens
  ADD COLUMN IF NOT EXISTS receipt jsonb;
