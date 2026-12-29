import {expect,it} from 'vitest';
import * as THREE from 'three';
import {ModelAnimation} from '../src/model-animation';
function makeRig(){
 const root=new THREE.Group();const bone=new THREE.Object3D();bone.name='bone';root.add(bone);
 return {root,bone};
}
const clip=(name:string,end:number,start=0)=>new THREE.AnimationClip(name,.5,[new THREE.NumberKeyframeTrack('bone.position[y]',[0,.5],[start,end])]);
function setup(){
 const {root,bone}=makeRig();
 const animation=new ModelAnimation(root,{idle:clip('idle',0),run:clip('run',1),attack:clip('attack',10),cast:clip('cast',20)});
 return {bone,animation};
}
it('evaluates the first idle pose at full weight on a zero-time update',()=>{
 const {root,bone}=makeRig();
 const animation=new ModelAnimation(root,{idle:clip('idle',6,3)});
 animation.update('idle',0);
 expect(bone.position.y).toBeCloseTo(3);
 animation.update('run',0,1.6);
 expect(bone.position.y).toBeCloseTo(3);
 animation.update('run',.1,1.6);
 expect(bone.position.y).toBeCloseTo(3.6);
 animation.dispose();
});
it('adjusts and clamps the run playback rate without restarting the clip',()=>{
 const {bone,animation}=setup();
 animation.update('run',.05,3);
 expect(bone.position.y).toBeCloseTo(.16);
 animation.update('run',.1,0);
 expect(bone.position.y).toBeCloseTo(.24);
 animation.dispose();
});
it('uses authored timing on the first attack while movement is requested',()=>{
 const {bone,animation}=setup();
 animation.play('attack');
 animation.update('run',.05,1.6);
 expect(bone.position.y).toBeCloseTo(1);
 animation.dispose();
});
it('plays one attack, freezes while paused, then returns to locomotion',()=>{
 const {bone,animation}=setup();animation.play('attack');animation.update('idle',.25);
 expect(bone.position.y).toBeCloseTo(5);
 animation.update('idle',0);expect(bone.position.y).toBeCloseTo(5);
 animation.update('idle',.3);animation.update('idle',.2);expect(bone.position.y).toBeCloseTo(0);
 animation.update('idle',1);expect(bone.position.y).toBeCloseTo(0);animation.dispose();
});
it('restarts the same clip on a new attack and uses a separate cast clip',()=>{
 const {bone,animation}=setup();animation.play('attack');animation.update('idle',.4);
 expect(bone.position.y).toBeCloseTo(8);animation.play('attack');animation.update('idle',.05);
 expect(bone.position.y).toBeCloseTo(1);animation.play('cast');animation.update('idle',.25);
 expect(bone.position.y).toBeCloseTo(10);animation.update('idle',.3);animation.update('run',.25);
 expect(bone.position.y).toBeCloseTo(.5);animation.dispose();
});
it('preserves authored duration and allows movement to interrupt a long cast',()=>{
 const {root,bone}=makeRig();
 const animation=new ModelAnimation(root,{
  cast:new THREE.AnimationClip('cast',2,[new THREE.NumberKeyframeTrack('bone.position[y]',[0,2],[0,20])]),
  run:new THREE.AnimationClip('run',1,[new THREE.NumberKeyframeTrack('bone.position[y]',[0,1],[0,1])])
 });
 animation.play('cast');animation.update('idle',.5);expect(bone.position.y).toBeCloseTo(5);
 animation.update('run',.2);expect(bone.position.y).toBeCloseTo(.2);animation.dispose();
});
it('keeps the stride in phase through an upper body action and pause',()=>{
 const root=new THREE.Group(),hips=new THREE.Group(),aim=new THREE.Group();
 hips.name='hips';aim.name='aim';root.add(hips,aim);
 const rigClip=(name:string,leg:number,arm:number)=>new THREE.AnimationClip(name,1,[
  new THREE.NumberKeyframeTrack('hips.position[y]',[0,1],[0,leg]),
  new THREE.NumberKeyframeTrack('aim.position[y]',[0,1],[0,arm])
 ]);
 const clips={idle:rigClip('idle',0,0),run:rigClip('run',1,0),cast:rigClip('cast',100,10)};
 const animation=new ModelAnimation(root,clips,true);
 animation.update('run',.2);animation.play('cast');
 animation.update('run',.1);animation.update('run',0);animation.update('run',.1);
 expect(hips.position.y).toBeCloseTo(.4);expect(aim.position.y).toBeCloseTo(2);
 animation.update('run',.15);
 expect(hips.position.y).toBeCloseTo(.55);expect(aim.position.y).toBeCloseTo(0);
 expect(clips.cast.tracks).toHaveLength(2);
 animation.dispose();
});

it('keeps planted hip rotation and lets running legs continue under a Moonbloom cast',()=>{
  const root=new THREE.Group(),hips=new THREE.Group(),arm=new THREE.Group();
  hips.name='mixamorigHips';arm.name='mixamorigRightArm';root.add(hips,arm);
  const make=(name:string,hip:number,hand:number)=>new THREE.AnimationClip(name,1,[
    new THREE.NumberKeyframeTrack('mixamorigHips.rotation[y]',[0,1],[0,hip]),
    new THREE.NumberKeyframeTrack('mixamorigRightArm.rotation[y]',[0,1],[0,hand])
  ]);
  const anim=new ModelAnimation(root,{idle:make('idle',0,0),run:make('run',1,0)},'bloom');
  const cast=make('nova',2,3);
  anim.update('idle',0);anim.play('cast',cast);anim.update('idle',.2);
  expect(hips.rotation.y).toBeCloseTo(.4);
  anim.update('run',.2);anim.update('run',.15);
  expect(hips.rotation.y).toBeCloseTo(.35);
  expect(arm.rotation.y).toBeCloseTo(1.65);
  anim.play('cast',cast);anim.update('run',.2);
  expect(hips.rotation.y).toBeCloseTo(.55);
  expect(arm.rotation.y).toBeCloseTo(.6);
  anim.dispose();
});
