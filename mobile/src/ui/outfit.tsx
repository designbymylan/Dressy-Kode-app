import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeInLeft, FadeInRight, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withSpring } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { motion } from '../theme/tokens';
import type { Piece } from '../data/wardrobe';
import { useTheme } from '../theme/ThemeProvider';
import { Garment, type GarmentKind } from './Garment';
import { T } from './T';
import { Tap, haptic } from './Tap';
import { Icon } from './Icon';

type Slot = 'outer' | 'top' | 'bottom' | 'shoes' | 'acc';

/** Chaque pièce trouve sa place sur la planche, comme sur une page de magazine. */
function assign(pieces: Piece[]) {
  const slots: Partial<Record<Slot, Piece>> = {};
  for (const p of pieces) {
    if ((p.category === 'manteaux' || p.kind === 'cardigan') && !slots.outer) slots.outer = p;
    else if (p.category === 'hauts' && !slots.top) slots.top = p;
    else if ((p.category === 'bas' || p.category === 'robes') && !slots.bottom) slots.bottom = p;
    else if (p.category === 'chaussures' && !slots.shoes) slots.shoes = p;
    else if (p.category === 'accessoires' && !slots.acc) slots.acc = p;
    else if (p.category === 'hauts' && !slots.outer) slots.outer = p;
  }
  return slots;
}

const UPPER: Record<number, { x: number; s: number; r: number }[]> = {
  1: [{ x: 0.3, s: 0.4, r: 0 }],
  2: [{ x: 0.1, s: 0.38, r: -3 }, { x: 0.52, s: 0.36, r: 2 }],
  3: [{ x: 0.006, s: 0.377, r: -4 }, { x: 0.314, s: 0.331, r: 3 }, { x: 0.64, s: 0.326, r: 2 }],
};
const LOWER: Record<number, { x: number; s: number; r: number }[]> = {
  1: [{ x: 0.36, s: 0.33, r: 0 }],
  2: [{ x: 0.314, s: 0.337, r: 0 }, { x: 0.714, s: 0.246, r: -3 }],
};

export const boardHeight = (w: number) => Math.round(w * 0.72);

type Props = { pieces: Piece[]; width: number; numbered?: boolean; onPiece?: (p: Piece) => void; assemble?: boolean; frame?: boolean };

/** Le temps que met une tenue à s'assembler : de quoi caler le titre qui s'écrit ensuite. */
export const assembleDelay = (n: number) => 120 + n * 120 + 300;

/**
 * Une pièce posée sur la planche. Quand la tenue s'assemble, elle arrive de
 * son côté de la planche et se pose, l'une après l'autre.
 */
function Placed({ i, x, y, r, s, width, assemble, children }: { i: number; x: number; y: number; r: number; s: number; width: number; assemble: boolean; children: ReactNode }) {
  const reduced = useReducedMotion();
  const k = useSharedValue(assemble && !reduced ? 0 : 1);
  useEffect(() => {
    if (assemble && !reduced) k.value = withDelay(120 + i * 120, withSpring(1, motion.gentle));
  }, [assemble, reduced, k, i]);
  const fx = (x + s / 2 < width / 2 ? -1 : 1) * width * 0.45;
  const fy = (y < width * 0.15 ? -1 : 1) * width * 0.3;
  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, k.value * 1.5),
    transform: [{ translateX: (1 - k.value) * fx }, { translateY: (1 - k.value) * fy }, { rotate: `${r * k.value}deg` }, { scale: 0.6 + 0.4 * k.value }],
  }));
  return <Animated.View style={[{ position: 'absolute', left: x, top: y }, style]}>{children}</Animated.View>;
}

