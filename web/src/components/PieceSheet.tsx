'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useTransition, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { Piece } from '@/lib/garments';
import { ratePieceDrawing, requestCleanImage, setPieceArchived, togglePieceLike, togglePieceWear, updatePieceLabel, type PieceLabel } from '@/app/actions';
import { isCreator, isFree, type Generation } from '@/lib/generations';
import { COLOURS } from '@/lib/onboarding';
import { CRITERES, MOTS, complete, moyenne, type NoteDessin } from '@/lib/notes';
import { CATEGORIES, categoryMeta } from '@/lib/wardrobe';
import { PieceArt } from '@/components/PieceArt';
import { Icon, type IconName } from '@/components/icons';

export type WearStat = { wears: number; last: string | null };

/** Le jour à Paris, comme ceux de la base (lib/dates.ts, côté serveur). */
const todayParis = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
const NEW_MS = 14 * 24 * 3600 * 1000;
const DAY_MS = 24 * 3600 * 1000;
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Les noms courts des catégories, comme les onglets du dressing et l'app. */
const SHORT: Record<string, string> = { vestes: 'Manteaux' };
const SEASONS: { id: string; label: string }[] = [
  { id: 'toute_annee', label: 'Toute l’année' },
  { id: 'mi_saison', label: 'Mi-saison' },
  { id: 'hiver', label: 'Hiver' },
  { id: 'ete', label: 'Été' },
];

const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
/** 4500 → « 45 € », 3990 → « 39,90 € ». */
const eur = (cents: number) => `${(cents / 100).toFixed(2).replace('.', ',').replace(',00', '')} €`;
const eur2 = (cents: number) => `${(cents / 100).toFixed(2).replace('.', ',')} €`;

/** Même phrase que l'app (`addedLabel`, mobile/src/data/wardrobe.ts). */
function addedLabel(days: number): string {
  if (days <= 0) return 'depuis aujourd’hui';
  if (days === 1) return 'depuis hier';
  if (days < 14) return `depuis ${days} jours`;
  if (days < 60) return `depuis ${Math.round(days / 7)} semaines`;
  if (days < 365) return `depuis ${Math.round(days / 30)} mois`;
  const y = Math.floor(days / 365);
  return `depuis ${y} an${y > 1 ? 's' : ''}`;
}

const labelOf = (p: Piece): PieceLabel => ({
  name: p.name,
  brand: p.brand ?? '',
  category_id: p.category_id,
  colour: p.colors[0] ?? '',
  material: p.material ?? '',
  size: p.size ?? '',
  fit: p.fit ?? '',
  season: p.season ?? '',
  price: p.price != null ? (p.price / 100).toFixed(2).replace('.', ',').replace(',00', '') : '',
});

/** Ce que l'étiquette devient sur la pièce affichée, avant que la page ne se relise. */
function applyLabel(p: Piece, l: PieceLabel): Piece {
  const priceText = l.price.trim().replace(/\s|€/g, '').replace(',', '.');
  return {
    ...p,
    name: l.name.trim() || p.name,
    brand: l.brand.trim() || null,
    category_id: l.category_id,
    kind: l.category_id === p.category_id ? p.kind : categoryMeta(l.category_id)?.kinds[0]?.id ?? null,
    colors: l.colour ? [l.colour] : [],
    material: l.material.trim() || null,
    size: l.size.trim() || null,
    fit: l.fit.trim() || null,
    season: l.season || null,
    price: priceText && Number.isFinite(Number(priceText)) ? Math.round(Number(priceText) * 100) : null,
  };
}

/**
 * La fiche d'une pièce, qui naît de sa vignette (FLIP : on part du cadre de
 * la vignette et on la laisse grandir). Son contenu suit la fiche de l'app
 * (22/11, alignée sur le site le 08/12) : une carte d'identité avec l'état,
 * le cœur et la flèche « Composer », la marque et le nom qu'on corrige d'un
 * toucher, puis les caractéristiques en grille (« Ajouter » quand une
 * information manque, un toucher ouvre l'étiquette complète). Dessous, le
 * port du jour et « Cette pièce » : modifier l'étiquette, image propre,
 * noter le dessin (une pièce venue d'une photo), retirer du dressing.
 */
