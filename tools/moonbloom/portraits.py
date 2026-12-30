"""Run from repo root with Vite on 127.0.0.1:5173 and Python Playwright installed."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import base64, os, sys
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'), args=['--enable-unsafe-swiftshader','--no-sandbox'])
    page = browser.new_page()
    page.route('**/render-portraits',lambda route:route.fulfill(content_type='text/html',body='<body></body>'))
    page.goto('http://127.0.0.1:5173/render-portraits')
    for hero in sys.argv[1:] or ['bloom','ranger','guardian','frost']:
        frames = page.evaluate("""async hero=>{
          await import('/@vite/client');
          const {HeroModels}=await import('/src/model-assets.ts');
          const {HeroShowcase}=await import('/src/hero-showcase.ts');
          const {WebGLRenderer,ACESFilmicToneMapping}=await import('/node_modules/three/build/three.module.js');
          const models=new HeroModels(()=>{});
          const file=hero==='bloom'?'sylvara.glb':hero+'/hero.glb';
          await models.import(hero,await (await fetch('/models/moonbloom/'+file)).arrayBuffer(),hero==='ranger',hero!=='bloom');
          const stage=new HeroShowcase();
          stage.select(hero,models);
          const renderer=new WebGLRenderer({alpha:true,antialias:true});
          renderer.toneMapping=ACESFilmicToneMapping;renderer.toneMappingExposure=1.25;
          const images=[false,true].map(close=>{
            const w=close?384:768,h=close?384:1024;
            renderer.setSize(w,h);stage.resize(w,h);
            stage.update(.1,false,{close});
            renderer.render(stage.scene,stage.camera);
            return renderer.domElement.toDataURL('image/webp',.94).split(',')[1];
          });
          stage.dispose();models.dispose();renderer.dispose();
          return images;
        }""",hero)
        for name, data in zip(['full','face'],frames):
            (Path('public/models/moonbloom')/('' if hero=='bloom' else hero)/(name+'.webp')).write_bytes(base64.b64decode(data))
    browser.close()
