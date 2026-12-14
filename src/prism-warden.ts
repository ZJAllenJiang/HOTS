import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import type {ModelInstance} from './model-assets';
import type {Key} from './contracts';
import {PROJECTILE_RULES} from './projectiles';
import {FROST_AREA_RULES} from './sim';

/** Original cold-weather arcanist. Rigid wardrobe pieces are baked once per joint. */
export function createPrismWardenArt() {
  const colors = {
    coat: 0x355a99, fold: 0x19274f, lining: 0x6ba6d4, ivory: 0xdbeaf0,
    dark: 0x101931, leather: 0x35314b, ice: 0x84fbff,
    gold: 0xedbc70, steel: 0x89adcd, crystal: 0x73e8ff,
  };
  const cloth = new THREE.MeshStandardMaterial({vertexColors: true, roughness: .86, metalness: .03, side: THREE.DoubleSide});
  const metal = new THREE.MeshStandardMaterial({vertexColors: true, roughness: .39, metalness: .58});
  const crystal = new THREE.MeshStandardMaterial({color: colors.crystal, emissive: 0x48bcb6, emissiveIntensity: .75, roughness: .24, metalness: .18});
  const sphere = new THREE.SphereGeometry(1, 12, 8);
  const point = new THREE.OctahedronGeometry(), tube = new THREE.CylinderGeometry(1, 1, 1, 8);
  const geometries: THREE.BufferGeometry[] = [];
  type XYZ = [number, number, number];
  type Part = {shape: THREE.BufferGeometry; color: number; p: XYZ; s: XYZ; r?: XYZ};
  const part = (shape: THREE.BufferGeometry, color: number, p: XYZ, s: XYZ, r?: XYZ): Part => ({shape, color, p, s, r});
  function bake(parts: Part[]) {
    const transform = new THREE.Object3D();
    const pieces = parts.map(spec => {
      const geometry = spec.shape.index ? spec.shape.toNonIndexed() : spec.shape.clone();
      transform.position.set(...spec.p); transform.scale.set(...spec.s); transform.rotation.set(...(spec.r ?? [0, 0, 0])); transform.updateMatrix();
      geometry.applyMatrix4(transform.matrix);
      const color = new THREE.Color(spec.color), data = new Float32Array(geometry.getAttribute('position').count * 3);
      for (let i = 0; i < data.length; i += 3) {data[i] = color.r; data[i + 1] = color.g; data[i + 2] = color.b;}
      geometry.setAttribute('color', new THREE.BufferAttribute(data, 3));
      geometry.deleteAttribute('uv');
      return geometry;
    });
    const geometry = mergeGeometries(pieces, false)!;
    pieces.forEach(piece => piece.dispose()); geometry.computeBoundingSphere(); geometries.push(geometry);
    return geometry;
  }
  function beam(a: XYZ, b: XYZ, width: number, color: number): Part {
    const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), direction = to.clone().sub(from);
    const rotation = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize()));
    return part(tube, color, from.add(to).multiplyScalar(.5).toArray() as XYZ, [width, direction.length(), width], [rotation.x, rotation.y, rotation.z]);
  }
  // Swept ring surfaces give the clothing a continuous volume and broad folds.
  function surface(rows: number, segments: number, at: (row: number, u: number) => XYZ, caps = false) {
    const positions: number[] = [], indices: number[] = [];
    for (let row = 0; row < rows; row++) for (let i = 0; i <= segments; i++) positions.push(...at(row, i / segments));
    for (let row = 0; row < rows - 1; row++) for (let i = 0; i < segments; i++) {
      const a = row * (segments + 1) + i, b = a + segments + 1;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
    if (caps) for (const row of [0, rows - 1]) {
      const start = row * (segments + 1), center = new THREE.Vector3();
      for (let i = 0; i < segments; i++) center.add(new THREE.Vector3(...at(row, i / segments)));
      positions.push(...center.multiplyScalar(1 / segments).toArray());
      const end = positions.length / 3 - 1;
      for (let i = 0; i < segments; i++) indices.push(...(row ? [start + i, start + i + 1, end] : [start + i + 1, start + i, end]));
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); geometry.setIndex(indices); geometry.computeVertexNormals();
    geometries.push(geometry); return geometry;
  }
  function profile(rings: [number, number, number][], segments = 12) {
    rings = [...rings].sort((a,b) => a[0]-b[0]);
    return surface(rings.length, segments, (row, u) => {
      const [y, x, z] = rings[row], angle = u * Math.PI * 2;
      return [Math.sin(angle) * x, y, Math.cos(angle) * z];
    }, true);
  }
  function ribbon(points: [number, number][], depth = .025) {
    const shape = new THREE.Shape(); shape.moveTo(...points[0]); points.slice(1).forEach(p => shape.lineTo(...p)); shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, {depth, bevelEnabled: false}); geometries.push(geometry); return geometry;
  }
  const sides = [-1,1];
  const unit: XYZ = [1,1,1], origin: XYZ = [0,0,0];
  function piping(path: XYZ[], radius: number, color: number, closed=false) {
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path.map(p=>new THREE.Vector3(...p)),closed), path.length*2,radius,5,closed);
    geometries.push(g);
    return part(g,color,origin,unit);
  }

  const torsoGeometry=bake([
    part(profile([[-.09,.26,.17],[.12,.21,.15],[.25,.202,.15],[.49,.282,.19],[.61,.299,.174],[.71,.249,.14],[.78,.115,.12],[.94,.106,.10]],20),colors.fold,origin,unit),
    part(profile([[-.035,.294,.244],[.093,.233,.182],[.17,.22,.161]],18),colors.leather,origin,unit),
    ...sides.flatMap(side=>[
      piping([[side*.24,.64,.119],[side*.155,.46,.166],[side*.06,.24,.158],[side*.047,.165,.159]],.016,colors.lining),
      piping([[side*.237,.55,.113],[side*.175,.40,.131],[side*.123,.25,.131],[side*.103,.166,.15]],.006,colors.gold),
    ]),
  ]);
  const torsoMetal = bake([
    part(profile([[.13,.227,.173],[.148,.226,.172]],20),colors.gold,origin,unit),
    part(profile([[-.041,.304,.252],[-.016,.294,.246]],20),colors.gold,origin,unit),
    part(point,colors.gold,[0,.067,.226],[.102,.112,.039]),
    part(point,colors.crystal,[0,.067,.259],[.055,.068,.029]),
    part(ribbon([[-.112,-.02],[.112,-.02],[.082,-.27],[0,-.378],[-.082,-.27]],.014),colors.gold,[0,0,.215],unit),
    part(ribbon([[-.10,-.02],[.1,-.02],[.073,-.26],[0,-.356],[-.073,-.26]],.015),colors.fold,[0,0,.22],unit),
    part(point,colors.lining,[0,-.17,.237],[.042,.128,.012]),
    part(point,colors.gold,[0,.53,.222],[.094,.185,.05]),
    part(point,colors.ice,[0,.53,.262],[.053,.104,.034]),
  ]);

  // A hollow, pointed cowl frames an enamel snow-owl mask. The mask folds
  // around the temples and raised cheek panels taper down to the chin.
  function hoodPoint(row:number,u:number): XYZ {
    const [width,height,depth]=[[.158,.187,.184],[.18,.207,.18],[.20,.229,.118],[.212,.242,.015],[.176,.215,-.15],[.089,.155,-.215],[.001,.001,-.245]][row];
    const a=u*2*Math.PI, c=Math.cos(a);
    const peak=Math.max(0,c)**12;
    return [Math.sin(a)*width,.14+c*height+peak*(row<3?.043:.005),depth+peak*(row<3?.05:0)+Math.sin(a*6)*.006];
  }
  function enamel(points:[number,number][],color:number,z:number) {
    const g = ribbon(points,.012);
    const pos=g.getAttribute('position');
    for(let i=0;i<pos.count;i++) pos.setZ(i,pos.getZ(i)+z-2.6*pos.getX(i)**2);
    g.computeVertexNormals();
    return part(g,color,origin,unit);
  }
  const headGeometry = bake([
    part(surface(7,36,hoodPoint),colors.coat,origin,unit),
    piping(Array.from({length:32},(_,i)=>hoodPoint(0,i/32)),.012,colors.gold,true),
    piping(Array.from({length:32},(_,i)=>hoodPoint(1,i/32)),.015,colors.ivory,true),
    part(sphere,colors.dark,[0,.135,.097],[.177,.202,.124]),
    part(point,colors.gold,[0,.21,.245],[.040,.105,.025]),
    part(point,colors.crystal,[0,.243,.264],[.023,.045,.013]),
    part(point,colors.ivory,[0,.105,.244],[.032,.107,.047]),
    ...sides.flatMap(side=>{
      const leaf=(pts:[number,number][],color:number,z:number)=>enamel(pts.map(([x,y])=>[side*x,y]),color,z);
      return [
        leaf([[0,.263],[.073,.316],[.164,.265],[.16,.215],[.08,.213],[0,.172]],colors.steel,.217),
        leaf([[.01,.2],[.082,.235],[.17,.268],[.111,.202],[.024,.152]],colors.ivory,.237),
        leaf([[.021,.133],[.092,.162],[.116,.181],[.087,.137],[.045,.124]],colors.ice,.236),
        leaf([[.018,.103],[.096,.123],[.153,.191],[.127,.087],[.069,.024],[.012,-.023]],colors.ivory,.228),
        leaf([[.145,.14],[.103,.079],[.032,.01],[.102,.048]],colors.steel,.245),
        leaf([[.134,.243],[.179,.30],[.151,.215],[.057,.18]],colors.gold,.252),
        part(point,colors.gold,[side*.176,.094,.144],[.024,.064,.024]),
        part(point,colors.crystal,[side*.176,.002,.144],[.015,.045,.015]),
      ];
    }),
  ]);
  const mantle=(t:number,u:number):XYZ=>{
    const a=.30+u*(Math.PI*2-.6), back=(1-Math.cos(a))*.5;
    const radius=.177+.317*Math.sin(t*1.68);
    return [Math.sin(a)*radius,.875-.39*t-.284*t*t*back-.062*Math.cos(6*a)*t*t,Math.cos(a)*(.167+.166*t)];
  };
  const mantleGeometry=bake([
    part(surface(9,42,(r,u)=>mantle(r/8,u)),colors.lining,origin,unit),
    piping(Array.from({length:34},(_,i)=>mantle(1,i/33)),.017,colors.ivory),
    piping(Array.from({length:34},(_,i)=>mantle(.91,i/33)),.007,colors.gold),
    piping(Array.from({length:32},(_,i)=>mantle(.18,i/31)),.044,colors.ivory),
    ...sides.flatMap(side=>[
      piping(Array.from({length:10},(_,i)=>mantle(i/9,side===1?0:1)),.012,colors.gold),
      part(point,colors.ivory,[side*.107,.491,.291],[.035,.123,.029],[0,0,side*.33]),
    ]),
  ]);

  // Stitched edges follow the same pleats as the outer robe, including the
  // shorter front and the low scallop at the back.
  const robeGeometries=sides.map(side=>{
    function drape(t:number,u:number):XYZ{
      const opening=.04+.77*THREE.MathUtils.smoothstep(t,0,.66)-.17*t*t;
      const a=opening+u*(Math.PI-opening);
      const pleat=t*t*Math.cos(9*a+t*.6), back=(1-Math.cos(a))*.5;
      return [side*Math.sin(a)*(.236+.27*t+.034*pleat+.039*Math.sin(t*Math.PI)),
        .065-t*(.79+.172*back)+.045*t*t*Math.cos(a*4),
        Math.cos(a)*(.185+.24*t+.036*pleat+.052*Math.sin(t*Math.PI))-.07*t*t];
    }
    const at=(t:number)=>Array.from({length:28},(_,i)=>drape(t,i/27));
    const robe=surface(10,36,(row,u)=>drape(row/9,side>0?1-u:u));
    return bake([
      part(robe,colors.coat,origin,unit),
      piping(at(1),.018,colors.ivory),
      piping(at(.95),.006,colors.gold),
      piping(at(.81),.009,colors.lining),
      piping(Array.from({length:15},(_,i)=>drape(i/14,0)),.016,colors.gold),
      ...[.04,.16,.28,.4,.52,.64,.76,.88].map(u=>
        part(point,colors.ivory,drape(.88,u),[.027,.053,.027])),
      part(point,colors.gold,drape(.21,.105),[.031,.085,.028]),
    ]);
  });
  const thighGeometry=bake([
    part(profile([[0,.084,.091],[-.19,.112,.119],[-.42,.095,.10],[-.566,.092,.091]]),colors.fold,origin,unit),
  ]);
  const shinGeometry=bake([
    part(profile([[.033,.092,.11],[-.13,.115,.127],[-.37,.08,.079],[-.49,.088,.095]]),colors.dark,origin,unit),
    part(profile([[.045,.106,.114],[-.028,.119,.124],[-.15,.114,.128],[-.33,.089,.09]]),colors.coat,origin,unit),
    part(profile([[.038,.11,.118],[.01,.117,.125]]),colors.gold,origin,unit),
    part(profile([[-.315,.097,.097],[-.354,.097,.098]]),colors.gold,origin,unit),
    part(point,colors.steel,[0,-.112,.117],[.092,.197,.036]),
    part(point,colors.ivory,[0,-.035,.143],[.065,.092,.019]),
    part(point,colors.gold,[0,-.032,.152],[.03,.052,.018]),
  ]);
  const bootGeometry=bake([
    part(profile([[-.125,.112,.179],[-.115,.133,.201],[-.079,.133,.206]],16),colors.dark,[0,0,.069],unit),
    part(profile([[-.086,.13,.201],[-.048,.129,.202],[.008,.111,.164],[.091,.094,.102],[.132,.085,.085]],16),colors.leather,[0,0,.036],unit),
    part(profile([[-.083,.112,.126],[-.046,.115,.133],[-.003,.098,.116],[.034,.058,.072]],16),colors.fold,[0,0,.143],unit),
    piping([[-.112,-.071,.169],[-.089,.013,.142],[0,.05,.142],[.089,.013,.142],[.112,-.071,.169]],.009,colors.gold),
    part(point,colors.gold,[0,.012,.219],[.039,.034,.047],[1.05,0,0]),
  ]);
  const upperArmGeometry=bake([
    part(profile([[.081,.07,.066],[.02,.126,.134],[-.124,.15,.149],[-.29,.118,.119],[-.393,.088,.086]]),colors.coat,origin,unit),
    part(profile([[-.257,.131,.131],[-.277,.127,.127]]),colors.lining,origin,unit),
  ]);
  // Bake the gripping glove with the staff, so its fingers keep their shape
  // even when the sleeve stretches or compresses during spellcasting.
  const forearmGeometries=sides.map(side=>bake([
    part(profile([[.055,.089,.089],[-.043,.114,.117],[-.173,.143,.138],[-.212,.099,.10],[-.331,.07,.075]]),colors.fold,origin,unit),
    part(profile([[-.139,.142,.138],[-.187,.151,.149],[-.209,.131,.121]]),colors.ivory,origin,unit),
    part(profile([[-.113,.139,.137],[-.126,.141,.139]]),colors.gold,origin,unit),
    part(profile([[-.257,.091,.099],[-.285,.087,.092]]),colors.gold,origin,unit),
    ...(side<0?[
      part(profile([[-.28,.078,.066],[-.351,.083,.061],[-.407,.068,.053]]),colors.leather,origin,unit),
      ...[0,1,2,3].map(i=>beam([-.054+i*.035,-.377,0],[-.04+i*.034,-.476+Math.abs(i-1)*.018,.021],.021,colors.leather)),
      beam([.053,-.315,.012],[.097,-.41,.045],.031,colors.leather),
      part(point,colors.steel,[0,-.349,.055],[.056,.066,.02]),
    ]:[]),
  ]));

  const staffParts: Part[]=[
    beam([0,-1.10,0],[0,.63,0],.038,colors.leather),
    beam([0,-.12,0],[0,.18,0],.051,colors.dark),
    part(profile([[-1.148,.018,.018],[-1.082,.061,.061],[-.98,.042,.042]]),colors.gold,origin,unit),
    part(profile([[.42,.038,.038],[.49,.064,.064],[.56,.06,.06],[.63,.092,.092]]),colors.gold,origin,unit),
    part(sphere,colors.leather,[-.042,0,-.012],[.078,.101,.077]),
    ...[0,1,2,3].map(i=>piping([[-.076,.058-i*.04,.021],[-.046,.058-i*.04,.059],[.025,.058-i*.04,.064],[.058,.058-i*.04,.025]],.024,colors.leather)),
    beam([-.08,.055,.03],[-.013,.023,.082],.033,colors.steel),
    part(point,colors.gold,[0,.56,.054],[.092,.127,.042]),
    part(point,colors.ice,[0,.56,.083],[.054,.08,.025]),
  ];
  for(const side of sides) {
    const points: XYZ[]=[[0,.55,0],[side*.164,.70,0],[side*.22,.92,0],[side*.196,1.06,0],[side*.16,1.17,.01]];
    staffParts.push(piping(points,.04,colors.steel));
    staffParts.push(piping(points.slice(0,2),.05,colors.gold));
    staffParts.push(part(point,colors.gold,[side*.16,1.165,.01],[.065,.136,.065],[0,0,side*.33]));
    staffParts.push(part(point,colors.gold,[side*.22,.92,0],[.067,.112,.067]));
    staffParts.push(part(point,colors.crystal,[side*.22,.92,.052],[.038,.069,.025]));
  }
  const staffGeometry=bake(staffParts);
  const focusGeometry=bake([
    part(point,0xffffff,[0,.94,0],[.125,.248,.12]),
    part(point,0xffffff,[0,1.235,0],[.033,.067,.032]),
  ]);

  function instantiate(): ModelInstance {
    const root=new THREE.Group();root.name='Prism Warden';
    function joint(parent:THREE.Object3D,name:string,x:number,y:number,z:number) {
      const group=new THREE.Group();group.name=name;group.position.set(x,y,z);parent.add(group);return group;
    }
    function mesh(parent:THREE.Object3D,geometry:THREE.BufferGeometry,material:THREE.Material=cloth) {
      const object=new THREE.Mesh(geometry,material);object.castShadow=material!==crystal;object.receiveShadow=material!==crystal;parent.add(object);return object;
    }
    const hips=joint(root,'hips',0,1.136,0),torso=joint(hips,'chest',0,0,0);
    mesh(torso,torsoGeometry);mesh(torso,torsoMetal,metal);
    const mantle=joint(torso,'winter mantle',0,0,0);mesh(mantle,mantleGeometry);
    const head=joint(torso,'open hood',0,.918,.012);head.scale.setScalar(.89);mesh(head,headGeometry);
    const robes=robeGeometries.map((geometry,i)=>{const panel=joint(torso,`coat panel ${i}`,0,0,0);mesh(panel,geometry);return panel;});
    const legs=[-1,1].map(side=>{
      const thigh=joint(hips,`thigh ${side}`,side*.148,-.005,0);mesh(thigh,thighGeometry);
      const shin=joint(thigh,`shin ${side}`,0,-.54,0);mesh(shin,shinGeometry);
      const foot=joint(shin,`boot ${side}`,0,-.48,0);mesh(foot,bootGeometry);return {thigh,shin,foot};
    });
    const arms=sides.map((side,i)=>{
      const shoulder=joint(torso,`sleeve ${side}`,side*.317,.64,0);mesh(shoulder,upperArmGeometry);
      const elbow=joint(torso,`cuff ${side}`,0,0,0);mesh(elbow,forearmGeometries[i]);return {shoulder,elbow};
    });
    const staff=joint(torso,'prism staff',.84,.32,.25);mesh(staff,staffGeometry,metal);
    const focus=joint(staff,'suspended focus',0,0,0);mesh(focus,focusGeometry,crystal);
    const projectileAnchor=joint(focus,'projectile origin',0,1.04,.03);
    const down=new THREE.Vector3(0,-1,0),direction=new THREE.Vector3(),shoulderPoint=new THREE.Vector3(),elbowPoint=new THREE.Vector3(),target=new THREE.Vector3();
    function limb(group:THREE.Group,from:THREE.Vector3,to:THREE.Vector3,length:number) {
      direction.subVectors(to,from);group.position.copy(from);group.scale.y=direction.length()/length;
      group.quaternion.setFromUnitVectors(down,direction.normalize());
    }
    let elapsed=0,stride=0,running=0,actionTime=10;
    let action:'attack'|'cast'|undefined,ability:Key|undefined;
    function update(motion:'idle'|'run',dt:number,rate=1) {
      elapsed+=dt;running=THREE.MathUtils.lerp(running,motion==='run'?1:0,1-Math.exp(-14*dt));
      stride+=dt*2.25*rate*running;
      const cycle=stride*Math.PI*2,step=Math.sin(cycle)*running;
      hips.position.y=1.136+.005*Math.sin(elapsed*3)-running*(.07+.026*Math.abs(Math.cos(cycle)));
      legs.forEach(({thigh,shin,foot},i)=>{
        const phase=(stride+i*.5)%1,forward=Math.cos(phase*Math.PI*2)*.32*running;
        const lift=phase<.5?0:-Math.sin(phase*Math.PI*2)*.22*running,drop=hips.position.y-.125-lift;
        const reach=Math.min(Math.hypot(drop,forward),1.019);
        const knee=Math.PI-Math.acos(THREE.MathUtils.clamp((.54**2+.48**2-reach**2)/(2*.54*.48),-1,1));
        thigh.rotation.x=Math.atan2(-forward,drop)-Math.acos(THREE.MathUtils.clamp((.54**2+reach**2-.48**2)/(2*.54*reach),-1,1));
        shin.rotation.x=knee;foot.rotation.x=-thigh.rotation.x-knee;
      });
      actionTime+=dt;
      const releaseTime=action==='attack'?.13:ability==='q'?PROJECTILE_RULES.windupTicks*.05:ability==='w'?FROST_AREA_RULES.telegraphSeconds:ability==='r'?.42:.12;
      const duration=releaseTime+.32;if(actionTime>=duration)action=undefined;
      const active=action!==undefined;
      const recover=1-THREE.MathUtils.smoothstep(actionTime,releaseTime+.045,duration);
      const thrust=THREE.MathUtils.smoothstep(actionTime,Math.max(0,releaseTime-.055),releaseTime);
      const prepare=active?THREE.MathUtils.smoothstep(actionTime,0,releaseTime*.72)*(1-thrust)*recover:0;
      const release=active?thrust*recover:0;
      const broad=action==='cast'&&ability!=='q'?1:.63;
      torso.rotation.set(.13*running-.10*prepare+.13*release,-.08*step-.15*prepare+.11*release,.025*step-.035*prepare);
      head.rotation.set(-.06*running+.04*prepare-.06*release,.10*prepare-.07*release,.018*Math.sin(elapsed*1.8));
      mantle.rotation.set(-.04-.055*running,.025*step,-.018*step);
      robes.forEach((panel,i)=>{
        const swing=Math.min(0,legs[i].thigh.rotation.x);
        // Lift the forward hem with the knee while keeping the waistband tucked in.
        panel.rotation.set((swing*.63-.13)*running,.018*step,(i===0?-.065:.065)*running);
        panel.position.y=.15*Math.sin(panel.rotation.x);
        panel.scale.y=1-.17*running;
      });
      staff.position.set(.84+.035*prepare-.09*release,.32+.24*prepare*broad+.025*release,.25-.08*prepare+.47*release);
      staff.rotation.set(.025-.28*prepare*broad+.94*release,.035*step,-.14-.10*prepare+.18*release);
      staff.updateMatrix();
      // Explicit hand endpoints keep the staff attached during the windup and directed release.
      arms.forEach(({shoulder,elbow},i)=>{
        const right=i===1,side=right?1:-1;
        shoulderPoint.set(side*.317,.64,0);
        elbowPoint.set(right?.64+.04*prepare:-.57-.08*prepare,.30+.12*prepare+.06*release,right?.11:.06+.22*release);
        if(right)target.set(0,0,0).applyMatrix4(staff.matrix);
        else target.set(-.53-.11*prepare,.02+.58*prepare*broad+.41*release,.12+.32*prepare+.54*release-.10*step);
        // The wrist is .33 below the elbow in the authored sleeve.
        limb(shoulder,shoulderPoint,elbowPoint,.35);limb(elbow,elbowPoint,target,.33);
      });
      focus.rotation.y=elapsed*.7+prepare*.5+release*1.2;
      focus.scale.setScalar(1+.08*prepare+.15*release);
    }
    update('idle',0);
    return {root,projectileAnchor,update,play(motion,key){action=motion;ability=key;actionTime=0;},dispose(){root.removeFromParent();}};
  }
  return {instantiate,dispose(){
    geometries.forEach(geometry=>geometry.dispose());for(const geometry of [sphere,point,tube])geometry.dispose();
    cloth.dispose();metal.dispose();crystal.dispose();
  }};
}
