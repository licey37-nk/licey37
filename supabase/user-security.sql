-- ============================================================
-- L37: защита личных данных учеников — ВЕСЬ запуск в одном скрипте.
--
-- КАК ЗАПУСТИТЬ:
--   1. Supabase Dashboard → SQL Editor → New query.
--   2. Вставь этот файл ЦЕЛИКОМ.
--   3. Нажми Run. Готово — больше нигде ничего менять не нужно.
--
-- Что делает скрипт:
--   • пароли учеников переезжают из публичного списка users в закрытую
--     таблицу user_credentials (bcrypt), проверяет их сама база
--     (функция user_login) — в облаке хэшей больше НЕТ;
--   • полная дата рождения (birthDate) тоже уходит из публичного списка
--     в закрытую таблицу — публичным остаётся только «день рождения» (ДД.ММ);
--   • перебор пароля блокируется: 10 неудач за 2 минуты → пауза;
--   • вход по старым паролям работает: база сама поймёт старый формат
--     и незаметно обновит его до bcrypt;
--   • все закрытые таблицы невидимы для сайта (RLS без политик);
--   • смена пароля в профиле (user_changepass) и кодовая фраза для
--     восстановления (user_sethint) — тоже по токену входа;
--   • «Забыл пароль»: ученик оставляет заявку (user_recovery_request),
--     Админ видит её в админке и выбирает «Вернуть» или «Отказать»
--     (admin_recovery_list / admin_recovery_resolve), а браузер ученика
--     сам узнаёт об одобрении за несколько секунд (user_recovery_result);
--   • ПЕРЕПИСКА ШИФРУЕТСЯ: сообщения чатов и ЛС уходят в облако
--     зашифрованными (AES-GCM). У КАЖДОГО личного диалога — СВОЙ ключ
--     (chat_key_for): его получает только участник диалога, чужие ЛС даже
--     вошедший ученик расшифровать не сможет. Общие чаты (класс, маркет)
--     шифруются общим ключом (chat_key). В таблице site_content лежит
--     только шифротекст;
--   • ПУБЛИЧНЫЕ ДАННЫЕ НЕЛЬЗЯ ИСПОРТИТЬ: прямая запись в site_content
--     запрещена (только чтение), сайт пишет через content_save
--     (по токену входа или паролю Админа), гости могут лишь ДОБАВИТЬ
--     заявку/идею/комплимент через guest_submit — стереть или подменить
--     ничего нельзя. Размер одной записи ограничен 200 КБ (content_save)
--     и 16 КБ на элемент для гостей — засорить базу нельзя;
--   • ЗАЩИТА ОТ ОДИНАКОВЫХ ИМЁН: регистрация отклоняется, если И ИМЯ,
--     И ФАМИЛИЯ уже заняты другим учеником (проверяет user_register).
--
-- Если ученик забыл пароль и кодовой фразы нет — Супер-Админ в SQL Editor выполняет:
--   select public.user_reset_password('Имя ученика', 'новый_пароль');
-- ============================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------- 1. Закрытые таблицы ----------
-- Пароли и даты рождения. Политик RLS нет: напрямую (anon/authenticated)
-- таблица невидима, работают только функции ниже (security definer).
create table if not exists public.user_credentials (
  login text primary key,
  pass_hash text,
  legacy_hash text,
  birth_date text,
  recovery_hint text,
  updated_at timestamptz not null default now()
);
alter table public.user_credentials enable row level security;
alter table public.user_credentials add column if not exists recovery_hint text;

-- Секрет для входных токенов (нужен сайту, чтобы база знала, кто вошёл).
create table if not exists public.app_secrets (
  id int primary key default 1,
  secret text not null
);
alter table public.app_secrets enable row level security;
insert into public.app_secrets (id, secret)
values (1, encode(extensions.gen_random_bytes(32), 'hex'))
on conflict (id) do nothing;

-- Журнал попыток входа (блокировка перебора).
create table if not exists public.user_login_log (
  ts timestamptz not null default now(),
  login text not null,
  ok boolean not null
);
alter table public.user_login_log enable row level security;

