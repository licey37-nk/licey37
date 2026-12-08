-- ============================================================
-- L37: КОРОТКОЕ ОБНОВЛЕНИЕ (новое: шифрование + лимит 200 КБ + защита данных)
-- Как запустить: Supabase → SQL Editor → New query → вставить ВСЁ → Run.
-- Запускать можно сколько угодно раз: ничего не удаляет, админ-пароль не трогает.
-- (Пароли/вход/восстановление уже настроены прежним скриптом — здесь их нет.)
-- ============================================================
create extension if not exists pgcrypto with schema extensions;

-- 1. Ключи личных диалогов: ОДИН ДИАЛОГ — ОДИН КЛЮЧ.
create table if not exists public.chat_keys (
  chat_id text primary key,
  secret text not null,
  created_at timestamptz not null default now()
);
alter table public.chat_keys enable row level security;
revoke all on public.chat_keys from anon, authenticated;

-- 2. Общий ключ классных чатов — только вошедшим ученикам.
create or replace function public.chat_key(p_token text)
returns text language plpgsql security definer set search_path = public, extensions
as $f$ begin
  if public.user_token_check(p_token) is null then return null; end if;
  insert into public.app_secrets (id, secret) values (2, encode(gen_random_bytes(32), 'hex'))
  on conflict (id) do nothing;
  return (select secret from public.app_secrets where id = 2);
end $f$;

-- 3. Ключ личного диалога — ТОЛЬКО его участникам (чужие ЛС не расшифровать).
create or replace function public.chat_key_for(p_key text, p_partner_id text, p_token text default null, p_admin_password text default null)
returns text language plpgsql security definer set search_path = public, extensions
as $f$
declare
  v_login text; v_users jsonb; v_u jsonb; v_expected text; v_ok boolean := false;
begin
  if p_key is null or left(p_key, 4) <> 'dm__' or char_length(p_key) > 150 then return null; end if;
  if p_token is not null and public.user_token_check(p_token) is not null then
    v_login := public.user_token_check(p_token);
  elsif public.admin_gate_check(p_admin_password) then v_ok := true;
  else return null; end if;
  if not v_ok then
    select coalesce((select value::text from public.site_content where key = 'users' limit 1), '[]') into v_users;
    begin v_users := v_users::jsonb; exception when others then v_users := '[]'::jsonb; end;
    if jsonb_typeof(v_users) <> 'array' then return null; end if;
    for v_u in select * from jsonb_array_elements(v_users)
      where lower(trim(coalesce(value->>'name',''))) = v_login and coalesce(value->>'id','') <> ''
    loop
      v_expected := 'dm__' || least(v_u->>'id', coalesce(p_partner_id,'')) || '_' || greatest(v_u->>'id', coalesce(p_partner_id,''));
      if v_expected = p_key then v_ok := true; exit; end if;
    end loop;
    if not v_ok then return null; end if;
  end if;
  insert into public.chat_keys (chat_id, secret) values (p_key, encode(gen_random_bytes(32), 'hex'))
  on conflict (chat_id) do nothing;
  return (select secret from public.chat_keys where chat_id = p_key);
end $f$;

-- 4. Единая запись в облако: лимит 200 КБ и защита от одинаковых имён.
create or replace function public.content_save(p_key text, p_value jsonb, p_token text default null, p_admin_password text default null)
returns jsonb language plpgsql security definer set search_path = public, extensions
as $f$
declare
  v_type text; v_is_admin boolean := false; v_old jsonb; v_name text;
begin
  if coalesce(btrim(p_key), '') = '' or char_length(p_key) > 150 then
    return jsonb_build_object('ok', false, 'reason', 'bad_key');
  end if;
  if p_token is not null and public.user_token_check(p_token) is not null then v_is_admin := false;
  elsif public.admin_gate_check(p_admin_password) then v_is_admin := true;
  else return jsonb_build_object('ok', false, 'reason', 'auth'); end if;
  if not v_is_admin and (btrim(p_key) like 'backup%' or btrim(p_key) like '%_backups') then
    return jsonb_build_object('ok', false, 'reason', 'locked_key');
  end if;
  -- Лимит: одна запись не больше 200 КБ (хватает на несколько фото).
  if octet_length(p_value::text) > 204800 then
    return jsonb_build_object('ok', false, 'reason', 'too_big');
  end if;
  -- Имя + фамилия уже заняты другим учеником? Новые дубли запрещены.
  if not v_is_admin and btrim(p_key) = 'users' and jsonb_typeof(p_value) = 'array' then
    select value into v_old from public.site_content where key = 'users';
    if v_old is null or jsonb_typeof(v_old) <> 'array' then v_old := null; end if;
    for v_name in
      select lower(trim(coalesce(u->>'name',''))) from jsonb_array_elements(p_value) u
      where coalesce(u->>'name','') <> ''
      group by 1 having count(distinct coalesce(u->>'id','')) > 1
    loop
      if v_old is null or not exists (
        select 1 from jsonb_array_elements(v_old) o
        where lower(trim(coalesce(o->>'name',''))) = v_name
        having count(distinct coalesce(o->>'id','')) > 1
      ) then
        return jsonb_build_object('ok', false, 'reason', 'name_conflict');
      end if;
    end loop;
  end if;
  select data_type into v_type from information_schema.columns
  where table_schema = 'public' and table_name = 'site_content' and column_name = 'value';
  if v_type = 'json' then
    insert into public.site_content (key, value) values (btrim(p_key), p_value::json)
    on conflict (key) do update set value = excluded.value;
  elsif v_type = 'jsonb' then
    insert into public.site_content (key, value) values (btrim(p_key), p_value)
    on conflict (key) do update set value = excluded.value;
  else
    insert into public.site_content (key, value) values (btrim(p_key), p_value::text)
    on conflict (key) do update set value = excluded.value;
  end if;
  return jsonb_build_object('ok', true);
