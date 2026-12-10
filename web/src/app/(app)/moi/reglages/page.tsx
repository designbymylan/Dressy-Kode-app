import type { CSSProperties, ReactNode } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getThemeShortcut, getViewer } from '@/lib/space';
import { createClient } from '@/lib/supabase/server';
import { signOut } from '@/app/actions';
import { ShortcutSwitch, ThemeChoice } from '@/components/ThemeChoice';
import { PortalButton } from '@/components/PortalButton';
import { AccountData } from '@/components/AccountData';
import { CityForm } from '@/components/CityForm';
import { TabHeader } from '@/components/TabHeader';
import { Icon, type IconName } from '@/components/icons';
import { loadSubscription, subscriptionLine } from '@/lib/billing';
import { loadCredits } from '@/lib/credits';
import { planName } from '@/lib/plans';
import { Screen } from '@/components/ui';
import { labelsFor, colourHex } from '@/lib/onboarding';

const DRESSING_VIEW: Record<string, string> = { portants: 'Par portants', grille: 'En grille' };
/** Les pastilles alternent les couleurs de la palette, comme sur la référence. */
const TINTS = ['', 'dk-bubble-ico--blue', 'dk-bubble-ico--choco'];

function Row({ icon, tint, label, children, href }: { icon: IconName; tint: string; label: string; children?: ReactNode; href?: string }) {
  const inner = (
    <>
      <span className={`dk-bubble-ico ${tint}`}><Icon name={icon} size={19} /></span>
      <span className="dk-row__label">{label}</span>
      {children}
    </>
  );
  return href ? (
    <Link href={href} className="dk-row">
      {inner}
      <Icon name="chevronRight" size={18} style={{ color: 'var(--muted)' }} />
    </Link>
  ) : (
    <div className="dk-row" style={{ cursor: 'default' }}>{inner}</div>
  );
}

/**
 * Réglages (09/12) : ce que Profil gardait sous ses chiffres, derrière la
 * roue de l'en-tête, comme l'écran Réglages de l'app. Ce que Kodi sait de
 * toi, ton offre, l'apparence, la ville, le compte, tes données.
 */
