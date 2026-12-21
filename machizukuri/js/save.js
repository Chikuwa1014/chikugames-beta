/* 荒野開拓記（仮） — 保存・読み込み・古い形からの直し・さいしょから
   保存の形は共通部品の包み { game, v, at, data }（CG.save.wrap）。data の形は CLAUDE.md の 4 章（版 2：land と区画ごとの chunks）。
   保存の形を変えたら MZ.SAVE_V を上げ、MZ.migrate[古い版] に「その版 → 次の版」へ直す関数を足す。 */
(function () {
  const MZ = window.MZ, T = MZ.T;

  /* 古い形から 1 つずつ新しい形へ直す表。migrate[古い版] は、その版の data を次の版の data へ直す（元の物は書きかえない） */
  MZ.migrate = {
    /* 版 1 → 版 2：持っている区画 land を足す（"0,0" だけ）。建物の座標・taken の番号・timers・nextId は、区画 "0,0" の中の意味が同じなので触らない */
    1: d => {
      const c = JSON.parse(JSON.stringify(d));
      if (!c || !c.chunks || !c.chunks['0,0']) return c;   // 壊れている物は normalize が弾く
      c.land = ['0,0'];
      c.chunks = { '0,0': c.chunks['0,0'] };               // ほかの区画があっても捨てる
      return c;
    },
    /* 版 2 → 版 3：持ち物にコンクリート 0 を足すだけ（建物・採った物・時間・番号・持っている区画は触らない）。
       古い JS が新しい保存（コンクリート・新しい建物）を読んで捨てて上書きしないように、版だけ上げるための直し */
    2: d => {
      const c = JSON.parse(JSON.stringify(d));
      if (!c || typeof c !== 'object') return c;
      if (!c.inv || typeof c.inv !== 'object') c.inv = {};
      if (c.inv.concrete === undefined) c.inv.concrete = 0;
      return c;
    },
    /* 版 3 → 版 4（β0.5.0）：持ち物に鋼材 0・ガラス 0 を足すだけ（建物・採った物・時間・番号・持っている区画は触らない）。
       古い JS が新しい保存（鋼材・ガラス・自転車・都市の建物）を読んで捨てて上書きしないように、版だけ上げるための直し */
    3: d => {
      const c = JSON.parse(JSON.stringify(d));
      if (!c || typeof c !== 'object') return c;
      if (!c.inv || typeof c.inv !== 'object') c.inv = {};
      if (c.inv.steel === undefined) c.inv.steel = 0;
      if (c.inv.glass === undefined) c.inv.glass = 0;
      return c;
    },
    /* 版 4 → 版 5（β0.6.0）：今のところ何も足さない（形は変えない。大都市の建物は今の一覧、自動車 tools.car は道具の欄）。
       古い JS が新しい保存（大都市の建物・自動車）を読んで捨てて上書きしないように、版だけ上げるための直し */
    4: d => JSON.parse(JSON.stringify(d)),
    /* 版 5 → 版 6（β0.6.1）：形は変えない（高速道路の部品は区画の layers.over に、建物と同じ { id, t, x, z, r } で入る）。
       古い JS が新しい保存（高速道路）を読んで捨てて上書きしないように、版だけ上げるための直し */
    5: d => JSON.parse(JSON.stringify(d)),
    /* 版 6 → 版 7（β0.6.2）：形は変えない（分かれ道 hwyfork・インターチェンジ hwyic も layers.over の { id, t, x, z, r }）。
       古い JS が新しい保存（分かれ道・インターチェンジ）を読んで捨てて上書きしないように、版だけ上げるための直し */
    6: d => JSON.parse(JSON.stringify(d)),
    /* 版 7 → 版 8（β0.6.3）：線の並び data.lines（色・車両基地の id・駅の id の順）を空で足す。線路・地下のホームは区画ごとの layers.under（空のまま）。
       古い JS が新しい保存（地下鉄）を読んで捨てて上書きしないように、版を上げる */
    7: d => { const c = JSON.parse(JSON.stringify(d)); if (c && typeof c === 'object' && !Array.isArray(c.lines)) c.lines = []; return c; }
  };

  /* さいしょの状態 */
  MZ.newState = function () {
    const inv = {}; MZ.ITEM_ORDER.forEach(k => { inv[k] = 0; });
    return {
      player: { x: 3.5, z: -7, yaw: 0.2, pitch: 0, view: 1 },
      inv, tools: { axe: 1, pick: 1 },
      pop: 0, stage: 0,
      timers: { migrate: 0, jobs: {} },
      nextId: 2,
      land: ['0,0'],
      lines: [],
      chunks: { '0,0': { layers: { ground: [{ id: 1, t: 'hut', x: 59, z: 59, r: 0 }], under: [], over: [] }, taken: {} } }
    };
  };

  const num = v => typeof v === 'number' && isFinite(v);
  /* 持っている区画の四角（世界の座標）を m だけ内へ寄せた四角のうち、点にいちばん近い点（world.js の W.clampLand と同じ考え。
     save.js は world.js より前に読まれるので、ここに小さく書く） */
  function clampToLand(land, x, z, m) {
    const CH = T.chunk * T.cell;
    let bd = Infinity, bx = x, bz = z;
    land.forEach(k => {
      const c = k.indexOf(','), x0 = +k.slice(0, c) * CH - CH / 2 + m, z0 = +k.slice(c + 1) * CH - CH / 2 + m;
      const px = Math.max(x0, Math.min(x0 + CH - 2 * m, x)), pz = Math.max(z0, Math.min(z0 + CH - 2 * m, z));
      const dd = (px - x) * (px - x) + (pz - z) * (pz - z);
      if (dd < bd) { bd = dd; bx = px; bz = pz; }
    });
    return [bx, bz];
  }
  /* 読み込んだ中身を調べて、足りない所を補う。おかしければ null（版 2 の形） */
  function normalize(d) {
    try {
      const s = MZ.newState(), p = d.player || {};
      if (!num(p.x) || !num(p.z)) return null;
      /* 1. 持っている区画：配列で、"0,0" が入っていること。cx・cz が −1〜1 の物だけ残し、重なりを除き、"0,0" を先頭にする */
      if (!Array.isArray(d.land)) return null;
      const lh = (T.span - 1) / 2, seen = new Set();
      d.land.forEach(k => {
        if (typeof k !== 'string' || !/^-?\d+,-?\d+$/.test(k)) return;
        const c = k.indexOf(','), cx = +k.slice(0, c), cz = +k.slice(c + 1);
        if (cx < -lh || cx > lh || cz < -lh || cz > lh) return;
        seen.add(cx + ',' + cz);
      });
      if (!seen.has('0,0')) return null;
      const land = ['0,0'].concat([...seen].filter(k => k !== '0,0'));
      /* 主人公の場所：持っている区画の四角を 0.5 内へ寄せた四角のいちばん近い点へ（"0,0" だけなら ±119.5） */
      const pc = clampToLand(land, p.x, p.z, 0.5);
      Object.assign(s.player, { x: pc[0], z: pc[1], yaw: num(p.yaw) ? p.yaw : 0, pitch: num(p.pitch) ? p.pitch : 0, view: p.view === 3 ? 3 : 1 });
      MZ.ITEM_ORDER.forEach(k => { if (num(d.inv[k]) && d.inv[k] >= 0) s.inv[k] = Math.floor(d.inv[k]); });
      ['axe', 'pick'].forEach(k => { if (num(d.tools[k])) s.tools[k] = Math.max(0, Math.min(3, Math.floor(d.tools[k]))); });
      /* 自転車（β0.5.0 区切り 3 で作る）：持っていれば 1。無い保存は持たない（tools に bike の欄を作らない）。乗っているかは保存しない */
      if (num(d.tools.bike) && d.tools.bike >= 1) s.tools.bike = 1;
      /* 馬（β0.5.1。厩舎を建てると 1 頭）：自転車と同じ。乗っているかは保存しない */
      if (num(d.tools.horse) && d.tools.horse >= 1) s.tools.horse = 1;
      /* 自動車（β0.6.0。自動車の販売店を建てると 1 台）：馬と同じ。乗っているか・止めた場所は保存しない（つづきからは販売店の前） */
      if (num(d.tools.car) && d.tools.car >= 1) s.tools.car = 1;
      s.pop = num(d.pop) ? Math.max(0, Math.floor(d.pop)) : 0;
      s.stage = num(d.stage) ? Math.max(0, Math.min(MZ.STAGES.length - 1, Math.floor(d.stage))) : 0;
      s.timers.migrate = num(d.timers.migrate) ? d.timers.migrate : 0;
      Object.keys(d.timers.jobs || {}).forEach(k => { if (num(d.timers.jobs[k])) s.timers.jobs[k] = d.timers.jobs[k]; });
      /* 2. 区画：land に無い区画のデータは捨て、land にあって無い区画は空で作る。"0,0" の ground が配列でなければ壊れている */
      if (!d.chunks || !d.chunks['0,0'] || !d.chunks['0,0'].layers || !Array.isArray(d.chunks['0,0'].layers.ground)) return null;
      const arr = v => Array.isArray(v) ? v : [];
      const src = {};
      land.forEach(k => {
        const c = d.chunks[k], L = (c && c.layers) || {};
        src[k] = { ground: arr(L.ground), under: arr(L.under), over: arr(L.over), taken: (c && c.taken) || {} };
      });
      /* 3. 建物：全体の used と ids で調べる。小屋を先に（小屋は "0,0" にしか無い）、そのあと区画の順・配列の順。
         捨てる物：知らない種類・id・x・z が整数でない・id の重なり・x,z が 0〜119 の外・使うマスが持っている土地の外・重なり */
      const N = T.chunk, GN = N * T.span, G0 = -N * (T.span - 1) / 2, landSet = new Set(land);
      const used = new Uint8Array(GN * GN), ids = new Set(), okB = new Set();
      let maxId = 1;
      const accept = (b, key) => {
        if (!b || !MZ.BUILDS[b.t] || !Number.isInteger(b.id) || !Number.isInteger(b.x) || !Number.isInteger(b.z) || ids.has(b.id)) return;
        if (b.x < 0 || b.z < 0 || b.x >= N || b.z >= N) return;
        const w = MZ.BUILDS[b.t].w, c = key.indexOf(','), gx = +key.slice(0, c) * N + b.x, gz = +key.slice(c + 1) * N + b.z, cells = [];
        for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
          const x = gx + i, z = gz + j;
          if (!landSet.has(Math.floor(x / N) + ',' + Math.floor(z / N))) return;
          const ci = (z - G0) * GN + (x - G0);
          if (used[ci]) return;
          cells.push(ci);
        }
        cells.forEach(ci => { used[ci] = 1; });
        ids.add(b.id); maxId = Math.max(maxId, b.id); okB.add(b);
      };
      src['0,0'].ground.forEach(b => { if (b && b.t === 'hut') accept(b, '0,0'); });
      land.forEach(k => src[k].ground.forEach(b => { if (!okB.has(b)) accept(b, k); }));
      /* 3b. 高架の部品（layers.over）：知らない種類・番号の重なり・場所が整数でない・土地の外・高架どうしの重なり・下に置けない建物の上（under の無い建物）・坂の低い所の下に建物がある物を捨てる（高架のほうを捨てる） */
      const H = MZ.HWY, ov = new Uint8Array(GN * GN), gcell = new Array(GN * GN), okO = new Set();
      land.forEach(k => src[k].ground.forEach(b => {
        if (!okB.has(b)) return;
        const w = MZ.BUILDS[b.t].w, c = k.indexOf(','), gx = +k.slice(0, c) * N + b.x, gz = +k.slice(c + 1) * N + b.z;
        for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) gcell[(gz + j - G0) * GN + (gx + i - G0)] = b;
      }));
      land.forEach(k => src[k].over.forEach(b => {
        if (!b || !MZ.BUILDS[b.t] || !MZ.BUILDS[b.t].over || !Number.isInteger(b.id) || !Number.isInteger(b.x) || !Number.isInteger(b.z) || ids.has(b.id)) return;
        if (b.x < 0 || b.z < 0 || b.x >= N || b.z >= N) return;
        const r = ((b.r | 0) % 4 + 4) % 4, c = k.indexOf(','), gx = +k.slice(0, c) * N + b.x, gz = +k.slice(c + 1) * N + b.z, cells = [];
        const cs = H.cells(b.t, r), low = new Set(H.lowCells(b.t, r).map(q => q[0] + ',' + q[1]));
        for (const q of cs) {
          const x = gx + q[0], z = gz + q[1];
          if (!landSet.has(Math.floor(x / N) + ',' + Math.floor(z / N))) return;
          const ci = (z - G0) * GN + (x - G0);
          if (ov[ci]) return;
          const g = gcell[ci];
          if (g && (!MZ.BUILDS[g.t].under || low.has(q[0] + ',' + q[1]))) return;
          cells.push(ci);
        }
        for (const q of low) { const p = q.split(','); if (gcell[(gz + +p[1] - G0) * GN + (gx + +p[0] - G0)]) return; }
        cells.forEach(ci => { ov[ci] = 1; });
        ids.add(b.id); maxId = Math.max(maxId, b.id); okO.add(b);
      }));
      /* 3c. 地下鉄（β0.6.3）：駅のホーム（地下の四角）が土地の外・ほかのホーム・車両基地と重なる駅と、重なる車両基地を捨てる（id の順）。
         線 lines は、車両基地・駅が残っている物だけ（駅は並びの途中でとぎれたらそこまで）。線路は線の色・着く駅・始まりが合う物だけ。ホームは駅ごとに作り直す */
      const M = MZ.metro, subB = [], rects = [];
      land.forEach(k => src[k].ground.forEach(b => {
        if (!okB.has(b)) return; const d = MZ.BUILDS[b.t]; if (d.sub !== 'station' && d.sub !== 'depot') return;
        const c = k.indexOf(','); subB.push({ b, k, gx: +k.slice(0, c) * N + b.x, gz: +k.slice(c + 1) * N + b.z, r: ((b.r | 0) % 4 + 4) % 4 });
      }));
      subB.sort((a, c) => a.b.id - c.b.id);
      const goodSub = new Map();
      subB.forEach(q => {
        const g = M.geom(q.b.t, q.gx, q.gz, q.r); let ok = true;
        for (let x = g.rect.x0 + 1; x < g.rect.x1 && ok; x += T.cell) for (let z = g.rect.z0 + 1; z < g.rect.z1 && ok; z += T.cell) if (!landSet.has(Math.floor(Math.floor(x / T.cell + N / 2) / N) + ',' + Math.floor(Math.floor(z / T.cell + N / 2) / N))) ok = false;
        if (ok && rects.some(r => M.rectsOverlap(r, g.rect, 0.01))) ok = false;
        if (!ok) { okB.delete(q.b); return; }
        rects.push(g.rect); goodSub.set(q.b.id, { q, g });
      });
      const dOk = new Set(), sOk = new Set();
      goodSub.forEach((v, id) => { (MZ.BUILDS[v.q.b.t].sub === 'depot' ? dOk : sOk).add(id); });
      const lines = [], uC = new Set(), uS = new Set(), uD = new Set(), trOk = [];
      const srcTr = []; land.forEach(k => src[k].under.forEach(u => { if (u && u.t === 'track') srcTr.push(u); }));
      (Array.isArray(d.lines) ? d.lines : []).forEach(l => {
        if (!l || lines.length >= T.subLines || !Number.isInteger(l.c) || l.c < 0 || l.c >= MZ.metro.COLORS.length || uC.has(l.c) || !dOk.has(l.d) || uD.has(l.d)) return;
        const st = []; let prev = l.d;
        for (const id of (Array.isArray(l.s) ? l.s : [])) {
          if (st.length >= T.subStations || !sOk.has(id) || uS.has(id) || st.indexOf(id) >= 0) break;
          const t = srcTr.find(q => q.c === l.c && q.to === id && q.f === prev && Array.isArray(q.pts) && q.pts.length >= 2 && q.pts.length <= 3 && q.pts.every(p => Array.isArray(p) && Number.isInteger(p[0]) && Number.isInteger(p[1])) && !trOk.includes(q));
          if (!t) break;
          trOk.push(t); st.push(id); prev = id;
        }
        uC.add(l.c); uD.add(l.d); st.forEach(id => uS.add(id)); lines.push({ c: l.c, d: l.d, s: st });
      });
      s.lines = lines;
      const underOut = {};
      land.forEach(k => { underOut[k] = []; });
      goodSub.forEach(v => {
        if (MZ.BUILDS[v.q.b.t].sub !== 'station') return;
        const old = land.reduce((a, k) => a || src[k].under.find(u => u && u.t === 'subplat' && u.st === v.q.b.id && Number.isInteger(u.id) && !ids.has(u.id)), null);
        const id = old ? old.id : ++maxId; ids.add(id); maxId = Math.max(maxId, id);
        underOut[v.q.k].push({ id, t: 'subplat', st: v.q.b.id, x: v.q.b.x, z: v.q.b.z, r: v.q.r });
      });
      trOk.forEach(t => {
        if (!Number.isInteger(t.id) || ids.has(t.id)) { t.id = ++maxId; }
        ids.add(t.id); maxId = Math.max(maxId, t.id);
        const key = MZ.chunkOfCell(Math.floor(t.pts[0][0] / T.cell + N / 2), Math.floor(t.pts[0][1] / T.cell + N / 2));
        if (underOut[key.key]) underOut[key.key].push({ id: t.id, t: 'track', c: t.c, f: t.f, to: t.to, x: key.lx, z: key.lz, pts: t.pts.map(p => [p[0], p[1]]) });
      });
      const chunks = {};
      land.forEach(k => {
        const ground = [];
        src[k].ground.forEach(b => {
          if (!okB.has(b)) return;
          const o = { id: b.id, t: b.t, x: b.x, z: b.z, r: ((b.r | 0) % 4 + 4) % 4 };
          if (typeof b.mk === 'string' && MZ.BUILDS[b.t].craft && MZ.BUILDS[b.t].craft.indexOf(b.mk) >= 0) o.mk = b.mk;   // 工房のえらび（その建物の craft の中の物だけ残す）
          ground.push(o);
        });
        /* 6. taken：値が数のキーだけ残す（番号の範囲は W.applyTaken が見る） */
        const tk = {}; Object.keys(src[k].taken).forEach(q => { if (num(src[k].taken[q])) tk[q] = src[k].taken[q]; });
        chunks[k] = { layers: { ground, under: underOut[k], over: src[k].over.filter(b => okO.has(b)).map(b => ({ id: b.id, t: b.t, x: b.x, z: b.z, r: ((b.r | 0) % 4 + 4) % 4 })) }, taken: tk };
      });
      /* 4. 小屋が 1 つも無ければ壊れている */
      if (!chunks['0,0'].layers.ground.some(b => b.t === 'hut')) return null;
      s.land = land; s.chunks = chunks;
      /* 7. nextId */
      s.nextId = Math.max(num(d.nextId) ? d.nextId : 2, maxId + 1);
      return s;
    } catch (e) { return null; }
  }

  /* 読み込む。{ status: 'none' | 'ok' | 'newer' | 'broken', state } */
  MZ.loadSave = function () {
    const box = CG.ls.getJSON(MZ.SAVE_KEY, null);
    if (box === null) return { status: CG.ls.get(MZ.SAVE_KEY, null) === null ? 'none' : 'broken' };
    if (!box || box.game !== MZ.GAME || !num(box.v) || !box.data || typeof box.data !== 'object') return { status: 'broken' };
    if (box.v > MZ.SAVE_V) return { status: 'newer' };
    let d = box.data;
    for (let v = box.v; v < MZ.SAVE_V; v++) {
      if (!MZ.migrate[v]) return { status: 'broken' };
      try { d = MZ.migrate[v](d); } catch (e) { return { status: 'broken' }; }
    }
    const s = normalize(d);
    /* migrated：今の版より古い保存を読んで直した（古い街への知らせを 1 回出すため。保存には何も足さない。このあと保存すると今の版になるので、次からは出ない）。
       from：読んだ保存の版（知らせの出し分け。migrateNote） */
    return s ? { status: 'ok', state: s, migrated: box.v < MZ.SAVE_V, from: box.v } : { status: 'broken' };
  };

  /* 古い街（版 3 以下の保存を直して読んだ）への知らせ：もう都市以上なら都市の banner（版 1〜3 のどれでも。使えるようになった物が全部入っている）。
     そうでなくて版 3 なら何も出さない（β0.4.0 で町・村の知らせはもう出ている。2 回出さない）。版 2 以下（from が無いときも）は、町以上なら町の banner、村なら「鉱山が作れるようになった」。それより前の段階は何も出さない（空） */
  MZ.migrateNote = function (state, from) {
    if (from >= 4) return '';   // 版 4 の保存（β0.5.x）は、町・都市の知らせはもう出ている（大都市の知らせは metroNote）
    if (state.stage >= T.cityStage) return MZ.STAGES[T.cityStage].banner;
    if (from === 3) return '';
    if (state.stage >= T.townStage) return MZ.STAGES[T.townStage].banner;
    if (state.stage >= T.villageStage) return MZ.BUILDS.mine.name + 'が作れるようになった';
    return '';
  };

  /* β0.5.1：もう町以上の街（版 4 の保存）を読んだとき、1 回だけ出す知らせ「厩舎と乗合馬車の停留所が建てられるようになった」。
     保存データには何も足さず、別のキー（localStorage の machizukuri-note-b051）で 1 回だけにする。出すのは、段階が町以上で、馬も厩舎も無い街だけ
     （馬か厩舎が有れば出さない。古い街への別の知らせ shown を出したときも出さない）。段階が町より前の街は何もせず、キーも書かない（町になったときの banner に入っている）。
     「つづきから」のときだけ呼ぶ（さいしょからは呼ばない）。出すなら文を、出さないなら '' を返す */
  MZ.NOTE_B051 = 'machizukuri-note-b051';
  MZ.stableNote = function (state, shown) {
    if (!state || state.stage < T.townStage) return '';
    if (CG.ls.get(MZ.NOTE_B051, null) !== null) return '';
    CG.ls.set(MZ.NOTE_B051, '1');
    const has = state.chunks && Object.keys(state.chunks).some(k => state.chunks[k].layers.ground.some(b => b.t === 'stable'));
    if (shown || state.tools.horse >= 1 || has) return '';
    return MZ.BUILDS.stable.name + 'と' + MZ.BUILDS.horsestop.name + 'が建てられるようになった';
  };

  /* β0.6.0：もう大都市の街（版 4 の保存。β0.5.x で人口 5000 に届いた街）を読んだとき、1 回だけ出す知らせ「高層ビル・自動車などが建てられるようになった」。
     β0.5.1 の stableNote と同じ形：保存データには何も足さず、別のキー（machizukuri-note-b060）で 1 回だけにする。段階が大都市より前の街は何もせず、キーも書かない
     （大都市になったときの banner に入っている）。自動車（tools.car）か販売店がもう有る街、古い街への別の知らせ shown を出した街には出さない（印だけ付ける）。
     「つづきから」のときだけ呼ぶ */
  MZ.NOTE_B060 = 'machizukuri-note-b060';
  MZ.metroNote = function (state, shown) {
    if (!state || state.stage < T.metroStage) return '';
    if (CG.ls.get(MZ.NOTE_B060, null) !== null) return '';
    CG.ls.set(MZ.NOTE_B060, '1');
    const has = state.chunks && Object.keys(state.chunks).some(k => state.chunks[k].layers.ground.some(b => b.t === 'dealer' || b.t === 'skyapt'));
    if (shown || state.tools.car >= 1 || has) return '';
    return '高層ビル・自動車などが建てられるようになった';
  };

  /* β0.6.1：もう大都市の街（β0.6.0 までで人口 5000 に届いた街）を読んだとき、1 回だけ出す知らせ「高速道路が建てられるようになった」。別のキー（machizukuri-note-b061）で 1 回だけ。
     段階が大都市より前は何もせず印も付けない。高速道路がもうある街・別の知らせ shown を出した街には印だけ付ける。「つづきから」のときだけ呼ぶ */
  MZ.NOTE_B061 = 'machizukuri-note-b061';
  MZ.hwyNote = function (state, shown) {
    if (!state || state.stage < T.metroStage) return '';
    if (CG.ls.get(MZ.NOTE_B061, null) !== null) return '';
    CG.ls.set(MZ.NOTE_B061, '1');
    const has = state.chunks && Object.keys(state.chunks).some(k => (state.chunks[k].layers.over || []).length > 0);
    if (shown || has) return '';
    return '高速道路が建てられるようになった';
  };

  /* β0.6.2：もう大都市の街を読んだとき、1 回だけ出す知らせ「分かれ道とインターチェンジが建てられるようになった」。別のキー（machizukuri-note-b062）で 1 回だけ。
     段階が大都市より前は何もせず印も付けない。分かれ道・インターチェンジがもうある街・別の知らせ shown を出した街には印だけ付ける。「つづきから」のときだけ呼ぶ */
  MZ.NOTE_B062 = 'machizukuri-note-b062';
  MZ.forkNote = function (state, shown) {
    if (!state || state.stage < T.metroStage) return '';
    if (CG.ls.get(MZ.NOTE_B062, null) !== null) return '';
    CG.ls.set(MZ.NOTE_B062, '1');
    const has = state.chunks && Object.keys(state.chunks).some(k => (state.chunks[k].layers.over || []).some(b => b.t === 'hwyfork' || b.t === 'hwyic'));
    if (shown || has) return '';
    return '分かれ道とインターチェンジが建てられるようになった';
  };

  /* β0.6.3：もう大都市の街を読んだとき、1 回だけ出す知らせ「地下鉄が建てられるようになった」。別のキー（machizukuri-note-b063）で 1 回だけ。
     段階が大都市より前は何もせず印も付けない。地下鉄の部品がもうある街・別の知らせ shown を出した街には印だけ付ける。「つづきから」のときだけ呼ぶ */
  MZ.NOTE_B063 = 'machizukuri-note-b063';
  MZ.subNote = function (state, shown) {
    if (!state || state.stage < T.metroStage) return '';
    if (CG.ls.get(MZ.NOTE_B063, null) !== null) return '';
    CG.ls.set(MZ.NOTE_B063, '1');
    const has = state.chunks && Object.keys(state.chunks).some(k => state.chunks[k].layers.ground.some(b => b.t === 'metrodepot' || b.t === 'substation'));
    if (shown || has) return '';
    return '地下鉄（車両基地・駅・線路）が建てられるようになった';
  };

  /* 保存する（新しい版のデータがあるときは上書きしない） */
  MZ.saveNow = function () {
    MZ.saveAcc = 0;
    if (MZ.noSave || !MZ.started || !MZ.state) return false;
    /* 高速道路の上にいるときの保存：地上の出入口の外の場所で保存する（つづきからは降りた姿） */
    const pl = MZ.state.player, oh = MZ.player && MZ.player.onHwy, sp = oh && MZ.town.groundSpot();
    const um = MZ.metro && MZ.metro.mode !== 'surface' && MZ.metro.groundSpot();   // 地下にいるときは、その駅の入口の前で保存する（β0.6.3）
    const bx = pl.x, bz = pl.z; if (sp) { pl.x = sp[0]; pl.z = sp[1]; } else if (um) { pl.x = um.x; pl.z = um.z; }
    const ok = CG.ls.setJSON(MZ.SAVE_KEY, CG.save.wrap(MZ.state, MZ.SAVE_V));
    pl.x = bx; pl.z = bz;
    return ok;
  };

  /* さいしょから：保存を消して、ページを読み直す */
  MZ.resetAll = function () {
    MZ.noSave = true;
    CG.ls.del(MZ.SAVE_KEY);
    location.reload();
  };

  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') MZ.saveNow(); });
  addEventListener('pagehide', () => MZ.saveNow());
})();
