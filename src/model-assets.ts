import * as THREE from 'three';
import {GLTFLoader,type GLTF} from 'three/addons/loaders/GLTFLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import type {Hero,Key} from './contracts';
import {inspectGLB} from './model-validation';
import {ModelAnimation,type Motion} from './model-animation';
import {createPrismWardenArt} from './prism-warden';
import {createRangerArt} from './ranger-art';
import {createGuardianArt} from './guardian-art';
import {equip} from './hero-gear';
import {lineup,moonbloom,PATHFINDER_ART} from './pathfinder-art';

export type {Motion} from './model-animation';
interface Template {gltf:GLTF;clips:Partial<Record<Motion,THREE.AnimationClip>>;height:number;bundledRanger:boolean;roster:boolean}
export interface ModelInstance {fall?(age:number):boolean;root:THREE.Group;projectileAnchor?:THREE.Object3D;update(motion:'idle'|'run',dt:number,rate?:number):void;play(motion:'attack'|'cast',ability?:Key):void;dispose():void}
// Standalone builds embed GLBs. Avoid routing each multi-megabyte data URL
// through the browser's networking process and its URL parser.
async function readModel(url:string){
  if(url.startsWith('data:model/gltf-binary;base64,')){
    const encoded=url.slice(url.indexOf(',')+1);
    const bytes=new Uint8Array(Math.floor(encoded.length*3/4)-(encoded.endsWith('==')?2:encoded.endsWith('=')?1:0));
    for(let i=0;i<encoded.length;i+=65536){
      const block=atob(encoded.slice(i,i+65536));
      for(let j=0;j<block.length;j++)bytes[i*3/4+j]=block.charCodeAt(j);
    }
    return bytes.buffer;
  }
  const result=await fetch(url);
  if(!result.ok)throw Error('Hero model unavailable');
  return result.arrayBuffer();
}
export class HeroModels {
  private templates=new Map<Hero,Template>();
  private generations=new Map<Hero,number>();
  private dead=false;
  constructor(private changed:(hero:Hero)=>void){}
  private readonly originals: Record<'guardian'|'ranger'|'frost',{instantiate():ModelInstance;dispose():void}>= {
    frost:createPrismWardenArt(),ranger:createRangerArt(),guardian:createGuardianArt(),
  };
  async loadBloom(){
    if(!moonbloom||this.dead||this.generations.has('bloom'))return;
    const data=await readModel(moonbloom.model);
    if(!this.dead&&!this.generations.has('bloom'))await this.import('bloom',data);
  }
  async loadRoster(hero:Exclude<Hero,'bloom'>){
    const asset=lineup[hero];
    if(!asset)return hero==='ranger'?this.loadRanger():false;
    const data=await readModel(asset.model);
    if(this.dead||this.generations.has(hero))return false;
    await this.import(hero,data,hero==='ranger',true);
    return true;
  }
  async loadRanger() {
    if (this.dead || this.generations.has('ranger')) return false;
    const response = await fetch(PATHFINDER_ART.model);
    if (!response.ok) throw new Error('Unable to read the bundled Grayharbor Pathfinder asset.');
    const data = await response.arrayBuffer();
    if (this.dead || this.generations.has('ranger')) return false;
    await this.import('ranger',data,true);
    return true;
  }
  async import(hero:Hero,data:ArrayBuffer,bundledRanger=false,roster=false){
    const report=inspectGLB(data);
    const generation=(this.generations.get(hero)??0)+1;this.generations.set(hero,generation);
    const gltf=await new GLTFLoader().parseAsync(data,'');
    if(this.dead||generation!==this.generations.get(hero)){disposeGLTF(gltf);throw new Error('模型载入已取消。');}
    const box=new THREE.Box3().setFromObject(gltf.scene);
    const size=box.getSize(new THREE.Vector3());
    if(!Number.isFinite(size.y)||size.y<=0){disposeGLTF(gltf);throw new Error('模型没有可显示的网格。');}
    const clips:Template['clips']={};
    for(const [motion,pattern] of Object.entries({idle:/stand|idle/i,run:/walk|run/i,attack:/attack/i,cast:/spell(?!.*channel)|cast/i})){
      const clip=gltf.animations.find(c=>pattern.test(c.name));if(clip)clips[motion as Motion]=clip;
    }
    const previous=this.templates.get(hero);
    this.templates.set(hero,{gltf,clips,height:roster?(hero==='guardian'?3.28:hero==='bull'||hero==='oak'?3.53:hero==='spark'?2.56:hero==='lynx'?2.86:3.05):hero==='guardian'?2.3:2.6,bundledRanger,roster});
    // Remove old instances before releasing the shared geometry and textures.
    this.changed(hero);if(previous)disposeGLTF(previous.gltf);
    const missing=(['idle','run','attack'] as Motion[]).filter(key=>!clips[key]);
    return `已导入：${report.meshes} 个网格，${report.animations} 段动作，${report.images} 张贴图。${missing.length?'缺少动作：'+missing.join(' / ')+'，尚未通过验收。':'基础动作齐全；外观、特效及性能仍需人工验收。'}`;
  }
  instantiate(hero:Hero):ModelInstance|null {
    if(this.dead)return null;
    const t=this.templates.get(hero);if(!t)return hero==='guardian'||hero==='frost'||hero==='ranger'?this.originals[hero].instantiate():null;
    const scene=clone(t.gltf.scene);
    // Measure the actual idle pose, not the unanimated bind pose.
    const pose=new THREE.AnimationMixer(scene);
    if(t.clips.idle){pose.clipAction(t.clips.idle).play();pose.update(0);}
    scene.updateMatrixWorld(true);
    scene.traverse(o=>{if(o instanceof THREE.SkinnedMesh)o.computeBoundingBox();});
    const box=new THREE.Box3().setFromObject(scene);
    pose.stopAllAction();pose.uncacheRoot(scene);
    const scale=t.height/(box.max.y-box.min.y);
    const root=new THREE.Group(),grounded=new THREE.Group();
    root.add(grounded);grounded.add(scene);grounded.position.y=-box.min.y;root.scale.setScalar(scale);
    // Preserve the authored X/Z pivot: a staff or cape must not shift the actor's center.
    scene.traverse(o=>{if(o instanceof THREE.Mesh){o.castShadow=true;o.receiveShadow=true;}});
    const gear=t.roster?equip(hero,scene):undefined;
    const bloom=(hero==='bloom'||t.roster)&&!!scene.getObjectByName('mixamorigHips');
    const animation=new ModelAnimation(scene,t.clips,bloom?'bloom':t.bundledRanger);
    // Keep the hand thrust near 250 ms. Only retime per-instance copies.
    const gesture=(name:string,seconds:number)=>{
      const clip=t.gltf.animations.find(c=>c.name===name)?.clone();
      if(clip&&clip.duration>0){
        const factor=seconds/clip.duration;
        clip.tracks.forEach(track=>track.scale(factor));
        clip.resetDuration();
      }
      return clip;
    };
    const gestures=t.roster?{attack:gesture('attack',.65),q:gesture('attack',.56),w:gesture('cast',.75),e:gesture('cast',.62),r:gesture('nova',1.02)}:bloom?{attack:gesture('attack',.60),q:gesture('attack',.46),
      w:gesture('cast',.72),e:gesture('cast',.5),r:gesture('nova',.93)}:undefined;
    const projectileAnchor=scene.getObjectByName('projectile_origin');
    const rollPivot=new THREE.Group();
    if(t.bundledRanger){
      root.remove(grounded);root.add(rollPivot);rollPivot.add(grounded);
      rollPivot.position.y=1.03/scale;grounded.position.y-=rollPivot.position.y;
    }
    let rollAge=Infinity;
    const fallClip=t.gltf.animations.find(c=>c.name==='fall');
    let deathMixer:THREE.AnimationMixer|undefined;
    let previousAge=0;
    return {root,projectileAnchor,fall(age){
      if(!fallClip)return false;
      if(!deathMixer){
        rollPivot.rotation.x=0;rollPivot.scale.setScalar(1);
        deathMixer=new THREE.AnimationMixer(scene);
        const action=deathMixer.clipAction(fallClip);
        action.setLoop(THREE.LoopOnce,1);action.clampWhenFinished=true;
        action.reset().fadeIn(.10).play();
      }
      if(previousAge<fallClip.duration){
        deathMixer.update(Math.max(0,age-previousAge));
        previousAge=age;gear?.update(0);
      }
      return true;
    },update(motion,dt,rate){
      animation.update(motion,dt,t.roster&&(hero==='ranger'||hero==='spark')?(rate??1)*.78:rate);
      gear?.update(dt);
      if(t.bundledRanger){
        rollAge+=Math.max(0,dt);
        const phase=Math.min(1,rollAge/.32);
        rollPivot.rotation.x=phase===1?0:2*Math.PI*(phase*phase*(3-2*phase));
        rollPivot.scale.setScalar(1-.12*Math.sin(Math.PI*phase));
      }
    },play(motion,ability){
      if(t.bundledRanger&&ability==='e'){rollAge=0;return;}
      animation.play(motion,gestures?.[ability??'attack']);
    },
      dispose(){deathMixer?.stopAllAction();deathMixer?.uncacheRoot(scene);gear?.dispose();animation.dispose();scene.traverse(o=>{if(o instanceof THREE.SkinnedMesh)o.skeleton.dispose();});root.removeFromParent();}};
  }
  dispose(){this.dead=true;this.templates.forEach(t=>disposeGLTF(t.gltf));this.templates.clear();Object.values(this.originals).forEach(art=>art.dispose());}
}
function disposeGLTF(gltf:GLTF){
  const geometries=new Set<THREE.BufferGeometry>(),materials=new Set<THREE.Material>(),textures=new Set<THREE.Texture>();
  gltf.scene.traverse(o=>{if(o instanceof THREE.Mesh){geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material]){materials.add(m);Object.values(m).forEach(v=>{if(v instanceof THREE.Texture)textures.add(v);});}}});
  geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>{const image=t.source.data;if(typeof ImageBitmap!=='undefined'&&image instanceof ImageBitmap)image.close();t.dispose();});
}