/** Les numéros arrivent quand les pièces sont posées. */
function Numeral({ delay, assemble, children }: { delay: number; assemble: boolean; children: ReactNode }) {
  const reduced = useReducedMotion();
  const k = useSharedValue(assemble && !reduced ? 0 : 1);
  useEffect(() => {
    if (assemble && !reduced) k.value = withDelay(delay, withSpring(1, motion.spring));
  }, [assemble, reduced, k, delay]);
  const style = useAnimatedStyle(() => ({ opacity: Math.min(1, k.value), transform: [{ scale: 0.6 + 0.4 * k.value }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

/** La planche d'une tenue : les pièces posées, numérotées dans l'ordre de la légende. */
function OutfitBoardBase({ pieces, width: outer, numbered = true, onPiece, assemble = false, frame = false }: Props) {
  const { scheme } = useTheme();
  // La tenue est posée sur le fond (02/10) ; frame la pose sur une scène gris studio.
  const pad = frame ? Math.round(outer * 0.05) : 0;
  const width = outer - pad * 2;
  const slots = assign(pieces);
  const upper = (['outer', 'top', 'bottom'] as Slot[]).filter((k) => slots[k]);
  const lower = (['shoes', 'acc'] as Slot[]).filter((k) => slots[k]);
  const placed: { p: Piece; x: number; y: number; s: number; r: number }[] = [];
  upper.forEach((k, i) => {
    const pos = UPPER[upper.length][i];
    placed.push({ p: slots[k]!, x: pos.x * width, y: (k === 'top' ? 0.057 : k === 'bottom' ? 0.011 : 0.023) * width, s: pos.s * width, r: pos.r });
  });
  lower.forEach((k, i) => {
    const pos = LOWER[lower.length][i];
    placed.push({ p: slots[k]!, x: pos.x * width, y: (k === 'acc' ? 0.354 : 0.3) * width, s: pos.s * width, r: pos.r });
  });
  const order = (p: Piece) => pieces.findIndex((q) => q.id === p.id) + 1;
  return (
    <View className={frame ? 'bg-stage' : ''} style={{ width: outer, padding: pad, borderRadius: frame ? 22 : 0 }} accessibilityElementsHidden={!onPiece}>
      <View style={{ width, height: boardHeight(width) }}>
        {placed.map(({ p, x, y, s, r }, i) => {
          const art = <Garment kind={p.kind} tint={p.tint} image={p.image} size={s} dark={scheme === 'dark'} label={p.name} />;
          return (
            <Placed key={p.id} i={i} x={x} y={y} r={r} s={s} width={width} assemble={assemble}>
              {onPiece ? (
                <Tap onPress={() => onPiece(p)} accessibilityLabel={`${String(order(p)).padStart(2, '0')}, ${p.name}`} accessibilityHint="Ouvre la fiche de la pièce" scaleTo={0.96}>
                  {art}
                </Tap>
              ) : (
                art
              )}
            </Placed>
          );
        })}
        {/* Les numéros passent au-dessus de toutes les pièces, jamais dessous. */}
        {numbered &&
          placed.map(({ p, x, y }) => (
            <View key={`n-${p.id}`} pointerEvents="none" style={{ position: 'absolute', left: x - 2, top: y - 8 }}>
              <Numeral delay={assembleDelay(placed.length) - 200} assemble={assemble}>
                <T v="numeral" tone="ink2" style={{ fontSize: Math.max(13, width * 0.046) }} accessibilityElementsHidden importantForAccessibility="no">
                  {String(order(p)).padStart(2, '0')}
                </T>
              </Numeral>
            </View>
          ))}
      </View>
    </View>
  );
}

export const OutfitBoard = memo(OutfitBoardBase);

/** La légende numérotée, en deux colonnes. */
export function Legend({ pieces, onPiece }: { pieces: Piece[]; onPiece?: (p: Piece) => void }) {
  return (
    <View className="flex-row flex-wrap" style={{ rowGap: 2, columnGap: 16 }}>
      {pieces.map((p, i) => (
        <Tap
          key={p.id}
          onPress={onPiece ? () => onPiece(p) : undefined}
          disabled={!onPiece}
          scaleTo={1}
          feedback="none"
          accessibilityRole={onPiece ? 'link' : 'text'}
          accessibilityLabel={`${String(i + 1).padStart(2, '0')}, ${p.name}`}
          outerStyle={{ width: '47%' }}
          hitSlop={4}
          style={{ minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 8 }}
        >
          <T v="numeral" tone="brass" style={{ fontSize: 16 }}>
            {String(i + 1).padStart(2, '0')}
          </T>
          <T v="caption" style={{ fontSize: 13.5, flexShrink: 1 }} numberOfLines={1}>
            {p.name}
          </T>
        </Tap>
      ))}
    </View>
  );
}

/* ---- La tenue en rangées, de la tête aux pieds (06/10) ---- */

export type RowId = 'tete' | 'veste' | 'haut' | 'bas' | 'pieds' | 'main';
export const ROW_ORDER: RowId[] = ['tete', 'veste', 'haut', 'bas', 'pieds', 'main'];
const ROW_H: Record<RowId, number> = { tete: 76, veste: 126, haut: 126, bas: 148, pieds: 86, main: 82 };
/** Largeur du dessin par rangée : les chaussures et les sacs sont dessinés dans le bas de leur cadre, on les agrandit et on les recentre. */
const ROW_ART: Record<RowId, number> = { tete: 88, veste: 100, haut: 100, bas: 116, pieds: 116, main: 100 };
/** Où se trouve le dessin dans son cadre (0 en haut, 1 en bas), pour le centrer dans sa rangée. */
const DRAWN_AT: Partial<Record<GarmentKind, number>> = { baskets: 0.66, mocassins: 0.68, escarpins: 0.68, bottines: 0.55, sac: 0.64, foulard: 0.55, ceinture: 0.6 };
export const ROW_NAME: Record<RowId, string> = { tete: 'Visage et cou', veste: 'Veste', haut: 'Haut', bas: 'Bas', pieds: 'Chaussures', main: 'Sac et accessoires' };

const plain = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
/** Ce qui se porte sur la tête, le visage ou le cou : en haut de la tenue. */
const HEAD = /lunette|boucle|oreille|collier|chapeau|bonnet|casquette|beret|foulard|echarpe|bandeau|barrette|serre-tete|pendentif|chaine|ras de cou/;

/** La rangée d'une pièce : la hiérarchie se lit de la tête aux pieds. */
export function rowOf(p: Piece): RowId {
  if (p.category === 'chaussures') return 'pieds';
  if (p.category === 'bas' || p.category === 'robes') return 'bas';
  if (p.category === 'manteaux' || p.kind === 'cardigan') return 'veste';
  if (p.category === 'hauts') return 'haut';
  return p.kind === 'foulard' || HEAD.test(plain(p.name)) ? 'tete' : 'main';
}

/** Les pièces dans l'ordre de la tête aux pieds. */
export function headToToe(pieces: Piece[]) {
  return [...pieces].sort((a, b) => ROW_ORDER.indexOf(rowOf(a)) - ROW_ORDER.indexOf(rowOf(b)));
}

/** Rotation : d'abord ce qui dort le plus longtemps. */
const rest = (a: Piece, b: Piece) => (b.lastWorn ?? 999) - (a.lastWorn ?? 999);

type DressProps = {
  pieces: Piece[];
  /** Tout le dressing : les voisines de chaque rangée viennent de là. */
  pool: Piece[];
  width: number;
  /** Les rangées fixées : elles ne se glissent plus et gardent leur pièce. */
  pinned: Set<RowId>;
  /** Faux pour une tenue déjà portée : on la lit, on ne la retouche plus. */
  editable?: boolean;
  onTogglePin: (r: RowId) => void;
  /** Retire une rangée de la tenue (pas de veste, pas d'accessoires). */
  onHide: (r: RowId) => void;
  onSwap: (r: RowId, to: Piece) => void;
  onPiece: (p: Piece) => void;
};

/**
 * La tenue du jour en rangées (06/10, sur le modèle « Dress me » des apps de
 * garde-robe) : une rangée par niveau, de la tête aux pieds, la pièce au
 * centre et ses voisines entières sur les côtés (11/12). Toucher une voisine la prend ;
 * le cadenas fixe la rangée (22/11) : elle ne se glisse plus et garde sa
 * pièce quand Kodi propose une autre tenue ; la croix la retire de la tenue.
 */
export function DressRows({ pieces, pool, width, pinned, editable = true, onTogglePin, onHide, onSwap, onPiece }: DressProps) {
  const rows = ROW_ORDER.map((r) => ({ r, items: pieces.filter((p) => rowOf(p) === r) })).filter((x) => x.items.length);
  const inOutfit = new Set(pieces.map((p) => p.id));
  return (
    <View style={{ gap: 6 }}>
      {rows.map(({ r, items }, i) => (
        <DressRow
          key={r}
          r={r}
          i={i}
          items={items}
          alts={pool.filter((p) => rowOf(p) === r && !inOutfit.has(p.id)).sort(rest)}
          width={width}
          keep={pinned.has(r)}
          editable={editable}
          canHide={rows.length > 2}
          onTogglePin={onTogglePin}
          onHide={onHide}
          onSwap={onSwap}
          onPiece={onPiece}
        />
      ))}
    </View>
  );
}

type RowProps = Pick<DressProps, 'width' | 'onTogglePin' | 'onHide' | 'onSwap' | 'onPiece'> & { r: RowId; i: number; items: Piece[]; alts: Piece[]; keep: boolean; editable: boolean; canHide: boolean };

/** Ce qu'il faut glisser pour changer de pièce, et jusqu'où la rangée suit le doigt. */
const SWIPE = 36;
const FOLLOW = 44;

/**
 * Une rangée de la tenue. On change de pièce en touchant une voisine ou en
 * glissant la rangée (10/11) : elle suit le doigt, et la nouvelle pièce
 * arrive du côté d'où elle vient. Le lecteur d'écran garde les voisines
 * comme boutons.
 */
function DressRow({ r, i, items, alts, width, keep, editable, canHide, onTogglePin, onHide, onSwap, onPiece }: RowProps) {
  const { c, scheme } = useTheme();
  const reduced = useReducedMotion();
  const h = ROW_H[r];
  const w = Math.round(ROW_ART[r] * (items.length > 1 ? 0.78 : 1));
  const side = Math.round(ROW_ART[r] * 0.86);
  const groupW = items.length * w + (items.length - 1) * 8;
  // Le côté d'où vient la dernière pièce prise : elle entre par là.
  const [from, setFrom] = useState<'left' | 'right' | null>(null);
  // Un glissé ne doit pas ouvrir la fiche de la pièce qu'il vient de poser.
  const swipedAt = useRef(0);
  const take = (edge: 'left' | 'right') => {
    const p = edge === 'left' ? alts[0] : alts[1] ?? alts[0];
    // Une rangée fixée ne change plus, ni au toucher ni au glissé.
    if (!p || keep) return;
    setFrom(edge);
    onSwap(r, p);
  };
  const swiped = (edge: 'left' | 'right') => {
    swipedAt.current = Date.now();
    haptic('select');
    take(edge);
  };
  const open = (p: Piece) => {
    if (Date.now() - swipedAt.current > 350) onPiece(p);
  };

  const x = useSharedValue(0);
  const can = alts.length > 0 && !keep;
  // Le geste ne prend la main que sur un mouvement franchement horizontal : la page défile comme avant.
  const swipe = Gesture.Pan()
    .enabled(can)
    .activeOffsetX([-14, 14])
    .failOffsetY([-12, 12])
    .onChange((e) => {
      if (!reduced) x.value = Math.max(-FOLLOW, Math.min(FOLLOW, e.translationX * 0.5));
    })
    .onEnd((e) => {
      x.value = withSpring(0, motion.snappy);
      // Glisser vers la gauche amène la voisine de droite, et inversement.
      if (e.translationX <= -SWIPE) runOnJS(swiped)('right');
      else if (e.translationX >= SWIPE) runOnJS(swiped)('left');
    });
  const follow = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  // Le cadenas rebondit quand il se ferme ou s'ouvre, jamais au premier rendu.
  const pop = useSharedValue(1);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!reduced) pop.value = withSequence(withSpring(keep ? 1.3 : 0.86, motion.press), withSpring(1, motion.spring));
  }, [keep]); // eslint-disable-line react-hooks/exhaustive-deps
  const lock = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));

  /**
   * Une pièce cadrée dans sa rangée (11/12 : rien n'est plus rogné). Une photo
   * tient entière dans la hauteur de la rangée ; une illustration garde son
   * cadrage, son dessin occupant le centre de son cadre.
   */
  const framed = (p: Piece, fw: number, fh = h) => {
    if (p.image) {
      return (
        <View style={{ width: fw, height: h, alignItems: 'center', justifyContent: 'center' }}>
          <Garment kind={p.kind} tint={p.tint} image={p.image} size={fw} boxH={fh} dark={scheme === 'dark'} label={p.name} />
        </View>
      );
    }
    const artH = fw * 1.25;
    const at = DRAWN_AT[p.kind] ?? 0.5;
    return (
      <View style={{ width: fw, height: h, overflow: 'hidden', alignItems: 'center' }}>
        <View style={{ marginTop: h / 2 - at * artH }}>
          <Garment kind={p.kind} tint={p.tint} size={fw} dark={scheme === 'dark'} label={p.name} />
        </View>
      </View>
    );
  };
  // Les voisines restent entières, entre le bord de la scène et les boutons de la rangée.
  const nearW = Math.min(side, Math.floor(width / 2 - groupW / 2 - 38 - 10));
  const neighbour = (p: Piece | undefined, edge: 'left' | 'right') =>
    p && nearW >= 32 ? (
      <View key={edge} style={{ position: 'absolute', top: 0, [edge]: 4, opacity: 0.38 }}>
        <Tap testID={`row-${r}-${edge}`} onPress={() => take(edge)} scaleTo={0.95} accessibilityLabel={`${ROW_NAME[r]} : prendre ${p.name}`}>
          {framed(p, nearW, h - 12)}
        </Tap>
      </View>
    ) : null;
  const enter = from === 'left' ? FadeInLeft.duration(260) : from === 'right' ? FadeInRight.duration(260) : FadeIn.duration(260);
  return (
    <GestureDetector gesture={swipe} touchAction="pan-y">
      <Animated.View entering={FadeInDown.delay(80 + i * 90).duration(380)} style={{ height: h, width, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={ROW_NAME[r]}>
        {/* Fixée, la rangée n'offre plus de voisines : on voit tout de suite qu'elle ne bougera pas. */}
        {!keep && neighbour(alts[0], 'left')}
        {!keep && neighbour(alts[1], 'right')}
        <Animated.View style={[{ flexDirection: 'row', alignItems: 'center', gap: 8 }, follow]}>
          {items.map((p) => (
            <Animated.View key={p.id} entering={enter}>
              <Tap onPress={() => open(p)} scaleTo={0.96} accessibilityLabel={p.name} accessibilityHint="Ouvre la fiche de la pièce">
                {framed(p, w)}
              </Tap>
            </Animated.View>
          ))}
        </Animated.View>
        {editable && (
          <>
            {/* À droite de la pièce, le cadenas fixe la rangée ; à gauche, la croix la retire de la tenue. */}
            <View style={{ position: 'absolute', top: 0, left: width / 2 + groupW / 2 - 6 }}>
              <Tap
                testID={`row-${r}-pin`}
                onPress={() => onTogglePin(r)}
                feedback="select"
                accessibilityRole="switch"
                accessibilityState={{ checked: keep }}
                accessibilityLabel={keep ? `${ROW_NAME[r]} : fixée, toucher pour la libérer` : `${ROW_NAME[r]} : fixer cette pièce`}
                style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
              >
                <Animated.View style={[{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: keep ? c['primary-bg'] : c['glass-strong'] }, lock]}>
                  <Icon name="lock" size={13} color={keep ? c['primary-fg'] : c.ink} strokeWidth={2} />
                </Animated.View>
              </Tap>
            </View>
            {canHide && (
              <View style={{ position: 'absolute', top: 0, left: width / 2 - groupW / 2 - 38 }}>
                <Tap
                  testID={`row-${r}-hide`}
                  onPress={() => onHide(r)}
                  feedback="select"
                  accessibilityRole="button"
                  accessibilityLabel={`${ROW_NAME[r]} : retirer de la tenue`}
                  style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
                >
                  <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: c['glass-strong'] }}>
                    <Icon name="close" size={12} color={c.ink} strokeWidth={2.2} />
                  </View>
                </Tap>
              </View>
            )}
          </>
        )}
      </Animated.View>
    </GestureDetector>
  );
}

