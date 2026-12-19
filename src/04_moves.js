/* =============================================================================
   04_moves.js : the MOVE LIBRARY. Every built-in fighter and every
   Create-a-Fighter build draws from these entries.
   Units: frames @60fps, distances in model units (scaled by fighter size).
   Hitbox: box:[forward offset x, center y, width, height]
   lvl: 'mid' (block either way) | 'low' (crouch block) | 'overhead' (stand block) | 'air'
   ========================================================================== */

const STR = { // shared strength tuning
  L: { hitstun: 12, blockstun: 9, hs: 7, push: 0.18, meter: 5, spark: 'hitL', snd: 'hitL' },
  M: { hitstun: 16, blockstun: 13, hs: 9, push: 0.24, meter: 8, spark: 'hitL', snd: 'hitM' },
  H: { hitstun: 21, blockstun: 17, hs: 12, push: 0.32, meter: 12, spark: 'hitH', snd: 'hitH' },
};
function N(name, anim, str, su, ac, rec, dmg, box, extra = {}) {
  return Object.assign({ name, kind: 'normal', anim, str, startup: su, active: ac, recovery: rec, dmg, box, lvl: 'mid', posture: 'stand' }, STR[str], extra);
}

/* ------------------------------------------------------------- NORMALS */
const NORMALS = {
  // standing punches
  jab: N('Jab', 'jab', 'L', 4, 2, 7, 30, [0.6, 1.38, 0.5, 0.2], { rapid: true }),
  backfist: N('Backfist', 'backfist', 'L', 5, 2, 9, 34, [0.62, 1.36, 0.52, 0.24]),
  straight: N('Straight', 'straight', 'M', 6, 3, 13, 58, [0.66, 1.36, 0.55, 0.22]),
  elbow: N('Elbow', 'elbow', 'M', 6, 3, 13, 62, [0.46, 1.3, 0.42, 0.3]),
  bodyblow: N('Body Blow', 'bodyblow', 'M', 7, 3, 13, 60, [0.58, 1.02, 0.48, 0.24]),
  palm: N('Palm Strike', 'palm', 'M', 7, 3, 14, 64, [0.66, 1.3, 0.5, 0.3]),
  hook: N('Hook', 'hook', 'H', 9, 3, 19, 98, [0.52, 1.34, 0.55, 0.3]),
  uppercut: N('Uppercut', 'uppercut', 'H', 7, 4, 22, 96, [0.44, 1.48, 0.38, 0.62], { antiAir: true }),
  heavyStraight: N('Power Straight', 'straight', 'H', 8, 4, 18, 104, [0.7, 1.36, 0.6, 0.24]),
  hammer: N('Hammer Fist', 'hammer', 'H', 12, 3, 18, 100, [0.58, 1.2, 0.5, 0.5]),
  headbutt: N('Headbutt', 'headbutt', 'H', 10, 3, 20, 110, [0.42, 1.5, 0.42, 0.3]),
  lariatArm: N('Clothesline', 'lariatArm', 'H', 10, 4, 20, 112, [0.62, 1.38, 0.7, 0.3]),
  // standing kicks
  frontKick: N('Front Kick', 'frontKick', 'L', 5, 3, 10, 36, [0.66, 0.96, 0.46, 0.26]),
  lowKick: N('Low Kick', 'lowKick', 'L', 5, 3, 10, 34, [0.6, 0.38, 0.5, 0.3], { lvl: 'low' }),
  pushKick: N('Push Kick', 'pushKick', 'M', 8, 3, 15, 64, [0.74, 1.0, 0.5, 0.26], { push: 0.5 }),
  roundhouse: N('Roundhouse', 'roundhouse', 'M', 8, 3, 16, 70, [0.72, 1.08, 0.56, 0.3]),
  knee: N('Knee', 'knee', 'M', 7, 3, 15, 72, [0.42, 1.06, 0.36, 0.36]),
  sideKick: N('Side Kick', 'sideKick', 'H', 10, 4, 19, 96, [0.82, 1.04, 0.62, 0.26]),
  highKick: N('High Kick', 'highKick', 'H', 11, 4, 22, 112, [0.74, 1.42, 0.58, 0.36]),
  spinKick: N('Spin Kick', 'spinKick', 'H', 12, 4, 22, 116, [0.8, 1.2, 0.62, 0.36]),
  kneeH: N('Flying Knee', 'knee', 'H', 9, 4, 20, 104, [0.5, 1.15, 0.42, 0.42], { mv: [[5, 0.05, 0]] }),
  // crouching
  cJab: N('Crouch Jab', 'cJab', 'L', 4, 2, 7, 28, [0.6, 0.88, 0.46, 0.2], { posture: 'crouch', rapid: true }),
  cPunch: N('Crouch Straight', 'cPunch', 'M', 6, 3, 12, 54, [0.66, 0.9, 0.52, 0.22], { posture: 'crouch' }),
  cUpper: N('Crouch Uppercut', 'cUpper', 'H', 6, 5, 22, 94, [0.42, 1.24, 0.42, 0.82], { posture: 'crouch', antiAir: true, launch: [0.02, 0.13], jug: 1 }),
  cShort: N('Crouch Short', 'cShort', 'L', 4, 2, 8, 26, [0.62, 0.16, 0.52, 0.22], { posture: 'crouch', lvl: 'low', rapid: true }),
  cForward: N('Crouch Forward', 'cForward', 'M', 6, 3, 13, 50, [0.78, 0.18, 0.62, 0.22], { posture: 'crouch', lvl: 'low' }),
  sweep: N('Sweep', 'sweep', 'H', 9, 4, 24, 86, [0.84, 0.13, 0.72, 0.24], { posture: 'crouch', lvl: 'low', kd: 'trip' }),
  // air
  jJab: N('Air Jab', 'jJab', 'L', 4, 9, 2, 32, [0.5, -0.05, 0.5, 0.32], { posture: 'air', lvl: 'air' }),
  jPunch: N('Air Straight', 'jPunch', 'M', 6, 6, 2, 62, [0.56, -0.15, 0.5, 0.36], { posture: 'air', lvl: 'air' }),
  jHammer: N('Air Hammer', 'jHammer', 'H', 8, 5, 2, 96, [0.5, -0.25, 0.56, 0.5], { posture: 'air', lvl: 'air' }),
  jKnee: N('Air Knee', 'jKnee', 'L', 4, 9, 2, 34, [0.36, -0.2, 0.38, 0.4], { posture: 'air', lvl: 'air' }),
  jKick: N('Air Kick', 'jKick', 'M', 6, 6, 2, 64, [0.56, -0.5, 0.48, 0.4], { posture: 'air', lvl: 'air' }),
  jRound: N('Air Roundhouse', 'jRound', 'H', 8, 5, 2, 98, [0.68, -0.2, 0.62, 0.38], { posture: 'air', lvl: 'air' }),
  jDive: N('Air Stomp', 'jDive', 'H', 8, 6, 2, 94, [0.42, -0.72, 0.46, 0.4], { posture: 'air', lvl: 'air' }),
  // command normals
  overhead: N('Overhead Chop', 'chop', 'M', 17, 3, 14, 66, [0.6, 1.2, 0.5, 0.5], { lvl: 'overhead', cmd: true }),
  axeKick: N('Axe Kick', 'axeKick', 'H', 18, 3, 18, 84, [0.68, 1.1, 0.5, 0.6], { lvl: 'overhead', cmd: true }),
  stepKick: N('Step Sidekick', 'sideKick', 'M', 12, 3, 16, 74, [0.9, 1.0, 0.6, 0.26], { cmd: true, mv: [[1, 0.06, 0], [10, 0, 0]] }),
  hammerOH: N('Hammer Smash', 'hammer', 'H', 19, 3, 18, 92, [0.6, 1.2, 0.56, 0.5], { lvl: 'overhead', cmd: true }),
  swayBlow: N('Sway Hook', 'hook', 'M', 13, 3, 14, 76, [0.56, 1.3, 0.55, 0.3], { cmd: true, inv: [1, 8, 'upper'] }),
  stomp: N('Low Stomp', 'cForward', 'M', 10, 3, 16, 70, [0.6, 0.12, 0.5, 0.22], { lvl: 'low', cmd: true, posture: 'stand' }),
  shoulder: N('Shoulder Check', 'bash', 'M', 12, 4, 16, 78, [0.5, 1.15, 0.5, 0.5], { cmd: true, mv: [[1, 0.07, 0], [14, 0, 0]] }),
  spinBack: N('Spin Back Kick', 'spinKick', 'H', 14, 4, 22, 118, [0.84, 1.2, 0.62, 0.36], { cmd: true }),
  handKick: N('Handstand Kick', 'handKick', 'H', 18, 4, 18, 86, [0.6, 1.3, 0.6, 0.7], { lvl: 'overhead', cmd: true }),
  cranePeck: N('Crane Beak', 'beak', 'M', 9, 3, 14, 66, [0.64, 1.42, 0.5, 0.3], { cmd: true, mv: [[2, 0.04, 0], [9, 0, 0]] }),
  flyingCross: N('Flying Crossbody', 'tope', 'H', 15, 5, 22, 98, [0.6, 1.1, 0.72, 0.7], { cmd: true, kd: 'soft', mv: [[3, 0.09, 0], [18, 0, 0]] }),
  // style-specific heavies
  twinPalmN: N('Twin Palm', 'twinPalm', 'H', 10, 4, 20, 104, [0.7, 1.2, 0.56, 0.42], { push: 0.45 }),
  dropkick: N('Dropkick', 'dropkick', 'H', 12, 4, 24, 112, [0.74, 1.14, 0.7, 0.5], { mv: [[4, 0.05, 0], [16, 0, 0]] }),
  craneSnap: N('Crane Snap Kick', 'craneKick', 'H', 11, 4, 20, 106, [0.72, 1.05, 0.58, 0.4]),
  haymaker: N('Haymaker', 'haymaker', 'H', 11, 4, 21, 114, [0.6, 1.34, 0.6, 0.34]),
  yankeeKick: N('Yankee Kick', 'pushKick', 'H', 10, 4, 20, 102, [0.82, 1.0, 0.56, 0.28], { push: 0.62 }),
  bencao: N('Bencao', 'pushKick', 'L', 6, 3, 12, 42, [0.76, 1.0, 0.46, 0.26], { push: 0.3 }),
  martelo: N('Martelo', 'highKick', 'M', 8, 3, 16, 72, [0.76, 1.3, 0.56, 0.32]),
  armada: N('Armada', 'spinKick', 'H', 12, 4, 22, 116, [0.82, 1.3, 0.62, 0.36]),
  rasteira: N('Rasteira', 'sweep', 'H', 8, 4, 24, 84, [0.88, 0.13, 0.76, 0.24], { posture: 'crouch', lvl: 'low', kd: 'trip' }),
  canSmack: N('Can Smack', 'hook', 'M', 7, 3, 14, 64, [0.56, 1.34, 0.52, 0.28]),
  // command normals for the new styles
  banchoButt: N('Bancho Headbutt', 'headbutt', 'H', 14, 3, 20, 108, [0.46, 1.5, 0.42, 0.3], { cmd: true, kd: 'soft', mv: [[2, 0.05, 0], [12, 0, 0]] }),
  chapa: N('Chapa', 'sideKick', 'M', 11, 3, 15, 76, [0.9, 1.0, 0.6, 0.26], { cmd: true, mv: [[1, 0.05, 0], [9, 0, 0]] }),
  calfKick: N('Calf Kick', 'lowKick', 'L', 6, 3, 11, 40, [0.64, 0.36, 0.52, 0.3], { lvl: 'low' }),
  overhand: N('Overhand Right', 'hook', 'H', 17, 3, 16, 88, [0.6, 1.36, 0.56, 0.42], { lvl: 'overhead', cmd: true, mv: [[2, 0.04, 0], [12, 0, 0]] }),
  dripDrop: N('Drip Drop', 'axeKick', 'M', 16, 3, 15, 70, [0.66, 1.1, 0.5, 0.6], { lvl: 'overhead', cmd: true }),
};
for (const k in NORMALS) NORMALS[k].id = k;

