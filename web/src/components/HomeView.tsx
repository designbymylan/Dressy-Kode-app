import { Fragment, type ReactNode } from 'react';
import Link from 'next/link';
import { TabHeader } from '@/components/TabHeader';
import type { Home } from '@/lib/accueil';
import { parisDateLabel, parisDay } from '@/lib/dates';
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
  avis = null,
  modules = DEFAULT_MODULES,
  customize = '/accueil/personnaliser',
  space,
}: {
  home: Home;
  /** L'espace de la personne : ses rangées fixées sont gardées pour lui (la planche a le sien). */
  space: string;
  /** Le prénom n'est plus affiché depuis le 09/12 (variante B : la date en titre) ; gardé pour un bonjour éphémère. */
  name: string | null;
  avis?: Avis | null;
  modules?: ModuleState[];
  /** Où mène « Personnaliser l'accueil » (la planche a la sienne). */
  customize?: string;
}) {
  const { pieces, outfits, worn, now, city, hasCity, eventsToday, nextEvent, week, trip, contexte, weather, actifs } = home;
  const n = pieces.length;
  const ready = outfits.length > 0;
  const missing = missingForOutfit(pieces);

  // Le ciel du moment, en un mot ou deux (« Averses »).
  const skyWord = now ? now.mot ?? WORD[now.kind] : '';
  const sky = skyWord ? skyWord[0].toUpperCase() + skyWord.slice(1) : '';
  // La troisième tuile : la série dès deux jours ; sinon demain, si une tenue est possible ; sinon rien.
  const third: 'serie' | 'demain' | null = actifs.jours >= 2 ? 'serie' : ready ? 'demain' : null;
  const demain = !!week[1]?.outfit;
  const meteoTile = !!now || !hasCity;

  const trend = tendancesChezToi(contexte, pieces)[0] ?? null;

  return (
    <Screen className="home">
      {/* La capsule de l'accueil (09/12, comme l'app) : la marque, et Personnaliser, l'action propre à cet onglet. */}
      <TabHeader brand actions={[{ icon: 'sliders', label: 'Personnaliser l’accueil', href: customize }]} />
      {/*
        Le titre (09/12, variante B validée) : la date du jour en grand, sans salut.
        Pour un bonjour éphémère (première ouverture du jour, 2 ou 3 s, puis la date, sans fenêtre),
        c'est ici : un drapeau du jour dans localStorage et un fondu entre les deux textes.
      */}
      <header className="home-hello rise" data-testid="home-hello">
        <h1 className="home-hero">{parisDateLabel()}</h1>
      </header>

      {/* Les tuiles du jour (09/12, comme l'app) : la météo, le rendez-vous, la série. Chacune mène au calendrier. */}
      <div className={`home-tiles rise${meteoTile ? '' : ' home-tiles-flat'}`} data-testid="home-day">
        {now ? (
          <Link
            href="/calendrier"
            className="home-tile home-tile-meteo glass"
            aria-label={`${city ? `${city}, ` : ''}${now.t} degrés, ${sky}${weather?.low != null ? `, minimum ${weather.low}, maximum ${weather.t}` : ''}. Voir la semaine`}
            data-testid="home-day-meteo"
          >
            <span className="home-tile-head">
              <span className="eyebrow">{city ?? 'Météo'}</span>
              <WeatherIcon kind={now.kind} size={22} />
            </span>
            <span className="home-tile-meteo-body">
              <span className="home-tile-temp">{now.t}°</span>
              <span className="home-tile-sky">{sky}</span>
              {weather?.low != null ? <span className="home-tile-sub">{`Min ${weather.low}° · max ${weather.t}°`}</span> : null}
            </span>
          </Link>
        ) : !hasCity ? (
          /* Sans ville, pas de météo : les tenues ne savent pas s'il faut une veste. Un geste pour la donner. */
          <Link href="/moi/reglages#ville" className="home-tile home-tile-meteo glass" data-testid="home-day-ville">
            <Icon name="cloud" size={22} />
            <span className="home-tile-sub">Ajoute ta ville pour la météo</span>
          </Link>
        ) : null}
        <div className={`home-tiles-col${third ? '' : ' home-tiles-col-one'}`}>
          <Link
            href="/calendrier"
            className={`home-tile${nextEvent ? ' home-tile-rdv' : ' glass'}`}
            aria-label={nextEvent ? `${eventsToday > 1 ? `${eventsToday} rendez-vous aujourd’hui, d’abord ` : ''}${nextEvent.title}${nextEvent.time ? ` à ${timeLabel(nextEvent.time)}` : ''}. Voir le calendrier` : 'Aucun rendez-vous aujourd’hui. Voir le calendrier'}
            data-testid="home-today-events"
          >
            <span className="home-tile-head">
              <span className="eyebrow">{nextEvent ? `${timeLabel(nextEvent.time) ?? 'Aujourd’hui'}${eventsToday > 1 ? ` · +${eventsToday - 1}` : ''}` : 'Aujourd’hui'}</span>
              <Icon name="chevronRight" size={14} />
            </span>
            <span className="home-tile-title">{nextEvent ? nextEvent.title : 'Rien de prévu'}</span>
          </Link>
          {third === 'serie' ? (
            <Link href="/calendrier" className="home-tile glass" aria-label={actifs.today ? `${actifs.jours}e jour actif de suite` : `${actifs.jours} jours actifs de suite, jusqu’à hier`} data-testid="home-serie">
              <span className="home-tile-head">
                <span className="eyebrow">Série</span>
                <Icon name="flame" size={16} className="home-tile-flame" />
              </span>
              <span className="home-tile-stat">
                <span className="home-tile-big">{actifs.today ? `${actifs.jours}e jour` : `${actifs.jours} jours`}</span>
                <span className="home-tile-sub">de suite</span>
              </span>
            </Link>
          ) : third === 'demain' ? (
            <Link
              href={demain ? `/calendrier?jour=${week[1].day}` : `/tenues/nouvelle?jour=${week[1]?.day ?? ''}`}
              className="home-tile glass"
              aria-label={demain ? 'Demain : tenue prête. Voir la tenue prévue' : 'Demain : tenue à prévoir. Préparer demain'}
              data-testid="home-demain"
            >
              <span className="home-tile-head">
                <span className="eyebrow">Demain</span>
                <Icon name={demain ? 'check' : 'plus'} size={16} className={demain ? 'home-tile-ok' : undefined} />
              </span>
              <span className="home-tile-big">{demain ? 'Prête' : 'À prévoir'}</span>
            </Link>
          ) : null}
        </div>
      </div>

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

