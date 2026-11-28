/* Programme type et génération automatique de l'emploi du temps (administrateur). */
import express from 'express';
import pool from '../db.js';
import { AN } from '../config.js';
import { auth, only, needSchool, wrap, fail, one, all, toId } from '../lib/http.js';
import { audit } from '../lib/audit.js';
import { PROGRAMME, concerne } from '../lib/programme.js';
import { planifierClasse } from '../lib/planning.js';

const r = express.Router();

r.get('/programme', auth, (req, res) => res.json(PROGRAMME));

/**
 * Programme type : ajoute les matières absentes et complète les matières
 * existantes dont le nombre de séances n'est pas encore défini. Les coefficients
 * et les niveaux déjà saisis par l'école ne sont jamais modifiés.
 */
r.post('/programme/charger', auth, only('admin'), needSchool, wrap(async (req, res) => {
  const deja = await all('SELECT * FROM matieres WHERE school_id = $1 AND deleted = FALSE', [req.u.schoolId]);
  let ajoutees = 0, completees = 0;
  for (const m of PROGRAMME) {
    const memes = deja.filter(x => x.nom.toLowerCase() === m.nom.toLowerCase());
    if (!memes.length) {
      await pool.query(`INSERT INTO matieres (school_id, nom, coef, niveau, domaine, seances_cours, seances_td, seances_tp, type_salle) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [req.u.schoolId, m.nom, m.coef, m.niveau, m.domaine, m.seances_cours, m.seances_td, m.seances_tp, m.type_salle]);
      ajoutees++;
    }
    for (const x of memes.filter(y => y.seances_cours == null && y.seances_td == null && y.seances_tp == null)) {
      await pool.query(`UPDATE matieres SET seances_cours = $2, seances_td = $3, seances_tp = $4, domaine = COALESCE(domaine, $5), type_salle = $6 WHERE id = $1`,
        [x.id, m.seances_cours, m.seances_td, m.seances_tp, m.domaine, m.type_salle]);
      completees++;
    }
  }
  await audit(req.u, 'Chargement du programme type', { entite: 'matieres', data: { ajoutees, completees } });
  res.json({ ajoutees, completees, existantes: PROGRAMME.length - ajoutees });
}));

r.post('/emplois/generer', auth, only('admin'), needSchool, wrap(async (req, res) => {
  const sid = req.u.schoolId;
  const classe = await one('SELECT * FROM classes WHERE id = $1 AND school_id = $2 AND deleted = FALSE AND annee_scolaire = $3', [toId(req.body.classe_id), sid, AN]);
  if (!classe) fail(404, 'Classe introuvable');
  const { n: effectif } = await one(`SELECT COUNT(*)::int n FROM eleves WHERE classe_id = $1 AND deleted = FALSE AND statut = 'inscrit'`, [classe.id]);
  const matieres = await all('SELECT * FROM matieres WHERE school_id = $1 AND deleted = FALSE', [sid]);
  if (!matieres.some(m => concerne(m, classe.niveau) && (m.seances_cours || m.seances_td || m.seances_tp))) {
    fail(409, 'Indiquez d\'abord le nombre de séances par semaine des matières (ou chargez le programme type)');
  }
  const salles = await all(`SELECT * FROM salles WHERE school_id = $1 AND deleted = FALSE AND dispo = 'Disponible' ORDER BY cap`, [sid]);
  const profs = new Map((await all(`SELECT id, nom, heures_max FROM users WHERE school_id = $1 AND role = 'enseignant' AND deleted = FALSE`, [sid])).map(u => [u.id, u]));
  const emplois = await all('SELECT * FROM emplois WHERE school_id = $1 AND deleted = FALSE AND annee_scolaire = $2', [sid, AN]);
  const { creneaux, nonPlacees } = planifierClasse({ classe, effectif, matieres, salles, profs, emplois });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const c of creneaux) {
      await client.query(
        `INSERT INTO emplois (school_id, classe_id, matiere_id, enseignant_id, salle_id, jour, debut, fin, type, groupe, annee_scolaire) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [sid, c.classe_id, c.matiere_id, c.enseignant_id, c.salle_id, c.jour, c.debut, c.fin, c.type, c.groupe, AN]);
    }
    await client.query('COMMIT');
  } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
  await audit(req.u, 'Génération emploi du temps', { entite: 'classes', entiteId: classe.id, data: { crees: creneaux.length, nonPlacees } });
  res.json({ crees: creneaux.length, nonPlacees });
}));

export default r;
