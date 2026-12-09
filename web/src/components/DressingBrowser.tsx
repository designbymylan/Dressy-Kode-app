'use client';

import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import type { Piece } from '@/lib/garments';
import type { Generation } from '@/lib/generations';
import type { NoteDessin } from '@/lib/notes';
import { COLOURS } from '@/lib/onboarding';
import { categoryMeta, kindOf } from '@/lib/wardrobe';
import { AUCUN_FILTRE, TRIS, USAGES, actifs, couleursPresentes, filtrer, type Filtres, type PieceFiltrable } from '@/lib/filtres';
import { DressingBar } from '@/components/DressingBar';
import { DressingRails, type RailView, type WearStat } from '@/components/DressingRails';
import { Sheet } from '@/components/Sheet';
import { Icon } from '@/components/icons';
import { OPEN_SEARCH } from '@/components/DressingSearchButton';

const SEASONS: { id: string; label: string }[] = [
  { id: 'mi_saison', label: 'Mi-saison' },
  { id: 'hiver', label: 'Hiver' },
  { id: 'ete', label: 'Été' },
  { id: 'toute_annee', label: 'Toute l’année' },
];
const COLOUR_LABEL = new Map(COLOURS.map((c) => [c.id, c.label]));
const DAY_MS = 24 * 3600 * 1000;

/** Les mots d'une pièce que la base ne garde pas en toutes lettres : couleurs, catégorie, type. */
function mots(p: PieceFiltrable): string {
  const piece = p as Piece;
  return [
    ...piece.colors.map((c) => COLOUR_LABEL.get(c) ?? ''),
    categoryMeta(piece.category_id)?.label ?? '',
    kindOf(piece.category_id, piece.kind)?.label ?? '',
  ].join(' ');
}

const plural = (n: number) => `${n} pièce${n > 1 ? 's' : ''}`;

/**
 * Le dressing avec sa recherche et ses filtres (08/12, comme l'app) : la
 * loupe ouvre un champ au-dessus des onglets, « Filtrer » une feuille
 * (usage, couleur, saison, tri) qui dit combien de pièces elle montrera.
 * Tout se fait dans le navigateur, sur les pièces déjà chargées : chaque
 * lettre tapée filtre sans aller-retour. La catégorie et la vue restent dans
 * l'adresse (?cat=, ?vue=), la recherche et les filtres les suivent d'un
 * onglet à l'autre.
 */
