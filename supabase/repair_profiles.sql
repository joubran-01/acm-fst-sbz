-- ============================================================================
-- ACM FST-SBZ — Réparation des comptes créés sans profil ("Profil introuvable")
-- À exécuter dans Supabase → SQL Editor après schema.sql. Sans danger, idempotent.
-- ============================================================================

-- 1) Crée un profil pour tout compte Auth qui n'en a pas encore,
--    en reprenant le poste choisi lors du Sign Up (raw_user_meta_data).
insert into public.profiles (id, first_name, last_name, email, phone, post_id, role, status)
select
  u.id,
  coalesce(nullif(trim(u.raw_user_meta_data->>'first_name'),''), 'Membre'),
  coalesce(nullif(trim(u.raw_user_meta_data->>'last_name'),''), 'ACM'),
  coalesce(u.email,''),
  nullif(trim(u.raw_user_meta_data->>'phone'),''),
  coalesce(nullif(u.raw_user_meta_data->>'post_id',''), 'membre_actif_rh'),
  p.role,
  'active'
from auth.users u
join public.posts p on p.id = coalesce(nullif(u.raw_user_meta_data->>'post_id',''), 'membre_actif_rh')
where not exists (select 1 from public.profiles pr where pr.id = u.id)
on conflict (id) do nothing;

-- 2) Réserve les postes uniques correspondants (garantie d'unicité)
insert into public.claimed_posts (post_id, profile_id)
select pr.post_id, pr.id
from public.profiles pr
join public.posts p on p.id = pr.post_id
where p.is_unique = true and pr.status = 'active'
on conflict (post_id) do nothing;

-- 3) Crée les forums privés manquants des membres du bureau / technicien
insert into public.forums (slug, name, kind, owner_id)
select 'bureau-' || pr.post_id, p.label || ' — forum privé', 'bureau', pr.id
from public.profiles pr
join public.posts p on p.id = pr.post_id
where pr.role in ('bureau','admin_bureau','technicien') and pr.status = 'active'
on conflict (slug) do nothing;

-- 4) Journal d'activité manquant
insert into public.activity_log (actor_id, action, entity, entity_id, meta)
select pr.id, 'signup', 'profile', pr.id::text, jsonb_build_object('post_id', pr.post_id)
from public.profiles pr
where not exists (
  select 1 from public.activity_log a where a.actor_id = pr.id and a.action = 'signup'
)
on conflict do nothing;

-- 5) DIAGNOSTIC : doit afficher has_profile = true pour chaque compte
select
  u.email,
  (pr.id is not null) as has_profile,
  pr.post_id,
  pr.role,
  (u.email_confirmed_at is not null) as email_confirmed
from auth.users u
left join public.profiles pr on pr.id = u.id
order by u.created_at desc;
