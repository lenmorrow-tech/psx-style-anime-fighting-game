/* =============================================================================
   15b_online.js : online versus over the page's `room` capability.

   Everyone with the game's claude.ai page open shares one lobby room. Hosting
   a match opens a named room 'ck-<code>'; the guest joins it by code or from
   the open-match list. Everything travels in presence (the one channel every
   viewer may send on): the handshake, fighter picks, the match settings, a
   ping, and each player's last 64 frames of input.

   Netcode: delay-based lockstep. Both machines run the same deterministic
   battle; frame N runs only once both players' inputs for frame N are known.
   Local input is scheduled DELAY frames ahead, which hides the round trip.
   Every 120 frames both sides publish a fingerprint of the battle to catch a
   desync.
   ========================================================================== */
const NET_VER = 1;
const NET_HISTORY = 64;
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
/** what other people send is untrusted: plain short text only */
const netText = (v, n = 12) => typeof v === 'string' ? v.replace(/[^A-Za-z0-9 ._-]/g, '').slice(0, n).toUpperCase() : '';
const netCode = v => typeof v === 'string' && /^[A-Z0-9]{4}$/.test(v) ? v : null;
const ckOf = p => (p && p.presence && typeof p.presence.ck === 'object' && p.presence.ck) || {};

/* ---------------------------------------------------------------- input codes: 9 directions x 7 buttons in two base-36 characters */
function encodeInput(s) {
  let bits = 0;
  BUTTONS.forEach((b, i) => { if (s.btn[b]) bits |= 1 << i; });
  return (s.x + 1) * 3 + (s.y + 1) + 9 * bits;
}
const encCode = c => (c < 36 ? '0' : '') + c.toString(36);
function decCode(str) { const c = parseInt(str, 36); return c >= 0 && c < 9 * 128 ? c : 0; }

/* ---------------------------------------------------------------- a stand-in room for local testing (two tabs, ?nettest[&lag=ms]) */
const LocalRoom = {
  make(name) {
    const ch = new BroadcastChannel('ck-room-' + name), me = Math.random().toString(36).slice(2, 12);
    const lag = +(new URLSearchParams(location.search).get('lag') || 0);
    let pres = {}, snap = Object.freeze([]), sendT = null, lastAt = 0, alive = true, leaving = false;
    const others = new Map(), gone = new Set();
    const rebuild = () => {
      const arr = [Object.freeze({ peer: me, by: null, isMe: true, sameTab: true, kind: 'viewer', guest: false, presence: Object.freeze(Object.assign({}, pres)), updatedAt: Date.now() })];
      for (const [peer, o] of others) arr.push(o.obj);
      snap = Object.freeze(arr);
    };
    const post = msg => {   // in order, after the simulated network delay
      if (!alive) return;
      if (!lag) { ch.postMessage(msg); return; }
      const now = performance.now(), at = Math.max(lastAt, now + lag + Math.random() * lag * 0.3); lastAt = at;
      setTimeout(() => { if (alive) ch.postMessage(msg); }, at - now);
    };
    const flush = () => { sendT = null; if (!leaving) post({ t: 'p', peer: me, p: JSON.stringify(pres) }); };
    ch.onmessage = e => {
      const m = e.data; if (!m || m.peer === me || gone.has(m.peer)) return;
      if (m.t === 'p') { const o = others.get(m.peer) || {}; o.seen = Date.now(); o.obj = Object.freeze({ peer: m.peer, by: null, isMe: false, sameTab: false, kind: 'viewer', guest: false, presence: Object.freeze(JSON.parse(m.p)), updatedAt: Date.now() }); others.set(m.peer, o); rebuild(); }
      else if (m.t === 'hello') flush();
      else if (m.t === 'hb') { const o = others.get(m.peer); if (o) o.seen = Date.now(); else post({ t: 'hello', peer: me }); }
      else if (m.t === 'bye') { gone.add(m.peer); others.delete(m.peer); rebuild(); }
    };
    const hb = setInterval(() => {
      post({ t: 'hb', peer: me });
      let ch2 = false; for (const [p, o] of others) if (Date.now() - o.seen > 3500) { others.delete(p); ch2 = true; }
      if (ch2) rebuild();
    }, 1000);
    post({ t: 'hello', peer: me }); rebuild();
    const room = {
      name,
      presence(patch) {
        for (const k in patch) { if (patch[k] === null) delete pres[k]; else pres[k] = patch[k]; }
        rebuild(); if (!sendT && !leaving) sendT = setTimeout(flush, 33);
        return Promise.resolve();
      },
      peers() { return snap; },
      onPeers() { return () => {}; },
      connected() { return true; },
      join(n) { return Promise.resolve(LocalRoom.make(n)); },
      leave() { if (leaving) return Promise.resolve(); leaving = true; clearTimeout(sendT); clearInterval(hb); post({ t: 'bye', peer: me }); setTimeout(() => { alive = false; ch.close(); }, Math.max(0, lastAt - performance.now()) + 100); return Promise.resolve(); },
    };
    return room;
  },
};

