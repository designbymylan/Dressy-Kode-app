import { Fragment, type ReactNode } from 'react';
import Link from 'next/link';
import { TabHeader } from '@/components/TabHeader';
import type { Home } from '@/lib/accueil';
import { parisDateLabel, parisDay, parisHour } from '@/lib/dates';
import { tendancesChezToi } from '@/lib/contexte';
import { canCompose, missingForOutfit, sleeping } from '@/lib/outfits';
import { HomeToday } from '@/components/HomeToday';
import { HomeWeek } from '@/components/HomeWeek';
import { MostWorn, Month, NewPieces, Sleeping, Trend } from '@/components/HomeSections';
import { DEFAULT_MODULES, type HomeModule, type ModuleState } from '@/lib/modules';
import { WeatherIcon } from '@/components/WeatherIcon';
import { Icon } from '@/components/icons';
import { timeLabel } from '@/lib/planning';
import { Screen, Card } from '@/components/ui';
import { AvisBand } from '@/components/AvisBand';
import { HomePieces } from '@/components/HomePieces';
import type { Avis } from '@/lib/avis';

const WORD = { soleil: 'soleil', nuages: 'nuageux', pluie: 'pluie', averses: 'averses' } as const;

/**
 * L'accueil tel qu'il s'affiche, une fois les données lues (app/(app)/accueil
 * les lit, la planche /apercu/accueil les invente) : le salut, la tenue du
 * jour de la tête aux pieds, la semaine avec sa météo et ses tenues prévues,
 * les pièces à redécouvrir, la tendance, et, si on les ajoute dans
 * Personnaliser, le plus porté, les nouveautés et le mois. L'ordre et ce qui
 * s'affiche suivent `modules` (cookie de l'appareil, lib/modules.ts). Une
 * débutante (aucune tenue possible) ne voit que son premier pas ; les
 * sections reviennent dès la première tenue.
 */