/**
 * Une rangée qui se glisse (12/11) : le même geste qu'à l'accueil, pour
 * « Habille-moi ». La rangée suit le doigt puis revient ; `onSwipe` reçoit
 * 1 quand on glisse vers la gauche (la pièce suivante), -1 vers la droite.
 * Le geste ne prend la main que sur un mouvement horizontal : la page défile.
 */
export function SwipeRow({ enabled = true, onSwipe, style, children, accessibilityLabel }: { enabled?: boolean; onSwipe: (dir: -1 | 1) => void; style?: object; children: ReactNode; accessibilityLabel?: string }) {
  const reduced = useReducedMotion();
  const x = useSharedValue(0);
  const fire = (dir: -1 | 1) => {
    haptic('select');
    onSwipe(dir);
  };
  const pan = Gesture.Pan()
    .enabled(enabled)
    .activeOffsetX([-14, 14])
    .failOffsetY([-12, 12])
    .onChange((e) => {
      if (!reduced) x.value = Math.max(-FOLLOW, Math.min(FOLLOW, e.translationX * 0.5));
    })
    .onEnd((e) => {
      x.value = withSpring(0, motion.snappy);
      if (e.translationX <= -SWIPE) runOnJS(fire)(1);
      else if (e.translationX >= SWIPE) runOnJS(fire)(-1);
    });
  const follow = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <GestureDetector gesture={pan} touchAction="pan-y">
      <Animated.View style={[style, follow]} accessibilityLabel={accessibilityLabel}>
        {children}
      </Animated.View>
    </GestureDetector>
  );
}

