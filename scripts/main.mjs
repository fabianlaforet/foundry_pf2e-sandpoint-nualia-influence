import {
  MAX_ROUNDS, TARGET, THRESHOLDS, INFLUENCE, DISCOVERY, DEGREES, newEncounter,
  normalizeSkill, baseDC, effectMod, validateRequest, planCheck, degreeOfSuccess,
  applyCheck, nextRound, correction, awardDiscovery,
  DISCOVERY_CATEGORIES, CLUES, discoveryPreferences, discoveryOptions, activeClues, findCheck,
  pendingSlot, canAnnounceExhaustion, exhaustionText, normalizeClueSlots, correctClue, undoCandidate, undoLastAction
} from "./rules.mjs";

const ID = "pf2e-ritual-influence";
const TITLE = "Nualia – Influence Encounter";
const esc = v => String(v ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const sign = n => (n>=0?"+":"")+n;
const random = () => foundry.utils.randomID();
const gmIds = () => game.users.contents.filter(u=>u.isGM).map(u=>u.id);
const isActiveGM = () => game.user.isGM && game.users.activeGM?.id===game.user.id;
const actorName = id => game.actors.get(id)?.name ?? id;
const C = () => CONFIG.ChatMessage.documentClass;
const J = () => CONFIG.JournalEntry.documentClass;
const D = () => foundry.applications.api.DialogV2;
const typeLabel = type => type==="influence"?"Influence":"Discover";
const localSkill = slug => ({society:"Society",religion:"Religion",diplomacy:"Diplomacy",deception:"Deception",intimidation:"Intimidation",perception:"Perception","demon-lore":"Demon Lore"}[slug] ?? slug);
const stateOf = journal => structuredClone(journal.getFlag(ID,"state"));
const actorOwns = (actor,user) => actor && user && (user.isGM || actor.testUserPermission(user,"OWNER"));
let busy = false;

function checkGM() {
  if (!isActiveGM()) throw Error("Nur der aktive SL darf den Encounter steuern.");
}
function activeJournal() {
  return game.journal.contents.find(j=>j.getFlag(ID,"state")?.status==="active") ?? null;
}
function findJournal(id) {
  return game.journal.contents.find(j=>j.getFlag(ID,"state")?.id===id) ?? null;
}
function getAuthorId(msg) {
  return msg.author?.id ?? (typeof msg.author === "string" ? msg.author : msg._source?.author);
}
function getAuthor(msg) { return game.users.get(getAuthorId(msg)); }
async function safe(fn) {
  try { await fn(); }
  catch(e) { console.error(ID,e); ui.notifications.error(e?.message ?? String(e)); }
}
async function exclusive(fn) {
  if (busy) return ui.notifications.warn("Ein SL-Dialog oder Wurf ist bereits aktiv.");
  busy=true;
  try { checkGM(); await fn(); } finally {busy=false;}
}
function option(value,label,selected=false,disabled=false) {return '<option value="'+esc(value)+'"'+(selected?' selected':'')+(disabled?' disabled':'')+'>'+esc(label)+'</option>';}
function checkbox(name,label,checked=false) {return '<label class="ri-field"><input type="checkbox" name="'+esc(name)+'"'+(checked?' checked':'')+'> '+esc(label)+'</label>';}
function input(name,label,value="",type="text") {return '<label class="ri-field">'+esc(label)+'<input type="'+type+'" name="'+esc(name)+'" value="'+esc(value)+'"></label>';}
function select(name,label,opts) {return '<label class="ri-field">'+esc(label)+'<select name="'+esc(name)+'">'+opts+'</select></label>';}
function area(name,label,value="") {return '<label class="ri-field">'+esc(label)+'<textarea name="'+esc(name)+'" rows="3">'+esc(value)+'</textarea></label>';}
function form(content) {return '<div class="ri-form">'+content+'</div>';}
async function ask(title,content,label="OK",more=false) {
  return D().wait({
    window:{title}, content:form(content), modal:true, rejectClose:false,
    buttons:[
      {action:"ok",label,default:true,callback:(_event,button)=>Object.fromEntries(new FormData(button.form).entries())},
      {action:"cancel",label:"Abbrechen",callback:()=>null},
      ...(more?[{action:"more",label:"Weitere Skills",callback:(_event,button)=>({...Object.fromEntries(new FormData(button.form).entries()),more:true})}]:[])
    ]
  });
}
async function confirm(title,content) {return D().confirm({window:{title},content,modal:true,rejectClose:false});}
async function sendCard(kind,content,data={},whisper=null) {
  const request = {
    content:'<section class="ri-card">'+content+'</section>',
    speaker:C().getSpeaker({alias:TITLE}),
    flags:{[ID]:{kind,...data}}
  };
  if (whisper!==null) {
    if (!whisper.length) throw Error("Keine Empfänger für eine private Nachricht.");
    request.whisper=[...new Set(whisper)]; request.blind=false;
  }
  return C().create(request);
}
const categoryLabel = key => DISCOVERY_CATEGORIES[key]??"Freier Hinweis";
function clueList(entries,gm=false) {
  // Repeat exhaustion when asked, but avoid duplicated recap lines.
  if(!gm){const seen=new Set();entries=entries.filter(e=>!e.exhausted||(!seen.has(e.category)&&seen.add(e.category)));}
  return entries.length?'<ul class="ri-clue-list">'+entries.map(e=>'<li>'+esc(e.text)+
    (gm?' <small>('+esc(categoryLabel(e.category))+' · R'+e.round+' · '+(e.recipient==="public"?"Gruppe":"privat")+(e.falseClue?" · FALSCH":"")+')</small>':'')+'</li>').join("")+'</ul>':
    '<p><small>Noch keine Hinweise.</small></p>';
}
function privateRecipients(s,clue) {
  if(Array.isArray(clue.recipientIds))return clue.recipientIds;
  // Legacy clues have no recipient IDs; the original request identifies the player.
  const check=s.history.find(e=>e.type==="check"&&e.requestId===clue.requestId);
  if(!check)return [];
  const author=game.users.get(check.userId);
  return author?.isGM?game.users.contents.filter(u=>!u.isGM&&actorOwns(game.actors.get(check.actorId),u)).map(u=>u.id):author?[author.id]:[];
}
function preferencesHTML(req) {
  const [first,second]=discoveryPreferences(req);
  return '<p><b>Discovery-Ziel:</b> '+esc(categoryLabel(first))+'<br><small>Bei kritischem Erfolg zusätzlich: '+esc(categoryLabel(second))+'</small></p>';
}
function stateSummary(s) {
  const mod=effectMod(s.effects);
  return '<header><h3>'+esc(TITLE)+'</h3><span class="ri-tag">SL • '+esc(s.status==="active"?"Aktiv":s.status==="success"?"Erfolg":"Gescheitert")+'</span></header>'+
    '<div class="ri-metrics"><div><small>Runde</small><b>'+s.round+' / '+MAX_ROUNDS+'</b></div><div><small>Influence</small><b>'+s.ip+' / '+TARGET+'</b></div><div><small>DC-Änderung</small><b>'+sign(mod)+'</b></div></div>'+
    '<p><b>Gehandelt:</b> '+s.acted.length+'/'+s.participants.length+' · '+esc(s.participants.map(id=>(s.acted.includes(id)?"✓ ":"○ ")+actorName(id)).join(" · "))+'</p>'+
    '<p><b>Auslöser:</b> Sandpoint '+sign(s.effects.sand)+' · Ezakien '+(s.effects.ez?"+2":"—")+' · Verurteilung '+(s.effects.weak?"−4":"—")+'</p>'+
    '<p><b>Influence-DCs:</b> '+Object.entries(INFLUENCE).map(([k,v])=>esc(localSkill(k))+" "+(v+mod)).join(" · ")+'</p>'+
    '<p><b>Discovery:</b> Demon Lore 18 · Society 19 · Perception 20</p>'+
    '<p><b>Bereits mitgeteilte Hinweise:</b></p>'+clueList(activeClues(s),true)+
    '<p><b>Schwellen:</b> '+THRESHOLDS.map(t=>(s.reached.includes(t)?"✓ ":"○ ")+t).join(" · ")+' · '+(s.reached.length*40)+' XP erreicht</p>'+
    (s.status!=="active"?'<p class="ri-notice">'+(s.status==="success"?"Erfolg: Ritual endet. Keine Shadows.":"Scheitern: drei Shadows; Ritual endet.")+' +1 Reputation bei der Kathedrale.</p>':'');
}
function thresholdText(ts) {
  const hints={3:"Erste Warnung: Sieben Heimsuchungen.",6:"Trauer: Sie kann ihren Peinigern noch nicht vergeben.",9:"Letzte Warnung: Pit und Feind mit roten Flügeln. Nualia verschwindet."};
  return ts.map(t=>'<p class="ri-notice"><b>Influence '+t+':</b> '+esc(hints[t])+' (+40 XP)</p>').join("");
}
function entryHTML(e) {
  const stamp=esc(new Date(e.at).toLocaleString());
  if(e.type==="check"){
    const effects='DC '+sign(effectMod(e.before))+' → '+sign(effectMod(e.after));
    return '<li>'+(e.voided?'<b>RÜCKGÄNGIG · </b>':'')+'<b>R'+e.round+' · '+esc(e.actorName)+' · '+esc(typeLabel(e.kind))+' / '+esc(e.label)+'</b> — '+esc(DEGREES[e.degree])+
      '; '+esc(e.formula||"")+' = '+esc(e.total)+' (d20 '+esc(e.natural??"—")+') vs. DC '+e.dc+
      ' · IP '+e.oldIP+' → '+e.ip+' · '+effects+'<br>Ansatz: '+esc(e.approach||"—")+
      '<br>Auslöser: Sandpoint '+(e.decision.sandMention?"ja":"nein")+', Ezakien '+(e.decision.ezMention?"ja":"nein")+', Verurteilung '+(e.decision.condemn?"ja":"nein")+
      '; Basis '+e.base+', situativ '+sign(e.situational)+(e.newThresholds.length?'; Schwelle(n): '+e.newThresholds.join(", "):'')+
      (e.kind==="discover"?'; Hinweise: '+e.discoveryCount+(e.falseClue?' (falsch)':'')+'; Wunsch: '+esc((e.preferences??["skills","skills"]).map(categoryLabel).join(" / ")):'')+'<br><small>'+stamp+'</small></li>';
  }
  if(e.type==="clue")return '<li><b>R'+e.round+' · Hinweis '+(e.falseClue?"(falsch)":"")+(e.voided?" · ZURÜCKGEZOGEN":"")+'</b>: '+esc(e.text)+' ('+esc(e.recipient)+' · '+esc(categoryLabel(e.category))+')'+(e.voided?' – '+esc(e.voidReason):'')+' <small>'+stamp+'</small></li>';
  if(e.type==="clue-correction")return '<li><b>R'+e.round+' · Hinweis korrigiert</b>: '+esc(e.before.text)+' → '+(e.after.voided?"zurückgezogen":esc(e.after.text))+' · '+esc(e.note||"")+(e.invalidated?.length?' · '+e.invalidated.length+' Ausschöpfungs-Hinweis(e) zurückgezogen':'')+' <small>'+stamp+'</small></li>';
  if(e.type==="undo")return '<li><b>R'+e.round+' · Aktion rückgängig</b>: '+esc(e.actorName)+' · IP '+e.ip+' · DC '+sign(effectMod(e.effects))+' · '+esc(e.note||"")+' <small>'+stamp+'</small></li>';
  if(e.type==="round")return '<li><b>R'+e.round+' beendet'+(e.voided?' (rückgängig)':'')+'</b>'+(e.missing.length?'; nicht gehandelt: '+esc(e.missing.map(actorName).join(", ")):'')+' <small>'+stamp+'</small></li>';
  if(e.type==="correction")return '<li><b>R'+e.round+' · SL-Korrektur</b>: IP '+e.before.ip+' → '+e.ip+'; DC '+sign(effectMod(e.before.effects))+' → '+sign(effectMod(e.effects))+'; '+esc(e.note)+' <small>'+stamp+'</small></li>';
  return '<li><b>R'+e.round+' · '+esc(e.type)+'</b>: '+esc(e.note||"")+' <small>'+stamp+'</small></li>';
}
function logHTML(s) {
  return '<h1>'+esc(TITLE)+'</h1>'+stateSummary(s)+'<h2>Chronologisches Protokoll</h2><ol>'+s.history.map(entryHTML).join("")+'</ol>';
}
async function save(journal,s) {
  // The authoritative state and all private data live only on this private JournalEntry.
  await journal.setFlag(ID,"state",s);
  const page=journal.pages.contents[0];
  try { if(page) await page.update({"text.content":logHTML(s)}); }
  catch(e){ console.error(ID,e);ui.notifications.warn("Status gespeichert; Journalanzeige konnte nicht aktualisiert werden. Öffne den SL-Controller erneut."); }
}
async function postRound(journal) {
  const s=stateOf(journal);
  if(s.status!=="active") throw Error("Der Encounter ist beendet.");
  await sendCard("round",'<header><h3>'+esc(TITLE)+'</h3><span class="ri-tag">Runde '+s.round+'/'+MAX_ROUNDS+'</span></header>'+
    '<p>Noch '+(MAX_ROUNDS-s.round+1)+' Minute(n). Wählt pro SC eine Aktivität und beschreibt beim SL euren Ansatz. Ergebnisse bleiben geheim.</p>'+
    '<p><b>Gemeinsam gesammelte Erkenntnisse</b></p>'+clueList(activeClues(s).filter(e=>e.recipient==="public")),
    {encounterId:s.id,round:s.round,participants:s.participants,...(s.requestEpoch?{epoch:s.requestEpoch}:{})});
  const byUser=new Map();
  for(const clue of activeClues(s).filter(e=>e.recipient==="private")){
    for(const id of privateRecipients(s,clue)){
      if(!byUser.has(id))byUser.set(id,[]);
      byUser.get(id).push(clue);
    }
  }
  for(const [id,clues] of byUser)
    await sendCard("notice",'<p><b>Runde '+s.round+' · Deine privaten Erkenntnisse</b></p>'+clueList(clues),{},[...gmIds(),id]);
}
async function postGM(journal,extra="",requestId=null) {
  const s=stateOf(journal);
  await sendCard("gm",extra+stateSummary(s),{encounterId:s.id,round:s.round,requestId,...(s.requestEpoch?{epoch:s.requestEpoch}:{})},gmIds());
}
async function start() {
  checkGM();
  if(activeJournal()) throw Error("Es gibt bereits einen laufenden Encounter.");
  const actors=game.actors.contents.filter(a=>a.type==="character");
  if(!actors.length) throw Error("Keine SC-Actors im Weltverzeichnis gefunden.");
  const assigned=new Set(game.users.contents.filter(u=>!u.isGM).map(u=>u.character?.id).filter(Boolean));
  const controlled=new Set(globalThis.canvas?.tokens?.controlled?.map(t=>t.actor?.id) ?? []);
  const defaults=assigned.size?assigned:controlled.size?controlled:new Set(actors.filter(a=>a.hasPlayerOwner).map(a=>a.id));
  const data=await ask("Encounter starten",'<p>Teilnehmende Charaktere wählen. Jeder erhält eine Aktivität pro Runde.</p>'+
    actors.map(a=>checkbox("actor_"+a.id,a.name,defaults.has(a.id))).join(""),"Starten");
  if(!data) return;
  const ids=actors.filter(a=>data["actor_"+a.id]).map(a=>a.id);
  const s=newEncounter(random(),ids);
  s.history.push({type:"start",at:new Date().toISOString(),round:1,note:"Teilnehmer: "+ids.map(actorName).join(", ")});
  const journal=await J().create({
    name:TITLE+" · "+new Date().toLocaleString("de-DE"),
    ownership:{default:0}, flags:{[ID]:{state:s}},
    pages:[{name:"SL-Protokoll",type:"text",ownership:{default:-1},text:{content:logHTML(s),format:1}}]
  });
  await postRound(journal);await postGM(journal);
}

function stats(actor) {
  const map=new Map();
  for(const [key,stat] of Object.entries(actor.skills??{})){
    const slug=stat.slug??key;
    if(typeof stat.roll==="function" || typeof actor.getStatistic?.(slug)?.roll==="function")
      map.set(slug,{slug,label:stat.label??stat.name??key});
  }
  const p=actor.perception??actor.getStatistic?.("perception");
  if(p) map.set("perception",{slug:"perception",label:p.label??"Perception"});
  return [...map.values()].sort((a,b)=>a.label.localeCompare(b.label));
}
function getStat(actor,slug) {
  return actor.getStatistic?.(slug) ?? actor.skills?.[slug] ??
    Object.values(actor.skills??{}).find(s=>s.slug===slug) ?? (slug==="perception"?actor.perception:null);
}
async function chooseRequest(card,kind,gm=false) {
  const actors=card.participants.map(id=>game.actors.get(id)).filter(a=>actorOwns(a,game.user));
  if(!actors.length) throw Error("Du besitzt keinen teilnehmenden SC.");
  let actor=actors.find(a=>a.id===game.user.character?.id)??actors[0];
  if(actors.length>1){
    const choices=await ask(typeLabel(kind),select("actor","Charakter",actors.map(a=>option(a.id,a.name,a.id===actor.id)).join("")),"Weiter");
    if(!choices) return null;
    actor=actors.find(a=>a.id===choices.actor);
    if(!actor) throw Error("Ungültiger Charakter.");
  }
  const choices=stats(actor);
  if(!choices.length) throw Error("Keine würfelbaren Fertigkeiten gefunden.");
  const preferred=kind==="discover"?choices.filter(st=>Object.hasOwn(DISCOVERY,normalizeSkill(st.slug,st.label))):choices;
  if(kind==="discover")preferred.sort((a,b)=>DISCOVERY[normalizeSkill(a.slug,a.label)]-DISCOVERY[normalizeSkill(b.slug,b.label)]);
  const others=kind==="discover"?choices.filter(st=>!preferred.includes(st)):[];
  const primaryOptions=kind==="discover"?Object.keys(DISCOVERY).flatMap(k=>{
    const matching=preferred.filter(st=>normalizeSkill(st.slug,st.label)===k);
    return matching.length?matching.map(st=>({slug:st.slug,label:st.label,disabled:false})):
      [{slug:"",label:localSkill(k)+" (nicht auf Charakterbogen)",disabled:true}];
  }):preferred;
  const actionLabel=gm?"SL-Wurf vorbereiten":"An SL senden";
  const categoryControls=data=>kind==="discover"?
    select("category1","Was möchtest du herausfinden?",Object.entries(DISCOVERY_CATEGORIES).map(([k,v])=>option(k,v,k===data?.category1)).join(""))+
    select("category2","Bei kritischem Erfolg: zweite Erkenntnis",option("same","Gleiche Kategorie",!data?.category2||data.category2==="same")+
      Object.entries(DISCOVERY_CATEGORIES).map(([k,v])=>option(k,v,k===data?.category2)).join("")):"";
  let formData;
  if(kind!=="discover"||preferred.length){
    formData=await ask(typeLabel(kind)+" · "+actor.name,
      '<p>Wähle die Fertigkeit, die deinem Ansatz entspricht. Der SL entscheidet über die Eignung.</p>'+
      select("skill","Fertigkeit",primaryOptions.map(st=>option(st.slug,st.label,st===primaryOptions.find(p=>!p.disabled),st.disabled)).join(""))+
      categoryControls()+area("approach","Was willst du sagen oder herausfinden? (optional, auch mündlich)"),actionLabel,others.length>0);
    if(!formData)return null;
  }else formData={more:true};
  if(formData.more){
    if(!others.length)return null;
    formData=await ask("Discover · Weitere Skills · "+actor.name,
      '<p>Schlage eine alternative Fertigkeit vor. Der SL entscheidet, ob sie geeignet ist, und legt den DC fest.</p>'+
      select("skill","Weitere Fertigkeiten",others.map(st=>option(st.slug,st.label)).join(""))+
      categoryControls(formData)+area("approach","Begründe deinen Ansatz (auch mündlich möglich)",formData.approach??""),actionLabel);
    if(!formData)return null;
  }
  const picked=choices.find(c=>c.slug===formData.skill);
  if(!picked) throw Error("Ungültige Fertigkeit.");
  return {encounterId:card.encounterId,round:card.round,...(card.epoch?{epoch:card.epoch}:{}),actorId:actor.id,actorName:actor.name,
    userId:game.user.id,kind,statSlug:picked.slug,label:picked.label,
    skill:normalizeSkill(picked.slug,picked.label),...(kind==="discover"?{category1:discoveryPreferences(formData)[0],category2:discoveryPreferences(formData)[1]}:{}),approach:String(formData.approach??"").slice(0,2000),requestId:random()};
}
async function submitRequest(card,kind) {
  if(!game.users.activeGM) throw Error("Gerade ist kein SL online.");
  const req=await chooseRequest(card,kind);
  if(!req) return;
  await sendCard("request",'<header><h3>Wurf-Anfrage · Runde '+req.round+'</h3></header>'+
    '<p><b>'+esc(req.actorName)+'</b> · '+esc(typeLabel(req.kind))+' · '+esc(req.label)+'</p>'+
    (req.kind==="discover"?preferencesHTML(req):"")+(req.approach?'<p>'+esc(req.approach)+'</p>':'<p>Ansatz wird am Tisch beschrieben.</p>')+
    '<p><small>Nur der SL wertet diese Anfrage aus.</small></p>',{req},gmIds());
  ui.notifications.info("Anfrage an den SL gesendet.");
}
function trustedRequest(msg,flags) {
  const req=structuredClone(flags.req);
  const author=getAuthor(msg);
  if(!author || author.id!==req.userId) throw Error("Anfrage ohne gültigen Absender.");
  const actor=game.actors.get(req.actorId);
  if(!actorOwns(actor,author)) throw Error("Absender besitzt diesen SC nicht.");
  const picked=stats(actor).find(st=>st.slug===req.statSlug);
  if(!picked) throw Error("Die Fertigkeit existiert nicht mehr auf dem Actor.");
  req.label=picked.label;req.actorName=actor.name;
  req.skill=normalizeSkill(picked.slug,picked.label);
  if(req.kind==="discover")[req.category1,req.category2]=discoveryPreferences(req);
  // Persist the actual immutable document id as the deduplication key.
  req.requestId=msg.id;
  req.approach=String(req.approach??"").slice(0,2000);
  return req;
}
async function rejectRequest(journal,req) {
  const s=stateOf(journal);validateRequest(s,req);
  s.handled.push(req.requestId);
  s.history.push({type:"abgelehnt",at:new Date().toISOString(),round:s.round,note:req.actorName+" · "+req.label});
  await save(journal,s);
  if(req.userId!==game.user.id) await sendCard("notice","<p>Deine Anfrage wurde nicht gewertet. Bitte stimme einen anderen Ansatz mit dem SL ab.</p>",{},[req.userId]);
}
async function resolveRequest(journal,req) {
  let s=stateOf(journal);validateRequest(s,req);
  const actor=game.actors.get(req.actorId);
  const stat=getStat(actor,req.statSlug);
  if(!stat?.roll) throw Error("PF2e-Statistik kann nicht gewürfelt werden.");
  const base=baseDC(req.kind,req.skill);
  const known=Object.hasOwn(req.kind==="influence"?INFLUENCE:DISCOVERY,req.skill);
  const dlg=await ask("SL · "+escapeTitle(req.actorName)+" / "+typeLabel(req.kind),
    '<p><b>'+esc(req.label)+'</b> · '+(known?"gelistete Fertigkeit":"nicht gelistet – DC als SL festlegen")+'</p>'+
    '<p>'+esc(req.approach||"Ansatz mündlich")+'</p>'+
    (req.kind==="discover"?preferencesHTML(req):"")+
    (req.kind==="influence"?'<p>Aktueller Influence-Modifikator: <b>'+sign(effectMod(s.effects))+'</b>. Ezakien +2 wirkt bei erstmaliger Erwähnung schon auf diesen Wurf.</p>':'<p>Discovery-DCs sind von Resistances/Weaknesses unberührt.</p>')+
    input("base","Basis-DC (vor dauerhafter Änderung)",base,"number")+
    input("situational","Zusätzlicher DC-Modifikator für diesen Wurf",0,"number")+
    (req.kind==="influence"?
      checkbox("sand","Sandpoint erwähnt (nur bei Failure / Critical Failure wirksam)")+
      checkbox("ez","Ezakien erwähnt (einmalig +2; vor dem Wurf)")+
      checkbox("condemn","Ezakien glaubhaft verurteilt (nach Auslösung; bei Erfolg einmalig −4)"):""),
    "Geheim würfeln");
  if(!dlg) return;
  s=stateOf(journal);validateRequest(s,req);
  const decision={base:Number(dlg.base),situational:Number(dlg.situational),sandMention:!!dlg.sand,ezMention:!!dlg.ez,condemn:!!dlg.condemn};
  const plan=planCheck(s,req,decision);
  const traits=req.kind==="influence"?["concentrate","linguistic"]:["concentrate","secret"];
  let roll=await stat.roll({dc:{value:plan.dc,visible:false},skipDialog:true,createMessage:false,extraRollOptions:["action:"+req.kind,...traits],traits});
  if(!roll) throw Error("Wurf abgebrochen; keine Punkte oder Auslöser geändert.");
  const rawNatural=roll.naturalResult??roll.dice?.find(d=>d.faces===20)?.total;
  const natural=rawNatural!=null&&Number.isFinite(Number(rawNatural))?Number(rawNatural):null;
  const total=Number(roll.total);
  if(!Number.isFinite(total)) throw Error("PF2e hat kein gültiges Würfelergebnis zurückgegeben.");
  const native=roll.degreeOfSuccess??roll.options?.degreeOfSuccess;
  const degree=Number.isInteger(native)&&native>=0&&native<=3?native:degreeOfSuccess(total,plan.dc,natural);
  const result=applyCheck(s,req,decision,plan,{degree,total,natural,formula:String(roll.formula??"")});
  let n=result.state;
  if(n.status==="active" && n.round===MAX_ROUNDS && n.acted.length===n.participants.length) n=nextRound(n,true);
  await save(journal,n);
  const e=result.entry;
  const resultText='<div class="ri-result ri-degree-'+e.degree+'"><b>'+esc(DEGREES[e.degree])+'</b><p>'+esc(e.actorName)+' · '+esc(typeLabel(e.kind))+' / '+esc(e.label)+'</p>'+
    '<p>'+esc(e.formula)+' = <b>'+e.total+'</b> (d20 '+esc(e.natural??"—")+') gegen DC <b>'+e.dc+'</b></p>'+
    (e.kind==="influence"?'<p>Influence Points: '+e.oldIP+' → '+e.ip+'</p>':
      '<p>'+e.discoveryCount+' Hinweis(e)'+(e.falseClue?' – <b>FALSCHEN Hinweis wählen!</b>':'')+'</p>'+preferencesHTML(req))+
    (effectMod(e.before)!==effectMod(e.after)?'<p>Dauerhafte DC-Änderung: '+sign(effectMod(e.before))+' → '+sign(effectMod(e.after))+'</p>':'')+
    '</div>'+thresholdText(e.newThresholds);
  await postGM(journal,resultText,e.requestId);
  if(req.userId!==game.user.id) await sendCard("notice","<p><b>"+esc(req.actorName)+"</b>: Deine Aktion wurde abgehandelt. Der SL beschreibt Nualias Reaktion.</p>",{},[req.userId]);
  if(n.status!=="active") await sendCard("notice","<p>Das Ritual ist beendet. Der SL schildert das Ergebnis.</p>");
}
function escapeTitle(value) {return String(value??"").replace(/[<>]/g,"");}
async function revealClue(journal,requestId) {
  const s=stateOf(journal);
  const check=findCheck(s,requestId);
  if(!check||check.kind!=="discover") throw Error("Kein aktiver Discovery Check.");
  const slot=pendingSlot(s,requestId);
  if(slot<0) throw Error("Alle Hinweise wurden bereits vergeben.");
  const category=(check.preferences??["skills","skills"])[slot]??"skills";
  const options=discoveryOptions(s,category,check.falseClue);
  const exhausted=canAnnounceExhaustion(s,check,category);
  const fallback=!options.length&&!exhausted;
  const eligible=fallback?Object.keys(DISCOVERY_CATEGORIES).filter(k=>k!==category).flatMap(k=>discoveryOptions(s,k,check.falseClue)):options;
  const radio=(id,body,checked=false)=>'<label class="ri-clue-option"><input type="radio" name="clueId" value="'+esc(id)+'"'+(checked?' checked':'')+'><span>'+body+'</span></label>';
  const list=(exhausted?radio("exhausted","<b>Keine weiteren Hinweise</b><br>"+esc(exhaustionText(category)),true):"")+
    eligible.map((c,i)=>radio(c.id,'<b>'+esc(c.title)+'</b> <small>'+esc(categoryLabel(c.category))+'</small><br>'+esc(c.text),i===0&&!exhausted)).join("");
  const data=await ask("Discovery · Hinweis "+(slot+1)+"/"+check.discoveryCount,
    '<p><b>Gewünscht: '+esc(categoryLabel(category))+'</b></p>'+
    (check.falseClue?'<p class="ri-notice">Kritischer Fehlschlag – eine falsche Erkenntnis senden. Spieler sehen keine Kennzeichnung.</p>':
      '<p>Wähle eine noch nicht mitgeteilte Erkenntnis. Bei Fertigkeiten werden die besten unbekannten Möglichkeiten zuerst angeboten.</p>')+
    (exhausted?'<p>Diese Kategorie war bereits vor diesem Check ausgeschöpft. Die Gruppe darf jetzt darüber informiert werden.</p>':'')+
    (fallback?'<p>Keine neue vorgefertigte Erkenntnis für dieses Ergebnis. Stimme ggf. eine andere Kategorie mit dem Spieler ab oder formuliere frei. Die Aussage „Keine weiteren Hinweise“ ist hier noch nicht zulässig.</p>':'')+
    '<div class="ri-clue-options">'+list+radio("custom","<b>Eigener Hinweis</b>",!eligible.length&&!exhausted)+'</div>'+
    area("text","Eigener Hinweis (nur bei dieser Auswahl)")+
    select("skill","Eigenen Hinweis optional als entdeckte Fertigkeit markieren",option("","Keine")+
      Object.keys(INFLUENCE).map(k=>option(k,localSkill(k)+(s.knownSkills.includes(k)?" (bekannt)":""))).join(""))+
    select("category","Kategorie bei eigenem Hinweis",Object.entries(DISCOVERY_CATEGORIES).map(([k,v])=>option(k,v,k===category)).join(""))+
    select("recipient","Sichtbarkeit",option("public","An die ganze Gruppe")+
      option("private","Nur an den handelnden Spieler (plus SL)"))+
    '<details><summary>Bereits mitgeteilte Hinweise</summary>'+clueList(activeClues(s),true)+'</details>',"Hinweis senden");
  if(!data)return;
  const isExhausted=data.clueId==="exhausted";
  if(isExhausted&&!exhausted)throw Error("Keine Ausschöpfungs-Info verfügbar.");
  const preset=data.clueId&&!["custom","exhausted"].includes(data.clueId)?eligible.find(c=>c.id===data.clueId):null;
  if(data.clueId&&!["custom","exhausted"].includes(data.clueId)&&!preset)throw Error("Ungültige Hinweisauswahl.");
  const visibility=data.recipient??"public";
  const ownerIds=game.users.contents.filter(u=>!u.isGM && actorOwns(game.actors.get(check.actorId),u)).map(u=>u.id);
  const recipientIds=visibility==="public"?[]:(game.users.get(check.userId)?.isGM?ownerIds:[check.userId]);
  const n=awardDiscovery(s,requestId,preset?.text??data.text,preset?.skill??(data.skill||null),visibility,
    {id:random(),clueId:preset?.id,category:isExhausted?category:preset?.category??data.category??category,recipientIds,exhausted:isExhausted});
  await save(journal,n);
  const recipients=visibility==="public"?null:[...gmIds(),...recipientIds];
  await sendCard("notice",'<p><b>Erkenntnis · '+esc(check.actorName)+'</b></p><p>'+esc(n.history.at(-1).text)+'</p>',{},recipients);
  await postGM(journal,"<p>Hinweis "+(slot+1)+" von "+check.discoveryCount+" vergeben.</p>",requestId);
}
function clueAudience(s,c) {
  return c.recipient==="public"?null:[...gmIds(),...privateRecipients(s,c)];
}
async function notifyWithdrawal(s,clue) {
  await sendCard("notice",'<p><b>Korrektur einer Erkenntnis</b></p><p>Bitte streicht diesen Hinweis aus euren Notizen:</p><p>'+esc(clue.text)+'</p>',{},clueAudience(s,clue));
}
async function editClue(journal) {
  const s=normalizeClueSlots(stateOf(journal));
  const clues=activeClues(s);
  if(!clues.length)throw Error("Es gibt noch keine aktiven Erkenntnisse.");
  const chosen=await ask("Erkenntnis korrigieren",
    select("id","Mitgeteilte Erkenntnis",clues.map(c=>option(c.id,"R"+c.round+" · "+categoryLabel(c.category)+(c.falseClue?" · FALSCH":"")+" · "+c.text)).join("")),"Weiter");
  if(!chosen)return;
  const clue=clues.find(c=>c.id===chosen.id);
  if(!clue)throw Error("Hinweis nicht gefunden.");
  const presets=CLUES.filter(c=>!!c.falseClue===!!clue.falseClue&&!clues.some(other=>other.id!==clue.id&&(other.clueId===c.id||(!c.falseClue&&c.skill&&!other.falseClue&&other.skill===c.skill))));
  const data=await ask("Erkenntnis korrigieren",
    '<p><b>R'+clue.round+' · '+esc(categoryLabel(clue.category))+'</b> · '+(clue.falseClue?"Falscher Hinweis (nur SL)":"Richtiger Hinweis")+' · '+(clue.recipient==="public"?"Gruppe":"Privat")+'</p>'+
    select("action","Aktion",option("edit","Korrigieren")+option("withdraw","Zurückziehen (Discovery-Slot wieder öffnen)"))+
    select("preset","Art der Korrektur",option("keep","Text ändern, bisherige Zuordnung behalten",true)+
      option("","Eigener Hinweis: Zuordnung ändern")+
      presets.map(c=>option(c.id,"Standardhinweis einsetzen: "+categoryLabel(c.category)+" / "+c.title)).join(""))+
    area("text","Hinweistext (bei eigenem Text)",clue.text)+
    select("category","Kategorie (bei eigener Zuordnung)",option("","Freier Hinweis",!clue.category)+
      Object.entries(DISCOVERY_CATEGORIES).map(([k,v])=>option(k,v,k===clue.category)).join(""))+
    select("skill","Entdeckte Fertigkeit (bei eigener Zuordnung)",option("","Keine",!clue.skill)+
      Object.keys(INFLUENCE).map(k=>option(k,localSkill(k),k===clue.skill)).join(""))+
    area("note","Grund der Korrektur (nur SL, optional)")+
    '<p>Beim Ersetzen durch einen Standardhinweis wird dessen fertiger Text verwendet. Die Empfänger bleiben unverändert. Spieler erhalten eine Korrektur; frühere Chatnachrichten bleiben als Verlauf bestehen.</p>',"Korrektur senden");
  if(!data)return;
  const r=correctClue(s,clue.id,{withdraw:data.action==="withdraw",preset:data.preset,text:data.text,category:data.category,skill:data.skill,note:data.note});
  await save(journal,r.state);
  if(r.after.voided)await notifyWithdrawal(r.state,r.before);
  else await sendCard("notice",'<p><b>Korrektur einer Erkenntnis</b></p><p>Statt: '+esc(r.before.text)+'</p><p><b>Aktuell:</b> '+esc(r.after.text)+'</p>',{},clueAudience(r.state,r.before));
  for(const c of r.invalidated)if(c.id!==r.before.id)await notifyWithdrawal(r.state,c);
  if(r.state.status==="active")await postRound(journal);
  await postGM(journal,"<p>Erkenntnis korrigiert.</p>",clue.requestId);
}
async function undoAction(journal) {
  const s=stateOf(journal),candidate=undoCandidate(s);
  if(!candidate)throw Error("Keine rückgängig machbare Aktion (ggf. nachträgliche manuelle Korrektur oder Ende).");
  if(activeJournal()&&activeJournal().id!==journal.id)throw Error("Ein anderer Encounter ist bereits aktiv.");
  const clues=activeClues(s).filter(c=>c.requestId===candidate.requestId);
  const data=await ask("Letzte Aktion rückgängig machen",
    '<p><b>R'+candidate.round+' · '+esc(candidate.actorName)+' · '+esc(typeLabel(candidate.kind))+' / '+esc(candidate.label)+'</b></p>'+
    '<p>IP, DC-Auslöser, erreichte Schwellen und die Aktion dieses SC werden zurückgesetzt. Er kann eine neue Anfrage senden. Noch offene Anfragen müssen über die neue Chatkarte erneut gesendet werden. '+clues.length+' zugehörige Erkenntnis(se) werden zurückgezogen.</p>'+
    (candidate.round<s.round?'<p><b>Der Encounter springt von Runde '+s.round+' zurück zu Runde '+candidate.round+'.</b> Spätere, leere Runden werden zurückgesetzt.</p>':'')+
    '<p>Bereits erzählte Informationen oder manuell vergebene Belohnungen müssen am Tisch separat korrigiert werden.</p>'+
    area("note","Grund (optional)"),"Rückgängig machen");
  if(!data)return;
  const r=undoLastAction(s,data.note);
  await save(journal,r.state);
  for(const c of r.revoked)await notifyWithdrawal(r.state,c);
  const author=game.users.get(candidate.userId);
  const users=author?.isGM?game.users.contents.filter(u=>!u.isGM&&actorOwns(game.actors.get(candidate.actorId),u)).map(u=>u.id):author?[author.id]:[];
  if(users.length)await sendCard("notice",'<p><b>'+esc(candidate.actorName)+'</b>: Deine letzte Aktion wurde zurückgenommen. Du kannst erneut eine Anfrage senden.</p>',{},[...gmIds(),...users]);
  if(s.status!=="active")await sendCard("notice","<p>Das Ritual geht weiter. Die letzte Aktion wurde korrigiert.</p>");
  await postRound(journal);await postGM(journal,"<p>Letzte Aktion rückgängig gemacht.</p>");
}
async function advance(journal) {
  const s=stateOf(journal);
  if(s.status!=="active") throw Error("Der Encounter ist beendet.");
  const missing=s.participants.filter(id=>!s.acted.includes(id));
  if(missing.length && !await confirm("Runde abschließen?",'<p>Noch ohne Aktion: '+esc(missing.map(actorName).join(", "))+'</p><p>Diese Versuche verfallen.</p>')) return;
  const n=nextRound(s);await save(journal,n);
  if(n.status==="active")await postRound(journal);
  else await sendCard("notice","<p>Die zehn Minuten sind abgelaufen. Der SL schildert das Ergebnis.</p>");
  await postGM(journal);
}
async function adjust(journal) {
  const s=stateOf(journal);
  if(s.status!=="active") throw Error("Nur laufende Encounter können korrigiert werden.");
  const data=await ask("SL-Korrektur",'<p>Einmalige Auslöser manuell korrigieren. Die Änderung gilt für alle künftigen Würfe; frühere Würfe werden nicht neu bewertet.</p>'+
    input("ip","Influence Points",s.ip,"number")+
    select("sand","Sandpoint-Resistance",[0,2,4].map(v=>option(v,sign(v),v===s.effects.sand)).join(""))+
    checkbox("ez","Ezakien +2 aktiv",s.effects.ez)+checkbox("weak","Weakness −4 aktiv",s.effects.weak)+
    area("note","Grund der Korrektur"),"Speichern");
  if(!data) return;
  const n=correction(s,{ip:data.ip,sand:data.sand,ez:!!data.ez,weak:!!data.weak,note:data.note});
  await save(journal,n);await postGM(journal,thresholdText(THRESHOLDS.filter(t=>n.reached.includes(t)&&!s.reached.includes(t))));
  if(n.status!=="active")await sendCard("notice","<p>Das Ritual ist beendet. Der SL schildert das Ergebnis.</p>");
}
async function manualCheck(journal) {
  const s=stateOf(journal);
  const remaining=s.participants.filter(id=>!s.acted.includes(id));
  if(!remaining.length) throw Error("Alle SC haben bereits gehandelt.");
  const data=await ask("SL-Wurf",select("kind","Aktivität",option("influence","Influence")+option("discover","Discover")),"Weiter");
  if(!data) return;
  const req=await chooseRequest({encounterId:s.id,round:s.round,participants:remaining,epoch:s.requestEpoch},data.kind,true);
  if(req)await resolveRequest(journal,req);
}
async function end(journal) {
  const s=stateOf(journal);
  if(s.status!=="active")throw Error("Der Encounter ist beendet.");
  if(!await confirm("Vorzeitig beenden?", "<p>Ein Ende unter 9 IP wird als Scheitern protokolliert. Fortfahren?</p>"))return;
  s.status=s.ip>=TARGET?"success":"failure";
  s.history.push({type:"end",at:new Date().toISOString(),round:s.round,note:"Manuell beendet."});
  await save(journal,s);await postGM(journal);
  await sendCard("notice","<p>Das Ritual ist beendet. Der SL schildert das Ergebnis.</p>");
}
function addButton(container,label,fn) {
  const b=document.createElement("button");b.type="button";b.textContent=label;
  b.addEventListener("click",event=>{event.preventDefault();event.stopPropagation();if(b.disabled)return;b.disabled=true;
    safe(fn).finally(()=>{b.disabled=false;});});
  container.append(b);
}
function renderCard(message,html) {
  const flags=message.flags?.[ID];
  if(!flags||!message.isContentVisible)return;
  const root=html instanceof HTMLElement?html:html?.[0];
  if(!root||root.querySelector(".ri-actions"))return;
  const card=root.querySelector(".ri-card")??root.querySelector(".message-content")??root;
  const container=document.createElement("div");container.className="ri-actions";
  if(flags.kind==="round" && getAuthor(message)?.isGM){
    if(!game.user.isGM){
      addButton(container,"Influence",()=>submitRequest(flags,"influence"));
      addButton(container,"Discover",()=>submitRequest(flags,"discover"));
    }
  }else if(flags.kind==="request"&&isActiveGM()){
    addButton(container,"Wurf prüfen",()=>exclusive(async()=>{
      const req=trustedRequest(message,flags),journal=findJournal(req.encounterId);
      if(!journal)throw Error("Encounter nicht gefunden.");
      await resolveRequest(journal,req);
    }));
    addButton(container,"Ablehnen",()=>exclusive(async()=>{
      const req=trustedRequest(message,flags),journal=findJournal(req.encounterId);
      if(!journal)throw Error("Encounter nicht gefunden.");
      await rejectRequest(journal,req);
    }));
  }else if(flags.kind==="gm"&&isActiveGM()&&getAuthor(message)?.isGM){
    const journal=findJournal(flags.encounterId);
    if(!journal)return;
    const s=stateOf(journal);
    if(flags.requestId){
      const e=findCheck(s,flags.requestId);
      if(e&&pendingSlot(s,flags.requestId)>=0)
        addButton(container,"Discovery-Hinweis senden",()=>exclusive(()=>revealClue(journal,flags.requestId)));
    }
    addButton(container,"Aktualisieren",()=>exclusive(async()=>{await save(journal,stateOf(journal));await postGM(journal);}));
    addButton(container,"SL-Journal",()=>exclusive(async()=>journal.sheet.render({force:true})));
    if(activeClues(s).length)addButton(container,"Erkenntnis korrigieren",()=>exclusive(()=>editClue(journal)));
    if(undoCandidate(s)&&(!activeJournal()||activeJournal().id===journal.id))
      addButton(container,"Letzte Aktion rückgängig",()=>exclusive(()=>undoAction(journal)));
    if(s.status==="active"){
      addButton(container,"Spieler-Buttons senden",()=>exclusive(()=>postRound(journal)));
      addButton(container,"Nächste Runde / Ende",()=>exclusive(async()=>{if(stateOf(journal).round!==flags.round||(stateOf(journal).requestEpoch??0)!==(flags.epoch??0))throw Error("Diese SL-Karte ist veraltet. Bitte zuerst aktualisieren.");await advance(journal);}));
      addButton(container,"SL-Wurf",()=>exclusive(()=>manualCheck(journal)));
      addButton(container,"IP / Auslöser korrigieren",()=>exclusive(()=>adjust(journal)));
      addButton(container,"Vorzeitig beenden",()=>exclusive(()=>end(journal)));
    }
  }
  if(container.childElementCount)card.append(container);
}
Hooks.on("renderChatMessageHTML",renderCard);
Hooks.once("ready",()=>{
  if(game.system.id!=="pf2e")return;
  game.modules.get(ID).api={
    open:()=>safe(()=>exclusive(async()=>{
      const journal=activeJournal();
      if(journal){await save(journal,stateOf(journal));await postGM(journal);}
      else await start();
    })),
    repost:()=>safe(()=>exclusive(async()=>{
      const journal=activeJournal();if(!journal)throw Error("Kein laufender Encounter.");await postRound(journal);
    })),
    journal:()=>safe(()=>exclusive(async()=>{
      const journal=activeJournal()??game.journal.contents.filter(j=>j.getFlag(ID,"state")).at(-1);
      if(!journal)throw Error("Kein Protokoll gefunden.");journal.sheet.render({force:true});
    }))
  };
  console.info(ID,"bereit; Start: game.modules.get('"+ID+"').api.open()");
});
