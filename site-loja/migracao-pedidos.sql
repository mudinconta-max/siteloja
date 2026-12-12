-- Rode UMA vez no SQL Editor do Supabase da loja que já existe (loja anterior).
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