/** Une tenue posée à plat : le haut à gauche, le bas qui le chevauche, les chaussures devant. */
export function FlatLay({ pieces, w, h }: { pieces: Piece[]; w: number; h: number }) {
  const { c, scheme } = useTheme();
  const find = (rows: RowId[]) => pieces.find((p) => rows.includes(rowOf(p)));
  const top = find(['haut', 'veste']);
  const bottom = find(['bas']);
  const feet = find(['pieds']);
  const put = (p: Piece | undefined, size: number, at: object) =>
    p ? (
      <View key={p.id} style={[{ position: 'absolute' }, at]}>
        <Garment kind={p.kind} tint={p.tint} image={p.image} size={size} dark={scheme === 'dark'} label={p.name} />
      </View>
    ) : null;
  // Un cadre allongé : les pièces côte à côte, de la tête aux pieds, entières.
  if (w > h * 1.3) {
    const row = [find(['veste']), find(['haut']), bottom, feet].filter((p): p is Piece => !!p).slice(0, 4);
    const size = Math.min((h * 0.86) / 1.25, (w - 16) / Math.max(1, row.length));
    return (
      <View style={{ width: w, height: h, borderRadius: 22, backgroundColor: c.stage, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        {row.map((p) => (
          <View key={p.id} style={{ marginHorizontal: -size * 0.04 }}>
            <Garment kind={p.kind} tint={p.tint} image={p.image} size={size} dark={scheme === 'dark'} label={p.name} />
          </View>
        ))}
      </View>
    );
  }
  return (
    <View style={{ width: w, height: h, borderRadius: 22, backgroundColor: c.stage, overflow: 'hidden' }}>
      {top ? put(bottom, w * 0.64, { right: -2, top: h * 0.18 }) : put(bottom, w * 0.78, { left: w * 0.11, top: 0 })}
      {put(top, w * 0.52, { left: 0, top: 0 })}
      {put(feet, w * 0.56, { left: -2, top: h * 0.42 })}
    </View>
  );
}
