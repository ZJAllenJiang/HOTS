import {it,expect} from 'vitest';
import {command,createGame,step} from '../src/sim';

it('attacks at the edge of range without creeping or following a retreating enemy',()=>{
 const s=createGame('training','ranger'),[p,dummy]=s.units;
 p.x=-8;step(s,.05);
 expect(dummy.hp).toBeLessThan(dummy.maxHp);expect(p.x).toBe(-8);
 dummy.x=1;step(s,1.1);
 expect(p.target).toBeNull();expect(p.x).toBe(-8);
 command(s,{type:'attack',id:dummy.id});step(s,.05);
 expect(p.x).toBeCloseTo(-7.7);expect(p.target).toBe(dummy.id);
 command(s,{type:'move',x:-9,z:0});step(s,.5);
 expect(p.x).toBe(-9);expect(p.target).toBeNull();
});
it('honors stop across cooldowns and invalid commands until a valid order',()=>{
 const s=createGame('training','ranger'),[p,dummy]=s.units;
 p.x=-6;command(s,{type:'attack',id:dummy.id});step(s,.05);
 const hp=dummy.hp;
 command(s,{type:'stop'});command(s,{type:'attack',id:p.id});
 command(s,{type:'cast',key:'q',x:30,z:2});step(s,3);
 expect(p.target).toBeNull();expect(dummy.hp).toBe(hp);
 command(s,{type:'move',x:-5,z:0});step(s,.4);
 expect(p.x).toBe(-5);expect(dummy.hp).toBeLessThan(hp);
});
it.each(['ranger','frost'] as const)('ends a chase at a %s mobility landing',hero=>{
 const s=createGame('training',hero),[p,dummy]=s.units;
 command(s,{type:'attack',id:dummy.id});step(s,.1);
 command(s,{type:'cast',key:'e',x:-12,z:2});step(s,.5);
 expect(p).toMatchObject({x:-12,z:2,target:null});
});
it('does not transfer a dead target’s chase order to a new enemy',()=>{
 const s=createGame('training','ranger'),[p,first,next]=s.units;
 p.x=-5;first.hp=1;next.x=0;next.z=1;
 command(s,{type:'attack',id:first.id});step(s,.1);
 expect(p.target).toBe(next.id);next.x=6;step(s,.5);
 expect(p.x).toBe(-5);expect(p.target).toBeNull();
});
it('cancels an active chase immediately on stop',()=>{
 const s=createGame('training','guardian'),[p,target]=s.units;
 command(s,{type:'attack',id:target.id});step(s,.5);
 const x=p.x;
 command(s,{type:'stop'});step(s,1);
 expect(p).toMatchObject({x,target:null,playerOrder:'hold'});
 command(s,{type:'attack',id:target.id});step(s,.1);
 expect(p.x).toBeGreaterThan(x);
});
