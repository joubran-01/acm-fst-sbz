-- ============================================================================
-- ACM FST-SBZ — Correction rapide de "permission denied for table profiles"
-- À exécuter dans Supabase → SQL Editor (rôle postgres).
-- ============================================================================

grant usage on schema public to anon, authenticated;

grant select on public.posts, public.claimed_posts, public.site_content to anon;

grant select, insert, update, delete on
  public.posts, public.profiles, public.team_links, public.applications,
  public.missions, public.mission_comments, public.forums, public.forum_messages,
  public.site_content, public.activity_log
to authenticated;

revoke insert, update, delete on public.claimed_posts from anon, authenticated;
grant select on public.claimed_posts to authenticated;

grant execute on function
  public.is_technicien(), public.is_admin_bureau(), public.is_admin(),
  public.is_rh_manager(), public.is_assistant_of(uuid), public.can_manage_member(uuid)
to anon, authenticated;

alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant select on tables to anon;
