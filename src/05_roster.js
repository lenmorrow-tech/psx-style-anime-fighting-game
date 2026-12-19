/* =============================================================================
   05_roster.js : original cast, costumes, palettes, movesets, combo routes.
   A fighter definition = appearance spec + colors + costumes + palettes +
   style + stats + moveset. Create-a-Fighter produces the same structure.
   ========================================================================== */

const DEFAULT_CHAINS = { LP: ['LP', 'MP', 'LK', 'MK'], LK: ['LP', 'MP', 'LK', 'MK'], MP: ['HP', 'HK'], MK: ['HP', 'HK'], HP: [], HK: [] };
const DEFAULT_SC = { LP: true, MP: true, HP: true, LK: true, MK: true, HK: false };
const STYLE_STATS = {
  shoto: { hp: 1000, walkF: 0.043, walkB: 0.034, dashF: 18, dashFv: 0.09, dashB: 20, dashBv: 0.07, jvy: 0.172, jvx: 0.05, grav: 0.0088, def: 1, pw: 1 },
  brawler: { hp: 960, walkF: 0.05, walkB: 0.038, dashF: 16, dashFv: 0.11, dashB: 18, dashBv: 0.075, jvy: 0.176, jvx: 0.056, grav: 0.0092, def: 1.03, pw: 0.98 },
  grappler: { hp: 1150, walkF: 0.03, walkB: 0.026, dashF: 22, dashFv: 0.07, dashB: 24, dashBv: 0.05, jvy: 0.16, jvx: 0.042, grav: 0.0085, def: 0.92, pw: 1.08 },
  kickbox: { hp: 980, walkF: 0.046, walkB: 0.037, dashF: 16, dashFv: 0.1, dashB: 18, dashBv: 0.075, jvy: 0.178, jvx: 0.054, grav: 0.0092, def: 1.02, pw: 1 },
  mystic: { hp: 950, walkF: 0.04, walkB: 0.036, dashF: 20, dashFv: 0.1, dashB: 20, dashBv: 0.08, jvy: 0.165, jvx: 0.048, grav: 0.0078, def: 1.04, pw: 1.02 },
  boxer: { hp: 1000, walkF: 0.048, walkB: 0.036, dashF: 16, dashFv: 0.105, dashB: 18, dashBv: 0.075, jvy: 0.17, jvx: 0.05, grav: 0.009, def: 1, pw: 1 },
  breaker: { hp: 940, walkF: 0.048, walkB: 0.04, dashF: 14, dashFv: 0.12, dashB: 16, dashBv: 0.085, jvy: 0.18, jvx: 0.056, grav: 0.0094, def: 1.04, pw: 0.97 },
  kungfu: { hp: 990, walkF: 0.041, walkB: 0.035, dashF: 18, dashFv: 0.1, dashB: 18, dashBv: 0.08, jvy: 0.17, jvx: 0.05, grav: 0.0088, def: 1, pw: 1.02 },
  lucha: { hp: 1060, walkF: 0.043, walkB: 0.034, dashF: 16, dashFv: 0.11, dashB: 20, dashBv: 0.07, jvy: 0.186, jvx: 0.058, grav: 0.0092, def: 0.97, pw: 1.04 },
  bancho: { hp: 1040, walkF: 0.04, walkB: 0.032, dashF: 18, dashFv: 0.1, dashB: 20, dashBv: 0.07, jvy: 0.17, jvx: 0.05, grav: 0.009, def: 0.98, pw: 1.05 },
  capoeira: { hp: 960, walkF: 0.047, walkB: 0.04, dashF: 15, dashFv: 0.115, dashB: 16, dashBv: 0.085, jvy: 0.18, jvx: 0.056, grav: 0.0092, def: 1.03, pw: 0.99 },
  tagger: { hp: 930, walkF: 0.05, walkB: 0.042, dashF: 14, dashFv: 0.125, dashB: 16, dashBv: 0.09, jvy: 0.182, jvx: 0.058, grav: 0.0094, def: 1.05, pw: 0.97 },
  taekwondo: { hp: 950, walkF: 0.048, walkB: 0.04, dashF: 15, dashFv: 0.115, dashB: 16, dashBv: 0.085, jvy: 0.184, jvx: 0.058, grav: 0.0093, def: 1.03, pw: 0.98 },
  sumo: { hp: 1180, walkF: 0.032, walkB: 0.026, dashF: 20, dashFv: 0.085, dashB: 24, dashBv: 0.05, jvy: 0.158, jvx: 0.042, grav: 0.0086, def: 0.9, pw: 1.1 },
  dj: { hp: 990, walkF: 0.045, walkB: 0.037, dashF: 16, dashFv: 0.105, dashB: 18, dashBv: 0.078, jvy: 0.174, jvx: 0.052, grav: 0.009, def: 1.01, pw: 1 },
  boss: { hp: 1400, walkF: 0.04, walkB: 0.034, dashF: 18, dashFv: 0.1, dashB: 18, dashBv: 0.08, jvy: 0.17, jvx: 0.05, grav: 0.0086, def: 0.85, pw: 1.12 },
};

