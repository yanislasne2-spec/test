// Données du jeu : bateaux, rivières célèbres, rivaux, sauvegarde locale.

// ---------- coques ----------
// vmax en m/s (eau calme), accel, turn (rad/s), grip (amortissement latéral), stab (résiste aux chocs), len/wid en mètres
export const HULLS = {
  slalom:   { name: "Kayak de slalom", short: "Slalom K1", desc: "Court et vif : tourne sur place.", vmax: 6.2, accel: 3.4, turn: 2.5, grip: 3.2, stab: .55, len: 3.5, wid: .62, seat: "sit", blade: "double", price: 0 },
  descente: { name: "Kayak de descente", short: "Descente K1", desc: "Long et rapide en ligne droite.", vmax: 7.1, accel: 3.0, turn: 1.75, grip: 4.2, stab: .6, len: 4.5, wid: .55, seat: "sit", blade: "double", price: 0 },
  canoe:    { name: "Canoë C1", short: "Canoë C1", desc: "À genoux, pagaie simple. Puissant.", vmax: 6.5, accel: 3.6, turn: 2.0, grip: 3.6, stab: .7, len: 3.9, wid: .7, seat: "kneel", blade: "single", price: 0 },
  sitontop: { name: "Sit-on-top", short: "Sit-on-top", desc: "Large et stable : idéal pour débuter.", vmax: 5.6, accel: 3.0, turn: 2.1, grip: 3.4, stab: .9, len: 3.2, wid: .8, seat: "sit", blade: "double", price: 0 },
  mer:      { name: "Kayak de mer", short: "Kayak de mer", desc: "Très long, file droit, vitesse de pointe.", vmax: 7.5, accel: 2.6, turn: 1.45, grip: 4.8, stab: .75, len: 5.2, wid: .58, seat: "sit", blade: "double", price: 1500 },
  sup:      { name: "Stand-up paddle", short: "Paddle", desc: "Debout sur la planche, gare aux chocs.", vmax: 5.9, accel: 3.1, turn: 2.2, grip: 3.0, stab: .45, len: 3.4, wid: .8, seat: "stand", blade: "single", price: 2000 },
  vaa:      { name: "Va'a polynésienne", short: "Va'a", desc: "Pirogue à balancier, rapide et stable.", vmax: 7.4, accel: 2.9, turn: 1.6, grip: 4.6, stab: .95, len: 5.6, wid: .5, seat: "sit", blade: "single", price: 4000 },
  raft:     { name: "Raft", short: "Raft", desc: "Indestructible, rebondit sur tout.", vmax: 5.3, accel: 3.0, turn: 1.9, grip: 2.6, stab: 1.0, len: 3.4, wid: 1.6, seat: "sit", blade: "single", price: 3000 },
  bain:     { name: "Baignoire", short: "Baignoire", desc: "Personne ne sait pourquoi elle va si vite.", vmax: 6.8, accel: 3.8, turn: 2.4, grip: 3.0, stab: .8, len: 1.8, wid: .85, seat: "sit", blade: "double", price: 5000 },
  or:       { name: "Kayak d'or", short: "Kayak d'or", desc: "Le bateau des champions. Le meilleur partout.", vmax: 7.6, accel: 3.7, turn: 2.3, grip: 4.4, stab: .8, len: 4.0, wid: .6, seat: "sit", blade: "double", price: 10000, gold: true },
  k2:       { name: "Kayak tandem K2", short: "Tandem K2", desc: "Deux pagayeurs : un à l'avant, un à l'arrière.", vmax: 6.15, accel: 3.0, turn: 1.45, grip: 4.4, stab: .85, len: 5.4, wid: .6, seat: "sit", blade: "double", price: 0, tandem: true },
};
// Version plus nerveuse : plus de vitesse, d'accélération et surtout de rotation.
for (const h of Object.values(HULLS)) { h.vmax *= 1.25; h.accel *= 1.6; h.turn *= 1.5; }

export const BIOMES = {
  foret: { name: "Forêt alpine", short: "Forêt", emoji: "🌲" },
  lave: { name: "Volcan de lave", short: "Lave", emoji: "🌋" },
  tropical: { name: "Lagon tropical", short: "Tropical", emoji: "🌴" },
  banquise: { name: "Banquise polaire", short: "Banquise", emoji: "❄️" },
  canyon: { name: "Canyon du désert", short: "Canyon", emoji: "🏜️" },
  marais: { name: "Marais des lucioles", short: "Marais", emoji: "🌙" },
  automne: { name: "Forêt d'automne", short: "Automne", emoji: "🍁" },
  sakura: { name: "Vallée des cerisiers", short: "Cerisiers", emoji: "🌸" },
};

