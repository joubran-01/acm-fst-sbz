-- ============================================================================
-- ACM FST-SBZ — Espace membre : schéma, sécurité (RLS) et logique métier
-- À exécuter dans Supabase → SQL Editor (en une seule fois, rôle postgres).
-- ============================================================================

create extension if not exists pgcrypto;

-- ---------- ENUMS ----------
do $$ begin create type public.app_role as enum ('technicien','admin_bureau','bureau','assistant','membre_actif'); exception when duplicate_object then null; end $$;
do $$ begin create type public.member_status as enum ('active','archived'); exception when duplicate_object then null; end $$;
do $$ begin create type public.mission_status as enum ('todo','in_progress','done'); exception when duplicate_object then null; end $$;
do $$ begin create type public.mission_priority as enum ('low','medium','high'); exception when duplicate_object then null; end $$;
do $$ begin create type public.application_status as enum ('new','forwarded_to_rh','in_review','accepted','rejected'); exception when duplicate_object then null; end $$;

-- ---------- POSTS : liste exacte des postes proposés au Sign Up ----------
create table if not exists public.posts (
  id text primary key,
  label text not null,
  category text not null, -- 'bureau' | 'assistant_bureau' | 'tech' | 'membre_actif'
  role public.app_role not null,
  pole text,
  is_unique boolean not null default false,
  is_active boolean not null default true,
  sort_order int not null default 100
);

insert into public.posts (id,label,category,role,pole,is_unique,sort_order) values
  -- 9 membres du bureau (aucun assistant pour Président / VP / Secrétaire général)
  ('president','Président','bureau','admin_bureau','direction',true,10),
  ('vice_president','Vice-président','bureau','admin_bureau','direction',true,20),
  ('secretaire_general','Secrétaire général','bureau','admin_bureau','direction',true,30),
  ('responsable_rh','Responsable RH','bureau','bureau','rh',true,40),
  ('responsable_finance','Responsable financière','bureau','bureau','finance',true,50),
  ('responsable_media','Responsable Média','bureau','bureau','media',true,60),
  ('responsable_event','Responsable événementiel','bureau','bureau','event',true,70),
  ('responsable_marketing','Responsable Marketing','bureau','bureau','marketing',true,80),
  ('chef_collaboration','Chef collaboration','bureau','bureau','collaboration',true,90),
  -- Assistants des membres bureau (5) + assistant du technicien
  ('assistant_rh','Assistant RH','assistant_bureau','assistant','rh',false,110),
  ('assistant_collaboration','Assistant collaboration','assistant_bureau','assistant','collaboration',false,120),
  ('assistant_finance','Assistant financière','assistant_bureau','assistant','finance',false,130),
  ('assistant_media','Assistant Média','assistant_bureau','assistant','media',false,140),
  ('assistant_marketing','Assistant Marketing','assistant_bureau','assistant','marketing',false,150),
  -- Technicien du club + son assistant
  ('technicien','Technicien du club','tech','technicien','tech',true,160),
  ('assistant_technicien','Assistant technicien','tech','assistant','tech',false,170),
  -- Membres actifs
  ('membre_actif_rh','Membre actif RH','membre_actif','membre_actif','rh',false,210),
  ('membre_actif_event','Membre actif Event','membre_actif','membre_actif','event',false,220),
  ('membre_actif_media','Membre actif Média','membre_actif','membre_actif','media',false,230)
on conflict (id) do update set
  label=excluded.label, category=excluded.category, role=excluded.role,
  pole=excluded.pole, is_unique=excluded.is_unique, sort_order=excluded.sort_order;

-- ---------- PROFILES (1 compte = 1 profil) ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  first_name text not null,
  last_name text not null,
  full_name text generated always as (trim(first_name || ' ' || last_name)) stored,
  email text not null,
  phone text,
  post_id text not null references public.posts(id),
  role public.app_role not null,
  pole text,
  status public.member_status not null default 'active',
  avatar_url text,
  bio text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists profiles_post_idx on public.profiles(post_id);
create index if not exists profiles_role_idx on public.profiles(role);
create index if not exists profiles_status_idx on public.profiles(status);

-- Garantie PHYSIQUE d'unicité : une seule ligne par poste unique, contrainte PRIMARY KEY.
-- Même une insertion directe (service_role) ne peut pas attribuer deux fois le même poste.
create table if not exists public.claimed_posts (
  post_id text primary key references public.posts(id),
  profile_id uuid not null unique references public.profiles(id) on delete cascade,
  claimed_at timestamptz not null default now()
);