/* Normal sets by style: which normal goes on each button/posture. */
const NORMAL_SETS = {
  shoto: { LP: 'jab', MP: 'straight', HP: 'uppercut', LK: 'frontKick', MK: 'roundhouse', HK: 'highKick',
    cLP: 'cJab', cMP: 'cPunch', cHP: 'cUpper', cLK: 'cShort', cMK: 'cForward', cHK: 'sweep',
    jLP: 'jJab', jMP: 'jPunch', jHP: 'jHammer', jLK: 'jKnee', jMK: 'jKick', jHK: 'jRound' },
  brawler: { LP: 'jab', MP: 'elbow', HP: 'hook', LK: 'lowKick', MK: 'knee', HK: 'spinKick',
    cLP: 'cJab', cMP: 'cPunch', cHP: 'cUpper', cLK: 'cShort', cMK: 'cForward', cHK: 'sweep',
    jLP: 'jJab', jMP: 'jPunch', jHP: 'jHammer', jLK: 'jKnee', jMK: 'jKick', jHK: 'jDive' },
  grappler: { LP: 'jab', MP: 'bodyblow', HP: 'lariatArm', LK: 'frontKick', MK: 'pushKick', HK: 'headbutt',
    cLP: 'cJab', cMP: 'cPunch', cHP: 'cUpper', cLK: 'cShort', cMK: 'cForward', cHK: 'sweep',
    jLP: 'jJab', jMP: 'jPunch', jHP: 'jHammer', jLK: 'jKnee', jMK: 'jKick', jHK: 'jDive' },
  kickbox: { LP: 'jab', MP: 'elbow', HP: 'heavyStraight', LK: 'lowKick', MK: 'roundhouse', HK: 'highKick',
    cLP: 'cJab', cMP: 'cPunch', cHP: 'cUpper', cLK: 'cShort', cMK: 'cForward', cHK: 'sweep',
    jLP: 'jJab', jMP: 'jPunch', jHP: 'jHammer', jLK: 'jKnee', jMK: 'jKick', jHK: 'jRound' },
  mystic: { LP: 'backfist', MP: 'palm', HP: 'hammer', LK: 'frontKick', MK: 'sideKick', HK: 'spinKick',
    cLP: 'cJab', cMP: 'cPunch', cHP: 'cUpper', cLK: 'cShort', cMK: 'cForward', cHK: 'sweep',
    jLP: 'jJab', jMP: 'jPunch', jHP: 'jHammer', jLK: 'jKnee', jMK: 'jKick', jHK: 'jDive' },
  boxer: { LP: 'jab', MP: 'bodyblow', HP: 'hook', LK: 'frontKick', MK: 'knee', HK: 'heavyStraight',
    cLP: 'cJab', cMP: 'cPunch', cHP: 'cUpper', cLK: 'cShort', cMK: 'cForward', cHK: 'sweep',
    jLP: 'jJab', jMP: 'jPunch', jHP: 'jHammer', jLK: 'jKnee', jMK: 'jKick', jHK: 'jRound' },
  breaker: { LP: 'jab', MP: 'straight', HP: 'hook', LK: 'lowKick', MK: 'pushKick', HK: 'spinKick',
    cLP: 'cJab', cMP: 'cPunch', cHP: 'cUpper', cLK: 'cShort', cMK: 'cForward', cHK: 'sweep',
    jLP: 'jJab', jMP: 'jPunch', jHP: 'jHammer', jLK: 'jKnee', jMK: 'jKick', jHK: 'jRound' },
  kungfu: { LP: 'backfist', MP: 'palm', HP: 'twinPalmN', LK: 'frontKick', MK: 'sideKick', HK: 'craneSnap',
    cLP: 'cJab', cMP: 'cPunch', cHP: 'cUpper', cLK: 'cShort', cMK: 'cForward', cHK: 'sweep',
    jLP: 'jJab', jMP: 'jPunch', jHP: 'jHammer', jLK: 'jKnee', jMK: 'jKick', jHK: 'jDive' },
  lucha: { LP: 'jab', MP: 'elbow', HP: 'lariatArm', LK: 'frontKick', MK: 'knee', HK: 'dropkick',
    cLP: 'cJab', cMP: 'cPunch', cHP: 'cUpper', cLK: 'cShort', cMK: 'cForward', cHK: 'sweep',
    jLP: 'jJab', jMP: 'jPunch', jHP: 'jHammer', jLK: 'jKnee', jMK: 'jKick', jHK: 'jDive' },
  bancho: { LP: 'jab', MP: 'bodyblow', HP: 'haymaker', LK: 'lowKick', MK: 'knee', HK: 'yankeeKick',
    cLP: 'cJab', cMP: 'cPunch', cHP: 'cUpper', cLK: 'cShort', cMK: 'cForward', cHK: 'sweep',
    jLP: 'jJab', jMP: 'jPunch', jHP: 'jHammer', jLK: 'jKnee', jMK: 'jKick', jHK: 'jDive' },
  capoeira: { LP: 'jab', MP: 'palm', HP: 'headbutt', LK: 'bencao', MK: 'martelo', HK: 'armada',
    cLP: 'cJab', cMP: 'cPunch', cHP: 'cUpper', cLK: 'cShort', cMK: 'cForward', cHK: 'rasteira',
    jLP: 'jJab', jMP: 'jPunch', jHP: 'jHammer', jLK: 'jKnee', jMK: 'jKick', jHK: 'jRound' },
  tagger: { LP: 'jab', MP: 'canSmack', HP: 'uppercut', LK: 'lowKick', MK: 'sideKick', HK: 'highKick',
    cLP: 'cJab', cMP: 'cPunch', cHP: 'cUpper', cLK: 'cShort', cMK: 'cForward', cHK: 'sweep',
    jLP: 'jJab', jMP: 'jPunch', jHP: 'jHammer', jLK: 'jKnee', jMK: 'jKick', jHK: 'jDive' },
  taekwondo: { LP: 'jab', MP: 'backfist', HP: 'straight', LK: 'lowKick', MK: 'sideKick', HK: 'highKick',
    cLP: 'cJab', cMP: 'cPunch', cHP: 'cUpper', cLK: 'cShort', cMK: 'cForward', cHK: 'sweep',
    jLP: 'jJab', jMP: 'jPunch', jHP: 'jHammer', jLK: 'jKnee', jMK: 'jKick', jHK: 'jRound' },
  sumo: { LP: 'jab', MP: 'palm', HP: 'twinPalmN', LK: 'frontKick', MK: 'pushKick', HK: 'headbutt',
    cLP: 'cJab', cMP: 'cPunch', cHP: 'cUpper', cLK: 'cShort', cMK: 'cForward', cHK: 'sweep',
    jLP: 'jJab', jMP: 'jPunch', jHP: 'jHammer', jLK: 'jKnee', jMK: 'jKick', jHK: 'jDive' },
  dj: { LP: 'jab', MP: 'elbow', HP: 'palm', LK: 'lowKick', MK: 'pushKick', HK: 'spinKick',
    cLP: 'cJab', cMP: 'cPunch', cHP: 'cUpper', cLK: 'cShort', cMK: 'cForward', cHK: 'sweep',
    jLP: 'jJab', jMP: 'jPunch', jHP: 'jHammer', jLK: 'jKnee', jMK: 'jKick', jHK: 'jRound' },
  mma: { LP: 'jab', MP: 'elbow', HP: 'hook', LK: 'calfKick', MK: 'knee', HK: 'highKick',
    cLP: 'cJab', cMP: 'cPunch', cHP: 'cUpper', cLK: 'cShort', cMK: 'cForward', cHK: 'sweep',
    jLP: 'jJab', jMP: 'jPunch', jHP: 'jHammer', jLK: 'jKnee', jMK: 'jKick', jHK: 'jRound' },
  boss: { LP: 'backfist', MP: 'palm', HP: 'lariatArm', LK: 'frontKick', MK: 'sideKick', HK: 'spinKick',
    cLP: 'cJab', cMP: 'cPunch', cHP: 'cUpper', cLK: 'cShort', cMK: 'cForward', cHK: 'sweep',
    jLP: 'jJab', jMP: 'jPunch', jHP: 'jHammer', jLK: 'jKnee', jMK: 'jKick', jHK: 'jDive' },
};
/* Command normals: [input, normalId] */
const CMD_NORMALS = ['overhead', 'axeKick', 'stepKick', 'hammerOH', 'swayBlow', 'stomp', 'shoulder', 'spinBack', 'kneeH', 'handKick', 'cranePeck', 'flyingCross', 'banchoButt', 'chapa', 'dripDrop', 'overhand'];

/* ------------------------------------------------------------- SPECIALS
   Each special: base fields + vary {L,M,H,EX} overrides. beh selects the runtime behavior.
   hits: [{s: start, e: end, dmg, box, ...}] (s/e are frames). */
