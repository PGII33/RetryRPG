# Retry RPG

**Retry RPG** est un RPG textuel incrémental et roguelite jouable directement dans un navigateur moderne, sans service externe. Une génération commence à **16 ans** et chaque activité principale fait avancer l'âge d'une année exactement (à l'exception des actions instantanées comme la forge ou les préparations alchimiques à base d'ingrédients). La progression est sauvegardée automatiquement dans `localStorage` sous la clé `retry-rpg-save-v2`.

---

## Créer une génération

Le nom, la classe et le métier sont choisis à la naissance. Si le nom est laissé vide, un prénom est tiré aléatoirement. Les classes et métiers déjà découverts par la lignée sont proposés dès le départ des générations suivantes.

Les héritages augmentent les statistiques initiales ou accélèrent l'apprentissage, mais les niveaux de maîtrise actifs repartent à zéro à chaque naissance.

* **Statistiques principales** : Force, Magie, Agilité, Constitution, Savoir et Chance. Elles déterminent les dégâts, la défense, le mana, la régénération et les résistances.
* **Rangs de maîtrise** : *Débutant*, *Apprenti*, *Initié*, *Adepte*, *Confirmé*, *Expert*, *Maître* et *Légende*.

---

## Classes

### Classes de base
| Classe | Statistique principale | Condition de découverte |
| :--- | :--- | :--- |
| **Sans classe** | Aucune | Toujours disponible |
| **Guerrier** | Force | Atteindre **6 Force** |
| **Gardien** | Constitution | Atteindre **6 Constitution** |
| **Mage** | Magie | Atteindre **6 Magie** |
| **Savant** | Savoir | Atteindre **6 Savoir** |
| **Rôdeur** | Agilité | Atteindre **6 Agilité** |
| **Fortuneur** | Chance | Atteindre **6 Chance** (active) |

### Classes cachées (évolutions)
Une classe de base choisie peut évoluer pendant la run vers une classe cachée débloquée tout en conservant les attaques de sa classe parente. Les classes cachées découvertes sont conservées pour les générations suivantes, et certaines octroient une arme de départ adaptée.

| Classe | Branche | Condition de découverte |
| :--- | :--- | :--- |
| **Chevalier** | Guerrier | Guerrier + **20 XP d'épées** |
| **Lancier** | Guerrier | Guerrier + **20 XP de lances** |
| **Marteleur** | Guerrier | Guerrier + **20 XP de masses et marteaux** |
| **Hacheur** | Guerrier | Guerrier + **20 XP de haches** |
| **Berserker Sanguinaire** | Guerrier | Guerrier + utiliser un **Calice de sang** (*Crypte maudite*) |
| **Tueur de Dragons** | Guerrier | Guerrier + utiliser une **Écaille draconique** (*Antre du Dragon*) |
| **Colosse** | Gardien | Gardien + **20 XP de mains nues** |
| **Citadelle** | Gardien | Gardien + utiliser un **Noyau de golem** (*Mines profondes*, *Caverne tellurique*) |
| **Moine** | Gardien | Gardien + rang **Initié** (20 XP) en *Concentration du mana* |
| **Mage de feu** | Mage | Mage + **20 XP d'affinité du feu** |
| **Mage de glace** | Mage | Mage + **20 XP d'affinité de la glace** |
| **Mage de vent** | Mage | Mage + **20 XP d'affinité du vent** |
| **Mage de terre** | Mage | Mage + **20 XP d'affinité de la terre** |
| **Sorcier des Ténèbres** | Mage | Mage + **20 XP d'affinité des ténèbres** |
| **Chronomancien** | Mage | Mage + utiliser un **Sablier d'éternité** (*Tour des arcanes*) |
| **Évocateur** | Mage | Mage + **20 XP de catalyseurs** |
| **Arcaniste primordial** | Mage | Mage + utiliser un **Cœur primordial** (*Donjon des origines*) |
| **Archiviste** | Savant | Savant + rang **Initié** (20 XP) sur une lecture d'archive (*Expansion de mana*, *Cœur de mana*, *Résonance arcanique* ou *Maîtrise du temps*) |
| **Stratège** | Savant | Savant + remporter un combat avec au moins **2 alliés actifs** (mercenaires ou élémentaires, hors joueur) |
| **Ingénieur** | Savant | Savant + avoir récolté **15 matériaux** durant la vie |
| **Archer** | Rôdeur | Rôdeur + **20 XP d'arcs et arbalètes** |
| **Voleur** | Rôdeur | Rôdeur + **20 XP de dagues** |
| **Chasseur de reliques** | Rôdeur | Rôdeur + **5 zones découvertes** et **8 objets trouvés** |
| **Maître des Venins** | Rôdeur | Rôdeur + rang **Apprenti** en *Maîtrise du poison* |
| **Plein aux as** | Fortuneur | Fortuneur + **500 po dépensées ou perdues** en une vie |
| **Prodige du destin** | Fortuneur | Fortuneur + vaincre un ennemi dans les **Catacombes oubliées** |
| **Oracle de la Fortune** | Fortuneur | Fortuneur + lancer une **Pièce du Destin** (Pile) |
| **Arlequin du Chaos** | Fortuneur | Fortuneur + lancer une **Pièce du Destin** (Face) |

