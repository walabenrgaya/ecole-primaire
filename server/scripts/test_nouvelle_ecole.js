/* =====================================================================
   SCÉNARIO COMPLET D'UNE NOUVELLE ÉCOLE
   Chaque fonctionnalité est réalisée par son responsable, et tentée par un
   rôle non responsable (qui doit être refusé).
   Usage : node scripts/test_nouvelle_ecole.js [URL_API]
   Uniquement sur une base LOCALE : l'école de test est supprimée à la fin.
   ===================================================================== */
import { MOTS_DE_PASSE, SUPERADMIN } from '../demo-accounts.js';
import pool from '../db.js';

const BASE = (process.argv[2] || 'http://localhost:5000').replace(/\/$/, '');
if (!/localhost|127\.0\.0\.1/.test(BASE)) { console.error('Ce scénario ne se lance que sur un serveur local.'); process.exit(1); }
const API = BASE + '/api';
let ok = 0, ko = 0;

async function call(token, method, path, body) {
  const res = await fetch(API + path, {
    method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  const type = res.headers.get('content-type') || '';
  return { status: res.status, type, data: type.includes('json') ? await res.json() : await res.arrayBuffer() };
}
const check = (nom, cond, r) => { if (cond) { ok++; console.log(`  ✔ ${nom}`); } else { ko++; console.log(`  ✘ ${nom}${r ? ` → ${r.status} ${JSON.stringify(r.data).slice(0, 160)}` : ''}`); } };
const fait = async (nom, token, method, path, body, attendu = [200, 201]) => { const r = await call(token, method, path, body); check(nom, attendu.includes(r.status), r); return r.data; };
const refuse = async (nom, token, method, path, body) => { const r = await call(token, method, path, body); check(`refusé : ${nom}`, r.status === 403, r); };
const login = async (email, password, school_id) => (await call(null, 'POST', '/auth/login', { email, password, school_id })).data.token;
/** Date à n jours d’aujourd’hui, jamais un dimanche. */
const jour = n => { const d = new Date(Date.now() + n * 864e5); if (d.getDay() === 0) d.setDate(d.getDate() + (n > 0 ? 1 : -1)); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const section = t => console.log(`\n${t}`);

const sfx = Date.now().toString(36);
const mail = x => `${x}.${sfx}@exemple-demo.tn`;
let schoolId = null;

try {
  section('1. Ouverture de l\'école (demande puis validation par le super-admin)');
  const sup = await login(SUPERADMIN.email, MOTS_DE_PASSE.superadmin, 'plateforme');
  const dem = await fait('demande avec tout le personnel', sup, 'POST', '/saas/schools', {
    ecole: { name: `École Parcours ${sfx}`, ville: 'Mahdia', capacite: 120 }, demandeur: { nom: 'Mme Parcours', email: mail('demandeur') },
    personnel: [
      { role: 'admin', nom: 'Mme Admin Parcours', email: mail('admin') }, { role: 'directeur', nom: 'M. Directeur Parcours', email: mail('directeur') },
      { role: 'comptable', nom: 'Mme Comptable Parcours', email: mail('comptable') },
      { role: 'enseignant', nom: 'M. Prof Principal', email: mail('prof1'), specialite: 'Généraliste' },
      { role: 'enseignant', nom: 'Mme Prof Anglais', email: mail('prof2'), specialite: 'Anglais' }
    ]
  });
  schoolId = dem.school.id;
  const val = await fait('validation', sup, 'POST', `/saas/schools/${schoolId}/valider`, { statut: 'active' });
  const T = {};
  for (const [k, e] of [['admin', 'admin'], ['directeur', 'directeur'], ['comptable', 'comptable'], ['prof1', 'prof1'], ['prof2', 'prof2']]) {
    const i = val.identifiants.find(x => x.email === mail(e));
    T[k] = await login(i.email, i.motDePasse, String(schoolId));
    check(`connexion ${k}`, !!T[k]);
  }
  const users = (await call(T.admin, 'GET', '/users?role=enseignant')).data;
  const prof1 = users.find(u => u.email === mail('prof1')), prof2 = users.find(u => u.email === mail('prof2'));

  section('2. École vide : aucun écran ne doit échouer');
  for (const t of ['general', 'finances', 'pedagogie', 'absences', 'enseignants', 'inscriptions', 'communication', 'ressources', 'risques', 'strategie']) {
    const r = await call(T.directeur, 'GET', `/bi/${t}`); check(`tableau BI « ${t} » sur école vide`, r.status === 200, r);
  }
  for (const e of ['classes', 'matieres', 'salles', 'eleves', 'notes', 'absences', 'emplois', 'paiements', 'frais', 'devoirs', 'annonces', 'evenements', 'preinscriptions', 'messages', 'notifications', 'journal', 'envois', 'finances/impayes']) {
    const r = await call(T.admin, 'GET', `/${e}`); check(`liste « ${e} »`, r.status === 200, r);
  }

  section('3. ADMINISTRATEUR : salles, matières, classes, emploi du temps');
  const salle = await fait('crée une salle', T.admin, 'POST', '/salles', { nom: 'Salle 1', cap: 30 });
  const maths = await fait('crée la matière Mathématiques', T.admin, 'POST', '/matieres', { nom: 'Mathématiques', coef: 3, niveau: 'Tous' });
  const anglais = await fait('crée la matière Anglais', T.admin, 'POST', '/matieres', { nom: 'Anglais', coef: 1.5, niveau: 'Tous', enseignant_id: prof2.id });
  const classe = await fait('crée une classe avec son titulaire', T.admin, 'POST', '/classes', { niveau: 'CE1', section: 'A', cap: 2, enseignant_titulaire_id: prof1.id, salle_id: salle.id });
  const cr = { classe_id: classe.id, matiere_id: maths.id, enseignant_id: prof1.id, salle_id: salle.id, jour: 'Lundi', debut: '08:30', fin: '10:00' };
  const creneau = await fait('ajoute un cours à l\'emploi du temps', T.admin, 'POST', '/emplois', cr);
  await fait('ajoute le cours d\'anglais', T.admin, 'POST', '/emplois', { ...cr, matiere_id: anglais.id, enseignant_id: prof2.id, jour: 'Mardi' });
  await fait('modifie un cours', T.admin, 'PUT', `/emplois/${creneau.id}`, { debut: '08:30', fin: '09:30' });
  await fait('conflit détecté (classe/enseignant/salle déjà occupés)', T.admin, 'POST', '/emplois', cr, [409]);
  await fait('un parent ne peut pas être affecté comme enseignant', T.admin, 'POST', '/emplois', { ...cr, jour: 'Jeudi', enseignant_id: (await call(T.admin, 'GET', '/users?role=comptable')).data[0].id }, [400]);
  await refuse('emploi du temps par le directeur', T.directeur, 'POST', '/emplois', { ...cr, jour: 'Jeudi' });
  await refuse('emploi du temps par un enseignant', T.prof1, 'POST', '/emplois', { ...cr, jour: 'Jeudi' });
  await refuse('classe par le comptable', T.comptable, 'POST', '/classes', { niveau: 'CP', section: 'A', cap: 20 });
  await refuse('matière par un enseignant', T.prof1, 'POST', '/matieres', { nom: 'X', coef: 1, niveau: 'Tous' });

  section('4. COMPTABLE : tarifs, inscriptions');
  const frais = (await call(T.comptable, 'GET', '/frais')).data;
  check('grille tarifaire par défaut présente', frais.length === 1);
  await fait('modifie la grille tarifaire', T.comptable, 'PUT', `/frais/${frais[0].id}`, { scolarite: 900, inscription: 100 });
  await refuse('tarifs par un enseignant', T.prof1, 'PUT', `/frais/${frais[0].id}`, { scolarite: 1 });
  await fait('pré-inscription en ligne (parent)', null, 'POST', '/preinscriptions', { school_id: schoolId, nom: 'Test', prenom: 'Amine', naissance: '2019-03-03', niveau_demande: 'CE1', parent_nom: 'Mme Test Parent', parent_email: mail('parent') });
  const pre = (await call(T.comptable, 'GET', '/preinscriptions?statut=en_attente')).data[0];
  await refuse('validation d\'inscription par un enseignant', T.prof1, 'POST', `/preinscriptions/${pre.id}/valider`, {});
  const ins = await fait('valide l\'inscription (classe automatique, compte parent créé)', T.comptable, 'POST', `/preinscriptions/${pre.id}/valider`, {});
  check('élève affecté à la classe du niveau', ins.eleve?.classe_id === classe.id);
  const eleve = ins.eleve;
  T.parent = await login(ins.identifiants.email, ins.identifiants.motDePasse, String(schoolId));
  check('connexion parent', !!T.parent);
  const e2 = await fait('ajoute un 2e élève', T.comptable, 'POST', '/eleves', { nom: 'Deux', prenom: 'Sana', naissance: '2019-05-05', genre: 'F', classe_id: classe.id });
  await fait('classe pleine : 3e élève refusé (capacité 2)', T.comptable, 'POST', '/eleves', { nom: 'Trois', prenom: 'Ali', naissance: '2019-05-05', classe_id: classe.id }, [409]);

  section('5. ADMINISTRATEUR : compte élève');
  await fait('compte élève sans dossier refusé', T.admin, 'POST', '/users', { nom: 'Sans dossier', email: mail('sansdossier'), password: 'Eleve#2026x', role: 'eleve' }, [400]);
  await fait('crée le compte de l\'élève', T.admin, 'POST', '/users', { nom: 'Amine Test', email: mail('eleve'), password: 'Eleve#2026x', role: 'eleve', eleve_id: eleve.id });
  T.eleve = await login(mail('eleve'), 'Eleve#2026x', String(schoolId));
  check('connexion élève', !!T.eleve);
  await refuse('création de compte par le directeur', T.directeur, 'POST', '/users', { nom: 'xx', email: mail('x'), password: 'Motdepasse1', role: 'admin' });
  check('l\'élève voit son emploi du temps', (await call(T.eleve, 'GET', '/emplois')).data.length === 2);
  check('le parent voit l\'emploi du temps de son enfant', (await call(T.parent, 'GET', '/emplois')).data.length === 2);

  section('6. ENSEIGNANT : notes, devoirs, contrôles, absences');
  for (const [ev, n] of [['Contrôle continu', 14], ['Examen', 16]]) await fait(`note ${ev}`, T.prof1, 'POST', '/notes', { eleve_id: eleve.id, matiere_id: maths.id, eval: ev, trimestre: 1, note: n });
  await fait('l\'enseignant d\'anglais note l\'anglais', T.prof2, 'POST', '/notes', { eleve_id: eleve.id, matiere_id: anglais.id, eval: 'Examen', trimestre: 1, note: 10 });
  await refuse('le titulaire note l\'anglais', T.prof1, 'POST', '/notes', { eleve_id: eleve.id, matiere_id: anglais.id, eval: 'Examen', trimestre: 1, note: 20 });
  await fait('note en double refusée', T.prof1, 'POST', '/notes', { eleve_id: eleve.id, matiere_id: maths.id, eval: 'Examen', trimestre: 1, note: 5 }, [409]);
  await refuse('note par l\'administrateur', T.admin, 'POST', '/notes', { eleve_id: eleve.id, matiere_id: maths.id, eval: 'Examen', trimestre: 2, note: 5 });
  await refuse('note par le parent', T.parent, 'POST', '/notes', { eleve_id: eleve.id, matiere_id: maths.id, eval: 'Examen', trimestre: 2, note: 20 });
  const demain = jour(5);
  const devoir = await fait('publie un devoir', T.prof1, 'POST', '/devoirs', { titre: 'Exercices', matiere_id: maths.id, classe_id: classe.id, date_remise: demain, bareme: 20, corrige: 'REPONSE SECRETE' });
  const vuEleve = (await call(T.eleve, 'GET', '/devoirs')).data[0];
  check('le corrigé est caché à l\'élève avant la date de remise', vuEleve && !vuEleve.corrige);
  await refuse('devoir par le directeur', T.directeur, 'POST', '/devoirs', { titre: 'x', matiere_id: maths.id, classe_id: classe.id, date_remise: demain });
  await fait('planifie un contrôle', T.prof1, 'POST', '/evenements', { categorie: 'Contrôle', titre: 'Contrôle 1', date: demain, debut: '08:30', fin: '09:15', classe_id: classe.id, matiere_id: maths.id });
  const abs = await fait('saisit une absence', T.prof1, 'POST', '/absences', { eleve_id: eleve.id, date: jour(0), type: 'Absence', creneau: 'Matinée' });
  await refuse('absence saisie par le parent', T.parent, 'POST', '/absences', { eleve_id: eleve.id, date: demain });

  section('7. ÉLÈVE : dépôt du devoir');
  await refuse('dépôt par le parent', T.parent, 'POST', `/devoirs/${devoir.id}/rendre`, { contenu: 'x' });
  const rendu = await fait('rend son devoir', T.eleve, 'POST', `/devoirs/${devoir.id}/rendre`, { contenu: 'Mon travail' });
  await refuse('l\'élève note son devoir', T.eleve, 'PUT', `/devoirs_rendus/${rendu.id}/noter`, { note: 20 });
  await refuse('un autre enseignant note ce devoir', T.prof2, 'PUT', `/devoirs_rendus/${rendu.id}/noter`, { note: 5 });
  await fait('l\'enseignant du devoir note', T.prof1, 'PUT', `/devoirs_rendus/${rendu.id}/noter`, { note: 15, commentaire: 'Bien' });

  section('8. PARENT : suivi');
  check('voit les notes de son enfant', (await call(T.parent, 'GET', '/notes')).data.length === 3);
  await fait('justifie l\'absence', T.parent, 'POST', `/absences/${abs.id}/justifier`, { justification: 'Fièvre' });
  await fait('marque le devoir « vu »', T.parent, 'POST', `/devoirs_rendus/${rendu.id}/vu`);
  await refuse('le parent valide sa propre justification', T.parent, 'POST', `/absences/${abs.id}/valider`, { validee: true });
  await refuse('enseignant d\'une autre classe… (parent) : paiement', T.parent, 'POST', '/paiements', { eleve_id: eleve.id, montant: 10, mode: 'Espèces' });
  await fait('écrit à l\'enseignant de son enfant', T.parent, 'POST', '/messages', { a_id: prof1.id, objet: 'Rendez-vous', corps: 'Bonjour', categorie: 'demande', eleve_id: eleve.id });
  const ch = (await call(T.parent, 'GET', `/bulletin/${eleve.id}?trimestre=1`)).data;
  // maths : 14*0,4 + 16*0,6 = 15,2 (coef 3) ; anglais : 10 (coef 1,5) → 13,47
  check(`bulletin : moyenne pondérée exacte (${ch.moyenneGenerale})`, ch.moyenneGenerale === 13.47);
  const pdf = await call(T.parent, 'GET', `/bulletin/${eleve.id}?trimestre=1&format=pdf`);
  check('bulletin PDF', pdf.status === 200 && pdf.type.includes('pdf'), pdf);
  check('un parent ne voit pas le bulletin d\'un autre élève', (await call(T.parent, 'GET', `/bulletin/${e2.id}`)).status === 404);

  section('9. DIRECTION : absences, examens, vacances, annonces, remplacements');
  await fait('le directeur valide la justification', T.directeur, 'POST', `/absences/${abs.id}/valider`, { validee: true });
  await fait('planifie un examen', T.directeur, 'POST', '/evenements', { categorie: 'Examen', titre: 'Examen', date: jour(9), debut: '08:30', fin: '10:00', classe_id: classe.id, matiere_id: maths.id });
  await fait('publie des vacances', T.directeur, 'POST', '/evenements', { categorie: 'Vacances', titre: 'Vacances', date: '2027-03-22', date_fin: '2027-04-04' });
  const an = await fait('publie une annonce', T.directeur, 'POST', '/annonces', { titre: 'Bienvenue', contenu: 'Bonne année', cible: 'tous' });
  await fait('annonce immuable', T.admin, 'PUT', `/annonces/${an.id}`, { titre: 'x' }, [409]);
  await refuse('annonce par un enseignant', T.prof1, 'POST', '/annonces', { titre: 'x', contenu: 'y' });
  await fait('enregistre l\'absence d\'un enseignant et son remplaçant', T.directeur, 'POST', '/absences_enseignants', { enseignant_id: prof1.id, date: demain, nb_heures: 3, remplacant_id: prof2.id });
  await refuse('absence enseignant saisie par un enseignant', T.prof2, 'POST', '/absences_enseignants', { enseignant_id: prof1.id, date: demain });

  section('10. COMPTABLE : paiements, reçus, relances, dépenses');
  const pay = await fait('encaisse un paiement', T.comptable, 'POST', '/paiements', { eleve_id: eleve.id, montant: 400, mode: 'Espèces' });
  check(`solde mis à jour (1000 − 400 = ${pay.situation?.reste})`, pay.situation?.reste === 600);
  check('message automatique au parent', (await call(T.parent, 'GET', '/messages')).data.inbox.some(m => m.categorie === 'paiement'));
  const recu = await call(T.parent, 'GET', `/paiements/${pay.paiement.id}/recu.pdf`);
  check('reçu PDF téléchargé par le parent', recu.status === 200 && recu.type.includes('pdf'), recu);
  await refuse('paiement par le directeur', T.directeur, 'POST', '/paiements', { eleve_id: eleve.id, montant: 10, mode: 'Espèces' });
  await fait('relance un impayé', T.comptable, 'POST', `/finances/relancer/${eleve.id}`);
  await fait('enregistre une dépense', T.comptable, 'POST', '/depenses', { date: jour(0), categorie: 'Fournitures', montant: 120 });
  await refuse('dépense par un enseignant', T.prof1, 'POST', '/depenses', { date: demain, categorie: 'x', montant: 1 });
  await refuse('BI financier par un enseignant', T.prof1, 'GET', '/bi/finances');
  check('le comptable voit le tableau financier', (await call(T.comptable, 'GET', '/bi/finances')).status === 200);

  section('11. BI avec données et isolation');
  const g = (await call(T.directeur, 'GET', '/bi/general?refresh=1')).data;
  check(`BI : 2 élèves, 2 enseignants (${g.kpis?.eleves}, ${g.kpis?.enseignants})`, g.kpis?.eleves === 2 && g.kpis?.enseignants === 2);
  for (const t of ['finances', 'pedagogie', 'absences', 'enseignants', 'inscriptions', 'communication', 'ressources', 'risques', 'strategie']) { const r = await call(T.directeur, 'GET', `/bi/${t}`); check(`tableau BI « ${t} »`, r.status === 200, r); }
  check('aucune donnée des autres écoles', (await call(T.admin, 'GET', '/eleves')).data.every(e => e.school_id === schoolId));

  section('12. Supports de cours et TD');
  const sup1 = await fait('l’enseignant dépose un TD', T.prof1, 'POST', '/supports', { type: 'TD', titre: 'TD n°1', contenu: 'Exercice 1', matiere_id: maths.id, classe_id: classe.id, trimestre: 1 });
  await refuse('TD dans une matière non enseignée', T.prof1, 'POST', '/supports', { type: 'TD', titre: 'TD', contenu: 'x', matiere_id: anglais.id, classe_id: classe.id });
  await refuse('support par l’administrateur', T.admin, 'POST', '/supports', { type: 'TD', titre: 'TD', contenu: 'x', matiere_id: maths.id, classe_id: classe.id });
  await refuse('support par l’élève', T.eleve, 'POST', '/supports', { type: 'TD', titre: 'TD', contenu: 'x', matiere_id: maths.id, classe_id: classe.id });
  await refuse('un autre enseignant modifie ce TD', T.prof2, 'PUT', `/supports/${sup1.id}`, { titre: 'x' });
  await fait('support vide refusé', T.prof1, 'POST', '/supports', { type: 'Cours', titre: 'Vide', matiere_id: maths.id, classe_id: classe.id }, [400]);
  await fait('lien dangereux refusé', T.prof1, 'POST', '/supports', { type: 'Cours', titre: 'Lien', lien: 'javascript:alert(1)', matiere_id: maths.id, classe_id: classe.id }, [400]);
  for (const r of ['eleve', 'parent', 'directeur']) check(`le TD est visible : ${r}`, (await call(T[r], 'GET', '/supports')).data.some(x => x.id === sup1.id));
  check('le comptable ne voit pas les supports', !(await call(T.comptable, 'GET', '/supports')).data.length);
  check('l’élève est notifié du support', (await call(T.eleve, 'GET', '/notifications')).data.list.some(n => n.titre === 'Nouveau support : TD'));

  section('13. Logique : saisies incohérentes refusées');
  const ko4 = (nom, t, path, body, codes = [400, 409]) => fait(nom, t, 'POST', path, body, codes);
  await ko4('classe en double', T.admin, '/classes', { niveau: 'CE1', section: 'a', cap: 20 });
  await ko4('section fantaisiste', T.admin, '/classes', { niveau: 'CE1', section: 'zzz 12', cap: 20 });
  await ko4('enseignant titulaire de deux classes', T.admin, '/classes', { niveau: 'CP', section: 'A', cap: 20, enseignant_titulaire_id: prof1.id });
  await ko4('classe plus grande que sa salle', T.admin, '/classes', { niveau: 'CP', section: 'A', cap: 35, salle_id: salle.id });
  await fait('capacité inférieure à l’effectif', T.admin, 'PUT', `/classes/${classe.id}`, { cap: 1 }, [409]);
  await ko4('matière en double', T.admin, '/matieres', { nom: ' mathématiques ', coef: 1, niveau: 'CP' });
  await ko4('niveau inconnu', T.admin, '/matieres', { nom: 'Chimie', coef: 1, niveau: '6e' });
  await ko4('coefficient absurde', T.admin, '/matieres', { nom: 'Chimie', coef: 99, niveau: 'Tous' });
  await ko4('salle en double', T.admin, '/salles', { nom: 'SALLE 1', cap: 30 });
  await ko4('élève né dans le futur', T.comptable, '/eleves', { nom: 'Futur', prenom: 'Bébé', naissance: '2030-01-01' });
  await ko4('élève de 40 ans', T.comptable, '/eleves', { nom: 'Adulte', prenom: 'Grand', naissance: '1986-01-01' });
  await ko4('élève inscrit deux fois', T.comptable, '/eleves', { nom: 'deux', prenom: 'SANA', naissance: '2019-05-05' });
  await ko4('pré-inscription d’un adulte', null, '/preinscriptions', { school_id: schoolId, nom: 'Adulte', prenom: 'Grand', naissance: '1990-03-03', niveau_demande: 'CP', parent_nom: 'Parent', parent_email: mail('z') });
  await ko4('absence future', T.prof1, '/absences', { eleve_id: eleve.id, date: demain });
  await ko4('absence en double', T.prof1, '/absences', { eleve_id: eleve.id, date: jour(0), type: 'Absence', creneau: 'Journée entière' });
  await ko4('absence un dimanche', T.prof1, '/absences', { eleve_id: eleve.id, date: '2026-09-20' });
  await ko4('devoir à rendre dans le passé', T.prof1, '/devoirs', { titre: 'x', matiere_id: maths.id, classe_id: classe.id, date_remise: '2026-09-20' });
  await ko4('note du trimestre 3 en avance', T.prof1, '/notes', { eleve_id: eleve.id, matiere_id: maths.id, eval: 'Examen', trimestre: 3, note: 5 });
  await ko4('contrôle dans le passé', T.prof1, '/evenements', { categorie: 'Contrôle', titre: 'c', date: '2026-09-21', classe_id: classe.id, matiere_id: maths.id });
  await ko4('paiement supérieur au reste dû', T.comptable, '/paiements', { eleve_id: eleve.id, montant: 99999, mode: 'Espèces' });
  await ko4('paiement futur', T.comptable, '/paiements', { eleve_id: eleve.id, montant: 10, mode: 'Espèces', date: demain });
  await ko4('dépense future', T.comptable, '/depenses', { date: demain, categorie: 'x', montant: 5 });
  await ko4('enseignant remplacé par lui-même', T.directeur, '/absences_enseignants', { enseignant_id: prof2.id, date: jour(6), nb_heures: 2, remplacant_id: prof2.id });
  await ko4('cours à 3 h du matin', T.admin, '/emplois', { ...cr, jour: 'Jeudi', debut: '03:00', fin: '04:30' });
  await ko4('cours en demi-groupe', T.admin, '/emplois', { ...cr, jour: 'Jeudi', type: 'Cours', groupe: 'Groupe 1' });

  section('14. Programme type, TD/TP et génération de l’emploi du temps');
  await refuse('programme chargé par un enseignant', T.prof1, 'POST', '/programme/charger');
  const prog = await fait('charge le programme type', T.admin, 'POST', '/programme/charger');
  check(`matières ajoutées et complétées (${prog.ajoutees} + ${prog.completees})`, prog.ajoutees === 9 && prog.completees === 2);
  const mats = (await call(T.admin, 'GET', '/matieres')).data;
  const hg = mats.find(m => m.nom === 'Histoire-Géographie'), eveil = mats.find(m => m.nom === 'Éveil scientifique');
  await ko4('Histoire-Géographie en CE1 (hors programme)', T.admin, '/emplois', { ...cr, jour: 'Jeudi', matiere_id: hg.id });
  await ko4('TP non prévu au programme', T.admin, '/emplois', { ...cr, jour: 'Jeudi', type: 'TP' });
  await fait('TD du groupe 1', T.admin, 'POST', '/emplois', { ...cr, jour: 'Jeudi', type: 'TD', groupe: 'Groupe 1' });
  await fait('TP du groupe 2 en parallèle (autre enseignant, autre salle)', T.admin, 'POST', '/emplois', { ...cr, jour: 'Jeudi', type: 'TP', groupe: 'Groupe 2', matiere_id: eveil.id, enseignant_id: prof2.id, salle_id: null });
  await ko4('cours en classe entière pendant les groupes', T.admin, '/emplois', { ...cr, jour: 'Jeudi', enseignant_id: prof2.id, salle_id: null, matiere_id: mats.find(m => m.nom === 'Éducation artistique').id });
  const groupe = (await call(T.admin, 'GET', '/eleves')).data.find(e => e.id === eleve.id).groupe;
  check('groupe de TD attribué automatiquement', /^Groupe [12]$/.test(groupe));
  check('l’élève ne voit que les séances de son groupe', (await call(T.eleve, 'GET', '/emplois')).data.every(e => ['Classe entière', groupe].includes(e.groupe)));
  await refuse('génération par le directeur', T.directeur, 'POST', '/emplois/generer', { classe_id: classe.id });
  const gen = await fait('génère l’emploi du temps', T.admin, 'POST', '/emplois/generer', { classe_id: classe.id });
  check(`séances placées (${gen.crees}), non placées expliquées (${gen.nonPlacees?.length})`, gen.crees >= 8);
  const edt = (await call(T.admin, 'GET', '/emplois')).data;
  const conflit = edt.some((a, i) => edt.some((b, k) => k > i && a.jour === b.jour && a.debut < b.fin && b.debut < a.fin && (a.enseignant_id === b.enseignant_id || (a.salle_id && a.salle_id === b.salle_id))));
  check('aucun conflit d’enseignant ni de salle', !conflit);
  check('aucune matière hors programme', edt.every(e => e.matiere_id !== hg.id));
  check('deuxième génération : rien en double', (await call(T.admin, 'POST', '/emplois/generer', { classe_id: classe.id })).data.crees === 0);
} catch (e) {
  ko++; console.error('Scénario interrompu :', e);
} finally {
  if (schoolId) {
    // Nettoyage de l'école de test (base locale uniquement)
    for (const t of ['devoirs_rendus', 'devoirs', 'supports', 'notes', 'absences', 'paiements', 'evenements', 'emplois', 'preinscriptions', 'messages', 'notifications', 'envois', 'eleves']) await pool.query(`DELETE FROM ${t} WHERE school_id = $1`, [schoolId]);
    await pool.query('DELETE FROM schools WHERE id = $1', [schoolId]);
  }
  console.log(`\nRésultat : ${ok} réussi(s), ${ko} échec(s)`);
  process.exit(ko ? 1 : 0);
}