const SPECIALS = {
  kiBlast: { name: 'Ember Shot', anim: 'blast', beh: 'projectile', startup: 10, active: 1, recovery: 34, posture: 'stand',
    proj: { f: 10, type: 'ball', dmg: 66, speed: 0.085, hits: 1, size: [0.42, 0.36], y: 1.22, life: 140, color: 'glow', hitstun: 20, blockstun: 16 },
    vary: { L: { proj: { speed: 0.065 } }, H: { proj: { speed: 0.11 } }, EX: { proj: { speed: 0.12, hits: 2, dmg: 50, color: '#ffe04a' }, recovery: 26 } } },
  hexOrb: { name: 'Hex Orb', anim: 'orb', beh: 'projectile', startup: 14, active: 1, recovery: 30, posture: 'stand',
    proj: { f: 14, type: 'orb', dmg: 72, speed: 0.04, hits: 1, size: [0.4, 0.4], y: 1.15, life: 220, color: '#b34dff', hitstun: 24, blockstun: 18, wobble: true },
    vary: { L: { proj: { speed: 0.03 } }, H: { proj: { speed: 0.055 } }, EX: { proj: { speed: 0.05, hits: 3, dmg: 34, color: '#ff4df0' } } } },
  dragonRise: { name: 'Blazing Upper', anim: 'risingUpper', beh: 'rising', startup: 4, active: 12, recovery: 16, posture: 'stand', inv: [1, 6], kd: 'hard', antiAir: true,
    rise: { vx: 0.025, vy: 0.17 }, hits: [{ s: 4, e: 8, dmg: 110, box: [0.4, 1.4, 0.5, 0.9], launch: [0.04, 0.18] }],
    vary: { L: { inv: [1, 5], rise: { vx: 0.02, vy: 0.14 }, hits: [{ s: 4, e: 8, dmg: 90, box: [0.4, 1.4, 0.5, 0.9], launch: [0.03, 0.15] }] },
      H: { inv: [1, 3], rise: { vx: 0.03, vy: 0.2 }, hits: [{ s: 4, e: 6, dmg: 60, box: [0.4, 1.3, 0.5, 0.8] }, { s: 9, e: 13, dmg: 70, box: [0.35, 1.7, 0.5, 0.9], launch: [0.04, 0.2] }] },
      EX: { inv: [1, 14], rise: { vx: 0.03, vy: 0.21 }, hits: [{ s: 4, e: 5, dmg: 50, box: [0.4, 1.3, 0.5, 0.8] }, { s: 7, e: 9, dmg: 50, box: [0.4, 1.6, 0.5, 0.9] }, { s: 11, e: 14, dmg: 60, box: [0.35, 1.8, 0.5, 0.9], launch: [0.04, 0.2] }] } } },
  flipKick: { name: 'Crescent Flip', anim: 'flipKick', beh: 'rising', startup: 5, active: 10, recovery: 18, posture: 'stand', inv: [1, 6], kd: 'hard', antiAir: true,
    rise: { vx: -0.005, vy: 0.16 }, hits: [{ s: 5, e: 11, dmg: 112, box: [0.3, 1.5, 0.6, 1.1], launch: [0.03, 0.17] }],
    vary: { L: { inv: [1, 5], rise: { vy: 0.13 }, hits: [{ s: 5, e: 10, dmg: 92, box: [0.3, 1.4, 0.6, 1.0], launch: [0.03, 0.15] }] }, H: { rise: { vy: 0.19 }, hits: [{ s: 5, e: 12, dmg: 126, box: [0.3, 1.6, 0.6, 1.2], launch: [0.03, 0.19] }] },
      EX: { inv: [1, 13], rise: { vy: 0.2 }, hits: [{ s: 5, e: 8, dmg: 70, box: [0.3, 1.4, 0.6, 1.0] }, { s: 10, e: 14, dmg: 80, box: [0.3, 1.7, 0.6, 1.2], launch: [0.03, 0.2] }] } } },
  risingKnee: { name: 'Tiger Knee', anim: 'knee', beh: 'rising', startup: 6, active: 10, recovery: 16, posture: 'stand', inv: [1, 4], kd: 'hard', antiAir: true,
    rise: { vx: 0.05, vy: 0.14 }, hits: [{ s: 6, e: 12, dmg: 104, box: [0.45, 1.3, 0.5, 0.7], launch: [0.05, 0.15] }],
    vary: { L: { rise: { vx: 0.04, vy: 0.12 } }, H: { rise: { vx: 0.065, vy: 0.17 }, hits: [{ s: 6, e: 12, dmg: 118, box: [0.45, 1.3, 0.5, 0.7], launch: [0.06, 0.17] }] }, EX: { inv: [1, 12], hits: [{ s: 6, e: 8, dmg: 60, box: [0.45, 1.2, 0.5, 0.7] }, { s: 10, e: 13, dmg: 70, box: [0.45, 1.4, 0.5, 0.7], launch: [0.06, 0.18] }] } } },
  cyclone: { name: 'Cyclone Kick', anim: 'spinAir', beh: 'spin', startup: 9, active: 24, recovery: 12, posture: 'stand', kd: 'soft',
    spin: { vx: 0.06, y: 0.32 }, hits: [{ s: 9, e: 14, dmg: 50, box: [0.55, 1.15, 0.8, 0.3] }, { s: 18, e: 23, dmg: 50, box: [0.55, 1.15, 0.8, 0.3] }],
    vary: { L: { active: 14, hits: [{ s: 9, e: 14, dmg: 70, box: [0.55, 1.15, 0.8, 0.3] }] }, H: { active: 32, spin: { vx: 0.07, y: 0.34 }, hits: [{ s: 9, e: 13, dmg: 40, box: [0.55, 1.15, 0.8, 0.3] }, { s: 17, e: 21, dmg: 40, box: [0.55, 1.15, 0.8, 0.3] }, { s: 25, e: 29, dmg: 50, box: [0.55, 1.15, 0.8, 0.3] }] },
      EX: { active: 32, inv: [1, 9], spin: { vx: 0.065, y: 0.34 }, hits: [{ s: 9, e: 12, dmg: 34 }, { s: 14, e: 17, dmg: 34 }, { s: 19, e: 22, dmg: 34 }, { s: 24, e: 27, dmg: 34 }, { s: 29, e: 33, dmg: 44 }].map(h => Object.assign({ box: [0.55, 1.15, 0.85, 0.32] }, h)) } } },
  blitzFist: { name: 'Blitz Fist', anim: 'rush', beh: 'rush', startup: 12, active: 4, recovery: 20, posture: 'stand', kd: 'soft',
    rush: { vx: 0.16, from: 3, to: 14 }, hits: [{ s: 12, e: 15, dmg: 100, box: [0.7, 1.3, 0.6, 0.3] }],
    vary: { L: { rush: { vx: 0.12 }, hits: [{ s: 12, e: 15, dmg: 84, box: [0.7, 1.3, 0.6, 0.3] }] }, H: { rush: { vx: 0.2 }, startup: 14, hits: [{ s: 14, e: 17, dmg: 120, box: [0.7, 1.3, 0.6, 0.3] }], rushTo: 16 },
      EX: { rush: { vx: 0.2 }, armor: [3, 14, 1], hits: [{ s: 12, e: 13, dmg: 60, box: [0.7, 1.3, 0.6, 0.3] }, { s: 15, e: 17, dmg: 70, box: [0.7, 1.3, 0.6, 0.3], launch: [0.06, 0.12] }] } } },
  ironHug: { name: 'Iron Embrace', anim: 'grab', beh: 'cmdgrab', startup: 5, active: 3, recovery: 34, posture: 'stand',
    grab: { range: 0.95, dmg: 190, script: 'suplex' }, vary: { L: { grab: { range: 0.8, dmg: 170 } }, H: { startup: 7, grab: { range: 1.1, dmg: 210 } }, EX: { inv: [1, 7], grab: { range: 1.15, dmg: 230, script: 'piledriver' } } } },
  hipToss: { name: 'Rolling Hip Toss', anim: 'grab', beh: 'cmdgrab', startup: 6, active: 3, recovery: 30, posture: 'stand',
    grab: { range: 0.85, dmg: 160, script: 'toss' }, vary: { H: { grab: { range: 1.0, dmg: 175 } }, EX: { inv: [1, 6], grab: { range: 1.05, dmg: 200, script: 'suplex' } } } },
  spinLariat: { name: 'Typhoon Lariat', anim: 'lariat', beh: 'spin', startup: 6, active: 26, recovery: 14, posture: 'stand', kd: 'soft', projInv: [1, 32],
    spin: { vx: 0.025, y: 0 }, hits: [{ s: 6, e: 10, dmg: 44, box: [0.4, 1.3, 1.2, 0.4] }, { s: 15, e: 19, dmg: 44, box: [0.4, 1.3, 1.2, 0.4] }, { s: 24, e: 28, dmg: 50, box: [0.4, 1.3, 1.2, 0.4] }],
    vary: { L: { spin: { vx: 0.012 } }, H: { spin: { vx: 0.04 } }, EX: { inv: [1, 8], spin: { vx: 0.04 } } } },
  slide: { name: 'Burner Slide', anim: 'slide', beh: 'rush', startup: 8, active: 14, recovery: 16, posture: 'stand', kd: 'trip', lowProfile: true,
    rush: { vx: 0.13, from: 4, to: 22 }, hits: [{ s: 8, e: 21, dmg: 80, box: [0.55, 0.2, 0.7, 0.3], lvl: 'low' }],
    vary: { L: { rush: { vx: 0.1 } }, H: { rush: { vx: 0.16 } }, EX: { rush: { vx: 0.18 }, inv: [1, 8], hits: [{ s: 8, e: 21, dmg: 110, box: [0.55, 0.2, 0.7, 0.3], lvl: 'low', launch: [0.03, 0.14] }] } } },
  shadowStep: { name: 'Shadow Step', anim: 'vanish', beh: 'teleport', startup: 10, active: 8, recovery: 12, posture: 'stand', inv: [6, 22],
    tele: { where: 'front' }, vary: { L: { tele: { where: 'back' } }, H: { tele: { where: 'behind' } }, EX: { tele: { where: 'behind' }, inv: [1, 26], recovery: 6 } } },
  diveKick: { name: 'Raven Dive', anim: 'dive', beh: 'dive', startup: 5, active: 40, recovery: 10, posture: 'air', airOnly: true, kd: 'none',
    dive: { vx: 0.12, vy: -0.16 }, hits: [{ s: 5, e: 44, dmg: 72, box: [0.45, -0.7, 0.45, 0.4], lvl: 'air' }],
    vary: { L: { dive: { vx: 0.08, vy: -0.18 } }, H: { dive: { vx: 0.16, vy: -0.13 } }, EX: { dive: { vx: 0.15, vy: -0.15 }, hits: [{ s: 5, e: 44, dmg: 96, box: [0.45, -0.7, 0.5, 0.4], lvl: 'air', launch: [0.05, 0.12] }] } } },
  hammerDrop: { name: 'Meteor Drop', anim: 'hammerDrop', beh: 'leap', startup: 26, active: 4, recovery: 16, posture: 'stand', lvl: 'overhead',
    leap: { vx: 0.06, vy: 0.15, land: true }, hits: [{ s: 0, e: 0, dmg: 110, box: [0.55, 0.9, 0.7, 0.9], lvl: 'overhead', onLand: true }],
    vary: { L: { leap: { vx: 0.04 } }, H: { leap: { vx: 0.085 } }, EX: { leap: { vx: 0.07, vy: 0.17 }, armor: [1, 20, 1], hits: [{ s: 0, e: 0, dmg: 140, box: [0.6, 0.9, 0.9, 0.9], lvl: 'overhead', onLand: true, kd: 'hard' }] } } },
  mirage: { name: 'Mirage Counter', anim: 'counter', beh: 'counter', startup: 3, active: 20, recovery: 18, posture: 'stand',
    counter: { dmg: 150, window: [3, 22] }, vary: { L: { counter: { window: [3, 16] } }, H: { counter: { window: [3, 26], dmg: 170 } }, EX: { counter: { window: [1, 28], dmg: 200 }, recovery: 10 } } },
  shoulderBash: { name: 'Battering Ram', anim: 'bash', beh: 'rush', startup: 14, active: 6, recovery: 18, posture: 'stand', kd: 'soft', armor: [4, 16, 1],
    rush: { vx: 0.12, from: 4, to: 18 }, hits: [{ s: 14, e: 19, dmg: 104, box: [0.5, 1.15, 0.6, 0.7] }],
    vary: { L: { rush: { vx: 0.09 } }, H: { rush: { vx: 0.15 }, hits: [{ s: 14, e: 19, dmg: 118, box: [0.5, 1.15, 0.6, 0.7] }] }, EX: { armor: [1, 20, 3], rush: { vx: 0.16 }, hits: [{ s: 14, e: 19, dmg: 130, box: [0.5, 1.15, 0.6, 0.7], launch: [0.07, 0.14] }] } } },
  rapidKicks: { name: 'Hundred Fang', anim: 'rapid', beh: 'multi', startup: 8, active: 20, recovery: 14, posture: 'stand', kd: 'none',
    hits: [8, 12, 16, 20, 24].map((s, i) => ({ s, e: s + 1, dmg: i === 4 ? 36 : 22, box: [0.72, 1.0 + (i % 2) * 0.25, 0.55, 0.3], push: 0.05 })),
    vary: { L: { active: 12, hits: [8, 12, 16].map(s => ({ s, e: s + 1, dmg: 26, box: [0.72, 1.1, 0.55, 0.3], push: 0.05 })) }, EX: { active: 28, hits: [8, 11, 14, 17, 20, 23, 26, 30].map((s, i) => ({ s, e: s + 1, dmg: 20, box: [0.74, 1.0 + (i % 2) * 0.3, 0.55, 0.3], push: 0.04 })) } } },
  swayCounter: { name: 'Bob & Weave', anim: 'bodyblow', beh: 'rush', startup: 11, active: 4, recovery: 18, posture: 'stand', inv: [1, 9, 'upper'],
    rush: { vx: 0.1, from: 1, to: 11 }, hits: [{ s: 11, e: 14, dmg: 92, box: [0.6, 1.0, 0.5, 0.3] }],
    vary: { H: { rush: { vx: 0.13 }, hits: [{ s: 11, e: 14, dmg: 104, box: [0.6, 1.0, 0.5, 0.3] }] }, EX: { inv: [1, 11], hits: [{ s: 11, e: 12, dmg: 50, box: [0.6, 1.0, 0.5, 0.3] }, { s: 14, e: 16, dmg: 70, box: [0.6, 1.4, 0.5, 0.5], launch: [0.04, 0.16] }] } } },
  smashUpper: { name: 'Gazelle Upper', anim: 'uppercut', beh: 'rising', startup: 6, active: 10, recovery: 16, posture: 'stand', inv: [1, 5], kd: 'hard', antiAir: true,
    rise: { vx: 0.035, vy: 0.12 }, hits: [{ s: 6, e: 12, dmg: 108, box: [0.42, 1.45, 0.5, 0.8], launch: [0.04, 0.16] }],
    vary: { H: { rise: { vx: 0.05, vy: 0.15 }, hits: [{ s: 6, e: 12, dmg: 120, box: [0.42, 1.5, 0.5, 0.8], launch: [0.04, 0.18] }] }, EX: { inv: [1, 12], hits: [{ s: 6, e: 8, dmg: 60, box: [0.42, 1.3, 0.5, 0.7] }, { s: 10, e: 13, dmg: 70, box: [0.42, 1.6, 0.5, 0.8], launch: [0.04, 0.18] }] } } },
  voidPalm: { name: 'Void Palm', anim: 'palm', beh: 'multi', startup: 13, active: 6, recovery: 22, posture: 'stand', kd: 'soft',
    hits: [{ s: 13, e: 18, dmg: 120, box: [0.75, 1.2, 0.7, 0.7], fx: 'void' }],
    vary: { L: { startup: 11, hits: [{ s: 11, e: 16, dmg: 100, box: [0.7, 1.2, 0.6, 0.6], fx: 'void' }] }, EX: { armor: [1, 13, 2], hits: [{ s: 13, e: 18, dmg: 150, box: [0.8, 1.2, 0.8, 0.8], fx: 'void', launch: [0.06, 0.15] }] } } },
  /* ---- breaking */
  windmill: { name: 'Concrete Windmill', anim: 'windmill', beh: 'spin', startup: 8, active: 22, recovery: 18, posture: 'stand', kd: 'none', lowProfile: true,
    spin: { vx: 0.045, y: 0 }, hits: [{ s: 8, e: 11, dmg: 38, box: [0.5, 0.4, 0.95, 0.55], lvl: 'low' }, { s: 15, e: 18, dmg: 38, box: [0.5, 0.4, 0.95, 0.55], lvl: 'low' }, { s: 22, e: 26, dmg: 46, box: [0.5, 0.45, 0.95, 0.6], lvl: 'low', kd: 'trip' }],
    vary: { L: { active: 14, spin: { vx: 0.03 }, hits: [{ s: 8, e: 11, dmg: 44, box: [0.5, 0.4, 0.95, 0.55], lvl: 'low' }, { s: 15, e: 19, dmg: 50, box: [0.5, 0.45, 0.95, 0.6], lvl: 'low', kd: 'trip' }] },
      H: { spin: { vx: 0.06 } },
      EX: { inv: [1, 10], active: 30, spin: { vx: 0.055 }, hits: [8, 13, 18, 23, 28].map((s, i) => ({ s, e: s + 2, dmg: i === 4 ? 50 : 32, box: [0.5, 0.45, 1.0, 0.65], lvl: 'low', kd: i === 4 ? 'hard' : 'none', launch: i === 4 ? [0.03, 0.15] : null })) } } },
  airFlare: { name: 'Sky Flare', anim: 'flare', beh: 'rising', startup: 5, active: 12, recovery: 18, posture: 'stand', inv: [1, 6], kd: 'hard', antiAir: true,
    rise: { vx: 0.02, vy: 0.15 }, hits: [{ s: 5, e: 8, dmg: 50, box: [0.4, 1.3, 0.75, 0.9] }, { s: 10, e: 14, dmg: 60, box: [0.4, 1.6, 0.75, 1.0], launch: [0.04, 0.17] }],
    vary: { L: { inv: [1, 5], rise: { vy: 0.13 }, hits: [{ s: 5, e: 11, dmg: 94, box: [0.4, 1.4, 0.7, 0.9], launch: [0.03, 0.15] }] },
      H: { inv: [1, 4], rise: { vx: 0.03, vy: 0.18 }, hits: [{ s: 5, e: 7, dmg: 40, box: [0.4, 1.3, 0.75, 0.9] }, { s: 9, e: 11, dmg: 40, box: [0.4, 1.5, 0.75, 0.9] }, { s: 13, e: 16, dmg: 56, box: [0.4, 1.7, 0.75, 1.0], launch: [0.04, 0.2] }] },
      EX: { inv: [1, 15], rise: { vx: 0.03, vy: 0.2 }, hits: [{ s: 5, e: 6, dmg: 40, box: [0.4, 1.3, 0.8, 0.9] }, { s: 8, e: 9, dmg: 40, box: [0.4, 1.5, 0.8, 0.9] }, { s: 11, e: 12, dmg: 40, box: [0.4, 1.6, 0.8, 0.9] }, { s: 14, e: 16, dmg: 50, box: [0.4, 1.8, 0.8, 1.0], launch: [0.04, 0.21] }] } } },
  babyFreeze: { name: 'Baby Freeze', anim: 'freeze', beh: 'counter', startup: 3, active: 20, recovery: 18, posture: 'stand',
    counter: { dmg: 140, window: [3, 21], text: 'FREEZE!', col: '#5affff', stay: true }, vary: { L: { counter: { window: [3, 15] } }, H: { counter: { window: [3, 25], dmg: 160 } }, EX: { counter: { window: [1, 27], dmg: 190 }, recovery: 10 } } },
  /* ---- kung fu */
  jadeWave: { name: 'Jade Ground Wave', anim: 'twinPalm', beh: 'projectile', startup: 13, active: 1, recovery: 30, posture: 'stand',
    proj: { f: 13, type: 'wave', dmg: 66, speed: 0.06, hits: 1, size: [0.55, 0.5], y: 0.32, life: 160, color: '#3affa0', hitstun: 22, blockstun: 16, lvl: 'low' },
    vary: { L: { proj: { speed: 0.045 } }, H: { proj: { speed: 0.08 } }, EX: { proj: { speed: 0.075, hits: 2, dmg: 48, color: '#e8fff0' }, recovery: 24 } } },
  cranePalm: { name: 'Crane Beak Palm', anim: 'twinPalm', beh: 'multi', startup: 12, active: 5, recovery: 20, posture: 'stand', kd: 'soft',
    hits: [{ s: 12, e: 16, dmg: 112, box: [0.78, 1.2, 0.72, 0.62], push: 0.6, fx: 'jade' }],
    vary: { L: { startup: 10, hits: [{ s: 10, e: 14, dmg: 92, box: [0.72, 1.2, 0.62, 0.6], push: 0.5, fx: 'jade' }] }, H: { startup: 15, hits: [{ s: 15, e: 19, dmg: 128, box: [0.86, 1.2, 0.82, 0.62], push: 0.7, fx: 'jade' }] },
      EX: { armor: [1, 12, 2], hits: [{ s: 12, e: 16, dmg: 140, box: [0.86, 1.2, 0.82, 0.7], fx: 'jade', launch: [0.09, 0.12] }] } } },
  tigerClaw: { name: 'Tiger Claw Rush', anim: 'claw', beh: 'rush', startup: 10, active: 14, recovery: 18, posture: 'stand', kd: 'none',
    rush: { vx: 0.12, from: 3, to: 12, stopOnHit: true }, hits: [{ s: 10, e: 11, dmg: 38, box: [0.6, 1.3, 0.6, 0.5], push: 0.04 }, { s: 15, e: 16, dmg: 38, box: [0.6, 1.2, 0.6, 0.5], push: 0.04 }, { s: 20, e: 22, dmg: 50, box: [0.62, 1.3, 0.62, 0.55], kd: 'soft' }],
    vary: { L: { rush: { vx: 0.09 } }, H: { rush: { vx: 0.15, to: 14 } }, EX: { inv: [1, 9], rush: { vx: 0.16 }, active: 20, hits: [10, 14, 18, 22, 27].map((s, i) => ({ s, e: s + 1, dmg: i === 4 ? 54 : 34, box: [0.62, 1.25, 0.62, 0.55], push: i === 4 ? 0.22 : 0.03, kd: i === 4 ? 'hard' : 'none', launch: i === 4 ? [0.05, 0.15] : null })) } } },
  fallingCrane: { name: 'Falling Crane', anim: 'craneKick', beh: 'leap', startup: 24, active: 4, recovery: 16, posture: 'stand', lvl: 'overhead',
    leap: { vx: 0.07, vy: 0.14, land: true }, hits: [{ s: 0, e: 0, dmg: 100, box: [0.6, 0.9, 0.75, 0.9], lvl: 'overhead', onLand: true }],
    vary: { L: { leap: { vx: 0.045 } }, H: { leap: { vx: 0.09 } }, EX: { leap: { vx: 0.08, vy: 0.16 }, armor: [1, 18, 1], hits: [{ s: 0, e: 0, dmg: 130, box: [0.65, 0.9, 0.9, 0.9], lvl: 'overhead', onLand: true, kd: 'hard' }] } } },
  /* ---- lucha */
  topeRocket: { name: 'Tope Rocket', anim: 'tope', beh: 'rush', startup: 10, active: 10, recovery: 22, posture: 'stand', kd: 'soft', projInv: [6, 20],
    rush: { vx: 0.17, from: 4, to: 18 }, hits: [{ s: 10, e: 19, dmg: 96, box: [0.55, 1.0, 0.72, 0.62] }],
    vary: { L: { rush: { vx: 0.13 } }, H: { rush: { vx: 0.21 }, hits: [{ s: 10, e: 19, dmg: 110, box: [0.55, 1.0, 0.72, 0.62] }] }, EX: { inv: [1, 10], rush: { vx: 0.2 }, hits: [{ s: 10, e: 19, dmg: 130, box: [0.55, 1.0, 0.75, 0.66], launch: [0.06, 0.14] }] } } },
  moonsault: { name: 'Moonsault Press', anim: 'moonsault', beh: 'leap', startup: 28, active: 4, recovery: 18, posture: 'stand', kd: 'hard',
    leap: { vx: 0.065, vy: 0.17, land: true }, hits: [{ s: 0, e: 0, dmg: 120, box: [0.45, 0.6, 1.05, 1.0], onLand: true, kd: 'hard' }],
    vary: { L: { leap: { vx: 0.045 } }, H: { leap: { vx: 0.085 } }, EX: { inv: [1, 12], leap: { vx: 0.075, vy: 0.19 }, hits: [{ s: 0, e: 0, dmg: 150, box: [0.45, 0.6, 1.2, 1.0], onLand: true, kd: 'hard' }] } } },
  hurricaneSpike: { name: 'Hurricane Spike', anim: 'grab', beh: 'cmdgrab', startup: 5, active: 3, recovery: 34, posture: 'stand',
    grab: { range: 0.95, dmg: 185, script: 'ddt' }, vary: { L: { grab: { range: 0.8, dmg: 165 } }, H: { startup: 7, grab: { range: 1.1, dmg: 205 } }, EX: { inv: [1, 7], grab: { range: 1.15, dmg: 225, script: 'powerbomb' } } } },
  /* ---- bancho */
  kenkaHeadbutt: { name: 'Kenka Headbutt', anim: 'headbutt', beh: 'rush', startup: 12, active: 5, recovery: 20, posture: 'stand', kd: 'soft', armor: [3, 12, 1],
    rush: { vx: 0.14, from: 3, to: 14 }, hits: [{ s: 12, e: 16, dmg: 104, box: [0.5, 1.45, 0.5, 0.42], fx: 'rumble' }],
    vary: { L: { rush: { vx: 0.1 }, hits: [{ s: 12, e: 16, dmg: 90, box: [0.5, 1.45, 0.5, 0.42], fx: 'rumble' }] }, H: { rush: { vx: 0.18 }, hits: [{ s: 12, e: 16, dmg: 118, box: [0.5, 1.45, 0.5, 0.42], fx: 'rumble' }] },
      EX: { armor: [1, 14, 2], rush: { vx: 0.18 }, hits: [{ s: 12, e: 16, dmg: 136, box: [0.5, 1.45, 0.55, 0.45], fx: 'rumble', launch: [0.06, 0.15] }] } } },
  rumbleUpper: { name: 'Rumble Uppercut', anim: 'uppercut', beh: 'rising', startup: 5, active: 11, recovery: 18, posture: 'stand', inv: [1, 5], kd: 'hard', antiAir: true,
    rise: { vx: 0.03, vy: 0.15 }, hits: [{ s: 5, e: 10, dmg: 112, box: [0.42, 1.45, 0.5, 0.85], launch: [0.04, 0.17], fx: 'rumble' }],
    vary: { L: { inv: [1, 4], rise: { vy: 0.12 }, hits: [{ s: 5, e: 10, dmg: 94, box: [0.42, 1.4, 0.5, 0.8], launch: [0.03, 0.15], fx: 'rumble' }] }, H: { rise: { vx: 0.04, vy: 0.18 }, hits: [{ s: 5, e: 11, dmg: 124, box: [0.42, 1.55, 0.5, 0.9], launch: [0.04, 0.19], fx: 'rumble' }] },
      EX: { inv: [1, 12], rise: { vx: 0.04, vy: 0.19 }, hits: [{ s: 5, e: 7, dmg: 60, box: [0.42, 1.4, 0.5, 0.8] }, { s: 9, e: 12, dmg: 76, box: [0.42, 1.65, 0.5, 0.9], launch: [0.04, 0.2], fx: 'rumble' }] } } },
  collarGrab: { name: 'Collar Grab', anim: 'grab', beh: 'cmdgrab', startup: 6, active: 3, recovery: 32, posture: 'stand',
    grab: { range: 0.9, dmg: 165, script: 'forward' }, vary: { L: { grab: { range: 0.78, dmg: 150 } }, H: { startup: 8, grab: { range: 1.05, dmg: 180 } }, EX: { inv: [1, 6], grab: { range: 1.1, dmg: 215, script: 'powerbomb' } } } },
  getaStomp: { name: 'Geta Stomp', anim: 'stompDrop', beh: 'leap', startup: 24, active: 4, recovery: 16, posture: 'stand', lvl: 'overhead',
    leap: { vx: 0.065, vy: 0.15, land: true }, hits: [{ s: 0, e: 0, dmg: 104, box: [0.55, 0.9, 0.75, 0.9], lvl: 'overhead', onLand: true, fx: 'rumble' }],
    vary: { L: { leap: { vx: 0.04 } }, H: { leap: { vx: 0.09 } }, EX: { leap: { vx: 0.075, vy: 0.17 }, armor: [1, 18, 1], hits: [{ s: 0, e: 0, dmg: 132, box: [0.6, 0.9, 0.9, 0.9], lvl: 'overhead', onLand: true, kd: 'hard', fx: 'rumble' }] } } },
  /* ---- capoeira */
  meiaLua: { name: 'Meia Lua de Compasso', anim: 'meiaLua', beh: 'multi', startup: 13, active: 5, recovery: 20, posture: 'stand', kd: 'soft',
    hits: [{ s: 13, e: 17, dmg: 118, box: [0.82, 1.15, 0.85, 0.55], fx: 'tide' }],
    vary: { L: { startup: 11, hits: [{ s: 11, e: 15, dmg: 98, box: [0.78, 1.15, 0.8, 0.5], fx: 'tide' }] }, H: { startup: 15, hits: [{ s: 15, e: 19, dmg: 132, box: [0.9, 1.2, 0.9, 0.55], fx: 'tide' }] },
      EX: { inv: [1, 12], hits: [{ s: 13, e: 17, dmg: 150, box: [0.9, 1.2, 0.95, 0.6], fx: 'tide', launch: [0.07, 0.14] }] } } },
  auBatido: { name: 'Au Batido', anim: 'au', beh: 'rush', startup: 14, active: 8, recovery: 18, posture: 'stand', kd: 'soft', projInv: [4, 21], lvl: 'overhead',
    rush: { vx: 0.11, from: 2, to: 21 }, hits: [{ s: 14, e: 21, dmg: 92, box: [0.5, 1.25, 0.7, 0.9], lvl: 'overhead', fx: 'tide' }],
    vary: { L: { rush: { vx: 0.08 } }, H: { rush: { vx: 0.14 } }, EX: { inv: [1, 14], rush: { vx: 0.14 }, hits: [{ s: 14, e: 21, dmg: 124, box: [0.5, 1.25, 0.75, 0.9], lvl: 'overhead', fx: 'tide', kd: 'hard' }] } } },
  armadaPulada: { name: 'Armada Pulada', anim: 'spinAir', beh: 'rising', startup: 5, active: 12, recovery: 18, posture: 'stand', inv: [1, 5], kd: 'hard', antiAir: true,
    rise: { vx: 0.02, vy: 0.15 }, hits: [{ s: 5, e: 8, dmg: 50, box: [0.5, 1.3, 0.8, 0.9] }, { s: 11, e: 15, dmg: 62, box: [0.5, 1.6, 0.8, 1.0], launch: [0.04, 0.17], fx: 'tide' }],
    vary: { L: { inv: [1, 4], rise: { vy: 0.13 }, hits: [{ s: 5, e: 11, dmg: 94, box: [0.5, 1.4, 0.75, 0.9], launch: [0.03, 0.15], fx: 'tide' }] },
      H: { rise: { vx: 0.03, vy: 0.18 }, hits: [{ s: 5, e: 7, dmg: 42, box: [0.5, 1.3, 0.8, 0.9] }, { s: 9, e: 11, dmg: 42, box: [0.5, 1.5, 0.8, 0.9] }, { s: 13, e: 16, dmg: 56, box: [0.5, 1.7, 0.8, 1.0], launch: [0.04, 0.2], fx: 'tide' }] },
      EX: { inv: [1, 14], rise: { vx: 0.03, vy: 0.2 }, hits: [{ s: 5, e: 6, dmg: 40 }, { s: 8, e: 9, dmg: 40 }, { s: 11, e: 12, dmg: 40 }, { s: 14, e: 16, dmg: 52, launch: [0.04, 0.21], fx: 'tide' }].map(h => Object.assign({ box: [0.5, 1.5, 0.85, 1.0] }, h)) } } },
  esquiva: { name: 'Esquiva', anim: 'ginga', beh: 'counter', startup: 3, active: 20, recovery: 18, posture: 'stand',
    counter: { dmg: 140, window: [3, 21], text: 'ESQUIVA!', col: '#ffc400' }, vary: { L: { counter: { window: [3, 15] } }, H: { counter: { window: [3, 25], dmg: 160 } }, EX: { counter: { window: [1, 27], dmg: 190 }, recovery: 10 } } },
  /* ---- new specials: open to everyone in Create-a-Fighter, and given out across the roster */
  galeLance: { name: 'Gale Lance Kick', anim: 'flyingKick', beh: 'rush', startup: 10, active: 7, recovery: 20, posture: 'stand', kd: 'soft',
    rush: { vx: 0.16, from: 3, to: 16 }, hits: [{ s: 10, e: 16, dmg: 98, box: [0.62, 1.2, 0.72, 0.4] }],
    vary: { L: { rush: { vx: 0.12 }, hits: [{ s: 10, e: 16, dmg: 86, box: [0.62, 1.2, 0.7, 0.4] }] }, H: { rush: { vx: 0.2 }, hits: [{ s: 10, e: 16, dmg: 112, box: [0.62, 1.2, 0.75, 0.4] }] },
      EX: { inv: [1, 9], rush: { vx: 0.2 }, hits: [{ s: 10, e: 12, dmg: 60, box: [0.62, 1.2, 0.75, 0.4] }, { s: 14, e: 17, dmg: 76, box: [0.62, 1.25, 0.78, 0.45], launch: [0.06, 0.15] }] } } },
  lightningElbow: { name: 'Lightning Elbow', anim: 'leapElbow', beh: 'leap', startup: 20, active: 4, recovery: 16, posture: 'stand', lvl: 'overhead',
    leap: { vx: 0.06, vy: 0.12, land: true }, hits: [{ s: 0, e: 0, dmg: 96, box: [0.55, 1.0, 0.7, 0.8], lvl: 'overhead', onLand: true }],
    vary: { L: { leap: { vx: 0.04 } }, H: { leap: { vx: 0.085 } }, EX: { armor: [1, 16, 1], leap: { vx: 0.075, vy: 0.14 }, hits: [{ s: 0, e: 0, dmg: 128, box: [0.6, 1.0, 0.8, 0.8], lvl: 'overhead', onLand: true, kd: 'hard' }] } } },
  shadowHook: { name: 'Shadow Hook', anim: 'hook', beh: 'rush', startup: 12, active: 4, recovery: 18, posture: 'stand', kd: 'soft', projInv: [1, 12],
    rush: { vx: 0.12, from: 2, to: 12 }, hits: [{ s: 12, e: 15, dmg: 100, box: [0.62, 1.3, 0.55, 0.35] }],
    vary: { L: { rush: { vx: 0.09 } }, H: { rush: { vx: 0.15 }, hits: [{ s: 12, e: 15, dmg: 112, box: [0.62, 1.3, 0.55, 0.35] }] },
      EX: { inv: [1, 12], rush: { vx: 0.15 }, hits: [{ s: 12, e: 13, dmg: 56, box: [0.62, 1.3, 0.55, 0.35] }, { s: 15, e: 17, dmg: 72, box: [0.62, 1.5, 0.55, 0.5], launch: [0.04, 0.17] }] } } },
  staticClap: { name: 'Static Clap', anim: 'twinPalm', beh: 'multi', startup: 9, active: 10, recovery: 22, posture: 'stand', kd: 'none',
    hits: [9, 13, 17].map((s, i) => ({ s, e: s + 2, dmg: i === 2 ? 52 : 32, box: [0.74, 1.2, 0.7, 0.55], push: 0.02, fx: 'shock', kd: i === 2 ? 'soft' : 'none' })),
    vary: { L: { active: 6, hits: [9, 13].map((s, i) => ({ s, e: s + 2, dmg: i ? 48 : 34, box: [0.74, 1.2, 0.66, 0.55], push: 0.02, fx: 'shock', kd: i ? 'soft' : 'none' })) },
      EX: { inv: [1, 8], active: 14, hits: [9, 12, 15, 18, 21].map((s, i) => ({ s, e: s + 2, dmg: i === 4 ? 50 : 28, box: [0.78, 1.2, 0.8, 0.6], push: 0.015, fx: 'shock', kd: i === 4 ? 'hard' : 'none', launch: i === 4 ? [0.05, 0.15] : null })) } } },
  avalancheSplash: { name: 'Avalanche Splash', anim: 'tope', beh: 'leap', startup: 26, active: 4, recovery: 22, posture: 'stand', kd: 'hard',
    leap: { vx: 0.07, vy: 0.16, land: true }, hits: [{ s: 0, e: 0, dmg: 132, box: [0.4, 0.6, 1.15, 0.9], onLand: true, kd: 'hard', fx: 'rumble' }],
    vary: { L: { leap: { vx: 0.045 } }, H: { leap: { vx: 0.09 } }, EX: { armor: [1, 20, 2], leap: { vx: 0.08, vy: 0.18 }, hits: [{ s: 0, e: 0, dmg: 160, box: [0.4, 0.6, 1.3, 0.9], onLand: true, kd: 'hard', fx: 'rumble' }] } } },
  onibiLantern: { name: 'Onibi Lantern', anim: 'cast', beh: 'projectile', startup: 16, active: 1, recovery: 28, posture: 'stand',
    proj: { f: 16, type: 'orb', dmg: 40, speed: 0.032, hits: 2, size: [0.42, 0.42], y: 1.35, life: 260, color: '#ff6a2a', hitstun: 22, blockstun: 16, wobble: true },
    vary: { L: { proj: { speed: 0.022 } }, H: { proj: { speed: 0.046 } }, EX: { proj: { speed: 0.04, hits: 4, dmg: 26, color: '#3affff' } } } },
  headspinDrill: { name: 'Headspin Drill', anim: 'flare', beh: 'spin', startup: 9, active: 24, recovery: 18, posture: 'stand', kd: 'none',
    spin: { vx: 0.05, y: 0 }, hits: [9, 15, 21, 27].map((s, i) => ({ s, e: s + 3, dmg: i === 3 ? 44 : 30, box: [0.5, 0.75, 0.95, 0.6], push: 0.02, kd: i === 3 ? 'soft' : 'none' })),
    vary: { L: { active: 16, hits: [9, 15, 21].map((s, i) => ({ s, e: s + 3, dmg: i === 2 ? 46 : 32, box: [0.5, 0.75, 0.95, 0.6], push: 0.02, kd: i === 2 ? 'soft' : 'none' })) }, H: { spin: { vx: 0.065 } },
      EX: { inv: [1, 10], spin: { vx: 0.06, y: 0.12 }, hits: [9, 13, 17, 21, 25, 29].map((s, i) => ({ s, e: s + 2, dmg: i === 5 ? 44 : 26, box: [0.5, 0.85, 1.0, 0.7], push: 0.015, kd: i === 5 ? 'hard' : 'none', launch: i === 5 ? [0.05, 0.16] : null })) } } },
  /* ---- night tagger */
  sprayBurst: { name: 'Spray Burst', anim: 'spray', beh: 'projectile', startup: 11, active: 1, recovery: 30, posture: 'stand',
    proj: { f: 11, type: 'paint', dmg: 62, speed: 0.07, hits: 1, size: [0.5, 0.42], y: 1.25, life: 130, color: '#9ae000', hitstun: 20, blockstun: 16 },
    vary: { L: { proj: { speed: 0.05 } }, H: { proj: { speed: 0.095 } }, EX: { proj: { speed: 0.09, hits: 2, dmg: 48, color: '#e0008a' }, recovery: 24 } } },
  tagOut: { name: 'Tag Out', anim: 'vanish', beh: 'teleport', startup: 9, active: 8, recovery: 12, posture: 'stand', inv: [5, 21],
    tele: { where: 'front' }, vary: { L: { tele: { where: 'back' } }, H: { tele: { where: 'behind' } }, EX: { tele: { where: 'behind' }, inv: [1, 25], recovery: 6 } } },
  fenceVault: { name: 'Fence Vault', anim: 'vault', beh: 'rising', startup: 5, active: 11, recovery: 17, posture: 'stand', inv: [1, 6], kd: 'hard', antiAir: true,
    rise: { vx: 0.035, vy: 0.155 }, hits: [{ s: 5, e: 10, dmg: 108, box: [0.4, 1.5, 0.6, 1.0], launch: [0.04, 0.17], fx: 'paint' }],
    vary: { L: { inv: [1, 5], rise: { vy: 0.13 }, hits: [{ s: 5, e: 10, dmg: 90, box: [0.4, 1.4, 0.6, 0.9], launch: [0.03, 0.15], fx: 'paint' }] }, H: { rise: { vx: 0.045, vy: 0.18 }, hits: [{ s: 5, e: 11, dmg: 120, box: [0.4, 1.6, 0.6, 1.1], launch: [0.04, 0.19], fx: 'paint' }] },
      EX: { inv: [1, 12], rise: { vy: 0.19 }, hits: [{ s: 5, e: 7, dmg: 60, box: [0.4, 1.4, 0.6, 0.9] }, { s: 9, e: 12, dmg: 72, box: [0.4, 1.7, 0.6, 1.1], launch: [0.04, 0.2], fx: 'paint' }] } } },
  dripDive: { name: 'Drip Dive', anim: 'dive', beh: 'dive', startup: 5, active: 40, recovery: 10, posture: 'air', airOnly: true, kd: 'none',
    dive: { vx: 0.14, vy: -0.15 }, hits: [{ s: 5, e: 44, dmg: 70, box: [0.45, -0.7, 0.45, 0.4], lvl: 'air', fx: 'paint' }],
    vary: { L: { dive: { vx: 0.09, vy: -0.18 } }, H: { dive: { vx: 0.18, vy: -0.12 } }, EX: { dive: { vx: 0.16, vy: -0.14 }, hits: [{ s: 5, e: 44, dmg: 94, box: [0.45, -0.7, 0.5, 0.4], lvl: 'air', launch: [0.05, 0.12], fx: 'paint' }] } } },
  /* ---- street taekwondo */
  petalStorm: { name: 'Hundred Petal Kicks', anim: 'rapid', beh: 'multi', startup: 9, active: 22, recovery: 15, posture: 'stand', kd: 'none',
    hits: [9, 13, 17, 21, 26].map((s, i) => ({ s, e: s + 1, dmg: i === 4 ? 40 : 22, box: i === 4 ? [0.8, 1.15, 0.8, 0.6] : [0.74, i % 2 ? 0.75 : 1.3, 0.62, 0.34], push: 0.025, kd: i === 4 ? 'soft' : 'none', fx: i === 4 ? 'sky' : null })),
    vary: { L: { active: 12, hits: [9, 13, 17].map((s, i) => ({ s, e: s + 1, dmg: i === 2 ? 34 : 24, box: [0.74, i % 2 ? 0.75 : 1.3, 0.58, 0.32], push: 0.05, kd: i === 2 ? 'soft' : 'none' })) },
      EX: { inv: [1, 8], active: 30, hits: [9, 12, 15, 18, 21, 24, 27, 32].map((s, i) => ({ s, e: s + 1, dmg: i === 7 ? 44 : 20, box: i === 7 ? [0.82, 1.15, 0.85, 0.6] : [0.76, i % 2 ? 0.75 : 1.35, 0.62, 0.34], push: 0.02, kd: i === 7 ? 'hard' : 'none', fx: i === 7 ? 'sky' : null, launch: i === 7 ? [0.05, 0.15] : null })) } } },
  skyRise: { name: 'Skyline Rise', anim: 'flipKick', beh: 'rising', startup: 5, active: 11, recovery: 18, posture: 'stand', inv: [1, 6], kd: 'hard', antiAir: true,
    rise: { vx: 0.015, vy: 0.165 }, hits: [{ s: 5, e: 8, dmg: 48, box: [0.5, 1.3, 0.8, 0.9] }, { s: 10, e: 14, dmg: 66, box: [0.5, 1.65, 0.8, 1.1], launch: [0.03, 0.18], fx: 'sky' }],
    vary: { L: { inv: [1, 5], rise: { vy: 0.135 }, hits: [{ s: 5, e: 11, dmg: 92, box: [0.5, 1.4, 0.75, 1.0], launch: [0.03, 0.15], fx: 'sky' }] }, H: { rise: { vy: 0.19 }, hits: [{ s: 5, e: 8, dmg: 52, box: [0.5, 1.3, 0.8, 0.9] }, { s: 10, e: 14, dmg: 74, box: [0.5, 1.75, 0.8, 1.2], launch: [0.03, 0.2], fx: 'sky' }] },
      EX: { inv: [1, 14], rise: { vy: 0.205 }, hits: [{ s: 5, e: 6, dmg: 42 }, { s: 8, e: 9, dmg: 42 }, { s: 11, e: 12, dmg: 42 }, { s: 14, e: 16, dmg: 56, launch: [0.03, 0.21], fx: 'sky' }].map(h => Object.assign({ box: [0.5, 1.5, 0.85, 1.1] }, h)) } } },
  tornadoHeel: { name: 'Tornado Heel', anim: 'spinAir', beh: 'spin', startup: 8, active: 22, recovery: 13, posture: 'stand', kd: 'none',
    spin: { vx: 0.07, y: 0.3 }, hits: [{ s: 8, e: 13, dmg: 48, box: [0.58, 1.2, 0.85, 0.32] }, { s: 18, e: 24, dmg: 56, box: [0.58, 1.2, 0.85, 0.32], kd: 'soft', fx: 'sky' }],
    vary: { L: { active: 14, hits: [{ s: 8, e: 14, dmg: 72, box: [0.58, 1.2, 0.85, 0.32], kd: 'soft' }] }, H: { spin: { vx: 0.085, y: 0.34 } },
      EX: { inv: [1, 10], active: 30, spin: { vx: 0.08, y: 0.34 }, hits: [8, 13, 18, 23, 29].map((s, i) => ({ s, e: s + 3, dmg: i === 4 ? 48 : 30, box: [0.58, 1.2, 0.9, 0.34], kd: i === 4 ? 'hard' : 'none', fx: i === 4 ? 'sky' : null, launch: i === 4 ? [0.05, 0.16] : null })) } } },
  skyStep: { name: 'Falling Star', anim: 'axeKick', beh: 'dive', startup: 6, active: 40, recovery: 10, posture: 'air', airOnly: true, kd: 'none',
    dive: { vx: 0.06, vy: -0.2 }, hits: [{ s: 6, e: 46, dmg: 76, box: [0.5, -0.2, 0.5, 0.6], lvl: 'overhead', fx: 'sky' }],
    vary: { L: { dive: { vx: 0.03, vy: -0.22 } }, H: { dive: { vx: 0.09, vy: -0.18 } }, EX: { dive: { vx: 0.08, vy: -0.2 }, hits: [{ s: 6, e: 46, dmg: 100, box: [0.55, -0.2, 0.55, 0.6], lvl: 'overhead', fx: 'sky', kd: 'hard', launch: [0.03, 0.12] }] } } },
  /* ---- street sumo */
  hundredSlap: { name: 'Hundred Hand Harite', anim: 'harite', beh: 'multi', startup: 9, active: 22, recovery: 18, posture: 'stand', kd: 'none',
    hits: [9, 13, 17, 21, 26].map((s, i) => ({ s, e: s + 2, dmg: i === 4 ? 46 : 26, box: [0.7, 1.25, 0.62, 0.5], push: 0.035, kd: i === 4 ? 'soft' : 'none', fx: i === 4 ? 'rumble' : null })),
    vary: { L: { active: 12, hits: [9, 13, 17].map((s, i) => ({ s, e: s + 2, dmg: i === 2 ? 40 : 28, box: [0.68, 1.25, 0.6, 0.5], push: 0.04, kd: i === 2 ? 'soft' : 'none' })) },
      EX: { armor: [1, 12, 1], active: 30, hits: [9, 12, 15, 18, 21, 24, 27, 32].map((s, i) => ({ s, e: s + 2, dmg: i === 7 ? 52 : 22, box: [0.72, 1.25, 0.66, 0.52], push: 0.03, kd: i === 7 ? 'hard' : 'none', fx: i === 7 ? 'rumble' : null, launch: i === 7 ? [0.07, 0.13] : null })) } } },
  tachiai: { name: 'Tachiai Charge', anim: 'headbutt', beh: 'rush', startup: 13, active: 6, recovery: 20, posture: 'stand', kd: 'soft', armor: [4, 15, 1],
    rush: { vx: 0.15, from: 3, to: 18 }, hits: [{ s: 13, e: 18, dmg: 110, box: [0.55, 1.2, 0.62, 0.7], fx: 'rumble' }],
    vary: { L: { rush: { vx: 0.11 } }, H: { rush: { vx: 0.19 }, hits: [{ s: 13, e: 18, dmg: 124, box: [0.55, 1.2, 0.62, 0.7], fx: 'rumble' }] }, EX: { armor: [1, 20, 3], rush: { vx: 0.2 }, hits: [{ s: 13, e: 18, dmg: 140, box: [0.55, 1.2, 0.66, 0.7], fx: 'rumble', launch: [0.08, 0.14] }] } } },
  saltPurify: { name: 'Salt Purification', anim: 'cast', beh: 'projectile', startup: 15, active: 1, recovery: 28, posture: 'stand',
    proj: { f: 15, type: 'ball', dmg: 30, speed: 0.06, hits: 2, size: [0.55, 0.4], y: 1.4, life: 70, color: '#f4f4ff', hitstun: 20, blockstun: 14, interval: 8, fx: 'salt' },
    vary: { L: { proj: { speed: 0.045, life: 60 } }, H: { proj: { speed: 0.075, life: 80 } }, EX: { proj: { speed: 0.07, hits: 4, dmg: 24, life: 90, size: [0.7, 0.5], color: '#ffe8a0' }, recovery: 22 } } },
  uwatenage: { name: 'Overarm Throw', anim: 'grab', beh: 'cmdgrab', startup: 6, active: 3, recovery: 32, posture: 'stand',
    grab: { range: 0.95, dmg: 185, script: 'toss' }, vary: { L: { grab: { range: 0.82, dmg: 165 } }, H: { startup: 8, grab: { range: 1.1, dmg: 205 } }, EX: { inv: [1, 7], grab: { range: 1.15, dmg: 230, script: 'piledriver' } } } },
  /* ---- mixed martial arts */
  supermanPunch: { name: 'Superman Punch', anim: 'straight', beh: 'rush', startup: 13, active: 5, recovery: 18, posture: 'stand', kd: 'soft',
    rush: { vx: 0.13, from: 3, to: 15 }, hits: [{ s: 13, e: 17, dmg: 100, box: [0.64, 1.36, 0.62, 0.42], fx: 'rumble' }],
    vary: { L: { rush: { vx: 0.1 }, hits: [{ s: 13, e: 17, dmg: 88, box: [0.64, 1.36, 0.6, 0.42] }] }, H: { rush: { vx: 0.16 }, hits: [{ s: 13, e: 17, dmg: 114, box: [0.64, 1.36, 0.62, 0.42], fx: 'rumble' }] },
      EX: { armor: [1, 14, 2], rush: { vx: 0.18 }, hits: [{ s: 13, e: 17, dmg: 130, box: [0.66, 1.36, 0.66, 0.44], fx: 'rumble', launch: [0.07, 0.14] }] } } },
  titanUpper: { name: 'Titan Uppercut', anim: 'uppercut', beh: 'rising', startup: 6, active: 10, recovery: 18, posture: 'stand', inv: [1, 5], kd: 'hard', antiAir: true,
    rise: { vx: 0.03, vy: 0.12 }, hits: [{ s: 6, e: 12, dmg: 112, box: [0.44, 1.45, 0.52, 0.8], launch: [0.04, 0.16] }],
    vary: { L: { rise: { vx: 0.02, vy: 0.1 }, hits: [{ s: 6, e: 11, dmg: 96, box: [0.44, 1.4, 0.5, 0.8], launch: [0.03, 0.14] }] }, H: { rise: { vx: 0.045, vy: 0.15 }, hits: [{ s: 6, e: 12, dmg: 124, box: [0.44, 1.5, 0.52, 0.85], launch: [0.04, 0.18] }] },
      EX: { inv: [1, 12], hits: [{ s: 6, e: 8, dmg: 62, box: [0.44, 1.3, 0.52, 0.7], kd: 'none' }, { s: 10, e: 13, dmg: 72, box: [0.44, 1.6, 0.52, 0.85], launch: [0.04, 0.19] }] } } },
  clinchKnees: { name: 'Thai Clinch Knees', anim: 'knee', beh: 'multi', startup: 8, active: 18, recovery: 18, posture: 'stand', kd: 'none',
    hits: [8, 14, 20].map((s, i) => ({ s, e: s + 2, dmg: i === 2 ? 58 : 36, box: [0.5, 1.1, 0.46, 0.4], push: 0.02, kd: i === 2 ? 'soft' : 'none', launch: i === 2 ? [0.06, 0.12] : null })),
    vary: { L: { active: 12, hits: [8, 14].map((s, i) => ({ s, e: s + 2, dmg: i === 1 ? 52 : 38, box: [0.5, 1.1, 0.46, 0.4], push: 0.03, kd: i === 1 ? 'soft' : 'none' })) },
      EX: { armor: [1, 10, 1], active: 26, hits: [8, 13, 18, 23, 28].map((s, i) => ({ s, e: s + 2, dmg: i === 4 ? 64 : 30, box: [0.52, 1.1, 0.5, 0.42], push: 0.015, kd: i === 4 ? 'hard' : 'none', launch: i === 4 ? [0.06, 0.16] : null, fx: i === 4 ? 'rumble' : null })) } } },
  doubleLeg: { name: 'Double-Leg Slam', anim: 'grab', beh: 'cmdgrab', startup: 6, active: 3, recovery: 32, posture: 'stand',
    grab: { range: 1.0, dmg: 185, script: 'powerbomb' }, vary: { L: { grab: { range: 0.86, dmg: 168 } }, H: { startup: 8, grab: { range: 1.12, dmg: 205 } }, EX: { inv: [1, 7], grab: { range: 1.18, dmg: 232 } } } },
  /* ---- soundclash */
  bassDrop: { name: 'Bass Drop', anim: 'scratch', beh: 'projectile', startup: 13, active: 1, recovery: 30, posture: 'stand',
    proj: { f: 13, type: 'orb', dmg: 36, speed: 0.06, hits: 2, size: [0.46, 0.46], y: 1.2, life: 160, color: 'glow', hitstun: 20, blockstun: 16, interval: 10, fx: 'sound' },
    vary: { L: { proj: { speed: 0.042 } }, H: { proj: { speed: 0.08 } }, EX: { proj: { speed: 0.075, hits: 4, dmg: 26, size: [0.6, 0.6], color: '#ffd23a' }, recovery: 24 } } },
  hypeUpper: { name: 'Hype Riser', anim: 'uppercut', beh: 'rising', startup: 5, active: 11, recovery: 17, posture: 'stand', inv: [1, 5], kd: 'hard', antiAir: true,
    rise: { vx: 0.03, vy: 0.15 }, hits: [{ s: 5, e: 11, dmg: 106, box: [0.42, 1.45, 0.52, 0.85], launch: [0.04, 0.17], fx: 'sound' }],
    vary: { L: { rise: { vx: 0.02, vy: 0.12 }, hits: [{ s: 5, e: 10, dmg: 90, box: [0.42, 1.4, 0.5, 0.8], launch: [0.03, 0.15], fx: 'sound' }] }, H: { rise: { vx: 0.04, vy: 0.18 }, hits: [{ s: 5, e: 12, dmg: 118, box: [0.42, 1.55, 0.52, 0.9], launch: [0.04, 0.19], fx: 'sound' }] },
      EX: { inv: [1, 13], rise: { vy: 0.2 }, hits: [{ s: 5, e: 7, dmg: 54, box: [0.42, 1.3, 0.52, 0.8], kd: 'none' }, { s: 9, e: 13, dmg: 70, box: [0.42, 1.7, 0.52, 0.9], launch: [0.04, 0.2], fx: 'sound' }] } } },
  crossfade: { name: 'Crossfade', anim: 'vanish', beh: 'teleport', startup: 10, active: 8, recovery: 12, posture: 'stand', inv: [6, 22],
    tele: { where: 'behind' }, vary: { L: { tele: { where: 'back' } }, M: { tele: { where: 'front' } }, EX: { tele: { where: 'behind' }, inv: [1, 26], recovery: 6 } } },
  rewind: { name: 'Rewind', anim: 'counter', beh: 'counter', startup: 3, active: 20, recovery: 18, posture: 'stand',
    counter: { dmg: 150, window: [3, 22], col: '#c04dff', text: 'REWIND!' }, vary: { L: { counter: { window: [3, 16] } }, H: { counter: { window: [3, 26], dmg: 170 } }, EX: { counter: { window: [1, 28], dmg: 200 }, recovery: 10 } } },
};

