CREATE TABLE public.visitors (
  id uuid PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  source text,
  referrer text,
  landing_path text,
  last_path text,
  device text,
  utm jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_staff boolean NOT NULL DEFAULT false,
  pageviews integer NOT NULL DEFAULT 0,
  seconds integer NOT NULL DEFAULT 0,
  funnel integer NOT NULL DEFAULT 0,
  name text,
  email text,
  phone text,
  cep text,
  street text,
  number text,
  complement text,
  district text,
  city text,
  uf text,
  product_slug text,
  color text,
  delivery_method text,
  payment_method text,
  checkout_step integer,
  order_number text,
  contacted_at timestamptz,
  contacted_by text
);
CREATE INDEX visitors_last_seen_at_idx ON public.visitors (last_seen_at DESC);
CREATE INDEX visitors_created_at_idx ON public.visitors (created_at DESC);

CREATE TABLE public.visitor_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  visitor_id uuid NOT NULL REFERENCES public.visitors(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  type text NOT NULL,
  path text,
  label text
);
CREATE INDEX visitor_events_visitor_id_created_at_idx ON public.visitor_events (visitor_id, created_at);

REVOKE ALL ON public.visitors, public.visitor_events FROM anon, authenticated;
GRANT ALL ON public.visitors, public.visitor_events TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.visitor_events_id_seq TO service_role;

ALTER TABLE public.visitors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visitor_events ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.store_settings ADD COLUMN clarity_id text NOT NULL DEFAULT '';