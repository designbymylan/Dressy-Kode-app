# Paiement Apple des crédits (note pour plus tard)

Note du 10/12/2026, chantier « crédits unifiés ». Rien n'est construit : Stripe
dans le navigateur reste le paiement jusqu'à la licence Apple (décisions du
07/11 et du 08/11, voir `CLAUDE.md`). Cette note dit ce qu'il faudra faire
avant la soumission à l'App Store. **Tout ce qui est marqué « à revérifier »
dépend des règles d'Apple et de l'Union européenne, qui ont bougé plusieurs
fois depuis 2024 : relire les sources le jour de la soumission.**

## Ce qu'il faut vendre par Apple

- **La règle** : guideline 3.1.1 de l'App Store. Tout ce qui débloque une
  fonction dans l'app (abonnements, « monnaies », contenus) passe par l'achat
  intégré (In-App Purchase), sauf exception régionale (voir l'UE plus bas).
  Nos crédits en font partie : ils débloquent une pièce ou une question à
  Kodi.
- **La même règle dit** : des crédits achetés par In-App Purchase **ne peuvent
  pas expirer**. C'est déjà le cas (conditions 1.4, « Les crédits »). La perte
  des crédits à la suppression du compte n'est pas une expiration, mais la
  formule est à faire valider au moment de la revue.
- **Type de produit** : **consommable** (« Consumable » dans App Store
  Connect) : un achat qui s'épuise et qui se rachète autant de fois qu'on veut.
  Deux produits :

  | Pack | Clé interne (Stripe, inchangée) | Identifiant App Store proposé | Crédits | Prix visé |
  | --- | --- | --- | --- | --- |
  | `petit` | `dressy_places_petit` | `dressy_places_petit` | 10 | 1,99 € |
  | `moyen` | `dressy_places_moyen` | `dressy_places_moyen` | 30 | 4,99 € |

  Reprendre la même clé comme identifiant de produit Apple garde une seule
  correspondance (pack → crédits) côté serveur. Un identifiant de produit
  Apple **ne peut plus servir à autre chose une fois créé**, même supprimé :
  le nom « places » restera, c'est un identifiant interne, jamais montré.
  Les abonnements (Fashion, Sapologue) seront, eux, des abonnements
  auto-renouvelables, dans un groupe d'abonnements : hors de cette note.

- **Restaurer les achats** : la guideline demande un moyen de restaurer les
  achats « restaurables ». **Un consommable ne se restaure pas** chez Apple :
  le bouton « Restaurer » ne le rend pas. Chez nous, ce n'est pas un manque :
  les crédits vivent sur le serveur (`credit_ledger`), attachés au compte, et
  se retrouvent sur tout appareil après connexion. Le bouton « Restaurer » ne
  servira qu'aux abonnements.

## Créditer côté serveur, jamais côté app

Même principe que le webhook Stripe d'aujourd'hui (`stripe-webhook`, motif
`pack`, `stripe_session_id` unique) :

1. L'app achète avec StoreKit 2 et envoie à une fonction Supabase la
   transaction signée (JWS), avec `appAccountToken` = un identifiant de
   l'espace, posé à l'achat, pour relier la transaction au bon compte.
2. La fonction **vérifie la signature** (chaîne de certificats Apple) ou
   relit la transaction par l'**App Store Server API** (« Get Transaction
   Info »), contrôle le produit, l'application (bundle id), l'environnement
   (sandbox ou production), puis écrit une ligne `credit_ledger` (motif
   `pack`, delta 10 ou 30). Il faudra une colonne d'unicité pour l'identifiant
   de transaction Apple (`transactionId`), comme `stripe_session_id`, pour
   qu'une transaction ne crédite qu'une fois : à prévoir dans une migration.
3. L'app « termine » la transaction (`finish()`) **seulement après** la
   réponse du serveur ; une transaction non terminée revient au lancement
   suivant (file `Transaction.updates`) et se recrédite sans doublon grâce à
   l'unicité.
