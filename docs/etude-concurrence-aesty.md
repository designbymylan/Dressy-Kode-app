# Étude de concurrence : Aesty (aesty.ai)

Réalisée le 02/12/2026, à partir de sources publiques lues en direct (site, fiche App Store, articles de la fondatrice, trackers de revenus). Les chiffres sont datés et sourcés ; ce qui est une déduction de ma part est marqué **[déduction]**.

## 1. En bref

- **Qui** : Aesty Labs Pte. Ltd. (Singapour, équipe basée à Dubaï), fondée par **Nadia Zueva** (CEO, ingénieure deep learning) et **Andrei Rychkov** (CTO), mari et femme. Soutenue par **Antler**. Pré-seed en cours. App iPhone seulement (Android « en cours »).
- **Promesse** : « ton styliste IA, ta garde-robe et ton planning de tenues ». L'angle d'entrée n'est pas « range ton dressing » mais **« screenshote un look, essaie-le sur toi, vois ce que tu as déjà, achète seulement ce qui manque »**.
- **Traction réelle** : environ **10 000 $ de MRR, 688 abonnés, 68 000 $ de revenu cumulé** (TrustMRR, synchro RevenueCat du 22/09/2026). La fondatrice donne elle-même en août : ~3 400 utilisateurs actifs, ~520 abonnés actifs, et des actifs mensuels qui **baissent** (8 396 en mai, 5 473 en juin, 4 276 en juillet). Le compteur d'abonnés qu'elle publie sur X : 381 (6 février), 574 (27 avril), 551 (3 juillet), puis ~548 : il **plafonne autour de 550 depuis avril**.
- **Ce que ça dit** : un petit succès après environ deux ans, pas un phénomène. La distribution est bien rodée, la rétention est le point faible. À étudier pour son marketing, pas à idolâtrer.

## 2. Pricing

| Offre (US, 24/11/2026) | Prix | Contenu |
|---|---|---|
| Gratuit | 0 | 8 crédits à l'inscription (moins d'un essayage) |
| Pro hebdomadaire | **9,99 $/semaine** | 500 crédits/semaine, scan galerie, analyse des couleurs |
| Pro mensuel | 14,99 $/mois | idem |
| Pro annuel | 49,99 $/an | idem (soit 0,96 $/semaine) |

- **Pas d'essai gratuit** sur l'App Store. Les crédits ne se reportent pas (remis à 500 chaque semaine).
- **Coût en crédits** : essayage virtuel 10 ; retrouver les pièces d'un look avec liens d'achat 5 ; rapprocher un look sauvegardé de son dressing 5 ; nettoyer une photo de pièce 3 ; « tout améliorer » (4 photos) 3. Un échec rend les crédits. **Gratuit** : lire son dressing, composer des tenues, planifier, et le premier scan de la galerie (100 photos au plus, avec Pro).
- **Historique d'essais de prix** visible dans les achats intégrés de l'App Store : hebdo à 6,99 / 7,99 / 9,99 ; mensuel à 14,99 / 19,99 ; annuel à 49,99 / 79,99 ; et même un palier **Max** à 29,99 $/mois et 249,99 $/an. Ils testent beaucoup.
- **Remboursement** : 30 jours sur les achats faits sur leur site si moins de 10 fonctions payantes utilisées ; 14 jours légaux en UE/UK ; l'App Store passe par Apple. Leur site propose des offres différentes de l'App Store (entonnoir web avec quiz de style, `aesty.ai/quiz`).
- **Lecture** :
  - Le **tarif hebdomadaire** est le moteur de cash : 9,99 $ × 52 = **520 $/an** pour qui ne résilie pas. Le mensuel (180 $/an) sert de comparaison, l'annuel à 49,99 $ de prix d'appel. C'est le schéma classique des apps à abonnement hebdo.
  - Les crédits sont généreux sur le papier (50 essayages par semaine) mais **peu utilisés** : leurs utilisateurs d'essayage en font 23 à 32 par mois, soit environ 6 par semaine, donc environ 12 % du quota. **[déduction]** L'offre est rentable parce que presque personne ne consomme son quota.
  - **Prix concurrentiels (US)** : Whering gratuit avec crédits, Acloset gratuit jusqu'à 100 pièces puis 3,99 $/mois, Cladwell 9,99 $/mois ou 79,99 $/an, Stylebook 4,99 $ une fois, Indyx stylistes humains dès 60 $. Aesty est **plus cher que la moyenne du segment** et le justifie par l'essayage et le scan.

## 3. Fonctionnalités

Cinq onglets : **Inspo** (looks à essayer), **Outfits** (calendrier), **Closet**, **Stylist** (chat), **Profile**.

