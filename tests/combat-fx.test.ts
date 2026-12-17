import { expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { CombatFx } from '../src/combat-fx';
import type { Effect } from '../src/contracts';

type FxMesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

it('retains the player impact and enemy ground warning when other effects fill the budget', () => {
  const scene = new THREE.Scene();
  const fx = new CombatFx(scene);
  const hit: Effect = {x:-4,z:0,radius:4.5,life:.65,team:0,kind:'burst',hero:'frost',ability:'w',sourceId:1};
  const warning: Effect = {...hit,x:-3,team:1,sourceId:2,kind:'telegraph',life:.35};
  const crowd: Effect[] = Array.from({length:40},(_,x)=>({...hit,x,sourceId:3}));
  fx.update([hit,warning,...crowd],0,1);
  expect(scene.children).toHaveLength(32);
  expect(scene.children.map(child=>child.position.x)).toEqual(expect.arrayContaining([-4,-3]));
  fx.dispose();
});

it('stages frost W from a quiet full-size warning to an immediate arena-scale ice burst', () => {
  const scene = new THREE.Scene();
  const fx = new CombatFx(scene);
  const warning: Effect = { x: 4, z: -2, radius: 4.5, life: .35, team: 1, kind: 'telegraph', hero: 'frost', ability: 'w' };
  fx.update([warning], 0);
  const warningRoot = scene.children[0];
  const warningEdge = warningRoot.getObjectByName('area-edge') as FxMesh;
  const countdown = warningRoot.getObjectByName('warning-countdown')!;
  const initialCountdown = countdown.scale.x;
  const warningOpacity = warningEdge.material.opacity;
  expect(warningRoot.children.some(child => (child as FxMesh).geometry.type === 'OctahedronGeometry')).toBe(false);
  warning.life -= .2;
  fx.update([warning], .2);
  expect(countdown.scale.x).toBeLessThan(initialCountdown);
  expect(warningEdge.scale.x).toBe(4.5);

  const burst: Effect = { ...warning, kind: 'burst', life: .65 };
  fx.update([burst], 0);
  expect(scene.children).toHaveLength(1);
  expect(warningRoot.parent).toBeNull();
  const root = scene.children[0];
  const edge = root.getObjectByName('area-edge') as FxMesh;
  const shock = root.getObjectByName('area-shock') as FxMesh;
  const shards = root.children.filter(child => child.name === 'frost-impact-piece') as FxMesh[];
  expect(root.position).toMatchObject({ x: 4, z: -2 });
  expect(edge.scale.x).toBe(4.5);
  expect(edge.material.opacity).toBeGreaterThan(warningOpacity * 1.7);
  expect(shock.scale.x).toBeGreaterThanOrEqual(burst.radius * .6);
  expect(shock.material.color.getHex()).toBe(0xe8fcff);
  expect(shards).toHaveLength(6);
  // Every shard already spans hero-scale height at impact, including the first frame.
  for (const shard of shards) {
    shard.geometry.computeBoundingBox();
    expect(shard.geometry.boundingBox!.getSize(new THREE.Vector3()).y * shard.scale.y).toBeGreaterThan(2);
  }
  burst.life -= .1;
  fx.update([burst], .1);
  expect(edge.scale.x).toBe(4.5);
  expect(shock.material.opacity).toBe(1);
  expect(shards.every(shard => shard.scale.y >= 1.2)).toBe(true);
  expect(root.children.length).toBeLessThanOrEqual(19);
  fx.dispose();
});

it('shows guardian W columns and ranger area impacts immediately without extra meshes', () => {
  for (const hero of ['guardian', 'ranger'] as const) {
    const scene = new THREE.Scene();
    const fx = new CombatFx(scene);
    fx.update([{ x: 0, z: 0, radius: 4.5, life: .65, team: 0, kind: 'burst', hero, ability: 'w' }], 0);
    const root = scene.children[0];
    const shock = root.getObjectByName('area-shock') as FxMesh;
    const pieces = root.getObjectByName(hero+'-impact-pieces') as THREE.InstancedMesh;
    expect(shock.scale.x).toBeCloseTo(2.7);
    expect(pieces.count).toBe(7);
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < pieces.count; i++) {
      pieces.getMatrixAt(i, matrix);
      const scale = new THREE.Vector3().setFromMatrixScale(matrix);
      expect(scale.x).toBeGreaterThanOrEqual(.4);
      expect(scale.y).toBeGreaterThanOrEqual(.85);
    }
    expect(root.children).toHaveLength(7);
    fx.dispose();
  }
});

