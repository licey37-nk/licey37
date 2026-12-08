-- ============================================================
-- ЗАЩИТА УЧЕНИКОВ — ЧАСТЬ 2 из 3 (смена пароля, кодовая фраза, восстановление)
-- Запускать ПОСЛЕ части 1. Своё окно New query.
-- ============================================================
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
