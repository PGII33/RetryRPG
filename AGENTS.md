# AGENTS.md — Guide de développement pour Retry RPG
Ce document définit l'architecture, les conventions de code et les règles métier à respecter lors de toute modification apportée à **Retry RPG**.

---

## 1. Stack technique et contraintes d'exécution
* **Langage** : JavaScript moderne (ES Modules natifs, sans bundler ni transpilation).
* **Interface** : HTML5 + CSS3 vanilla (`index.html`, `styles.css`). Aucun framework frontend.
* **Tests** : Playwright (`npm test` via `playwright.config.js`), organisés dans `tests/game.spec.js`, `tests/helpers/test-utils.js` et `tests/suites/*.js`.
* **Hébergement** : GitHub Pages (`.github/workflows/pages.yml`).
* **Contraintes strictes** :
  * Tous les imports internes doivent être **relatifs** (`./src/...` ou `./...`) avec l'extension `.js` explicite.
  * Aucun service externe ou appel réseau requis au runtime. La police est embarquée dans `src/fonts/` (licence OFL).
  * Le workflow GitHub Pages copie uniquement `index.html`, `app.js`, `styles.css` et le dossier `src/` vers `_site/`. Tout nouveau fichier JS applicatif doit être placé dans `src/`.

---

## 2. Architecture et graphe de dépendances
Le code est stratifié. Un module n'importe que des modules de sa couche ou des couches inférieures, et **aucun cycle d'import n'est toléré**. `tests/suites/architecture.spec.js` vérifie les cycles, l'indépendance vis-à-vis de l'UI, la taille des modules et la présence de chaque fichier dans la documentation.