export function PieceSheet({
  piece: initial,
  stat,
  goes,
  note: initialNote = null,
  generation,
  origin,
  onClosed,
}: {
  piece: Piece;
  stat: WearStat | undefined;
  goes: number;
  /** La note déjà donnée au dessin, pour la rouvrir. */
  note?: NoteDessin | null;
  generation: Generation | null;
  origin: RefObject<HTMLElement | null>;
  onClosed: () => void;
}) {
  const router = useRouter();
  const card = useRef<HTMLDivElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const closing = useRef(false);
  const [piece, setPiece] = useState(initial);
  const [mode, setMode] = useState<'fiche' | 'etiquette' | 'note'>('fiche');
  const [note, setNote] = useState<NoteDessin | null>(initialNote);
  const [thanks, setThanks] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const [, start] = useTransition();

  /** Le chemin inverse : la fiche se replie sur sa vignette. */
  const delta = useCallback(() => {
    const from = origin.current?.getBoundingClientRect();
    const to = card.current?.getBoundingClientRect();
    if (!from || !to || !to.width || !to.height) return null;
    return {
      x: from.left + from.width / 2 - (to.left + to.width / 2),
      y: from.top + from.height / 2 - (to.top + to.height / 2),
      sx: from.width / to.width,
      sy: from.height / to.height,
    };
  }, [origin]);

  useLayoutEffect(() => {
    closeBtn.current?.focus({ preventScroll: true });
    if (reducedMotion()) return;
    const d = delta();
    if (d && card.current) {
      card.current.animate(
        [
          { transform: `translate(${d.x}px, ${d.y}px) scale(${d.sx}, ${d.sy})`, borderRadius: '40px', opacity: 0.4 },
          { transform: 'none', borderRadius: 'var(--r-card)', opacity: 1 },
        ],
        { duration: 520, easing: 'cubic-bezier(0.34, 1.3, 0.64, 1)' },
      );
    }
    scrim.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' });
  }, [delta]);

  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    const d = delta();
    if (reducedMotion() || !d || !card.current) return onClosed();
    scrim.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 280, easing: 'ease-in', fill: 'forwards' });
    const a = card.current.animate(
      [
        { transform: 'none', opacity: 1 },
        { transform: `translate(${d.x}px, ${d.y}px) scale(${d.sx}, ${d.sy})`, opacity: 0 },
      ],
      { duration: 300, easing: 'cubic-bezier(0.4, 0, 0.8, 0.6)', fill: 'forwards' },
    );
    a.onfinish = onClosed;
  }, [delta, onClosed]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Échap dans un champ annule la saisie, sans fermer la fiche.
      const field = e.target instanceof HTMLElement && e.target.matches('input, select, textarea');
      if (e.key === 'Escape' && !field) return close();
      // Le focus reste dans la fiche tant qu'elle est ouverte.
      if (e.key !== 'Tab' || !card.current) return;
      const items = [...card.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input, select')];
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [close]);

  /** Enregistre l'étiquette : la fiche change tout de suite, la page se relit ensuite. */
  const save = (label: PieceLabel, done?: () => void) => {
    const before = piece;
    setPiece(applyLabel(piece, label));
    setError(null);
    start(async () => {
      const res = await updatePieceLabel(piece.id, label);
      if (res?.error) {
        setPiece(before);
        setError(res.error);
      } else {
        done?.();
        router.refresh();
      }
    });
  };

  const like = () => {
    const next = !piece.liked;
    setPiece({ ...piece, liked: next });
    navigator.vibrate?.(8);
    start(async () => {
      const res = await togglePieceLike(piece.id, next);
      if (res?.error) {
        setPiece((p) => ({ ...p, liked: !next }));
        setError(res.error);
      }
    });
  };

  /** La note du dessin : affichée aussitôt ; si la base refuse, l'ancienne revient et l'erreur le dit. */
  const rate = (n: NoteDessin) => {
    const before = note;
    setNote(n);
    setMode('fiche');
    setError(null);
    setThanks(true);
    start(async () => {
      const res = await ratePieceDrawing(piece.id, n);
      if (res?.error) {
        setNote(before);
        setThanks(false);
        setError(res.error);
      }
    });
  };

  const remove = () => {
    setError(null);
    start(async () => {
      const res = await setPieceArchived(piece.id, true);
      if (res?.error) return setError(res.error);
      router.refresh();
      close();
    });
  };

  const cat = CATEGORIES.find((c) => c.id === piece.category_id);
  const wears = stat?.wears ?? 0;
  const wornToday = stat?.last === todayParis();
  const fresh = Date.now() - Date.parse(piece.created_at) < NEW_MS;
  const tag = wornToday ? 'Portée aujourd’hui' : wears === 0 ? (fresh ? 'Nouveau' : 'Jamais portée') : SHORT[piece.category_id] ?? cat?.label ?? 'Pièce';
  const cpw = piece.price && wears ? eur2(Math.round(piece.price / wears)) : null;
  const usage = [`${wears} port${wears > 1 ? 's' : ''}`, cpw ? `${cpw} par port` : null].filter(Boolean).join(' · ');
  const colour = COLOURS.find((c) => c.id === piece.colors[0]);
  const days = Math.max(0, Math.floor((Date.now() - Date.parse(piece.created_at)) / DAY_MS));
  const specs: { label: string; value: string | null; swatch?: string }[] = [
    { label: 'Catégorie', value: SHORT[piece.category_id] ?? cat?.label ?? null },
    { label: 'Couleur', value: colour?.label ?? null, swatch: colour?.hex },
    { label: 'Matière', value: piece.material ? cap(piece.material) : null },
    { label: 'Taille', value: piece.size },
    { label: 'Coupe', value: piece.fit ? cap(piece.fit) : null },
    { label: 'Saison', value: SEASONS.find((s) => s.id === piece.season)?.label ?? null },
    { label: 'Prix d’achat', value: piece.price != null ? eur(piece.price) : null },
    { label: 'Au dressing', value: cap(addedLabel(days)) },
  ];

  // Rendue dans <body> : l'écran garde une transformation après son entrée
  // (.screen), qui ferait de la page entière, et non de l'écran, le repère
  // de la fiche fixe (elle s'ouvrait alors loin en bas, sous la barre).
  return createPortal(
    <div className="sheet-layer">
      <div ref={scrim} className="sheet-scrim" onClick={close} aria-hidden="true" />
      <div ref={card} className="glass piece-sheet" role="dialog" aria-modal="true" aria-labelledby="fiche-titre">
        <div className="piece-sheet-stage">
          <PieceArt piece={piece} size={120} />
        </div>

        {mode === 'etiquette' ? (
          <LabelForm
            piece={piece}
            onCancel={() => setMode('fiche')}
            onSave={(l) => save(l, () => setMode('fiche'))}
            error={error}
          />
        ) : mode === 'note' ? (
          <RatingForm initial={note} onCancel={() => setMode('fiche')} onSave={rate} />
        ) : (
          <>
            {/* La carte d'identité : état et gestes, marque, nom, ports, puis les caractéristiques. */}
            <section className="pid piece-sheet-facts" aria-label="La pièce">
              <div className="pid__head">
                <span className="dk-tag">{tag}</span>
                <span className="pid__acts">
                  <button
                    type="button"
                    className={`icon-btn pid__heart${piece.liked ? ' is-on' : ''}`}
                    aria-pressed={piece.liked}
                    aria-label={piece.liked ? `Retirer ${piece.name} de tes coups de cœur` : `Ajouter ${piece.name} à tes coups de cœur`}
                    onClick={like}
                  >
                    <Icon name="heart" size={20} />
                  </button>
                  <Link href={`/tenues/nouvelle?avec=${piece.id}`} className="icon-btn pid__go" aria-label="Composer une tenue avec cette pièce">
                    <Icon name="chevronRight" size={20} />
                  </Link>
                </span>
              </div>

              <div className="pid__names">
                <InlineEdit kind="brand" value={piece.brand ?? ''} empty="Ajouter la marque" max={60} onSave={(v) => save({ ...labelOf(piece), brand: v })} />
                <InlineEdit kind="name" value={piece.name} empty="Nommer la pièce" max={60} onSave={(v) => save({ ...labelOf(piece), name: v })} />
                <p className={`pid__usage${wears === 0 && !fresh ? ' is-caution' : ''}`}>{usage}</p>
                {goes > 0 ? <p className="small muted">Va avec {goes} pièce{goes > 1 ? 's' : ''} de ton dressing</p> : null}
              </div>

              <div className="pid__specs">
                {specs.map((x) => (
                  <button
                    key={x.label}
                    type="button"
                    className="pid__spec"
                    aria-label={x.value ? `${x.label} : ${x.value}. Modifier l’étiquette` : `${x.label} : à renseigner`}
                    onClick={() => setMode('etiquette')}
                  >
                    <span className="pid__spec-label">{x.label}</span>
                    {x.value ? (
                      <span className="pid__spec-value">
                        {x.swatch ? <span className="pid__swatch" style={{ background: x.swatch }} aria-hidden="true" /> : null}
                        {x.value}
                      </span>
                    ) : (
                      <span className="pid__spec-add">
                        <Icon name="plus" size={13} /> Ajouter
                      </span>
                    )}
                  </button>
                ))}
              </div>
              {error ? <p role="alert" className="small" style={{ color: 'var(--danger)' }}>{error}</p> : null}
            </section>

            <div className="piece-sheet-facts" style={{ display: 'grid', gap: 10 }}>
              <WornToday id={piece.id} initial={wornToday} />
            </div>

            <section className="piece-sheet-facts" aria-labelledby="cette-piece" style={{ display: 'grid', gap: 8 }}>
              <h3 id="cette-piece" className="eyebrow" style={{ textAlign: 'left' }}>Cette pièce</h3>
              <div className="dk-group">
                <SheetRow icon="pencil" label="Modifier l’étiquette" detail="Nom, couleur, matière, prix" onClick={() => setMode('etiquette')} />
                <CleanImage id={piece.id} generation={generation} />
                {/* Le dessin se note : seulement une pièce que Kodi a dessinée d'une photo, comme l'app. */}
                {piece.url ? (
                  <SheetRow
                    icon="star"
                    label="Noter le dessin"
                    detail={note ? `Ta note : ${moyenne(note)} sur 5` : 'Le temps, la qualité, le rendu final'}
                    onClick={() => {
                      setThanks(false);
                      setMode('note');
                    }}
                  />
                ) : null}
                {removing ? (
                  <div className="pid__confirm" role="group" aria-label="Retirer cette pièce du dressing ?">
                    <span className="small">Retirer cette pièce du dressing ?</span>
                    <span style={{ display: 'flex', gap: 8 }}>
                      <button type="button" className="btn btn-glass btn-sm" onClick={() => setRemoving(false)}>Garder</button>
                      <button type="button" className="btn btn-dark btn-sm" onClick={remove}>Retirer</button>
                    </span>
                  </div>
                ) : (
                  <SheetRow icon="trash" label="Retirer du dressing" detail="Elle quitte le dressing et les tenues du jour" onClick={() => setRemoving(true)} />
                )}
              </div>
              {thanks ? <p role="status" className="small muted" style={{ padding: '0 4px' }}>Merci pour ta note</p> : null}
            </section>
          </>
        )}

        <button ref={closeBtn} type="button" className="btn btn-glass btn-block" onClick={close}>
          Fermer
        </button>
      </div>
    </div>,
    document.body,
  );
}