export default async function Reglages() {
  const viewer = await getViewer();
  if (!viewer) redirect('/connexion');

  const supabase = await createClient();
  const [{ data: sp }, subscription, { count: customers }, shortcut, credits] = await Promise.all([
    supabase.from('style_profile').select('*').eq('space_id', viewer.spaceId).maybeSingle(),
    loadSubscription(supabase, viewer.spaceId),
    supabase.from('billing_customers').select('space_id', { count: 'exact', head: true }).eq('space_id', viewer.spaceId),
    getThemeShortcut(),
    loadCredits(supabase, viewer.spaceId),
  ]);
  const colours: string[] = sp?.colours ?? [];

  const style: { key: string; icon: IconName; label: string; values: string[]; swatches?: string[] }[] = [
    { key: 'styles', icon: 'star', label: 'Mon style', values: labelsFor('styles', sp?.styles ?? []) },
    { key: 'colours', icon: 'palette', label: 'Mes couleurs', values: labelsFor('colours', colours), swatches: colours.map(colourHex) },
    { key: 'items', icon: 'shirt', label: 'Ce que je porte', values: labelsFor('favourite_items', sp?.favourite_items ?? []) },
    {
      key: 'bijoux', icon: 'gem', label: 'Bijoux et accessoires',
      values: [...labelsFor('jewelry', sp?.jewelry ?? []), ...labelsFor('accessories', sp?.accessories ?? [])],
    },
    { key: 'occasions', icon: 'party', label: 'Mes occasions', values: labelsFor('occasions', sp?.occasions ?? []) },
    { key: 'avoid', icon: 'eyeOff', label: 'Ce que j’évite', values: labelsFor('avoid', sp?.avoid ?? []) },
    {
      key: 'rythme', icon: 'clock', label: 'Mon rythme',
      values: [...labelsFor('morning_time', sp?.morning_time ?? null), ...labelsFor('time_intent', sp?.time_intent ?? null)],
    },
    { key: 'goals', icon: 'target', label: 'Mes objectifs', values: labelsFor('goals', sp?.goals ?? []) },
  ];

  return (
    <Screen>
      <TabHeader
        title="Réglages"
        lead={<Link href="/moi" className="tabhead__action" aria-label="Retour au profil" style={{ marginLeft: -14 }}><Icon name="chevronLeft" size={19} /></Link>}
      />
      <section className="rise" style={{ '--i': 2, display: 'flex', flexDirection: 'column', gap: 12 } as CSSProperties}>
        <h2 className="section-title">Ce que Kodi sait de toi</h2>
        <div className="dk-group">
          {style.map((r, i) => (
            <details key={r.key}>
              <summary className="dk-row">
                <span className={`dk-bubble-ico ${TINTS[i % TINTS.length]}`}><Icon name={r.icon} size={19} /></span>
                <span className="dk-row__label">{r.label}</span>
                {r.values.length ? <span className="dk-count">{r.values.length}</span> : <span className="dk-row__value">·</span>}
                <span style={{ color: 'var(--muted)', display: 'inline-flex' }}><Icon name="chevronRight" size={18} /></span>
              </summary>
              <div className="dk-row-body">
                {r.swatches?.length ? (
                  <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
                    {r.swatches.map((hex, k) => (
                      <span key={k} style={{ width: 22, height: 22, borderRadius: 999, background: hex, border: '2px solid var(--glass-edge)', boxShadow: 'var(--shadow-glass)' }} />
                    ))}
                  </span>
                ) : null}
                {r.values.length ? r.values.join(' · ') : 'Pas encore renseigné.'}
              </div>
            </details>
          ))}
          <Row icon="pencil" tint="dk-bubble-ico--plain" label="Ajuster mes réponses" href="/demarrage?ajuster=1" />
        </div>
      </section>

      <section className="rise" style={{ '--i': 3, display: 'flex', flexDirection: 'column', gap: 12 } as CSSProperties}>
        <h2 className="section-title">Mon abonnement</h2>
        <div className="dk-group">
          <Row icon="crown" tint="dk-bubble-ico--blue" label={planName(subscription?.plan)} href="/offres">
            <span className="dk-row__value">{subscription ? subscriptionLine(subscription).replace(/\.$/, '') : 'Voir les offres'}</span>
          </Row>
        </div>
        {/* Une abonnée, ou une ancienne abonnée, garde l'accès à ses factures et résilie par le portail. */}
        {subscription || customers ? <PortalButton /> : null}
      </section>

      <section className="rise" style={{ '--i': 4, display: 'flex', flexDirection: 'column', gap: 12 } as CSSProperties}>
        <h2 className="section-title">Paramètres</h2>
        <div className="dk-group">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: '10px 12px 14px' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <span className="dk-bubble-ico dk-bubble-ico--blue"><Icon name="contrast" size={19} /></span>
              <span className="dk-row__label">Apparence</span>
            </span>
            <ThemeChoice current={viewer.settings.theme} />
          </div>
          <Row icon="moon" tint="" label="Raccourci clair / sombre">
            <ShortcutSwitch on={shortcut} />
          </Row>
          <CityForm current={viewer.settings.city ?? null} />
          <Row icon="home" tint="dk-bubble-ico--choco" label="Mon espace">
            <span className="dk-row__value">{viewer.spaceName}</span>
          </Row>
          <Row icon="grid" tint="dk-bubble-ico--blue" label="Vue du dressing">
            {/* Le dressing s'ouvre en grille (03/11) ; les portants se choisissent depuis le dressing (?vue=portants). */}
            <span className="dk-row__value">{DRESSING_VIEW.grille}</span>
          </Row>
          {viewer.email ? (
            <Row icon="user" tint="" label="Compte">
              <span className="dk-row__value" style={{ maxWidth: 170, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{viewer.email}</span>
            </Row>
          ) : null}
          <Row icon="lock" tint="dk-bubble-ico--plain" label="Vie privée" href="/confidentialite" />
          <Row icon="info" tint="dk-bubble-ico--plain" label="Conditions générales" href="/conditions" />
          <AccountData creditsAchetes={credits?.achetes ?? 0} />
          <form action={signOut}>
            <button type="submit" className="dk-row" style={{ color: 'var(--danger)' }}>
              <span className="dk-bubble-ico dk-bubble-ico--plain" style={{ color: 'var(--danger)' }}><Icon name="logout" size={19} /></span>
              <span className="dk-row__label">Me déconnecter</span>
            </button>
          </form>
        </div>
      </section>
    </Screen>
  );
}
