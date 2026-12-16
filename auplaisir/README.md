# Au Plaisir · aperçu sur yanislasne.fr/auplaisir

Pour passer sur au-plaisir-restaurant.fr : retirer la balise `robots noindex` et remettre les URL `og:` sur le domaine du restaurant.

Nouvelle version du site du restaurant Au Plaisir (2 rue du Marronnier, 18130 Raymond).
Site statique sans build : `index.html`, `style.css`, `script.js`, photos dans `img/`.

- Couleurs de la charte : vert sapin `#24442F`, crème `#FFFBF0`, ocre `#B6741A`, ardoise `#4C6971`.
- Typos : Fraunces (titres) et Manrope (texte), via Google Fonts.
- Le badge « Ouvert maintenant » et la ligne « aujourd'hui » des horaires sont calculés
  à l'heure de Paris dans `script.js` (objet `H`) : à mettre à jour si les horaires changent,
  en même temps que le tableau dans `index.html` et le bloc JSON-LD.
