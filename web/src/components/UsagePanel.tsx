import { Cut } from '@/components/ui';
import { PieceArt } from '@/components/PieceArt';
import { Icon } from '@/components/icons';
import type { Piece } from '@/lib/garments';
import { WINDOW_DAYS, usageHint, type Usage } from '@/lib/usage';

/** Au-delà, les vignettes ne tiennent plus : les catégories racontent seules. */
const MAX_TILES = 24;

/**
 * « Garde-robe exploitée » (09/12), comme le panneau de l'app
 * (`UsagePanel`, mobile/src/ui/usage.tsx) : le grand chiffre, une vignette
 * par pièce (allumée quand elle a été portée), le prochain palier, puis une
 * barre en segments par catégorie, sur la section découpée noire.
 */
export function UsagePanel({ usage, pieces, worn }: { usage: Usage; pieces: Pick<Piece, 'id' | 'name' | 'url' | 'category_id' | 'kind' | 'colors'>[]; worn: Set<string> }) {
  if (!usage.total) return null;
  const hint = usageHint(usage);
  return (
    <Cut close label="Garde-robe exploitée" i={1}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <span className="me-label" style={{ color: 'var(--on-panel-muted)' }}>Garde-robe exploitée</span>
        <p className="usage-big" aria-label={`${usage.worn} sur ${usage.total} pièces portées ces ${WINDOW_DAYS} derniers jours`}>
          {usage.worn}
          <span>{` / ${usage.total}`}</span>
        </p>
        <span className="small" style={{ color: 'var(--on-panel-muted)' }}>
          {`pièce${usage.total > 1 ? 's' : ''} portée${usage.total > 1 ? 's' : ''} ces ${WINDOW_DAYS} derniers jours`}
        </span>
      </div>
      {usage.total <= MAX_TILES ? (
        <div className="usage-tiles">
          {pieces.map((p) => {
            const lit = worn.has(p.id);
            return (
              <span key={p.id} className="usage-tile" data-lit={lit} title={p.name} aria-label={`${p.name}, ${lit ? 'portée récemment' : `pas portée ces ${WINDOW_DAYS} derniers jours`}`}>
                <PieceArt piece={p} size={26} />
                {lit ? <span className="usage-tile__check" aria-hidden="true"><Icon name="check" size={10} /></span> : null}
              </span>
            );
          })}
        </div>
      ) : null}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <strong style={{ color: 'var(--on-panel)', fontSize: 15 }}>{hint.title}</strong>
        {hint.sub ? <span className="small" style={{ color: 'var(--on-panel-muted)' }}>{hint.sub}</span> : null}
      </div>
      {usage.categories.length > 1 ? (
        <div className="usage-cats">
          {usage.categories.map((c) => {
            const n = Math.min(c.total, 16);
            const on = c.total <= 16 ? c.worn : c.worn === 0 ? 0 : Math.max(1, Math.round((c.worn / c.total) * n));
            return (
              <div key={c.id} className="usage-cat" aria-label={`${c.label}, ${c.worn} sur ${c.total} portée${c.worn > 1 ? 's' : ''}`}>
                <span className="row-between">
                  <strong className="small" style={{ color: 'var(--on-panel)' }}>{c.label}</strong>
                  <span className="small" style={{ color: 'var(--on-panel-muted)' }}>{c.worn}/{c.total}</span>
                </span>
                <span className="usage-seg" aria-hidden="true">
                  {Array.from({ length: n }, (_, i) => <i key={i} data-on={i < on} />)}
                </span>
              </div>
            );
          })}
        </div>
      ) : null}
    </Cut>
  );
}
