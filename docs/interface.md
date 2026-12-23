# Guide de l'interface : le plateau

Retry RPG est un jeu rapide : on enchaîne des dizaines d'actions par minute. L'interface est donc un **plateau**, au sens d'un plateau de jeu : tout ce qui sert souvent est posé dessus, à sa place, à un clic. Une évolution réussie laisse le plateau aussi dense, aussi stable et aussi immédiat qu'avant.

Trois propriétés, à vérifier pour chaque changement :

* **Un clic.** Une action fréquente se joue directement depuis sa tuile et le plateau reste affiché.
* **Une place fixe.** Une tuile garde sa position d'une année à l'autre, car le joueur clique de mémoire. Un contenu qui grandit se resserre dans sa propre colonne.
* **L'effet visible.** Ce qu'une action coûte et rapporte se lit avant le clic ; ce qu'elle a changé se lit après.

## Où placer un nouvel élément

| Nature de l'élément | Place | Module |
| :--- | :--- | :--- |
| Action jouée souvent | Tuile dans une famille existante | `ui-actions.js` (ou `work-activities.js` pour un métier) |
| Lieu où explorer ou combattre | Entrée de `ZONES` ; la colonne Zones l'affiche seule | `game-data.js` |
| Objet à utiliser, vendre ou acheter | Ligne du Sac ou du Marché | `ui-inventory.js` |
| Allié | Ligne du Groupe | `ui-group.js` |
| Consultation, réglage, comparaison | Panneau de la colonne de droite | un module `ui-<nom>.js` et `PANELS` dans `ui.js` |
| État permanent du personnage | Barre du haut, s'il change une décision à chaque tour | `ui-status.js` |
| Événement passé | Entrée du journal (`log()`), plus `notify()` s'il est rare et important | couche 3 |
| Décision irréversible | `confirmDialog()` | couche 3 |

La colonne de droite accueille un panneau à la fois et le plateau reste jouable à côté. En combat, le combat prend la place du plateau et son journal celle de la colonne de droite.

## Ajouter une action

1. Renvoyer l'entrée depuis sa famille avec `name`, `description` et `extra` complets : ils alimentent la barre du bas et « Tout voir ».
2. Donner `gains` (`{ statistique: valeur }`) : ils s'affichent sur la tuile et permettent le surlignage par statistique. Donner `price` si l'action coûte ou rapporte de l'or, `xp` si elle suit une maîtrise (le fond de la tuile se remplit), `instant` si elle ne prend pas d'année.
3. Ajouter un nom court dans `SHORT_NAMES` quand `name` dépasse une quinzaine de caractères. Le titre de la famille donne déjà le contexte : « Feu » suffit sous « Études ».
4. Placer l'action en fin de liste, pour que les touches et positions existantes ne bougent pas.

Terminé quand la tuile est lisible à 1366 × 768, que son détail apparaît au survol et que ×10 la répète en s'arrêtant sur une maladie. Une action annuelle jouée par `play()` dans `app.js` obtient la répétition et « Refaire » sans autre code.

## Ajouter un panneau

1. Écrire `<nom>PanelMarkup()` dans son module, avec des blocs `.section`, et l'enregistrer dans `PANELS` (`ui.js`) et `MENUS` (`ui-status.js`).
2. Garder dans `uiState` ce qui relève de l'affichage (filtre, sélection) ; seule une donnée de jeu entre dans `save`.
3. Marquer d'un `data-keep-value="<id>"` les champs dont la saisie doit survivre à un rendu, et d'un `data-keep-scroll="<id>"` les zones qui défilent.

Terminé quand le panneau tient dans 350 px et à 360 px de large, que Échap le ferme et que la barre des menus garde une seule ligne à 1366 px avec une maladie affichée.

Un contenu déjà visible sur le plateau d'ordinateur, mais absent sur téléphone, se déclare `phone` dans `MENUS` (exemple : Sac).

## Débordement

