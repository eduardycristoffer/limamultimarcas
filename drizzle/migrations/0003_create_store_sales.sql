create table public.store_sales (
  id uuid primary key default gen_random_uuid(),
  product_slug text not null,
  quantity integer not null default 1 check (quantity between 1 and 20),
  city text not null check (char_length(city) between 2 and 80),
  uf text not null check (char_length(uf) = 2),
  store_slug text,
  sold_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  created_by uuid
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.store_sales TO authenticated;
GRANT ALL ON public.store_sales TO service_role;

alter table public.store_sales enable row level security;

create policy "admins manage store_sales" on public.store_sales
  for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

create index store_sales_sold_at_idx on public.store_sales (sold_at desc);