import type {Hero,State,Unit} from './contracts';
import {HERO_PORTRAITS} from './pathfinder-art';

const color=['#62deff','#ff737c'];
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const point=(u:Unit)=>({x:150+u.x*3.88,y:58+u.z*4.8});
const icons=new Map<Hero,HTMLImageElement>();
function icon(h:Hero){
  let pic=icons.get(h);
  if(!pic){pic=new Image();pic.src=HERO_PORTRAITS[h];icons.set(h,pic);}
  return pic;
}
export function mapMarkers(s:State){
  const spots=s.units.filter(u=>u.kind==='hero'&&u.alive).map(u=>({u,...point(u)}));
  // Separate clustered portraits while keeping the player anchored at the order position.
  for(let pass=0;pass<10;pass++){
    spots.forEach((a,i)=>{
      for(let j=0;j<i;j++){
        const b=spots[j],dx=a.x-b.x,dy=a.y-b.y,d=Math.hypot(dx,dy);
        if(d>=25)continue;
        const angle=d?Math.atan2(dy,dx):i*2.4;
        const push=(25-d)*(b.u.id===s.playerId?1:.5);
        const x=Math.cos(angle)*push,y=Math.sin(angle)*push;
        a.x=clamp(a.x+x,15,285);a.y=clamp(a.y+y,15,101);
        if(b.u.id!==s.playerId){b.x=clamp(b.x-x,15,285);b.y=clamp(b.y-y,15,101);}
      }
    });
  }
  return spots.reverse();
}
export function drawMap(canvas:HTMLCanvasElement,s:State){
  const c=canvas.getContext('2d');if(!c)return;
  c.setTransform(2,0,0,2,0,0);
  c.clearRect(0,0,300,116);
  const field=c.createLinearGradient(0,0,300,0);
  field.addColorStop(0,'#16445a');field.addColorStop(.5,'#162433');field.addColorStop(1,'#522736');
  c.fillStyle=field;c.fillRect(0,8,300,100);
  c.strokeStyle='#c7dcff38';c.lineWidth=1;
  c.strokeRect(-1,8,302,100);
  c.setLineDash([3,6]);c.beginPath();c.moveTo(0,58);c.lineTo(300,58);c.stroke();c.setLineDash([]);
  c.beginPath();c.arc(150,58,21,0,Math.PI*2);c.stroke();
  for(const u of s.units){
    const {x,y}=point(u);
    c.fillStyle=color[u.team];c.strokeStyle=color[u.team];
    if(!u.alive){
      if(u.kind==='hero'){
        c.lineWidth=2;c.beginPath();c.moveTo(x-3,y-3);c.lineTo(x+3,y+3);c.moveTo(x+3,y-3);c.lineTo(x-3,y+3);c.stroke();
      }
    }else if(u.kind==='core'||u.kind==='tower'){
      c.save();c.translate(x,y);if(u.kind==='core')c.rotate(Math.PI/4);
      c.fillRect(-6,-6,12,12);c.fillStyle='#0b1525';c.fillRect(-3,-3,6,6);c.restore();
    }else if(u.kind!=='hero'){
      const r=u.kind==='dummy'?3.6:1.8;
      c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
    }
  }
  for(const {u,x,y} of mapMarkers(s)){
    const p=point(u),self=u.id===s.playerId,pic=icon(u.hero);
    const tint=self?'#ffe197':color[u.team];
    c.strokeStyle=tint;c.lineWidth=1;c.beginPath();c.moveTo(p.x,p.y);c.lineTo(x,y);c.stroke();
    c.save();c.translate(x,y);c.fillStyle='#091523';
    c.beginPath();c.arc(0,0,12,0,Math.PI*2);c.fill();
    c.save();c.clip();if(pic.naturalWidth)c.drawImage(pic,-12,-12,24,24);c.restore();
    c.lineWidth=2;c.beginPath();c.arc(0,0,11.6,-Math.PI/2,Math.PI*2*u.hp/u.maxHp-Math.PI/2);c.stroke();
    if(self){c.lineWidth=1;c.beginPath();c.arc(0,0,14,0,Math.PI*2);c.stroke();}
    c.restore();
  }
}
