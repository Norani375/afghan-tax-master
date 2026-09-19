CREATE TABLE IF NOT EXISTS public.system_job_tokens (
  name text PRIMARY KEY,
  token text NOT NULL DEFAULT encode(gen_random_bytes(32), 'hex'),
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT ALL ON public.system_job_tokens TO service_role;
ALTER TABLE public.system_job_tokens ENABLE ROW LEVEL SECURITY;

INSERT INTO public.system_job_tokens (name) VALUES ('etax_auto_sync')
ON CONFLICT (name) DO NOTHING;