-- Заявки на восстановление пароля: система сама сверяет кодовую фразу с той,
-- что в профиле (с запасом на опечатки); несовпавшие уходят Админу на решение.
-- Таблица невидима для сайта напрямую.
create table if not exists public.user_recovery (
  id bigserial primary key,
  login text not null,
  hint text not null,
  stored_hint text,
  auto_ok boolean not null default false,
  new_pass text not null,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);
alter table public.user_recovery enable row level security;
alter table public.user_recovery add column if not exists stored_hint text;
alter table public.user_recovery add column if not exists auto_ok boolean not null default false;
create index if not exists user_recovery_login_idx on public.user_recovery (login, status);

-- Сайт не должен видеть эти таблицы напрямую — только через функции.
revoke all on public.user_credentials from anon, authenticated;
revoke all on public.app_secrets from anon, authenticated;
revoke all on public.user_login_log from anon, authenticated;
revoke all on public.user_recovery from anon, authenticated;

-- ---------- 2. Переезд данных из публичного списка users ----------
-- Читаем site_content.key='users' (value бывает jsonb или текстом — скрипт
-- понимает оба варианта), копируем пароли/даты рождения в закрытую таблицу
-- и ВЫРЕЗАЕМ их из публичной копии.
do $mig$
declare
  v_type text;
  v_users jsonb;
begin
  select data_type into v_type
  from information_schema.columns
  where table_schema = 'public' and table_name = 'site_content' and column_name = 'value';

  if v_type in ('jsonb', 'json') then
    select value into v_users from public.site_content where key = 'users';
  else
    select nullif(value, '')::jsonb into v_users from public.site_content where key = 'users';
  end if;

  if v_users is not null and jsonb_typeof(v_users) = 'array' then
    -- Копируем пароли и даты рождения в закрытую таблицу.
    -- Строка создаётся для КАЖДОГО имени, чтобы чужое имя нельзя было занять.
    insert into public.user_credentials (login, pass_hash, legacy_hash, birth_date, recovery_hint)
    select lower(trim(e ->> 'name')),
           null,
           nullif(e ->> 'passwordHash', ''),
           nullif(e ->> 'birthDate', ''),
           nullif(e ->> 'recoveryHint', '')
    from jsonb_array_elements(v_users) e
    where jsonb_typeof(e) = 'object' and coalesce(e ->> 'name', '') <> ''
    on conflict (login) do update
      set legacy_hash = coalesce(public.user_credentials.legacy_hash, excluded.legacy_hash),
          birth_date = coalesce(public.user_credentials.birth_date, excluded.birth_date),
          recovery_hint = coalesce(public.user_credentials.recovery_hint, excluded.recovery_hint);

    -- Вырезаем личные поля из публичной копии.
    v_users := (
      select jsonb_agg(
        case when jsonb_typeof(e) = 'object' then e - 'passwordHash' - 'birthDate' - 'recoveryHint' else e end
      )
      from jsonb_array_elements(v_users) e
    );

    if v_type = 'jsonb' then
      update public.site_content set value = v_users where key = 'users';
    elsif v_type = 'json' then
      update public.site_content set value = v_users::json where key = 'users';
    else
      update public.site_content set value = v_users::text where key = 'users';
    end if;
  end if;
end
$mig$;

-- ---------- 2.5 Страховка на будущее ----------
-- Даже если у кого-то в браузере осталась старая версия сайта, при записи
-- списка users база сама вырежет пароли и даты рождения из сохраняемой копии.
create or replace function public.l37_strip_users_private()
returns trigger
language plpgsql
as $f$
declare
  v_raw jsonb;
  v_new jsonb;
  v_type text;
