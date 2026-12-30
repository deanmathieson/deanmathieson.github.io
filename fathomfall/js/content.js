// Everything you can find in the deep. Names, words and colours only:
// what these things actually do lives in world.js and creatures.js.

export const CORES = {
  plain: { name: 'Plain pearl', passive: 'Honest and round.', act: 'Comet', text: 'Tears toward a creature, straight through every peg in the way. Set it off yourself and it goes where you point.', uses: 1, a: '#fff6e6', b: '#e9b7a4' },
  geode: { name: 'Geode', passive: 'Full of itself.', act: 'Shatter', text: 'Breaks into five shards. Each keeps 40% of the charge.', uses: 1, a: '#b98cff', b: '#4a2a8a' },
  anchor: { name: 'Anchor', passive: 'Heavy. Bursts pegs instead of bouncing off them.', act: 'Plummet', text: 'Drops dead straight through everything, ignores armour, and lands like a depth charge.', uses: 1, a: '#56616e', b: '#1b222b' },
  grapnel: { name: 'Grapnel', passive: 'Trails a line that lights whatever it cuts across.', act: 'Swing', hold: true, text: 'Hooks the nearest peg, swings round it, then flings itself away.', uses: 2, a: '#ffcf5a', b: '#a8641c' },
  ghost: { name: 'Drowned pearl', passive: 'Slips through pegs and lights them on the way.', act: 'Surface', text: 'Turns solid with a pulse that lights pegs around it. The next one sends it back under.', uses: 3, a: '#d9fff4', b: '#5fc7bd' },
  blast: { name: 'Blastcap', passive: 'Handle gently.', act: 'Detonate', text: 'Lights every peg nearby, hits every creature nearby, throws itself upward.', uses: 1, a: '#ff6b4a', b: '#7a1420' },
  coral: { name: 'Coral seed', passive: 'Wants to grow.', act: 'Grow', hold: true, text: 'Lays a springy ledge behind it. Ledges kick pearls away and last four hits.', uses: 2, a: '#ff8fb0', b: '#c22d63' },
  gemini: { name: 'Gemini', passive: 'Two pearls on one cord. The cord lights any peg it sweeps.', act: 'Snap', text: 'Cuts the cord. Both halves tear off sideways through the pegs.', uses: 1, a: '#ffe28a', b: '#3fa7ff' },
  nautilus: { name: 'Nautilus', passive: 'Falls out? Goes back to its mark.', act: 'Remember', text: 'Leaves a mark. The second time, a twin bursts out of the mark, charge and all.', uses: 2, a: '#ffe9cf', b: '#d8693a' },
  float: { name: 'Floatstone', passive: 'Light as breath.', act: 'Invert', text: 'Shoots upward like a cork, straight through the pegs, then falls again.', uses: 3, a: '#a8f0ff', b: '#2c86c9' },
  fry: { name: 'Lanternfry', passive: 'Drifts toward unlit pegs.', act: 'Dart', text: 'Streaks at the nearest creature, lighting pegs it passes through.', uses: 1, a: '#d6ff7a', b: '#3f9a4a' },
  sapper: { name: 'Sapper', passive: 'Leaves a charge on every third peg it touches. Any left at the end go off by themselves.', act: 'Set off', text: 'Blows every charge it has laid, one after another.', uses: 2, a: '#ff9d3c', b: '#7a2b12' },
  flare: { name: 'Flare', passive: 'The fuse is already lit.', act: 'Launch', text: 'Shoots straight up and bursts into six sparks. Each one blows up on the first thing it meets.', uses: 1, a: '#ff5fa8', b: '#5a1a6e' },
  lode: { name: 'Lodestone', passive: 'Loose roe swirls around it.', act: 'Hurl', text: 'Throws every bead in the water at the creatures, plus a dozen of its own.', uses: 2, a: '#8fa4ff', b: '#27306e' },
  storm: { name: 'Storm pearl', passive: 'Every fifth peg throws a spark to another.', act: 'Strike', text: 'Lightning runs from peg to peg and earths in the nearest creature with everything the pearl is carrying.', uses: 2, a: '#9ff0ff', b: '#1c4f86' },
};

