// "Kota Barang Hilang": peta, tabrakan, benda yang bisa dipakai, misi, dan percakapan. Dipakai server & klien.
// Satuan kira-kira setengah tinggi tokoh. x ke kanan, z ke arah kamera, y ke atas. `f` = bendera progres { nama: 1 }.

export const MAX = 4;
export const HP = 4;
export const BOUND = { x0: -40, x1: 56, z0: -17, z1: 31 };
export const GAP = { x0: 14, x1: 26 }; // jurang di timur
export const BRIDGE = { x: 20, z: 2, w: 13, d: 4 };
export const DARK = { x0: -4, x1: 12, z0: 17.8, z1: 31 }; // Laci Gelap
export const FAN = { x: 1.5, z: 28.3, r: 1.7, top: 7.5 };
export const SPRING = { x: -35, z: -7.5, r: 1.4, power: 19.5 };
const R = 0.5; // jari-jari tokoh
const SPEED = 6.4;
const GRAVITY = 26;
const JUMP = 9.6;

export const CHARS = {
  kaus: { name: 'Kaus', about: 'Mengayun lewat pengait', skill: 'Pukulan melar', color: '#e8604e' },
  kunci: { name: 'Kunci', about: 'Membuka gembok', skill: 'Putaran', color: '#f0b93c' },
  senter: { name: 'Senter', about: 'Menyalakan lampu, menjatuhkan ngengat', skill: 'Sinar (tahan)', color: '#4f7fd0' },
  apus: { name: 'Apus', about: 'Menghapus coretan, melayang', skill: 'Debu penghapus', color: '#f29db0' },
};

/* ---------- Bentuk padat ---------- */

const b = (x, z, w, d, top, when) => ({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, top, when });
const c = (x, z, r, top, when) => ({ x, z, r, top, when });
/** Bidang miring: tinggi `a` di z0, `e` di z1. */
const ramp = (x, z, w, d, a, e, when) => ({ ...b(x, z, w, d, Math.max(a, e), when), a, e });
export const SOLIDS = [
  // pusat
  b(0, -12, 7.4, 3, 9.4), b(0, -11, 9, 5, 0.35), b(-8.5, -13, 4.4, 3.2, 8.4), b(8.5, -13, 4, 4, 6.5), b(9, -6.4, 3.6, 1.6, 1.3),
  // barat
  c(-24, -9, 3.5, 5), b(-35, -13, 9, 5, 6), c(-17, -14, 2, 3), b(-20, -14.5, 1.7, 1.7, 1.5), b(-38, 3, 3, 3, 4), c(-29, 3, 1.1, 1.6),
  // selatan: kios Mbak Bantal dan Laci Gelap
  c(-16, 17, 2.4, 2.4), b(4, 17.5, 17.2, 0.8, 3.8), b(12.2, 24.5, 0.8, 14, 3.8), b(-4.2, 20.2, 0.8, 5, 3.8), b(-4.2, 28.8, 0.8, 5.6, 3.8),
  b(-4.2, 24.35, 0.8, 3.3, 3.8, (f) => !f.gerbang), b(8.5, 28, 6, 4, 3.6), ramp(8, 23.2, 2.2, 5.6, 0, 3.6, (f) => f.saklar),
  // timur
  b(32, -9, 4.4, 2.4, 3.6), b(29, -6.6, 1.5, 1.5, 1.3), b(28.6, -9, 1.6, 1.6, 2.5), b(38, -11, 0.8, 14, 6), b(38, 11, 0.8, 14, 6), b(38, 24.5, 0.8, 13, 6),
  b(38, 0, 0.8, 8, 6, (f) => !f.coretan), b(48, -11, 5, 5, 7), b(43, -12, 4, 4, 3.5), ramp(43, -6.8, 2.4, 6.4, 3.5, 0, (f) => f.tangga), b(50, 7, 3.2, 3.2, 4),
];