/* ---------------------------------------------------------------- the lobby connection */
const Net = {
  state: 'off', lobby: null, lobbyPres: null,
  init() {
    if (this.state !== 'off') return;
    this.state = 'connecting'; this.t0 = performance.now();
    let get = null;
    try {
      if (/[?&]nettest/.test(location.search) && typeof BroadcastChannel !== 'undefined') get = Promise.resolve(LocalRoom.make('lobby'));
      else if (window.claude && typeof window.claude.use === 'function') get = window.claude.use('room');
    } catch (e) { get = null; }
    if (!get) { this.state = 'unavailable'; return; }
    Promise.resolve(get).then(r => {
      if (!r || typeof r.presence !== 'function') { this.state = 'unavailable'; return; }
      this.lobby = r; this.state = 'ready';
    }, () => { this.state = 'unavailable'; });
  },
  tag() {
    let t = netText(Store.get('netTag', ''), 10);
    if (!t) { t = 'KING-' + (100 + ((Math.random() * 900) | 0)); Store.set('netTag', t); }
    return t;
  },
  setTag(t) { t = netText(t, 10); if (t) { Store.set('netTag', t); this.setLobby({}); } },
  setLobby(o) {
    if (!this.lobby) return;
    this.lobbyPres = Object.assign({ v: NET_VER, st: 'idle' }, this.lobbyPres || {}, o, { tag: this.tag() });
    for (const k in this.lobbyPres) if (this.lobbyPres[k] === null) delete this.lobbyPres[k];
    this.lobby.presence({ ck: this.lobbyPres }).catch(() => {});
  },
  /** players in the lobby (any tab but this one) and the open matches among them */
  players() { return this.lobby ? this.lobby.peers().filter(p => !p.sameTab && ckOf(p).v === NET_VER && ckOf(p).st !== 'away') : []; },
  openMatches() { return this.players().filter(p => ckOf(p).st === 'host' && netCode(ckOf(p).code)).map(p => ({ code: ckOf(p).code, tag: netText(ckOf(p).tag) || 'PLAYER', fighter: ROSTER_BY_ID[ckOf(p).f] ? ckOf(p).f : null })); },
  async open(code) {
    if (!this.lobby || typeof this.lobby.join !== 'function') throw new Error('rooms are not offered here');
    return this.lobby.join('ck-' + code.toLowerCase());
  },
};

/* closing the page says goodbye at once, so the other player is not left waiting on a timeout */
addEventListener('pagehide', () => { if (Net.match) Net.match.leave(); });

