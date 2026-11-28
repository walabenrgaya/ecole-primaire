/* =====================================================================
   Inscription d'un établissement sur la plateforme SaaS
   1. Demande : informations de l'école + TOUT le personnel (administration,
      direction, comptabilité, enseignants ; jamais d'élèves ni de parents).
      L'établissement et ses comptes sont créés INACTIFS (« en_attente »).
   2. Le super-administrateur examine la demande puis la valide ou la refuse.
   3. À la validation : comptes activés, mots de passe temporaires générés et
      envoyés par e-mail ; l'établissement apparaît sur la page de connexion.
   ===================================================================== */
import express from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import rateLimit from 'express-rate-limit';
import pool from '../db.js';
import { AN, PUBLIC_URL } from '../config.js';
import { auth, only, wrap, fail, one, all, toId, optionalAuth } from '../lib/http.js';
import { audit } from '../lib/audit.js';
import { notify, sendEmail } from '../lib/notify.js';

const r = express.Router();

export const ROLES_PERSONNEL = ['admin', 'directeur', 'comptable', 'enseignant'];
const LIBELLE = { admin: 'Administrateur', directeur: 'Directeur', comptable: 'Comptable', enseignant: 'Enseignant' };
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PLANS = ['basic', 'standard', 'premium', 'enterprise'];

const slug = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'ecole';

/** Mot de passe temporaire lisible (sans caractères ambigus). */
function motDePasseTemporaire() {
  const alpha = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const bytes = crypto.randomBytes(10);
  return 'Ep-' + [...bytes].map(b => alpha[b % alpha.length]).join('');
}

/** Contrôle du dossier de demande ; renvoie les données nettoyées. */
async function verifierDemande(b) {
  const e = b.ecole || {};
  const d = b.demandeur || {};
  const personnel = Array.isArray(b.personnel) ? b.personnel : [];
  if (!e.name || String(e.name).trim().length < 3) fail(400, 'Nom de l\'établissement obligatoire');
  if (!e.ville) fail(400, 'Ville de l\'établissement obligatoire');
  if (!d.nom || !d.email || !EMAIL_RE.test(d.email)) fail(400, 'Nom et e-mail valides du responsable de la demande obligatoires');
  if (!personnel.length) fail(400, 'Ajoutez le personnel de l\'établissement');
  if (personnel.length > 80) fail(400, '80 membres du personnel au maximum par demande');

  const vus = new Set();
  const membres = personnel.map((p, i) => {
    const ligne = `Personnel, ligne ${i + 1}`;
    const role = String(p.role || '');
    if (['eleve', 'parent'].includes(role)) fail(400, `${ligne} : les élèves et les parents ne sont pas déclarés ici (ils sont inscrits ensuite par l'établissement)`);
    if (!ROLES_PERSONNEL.includes(role)) fail(400, `${ligne} : rôle invalide`);
    const nom = String(p.nom || '').trim();
    const email = String(p.email || '').trim().toLowerCase();
    if (nom.length < 3) fail(400, `${ligne} : nom complet obligatoire`);
    if (!EMAIL_RE.test(email)) fail(400, `${ligne} : e-mail invalide`);
    if (vus.has(email)) fail(400, `${ligne} : l'e-mail ${email} est utilisé deux fois`);
    vus.add(email);
    return { nom, email, role, telephone: p.telephone || null, specialite: role === 'enseignant' ? (p.specialite || 'Enseignant') : null, heures_max: +p.heures_max || 24 };
  });

  // Composition minimale du personnel
  const manquants = ROLES_PERSONNEL.filter(role => !membres.some(m => m.role === role));
  if (manquants.length) fail(400, `Personnel incomplet : ajoutez au moins un ${manquants.map(m => LIBELLE[m].toLowerCase()).join(', un ')}`);

  const existants = await all('SELECT LOWER(email) AS email FROM users WHERE LOWER(email) = ANY($1)', [[...vus]]);
  if (existants.length) fail(409, `E-mail déjà utilisé sur la plateforme : ${existants.map(x => x.email).join(', ')}`);

  return {
    ecole: {
      name: String(e.name).trim(), ville: String(e.ville).trim(), adresse: e.adresse || null, telephone: e.telephone || null,
      email_contact: e.email_contact || d.email, capacite: Math.max(10, +e.capacite || 300), plan: PLANS.includes(e.plan) ? e.plan : 'standard'
    },
    demandeur: { nom: String(d.nom).trim(), email: String(d.email).trim().toLowerCase(), tel: d.tel || null },
    message: b.message ? String(b.message).slice(0, 2000) : null,
    membres
  };
}

