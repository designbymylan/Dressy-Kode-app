'use client';

import { createContext, useCallback, useContext, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import Link from 'next/link';
import type { Piece } from '@/lib/garments';
import type { Generation } from '@/lib/generations';
import type { NoteDessin } from '@/lib/notes';
import { goesWith } from '@/lib/wardrobe';
import { PieceSheet, type WearStat } from '@/components/PieceSheet';

/** Ce que la fiche d'une pièce lit, pour toutes les pièces de l'accueil. */
export type FicheData = {
  pieces: Piece[];
  stats: Record<string, WearStat>;
  notes: Record<string, NoteDessin>;
  generation: Generation | null;
};

/** Ouvre la fiche ; faux si la pièce n'est pas connue (le lien mène alors au dressing). */
const Open = createContext<((id: string, from: HTMLElement) => boolean) | null>(null);

/**
 * La fiche d'une pièce depuis l'accueil (08/12) : la même feuille que le
 * dressing, qui naît de la vignette touchée (À redécouvrir, Tendance, Le
 * plus porté, Nouveautés), comme l'app ouvre l'écran de la pièce par-dessus
 * l'accueil. Sans JavaScript, ou pour une pièce inconnue, le lien mène au
 * dressing.
 */
export function HomePieces({ data, children }: { data: FicheData; children: ReactNode }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const origin = useRef<HTMLElement | null>(null);
  const back = useRef<HTMLElement | null>(null);
  const byId = useMemo(() => new Map(data.pieces.map((p) => [p.id, p])), [data.pieces]);

  const open = useCallback(
    (id: string, from: HTMLElement): boolean => {
      if (!byId.has(id)) return false;
      back.current = from;
      origin.current = from.querySelector<HTMLElement>('[data-origin]') ?? from;
      setOpenId(id);
      return true;
    },
    [byId],
  );

  const piece = openId ? byId.get(openId) ?? null : null;

  return (
    <Open.Provider value={open}>
      {children}
      {piece ? (
        <PieceSheet
          // Une autre pièce, une autre fiche : rien ne passe de l'une à l'autre.
          key={piece.id}
          piece={piece}
          stat={data.stats[piece.id]}
          goes={goesWith(piece, data.pieces)}
          note={data.notes[piece.id] ?? null}
          generation={data.generation}
          origin={origin}
          onClosed={() => {
            setOpenId(null);
            back.current?.focus();
          }}
        />
      ) : null}
    </Open.Provider>
  );
}

/**
 * Une pièce de l'accueil qu'on touche : ouvre sa fiche. Le cadre à faire
 * grandir porte `data-origin` ; sans lui, c'est le lien entier.
 */
export function PieceLink({
  id,
  className,
  style,
  label,
  children,
}: {
  id: string;
  className?: string;
  style?: CSSProperties;
  label: string;
  children: ReactNode;
}) {
  const open = useContext(Open);
  return (
    <Link
      href="/dressing"
      className={className}
      style={style}
      aria-label={`${label}, ouvrir sa fiche`}
      aria-haspopup={open ? 'dialog' : undefined}
      onClick={(e: MouseEvent<HTMLAnchorElement>) => {
        // Cmd ou Ctrl : on laisse le navigateur ouvrir le dressing ailleurs.
        if (!open || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        if (open(id, e.currentTarget)) e.preventDefault();
      }}
    >
      {children}
    </Link>
  );
}
