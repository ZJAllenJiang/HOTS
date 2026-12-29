declare const __MOONBLOOM__: {model:string;portrait:string;full:string}|null;
export const moonbloom=__MOONBLOOM__;
/** Source model and portrait for every Grayharbor Pathfinder entry point. */
export const PATHFINDER_ART = {
  name: '灰港猎手',
  title: 'GRAYHARBOR PATHFINDER',
  model: '/models/grayharbor/pathfinder.glb',
  portrait: '/models/grayharbor/portrait.webp',
} as const;

export const HERO_PORTRAITS = {
  bloom: moonbloom?.portrait ?? "",
  ranger: PATHFINDER_ART.portrait,
  frost: '/models/grayharbor/frost.webp',
  guardian: '/models/grayharbor/guardian.webp',
} as const;

/** Static full-body views for devices without a WebGL context. */
export const HERO_FULL_VIEWS = {
  bloom: moonbloom?.full ?? "",
  ranger: '/models/grayharbor/ranger-full.webp',
  frost: '/models/grayharbor/frost-full.webp',
  guardian: '/models/grayharbor/guardian-full.webp',
} as const;