it('keeps the area edge aligned with the damage radius while its impact animates', () => {
  const scene = new THREE.Scene();
  const fx = new CombatFx(scene);
  const effect: Effect = { x: 4, z: -2, radius: 6, life: .75, team: 1, kind: 'ultimate', hero: 'frost', ability: 'r' };
  fx.update([effect], 0);
  const [root] = scene.children;
  const [edge, , , , shock] = root.children;
  expect(root.position).toMatchObject({ x: 4, z: -2 });
  expect(edge.scale.x).toBe(6);
  expect((edge as THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>).material.color.getHex()).toBe(0xff7690);
  const startingScale = shock.scale.x;

  effect.life -= .05;
  fx.update([effect], .05);
  const movingScale = shock.scale.x;
  expect(movingScale).toBeGreaterThan(startingScale);
  expect(edge.scale.x).toBe(6);
  fx.update([effect], 0);
  expect(shock.scale.x).toBe(movingScale);
  fx.dispose();
});

it('keeps spell effects during attack crowds and releases their resources on reset', () => {
  const scene = new THREE.Scene();
  const fx = new CombatFx(scene);
  const spell: Effect = { x: -4, z: 0, radius: 2, life: .45, team: 0, kind: 'heal', hero: 'ranger', ability: 'e', origin: { x: -11, z: 0 } };
  const attacks: Effect[] = Array.from({ length: 45 }, (_, x) => ({ x, z: 0, radius: .5, life: .15, team: 0, kind: 'attack' }));
  fx.update([spell, ...attacks], 0);
  expect(scene.children).toHaveLength(11);
  const root = scene.children.find(child => child.position.x === -4)!;
  expect(root.children.some(child => child.position.x < -1)).toBe(true);
  const piece = root.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  const materialDispose = vi.fn();
  const geometryDispose = vi.fn();
  piece.material.addEventListener('dispose', materialDispose);
  piece.geometry.addEventListener('dispose', geometryDispose);

  fx.clear();
  expect(scene.children).toHaveLength(0);
  expect(materialDispose).toHaveBeenCalledTimes(1);
  expect(geometryDispose).toHaveBeenCalledTimes(0);
  fx.update([spell], 0);
  expect(scene.children).toHaveLength(1);
  fx.dispose();
  expect(scene.children).toHaveLength(0);
  expect(geometryDispose).toHaveBeenCalledTimes(1);
});

it('uses distinct ultimate motifs, shared translucent geometry and finite transforms across every kit', () => {
  const scene = new THREE.Scene();
  const fx = new CombatFx(scene);
  const patterns = new Set<THREE.BufferGeometry>();
  for (const hero of ['guardian','ranger','frost'] as const) {
    for (const ability of ['q','w','e','r'] as const) {
      const cast:Effect = {hero,ability,kind:'burst',team:0,radius:4.5,x:2,z:1,life:.65,origin:{x:0,z:0}};
      fx.update([cast],0);
      const root=scene.children[0];
      if(ability==='r')patterns.add((root.getObjectByName('ultimate-'+hero) as FxMesh).geometry);
      expect(root.children.length).toBeLessThanOrEqual(18);
      for(const mesh of root.children as FxMesh[]) {
        const attr=mesh.geometry.getAttribute('color');
        expect(attr.itemSize).toBe(4);
        expect(attr.count).toBe(mesh.geometry.getAttribute('position').count);
        expect(mesh.material.depthWrite).toBe(false);
      }
      for(const life of [.5,.27,.01]){
        cast.life=life;
        fx.update([cast],.05);
        root.updateMatrixWorld(true);
        expect(root.children.every(m=>m.matrixWorld.elements.every(Number.isFinite))).toBe(true);
      }
    }
  }
  expect(patterns.size).toBe(3);
  fx.dispose();
});

