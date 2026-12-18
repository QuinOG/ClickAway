-- The five pilots inside the free "Pilot Portrait" profile image can each be
-- equipped on their own (profile_pilot_helmet .. profile_pilot_headset in
-- server/serverShopCatalogIdMappings.js). initializeSchema seeds the same rows.
-- Accounts that never pick a pilot keep current_profile_theme_id = 1 (or NULL)
-- and still get the pilot their username maps to.
insert into public.profile_images (id)
values (8), (9), (10), (11), (12)
on conflict (id) do nothing;