const inside = (s, x, z, pad = 0) => (s.r ? Math.hypot(x - s.x, z - s.z) < s.r + pad : x > s.x0 - pad && x < s.x1 + pad && z > s.z0 - pad && z < s.z1 + pad);
const topAt = (s, z) => (s.a === undefined ? s.top : s.a + ((s.e - s.a) * Math.max(0, Math.min(1, (z - s.z0) / (s.z1 - s.z0)))));
const real = (s, f) => !s.when || s.when(f);
export const crateSolid = (q) => ({ x: q.x, z: q.z, r: 0.62, top: 1.25 });

/** Permukaan tertinggi yang bisa dipijak dari ketinggian `y`. */
export function floorAt(f, x, z, y, extra = []) {
  const overGap = x > GAP.x0 && x < GAP.x1;
  const onBridge = f.jembatan && Math.abs(z - BRIDGE.z) < BRIDGE.d / 2 && Math.abs(x - BRIDGE.x) < BRIDGE.w / 2;
  let top = (!overGap || onBridge) && y > -0.6 ? 0 : -Infinity;
  for (const list of [SOLIDS, extra]) for (const s of list) {
    if (!real(s, f) || !inside(s, x, z, 0.12)) continue;
    const t = topAt(s, z);
    if (t <= y + 0.55 && t > top) top = t;
  }
  return top;
}

/** Gerakkan tokoh sendiri. `q.in` = { x, z }, `q.glide` = tombol lompat ditahan (hanya Apus). Hasil: 'spring' kalau memantul. */
export function move(f, q, dt, extra = []) {
  let note = null;
  const speed = SPEED * (q.slow ?? 1);
  const k = 1 - Math.exp(-(q.ground ? 14 : 6) * dt);
  q.vx += (q.in.x * speed - q.vx) * k;
  q.vz += (q.in.z * speed - q.vz) * k;
  if (Math.hypot(q.in.x, q.in.z) > 0.1) {
    const want = Math.atan2(q.in.x, q.in.z);
    q.dir += Math.atan2(Math.sin(want - q.dir), Math.cos(want - q.dir)) * (1 - Math.exp(-14 * dt));
  }
  q.vy -= GRAVITY * dt;
  q.gliding = false;
  if (q.glide && q.char === 'apus' && q.vy < 0 && !q.ground) {
    const lift = f.kipas && Math.hypot(q.x - FAN.x, q.z - FAN.z) < FAN.r && q.y < FAN.top;
    q.vy = lift ? 5.5 : Math.max(q.vy, -1.9);
    q.gliding = true;
  } else if (q.glide && q.char === 'apus' && f.kipas && Math.hypot(q.x - FAN.x, q.z - FAN.z) < FAN.r && q.y < FAN.top && q.vy < 5.5) { q.vy = 5.5; q.gliding = true; }
  q.x += q.vx * dt;
  q.y += q.vy * dt;
  q.z += q.vz * dt;
  for (const list of [SOLIDS, extra]) for (const s of list) {
    if (!real(s, f) || !inside(s, q.x, q.z, R) || topAt(s, q.z) <= q.y + 0.5) continue;
    if (s.r) {
      const d = Math.hypot(q.x - s.x, q.z - s.z) || 0.01;
      q.x = s.x + ((q.x - s.x) / d) * (s.r + R);
      q.z = s.z + ((q.z - s.z) / d) * (s.r + R);
    } else {
      const out = [[q.x - (s.x0 - R), 'x', s.x0 - R], [s.x1 + R - q.x, 'x', s.x1 + R], [q.z - (s.z0 - R), 'z', s.z0 - R], [s.z1 + R - q.z, 'z', s.z1 + R]].sort((p, o) => p[0] - o[0])[0];
      q[out[1]] = out[2];
    }
  }
  if (q.y < -0.6) { // di dalam jurang: dindingnya padat
    q.x = Math.max(GAP.x0 + R, Math.min(GAP.x1 - R, q.x));
  }
  q.x = Math.max(BOUND.x0 + R, Math.min(BOUND.x1 - R, q.x));
  q.z = Math.max(BOUND.z0 + R, Math.min(BOUND.z1 - R, q.z));
  const floor = floorAt(f, q.x, q.z, q.y, extra);
  if (q.vy <= 0 && (q.y <= floor || (q.ground && q.y - floor < 0.45))) {
    q.y = floor;
    q.vy = 0;
    q.ground = true;
    if (f.pegas && floor === 0 && Math.hypot(q.x - SPRING.x, q.z - SPRING.z) < SPRING.r) {
      q.vy = SPRING.power;
      q.ground = false;
      note = 'spring';
    }
  } else q.ground = false;
  return note;
}
export function jump(q) {
  if (!q.ground) return false;
  q.vy = JUMP;
  q.ground = false;
  return true;
}

