import {drawMap} from './lane-map';
import {BUILD_LABEL} from './settings';
import {mountStudioControls} from './studio-controls';
import type {Hero, Key, Mode, State} from './contracts';
import {ABILITIES,FROST_AREA_RULES,ultimateUnlocked} from './sim';
import {draft,profiles,kits} from './tide';
import {additions} from './contracts';
import {moonbloom,lineup, PATHFINDER_ART, HERO_PORTRAITS, HERO_FULL_VIEWS} from './pathfinder-art';

type Callbacks={prepare:(heroes:Hero[],progress:(n:number)=>void)=>Promise<void>;start:(mode:Mode,hero:Hero)=>void;pause:()=>void;cast:(key:Key)=>void;talent:(index:number)=>void;reset:()=>void};
const heroes:Record<Hero,{name:string;en:string;role:string;tag:string;description:string;color:string;difficulty:string;stats:number[]}>={
 ...profiles,
 bloom:{name:'月绽灵医',en:'SYLVARA LUNAMOTH',role:'远程辅助',tag:'群体治疗 · 花丝减速',description:'在交战处绽放月花，为友军恢复生命。用花丝拖住追兵，等双方聚在一起再释放满月盛放。',color:'#e7a0ff',difficulty:'实验英雄',stats:[2,2,5]},
 ranger:{name:PATHFINDER_ART.name,en:PATHFINDER_ART.title,role:'远程刺客',tag:'潮晶射击 · 快速走位',description:'灰港巡岸人用潮晶发射器压制前方敌人，可翻滚换位后再瞄准。',color:'#6bcab1',difficulty:'入门推荐',stats:[5,3,2]},
 frost:{name:'霜棱术士',en:'PRISM WARDEN',role:'远程法师',tag:'棱晶弹道 · 区域爆发',description:'以悬浮棱晶引导寒流，擅长封锁区域并用霜步拉开距离。',color:'#77ddf7',difficulty:'进阶掌控',stats:[5,2,4]},
 guardian:{name:'破晓卫士',en:'THE DAWN GUARDIAN',role:'近战坦克',tag:'守护战线 · 强势开团',description:'举盾站上战线最前方，承受伤害，为队友创造机会。让坚不可摧的意志成为队伍的壁垒。',color:'#edc88a',difficulty:'坚韧先锋',stats:[3,5,3]}
};
const roster:Hero[]=['ranger','frost','guardian'];
if(moonbloom)roster.push('bloom');
for(const h of additions)if(lineup[h])roster.push(h);
export const fullRoster=roster.length===10;
const number=(i:number)=>String(i).padStart(2,'0');
const additionalSkills=Object.fromEntries(additions.map(h=>[h,Object.values(kits[h]).map(s=>({name:s.name,desc:s.description,icon:s.icon}))])) as Record<typeof additions[number],{name:string;desc:string;icon:string}[]>;
const skillInfo:Record<Hero,{name:string;desc:string;icon:string}[]>={
 ...additionalSkills,
 bloom:[
  {name:'棘花',desc:'对目标区域内的敌人造成 125 点伤害。',icon:'✧'},
  {name:'月露',desc:'为范围内的友方英雄恢复 260 点生命，包括自己。',icon:'✚'},
  {name:'缚丝',desc:'使范围内的敌方英雄和小兵减速 40%，持续 1.5 秒。',icon:'❈'},
  {name:'满月盛放',desc:'为区域内友方英雄恢复 450 点生命，对敌人造成 220 点伤害。对战中团队等级 3 解锁。',icon:'✿'}
 ],
 ranger:[{name:'破潮矢',desc:'短暂瞄准后发射潮晶，命中首个敌人造成 190 点伤害。',icon:'➶'},{name:'碎潮齐射',desc:'向目标区域打出一阵潮晶，造成 140 点伤害。',icon:'⋮'},{name:'翻滚',desc:'快速移动，重新调整作战位置。',icon:'»'},{name:'潮晶风暴',desc:'对大范围目标造成 360 点伤害。对战中团队等级 3 解锁。',icon:'✣'}],frost:[{name:'冰霜箭',desc:'短暂蓄力后发射冰箭，命中首个敌人造成 220 点伤害。',icon:'❄'},{name:'棱晶雨',desc:`标出落点，${FROST_AREA_RULES.telegraphSeconds} 秒后造成 ${FROST_AREA_RULES.damage} 点伤害，并使敌方英雄与小兵减速 ${Math.round((1-FROST_AREA_RULES.slowMultiplier)*100)}%，持续 ${FROST_AREA_RULES.slowSeconds} 秒。`,icon:'✧'},{name:'霜步',desc:'闪现至目标位置，并恢复 100 点生命。',icon:'◈'},{name:'霜阵',desc:'引爆大范围寒晶阵，造成 420 点伤害。对战中团队等级 3 解锁。',icon:'✥'}],guardian:[{name:'盾击',desc:'对目标区域造成 160 点伤害。',icon:'◆'},{name:'圣光奉献',desc:'造成 150 点范围伤害，并为自己恢复 100 点生命。',icon:'✦'},{name:'集结之光',desc:'为目标区域内的友方英雄恢复 240 点生命。',icon:'»'},{name:'破晓降临',desc:'造成 320 点范围伤害，并恢复 200 点生命。对战中团队等级 3 解锁。',icon:'✺'}]};
