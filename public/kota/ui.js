// "Kota Barang Hilang": layar depan, kendali, gerakan sendiri, percakapan, dan tulisan di layar.
import { CHARS, CRATES, DECOR, FOES, HP, LINES, MEMORIES, THING, THINGS, ZONES, crateSolid, goals, jump, move, near, percent, ready, zoneAt } from './world.js';

const DIRS = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
const ACTIONS = { Space: 'jump', KeyJ: 'hit', KeyK: 'skill', KeyE: 'use', KeyF: 'use', Enter: 'use', KeyQ: 'swap' };
const KINDS = Object.keys(CHARS);
const SEND_MS = 66;
const A = { air: 1, work: 2, glide: 4, beam: 8 };
const BUTTONS = ['#ffcf4a', '#ffcf4a', '#9ad8ff', '#e8604e'];
const el = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids.filter((k) => k !== null && k !== undefined));
  return node;
};
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export function createKota({ dialog, socket, send, openDialog, sound, rumble, padNames, device, isTouch }) {
  const $ = (name) => dialog.querySelector(`[data-k="${name}"]`);
  let state = null; // progres kota dan siapa saja di dalamnya
  let snap = { p: [], e: [], b: null, w: {} };
  let pick = null;
  let view = null;
  let viewMod = null;
  let faces = null;
  let me = null;
  let solids = [];
  const others = new Map();
  const foes = new Map();
  let boss = null;
  let hp = HP;
  let down = false;
  let blink = 0;
  let hold = null; // id yang sedang ditahan
  let flight = null;
  let safe = { x: 0, z: 4 };
  let sentAt = 0;
  let swingAt = -9;
  let skillAt = -9;
  let raf = 0;
  let last = 0;
  let busy = false; // menunggu jawaban server
  let offline = false;
  let talk = [];
  let zone = '';
  let resetAt = 0;
  let noteTimer = 0;
  let pins = [];
  let tags = new Map();
  const keys = new Set();
  const down2 = { jump: false, use: false, skill: false }; // tombol yang sedang ditahan
  const stick = { id: null, x0: 0, y0: 0, x: 0, y: 0 };
  let padMove = { x: 0, y: 0 };

  const now = () => performance.now() / 1000;
  const playing = () => dialog.classList.contains('playing');
  const seat = (id) => state.seats.find((s) => s.id === id);
  const shopping = () => !$('shop').hidden;

  function say(text, ms = 2600) {
    const box = playing() ? $('note') : $('status');
    box.textContent = text;
    box.hidden = !text;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => { $('note').hidden = true; renderLobby(); }, ms);
  }

  /* ---------- Masuk dan keluar ---------- */

  async function open() {
    try {
      viewMod ??= await import('./view.js');
      faces ??= viewMod.portraits();
    } catch (err) {
      console.error('Kota Barang Hilang gagal dimuat:', err);
      return false;
    }
    send('kota_look', {}, (ok, res) => {
      if (!ok) return;
      state = res.kota;
      openDialog(dialog.id);
      renderLobby();
      $('start').focus({ focusVisible: false });
    });
    return true;
  }
  function enter() {
    if (busy) return;
    busy = true;
    send('kota_enter', { char: pick ?? 'kaus' }, (ok, res) => {
      busy = false;
      if (!ok || !dialog.open) return;
      dialog.classList.add('playing');
      try { view = viewMod.createView($('canvas'), isTouch()); } catch (err) {
        console.error('WebGL tidak tersedia:', err);
        dialog.close();
        return;
      }
      document.activeElement?.blur();
      const [x, z] = ZONES.pusat.spawn;
      me = { x, y: 0, z, vx: 0, vy: 0, vz: 0, dir: Math.PI, ground: true, in: { x: 0, z: 0 }, char: res.kota.me };
      hp = HP;
      down = false;
      talk = [];
      zone = '';
      $('talk').hidden = $('shop').hidden = true;
      load(res.kota);
      last = performance.now();
      raf = requestAnimationFrame(frame);
      sound('go');
    });
  }
  function dropView() {
    cancelAnimationFrame(raf);
    view?.dispose();
    view = null;
    me = null;
    others.clear();
    foes.clear();
    boss = null;
    hold = flight = null;
    for (const p of pins) p.remove();
    pins = [];
    for (const t of tags.values()) t.remove();
    tags.clear();
    $('canvas').replaceWith($('canvas').cloneNode(false)); // konteks yang sudah dilepas tidak bisa dipakai lagi
  }
  dialog.addEventListener('close', () => {
    if (!state) return;
    state = null;
    offline = false;
    clear();
    if (view) dropView();
    dialog.classList.remove('playing');
    if (socket.connected) socket.emit('kota_leave', {});
  });
  dialog.addEventListener('cancel', (e) => {
    if (!playing()) return;
    e.preventDefault();
    if (shopping()) closeShop(); else if (talk.length) nextLine(); else leave();
  });
  function leave() {
    dialog.close(); // progres sudah tersimpan di server
  }
  function lost() {
    if (!dialog.open) return;
    offline = true;
    say('Sinyal terputus. Menyambung lagi…', 60_000);
  }
  function resume() {
    if (!dialog.open) return;
    offline = false;
    if (!playing()) { send('kota_look', {}, (ok, res) => { if (ok && state) { state = res.kota; renderLobby(); } }); return; }
    send('kota_enter', { char: me?.char ?? 'kaus' }, (ok, res) => {
      if (!ok || !me) return dialog.close();
      $('note').hidden = true;
      others.clear();
      hold = null;
      down = false;
      return load(res.kota);
    });
  }

  function load(next) {
    const before = state;
    state = next;
    if (!playing() || !me) { renderLobby(); return; }
    const mine = seat(next.me === null ? null : idOf(next));
    if (mine) me.char = mine.char;
    solids = [...CRATES.filter((c) => !next.broken.includes(c.id)).map(crateSolid), ...next.decor.map((id) => DECOR[id]?.solid).filter(Boolean)];
    if (hold && !hold.startsWith('teman:') && next.f[hold]) stopHold();
    if (before?.coins !== next.coins) { $('coins').textContent = next.coins.toLocaleString('id-ID'); $('coins').parentElement.classList.remove('bump'); void $('coins').offsetWidth; $('coins').parentElement.classList.add('bump'); }
    renderHud();
    if (shopping()) renderShop();
  }
  const idOf = (s) => s.seats.find((p) => p.char === s.me)?.id; // tokoh tidak pernah kembar
  const myId = () => idOf(state);

  socket.on('kota', (next) => { if (dialog.open && state) load(next); });
  socket.on('kota_s', (s) => { if (view && me) { snap = s; sync(); } });
  socket.on('kota_talk', (key) => {
    if (!view || !LINES[key]) return;
    talk.push(...LINES[key]);
    if (talk.length === LINES[key].length) showLine();
  });
  socket.on('kota_fx', (f) => { if (view && me) effect(f); });

  /* ---------- Kabar dari server ---------- */

  function sync() {
    const here = new Set();
    for (const [id, x, y, z, dir, a, life, out] of snap.p) {
      here.add(id);
      if (id === myId()) {
        if (life !== hp || Boolean(out) !== down) { hp = life; down = Boolean(out); if (down) stopHold(); renderHearts(); }
        continue;
      }
      const o = others.get(id);
      const to = { x, y, z, dir, a, down: Boolean(out) };
      if (!o) others.set(id, { ...to, speed: 0, to, swingAt: -9, skillAt: -9 }); else o.to = to;
    }
    for (const id of others.keys()) if (!here.has(id)) others.delete(id);
    const alive = new Set();
    for (const [id, k, x, y, z, dir, s] of snap.e) {
      alive.add(id);
      const to = { x, y, z, dir };
      const e = foes.get(id);
      if (!e) foes.set(id, { id, k, s, ...to, to }); else Object.assign(e, { k, s, to });
    }
    for (const id of foes.keys()) if (!alive.has(id)) foes.delete(id);
    if (!snap.b) boss = null;
    else {
      const [x, y, z, dir, phase, life, lit, fall, dive] = snap.b;
      boss = { ...(boss ?? { x, y, z, dir }), to: { x, y, z, dir }, phase, life, lit, fall: Boolean(fall), dive };
    }
  }
  function effect(f) {
    const mine = f.id === myId();
    if (f.k === 'hit') { view.burst(f.x, f.y, f.z, f.big ? 10 : 5, ['#fff1dc', '#ffe08a'], 4); sound(f.big ? 'big' : 'hit'); if (f.big) view.shake(0.3); } else if (f.k === 'foe') {
      view.burst(f.x, f.y + 0.6, f.z, 12, ['#8b82a3', '#c5bdd6', ...BUTTONS], 5);
      pop(f, `+${f.n}`);
      sound('ko');
    } else if (f.k === 'crate') { view.burst(f.x, 0.7, f.z, 14, [...BUTTONS, '#c9a06a', '#b9c2d0'], 5.5); pop({ ...f, y: 1 }, `+${f.n}`); sound('hit'); if (mine) view.shake(0.12); } else if (f.k === 'built') { view.burst(f.x, 1, f.z, 26, ['#ffe08a', '#fff', '#9ad8ff'], 6); sound('win'); banner('Jadi!', 1000); } else if (f.k === 'done') { view.burst(f.x, f.y + 1, f.z, 14, ['#ffe08a', '#fff'], 4); sound('score'); } else if (f.k === 'zone') { view.burst(f.x, 1.5, f.z, 40, ['#ffe08a', '#f29db0', '#9ad8ff', '#8fca7a'], 8); sound('win'); banner(`${ZONES[f.zone].name} berwarna lagi!`, 2600); } else if (f.k === 'decor') { view.burst(f.x, 2, f.z, 40, BUTTONS, 8); sound('win'); } else if (f.k === 'ouch') {
      view.burst(f.x, f.y + 1, f.z, 6, ['#ff8a7a', '#fff'], 4);
      if (mine) {
        const d = Math.hypot(me.x - f.fx, me.z - f.fz);
        if (d > 0.01) { me.vx = ((me.x - f.fx) / d) * 9; me.vz = ((me.z - f.fz) / d) * 9; me.vy = 4; me.ground = false; }
        blink = now() + 1.3;
        stopHold();
        rumble(0.6, 160);
        view.shake(0.25);
      }
      sound('big');
    } else if (f.k === 'down') { sound('out'); if (mine) say(state.seats.length > 1 ? 'Kamu pingsan. Teman bisa membangunkanmu.' : 'Kamu pingsan. Sebentar lagi bangkit.', 4000); else say(`${seat(f.id)?.name ?? 'Temanmu'} pingsan! Dekati dan tahan tombol bantu.`, 4000); } else if (f.k === 'rise' || f.k === 'help') {
      if (mine) { down = false; flight = null; if (f.k === 'rise') Object.assign(me, { x: f.x, y: f.y, z: f.z, vx: 0, vy: 0, vz: 0 }); blink = now() + 2; }
      view.burst(f.x, f.y + 1, f.z, 12, ['#8fca7a', '#fff'], 4);
      sound('free');
    } else if (f.k === 'swap') { view.burst(f.x, f.y + 1, f.z, 14, ['#fff', '#ffe08a'], 4); sound('hop'); } else if (f.k === 'swing' || f.k === 'skill') { const o = others.get(f.id); if (o) o[f.k === 'swing' ? 'swingAt' : 'skillAt'] = now(); } else if (f.k === 'slam') { view.burst(f.x, 0.3, f.z, 24, ['#fff1dc', '#c5bdd6'], 7); view.shake(0.5); sound('slam'); } else if (f.k === 'fall') { view.shake(0.4); sound('slam'); banner('Dia jatuh! Pukul!', 1400); } else if (f.k === 'rage') { sound('out'); banner('Ratu Ngengat makin marah!', 1600); } else if (f.k === 'win') { view.burst(f.x, 3, f.z, 90, ['#ffe08a', '#f29db0', '#9ad8ff', '#8fca7a'], 11); view.ring(); sound('win'); banner('Kota Barang Hilang pulih!', 3600); }
  }

  /* ---------- Yang bisa dilakukan di dekat sini ---------- */

  function target() {
    if (!me || down || flight) return null;
    let best = null;
    let dist = Infinity;
    for (const [id, o] of others) {
      const d = Math.hypot(o.x - me.x, o.z - me.z);
      if (o.to.down && d < 2.2 && d < dist) { dist = d; best = { id: `teman:${id}`, act: 'hold', label: `Bangunkan ${seat(id)?.name ?? 'teman'}` }; }
    }
    if (best) return best;
    for (const t of THINGS) {
      if (!ready(t, state.f) || !near(t, me)) continue;
      const d = Math.hypot(t.x - me.x, t.z - me.z) + (['talk', 'shop'].includes(t.act) ? 1 : 0);
      if (d < dist) { dist = d; best = t; }
    }
    return best;
  }
  function use() {
    if (talk.length) { nextLine(); return; }
    const t = target();
    if (!t || busy || offline) return;
    if (t.need && t.need !== me.char) {
      const other = state.seats.find((s) => s.char === t.need);
      if (other) say(`Ini tugasnya ${CHARS[t.need].name}. Panggil ${other.name} ke sini.`);
      else swapTo(t.need);
      return;
    }
    if (t.act === 'shop') { openShop(); return; }
    if (t.act === 'build' || t.act === 'hold') { hold = t.id; socket.emit('kota_hold', { id: t.id }); return; }
    busy = true;
    post(true); // server perlu tahu letak terakhir
    send('kota_do', { id: t.id }, (ok) => {
      busy = false;
      if (!ok || !me || t.act !== 'fly') return;
      flight = { at: now(), sec: t.sec, from: [me.x, me.y, me.z], to: t.to, swing: t.need === 'kaus' };
      me.dir = Math.atan2(t.to[0] - me.x, t.to[2] - me.z);
      sound('throw');
    });
  }
  function stopHold() {
    if (!hold) return;
    hold = null;
    socket.emit('kota_hold', {});
  }
  function swapTo(char) {
    if (busy || down || flight || offline) return;
    busy = true;
    send('kota_swap', { char }, (ok) => { busy = false; if (ok && me) { me.char = char; stopHold(); renderHud(); } });
  }
  function swapNext() {
    const taken = state.seats.filter((s) => s.id !== myId()).map((s) => s.char);
    const free = KINDS.filter((c) => !taken.includes(c));
    if (free.length < 2) { say('Semua tokoh sedang dipakai.'); return; }
    swapTo(free[(free.indexOf(me.char) + 1) % free.length]);
  }

  function press(name) {
    if (!me || offline) return;
    if (shopping()) { if (name === 'swap') closeShop(); return; }
    if (name === 'use') { use(); return; }
    if (name === 'jump' && talk.length && !boss) { nextLine(); return; }
    if (down || flight) return;
    if (name === 'jump' && !hold && jump(me)) sound('jump');
    if (name === 'swap') swapNext();
    if (name === 'hit' && !hold && now() - swingAt > 0.28) {
      swingAt = now();
      face();
      post(true);
      socket.emit('kota_hit', { s: 0 });
      sound('swing');
    }
    if (name === 'skill' && !hold && me.char !== 'senter' && now() - skillAt > 0.95) {
      skillAt = now();
      face();
      post(true);
      socket.emit('kota_hit', { s: 1 });
      sound('throw');
      if (me.char === 'apus') view.burst(me.x, me.y + 0.6, me.z, 26, ['#f29db0', '#fff0d8', '#4f9ad0'], 6);
    }
  }
  /** Bantu sedikit: hadapkan tokoh ke sasaran terdekat di depannya. */
  function face() {
    let best = null;
    let dist = 3.4;
    const all = [...foes.values(), ...(boss?.fall ? [boss] : []), ...CRATES.filter((c) => !state.broken.includes(c.id))];
    for (const e of all) {
      const d = Math.hypot(e.x - me.x, e.z - me.z) + (e.to ? 0 : 0.8);
      if (d < dist && Math.abs((e.y ?? 0) - me.y) < 2.6 && Math.abs(turn(me.dir, Math.atan2(e.x - me.x, e.z - me.z))) < 1.7) { dist = d; best = e; }
    }
    if (best) me.dir = Math.atan2(best.x - me.x, best.z - me.z);
  }

  /* ---------- Gerakan ---------- */

  const beaming = () => down2.skill && me.char === 'senter' && !down && !flight && !hold;
  function post(force) {
    const t = now();
    if (!force && (t - sentAt) * 1000 < SEND_MS) return;
    sentAt = t;
    const a = (me.ground ? 0 : A.air) | (hold ? A.work : 0) | (me.gliding ? A.glide : 0) | (beaming() ? A.beam : 0);
    socket.emit('kota_move', { x: +me.x.toFixed(2), y: +me.y.toFixed(2), z: +me.z.toFixed(2), d: +me.dir.toFixed(2), a });
  }
  function stepMe(dt) {
    const t = now();
    if (flight) {
      const k = Math.min(1, (t - flight.at) / flight.sec);
      const [a, b] = [flight.from, flight.to];
      me.x = a[0] + (b[0] - a[0]) * k;
      me.z = a[2] + (b[2] - a[2]) * k;
      me.y = a[1] + (b[1] - a[1]) * k + Math.sin(k * Math.PI) * (flight.swing ? 1.6 : 4.5);
      Object.assign(me, { vx: 0, vy: 0, vz: 0, ground: false, gliding: false });
      if (k >= 1) { flight = null; sound('hit'); view.burst(me.x, me.y + 0.2, me.z, 10, ['#fff1dc'], 3); }
      post();
      return;
    }
    const kx = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0);
    const ky = (keys.has('down') ? 1 : 0) - (keys.has('up') ? 1 : 0);
    const s = Math.max(1, Math.hypot(kx, ky));
    const still = down || hold || shopping();
    me.in = still ? { x: 0, z: 0 } : { x: kx / s || stick.x || padMove.x, z: ky / s || stick.y || padMove.y };
    me.slow = beaming() ? 0.62 : 1;
    me.glide = down2.jump && !still;
    for (let left = dt; left > 0.0001; left -= 0.017) if (move(state.f, me, Math.min(0.017, left), solids) === 'spring') sound('jump');
    if (me.ground && me.y === 0 && (me.x < 13 || me.x > 27)) safe = { x: me.x, z: me.z };
    if (me.y < -9) {
      socket.emit('kota_fall', {});
      Object.assign(me, { ...safe, y: 0.5, vx: 0, vy: 0, vz: 0 });
      sound('out');
      if (!state.f.jembatan) say('Jurangnya terlalu lebar. Perlu jembatan dari tiga kaset.');
    }
    if (hold) {
      const t2 = target();
      if (t2?.id !== hold) stopHold();
      else if (t2.x !== undefined) me.dir += turn(me.dir, Math.atan2(t2.x - me.x, t2.z - me.z)) * (1 - Math.exp(-10 * dt));
    }
    if (!offline) post();
  }

  function frame(stamp) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, Math.max(0.001, (stamp - last) / 1000));
    last = stamp;
    const canvas = $('canvas');
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    view.resize(Math.round(width), Math.round(height));
    stepMe(dt);
    const t = now();
    const since = (at, sec) => (t - at < sec ? (t - at) / sec || 0.001 : 0);
    const follow = (o, rate) => {
      const far = Math.hypot(o.to.x - o.x, o.to.z - o.z) > 6;
      const k = far ? 1 : 1 - Math.exp(-rate * dt);
      const step = Math.hypot(o.to.x - o.x, o.to.z - o.z) * k;
      o.x += (o.to.x - o.x) * k; o.y += (o.to.y - o.y) * k; o.z += (o.to.z - o.z) * k;
      o.dir += turn(o.dir, o.to.dir) * k;
      if (o.speed !== undefined) o.speed += ((far ? 0 : step / dt) - o.speed) * 0.2;
    };
    for (const o of others.values()) follow(o, 11);
    for (const e of foes.values()) follow(e, 10);
    if (boss) follow(boss, 10);
    const people = [{ id: myId(), char: me.char, x: me.x, y: me.y, z: me.z, dir: me.dir, speed: Math.hypot(me.vx, me.vz), air: !me.ground, glide: me.gliding, beam: beaming(), work: Boolean(hold), down, blink: blink > t && !down, swing: since(swingAt, 0.26), skill: since(skillAt, 0.42) }];
    for (const [id, o] of others) {
      const s = seat(id);
      if (s) people.push({ id, char: s.char, x: o.x, y: o.y, z: o.z, dir: o.dir, speed: o.speed, air: o.to.a & A.air, glide: o.to.a & A.glide, beam: o.to.a & A.beam, work: o.to.a & A.work, down: o.to.down, swing: since(o.swingAt, 0.26), skill: since(o.skillAt, 0.42) });
    }
    const here = zoneAt(me.x, me.z);
    if (here !== zone) { zone = here; if (!boss) banner(ZONES[zone].name, 1500); }
    view.draw({ f: state.f, me: myId(), people, foes: foes.values(), boss, work: snap.w ?? {}, broken: state.broken, decor: state.decor, zone }, dt);
    hud(people, width, height);
  }

  /* ---------- Tulisan di layar ---------- */

  function renderHearts() {
    $('hearts').replaceChildren(...Array.from({ length: HP }, (_, i) => el('i', { className: i < hp ? '' : 'gone', textContent: '♥' })));
    $('hearts').setAttribute('aria-label', `Nyawa ${hp} dari ${HP}`);
  }
  function renderHud() {
    const list = goals(state.f);
    $('goals').replaceChildren(el('small', { textContent: state.f.ratu ? 'Kota sudah pulih' : state.f.temu && !state.f.pasang && list.length > 1 ? 'Cari tiga jarum (urutan bebas)' : 'Tujuan' }), ...list.map((g) => el('p', { className: g.done ? 'done' : '', textContent: g.text })));
    const p = percent(state.f);
    $('percent').textContent = `Kota pulih ${p}%`;
    $('percentBar').style.width = `${p}%`;
    $('coins').textContent = state.coins.toLocaleString('id-ID');
    $('party').replaceChildren(...KINDS.map((c) => {
      const owner = state.seats.find((s) => s.char === c);
      const b = el('button', { type: 'button', className: c === me.char ? 'on' : owner ? 'busy' : '', title: `${CHARS[c].name}: ${CHARS[c].about}` }, el('img', { src: faces[c], alt: '' }), el('b', { textContent: CHARS[c].name }), el('small', { textContent: owner && c !== me.char ? owner.name : CHARS[c].about }));
      b.disabled = Boolean(owner);
      b.addEventListener('click', () => { swapTo(c); b.blur(); });
      return b;
    }));
    for (const x of pins) x.remove();
    pins = list.filter((g) => g.at && !g.done).map((g) => { const n = el('div', { className: 'k-pin' }, el('i'), el('b')); n.at = g.at; $('labels').append(n); return n; });
    renderHearts();
  }
  let hudKey = '';
  function hud(people, w, h) {
    for (const p of people) {
      if (people.length < 2) break;
      let tag = tags.get(p.id);
      if (!tag) { tag = el('span', {}); tags.set(p.id, tag); $('labels').append(tag); }
      const name = `${seat(p.id)?.name ?? ''}${p.id === myId() ? ' (kamu)' : ''}`;
      if (tag.textContent !== name) tag.textContent = name;
      tag.style.setProperty('--c', CHARS[p.char].color);
      const q = view.project(p.x, p.y + 2.35, p.z);
      tag.hidden = q.off;
      tag.style.transform = `translate(${q.x.toFixed(1)}px, ${q.y.toFixed(1)}px) translate(-50%, -100%)`;
    }
    for (const [id, tag] of tags) if (!people.some((p) => p.id === id) || people.length < 2) { tag.remove(); tags.delete(id); }
    // Penunjuk tujuan: menempel di pinggir layar kalau tujuannya jauh
    for (const pin of pins) {
      const d = Math.hypot(pin.at[0] - me.x, pin.at[1] - me.z);
      pin.hidden = d < 3.2;
      if (pin.hidden) continue;
      const q = view.project(pin.at[0], 3, pin.at[1]);
      const dx = pin.at[0] - me.x;
      const dz = pin.at[1] - me.z;
      const on = !q.off && q.x > 40 && q.x < w - 40 && q.y > 70 && q.y < h - 60;
      const k = Math.min((w / 2 - 46) / Math.max(1, Math.abs(dx)), (h / 2 - (w < h ? 190 : 90)) / Math.max(1, Math.abs(dz)));
      const x = on ? q.x : w / 2 + dx * k;
      const y = on ? q.y : h / 2 + dz * k;
      pin.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
      pin.firstChild.style.transform = `rotate(${on ? 90 : (Math.atan2(dz, dx) * 180) / Math.PI}deg)`;
      const text = `${Math.round(d)}`;
      if (pin.lastChild.textContent !== text) pin.lastChild.textContent = text;
    }
    $('boss').hidden = !boss;
    if (boss) { $('bossBar').style.width = `${Math.max(0, boss.life) * 100}%`; $('bossLit').style.width = `${boss.lit * 100}%`; $('bossText').textContent = boss.fall ? 'Pukul sekarang!' : 'Sorot dengan Senter sampai jatuh'; }

    const t = target();
    const n = padNames();
    const pad = device() === 'pad';
    const touch = isTouch() && !device();
    const lacks = t?.need && t.need !== me.char;
    const owner = lacks && state.seats.find((s) => s.char === t.need);
    const label = !t || shopping() ? '' : lacks ? (owner ? `Butuh ${CHARS[t.need].name} (${owner.name})` : `Ganti ke ${CHARS[t.need].name}`) : t.label;
    const progress = hold ? snap.w?.[hold] ?? 0 : 0;
    const key = [label, hold, touch, pad, talk.length, me.char, n.a].join('|');
    $('workBar').style.width = `${progress * 100}%`;
    if (key === hudKey) return;
    hudKey = key;
    $('prompt').hidden = !label || talk.length > 0;
    $('promptText').textContent = label;
    $('promptKey').textContent = pad ? n.y : 'E';
    $('promptKey').hidden = touch;
    $('promptHow').textContent = t && !lacks && ['build', 'hold'].includes(t.act) ? 'tahan' : '';
    $('work').hidden = !hold || hold.startsWith('teman:');
    $('touch').hidden = !touch;
    $('use').hidden = !label && !talk.length;
    $('skill').textContent = me.char === 'senter' ? 'Sinar' : 'Jurus';
    $('help').hidden = touch;
    $('help').textContent = pad ? `${n.a}: lompat    ${n.x}: pukul    ${n.b}: ${CHARS[me.char].skill.toLowerCase()}    ${n.y}: pakai    RB: ganti`
      : `WASD: jalan    Spasi: lompat${me.char === 'apus' ? ' (tahan: melayang)' : ''}    J / klik: pukul    K / klik kanan: ${CHARS[me.char].skill.toLowerCase()}    E: pakai    Q: ganti`;
    $('nextKey').textContent = touch ? 'Ketuk untuk lanjut' : `${pad ? n.y : 'E'}: lanjut`;
  }
  let bannerTimer = 0;
  function banner(text, ms) {
    $('banner').textContent = text;
    $('banner').classList.add('on');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => $('banner').classList.remove('on'), ms);
  }
  function pop(f, text) {
    const q = view.project(f.x, f.y + 1, f.z);
    const n = el('em', { textContent: text });
    n.style.left = `${q.x}px`;
    n.style.top = `${q.y}px`;
    $('labels').append(n);
    setTimeout(() => n.remove(), 800);
  }

  /* ---------- Percakapan dan toko ---------- */

  function showLine() {
    const [who, text] = talk[0];
    $('talk').hidden = false;
    $('who').textContent = who;
    $('who').hidden = !who;
    $('line').textContent = text;
    sound('tick');
  }
  function nextLine() {
    talk.shift();
    if (talk.length) showLine(); else $('talk').hidden = true;
  }
  function openShop() {
    clear();
    $('shop').hidden = false;
    renderShop();
    $('shop').querySelector('button:not(:disabled)')?.focus({ focusVisible: device() === 'pad' });
  }
  function closeShop() { $('shop').hidden = true; document.activeElement?.blur(); }
  function renderShop() {
    const focus = document.activeElement?.dataset?.decor;
    $('wallet').textContent = `Kancing kalian: ${state.coins.toLocaleString('id-ID')}`;
    $('wares').replaceChildren(...Object.entries(DECOR).map(([id, d]) => {
      const owned = state.decor.includes(id);
      const b = el('button', { type: 'button', disabled: owned || state.coins < d.cost }, el('b', { textContent: d.name }), el('small', { textContent: owned ? 'Terpasang' : `${d.cost} kancing` }));
      b.dataset.decor = id;
      b.addEventListener('click', () => send('kota_buy', { id }));
      return b;
    }));
    if (focus) ($('wares').querySelector(`[data-decor="${focus}"]:not(:disabled)`) ?? $('shopClose')).focus();
  }

  /* ---------- Layar depan ---------- */

  const picks = KINDS.map((c) => {
    const b = el('button', { type: 'button' }, el('img', { alt: '' }), el('b', { textContent: CHARS[c].name }), el('small', { textContent: CHARS[c].about }));
    b.dataset.char = c;
    b.addEventListener('click', () => { pick = c; renderLobby(); });
    return b;
  });
  $('chars').replaceChildren(...picks);
  function renderLobby() {
    if (!state || playing()) return;
    const taken = (c) => state.seats.find((s) => s.char === c);
    if (!pick || taken(pick)) pick = KINDS.find((c) => !taken(c)) ?? null;
    for (const b of picks) {
      const c = b.dataset.char;
      const img = b.firstChild;
      if (img.src !== faces[c]) img.src = faces[c];
      b.disabled = Boolean(taken(c));
      b.setAttribute('aria-pressed', pick === c);
      b.lastChild.textContent = taken(c) ? `Dipakai ${taken(c).name}` : CHARS[c].about;
    }
    const p = percent(state.f);
    const photos = THINGS.filter((t) => t.id.startsWith('kenangan') && state.f[t.id]).length;
    $('saved').textContent = p ? `Kota pulih ${p}%, ${photos} dari ${MEMORIES} foto lama, ${state.coins.toLocaleString('id-ID')} kancing.` : 'Kota ini belum pernah dikunjungi.';
    $('start').textContent = state.seats.length ? `Gabung dengan ${state.seats.map((s) => s.name).join(', ')}` : p ? 'Lanjutkan' : 'Mulai petualangan';
    $('start').disabled = !pick;
    $('reset').hidden = !(p || state.coins) || state.seats.length > 0;
    $('reset').textContent = 'Mulai dari awal';
    resetAt = 0;
    $('status').textContent = pick ? '' : 'Kotanya sedang penuh, paling banyak 4 orang.';
    $('status').hidden = !$('status').textContent;
  }
  $('start').addEventListener('click', enter);
  $('reset').addEventListener('click', () => {
    if (now() - resetAt > 5) { resetAt = now(); $('reset').textContent = 'Hapus progres kota? Tekan sekali lagi'; return; }
    send('kota_reset', {}, (ok) => { if (ok) send('kota_look', {}, (ok2, res) => { if (ok2 && state) { state = res.kota; renderLobby(); } }); });
  });
  $('exit').addEventListener('click', leave);
  $('shopClose').addEventListener('click', closeShop);
  $('talk').addEventListener('click', nextLine);

  /* ---------- Tombol, sentuhan, mouse, controller ---------- */

  function lift(name) {
    if (name in down2) down2[name] = false;
    if (name === 'use') stopHold();
  }
  function hit(name) {
    if (name in down2) down2[name] = true;
    press(name);
  }
  function clear() {
    keys.clear();
    for (const k of Object.keys(down2)) down2[k] = false;
    stopHold();
  }
  const stage = $('stage');
  stage.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, .k-talk, .k-shop')) return;
    if (e.pointerType === 'mouse') {
      if (e.button === 0) hit('hit');
      if (e.button === 2) hit('skill');
      return;
    }
    if (stick.id !== null || e.clientX > window.innerWidth * 0.55) return;
    Object.assign(stick, { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: 0, y: 0 });
    stage.setPointerCapture(e.pointerId);
    Object.assign($('stick').style, { left: `${e.clientX}px`, top: `${e.clientY}px` });
    $('stick').classList.add('on');
  });
  stage.addEventListener('pointermove', (e) => {
    if (e.pointerId !== stick.id) return;
    const dx = e.clientX - stick.x0;
    const dy = e.clientY - stick.y0;
    const d = Math.hypot(dx, dy);
    const k = d > 8 ? Math.min(1, d / 46) / d : 0;
    stick.x = dx * k;
    stick.y = dy * k;
    $('stick').firstElementChild.style.transform = `translate(${stick.x * 40}px, ${stick.y * 40}px)`;
  });
  const release = (e) => {
    if (e.pointerType === 'mouse') { if (e.button === 2) lift('skill'); return; }
    if (e.pointerId !== stick.id) return;
    Object.assign(stick, { id: null, x: 0, y: 0 });
    $('stick').classList.remove('on');
    $('stick').removeAttribute('style');
    $('stick').firstElementChild.style.transform = '';
  };
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', release);
  stage.addEventListener('contextmenu', (e) => e.preventDefault());
  for (const name of ['jump', 'hit', 'skill', 'use', 'swap']) {
    $(name).addEventListener('pointerdown', (e) => { e.preventDefault(); $(name).setPointerCapture(e.pointerId); hit(name); });
    for (const end of ['pointerup', 'pointercancel']) $(name).addEventListener(end, () => lift(name));
  }

  return {
    open, lost, resume, say,
    get isOpen() { return dialog.open; },
    get inPlay() { return playing() && !shopping(); },
    get covers() { return Boolean(view); },
    /** Hasil: true kalau tombolnya dipakai di sini. */
    key(e) {
      if (!playing() || shopping() || e.ctrlKey || e.metaKey || e.altKey) return false;
      const dir = DIRS[e.code] ?? DIRS[e.key];
      const act = ACTIONS[e.code];
      if (!dir && !act) return false;
      if (document.activeElement?.matches('button') && ['Enter', 'Space'].includes(e.code)) return false;
      e.preventDefault();
      if (dir) { keys.add(dir); document.activeElement?.blur(); } else if (!e.repeat) hit(act);
      return true;
    },
    keyUp(e) {
      keys.delete(DIRS[e.code] ?? DIRS[e.key]);
      if (ACTIONS[e.code]) lift(ACTIONS[e.code]);
    },
    clear, quiet() { padMove = { x: 0, y: 0 }; },
    /** `held` = tombol yang sedang ditahan. */
    pad({ move: m, pressed: p, held = {} }) {
      padMove = m;
      for (const [b, name] of [['a', 'jump'], ['x', 'hit'], ['b', 'skill'], ['y', 'use'], ['rb', 'swap']]) {
        if (p[b]) hit(name);
        else if (name in down2 && down2[name] && !held[b]) lift(name);
      }
      if (p.menu) leave();
    },
  };
}
