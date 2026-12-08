-- ============================================================
-- 🔧 fix-register.sql · user_register говорит точную причину отказа
-- Запускать ЦЕЛИКОМ в Supabase → SQL Editor → Run.
-- (выключи автоперевод страницы, запускай «Run» без доп. кнопок)
-- ============================================================
create or replace function public.user_register(p_name text, p_password text, p_birth text default null)
returns jsonb
language plpgsql security definer set search_path = public, extensions
as $f$
declare
  v_login text;
begin
  v_login := lower(trim(coalesce(p_name, '')));
  if v_login = '' or char_length(v_login) > 60 then
    return jsonb_build_object('ok', false, 'reason', 'bad_input');
  end if;
  if p_password is null or char_length(p_password) < 4 then
    return jsonb_build_object('ok', false, 'reason', 'bad_input');
  end if;
  if public.l37_names_conflict(v_login) then
    return jsonb_build_object('ok', false, 'reason', 'name_conflict');
  end if;
  insert into public.user_credentials (login, pass_hash, birth_date)
  values (v_login, crypt(p_password, gen_salt('bf', 10)), nullif(trim(coalesce(p_birth, '')), ''))
  on conflict (login) do nothing;
  if found then
    return jsonb_build_object('ok', true);
  end if;
  return jsonb_build_object('ok', false, 'reason', 'exists');
exception
  when others then
    return jsonb_build_object('ok', false, 'reason', 'server_error', 'detail', sqlerrm);
end $f$;

grant execute on function public.user_register(text, text, text) to anon, authenticated;
-- ============================================================
-- Готово. Причины: exists — имя уже занято, name_conflict — очень
-- похоже на существующий аккаунт, bad_input — имя/пароль не прошли,
-- server_error — покажет точный текст ошибки в форме регистрации.
-- ============================================================
