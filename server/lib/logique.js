/* =====================================================================
   LOGIQUE D'UNE VRAIE ÉCOLE : cohérence des données saisies.
   Appelée avant chaque écriture. Une règle n'est vérifiée que si les champs
   concernés sont créés ou modifiés (les anciennes données restent éditables).
   ===================================================================== */
import { AN } from '../config.js';
import { one, all, fail } from './http.js';
import { NIVEAUX, SECTIONS, concerne, trimestreDuJour } from './programme.js';

const pad = n => String(n).padStart(2, '0');
export const aujourdhui = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const A1 = +AN.slice(0, 4);
export const DEBUT_ANNEE = `${A1}-09-01`;
export const FIN_ANNEE = `${A1 + 1}-07-15`;
const hm = v => (v == null ? null : String(v).slice(0, 5));
const min = v => { const [h, m] = hm(v).split(':').map(Number); return h * 60 + m; };
const fr = d => String(d).slice(0, 10).split('-').reverse().join('/');
const dimanche = d => new Date(`${String(d).slice(0, 10)}T12:00:00`).getDay() === 0;
const propre = s => String(s).replace(/\s+/g, ' ').trim();
const majuscule = s => { const p = propre(s); return p.charAt(0).toUpperCase() + p.slice(1); };
const DATE_RE = /^\d{4}-\d{2}-\d{2}/;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const LIEN_RE = /^(\/uploads\/[a-f0-9]{32}\.[a-z0-9]+|https?:\/\/\S+)$/i;

/** Un lien ou fichier joint est un dépôt de l'application ou une adresse http(s). */
export function verifierLien(v) { if (v && !LIEN_RE.test(v)) fail(400, 'Fichier ou lien invalide (adresse http(s) attendue)'); }

async function vacancesLe(schoolId, date) {
  return one(`SELECT titre FROM evenements WHERE school_id = $1 AND deleted = FALSE AND categorie = 'Vacances' AND $2::date BETWEEN date AND COALESCE(date_fin, date) LIMIT 1`, [schoolId, date]);
}
async function doublon(sql, params, message) { if (await one(sql, params)) fail(409, message); }

async function matierePourClasse(matiereId, classeId) {
  const m = await one('SELECT nom, niveau FROM matieres WHERE id = $1', [matiereId]);
  const c = await one('SELECT niveau, section FROM classes WHERE id = $1', [classeId]);
  if (m && c && !concerne(m, c.niveau)) fail(400, `${m.nom} n'est pas au programme du niveau ${c.niveau}`);
}

/** Âge (à la rentrée) compatible avec le niveau, avec une marge pour avance et redoublement. */
export function verifierAge(naissance, niveau) {
  if (!DATE_RE.test(String(naissance))) fail(400, 'Date de naissance invalide');
  const age = A1 - +String(naissance).slice(0, 4);
  if (age < 5 || age > 15) fail(400, `Âge incohérent pour une école primaire (${age} ans à la rentrée)`);
  const k = NIVEAUX.indexOf(niveau);
  if (k >= 0 && (age < 5 + k || age > 10 + k)) fail(400, `${age} ans : âge incompatible avec le niveau ${niveau} (${5 + k} à ${10 + k} ans)`);
}

