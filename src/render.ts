import {BattlePortrait} from './battle-portrait';
import {spell} from './tide';
import {createHarborGround} from './harbor-ground';
import {CombatFx} from './combat-fx';
import {AbilityAim} from './ability-aim';
import {DamageNumbers} from './damage-numbers';
import {createLaneMinionArt} from './lane-minion-art';
import {HeroShowcase} from './hero-showcase';
import {loadArenaTower} from './arena-tower';
import {batchStaticArena} from './static-arena';
import {ProjectileView} from './projectile-view';
import {Locomotion,gaitRate,smoothing} from './locomotion';
import * as THREE from 'three';
import {QUALITY,graphicsPreset,type Quality} from './settings';
import {HeroModels,type ModelInstance} from './model-assets';
import type {CastAim, Projectile, Renderer, State, Unit, Hero} from './contracts';
import {PROJECTILE_RULES} from './projectiles';
import {BLOOM_STRIKE_TICKS,FIXED_DT,moveSpeed,FROST_AREA_RULES,isProjectileCast} from './sim';

// Original, procedural arena art. All geometry is local to this prototype.
export function createRenderer(container: HTMLElement,quality:Quality='balanced'): Renderer {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#111d2b');
  scene.fog = new THREE.FogExp2('#192c39', 0.009);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, QUALITY[quality].pixelRatio));
  renderer.shadowMap.enabled = QUALITY[quality].shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;pointer-events:none';
  container.appendChild(renderer.domElement);
  const camera = new THREE.PerspectiveCamera(42, 1, .1, 240);
  let distance = 45;
  const focus = new THREE.Vector3(-6, 0, 0);
  const ray = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const intersection = new THREE.Vector3();
  const colors = { blue: 0x4edcff, purple: 0xff688e, gold: 0xd6b573, stone: 0x53606a, dark: 0x24343f };
  const mats = new Map<string, THREE.MeshStandardMaterial>();
  const geometries: THREE.BufferGeometry[] = [];
  let buildingArena = true;
  const arenaMeshes: THREE.Mesh<THREE.BufferGeometry, THREE.Material>[] = [];
  function geo<T extends THREE.BufferGeometry>(g: T): T { geometries.push(g); return g; }
  const cube = geo(new THREE.BoxGeometry(1, 1, 1));
  const cone = geo(new THREE.ConeGeometry(1, 1, 6));
  const cylinder = geo(new THREE.CylinderGeometry(1, 1, 1, 10));
  const crystalGeo = geo(new THREE.OctahedronGeometry(1, 0));
  const plane = geo(new THREE.PlaneGeometry(1, 1));
  const ringGeometries = new Map<string, THREE.RingGeometry>();
  const haloGeometry = geo(new THREE.TorusGeometry(1.3, .055, 6, 48));
  function mat(color: number, metalness = .12, roughness = .75, glow = 0): THREE.MeshStandardMaterial {
    const key = `${color}/${metalness}/${roughness}/${glow}`;
    if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color, metalness, roughness, emissive: color, emissiveIntensity: glow }));
    return mats.get(key)!;
  }
  function mesh(parent: THREE.Object3D, g: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) {
    const m = new THREE.Mesh(g, material); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; m.receiveShadow = true; parent.add(m); if (buildingArena) arenaMeshes.push(m); return m;
  }
  function box(p: THREE.Object3D, c: number, x: number, y: number, z: number, sx: number, sy: number, sz: number) { return mesh(p, cube, mat(c), x, y, z, sx, sy, sz); }
  function cyl(p: THREE.Object3D, c: number, x: number, y: number, z: number, radius: number, height: number) { return mesh(p, cylinder, mat(c), x, y, z, radius, height, radius); }
  function ring(p: THREE.Object3D, c: number, radius: number, width: number, y: number, glow = .6) {
    const key = `${radius}/${width}`;
    let geometry = ringGeometries.get(key);
    if (!geometry) { geometry = geo(new THREE.RingGeometry(radius - width, radius, 48)); ringGeometries.set(key, geometry); }
    const r = mesh(p, geometry, mat(c, .3, .4, glow), 0, y, 0); r.rotation.x = -Math.PI / 2; r.castShadow = false; return r;
  }
  scene.add(new THREE.HemisphereLight(0xa9d6ed, 0x223c34, 2.4));
  const sun = new THREE.DirectionalLight(0xffe1b1, 3.5); sun.position.set(-16, 36, 16); sun.castShadow = true;
  sun.shadow.mapSize.set(QUALITY[quality].shadowSize, QUALITY[quality].shadowSize); sun.shadow.camera.left = -48; sun.shadow.camera.right = 48; sun.shadow.camera.top = 28; sun.shadow.camera.bottom = -28;
  sun.shadow.normalBias = .055; sun.shadow.bias = -.0003; scene.add(sun);
  const rim = new THREE.DirectionalLight(0x7aabff, 2); rim.position.set(12, 8, -20); scene.add(rim);

  // The landing and the water share the same horizon. Keep the floor flush
  // with the picking plane so ability decals never vanish inside the plaza.
  const groundArt = createHarborGround();
  const water = mat(0xcdddeb,.07,.67);
  water.map = groundArt.water;
  const paving = mat(0xe1dad2,.04,.9);
  paving.map = groundArt.paving;
  mesh(scene,plane,water,0,-.83,0,128,96).rotation.x = -Math.PI / 2;
  mesh(scene,plane,paving,0,0,0,78,18).rotation.x = -Math.PI / 2;
  box(scene, 0x253a47, 0, -.58, 0, 78, 1.12, 18.1);
  const matrix = new THREE.Matrix4(); const position = new THREE.Vector3(); const quaternion = new THREE.Quaternion(); const scale = new THREE.Vector3();
  let seed = 73531;
  function random() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
  for (const z of [-8.75, 8.75]) {
    box(scene, 0x526171, 0, .06, z, 78, .24, .55);
    box(scene, 0xa09164, 0, .19, z + Math.sign(z) * .19, 77, .09, .07);
    for (let x = -38; x <= 38; x += 3.8) {
      box(scene, 0x485969, x, -.12, z, .84, 1, 1.12);
      box(scene, 0x86795e, x, .39, z, .88, .12, 1.16);
    }
  }
  // Layered evergreen islets break up the banks without one draw per tree.
  const foliageGeo = geo(new THREE.IcosahedronGeometry(1, 0));
  const leaves = new THREE.InstancedMesh(cone, mat(0xffffff,.01,1), 288);
  const rocks = new THREE.InstancedMesh(foliageGeo, mat(0xffffff,.02,.94), 240);
  let li = 0, ri = 0;
  const tint = new THREE.Color();
  for (let i = 0; i < 24; i++) {
    const bank = i % 2 ? -1 : 1;
    const bx = -44 + Math.floor(i/2) * 8 + random() * 4;
    const bz = bank * (12 + random() * 6);
    for (let j = 0; j < 10; j++) {
      const x = bx + (random() - .5) * 6;
      const z = bz + (random() - .5) * 3.8;
      const height = .45 + random() * 1.2;
      position.set(x, -.53, z);
      scale.set(1 + random() * 1.5, height, 1.13 + random());
      quaternion.setFromEuler(new THREE.Euler(random()*.32,random()*6,random()*.32));
      matrix.compose(position, quaternion, scale); rocks.setMatrixAt(ri, matrix);
      rocks.setColorAt(ri++, tint.setHSL(.52 + random()*.07, .21, .062 + random()*.074));
      if (j >= 4) continue;
      const h = 2.2 + random() * (bank === 1 ? 1.8 : 4.2);
      const floor = height * .75 - .53;
      const hue = .415 + random() * .09, width = h * (.23 + random()*.14);
      cyl(scene, 0x39433c, x, floor, z, .14, 1.65);
      for (let k = 0; k < 3; k++) {
        const radius = width * (1-k*.23);
        position.set(x, floor + h * (.33 + k*.225), z);
        scale.set(radius,h*(.43 + k*.035),radius*.94);
        quaternion.setFromEuler(new THREE.Euler((random()-.5)*.16,random()*6,(random()-.5)*.16));
        matrix.compose(position, quaternion, scale); leaves.setMatrixAt(li, matrix);
        leaves.setColorAt(li++, tint.setHSL(hue, .48, .036 + k*.023 + random()*.011));
      }
    }
  }
  leaves.count = li; leaves.castShadow = true; leaves.receiveShadow = true; scene.add(leaves);
  rocks.count = ri; rocks.castShadow = true; rocks.receiveShadow = true; scene.add(rocks);
  for (const x of [-29, -15, 15, 29]) for (const z of [-9.4, 9.4]) {
    const p = new THREE.Group(); p.position.set(x, 0, z); scene.add(p);
    cyl(p, 0x3e5059, 0, 0, 0, .58, 1.8); cyl(p, 0xb39d68, 0, .9, 0, .38, .16);
    const lamp = mesh(p, crystalGeo, mat(x < 0 ? colors.blue : colors.purple, .3, .25, 1.7), 0, 1.36, 0, .24, .5, .24); lamp.rotation.y = Math.PI / 4;
  }
  for (const sign of [-1, 1]) {
    const gate = new THREE.Group(); gate.position.x = sign * 35; scene.add(gate);
    ring(gate, sign < 0 ? colors.blue : colors.purple, 6.3, .1, .09, .4);
    for (const z of [-6.2, 6.2]) {
      const p = new THREE.Group(); p.position.set(0, 0, z); gate.add(p);
      cyl(p, 0x44525f, 0, .35, 0, 1.1, .7); box(p, 0x485867, 0, 2, 0, .85, 3.2, .85);
      box(p, 0xb9a071, 0, 3.5, 0, 1.2, .18, 1.2);
      mesh(p, crystalGeo, mat(sign < 0 ? colors.blue : colors.purple, .5, .3, 1), 0, 4.25, 0, .5, .85, .5);
    }
  }
  buildingArena = false;
  geometries.push(...batchStaticArena(scene, arenaMeshes));
  arenaMeshes.length = 0;

  interface Visual { vault?:{x:number;z:number;age:number;duration:number}; positionEpoch?:number; wasAlive:boolean; speed:number; locomotion:Locomotion; actionSequence?:number; model?:ModelInstance; minion?:ReturnType<ReturnType<typeof createLaneMinionArt>['instantiate']>; root: THREE.Group; body: THREE.Group; bar: THREE.Group; health: THREE.Mesh; hit:THREE.Mesh; slow?:THREE.Mesh; mana?: THREE.Mesh; glow?: THREE.Object3D; facing: number; kind: string; hero: Hero; }
  const visuals = new Map<number, Visual>();
  let tower: Awaited<ReturnType<typeof loadArenaTower>> | undefined;
  let disposed = false;
  void loadArenaTower().then(asset => {
    if (disposed) { asset.dispose(); return; }
    tower = asset;
    for (const [id, visual] of visuals) {
      if (visual.kind !== 'tower') continue;
      scene.remove(visual.root);
      visuals.delete(id);
    }
  }).catch(error => console.warn('Arena tower asset unavailable. Using the built-in tower.', error));
  // Render in the transparent queue after spell light, including the bar backing.
  const barOverlay = { transparent:true, depthTest:false, depthWrite:false, toneMapped:false };
  const hpBg = new THREE.MeshBasicMaterial({ color: 0x101b24, ...barOverlay });
  const hpAlly = new THREE.MeshBasicMaterial({ color: 0x6ceac3, ...barOverlay });
  const hpEnemy = new THREE.MeshBasicMaterial({ color: 0xff748a, ...barOverlay });
  const manaMaterial = new THREE.MeshBasicMaterial({ color: 0x5b9fff, ...barOverlay });
  const hitMaterial = new THREE.MeshBasicMaterial({color:0xfff4db,...barOverlay});
  const slowGeometry = geo(new THREE.RingGeometry(.88,1.04,6));
  const slowMaterial = new THREE.MeshBasicMaterial({color:0xb8f1ff,transparent:true,opacity:.84,depthWrite:false,toneMapped:false});
  const showcase = new HeroShowcase();
  const portrait=new BattlePortrait();
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const models=new HeroModels(hero=>{
    showcase.invalidate(hero);portrait.invalidate(hero);
    for(const [id,v] of visuals)if(v.hero===hero&&(v.kind==='hero'||v.kind==='dummy')){v.model?.dispose();scene.remove(v.root);visuals.delete(id);}
  });
  const jobs=new Map<Hero,Promise<void>>();
  const ready=new Set<Hero>();
  function load(hero:Hero){
    const active=jobs.get(hero);
    if(active)return active;
    if(hero==='ranger')container.dataset.rangerAsset='loading';
    const job=(hero==='bloom'?models.loadBloom():models.loadRoster(hero)).then(loaded=>{
      if(hero==='ranger')container.dataset.rangerAsset=loaded?'bundled':'fallback';
      ready.add(hero);
    });
    jobs.set(hero,job);
    return job;
  }
  async function prepare(heroes:Hero[],notify:(n:number)=>void){
    const queue=[...new Set(heroes)];
    let n=0;
    async function worker(){
      while(queue.length){
        const hero=queue.shift()!;
        try{await load(hero);}catch(error){jobs.delete(hero);throw error;}
        notify(++n);
      }
    }
    await Promise.all([worker(),worker(),worker()]);
  }
  // Battle-only fill and a narrow lavender rim to separate dark cloth from slate.
  const bloomMaterials=new Map<THREE.MeshStandardMaterial,THREE.MeshStandardMaterial>();
  function styleBloom(root:THREE.Group){
    root.scale.multiplyScalar(1.23);
    root.traverse(part=>{
      if(!(part instanceof THREE.Mesh)||!(part.material instanceof THREE.MeshStandardMaterial))return;
      const source=part.material;
      let material=bloomMaterials.get(source);
      if(!material){
        material=source.clone();
        material.color.multiplyScalar(1.18);
        material.onBeforeCompile=shader=>{
          shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
            float rim=pow(1.0-clamp(dot(normal,normalize(vViewPosition)),0.0,1.0),3.2);
            outgoingLight+=diffuseColor.rgb*0.27+vec3(0.15,0.04,0.23)*rim;
            #include <opaque_fragment>`);
        };
        bloomMaterials.set(source,material);
      }
      part.material=material;
    });
  }
  const laneMinions=createLaneMinionArt();
  function healthbar(u: Unit, root: THREE.Group, y: number, width: number) {
    const bar = new THREE.Group(); bar.position.y = y; root.add(bar); bar.renderOrder = 30;
    const bg = mesh(bar, plane, hpBg, 0, 0, 0, width + .09, .18, 1); bg.castShadow = false; bg.renderOrder = 30;
    const health = mesh(bar, plane, u.team === 0 ? hpAlly : hpEnemy, 0, 0, .01, width, .085, 1); health.castShadow = false; health.renderOrder = 31;
    const hit = mesh(bar,plane,hitMaterial,0,.085,.02,width,.04,1);
    hit.castShadow = hit.receiveShadow = hit.visible = false;
    hit.renderOrder = 32;
    let mana: THREE.Mesh | undefined;
    if (u.kind === 'hero') { mana = mesh(bar, plane, manaMaterial, 0, -.095, .01, width, .035, 1); mana.castShadow = false; mana.renderOrder = 31; }
    return { bar, health, hit, mana };
  }
  function makeUnit(u: Unit): Visual {
    const root = new THREE.Group(); root.position.set(u.x, 0, u.z); scene.add(root);
    const body = new THREE.Group(); root.add(body);
    const tc = u.team === 0 ? colors.blue : colors.purple;
    const trim = mat(0xe4c389, .7, .35);
    let minion: Visual['minion'];
    let glow: THREE.Object3D | undefined;
    let model: ModelInstance | null = null;
    let barHeight = u.hero==='bull'||u.hero==='oak'?4.12:u.hero==='spark'?3.13:3.65, barWidth = 1.65;
    if (u.kind === 'hero' || u.kind === 'dummy') {
      ring(root, tc, u.hero === 'guardian' ? .98 : .8, .094, .046, .8);
      ring(root, 0xe6e3b0, u.hero === 'guardian' ? .87 : .69, .025, .085, .25);
      model = models.instantiate(u.hero);
      if (model) body.add(model.root);
      else if(u.hero==='bloom')cyl(body,0xd078dd,0,1,0,.55,2);
      if(u.hero==='bloom'&&model){styleBloom(model.root);barHeight=3.65;}
      if (u.hero === 'guardian') { barHeight = 3.95; barWidth = 1.9; }
      if (u.hero === 'frost'||u.hero==='ranger') barHeight = 3.65;
    } else if (u.kind === 'minion') {
      minion=laneMinions.instantiate(u.team,u.id);
      body.add(minion.root);
      barHeight = 1.8; barWidth = .88;
    } else if (u.kind === 'tower') {
      if (tower) {
        const asset = tower.instantiate(u.team);
        body.add(asset.root);
        glow = asset.crystal;
      } else {
        cyl(body, 0x303e4b, 0, .24, 0, 1.37, .48); cyl(body, 0x74828a, 0, .58, 0, 1.1, .24);
        cyl(body, 0x425868, 0, 1.38, 0, .77, 1.5); cyl(body, 0xd0b07a, 0, 2.12, 0, 1, .17);
        for (let i = 0; i < 4; i++) {
          const a = i * Math.PI / 2 + Math.PI / 4;
          const buttress = box(body, 0x70808a, Math.sin(a) * .78, 1.19, Math.cos(a) * .78, .33, 1.5, .37); buttress.rotation.y = a;
          mesh(body, cone, trim, Math.sin(a) * .73, 2.57, Math.cos(a) * .73, .19, .8, .19);
        }
        glow = mesh(body, crystalGeo, mat(tc, .45, .18, 1.2), 0, 2.9, 0, .53, 1, .53);
      }
      ring(root, tc, 1.75, .055, .09, .4); barHeight = 4.15; barWidth = 2.45;
    } else {
      cyl(body, 0x3a4759, 0, .3, 0, 2.35, .6); cyl(body, 0x9b9d91, 0, .65, 0, 1.95, .18);
      cyl(body, 0x56667b, 0, .98, 0, 1.47, .55);
      ring(root, tc, 2.65, .08, .09, .6);
      for (let i = 0; i < 5; i++) {
        const a = i * Math.PI * 2 / 5;
        const arm = box(body, 0xbca576, Math.sin(a) * 1.39, 1.69, Math.cos(a) * 1.39, .34, 1.9, .34); arm.rotation.set(Math.cos(a) * .35, a, -Math.sin(a) * .35);
        mesh(body, crystalGeo, mat(tc, .45, .25, .6), Math.sin(a) * 1.65, 2.6, Math.cos(a) * 1.65, .24, .55, .24);
      }
      glow = mesh(body, crystalGeo, mat(tc, .4, .2, 1.5), 0, 2.75, 0, 1.05, 1.75, 1.05);
      const halo = mesh(body, haloGeometry, trim, 0, 2.8, 0); halo.rotation.x = .5;
      barHeight = 4.9; barWidth = 3;
    }
    body.rotation.order='YXZ';
    body.rotation.y=u.team===0?Math.PI/2:-Math.PI/2;
    const bars = healthbar(u, root, barHeight, barWidth);
    let slow:THREE.Mesh|undefined;
    if(u.kind==='hero'||u.kind==='minion'){
      const scale=u.kind==='hero'?1.22:.66;
      slow=mesh(root,slowGeometry,slowMaterial,0,.16,0,scale,scale,1);
      slow.rotation.x=-Math.PI/2;
      slow.castShadow=slow.receiveShadow=slow.visible=false;
    }
    return { positionEpoch:u.positionEpoch, wasAlive:u.alive, speed:0, locomotion:new Locomotion(u.x,u.z), model:model??undefined, minion, root, body, ...bars, slow, glow, facing: u.team === 0 ? Math.PI / 2 : -Math.PI / 2, kind: u.kind, hero: u.hero };
  }
  const pursuit=new THREE.Group();scene.add(pursuit);
  const arc=geo(new THREE.RingGeometry(1.09,1.21,16,1,-.47,.94));
  for(let i=0;i<4;i++){
    const segment=mesh(pursuit,arc,mat(0xff584b,.2,.4,1.1),0,.105,0);
    segment.rotation.set(-Math.PI/2,0,i*Math.PI/2);
    segment.castShadow=segment.receiveShadow=false;
  }
  const destination = new THREE.Group(); scene.add(destination);
  ring(destination, 0xf6deb0, .44, .045, .15, .85);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; const mark = box(destination, 0xf6deb0, Math.sin(a) * .63, .12, Math.cos(a) * .63, .1, .055, .19); mark.rotation.y = a; }
  const combatFx = new CombatFx(scene);
  const damageNumbers = new DamageNumbers(container);
  const projectileView = new ProjectileView(scene);
  const abilityAim = new AbilityAim();
  scene.add(abilityAim.root);
  const releasePoint = new THREE.Vector3();
  function projectileRelease(projectile: Readonly<Projectile>) {
    const visual=visuals.get(projectile.sourceId);
    const source=unitsById.get(projectile.sourceId);
    if(!visual||!source?.alive||source.visualAction?.ability!=='q')return;
    const anchor=visual.model?.projectileAnchor;
    if(anchor)return anchor.getWorldPosition(releasePoint);
    const position=visual.root.position;
    return releasePoint.set(position.x+projectile.dirX*.6,1.5,position.z+projectile.dirZ*.6);
  }
  const selection = new THREE.Group(); scene.add(selection);
  // A dark keyline keeps the local player legible over the compass inlay.
  const keyline = new THREE.MeshBasicMaterial({color:0x102538, toneMapped:false});
  const brass = new THREE.MeshBasicMaterial({color:0xffdc82, toneMapped:false});
  mesh(selection,geo(new THREE.RingGeometry(1.01,1.25,64)),keyline,0,.058,0).rotation.x = -Math.PI / 2;
  mesh(selection,geo(new THREE.RingGeometry(1.065,1.19,64)),brass,0,.07,0).rotation.x = -Math.PI / 2;
  mesh(selection,crystalGeo,brass,0,.08,1.32,.23,.035,.32);
  selection.children.forEach(part => { part.castShadow = part.receiveShadow = false; });
  const unitsById = new Map<number, Unit>();
  const latestHits = new Map<number,number>();
  let elapsed = 0; let lastState:State|undefined;
  let surface = container;
  function resize() {
    const width = Math.max(1, surface.clientWidth);
    const height = Math.max(1, surface.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    showcase.resize(width, height);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(surface);
  resize();
  function attach(host: HTMLElement) {
    if (surface === host) return;
    observer.unobserve(surface);
    surface = host;
    host.appendChild(renderer.domElement);
    observer.observe(host);
    resize();
  }
  function showHero(hero: Hero, host: HTMLElement, dt: number, view?:import('./studio-controls').StudioView) {
    if(!jobs.has(hero))void load(hero).catch(error=>console.warn('Hero asset unavailable',hero,error));
    if (!ready.has(hero) || !showcase.select(hero, models)) {
      attach(container);
      return false;
    }
    attach(host);
    const angle=showcase.update(Math.min(Math.max(dt, 0), .1), reducedMotion.matches, view);
    if (view?.yaw===undefined) host.dataset.angle=String(angle);
    renderer.render(showcase.scene, showcase.camera);
    return true;
  }
  function update(s: State, dt: number, aim?: CastAim, tickFraction=1) {

    if (surface !== container) {
      showcase.clear();
      attach(container);
    }
    if (lastState !== s) {
      visuals.forEach(v => { v.model?.dispose(); scene.remove(v.root); });
      visuals.clear();
      projectileView.clear();
      combatFx.clear();
      damageNumbers.clear();
      const player = s.units.find(u => u.id === s.playerId);
      if (player) focus.set(player.x * .28, 0, player.z * .28);
      lastState = s;
    }
    const frame = Math.min(Math.max(dt, 0), .1); elapsed += frame;
    unitsById.clear();
    for (const u of s.units) unitsById.set(u.id, u);
    latestHits.clear();
    for(const hit of s.damageEvents)if(s.time-hit.time<.15)latestHits.set(hit.targetId,hit.time);
    const player = unitsById.get(s.playerId);
    if (player) { focus.x += (player.x * .28 - focus.x) * smoothing(2.7,frame); focus.z += (player.z * .28 - focus.z) * smoothing(2.7,frame); }
    camera.position.set(focus.x, distance * .87, focus.z + distance * .71); camera.lookAt(focus.x, 0, focus.z);
    for (const u of s.units) {
      let v = visuals.get(u.id);
      if (v && (v.kind !== u.kind || v.hero !== u.hero || (!v.wasAlive && u.alive))) { v.model?.dispose(); scene.remove(v.root); visuals.delete(u.id); v = undefined; }
      if (!v) { v = makeUnit(u); visuals.set(u.id, v); }
      if(!u.alive&&u.kind==='hero'){
        const age=reducedMotion.matches?2:Math.max(0,s.time-(u.fallenAt??s.time)+tickFraction*FIXED_DT);
        if(v.wasAlive){
          v.wasAlive=false;
          v.root.position.set(u.x,0,u.z);
          v.root.children.forEach(child=>child.visible=child===v!.body);
          v.body.rotation.z=0;
        }
        if(!v.model?.fall?.(age)){
          const t=Math.min(1,age/.85);
          v.body.rotation.x=-Math.PI*.5*t*t;
          v.body.position.y=.37*t;
        }
        continue;
      }
      v.root.visible = u.alive;
      v.wasAlive = u.alive;
      if (!u.alive) {v.actionSequence=u.visualAction?.sequence;continue;}
      if (v.positionEpoch !== u.positionEpoch) {
        const ability=u.visualAction?.ability;
        const dash=ability&&spell(u.hero,ability)?.advance;
        if(ability&&((u.hero==='ranger'&&ability==='e')||dash)&&!reducedMotion.matches&&s.time-u.visualAction!.time<.3){
          v.vault={x:v.root.position.x,z:v.root.position.z,age:0,duration:u.hero==='lynx'?.16:u.hero==='spark'?.23:.32};
          v.facing=Math.atan2(u.x-v.vault.x,u.z-v.vault.z);
          v.body.rotation.y=v.facing;
        }else{v.vault=undefined;v.root.position.set(u.x, 0, u.z);}
        v.locomotion.reset(u.x, u.z);
        v.positionEpoch = u.positionEpoch;
        v.speed = 0;
      }
      const {dx,dz,moving,displaced}=v.locomotion.sample(u.x,u.z,s.time);
      const candidate = u.target === null ? undefined : unitsById.get(u.target);
      const target = candidate?.alive ? candidate : undefined;
      const action=u.visualAction;
      const newAction=action&&action.sequence!==v.actionSequence&&s.time-action.time<.3;
      let windup=0;
      if(u.hero==='bloom'&&action&&!u.dest){
        windup=action.kind==='attack'?BLOOM_STRIKE_TICKS*FIXED_DT:action.ability==='r' ? .43 : .27;
      }
      if(action?.ability&&isProjectileCast(u.hero,action.ability))windup=PROJECTILE_RULES.windupTicks*.05;
      if(action?.ability==='w'&&u.hero==='frost')windup=FROST_AREA_RULES.telegraphSeconds;
      const releasing=!!action&&windup>0&&s.time-action.time<=windup+1e-8;
      if(newAction){
        const dx = action.x - u.x, dz = action.z - u.z;
        if(u.hero==='bloom'&&u.dest)v.facing=Math.atan2(u.dest.x-u.x,u.dest.z-u.z);
        else if (Math.hypot(dx, dz) > .001) v.facing = Math.atan2(dx,dz);
        if(!(action.ability==='e'&&u.hero==='ranger'&&reducedMotion.matches))v.model?.play(action.kind,action.ability);
        if (action.kind === 'attack') v.minion?.attack();
      }
      v.actionSequence=action?.sequence;
      if(!v.vault&&!releasing&&!newAction&&u.dest&&Math.hypot(u.dest.x-u.x,u.dest.z-u.z)>.001)
        v.facing=Math.atan2(u.dest.x-u.x,u.dest.z-u.z);
      else if (!v.vault&&!releasing&&!newAction&&displaced) v.facing = Math.atan2(dx, dz);
      else if (!v.vault&&!releasing&&!newAction&&!moving&&target) v.facing = Math.atan2(target.x - u.x, target.z - u.z);
      const rotationDelta = Math.atan2(Math.sin(v.facing - v.body.rotation.y), Math.cos(v.facing - v.body.rotation.y));
      v.body.rotation.y += rotationDelta * smoothing(releasing?31:u===player?27:17,frame);
      // Windup starts on the final approach tick, before locomotion's 60 ms grace expires.
      const planted=u.hero==='bloom'&&!!u.bloomStrike&&!u.dest;
      const running=u.slowMultiplier!==0&&!planted&&(moving||!!u.dest)&&u.playerOrder!=='hold';
      const lean=running&&v.model&&!reducedMotion.matches&&!v.vault?THREE.MathUtils.clamp(-rotationDelta*.06,-.095,.095):0;
      v.body.rotation.z += (lean-v.body.rotation.z)*smoothing(16,frame);
      const stationaryPlayer=u===player&&!u.dest&&u.playerOrder!=='attack';
      const pos=v.locomotion.visualPosition(stationaryPlayer?1:tickFraction,u.dest,u.dest?moveSpeed(u):0);
      let renderDx = frame>0?pos.x-v.root.position.x:0;
      let renderDz = frame>0?pos.z-v.root.position.z:0;
      if(v.vault&&frame>0){
        v.vault.age+=frame;
        const t=Math.min(1,v.vault.age/v.vault.duration), eased=t*(2-t);
        renderDx=v.vault.x+(u.x-v.vault.x)*eased-v.root.position.x;
        renderDz=v.vault.z+(u.z-v.vault.z)*eased-v.root.position.z;
        if(t===1)v.vault=undefined;
      }
      v.root.position.x += renderDx;
      v.root.position.z += renderDz;
      const speed = frame > 0 ? Math.hypot(renderDx, renderDz) / frame : 0;
      v.speed += (speed - v.speed) * smoothing(20,frame);
      if(v.model){v.model.update(running?'run':'idle',frame,gaitRate(v.speed,u.hero==='bloom'?6.55:5.6));}
      else if (v.minion) {
        v.minion.update(v.speed,frame);
      }
      if (v.glow) { v.glow.rotation.y += frame * .8; v.glow.position.y += Math.sin(elapsed * 2 + u.id) * frame * .08; }
      v.bar.quaternion.copy(camera.quaternion);
      const width = u.kind === 'core' ? 3 : u.kind === 'tower' ? 2.45 : u.kind === 'minion' ? .88 : u.hero === 'guardian' ? 1.9 : 1.65;
      const hp = Math.max(0, Math.min(1, u.hp / u.maxHp));
      v.health.scale.x = width * hp; v.health.position.x = -width * (1 - hp) / 2;
      const hitTime=latestHits.get(u.id);
      v.hit.visible=hitTime!==undefined;
      if(hitTime!==undefined)v.hit.scale.x=width*(1-(s.time-hitTime)/.15);
      if(v.slow)v.slow.visible=u.slowUntilTick!==undefined&&s.tick<=u.slowUntilTick;
      if (v.mana) { const mana = Math.max(0, Math.min(1, u.mana / u.maxMana)); v.mana.scale.x = width * mana; v.mana.position.x = -width * (1 - mana) / 2; }
    }
    for (const [id, v] of visuals) if (!unitsById.has(id)) { v.model?.dispose(); scene.remove(v.root); visuals.delete(id); }
    const locked=player?.alive&&player.playerOrder==='attack'&&player.target!==null
      ?unitsById.get(player.target):undefined;
    pursuit.visible=!!locked?.alive;
    if(locked?.alive){
      const point=visuals.get(locked.id)?.root.position??locked;
      pursuit.position.set(point.x,0,point.z);
      pursuit.rotation.y=reducedMotion.matches?0:elapsed*.85;
      pursuit.scale.setScalar(locked.kind==='tower'?1.7:locked.kind==='minion' ? .7:1);
    }
    destination.visible = !!player?.alive && !!player.dest;
    selection.visible = !!player?.alive;
    if (player) { const position = visuals.get(player.id)?.root.position ?? player; selection.position.set(position.x, 0, position.z); selection.scale.setScalar(reducedMotion.matches ? 1 : 1 + Math.sin(elapsed * 3) * .025); }
    if (player?.dest) { destination.position.set(player.dest.x, 0, player.dest.z); destination.rotation.y = elapsed * .6; destination.scale.setScalar(1 + Math.sin(elapsed * 6) * .07); }
    abilityAim.update(s,player,aim);
    projectileView.update(s.projectiles,s.tick,frame,s.effects,projectileRelease);
    combatFx.update(s.effects,frame,s.playerId);
    camera.updateMatrixWorld();
    damageNumbers.update(s.damageEvents,s.time,frame,camera,container.clientWidth,container.clientHeight);
    renderer.render(scene, camera);
    if(player)portrait.update(models,player,s.time,reducedMotion.matches);
  }
  return {
    update,
    showHero,prepare,
    importModel(hero,data){return models.import(hero,data);},
    setQuality(value,level=0){
      const preset=graphicsPreset(value,level);renderer.setPixelRatio(Math.min(window.devicePixelRatio,preset.pixelRatio));
      renderer.shadowMap.enabled=preset.shadows;sun.shadow.mapSize.set(preset.shadowSize,preset.shadowSize);
      sun.shadow.map?.dispose();sun.shadow.map=null;renderer.shadowMap.needsUpdate=true;resize();
    },
    pick(clientX, clientY) {
      const rect = renderer.domElement.getBoundingClientRect(); mouse.set((clientX - rect.left) / rect.width * 2 - 1, -(clientY - rect.top) / rect.height * 2 + 1);
      ray.setFromCamera(mouse, camera); ray.ray.intersectPlane(ground, intersection);
      return { x: THREE.MathUtils.clamp(intersection.x, -36, 36), z: THREE.MathUtils.clamp(intersection.z, -8, 8) };
    },
    zoom(delta) { distance = THREE.MathUtils.clamp(distance + delta * .018, 28, 65); },
    dispose() { disposed = true; tower?.dispose(); abilityAim.dispose(); projectileView.dispose(); combatFx.dispose(); damageNumbers.dispose(); laneMinions.dispose(); portrait.dispose();showcase.dispose(); visuals.forEach(v=>v.model?.dispose()); models.dispose(); bloomMaterials.forEach(m=>m.dispose()); observer.disconnect(); groundArt.dispose(); keyline.dispose(); brass.dispose(); leaves.dispose(); rocks.dispose(); geometries.forEach(g => g.dispose()); mats.forEach(m => m.dispose()); [hpBg, hpAlly, hpEnemy, manaMaterial, hitMaterial, slowMaterial].forEach(m => m.dispose()); renderer.dispose(); renderer.domElement.remove(); }
  };
}
