import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, TextInput, View, type ViewInstance } from 'react-native';
import Animated, { FadeIn, useAnimatedScrollHandler, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withSpring, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useIsFocused, useNavigation, useRoute } from '@react-navigation/native';
import { CATEGORIES, COLOR_FAMILIES, familyOf, isNew, newLabel, wornLabel, type CategoryId, type Piece, type Season } from '../data/wardrobe';
import { pieceLimit, useStore } from '../state/store';
import { LightScope, useTheme } from '../theme/ThemeProvider';
import { motion, space, TAB_CLEARANCE } from '../theme/tokens';
import { T } from '../ui/T';
import { Tap, haptic } from '../ui/Tap';
import { Button } from '../ui/Button';
import { Chip } from '../ui/controls';
import { ScrollEdge, SectionHead, TabHeader, useTabScroll, useTabTop } from '../ui/layout';
import { EmptyState, PieceTile, measureOrigin, type Origin } from '../ui/bits';
import { Garment, hangOf, type GarmentKind } from '../ui/Garment';
import { FirstRail } from '../ui/onboarding';
import { Sheet } from '../ui/Sheet';
import { Icon } from '../ui/Icon';
import { useScreen } from '../ui/screen';
import { Ambient } from '../ui/Ambient';
import { UsagePanel } from '../ui/usage';
import { FavorisView } from '../ui/favoris';
import { usePullRefresh } from '../ui/refresh';
import { KodeThinking } from '../ui/KodeThinking';
import { isActive, isPiece, jobStep } from '../state/jobs';
import type { Nav, Route } from '../navigation/types';
import { F } from '../theme/fonts';

