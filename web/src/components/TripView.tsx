'use client';

import Link from 'next/link';
import { useState, useTransition, type CSSProperties } from 'react';
import { useRouter } from 'next/navigation';
import { deleteTrip, planTrip } from '@/app/actions';
import type { PlannedDay } from '@/lib/agenda';
import type { Weather } from '@/lib/contexte';
import type { OutfitPiece } from '@/lib/kode';
import { headToToe } from '@/lib/outfits';
import { LETTRES, cap, longLabel, spanLabel, weekday, type Iso } from '@/lib/planning';
import { suitcase, type Trip } from '@/lib/voyages';
import { Garment, SHAPE_BY_CATEGORY } from '@/components/garments';
import { Icon } from '@/components/icons';
import { KodeThinking } from '@/components/KodeThinking';
import { WeatherIcon } from '@/components/WeatherIcon';

export type TripData = {
  trip: Trip;
  today: Iso;
  days: Iso[];
  weather: Record<Iso, Weather & { saison: boolean }>;
  /** Une partie de la météo n'est que la saison (l'an dernier à la même date). */
  saison: boolean;
  planned: Record<Iso, PlannedDay>;
  /** Un haut et un bas, ou une robe : de quoi composer. */
  ready: boolean;
};

/** Les pièces d'une tenue, de la tête aux pieds. */
const ordered = (pieces: OutfitPiece[]) => headToToe(pieces.map((x) => ({ ...x, category_id: x.category, kind: null })));

function Mini({ p, size }: { p: OutfitPiece; size: number }) {
  return p.url ? (
    <img src={p.url} alt="" loading="lazy" decoding="async" />
  ) : (
    <Garment shape={SHAPE_BY_CATEGORY[p.category] ?? 'tshirt'} size={size} fill={p.colour ?? 'var(--tile-2)'} stroke="var(--stage-line)" />
  );
}

/**
 * Un voyage (comme l'écran Voyage de l'app) : la photo du lieu et son nom,
 * la météo sur place jour par jour, une tenue par jour (un toucher l'ouvre
 * dans le calendrier, où on la change), la valise qui en découle, et
 * « Kodi refait les tenues ».
 */
