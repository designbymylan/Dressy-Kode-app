import Link from 'next/link';
import type { ReactNode } from 'react';
import { Screen } from '@/components/ui';
import { TabHeader } from '@/components/TabHeader';
import { Icon, type IconName } from '@/components/icons';
import { Monogram } from '@/components/Logo';
import { PieceArt } from '@/components/PieceArt';
import { meStats, type MeData, type Meter } from '@/lib/moi';
import { BOUTIQUE, CREDIT_RULE } from '@/lib/credits';

/**
 * Profil (09/12), copie de l'écran Moi de l'app (`mobile/src/screens/Me.tsx`) :
 * la photo et le nom choisi, tes chiffres, quatre raccourcis, la carte de
 * membre (après la première tenue), ton style tel que Kodi le retient, le
 * plus porté. Les réglages sont derrière la roue de l'en-tête.
 */
export function MeView({ d, alert, notice, reglages = '/moi/reglages' }: { d: MeData; alert?: ReactNode; notice?: ReactNode; reglages?: string }) {
  const stats = meStats(d.pieces, d.precision);
  const most = [...d.pieces].filter((x) => x.wears > 0).sort((a, b) => b.wears - a.wears).slice(0, 3);
  const hasStyle = d.styles.length > 0 || d.love.length > 0 || d.avoid.length > 0;
  const shortcuts: { icon: IconName; label: string; href: string; solid?: boolean }[] = [
    { icon: 'plus', label: 'Ajouter', href: '/dressing/ajouter', solid: true },
    { icon: 'hanger', label: 'Habille-moi', href: '/tenues/nouvelle' },
    { icon: 'calendar', label: 'Planning', href: '/calendrier?vue=mois' },
    d.member ? { icon: 'bag', label: 'Boutique', href: '/offres' } : { icon: 'palette', label: 'Ton style', href: '/demarrage?ajuster=1' },
  ];

  return (
    <Screen className="me">
      <TabHeader title="Profil" actions={[{ icon: 'gear', label: 'Réglages', href: reglages }]} />
      {alert}

      <Link href="/demarrage?ajuster=1" className="me-who rise" aria-label="Modifier mon profil">
        <span className="me-avatar">
          {d.avatar ? <img src={d.avatar} alt="" /> : <span aria-hidden="true">{(d.name || '?').charAt(0).toUpperCase()}</span>}
          <span className="me-avatar__badge" aria-hidden="true"><Icon name={d.avatar ? 'pencil' : 'camera'} size={13} /></span>
        </span>
        <span style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
          <span className="me-name">{d.name || 'Bienvenue'}</span>
          <span className="small muted me-handle">{[d.handle, d.since && `membre depuis ${d.since}`].filter(Boolean).join(' · ')}</span>
        </span>
      </Link>

      {notice}

      {d.pieces.length < 3 ? (
        <section className="glass card me-first rise">
          <div className="row-between">
            <span className="me-label">Ta première tenue</span>
            <span className="me-kicker muted">{`${d.pieces.length}/3 pièces`}</span>
          </div>
          <div className="me-bar"><span style={{ width: `${Math.round((d.pieces.length / 3) * 100)}%` }} /></div>
          <p className="small muted">Un haut, un bas, des chaussures : Kodi compose ta première tenue.</p>
          <Link href="/dressing/ajouter" className="btn btn-primary">
            <Icon name="plus" size={18} /> Ajouter une pièce
          </Link>
        </section>
      ) : (
        <section className="glass me-stats rise" aria-label="Tes chiffres">
          {stats.map((x) => (
            <span key={x.l} className="me-stat">
              <span className="me-stat__v">{x.v}</span>
              <span className="small muted">{x.l}</span>
            </span>
          ))}
        </section>
      )}

      <nav className="me-shortcuts rise" aria-label="Raccourcis">
        {shortcuts.map((x) => (
          <Link key={x.label} href={x.href} className="me-shortcut">
            <span className={`me-shortcut__ico${x.solid ? ' me-shortcut__ico--solid' : ''}`}><Icon name={x.icon} size={20} /></span>
            <span className="small">{x.label}</span>
          </Link>
        ))}
      </nav>

      {d.member ? (
        <section className="me-member rise" aria-label={`Ta carte de membre, offre ${d.member.plan}`}>
          <span className="row-between">
            <span className="brand-lockup"><Monogram size={18} /><span className="brand" style={{ fontSize: 11 }}>Dresskode</span></span>
            <span className="me-label" style={{ opacity: 0.75 }}>Carte de membre</span>
          </span>
          <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span className="me-member__plan">{d.member.plan}</span>
            <span className="small" style={{ opacity: 0.8 }}>{d.member.price}</span>
          </span>
          <Credits n={d.member.credits} />
          <span style={{ display: 'flex', gap: 14 }}>
            <Gauge label="Questions" m={d.member.questions} />
          </span>
          <Link href="/offres" className="row-between me-member__more">
            <strong className="small">Voir les offres</strong>
            <Icon name="chevronRight" size={16} />
          </Link>
        </section>
      ) : null}

      <section className="glass card me-style rise" aria-label="Ton style">
        <div className="row-between">
          <span className="me-label">Ton style</span>
          <Link href="/demarrage?ajuster=1" className="me-label muted me-edit">Modifier</Link>
        </div>
        {hasStyle ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {d.styles.length ? (
              <div className="me-chips">{d.styles.map((x) => <span key={x} className="me-chip">{x}</span>)}</div>
            ) : null}
            {d.love.length || d.avoid.length ? (
              <div className="me-chips">
                {d.love.map((x) => <span key={x.label} className="me-chip"><i style={{ background: x.hex }} />{x.label}</span>)}
                {d.avoid.map((x) => <span key={x.label} className="me-chip"><i style={{ background: x.hex }} />{`Pas de ${x.label.toLowerCase()}`}</span>)}
              </div>
            ) : null}
            {d.sizes.length ? <span className="me-kicker muted">{d.sizes.join(' · ')}</span> : null}
          </div>
        ) : (
          <p className="muted">Dis à Kodi ce que tu aimes : tes tenues lui ressembleront davantage.</p>
        )}
        <Link href="/demarrage?ajuster=1" className="me-precision" aria-label={`Kodi te connaît à ${d.precision} %`}>
          <Ring value={d.precision} />
          <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 1 }}>
            <span>Kodi te connaît à {d.precision} %</span>
            {d.next ? <span className="small muted">{`Ajoute ${d.next.label} : +${d.next.gain} %`}</span> : null}
          </span>
          <Icon name="chevronRight" size={18} style={{ color: 'var(--muted)' }} />
        </Link>
      </section>

      {most.length ? (
        <section className="glass card me-most rise" aria-label="Le plus porté">
          <span className="me-label">Le plus porté</span>
          <div className="me-most__row">
            {most.map((x) => (
              <Link key={x.id} href="/dressing" className="me-most__tile" aria-label={`${x.name}, ${x.wears} ports`}>
                <PieceArt piece={{ url: x.url, category_id: x.category_id, kind: x.kind, colors: x.colors }} size={56} />
                <span className="me-most__count">{`${x.wears}×`}</span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </Screen>
  );
}

/**
 * La jauge de crédits (crédits unifiés, 09/12) : l'étiquette, le nombre en
 * grand, la règle en une ligne, « Recharger » vers la boutique. Sans limite
 * (compte créateur), ni nombre ni recharge.
 */
function Credits({ n }: { n: number | null }) {
  return (
    <span className="me-credits">
      <span className="row-between">
        <span className="me-kicker" style={{ opacity: 0.75 }}>Crédits</span>
        {n === null ? null : <Link href={BOUTIQUE} className="me-credits__link">Recharger</Link>}
      </span>
      <span className="me-credits__n">{n === null ? 'sans limite' : n}</span>
      {n === null ? null : <span className="small" style={{ opacity: 0.8 }}>{CREDIT_RULE}</span>}
    </span>
  );
}

/** Une jauge de la carte de membre : « 19/30 », ou « ∞ » sans limite. */
function Gauge({ label, m }: { label: string; m: Meter }) {
  const pct = m.max === null || m.value === null ? 100 : Math.min(100, Math.round((m.value / m.max) * 100));
  return (
    <span className="me-gauge" aria-label={m.max === null ? `${label} sans limite` : `${label} : ${m.value} sur ${m.max}`}>
      <span className="row-between">
        <span className="me-kicker" style={{ opacity: 0.75 }}>{label}</span>
        <span className="me-kicker">{m.max === null ? '∞' : `${m.value}/${m.max}`}</span>
      </span>
      <span className="me-gauge__track"><span style={{ width: `${pct}%` }} /></span>
    </span>
  );
}

/** L'anneau de précision (`Ring`, ui/bits.tsx). */
function Ring({ value }: { value: number }) {
  const r = 18.5;
  const len = 2 * Math.PI * r;
  return (
    <span className="me-ring" aria-hidden="true">
      <svg width="40" height="40" viewBox="0 0 40 40">
        <circle cx="20" cy="20" r={r} fill="none" stroke="var(--rule)" strokeWidth="3" />
        <circle cx="20" cy="20" r={r} fill="none" stroke="var(--ink)" strokeWidth="3" strokeLinecap="round" strokeDasharray={`${(len * value) / 100} ${len}`} transform="rotate(-90 20 20)" />
      </svg>
      <span className="me-kicker">{value}</span>
    </span>
  );
}
