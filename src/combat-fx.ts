import * as THREE from 'three';
import {spellShapes} from './spell-shapes';
import type { Effect, Hero, Key } from './contracts';

const TAU = Math.PI * 2;
const LIMIT = 32;
const BASIC_ATTACK_LIMIT = 10;
const TEAM_COLOR = [0x56dcff, 0xff7690] as const;
const LEGACY_ABILITIES: Partial<Record<string, Key>> = { shot: 'q', burst: 'w', heal: 'e', ultimate: 'r' };
const PALETTE: Record<Hero, { color: number; highlight: number; shadow: number }> = {
  sun:{color:0xffdb54,highlight:0xffffda,shadow:0x845114},
  bull:{color:0xff6524,highlight:0xffd496,shadow:0x561828},
  spark:{color:0xff3fb7,highlight:0xffdeec,shadow:0x430f4d},
  oak:{color:0x89da54,highlight:0xe3ffa1,shadow:0x10431f},
  lynx:{color:0x38ffcd,highlight:0xccfff0,shadow:0x0a4041},
  ember:{color:0xff971d,highlight:0xffe1ae,shadow:0x63210a},
  frost: { color: 0x66afff, highlight: 0xe8fcff, shadow: 0x21165e },
  ranger: { color: 0x3cf5cc, highlight: 0xfff2b8, shadow: 0x062e39 },
  bloom: { color: 0xe98aff, highlight: 0xfff2dc, shadow: 0x531862 },
  guardian: { color: 0xffb950, highlight: 0xfff0be, shadow: 0x5c270c },
};

function material(color: number, additive=false) {
  const mat=new THREE.MeshBasicMaterial({
    color, vertexColors:true, transparent:true, opacity:0, depthWrite:false, toneMapped:false,
    side:THREE.DoubleSide, blending:additive?THREE.AdditiveBlending:THREE.NormalBlending,
  });
  mat.forceSinglePass=true;
  return mat;
}

function createMaterials(hero: Hero, team: number) {
  const palette = PALETTE[hero];
  return {
    team: material(TEAM_COLOR[team === 0 ? 0 : 1]),
    color: material(palette.color,true),
    highlight: material(palette.highlight,true),
    shadow: material(palette.shadow),
    facets: material(0xffffff),
  };
}

type Geometries = ReturnType<typeof spellShapes>;
type Materials = ReturnType<typeof createMaterials>;
type Animate = (progress: number) => void;

interface EffectView {
  root: THREE.Group;
  materials: Materials;
  duration: number;
  age: number;
  animate: Animate;
}

function mesh(root: THREE.Group, geometry: THREE.BufferGeometry, mat: THREE.MeshBasicMaterial) {
  const part = new THREE.Mesh(geometry, mat);
  part.renderOrder = mat.blending === THREE.AdditiveBlending ? 6 : 5;
  root.add(part);
  return part;
}

function ground(
  root: THREE.Group, geometry: THREE.BufferGeometry, mat: THREE.MeshBasicMaterial,
  size: number, elevation: number, angle = 0,
) {
  const part = mesh(root, geometry, mat);
  part.rotation.set(-Math.PI / 2, 0, angle, 'XYZ');
  part.position.y = elevation;
  part.scale.set(size, size, 1);
  return part;
}

function unitProgress(value: number): number {
  return THREE.MathUtils.clamp(value, 0, 1);
}

function easeOut(value: number): number {
  return 1 - Math.pow(1 - unitProgress(value), 3);
}

function fadeAfter(progress: number, start: number): number {
  return 1 - unitProgress((progress - start) / (1 - start));
}

// A quick directional glint for a normal attack. Keep lane chip hits particularly small.
function attack(root:THREE.Group, geo:Geometries, mats:Materials, effect:Effect):Animate {
  const {origin}=effect;
  const dx=(origin?.x??effect.x)-effect.x, dz=(origin?.z??effect.z)-effect.z;
  const span=Math.hypot(dx,dz);
  const reach=effect.minionAttack?Math.min(span,.95):Math.min(span,7);
  const spark=ground(root,geo.bloom,mats.highlight,1,.8);
  const cut=mesh(root,geo.streak,mats.team);
  if(effect.hero==='bloom'){
    const h=1.25;
    cut.material=mats.color;
    cut.position.y=h;
    cut.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(dx,.7,dz).normalize());
    spark.position.y=h;
    return t=>{
      const fade=1-t;
      mats.color.opacity=fade;
      mats.highlight.opacity=fade;
      spark.scale.setScalar(.52+t*.7);
      cut.scale.set(.32*fade,Math.max(0,reach-1)*.5*fade,.32*fade);
    };
  }
  cut.position.y=.8;
  cut.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(dx,.22,dz).normalize());
  return t=>{
    const fade=1-t;
    mats.team.opacity=fade*(effect.minionAttack?.56:.84);
    mats.highlight.opacity=fade;
    spark.scale.setScalar((effect.minionAttack?.43:.76)*(.65+.35*fade));
    cut.scale.set(.23,reach*.5*fade,.23);
  };
}

