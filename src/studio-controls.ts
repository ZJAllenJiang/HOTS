export interface StudioView { intro?:number; yaw?: number; close: boolean }

export function mountStudioControls(host:HTMLElement, signal:AbortSignal) {
  const view:StudioView = {close:false};
  const panel = document.createElement('div');
  panel.className = 'studio-controls';
  panel.setAttribute('role','group');
  panel.setAttribute('aria-label','模型视角');
  panel.innerHTML = `
    <button type="button" aria-label="向左旋转" title="向左旋转"><svg viewBox="0 0 20 20"><path d="m12 4-6 6 6 6"/></svg></button>
    <button type="button" aria-pressed="false">近看</button>
    <button type="button" aria-label="向右旋转" title="向右旋转"><svg viewBox="0 0 20 20"><path d="m8 4 6 6-6 6"/></svg></button>
    <button type="button">复位</button>`;
  host.after(panel);
  const [left,zoom,right,reset] = Array.from(panel.querySelectorAll('button'));
  function turn(delta:number) {
    view.yaw = (view.yaw ?? Number(host.dataset.angle ?? 0)) + delta;
  }
  function setZoom(close:boolean) {
    view.close = close;
    zoom.textContent = close ? '全身' : '近看';
    zoom.setAttribute('aria-pressed',String(close));
    host.classList.toggle('detail-view',close);
  }
  function restore() {
    view.yaw = undefined;
    setZoom(false);
  }
  left.onclick = () => turn(-Math.PI / 4);
  right.onclick = () => turn(Math.PI / 4);
  zoom.onclick = () => setZoom(!view.close);
  reset.onclick = restore;
  let grab:number | undefined, lastX=0;
  host.addEventListener('pointerdown', event => {
    if (event.button!==0 || !event.isPrimary) return;
    host.setPointerCapture(event.pointerId);
    grab=event.pointerId;
    lastX=event.clientX;
  },{signal});
  host.addEventListener('pointermove',event => {
    if (grab!==event.pointerId) return;
    turn((lastX-event.clientX)*2*Math.PI/Math.max(240,host.clientWidth));
    lastX=event.clientX;
  },{signal});
  host.addEventListener('lostpointercapture',()=>{grab=undefined;},{signal});
  return {view,restore};
}
