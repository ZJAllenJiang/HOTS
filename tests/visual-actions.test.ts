import {expect,it} from 'vitest';
import {releaseFacing} from '../src/locomotion';
import {command,createGame,step} from '../src/sim';
it('emits cast cues only for accepted casts',()=>{
 const s=createGame('training','frost'),p=s.units[0];
 command(s,{type:'cast',key:'q',x:100,z:0});expect(p.visualAction).toBeUndefined();
 command(s,{type:'cast',key:'q',x:0,z:0});expect(p.visualAction).toMatchObject({sequence:1,kind:'cast',x:0,z:0});
 const cue={...p.visualAction};command(s,{type:'cast',key:'q',x:0,z:0});expect(p.visualAction).toEqual(cue);
});
it('records a killing attack even after its target becomes unavailable',()=>{
 const s=createGame('training','frost'),p=s.units[0],target=s.units[1];
 p.x=target.x-1;p.z=target.z;target.hp=1;command(s,{type:'attack',id:target.id});step(s,.05);
 expect(target.alive).toBe(false);expect(p.visualAction).toMatchObject({sequence:1,kind:'attack',x:target.x,z:target.z});
});
it('prioritizes a cast over an immediate automatic attack without suppressing damage',()=>{
 const s=createGame('training','frost'),p=s.units[0],target=s.units[1];
 p.x=target.x-1;p.z=target.z;
 command(s,{type:'cast',key:'w',x:target.x,z:target.z});const hp=target.hp;
 command(s,{type:'attack',id:target.id});step(s,.05);
 expect(target.hp).toBeLessThan(hp);expect(p.visualAction?.kind).toBe('cast');
});

it.each([30,60,144])('holds a backward volley through the release without stopping movement at %i FPS', fps=>{
  const s=createGame('training','ranger'), p=s.units[0];
  const start=p.x;
  command(s,{type:'move',x:start-8,z:0});
  command(s,{type:'cast',key:'w',x:start+6,z:0});
  const cue=p.visualAction!;
  let frames=0;
  for(let i=0;i<Math.ceil(.25*fps);i++){
    step(s,1/fps);
    const heading=releaseFacing(p.hero,cue,s.time-cue.time,i/fps);
    if(i/fps<.1){
      expect(heading).toBeCloseTo(Math.PI/2);
      frames++;
    }else expect(heading).toBeUndefined();
  }
  expect(frames).toBe(Math.ceil(fps*.1));
  expect(start-p.x).toBeCloseTo(1.5);
});

it('keeps the attack direction while a retreat order takes effect immediately',()=>{
  const s=createGame('training','ranger'), p=s.units[0], target=s.units[1];
  p.x=target.x-2;
  p.z=target.z;
  command(s,{type:'attack',id:target.id});
  step(s,.05);
  const hit=p.visualAction!, x=p.x;
  command(s,{type:'move',x:x-5,z:p.z});
  step(s,.05);
  expect(p.x).toBeLessThan(x);
  expect(releaseFacing(p.hero,hit,.05,.05)).toBeCloseTo(Math.PI/2);
  expect(releaseFacing(p.hero,hit,.1,.1)).toBeUndefined();
  expect(releaseFacing(p.hero,hit,.2,0)).toBeUndefined();
});

it('keeps the original Q heading after moving past a close aim point and respects the windup',()=>{
  const s=createGame('training','ranger'), p=s.units[0];
  command(s,{type:'move',x:p.x+4,z:0});
  command(s,{type:'cast',key:'q',x:p.x+.1,z:0});
  step(s,.05);
  const cue=p.visualAction!;
  expect(p.x).toBeGreaterThan(cue.x);
  expect(s.projectiles[0].dirX).toBe(1);
  expect(releaseFacing(p.hero,cue,.15,.15)).toBeCloseTo(Math.PI/2);
  expect(releaseFacing(p.hero,cue,.2,.2)).toBeUndefined();
});

it('yields to a new blink, keeps the frost warning duration and ignores directionless casts',()=>{
  const s=createGame('training','frost'), p=s.units[0];
  command(s,{type:'cast',key:'w',x:p.x,z:3});
  const warning=p.visualAction!;
  expect(releaseFacing(p.hero,warning,.35,.35)).toBe(0);
  expect(releaseFacing(p.hero,warning,.4,.4)).toBeUndefined();
  command(s,{type:'cast',key:'e',x:p.x+2,z:0});
  expect(releaseFacing(p.hero,p.visualAction!,0,0)).toBeUndefined();
  command(s,{type:'cast',key:'r',x:p.x,z:p.z});
  expect(p.visualAction?.ability).toBe('r');
  expect(releaseFacing(p.hero,p.visualAction!,0,0)).toBeUndefined();
});
