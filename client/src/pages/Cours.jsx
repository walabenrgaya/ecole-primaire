import React, { useMemo, useState } from 'react';
import { FileText, Link2, Paperclip } from 'lucide-react';
import { useApp, useFetch, PageHead, Badge, Modal, Card, Empty, Loading, ErrorBox } from '../ui/core.jsx';
import { CrudTable } from '../ui/Crud.jsx';
import { date, NIVEAUX } from '../lib/format.js';

const TYPES = ['Cours', 'TD', 'TP', 'Révision'];
const TON = { Cours: 'info', TD: 'accent', TP: 'warning', Révision: 'success' };
const ordre = (a, b) => NIVEAUX.indexOf(a.niveau) - NIVEAUX.indexOf(b.niveau) || a.section.localeCompare(b.section);

/** Champs classe puis matière limités aux séances de l'enseignant connecté. */
export function champsMatiere(seances, user) {
  const miennes = (seances || []).filter(e => String(e.enseignant_id) === String(user.id));
  return [
    { key: 'classe_id', label: 'Classe', ref: '/classes', label_of: c => `${c.niveau} ${c.section}`, required: true, filter: c => miennes.some(e => e.classe_id === c.id) },
    { key: 'matiere_id', label: 'Matière', ref: '/matieres', label_of: m => m.nom, required: true, filter: (m, d) => miennes.some(e => e.matiere_id === m.id && (!d.classe_id || e.classe_id === +d.classe_id)) }
  ];
}

const trimestreCourant = () => { const m = new Date().getMonth(); return m >= 8 ? 1 : m <= 2 ? 2 : 3; };

export default function Cours() {
  const { user } = useApp();
  if (['eleve', 'parent'].includes(user.role)) return <CoursFamille />;
  return <CoursEquipe />;
}

function CoursEquipe() {
  const { user } = useApp();
  const seances = useFetch('/emplois');
  const [vue, setVue] = useState(null);
  const fields = [
    { key: 'titre', label: 'Titre', required: true, full: true, placeholder: 'ex. TD n°2 – Les fractions' },
    { key: 'type', label: 'Type', type: 'select', options: TYPES, required: true },
    { key: 'trimestre', label: 'Trimestre', type: 'select', options: [1, 2, 3].map(t => ({ value: t, label: `Trimestre ${t}` })), required: true },
    ...champsMatiere(seances.data, user),
    { key: 'chapitre', label: 'Chapitre', placeholder: 'ex. Chapitre 2' },
    { key: 'lien', label: 'Lien (vidéo, exercice en ligne)', type: 'url' },
    { key: 'fichier', label: 'Fichier (PDF, image, document)', type: 'file', full: true },
    { key: 'contenu', label: 'Contenu ou énoncé', type: 'textarea' }
  ];
  const columns = [
    { key: 'titre', label: 'Support', render: s => <><div className="cell-main">{s.titre}</div><div className="cell-sub">{s.chapitre || 'Sans chapitre'} · {s.enseignant_nom}</div></>, text: s => `${s.titre} ${s.chapitre || ''} ${s.enseignant_nom}` },
    { key: 'type', label: 'Type', render: s => <Badge tone={TON[s.type]}>{s.type}</Badge> },
    { key: 'matiere_nom', label: 'Matière' },
    { key: 'classe_nom', label: 'Classe' },
    { key: 'trimestre', label: 'Trim.', render: s => `T${s.trimestre}` },
    { key: 'created_at', label: 'Publié le', render: s => date(s.created_at) }
  ];
  return (
    <>
      <PageHead eyebrow="Pédagogie" title="Cours & TD" subtitle={user.role === 'enseignant' ? 'Déposez vos cours, TD, TP et fiches de révision : les élèves de la classe et leurs parents sont notifiés.' : 'Consultation des supports publiés par les enseignants.'} />
      <CrudTable entity="supports" label="Support" fields={fields} columns={columns} canCreate={user.role === 'enseignant'}
        canWrite={user.role === 'enseignant' ? s => String(s.enseignant_id) === String(user.id) : false}
        defaults={{ type: 'Cours', trimestre: trimestreCourant() }}
        extraActions={s => <button className="btn sm" onClick={() => setVue(s)}><FileText size={14} />Ouvrir</button>} />
      {vue && <Lecture support={vue} onClose={() => setVue(null)} />}
    </>
  );
}

