-- ============================================================
-- ЗАЩИТА УЧЕНИКОВ — ЧАСТЬ 3 из 3 (админ-заявки, контент, чаты, проверка)
-- Запускать ПОСЛЕ части 2. В конце покажет таблицу-чеклист.
-- ============================================================
create or replace function public.user_reset_password(p_name text, p_new_password text)
returns text
language plpgsql security definer set search_path = public, extensions
as $f$
declare
  v_login text;
begin
  v_login := lower(trim(coalesce(p_name, '')));
  if v_login = '' or coalesce(p_new_password, '') = '' then
    return 'Укажи имя ученика и новый пароль';
  end if;
  if char_length(p_new_password) < 4 then
    return 'Пароль слишком короткий — минимум 4 символа';
  end if;
  insert into public.user_credentials (login, pass_hash)
  values (v_login, crypt(p_new_password, gen_salt('bf', 10)))
  on conflict (login) do update
    set pass_hash = excluded.pass_hash, legacy_hash = null, updated_at = now();
  delete from public.user_login_log where login = v_login;
  return 'OK — пароль для «' || v_login || '» установлен';
end $f$;

-- Сайт может: регистрироваться, входить, обновлять свою дату рождения,
-- менять пароль, задавать кодовую фразу, отправлять/проверять заявку на восстановление.
grant execute on function public.user_register(text, text, text) to anon, authenticated;
grant execute on function public.user_login(text, text) to anon, authenticated;
grant execute on function public.user_setbirth(text, text) to anon, authenticated;
grant execute on function public.user_changepass(text, text, text) to anon, authenticated;
grant execute on function public.user_sethint(text, text) to anon, authenticated;
grant execute on function public.user_recovery_request(text, text, text) to anon, authenticated;
grant execute on function public.user_recovery_result(text, text) to anon, authenticated;
-- Админ-функции заявок доступны анонимно, но требуют пароль Админа внутри
-- (как admin_login в admin-security.sql). Сброс пароля — только Супер-Админ:
grant execute on function public.admin_recovery_list(text) to anon, authenticated;
grant execute on function public.admin_recovery_resolve(text, bigint, boolean) to anon, authenticated;
revoke execute on function public.user_reset_password(text, text) from public, anon, authenticated;

-- ---------- 9. Защита публичных данных от вандализма ----------
-- Прямая запись в site_content запрещена (даже с anon-ключом): остаётся только
-- чтение. Весь сайт пишет через content_save (токен входа ИЛИ пароль Админа),
-- удалять может только Админ (content_delete). Бэкап-ключи ученикам недоступны.

drop policy if exists "l37_anon_all" on public.site_content;
drop policy if exists "l37_anon_read" on public.site_content;
create policy "l37_anon_read" on public.site_content
  for select to anon, authenticated
  using (true);
revoke insert, update, delete on table public.site_content from anon, authenticated;
alter table public.site_content enable row level security;

-- Бэкапы Админа скрыты и из чтения (та же «restrictive»-политика, что и в
-- admin-security.sql — чтобы этот скрипт был самодостаточным).
drop policy if exists "l37_hide_backups_read" on public.site_content;
create policy "l37_hide_backups_read" on public.site_content
  as restrictive for select to anon, authenticated
  using (key not like 'admin_backups%' and key not like 'backup%');

-- Единая запись в облако: по токену входа (ученики) или паролю Админа.
-- Возвращает {"ok": true} или {"ok": false, "reason": "..."}.
create or replace function public.content_save(p_key text, p_value jsonb, p_token text default null, p_admin_password text default null)
returns jsonb
language plpgsql security definer set search_path = public, extensions
as $f$
declare
  v_type text;
  v_is_admin boolean := false;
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
  -- Анти-замусоривание: одна запись не больше 200 КБ (хватает на несколько фото).
  if octet_length(p_value::text) > 204800 then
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

-- Удаление ключа — только Админ (для студии admin.html).
create or replace function public.content_delete(p_key text, p_admin_password text)
returns boolean
language plpgsql security definer set search_path = public, extensions
as $f$
declare
  v_key text := btrim(coalesce(p_key, ''));
begin
  if v_key = '' then return false; end if;
  if not public.admin_gate_check(p_admin_password) then return false; end if;
  delete from public.site_content where key = v_key;
  return found;
end $f$;

