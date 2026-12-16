export const BUILD_LABEL='GRAYHARBOR 04.1';
export type Quality = 'low' | 'balanced' | 'high';
export type ControlMode = 'mouse' | 'trackpad';
export interface Settings {quality:Quality;controls:ControlMode}
export const QUALITY = {
  low: {pixelRatio:1,shadows:false,shadowSize:512},
  balanced: {pixelRatio:1.5,shadows:true,shadowSize:1024},
  high: {pixelRatio:2,shadows:true,shadowSize:2048},
} as const;
export function readSettings():Settings {
  try {
    const data=JSON.parse(localStorage.getItem('hots-desktop-settings')??'{}');
    return {quality:['low','balanced','high'].includes(data.quality)?data.quality:'balanced',
      controls:data.controls==='trackpad'?'trackpad':'mouse'};
  } catch {return {quality:'balanced',controls:'mouse'};}
}
export function saveSettings(settings:Settings){try{localStorage.setItem('hots-desktop-settings',JSON.stringify(settings));}catch{/* Private browsing can reject storage. */}}
export function wheelPixels(delta:number,mode:number){return Math.max(-100,Math.min(100,delta*(mode===1?16:mode===2?400:1)));}
export function isMoveClick(button:number,ctrlKey:boolean,pointerType:string,mode:ControlMode){
  return button===2||(button===0&&(ctrlKey||pointerType==='touch'||mode==='trackpad'));
}

// Only balanced mode can change resolution. Each sample covers at least a
// second of active play. A single stall or pause cannot trigger a downgrade.
export class FrameBudget {
  level=0;
  private slow=0;
  private fast=0;
  reset(level=0){this.level=level;this.slow=this.fast=0;}
  sample(fps:number){
    if(!Number.isFinite(fps)||fps<=0){this.reset(this.level);return false;}
    this.slow=fps<(this.level===0?32:22)?this.slow+1:0;
    this.fast=fps>=55?this.fast+1:0;
    if(this.slow>=2&&this.level<2){this.reset(this.level+1);return true;}
    if(this.fast>=10&&this.level>0){this.reset(this.level-1);return true;}
    return false;
  }
}
export function graphicsPreset(quality:Quality,level=0){
  if(quality!=='balanced'||level===0)return QUALITY[quality];
  return level===1?QUALITY.low:{...QUALITY.low,pixelRatio:.75};
}