1. **Données et services de base** (aucune dépendance vers l'état)
   * `src/game-data.js` : Constantes (`GAME_CONFIG`, `UNLOCK`, `BASE_*`) et catalogues (`CLASSES`, `JOBS`, `ITEMS`, `ATTACKS`, `ZONES`, `STATUS`, `MASTERY_DOMAINS`, …).
   * `src/status-config.js` : Paramètres des altérations d'état.
   * `src/catalog.js` : Accès par identifiant (`item`, `attackById`, `zoneById`, `companionById`, `elementalById`), `countPlayerRelics`.
   * `src/format.js` : `esc`, `fmtNumber`, `fmtGold`, `fmtBonuses`, `statName`, `deathCauseCategory`.
   * `src/feedback.js` : `notify(texte, type)`, `warn(texte)` et `confirmDialog(options)`.
   * `src/render.js` : Pont de rendu (`renderGame`, `renderCreate`, `renderDeath`) dont `ui.js` enregistre l'implémentation.
   * `src/storage.js` : `localStorage` (`retry-rpg-save-v2`), export et lecture d'un fichier de sauvegarde.
   * `src/quest-rules.js` : Forme d'une fiche de quête, normalisation et libellé d'objectif.
   * `src/stock.js` : Tirage et normalisation des stocks du commerce et des mercenaires.
2. **État et règles**
   * `src/progression.js` : Rangs (`level`), héritage (`heritageAcquired`), lignées (`classLineage`, `classProgressionHistory`), techniques liées aux maîtrises (`MASTERY_TECHNIQUES`), disponibilité et puissance des attaques. Fonctions recevant la run en paramètre, sans import de l'état.
   * `src/state.js` : État mutable (`save`, `combat`, onglets), mutators (`addItem`, `grantRunItem`, `removeItem`, …) et normalisation (`normalizeRun`, `ensureSaveShape`).
   * `src/game-helpers.js` : Améliorations d'objets (`itemName`, `itemBonuses`, `itemUpgradeLevel`) et décomptes d'inventaire.
   * `src/formulas.js` : `totals`, `lifeExpectancy`, `estimatedWork`, `recordLegacyMasteries`, `refreshHeritageBonuses`.
   * `src/codex.js` : Codex de la lignée (`observeCodex`, `recordKills`), alimenté en observant la partie en cours.
   * `src/activities.js` : Études, entraînements, options de repos et prérequis (`canChangeClass`, `canUseClassItem`, `canEquipItem`, `isZoneLocked`).
   * `src/jobs.js` : **Source unique** des coûts, récoltes et chances des métiers.
   * `src/work-activities.js` : Liste des actions de travail proposées (`availableWorkActivities`).
3. **Actions de jeu** (du plus bas au plus haut)
   * `src/gains.js` : `log`, `gainStat`, `gainClassXp`, `gainJobXp`, `gainMastery`, `unlockChecks`.
   * `src/character.js` : Choix de classe et de métier, emplacements d'attaques, sélection des alliés.
   * `src/economy.js` : `spendGold`, achats, ventes, équipement, consommables et découverte de zone (`discoverZone`).
   * `src/quests.js` : Tirage des quêtes proposées, avancement (`recordVictory`, `recordExploration`), expiration et récompenses.
   * `src/lifecycle.js` : `startLife`, `advanceYear`, `completeAction`, maladies, `abandonLife`, `die`.
   * `src/consumables.js` : **Source unique** des effets des consommables, en combat ou non.
   * `src/novelties.js` : Photographie de la lignée à la naissance et bilan des nouveautés à la mort.
   * `src/work.js` : Exécution des actions de travail (`performWork`, table `WORK_ACTIONS`).
   * `src/actions.js` : Point d'entrée (`doAction`, `exploreZone`), ré-exporte `gains`, `character`, `economy` et `lifecycle`.
   * `src/repeat.js` : `repeatAction`, répétition d'une action et raisons d'arrêt (âge mortel, maladie, action impossible).
   * `src/save-import.js` : Import d'une sauvegarde avec confirmation et retour arrière.
   * `src/coop.js` : Signalisation WebRTC et messages entre joueurs.
   * `src/coop-snapshot.js` : Portrait du personnage envoyé à l'autre joueur.
   * `src/combat-statuses.js`, `src/combat-units.js`, `src/combat-damage.js` : Altérations d'état, unités (`createCombat`) et formules de dégâts.
   * `src/combat-recap.js` : Mémorise ce que chaque unité a fait et subi (`lastAct`, `lastHit`) pour l'affichage du tour.
   * `src/combat-queue.js`, `src/combat-ai.js`, `src/combat-attacks.js` : Ordre des tours, décisions automatiques et exécution des attaques.
   * `src/combat-engine.js` : Déroulement des tours (`advanceTurnQueue`, `resolveRound`) et commandes du joueur.
   * `src/combat-party.js`, `src/combat-start.js` : Alliés engagés et ouverture d'un combat de zone (voulu ou en embuscade).
   * `src/combat-coop.js` : Accords entre joueurs, chasse au boss et écouteurs réseau.
   * `src/combat-duel.js` : Duel à mort et butin.
   * `src/combat.js` : Point d'entrée public (`startCombat`, `finishCombat`), ré-exporte les modules `combat-*.js`.
4. **Interface**
   * `src/ui-state.js` : Choix d'affichage de la session (`uiState` : panneau ouvert, répétition, filtres), jamais sauvegardés.
   * `src/ui-dom.js` : Conservation du focus, du défilement, des champs et des `<details>` entre deux rendus.
   * `src/ui-shared.js`, `src/ui-attacks.js` : Composants réutilisables.
   * `src/ui-status.js`, `src/ui-board.js`, `src/ui-actions.js`, `src/ui-group.js`, `src/ui-inventory.js`, `src/ui-quests.js`, `src/ui-combat.js`, `src/ui-duel.js` : Barre du haut, plateau d'actions, groupe, sac, marché, équipement, quêtes et combat.
   * `src/ui-summary.js`, `src/ui-journal.js`, `src/ui-codex.js`, `src/ui-help.js`, `src/ui-coop.js`, `src/ui-stats.js`, `src/ui-legacy.js` : Contenu des autres panneaux et bilan de fin de vie.
   * `src/ui.js` : Écrans, panneaux (`PANELS`) et rendu.
   * `app.js` : Écouteurs DOM. Chaque attribut `data-*` d'un bouton est associé à une action dans `GAME_CLICKS` ou `COMBAT_CLICKS`.

**Règles d'or** :
* La logique (couches 1 à 3) n'importe jamais `ui*.js` : elle appelle `renderGame()` depuis `src/render.js`.
* En interne, importer depuis le module qui définit la fonction. Les points d'entrée `actions.js` et `combat.js` sont réservés à `app.js` et aux tests.
* Une dépendance qui créerait un cycle se résout en déplaçant la fonction partagée vers une couche inférieure, ou par un enregistrement de callback (`registerFinishCombat`, `registerRenderers`).

---

## 3. Conventions de code et de style
* **Format des données dans `src/game-data.js`** :
  * Les entrées courtes des catalogues (`CLASSES`, `JOBS`, `ITEMS`, `ATTACKS`, `ZONES`, `GAMBLER_BETS`) doivent être écrites sur **une seule ligne par entrée** pour préserver la lisibilité verticale du fichier.
  * Utiliser `GAME_CONFIG` et les prédicats `UNLOCK` pour définir les seuils de déblocage.
* **Langue** :
  * Identifiants de code (variables, fonctions, IDs d'objets/classes/zones) en **anglais** (`camelCase` ou `kebab-case` pour les IDs d'objets/attaques).
  * Textes affichés à l'utilisateur, descriptions et journaux en **français** soigné (encodage UTF-8 sans BOM).
* **Interface et retours utilisateur** :
  * Ne jamais utiliser `alert()` ou `confirm()` : passer par `confirmDialog()` pour une action irréversible, `warn()` pour un refus et `notify(texte, "success")` pour une réussite.
  * Pour ajouter un bouton : poser un attribut `data-*` dans le template et l'associer dans `GAME_CLICKS` (ou `COMBAT_CLICKS`) de `app.js`.
  * Donner un `data-keep-open="<id>"` à tout `<details>` rendu dynamiquement, sinon il se referme au rendu suivant.
  * **Le plateau** : lire `docs/interface.md` avant d'ajouter ou de modifier une action, un menu, un panneau, un affichage de combat ou un style. Il fixe où va chaque élément, le débordement, les raccourcis et les couleurs, ainsi que les décisions prises pour la renaissance.
  * Aucun style en ligne, hormis la largeur calculée des jauges ; utiliser les variables CSS de `:root`.
  * Aucun panneau ne doit déborder horizontalement à 360 px de large ; envelopper les tableaux dans `.table-wrap`.
* **Accès aux catalogues** : utiliser `item(id)`, `attackById(id)`, `zoneById(id)`, etc. plutôt que `CATALOGUE.find(...)`.
* **Règles partagées** : un coût, une chance ou un rendement affiché puis appliqué est calculé par une seule fonction (`src/jobs.js`, `src/activities.js`), jamais recopié dans l'UI.
* **Sécurité XSS** :
  * Toujours échapper les chaînes saisies par l'utilisateur (nom du personnage) et les textes dynamiques via `esc()` dans les templates HTML.
* **Économie, inventaire et améliorations d'objets** :
  * Toute dépense ou perte d'or du joueur (achats, forge, soins, paris perdus, coût d'attaque en or) **doit** passer par `spendGold(amount)` dans `src/economy.js` (ré-exporté par `src/actions.js`) afin d'incrémenter `save.run.goldSpent` (requis pour le déblocage de la classe *Plein aux as*).
  * Toujours afficher le nom et les statistiques d'un objet via `itemName(id)` et `itemBonuses(id)` (`src/game-helpers.js`) pour intégrer son niveau d'amélioration permanent (`save.legacy.itemUpgrades[id]`, +10 % par niveau).
  * `removeItem(id)` (`src/state.js`) déséquipe automatiquement l'objet si sa quantité atteint 0.

