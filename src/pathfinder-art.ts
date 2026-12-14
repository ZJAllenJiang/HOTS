/** Source model and portrait for every Grayharbor Pathfinder entry point. */
export const PATHFINDER_ART = {
  name: '灰港猎手',
  title: 'GRAYHARBOR PATHFINDER',
  model: '/models/grayharbor/pathfinder.glb',
  portrait: '/models/grayharbor/portrait.webp',
} as const;

export const HERO_PORTRAITS = {
  ranger: PATHFINDER_ART.portrait,
  frost: '/models/grayharbor/frost.webp',
  guardian: '/models/grayharbor/guardian.webp',
} as const;
