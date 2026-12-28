import test from "node:test";
import assert from "node:assert/strict";
import {newEncounter,normalizeSkill,baseDC,effectMod,degreeOfSuccess,planCheck,applyCheck,nextRound,correction,awardDiscovery,discoveryOptions,discoveryPreferences,CLUES,categoryExhausted,canAnnounceExhaustion,pendingSlot,activeClues,correctClue,undoCandidate,undoLastAction,findCheck} from "../scripts/rules.mjs";
const make=()=>newEncounter("enc",["a","b","c","d"]);
const req=(s,id,kind="influence",skill="society")=>({encounterId:s.id,round:s.round,actorId:id,requestId:s.round+"-"+id,kind,skill,actorName:id,label:skill,userId:"u",approach:"Test"});
const doCheck=(s,id,degree,decision={},kind="influence",skill="society")=>{
  const r=req(s,id,kind,skill),p=planCheck(s,r,decision);
  return {...applyCheck(s,r,decision,p,{degree,total:p.dc,natural:10,formula:"1d20+8"}),plan:p};
};
test("degrees: ten above/below, natural 1/20",()=>{
  assert.equal(degreeOfSuccess(28,18,10),3);assert.equal(degreeOfSuccess(18,18,10),2);
  assert.equal(degreeOfSuccess(17,18,10),1);assert.equal(degreeOfSuccess(8,18,10),0);
  assert.equal(degreeOfSuccess(15,18,20),2);assert.equal(degreeOfSuccess(28,18,1),2);
  assert.equal(degreeOfSuccess(1,40,1),0);assert.equal(degreeOfSuccess(40,1,20),3);
});
test("listed skills, alternative skills, localized Lore",()=>{
  assert.equal(baseDC("influence","society"),18);assert.equal(baseDC("influence","performance"),22);
  assert.equal(baseDC("discover",normalizeSkill("dämonenkunde")),18);
  assert.equal(baseDC("discover","perception"),20);assert.equal(baseDC("discover","arcana"),20);
});
test("Sandpoint triggers once only, with ordinary or critical failure",()=>{
  let s=make();s=doCheck(s,"a",2,{sandMention:true}).state;assert.equal(s.effects.sand,0);
  s=doCheck(s,"b",1,{sandMention:true}).state;assert.equal(s.effects.sand,2);
  s=doCheck(s,"c",0,{sandMention:true}).state;assert.equal(s.effects.sand,2);assert.equal(s.ip,0);
  assert.equal(doCheck(make(),"a",0,{sandMention:true}).state.effects.sand,4);
});
test("Ezakien applied before roll, condemnation applied after success, never stacks",()=>{
  let s=doCheck(make(),"a",1,{sandMention:true}).state;
  let r=doCheck(s,"b",1,{ezMention:true});assert.equal(r.plan.dc,22);s=r.state;
  assert.equal(effectMod(s.effects),4);
  r=doCheck(s,"c",2,{condemn:true});assert.equal(r.plan.dc,22);s=r.state;
  assert.equal(effectMod(s.effects),0);assert.equal(s.ip,1);
  s=doCheck(s,"d",2,{condemn:true,ezMention:true}).state;assert.equal(effectMod(s.effects),0);
});
test("weakness can lower below original DC; failure cannot trigger it",()=>{
  let s=doCheck(make(),"a",2,{ezMention:true}).state;
  s=doCheck(s,"b",1,{condemn:true}).state;assert.equal(effectMod(s.effects),2);
  s=doCheck(s,"c",2,{condemn:true}).state;assert.equal(effectMod(s.effects),-2);
  assert.equal(planCheck(s,req(s,"d"),{}).dc,16);
});
test("discovery is unaffected by modifiers and never awards influence",()=>{
  let s=doCheck(make(),"a",0,{sandMention:true}).state;
  s=doCheck(s,"b",1,{ezMention:true}).state;
  const r=doCheck(s,"c",3,{sandMention:true,condemn:true},"discover","society");
  assert.equal(r.plan.dc,19);assert.equal(r.state.ip,0);assert.equal(effectMod(r.state.effects),6);
  assert.equal(r.entry.discoveryCount,2);assert.equal(r.entry.falseClue,false);
});
test("critical discovery failure allows one false clue, not a learned skill",()=>{
  let {state:s,entry}=doCheck(make(),"a",0,{},"discover","society");
  assert.equal(entry.discoveryCount,1);assert.equal(entry.falseClue,true);
  s=awardDiscovery(s,entry.requestId,"Irreführender Hinweis","religion","private");
  assert.deepEqual(s.knownSkills,[]);
  assert.throws(()=>awardDiscovery(s,entry.requestId,"zweiter"),/bereits/);
});
test("two truthful discovery clues are logged, skill marked known",()=>{
  let {state:s,entry}=doCheck(make(),"a",3,{},"discover","society");
  s=awardDiscovery(s,entry.requestId,"Society","society");
  s=awardDiscovery(s,entry.requestId,"Empfindlichkeit");
  assert.deepEqual(s.knownSkills,["society"]);
  assert.throws(()=>awardDiscovery(s,entry.requestId,"dritter"),/bereits/);
});
test("one action per PC and round; reject stale request and wrong actor",()=>{
  let s=make();const old=req(s,"a");
  s=doCheck(s,"a",2).state;
  assert.throws(()=>doCheck(s,"a",2),/bereits/);
  assert.throws(()=>doCheck(s,"x",2),/nicht teil/);
  s=nextRound(s);
  assert.throws(()=>planCheck(s,old,{}),/aktuellen Runde/);
  assert.equal(doCheck(s,"a",2).state.ip,2);
});
test("thresholds awarded immediately and never repeated after point loss",()=>{
  let s=make();
  s=doCheck(s,"a",3).state;let r=doCheck(s,"b",2);
  assert.deepEqual(r.entry.newThresholds,[3]);
  s=doCheck(r.state,"c",0).state;
  r=doCheck(s,"d",2);assert.deepEqual(r.entry.newThresholds,[]);
  s=nextRound(r.state);s=doCheck(s,"a",3).state;
  r=doCheck(s,"b",3);assert.deepEqual(r.entry.newThresholds,[6]);
  r=doCheck(r.state,"c",3);assert.deepEqual(r.entry.newThresholds,[9]);
  assert.equal(r.state.status,"success");assert.equal(r.state.ip,9);
  assert.throws(()=>doCheck(r.state,"d",3),/beendet/);
});
test("ten rounds then failure, no eleventh",()=>{
  let s=make();for(let i=1;i<=9;i++)s=nextRound(s);
  assert.equal(s.round,10); assert.equal(s.status,"active");
  s=nextRound(s);assert.equal(s.status,"failure");assert.equal(s.round,10);
});
test("manual corrections persist and respect dependent weakness",()=>{
  let s=correction(make(),{ip:4,sand:4,ez:false,weak:true,note:"test"});
  assert.equal(s.effects.weak,false);assert.equal(s.ip,4);assert.deepEqual(s.reached,[3]);
  assert.equal(s.history[0].note,"test");
  assert.equal(correction(s,{ip:9,sand:2,ez:true,weak:true}).status,"success");
});