/* ---------------------------------------------------------------- one match between two people (lives across scenes) */
class NetMatch {
  constructor(room, role, code) {
    this.room = room; this.role = role; this.host = role === 'host'; this.code = code;
    this.pres = {}; this.op = null; this.oppPeer = null; this.lastOppAt = 0; this.rtt = 0; this.pingT = 0;
    this.left = false; this.full = false; this.lastN = 0; Net.match = this;
    this.set({ ck: { v: NET_VER, tag: Net.tag(), role } });
  }
  set(patch) {
    for (const k in patch) { if (patch[k] === null) delete this.pres[k]; else this.pres[k] = patch[k]; }
    if (this.closed) return;
    try { this.room.presence(patch).catch(() => {}); } catch (e) { /* dropped: presence re-sends the whole object next time */ }
  }
  oppTag() { return netText(this.op && this.op.ck && this.op.ck.tag) || (this.host ? 'GUEST' : 'HOST'); }
  poll() {
    if (this.closed) return;
    const now = performance.now(), peers = this.room.peers(), mine = peers.find(p => p.sameTab);
    if (mine) this.myPeer = mine.peer;
    let o = null;
    if (this.host) {   // keep the guest we took; otherwise take the first one to arrive
      o = this.oppPeer ? peers.find(p => p.peer === this.oppPeer) : peers.find(p => !p.sameTab && ckOf(p).role === 'guest' && ckOf(p).v === NET_VER);
      if (o && this.oppPeer !== o.peer) { this.oppPeer = o.peer; this.set({ ck: Object.assign({}, this.pres.ck, { opp: o.peer }) }); }
    } else {
      o = peers.find(p => !p.sameTab && ckOf(p).role === 'host');
      if (o) {
        const taken = ckOf(o).opp;
        if (taken && this.myPeer && taken !== this.myPeer) { this.full = true; o = null; }
        else this.oppPeer = o.peer;
      }
    }
    if (o) { this.op = o.presence; this.lastOppAt = now; this.paired = this.host || ckOf(o).opp === this.myPeer; }
    else if (this.op && now - this.lastOppAt > 4000) this.left = true;
    // ping: echo theirs at once, send ours twice a second; the round trip is the time for ours to come back
    const pg = this.op && this.op.pg;
    if (pg && typeof pg.t === 'number' && pg.t !== this.echoed) { this.echoed = pg.t; this.set({ pg: { t: this.myPing || 0, e: pg.t } }); }
    if (now - this.pingT > 500) { this.pingT = now; this.myPing = Math.round(now); this.set({ pg: { t: this.myPing, e: this.echoed || 0 } }); }
    if (pg && typeof pg.e === 'number' && pg.e && pg.e !== this.lastEcho) {
      this.lastEcho = pg.e; const r = now - pg.e;
      if (r > 0 && r < 5000) { this.rtt = this.rtt ? this.rtt * 0.7 + r * 0.3 : r; (this.rtts = this.rtts || []).push(r); if (this.rtts.length > 10) this.rtts.shift(); }
    }
  }
  /** frames of input delay: half a typical round trip plus presence batching. A low-ish sample stands for the
   *  network; the high ones are mostly frame hitches (a fighter model being built), which lockstep rides out. */
  delayFrames() {
    const a = (this.rtts || []).slice().sort((x, y) => x - y), rtt = a.length ? a[Math.floor((a.length - 1) * 0.3)] : 160;
    return clamp(Math.ceil((rtt / 2 + 40) / (1000 / 60)), 3, 12);
  }
  leave() {
    if (this.closed) return; this.closed = true; if (Net.match === this) Net.match = null;
    try { if (this.room.leave) this.room.leave().catch(() => {}); } catch (e) { /* already gone */ }
    Net.setLobby({ st: 'idle', code: null, f: null });
  }
  /** the host's match settings, as the guest reads them (validated) */
  remoteCfg() {
    const c = this.op && this.op.cfg;
    if (!c || !Number.isInteger(c.n) || !STAGES[c.stage] || !Number.isInteger(c.seed)) return null;
    const side = p => p && ROSTER_BY_ID[p.id] ? { def: ROSTER_BY_ID[p.id], costume: clamp(p.c | 0, 0, ROSTER_BY_ID[p.id].costumes.length - 1), palette: clamp(p.p | 0, 0, ROSTER_BY_ID[p.id].palettes.length - 1), modern: !!p.m, cpu: false } : null;
    const p1 = side(c.p1), p2 = side(c.p2);
    if (!p1 || !p2) return null;
    return { n: c.n, stage: c.stage, seed: c.seed >>> 0, rounds: clamp(c.rounds | 0, 1, 3), timer: clamp(c.timer | 0, 0, 99), delay: clamp(c.delay | 0, 2, 14), p1, p2 };
  }
  /** host: publish the settings for match n */
  postCfg(n, p1, p2, stage) {
    const pack = s => ({ id: s.def.id, c: s.costume, p: s.palette, m: !!s.modern });
    const c = { n, stage, seed: (Math.random() * 2147483647) | 0, rounds: Options.roundsToWin, timer: Options.timer, delay: this.delayFrames(), p1: pack(p1), p2: pack(p2) };
    this.set({ cfg: c });
    return { n, stage, seed: c.seed, rounds: c.rounds, timer: c.timer, delay: c.delay, p1: Object.assign({ cpu: false }, p1), p2: Object.assign({ cpu: false }, p2) };
  }
  /** both machines: build the battle config and go to the VS screen */
  start(c) {
    this.lastN = c.n; this.lastCfg = c;
    const cfg = { mode: 'online', online: true, stage: c.stage, seed: c.seed, rounds: c.rounds, timer: c.timer, n: c.n, delay: c.delay, p1: c.p1, p2: c.p2, music: STAGES[c.stage].music };
    const names = this.host ? [Net.tag(), this.oppTag()] : [this.oppTag(), Net.tag()];
    Game.go(new VSScene(cfg, { label: 'ONLINE • ' + names[0] + ' VS ' + names[1], next: () => new OnlineBattleScene(this, cfg) }));
  }
}