/* ---------------------------------------------------------- SUPER ARTS (1 bar) */
const SUPERS = {
  megaBlast: { name: 'Wildfire Megablast', anim: 'blast', beh: 'projectile', startup: 10, active: 1, recovery: 36, inv: [1, 10],
    proj: { f: 10, type: 'mega', dmg: 60, speed: 0.12, hits: 5, size: [0.9, 0.8], y: 1.15, life: 120, color: 'glow', hitstun: 26, blockstun: 18, interval: 5 } },
  risingStorm: { name: 'Rising Storm', anim: 'risingUpper', beh: 'rising', startup: 3, active: 22, recovery: 22, inv: [1, 14], kd: 'hard',
    rise: { vx: 0.03, vy: 0.24 }, hits: [3, 6, 9, 12, 15, 18, 21].map((s, i) => ({ s, e: s + 1, dmg: i === 6 ? 70 : 42, box: [0.4, 1.4 + i * 0.08, 0.6, 1.0], launch: i === 6 ? [0.05, 0.22] : null })) },
  tornado: { name: 'Tornado Fury', anim: 'spinAir', beh: 'spin', startup: 6, active: 40, recovery: 14, inv: [1, 10], kd: 'hard',
    spin: { vx: 0.075, y: 0.34 }, hits: [6, 11, 16, 21, 26, 31, 36, 41].map((s, i) => ({ s, e: s + 2, dmg: i === 7 ? 64 : 34, box: [0.55, 1.15, 0.95, 0.4], launch: i === 7 ? [0.06, 0.18] : null })) },
  rushBarrage: { name: 'Riot Barrage', anim: 'rush', beh: 'rush', startup: 8, active: 30, recovery: 20, inv: [1, 8], kd: 'hard',
    rush: { vx: 0.18, from: 1, to: 12, stopOnHit: true }, hits: [8, 12, 15, 18, 21, 24, 27, 32].map((s, i) => ({ s, e: s + 1, dmg: i === 7 ? 86 : 34, box: [0.7, 1.25, 0.7, 0.6], push: 0.02, launch: i === 7 ? [0.07, 0.17] : null })),
    proc: 'flurry' },
  crusher: { name: 'Earthshaker Slam', anim: 'grab', beh: 'cmdgrab', startup: 2, active: 4, recovery: 40, inv: [1, 6],
    grab: { range: 1.15, dmg: 360, script: 'piledriver' } },
  shadowRain: { name: 'Night Rain', anim: 'cast', beh: 'rain', startup: 14, active: 40, recovery: 20, inv: [1, 14],
    proj: { type: 'orb', dmg: 52, speed: 0, hits: 1, size: [0.45, 0.45], life: 80, color: '#c04dff', hitstun: 22, blockstun: 16, count: 6 } },
  lightningLegs: { name: 'Lightning Legs', anim: 'rapid', beh: 'multi', startup: 5, active: 36, recovery: 18, inv: [1, 6], kd: 'hard',
    hits: Array.from({ length: 12 }, (_, i) => ({ s: 5 + i * 3, e: 6 + i * 3, dmg: i === 11 ? 60 : 24, box: [0.72, 1.0 + (i % 3) * 0.18, 0.6, 0.32], push: 0.02, launch: i === 11 ? [0.06, 0.16] : null })) },
  cypherStorm: { name: 'Cypher Storm', anim: 'windmill', beh: 'spin', startup: 6, active: 40, recovery: 16, inv: [1, 8], kd: 'hard', lowProfile: true,
    spin: { vx: 0.06, y: 0 }, hits: [6, 11, 16, 21, 26, 31, 36, 42].map((s, i) => ({ s, e: s + 2, dmg: i === 7 ? 70 : 34, box: [0.5, 0.45, 1.05, 0.7], lvl: i < 7 ? 'low' : 'mid', kd: i === 7 ? 'hard' : 'none', launch: i === 7 ? [0.05, 0.2] : null })) },
  fiveBeasts: { name: 'Five Beasts Barrage', anim: 'claw', beh: 'rush', startup: 7, active: 32, recovery: 20, inv: [1, 7], kd: 'hard',
    rush: { vx: 0.17, from: 1, to: 12, stopOnHit: true }, hits: [7, 11, 14, 17, 20, 23, 26, 29, 34].map((s, i) => ({ s, e: s + 1, dmg: i === 8 ? 80 : 32, box: [0.7, 1.2, 0.7, 0.6], push: 0.02, kd: i === 8 ? 'hard' : 'none', launch: i === 8 ? [0.08, 0.15] : null, fx: i === 8 ? 'jade' : null })) },
  skyBomb: { name: 'Sky-High Bomb', anim: 'grab', beh: 'cmdgrab', startup: 2, active: 4, recovery: 40, inv: [1, 6],
    grab: { range: 1.15, dmg: 340, script: 'powerbomb' } },
  jadeTyphoon: { name: 'Jade Typhoon', anim: 'twinPalm', beh: 'projectile', startup: 10, active: 1, recovery: 36, inv: [1, 10],
    proj: { f: 10, type: 'mega', dmg: 54, speed: 0.1, hits: 5, size: [1.0, 1.0], y: 1.1, life: 130, color: '#3affa0', hitstun: 26, blockstun: 18, interval: 5 } },
  riverbankBrawl: { name: 'Riverbank Brawl', anim: 'haymaker', beh: 'rush', startup: 8, active: 30, recovery: 20, inv: [1, 8], kd: 'hard',
    rush: { vx: 0.17, from: 1, to: 12, stopOnHit: true }, hits: [8, 12, 15, 18, 21, 24, 27, 32].map((s, i) => ({ s, e: s + 1, dmg: i === 7 ? 90 : 33, box: [0.68, 1.3, 0.7, 0.6], push: 0.02, launch: i === 7 ? [0.07, 0.17] : null, fx: i === 7 ? 'rumble' : null })),
    proc: 'flurry' },
  rodaDeFogo: { name: 'Roda de Fogo', anim: 'meiaLua', beh: 'spin', startup: 6, active: 40, recovery: 16, inv: [1, 8], kd: 'hard',
    spin: { vx: 0.065, y: 0 }, hits: [6, 11, 16, 21, 26, 31, 36, 42].map((s, i) => ({ s, e: s + 2, dmg: i === 7 ? 70 : 34, box: [0.6, 1.15, 1.0, 0.6], kd: i === 7 ? 'hard' : 'none', launch: i === 7 ? [0.05, 0.2] : null, fx: i === 7 ? 'tide' : null })) },
  wildstyle: { name: 'Wildstyle Storm', anim: 'spray', beh: 'rain', startup: 12, active: 40, recovery: 20, inv: [1, 12],
    proj: { type: 'paint', dmg: 50, speed: 0, hits: 1, size: [0.5, 0.45], life: 80, color: '#e0008a', hitstun: 22, blockstun: 16, count: 7 } },
  seoulSkyline: { name: 'Seoul Skyline', anim: 'flipKick', beh: 'rising', startup: 3, active: 24, recovery: 22, inv: [1, 14], kd: 'hard',
    rise: { vx: 0.03, vy: 0.25 }, hits: [3, 6, 9, 12, 15, 18, 21, 24].map((s, i) => ({ s, e: s + 1, dmg: i === 7 ? 66 : 38, box: [0.38, 1.4 + i * 0.08, 0.62, 1.0], kd: i === 7 ? 'hard' : 'none', launch: i === 7 ? [0.05, 0.22] : null, fx: i === 7 ? 'sky' : null })) },
  yokozunaBarrage: { name: 'Yokozuna Barrage', anim: 'harite', beh: 'rush', startup: 9, active: 30, recovery: 20, inv: [1, 9], kd: 'hard', armor: [1, 9, 3],
    rush: { vx: 0.15, from: 1, to: 12, stopOnHit: true }, hits: [9, 12, 15, 18, 21, 24, 27, 30, 35].map((s, i) => ({ s, e: s + 1, dmg: i === 8 ? 84 : 30, box: [0.7, 1.25, 0.7, 0.6], push: 0.02, kd: i === 8 ? 'hard' : 'none', launch: i === 8 ? [0.09, 0.14] : null, fx: i === 8 ? 'rumble' : null })) },
  eightLimbs: { name: 'Art of Eight Limbs', anim: 'rush', beh: 'rush', startup: 8, active: 30, recovery: 20, inv: [1, 8], kd: 'hard', armor: [1, 8, 2],
    rush: { vx: 0.17, from: 1, to: 12, stopOnHit: true }, hits: [8, 12, 15, 18, 21, 24, 27, 32].map((s, i) => ({ s, e: s + 1, dmg: i === 7 ? 90 : 33, box: [0.7, 1.2, 0.7, 0.6], push: 0.02, launch: i === 7 ? [0.07, 0.17] : null, fx: i === 7 ? 'rumble' : null })),
    proc: 'flurry' },
  dropTheBass: { name: 'Drop the Bass', anim: 'scratch', beh: 'projectile', startup: 12, active: 1, recovery: 38, inv: [1, 12],
    proj: { f: 12, type: 'beam', dmg: 44, speed: 0, hits: 7, size: [5.5, 0.6], y: 1.2, life: 42, color: 'glow', hitstun: 26, blockstun: 18, interval: 6, beam: true } },
};
for (const k in SUPERS) Object.assign(SUPERS[k], { id: k, kind: 'super', posture: 'stand', cost: 100 });

