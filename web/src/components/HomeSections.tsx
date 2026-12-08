import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import type { Tendance } from '@/lib/contexte';
import { parisDay } from '@/lib/dates';
import { usageRate, type HomePiece } from '@/lib/outfits';
import { Icon } from '@/components/icons';
import { PieceImage } from '@/components/HomeToday';
import { PieceLink } from '@/components/HomePieces';

/**
 * Les sections de l'accueil sous « Ta semaine » : la bulle de Kodi, les
 * pièces à redécouvrir, la tendance du moment. Chacune a sa forme (arches,
 * page de magazine, bulle) ; elles gardent toutes leur place, en une ligne,
 * quand il n'y a rien à montrer.
 */

/** Une section sans rien à montrer reste à sa place : on voit qu'elle est là et où. */
function Quiet({ title, text, i, action }: { title: string; text: string; i: number; action?: ReactNode }) {
  return (
    <section className="glass card home-quiet rise" style={{ '--i': i } as CSSProperties}>
      <h2 className="home-tag">{title}</h2>
      <p className="small muted">{text}</p>
      {action}
    </section>
  );
}

/** À redécouvrir : chaque pièce dans une arche, le nombre de jours en grand. */
export function Sleeping({ list, i }: { list: HomePiece[]; i: number }) {
  if (!list.length) return <Quiet title="À redécouvrir" text="Rien ne dort : tout ton dressing tourne." i={i} />;
  return (
    <section className="glass card home-sleeping rise" style={{ '--i': i } as CSSProperties} aria-labelledby="home-sleeping-title">
      <div className="home-sleeping__head">
        <h2 id="home-sleeping-title" className="home-tag">À redécouvrir</h2>
        <Link href="/dressing" className="home-link">Tout voir</Link>
      </div>
      <ul className="home-arches">
        {list.map((p) => {
          const days = p.lastWorn ?? p.addedDaysAgo;
          return (
            <li key={p.id}>
              <PieceLink id={p.id} className="arch" label={`${p.name}, ${p.lastWorn === null ? `jamais portée, ajoutée il y a ${days} jours` : `portée il y a ${days} jours`}`}>
                <span className="arch__art" data-origin><PieceImage p={p} size={88} /></span>
                <span className="arch__days"><span className="stat">{days}</span> <span className="home-kicker">jours</span></span>
              </PieceLink>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * Tendance : une page de magazine, le nom en grand, les pièces dans des ronds
 * qui se chevauchent. Seulement ce qui monte ET que le dressing a déjà :
 * pas besoin d'acheter.
 */
export function Trend({ trend, owned, i }: { trend: Tendance | null; owned: HomePiece[]; i: number }) {
  if (!trend || !owned.length) return <Quiet title="Tendance" text="Aucune tendance de la semaine dans ton dressing." i={i} />;
  const circles = owned.slice(0, 3);
  const n = owned.length;
  const line = trend.variation !== null ? `+${trend.variation} % cette semaine` : 'De saison';
  return (
    <section className="home-trend rise" style={{ '--i': i } as CSSProperties} aria-labelledby="home-trend-title">
      <p className="home-tag">Tendance</p>
      <h2 id="home-trend-title" className="home-trend__name">{trend.libelle}</h2>
      <p className="home-trend__line">{`${line} · ${n > 1 ? `${n} pièces chez toi` : 'une pièce chez toi'}`}</p>
      <div className="home-trend__circles" style={{ '--n': circles.length } as CSSProperties}>
        {circles.map((p, k) => (
          <PieceLink key={p.id} id={p.id} className="trend-circle" label={p.name} style={{ '--k': k } as CSSProperties}>
            <PieceImage p={p} size={74} />
          </PieceLink>
        ))}
        <Link href={`/tenues/nouvelle?avec=${owned[0].id}`} className="trend-compose" aria-label={`Composer une tenue : ${trend.libelle.toLowerCase()}`}>
          <Icon name="sparkle" size={22} />
        </Link>
      </div>
    </section>
  );
}

/** Le plus porté : un classement, une barre par pièce (les trois plus portées). */
export function MostWorn({ pieces, i }: { pieces: HomePiece[]; i: number }) {
  const list = pieces.filter((p) => p.wears > 0).sort((a, b) => b.wears - a.wears).slice(0, 3);
  if (!list.length) return <Quiet title="Le plus porté" text="Porte une tenue : le classement commence." i={i} />;
  const max = list[0].wears;
  return (
    <section className="glass card home-sleeping rise" style={{ '--i': i } as CSSProperties} aria-labelledby="home-worn-title" data-testid="home-most-worn">
      <div className="home-sleeping__head">
        <h2 id="home-worn-title" className="home-tag">Le plus porté</h2>
        <Link href="/dressing" className="home-link">Tout voir</Link>
      </div>
      <ol className="home-rank">
        {list.map((p, k) => (
          <li key={p.id}>
            <PieceLink id={p.id} className="home-rank__row" label={`${k + 1}, ${p.name}, ${p.wears} port${p.wears > 1 ? 's' : ''}`}>
              <span className="stat home-rank__n" aria-hidden="true">{k + 1}</span>
              <span className="home-rank__art" data-origin><PieceImage p={p} size={50} /></span>
              <span className="home-rank__body">
                <span className="home-rank__line">
                  <span className="home-rank__name">{p.name}</span>
                  <span className="home-kicker">{`${p.wears}×`}</span>
                </span>
                <span className="home-rank__bar" aria-hidden="true">
                  <span style={{ width: `${Math.round((p.wears / max) * 100)}%` }} />
                </span>
              </span>
            </PieceLink>
          </li>
        ))}
      </ol>
    </section>
  );
}

/**
 * « Aujourd'hui », « Hier », le jour de la semaine, puis « Il y a 12 j »
 * (comme l'app). `long` : la même chose en toutes lettres, pour le lecteur
 * d'écran (« ajoutée lundi », « ajoutée il y a 12 jours »).
 */
function addedLabel(n: number, long = false): string {
  if (n <= 0) return long ? 'ajoutée aujourd’hui' : 'Aujourd’hui';
  if (n === 1) return long ? 'ajoutée hier' : 'Hier';
  if (n < 7) {
    const d = new Date(`${parisDay(-n)}T12:00:00Z`);
    const w = new Intl.DateTimeFormat('fr-FR', { weekday: long ? 'long' : 'short', timeZone: 'UTC' }).format(d);
    return long ? `ajoutée ${w}` : w.charAt(0).toUpperCase() + w.slice(1);
  }
  return long ? `ajoutée il y a ${n} jours` : `Il y a ${n} j`;
}

/** Nouveautés : une mosaïque, une grande vignette et deux petites (trois semaines au plus). */
export function NewPieces({ pieces, i }: { pieces: HomePiece[]; i: number }) {
  const list = pieces.filter((p) => p.addedDaysAgo <= 21).sort((a, b) => a.addedDaysAgo - b.addedDaysAgo).slice(0, 3);
  if (!list.length) {
    return (
      <Quiet
        title="Nouveautés"
        text="Rien de neuf ces trois dernières semaines."
        i={i}
        action={
          <Link href="/dressing/ajouter" className="btn btn-glass btn-sm" style={{ alignSelf: 'flex-start' }}>
            <Icon name="plus" size={16} /> Ajouter une pièce
          </Link>
        }
      />
    );
  }
  return (
    <section className="home-new rise" style={{ '--i': i } as CSSProperties} aria-labelledby="home-new-title" data-testid="home-new">
      <div className="home-sleeping__head" style={{ padding: '0 4px' }}>
        <h2 id="home-new-title" className="home-tag">Nouveautés</h2>
        <Link href="/dressing" className="home-link">Dressing</Link>
      </div>
      <div className="home-mosaic" data-n={list.length}>
        {list.map((p) => {
          const when = addedLabel(p.addedDaysAgo);
          return (
            <PieceLink key={p.id} id={p.id} className="home-mosaic__tile" label={`${p.name}, ${addedLabel(p.addedDaysAgo, true)}`}>
              <PieceImage p={p} size={110} />
              <span className="dk-tag home-mosaic__tag">{when}</span>
            </PieceLink>
          );
        })}
      </div>
    </section>
  );
}

const euros = (cents: number) => `${(cents / 100).toFixed(2).replace('.', ',')} €`;

/**
 * Ton mois : un bloc plein (noir en clair, le panneau de la section découpée),
 * trois grands chiffres : les pièces sorties ces 30 jours, la part du
 * dressing portée (90 jours, comme la barre du dressing), le coût par port
 * quand des prix sont notés.
 */
export function Month({ pieces, i }: { pieces: HomePiece[]; i: number }) {
  const worn30 = pieces.filter((p) => p.lastWorn !== null && p.lastWorn <= 30).length;
  const priced = pieces.filter((p) => p.price && p.wears > 0);
  const cpw = priced.length ? priced.reduce((n, p) => n + (p.price ?? 0), 0) / priced.reduce((n, p) => n + p.wears, 0) : null;
  const stats = [
    { v: String(worn30), l: worn30 > 1 ? 'pièces sorties' : 'pièce sortie' },
    { v: `${usageRate(pieces)} %`, l: 'du dressing porté' },
    ...(cpw !== null ? [{ v: euros(cpw), l: 'par port' }] : []),
  ];
  const month = new Intl.DateTimeFormat('fr-FR', { month: 'long', timeZone: 'Europe/Paris' }).format(new Date());
  return (
    <section className="home-month rise" style={{ '--i': i } as CSSProperties} aria-labelledby="home-month-title" data-testid="home-month">
      <div className="home-month__head">
        <h2 id="home-month-title" className="home-tag">Ton mois</h2>
        <span className="home-month__when">{month.charAt(0).toUpperCase() + month.slice(1)}</span>
      </div>
      <dl className="home-month__stats">
        {stats.map((x) => (
          <div key={x.l}>
            <dt className="sr-only">{x.l}</dt>
            <dd className="stat home-month__v">{x.v}</dd>
            <dd className="home-month__l" aria-hidden="true">{x.l}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
