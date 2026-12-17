import * as THREE from 'three';
import type { Effect, Projectile } from './contracts';
import { PROJECTILE_RULES } from './projectiles';

interface BoltView {
  root: THREE.Group;
  charge: THREE.Group;
  bolt: THREE.Group;
  wake: THREE.Mesh;
  iris: THREE.Mesh;
  from: THREE.Vector3;
  target: THREE.Vector3;
  tick: number;
  blend: number;
  origin: THREE.Vector3;
  releaseOffset: THREE.Vector3;
  launched: boolean;
  releaseAge: number;
  terminalAge?: number;
  terminalTrail: THREE.Mesh;
}

export type ProjectileReleasePosition = (projectile: Readonly<Projectile>) =>
  {x: number; y: number; z: number} | undefined;

const TICK_DURATION = .05;
const RELEASE_BLEND_DISTANCE = 2.4;
const CONTACT_TRAIL_DURATION = .1;

function material(color: number, opacity = 1) {
  return new THREE.MeshBasicMaterial({
    color, opacity, toneMapped: false, transparent: opacity < 1, depthWrite: opacity === 1,
  });
}

// One shared texture per motif. No offscreen canvas, texture uploads or particle
// allocations in the animation loop. The top of a horizontal quad points along -Z.
function lightMap(sample: (x: number, v: number) => [number, number, number, number]) {
  const size = 128;
  const pixels = new Uint8ClampedArray(size * size * 4);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      pixels.set(sample(2 * (i + .5) / size - 1, (j + .5) / size), 4 * (i + size * j));
    }
  }
  const map = new THREE.DataTexture(new Uint8Array(pixels.buffer), size, size);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

function flareMap() {
  return lightMap((x, v) => {
    const z = 2 * v - 1;
    const halo = Math.exp(-4.8 * (x*x + z*z));
    const rays = Math.exp(-34 * Math.abs(x*z) - 2.6 * (Math.abs(x) + Math.abs(z)));
    return [255, 255, 255, 105 * halo + 210 * rays];
  });
}

function wakeMap(ice: boolean) {
  // The soft envelope carries colour at arena scale. The brighter centre and
  // two fine, unequal filaments keep the direction clear over pale paving.
  const band = (x: number, width: number) => Math.exp(-((x / width) ** 2));
  return lightMap((x, t) => {
    const taper = 1 - t;
    const spread = .45 + .55 * taper;
    const bend = ice ? .42 - .32*t : .21 + .23 * Math.sin(5*t);
    const line = band(x, spread * .115);
    const mist = band(x, spread * .54);
    const rails = band(x - bend, .06) + band(x + bend * .86, .055) * taper;
    const opacity = (line * .8 + mist * .48 + rails * .64) * taper ** 1.35;
    const hot = line * taper;
    return ice
      ? [95 + 78*t + 100*hot, 209 - 135*t + 64*hot, 255, 255*opacity]
      : [36 + 211*hot, 243, 176 + 30*t, 255*opacity];
  });
}

