-- Unknown timing on older rounds stays null.
ALTER TABLE public.round_history
  ADD COLUMN IF NOT EXISTS duration_ms integer,
  ADD COLUMN IF NOT EXISTS bonus_ms integer;
