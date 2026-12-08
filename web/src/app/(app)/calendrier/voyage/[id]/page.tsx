import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getViewer } from '@/lib/space';
import { parisDay } from '@/lib/dates';
import { canCompose } from '@/lib/outfits';
import { outfitViews, OUTFIT_SELECT, type OutfitRow } from '@/lib/kode';
import type { PlannedDay } from '@/lib/agenda';
import { TRIP_SELECT, toTrip, tripDays, tripInfos, tripWeather, type TripRow } from '@/lib/voyages';
import { TripView } from '@/components/TripView';
import { Icon } from '@/components/icons';
import { Screen } from '@/components/ui';

// « Kodi refait les tenues » attend Kodi (action planTrip).
export const maxDuration = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Un voyage : la photo du lieu, sa météo jour par jour, une tenue par jour, la valise. */
export default async function Voyage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tenues?: string }> }) {
  const { id } = await params;
  const { tenues } = await searchParams;
  const viewer = await getViewer();
  if (!viewer) redirect(`/connexion?suite=/calendrier/voyage/${id}`);
  if (!UUID.test(id)) notFound();
  const supabase = await createClient();

  const { data: row } = await supabase.from('trips').select(TRIP_SELECT).eq('id', id).eq('space_id', viewer.spaceId).maybeSingle();
  if (!row) notFound();
  const trip = toTrip(row as unknown as TripRow);
  const days = tripDays(trip.start, trip.end);

  // La météo n'attend pas plus de 4 s : la page s'affiche sans elle.
  const [planned, garments, infos] = await Promise.all([
    supabase
      .from('planned_days')
      .select(`day, worn, outfits(${OUTFIT_SELECT})`)
      .eq('space_id', viewer.spaceId)
      .gte('day', trip.start)
      .lte('day', trip.end),
    supabase.from('garments').select('category_id').eq('status', 'active'),
    tripInfos(supabase, trip, 4000),
  ]);

  const rows = ((planned.data ?? []) as unknown as { day: string; worn: boolean; outfits: OutfitRow | null }[]).filter((r) => r.outfits);
  const views = await outfitViews(supabase, rows.map((r) => ({ outfit: r.outfits! })));
  const byDay: Record<string, PlannedDay> = {};
  for (const r of rows) {
    const v = views.get(r.outfits!.id);
    if (v) byDay[r.day.slice(0, 10)] = { worn: r.worn, outfit: { id: v.id, title: v.title, pieces: v.pieces } };
  }
  const weather = tripWeather(infos);

  return (
    <Screen>
      <Link href="/calendrier?vue=mois" className="trip-back"><Icon name="chevronLeft" size={18} /> Calendrier</Link>
      <TripView
        failed={tenues === '0'}
        data={{
          trip,
          today: parisDay(0),
          days,
          weather: weather.days,
          saison: weather.saison,
          planned: byDay,
          ready: canCompose((garments.data ?? []) as { category_id: string }[]),
        }}
      />
    </Screen>
  );
}
