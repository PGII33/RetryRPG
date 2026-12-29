import { save, combat } from "./state.js";
import { deadlyAge } from "./formulas.js";

/** Garde-fou de la répétition « Max » lorsque rien d'autre ne l'arrête. */
const MAX_REPETITIONS = 200;

const diseaseState = run => run.diseases.map(d => `${d.name}:${d.severity}`).join("|");

function diseaseReason(run, before) {
  if (!run.diseases.length || diseaseState(run) === before) return "";
  const [disease] = run.diseases;
  return `${disease.name} ${before ? "aggravé(e)" : "contracté(e)"} (${disease.severity.toLowerCase()})`;
}

/**
 * Exécute `perform` jusqu'à `times` fois et s'arrête avant l'âge mortel, dès qu'une maladie est contractée ou
 * s'aggrave, dès qu'un combat se déclenche, ou quand l'action devient impossible. La première exécution est toujours celle demandée par le joueur.
 */
export function repeatAction(perform, times = 1) {
  const life = save.run;
  const wanted = Math.min(times, MAX_REPETITIONS);
  let done = 0;
  let reason = "";
  while (done < wanted && !reason) {
    if (done > 0 && save.run.age + 1 >= deadlyAge()) {
      reason = `l'âge mortel commence à ${Math.ceil(deadlyAge())} ans`;
      break;
    }
    const entries = life.log.length;
    const disease = diseaseState(life);
    perform();
    if (save.run !== life) return { done: done + 1, reason: "", died: true };
    if (life.log.length === entries) {
      if (done > 0) reason = "conditions non remplies";
      break;
    }
    done++;
    if (combat) reason = "embuscade";
    else if (times > 1) reason = diseaseReason(life, disease);
  }
  return { done, reason: done < times ? reason : "", died: false };
}
