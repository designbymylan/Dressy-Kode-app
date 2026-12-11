/**
 * Met l'app à jour pour tout le monde, sans geste (28/11, demandé par
 * l'utilisateur : « quand je mets à jour, c'est partout, pour tous les comptes »).
 *
 * Avant, l'app comptait sur le réglage `ON_LOAD` d'expo-updates : la nouvelle
 * version se téléchargeait en arrière-plan et ne s'appliquait qu'au lancement
 * SUIVANT, donc chaque publication avait un lancement de retard (plus pour qui
 * ne ferme jamais l'app). Ici :
 *
 * - au lancement : on cherche, on télécharge, on recharge aussitôt si une
 *   version plus récente existe (l'écran n'a encore rien montré d'important) ;
 * - au retour dans l'app après 5 minutes ou plus en arrière-plan : pareil.
 *   Jamais en plein usage, pour ne pas faire perdre une photo en préparation.
 *
 * Dans Expo Go, l'API expo-updates est éteinte (`isEnabled` faux) : c'est Expo Go
 * qui prend la mise à jour à l'ouverture et l'applique à l'ouverture suivante.
 * Ce composant agit dans une vraie build (TestFlight, App Store).
 *
 * Silencieux : aucun message, aucune fenêtre. Sans effet dans le navigateur et
 * en développement. Le canal est celui du build (`apercu` pour Expo Go).
 */
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

const ABSENCE_MIN_MS = 5 * 60 * 1000;
let enCours = false;

async function verifier(): Promise<void> {
  if (enCours || Platform.OS === 'web' || __DEV__) return;
  enCours = true;
  try {
    const Updates = await import('expo-updates');
    if (!Updates.isEnabled) return;
    const r = await Updates.checkForUpdateAsync();
    if (!r.isAvailable) return;
    const f = await Updates.fetchUpdateAsync();
    if (f.isNew) await Updates.reloadAsync();
  } catch {
    // Pas de réseau ou service occupé : on réessaiera au prochain retour dans l'app.
  } finally {
    enCours = false;
  }
}

/** À poser une fois dans l'app. */
export function MiseAJour() {
  useEffect(() => {
    void verifier();
    let quitteLe = 0;
    const abo = AppState.addEventListener('change', (etat) => {
      if (etat !== 'active') {
        if (!quitteLe) quitteLe = Date.now();
        return;
      }
      const absent = quitteLe ? Date.now() - quitteLe : 0;
      quitteLe = 0;
      if (absent >= ABSENCE_MIN_MS) void verifier();
    });
    return () => abo.remove();
  }, []);
  return null;
}
