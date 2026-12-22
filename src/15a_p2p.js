/* =============================================================================
   15a_p2p.js : online play for any ordinary browser (not the claude.ai page).
   Players' browsers link straight to each other with WebRTC data channels.
   Public WebTorrent trackers (WebSocket) only introduce them: each browser
   announces a hash of the room name with a few connection offers, the tracker
   passes each offer to another browser in the same room, and that browser's
   answer comes back the same way. No game server of our own.

   A P2PRoom has the same calls as the page's shared room (presence, peers,
   join, leave), so the lobby, select screen and lockstep code run unchanged.
   ?tracker=wss://host (repeatable) swaps in other trackers.
   ========================================================================== */

const P2P_TRACKERS = ['wss://tracker.webtorrent.dev', 'wss://tracker.openwebtorrent.com', 'wss://tracker.files.fm:7073/announce', 'wss://open.ftorrent.com'];
const P2P_ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }, { urls: 'stun:stun.cloudflare.com:3478' }];
const P2P_CHARS = '0123456789abcdefghijklmnopqrstuvwxyz';

function p2pId(n) {
  const a = new Uint8Array(n);
  if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(a); else for (let i = 0; i < n; i++) a[i] = (Math.random() * 256) | 0;
  return Array.from(a, b => P2P_CHARS[b % 36]).join('');
}
/** 20 characters, as trackers expect an info hash to be: four FNV-1a passes over the room name */
function p2pHash(name) {
  const s = 'concrete-kings/' + NET_VER + '/' + name; let out = '';
  for (let k = 0; k < 4; k++) {
    let h = (0x811c9dc5 ^ Math.imul(k + 1, 0x9e3779b1)) >>> 0;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
    out += ('00000' + h.toString(36)).slice(-5);
  }
  return out;
}
/** an offer or answer goes out whole (trackers can't pass later candidates), so wait for ICE gathering, but not forever */
function p2pGathered(pc, ms = 2500) {
  return new Promise(res => {
    if (pc.iceGatheringState === 'complete') { res(); return; }
    let to = 0;
    const done = () => { clearTimeout(to); pc.removeEventListener('icegatheringstatechange', chk); res(); };
    const chk = () => { if (pc.iceGatheringState === 'complete') done(); };
    pc.addEventListener('icegatheringstatechange', chk);
    to = setTimeout(done, ms);
  });
}

