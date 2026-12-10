# RGPD : où en est Dresskode

Dossier de conformité de l'app (mobile et web) et de son serveur Supabase.
Mis en place le 09/10 ; ce dossier date du 10/10, mis à jour le 08/11 (éditeur, conditions complètes, politique v1.2).

| Fichier | Ce qu'il contient |
| --- | --- |
| `registre-des-traitements.md` | Le registre de l'art. 30 : chaque traitement, sa finalité, sa base, ses données, ses destinataires, ses durées. |
| `analyse-d-impact.md` | L'analyse d'impact (AIPD, art. 35) : pourquoi elle est faite, les risques, les mesures, ce qui reste. |
| `politique-de-confidentialite.md` | La politique lue par les personnes. **Générée**, ne pas la modifier ici (voir plus bas). |

Ce dossier décrit ce que fait le code. Il ne remplace pas la relecture d'un
juriste ou d'un délégué à la protection des données, à prévoir avant la
sortie publique.

## Ce qui est en place

Serveur (projet Supabase, région UE `eu-west-1`, Irlande) :

- **Accord pour la silhouette** : table `consents` (preuve datée et
  versionnée, art. 7.1). Retiré, la base efface taille, poids, silhouette et
  mesures ; sans accord en vigueur, aucune nouvelle valeur n'entre
  (migration `20261009211125_rgpd_accords.sql`).
- **Export et suppression** : fonction `compte` (avec vérification JWT).
  Export de tout en JSON par lien signé une heure (seau privé `exports`) ;
  suppression du compte : abonnement arrêté, fichiers puis compte effacés,
  cascade en base (`20261009211339_rgpd_export_effacement.sql`).
- **Conservation limitée** : fonction `menage`, chaque nuit à 3 h 41
  (pg_cron `rgpd-menage`, `20261009211514_rgpd_menage_nocturne.sql`) :
  photos confiées à Kode après 30 jours (jamais la photo de profil), exports
  après 2 jours, conversations 12 mois (2 si archivées), demandes de dessin
  90 jours. Les « Pas pour moi » (`outfit_feedback`) s'effacent après 6 mois.
- **Minimisation vers l'IA** : Kode ne reçoit ni le prénom, ni l'e-mail, ni
  le poids, ni les mesures ; la silhouette et la taille seulement avec
  l'accord (`supabase/functions/kode/`).
- **Cloisonnement** : RLS par espace sur toutes les tables, fichiers privés
  servis par liens signés, aucune clé secrète dans l'app.

App mobile :

- « Affiner » commence par l'accord « Ta silhouette, en confiance » ; sans
  lui, taille, silhouette et mesures sont sautées. Le poids n'est plus
  demandé.
- Réglages › Tes données (`screens/TesDonnees.tsx`) : ce qui est gardé, les
  accords, télécharger, corriger, effacer la silhouette, supprimer le compte
  (ou effacer ce téléphone sans compte).
- Politique lisible dans l'app (`screens/Confidentialite.tsx`).
- Création de compte : « J'ai 15 ans ou plus » et lien vers la politique.
- Information au bon moment : photo (effacée sous 30 jours, éviter le
  visage), note de rendez-vous (pas de santé), Kode est une IA.

Site web : la page publique `/confidentialite` et, à l'inscription, la même
case des 15 ans avec le lien vers la politique.

## À faire avant la sortie

**Découpe par fal (20/11)** : la politique est à jour (version 1.6 du 20/11,
avis `politique-1.6`) ; le registre et l'analyse d'impact aussi. Reste le
contrat de fal (point 2).

**Notifications push (18/11)** : la politique est à jour (version 1.5 du 18/11 :
identifiant d'appareil, Expo et Apple comme destinataires, 6 mois, avis
`politique-1.5` en tête de l'accueil, `DUREES.appareils`). Reste : les contrats
Expo (Push) et Apple, détaillés au point 2, et la relecture par le juriste
avec le reste.

Ce qui ne peut pas venir du code, dans l'ordre où cela bloque :

1. **Le contact et le médiateur.** L'identité de l'éditeur est faite (08/11,
   d'après l'extrait INPI) : entrepreneur individuel, SIREN, SIRET, adresse,
   directeur de la publication, mentions légales. Restent, dans `EDITEUR`
   (`mobile/src/data/legal.ts`) :
   - `contact` : l'e-mail **et** un numéro de téléphone (la LCEN, art. 6 III,
     exige le téléphone pour une personne physique), au format « e-mail · téléphone » ;
   - `mediateur` : le médiateur de la consommation auquel tu adhères (obligatoire
     pour qui vend aux particuliers, code de la consommation, art. L612-1).

   Puis `node tools/politique.mjs`. Tant qu'ils manquent, l'app et le site
   le disent.
