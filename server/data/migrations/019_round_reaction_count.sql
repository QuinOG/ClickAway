-- Historical Sprint rounds used every hit after the warmup.
ALTER TABLE public.round_history
  ADD COLUMN IF NOT EXISTS reaction_count integer;
