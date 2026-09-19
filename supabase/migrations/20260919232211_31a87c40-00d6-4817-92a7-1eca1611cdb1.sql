ALTER TABLE public.etax_settings
  ADD COLUMN IF NOT EXISTS auto_sync boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS sync_interval_minutes integer NOT NULL DEFAULT 60,
  ADD COLUMN IF NOT EXISTS last_auto_sync_at timestamptz;

ALTER TABLE public.etax_settings
  ADD CONSTRAINT etax_settings_interval_chk CHECK (sync_interval_minutes >= 15 AND sync_interval_minutes <= 1440);