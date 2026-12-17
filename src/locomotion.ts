import {FIXED_DT,FROST_AREA_RULES,isProjectileCast} from './sim';
import {PROJECTILE_RULES} from './projectiles';
import type {Hero,VisualAction} from './contracts';

// Projectiles and telegraphs use the simulation clock. Instant actions get
// the first 100 ms of their animation, independent of display refresh rate.
export function releaseFacing(hero:Hero, action:VisualAction, simAge:number, animationAge:number) {
  if(action.facing === undefined) return;
  if(action.ability && isProjectileCast(hero,action.ability))
    return simAge <= PROJECTILE_RULES.windupTicks * FIXED_DT + 1e-8 ? action.facing : undefined;
  if(hero==='frost' && action.ability==='w')
    return simAge <= FROST_AREA_RULES.telegraphSeconds + 1e-8 ? action.facing : undefined;
  // Do not replay a stale turn after a long stall or an asynchronous model swap.
  return animationAge < .1 - 1e-8 && simAge < .2 - 1e-8 ? action.facing : undefined;
}


/** Bridge 20 Hz simulation samples to continuous render-frame locomotion. */
export class Locomotion {
  private lastMovedAt=-Infinity;
  private sampleTime?:number;
  private stepX=0;
  private stepZ=0;
  constructor(private x:number,private z:number){}
  reset(x:number,z:number){
    this.x=x;this.z=z;
    this.sampleTime=undefined;
    this.stepX=this.stepZ=0;
    this.lastMovedAt=-Infinity;
  }
  sample(x:number,z:number,time:number){
    const dx=x-this.x,dz=z-this.z;
    const displaced=Math.hypot(dx,dz)>.0001;
    if(time!==this.sampleTime){
      const ticks=Math.max(1,Math.round((time-(this.sampleTime??time))/FIXED_DT));
      this.stepX=dx/ticks;this.stepZ=dz/ticks;
      this.sampleTime=time;
    }
    if(displaced)this.lastMovedAt=time;
    this.x=x;this.z=z;
    return {moving:time-this.lastMovedAt<.06,displaced,dx,dz};
  }
  // Bound ground-order prediction to a single tick. Hit tests stay in the sim.
  visualPosition(fraction:number,dest?:{x:number;z:number}|null,speed=0){
    const alpha=Math.min(1,Math.max(0,fraction));
    if(dest){
      const dx=dest.x-this.x,dz=dest.z-this.z;
      const distance=Math.hypot(dx,dz);
      const scale=distance>0?Math.min(1,speed*FIXED_DT*alpha/distance):0;
      return {x:this.x+dx*scale,z:this.z+dz*scale};
    }
    return {x:this.x-this.stepX*(1-alpha),z:this.z-this.stepZ*(1-alpha)};
  }
}
export const smoothing=(rate:number,dt:number)=>1-Math.exp(-rate*Math.max(0,dt));

export const clampGaitRate=(rate:number)=>Number.isNaN(rate)?1:Math.min(1.6,Math.max(.4,rate));

/** Convert on-screen world units per second to a walk-cycle playback rate. */
export const gaitRate=(speed:number,referenceSpeed=5.6)=>
  clampGaitRate(speed/(Number.isFinite(referenceSpeed)&&referenceSpeed>0?referenceSpeed:5.6));
