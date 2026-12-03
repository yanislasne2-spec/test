// Bibliothèque de départ. Une ligne par exercice : [nom, groupe].
// Fourchette de reps par défaut : 8–12, incrément 2,5 kg (modifiable dans l'appli pour chaque exercice).
const GROUPS = ["Pectoraux", "Dos", "Épaules", "Biceps", "Triceps", "Jambes", "Fessiers", "Mollets", "Abdos", "Autre"];

const SEED_EXERCISES = [
  ["Développé couché barre", "Pectoraux"],
  ["Développé couché haltères", "Pectoraux"],
  ["Développé incliné barre", "Pectoraux"],
  ["Développé incliné haltères", "Pectoraux"],
  ["Écarté à la poulie", "Pectoraux"],
  ["Pec deck", "Pectoraux"],
  ["Dips", "Pectoraux"],

  ["Tractions", "Dos"],
  ["Tirage vertical", "Dos"],
  ["Tirage horizontal", "Dos"],
  ["Rowing barre", "Dos"],
  ["Rowing haltère", "Dos"],
  ["Pull-over à la poulie", "Dos"],
  ["Soulevé de terre", "Dos"],

  ["Développé militaire", "Épaules"],
  ["Développé haltères assis", "Épaules"],
  ["Élévations latérales", "Épaules"],
  ["Élévations latérales à la poulie", "Épaules"],
  ["Oiseau", "Épaules"],
  ["Face pull", "Épaules"],

  ["Curl barre", "Biceps"],
  ["Curl haltères", "Biceps"],
  ["Curl marteau", "Biceps"],
  ["Curl à la poulie", "Biceps"],
  ["Curl pupitre", "Biceps"],

  ["Extension triceps à la poulie", "Triceps"],
  ["Barre au front", "Triceps"],
  ["Extension nuque", "Triceps"],
  ["Dips entre bancs", "Triceps"],

  ["Squat", "Jambes"],
  ["Presse à cuisses", "Jambes"],
  ["Fentes", "Jambes"],
  ["Squat bulgare", "Jambes"],
  ["Leg extension", "Jambes"],
  ["Leg curl", "Jambes"],
  ["Soulevé de terre roumain", "Jambes"],

  ["Hip thrust", "Fessiers"],
  ["Abducteurs machine", "Fessiers"],

  ["Mollets debout", "Mollets"],
  ["Mollets assis", "Mollets"],

  ["Crunch à la poulie", "Abdos"],
  ["Relevé de jambes", "Abdos"],
];
