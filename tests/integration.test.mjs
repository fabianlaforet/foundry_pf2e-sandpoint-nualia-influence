import test from "node:test";
import assert from "node:assert/strict";
const ID="pf2e-ritual-influence";
test("mock Foundry V14: start, player request, GM adjudication, persistent private journal, discovery, duplicate and round",async()=>{
  const hooks={},messages=[],journals=[],dialogQueue=[],warnings=[],errors=[],rollArgs=[],dialogs=[];
  let serial=0,degree=2;
  const gm={id:"gm",isGM:true}, player={id:"player",isGM:false};
  const statistic={slug:"society",label:"Society",roll:async args=>{
    rollArgs.push(args);return {total:20,naturalResult:12,degreeOfSuccess:degree,formula:"1d20+8"};
  }};
  const perception={...statistic,slug:"perception",label:"Perception"};
  const arcana={...statistic,slug:"arcana",label:"Arcana"};
  const lore={...statistic,slug:"demon-lore",label:"Demon Lore"};
  const skills={society:statistic,arcana,"demon-lore":lore};
  const actor={id:"a",name:"Test SC",type:"character",hasPlayerOwner:true,skills,perception,getStatistic:key=>skills[key]??(key==="perception"?perception:null),testUserPermission:u=>u.id==="player"};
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
  globalThis.foundry={utils:{randomID:()=>"id"+(++serial)},applications:{api:{DialogV2:{wait:async d=>{dialogs.push(d);return dialogQueue.shift();},confirm:async()=>true}}}};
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
  dialogQueue.push({more:true,skill:"society",category1:"resistances",category2:"skills",approach:"Beobachten"},
    {skill:"arcana",category1:"resistances",category2:"skills",approach:"Beobachten"});
  await click(buttonsFor(playerCard,player)[1]);
  const firstDialog=dialogs.at(-2),otherDialog=dialogs.at(-1);
  assert.match(firstDialog.content,/Demon Lore/);assert.match(firstDialog.content,/Society/);assert.match(firstDialog.content,/Perception/);
  assert.doesNotMatch(firstDialog.content,/Arcana/);
  assert.ok(firstDialog.buttons.some(b=>b.label==="Weitere Skills"));
  assert.match(otherDialog.content,/Arcana/);assert.match(otherDialog.content,/value="resistances" selected/);
  const discover=messages.at(-1);assert.equal(discover.flags[ID].req.skill,"arcana");
  assert.match(discover.content,/Resistances/);assert.match(discover.content,/Influence Skills/);
  degree=3;
  dialogQueue.push({base:"20",situational:"0"});await click(buttonsFor(discover,gm)[0]);
  assert.equal(rollArgs.at(-1).dc.value,20);assert.equal(j.getFlag(ID,"state").ip,1);
  const discoveryResult=messages.filter(m=>m.flags[ID].kind==="gm" && m.flags[ID].requestId).at(-1);
  dialogQueue.push({clueId:"resist-ezakien",recipient:"public"});
  await click(buttonsFor(discoveryResult,gm).find(b=>b.textContent==="Discovery-Hinweis senden"));
  assert.match(dialogs.at(-1).content,/resist-ezakien/);
  assert.doesNotMatch(dialogs.at(-1).content,/skill-society/);
  let latestGM=messages.at(-1);
  dialogQueue.push({clueId:"skill-society",recipient:"private"});
  await click(buttonsFor(latestGM,gm).find(b=>b.textContent==="Discovery-Hinweis senden"));
  assert.match(dialogs.at(-1).content,/skill-society/);
  assert.match(dialogs.at(-1).content,/Bereits mitgeteilte Hinweise/);
  assert.deepEqual(j.getFlag(ID,"state").knownSkills,["society"]);
  s=j.getFlag(ID,"state");
  const [publicClue,privateClue]=s.history.filter(e=>e.type==="clue");
  assert.equal(publicClue.clueId,"resist-ezakien");assert.deepEqual(privateClue.recipientIds,["player"]);
  assert.ok(messages.some(m=>m.content.includes(publicClue.text)&&!m.whisper));
  assert.ok(messages.some(m=>m.content.includes(privateClue.text)&&m.whisper?.includes("player")));
  await click(buttonsFor(messages.at(-1),gm).find(b=>b.textContent==="Nächste Runde / Ende"));
  const round3=messages.filter(m=>m.flags[ID].kind==="round").at(-1);
  assert.match(round3.content,/Gemeinsam gesammelte Erkenntnisse/);
  assert.ok(round3.content.includes(publicClue.text));assert.ok(!round3.content.includes(privateClue.text));
  assert.ok(messages.some(m=>m.content.includes("Runde 3 · Deine privaten Erkenntnisse")&&m.content.includes(privateClue.text)&&m.whisper?.includes("player")));
  degree=0;
  dialogQueue.push({skill:"society",category1:"weaknesses",category2:"same",approach:"Beobachten"});
  await click(buttonsFor(round3,player)[1]);
  dialogQueue.push({base:"19",situational:"0"});
  await click(buttonsFor(messages.at(-1),gm)[0]);
  latestGM=messages.filter(m=>m.flags[ID].kind==="gm"&&m.flags[ID].requestId).at(-1);
  dialogQueue.push({clueId:"false-weak-defend",recipient:"public"});
  await click(buttonsFor(latestGM,gm).find(b=>b.textContent==="Discovery-Hinweis senden"));
  assert.match(dialogs.at(-1).content,/Kritischer Fehlschlag/);
  const falseClue=j.getFlag(ID,"state").history.at(-1);
  assert.equal(falseClue.falseClue,true);
  const falseNotice=messages.find(m=>m.content.includes(falseClue.text)&&!m.whisper);
  assert.doesNotMatch(falseNotice.content,/FALSCH|Critical Failure/);
  await click(buttonsFor(messages.at(-1),gm).find(b=>b.textContent==="Nächste Runde / Ende"));
  const round4=messages.filter(m=>m.flags[ID].kind==="round").at(-1);
  assert.ok(round4.content.includes(falseClue.text));
  assert.doesNotMatch(round4.content,/FALSCH|Critical Failure/);
  assert.ok(!round4.content.includes(privateClue.text));
  const gmRound4=messages.at(-1);
  dialogQueue.push({note:"Falscher Wurf"});
  await click(buttonsFor(gmRound4,gm).find(b=>b.textContent==="Letzte Aktion rückgängig"));
  s=j.getFlag(ID,"state");
  assert.equal(s.round,3);assert.equal(s.requestEpoch,1);assert.equal(s.acted.length,0);
  assert.ok(s.history.find(e=>e.type==="clue"&&e.clueId===falseClue.clueId).voided);
  assert.ok(messages.some(m=>m.content.includes("streicht diesen Hinweis")&&m.content.includes(falseClue.text)&&!m.whisper));
  let newRound=messages.filter(m=>m.flags[ID].kind==="round").at(-1);
  assert.equal(newRound.flags[ID].epoch,1);assert.ok(!newRound.content.includes(falseClue.text));
  // Edit a private clue without sharing it publicly. Keep its known-skill association.
  const beforeEdit=messages.length;
  dialogQueue.push({id:privateClue.id},{action:"edit",preset:"keep",text:"Society: korrigierte private Erkenntnis",note:"Präzisierung"});
  await click(buttonsFor(messages.at(-1),gm).find(b=>b.textContent==="Erkenntnis korrigieren"));
  const edited=j.getFlag(ID,"state").history.find(e=>e.type==="clue"&&e.id===privateClue.id);
  assert.equal(edited.text,"Society: korrigierte private Erkenntnis");
  assert.deepEqual(edited.recipientIds,["player"]);
  assert.ok(messages.slice(beforeEdit).some(m=>m.content.includes(edited.text)&&m.whisper?.includes("player")));
  assert.ok(!messages.slice(beforeEdit).some(m=>m.content.includes(edited.text)&&!m.whisper));
  // Re-submit with the latest card and test the new category in both dialogs.
  newRound=messages.filter(m=>m.flags[ID].kind==="round").at(-1);
  degree=2;
  dialogQueue.push({skill:"society",category1:"biases",category2:"same",approach:"Beobachten"});
  await click(buttonsFor(newRound,player)[1]);assert.match(dialogs.at(-1).content,/Persönliche Voreingenommenheit/);
  const biasReq=messages.at(-1);assert.equal(biasReq.flags[ID].req.epoch,1);
  dialogQueue.push({base:"19",situational:"0"});await click(buttonsFor(biasReq,gm)[0]);
  latestGM=messages.filter(m=>m.flags[ID].kind==="gm"&&m.flags[ID].requestId).at(-1);
  dialogQueue.push({clueId:"bias-judgment",recipient:"public"});
  await click(buttonsFor(latestGM,gm).find(b=>b.textContent==="Discovery-Hinweis senden"));
  assert.match(dialogs.at(-1).content,/bias-judgment/);
  const bias=j.getFlag(ID,"state").history.at(-1);
  dialogQueue.push({id:bias.id},{action:"withdraw",note:"Anderen Hinweis wählen"});
  await click(buttonsFor(messages.at(-1),gm).find(b=>b.textContent==="Erkenntnis korrigieren"));
  const correctedGM=messages.at(-1);
  assert.ok(j.getFlag(ID,"state").history.find(e=>e.id===bias.id).voided);
  dialogQueue.push({clueId:"bias-shame",recipient:"public"});
  await click(buttonsFor(correctedGM,gm).find(b=>b.textContent==="Discovery-Hinweis senden"));
  assert.equal(j.getFlag(ID,"state").history.at(-1).clueId,"bias-shame");
  // Learn the only weakness, then do another successful check: exhaustion appears only then.
  const advance=async()=>click(buttonsFor(messages.at(-1),gm).find(b=>b.textContent==="Nächste Runde / Ende"));
  const discoverWeakness=async()=>{
    const r=messages.filter(m=>m.flags[ID].kind==="round").at(-1);
    dialogQueue.push({skill:"society",category1:"weaknesses",category2:"same"});
    await click(buttonsFor(r,player)[1]);
    dialogQueue.push({base:"19",situational:"0"});await click(buttonsFor(messages.at(-1),gm)[0]);
    return messages.filter(m=>m.flags[ID].kind==="gm"&&m.flags[ID].requestId).at(-1);
  };
  await advance();latestGM=await discoverWeakness();
  dialogQueue.push({clueId:"weak-condemn",recipient:"public"});
  await click(buttonsFor(latestGM,gm).find(b=>b.textContent==="Discovery-Hinweis senden"));
  assert.doesNotMatch(dialogs.at(-1).content,/value="exhausted"/);
  await advance();latestGM=await discoverWeakness();
  dialogQueue.push({clueId:"exhausted",recipient:"public"});
  await click(buttonsFor(latestGM,gm).find(b=>b.textContent==="Discovery-Hinweis senden"));
  assert.match(dialogs.at(-1).content,/value="exhausted"/);
  assert.ok(messages.some(m=>m.content.includes("Keine weiteren Hinweise zu Weaknesses")&&!m.whisper));
  assert.match(j.pages.contents[0].text.content,/Aktion rückgängig/);
  assert.match(j.pages.contents[0].text.content,/Hinweis korrigiert/);
  assert.equal(errors.length,1); // only deliberately rejected duplicate
  assert.equal(warnings.length,0);
});
