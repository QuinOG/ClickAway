ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS session_version integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS recovery_hash text,
  ADD COLUMN IF NOT EXISTS duels_muted boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.request_limits (
  bucket text PRIMARY KEY,
  hits integer NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS request_limit_expiry ON public.request_limits(expires_at);

CREATE TABLE IF NOT EXISTS public.support_requests (
  id bigserial PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  category text NOT NULL CHECK (category IN ('abuse','deletion','bug')),
  details varchar(600) NOT NULL,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
CREATE INDEX IF NOT EXISTS open_support_requests ON public.support_requests(id) WHERE resolved_at IS NULL;

CREATE TABLE IF NOT EXISTS public.launch_counts (
  day date NOT NULL DEFAULT (now() AT TIME ZONE 'UTC')::date,
  source text NOT NULL,
  event text NOT NULL,
  total bigint NOT NULL DEFAULT 1,
  PRIMARY KEY (day, source, event)
);
ALTER TABLE public.request_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.launch_counts ENABLE ROW LEVEL SECURITY;
