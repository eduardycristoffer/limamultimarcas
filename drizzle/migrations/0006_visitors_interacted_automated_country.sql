ALTER TABLE public.visitors
  ADD COLUMN IF NOT EXISTS interacted boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS automated boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS country text;