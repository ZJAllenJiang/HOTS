import {ACESFilmicToneMapping,WebGLRenderer} from 'three';
import type {Hero,Unit} from './contracts';
import type {HeroModels} from './model-assets';
import {HeroShowcase} from './hero-showcase';

// Separate tiny render surface keeps the main camera and shadow passes untouched.
export class BattlePortrait{
  private stage=new HeroShowcase();
  private renderer?:WebGLRenderer;
  private last=-Infinity;
  private sequence?:number;
  private disabled=false;
  invalidate(hero:Hero){this.stage.invalidate(hero);this.last=-Infinity;}
  update(models:HeroModels,unit:Unit,time:number,reduced:boolean){
    if(this.disabled)return;
    const host=document.getElementById('hud-portrait');
    if(!host)return;
    host.classList.toggle('is-dead',!unit.alive);
    if(!this.renderer){
      try{
        this.renderer=new WebGLRenderer({alpha:true,antialias:true});
        this.renderer.setSize(160,176,false);
        this.renderer.toneMapping=ACESFilmicToneMapping;
        this.renderer.toneMappingExposure=1.3;
        this.stage.resize(160,176);
      }catch{this.disabled=true;return;}
    }
    const canvas=this.renderer.domElement;
    if(canvas.parentElement!==host||time<this.last){
      this.stage.clear();this.last=-Infinity;this.sequence=undefined;
      host.prepend(canvas);
    }
    if(this.last>=0&&(!unit.alive||reduced||time-this.last<.06))return;
    if(!this.stage.select(unit.hero,models))return;
    const action=unit.visualAction;
    if(action&&this.sequence!==action.sequence&&!reduced){
      this.sequence=action.sequence;
      this.stage.react(action.kind,action.ability);
    }
    this.stage.update(Math.min(.12,time-this.last),reduced,{close:true});
    this.renderer.render(this.stage.scene,this.stage.camera);
    this.last=time;
  }
  dispose(){this.stage.dispose();this.renderer?.dispose();this.renderer?.domElement.remove();}
}