---

## 4. Règles de refactoring de code
Tout refactoring doit améliorer la lisibilité et la maintenabilité sans altérer le comportement observable du jeu ni la structure des sauvegardes :
* **Seuils de découpage et responsabilité unique** :
  * Un fichier de `src/` ne dépasse pas 400 lignes (sauf le catalogue `game-data.js`). Au-delà, ou s'il regroupe plusieurs domaines, extraire un module dédié dans `src/` en respectant la hiérarchie des 4 couches.
* **Factorisation (règle des 3 occurrences)** :
  * Toute logique métier ou mutation d'état répétée 3 fois ou plus (ex. ajout d'un objet avec mise à jour des compteurs `itemsFound`/`materials`/`ingredients`, ou normalisation/tick des statuts en combat) doit être factorisée dans un helper ou un mutator unique de la couche appropriée (`catalog.js`, `state.js`, `ui-shared.js`, `combat-statuses.js`, …).
* **Isolation Logique / Présentation** :
  * Les couches 1 à 3 manipulent uniquement des données et de l'état ; elles ne doivent jamais produire de balisage HTML, qui reste strictement confiné dans `src/ui*.js`.
* **Stabilité des contrats publics, du DOM et des sauvegardes** :
  * Préserver les exports publics attendus par `app.js` et les points d'entrée (`src/ui.js`, `src/actions.js`, `src/combat.js`) via des ré-exports si une fonction change de fichier interne.
  * Ne jamais modifier les attributs `data-*`, les sélecteurs DOM (`#tab-content`, `#name-input`, etc.), les libellés vérifiés par Playwright ni le schéma `localStorage` (`retry-rpg-save-v2`) lors d'un refactoring structurel.
  * Ne jamais mélanger refactoring structurel et ajout de nouvelle mécanique dans une même modification.
  * En cas de création, renommage ou suppression d'un fichier dans `src/`, mettre à jour l'arborescence dans `README.md` et la section 2 de `AGENTS.md`.

