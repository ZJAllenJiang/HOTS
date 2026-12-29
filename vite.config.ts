import {existsSync} from 'node:fs';
import {defineConfig} from 'vite';

const assets={model:'/models/moonbloom/sylvara.glb',portrait:'/models/moonbloom/face.webp',full:'/models/moonbloom/full.webp'};
const ready=Object.values(assets).every(path=>existsSync('public'+path));
export default defineConfig({
  define:{__MOONBLOOM__:JSON.stringify(ready?assets:null)},
  server:{host:'0.0.0.0',allowedHosts:true},build:{target:'es2022'}
});
