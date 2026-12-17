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
| **Mage de feu** | Mage | Mage + **20 XP d'affinité du feu** |
| **Mage de glace** | Mage | Mage + **20 XP d'affinité de la glace** |
| **Mage de vent** | Mage | Mage + **20 XP d'affinité du vent** |
| **Mage de terre** | Mage | Mage + **20 XP d'affinité de la terre** |
| **Sorcier des Ténèbres** | Mage | Mage + **20 XP d'affinité des ténèbres** |
| **Chronomancien** | Mage | Mage + utiliser un **Sablier d'éternité** (*Tour des arcanes*) |
| **Évocateur** | Mage | Mage + **20 XP de catalyseurs** |
| **Arcaniste primordial** | Mage | Mage + utiliser un **Cœur primordial** |
| **Archiviste** | Savant | Savant + rang **Initié** (20 XP) sur une lecture d'archive (*Expansion de mana*, *Cœur de mana*, *Résonance arcanique* ou *Maîtrise du temps*) |
| **Stratège** | Savant | Savant + remporter un combat avec au moins **2 alliés actifs** (mercenaires ou élémentaires, hors joueur) |
| **Archer** | Rôdeur | Rôdeur + **20 XP d'arcs et arbalètes** |
| **Voleur** | Rôdeur | Rôdeur + **20 XP de dagues** |
| **Chasseur de reliques** | Rôdeur | Rôdeur + **5 zones découvertes** et **8 objets trouvés** |
| **Maître des Venins** | Rôdeur | Rôdeur + rang **Apprenti** en *Résistance au poison* |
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
| **Marchand** | Chance | Gagner **200 or** avec la lignée | Négoce de marchandises et bonus à la revente (+10 %) |
| **Parieur** | Chance | Effectuer **20 explorations** | Petites combines ou paris risqués à gains et XP multipliés |
| **Érudit** | Savoir | Effectuer **10 études** | Lectures d'archives arcaniques (*Expansion de mana*, *Cœur de mana*, *Résonance arcanique*, *Maîtrise du temps*) |
| **Forgeron** | Force | Trouver **15 matériaux** | Prospection de matériaux et amélioration permanente et instantanée par objet d'équipement (+10 % de bonus par niveau, héritée entre les vies, contre matériaux et or, sans limite de niveau) |
| **Alchimiste** | Savoir | Trouver **15 ingrédients** | Récolte d'ingrédients, remèdes (en 1 an contre 25 po ou instantanément contre 1 ingrédient) et élixirs avancés instantanés |

---

## Actions et activités

Toutes les activités sont regroupées dans l'onglet principal **Actions**, divisé en quatre sous-onglets visibles (**Études**, **Entraînement**, **Travailler**, **Se reposer**), tandis que l'exploration des zones est intégrée à l'onglet **Combat** :

* **Études** :
  * *Études générales* (tous) : augmente Savoir et Magie.
  * *Étude sur le mana* (Mage, Savant et évolutions) : augmente Magie et Savoir.
  * *Études élémentaires* (Mage et évolutions) : développe l'affinité choisie (Feu, Glace, Vent, Terre, Ténèbres) avec un gain accru pour l'élément de spécialisation.