`fitColumn()` (`ui-board.js`) applique la règle : tuiles normales, puis fines, puis « Tout voir » pour le surplus. Restent visibles les favoris, puis les actions possibles. Une nouvelle colonne passe par elle avec sa propre capacité. Le Groupe suit la même logique avec `CREW_ROWS`. Sac, Marché et panneaux défilent dans leur cadre.

Les capacités ne sont pas arbitraires : 7 tuiles normales et 10 fines occupent la même hauteur, celle qui laisse le Sac et le Marché utilisables à 1366 × 768. Les changer impose de recalculer les deux.

## Clavier

Un raccourci est un attribut `data-key` sur un bouton : le gestionnaire de `app.js` clique dessus. Les familles suivent les rangées d'un clavier AZERTY (`AZERTYU` Études, `QSDF` Entraînement, `WXCVB` Travail, `GHJKL` Repos), les chiffres vont aux zones et les lettres restantes aux menus. **Les 26 lettres sont prises** : un nouveau menu s'ouvre à la souris ou prend un signe de ponctuation. En combat, les lettres `AZER`, `P` et les chiffres sont réattribués.

## Apparence

Les couleurs portent un sens et viennent des variables de `:root` :

| Couleur | Sens |
| :--- | :--- |
| Doré (`--gold`) | Or, et l'action principale d'un bloc : une seule par bloc |
| Vert (`--accent`) | Gain, amélioration, allié présent |
| Corail (`--danger`) | Perte, manque, prérequis non rempli |
| Teinte de colonne (`--study`, `--train`, `--work`, `--rest`, `--zone`) | Famille d'actions, reconnaissable sans lire |
| Violet (`--partner`) | L'autre joueur du duo |

Le reste est gris sombre. Les espacements valent 3 à 10 px, les coins 3 px ; le texte fait 13 à 14 px dans la police condensée embarquée. Les blocs se distinguent par leur fond.

Textes : un verbe sur les boutons (« Équiper », « Recruter : 220 po »), le chiffre exact plutôt qu'un adjectif, la même unité partout (`po`, `mana`, `an`). Un bouton indisponible dit ce qui manque.

## Combat

Le joueur doit pouvoir dire qui a agi, sur qui et avec quel effet sans lire le journal. Toute nouvelle façon d'agir passe donc par `recordTurn()` et `nameAction()` (`combat-recap.js`), qui alimentent le bandeau du tour. Une unité affiche sa nature : Vous, Mercenaire, Invocation ou Joueur 2. Une attaque annonce ses dégâts attendus avec les fonctions de calcul du combat.

## Décisions prises pour la suite

Validées par l'auteur du jeu le 23 décembre 2026, à appliquer lors de leur développement :

* **Codex** : panneau qui liste ce que la lignée a rencontré (monstres, objets, alliés, zones, attaques, classes et métiers, altérations). Il est **conservé d'une vie à l'autre**, donc dans `save.legacy`. Ce qui reste à découvrir apparaît comme un nombre, sans révéler de nom.
* **Quêtes** : chasse, livraison, exploration ou paiement, contre de l'or, un objet ou les deux. Troisième volet du bas, à côté du Sac et du Marché : objectif, avancement, récompense et un seul bouton par ligne. Les quêtes en cours sont **perdues à la mort**, donc dans `save.run`.
* **Mort et renaissance** : un seul écran, le bilan à gauche et le choix de la nouvelle vie à droite, avec le dernier choix repris.

## Vérifier un changement d'interface

1. `npx playwright test game architecture -g "Plateau|Architecture|phone"` : colonnes à place fixe, raccourcis uniques, panneaux sans débordement, styles en ligne.
2. Regarder une capture à 1366 × 768 et une à 390 × 844, avec une partie avancée (métier Forgeron, une dizaine d'équipements, plusieurs alliés) et en combat à plusieurs. Les tests ne voient ni un texte coupé ni une tuile illisible.

Terminé quand les deux captures montrent des textes entiers aux endroits qui comptent : noms, coûts, gains et boutons.
