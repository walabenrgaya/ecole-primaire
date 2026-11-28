import React, { useState } from 'react';
import { Plus, Trash2, CheckCircle2, Circle, Building2, UserCog } from 'lucide-react';
import { post } from '../lib/api.js';
import { Modal, Field, ErrorBox, Alert } from './core.jsx';

export const ROLES_PERSONNEL = [
  { value: 'admin', label: 'Administrateur' },
  { value: 'directeur', label: 'Directeur' },
  { value: 'comptable', label: 'Comptable' },
  { value: 'enseignant', label: 'Enseignant' }
];
const vide = role => ({ nom: '', email: '', role, specialite: '', telephone: '' });

/**
 * Demande d'inscription d'un établissement avec TOUT son personnel
 * (sans les élèves ni les parents, inscrits ensuite par l'établissement).
 * mode « public » : depuis la page de connexion ; « console » : saisie par le super-admin.
 */
export default function DemandeEcole({ mode = 'public', onClose, onDone }) {
  const [ecole, setEcole] = useState({ name: '', ville: '', adresse: '', telephone: '', email_contact: '', capacite: 300, plan: 'standard' });
  const [demandeur, setDemandeur] = useState({ nom: '', email: '', tel: '' });
  const [personnel, setPersonnel] = useState(['admin', 'directeur', 'comptable', 'enseignant', 'enseignant'].map(vide));
  const [message, setMessage] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [envoye, setEnvoye] = useState(null);
  const [rgpd, setRgpd] = useState(mode === 'console');

  const setP = (i, k, v) => setPersonnel(ps => ps.map((p, j) => (j === i ? { ...p, [k]: v } : p)));
  const composition = ROLES_PERSONNEL.map(r => ({ ...r, n: personnel.filter(p => p.role === r.value && p.nom.trim() && p.email.trim()).length }));
  const complet = composition.every(c => c.n > 0);

  const envoyer = async e => {
    e.preventDefault();
    setBusy(true); setError(null);
    const body = { ecole, demandeur, message, personnel: personnel.filter(p => p.nom.trim() || p.email.trim()) };
    try {
      const r = await post(mode === 'console' ? '/saas/schools' : '/public/ecoles/demande', body);
      setEnvoye(r);
      onDone?.(r);
    } catch (err) { setError(err); }
    finally { setBusy(false); }
  };

  if (envoye) {
    return (
      <Modal title="Demande enregistrée" onClose={onClose} size="narrow" footer={<button className="btn primary" onClick={onClose}>Fermer</button>}>
        <Alert tone="success">
          La demande d'inscription de <b>{ecole.name}</b> est enregistrée avec {personnel.filter(p => p.nom.trim()).length} membres du personnel.
          {mode === 'public' ? ' Elle sera examinée par l\'éditeur de la plateforme : chaque membre recevra ses identifiants par e-mail dès la validation, et l\'établissement apparaîtra alors sur la page de connexion.' : ' Elle apparaît dans les demandes en attente : validez-la pour activer les comptes.'}
        </Alert>
      </Modal>
    );
  }

  return (
    <Modal title={mode === 'console' ? 'Nouvel établissement' : 'Inscrire mon établissement'} onClose={onClose} size="wide"
      footer={<>
        <span className="small muted" style={{ marginRight: 'auto' }}>{complet ? 'Composition du personnel complète' : 'Il manque au moins un rôle obligatoire'}</span>
        <button className="btn" onClick={onClose}>Annuler</button>
        <button className="btn primary" form="demande-ecole" disabled={busy || !complet || !rgpd}>{busy ? 'Envoi…' : mode === 'console' ? 'Enregistrer la demande' : 'Envoyer la demande'}</button>
      </>}>
      <form id="demande-ecole" className="stack" onSubmit={envoyer}>
        <ErrorBox error={error} />
        <Alert>
          Déclarez <b>tout le personnel</b> de l'établissement : administration, direction, comptabilité et enseignants.
          Les élèves et les parents ne sont pas déclarés ici : ils seront inscrits ensuite par l'établissement.
          L'établissement et les comptes restent <b>inactifs jusqu'à la validation</b> par l'éditeur de la plateforme.
        </Alert>

        <h3 className="row" style={{ fontSize: 15 }}><Building2 size={17} />Établissement</h3>
        <div className="form-grid">
          <Field label="Nom de l'établissement" required full><input value={ecole.name} onChange={e => setEcole({ ...ecole, name: e.target.value })} required minLength={3} /></Field>
          <Field label="Ville" required><input value={ecole.ville} onChange={e => setEcole({ ...ecole, ville: e.target.value })} required /></Field>
          <Field label="Adresse"><input value={ecole.adresse} onChange={e => setEcole({ ...ecole, adresse: e.target.value })} /></Field>
          <Field label="Téléphone"><input value={ecole.telephone} onChange={e => setEcole({ ...ecole, telephone: e.target.value })} /></Field>
          <Field label="E-mail de contact"><input type="email" value={ecole.email_contact} onChange={e => setEcole({ ...ecole, email_contact: e.target.value })} /></Field>
          <Field label="Capacité d'accueil (élèves)"><input type="number" min={10} value={ecole.capacite} onChange={e => setEcole({ ...ecole, capacite: +e.target.value })} /></Field>
          <Field label="Offre souhaitée"><select value={ecole.plan} onChange={e => setEcole({ ...ecole, plan: e.target.value })}>{['basic', 'standard', 'premium', 'enterprise'].map(p => <option key={p}>{p}</option>)}</select></Field>
        </div>

        <h3 style={{ fontSize: 15 }}>Responsable de la demande</h3>
        <div className="form-grid">
          <Field label="Nom complet" required><input value={demandeur.nom} onChange={e => setDemandeur({ ...demandeur, nom: e.target.value })} required /></Field>
          <Field label="E-mail" required help="Reçoit l'accusé de réception et la décision"><input type="email" value={demandeur.email} onChange={e => setDemandeur({ ...demandeur, email: e.target.value })} required /></Field>
          <Field label="Téléphone"><input value={demandeur.tel} onChange={e => setDemandeur({ ...demandeur, tel: e.target.value })} /></Field>
        </div>

        <div className="row between">
          <h3 className="row" style={{ fontSize: 15 }}><UserCog size={17} />Personnel de l'établissement</h3>
          <div className="row" style={{ gap: 6 }}>
            {composition.map(c => (
              <span key={c.value} className={`badge ${c.n ? 'success' : 'warning'}`}>
                {c.n ? <CheckCircle2 size={12} /> : <Circle size={12} />}{c.label}{c.n ? ` × ${c.n}` : ''}
              </span>
            ))}
          </div>
        </div>
        <div className="table-wrap card">
          <table className="data">
            <thead><tr><th>Rôle</th><th>Nom complet</th><th>E-mail professionnel</th><th>Spécialité</th><th>Téléphone</th><th /></tr></thead>
            <tbody>
              {personnel.map((p, i) => (
                <tr key={i}>
                  <td style={{ width: 150 }}>
                    <select className="input" value={p.role} onChange={e => setP(i, 'role', e.target.value)} aria-label={`Rôle, ligne ${i + 1}`}>
                      {ROLES_PERSONNEL.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
                    </select>
                  </td>
                  <td><input className="input" value={p.nom} onChange={e => setP(i, 'nom', e.target.value)} placeholder="Mme / M. Prénom Nom" aria-label={`Nom, ligne ${i + 1}`} /></td>
                  <td><input className="input" type="email" value={p.email} onChange={e => setP(i, 'email', e.target.value)} placeholder="prenom.nom@ecole.tn" aria-label={`E-mail, ligne ${i + 1}`} /></td>
                  <td style={{ width: 160 }}>{p.role === 'enseignant'
                    ? <input className="input" value={p.specialite} onChange={e => setP(i, 'specialite', e.target.value)} placeholder="ex. Généraliste" aria-label={`Spécialité, ligne ${i + 1}`} />
                    : <span className="muted small">—</span>}</td>
                  <td style={{ width: 140 }}><input className="input" value={p.telephone} onChange={e => setP(i, 'telephone', e.target.value)} aria-label={`Téléphone, ligne ${i + 1}`} /></td>
                  <td className="actions"><button type="button" className="btn sm ghost icon danger" aria-label="Retirer cette ligne" disabled={personnel.length <= 1} onClick={() => setPersonnel(ps => ps.filter((_, j) => j !== i))}><Trash2 size={15} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="row">
          <button type="button" className="btn sm" onClick={() => setPersonnel(ps => [...ps, vide('enseignant')])}><Plus size={14} />Ajouter un enseignant</button>
          <button type="button" className="btn sm ghost" onClick={() => setPersonnel(ps => [...ps, vide('admin')])}><Plus size={14} />Ajouter un membre de l'administration</button>
        </div>

        <Field label="Message à l'éditeur (facultatif)" full><textarea value={message} onChange={e => setMessage(e.target.value)} placeholder="Nombre de classes, date d'ouverture souhaitée…" /></Field>
        {mode === 'public' && (
          <label className="checkbox"><input type="checkbox" checked={rgpd} onChange={e => setRgpd(e.target.checked)} />Je certifie être habilité(e) à représenter cet établissement et que les membres du personnel déclarés ont été informés du traitement de leurs données.</label>
        )}
      </form>
    </Modal>
  );
}
