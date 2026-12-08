-- ============================================================
-- L37: первый шаг защиты данных (Supabase Dashboard → SQL Editor).
-- Прячет от публичного доступа служебные ключи таблицы site_content.
-- Остальные данные (посты, чат, пользователи) пока открыты anon-ключу,
-- потому что сайт читает их из браузера напрямую — полный запрет
-- сломает портал. Это отдельная будущая задача (бэкенд-слой).
--
-- Запускать целиком. Безопасно повторять (идемпотентно).
-- ============================================================

-- 1. Убедиться, что RLS включён на site_content.
alter table public.site_content enable row level security;

-- 2. Запретить читать хэш админ-пароля (после переезда на воркер
--    он сайту больше не нужен, а злоумышленнику помог бы).
drop policy if exists "l37_hide_admin_hash_read" on public.site_content;
create policy "l37_hide_admin_hash_read"
  on public.site_content
  as restrictive
  for select
  to anon, authenticated
  using (key <> 'admin_pass_hash');

-- 3. Запретить менять/удалять служебную строку с хэшем напрямую из сайта.
drop policy if exists "l37_hide_admin_hash_write" on public.site_content;
create policy "l37_hide_admin_hash_write"
  on public.site_content
  as restrictive
  for update
  to anon, authenticated
  using (key <> 'admin_pass_hash')
  with check (key <> 'admin_pass_hash');

drop policy if exists "l37_hide_admin_hash_delete" on public.site_content;
create policy "l37_hide_admin_hash_delete"
  on public.site_content
  as restrictive
  for delete
  to anon, authenticated
  using (key <> 'admin_pass_hash');

-- 4. Бэкапы содержат полную копию всех данных — читать их из сайта
--    больше не нужно (админка делает снапшот, восстановление — из
--    Супер-Админки с токеном воркера в будущей версии).
drop policy if exists "l37_hide_backups_read" on public.site_content;
create policy "l37_hide_backups_read"
  on public.site_content
  as restrictive
  for select
  to anon
  using (key <> 'admin_backups');

-- 5. Удалить строку с хэшем, если она когда-то попадала в базу.
delete from public.site_content where key = 'admin_pass_hash';

-- ============================================================
-- Проверка (можно выполнить в SQL Editor):
--   select key from public.site_content where key in ('admin_pass_hash','admin_backups');
-- Для anon обе строки должны стать недоступны, для service_role — видны.
-- ============================================================