---

## Métiers

Les métiers sont accessibles une fois débloqués et ne possèdent pas d'évolutions. Chaque métier débloque des actions de travail spécifiques ainsi que des bonus de croissance et d'espérance de vie héritables.

| Métier | Statistique | Condition de découverte | Spécificités de travail |
| :--- | :--- | :--- | :--- |
| **Sans métier** | Aucune | Toujours disponible | Travail simple à faible rendement |
| **Fermier** | Constitution | Effectuer **10 travaux** | Production de pain régénérant les PV (+20 PV) |
| **Marchand** | Chance | Gagner **200 or** avec la lignée | Négoce de marchandises, renouvellement du stock du commerce (en 1 an) et bonus à la revente (+10 %) |
| **Parieur** | Chance | Effectuer **20 explorations** | Petites combines ou paris risqués à gains et XP multipliés |
| **Érudit** | Savoir | Effectuer **10 études** | Lectures d'archives arcaniques (*Expansion de mana*, *Cœur de mana*, *Résonance arcanique*, *Maîtrise du temps*) |
| **Forgeron** | Force | Trouver **15 matériaux** | Prospection de matériaux et amélioration permanente et instantanée par objet d'équipement (+10 % de bonus par niveau, héritée entre les vies, contre matériaux et or, sans limite de niveau) |
| **Alchimiste** | Savoir | Trouver **15 ingrédients** | Récolte d'ingrédients, remèdes (en 1 an contre 25 po ou instantanément contre 1 ingrédient) et élixirs avancés instantanés |

---

## Interface

Toute la partie tient sur un écran : les actions les plus fréquentes se jouent en un clic, sans changer de page.

* **Barre du haut** : âge, PV, mana, or, classe et métier, maladie en cours (un clic la soigne) et menus.
* **Statistiques et répétition** : cliquer sur une statistique surligne les actions qui la font monter. **×1**, **×5**, **×10** et **Max** répètent les actions et explorations ; la répétition s'arrête avant l'âge mortel et dès qu'une maladie apparaît ou s'aggrave.
* **Plateau** : *Études*, *Entraînement*, *Travail*, *Repos* et *Zones* côte à côte, puis le *Sac*, le *Marché* et les *Quêtes*. Une colonne trop pleine affine ses tuiles puis range le surplus dans **Tout voir**, où une étoile garde un favori sur le plateau.
* **Colonne de droite** : le *Groupe* (alliés, rôle, coût du prochain combat) et les dernières lignes du *Journal*. Les menus s'y ouvrent sans masquer le plateau : *Équipement* (comparaison par emplacement), *Perso*, *Journal*, *Codex*, *Duo*, *Lignée*, *Aide* et *Partie*.
* **Journal** : relit la vie en cours et les vies passées, par catégorie ou par mot.
* **Codex** : fiches des monstres rencontrés, des objets obtenus, des alliés, zones, attaques, classes, métiers et altérations connus. Les ennemis et ressources d'une zone restent masqués tant qu'ils n'ont pas été rencontrés. Il est conservé d'une vie à l'autre et indique combien il reste à découvrir.
* **Clavier** : la lettre d'une tuile la joue, un chiffre combat dans la zone, Maj + chiffre l'explore, Espace refait la dernière action et Échap ferme un panneau.
* **Sauvegarde** : **Exporter** et **Importer** permettent de transférer une partie sous forme de fichier JSON. Une confirmation est demandée avant de remplacer une partie existante.

---

## Actions et activités

Toutes les activités sont visibles en même temps sur le plateau, par famille :