-- ---------- 10. Ключи шифрования переписки ----------
-- ОБЩИЙ ключ (классный чат, маркет, старые записи) лежит в закрытой таблице
-- app_secrets (id=2) и выдаётся вошедшим ученикам (chat_key).
-- ЛИЧНЫЙ диалог: у каждой пары учеников СВОЙ ключ — таблица chat_keys.
-- Ключ диалога выдаётся ТОЛЬКО его участникам: база сама находит id ученика
-- по токену (через публичный список users) и сверяет пару с именем ключа.
-- Админ (по своему паролю) может получить ключ любого диалога.
create or replace function public.chat_key(p_token text)
returns text
language plpgsql security definer set search_path = public, extensions
as $f$
declare
  v_secret text;
begin
  if public.user_token_check(p_token) is null then return null; end if;
  insert into public.app_secrets (id, secret)
  values (2, encode(gen_random_bytes(32), 'hex'))
  on conflict (id) do nothing;
  select secret into v_secret from public.app_secrets where id = 2;
  return v_secret;
end $f$;

create table if not exists public.chat_keys (
  chat_id text primary key,
  secret text not null,
  created_at timestamptz not null default now()
);
alter table public.chat_keys enable row level security;
revoke all on public.chat_keys from anon, authenticated;

create or replace function public.chat_key_for(p_key text, p_partner_id text, p_token text default null, p_admin_password text default null)
returns text
language plpgsql security definer set search_path = public, extensions
as $f$
declare
  v_login text;
  v_raw text;
  v_users jsonb;
  v_u jsonb;
  v_expected text;
  v_ok boolean := false;
begin
  if p_key is null or left(p_key, 4) <> 'dm__' or char_length(p_key) > 150 then
    return null;
  end if;
  if p_token is not null and public.user_token_check(p_token) is not null then
    v_login := public.user_token_check(p_token);
  elsif public.admin_gate_check(p_admin_password) then
    v_ok := true;
  else
    return null;
  end if;

  if not v_ok then
    -- Свой id: ищем СЕБЯ в публичном списке users по имени (оно же логин).
    select coalesce((select value::text from public.site_content where key = 'users' limit 1), '[]')
    into v_raw;
    begin v_users := v_raw::jsonb; exception when others then v_users := '[]'::jsonb; end;
    if jsonb_typeof(v_users) <> 'array' then return null; end if;
    for v_u in select * from jsonb_array_elements(v_users)
    where lower(trim(coalesce(value->>'name', ''))) = v_login
      and coalesce(value->>'id', '') <> ''
    loop
      v_expected := 'dm__' || least(v_u->>'id', coalesce(p_partner_id, ''))
                          || '_' || greatest(v_u->>'id', coalesce(p_partner_id, ''));
      if v_expected = p_key then v_ok := true; exit; end if;
    end loop;
    if not v_ok then return null; end if;
  end if;

  insert into public.chat_keys (chat_id, secret)
  values (p_key, encode(gen_random_bytes(32), 'hex'))
  on conflict (chat_id) do nothing;
  return (select secret from public.chat_keys where chat_id = p_key);
end $f$;

-- ---------- 11. Гостевые заявки (только ДОБАВИТЬ, стереть нельзя) ----------
-- Гость (без входа) может добавить заявку/идею/комплимент в общий список.
-- Функция сама читает список из базы, дописывает элемент в конец и пишет
-- обратно атомарно — подменить или очистить список извне невозможно.
create or replace function public.guest_submit(p_key text, p_item jsonb)
returns boolean
language plpgsql security definer set search_path = public, extensions
as $f$
declare
  v_type text;
  v_arr jsonb;
  v_recent int;
begin
  if coalesce(p_key, '') not in ('applications', 'ideas', 'compliments') then return false; end if;
  if p_item is null or jsonb_typeof(p_item) <> 'object' then return false; end if;
  if octet_length(p_item::text) > 16000 then return false; end if;

  select data_type into v_type
  from information_schema.columns
  where table_schema = 'public' and table_name = 'site_content' and column_name = 'value';
  if v_type in ('jsonb', 'json') then
    select value into v_arr from public.site_content where key = p_key for update;
  else
    select nullif(value, '')::jsonb into v_arr from public.site_content where key = p_key for update;
  end if;
  if v_arr is null or jsonb_typeof(v_arr) <> 'array' then
    v_arr := '[]'::jsonb;
  end if;
  if jsonb_array_length(v_arr) > 2000 then return false; end if;

  select count(*) into v_recent
  from jsonb_array_elements(v_arr) e
  where greatest(
    coalesce((e ->> 'createdAt')::bigint, 0),
    coalesce((e ->> 'ts')::bigint, 0)
  ) > (extract(epoch from now()) - 600) * 1000;
  if v_recent >= 50 then return false; end if;

  v_arr := v_arr || p_item;

  if v_type = 'jsonb' then
    insert into public.site_content (key, value) values (p_key, v_arr)
    on conflict (key) do update set value = excluded.value;
  elsif v_type = 'json' then
    insert into public.site_content (key, value) values (p_key, v_arr::json)
    on conflict (key) do update set value = excluded.value;
  else
    insert into public.site_content (key, value) values (p_key, v_arr::text)
    on conflict (key) do update set value = excluded.value;
  end if;
  return true;