/* ---------------------------------------------------------- ULTIMATES (3 bars, cinematic) */
const ULTIMATES = {
  dragonStorm: { name: 'Thousand Dragon Storm', anim: 'rush', cine: 'flurry', startup: 9, active: 6, recovery: 34, inv: [1, 15],
    rush: { vx: 0.2, from: 2, to: 15 }, hits: [{ s: 9, e: 15, dmg: 60, box: [0.75, 1.25, 0.8, 0.8] }], total: 480, finisher: 'fireUpper' },
  titanBreaker: { name: 'Titan Breaker', anim: 'grab', cine: 'titan', beh: 'cmdgrab', startup: 3, active: 5, recovery: 44, inv: [1, 8],
    grab: { range: 1.25, dmg: 520, script: 'none' } },
  heavenWheel: { name: "Heaven's Wheel", anim: 'spinAir', cine: 'wheel', startup: 7, active: 10, recovery: 30, inv: [1, 14],
    spin: { vx: 0.09, y: 0.3 }, hits: [{ s: 7, e: 16, dmg: 60, box: [0.6, 1.15, 0.9, 0.5] }], total: 470 },
  voidEclipse: { name: 'Void Eclipse', anim: 'palm', cine: 'eclipse', startup: 10, active: 6, recovery: 34, inv: [1, 16],
    rush: { vx: 0.22, from: 1, to: 10 }, hits: [{ s: 10, e: 15, dmg: 60, box: [0.8, 1.2, 0.8, 0.8] }], total: 500 },
  knockoutKing: { name: 'Knockout King', anim: 'bodyblow', cine: 'knockout', startup: 8, active: 6, recovery: 34, inv: [1, 14],
    rush: { vx: 0.2, from: 1, to: 12 }, hits: [{ s: 8, e: 13, dmg: 60, box: [0.7, 1.05, 0.7, 0.6] }], total: 490 },
  riotBurst: { name: 'Riot Burst', anim: 'elbow', cine: 'riot', startup: 8, active: 6, recovery: 34, inv: [1, 14],
    rush: { vx: 0.22, from: 1, to: 12 }, hits: [{ s: 8, e: 13, dmg: 60, box: [0.6, 1.25, 0.7, 0.6] }], total: 480 },
  omegaBeam: { name: 'Omega Beam', anim: 'blast', beh: 'projectile', cine: null, startup: 12, active: 1, recovery: 50, inv: [1, 30],
    proj: { f: 12, type: 'beam', dmg: 50, speed: 0, hits: 10, size: [7, 0.7], y: 1.15, life: 54, color: '#ffffff', hitstun: 30, blockstun: 20, interval: 5, beam: true } },
  finalFreeze: { name: 'Final Freeze', anim: 'windmill', cine: 'cypher', startup: 8, active: 8, recovery: 34, inv: [1, 15], lowProfile: true,
    spin: { vx: 0.1, y: 0 }, hits: [{ s: 8, e: 15, dmg: 60, box: [0.6, 0.5, 1.0, 0.8] }], total: 470 },
  jadeDragon: { name: 'Jade Dragon Ascent', anim: 'twinPalm', cine: 'crane', startup: 9, active: 6, recovery: 34, inv: [1, 15],
    rush: { vx: 0.2, from: 2, to: 15 }, hits: [{ s: 9, e: 15, dmg: 60, box: [0.78, 1.2, 0.8, 0.8] }], total: 480 },
  royalLucha: { name: 'Royal Lucha Finale', anim: 'grab', cine: 'lucha', beh: 'cmdgrab', startup: 3, active: 5, recovery: 44, inv: [1, 8],
    grab: { range: 1.25, dmg: 520, script: 'none' } },
  lastBancho: { name: 'Last Bancho Standing', anim: 'grab', cine: 'bancho', beh: 'cmdgrab', startup: 3, active: 5, recovery: 44, inv: [1, 8],
    grab: { range: 1.25, dmg: 520, script: 'none' } },
  berimbauFinale: { name: 'Berimbau Finale', anim: 'au', cine: 'roda', startup: 9, active: 6, recovery: 34, inv: [1, 15],
    rush: { vx: 0.2, from: 2, to: 15 }, hits: [{ s: 9, e: 15, dmg: 60, box: [0.7, 1.2, 0.8, 0.9] }], total: 480 },
  masterpiece: { name: 'Midnight Masterpiece', anim: 'spray', cine: 'tag', startup: 9, active: 6, recovery: 34, inv: [1, 15],
    rush: { vx: 0.22, from: 2, to: 14 }, hits: [{ s: 9, e: 15, dmg: 60, box: [0.75, 1.25, 0.8, 0.8] }], total: 480 },
  heavenStep: { name: 'Heaven Step Hurricane', anim: 'flyingKick', cine: 'skyline', startup: 8, active: 7, recovery: 34, inv: [1, 15],
    rush: { vx: 0.21, from: 2, to: 14 }, hits: [{ s: 8, e: 15, dmg: 60, box: [0.72, 1.2, 0.8, 0.6] }], total: 480 },
  grandSumo: { name: 'Grand Champion Throw', anim: 'grab', cine: 'dohyo', beh: 'cmdgrab', startup: 3, active: 5, recovery: 44, inv: [1, 8],
    grab: { range: 1.3, dmg: 520, script: 'none' } },
  octagonFinish: { name: 'Octagon Finish', anim: 'straight', cine: 'octagon', startup: 8, active: 6, recovery: 34, inv: [1, 15],
    rush: { vx: 0.22, from: 1, to: 12 }, hits: [{ s: 8, e: 13, dmg: 60, box: [0.74, 1.3, 0.72, 0.6] }], total: 490 },
  finalMix: { name: 'Final Mixtape', anim: 'scratch', cine: 'mixtape', startup: 9, active: 6, recovery: 34, inv: [1, 15],
    rush: { vx: 0.22, from: 2, to: 14 }, hits: [{ s: 9, e: 15, dmg: 60, box: [0.75, 1.25, 0.8, 0.8] }], total: 480 },
};
for (const k in ULTIMATES) Object.assign(ULTIMATES[k], { id: k, kind: 'ultimate', posture: 'stand', cost: 300, beh: ULTIMATES[k].beh || (ULTIMATES[k].spin ? 'spin' : 'rush') });

