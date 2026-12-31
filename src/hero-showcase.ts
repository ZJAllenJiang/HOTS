import * as THREE from 'three';
import type {Hero} from './contracts';
import type {HeroModels, ModelInstance} from './model-assets';

/** Use the arena renderer for a separately lit, animated hero portrait. */
export class HeroShowcase {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(24, 1, .1, 40);
  private model: ModelInstance | null = null;
  private hero?: Hero;
  private elapsed = 0;
  private saluted=false;
  private readonly center = new THREE.Vector3();
  private height = 2.6;
  private width = 2.6;

  private readonly key = new THREE.DirectionalLight(0xffe1ba, 2.8);
  private readonly rim = new THREE.DirectionalLight(0x6abfff, 2.8);
  private readonly fill = new THREE.HemisphereLight(0xd8e9ff, 0x605568, 2);
  private readonly ground = new THREE.Mesh(new THREE.PlaneGeometry(2.18,1.42),new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:'varying vec2 st;void main(){float l=length((st-0.5)*2.0);float a=0.58*(1.0-smoothstep(0.08,1.0,l));gl_FragColor=vec4(0.014,0.014,0.029,a);}',
  }));
  constructor() {
    this.key.position.set(4, 6, 6);
    this.rim.position.set(-4, 2, -4);
    this.ground.rotation.x=-Math.PI/2;
    this.ground.position.y=.003;
    this.ground.visible=false;
    this.ground.renderOrder=-10;
    this.scene.add(this.key, this.rim, this.fill, this.ground);
  }

  select(hero: Hero, models: Pick<HeroModels, 'instantiate'>) {
    if (hero === this.hero) return this.model !== null;
    this.clear();
    this.hero = hero;
    this.model = models.instantiate(hero);
    if (!this.model) return false;
    this.model.update('idle', 0);
    this.scene.add(this.model.root);
    // Neutral light keeps the Pathfinder's teal cloth and warm lens distinct.
    const ranger=hero==='ranger';
    this.key.color.setHex(ranger?0xffeee8:0xffe1ba);
    this.key.intensity=ranger?2.25:2.8;
    this.key.position.set(ranger?-3:4,6,6);
    this.rim.color.setHex(ranger?0x9da9ff:0x6abfff);
    this.rim.intensity=ranger?2.05:2.8;
    this.fill.intensity=ranger?1.78:2;
    this.ground.visible=true;
    const bounds = new THREE.Box3().setFromObject(this.model.root);
    bounds.getCenter(this.center);
    const size = bounds.getSize(new THREE.Vector3());
    this.height = Math.max(size.y, 2.6);
    this.width = Math.max(size.x, size.z, 2.3);
    return true;
  }

  resize(width: number, height: number) {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  update(dt: number, reducedMotion: boolean, view?:import('./studio-controls').StudioView) {
    if (!reducedMotion) this.elapsed += dt;
    if(view?.intro===undefined)this.saluted=false;
    else if(!this.saluted&&!reducedMotion&&view.intro>=.32&&view.intro<.73){
      this.saluted=true;
      const pose=this.hero==='spark'||this.hero==='lynx'||this.hero==='guardian'?'w':this.hero==='bull'||this.hero==='ember'?'q':'r';
      this.model?.play('cast',pose);
    }
    this.model?.update('idle', reducedMotion ? 0 : dt);
    const t=view?.intro;
    const sweep=t===undefined||reducedMotion?1:1-Math.pow(1-Math.min(1,t*1.35),3);
    const azimuth = view?.yaw ?? (this.hero==='bloom'?-.42:this.hero==='ranger'||this.hero==='spark'?-.63:this.hero==='guardian'?-.36:this.hero==='ember'?-.18:this.hero==='oak'?-.26:.35 + (reducedMotion ? 0 : Math.sin(this.elapsed * .55) * .14));
    const close = view?.close;
    const span = close ? Math.max(this.height*.60, 1.14/this.camera.aspect)
                       : Math.max(this.height*1.15, this.width*1.14/this.camera.aspect);
    const x = close ? 0 : this.center.x, y = close ? this.height*.76 : this.center.y;
    const z = close ? 0 : this.center.z;
    const focus=t===undefined?1:.63+.47*sweep;
    const radius = span*focus / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
    const angle=azimuth+(1-sweep)*(azimuth>0?.69:-.69);
    const elevation=y+(1-sweep)*this.height*.19;
    this.camera.position.set(x+Math.sin(angle)*radius,
      elevation+radius*(t!==undefined?-.065:close?.045:.06),z+Math.cos(angle)*radius);
    this.camera.lookAt(x,elevation,z);
    return azimuth;
  }

  react(action:'attack'|'cast',key?:import('./contracts').Key){
    this.model?.play(action,key);
  }

  invalidate(hero: Hero) {
    if (hero === this.hero) this.clear();
  }

  clear() {
    this.model?.dispose();
    this.model = null;
    this.hero = undefined;
    this.elapsed = 0;this.saluted=false;
    this.ground.visible=false;
  }

  dispose(){
    this.clear();
    this.ground.geometry.dispose();
    this.ground.material.dispose();
  }
}