4. **App Store Server Notifications V2** : une adresse de notifications vers
   une fonction sans JWT (comme `stripe-webhook`), signature vérifiée. Pour
   les consommables, deux messages comptent : `REFUND` (Apple a remboursé :
   retirer les crédits encore non dépensés, motif à décider, par exemple
   `geste` négatif, sans jamais passer le solde sous zéro ni retirer une
   pièce) et `CONSUMPTION_REQUEST` (Apple demande, pendant l'examen d'une
   demande de remboursement, si le contenu a été consommé : on peut répondre
   par « Send Consumption Information », seulement si la politique de
   confidentialité le prévoit et avec l'accord demandé par Apple). À
   revérifier dans la documentation au moment de construire.

## Les prix : les paliers d'Apple

Apple ne prend pas n'importe quel prix : on choisit un **point de prix** parmi
sa grille (environ 900 points depuis 2023), dans un pays de référence, et
Apple calcule les autres pays (taxes et change compris), ou on les fixe un par
un. 1,99 € et 4,99 € existent dans la grille de la boutique France : à
confirmer dans App Store Connect. **Ce que touche l'éditeur dépend de la
commission** (voir ci-dessous) : à 15 % ou 26 %, un pack de 1,99 € rapporte
nettement moins que par Stripe, la TVA étant en plus reversée par Apple dans
l'UE. Garder le même prix partout que sur le site est un choix commercial à
faire avant la soumission.

## L'Union européenne (DMA) : à revérifier le jour de la soumission

État lu le 10/12/2026 (annonce d'Apple d'août 2026, en vigueur depuis le
**1er octobre 2026**, à revérifier) :

- **Un seul jeu de conditions dans l'UE.** La « Core Technology Fee » par
  installation est remplacée par une **Core Technology Commission de 5 %**
  sur les ventes numériques des apps distribuées hors de l'App Store ; les
  frais d'acquisition et de « services du store » disparaissent.
- **Commissions sur l'App Store dans l'UE** (taux annoncés) : achat intégré
  Apple **26 %** (15 % pour la plupart des développeurs au programme petites
  entreprises, et pour les abonnements après un an) ; **paiement alternatif
  dans l'app 20 %** (10 % réduit) ; **lien vers le web pour payer 15 %**
  (10 % réduit). Dresskode, petite entreprise, relèverait sans doute des
  taux réduits : à confirmer (programme Small Business, inscription à
  demander).
- **On peut proposer l'achat intégré Apple à côté d'un paiement alternatif**,
  avec des règles de présentation. Le mode de paiement choisi se garde
  **12 mois**.
- **Mineurs** : pour un utilisateur de moins de 18 ans, un paiement
  alternatif ou un lien externe demande un contrôle parental ; sous 13 ans,
  pas de lien externe. Dresskode est ouverte dès 15 ans : **le contrôle
  parental s'appliquerait aux 15 à 17 ans** si l'on choisit le lien ou le
  paiement alternatif. À peser.
- Hors UE (et hors États-Unis, où les liens externes sont permis), la règle
  3.1.1(a) ne permet un lien vers un autre moyen de paiement qu'avec une
  autorisation (entitlement) « StoreKit External Purchase Link ».

**Conclusion provisoire** : l'achat intégré Apple (consommables) est le chemin
le plus simple et valable partout ; le lien vers le paiement Stripe du site
(15 % ou 10 % dans l'UE) est une option à comparer, avec le contrôle
parental des 15 à 17 ans et l'engagement de 12 mois. Décision à prendre par
Mylan au moment de la licence Apple.

## Ce que ça change dans les textes

- **Conditions** : « Souscrire et payer » ne parle que de Stripe ; il faudra
  dire que sur iPhone l'achat passe par Apple, que le remboursement d'un achat
  Apple se demande à Apple (reportaproblem.apple.com), et garder la renonciation
  à la rétractation (art. L221-28, 13°) : Apple affiche ses propres conditions,
  la case de renonciation reste à notre charge dans l'app avant l'achat.
- **Politique de confidentialité** : Apple devient destinataire pour le
  paiement (il l'est déjà pour les notifications) ; données reçues : identifiant
  de transaction, produit, date, pays de la boutique. Nouvelle version et avis.
- **Registre** : §7, nouvelle source de paiement et nouvelle colonne.

## Sources (consultées le 10/12/2026)

- App Review Guidelines, 3.1.1 et 3.1.1(a) :
  https://developer.apple.com/app-store/review/guidelines/
- Apple Newsroom, « Apple announces changes for apps in the European Union »
  (août 2026, effet le 1er octobre 2026) :
  https://www.apple.com/uk/newsroom/2026/08/apple-announces-changes-for-apps-in-the-european-union/
- App Store Server API, « Send Consumption Information » :
  https://developer.apple.com/documentation/appstoreserverapi/send-consumption-information
- App Store Server API (vue d'ensemble) :
  https://developer.apple.com/documentation/appstoreserverapi
- Points de prix (annonce de 2022, étendue à tous les achats en 2023) :
  https://developer.apple.com/news/?id=qzex35ch et
  https://developer.apple.com/news/?id=dbrszv62

À revérifier en priorité : les taux de commission UE, l'éligibilité au
programme petites entreprises, la règle des 12 mois, le contrôle parental des
moins de 18 ans, et le texte exact de 3.1.1 sur l'expiration des crédits.
