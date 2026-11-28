ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS color text,
  ADD COLUMN IF NOT EXISTS store_slug text,
  ADD COLUMN IF NOT EXISTS asaas_payment_id text,
  ADD COLUMN IF NOT EXISTS asaas_invoice_url text,
  ADD COLUMN IF NOT EXISTS installment_count integer;

CREATE INDEX IF NOT EXISTS orders_asaas_payment_id_idx ON public.orders (asaas_payment_id);

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_payment_method_check;
ALTER TABLE public.orders ADD CONSTRAINT orders_payment_method_check
  CHECK (payment_method IN ('pix','cartao','cartao_vega','pagar_na_entrega','pagar_na_loja'));

ALTER TABLE public.store_settings
  ADD COLUMN IF NOT EXISTS asaas_env text NOT NULL DEFAULT 'production';
ALTER TABLE public.store_settings ADD CONSTRAINT store_settings_asaas_env_check
  CHECK (asaas_env IN ('sandbox','production'));