export const HULL_ORDER = ["slalom", "descente", "canoe", "sitontop", "mer", "sup", "vaa", "raft", "bain", "or"];

export const PALETTE = ["#FF7A1A", "#F0553A", "#FFC83D", "#3BD67F", "#2BD4C4", "#2F7CF6", "#8A5CF6", "#FF5C9A", "#F4F1EA", "#1E2428", "#6B4A2E", "#9AA5A8"];

export const COLOR_PARTS = [
  ["hull", "Coque"], ["deck", "Pont"], ["stripe", "Bande"], ["accent", "Motif"], ["accent2", "Motif 2"], ["vest", "Gilet"], ["helmet", "Casque"], ["paddle", "Pagaie"],
];

export function defaultBoat(hull = "slalom") {
  return { id: "b" + Date.now().toString(36), hull, name: "Mon kayak", num: "7", stripe: true, pattern: "uni",
    colors: { hull: "#FF7A1A", deck: "#F4F1EA", stripe: "#1E2428", accent: "#FFC83D", accent2: "#1E2428", vest: "#FFC83D", helmet: "#F0553A", paddle: "#1E2428" } };
}

// Bateaux offerts au départ
export const STARTER_BOATS = [
  { id: "s1", hull: "slalom", name: "Fusée", num: "7", stripe: true, colors: { hull: "#FF7A1A", deck: "#F4F1EA", stripe: "#1E2428", vest: "#FFC83D", helmet: "#F0553A", paddle: "#1E2428" } },
  { id: "s2", hull: "descente", name: "Flèche", num: "12", stripe: true, colors: { hull: "#2F7CF6", deck: "#F4F1EA", stripe: "#FFC83D", vest: "#F0553A", helmet: "#F4F1EA", paddle: "#1E2428" } },
  { id: "s3", hull: "canoe", name: "Castor", num: "3", stripe: false, colors: { hull: "#3BD67F", deck: "#1E2428", stripe: "#FFC83D", vest: "#FF7A1A", helmet: "#2F7CF6", paddle: "#6B4A2E" } },
  { id: "s4", hull: "sitontop", name: "Pépère", num: "21", stripe: false, colors: { hull: "#FFC83D", deck: "#FFC83D", stripe: "#F0553A", vest: "#F0553A", helmet: "#F4F1EA", paddle: "#9AA5A8" } },
];

// ---------- rivaux (kayakistes simulés) ----------
export const RIVALS = [
  ["Lou", "#F0553A"], ["Malo", "#2F7CF6"], ["Inès", "#FF5C9A"], ["Tao", "#3BD67F"], ["Jade", "#8A5CF6"], ["Nils", "#FFC83D"],
  ["Aya", "#2BD4C4"], ["Hugo", "#F4F1EA"], ["Rose", "#FF7A1A"], ["Sacha", "#9AA5A8"], ["Lina", "#6B4A2E"], ["Yann", "#1E2428"],
];

