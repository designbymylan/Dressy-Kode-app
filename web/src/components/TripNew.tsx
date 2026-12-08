'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useRouter } from 'next/navigation';
import { createTrip, planTrip, searchPlaces } from '@/app/actions';
import { Icon } from '@/components/icons';
import { KodeThinking } from '@/components/KodeThinking';
import { addDays, cap, longLabel, monthGrid, monthKey, monthLabel, offsetOf, shiftMonth, spanLabel, type Iso } from '@/lib/planning';
import { TRIP_ACTIVITIES, TRIP_MAX_AHEAD, TRIP_MAX_DAYS, TRIP_PURPOSES, type Lieu, type TripPurpose } from '@/lib/voyages';

const LETTRES_LUNDI = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

/** La planche, sans compte : quelques destinations connues, comme la démonstration de l'app. */
export const LIEUX_DEMO: Lieu[] = [
  { nom: 'Tokyo', pays: 'Japon', region: null, lat: 35.69, lon: 139.69 },
  { nom: 'Lisbonne', pays: 'Portugal', region: null, lat: 38.72, lon: -9.14 },
  { nom: 'New York', pays: 'États-Unis', region: null, lat: 40.71, lon: -74.01 },
  { nom: 'Londres', pays: 'Royaume-Uni', region: null, lat: 51.51, lon: -0.13 },
  { nom: 'Rome', pays: 'Italie', region: null, lat: 41.9, lon: 12.5 },
  { nom: 'Marrakech', pays: 'Maroc', region: null, lat: 31.63, lon: -8.01 },
];
const sansAccents = (x: string) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const where = (l: Lieu) => [l.region, l.pays].filter(Boolean).join(', ');

/**
 * Préparer un voyage (comme l'écran Voyage de l'app) : où, quand, pourquoi.
 * La destination se cherche dans le monde un instant après la dernière
 * lettre ; on touche le départ puis le retour ; le motif et les activités
 * partent chez Kodi avec la météo sur place. Le voyage est enregistré, puis
 * Kodi habille chaque jour, et l'on arrive sur le voyage.
 */