| Fonction | Comment ça marche | Coût |
|---|---|---|
| **Scan de la galerie** (moteur d'acquisition produit) | Selfie pour retrouver les photos de soi ; le téléphone repère les pièces **sur l'appareil** ; seules les photos de tenues trouvées sont envoyées ; les pièces apparaissent une à une, détourées et classées ; 100 photos, une fois par compte | Gratuit avec Pro |
| **Outfit « Shazam »** | Screenshot Instagram, TikTok ou Pinterest, puis pièces identifiées, essayage, ce que j'ai déjà, liens d'achat pour le reste | 5 crédits (pièces), 10 (essayage) |
| **Essayage virtuel** | Avatar fait d'un selfie ; environ une minute | 10 crédits |
| **Suivi par selfie miroir** | Une photo dans le miroir, les pièces sont reconnues et inscrites au calendrier | n/a |
| **Styliste IA (chat)** | Compose des tenues avec ce que tu possèdes ; note ton look de C à S et dit quoi changer | Gratuit pour les tenues |
| **Planning, moodboards** | Semaine glissante, tenues récurrentes, moodboard par glisser-déposer | Gratuit |
| **Analyse des couleurs** | Selfie, 12 saisons, couleurs à porter et à éviter | Pro |
| **Dressing partagé** | Lien pour un ami ou styliste, durée au choix | n/a |
| **Connecteur ChatGPT / Claude** | Serveur MCP (`mcp.aesty.ai/mcp`) : lire son dressing, composer, essayer, planifier depuis le chat ; aussi un agent Telegram (Mira) | n/a |
| Parrainage | Un ami invité, essayages gratuits pour les deux | n/a |

Rythme de livraison : environ **17 versions de la 2.7 (janvier 2026) à la 2.17.1 (18/11/2026)**. Chronologie utile : calendrier et moodboards (juin), chat styliste et dressing partagé (septembre), scan de la galerie et parrainage (novembre), dressing « sur un portant qui se balance » (novembre).

Absent : **coût par port, stylistes humains, Android**. Leur propre tableau comparatif le reconnaît pour le coût par port et les stylistes.

## 4. Comment les vêtements sont rendus, et est-ce que ça marche

### Ce qui est établi
1. **Détourage automatique à l'ajout**, annoncé par la fiche App Store : « fonds supprimés, pièces cadrées proprement », classement automatique par type et couleur.
2. **Deuxième niveau, payant** : « Améliorer » transforme une pièce « en photo produit propre » pour **3 crédits** (ou 3 crédits pour 4 photos avec « tout améliorer »).
3. **Fournisseurs d'IA déclarés** dans leur politique de confidentialité : **OpenAI et Google Gemini** pour l'essayage et le style. TrustMRR liste aussi Anthropic côté serveur. Backend sur Firebase / Google Cloud, hébergement Vercel, RevenueCat pour les abonnements, Amplitude pour la mesure.
4. **Rendu visible** (captures de leur site, donc choisies) : pièces à plat, de face, sur fond beige dégradé, sans ombre marquée, style « photo produit » ; manteaux, jupes, pantalons, chaussures par paire. Cela ressemble à des **détourages nets de photos réelles**, parfois **reconstruites** (les pièces portées sont dessinées dépliées). La version 2.17 ajoute que **couches, ceintures et lunettes deviennent des pièces à part**.

### Ce que j'en déduis **[déduction]**
- Leur chaîne ressemble à la tienne en deux temps : détection/découpe gratuite, puis régénération par un modèle d'image (Gemini ou OpenAI) **déclenchée par l'utilisateur et facturée en crédits** pour contrôler le coût.
- Je ne peux pas dire quel modèle fait le détourage ni vérifier la fidélité aux logos et inscriptions, que je n'ai pas pu tester moi-même.

### Est-ce que ça marche ?
**Partiellement.** Les avis et leurs propres chiffres le disent :
- **Louanges** : l'essayage « ne déforme pas mon corps pour me faire paraître plus mince » (avis d'une femme taille moyenne à forte) ; l'app sait composer des tenues à partir d'un dressing photographié (avis de juillet 2024).
- **Défauts cités** : la couleur de la tenue scannée est mal trouvée (« j'ai dû la corriger à la main à chaque fois ») ; la catégorie aussi parfois ; mauvaise coordination des couleurs ; **plantage à l'envoi de 38 photos** ; première prise en main peu claire (« j'ai mis du temps à voir comment essayer mes propres vêtements »). La fondatrice admet que la détection par selfie miroir est imparfaite avec peu de lumière ou des tenues très superposées.
- **Le vrai problème n'est pas la qualité, c'est l'attente** (article d'août) : entre mai et juillet, **979 personnes ont lancé un essayage en un mois et 141 l'ont vu finir** ; 73 à 86 % partent avant le résultat. Le rendu plante dans seulement 2 à 3 % des cas, mais **un quart de ceux qui commencent atteignent le délai maximal**. Leur conclusion : « un modèle 15 % plus photoréaliste ne déplace rien, retirer quatre secondes déplace tout. »

## 5. Avis des utilisateurs

| Source | Note | Volume |
|---|---|---|
| App Store US | **4,4 / 5** | 73 notes |
| App Store UK (résultat de recherche, non revérifié) | 3,6 / 5 | 17 notes |
| MWM (avis toutes versions) | 3,8 / 5 | 41 avis : 28 × 5 étoiles, **10 × 1 étoile**, presque rien entre les deux |
| Leur site | « 4,8 » | non sourcé, écart avec l'App Store |

Note polarisée : on adore ou on déteste. Les thèmes :
- **Positifs** (essayage 12 mentions, rangement du dressing 10, inspiration du jour 8) : « enfin un planificateur de tenues correct », utile pour préparer une valise, confiance gagnée en voyant qu'on a déjà tout.
- **Négatifs** :
  - « **Ce n'est pas un styliste IA** » : plusieurs avis de mars 2026 disent que l'app n'est qu'un essayage visuel. La réponse de l'éditeur reconnaît que la fonction n'est pas assez visible, puis le chat styliste est sorti en septembre.
  - **Facturation** : un avis 1 étoile, payé puis compte inaccessible, support lent, remboursement Apple refusé ; un autre « déconnecté après paiement ». **Pas d'essai gratuit** noté aussi.
  - Bugs d'envoi de photos, interface confuse au début.
- Rien trouvé sur Reddit, Trustpilot ni Google Play (l'app n'existe pas sur Android). Product Hunt : produit « Shazam for outfits », lancé en juin 2025, 424 abonnés ; les pages n'étaient pas lisibles en direct.

## 6. Pourquoi ça marche : distribution et marketing

Ce n'est **pas** Instagram ni TikTok. Leurs comptes de marque sont minuscules : **Instagram @aestyapp 1 942 abonnés (329 publications)** ; **TikTok @aesty_app 275 abonnés, 243 vidéos, 14 300 « j'aime » au total**. La traction vient d'ailleurs :

1. **La fondatrice, en public sur X** (@nestymee, **9 138 abonnés**, ~9 000 posts) : un message presque quotidien « jour N de la construction d'Aesty » avec le compteur d'abonnés (« 551/600 »), les échecs et les essais. Un tweet écrit en 3 minutes (« Un styliste coûte 200 $ l'heure. J'en ai fait un qui vit dans ton téléphone pour 15 $ par mois et connaît chaque pièce que tu possèdes ») a fait **250 000 impressions et plus de 40 abonnements en une nuit**. Sa leçon : « la clarté convertit, pas l'astuce ».
2. **Petits outils viraux hors app**, branchés sur l'app :
   - `covers.aesty.ai` : ton profil X en couverture de magazine, **15 000 couvertures et 200 000 impressions en 3 jours**, avec une hausse d'inscriptions (décembre 2025) ;
   - `date.aesty.ai` : « ton âme sœur parmi tes abonnés X », pour la Saint-Valentin, qui propose ensuite des tenues ;
   - `creators.aesty.ai` : un générateur de créateurs IA pour publicités (5 $ minimum), né d'un outil interne.
   Principe qu'elle énonce : un hook égoïste, une boucle de partage, une échéance, un pont naturel vers le produit.
3. **Publicités 100 % IA** depuis novembre 2025 (influenceurs IA, pas de créateurs humains), **Meta puis TikTok Ads** (bascule en juillet 2026), entonnoir web avec quiz de style puis paiement sur leur site (Stripe). Elle a cherché longtemps la cause d'une baisse des pubs pour finalement trouver **un bug dans son entonnoir web** (jour 150).
4. **SEO et GEO à grande échelle** : pages `/compare/<app>-vs-aesty` (Whering, Acloset, Fits, Cladwell, Indyx, Style DNA, Stylebook, Alta Daily), `/best-ai-stylist-apps`, guides (« digitaliser son dressing », « Pinterest depuis son propre dressing », idées de tenues de Noël et Saint-Valentin), pages par saison de couleur, documentation publique, et le **connecteur MCP** qui les place dans ChatGPT et Claude. Début décembre 2026, elle écrit qu'elle passe « all in » sur le SEO/GEO et sur les vidéos de fondatrice pour Instagram (aveu implicite : les pubs payantes ne suffisent plus).
5. **Articles Medium** de la fondatrice (comparatif « 7 meilleures apps » où Aesty se classe lui-même, retour d'expérience de l'essayage, outil de pubs). Contenu de crédibilité plus que d'acquisition.
6. **Antler** (accélérateur) et une communauté de fondateurs sur X ; TrustMRR affiche publiquement leurs revenus (et le référencement qui en découle).

Leçons produit chiffrées de la fondatrice : **l'affiliation tue les produits jeunes** (commissions de 3 à 8 %, conversion sous 1 %, 25 à 35 % de départs en envoyant l'utilisateur hors de l'app) ; essayage = fonction de **rétention, pas de conversion** (en moyenne 34 essayages par utilisateur en trois mois, contre ~4 ajouts de pièces) ; et « la garde-robe est la vraie donnée : on ne peut ni l'acheter ni la copier ».

## 7. Faiblesses d'Aesty (là où tu peux gagner)

1. **iPhone seulement**, sans web.
2. **Prix et paywall durs** : pas d'essai, 8 crédits (moins d'un essayage), tarif hebdo à 9,99 $, avis sur la facturation.
3. **Fiabilité** : plantages à l'envoi de photos, essayage lent (≈ 1 minute), comptes bloqués après paiement.
4. **Promesse floue** : plusieurs avis « pas un styliste », alors que le styliste n'est arrivé qu'en septembre.
5. **Données** : les photos du corps vont chez OpenAI et Google ; des identifiants sont partagés avec Meta, Pinterest, TikTok et Amplitude ; mesures du corps et couleur de peau dans le quiz. C'est exploitable pour un positionnement européen.
6. **Pas de coût par port ni de suivi chiffré** de ce qu'on porte (leur propre tableau l'admet).
7. **Rétention** : actifs mensuels divisés par deux en trois mois, abonnés qui plafonnent.