// ---------- rivières célèbres (inventées) ----------
// Les tracés sont générés à partir d'une graine : ils sont toujours identiques.
export const PRESETS = [
  { id: "lac", name: "Lac du Matin", blurb: "Eau plate, grande boucle. Parfait pour débuter.", mode: "loop", gen: "loop", seed: 11, width: 22, current: 0, rapids: 0, gates: 0, laps: 2, size: 1.0, biome: "foret" },
  { id: "stade", name: "Stade d'eau vive", blurb: "Le bassin des pros : courant fort et vagues partout.", mode: "loop", gen: "loop", seed: 27, width: 15, current: 60, rapids: 55, gates: 12, laps: 1, size: 0.75, biome: "foret" },
  { id: "gorges", name: "Gorges sauvages", blurb: "Une longue descente entre les falaises, pleine de rapides.", mode: "ab", gen: "ab", seed: 5, width: 14, current: 70, rapids: 80, gates: 0, laps: 1, size: 1.15, cliffs: 1, biome: "foret" },
  { id: "volcan", name: "Coulée du Volcan", blurb: "Descends une rivière de lave en fusion. Kayak ignifugé fourni.", mode: "ab", gen: "ab", seed: 77, width: 15, current: 65, rapids: 60, gates: 0, laps: 1, size: 1.1, cliffs: .6, biome: "lave" },
  { id: "lagon", name: "Lagon des Palmiers", blurb: "Eau turquoise, plages de sable et palmiers. Le paradis.", mode: "loop", gen: "loop", seed: 52, width: 20, current: 25, rapids: 15, gates: 0, laps: 2, size: 1.1, biome: "tropical" },
  { id: "meandres", name: "Méandres tranquilles", blurb: "Grandes courbes et eau calme dans la campagne.", mode: "ab", gen: "meander", seed: 8, width: 18, current: 30, rapids: 10, gates: 0, laps: 1, size: 1.1, biome: "foret" },
  { id: "enfer", name: "Anneau de Feu", blurb: "Une boucle de lave qui serpente au pied du volcan.", mode: "loop", gen: "loop", seed: 13, width: 14, current: 45, rapids: 40, gates: 0, laps: 2, size: .9, wiggle: 1.5, biome: "lave" },
  { id: "serpent", name: "Le Serpent", blurb: "Une boucle qui tourne sans arrêt. Pour les pilotes.", mode: "loop", gen: "loop", seed: 91, width: 13, current: 35, rapids: 25, gates: 0, laps: 2, size: 0.9, wiggle: 1.6, biome: "foret" },
  { id: "glacier", name: "Torrent du Glacier", blurb: "Étroit, pentu, des rochers partout. Accroche-toi.", mode: "ab", gen: "ab", seed: 44, width: 11, current: 95, rapids: 100, gates: 0, laps: 1, size: 0.95, cliffs: 1.4, biome: "foret" },
  { id: "olympique", name: "Bassin olympique", blurb: "Un canal artificiel rapide et technique.", mode: "ab", gen: "ab", seed: 63, width: 15, current: 65, rapids: 45, gates: 18, laps: 1, size: 0.8, biome: "foret" },
  { id: "delta", name: "Delta des Îles", blurb: "Une grande boucle large et rapide autour des îles.", mode: "loop", gen: "loop", seed: 120, width: 26, current: 20, rapids: 15, gates: 0, laps: 2, size: 1.35, biome: "tropical" },
  { id: "mangrove", name: "Rapides de la Mangrove", blurb: "Une descente tropicale à toute allure sous les palmiers.", mode: "ab", gen: "ab", seed: 31, width: 14, current: 60, rapids: 55, gates: 10, laps: 1, size: 1, biome: "tropical" },
  { id: "fjord", name: "Fjord des Glaces", blurb: "Entre deux falaises gelées, des blocs de glace dérivent au fil du courant.", mode: "ab", gen: "ab", seed: 211, width: 15, current: 60, rapids: 50, gates: 0, laps: 1, size: 1.1, cliffs: 1.2, biome: "banquise" },
  { id: "banquise", name: "Banquise d'Argent", blurb: "Une grande boucle sous un soleil rasant, chez les manchots.", mode: "loop", gen: "loop", seed: 223, width: 20, current: 20, rapids: 15, gates: 0, laps: 2, size: 1.05, biome: "banquise" },
  { id: "polaire", name: "Torrent Polaire", blurb: "Étroit et glacé : la neige tombe, les rapides cognent.", mode: "ab", gen: "ab", seed: 237, width: 12, current: 85, rapids: 85, gates: 0, laps: 1, size: .95, cliffs: .8, biome: "banquise" },
  { id: "grandcanyon", name: "Grand Canyon Rouge", blurb: "Une descente vertigineuse au fond des falaises de grès.", mode: "ab", gen: "ab", seed: 241, width: 15, current: 70, rapids: 60, gates: 0, laps: 1, size: 1.2, cliffs: 1.7, biome: "canyon" },
  { id: "oasis", name: "Oasis Mirage", blurb: "Une boucle d'eau verte au milieu des mesas et des cactus.", mode: "loop", gen: "loop", seed: 251, width: 19, current: 25, rapids: 20, gates: 0, laps: 2, size: 1.05, biome: "canyon" },
  { id: "coyote", name: "Gorges du Coyote", blurb: "Virages serrés et eau rapide entre les rochers rouges.", mode: "loop", gen: "loop", seed: 263, width: 13, current: 50, rapids: 45, gates: 0, laps: 2, size: .9, wiggle: 1.5, cliffs: .8, biome: "canyon" },
  { id: "lucioles", name: "Marais des Lucioles", blurb: "La nuit tombe sur le bayou : suis les lucioles et les lanternes.", mode: "loop", gen: "loop", seed: 271, width: 17, current: 20, rapids: 10, gates: 0, laps: 2, size: 1, wiggle: 1.2, biome: "marais" },
  { id: "bayou", name: "Bayou Brumeux", blurb: "Méandres sous les saules, la brume monte de l'eau noire.", mode: "ab", gen: "meander", seed: 283, width: 16, current: 35, rapids: 20, gates: 0, laps: 1, size: 1.1, biome: "marais" },
  { id: "doree", name: "Vallée Dorée", blurb: "Les érables flamboient, les feuilles tombent sur l'eau.", mode: "ab", gen: "meander", seed: 293, width: 17, current: 35, rapids: 20, gates: 0, laps: 1, size: 1.1, biome: "automne" },
  { id: "erables", name: "Érables en Feu", blurb: "Une boucle rapide à travers la forêt rousse.", mode: "loop", gen: "loop", seed: 307, width: 15, current: 40, rapids: 35, gates: 0, laps: 2, size: .95, wiggle: 1.3, biome: "automne" },
  { id: "cerisiers", name: "Rivière des Cerisiers", blurb: "Pétales roses, lanternes de pierre et portiques rouges.", mode: "ab", gen: "ab", seed: 311, width: 15, current: 50, rapids: 35, gates: 0, laps: 1, size: 1.05, cliffs: .4, biome: "sakura" },
  { id: "jardin", name: "Jardin Flottant", blurb: "Une boucle paisible entre bambous et pavillons.", mode: "loop", gen: "loop", seed: 331, width: 18, current: 25, rapids: 15, gates: 0, laps: 2, size: 1, biome: "sakura" },
  { id: "aurore", name: "Lac de l'Aurore", blurb: "Une grande boucle tranquille sous les sapins enneigés.", mode: "loop", gen: "loop", seed: 433, width: 21, current: 10, rapids: 5, gates: 0, laps: 2, size: 1.05, biome: "banquise" },
  { id: "corail", name: "Récif de Corail", blurb: "Eau claire et virages doux entre les îlots de sable.", mode: "loop", gen: "loop", seed: 409, width: 18, current: 25, rapids: 20, gates: 0, laps: 2, size: 1, wiggle: 1.3, biome: "tropical" },
  { id: "moulin", name: "Rivière du Moulin", blurb: "Le courant forcit entre les granges et les champs de citrouilles.", mode: "ab", gen: "ab", seed: 449, width: 15, current: 55, rapids: 45, gates: 0, laps: 1, size: 1.05, cliffs: .5, biome: "automne" },
  { id: "cypres", name: "Labyrinthe des Cyprès", blurb: "Une boucle tortueuse et brumeuse : ne perds pas le fil.", mode: "loop", gen: "loop", seed: 443, width: 14, current: 30, rapids: 20, gates: 0, laps: 2, size: .9, wiggle: 1.6, biome: "marais" },
  { id: "cascades", name: "Cascades d'Émeraude", blurb: "Une descente sauvage de rapide en rapide sous les falaises.", mode: "ab", gen: "ab", seed: 401, width: 13, current: 75, rapids: 70, gates: 0, laps: 1, size: 1.05, cliffs: 1, biome: "foret" },
  { id: "chenal", name: "Chenal des Pros", blurb: "Des portes à enchaîner dans un courant qui ne pardonne pas.", mode: "ab", gen: "ab", seed: 461, width: 14, current: 70, rapids: 55, gates: 14, laps: 1, size: .85, biome: "foret" },
  { id: "iceberg", name: "Passe des Icebergs", blurb: "Étroite et rapide, entre deux murs de glace.", mode: "ab", gen: "ab", seed: 463, width: 13, current: 75, rapids: 70, gates: 0, laps: 1, size: 1, cliffs: 1, biome: "banquise" },
  { id: "mesa", name: "Méandres de la Mesa", blurb: "De longues courbes au pied des buttes rouges.", mode: "ab", gen: "meander", seed: 439, width: 16, current: 40, rapids: 30, gates: 0, laps: 1, size: 1.1, cliffs: .9, biome: "canyon" },
  { id: "jungle", name: "Jungle Profonde", blurb: "Une descente rapide sous les lianes et les palmiers.", mode: "ab", gen: "ab", seed: 419, width: 13, current: 65, rapids: 60, gates: 0, laps: 1, size: 1, cliffs: .5, biome: "tropical" },
  { id: "bambous", name: "Torrent des Bambous", blurb: "Ça file entre les bambous et les portiques rouges.", mode: "ab", gen: "ab", seed: 457, width: 13, current: 70, rapids: 60, gates: 0, laps: 1, size: 1, cliffs: .6, biome: "sakura" },
  { id: "cendres", name: "Vallée des Cendres", blurb: "Des méandres de lave sous un ciel de braise.", mode: "ab", gen: "meander", seed: 421, width: 15, current: 45, rapids: 40, gates: 0, laps: 1, size: 1.05, biome: "lave" },
  { id: "magma", name: "Chaudron de Magma", blurb: "Une boucle serrée qui bouillonne au cœur du volcan.", mode: "loop", gen: "loop", seed: 431, width: 13, current: 55, rapids: 50, gates: 0, laps: 2, size: .9, wiggle: 1.7, biome: "lave" },
];