const ROSTER = [
  {
    id: 'hayato', name: 'HAYATO', full: 'Hayato Kiryu', title: 'Night Ember', style: 'shoto', origin: 'Osaka, Japan', color: '#ff4a2a',
    bio: 'Osaka street kid with a bad sleep schedule and a worse temper. Learned to fight from bootleg tapes and back-alley brawls, cut the sleeves off his black gi, and his fists burn orange when he gets serious.',
    quotes: ['The fight is the only honest conversation.', 'Get up. You still owe me a real round.', 'My fists walked a long way to meet you.'],
    spec: { body: { build: 'toned', arms: 1.05, shoulders: 1.03 }, face: 'vline', eyes: 'fierce', brows: 'thick', mouth: 'frown', scar: 'none', hair: 'fringe', headwear: 'headband',
      top: 'sleevelessgi', outer: 'none', bottom: 'kenpo', belt: 'sash', hands: 'wraps', feet: 'zori', acc1: 'none' },
    colors: { skin: '#d9a173', hair: '#16141c', eye: '#5a2a16', primary: '#201f28', secondary: '#201f28', accent: '#b8141c', outer: '#1a1a24', wrap: '#ece6da', glow: '#ff5a1a', metal: '#c8c8d0' },
    costumes: [{ name: 'Night Ember' },
      { name: 'Street Ember', spec: { body: { build: 'athletic', arms: 1, shoulders: 1 }, mouth: 'smirk', hair: 'shaggy', headwear: 'none', top: 'tshirt', outer: 'track', bottom: 'baggy', belt: 'chainbelt', hands: 'fingerless', feet: 'hightops', acc1: 'chain' },
        colors: { primary: '#e2641a', secondary: '#2a2c3a', accent: '#f0ece2', outer: '#1a1a24', wrap: '#2a2a30' } },
      { name: 'School Rebel', spec: { outer: 'gakuran', top: 'tshirt', bottom: 'trackpants', belt: 'none', hands: 'none', feet: 'sneakers', acc1: 'none' }, colors: { outer: '#14141c', secondary: '#14141c', primary: '#e2641a', accent: '#f0ece2' } },
      { name: 'Hoodie Season', spec: { headwear: 'none', outer: 'none', top: 'hoodie', bottom: 'cargo', belt: 'none', feet: 'skate', acc1: 'headphones' }, colors: { primary: '#e2641a', secondary: '#2a2c3a', accent: '#f0ece2', wrap: '#2a2a30' } }],
    palettes: [{}, { primary: '#ece8de', secondary: '#ece8de', accent: '#b8141c' }, { primary: '#a80c1e', secondary: '#201f28', accent: '#201f28' }, { primary: '#1a2448', secondary: '#1a2448', accent: '#f0c040' },
      { primary: '#44444e', secondary: '#44444e', accent: '#ff7a1a', hair: '#e8e8f0' }, { primary: '#1e4a32', secondary: '#1e4a32', accent: '#e8d8a0' }, { primary: '#5a2a8a', secondary: '#201f28', accent: '#ffd23a', hair: '#3a1a6a' }, { primary: '#e2641a', secondary: '#201f28', accent: '#201f28' },
      { primary: '#0047ab', secondary: '#0a1640', accent: '#ff5a00', glow: '#00c8ff' }, { primary: '#201f28', secondary: '#201f28', accent: '#f0f0f0', wrap: '#b8141c', hair: '#e8e0d0' }],
    normals: {}, cmd: [{ input: '6MP', id: 'overhead' }],
    specials: [{ id: 'kiBlast', input: '236P', modern: 'N' }, { id: 'dragonRise', input: '623P', modern: 'D' }, { id: 'cyclone', input: '214K', modern: 'B' }, { id: 'galeLance', input: '236K', modern: 'F' }],
    super: 'megaBlast', ultimate: 'dragonStorm', theme: 'hayato', stage: 'alley',
  },
  {
    id: 'volt', name: 'VOLT', full: 'Zoe "Volt" Vasquez', title: 'Live Wire', style: 'brawler', origin: 'Bronx, USA', color: '#ffd23a',
    bio: 'Courier by day, underground champ by night. Hits like a blown transformer and never stops moving.',
    quotes: ['Too slow! I already delivered that.', 'You blinked. Big mistake.', 'Static in the air tonight. Thats me.'],
    spec: { body: { build: 'athletic', bust: 1, shoulders: 0.96 }, face: 'oval', eyes: 'round', brows: 'angry', mouth: 'smirk', scar: 'none', hair: 'swept', headwear: 'none',
      top: 'crop', outer: 'jacket', bottom: 'cargo', belt: 'leather', hands: 'fingerless', feet: 'sneakers', acc1: 'necklace' },
    colors: { skin: '#c68a5c', hair: '#ff3fa4', eye: '#2a1a10', primary: '#1c1c22', secondary: '#4a5a3a', accent: '#ffd23a', outer: '#2c5aff', wrap: '#f0f0f0', glow: '#ffe04a', metal: '#d8d8e0' },
    costumes: [{ name: 'Courier Jacket' }, { name: 'Street Training', spec: { outer: 'none', top: 'sportsbra', bottom: 'tights', hair: 'twintails', acc1: 'armband', hands: 'wraps' } }],
    palettes: [{}, { outer: '#d82a2a', hair: '#1a1a1a', accent: '#ffffff' }, { outer: '#1a1a1a', hair: '#f0f0f0', secondary: '#2a2a2a', accent: '#ff3f3f' }, { outer: '#3ad870', hair: '#2a1a50', accent: '#ff3fa4' },
      { outer: '#f0c030', hair: '#1a4aff', secondary: '#2a2a5a', accent: '#1a1a1a' }, { outer: '#7a3aff', hair: '#5affe0', accent: '#ffffff' }, { outer: '#ff8a2a', hair: '#7a1a1a', secondary: '#3a2a1a' }, { outer: '#e8e8f0', primary: '#ff3fa4', hair: '#ffe04a', accent: '#1a1a1a' },
      { outer: '#ff5a00', hair: '#0a46ff', accent: '#16141a', primary: '#16141a' }, { outer: '#6a0ad0', hair: '#ffc400', accent: '#e0008a', glow: '#c040ff' }],
    normals: {}, cmd: [{ input: '6MK', id: 'kneeH' }],
    specials: [{ id: 'blitzFist', input: '236P', modern: 'F' }, { id: 'slide', input: '236K', modern: 'N' }, { id: 'smashUpper', input: '623P', modern: 'D' }, { id: 'diveKick', input: '214K', modern: 'B', air: true }, { id: 'staticClap', input: '41236P' }],
    super: 'tornado', ultimate: 'riotBurst', theme: 'volt', stage: 'subway',
  },
  {
    id: 'grimm', name: 'GRIMM', full: 'Grimm Bolkov', title: 'The Iron Bear', style: 'grappler', origin: 'Murmansk, Russia', color: '#ff8a2a',
    bio: 'A dockworker who once lifted a container off his crew. Retired wrestling champion, un-retired by boredom.',
    quotes: ['Ha! Good fight. Now we eat.', 'You bend. I do not.', 'Next time, bring friends. More fun.'],
    spec: { body: { build: 'heavy', height: 1.12, shoulders: 1.08 }, face: 'square', eyes: 'narrow', brows: 'thick', mouth: 'frown', scar: 'eye', facialHair: 'beard', hair: 'mohawk', headwear: 'none',
      top: 'none', bottom: 'tights', belt: 'champ', hands: 'wraps', feet: 'boots', acc1: 'shoulderpad' },
    colors: { skin: '#e8b48c', hair: '#a8401a', eye: '#3a5a7a', primary: '#a02020', secondary: '#a02020', accent: '#f0c040', outer: '#3a3a3a', wrap: '#e0dccc', metal: '#f0c040' },
    costumes: [{ name: 'Champion Tights' }, { name: 'Dockworker', spec: { top: 'tank', bottom: 'cargo', belt: 'leather', headwear: 'beanie', acc1: 'chain', feet: 'boots' } }],
    palettes: [{}, { primary: '#2050a0', secondary: '#2050a0', accent: '#ffffff', hair: '#1a1a1a' }, { primary: '#1a1a1a', secondary: '#1a1a1a', accent: '#ff3a1a' }, { primary: '#2a8a3a', secondary: '#2a8a3a', accent: '#f0f0f0', hair: '#f0e0a0' },
      { primary: '#e8e8e8', secondary: '#e8e8e8', accent: '#d02020', hair: '#8a8a8a' }, { primary: '#7a2aa0', secondary: '#7a2aa0', accent: '#ffd23a' }, { primary: '#c0a070', secondary: '#5a4020', accent: '#2a2a2a', hair: '#4a2a1a' }, { primary: '#ff6aa0', secondary: '#ff6aa0', accent: '#5affff', hair: '#ffffff' },
      { primary: '#0a1640', secondary: '#0a1640', accent: '#ff5a00', hair: '#16141a' }, { primary: '#008a4a', secondary: '#008a4a', accent: '#ffc400', outer: '#0e1a14' }],
    normals: {}, cmd: [{ input: '6HP', id: 'hammerOH' }],
    specials: [{ id: 'ironHug', input: '63214P', modern: 'F' }, { id: 'spinLariat', input: '214P', modern: 'N' }, { id: 'shoulderBash', input: '236K', modern: 'B' }, { id: 'hammerDrop', input: '214K', modern: 'D' }, { id: 'avalancheSplash', input: '623K' }],
    super: 'crusher', ultimate: 'titanBreaker', theme: 'grimm', stage: 'docks',
  },
  {
    id: 'pim', name: 'PIM', full: 'Pimchanok "Viper" Srisai', title: 'Siam Viper', style: 'kickbox', origin: 'Bangkok, Thailand', color: '#3ad870',
    bio: 'Raised in a stadium gym, she left the ring circuit to find opponents who fight without rules.',
    quotes: ['Elbows sharp, knees sharper.', 'Your guard has more holes than this market roof.', 'Bow next time. It is polite.'],
    spec: { body: { build: 'slim', bust: 1, shoulders: 0.95, legs: 1.04 }, face: 'oval', eyes: 'fierce', brows: 'thin', mouth: 'smirk', hair: 'braid', headwear: 'headband',
      top: 'sportsbra', bottom: 'shorts', belt: 'none', hands: 'wraps', feet: 'tape', acc1: 'armband' },
    colors: { skin: '#c68a5c', hair: '#1a1214', eye: '#2a1a10', primary: '#1aa06a', secondary: '#1aa06a', accent: '#f0d040', outer: '#3a3a5a', wrap: '#f4f0e6' },
    costumes: [{ name: 'Stadium Trunks' }, { name: 'Night Market', spec: { top: 'tank', outer: 'vest', bottom: 'cargo', hair: 'ponytail', feet: 'sandals', headwear: 'none' } }],
    palettes: [{}, { primary: '#d02a2a', secondary: '#d02a2a', accent: '#ffffff' }, { primary: '#2a3ad0', secondary: '#2a3ad0', accent: '#ffd23a' }, { primary: '#1a1a1a', secondary: '#1a1a1a', accent: '#ff3fa4', hair: '#7a1a3a' },
      { primary: '#f0a020', secondary: '#f0a020', accent: '#1a1a1a' }, { primary: '#a03aff', secondary: '#a03aff', accent: '#5affb0', hair: '#f0f0f0' }, { primary: '#ffffff', secondary: '#ffffff', accent: '#d02a2a' }, { primary: '#ff6a8a', secondary: '#2a2a3a', accent: '#5adfff', hair: '#3a2a8a' },
      { primary: '#6a0ad0', secondary: '#6a0ad0', accent: '#ffc400' }, { primary: '#e01a1a', secondary: '#16141a', accent: '#ffe600', wrap: '#16141a' }],
    normals: {}, cmd: [{ input: '6HK', id: 'axeKick' }, { input: '4HK', id: 'spinBack' }],
    specials: [{ id: 'rapidKicks', input: '236K', modern: 'N' }, { id: 'risingKnee', input: '623K', modern: 'D' }, { id: 'cyclone', input: '214K', modern: 'B' }, { id: 'lightningElbow', input: '236P', modern: 'F' }],
    super: 'lightningLegs', ultimate: 'heavenWheel', theme: 'pim', stage: 'market',
  },
  {
    id: 'shiki', name: 'SHIKI', full: 'Shiki Kurogane', title: 'The Hollow', style: 'mystic', origin: 'Unknown', color: '#b34dff',
    bio: 'An exorcist who swallowed what he was hired to banish. Now the shadow fights through him.',
    quotes: ['Your shadow left before you did.', 'Silence is the last technique.', 'I only borrowed your fear. Keep the rest.'],
    spec: { body: { build: 'slim', height: 1.04 }, face: 'long', eyes: 'glowing', brows: 'thin', mouth: 'neutral', scar: 'stitches', hair: 'long', headwear: 'none',
      top: 'tshirt', outer: 'coat', bottom: 'hakama', belt: 'sash', hands: 'bracers', feet: 'tabi', acc1: 'scarf' },
    colors: { skin: '#e8d0c0', hair: '#e8e8f4', eye: '#b34dff', primary: '#1a1a22', secondary: '#24202e', accent: '#8a1a2a', outer: '#2a2236', metal: '#9a9aaa', glow: '#c070ff', wrap: '#d8d0e0' },
    costumes: [{ name: 'Exorcist Coat' }, { name: 'Shrine Robes', spec: { outer: 'none', top: 'gi', hair: 'swept', headwear: 'hood', acc1: 'beads' } }],
    palettes: [{}, { outer: '#e8e8f0', primary: '#d0d0d8', secondary: '#e8e8f0', accent: '#d02a2a', hair: '#1a1a1a', glow: '#ff3a3a' }, { outer: '#3a0a12', secondary: '#1a0a0e', accent: '#e0c040', glow: '#ff4a3a', hair: '#c02a2a' }, { outer: '#0a2a3a', secondary: '#0a1a22', accent: '#3affd0', glow: '#3affd0', hair: '#9affef' },
      { outer: '#2a2a12', secondary: '#1a1a0a', accent: '#a0ff3a', glow: '#a0ff3a' }, { outer: '#6a3a8a', secondary: '#3a2a4a', accent: '#ffb0ff', glow: '#ffb0ff', hair: '#ffd0f0' }, { outer: '#1a1a1a', secondary: '#0a0a0a', accent: '#ffffff', glow: '#ffffff', hair: '#2a2a2a' }, { outer: '#8a6a2a', secondary: '#3a2a10', accent: '#2a2a8a', glow: '#ffd23a' },
      { outer: '#4a0a4a', secondary: '#16141a', accent: '#e0008a', glow: '#ff1a6a', eye: '#ff1a6a', hair: '#16141a' }, { outer: '#004a52', secondary: '#0a1640', accent: '#00e8d0', glow: '#00e8d0', eye: '#00e8d0' }],
    normals: {}, cmd: [{ input: '6HP', id: 'hammerOH' }],
    specials: [{ id: 'hexOrb', input: '214P', modern: 'N' }, { id: 'shadowStep', input: '623K', modern: 'F' }, { id: 'mirage', input: '214K', modern: 'B' }, { id: 'diveKick', input: '214K', modern: 'D', air: true }, { id: 'onibiLantern', input: '236P' }],
    super: 'shadowRain', ultimate: 'voidEclipse', theme: 'shiki', stage: 'underpass',
  },
  {
    id: 'deuce', name: 'DEUCE', full: 'Deacon "Deuce" Jones', title: 'Knockout Artist', style: 'boxer', origin: 'Atlanta, USA', color: '#3ab0ff',
    bio: 'A golden-gloves prodigy who traded the ring for rooftops. Spins records between bouts.',
    quotes: ['Float, sting, repeat. Simple math.', 'Count it out, ref. All ten.', 'That was the remix. The original hurt more.'],
    spec: { body: { build: 'muscular' }, face: 'square', eyes: 'cold', brows: 'thick', mouth: 'smirk', facialHair: 'goatee', hair: 'dreads', headwear: 'none',
      top: 'tank', bottom: 'trunks', belt: 'none', hands: 'wraps', feet: 'sneakers', acc1: 'chain' },
    colors: { skin: '#7a4730', hair: '#1a1210', eye: '#2a1a10', primary: '#f0f0f0', secondary: '#2a5aff', accent: '#ffd23a', outer: '#2a2a2a', wrap: '#ffffff', metal: '#ffd23a' },
    costumes: [{ name: 'Ring Ready' }, { name: 'Rooftop DJ', spec: { top: 'hoodie', bottom: 'jeans', headwear: 'capback', hands: 'gloves', acc1: 'necklace' } }],
    palettes: [{}, { primary: '#d02a2a', secondary: '#1a1a1a', accent: '#ffffff' }, { primary: '#1a1a1a', secondary: '#ffd23a', accent: '#d02a2a' }, { primary: '#2ad06a', secondary: '#1a3a2a', accent: '#ffffff' },
      { primary: '#7a3aff', secondary: '#ff3fa4', accent: '#5affff' }, { primary: '#f0a020', secondary: '#5a2a0a', accent: '#1a1a1a' }, { primary: '#a0d0ff', secondary: '#f0f0f0', accent: '#2a5aff' }, { primary: '#3a3a3a', secondary: '#d02a2a', accent: '#f0f0f0', hair: '#c08a3a' },
      { primary: '#16141a', secondary: '#a80c1e', accent: '#ffc400' }, { primary: '#ffc400', secondary: '#4a0a4a', accent: '#16141a', metal: '#c8c8d0' }],
    normals: {}, cmd: [{ input: '6MP', id: 'swayBlow' }],
    specials: [{ id: 'swayCounter', input: '236P', modern: 'F' }, { id: 'smashUpper', input: '623P', modern: 'D' }, { id: 'blitzFist', input: '214P', modern: 'N' }, { id: 'shadowHook', input: '236K', modern: 'B' }],
    super: 'rushBarrage', ultimate: 'knockoutKing', theme: 'deuce', stage: 'rooftop',
  },
  {
    id: 'nova', name: 'NOVA', full: 'Nova Adeyemi', title: 'Floor Queen', style: 'breaker', origin: 'South London, UK', color: '#5affff',
    bio: 'Undefeated in every cypher south of the river. She fights like a battle round: steal the floor, own the crowd, freeze on the beat.',
    quotes: ['Floor is mine. You can watch.', 'You call that a top rock? Cute.', 'Freeze frame. That was the highlight.'],
    spec: { body: { build: 'slim', bust: 1, shoulders: 0.95, legs: 1.04 }, face: 'oval', eyes: 'round', brows: 'thin', mouth: 'smirk', scar: 'none', hair: 'spacebuns', headwear: 'none',
      top: 'crop', outer: 'bomber', bottom: 'baggy', belt: 'chainbelt', hands: 'fingerless', feet: 'hightops', acc1: 'headphones', acc2: 'earrings' },
    colors: { skin: '#7a4730', hair: '#1a1214', eye: '#2a1a10', primary: '#f0f0f0', secondary: '#2a2a3a', accent: '#5affff', outer: '#ff3fa4', wrap: '#1a1a1a', metal: '#d8d8e0', glow: '#5affff' },
    costumes: [{ name: 'Cypher Fit' }, { name: 'Battle Jam', spec: { outer: 'none', top: 'jersey', bottom: 'sweats', hair: 'cornrows', headwear: 'snapback', acc1: 'dogtags', acc2: 'none', hands: 'tape' } }],
    palettes: [{}, { outer: '#2a5aff', accent: '#ffd23a', secondary: '#1a1a1a', glow: '#ffd23a' }, { outer: '#1a1a1a', primary: '#ff3a3a', accent: '#ffffff', glow: '#ff3a3a' }, { outer: '#7cff4a', primary: '#1a1a1a', accent: '#ff3fa4', secondary: '#3a3a4a', hair: '#ff3fa4' },
      { outer: '#ffd23a', primary: '#1a1a1a', accent: '#2a5aff', secondary: '#2a5aff', glow: '#2a5aff' }, { outer: '#f0f0f0', primary: '#ff8a2a', accent: '#1a1a1a', secondary: '#c4c4cc', hair: '#ffd23a' }, { outer: '#7a3aff', primary: '#5affff', accent: '#ffffff', secondary: '#2a1a4a', hair: '#b0a0ff' }, { outer: '#3a4a2a', primary: '#c8b890', accent: '#ff8a2a', secondary: '#5a5a3a', glow: '#ff8a2a' },
      { outer: '#ff5a00', accent: '#0047ab', secondary: '#0a1640', glow: '#ff5a00' }, { outer: '#008a4a', accent: '#ffc400', primary: '#16141a', glow: '#3aff7a' }],
    normals: {}, cmd: [{ input: '6HK', id: 'handKick' }],
    specials: [{ id: 'windmill', input: '236K', modern: 'N' }, { id: 'airFlare', input: '623K', modern: 'D' }, { id: 'babyFreeze', input: '214P', modern: 'B' }, { id: 'slide', input: '214K', modern: 'F' }, { id: 'headspinDrill', input: '41236K' }],
    super: 'cypherStorm', ultimate: 'finalFreeze', theme: 'nova', stage: 'court',
  },
  {
    id: 'bao', name: 'BAO', full: 'Bao Lianshan', title: 'The Iron Crane', style: 'kungfu', origin: 'Kowloon, Hong Kong', color: '#3affa0',
    bio: 'A rooftop sifu who has taught three generations of street kids to fight with grace. Older than he looks. Harder than he lets on.',
    quotes: ['Again. Slower. Now you see it.', 'The crane waits. The crane does not miss.', 'Tea is ready. You may stay down.'],
    spec: { body: { build: 'athletic', height: 0.98, shoulders: 0.98 }, face: 'long', eyes: 'narrow', brows: 'thick', mouth: 'neutral', scar: 'none', facialHair: 'beard', hair: 'topknot', headwear: 'none',
      top: 'qipao', outer: 'none', bottom: 'gipants', belt: 'sash', hands: 'bracers', feet: 'tabi', acc1: 'beads' },
    colors: { skin: '#e0b088', hair: '#d8d8d0', eye: '#2a1a10', primary: '#1a1a24', secondary: '#1a1a24', accent: '#c4202c', outer: '#2a3a2a', wrap: '#f0e8d8', metal: '#c8a040', glow: '#3affa0' },
    costumes: [{ name: 'Tang Jacket' }, { name: 'Night Patrol', spec: { top: 'tank', outer: 'haori', bottom: 'sweats', hair: 'slick', headwear: 'none', acc1: 'beads', feet: 'sandals' } }],
    palettes: [{}, { primary: '#f0e8d8', secondary: '#f0e8d8', accent: '#1a1a24', outer: '#c4202c' }, { primary: '#c4202c', secondary: '#1a1a24', accent: '#ffd23a', glow: '#ffd23a' }, { primary: '#1e5a3a', secondary: '#1e5a3a', accent: '#f0c040', outer: '#1a1a1a' },
      { primary: '#2a3a6a', secondary: '#1a1a24', accent: '#9ac8ff', glow: '#9ac8ff', hair: '#1a1a1a' }, { primary: '#e8c070', secondary: '#6a4a2a', accent: '#1a1a1a', outer: '#6a4a2a' }, { primary: '#4a1a3a', secondary: '#1a0e14', accent: '#ff7aff', glow: '#ff7aff' }, { primary: '#9a9aa6', secondary: '#3a3a46', accent: '#3affa0', hair: '#f0f0f0' },
      { primary: '#4a0a12', secondary: '#4a0a12', accent: '#ffc400', outer: '#16141a', glow: '#ffc400' }, { primary: '#0a1640', secondary: '#0a1640', accent: '#00c8ff', outer: '#0047ab', glow: '#00c8ff' }],
    normals: {}, cmd: [{ input: '6MP', id: 'cranePeck' }],
    specials: [{ id: 'jadeWave', input: '236P', modern: 'N' }, { id: 'cranePalm', input: '41236P', modern: 'F' }, { id: 'flipKick', input: '623K', modern: 'D' }, { id: 'fallingCrane', input: '214K', modern: 'B' }, { id: 'tigerClaw', input: '214P' }],
    super: 'fiveBeasts', ultimate: 'jadeDragon', theme: 'bao', stage: 'kowloon',
  },
  {
    id: 'rook', name: 'ROOK', full: 'Marisol "Rook" Reyes', title: 'Queen of the Ropes', style: 'lucha', origin: 'Mexico City, Mexico', color: '#ff3fa4',
    bio: 'A third-generation luchadora who walked out when the promoters tried to script her losses. Nobody scripts the street.',
    quotes: ['Check. And mate. From the top rope.', 'The mask stays on. Your dignity does not.', 'Tell your friends you flew today.'],
    spec: { body: { build: 'athletic', bust: 1, shoulders: 1.02, legs: 1.02 }, face: 'round', eyes: 'fierce', brows: 'angry', mouth: 'smirk', scar: 'none', hair: 'ponytail', headwear: 'luchamask',
      top: 'harness', outer: 'cape', bottom: 'tights', belt: 'champ', hands: 'tape', feet: 'wrestling', acc1: 'armband' },
    colors: { skin: '#c68a5c', hair: '#1a1214', eye: '#2a1a10', primary: '#ff3fa4', secondary: '#1a1a2a', accent: '#ff3fa4', outer: '#1a1a2a', wrap: '#ffd23a', metal: '#ffd23a', glow: '#ff3fa4' },
    costumes: [{ name: 'Royal Cape' }, { name: 'Street Lucha', spec: { outer: 'leather', top: 'sportsbra', bottom: 'cargo', belt: 'leather', feet: 'combat', acc1: 'chain' } }],
    palettes: [{}, { primary: '#2a5aff', accent: '#2a5aff', wrap: '#ffffff', outer: '#c4202c', metal: '#d8d8e0', glow: '#2a5aff' }, { primary: '#1a1a1a', accent: '#1a1a1a', wrap: '#ff3a3a', outer: '#ff3a3a', glow: '#ff3a3a' }, { primary: '#3ad870', accent: '#3ad870', wrap: '#ffffff', outer: '#c4202c', glow: '#3ad870' },
      { primary: '#ffd23a', accent: '#ffd23a', wrap: '#7a3aff', outer: '#7a3aff', glow: '#ffd23a' }, { primary: '#f0f0f0', accent: '#f0f0f0', wrap: '#2a5aff', outer: '#2a5aff', metal: '#d8d8e0', glow: '#9ac8ff' }, { primary: '#ff8a2a', accent: '#ff8a2a', wrap: '#1a1a1a', outer: '#5a1a0a', glow: '#ff8a2a' }, { primary: '#5affff', accent: '#5affff', wrap: '#ff3fa4', outer: '#ff3fa4', glow: '#5affff' },
      { primary: '#ff5a00', accent: '#ff5a00', wrap: '#16141a', outer: '#0a1640', glow: '#ff5a00' }, { primary: '#6a0ad0', accent: '#ffc400', wrap: '#ffc400', outer: '#16141a', glow: '#c040ff' }],
    normals: {}, cmd: [{ input: '6HP', id: 'flyingCross' }],
    specials: [{ id: 'topeRocket', input: '236P', modern: 'F' }, { id: 'hurricaneSpike', input: '63214P', modern: 'N' }, { id: 'moonsault', input: '214K', modern: 'B' }, { id: 'risingKnee', input: '623K', modern: 'D' }],
    super: 'skyBomb', ultimate: 'royalLucha', theme: 'rook', stage: 'arena',
  },
  {
    id: 'tora', name: 'TORA', full: 'Tora Saeki', title: 'Last Bancho', style: 'bancho', origin: 'Chiba, Japan', color: '#ff5a00',
    bio: 'The final bancho of a high school that closed years ago. He still wears the uniform, still walks the riverbank after class, and has never lost a fight he started.',
    quotes: ['You picked the wrong riverbank.', 'Uniform stays buttoned. That was the warm-up.', 'Come back after school. I will still be here.'],
    spec: { body: { build: 'athletic', height: 1.04, shoulders: 1.04 }, face: 'sharp', eyes: 'fierce', brows: 'angry', mouth: 'smirk', scar: 'nose', hair: 'messy', headwear: 'none',
      top: 'tshirt', outer: 'gakuran', bottom: 'baggy', belt: 'chainbelt', hands: 'tape', feet: 'geta', acc1: 'none' },
    colors: { skin: '#e0ad80', hair: '#b8400e', eye: '#2a1a10', primary: '#a80c1e', secondary: '#14141c', accent: '#ffc400', outer: '#14141c', wrap: '#f2efe6', metal: '#c8a040', glow: '#ff5a00' },
    costumes: [{ name: 'Long Gakuran' }, { name: 'Off Duty', spec: { outer: 'none', top: 'flannel', bottom: 'ripped', belt: 'leather', hands: 'none', feet: 'hightops', headwear: 'bucket' } }],
    palettes: [{}, { outer: '#f2efe6', secondary: '#f2efe6', primary: '#14141c', accent: '#a80c1e', hair: '#0e0e14' }, { outer: '#0a1640', secondary: '#0a1640', primary: '#ffc400', hair: '#ffb800', glow: '#00c8ff' },
      { outer: '#4a0a4a', secondary: '#14141c', primary: '#e0008a', hair: '#0e0e14', accent: '#e0008a', glow: '#e0008a' }, { outer: '#0e4a22', secondary: '#0e4a22', primary: '#ffc400', hair: '#c00a1a', glow: '#5ad000' },
      { outer: '#a80c1e', secondary: '#14141c', primary: '#14141c', accent: '#f2efe6', hair: '#f0f0f0' }, { outer: '#2c3038', secondary: '#2c3038', primary: '#ff5a00', hair: '#ff5a00', accent: '#ff5a00' },
      { outer: '#3a0a8a', secondary: '#16141a', primary: '#9ae000', hair: '#5ad000', glow: '#9ae000' }, { outer: '#6a160a', secondary: '#4a2410', primary: '#ffc400', hair: '#0e0e14', accent: '#ffc400' },
      { outer: '#0047ab', secondary: '#f2efe6', primary: '#e01a1a', hair: '#ffb800' }],
    normals: {}, cmd: [{ input: '6HP', id: 'banchoButt' }],
    specials: [{ id: 'kenkaHeadbutt', input: '236P', modern: 'F' }, { id: 'rumbleUpper', input: '623P', modern: 'D' }, { id: 'collarGrab', input: '214P', modern: 'B' }, { id: 'getaStomp', input: '236K', modern: 'N' }],
    super: 'riverbankBrawl', ultimate: 'lastBancho', theme: 'tora', stage: 'riverbank',
  },
  {
    id: 'iara', name: 'IARA', full: 'Iara Moreira', title: 'Tide Dancer', style: 'capoeira', origin: 'Salvador, Brazil', color: '#00c8ff',
    bio: 'Raised in the roda on the hill, she learned to fight by learning to play. Every kick is a question. Most opponents never find the answer.',
    quotes: ['The ginga never stops. Neither do I.', 'You were dancing to the wrong song.', 'Next time, listen to the berimbau.'],
    spec: { body: { build: 'slim', bust: 1, shoulders: 0.96, legs: 1.06 }, face: 'oval', eyes: 'round', brows: 'thin', mouth: 'smirk', scar: 'none', hair: 'afro', headwear: 'none',
      top: 'crop', outer: 'none', bottom: 'sweats', belt: 'rope', hands: 'none', feet: 'barefoot', acc1: 'beads' },
    colors: { skin: '#93593a', hair: '#1a1214', eye: '#3a2618', primary: '#ffc400', secondary: '#f2efe6', accent: '#00c8ff', outer: '#0047ab', wrap: '#16a030', metal: '#c8a040', glow: '#00c8ff' },
    costumes: [{ name: 'Abada' }, { name: 'Street Roda', spec: { top: 'sportsbra', outer: 'windbreaker', bottom: 'trackpants', feet: 'slides', belt: 'none', hair: 'ponytail', acc1: 'earrings' } }],
    palettes: [{}, { primary: '#16a030', accent: '#ffc400', glow: '#ffc400' }, { primary: '#e0008a', secondary: '#14141c', accent: '#e0008a', glow: '#ff1a6a' },
      { primary: '#0047ab', accent: '#ffc400', outer: '#ffc400' }, { primary: '#ff5a00', secondary: '#4a2410', accent: '#ff5a00', hair: '#b8400e', glow: '#ff5a00' },
      { primary: '#14141c', secondary: '#14141c', accent: '#00e8d0', glow: '#00e8d0' }, { primary: '#c4202c', accent: '#16a030', hair: '#6a160a', outer: '#c4202c' },
      { primary: '#6a0ad0', accent: '#ffc400', glow: '#c040ff', outer: '#6a0ad0' }, { primary: '#007a7a', secondary: '#004a52', accent: '#ffa800', glow: '#00e8d0' },
      { primary: '#ffe600', secondary: '#0047ab', accent: '#16a030', outer: '#16a030' }],
    normals: {}, cmd: [{ input: '6MK', id: 'chapa' }],
    specials: [{ id: 'meiaLua', input: '236K', modern: 'F' }, { id: 'armadaPulada', input: '623K', modern: 'D' }, { id: 'auBatido', input: '214K', modern: 'N' }, { id: 'esquiva', input: '214P', modern: 'B' }],
    super: 'rodaDeFogo', ultimate: 'berimbauFinale', theme: 'iara', stage: 'ladeira',
  },
  {
    id: 'moth', name: 'MOTH', full: 'Juno "Moth" Varga', title: 'Midnight Phantom', style: 'tagger', origin: 'Berlin, Germany', color: '#9ae000',
    bio: 'Nobody has seen her face, but every train in the city carries her name. She paints by night, vanishes by dawn, and fights like the yard dogs taught her.',
    quotes: ['Signed, sealed, sprayed.', 'You just got painted over.', 'Look for me on the morning train.'],
    spec: { body: { build: 'slim', bust: 1, shoulders: 0.95 }, face: 'sharp', eyes: 'narrow', brows: 'thin', mouth: 'neutral', scar: 'none', hair: 'undercut', headwear: 'mask',
      top: 'hoodie', outer: 'none', bottom: 'trackpants', belt: 'utility', hands: 'fingerless', feet: 'skate', acc1: 'headphones' },
    colors: { skin: '#e0ad80', hair: '#3a0a8a', eye: '#2a1a10', primary: '#14141c', secondary: '#3a0a8a', accent: '#9ae000', outer: '#0a1640', wrap: '#9ae000', metal: '#c8c8d0', glow: '#9ae000' },
    costumes: [{ name: 'Night Shift' }, { name: 'Wildstyle', spec: { top: 'tshirt', outer: 'windbreaker', bottom: 'cargo', headwear: 'bucket', hands: 'gloves', acc1: 'chain' } }],
    palettes: [{}, { primary: '#e0008a', secondary: '#14141c', accent: '#00c8ff', hair: '#14141c', glow: '#e0008a' }, { primary: '#ffc400', secondary: '#14141c', accent: '#14141c', hair: '#0e0e14', glow: '#ffc400' },
      { primary: '#0047ab', secondary: '#0a1640', accent: '#ff5a00', hair: '#ff5a00', glow: '#ff5a00' }, { primary: '#f2efe6', secondary: '#c4202c', accent: '#c4202c', hair: '#0e0e14', glow: '#ff1a3a' },
      { primary: '#0e4a22', secondary: '#4a5410', accent: '#9ae000', hair: '#14141c' }, { primary: '#6a0ad0', secondary: '#14141c', accent: '#9ae000', hair: '#9ae000' },
      { primary: '#c4440a', secondary: '#2a1a10', accent: '#00c8ff', hair: '#0a46ff', glow: '#00c8ff' }, { primary: '#14141c', secondary: '#14141c', accent: '#ff1a6a', hair: '#ff1a6a', glow: '#ff1a6a' },
      { primary: '#00c8ff', secondary: '#0a1640', accent: '#ffe600', hair: '#f0f0f0', glow: '#ffe600' }],
    normals: {}, cmd: [{ input: '6MK', id: 'dripDrop' }],
    specials: [{ id: 'sprayBurst', input: '236P', modern: 'N' }, { id: 'fenceVault', input: '623K', modern: 'D' }, { id: 'tagOut', input: '214K', modern: 'B' }, { id: 'dripDive', input: '214K', modern: 'F', air: true }],
    super: 'wildstyle', ultimate: 'masterpiece', theme: 'moth', stage: 'railyard',
  },
  {
    id: 'sora', name: 'SORA', full: 'Sora Han', title: 'Skyline Kick', style: 'taekwondo', origin: 'Seoul, Korea', color: '#6ad8ff',
    bio: 'A dance-crew trainee who got cut the week before her debut, so she took her kicks to the street instead. She fights like a music video: fast cuts, high kicks, and a smile that never slips.',
    quotes: ['Too slow! Try again from the top.', 'That was the chorus. You missed it.', 'Five, six, seven, eight... and you are down.'],
    spec: { body: { build: 'slim', bust: 1, shoulders: 0.95, legs: 1.08 }, face: 'soft', eyes: 'sparkle', brows: 'thin', mouth: 'smile', scar: 'none', hair: 'sidetail', headwear: 'none',
      top: 'crop', outer: 'track', bottom: 'trackpants', belt: 'none', hands: 'tape', feet: 'sneakers', acc1: 'earrings' },
    colors: { skin: '#f0c49a', hair: '#2a1814', eye: '#3a2418', primary: '#f2efe6', secondary: '#1a2a5a', accent: '#e0303a', outer: '#2a8ad8', wrap: '#f2efe6', metal: '#c8c8d0', glow: '#6ad8ff' },
    costumes: [{ name: 'Skyline' }, { name: 'Dobok', spec: { top: 'gi', outer: 'none', bottom: 'gipants', belt: 'blackbelt', hands: 'none', feet: 'barefoot' }, colors: { primary: '#f2efe6', secondary: '#f2efe6' } },
      { name: 'Night Out', spec: { top: 'tshirt', outer: 'bomber', bottom: 'jeans', feet: 'hightops', hands: 'none', headwear: 'snapback' }, colors: { outer: '#14141c', primary: '#e0303a', secondary: '#2a3a6a' } }],
    palettes: [{}, { outer: '#e0303a', secondary: '#14141c', accent: '#2a8ad8', glow: '#ff4a6a' }, { outer: '#ff6ab0', primary: '#14141c', secondary: '#f2efe6', hair: '#f0e0c8', glow: '#ff6ab0' },
      { outer: '#14141c', primary: '#ffd23a', secondary: '#14141c', accent: '#ffd23a', glow: '#ffd23a' }, { outer: '#16a030', primary: '#f2efe6', secondary: '#0e4a22', hair: '#14141c', glow: '#5ad000' },
      { outer: '#6a0ad0', primary: '#14141c', secondary: '#2a0a4a', accent: '#00e8d0', hair: '#c040ff', glow: '#c040ff' }, { outer: '#f2efe6', primary: '#2a8ad8', secondary: '#f2efe6', accent: '#14141c' },
      { outer: '#ff5a00', primary: '#14141c', secondary: '#4a2410', hair: '#b8400e', glow: '#ff8a1a' }, { outer: '#00c8ff', primary: '#ffe600', secondary: '#0047ab', accent: '#ffe600', hair: '#0a46ff' },
      { outer: '#c4202c', primary: '#f2efe6', secondary: '#c4202c', accent: '#14141c', hair: '#6a160a', glow: '#ff1a3a' }],
    normals: {}, cmd: [{ input: '6HK', id: 'axeKick' }],
    specials: [{ id: 'petalStorm', input: '236K', modern: 'N' }, { id: 'skyRise', input: '623K', modern: 'D' }, { id: 'tornadoHeel', input: '214K', modern: 'B' }, { id: 'skyStep', input: '214K', modern: 'F', air: true }],
    super: 'seoulSkyline', ultimate: 'heavenStep', theme: 'sora', stage: 'noraebang',
  },
  {
    id: 'dozer', name: 'DOZER', full: "Taiga 'Dozer' Oyama", title: 'Concrete Yokozuna', style: 'sumo', origin: 'Tokyo, Japan', color: '#ffb21a',
    bio: 'Thrown out of his sumo stable for knocking out his own trainer, Taiga works demolition by day and holds a dirt ring under the train tracks by night. He has never been pushed out of it.',
    quotes: ['Out of the ring. That is a loss.', 'You hit like rain on a bulldozer.', 'Eat more rice. Then come back.'],
    spec: { body: { build: 'heavy', height: 1.06, shoulders: 1.06, waist: 1.12, legs: 0.94 }, face: 'boxy', eyes: 'narrow', brows: 'bushy', mouth: 'frown', scar: 'none', hair: 'topknot', headwear: 'none',
      top: 'none', outer: 'none', bottom: 'trunks', belt: 'mawashi', hands: 'tape', feet: 'barefoot', acc1: 'none' },
    colors: { skin: '#c88a5e', hair: '#14121a', eye: '#2a1a10', primary: '#e8e0c8', secondary: '#1a1a2a', accent: '#e8e0c8', outer: '#1e2a5a', wrap: '#e8e0c8', metal: '#c8a040', glow: '#ffb21a' },
    costumes: [{ name: 'Ring Ready' }, { name: 'Dohyo Night', spec: { outer: 'haori', acc1: 'beads' } },
      { name: 'Demolition Shift', spec: { top: 'tank', outer: 'vest', bottom: 'cargo', belt: 'utility', feet: 'boots', hands: 'gloves', headwear: 'bandana' }, colors: { primary: '#f2efe6', outer: '#ff6a00', secondary: '#3a4048' } }],
    palettes: [{}, { outer: '#a80c1e', secondary: '#a80c1e', glow: '#ff3a3a' }, { outer: '#14141c', secondary: '#7a1ad0', glow: '#c040ff' },
      { outer: '#0e4a22', secondary: '#0e4a22', glow: '#5ad000' }, { outer: '#e8e0c8', secondary: '#ffc400', accent: '#14141c', glow: '#ffd23a' },
      { outer: '#4a2410', secondary: '#14141c', glow: '#ff8a1a' }, { outer: '#0047ab', secondary: '#f2efe6', accent: '#0047ab', glow: '#00c8ff' },
      { outer: '#c4440a', secondary: '#c4440a', hair: '#f0f0f0', glow: '#ffb21a' }, { outer: '#3a3a44', secondary: '#e0008a', glow: '#ff1a6a' },
      { outer: '#007a7a', secondary: '#14141c', glow: '#00e8d0', skin: '#8a5a3c' }],
    normals: {}, cmd: [{ input: '6HP', id: 'shoulder' }],
    specials: [{ id: 'hundredSlap', input: '236P', modern: 'N' }, { id: 'tachiai', input: '214P', modern: 'B' }, { id: 'saltPurify', input: '236K', modern: 'F' }, { id: 'uwatenage', input: '63214P', modern: 'D' }],
    super: 'yokozunaBarrage', ultimate: 'grandSumo', theme: 'dozer', stage: 'tracks',
  },
  {
    id: 'echo', name: 'ECHO', full: "Kwame 'Echo' Mensah", title: 'Soundclash King', style: 'dj', origin: 'Accra, Ghana', color: '#c04dff',
    bio: 'The loudest sound system in Accra runs off a stolen generator and Kwame\u2019s stubbornness. He fights the way he mixes: read the crowd, wait for the drop, then hit everything at once.',
    quotes: ['You just got faded out.', 'Run it back? Nah. That was the final mix.', 'Turn me up. I cannot hear you losing.'],
    spec: { body: { build: 'athletic', height: 1.03 }, face: 'chiseled', eyes: 'cold', brows: 'straight', mouth: 'smirk', scar: 'none', hair: 'hightop', headwear: 'none',
      top: 'jersey', outer: 'varsity', bottom: 'baggy', belt: 'none', hands: 'gloves', feet: 'hightops', acc1: 'headphones' },
    colors: { skin: '#5a3220', hair: '#14121a', eye: '#2a1810', primary: '#ffd23a', secondary: '#1a1a24', accent: '#e0303a', outer: '#1a6a3a', wrap: '#f2efe6', metal: '#d8d8e0', glow: '#c04dff' },
    costumes: [{ name: 'Block Party' }, { name: 'Kente Night', spec: { outer: 'none', top: 'buttonup', bottom: 'trackpants', acc1: 'chain' }, colors: { primary: '#e0a01a', secondary: '#14141c', wrap: '#16a030' } },
      { name: 'Studio Session', spec: { outer: 'none', top: 'hoodie', bottom: 'cargo', headwear: 'beanie', hands: 'none' }, colors: { primary: '#3a3a44', secondary: '#4a5410' } }],
    palettes: [{}, { primary: '#e0303a', outer: '#14141c', accent: '#ffd23a', glow: '#ff3a3a' }, { primary: '#f2efe6', outer: '#0047ab', accent: '#ffd23a', glow: '#00c8ff' },
      { primary: '#16a030', outer: '#ffd23a', accent: '#e0303a', glow: '#5ad000' }, { primary: '#14141c', outer: '#6a0ad0', accent: '#00e8d0', glow: '#00e8d0' },
      { primary: '#ff6ab0', outer: '#14141c', accent: '#f2efe6', glow: '#ff6ab0' }, { primary: '#ff5a00', outer: '#4a2410', accent: '#ffd23a', glow: '#ff8a1a' },
      { primary: '#00c8ff', outer: '#0a1640', accent: '#ffe600', glow: '#ffe600' }, { primary: '#f2efe6', outer: '#a80c1e', accent: '#14141c', glow: '#ff1a3a' },
      { primary: '#9ae000', outer: '#14141c', accent: '#9ae000', glow: '#9ae000', hair: '#9ae000' }],
    normals: {}, cmd: [{ input: '6HP', id: 'hammerOH' }],
    specials: [{ id: 'bassDrop', input: '236P', modern: 'N' }, { id: 'hypeUpper', input: '623P', modern: 'D' }, { id: 'crossfade', input: '214K', modern: 'B' }, { id: 'rewind', input: '214P', modern: 'F' }],
    super: 'dropTheBass', ultimate: 'finalMix', theme: 'echo', stage: 'soundclash',
  },
  {
    id: 'vanta', name: 'VANTA', full: 'Vanta, the Black Sun', title: 'Final Boss', style: 'boss', origin: 'The Eclipse', color: '#ff2a4a', boss: true,
    bio: 'Ruler of the underground circuit. They say he has never been knocked down. They say a lot of things.',
    quotes: ['Kneel. The sun has set on you.', 'You were a rumor. Now you are a lesson.', 'Every king needs a footstool.'],
    spec: { body: { build: 'giant', height: 1.18, shoulders: 1.1 }, face: 'sharp', eyes: 'glowing', brows: 'angry', mouth: 'fangs', scar: 'cross', hair: 'mane', headwear: 'none',
      top: 'none', outer: 'coat', bottom: 'hakama', belt: 'sash', hands: 'bracers', feet: 'boots', acc1: 'beads', facePaint: 'tears' },
    colors: { skin: '#8a7a8a', hair: '#f0f0f8', eye: '#ff2a4a', primary: '#14101a', secondary: '#1a1420', accent: '#c01a2a', outer: '#1a1220', metal: '#c8a040', glow: '#ff2a4a', wrap: '#3a2a3a' },
    costumes: [{ name: 'Eclipse Mantle' }, { name: 'Unchained', spec: { outer: 'none', top: 'torngi', acc1: 'chain' } }],
    palettes: [{}, { outer: '#e8e0d0', secondary: '#d8d0c0', accent: '#2a2a2a', glow: '#3affff', eye: '#3affff', hair: '#1a1a1a' }, { outer: '#3a0a0a', secondary: '#2a0a0a', accent: '#ffd23a', glow: '#ffd23a', eye: '#ffd23a' }, { outer: '#0a1a3a', secondary: '#0a0a1a', accent: '#5affff', glow: '#5affff', eye: '#5affff' },
      { outer: '#2a3a0a', secondary: '#1a1a0a', accent: '#c0ff3a', glow: '#c0ff3a', eye: '#c0ff3a' }, { outer: '#4a0a4a', secondary: '#2a0a2a', accent: '#ff7aff', glow: '#ff7aff', eye: '#ff7aff' }, { outer: '#8a8a8a', secondary: '#3a3a3a', accent: '#ff2a2a', hair: '#ff2a2a' }, { outer: '#c08a2a', secondary: '#3a2a0a', accent: '#1a1a1a', glow: '#ffffff', eye: '#ffffff', skin: '#3a2a2a' },
      { outer: '#0a1640', secondary: '#16141a', accent: '#0047ab', glow: '#00c8ff', eye: '#00c8ff' }, { outer: '#0e4a22', secondary: '#0e1a14', accent: '#5ad000', glow: '#5ad000', eye: '#5ad000' }],
    normals: {}, cmd: [{ input: '6HP', id: 'hammerOH' }, { input: '6HK', id: 'axeKick' }],
    specials: [{ id: 'voidPalm', input: '236P', modern: 'F' }, { id: 'hexOrb', input: '214P', modern: 'N' }, { id: 'dragonRise', input: '623P', modern: 'D' }, { id: 'shadowStep', input: '214K', modern: 'B' }],
    super: 'megaBlast', ultimate: 'voidEclipse', theme: 'boss', stage: 'eclipse', aura: '#ff2a4a',
  },
];
const ROSTER_BY_ID = {}; ROSTER.forEach(r => (ROSTER_BY_ID[r.id] = r));