/* ---------- Kawasan ---------- */

export const ZONES = {
  pusat: { name: 'Alun-Alun Weker', x: 0, z: 0, done: 'ratu', spawn: [0, 4] },
  barat: { name: 'Kampung Teko', x: -28, z: 0, done: 'detik', spawn: [-20, 1] },
  selatan: { name: 'Pasar Jahit', x: -6, z: 22, done: 'pendek', spawn: [-10, 20] },
  timur: { name: 'Tepi yang Pudar', x: 41, z: 0, done: 'panjang', spawn: [29, 2] },
};
export const zoneAt = (x, z) => (x > 20 ? 'timur' : x < -14 && z < 13 ? 'barat' : z > 12 ? 'selatan' : 'pusat');

/* ---------- Benda yang bisa dipakai ----------
   act: talk | take | shop | fly (seketika), build | hold (ditahan `sec` detik). `need` = tokoh yang bisa. */

const hands = (f) => f.detik && f.pendek && f.panjang;
const lamps = (f) => f.lampu0 && f.lampu1 && f.lampu2;
const T = (id, x, y, z, act, label, more = {}) => ({ id, x, y, z, r: 1.9, act, label, ...more });
export const THINGS = [
  T('weker', 0, 0, -7.6, 'talk', 'Bicara dengan Bu Weker', { r: 3 }),
  T('teko', -23, 0, -4.6, 'talk', 'Bicara dengan Pak Teko', { r: 2.4 }),
  T('bantal', -14, 0, 20, 'talk', 'Bicara dengan Mbak Bantal', { r: 2.6 }),
  T('radio', 32.5, 0, -6.6, 'talk', 'Bicara dengan Kakek Radio', { r: 2.4 }),
  T('toko', 9, 0, -4.6, 'shop', 'Lihat Toko Kancing', { r: 2.2 }),

  T('pegas', -35, 0, -7.5, 'build', 'Rakit pegas jepitan', { sec: 3.5, r: 2.6, when: (f) => f.temu }),
  T('kaitRak', -29.4, 0, -9.6, 'fly', 'Mengayun ke rak', { need: 'kaus', to: [-32.5, 6, -12.5], sec: 1.1, keep: true }),
  T('tutup', -37.5, 6, -14, 'take', 'Ambil tutup teko', { when: (f) => f.temu }),

  T('gerbang', -5.4, 0, 24.35, 'hold', 'Buka gembok laci', { need: 'kunci', sec: 1.2 }),
  T('lampu0', 0, 0, 21, 'hold', 'Nyalakan lampu', { need: 'senter', sec: 1 }),
  T('lampu1', 4.5, 0, 19.6, 'hold', 'Nyalakan lampu', { need: 'senter', sec: 1 }),
  T('lampu2', 10.4, 3.6, 29, 'hold', 'Nyalakan lampu', { need: 'senter', sec: 1 }),
  T('kipas', 1.5, 0, 28.3, 'build', 'Rakit kipas', { sec: 3.5, r: 2.6 }),
  T('saklar', 7, 3.6, 29, 'hold', 'Turunkan penggaris', { sec: 0.5 }),
  T('benang', 4, 0, 25, 'take', 'Ambil benang merah', { when: lamps }),

  T('kaset0', 11.5, 0, 9, 'take', 'Ambil kaset'),
  T('kaset1', -30.5, 0, 9, 'take', 'Ambil kaset'),
  T('kaset2', -24, 0, 27, 'take', 'Ambil kaset'),
  T('jembatan', 12.4, 0, 2, 'build', 'Rakit jembatan kaset', { sec: 5, r: 2.2, when: (f) => f.kaset0 && f.kaset1 && f.kaset2 }),
  T('coretan', 37, 0, 0, 'hold', 'Hapus coretan', { need: 'apus', sec: 2, r: 2.6 }),
  T('tangga', 43, 0, -4.6, 'build', 'Rakit tanjakan penggaris', { sec: 3.5, r: 2.4, when: (f) => f.coretan }),
  T('kaitMenara', 42.4, 3.5, -12.4, 'fly', 'Mengayun ke menara', { need: 'kaus', to: [47.5, 7, -10.5], sec: 1, keep: true }),
  T('antena', 49.4, 7, -12.4, 'take', 'Ambil antena'),

  T('ketapel', -5.5, 0, -4.5, 'build', 'Rakit ketapel sendok', { sec: 6, r: 2.6, when: hands }),
  T('lontar', -5.5, 0, -4.5, 'fly', 'Naik ketapel', { r: 2.4, to: [0, 9.4, -12], sec: 1.5, keep: true, when: (f) => f.ketapel }),
  T('pasang', 0, 9.4, -11.6, 'hold', 'Pasang ketiga jarum', { sec: 2.5, r: 3, when: (f) => f.ketapel }),

  ...[[-8.5, 8.4, -13], [-38.6, 6, -11.6], [-17, 3, -14], [10.6, 3.6, 27], [-37.5, 0, 28], [32.5, 3.6, -9], [53.5, 0, 17], [46.4, 7, -12.6]]
    .map(([x, y, z], i) => T(`kenangan${i}`, x, y, z, 'take', 'Ambil foto lama')),
];
export const THING = Object.fromEntries(THINGS.map((t) => [t.id, t]));
export const MEMORIES = THINGS.filter((t) => t.id.startsWith('kenangan')).length;
/** Bisa dipakai sekarang (belum melihat tokohnya). */
export const ready = (t, f) => (t.keep || ['talk', 'shop'].includes(t.act) || !f[t.id]) && (!t.when || Boolean(t.when(f)));
export const near = (t, p, slack = 0) => Math.hypot(t.x - p.x, t.z - p.z) < t.r + slack && Math.abs(t.y - p.y) < 1.6 + slack;