function impact(root:THREE.Group, geo:Geometries, mats:Materials, effect:Effect, hero:Hero, radius:number):Animate {
  const slam=hero==='guardian'||hero==='bull'||hero==='ember';
  const ice=hero==='frost';
  const direction=effect.origin?Math.atan2(effect.z-effect.origin.z,effect.x-effect.origin.x):0;
  const crest=ground(root,geo.wave,slam?mats.team:mats.color,radius,.05);
  const flash=ground(root,geo.bloom,mats.highlight,1,slam?.24:1.02);
  const dust=mesh(root,geo.dust,mats.highlight);
  const shards=Array.from({length:slam?8:6},(_,i)=>{
    const a=slam?i*TAU/8:direction+(i-2.5)*.52;
    const part=mesh(root,ice?geo.prism:slam?geo.light:geo.streak,ice?mats.facets:mats.highlight);
    part.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),
      new THREE.Vector3(Math.cos(a),slam?.22:.35+(i%3)*.48,Math.sin(a)).normalize());
    return {part,x:Math.cos(a),z:Math.sin(a),length:.58+((i*5)%7)*.12};
  });
  return t=>{
    const fade=fadeAfter(t,.08), expand=easeOut(t*1.65);
    mats.highlight.opacity=fade;
    mats.facets.opacity=mats.color.opacity=.94*fade;
    mats.team.opacity=.84*fade;
    crest.scale.setScalar(radius*(slam?1:.28+1.14*expand));
    flash.scale.setScalar(radius*(.8+.68*expand)*fade);
    dust.scale.set(radius*expand,1.7*expand,radius*expand);
    dust.position.y=flash.position.y;
    for(const {part,x,z,length} of shards) {
      const distance=slam?radius*.67*expand:expand*length;
      part.position.set(x*distance,slam?.14:.48+Math.sin(t*Math.PI)*.78,z*distance);
      const width=(ice?.2:slam?.78:.31)*fade;
      part.scale.set(width,length*fade*(slam?.56:.71),width);
    }
  };
}

function telegraph(root:THREE.Group, geo:Geometries, mats:Materials, radius:number):Animate {
  const edge=ground(root,geo.edge,mats.team,radius,.062);
  edge.name='area-edge';
  const pool=ground(root,geo.wash,mats.team,radius,.014);
  pool.renderOrder=4;
  const countdown=ground(root,geo.currents,mats.highlight,radius,.05);
  countdown.name='warning-countdown';
  const center=ground(root,geo.bloom,mats.color,radius*.24,.025);
  return t=>{
    mats.team.opacity=.38+.23*t;
    mats.color.opacity=.6;
    mats.highlight.opacity=.52+.42*t;
    countdown.scale.setScalar(radius*(.9-.69*t));
    countdown.rotation.z=t*1.14;
    center.scale.setScalar(radius*(.14+.16*t));
  };
}