/* ---------------------------------------------------------------- lockstep inputs */
class NetInput {
  constructor(m, n, delay, localSlot) {
    this.m = m; this.n = n; this.D = delay; this.local = localSlot;
    this.inp = [[], []]; this.tick = 0; this.sent = delay - 1; this.remoteMax = delay - 1;
    for (let t = 0; t < delay; t++) { this.inp[0][t] = 0; this.inp[1][t] = 0; }   // both start with D frames of nothing
  }
  /** schedule this machine's input D frames ahead (once per simulated frame) */
  sampleLocal(neutral) {
    const t = this.tick + this.D, L = this.inp[this.local];
    if (L[t] != null) return;
    L[t] = neutral ? 0 : encodeInput(sampleDevice(0, { merged: true })); this.sent = t;
    const s = Math.max(0, t - NET_HISTORY + 1); let d = '';
    for (let k = s; k <= t; k++) d += encCode(L[k] || 0);
    this.m.set({ in: { n: this.n, s, d } });
  }
  receive() {
    const x = this.m.op && this.m.op.in;
    if (!x || x === this.lastIn) return; this.lastIn = x;
    if (x.n !== this.n || !Number.isInteger(x.s) || x.s < 0 || typeof x.d !== 'string' || x.d.length > NET_HISTORY * 2 + 2) return;
    const R = this.inp[1 - this.local];
    for (let k = 0; k * 2 + 1 < x.d.length; k++) { const t = x.s + k; if (R[t] == null) R[t] = decCode(x.d.substr(k * 2, 2)); }
    this.remoteMax = Math.max(this.remoteMax, x.s + (x.d.length >> 1) - 1);
  }
  ready() { return this.inp[0][this.tick] != null && this.inp[1][this.tick] != null; }
}
/** replays one player's input stream into the fighter, frame by frame (same edges on both machines) */
class NetController {
  constructor(io, slot) { this.io = io; this.slot = slot; this.prev = 0; }
  sample() {
    const code = this.io.inp[this.slot][this.io.tick] || 0, bits = Math.floor(code / 9), dir = code % 9;
    const f = new InputFrame(); f.x = Math.floor(dir / 3) - 1; f.y = dir % 3 - 1;
    BUTTONS.forEach((b, i) => { const h = !!((bits >> i) & 1), p = !!((this.prev >> i) & 1); f.held[b] = h; f.press[b] = h && !p; f.release[b] = !h && p; });
    this.prev = bits;
    return f;
  }
}

/* ---------------------------------------------------------------- battle */
class OnlineBattleScene {
  constructor(m, cfg) { this.m = m; this.cfg = Object.assign({}, cfg); this.stall = 0; this.menu = false; this.msel = 0; this.hashes = {}; }
  enter() {
    R.bgCtx.clearRect(0, 0, UI_W, UI_H);
    this.cfg.onEnd = res => { this.done = res; };
    this.cfg.hudExtra = ctx => this.overlay(ctx);
    this.B = new Battle(this.cfg);
    this.io = new NetInput(this.m, this.cfg.n, this.cfg.delay, this.m.host ? 0 : 1);
    this.B.fighters.forEach((f, i) => { f.controller = new NetController(this.io, i); });
    this.m.set({ at: { s: 'fight', n: this.cfg.n } });
  }
  exit() { if (this.B) this.B.dispose(); }
  update(ev) {
    const m = this.m, B = this.B;
    m.poll(); this.io.receive();
    if (m.left && !B.result) { Game.go(new OnlineNoticeScene('YOUR OPPONENT LEFT THE MATCH', m)); return; }
    // START: leave menu (the fight keeps running underneath; your fighter stands still while it is open)
    if (ev.any.start) { this.menu = !this.menu; this.msel = 0; SFX.play(this.menu ? 'select' : 'cancel'); }
    else if (this.menu) {
      if (ev.any.up || ev.any.down) { this.msel = 1 - this.msel; SFX.play('move'); }
      if (ev.any.cancel) { this.menu = false; SFX.play('cancel'); }
      else if (ev.any.confirm) { if (this.msel === 1) { SFX.play('cancel'); m.leave(); Game.go(new OnlineScene()); return; } this.menu = false; }
    }
    const free = B.phase === 'matchEnd' || !!B.result;   // the result is settled: no need to wait any more
    let steps = 0;
    while (steps < 2 && !this.done) {
      this.io.sampleLocal(this.menu);
      if (!free && !this.io.ready()) break;
      B.update(); this.io.tick++; steps++;
      if (this.io.tick % 120 === 0) { const h = B.stateHash(); this.hashes[this.io.tick] = h; m.set({ h: [this.io.tick, h] }); }
      if (free || this.io.remoteMax <= this.io.tick + this.io.D + 2) break;   // run a second frame only to catch up
    }
    this.stall = steps ? 0 : this.stall + 1;
    const h = m.op && m.op.h;
    if (Array.isArray(h) && h !== this.lastH) { this.lastH = h; const mine = this.hashes[h[0]]; if (mine != null && mine !== (h[1] >>> 0)) this.desync = true; }
    if (this.done) { const res = this.done; this.done = null; Game.go(new OnlineResultScene(m, this.cfg, res)); }
  }
  overlay(ctx) {
    const m = this.m, ms = Math.round(m.rtt || 0);
    inkText(ctx, 'ONLINE  •  PING ' + (ms ? ms + 'ms' : '--') + '  •  DELAY ' + this.cfg.delay, UI_W / 2, UI_H - 8, 7, ms > 250 ? '#ff9a5a' : '#9ff0ff', 'center', { lw: 2, italic: false });
    if (this.desync) inkText(ctx, 'OUT OF SYNC', UI_W / 2, UI_H - 20, 8, '#ff5a5a', 'center', { lw: 2 });
    if (this.stall > 20) {
      UI.plate(ctx, UI_W / 2 - 110, 128, 220, 30, 'rgba(11,7,16,0.88)', { slant: 8 });
      inkText(ctx, 'WAITING FOR ' + m.oppTag() + '...', UI_W / 2, 143, 11, '#ffd23a', 'center', { lw: 3 });
      if (this.stall > 600 && !this.menu) inkText(ctx, 'START: leave the match', UI_W / 2, 166, 8, '#c0c0d0', 'center', { lw: 2, italic: false });
    }
    if (this.menu) {
      UI.plate(ctx, UI_W / 2 - 90, 140, 180, 82, 'rgba(11,7,16,0.94)', { slant: 8 });
      inkText(ctx, 'THE FIGHT IS STILL ON', UI_W / 2, 154, 8, '#9a9ab0', 'center', { lw: 2, italic: false });
      ['KEEP FIGHTING', 'LEAVE MATCH'].forEach((t, i) => {
        const on = i === this.msel;
        UI.plate(ctx, UI_W / 2 - 70, 166 + i * 26, 140, 20, on ? '#ff3fa4' : '#2a2238', { slant: 6 });
        inkText(ctx, t, UI_W / 2, 176 + i * 26, 11, '#ffffff', 'center', { lw: 2 });
      });
    }
  }
  render(time) { this.B.render(time); }
}

