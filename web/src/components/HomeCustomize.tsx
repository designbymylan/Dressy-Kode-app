'use client';

import { useState, useTransition, type ReactNode } from 'react';
import Link from 'next/link';
import { saveHomeModules } from '@/app/actions';
import { DEFAULT_MODULES, MODULE_LABELS, moveModule, serializeModules, toggleModule, type HomeModule, type ModuleState } from '@/lib/modules';
import { Icon } from '@/components/icons';

/**
 * Personnaliser l'accueil (comme `screens/Customize.tsx` de l'app) : les
 * sections affichées d'abord, dans l'ordre de l'accueil, avec leurs flèches ;
 * les masquées ensuite. Une flèche ne saute jamais une section masquée : chaque
 * geste se voit à l'accueil. Chaque changement est gardé aussitôt sur
 * l'appareil (`saveHomeModules`, cookie).
 */
export function HomeCustomize({ initial, back = '/accueil' }: { initial: ModuleState[]; back?: string }) {
  const [list, setList] = useState(initial);
  const [error, setError] = useState(false);
  const [, start] = useTransition();
  const shown = list.filter((m) => m.on).length;

  const apply = (next: ModuleState[]) => {
    if (next === list) return;
    setList(next);
    setError(false);
    start(async () => {
      try {
        await saveHomeModules(serializeModules(next));
      } catch {
        setError(true);
      }
    });
  };

  return (
    <>
      <div className="hc-head">
        <h2 className="home-tag">Ton accueil</h2>
        <span className="home-kicker">{`${shown} sur ${list.length}`}</span>
      </div>
      <ul className="glass card hc-list" data-testid="customize-modules">
        {list.map((m, i) => {
          const title = MODULE_LABELS[m.id].title;
          return (
            <li key={m.id} className="hc-row" data-on={m.on}>
              <Glyph id={m.id} />
              <span className="hc-row__title">{title}</span>
              {m.on ? (
                <>
                  <button type="button" className="icon-btn hc-arrow" aria-label={`Monter ${title}`} disabled={i === 0} onClick={() => apply(moveModule(list, m.id, -1))}>
                    <Icon name="arrowUp" size={18} />
                  </button>
                  <button type="button" className="icon-btn hc-arrow hc-arrow--down" aria-label={`Descendre ${title}`} disabled={i === shown - 1} onClick={() => apply(moveModule(list, m.id, 1))}>
                    <Icon name="arrowUp" size={18} />
                  </button>
                </>
              ) : (
                <span className="hc-arrows-gap" aria-hidden="true" />
              )}
              <button
                type="button"
                role="switch"
                aria-checked={m.on}
                aria-label={`Afficher ${title}`}
                className="dk-switch"
                onClick={() => apply(toggleModule(list, m.id))}
              />
            </li>
          );
        })}
      </ul>
      {error ? <p role="alert" className="small" style={{ color: 'var(--danger)', textAlign: 'center' }}>Ce choix n’a pas pu être gardé. Réessaie.</p> : null}
      <button type="button" className="hc-reset" onClick={() => apply(DEFAULT_MODULES)}>
        Ordre d’origine
      </button>
      <Link href={back} className="btn btn-primary btn-block">
        Voir mon accueil
      </Link>
    </>
  );
}

/**
 * Le pictogramme d'une section : sa forme à l'accueil, en petit (06/10 sur
 * l'app). Rangées pour la tenue, cartes pour la semaine, arche, ronds,
 * barres, mosaïque, bloc plein.
 */
function Glyph({ id }: { id: HomeModule }) {
  const shapes: Record<HomeModule, ReactNode> = {
    tenue: (
      <>
        <rect x="16" y="9" width="12" height="4" rx="2" />
        <rect x="13" y="15" width="18" height="9" rx="3" />
        <rect x="15" y="26" width="14" height="9" rx="3" />
        <rect x="14" y="37" width="16" height="4" rx="2" />
      </>
    ),
    semaine: (
      <>
        <rect x="9" y="13" width="7" height="18" rx="3" />
        <rect x="18.5" y="13" width="7" height="18" rx="3" />
        <rect x="28.75" y="13.75" width="5.5" height="16.5" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2.5 2" />
      </>
    ),
    oubliees: <path d="M14 34V19a8 8 0 0 1 16 0v15a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 14 34Z" fill="none" stroke="currentColor" strokeWidth="1.5" />,
    tendance: (
      <>
        <circle cx="17" cy="22" r="7.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="27" cy="22" r="7.25" fill="var(--stage)" stroke="currentColor" strokeWidth="1.5" />
      </>
    ),
    porte: (
      <>
        <rect x="11" y="15" width="22" height="3" rx="1.5" />
        <rect x="11" y="21" width="16" height="3" rx="1.5" />
        <rect x="11" y="27" width="10" height="3" rx="1.5" />
      </>
    ),
    nouveautes: (
      <>
        <rect x="11" y="11" width="10" height="22" rx="3" />
        <rect x="23" y="11" width="10" height="10" rx="3" />
        <rect x="23" y="23" width="10" height="10" rx="3" />
      </>
    ),
    bilan: <rect x="12" y="12" width="20" height="20" rx="6" />,
  };
  return (
    <span className="hc-glyph" aria-hidden="true">
      <svg width="44" height="44" viewBox="0 0 44 44" fill="currentColor">{shapes[id]}</svg>
    </span>
  );
}
