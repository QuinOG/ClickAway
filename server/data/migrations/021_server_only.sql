-- As postgres on the dedicated ClickAway project. The browser uses Express only.
ALTER TABLE public.achievements_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.arena_themes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.button_skins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consumed_round_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profile_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.round_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.round_replays ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_achievement_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_collection ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_lifetime_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_loadout_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_loadouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_season_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.launch_counts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.achievements_catalog, public.arena_themes, public.button_skins,
  public.challenges, public.consumed_round_tokens, public.profile_images, public.round_history,
  public.round_replays, public.seasons, public.user_achievement_progress, public.user_collection,
  public.user_lifetime_stats, public.user_loadout_stats, public.user_loadouts, public.user_season_stats,
  public.users, public.request_limits, public.support_requests, public.launch_counts FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.request_limits, public.support_requests, public.launch_counts TO clickaway_app;
GRANT USAGE, SELECT ON SEQUENCE public.support_requests_id_seq TO clickaway_app;
