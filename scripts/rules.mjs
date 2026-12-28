// Rules engine; independent of Foundry, unit-testable.
// Numerical preset based on the user's encounter brief, not adventure text.
export const MAX_ROUNDS = 10;
export const TARGET = 9;
export const THRESHOLDS = [3, 6, 9];
export const INFLUENCE = { society: 18, religion: 19, diplomacy: 19, deception: 20, intimidation: 22 };
export const DISCOVERY = { "demon-lore": 18, society: 19, perception: 20 };
export const DISCOVERY_CATEGORIES = {
  skills:"Influence Skills", weaknesses:"Weaknesses", resistances:"Resistances", biases:"Persönliche Voreingenommenheit"
};
// Player-facing clue text contains no numerical DCs or correctness labels.
export const CLUES = [
  {id:"skill-society",category:"skills",skill:"society",title:"Society",text:"Society: Über gute Erinnerungen und positive Erfahrungen in Sandpoint zu sprechen, könnte Nualia erreichen."},
  {id:"skill-religion",category:"skills",skill:"religion",title:"Religion",text:"Religion: Erklärt Nualia, dass ihre Entscheidungen selbst jetzt noch Einfluss auf ihr Schicksal nach dem Tod haben können."},
  {id:"skill-diplomacy",category:"skills",skill:"diplomacy",title:"Diplomacy",text:"Diplomacy: Aufrichtige, einfühlsame Worte und respektvolles Nachfragen können Nualias Misstrauen überwinden."},
  {id:"skill-deception",category:"skills",skill:"deception",title:"Deception",text:"Deception: Auch überzeugende Täuschungen oder geschickt formulierte Behauptungen könnten sie beeinflussen."},
  {id:"skill-intimidation",category:"skills",skill:"intimidation",title:"Intimidation",text:"Intimidation: Druck und Einschüchterung können Nualia beeinflussen, sind bei ihr aber im Vergleich weniger aussichtsreich."},
  {id:"resist-sandpoint",category:"resistances",title:"Sandpoint",text:"Wenn ein Gesprächsversuch über Sandpoint scheitert, verhärtet sich Nualias Haltung dauerhaft. Ein besonders schlimmer Fehlschlag macht sie noch unzugänglicher."},
  {id:"resist-ezakien",category:"resistances",title:"Ezakien Tobyn",text:"Schon die Erwähnung ihres Pflegevaters Ezakien Tobyn weckt Nualias Zorn und erschwert weitere Überzeugungsversuche."},
  {id:"weak-condemn",category:"weaknesses",title:"Ezakien verurteilen",text:"Wenn die Erwähnung Ezakiens sie bereits erzürnt hat, könnte eine glaubhafte Verurteilung seiner Taten ihre Abwehr deutlich abbauen."},
  {id:"bias-sandpoint",category:"biases",title:"Groll gegen Sandpoint",text:"Nualia fühlt sich von den Menschen Sandpoints ausgegrenzt und verraten. Vergebung durch Menschen, die ihr selbst nichts angetan haben, wirkt für sie wenig tröstlich."},
  {id:"bias-shame",category:"biases",title:"Scham und Zorn",text:"Unter ihrer Verbitterung liegen zugleich Scham über ihre Taten und Zorn über ihre vereitelten Ziele; subjektiv liegt ihr Tod erst wenige Monate zurück."},
  {id:"bias-judgment",category:"biases",title:"Angst vor dem Urteil",text:"Nualia fürchtet, wie Pharasma über ihre Seele urteilen wird und ob ihr der Abyss bevorsteht."},
  {id:"false-bias-forgiveness",category:"biases",falseClue:true,title:"Vergebung genügt ihr",text:"Nualia scheint vor allem auf eine Entschuldigung und Vergebung durch beliebige Einwohner Sandpoints gehofft zu haben."},
  {id:"false-bias-judgment",category:"biases",falseClue:true,title:"Keine Furcht vor dem Urteil",text:"Nualia wirkt, als hätte sie sich mit jedem möglichen Urteil über ihre Seele abgefunden; vor dem Abyss scheint sie keine Angst zu haben."},
  {id:"false-skill-intimidation",category:"skills",falseClue:true,title:"Intimidation als bester Ansatz",text:"Intimidation: Nualia scheint besonders empfänglich für entschlossenes Auftreten und Einschüchterung zu sein."},
  {id:"false-skill-deception",category:"skills",falseClue:true,title:"Deception als bester Ansatz",text:"Deception: Nualia scheint sich am leichtesten durch geschickt erfundene Erklärungen überzeugen zu lassen."},
  {id:"false-resist-sandpoint",category:"resistances",falseClue:true,title:"Jede Erwähnung Sandpoints schadet",text:"Schon jede Erwähnung Sandpoints scheint ihre Abwehr dauerhaft zu verstärken, selbst wenn sie verständnisvoll reagiert."},
  {id:"false-resist-ezakien",category:"resistances",falseClue:true,title:"Ezakien unproblematisch",text:"Ihr Pflegevater scheint kein Thema zu sein, das besondere Vorsicht verlangt."},
  {id:"false-weak-defend",category:"weaknesses",falseClue:true,title:"Ezakien verteidigen",text:"Wenn ihr die Absichten ihres Pflegevaters in ein besseres Licht rückt, könnte dies Nualia versöhnlicher stimmen."},
  {id:"false-weak-minimize",category:"weaknesses",falseClue:true,title:"Ihre Taten herunterspielen",text:"Wenn ihr ihre eigenen Taten als unbedeutend darstellt, könnte sich ihre Abwehr deutlich verringern."}
];
export function discoveryPreferences(req={}) {
  const first=Object.hasOwn(DISCOVERY_CATEGORIES,req.category1)?req.category1:"skills";
  const second=Object.hasOwn(DISCOVERY_CATEGORIES,req.category2)?req.category2:first;
  return [first,second];
}
// Revoked clues/checks remain as audit records, not active encounter facts.
export const activeClues = s => s.history.filter(e=>e.type==="clue"&&!e.voided);
export const activeChecks = s => s.history.filter(e=>e.type==="check"&&!e.voided);
export const findCheck = (s,id) => activeChecks(s).find(e=>e.requestId===id);
export function discoveryOptions(s,category,falseClue=false) {
  const used=new Set(activeClues(s).map(e=>e.clueId));
  const options=CLUES.filter(c=>c.category===category && !!c.falseClue===!!falseClue && !used.has(c.id)
    && (falseClue || !c.skill || !s.knownSkills.includes(c.skill)));
  if(category!=="skills" || falseClue || !options.length)return options;
  const best=Math.min(...options.map(c=>INFLUENCE[c.skill]));
  return options.filter(c=>INFLUENCE[c.skill]===best);
}
export function categoryExhausted(s,category) {
  return Object.hasOwn(DISCOVERY_CATEGORIES,category)&&!discoveryOptions(s,category,false).length;
}
export function normalizeClueSlots(s) {
  // Existing V0.1.0/0.1.1 journals may have no explicit slot/instance IDs.
  const next={};
  s.history.forEach((c,i)=>{
    if(c.type!=="clue")return;
    if(!c.id)c.id="legacy-"+i;
    if(!Number.isInteger(c.slot))c.slot=next[c.requestId]??0;
    next[c.requestId]=Math.max(next[c.requestId]??0,c.slot+1);
  });
  return s;
}
export function pendingSlot(s,requestId) {
  const copy=normalizeClueSlots(structuredClone(s));
  const check=findCheck(copy,requestId);
  if(!check||check.kind!=="discover")return -1;
  const occupied=new Set(activeClues(copy).filter(c=>c.requestId===requestId).map(c=>c.slot));
  for(let i=0;i<check.discoveryCount;i++)if(!occupied.has(i))return i;
  return -1;
}
export function canAnnounceExhaustion(s,check,category) {
  if(!check||check.falseClue||check.kind!=="discover"||check.degree<2||!categoryExhausted(s,category))return false;
  // A new check must have been made AFTER the last truthful clue was found.
  // Never reveal exhaustion merely because the first slot of this check found the last clue.
  if(Array.isArray(check.exhaustedAtCheck))return check.exhaustedAtCheck.includes(category);
  const i=s.history.findIndex(e=>e.type==="check"&&e.requestId===check.requestId);
  if(i<0)return false;
  const prefix={...s,history:s.history.slice(0,i)};
  prefix.knownSkills=[...new Set(activeClues(prefix).filter(c=>!c.falseClue&&c.skill).map(c=>c.skill))];
  return categoryExhausted(prefix,category);
}
export const exhaustionText = category => "Keine weiteren Hinweise zu "+DISCOVERY_CATEGORIES[category]+".";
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
  if (req.encounterId !== s.id || req.round !== s.round || (req.epoch??0)!==(s.requestEpoch??0)) throw Error("Diese Anfrage gehört nicht zur aktuellen Runde bzw. Chatkarte.");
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
    before: {...s.effects}, after: {...n.effects}, discoveryCount,
    ...(req.kind==="discover"?{preferences:discoveryPreferences(req),
      exhaustedAtCheck:Object.keys(DISCOVERY_CATEGORIES).filter(k=>categoryExhausted(s,k))}:{}),
    undo:{round:s.round,reached:[...s.reached],acted:[...s.acted],status:s.status}, falseClue: req.kind === "discover" && degree === 0
  };
  n.history.push(entry);
  return { state: n, entry };
}
export function nextRound(s,automatic=false) {
  if (s.status !== "active") throw Error("Der Encounter ist beendet.");
  const n = structuredClone(s);
  const missing = n.participants.filter(id => !n.acted.includes(id));
  n.history.push({type:"round", at:new Date().toISOString(), round:n.round, missing, automatic});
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
export function awardDiscovery(s, requestId, text, skill = null, recipient = "private", details = {}) {
  const n=normalizeClueSlots(structuredClone(s));
  const check=findCheck(n,requestId);
  if (!check || check.kind!=="discover") throw Error("Kein aktiver Discovery Check gefunden.");
  const slot=pendingSlot(n,requestId);
  if (slot<0) throw Error("Alle Hinweise wurden bereits vergeben.");
  if (!["private","public"].includes(recipient)) throw Error("Ungültige Sichtbarkeit.");
  const category=Object.hasOwn(DISCOVERY_CATEGORIES,details.category)?details.category:null;
  if(details.exhausted){
    const requested=(check.preferences??["skills","skills"])[slot]??"skills";
    if(category!==requested||!canAnnounceExhaustion(n,check,category))throw Error("Noch keine Aussage über ausgeschöpfte Hinweise möglich.");
    text=exhaustionText(category);skill=null;
  }else if(details.clueId){
    const preset=discoveryOptions(n,category,check.falseClue).find(c=>c.id===details.clueId);
    if(!preset)throw Error("Dieser Hinweis ist nicht mehr verfügbar.");
    text=preset.text; skill=preset.skill??null;
  }
  const clue=String(text||"").trim();
  if (!clue) throw Error("Bitte Hinweis formulieren.");
  if (skill && !Object.hasOwn(INFLUENCE, skill)) throw Error("Ungültige Influence-Fertigkeit.");
  if (skill && !check.falseClue && !n.knownSkills.includes(skill)) n.knownSkills.push(skill);
  n.history.push({type:"clue",id:details.id??("clue-"+n.history.length+"-"+requestId),slot,at:new Date().toISOString(), round:check.round, requestId, text:clue, skill, recipient,
    category, clueId:details.exhausted?null:details.clueId??null, exhausted:!!details.exhausted,
    ...(details.recipientIds!==undefined?{recipientIds:[...new Set(details.recipientIds)]}:{}), falseClue:check.falseClue});
  return n;
}
export function refreshKnownSkills(n) {
  n.knownSkills=[...new Set(activeClues(n).filter(c=>!c.falseClue&&c.skill).map(c=>c.skill))];
}
function invalidateExhaustion(n,reason) {
  const invalid=activeClues(n).filter(c=>c.exhausted&&!categoryExhausted(n,c.category));
  for(const c of invalid){c.voided=true;c.voidReason=reason;}
  return invalid;
}
export function correctClue(s,id,change={}) {
  const n=normalizeClueSlots(structuredClone(s));
  const clue=activeClues(n).find(c=>c.id===id);
  if(!clue)throw Error("Dieser Hinweis ist nicht mehr aktiv.");
  const before=structuredClone(clue);
  if(change.withdraw){
    clue.voided=true;clue.voidReason="SL-Korrektur";
  }else{
    if(change.preset&&change.preset!=="keep"){
      const preset=CLUES.find(c=>c.id===change.preset&&!!c.falseClue===!!clue.falseClue);
      if(!preset)throw Error("Ungültiger Standardhinweis für den Erfolgsgrad.");
      if(activeClues(n).some(c=>c.id!==id&&(c.clueId===preset.id||(!preset.falseClue&&preset.skill&&!c.falseClue&&c.skill===preset.skill))))throw Error("Dieser Standardhinweis wurde bereits vergeben.");
      Object.assign(clue,{text:preset.text,category:preset.category,skill:preset.skill??null,clueId:preset.id,exhausted:false});
    }else{
      const text=String(change.text??clue.text).trim();
      if(!text)throw Error("Bitte Hinweis formulieren.");
      clue.text=text;
      if(change.preset===""){
        const skill=change.skill||null;
        if(skill&&!Object.hasOwn(INFLUENCE,skill))throw Error("Ungültige Influence-Fertigkeit.");
        Object.assign(clue,{category:Object.hasOwn(DISCOVERY_CATEGORIES,change.category)?change.category:null,skill,clueId:null,exhausted:false});
      }
    }
  }
  refreshKnownSkills(n);
  const invalidated=invalidateExhaustion(n,"Kategorie durch SL-Korrektur nicht mehr ausgeschöpft");
  n.history.push({type:"clue-correction",at:new Date().toISOString(),round:n.round,requestId:clue.requestId,clueId:id,
    before,after:structuredClone(clue),invalidated:invalidated.map(c=>c.id),note:String(change.note??"")});
  return {state:n,before,after:structuredClone(clue),invalidated:structuredClone(invalidated)};
}
export function undoCandidate(s) {
  const check=activeChecks(s).at(-1);
  if(!check)return null;
  const later=s.history.slice(s.history.indexOf(check)+1);
  // Later empty round advances can be reversed with the last check; explicit manual
  // mechanical overrides and deliberate termination are not silently undone.
  if(later.some(e=>!e.voided&&(e.type==="correction"||e.type==="end")))return null;
  return check;
}
export function undoLastAction(s,reason="") {
  const n=normalizeClueSlots(structuredClone(s));
  const check=undoCandidate(n);
  if(!check)throw Error("Keine rückgängig machbare Aktion (ggf. nachträgliche manuelle Korrektur oder Ende).");
  check.voided=true;check.voidReason="SL hat Aktion rückgängig gemacht.";
  const revoked=activeClues(n).filter(c=>c.requestId===check.requestId);
  for(const c of revoked){c.voided=true;c.voidReason="Aktion rückgängig gemacht";}
  for(const e of n.history.slice(n.history.indexOf(check)+1)){
    if(e.type==="round")e.voided=true;
  }
  n.ip=check.oldIP;n.effects={...check.before};
  n.reached=check.undo?.reached?[...check.undo.reached]:n.reached.filter(t=>!check.newThresholds.includes(t));
  n.round=check.round;
  n.acted=check.undo?.acted?[...check.undo.acted]:[...new Set(activeChecks(n).filter(c=>c.round===check.round).map(c=>c.actorId))];
  n.status="active";n.requestEpoch=(s.requestEpoch??0)+1;
  // Keep old request IDs handled: the player submits a fresh request, avoiding ID collisions.
  refreshKnownSkills(n);
  const invalidated=invalidateExhaustion(n,"Kategorie nach Rücknahme nicht mehr ausgeschöpft");
  n.history.push({type:"undo",at:new Date().toISOString(),round:n.round,requestId:check.requestId,actorName:check.actorName,
    note:String(reason??""),revoked:[...revoked,...invalidated].map(c=>c.id),ip:n.ip,effects:{...n.effects}});
  return {state:n,check:structuredClone(check),revoked:structuredClone([...revoked,...invalidated])};
}