type Usage = 'jamais' | 'oubliees' | null;
type Sort = 'recentes' | 'plus' | 'moins';
type Filters = { color: string | null; season: Season | null; usage: Usage; sort: Sort };
const NO_FILTERS: Filters = { color: null, season: null, usage: null, sort: 'recentes' };

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function Dressing() {
  const { s, a } = useStore();
  const nav = useNavigation<Nav>();
  const route = useRoute<Route<'Dressing'>>();
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const edge = useSharedValue(0);
  const onScroll = useTabScroll(edge);
  const { width } = useScreen();
  const [view, setView] = useState<'portants' | 'grille'>('grille');
  const [category, setCategory] = useState<CategoryId | null>(null);
  // La vue « Favoris » (05/11) : les pièces au cœur, toutes catégories confondues.
  const [favs, setFavs] = useState(false);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [draft, setDraft] = useState<Filters>(NO_FILTERS);
  const [sheet, setSheet] = useState(false);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    const p = route.params;
    if (!p) return;
    if (p.view) setView(p.view);
    if (p.category !== undefined) setCategory(p.category);
    if (p.favoris !== undefined) setFavs(p.favoris);
    else if (p.category !== undefined) setFavs(false);
  }, [route.params]);

  const limit = pieceLimit(s);
  const top = useTabTop();
  const refreshControl = usePullRefresh(top - 8);
  // Ce que Kodi dessine en ce moment (12/11) : on le voit ici, là où les pièces vont arriver.
  const working = s.jobs.filter(isActive);
  const drawing = working.filter(isPiece).length;
  // Les pièces qui viennent d'arriver, dans l'ordre où la grille les montre : elles se posent l'une après l'autre.
  const fresh = new Map(s.fresh.map((id, i) => [id, i]));
  // Elles attendent que l'onglet soit devant : une arrivée jouée dans le dos ne sert à rien.
  const focused = useIsFocused();
  const active = (filters.color ? 1 : 0) + (filters.season ? 1 : 0) + (filters.usage ? 1 : 0);

  const apply = (f: Filters, cat: CategoryId | null, q: string) => {
    let list = s.pieces.filter((p) => (!favs || s.coeurs.includes(p.id)) && (!cat || p.category === cat) && (!f.color || familyOf(p.color) === f.color) && (!f.season || p.season === f.season));
    if (f.usage === 'jamais') list = list.filter((p) => p.wears === 0);
    if (f.usage === 'oubliees') list = list.filter((p) => p.lastWorn === null || p.lastWorn > 90);
    if (q.trim()) {
      const k = norm(q.trim());
      list = list.filter((p) => norm(`${p.name} ${p.color} ${p.material}`).includes(k));
    }
    if (f.sort === 'plus') list = [...list].sort((a, b) => b.wears - a.wears);
    if (f.sort === 'moins') list = [...list].sort((a, b) => a.wears - b.wears);
    if (f.sort === 'recentes') list = [...list].sort((a, b) => a.addedDaysAgo - b.addedDaysAgo);
    return list;
  };
  const list = useMemo(() => apply(filters, category, query), [s.pieces, s.coeurs, favs, filters, category, query]);
  const draftCount = useMemo(() => apply(draft, category, query).length, [s.pieces, s.coeurs, favs, draft, category, query]);
  // Les familles présentes dans le dressing, avec leur nombre de pièces.
  const colors = useMemo(
    () => COLOR_FAMILIES.map((f) => ({ ...f, count: s.pieces.filter((p) => familyOf(p.color) === f.name).length })).filter((f) => f.count > 0),
    [s.pieces],
  );

  const openFilters = () => {
    setDraft(filters);
    setSheet(true);
  };
  const reset = () => {
    setFilters(NO_FILTERS);
    setCategory(null);
    setFavs(false);
    setQuery('');
  };

  const capsule = (
    <TabHeader
      title="Dressing"
      y={edge}
      meta={limit === null ? `${s.pieces.length} pièce${s.pieces.length > 1 ? 's' : ''}` : `${s.pieces.length} / ${limit}`}
      actions={[
        { icon: 'search', label: 'Rechercher une pièce', onPress: () => { setSearching(true); setView('grille'); }, testID: 'dressing-search' },
        { icon: 'plus', label: 'Ajouter une pièce', onPress: () => nav.navigate('AddPiece'), testID: 'dressing-add', solid: true },
      ]}
    />
  );

  const header = (
    <View style={{ gap: 14, paddingHorizontal: space.gutter }}>
      {searching && (
        <Animated.View entering={FadeIn.duration(180)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View className="flex-row items-center bg-sunk" style={{ flex: 1, height: 44, borderRadius: 22, paddingHorizontal: 14, gap: 8 }}>
            <Icon name="search" size={18} color={c.ink2} />
            <TextInput
              testID="search-input"
              autoFocus
              value={query}
              onChangeText={setQuery}
              placeholder="Une pièce, une couleur"
              placeholderTextColor={c.ink2}
              returnKeyType="search"
              accessibilityLabel="Rechercher dans le dressing"
              style={{ flex: 1, color: c.ink, ...F.s400, fontSize: 16, height: 44 }}
            />
          </View>
          <T
            testID="search-cancel"
            v="bodyStrong"
            onPress={() => {
              setSearching(false);
              setQuery('');
            }}
            accessibilityRole="button"
            style={{ paddingVertical: 12 }}
          >
            Annuler
          </T>
        </Animated.View>
      )}
      {/* La garde-robe exploitée, dans sa section découpée pleine largeur (21/10, comme le web). */}
      {!searching && !favs && s.pieces.length > 0 && (
        <View style={{ marginHorizontal: -space.gutter, marginTop: -26, marginBottom: 4 }}>
          <UsagePanel pieces={s.pieces} />
        </View>
      )}
      {/* Une ligne discrète (11/12) : le suivi détaillé de la génération vit dans l'écran d'ajout. */}
      {!searching && working.length > 0 && (
        <Animated.View testID="dressing-drawing" entering={FadeIn.duration(240)} accessibilityLiveRegion="polite">
          <Tap
            onPress={() => nav.navigate('AddPiece')}
            accessibilityLabel={`${drawing ? `Kodi prépare ${drawing} pièce${drawing > 1 ? 's' : ''}` : 'Kodi regarde ta photo'}. Suivre`}
            style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: c.butter, gap: 8 }}
          >
            <LightScope style={{ flex: 1 }}>
              <KodeThinking
                phrases={[drawing ? (drawing > 1 ? `Kodi prépare ${drawing} pièces` : 'Kodi prépare une pièce') : 'Kodi regarde ta photo']}
                step={jobStep(working[0])}
                size={20}
                every={2600}
                style={{ minHeight: 28, gap: 10 }}
              />
            </LightScope>
            <LightScope>
              <T v="bodyStrong">Suivre</T>
            </LightScope>
          </Tap>
        </Animated.View>
      )}
      <Circles value={category} onChange={(v) => { setFavs(false); setCategory(v); }} favoris={favs} onFavoris={() => { setCategory(null); setFavs(true); }} />
      {/* Le nombre de pièces à gauche ; la vue (grille, portants) et les filtres à droite. */}
      <View className="flex-row items-center" style={{ gap: 4, marginTop: -6 }}>
        <T v="kicker" tone="ink2" style={{ flex: 1 }}>
          {`${list.length} pièce${list.length > 1 ? 's' : ''}`}
        </T>
        {(
          favs
            ? []
            : ([
                ['grille', 'grid', 'Grille'],
                ['portants', 'rails', 'Portants'],
              ] as const)
        ).map(([v, icon, label]) => (
          <Tap key={v} testID={`seg-${v}`} onPress={() => setView(v)} feedback="select" accessibilityRole="tab" accessibilityState={{ selected: view === v }} accessibilityLabel={label} scaleTo={0.95} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', opacity: view === v ? 1 : 0.45 }}>
            <Icon name={icon} size={19} color={c.ink} />
          </Tap>
        ))}
        <Tap testID="open-filters" onPress={openFilters} accessibilityLabel={active ? `Filtres, ${active} actifs` : 'Filtres'} scaleTo={1} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingLeft: 8, gap: 6 }}>
          <Icon name="filter" size={18} color={c.ink} />
          <T v="label">{active ? `Filtrer · ${active}` : 'Filtrer'}</T>
        </Tap>
      </View>
    </View>
  );

  const filterSheet = (
    <Sheet
      visible={sheet}
      onClose={() => setSheet(false)}
      kicker="Affiner"
      title="Filtres"
      testID="filters-sheet"
      footer={
        <View className="flex-row items-center" style={{ gap: 12 }}>
          <Button label="Tout effacer" variant="plain" onPress={() => setDraft(NO_FILTERS)} />
          <Button
            testID="apply-filters"
            label={draftCount === 0 ? 'Aucune pièce' : `Voir ${draftCount} pièce${draftCount > 1 ? 's' : ''}`}
            grow
            disabled={draftCount === 0}
            onPress={() => {
              setFilters(draft);
              setView('grille');
              setSheet(false);
            }}
          />
        </View>
      }
    >
      <View style={{ gap: 20 }}>
        <View style={{ gap: 10 }}>
          <T v="kicker" tone="ink2">
            Usage
          </T>
          <View className="flex-row flex-wrap" style={{ gap: 8 }}>
            <Chip label="Jamais portées" on={draft.usage === 'jamais'} onPress={() => setDraft({ ...draft, usage: draft.usage === 'jamais' ? null : 'jamais' })} testID="f-jamais" />
            <Chip label="Oubliées depuis 3 mois" on={draft.usage === 'oubliees'} onPress={() => setDraft({ ...draft, usage: draft.usage === 'oubliees' ? null : 'oubliees' })} />
          </View>
        </View>
        <View style={{ gap: 10 }}>
          <T v="kicker" tone="ink2">
            Couleur
          </T>
          <View className="flex-row flex-wrap" style={{ gap: 8 }}>
            {colors.map((f) => (
              <Chip key={f.name} testID={`f-color-${f.name}`} label={f.name} dot={f.hex} count={f.count} on={draft.color === f.name} onPress={() => setDraft({ ...draft, color: draft.color === f.name ? null : f.name })} />
            ))}
          </View>
        </View>
        <View style={{ gap: 10 }}>
          <T v="kicker" tone="ink2">
            Saison
          </T>
          <View className="flex-row flex-wrap" style={{ gap: 8 }}>
            {(['mi-saison', 'hiver', 'été', 'toute l’année'] as Season[]).map((x) => (
              <Chip key={x} label={x[0].toUpperCase() + x.slice(1)} on={draft.season === x} onPress={() => setDraft({ ...draft, season: draft.season === x ? null : x })} />
            ))}
          </View>
        </View>
        <View style={{ gap: 10 }}>
          <T v="kicker" tone="ink2">
            Trier
          </T>
          <View className="flex-row flex-wrap" style={{ gap: 8 }}>
            {(
              [
                ['recentes', 'Ajoutées récemment'],
                ['plus', 'Les plus portées'],
                ['moins', 'Les moins portées'],
              ] as [Sort, string][]
            ).map(([v, l]) => (
              <Chip key={v} label={l} on={draft.sort === v} onPress={() => setDraft({ ...draft, sort: v })} />
            ))}
          </View>
        </View>
      </View>
    </Sheet>
  );

  if (favs) {
    const dense = s.density === 'dense';
    const cols = dense ? 3 : 2;
    const gap = dense ? 10 : 14;
    const tileW = (width - space.gutter * 2 - gap * (cols - 1)) / cols;
    const aimees = s.pieces.filter((p) => s.coeurs.includes(p.id)).length;
    return (
      <View className="bg-paper" style={{ flex: 1 }} testID="screen-dressing-favoris">
        <Ambient />
        <ScrollEdge y={edge} />
        <Animated.ScrollView refreshControl={refreshControl} onScroll={onScroll} scrollEventThrottle={16} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: top, paddingBottom: TAB_CLEARANCE + insets.bottom, gap: 18 }}>
          {header}
          <FavorisView
            pieces={list}
            total={aimees}
            tileW={tileW}
            gap={gap}
            dense={dense}
            onExit={() => setFavs(false)}
            onReset={() => {
              setFilters(NO_FILTERS);
              setQuery('');
            }}
          />
        </Animated.ScrollView>
        {capsule}
        {filterSheet}
      </View>
    );
  }

  if (view === 'grille') {
    const cols = s.density === 'dense' ? 3 : 2;
    const gap = s.density === 'dense' ? 10 : 14;
    const tileW = (width - space.gutter * 2 - gap * (cols - 1)) / cols;
    return (
      <View className="bg-paper" style={{ flex: 1 }} testID="screen-dressing-grid">
      <Ambient />
        <ScrollEdge y={edge} />
        <Animated.FlatList
          key={cols}
          data={list}
          numColumns={cols}
          keyExtractor={(p) => p.id}
          refreshControl={refreshControl}
          onScroll={onScroll}
          scrollEventThrottle={16}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingTop: top, paddingBottom: TAB_CLEARANCE + insets.bottom, gap: 18 }}
          columnWrapperStyle={{ gap, paddingHorizontal: space.gutter }}
          ListHeaderComponent={header}
          ListEmptyComponent={
            s.pieces.length === 0 ? (
              <View style={{ paddingHorizontal: space.gutter }}>
                <EmptyWardrobe />
              </View>
            ) : (
            <EmptyState
              art={<Icon name="search" size={34} color={c.ink2} />}
              title="Rien ne correspond"
              body={query ? `Aucune pièce ne contient « ${query} ». Tu pourrais essayer une couleur ou une matière.` : 'Tu pourrais retirer un filtre pour élargir.'}
              action={<Button testID="clear-filters" label="Tout afficher" variant="secondary" size="m" onPress={reset} />}
            />
            )
          }
          renderItem={({ item }) => (
            <PieceTile
              piece={item}
              width={tileW}
              dense={s.density === 'dense'}
              liked={s.coeurs.includes(item.id)}
              onLike={() => a.coeur(item.id)}
              arriving={fresh.get(item.id) ?? null}
              hold={!focused}
              onLanded={() => a.landed(item.id)}
              onPress={(from) => nav.navigate('Piece', { id: item.id, from })}
            />
          )}
        />
        {capsule}
        {filterSheet}
      </View>
    );
  }

  const byCat = CATEGORIES.map((cat) => ({ cat, pieces: list.filter((p) => p.category === cat.id) })).filter((x) => x.pieces.length);
  return (
    <View className="bg-paper" style={{ flex: 1 }}>
      <Ambient />
      <ScrollEdge y={edge} />
      <Animated.ScrollView testID="screen-dressing" refreshControl={refreshControl} onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={{ paddingTop: top, paddingBottom: TAB_CLEARANCE + insets.bottom, gap: 22 }}>
        {header}
        {s.pieces.length === 0 ? (
          <View style={{ paddingHorizontal: space.gutter }}>
            <EmptyWardrobe />
          </View>
        ) : (
          byCat.length === 0 && <EmptyState title="Rien ne correspond" body="Tu pourrais retirer un filtre pour élargir." action={<Button label="Tout afficher" variant="secondary" size="m" onPress={reset} />} />
        )}
        {byCat.map(({ cat, pieces }) => (
          <View key={cat.id} style={{ gap: 4 }} accessibilityLabel={cat.title}>
            <View style={{ paddingHorizontal: space.gutter }}>
              <SectionHead
                title={cat.short}
                action={`${pieces.length} pièce${pieces.length > 1 ? 's' : ''}`}
                testID={`rail-${cat.id}-all`}
                onAction={() => {
                  setCategory(cat.id);
                  setView('grille');
                }}
              />
            </View>
            <Rail pieces={pieces} shelf={cat.id === 'chaussures' || cat.id === 'accessoires'} onPiece={(p, from) => nav.navigate('Piece', { id: p.id, from })} />
          </View>
        ))}
      </Animated.ScrollView>
      {capsule}
      {filterSheet}
    </View>
  );
}

