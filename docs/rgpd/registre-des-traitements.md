# Registre des traitements de Dresskode

Registre tenu au titre de l'art. 30.1 du RGPD. Version du 10/10/2026, à
revoir à chaque nouvelle fonction qui touche aux données.

**Responsable du traitement** : l'éditeur de Dresskode (identité, adresse et
contact à compléter, voir `README.md`). Pas de délégué à la protection des
données désigné à ce jour.

**Personnes concernées**, pour tous les traitements : les utilisatrices et
utilisateurs de l'app et du site, à partir de 15 ans.

**Mesures de sécurité communes** (art. 32) : hébergement Supabase dans
l'Union européenne (Irlande, `eu-west-1`) ; échanges en HTTPS ; données
chiffrées au repos chez l'hébergeur ; RLS par espace sur chaque table
(seuls les membres d'un espace le lisent) ; fichiers dans des seaux privés,
servis par liens signés qui expirent ; mots de passe hachés par le service
d'authentification ; clés secrètes rangées dans les secrets du serveur,
jamais dans l'app ni dans le code ; jeton revalidé côté serveur par
`getUser()`.

**Prestataires (sous-traitants, art. 28)** :

| Prestataire | Rôle | Lieu de traitement |
| --- | --- | --- |
| Supabase | Base de données, authentification, fichiers, fonctions serveur | Union européenne (Irlande) |
| Anthropic | IA : repérage des pièces sur les photos, réponses et tenues de Kode, recherche du modèle d'une pièce | États-Unis |
| Google (API Gemini) | IA : repérage des pièces sur les photos (depuis le 17/11), dessin de chaque pièce en photo produit après sa découpe (20/11) et « Image propre » ; plus aucun souvenir de Kodi depuis le 13/11 | États-Unis |
| fal (fal.ai, Features & Labels Inc.) | IA : découpe de chaque pièce dans sa photo (SAM 3, un masque par pièce), depuis le 20/11, dès que la clé `FAL_KEY` est posée. Requête non gardée dans l'historique (`X-Fal-Store-IO: 0`), fichiers éventuels effacés après une heure | États-Unis |
| Stripe | Paiement, factures | États-Unis et Union européenne |
| Expo (EAS Update) | Distribution des mises à jour de l'app, sans donnée de compte | États-Unis |
| Expo (Push) et Apple (APNs) | Acheminement des notifications « tes pièces sont prêtes » : jeton d'appareil, titre et texte du message (18/11) | États-Unis |
| Resend (Resend Inc.) | Envoi des e-mails de la liste d'attente du site (bienvenue, puis messages groupés) : l'adresse e-mail seulement, contact du segment « Waitlist Dresskode » (29/11). Domaine d'envoi `mail.dresskode.online`, région d'envoi `eu-west-1` | États-Unis (société), envoi depuis l'Union européenne |

Les transferts vers les États-Unis reposent sur le cadre de protection des
données entre l'UE et les États-Unis quand le prestataire y adhère, sinon
sur les clauses contractuelles types de son contrat (à vérifier, voir
`README.md`).

---

## 1. Compte et authentification

- **Finalité** : créer le compte, se connecter, protéger l'accès.
- **Base** : exécution du contrat (art. 6.1.b).
- **Données** : e-mail, mot de passe haché, identifiants de connexion
  (Apple, Google si utilisés), prénom, nom, pseudo, nom affiché, photo de
  profil (facultatifs). La case « J'ai 15 ans ou plus » conditionne
  l'inscription ; elle n'est pas conservée.
  Gardés comme preuve, dans les métadonnées du compte : la version des
  conditions acceptée et son heure (`conditions`, 08/11), et la date de
  lecture de chaque avis de changement (`avis_lus`, 12/11 : « Compris » sous
  le bandeau de l'accueil, voir `AVIS` dans `mobile/src/data/legal.ts`).
- **Tables et fichiers** : `auth.users`, `profiles`, `spaces`,
  `space_members` ; photo de profil dans le seau `uploads`
  (`<space_id>/avatar-…`).
- **Destinataires** : Supabase.
- **Durée** : tant que le compte existe ; effacement immédiat à la
  suppression (fonction `compte`), sauvegardes de l'hébergeur écrasées
  d'elles-mêmes sous quelques jours.

## 2. Dressing et dessin des pièces

- **Finalité** : découper les pièces dans les photos de vêtements (la pièce
  est la vraie, détourée et mise au format du dressing, pas redessinée) et
  les étiqueter, pour le dressing.
- **Base** : exécution du contrat.
- **Données** : photos confiées (qui peuvent montrer une personne, d'où le
  conseil d'éviter le visage), consigne facultative (« seulement la veste »),
  précisions facultatives sur la pièce (marque, taille, coupe, matière, note),
  pièces détourées, étiquettes (nom, catégorie, couleur, matière, saison,
  prix), ports, signalements « rendu incorrect » (niveau de reprise et
  contrôles de l'image, sans la photo). Depuis le 13/11, l'app réduit la
  photo sur le téléphone avant l'envoi (2048 px, JPEG) et la réécrit sans
  les métadonnées de l'appareil, dont la position (minimisation).
- **Tables et fichiers** : `ai_jobs` (dont le journal de découpe : méthode,
  contrôles, durées, jetons), `ai_images`, `garments`, `garment_reports`,
  `categories` ; seaux `uploads`, `ai-generated`, `garments`.
- **Destinataires** : Supabase ; Google (repérage des pièces sur la photo,
  depuis le 17/11 ; dessin de chaque pièce en photo produit après sa
  découpe, depuis le 20/11 au soir, à partir de la pièce découpée et de la
  photo ; « Image propre » et « rendu incorrect ») ; fal (depuis le 20/11 :
  découpe de chaque pièce, la zone de la photo autour de la pièce est
  envoyée, un masque revient ; rien n'est gardé dans l'historique de fal,
  `X-Fal-Store-IO: 0`). Anthropic ne reçoit plus les photos depuis le 17/11
  (sauf si le secret `SURVEY_PROVIDER=claude` est posé).
- **Durée** : photos confiées, 30 jours après l'envoi ; demandes de dessin
  terminées, 90 jours ; pièces, tant qu'elles restent dans le dressing
  (fonction `menage`, chaque nuit).

## 3. Profil de style, tenues et Kode

- **Finalité** : proposer des tenues à son goût, adaptées à la météo et aux
  occasions ; répondre aux questions posées à Kode.
- **Base** : exécution du contrat.
- **Données** : styles, couleurs aimées et évitées, occasions, tailles de
  vêtements, ville, tranche d'âge ; tenues composées ou portées ;
  conversations avec Kode ; prêts de pièces, avec le prénom de la personne
  à qui l'on prête tel qu'on l'écrit (donnée d'un tiers, gardée au strict
  nécessaire).
- **Tables** : `style_profile`, `settings`, `outfits`, `outfit_items`,
  `kode_messages`, `loans`.
- **Destinataires** : Supabase ; Anthropic, pour chaque question : la liste
  des pièces (type, saison, matière, fiche de la pièce : motif, coupe,
  détails ; la coupe et la note écrites par la personne), le profil de
  style (couleurs évitées comprises), l'agenda des deux semaines à venir,
  les pièces portées ces sept derniers jours (13/11, pour ne pas reproposer
  une tenue récente), les tenues écartées, la météo du jour, les cœurs et
  les cinquante souvenirs les plus récents (traitement 11), et la
  silhouette, la taille, les tailles habituelles et la taille des pièces
  seulement avec l'accord du traitement 4. Jamais le nom, l'e-mail, le
  poids ni les mesures. L'app conseille de ne noter aucune information de
  santé dans les notes de pièces et les questions.
- **Contrôle (13/11)** : la tenue proposée est vérifiée par le code (une
  base, un bas, une paire, couleurs évitées, métal, taille) ; le résultat
  du contrôle, la variante et la question éventuelle de Kodi sont gardés
  dans la réponse (`kode_messages.meta`), avec les conversations.
- **Durée** : profil et tenues, tant que le compte existe ; conversations,
  12 mois, 2 mois une fois archivées.
- **Profilage** : les tenues sont des suggestions ; aucune décision
  automatisée produisant des effets juridiques ou significatifs (art. 22
  non applicable).

## 4. Silhouette

- **Finalité** : choisir des coupes et des longueurs qui vont à la personne.
- **Base** : consentement explicite (art. 9.2.a). Ces données touchent au
  corps et peuvent, recoupées, renseigner sur la santé : elles sont traitées
  comme des données sensibles, par prudence.
- **Données** : taille, silhouette, mesures. Le poids n'est plus demandé ;
  un poids déjà donné s'efface d'un geste (Ma silhouette).
- **Tables** : `silhouettes` ; preuve de l'accord dans `consents` (date,
  version, accordé ou retiré).
- **Destinataires** : Supabase ; Anthropic, la silhouette et la taille
  seulement, avec l'accord.
- **Durée** : jusqu'au retrait de l'accord (effacement immédiat par la
  base) ou la suppression du compte. Les lignes de `consents` servent de
  preuve tant que le compte existe.

## 5. Agenda, planification et voyages

- **Finalité** : préparer les tenues des jours à venir, des rendez-vous et
  des voyages ; faire la valise.
- **Base** : exécution du contrat.
- **Données** : rendez-vous (date, heure, type, importance, lieu,
  contraintes, note libre), jours planifiés, voyages (destination, dates,
  motif, activités). L'app conseille de ne pas noter d'information de santé.
- **Tables** : `events`, `planned_days`, `trips`.
- **Destinataires** : Supabase ; Anthropic (agenda des deux semaines à
  venir, avec la question ou la planification ; pour un voyage, la
  destination, ses dates, son motif et ses activités).
- **Où** : l'app, et le site depuis le 08/12 (Calendrier › Voyages).
- **À noter** : la photo du lieu (Wikimedia Commons) est chargée
  directement par le téléphone ou le navigateur, qui contacte donc
  Wikimedia (adresse IP, sans rien d'autre). À décider : la servir depuis
  nos serveurs, ou le dire dans la politique.
- **Durée** : tant que le compte existe.

## 6. Retours sur les tenues et journal des ports

- **Finalité** : ne plus proposer ce qui ne plaît pas (« Pas pour moi ») ;
  raconter la semaine (bilan du dimanche) et le coût par port.
- **Base** : exécution du contrat.
- **Données** : tenue écartée, raison facultative, pièce visée ; ports par
  jour.
- **Tables** : `outfit_feedback`, `wears`.
- **Destinataires** : Supabase ; Anthropic (les vingt derniers écarts des
  trois derniers mois).
- **Durée** : écarts, 6 mois (effacement chaque nuit par pg_cron) ; ports,
  tant que le compte existe.

## 7. Abonnement et paiement

- **Finalité** : vendre les offres et les achats à l'unité, facturer.
- **Base** : exécution du contrat ; obligation légale pour les factures
  (art. 6.1.c, code de commerce, art. L123-22).
- **Données** : offre, état de l'abonnement, identifiant client chez le
  prestataire, historique des paiements ; depuis le 10/12, le journal des
  crédits (voir ci-dessous). Les coordonnées bancaires ne passent jamais par
  Dresskode.
- **Tables** : `subscriptions`, `billing_customers`, `credit_ledger` (journal
  des crédits, 10/12) ; `place_packs` (packs de places, 31/10) n'est plus
  alimentée depuis les crédits et n'a jamais reçu de ligne en production.
- **Journal des crédits** (`credit_ledger`, migration `credits`, 10/12) : une
  ligne par mouvement, rattachée à l'espace : date, nombre de crédits (positif
  ou négatif), motif (`pack` : pack acheté, avec le pack et l'identifiant de
  la session de paiement Stripe ; `piece` : pièce ajoutée au-delà des places
  de l'offre, avec l'identifiant de la pièce ; `kodi` : question à Kodi au-delà
  des questions incluses, avec l'identifiant de la question ; `geste` : crédits
  offerts par l'éditeur). Ni montant payé, ni contenu de la question. Finalité
  et base inchangées (exécution du contrat : tenir le solde ; preuve en cas de
  réclamation). Lecture par les membres de l'espace, aucune écriture client.
- **Destinataires** : Supabase ; Stripe.
- **Durée** : tant que le compte existe, comme les achats (`place_packs`,
  `subscriptions`) : le journal des crédits est effacé avec l'espace
  (suppression du compte) ; factures, 10 ans chez Stripe. Rien à ajouter à
  `menage`. Les crédits non utilisés sont perdus à la suppression (conditions
  1.4, « Les crédits »).
- **Politique** : version 1.8 (« Ton abonnement et tes crédits », et la durée
  dans « Combien de temps »).
- **À faire** : ajouter `credit_ledger` à l'export de la fonction `compte`
  (droit d'accès et portabilité ; `place_packs` n'y est pas non plus), et
  vérifier que la migration pose bien `on delete cascade` vers `spaces`.

### 7 bis. Compteur et mesure des générations d'image (31/10)

- **Finalité** : compter et plafonner les images dessinées pour le dressing
  (4 offertes à vie, 50 ou 100 par mois selon l'offre), suivre les coûts de
  la bêta (Anthropic et Google séparés), éviter de repayer une image déjà
  dessinée (cache).
- **Base** : intérêt légitime (maîtrise des coûts, art. 6.1.f) ; exécution du
  contrat pour le plafond de l'offre.
- **Données** : identifiant, offre, nombre de générations restantes ; par
  appel : modèle, statut, coût estimé, utilisé le cache ou non. Aucune photo ni
  texte dans le journal. Le cache garde l'image dessinée de la pièce, jamais la
  personne : on ne dessine aucune personne.
- **Tables** : `generation_quota`, `generation_log`, `generation_cache`
  (fermées au client, lues seulement par le compteur affiché).
- **Destinataires** : Supabase ; Google (le dessin, déjà décrit au §2).
- **Durée** : journal, 13 mois ; images en cache, 30 jours (fonction `menage`,
  RPC `purge_generation`) ; le tout part avec le compte.

### 7 quater. Notes des dessins (18/11)

- **Finalité** : mesurer, pendant la bêta, la vitesse, la qualité et le rendu
  des dessins de pièces, pour améliorer le service.
- **Base** : intérêt légitime (art. 6.1.f) ; la note est facultative et
  donnée par un geste.
- **Données** : trois notes de 1 à 5 par pièce dessinée (le temps, la
  qualité, le rendu final). Aucun texte libre, aucune image.
- **Où** : la fiche d'une pièce, dans l'app et, depuis le 08/12, sur le site
  (même table, même donnée).
- **Tables** : `piece_ratings` ; moyennes dans la vue `piece_ratings_summary`
  (fermée au client).
- **Destinataires** : Supabase seulement. Kodi ne les lit pas.
- **Durée** : avec la pièce (effacée avec elle) et avec le compte. Incluses
  dans le téléchargement des données (`compte`, `notes_des_dessins`).

### 7 ter. Mesure de l'usage (12/11)

- **Finalité** : savoir si l'app tient sa promesse, par trois chiffres
  d'ensemble : part des comptes qui portent une première tenue, part qui
  revient le lendemain ou dans la semaine, part qui pose une question à Kodi.
- **Base** : intérêt légitime (améliorer le service, art. 6.1.f).
- **Données** : aucune nouvelle. La vue relit des dates déjà gardées pour
  d'autres finalités (création du compte §1, ajout d'une pièce §2, question à
  Kodi §3, port noté §6) et n'en sort que des comptes et des parts. Ni
  identifiant, ni contenu, ni traceur, ni ouverture de l'app.
- **Table** : vue `usage_funnel` (une seule ligne d'agrégats, fermée au
  client, lue seulement par l'éditeur). Le compte créateur en est écarté.
- **Opposition** (art. 21) : sur demande écrite, l'éditeur inscrit l'espace
  dans `usage_exclus` (identifiant de l'espace et date, fermée au client,
  effacée avec le compte) : il sort du calcul.
  `insert into usage_exclus (space_id) values ('<identifiant>');`
- **Information** : politique de confidentialité, version 1.3, « Des
  chiffres d'ensemble ».
- **Destinataires** : Supabase.
- **Durée** : rien n'est stocké ; les chiffres se recalculent à chaque
  lecture et suivent les durées des données d'origine.

## 8. Rappels et notifications

- **Finalité** : rappeler la tenue du matin, le planning, le bilan du
  dimanche, un rendez-vous ou un soir sans tenue prévue (rappels locaux) ;
  prévenir, app fermée, que Kodi a fini de ranger une photo (push).
- **Base** : consentement (choix « tout », « seulement le planning » ou
  « non », modifiable dans Réglages, plus la fenêtre d'autorisation de
  l'iPhone, qui ne s'ouvre qu'après un « oui »).
- **Données, rappels locaux** : aucune côté serveur. Ils sont programmés par
  le téléphone lui-même (`expo-notifications`, notifications locales).
- **Données, push (18/11)** : le jeton d'appareil du service Expo Push (table
  `push_tokens`, fermée au client : `user_id`, jeton, plateforme, date de
  dernière vue). Le message (« 3 pièces sont dans ton dressing ») ne contient
  ni prénom ni e-mail ; il peut citer le nom d'une pièce, que la personne a
  elle-même validé dans sa fiche. Envoyé par la fonction `notifier`, une seule
  fois par photo, et seulement avec le choix « tout » ou « seulement le
  planning ». Le jeton est retiré avec un « non », à la sortie du compte, quand
  Expo dit que l'app est désinstallée (`DeviceNotRegistered`) et avec le
  compte (cascade).
- **Destinataires** : Expo (service Push) et Apple (APNs), qui acheminent le
  message ; aucun autre.
- **Durée** : le jeton est renouvelé à chaque lancement ; un appareil qu'on
  n'a pas vu depuis 6 mois perd son jeton (`menage`, `purge_push_tokens`).

## 9. Données du jour

- **Finalité** : météo, jours fériés, vacances scolaires, saison, pour des
  tenues adaptées.
- **Base** : exécution du contrat.
- **Données** : la ville du profil, ou la destination d'un voyage. Les
  serveurs de Dresskode interrogent des services publics et ouverts
  (Open-Meteo, MET Norway, data.gouv, Éducation nationale, Géoplateforme,
  Nominatim, Wikipédia, entre autres) avec ce lieu seulement, sans rien qui
  désigne la personne ; réponses mises en cache partagé (`data_cache`).
- **Durée** : cache de quelques heures à quelques jours selon la source.

## 10. Exercice des droits

- **Finalité** : permettre l'accès, la portabilité, la rectification,
  l'effacement et le retrait du consentement.
- **Base** : obligation légale (art. 6.1.c, art. 12 à 22).
- **Données** : export JSON de toutes les données du compte.
- **Fichiers** : seau privé `exports`, lien signé une heure.
- **Destinataires** : la personne elle-même ; Stripe, pour arrêter
  l'abonnement à la suppression.
- **Durée** : exports, 2 jours.

## 11. Sécurité et fonctionnement

- **Finalité** : faire fonctionner le service, détecter les pannes et les
  abus.
- **Base** : intérêt légitime (art. 6.1.f).
- **Données** : journaux techniques de l'hébergeur (erreurs, connexions,
  appels aux fonctions).
- **Destinataires** : Supabase.
- **Durée** : quelques jours, selon la conservation des journaux de
  l'hébergeur.

## 11. Mes choix et mémoire de Kodi

- **Finalité** : garder ce qu'on aime (cœurs, montrés aussi dans la vue
  « Favoris » du dressing depuis le 05/11, sans nouvelle donnée), et
  apprendre de ses choix pour que Kodi propose des tenues plus justes à
  chacun. Les tenues du jour préfèrent très légèrement les pièces au cœur,
  calculées sur le téléphone.
- **Base** : les cœurs, exécution du contrat (favoris). La mémoire de Kodi,
  consentement : accord « gouts » (« Kodi apprend de mes choix »), donné
  ou retiré à tout moment dans Réglages › Mes choix, daté et versionné
  (table `consents`). **Version 2 (13/11)** : l'accord couvre aussi ce que
  la personne dit à Kodi de ses goûts ; un accord en version 1 vaut pour
  les cœurs et les tenues écartées, et Kodi ne retient rien des messages
  tant qu'il n'est pas redonné (vérifié par la fonction `kode`).
- **Données** : pièces et tenues aimées (cœurs) ; souvenirs en phrases
  (« Pièce aimée : … », « Tenue écartée (raison) : … ») créés à partir des
  cœurs et des tenues écartées ; depuis le 13/11, souvenirs « dits »
  (origine `dit`) : deux faits courts au plus par réponse, tirés de ce que
  la personne écrit à Kodi (« n'aime pas le jaune », « tenue sobre en
  semaine »), filtrés par le code (`aRetenir`, `kode/controle.ts`) : rien
  sur la santé, le corps, le poids, les mesures, la religion, les
  opinions, la vie intime ni un proche. Les vecteurs ne sont plus calculés
  (K4, 13/11) : la colonne `embedding` reste vide et sera retirée.
- **Tables** : `likes`, `kodi_faits`, `consents`.
- **Destinataires** : Supabase ; Anthropic, pour chaque question, les
  cinquante souvenirs les plus récents. Plus aucun souvenir ne part chez
  Google.
- **Durée** : cœurs, tant que le compte existe ou jusqu'au retrait ;
  souvenirs, 12 mois (pg_cron `kodi-faits-retention`), et effacés aussitôt
  si l'accord est retiré, si le cœur ou la tenue d'origine disparaît, ou si
  le compte est supprimé.
- **Droits** : voir les souvenirs et les effacer un à un dans Mes choix ;
  les souvenirs figurent dans l'export (fonction `compte`).
- **Profilage** : Kodi adapte ses suggestions aux goûts retenus ; aucune
  décision automatisée produisant des effets juridiques ou significatifs
  (art. 22 non applicable). Les goûts se limitent au vêtement : aucune
  inférence sur la santé, la religion, l'origine ou l'orientation.

## 12. Liste d'attente du site (29/11)

- **Finalité** : prévenir de l'ouverture des places de l'app et envoyer les
  nouvelles de Dresskode aux personnes qui ont laissé leur adresse sur le
  site (prospection par e-mail, art. L34-5 du CPCE).
- **Personnes concernées** : visiteurs du site, sans compte.
- **Base** : consentement (art. 6.1.a), donné en remplissant le formulaire,
  à côté d'une phrase d'information (version `liste-1`) ; preuve : date et
  version gardées avec l'adresse (`consented_at`, `consent_version`).
- **Données** : l'adresse e-mail, le formulaire d'origine (« hero »,
  « final »), le jeton du lien de désinscription, l'identifiant du contact
  chez Resend, les dates d'inscription et d'envoi de la bienvenue. Ni prénom,
  ni compte, ni suivi d'ouverture ou de clic (désactivés sur le domaine).
- **Où** : table `public.waitlist` (fermée au client, migration
  `liste_attente`), fonction `liste-attente` (seule à y écrire).
- **Destinataires** : Resend (contact du segment, envoi des e-mails).
- **Durée** : jusqu'à la désinscription (lien dans chaque e-mail, ou
  « en un clic » depuis la messagerie) ; au plus 3 ans après l'inscription
  (durée recommandée par la CNIL pour les prospects). Le réveil de la nuit
  (pg_cron `liste-attente-menage`, 3 h 53) retire de Resend puis efface.
- **Droits** : désinscription en un clic ; le reste par écrit à l'éditeur.

## Sans compte

Sans compte, tout reste sur le téléphone (stockage local de l'app) : rien
n'est envoyé aux serveurs, aucun traitement par Dresskode. Les photos
choisies attendent sur le téléphone et ne partent qu'à la création du
compte.