/** Kaleng, kardus, dan stoples yang bisa dihancurkan. */
export const CRATES = [
  [-6, 5], [6.5, 4], [11, -1], [-11, -7], [-12, 3], [4, 9], [-3, 10], [12, 11], [12, -9], [-12.5, 9],
  [-18, -6], [-20, 5], [-27, -2], [-31, -3], [-36, -1], [-34, 7], [-25, 10], [-38, 10], [-18, 9], [-31, 11],
  [-20, 18], [-12, 15], [-19, 25], [-28, 19], [-10, 28], [-32, 25], [-22, 29], [2, 23], [9, 19.5], [-2, 29],
  [29, 6], [33, 9], [28, -14], [35, -3], [34, 15], [30, 20], [41, 4], [45, 10], [52, -3], [53, 9], [43, 17], [48, 22], [54, -14], [41, -16],
].map(([x, z], i) => ({ x, z, k: i % 3, id: i }));

export const ENEMIES = [
  ['debu', -24, 3], ['debu', -33, 3], ['ngengat', -33, -2], ['debu', -27, 8], ['ngengat', -36, 6],
  ['peniti', -22, 23], ['debu', -28, 26], ['peniti', -31, 20], ['ngengat', 3, 23], ['ngengat', 7, 20], ['debu', -9, 25],
  ['ngengat', 30, 8], ['ngengat', 34, 4], ['peniti', 32, 14], ['ngengat', 44, 2], ['ngengat', 50, 2], ['peniti', 47, 14], ['debu', 42, 8], ['peniti', 52, -6],
].map(([k, x, z]) => ({ k, x, z, zone: zoneAt(x, z) }));
export const FOES = { debu: { hp: 1, name: 'Tungau Debu' }, ngengat: { hp: 2, name: 'Ngengat Lupa' }, peniti: { hp: 3, name: 'Peniti Galak' } };

