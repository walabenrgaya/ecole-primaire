-- =====================================================================
-- Migration 002 : demande d'inscription d'un établissement et validation
-- par le super-administrateur (éditeur SaaS). Idempotente.
--   en_attente : demande déposée (établissement et comptes inactifs)
--   refusee    : demande refusée par le super-administrateur
--   trial / active / suspended : établissement validé
-- =====================================================================
ALTER TABLE schools DROP CONSTRAINT IF EXISTS schools_status_check;
ALTER TABLE schools ADD CONSTRAINT schools_status_check
  CHECK (status IN ('en_attente', 'refusee', 'trial', 'active', 'suspended'));

ALTER TABLE schools ADD COLUMN IF NOT EXISTS demandeur_nom VARCHAR(150);
ALTER TABLE schools ADD COLUMN IF NOT EXISTS demandeur_email VARCHAR(150);
ALTER TABLE schools ADD COLUMN IF NOT EXISTS demandeur_tel VARCHAR(30);
ALTER TABLE schools ADD COLUMN IF NOT EXISTS message TEXT;
ALTER TABLE schools ADD COLUMN IF NOT EXISTS demande_le TIMESTAMPTZ;
ALTER TABLE schools ADD COLUMN IF NOT EXISTS valide_le TIMESTAMPTZ;
ALTER TABLE schools ADD COLUMN IF NOT EXISTS valide_par INT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE schools ADD COLUMN IF NOT EXISTS motif_refus TEXT;