export const INLAYS = {
  static: { name: 'Static shell', text: 'After it touches a wall, the next peg arcs to four more.', c: '#ffe14d' },
  skip: { name: 'Skipping stone', text: 'Every seventh peg flings it back upward.', c: '#9fd8ff' },
  hatch: { name: 'Stowaways', text: 'The first creature it hits shakes three small fry loose. They bounce and charge on their own.', c: '#ffb35c' },
  ticket: { name: 'Return ticket', text: 'The first time it falls out, it drops back in from the top.', c: '#ff7a6b' },
  halo: { name: 'Halo', text: 'Near misses count. It lights pegs it only brushes past.', c: '#fff3b0' },
  pour: { name: 'Nothing wasted', text: 'Charge you fail to deliver rains on every creature in full.', c: '#6fe3d0' },
  mirror: { name: 'Mirror', text: 'When the shot ends the board restocks. A reflection flies the same path flipped, then dives on a creature with everything it lit.', c: '#d5dcff' },
  hot: { name: 'Hot hands', text: 'Pegs it lights stay hot. The next pearl to touch one sets it off.', c: '#ff5b2e' },
  spread: { name: 'Contagion', text: 'Lighting a special peg turns its nearest plain neighbour into the same kind.', c: '#ff79c8' },
  barb: { name: 'Barb', text: 'Hooks into the first creature it hits. That creature takes half of all damage dealt elsewhere.', c: '#e6e6e6' },
  powder: { name: 'Black powder', text: 'Every eighth peg it touches blows up.', c: '#ff9a4a' },
  longfuse: { name: 'Long fuse', text: 'When it falls out, the pegs it touched go off behind it, one after another.', c: '#ffc36b' },
  shrapnel: { name: 'Shrapnel', text: 'Explosions it causes throw six beads that light every peg they hit.', c: '#ffd9a0' },
  aftershock: { name: 'Aftershock', text: 'Anything it blows up blows up again a moment later.', c: '#ff7d5c' },
  gills: { name: 'Gills', text: 'Finishing off a creature with it gives back 4 more air.', c: '#7fe0ff' },
  sealegs: { name: 'Sea legs', text: 'It bounces off the sea floor once for every creature still standing, up to four.', c: '#a9f0b4' },
};

export const FIXTURES = {
  bumper: { name: 'Spring clam', text: 'Snaps shut and kicks pearls away. Each kick adds charge.', r: 0.85 },
  pipe: { name: 'Bilge pipe', text: 'Two ends. In one, out the other, at the same speed.', r: 0.8, pair: true },
  eddy: { name: 'Eddy', text: 'A whirlpool that bends every pearl passing by.', r: 0.55, reach: 3.4 },
  flapper: { name: 'Flapper', text: 'A paddle that swats falling pearls back up.', r: 0.9 },
  vent: { name: 'Vent', text: 'A column of hot water that carries pearls up.', r: 0.7 },
  net: { name: 'Trawl net', text: 'Catches a falling pearl once per shot and throws it back.', r: 0.4, w: 1.7 },
  prism: { name: 'Prism', text: 'Any pearl passing through becomes two. Once per pearl.', r: 0.75 },
  gong: { name: 'Gong', text: 'Once per shot, striking it lights pegs in a widening ring.', r: 0.8 },
  wheel: { name: 'Paddle wheel', text: 'Always turning. Bats pearls wherever it likes.', r: 0.4, arm: 1.6 },
  barrel: { name: 'Powder keg', text: 'Blows up when a pearl hits it. Every pressure break loads it again.', r: 0.75 },
  cannon: { name: 'Deck gun', text: 'Swallows a pearl and fires it at the nearest creature, straight through the pegs. Once per pearl.', r: 0.85 },
  coil: { name: 'Storm coil', text: 'While pearls are in the water, it zaps three nearby pegs every second.', r: 0.6 },
};

