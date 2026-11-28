import React from 'react';
import { CheckCircle2, Circle, ArrowRight } from 'lucide-react';
import { useApp, useFetch, Card, Badge, Meter } from './core.jsx';
import { navigate } from '../lib/router.js';
import { ROLE_LABEL } from '../lib/format.js';

/**
 * Étapes de mise en route d'un nouvel établissement, dans l'ordre, avec leur
 * responsable. Disparaît quand tout est en place.
 */
export default function MiseEnRoute() {
  const { user } = useApp();
  const q = useFetch('/mise-en-route');
  if (!q.data || q.data.complet) return null;
  const { etapes } = q.data;
  const faites = etapes.filter(e => e.fait).length;
  return (
    <Card className="mise-en-route" title="Mise en route de l'établissement" sub="Suivez l'ordre : chaque étape est réalisée par son responsable" actions={<Badge tone="accent">{faites} / {etapes.length}</Badge>}>
      <Meter value={faites} max={etapes.length} />
      <div className="list mt">
        {etapes.map((e, i) => {
          const moi = e.responsables.includes(user.role);
          return (
            <div className="list-item" key={e.id} style={{ alignItems: 'center', opacity: e.fait ? .6 : 1 }}>
              {e.fait ? <CheckCircle2 size={19} color="var(--success)" /> : <Circle size={19} color="var(--text-3)" />}
              <div style={{ flex: 1, minWidth: 0 }}>
                <b className="small">{i + 1}. {e.titre}</b>
                <div className="small muted">{e.aide}</div>
              </div>
              {e.fait ? <Badge tone="success">{e.nb}</Badge>
                : moi ? <button className="btn sm primary" onClick={() => navigate(e.lien)}>Commencer<ArrowRight size={14} /></button>
                  : <Badge tone="warning">{e.responsables.map(r => ROLE_LABEL[r]).join(' / ')}</Badge>}
            </div>
          );
        })}
      </div>
    </Card>
  );
}
