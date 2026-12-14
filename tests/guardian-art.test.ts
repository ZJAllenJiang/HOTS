import {expect, it} from 'vitest';
import * as THREE from 'three';
import {createGuardianArt} from '../src/guardian-art';

it('keeps the armored guardian grounded through the stride with a compact helm', () => {
  const art = createGuardianArt();
  const model = art.instantiate();
  const {root} = model;
  root.updateMatrixWorld(true);
  const helm = new THREE.Box3().setFromObject(root.getObjectByName('Swept-comb closed helm')!);
  expect(helm.max.y - helm.min.y).toBeLessThan(helm.max.y * .25);
  const boots = root.children.filter(part => part.name === 'Heavy boot');
  expect(boots).toHaveLength(2);
  const soles = () => boots.map(boot => new THREE.Box3().setFromObject(boot).min.y);
  for (const y of soles()) expect(y).toBeCloseTo(0, 2);
  let lift = 0;
  for (let frame = 0; frame < 60; frame++) {
    model.update('run', 1/60);
    const heights = soles();
    expect(Math.min(...heights)).toBeCloseTo(0, 2);
    lift = Math.max(lift, ...heights);
  }
  expect(lift).toBeGreaterThan(.1);
  let triangles = 0, meshes = 0;
  root.traverse(part => {
    if (!(part instanceof THREE.Mesh)) return;
    meshes++;
    triangles += (part.geometry.index?.count ?? part.geometry.attributes.position.count)/3;
  });
  expect(meshes).toBeLessThanOrEqual(16);
  expect(triangles).toBeLessThanOrEqual(16000);
  model.dispose();
  art.dispose();
});