for (const k in SPECIALS) Object.assign(SPECIALS[k], { id: k, kind: 'special' });

/* Combined lookup for UI pickers */
const SPECIAL_LIST = Object.keys(SPECIALS);
const SUPER_LIST = Object.keys(SUPERS);
const ULT_LIST = Object.keys(ULTIMATES);

/* Motion inputs (numpad notation, relative to facing). Order of checking: longer first. */
const MOTIONS = {
  '236236': { seq: [[2], [3], [6], [2], [3], [6]], win: 34, label: '↓↘→↓↘→' },
  '214214': { seq: [[2], [1], [4], [2], [1], [4]], win: 34, label: '↓↙←↓↙←' },
  '63214': { seq: [[6], [3], [2], [1], [4]], win: 26, label: '→↘↓↙←' },
  '41236': { seq: [[4], [1], [2], [3], [6]], win: 26, label: '←↙↓↘→' },
  '236': { seq: [[2], [3], [6]], win: 14, label: '↓↘→' },
  '214': { seq: [[2], [1], [4]], win: 14, label: '↓↙←' },
  '623': { seq: [[6], [2], [3]], win: 16, label: '→↓↘' },
  '421': { seq: [[4], [2], [1]], win: 16, label: '←↓↙' },
};
const MOTION_ORDER = ['236236', '214214', '63214', '41236', '236', '214', '623', '421'];

