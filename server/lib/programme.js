/* Programme type d’une école primaire : matières, niveaux, coefficients,
   nombre de séances hebdomadaires (1 h 30) de cours, TD et TP. */
export const NIVEAUX = ['CP', 'CE1', 'CE2', 'CM1', 'CM2'];
export const SECTIONS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
export const DOMAINES = ['Langues', 'Mathématiques et sciences', 'Sciences humaines', 'Arts et sport', 'Technologie'];
export const TYPES_SEANCE = ['Cours', 'TD', 'TP', 'Soutien'];
export const GROUPES = ['Classe entière', 'Groupe 1', 'Groupe 2'];
export const JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
export const CRENEAUX = [['08:30', '10:00'], ['10:15', '11:45'], ['14:00', '15:30'], ['15:45', '17:15']];
/** Créneaux de la semaine : 4 par jour du lundi au vendredi, 2 le samedi matin. */
export const SEMAINE = JOURS.flatMap(j => CRENEAUX.map((c, i) => ({ jour: j, i, debut: c[0], fin: c[1] })).filter(x => j !== 'Samedi' || x.i < 2));

const m = (nom, domaine, niveau, coef, seances_cours, seances_td = 0, seances_tp = 0, type_salle = 'Classe') => ({ nom, domaine, niveau, coef, seances_cours, seances_td, seances_tp, type_salle });
export const PROGRAMME = [
  m('Arabe', 'Langues', 'Tous', 3, 3, 1),
  m('Français', 'Langues', 'Tous', 3, 2, 1),
  m('Anglais', 'Langues', 'CE2,CM1,CM2', 1.5, 1),
  m('Mathématiques', 'Mathématiques et sciences', 'Tous', 3, 2, 1),
  m('Éveil scientifique', 'Mathématiques et sciences', 'Tous', 2, 1, 0, 1),
  m('Histoire-Géographie', 'Sciences humaines', 'CM1,CM2', 1.5, 1),
  m('Éducation civique', 'Sciences humaines', 'CM1,CM2', 1, 1),
  m('Éducation islamique', 'Sciences humaines', 'Tous', 1, 1),
  m('Éducation artistique', 'Arts et sport', 'Tous', 1, 1),
  m('Éducation physique', 'Arts et sport', 'Tous', 1, 1, 0, 0, 'Sport'),
  m('Informatique', 'Technologie', 'CE2,CM1,CM2', 1, 0, 0, 1, 'Laboratoire')
];

/** La matière est-elle enseignée à ce niveau ? (niveau = « Tous » ou liste « CE2,CM1 ») */
export const concerne = (matiere, niveau) => matiere.niveau === 'Tous' || String(matiere.niveau).split(',').includes(niveau);
export const trimestreDuJour = (d = new Date()) => { const mo = d.getMonth(); return mo >= 8 ? 1 : mo <= 2 ? 2 : 3; };
