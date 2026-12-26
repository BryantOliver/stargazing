import { sky } from '../data';
import type { Equipment, TargetKind } from '../shared/types';

/** What is seen with one piece of equipment, and how dark a sky (naked-eye limiting magnitude) that needs. */
export type Look = [equipment: Equipment, needsLimit: number, blurb: string];

export interface FixedTarget {
  id: string;
  name: string;
  kind: TargetKind;
  at: readonly [number, number];
  magnitude: number | null;
  /** 0-100: how rewarding it is to look at when conditions are ideal. */
  value: number;
  /** Simplest equipment first; the first one the sky allows is used. */
  looks: Look[];
  /** Overrides how much sky glow spoils this kind of object, 0 (not at all) to about 1.5. */
  glare?: number;
}

function messier(id: string, name: string, kind: TargetKind, value: number, looks: Look[], glare?: number): FixedTarget {
  const entry = sky.messier.find((m) => m.id === id);
  if (!entry) throw new Error(`${id} is missing from the sky data`);
  return { id: id.toLowerCase(), name, kind, at: entry.at, magnitude: entry.mag, value, looks, ...(glare !== undefined && { glare }) };
}

const DEEP_SKY: FixedTarget[] = [
  messier('M31', 'Andromeda Galaxy', 'galaxy', 92, [
    ['eye', 5.6, 'A long, faint smudge to the naked eye that binoculars stretch into a soft oval glow.'],
    ['binoculars', 3.9, 'An oval patch of pale light with a brighter middle; no spiral arms will show.'],
  ], 0.8),
  messier('M33', 'Triangulum Galaxy', 'galaxy', 45, [
    ['binoculars', 6, 'A large, very faint round glow that needs a truly dark sky.'],
  ]),
  messier('M81', 'Bode\'s and Cigar Galaxies (M81, M82)', 'galaxy', 62, [
    ['telescope', 5.2, 'Two faint smudges in one low-power view, one oval and one thin.'],
  ]),
  messier('M51', 'Whirlpool Galaxy', 'galaxy', 58, [
    ['telescope', 5.6, 'Two small faint glows side by side; the spiral needs a large telescope and a dark sky.'],
  ]),
  messier('M104', 'Sombrero Galaxy', 'galaxy', 45, [
    ['telescope', 5.5, 'A small, faint sliver of light with a brighter centre.'],
  ]),
  messier('M83', 'Southern Pinwheel Galaxy', 'galaxy', 48, [
    ['telescope', 5.7, 'A dim round glow with a small brighter core.'],
  ]),
  messier('M65', 'Leo galaxy pair (M65, M66)', 'galaxy', 45, [
    ['telescope', 5.6, 'Two faint ovals of light in the same low-power view.'],
  ]),
  messier('M87', 'Virgo A Galaxy', 'galaxy', 36, [
    ['telescope', 5.6, 'A small round smudge: a giant galaxy more than 50 million light years away.'],
  ]),
  messier('M42', 'Orion Nebula', 'nebula', 97, [
    ['eye', 5.3, 'A fuzzy spot in Orion\'s Sword; binoculars show a grey glow around it.'],
    ['binoculars', 4.2, 'A small misty glow around the middle of Orion\'s Sword.'],
    ['telescope', 3.2, 'A grey, fan-shaped mist around four close stars called the Trapezium.'],
  ], 0.6),
  messier('M8', 'Lagoon Nebula', 'nebula', 72, [
    ['binoculars', 5.3, 'A small grey haze beside a loose knot of stars.'],
    ['telescope', 4.6, 'A star cluster wrapped in faint grey mist.'],
  ]),
  messier('M17', 'Omega Nebula', 'nebula', 56, [
    ['telescope', 5.1, 'A short grey streak with a hook at one end, a little like a swan.'],
  ]),
  messier('M27', 'Dumbbell Nebula', 'nebula', 68, [
    ['telescope', 4.7, 'A small, grey, rounded glow pinched in the middle like an apple core.'],
  ], 0.8),
  messier('M57', 'Ring Nebula', 'nebula', 70, [
    ['telescope', 4, 'A tiny grey smoke ring at around 100 times magnification.'],
  ], 0.5),
  messier('M1', 'Crab Nebula', 'nebula', 42, [
    ['telescope', 5.4, 'A dim oval smudge with no obvious detail.'],
  ]),
  messier('M45', 'Pleiades', 'cluster', 91, [
    ['eye', 3.9, 'A tight little group: most people count six or seven stars, and binoculars show dozens.'],
    ['binoculars', 0, 'Dozens of bright white stars filling the middle of the view.'],
  ], 0.25),
  messier('M44', 'Beehive Cluster', 'cluster', 74, [
    ['eye', 5.6, 'A misty patch that binoculars break up into dozens of stars.'],
    ['binoculars', 3.4, 'A loose swarm of a few dozen stars.'],
  ]),
  messier('M35', 'Shoe-Buckle Cluster', 'cluster', 60, [
    ['binoculars', 4.5, 'A hazy patch speckled with faint stars at the feet of Gemini.'],
  ]),
  messier('M37', 'Salt and Pepper Cluster', 'cluster', 57, [
    ['telescope', 4.4, 'A rich, even sprinkle of faint stars.'],
  ]),
  messier('M41', 'Little Beehive Cluster', 'cluster', 58, [
    ['binoculars', 4.1, 'A small scatter of stars in the same binocular view as Sirius.'],
  ]),
  messier('M47', 'Cluster M47', 'cluster', 50, [
    ['binoculars', 4.1, 'A small, coarse group of bright and faint stars.'],
  ]),
  messier('M34', 'Spiral Cluster', 'cluster', 48, [
    ['binoculars', 4.5, 'A loose handful of faint stars, easy to pick out from its surroundings.'],
  ]),
  messier('M39', 'Cluster M39', 'cluster', 44, [
    ['binoculars', 4.2, 'A wide, sparse triangle of stars in Cygnus.'],
  ]),
  messier('M6', 'Butterfly Cluster', 'cluster', 62, [
    ['binoculars', 4.3, 'A small bright knot of stars with a rough butterfly outline.'],
  ]),
  messier('M7', 'Ptolemy\'s Cluster', 'cluster', 74, [
    ['eye', 5.6, 'A hazy patch near the tail of Scorpius that binoculars turn into a bright scatter of stars.'],
    ['binoculars', 3.7, 'A big, bright scatter of several dozen stars.'],
  ]),
  messier('M11', 'Wild Duck Cluster', 'cluster', 66, [
    ['binoculars', 5.2, 'A small, fuzzy, wedge-like patch; a telescope is needed to see its stars.'],
    ['telescope', 4.2, 'A dense fan of many faint stars with one brighter one.'],
  ]),
  messier('M13', 'Great Hercules Cluster', 'cluster', 81, [
    ['binoculars', 5.4, 'A small, round, fuzzy spot; a telescope starts to show grains of light at its edges.'],
    ['telescope', 4, 'A round powdery ball, with single stars at the edges in larger telescopes.'],
  ], 0.6),
  messier('M92', 'Cluster M92', 'cluster', 50, [
    ['telescope', 4.3, 'A small round glow with a bright centre.'],
  ], 0.6),
  messier('M3', 'Cluster M3', 'cluster', 63, [
    ['telescope', 4.3, 'A round, powdery glow, with stars at its edges in larger telescopes.'],
  ], 0.6),
  messier('M5', 'Cluster M5', 'cluster', 66, [
    ['telescope', 4.2, 'A bright, slightly oval ball of haze with a grainy edge.'],
  ], 0.6),
  messier('M15', 'Great Pegasus Cluster', 'cluster', 58, [
    ['telescope', 4.2, 'A small round glow with a very bright, star-like centre.'],
  ], 0.6),
  messier('M2', 'Cluster M2', 'cluster', 52, [
    ['telescope', 4.4, 'A small, round, evenly fading ball of haze.'],
  ], 0.6),
  messier('M22', 'Great Sagittarius Cluster', 'cluster', 72, [
    ['binoculars', 5, 'A round misty spot near the lid of the Teapot.'],
    ['telescope', 4.1, 'A large grainy ball, with many single stars in a medium telescope.'],
  ], 0.6),
  messier('M4', 'Spider Globular Cluster', 'cluster', 57, [
    ['telescope', 4.7, 'A loose, faint ball of haze right beside bright Antares.'],
  ], 0.8),
  messier('M79', 'Cluster M79', 'cluster', 36, [
    ['telescope', 4.8, 'A small, faint, round smudge.'],
  ]),
  messier('M24', 'Sagittarius Star Cloud', 'milky-way', 63, [
    ['binoculars', 5.4, 'A bright patch of Milky Way packed with faint stars.'],
  ], 1.1),
  { id: 'ngc-869', name: 'Double Cluster', kind: 'cluster', at: [35.1, 57.14], magnitude: 3.7, value: 85, looks: [
    ['eye', 5.7, 'A hazy spot near Cassiopeia\'s W that binoculars split into two knots of stars.'],
    ['binoculars', 3.8, 'Two small knots of stars side by side.'],
  ] },
  { id: 'ngc-457', name: 'Owl Cluster', kind: 'cluster', at: [19.9, 58.29], magnitude: 6.4, value: 52, looks: [
    ['telescope', 4.2, 'A small stick figure of stars with two bright eyes.'],
  ] },
  { id: 'hyades', name: 'Hyades', kind: 'cluster', at: [66.75, 15.87], magnitude: 0.5, value: 66, glare: 0.25, looks: [
    ['eye', 4.3, 'A V of stars beside bright Aldebaran, which only happens to lie in the same direction.'],
    ['binoculars', 0, 'A wide V of stars that fills the view beside bright Aldebaran.'],
  ] },
  { id: 'alpha-persei-cluster', name: 'Alpha Persei Cluster', kind: 'cluster', at: [51.1, 49], magnitude: 1.2, value: 58, glare: 0.3, looks: [
    ['binoculars', 3.3, 'A wide, sparkling chain of stars around Mirfak that fills the view.'],
  ] },
  { id: 'coma-cluster', name: 'Coma Star Cluster', kind: 'cluster', at: [186.25, 26.1], magnitude: 1.8, value: 50, looks: [
    ['eye', 5.6, 'A faint, wide shimmer of stars, better in binoculars.'],
    ['binoculars', 4.2, 'A big, loose scatter of stars that overfills most binocular views.'],
  ] },
  { id: 'coathanger', name: 'Coathanger', kind: 'cluster', at: [291.35, 20.18], magnitude: 3.6, value: 52, looks: [
    ['binoculars', 4.3, 'Ten stars that happen to line up in the shape of a coat hanger.'],
  ] },
  { id: 'omega-centauri', name: 'Omega Centauri', kind: 'cluster', at: [201.7, -47.48], magnitude: 3.9, value: 96, glare: 0.6, looks: [
    ['eye', 5.5, 'A fuzzy star to the eye, and a large round ball of mist in binoculars.'],
    ['binoculars', 4, 'A large, round ball of mist; a telescope breaks it into countless faint stars.'],
    ['telescope', 3.2, 'A big grainy ball of very faint stars.'],
  ] },
  { id: '47-tucanae', name: '47 Tucanae', kind: 'cluster', at: [6.02, -72.08], magnitude: 4.1, value: 93, glare: 0.6, looks: [
    ['eye', 5.6, 'A fuzzy star beside the Small Magellanic Cloud.'],
    ['binoculars', 4, 'A round misty ball with a bright centre.'],
    ['telescope', 3.2, 'A bright core surrounded by a haze of very faint stars.'],
  ] },
  { id: 'lmc', name: 'Large Magellanic Cloud', kind: 'galaxy', at: [80.89, -69.76], magnitude: 0.9, value: 91, looks: [
    ['eye', 5.3, 'A pale detached cloud, like a torn-off piece of the Milky Way.'],
    ['binoculars', 4.7, 'A long faint haze dotted with small brighter knots.'],
  ] },
  { id: 'smc', name: 'Small Magellanic Cloud', kind: 'galaxy', at: [13.19, -72.83], magnitude: 2.7, value: 76, looks: [
    ['eye', 5.6, 'A small, faint, detached patch of pale light.'],
    ['binoculars', 5, 'A faint wedge of haze, with the bright cluster 47 Tucanae close by.'],
  ] },
  { id: 'eta-carinae-nebula', name: 'Eta Carinae Nebula', kind: 'nebula', at: [161.27, -59.87], magnitude: 1, value: 95, glare: 0.6, looks: [
    ['eye', 5.1, 'A bright patch in the Milky Way; binoculars show mist crossed by dark lanes.'],
    ['binoculars', 3.8, 'A patch of grey mist around a rich field of stars.'],
  ] },
  { id: 'tarantula-nebula', name: 'Tarantula Nebula', kind: 'nebula', at: [84.68, -69.1], magnitude: null, value: 66, glare: 0.7, looks: [
    ['telescope', 4.7, 'A small knot of grey, looping mist inside the Large Magellanic Cloud.'],
  ] },
  { id: 'southern-pleiades', name: 'Southern Pleiades', kind: 'cluster', at: [160.74, -64.4], magnitude: 1.9, value: 74, glare: 0.3, looks: [
    ['eye', 4.6, 'A small group of stars around Theta Carinae, with many more in binoculars.'],
    ['binoculars', 0, 'A bright, open group of stars around Theta Carinae.'],
  ] },
  { id: 'jewel-box', name: 'Jewel Box', kind: 'cluster', at: [193.41, -60.36], magnitude: 4.2, value: 73, glare: 0.35, looks: [
    ['telescope', 3.2, 'A tiny A-shaped group beside the Southern Cross, with one orange star among the white.'],
  ] },
  { id: 'centaurus-a', name: 'Centaurus A', kind: 'galaxy', at: [201.37, -43.02], magnitude: 6.8, value: 54, looks: [
    ['telescope', 5.4, 'A round, dim glow, with a dark band across it in larger telescopes.'],
  ] },
  { id: 'ngc-253', name: 'Sculptor Galaxy', kind: 'galaxy', at: [11.89, -25.29], magnitude: 7.2, value: 58, looks: [
    ['telescope', 5.3, 'A long, faint streak of mottled light.'],
  ] },
  { id: 'ngc-6752', name: 'Great Peacock Cluster', kind: 'cluster', at: [287.72, -59.98], magnitude: 5.4, value: 64, glare: 0.6, looks: [
    ['binoculars', 4.8, 'A round, misty spot.'],
    ['telescope', 4, 'A round ball of haze with single stars across it.'],
  ] },
  { id: 'ngc-2516', name: 'Southern Beehive', kind: 'cluster', at: [119.5, -60.75], magnitude: 3.8, value: 62, looks: [
    ['binoculars', 4, 'A compact cross-shaped scatter of stars.'],
  ] },
  { id: 'ngc-3532', name: 'Wishing Well Cluster', kind: 'cluster', at: [166.4, -58.75], magnitude: 3, value: 73, looks: [
    ['binoculars', 4, 'A rich, oval sprinkle of faint stars.'],
  ] },
];

