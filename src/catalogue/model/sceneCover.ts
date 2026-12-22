import type { OcclusionZone } from "../../domain";

type Pair = readonly [number, number];
const outline = (id: string, points: readonly Pair[]): OcclusionZone => ({ id, outline: points.map(([x, y]) => ({ x, y })) });
/** Lily pads and round stones are painted as ellipses. */
const oval = (id: string, x: number, y: number, radiusX: number, radiusY: number): OcclusionZone =>
  outline(id, Array.from({ length: 20 }, (_, index) => [x + Math.cos(index * Math.PI / 10) * radiusX, y + Math.sin(index * Math.PI / 10) * radiusY] as const));

/**
 * Scenery that stands in front of the animals, traced along its painted edge in the background
 * plate. Coordinates are fractions of the plate, so an edge stays on its plant on every screen.
 */
export const balconyCover = [
  outline("planter", [[.809, .733], [.818, .7], [.832, .688], [.846, .655], [.856, .672], [.868, .64], [.88, .66], [.897, .632], [.91, .662], [.925, .652], [.934, .69], [.948, .72], [.958, .765], [.968, .787], [.972, .92], [.857, .895], [.809, .82]]),
] as const;

export const koiCover = [
  oval("pad-far-left", .157, .768, .067, .078), oval("pad-front-left", .235, .872, .065, .082), oval("pad-violet", .336, .774, .053, .056),
  oval("pad-middle", .293, .685, .05, .055), oval("pad-front", .359, .901, .052, .062), oval("pad-upper", .204, .643, .047, .05),
  oval("pad-small", .261, .516, .038, .036), oval("pad-bright", .378, .641, .03, .03), oval("pad-right", .785, .78, .051, .057), oval("pad-notched", .671, .828, .044, .05),
  oval("lotus", .88, .206, .038, .034), oval("pad-far-right", .936, .314, .047, .043),
  oval("stone-moss", .866, .555, .046, .042), oval("stone-round", .855, .662, .051, .051),
  outline("rock", [[.777, 1], [.778, .93], [.79, .87], [.812, .81], [.846, .745], [.884, .69], [.925, .652], [.965, .638], [1, .636], [1, 1]]),
  outline("rock-back", [[.874, .485], [.884, .44], [.91, .4], [.945, .375], [1, .364], [1, .578], [.94, .57], [.9, .53]]),
] as const;

export const beetleCover = [
  outline("fern-left", [[.105, .318], [.14, .312], [.175, .317], [.205, .333], [.228, .358], [.25, .39], [.27, .42], [.287, .452], [.305, .494], [.285, .484], [.262, .474], [.243, .458], [.222, .44], [.205, .424], [.187, .4], [.165, .388], [.148, .372], [.132, .352]]),
  outline("fern-right", [[.719, .515], [.728, .484], [.742, .455], [.752, .42], [.77, .386], [.79, .36], [.808, .372], [.83, .336], [.845, .36], [.868, .33], [.888, .352], [.915, .337], [.922, .37], [.95, .365], [.978, .355], [.965, .39], [.945, .415], [.925, .43], [.905, .452], [.888, .47], [.878, .505], [.862, .518], [.846, .5], [.826, .518], [.806, .505], [.79, .497], [.772, .49], [.752, .49], [.737, .5]]),
  outline("rock-right", [[.752, .8], [.772, .75], [.79, .71], [.808, .668], [.828, .635], [.855, .604], [.885, .583], [.92, .573], [.955, .576], [1, .6], [1, 1], [.9, 1], [.86, .86], [.81, .83]]),
] as const;