function light(color: number, map: THREE.Texture) {
  return new THREE.MeshBasicMaterial({
    color, map, toneMapped: false, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
}

/** Interpolates authoritative projectile positions for display. */
export class ProjectileView {
  private readonly views = new Map<number, BoltView>();
  private readonly active = new Set<number>();
  private readonly geometry = {
    crystal: new THREE.OctahedronGeometry(1),
    shaft: new THREE.CylinderGeometry(1, 1, 1, 6),
    plane: new THREE.PlaneGeometry(1, 1),
    arc: new THREE.RingGeometry(.9, 1, 20, 1, 0, Math.PI * .72),
  };
  private readonly maps = { flare: flareMap(), frost: wakeMap(true), ranger: wakeMap(false) };
  private readonly materials = {
    ice: material(0x8071f0),
    iceCore: material(0xdfffff),
    iceGlow: light(0x809bff, this.maps.flare),
    arrow: material(0xffefb1),
    wind: material(0x32d6ab),
    windGlow: light(0x6fffcf, this.maps.flare),
    frost: light(0xffffff, this.maps.frost),
    ranger: light(0xffffff, this.maps.ranger),
    iceThread: material(0xa4bfff, .54),
    windThread: material(0xa6f4c0, .54),
    ally: material(0x56dcff),
    enemy: material(0xff7690),
  };

  constructor(private scene: THREE.Scene) {}

  private create(projectile: Projectile, tick: number): BoltView {
    const root = new THREE.Group();
    const bolt = new THREE.Group();
    const charge = new THREE.Group();
    root.add(bolt, charge);
    const frost = projectile.hero === 'frost';
    const team = projectile.team === 0 ? this.materials.ally : this.materials.enemy;
    const add = (
      parent: THREE.Group,
      geo: THREE.BufferGeometry,
      mat: THREE.MeshBasicMaterial,
      x: number, y: number, z: number, sx: number, sy: number, sz: number,
    ) => {
      const part = new THREE.Mesh(geo, mat);
      part.position.set(x, y, z);
      part.scale.set(sx, sy, sz);
      parent.add(part);
      return part;
    };
    const { crystal, plane, arc, shaft } = this.geometry;
    const rim = frost ? this.materials.ice : this.materials.wind;
    const core = frost ? this.materials.iceCore : this.materials.arrow;
    const glow = frost ? this.materials.iceGlow : this.materials.windGlow;

    const wake = add(bolt, plane, this.materials[projectile.hero], 0, 0, 0, 1.72, 1, 1);
    wake.name = 'comet-wake';
    wake.visible = false;
    wake.rotation.x = -Math.PI / 2;
    add(bolt, plane, glow, 0, .12, .06, 2.6, 2.6, 1).rotation.x = -Math.PI / 2;
    // A faceted violet shell for the prism, a slimmer jade profile for the scout.
    const shell = add(bolt, crystal, rim, 0, 0, -.08, frost ? .4 : .26, .24, .77);
    shell.rotation.z = frost ? Math.PI / 4 : 0;
    add(bolt, crystal, core, 0, .105, .22, frost ? .24 : .15, .22, .68);
    add(bolt, crystal, team, 0, .04, -.57, .32, .15, .28);

    add(charge, crystal, core, 0, 0, 0, .42, .42, .6).rotation.z = frost ? Math.PI / 4 : 0;
    add(charge, plane, glow, 0, .09, 0, 3.8, 3.8, 1).rotation.x = -Math.PI / 2;
    const iris = add(charge, arc, team, 0, 0, 0, 1, 1, 1);
    iris.rotation.x = -Math.PI / 2;
    // A second opposing arc shares the same contraction and team colour.
    const opposite = new THREE.Mesh(arc, team);
    opposite.rotation.z = Math.PI;
    iris.add(opposite);

    // The last visible sample can lag contact by one tick. Preserve that final
    // segment on the same frame as authoritative hit feedback.
    const terminalTrail = add(root, shaft, frost ? this.materials.iceThread : this.materials.windThread, 0, 0, 0, .055, 1, .055);
    terminalTrail.rotation.x = Math.PI / 2;
    terminalTrail.visible = false;
    root.position.set(projectile.x, 1.2, projectile.z);
    root.rotation.y = Math.atan2(projectile.dirX, projectile.dirZ);
    this.scene.add(root);
    return {
      root, charge, bolt, wake, iris, terminalTrail,
      from: root.position.clone(), target: root.position.clone(), origin: root.position.clone(),
      releaseOffset: new THREE.Vector3(), tick, blend: 1,
      launched: tick > projectile.launchTick, releaseAge: 0,
    };
  }

  update(
    projectiles: readonly Projectile[], tick: number, dt: number,
    effects: readonly Effect[] = [], releasePosition?: ProjectileReleasePosition,
  ): void {
    const frame = Math.max(0, dt);
    this.active.clear();
    for (const projectile of projectiles) {
      this.active.add(projectile.id);
      let view = this.views.get(projectile.id);
      if (!view) {
        view = this.create(projectile, tick);
        this.views.set(projectile.id, view);
      }
      const waiting = tick < projectile.launchTick;
      if (waiting) {
        if (view.tick !== tick) {
          view.tick = tick;
          view.blend = 0;
        }
        view.blend = Math.min(1, view.blend + frame / TICK_DURATION);
        const release = releasePosition?.(projectile);
        if (release) view.root.position.set(release.x, release.y, release.z);
        else view.root.position.set(projectile.x, 1.2, projectile.z);
        view.releaseOffset.copy(view.root.position).sub(view.origin);
        view.from.copy(view.root.position);
        view.target.copy(view.root.position);
      } else {
        const releasing = !view.launched;
        if (releasing) {
          view.launched = true;
          view.releaseAge = 0;
          // Sample the committed release pose, not the preceding windup frame.
          const release = tick === projectile.launchTick ? releasePosition?.(projectile) : undefined;
          if (release) {
            view.root.position.set(release.x, release.y, release.z);
            view.releaseOffset.copy(view.root.position).sub(view.origin);
          }
        } else view.releaseAge += frame;
        if (view.tick !== tick || releasing) {
          view.from.copy(view.root.position);
          view.target.set(projectile.x, 1.2, projectile.z);
          // A weapon release joins the authoritative path gradually, avoiding
          // a jump back to the caster's centre on the launch tick.
          const travel = view.target.distanceTo(view.origin);
          view.target.addScaledVector(view.releaseOffset, Math.max(0, 1 - travel / RELEASE_BLEND_DISTANCE));
          view.tick = tick;
          view.blend = 0;
        }
        view.blend = Math.min(1, view.blend + frame / TICK_DURATION);
        view.root.position.lerpVectors(view.from, view.target, view.blend);
      }
      view.charge.visible = waiting;
      view.bolt.visible = !waiting;
      // Unfold the travelling silhouette out of the same release focus.
      view.bolt.scale.setScalar(.65 + .35 * Math.min(1, view.releaseAge / .08));
      if (waiting) {
        const duration = PROJECTILE_RULES.windupTicks;
        const windup = THREE.MathUtils.clamp(1 - (projectile.launchTick - tick - view.blend) / duration, 0, 1);
        const focus = .42 + .34 * windup;
        view.charge.scale.setScalar(focus);
        view.charge.rotation.y = windup * Math.PI * .74;
        view.iris.scale.setScalar((.83 - .43 * windup) / focus);
      } else {
        // Grow out of the release point, never projecting a full tail behind
        // the caster. The existing contact collapse also shortens this quad.
        const travel = Math.max(0, tick - projectile.launchTick - 1 + view.blend)
          * TICK_DURATION * PROJECTILE_RULES.speed;
        const length = Math.min(travel, projectile.hero === 'frost' ? 3.6 : 4.2);
        view.wake.visible = length > .001;
        view.wake.scale.y = length / view.bolt.scale.y;
        view.wake.position.z = -view.wake.scale.y / 2;
      }
    }
    for (const [id, view] of this.views) {
      if (this.active.has(id)) continue;
      if (view.terminalAge === undefined) {
        const contact = effects.find(effect => effect.projectileId === id);
        if (contact) {
          const distance = Math.hypot(contact.x - view.root.position.x, contact.z - view.root.position.z);
          if (distance > .001) view.root.rotation.y = Math.atan2(contact.x - view.root.position.x, contact.z - view.root.position.z);
          view.root.position.set(contact.x, 1.2, contact.z);
          view.charge.visible = false;
          view.bolt.visible = true;
          view.bolt.scale.setScalar(.65);
          view.terminalTrail.visible = distance > .001;
          view.terminalTrail.position.z = -distance / 2;
          view.terminalTrail.scale.set(.055, distance, .055);
          view.terminalAge = 0;
          continue;
        }
      } else {
        view.terminalAge += frame;
        if (view.terminalAge < CONTACT_TRAIL_DURATION) {
          const fade = 1 - view.terminalAge / CONTACT_TRAIL_DURATION;
          view.terminalTrail.scale.x = view.terminalTrail.scale.z = .055 * fade;
          view.bolt.scale.setScalar(.65 * fade);
          continue;
        }
      }
      this.scene.remove(view.root);
      this.views.delete(id);
    }
  }

  clear(): void {
    for (const view of this.views.values()) this.scene.remove(view.root);
    this.views.clear();
    this.active.clear();
  }

  dispose(): void {
    this.clear();
    for (const geo of Object.values(this.geometry)) geo.dispose();
    for (const mat of Object.values(this.materials)) mat.dispose();
    for (const map of Object.values(this.maps)) map.dispose();
  }
}
