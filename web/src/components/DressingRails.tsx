'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { Piece } from '@/lib/garments';
import type { Generation } from '@/lib/generations';
import type { NoteDessin } from '@/lib/notes';
import { COLOURS } from '@/lib/onboarding';
import { goesWith } from '@/lib/wardrobe';
import { PieceArt, pieceKindLabel } from '@/components/PieceArt';
import { PieceSheet, type WearStat } from '@/components/PieceSheet';
import { togglePieceLike } from '@/app/actions';
import { Icon } from '@/components/ui';
import { Icon as SolidIcon } from '@/components/icons';

export type { WearStat };
export type RailView = { id: string; label: string; icon: string; pieces: Piece[] };

/** Une pièce arrivée depuis moins de ce temps tombe sur son portant à sa première apparition. */
const FRESH_MS = 20 * 60 * 1000;
/** « Nouveau » : une pièce ajoutée depuis moins de deux semaines. */
const NEW_MS = 14 * 24 * 3600 * 1000;
const SEEN_KEY = 'dk-portant-vues';


function readSeen(): Set<string> {
  try {
    return new Set(JSON.parse(sessionStorage.getItem(SEEN_KEY) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
}

function markSeen(ids: string[]) {
  try {
    sessionStorage.setItem(SEEN_KEY, JSON.stringify([...new Set([...readSeen(), ...ids])].slice(-200)));
  } catch {
    // Stockage indisponible : la pièce retombera peut-être une fois de plus, sans gêne.
  }
}

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Les portants du dressing. Deux mouvements :
 * - le cintre qui se balance : une pièce qui vient d'arriver tombe sur son
 *   portant et se balance un instant (une fois par visite) ;
 * - la vignette qui s'ouvre : la vignette touchée grandit jusqu'à devenir
 *   la fiche de la pièce, et s'y replie à la fermeture. L'œil ne perd
 *   jamais la pièce.
 */
export function DressingRails({
  rails,
  stats,
  everything,
  notes = {},
  generation = null,
  layout = 'portants',
  now = '',
  order,
}: {
  rails: RailView[];
  stats: Record<string, WearStat>;
  /** Tout le dressing, pour « Va avec N pièces » (les portants montrés peuvent n'être qu'une catégorie). */
  everything?: Piece[];
  /** Les notes déjà données aux dessins, par pièce. */
  notes?: Record<string, NoteDessin>;
  generation?: Generation | null;
  /** « portants » : un portant par catégorie ; « grille » : toutes les pièces en vignettes, les plus récentes d'abord. */
  layout?: 'portants' | 'grille';
  /** L'instant du serveur : « Nouveau » se décide dessus, pour que le serveur et le navigateur disent la même chose. */
  now?: string;
  /** L'ordre de la grille quand un tri ou une recherche le décide (identifiants) ; sinon les plus récentes d'abord. */
  order?: string[];
}) {
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<Piece | null>(null);
  const origin = useRef<HTMLElement | null>(null);

  // Les nouvelles pièces pas encore vues pendant cette visite.
  useEffect(() => {
    const seen = readSeen();
    const now = Date.now();
    const ids = rails.flatMap((r) => r.pieces).filter((p) => now - Date.parse(p.created_at) < FRESH_MS && !seen.has(p.id)).map((p) => p.id);
    if (!ids.length) return;
    setFresh(new Set(ids));
    markSeen(ids);
    // Une vibration légère au moment où la pièce touche la tringle (téléphones qui le permettent).
    // Le navigateur ne vibre qu'après un premier geste sur la page : on ne le lui demande pas avant.
    if (!reducedMotion() && navigator.userActivation?.hasBeenActive) setTimeout(() => navigator.vibrate?.(12), 450);
  }, [rails]);

  const all = rails.flatMap((r) => r.pieces);
  const goes = (p: Piece) => goesWith(p, everything ?? all);

  // La grille : toutes les pièces choisies, les plus récentes d'abord, avec leur étiquette (Nouveau, Jamais portée) et leurs ports.
  const rank = order ? new Map(order.map((id, i) => [id, i])) : null;
  const grid = [...all].sort(rank ? (a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0) : (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  const isNew = (p: Piece) => !!now && Date.parse(now) - Date.parse(p.created_at) < NEW_MS;
  const sub = (p: Piece) => {
    const n = stats[p.id]?.wears ?? 0;
    if (n) return `Portée ${n} fois`;
    const colour = p.colors[0] ? COLOURS.find((c) => c.id === p.colors[0])?.label : null;
    return colour ?? pieceKindLabel(p);
  };

  const sheet = open ? (
    <PieceSheet
      piece={open}
      stat={stats[open.id]}
      goes={goes(open)}
      note={notes[open.id] ?? null}
      generation={generation}
      origin={origin}
      onClosed={() => {
        const back = origin.current?.closest('button');
        setOpen(null);
        back?.focus();
      }}
    />
  ) : null;

  if (layout === 'grille') {
    return (
      <>
        <div className="dress-grid">
          {grid.map((p, i) => {
            const tag = isNew(p) ? 'Nouveau' : stats[p.id]?.wears ? null : 'Jamais portée';
            return (
              <div key={p.id} className="dress-grid__cell">
                <button
                  type="button"
                  className={`piece piece-button ${fresh.has(p.id) ? 'hang-in' : 'pop'}`}
                  style={{ '--i': Math.min(i, 12) } as CSSProperties}
                  aria-label={`${p.name}, ouvrir sa fiche`}
                  aria-haspopup="dialog"
                  onClick={(e) => {
                    origin.current = e.currentTarget.querySelector('.piece-frame');
                    setOpen(p);
                  }}
                >
                  <div className="piece-frame dress-grid__frame">
                    <PieceArt piece={p} size={64} />
                    {tag ? <span className="dress-grid__tag">{tag}</span> : null}
                  </div>
                  <span className="piece-name dress-grid__name">{p.name}</span>
                  <span className="piece-kind">{sub(p)}</span>
                </button>
                {/* Le cœur sur la vignette (comme l'app) : un geste, sans ouvrir la fiche. */}
                <TileHeart piece={p} />
              </div>
            );
          })}
        </div>
        {sheet}
      </>
    );
  }

  return (
    <>
      {rails.map((rail, r) => (
        <section key={rail.id} className="rise" style={{ '--i': 2 + r, display: 'flex', flexDirection: 'column', gap: 10 } as CSSProperties}>
          <h2 className="eyebrow" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            <Icon d={rail.icon} size={14} width={1.8} />
            {rail.label}
            <span style={{ opacity: 0.6 }}>{rail.pieces.length}</span>
          </h2>
          <div className="scroll-x rail" style={{ paddingBlock: 4 }}>
            {rail.pieces.map((p, i) => (
              <button
                key={p.id}
                type="button"
                className={`piece piece-button ${fresh.has(p.id) ? 'hang-in' : 'pop'}`}
                style={{ '--i': i, flex: 'none', width: 108 } as CSSProperties}
                aria-label={`${p.name}, ouvrir sa fiche`}
                aria-haspopup="dialog"
                onClick={(e) => {
                  origin.current = e.currentTarget.querySelector('.piece-frame');
                  setOpen(p);
                }}
              >
                <div className="piece-frame" style={{ aspectRatio: 'auto', height: 124, padding: 10 }}>
                  <PieceArt piece={p} size={46} />
                  {stats[p.id]?.wears ? null : (
                    <span className="dk-tag dk-tag--butter" style={{ position: 'absolute', left: 6, bottom: 6, fontSize: 11, padding: '2px 7px' }}>
                      Jamais portée
                    </span>
                  )}
                </div>
                <span className="piece-name">{p.name}</span>
              </button>
            ))}
          </div>
        </section>
      ))}

      {sheet}
    </>
  );
}

/** Le cœur d'une vignette : posé tout de suite, rendu si la base refuse. */
function TileHeart({ piece }: { piece: Piece }) {
  const [on, setOn] = useState(piece.liked);
  useEffect(() => setOn(piece.liked), [piece.liked]);
  return (
    <button
      type="button"
      className="dress-grid__heart"
      aria-pressed={on}
      aria-label={on ? `Retirer ${piece.name} de tes favoris` : `Ajouter ${piece.name} à tes favoris`}
      onClick={async () => {
        const next = !on;
        setOn(next);
        navigator.vibrate?.(8);
        const res = await togglePieceLike(piece.id, next);
        if (res?.error) setOn(!next);
      }}
    >
      <SolidIcon name="heart" size={16} />
    </button>
  );
}