* **Études** :
  * *Études générales* (tous) : augmente Savoir et Magie.
  * *Étude sur le mana* (Mage, Savant et évolutions) : augmente Magie et Savoir.
  * *Études élémentaires* (Mage et évolutions) : augmente Magie et développe l'affinité choisie (Feu, Glace, Vent, Terre, Ténèbres) avec un gain accru pour l'élément de spécialisation.
* **Entraînement** :
  * *Développement physique* : augmente Force, Agilité et Constitution.
  * *Techniques de combat par arme* : Mains nues est toujours disponible sans arme requise (notamment utilisée par *Coup de poing*). Les autres types d'armes sont accessibles à toutes les classes à condition de posséder une arme du type visé et de remplir ses prérequis statistiques pour l'équiper (les évolutions de classe spécialisées restent liées à leur classe d'origine).
  * *Concentration de mana* (Mage et évolutions) : technique magique augmentant durablement la régénération et l'efficacité du mana.
* **Travail** : rapporte de l'or selon le métier et sa maîtrise, et donne accès aux actions spécialisées du métier choisi. **Max** enchaîne les actions instantanées (cuisine, élixirs, lectures d'archives, améliorations de forge) jusqu'à épuisement des ressources.
  * *Fermier* : cultive les champs (farine, sucre) ou s'occupe des bêtes (œufs, lait) pendant un an, puis cuisine instantanément. Pain et omelette sont disponibles d'emblée ; les crêpes demandent le rang Apprenti, le gâteau le rang Initié et le festin, qui augmente la Constitution pour le reste de la vie, le rang Adepte.
* **Repos** : restaure PV et mana, avec une chance de guérir une maladie active. Une année de soins réussis écarte tout risque d'aggravation, de décès par maladie ou de nouvelle contagion.

---

## Zones, combat et économie

