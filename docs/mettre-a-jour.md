# Mettre Kwamet à jour, pour tous les comptes

Règle unique : **ce qui n'est pas sur `main` n'existe pas pour les utilisateurs.**
Une branche `claude/…` ou un lien de Preview Vercel ne sert qu'à essayer.

## Le process (une seule action de ta part)

1. Claude (ou toi) travaille sur une branche et ouvre une PR.
2. Tu regardes le lien de Preview Vercel de la PR (site) et dis « OK ».
3. **La PR est fusionnée dans `main`.** C'est tout. Ensuite, sans rien faire :
   - **Site** : Vercel met `main` en production (2 à 3 min). Un onglet ou un
     raccourci d'écran d'accueil déjà ouvert se recharge seul au retour
     (`MiseAJourWeb`).
   - **Base** : les migrations sont appliquées (workflow « Publier »).
   - **Fonctions Supabase** : celles qui ont changé sont redéployées.
   - **App iPhone** : publiée par EAS Update ; chaque téléphone la prend à
     l'ouverture ou au retour après 5 min (`MiseAJour`), sans message.
4. Contrôle : GitHub > Actions > « Publier » doit être vert. Rouge = rien n'est
   à moitié fait côté app, mais il faut corriger avant de passer à autre chose.

Pour forcer une remise à niveau complète : Actions > Publier > Run workflow.

## Les données de chaque compte

Une nouveauté qui a besoin de données (nouvelle colonne, nouveau réglage,
quota…) se livre avec une **migration qui remplit aussi les comptes
existants**, jamais seulement les nouveaux. Sinon les anciens comptes
(Laurette, Audrey…) ne la voient pas. Le workflow le vérifie à chaque publication (`supabase/tests/comptes-complets.sql`) et échoue si un compte est incomplet : la vérification de chaque nouvelle donnée s'y ajoute.

## Ce qu'il faut faire une seule fois (Mylan)

- Ajouter les 3 secrets GitHub (Settings > Secrets and variables > Actions) :
  `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_URL`, `EXPO_TOKEN`.
- Testeurs sur Expo Go : leur compte Expo doit être membre de l'organisation
  Expo propriétaire du projet, sinon ils ne reçoivent rien.
- **Première fois seulement** : une app sans `MiseAJour` ne prend la nouvelle
  version qu'au lancement suivant. Dire aux testeurs de fermer complètement
  l'app (glisser vers le haut) et de la rouvrir deux fois.

## Testeurs sur Expo Go (avant TestFlight)

- Expo Go n'ouvre pas « la dernière version » tout seul : il ouvre **l'adresse
  qu'on lui a donnée**. Seul le lien du canal suit les mises à jour :
  `exp://u.expo.dev/7d598be6-b07e-4f0d-b7b0-2623fa014d12?runtime-version=exposdk%3A58.0.0&channel-name=apercu`.
  Un lien de mise à jour précise (`?update-id=` ou `group=`), un lien SDK 57 ou
  un serveur de développement restent figés pour toujours.
- Dans Expo Go, `MiseAJour` ne fait rien (l'API `expo-updates` y est éteinte) :
  c'est Expo Go qui télécharge la nouvelle version à l'ouverture et l'applique
  à l'ouverture **suivante**. D'où « fermer complètement, rouvrir deux fois ».
- Vérifier : Réglages, tout en bas, « Version jj/mm hh:mm · commit ». Elle
  doit être la même que dans le dernier run vert d'Actions > Publier.
- Avec une vraie build (TestFlight puis App Store), `MiseAJour` prend le
  relais : mise à jour à l'ouverture et au retour, sans geste.

## Le jour de l'App Store (Apple)

EAS Update ne change que le JavaScript. Tout ce qui est natif (nouveau module,
permission, icône, nom, SDK Expo) demande **une nouvelle build envoyée à Apple**.

1. `app.json` : `runtimeVersion` passe de `sdkVersion` à `{ "policy": "fingerprint" }`
   (une mise à jour ne vise alors que les builds compatibles).
2. `eas build --profile production --platform ios` puis `eas submit -p ios`
   (TestFlight, puis revue Apple).
3. Le workflow « Publier » publie alors **aussi** sur le canal `production`
   (à ajouter ce jour-là, à côté de `apercu`).
4. Prévoir une **version minimale** côté Supabase : une app trop ancienne
   affiche « Mets l'app à jour » avec le lien App Store (à construire avant le
   lancement public).
5. Règle Apple (guideline 2.5.2) : une mise à jour à distance corrige et
   améliore, elle ne change pas la nature de l'app sans passer en revue.