/** Enregistre la demande : établissement « en_attente » et comptes inactifs. */
async function creerDemande(donnees, auteur) {
  const { ecole, demandeur, message, membres } = donnees;
  let code = slug(`${ecole.name}-${ecole.ville}`);
  if (await one('SELECT id FROM schools WHERE code = $1', [code])) code = `${code}-${crypto.randomBytes(2).toString('hex')}`;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: [school] } = await client.query(
      `INSERT INTO schools (name, code, ville, plan, status, adresse, telephone, email_contact, capacite_accueil,
         demandeur_nom, demandeur_email, demandeur_tel, message, demande_le)
       VALUES ($1,$2,$3,$4,'en_attente',$5,$6,$7,$8,$9,$10,$11,$12,NOW()) RETURNING *`,
      [ecole.name, code, ecole.ville, ecole.plan, ecole.adresse, ecole.telephone, ecole.email_contact, ecole.capacite,
        demandeur.nom, demandeur.email, demandeur.tel, message]);
    // Comptes créés inactifs, avec un mot de passe aléatoire inutilisable : il sera généré à la validation
    const inutilisable = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
    for (const m of membres) {
      await client.query(
        `INSERT INTO users (school_id, nom, email, hash, role, telephone, specialite, heures_max, actif)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,FALSE)`,
        [school.id, m.nom, m.email, inutilisable, m.role, m.telephone, m.specialite, m.heures_max]);
    }
    await client.query('COMMIT');
    await audit(auteur, 'Demande d\'inscription d\'établissement', { entite: 'schools', entiteId: school.id, apres: { name: school.name, ville: school.ville, personnel: membres.length }, schoolId: school.id });
    // Information du super-administrateur et accusé de réception au demandeur
    for (const s of await all(`SELECT id FROM users WHERE role = 'superadmin' AND deleted = FALSE`)) {
      await notify(s.id, 'Nouvelle demande d\'établissement', `${school.name} (${school.ville}) – ${membres.length} membres du personnel`, { type: 'inscription', lien: '/plateforme' });
    }
    await sendEmail({
      to: demandeur.email, subject: `Demande d'inscription reçue – ${school.name}`,
      text: `Bonjour ${demandeur.nom},\n\nNous avons bien reçu la demande d'inscription de ${school.name} sur EduPilot (${membres.length} membres du personnel déclarés).\nElle sera examinée par notre équipe. Les identifiants de connexion seront envoyés à chaque membre du personnel dès la validation.\n\nL'équipe EduPilot`,
      reference: `demande:${school.id}`
    });
    return school;
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

/* ------------------- Demande publique (page de connexion) ------------------- */
const limiteDemandes = rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, standardHeaders: true, legacyHeaders: false, message: { error: 'Trop de demandes envoyées. Réessayez plus tard.' } });

r.post('/public/ecoles/demande', limiteDemandes, optionalAuth, wrap(async (req, res) => {
  const school = await creerDemande(await verifierDemande(req.body), req.u || null);
  res.status(201).json({ ok: true, reference: school.code, statut: school.status });
}));

/* ------------------------- Console du super-admin ------------------------- */
// Le super-administrateur peut aussi saisir une demande pour un établissement : même circuit de validation
r.post('/saas/schools', auth, only(), wrap(async (req, res) => {
  const school = await creerDemande(await verifierDemande(req.body), req.u);
  res.status(201).json({ school });
}));

r.get('/saas/schools/:id/personnel', auth, only(), wrap(async (req, res) => {
  const id = toId(req.params.id);
  if (!(await one('SELECT id FROM schools WHERE id = $1', [id]))) fail(404, 'Établissement introuvable');
  res.json(await all(
    `SELECT id, nom, email, role, telephone, specialite, actif, last_login FROM users
     WHERE school_id = $1 AND deleted = FALSE AND role IN ('admin','directeur','comptable','enseignant')
     ORDER BY array_position(ARRAY['admin','directeur','comptable','enseignant']::varchar[], role), nom`, [id]));
}));