function area(root:THREE.Group, geo:Geometries, mats:Materials, hero:Hero, radius:number, ultimate:boolean):Animate {
  const ice=hero==='frost'||hero==='lynx', rain=hero==='ranger'||hero==='spark';
  const edge=ground(root,geo.edge,mats.team,radius,.062);
  edge.name='area-edge';
  const pool=ground(root,geo.wash,mats.shadow,radius,.012);
  pool.renderOrder=4;
  const swirl=ground(root,ice?geo.currents:geo.crescent,mats.color,radius*.84,.05);
  const flare=ground(root,geo.bloom,mats.color,radius,.038);
  const shock=ground(root,geo.wave,mats.highlight,radius*.6,.03);
  shock.name='area-shock';
  const motes=mesh(root,geo.dust,mats.highlight);
  const pattern=ultimate?ground(root,ice?geo.cracks:rain?geo.stars:geo.sun,mats.color,radius,.088):null;
  if(pattern)pattern.name='ultimate-'+hero;
  const core=ultimate?mesh(root,ice?geo.prism:rain?geo.streak:geo.light,ice?mats.facets:mats.highlight):null;
  const count=ultimate?10:ice?6:7;
  const pieces=Array.from({length:count},(_,i)=>{
    const angle=i*TAU/count+.27;
    const part=mesh(root,ice?geo.prism:rain?geo.streak:geo.light,ice?mats.facets:mats.highlight);
    part.name=hero+'-impact-piece';
    const reach=radius*(.44+.34*((i*5)%9)/8);
    part.rotation.order='YXZ';
    if(rain)part.rotation.z=.46;
    else part.rotation.set(ice?.31:.13,angle,ice?.13:0);
    return {part,x:Math.sin(angle)*reach,z:Math.cos(angle)*reach,weight:((i*3)%7)/7,delay:(i%3)*.065};
  });

  return t=>{
    const expand=easeOut(t*2.25), fade=fadeAfter(t,.22);
    mats.team.opacity=.82*fade;
    mats.shadow.opacity=.64*fade;
    mats.color.opacity=.88*fade;
    mats.highlight.opacity=fade;
    mats.facets.opacity=.95*fade;
    swirl.rotation.z=(rain?1:-1)*expand*1.35;
    swirl.scale.setScalar(radius*(.68+.19*expand));
    shock.scale.setScalar(radius*(.6+(ultimate?.39:.31)*expand));
    flare.scale.setScalar(radius*(1.05-.6*expand));
    motes.scale.set(radius*(.6+.4*expand),1+expand*2.5,radius*(.6+(ultimate?.39:.31)*expand));
    motes.position.y=.25+t*.6;
    if(pattern){
      pattern.scale.setScalar(radius*(.42+.58*expand));
      pattern.rotation.z=rain?expand*1.4:ice?0:expand*.24;
    }
    if(core){
      const width=ice?.84:rain?1.05:1.75;
      core.scale.set(width*fade,(ice?2.1:3.6)*fade,width*fade);
      core.rotation.y=t*2;
      if(rain)core.rotation.z=.46;
    }
    for(const {part,x,z,weight,delay} of pieces){
      const local=unitProgress((t-delay)/(1-delay));
      const height=fadeAfter(local,.26);
      const strength=ultimate?1.24:1;
      if(ice) {
        const reach=ultimate?.44+.56*expand:1;
        const rise=1+.28*Math.sin(Math.PI*unitProgress(local*3));
        part.position.set(x*reach,.04,z*reach);
        part.scale.set(.42*height,(1.2+.4*weight)*rise*height*strength,.37*height);
      } else if(rain) {
        // Follow the same diagonal into each contact. The light contracts to its tip.
        const drop=(.25+weight*2.9)*(1-easeOut(local*2.6));
        part.position.set(x-drop*.495,.08+drop,z);
        part.scale.set(.48*height,(1.12+weight)*strength*height,.48*height);
      } else {
        const rise=.88+easeOut(local*4)*.66+weight*.84;
        part.position.set(x,.03,z);
        part.scale.set(.98*height,rise*height*strength,.98*height);
      }
    }
  };
}

function utility(root:THREE.Group, geo:Geometries, mats:Materials, effect:Effect, hero:Hero, radius:number):Animate {
  const heal=effect.kind==='heal'&&!['ranger','frost'].includes(hero)||hero==='guardian'||(hero==='bloom'&&effect.kind==='heal');
  const rim=ground(root,heal?geo.edge:geo.wave,mats.team,radius,.04);
  const spiral=ground(root,geo.currents,mats.color,radius,.06);
  const dust=mesh(root,heal?geo.healing:geo.dust,mats.highlight);
  const dx=(effect.origin?.x??effect.x)-effect.x, dz=(effect.origin?.z??effect.z)-effect.z;
  const travel=Math.hypot(dx,dz);
  const echoes:THREE.Mesh[]=[];
  const wake=!heal&&travel>.35?mesh(root,geo.wake,mats.color):null;
  if(wake){
    wake.rotation.y=Math.atan2(dx,dz);
    if(hero==='frost')for(let i=1;i<=3;i++) {
      const echo=mesh(root,geo.prism,mats.facets);
      echo.position.set(dx*i/4,0,dz*i/4);
      echo.rotation.set(-.52,wake.rotation.y,.24,'YXZ');
      echoes.push(echo);
    }
    ground(root,geo.bloom,mats.highlight,1.44,.09).position.set(dx,.09,dz);
  }
  if(heal){
    mats.color.color.setHex(0x5dffaf);
    ground(root,geo.wash,mats.color,radius,.02);
  }
  return t=>{
    const expand=easeOut(t),fade=fadeAfter(t,.13);
    mats.team.opacity=.66*fade;
    mats.color.opacity=(heal?.54:.86)*fade;
    mats.highlight.opacity=fade;
    if(!heal)rim.scale.setScalar(radius*(.4+.6*expand));
    spiral.rotation.z=expand*1.5;
    spiral.scale.setScalar(radius*(.6+.26*expand));
    dust.position.y=.28+expand*1.36;
    dust.scale.set(radius*.86,1.7,radius*.86);
    if(wake)wake.scale.set(1-.68*expand,.92,travel);
    mats.facets.opacity=.86*fade;
    echoes.forEach((echo,i)=>{
      const size=(1-i*.2)*fade;
      echo.scale.set(.19*size,.6*size,.16*size);
    });
  };
}

