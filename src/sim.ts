import {attributes,kits,draft,spell} from './tide';
import type {Command, Hero, Key, Mode, State, Unit} from './contracts';
import {PROJECTILE_RULES, projectileContact} from './projectiles';

export interface Ability {name:string;cost:number;cooldown:number;range:number;description:string}
export const ABILITIES: Record<Hero,Record<Key,Ability>> = {
  ...kits,
  bloom: {
    q:{name:'Thorn',cost:30,cooldown:4,range:12,description:'Deal 125 area damage.'},
    w:{name:'Moonflower',cost:55,cooldown:8,range:13,description:'Heal allied heroes for 260.'},
    e:{name:'Silk',cost:45,cooldown:11,range:11,description:'Slow enemy heroes and minions by 40% for 1.5 seconds.'},
    r:{name:'Full Bloom',cost:100,cooldown:40,range:14,description:'Heal allied heroes for 450 and deal 220 damage to enemies.'},
  },
  ranger: {
    q:{name:'Swift Arrow',cost:35,cooldown:5,range:15,description:'Fire an arrow that deals 190 damage to the first enemy hit.'},
    w:{name:'Arrow Volley',cost:50,cooldown:9,range:13,description:'Deal 140 damage in a wide area.'},
    e:{name:'Vault',cost:30,cooldown:10,range:9,description:'Dash to the selected point.'},
    r:{name:'Starfall',cost:90,cooldown:35,range:17,description:'Deal 360 damage in a large area.'},
  },
  frost: {
    q:{name:'Ice Lance',cost:35,cooldown:5,range:14,description:'Fire an ice bolt that deals 220 damage to the first enemy hit.'},
    w:{name:'Prism Rain',cost:55,cooldown:9,range:13,description:'After 0.35 seconds, burst for 180 area damage and slow enemies by 40% for 1.5 seconds.'},
    e:{name:'Frost Step',cost:40,cooldown:12,range:8,description:'Blink to the selected point and restore 100 health.'},
    r:{name:'Glacial Array',cost:100,cooldown:35,range:17,description:'Deal 420 damage in a large area.'},
  },
  guardian: {
    q:{name:'Shield Slam',cost:30,cooldown:5,range:7,description:'Deal 160 damage around the selected point.'},
    w:{name:'Consecration',cost:50,cooldown:9,range:10,description:'Deal 150 damage in an area and heal yourself for 100.'},
    e:{name:'Rally',cost:45,cooldown:12,range:10,description:'Restore 240 health to nearby allied heroes.'},
    r:{name:'Judgment',cost:90,cooldown:35,range:11,description:'Deal 320 area damage and restore 200 health.'},
  },
};
export function isProjectileCast(hero:Hero,key:Key){return key==='q'&&(hero==='ranger'||hero==='frost');}
export function areaRadius(hero:Hero,key:Key){
  const extra=spell(hero,key);if(extra)return extra.radius;
  if(hero==='bloom'&&key==='e')return 4;
  if(key==='e')return hero==='guardian'?6:0;
  if(isProjectileCast(hero,key))return 0;
  return key==='r'?6:key==='w'?4.5:3.5;
}
export const TALENTS = [
  {name:'Power',description:'Your basic attacks and abilities deal 20% more damage.'},
  {name:'Tempo',description:'Your basic attacks recharge 30% faster.'},
  {name:'Fortitude',description:'Gain 25% maximum health and restore it.'},
] as const;

export const attackSeconds:Record<Hero,number>={
  lynx:1.35,spark:1.4,ranger:1.45,ember:1.45,frost:1.55,sun:1.55,
  bloom:1.6,guardian:1.65,oak:1.7,bull:1.75,
};
export function basicInterval(hero:Hero,tempo=false){
  return Math.round(attackSeconds[hero]*(tempo?.70:1)*20)/20;
}
export const PACING = Object.freeze({ firstWave: 12, waveInterval: 30, minionSpeed: 1.8,
  minionHealth: 320, minionDamage: 8, minionHeroDamage: 6, minionAttackInterval: 1.65,
  minionRange: 2.4, minionAggro: 8,
  towerHealth: 12000, coreHealth: 18000, aiCastInterval: 2.1 });