/* ---------------------------------------------------------------- tracker sockets, shared by every room on the page */
const P2P = {
  socks: new Map(), rooms: new Map(), lastError: '',
  supported() { return typeof RTCPeerConnection === 'function' && typeof WebSocket === 'function'; },
  trackers() {
    let q = [];
    try { q = new URLSearchParams(location.search).getAll('tracker').filter(u => /^wss?:\/\/[^\s"'<>]+$/.test(u)); } catch (e) { /* no query */ }
    return q.length ? q : P2P_TRACKERS;
  },
  connect() { for (const url of this.trackers()) if (!this.socks.has(url)) this.openSock(url); },
  openSock(url) {
    const s = { url, ws: null, open: false, tries: 0, closed: false };
    this.socks.set(url, s);
    const go = () => {
      if (s.closed) return;
      let ws;
      try { ws = new WebSocket(url); } catch (e) { return; }
      s.ws = ws;
      ws.onopen = () => { s.open = true; s.tries = 0; for (const r of this.rooms.values()) r.announce(); };
      ws.onmessage = e => {
        if (typeof e.data !== 'string' || e.data.length > 65536) return;
        let d = null; try { d = JSON.parse(e.data); } catch (x) { return; }
        if (!d || typeof d !== 'object') return;
        if (typeof d['failure reason'] === 'string') this.lastError = d['failure reason'].slice(0, 80);
        const r = typeof d.info_hash === 'string' ? this.rooms.get(d.info_hash) : null;
        if (r) r.onTracker(d, s);
      };
      ws.onclose = () => { s.open = false; s.ws = null; if (!s.closed) setTimeout(go, Math.min(30000, 1500 * 2 ** Math.min(5, s.tries++))); };
      ws.onerror = () => { /* onclose follows and retries */ };
    };
    go();
  },
  send(s, msg) {
    if (!s.open || !s.ws || s.ws.readyState !== 1) return false;
    try { s.ws.send(JSON.stringify(msg)); return true; } catch (e) { return false; }
  },
  openCount() { let n = 0; for (const s of this.socks.values()) if (s.open) n++; return n; },
  /** close the sockets once no room needs them (going back to the main menu) */
  release() {
    if (this.rooms.size) return;
    for (const s of this.socks.values()) { s.closed = true; try { if (s.ws) s.ws.close(); } catch (e) { /* closing anyway */ } }
    this.socks.clear();
  },
};

/* ---------------------------------------------------------------- a room: everyone who announces the same name, linked in a small mesh */
const P2PRoom = {
  /** max: most peers to link with (the lobby shows that many players; a match room needs two plus a spare to say "full") */
  make(name, max = 6) {
    const me = p2pId(20), hash = p2pHash(name), OFFERS = Math.min(3, max);
    const peers = new Map(), pool = new Map();
    let pres = {}, snap = Object.freeze([]), sendT = null, alive = true, seq = 0, nextAnnounce = 0, filling = false, lastKey = 0;
    const born = performance.now();

    const rebuild = () => {
      const arr = [Object.freeze({ peer: me, by: null, isMe: true, sameTab: true, kind: 'viewer', guest: false, presence: Object.freeze(Object.assign({}, pres)), updatedAt: Date.now() })];
      for (const [id, p] of peers) if (p.open) arr.push(Object.freeze({ peer: id, by: null, isMe: false, sameTab: false, kind: 'viewer', guest: false, presence: p.presence, updatedAt: p.updatedAt }));
      snap = Object.freeze(arr);
    };
    const openCount = () => { let n = 0; for (const p of peers.values()) if (p.open) n++; return n; };
    const packet = () => JSON.stringify({ t: 'p', s: ++seq, p: pres });
    const sendTo = (p, msg) => { if (p.dc && p.dc.readyState === 'open') { try { p.dc.send(msg); } catch (e) { /* the next one carries the same state */ } } };
    const flush = () => { sendT = null; if (!alive) return; const msg = packet(); for (const p of peers.values()) sendTo(p, msg); lastKey = performance.now(); };
    const drop = (id, p) => {
      if (peers.get(id) !== p) return;
      peers.delete(id); p.open = false;
      try { p.pc.close(); } catch (e) { /* gone */ }
      rebuild();
      if (alive && openCount() < max) nextAnnounce = Math.min(nextAnnounce, performance.now() + 1500);
    };
    const wire = (id, p) => {
      const st = () => { const s = p.pc.connectionState || p.pc.iceConnectionState; if (s === 'failed' || s === 'closed') drop(id, p); };
      p.pc.onconnectionstatechange = st; p.pc.oniceconnectionstatechange = st;
      const onDC = dc => {
        p.dc = dc;
        dc.onopen = () => { if (peers.get(id) !== p) return; p.open = true; p.seen = performance.now(); sendTo(p, packet()); rebuild(); };
        dc.onclose = () => drop(id, p);
        dc.onmessage = e => {
          if (typeof e.data !== 'string' || e.data.length > 16384) return;
          let m = null; try { m = JSON.parse(e.data); } catch (x) { return; }
          if (!m || typeof m !== 'object') return;
          p.seen = performance.now();
          if (m.t === 'bye') { drop(id, p); return; }
          // unordered channel: keep only news (each packet carries the whole state)
          if (m.t === 'p' && Number.isInteger(m.s) && m.s > p.seq && m.p && typeof m.p === 'object' && !Array.isArray(m.p)) {
            p.seq = m.s; p.presence = Object.freeze(m.p); p.updatedAt = Date.now(); rebuild();
          }
        };
        if (dc.readyState === 'open') dc.onopen();
      };
      if (p.dc) onDC(p.dc); else p.pc.ondatachannel = e => onDC(e.channel);
    };
    const newPeer = (pc, dc, offerId, mine) => ({ pc, dc, open: false, seq: 0, presence: Object.freeze({}), updatedAt: Date.now(), offerId, mine, at: performance.now(), seen: performance.now() });

    const makeOffer = async () => {
      const pc = new RTCPeerConnection({ iceServers: P2P_ICE });
      const dc = pc.createDataChannel('ck', { ordered: false, maxRetransmits: 0 });
      const o = { id: p2pId(20), pc, dc, at: performance.now(), sdp: '' };
      try {
        await pc.setLocalDescription(await pc.createOffer());
        await p2pGathered(pc);
        o.sdp = pc.localDescription.sdp;
        return o;
      } catch (e) { try { pc.close(); } catch (x) { /* gone */ } return null; }
    };
    /** tell every tracker we are here, with offers for anyone not linked yet */
    const announce = async () => {
      if (!alive || filling) return;
      const now = performance.now();
      for (const [id, o] of pool) if (now - o.at > 45000) { pool.delete(id); try { o.pc.close(); } catch (e) { /* gone */ } }
      const want = openCount() < max ? OFFERS : 0;
      if (pool.size < want) {
        filling = true;
        const made = await Promise.all(Array.from({ length: want - pool.size }, makeOffer));
        filling = false;
        for (const o of made) if (o) { if (alive) pool.set(o.id, o); else try { o.pc.close(); } catch (e) { /* gone */ } }
        if (!alive) return;
      }
      const offers = want ? [...pool.values()].slice(0, want).map(o => ({ offer_id: o.id, offer: { type: 'offer', sdp: o.sdp } })) : [];
      let sent = false;
      for (const s of P2P.socks.values()) sent = P2P.send(s, { action: 'announce', info_hash: hash, peer_id: me, numwant: offers.length, uploaded: 0, downloaded: 0, left: 1, offers }) || sent;
      // quick retries while looking for people, slow ones to stay listed once linked
      const lonely = openCount() === 0, young = now - born < 60000;
      nextAnnounce = now + (!sent ? 1000 : lonely ? 4000 : young ? 10000 : 30000);
    };
    const answerOffer = async (d, s) => {
      const id = d.peer_id, cur = peers.get(id);
      if (cur) {
        if (cur.offerId === d.offer_id || cur.open) return;               // the same offer through another tracker, or linked already
        const stale = performance.now() - cur.at > 12000;
        if (!cur.mine && !stale) return;                                   // already answering one of theirs
        if (cur.mine && me < id && !stale) return;                         // both offered at once: the lower id's offer wins
        drop(id, cur);
      }
      if (openCount() >= max) return;
      let pc;
      try { pc = new RTCPeerConnection({ iceServers: P2P_ICE }); } catch (e) { return; }
      const p = newPeer(pc, null, d.offer_id, false);
      peers.set(id, p); wire(id, p);
      try {
        await pc.setRemoteDescription({ type: 'offer', sdp: d.offer.sdp });
        await pc.setLocalDescription(await pc.createAnswer());
        await p2pGathered(pc);
        if (peers.get(id) !== p || !alive) return;
        P2P.send(s, { action: 'announce', info_hash: hash, peer_id: me, to_peer_id: id, offer_id: d.offer_id, answer: { type: 'answer', sdp: pc.localDescription.sdp } });
      } catch (e) { drop(id, p); }
    };
    const takeAnswer = async d => {
      const o = pool.get(d.offer_id); if (!o) return;
      const id = d.peer_id, cur = peers.get(id);
      if (cur) {
        const stale = performance.now() - cur.at > 12000;
        if (cur.open || (cur.mine && !stale)) return;
        if (!cur.mine && !(me < id) && !stale) return;                     // their offer wins: keep answering it
        drop(id, cur);
      }
      pool.delete(d.offer_id);
      const p = newPeer(o.pc, o.dc, o.id, true);
      peers.set(id, p); wire(id, p);
      try { await o.pc.setRemoteDescription({ type: 'answer', sdp: d.answer.sdp }); } catch (e) { drop(id, p); }
      nextAnnounce = Math.min(nextAnnounce, performance.now() + 500);   // top the offers back up
    };

    const tick = setInterval(() => {
      if (!alive) return;
      const now = performance.now();
      for (const [id, p] of peers) {
        if (!p.open && now - p.at > 15000) drop(id, p);                    // never linked
        else if (p.open && now - p.seen > 6000) drop(id, p);               // went quiet
      }
      if (openCount() && now - lastKey > 500) flush();                     // keyframe: lost packets heal within half a second
      if (now >= nextAnnounce) announce();
    }, 200);

    const room = {
      name, batchMs: 8,
      onTracker(d, s) {
        if (!alive || typeof d.peer_id !== 'string' || d.peer_id === me || d.peer_id.length > 64 || typeof d.offer_id !== 'string') return;
        if (d.offer && typeof d.offer.sdp === 'string' && !d.answer) answerOffer(d, s);
        else if (d.answer && typeof d.answer.sdp === 'string' && (!d.to_peer_id || d.to_peer_id === me)) takeAnswer(d);
      },
      announce() { nextAnnounce = 0; if (alive) announce(); },
      presence(patch) {
        for (const k in patch) { if (patch[k] === null) delete pres[k]; else pres[k] = patch[k]; }
        rebuild();
        if (!sendT && alive) sendT = setTimeout(flush, 0);
        return Promise.resolve();
      },
      peers() { return snap; },
      onPeers() { return () => {}; },
      connected() { return P2P.openCount() > 0; },
      join(n) { return Promise.resolve(P2PRoom.make(n, 3)); },
      leave() {
        if (!alive) return Promise.resolve();
        alive = false; clearInterval(tick); clearTimeout(sendT);
        const bye = JSON.stringify({ t: 'bye' });
        for (const p of peers.values()) sendTo(p, bye);
        for (const s of P2P.socks.values()) P2P.send(s, { action: 'announce', event: 'stopped', info_hash: hash, peer_id: me, numwant: 0, uploaded: 0, downloaded: 0, left: 0 });
        const all = [...peers.values()].map(p => p.pc).concat([...pool.values()].map(o => o.pc));
        peers.clear(); pool.clear(); rebuild();
        setTimeout(() => { for (const pc of all) try { pc.close(); } catch (e) { /* gone */ } }, 300);
        P2P.rooms.delete(hash); setTimeout(() => P2P.release(), 400);
        return Promise.resolve();
      },
    };
    P2P.rooms.set(hash, room);
    P2P.connect();
    rebuild();
    room.announce();
    return room;
  },
};
