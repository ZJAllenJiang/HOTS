import {it,expect} from 'vitest';
import {createGame,command,step,areaRadius,isProjectileCast} from '../src/sim';

it('heals only nearby living allied heroes, caps health and respects cooldown',()=>{
  const s=createGame('battle','bloom');
  const [player,far,ally,fallen]=s.units;
  player.hp-=400; ally.hp-=50; far.hp-=500; fallen.hp=0; fallen.alive=false;
  const enemy=s.units[5]; enemy.x=player.x;enemy.z=0;enemy.hp-=500;
  const cast={type:'cast',key:'w',x:-24,z:0} as const;
  command(s,cast);command(s,cast);
  expect(player.hp).toBe(player.maxHp-140);
  expect(ally.hp).toBe(ally.maxHp);
  expect(far.hp).toBe(far.maxHp-500);
  expect(fallen.hp).toBe(0);
  expect(enemy.hp).toBe(enemy.maxHp-500);
  expect(player.mana).toBe(player.maxMana-55);
});
it('uses ground aim for thorns and expires silk without teleporting',()=>{
  const s=createGame('training','bloom'),[p,d]=s.units;
  expect(isProjectileCast('bloom','q')).toBe(false);
  expect(areaRadius('bloom','e')).toBe(4);
  command(s,{type:'cast',key:'q',x:0,z:0});
  expect(d.hp).toBe(d.maxHp-125);
  command(s,{type:'cast',key:'e',x:0,z:0});
  expect(p.x).toBe(-10);
  expect(d.slowMultiplier).toBe(.6);
  for(let i=0;i<32;i++)step(s,.05);
  expect(d.slowMultiplier).toBeUndefined();
});
it('unlocks full bloom at level three and applies both effects',()=>{
  const s=createGame('battle','bloom'),p=s.units[0],enemy=s.units[5];
  enemy.x=p.x;enemy.z=0;p.hp-=500;
  const cast={type:'cast',key:'r',x:p.x,z:0} as const;
  command(s,cast);expect(p.mana).toBe(p.maxMana);
  s.teams[0].level=3;command(s,cast);
  expect(p.hp).toBe(p.maxHp-50);
  expect(enemy.hp).toBeCloseTo(enemy.maxHp-220*1.08);
});

it('lands contact 250ms after the pose starts, and only once',()=>{
  const s=createGame('training','bloom'),[p,d]=s.units;
  p.x=-6;
  step(s,.05);
  expect(p.visualAction?.kind).toBe('attack');
  step(s,.20);
  expect(d.hp).toBe(d.maxHp);
  step(s,.05);
  expect(d.hp).toBe(d.maxHp-58);
  expect(s.effects.some(f=>f.kind==='attack'&&f.hero==='bloom')).toBe(true);
  step(s,.65);
  expect(d.hp).toBe(d.maxHp-58);
});
it('cancels an unfinished strike on movement, stop or spell',()=>{
  for(const order of [{type:'move',x:-11,z:1},{type:'stop'},{type:'cast',key:'w',x:-6,z:0}] as const){
    const s=createGame('training','bloom'),[p,d]=s.units;
    p.x=-6;step(s,.1);
    expect(p.bloomStrike).toBeDefined();
    command(s,order);
    expect(p.bloomStrike).toBeUndefined();
    step(s,.25);expect(d.hp).toBe(d.maxHp);
  }
});