const REGLES = {
  async salles({ n, ch, data, id, sid }) {
    if (ch('nom')) {
      data.nom = propre(n.nom);
      await doublon('SELECT 1 FROM salles WHERE school_id=$1 AND deleted=FALSE AND LOWER(nom)=LOWER($2) AND id<>$3', [sid, data.nom, id], `La salle « ${data.nom} » existe déjà`);
    }
    if (ch('cap') && !(n.cap >= 1 && n.cap <= 500)) fail(400, 'Capacité de salle entre 1 et 500');
  },

  async matieres({ n, ch, data, id, sid }) {
    if (ch('niveau')) {
      const l = n.niveau === 'Tous' || !n.niveau ? ['Tous'] : [...new Set(String(n.niveau).split(',').map(x => x.trim()))];
      if (l[0] !== 'Tous' && l.some(x => !NIVEAUX.includes(x))) fail(400, `Niveau inconnu (niveaux : ${NIVEAUX.join(', ')})`);
      data.niveau = l[0] === 'Tous' || l.length === NIVEAUX.length ? 'Tous' : NIVEAUX.filter(x => l.includes(x)).join(',');
      n.niveau = data.niveau;
    }
    if (ch('nom')) {
      data.nom = majuscule(n.nom); n.nom = data.nom;
      if (data.nom.length < 3 || !/\p{L}{3}/u.test(data.nom)) fail(400, 'Nom de matière invalide');
    }
    if (ch('nom') || ch('niveau')) {
      const memes = await all('SELECT niveau FROM matieres WHERE school_id=$1 AND deleted=FALSE AND LOWER(nom)=LOWER($2) AND id<>$3', [sid, n.nom, id]);
      const niveaux = NIVEAUX.filter(x => concerne(n, x));
      if (memes.some(x => niveaux.some(v => concerne(x, v)))) fail(409, `La matière « ${n.nom} » existe déjà pour ce niveau`);
    }
    if (ch('coef') && !(n.coef >= 0.5 && n.coef <= 10)) fail(400, 'Coefficient entre 0,5 et 10');
  },

  async classes({ n, ch, data, id, sid, existing }) {
    if (ch('section')) {
      data.section = propre(n.section).toUpperCase(); n.section = data.section;
      if (!SECTIONS.includes(data.section)) fail(400, `La section est une lettre de ${SECTIONS[0]} à ${SECTIONS[SECTIONS.length - 1]}`);
    }
    if (ch('section') || ch('niveau')) {
      await doublon('SELECT 1 FROM classes WHERE school_id=$1 AND deleted=FALSE AND annee_scolaire=$2 AND niveau=$3 AND section=$4 AND id<>$5',
        [sid, AN, n.niveau, n.section, id], `La classe ${n.niveau} ${n.section} existe déjà cette année`);
    }
    if (existing && ch('niveau')) {
      const e = await one(`SELECT COUNT(*)::int n FROM eleves WHERE classe_id=$1 AND deleted=FALSE AND statut='inscrit'`, [id]);
      if (e.n) fail(409, 'Le niveau d\'une classe contenant des élèves ne peut pas changer');
    }
    if (ch('cap')) {
      if (!(n.cap >= 1 && n.cap <= 40)) fail(400, 'Effectif maximal d\'une classe entre 1 et 40');
      const e = await one(`SELECT COUNT(*)::int n FROM eleves WHERE classe_id=$1 AND deleted=FALSE AND statut='inscrit'`, [id]);
      if (n.cap < e.n) fail(409, `La classe compte déjà ${e.n} élèves`);
    }
    if (n.salle_id && (ch('salle_id') || ch('cap'))) {
      const s = await one('SELECT nom, cap, dispo FROM salles WHERE id=$1', [n.salle_id]);
      if (ch('salle_id') && s.dispo !== 'Disponible') fail(409, `La salle ${s.nom} est indisponible`);
      if (n.cap > s.cap) fail(409, `La salle ${s.nom} n'a que ${s.cap} places pour une classe de ${n.cap}`);
    }
    if (n.enseignant_titulaire_id && ch('enseignant_titulaire_id')) {
      const c = await one('SELECT niveau, section FROM classes WHERE school_id=$1 AND deleted=FALSE AND annee_scolaire=$2 AND enseignant_titulaire_id=$3 AND id<>$4', [sid, AN, n.enseignant_titulaire_id, id]);
      if (c) fail(409, `Cet enseignant est déjà titulaire de ${c.niveau} ${c.section}`);
    }
  },

  async eleves({ n, ch, data, id, sid }) {
    for (const k of ['nom', 'prenom']) if (ch(k)) { data[k] = majuscule(n[k]); n[k] = data[k]; if (data[k].length < 2) fail(400, `${k === 'nom' ? 'Nom' : 'Prénom'} invalide`); }
    if (ch('naissance') || ch('classe_id')) {
      const c = n.classe_id && await one('SELECT niveau, annee_scolaire FROM classes WHERE id=$1', [n.classe_id]);
      if (c && ch('classe_id') && c.annee_scolaire !== AN) fail(400, 'La classe doit être de l’année scolaire en cours');
      verifierAge(n.naissance, c?.niveau);
    }
    if (ch('nom') || ch('prenom') || ch('naissance')) {
      await doublon('SELECT 1 FROM eleves WHERE school_id=$1 AND deleted=FALSE AND LOWER(nom)=LOWER($2) AND LOWER(prenom)=LOWER($3) AND naissance=$4 AND id<>$5',
        [sid, n.nom, n.prenom, n.naissance, id], `${n.prenom} ${n.nom} (né(e) le ${fr(n.naissance)}) est déjà inscrit(e)`);
    }
    if (ch('parent_email') && n.parent_email && !EMAIL_RE.test(n.parent_email)) fail(400, 'E-mail du parent invalide');
    if (n.statut && n.statut !== 'inscrit' && ch('statut') && (!n.date_depart || !n.motif_depart)) fail(400, 'Indiquez la date et le motif du départ');
    if (n.statut === 'inscrit' && ch('statut')) { data.date_depart = null; data.motif_depart = null; }
    // Groupe de TD attribué automatiquement (le moins nombreux)
    if (n.classe_id && ch('classe_id') && !data.groupe) {
      const g = await one(`SELECT COUNT(*) FILTER (WHERE groupe='Groupe 1')::int a, COUNT(*) FILTER (WHERE groupe='Groupe 2')::int b FROM eleves WHERE classe_id=$1 AND deleted=FALSE AND id<>$2`, [n.classe_id, id]);
      data.groupe = g.a <= g.b ? 'Groupe 1' : 'Groupe 2';
    }
  },

  async notes({ n, ch }) {
    if (ch('trimestre') && n.trimestre > trimestreDuJour()) fail(400, `Le trimestre ${n.trimestre} n'a pas commencé`);
    if (ch('note') && Math.round(n.note * 4) !== n.note * 4) fail(400, 'Les notes sont au quart de point (ex. 14,25)');
    const e = await one('SELECT classe_id, statut FROM eleves WHERE id=$1', [n.eleve_id]);
    if (e?.classe_id) await matierePourClasse(n.matiere_id, e.classe_id);
  },

  async absences({ n, ch, id, sid }) {
    if (!(ch('date') || ch('creneau') || ch('eleve_id') || ch('type'))) return;
    const d = String(n.date).slice(0, 10);
    if (d > aujourdhui()) fail(400, 'Une absence ne peut pas être saisie à l\'avance');
    if (d < DEBUT_ANNEE) fail(400, 'Date hors de l\'année scolaire');
    if (dimanche(d)) fail(400, 'Pas de cours le dimanche');
    const v = await vacancesLe(sid, d);
    if (v) fail(400, `Pas de cours ce jour : ${v.titre.toLowerCase()}`);
    const cr = n.creneau || 'Matinée';
    await doublon(`SELECT 1 FROM absences WHERE eleve_id=$1 AND date=$2 AND type=$3 AND deleted=FALSE AND id<>$4
      AND (creneau=$5 OR creneau='Journée entière' OR $5='Journée entière')`, [n.eleve_id, d, n.type || 'Absence', id, cr], `${n.type || 'Absence'} déjà saisi(e) pour cet élève à cette date`);
  },

  async devoirs({ n, ch, data, existing }) {
    if (ch('matiere_id') || ch('classe_id')) await matierePourClasse(n.matiere_id, n.classe_id);
    if (!existing && !n.date_assignation) { data.date_assignation = aujourdhui(); n.date_assignation = data.date_assignation; }
    if (ch('date_remise')) {
      const d = String(n.date_remise).slice(0, 10);
      if (d < aujourdhui()) fail(400, 'La date de remise est déjà passée');
      if (n.date_assignation && d < String(n.date_assignation).slice(0, 10)) fail(400, 'La remise ne peut pas précéder la publication');
      if (d > FIN_ANNEE) fail(400, 'Date de remise hors de l\'année scolaire');
    }
    if (n.bareme != null && ch('bareme') && !(n.bareme >= 1 && n.bareme <= 100)) fail(400, 'Barème entre 1 et 100');
    verifierLien(data.piece_jointe); verifierLien(data.corrige_fichier);
  },

  async supports({ n, ch, data }) {
    if (ch('matiere_id') || ch('classe_id')) await matierePourClasse(n.matiere_id, n.classe_id);
    if (!n.contenu && !n.fichier && !n.lien) fail(400, 'Ajoutez un fichier, un lien ou un texte');
    verifierLien(data.fichier); verifierLien(data.lien);
  },

  async evenements({ n, ch }) {
    const evaluation = n.classe_id && n.matiere_id;
    const d = String(n.date).slice(0, 10);
    if (ch('date')) {
      if (d < DEBUT_ANNEE || d > `${A1 + 1}-08-31`) fail(400, `Date hors de l'année scolaire ${AN}`);
      if (!['Événement', 'Vacances'].includes(n.categorie)) {
        if (d < aujourdhui()) fail(400, 'Une évaluation ne peut pas être planifiée dans le passé');
        if (dimanche(d)) fail(400, 'Pas d\'évaluation le dimanche');
      }
    }
    if (n.date_fin && (ch('date_fin') || ch('date')) && String(n.date_fin).slice(0, 10) < d) fail(400, 'La fin précède le début');
    if (ch('debut') || ch('fin')) {
      if (!!n.debut !== !!n.fin) fail(400, 'Indiquez l\'heure de début et l\'heure de fin');
      if (n.debut && min(n.fin) <= min(n.debut)) fail(400, 'L\'heure de fin doit suivre l\'heure de début');
      if (n.debut && evaluation && (min(n.debut) < 450 || min(n.fin) > 1110)) fail(400, 'Horaires de l\'école : 07:30 à 18:30');
    }
    if (evaluation && (ch('matiere_id') || ch('classe_id'))) await matierePourClasse(n.matiere_id, n.classe_id);
  },

  async emplois({ n, ch, id, sid, existing }) {
    const type = n.type || 'Cours', groupe = n.groupe || 'Classe entière';
    if (ch('debut') || ch('fin')) {
      if (min(n.debut) < 450 || min(n.fin) > 1110) fail(400, 'Horaires de l\'école : 07:30 à 18:30');
      const duree = min(n.fin) - min(n.debut);
      if (duree < 30 || duree > 180) fail(400, 'Une séance dure entre 30 minutes et 3 heures');
    }
    if (groupe !== 'Classe entière' && type === 'Cours') fail(400, 'Un cours se fait en classe entière ; les groupes sont réservés aux TD, TP et soutien');
    if (ch('matiere_id') || ch('classe_id')) await matierePourClasse(n.matiere_id, n.classe_id);
    const m = await one('SELECT * FROM matieres WHERE id=$1', [n.matiere_id]);
    if (n.salle_id && (ch('salle_id') || ch('classe_id') || ch('matiere_id'))) {
      const s = await one('SELECT * FROM salles WHERE id=$1', [n.salle_id]);
      if (s.dispo !== 'Disponible') fail(409, `La salle ${s.nom} est indisponible`);
      const e = await one(`SELECT COUNT(*)::int n FROM eleves WHERE classe_id=$1 AND deleted=FALSE AND statut='inscrit'`, [n.classe_id]);
      if (groupe === 'Classe entière' && s.cap < e.n) fail(409, `La salle ${s.nom} (${s.cap} places) est trop petite pour ${e.n} élèves`);
      if (m.type_salle && m.type_salle !== 'Classe' && s.type !== m.type_salle
        && await one(`SELECT 1 FROM salles WHERE school_id=$1 AND deleted=FALSE AND type=$2 AND dispo='Disponible'`, [sid, m.type_salle])) {
        fail(409, `${m.nom} se déroule dans une salle de type « ${m.type_salle} »`);
      }
    }
    // Nombre de séances hebdomadaires prévu au programme
    const prevu = { Cours: m.seances_cours, TD: m.seances_td, TP: m.seances_tp }[type];
    if (prevu != null && (ch('matiere_id') || ch('classe_id') || ch('type') || ch('groupe'))) {
      const deja = await one(`SELECT COUNT(*)::int n FROM emplois WHERE classe_id=$1 AND matiere_id=$2 AND type=$3 AND annee_scolaire=$4 AND deleted=FALSE AND id<>$5
        AND (groupe=$6 OR groupe='Classe entière' OR $6='Classe entière')`, [n.classe_id, n.matiere_id, type, AN, id, groupe]);
      if (deja.n >= prevu) fail(409, `${m.nom} : ${prevu} séance(s) de ${type} par semaine prévue(s) au programme, déjà planifiée(s)`);
    }
    // Service hebdomadaire de l'enseignant
    const plusLong = !existing || min(n.fin) - min(n.debut) > min(existing.fin) - min(existing.debut);
    if (ch('enseignant_id') || plusLong) {
      const u = await one('SELECT nom, heures_max FROM users WHERE id=$1', [n.enseignant_id]);
      const h = await one('SELECT COALESCE(SUM(EXTRACT(EPOCH FROM (fin - debut)) / 3600), 0)::float h FROM emplois WHERE enseignant_id=$1 AND annee_scolaire=$2 AND deleted=FALSE AND id<>$3', [n.enseignant_id, AN, id]);
      const total = h.h + (min(n.fin) - min(n.debut)) / 60;
      if (u.heures_max && total > u.heures_max) fail(409, `${u.nom} dépasserait son service (${total} h pour ${u.heures_max} h maximum)`);
    }
  },

  async paiements({ n, ch, existing }) { // la création passe par la route dédiée (reçu numéroté)
    if (existing) await verifierPaiement({ ...n, id: existing.id }, ch('montant') || ch('eleve_id'), ch('date'));
  },

  async depenses({ n, ch }) {
    if (ch('date') && String(n.date).slice(0, 10) > aujourdhui()) fail(400, 'Une dépense ne peut pas être datée dans le futur');
    if (ch('montant') && !(n.montant > 0)) fail(400, 'Le montant doit être positif');
  },

  async frais({ n, ch }) {
    if (ch('niveau') && n.niveau !== 'Tous' && !NIVEAUX.includes(n.niveau)) fail(400, 'Niveau inconnu');
    if (!(+n.scolarite >= 0) || !(+(n.inscription || 0) >= 0)) fail(400, 'Les montants doivent être positifs');
    if (n.nb_tranches != null && !(n.nb_tranches >= 1 && n.nb_tranches <= 10)) fail(400, 'Entre 1 et 10 tranches');
  },

  async absences_enseignants({ n, ch, id }) {
    const d = String(n.date).slice(0, 10);
    if (ch('date') && dimanche(d)) fail(400, 'Pas de cours le dimanche');
    if (n.remplacant_id && +n.remplacant_id === +n.enseignant_id) fail(400, 'Un enseignant ne peut pas se remplacer lui-même');
    if (ch('date') || ch('enseignant_id')) await doublon('SELECT 1 FROM absences_enseignants WHERE enseignant_id=$1 AND date=$2 AND deleted=FALSE AND id<>$3', [n.enseignant_id, d, id], 'Absence déjà enregistrée pour cet enseignant à cette date');
    if (n.remplacant_id && (ch('remplacant_id') || ch('date'))) await doublon('SELECT 1 FROM absences_enseignants WHERE enseignant_id=$1 AND date=$2 AND deleted=FALSE', [n.remplacant_id, d], 'Le remplaçant est lui-même absent ce jour-là');
    if (ch('nb_heures') && n.nb_heures != null && !(n.nb_heures > 0 && n.nb_heures <= 10)) fail(400, 'Nombre d\'heures entre 0,5 et 10');
  }
};

