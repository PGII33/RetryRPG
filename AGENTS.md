# AGENTS.md — Guide de développement pour Retry RPG

Ce document définit l'architecture, les conventions de code et les règles métier à respecter lors de toute modification apportée à **Retry RPG**.

---

## 1. Stack technique et contraintes d'exécution

* **Langage** : JavaScript moderne (ES Modules natifs, sans bundler ni transpilation).
* **Interface** : HTML5 + CSS3 vanilla (`index.html`, `styles.css`). Aucun framework frontend.
* **Tests** : Playwright (`npm test` via `playwright.config.js`).
* **Hébergement** : GitHub Pages (`.github/workflows/pages.yml`).
* **Contraintes strictes** :
  * Tous les imports internes doivent être **relatifs** (`./src/...`) avec l'extension `.js` explicite.
  * Aucun service externe ou appel réseau requis au runtime.
  * Le workflow GitHub Pages copie uniquement `index.html`, `app.js`, `styles.css` et le dossier `src/` vers `_site/`. Tout nouveau fichier JS doit être placé dans `src/`.

---

## 2. Architecture et graphe de dépendances

L'architecture est strictement stratifiée pour éviter toute dépendance circulaire :

1. **Couche Données & Config (aucune dépendance interne)**
   * `src/game-data.js` : Constantes et catalogues (`STATS`, `ELEMENTS`, `WEAPONS`, `SLOTS`, `CLASSES`, `JOBS`, `ITEMS`, `ATTACKS`, `ZONES`, `STATUS`, `MASTERY_DOMAINS`).
   * `src/status-config.js` : Paramètres des effets de statut joueur et ennemi.
   * `src/storage.js` : Lecture/écriture `localStorage` (`retry-rpg-save-v2`).

2. **Couche Helpers purs**
   * `src/game-helpers.js` : Dépend uniquement de `game-data.js`. Fonctions pures (`esc`, `fmtNumber`, `fmtBonuses`, `item`, `statName`, `notify`).

3. **Couche Logique & État**
   * `src/progression.js` : Rangs de maîtrise (`level`), calcul des passifs d'héritage (`heritageAcquired`), prérequis d'attaques (`attackAvailability`).
   * `src/state.js` : État mutable (`save`, `combat`, `activeTab`, `activeActionTab`), mutators (`setSaveRun`, `setCombat`, `addItem`, `removeItem`) et normalisation (`normalizeRun`, `ensureSaveShape`).
   * `src/formulas.js` : Calcul des statistiques effectives (`totals`), espérance de vie (`lifeExpectancy`), rendement du travail (`estimatedWork`).
   * `src/activities.js` : Disponibilité des études, entraînements et actions de métier.

4. **Couche Métier & Combat**
   * `src/actions.js` : Exécution des actions (`doAction` via `ACTION_HANDLERS`), passage du temps (`advanceYear`), gestion économique (`spendGold`, `buy`, `sell`), fin de vie (`die`, `startLife`).
   * `src/combat.js` : Boucle de combat (`startCombat`, `resolveRound`, `runAutoTurn`, `finishCombat`).

5. **Couche Présentation (UI)**
   * `src/ui-shared.js`, `src/ui-actions.js`, `src/ui-inventory.js`, `src/ui-combat.js` : Génération de templates HTML par domaine.
   * `src/ui.js` : Point d'entrée UI (`renderCreate`, `renderGame`), ré-exporte les 4 sous-modules UI.
   * `app.js` : Délégation d'événements DOM et initialisation.

> **Règle d'or** : Ne jamais importer `actions.js`, `combat.js` ou `ui*.js` depuis `game-data.js`, `game-helpers.js`, `progression.js`, `state.js` ou `formulas.js`.

---

## 3. Conventions de code et de style

* **Format des données dans `src/game-data.js`** :
  * Les entrées courtes des catalogues (`CLASSES`, `JOBS`, `ITEMS`, `ATTACKS`, `ZONES`) doivent être écrites sur **une seule ligne par entrée** pour préserver la lisibilité verticale du fichier.
* **Langue** :
  * Identifiants de code (variables, fonctions, IDs d'objets/classes/zones) en **anglais** (`camelCase` ou `kebab-case` pour les IDs d'objets/attaques).
  * Textes affichés à l'utilisateur, descriptions et journaux en **français** soigné.
* **Sécurité XSS** :
  * Toujours échapper les chaînes saisies par l'utilisateur (nom du personnage) et les textes dynamiques via `esc()` dans les templates HTML.
* **Économie et dépenses d'or** :
  * Toute dépense ou perte d'or du joueur (achats, forge, soins, paris perdus, coût d'attaque en or) **doit** passer par `spendGold(amount)` dans `src/actions.js` afin d'incrémenter `save.run.goldSpent` (requis pour le déblocage de la classe *Plein aux as*).

---

## 4. Règles métier critiques (à ne pas casser)

* **Distinction Classes vs Métiers** :
  * **Alchimiste (`alchemist`)** et **Parieur (`gambler`)** sont exclusivement des **métiers** (`JOBS`), jamais des classes (`CLASSES`).
  * Le **Fortuneur (`luckyman`)** est une **classe** (`CLASSES`) qui évolue vers **Plein aux as (`richman`)** ou **Prodige du destin (`fateProdigy`)**.
* **Gestion du temps (`advanceYear`)** :
  * Une action principale fait avancer l'âge de **1 an**.
  * Les actions marquées `instant: true` (ex. préparations alchimiques à base d'ingrédients) appellent `completeAction(..., false)` et ne font pas vieillir le personnage.
  * Un combat entier (quel que soit le nombre de tours) ne fait avancer l'âge que d'**1 an** à sa conclusion.
* **Compatibilité des sauvegardes** :
  * Toute nouvelle propriété ajoutée à `newRun()` dans `src/state.js` doit également être initialisée par défaut dans `normalizeRun(r)` afin de ne pas casser les sauvegardes existantes.
* **Séparation Exploration / Combat** :
  * Explorer une zone (`exploreZone`) ne déclenche jamais de combat.
  * Combattre dans une zone (`startCombat`) n'augmente pas le compteur `explorations` mais marque la zone comme découverte et, en cas de victoire, l'ajoute à `clearedZones`.

---

## 5. Checklist avant validation d'une tâche

1. Vérifier qu'aucun import circulaire n'a été introduit.
2. Vérifier que les nouvelles propriétés d'état sont gérées dans `normalizeRun()` (`src/state.js`).
3. Exécuter la suite de tests complète :
   ```bash
   npm test
   ```
4. Mettre à jour `README.md` si des mécaniques visibles par le joueur (classes, métiers, zones, règles) ont été ajoutées ou modifiées.