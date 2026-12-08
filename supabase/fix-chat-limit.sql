-- ============================================================
-- L37: ИСПРАВЛЕНИЕ — сообщения снова доходят.
-- Причина: весь чат хранится одной записью, и лимит 200 КБ её блокировал.
-- Теперь: чаты и коллекции — до 4 МБ, остальные записи — до 200 КБ.
-- Как запустить: Supabase → SQL Editor → New query → вставить ВСЁ → Run.
-- Запускать можно сколько угодно раз, ничего не удаляет.
-- ============================================================

create or replace function public.content_save(p_key text, p_value jsonb, p_token text default null, p_admin_password text default null)
returns jsonb
language plpgsql security definer set search_path = public, extensions
as $f$
declare
  v_type text;
  v_is_admin boolean := false;
  v_limit bigint := 204800;
begin
  if coalesce(btrim(p_key), '') = '' or char_length(p_key) > 150 then
    return jsonb_build_object('ok', false, 'reason', 'bad_key');
  end if;
  if p_token is not null and public.user_token_check(p_token) is not null then
    v_is_admin := false;
  elsif public.admin_gate_check(p_admin_password) then
    v_is_admin := true;
  else
    return jsonb_build_object('ok', false, 'reason', 'auth');
  end if;
  if not v_is_admin and (btrim(p_key) like 'backup%' or btrim(p_key) like '%_backups') then
    return jsonb_build_object('ok', false, 'reason', 'locked_key');
  end if;
  -- Анти-замусоривание: одна запись не больше 200 КБ.
  -- Чаты и коллекции (вся история хранится одной записью, с фото) — до 4 МБ.
  if v_is_admin or left(btrim(p_key), 4) = 'dm__' or btrim(p_key) in (
    'chat', 'pchat', 'dms', 'dmArchive', 'channels', 'posts', 'listings',
    'notifications', 'friends', 'bookmarks', 'compliments', 'reviews',
    'ideas', 'applications', 'homework', 'volunteers', 'capsule', 'pets',
    'reaction', 'bestLikes', 'topTicker', 'broadcasts', 'broadcast',
    'complaints', 'council', 'purchases', 'custom_text_widgets',
    'adminLog', 'shopCustomRewards', 'customScripts', 'users'
  ) then
    v_limit := 4194304;
  end if;
  if octet_length(p_value::text) > v_limit then
    return jsonb_build_object('ok', false, 'reason', 'too_big');
  end if;
  select data_type into v_type
  from information_schema.columns
  where table_schema = 'public' and table_name = 'site_content' and column_name = 'value';
  if v_type = 'jsonb' then
    insert into public.site_content (key, value) values (btrim(p_key), p_value)
    on conflict (key) do update set value = excluded.value;
  elsif v_type = 'json' then
    insert into public.site_content (key, value) values (btrim(p_key), p_value::json)
    on conflict (key) do update set value = excluded.value;
  else
    insert into public.site_content (key, value) values (btrim(p_key), p_value::text)
    on conflict (key) do update set value = excluded.value;
  end if;
  return jsonb_build_object('ok', true);
end $f$;
