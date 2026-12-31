import type {Hero,Key,NewHero} from './contracts';
import type {Ability} from './sim';

// Each pair fills the same lane responsibility on opposite sides.
export const pairs:Hero[][]=[['guardian','bull'],['sun','bloom'],['spark','ranger'],['frost','oak'],['lynx','ember']];
export function draft(hero:Hero){
  const allies=pairs.map(([a,b],i)=>hero===a||hero===b?hero:i%2?b:a);
  return [[hero,...allies.filter(h=>h!==hero)],pairs.map(([a,b],i)=>allies[i]===a?b:a)];
}
function profile(name:string,en:string,role:string,tag:string,color:string,description:string){
  return {name,en,role,tag,color,description,difficulty:'进阶',stats:[3,3,3]};
}
export const profiles={
 bull:profile('赤角战魁','BRASSHORN','近战坦克','冲阵 · 击退','#ff8450','用冲锋绕到敌人背后，再用震蹄把他们推回己方阵线。'),
 sun:profile('曜光祭司','SOLCREST','远程辅助','净化 · 补给','#ffe177','为减速的队友净化，再用日冕同时补充生命与法力。'),
 oak:profile('古木之心','GNARLROOT','控场法师','牵引 · 缠绕','#9cdc72','先用盘根把敌人拉向中心，再用千枝牢笼封住退路。'),
 spark:profile('霓火炮手','CINDERWINK','远程射手','重炮 · 后跳','#ff71c5','远距离炮击伤害更高。向追兵瞄准反冲炮，借后坐力撤离。'),
 lynx:profile('雾影双刃','LYNXSTRIDE','近战刺客','突袭 · 斩杀','#68f7dc','用穿雾切入，在敌人生命低于四成时以断月收割。'),
 ember:profile('烬火拳师','FLAMEBRAND','近战斗士','破阵 · 吸血','#ffad43','贴身命中裂焰拳能回血。先用灼步接近，再打出连招。'),
};
export const attributes={
 bull:{hp:3100,mana:400,damage:80,range:3,speed:5.05},
 sun:{hp:1770,mana:600,damage:59,range:7.4,speed:5.65},
 oak:{hp:2260,mana:520,damage:69,range:6.1,speed:5.25},
 spark:{hp:1620,mana:460,damage:85,range:8.6,speed:5.9},
 lynx:{hp:1830,mana:410,damage:94,range:2.8,speed:6.65},
 ember:{hp:2240,mana:420,damage:87,range:3.1,speed:6.1},
};
export interface Spell extends Ability {
 icon:string;radius:number;hit:number;heal?:number;mana?:number;shove?:number;advance?:number;
 slow?:number;cleanse?:boolean;drain?:number;execute?:number;long?:number;
}
function skill(name:string,icon:string,description:string,cost:number,cooldown:number,range:number,radius:number,hit:number,bonus:Partial<Spell>={}):Spell{
 return {name,icon,description,cost,cooldown,range,radius,hit,...bonus};
}
export const kits:Record<NewHero,Record<Key,Spell>>={
 bull:{
  q:skill('破城角','◆','冲向落点，造成 145 伤害。',32,6,7,2.6,145,{advance:1}),
  w:skill('震蹄','✹','造成 125 伤害，从自身向外击退敌人 2.5 米。',45,10,4,3.8,125,{shove:2.5}),
  e:skill('战吼','♜','回复自身 240 生命，减速目标区域敌人 1.4 秒。',42,13,6,4,0,{drain:240,slow:1.4}),
  r:skill('地脉崩裂','✴','震裂大地，造成 310 伤害并定身 1 秒。',95,39,8,5.2,310,{slow:-1})},
 sun:{
  q:skill('日芒','✦','灼烧目标区域，造成 150 伤害。',28,4,12,2.6,150),
  w:skill('金泉','✚','为区域友方英雄恢复 190 生命和 35 法力。',65,9,12,4.5,0,{heal:190,mana:35}),
  e:skill('净光','✧','解除友方减速与定身，恢复 115 生命。',42,11,11,4,0,{cleanse:true,heal:115}),
  r:skill('日冕','☀','友军恢复 340 生命和 80 法力，敌人受到 205 伤害。',110,40,14,6,205,{heal:340,mana:80})},
 oak:{
  q:skill('刺藤','❖','造成 135 伤害并减速 1.3 秒。',32,5,11,2.8,135,{slow:1.3}),
  w:skill('盘根','◎','将敌人向落点牵引最多 2.6 米，造成 120 伤害。',55,11,11,4.2,120,{shove:-2.6}),
  e:skill('新芽','✚','恢复范围友军 150 生命。',48,12,9,3.6,0,{heal:150}),
  r:skill('千枝牢笼','✳','造成 280 伤害并定身 1.6 秒。',105,42,13,5.2,280,{slow:-1.6})},
 spark:{
  q:skill('增压弹','◈','造成 140 伤害。落点距离至少 9 米时额外造成 80 伤害。',32,5,15,2.1,140,{long:80}),
  w:skill('碎星雷','✷','爆破区域造成 135 伤害并减速 1.5 秒。',49,10,12,3.8,135,{slow:1.5}),
  e:skill('反冲炮','«','向目标开火造成 100 伤害，自身反向弹开 5 米。',35,12,8,2.7,100,{advance:-5}),
  r:skill('霓虹轰炸','✺','造成 320 伤害。落点距离至少 9 米时额外造成 105 伤害。',95,38,18,5.1,320,{long:105})},
 lynx:{
  q:skill('交错斩','✕','双刃交击，造成 200 伤害。',30,4,5,2.4,200),
  w:skill('雾锁','⌘','造成 130 伤害并减速 2 秒。',42,9,8,3.1,130,{slow:2}),
  e:skill('穿雾','»','突进并对落点敌人造成 85 伤害。',38,10,8,2.3,85,{advance:1}),
  r:skill('断月','☾','造成 295 伤害，对生命低于 40% 的非建筑目标额外造成 265 伤害。',90,34,6,3.1,295,{execute:265})},
 ember:{
  q:skill('裂焰拳','◉','造成 165 伤害，命中非建筑目标时回复 90 生命。',27,4.5,5,2.5,165,{drain:90}),
  w:skill('升龙击','↑','造成 145 伤害并击退敌人 1.5 米。',40,9,5,3.3,145,{shove:1.5}),
  e:skill('灼步','»','突进至落点并减速周围敌人 1.2 秒。',35,10,7,3,0,{advance:1,slow:1.2}),
  r:skill('红莲破','✹','飞踢至落点，造成 355 伤害。命中非建筑目标回复 220 生命。',90,36,9,4,355,{advance:1,drain:220})}
};
export function spell(hero:Hero,key:Key){return hero in kits?kits[hero as NewHero][key]:undefined;}
