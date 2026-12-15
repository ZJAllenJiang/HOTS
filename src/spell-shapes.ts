import * as THREE from 'three';

const TAU = 2 * Math.PI;
type Vertex = [x:number, y:number, z:number, alpha:number, color?:number];

/** All vertices in a strip carry their own tint and falloff. A whole bundle
 * of ribbons or glints shares a draw, without texture reads or bloom passes. */
class Strips {
  private positions:number[]=[];
  private colors:number[]=[];
  private indices:number[]=[];
  private tint=new THREE.Color();

  add(steps:number, lanes:number, sample:(t:number,lane:number)=>Vertex) {
    for(let i=0;i<=steps;i++) for(let j=0;j<lanes;j++) {
      const [x,y,z,alpha,color=0xffffff]=sample(i/steps,j);
      const n=this.positions.length/3;
      this.positions.push(x,y,z);
      const c=this.tint.setHex(color);
      this.colors.push(c.r,c.g,c.b,alpha);
      if(i && j) this.indices.push(n-lanes-1,n-1,n, n-lanes-1,n,n-lanes);
    }
  }

  finish() {
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(this.positions,3));
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(this.colors,4));
    geometry.setIndex(this.indices);
    return geometry;
  }
}

// XY profiles lie flat when turned down around X. The outermost radius is 1.
function radial(profile: [radius:number, alpha:number][]) {
  const strip=new Strips();
  strip.add(80,profile.length,(t,j)=>{
    const [r,a]=profile[j];
    return [Math.cos(TAU*t)*r,Math.sin(TAU*t)*r,0,a];
  });
  return strip.finish();
}

function currents(count:number) {
  const strip=new Strips();
  for(let i=0;i<count;i++) {
    strip.add(32,4,(t,j)=>{
      const angle=(i+t*.91)*TAU/count;
      const width=(.04+.96*Math.sin(Math.PI*t))*(i%2?.6:1);
      const radius=.74+t*.21+[0,.09,.13,.18][j]*width;
      return [Math.cos(angle)*radius,Math.sin(angle)*radius,0,[0,.25,1,0][j]*Math.pow(t,.6)];
    });
  }
  return strip.finish();
}

// Two crossed strips, with a white-hot core and soft colored edges.
function shaft(tint:number, flare:boolean) {
  const strip=new Strips();
  for(const yaw of [0,Math.PI/2]) {
    strip.add(12,7,(t,j)=>{
      const width=flare ? (.16+.84*t) : (.16+.84*(1-t));
      const x=[-1,-.3,-.07,0,.07,.3,1][j]*width;
      const fade=Math.min(1,t*20)*Math.pow(1-t,1.35);
      return [Math.cos(yaw)*x,t*2,Math.sin(yaw)*x,[0,.17,.66,1,.66,.17,0][j]*fade,j===3?0xffffff:tint];
    });
  }
  return strip.finish();
}

function prism() {
  const strip=new Strips();
  // Separate facets keep the hard refraction seams and a clear cyan leading tip.
  for(let face=0;face<5;face++) {
    strip.add(3,2,(t,j)=>{
      const k=Math.round(t*3);
      const a=(face+j)*TAU/5;
      const r=[.58,1,.64,0][k];
      const color=[0x5134c7,0x366dff,0x75eaff,0xffffff][k];
      return [Math.cos(a)*r,t*2,Math.sin(a)*r,[.12,.84,.98,.75][k],
        face%2===0||k===3?color:[0x4130a1,0x65beff,0xd6ffff][k]];
    });
  }
  return strip.finish();
}

