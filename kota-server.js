// Sisi server "Kota Barang Hilang": satu kota per ruangan. Progres, kancing, dan hiasan disimpan;
// musuh, kardus, dan letak pemain hanya hidup selama ada yang bermain.
import { CHARS, CRATES, DECOR, ENEMIES, FOES, GAP, HP, MAX, SOLIDS, THING, ZONES, near, ready, talkOf, zoneAt } from './public/kota/world.js';

const TICK = 1 / 15;
const RESPAWN = 45; // musuh kembali, detik
const DOWN = 6; // pingsan sebelum bangkit sendiri
const KINDS = Object.keys(CHARS);
const has = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const r2 = (v) => Math.round(v * 100) / 100;

export function attachKota({ io, save, fail }) {
  const live = (room) => (room.kota ??= { seats: new Map(), foes: null, broken: new Map(), work: {}, boss: null, timer: null, clock: 0, serial: 1 });
  function book(room) {
    const s = room.saved.kota;
    if (!s || typeof s !== 'object' || !s.f) room.saved.kota = { f: {}, coins: 0, decor: [] };
    return room.saved.kota;
  }
  const view = (room, id) => {
    const k = live(room);
    const { f, coins, decor } = book(room);
    return {
      f, coins, decor, me: k.seats.get(id)?.char ?? null, broken: [...k.broken.keys()],
      seats: [...k.seats].map(([who, p]) => ({ id: who, name: p.name, char: p.char })),
    };
  };
  const each = (room, event, data) => { for (const id of live(room).seats.keys()) io.to(id).emit(event, data); };
  const publish = (room) => { for (const id of live(room).seats.keys()) io.to(id).emit('kota', view(room, id)); };
  const fx = (room, k, at, more) => each(room, 'kota_fx', { k, x: r2(at.x), y: r2(at.y ?? 0), z: r2(at.z), ...more });
  const story = (room, key) => each(room, 'kota_talk', key);
  function call(room, name) {
    for (const p of room.players.values()) if (!live(room).seats.has(p.id)) io.to(p.id).emit('kota_call', name);
  }
  const earn = (room, n) => { book(room).coins = Math.max(0, Math.min(99_999, book(room).coins + n)); };

  function spawn(room) {
    const k = live(room);
    k.foes = ENEMIES.map((e, i) => ({ ...e, id: i, home: e, y: 0, hp: FOES[e.k].hp, stun: 0, rest: 0, dir: 0, charge: 0, wind: 0, back: 0 }));
    k.broken.clear();
    k.work = {};
    k.boss = null;
  }

  /** Satu langkah progres selesai. */
  function finish(room, id) {
    const { f } = book(room);
    f[id] = 1;
    const t = THING[id];
    earn(room, t.act === 'build' ? 25 : 10);
    fx(room, t.act === 'build' ? 'built' : 'done', t, { id });
    if (id.startsWith('kaset')) story(room, 'kaset');
    if (id.startsWith('kenangan')) { earn(room, 20); story(room, id); }
    if (id === 'pasang') story(room, 'pasang');
    save(room);
    publish(room);
  }

  function hurt(room, p, from) {
    if (p.down > 0 || p.safe > 0) return;
    p.hp--;
    p.safe = 1.3;
    p.calm = 0;
    fx(room, 'ouch', p, { id: p.id, fx: r2(from?.x ?? p.x), fz: r2(from?.z ?? p.z) });
    if (p.hp <= 0) {
      p.down = DOWN;
      p.hold = null;
      fx(room, 'down', p, { id: p.id });
    }
  }
  function rise(room, p, helped) {
    p.down = 0;
    p.hp = helped ? 2 : HP;
    p.safe = 2.5;
    if (!helped) {
      const { f, coins } = book(room);
      earn(room, -Math.min(30, Math.floor(coins * 0.1)));
      let zone = zoneAt(p.x, p.z);
      if (zone === 'timur' && !f.jembatan) zone = 'pusat';
      [p.x, p.z] = ZONES[zone].spawn;
      p.y = 0;
      publish(room);
    }
    fx(room, helped ? 'help' : 'rise', p, { id: p.id });
  }

  function strike(room, e, damage, from, push = 7) {
    e.hp -= damage;
    e.stun = Math.max(e.stun, 0.45);
    const d = gap(e, from) || 1;
    e.px = ((e.x - from.x) / d) * push;
    e.pz = ((e.z - from.z) / d) * push;
    fx(room, 'hit', { x: e.x, y: e.y + 0.8, z: e.z });
    if (e.hp > 0) return;
    e.dead = RESPAWN;
    earn(room, 3);
    fx(room, 'foe', e, { kind: e.k, n: 3 });
    publish(room);
  }

  function crowd(room) { return [...live(room).seats.values()].filter((p) => p.down <= 0 && p.at); }

  function stepFoe(room, e, dt) {
    const k = live(room);
    const { f } = book(room);
    if (e.dead) {
      e.dead = Math.max(0, e.dead - dt);
      if (e.dead || e.guest || crowd(room).some((p) => gap(p, e.home) < 12)) { if (!e.dead) e.dead = 1; return; }
      Object.assign(e, { x: e.home.x, z: e.home.z, y: 0, hp: FOES[e.k].hp, stun: 0, dead: 0 });
    }
    if (!e.guest && f[ZONES[e.zone].done]) return;
    for (const t of ['stun', 'rest', 'wind', 'charge']) e[t] = Math.max(0, e[t] - dt);
    if (e.px || e.pz) {
      e.x += e.px * dt; e.z += e.pz * dt;
      e.px *= Math.exp(-7 * dt); e.pz *= Math.exp(-7 * dt);
    }
    const fly = e.k === 'ngengat';
    if (e.stun > 0) { if (fly) e.y = Math.max(0, e.y - 5 * dt); return; }
    const prey = crowd(room).filter((p) => gap(p, e) < (e.guest ? 30 : 8) && (e.guest || gap(p, e.home) < 13) && Math.abs(p.y - (fly ? p.y : 0)) < 1.5).sort((a, b) => gap(a, e) - gap(b, e))[0];
    const goal = prey && e.rest <= 0 ? prey : { x: e.home.x + Math.sin(k.clock * 0.5 + e.id) * 1.8, z: e.home.z + Math.cos(k.clock * 0.4 + e.id) * 1.8 };
    const d = gap(goal, e);
    const want = Math.atan2(goal.x - e.x, goal.z - e.z);
    let speed = prey ? { debu: 3, ngengat: 3.4, peniti: 2 }[e.k] : 1.2;
    if (e.k === 'peniti') {
      if (e.charge > 0) speed = 10;
      else if (e.wind > 0) { speed = 0; e.dir += turn(e.dir, want) * 0.3; if (e.wind <= dt) e.charge = 0.75; } else if (prey && d < 6 && e.rest <= 0) { e.wind = 0.8; speed = 0; }
    }
    if (!(e.charge > 0) && d > 0.1) e.dir += turn(e.dir, want) * (1 - Math.exp(-7 * dt));
    if (d > 0.5 || e.charge > 0) { e.x += Math.sin(e.dir) * speed * dt; e.z += Math.cos(e.dir) * speed * dt; }
    if (fly) e.y += ((prey ? prey.y + 0.6 : 1.8 + Math.sin(k.clock * 2 + e.id) * 0.3) - e.y) * 3 * dt;
    else {
      // Yang di lantai tidak menembus perabot dan tidak masuk jurang
      for (const s of SOLIDS) {
        if (s.when && !s.when(f)) continue;
        if (s.r) { const q = gap(e, s); if (q < s.r + 0.5) { e.x = s.x + ((e.x - s.x) / q) * (s.r + 0.5); e.z = s.z + ((e.z - s.z) / q) * (s.r + 0.5); } } else if (s.a === undefined && e.x > s.x0 - 0.5 && e.x < s.x1 + 0.5 && e.z > s.z0 - 0.5 && e.z < s.z1 + 0.5) {
          const o = [[e.x - s.x0, 'x', s.x0 - 0.5], [s.x1 - e.x, 'x', s.x1 + 0.5], [e.z - s.z0, 'z', s.z0 - 0.5], [s.z1 - e.z, 'z', s.z1 + 0.5]].sort((a, b) => a[0] - b[0])[0];
          e[o[1]] = o[2];
        }
      }
      if (e.x > GAP.x0 - 0.6 && e.x < GAP.x1 + 0.6) e.x = e.home.x < GAP.x0 ? GAP.x0 - 0.6 : GAP.x1 + 0.6;
    }
    for (const p of crowd(room)) {
      if (e.rest > 0 || p.safe > 0 || gap(p, e) > (e.k === 'peniti' ? 1.15 : 1) || Math.abs(p.y - e.y) > 1.2) continue;
      hurt(room, p, e);
      e.rest = 1.4;
      e.charge = 0;
    }
  }

  /** Senter: yang tersorot membeku, lalu terluka. */
  function beams(room, dt) {
    const k = live(room);
    for (const p of crowd(room)) {
      if (p.char !== 'senter' || !(p.a & 8)) continue;
      const lit = (e, reach) => { const d = gap(p, e); return d < reach && (d < 1 || Math.abs(turn(p.dir, Math.atan2(e.x - p.x, e.z - p.z))) < 0.42); };
      for (const e of k.foes) {
        if (e.dead || (!e.guest && book(room).f[ZONES[e.zone].done]) || e.k !== 'ngengat' || !lit(e, 8) || Math.abs(e.y - p.y) > 4) continue;
        e.stun = Math.max(e.stun, 0.3);
        e.burn = (e.burn ?? 0) + dt;
        if (e.burn > 0.7) { e.burn = 0; strike(room, e, 1, p, 2); }
      }
      if (k.boss && !(k.boss.fall > 0) && lit(k.boss, 11)) k.boss.lit = Math.min(1, k.boss.lit + dt / 1.6);
    }
  }

  function stepBoss(room, dt) {
    const k = live(room);
    const { f } = book(room);
    if (!f.pasang || f.ratu) { k.boss = null; return; }
    const people = k.seats.size;
    const q = (k.boss ??= { x: 0, y: 9, z: -4, dir: 0, phase: 0, hp: 12 + 6 * (people - 1), lit: 0, fall: 0, next: k.clock + 5, call: k.clock + 4, dive: null });
    q.max = 12 + 6 * (people - 1);
    if (q.fall > 0) {
      q.fall -= dt;
      q.y += (0.3 - q.y) * 6 * dt;
      q.dive = null;
      if (q.fall <= 0) { q.lit = 0; q.next = k.clock + 3; }
      return;
    }
    if (q.lit >= 1) { q.fall = 6; fx(room, 'fall', q); return; }
    q.lit = Math.max(0, q.lit - dt * 0.12);
    const prey = crowd(room).filter((p) => Math.hypot(p.x, p.z) < 16);
    if (q.dive) {
      const d = q.dive;
      const t = k.clock - d.at;
      if (t < 1) q.y += (5 - q.y) * 4 * dt;
      else if (t < 1.5) {
        const s = (t - 1) / 0.5;
        q.x = d.x0 + (d.x - d.x0) * s; q.z = d.z0 + (d.z - d.z0) * s; q.y = 5 - 4.2 * s;
      } else {
        if (!d.hit) {
          d.hit = true;
          fx(room, 'slam', { x: d.x, y: 0, z: d.z });
          for (const p of crowd(room)) if (gap(p, d) < 2.4 && p.y < 2) hurt(room, p, q);
        }
        q.y += (4 - q.y) * 2.5 * dt;
        if (t > 2.4) { q.dive = null; q.next = k.clock + Math.max(1.6, 3.2 - q.phase * 0.7); }
      }
      return;
    }
    const a = k.clock * (0.45 + q.phase * 0.12);
    const to = { x: Math.sin(a) * 6, z: Math.cos(a) * 4.5 + 1 };
    q.x += (to.x - q.x) * 1.6 * dt; q.z += (to.z - q.z) * 1.6 * dt; q.y += (3.8 + Math.sin(k.clock * 2) * 0.4 - q.y) * 2 * dt;
    if (prey.length) q.dir = Math.atan2(prey[0].x - q.x, prey[0].z - q.z);
    if (prey.length && k.clock > q.next) {
      const p = prey[Math.floor(Math.random() * prey.length)];
      q.dive = { at: k.clock, x0: q.x, z0: q.z, x: p.x, z: p.z };
    }
    if (prey.length && k.clock > q.call) {
      q.call = k.clock + 10;
      for (let i = 0; i < 1 + people; i++) {
        if (k.foes.filter((e) => e.guest && !e.dead).length >= 2 + people) break;
        k.foes = k.foes.filter((e) => !(e.guest && e.dead));
        k.foes.push({ k: 'ngengat', id: 100 + k.serial++, guest: true, home: { x: q.x, z: q.z }, x: q.x, y: q.y, z: q.z, zone: 'pusat', hp: 1, stun: 0, rest: 0, dir: 0, charge: 0, wind: 0 });
      }
    }
  }

  function hitBoss(room, damage) {
    const k = live(room);
    const q = k.boss;
    q.hp -= damage;
    fx(room, 'hit', { x: q.x, y: 1.4, z: q.z }, { big: true });
    if (q.hp > 0) return;
    if (q.phase < 2) {
      Object.assign(q, { phase: q.phase + 1, hp: q.max, lit: 0, fall: 0.01 });
      fx(room, 'rage', q);
      return;
    }
    const { f } = book(room);
    f.ratu = 1;
    k.boss = null;
    k.foes = k.foes.filter((e) => !e.guest);
    earn(room, 250);
    fx(room, 'win', q);
    story(room, 'tamat');
    save(room);
    publish(room);
  }

  function work(room, dt) {
    const k = live(room);
    const { f } = book(room);
    const count = {};
    for (const p of crowd(room)) {
      if (!p.hold) continue;
      if (p.hold.startsWith('teman:')) {
        const o = k.seats.get(p.hold.slice(6));
        if (!o || o.down <= 0 || gap(o, p) > 2.6 || o === p) { p.hold = null; continue; }
        o.aid = (o.aid ?? 0) + dt;
        if (o.aid > 1.2) { o.aid = 0; p.hold = null; rise(room, o, true); }
        continue;
      }
      const t = THING[p.hold];
      if (!ready(t, f) || !near(t, p, 0.5) || (t.need && t.need !== p.char)) { p.hold = null; continue; }
      count[t.id] = (count[t.id] ?? 0) + 1;
    }
    for (const [id, n] of Object.entries(count)) {
      k.work[id] = (k.work[id] ?? 0) + (dt * (1 + (n - 1) * 0.8)) / THING[id].sec;
      if (k.work[id] < 1) continue;
      delete k.work[id];
      for (const p of k.seats.values()) if (p.hold === id) p.hold = null;
      finish(room, id);
    }
  }

  function tick(room, dt) {
    const k = live(room);
    k.clock += dt;
    for (const p of k.seats.values()) {
      p.safe = Math.max(0, p.safe - dt);
      p.calm += dt;
      if (p.down > 0) { p.down -= dt; if (p.down <= 0) rise(room, p, false); } else if (p.calm > 7 && p.hp < HP) { p.hp++; p.calm = 3; }
    }
    for (const [id, at] of k.broken) if (k.clock - at > 180 && !crowd(room).some((p) => gap(p, CRATES[id]) < 14)) { k.broken.delete(id); publish(room); }
    work(room, dt);
    beams(room, dt);
    for (const e of k.foes) stepFoe(room, e, dt);
    stepBoss(room, dt);
    const { f } = book(room);
    each(room, 'kota_s', {
      p: [...k.seats].filter(([, p]) => p.at).map(([id, p]) => [id, r2(p.x), r2(p.y), r2(p.z), r2(p.dir), p.a, p.hp, p.down > 0 ? 1 : 0]),
      e: k.foes.filter((e) => !e.dead && (e.guest || !f[ZONES[e.zone].done])).map((e) => [e.id, e.k, r2(e.x), r2(e.y), r2(e.z), r2(e.dir), e.stun > 0 ? 1 : e.wind > 0 ? 2 : 0]),
      b: k.boss && [r2(k.boss.x), r2(k.boss.y), r2(k.boss.z), r2(k.boss.dir), k.boss.phase, r2(k.boss.hp / k.boss.max), r2(k.boss.lit), k.boss.fall > 0 ? 1 : 0, k.boss.dive && !k.boss.dive.hit ? [r2(k.boss.dive.x), r2(k.boss.dive.z)] : null],
      w: Object.fromEntries(Object.entries(k.work).map(([id, v]) => [id, r2(v)])),
    });
  }

  function start(room) {
    const k = live(room);
    if (k.timer) return;
    spawn(room);
    let last = Date.now();
    k.timer = setInterval(() => {
      const now = Date.now();
      const dt = Math.min(0.15, (now - last) / 1000);
      last = now;
      try { tick(room, dt); } catch (err) { console.error('Kota Barang Hilang:', err); }
    }, TICK * 1000);
    k.timer.unref();
  }

  function leave(room, id) {
    const k = live(room);
    if (!k.seats.delete(id)) return;
    if (!k.seats.size) {
      clearInterval(k.timer);
      k.timer = null;
      call(room, null);
    } else publish(room);
  }

  function register(onPlayer) {
    const mine = (room, player) => live(room).seats.get(player.id);
    /** Lihat kota dari layar depan, belum masuk. */
    onPlayer('kota_look', [2, 8], (_d, player, room) => ({ ok: true, kota: view(room, player.id) }));

    onPlayer('kota_enter', [2, 6], (data, player, room) => {
      if (player.channel === 'meeting') return fail('in_meeting', 'Kembali dulu ke ruang Utama.');
      const k = live(room);
      if (!k.seats.has(player.id) && k.seats.size >= MAX) return fail('full', 'Kotanya sedang penuh, paling banyak 4 orang.');
      const taken = [...k.seats].filter(([id]) => id !== player.id).map(([, p]) => p.char);
      const char = has(CHARS, data.char) && !taken.includes(data.char) ? data.char : KINDS.find((c) => !taken.includes(c));
      const first = !k.seats.size;
      const [x, z] = ZONES.pusat.spawn;
      k.seats.set(player.id, { id: player.id, name: player.name, char, x, y: 0, z, dir: Math.PI, a: 0, hp: HP, down: 0, safe: 2, calm: 0, hold: null, at: 0, hitAt: 0, skillAt: 0 });
      start(room);
      if (first) call(room, player.name);
      publish(room);
      return { ok: true, kota: view(room, player.id) };
    });
    onPlayer('kota_leave', [2, 10], (_d, player, room) => leave(room, player.id));

    onPlayer('kota_move', [30, 60], ({ x, y, z, d, a }, player, room) => {
      const p = mine(room, player);
      if (!p || p.down > 0 || ![x, y, z, d].every((v) => Number.isFinite(v) && Math.abs(v) < 200)) return;
      Object.assign(p, { x, y, z, dir: d, a: Number.isInteger(a) ? a & 31 : 0, at: 1 });
    });
    onPlayer('kota_swap', [5, 12], (data, player, room) => {
      const p = mine(room, player);
      if (!p || p.down > 0 || !has(CHARS, data.char)) return fail('invalid', 'Tokohnya belum bisa diganti.');
      if ([...live(room).seats.values()].some((o) => o !== p && o.char === data.char)) return fail('taken', `${CHARS[data.char].name} sedang dipakai temanmu.`);
      p.char = data.char;
      p.hold = null;
      p.a = 0;
      fx(room, 'swap', p, { id: p.id });
      publish(room);
      return undefined;
    });

    /** Pukulan (s = 0) atau jurus tokoh (s = 1). */
    onPlayer('kota_hit', [8, 16], ({ s }, player, room) => {
      const k = live(room);
      const p = mine(room, player);
      if (!p || p.down > 0) return;
      const key = s ? 'skillAt' : 'hitAt';
      if (k.clock - p[key] < (s ? 0.9 : 0.25)) return;
      p[key] = k.clock;
      if (s && p.char === 'senter') return;
      const [reach, arc, damage, stun] = !s ? [2, 1.15, 1, 0] : { kaus: [5, 0.4, 2, 0], kunci: [2.9, 4, 1, 0], apus: [3.6, 4, 1, 2.5] }[p.char];
      for (const id of k.seats.keys()) if (id !== player.id) io.to(id).emit('kota_fx', { k: s ? 'skill' : 'swing', id: player.id, x: p.x, y: p.y, z: p.z });
      const inReach = (o, extra = 0, tall = 2) => {
        const d = gap(p, o);
        return d < reach + extra && Math.abs((o.y ?? 0) - p.y) < tall && (d < 1 || Math.abs(turn(p.dir, Math.atan2(o.x - p.x, o.z - p.z))) < arc);
      };
      const { f } = book(room);
      for (const e of k.foes) {
        if (e.dead || (!e.guest && f[ZONES[e.zone].done]) || !inReach(e, 0, 2.6)) continue;
        strike(room, e, damage, p);
        e.stun = Math.max(e.stun, stun);
      }
      if (k.boss?.fall > 0 && inReach(k.boss, 1.4, 3)) hitBoss(room, damage);
      let coins = 0;
      for (const q of CRATES) {
        if (k.broken.has(q.id) || !inReach(q, 0.5)) continue;
        k.broken.set(q.id, k.clock);
        const n = 4 + (q.id % 3);
        coins += n;
        fx(room, 'crate', q, { i: q.id, n, id: player.id });
      }
      if (coins) { earn(room, coins); save(room); publish(room); }
    });

    onPlayer('kota_hold', [12, 30], ({ id }, player, room) => {
      const p = mine(room, player);
      if (!p || p.down > 0) return;
      if (typeof id === 'string' && id.startsWith('teman:')) { p.hold = id; return; }
      const t = has(THING, id) ? THING[id] : null;
      p.hold = t && ['build', 'hold'].includes(t.act) ? id : null;
    });
    onPlayer('kota_do', [5, 12], ({ id }, player, room) => {
      const p = mine(room, player);
      const { f } = book(room);
      const t = has(THING, id) ? THING[id] : null;
      if (!p || p.down > 0 || !t || !ready(t, f) || !near(t, p, 1)) return fail('far', 'Mendekat sedikit lagi.');
      if (t.need && t.need !== p.char) return fail('need', `Ini tugasnya ${CHARS[t.need].name}.`);
      if (t.act === 'take') finish(room, id);
      if (t.act === 'talk') {
        const talk = talkOf(id, f);
        if (!talk.set) { io.to(player.id).emit('kota_talk', talk.key); return undefined; }
        f[talk.set] = 1;
        earn(room, talk.coins ?? 0);
        story(room, talk.key);
        if (talk.coins) fx(room, 'zone', t, { zone: Object.keys(ZONES).find((z) => ZONES[z].done === talk.set) });
        save(room);
        publish(room);
      }
      return undefined;
    });
    /** Jatuh ke jurang. */
    onPlayer('kota_fall', [1, 4], (_d, player, room) => {
      const p = mine(room, player);
      if (p) { p.safe = 0; hurt(room, p, null); }
    });
    onPlayer('kota_buy', [3, 8], ({ id }, player, room) => {
      const b = book(room);
      if (!mine(room, player) || !has(DECOR, id) || b.decor.includes(id)) return fail('invalid', 'Hiasan itu sudah terpasang.');
      if (b.coins < DECOR[id].cost) return fail('poor', 'Kancingnya belum cukup. Hancurkan kardus dan kaleng untuk menambahnya.');
      b.coins -= DECOR[id].cost;
      b.decor.push(id);
      fx(room, 'decor', { x: 0, z: 2 }, { id });
      save(room);
      publish(room);
      return undefined;
    });
    /** Mulai dari awal; hanya saat tidak ada yang sedang bermain. */
    onPlayer('kota_reset', [1, 3], (_d, _player, room) => {
      if (live(room).seats.size) return fail('playing', 'Masih ada yang bermain di kota.');
      delete room.saved.kota;
      save(room);
      return undefined;
    });
  }

  function sync(room) {
    if (!room.kota) return;
    for (const id of [...room.kota.seats.keys()]) {
      const p = room.players.get(id);
      if (!p || p.channel === 'meeting') leave(room, id);
    }
  }
  return { register, sync, tick };
}