it('protects warning boundaries and the player flash from overlapping casts without compounding on pause', () => {
  const scene=new THREE.Scene(), fx=new CombatFx(scene);
  const own:Effect={hero:'ranger',ability:'w',kind:'burst',team:0,radius:4.5,x:0,z:0,life:.65,sourceId:1};
  const other:Effect={...own,sourceId:2,x:1};
  const warning:Effect={...own,team:1,sourceId:3,kind:'telegraph',x:2};
  const items=[own,other,warning];
  fx.update(items,0,1);
  const at=(x:number)=>scene.children.find(o=>o.position.x===x)!;
  const alpha=(x:number,name='area-shock')=>(at(x).getObjectByName(name) as FxMesh).material.opacity;
  expect(alpha(1)).toBeLessThan(alpha(0));
  expect(alpha(1,'area-edge')).toBe(alpha(0,'area-edge'));
  expect(at(2).renderOrder).toBeGreaterThan(at(1).renderOrder);
  const initial=alpha(1);
  fx.update(items,0,1);
  expect(alpha(1)).toBe(initial);
  fx.update([other],0,1);
  expect(alpha(1)).toBe(1);
  fx.dispose();
});

it('keeps soldier glints shorter and dimmer than hero hits',()=>{
  const scene=new THREE.Scene(), fx=new CombatFx(scene);
  const basic:Effect={kind:'attack',team:1,x:0,z:0,radius:.5,life:.15,origin:{x:-2,z:0}};
  fx.update([basic,{...basic,minionAttack:true,x:.1}],0);
  const light=(x:number)=>scene.children.find(o=>o.position.x===x)!.children[1] as FxMesh;
  expect(light(.1).scale.y).toBeLessThan(light(0).scale.y);
  expect(light(.1).material.opacity).toBeLessThan(light(0).material.opacity);
  fx.dispose();
});


it('updates one light batch per Q/W/R cast and releases its buffer when the cast expires', () => {
  const scene = new THREE.Scene(), fx = new CombatFx(scene);
  for (const hero of ['guardian', 'ranger'] as const) {
    for (const ability of ['q', 'w', 'r'] as const) {
      const cast: Effect = {hero, ability, kind:'burst', team:0, radius:4.5, x:0, z:0, life:.65};
      fx.update([cast], 0);
      const root = scene.children[0];
      const batches = root.children.filter(child => child instanceof THREE.InstancedMesh);
      expect(batches).toHaveLength(1);
      const [batch] = batches;
      expect(batch.count).toBe(ability === 'r' ? 10 : ability === 'w' ? 7 : hero === 'guardian' ? 8 : 6);
      expect(root.children).toHaveLength({q:4, w:7, r:9}[ability]);
      const release = vi.fn();
      batch.addEventListener('dispose', release);
      batch.computeBoundingSphere();
      const before = batch.instanceMatrix.array.slice();
      const version = batch.instanceMatrix.version;
      cast.life = .27;
      fx.update([cast], .05);
      expect(batch.boundingSphere).toBeNull();
      expect(batch.instanceMatrix.version).toBeGreaterThan(version);
      expect(batch.instanceMatrix.array).not.toEqual(before);
      expect(batch.instanceMatrix.array.every(Number.isFinite)).toBe(true);
      expect(release).not.toHaveBeenCalled();
      fx.update([], .05);
      fx.clear();
      expect(release).toHaveBeenCalledTimes(1);
    }
  }
  fx.dispose();
});