// ---------- championnats ----------
// six coupes de quatre rivières : des points à chaque arrivée, un trophée selon le classement final
export const CUPS = [
  { id: "source", name: "Coupe Source", icon: "💧", tone: "uncommon", rivers: ["lac", "meandres", "doree", "jardin", "aurore", "corail"], blurb: "Eau calme et grandes courbes : pour se mettre en jambes." },
  { id: "ecume", name: "Coupe Écume", icon: "🫧", tone: "rare", rivers: ["lagon", "stade", "cerisiers", "lucioles", "delta", "moulin"], blurb: "Du lagon au marais de nuit, en passant par les cerisiers." },
  { id: "torrent", name: "Coupe Torrent", icon: "🌲", tone: "uncommon", rivers: ["serpent", "erables", "bayou", "cypres", "cascades", "gorges"], blurb: "Virages, brume et rapides : ça commence à secouer." },
  { id: "glacier", name: "Coupe Glacier", icon: "❄️", tone: "rare", rivers: ["banquise", "fjord", "chenal", "olympique", "iceberg", "glacier"], blurb: "Glace, falaises et torrents : accroche-toi à ta pagaie." },
  { id: "soleil", name: "Coupe Soleil", icon: "☀️", tone: "epic", rivers: ["oasis", "mesa", "jungle", "mangrove", "bambous", "grandcanyon"], blurb: "Des tropiques au désert, sous un soleil de plomb." },
  { id: "volcan", name: "Coupe Volcan", icon: "🌋", tone: "legend", rivers: ["cendres", "coyote", "polaire", "magma", "enfer", "volcan"], blurb: "La coupe des champions, jusqu'à la coulée de lave." },
];
// niveaux de difficulté : pace = allure des rivaux, speed = vitesse de toute la course (comme les cylindrées),
// line = trajectoire à la corde, smart = usage des bonus et du sprint, ahead = lève le pied quand le rival est loin devant
export const DIFFS = [
  { id: "balade", name: "Balade", icon: "🌿", pace: .84, speed: .94, line: .15, smart: .25, ahead: .93, coins: 1, note: "Rivaux tranquilles et course un peu plus lente : idéal pour découvrir." },
  { id: "pro", name: "Compétition", short: "Compét.", icon: "🏅", pace: 1.02, speed: 1, line: .55, smart: .6, ahead: .98, coins: 1.5, note: "Des rivaux sérieux qui prennent les virages à la corde. Gouttes ×1,5." },
  { id: "elite", name: "Élite", icon: "🔥", pace: 1.09, speed: 1.08, line: .85, smart: .85, ahead: 1, coins: 2.2, note: "Course plus rapide, rivaux sans pitié : sprint et bonus au bon moment obligatoires. Gouttes ×2,2." },
  { id: "legende", name: "Légende", icon: "👑", pace: 1.1, speed: 1.18, line: 1, smart: 1, ahead: 1, coins: 3, note: "La vitesse maximale et les meilleurs rivaux. Débloquée par un trophée en Élite. Gouttes ×3." },
  { id: "miroir", name: "Miroir", icon: "🪞", pace: 1.09, speed: 1.08, line: .85, smart: .85, ahead: 1, coins: 2.6, mirror: true, note: "Les rivières à l'envers, rivaux de niveau Élite. Débloqué par un trophée en Légende. Gouttes ×2,6." },
];
export const CUP_CLASSES = DIFFS;
export const diffById = id => DIFFS.find(d => d.id === id) || DIFFS[1];
export const CUP_POINTS = [15, 12, 10, 8, 7, 6, 5, 4];