/* ---------------------------------------------------------------- after the match: rematch, change fighters or leave */
class OnlineResultScene {
  constructor(m, cfg, res) { this.m = m; this.cfg = cfg; this.res = res; this.sel = 0; this.t = 0; this.want = null; }
  enter() { Music.play('select'); this.m.set({ post: { n: this.cfg.n, want: null }, at: { s: 'result', n: this.cfg.n } }); }
  oppWant() { const p = this.m.op && this.m.op.post; return p && p.n === this.cfg.n && ['rematch', 'select', 'leave'].includes(p.want) ? p.want : null; }
  update(ev) {
    this.t++;
    const m = this.m; m.poll();
    const ow = this.oppWant();
    if (m.left || ow === 'leave') { Game.go(new OnlineNoticeScene('YOUR OPPONENT LEFT THE MATCH', m)); return; }
    if (!this.want) {
      const r = UI.list(ev, 3, this.sel, i => [220, 214 + i * 28, 200, 22]);
      this.sel = r.sel;
      if (r.act) {
        SFX.play('confirm');
        this.want = ['rematch', 'select', 'leave'][this.sel];
        m.set({ post: { n: this.cfg.n, want: this.want } });
        if (this.want === 'leave') { m.leave(); Game.go(new OnlineScene()); return; }
      }
    } else if (ev.any.cancel && this.want === 'rematch') { this.want = null; m.set({ post: { n: this.cfg.n, want: null } }); SFX.play('cancel'); }
    if (this.want === 'select' || ow === 'select') { Game.go(new SelectScene('online', { net: m, n: this.cfg.n + 1 })); return; }
    if (this.want === 'rematch' && ow === 'rematch') {
      const n = this.cfg.n + 1;
      if (m.host) { m.start(m.postCfg(n, this.cfg.p1, this.cfg.p2, this.cfg.stage)); return; }
      const c = m.remoteCfg(); if (c && c.n === n) { m.start(c); return; }
    }
  }
  render(time) {
    const ctx = R.fgCtx; ctx.clearRect(0, 0, UI_W, UI_H);
    drawWallBG(R.bgCtx, this.t / 60, 'rgba(10,6,16,0.55)');
    const w = this.res.winner, mine = this.m.host ? 0 : 1;
    if (w >= 0) {
      const p = w === 1 ? this.cfg.p2 : this.cfg.p1, d = p.def;
      ctx.drawImage(getPortrait(d.id + ':' + p.costume + ':' + p.palette, fighterLook(d, p.costume, p.palette), 160, 'win', 0, d.color), 30, 30);
      drawGraffiti(ctx, w === mine ? 'YOU WIN' : 'YOU LOSE', 410, 62, 40, { fill: ['#ffffff', w === mine ? '#7cff4a' : '#ff3a3a'], drips: true });
      inkText(ctx, d.name + ' • ' + (w === mine ? Net.tag() : this.m.oppTag()), 410, 100, 12, d.color, 'center', { lw: 3 });
    } else drawGraffiti(ctx, 'DRAW', 410, 70, 40, {});
    const st = this.res.stats;
    inkText(ctx, 'HITS ' + st.hits[0] + ' - ' + st.hits[1] + '   PARRIES ' + st.parries[0] + ' - ' + st.parries[1] + '   BEST COMBO ' + st.maxCombo[0] + ' - ' + st.maxCombo[1], 410, 130, 9, '#d0d0e0', 'center', { lw: 2, italic: false });
    const ow = this.oppWant(), labels = ['REMATCH', 'CHANGE FIGHTERS', 'LEAVE'];
    labels.forEach((t, i) => {
      const on = i === this.sel && !this.want, chosen = this.want && ['rematch', 'select', 'leave'][i] === this.want;
      UI.plate(ctx, 220, 214 + i * 28, 200, 22, chosen ? '#7cff4a' : on ? '#ff3fa4' : 'rgba(30,24,44,0.92)', { slant: 8 });
      inkText(ctx, t, 320, 225 + i * 28, 13, chosen ? '#0b0710' : '#ffffff', 'center', { lw: chosen ? 0 : 3 });
    });
    const tag = this.m.oppTag();
    const line = this.want === 'rematch' ? (ow === 'rematch' ? 'STARTING...' : 'WAITING FOR ' + tag + '  (CANCEL to change your mind)') : ow === 'rematch' ? tag + ' WANTS A REMATCH' : '';
    if (line) inkText(ctx, line, 320, 190, 10, '#ffd23a', 'center', { lw: 2 });
    R.frame(null, null, time);
  }
}

