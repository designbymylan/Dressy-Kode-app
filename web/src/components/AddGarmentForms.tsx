'use client';

import { useActionState, useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { addGarment, buyPlaces, requestAiGarments, type FormResult } from '@/app/actions';
import { PLACE_PACKS, euros } from '@/lib/plans';
import { createClient as createBrowserClient } from '@/lib/supabase/client';
import { CATEGORIES } from '@/lib/wardrobe';
import { COLOURS } from '@/lib/onboarding';
import { Card, Field, ErrorNote, Icon, ICON } from '@/components/ui';
import { Icon as Icon2 } from '@/components/icons';
import { SubmitButton } from '@/components/SubmitButton';
import { KodeThinking } from '@/components/KodeThinking';
import { THINKING } from '@/lib/thinking';

/** Un pack de places : paiement unique chez Stripe, des places et rien d'autre. */
function PlacePack({ id, label }: { id: string; label: string }) {
  const [state, action] = useActionState<FormResult, FormData>(buyPlaces, undefined);
  return (
    <form action={action} style={{ display: 'grid', gap: 6 }}>
      <input type="hidden" name="pack" value={id} />
      <label className="signup-age">
        <input type="checkbox" name="accept" value="1" required />
        <span>Je demande l’ajout immédiat de mes places. Une fois ajoutées, je renonce à mon droit de rétractation.</span>
      </label>
      <SubmitButton label={label} pending="Ouverture du paiement" className="btn btn-glass btn-sm" />
      {state?.error ? <ErrorNote>{state.error}</ErrorNote> : null}
    </form>
  );
}

/**
 * Le message d'erreur. Quand le dressing est plein : l'offre du dessus
 * d'abord (elle accueille plus de pièces), les packs de places en option.
 */
function Problem({ error, code }: { error: string; code?: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <ErrorNote>{error}</ErrorNote>
      {code === 'pieces' ? (
        <>
          <Link href="/offres" className="btn btn-sm" style={{ alignSelf: 'center' }}>
            Voir les offres
          </Link>
          <p className="small muted center">Ou ajoute seulement des places :</p>
          {PLACE_PACKS.map((p) => (
            <PlacePack key={p.id} id={p.id} label={`${p.name} · ${euros(p.cents)}`} />
          ))}
        </>
      ) : null}
    </div>
  );
}


/* ---------------------------------------------------------------- saisie */

export function ManualForm() {
  const [state, action] = useActionState<FormResult, FormData>(addGarment, undefined);
  const [category, setCategory] = useState<string>('');
  const [kind, setKind] = useState<string>('');
  const [colour, setColour] = useState<string>('');
  const meta = CATEGORIES.find((c) => c.id === category);

  return (
    <form action={action} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {state?.error ? <Problem error={state.error} code={state.code} /> : null}
      <input type="hidden" name="category_id" value={category} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="colour" value={colour} />

      <Field label="La pièce">
        <input name="name" type="text" required placeholder="Collier doré, blazer noir…" className="input" />
      </Field>

      <div className="field">
        <span id="cat-label">Catégorie</span>
        <div role="radiogroup" aria-labelledby="cat-label" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={category === c.id}
              className="chip"
              onClick={() => { setCategory(c.id); setKind(''); }}
            >
              <Icon d={c.icon} size={16} width={1.6} />
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {meta ? (
        <div className="field pop" key={meta.id}>
          <span id="kind-label">Type</span>
          <div role="radiogroup" aria-labelledby="kind-label" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {meta.kinds.map((k, i) => (
              <button
                key={k.id}
                type="button"
                role="radio"
                aria-checked={kind === k.id}
                className="chip pop"
                style={{ '--i': i } as CSSProperties}
                onClick={() => setKind(kind === k.id ? '' : k.id)}
              >
                {k.icon ? <Icon d={k.icon} size={16} width={1.6} /> : null}
                {k.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="field">
        <span id="colour-label">Couleur principale</span>
        <div role="radiogroup" aria-labelledby="colour-label" style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          {COLOURS.map((c) => (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={colour === c.id}
              aria-label={c.label}
              title={c.label}
              onClick={() => setColour(colour === c.id ? '' : c.id)}
              style={{
                width: 34, height: 34, borderRadius: 999, background: c.hex, cursor: 'pointer',
                border: '1px solid rgba(0,0,0,.08)',
                outline: colour === c.id ? '2px solid var(--ink)' : '2px solid transparent', outlineOffset: 3,
                transform: colour === c.id ? 'scale(1.08)' : 'none',
                transition: 'transform 300ms cubic-bezier(.34,1.56,.64,1), outline-color 200ms',
              }}
            />
          ))}
        </div>
      </div>

      <Field label="Matière (facultatif)">
        <input name="material" type="text" placeholder="Laine, argent 925…" className="input" />
      </Field>

      <Field label="Prix payé (facultatif)">
        <input name="price" type="text" inputMode="decimal" placeholder="49,90" className="input" />
      </Field>

      <SubmitButton label="Ranger dans mon dressing" pending="Kodi range ta pièce" />
    </form>
  );
}

/* ---------------------------------------------------------------- photos */

const MAX_PHOTOS = 10;
const MAX_SIDE = 1600;

type Picked = { id: string; blob: Blob; preview: string };

/**
 * Réduit la photo dans le navigateur avant l'envoi : une photo de téléphone
 * fait souvent 4 à 12 Mo, et chaque modèle de la chaîne la relit. 1600 px
 * suffisent largement pour décrire et comparer un vêtement ou un bijou.
 */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file); // applique l'orientation EXIF
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.fillStyle = '#fff'; // un PNG transparent deviendrait noir en JPEG
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('jpeg'))), 'image/jpeg', 0.86),
  );
}

type Details = { brand: string; size: string; fit: string; material: string };
const NO_DETAILS: Details = { brand: '', size: '', fit: '', material: '' };
const DETAIL_FIELDS = [
  ['brand', 'Marque', 60, 'Ex. : la marque'],
  ['size', 'Taille', 20, 'M, 38, 42…'],
  ['fit', 'Coupe', 40, 'Slim, droite…'],
  ['material', 'Matière', 60, 'Coton, laine…'],
] as const;

/** Une case qui ouvre l'appareil (sur téléphone) ou la galerie. Le champ caché garde le clavier et le lecteur d'écran. */
function PickCase({ camera, big, onFiles, disabled }: { camera: boolean; big?: boolean; onFiles: (f: File[]) => void; disabled?: boolean }) {
  const [over, setOver] = useState(false);
  const label = camera ? 'Photo' : 'Galerie';
  return (
    <label
      data-file-pick
      className={`addp-case${big ? ' addp-case--big' : ''}${camera && big ? ' addp-case--main' : ''}${over ? ' is-over' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); onFiles(Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith('image/'))); }}
      aria-disabled={disabled || undefined}
    >
      <Icon2 name={camera ? 'camera' : 'image'} size={big ? 32 : 22} />
      <span>{label}</span>
      <input
        type="file"
        accept="image/*"
        multiple={!camera}
        capture={camera ? 'environment' : undefined}
        disabled={disabled}
        aria-label={camera ? (big ? 'Prendre une photo' : 'Ajouter une photo avec l’appareil') : (big ? 'Choisir dans la galerie' : 'Ajouter des photos depuis la galerie')}
        onChange={(e) => { const f = Array.from(e.target.files ?? []); e.target.value = ''; onFiles(f); }}
      />
    </label>
  );
}

/**
 * L'ajout en deux temps (22/11 sur l'app, 08/12 sur le site) : deux grandes
 * cases, Photo et Galerie ; puis une étape de préparation où l'on voit les
 * photos, dit quelles pièces générer et, pour une seule photo, ce qu'on sait
 * du vêtement. Rien ne part avant « Générer » ; un échec rend la préparation
 * intacte.
 */
export function AddPiece({ spaceId }: { spaceId: string }) {
  const router = useRouter();
  const [items, setItems] = useState<Picked[]>([]);
  const [hint, setHint] = useState('');
  const [details, setDetails] = useState<Details>(NO_DETAILS);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState<string | undefined>(undefined);
  const [progress, setProgress] = useState<string | null>(null);
  const [manual, setManual] = useState(false);
  const busy = progress !== null;

  // Les aperçus sont des URL d'objets : on les libère en quittant l'écran.
  const itemsRef = useRef(items);
  itemsRef.current = items;
  useEffect(() => () => itemsRef.current.forEach((i) => URL.revokeObjectURL(i.preview)), []);

  // « Ou la ranger à la main » (suivi des pièces) ouvre directement la saisie.
  useEffect(() => {
    if (window.location.hash === '#a-la-main') setManual(true);
  }, []);

  async function addFiles(files: File[]) {
    if (!files.length || busy) return;
    setError(null);
    setCode(undefined);
    const room = MAX_PHOTOS - itemsRef.current.length;
    if (files.length > room) setError(`${MAX_PHOTOS} photos au plus à la fois : les suivantes n'ont pas été ajoutées.`);

    const added: Picked[] = [];
    for (const file of files.slice(0, Math.max(0, room))) {
      try {
        const blob = await shrink(file);
        added.push({ id: crypto.randomUUID(), blob, preview: URL.createObjectURL(blob) });
      } catch {
        setError(`« ${file.name} » ne se lit pas. Essaie une photo JPEG ou PNG.`);
      }
    }
    setItems((prev) => [...prev, ...added]);
  }

  function remove(id: string) {
    setError(null);
    setItems((prev) => {
      const gone = prev.find((i) => i.id === id);
      if (gone) URL.revokeObjectURL(gone.preview);
      return prev.filter((i) => i.id !== id);
    });
  }

  async function generate(e: FormEvent) {
    e.preventDefault();
    if (!items.length || busy) return;
    setError(null);
    setCode(undefined);

    const supabase = createBrowserClient();
    // Un nom neuf à chaque essai : une photo d'un essai raté ne bloque jamais le suivant.
    const paths = items.map(() => `${spaceId}/${crypto.randomUUID()}.jpg`);
    try {
      // Toutes les photos partent en même temps : l'attente ne s'allonge pas avec leur nombre.
      setProgress(items.length > 1 ? `Envoi de ${items.length} photos` : 'Envoi de ta photo');
      const sent = await Promise.all(items.map((item, k) =>
        supabase.storage.from('uploads').upload(paths[k], item.blob, { contentType: 'image/jpeg' }),
      ));
      if (sent.some((r) => r.error)) throw new Error("Une photo n'a pas pu être envoyée. Vérifie ta connexion et réessaie.");

      setProgress('Kodi prend le relais');
      const res = await requestAiGarments({ paths, hint, details: items.length === 1 ? details : undefined });
      if (res?.error) {
        setCode(res.code);
        throw new Error(res.error);
      }

      items.forEach((i) => URL.revokeObjectURL(i.preview));
      // Le suivi de la génération est sur cet écran, au-dessus de l'ajout (11/12) : la préparation
      // se vide, la page se relit avec les nouvelles tâches, et l'on peut confier une autre photo.
      setItems([]);
      setHint('');
      setDetails(NO_DETAILS);
      setProgress(null);
      router.refresh();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      // Rien n'est confié à l'agent : les photos déposées ne servent plus, la préparation reste telle quelle.
      await supabase.storage.from('uploads').remove(paths);
      setError(err instanceof Error ? err.message : "La demande n'est pas partie. Réessaie.");
      setProgress(null);
    }
  }

  const n = items.length;

  if (manual) {
    return (
      <Card i={1}>
        <h2 id="a-la-main" className="section-title" style={{ justifyContent: 'center', scrollMarginTop: 80 }}>Je la saisis</h2>
        <ManualForm />
        <button type="button" className="btn btn-ghost" style={{ alignSelf: 'center' }} onClick={() => { setManual(false); history.replaceState(null, '', window.location.pathname); }}>
          Ajouter avec une photo
        </button>
      </Card>
    );
  }

  // Premier temps : deux grandes cases, rien d'autre.
  if (!n) {
    return (
      <>
        {error ? <ErrorNote>{error}</ErrorNote> : null}
        <div className="addp-cases rise">
          <PickCase camera big onFiles={(f) => void addFiles(f)} />
          <PickCase camera={false} big onFiles={(f) => void addFiles(f)} />
        </div>
        <button type="button" className="addp-manual" onClick={() => setManual(true)}>
          Ou la saisir sans photo
        </button>
      </>
    );
  }

  // Second temps : la préparation. Seul « Générer » envoie à Kodi.
  const one = n === 1;
  return (
    <form onSubmit={generate} className="addp-prep" aria-busy={busy || undefined}>
      {error ? <Problem error={error} code={code} /> : null}

      <h2 className="addp-prep__title">{one ? 'Ta photo' : `${n} photos`}</h2>

      <ul className={`addp-strip${one ? ' addp-strip--one' : ''}`} aria-label="Photos choisies" data-scroll>
        {items.map((item, i) => (
          <li key={item.id} className="addp-photo pop" style={{ '--i': i } as CSSProperties}>
            <img src={item.preview} alt={`Photo ${i + 1}`} />
            {busy ? <span className="shimmer" style={{ position: 'absolute', inset: 0 }} aria-hidden="true" /> : null}
            {/* Zone de 44 px pour le doigt, pastille de 30 px pour l'œil. */}
            <button type="button" className="addp-photo__remove" onClick={() => remove(item.id)} disabled={busy} aria-label={`Retirer la photo ${i + 1}`}>
              <span><Icon d={ICON.close} size={13} width={2.2} /></span>
            </button>
          </li>
        ))}
        {n < MAX_PHOTOS ? (
          <li className="addp-more">
            <PickCase camera onFiles={(f) => void addFiles(f)} disabled={busy} />
            <PickCase camera={false} onFiles={(f) => void addFiles(f)} disabled={busy} />
          </li>
        ) : null}
      </ul>

      <Card i={1} style={{ gap: 12, padding: 16 }}>
        <label htmlFor="addp-hint" className="eyebrow" style={{ textAlign: 'left' }}>Pièces à générer</label>
        <input
          id="addp-hint"
          type="text"
          value={hint}
          onChange={(e) => setHint(e.target.value)}
          maxLength={280}
          placeholder="Toutes, ou : la veste et le jean"
          aria-describedby={one ? undefined : 'addp-hint-note'}
          disabled={busy}
          className="input"
        />
        {!one ? <p id="addp-hint-note" className="small muted">Vaut pour chaque photo.</p> : null}
      </Card>

      {/* Marque, taille, coupe, matière : pour un seul vêtement, elles vont sur sa fiche. */}
      {one ? (
        <Card i={2} style={{ gap: 14, padding: 16 }}>
          <fieldset disabled={busy} className="addp-details">
            <legend className="addp-details__head">
              <span className="eyebrow">Précisions</span>
              <span className="small muted">Facultatif</span>
            </legend>
            <div className="addp-details__grid">
            {DETAIL_FIELDS.map(([key, label, max, example]) => (
              <Field key={key} label={label}>
                <input
                  type="text"
                  value={details[key]}
                  onChange={(e) => setDetails((d) => ({ ...d, [key]: e.target.value }))}
                  maxLength={max}
                  placeholder={example}
                  className="input"
                />
              </Field>
            ))}
            </div>
          </fieldset>
        </Card>
      ) : null}

      {/* Une seule ligne, au moment où la photo va partir (RGPD). */}
      <p className="small muted center">Photo effacée sous 30 jours. Évite d’y montrer ton visage.</p>

      {busy ? <KodeThinking phrases={[progress ?? THINKING.send[0], ...THINKING.send]} center /> : null}

      <div className="addp-go">
        <button type="submit" disabled={busy} className="btn btn-primary btn-block">
          {busy ? <span className="spinner" aria-hidden="true" /> : null}
          {progress ?? (one ? 'Générer' : `Générer ${n} photos`)}
        </button>
      </div>
    </form>
  );
}