// ---------- modes ----------
export const MODES = [
  { id: "cups", title: "Championnats", text: "Six coupes de six rivières, cinq niveaux de difficulté : des points à chaque course, un trophée au bout.", tag: "Nouveau", art: { preset: "grandcanyon" } },
  { id: "draw", title: "Dessine & pagaie", text: "Trace une rivière sur le tableau et descends-la tout de suite.", tag: "Tableau", art: { preset: "serpent" } },
  { id: "online", title: "Duo en ligne", text: "Un kayak tandem, deux PC : l'un pagaie à l'avant, l'autre à l'arrière.", tag: "En ligne", art: { preset: "gorges" } },
  { id: "duo", title: "À deux", text: "Écran partagé : duel ou à deux contre les rivaux. Clavier, manettes ou tactile.", tag: "2 joueurs", art: { preset: "stade" } },
  { id: "manette", title: "Manette téléphone", text: "Scanne le QR code : ton téléphone devient la manette.", tag: "Téléphone", art: { preset: "lac" } },
  { id: "daily", title: "Défi du jour", text: "Une nouvelle rivière par jour, ton fantôme à battre.", tag: "Quotidien", art: { daily: true } },
  { id: "volcan", title: "Rivière de lave", text: "Le biome volcan : lave en fusion, braises et ciel rouge.", tag: "Biome", art: { preset: "volcan" } },
  { id: "lagon", title: "Lagon tropical", text: "Le biome tropical : eau turquoise, sable et palmiers.", tag: "Biome", art: { preset: "lagon" } },
  { id: "descente", title: "Descente", text: "De A à B, toujours plus vite, contre cinq rivaux.", art: { preset: "gorges" } },
  { id: "sprint", title: "Sprint 200 m", text: "Ligne droite, eau plate, cinq couloirs. Pure puissance.", art: { sprint: true } },
  { id: "cross", title: "Kayak-cross", text: "Quatre bateaux, départ groupé, contacts autorisés.", art: { preset: "glacier" } },
  { id: "rivers", title: "Rivières célèbres", text: "Trente-six parcours dans huit biomes, de la banquise au canyon.", art: { preset: "delta" } },
];

