import { GAME_CONFIG } from "./game-data.js";
import { item, zoneById } from "./catalog.js";
import { esc, fmtBonuses } from "./format.js";
import { itemBonuses } from "./game-helpers.js";
import { save } from "./state.js";
import { QUEST_TYPES, questObjective } from "./quest-rules.js";
import { isQuestReady, questProgress, questReward } from "./quests.js";
import { barMarkup } from "./ui-shared.js";

export const readyQuestCount = () => save.run.quests.active.filter(isQuestReady).length;

/** Avancement des quêtes suivies qui se jouent dans une zone, par exemple « Quête 1/3 ». */
export function zoneQuestText(zoneId) {
  const quest = save.run.quests.active.find(entry => entry.zone === zoneId && !isQuestReady(entry));
  return quest ? `Quête ${questProgress(quest)}/${quest.need}` : "";
}

function questTip(quest) {
  const where = quest.zone ? ` Lieu : ${zoneById(quest.zone).name}.` : "";
  const entry = item(quest.item);
  const reward = entry ? ` ${entry.bonus ? `${fmtBonuses(itemBonuses(entry))}.` : entry.description}` : "";
  const limit = quest.deadline === null ? " Sans limite de temps." : ` À finir avant ${quest.deadline + 1} ans.`;
  return `${QUEST_TYPES[quest.type].label} — ${quest.giver}.${where}${limit} Récompense : ${questReward(quest)}.${reward}`;
}

function questButton(quest, active) {
  const button = (attribute, label, strong = "", disabled = "") =>
    `<button type="button" class="mini${strong}" ${attribute}="${quest.uid}" aria-label="${esc(`${label} : ${questObjective(quest)}`)}"${disabled}>${label}</button>`;
  if (active) return isQuestReady(quest) ? button("data-quest-claim", "Toucher", " strong") : button("data-quest-drop", "Abandonner");
  if (quest.type !== "trade") return button("data-quest-accept", "Accepter");
  return button("data-quest-accept", "Payer", "", (save.run.gold || 0) < quest.cost ? " disabled" : "");
}

function questRow(quest, active) {
  const progress = questProgress(quest);
  const limit = quest.deadline === null ? "" : ` · avant ${quest.deadline + 1} ans`;
  const count = quest.type === "trade" ? "" : `${progress} / ${quest.need}`;
  const objective = quest.type === "trade" ? `${questObjective(quest)} contre un objet` : questObjective(quest);
  return `<div class="pane-row quest${active ? " followed" : ""}" data-tip="${esc(questTip(quest))}">
    <span class="row-text"><b>${esc(objective)}</b></span>
    <span class="quest-info"><span class="price">${esc(questReward(quest))}</span><small>${count}${limit}</small></span>
    <span class="row-buttons">${questButton(quest, active)}</span>${active ? barMarkup((progress / quest.need) * 100) : ""}
  </div>`;
}

export function questPaneMarkup() {
  const { offers, active } = save.run.quests;
  const years = GAME_CONFIG.QUEST_REFRESH_YEARS;
  const wait = years - (save.run.age % years);
  const followed = [...active].sort((a, b) => Number(isQuestReady(b)) - Number(isQuestReady(a)));
  const rows = [...followed.map(quest => questRow(quest, true)), ...offers.map(quest => questRow(quest, false))];
  return `<section class="pane pane-quests"><h2>Quêtes<span>${active.length} / ${GAME_CONFIG.MAX_ACTIVE_QUESTS} suivies · nouvelles dans ${wait} an(s)</span></h2><div class="scroll" data-keep-scroll="quests">${rows.join("") || '<p class="empty">Aucune quête proposée pour le moment.</p>'}</div></section>`;
}