export const DECOR = {
  lampion: { name: 'Lampion kancing', cost: 60 }, bendera: { name: 'Bendera warna-warni', cost: 100 }, bunga: { name: 'Kebun bunga pita', cost: 140 },
  pancuran: { name: 'Air mancur cangkir', cost: 200, solid: { x: 0, z: 0.5, r: 1.4, top: 0.75 } }, balon: { name: 'Balon udara', cost: 260 }, patung: { name: 'Patung empat sahabat', cost: 340, solid: { x: 0, z: 9.3, r: 1.6, top: 1 } },
};

/* ---------- Misi ---------- */

/** Tujuan saat ini: [{ text, done, at: [x, z] }]. */
export function goals(f) {
  if (!f.temu) return [{ text: 'Temui Bu Weker di alun-alun', at: [0, -7] }];
  if (f.ratu) {
    const left = THINGS.filter((t) => t.id.startsWith('kenangan') && !f[t.id]).length;
    return [{ text: left ? `Cari ${left} foto lama yang tersisa` : 'Semua foto lama sudah ditemukan', done: !left }];
  }
  if (f.pasang) return [{ text: 'Kalahkan Ratu Ngengat', at: [0, 0] }];
  if (hands(f)) return [f.ketapel ? { text: 'Naik ketapel, pasang ketiga jarum', at: [-5.5, -4.5] } : { text: 'Rakit ketapel sendok di alun-alun', at: [-5.5, -4.5] }];
  const tapes = ['kaset0', 'kaset1', 'kaset2'].filter((k) => f[k]).length;
  const tape = ['kaset0', 'kaset1', 'kaset2'].map((k) => !f[k] && THING[k]).find(Boolean);
  const lit = ['lampu0', 'lampu1', 'lampu2'].filter((k) => f[k]).length;
  const lamp = [THING.lampu0, THING.lampu1, f.saklar ? THING.lampu2 : f.kipas ? THING.saklar : THING.kipas].find((t) => !f[t.id]);
  return [
    f.detik ? { text: 'Jarum detik', done: true } : f.tutup ? { text: 'Kembalikan tutup ke Pak Teko', at: [-23, -4.6] } : { text: 'Cari tutup Pak Teko di atas rak', at: [-35, -7.5] },
    f.pendek ? { text: 'Jarum pendek', done: true } : f.benang ? { text: 'Antar benang ke Mbak Bantal', at: [-14, 20] }
      : !f.gerbang ? { text: 'Buka Laci Gelap di Pasar Jahit', at: [-5.4, 24.3] } : lamps(f) ? { text: 'Ambil benang merah', at: [4, 25] } : { text: `Nyalakan lampu laci (${lit}/3)`, at: [lamp.x, lamp.z] },
    f.panjang ? { text: 'Jarum panjang', done: true } : f.antena ? { text: 'Antar antena ke Kakek Radio', at: [32.5, -6.6] }
      : !f.jembatan ? (tapes < 3 ? { text: `Cari kaset untuk jembatan (${tapes}/3)`, at: [tape.x, tape.z] } : { text: 'Rakit jembatan kaset', at: [12.4, 2] })
        : !f.coretan ? { text: 'Hapus coretan di timur', at: [37, 0] } : { text: 'Ambil antena di puncak menara', at: f.tangga ? [42.4, -12] : [43, -4.6] },
  ];
}
const STEPS = ['temu', 'tutup', 'detik', 'gerbang', 'lampu0', 'lampu1', 'lampu2', 'pendek', 'jembatan', 'coretan', 'antena', 'panjang', 'ketapel', 'pasang', 'ratu'];
export const percent = (f) => Math.round((STEPS.filter((s) => f[s]).length / STEPS.length) * 100);

/* ---------- Percakapan ---------- */

