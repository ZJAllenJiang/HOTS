import * as T from 'three';
import type {Hero} from './contracts';

// Follow the animated hands in rig space. The simulation owns the actor's world transform.
export function equip(hero:Hero,scene:T.Object3D){
  const left=scene.getObjectByName('mixamorigLeftHand'),right=scene.getObjectByName('mixamorigRightHand');
  if(!left||!right||hero==='bloom')return;
  const gear=new T.Group(),a=new T.Group(),b=new T.Group();
  scene.add(gear);gear.add(a,b);
  const metal=new T.MeshStandardMaterial({color:0x19283d,roughness:.42,metalness:.42});
  const gold=new T.MeshStandardMaterial({color:0xffb552,roughness:.33,metalness:.35});
  const enamel=new T.MeshStandardMaterial({color:0x165980,roughness:.31,metalness:.24});
  const light=new T.MeshBasicMaterial({color:({guardian:0xffec99,bull:0xff7136,sun:0xfff0a4,oak:0x92ff77,spark:0xff64dc,lynx:0x67fff7,ember:0xffb025,ranger:0x75fbff,frost:0x75fbff})[hero]});
  const cuff=new T.CylinderGeometry(1,1,1,16,1,true);
  const braid=new T.TorusGeometry(1,.072,6,18);
  const box=new T.BoxGeometry(),gem=new T.OctahedronGeometry(1),disc=new T.CylinderGeometry(1,1,1,12);
  const add=(parent:T.Group,g:T.BufferGeometry,m:T.Material,x:number,y:number,z:number,w:number,h:number,d:number)=>{
    const part=new T.Mesh(g,m);part.position.set(x,y,z);part.scale.set(w,h,d);parent.add(part);return part;
  };
  if(hero==='guardian'){
    // A stepped brass buckler, enamel face, radial bosses and a double-ended hammer.
    for(const [r,z,m] of [[.38,.02,metal],[.36,.06,gold],[.32,.08,enamel],[.19,.1,gold],[.155,.12,metal]] as const)
      add(a,disc,m,0,0,z,r,.065,r).rotation.x=Math.PI/2;
    for(let i=0;i<8;i++){
      const angle=i*Math.PI/4;
      add(a,gem,gold,.268*Math.sin(angle),.268*Math.cos(angle),.122,.036,.068,.022).rotation.z=-angle;
    }
    add(a,gem,light,0,0,.177,.095,.14,.067);
    add(b,disc,metal,0,.125,0,.031,.72,.031);
    for(const y of [-.21,.16,.27,.51])add(b,disc,gold,0,y,0,.049,.047,.049);
    add(b,box,metal,0,.4,0,.20,.20,.40);
    for(const sign of [-1,1]){
      add(b,box,gold,0,.4,.18*sign,.224,.23,.058);
      add(b,box,enamel,0,.4,.22*sign,.19,.19,.042);
      add(b,gem,light,.107*sign,.4,0,.03,.08,.07);
    }
  }else if(hero==='ranger'){
    add(a,box,metal,0,.038,.21,.105,.106,.84);
    add(a,box,gold,0,.072,.23,.114,.025,.67);
    add(a,box,light,0,.099,.32,.038,.025,.66);
    for(const sign of [-1,1]){
      add(a,box,metal,sign*.172,.05,.46,.39,.068,.09).rotation.y=sign*.46;
      add(a,box,gold,sign*.352,.05,.342,.19,.074,.066).rotation.y=sign*.91;
      add(a,gem,light,sign*.41,.05,.26,.038,.044,.11);
      add(a,box,light,sign*.20,.055,.137,.47,.009,.009).rotation.y=-sign*.51;
    }
    add(a,gem,light,0,.085,.67,.056,.04,.16);
    const anchor=new T.Object3D();anchor.name='projectile_origin';anchor.position.set(0,.085,.8);a.add(anchor);
  }else if(hero==='spark'){
    // Short twin-bore launcher with visible energy cells and a muzzle ring.
    add(a,box,metal,0,.02,.18,.19,.16,.6);
    add(a,box,gold,0,.117,.18,.14,.04,.32);
    add(a,disc,metal,0,.175,.16,.047,.26,.047).rotation.x=Math.PI/2;
    add(a,disc,light,0,.175,.294,.038,.014,.038).rotation.x=Math.PI/2;
    for(const sign of [-1,1]){
      for(const [z,r,len,mat] of [[.47,.08,.37,enamel],[.33,.09,.04,gold],[.54,.089,.024,metal],[.63,.1,.06,gold],[.665,.081,.02,metal],[.678,.044,.009,light]] as const)
        add(a,disc,mat,.083*sign,.05,z,r,len,r).rotation.x=Math.PI/2;
      for(let j=0;j<3;j++)add(a,box,light,sign*.099,.04,j*.07+.06,.025,.08,.033);
    }
  }else if(hero==='lynx'){
    for(const hand of [a,b]){
      add(hand,box,gold,0,0,.11,.2,.028,.04);
      add(hand,gem,metal,0,0,.26,.073,.045,.25);
      add(hand,gem,light,0,.013,.32,.039,.034,.21);
    }
  }else if(hero==='bull'||hero==='ember'){
    for(const hand of [a,b]){
      const r=hero==='bull'?.112:.081;
      add(hand,cuff,metal,0,0,-.055,r,.098,r).rotation.x=Math.PI/2;
      for(const z of [-.105,-.005])add(hand,braid,gold,0,0,z,r,r,r);
      for(let i=0;i<8;i++){
        const angle=i*Math.PI/4;
        add(hand,gem,i%2?gold:light,r*Math.sin(angle),r*Math.cos(angle),-.055,.012,.013,.036);
      }
    }
  }else if(hero==='sun'||hero==='oak'){
    for(const hand of [a,b]){
      const count=hero==='sun'?9:5;
      for(let i=0;i<count;i++){
        const theta=i*2*Math.PI/count;
        add(hand,gem,i%2?gold:light,.121*Math.sin(theta),.16+.121*Math.cos(theta),0,.019,hero==='sun'?.046:.07,.02).rotation.z=-theta;
      }
      add(hand,gem,light,0,.16,0,.065,.093,.065);
    }
  }else{
    for(const hand of [a,b]){
      add(hand,gem,enamel,0,.16,0,.085,.20,.085);
      add(hand,gem,light,0,.18,0,.065,.164,.065).rotation.y=.78;
      for(let i=0;i<3;i++)add(hand,gem,light,.127*Math.sin(i*2.094),.12,.127*Math.cos(i*2.094),.023,.066,.023);
    }
    a.name='projectile_origin';
  }
  const l=new T.Vector3(),r=new T.Vector3(),dir=new T.Vector3(),inv=new T.Matrix4();
  const elbow=new T.Vector3(),forward=new T.Vector3(0,0,1);
  function brace(hand:T.Group,bone:T.Object3D,position:T.Vector3){
    if(!bone.parent)return;
    elbow.setFromMatrixPosition(bone.parent.matrixWorld).applyMatrix4(inv);
    hand.quaternion.setFromUnitVectors(forward,dir.subVectors(position,elbow).normalize());
  }
  let time=0;
  function update(dt:number){
    time+=dt;
    scene.updateWorldMatrix(true,true);inv.copy(scene.matrixWorld).invert();
    l.setFromMatrixPosition(left!.matrixWorld).applyMatrix4(inv);
    r.setFromMatrixPosition(right!.matrixWorld).applyMatrix4(inv);
    a.position.copy(l);b.position.copy(r);
    if(hero==='ranger'||hero==='spark'){
      a.position.copy(r);
      dir.subVectors(l,r).normalize();
      a.rotation.set(-Math.asin(T.MathUtils.clamp(dir.y,-1,1)),Math.atan2(dir.x,dir.z),0,'YXZ');
    }else if(hero==='guardian'){
      a.position.z+=.07;a.rotation.y=T.MathUtils.clamp(l.x*1.6,-.8,.8);
      b.rotation.set(.25+(r.z+.25)*.8,0,.15);
    }else{
      if(hero==='bull'||hero==='ember'){
        brace(a,left!,l);brace(b,right!,r);
      }else if(hero==='lynx'){
        a.rotation.set(.4-l.y*.35,.48,0);b.rotation.set(.4-r.y*.35,-.48,0);
      }else if(hero==='sun'||hero==='oak'){
        a.rotation.z=time*1.7;b.rotation.z=-time*1.7;
      }else{a.rotation.y=time*1.8;b.rotation.y=-time*1.8;}
    }
  }
  update(0);
  return {update,dispose(){gear.removeFromParent();for(const res of [box,gem,disc,braid,cuff,metal,gold,enamel,light])res.dispose();}};
}