export const FIXED_DT=.05;
export const BLOOM_STRIKE_TICKS=5;
export const FROST_AREA_RULES=Object.freeze({telegraphTicks:7,telegraphSeconds:.35,damage:180,slowTicks:30,slowSeconds:1.5,slowMultiplier:.6});
const accumulator = new WeakMap<State,number>();
const stats:Record<Hero,{hp:number;mana:number;damage:number;range:number;speed:number}> = {
  ...attributes,
  bloom:{hp:1700,mana:560,damage:58,range:7,speed:5.7},
  ranger:{hp:1800,mana:450,damage:82,range:8,speed:6},
  frost:{hp:1650,mana:550,damage:65,range:7.5,speed:5.6},
  guardian:{hp:2900,mana:450,damage:78,range:3.2,speed:5.2},
};
export function moveSpeed(u:Unit){
  return (u.kind==='minion'?PACING.minionSpeed:stats[u.hero].speed)*(u.slowMultiplier??1);
}
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const distance=(a:{x:number;z:number},b:{x:number;z:number})=>Math.hypot(a.x-b.x,a.z-b.z);
const keys:Key[]=['q','w','e','r'];
const zeros=()=>({q:0,w:0,e:0,r:0});

function addUnit(s:State, team:0|1,kind:Unit['kind'],hero:Hero,x:number,z:number):Unit {
  const hp=kind==='hero'?stats[hero].hp:kind==='tower'?PACING.towerHealth:kind==='core'?PACING.coreHealth:kind==='dummy'?1800:PACING.minionHealth;
  const u:Unit={id:s.nextId++,team,kind,hero,x,z,hp,maxHp:hp,mana:stats[hero].mana,maxMana:stats[hero].mana,alive:true,respawn:0,cooldowns:zeros(),target:null,dest:null,attackCooldown:0,aiCastCooldown:.4+(s.nextId%5)*.23,kills:0,deaths:0};
  s.units.push(u);return u;
}

export function createGame(mode:Mode,hero:Hero,fullRoster=true):State {
  const s:State={mode,time:0,tick:0,units:[],effects:[],damageEvents:[],nextDamageId:1,projectiles:[],pendingAreas:[],playerId:1,paused:false,winner:null,teams:[{xp:0,level:1,kills:0},{xp:0,level:1,kills:0}],talent:null,nextId:1,nextProjectileId:1,nextWave:PACING.firstWave};
  const player=addUnit(s,0,'hero',hero,mode==='training'?-10:-24,0);s.playerId=player.id;
  if(mode==='training'){
    addUnit(s,1,'dummy','guardian',0,0);addUnit(s,1,'dummy','guardian',7,-5);addUnit(s,1,'dummy','guardian',7,5);
  }else{
    const [allies,enemies]=fullRoster?draft(hero):[[hero,'guardian','ranger','frost','guardian'],['guardian','ranger','frost','guardian','ranger']] as Hero[][];
    allies.slice(1).forEach((h,i)=>addUnit(s,0,'hero',h,-24,[-6,-3,3,6][i]));
    enemies.forEach((h,i)=>addUnit(s,1,'hero',h,24,[-6,-3,0,3,6][i]));
    for(const team of [0,1] as const){const sign=team===0?-1:1;addUnit(s,team,'tower','guardian',sign*20,0);addUnit(s,team,'core','guardian',sign*30,0);}
  }
  return s;
}

