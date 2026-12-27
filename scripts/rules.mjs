// Rules engine; independent of Foundry, unit-testable.
// Numerical preset based on the user's encounter brief, not adventure text.
export const MAX_ROUNDS = 10;
export const TARGET = 9;
export const THRESHOLDS = [3, 6, 9];
export const INFLUENCE = { society: 18, religion: 19, diplomacy: 19, deception: 20, intimidation: 22 };
export const DISCOVERY = { "demon-lore": 18, society: 19, perception: 20 };
export const DEGREES = ["Critical Failure", "Failure", "Success", "Critical Success"];
const DELTA = [-1, 0, 1, 2];

export function newEncounter(id, participants) {
  if (!id || !participants.length) throw Error("Mindestens einen SC auswählen.");
  return {
    id, participants: [...new Set(participants)], round: 1, ip: 0, reached: [],
    effects: { sand: 0, ez: false, weak: false }, acted: [], knownSkills: [],
    handled: [], status: "active", history: []
  };
}
export function normalizeSkill(skill, label = "") {
  const clean = s => String(s).normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const aliases = ["demon-lore","demon","demons-lore","dämonenkunde","damonenkunde","damonen-kunde","damonen-lore","damonenwissen","damonen-wissen","damonen"];
  const a = clean(skill), b = clean(label);
  return aliases.map(clean).includes(a) || aliases.map(clean).includes(b) ? "demon-lore" : a;
}
export function baseDC(kind, skill) {
  if (kind === "influence") return Object.hasOwn(INFLUENCE, skill) ? INFLUENCE[skill] : 22;
  if (kind === "discover") return Object.hasOwn(DISCOVERY, skill) ? DISCOVERY[skill] : 20;
  throw Error("Unbekannte Aktion.");
}
export function effectMod(effects) {
  return effects.sand + (effects.ez ? 2 : 0) - (effects.ez && effects.weak ? 4 : 0);
}
export function validateRequest(s, req) {
  if (s.status !== "active") throw Error("Der Encounter ist beendet.");
  if (req.encounterId !== s.id || req.round !== s.round) throw Error("Diese Anfrage gehört nicht zur aktuellen Runde.");
  if (!s.participants.includes(req.actorId)) throw Error("Dieser SC nimmt nicht teil.");
  if (s.acted.includes(req.actorId)) throw Error("Dieser SC hat in dieser Runde bereits gehandelt.");
  if (s.handled.includes(req.requestId)) throw Error("Diese Anfrage wurde bereits verarbeitet.");
  if (!["influence","discover"].includes(req.kind)) throw Error("Ungültige Aktion.");
}
export function planCheck(s, req, decision) {
  validateRequest(s, req);
  const effects = { ...s.effects };
  // Ezakien's mention takes immediate effect before the triggering roll.
  // This is a deliberate interpretation of the ambiguous encounter text.
  if (req.kind === "influence" && decision.ezMention) effects.ez = true;
  const base = Number(decision.base ?? baseDC(req.kind, req.skill));
  const situational = Number(decision.situational || 0);
  if (!Number.isInteger(base) || base < 1 || base > 60 || !Number.isInteger(situational) || Math.abs(situational) > 20) {
    throw Error("Ungültiger DC oder situativer DC-Modifikator.");
  }
  const dc = base + situational + (req.kind === "influence" ? effectMod(effects) : 0);
  return { effects, base, situational, dc };
}
export function degreeOfSuccess(total, dc, natural) {
  let degree = total >= dc+10 ? 3 : total >= dc ? 2 : total <= dc-10 ? 0 : 1;
  if (natural === 20) degree++;
  if (natural === 1) degree--;
  return Math.max(0, Math.min(3, degree));
}
export function applyCheck(s, req, decision, plan, outcome) {
  validateRequest(s, req);
  const n = structuredClone(s);
  const degree = outcome.degree;
  if (!Number.isInteger(degree) || degree < 0 || degree > 3) throw Error("Ungültiger Erfolgsgrad.");
  n.effects = { ...plan.effects };
  const oldIP = n.ip;
  if (req.kind === "influence") {
    n.ip = Math.max(0, n.ip + DELTA[degree]);
    // The first failed Sandpoint attempt sets the lasting penalty.
    if (!n.effects.sand && decision.sandMention && degree <= 1) n.effects.sand = degree === 0 ? 4 : 2;
    // The condemnation must occur once Ezakien's resistance was triggered.
    // The same check may qualify if the GM explicitly confirms both events.
    if (n.effects.ez && !n.effects.weak && decision.condemn && degree >= 2) n.effects.weak = true;
  }
  const newThresholds = THRESHOLDS.filter(t => n.ip >= t && !n.reached.includes(t));
  n.reached.push(...newThresholds);
  n.acted.push(req.actorId);
  n.handled.push(req.requestId);
  if (n.ip >= TARGET) n.status = "success";
  const discoveryCount = req.kind === "discover" ? (degree === 3 ? 2 : degree === 2 || degree === 0 ? 1 : 0) : 0;
  const entry = {
    type: "check", at: new Date().toISOString(), round: s.round, requestId: req.requestId,
    actorId: req.actorId, actorName: req.actorName, userId: req.userId, kind: req.kind,
    skill: req.skill, label: req.label, approach: req.approach, base: plan.base,
    dc: plan.dc, situational: plan.situational, total: outcome.total, natural: outcome.natural,
    formula: outcome.formula, degree, oldIP, ip: n.ip, newThresholds, decision: {...decision},
    before: {...s.effects}, after: {...n.effects}, discoveryCount, falseClue: req.kind === "discover" && degree === 0
  };
  n.history.push(entry);
  return { state: n, entry };
}
export function nextRound(s) {
  if (s.status !== "active") throw Error("Der Encounter ist beendet.");
  const n = structuredClone(s);
  const missing = n.participants.filter(id => !n.acted.includes(id));
  n.history.push({type:"round", at:new Date().toISOString(), round:n.round, missing});
  if (n.round >= MAX_ROUNDS) n.status = "failure";
  else { n.round++; n.acted = []; }
  return n;
}
export function correction(s, values) {
  const n = structuredClone(s);
  const ip = Number(values.ip), sand = Number(values.sand);
  if (!Number.isInteger(ip) || ip < 0 || ip > 99 || ![0,2,4].includes(sand)) throw Error("Ungültige Korrektur.");
  const before = {ip:n.ip, effects:{...n.effects}};
  n.ip = ip;
  n.effects = {sand, ez: !!values.ez, weak: !!values.ez && !!values.weak};
  const reached = THRESHOLDS.filter(t => ip>=t && !n.reached.includes(t));
  n.reached.push(...reached);
  if (ip >= TARGET) n.status = "success";
  n.history.push({type:"correction", at:new Date().toISOString(), round:n.round, before, ip, effects:{...n.effects}, newThresholds:reached, note:String(values.note||"")});
  return n;
}
export function awardDiscovery(s, requestId, text, skill = null, recipient = "private") {
  const n=structuredClone(s);
  const check=n.history.find(e=>e.type==="check" && e.requestId===requestId);
  if (!check || check.kind!=="discover") throw Error("Kein Discovery Check gefunden.");
  const used=n.history.filter(e=>e.type==="clue" && e.requestId===requestId).length;
  if (used>=check.discoveryCount) throw Error("Alle Hinweise wurden bereits vergeben.");
  const clue=String(text||"").trim();
  if (!clue) throw Error("Bitte Hinweis formulieren.");
  if (skill && !Object.hasOwn(INFLUENCE, skill)) throw Error("Ungültige Influence-Fertigkeit.");
  if (skill && !check.falseClue && !n.knownSkills.includes(skill)) n.knownSkills.push(skill);
  n.history.push({type:"clue", at:new Date().toISOString(), round:check.round, requestId, text:clue, skill, recipient, falseClue:check.falseClue});
  return n;
}