/** Paiement : date réelle et montant ne dépassant pas le reste dû. */
export async function verifierPaiement(p, montantChange = true, dateChange = true) {
  if (dateChange && String(p.date).slice(0, 10) > aujourdhui()) fail(400, 'Un paiement ne peut pas être daté dans le futur');
  if (!montantChange) return;
  const { situationEleve } = await import('./metier.js');
  const eleve = await one('SELECT * FROM eleves WHERE id=$1', [p.eleve_id]);
  const s = await situationEleve(eleve, p.annee_scolaire || AN);
  if (!s.frais.grille) return; // pas de grille tarifaire : rien à comparer
  const ancien = p.id ? +(await one('SELECT montant FROM paiements WHERE id=$1 AND eleve_id=$2', [p.id, p.eleve_id]))?.montant || 0 : 0;
  const reste = +(s.du - (s.paye - ancien)).toFixed(2);
  if (reste <= 0) fail(409, 'Les frais de cet élève sont entièrement réglés');
  if (+p.montant > reste) fail(409, `Le montant dépasse le reste à payer (${reste} TND)`);
}

export async function controlerLogique(table, data, existing, schoolId) {
  const regle = REGLES[table];
  if (!regle) return;
  const n = { ...existing, ...data };
  const simple = v => (v == null ? '' : /^\d{2}:\d{2}/.test(String(v)) ? hm(v) : String(v));
  const ch = k => !existing || (k in data && simple(data[k]) !== simple(existing[k]));
  await regle({ n, ch, data, existing, id: existing?.id ?? -1, sid: schoolId });
}
