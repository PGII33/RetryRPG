import { ATTACKS, ENEMY_ATTACKS } from "./game-data.js";
import { attackById } from "./catalog.js";
import { save, combat } from "./state.js";
import { deadlyAge } from "./formulas.js";
import { allyHitChance, baseAllyDamage, computeAttackStatsForAlly } from "./combat-damage.js";
import { hasEnemyStatus, hasPlayerStatus } from "./combat-statuses.js";

/** L'automatisation ne dépense plus d'années dès qu'elles feraient entrer le personnage dans l'âge mortel. */
function isAgeCostSafe(ally, attack) {
  return !attack.ageCost || !ally.isPlayer || save.run.age + attack.ageCost < deadlyAge();
}

/** Une altération vaut une part des dégâts de l'attaque ; un étourdissement fait perdre un tour entier. */
const STATUS_VALUE = 0.25;
const STUN_VALUE = 0.5;
/** Vaincre un ennemi supprime ses prochains tours : bonus en part de ses PV max. */
const KILL_VALUE = 0.25;
/** Le mana des alliés ne se régénère pas en combat : chaque point ou PV dépensé pèse dans le choix. */
const COST_WEIGHT = 0.5;

function freshStatusValue(attack, enemy) {
  return (attack.status || []).reduce((sum, spec) => {
    const id = spec.id || spec;
    if (hasEnemyStatus(enemy, id)) return sum;
    return sum + (spec.chance ?? attack.statusChance ?? 1) * (id === "stun" ? STUN_VALUE : STATUS_VALUE);
  }, 0);
}

const isBadlyHurt = unit => unit.hp > 0 && unit.hp < unit.maxHp * 0.45;

/** Intérêt d'une attaque sur un ennemi : dégâts utiles, altérations nouvelles, coup fatal, vol de vie si un allié est mal en point. */
function targetScore(ally, enemy, attack, context) {
  const damage = baseAllyDamage(ally, enemy, attack, context).damage * (attack.hits || 1);
  const hitChance = Math.max(0, Math.min(1, allyHitChance(ally, enemy, context) / 100));
  const value = damage >= enemy.hp
    ? enemy.hp + enemy.maxHp * KILL_VALUE
    : damage * (1 + freshStatusValue(attack, enemy));
  const drained = combat.allies.some(isBadlyHurt) ? Math.min(enemy.hp, damage) * (attack.lifesteal || 0) : 0;
  return (value + drained) * hitChance;
}

function attackCostPenalty(ally, attack, context) {
  return (context.cost + (attack.hpCost || 0) * (ally.maxHp || 100)) * COST_WEIGHT;
}

/** Choisit l'action d'un allié automatisé : soin ou protection d'urgence, puis attaque la plus utile. */
export function chooseAutoAttackForAlly(allyIndex) {
  const c = combat;
  const ally = c.allies[allyIndex];
  const livingEnemies = c.enemies.filter(e => e.hp > 0);
  const target = c.enemies[c.selectedTarget]?.hp > 0
    ? c.enemies[c.selectedTarget]
    : (livingEnemies[0] || c.enemies[0]);
  const targetIndex = c.enemies.indexOf(target);

  const rawIds = (ally.attacks || []).filter(Boolean);
  const pool = rawIds.length ? rawIds : ["punch"];
  const usable = pool
    .map(id => attackById(id))
    .filter(a => a && isAgeCostSafe(ally, a) && computeAttackStatsForAlly(ally, a).check.available);

  const livingAllies = c.allies.filter(u => u.hp > 0);
  if (livingAllies.some(isBadlyHurt)) {
    const heal = usable.find(a => a.type === "heal");
    if (heal) return { attack: heal, targetIndex };
    const teamGuard = usable.find(a => a.type === "buff" && a.target === "all");
    if (teamGuard && livingAllies.filter(u => !hasPlayerStatus(u, "guard")).length > 1) {
      return { attack: teamGuard, targetIndex };
    }
  }

  const offensive = usable.filter(a => a.type !== "heal" && a.type !== "buff");
  if (!offensive.length || !target) return { attack: usable[0] || ATTACKS[0], targetIndex };

  // À intérêt égal, la cible désignée par le joueur passe en premier.
  const candidates = [target, ...livingEnemies.filter(e => e !== target)];
  let best = { attack: offensive[0], targetIndex, score: -Infinity };
  for (const attack of offensive) {
    const context = computeAttackStatsForAlly(ally, attack);
    const penalty = attackCostPenalty(ally, attack, context);
    const scores = candidates.map(enemy => targetScore(ally, enemy, attack, context));
    const options = attack.target === "all"
      ? [[target, scores.reduce((sum, score) => sum + score, 0)]]
      : candidates.map((enemy, i) => [enemy, scores[i]]);
    for (const [enemy, value] of options) {
      if (value - penalty > best.score) {
        best = { attack, targetIndex: c.enemies.indexOf(enemy), score: value - penalty };
      }
    }
  }
  return best;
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