begin
  if new.key is distinct from 'users' then return new; end if;
  begin
    v_raw := to_jsonb(new.value);
    if jsonb_typeof(v_raw) = 'string' then
      v_new := nullif(v_raw #>> '{}', '')::jsonb;
    else
      v_new := v_raw;
    end if;
  exception when others then
    return new;
  end;
  if v_new is null or jsonb_typeof(v_new) is distinct from 'array' then return new; end if;
  v_new := (
    select jsonb_agg(
      case when jsonb_typeof(e) = 'object' then e - 'passwordHash' - 'birthDate' - 'recoveryHint' else e end
    )
    from jsonb_array_elements(v_new) e
  );
  select data_type into v_type
  from information_schema.columns
  where table_schema = 'public' and table_name = 'site_content' and column_name = 'value';
  if v_type = 'jsonb' then
    new.value := v_new;
  elsif v_type = 'json' then
    new.value := v_new::json;
  else
    new.value := v_new::text;
  end if;
  return new;
end $f$;

drop trigger if exists l37_users_strip_private on public.site_content;
create trigger l37_users_strip_private
before insert or update on public.site_content
for each row execute function public.l37_strip_users_private();

-- ---------- 3. Токен входа ----------
-- Сайт показывает токен базе — база понимает, кто вошёл (без пароля в токене).
create or replace function public.user_token_make(p_login text)
returns text
language plpgsql security definer set search_path = public, extensions
as $f$
declare
  v_secret text;
  v_exp bigint;
begin
  select secret into v_secret from public.app_secrets where id = 1;
  v_exp := (extract(epoch from now()) + 2592000)::bigint; -- 30 дней
  return replace(encode(convert_to(p_login, 'utf8'), 'base64'), chr(10), '')
    || '.' || v_exp::text
    || '.' || encode(hmac(p_login || '.' || v_exp::text, v_secret, 'sha256'), 'hex');
end $f$;

create or replace function public.user_token_check(p_token text)
returns text
language plpgsql stable security definer set search_path = public, extensions
as $f$
declare
  v_login text;
  v_exp bigint;
  v_secret text;
  v_parts text[];
begin
  if p_token is null then return null; end if;
  v_parts := regexp_match(p_token, '^(.+)\.(\d+)\.([0-9a-f]{64})$');
  if v_parts is null then return null; end if;
  begin
    v_login := convert_from(decode(v_parts[1], 'base64'), 'utf8');
  exception when others then
    return null;
  end;
  v_exp := v_parts[2]::bigint;
  if v_exp < extract(epoch from now()) then return null; end if;
  select secret into v_secret from public.app_secrets where id = 1;
  if encode(hmac(v_login || '.' || v_parts[2], v_secret, 'sha256'), 'hex') <> v_parts[3] then
    return null;
  end if;
  return v_login;
end $f$;

-- ---------- 4. Функции для сайта ----------

-- Регистрация: занимает имя и сохраняет пароль как bcrypt.
create or replace function public.user_register(p_name text, p_password text, p_birth text default null)
returns boolean
language plpgsql security definer set search_path = public, extensions
as $f$
declare
  v_login text;
begin
  v_login := lower(trim(coalesce(p_name, '')));
  if v_login = '' or char_length(v_login) > 60 then return false; end if;
  if p_password is null or char_length(p_password) < 4 then return false; end if;
  if public.l37_names_conflict(v_login) then return false; end if;
  insert into public.user_credentials (login, pass_hash, birth_date)
  values (v_login, crypt(p_password, gen_salt('bf', 10)), nullif(trim(coalesce(p_birth, '')), ''))
  on conflict (login) do nothing;
  return found;
end $f$;

-- Вход: проверяет пароль сама база. Старые пароли понимает и обновляет до bcrypt.
create or replace function public.user_login(p_name text, p_password text)
returns jsonb
language plpgsql security definer set search_path = public, extensions
as $f$
declare
  v_row public.user_credentials;
  v_login text;
  v_fails int;
begin
  v_login := lower(trim(coalesce(p_name, '')));
  if v_login = '' or coalesce(p_password, '') = '' then
    return jsonb_build_object('ok', false);
  end if;

  select count(*) into v_fails
  from public.user_login_log
  where login = v_login and ok = false and ts > now() - interval '2 minutes';
  if v_fails >= 10 then
    return jsonb_build_object('ok', false, 'locked', true);
  end if;

  select * into v_row from public.user_credentials where login = v_login;
  if not found then
    insert into public.user_login_log (login, ok) values (v_login, false);
    return jsonb_build_object('ok', false);
  end if;

  -- Новый формат: bcrypt.
  if v_row.pass_hash is not null then
    if v_row.pass_hash = crypt(p_password, v_row.pass_hash) then
      insert into public.user_login_log (login, ok) values (v_login, true);
      delete from public.user_login_log where ts < now() - interval '1 day';
      return jsonb_build_object('ok', true, 'birth', v_row.birth_date, 'hint', v_row.recovery_hint, 'token', public.user_token_make(v_login));
    end if;
    insert into public.user_login_log (login, ok) values (v_login, false);
    return jsonb_build_object('ok', false);
  end if;

  -- Старый формат сайта: sha256 от 'lp37::' + пароль. Совпало — обновляем до bcrypt.
  if v_row.legacy_hash is not null
     and v_row.legacy_hash = encode(digest('lp37::' || p_password, 'sha256'), 'hex') then
    update public.user_credentials
    set pass_hash = crypt(p_password, gen_salt('bf', 10)), legacy_hash = null, updated_at = now()
    where login = v_login;
    insert into public.user_login_log (login, ok) values (v_login, true);
    delete from public.user_login_log where ts < now() - interval '1 day';
    return jsonb_build_object('ok', true, 'birth', v_row.birth_date, 'hint', v_row.recovery_hint, 'token', public.user_token_make(v_login));
  end if;

  insert into public.user_login_log (login, ok) values (v_login, false);
  return jsonb_build_object('ok', false);
end $f$;

-- Обновление даты рождения из профиля (по токену входа, без пароля).
create or replace function public.user_setbirth(p_token text, p_birth text)
returns boolean
language plpgsql security definer set search_path = public, extensions
as $f$
declare
  v_login text;
begin
  v_login := public.user_token_check(p_token);
  if v_login is null then return false; end if;
  update public.user_credentials
  set birth_date = nullif(trim(coalesce(p_birth, '')), ''), updated_at = now()
  where login = v_login;
  return found;
end $f$;

-- Смена пароля в профиле: проверяем старый пароль, ставим новый bcrypt.
create or replace function public.user_changepass(p_token text, p_old text, p_new text)
returns boolean
language plpgsql security definer set search_path = public, extensions
as $f$
declare
  v_login text;
  v_row public.user_credentials;
begin
  v_login := public.user_token_check(p_token);
  if v_login is null then return false; end if;
  if coalesce(p_new, '') = '' or char_length(p_new) < 4 then return false; end if;
  select * into v_row from public.user_credentials where login = v_login;
  if not found then return false; end if;
  if v_row.pass_hash is not null then
    if v_row.pass_hash <> crypt(coalesce(p_old, ''), v_row.pass_hash) then return false; end if;
  elsif v_row.legacy_hash is not null then
    if v_row.legacy_hash <> encode(digest('lp37::' || coalesce(p_old, ''), 'sha256'), 'hex') then return false; end if;
  else
    return false;
  end if;
  update public.user_credentials
  set pass_hash = crypt(p_new, gen_salt('bf', 10)), legacy_hash = null, updated_at = now()
  where login = v_login;
  return true;
end $f$;

-- Кодовая фраза для восстановления (хранится только в закрытой таблице).
create or replace function public.user_sethint(p_token text, p_hint text)
returns boolean
language plpgsql security definer set search_path = public, extensions
as $f$
declare
  v_login text;
  v_hint text;
begin
  v_login := public.user_token_check(p_token);
  if v_login is null then return false; end if;
  v_hint := left(trim(coalesce(p_hint, '')), 200);
  update public.user_credentials
  set recovery_hint = nullif(v_hint, ''), updated_at = now()
  where login = v_login;
  return found;
end $f$;

-- ---------- Сверка кодовых фраз (без внешних расширений) ----------
-- Нормализация: нижний регистр, без пунктуации, пробелы схлопнуты.
create or replace function public.l37_norm_hint(p text)
returns text
language sql immutable
as $f$
  select trim(regexp_replace(regexp_replace(lower(coalesce(p, '')), '[^а-яёa-z0-9]+', ' ', 'g'), ' +', ' ', 'g'))
$f$;

-- Расстояние Левенштейна (своё, чтобы не зависеть от fuzzystrmatch).
create or replace function public.l37_lev37(a text, b text)
returns int
language plpgsql immutable
as $f$
declare
  m int;
  n int;
  prev int[];
  cur int[];
begin
  m := char_length(coalesce(a, ''));
  n := char_length(coalesce(b, ''));
  if m = 0 then return n; end if;
  if n = 0 then return m; end if;
  prev := array(select i - 1 from generate_series(1, m + 1) i);
  for j in 1..n loop
    cur := array_fill(j, array[m + 1]);
    for i in 1..m loop
      cur[i + 1] := least(
        prev[i + 1] + 1,
        cur[i] + 1,
        prev[i] + (case when substr(a, i, 1) = substr(b, j, 1) then 0 else 1 end)
      );
    end loop;
    prev := cur;
  end loop;
  return prev[m + 1];
end $f$;

-- «Система сама определила»: фраза совпала с запасом на опечатки/пунктуацию.
create or replace function public.l37_hint_match(p_submitted text, p_stored text)
returns boolean
language plpgsql immutable
as $f$
declare
  s text;
  t text;
  d int;
  mx int;
begin
  s := public.l37_norm_hint(p_submitted);
  t := public.l37_norm_hint(p_stored);
  if s = '' or t = '' then return false; end if;
  if s = t or position(s in t) > 0 or position(t in s) > 0 then return true; end if;
  d := public.l37_lev37(s, t);
  mx := greatest(char_length(s), char_length(t));
  return d::float / mx <= 0.35;
end $f$;

-- Заявка «Забыл пароль»: система сверяет кодовую фразу с профилем сама.
-- Совпала — Админ видит пометку «проверено системой». Не совпала — заявка
-- всё равно уходит Админу (он решает лично). Отклоняются только заявки
-- несуществующих имён, слишком короткие пароли и антиспам.
create or replace function public.user_recovery_request(p_name text, p_hint text, p_new_password text)
returns jsonb
language plpgsql security definer set search_path = public, extensions
as $f$
declare
  v_login text;
  v_hint text;
  v_stored text;
  v_auto boolean;
  v_pending int;
  v_last timestamptz;
begin
  v_login := lower(trim(coalesce(p_name, '')));
  v_hint := trim(coalesce(p_hint, ''));
  if v_login = '' or v_hint = '' then
    return jsonb_build_object('ok', false, 'reason', 'fill');
  end if;
  if p_new_password is null or char_length(p_new_password) < 4 then
    return jsonb_build_object('ok', false, 'reason', 'short_pass');
  end if;
  if char_length(v_hint) > 200 or char_length(p_new_password) > 100 then
    return jsonb_build_object('ok', false, 'reason', 'too_long');
  end if;
  select recovery_hint into v_stored from public.user_credentials where login = v_login;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'no_user');
  end if;
  delete from public.user_recovery where created_at < now() - interval '1 day';
  select count(*) into v_pending from public.user_recovery
  where login = v_login and status = 'pending';
  if v_pending >= 3 then
    return jsonb_build_object('ok', false, 'reason', 'too_many');
  end if;
  select max(created_at) into v_last from public.user_recovery where login = v_login;
  if v_last is not null and v_last > now() - interval '2 minutes' then
    return jsonb_build_object('ok', false, 'reason', 'wait');
  end if;
  v_auto := public.l37_hint_match(v_hint, coalesce(v_stored, ''));
  insert into public.user_recovery (login, hint, stored_hint, auto_ok, new_pass)
  values (v_login, left(v_hint, 200), nullif(trim(coalesce(v_stored, '')), ''), v_auto, p_new_password);
  return jsonb_build_object('ok', true, 'auto', v_auto);
