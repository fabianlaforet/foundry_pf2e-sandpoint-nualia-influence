import test from "node:test";
import assert from "node:assert/strict";
const ID="pf2e-ritual-influence";
test("mock Foundry V14: start, player request, GM adjudication, persistent private journal, discovery, duplicate and round",async()=>{
  const hooks={},messages=[],journals=[],dialogQueue=[],warnings=[],errors=[],rollArgs=[];
  let serial=0;
  const gm={id:"gm",isGM:true}, player={id:"player",isGM:false};
  const statistic={slug:"society",label:"Society",roll:async args=>{
    rollArgs.push(args);return {total:20,naturalResult:12,degreeOfSuccess:2,formula:"1d20+8"};
  }};
  const actor={id:"a",name:"Test SC",type:"character",hasPlayerOwner:true,skills:{society:statistic},getStatistic:key=>key==="society"?statistic:null,testUserPermission:u=>u.id==="player"};
  player.character=actor;
  class El {
    constructor(){this.children=[];this.handlers={};this.disabled=false;}
    querySelector(){return null;}
    append(b){this.children.push(b);}
    addEventListener(name,fn){this.handlers[name]=fn;}
    get childElementCount(){return this.children.length;}
  }
  globalThis.HTMLElement=El;
  globalThis.document={createElement:()=>new El()};
  globalThis.Hooks={on:(k,f)=>hooks[k]=f,once:(k,f)=>hooks[k]=f};
  const chat={getSpeaker:()=>({alias:"Test"}),create:async data=>{
    const msg={...data,id:"msg"+(++serial),author:game.user,isContentVisible:true};
    messages.push(msg);return msg;
  }};
  const journalClass={create:async data=>{
    const j={id:"journal"+(++serial),...data,
      pages:{contents:[{text:data.pages[0].text,update:async function(v){this.text.content=v["text.content"];}}]},
      getFlag(namespace,key){return this.flags?.[namespace]?.[key];},
      async setFlag(namespace,key,val){this.flags[namespace][key]=structuredClone(val);},
      sheet:{render(){}}
    };
    journals.push(j);return j;
  }};
  const module={};
  globalThis.CONFIG={ChatMessage:{documentClass:chat},JournalEntry:{documentClass:journalClass}};
  globalThis.game={system:{id:"pf2e"},user:gm,users:{contents:[gm,player],activeGM:gm,get:id=>[gm,player].find(u=>u.id===id)},
    actors:{contents:[actor],get:id=>id==="a"?actor:null},journal:{contents:journals},modules:new Map([[ID,module]])};
  globalThis.foundry={utils:{randomID:()=>"id"+(++serial)},applications:{api:{DialogV2:{wait:async()=>dialogQueue.shift(),confirm:async()=>true}}}};
  globalThis.ui={notifications:{error:t=>errors.push(t),warn:t=>warnings.push(t),info:()=>{}}};
  await import("../scripts/main.mjs");hooks.ready();
  dialogQueue.push({actor_a:"on"});await module.api.open();
  assert.equal(journals.length,1);const j=journals[0];
  assert.deepEqual(j.ownership,{default:0});
  let s=j.getFlag(ID,"state");assert.equal(s.round,1);
  const card=messages.find(m=>m.flags[ID].kind==="round");
  assert.equal(card.whisper,undefined);
  assert.deepEqual(Object.keys(card.flags[ID]).sort(),["encounterId","kind","participants","round"]);
  const buttonsFor=(msg,user)=>{
    game.user=user;const root=new El();hooks.renderChatMessageHTML(msg,root);
    return root.children[0]?.children??[];
  };
  const click=async(btn)=>{btn.handlers.click({preventDefault(){},stopPropagation(){}});
    while(btn.disabled) await new Promise(r=>setTimeout(r,1));
  };
  const playerButtons=buttonsFor(card,player);
  assert.deepEqual(playerButtons.map(b=>b.textContent),["Influence","Discover"]);
  dialogQueue.push({skill:"society",approach:"Versuch"});await click(playerButtons[0]);
  const request=messages.at(-1);assert.equal(request.flags[ID].kind,"request");assert.deepEqual(request.whisper,["gm"]);
  assert.equal(buttonsFor(request,player).length,0);
  const gmButtons=buttonsFor(request,gm);
  dialogQueue.push({base:"18",situational:"0",ez:"on"});
  await click(gmButtons[0]);s=j.getFlag(ID,"state");
  assert.equal(s.effects.ez,true);assert.equal(s.ip,1);assert.deepEqual(s.acted,["a"]);
  assert.equal(rollArgs[0].dc.value,20);assert.equal(rollArgs[0].createMessage,false);
  const result=messages.find(m=>m.flags[ID].kind==="gm" && m.flags[ID].requestId);
  assert.deepEqual(result.whisper,["gm"]);assert.match(result.content,/Success/);
  assert.match(j.pages.contents[0].text.content,/Society/);
  const notice=messages.at(-1);assert.deepEqual(notice.whisper,["player"]);assert.doesNotMatch(notice.content,/Success|DC/);
  const count=rollArgs.length;await click(gmButtons[0]);assert.equal(rollArgs.length,count);assert.match(errors.at(-1),/bereits/);
  const next=buttonsFor(result,gm).find(b=>b.textContent==="Nächste Runde / Ende");
  await click(next);s=j.getFlag(ID,"state");assert.equal(s.round,2);assert.equal(s.acted.length,0);
  const playerCard=messages.filter(m=>m.flags[ID].kind==="round").at(-1);
  dialogQueue.push({skill:"society",approach:"Beobachten"});await click(buttonsFor(playerCard,player)[1]);
  const discover=messages.at(-1);dialogQueue.push({base:"19",situational:"0"});await click(buttonsFor(discover,gm)[0]);
  assert.equal(rollArgs.at(-1).dc.value,19);assert.equal(j.getFlag(ID,"state").ip,1);
  const discoveryResult=messages.filter(m=>m.flags[ID].kind==="gm" && m.flags[ID].requestId).at(-1);
  dialogQueue.push({text:"Erkenntnis",skill:"society",recipient:"private"});
  await click(buttonsFor(discoveryResult,gm).find(b=>b.textContent==="Discovery-Hinweis senden"));
  assert.deepEqual(j.getFlag(ID,"state").knownSkills,["society"]);
  assert.ok(messages.some(m=>m.content.includes("Erkenntnis") && m.whisper?.includes("player")));
  assert.equal(warnings.length,0);
});
