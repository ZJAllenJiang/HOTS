import type {Hero,Renderer} from './contracts';
import {BUILD_LABEL,FrameBudget,saveSettings,type Settings} from './settings';

export function mountDesktop(renderer:Renderer|null,settings:Settings,pause:()=>void){
  const panel=document.createElement('details');panel.className='desktop-settings';
  panel.innerHTML=`<summary>画质与操作</summary><div class="settings-body">
    <p>${BUILD_LABEL} · <span id="match-fps">进入对局后显示帧率</span></p>
    <label>画质 <select id="quality"><option value="low">节能 · 1× / 无阴影</option><option value="balanced">均衡 · 自动调节</option><option value="high">高清 · 2×</option></select></label>
    <label>操作 <select id="controls"><option value="mouse">鼠标 · 右键移动</option><option value="trackpad">触控板 · 左键移动</option></select></label>
    <p>按住右键拖动可连续转向，触控板模式可用左键拖动。点击敌人追击，红色分段圈标记目标。空闲时原地普攻。Mac 可用 Control + 单击移动。Q / W / E / R 施法，S 停止移动和普攻，Esc 暂停。切出窗口后自动暂停。</p>
    <details class="model-import"><summary>模型验收 · 导入 GLB</summary>
      <p>替换当前槽位的 3D 模型，仅在本次页面中使用，不会上传。技能仍为原型。</p>
      <label>角色槽位 <select id="model-hero"><option value="ranger">远程 · 灰港猎手</option><option value="frost">法师 · 霜棱术士</option><option value="guardian">坦克 · 破晓卫士</option></select></label>
      <label>模型文件 <input id="model-file" type="file" accept=".glb"></label>
      <p id="model-status" role="status">可导入含骨骼和动作的原创 GLB 来替换角色模型。</p>
    </details><button id="settings-close">完成</button></div>`;
  document.body.append(panel);
  const quality=panel.querySelector<HTMLSelectElement>('#quality')!;quality.value=settings.quality;
  const controls=panel.querySelector<HTMLSelectElement>('#controls')!;controls.value=settings.controls;
  const budget=new FrameBudget();
  quality.addEventListener('change',()=>{
    budget.reset();frames=seconds=0;fps.textContent='等待对局采样';
    settings.quality=quality.value as Settings['quality'];saveSettings(settings);renderer?.setQuality(settings.quality);});
  controls.addEventListener('change',()=>{settings.controls=controls.value as Settings['controls'];saveSettings(settings);});
  panel.addEventListener('toggle',()=>{if(panel.open)pause();});
  panel.querySelector('#settings-close')!.addEventListener('click',()=>{panel.open=false;panel.querySelector('summary')!.focus();});
  const input=panel.querySelector<HTMLInputElement>('#model-file')!;
  input.disabled=!renderer;
  input.addEventListener('change',async()=>{
    const file=input.files?.[0];if(!file||!renderer)return;
    const status=panel.querySelector<HTMLElement>('#model-status')!;
    if(file.size>32*1024*1024){status.textContent='文件超过 32 MB，请先优化贴图和网格。';return;}
    input.disabled=true;status.textContent='正在检查模型、贴图与动作…';
    try {status.textContent=await renderer.importModel(panel.querySelector<HTMLSelectElement>('#model-hero')!.value as Hero,await file.arrayBuffer());}
    catch(error){status.textContent=error instanceof Error?error.message:'模型载入失败，请检查 GLB。';}
    finally{input.disabled=false;input.value='';}
  });
  const fps=panel.querySelector<HTMLElement>('#match-fps')!;
  let frames=0,seconds=0;
  return {
    recordFrame(dt:number){
      if(dt<=0){frames=seconds=0;budget.reset(budget.level);return;}
      frames++;seconds+=dt;
      if(seconds>=1){
        const rate=frames/seconds;
        if(settings.quality==='balanced'&&budget.sample(rate)){
          renderer?.setQuality(settings.quality,budget.level);
        }
        const detail=['',' · 已关闭阴影',' · 轻量渲染'][budget.level];
        fps.textContent='最近对局 '+Math.max(1,Math.round(rate))+' FPS'+detail;
        frames=seconds=0;
      }
    },
    destroy(){panel.remove();}
  };
}
