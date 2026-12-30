import {describe,expect,it} from 'vitest';
import {command,createGame,PACING,step} from '../src/sim';

function encounter(hero:'ranger'|'guardian'|'frost'|'bloom'='ranger'){
  const state=createGame('battle',hero);
  step(state,PACING.firstWave);
  const player=state.units.find(u=>u.id===state.playerId)!;
  const soldier=state.units.find(u=>u.kind==='minion'&&u.team===1)!;
  const defender=state.units.find(u=>u.kind==='minion'&&u.team===0)!;
  state.units=[player,soldier];
  state.nextWave=Infinity;
  Object.assign(player,{x:-1,z:0,attackCooldown:10});
  Object.assign(soldier,{x:0,z:0});
  Object.assign(defender,{x:-2,z:0,attackCooldown:10});
  return {state,player,soldier,defender};
}

describe('autonomous lane soldiers',()=>{
  it.each(['ranger','guardian','frost','bloom'] as const)('gives %s a clear level-one advantage over a soldier',hero=>{
    const {state,player,soldier}=encounter(hero);
    player.attackCooldown=0;
    step(state,.65);
    const hit=soldier.maxHp-soldier.hp;
    expect(player.maxHp).toBeGreaterThanOrEqual(5*soldier.maxHp);
    expect(hit).toBeGreaterThan(PACING.minionDamage);
    expect(Math.ceil(soldier.maxHp/hit)).toBeGreaterThanOrEqual(4);
    expect(Math.ceil(soldier.maxHp/hit)).toBeLessThanOrEqual(6);
    expect(state.damageEvents.find(event=>event.targetId===player.id)?.amount).toBe(6);
  });

  it.each([1,20])('keeps hero damage small at team level %i and waits the full cooldown',level=>{
    const {state,player,soldier}=encounter();
    state.teams[soldier.team].level=level;
    step(state,.05);
    expect(soldier.target).toBe(player.id);
    expect(player.hp).toBe(player.maxHp-6);
    expect(state.damageEvents[0]).toMatchObject({targetId:player.id,amount:6,incoming:true});
    expect(state.effects[0]).toMatchObject({kind:'attack',sourceId:soldier.id,minionAttack:true,
      origin:{x:0,z:0},x:player.x,z:player.z});
    expect(state.effects[0].hero).toBeUndefined();
    step(state,1.60);
    expect(soldier.visualAction?.sequence).toBe(1);
    step(state,.05);
    expect(soldier.visualAction?.sequence).toBe(2);
    expect(state.damageEvents[0].amount).toBe(6);
  });

  it('engages a nearby soldier before a closer hero and reacquires after death without resetting cooldown',()=>{
    const {state,player,soldier,defender}=encounter();
    state.units.push(defender);
    soldier.target=player.id;
    step(state,.05);
    expect(soldier.target).toBe(defender.id);
    expect(defender.hp).toBe(defender.maxHp-PACING.minionDamage);
    expect(player.hp).toBe(player.maxHp);
    defender.alive=false;
    step(state,.05);
    expect(soldier.target).toBe(player.id);
    expect(player.hp).toBe(player.maxHp);
    step(state,PACING.minionAttackInterval-.05);
    expect(player.hp).toBe(player.maxHp-6);
  });

  it('closes into reach without hitting from afar, then drops a fleeing target and marches forward',()=>{
    const {state,player,soldier}=encounter();
    player.x=PACING.minionRange+.2;
    step(state,.05);
    expect(soldier.target).toBe(player.id);
    expect(soldier.x).toBeGreaterThan(0);
    expect(player.hp).toBe(player.maxHp);
    step(state,.1);
    expect(player.hp).toBe(player.maxHp-6);
    const x=soldier.x;
    // Isolate the soldier's leash from player actions.
    command(state,{type:'stop'});
    player.x=x+PACING.minionAggro+.01;
    step(state,.05);
    expect(soldier.target).toBeNull();
    expect(soldier.x).toBeLessThan(x);
  });

  it('cannot hit a protected core but attacks it when the tower is down',()=>{
    const state=createGame('battle','ranger');
    step(state,PACING.firstWave);
    const core=state.units.find(u=>u.team===0&&u.kind==='core')!;
    const tower=state.units.find(u=>u.team===0&&u.kind==='tower')!;
    const soldier=state.units.find(u=>u.team===1&&u.kind==='minion')!;
    state.units=[core,tower,soldier];
    soldier.x=core.x+1;
    soldier.z=core.z;
    step(state,.05);
    expect(core.hp).toBe(core.maxHp);
    expect(soldier.target).toBeNull();
    tower.alive=false;
    step(state,.05);
    expect(core.hp).toBe(core.maxHp-PACING.minionDamage);
  });

  it('retains the player’s existing idle attack and identifies the source separately from a soldier',()=>{
    const {state,player,soldier}=encounter();
    player.attackCooldown=0;
    step(state,.05);
    expect(player.target).toBe(soldier.id);
    expect(soldier.hp).toBe(soldier.maxHp-82);
    expect(state.effects[0]).toMatchObject({hero:'ranger',sourceId:player.id,origin:{x:player.x,z:player.z}});
    expect(state.effects[0].minionAttack).toBeUndefined();
  });
});
