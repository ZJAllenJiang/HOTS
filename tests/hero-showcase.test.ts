import {expect, it, vi} from 'vitest';
import * as THREE from 'three';
import {HeroShowcase} from '../src/hero-showcase';
import type {Hero} from '../src/contracts';

it('keeps the static fallback until the hero loads and releases replaced previews', () => {
  const showcase = new HeroShowcase();
  const root = new THREE.Group();
  const update = vi.fn();
  const dispose = vi.fn(() => root.removeFromParent());
  const model = {root, update, dispose, play: vi.fn()};
  let loaded = false;
  const instantiate = vi.fn((hero: Hero) => loaded && hero === 'frost' ? model : null);
  expect(showcase.select('frost', {instantiate})).toBe(false);
  loaded = true;
  showcase.invalidate('frost');
  expect(showcase.select('frost', {instantiate})).toBe(true);
  expect(root.parent).toBe(showcase.scene);
  showcase.resize(420, 550);
  showcase.update(.05, true);
  expect(update).toHaveBeenLastCalledWith('idle', 0);
  showcase.update(.05, false);
  expect(update).toHaveBeenLastCalledWith('idle', .05);
  expect(showcase.select('guardian', {instantiate})).toBe(false);
  expect(root.parent).toBeNull();
  expect(dispose).toHaveBeenCalledOnce();
});

it('lets a player orbit and inspect the actual model even with idle motion disabled', () => {
  const stage = new HeroShowcase();
  const root = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1,2.6,1), new THREE.MeshBasicMaterial());
  body.position.y = 1.3;
  root.add(body);
  const model = {root, update:vi.fn(), dispose:vi.fn(),play:vi.fn()};
  stage.select('ranger',{instantiate:()=>model});
  stage.resize(500,400);
  stage.update(0,true,{yaw:0,close:false});
  const full = stage.camera.position.clone();
  stage.update(0,true,{yaw:Math.PI,close:true});
  expect(stage.camera.position.z).toBeLessThan(0);
  expect(Math.abs(stage.camera.position.z)).toBeLessThan(full.z);
  expect(stage.camera.position.y).toBeGreaterThan(full.y);
  expect(stage.scene.children).toContain(root);
  stage.dispose();
  body.geometry.dispose();
  body.material.dispose();
});