export function DressingBrowser({
  rails,
  current,
  tabs,
  layout,
  everything,
  stats,
  notes,
  generation = null,
  now,
  base = '/dressing',
}: {
  /** Les portants qui ont des pièces, toutes catégories. */
  rails: RailView[];
  current: string;
  tabs: { id: string; label: string }[];
  layout: 'grille' | 'portants';
  everything: Piece[];
  stats: Record<string, WearStat>;
  notes: Record<string, NoteDessin>;
  generation?: Generation | null;
  now: string;
  base?: string;
}) {
  const [filters, setFilters] = useState<Filtres>(AUCUN_FILTRE);
  const [draft, setDraft] = useState<Filtres>(AUCUN_FILTRE);
  const [sheet, setSheet] = useState(false);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');

  const ctx = useMemo(() => {
    const today = now ? Date.parse(now) : Date.now();
    const oubli = new Date(today - 90 * DAY_MS).toISOString().slice(0, 10);
    return { ports: (id: string) => stats[id]?.wears ?? 0, dernier: (id: string) => stats[id]?.last ?? null, oubli, mots };
  }, [stats, now]);

  const inTab = useMemo(
    () => current === 'favoris'
      ? rails.map((r) => ({ ...r, pieces: r.pieces.filter((p) => p.liked) })).filter((r) => r.pieces.length)
      : rails.filter((r) => current === 'tout' || r.id === current),
    [rails, current],
  );
  // La loupe vit dans la capsule de l'en-tête (09/12, comme l'app) : elle ouvre le champ ici.
  useEffect(() => {
    const open = () => setSearching(true);
    window.addEventListener(OPEN_SEARCH, open);
    return () => window.removeEventListener(OPEN_SEARCH, open);
  }, []);
  const pool = useMemo(() => inTab.flatMap((r) => r.pieces), [inTab]);
  const run = (f: Filtres) => filtrer(pool, f, query, ctx);
  const list = useMemo(() => run(filters), [pool, filters, query, ctx]); // eslint-disable-line react-hooks/exhaustive-deps
  const draftCount = useMemo(() => (sheet ? run(draft).length : 0), [sheet, pool, draft, query, ctx]); // eslint-disable-line react-hooks/exhaustive-deps
  const colours = useMemo(() => couleursPresentes(everything, COLOURS), [everything]);
  const active = actifs(filters);
  const narrowed = active > 0 || query.trim() !== '' || filters.tri !== 'recentes';

  // Les portants gardent leur catégorie ; la grille suit l'ordre du tri.
  const shown: RailView[] = narrowed
    ? inTab.map((r) => ({ ...r, pieces: list.filter((p) => p.category_id === r.id) })).filter((r) => r.pieces.length)
    : inTab;

  const openFilters = () => {
    setDraft(filters);
    setSheet(true);
  };
  const closeSearch = () => {
    setSearching(false);
    setQuery('');
    requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('[data-open-search]')?.focus());
  };
  const reset = () => {
    setFilters(AUCUN_FILTRE);
    setQuery('');
  };

  return (
    <>
      <div className="rise" style={{ '--i': 2, display: 'flex', flexDirection: 'column', gap: 12 } as CSSProperties}>
        {searching ? (
          <div className="dress-search" role="search">
            <label className="dress-search__field">
              <Icon name="search" size={18} />
              <span className="sr-only">Rechercher dans le dressing</span>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Escape' && closeSearch()}
                placeholder="Une pièce, une couleur, une matière"
                autoFocus
                autoComplete="off"
                enterKeyHint="search"
              />
            </label>
            <button type="button" className="btn btn-ghost btn-sm dress-search__cancel" onClick={closeSearch}>
              Annuler
            </button>
          </div>
        ) : null}
        <DressingBar
          tabs={tabs}
          current={current}
          layout={layout}
          count={narrowed ? list.length : pool.length}
          base={base}
          after={
            <button
              type="button"
              className="chip dress-filter"
              aria-haspopup="dialog"
              aria-label={active ? `Filtres, ${active} actif${active > 1 ? 's' : ''}` : 'Filtres'}
              data-on={active ? 'true' : undefined}
              onClick={openFilters}
            >
              <Icon name="sliders" size={16} />
              {active ? `Filtrer · ${active}` : 'Filtrer'}
            </button>
          }
        />
      </div>

      {narrowed && list.length === 0 ? (
        <div className="glass card dress-none" role="status">
          <span className="dress-none__icon" aria-hidden="true">
            <Icon name="search" size={26} />
          </span>
          <h2 style={{ fontSize: 20 }}>Rien ne correspond</h2>
          <p className="small muted">
            {query.trim() ? `Aucune pièce ne contient « ${query.trim()} ». Tu pourrais essayer une couleur ou une matière.` : 'Tu pourrais retirer un filtre pour élargir.'}
          </p>
          <button type="button" className="btn btn-glass btn-sm" onClick={reset}>
            Tout afficher
          </button>
        </div>
      ) : (
        <DressingRails
          rails={shown}
          everything={everything}
          stats={stats}
          notes={notes}
          generation={generation}
          layout={layout}
          now={now}
          order={narrowed ? list.map((p) => p.id) : undefined}
        />
      )}

      {sheet ? (
        <Sheet kicker="Affiner" title="Filtres" onClose={() => setSheet(false)}>
          <div className="dress-filters">
            <FilterGroup title="Usage">
              {USAGES.map((u) => (
                <button key={u.id} type="button" className="chip" aria-pressed={draft.usage === u.id} onClick={() => setDraft({ ...draft, usage: draft.usage === u.id ? null : u.id })}>
                  {u.label}
                </button>
              ))}
            </FilterGroup>
            {colours.length ? (
              <FilterGroup title="Couleur">
                {colours.map((c) => (
                  <button key={c.id} type="button" className="chip" aria-pressed={draft.couleur === c.id} onClick={() => setDraft({ ...draft, couleur: draft.couleur === c.id ? null : c.id })}>
                    <span className="dress-filters__dot" style={{ background: c.hex }} aria-hidden="true" />
                    {c.label}
                    <span className="dress-filters__count">{c.count}</span>
                  </button>
                ))}
              </FilterGroup>
            ) : null}
            <FilterGroup title="Saison">
              {SEASONS.map((s) => (
                <button key={s.id} type="button" className="chip" aria-pressed={draft.saison === s.id} onClick={() => setDraft({ ...draft, saison: draft.saison === s.id ? null : s.id })}>
                  {s.label}
                </button>
              ))}
            </FilterGroup>
            <FilterGroup title="Trier" radio>
              {TRIS.map((t) => (
                <button key={t.id} type="button" className="chip" role="radio" aria-checked={draft.tri === t.id} onClick={() => setDraft({ ...draft, tri: t.id })}>
                  {t.label}
                </button>
              ))}
            </FilterGroup>
          </div>
          <div className="dress-filters__foot">
            <button type="button" className="btn btn-ghost" onClick={() => setDraft(AUCUN_FILTRE)}>
              Tout effacer
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ flex: 1 }}
              disabled={draftCount === 0}
              onClick={() => {
                setFilters(draft);
                setSheet(false);
              }}
            >
              {draftCount === 0 ? 'Aucune pièce' : `Voir ${plural(draftCount)}`}
            </button>
          </div>
        </Sheet>
      ) : null}
    </>
  );
}

function FilterGroup({ title, radio = false, children }: { title: string; radio?: boolean; children: ReactNode }) {
  return (
    <section className="dress-filters__group" aria-label={title}>
      <h3 className="eyebrow">{title}</h3>
      <div className="dress-filters__chips" role={radio ? 'radiogroup' : 'group'} aria-label={title}>
        {children}
      </div>
    </section>
  );
}