function grantXP(s:State,team:number,amount:number){const t=s.teams[team];t.xp+=amount;t.level=Math.min(20,1+Math.floor(t.xp/1000));}
function damage(s:State,source:Unit,target:Unit,amount:number,ability?:Key){
  if(!legalTarget(s,source,target))return;
  const talent=source.id===s.playerId&&s.talent===0?1.2:1;
  const previousHp=target.hp;
  // A wave should always deal chip damage to heroes, even at team level 20.
  const scaled=source.kind==='minion'&&target.kind==='hero'?PACING.minionHeroDamage:
    amount*talent*(1+.04*(s.teams[source.team].level-1));
  target.hp=Math.max(0,previousHp-scaled);
  if(previousHp>target.hp&&(target.id===s.playerId||source.id===s.playerId)){
    const y=target.kind==='core'?5.1:target.kind==='tower'?4.4:target.kind==='minion'?2:3.2;
    s.damageEvents.push({id:s.nextDamageId++,targetId:target.id,time:s.time,x:target.x,y,z:target.z,
      amount:previousHp-target.hp,incoming:target.id===s.playerId,ability});
  }
  if(target.hp>0)return;
  delete target.bloomStrike;
  if(target.kind==='hero')target.fallenAt=s.time;
  target.alive=false;delete target.playerOrder;delete target.slowUntilTick;delete target.slowMultiplier;target.target=null;target.dest=null;target.deaths++;
  if(target.kind==='hero'){
    source.kills++;s.teams[source.team].kills++;target.respawn=8+Math.floor(s.time/60)*2;grantXP(s,source.team,160);
  }else if(target.kind==='dummy'){target.respawn=4;grantXP(s,source.team,100);}
  else if(target.kind==='minion')grantXP(s,source.team,35);
  else if(target.kind==='tower')grantXP(s,source.team,400);
  else if(target.kind==='core'){s.winner=source.team;s.projectiles=[];s.pendingAreas=[];}
}
export function ultimateUnlocked(s:State,team:number){return s.mode==='training'||s.teams[team].level>=3;}
export function castRejection(s:State,u:Unit,key:Key,x:number,z:number):'dead'|'cooldown'|'mana'|'locked'|'range'|'direction'|'rooted'|undefined {
  const a=ABILITIES[u.hero][key];
  if(!u.alive)return 'dead';
  if(u.cooldowns[key]>1e-8)return 'cooldown';
  if(u.mana<a.cost)return 'mana';
  if(key==='r'&&!ultimateUnlocked(s,u.team))return 'locked';
  if(!Number.isFinite(x)||!Number.isFinite(z)||distance(u,{x,z})>a.range)return 'range';
  if(u.slowMultiplier===0&&(spell(u.hero,key)?.advance||(key==='e'&&(u.hero==='ranger'||u.hero==='frost'))))return 'rooted';
  if((spell(u.hero,key)?.advance===-5||isProjectileCast(u.hero,key))&&clamp(x,-35,35)===u.x&&clamp(z,-9,9)===u.z)return 'direction';
}
export function castTarget(s:State,u:Unit,key:Key,x:number,z:number){
  if(castRejection(s,u,key,x,z))return;
  return {x:clamp(x,-35,35),z:clamp(z,-9,9)};
}
function cast(s:State,u:Unit,key:Key,x:number,z:number):boolean {
  const target=castTarget(s,u,key,x,z);
  if(!target)return false;
  ({x,z}=target);
  const a=ABILITIES[u.hero][key];
  const hero=u.hero;
  const dx=x-u.x,dz=z-u.z;
  // A spell takes priority over an uncommitted basic attack.
  if(u.bloomStrike){delete u.bloomStrike;u.attackCooldown=0;}
  u.mana-=a.cost;u.cooldowns[key]=a.cooldown;
  u.visualAction={sequence:(u.visualAction?.sequence??0)+1,kind:'cast',time:s.time,x,z,ability:key};
  const extra=spell(hero,key);
  if(extra){
    const origin={x:u.x,z:u.z};
    const reposition=(v:Unit,px:number,pz:number)=>{
      v.x=clamp(px,-35,35);v.z=clamp(pz,-9,9);v.positionEpoch=(v.positionEpoch??0)+1;
    };
    const reach=Math.hypot(dx,dz);
    if(extra.advance){
      const factor=extra.advance<0?extra.advance/Math.max(.001,reach):1;
      reposition(u,u.x+dx*factor,u.z+dz*factor);
      u.dest=null;u.target=null;delete u.playerOrder;
    }
    let touched=false;
    for(const v of s.units){
      if(!v.alive||distance(v,target)>extra.radius)continue;
      if(v.team===u.team){
        if(v.kind!=='hero')continue;
        v.hp=Math.min(v.maxHp,v.hp+(extra.heal??0));
        v.mana=Math.min(v.maxMana,v.mana+(extra.mana??0));
        if(extra.cleanse){delete v.slowUntilTick;delete v.slowMultiplier;}
        continue;
      }
      const mobile=v.kind!=='core'&&v.kind!=='tower';
      if(mobile)touched=true;
      const bonus=(reach>=9?extra.long??0:0)+(mobile&&v.hp<v.maxHp*.4?extra.execute??0:0);
      if(extra.hit)damage(s,u,v,extra.hit+bonus,key);
      if(!v.alive||!mobile)continue;
      if(extra.shove){
        const from=extra.shove<0?target:origin;
        const d=distance(v,from);
        const amount=Math.max(-d,extra.shove)/Math.max(d,.001);
        reposition(v,v.x+(v.x-from.x)*amount,v.z+(v.z-from.z)*amount);
      }
      if(extra.slow){
        const rate=extra.slow<0?0:.6;
        if(rate<=(v.slowMultiplier??1)){
          const until=s.tick+Math.round(Math.abs(extra.slow)/FIXED_DT);
          v.slowUntilTick=v.slowMultiplier===rate?Math.max(v.slowUntilTick??0,until):until;
          v.slowMultiplier=rate;
        }
      }
    }
    if(extra.drain&&(touched||hero==='bull'))u.hp=Math.min(u.maxHp,u.hp+extra.drain);
    s.effects.push({x,z,radius:extra.radius,life:key==='r'?.85:.54,team:u.team,kind:extra.heal&&!extra.hit?'heal':key==='r'?'ultimate':'burst',hero,ability:key,sourceId:u.id,origin});
    return true;
  }
  if(key==='q'&&(hero==='ranger'||hero==='frost')){
    const aimDistance=Math.hypot(dx,dz);
    s.projectiles.push({
      id:s.nextProjectileId++,sourceId:u.id,team:u.team,hero,x:u.x,z:u.z,
      dirX:dx/aimDistance,dirZ:dz/aimDistance,
      launchTick:s.tick+PROJECTILE_RULES.windupTicks,distanceRemaining:a.range,
    });
    return true;
  }
  if(hero==='bloom'){
    const radius=areaRadius(hero,key);
    for(const unit of s.units){
      if(!unit.alive||distance(unit,target)>radius)continue;
      if(unit.team===u.team){
        if(unit.kind==='hero'&&(key==='w'||key==='r'))
          unit.hp=Math.min(unit.maxHp,unit.hp+(key==='w'?260:450));
      }else if(key==='e'&&(unit.kind==='hero'||unit.kind==='minion'||unit.kind==='dummy')){
        unit.slowUntilTick=Math.max(unit.slowUntilTick??0,s.tick+FROST_AREA_RULES.slowTicks);
        unit.slowMultiplier=Math.min(unit.slowMultiplier??1,FROST_AREA_RULES.slowMultiplier);
      }else if(key==='q'||key==='r')damage(s,u,unit,key==='q'?125:220,key);
    }
    const kind={q:'burst',w:'heal',e:'snare',r:'ultimate'}[key];
    s.effects.push({x,z,radius,life:key==='r'?.9:.6,team:u.team,kind,hero,ability:key,sourceId:u.id});
    return true;
  }
  if(hero==='frost'&&key==='w'){
    const readyTick=s.tick+FROST_AREA_RULES.telegraphTicks;
    s.pendingAreas.push({sourceId:u.id,hero,ability:key,x,z,readyTick});
    s.effects.push({x,z,radius:areaRadius(hero,key),life:FROST_AREA_RULES.telegraphSeconds,team:u.team,kind:'telegraph',hero,ability:key,sourceId:u.id,readyTick});
    return true;
  }
  if(key==='e'){
    const origin={x:u.x,z:u.z};
    if(u.hero==='guardian'){
      for(const ally of s.units)if(ally.alive&&ally.team===u.team&&ally.kind==='hero'&&distance(ally,{x,z})<areaRadius(hero,key))ally.hp=Math.min(ally.maxHp,ally.hp+240);
    }else{u.x=x;u.z=z;u.positionEpoch=(u.positionEpoch??0)+1;u.dest=null;if(u.hero==='frost')u.hp=Math.min(u.maxHp,u.hp+100);}
    s.effects.push({x,z,radius:areaRadius(hero,key)||2,life:.45,team:u.team,kind:'heal',hero,ability:key,sourceId:u.id,origin});return true;
  }
  const amount=key==='q'?160:key==='w'?(hero==='ranger'?140:150):(hero==='ranger'?360:hero==='frost'?420:320);
  const radius=areaRadius(hero,key);
  for(const target of s.units){
    if(!target.alive||target.team===u.team)continue;
    if(distance(target,{x,z})<=radius)damage(s,u,target,amount,key);
  }
  if(u.hero==='guardian'&&(key==='w'||key==='r'))u.hp=Math.min(u.maxHp,u.hp+(key==='r'?200:100));
  s.effects.push({x,z,radius,life:key==='r'?.75:.65,team:u.team,kind:key==='q'?'shot':key==='r'?'ultimate':'burst',hero,ability:key,sourceId:u.id});
  return true;
}

