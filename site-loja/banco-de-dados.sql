-- BANCO DE DADOS COMPLETO (use em uma loja NOVA: rode este arquivo inteiro uma vez).
-- Já inclui kits por peças e os campos Sobre/Endereço/Horário/Instagram.
-- ETAPA 1 - Banco de dados e regras de acesso (Loja)
-- Rode este script UMA vez no Supabase: menu SQL Editor > New query > colar > Run.
-- Ele cria tabelas, a lista de donos, as regras de segurança e a pasta de fotos.

-- 1) Donos da loja (quem pode alterar categorias, produtos e configurações)
create table if not exists public.owners (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.owners enable row level security;

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.owners where user_id = auth.uid());
$$;

create policy "dono le a propria linha" on public.owners
  for select to authenticated
  using (user_id = auth.uid());

-- 2) Categorias (a ordem na home vem da coluna position)
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  position integer not null default 0,
  is_promo boolean not null default false,
  visible boolean not null default true,
  created_at timestamptz not null default now()
);

-- 3) Produtos
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories(id) on delete cascade,
  name text not null,
  price numeric(10,2) not null,
  old_price numeric(10,2),
  sizes text[] not null default '{}',
  description text,
  image_urls text[] not null default '{}',
  parts jsonb not null default '[]'::jsonb,
  position integer not null default 0,
  visible boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists products_category_idx on public.products(category_id, position);

-- 4) Configurações da loja (uma única linha)
create table if not exists public.site_settings (
  id integer primary key check (id = 1),
  store_name text not null default 'Sua Marca',
  whatsapp text,
  cnpj text,
  logo_url text,
  banner_url text,
  developer_name text,
  developer_whatsapp text,
  about_text text,
  address text,
  hours text,
  instagram text
);
insert into public.site_settings (id) values (1) on conflict (id) do nothing;

-- 5) Regras de segurança: todos LEEM, só o dono ALTERA
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.site_settings enable row level security;

create policy "todos leem categorias visiveis" on public.categories
  for select to anon, authenticated using (visible or public.is_owner());
create policy "dono altera categorias" on public.categories
  for all to authenticated using (public.is_owner()) with check (public.is_owner());

create policy "todos leem produtos visiveis" on public.products
  for select to anon, authenticated using (visible or public.is_owner());
create policy "dono altera produtos" on public.products
  for all to authenticated using (public.is_owner()) with check (public.is_owner());

create policy "todos leem configuracoes" on public.site_settings
  for select to anon, authenticated using (true);
create policy "dono altera configuracoes" on public.site_settings
  for update to authenticated using (public.is_owner()) with check (public.is_owner());

-- 6) Pasta de fotos (publica para leitura; só o dono envia, troca e apaga)
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

create policy "todos veem fotos" on storage.objects
  for select to anon, authenticated using (bucket_id = 'product-images');
create policy "dono gerencia fotos" on storage.objects
  for all to authenticated
  using (bucket_id = 'product-images' and public.is_owner())
  with check (bucket_id = 'product-images' and public.is_owner());

-- 7) DEPOIS de criar o usuário do dono em Authentication > Users,
--    troque o e-mail abaixo pelo e-mail dele e rode SOMENTE esta linha:
-- insert into public.owners (user_id) select id from auth.users where email = 'EMAIL_DO_DONO_AQUI';

-- 8) PEDIDOS (cada pedido enviado pelo cliente fica salvo para o vendedor consultar no painel)
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  customer_name text not null check (char_length(customer_name) between 1 and 80),
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 50),
  total numeric(10,2) not null check (total >= 0),
  status text not null default 'novo' check (status in ('novo','atendido','cancelado')),
  created_at timestamptz not null default now()
);
create index if not exists orders_created_idx on public.orders(created_at desc);
alter table public.orders enable row level security;
create policy "qualquer um cria pedido novo" on public.orders
  for insert to anon, authenticated with check (status = 'novo');
create policy "dono ve pedidos" on public.orders
  for select to authenticated using (public.is_owner());
create policy "dono altera pedidos" on public.orders
  for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "dono apaga pedidos" on public.orders
  for delete to authenticated using (public.is_owner());
