declare const __LINEUP__:Record<'ranger'|'guardian'|'frost',typeof __MOONBLOOM__>;
export const lineup=__LINEUP__;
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
  ranger: lineup.ranger?.portrait ?? PATHFINDER_ART.portrait,
  frost: lineup.frost?.portrait ?? '/models/grayharbor/frost.webp',
  guardian: lineup.guardian?.portrait ?? '/models/grayharbor/guardian.webp',
} as const;

/** Static full-body views for devices without a WebGL context. */
export const HERO_FULL_VIEWS = {
  bloom: moonbloom?.full ?? "",
  ranger: lineup.ranger?.full ?? '/models/grayharbor/ranger-full.webp',
  frost: lineup.frost?.full ?? '/models/grayharbor/frost-full.webp',
  guardian: lineup.guardian?.full ?? '/models/grayharbor/guardian-full.webp',
} as const;
