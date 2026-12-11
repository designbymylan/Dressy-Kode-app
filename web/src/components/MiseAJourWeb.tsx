'use client';

/**
 * Met le site à jour pour tous les comptes (11/12, demandé par l'utilisateur :
 * « tout, absolument tout, doit être à jour »).
 *
 * Un onglet laissé ouvert, ou le site posé sur l'écran d'accueil, garde la
 * version chargée tant qu'on ne recharge pas. Ici, au retour sur la page après
 * 5 minutes d'absence (et toutes les 30 minutes si elle reste au premier plan),
 * on demande à `/version` quel commit la production sert ; s'il diffère de
 * celui de la page, on recharge. Jamais pendant une saisie : seulement au
 * retour, avant que la personne ait repris la main. Silencieux.
 */
import { useEffect } from 'react';

const ABSENCE_MIN_MS = 5 * 60 * 1000;
const INTERVALLE_MS = 30 * 60 * 1000;

export function MiseAJourWeb({ version }: { version: string }) {
  useEffect(() => {
    if (version === 'local') return;
    let quitteLe = 0;

    const verifier = async (recharger: boolean) => {
      try {
        const r = await fetch('/version', { cache: 'no-store' });
        if (!r.ok) return;
        const { version: servie } = (await r.json()) as { version?: string };
        if (servie && servie !== 'local' && servie !== version && recharger) window.location.reload();
      } catch {
        // Hors ligne : on réessaiera au prochain retour.
      }
    };

    const auChangement = () => {
      if (document.visibilityState === 'hidden') {
        quitteLe = Date.now();
        return;
      }
      const absent = quitteLe ? Date.now() - quitteLe : 0;
      quitteLe = 0;
      if (absent >= ABSENCE_MIN_MS) void verifier(true);
    };

    // Au premier plan depuis longtemps : on recharge seulement si aucun champ n'est en cours de saisie.
    const minuterie = window.setInterval(() => {
      const actif = document.activeElement;
      const saisie = actif instanceof HTMLInputElement || actif instanceof HTMLTextAreaElement;
      if (document.visibilityState === 'visible' && !saisie) void verifier(true);
    }, INTERVALLE_MS);

    document.addEventListener('visibilitychange', auChangement);
    return () => {
      document.removeEventListener('visibilitychange', auChangement);
      window.clearInterval(minuterie);
    };
  }, [version]);

  return null;
}
