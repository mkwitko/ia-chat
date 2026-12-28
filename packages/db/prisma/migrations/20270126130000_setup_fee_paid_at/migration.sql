-- H-279: when the setup fee was confirmed; the settings chat counts its monthly messages from here.
ALTER TABLE "tenants" ADD COLUMN "setup_fee_paid_at" TIMESTAMPTZ;