-- ---------- TEAM LINKS : rattache un assistant à un membre du bureau / technicien ----------
create table if not exists public.team_links (
  id uuid primary key default gen_random_uuid(),
  manager_id uuid not null references public.profiles(id) on delete cascade,
  assistant_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (manager_id, assistant_id),
  check (manager_id <> assistant_id)
);
create index if not exists team_links_manager_idx on public.team_links(manager_id);
create index if not exists team_links_assistant_idx on public.team_links(assistant_id);

-- ---------- APPLICATIONS : inscriptions du formulaire "Join us" ----------
create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text not null,
  phone text,
  field_of_study text,
  experience text,
  motivation text,
  status public.application_status not null default 'new',
  internal_notes text,
  forwarded_to_rh_at timestamptz,
  forwarded_by uuid references public.profiles(id),
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists applications_status_idx on public.applications(status);
create index if not exists applications_created_idx on public.applications(created_at desc);

-- ---------- MISSIONS ----------
create table if not exists public.missions (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  scope_manager_id uuid references public.profiles(id) on delete set null, -- NULL = portée club
  assigned_to uuid references public.profiles(id) on delete set null,
  created_by uuid not null references public.profiles(id) on delete cascade,
  status public.mission_status not null default 'todo',
  priority public.mission_priority not null default 'medium',
  due_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists missions_assigned_idx on public.missions(assigned_to);
create index if not exists missions_scope_idx on public.missions(scope_manager_id);
create index if not exists missions_created_idx on public.missions(created_by);

create table if not exists public.mission_comments (
  id uuid primary key default gen_random_uuid(),
  mission_id uuid not null references public.missions(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists mission_comments_mission_idx on public.mission_comments(mission_id);

-- ---------- FORUMS : 1 général + 1 privé par membre du bureau (et le technicien) ----------
create table if not exists public.forums (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  kind text not null check (kind in ('general','bureau')),
  owner_id uuid references public.profiles(id) on delete cascade, -- NULL pour 'general'
  created_at timestamptz not null default now()
);
insert into public.forums (slug,name,kind,owner_id) values ('general','Forum général — tous les membres','general',null)
on conflict (slug) do nothing;

create table if not exists public.forum_messages (
  id uuid primary key default gen_random_uuid(),
  forum_id uuid not null references public.forums(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists forum_messages_forum_idx on public.forum_messages(forum_id, created_at);

-- ---------- SITE CONTENT : tout le contenu modifiable de index.html (technicien) ----------
create table if not exists public.site_content (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now()
);

-- ---------- ACTIVITY LOG ----------
create table if not exists public.activity_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity text,
  entity_id text,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists activity_log_created_idx on public.activity_log(created_at desc);

-- ============================================================================
-- FONCTIONS DE SÉCURITÉ (SECURITY DEFINER = pas de récursion RLS)
-- ============================================================================
create or replace function public.is_technicien()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p
    where p.id = auth.uid() and p.role='technicien' and p.status='active');
$$;

create or replace function public.is_admin_bureau()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p
    where p.id = auth.uid() and p.role='admin_bureau' and p.status='active');
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_technicien() or public.is_admin_bureau();
$$;

create or replace function public.is_rh_manager()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p
    where p.id = auth.uid() and p.post_id='responsable_rh' and p.status='active');
$$;

create or replace function public.is_assistant_of(target_manager uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.team_links l
    join public.profiles p on p.id = l.manager_id
    where l.assistant_id = auth.uid() and l.manager_id = target_manager and p.status='active');
$$;

create or replace function public.can_manage_member(target_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_technicien()
      or target_id = auth.uid()
      or exists (select 1 from public.team_links where manager_id = auth.uid() and assistant_id = target_id);
$$;

-- ============================================================================
-- TRIGGERS : création du profil + forum privé automatiquement
-- ============================================================================
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_post public.posts%rowtype;
  v_first_name text;
  v_last_name text;
  v_phone text;
  v_taken boolean;
begin
  select * into v_post from public.posts
  where id = (new.raw_user_meta_data->>'post_id') and is_active = true;
  if not found then raise exception 'Poste invalide'; end if;

  v_first_name := coalesce(nullif(trim(new.raw_user_meta_data->>'first_name'),''), 'Membre');
  v_last_name  := coalesce(nullif(trim(new.raw_user_meta_data->>'last_name'),''), 'ACM');
  v_phone := nullif(trim(new.raw_user_meta_data->>'phone'),'');

  if v_post.is_unique then
    -- Verrouillage de la ligne du poste : deux inscriptions simultanées sont sérialisées.
    perform 1 from public.posts where id = v_post.id for update;
    select exists(select 1 from public.profiles where post_id = v_post.id and status = 'active') into v_taken;
    if v_taken then raise exception 'Ce poste est déjà occupé'; end if;
  end if;

  insert into public.profiles (id, first_name, last_name, email, phone, post_id, role, status)
  values (
    new.id,
    v_first_name,
    v_last_name,
    coalesce(new.email,''),
    v_phone,
    v_post.id,
    v_post.role,
    'active'
  );

  if v_post.is_unique then
    -- Contrainte PRIMARY KEY : garde-fou absolu contre toute double attribution.
    insert into public.claimed_posts (post_id, profile_id) values (v_post.id, new.id);
  end if;

  -- Forum privé propre à chaque membre du bureau et au technicien
  if v_post.role in ('bureau','admin_bureau','technicien') then
    insert into public.forums (slug, name, kind, owner_id)
    values ('bureau-' || v_post.id, v_post.label || ' — forum privé', 'bureau', new.id)
    on conflict (slug) do nothing;
  end if;

  insert into public.activity_log(actor_id, action, entity, entity_id, meta)
  values (new.id, 'signup', 'profile', new.id::text, jsonb_build_object('post_id', v_post.id));
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at before update on public.profiles
for each row execute procedure public.set_updated_at();
drop trigger if exists set_missions_updated_at on public.missions;
create trigger set_missions_updated_at before update on public.missions
for each row execute procedure public.set_updated_at();

-- ============================================================================
-- RPCs
-- ============================================================================
-- Liste des postes disponibles (les postes uniques occupés disparaissent)
create or replace function public.available_posts()
returns table(id text,label text,category text,role public.app_role,pole text,is_unique boolean,sort_order int)
language sql stable security definer set search_path = public as $$
  select p.id,p.label,p.category,p.role,p.pole,p.is_unique,p.sort_order
  from public.posts p
  where p.is_active = true and (
    p.is_unique = false
    or not exists (select 1 from public.claimed_posts cp where cp.post_id=p.id)
  )
  order by p.sort_order, p.label;
$$;
grant execute on function public.available_posts() to anon, authenticated;

-- Technicien : libère un poste unique (changement de membre / année suivante)
create or replace function public.release_post(target_profile_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_post_id text;
begin
  if not public.is_technicien() then raise exception 'Seul le technicien peut libérer un poste'; end if;
  select post_id into v_post_id from public.profiles where id = target_profile_id;
  if not found then raise exception 'Profil introuvable'; end if;
  update public.profiles set status='archived', updated_at=now() where id=target_profile_id;
  delete from public.claimed_posts where profile_id=target_profile_id;
  delete from public.team_links where manager_id=target_profile_id or assistant_id=target_profile_id;
  insert into public.activity_log(actor_id,action,entity,entity_id,meta)
  values (auth.uid(),'release_post','profile',target_profile_id::text,jsonb_build_object('post_id',v_post_id));
end;
$$;
grant execute on function public.release_post(uuid) to authenticated;

-- Technicien : transmet une inscription à la Responsable RH
create or replace function public.forward_application(app_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_technicien() then raise exception 'Seul le technicien peut transmettre les inscriptions'; end if;
  update public.applications
  set status='forwarded_to_rh', forwarded_to_rh_at=now(), forwarded_by=auth.uid()
  where id=app_id and status='new';
  insert into public.activity_log(actor_id,action,entity,entity_id)
  values (auth.uid(),'forward_to_rh','application',app_id::text);
end;
$$;
grant execute on function public.forward_application(uuid) to authenticated;

-- Soumission publique du formulaire Join us (visible uniquement par le technicien)
create or replace function public.submit_application(
  p_full_name text,p_email text,p_phone text,p_field_of_study text,p_experience text,p_motivation text
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  insert into public.applications (full_name,email,phone,field_of_study,experience,motivation)
  values (trim(p_full_name),trim(p_email),nullif(trim(p_phone),''),nullif(trim(p_field_of_study),''),
          nullif(trim(p_experience),''),nullif(trim(p_motivation),''))
  returning id into v_id;
  return v_id;
end;
$$;
grant execute on function public.submit_application(text,text,text,text,text,text) to anon, authenticated;

-- ============================================================================
-- GRANTS (droits PostgreSQL de base — la RLS filtre ensuite chaque ligne)
-- Indispensable : sans ces GRANT, on obtient "permission denied for table profiles"
-- ============================================================================
grant usage on schema public to anon, authenticated;

grant select on public.posts, public.claimed_posts, public.site_content to anon;

grant select, insert, update, delete on
  public.posts, public.profiles, public.team_links, public.applications,
  public.missions, public.mission_comments, public.forums, public.forum_messages,
  public.site_content, public.activity_log
to authenticated;

-- claimed_posts : lecture seule pour les clients, écriture réservée aux fonctions SECURITY DEFINER
revoke insert, update, delete on public.claimed_posts from anon, authenticated;
grant select on public.claimed_posts to authenticated;

grant execute on function
  public.is_technicien(), public.is_admin_bureau(), public.is_admin(),
  public.is_rh_manager(), public.is_assistant_of(uuid), public.can_manage_member(uuid)
to anon, authenticated;

alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant select on tables to anon;

-- ============================================================================
-- ROW LEVEL SECURITY
-- ============================================================================
alter table public.posts enable row level security;
alter table public.claimed_posts enable row level security;
alter table public.profiles enable row level security;
alter table public.team_links enable row level security;
alter table public.applications enable row level security;
alter table public.missions enable row level security;
alter table public.mission_comments enable row level security;
alter table public.forums enable row level security;
alter table public.forum_messages enable row level security;
alter table public.site_content enable row level security;
alter table public.activity_log enable row level security;

-- POSTS
drop policy if exists posts_read on public.posts;
create policy posts_read on public.posts for select using (true);
drop policy if exists posts_write on public.posts;
create policy posts_write on public.posts for all to authenticated
using (public.is_technicien()) with check (public.is_technicien());

-- CLAIMED POSTS : lecture publique, aucune écriture directe (réservée aux fonctions SECURITY DEFINER)
drop policy if exists claimed_posts_read on public.claimed_posts;
create policy claimed_posts_read on public.claimed_posts for select using (true);

-- PROFILES : actifs visibles par les membres ; archivés uniquement par le technicien / soi-même
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated
using (status='active' or public.is_technicien() or id=auth.uid());
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
using (id=auth.uid() and status='active')
with check (id=auth.uid() and status='active' and role=(select role from public.profiles where id=auth.uid()));

-- TEAM LINKS : visibles par tous les membres ; modifiables par le manager concerné ou le technicien
drop policy if exists team_links_read on public.team_links;
create policy team_links_read on public.team_links for select to authenticated using (true);
drop policy if exists team_links_write on public.team_links;
create policy team_links_write on public.team_links for all to authenticated
using (public.is_technicien() or manager_id=auth.uid())
with check (public.is_technicien() or manager_id=auth.uid());

-- APPLICATIONS : technicien voit tout ; RH voit uniquement celles transmises ; public peut soumettre (RPC)
drop policy if exists applications_insert on public.applications;
create policy applications_insert on public.applications for insert to anon, authenticated with check (true);
drop policy if exists applications_select on public.applications;
create policy applications_select on public.applications for select to authenticated
using (public.is_technicien() or (public.is_rh_manager() and status <> 'new'));
drop policy if exists applications_update on public.applications;
create policy applications_update on public.applications for update to authenticated
using (public.is_rh_manager() and status <> 'new' and status not in ('accepted','rejected'))
with check (public.is_rh_manager() and status <> 'new');
drop policy if exists applications_delete on public.applications;
create policy applications_delete on public.applications for delete to authenticated
using (public.is_technicien());

-- MISSIONS : club (scope NULL) visible par tous ; scope manager visible par manager + ses assistants + technicien
drop policy if exists missions_select on public.missions;
create policy missions_select on public.missions for select to authenticated
using (
  public.is_technicien()
  or scope_manager_id is null
  or scope_manager_id = auth.uid()
  or created_by = auth.uid()
  or assigned_to = auth.uid()
  or public.is_assistant_of(scope_manager_id)
);
drop policy if exists missions_insert on public.missions;
create policy missions_insert on public.missions for insert to authenticated
with check (
  created_by = auth.uid()
  and (
    public.is_technicien()
    or public.is_admin_bureau()
    or (scope_manager_id = auth.uid() and (select role from public.profiles where id=auth.uid()) in ('bureau','technicien'))
    or assigned_to = auth.uid()
  )
);
drop policy if exists missions_update on public.missions;
create policy missions_update on public.missions for update to authenticated
using (
  public.is_technicien()
  or created_by = auth.uid()
  or assigned_to = auth.uid()
  or (scope_manager_id = auth.uid() and (select role from public.profiles where id=auth.uid()) in ('bureau','admin_bureau','technicien'))
)
with check (
  public.is_technicien()
  or created_by = auth.uid()
  or assigned_to = auth.uid()
  or (scope_manager_id = auth.uid() and (select role from public.profiles where id=auth.uid()) in ('bureau','admin_bureau','technicien'))
);
drop policy if exists missions_delete on public.missions;
create policy missions_delete on public.missions for delete to authenticated
using (public.is_technicien() or created_by = auth.uid());

-- MISSION COMMENTS
drop policy if exists mission_comments_select on public.mission_comments;
create policy mission_comments_select on public.mission_comments for select to authenticated
using (exists (select 1 from public.missions m where m.id=mission_id));
drop policy if exists mission_comments_insert on public.mission_comments;
create policy mission_comments_insert on public.mission_comments for insert to authenticated
with check (author_id=auth.uid() and exists (select 1 from public.missions m where m.id=mission_id));
drop policy if exists mission_comments_delete on public.mission_comments;
create policy mission_comments_delete on public.mission_comments for delete to authenticated
using (author_id=auth.uid() or public.is_technicien());

-- FORUMS : général = tous ; privé = propriétaire + assistants rattachés + technicien
drop policy if exists forums_select on public.forums;
create policy forums_select on public.forums for select to authenticated
using (
  kind='general'
  or owner_id = auth.uid()
  or public.is_technicien()
  or (owner_id is not null and public.is_assistant_of(owner_id))
);

-- FORUM MESSAGES
drop policy if exists forum_messages_select on public.forum_messages;
create policy forum_messages_select on public.forum_messages for select to authenticated
using (exists (select 1 from public.forums f where f.id=forum_id));
drop policy if exists forum_messages_insert on public.forum_messages;
create policy forum_messages_insert on public.forum_messages for insert to authenticated
with check (author_id=auth.uid() and exists (select 1 from public.forums f where f.id=forum_id));
drop policy if exists forum_messages_delete on public.forum_messages;
create policy forum_messages_delete on public.forum_messages for delete to authenticated
using (author_id=auth.uid() or public.is_technicien());

-- SITE CONTENT : lecture publique, écriture technicien uniquement
drop policy if exists site_content_read on public.site_content;
create policy site_content_read on public.site_content for select using (true);
drop policy if exists site_content_write on public.site_content;
create policy site_content_write on public.site_content for all to authenticated
using (public.is_technicien()) with check (public.is_technicien());

-- ACTIVITY LOG
drop policy if exists activity_log_read on public.activity_log;
create policy activity_log_read on public.activity_log for select to authenticated
using (public.is_technicien() or actor_id=auth.uid() or public.is_admin_bureau());
drop policy if exists activity_log_insert on public.activity_log;
create policy activity_log_insert on public.activity_log for insert to authenticated
with check (actor_id=auth.uid());

-- ============================================================================
-- STORAGE : bucket public 'avatars' (photos de profil)
-- ============================================================================
insert into storage.buckets (id, name, public) values ('avatars','avatars',true)
on conflict (id) do nothing;

drop policy if exists avatar_public_read on storage.objects;
create policy avatar_public_read on storage.objects for select
using (bucket_id = 'avatars');

drop policy if exists avatar_insert_own on storage.objects;
create policy avatar_insert_own on storage.objects for insert to authenticated
with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists avatar_update_own on storage.objects;
create policy avatar_update_own on storage.objects for update to authenticated
using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists avatar_delete_own on storage.objects;
create policy avatar_delete_own on storage.objects for delete to authenticated
using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
