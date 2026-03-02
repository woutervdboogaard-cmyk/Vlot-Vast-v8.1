const STORE_KEY = "vlotvast_v7_fixed";

/** V7 Fixed:
 * - Levels/XP per profiel
 * - Extra modules optioneel: Digrafen (aa/ee/oe/ou/au/...) en Optellen
 * - Alles offline/localStorage
 */

const defaultState = {
  settings:{
    activeProfileId:"p1",
    sessionRounds: 8,
    stickerThreshold: 0.7,
    requireGoodForSticker: true,
    voiceName: null,

    // extra modules (oudermenu)
    enableDigraphs: false,
    enableAddition: false,

    // unlock levels (soft gate)
    digraphsUnlockLevel: 3,
    additionUnlockLevel: 4,

    // addition difficulty
    additionMaxSum: 10
  },
  profiles:[{id:"p1", name:"Kind 1"}],
  data:{
    "p1":{
      stickers:[],
      sessions:{completed:0, good:0},
      progress:{xp:0, level:1},
      stats:{ numbers:{}, letters:{} }
    }
  }
};

const STICKERS = [
  {id:"fox",name:"Vosje",emo:"🦊"},
  {id:"unicorn",name:"Unicorn",emo:"🦄"},
  {id:"dino",name:"Dino",emo:"🦖"},
  {id:"owl",name:"Uil",emo:"🦉"},
  {id:"panda",name:"Panda",emo:"🐼"},
  {id:"cat",name:"Kat",emo:"🐱"},
  {id:"dog",name:"Hond",emo:"🐶"},
  {id:"bee",name:"Bij",emo:"🐝"},
  {id:"lady",name:"Lieveheersbeestje",emo:"🐞"},
  {id:"frog",name:"Kikker",emo:"🐸"},
  {id:"whale",name:"Walvis",emo:"🐳"},
  {id:"turtle",name:"Schildpad",emo:"🐢"},
];

const letterSounds = {a:"ah",b:"buh",c:"suh",d:"duh",e:"eh",f:"fuh",g:"guh",h:"huh",i:"ih",j:"yuh",k:"kuh",l:"luh",m:"muh",n:"nuh",o:"oh",p:"puh",q:"kuh",r:"ruh",s:"suh",t:"tuh",u:"uh",v:"vuh",w:"wuh",x:"iks",y:"ie",z:"zuh"};

function clone(o){return JSON.parse(JSON.stringify(o));}
function mergeDeep(target, source){
  for(const k of Object.keys(source||{})){
    if(source[k] && typeof source[k]==="object" && !Array.isArray(source[k])){
      target[k] = mergeDeep(target[k]||{}, source[k]);
    } else target[k] = source[k];
  }
  return target;
}
function loadState(){
  try{
    const raw = localStorage.getItem(STORE_KEY);
    if(!raw) return clone(defaultState);
    return mergeDeep(clone(defaultState), JSON.parse(raw));
  }catch(e){ return clone(defaultState); }
}
function saveState(state){ localStorage.setItem(STORE_KEY, JSON.stringify(state)); }

function getActiveProfile(state){
  const id = state.settings.activeProfileId;
  if(!state.data[id]){
    state.data[id] = {stickers:[], sessions:{completed:0, good:0}, progress:{xp:0, level:1}, stats:{numbers:{}, letters:{}}};
  }
  if(!state.data[id].progress) state.data[id].progress = {xp:0, level:1};
  return state.data[id];
}
function setActiveProfile(state, id){
  state.settings.activeProfileId = id;
  if(!state.data[id]){
    state.data[id] = {stickers:[], sessions:{completed:0, good:0}, progress:{xp:0, level:1}, stats:{numbers:{}, letters:{}}};
  }
  saveState(state);
}

function choice(arr){ return arr[Math.floor(Math.random()*arr.length)]; }
function shuffle(arr){ const a=arr.slice(); for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; }
function clamp(n,a,b){ return Math.max(a, Math.min(b,n)); }

function ensureStat(map, key){
  if(!map[key]) map[key] = {seen:0, correct:0, streak:0};
  return map[key];
}
function pickAdaptiveKey(keys, statsMap){
  const weights = keys.map(k=>{
    const s = ensureStat(statsMap, k);
    const acc = s.seen ? (s.correct/s.seen) : 0.0;
    const need = 1.1 - acc;
    const streakPenalty = clamp(1.0 - (s.streak*0.18), 0.35, 1.0);
    return clamp((0.2+need)*streakPenalty, 0.1, 2.2);
  });
  const total = weights.reduce((a,b)=>a+b,0);
  let r = Math.random()*total;
  for(let i=0;i<keys.length;i++){ r -= weights[i]; if(r<=0) return keys[i]; }
  return keys[keys.length-1];
}

// --- Speech (keep v6 signature)
function speakNL(text, voiceName){
  if(!("speechSynthesis" in window)) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "nl-NL";
  const voices = speechSynthesis.getVoices ? speechSynthesis.getVoices() : [];
  const nl = voices.filter(v => (v.lang||"").toLowerCase().startsWith("nl"));
  if(voiceName){
    const v = voices.find(x => x.name === voiceName);
    if(v) u.voice = v;
  }else if(nl.length){
    u.voice = nl[0];
  }
  u.rate = 0.95;
  u.pitch = 1.05;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

// --- Progress / Levels
function levelFromXP(xp){
  if(xp >= 700) return 5;
  if(xp >= 450) return 4;
  if(xp >= 250) return 3;
  if(xp >= 100) return 2;
  return 1;
}
function xpToNext(level, xp){
  const thresholds = {1:100, 2:250, 3:450, 4:700, 5:999999};
  return Math.max(0, (thresholds[level]||999999) - xp);
}
function ensureProgress(profile){
  if(!profile.progress) profile.progress = {xp:0, level:1};
  if(typeof profile.progress.xp !== "number") profile.progress.xp = 0;
  profile.progress.level = levelFromXP(profile.progress.xp);
  return profile.progress;
}
function addXP(state, profile, amount){
  const p = ensureProgress(profile);
  const before = p.level;
  p.xp = Math.max(0, p.xp + amount);
  p.level = levelFromXP(p.xp);
  saveState(state);
  return {leveledUp: p.level>before, level:p.level, xp:p.xp, next: xpToNext(p.level, p.xp)};
}
function canUseDigraphs(state, profile){
  ensureProgress(profile);
  return !!state.settings.enableDigraphs && profile.progress.level >= (state.settings.digraphsUnlockLevel||3);
}
function canUseAddition(state, profile){ return false; }

// --- Effects
function confetti(){
  const c=document.createElement("div");
  c.className="confetti";
  for(let i=0;i<20;i++){
    const p=document.createElement("i");
    p.style.left=(Math.random()*100)+"vw";
    p.style.animationDuration=(0.9+Math.random()*0.7)+"s";
    p.style.background=`hsl(${Math.floor(Math.random()*360)}, 85%, 65%)`;
    c.appendChild(p);
  }
  document.body.appendChild(c);
  setTimeout(()=>c.remove(), 1600);
}
function spark(){
  const s=document.createElement("div");
  s.className="spark";
  s.innerHTML="<span></span>";
  document.body.appendChild(s);
  setTimeout(()=>s.remove(), 650);
}

function awardSticker(profile){
  const owned = new Set(profile.stickers);
  const candidates = STICKERS.filter(s=>!owned.has(s.id));
  const pick = candidates.length ? choice(candidates) : choice(STICKERS);
  if(!owned.has(pick.id)) profile.stickers.push(pick.id);
  return pick;
}
function stickerById(id){ return STICKERS.find(s=>s.id===id); }