export function command(s:State,c:Command):void {
  if(s.paused||s.winner!==null)return;
  const p=s.units.find(u=>u.id===s.playerId);if(!p)return;
  if(c.type==='talent'){
    if(s.talent===null&&s.teams[p.team].level>=2&&Number.isInteger(c.index)&&c.index>=0&&c.index<3){s.talent=c.index;if(c.index===2){p.maxHp*=1.25;p.hp=p.maxHp;}}return;
  }
  if(!p.alive)return;
  if(c.type==='move'&&(!Number.isFinite(c.x)||!Number.isFinite(c.z)))return;
  if(p.bloomStrike&&(c.type==='stop'||c.type==='move')){
    delete p.bloomStrike;p.attackCooldown=0;
  }
  if(c.type==='move'){
    delete p.playerOrder;
    p.dest={x:clamp(c.x,-35,35),z:clamp(c.z,-9,9)};p.target=null;
  }else if(c.type==='stop'){p.dest=null;p.target=null;p.playerOrder='hold';}
  else if(c.type==='attack'){
    const t=s.units.find(u=>u.id===c.id);if(t&&legalTarget(s,p,t)){p.target=t.id;p.dest=null;p.playerOrder='attack';}
  }else if(cast(s,p,c.key,c.x,c.z)){
    if(c.key==='e'&&(p.hero==='ranger'||p.hero==='frost')){p.target=null;delete p.playerOrder;}
    else if(p.playerOrder==='hold')delete p.playerOrder;
  }
}

