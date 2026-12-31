import {expect,it} from 'vitest';
import {attackSeconds,basicInterval,createGame,step} from '../src/sim';
import {mapMarkers} from '../src/lane-map';
import type {Hero} from '../src/contracts';

it.each(Object.keys(attackSeconds) as Hero[])('spaces %s attacks on the simulation clock',hero=>{
  for(const tempo of [false,true]){
    const s=createGame('training',hero),p=s.units[0];
    p.x=-1;
    if(tempo)s.talent=1;
    const interval=basicInterval(hero,tempo);
    if(!tempo)expect(interval).toBeGreaterThanOrEqual(1.35);
    step(s,interval);
    expect(p.visualAction?.sequence).toBe(1);
    step(s,.05);
    expect(p.visualAction?.sequence).toBe(2);
  }
});
it('keeps the fallen hero at the death site until the full respawn timer expires',()=>{
  const s=createGame('battle','spark'),p=s.units[0];
  p.x=10;p.hp=1;
  step(s,.05);
  expect(p.fallenAt).toBe(.05);
  expect(p.alive).toBe(false);
  expect(mapMarkers(s)).toHaveLength(9);
  step(s,7.95);
  expect([p.alive,p.x]).toEqual([false,10]);
  step(s,.05);
  expect([p.alive,p.x,p.hp,p.fallenAt]).toEqual([true,-24,p.maxHp,undefined]);
  expect(mapMarkers(s)).toHaveLength(10);
});
it('separates stacked markers and preserves the player position',()=>{
  const s=createGame('battle','oak');
  s.units.forEach(u=>{u.x=0;u.z=0;});
  const points=mapMarkers(s);
  expect(points.at(-1)).toMatchObject({x:150,y:58});
  for(const [i,p] of points.entries())for(const q of points.slice(i+1))
    expect(Math.hypot(p.x-q.x,p.y-q.y)).toBeGreaterThan(16);
});