function SheetRow({ icon, label, detail, onClick, disabled }: { icon: IconName; label: string; detail?: string; onClick?: () => void; disabled?: boolean }) {
  return (
    <button type="button" className="dk-row" onClick={onClick} disabled={disabled} style={disabled ? { cursor: 'default', opacity: 0.6 } : undefined}>
      <span className="dk-bubble-ico dk-bubble-ico--plain"><Icon name={icon} size={19} /></span>
      <span className="dk-row__label">
        {label}
        {detail ? <span className="pid__row-detail">{detail}</span> : null}
      </span>
      {onClick && !disabled ? <Icon name="chevronRight" size={18} style={{ color: 'var(--muted)' }} /> : null}
    </button>
  );
}

/**
 * Un texte de la fiche qu'on corrige sur place (22/11 sur l'app) : le nom,
 * la marque. Un toucher l'ouvre, Entrée ou la sortie du champ l'enregistre,
 * Échap l'annule. Vide, la marque propose de l'ajouter ; le nom ne se vide pas.
 */
function InlineEdit({ value, empty, kind, max, onSave }: { value: string; empty: string; kind: 'name' | 'brand'; max: number; onSave: (v: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(value);
  const name = kind === 'name';
  useEffect(() => {
    if (!editing) setText(value);
  }, [value, editing]);
  const commit = () => {
    setEditing(false);
    const v = text.trim();
    if (v === value || (name && !v)) return setText(value);
    onSave(v);
  };

  if (editing)
    return (
      <input
        className={`pid__input pid__input--${kind}`}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            setText(value);
            setEditing(false);
          }
        }}
        autoFocus
        onFocus={(e) => e.currentTarget.select()}
        maxLength={max}
        enterKeyHint="done"
        placeholder={name ? 'Nom de la pièce' : 'Marque'}
        aria-label={name ? 'Nom de la pièce' : 'Marque de la pièce'}
      />
    );

  const filled = value.length > 0;
  const label = filled ? `${name ? 'Nom' : 'Marque'} : ${value}. Modifier` : empty;
  return name ? (
    <h2 id="fiche-titre" className="pid__name">
      <button type="button" className="pid__edit" onClick={() => setEditing(true)} aria-label={label}>
        {value}
        <Icon name="pencil" size={15} className="pid__pen" />
      </button>
    </h2>
  ) : (
    <button type="button" className={`pid__edit pid__brand${filled ? '' : ' is-empty'}`} onClick={() => setEditing(true)} aria-label={label}>
      {filled ? value : empty}
      <Icon name={filled ? 'pencil' : 'plus'} size={12} className="pid__pen" />
    </button>
  );
}