test("discovery categories persist, lowest remaining skill and ties",()=>{
  let s=make(),r={...req(s,"a","discover","society"),category1:"skills",category2:"resistances"};
  assert.deepEqual(discoveryPreferences(r),["skills","resistances"]);
  assert.deepEqual(discoveryPreferences({category1:"weaknesses",category2:"same"}),["weaknesses","weaknesses"]);
  assert.deepEqual(discoveryPreferences({category1:"__proto__"}),["skills","skills"]);
  let result=applyCheck(s,r,{},planCheck(s,r,{}),{degree:3,total:30,natural:20});
  s=result.state;assert.deepEqual(result.entry.preferences,["skills","resistances"]);
  assert.deepEqual(discoveryOptions(s,"skills").map(c=>c.skill),["society"]);
  assert.throws(()=>awardDiscovery(s,r.requestId,"",null,"public",{category:"skills",clueId:"skill-religion"}),/verfügbar/);
  s=awardDiscovery(s,r.requestId,"",null,"public",{category:"skills",clueId:"skill-society"});
  assert.deepEqual(discoveryOptions(s,"skills").map(c=>c.skill),["religion","diplomacy"]);
  assert.match(s.history.at(-1).text,/Society/);
  s=awardDiscovery(s,r.requestId,"",null,"public",{category:"resistances",clueId:"resist-sandpoint"});
  assert.deepEqual(discoveryOptions(s,"resistances").map(c=>c.id),["resist-ezakien"]);
  assert.deepEqual(s.knownSkills,["society"]);
});
test("false preset stays false privately, does not exhaust true clues",()=>{
  let {state:s,entry}=doCheck(make(),"a",0,{},"discover","society");
  assert.ok(discoveryOptions(s,"weaknesses",true).every(c=>c.falseClue));
  assert.throws(()=>awardDiscovery(s,entry.requestId,"",null,"private",{category:"weaknesses",clueId:"weak-condemn"}),/verfügbar/);
  s=awardDiscovery(s,entry.requestId,"",null,"private",{category:"weaknesses",clueId:"false-weak-defend",recipientIds:["u"]});
  const clue=s.history.at(-1);
  assert.equal(clue.falseClue,true);assert.deepEqual(clue.recipientIds,["u"]);
  assert.deepEqual(discoveryOptions(s,"weaknesses").map(c=>c.id),["weak-condemn"]);
  assert.deepEqual(discoveryOptions(s,"weaknesses",true).map(c=>c.id),["false-weak-minimize"]);
  assert.deepEqual(s.knownSkills,[]);
});
test("catalog IDs are unique, categories have truthful and false options",()=>{
  assert.equal(new Set(CLUES.map(c=>c.id)).size,CLUES.length);
  for(const category of ["skills","resistances","weaknesses","biases"]){
    assert.ok(discoveryOptions(make(),category).length);
    assert.ok(discoveryOptions(make(),category,true).length);
  }
});