export const OMENS = {
  open: { name: 'Open water', text: 'The side walls are gone. Leave on the left, return on the right.' },
  lasso: { name: 'Lasso', text: 'When a pearl crosses its own trail, every peg inside the loop lights.' },
  tilt: { name: 'Listing ship', text: 'While a pearl is in the water, gravity leans toward where you point.' },
  domino: { name: 'Loose rivets', text: 'After a shot, lit pegs fall. They light pegs and hurt creatures on the way down.' },
  farmer: { name: 'Barnacle farmer', text: 'Barnacles crack for four charge, and the peg beneath lights at once.' },
  second: { name: 'Second breath', text: 'Deal 20 or more in one hit and the ability comes back.' },
  reckless: { name: 'Reckless winch', text: 'Drop the next pearl while this one is still in the water. Costs 3 air. Right-click, press E or use the Drop too button.' },
  live: { name: 'Livewire', text: 'Each amber you light strings a wire to the last one. Wires light pegs and shock creatures.' },
  encore: { name: 'Encore', text: 'Every third drop, the previous pearl comes along.' },
  sleight: { name: 'Sleight', text: 'Swap mid-shot, once. The falling pearl becomes the next one and keeps its charge.' },
  chain: { name: 'Chain reaction', text: 'Lit pegs caught in an explosion blow up too.' },
  finale: { name: 'Grand finale', text: 'When a shot ends, the pegs still lit go off in a string of explosions.' },
  minefield: { name: 'Minefield', text: 'Six more plain pegs turn into mines every turn.' },
  hatch: { name: 'Open hatch', text: 'A full trough never waits. It tips in at once, up to three times a shot.' },
  crowd: { name: 'Crowd surf', text: 'With five or more pearls in the water, any that fall get thrown back once.' },
  nerves: { name: 'Bad nerves', text: 'When a creature dies, the nearest one is dazed.' },
  shockwave: { name: 'Shockwave', text: 'Leftover damage from a kill hits every creature, not only the nearest.' },
};

export const PEGS = {
  shell: { name: 'Shell', text: 'Adds 1 charge.' },
  amber: { name: 'Amber', text: 'Adds 1 to the multiplier for the whole shot.' },
  bloom: { name: 'Bloom', text: 'Brings every peg back.' },
  mine: { name: 'Mine', text: 'Explodes. Lights pegs, throws pearls, hurts creatures.' },
  brass: { name: 'Brass', text: 'Pays 2 brass.' },
  pod: { name: 'Pod', text: 'Releases a loose pearl.' },
};

export const BELLS = [
  { id: 'plumb', name: 'The Plumb', line: 'A sound old bell. Good for learning the ropes.', air: 55,
    satchel: [['plain'], ['plain'], ['plain'], ['geode'], ['grapnel']], fixtures: ['bumper'], omens: [], need: 0 },
  { id: 'tinker', name: "The Tinker's Bell", line: 'More pipework than bell. Comes with its own rig.', air: 48,
    satchel: [['plain'], ['plain'], ['coral'], ['anchor']], fixtures: ['pipe', 'flapper'], omens: [], need: 6 },
  { id: 'widow', name: "The Widow's Bell", line: 'Nobody has asked where the last pilot went.', air: 40,
    satchel: [['ghost'], ['ghost'], ['fry'], ['blast']], fixtures: [], omens: ['lasso'], need: 14 },
];

// Found over many dives. The number is how much total salvage reveals it.
export const UNLOCKS = [
  ['core', 'nautilus', 2], ['fixture', 'prism', 4], ['inlay', 'hot', 5], ['omen', 'encore', 7],
  ['core', 'storm', 8], ['core', 'float', 9], ['fixture', 'cannon', 10], ['inlay', 'mirror', 11],
  ['omen', 'crowd', 12], ['omen', 'reckless', 13], ['fixture', 'gong', 15], ['inlay', 'longfuse', 16],
  ['core', 'fry', 17], ['inlay', 'spread', 20], ['omen', 'live', 23], ['omen', 'shockwave', 25],
  ['fixture', 'wheel', 26], ['inlay', 'barb', 29], ['omen', 'sleight', 33],
];

