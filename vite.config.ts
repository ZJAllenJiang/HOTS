import {existsSync} from 'node:fs';
import {defineConfig} from 'vite';
function assets(slot:string,filename='hero.glb'){
  const dir='/models/moonbloom/'+slot;
  const set={model:dir+filename,portrait:dir+'face.webp',full:dir+'full.webp'};
  return Object.values(set).every(path=>existsSync('public'+path))?set:null;
}
const lineup={bull:assets('bull/'),sun:assets('sun/'),oak:assets('oak/'),spark:assets('spark/'),lynx:assets('lynx/'),ember:assets('ember/'),ranger:assets('ranger/'),guardian:assets('guardian/'),frost:assets('frost/')};
export default defineConfig({
  define:{__MOONBLOOM__:JSON.stringify(assets('','sylvara.glb')),__LINEUP__:JSON.stringify(lineup)},
  server:{host:'0.0.0.0',allowedHosts:true},build:{target:'es2022'}
});
