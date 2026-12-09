-- Sign-up treats "Alice" and "alice" as the same name; this makes the database agree.
-- initializeSchema creates the same index. If this fails, two existing accounts
-- differ only by case; find them with:
--   SELECT lower(username), array_agg(username) FROM public.users
--   GROUP BY lower(username) HAVING count(*) > 1;
CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_key ON public.users (lower(username));
