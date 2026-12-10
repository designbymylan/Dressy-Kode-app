/**
 * La boutique (09/10), copie de la maquette validée : la même page que les
 * offres (promesse en grand, deux cartes, lignes à cocher, réassurance,
 * bouton noir en bas). Depuis le brief v6 (31/10), elle vend des packs,
 * de crédits depuis le 09/12 (+10 et +30, paiement unique Stripe : 1 crédit =
 * 1 pièce ou 1 question à Kodi au-delà de l'offre) ; les cinq services à l'unité
 * (occasion, voyage, audit, couleurs, défi), jamais construits, ne sont plus
 * en vente (07/11). Ni patch ni pastille : l'économie se lit au prix barré.
 */
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { CREDIT_PACKS, LIMITS, creditsOf, pieceLimit, questionsLeft, useStore, type CreditPackId } from '../state/store';
import { useTheme } from '../theme/ThemeProvider';
import { space } from '../theme/tokens';
import { T } from '../ui/T';
import { Button } from '../ui/Button';
import { Ambient } from '../ui/Ambient';
import { ScrollEdge, useHeaderScroll } from '../ui/layout';
import { BottomFade, CloseButton, FeatureCard, Fold, Promise, RadioRow, Reassure, Scribble } from '../ui/shop';
import { Accord } from '../ui/Accord';
import { price } from './Offers';
import type { Nav, Route } from '../navigation/types';

export function Shop() {
  const { s, a } = useStore();
  const nav = useNavigation<Nav>();
  const route = useRoute<Route<'Shop'>>();
  const insets = useSafeAreaInsets();
  const { y, onScroll } = useHeaderScroll();
  const { c } = useTheme();
  const limit = pieceLimit(s);
  const left = questionsLeft(s);
  const quota = LIMITS[s.plan].questions;
  const cr = creditsOf(s);
  const [pick, setPick] = useState<CreditPackId>('moyen');
  // Des crédits ajoutés, le droit de rétractation tombe : la case le dit avant tout paiement (08/11).
  const [accept, setAccept] = useState(false);
  // La hauteur du bloc fixe du bas (case et bouton), mesurée : le fondu la couvre en plein,
  // et la page peut défiler jusqu'au-dessus, quelle que soit la taille du texte.
  const [pied, setPied] = useState(0);
  const piedPlein = insets.bottom + 16 + pied + 12;
  const chosen = CREDIT_PACKS.find((p) => p.id === pick) ?? CREDIT_PACKS[0];
  // Le petit pack sert d'étalon : trois petits valent plus qu'un moyen, l'économie se lit au prix barré.
  const petit = CREDIT_PACKS[0];

  useEffect(() => {
    const id = route.params?.pack;
    if (id && CREDIT_PACKS.some((p) => p.id === id)) setPick(id as CreditPackId);
  }, [route.params]);

  const used = quota === null ? 0 : quota - (left ?? 0);
  const bar = (v: number, max: number) => (
    <View style={{ height: 3, borderRadius: 2, backgroundColor: c.rule, overflow: 'hidden' }}>
      <View style={{ height: 3, borderRadius: 2, width: `${Math.min(100, Math.round((v / max) * 100))}%`, backgroundColor: c.ink }} />
    </View>
  );

  return (
    <View className="bg-paper" style={{ flex: 1 }} testID="screen-shop">
      <Ambient />
      <Animated.ScrollView onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={{ paddingTop: insets.top + 50, paddingHorizontal: space.gutter, paddingBottom: limit === null ? insets.bottom + 120 : Math.max(insets.bottom + 230, piedPlein + 24), gap: 12 }}>
        <Scribble variant={1} />
        <Promise title={`Des crédits,\ndès ${price(petit.cents)}`} lead="Des crédits pour ajouter des pièces ou poser des questions à Kodi, une fois ceux de ton offre utilisés." note="Ils n’expirent pas." />

        <Fold label="Où tu en es" />
        <View className="flex-row flex-wrap" style={{ gap: 10 }}>
          <FeatureCard
            testID="shop-credits"
            icon="hanger"
            title="Crédits"
            right={cr.credits === null ? 'Sans limite' : String(cr.credits)}
            note={cr.credits === null ? undefined : `${cr.places} de ton offre · ${cr.achetes} acheté${cr.achetes > 1 ? 's' : ''}`}
          />
          <FeatureCard testID="shop-questions" icon="kode" title="Questions à Kodi" right={quota === null ? 'Sans limite' : `${used} / ${quota}`}>
            {quota !== null && bar(used, quota)}
            {quota !== null && (
              <T testID="shop-more-questions" v="small" tone="ink2" onPress={() => nav.navigate('Offers')} accessibilityRole="link" suppressHighlighting style={{ paddingVertical: 6 }}>
                Sans limite avec Sapologue
              </T>
            )}
          </FeatureCard>
        </View>

        {limit === null ? (
          <T v="body" tone="ink2" style={{ paddingTop: 4 }}>
            Ton compte n’a pas de limite : rien à ajouter.
          </T>
        ) : (
          <View accessibilityRole="radiogroup" accessibilityLabel="Packs de crédits" style={{ gap: 8, paddingTop: 4 }}>
            {CREDIT_PACKS.map((p) => {
              const fois = p.credits / petit.credits;
              return (
                <RadioRow
                  key={p.id}
                  testID={`pack-${p.id}`}
                  name={p.name}
                  note={`${p.credits} pièces ou ${p.credits} questions à Kodi`}
                  price={price(p.cents)}
                  struck={fois > 1 ? price(petit.cents * fois) : undefined}
                  on={pick === p.id}
                  onPress={() => setPick(p.id)}
                />
              );
            })}
          </View>
        )}

        <Reassure
          items={[
            { icon: 'lock', text: 'Paiement unique et sécurisé, rien ne se renouvelle.' },
            { icon: 'hanger', text: '1 crédit = 1 pièce de plus ou 1 question à Kodi. Une pièce ajoutée garde sa place.' },
            { icon: 'check', text: 'Autant de packs que tu veux, ils s’additionnent et n’expirent pas.' },
          ]}
        />
        <T testID="shop-offers" v="label" tone="ink2" onPress={() => nav.navigate('Offers')} accessibilityRole="link" suppressHighlighting style={{ alignSelf: 'center', paddingVertical: 12 }}>
          Voir les abonnements
        </T>
      </Animated.ScrollView>

      <ScrollEdge y={y} />
      <CloseButton />
      <BottomFade solid={limit !== null && pied ? piedPlein : undefined} />
      {limit !== null && (
        <View onLayout={(e) => setPied(Math.ceil(e.nativeEvent.layout.height))} style={{ position: 'absolute', left: space.gutter, right: space.gutter, bottom: insets.bottom + 16, gap: 10 }}>
          <Accord testID="shop-accept" checked={accept} onChange={setAccept}>
            Je demande l’ajout immédiat de mes crédits. Une fois ajoutés, je renonce à mon droit de rétractation.
          </Accord>
          <Button testID="shop-cta" label={`Ajouter ${chosen.credits} crédits · ${price(chosen.cents)}`} icon="lock" disabled={!accept} onPress={() => a.buyCredits(chosen.id)} />
          {s.account !== 'connecte' && (
            <T v="small" tone="ink2" style={{ textAlign: 'center' }}>
              Aperçu : le paiement est simulé, rien n’est prélevé.
            </T>
          )}
        </View>
      )}
    </View>
  );
}
