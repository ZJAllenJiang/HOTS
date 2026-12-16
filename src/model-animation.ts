import * as THREE from 'three';
import {clampGaitRate} from './locomotion';

export type Motion='idle'|'run'|'attack'|'cast';
/** Locomotion loops; combat clips play once per accepted simulation action. */
export class ModelAnimation {
  private mixer:THREE.AnimationMixer;
  private current?:THREE.AnimationAction;
  private oneShot=false;
  private actionAge=0;
  private legs?:ModelAnimation;
  constructor(private root:THREE.Object3D,private clips:Partial<Record<Motion,THREE.AnimationClip>>,splitRanger=false) {
    // Separate only the known rig. Never mutate shared or user-supplied clips.
    if(splitRanger){
      const part=(clip:THREE.AnimationClip|undefined,lower:boolean)=>{
        if(!clip)return;
        const tracks=clip.tracks.filter(track=>/^(hips|thigh|shin|foot)[_. ]/i.test(track.name)===lower);
        if(tracks.length)return new THREE.AnimationClip(clip.name,clip.duration,tracks);
      };
      const idle=part(clips.idle,true),run=part(clips.run,true);
      if(idle&&run){
        this.legs=new ModelAnimation(root,{idle,run});
        this.clips={idle:part(clips.idle,false),run:part(clips.run,false),
          attack:part(clips.attack,false),cast:part(clips.cast,false)};
      }
    }
    this.mixer=new THREE.AnimationMixer(root);
    this.mixer.addEventListener('finished',event=>{
      if(event.action===this.current)this.oneShot=false;
    });
  }
  private switchTo(clip:THREE.AnimationClip,once:boolean) {
    const next=this.mixer.clipAction(clip);
    next.reset().setEffectiveWeight(1).setEffectiveTimeScale(1);
    next.setLoop(once?THREE.LoopOnce:THREE.LoopRepeat,once?1:Infinity);
    next.clampWhenFinished=once;
    // Preserve authored clip timing; locomotion can interrupt the recovery.
    this.actionAge=0;
    if(this.current&&next!==this.current)next.crossFadeFrom(this.current,once&&this.legs ? .065 : .12);
    next.play();this.current=next;this.oneShot=once;
  }
  play(motion:'attack'|'cast',override?:THREE.AnimationClip) {
    const clip=override??this.clips[motion]??(motion==='cast'?this.clips.attack:undefined);
    if(clip)this.switchTo(clip,true);
  }
  update(motion:'idle'|'run',dt:number,rate=1) {
    // Allow a fresh model to show its initial pose without advancing the mixer.
    if(dt<=0&&this.current)return;
    const frame=Math.max(0,dt);
    this.legs?.update(motion,dt,rate);
    this.actionAge+=frame;
    if(this.oneShot&&motion==='run'&&this.actionAge>=(this.legs ? .26 : .12))this.oneShot=false;
    if(!this.oneShot){
      const run=motion==='run'?this.clips.run:undefined;
      const clip=run??this.clips.idle;
      if(clip){
        if(this.current?.getClip()!==clip||!this.current.isRunning())this.switchTo(clip,false);
        this.current?.setEffectiveTimeScale(run?clampGaitRate(rate):1);
      }
    }
    this.mixer.update(frame);
  }
  dispose(){this.legs?.dispose();this.mixer.stopAllAction();this.mixer.uncacheRoot(this.root);}
}