r.post('/saas/schools/:id/valider', auth, only(), wrap(async (req, res) => {
  const id = toId(req.params.id);
  const school = await one('SELECT * FROM schools WHERE id = $1', [id]);
  if (!school) fail(404, 'Établissement introuvable');
  if (school.status !== 'en_attente') fail(409, 'Seule une demande en attente peut être validée');
  const statut = req.body.statut === 'trial' ? 'trial' : 'active';
  const personnel = await all(`SELECT id, nom, email, role FROM users WHERE school_id = $1 AND deleted = FALSE AND role = ANY($2)`, [id, ROLES_PERSONNEL]);
  const manquants = ROLES_PERSONNEL.filter(role => !personnel.some(p => p.role === role));
  if (manquants.length) fail(409, `Personnel incomplet : ${manquants.map(m => LIBELLE[m]).join(', ')}`);

  const identifiants = [];
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const p of personnel) {
      const motDePasse = motDePasseTemporaire();
      await client.query('UPDATE users SET hash = $1, actif = TRUE, updated_at = NOW() WHERE id = $2', [await bcrypt.hash(motDePasse, 10), p.id]);
      identifiants.push({ ...p, motDePasse });
    }
    await client.query(
      `UPDATE schools SET status = $2, valide_le = NOW(), valide_par = $3, motif_refus = NULL, updated_at = NOW(),
         subscription_end = COALESCE(subscription_end, CURRENT_DATE + INTERVAL '1 year') WHERE id = $1`,
      [id, statut, +req.u.id]);
    // Grille tarifaire par défaut, modifiable ensuite par le comptable
    await client.query(
      `INSERT INTO frais (school_id, annee_scolaire, niveau, inscription, scolarite, nb_tranches)
       VALUES ($1,$2,'Tous',150,1200,3) ON CONFLICT (school_id, annee_scolaire, niveau) DO NOTHING`, [id, AN]);
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }

  const lien = PUBLIC_URL || 'l\'adresse de la plateforme';
  for (const p of identifiants) {
    await sendEmail({
      to: p.email, subject: `Vos accès EduPilot – ${school.name}`, schoolId: id, destinataireId: p.id, reference: `validation:${id}`,
      text: `Bonjour ${p.nom},\n\nL'établissement ${school.name} est désormais ouvert sur EduPilot.\nVotre profil : ${LIBELLE[p.role]}\nIdentifiant : ${p.email}\nMot de passe temporaire : ${p.motDePasse}\n\nConnexion : ${lien}\nMerci de changer ce mot de passe à la première connexion.`
    });
  }
  await sendEmail({
    to: school.demandeur_email, subject: `Établissement validé – ${school.name}`, schoolId: id, reference: `validation:${id}`,
    text: `Bonjour ${school.demandeur_nom},\n\nLa demande de ${school.name} est validée. Chaque membre du personnel (${identifiants.length}) a reçu ses identifiants par e-mail.\n\nL'équipe EduPilot`
  });
  // Journalisation sans les mots de passe
  await audit(req.u, 'Validation établissement', { entite: 'schools', entiteId: id, avant: { status: 'en_attente' }, apres: { status: statut, comptesActives: identifiants.length }, schoolId: id });
  res.json({ ok: true, statut, identifiants: identifiants.map(({ id: _, ...x }) => ({ ...x, role: LIBELLE[x.role] })) });
}));

r.post('/saas/schools/:id/refuser', auth, only(), wrap(async (req, res) => {
  const id = toId(req.params.id);
  const motif = String(req.body.motif || '').trim();
  if (motif.length < 5) fail(400, 'Indiquez le motif du refus');
  const school = await one('SELECT * FROM schools WHERE id = $1', [id]);
  if (!school) fail(404, 'Établissement introuvable');
  if (school.status !== 'en_attente') fail(409, 'Seule une demande en attente peut être refusée');
  await pool.query(`UPDATE schools SET status = 'refusee', motif_refus = $2, valide_le = NOW(), valide_par = $3, updated_at = NOW() WHERE id = $1`, [id, motif, +req.u.id]);
  // Les comptes déclarés sont désactivés et libèrent leurs e-mails pour une nouvelle demande
  await pool.query(`UPDATE users SET actif = FALSE, deleted = TRUE, email = email || '.refuse-' || id, updated_at = NOW() WHERE school_id = $1`, [id]);
  await sendEmail({
    to: school.demandeur_email, subject: `Demande non retenue – ${school.name}`, schoolId: id, reference: `refus:${id}`,
    text: `Bonjour ${school.demandeur_nom},\n\nLa demande d'inscription de ${school.name} n'a pas été retenue.\nMotif : ${motif}\n\nVous pouvez déposer une nouvelle demande après correction.\n\nL'équipe EduPilot`
  });
  await audit(req.u, 'Refus établissement', { entite: 'schools', entiteId: id, avant: { status: 'en_attente' }, apres: { status: 'refusee', motif }, schoolId: id });
  res.json({ ok: true });
}));

export default r;