* **21 zones progressives** : de la *Forêt ancienne* (difficulté 1) jusqu'au *Panthéon de l'éternité* (difficulté 15), incluant l'*Antre du Dragon* (difficulté 8), avec prérequis de statistiques ou d'affinités élémentaires.
* **Exploration vs Combat** : explorer une zone permet de la découvrir et de récolter des ressources ; les combats se lancent directement depuis la colonne **Zones**.
* **Embuscades** : une exploration peut rater (de 5 à 35 % selon la difficulté de la zone, moins avec de l'Agilité, chance affichée sous **Explorer**). Elle ne rapporte alors rien et déclenche un combat ordinaire où l'adversaire frappe le premier. Des mercenaires que l'on ne peut pas payer restent à l'écart.
* **Objets en combat** : à son tour, le personnage peut utiliser un consommable du sac, ce qui prend son tour.
* **Combat au tour par tour** : file d'attente ordonnée par vitesse gérant plusieurs alliés et ennemis, jouable en mode **Manuel** ou **Automatique** par unité, avec **4 emplacements d'attaques** personnalisables dans *Perso* (par glisser-déposer ou sélection). Le bandeau du tour montre qui a agi, sur qui et avec quel effet, chaque attaque annonce ses dégâts attendus, et **Tout en auto** joue le combat jusqu'au bout. Un combat compte pour **une seule année** quelle que soit sa durée en tours. Le mode automatique compare les dégâts utiles, les altérations encore absentes et le coût de chaque attaque, et protège l'équipe blessée s'il le peut. Il n'utilise plus les attaques coûtant des années lorsque le personnage approche de l'âge mortel.
* **Techniques, passifs et altérations d'état** : les attaques liées à une arme exigent que celle-ci soit équipée, à l'exception des attaques à *Mains nues* (dont *Coup de poing*), toujours utilisables et qui font progresser leur maîtrise dédiée. Les techniques gagnent en puissance (+25 % par rang) et précision (+1 % par rang) avec la maîtrise associée, et affichent leurs bonus de scaling (*Défense*, *Savoir*, rangs cumulés d'*Archives* et amplification sous *Protection*). Certaines évolutions apportent des passifs propres : **+10 résistance contondante** (*Colosse*), **riposte d'épines** amplifiée sous *Protection* (*Citadelle*), **-25 %** sur les coûts en or des mercenaires, en mana des invocations élémentaires et en mana des techniques alliées (*Stratège*), et **+30 %** de PV, Défense et puissance pour les élémentaires invoqués (*Évocateur*). Les combats gèrent huit altérations d'état (*Brûlure*, *Poison* de niveau 1 à 7, *Ralentissement*, *Étourdissement*, *Défense réduite*, *Aveuglement*, *Déséquilibre* et *Protection*). Le *Déséquilibre*, propre au Vent, rend la cible plus facile à toucher (+20 précision) et à frapper en critique (+25 %).
* **Alliés et invocations** : jusqu'à **3 mercenaires** non engagés sont proposés dans le *Groupe* avec un renouvellement tous les **10 ans** (contrat initial puis solde par combat). Les **élémentaires** se lient contre du mana dès le rang *Apprenti* dans l'affinité correspondante et consomment du mana à chaque invocation en combat ; chacune de leurs attaques fait progresser cette affinité. Leur poing élémentaire ne coûte pas de mana ; ils apprennent le sort du mage de leur élément à *Initié*, puis deux attaques que le joueur ne peut pas obtenir, à *Adepte* et à *Maître*.
* **Commerce et équipement** : le stock marchand se renouvelle tous les **5 ans** (4 objets de base + 1 par zone découverte), ou à la demande d'un *Marchand* contre un an (sauf l'année précédant un renouvellement gratuit). L'équipement couvre **9 emplacements** soumis à des prérequis statistiques, et les améliorations de forge (`+1`, `+2`, …) s'appliquent durablement à l'objet à travers toutes les générations.

---

## Jeu à deux

Le menu **Duo** relie deux joueurs en WebRTC, sans serveur, par échange d'un code d'offre et d'un code de réponse. L'hôte propose un combat et l'invité doit l'accepter. Un personnage qui tombe **meurt**. Une connexion perdue annule le combat.

* **Chasse au boss (2J)** : un seul gros ennemi, dont les PV, la puissance et la défense suivent le nombre de joueurs. Chacun vient avec ses alliés sélectionnés et paie leur solde. Le boss enchaîne attaques de zone et frappes lourdes ; ses attaques à cible unique visent les alliés tant qu'il en reste, mais une attaque de zone peut tuer un joueur, même si le boss tombe ensuite. Chaque survivant d'une victoire reçoit un trophée exclusif, de l'or et de l'XP de classe.

| Boss | Difficulté | Trophée | Or |
| :--- | :--- | :--- | :--- |
| Colosse de givre | 8 | Cœur du colosse | 150 po |
| Hydre des tempêtes | 10 | Croc de l'hydre | 250 po |
| Dévoreur abyssal | 12 | Manteau abyssal | 400 po |
| Titan des origines | 15 | Couronne du titan | 700 po |

* **Duel à mort (1V1)** : les deux personnages s'affrontent seuls. Le vainqueur prend l'or et tout le sac du perdant. Les attaques coûtant de l'or ou des années n'en coûtent pas en duel. Après 50 tours, personne ne meurt.

---

## Quêtes

Trois quêtes sont proposées à la naissance puis tous les **3 ans**, et jusqu'à **4** peuvent être suivies à la fois. Elles ne visent que des zones accessibles et rapportent de l'or, un objet ou les deux, selon la difficulté.

* **Chasse** : vaincre un monstre donné. **Exploration** : explorer plusieurs fois une zone. Toutes deux ont une limite d'âge.
* **Livraison** : remettre des objets du sac, sans limite de temps.

Une quête abandonnée redevient disponible jusqu'au prochain renouvellement. Les quêtes sont perdues à la mort.

---

## Héritage et fin de vie

* **Bilan de fin de vie** : à la mort du personnage (vieillissement, maladie critique, combat ou abandon), un écran récapitulatif présente la cause du décès, les statistiques finales, la progression de classe et de métier, les zones découvertes, les **nouveautés** de cette vie (premières fois et niveaux jamais atteints) et les gains d'héritage avant de créer la génération suivante.

Chaque maîtrise d'arme, affinité élémentaire, classe, métier et technique conserve le **meilleur rang atteint** au cours des vies passées. Chaque niveau historique au-dessus de *Débutant* dans une classe, un métier ou *Maîtrise du temps* ajoute **+0,5 an d'espérance de vie**. Les armes, les affinités et la *Maîtrise du poison* débutent chaque nouvelle vie **3 rangs** sous leur meilleur rang.

Une mort (vieillissement, maladie ou combat) clôt la génération et archive le personnage dans l'historique. Le bouton **Terminer sa vie** (menu *Partie*) permet, après confirmation, de mettre fin volontairement à la génération en cours pour en démarrer une nouvelle ; cette vie compte alors comme une mort et comme une vie abandonnée.

---

## Lancer le jeu en local

Le navigateur charge `app.js` en tant que module ES (`type="module"`), un serveur HTTP local est donc nécessaire :

```bash
python3 -m http.server 8080
```

Ouvrir ensuite [http://localhost:8080](http://localhost:8080).

Avec Nix (flakes activés), sans rien installer :

```bash
nix run                 # sert le jeu sur le port 8080 (PORT=... pour en changer)
nix run .#test          # lance les tests Playwright
nix develop             # shell avec Node, Python et les navigateurs Playwright
```

---

## Tests et déploiement

Installer les dépendances et lancer la suite de tests Playwright :

```bash
npm install
npx playwright install chromium
npm test                    # Suite complète
npm run test:architecture   # Règles d'architecture seules (quelques secondes)
```

Le workflow `.github/workflows/pages.yml` exécute les tests sur chaque *pull request* et chaque *push* sur `main`, puis déploie automatiquement le site sur **GitHub Pages** (`Pages > Build and deployment > Source : GitHub Actions`). Tous les chemins d'importation et d'assets sont relatifs pour fonctionner sous un sous-chemin `/<nom-du-projet>/`.

---

## Organisation du code

Le code est découpé en couches ; une couche n'importe jamais celle du dessus (règles détaillées dans [AGENTS.md](AGENTS.md)).

```text
├── AGENTS.md                   # Guide d'architecture, conventions et règles métier
├── index.html                  # Structure des écrans, fenêtre de confirmation et zone de notifications
├── styles.css                  # Feuille de styles globale, organisée par sections
├── app.js                      # Démarrage et correspondance entre boutons `data-*` et actions
├── package.json                # Dépendances et scripts
├── playwright.config.js        # Configuration des tests navigateur
├── docs/agents/                # Configuration des agents (tickets, labels, documentation)
├── src/
│   │  # 1. Données et services de base
│   ├── game-data.js            # Catalogue statique (classes, métiers, objets, attaques, zones, alliés)
│   ├── status-config.js        # Configuration des altérations d'état
│   ├── catalog.js              # Recherche par identifiant dans les catalogues et décompte des reliques
│   ├── format.js               # Formatage des nombres, de l'or, des bonus et échappement HTML
│   ├── feedback.js             # Notifications empilées et fenêtre de confirmation
│   ├── render.js               # Pont permettant à la logique de demander un rendu
│   ├── storage.js              # Persistance localStorage, export et lecture des fichiers importés
│   ├── quest-rules.js          # Fiches de quêtes : validation et libellés
│   ├── stock.js                # Tirage et normalisation des stocks du commerce et des mercenaires
│   │  # 2. État et règles
│   ├── progression.js          # Rangs, maîtrises, héritage, lignées de classes et scalings d'attaques
│   ├── state.js                # État global et normalisation des sauvegardes
│   ├── game-helpers.js         # Améliorations d'objets et décomptes d'inventaire
│   ├── formulas.js             # Statistiques totales, espérance de vie et rendement du travail
│   ├── codex.js                # Découvertes de la lignée, observées dans la partie en cours
│   ├── activities.js           # Études, entraînements, repos, prérequis de classes, d'objets et de zones
│   ├── jobs.js                 # Règles de métier : coûts, récoltes, chances de pari, archives, élixirs
│   ├── work-activities.js      # Liste des actions de travail proposées au personnage
│   │  # 3. Actions de jeu
│   ├── gains.js                # Journal, gains de statistiques et d'XP, déblocages
│   ├── character.js            # Classe, métier, attaques équipées et alliés sélectionnés
│   ├── economy.js              # Commerce, mercenaires, élémentaires et équipement
│   ├── consumables.js          # Effets des consommables, en combat ou non
│   ├── novelties.js            # Ce qu'une vie a apporté de nouveau à la lignée
│   ├── quests.js               # Propositions, avancement, expiration et récompenses des quêtes
│   ├── lifecycle.js            # Naissance, passage des années, maladies et mort
│   ├── work.js                 # Exécution des actions de travail
│   ├── actions.js              # Point d'entrée des actions (études, entraînement, repos, exploration)
│   ├── repeat.js               # Répétition d'une action et raisons d'arrêt
│   ├── save-import.js          # Import d'une sauvegarde avec confirmation et restauration en cas d'échec
│   ├── coop.js                 # Signalisation manuelle WebRTC et messages entre joueurs
│   ├── coop-snapshot.js        # Portrait du personnage envoyé à l'autre joueur
│   ├── combat-statuses.js      # Normalisation, application et décrémentation des altérations d'état
│   ├── combat-units.js         # État initial d'un combat, créatures, alliés et synchronisation
│   ├── combat-damage.js        # Résolution des stats d'attaque, dégâts et riposte de Citadelle
│   ├── combat-recap.js         # Ce que chaque unité a fait et subi, pour l'affichage du tour
│   ├── combat-queue.js         # File d'attente ordonnée par vitesse
│   ├── combat-ai.js            # Choix automatiques des alliés et des ennemis
│   ├── combat-attacks.js       # Exécution des attaques alliées et ennemies
│   ├── combat-engine.js        # Déroulement des tours et commandes du joueur
│   ├── combat-party.js         # Alliés qui suivent le personnage et leur coût
│   ├── combat-start.js         # Ouverture d'un combat de zone, voulu ou en embuscade
│   ├── combat-coop.js          # Accords entre joueurs, chasse au boss et écouteurs réseau
│   ├── combat-duel.js          # Duel à mort et butin
│   ├── combat.js               # Point d'entrée public du combat (startCombat, finishCombat)
│   │  # 4. Interface
│   ├── ui.js                   # Écrans, panneaux et orchestration du rendu
│   ├── ui-state.js             # Choix d'affichage de la session (panneau, répétition, filtres)
│   ├── ui-dom.js               # Conservation du focus, du défilement et des champs entre deux rendus
│   ├── ui-shared.js            # Composants HTML réutilisables (jauges, fiches d'action et de zone)
│   ├── ui-status.js            # Barre du haut, statistiques et répétition
│   ├── ui-board.js             # Plateau : colonnes d'actions, zones et liste « Tout voir »
│   ├── ui-actions.js           # Actions par famille, choix de classe et de métier
│   ├── ui-group.js             # Groupe : mercenaires et invocations
│   ├── ui-inventory.js         # Sac, marché et panneau Équipement
│   ├── ui-quests.js            # Volet Quêtes
│   ├── ui-attacks.js           # Cartes, détails et dégâts attendus des attaques
│   ├── ui-combat.js            # Combat en cours et déroulé du tour
│   ├── ui-journal.js           # Journal condensé et journal complet
│   ├── ui-codex.js             # Panneau Codex : rayons et fiches
│   ├── ui-help.js              # Aide sur les statistiques
│   ├── ui-summary.js           # Panneau Perso et bilan de fin de vie
│   ├── ui-coop.js              # Panneau Duo (connexion, boss et duel)
│   ├── ui-duel.js              # Duel en cours
│   ├── ui-stats.js             # Attaques, statistiques détaillées et maîtrises
│   ├── ui-legacy.js            # Panneau Lignée
│   └── fonts/                  # Police Barlow Semi Condensed embarquée (licence OFL)
└── tests/
    ├── game.spec.js            # Enregistre les suites de jeu
    ├── helpers/test-utils.js   # Utilitaires de test (resetBrowserSave, patchSave, startNewRun, endLife)
    └── suites/
        ├── architecture.spec.js        # Cycles d'imports, couches, taille des modules, documentation
        ├── save-import-export.spec.js  # Export, import et validation des sauvegardes
        ├── actions-economy.js          # Actions, entraînements, forgeron, commerce et inventaire
        ├── board.js                    # Plateau, répétition, équipement, journal et lisibilité du combat
        ├── quests.js                   # Propositions, avancement, récompenses et expiration des quêtes
        ├── codex.js                    # Découvertes, persistance entre les vies et fiches du Codex
        ├── classes-jobs.js             # Classes, évolutions, équipements de départ et métiers
        ├── combat-statuses.js          # Combat, emplacements d'attaques et altérations d'état
        ├── lifecycle-ui.js             # Cycle de vie, sauvegarde et rendu
        ├── progression-legacy.js       # Héritage, progression historique et migration
        ├── ui-feedback.js              # Navigation, confirmations, notifications et accessibilité
        ├── duo.js                      # Boss à deux joueurs et duel
        └── unlocks-all.js              # Vérification exhaustive de tous les déblocages
```
