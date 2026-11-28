import React, { useMemo, useState } from 'react';
import { Plus, Trash2, Wand2 } from 'lucide-react';
import { useApp, useFetch, PageHead, Seg, Modal, Field, ErrorBox, Loading, Empty, Alert } from '../ui/core.jsx';
import { post, put, del } from '../lib/api.js';
import { JOURS, CRENEAUX, hhmm, NIVEAUX, TYPES_SEANCE, GROUPES, concerne } from '../lib/format.js';
import { PALETTE } from '../ui/charts.jsx';

export default function Emplois() {
  const { user, toast, confirm } = useApp();
  const admin = user.role === 'admin';
  const em = useFetch('/emplois');
  const classes = useFetch('/classes');
  const users = useFetch(['admin', 'directeur', 'superadmin'].includes(user.role) ? '/users?role=enseignant' : null);
  const matieres = useFetch('/matieres');
  const salles = useFetch('/salles');
  const [mode, setMode] = useState(user.role === 'enseignant' ? 'enseignant' : 'classe');
  const [sel, setSel] = useState('');
  const [form, setForm] = useState(null);
  const [error, setError] = useState(null);
  const [rapport, setRapport] = useState(null);
  const [busy, setBusy] = useState(false);

  const classesTriees = useMemo(() => (classes.data || []).sort((a, b) => NIVEAUX.indexOf(a.niveau) - NIVEAUX.indexOf(b.niveau) || a.section.localeCompare(b.section)), [classes.data]);
  const visibles = useMemo(() => {
    if (user.role === 'parent') return classesTriees.filter(c => user.enfants?.some(e => e.classe_id === c.id));
    if (user.role === 'eleve') return classesTriees.filter(c => (em.data || []).some(e => e.classe_id === c.id));
    return classesTriees;
  }, [classesTriees, user, em.data]);

  const courant = sel || (mode === 'classe' ? visibles[0]?.id : user.role === 'enseignant' ? user.id : users.data?.[0]?.id);
  const slots = (em.data || []).filter(e => String(mode === 'classe' ? e.classe_id : e.enseignant_id) === String(courant));
  const couleur = useMemo(() => {
    const m = {};
    (matieres.data || []).forEach((x, i) => { m[x.id] = PALETTE[i % PALETTE.length]; });
    return m;
  }, [matieres.data]);

  // Lignes de la grille : créneaux habituels + toute autre heure de début déjà planifiée
  const lignes = useMemo(() => {
    const m = new Map(CRENEAUX);
    for (const s of slots) if (!m.has(hhmm(s.debut))) m.set(hhmm(s.debut), hhmm(s.fin));
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [slots]);

  if (em.loading || classes.loading) return <Loading />;

  const ouvrir = (jour, deb, fin, existant) => {
    setError(null);
    if (existant) return setForm({ ...existant, debut: hhmm(existant.debut), fin: hhmm(existant.fin) });
    const classe = classesTriees.find(c => String(c.id) === String(mode === 'classe' ? courant : visibles[0]?.id));
    setForm({ jour, debut: deb, fin, type: 'Cours', groupe: 'Classe entière', classe_id: classe?.id, enseignant_id: mode === 'enseignant' ? courant : '', matiere_id: '', salle_id: classe?.salle_id || '' });
  };
  const niveauForm = form && classesTriees.find(c => String(c.id) === String(form.classe_id))?.niveau;
  // Matière choisie : propose son enseignant (référent ou titulaire) et une salle adaptée
  const choisirMatiere = id => {
    const m = matieres.data.find(x => String(x.id) === id);
    const c = classesTriees.find(x => String(x.id) === String(form.classe_id));
    const speciale = m?.type_salle && m.type_salle !== 'Classe' && (salles.data || []).find(s => s.type === m.type_salle && s.dispo === 'Disponible');
    setForm({ ...form, matiere_id: id, enseignant_id: mode === 'enseignant' ? form.enseignant_id : m?.enseignant_id || c?.enseignant_titulaire_id || form.enseignant_id, salle_id: speciale ? speciale.id : c?.salle_id || form.salle_id });
  };
  const generer = async () => {
    if (!(await confirm({ title: 'Compléter l’emploi du temps', message: 'Les séances de cours, TD et TP prévues au programme et pas encore planifiées seront placées automatiquement, sans conflit. Les séances existantes ne changent pas.', confirmLabel: 'Générer' }))) return;
    setBusy(true);
    try {
      const r = await post('/emplois/generer', { classe_id: +courant });
      setRapport(r); em.reload();
    } catch (err) { toast(err.message, 'error'); } finally { setBusy(false); }
  };
  const enregistrer = async e => {
    e.preventDefault();
    const body = { classe_id: +form.classe_id, matiere_id: +form.matiere_id, enseignant_id: +form.enseignant_id, salle_id: form.salle_id ? +form.salle_id : null, jour: form.jour, debut: form.debut, fin: form.fin, type: form.type, groupe: form.type === 'Cours' ? 'Classe entière' : form.groupe };
    try {
      if (form.id) await put(`/emplois/${form.id}`, body); else await post('/emplois', body);
      toast('Créneau enregistré');
      setForm(null); em.reload();
    } catch (err) { setError(err); }
  };
  const supprimer = async () => {
    if (!(await confirm({ title: 'Supprimer le créneau', message: 'Ce cours sera retiré de l\'emploi du temps.', danger: true, confirmLabel: 'Supprimer' }))) return;
    try { await del(`/emplois/${form.id}`); toast('Créneau supprimé'); setForm(null); em.reload(); } catch (err) { setError(err); }
  };

  const options = mode === 'classe'
    ? visibles.map(c => ({ value: c.id, label: `${c.niveau} ${c.section}` }))
    : user.role === 'enseignant' ? [{ value: user.id, label: user.nom }] : (users.data || []).map(u => ({ value: u.id, label: u.nom }));

  return (
    <>
      <PageHead eyebrow="Scolarité" title="Emploi du temps"
        subtitle={admin ? 'Cliquez sur un créneau libre pour planifier un cours. Les conflits (enseignant, salle ou classe déjà occupés) sont détectés automatiquement.' : 'Vue hebdomadaire des cours.'}
        actions={<>
          {['admin', 'directeur', 'superadmin', 'enseignant'].includes(user.role) && <Seg value={mode} onChange={v => { setMode(v); setSel(''); }} options={[{ value: 'classe', label: 'Par classe' }, { value: 'enseignant', label: 'Par enseignant' }]} />}
          <select className="input" style={{ width: 'auto', minWidth: 180 }} value={courant || ''} onChange={e => { setSel(e.target.value); setRapport(null); }} aria-label="Sélection">
            {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          {admin && mode === 'classe' && options.length > 0 && <button className="btn" disabled={busy} onClick={generer}><Wand2 size={16} />{busy ? 'Génération…' : 'Générer'}</button>}
          {admin && options.length > 0 && <button className="btn primary" onClick={() => ouvrir(JOURS[0], CRENEAUX[0][0], CRENEAUX[0][1])}><Plus size={16} />Planifier une séance</button>}
        </>} />
      {rapport && <Alert tone={rapport.nonPlacees.length ? 'warning' : 'success'}>
        <b>{rapport.crees} séance(s) planifiée(s).</b> {rapport.nonPlacees.length ? 'Non placées :' : 'Le programme de la classe est complet.'}
        {rapport.nonPlacees.length > 0 && <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{rapport.nonPlacees.map((x, i) => <li key={i}>{x}</li>)}</ul>}
      </Alert>}
      {!options.length ? (
        <Empty title="Aucun emploi du temps" text={admin ? 'Créez d’abord les salles, les matières et les classes : vous pourrez ensuite planifier les cours.' : 'L’administrateur de l’établissement n’a pas encore planifié les cours.'} />
      ) : (
        <div className="table-wrap">
          <div className="timetable" style={{ minWidth: 880 }}>
            <div className="h" />
            {JOURS.map(j => <div key={j} className="h">{j}</div>)}
            {lignes.map(([deb, fin]) => (
              <React.Fragment key={deb}>
                <div className="t"><span>{deb}</span><span style={{ fontWeight: 500 }}>{fin}</span></div>
                {JOURS.map(j => {
                  const ss = slots.filter(x => x.jour === j && hhmm(x.debut) === deb).sort((a, b) => (a.groupe || '').localeCompare(b.groupe || ''));
                  return (
                    <div key={j} className="c">
                      {ss.length ? ss.map(s => (
                        <div key={s.id} className={`slot ${admin ? 'clickable' : ''}`} style={{ '--c': couleur[s.matiere_id] || 'var(--c1)' }} onClick={admin ? () => ouvrir(j, deb, fin, s) : undefined}>
                          {s.type && <em className="type" style={{ fontStyle: 'normal' }}>{s.type}{s.groupe && s.groupe !== 'Classe entière' ? ` · ${s.groupe.replace('Groupe ', 'G')}` : ''}</em>}
                          <b>{s.matiere_nom}</b>
                          <span>{mode === 'classe' ? s.enseignant_nom : s.classe_nom}</span>
                          <span>{s.salle_nom || '—'}</span>
                        </div>
                      )) : admin ? <div className="slot-empty" onClick={() => ouvrir(j, deb, fin)} onKeyDown={e => e.key === 'Enter' && ouvrir(j, deb, fin)} tabIndex={0} role="button" aria-label={`Ajouter un cours ${j} ${deb}`}><Plus size={16} /></div> : null}
                    </div>
                  );
                })}
              </React.Fragment>
            ))}
          </div>
        </div>
      )}
      {form && (
        <Modal title={form.id ? 'Modifier la séance' : 'Planifier une séance'} onClose={() => setForm(null)}
          footer={<>
            {form.id && <button className="btn danger" style={{ marginRight: 'auto' }} onClick={supprimer}><Trash2 size={15} />Supprimer</button>}
            <button className="btn" onClick={() => setForm(null)}>Annuler</button>
            <button className="btn primary" form="emploi">Enregistrer</button>
          </>}>
          <form id="emploi" className="stack" onSubmit={enregistrer}>
            <ErrorBox error={error} />
            <div className="form-grid">
              <Field label="Jour" required><select value={form.jour} onChange={e => setForm({ ...form, jour: e.target.value })}>{JOURS.map(j => <option key={j}>{j}</option>)}</select></Field>
              <Field label="Classe" required><select value={form.classe_id} onChange={e => setForm({ ...form, classe_id: e.target.value, matiere_id: '', salle_id: classesTriees.find(c => String(c.id) === e.target.value)?.salle_id || '' })}>{classesTriees.map(c => <option key={c.id} value={c.id}>{c.niveau} {c.section}</option>)}</select></Field>
              <Field label="Début" required><input type="time" value={form.debut} onChange={e => setForm({ ...form, debut: e.target.value })} required /></Field>
              <Field label="Fin" required><input type="time" value={form.fin} onChange={e => setForm({ ...form, fin: e.target.value })} required /></Field>
              <Field label="Matière" required><select value={form.matiere_id} onChange={e => choisirMatiere(e.target.value)} required><option value="">Sélectionner…</option>{(matieres.data || []).filter(m => concerne(m, niveauForm) || m.id === form.matiere_id).map(m => <option key={m.id} value={m.id}>{m.nom}</option>)}</select></Field>
              <Field label="Enseignant" required><select value={form.enseignant_id} onChange={e => setForm({ ...form, enseignant_id: e.target.value })} required><option value="">Sélectionner…</option>{(users.data || []).map(u => <option key={u.id} value={u.id}>{u.nom}</option>)}</select></Field>
              <Field label="Type de séance" required><select value={form.type || 'Cours'} onChange={e => setForm({ ...form, type: e.target.value })}>{TYPES_SEANCE.map(t => <option key={t}>{t}</option>)}</select></Field>
              <Field label="Public" required help="Les groupes sont réservés aux TD, TP et soutien."><select value={(form.type || 'Cours') === 'Cours' ? 'Classe entière' : form.groupe} disabled={(form.type || 'Cours') === 'Cours'} onChange={e => setForm({ ...form, groupe: e.target.value })}>{GROUPES.map(g => <option key={g}>{g}</option>)}</select></Field>
              <Field label="Salle" full><select value={form.salle_id || ''} onChange={e => setForm({ ...form, salle_id: e.target.value })}><option value="">—</option>{(salles.data || []).map(s => <option key={s.id} value={s.id}>{s.nom} – {s.type}, {s.cap} places</option>)}</select></Field>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
