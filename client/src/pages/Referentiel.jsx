import React, { useState } from 'react';
import { BookPlus } from 'lucide-react';
import { useApp, useFetch, PageHead, Badge, Meter } from '../ui/core.jsx';
import { CrudTable } from '../ui/Crud.jsx';
import { post } from '../lib/api.js';
import { NIVEAUX, SECTIONS, DOMAINES, TYPES_SALLE, pct } from '../lib/format.js';

const isAdmin = u => u.role === 'admin';
const enseignant = { ref: '/users?role=enseignant', label_of: u => `${u.nom}${u.specialite ? ` – ${u.specialite}` : ''}` };

export function Classes() {
  const { user } = useApp();
  const fields = [
    { key: 'niveau', label: 'Niveau', type: 'select', options: NIVEAUX, required: true },
    { key: 'section', label: 'Section', type: 'select', options: SECTIONS, required: true },
    { key: 'cap', label: 'Capacité maximale', type: 'number', min: 1, max: 40, required: true },
    { key: 'enseignant_titulaire_id', label: 'Enseignant titulaire', ...enseignant },
    { key: 'salle_id', label: 'Salle attitrée', ref: '/salles', label_of: s => `${s.nom} (${s.cap} places)`, filter: s => s.type === 'Classe' && s.dispo === 'Disponible' }
  ];
  const columns = [
    { key: 'classe', label: 'Classe', render: c => <span className="cell-main">{c.niveau} {c.section}</span>, sort: c => `${NIVEAUX.indexOf(c.niveau)}${c.section}`, text: c => `${c.niveau} ${c.section}` },
    { key: 'titulaire_nom', label: 'Titulaire' },
    { key: 'salle_nom', label: 'Salle' },
    { key: 'effectif', label: 'Effectif', sort: c => c.effectif / c.cap, render: c => {
      const t = (c.effectif / c.cap) * 100;
      return <div style={{ minWidth: 150 }}><div className="row between small"><b>{c.effectif} / {c.cap}</b><span className="muted">{pct(t)}</span></div><Meter value={c.effectif} max={c.cap} tone={t >= 100 ? 'danger' : t < 60 ? 'warning' : ''} /></div>;
    } },
    { key: 'alerte', label: 'État', sort: false, render: c => {
      const t = (c.effectif / c.cap) * 100;
      return t >= 100 ? <Badge tone="danger" dot>Complète</Badge> : t >= 95 ? <Badge tone="warning" dot>Presque complète</Badge> : t < 60 ? <Badge tone="info" dot>Sous-remplie</Badge> : <Badge tone="success" dot>Normale</Badge>;
    } }
  ];
  return (
    <>
      <PageHead eyebrow="Scolarité" title="Classes" subtitle="Niveaux, sections, capacité et enseignant titulaire pour l'année en cours. Une classe contenant des élèves ne peut être supprimée qu'après réaffectation." />
      <CrudTable entity="classes" label="Classe" fields={fields} columns={columns} canWrite={isAdmin(user)} defaults={{ niveau: 'CP', section: 'A', cap: 25 }} initialSort={{ key: 'classe', dir: 'asc' }} />
    </>
  );
}

