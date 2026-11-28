-- =====================================================================
-- Migration 003 : logique pédagogique (idempotente)
--   matieres : niveaux multiples, domaine, séances par semaine, salle requise
--   emplois  : type de séance (Cours / TD / TP / Soutien) et groupe
--   eleves   : groupe de TD ; supports : cours et TD en ligne
-- =====================================================================
ALTER TABLE matieres ALTER COLUMN niveau TYPE VARCHAR(60);
ALTER TABLE matieres ADD COLUMN IF NOT EXISTS domaine VARCHAR(60);
-- NULL = nombre de séances non fixé (aucune limite)
ALTER TABLE matieres ADD COLUMN IF NOT EXISTS seances_cours SMALLINT CHECK (seances_cours BETWEEN 0 AND 10);
ALTER TABLE matieres ADD COLUMN IF NOT EXISTS seances_td SMALLINT CHECK (seances_td BETWEEN 0 AND 10);
ALTER TABLE matieres ADD COLUMN IF NOT EXISTS seances_tp SMALLINT CHECK (seances_tp BETWEEN 0 AND 10);
ALTER TABLE matieres ADD COLUMN IF NOT EXISTS type_salle VARCHAR(30) DEFAULT 'Classe';

ALTER TABLE emplois ADD COLUMN IF NOT EXISTS type VARCHAR(20) NOT NULL DEFAULT 'Cours' CHECK (type IN ('Cours', 'TD', 'TP', 'Soutien'));
ALTER TABLE emplois ADD COLUMN IF NOT EXISTS groupe VARCHAR(20) NOT NULL DEFAULT 'Classe entière' CHECK (groupe IN ('Classe entière', 'Groupe 1', 'Groupe 2'));

ALTER TABLE eleves ADD COLUMN IF NOT EXISTS groupe VARCHAR(20) CHECK (groupe IN ('Groupe 1', 'Groupe 2'));

-- Groupe de TD des élèves déjà inscrits (alternance alphabétique dans la classe)
UPDATE eleves e SET groupe = CASE WHEN x.rang % 2 = 1 THEN 'Groupe 1' ELSE 'Groupe 2' END
FROM (SELECT id, ROW_NUMBER() OVER (PARTITION BY classe_id ORDER BY nom, prenom, id) AS rang FROM eleves WHERE classe_id IS NOT NULL AND deleted = FALSE) x
WHERE e.id = x.id AND e.groupe IS NULL;

CREATE TABLE IF NOT EXISTS supports (
    id SERIAL PRIMARY KEY,
    school_id INT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    type VARCHAR(20) NOT NULL CHECK (type IN ('Cours', 'TD', 'TP', 'Révision')),
    chapitre VARCHAR(120),
    titre VARCHAR(200) NOT NULL,
    contenu TEXT,
    fichier VARCHAR(255),
    lien VARCHAR(500),
    trimestre SMALLINT NOT NULL DEFAULT 1 CHECK (trimestre BETWEEN 1 AND 3),
    matiere_id INT NOT NULL REFERENCES matieres(id) ON DELETE CASCADE,
    classe_id INT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    enseignant_id INT REFERENCES users(id) ON DELETE SET NULL,
    annee_scolaire VARCHAR(10) NOT NULL,
    deleted BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_supports_classe ON supports (school_id, classe_id, annee_scolaire);
