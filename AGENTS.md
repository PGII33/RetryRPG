### AGENTS.md — Guide de développement pour Retry RPG
Ce document définit l'architecture, les conventions de code et les règles métier à respecter lors de toute modification apportée à **Retry RPG**.

--------------------------------------------------------------------------------

#### 1. Stack technique et contraintes d'exécution
*   **Langage** : JavaScript moderne (ES Modules natifs, sans bundler ni transpilation).
*   **Interface** : HTML5 + CSS3 vanilla (index.html, styles.css). Aucun framework frontend.
*   **Tests** : Playwright (`npm test` via `playwright.config.js`), organisés dans `tests/game.spec.js`, `tests/helpers/test-utils.js` et `tests/suites/*.js`.
*   **Hébergement** : GitHub Pages (`.github/workflows/pages.yml`).
*   **Contraintes strictes** :
    *   Tous les imports internes doivent être **relatifs** (`./src/...` ou `./...`) avec l'extension `.js` explicite.
    *   Aucun service externe ou appel réseau requis au runtime.
    *   Le workflow GitHub Pages copie uniquement `index.html`, `app.js`, `styles.css` et le dossier `src/` vers `_site/`. Tout nouveau fichier JS applicatif doit être placé dans `src/`.

--------------------------------------------------------------------------------

#### 2. Architecture et graphe de dépendances
L'architecture est strictement stratifiée pour éviter toute dépendance circulaire :
1.  **Couche Données & Config (aucune dépendance interne)**
    *   `src/game-data.js` : Constantes (`GAME_CONFIG`, `UNLOCK`, `BASE_*`) et catalogues (`STATS`, `ELEMENTS`, `WEAPONS`, `SLOTS`, `CLASSES`, `JOBS`, `ITEMS`, `ATTACKS`, `ZONES`, `STATUS`, `MASTERY_DOMAINS`, `GAMBLER_BETS`).
    *   `src/status-config.js` : Paramètres centralisés des effets de statut joueur et ennemi.
    *   `src/storage.js` : Lecture/écriture localStorage (`retry-rpg-save-v2`).
2.  **Couche État & Helpers**
    *   `src/game-helpers.js` : Dépend de `game-data.js` et `state.js` (`qty`, `save`). Utilitaires de formatage (`esc`, `fmtNumber`, `fmtBonuses`, `statName`, `notify`) et résolution d'objets/améliorations (`item`, `itemUpgradeLevel`, `itemName`, `itemBonuses`, `countPlayerRelics`, `countAlchemistIngredients`).
    *   `src/progression.js` : Dépend de `game-data.js` et `game-helpers.js`. Rangs de maîtrise (`level`), calcul des passifs d'héritage (`heritageAcquired`), historique de classe (`classProgressionHistory`), prérequis et puissance effective des attaques (`attackAvailability`, `attackMasteryStats`, `effectiveAttackPower`).
    *   `src/state.js` : Dépend de `game-data.js`, `storage.js` et `progression.js`. État mutable (`save`, `combat`, `activeTab`, `activeActionTab`), mutators (`setSaveRun`, `setCombat`, `addItem`, `grantRunItem`, `removeItem`) et normalisation (`normalizeRun`, `normalizeHeritage`, `ensureSaveShape`).
    *   `src/formulas.js` : Calcul des statistiques effectives (`totals`), espérance de vie (`lifeExpectancy`), rendement du travail (`estimatedWork`) et enregistrement de l'héritage (`recordLegacyMasteries`).
    *   `src/activities.js` : Disponibilité des études, entraînements, évolutions (`canChangeClass`, `canUseClassItem`) et actions de métier (`availableWorkActivities`).
3.  **Couche Métier & Combat**
    *   `src/economy.js` : Gestion de l'or (`spendGold`), du commerce (`shopItemCount`, `refreshShop`, `buy`, `buyCompanion`, `sell`), de l'équipement/consommables (`equip`, `useItem`) et des ingrédients d'alchimie (`alchemistIngredientIds`, `consumeAlchemistIngredients`).
    *   `src/actions.js` : Exécution des actions (`doAction` via `ACTION_HANDLERS`), passage du temps (`advanceYear`), gestion des emplacements d'attaques (`setAttack`, `equipAttackToSlot`, `removeAttackFromSlot`), choix de classe/métier (`chooseClass`, `chooseJob`) et fin de vie (`die`, `startLife`). Ré-exporte `src/economy.js`.
    *   `src/combat.js` : Boucle de combat (`startCombat`, `resolveRound`, `autoTurn`, `finishCombat`) et gestion des statuts joueur/ennemi.
4.  **Couche Présentation (UI)**
    *   `src/ui-shared.js`, `src/ui-actions.js`, `src/ui-inventory.js`, `src/ui-combat.js`, `src/ui-legacy.js` : Génération de templates HTML par domaine.
    *   `src/ui.js` : Point d'entrée UI (`renderCreate`, `renderGame`), ré-exporte les 5 sous-modules UI.
    *   `app.js` : Délégation d'événements DOM (clics, sélecteurs, glisser-déposer des attaques) et initialisation.

**Règle d'or** : Ne jamais importer `actions.js`, `economy.js`, `combat.js` ou `ui*.js` depuis `game-data.js`, `game-helpers.js`, `progression.js`, `state.js` ou `formulas.js`.

