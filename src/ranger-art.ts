import * as THREE from 'three';
import {mergeGeometries,mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js';
import type {ModelInstance} from './model-assets';

// Coastal pathfinder. Fabric, cast brass, sea glass, and oiled leather form the silhouette.
export const RANGER_PALETTE = {
  slate: 0x344a54, ink: 0x152631, petrol: 0x26746d, teal: 0x4c9a8e,
  ivory: 0xc2c1aa, pale: 0xe4e5d6, leather: 0x4e3930, brass: 0x9d7849,
  braid: 0xb9c3bf, hair: 0xd2d5c8, skin: 0xbb8269, skinLight: 0xcf9778,
  glass: 0x6cf2d0, lantern: 0xffc471, stitching: 0xca9b5b,
};
type V = [number, number, number];
type Part = {geometry: THREE.BufferGeometry; color?: number; p: V; s: V; r?: V};
export const RANGER_STRIDE_HZ = 2.15;
const TAU = Math.PI * 2;
const THIGH = .56, SHIN = .535, ANKLE = .108;

/** Elliptical section lofts form continuous tailored volumes, with rounded shoulder/knee seams. */
function loft(rings: readonly (readonly [number, number, number, number])[], sides = 16) {
  const positions: number[] = [], indices: number[] = [];
  rings.forEach(([y, width, depth, z]) => {
    for (let i = 0; i < sides; i++) {
      const angle = i / sides * TAU;
      positions.push(Math.cos(angle) * width, y, Math.sin(angle) * depth + z);
    }
  });
  for (let row = 0; row < rings.length - 1; row++) for (let i = 0; i < sides; i++) {
    const a = row * sides + i, b = row * sides + (i + 1) % sides, c = a + sides, d = b + sides;
    indices.push(a, c, b, b, c, d);
  }
  for (let i = 1; i < sides - 1; i++) {
    indices.push(0, i, i + 1);
    const end = (rings.length - 1) * sides; indices.push(end, end + i + 1, end + i);
  }
  if (rings[rings.length - 1][0] < rings[0][0]) for (let i = 0; i < indices.length; i += 3) [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); geometry.setIndex(indices);
  geometry.computeVertexNormals(); return geometry;
}
function plaque(outline: readonly (readonly [number, number])[], depth = .04, bevel = .015) {
  const shape = new THREE.Shape(); shape.moveTo(...outline[0]);
  outline.slice(1).forEach(point => shape.lineTo(...point)); shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {depth, bevelEnabled: true, bevelSegments: 2, bevelSize: bevel, bevelThickness: bevel, curveSegments: 3});
  geometry.translate(0, 0, -depth / 2); return geometry;
}

