import {describe,it,expect} from 'vitest';
import {additions,type Hero,type Key} from '../src/contracts';
import {createGame,step,command,castRejection,ABILITIES} from '../src/sim';
import {pairs,draft} from '../src/tide';

describe('Grayharbor ten',()=>{
 it.each(pairs.flat())('drafts every hero once with %s as captain',hero=>{
   const s=createGame('battle',hero);
   const roster=s.units.filter(u=>u.kind==='hero');
   expect(roster.map(u=>u.hero)).toEqual(draft(hero).flat());
   expect(roster[0].hero).toBe(hero);
   expect(new Set(roster.map(u=>u.hero)).size).toBe(10);
   for(const pair of pairs)for(const team of [0,1])
     expect(roster.filter(u=>u.team===team&&pair.includes(u.hero))).toHaveLength(1);
 });
 it.each(additions)('supports all four %s casts with proper costs, cooldowns and visuals',hero=>{
   for(const key of ['q','w','e','r'] as Key[]){
     const s=createGame('training',hero),[p,d]=s.units;
     p.x=-3;p.hp-=500;
     command(s,{type:'cast',key,x:0,z:0});
     expect(p.cooldowns[key]).toBe(ABILITIES[hero][key].cooldown);
     expect(p.mana).toBeLessThan(p.maxMana);
     expect(p.visualAction).toMatchObject({kind:'cast',ability:key});
     expect(s.effects[0]).toMatchObject({hero,ability:key});
     expect([d.hp<d.maxHp,p.hp>p.maxHp-500,p.x!==-3,d.slowUntilTick!==undefined].some(Boolean)).toBe(true);
     expect(castRejection(s,p,key,0,0)).toBe('cooldown');
   }
 });
 function trial(hero:Hero,key:Key,x=0){
   const s=createGame('training',hero),[p,d]=s.units;p.x=-3;
   command(s,{type:'cast',key,x,z:0});return {s,p,d};
 }
 it('distinguishes radial knockback, pull, recoil and charge',()=>{
   expect(trial('bull','w').d.x).toBe(2.5);
   expect(trial('oak','w',-1).d.x).toBe(-1);
   expect(trial('spark','e').p.x).toBe(-8);
   expect(trial('bull','q').p.x).toBe(0);
 });
 it('roots prevent movement spells until dispelled',()=>{
   const {s,p,d}=trial('oak','r');
   d.kind='hero';d.hero='lynx';
   expect(castRejection(s,d,'e',2,0)).toBe('rooted');
   p.hero='sun';d.team=p.team;
   command(s,{type:'cast',key:'e',x:0,z:0});
   expect(castRejection(s,d,'e',2,0)).toBeUndefined();
 });
 it('applies execute and range bonuses only at their thresholds',()=>{
   const s=createGame('training','lynx'),[p,d]=s.units;p.x=-4;d.hp=700;
   command(s,{type:'cast',key:'r',x:0,z:0});expect(d.hp).toBe(140);
   p.hero='spark';p.x=-9;d.hp=1000;
   command(s,{type:'cast',key:'q',x:0,z:0});expect(d.hp).toBe(780);
 });
 it.each(additions)('completes a full passive-player game as %s',hero=>{
   const s=createGame('battle',hero);
   for(let i=0;i<900&&s.winner===null;i++)step(s,1);
   expect(s.winner).not.toBeNull();
   expect(s.time).toBeGreaterThan(120);
   console.log(hero,'seconds',s.time,'kills',s.teams.map(t=>t.kills));
 });
});