export function TripNew({ today, ready, demo = false, base = '/calendrier/voyage' }: { today: Iso; ready: boolean; demo?: boolean; base?: string }) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [found, setFound] = useState<Lieu[]>([]);
  const [searching, setSearching] = useState(false);
  const [lieu, setLieu] = useState<Lieu | null>(null);
  const [at, setAt] = useState(0);
  const [start, setStart] = useState<Iso | null>(null);
  const [end, setEnd] = useState<Iso | null>(null);
  const [purpose, setPurpose] = useState<TripPurpose>('Plaisir');
  const [activities, setActivities] = useState<string[]>([]);
  const [busy, setBusy] = useState<null | 'save' | 'plan'>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const call = useRef(0);

  // La recherche part un instant après la dernière lettre ; une réponse arrivée trop tard est ignorée.
  useEffect(() => {
    const text = q.trim();
    if (lieu || text.length < 2) {
      setFound([]);
      setSearching(false);
      return;
    }
    const n = ++call.current;
    setSearching(true);
    const timer = setTimeout(async () => {
      const list = demo
        ? LIEUX_DEMO.filter((l) => sansAccents(l.nom).startsWith(sansAccents(text)))
        : await searchPlaces(text).then((r) => ('error' in r ? [] : r.lieux)).catch(() => []);
      if (n !== call.current) return;
      setFound(list);
      setSearching(false);
    }, 380);
    return () => clearTimeout(timer);
  }, [q, lieu, demo]);

  const month = shiftMonth(monthKey(today), at);
  const { name, year } = monthLabel(month);
  const last = addDays(today, TRIP_MAX_AHEAD);
  const days = start ? offsetOf(end ?? start, start) + 1 : 0;
  const ok = !!lieu && !!start && ready && !busy;

  const pick = (iso: Iso) => {
    setNotice(null);
    if (!start || end || iso < start) {
      setStart(iso);
      setEnd(null);
    } else if (offsetOf(iso, start) + 1 <= TRIP_MAX_DAYS) setEnd(iso === start ? null : iso);
    else setNotice(`Un voyage dure ${TRIP_MAX_DAYS} jours au plus.`);
  };

  async function go() {
    if (!lieu || !start) return;
    setError(null);
    if (demo) return setError('La planche ne prépare pas de voyage : il faut un compte.');
    setBusy('save');
    const made = await createTrip({ lieu, start, end: end ?? start, purpose, activities }).catch(() => ({ error: 'Le voyage n’a pas pu être enregistré. Réessaie dans un instant.' }));
    if ('error' in made) {
      setBusy(null);
      return setError(made.error);
    }
    setBusy('plan');
    const plan = await planTrip(made.id).catch(() => ({ error: 'Kodi tarde' }));
    // Le voyage existe même si Kodi n'a pas répondu : on y va, il pourra refaire les tenues.
    router.push(`${base}/${made.id}${'error' in plan ? '?tenues=0' : ''}`);
  }

  return (
    <div className="trip-new">
      <section className="glass card trip-card rise" style={{ '--i': 1 } as CSSProperties} aria-labelledby="trip-where">
        <h2 id="trip-where" className="home-tag"><Icon name="suitcase" size={14} /> Où pars-tu ?</h2>
        {lieu ? (
          <button
            type="button"
            className="trip-place-chosen"
            aria-label={`${lieu.nom}, changer de destination`}
            onClick={() => {
              setLieu(null);
              setQ('');
              requestAnimationFrame(() => field.current?.focus());
            }}
          >
            <span className="trip-place-chosen__name">{[lieu.nom, lieu.pays].filter(Boolean).join(', ')}</span>
            <Icon name="close" size={16} />
          </button>
        ) : (
          <div className="trip-search">
            <label className="dress-search__field">
              <Icon name="search" size={18} />
              <span className="sr-only">Destination</span>
              <input
                ref={field}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Tokyo, Lisbonne, New York…"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="search"
                aria-controls="trip-places"
                aria-autocomplete="list"
              />
            </label>
            <ul id="trip-places" className="trip-places" aria-live="polite" aria-busy={searching}>
              {found.map((l, k) => (
                <li key={`${l.nom}-${l.lat}-${k}`}>
                  <button
                    type="button"
                    className="trip-place"
                    aria-label={[l.nom, l.region, l.pays].filter(Boolean).join(', ')}
                    onClick={() => {
                      setLieu(l);
                      setFound([]);
                    }}
                  >
                    <span className="trip-place__icon" aria-hidden="true"><Icon name="target" size={16} /></span>
                    <span className="trip-place__text">
                      <strong>{l.nom}</strong>
                      {where(l) ? <span className="small muted">{where(l)}</span> : null}
                    </span>
                  </button>
                </li>
              ))}
              {!searching && q.trim().length >= 2 && !found.length ? <li className="small muted trip-places__none">Aucun lieu trouvé.</li> : null}
            </ul>
          </div>
        )}
      </section>

      <section className="glass card trip-card rise" style={{ '--i': 2 } as CSSProperties} aria-labelledby="trip-when">
        <div className="trip-card__head">
          <h2 id="trip-when" className="home-tag"><Icon name="calendar" size={14} /> Quand ?</h2>
          <span className="home-kicker" aria-live="polite">
            {start ? `${spanLabel(start, end ?? start)} · ${days} jour${days > 1 ? 's' : ''}` : 'Le départ, puis le retour'}
          </span>
        </div>
        <div className="cal-week__head">
          <h3 className="cal-title" style={{ fontSize: 22 }}>{cap(name)}{year !== Number(today.slice(0, 4)) ? ` ${year}` : ''}</h3>
          <div className="cal-nav">
            <button type="button" className="icon-btn" aria-label="Mois précédent" disabled={at <= 0} onClick={() => setAt(at - 1)}><Icon name="chevronLeft" size={18} /></button>
            <button type="button" className="icon-btn" aria-label="Mois suivant" disabled={at >= 12} onClick={() => setAt(at + 1)}><Icon name="chevronRight" size={18} /></button>
          </div>
        </div>
        <div className="cal-grid" role="group" aria-label="Choisir le départ puis le retour">
          <div className="cal-grid__row" aria-hidden="true">
            {LETTRES_LUNDI.map((l, i) => <span key={i} className="home-kicker" style={{ textAlign: 'center' }}>{l}</span>)}
          </div>
          {monthGrid(month).map((week, w) => (
            <div key={w} className="cal-grid__row">
              {week.map((iso, k) => {
                if (!iso) return <span key={k} />;
                const edge = iso === start || iso === end;
                const inside = !!start && !!end && iso > start && iso < end;
                return (
                  <button
                    key={iso}
                    type="button"
                    className="cal-cell trip-day"
                    data-on={edge}
                    data-trip={inside}
                    data-today={iso === today}
                    aria-pressed={edge || inside}
                    aria-label={`${cap(longLabel(iso))}${iso === start ? ', départ' : iso === end ? ', retour' : ''}`}
                    disabled={iso < today || iso > last}
                    onClick={() => pick(iso)}
                  >
                    <span className="cal-cell__num">{Number(iso.slice(8, 10))}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        {notice ? <p className="small muted" role="status">{notice}</p> : null}
      </section>

      <section className="glass card trip-card rise" style={{ '--i': 3 } as CSSProperties} aria-labelledby="trip-why">
        <h2 id="trip-why" className="home-tag">Pourquoi ?</h2>
        <div className="dress-filters__chips" role="radiogroup" aria-label="Motif du voyage">
          {TRIP_PURPOSES.map((p) => (
            <button key={p} type="button" className="chip" role="radio" aria-checked={purpose === p} onClick={() => setPurpose(p)}>{p}</button>
          ))}
        </div>
        <h3 className="home-kicker">Au programme</h3>
        <div className="dress-filters__chips" role="group" aria-label="Activités prévues">
          {TRIP_ACTIVITIES.map((a) => (
            <button
              key={a}
              type="button"
              className="chip"
              aria-pressed={activities.includes(a)}
              onClick={() => setActivities(activities.includes(a) ? activities.filter((x) => x !== a) : [...activities, a])}
            >
              {a}
            </button>
          ))}
        </div>
      </section>

      {busy ? (
        <div className="band trip-busy" role="status">
          <KodeThinking phrases={busy === 'save' ? ['Kodi regarde la météo sur place', 'Kodi cherche une photo du lieu'] : ['Kodi fait ta valise', 'Kodi compose chaque jour', 'Kodi regarde la météo sur place']} />
        </div>
      ) : (
        <button type="button" className="btn btn-primary btn-block rise" style={{ '--i': 4 } as CSSProperties} disabled={!ok} onClick={go}>
          <Icon name="sparkle" size={18} /> {ready ? 'Préparer mes tenues' : 'Ajoute d’abord quelques pièces'}
        </button>
      )}
      {error ? <p role="alert" style={{ fontSize: 12.5, color: 'var(--danger)' }}>{error}</p> : null}
    </div>
  );
}
