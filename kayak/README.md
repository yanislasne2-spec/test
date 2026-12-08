# KAYAK'EAU'BéMé : course de kayak à dessiner

Jeu de kayak gratuit dans le navigateur, sans build : ouvrir `kayak/index.html` via un serveur (GitHub Pages : `/kayak/`).

- **Tableau à dessin** : trace une rivière (boucle ou A → B), règle largeur, courant, rapides & rochers, portes de slalom, échelle, tours. Enregistrer, partager par lien.
- **Course 3D** (Three.js, `vendor/`) : courant qui pousse, rapides plus rapides et pleins de rochers, berges, portes (+2 s piquet touché, +50 s porte ratée), 5 rivaux IA, fantôme de ton meilleur passage, minicarte.
- **Modes** : dessine & pagaie, défi du jour (même rivière pour tout le monde ce jour-là), slalom, descente, sprint 200 m, kayak-cross, jeu à deux en écran partagé (duel ou à deux contre l'IA, clavier / manettes / tactile), rivières célèbres.
- **Biomes** : forêt alpine, volcan (rivière de lave, braises, volcan fumant), lagon tropical (eau turquoise, plages, palmiers).
- **Atelier / garage / boutique** : 10 coques (slalom, descente, C1, sit-on-top, mer, paddle, va'a, raft, baignoire, or), couleurs, gouttes gagnées en course, récompense quotidienne.

Commandes : Z/W/↑ pagayer, Q/A/D ou ←/→ tourner, S/↓ freiner, Espace sprint, C caméra, Échap pause. Manette et tactile gérés.
Tout est sauvegardé en `localStorage` (clé `pagaie-v1`). Code : `js/app.js` (écrans), `js/board.js` (tableau), `js/course.js` (géométrie), `js/world.js` (3D), `js/race.js` (physique, IA, HUD).
