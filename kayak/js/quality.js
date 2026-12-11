// Qualité graphique : quatre préréglages, le choix du joueur (enregistré sur l'appareil) et le mode Auto.
// Principe : on garde une image nette. Si l'appareil peine, on retire d'abord des détails
// (ombres, halo, herbe lointaine), et la définition ne baisse que d'un cran raisonnable.
const KEY = "kayak-gfx";
export const LEVELS = ["ultra", "haute", "moyenne", "basse"];
export const LABELS = { auto: "Auto", ultra: "Ultra", haute: "Haute", moyenne: "Moyenne", basse: "Basse" };
// pr : définition max (× pixels de l'écran) · prMin : plancher de la définition adaptative
// post : rendu HDR + halo lumineux + netteté · shadow : taille de la carte d'ombres (0 = sans)
// wake : grille de la simulation des sillages (mailles, côté en mètres)
// veg : distance d'affichage de l'herbe et des fleurs · tree : distance des arbres détaillés · far : arbres au-delà, masqués
export const PRESETS = {
  ultra:   { pr: 2,    prMin: 1,   post: true,  bloom: .42, shadow: 2048, shadowR: 70, veg: 170, tree: 260, far: 900, aniso: 16, wake: [512, 128] },
  haute:   { pr: 1.5,  prMin: .9,  post: true,  bloom: .36, shadow: 1024, shadowR: 55, veg: 120, tree: 180, far: 760, aniso: 8, wake: [384, 112] },
  moyenne: { pr: 1.25, prMin: .85, post: false, bloom: 0,   shadow: 0,    shadowR: 0,  veg: 85,  tree: 120, far: 600, aniso: 4, wake: [256, 96] },
  basse:   { pr: 1,    prMin: .75, post: false, bloom: 0,   shadow: 0,    shadowR: 0,  veg: 50,  tree: 80,  far: 430, aniso: 2, wake: [160, 80] },
};

function load() { try { return { level: "auto", fps: false, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { return { level: "auto", fps: false }; } }
export const gfx = load();
export function saveGfx(patch) { Object.assign(gfx, patch); try { localStorage.setItem(KEY, JSON.stringify(gfx)); } catch { } }

const coarse = () => matchMedia("(pointer:coarse)").matches;
// niveau retenu par le mode Auto pour cette session (il peut descendre si l'appareil peine)
let autoLevel = null;
export function autoGuess() {
  if (autoLevel) return autoLevel;
  const cores = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 8;
  if (coarse()) return mem <= 3 || cores <= 4 ? "basse" : "moyenne";
  return cores <= 2 || mem <= 2 ? "moyenne" : "haute";
}
export function setAutoLevel(l) { autoLevel = l; }
export const currentLevel = () => gfx.level === "auto" ? autoGuess() : gfx.level;
export function preset(level = currentLevel()) {
  const p = PRESETS[level] || PRESETS.haute, dpr = devicePixelRatio || 1;
  return { ...p, level, prMax: Math.min(dpr, p.pr), prMin: Math.min(dpr, p.prMin) };
}