export function HomeView({
  home,
  name,
  avis = null,
  modules = DEFAULT_MODULES,
  customize = '/accueil/personnaliser',
  space,
}: {
  home: Home;
  /** L'espace de la personne : ses rangées fixées sont gardées pour lui (la planche a le sien). */
  space: string;
  name: string | null;
  avis?: Avis | null;
  modules?: ModuleState[];
  /** Où mène « Personnaliser l'accueil » (la planche a la sienne). */
  customize?: string;
}) {
  const { pieces, outfits, worn, now, city, hasCity, eventsToday, nextEvent, week, trip, contexte } = home;
  const n = pieces.length;
  const ready = outfits.length > 0;
  const missing = missingForOutfit(pieces);

  // Le ciel du moment, en un mot ou deux (« Averses »).
  const skyWord = now ? now.mot ?? WORD[now.kind] : '';
  const sky = skyWord ? skyWord[0].toUpperCase() + skyWord.slice(1) : '';
  const dateLine = [parisDateLabel(), city].filter(Boolean).join(' · ');
  // Le salut suit l'heure (10/11) : « Bonjour » à 22 h sonne faux.
  const heure = parisHour();
  const salut = heure >= 18 || heure < 5 ? 'Bonsoir' : 'Bonjour';

  const trend = tendancesChezToi(contexte, pieces)[0] ?? null;

  return (
    <Screen className="home">
      {/* La capsule de l'accueil (09/12, comme l'app) : la marque, et Personnaliser, l'action propre à cet onglet. */}
      <TabHeader brand actions={[{ icon: 'sliders', label: 'Personnaliser l’accueil', href: customize }]} />
      {/* Le salut (09/12, comme l'app) : la date et la ville, le prénom sur une ligne. La tenue arrive juste dessous. */}
      <header className="home-hello rise" data-testid="home-hello">
        <p className="eyebrow">{dateLine}</p>
        <h1 className="home-hero">{salut}{name ? ` ${name}` : ''}</h1>
      </header>

      {/* Ta journée (09/12) : la météo et le prochain rendez-vous, côte à côte, chacun mène au calendrier. */}
      {now || nextEvent || !hasCity ? (
        <div className="home-journee glass rise" data-testid="home-journee">
          {now ? (
            <Link href="/calendrier" className="home-journee-half home-journee-meteo" aria-label={`${now.t} degrés, ${sky}. Voir la semaine`}>
              <span className="home-journee-temp">
                <WeatherIcon kind={now.kind} size={22} />
                {now.t}°
              </span>
              <span className="home-journee-sub">{sky}</span>
            </Link>
          ) : !hasCity ? (
            /* Sans ville, pas de météo : les tenues ne savent pas s'il faut une veste. Un geste pour la donner. */
            <Link href="/moi/reglages#ville" className="home-journee-half home-journee-meteo">
              <Icon name="cloud" size={22} />
              <span className="home-journee-sub">Ajoute ta ville pour la météo</span>
            </Link>
          ) : null}
          {nextEvent ? (
            <Link
              href="/calendrier"
              className="home-journee-half home-journee-event"
              aria-label={`${eventsToday > 1 ? `${eventsToday} rendez-vous aujourd’hui, d’abord ` : ''}${nextEvent.title}${nextEvent.time ? ` à ${timeLabel(nextEvent.time)}` : ''}. Voir le calendrier`}
              data-testid="home-today-events"
            >
              <span className="home-journee-text">
                <span className="eyebrow">{`${timeLabel(nextEvent.time) ?? 'Dans la journée'}${eventsToday > 1 ? ` · +${eventsToday - 1} autre${eventsToday > 2 ? 's' : ''}` : ''}`}</span>
                <span className="home-journee-title">{nextEvent.title}</span>
              </span>
              <Icon name="chevronRight" size={16} />
            </Link>
          ) : null}
        </div>
      ) : null}

      {/* Un changement des conditions ou de la politique (12/11) : prévenu avant tout le reste. */}
      {avis ? <AvisBand avis={avis} today={parisDay()} /> : null}

      {n === 0 ? (
        <Card center i={1}>
          <h2 style={{ fontSize: 22 }}>On commence par <em className="accent">tes vêtements</em></h2>
          <p className="lead small">
            Ton espace est prêt et il est vide : rien n&apos;y est ajouté sans toi.
            Dès que deux ou trois pièces y seront, Kodi pourra composer une tenue
            avec ce que tu as déjà.
          </p>
          <Link href="/dressing/ajouter" className="btn btn-primary btn-block">
            Ajouter ma première pièce
          </Link>
        </Card>
      ) : !canCompose(pieces) ? (
        <Card center i={1}>
          <h2 style={{ fontSize: 22 }}>Tes <em className="accent">premiers pas</em></h2>
          <p className="lead small">
            {n} pièce{n > 1 ? 's' : ''} dans ton dressing. Il manque {missing} pour ta première tenue.
          </p>
          <Link href="/dressing/ajouter" className="btn btn-primary btn-block">Ajouter la pièce qui manque</Link>
        </Card>
      ) : (
        <HomePieces data={home.fiche}>
          {modules.filter((m) => m.on).map((m, k) => {
            const i = k + 1;
            const section: Record<HomeModule, () => ReactNode> = {
              tenue: () => <HomeToday pieces={pieces} outfits={outfits} worn={worn} streak={home.streak} space={space} tomorrowReady={!!week[1]?.outfit} />,
              semaine: () => <HomeWeek week={week} trip={trip} todayReady={ready || worn} canFill />,
              oubliees: () => <Sleeping list={sleeping(pieces).slice(0, 3)} i={i} />,
              tendance: () => <Trend trend={trend?.t ?? null} owned={trend?.pieces ?? []} i={i} />,
              porte: () => <MostWorn pieces={pieces} i={i} />,
              nouveautes: () => <NewPieces pieces={pieces} i={i} />,
              bilan: () => <Month pieces={pieces} i={i} />,
            };
            return <Fragment key={m.id}>{section[m.id]()}</Fragment>;
          })}

          <Link href={customize} className="home-customize" data-testid="home-customize">
            <Icon name="sliders" size={16} />
            Personnaliser l’accueil
          </Link>
        </HomePieces>
      )}
    </Screen>
  );
}