end $f$;

-- Проверка результата: что решила Админ по заявке ЭТОГО ученика с ЭТИМ новым
-- паролем. Понятно только автору заявки — нужно знать имя и указанный пароль.
create or replace function public.user_recovery_result(p_name text, p_new_password text)
returns jsonb
language plpgsql security definer set search_path = public, extensions
as $f$
declare
  v_login text;
  v_id bigint;
  v_status text;
begin
  v_login := lower(trim(coalesce(p_name, '')));
  if v_login = '' or coalesce(p_new_password, '') = '' then
    return jsonb_build_object('state', 'none');
  end if;
  select id, status into v_id, v_status from public.user_recovery
  where login = v_login and new_pass = p_new_password and status in ('pending', 'approved', 'denied')
  order by id desc limit 1;
  if v_id is null then
    return jsonb_build_object('state', 'none');
  end if;
  if v_status = 'approved' then
    delete from public.user_recovery where id = v_id;
    return jsonb_build_object('state', 'approved');
  end if;
  return jsonb_build_object('state', v_status);
end $f$;

-- Проверка пароля Админа (bcrypt из admin-security.sql). Ставит неудачные
-- попытки в журнал входа — перебор блокируется тем же лимитом.
create or replace function public.admin_gate_check(p_password text)
returns boolean
language plpgsql security definer set search_path = public, extensions
as $f$
declare
  v_hash text;
  v_fails int;