end $f$;

-- 5. Удаление ключа — только Админ.
create or replace function public.content_delete(p_key text, p_admin_password text)
returns boolean language plpgsql security definer set search_path = public, extensions
as $f$ begin
  if coalesce(btrim(p_key), '') = '' then return false; end if;
  if not public.admin_gate_check(p_admin_password) then return false; end if;
  delete from public.site_content where key = btrim(p_key);
  return found;
end $f$;

-- 6. Гость может только ДОБАВИТЬ заявку/идею/комплимент (стереть нельзя).
create or replace function public.guest_submit(p_key text, p_item jsonb)
returns boolean language plpgsql security definer set search_path = public, extensions
as $f$
declare
  v_type text; v_arr jsonb; v_recent int;
begin
  if coalesce(p_key,'') not in ('applications','ideas','compliments') then return false; end if;
  if p_item is null or jsonb_typeof(p_item) <> 'object' then return false; end if;
  if octet_length(p_item::text) > 16000 then return false; end if;
  select data_type into v_type from information_schema.columns
  where table_schema = 'public' and table_name = 'site_content' and column_name = 'value';
  if v_type in ('jsonb','json') then
    select value into v_arr from public.site_content where key = p_key for update;
  else
    select nullif(value,'')::jsonb into v_arr from public.site_content where key = p_key for update;
  end if;
  if v_arr is null or jsonb_typeof(v_arr) <> 'array' then v_arr := '[]'::jsonb; end if;
  if jsonb_array_length(v_arr) > 2000 then return false; end if;
  select count(*) into v_recent from jsonb_array_elements(v_arr) e
  where greatest(coalesce((e->>'createdAt')::bigint,0), coalesce((e->>'ts')::bigint,0))
        > (extract(epoch from now()) - 600) * 1000;
  if v_recent >= 50 then return false; end if;
  v_arr := v_arr || p_item;
  if v_type = 'json' then
    insert into public.site_content (key, value) values (p_key, v_arr::json)
    on conflict (key) do update set value = excluded.value;
  elsif v_type = 'jsonb' then
    insert into public.site_content (key, value) values (p_key, v_arr)
    on conflict (key) do update set value = excluded.value;
  else
    insert into public.site_content (key, value) values (p_key, v_arr::text)
    on conflict (key) do update set value = excluded.value;
  end if;
  return true;
end $f$;

-- 7. Прямая запись в данные запрещена: только чтение, бэкапы Админа скрыты.
drop policy if exists "l37_anon_all" on public.site_content;
drop policy if exists "l37_anon_read" on public.site_content;
create policy "l37_anon_read" on public.site_content
  for select to anon, authenticated using (true);
revoke insert, update, delete on table public.site_content from anon, authenticated;
alter table public.site_content enable row level security;
drop policy if exists "l37_hide_backups_read" on public.site_content;
create policy "l37_hide_backups_read" on public.site_content
  as restrictive for select to anon, authenticated
  using (key not like 'admin_backups%' and key not like 'backup%');

-- 8. Права для сайта.
grant execute on function public.content_save(text, jsonb, text, text) to anon, authenticated;
grant execute on function public.content_delete(text, text) to anon, authenticated;
grant execute on function public.chat_key(text) to anon, authenticated;
grant execute on function public.chat_key_for(text, text, text, text) to anon, authenticated;
grant execute on function public.guest_submit(text, jsonb) to anon, authenticated;

-- Самопроверка: всё должно быть «да».
select
  case when to_regclass('public.chat_keys') is not null then 'да' else 'НЕТ' end as ключи_диалогов_созданы,
  case when (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname in
             ('chat_key','chat_key_for','content_save','content_delete','guest_submit')) >= 5
       then 'да' else 'НЕТ' end as функции_безопасности,
  case when exists (select 1 from pg_policy pol join pg_class c on c.oid = pol.polrelid
             join pg_namespace n on n.oid = c.relnamespace
             where n.nspname = 'public' and c.relname = 'site_content' and pol.polname = 'l37_anon_read')
       then 'да' else 'НЕТ' end as прямая_запись_запрещена;
