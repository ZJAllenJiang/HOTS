import {NodeIO} from '@gltf-transform/core';
import {prune,simplify,textureCompress,weld} from '@gltf-transform/functions';
import {MeshoptSimplifier} from 'meshoptimizer';
import sharp from 'sharp';
import {createHash} from 'node:crypto';
import {mkdir,readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

// Original files and derivatives stay outside git. See OpenGame GCD LICENSE.md.
const roster={
  "bull": {
    "url": "https://characters.opengame.io/p/gorath-brasshorn/animated.347e73289465b4da.532483b7f8a8a54c.glb?via=api",
    "hash": "419fa7b7030ae5c111e2b3852cf6173fe1e5805adf9983e81a50fb089f07df4c",
    "clips": [
      "orc_idle",
      "standard_run",
      "hook_punch",
      "headbutt",
      "combo_punch"
    ]
  },
  "sun": {
    "url": "https://characters.opengame.io/p/aelindra-solcrest/animated.e4cdfeb1f3e65532.532483b7f8a8a54c.glb?via=api",
    "hash": "807e8626f4f3e781c1bcaaacf9fd796e4d0d336472143f1e7d6803f24cf80353",
    "clips": [
      "magic_idle",
      "standard_run",
      "magic_1h_upward",
      "magic_heal",
      "summon_spell"
    ]
  },
  "oak": {
    "url": "https://characters.opengame.io/p/gnarlroot-sentinel/animated.a7a373eeb0635c30.532483b7f8a8a54c.glb?via=api",
    "hash": "dff1369191d438a186aabc0588b5f8c197e24e44c876d7abdbc9b5c29ed850c3",
    "clips": [
      "standing_idle",
      "slow_run",
      "cross_punch",
      "magic_2h_slam",
      "magic_spell_casting"
    ]
  },
  "spark": {
    "url": "https://characters.opengame.io/p/vexa-cinderwink/animated.eb0be551c7d15c27.532483b7f8a8a54c.glb?via=api",
    "hash": "5250e4d0ccf392205a7293b333436c0a40da1adb563173512032d731ed2ced46",
    "clips": [
      "rifle_aim_idle",
      "rifle_sprint",
      "firing_rifle",
      "crouch_fire_rifle",
      "fireball"
    ]
  },
  "lynx": {
    "url": "https://characters.opengame.io/p/sable-lynxstride/animated.e03d28626498fadf.532483b7f8a8a54c.glb?via=api",
    "hash": "c986aab493c2798cad162d068d21575a760c0e9cbe97476330ced4850d20835b",
    "clips": [
      "ninja_idle",
      "fast_run",
      "double_dagger_stab",
      "inside_crescent_kick",
      "hurricane_kick"
    ]
  },
  "ember": {
    "url": "https://characters.opengame.io/p/zahir-flamebrand/animated.bf567fffc7176824.532483b7f8a8a54c.glb?via=api",
    "hash": "ac1ef477178a5621f920b31b018c7c41629c1d253327176aa5d2565a4db5d413",
    "clips": [
      "boxing_stance",
      "sprint",
      "jab_cross",
      "elbow_uppercut_combo",
      "flying_kick"
    ]
  },
  "ranger": {
    "url": "https://characters.opengame.io/p/astral-phoenix-knight-iridia/animated.caea216b89989997.532483b7f8a8a54c.glb?via=api",
    "hash": "ab9350515883cfd4d837ea70502887e9859fe7b694c687dd82b83f42e7245fe1",
    "clips": [
      "rifle_aim_idle",
      "rifle_sprint",
      "firing_rifle",
      "crouch_fire_rifle",
      "magic_1h_sweep"
    ]
  },
  "frost": {
    "url": "https://characters.opengame.io/p/valkyra-froststride/animated.4bd746cb65fb9414.532483b7f8a8a54c.glb?via=api",
    "hash": "0a54c4c8d327f96af62761320c85d1148c249f6c56fa97d6e33851824b97ff42",
    "clips": [
      "magic_idle",
      "standard_run",
      "magic_1h_forward",
      "magic_1h_sweep",
      "magic_2h_blast"
    ]
  },
  "guardian": {
    "url": "https://characters.opengame.io/p/halvard-skjold/animated.e815262c17b70771.532483b7f8a8a54c.glb?via=api",
    "hash": "ac38aaaa20aa8c4928a49e9c05bb880257a9abe14f6c3612677cce38e2570ead",
    "clips": [
      "sword_and_shield_idle",
      "sword_and_shield_run",
      "sword_and_shield_attack",
      "sword_and_shield_block",
      "sword_and_shield_power_up"
    ]
  }
};
const slot=process.argv[3]??'bloom';
const spec=roster[slot];
if(!spec&&slot!=='bloom')throw Error('Unknown hero');
const url=spec?.url??'https://characters.opengame.io/p/sylvara-lunamoth/animated.76e55ceac7ff451b.532483b7f8a8a54c.glb?via=api';
const bytes=process.argv[2]&&process.argv[2]!=='-'?await readFile(process.argv[2]):new Uint8Array(await (await fetch(url)).arrayBuffer());
if(createHash('sha256').update(bytes).digest('hex')!==(spec?.hash??'7110e4fb7d5f1e36ca4cdb689514df43fcf9d7a166ccfdcbd5b62d7bbcd51cec'))throw Error('Unexpected hero GLB revision');
const io=new NodeIO(), doc=await io.readBinary(bytes);
const clips=spec?new Map(spec.clips.map((clip,i)=>[clip,[['idle','run','attack','cast','nova'][i],[0,0,.64,.7,1][i]]])):new Map([['magic_idle',['idle',0]],['standard_run',['run',0]],['magic_1h_forward',['attack',.77]],['magic_heal',['cast',.94]],['magic_2h_blast',['nova',1.18]]]);
clips.set('falling_back_death',['fall',1.05]);
for(const a of doc.getRoot().listAnimations()){
  const spec=clips.get(a.getName());
  if(!spec){a.listChannels().forEach(c=>c.dispose());a.listSamplers().forEach(s=>s.dispose());a.dispose();continue;}
  const [name,duration]=spec;
  a.setName(name);
  const inputs=new Set(a.listSamplers().map(s=>s.getInput()));
  for(const input of inputs){
    const times=input.getArray();
    if(duration)input.setArray(times.map(x=>x*duration/times.at(-1)));
  }
  for(const c of a.listChannels())if(c.getTargetPath()==='translation'){
    const out=c.getSampler().getOutput(),v=out.getArray();
    // The simulation owns all horizontal travel.
    for(let i=3;i<v.length;i+=3){v[i]=v[0];v[i+1]=v[1];}
  }
}
await MeshoptSimplifier.ready;
await doc.transform(prune(),weld(),simplify({simplifier:MeshoptSimplifier,ratio:spec ? .102 : .19,error:spec ? .04 : .015}),textureCompress({encoder:sharp,targetFormat:'jpeg',resize:[1024,1024],quality:86}),prune());
const dir=fileURLToPath(new URL('../../public/models/moonbloom/'+(spec?slot+'/':''),import.meta.url));
await mkdir(dir,{recursive:true});
await io.write(dir+(spec?'hero.glb':'sylvara.glb'),doc);
console.log('triangles',doc.getRoot().listMeshes().flatMap(m=>m.listPrimitives()).reduce((n,p)=>n+p.getIndices().getCount()/3,0));