const keys:Key[]=['q','w','e','r'];
const hexLogo='<svg viewBox="0 0 60 64" aria-hidden="true"><path d="M30 3 55 17v30L30 61 5 47V17Z" fill="none" stroke="currentColor" stroke-width="2"/><path d="m17 43 7-27 9 18 10-14-7 28-10-18Z" fill="currentColor"/></svg>';
function portrait(h:Hero,large=false){
 return `<img class="${large?'hero-art':'mini-art'} roster-portrait" src="${large ? HERO_FULL_VIEWS[h] : HERO_PORTRAITS[h]}" alt="">`;
}
export function mountUI(root:HTMLElement,callbacks:Callbacks){
 let selected:Hero='ranger',mode:Mode='battle',lobby=true,last:State|undefined;
 let activeModal:HTMLElement|null=null,previousFocus:HTMLElement|null=null;
 let castFeedbackTimer:number|undefined;
 const listenerAbort=new AbortController();
 root.classList.add('is-lobby');
 root.innerHTML=`<section class="lobby"><header class="lobby-header"><a class="brand" href="#" aria-label="Nexus ARAM 首页">${hexLogo}<span>NEXUS<small>A R A M</small></span></a><nav class="mode-tabs" aria-label="游戏模式"><button data-mode="battle" class="active" aria-pressed="true">单线大乱斗</button><button data-mode="training" aria-pressed="false">英雄训练场</button></nav><div class="build-label"><i></i> 本地人机<span>${BUILD_LABEL}</span></div></header><main class="lobby-main"><div class="lobby-copy"><div class="eyebrow"><span></span> GRAYHARBOR  /  05 VS 05</div><h1>灰港潮汐<br><em>单线战场</em></h1><p class="intro">沿海堤推进，护送兵线攻破敌方核心。<br>选一位英雄，和四名 AI 队友并肩作战。</p><div class="mode-summary"><span class="mode-number">5<span>VS</span>5</span><div><strong id="mode-title">单线大乱斗</strong><p id="mode-description">AI 队友 · 自动兵线 · 推塔决胜</p></div><span class="mode-arrow"></span></div><button class="primary-button" id="start"><span>进入战场</span><span class="play-arrow" aria-hidden="true"></span></button><p id="lobby-graphics-notice" role="status" hidden></p><div class="start-footnote"><i></i><span>本地模拟 · 无需联网</span><kbd>Q W E R</kbd><span>技能</span></div></div><div class="hero-showcase"><div class="orbit orbit-outer"></div><div class="orbit orbit-inner"></div><div class="hero-halo"></div><div class="hero-dust"></div><div id="large-portrait">${portrait(selected,true)}</div><div id="live-hero" aria-hidden="true"></div><div class="hero-index">01 <span>/ ${number(roster.length)}</span></div><div class="showcase-caption"><span id="hero-role">远程刺客</span><h2 id="hero-name">${heroes[selected].name}</h2><p id="hero-en">${heroes[selected].en}</p></div><div class="hero-side-label">HERO SPOTLIGHT <span>──────────</span></div><span class="spark spark-one">✧</span><span class="spark spark-two">+</span></div></main><section class="hero-select"><div class="select-heading"><div><span class="eyebrow">CHOOSE YOUR HERO</span><h3>选择英雄</h3></div><p>拖动模型旋转 · 点击近看检查装备</p></div><div class="hero-cards">${roster.map((h,i)=>`<button class="hero-card ${i===0?'selected':''}" data-hero="${h}" style="--hero-color:${heroes[h].color}" aria-pressed="${i===0}"><div class="card-portrait">${portrait(h)}</div><div class="hero-card-copy"><span class="card-role">${heroes[h].role}</span><strong>${heroes[h].name}</strong><small>${heroes[h].tag}</small></div><div class="card-select">${i===0?'✓':'+'}</div></button>`).join('')}</div></section><footer class="lobby-footer"><p><span>◇</span> 单线乱斗原型 <b>·</b> 本地 AI 试玩</p><p>以合作制胜 <b>·</b> 为每一次团战而战</p></footer></section><section class="game-ui"><header class="match-header"><div class="match-brand">${hexLogo}<span>NEXUS<small id="match-mode">ARAM</small></span></div><div class="scoreboard"><span class="team blue"><small>我方</small><b id="blue-kills">0</b></span><div class="match-clock"><span id="time">00:00</span><small id="match-status">战斗进行中</small></div><span class="team red"><b id="red-kills">0</b><small>敌方</small></span></div><div class="match-actions"><button id="pause" title="暂停 / 继续 (Esc)">Ⅱ <span>暂停</span></button><button id="return" title="返回英雄选择">⌂ <span>大厅</span></button></div></header><div class="battle-label"><i></i><span id="objective">摧毁敌方核心</span><small id="objective-detail">单线推进 · 首波 12 秒 · 后续每 30 秒</small></div><div class="control-guide"><span><kbd>左 / 右键</kbd> 点地移动 · 点敌追击</span><span><kbd>左键</kbd> 确认技能</span><span><kbd>Q W E R</kbd> 施放技能</span><span><kbd>S</kbd> 停止</span></div><aside class="lane-map"><div><b>灰港海堤</b><span>● 自己</span><span>● 友方</span><span>● 敌方</span></div><canvas width="600" height="232" aria-label="战场小地图"></canvas></aside><div class="hero-hud"><div id="cast-feedback" class="cast-feedback" role="status"></div><div class="hud-portrait" id="hud-portrait">${portrait(selected)}<span id="level">1</span></div><div class="hero-vitals"><div class="vitals-title"><strong id="hud-name">${heroes[selected].name}</strong><span id="hero-status" hidden>减速</span><span id="kda">0 / 0</span></div><div class="vital health"><div id="health-fill"></div><span id="health-value">1000 / 1000</span></div><div class="vital mana"><div id="mana-fill"></div><span id="mana-value">100 / 100</span></div><div class="xp-track"><div id="xp-fill"></div></div><span class="xp-label" id="xp-label">团队等级 1</span></div><div class="hud-divider"></div><div class="skills">${keys.map((key,i)=>`<button class="skill skill-${key}" data-skill="${key}" aria-label="技能 ${key.toUpperCase()}" title="点击技能后，在战场点选目标；快捷键朝鼠标位置施放"><span class="skill-symbol">${skillInfo[selected][i].icon}</span><kbd>${key.toUpperCase()}</kbd><span class="cooldown"></span><span class="skill-tooltip"><strong>${skillInfo[selected][i].name}</strong><small>${skillInfo[selected][i].desc}</small><em>${key.toUpperCase()} · ${ABILITIES[selected][key].cost} 法力 · ${ABILITIES[selected][key].cooldown} 秒冷却</em></span></button>`).join('')}</div><div class="hud-meta"><span>团队经验共享</span><strong id="hud-role">远程刺客</strong></div></div><section id="talents" class="talent-panel" hidden><div><span class="eyebrow">POWER UP</span><h3>选择你的天赋</h3><p>团队等级 2 · 选择一项永久强化</p></div><div class="talent-options"><button data-talent="0"><span>✦</span><strong>战斗专注</strong><small>普攻与技能伤害提高 20%。</small></button><button data-talent="1"><span>◈</span><strong>迅捷节奏</strong><small>普通攻击恢复速度提高 30%。</small></button><button data-talent="2"><span>ϟ</span><strong>坚韧意志</strong><small>最大生命提高 25%，并立即恢复。</small></button></div></section><div class="respawn-banner" id="respawn" hidden>英雄正在重生 <strong>0</strong></div><div class="modal-backdrop" id="pause-modal" hidden><div class="game-modal" role="dialog" aria-modal="true" aria-labelledby="pause-title"><span class="eyebrow">TAKE A BREATH</span><h2 id="pause-title">战场已暂停</h2><p>英雄也需要片刻休息。准备好后，继续战斗。</p><button class="primary-button" id="resume">继续战斗 <span>→</span></button><button class="text-button" id="restart">重新开始本局</button></div></div><div class="modal-backdrop" id="end-modal" hidden><div class="game-modal" role="dialog" aria-modal="true" aria-labelledby="end-title"><span class="eyebrow" id="end-eyebrow">VICTORY</span><h2 id="end-title">胜利属于你</h2><p id="end-description">敌方核心已被摧毁。精彩的团队配合！</p><div class="end-stats" id="end-stats"></div><button class="primary-button" id="again">再战一局 <span>↗</span></button><button class="text-button" id="end-lobby">返回英雄选择</button></div></div></section>`;
 const el=<T extends HTMLElement=HTMLElement>(selector:string)=>root.querySelector<T>(selector)!;
 const on=(selector:string,fn:()=>void)=>el(selector).addEventListener('click',fn);
 const setText=(selector:string,value:string)=>{const e=el(selector);if(e.textContent!==value)e.textContent=value};
 function showCastFeedback(message?:string,rejected=false){
   window.clearTimeout(castFeedbackTimer);
   const feedback=el('#cast-feedback');
   feedback.classList.toggle('is-rejected',rejected);
   feedback.textContent=message??'';
   if(message)castFeedbackTimer=window.setTimeout(()=>{feedback.textContent='';},rejected?1450:650);
 }
 function chooseHero(h:Hero){studio.restore();selected=h;root.style.setProperty('--selected-color',heroes[h].color);el('#large-portrait').innerHTML=portrait(h,true);setText('#hero-name',heroes[h].name);setText('#hero-role',heroes[h].role);setText('#hero-en',heroes[h].en);el('.hero-index').innerHTML=`${number(roster.indexOf(h)+1)} <span>/ ${number(roster.length)}</span>`;root.querySelectorAll<HTMLButtonElement>('[data-hero]').forEach(b=>{const active=b.dataset.hero===h;b.classList.toggle('selected',active);b.setAttribute('aria-pressed',String(active));b.querySelector('.card-select')!.textContent=active?'✓':'+'});}
 function chooseMode(m:Mode){mode=m;root.querySelectorAll('[data-mode]').forEach(b=>{const active=(b as HTMLElement).dataset.mode===m;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active))});setText('#mode-title',m==='battle'?'单线大乱斗':'英雄训练场');setText('#mode-description',m==='battle'?'AI 队友 · 自动兵线 · 推塔决胜':'木桩目标 · 可练习全部技能');setText('#start > span',m==='battle'?'进入战场':'开始训练');el('.mode-number').innerHTML=m==='battle'?'5<span>VS</span>5':'∞';}
 let launching=false;
 async function launch(){
   if(launching||el<HTMLButtonElement>('#start').disabled)return;
   launching=true;
   studio.restore();
   const h=heroes[selected], index=number(roster.indexOf(selected)+1);
   const match=mode==='battle';
   const teams=match&&fullRoster?draft(selected):[];
   const need=teams.length?teams.flat():[...new Set<Hero>(match?[selected,'ranger','frost','guardian']:[selected,'guardian'])];
   const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
   const panel=document.createElement('section');
   panel.className='arrival';
   panel.setAttribute('aria-label','英雄入场');
   const teamMarkup=teams.map((team,i)=>`<div class="squad"><span>${i?'赤潮':'蓝湾'}</span>${team.map(id=>`<div class="${id===selected?'you':''}" title="${heroes[id].name}">${portrait(id)}<small>${heroes[id].name}</small></div>`).join('')}</div>`).join('<i>VS</i>');
   panel.innerHTML=`<div class="slash"></div><div class="serial">${index}</div>
    <header>${hexLogo}<b>GRAYHARBOR</b><span>/　${match?'05 × 05　单线大乱斗':'SOLO　英雄训练场'}</span><button id="skip-scene">跳过动画　↵</button></header>
    <div class="reveal"><img src="${HERO_FULL_VIEWS[selected]}" alt=""></div>
    <article><div class="serial-label">HERO　${index}　 /　 ${h.role}</div>
      <h1>${h.name}</h1><strong>${h.en}</strong>
      <p>${h.description}</p>
      <div class="kit">${skillInfo[selected].map((a,i)=>`<div><b>${keys[i].toUpperCase()}</b>${a.name}</div>`).join('')}</div>
    </article>
    <footer><div class="draft">${teamMarkup}</div>
    <div class="load-caption"><b>灰港潮汐　 /　 ${match?'争夺海堤':'练习模式'}</b><span role="status"></span></div>
    <div class="load-line"><div></div></div></footer>`;
   root.append(panel);
   const home=liveHero.parentElement!,anchor=liveHero.nextSibling;
   const lobbyPanel=el('.lobby');
   panel.querySelector('.reveal')!.append(liveHero);
   lobbyPanel.inert=true;
   const skip=el<HTMLButtonElement>('#skip-scene');
   skip.focus();
   let finish=()=>{};
   let frame=0;
   const view=studio.view;
   const duration=reduced?0:match?3850:2150;
   const start=performance.now();
   const cinematic=new Promise<void>(resolve=>{
     finish=()=>{cancelAnimationFrame(frame);view.intro=1;skip.disabled=true;skip.textContent='准备入场';resolve();};
     function advance(){
       view.intro=duration?Math.min(1,(performance.now()-start)/duration):1;
       if(view.intro===1)finish();else frame=requestAnimationFrame(advance);
     }
     advance();
   });
   const keydown=(e:KeyboardEvent)=>{if(['Enter','Escape',' '].includes(e.key)){e.preventDefault();finish();}};
   skip.onclick=()=>finish();
   window.addEventListener('keydown',keydown);
   const update=(n:number)=>{
     if(!panel.isConnected)return;
     el('.load-line div').style.width=100*n/need.length+'%';
     setText('.load-caption span',(n===need.length?'准备就绪':'载入英雄')+'　'+number(n)+' / '+number(need.length));
   };
   update(0);
   let ok=false;
   try{
     await Promise.all([callbacks.prepare(need,update),cinematic]);ok=true;
   }catch{
     const notice=el('#lobby-graphics-notice');
     notice.hidden=false;notice.textContent='模型载入失败，请检查连接后重新进入。';
   }finally{
     window.removeEventListener('keydown',keydown);
     cancelAnimationFrame(frame);delete view.intro;
     home.insertBefore(liveHero,anchor);
     panel.remove();lobbyPanel.inert=false;launching=false;
   }
   if(ok)enter();
 }
 function enter(){if(el<HTMLButtonElement>('#start').disabled)return;lobby=false;root.classList.remove('is-lobby');el('#hud-portrait').innerHTML=portrait(selected)+'<span id="level">1</span>';setText('#hud-name',heroes[selected].name);setText('#hud-role',heroes[selected].role);setText('#match-mode',mode==='battle'?'ARAM · 大乱斗':'TRAINING · 训练场');setText('#objective',mode==='battle'?'摧毁敌方核心':'攻击木桩，熟悉你的英雄');setText('#objective-detail',mode==='battle'?'单线推进 · 首波 12 秒 · 后续每 30 秒':'Q / W / E / R 均可使用');keys.forEach((k,i)=>{const b=el(`[data-skill="${k}"]`);b.querySelector('.skill-symbol')!.textContent=skillInfo[selected][i].icon;b.querySelector('.skill-tooltip strong')!.textContent=skillInfo[selected][i].name;b.querySelector('.skill-tooltip small')!.textContent=skillInfo[selected][i].desc;b.querySelector('.skill-tooltip em')!.textContent=`${k.toUpperCase()} · ${ABILITIES[selected][k].cost} 法力 · ${ABILITIES[selected][k].cooldown} 秒冷却`;});callbacks.start(mode,selected);}
 function returnLobby(){if(last&&!last.paused&&last.winner===null)callbacks.pause();lobby=true;activeModal=null;showCastFeedback();root.classList.add('is-lobby');el<HTMLButtonElement>('#start').focus();}
 root.addEventListener('keydown',(e)=>{if(e.key!=='Tab'||!activeModal||lobby)return;const focusable=Array.from(activeModal.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],[tabindex="0"]'));const first=focusable[0],last=focusable[focusable.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}},{signal:listenerAbort.signal});
 on('.brand',()=>{if(!lobby)returnLobby()});el('.brand').addEventListener('click',e=>e.preventDefault());root.querySelectorAll<HTMLButtonElement>('[data-hero]').forEach(b=>b.addEventListener('click',()=>chooseHero(b.dataset.hero as Hero)));root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(b=>b.addEventListener('click',()=>chooseMode(b.dataset.mode as Mode)));on('#start',launch);on('#pause',callbacks.pause);on('#resume',callbacks.pause);on('#return',returnLobby);on('#end-lobby',returnLobby);on('#restart',callbacks.reset);on('#again',callbacks.reset);root.querySelectorAll<HTMLButtonElement>('[data-skill]').forEach(b=>b.addEventListener('click',()=>callbacks.cast(b.dataset.skill as Key)));root.querySelectorAll<HTMLButtonElement>('[data-talent]').forEach(b=>b.addEventListener('click',()=>callbacks.talent(Number(b.dataset.talent))));
 let rendered:State|undefined, renderedTick=-1, renderedPaused=false, renderedAim:Key|null=null;
 function update(s:State,armed:Key|null=null){
   last=s;
   if(lobby){rendered=undefined;return;}
   if(rendered===s&&renderedTick===s.tick&&renderedPaused===s.paused&&renderedAim===armed)return;
   rendered=s;renderedTick=s.tick;renderedPaused=s.paused;renderedAim=armed;
   const player=s.units.find(unit=>unit.id===s.playerId);
   if(!player)return;
   drawMap(el<HTMLCanvasElement>(".lane-map canvas"),s);
   const level=s.teams[0].level;
   const minutes=Math.floor(s.time/60),seconds=Math.floor(s.time%60);
   setText('#blue-kills',String(s.teams[0].kills));
   setText('#red-kills',String(s.teams[1].kills));
   setText('#time',`${String(minutes).padStart(2,'0')}:${String(seconds).padStart(2,'0')}`);
   setText('#match-status',s.mode==='training'?'英雄训练场':s.paused?'战场已暂停':'战斗进行中');
   const pause=el('#pause');
   if(pause.dataset.paused!==String(s.paused)){
     pause.innerHTML=s.paused?'▷ <span>继续</span>':'Ⅱ <span>暂停</span>';
     pause.dataset.paused=String(s.paused);
   }
   setText('#level',String(level));
   el('#hero-status').hidden=!player.alive||player.slowUntilTick===undefined||s.tick>player.slowUntilTick;
   setText('#hero-status',player.slowMultiplier===0?'定身':'减速');
   setText('#kda',`${player.kills} / ${player.deaths}`);
   el('#health-fill').style.width=`${Math.max(0,player.hp/player.maxHp*100)}%`;
   el('#mana-fill').style.width=`${Math.max(0,player.mana/player.maxMana*100)}%`;
   setText('#health-value',`${Math.ceil(Math.max(0,player.hp))} / ${player.maxHp}`);
   setText('#mana-value',`${Math.floor(player.mana)} / ${player.maxMana}`);
   setText('#xp-label',`团队等级 ${level} · 共享经验`);
   el('#xp-fill').style.width=`${(s.teams[0].xp%1000)/1000*100}%`;
   for(const key of keys){
     const button=el<HTMLButtonElement>(`[data-skill="${key}"]`);
     const cooldown=player.cooldowns[key];
     const locked=key==='r'&&!ultimateUnlocked(s,player.team);
     const lowMana=player.mana<ABILITIES[player.hero][key].cost;
     const unavailable=cooldown>0||locked||lowMana;
     button.disabled=unavailable||!player.alive||s.paused||s.winner!==null;
     button.classList.toggle('on-cooldown',unavailable);
     button.classList.toggle('is-locked',locked);
     button.setAttribute('aria-pressed',String(key===armed&&!button.disabled));
     setText(`[data-skill="${key}"] .cooldown`,locked?'Lv.3':cooldown>0?String(Math.ceil(cooldown)):lowMana?'法力不足':'');
   }
   el('#talents').hidden=level<2||s.talent!==null||s.winner!==null||s.paused;
   const pauseModal=el('#pause-modal'),endModal=el('#end-modal');
   pauseModal.hidden=!s.paused||s.winner!==null;
   endModal.hidden=s.winner===null;
   const nextModal=s.winner!==null?endModal:s.paused?pauseModal:null;
   if(nextModal!==activeModal){
     if(nextModal){
       previousFocus=document.activeElement instanceof HTMLElement?document.activeElement:null;
       nextModal.querySelector<HTMLButtonElement>('button')?.focus();
     }else previousFocus?.focus();
     activeModal=nextModal;
   }
   el('#respawn').hidden=player.alive||s.winner!==null;
   if(!player.alive)setText('#respawn strong',`${Math.ceil(player.respawn)} 秒`);
   if(s.winner!==null){
     setText('#end-eyebrow',s.winner===0?'VICTORY':'DEFEAT');
     setText('#end-title',s.winner===0?'胜利属于你':'下一战，再出发');
     setText('#end-description',s.winner===0?'敌方核心已被摧毁。精彩的团队配合！':'我方核心已被摧毁。重整旗鼓，回到战线。');
     setText('#end-stats',`${s.teams[0].kills} : ${s.teams[1].kills}　 ·　 ${minutes} 分 ${seconds} 秒`);
   }
 }
 const liveHero=el('#live-hero');
 const studio=mountStudioControls(liveHero, listenerAbort.signal);
 chooseHero(selected);
 return {update,showCastFeedback,showcase:liveHero,studioView:studio.view,get selectedHero(){return selected;},destroy(){window.clearTimeout(castFeedbackTimer);listenerAbort.abort();root.innerHTML='';root.classList.remove('is-lobby')}};
}