const W = 'Bu Weker';
const TK = 'Pak Teko';
const B = 'Mbak Bantal';
const K = 'Kakek Radio';
export const LINES = {
  weker1: [[W, 'Oh… ada yang datang. Maaf ya, Ibu tidak bisa bilang jam berapa sekarang.'], [W, 'Ini Kota Barang Hilang. Kaus kaki sebelah, kunci cadangan, penghapus… semua yang hilang di rumah itu, pulangnya ke sini.'],
    [W, 'Dulu Ibu berdetak tiap pagi, dan kota ini selalu terang. Lalu ketiga jarum Ibu hilang. Sejak itu, kota memudar dari pinggir.'],
    [W, 'Jarum detik dipegang Pak Teko di barat. Jarum pendek ada di Mbak Bantal, selatan. Yang panjang… terakhir terdengar di radio tua, seberang jurang.'], [W, 'Urutannya terserah kalian. Hati-hati dengan Ngengat Lupa. Mereka memakan kenangan.']],
  weker2: [[W, 'Pelan-pelan saja, Nak. Ibu sudah lama tidak berdetak, menunggu sebentar lagi tidak apa-apa.'], [W, 'Kalau bingung, ganti tokoh. Tiap barang hilang punya kegunaannya sendiri.']],
  weker3: [[W, 'Ketiganya! Kalian menemukan ketiganya!'], [W, 'Tapi wajah Ibu tinggi sekali. Di sebelah sana ada sendok dan gulungan benang. Kalian pandai merakit, kan?']],
  weker4: [[W, 'Ketapel? Dari sendok? Hahaha. Baiklah. Mendaratnya pelan-pelan di kepala Ibu, ya.']],
  weker5: [[W, 'Ratu Ngengat! Dia tidak mau kota ini diingat lagi!'], [W, 'Dia terbang terlalu tinggi. Sorot dia dengan Senter sampai jatuh, baru pukul!']],
  weker6: [[W, 'Tik, tok, tik, tok. Dengar itu? Itu suara kota yang diingat.'], [W, 'Mampirlah kapan saja. Masih ada foto lama tercecer, dan Toko Kancing punya hiasan bagus.']],
  teko0: [[TK, 'Hm? Temui Bu Weker dulu di alun-alun. Dia yang paling tahu urusan kota ini.']],
  teko1: [[TK, 'Brrr. Maaf, aku masuk angin. Tutupku dibawa ngengat ke atas rak buku itu, jadi hangatku kabur semua.'], [TK, 'Di bawah rak ada jepitan jemuran. Dirakit, bisa jadi pegas. Atau kalau ada yang badannya melar, ada pengait di dekat sini.']],
  teko2: [[TK, 'Aaah, hangat lagi! Terima kasih, terima kasih.'], [TK, 'Ini jarum detiknya. Kusimpan di dalam perutku supaya tidak dimakan ngengat.'],
    [TK, 'Kalian tahu, dulu aku dipakai tiap sore. Ada anak kecil, namanya Sena. Dia suka minum teh yang kebanyakan gula.'], [TK, 'Suatu hari dia main petak umpet, dan aku disembunyikan terlalu baik.']],
  teko3: [[TK, 'Mau teh? Gulanya kebanyakan, seperti kesukaan Sena.']],
  bantal0: [[B, 'Eh, pelan-pelan, aku banyak jarumnya! Coba ke Bu Weker dulu di alun-alun.']],
  bantal1: [[B, 'Jarum pendek? Ada, ada. Tapi kujahitkan ke bajuku, dan benang merah pembukanya jatuh ke Laci Gelap.'], [B, 'Lacinya digembok, di dalamnya gulita. Nyalakan tiga lampu, nanti benangnya kelihatan.'], [B, 'Satu lampu ada di atas kotak. Di laci itu ada kipas rusak, mungkin bisa menerbangkan yang ringan-ringan.']],
  bantal2: [[B, 'Benang merahku! Sini, kulepas dulu jahitannya… nah. Ini jarum pendeknya.'], [B, 'Benang ini dulu untuk menambal boneka beruang Sena. Ibunya yang menjahit, aku yang memegang jarumnya.'], [B, 'Lalu mereka pindah rumah. Kardusnya banyak sekali. Kami menunggu dimasukkan… sampai lampunya dimatikan.']],
  bantal3: [[B, 'Kalau ada yang robek, bilang aku, ya.']],
  radio0: [[K, 'Krrsk… halo?… krrsk… tidak ada sinyal. Temui Weker dulu, Cu.']],
  radio1: [[K, 'Krrsk… antenaku… di puncak menara, sebelah sana… krrsk.'], [K, 'Jalannya ditutup coretan krayon… krrsk… cuma penghapus yang bisa.'], [K, 'Setelah itu rakit penggarisnya, lalu… krrsk… berayun!']],
  radio2: [[K, 'Ehem. Tes, tes. Nah! Jernih sekali!'], [K, 'Ambillah jarum panjang ini. Ketemu di sela tombolku.'], [K, 'Aku menangkap siaran dari luar dinding. Rumah ini akan dikosongkan besok pagi, Cu. Untuk selamanya.'],
    [K, 'Itu sebabnya kita memudar. Kalau rumahnya dilupakan, kita juga. Kecuali… ada yang mendengar Weker berdering.']],
  radio3: [[K, 'Dan berikutnya, lagu lama untuk yang sedang menunggu di rumah…']],
  kaset: [['', 'Kaset bertuliskan "Sena, umur 6, menyanyi". Tiga kaset cukup untuk jembatan di timur.']],
  pasang: [[W, 'Ah… tik… tok… Ibu ingat rasanya!'], ['', 'Langit-langit bergetar. Sesuatu yang besar mendengar detak itu.'], [W, 'Ratu Ngengat! Sorot dia dengan Senter sampai jatuh, lalu pukul!']],
  tamat: [['', 'KRIIIIIING! Untuk pertama kalinya setelah dua puluh tahun, Bu Weker berdering.'], ['', 'Di luar dinding, seseorang berhenti mengangkat kardus terakhir.'], ['Sena', '…Jam itu? Bukannya sudah hilang dari dulu?'],
    ['', 'Sekeping papan digeser. Cahaya masuk ke kota, hangat seperti sore hari. Sepasang mata besar mengintip, lalu berkaca-kaca.'], ['Sena', 'Kaus kakiku. Kunci sepedaku. Penghapus yang kukira dicuri Bayu… kalian semua di sini rupanya.'],
    ['', 'Sena tidak mengambil apa-apa. Papannya dikembalikan pelan-pelan, dengan satu lampu kecil dibiarkan menyala dan secarik kertas.'], ['Kertas', '"Titip, ya. Rumahnya tidak jadi dijual. Aku ingat kalian."'], ['', 'Kota Barang Hilang tidak pernah memudar lagi. TAMAT. Terima kasih sudah bermain!']],
};
const PHOTOS = [
  'Foto atap kotak korek. Di baliknya: "Menara Sena, tinggi 4 lantai. Dilarang masuk kecuali teman."', 'Foto rak buku. Seorang anak kecil tertidur di antara dua ensiklopedia.',
  'Foto cangkir retak. "Jangan dibuang, ini cangkir Ayah."', 'Foto laci terbuka. "Kalau takut gelap, hitung sampai sepuluh. Lampunya nanti nyala."',
  'Foto kucing memakai satu kaus kaki. Kaus kaki satunya tidak pernah ketemu.', 'Foto keluarga menari di depan radio. Semuanya buram karena tertawa.',
  'Foto hari pindahan. Seorang anak menoleh ke arah dinding, seperti mendengar sesuatu.', 'Foto menara balok. "Nanti kalau sudah besar, aku balik lagi ke sini."',
];
PHOTOS.forEach((text, i) => { LINES[`kenangan${i}`] = [['Foto lama', text]]; });

/** Percakapan yang cocok dengan progres sekarang: { key, set, coins }. */
export function talkOf(who, f) {
  if (who === 'weker') return { key: f.ratu ? 'weker6' : f.pasang ? 'weker5' : f.ketapel ? 'weker4' : hands(f) ? 'weker3' : f.temu ? 'weker2' : 'weker1', set: f.temu ? null : 'temu' };
  const [item, prize] = { teko: ['tutup', 'detik'], bantal: ['benang', 'pendek'], radio: ['antena', 'panjang'] }[who];
  const step = !f.temu ? 0 : f[prize] ? 3 : f[item] ? 2 : 1;
  return { key: `${who}${step}`, set: step === 2 ? prize : null, coins: step === 2 ? 80 : 0 };
}