* **Entraînement** :
  * *Développement physique* : augmente Force, Agilité et Constitution.
  * *Techniques de combat par arme* : Mains nues est toujours disponible sans arme requise (notamment utilisée par *Coup de poing*). Les autres types d'armes sont accessibles à toutes les classes à condition de posséder une arme du type visé et de remplir ses prérequis statistiques pour l'équiper (les évolutions de classe spécialisées restent liées à leur classe d'origine).
  * *Concentration de mana* (Mage et évolutions) : technique magique augmentant durablement la régénération et l'efficacité du mana.
* **Travailler** : rapporte de l'or selon le métier et sa maîtrise, et donne accès aux actions spécialisées du métier choisi.
* **Se reposer** : restaure PV et mana, avec une chance de guérir une maladie active.

---

## Zones, combat et économie

* **21 zones progressives** : de la *Forêt ancienne* (difficulté 1) jusqu'au *Panthéon de l'éternité* (difficulté 15), incluant l'*Antre du Dragon* (difficulté 8), avec prérequis de statistiques ou d'affinités élémentaires.
* **Exploration vs Combat** : explorer une zone permet de la découvrir et de récolter des ressources sans lancer d'affrontement ; les combats se lancent directement depuis le menu **Combat**.
* **Combat au tour par tour** : file d'attente ordonnée par vitesse gérant plusieurs alliés et ennemis, jouable en mode **Manuel** ou **Automatique** par unité, avec **4 emplacements d'attaques** personnalisables dans *Stats combat* (par glisser-déposer ou sélection). Un combat compte pour **une seule année** quelle que soit sa durée en tours.
* **Techniques, passifs et altérations d'état** : les attaques liées à une arme exigent que celle-ci soit équipée, à l'exception des attaques à *Mains nues* (dont *Coup de poing*), toujours utilisables et qui font progresser leur maîtrise dédiée. Les techniques gagnent en puissance (+25 % par rang) et précision (+1 % par rang) avec la maîtrise associée, et affichent leurs bonus de scaling (*Défense*, *Savoir*, rangs cumulés d'*Archives* et amplification sous *Protection*). Certaines évolutions apportent des passifs propres : **+10 résistance contondante** (*Colosse*), **riposte d'épines** amplifiée sous *Protection* (*Citadelle*), et **-25 %** sur les coûts en or des mercenaires, en mana des invocations élémentaires et en mana des techniques alliées (*Stratège*). Les combats gèrent sept altérations d'état (*Brûlure*, *Poison* de niveau 1 à 7, *Ralentissement*, *Étourdissement*, *Défense réduite*, *Aveuglement* et *Protection*).
* **Alliés, invocations et Coop 2v2** : jusqu'à **3 mercenaires** non engagés sont proposés dans le *Commerce* avec un renouvellement tous les **10 ans** (contrat initial puis solde par combat). Les **élémentaires** se lient contre du mana dès le rang *Apprenti* dans l'affinité correspondante et consomment du mana à chaque invocation en combat. Un mode **Coop 2v2** optionnel permet également de combattre à deux via WebRTC par échange de codes d'offre et de réponse.
* **Commerce et équipement** : le stock marchand se renouvelle tous les **5 ans** (4 objets de base + 1 par zone découverte). L'équipement couvre **9 emplacements** soumis à des prérequis statistiques, et les améliorations de forge (`+1`, `+2`, …) s'appliquent durablement à l'objet à travers toutes les générations.

---

## Héritage et fin de vie

* **Bilan de fin de vie** : à la mort du personnage (vieillissement, maladie critique, combat ou abandon), un écran récapitulatif présente la cause du décès, les statistiques finales, la progression de classe et de métier, les zones découvertes et les gains d'héritage avant de créer la génération suivante.

Chaque maîtrise d'arme, affinité élémentaire, classe, métier et technique conserve le **meilleur rang atteint** au cours des vies passées. Chaque niveau historique au-dessus de *Débutant* dans une classe, un métier ou *Maîtrise du temps* ajoute **+0,5 an d'espérance de vie**.

Une mort (vieillissement, maladie ou combat) clôt la génération et archive le personnage dans l'historique. Le bouton **Terminer sa vie** permet de mettre fin volontairement à la génération en cours pour en démarrer une nouvelle.

---

## Lancer le jeu en local

Le navigateur charge `app.js` en tant que module ES (`type="module"`), un serveur HTTP local est donc nécessaire :

```bash
python3 -m http.server 8080
```

Ouvrir ensuite [http://localhost:8080](http://localhost:8080).

---

## Tests et déploiement

Installer les dépendances et lancer la suite de tests Playwright :

```bash
npm install
npx playwright install chromium
npm test
```

Le workflow `.github/workflows/pages.yml` exécute les tests sur chaque *pull request* et chaque *push* sur `main`, puis déploie automatiquement le site sur **GitHub Pages** (`Pages > Build and deployment > Source : GitHub Actions`). Tous les chemins d'importation et d'assets sont relatifs pour fonctionner sous un sous-chemin `/<nom-du-projet>/`.

---

## Organisation du code

```text
├── AGENTS.md                   # Guide d'architecture, conventions et règles métier
├── index.html                  # Point d'entrée HTML et structure des écrans
├── styles.css                  # Feuille de styles globale
├── app.js                      # Point d'entrée JS, écouteurs d'événements et démarrage
├── package.json                # Dépendances et script Playwright
├── playwright.config.js        # Configuration des tests navigateur
├── src/
│   ├── game-data.js            # Catalogue statique (classes, métiers, objets, attaques, zones, alliés)
│   ├── game-helpers.js         # Utilitaires purs et lecture des améliorations/inventaire
│   ├── status-config.js        # Configuration des altérations d'état en combat
│   ├── storage.js              # Persistance localStorage et gestion d'erreurs
│   ├── state.js                # État global (save, combat, onglets) et normalisation des sauvegardes
│   ├── progression.js          # Calculs de rangs, maîtrises, héritage, passifs et scalings d'attaques
│   ├── formulas.js             # Statistiques totales, espérance de vie et rendement du travail
│   ├── activities.js           # Filtrage des études, entraînements et activités de métier
│   ├── economy.js              # Commerce, mercenaires, élémentaires, équipement et alchimie
│   ├── actions.js              # Logique des actions, vieillissement, classes/métiers et fin de vie
│   ├── combat-statuses.js      # Normalisation, application et décrémentation des altérations d'état
│   ├── combat-units.js         # Instanciation des créatures, alliés, élémentaires et invités Coop
│   ├── combat-damage.js        # Résolution des stats d'attaque, dégâts et riposte de Citadelle
│   ├── combat-engine.js        # File d'attente par vitesse, exécution des tours, IA et ciblage
│   ├── combat-coop.js          # Rencontres Coop 2v2 et écouteurs WebRTC
│   ├── combat.js               # Point d'entrée public du combat (startCombat, finishCombat)
│   ├── coop.js                 # Signalisation manuelle WebRTC, snapshots et messages Coop
│   ├── ui.js                   # Orchestration du rendu global (création, jeu, mort)
│   ├── ui-shared.js            # Composants HTML réutilisables (cartes d'action, zones, attaques)
│   ├── ui-actions.js           # Rendu des onglets Actions et Classes / métiers
│   ├── ui-inventory.js         # Rendu des onglets Commerce et Équipement & Inventaire
│   ├── ui-combat.js            # Rendu des onglets Combat, alliés et Stats combat
│   └── ui-legacy.js            # Rendu de l'onglet Héritage
└── tests/
    ├── game.spec.js            # Point d'entrée de la suite Playwright
    ├── helpers/
    │   └── test-utils.js       # Utilitaires de test (reset, patchSave, startNewRun)
    └── suites/
        ├── actions-economy.js  # Tests actions, entraînements, forgeron, commerce et inventaire
        ├── classes-jobs.js     # Tests classes, évolutions, équipements de départ et métiers
        ├── combat-statuses.js  # Tests combat, emplacements d'attaques et altérations d'état
        ├── lifecycle-ui.js     # Tests cycle de vie, sauvegarde et rendu UI
        ├── progression-legacy.js # Tests héritage, progression historique et migration
        └── unlocks-all.js      # Vérification exhaustive de tous les déblocages
```