const discoveryCheck=(s,id,degree,category,second=category)=>{
  const r={...req(s,id,"discover","society"),category1:category,category2:second,
    epoch:s.requestEpoch??0,requestId:s.round+"-"+id+"-"+s.history.length};
  return applyCheck(s,r,{},planCheck(s,r,{}),{degree,total:20,natural:10});
};
test("category exhaustion is announced only on a later successful check, not when last clue is revealed",()=>{
  let a=discoveryCheck(make(),"a",3,"weaknesses");
  let s=awardDiscovery(a.state,a.entry.requestId,"",null,"public",{category:"weaknesses",clueId:"weak-condemn"});
  assert.equal(categoryExhausted(s,"weaknesses"),true);
  assert.equal(canAnnounceExhaustion(s,a.entry,"weaknesses"),false);
  assert.throws(()=>awardDiscovery(s,a.entry.requestId,"",null,"public",{category:"weaknesses",exhausted:true}),/Noch keine/);
  const b=discoveryCheck(s,"b",0,"weaknesses");
  assert.equal(canAnnounceExhaustion(b.state,b.entry,"weaknesses"),false);
  const c=discoveryCheck(b.state,"c",1,"weaknesses");
  assert.equal(pendingSlot(c.state,c.entry.requestId),-1);
  const d=discoveryCheck(c.state,"d",2,"weaknesses");
  assert.equal(canAnnounceExhaustion(d.state,d.entry,"weaknesses"),true);
  s=awardDiscovery(d.state,d.entry.requestId,"",null,"public",{category:"weaknesses",exhausted:true});
  assert.equal(s.history.at(-1).exhausted,true);
  assert.match(s.history.at(-1).text,/Keine weiteren Hinweise zu Weaknesses/);
  assert.equal(pendingSlot(s,d.entry.requestId),-1);
});
test("personal biases have three grounded facts, false clues never count as found",()=>{
  let s=make();
  assert.equal(discoveryOptions(s,"biases").length,3);
  assert.equal(discoveryOptions(s,"biases",true).length,2);
  assert.deepEqual(discoveryPreferences({category1:"biases"}),["biases","biases"]);
  const a=discoveryCheck(s,"a",0,"biases");
  s=awardDiscovery(a.state,a.entry.requestId,"",null,"public",{category:"biases",clueId:"false-bias-judgment"});
  assert.equal(discoveryOptions(s,"biases").length,3);
  assert.equal(categoryExhausted(s,"biases"),false);
});
test("clue correction preserves recipient/truth, withdraw reopens the original critical-success slot",()=>{
  const a=discoveryCheck(make(),"a",3,"skills","biases");
  let s=awardDiscovery(a.state,a.entry.requestId,"",null,"private",{category:"skills",clueId:"skill-society",recipientIds:["u"]});
  s=awardDiscovery(s,a.entry.requestId,"",null,"public",{category:"biases",clueId:"bias-shame"});
  const [first,second]=activeClues(s);
  let c=correctClue(s,first.id,{preset:"keep",text:"Society: präzisiert"});
  assert.equal(c.after.clueId,"skill-society");assert.deepEqual(c.after.recipientIds,["u"]);
  assert.equal(c.after.falseClue,false);assert.equal(c.state.history.at(-1).type,"clue-correction");
  assert.deepEqual(c.state.knownSkills,["society"]);
  c=correctClue(c.state,first.id,{withdraw:true});
  assert.deepEqual(c.state.knownSkills,[]);assert.equal(pendingSlot(c.state,a.entry.requestId),0);
  assert.equal(activeClues(c.state)[0].id,second.id);
  s=awardDiscovery(c.state,a.entry.requestId,"",null,"public",{category:"skills",clueId:"skill-society"});
  assert.equal(activeClues(s).at(-1).slot,0);assert.equal(pendingSlot(s,a.entry.requestId),-1);
});
test("withdrawing a true clue invalidates earlier exhaustion notices, keeping audit",()=>{
  let a=discoveryCheck(make(),"a",2,"weaknesses");
  let s=awardDiscovery(a.state,a.entry.requestId,"",null,"public",{category:"weaknesses",clueId:"weak-condemn"});
  let b=discoveryCheck(s,"b",2,"weaknesses");
  s=awardDiscovery(b.state,b.entry.requestId,"",null,"public",{category:"weaknesses",exhausted:true});
  const first=activeClues(s)[0];
  const c=correctClue(s,first.id,{withdraw:true});
  assert.equal(c.invalidated.length,1);assert.equal(activeClues(c.state).length,0);
  assert.equal(categoryExhausted(c.state,"weaknesses"),false);
  assert.equal(pendingSlot(c.state,b.entry.requestId),0);
  assert.equal(c.state.history.filter(e=>e.type==="clue"&&e.voided).length,2);
});
test("undo restores points, effects, thresholds, actions and reverses empty later rounds",()=>{
  let s=doCheck(make(),"a",3).state;
  const b=doCheck(s,"b",2,{ezMention:true,condemn:true});
  assert.equal(b.state.ip,3);assert.equal(effectMod(b.state.effects),-2);
  s=nextRound(nextRound(b.state));
  const result=undoLastAction(s,"falscher Wurf");s=result.state;
  assert.equal(s.round,1);assert.equal(s.ip,2);assert.deepEqual(s.reached,[]);
  assert.equal(effectMod(s.effects),0);assert.deepEqual(s.acted,["a"]);
  assert.equal(s.history.filter(e=>e.type==="round"&&e.voided).length,2);
  assert.equal(findCheck(s,b.entry.requestId),undefined);
  assert.throws(()=>planCheck(s,{...req(s,"b"),requestId:"stale"},{}),/Chatkarte/);
  const fresh={...req(s,"b"),requestId:"fresh",epoch:s.requestEpoch};
  assert.equal(planCheck(s,fresh,{}).dc,18);
  assert.ok(s.handled.includes(b.entry.requestId));
  assert.equal(undoCandidate(s).actorId,"a");
});
test("undo discovery removes its clues and leaves other discoveries; old request is closed",()=>{
  let a=discoveryCheck(make(),"a",2,"skills");
  let s=awardDiscovery(a.state,a.entry.requestId,"",null,"public",{category:"skills",clueId:"skill-society"});
  let b=discoveryCheck(s,"b",2,"skills");
  s=awardDiscovery(b.state,b.entry.requestId,"",null,"private",{category:"skills",clueId:"skill-religion",recipientIds:["u"]});
  const result=undoLastAction(s);
  assert.deepEqual(result.state.knownSkills,["society"]);
  assert.equal(result.revoked[0].clueId,"skill-religion");
  assert.equal(activeClues(result.state).length,1);assert.equal(pendingSlot(result.state,b.entry.requestId),-1);
  assert.throws(()=>awardDiscovery(result.state,b.entry.requestId,"Text"),/aktiver/);
});
test("undo can reopen a success or automatic final failure, but not silently undo manual IP correction",()=>{
  let s=correction(make(),{ip:8,sand:0});
  s=doCheck(s,"a",2).state;
  assert.equal(s.status,"success");
  s=undoLastAction(s).state;assert.equal(s.status,"active");assert.equal(s.ip,8);
  assert.equal(undoCandidate(s),null);
  s=newEncounter("enc",["a"]);for(let i=1;i<10;i++)s=nextRound(s);
  s=doCheck(s,"a",1).state;s=nextRound(s,true);
  assert.equal(s.status,"failure");s=undoLastAction(s).state;
  assert.equal(s.status,"active");assert.equal(s.round,10);assert.deepEqual(s.acted,[]);
  s=doCheck(make(),"a",2).state;s=correction(s,{ip:4,sand:0});
  assert.equal(undoCandidate(s),null);
});