/** Un dressing vide : le portant attend, et on dit par quoi commencer. */
function EmptyWardrobe() {
  const nav = useNavigation<Nav>();
  return (
    <View style={{ gap: 14 }} testID="dressing-empty">
      <View style={{ marginHorizontal: -space.gutter }}>
        <FirstRail pieces={[]} slots={5} size={70} />
      </View>
      <T v="section">Tes portants sont vides.</T>
      <T v="body" tone="ink2">
        Une photo suffit : Kodi la découpe et la range ici.
      </T>
      <Button testID="dressing-empty-add" label="Ajouter ma première pièce" icon="plus" onPress={() => nav.navigate('AddPiece')} />
    </View>
  );
}

/**
 * Les rayons (09/10, codes des grandes enseignes) : les catégories en
 * capitales espacées, la catégorie active soulignée. Une catégorie vide
 * reste visible, en gris : on sait ce qui manque.
 */
function Circles({ value, onChange, favoris, onFavoris }: { value: CategoryId | null; onChange: (v: CategoryId | null) => void; favoris: boolean; onFavoris: () => void }) {
  const { s } = useStore();
  const { c } = useTheme();
  const items: { id: CategoryId | null; label: string; count: number }[] = [
    { id: null, label: 'Tout', count: s.pieces.length },
    ...CATEGORIES.map((cat) => ({ id: cat.id, label: cat.short, count: s.pieces.filter((p) => p.category === cat.id).length })),
  ];
  const aimees = s.pieces.filter((p) => s.coeurs.includes(p.id)).length;
  return (
    <View style={{ borderBottomWidth: 1, borderColor: c.rule, marginHorizontal: -space.gutter }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: space.gutter, gap: 18 }} accessibilityRole="tablist">
        {items.map((it) => {
          const on = !favoris && value === it.id;
          return (
            <Fragment key={it.id ?? 'all'}>
            <Tap
              testID={`cat-${it.id ?? 'all'}`}
              onPress={() => onChange(on && it.id ? null : it.id)}
              feedback="select"
              scaleTo={1}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${it.label}, ${it.count} pièce${it.count > 1 ? 's' : ''}`}
              style={{ height: 42, justifyContent: 'center' }}
            >
              <T v="label" tone={on ? 'ink' : 'ink2'} style={!on && !it.count ? { opacity: 0.6 } : undefined}>
                {it.label}
              </T>
              <View style={{ position: 'absolute', left: 0, right: 0, bottom: -1, height: 1.5, backgroundColor: on ? c.ink : 'transparent' }} />
            </Tap>
            {/* L'entrée « Favoris » (05/11) : juste après « Tout », avec son cœur et son compte. */}
            {it.id === null && (
              <Tap
                testID="cat-favoris"
                onPress={onFavoris}
                feedback="select"
                scaleTo={1}
                accessibilityRole="tab"
                accessibilityState={{ selected: favoris }}
                accessibilityLabel={`Favoris, ${aimees} pièce${aimees > 1 ? 's' : ''}`}
                style={{ height: 42, flexDirection: 'row', alignItems: 'center', gap: 6 }}
              >
                <Icon name="heart" size={14} color={favoris ? c['blue-ink'] : c.ink2} line={!favoris} strokeWidth={2} />
                <T v="label" tone={favoris ? 'ink' : 'ink2'}>
                  Favoris
                </T>
                {aimees > 0 && (
                  <T v="small" tone="ink2">
                    {aimees}
                  </T>
                )}
                <View style={{ position: 'absolute', left: 0, right: 0, bottom: -1, height: 1.5, backgroundColor: favoris ? c.ink : 'transparent' }} />
              </Tap>
            )}
            </Fragment>
          );
        })}
      </ScrollView>
    </View>
  );
}

const ITEM = 92;

/**
 * Un portant : la tringle reste fixe, les pièces glissent dessous et se
 * balancent un instant quand on les pousse, comme de vrais cintres.
 * Chaussures et sacs sont posés sur une étagère, sans balancement.
 */
function Rail({ pieces, shelf, onPiece }: { pieces: Piece[]; shelf: boolean; onPiece: (p: Piece, from?: Origin) => void }) {
  const { c, scheme } = useTheme();
  const { s, a } = useStore();
  const fresh = new Set(s.fresh);
  let order = 0;
  const swing = useSharedValue(0);
  const lastX = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      const dx = e.contentOffset.x - lastX.value;
      lastX.value = e.contentOffset.x;
      if (shelf) return;
      const target = Math.max(-9, Math.min(9, -dx * 0.9));
      swing.value = withSequence(withSpring(target, { damping: 25, stiffness: 160 }), withSpring(0, motion.swing));
    },
  });
  return (
    <View style={{ height: shelf ? 150 : 172 }}>
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: shelf ? 104 : 2, height: shelf ? 2 : 1.5, backgroundColor: c.rod, opacity: shelf ? 0.5 : 1 }} />
      <Animated.ScrollView horizontal showsHorizontalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={16} decelerationRate="fast" snapToInterval={ITEM + 16} contentContainerStyle={{ paddingHorizontal: space.gutter, gap: 16 }}>
        {pieces.map((p, i) => (
          <Hanging
            key={p.id}
            piece={p}
            index={i}
            swing={swing}
            shelf={shelf}
            dark={scheme === 'dark'}
            rod={c.rod}
            arriving={fresh.has(p.id) ? order++ : null}
            onLanded={() => a.landed(p.id)}
            onPress={(from) => onPiece(p, from)}
          />
        ))}
      </Animated.ScrollView>
    </View>
  );
}

/**
 * Une pièce sur son cintre. `arriving` (son rang parmi les nouvelles) : elle
 * vient d'arriver, elle tombe sur la tringle et se balance un instant, avec
 * une vibration légère, une seule fois.
 */
function Hanging({
  piece, index, swing, shelf, dark, rod, arriving, onLanded, onPress,
}: {
  piece: Piece; index: number; swing: SharedValue<number>; shelf: boolean; dark: boolean; rod: string;
  arriving: number | null; onLanded: () => void; onPress: (from?: Origin) => void;
}) {
  const art = useRef<ViewInstance>(null);
  const reduced = useReducedMotion();
  const k = 0.8 + (index % 3) * 0.15;
  const drop = useSharedValue(arriving !== null && !reduced ? 1 : 0);
  const sway = useSharedValue(0);
  useEffect(() => {
    if (arriving === null) return;
    if (reduced) return onLanded();
    const wait = 200 + arriving * 140;
    drop.value = withDelay(wait, withSpring(0, { damping: 28, stiffness: 190 }));
    if (!shelf) sway.value = withDelay(wait + 220, withSequence(withSpring(9, { damping: 30, stiffness: 220 }), withSpring(0, motion.swing)));
    const buzz = setTimeout(() => arriving === 0 && haptic('light'), wait + 240);
    const done = setTimeout(onLanded, wait + 1600);
    return () => {
      clearTimeout(buzz);
      clearTimeout(done);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const style = useAnimatedStyle(() => ({
    opacity: 1 - drop.value,
    transform: [{ translateY: -90 * drop.value }, { rotate: `${swing.value * k + sway.value}deg` }],
  }));
  const hangs = hangOf(piece.kind) !== 'none';
  return (
    <Tap testID={`rail-piece-${piece.id}`} onPress={() => measureOrigin(art.current, onPress)} accessibilityLabel={`${piece.name}, ${wornLabel(piece)}`} accessibilityHint="Ouvre la fiche" style={{ width: ITEM, alignItems: 'center', gap: 2 }} scaleTo={0.96}>
      <Animated.View style={[{ height: shelf ? 110 : 118, justifyContent: shelf ? 'flex-end' : 'flex-start', transformOrigin: 'top' }, style]}>
        <View ref={art}>
          <Garment kind={piece.kind} tint={piece.tint} image={piece.image} size={shelf ? 84 : ITEM} hanger={hangs && !shelf} hangerColor={rod} dark={dark} label={piece.name} />
        </View>
      </Animated.View>
      <T v="caption" style={{ ...F.s500, textAlign: 'center' }} numberOfLines={1}>
        {piece.name}
      </T>
      <T v="small" tone={piece.wears === 0 && !isNew(piece) ? 'caution' : 'ink2'} numberOfLines={1}>
        {isNew(piece) ? newLabel(piece)[0].toUpperCase() + newLabel(piece).slice(1) : wornLabel(piece)}
      </T>
    </Tap>
  );
}