// ---------- sauvegarde ----------
const KEY = "pagaie-v1";
const DEF = { coins: 300, boats: STARTER_BOATS, sel: "s1", owned: ["slalom", "descente", "canoe", "sitontop"], rivers: [], draft: null,
  times: {}, ghosts: {}, cups: {}, stats: { races: 0, wins: 0, meters: 0, seconds: 0, gates: 0, podiums: 0 }, reward: { last: "", streak: 0 }, settings: { cam: 0, diff: "pro" } };
let S;
export function load() {
  try { S = Object.assign(structuredClone(DEF), JSON.parse(localStorage.getItem(KEY) || "{}")); }
  catch { S = structuredClone(DEF); }
  S.stats = Object.assign(structuredClone(DEF.stats), S.stats);
  return S;
}
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch {
    // plein : on vide les fantômes les plus anciens
    const k = Object.keys(S.ghosts); if (k.length) { delete S.ghosts[k[0]]; save(); }
  }
}
export const state = () => S;
export function selectedBoat() { return S.boats.find(b => b.id === S.sel) || S.boats[0]; }
export function addCoins(n) { S.coins = Math.max(0, Math.round(S.coins + n)); save(); document.dispatchEvent(new Event("coins")); }

export function recordTime(key, entry) {
  const list = (S.times[key] ||= []);
  list.push(entry); list.sort((a, b) => a.t - b.t); list.length = Math.min(list.length, 10);
  save();
  return list.indexOf(entry);
}
export function bestTime(key) { return S.times[key]?.[0]?.t ?? null; }

export function fmt(t, dec = 2) {
  if (t == null || !isFinite(t)) return "—";
  const m = Math.floor(t / 60), s = t - m * 60;
  return (m ? m + ":" + (s < 10 ? "0" : "") : "") + s.toFixed(dec);
}
export function todayStr(d = new Date()) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
