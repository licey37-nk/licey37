-- ============================================================
-- ЗАЩИТА УЧЕНИКОВ — ЧАСТЬ 1 из 3 (таблицы, вход, регистрация)
-- Запусти сначала ЧАСТЬ 1, потом 2, потом 3. Каждую в своём окне New query.
-- ============================================================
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