export function createRangerArt() {
  const C = RANGER_PALETTE;
  const surface = new THREE.MeshStandardMaterial({vertexColors: true, roughness: .77, metalness: .08});
  const luminous = new THREE.MeshStandardMaterial({color: C.glass, emissive: C.glass, emissiveIntensity: .65, roughness: .3, metalness: .25});
  const lamplight = new THREE.MeshStandardMaterial({color: C.lantern, emissive: C.lantern, emissiveIntensity: .45, roughness: .42});
  const sphere = new THREE.SphereGeometry(1, 16, 10);
  const tube = new THREE.CylinderGeometry(1, 1, 1, 8);
  const gem = new THREE.OctahedronGeometry(1);
  const temporaries: THREE.BufferGeometry[] = [sphere, tube, gem];
  const geometries: THREE.BufferGeometry[] = [];
  const shape = (g: THREE.BufferGeometry) => {temporaries.push(g); return g;};
  const part = (geometry: THREE.BufferGeometry, color: number | undefined, p: V, s: V = [1, 1, 1], r?: V): Part => ({geometry, color, p, s, r});
  function bake(parts: Part[]) {
    const transform = new THREE.Object3D();
    const pieces = parts.map(spec => {
      const geometry = spec.geometry.index ? spec.geometry.toNonIndexed() : spec.geometry.clone();
      transform.position.set(...spec.p); transform.scale.set(...spec.s); transform.rotation.set(...(spec.r ?? [0, 0, 0])); transform.updateMatrix(); geometry.applyMatrix4(transform.matrix);
      if (spec.color !== undefined || !geometry.hasAttribute('color')) {
        const color = new THREE.Color(spec.color ?? 0xffffff), data = new Float32Array(geometry.getAttribute('position').count * 3);
        for (let i = 0; i < data.length; i += 3) {data[i] = color.r; data[i + 1] = color.g; data[i + 2] = color.b;}
        geometry.setAttribute('color', new THREE.BufferAttribute(data, 3));
      }
      geometry.deleteAttribute('uv'); return geometry;
    });
    const merged = mergeGeometries(pieces, false)!;
    const geometry = mergeVertices(merged, .0001);
    merged.dispose();
    pieces.forEach(g => g.dispose());
    geometry.computeBoundingSphere(); geometries.push(geometry); return geometry;
  }
  function beam(a: V, b: V, width: number, color: number): Part {
    const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), direction = to.clone().sub(from);
    const euler = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize()));
    return part(tube, color, from.add(to).multiplyScalar(.5).toArray() as V, [width, direction.length(), width], [euler.x, euler.y, euler.z]);
  }
  // Domed plate with a ridge, rolled rim and burnished upper plane. Each side of
  // the cuirass curves back around the ribs; its highlights follow that curve.
  function armor(outline: V[], ridge: V, color: number) {
    const vertices:number[]=[], colors:number[]=[], triangles:number[]=[];
    const ring=(inset:number, depth:number, shade:number)=>{
      outline.forEach(([x,y,z])=>{
        vertices.push(x+(ridge[0]-x)*inset,y+(ridge[1]-y)*inset,z+(ridge[2]-z)*inset+depth);
        const tint=new THREE.Color(color).multiplyScalar(shade*(.86+.14*Math.cos(x*7)));
        colors.push(tint.r,tint.g,tint.b);
      });
    };
    ring(0,-.018,.48);ring(0,0,.76);ring(.095,.007,1.44);ring(.18,.008,1);
    vertices.push(...ridge);const tint=new THREE.Color(color);colors.push(tint.r,tint.g,tint.b);
    const n=outline.length,center=n*4;
    for(let i=0;i<n;i++) {
      const j=(i+1)%n;
      for(let r=0;r<3;r++)triangles.push(r*n+i,r*n+j,(r+1)*n+i,r*n+j,(r+1)*n+j,(r+1)*n+i);
      triangles.push(3*n+i,3*n+j,center);
    }
    // Front winding is normalized because the opposite shoulder is mirrored.
    const area=outline.reduce((sum,v,i)=>{const w=outline[(i+1)%n];return sum+v[0]*w[1]-v[1]*w[0];},0);
    if(area<0)for(let i=0;i<triangles.length;i+=3)[triangles[i+1],triangles[i+2]]=[triangles[i+2],triangles[i+1]];
    const geometry=shape(new THREE.BufferGeometry());geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.setIndex(triangles);geometry.computeVertexNormals();return geometry;
  }
  function piping(points: V[], radius: number, color: number, closed = false) {
    const path = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), closed, 'centripetal');
    return part(shape(new THREE.TubeGeometry(path, 20, radius, 6, closed)), color, [0, 0, 0]);
  }

  const chest = shape(loft([
    [.025,.245,.146,-.02],[.12,.222,.146,-.01],[.24,.201,.147,-.002],[.365,.218,.157,.004],
    [.48,.254,.182,.003],[.58,.285,.178,-.009],[.665,.316,.143,-.02],[.726,.257,.129,-.017],[.78,.126,.095,-.008],
  ], 24));
  const waist = shape(loft([
    [-.075,.222,.145,-.013],[.04,.243,.165,-.014],[.116,.226,.151,-.01],[.155,.208,.142,-.007],
  ], 20));
  const torsoParts = [part(chest,C.ink,[0,0,0]),part(waist,C.leather,[0,0,0])];
  for (const side of [-1,1]) {
    const jacketLap = armor([
      [side*.030,.707,.118],[side*.125,.752,.094],[side*.261,.692,.079],[side*.297,.566,.042],
      [side*.244,.426,.123],[side*.188,.188,.121],[side*.227,.102,.114],[side*.026,.133,.166],
    ],[side*.120,.449,.205],side<0?0x326f6b:0x2c6065);
    torsoParts.push(part(jacketLap,undefined,[0,0,0]));
    torsoParts.push(piping([
      [side*.106,.746,.122],[side*.097,.640,.169],[side*.059,.540,.197],
      [side*.040,.382,.170],[side*.034,.236,.156],[side*.02,.158,.169],
    ],.010,side<0?C.teal:C.petrol));
    const coatTail = armor([
      [side*.04,.092,.163],[side*.183,.122,.130],[side*.234,.042,.096],[side*.275,-.028,.056],
      [side*.230,-.09,.096],[side*.103,-.071,.140],[side*.074,-.032,.159],
    ],[side*.138,-.100,.174],side<0?0x275e61:0x214a50);
    torsoParts.push(part(coatTail,undefined,[0,0,0]));
  }
  // The leather baldric crosses the jacket's high points and curves back into the belt.
  const strap: V[] = [
    [-.214,.648,.157],[-.177,.536,.199],[-.120,.447,.216],[-.035,.337,.193],
    [.034,.246,.186],[.092,.162,.189],[.160,.116,.164],[.222,.089,.117],[.239,.080,.067],
  ];
  const strapCurve = new THREE.CatmullRomCurve3(strap.map(p=>new THREE.Vector3(...p)));
  const strip = shape(new THREE.TubeGeometry(strapCurve,28,.031,10,false));
  const stripPos = strip.getAttribute('position');
  for(let row=0;row<=28;row++) {
    const center=strapCurve.getPointAt(row/28);
    for(let col=0;col<=10;col++) {
      const index=row*11+col;
      stripPos.setZ(index,center.z+.42*(stripPos.getZ(index)-center.z));
    }
  }
  strip.computeVertexNormals();
  torsoParts.push(part(strip,C.leather,[0,0,0]),piping(strap.map(([x,y,z])=>[x-.016,y-.012,z+.010]),.003,C.stitching));
  const belt = shape(loft([[.041,.247,.170,-.01],[.060,.253,.178,-.01],[.101,.248,.183,-.012],[.128,.233,.171,-.015]],24));
  const buckle = shape(plaque([[-.049,-.035],[.046,-.035],[.058,.004],[.033,.041],[-.042,.041],[-.058,.006]],.014,.014));
  torsoParts.push(part(belt,C.leather,[0,0,0]),part(buckle,C.brass,[.033,.085,.182]));
  torsoParts.push(part(buckle,C.ink,[.032,.087,.199],[.67,.57,1]));
  torsoParts.push(part(buckle,C.brass,[.045,.085,.205],[.23,.48,.5]));
  for (const x of [-.17,-.083,.12,.192]) {
    torsoParts.push(part(sphere,C.brass,[x,.08,.16-.55*x*x],[.011,.009,.006]));
  }
  const smallPauldron = armor([
    [.223,.718,.060],[.328,.735,.005],[.446,.679,-.021],[.461,.603,.015],
    [.412,.536,.080],[.315,.563,.125],[.257,.605,.114],
  ],[.361,.663,.150],0x677d7d);
  torsoParts.push(part(smallPauldron,undefined,[0,0,0]));
  const shoulderCuff = armor([
    [.288,.603,.102],[.39,.593,.081],[.432,.537,.044],[.407,.506,.069],[.323,.535,.111],
  ],[.362,.551,.135],0x3e525d);
  torsoParts.push(part(shoulderCuff,undefined,[0,0,0]));
  const pouch = shape(plaque([[-.072,.055],[.063,.058],[.074,-.06],[.050,-.108],[-.047,-.103],[-.073,-.066]],.082,.02));
  torsoParts.push(part(pouch,C.leather,[.231,.022,-.083],[1,1,1],[0,1.14,-.14]));
  torsoParts.push(part(pouch,C.ink,[.253,.062,-.067],[1,.42,.85],[0,1.14,-.14]));
  torsoParts.push(part(sphere,C.brass,[.296,.034,-.039],[.013,.013,.012]));
  // A folded shoulder yoke goes under the clasp and over the mantle's front seam.
  const yoke = shape(loft([
    [-.116,.165,.137,0],[-.075,.198,.168,0],[.014,.181,.166,0],
    [.081,.135,.134,0],[.11,.083,.091,0],[.121,.04,.046,0],
  ],20));
  torsoParts.push(part(yoke,C.petrol,[-.278,.690,-.007],[1,1,1],[0,0,.30]));
  for (let layer=0;layer<3;layer++) {
    const x=-.244-layer*.052, y=.73-layer*.014, z=.162-layer*.014;
    const plate=armor([[x+.038,y+.034,z-.046],[x-.011,y+.042,z-.066],
      [x-.096,y-.069,z-.046],[x-.086,y-.097,z-.016],[x-.054,y-.121,z],[x-.025,y-.105,z+.009]],
      [x-.025,y-.038,z+.017],layer===0?0x8a9699:0x75848c);
    torsoParts.push(part(plate,undefined,[0,0,0]));
  }
  const torsoGeometry = bake(torsoParts);

  // Wrapped scarf. Rolled folds dip below the jaw and meet the jacket lapels.
  const collar = shape(loft([
    [-.084,.209,.145,.005],[-.034,.193,.152,.002],[.062,.145,.121,.005],
    [.132,.135,.117,-.013],[.144,.116,.093,-.012],
  ],24));
  const wrap = shape(loft([
    [-.036,.155,.130,0],[-.017,.178,.145,0],[.008,.184,.145,0],
    [.026,.173,.141,0],[.036,.158,.117,0],
  ],24));
  const neckGeometry = bake([
    part(sphere,0xa66c52,[0,.137,-.003],[.079,.129,.077]),
    part(collar,0x252731,[0,0,0]),
    part(wrap,0x36333a,[0,.082,-.014],[.90,1,.94],[.27,0,-.19]),
    part(wrap,0x413b40,[0,.049,-.003],[1,1,1],[.29,0,.25]),
    part(wrap,0x34313c,[0,.009,.003],[1.11,1,1.08],[.27,0,-.18]),
  ]);

  // A continuous face with cheek, nose, mouth and jaw relief under the painted albedo.
  const profile = [[.006,.047,.066,.035],[.034,.084,.094,.039],[.073,.113,.115,.027],[.112,.132,.137,.016],
    [.169,.149,.150,.005],[.235,.167,.146,0],[.308,.174,.148,-.013],[.378,.146,.128,-.023],[.435,.066,.065,-.029]];
  const facePos: number[] = [], faceColor: number[] = [], faceIndex: number[] = [], faceUv: number[] = [];
  const faceRows = 40, faceCols = 56;
  const colorSkin = new THREE.Color(C.skin), colorWarm = new THREE.Color(0xa95f55), colorLight = new THREE.Color(C.skinLight);
  const colorCrease = new THREE.Color(0x69453b), colorLash = new THREE.Color(0x453133);
  const colorLips = new THREE.Color(0x92504c), colorEye = new THREE.Color(0xd5cabc), colorIris = new THREE.Color(0x35585b);
  for (let row = 0; row <= faceRows; row++) {
    const y = .006 + row / faceRows * .429;
    let segment = 0;
    while (segment < profile.length - 2 && y > profile[segment + 1][0]) segment++;
    const bottom = profile[segment], top = profile[segment + 1], fraction = (y - bottom[0]) / (top[0] - bottom[0]);
    const size = (i: number) => THREE.MathUtils.lerp(bottom[i], top[i], fraction);
    for (let col = 0; col < faceCols; col++) {
      const angle = col / faceCols * TAU, front = Math.max(0, Math.sin(angle)), x = Math.cos(angle) * size(1);
      const oval = (cx: number, cy: number, rx: number, ry: number) => Math.exp(-(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2));
      const symmetry = (cx: number, cy: number, rx: number, ry: number) => oval(cx, cy, rx, ry) + oval(-cx, cy, rx, ry);
      const socket = symmetry(.071,.246,.039,.032), cheek = symmetry(.097,.183,.043,.041);
      const relief = .035 * oval(0,.224,.020,.056) + .038 * oval(0,.183,.028,.022) + .011 * symmetry(.025,.177,.013,.013)
        + .019 * cheek - .018 * socket + .013 * symmetry(.074,.280,.05,.024)
        + .010 * oval(0,.112,.055,.031) + .013 * oval(0,.049,.055,.031);
      facePos.push(x, y, Math.sin(angle) * size(2) + size(3) + front * relief);
      faceUv.push(.5 + x / .35, (y - .006) / .429);
      const tint = colorSkin.clone().lerp(colorWarm, front * cheek * .38).lerp(colorLight, .24 * front * (1 - socket));
      const lidY = .247 + .078 * (Math.abs(x) - .071), browY = .287 - 1.8 * (Math.abs(x) - .070) ** 2;
      const lash = symmetry(.074,lidY,.035,.011);
      const eyeMask = symmetry(.074,lidY-.006,.031,.006);
      const iris = symmetry(.075,lidY-.004,.010,.009);
      const brow = symmetry(.074,browY,.044,.010);
      const lips = oval(0,.114+.56*x*x,.040,.014);
      const lipCrease = oval(0,.113-.10*Math.abs(x),.040,.0035);
      const frontal = Math.max(0, 1 - (1 - front) * 3);
      tint.lerp(colorCrease, front * (.16 * socket + .40 * symmetry(.021,.164,.01,.006)));
      tint.lerp(colorLash, frontal * Math.min(1,.78*lash+.56*brow));
      tint.lerp(colorEye, frontal * .89 * eyeMask).lerp(colorIris, frontal * .89 * iris);
      tint.lerp(colorLips, frontal * .79 * lips).lerp(colorCrease, frontal * .68 * lipCrease);
      tint.multiplyScalar(.90 + .13 * front);
      faceColor.push(tint.r,tint.g,tint.b);
    }
  }
  for (let row = 0; row < faceRows; row++) for (let i = 0; i < faceCols; i++) {
    const a = row * faceCols + i, b = row * faceCols + (i + 1) % faceCols;
    faceIndex.push(a,a+faceCols,b,b,a+faceCols,b+faceCols);
  }
  const face = new THREE.BufferGeometry();
  face.setAttribute('position',new THREE.Float32BufferAttribute(facePos,3));
  face.setAttribute('color',new THREE.Float32BufferAttribute(faceColor,3));
  face.setAttribute('uv',new THREE.Float32BufferAttribute(faceUv,2));
  face.setIndex(faceIndex);
  face.computeVertexNormals();
  geometries.push(face);

  // A low, rounded hairline exposes the face, while a high wave and side part read from above.
  const hairPos: number[] = [], hairColors: number[] = [], hairIndices: number[] = [];
  const crownRows = 12, crownSides = 36;
  for (let row = 0; row <= crownRows; row++) {
    const t = row / crownRows;
    for (let i = 0; i < crownSides; i++) {
      const a = TAU * i / crownSides;
      const front = Math.max(0,Math.sin(a)), back = Math.max(0,-Math.sin(a));
      const angle = .08 + 1.72*t - .71*front*front*t + .58*back*t;
      const ridge = Math.sin(a*10+t*3)*.007 + Math.sin(a*17+t*1.3)*.003;
      const wave = .014*Math.exp(-4*(Math.cos(a)+.49)**2)*front*Math.sin(t*Math.PI*.75);
      hairPos.push(.017*(1-t) + Math.cos(a)*Math.sin(angle)*(.196+ridge),
        .245 + Math.cos(angle)*(.238+ridge) + wave,
        -.021 + Math.sin(a)*Math.sin(angle)*(.184+ridge));
      const color = new THREE.Color(0x726976).lerp(new THREE.Color(0xafaaa9),.48+.32*Math.cos(a*9+t*3)+.10*front);
      color.multiplyScalar(.74+.28*(1-t*t)+.10*front);
      hairColors.push(color.r,color.g,color.b);
    }
  }
  for (let row = 0; row < crownRows; row++) for (let col = 0; col < crownSides; col++) {
    const a = row*crownSides+col, b = row*crownSides+(col+1)%crownSides;
    hairIndices.push(a,b,a+crownSides,b,b+crownSides,a+crownSides);
  }
  // Close the crown where the overhead camera sees the parting.
  const crownTip = hairPos.length / 3;
  hairPos.push(.017,.490,-.021);
  hairColors.push(...new THREE.Color(0xafa6a9).toArray());
  for (let i = 0; i < crownSides; i++) hairIndices.push(crownTip,(i+1)%crownSides,i);
  const crown = shape(new THREE.BufferGeometry());
  crown.setAttribute('position',new THREE.Float32BufferAttribute(hairPos,3));
  crown.setAttribute('color',new THREE.Float32BufferAttribute(hairColors,3));
  crown.setIndex(hairIndices);
  crown.computeVertexNormals();

  function lock(path: V[], thickness: number, color: number): Part {
    const curve = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p)));
    const geometry = shape(new THREE.TubeGeometry(curve,14,thickness,9,false));
    const pos = geometry.getAttribute('position');
    const colors: number[] = [];
    for (let step=0;step<=14;step++) {
      const t=step/14, center=curve.getPointAt(t);
      const taper = .018+Math.pow(Math.sin(Math.PI*t),.6)*(1.16-.47*t);
      for (let i=0;i<=9;i++) {
        const at = step*10+i, ridges = Math.cos(i*TAU/9*4+t*2.2);
        const scale=taper*(1+.077*ridges);
        pos.setXYZ(at,center.x+(pos.getX(at)-center.x)*scale,
          center.y+(pos.getY(at)-center.y)*scale,center.z+(pos.getZ(at)-center.z)*scale);
        const tint = new THREE.Color(color).multiplyScalar((.82+.28*ridges)*(.56+.50*Math.sin(t*Math.PI*.84)));
        colors.push(tint.r,tint.g,tint.b);
      }
    }
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geometry.computeVertexNormals();
    return part(geometry,undefined,[0,0,0]);
  }

  // The leading wave sweeps from a displaced parting. Shorter highlights follow
  // the same curves, with darker locks under the ears flowing back into the plait.
  const silver=0xd9d0c8, ash=0xaca6ac, pearl=0xeee3d6;
  const hairParts = [
    part(crown,undefined,[0,0,0]),
    lock([[.048,.341,.092],[.007,.417,.132],[-.075,.407,.142],[-.135,.338,.112],[-.169,.308,.076],[-.176,.227,.022]],.060,ash),
    lock([[.031,.367,.115],[-.007,.449,.152],[-.080,.417,.159],[-.140,.360,.126],[-.201,.303,.090],[-.236,.231,.044]],.037,silver),
    lock([[.023,.366,.132],[-.018,.418,.160],[-.075,.371,.163],[-.126,.329,.139],[-.186,.280,.094],[-.211,.194,.083]],.019,pearl),
    lock([[.032,.390,.090],[-.007,.471,.119],[-.099,.452,.092],[-.177,.399,.065],[-.214,.423,.046]],.038,silver),
    lock([[.034,.391,.122],[.003,.477,.142],[-.066,.441,.168],[-.148,.385,.142],[-.194,.376,.128]],.012,pearl),
    lock([[.020,.366,.118],[-.014,.390,.149],[-.067,.349,.160],[-.110,.327,.137],[-.146,.268,.095]],.008,silver),
    lock([[-.069,.390,.109],[-.136,.330,.126],[-.183,.294,.094],[-.232,.258,.055],[-.254,.182,.032],[-.242,.139,.014]],.011,silver),
    lock([[-.123,.328,.078],[-.165,.283,.093],[-.166,.215,.075],[-.154,.147,.050],[-.181,.065,.072]],.010,silver),
    lock([[.016,.359,.099],[.077,.417,.114],[.127,.379,.112],[.167,.326,.091],[.183,.237,.040]],.041,ash),
    lock([[.028,.360,.124],[.083,.414,.144],[.149,.347,.123],[.194,.316,.082],[.221,.255,.038]],.025,silver),
    lock([[.053,.368,.113],[.117,.339,.130],[.149,.279,.099],[.172,.238,.075],[.186,.175,.086],[.165,.121,.080]],.012,pearl),
    lock([[.036,.388,.083],[.090,.444,.091],[.166,.406,.039],[.203,.323,.009],[.202,.257,-.039]],.035,silver),
    lock([[.048,.356,.113],[.080,.392,.148],[.135,.331,.133],[.156,.304,.106]],.007,pearl),
  ];
  for (const side of [-1,1]) {
    const sideLock=(path:V[], thickness:number, color:number)=>
      lock(path.map(([x,y,z])=>[side*x,y,z]),thickness,color);
    hairParts.push(
      sideLock([[.009,.425,.026],[.069,.478,.020],[.155,.405,-.055],[.166,.307,-.112],[.076,.238,-.161]],.041,ash),
      sideLock([[.028,.394,.084],[.108,.445,.041],[.171,.390,.024],[.190,.316,-.014],[.106,.256,-.151]],.032,silver),
      sideLock([[.127,.352,.088],[.179,.323,.050],[.200,.265,-.021],[.154,.221,-.119],[.047,.206,-.150]],.034,ash),
      sideLock([[.096,.363,.013],[.176,.303,.003],[.184,.223,-.062],[.133,.133,-.100],[.018,.123,-.160]],.040,ash),
      sideLock([[.176,.263,-.024],[.194,.169,-.084],[.121,.080,-.121],[.102,.018,-.168]],.015,silver),
    );
  }
  const hairGeometry = bake(hairParts);
  const detail = shape(new THREE.SphereGeometry(1,10,6));
  const braidParts: Part[] = [];
  const plait = new THREE.CatmullRomCurve3([
    new THREE.Vector3(.010,.256,-.146),new THREE.Vector3(-.054,.150,-.199),
    new THREE.Vector3(-.122,.028,-.214),new THREE.Vector3(-.165,-.105,-.235),
    new THREE.Vector3(-.169,-.261,-.267),new THREE.Vector3(-.129,-.350,-.278),
  ]);
  // Three tapered strands cross alternately in front of and behind one another.
  for (let i=0;i<3;i++) {
    const centers=Array.from({length:35},(_,j)=>{
      const t=j/34, point=plait.getPoint(t), angle=TAU*(i/3+t*2.1);
      const taper=1-.60*t;
      point.x+=.049*Math.cos(angle)*taper;
      point.z+=.026*Math.sin(2*angle)*taper;
      return point;
    });
    const strand=new THREE.CatmullRomCurve3(centers);
    const g=shape(new THREE.TubeGeometry(strand,34,.043,6,false));
    const pos=g.getAttribute('position'), colors:number[]=[];
    for (let j=0;j<=34;j++) {
      const t=j/34, center=strand.getPointAt(t);
      for (let k=0;k<=6;k++) {
        const at=j*7+k, taper=1-.58*t;
        pos.setXYZ(at,center.x+(pos.getX(at)-center.x)*taper,
          center.y+(pos.getY(at)-center.y)*taper,center.z+(pos.getZ(at)-center.z)*taper);
        const tint=new THREE.Color([ash,silver,0xc6baba][i]).multiplyScalar(k%2?.94:.68);
        colors.push(tint.r,tint.g,tint.b);
      }
    }
    g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    g.computeVertexNormals();
    braidParts.push(part(g,undefined,[0,0,0]));
  }
  braidParts.push(part(tube,C.leather,[-.139,-.319,-.275],[.044,.028,.043],[.25,0,.27]));
  braidParts.push(lock([[-.141,-.323,-.279],[-.138,-.365,-.300],[-.098,-.414,-.313],[-.062,-.429,-.32]],.040,C.braid));
  const braidGeometry = bake(braidParts);
  const earrings = bake([
    part(detail,C.skin,[.162,.198,-.019],[.037,.051,.025],[0,0,-.23]),
    part(detail,C.skin,[-.156,.198,-.019],[.033,.049,.025],[0,0,.23]),
    part(shape(new THREE.TorusGeometry(.026,.006,6,14)),C.brass,[.183,.153,.001],[.75,1,1],[0,.35,.08]),
  ]);

  // Each leg tapers from the thigh to the knee, expands again at the calf
  // and finishes in an overlapping ankle cuff, a molded toe and flat welt.
  const thighHull=shape(loft([
    [.05,.126,.119,-.008],[-.07,.161,.157,-.012],[-.195,.164,.158,-.006],
    [-.30,.152,.147,.008],[-.395,.127,.136,.011],[-THIGH,.100,.117,.008],
  ]));
  const thighPlate=armor([
    [-.129,-.195,.120],[0,-.195,.179],[.129,-.195,.120],[.131,-.293,.118],
    [.083,-.365,.141],[0,-.404,.161],[-.083,-.365,.141],[-.131,-.293,.118],
  ],[0,-.275,.206],0x51676a);
  const thighBand=shape(loft([[-.138,.171,.169,0],[-.191,.174,.171,0]],16));
  const thighGeometry=bake([
    part(thighHull,0x283441,[0,0,0]),part(thighPlate,undefined,[0,0,0]),
    part(thighBand,C.leather,[0,0,0]),
    part(gem,C.brass,[0,-.173,.178],[.038,.041,.012]),
    part(gem,C.ink,[0,-.173,.185],[.02,.022,.008]),
    ...[-1,1].map(side=>beam([side*.083,-.365,.145],[0,-.404,.165],.005,C.brass)),
  ]);
  const calf=shape(loft([
    [.048,.105,.113,.01],[-.068,.134,.136,-.012],[-.174,.143,.141,-.022],
    [-.28,.126,.119,-.022],[-.4,.105,.103,-.008],[-SHIN,.089,.097,.012],
  ]));
  const shinShield=armor([
    [-.115,.014,.088],[0,.094,.12],[.115,.014,.088],[.143,-.115,.056],
    [.094,-.248,.089],[.069,-.393,.081],[0,-.487,.106],[-.066,-.393,.081],
    [-.094,-.248,.089],[-.143,-.115,.056],
  ],[0,-.125,.189],0x5d777b);
  const kneeCap=armor([
    [-.114,.037,.087],[0,.096,.123],[.114,.037,.087],[.108,-.060,.117],
    [0,-.15,.188],[-.108,-.060,.117],
  ],[0,-.025,.202],0x83918f);
  const cuff=shape(loft([[-.005,.146,.141,0],[-.028,.152,.147,0],[-.058,.142,.134,0]],14));
  const shinGeometry=bake([
    part(calf,0x30363b,[0,0,0]),part(shinShield,undefined,[0,0,0]),
    part(kneeCap,undefined,[0,0,0]),part(cuff,C.leather,[0,-.034,-.008]),
    part(cuff,C.leather,[0,-.383,-.004],[.79,.95,.85]),
    part(cuff,C.brass,[0,-.426,-.004],[.78,.29,.84]),
    ...[-1,1].flatMap(side=>[
      beam([side*.106,-.060,.125],[0,-.149,.193],.008,C.stitching),
      beam([side*.101,-.122,.109],[0,-.239,.172],.007,C.ink),
    ]),
  ]);
  const bootHull=shape(loft([
    [-.089,.124,.228,.094],[-.046,.133,.233,.098],[.018,.123,.201,.085],
    [.059,.113,.145,.034],[.099,.101,.108,.014],[.165,.098,.098,.005],
  ]));
  const sole=shape(loft([[-ANKLE,.128,.226,.097],[-.092,.138,.242,.099],[-.066,.134,.238,.098]]));
  const toeCap=shape(loft([
    [-.073,.123,.133,.213],[-.037,.125,.133,.213],[.014,.106,.107,.202],[.035,.082,.077,.182],
  ],12));
  const footGeometry=bake([
    part(bootHull,C.leather,[0,0,0]),part(sole,C.ink,[0,0,0]),part(toeCap,C.slate,[0,0,0]),
    ...[-1,1].flatMap(side=>[
      beam([side*.110,-.012,.272],[side*.066,.023,.289],.008,C.brass),
      beam([side*.066,.023,.289],[0,.012,.316],.008,C.stitching),
      beam([side*.115,.005,.130],[side*.075,.052,.158],.013,C.ink),
      beam([side*.075,.052,.158],[0,.056,.198],.013,C.ink),
    ]),
    part(gem,C.brass,[0,.062,.201],[.039,.019,.039],[.51,0,0]),
  ]);
  const upperHull = shape(loft([[.07,.13,.13,0],[-.06,.135,.13,0],[-.38,.12,.12,0],[-.78,.093,.095,0],[-1.03,.092,.09,0]]));
  const upperArmGeometry = bake([part(upperHull,0x314b54,[0,0,0])]);
  const forearmHull = shape(loft([[.03,.095,.09,0],[-.20,.12,.10,0],[-.55,.118,.11,0],[-.96,.082,.075,0],[-1.04,.08,.075,0]]));
  const bracer = shape(plaque([[-.09,-.10],[.085,-.10],[.09,-.64],[.055,-.89],[-.065,-.88],[-.105,-.51]], .022,.013));
  const forearmGeometry = bake([part(forearmHull,C.leather,[0,0,0]),part(bracer,0x718484,[0,0,.09]),beam([-.065,-.21,.13],[.065,-.21,.13],.015,C.brass)]);
  const handGeometry = bake([
    part(detail,C.leather,[0,0,0],[.088,.092,.098]),
    part(detail,C.slate,[0,.035,-.018],[.091,.057,.078]),
    part(detail,C.leather,[.06,-.025,.042],[.038,.053,.056]),
    ...[-1,0,1].map(i=>part(detail,C.leather,[i*.036,-.045,.063],[.022,.035,.04])),
  ]);

  // The mantle sweeps from the outer left shoulder across the back. Its uneven
  // drop leaves the right arm free, and its top-view edge reads as one large teal shape.
  const mantlePositions: number[] = [], mantleColors: number[] = [], mantleIndices: number[] = [];
  const rows = 18, columns = 24;
  function mantlePoint(u: number, t: number, lining: number): V {
    const arc = -.61 + 3.52*u;
    const shoulderWidth = .30+.11*Math.sin(Math.PI*u);
    const leftDrape = Math.exp(-(((u-.33)/.31)**2));
    const width = shoulderWidth+.12*Math.sin(t*Math.PI*.74)+.15*t*leftDrape;
    const fold = .018*Math.sin(u*Math.PI*10)+.020*Math.sin(u*Math.PI*17+.8);
    return [
      -Math.cos(arc)*(width-lining*.024)-.16*t*leftDrape,
      .111-Math.sin(Math.PI*u)*.13-(.25+.66*leftDrape)*t-(.063*Math.sin(u*Math.PI*12))*t*t,
      -.012-Math.sin(arc)*(.19+.22*t+fold*(.4+t)-lining*.032)-.21*t*leftDrape,
    ];
  }
  for (let layer = 0; layer < 2; layer++) for (let row = 0; row <= rows; row++) for (let col = 0; col <= columns; col++) {
    const t = row / rows, u = col / columns;
    mantlePositions.push(...mantlePoint(u,t,layer));
    const border = row === rows || col === 0 || col === columns;
    const shade = new THREE.Color(border?0x5c9183:layer===0?C.teal:C.petrol);
    shade.multiplyScalar(.72+.20*Math.sin(u*Math.PI*10)+.12*Math.sin(u*Math.PI*17)+.26*(1-t));
    mantleColors.push(shade.r,shade.g,shade.b);
  }
  const rowSize = columns+1, layerSize = (rows+1)*rowSize;
  for(let layer=0;layer<2;layer++) for(let row=0;row<rows;row++) for(let col=0;col<columns;col++) {
    const a=layer*layerSize+row*rowSize+col,b=a+1,c=a+rowSize,d=c+1;
    mantleIndices.push(...(layer?[a,c,b,b,c,d]:[a,b,c,b,d,c]));
  }
  const mantleEdge = (a: number,b: number) => mantleIndices.push(a,a+layerSize,b,b,a+layerSize,b+layerSize);
  for(let col=0;col<columns;col++){mantleEdge(col,col+1);mantleEdge(rows*rowSize+col+1,rows*rowSize+col);}
  for(let row=0;row<rows;row++){mantleEdge((row+1)*rowSize,row*rowSize);mantleEdge(row*rowSize+columns,(row+1)*rowSize+columns);}
  const mantle = shape(new THREE.BufferGeometry());
  mantle.setAttribute('position',new THREE.Float32BufferAttribute(mantlePositions,3));
  mantle.setAttribute('color',new THREE.Float32BufferAttribute(mantleColors,3));
  mantle.setIndex(mantleIndices);
  mantle.computeVertexNormals();
  const hem: V[] = [];
  for(let i=0;i<=24;i++)hem.push(mantlePoint(i/24,.965,.42));
  const mantleGeometry = bake([
    part(mantle,undefined,[0,0,0]),piping(hem,.006,0x90a68d),
    piping(Array.from({length:12},(_,i)=>mantlePoint(0,i/11,.54)),.014,C.petrol),
    piping(Array.from({length:12},(_,i)=>mantlePoint(.016,i/11,.80)),.004,C.stitching),
  ]);
  // The clasp is pinned to the jacket, so its position does not drift with the moving cloth.
  const coin = shape(new THREE.CylinderGeometry(.064,.066,.020,20));
  const minuteHand = shape(plaque([[-.009,-.028],[-.005,.030],[0,.044],[.008,.010],[.008,-.027]],.008,.003));
  const claspGeometry = bake([
    part(coin,C.brass,[-.214,.66,.153],[1,1,1],[Math.PI/2,0,0]),
    part(coin,C.petrol,[-.214,.66,.167],[.78,.55,.78],[Math.PI/2,0,0]),
    part(minuteHand,C.pale,[-.214,.66,.181],[1,1,1],[0,0,-.42]),
    part(detail,C.brass,[-.214,.66,.192],[.010,.010,.007]),
  ]);

  // The caster holds a floating shard between two brass-lined guide vanes.
  // It has an open ring at the tip and no mechanism from a real weapon.
  const casing=shape(plaque([[-.081,-.27],[.064,-.26],[.113,-.14],[.105,.10],[.132,.29],
    [.111,.43],[.057,.49],[-.065,.47],[-.116,.33],[-.096,.08],[-.109,-.14]],.108,.023));
  const vane = shape(plaque([[-.028,-.021],[.046,-.066],[.119,-.013],[.164,.13],[.159,.26],
    [.12,.34],[.106,.21],[.078,.10],[-.008,.044]],.043,.011));
  const reversedVane = shape(vane.clone());
  reversedVane.rotateY(Math.PI);
  const grip = shape(loft([[-.161,.033,.046,.017],[-.139,.057,.061,.009],[-.057,.054,.071,0],[.016,.067,.076,-.016]],12));
  const casterRing = shape(new THREE.TorusGeometry(.118,.017,8,16,TAU*.86));
  const casterParts: Part[] = [
    part(casing,C.slate,[0,.046,.115],[1,1,1],[Math.PI/2,0,0]),
    part(casing,C.ink,[0,.102,.12],[.60,.88,.30],[Math.PI/2,0,0]),
    part(grip,C.leather,[0,.032,.025],[1,1,1],[-.26,0,0]),
    part(vane,C.ivory,[.070,.077,.415],[.79,1,1],[Math.PI/2,0,0]),
    part(reversedVane,C.ivory,[-.070,.077,.415],[.79,1,1],[Math.PI/2,0,0]),
    part(casterRing,C.brass,[0,.08,.585],[.87,.72,1],[0,0,Math.PI*.15]),
  ];
  for(const side of [-1,1]) {
    casterParts.push(piping([
      [side*.04,.116,-.11],[side*.065,.125,.039],[side*.070,.119,.25],[side*.090,.097,.458],
      [side*.180,.097,.611],[side*.163,.106,.725],
    ],.011,C.brass));
    casterParts.push(part(detail,C.brass,[side*.079,.082,.238],[.019,.019,.022]));
  }
  const casterGeometry = bake(casterParts);
  const shard = shape(new THREE.OctahedronGeometry(1,0));
  const casterGlass = bake([
    part(shard,C.glass,[0,.100,.579],[.071,.057,.154]),
    part(shard,C.glass,[0,.121,.258],[.063,.025,.088]),
    part(shard,C.glass,[0,.111,.091],[.034,.018,.041]),
  ]);

  const lampCap = shape(new THREE.CylinderGeometry(.108,.072,.041,8));
  const lampFoot = shape(new THREE.CylinderGeometry(.087,.106,.045,8));
  const lampParts = [
    part(lampFoot,C.brass,[0,-.335,.036]),part(lampCap,C.brass,[0,-.140,.036]),
    part(lampFoot,C.slate,[0,-.354,.036],[.83,.52,.83]),part(lampCap,C.slate,[0,-.115,.036],[.68,.48,.68]),
    piping([[-.044,-.112,.036],[-.043,-.02,.036],[0,.025,.036],[.043,-.02,.036],[.044,-.112,.036]],.011,C.brass),
  ];
  for(let i=0;i<6;i++) {
    const angle = i * TAU / 6, x = Math.cos(angle), z = Math.sin(angle);
    lampParts.push(piping([[x*.083,-.315,.036+z*.083],[x*.104,-.239,.036+z*.104],[x*.088,-.155,.036+z*.088]],.010,C.brass));
  }
  const lampGeometry = bake(lampParts);
  const lampGlass = bake([
    part(shard,C.lantern,[0,-.237,.036],[.086,.095,.086],[0,.1,0]),
    part(sphere,C.lantern,[0,-.206,.036],[.042,.035,.045]),
  ]);
  // Baked geometry owns all retained data. Construction-only primitives can be released now.
  temporaries.forEach(g=>g.dispose());

  function instantiate(): ModelInstance & {projectileAnchor: THREE.Object3D} {
    const root=new THREE.Group();root.name='Grayharbor Pathfinder';
    const joint=(parent:THREE.Object3D,name:string,x=0,y=0,z=0)=>{const g=new THREE.Group();g.name=name;g.position.set(x,y,z);parent.add(g);return g;};
    function mesh(parent:THREE.Object3D,geometry:THREE.BufferGeometry,name:string,material=surface){const object=new THREE.Mesh(geometry,material);object.name=name;object.castShadow=material===surface;object.receiveShadow=material===surface;parent.add(object);return object;}
    const hips=joint(root,'hips',0,1.07,0),torso=joint(hips,'aim');mesh(torso,torsoGeometry,'Fitted oilskin jacket');
    mesh(torso,claspGeometry,'Compass clasp');
    const neck=joint(torso,'collar',0,.77,0);neck.scale.set(.91,.97,.95);mesh(neck,neckGeometry,'Raised storm collar');
    const head=joint(torso,'head',0,.918,.028);
    head.scale.setScalar(.73);
    mesh(head,face,'Face');
    mesh(head,hairGeometry,'Swept hair');
    mesh(head,earrings,'Ear and hoop');
    const braid=joint(head,'plait');
    braid.scale.set(1.05,1.22,1.31);braid.position.set(0,-.045,.012);
    mesh(braid,braidGeometry,'Plaited hair');
    const cloak=joint(torso,'mantle',0,.69,-.047);mesh(cloak,mantleGeometry,'Storm mantle');
    const legs=[-1,1].map(side=>{
      const thigh=joint(hips,`thigh ${side}`,side*.17,0,0);mesh(thigh,thighGeometry,'Trouser and thigh panel');
      const shin=joint(thigh,`shin ${side}`,0,-THIGH,0);mesh(shin,shinGeometry,'Knee and shaped greave');
      const foot=joint(shin,`foot ${side}`,0,-SHIN,0);mesh(foot,footGeometry,'Grounded boot');return {thigh,shin,foot};
    });
    const arms=[-1,1].map(side=>{
      const upper=joint(torso,`upper arm ${side}`);mesh(upper,upperArmGeometry,`Coat sleeve ${side}`);
      const lower=joint(torso,`bracer ${side}`);mesh(lower,forearmGeometry,`Steel wrist guard ${side}`);
      const hand=joint(torso,`hand ${side}`);mesh(hand,handGeometry,`Leather glove ${side}`);
      return {upper,lower,hand};
    });
    const lamp=joint(arms[0].hand,'lamp',0,-.035,.01);
    mesh(lamp,lampGeometry,'Lamp frame');
    mesh(lamp,lampGlass,'Lamplight',lamplight);
    const caster=joint(arms[1].hand,'caster',0,-.015,-.022);
    mesh(caster,casterGeometry,'Caster body');
    mesh(caster,casterGlass,'Caster tideglass',luminous);
    const projectileAnchor=joint(caster,'projectile_origin',0,.104,.755);
    const down=new THREE.Vector3(0,-1,0),direction=new THREE.Vector3();
    const shoulder=new THREE.Vector3(),elbow=new THREE.Vector3(),grip=new THREE.Vector3();
    function limb(group:THREE.Group,from:THREE.Vector3,to:THREE.Vector3){direction.subVectors(to,from);group.position.copy(from);group.scale.set(1,direction.length(),1);group.quaternion.setFromUnitVectors(down,direction.normalize());}
    let elapsed=0,stride=0,running=0,actionTime=10,action:'attack'|'cast'|undefined;
    let ability:string|undefined;
    function update(motion:'idle'|'run',dt:number,rate=1){
      elapsed+=dt;running=THREE.MathUtils.lerp(running,motion==='run'?1:0,1-Math.exp(-14*dt));stride+=dt*RANGER_STRIDE_HZ*rate*running;
      const cycle=stride*TAU,step=Math.sin(cycle)*running;
      // Fade breathing into a stride-locked sway so the exported two-stride loop closes.
      const sway=THREE.MathUtils.lerp(Math.sin(elapsed*2.4),Math.sin(cycle*.5),running);
      const follow=THREE.MathUtils.lerp(Math.cos(elapsed*2.4),Math.cos(cycle*.5),running);
      hips.position.y=1.101+running*(.039-.025*Math.abs(Math.cos(cycle)))+sway*.004;
      legs.forEach(({thigh,shin,foot},i)=>{
        const phase=(stride+i*.5)%1,forward=(i===0?.17:-.12)*(1-running)+Math.cos(phase*TAU)*.36*running,lift=phase<.5?0:-Math.sin(phase*TAU)*.17*running;
        const opening=(i===0?-1:1)*(.15-.09*running);
        thigh.rotation.order='ZXY';thigh.rotation.z=opening;foot.rotation.z=-opening;
        const drop=(hips.position.y-ANKLE-lift)/Math.cos(opening),reach=Math.min(Math.hypot(drop,forward),THIGH+SHIN-.001);
        const knee=Math.PI-Math.acos(THREE.MathUtils.clamp((THIGH**2+SHIN**2-reach**2)/(2*THIGH*SHIN),-1,1));
        thigh.rotation.x=Math.atan2(-forward,drop)-Math.acos(THREE.MathUtils.clamp((THIGH**2+reach**2-SHIN**2)/(2*THIGH*reach),-1,1));
        shin.rotation.x=knee;foot.rotation.x=-thigh.rotation.x-knee;
      });
      actionTime+=dt;
      const duration=action==='cast'?.64:.42;
      if(actionTime>duration)action=undefined;
      const active=action!==undefined;
      const aim=active?(actionTime<.12?THREE.MathUtils.smoothstep(actionTime,0,.12):1-THREE.MathUtils.smoothstep(actionTime,.21,duration)):0;
      const recoil=active?Math.max(0,1-Math.abs(actionTime-.18)/.07):0;
      const flourish=action==='cast'&&ability!=='q'?Math.sin(Math.min(1,actionTime/.64)*Math.PI):0;
      torso.rotation.set(.060+.084*running-.055*aim,-.20*(1-running)*(1-aim)-.065*step+.079*aim,.030*step+.032*(1-running));
      head.rotation.set(-.07*running-.05*aim,-torso.rotation.y*.80,.030*(1-running));
      braid.rotation.set(.025*follow+.12*running,.075*step,-.045*step);
      cloak.rotation.set(.06+.32*running+.064*sway*follow,.06*step,-.055*step);
      arms.forEach(({upper,lower,hand},i)=>{
        const side=i===0?-1:1,main=i===1,a=main?aim:0;
        const swing=.070*step*side*(1-a);
        grip.set(side*(.39+.093*running+(main?.09:.045)*aim),
          (main?.294:.19)+.29*a+.16*flourish-.05*running+.012*(sway*Math.cos(i*.5)+follow*Math.sin(i*.5))+swing,
          (main?.26:.11)+.46*a-.079*(main?recoil:0)+.037*flourish);
        hand.position.copy(grip);
        if (main) {
          hand.rotation.set(.40*(1-running)*(1-aim)-.13*a-.48*flourish-.11*recoil,
            .32*(1-a)+.05*step,-.33*(1-running)*(1-aim)+.05*step-.13*a);
        } else {
          hand.rotation.set(.08*step-.14*flourish,-.17*(1-running),-.06+.06*step-.17*flourish);
          lamp.rotation.set(.24*step,-.09*sway,.12*step);
        }
        shoulder.set(side*.34,.63,-.005);
        // A laterally bent elbow remains readable and overlaps sleeve/bracer volumes.
        elbow.copy(shoulder).lerp(grip,.50);elbow.x+=side*(.16-.065*a);elbow.y-=.18-.12*a;elbow.z-=.045;
        limb(upper,shoulder,elbow);limb(lower,elbow,grip);
      });
    }
    update('idle',0);
    return {root,projectileAnchor,update,play(motion,key){action=motion;ability=key;actionTime=0;},dispose(){root.removeFromParent();}};
  }
  return {instantiate,dispose(){geometries.forEach(g=>g.dispose());surface.dispose();luminous.dispose();lamplight.dispose();}};
}