---

## 5. Règles métier critiques (à ne pas casser)
* **Distinction Classes vs Métiers** :
  * **Alchimiste (`alchemist`)** et **Parieur (`gambler`)** (débloqué après 20 explorations) sont exclusivement des **métiers** (`JOBS`), jamais des classes (`CLASSES`).
  * Les produits de la ferme (`kind: "produce"`) sont réservés au Fermier : ils ne servent pas à l'Alchimiste, dont les composants sont de type `ingredient`, et ne comptent pas pour débloquer ce métier.
  * Le **Fortuneur (`luckyman`)** (débloqué à 6 de Chance active) est une **classe** (`CLASSES`) qui évolue vers **Plein aux as (`richman`)** ou **Prodige du destin (`fateProdigy`)**.
* **Évolutions de classes et objets de classe** :
  * `save.run.classHistory` conserve la lignée complète des classes incarnées durant la run afin de préserver l'accès aux attaques des classes parentes après une évolution.
  * `classUnlock` sur un objet (ex. `primal-heart`) déclenche une évolution en respectant strictement la classe parente (`canUseClassItem`), tandis que `classWeapon` désigne uniquement une arme spécialisée sans permettre d'évoluer.
* **Attaques des élémentaires** : chaque élémentaire apprend ses attaques selon le rang d'affinité (`ELEMENTALS[].attacks`, couples `[attaque, rang]`). Ses deux attaques exclusives n'ont ni `classId` ni entrée dans `MASTERY_TECHNIQUES` : le joueur ne doit jamais pouvoir les apprendre.
* **Prérequis d'attaques et d'entraînement** :
  * S'entraîner au maniement d'une arme est accessible à toutes les classes à condition de posséder une arme de ce type (dans l'inventaire ou équipée) et de remplir ses prérequis statistiques pour l'équiper (`hasEquippableWeapon`, `canEquipItem`), sans débloquer les évolutions de classe réservées à une autre branche.
  * Utiliser une attaque liée à une arme en combat exige que cette arme soit **équipée** (`hasEquippedWeapon`), pas simplement présente dans l'inventaire.
* **Gestion du temps (`advanceYear`)** :
  * Une action principale fait avancer l'âge de **1 an**.
  * Les actions marquées `instant: true` (forge d'équipement `work:blacksmith:upgrade:*`, remède alchimique par ingrédient `work:alchemist:cure:ingredients`, préparation d'élixirs `work:alchemist:potion:*`, cuisine `work:farmer:cook:*`, lectures d'archives `work:scholar:*`) appellent `completeAction(..., false)` et ne font pas vieillir le personnage. Celles qui définissent `maxTimes` (cuisine, élixirs, archives, forge) proposent un bouton **Max** (`data-action-max`) qui les répète jusqu'à épuisement des ressources, avec les mêmes gains d'XP et de statistiques qu'autant d'exécutions séparées.
  * Répéter une action (`repeatAction`) équivaut à autant de clics : elle s'arrête avant l'âge mortel et dès qu'une maladie est contractée ou s'aggrave.
  * Un combat entier (quel que soit le nombre de tours) ne fait avancer l'âge que d'**1 an** à sa conclusion.
* **Compatibilité et persistance des sauvegardes** :
  * Toute nouvelle propriété ajoutée à `newRun()` ou `newLegacy()` dans `src/state.js` doit également être initialisée par défaut dans `normalizeRun(r)` ou `ensureSaveShape()` (schéma v3).
  * Les améliorations de forge (`save.legacy.itemUpgrades`) sont permanentes entre les générations et sans plafond de niveau.
* **Quêtes** : elles vivent dans `save.run.quests` et disparaissent avec le personnage. Les propositions se renouvellent tous les `QUEST_REFRESH_YEARS` ans et ne visent que des zones accessibles. Toute nouvelle façon de vaincre un monstre ou d'explorer doit appeler `recordVictory` ou `recordExploration`.
* **Codex** : `save.legacy.codex` est conservé d'une vie à l'autre. `observeCodex()` y inscrit ce que montrent `save.run` et `combat` ; une nouvelle catégorie s'ajoute là et dans `SHELVES` (`src/ui-codex.js`). Ce qui reste inconnu n'apparaît que sous forme de nombre.
* **Jeu à deux** :
  * Aucun combat ne s'ouvre sans l'accord des deux joueurs, et un invité ignore tout état reçu sans combat accepté.
  * L'hôte fait tous les calculs. Les données reçues de l'autre joueur (butin, objets) sont validées contre le catalogue.
  * Un joueur qui tombe meurt, même si le boss est vaincu. Les attaques à cible unique d'un boss visent d'abord les unités qui ne sont pas des joueurs.
* **Séparation Exploration / Combat** :
  * Explorer une zone (`exploreZone`) peut rater (`ambushChance`, `src/activities.js`) : aucune exploration n'est alors comptée et un combat ordinaire s'ouvre, l'adversaire jouant en premier. C'est le seul cas où explorer déclenche un combat, et il interrompt la répétition.
  * Combattre dans une zone (`startCombat`) n'augmente pas le compteur `explorations` mais marque la zone comme découverte et, en cas de victoire, l'ajoute à `clearedZones`.

---

## 6. Tests et checklist avant validation d'une tâche
* **Organisation des tests** :
  * `tests/game.spec.js` enregistre les suites définies dans `tests/suites/` (`actions-economy.js`, `classes-jobs.js`, `combat-statuses.js`, `lifecycle-ui.js`, `progression-legacy.js`, `board.js`, `quests.js`, `codex.js`, `ui-feedback.js`, `duo.js`, `unlocks-all.js`) et utilise les helpers de `tests/helpers/test-utils.js`.
  * `architecture.spec.js` et `save-import-export.spec.js` sont des fichiers autonomes, exécutés directement par Playwright.
  * Utiliser `endLife(page)` pour terminer une vie : la confirmation est une fenêtre HTML, pas une boîte de dialogue native.
  * Ajouter tout nouveau test dans la suite thématique correspondante.
* **Checklist avant validation** :
  1. Vérifier l'architecture : `npm run test:architecture` (cycles, couches, taille, encodage, documentation).
  2. Vérifier que les nouvelles propriétés d'état sont gérées dans `normalizeRun()` / `ensureSaveShape()` (`src/state.js`).
  3. Exécuter la suite de tests complète :
     ```bash
     npm test
     ```
  4. Pour un changement visible à l'écran, suivre la vérification de `docs/interface.md`.
  5. Mettre à jour `README.md` et `AGENTS.md` si des mécaniques visibles par le joueur, l'arborescence `src/` ou des conventions d'architecture ont été modifiées.

## Agent skills

### Issue tracker

Les tickets et specs sont suivis dans les GitHub Issues de `PGII33/RetryRPG`, via la CLI `gh`. Voir `docs/agents/issue-tracker.md`.

### Triage labels

Les cinq labels canoniques par défaut : `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. Voir `docs/agents/triage-labels.md`.

### Domain docs

Contexte unique (single-context) : `GLOSSARY.md` et `docs/adr/` à la racine, créés au besoin. Voir `docs/agents/domain.md`.