export const ZONES = [
  { name: 'The Shallows', depth: 20, line: 'Warm water, bad neighbours.' },
  { name: 'The Midnight', depth: 900, line: 'The light down here belongs to something.' },
  { name: 'The Vents', depth: 3800, line: 'The sea floor is awake.' },
];

export const PRICES = { core: 34, inlay: 28, fixture: 42, omen: 75, patch: 20, scrap: 18 };

export const EVENTS = [
  { id: 'wreck', title: 'A freighter, on its side', text: 'Her cargo doors hang open. Something inside is knocking, slowly, in threes.',
    opts: [
      { label: 'Go in through the hold', text: 'Lose 8 air. Find a piece of rig.', do: ['air:-8', 'gain:fixture'] },
      { label: 'Knock back, in fours', text: 'Gain 25 brass. The knocking stops.', do: ['brass:25'] },
    ] },
  { id: 'clam', title: 'A clam the size of a bed', text: 'It is holding a pearl it seems embarrassed about. It would like to swap.',
    opts: [
      { label: 'Trade your plainest pearl', text: 'It becomes something else entirely.', do: ['transmute'] },
      { label: 'Compliment the clam', text: 'It blushes and breathes on you. Gain 12 air.', do: ['air:12'] },
    ] },
  { id: 'radio', title: 'Your own voice, on the radio', text: '"Do not come down here," you say, through static. "Or do. Bring the omen with you."',
    opts: [
      { label: 'Take the advice', text: 'Lose 14 air. Gain an omen.', do: ['air:-14', 'gain:omen'] },
      { label: 'Switch it off', text: 'Silence. Your next inlay is already in the drawer.', do: ['gain:inlay'] },
    ] },
  { id: 'smith', title: 'A forge that never went out', text: 'It burns under water without any fuss. There is room for exactly two pearls.',
    opts: [
      { label: 'Fuse two pearls', text: 'Lose 6 air to the heat. One pearl, both abilities.', do: ['air:-6', 'fuse'] },
      { label: 'Warm your hands', text: 'Gain 9 air.', do: ['air:9'] },
    ] },
  { id: 'garden', title: 'The barnacle garden', text: 'Rows and rows, tended by nobody. Each one opens as you pass, politely.',
    opts: [
      { label: 'Ask for a cutting', text: 'Gain an inlay.', do: ['gain:inlay'] },
      { label: 'Leave a pearl as thanks', text: 'Give up a pearl. Gain an omen.', do: ['scrap', 'gain:omen'] },
    ] },
  { id: 'mail', title: 'Undelivered mail', text: 'Forty sacks, sealed and dry. One is addressed to whoever is in the bell.',
    opts: [
      { label: 'Open it', text: 'A pearl you have never seen before.', do: ['gain:core'] },
      { label: 'Deliver the rest', text: 'Honest work. Gain 32 brass.', do: ['brass:32'] },
    ] },
];

export const pearlKey = (p) => p.cores.join('+');
export function pearlName(p) {
  if (p.cores.length === 1) return CORES[p.cores[0]].name;
  const w = { plain: 'Kicking', geode: 'Shattering', anchor: 'Iron', grapnel: 'Hooked', ghost: 'Drowned', blast: 'Volatile', coral: 'Growing', gemini: 'Twinned', nautilus: 'Remembering', float: 'Weightless', fry: 'Hungry', sapper: 'Mined', flare: 'Lit', lode: 'Magnetic', storm: 'Charged' };
  const n = { plain: 'pearl', geode: 'geode', anchor: 'anchor', grapnel: 'grapnel', ghost: 'ghost', blast: 'blastcap', coral: 'coral', gemini: 'gemini', nautilus: 'nautilus', float: 'floatstone', fry: 'lanternfry', sapper: 'sapper', flare: 'flare', lode: 'lodestone', storm: 'storm pearl' };
  return `${w[p.cores[0]]} ${n[p.cores[1]]}`;
}