export class CombatFx {
  private readonly geometries = spellShapes();
  private readonly views = new Map<Effect, EffectView>();
  private readonly active = new Set<Effect>();

  constructor(private scene: THREE.Scene) {}

  update(effects: readonly Effect[], dt: number, playerId?: number): void {
    this.active.clear();
    // Keep player spell feedback and ground warnings visible in crowded fights.
    for (let index = effects.length - 1; index >= 0 && this.active.size < LIMIT; index--) {
      const effect = effects[index];
      const playerAbility = playerId !== undefined && playerId === effect.sourceId && effect.ability !== undefined;
      if (effect.life > 0 && (playerAbility || effect.kind === 'telegraph')) this.active.add(effect);
    }
    let attacks = 0;
    for (let index = effects.length - 1; index >= 0 && this.active.size < LIMIT; index--) {
      const effect = effects[index];
      if (effect.life <= 0 || this.active.has(effect) || (effect.kind === 'attack' && attacks++ >= BASIC_ATTACK_LIMIT)) continue;
      this.active.add(effect);
    }
    for (const [effect, view] of this.views) {
      if (!this.active.has(effect)) this.remove(effect, view);
    }
    for (const effect of this.active) {
      const previous = this.views.get(effect);
      const view = previous ?? this.create(effect);
      if (previous) {
        // Interpolate between fixed simulation ticks with at most one tick of prediction.
        const age = Math.max(0, view.duration - effect.life);
        view.age = Math.min(age + .05, Math.max(age, view.age + Math.max(0, dt)));
      }
      view.animate(unitProgress(view.age / view.duration));
      // Stacked additive flashes quickly wash out the ground. Preserve the player's
      // cast and every team edge, dim only overlapping, secondary area interiors.
      if (effect.radius < 3 || effect.sourceId === playerId || effect.kind === 'telegraph') continue;
      let overlaps = 0;
      for (const other of this.active) {
        if(other === effect || other.radius < 3 || other.kind === 'telegraph') continue;
        const separation = (other.x-effect.x)**2 + (other.z-effect.z)**2;
        if(separation < ((other.radius+effect.radius)*.58)**2) overlaps++;
      }
      const intensity = 1/(1+.55*overlaps);
      view.materials.color.opacity *= intensity;
      view.materials.highlight.opacity *= intensity;
      view.materials.facets.opacity *= Math.sqrt(intensity);
    }
  }

  private create(effect: Effect): EffectView {
    const root = new THREE.Group();
    if(effect.kind==='telegraph')root.renderOrder=12;
    root.position.set(effect.x, .16, effect.z);
    const hero = effect.hero ?? (effect.kind === 'heal' ? 'guardian' : 'frost');
    const mats = createMaterials(hero, effect.team);
    const radius = Math.max(.3, effect.radius);
    const ability = effect.ability ?? LEGACY_ABILITIES[effect.kind];
    root.name = `${hero}-${ability ?? 'attack'}-${effect.kind}`;
    let animate: Animate;
    if (effect.kind === 'telegraph') {
      animate = telegraph(root, this.geometries, mats, radius);
    } else if(effect.kind==='heal'&&(hero==='sun'||hero==='oak')){
      animate=utility(root,this.geometries,mats,effect,hero,radius);
    } else if(hero==='bloom'&&ability==='w'){
      animate=utility(root,this.geometries,mats,effect,hero,radius);
    } else if(hero==='bloom'&&ability==='q'){
      animate=area(root,this.geometries,mats,hero,radius,false);
    } else switch (ability) {
      case 'q': animate = impact(root, this.geometries, mats, effect, hero, radius); break;
      case 'e': animate = utility(root, this.geometries, mats, effect, hero, radius); break;
      case 'w':
      case 'r': animate = area(root, this.geometries, mats, hero, radius, ability === 'r'); break;
      default: animate = attack(root, this.geometries, mats, effect); break;
    }
    this.scene.add(root);
    const view={ root, materials: mats, duration: effect.life, age: 0, animate };
    this.views.set(effect,view);
    return view;
  }

  private remove(effect: Effect, view: EffectView): void {
    this.scene.remove(view.root);
    for (const mat of Object.values(view.materials)) mat.dispose();
    this.views.delete(effect);
  }

  clear(): void {
    for (const [effect, view] of this.views) this.remove(effect, view);
    this.active.clear();
  }

  dispose(): void {
    this.clear();
    for (const geometry of Object.values(this.geometries)) geometry.dispose();
  }
}
