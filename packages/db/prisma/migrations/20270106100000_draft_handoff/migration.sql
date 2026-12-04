-- Approve mode: a draft whose turn called transferir_para_humano hands off when approved.
ALTER TABLE "turns" ADD COLUMN "handoff" BOOLEAN NOT NULL DEFAULT false;