// One mesh of tiny tapered rays. The gaps leave actors and health bars readable.
function glints(count:number, cross=false) {
  const strip=new Strips();
  for(let i=0;i<count;i++){
    const angle=i*2.399963;
    const r=.25+.7*((i*7)%count)/count;
    const x=Math.cos(angle)*r,z=Math.sin(angle)*r,y=.08+(i*11%17)/18;
    for(let axis=0;axis<2;axis++)strip.add(2,3,(t,j)=>{
      const size=cross?(axis===0?.098:.27):.125;
      const u=(t-.5)*size,v=(j-1)*(cross?.026:.018);
      const a=cross?axis*Math.PI/2:angle+axis*Math.PI/2;
      return [x+Math.cos(a)*u-Math.sin(a)*v,y+Math.sin(a)*u+Math.cos(a)*v,z-Math.sin(a)*u*.68,
        t===.5?(j===1?1:0):(cross&&j===1?.6:0)];
    });
  }
  return strip.finish();
}

function slipstream() {
  const strip=new Strips();
  for(const side of [-1,1]) {
    strip.add(28,4,(t,j)=>{
      const swing=Math.sin(t*Math.PI);
      const x=side*(.13+swing*.56+Math.sin(t*TAU)*.11+(j-1)*.115);
      return [x,.14+swing*.34,t,[0,1,.28,0][j]*swing];
    });
  }
  return strip.finish();
}

// Ultimate accents are single, branched meshes so the pattern can be read at
// match zoom without a separate draw call per ray, fragment or ribbon.
function sunburst(){
  const strip=new Strips();
  for(let i=0;i<16;i++){
    const a=i*TAU/16;
    strip.add(3,5,(t,j)=>{
      const r=(.13+t*.85)*(i%2?.58:1);
      const w=(j-2)*[.004,.043,.014,0][Math.round(t*3)];
      return [Math.cos(a)*r-Math.sin(a)*w,Math.sin(a)*r+Math.cos(a)*w,0,
        [0,.24,.9,.24,0][j]*Math.sin(t*Math.PI),0xffcc68];
    });
  }
  return strip.finish();
}

function fissures(){
  const strip=new Strips();
  for(let i=0;i<8;i++){
    const a=TAU*(i+.17)/8;
    for(const fork of [-1,0,1]){
      strip.add(6,3,(t,j)=>{
        const r=fork===0?.08+.87*t:.35+.41*t;
        const deviation=(fork===0?.035:.019)*Math.sin(Math.round(t*6)*7.8+i*2.7);
        const x=deviation+fork*.24*t+(j-1)*.023*(1-t);
        return [Math.cos(a)*r-Math.sin(a)*x,Math.sin(a)*r+Math.cos(a)*x,0,
          j===1?(fork===0?.94:.59)*(1-t*t):0,0x99eaff];
      });
    }
  }
  return strip.finish();
}

function orbits(){
  const strip=new Strips();
  for(let i=0;i<3;i++){
    strip.add(60,3,(t,j)=>{
      const a=TAU*t, angle=i*Math.PI/3+.21;
      const w=(j-1)*.024;
      const u=Math.cos(a)*(.95+w), v=Math.sin(a)*(.31+w);
      return [Math.cos(angle)*u-Math.sin(angle)*v,Math.sin(angle)*u+Math.cos(angle)*v,
        .08+.08*Math.sin(a),j===1?.22+.74*Math.pow(Math.cos(a),4):0,0xaaffef];
    });
  }
  return strip.finish();
}

export function spellShapes() {
  return {
    sun:sunburst(), cracks:fissures(), stars:orbits(),
    edge:radial([[.84,0],[.972,.28],[.983,1],[1,.95]]),
    wash:radial([[0,.54],[.25,.24],[.7,.27],[.92,.86],[1,0]]),
    wave:radial([[.54,0],[.87,.12],[.95,.29],[.972,.68],[1,0]]),
    bloom:radial([[0,1],[.1,.81],[.23,.45],[.5,.12],[1,0]]),
    currents:currents(3), crescent:currents(1),
    light:shaft(0xffaa30,true), streak:shaft(0x58ffe0,false),
    prism:prism(), dust:glints(23), healing:glints(11,true), wake:slipstream(),
  };
}
