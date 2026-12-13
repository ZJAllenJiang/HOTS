import * as THREE from 'three';

// Bake all inlaid stone, chipped edges and shoreline detail once. World units
// map directly to canvas coordinates so the compass stays on the lane origin.
function surface(width: number, height: number, density: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width * density;
  canvas.height = height * density;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.scale(density, density);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 2;
  return {ctx, map};
}

function polygon(ctx: CanvasRenderingContext2D, color: string, ...corners: number[]) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < corners.length; i += 2) ctx.lineTo(corners[i], corners[i + 1]);
  ctx.closePath();
  ctx.fill();
}

function compass(ctx: CanvasRenderingContext2D) {
  const tau = Math.PI * 2;
  function circle(radius: number, fill: string, edge: string, width: number) {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, tau);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = width;
    ctx.strokeStyle = edge;
    ctx.stroke();
  }
  ctx.save();
  circle(5.58, '#435566','#2c3e50',.15);
  circle(5.47, '#354958','#8f856f',.07);
  circle(5.04, '#3d5261','#706d62',.06);
  circle(4.22, '#354d5c','#887e67',.05);
  circle(2.67, '#384f5c','#907f67',.07);
  for (let i = 0; i < 72; i++) {
    ctx.fillStyle = i % 3 ? '#756e5f' : '#a3906f';
    ctx.fillRect(-.024, 5.13, .048, i % 3 ? .13 : .26);
    if (i % 3 === 0) {
      polygon(ctx, '#627079', 0, 4.39, .13, 4.65, 0, 4.89, -.13, 4.65);
      ctx.fillStyle = '#273e4c';
      ctx.fillRect(-.024, 2.73, .048, 1.44);
    }
    ctx.rotate(tau / 72);
  }
  for (let i = 0; i < 8; i++) {
    const length = i % 2 ? 3.33 : 4.82;
    polygon(ctx,'#293f4d',0,length+.1,-.71,1.35,0,.42,.71,1.35);
    polygon(ctx,'#8f8267',0,length,-.59,1.35,0,.55);
    polygon(ctx,'#615e52',0,length,.59,1.35,0,.55);
    ctx.rotate(tau / 8);
  }
  circle(1.08, '#293d4c','#938364',.08);
  polygon(ctx,'#648285',0,.84,-.48,0,0,-.84,.48,0);
  polygon(ctx,'#384f59',0,.84,.48,0,0,-.84);
  ctx.restore();
}

export function createHarborGround() {
  const {ctx, map: paving} = surface(78, 18, 36);
  const {ctx: sea, map: water} = surface(128, 96, 12);
  let seed = 98281;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  ctx.fillStyle = '#23323c';
  ctx.fillRect(-39,-9,78,18);
  for (let row = 0; row < 16; row++) {
    const y = -8.8 + row * 1.1;
    for (let x = -42 + 2 * random(); x < 39;) {
      const w = 1.36 + 1.7 * random(), cut = .05 + random() * .22;
      const hue = 194 + random() * 22;
      const tone = 30 + random() * 6 - Math.abs(y) * .55;
      polygon(ctx, `hsl(${hue} 15% ${tone}%)`, x+.03,y+cut,x+cut,y+.025,x+w-.12,y+.025,
        x+w-.03,y+.13,x+w-.03,y+.98,x+w-.15,y+1.08,x+.12,y+1.08,x+.03,y+.95);
      polygon(ctx,'#d3d2ba33',x+.03,y+cut,x+cut,y+.025,x+w-.12,y+.025,x+w-.3,y+.071,x+cut,y+.084,x+.09,y+cut+.04,x+.03,y+.83);
      polygon(ctx,'#14263152',x+.12,y+1.08,x+w-.15,y+1.08,x+w-.03,y+.98,x+w-.03,y+.23,x+w-.12,y+.87,x+w-.24,y+1);
      if (random() < .2) {
        polygon(ctx,'#18293585',x+.38,y,x+.68,y+.3,x+.51,y+.45,x+.86,y+.72,x+.43,y+.46,x+.61,y+.3,x+.3,y);
      }
      x += w;
    }
  }
  for (const sign of [-1,1]) {
    ctx.save();
    ctx.scale(1,sign);
    ctx.fillStyle = '#273d47';
    ctx.fillRect(-39,7.18,78,.54);
    ctx.fillStyle = '#918064';
    ctx.fillRect(-39,7.19,78,.055);
    ctx.fillRect(-39,7.64,78,.055);
    for (let x = -38; x < 39; x += 2) {
      polygon(ctx,'#958564',x-.29,7.44,x,7.24,x+.29,7.44,x,7.64);
      polygon(ctx,'#415967',x-.15,7.44,x,7.33,x+.15,7.44,x,7.55);
    }
    const shade = ctx.createLinearGradient(0,5,0,8.65);
    shade.addColorStop(0,'#101c2a00');
    shade.addColorStop(1,'#0b172a95');
    ctx.fillStyle = shade;
    ctx.fillRect(-39,5,78,4);
    ctx.restore();
  }
  compass(ctx);
  // Low-frequency stains break up the grid, fine speckles suggest worn stone.
  for (let i = 0; i < 220; i++) {
    const x = random()*78-39, z = random()*18-9, r = random()*3+.4;
    const stain = ctx.createRadialGradient(x,z,0,x,z,r);
    stain.addColorStop(0,i%2?'#0f193629':'#a5967519');
    stain.addColorStop(1,'#50646700');
    ctx.fillStyle = stain;
    ctx.fillRect(x-r,z-r,r*2,r*2);
  }
  ctx.fillStyle = '#e9dcc421';
  for (let i = 0; i < 14000; i++) ctx.fillRect(random()*78-39,random()*18-9,.03+random()*.1,.05);
  const depth = sea.createLinearGradient(0,-44,0,44);
  for (const [offset,color] of [[0,'#0e2131'],[.3,'#194854'],[.39,'#2b696c'],[.5,'#112e42'],[.61,'#27575c'],[.8,'#12293d'],[1,'#0e2031']] as const) {
    depth.addColorStop(offset,color);
  }
  sea.fillStyle = depth;
  sea.fillRect(-64,-48,128,96);
  for (let i = 0; i < 7500; i++) {
    const x = random()*112-56, z = random()*76-38;
    const width = .25 + random() * 2.2;
    polygon(sea,i%3?'#91c7c528':'#061e3844',x,z,x+width*.76,z-.13,x+width,z-.06,x+width*.3,z+.07);
  }
  return {paving, water, dispose() { paving.dispose(); water.dispose(); }};
}