/* ---------------------------------------------------------------- a message, then back to the online menu */
class OnlineNoticeScene {
  constructor(text, m) { this.text = text; this.t = 0; if (m) m.leave(); }
  enter() { SFX.play('cancel'); }
  update(ev) { this.t++; if (this.t > 30 && (ev.any.confirm || ev.any.cancel || ev.mouse.click) || this.t > 360) Game.go(new OnlineScene()); }
  render(time) {
    const ctx = R.fgCtx; ctx.clearRect(0, 0, UI_W, UI_H);
    drawWallBG(R.bgCtx, this.t / 60, 'rgba(10,6,16,0.7)');
    drawGraffiti(ctx, 'ONLINE', UI_W / 2, 120, 34, { fill: ['#ffffff', '#5affff'], drips: true });
    inkText(ctx, this.text, UI_W / 2, 180, 13, '#ffd23a', 'center', { lw: 3 });
    inkText(ctx, 'CONFIRM to continue', UI_W / 2, 220, 9, '#c0c0d0', 'center', { lw: 2, italic: false });
    R.frame(null, null, time);
  }
}

/* ---------------------------------------------------------------- the online menu: host, join by code or from the list, name */
const ONLINE_ITEMS = ['QUICK MATCH', 'HOST A MATCH', 'JOIN WITH CODE', 'NAME', 'BACK'];
class OnlineScene {
  constructor() { this.t = 0; this.sel = 0; this.mode = 'menu'; this.text = ''; this.msg = ''; this.m = null; }
  enter() { Music.play('select'); Net.init(); }
  toMenu() { Net.setLobby({ st: 'away', code: null }); Game.go(new MainMenuScene(MAIN_ITEMS.findIndex(it => it.id === 'online'))); }
  exit() { if (this.m && this.mode !== 'paired') this.m.leave(); }
  async host() {
    this.mode = 'opening'; this.msg = '';
    const code = Array.from({ length: 4 }, () => CODE_CHARS[(Math.random() * CODE_CHARS.length) | 0]).join('');
    try {
      const room = await Net.open(code);
      if (this.mode !== 'opening') { room.leave && room.leave(); return; }
      this.m = new NetMatch(room, 'host', code); this.mode = 'hosting'; this.t0 = this.t;
      Net.setLobby({ st: 'host', code });
    } catch (e) { this.mode = 'error'; this.msg = 'COULD NOT OPEN A MATCH ROOM'; }
  }
  async join(code) {
    this.mode = 'joining'; this.msg = ''; this.t0 = this.t; this.joinCode = code;
    try {
      const room = await Net.open(code);
      if (this.mode !== 'joining') { room.leave && room.leave(); return; }
      this.m = new NetMatch(room, 'guest', code);
    } catch (e) { this.mode = 'error'; this.msg = 'COULD NOT JOIN THAT MATCH'; }
  }
  cancelWait() { if (this.m) { this.m.leave(); this.m = null; } this.mode = 'menu'; Net.setLobby({ st: 'idle', code: null }); SFX.play('cancel'); }
  listRects() { return Net.openMatches().slice(0, 6).map((o, i) => ({ o, r: [356, 112 + i * 26, 250, 22] })); }
  update(ev) {
    this.t++;
    const e = ev.any, m = ev.mouse;
    if (Net.state === 'ready' && !this.announced) { this.announced = true; Net.setLobby({ st: 'idle', code: null }); }
    if (this.mode === 'name' || this.mode === 'code') {   // typing
      for (const k of Keys.typed) {
        if (k === 'Backspace') this.text = this.text.slice(0, -1);
        else if (this.mode === 'code' ? /^[A-Za-z0-9]$/.test(k) : /^[A-Za-z0-9 ._-]$/.test(k)) this.text = (this.text + k.toUpperCase()).slice(0, this.mode === 'code' ? 4 : 10);
      }
      if (Keys.hit.has('Enter') || Keys.hit.has('NumpadEnter')) {
        if (this.mode === 'name') { Net.setTag(this.text); this.mode = 'menu'; SFX.play('confirm'); }
        else if (netCode(this.text)) { SFX.play('confirm'); this.join(this.text); }
        else SFX.play('cancel');
      } else if (Keys.hit.has('Escape')) { this.mode = 'menu'; SFX.play('cancel'); }
      return;
    }
    if (this.mode === 'hosting' || this.mode === 'joining') {
      const M = this.m;
      if (M) {
        M.poll();
        if (M.full) { this.cancelWait(); this.mode = 'error'; this.msg = 'THAT MATCH IS ALREADY FULL'; return; }
        if (M.op && M.paired && (this.mode === 'hosting' ? ckOf({ presence: M.op }).role === 'guest' : true)) {
          this.mode = 'paired'; SFX.play('confirm'); Announcer.say('Challenger found', { pitch: 0.6 });
          Net.setLobby({ st: 'busy', code: null });
          Game.go(new SelectScene('online', { net: M, n: 1 }));
          return;
        }
      }
      if (this.mode === 'joining' && this.t - this.t0 > 600) { this.cancelWait(); this.mode = 'error'; this.msg = 'NO OPEN MATCH WITH CODE ' + this.joinCode; return; }
      if (e.cancel || (m.click && UI.hit(m, 250, 300, 140, 24))) this.cancelWait();
      return;
    }
    if (this.mode === 'error' || this.mode === 'opening') {
      if (this.mode === 'error' && (e.confirm || e.cancel || m.click)) { this.mode = 'menu'; SFX.play('cancel'); }
      return;
    }
    // menu
    const r = UI.list(ev, ONLINE_ITEMS.length, this.sel, i => [40, 96 + i * 30, 230, 24]);
    this.sel = r.sel;
    if (r.back || (UI.backButton(R.fgCtx, ev) && m.click)) { SFX.play('cancel'); this.toMenu(); return; }
    const ready = Net.state === 'ready';
    for (const { o, r: rr } of this.listRects()) if (ready && m.click && UI.hit(m, ...rr)) { SFX.play('confirm'); this.join(o.code); return; }
    if (r.act) {
      const id = ONLINE_ITEMS[this.sel];
      if (id === 'BACK') { SFX.play('cancel'); this.toMenu(); return; }
      if (id === 'NAME') { this.mode = 'name'; this.text = Net.tag(); SFX.play('select'); return; }
      if (!ready) { SFX.play('cancel'); return; }
      SFX.play('confirm');
      if (id === 'QUICK MATCH') { const o = Net.openMatches()[0]; if (o) this.join(o.code); else this.host(); }
      else if (id === 'HOST A MATCH') this.host();
      else if (id === 'JOIN WITH CODE') { this.mode = 'code'; this.text = ''; }
    }
  }
  render(time) {
    const ctx = R.fgCtx, t = this.t; ctx.clearRect(0, 0, UI_W, UI_H);
    drawWallBG(R.bgCtx, t / 60, 'rgba(10,6,16,0.6)');
    drawGraffiti(ctx, 'ONLINE', 140, 40, 34, { fill: ['#ffffff', '#5affff', '#1a8cff'], drips: true });
    const st = Net.state, ready = st === 'ready';
    const stTxt = st === 'ready' ? '● CONNECTED • ' + (Net.players().length + 1) + ' HERE NOW' : st === 'connecting' ? '● CONNECTING' + '...'.slice(0, 1 + ((t >> 4) % 3)) : '● OFFLINE';
    inkText(ctx, stTxt, 40, 74, 9, ready ? '#7cff4a' : st === 'connecting' ? '#ffd23a' : '#ff5a5a', 'left', { lw: 2 });
    ONLINE_ITEMS.forEach((it, i) => {
      const y = 96 + i * 30, on = i === this.sel && this.mode === 'menu', dim = !ready && i < 3;
      const x = 40 + (on ? 10 + Math.sin(t / 10) * 2 : 0);
      UI.plate(ctx, x, y, 230, 24, on ? '#ff3fa4' : 'rgba(30,24,44,0.92)', { slant: 9 });
      const label = it === 'NAME' ? 'NAME: ' + Net.tag() : it;
      inkText(ctx, label, x + 18, y + 12, on ? 15 : 13, dim ? '#6a6478' : on ? '#ffffff' : '#c8c8d8', 'left', { lw: 3 });
    });
    // right panel: open matches, or why online is not available here
    UI.plate(ctx, 340, 70, 284, 226, 'rgba(11,7,16,0.88)', { slant: 10 });
    if (ready) {
      inkText(ctx, 'OPEN MATCHES', 360, 90, 12, '#ffd23a', 'left', { lw: 3 });
      const list = this.listRects();
      if (!list.length) {
        ctx.font = '700 9px Verdana, sans-serif'; ctx.fillStyle = '#c0c0d0'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
        wrapText(ctx, 'Nobody is hosting right now. Host a match and share its 4-letter code, or wait here: open matches show up in this list.', 358, 118, 250, 12);
      }
      for (const { o, r } of list) {
        const hov = UI.hit(MenuInput.mouse, ...r);
        UI.plate(ctx, r[0], r[1], r[2], r[3], hov ? '#ff3fa4' : '#2a2238', { slant: 6 });
        inkText(ctx, o.tag, r[0] + 12, r[1] + 11, 11, '#ffffff', 'left', { lw: 2 });
        inkText(ctx, 'CODE ' + o.code + '  ▶', r[0] + r[2] - 10, r[1] + 11, 9, '#5affff', 'right', { lw: 2 });
      }
    } else {
      inkText(ctx, st === 'connecting' ? 'CONNECTING TO THE LOBBY' : 'ONLINE IS NOT AVAILABLE HERE', 360, 90, 11, '#ffd23a', 'left', { lw: 3 });
      ctx.font = '700 9px Verdana, sans-serif'; ctx.fillStyle = '#d0d0e0'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      wrapText(ctx, 'Online play runs through the game\'s claude.ai page. Open the game from its claude.ai link while signed in. Both players need access to the page: the owner shares it with you from its Share menu. People opening a public link can\'t join online matches.', 358, 116, 252, 12);
    }
    ctx.font = '700 8px Verdana, sans-serif'; ctx.fillStyle = '#9a9ab0'; ctx.textAlign = 'left';
    wrapText(ctx, 'Lockstep netcode: inputs travel through the page, so a short delay is added to match your connection. Same keys as 1P.', 40, 262, 290, 10);
    // overlays
    const box = (title, lines, cancel) => {
      ctx.fillStyle = 'rgba(8,4,12,0.75)'; ctx.fillRect(0, 0, UI_W, UI_H);
      UI.plate(ctx, 150, 110, 340, 170, 'rgba(11,7,16,0.96)', { slant: 10 });
      drawGraffiti(ctx, title, UI_W / 2, 136, 20, { fill: ['#ffffff', '#5affff'], drips: false });
      lines.forEach(([txt, size, col], i) => inkText(ctx, txt, UI_W / 2, 176 + i * 26, size, col, 'center', { lw: 3 }));
      if (cancel) { const hov = UI.hit(MenuInput.mouse, 250, 300, 140, 24); UI.plate(ctx, 250, 300, 140, 24, hov ? '#ff3fa4' : '#2a2238', { slant: 8 }); inkText(ctx, 'CANCEL', UI_W / 2, 312, 12, '#ffffff', 'center', { lw: 2 }); }
    };
    const dots = '...'.slice(0, 1 + ((t >> 4) % 3));
    if (this.mode === 'name') box('YOUR NAME', [[this.text + ((t >> 4) % 2 ? '_' : ' '), 24, '#ffd23a'], ['TYPE • ENTER TO SAVE • ESC TO CANCEL', 9, '#c0c0d0']]);
    if (this.mode === 'code') box('JOIN WITH CODE', [[(this.text + '____').slice(0, 4).split('').join(' '), 28, '#ffd23a'], ['TYPE THE 4-LETTER CODE • ENTER TO JOIN', 9, '#c0c0d0']]);
    if (this.mode === 'opening') box('HOSTING', [['OPENING A MATCH ROOM' + dots, 12, '#ffffff']]);
    if (this.mode === 'hosting') box('WAITING FOR A CHALLENGER' + dots, [['CODE  ' + this.m.code.split('').join(' '), 26, '#ffd23a'], ['Share the code, or they can pick you from the open list', 9, '#c0c0d0']], true);
    if (this.mode === 'joining') box('JOINING ' + this.joinCode, [['LOOKING FOR THE HOST' + dots, 12, '#ffffff']], true);
    if (this.mode === 'error') box('ONLINE', [[this.msg, 12, '#ff9a5a'], ['CONFIRM to go back', 9, '#c0c0d0']]);
    UI.backButton(ctx, null);
    R.frame(null, null, time);
  }
}
