-- ============================================================
-- L37: защита админ-пароля и данных — ВЕСЬ запуск в одном скрипте.
--
-- КАК ЗАПУСТИТЬ:
--   1. Supabase Dashboard → SQL Editor → New query.
--   2. Вставь этот файл ЦЕЛИКОМ.
--   3. Найди внизу строку «ШАГ 3» и впиши свой новый пароль
--      между кавычками (минимум 8 символов).
--   4. Нажми Run. Готово — больше нигде ничего менять не нужно.
--
-- Смена пароля в будущем: админ-панель портала → инструменты →
-- «Сменить пароль» (попросит текущий пароль).
--
-- Что делает скрипт:
--   • пароль хранится только как bcrypt-хэш в закрытой таблице,
--     проверяет его сама база (функция admin_login);
--   • перебор пароля блокируется: после 10 неудач за 2 минуты
--     вход не принимается;
--   • бэкапы (admin_backups) и хэш недоступны сайту напрямую;
--   • старый слабый хэш admin_pass_hash удаляется.
-- ============================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------- 1. Уровень доступа к таблице site_content ----------
-- Если RLS ещё не был включён — включаем и добавляем разрешающую
-- политику, повторяющую текущее открытое поведение портала,
-- чтобы ничего не сломать. Затем «restrictive»-политика вырезает
-- из публичного чтения бэкапы.
do $$
begin
  if not (select relrowsecurity from pg_class where oid = 'public.site_content'::regclass) then
    execute 'alter table public.site_content enable row level security';
    execute 'create policy "l37_anon_all" on public.site_content for all to anon, authenticated using (true) with check (true)';
  end if;
end $$;

drop policy if exists "l37_hide_backups_read" on public.site_content;
create policy "l37_hide_backups_read" on public.site_content
  as restrictive for select to anon
  using (key <> 'admin_backups');

-- Старый слабый хэш админ-пароля больше не нужен — удаляем.
delete from public.site_content where key = 'admin_pass_hash';

-- ---------- 2. Закрытая таблица пароля (только для функций) ----------
create table if not exists public.admin_auth (
  id int primary key default 1,
  pass_hash text not null
);
alter table public.admin_auth enable row level security;
-- Политик нет: напрямую (anon/authenticated) таблица невидима,
-- работают только функции ниже (security definer).

-- ---------- 3. Журнал попыток входа (блокировка перебора) ----------
create table if not exists public.admin_login_log (
  ts timestamptz not null default now(),
  ok boolean not null
);
alter table public.admin_login_log enable row level security;

-- ---------- 4. Функции ----------

-- Установка пароля: вызывается один раз из этого скрипта.
create or replace function public.setup_admin_password(p_password text)
returns text
language plpgsql security definer set search_path = public, extensions
as $$
begin
  if p_password is null or length(p_password) < 8 then
    raise exception 'Пароль слишком короткий — минимум 8 символов';
  end if;
  if p_password = 'ЗДЕСЬ_ТВОЙ_НОВЫЙ_ПАРОЛЬ' then
    raise exception 'Впиши свой новый пароль в строку «ШАГ 3» этого скрипта и запусти заново';
  end if;
  insert into public.admin_auth (id, pass_hash)
  values (1, crypt(p_password, gen_salt('bf', 11)))
  on conflict (id) do update set pass_hash = excluded.pass_hash;
  delete from public.admin_login_log;
  return 'OK — пароль сохранён. Запиши его в надёжное место.';
end $$;

-- Проверка пароля: вызывается сайтом при входе в админку.
create or replace function public.admin_login(p_password text)
returns boolean
language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_hash text;
  v_fails int;
begin
  select count(*) into v_fails
  from public.admin_login_log
  where ok = false and ts > now() - interval '2 minutes';
  if v_fails >= 10 then
    insert into public.admin_login_log(ok) values (false);
    return false;
  end if;
  select pass_hash into v_hash from public.admin_auth where id = 1;
  if v_hash is null or p_password is null or crypt(p_password, v_hash) <> v_hash then
    insert into public.admin_login_log(ok) values (false);
    return false;
  end if;
  insert into public.admin_login_log(ok) values (true);
  delete from public.admin_login_log where ts < now() - interval '1 day';
  return true;
end $$;

-- Смена пароля: требует текущий пароль.
create or replace function public.admin_setpass(p_old text, p_new text)
returns boolean
language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_hash text;
  v_fails int;
begin
  select count(*) into v_fails
  from public.admin_login_log
  where ok = false and ts > now() - interval '2 minutes';
  if v_fails >= 10 then
    insert into public.admin_login_log(ok) values (false);
    return false;
  end if;
  select pass_hash into v_hash from public.admin_auth where id = 1;
  if v_hash is null or p_old is null or crypt(p_old, v_hash) <> v_hash then
    insert into public.admin_login_log(ok) values (false);
    return false;
  end if;
  if p_new is null or length(p_new) < 8 then
    raise exception 'Новый пароль слишком короткий — минимум 8 символов';
  end if;
  update public.admin_auth
  set pass_hash = crypt(p_new, gen_salt('bf', 11))
  where id = 1;
  insert into public.admin_login_log(ok) values (true);
  return true;
end $$;

-- Сайт может только проверять пароль и менять его через админку.
grant execute on function public.admin_login(text) to anon, authenticated;
grant execute on function public.admin_setpass(text, text) to anon, authenticated;
revoke execute on function public.setup_admin_password(text) from public, anon, authenticated;

-- ============================================================
--   ШАГ 3 ⬇️  Впили сюда свой новый пароль и нажми Run
-- ============================================================
select public.setup_admin_password('ЗДЕСЬ_ТВОЙ_НОВЫЙ_ПАРОЛЬ');
