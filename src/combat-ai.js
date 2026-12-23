import { ATTACKS, ENEMY_ATTACKS } from "./game-data.js";
import { attackById } from "./catalog.js";
import { save, combat } from "./state.js";
import { deadlyAge } from "./formulas.js";
import { computeAttackStatsForAlly } from "./combat-damage.js";

/** L'automatisation ne dépense plus d'années dès qu'elles feraient entrer le personnage dans l'âge mortel. */
function isAgeCostSafe(ally, attack) {
  return !attack.ageCost || !ally.isPlayer || save.run.age + attack.ageCost < deadlyAge();
}

/** Choisit l'attaque et la cible d'un allié automatisé : soin d'urgence, puis meilleure attaque offensive. */
export function chooseAutoAttackForAlly(allyIndex) {
  const c = combat;
  const ally = c.allies[allyIndex];
  const livingEnemies = c.enemies.filter(e => e.hp > 0);
  const target = c.enemies[c.selectedTarget]?.hp > 0
    ? c.enemies[c.selectedTarget]
    : (livingEnemies[0] || c.enemies[0]);

  const rawIds = (ally.attacks || []).filter(Boolean);
  const pool = rawIds.length ? rawIds : ["punch"];
  const usable = pool
    .map(id => attackById(id))
    .filter(a => a && isAgeCostSafe(ally, a) && computeAttackStatsForAlly(ally, a).check.available);

  const someoneHurt = c.allies.some(u => u.hp > 0 && u.hp < u.maxHp * 0.45);
  const healAtk = someoneHurt ? usable.find(x => x.type === "heal") : null;
  if (healAtk) return { attack: healAtk, targetIndex: c.enemies.indexOf(target) };

  const offensive = usable.filter(x => x.type !== "heal" && x.type !== "buff");
  if (offensive.length && target) {
    let best = { attack: offensive[0], targetIndex: c.enemies.indexOf(target), score: -Infinity };
    for (const atk of offensive) {
      const { stats } = computeAttackStatsForAlly(ally, atk);
      for (const e of livingEnemies) {
        const eIdx = c.enemies.indexOf(e);
        const mult = Math.max(0.1, 1 - (e.res?.[atk.damage] || 0) / 100);
        const score = stats.power * mult;
        if (score > best.score) {
          best = { attack: atk, targetIndex: eIdx, score };
        }
      }
    }
    return best;
  }

  return { attack: usable[0] || ATTACKS[0], targetIndex: c.enemies.indexOf(target) };
}

const pickRandom = list => list[Math.floor(Math.random() * list.length)];

/** Choisit l'attaque d'un ennemi, avec une chance de soigner un équipier blessé. */
export function chooseEnemyAttack(c, enemy) {
  const attackPool = (enemy.attacks || []).map(id => ENEMY_ATTACKS[id]).filter(Boolean);
  const hasInjured = c.enemies.some(u => u.hp > 0 && u.hp < u.maxHp * 0.55);
  const heals = attackPool.filter(a => a.type === "heal");
  if (hasInjured && heals.length && Math.random() < 0.45) return pickRandom(heals);
  const others = attackPool.filter(a => a.type !== "heal");
  return pickRandom(others.length ? others : attackPool) || ENEMY_ATTACKS.bite;
}