end $f$;

-- ---------- 12. Защита от одинаковых имён ----------
-- Регистрация отклоняется, когда И ИМЯ, И ФАМИЛИЯ совпадают с уже занятыми
-- (сравнение без учёта регистра, «ё»=«е», «Иван П.» = «Иван Петров» и т.п.).
create or replace function public.l37_norm_name(p text)
returns text
language sql immutable
as $f$
  select btrim(regexp_replace(replace(lower(coalesce(p, '')), 'ё', 'е'), '[^0-9a-zа-я]+', ' ', 'g'))
$f$;

create or replace function public.l37_tok_near(a text, b text)
returns boolean
language sql immutable
as $f$
  select a is not null and b is not null and (a = b or a like b || '%' or b like a || '%')
$f$;

-- Перекрёстный порядок (фамилия-имя вместо имя-фамилия): только точное
-- совпадение обоих слов, чтобы «Иван Петров» и «Пётр Иванов» не путались.
create or replace function public.l37_tok_eq(a text, b text)
returns boolean
language sql immutable
as $f$
  select a is not null and b is not null and a = b
$f$;

create or replace function public.l37_names_conflict(p_name text)
returns boolean
language plpgsql stable security definer set search_path = public, extensions
as $f$
declare
  v_new text[];
  v_old text[];
  v_n int;
  v_m int;
  r record;
begin
  v_new := regexp_split_to_array(public.l37_norm_name(p_name), '\s+');
  v_n := coalesce(array_length(v_new, 1), 0);
  if v_n < 2 then return false; end if;
  for r in select login from public.user_credentials loop
    v_old := regexp_split_to_array(public.l37_norm_name(r.login), '\s+');
    v_m := coalesce(array_length(v_old, 1), 0);
    if v_m >= 2 then
      if (public.l37_tok_near(v_new[1], v_old[1]) and public.l37_tok_near(v_new[v_n], v_old[v_m]))
      or (public.l37_tok_eq(v_new[1], v_old[v_m]) and public.l37_tok_eq(v_new[v_n], v_old[1])) then
        return true;
      end if;
    end if;
  end loop;
  return false;
end $f$;

-- Сайт может: писать в облако (по токену/паролю внутри), получать ключ
-- шифрования переписки (по токену внутри), отправлять гостевые заявки
-- (только добавление), удалять ключи (пароль Админа внутри):
grant execute on function public.content_save(text, jsonb, text, text) to anon, authenticated;
grant execute on function public.content_delete(text, text) to anon, authenticated;
grant execute on function public.chat_key(text) to anon, authenticated;
grant execute on function public.chat_key_for(text, text, text, text) to anon, authenticated;
grant execute on function public.guest_submit(text, jsonb) to anon, authenticated;

-- ---------- Самопроверка ----------
select
  (select count(*) from public.user_credentials) as учеников_в_закрытой_таблице,
  (select count(*) from public.user_credentials where pass_hash is not null) as с_bcrypt_паролем,
  (select count(*) from public.user_credentials where legacy_hash is not null) as со_старым_хэшем_до_первого_входа,
  (select count(*) from public.user_credentials where recovery_hint is not null) as с_кодовой_фразой,
  (select count(*) from public.user_recovery where status = 'pending') as заявок_на_восстановление,
  (select case when exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'site_content' and policyname = 'l37_anon_read') then 'да' else 'НЕТ — запусти скрипт заново' end) as запись_в_облако_запрещена,
  (select case when exists (select 1 from public.app_secrets where id = 2) then 'да' else 'пока нет (появится при первом входе)' end) as ключ_шифрования_переписки,
  (select case when exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'chat_keys') then 'нет (только через chat_key_for)' else 'ДА — таблица видна снаружи!' end) as чужие_личные_ключи_закрыты;
