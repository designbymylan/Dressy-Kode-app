/**
 * Les voyages (07/10 sur l'app, 08/12 sur le site) : une destination cherchée
 * dans le monde, des dates, un motif, des activités ; la photo du lieu et sa
 * météo jour par jour (fonction `donnees`, actions `lieux` et `voyage`) ; une
 * tenue par jour préparée par Kodi (fonction `kode`, action `planifier`), et
 * la valise qui en découle. Même table `trips` que l'app, mêmes valeurs.
 */
import { KIND, type Weather } from '@/lib/contexte';
import type { createClient } from '@/lib/supabase/server';
import { addDays, offsetOf, type Iso } from '@/lib/planning';

type Db = Awaited<ReturnType<typeof createClient>>;

export type TripPurpose = 'Plaisir' | 'Travail' | 'Les deux';
export const TRIP_PURPOSES: TripPurpose[] = ['Plaisir', 'Travail', 'Les deux'];
export const TRIP_ACTIVITIES = ['Visites à pied', 'Musées', 'Restaurants', 'Soirées', 'Plage', 'Randonnée', 'Réunions', 'Dîners d’affaires', 'Shopping', 'Mariage ou fête'];

/** Un voyage dure 30 jours au plus (comme l'app), et part dans l'année qui vient. */
export const TRIP_MAX_DAYS = 30;
export const TRIP_MAX_AHEAD = 365;

/** Un lieu du monde, tel que la fonction `donnees` le rend. */
export type Lieu = { nom: string; pays: string | null; region: string | null; lat: number; lon: number };

export type TripImage = { url: string; credit: string; page?: string | null };

export type Trip = {
  id: string;
  destination: string;
  country: string | null;
  lat: number | null;
  lon: number | null;
  start: Iso;
  end: Iso;
  purpose: TripPurpose;
  activities: string[];
  image: TripImage | null;
};

export const TRIP_SELECT = 'id, destination, country, latitude, longitude, starts_on, ends_on, purpose, activities, image';

export type TripRow = {
  id: string;
  destination: string;
  country: string | null;
  latitude: number | null;
  longitude: number | null;
  starts_on: string;
  ends_on: string;
  purpose: string | null;
  activities: string[] | null;
  image: TripImage | null;
};

export const toTrip = (r: TripRow): Trip => ({
  id: r.id,
  destination: r.destination,
  country: r.country,
  lat: r.latitude,
  lon: r.longitude,
  start: r.starts_on.slice(0, 10),
  end: r.ends_on.slice(0, 10),
  purpose: TRIP_PURPOSES.includes(r.purpose as TripPurpose) ? (r.purpose as TripPurpose) : 'Plaisir',
  activities: r.activities ?? [],
  image: r.image ?? null,
});

/** Les jours du voyage, du départ au retour compris. */
export function tripDays(start: Iso, end: Iso): Iso[] {
  const n = Math.max(0, offsetOf(end, start));
  return Array.from({ length: Math.min(n, TRIP_MAX_DAYS - 1) + 1 }, (_, i) => addDays(start, i));
}

/** Ce que la fonction `donnees` rend pour un voyage : la photo, la prévision, et la saison au-delà. */
type Ciel = keyof typeof KIND;
export type JourVoyage = { date: string; max: number; min: number; ciel: Ciel; libelle: string; nature: 'prevision' | 'saison' };
type Bloc<T> = { valeur: T | null };
export type InfosVoyage = { photo: Bloc<{ url: string; credit: string; page: string | null }> | null; prevision: Bloc<JourVoyage[]> | null; saison: Bloc<JourVoyage[]> | null };

/** La météo du voyage, jour par jour, et si une partie n'est que la saison (pas encore de prévision). */
export function tripWeather(infos: InfosVoyage | null): { days: Record<Iso, Weather & { saison: boolean }>; saison: boolean } {
  const days: Record<Iso, Weather & { saison: boolean }> = {};
  let saison = false;
  for (const b of [infos?.prevision, infos?.saison]) {
    for (const j of b?.valeur ?? []) {
      if (days[j.date]) continue;
      days[j.date] = { t: Math.round(j.max), low: Math.round(j.min), kind: KIND[j.ciel] ?? 'nuages', label: j.libelle, saison: j.nature === 'saison' };
      if (j.nature === 'saison') saison = true;
    }
  }
  return { days, saison };
}

/** La valise : chaque pièce des tenues du voyage, une seule fois, dans l'ordre où elle part. */
export function suitcase<P extends { id: string }>(days: Iso[], outfitOf: (d: Iso) => P[] | null): P[] {
  const seen = new Map<string, P>();
  for (const d of days) for (const p of outfitOf(d) ?? []) if (!seen.has(p.id)) seen.set(p.id, p);
  return [...seen.values()];
}

/** La phrase donnée à Kodi avec le voyage. */
export const tripNote = (activities: string[]) => (activities.length ? `Activités prévues : ${activities.join(', ')}.` : '');

/** La photo du lieu et sa météo jour par jour, ou null s'ils n'arrivent pas à temps. */
export async function tripInfos(supabase: Db, t: Pick<Trip, 'destination' | 'lat' | 'lon' | 'start' | 'end'>, wait = 6000): Promise<InfosVoyage | null> {
  if (t.lat === null || t.lon === null) return null;
  const call = supabase.functions
    .invoke<InfosVoyage>('donnees', { body: { action: 'voyage', nom: t.destination, lat: t.lat, lon: t.lon, debut: t.start, fin: t.end } })
    .then(({ data, error }) => (error || !data ? null : data))
    .catch(() => null);
  return Promise.race([call, new Promise<null>((resolve) => setTimeout(() => resolve(null), wait))]);
}
