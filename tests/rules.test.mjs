import test from "node:test";
import assert from "node:assert/strict";
import {newEncounter,normalizeSkill,baseDC,effectMod,degreeOfSuccess,planCheck,applyCheck,nextRound,correction,awardDiscovery} from "../scripts/rules.mjs";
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