function range(u:Unit){return u.kind==='tower'?12:u.kind==='core'?10:u.kind==='minion'?PACING.minionRange:stats[u.hero].range;}
function legalTarget(s:State,u:Unit,t:Unit){return t.alive&&t.id!==u.id&&t.team!==u.team&&!(t.kind==='core'&&s.units.some(v=>v.kind==='tower'&&v.alive&&v.team===t.team));}

function advanceProjectiles(s:State){
  const active:State['projectiles']=[];
  for(const projectile of s.projectiles){
    // Heroes remain in the roster after death, so a committed cast keeps its source.
    const source=s.units.find(unit=>unit.id===projectile.sourceId);
    if(!source)continue;
    if(s.tick<=projectile.launchTick){active.push(projectile);continue;}
    const travel=Math.min(projectile.distanceRemaining,PROJECTILE_RULES.speed*FIXED_DT);
    let firstTarget:Unit|undefined;
    let firstContact=Infinity;
    for(const target of s.units){
      if(!legalTarget(s,source,target))continue;
      const contact=projectileContact(projectile,target,travel);
      if(contact===undefined)continue;
      if(!firstTarget||contact<firstContact||(contact===firstContact&&target.id<firstTarget.id)){
        firstTarget=target;
        firstContact=contact;
      }
    }
    if(firstTarget){
      damage(s,source,firstTarget,projectile.hero==='ranger'?190:220,'q');
      s.effects.push({
        x:projectile.x+projectile.dirX*firstContact,z:projectile.z+projectile.dirZ*firstContact,
        radius:1,life:.4,team:projectile.team,kind:'shot',hero:projectile.hero,ability:'q',sourceId:source.id,projectileId:projectile.id,
        origin:{x:projectile.x-projectile.dirX,z:projectile.z-projectile.dirZ},
      });
      if(s.winner!==null)return;
      continue;
    }
    projectile.x+=projectile.dirX*travel;
    projectile.z+=projectile.dirZ*travel;
    projectile.distanceRemaining-=travel;
    if(projectile.distanceRemaining>0)active.push(projectile);
  }
  s.projectiles=active;
}
function advanceAreas(s:State){
  const pending:State['pendingAreas']=[];
  for(const area of s.pendingAreas){
    if(s.tick<area.readyTick){pending.push(area);continue;}
    // Casts commit their position and cost; the caster's death does not cancel them.
    const source=s.units.find(unit=>unit.id===area.sourceId);
    if(!source)continue;
    const radius=areaRadius(area.hero,area.ability);
    s.effects.push({x:area.x,z:area.z,radius,life:.65,team:source.team,kind:'burst',hero:area.hero,ability:area.ability,sourceId:source.id});
    for(const target of s.units){
      if(!legalTarget(s,source,target)||distance(target,area)>radius)continue;
      damage(s,source,target,FROST_AREA_RULES.damage,area.ability);
      if(target.alive&&(target.kind==='hero'||target.kind==='minion')){
        target.slowUntilTick=s.tick+FROST_AREA_RULES.slowTicks;
        target.slowMultiplier=Math.min(target.slowMultiplier??1,FROST_AREA_RULES.slowMultiplier);
      }
      if(s.winner!==null)return;
    }
  }
  s.pendingAreas=pending;
}
function nearest(s:State,u:Unit,maxRange:number):Unit|undefined {
  let best:Unit|undefined,bestScore=Infinity;
  for(const t of s.units){if(!legalTarget(s,u,t))continue;const d=distance(u,t);if(d>maxRange)continue;const score=d+(t.kind==='core'?3:0);if(score<bestScore){best=t;bestScore=score;}}
  return best;
}
function minionTarget(s:State,u:Unit):Unit|undefined {
  // Fight enemies in reach before chasing, preferring other soldiers within each band.
  let best:Unit|undefined,bestRank=Infinity,bestDistance=Infinity;
  for(const t of s.units){
    if(!legalTarget(s,u,t))continue;
    const d=distance(u,t);
    if(d>PACING.minionAggro)continue;
    const rank=(d>PACING.minionRange?2:0)+(t.kind==='minion'?0:1);
    // Retain a valid lock among equal priorities to prevent rapid target switching.
    const score=t.id===u.target?-1:d;
    if(rank<bestRank||(rank===bestRank&&score<bestDistance)){
      best=t;bestRank=rank;bestDistance=score;
    }
  }
  return best;
}
function moveToward(u:Unit,x:number,z:number,dt:number,stop=0){
  const d=Math.hypot(x-u.x,z-u.z);if(d<=stop)return;
  const n=Math.min(moveSpeed(u)*dt,d-stop);u.x=clamp(u.x+(x-u.x)/d*n,-35,35);u.z=clamp(u.z+(z-u.z)/d*n,-9,9);
}
function wave(s:State){
  for(const team of [0,1] as const)for(let i=0;i<3;i++)addUnit(s,team,'minion','guardian',team===0?-27:27,(i-1)*2);
  s.nextWave+=PACING.waveInterval;
}
function tick(s:State){
  s.tick++;s.time=s.tick*FIXED_DT;
  if(s.mode==='battle'&&s.time>=s.nextWave)wave(s);
  s.effects=s.effects.filter(e=>(e.life-=FIXED_DT)>0&&(e.kind!=='telegraph'||e.readyTick===undefined||s.tick<e.readyTick));
  s.damageEvents=s.damageEvents.filter(event=>s.time-event.time<.85);
  // Stable ID order and fixed-size ticks make identical commands replay identically.
  for(const u of s.units){
    if(u.slowUntilTick!==undefined&&s.tick>u.slowUntilTick){delete u.slowUntilTick;delete u.slowMultiplier;}
    if(!u.alive){
      if(u.kind==='hero'||u.kind==='dummy'){
        u.respawn=Math.max(0,u.respawn-FIXED_DT);
        if(u.respawn<=1e-8){u.alive=true;delete u.fallenAt;delete u.visualAction;u.hp=u.maxHp;u.mana=u.maxMana;u.cooldowns=zeros();u.attackCooldown=0;if(u.kind==='hero'){u.positionEpoch=(u.positionEpoch??0)+1;u.x=u.team===0?-24:24;u.z=u.id===s.playerId?0:((u.id%5)-2)*2;}}
      }continue;
    }
    for(const key of keys)u.cooldowns[key]=u.cooldowns[key]<=FIXED_DT+1e-8?0:u.cooldowns[key]-FIXED_DT;
    u.aiCastCooldown=Math.max(0,u.aiCastCooldown-FIXED_DT);
    u.attackCooldown=u.attackCooldown<=FIXED_DT+1e-8?0:u.attackCooldown-FIXED_DT;
    if(u.kind==='dummy')continue;
    if(u.kind==='hero'){u.mana=Math.min(u.maxMana,u.mana+4*FIXED_DT);u.hp=Math.min(u.maxHp,u.hp+(s.mode==='training'?8:1.2)*FIXED_DT);}
    const player=u.id===s.playerId;
    const mobile=u.kind==='hero'||u.kind==='minion';
    if(!player&&mobile&&s.mode==='battle'&&s.time<PACING.firstWave)continue;
    if(u.bloomStrike&&s.tick>=u.bloomStrike.readyTick){
      const victim=s.units.find(v=>v.id===u.bloomStrike?.targetId);
      delete u.bloomStrike;
      if(victim&&legalTarget(s,u,victim)&&distance(u,victim)<=range(u)+.6){
        damage(s,u,victim,stats.bloom.damage);
        s.effects.push({x:victim.x,z:victim.z,radius:.5,life:.2,team:u.team,kind:'attack',
          sourceId:u.id,origin:{x:u.x,z:u.z},hero:'bloom'});
        if(s.winner!==null)break;
      }
    }
    if(player&&u.dest){moveToward(u,u.dest.x,u.dest.z,FIXED_DT);if(distance(u,u.dest)<.05){u.x=u.dest.x;u.z=u.dest.z;u.dest=null;}continue;}
    if(player&&u.playerOrder==='hold')continue;
    let t:Unit|undefined;
    if(u.kind==='minion')t=minionTarget(s,u);
    else {
      if(u.target!==null)t=s.units.find(v=>v.id===u.target&&legalTarget(s,u,v));
      // Only an explicit attack can follow a retreating enemy.
      if(player&&!t)delete u.playerOrder;
      if(player&&t&&u.playerOrder!=='attack'&&distance(u,t)>range(u))t=undefined;
      if(!t||(!player&&distance(u,t)>22))t=nearest(s,u,player?range(u):mobile?28:range(u));
    }
    u.target=t?.id??null;
    if(t){
      const d=distance(u,t),r=range(u);
      if(mobile&&(player?u.playerOrder==='attack'&&d>r:d>r*.94))moveToward(u,t.x,t.z,FIXED_DT,r*.92);
      if(!player&&u.kind==='hero'&&u.aiCastCooldown<=1e-8){
        // One successful decision per interval, never a whole kit in one tick.
        const choices:Key[]=u.hp<u.maxHp*.55?['e','r','q','w']:['r','q','w'];
        for(const key of choices){
          const info=spell(u.hero,key);
          let aim=key==='e'&&!info?u:t;
          if((info?.heal&&!info.hit)||(u.hero==='bloom'&&key==='w')||(u.hero==='guardian'&&key==='e')){
            const hurt=s.units.filter(v=>v.alive&&v.kind==='hero'&&v.team===u.team&&distance(u,v)<=ABILITIES[u.hero][key].range&&
              (v.maxHp-v.hp>=105||(info?.cleanse&&v.slowMultiplier!==undefined))).sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp)[0];
            if(!hurt)continue;
            aim=hurt;
          }
          if(u.hero==='spark'&&key==='e'&&d>5)continue;
          if(u.hero==='lynx'&&key==='r'&&t.hp>t.maxHp*.4)continue;
          if(cast(s,u,key,aim.x,aim.z)){
            u.aiCastCooldown=PACING.aiCastInterval;break;
          }
        }
      }
      if(t.alive&&distance(u,t)<=r&&u.attackCooldown<=1e-8){
        if(u.hero==='bloom'&&u.kind==='hero'){
          const last=u.visualAction;
          if(last?.kind==='cast'&&s.time-last.time<(last.ability==='r' ? .55 : .32))continue;
          u.bloomStrike={targetId:t.id,readyTick:s.tick+BLOOM_STRIKE_TICKS};
          u.visualAction={sequence:(last?.sequence??0)+1,kind:'attack',time:s.time,x:t.x,z:t.z};
          u.attackCooldown=basicInterval(u.hero,s.talent===1&&player);
          continue;
        }
        // Preserve a just-accepted cast when AI also attacks in the same render interval.
        if((u.visualAction?.kind!=='cast'||s.time-u.visualAction.time>.15)&&!s.pendingAreas.some(area=>area.sourceId===u.id))
          u.visualAction={sequence:(u.visualAction?.sequence??0)+1,kind:'attack',time:s.time,x:t.x,z:t.z};
        damage(s,u,t,u.kind==='tower'?70:u.kind==='core'?60:u.kind==='minion'?PACING.minionDamage:stats[u.hero].damage);
        u.attackCooldown=u.kind==='hero'?basicInterval(u.hero,s.talent===1&&player):u.kind==='minion'?PACING.minionAttackInterval:1;
        s.effects.push({x:t.x,z:t.z,radius:.5,life:.15,team:u.team,kind:'attack',
          sourceId:u.id,origin:{x:u.x,z:u.z},
          ...(u.kind==='hero'?{hero:u.hero}:u.kind==='minion'?{minionAttack:true}:{})});
      }
    }else if(mobile&&!player&&s.mode==='battle')moveToward(u,u.team===0?30:-30,0,FIXED_DT);
    if(s.winner!==null)break;
  }
  if(s.winner===null&&s.projectiles.length>0)advanceProjectiles(s);
  if(s.winner===null&&s.pendingAreas.length>0)advanceAreas(s);
  // Remove fallen wave units without changing the order of surviving actors.
  s.units=s.units.filter(u=>u.kind!=='minion'||u.alive);
}

export function step(s:State,dt:number):void {
  if(s.paused||s.winner!==null||!Number.isFinite(dt)||dt<=0)return;
  let pending=(accumulator.get(s)??0)+dt;
  while(pending+1e-9>=FIXED_DT&&s.winner===null){pending-=FIXED_DT;tick(s);}
  accumulator.set(s,Math.max(0,pending));
}
