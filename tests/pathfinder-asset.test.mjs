import {readFileSync} from 'node:fs';
import {it,expect} from 'vitest';
import {PATHFINDER_ART} from '../src/pathfinder-art';
import {inspectGLB} from '../src/model-validation';

const asset = path => readFileSync(new URL('../public'+path, import.meta.url));
it('ships the playable Pathfinder with embedded face and clothing, motion and release marker',()=>{
  const buffer = asset(PATHFINDER_ART.model);
  const report = inspectGLB(Uint8Array.from(buffer).buffer);
  expect(report.images).toBe(3);
  const gltf=JSON.parse(buffer.toString('utf8',20,20+buffer.readUInt32LE(12)));
  expect(gltf.animations.map(clip=>clip.name)).toEqual(['Idle','Run','Attack','Cast Glass Spark']);
  expect(gltf.animations.every(clip=>clip.channels.length>0)).toBe(true);
  const find=name=>gltf.nodes.find(node=>node.name===name);
  expect(find('projectile_origin')).toBeDefined();
  for(const name of ['Face','Storm mantle','Plaited hair']){
    const [prim]=gltf.meshes[find(name).mesh].primitives;
    const material=gltf.materials[prim.material].pbrMetallicRoughness;
    expect(prim.attributes.TEXCOORD_0).toBeDefined();
    const texture=gltf.textures[material.baseColorTexture.index];
    expect(gltf.images[texture.source].name).toBe(name==='Face'?'face.jpg':'cloth-and-metal.jpg');
    if(name==='Face') expect(prim.attributes.COLOR_0).toBeUndefined();
    else expect(material.metallicRoughnessTexture).toBeDefined();
  }
  expect(asset(PATHFINDER_ART.portrait).toString('ascii',8,12)).toBe('WEBP');
});