const double = (id: string, name: string, at: [number, number], magnitude: number, value: number, look: Look): FixedTarget =>
  ({ id, name, kind: 'double-star', at, magnitude, value, looks: [look] });

const DOUBLE_STARS: FixedTarget[] = [
  double('albireo', 'Albireo', [292.68, 27.96], 3.1, 78, ['telescope', 0, 'Two stars close together, one golden and one bluish, split even by a small telescope.']),
  double('mizar', 'Mizar and Alcor', [200.98, 54.93], 2.2, 72, ['eye', 3.9, 'A close pair at the bend of the Plough\'s handle; a telescope splits the brighter one again.']),
  double('epsilon-lyrae', 'Epsilon Lyrae', [281.08, 39.67], 4.7, 60, ['binoculars', 0, 'A wide pair next to Vega; a telescope at high power splits each star again.']),
  double('almach', 'Almach', [30.97, 42.33], 2.1, 66, ['telescope', 0, 'A bright orange star with a fainter bluish companion close beside it.']),
  double('castor', 'Castor', [113.65, 31.89], 1.6, 60, ['telescope', 0, 'Two white stars almost touching at around 100 times magnification.']),
  double('cor-caroli', 'Cor Caroli', [194.01, 38.32], 2.9, 56, ['telescope', 0, 'An easy, uneven pair of whitish stars.']),
  double('acrab', 'Acrab', [241.36, -19.81], 2.6, 54, ['telescope', 0, 'A neat, uneven pair in the claws of Scorpius.']),
  double('acamar', 'Acamar', [44.57, -40.3], 2.9, 56, ['telescope', 0, 'Two white stars set close together.']),
  double('acrux', 'Acrux', [186.65, -63.1], 0.8, 70, ['telescope', 0, 'The foot of the Southern Cross, split into two brilliant blue-white stars.']),
  double('alpha-centauri', 'Alpha Centauri', [219.9, -60.83], -0.3, 74, ['telescope', 0, 'The nearest bright star system, seen as two close yellowish stars.']),
];

