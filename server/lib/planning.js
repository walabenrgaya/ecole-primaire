/* Construction automatique de l'emploi du temps d'une classe (calcul pur, sans base). */
import { SEMAINE, concerne } from './programme.js';

const h = v => String(v).slice(0, 5);
const heures = e => { const [a, b, c, d] = [...h(e.debut).split(':'), ...h(e.fin).split(':')].map(Number); return (c * 60 + d - a * 60 - b) / 60; };
const chevauche = (e, s) => e.jour === s.jour && h(e.debut) < s.fin && s.debut < h(e.fin);
const ENTIERE = 'Classe entière';

/**
 * Place les séances manquantes (cours, TD, TP) de la classe selon le programme.
 * - aucun conflit de classe, d'enseignant ni de salle ;
 * - service hebdomadaire de l'enseignant respecté ;
 * - si la salle spécialisée est trop petite, le TP se fait par groupes : pendant que
 *   le groupe 1 est en TP, le groupe 2 est en TD, puis on inverse (pas d'heure creuse).
 * @returns {{creneaux: object[], nonPlacees: string[]}}
 */
export function planifierClasse({ classe, effectif, matieres, salles, profs, emplois }) {
  const em = [...emplois];
  const creneaux = [], nonPlacees = [];
  const ensDe = m => m.enseignant_id || classe.enseignant_titulaire_id;
  const service = id => em.filter(e => e.enseignant_id === id).reduce((t, e) => t + heures(e), 0);
  const depasse = (id, n = 1) => { const p = profs.get(id); return p.heures_max && service(id) + 1.5 * n > p.heures_max; };
  const profLibre = (id, c) => !em.some(e => e.enseignant_id === id && chevauche(e, c));
  const salleLibre = (id, c) => !em.some(e => e.salle_id === id && chevauche(e, c));
  const classeLibre = c => !em.some(e => e.classe_id === classe.id && chevauche(e, c));
  const speciale = m => m.type_salle && m.type_salle !== 'Classe' && salles.some(x => x.type === m.type_salle);
  const ordinaires = [...salles.filter(x => x.id === classe.salle_id), ...salles.filter(x => x.id !== classe.salle_id && x.type === 'Classe')];
  const candidates = (m, n) => (speciale(m) ? salles.filter(x => x.type === m.type_salle) : ordinaires).filter(x => x.cap >= n);
  const poser = (s, c, salle, groupe = ENTIERE) => {
    const row = { classe_id: classe.id, matiere_id: s.m.id, enseignant_id: ensDe(s.m), salle_id: salle.id, jour: c.jour, debut: c.debut, fin: c.fin, type: s.type, groupe };
    em.push(row); creneaux.push(row);
  };
  // Répartition équilibrée : pas deux fois la même matière le même jour, journées homogènes, samedi en dernier
  const cout = (c, ...ids) => {
    const jour = em.filter(e => e.classe_id === classe.id && e.jour === c.jour);
    return jour.filter(e => ids.includes(e.matiere_id)).length * 10 + jour.length * 1.5 + c.i * 0.3 + (c.jour === 'Samedi' ? 8 : 0);
  };
  const meilleurs = (possible, ...ids) => SEMAINE.filter(c => classeLibre(c) && possible(c)).sort((a, b) => cout(a, ...ids) - cout(b, ...ids));

  let aPlacer = [];
  for (const m of matieres.filter(x => concerne(x, classe.niveau))) {
    for (const [type, prevu] of [['Cours', m.seances_cours], ['TD', m.seances_td], ['TP', m.seances_tp]]) {
      const faites = em.filter(e => e.classe_id === classe.id && e.matiere_id === m.id && e.type === type && (e.groupe || ENTIERE) !== 'Groupe 2').length;
      for (let i = faites; i < (prevu || 0); i++) aPlacer.push({ m, type });
    }
  }
  const poids = s => (s.m.enseignant_id ? 2 : 0) + (speciale(s.m) ? 1 : 0);
  aPlacer.sort((a, b) => poids(b) - poids(a) || b.m.coef - a.m.coef);

  while (aPlacer.length) {
    const s = aPlacer.shift();
    const libelle = `${s.m.nom} (${s.type})`;
    const ens = ensDe(s.m);
    const prof = profs.get(ens);
    if (!prof) { nonPlacees.push(`${libelle} : aucun enseignant (référent de la matière ou titulaire de la classe)`); continue; }
    let salle = candidates(s.m, effectif);

    if (!salle.length && s.type !== 'Cours') {
      // Dédoublement en groupes, avec un TD d'un autre enseignant en parallèle
      const moitie = Math.ceil(effectif / 2);
      const petites = candidates(s.m, moitie);
      const pair = aPlacer.find(x => x.type === 'TD' && ensDe(x.m) !== ens && profs.has(ensDe(x.m)) && !depasse(ensDe(x.m), 2));
      if (petites.length && pair && !depasse(ens, 2)) {
        const ens2 = ensDe(pair.m);
        const sallesPour = c => {
          const s1 = petites.find(x => salleLibre(x.id, c));
          const s2 = s1 && candidates(pair.m, moitie).find(x => x.id !== s1.id && salleLibre(x.id, c));
          return s2 && [s1, s2];
        };
        const possibles = meilleurs(c => profLibre(ens, c) && profLibre(ens2, c) && sallesPour(c), s.m.id, pair.m.id);
        if (possibles.length >= 2) {
          possibles.slice(0, 2).forEach((c, k) => {
            const [s1, s2] = sallesPour(c);
            poser(s, c, s1, `Groupe ${k + 1}`);
            poser(pair, c, s2, `Groupe ${2 - k}`);
          });
          aPlacer = aPlacer.filter(x => x !== pair);
          continue;
        }
      }
    }
    if (!salle.length) { nonPlacees.push(`${libelle} : aucune salle assez grande pour ${effectif} élèves`); continue; }
    if (depasse(ens)) { nonPlacees.push(`${libelle} : service de ${prof.nom} complet (${prof.heures_max} h)`); continue; }
    const [c] = meilleurs(x => profLibre(ens, x) && salle.some(y => salleLibre(y.id, x)), s.m.id);
    if (!c) { nonPlacees.push(`${libelle} : aucun créneau libre (classe, enseignant ou salle)`); continue; }
    poser(s, c, salle.find(y => salleLibre(y.id, c)));
  }
  return { creneaux, nonPlacees };
}