export function TripView({ data, calendar = '/calendrier', failed = false, demo = false }: { data: TripData; calendar?: string; failed?: boolean; demo?: boolean }) {
  const { trip, today, days, weather, saison, planned, ready } = data;
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(
    failed ? { text: 'Kodi n’a pas encore habillé ces jours. Tu pourrais lui redemander.', error: false } : null,
  );
  const [removing, setRemoving] = useState(false);
  const future = days.some((d) => d >= today);
  const bag = suitcase(days, (d) => planned[d]?.outfit.pieces ?? null);
  const dressed = days.filter((d) => planned[d]).length;

  function redo() {
    if (demo) return setMessage({ text: 'La planche ne prépare pas de tenues : il faut un compte.', error: false });
    start(async () => {
      setMessage(null);
      const res = await planTrip(trip.id).catch(() => ({ error: 'Kodi n’a pas pu préparer ce voyage. Réessaie dans un instant.' }));
      if ('error' in res) return setMessage({ text: res.error, error: true });
      setMessage({ text: 'Kodi a refait tes tenues', error: false });
      router.refresh();
    });
  }

  function remove() {
    if (demo) return setRemoving(false);
    start(async () => {
      const res = await deleteTrip(trip.id).catch(() => ({ error: 'Le voyage n’a pas pu être supprimé. Réessaie dans un instant.' }));
      if ('error' in res) {
        setRemoving(false);
        return setMessage({ text: res.error, error: true });
      }
      router.push(`${calendar}?vue=mois`);
    });
  }

  return (
    <div className="trip">
      {/* La photo du lieu, son nom posé dessus. */}
      <figure className="trip-photo rise" style={{ '--i': 0 } as CSSProperties}>
        <div className="trip-photo__frame">
          {trip.image ? (
            <img src={trip.image.url} alt={`Photo de ${trip.destination}`} decoding="async" />
          ) : (
            <span className="trip-photo__empty" aria-hidden="true"><Icon name="suitcase" size={42} /></span>
          )}
          <div className="trip-photo__name glass">
            <h1 className="trip-photo__title">{trip.destination}</h1>
            <span className="home-kicker">{[trip.country, spanLabel(trip.start, trip.end)].filter(Boolean).join(' · ')}</span>
          </div>
        </div>
        {trip.image?.credit ? (
          <figcaption className="small muted trip-photo__credit">
            {trip.image.page ? <a href={trip.image.page} target="_blank" rel="noreferrer noopener">{trip.image.credit}</a> : trip.image.credit}
          </figcaption>
        ) : null}
      </figure>

      <ul className="trip-chips rise" style={{ '--i': 1 } as CSSProperties} aria-label="Le voyage">
        {[`${days.length} jour${days.length > 1 ? 's' : ''}`, trip.purpose, ...trip.activities].map((x) => (
          <li key={x} className="dot-chip"><i />{x}</li>
        ))}
      </ul>

      {/* La météo sur place, jour par jour. */}
      <section className="glass card trip-card rise" style={{ '--i': 2 } as CSSProperties} aria-labelledby="trip-weather">
        <h2 id="trip-weather" className="home-tag">{saison ? 'Météo sur place · prévision et saison' : 'Météo sur place'}</h2>
        <div className="trip-weather scroll-x">
          {days.map((d) => {
            const w = weather[d];
            return (
              <div key={d} className="trip-weather__day" data-saison={w?.saison || undefined} aria-label={`${cap(longLabel(d))}${w ? `, ${w.t} degrés, ${w.label}${w.saison ? ', d’après la saison' : ''}` : ', météo pas encore connue'}`} role="img">
                <span className="home-kicker">{LETTRES[weekday(d)]}</span>
                <strong>{Number(d.slice(8, 10))}</strong>
                {w ? <WeatherIcon kind={w.kind} size={18} /> : <span style={{ height: 18 }} />}
                <span className="home-kicker">{w ? `${w.t}°` : '·'}</span>
              </div>
            );
          })}
        </div>
        {saison ? <p className="small muted">Au-delà de quinze jours, c’est la météo de l’an dernier à la même date.</p> : null}
      </section>

      {/* Une tenue par jour : la proposition de Kodi, à changer dans le calendrier. */}
      <section className="glass card trip-card rise" style={{ '--i': 3 } as CSSProperties} aria-labelledby="trip-days">
        <div className="trip-card__head">
          <h2 id="trip-days" className="home-tag">Une tenue par jour</h2>
          <span className="home-kicker">{`${dressed}/${days.length}`}</span>
        </div>
        {pending && !removing ? (
          <div className="band"><KodeThinking phrases={['Kodi refait chaque jour', 'Kodi regarde la météo sur place', 'Kodi fait ta valise']} /></div>
        ) : (
          <ol className="trip-days">
            {days.map((d, i) => {
              const o = planned[d];
              const w = weather[d];
              const ps = o ? ordered(o.outfit.pieces).slice(0, 5) : [];
              const href = `${calendar}?vue=mois&jour=${d}`;
              const past = d < today;
              return (
                <li key={d} className="trip-day-row">
                  <div className="trip-day-row__date">
                    <span className="home-kicker">{`Jour ${i + 1}`}</span>
                    <span className="stat trip-day-row__num">{d.slice(8, 10)}</span>
                    <span className="small muted">{cap(longLabel(d).split(' ')[0])}{w ? ` · ${w.t}°` : ''}</span>
                  </div>
                  {o ? (
                    <Link href={href} className="trip-outfit" aria-label={`Jour ${i + 1}, ${o.outfit.title}${o.worn ? ', portée' : past ? '' : ', changer'}`}>
                      {ps.map((p) => <span key={p.id} className="trip-outfit__piece"><Mini p={p} size={34} /></span>)}
                      {o.worn ? <span className="dk-tag dk-tag--butter trip-outfit__tag">Portée</span> : null}
                    </Link>
                  ) : past ? (
                    <span className="trip-outfit trip-outfit--empty" aria-label={`Jour ${i + 1}, pas de tenue`}><span className="small muted">Pas de tenue</span></span>
                  ) : (
                    <Link href={href} className="trip-outfit trip-outfit--empty" aria-label={`Jour ${i + 1}, choisir une tenue`}>
                      <Icon name="plus" size={22} />
                    </Link>
                  )}
                </li>
              );
            })}
          </ol>
        )}
        {future ? (
          <button type="button" className="btn btn-glass btn-block" disabled={pending || !ready} onClick={redo}>
            <Icon name="sparkle" size={18} /> Kodi refait les tenues
          </button>
        ) : null}
        {!ready ? <p className="small muted">Ajoute un haut et un bas, ou une robe : Kodi aura de quoi composer.</p> : null}
        {message ? <p role={message.error ? 'alert' : 'status'} style={{ fontSize: 12.5, color: message.error ? 'var(--danger)' : 'var(--muted)' }}>{message.text}</p> : null}
      </section>

      {/* La valise : les pièces qui partent, une seule fois chacune. */}
      {bag.length ? (
        <section className="glass card trip-card rise" style={{ '--i': 4 } as CSSProperties} aria-labelledby="trip-bag">
          <div className="trip-card__head">
            <h2 id="trip-bag" className="home-tag"><Icon name="suitcase" size={14} /> Ta valise</h2>
            <span className="home-kicker">{`${bag.length} pièce${bag.length > 1 ? 's' : ''} · ${days.length} jour${days.length > 1 ? 's' : ''}`}</span>
          </div>
          <ul className="trip-bag">
            {bag.map((p) => (
              <li key={p.id} className="trip-bag__piece" title={p.name}>
                <Mini p={p} size={42} />
                <span className="sr-only">{p.name}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {removing ? (
        <div className="trip-delete" role="group" aria-label="Supprimer ce voyage">
          <p className="small">Le voyage et ses tenues prévues partent. Une journée déjà portée reste dans le calendrier.</p>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-ghost" onClick={() => setRemoving(false)} disabled={pending}>Annuler</button>
            <button type="button" className="btn btn-dark" style={{ flex: 1 }} onClick={remove} disabled={pending}>
              {pending ? <span className="spinner" aria-hidden="true" /> : null} Supprimer
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn btn-ghost trip-delete__open" onClick={() => setRemoving(true)}>Supprimer ce voyage</button>
      )}
    </div>
  );
}