const pattern = (id: string, name: string, at: [number, number], value: number, needsLimit: number, blurb: string): FixedTarget =>
  ({ id, name, kind: 'constellation', at, magnitude: null, value, looks: [['eye', needsLimit, blurb]] });

const PATTERNS: FixedTarget[] = [
  pattern('orion', 'Orion', [83.8, 0], 72, 3, 'Three stars in a short, straight belt, between orange Betelgeuse and blue-white Rigel.'),
  pattern('plough', 'The Plough (Big Dipper)', [186, 56], 60, 3, 'Seven stars shaped like a saucepan; the two at the end of the pan point to Polaris.'),
  pattern('cassiopeia', 'Cassiopeia', [15, 60], 56, 3.2, 'Five stars in a clear W or M shape.'),
  pattern('summer-triangle', 'Vega, Deneb and Altair', [296, 31], 60, 3, 'Three bright stars in a very large triangle.'),
  pattern('pegasus', 'Great Square of Pegasus', [354.5, 22], 46, 3.3, 'Four medium-bright stars in a big square with little inside it.'),
  pattern('leo', 'Leo', [160, 17], 50, 3.5, 'A hook of stars, like a mirrored question mark, ending at bright Regulus.'),
  pattern('scorpius', 'Scorpius', [253, -32], 68, 3.5, 'A long curved line of stars from orange Antares to a hooked tail.'),
  pattern('teapot', 'The Teapot in Sagittarius', [279, -29], 52, 3.5, 'Eight stars that make a convincing teapot.'),
  pattern('southern-cross', 'Southern Cross', [187.5, -60], 72, 3, 'Four bright stars in a small kite, with two bright pointer stars beside it.'),
];

const BAND_GLARE = 1.5;

const MILKY_WAY: FixedTarget[] = [
  { id: 'milky-way-core', name: 'Milky Way core', kind: 'milky-way', at: [266.4, -29], magnitude: null, value: 98, glare: BAND_GLARE, looks: [
    ['eye', 5.5, 'A broad, pale, uneven band of light split by dark patches; cameras record far more than the eye.'],
  ] },
  { id: 'milky-way-cygnus', name: 'Milky Way through Cygnus', kind: 'milky-way', at: [305, 40], magnitude: null, value: 78, glare: BAND_GLARE, looks: [
    ['eye', 5.7, 'A pale band across the sky that divides in two around Cygnus.'],
  ] },
  { id: 'milky-way-carina', name: 'Milky Way through Carina', kind: 'milky-way', at: [170, -61], magnitude: null, value: 84, glare: BAND_GLARE, looks: [
    ['eye', 5.6, 'A bright, pale band running past the Southern Cross and the dark Coalsack.'],
  ] },
];

export const FIXED_TARGETS: readonly FixedTarget[] = [...DEEP_SKY, ...DOUBLE_STARS, ...PATTERNS, ...MILKY_WAY];