2. **Les contrats de sous-traitance (art. 28)** à accepter dans chaque
   console : Supabase, Anthropic, Google (API Gemini), fal (fal.ai, depuis
   le 20/11), Stripe, Expo, Apple.
   - **fal** (découpe des pièces, 20/11) : il reçoit la zone de la photo
     autour de chaque pièce. Accepter son accord de traitement des données
     (DPA), vérifier qu'il n'entraîne aucun modèle sur les requêtes de l'API,
     et, si besoin d'aller plus loin que `X-Fal-Store-IO: 0`, demander la
     rétention nulle (ZDR) à son équipe commerciale. La politique le nomme
     (version 1.6).
   Pour les notifications push (18/11), deux points précis :
   - **Expo** : il est déjà dans la liste pour les mises à jour de l'app (sans
     donnée de compte). Avec le service Push, il reçoit en plus le jeton
     d'appareil et le texte du message (« 3 pièces sont dans ton dressing »,
     parfois le nom d'une pièce). Vérifier que son accord de traitement de
     données (DPA, à accepter depuis le compte Expo) couvre bien Expo Push, et
     pas seulement EAS Update.
   - **Apple** : le service de notifications de l'iPhone (APNs) est couvert par
     les conditions du programme Apple Developer, de toute façon nécessaires
     pour l'App Store et pour la clé APNs. Les lire sous l'angle des données
     (jeton d'appareil, texte du message) et garder une trace de la version
     acceptée. Apple ne reçoit rien d'autre que ce que le message contient.
   La politique les nomme déjà (version 1.5) : c'est le contrat qui manque.
3. **Vérifier chez chaque prestataire ce que la politique promet** :
   aucune réutilisation pour entraîner des modèles, effacement sous 30 jours
   au plus. Points d'attention :
   - l'API Gemini doit tourner sur un compte **payant** : les conditions des
     services gratuits de Google permettent de réutiliser les contenus ;
   - si un prestataire garde les requêtes plus longtemps (surveillance des
     abus, par exemple), demander une conservation réduite ou corriger le
     texte de la politique.
4. **Transferts hors UE (art. 44 et suivants)** : vérifier l'adhésion de
   chaque prestataire américain au cadre de protection des données entre l'UE et les États-Unis
   (dataprivacyframework.gov) ; à défaut, les clauses contractuelles types
   de leur contrat de sous-traitance.
5. **Fiches des magasins** : « Confidentialité de l'app » sur l'App Store et
   « Sécurité des données » sur Google Play, à remplir d'après le registre
   (données liées à la personne, aucun suivi publicitaire).
6. **Relecture juridique** du registre, de l'analyse d'impact, des conditions
   et de la politique.
7. **Nom commercial.** Fait (08/11) : les mentions disent que « Dresskode
   appartient à l'Agence E-commerce Mylan Francois ». Pour protéger le nom
   Dresskode lui-même, il faut un dépôt de marque à l'INPI, après avoir
   vérifié qu'il est libre.
8. **Apple, après la licence.** Décidé (08/11) : Stripe reste le paiement
   jusqu'à la licence Apple. La soumission à l'App Store exigera ensuite le
   paiement Apple, ou l'autorisation externe de l'Union européenne (guideline
   3.1.1) : c'est un prérequis de la sortie iPhone, pas une option.
   Note de préparation pour les crédits : `docs/paiement-apple.md` (10/12).
9. **Apple, le reste.** Liens vers les conditions et la politique dans la fiche
   de l'app ; « Se connecter avec Apple » dès qu'une autre connexion (Google)
   est proposée sur iPhone.
10. **Cases à cocher.** Faites (08/11) : inscription, abonnement et packs, dans
    l'app et sur le site. Seule l'inscription garde la version acceptée (sur
    le compte). Pour garder aussi la case d'un abonnement ou d'un pack avec la
    commande, il faut ajouter le paramètre à la fonction `billing` et la
    redéployer.
    **Crédits (10/12)** : la case d'un pack dit « crédits » (conditions 1.4).
    La loi (art. L221-13 du code de la consommation) demande aussi de
    **confirmer** l'accord exprès et la renonciation à la rétractation sur un
    support durable (l'e-mail de confirmation de la commande) : à vérifier
    dans le reçu Stripe, ou à ajouter.
11. **Domaine propre.** Quand le domaine est acheté : changer `CONDITIONS_URL`
    (`legal.ts`), `APP_URL` (secret Supabase) et l'adresse dans la fiche App
    Store.
12. **Régime de TVA** (franchise en base ou non) : à confirmer, il change la
    mention sur les factures.
13. **Crédits (10/12)** : conditions 1.4 (« Les crédits », date d'effet
    supposée le 15/01/2027, avis `conditions-1.4` prêt en commentaire dans
    `legal.ts`), politique 1.8 (journal des crédits, sans avis), registre §7.
    Reste : `credit_ledger` dans l'export de `compte` ; relecture juridique
    de la perte des crédits à la suppression du compte et de la qualification
    « contenu numérique » des crédits.

## Modifier la politique

Le texte vit dans `mobile/src/data/legal.ts`. Après toute modification :

```bash
node tools/politique.mjs          # régénère ce dossier et web/src/lib/politique.ts
node tools/politique.mjs --check  # vérifie que les copies sont à jour
```

Un changement important demande une nouvelle `POLITIQUE_VERSION` et de
prévenir les personnes dans l'app avant qu'il s'applique (c'est ce que la
politique promet). Un changement de durée se reporte aussi dans `DUREES`,
dans la fonction `menage` et dans le registre.
