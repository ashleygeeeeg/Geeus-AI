create table if not exists app_secrets (
  name text primary key,
  value text not null,
  created_at timestamptz not null default now()
);

create table if not exists users (
  id text primary key,
  email text not null unique,
  password_hash text not null,
  name text,
  created_at text not null,
  build_count integer not null default 0,
  has_free_build boolean not null default true
);

create table if not exists builds (
  id text primary key,
  user_id text not null references users(id),
  name text not null,
  description text not null default '',
  status text not null,
  is_free boolean not null,
  payment_status text not null,
  price numeric not null,
  created_at text not null,
  updated_at text not null
);

create table if not exists payments (
  id text primary key,
  build_id text not null,
  user_id text not null,
  amount numeric not null,
  currency text not null,
  status text not null,
  provider text not null,
  created_at text not null
);

create table if not exists chat_history (
  id bigserial primary key,
  session_id text not null,
  user_id text not null,
  role text not null,
  content text not null,
  created_at text not null
);

create table if not exists showcase (
  id text primary key,
  mobile_image text not null,
  laptop_image text not null,
  "order" integer not null default 0
);

create table if not exists features (
  id text primary key,
  icon text not null,
  title text not null,
  description text not null,
  mockup_type text not null,
  "order" integer not null default 0
);

create table if not exists stats (
  id integer primary key default 1,
  users_count text not null,
  description text not null
);

create table if not exists waitlist (
  id text primary key,
  email text not null unique,
  name text,
  created_at text not null
);

create index if not exists builds_user_id_idx on builds(user_id);
create index if not exists chat_history_session_idx on chat_history(session_id, user_id);

insert into showcase (id, mobile_image, laptop_image, "order")
values
  ('showcase-1', 'https://assets.emergent.sh/assets/showcase/Mob1.webp', 'https://assets.emergent.sh/assets/showcase/Laptop1.webp', 1),
  ('showcase-2', 'https://assets.emergent.sh/assets/showcase/Mob2.webp', 'https://assets.emergent.sh/assets/showcase/Laptop2.webp', 2),
  ('showcase-3', 'https://assets.emergent.sh/assets/showcase/Mob3.webp', 'https://assets.emergent.sh/assets/showcase/Laptop3.webp', 3),
  ('showcase-4', 'https://assets.emergent.sh/assets/showcase/Mob4.webp', 'https://assets.emergent.sh/assets/showcase/Laptop4.webp', 4)
on conflict (id) do nothing;

insert into features (id, icon, title, description, mockup_type, "order")
values
  ('feature-1', 'monitor-smartphone', 'Build websites and mobile apps', 'Transform your ideas into fully functional websites and mobile apps.', 'library', 1),
  ('feature-2', 'bot', 'Build custom agents', 'Create intelligent AI agents that automate tasks.', 'agent', 2),
  ('feature-3', 'link', 'Build powerful integrations', 'Connect your apps to thousands of services and APIs.', 'integration', 3)
on conflict (id) do nothing;

insert into stats (id, users_count, description)
values (1, '3M+', 'users worldwide building & launching real applications in minutes.')
on conflict (id) do nothing;