/** Resolve a special/super/ult with a strength variant into a concrete move object (cached). */
const _resolved = new Map();
function deepMerge(a, b) {
  const o = Array.isArray(a) ? a.slice() : Object.assign({}, a);
  for (const k in b) {
    const v = b[k];
    if (v && typeof v === 'object' && !Array.isArray(v) && a && typeof a[k] === 'object' && !Array.isArray(a[k])) o[k] = deepMerge(a[k], v);
    else o[k] = v;
  }
  return o;
}
function resolveMove(table, id, strength) {
  const key = id + ':' + strength;
  let m = _resolved.get(key);
  if (m) return m;
  const base = table[id];
  if (!base) return null;
  m = base.vary && base.vary[strength] ? deepMerge(base, base.vary[strength]) : Object.assign({}, base);
  delete m.vary;
  m.strength = strength;
  finalizeMove(m);
  _resolved.set(key, m);
  return m;
}
/** Fill frame totals and a default hit list. */
function finalizeMove(m) {
  m.total = m.startup + m.active + m.recovery;
  if (!m.hits && m.box) {
    m.hits = [{ s: m.startup, e: m.startup + m.active - 1, dmg: m.dmg, box: m.box }];
  }
  if (m.hits) m.hits = m.hits.map(h => Object.assign({ lvl: m.lvl || 'mid', hitstun: m.hitstun || 22, blockstun: m.blockstun || 16, hs: m.hs || 11,
    push: m.push != null ? m.push : 0.22, spark: m.spark || (m.kind === 'normal' ? 'hitL' : 'hitH'), snd: m.snd || 'hitH', kd: m.kd, launch: m.launch, jug: m.jug }, h));
  return m;
}
for (const k in NORMALS) finalizeMove(NORMALS[k]);

