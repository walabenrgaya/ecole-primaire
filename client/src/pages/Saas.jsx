import React, { useState } from 'react';
import { Building2, Plus, Users, GraduationCap, Wallet, LogIn, Pencil, Inbox, CheckCircle2, XCircle, Download, Mail, Phone, MapPin, Clock } from 'lucide-react';
import { useApp, useFetch, PageHead, Kpi, Card, Badge, DataTable, Modal, Field, ErrorBox, Alert, Loading, Seg } from '../ui/core.jsx';
import { Bars } from '../ui/charts.jsx';
import { post, put } from '../lib/api.js';
import { money, num, note, date, dateTime, ROLE_LABEL, relative } from '../lib/format.js';
import DemandeEcole from '../ui/DemandeEcole.jsx';

const STATUS = {
  en_attente: ['En attente de validation', 'warning'], refusee: ['Refusée', 'danger'],
  active: ['Actif', 'success'], trial: ['Essai', 'info'], suspended: ['Suspendu', 'danger']
};
const VALIDES = ['active', 'trial', 'suspended'];

export default function Saas() {
  const { toast } = useApp();
  const schools = useFetch('/saas/schools');
  const bi = useFetch('/bi/plateforme');
  const [form, setForm] = useState(null);
  const [error, setError] = useState(null);
  const [nouvelle, setNouvelle] = useState(false);
  const [examen, setExamen] = useState(null);
  const [identifiants, setIdentifiants] = useState(null);

  const toutes = schools.data || [];
  const demandes = toutes.filter(s => s.status === 'en_attente').sort((a, b) => String(a.demande_le).localeCompare(String(b.demande_le)));
  const etablissements = toutes.filter(s => s.status !== 'en_attente');
  const recharger = () => { schools.reload(); bi.reload(); };

  const entrer = s => { localStorage.setItem('ep_school', s.id); window.location.href = '/'; };
  const save = async e => {
    e.preventDefault();
    try {
      await put(`/saas/schools/${form.id}`, form);
      toast('Établissement mis à jour');
      setForm(null); recharger();
    } catch (err) { setError(err); }
  };
  const k = bi.data?.kpis;

  return (
    <>
      <PageHead eyebrow="Console éditeur" title="Établissements clients"
        subtitle="Chaque établissement s'inscrit avec tout son personnel ; il n'est ouvert (comptes actifs, visible sur la page de connexion) qu'après votre validation."
        actions={<button className="btn primary" onClick={() => setNouvelle(true)}><Plus size={16} />Nouvel établissement</button>} />

      {/* Demandes en attente de validation */}
      <Card className="mt" title={<span className="row"><Inbox size={17} />Demandes en attente de validation {demandes.length > 0 && <Badge tone="warning">{demandes.length}</Badge>}</span>}
        sub="Examinez le dossier et le personnel déclaré, puis validez ou refusez la demande.">
        {schools.loading ? <Loading /> : demandes.length === 0 ? <p className="muted small">Aucune demande en attente.</p> : (
          <div className="grid g2">
            {demandes.map(s => (
              <div key={s.id} className="card pad" style={{ borderColor: 'color-mix(in srgb, var(--warning) 45%, var(--border))' }}>
                <div className="row between">
                  <b>{s.name}</b>
                  <Badge tone="warning" dot>En attente</Badge>
                </div>
                <div className="small muted" style={{ marginTop: 4 }}>{s.ville} · offre {s.plan} · {s.nb_users} membres du personnel</div>
                <div className="small muted row" style={{ marginTop: 4 }}><Clock size={13} />Déposée {relative(s.demande_le)} par {s.demandeur_nom}</div>
                <div className="row mt"><button className="btn primary sm" onClick={() => setExamen(s)}>Examiner la demande</button></div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {k && (
        <div className="kpis mt">
          <Kpi icon={Building2} label="Établissements ouverts" value={k.ecoles} hint={`${k.actives} actifs`} />
          <Kpi icon={Users} label="Élèves gérés" value={num(k.eleves)} />
          <Kpi icon={GraduationCap} label="Enseignants" value={num(k.enseignants)} />
          <Kpi icon={Wallet} label="Encaissements cumulés" value={money(k.encaisse)} tone="success" />
        </div>
      )}
      {bi.data && bi.data.ecoles.length > 0 && (
        <div className="grid g2" style={{ marginBottom: 16 }}>
          <Card title="Réussite et recouvrement par établissement"><Bars data={bi.data.ecoles} x="ecole" fmt={v => `${v}%`} series={[{ key: 'reussite', name: 'Taux de réussite' }, { key: 'recouvrement', name: 'Recouvrement', color: 'var(--c2)' }]} /></Card>
          <Card title="Effectifs"><Bars data={bi.data.ecoles} x="ecole" series={[{ key: 'eleves', name: 'Élèves' }, { key: 'enseignants', name: 'Enseignants', color: 'var(--c3)' }]} /></Card>
        </div>
      )}

      <DataTable loading={schools.loading} rows={etablissements}
        columns={[
          { key: 'name', label: 'Établissement', render: s => <><div className="cell-main">{s.name}</div><div className="cell-sub">{s.code} · {s.ville}</div></>, text: s => `${s.name} ${s.code} ${s.ville}` },
          { key: 'plan', label: 'Offre', render: s => <Badge tone="accent">{s.plan}</Badge> },
          { key: 'status', label: 'Statut', render: s => <span title={s.motif_refus || ''}><Badge tone={STATUS[s.status]?.[1]} dot>{STATUS[s.status]?.[0] || s.status}</Badge></span> },
          { key: 'nb_eleves', label: 'Élèves', num: true },
          { key: 'nb_enseignants', label: 'Enseignants', num: true },
          { key: 'nb_users', label: 'Comptes', num: true },
          { key: 'moyenne', label: 'Moyenne', num: true, sort: s => bi.data?.ecoles.find(e => e.id === s.id)?.moyenne, render: s => note(bi.data?.ecoles.find(e => e.id === s.id)?.moyenne) },
          { key: 'encaisse', label: 'Encaissé', num: true, render: s => money(s.encaisse) },
          { key: 'valide_le', label: 'Validé le', render: s => (s.status === 'refusee' ? '—' : date(s.valide_le)) }
        ]}
        actions={s => VALIDES.includes(s.status) && <div className="row" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
          <button className="btn sm ghost icon" aria-label="Modifier" title="Modifier" onClick={() => { setError(null); setForm({ id: s.id, name: s.name, ville: s.ville, plan: s.plan, status: s.status, capacite: s.capacite_accueil, subscriptionEnd: s.subscription_end?.slice(0, 10) }); }}><Pencil size={15} /></button>
          <button className="btn sm" onClick={() => entrer(s)}><LogIn size={14} />Accéder</button>
        </div>} />

      {nouvelle && <DemandeEcole mode="console" onClose={() => setNouvelle(false)} onDone={recharger} />}
      {examen && <ExamenDemande school={examen} onClose={() => setExamen(null)} onDecision={(res) => { setExamen(null); recharger(); if (res?.identifiants) setIdentifiants({ school: examen, ...res }); }} />}
      {identifiants && <Identifiants data={identifiants} onClose={() => setIdentifiants(null)} />}

      {form && (
        <Modal title="Modifier l'établissement" onClose={() => setForm(null)}
          footer={<><button className="btn" onClick={() => setForm(null)}>Annuler</button><button className="btn primary" form="school">Enregistrer</button></>}>
          <form id="school" className="stack" onSubmit={save}>
            <ErrorBox error={error} />
            <div className="form-grid">
              <Field label="Nom" required full><input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required /></Field>
              <Field label="Ville"><input value={form.ville || ''} onChange={e => setForm({ ...form, ville: e.target.value })} /></Field>
              <Field label="Offre"><select value={form.plan} onChange={e => setForm({ ...form, plan: e.target.value })}>{['basic', 'standard', 'premium', 'enterprise'].map(p => <option key={p}>{p}</option>)}</select></Field>
              <Field label="Capacité d'accueil"><input type="number" value={form.capacite || ''} onChange={e => setForm({ ...form, capacite: +e.target.value })} /></Field>
              <Field label="Statut"><select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}><option value="active">Actif</option><option value="trial">Essai</option><option value="suspended">Suspendu</option></select></Field>
              <Field label="Fin d'abonnement"><input type="date" value={form.subscriptionEnd || ''} onChange={e => setForm({ ...form, subscriptionEnd: e.target.value })} /></Field>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

/* ---------------------- Examen d'une demande ---------------------- */
function ExamenDemande({ school, onClose, onDecision }) {
  const { toast } = useApp();
  const personnel = useFetch(`/saas/schools/${school.id}/personnel`);
  const [statut, setStatut] = useState('active');
  const [refus, setRefus] = useState(false);
  const [motif, setMotif] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const valider = async () => {
    setBusy(true); setError(null);
    try { const r = await post(`/saas/schools/${school.id}/valider`, { statut }); toast(`${school.name} est validé et ouvert`); onDecision(r); }
    catch (e) { setError(e); } finally { setBusy(false); }
  };
  const refuser = async () => {
    setBusy(true); setError(null);
    try { await post(`/saas/schools/${school.id}/refuser`, { motif }); toast('Demande refusée, le demandeur est informé'); onDecision(null); }
    catch (e) { setError(e); } finally { setBusy(false); }
  };
  const parRole = (personnel.data || []).reduce((m, p) => { (m[p.role] ||= []).push(p); return m; }, {});

  return (
    <Modal title={`Demande – ${school.name}`} onClose={onClose} size="wide"
      footer={refus ? <>
        <button className="btn" onClick={() => setRefus(false)}>Retour</button>
        <button className="btn solid-danger" disabled={busy || motif.trim().length < 5} onClick={refuser}><XCircle size={15} />Confirmer le refus</button>
      </> : <>
        <button className="btn danger" style={{ marginRight: 'auto' }} onClick={() => setRefus(true)}><XCircle size={15} />Refuser</button>
        <Seg value={statut} onChange={setStatut} options={[{ value: 'active', label: 'Ouvrir en actif' }, { value: 'trial', label: 'Ouvrir en essai' }]} />
        <button className="btn primary" disabled={busy || personnel.loading} onClick={valider}><CheckCircle2 size={15} />{busy ? 'Validation…' : 'Valider l\'établissement'}</button>
      </>}>
      <div className="stack">
        <ErrorBox error={error} />
        <div className="grid g2">
          <div className="stack" style={{ gap: 6 }}>
            <span className="eyebrow">Établissement</span>
            <b>{school.name}</b>
            <span className="small row"><MapPin size={14} />{[school.adresse, school.ville].filter(Boolean).join(', ')}</span>
            {school.telephone && <span className="small row"><Phone size={14} />{school.telephone}</span>}
            <span className="small">Offre souhaitée : <b>{school.plan}</b> · capacité {num(school.capacite_accueil)} élèves</span>
          </div>
          <div className="stack" style={{ gap: 6 }}>
            <span className="eyebrow">Demandeur</span>
            <b>{school.demandeur_nom}</b>
            <span className="small row"><Mail size={14} />{school.demandeur_email}</span>
            {school.demandeur_tel && <span className="small row"><Phone size={14} />{school.demandeur_tel}</span>}
            <span className="small muted">Déposée le {dateTime(school.demande_le)}</span>
          </div>
        </div>
        {school.message && <Alert>{school.message}</Alert>}

        <span className="eyebrow">Personnel déclaré ({(personnel.data || []).length})</span>
        {personnel.loading ? <Loading /> : (
          <div className="table-wrap card">
            <table className="data">
              <thead><tr><th>Rôle</th><th>Nom</th><th>E-mail</th><th>Spécialité</th><th>Téléphone</th></tr></thead>
              <tbody>{['admin', 'directeur', 'comptable', 'enseignant'].flatMap(r => (parRole[r] || []).map(p => (
                <tr key={p.id}><td><Badge tone={r === 'enseignant' ? 'accent' : 'info'}>{ROLE_LABEL[r]}</Badge></td><td className="cell-main">{p.nom}</td><td>{p.email}</td><td>{p.specialite || '—'}</td><td>{p.telephone || '—'}</td></tr>
              )))}</tbody>
            </table>
          </div>
        )}

        {refus ? (
          <Field label="Motif du refus (envoyé au demandeur)" required><textarea value={motif} onChange={e => setMotif(e.target.value)} placeholder="ex. Établissement non identifié, personnel incomplet…" /></Field>
        ) : (
          <p className="small muted">À la validation : les comptes sont activés, chaque membre reçoit un mot de passe temporaire par e-mail, et l'établissement apparaît sur la page de connexion.</p>
        )}
      </div>
    </Modal>
  );
}

/* ---------------- Identifiants générés (affichés une seule fois) ---------------- */
function Identifiants({ data, onClose }) {
  const csv = () => {
    const lignes = [['Rôle', 'Nom', 'Identifiant', 'Mot de passe temporaire'], ...data.identifiants.map(i => [i.role, i.nom, i.email, i.motDePasse])];
    const blob = new Blob(['﻿' + lignes.map(l => l.map(v => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `identifiants-${data.school.code}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  return (
    <Modal title={`${data.school.name} est ouvert`} onClose={onClose} size="wide"
      footer={<><button className="btn" onClick={csv}><Download size={15} />Télécharger (CSV)</button><button className="btn primary" onClick={onClose}>Terminé</button></>}>
      <div className="stack">
        <Alert tone="success">{data.identifiants.length} comptes activés. Chaque membre a reçu son mot de passe temporaire par e-mail (à changer à la première connexion). L'établissement apparaît maintenant sur la page de connexion.</Alert>
        <Alert tone="warning">Ces mots de passe ne seront plus affichés : téléchargez la liste si vous devez la transmettre.</Alert>
        <div className="table-wrap card">
          <table className="data">
            <thead><tr><th>Rôle</th><th>Nom</th><th>Identifiant</th><th>Mot de passe temporaire</th></tr></thead>
            <tbody>{data.identifiants.map(i => <tr key={i.email}><td>{i.role}</td><td className="cell-main">{i.nom}</td><td>{i.email}</td><td><code>{i.motDePasse}</code></td></tr>)}</tbody>
          </table>
        </div>
      </div>
    </Modal>
  );
}
