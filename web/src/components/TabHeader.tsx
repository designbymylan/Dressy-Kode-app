import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icon, type IconName } from '@/components/icons';
import { Monogram } from '@/components/Logo';

export type HeaderAction = {
  icon: IconName;
  label: string;
  href?: string;
  onClick?: () => void;
  /** L'action principale de l'écran, en verre bleu (« Ajouter » du dressing). */
  solid?: boolean;
  pressed?: boolean;
};

/**
 * L'en-tête en capsule de l'app (`TabHeader`, `mobile/src/ui/layout.tsx`),
 * repris sur le site le 09/12 : une capsule de verre qui reste en haut, le
 * mot de la page (ou la marque à l'accueil), un compteur discret, des
 * actions rondes. Elle remplace le grand titre et l'encoche clair / sombre
 * sur les onglets : le thème se règle dans Réglages, comme sur l'app.
 */
export function TabHeader({ title, brand, meta, actions = [], lead, extra }: { title?: string; brand?: boolean; meta?: ReactNode; actions?: HeaderAction[]; lead?: ReactNode; /** Une action qui a besoin du navigateur (la loupe du dressing), posée avant les autres. */ extra?: ReactNode }) {
  return (
    <header className="tabhead">
      <div className="tabhead__shell">
        {lead}
        {brand ? (
          <span className="tabhead__brand">
            <Monogram size={24} />
            <span className="brand" style={{ fontSize: 13 }}>Dresskode</span>
            <h1 className="sr-only">Accueil</h1>
          </span>
        ) : (
          <h1 className={`tabhead__title${(title ?? '').length > 14 ? ' tabhead__title--long' : ''}`}>{title}</h1>
        )}
        {meta ? <span className="tabhead__meta">{meta}</span> : null}
        <span style={{ flex: 1 }} />
        {extra}
        {actions.map((a) => {
          const cls = `tabhead__action${a.solid ? ' tabhead__action--solid' : ''}`;
          const icon = <Icon name={a.icon} size={19} />;
          return a.href ? (
            <Link key={a.label} href={a.href} className={cls} aria-label={a.label}>
              {icon}
            </Link>
          ) : (
            <button key={a.label} type="button" className={cls} aria-label={a.label} aria-pressed={a.pressed} onClick={a.onClick}>
              {icon}
            </button>
          );
        })}
      </div>
    </header>
  );
}