function CoursFamille() {
  const { user } = useApp();
  const q = useFetch('/supports');
  const classes = useFetch('/classes');
  const [type, setType] = useState('');
  const [matiere, setMatiere] = useState('');
  const [classe, setClasse] = useState('');
  const [vue, setVue] = useState(null);
  const tous = q.data || [];
  const mesClasses = (classes.data || []).filter(c => user.enfants?.some(e => e.classe_id === c.id)).sort(ordre);
  const matieres = useMemo(() => [...new Set(tous.map(s => s.matiere_nom))].sort(), [q.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const liste = tous.filter(s => (!type || s.type === type) && (!matiere || s.matiere_nom === matiere) && (!classe || String(s.classe_id) === classe));
  if (q.loading) return <Loading />;
  const groupes = [...new Set(liste.map(s => s.matiere_nom))].sort();
  return (
    <>
      <PageHead eyebrow="Pédagogie" title="Cours & TD" subtitle="Les cours, TD, TP et fiches de révision déposés par les enseignants."
        actions={<>
          {mesClasses.length > 1 && <select className="input" style={{ width: 'auto' }} value={classe} onChange={e => setClasse(e.target.value)} aria-label="Classe"><option value="">Tous mes enfants</option>{mesClasses.map(c => <option key={c.id} value={c.id}>{c.niveau} {c.section}</option>)}</select>}
          <select className="input" style={{ width: 'auto' }} value={matiere} onChange={e => setMatiere(e.target.value)} aria-label="Matière"><option value="">Toutes les matières</option>{matieres.map(m => <option key={m}>{m}</option>)}</select>
          <select className="input" style={{ width: 'auto' }} value={type} onChange={e => setType(e.target.value)} aria-label="Type"><option value="">Tous les types</option>{TYPES.map(t => <option key={t}>{t}</option>)}</select>
        </>} />
      <ErrorBox error={q.error} />
      {!liste.length && <Empty title="Aucun support" text="Les enseignants n’ont pas encore déposé de cours ou de TD." />}
      <div className="stack">
        {groupes.map(g => (
          <Card key={g} title={g}>
            <div className="list">
              {liste.filter(s => s.matiere_nom === g).map(s => (
                <div className="list-item" key={s.id} style={{ alignItems: 'center' }}>
                  <Badge tone={TON[s.type]}>{s.type}</Badge>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <b className="small">{s.titre}</b>
                    <div className="small muted">{[s.chapitre, s.classe_nom, s.enseignant_nom, date(s.created_at)].filter(Boolean).join(' · ')}</div>
                  </div>
                  <button className="btn sm" onClick={() => setVue(s)}>Ouvrir</button>
                </div>
              ))}
            </div>
          </Card>
        ))}
      </div>
      {vue && <Lecture support={vue} onClose={() => setVue(null)} />}
    </>
  );
}

function Lecture({ support: s, onClose }) {
  return (
    <Modal title={s.titre} onClose={onClose} footer={<button className="btn" onClick={onClose}>Fermer</button>}>
      <div className="stack">
        <div className="row" style={{ gap: 8 }}><Badge tone={TON[s.type]}>{s.type}</Badge><span className="small muted">{[s.matiere_nom, s.classe_nom, s.chapitre, `Trimestre ${s.trimestre}`].filter(Boolean).join(' · ')}</span></div>
        {s.contenu && <p style={{ whiteSpace: 'pre-wrap' }}>{s.contenu}</p>}
        {s.fichier && <a className="btn" href={s.fichier} target="_blank" rel="noreferrer"><Paperclip size={15} />Ouvrir le fichier</a>}
        {s.lien && <a className="btn" href={s.lien} target="_blank" rel="noreferrer"><Link2 size={15} />Ouvrir le lien</a>}
        <div className="small muted">Publié par {s.enseignant_nom} le {date(s.created_at)}</div>
      </div>
    </Modal>
  );
}