/** L'étiquette complète (comme `LabelEditor` de l'app) : nom, marque, catégorie, couleur, matière, taille, coupe, saison, prix. */
function LabelForm({ piece, onCancel, onSave, error }: { piece: Piece; onCancel: () => void; onSave: (l: PieceLabel) => void; error: string | null }) {
  const [l, setL] = useState<PieceLabel>(labelOf(piece));
  const set = (k: keyof PieceLabel) => (e: { target: { value: string } }) => setL((x) => ({ ...x, [k]: e.target.value }));
  const text = (k: keyof PieceLabel, label: string, max: number, extra?: { placeholder?: string; inputMode?: 'decimal' }) => (
    <label className="field">
      <span>{label}</span>
      <input className="input" value={l[k]} onChange={set(k)} maxLength={max} {...extra} />
    </label>
  );

  return (
    <form
      className="pid-form piece-sheet-facts"
      aria-label="Modifier l’étiquette"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(l);
      }}
    >
      <h2 id="fiche-titre" style={{ fontSize: 22 }}>L’étiquette</h2>
      {text('name', 'Nom', 60)}
      {text('brand', 'Marque', 60, { placeholder: 'Facultatif' })}
      <div className="pid-form__two">
        <label className="field">
          <span>Catégorie</span>
          <select className="input" value={l.category_id} onChange={set('category_id')}>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>{c.label}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Couleur</span>
          <select className="input" value={l.colour} onChange={set('colour')}>
            <option value="">À préciser</option>
            {COLOURS.map((c) => (
              <option key={c.id} value={c.id}>{c.label}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="pid-form__two">
        {text('material', 'Matière', 60, { placeholder: 'Coton, laine…' })}
        {text('size', 'Taille', 20, { placeholder: 'M, 38…' })}
      </div>
      <div className="pid-form__two">
        {text('fit', 'Coupe', 40, { placeholder: 'Droite, ample…' })}
        <label className="field">
          <span>Saison</span>
          <select className="input" value={l.season} onChange={set('season')}>
            <option value="">À préciser</option>
            {SEASONS.map((s) => (
              <option key={s.id} value={s.id}>{s.label}</option>
            ))}
          </select>
        </label>
      </div>
      {text('price', 'Prix d’achat (€)', 12, { placeholder: 'Facultatif', inputMode: 'decimal' })}
      {error ? <p role="alert" className="small" style={{ color: 'var(--danger)' }}>{error}</p> : null}
      <div className="pid-form__two">
        <button type="button" className="btn btn-glass" onClick={onCancel}>Annuler</button>
        <button type="submit" className="btn btn-primary">Enregistrer</button>
      </div>
    </form>
  );
}

const STAR = 'M12 3.6l2.5 5.3 5.8.7-4.3 4 1.1 5.7L12 16.4 6.9 19.3 8 13.6l-4.3-4 5.8-.7Z';

/**
 * « Noter le dessin » (comme `RatingSheet` de l'app) : trois lignes de cinq
 * étoiles (le temps, la qualité, le rendu final). Chaque ligne est un groupe
 * de boutons radio : les flèches du clavier passent d'une étoile à l'autre.
 * Le bouton ne s'allume que quand les trois notes sont données ; une pièce
 * déjà notée rouvre ses notes.
 */
function RatingForm({ initial, onCancel, onSave }: { initial: NoteDessin | null; onCancel: () => void; onSave: (n: NoteDessin) => void }) {
  const [n, setN] = useState<Partial<NoteDessin>>(initial ?? {});
  const ready = complete(n);
  return (
    <form
      className="pid-form piece-sheet-facts"
      aria-label="Noter le dessin"
      onSubmit={(e) => {
        e.preventDefault();
        if (complete(n)) onSave(n);
      }}
    >
      <h2 id="fiche-titre" style={{ fontSize: 22 }}>Le dessin de Kodi</h2>
      <div className="rate">
        {CRITERES.map((k) => {
          const v = n[k.id] ?? 0;
          return (
            <div key={k.id} className="rate__line" role="radiogroup" aria-labelledby={`rate-${k.id}`}>
              <div className="rate__head">
                <span id={`rate-${k.id}`} className="rate__label">{k.label}</span>
                <span className="small muted" aria-live="polite">{v ? MOTS[v - 1] : k.detail}</span>
              </div>
              <div className="rate__stars">
                {[1, 2, 3, 4, 5].map((i) => (
                  <label key={i} className={`rate__star${i <= v ? ' is-on' : ''}`}>
                    <input
                      type="radio"
                      className="sr-only"
                      name={`note-${k.id}`}
                      value={i}
                      checked={v === i}
                      onChange={() => {
                        navigator.vibrate?.(6);
                        setN((x) => ({ ...x, [k.id]: i }));
                      }}
                      aria-label={`${i} sur 5, ${MOTS[i - 1].toLowerCase()}`}
                    />
                    <svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true">
                      <path d={STAR} strokeWidth="1.6" strokeLinejoin="round" />
                    </svg>
                  </label>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <div className="pid-form__two">
        <button type="button" className="btn btn-glass" onClick={onCancel}>Annuler</button>
        <button type="submit" className="btn btn-primary" disabled={!ready}>{initial ? 'Mettre à jour' : 'Envoyer ma note'}</button>
      </div>
    </form>
  );
}

/**
 * « Je l'ai portée aujourd'hui » : un toucher note le port (bleu, la
 * couleur de ce qui est choisi), un second l'annule. La page se relit
 * ensuite, et la barre de progression du dressing avance.
 */
function WornToday({ id, initial }: { id: string; initial: boolean }) {
  const router = useRouter();
  const [on, setOn] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <>
      <button
        type="button"
        className={`btn btn-block ${on ? 'btn-primary' : 'btn-glass'}`}
        aria-pressed={on}
        disabled={pending}
        onClick={() => {
          const next = !on;
          setOn(next);
          setError(null);
          navigator.vibrate?.(8);
          start(async () => {
            const res = await togglePieceWear(id);
            if ('error' in res) {
              setOn(!next);
              setError(res.error);
            } else router.refresh();
          });
        }}
      >
        <Icon name={on ? 'check' : 'hanger'} size={18} />
        {on ? 'Portée aujourd’hui' : 'Je l’ai portée aujourd’hui'}
      </button>
      {error ? <p role="alert" className="small" style={{ color: 'var(--danger)' }}>{error}</p> : null}
    </>
  );
}

/**
 * « Image propre » : Kodi redessine la pièce à partir de sa photo, sur fond
 * net. C'est une génération : le gratuit en a quelques-unes offertes, une
 * abonnée en a un peu plus chaque mois. À zéro, la ligne est éteinte et dit
 * pourquoi ; un seul chemin mène aux offres. Rien ne part sans le geste.
 */
function CleanImage({ id, generation }: { id: string; generation: Generation | null }) {
  const router = useRouter();
  const [sent, setSent] = useState(false);
  const [left, setLeft] = useState(generation?.remaining ?? 0);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // La base ne répond pas (ou la planche n'a pas de compte) : on ne propose rien.
  if (!generation) return null;
  const free = isFree(generation);

  if (sent) {
    return <p role="status" className="small muted" style={{ padding: '10px 12px' }}>Kodi redessine cette pièce, elle se met à jour dans un instant.</p>;
  }

  if (left <= 0) {
    return (
      <>
        <SheetRow icon="image" label="Image propre" detail={free ? 'Tu as utilisé tes générations offertes.' : 'Tes générations reviennent le 1er du mois.'} disabled />
        {free ? (
          <Link href="/generations" className="dk-row">
            <span className="dk-bubble-ico dk-bubble-ico--plain"><Icon name="lock" size={19} /></span>
            <span className="dk-row__label">Voir les offres</span>
            <Icon name="chevronRight" size={18} style={{ color: 'var(--muted)' }} />
          </Link>
        ) : null}
      </>
    );
  }

  return (
    <>
      <SheetRow
        icon="image"
        label="Image propre"
        detail={isCreator(generation) ? 'Kodi redessine cette pièce sur fond net' : `Kodi redessine cette pièce sur fond net · ${left} ${free ? (left > 1 ? 'offertes' : 'offerte') : 'ce mois-ci'}`}
        disabled={pending}
        onClick={() => {
          setError(null);
          start(async () => {
            const res = await requestCleanImage(id);
            if (res?.code === 'quota') return setLeft(0);
            if (res?.error) return setError(res.error);
            setLeft((n) => Math.max(0, n - 1));
            setSent(true);
            setTimeout(() => router.refresh(), 8000);
            setTimeout(() => router.refresh(), 20000);
          });
        }}
      />
      {error ? <p role="alert" className="small" style={{ color: 'var(--danger)', padding: '0 12px 8px' }}>{error}</p> : null}
    </>
  );
}
