import * as THREE from 'three';
import {describe, expect, it} from 'vitest';
import {createRangerArt, RANGER_STRIDE_HZ} from '../src/ranger-art';

function actorMeshes(root: THREE.Object3D) {
  const meshes: THREE.Mesh[] = [];
  root.traverse(object => { if (object instanceof THREE.Mesh) meshes.push(object); });
  return meshes;
}

describe('Grayharbor Pathfinder character art', () => {
  it('shares the geometry and untextured fallback materials but poses actors independently', () => {
    const art = createRangerArt(), first = art.instantiate(), second = art.instantiate();
    const meshes = actorMeshes(first.root), copies = actorMeshes(second.root);
    expect(meshes.length).toBeLessThanOrEqual(24);
    const triangles = meshes.reduce((sum, mesh) =>
      sum + (mesh.geometry.index?.count ?? mesh.geometry.getAttribute('position').count) / 3, 0);
    expect(triangles).toBeLessThanOrEqual(32000);
    expect(new Set(meshes.map(mesh => mesh.material)).size).toBe(3);
    expect(copies.length).toBe(meshes.length);
    meshes.forEach((mesh, i) => {
      // Mirrored pieces can have the same name. Traversal order preserves both instances.
      expect(copies[i]).not.toBe(mesh);
      expect(copies[i].geometry).toBe(mesh.geometry);
      expect(copies[i].material).toBe(mesh.material);
      expect((mesh.material as THREE.MeshStandardMaterial).map).toBeNull();
    });
    const hand = second.root.getObjectByName('hand 1')!;
    const idle = hand.position.clone();
    first.play('attack'); first.update('idle', .15);
    expect(first.root.getObjectByName('hand 1')!.position.z).toBeGreaterThan(idle.z + .3);
    expect(hand.position.equals(idle)).toBe(true);
    art.dispose();
  });

  it('keeps the crown, waist and planted soles in proportion at rest', () => {
    const art = createRangerArt(), actor = art.instantiate();
    actor.root.updateMatrixWorld(true);
    const bounds = (name: string) => new THREE.Box3().setFromObject(actor.root.getObjectByName(name)!, true);
    const crown = bounds('Swept hair').max.y;
    // Exclude the hanging plait from the head and the handheld props from stature.
    const chin = bounds('Face').min.y;
    const ratio = crown / (crown - chin);
    expect(ratio).toBeGreaterThan(6.25);
    expect(ratio).toBeLessThan(6.9);
    expect(bounds('hips').min.y).toBeCloseTo(0, 4);
    for (const side of [-1, 1]) {
      const boot = bounds(`foot ${side}`);
      expect(boot.min.y).toBeCloseTo(0, 4);
      expect(boot.max.x - boot.min.x).toBeGreaterThan(.25);
    }
    art.dispose();
  });

  it('keeps the lamp, caster and projectile origin attached through running, shots and casts', () => {
    const art = createRangerArt(), actor = art.instantiate();
    const attachments = [
      {side: -1, prop: actor.root.getObjectByName('lamp')!},
      {side: 1, prop: actor.root.getObjectByName('caster')!},
    ].map(({side, prop}) => ({
      prop, offset: prop.position.clone(),
      hand: actor.root.getObjectByName(`hand ${side}`)!,
      bracer: actor.root.getObjectByName(`bracer ${side}`)!,
    }));
    const caster = attachments[1].prop;
    expect(actor.projectileAnchor).toBe(actor.root.getObjectByName('projectile_origin'));
    expect(actor.projectileAnchor.parent).toBe(caster);
    const offset = actor.projectileAnchor.position.clone();
    const glass = actor.root.getObjectByName('Caster tideglass') as THREE.Mesh;
    glass.geometry.computeBoundingBox();
    expect(offset.z).toBeGreaterThanOrEqual(glass.geometry.boundingBox!.max.z);
    expect(offset.z - glass.geometry.boundingBox!.max.z).toBeLessThan(.05);
    for (const key of [undefined, 'q', 'w', 'r'] as const) {
      actor.play(key ? 'cast' : 'attack', key);
      for (let frame = 0; frame < 45; frame++) {
        actor.update('run', 1 / 60); actor.root.updateMatrixWorld(true);
        for (const {hand, bracer, prop, offset} of attachments) {
          expect(prop.parent).toBe(hand);
          expect(prop.position.equals(offset)).toBe(true);
          const wrist = bracer.localToWorld(new THREE.Vector3(0, -1, 0));
          expect(wrist.distanceTo(hand.getWorldPosition(new THREE.Vector3()))).toBeLessThan(1e-6);
        }
        const release = caster.localToWorld(offset.clone());
        expect(actor.projectileAnchor.getWorldPosition(new THREE.Vector3()).distanceTo(release)).toBeLessThan(1e-8);
        actor.root.traverse(object => expect(object.matrixWorld.elements.every(Number.isFinite)).toBe(true));
      }
    }
    art.dispose();
  });

  it('plants a boot on each stride and alternates the lifted foot', () => {
    const art = createRangerArt(), actor = art.instantiate(), lifted = new Set<number>();
    for (let frame = 0; frame < 180; frame++) {
      actor.update('run', 1 / 120); actor.root.updateMatrixWorld(true);
      const ankles = [-1, 1].map(side => actor.root.getObjectByName(`foot ${side}`)!.getWorldPosition(new THREE.Vector3()).y);
      expect(Math.min(...ankles)).toBeCloseTo(.108, 3);
      ankles.forEach((height, i) => {if (height > .2) lifted.add(i);});
    }
    expect(lifted.size).toBe(2);
    art.dispose();
  });

  it('closes the two-stride loop across the whole rig, including hair, cloth and lamp', () => {
    const art = createRangerArt(), actor = art.instantiate();
    const pose = () => {
      actor.root.updateMatrixWorld(true);
      return actorMeshes(actor.root).flatMap(mesh => mesh.matrixWorld.toArray());
    };
    for (let i = 0; i < 60; i++) actor.update('run', 1 / 60);
    const start = pose(), duration = 2 / RANGER_STRIDE_HZ, frames = Math.ceil(duration * 60);
    for (let i = 0; i < frames; i++) actor.update('run', duration / frames);
    const difference = pose().map((value, i) => Math.abs(value - start[i]));
    expect(Math.max(...difference)).toBeLessThan(1e-5);
    art.dispose();
  });
});
