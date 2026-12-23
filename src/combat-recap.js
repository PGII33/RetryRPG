/** Mémorise ce que chaque unité a fait et subi, pour que l'interface montre qui agit, sur qui et avec quel effet. */

/** À appeler dès que l'attaque est choisie, à l'intérieur de `recordTurn`. */
export function nameAction(c, name, offensive) {
  c.currentAction = { name, offensive };
}

/** Exécute le tour d'une unité et déduit ses effets des PV avant et après. */
export function recordTurn(c, actor, play) {
  if (!c || !actor) return play();
  const units = [...c.allies, ...c.enemies];
  const before = units.map(unit => Math.max(0, unit.hp));
  const turn = c.turn;
  c.currentAction = null;
  const result = play();
  const action = c.currentAction;
  delete c.currentAction;
  if (result === false) return result;

  const effects = units
    .map((unit, i) => ({ unit, delta: Math.round(Math.max(0, unit.hp) - before[i]) }))
    .filter(({ delta }) => delta !== 0);
  effects.forEach(({ unit, delta }) => {
    unit.lastHit = { turn, delta };
  });
  actor.lastAct = {
    turn,
    name: action?.name || "Tour perdu",
    offensive: Boolean(action?.offensive),
    effects: effects.map(({ unit, delta }) => ({ name: unit.name, self: unit === actor, delta }))
  };
  return result;
}