/* ---------------------------------------------------------- throws */
/* Throw scripts: keyframes of victim offset relative to the thrower (x fwd, y up), victim tumble rotation (deg),
   thrower anim id; `hit` frame deals damage, `end` releases with knockdown. */
const THROW_SCRIPTS = {
  toss: { len: 40, hit: 30, keys: [[0, 0.55, 0, 0], [10, 0.35, 0.5, -60], [20, -0.1, 1.1, -180], [30, -0.75, 0.15, -260], [40, -0.85, 0, -270]], atk: ['throwGrab', 'throwToss'], swap: true, dmg: 120 },
  forward: { len: 34, hit: 26, keys: [[0, 0.55, 0, 0], [8, 0.5, 0.25, -20], [18, 0.75, 0.9, -120], [26, 1.25, 0.2, -240], [34, 1.4, 0, -270]], atk: ['throwGrab', 'straight'], dmg: 120 },
  back: { len: 38, hit: 30, keys: [[0, 0.55, 0, 0], [10, 0.3, 0.4, -40], [22, -0.3, 1.0, -170], [30, -0.85, 0.2, -260], [38, -1.0, 0, -270]], atk: ['throwGrab', 'throwToss'], swap: true, dmg: 120 },
  suplex: { len: 46, hit: 34, keys: [[0, 0.5, 0, 0], [12, 0.3, 0.6, 0], [24, -0.1, 1.2, -150], [34, -0.55, 0.15, -250], [46, -0.7, 0, -270]], atk: ['throwGrab', 'throwSlam'], swap: true, dmg: 190, shake: 10 },
  piledriver: { len: 70, hit: 56, keys: [[0, 0.5, 0, 0], [16, 0.25, 0.9, -180], [36, 0.25, 2.4, -180], [56, 0.3, 0.4, -180], [70, 0.6, 0, -270]], atk: ['throwGrab', 'throwSlam'], jump: true, dmg: 230, shake: 16 },
  none: { len: 2, hit: 1, keys: [[0, 0.5, 0, 0], [2, 0.5, 0, 0]], atk: ['throwGrab', 'throwGrab'], dmg: 0 },
  ddt: { len: 46, hit: 32, keys: [[0, 0.5, 0, 0], [12, 0.42, 0.45, -70], [24, 0.38, 1.0, -165], [32, 0.45, 0.08, -180], [46, 0.8, 0, -270]], atk: ['throwGrab', 'throwSlam'], dmg: 180, shake: 10 },
  powerbomb: { len: 60, hit: 44, keys: [[0, 0.5, 0, 0], [14, 0.3, 1.1, -110], [30, 0.32, 2.0, -170], [44, 0.62, 0.12, -255], [60, 0.78, 0, -270]], atk: ['throwGrab', 'throwSlam'], dmg: 220, shake: 14 },
};