export function Matieres() {
  const { user } = useApp();
  const { toast, confirm } = useApp();
  const programme = useFetch('/programme');
  const [version, setVersion] = useState(0);
  const charger = async () => {
    if (!(await confirm({ title: 'Charger le programme type', message: 'Les matières absentes seront ajoutées et le nombre de séances des matières existantes sera complété s’il est vide. Vos coefficients et niveaux ne changent pas.', confirmLabel: 'Charger' }))) return;
    try {
      const r = await post('/programme/charger', {});
      toast(`${r.ajoutees} matière(s) ajoutée(s), ${r.completees} complétée(s)`);
      setVersion(v => v + 1);
    } catch (e) { toast(e.message, 'error'); }
  };
  const fields = [
    { key: 'nom', label: 'Matière', required: true, suggestions: (programme.data || []).map(m => m.nom) },
    { key: 'domaine', label: 'Domaine', type: 'select', options: DOMAINES },
    { key: 'niveau', label: 'Niveaux où elle est enseignée', type: 'multi', options: NIVEAUX, full: true },
    { key: 'coef', label: 'Coefficient', type: 'number', step: 0.5, min: 0.5, max: 10, required: true },
    { key: 'type_salle', label: 'Salle requise', type: 'select', options: TYPES_SALLE, required: true },
    { key: 'seances_cours', label: 'Cours par semaine', type: 'number', min: 0, max: 10 },
    { key: 'seances_td', label: 'TD par semaine', type: 'number', min: 0, max: 10 },
    { key: 'seances_tp', label: 'TP par semaine', type: 'number', min: 0, max: 10, help: 'Séances de 1 h 30. Vide = non limité.' },
    { key: 'enseignant_id', label: 'Enseignant référent', ...enseignant }
  ];
  const columns = [
    { key: 'nom', label: 'Matière', render: m => <><div className="cell-main">{m.nom}</div><div className="cell-sub">{m.domaine || 'Domaine non précisé'}</div></> },
    { key: 'coef', label: 'Coefficient', num: true, sort: m => +m.coef, render: m => <Badge tone="accent">× {+m.coef}</Badge> },
    { key: 'niveau', label: 'Niveaux', render: m => m.niveau === 'Tous' ? 'Tous' : m.niveau.split(',').join(', ') },
    { key: 'seances', label: 'Séances / semaine', sort: m => (m.seances_cours || 0) + (m.seances_td || 0) + (m.seances_tp || 0), render: m => {
      const l = [['Cours', m.seances_cours], ['TD', m.seances_td], ['TP', m.seances_tp]].filter(x => x[1]);
      return l.length ? <div className="row" style={{ gap: 5 }}>{l.map(([t, n]) => <Badge key={t} tone={t === 'Cours' ? 'info' : t === 'TD' ? 'accent' : 'warning'}>{n} {t}</Badge>)}</div> : <span className="muted">Non défini</span>;
    } },
    { key: 'type_salle', label: 'Salle' },
    { key: 'enseignant_nom', label: 'Enseignant référent', render: m => m.enseignant_nom || <span className="muted">Titulaire de la classe</span> }
  ];
  return (
    <>
      <PageHead eyebrow="Scolarité" title="Matières" actions={isAdmin(user) && <button className="btn" onClick={charger}><BookPlus size={16} />Charger le programme type</button>} subtitle="Programme par niveau : coefficients et séances hebdomadaires de cours, TD et TP. Les coefficients sont utilisés pour le calcul automatique des moyennes générales. Une matière déjà notée ne peut pas être supprimée." />
      <CrudTable key={version} entity="matieres" label="Matière" fields={fields} columns={columns} canWrite={isAdmin(user)} defaults={{ coef: 1, niveau: 'Tous', type_salle: 'Classe' }} />
    </>
  );
}

export function Salles() {
  const { user } = useApp();
  const fields = [
    { key: 'nom', label: 'Nom', required: true },
    { key: 'cap', label: 'Capacité', type: 'number', min: 1, required: true },
    { key: 'type', label: 'Type', type: 'select', options: TYPES_SALLE, required: true },
    { key: 'batiment', label: 'Bâtiment' },
    { key: 'dispo', label: 'Disponibilité', type: 'select', options: ['Disponible', 'Indisponible'], required: true }
  ];
  const columns = [
    { key: 'nom', label: 'Salle', render: s => <span className="cell-main">{s.nom}</span> },
    { key: 'type', label: 'Type' },
    { key: 'batiment', label: 'Bâtiment' },
    { key: 'cap', label: 'Capacité', num: true },
    { key: 'nb_creneaux', label: 'Occupation', sort: s => s.nb_creneaux, render: s => <div style={{ minWidth: 130 }}><div className="small"><b>{s.nb_creneaux}</b> créneaux / 22</div><Meter value={s.nb_creneaux} max={22} tone={s.nb_creneaux < 8 ? 'warning' : ''} /></div> },
    { key: 'dispo', label: 'État', render: s => <Badge tone={s.dispo === 'Disponible' ? 'success' : 'danger'} dot>{s.dispo}</Badge> }
  ];
  return (
    <>
      <PageHead eyebrow="Scolarité" title="Salles" subtitle="Capacité, disponibilité et occupation hebdomadaire dans l'emploi du temps." />
      <CrudTable entity="salles" label="Salle" fields={fields} columns={columns} canWrite={isAdmin(user)} defaults={{ cap: 30, type: 'Classe', dispo: 'Disponible' }} />
    </>
  );
}
