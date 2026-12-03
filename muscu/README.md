# Charge : suivi muscu et surcharge progressive

Appli web en noir et blanc, façon iOS (suit le mode clair ou sombre du téléphone).
Publiée avec le site sur **https://yanislasne.fr/muscu/**.

## L'installer sur iPhone
Safari → https://yanislasne.fr/muscu/ → **Partager** → **Sur l'écran d'accueil** → **Ajouter**.
Elle s'ouvre ensuite en plein écran, comme une vraie appli, et marche sans connexion.

## Fonctionnement
- **Séance** : démarre une séance vide ou **refais** une séance passée (mêmes exercices, mêmes nombres de séries).
  Pour chaque série : kg, reps, puis ✓. Les cases grisées sont l'objectif proposé : un ✓ sans rien taper le valide tel quel.
  La colonne « Précédent » rappelle la dernière fois. Un minuteur de repos se lance à chaque série validée.
  Touche le numéro d'une série pour la dupliquer ou la supprimer, et « ••• » pour déplacer, remplacer ou retirer un exercice.
- **Surcharge progressive** (double progression) : chaque exercice a une fourchette de reps (8–12 par défaut)
  et un incrément (2,5 kg, 2 kg pour les haltères).
  Si toutes les séries à la charge de travail ont atteint le haut de la fourchette, l'appli te propose de monter
  la charge et de repartir en bas de la fourchette. Sinon, même charge et +1 rep.
- **Historique** : toutes les séances, avec le détail de chaque série. On peut les modifier, les supprimer ou les refaire.
- **Progrès** : volume par semaine, et pour chaque exercice la courbe (1RM estimé, charge max ou volume),
  les records, l'objectif de la prochaine séance et tout l'historique.
- **Course** : chrono libre avec tours, ou **fractionné** (échauffement, effort, récup, répétitions) avec un anneau,
  un bip à chaque changement et 3 bips avant (coupe le mode silencieux). L'écran reste allumé pendant la course.
  À la fin : distance, ressenti et notes. L'appli calcule l'allure et la vitesse, et affiche les km par semaine et tes records.
- **Moi** :
  - **Poids** : pesées, courbe, évolution sur 30 jours, objectif de poids avec date d'arrivée estimée (tendance des 4 dernières semaines).
  - **Objectifs** : séances par semaine (affiché sur l'accueil), km par semaine, objectifs de force (ex. 100 kg × 1, 15 tractions).
  - **Exercices** : bibliothèque par groupe musculaire, ajoute les tiens, règle la fourchette de reps et l'incrément.
  - **Calcul des disques** : les disques à mettre de chaque côté de la barre (aussi dans le menu « ••• » d'un exercice).
  - Réglages : durée du repos, export et import de la sauvegarde.
- **Notes** de séance pour garder tes sensations ou tes réglages de machine.

Les données sont enregistrées sur le téléphone : exporte une sauvegarde de temps en temps.

## Modifier la liste d'exercices de départ
`data.js` : une ligne par exercice `["Nom", "Groupe"]`. Elle ne sert qu'au premier lancement.
Ensuite, on ajoute les exercices depuis l'appli.
Après une modification, change `?v=2` dans `index.html` et `sw.js`, et `VERSION` dans `sw.js`.