--------------------------------------------------------------------------------

#### 3. Conventions de code et de style
*   **Format des données dans `src/game-data.js`** :
    *   Les entrées courtes des catalogues (`CLASSES`, `JOBS`, `ITEMS`, `ATTACKS`, `ZONES`, `GAMBLER_BETS`) doivent être écrites sur **une seule ligne par entrée** pour préserver la lisibilité verticale du fichier.
    *   Utiliser `GAME_CONFIG` et les prédicats `UNLOCK` pour définir les seuils de déblocage.
*   **Langue** :
    *   Identifiants de code (variables, fonctions, IDs d'objets/classes/zones) en **anglais** (camelCase ou kebab-case pour les IDs d'objets/attaques).
    *   Textes affichés à l'utilisateur, descriptions et journaux en **français** soigné.
*   **Sécurité XSS** :
    *   Toujours échapper les chaînes saisies par l'utilisateur (nom du personnage) et les textes dynamiques via `esc()` dans les templates HTML.
*   **Économie, inventaire et améliorations d'objets** :
    *   Toute dépense ou perte d'or du joueur (achats, forge, soins, paris perdus, coût d'attaque en or) **doit** passer par `spendGold(amount)` dans `src/economy.js` (ré-exporté par `src/actions.js`) afin d'incrémenter `save.run.goldSpent` (requis pour le déblocage de la classe *Plein aux as*).
    *   Toujours afficher le nom et les statistiques d'un objet via `itemName(id)` et `itemBonuses(id)` (`src/game-helpers.js`) pour intégrer son niveau d'amélioration permanent (`save.legacy.itemUpgrades[id]`, +10 % par niveau).
    *   `removeItem(id)` (`src/state.js`) déséquipe automatiquement l'objet si sa quantité atteint 0.

--------------------------------------------------------------------------------

#### 4. Règles métier critiques (à ne pas casser)
*   **Distinction Classes vs Métiers** :
    *   **Alchimiste (`alchemist`)** et **Parieur (`gambler`)** (débloqué après 20 explorations) sont exclusivement des **métiers** (`JOBS`), jamais des classes (`CLASSES`).
    *   Le **Fortuneur (`luckyman`)** (débloqué à 6 de Chance active) est une **classe** (`CLASSES`) qui évolue vers **Plein aux as (`richman`)** ou **Prodige du destin (`fateProdigy`)**.
*   **Évolutions de classes et objets de classe** :
    *   `save.run.classHistory` conserve la lignée complète des classes incarnées durant la run afin de préserver l'accès aux attaques des classes parentes après une évolution.
    *   `classUnlock` sur un objet (ex. `primal-heart`) déclenche une évolution en respectant strictement la classe parente (`canUseClassItem`), tandis que `classWeapon` désigne uniquement une arme spécialisée sans permettre d'évoluer.
*   **Prérequis d'attaques et d'entraînement** :
    *   S'entraîner au maniement d'une arme nécessite de posséder une arme de ce type dans l'inventaire (`hasWeaponInInventory`).
    *   Utiliser une attaque liée à une arme en combat exige que cette arme soit **équipée** (`hasEquippedWeapon`), pas simplement présente dans l'inventaire.
*   **Gestion du temps (`advanceYear`)** :
    *   Une action principale fait avancer l'âge de **1 an**.
    *   Les actions marquées `instant: true` (forge d'équipement `work:blacksmith:upgrade:*`, remède alchimique par ingrédient `work:alchemist:cure:ingredients`, préparation d'élixirs `work:alchemist:potion:*`) appellent `completeAction(..., false)` et ne font pas vieillir le personnage.
    *   Un combat entier (quel que soit le nombre de tours) ne fait avancer l'âge que d'**1 an** à sa conclusion.
*   **Compatibilité et persistance des sauvegardes** :
    *   Toute nouvelle propriété ajoutée à `newRun()` ou `newLegacy()` dans `src/state.js` doit également être initialisée par défaut dans `normalizeRun(r)` ou `ensureSaveShape()` (schéma v3).
    *   Les améliorations de forge (`save.legacy.itemUpgrades`) sont permanentes entre les générations et sans plafond de niveau.
*   **Séparation Exploration / Combat** :
    *   Explorer une zone (`exploreZone`) ne déclenche jamais de combat.
    *   Combattre dans une zone (`startCombat`) n'augmente pas le compteur `explorations` mais marque la zone comme découverte et, en cas de victoire, l'ajoute à `clearedZones`.

--------------------------------------------------------------------------------

#### 5. Tests et checklist avant validation d'une tâche
*   **Organisation des tests** :
    *   `tests/game.spec.js` enregistre les suites définies dans `tests/suites/` (`actions-economy.js`, `classes-jobs.js`, `combat-statuses.js`, `lifecycle-ui.js`, `progression-legacy.js`, `unlocks-all.js`) et utilise les helpers de `tests/helpers/test-utils.js`.
    *   Ajouter tout nouveau test dans la suite thématique correspondante.
*   **Checklist avant validation** :
    1. Vérifier qu'aucun import circulaire n'a été introduit.
    2. Vérifier que les nouvelles propriétés d'état sont gérées dans `normalizeRun()` / `ensureSaveShape()` (`src/state.js`).
    3. Exécuter la suite de tests complète :
```bash
npm test