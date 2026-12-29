import {NodeIO} from '@gltf-transform/core';
import {prune,simplify,textureCompress,weld} from '@gltf-transform/functions';
import {MeshoptSimplifier} from 'meshoptimizer';
import sharp from 'sharp';
import {createHash} from 'node:crypto';
import {mkdir,readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

// Original files and derivatives stay outside git. See OpenGame GCD LICENSE.md.
const url='https://characters.opengame.io/p/sylvara-lunamoth/animated.76e55ceac7ff451b.532483b7f8a8a54c.glb?via=api';
const bytes=process.argv[2]?await readFile(process.argv[2]):new Uint8Array(await (await fetch(url)).arrayBuffer());
if(createHash('sha256').update(bytes).digest('hex')!=='7110e4fb7d5f1e36ca4cdb689514df43fcf9d7a166ccfdcbd5b62d7bbcd51cec')throw Error('Unexpected Sylvara GLB revision');
const io=new NodeIO(), doc=await io.readBinary(bytes);
const clips=new Map([['magic_idle',['idle',0]],['standard_run',['run',0]],['magic_1h_forward',['attack',.77]],['magic_heal',['cast',.94]],['magic_2h_blast',['nova',1.18]]]);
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
await doc.transform(prune(),weld(),simplify({simplifier:MeshoptSimplifier,ratio:.19,error:.015}),textureCompress({encoder:sharp,targetFormat:'jpeg',resize:[1024,1024],quality:90}),prune());
const dir=fileURLToPath(new URL('../../public/models/moonbloom/',import.meta.url));
await mkdir(dir,{recursive:true});
await io.write(dir+'sylvara.glb',doc);
console.log('triangles',doc.getRoot().listMeshes().flatMap(m=>m.listPrimitives()).reduce((n,p)=>n+p.getIndices().getCount()/3,0));
