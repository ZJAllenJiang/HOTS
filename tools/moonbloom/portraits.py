"""Run from repo root with Vite on 127.0.0.1:5173 and Python Playwright installed."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import base64, os
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'), args=['--enable-unsafe-swiftshader','--no-sandbox'])
    page = browser.new_page()
    page.goto('http://127.0.0.1:5173/')
    frames = page.evaluate("""async()=>{
      const {HeroModels}=await import('/src/model-assets.ts');
      const {HeroShowcase}=await import('/src/hero-showcase.ts');
      const {WebGLRenderer}=await import('/node_modules/three/build/three.module.js');
      const models=new HeroModels(()=>{});
      await models.import('bloom',await (await fetch('/models/moonbloom/sylvara.glb')).arrayBuffer());
      const stage=new HeroShowcase();
      stage.select('bloom',models);
      const renderer=new WebGLRenderer({alpha:true,antialias:true});
      return [false,true].map(close=>{
        const w=close?384:768,h=close?384:1024;
        renderer.setSize(w,h);stage.resize(w,h);
        stage.update(.1,false,{close,yaw:-.42});
        renderer.render(stage.scene,stage.camera);
        return renderer.domElement.toDataURL('image/webp',.94).split(',')[1];
      });
    }""")
    for name, data in zip(['full','face'],frames):
        Path('public/models/moonbloom/'+name+'.webp').write_bytes(base64.b64decode(data))
    browser.close()