## 8. Dresskode face à Aesty

| | Aesty | Dresskode |
|---|---|---|
| Plateforme | iPhone | iPhone + web |
| Entrée | screenshot ou scan de la galerie | photo (rafale jusqu'à 10) |
| Rendu de la pièce | détourage gratuit, « photo produit » payante (3 crédits) | découpe SAM 3 puis dessin « catalogue » **offert**, fidèle aux logos |
| Essayage sur avatar | oui (10 crédits, ~1 min) | non |
| Styliste | chat, note C à S | Kodi, contrôlé par le code (couleurs, météo, pièces réelles), réponse sous 15 s |
| Données du jour | non mises en avant | météo, jours fériés, vacances, tendances |
| Planification | calendrier, moodboards | planning, voyages, valise, rappels |
| Données perso | corps et teint demandés ; pubs et IA tiers | silhouette seulement avec accord, aucun traceur, effacement 30 jours |
| Prix | 49,99 $/an ou 9,99 $/semaine | 75 €/an ou 8,99 €/mois (Fashion), 159 €/an (Sapologue) |
| Essai | aucun, 8 crédits | Découverte gratuite (15 pièces, 4 générations) |

## 9. Recommandations, par ordre de valeur

**À prendre**
1. **Le « Shazam de tenues » sans essayage** : screenshot d'un look, puis pièces repérées, puis « ce que j'ai déjà » (rapprochement avec le dressing) et « ce qui manque » en type de pièce. On a déjà le repérage ; il manque le rapprochement. C'est le crochet le plus clair d'Aesty, pour un coût marginal faible et sans l'attente d'une minute.
2. **Un scan de la galerie sur l'appareil**, avec selfie : leur meilleure idée de produit, qui supprime le frein n°1 des apps de garde-robe (« photographier ses 80 pièces »). Gros chantier : il demande l'accès à la bibliothèque photo et au moins une dépendance (`expo-media-library` ou équivalent), donc **ta décision avant tout code**.
3. **Des mini-outils viraux hors app** (un par saison : rentrée, Noël, Saint-Valentin) qui mènent vers Dresskode, faits en quelques jours, avec boucle de partage. Leur meilleur ratio coût/résultat.
4. **Du SEO francophone en pages de comparaison** (« Whering vs Acloset vs Dresskode », « application garde-robe », « idées de tenues pluie / mariage »). Ils le font en anglais ; le français est moins disputé. Le site Next.js existe déjà.
5. **Une phrase d'accroche aussi nette** que « un styliste à 200 $/h, le tien pour 15 $/mois », à tester sur X et en pub.
6. **Le build in public sur X** avec compteur chiffré, à condition de tenir le rythme (quotidien chez elle).

**À ne pas copier**
- **L'essayage sur avatar** : sur leurs chiffres, 15 % des essais vont au bout, la fonction coûte cher en calcul, et elle ne fait pas revenir ceux qui ne paient pas. À reporter tant que tes fonctions de base ne convertissent pas.
- **L'abonnement hebdomadaire sans essai** : il rapporte, mais il explique les avis 1 étoile sur la facturation. Ta Découverte est une meilleure promesse. Si tu veux tester l'hebdo, que ce soit en test A/B après Apple In-App Purchase, pas avant.
- **L'affiliation** comme source de revenus (3 à 8 % de commission, moins de 1 % de conversion).

**Ce qui te protège déjà**
- La **fidélité du rendu** (logos et inscriptions reproduits) et le **dessin offert** à chaque pièce : chez eux, c'est payant et optionnel.
- Ton **angle « Kodi » vérifié par le code** contre un chat qui a reçu des avis « pas un vrai styliste ».
- Le **RGPD sans traceurs** comme argument face à une app qui partage des identifiants avec quatre régies et envoie des photos du corps à deux fournisseurs d'IA.

**Deux alertes honnêtes**
- Ton **annuel à 75 €** est **plus de 50 % plus cher** que leur annuel à 49,99 $ (avant même le taux de change), pour une limite de 50 pièces, quand le leur est limité par des crédits que presque personne n'épuise. Ce n'est pas forcément faux (ta valeur est ailleurs), mais à mesurer avant de communiquer sur le prix.
- Le coût **~0,045 $ par pièce dessinée et offerte** est un pari : à 4 276 actifs il reste faible, mais si une campagne virale amène 15 000 inscrits qui chargent 15 pièces, cela fait environ **10 000 $**. Garde `DESSIN_PAR_DEFAUT` et un plafond par compte en tête avant une campagne.

## 10. Limites de cette étude

- **Instagram et TikTok** : j'ai les comptes (abonnés, volume), pas le détail de chaque publication, ni leurs vues, ni les commentaires. Le compte Instagram personnel de la fondatrice n'est pas indiqué sur ses pages ; je n'ai trouvé que celui de la marque.
- **X** : le contenu n'est lisible qu'en connexion ; j'ai pu lire sa bio et des extraits de ses posts via la recherche, pas son fil complet.
- **Product Hunt, Crunchbase et Medium (pages web)** : bloqués ; j'ai lu ses articles par leur flux RSS.
- **Revenus** : TrustMRR est synchronisé jusqu'au 22/09/2026 et peut s'écarter de la réalité ; téléchargements : « 60 000+ » (site d'Aesty) contre « 25 000+ » (estimation MWM). Prends l'ordre de grandeur.
- Je n'ai **pas installé ni utilisé l'app** : la qualité du rendu est jugée sur leurs captures et sur les avis.

## Sources

- [Site Aesty](https://www.aesty.ai/), [tarifs](https://www.aesty.ai/pricing), [FAQ](https://www.aesty.ai/faq), [docs](https://www.aesty.ai/docs), [fondateurs](https://www.aesty.ai/founders), [guide « digitaliser son dressing »](https://www.aesty.ai/guides/digitize-your-wardrobe), [comparatif des apps](https://www.aesty.ai/best-ai-stylist-apps), [remboursement](https://www.aesty.ai/money-back-policy), [confidentialité](https://www.aesty.ai/privacy)
- [Fiche App Store](https://apps.apple.com/us/app/aesty-ai-stylist-planner/id6502579395)
- [TrustMRR](https://trustmrr.com/startup/aesty), [MWM](https://mwm.ai/apps/aesty-ai-outfit-maker/6502579395)
- [Osome, histoire d'Aesty](https://osome.com/sg/customer-stories/aesty/)
- Articles Medium de la fondatrice : [essayage et rétention](https://medium.com/@zueva.nn/virtual-try-on-isnt-a-shopping-tool-9-324-try-ons-say-it-s-a-daily-habit-c41cc37c61df), [tous ses articles](https://medium.com/@zueva.nn) (moment viral, Outfit Shazam, Saint-Valentin, couvertures X, outil de pubs), [affiliation](https://medium.com/@zueva.nn/affiliate-kills-early-products-8bf4440723ce), [« je pensais que le plus dur serait la technique »](https://medium.com/@zueva.nn/i-thought-the-hardest-part-would-be-tech-f6c5c2c569e7)
- [X @nestymee](https://x.com/nestymee), [Instagram @aestyapp](https://www.instagram.com/aestyapp/), [TikTok @aesty_app](https://www.tiktok.com/@aesty_app)