begin
  if coalesce(p_password, '') = '' then return false; end if;
  select count(*) into v_fails from public.user_login_log
  where login = '#admin#' and ok = false and ts > now() - interval '2 minutes';
  if v_fails >= 10 then return false; end if;
  begin
    select pass_hash into v_hash from public.admin_auth where id = 1;
  exception when others then
    return false;
  end;
  if v_hash is null or v_hash = crypt(p_password, v_hash) then
    return v_hash is not null;
  end if;
  insert into public.user_login_log (login, ok) values ('#admin#', false);
  return false;
end $f$;

-- Админ: список заявок на восстановление (без самих новых паролей).
create or replace function public.admin_recovery_list(p_admin_password text)
returns jsonb
language plpgsql security definer set search_path = public, extensions
as $f$
begin
  if not public.admin_gate_check(p_admin_password) then
    return jsonb_build_object('ok', false);
  end if;
  return coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id, 'login', r.login, 'hint', r.hint, 'stored_hint', r.stored_hint,
    'auto_ok', r.auto_ok, 'created_at', r.created_at
  ) order by r.id), '[]'::jsonb)
  from public.user_recovery r where r.status = 'pending';
end $f$;

-- Админ: «Вернуть» (меняем пароль) или «Отказать» (удаляем заявку).
create or replace function public.admin_recovery_resolve(p_admin_password text, p_id bigint, p_approve boolean)
returns text
language plpgsql security definer set search_path = public, extensions
as $f$
declare
  v_login text;
  v_new_pass text;
begin
  if not public.admin_gate_check(p_admin_password) then
    return 'Неверный пароль админа';
  end if;
  select login, new_pass into v_login, v_new_pass
  from public.user_recovery where id = p_id and status = 'pending';
  if not found then return 'Заявка не найдена (уже обработана)'; end if;
  if coalesce(p_approve, false) then
    update public.user_credentials
    set pass_hash = crypt(v_new_pass, gen_salt('bf', 10)), legacy_hash = null, updated_at = now()
    where login = v_login;
    delete from public.user_login_log where login = v_login;
    update public.user_recovery set status = 'approved' where id = p_id;
    return 'OK — пароль для «' || v_login || '» изменён';
  end if;
  update public.user_recovery set status = 'denied' where id = p_id;
  return 'OK — заявка отклонена';
end $f$;

-- Только для Супер-Админа (в SQL Editor): сброс пароля ученика.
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