/** Build the concrete appearance (spec + colors) for a costume/palette selection. */
function fighterLook(def, costume = 0, palette = 0) {
  const c = def.costumes[clamp(costume, 0, def.costumes.length - 1)] || {};
  const spec = normSpec(def.spec);
  if (c.spec) { Object.assign(spec, c.spec); if (c.spec.body) spec.body = Object.assign({}, spec.body, c.spec.body); }
  const colors = Object.assign({}, DEFAULT_COLORS, def.colors, c.colors || {}, def.palettes[clamp(palette, 0, def.palettes.length - 1)] || {});
  return { spec, colors };
}
/** Fill moveset defaults (normals by style, chains, cancels). */
function fighterKit(def) {
  const style = def.style || 'shoto';
  const normals = Object.assign({}, NORMAL_SETS[style] || NORMAL_SETS.shoto, def.normals || {});
  return {
    style, normals, cmd: def.cmd || [], specials: def.specials || [], super: def.super, ultimate: def.ultimate,
    chains: def.chains || DEFAULT_CHAINS, sc: def.sc || DEFAULT_SC, superCancel: def.superCancel !== false,
    stats: Object.assign({}, STYLE_STATS[style] || STYLE_STATS.shoto, def.stats || {}),
  };
}

/* ------------------------------------------------------------- custom fighters */
const CUSTOM_KEY = 'customs';
function loadCustoms() { const l = Store.get(CUSTOM_KEY, []); return Array.isArray(l) ? l : []; }
function saveCustoms(list) { Store.set(CUSTOM_KEY, list); }
/** Convert a saved Create-a-Fighter build into a roster-style definition. */
function customToDef(c, i) {
  const style = c.style || 'shoto';
  const buildHp = { slim: -60, athletic: 0, toned: 20, muscular: 40, heavy: 120, giant: 160 }[c.spec.body.build] || 0;
  const buildSpd = { slim: 1.08, athletic: 1, toned: 0.985, muscular: 0.97, heavy: 0.86, giant: 0.82 }[c.spec.body.build] || 1;
  const st = Object.assign({}, STYLE_STATS[style === 'boss' ? 'shoto' : style]);
  st.hp += buildHp; st.walkF *= buildSpd; st.walkB *= buildSpd;
  return {
    id: 'custom' + i, custom: true, customIndex: i, name: (c.name || 'ROOKIE').toUpperCase().slice(0, 12), full: c.name || 'Rookie', title: 'Custom Fighter', style,
    origin: 'Create-a-Fighter', color: c.colors.accent || '#ffd23a', bio: 'A fighter forged in the Create-a-Fighter lab.',
    quotes: c.quotes || ['Built different. Literally.', 'Customized to beat you.', 'Next build is even scarier.'],
    spec: c.spec, colors: c.colors, costumes: [{ name: 'Custom' }, { name: 'Battle-worn', spec: { top: c.spec.top === 'none' ? 'none' : 'torngi' } }],
    palettes: [{}, { primary: shade(c.colors.primary, -0.4), secondary: shade(c.colors.secondary, -0.4) }, { primary: c.colors.accent, accent: c.colors.primary },
      { primary: '#e8e8e8', secondary: '#2a2a2a' }, { primary: '#1a1a1a', secondary: '#1a1a1a', accent: '#ff3a3a' }, { primary: '#2a5aff', accent: '#ffd23a' }, { primary: '#d02a2a', accent: '#ffffff' }, { primary: '#3ad870', accent: '#1a1a1a' }],
    normals: c.normals || {}, cmd: c.cmd || [], specials: c.specials || [], super: c.super, ultimate: c.ultimate,
    chains: c.chains || DEFAULT_CHAINS, sc: c.sc || DEFAULT_SC, stats: st, routes: (c.routes || []).filter(r => r && r.length), theme: c.theme || 'custom', stage: c.stage || 'alley',
  };
}
function allFighters(includeBoss = true) {
  const list = ROSTER.filter(r => includeBoss || !r.boss);
  loadCustoms().forEach((c, i) => { try { list.push(customToDef(c, i)); } catch (e) { /* corrupt entry */ } });
  return list;
}
function newCustomBuild() {
  return {
    name: 'ROOKIE', style: 'shoto',
    spec: JSON.parse(JSON.stringify(Object.assign({}, DEFAULT_SPEC, { hair: 'spiky', top: 'tank', bottom: 'cargo', belt: 'leather', hands: 'wraps', feet: 'sneakers', headwear: 'headband' }))),
    colors: Object.assign({}, DEFAULT_COLORS, { primary: '#e8e8e8', secondary: '#2a2a3a', accent: '#ff3a5a', hair: '#2a1a3a', skin: '#d9a173' }),
    normals: {}, cmd: [{ input: '6MP', id: 'overhead' }],
    specials: [{ id: 'kiBlast', input: '236P', modern: 'N' }, { id: 'dragonRise', input: '623P', modern: 'D' }, { id: 'cyclone', input: '214K', modern: 'B' }, { id: 'blitzFist', input: '41236P', modern: 'F' }],
    super: 'megaBlast', ultimate: 'dragonStorm',
    chains: JSON.parse(JSON.stringify(DEFAULT_CHAINS)), sc: Object.assign({}, DEFAULT_SC), theme: 'custom', stage: 'alley',
  };
}
