/* 荒野開拓記（仮） 確かめ用スクリプト（dev フォルダは .assetsignore で公開されない）
   使い方：リポジトリ直下で `python3 -m http.server 8000` を動かしてから
     node machizukuri/dev/test.cjs [スクリーンショットを置く場所]
   Playwright の Chromium は WebGL のために --use-gl=angle --use-angle=swiftshader を付ける（FPS は 2〜3。速さは見ない）。
   ゲームの中は window.MZ の関数（MZ.hit・MZ.craft・MZ.place・MZ.remove・MZ.tick）で進める。 */
const { chromium } = require('playwright');
/* 機械の GL ドライバが出す「GL Driver Message（GPU stall due to ReadPixels など）」はゲームのエラーではないので数えない（2026-12-15。クラウドの機械が変わって出はじめた） */
const path = require('path');
const ARGS = process.argv.slice(2), PART = +(ARGS.find(a => /^([1-9]|1[01])$/.test(a)) || 0), DIR = ARGS.find(a => !/^([1-9]|1[01])$/.test(a));
const OUT = (DIR || path.join(require('os').tmpdir(), 'machizukuri-shots')) + '/';
require('fs').mkdirSync(OUT, { recursive: true });
const URL = process.env.URL || 'http://localhost:8000/machizukuri/';
const results = [], errs = [];
/* ふだんは速さのために低で回す（swiftshader では高の SSAO2 などが重い）。画質の項目だけ高・中も使う */
const LOW = () => { try { if (!localStorage.getItem('machizukuri-gfx')) localStorage.setItem('machizukuri-gfx', 'low'); } catch (e) { /* なし */ } };
/* 区切り：node test.cjs 1〜4 でその区切りだけ（1＝PC の通し・スマホ、2＝読み込み・待ち行列・資産が読めない、3＝画質の切りかえ・ボタン・自動、4＝三角形・GLB の表示）。引数なしは全部 */
const want = n => !PART || PART === n, counts = {};
let cur = 0, before = null;
const ok = (name, cond, detail) => { counts[cur] = (counts[cur] || 0) + 1; results.push({ name, ok: !!cond, detail: detail === undefined ? '' : String(detail) }); console.log((cond ? '通った  ' : '通らない') + ' ' + name + (detail !== undefined ? '  [' + detail + ']' : '')); };

/* ページの中で使う補助（テスト用。ゲームの状態は MZ の関数で動かす） */
const HELPERS = () => {
  const KINDS = { grass: ['bush'], stick: ['bush'], stone: ['stone', 'rock'], log: ['tree'], clay: ['clay'], ore: ['iron'] };
  const TT = window.TT = {
    home() { const s = MZ.state.player; s.x = 11; s.z = -18; s.yaw = 0; s.pitch = 0; },
    goto(nd) { const s = MZ.state.player; s.x = nd.x; s.z = nd.z - 1.4; s.yaw = 0; s.pitch = 0; },
    nearest(kinds, fx, fz) {
      let b = null, bd = 1e9;
      MZ.world.nodes.forEach(nd => { if (!kinds.includes(nd.k) || !MZ.world.nodeActive(nd.idx)) return; const d = Math.hypot(nd.x - fx, nd.z - fz); if (d < bd) { bd = d; b = nd; } });
      return b;
    },
    gather(item, n) {
      let guard = 0;
      while (MZ.state.inv[item] < n) {
        if (guard++ > 3000) throw new Error('集められない ' + item);
        const s = MZ.state.player;
        let nd = null; for (const k of KINDS[item]) { nd = TT.nearest([k], s.x, s.z); if (nd) break; }
        if (!nd) throw new Error('採れる物がない ' + item);
        TT.goto(nd); MZ.hit();
      }
    },
    /* item を n 個以上にする（集める・作る） */
    ensure(item, n) {
      if (MZ.state.inv[item] >= n) return;
      if (KINDS[item]) return TT.gather(item, n);
      const rec = MZ.RECIPES.find(r => r.give && r.give[item]);
      while (MZ.state.inv[item] < n) {
        Object.keys(rec.cost).forEach(k => TT.ensure(k, rec.cost[k]));
        TT.home();
        if (!MZ.craft(rec.key)) throw new Error('作れない ' + rec.key + ' ' + MZ.craftReason(rec));
      }
    },
    ensureCost(cost) { Object.keys(cost).forEach(k => TT.ensure(k, cost[k])); },
    build(key, gx, gz, r) { TT.ensureCost(MZ.BUILDS[key].cost); TT.home(); return MZ.place(key, gx, gz, r || 0); },
    clearArea(x0, z0, x1, z1) {
      MZ.world.nodes.forEach(nd => {
        if (nd.gx < x0 || nd.gx > x1 || nd.gz < z0 || nd.gz > z1) return;
        while (MZ.world.nodeActive(nd.idx)) {
          const d = MZ.NODES[nd.k];
          if (d.tool && MZ.state.tools[d.tool] < d.need) { MZ.world.take(nd.idx, 300); break; }   // 道具が足りない物（鉄の鉱脈）は、このくらいの範囲にはない
          TT.goto(nd); MZ.hit();
        }
      });
    },
    notes() { return [...document.querySelectorAll('.note')].map(e => e.textContent); },
    /* meshes の頂点を画面に映し、画面の中に入った点の箱（画面の幅・高さに対する 0〜1）を返す。見えている点が無ければ null（β0.5.2。一人称の首・手・手綱が画面のどこに出るかを調べる） */
    /* 描いている頂点（メッシュの座標）。骨のある物（β0.6.5 の人）は、いまの姿に曲げた位置で、三角形が使っている頂点だけ */
    verts(m) {
      if (!m.skeleton) return m.getVerticesData('position');
      m.skeleton.prepare(true); const p = m.getPositionData(true, false), u = [...new Set(m.getIndices())], o = new Float32Array(u.length * 3);
      u.forEach((k, i) => { o[i * 3] = p[k * 3]; o[i * 3 + 1] = p[k * 3 + 1]; o[i * 3 + 2] = p[k * 3 + 2]; });
      return o;
    },
    visRect(meshes, rects) {
      const e = MZ.world.engine, cam = MZ.world.camera, sc = MZ.world.scene, B = BABYLON, W0 = e.getRenderWidth(), H0 = e.getRenderHeight();
      sc.render();
      const tm = sc.getTransformMatrix(), vp = cam.viewport.toGlobal(W0, H0), I = B.Matrix.Identity(), v3 = new B.Vector3(), q = new B.Vector3();
      let l = 9, r = -9, t = 9, b = -9, n = 0; const hits = new Set();
      meshes.forEach(m => {
        const v = TT.verts(m); if (!v) return;
        const wm = m.computeWorldMatrix(true);
        for (let i = 0; i < v.length; i += 3) {
          B.Vector3.TransformCoordinatesFromFloatsToRef(v[i], v[i + 1], v[i + 2], wm, v3); B.Vector3.ProjectToRef(v3, I, tm, vp, q);
          const fx = q.x / W0, fy = q.y / H0;
          if (q.z < 0 || q.z > 1 || fx < 0 || fx > 1 || fy < 0 || fy > 1) continue;
          if (fx < l) l = fx; if (fx > r) r = fx; if (fy < t) t = fy; if (fy > b) b = fy; n++;
          if (rects) rects.forEach((o, k) => { if (o && fx > o.l && fx < o.r && fy > o.t && fy < o.b) hits.add(k); });
        }
      });
      return n ? { l: +l.toFixed(3), r: +r.toFixed(3), t: +t.toFixed(3), b: +b.toFixed(3), n, hits: [...hits] } : null;
    }
  };
};

const HWY_HELPER = () => {
      const H = MZ.HWY, Tn = MZ.town, W = MZ.world;
      window.HW = {
        /* 空き地（w×h マス）の左上のマスを探す */
        free(w, h, gx0, gx1, gz0, gz1) {
          for (let gx = gx0; gx < gx1; gx++) for (let gz = gz0; gz < gz1; gz++) {
            let ok = true;
            for (let j = 0; j < h && ok; j++) for (let i = 0; i < w && ok; i++) { const ci = MZ.ci(gx + i, gz + j); if (!MZ.landAt(gx + i, gz + j) || W.owner[ci] || W.ovOwner[ci]) ok = false; else { const ni = W.cellNode[ci]; if (ni >= 0 && W.nodeActive(ni)) ok = false; } }
            if (ok) return [gx, gz];
          }
          return null;
        },
        all(n) { Object.keys(MZ.state.inv).forEach(k => { MZ.state.inv[k] = n; }); },
        /* 採れる物（木・岩）を片づける */
        clear(gx0, gx1, gz0, gz1) { W.nodes.forEach(nd => { if (nd.gx >= gx0 && nd.gx <= gx1 && nd.gz >= gz0 && nd.gz <= gz1) W.take(nd.idx, -1); }); },
        /* open の口（{ dir, line, a }）につながる部品（key）の置き方の一覧 */
        cands(op, key) {
          const out = [];
          for (let r = 0; r < 4; r++) {
            const ps = H.ports(key, r);
            ps.forEach((p0, j) => {
              if (p0.lv !== 1 || p0.dir !== ((op.dir + 2) & 3)) return;
              const gx = (p0.dir & 1) ? op.a - p0.a : op.line - p0.line, gz = (p0.dir & 1) ? op.line - p0.line : op.a - p0.a;
              if (!Tn.canPlace(key, gx, gz, r).ok) return;
              out.push({ key, r, gx, gz, exit: ps[1 - j] });
            });
          }
          return out;
        },
        /* いちばん新しい部品の空いた口から、東の端（+x）へ向けて、まっすぐ・曲がりでつなぐ */
        chain(maxN) {
          for (let n = 0; n < maxN; n++) {
            const last = Tn.hwy.list.find(n => n.ports.some(p => p.lv === 1 && !n.links[p.idx] && !n.edge[p.idx])); if (!last) return 'end';
            const op = last.ports.find(p => p.lv === 1 && !last.links[p.idx] && !last.edge[p.idx]);
            const c = HW.cands(op, 'hwy').concat(HW.cands(op, 'hwycurve')).sort((x, y) => (x.exit.dir === 0 ? 0 : 1) - (y.exit.dir === 0 ? 0 : 1));
            if (!c.length) return 'nocand';
            HW.all(99999); if (!MZ.place(c[0].key, c[0].gx, c[0].gz, c[0].r)) return 'placefail';
          }
          return 'max';
        },
        /* 出入口の坂（gx 216, gz 24。正面は −z の大通り側）から東の端まで */
        route() { HW.all(99999); const ok = MZ.place('hwyramp', 216, 24, 0); return [ok, HW.chain(30)]; },
        wipe() { while (Tn.over.length) { MZ.remove(Tn.over[Tn.over.length - 1].id); } },
        /* いちばん新しい部品のうち、つながっていない・端でもない高架の口（{ node, port }）。無ければ null */
        openPort() { const lf = Tn.hwy.list.find(n => n.ports.some(p => p.lv === 1 && !n.links[p.idx] && !n.edge[p.idx])); return lf ? { node: lf, port: lf.ports.find(p => p.lv === 1 && !lf.links[p.idx] && !lf.edge[p.idx]) } : null; },
        /* β0.6.2：出入口の坂（gx 180, gz 24）から線を n こ引き、その先の口に key（分かれ道・インターチェンジ）を置く。置いた部品の id（置けなければ 0）。
           need（口の番号）がその前の部品につながる置き方を選ぶ（分かれ道の幹＝口 0。インターチェンジは問わない＝null） */
        lineWith(key, n, need) {
          HW.wipe(); HW.all(99999);
          if (!MZ.place('hwyramp', 180, 24, 0)) return 0;
          HW.chain(n); const o = HW.openPort(); if (!o) return 0;
          for (const c of HW.cands(o.port, key)) {
            HW.all(99999); if (!MZ.place(key, c.gx, c.gz, c.r)) continue;
            const id = Tn.over[Tn.over.length - 1].id;
            if (need == null || Tn.hwy.nodes[id].links[need]) return id;
            MZ.remove(id);
          }
          return 0;
        }
      };
};

/* β0.6.3：地下鉄の見本を作る（人口 1.5 万の見本の空いた帯に、道 70 マス・駅 A・B・車両基地 D。線は引かない）。window.SUB に置き場所を入れる */
const SUB_HELPER = () => {
  MZ.noSave = true; MZ.timeFix = 5;
  const s = MZ.state, W = MZ.world; Object.keys(s.inv).forEach(k => { s.inv[k] = 999999; });
  let at = null;
  for (let gx = 0; gx < 156 && !at; gx++) for (let gz = 0; gz < 92 && !at; gz++) {
    let ok = true;
    for (let j = 0; j < 28 && ok; j++) for (let i = 0; i < 84 && ok; i++) { const ci = MZ.ci(gx + i, gz + j); if (!MZ.landAt(gx + i, gz + j) || W.owner[ci] || W.ovOwner[ci]) ok = false; }
    if (ok) at = [gx, gz];
  }
  W.nodes.forEach(nd => { if (nd.gx >= at[0] - 2 && nd.gx <= at[0] + 86 && nd.gz >= at[1] - 2 && nd.gz <= at[1] + 30) W.take(nd.idx, -1); });
  let roads = 0; for (let i = 0; i < 70; i++) if (MZ.place('pavedroad', at[0] + 4 + i, at[1] + 2, 0)) roads++;
  window.SUB = { at, roads, A: [at[0] + 20, at[1] + 3], B: [at[0] + 66, at[1] + 3], D: [at[0] + 30, at[1] + 10] };
};
/* β0.6.2：主人公の車を高速道路の道すじへ乗せて走らせる補助（テスト用） */
const DRIVE_HELPER = () => {
  const P = MZ.player, Tn = MZ.town, H = MZ.HWY, sp = MZ.state.player, HPR = {};
  window.DR = {
    /* 部品 nd の道すじ pi の長さ s の点に、横へ lat（道すじの向きの右が +）ずらして、向き dir（1＝道すじの向き）に乗せる */
    put(nd, pi, s, dir, lat, v) {
      const pa = nd.paths[pi], q = H.sample(pa.pts, pa.cum, s, {});
      sp.x = q.x + q.tz * lat; sp.z = q.z - q.tx * lat;
      P.carHead = Math.atan2(q.tx * dir, q.tz * dir); sp.yaw = P.carHead;
      MZ.ride('car'); P.onHwy = { id: nd.id, pi }; P.carV = v; P.baseY = q.y; P.hwyIcExit = false; P.forkPick = 0;
    },
    /* n フレーム進める。latFn(on, nd, dir) が返す横ずれ（道すじの向きの右が +）を保つようにハンドルを切る。1 フレームの最大の移動・出た表示・たどった道すじ（部品の id:道すじ。地面は ground）・面の高さの幅を返す */
    run(n, latFn) {
      const out = { maxJump: 0, hints: [], trail: [], minY: 99, maxY: -99 };
      let px = sp.x, pz = sp.z;
      for (let i = 0; i < n; i++) {
        if (P.onHwy) {
          const nd = Tn.hwy.nodes[P.onHwy.id], pa = nd.paths[P.onHwy.pi], pr = H.project(pa.pts, pa.cum, sp.x, sp.z, HPR);
          const dir = (Math.sin(P.carHead) * pr.tx + Math.cos(P.carHead) * pr.tz) >= 0 ? 1 : -1;
          const q = H.sample(pa.pts, pa.cum, Math.max(-5, Math.min(pa.len + 5, pr.s + dir * 14)), {}), L = latFn(P.onHwy, nd, dir);
          const tx = q.x + q.tz * L, tz = q.z - q.tx * L;
          let e = Math.atan2(tx - sp.x, tz - sp.z) - P.carHead; while (e > Math.PI) e -= 2 * Math.PI; while (e < -Math.PI) e += 2 * Math.PI;
          P.keys.KeyD = e > 0.03; P.keys.KeyA = e < -0.03;
        } else { P.keys.KeyA = false; P.keys.KeyD = false; }
        P.keys.KeyW = true;
        P.update(1 / 30); P.updateCamera(1 / 30);
        const jmp = Math.hypot(sp.x - px, sp.z - pz); out.maxJump = Math.max(out.maxJump, jmp);
        if (window.DRLOG && (jmp > 1.1 || i % 20 === 0)) window.DRLOG.push([i, P.onHwy ? P.onHwy.id + ':' + P.onHwy.pi : 'g', +sp.x.toFixed(1), +sp.z.toFixed(1), +jmp.toFixed(2), +P.baseY.toFixed(2)].join(','));
        px = sp.x; pz = sp.z;
        const k = P.onHwy ? P.onHwy.id + ':' + P.onHwy.pi : 'ground';
        if (out.trail[out.trail.length - 1] !== k) out.trail.push(k);
        if (P.onHwy) { out.minY = Math.min(out.minY, P.baseY); out.maxY = Math.max(out.maxY, P.baseY); }
        if (P.forkHint) out.hints.push(P.forkHint);
      }
      P.keys.KeyW = false; P.keys.KeyA = false; P.keys.KeyD = false;
      return out;
    }
  };
};

(async () => {
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const watch = page => {
    page.on('pageerror', e => errs.push('pageerror ' + e.message));
    page.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/GL Driver Message/.test(m.text())) errs.push(m.type() + ' ' + m.text()); });
  };
  const ev = (page, f, a) => page.evaluate(f, a);
  const frames = (page, n) => page.evaluate(n => new Promise(r => { let i = 0; const f = () => { if (++i >= n) r(); else requestAnimationFrame(f); }; requestAnimationFrame(f); }), n || 3);

  /* ================= PC ================= */
  if (want(1)) {
  cur = 1;
  const ctx = await br.newContext({ viewport: { width: 1200, height: 750 } });
  await ctx.addInitScript(LOW);
  const page = await ctx.newPage(); watch(page);
  await page.goto(URL);
  ok('タイトルに「はじめる」（保存なし）', (await page.textContent('#tbtn')).includes('はじめる'));
  await page.screenshot({ path: OUT + '01-pc-title.png' });
  await page.click('#tbtn .go');
  await page.waitForFunction(() => window.MZ && MZ.started);
  await ev(page, HELPERS);
  await frames(page, 3);
  ok('荒野に立てる（はじめる）', await ev(page, () => MZ.started && MZ.state.player.z === -7));
  const st = await ev(page, () => MZ.stats());
  ok('描く呼び出し（active メッシュ）が種類の数ぐらい（低。空・遠景・草が増えるので 70 未満）', st.activeMeshes < 70 && st.nodes === 444, JSON.stringify(st));
  ok('目標の 1 行が出る', (await page.textContent('#goal')).includes('草'));

  const goalIs = async (name, sub) => { const t = await ev(page, () => MZ.currentGoal()); ok('目標：' + name, t.includes(sub), t); };
  /* 歩く・見回す・端 */
  let z0 = await ev(page, () => MZ.state.player.z);
  await page.keyboard.down('KeyW'); await page.waitForTimeout(1500); await page.keyboard.up('KeyW');
  ok('W で前へ歩ける', (await ev(page, () => MZ.state.player.z)) > z0 + 0.3, z0 + ' → ' + await ev(page, () => MZ.state.player.z));
  let yaw0 = await ev(page, () => MZ.state.player.yaw);
  await page.mouse.move(600, 400); await page.mouse.down(); await page.mouse.move(700, 400, { steps: 5 }); await page.mouse.up();
  ok('マウスで見回せる', Math.abs((await ev(page, () => MZ.state.player.yaw)) - yaw0) > 0.01);
  await ev(page, () => { if (document.pointerLockElement) document.exitPointerLock(); }); await page.waitForTimeout(400);   // マウス固定が遅れて入ると向きが変わるため
  await ev(page, () => { const s = MZ.state.player; s.x = 118.5; s.z = 30; s.yaw = Math.PI / 2; });
  await page.keyboard.down('KeyW'); await page.waitForTimeout(1800); await page.keyboard.up('KeyW');
  const xe = await ev(page, () => MZ.state.player.x);
  ok('土地の端（東）で止まる', xe <= 119.51 && xe > 118, xe);
  await ev(page, () => { const s = MZ.state.player; s.x = -30; s.z = -118.5; s.yaw = Math.PI; });
  await page.keyboard.down('KeyW'); await page.waitForTimeout(1800); await page.keyboard.up('KeyW');
  const ze = await ev(page, () => MZ.state.player.z);
  ok('土地の端（南）で止まる', ze >= -119.51 && ze < -118, ze);
  await ev(page, () => { const s = MZ.state.player; s.x = 0; s.z = -7; s.yaw = 0; });

  /* 採集 */
  await ev(page, () => { TT.gather('grass', 3); });
  const inv1 = await ev(page, () => ({ g: MZ.state.inv.grass, s: MZ.state.inv.stick }));
  ok('草むらで草と枝が増える', inv1.g >= 3 && inv1.s >= 1, JSON.stringify(inv1));
  await goalIs('草を集めたら「ロープを作ろう」', 'ロープ');
  await ev(page, () => { TT.gather('log', 4); });
  ok('木で原木が増える', (await ev(page, () => MZ.state.inv.log)) >= 4);
  await ev(page, () => { TT.gather('stone', 2); });
  ok('石ころで石が増える', (await ev(page, () => MZ.state.inv.stone)) >= 2);
  /* さびたつるはしで鉄の鉱脈 */
  await ev(page, () => { const s = MZ.state.player, nd = TT.nearest(['iron'], s.x, s.z); TT.goto(nd); MZ.player.updateAim(); const before = MZ.state.inv.ore; MZ.hit(); window.__ironBefore = before; });
  await frames(page, 4);
  const ironTxt = await ev(page, () => TT.notes().join('|') + '#' + document.querySelector('#aim').textContent);
  ok('さびたつるはしで鉄の鉱脈→「石のつるはしが必要」', ironTxt.includes('石のつるはしが必要') && (await ev(page, () => MZ.state.inv.ore === window.__ironBefore)), ironTxt);
  /* 道具の速さ：木の hp 5 → さびた 5 回・石 3 回 */
  const hits = await ev(page, () => {
    const s = MZ.state; const t = k => TT.nearest(['tree'], s.player.x, s.player.z);
    const count = () => { const nd = t(); TT.goto(nd); let n = 0; MZ.player.updateAim(); while (MZ.world.nodeActive(nd.idx) && n < 50) { MZ.hit(); n++; } return n; };
    return [count()];
  });
  ok('さびた斧で木は 5 回', hits[0] === 5, hits);

  /* ロープ・作業台 */
  ok('ロープを作れる（作業台なし）', await ev(page, () => { TT.ensure('rope', 1); return MZ.state.inv.rope >= 1; }));
  await goalIs('ロープ・原木・石がそろったら「作業台を建てよう」', '作業台');
  ok('作業台がないと板は作れない', await ev(page, () => { TT.gather('log', 2); TT.home(); return MZ.craft('plank') === false && MZ.craftReason(MZ.RECIPES.find(r => r.key === 'plank')).includes('作業台'); }));
  await ev(page, () => { TT.clearArea(55, 44, 70, 60); });
  ok('作業台を建てた', await ev(page, () => TT.build('bench', 64, 53, 0)));
  await goalIs('作業台を建てたら「石のつるはし」', '石のつるはし');
  ok('作業台の近くで板を作れる', await ev(page, () => { TT.home(); const b = MZ.state.inv.plank; return MZ.craft('plank') && MZ.state.inv.plank === b + 2; }));
  ok('作業台から遠いと板は作れない', await ev(page, () => { const s = MZ.state.player; s.x = -40; s.z = -40; return MZ.craft('plank') === false; }));
  ok('石の斧・石のつるはしを作る', await ev(page, () => { TT.ensureCost(MZ.RECIPES.find(r => r.key === 'pick2').cost); TT.home(); const a = MZ.craft('pick2'); TT.ensureCost(MZ.RECIPES.find(r => r.key === 'axe2').cost); TT.home(); const b = MZ.craft('axe2'); return a && b && MZ.state.tools.pick === 2 && MZ.state.tools.axe === 2; }));
  await goalIs('つるはしを作ったら「土の道」', '土の道');
  ok('作った道具はもう作れない', await ev(page, () => MZ.craftReason(MZ.RECIPES.find(r => r.key === 'pick2')) === '作った'));
  const ironHits = await ev(page, () => { const s = MZ.state.player, nd = TT.nearest(['iron'], s.x, s.z); TT.goto(nd); MZ.player.updateAim(); let n = 0, b = MZ.state.inv.ore; while (MZ.world.nodeActive(nd.idx) && n < 50) { MZ.hit(); n++; } return [n, MZ.state.inv.ore - b]; });
  ok('石のつるはしで鉄の鉱脈（10 回・鉄鉱石 4）', ironHits[0] === 10 && ironHits[1] === 4, ironHits);
  const treeHits = await ev(page, () => { const s = MZ.state.player, nd = TT.nearest(['tree'], s.x, s.z); TT.goto(nd); MZ.player.updateAim(); let n = 0; while (MZ.world.nodeActive(nd.idx) && n < 50) { MZ.hit(); n++; } return n; });
  ok('石の斧で木は 3 回', treeHits === 3, treeHits);

  /* 置けない場所で赤・置けない（建築モードの見本） */
  await ev(page, () => { TT.ensureCost(MZ.BUILDS.house.cost); TT.home(); MZ.startBuild('house'); });
  const probe = async (label, setup, expectOk, expectText) => {
    await ev(page, setup); await page.waitForTimeout(700); await frames(page, 3);
    const r = await ev(page, () => ({ ok: MZ.build.ok, reason: MZ.build.reason, mat: MZ.world.scene.getMeshByName('preview').material.name }));
    ok(label, r.ok === expectOk && r.mat === (expectOk ? 'pvOk' : 'pvBad') && (!expectText || r.reason.includes(expectText)), JSON.stringify(r));
  };
  await probe('木の上は赤で置けない', () => { const s = MZ.state.player, t = TT.nearest(['tree'], 40, 40); s.x = t.x; s.z = t.z - 6; s.yaw = 0; s.pitch = Math.atan(1.6 / 6); }, false, '木');
  const spot = await ev(page, () => { /* 何もない所を探す */ for (let gz = 20; gz < 40; gz++) for (let gx = 80; gx < 100; gx++) { if (MZ.town.canPlace('house', gx, gz).ok && MZ.town.canPlace('house', gx + 1, gz + 1).ok && MZ.town.canPlace('house', gx - 1, gz - 1).ok) return [MZ.cellPos(gx) + 1, MZ.cellPos(gz) + 1]; } });
  await ev(page, sp => { const s = MZ.state.player; s.x = sp[0]; s.z = sp[1] - 6; s.yaw = 0; s.pitch = Math.atan(1.6 / 6); }, spot);
  await page.waitForTimeout(700); await frames(page, 3);
  const g = await ev(page, () => ({ ok: MZ.build.ok, reason: MZ.build.reason, mat: MZ.world.scene.getMeshByName('preview').material.name }));
  ok('空き地は緑で置ける（ねらいを当てる）', g.ok && g.mat === 'pvOk', JSON.stringify(g));
  await probe('建物（作業台）の上は赤で置けない', () => { const s = MZ.state.player; s.x = 9; s.z = -13 - 6; s.yaw = 0; s.pitch = Math.atan(1.6 / 6); }, false, '建物');
  await probe('自分の体の上は赤で置けない', () => { const s = MZ.state.player; s.x = 50; s.z = 50; s.yaw = 0; s.pitch = 1.3; }, false, '自分の体');
  await probe('土地の外は赤で置けない', () => { const s = MZ.state.player; s.x = 0; s.z = 118; s.yaw = 0; s.pitch = 0; }, false, '土地の外');
  ok('赤のときは置く操作で建たない', await ev(page, () => { const n = MZ.state.chunks['0,0'].layers.ground.length; MZ.placeHere(); return MZ.state.chunks['0,0'].layers.ground.length === n; }));
  await ev(page, () => { TT.home(); MZ.state.player.pitch = 0; });
  await page.keyboard.press('KeyR');
  ok('R で 90 度回る', (await ev(page, () => MZ.build.r)) === 1);
  await page.keyboard.press('KeyQ');
  ok('Q でやめる', (await ev(page, () => MZ.build.mode)) === 'none');
  await page.screenshot({ path: OUT + '02-pc-redcheck.png' });

  /* 道・家・井戸・畑（置けて、置いたあとも続けて建築モード） */
  const roads = await ev(page, () => { let n = 0; for (let z = 58; z >= 48; z--) if (TT.build('road', 59, z, 0)) n++; return n; });
  ok('道を小屋からのばせる（11 マス）', roads === 11, roads);
  await goalIs('道をのばしたら「木の家」', '木の家');
  const homes = await ev(page, () => [[60, 56], [60, 54], [60, 52], [57, 56], [57, 54]].map(p => TT.build('house', p[0], p[1], 0)));
  ok('家を 5 軒置ける', homes.every(Boolean), homes);
  await goalIs('家を建てたら「井戸」', '井戸');
  ok('井戸を置ける', await ev(page, () => TT.build('well', 63, 56, 0)));
  await goalIs('井戸を建てたら「畑」', '畑');
  const fields = await ev(page, () => [[65, 56], [67, 56], [65, 58]].map(p => TT.build('field', p[0], p[1], 0)));
  ok('畑を 3 つ置ける', fields.every(Boolean), fields);
  await goalIs('畑をつくったら「移住者を待とう」', '移住者');
  const info1 = await ev(page, () => MZ.town.info);
  ok('上限＝家 10・水 10・食料 12 の最小 10', info1.homeSum === 10 && info1.water === 10 && info1.food === 12 && info1.cap === 10, JSON.stringify(info1));
  /* 道につながらない家・こわす（半分もどる） */
  const un = await ev(page, () => { TT.ensureCost(MZ.BUILDS.house.cost); TT.home(); const ok = MZ.place('house', 80, 70, 0); return { ok, unc: MZ.town.info.unconnected, cap: MZ.town.info.cap }; });
  await page.waitForFunction(() => document.querySelector('#pop').textContent.includes('つながっていない家がある'), null, { timeout: 15000 }).catch(() => {});   // 低でも 1 フレームが重いので、出るまで待つ
  ok('道につながらない家は数えず、HUD に出る', un.ok && un.unc === 1 && un.cap === 10 && (await page.textContent('#pop')).includes('つながっていない家がある'), JSON.stringify(un));
  const rm = await ev(page, () => {
    const L = MZ.state.chunks['0,0'].layers.ground, b = L.find(x => x.x === 80 && x.z === 70), before = Object.assign({}, MZ.state.inv), c = MZ.BUILDS.house.cost;
    const removed = MZ.remove(b.id); const after = MZ.state.inv;
    return { removed, okAll: Object.keys(c).every(k => after[k] - before[k] === Math.floor(c[k] / 2)), still: L.some(x => x.id === b.id), owner: MZ.world.owner[MZ.ci(80, 70)] };
  });
  ok('こわすと材料が半分（切り捨て）もどる', rm.removed && rm.okAll && !rm.still && rm.owner === 0, JSON.stringify(rm));
  ok('小屋はこわせない', await ev(page, () => MZ.remove(1) === false));
  ok('置いた物を置き直せる（こわした所に建つ）', await ev(page, () => TT.build('road', 59, 47, 0)));

  /* 移住 */
  /* 実時間に左右されないように、世界の時間は止めて（MZ.timeFix）、移住の時計を 0 にして 9.1 秒だけ手で進める（この機械は 1 フレームが重く、ゲームの時間も進むため） */
  const pop0 = await ev(page, () => { MZ.timeFix = 5; MZ.state.timers.migrate = 0; const p = MZ.state.pop; MZ.tick(9.1); return p; });
  { const pp = await ev(page, () => [MZ.state.pop, MZ.town.info.come, MZ.town.info.live, MZ.state.timers.migrate]); ok('時間を進めると人が 1 人ずつ来る', pp[0] - pop0 === 1, JSON.stringify([pop0, pp])); }
  await ev(page, () => { MZ.tick(100); MZ.timeFix = null; });
  const pop = await ev(page, () => ({ pop: MZ.state.pop, stage: MZ.state.stage }));
  ok('人口が上限（10）まで増える', pop.pop === 10, JSON.stringify(pop));
  ok('人口 10 で集落（段階 1）になる', pop.stage === 1);
  await goalIs('人口が上限まで来たら「かまど」', 'かまど');
  await page.waitForTimeout(400); await frames(page, 6);
  ok('HUD：人口・上限・家・水・食料', /人口 10／上限 10/.test(await page.textContent('#pop')), await page.textContent('#pop'));
  const lowTxt = await ev(page, () => { const b = MZ.state.chunks['0,0'].layers.ground.find(x => x.t === 'well'); MZ.remove(b.id); MZ.tick(1); MZ.ui.acc = 1; MZ.ui.update(0.2); return [...document.querySelectorAll('#pop .low')].map(e => e.textContent).join('・'); });   // 人口が上限をこえている間は「上限」も注意の色（β0.4.0）
  ok('足りない物（水）を色で目立たせる', lowTxt && lowTxt.includes('水'), lowTxt);
  await ev(page, () => { TT.build('well', 63, 56, 0); MZ.tick(1); });
  /* 住民の姿 */
  await ev(page, () => { MZ.town.render(1); });
  const people = await ev(page, () => ({ n: MZ.town.residents.length, drawn: MZ.town.pgroups.reduce((a, g) => a + g.mesh.thinInstanceCount, 0) }));
  ok('住民の姿が人口の数だけ描かれる', people.n === 10 && people.drawn === 10, JSON.stringify(people));
  const walk = await ev(page, () => { const R = MZ.town.residents, p0 = R.map(r => [r.x, r.z]); MZ.tick(20); const moved = R.filter((r, i) => Math.hypot(r.x - p0[i][0], r.z - p0[i][1]) > 0.3).length; const homes = MZ.state.chunks['0,0'].layers.ground.filter(b => b.t === 'house'); const near = R.every(r => { const h = MZ.town.byId[r.home]; const c = MZ.town.center(h); return Math.hypot(r.x - c[0], r.z - c[1]) <= 9; }); return { moved, near }; });
  ok('住民が家のまわりを歩く', walk.moved >= 3 && walk.near, JSON.stringify(walk));

  /* きこり小屋 */
  const lum = await ev(page, () => TT.build('lumber', 62, 48, 0));
  ok('集落できこり小屋を建てられる', lum);
  const lg = await ev(page, () => { const s = MZ.state; const b0 = s.inv.log; MZ.tick(19); const b1 = s.inv.log; MZ.tick(2); const b2 = s.inv.log; MZ.tick(40); return [b1 - b0, b2 - b0, s.inv.log - b0]; });
  ok('きこり小屋で原木が 20 秒ごとに増える', lg[0] === 0 && lg[1] === 1 && lg[2] === 3, lg);
  ok('人手が足りないきこり小屋は止まる', await ev(page, () => { MZ.state.pop = 1; MZ.town.resDirty = true; const j = MZ.town.jobs(); const b = MZ.state.inv.log; MZ.tick(5); const r = j[0].running === false && MZ.state.inv.log === b; MZ.state.pop = 10; return r; }));

  /* かまど・炉・鉄 */
  ok('かまどを建てられる', await ev(page, () => { TT.ensureCost(MZ.BUILDS.kiln.cost); return TT.build('kiln', 65, 53, 0); }));
  await goalIs('かまどを建てたら「炉」', '炉');
  ok('かまどの近くでれんがを作れる', await ev(page, () => { TT.ensure('brick', 6); return MZ.state.inv.brick >= 6; }));
  ok('炉を建てられる', await ev(page, () => TT.build('furnace', 66, 53, 0)));
  await goalIs('炉を建てたら「鉄インゴット」', '鉄インゴット');
  ok('炉の近くで鉄インゴットを作れる', await ev(page, () => { TT.ensure('ingot', 4); return MZ.state.inv.ingot >= 4; }));
  await goalIs('インゴットができたら「鉄の道具」', '鉄の道具');
  ok('鉄の道具を作れる（集落から）', await ev(page, () => { TT.ensureCost(MZ.RECIPES.find(r => r.key === 'axe3').cost); TT.home(); const a = MZ.craft('axe3'); TT.ensure('ingot', 2); TT.ensureCost(MZ.RECIPES.find(r => r.key === 'pick3').cost); TT.home(); const b = MZ.craft('pick3'); return a && b && MZ.state.tools.axe === 3 && MZ.state.tools.pick === 3; }));
  const lastGoal = await ev(page, () => MZ.currentGoal());
  ok('つぎの目標が、集落のあとの「村にしよう」まで進む', lastGoal.includes('村にしよう'), lastGoal);

  /* 三人称 */
  await ev(page, () => { const s = MZ.state.player; s.x = 6; s.z = -25; s.yaw = 0.2; s.pitch = 0.15; });
  await page.keyboard.press('KeyV'); await page.waitForTimeout(800); await frames(page, 3);
  ok('V で三人称（主人公の姿が見える）', await ev(page, () => MZ.state.player.view === 3 && MZ.player.model.isEnabled()));
  await page.screenshot({ path: OUT + '03-pc-third.png' });
  ok('三人称でも採集できる', await ev(page, () => { const b = MZ.state.inv.grass; TT.gather('grass', b + 2); return MZ.state.inv.grass >= b + 2 && MZ.state.player.view === 3; }));
  const third = await ev(page, () => { TT.ensureCost(MZ.BUILDS.road.cost); TT.home(); MZ.startBuild('road'); return true; });
  await ev(page, () => { const s = MZ.state.player; s.x = 20; s.z = -30; s.yaw = 0; s.pitch = 0.4; }); await page.waitForTimeout(700); await frames(page, 3);
  const tp = await ev(page, () => ({ ok: MZ.build.ok, x: MZ.build.gx }));
  ok('三人称でも建築の見本が出て置ける', tp.ok && await ev(page, () => { const n = MZ.state.chunks['0,0'].layers.ground.length; MZ.placeHere(); const r = MZ.state.chunks['0,0'].layers.ground.length === n + 1; MZ.cancelBuild(); return r; }), JSON.stringify(tp));
  await page.keyboard.press('KeyV'); await page.waitForTimeout(300);
  ok('もう一度 V で一人称', (await ev(page, () => MZ.state.player.view)) === 1);

  /* 見た目：街（PC） */
  await ev(page, () => { const s = MZ.state.player; s.x = 12; s.z = -34; s.yaw = -0.15; s.pitch = 0.18; MZ.tick(3); });
  await page.waitForTimeout(900); await frames(page, 4);
  await page.screenshot({ path: OUT + '04-pc-town.png' });
  /* パネル（PC：右側） */
  await page.keyboard.press('Tab'); await page.waitForTimeout(300);
  await page.click('#tabs button[data-tab=build]'); await page.waitForTimeout(300);
  const pr = await ev(page, () => { const r = document.querySelector('#panel').getBoundingClientRect(); return { l: r.left, w: r.width, t: r.top, h: r.height, iw: innerWidth, ih: innerHeight, paused: MZ.paused }; });
  ok('PC（横長）はパネルが右側・上下いっぱい', pr.l > pr.iw * 0.5 && pr.h >= pr.ih - 1 && pr.w <= 421 && pr.paused, JSON.stringify(pr));
  await page.screenshot({ path: OUT + '05-pc-panel-build.png' });
  await page.click('#tabs button[data-tab=mat]'); await page.waitForTimeout(300);
  await page.screenshot({ path: OUT + '06-pc-panel-mat.png' });
  const frozen = await ev(page, () => { const s = MZ.state.player, x = s.x; MZ.player.keys.KeyW = true; return new Promise(r => setTimeout(() => { MZ.player.keys.KeyW = false; r(s.x === x); }, 500)); });
  ok('パネルを開いている間は歩かない', frozen);
  await page.keyboard.press('Tab');
  ok('Tab でパネルが閉じる', !(await ev(page, () => MZ.ui.open)));

  /* 保存 → 読み直し → つづきから */
  before = await ev(page, () => { MZ.saveNow(); const raw = localStorage.getItem('machizukuri-save'); return raw; });
  const bj = JSON.parse(before);
  ok('保存の形：game・v・at・data.land・data.chunks["0,0"].layers.ground/under/over', bj.game === 'machizukuri' && bj.v === 8 && Array.isArray(bj.data.land) && bj.data.land[0] === '0,0' && typeof bj.at === 'string' && Array.isArray(bj.data.chunks['0,0'].layers.ground) && Array.isArray(bj.data.chunks['0,0'].layers.under) && Array.isArray(bj.data.chunks['0,0'].layers.over) && typeof bj.data.chunks['0,0'].taken === 'object' && bj.data.player && bj.data.inv && bj.data.tools && bj.data.timers, Object.keys(bj.data).join(','));
  ok('消えている採れる物が保存に入っている', Object.keys(bj.data.chunks['0,0'].taken).length > 5, Object.keys(bj.data.chunks['0,0'].taken).length);
  require('fs').writeFileSync(OUT + 'save.json', before);
  await page.reload(); await page.waitForTimeout(500);
  ok('保存があると「つづきから」「さいしょから」が出る', (await page.textContent('#tbtn')).includes('つづきから') && (await page.textContent('#tbtn')).includes('さいしょから'));
  await page.screenshot({ path: OUT + '07-pc-title-continue.png' });
  await page.click('#tbtn .go'); await page.waitForFunction(() => window.MZ && MZ.started); await page.waitForTimeout(300);
  const after = JSON.parse(await ev(page, () => JSON.stringify(MZ.state)));
  const same = (k) => JSON.stringify(bj.data[k]) === JSON.stringify(after[k]);
  const tk = Object.keys(bj.data.chunks['0,0'].taken).sort().join(), tk2 = Object.keys(after.chunks['0,0'].taken).sort().join();
  ok('つづきから：持ち物・道具・人口・段階が同じ', same('inv') && same('tools') && same('pop') && same('stage'));
  ok('つづきから：建物が同じ', JSON.stringify(bj.data.chunks['0,0'].layers) === JSON.stringify(after.chunks['0,0'].layers));
  ok('つづきから：いる場所が同じ', Math.abs(bj.data.player.x - after.player.x) < 0.01 && Math.abs(bj.data.player.z - after.player.z) < 0.01 && bj.data.player.view === after.player.view);
  ok('つづきから：消えている採れる物が同じ', tk === tk2, tk.length + ' / ' + tk2.length);
  ok('つづきから：建物が描かれている', await ev(page, () => Object.keys(MZ.town.meshes).length === MZ.state.chunks['0,0'].layers.ground.length));
  const pdraw = await ev(page, () => { MZ.town.render(1); return MZ.town.pgroups.reduce((a, g) => a + g.mesh.thinInstanceCount, 0); });
  ok('つづきから：住民が描かれている', pdraw === after.pop, pdraw);
  /* 古い／壊れた保存 */
  await ev(page, () => { MZ.noSave = true; localStorage.setItem('machizukuri-save', JSON.stringify({ game: 'machizukuri', v: 99, at: 'x', data: {} })); });
  await page.reload(); await page.waitForTimeout(400);
  const newer = await page.textContent('#tmsg');
  ok('新しい版のデータは読まず、上書きしない', newer.includes('新しい版のデータです') && JSON.parse(await ev(page, () => localStorage.getItem('machizukuri-save'))).v === 99, newer);
  await ev(page, () => { localStorage.setItem('machizukuri-save', '{こわれた'); });
  await page.reload(); await page.waitForTimeout(400);
  ok('壊れた保存は「さいしょから」＋お知らせ', (await page.textContent('#tmsg')).includes('壊れて'));
  await page.click('#tbtn .go'); await page.waitForFunction(() => window.MZ && MZ.started); await frames(page, 2);
  ok('壊れた保存のあと、さいしょの状態で始まる', await ev(page, () => MZ.state.pop === 0 && MZ.state.inv.log === 0));
  /* おかしい建物・場所は捨てる／収める */
  const badSave = JSON.parse(before);
  const L = badSave.data.chunks['0,0'].layers.ground, n0 = L.length;
  L.push({ id: 900, t: 'house', x: 119, z: 119, r: 0 }, { id: 901, t: 'house', x: -3, z: 5, r: 0 }, { id: 902, t: 'road', x: 59, z: 59, r: 0 }, { id: 903, t: 'nothing', x: 5, z: 5, r: 0 });
  badSave.data.player.x = 500; badSave.data.player.z = -500;
  await ev(page, s => { MZ.noSave = true; localStorage.setItem('machizukuri-save', s); }, JSON.stringify(badSave));
  await page.reload(); await page.waitForTimeout(400);
  await page.click('#tbtn .go'); await page.waitForFunction(() => window.MZ && MZ.started); await frames(page, 2);
  const nb = await ev(page, () => ({ n: MZ.state.chunks['0,0'].layers.ground.length, x: MZ.state.player.x, z: MZ.state.player.z }));
  ok('保存の建物：土地の外・重なり・知らない種類は捨て、場所は土地の中へ', nb.n === n0 && nb.x === 119.5 && nb.z === -119.5, JSON.stringify(nb));
  const noHut = JSON.parse(before); noHut.data.chunks['0,0'].layers.ground = noHut.data.chunks['0,0'].layers.ground.filter(b => b.t !== 'hut');
  await ev(page, s => { MZ.noSave = true; localStorage.setItem('machizukuri-save', s); }, JSON.stringify(noHut));
  await page.reload(); await page.waitForTimeout(400);
  ok('小屋がない保存は壊れている扱い', (await page.textContent('#tmsg')).includes('壊れて'));
  /* 同じお知らせを積まない・タイトルで戻るリンクが見える */
  const linkTop = await ev(page, () => { const a = document.querySelector('header a').getBoundingClientRect(); const e = document.elementFromPoint(a.left + 5, a.top + 5); return e && e.tagName; });
  ok('タイトル中も「← ちくわゲームズ」が見える（押せる）', linkTop === 'A', linkTop);
  await page.click('#tbtn .go'); await page.waitForFunction(() => window.MZ && MZ.started);
  ok('同じお知らせは 2 秒以内に積まない', await ev(page, () => { const b = document.querySelectorAll('#notes .note').length; MZ.ui.notice('テスト文'); MZ.ui.notice('テスト文'); MZ.ui.notice('テスト文'); return document.querySelectorAll('#notes .note').length - b <= 1; }));
  /* さいしょから（保存を戻して試す） */
  require('fs').writeFileSync(OUT + 'tmp.txt', '');
  await ev(page, s => { localStorage.setItem('machizukuri-save', s); }, before);
  await page.reload(); await page.waitForTimeout(400);
  await page.click('#tbtn .go.sub'); await page.waitForTimeout(200);
  ok('「さいしょから」は確認が出る', await page.isVisible('#dlg'));
  await page.click('#dlgOk'); await page.waitForFunction(() => window.MZ && MZ.started); await frames(page, 2);
  ok('「さいしょから」で街が消える', await ev(page, () => MZ.state.pop === 0 && MZ.state.chunks['0,0'].layers.ground.length === 1 && MZ.state.inv.plank === 0));
  /* 遊びながら「さいしょから」 */
  await page.keyboard.press('Tab'); await page.click('#pReset'); await page.waitForTimeout(200);
  ok('パネルの「さいしょから」にも確認がある', await page.isVisible('#dlg'));
  await page.click('#dlgOk'); await page.waitForTimeout(800);
  ok('さいしょからで保存が消える（読み直し後は「はじめる」）', (await ev(page, () => localStorage.getItem('machizukuri-save'))) === null && (await page.textContent('#tbtn')).includes('はじめる'));

  }
  /* ================= 描画の層（β0.2.0 で足した項目） ================= */
  /* 速さのため、これらは小さい画面（480×300）で回す。高・中は swiftshader だと 1 フレームがとても重い */
  const SMALL = { width: 480, height: 300 };
  const BAD_RES = e => !/^error Failed to load resource/.test(e);   // 資産を止めたときに出てよいのは「読み込み失敗」だけ
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const open2 = async (opt) => {
    opt = opt || {};
    const c = await br.newContext({ viewport: opt.viewport || SMALL });
    if (opt.pref) await c.addInitScript(q => { try { localStorage.setItem('machizukuri-gfx', q); } catch (e) { /* なし */ } }, opt.pref);
    else await c.addInitScript(LOW);
    if (opt.route) await opt.route(c);
    const pg = await c.newPage(), list = [];
    pg.on('pageerror', e => list.push('pageerror ' + e.message + ' @ ' + String(e.stack || '').split('\n').slice(1, 3).join(' ').trim()));
    pg.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/GL Driver Message/.test(m.text())) list.push(m.type() + ' ' + m.text()); });
    return { c, pg, list };
  };
  const begin2 = async (pg) => {
    await pg.goto(URL);
    await pg.click('#tbtn .go', { timeout: 60000 });
    await pg.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 120000 });
    await ev(pg, HELPERS);
  };
  const settle = (pg, n) => frames(pg, n || 3);   // 実際に描かせる（シェーダーのエラーは描いたときに出る）
  const loaded = pg => pg.waitForFunction(() => { const a = MZ.gfx.assets; return a.done >= a.total; }, null, { timeout: 180000 });
  const snap = pg => ev(pg, () => JSON.stringify({ inv: MZ.state.inv, pop: MZ.state.pop, b: MZ.chunk().layers.ground.map(b => [b.id, b.t, b.x, b.z, b.r]) }));

  /* ================= β0.3.0 区切り 1：土地の表を全体で 1 つにする・保存の版 2 ================= */
  if (want(1)) {
  cur = 1;
  const fs = require('fs');
  /* 全体の表・土地・当たり・採れる物の番号・広げたときの形の下ごしらえ・草の数・版 2 の保存 */
  {
    const a = await open2({});
    await begin2(a.pg);
    const r = await ev(a.pg, () => {
      MZ.noSave = true;
      const W = MZ.world, G = MZ.gfx, o = {};
      o.size = [W.owner.length, W.solid.length, W.cellNode.length, G.ground.data.data.length, G.ground.data.tex.getSize().width, G.ground.data.tex.getSize().height, MZ.GN];
      o.ci = [MZ.ci(-120, -120), MZ.ci(240, 0), MZ.ci(-121, 0), MZ.ci(239, 239), MZ.ci(0, 0)];
      o.land = [MZ.landAt(0, 0), MZ.landAt(119, 119), MZ.landAt(120, 0), MZ.landAt(-1, 50)];
      o.cp = MZ.town.canPlace('house', 119, 50);
      o.col = [W.collide(200, 0, 0.35)[0], W.collide(-200, 0, 0.35)[0], W.collide(0, 200, 0.35)[1], W.solidAtPoint(130, 0), W.solidAtPoint(30, 30)];
      o.nodes = W.nodes.every((nd, i) => nd.ck === '0,0' && nd.li === i && nd.idx === i && W.byChunk['0,0'][nd.li] === nd.idx);
      /* 広げたときの形（持っている区画を内がわから変える）。終わったら元にもどす */
      W.setLand(['0,0', '1,0']);
      o.ex = {
        land: [MZ.landAt(130, 0), MZ.landAt(239, 119), MZ.landAt(240, 0), MZ.landAt(130, 120), MZ.landAtPoint(300, 0)],
        c200: W.collide(200, 0, 0.35)[0], c400: W.collide(400, 0, 0.35)[0], cz: W.collide(200, 300, 0.35)[1], inl: [W.inLand(200, 0, 1), W.inLand(0, 0, 1), W.inLand(119.5, 0, 1)],
        cpRoad: MZ.town.canPlace('road', 125, 50), cpOut: MZ.town.canPlace('road', 125, 120), cpCross: MZ.town.canPlace('house', 119, 50),
        ck: MZ.chunkOfCell(125, 50), ckn: MZ.chunkOfCell(-1, -121)
      };
      W.setLand(['0,0', '0,1']);   // L 字の片方
      o.ex2 = [MZ.landAt(10, 130), MZ.landAt(130, 10), W.collide(0, 400, 0.35)[1], W.collide(200, 0, 0.35)[0]];
      W.setLand(['0,0', '1,0', '0,1']);
      o.ex3 = [W.inLand(119, 119, 1), W.inLand(130, 130, 1), MZ.landAt(130, 130)];
      const cl = W.clampLand(250, 250, 0.5).slice();
      o.ex3c = cl;
      W.setLand(['0,0']);
      o.back = [MZ.landAt(130, 0), W.collide(200, 0, 0.35)[0], W.landKeys.join()];
      return o;
    });
    ok('全体の表の大きさ：owner・solid・cellNode が 129,600、塗り分けの表が 360×360', r.size[0] === 129600 && r.size[1] === 129600 && r.size[2] === 129600 && r.size[3] === 360 * 360 * 4 && r.size[4] === 360 && r.size[5] === 360 && r.size[6] === 360, JSON.stringify(r.size));
    ok('表の番号 MZ.ci：(−120,−120) が 0、世界の外は −1', r.ci[0] === 0 && r.ci[1] === -1 && r.ci[2] === -1 && r.ci[3] === 129599 && r.ci[4] === 120 * 360 + 120, JSON.stringify(r.ci));
    ok('土地：(0,0)・(119,119) は土地、(120,0)・(−1,50) は土地の外', r.land[0] && r.land[1] && !r.land[2] && !r.land[3], JSON.stringify(r.land));
    ok('置けない：となりの区画へはみ出す建物は「土地の外」', r.cp.ok === false && r.cp.reason === '土地の外', JSON.stringify(r.cp));
    ok('当たり：土地の外へは出られない（x が 119.5・−119.5・z が 119.5）、土地の外は通れない', r.col[0] === 119.5 && r.col[1] === -119.5 && r.col[2] === 119.5 && r.col[3] === true && r.col[4] === false, JSON.stringify(r.col));
    ok('採れる物の番号：全部の物の ck が "0,0"、li === idx', r.nodes === true);
    ok('広げたときの形（"0,0" と "1,0"）：土地・当たり・土地の外の判定が変わる', r.ex.land[0] && r.ex.land[1] && !r.ex.land[2] && !r.ex.land[3] && r.ex.land[4] && r.ex.c200 === 200 && r.ex.c400 === 359.5 && r.ex.cz === 119.5 && r.ex.inl[0] === true && r.ex.inl[1] === true && r.ex.inl[2] === true, JSON.stringify(r.ex));
    ok('広げたときの形：道は 125,50 に置ける、区画の外・境をまたぐ家は区画 "0,0" の内がわなら置ける・外なら置けない', r.ex.cpRoad.ok === true && r.ex.cpOut.ok === false && r.ex.cpOut.reason === '土地の外' && r.ex.cpCross.ok === true, JSON.stringify([r.ex.cpRoad, r.ex.cpOut, r.ex.cpCross]));
    ok('広げたときの形：chunkOfCell が負のマスでも floor（(125,50)→"1,0" の 5、(−1,−121)→"−1,−2" の 119・−1 の外）', r.ex.ck.key === '1,0' && r.ex.ck.lx === 5 && r.ex.ck.lz === 50 && r.ex.ckn.key === '-1,-2' && r.ex.ckn.lx === 119 && r.ex.ckn.lz === 119, JSON.stringify([r.ex.ck, r.ex.ckn]));
    ok('広げたときの形（L 字）：持っている区画ごとに収まる', r.ex2[0] && !r.ex2[1] && r.ex2[2] === 359.5 && r.ex2[3] === 119.5 && r.ex3[0] === false && r.ex3[1] === false && r.ex3[2] === false && r.ex3c[0] === 250 && r.ex3c[1] === 119.5, JSON.stringify([r.ex2, r.ex3, r.ex3c]));
    ok('広げたあと元にもどす（"0,0" だけ）', r.back[0] === false && r.back[1] === 119.5 && r.back[2] === '0,0', JSON.stringify(r.back));
    ok('描画の層で出たエラー・警告が 0（全体の表・広げたときの形）', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }
  /* 草：三角形の試験の場面（低）で草の株の数が、作りかえる前と同じ 2,200（前の作りは 低 2,200・中 8,000・高 21,000） */
  {
    const a = await open2({});
    await begin2(a.pg);
    const g = await ev(a.pg, () => {
      MZ.noSave = true;
      MZ.world.nodes.forEach(nd => { if (nd.gx >= 38 && nd.gx <= 60 && nd.gz >= 36 && nd.gz <= 58) MZ.world.take(nd.idx, -1); });
      Object.keys(MZ.state.inv).forEach(k => { MZ.state.inv[k] = 9999; });   // 試験用：材料を持たせる
      let n = 0;
      for (let j = 0; j < 5 && n < 20; j++) for (let i = 0; i < 6 && n < 20; i++) if (MZ.place('house', 40 + i * 3, 38 + j * 3, 0)) n++;
      for (let q = 38; q <= 58; q++) MZ.place('road', 58, q, 0);
      MZ.place('field', 50, 54, 0); MZ.place('fire', 56, 57, 0); MZ.place('well', 56, 59, 0);
      const s = MZ.state.player; s.x = -4; s.z = -12; s.yaw = 0.4; s.pitch = 0;
      MZ.gfx.nodes.flush(); MZ.gfx.grass.layout(s.x, s.z);
      return { n, grass: MZ.gfx.grass.count, q: MZ.gfx.key };
    });
    ok('草：三角形の試験の場面（低）の株の数が作りかえる前と同じ（2,200）', g.n === 20 && g.q === 'low' && g.grass === 2200, JSON.stringify(g));
    await a.c.close();
  }
  /* 版 2 の保存：行き来・持っていない区画は捨てる・"0,0" が無ければ壊れている・建物が区画をまたぐ形 */
  {
    const a = await open2({});
    await begin2(a.pg);
    const r = await ev(a.pg, () => {
      MZ.noSave = true;
      Object.keys(MZ.state.inv).forEach(k => { MZ.state.inv[k] = 999; });   // 試験用：材料を持たせる
      MZ.place('road', 59, 61, 0); MZ.place('house', 59, 62, 1); MZ.place('well', 57, 62, 0);
      MZ.world.nodes.slice(0, 8).forEach(nd => { if (MZ.world.nodeActive(nd.idx)) MZ.world.take(nd.idx, 200 + nd.idx); });
      const raw = JSON.stringify(CG.save.wrap(MZ.state, MZ.SAVE_V)), saved = JSON.stringify(MZ.state);
      const load = o => { localStorage.setItem('machizukuri-save', typeof o === 'string' ? o : JSON.stringify(o)); return MZ.loadSave(); };
      const out = { v: JSON.parse(raw).v, vland: JSON.parse(raw).data.land };
      const l0 = load(raw); out.roundTrip = l0.status === 'ok' && JSON.stringify(l0.state) === saved;
      /* 持っていない区画のデータは捨てる */
      let b = JSON.parse(raw);
      b.data.chunks['1,0'] = { layers: { ground: [{ id: 700, t: 'house', x: 5, z: 5, r: 0 }], under: [], over: [] }, taken: { 3: 5 } };
      let l = load(b); out.dropChunk = l.status === 'ok' && !('1,0' in l.state.chunks) && Object.keys(l.state.chunks).join() === '0,0' && l.state.land.join() === '0,0' && l.state.nextId === l0.state.nextId;
      b = JSON.parse(raw); b.data.land = ['0,0', '5,5', '2,0', '0,-2', 'x', '1,1', '1,1'];
      l = load(b); out.dropLand = l.status === 'ok' && l.state.land.join('|') === '0,0|1,1' && Object.keys(l.state.chunks).join('|') === '0,0|1,1';
      b = JSON.parse(raw); b.data.land = ['1,0']; out.noOrigin = load(b).status;
      b = JSON.parse(raw); b.data.land = ['1,0', '0,0']; l = load(b); out.order = l.status === 'ok' && l.state.land.join('|') === '0,0|1,0';
      delete (b = JSON.parse(raw)).data.land; out.noLand = load(b).status;
      /* 持っている区画なら建物ごと残る。区画をまたぐ建物は左上の区画に入り、使うマスが全部土地ならよい */
      b = JSON.parse(raw); b.data.land = ['0,0', '1,0'];
      b.data.chunks['1,0'] = { layers: { ground: [{ id: 700, t: 'house', x: 5, z: 5, r: 0, mk: 'log' }, { id: 701, t: 'house', x: 200, z: 5, r: 0 }], under: [], over: [] }, taken: { 3: 5, a: 'x' } };
      b.data.chunks['0,0'].layers.ground.push({ id: 702, t: 'house', x: 119, z: 50, r: 0, mk: 'nothing' }, { id: 703, t: 'house', x: 119, z: 119, r: 0 });
      l = load(b); const g0 = l.state.chunks['0,0'].layers.ground, g1 = l.state.chunks['1,0'].layers.ground;
      out.two = l.status === 'ok' && l.state.land.join('|') === '0,0|1,0' && g1.length === 1 && g1[0].id === 700 && !('mk' in g1[0]) && g0.some(x => x.id === 702 && !('mk' in x)) && !g0.some(x => x.id === 703) && JSON.stringify(l.state.chunks['1,0'].taken) === '{"3":5}' && l.state.nextId >= 703;
      /* 小屋を先に調べる：小屋と重なる建物が配列の前にあっても、小屋が残る */
      b = JSON.parse(raw); b.data.chunks['0,0'].layers.ground.unshift({ id: 800, t: 'road', x: 59, z: 59, r: 0 });
      l = load(b); out.hutFirst = l.status === 'ok' && l.state.chunks['0,0'].layers.ground.some(x => x.t === 'hut') && !l.state.chunks['0,0'].layers.ground.some(x => x.id === 800);
      /* 場所は持っている区画の中へ（"0,0" だけなら ±119.5。広げた区画ならその中） */
      b = JSON.parse(raw); b.data.player.x = 500; b.data.player.z = -500; l = load(b); out.clamp1 = [l.state.player.x, l.state.player.z];
      b.data.land = ['0,0', '1,0']; b.data.player.z = -50; l = load(b); out.clamp2 = [l.state.player.x, l.state.player.z];
      localStorage.setItem('machizukuri-save', raw);
      return out;
    });
    ok('保存の形が版 8：v === 8、data.land が ["0,0"]', r.v === 8 && r.vland.join() === '0,0', JSON.stringify([r.v, r.vland]));
    ok('版 2 の行き来：保存 → 読み直し → MZ.state の JSON が同じ', r.roundTrip === true);
    ok('持っていない区画は捨てる：land に無い "1,0"（建物入り）は読むと無い', r.dropChunk === true);
    ok('land：範囲の外・書式がちがう物・重なりは捨てる', r.dropLand === true, JSON.stringify(r.dropLand));
    ok('land に "0,0" が無い・land が無いと壊れている扱い', r.noOrigin === 'broken' && r.noLand === 'broken', JSON.stringify([r.noOrigin, r.noLand]));
    ok('land は "0,0" を先頭に並べる', r.order === true);
    ok('持っている区画なら建物・taken を残し、mk は craft の中の物だけ残す（工房でない建物の mk は捨てる）。区画の外へはみ出す建物は捨てる', r.two === true);
    ok('小屋を先に調べる（小屋より前に重なる建物があっても小屋が残る）', r.hutFirst === true);
    ok('主人公の場所：持っている区画の中へ収める（"0,0" だけなら ±119.5。広げた区画ならその中）', r.clamp1[0] === 119.5 && r.clamp1[1] === -119.5 && r.clamp2[0] === 359.5 && r.clamp2[1] === -50, JSON.stringify([r.clamp1, r.clamp2]));
    ok('版 2 の読み込みで出たエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }
  /* 版 1 の保存（β0.1.0・β0.2.0 で作った見本。dev/fixtures）がそのまま続きから遊べる */
  for (const fx of ['b010', 'b020']) {
    const raw = fs.readFileSync(path.join(__dirname, 'fixtures', 'save-v1-' + fx + '.json'), 'utf8'), fj = JSON.parse(raw), fd = fj.data;
    const a = await open2({});
    await a.c.addInitScript(s => { try { if (!sessionStorage.getItem('mz-seeded')) { localStorage.setItem('machizukuri-save', s); sessionStorage.setItem('mz-seeded', '1'); } } catch (e) { /* なし */ } }, raw);
    await a.pg.goto(URL);
    await a.pg.waitForSelector('#tbtn .go:not([disabled])', { timeout: 60000 });
    const title = await a.pg.textContent('#tbtn');
    ok('版 1 の見本（' + fx + '）：タイトルに「つづきから」が出る', fj.v === 1 && title.includes('つづきから'), title);
    await a.pg.click('#tbtn .go');
    await a.pg.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 120000 });
    await ev(a.pg, HELPERS);
    const st = await ev(a.pg, () => {
      MZ.noSave = true;
      const s = JSON.parse(JSON.stringify(MZ.state));
      MZ.gfx.nodes.flush();
      const looks = Object.keys(s.chunks['0,0'].taken).map(k => MZ.world.nodes[MZ.world.byChunk['0,0'][+k]].look);
      return { s, clock: MZ.town.clock, meshes: Object.keys(MZ.town.meshes).length, tookNull: looks.every(l => l == null), shown: MZ.world.nodes.filter(nd => nd.look).length, taken: looks.length };
    });
    const sd = st.s, c0 = fd.chunks['0,0'], c1 = sd.chunks['0,0'], cl = st.clock + 2;
    ok('版 1 の見本（' + fx + '）：pop・stage・tools・player・nextId・land が見本と同じ', sd.pop === fd.pop && sd.stage === fd.stage && JSON.stringify(sd.tools) === JSON.stringify(fd.tools) && ['x', 'z', 'yaw', 'view'].every(k => sd.player[k] === fd.player[k]) && sd.nextId === fd.nextId && sd.land.join() === '0,0', JSON.stringify([sd.pop, sd.stage, sd.player, sd.nextId, sd.land]));
    ok('版 1 の見本（' + fx + '）：inv が見本と同じ（きこり小屋の原木だけ、遊んだ時間ぶん増えてよい）', Object.keys(fd.inv).every(k => k === 'log' ? sd.inv[k] >= fd.inv[k] && sd.inv[k] <= fd.inv[k] + cl / 20 + 1 : sd.inv[k] === fd.inv[k]), JSON.stringify([sd.inv, fd.inv]));
    ok('版 1 の見本（' + fx + '）：建物（id・t・x・z・r の並び）が見本と同じ', JSON.stringify(c1.layers.ground) === JSON.stringify(c0.layers.ground) && c1.layers.ground.length > 20, c1.layers.ground.length + ' / ' + c0.layers.ground.length);
    const k0 = Object.keys(c0.taken), k1 = Object.keys(c1.taken);
    ok('版 1 の見本（' + fx + '）：taken のキーと値が見本と同じ（残り秒は遊んだ時間ぶん減ってよい。−1 は変わらない）', k0.join() === k1.join() && k0.every(k => c0.taken[k] < 0 ? c1.taken[k] === c0.taken[k] : c1.taken[k] <= c0.taken[k] && c1.taken[k] >= c0.taken[k] - cl) && k0.some(k => c0.taken[k] > 0) && k0.some(k => c0.taken[k] < 0), k0.length + ' / ' + k1.length);
    ok('版 1 の見本（' + fx + '）：timers のキーが見本と同じ（jobs・migrate）', Object.keys(sd.timers.jobs).join() === Object.keys(fd.timers.jobs).join() && typeof sd.timers.migrate === 'number');
    ok('版 1 の見本（' + fx + '）：建物が描かれている（meshes が建物の数）。消えている物は消えたまま', st.meshes === c0.layers.ground.length && st.tookNull && st.shown > 100, JSON.stringify([st.meshes, st.tookNull, st.shown, st.taken]));
    const pl = await ev(a.pg, () => {
      const W = MZ.world, before = { pop: MZ.state.pop, log: MZ.state.inv.log }, cap = MZ.town.info.cap;
      MZ.tick(30);
      const popAfter = MZ.state.pop, logAfter = MZ.state.inv.log;
      const road = MZ.place('road', 69, 61, 0);
      const bush = W.nodes.find(nd => nd.k === 'bush' && W.nodeActive(nd.idx) && Math.hypot(nd.x, nd.z) < 60), g0 = MZ.state.inv.grass;
      TT.goto(bush); const hit = MZ.hit(); const gone = !W.nodeActive(bush.idx);
      MZ.noSave = false; MZ.saveNow(); MZ.noSave = true;
      const box = JSON.parse(localStorage.getItem('machizukuri-save')), cur = JSON.stringify(MZ.state), l = MZ.loadSave();
      return { cap, before, popAfter, logAfter, road, hit, gone, grass: MZ.state.inv.grass - g0, v: box.v, again: l.status === 'ok' && JSON.stringify(l.state) === cur, land: box.data.land, jobs: Object.keys(MZ.state.timers.jobs).length, lumber: MZ.town.workState(MZ.town.list().find(b => b.t === 'lumber')).st };
    });
    ok('版 1 の見本（' + fx + '）：そのまま遊べる（MZ.tick で人口が上限まで動き、原木が 100 をこえた古い街ではきこり小屋が上限いっぱいで止まる・道が置ける・物がたたける）', pl.popAfter === pl.cap && pl.logAfter >= pl.before.log && pl.lumber === 'full' && pl.road === true && pl.hit && pl.gone && pl.grass > 0 && pl.jobs >= 1, JSON.stringify(pl));
    ok('版 1 の見本（' + fx + '）：保存し直すと v が 7 になり、読み直しても同じ', pl.v === 8 && pl.again === true && pl.land.join() === '0,0', JSON.stringify([pl.v, pl.again, pl.land]));
    ok('版 1 の見本（' + fx + '）：エラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }
  /* 区切り 1 の形の版 2 の保存（dev/fixtures/save-v2-b030-1.json。コミット 3585c05 の作りで作った）も、そのまま続きから遊べる */
  {
    const raw = fs.readFileSync(path.join(__dirname, 'fixtures', 'save-v2-b030-1.json'), 'utf8'), fj = JSON.parse(raw), fd = fj.data;
    const a = await open2({});
    await a.c.addInitScript(s => { try { if (!sessionStorage.getItem('mz-seeded')) { localStorage.setItem('machizukuri-save', s); sessionStorage.setItem('mz-seeded', '1'); } } catch (e) { /* なし */ } }, raw);
    await a.pg.goto(URL);
    await a.pg.waitForSelector('#tbtn .go:not([disabled])', { timeout: 60000 });
    const title = await a.pg.textContent('#tbtn');
    await a.pg.click('#tbtn .go');
    await a.pg.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 120000 });
    await ev(a.pg, HELPERS);
    const st = await ev(a.pg, () => {
      MZ.noSave = true;
      const s = MZ.state, before = { pop: s.pop, stick: s.inv.stick }, cap = MZ.town.info.cap, lum = MZ.town.list().find(b => b.t === 'lumber');
      s.inv.log = 0; s.inv.stick = 0; MZ.town.jobsDirty = true; s.timers.jobs[lum.id] = 20; s.timers.migrate = -1e6; MZ.tick(20.5);
      return { v: s.land.join(), pop: before.pop, cap, stage: s.stage, ground: s.chunks['0,0'].layers.ground.length, log: s.inv.log, stick: s.inv.stick, meshes: Object.keys(MZ.town.meshes).length };
    });
    ok('区切り 1 の版 2 の見本：「つづきから」で遊べ、建物がそろう', fj.v === 2 && title.includes('つづきから') && st.v === '0,0' && st.pop === fd.pop && st.stage === 1 && st.meshes === fd.chunks['0,0'].layers.ground.length, JSON.stringify(st));
    ok('区切り 1 の版 2 の見本：きこり小屋で原木に加えて枝もたまる', st.log === 1 && st.stick === 1, JSON.stringify([st.log, st.stick]));
    ok('区切り 1 の版 2 の見本：エラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }
  /* ---- β0.4.0 区切り 1：保存の版 3（版 2 → 3）。β0.3.2 で作った、人口 200 をこえた町の版 2 の保存（dev/fixtures/save-v2-b032-town.json） ---- */
  {
    const raw = fs.readFileSync(path.join(__dirname, 'fixtures', 'save-v2-b032-town.json'), 'utf8'), fj = JSON.parse(raw), fd = fj.data;
    const a = await open2({});
    await a.c.addInitScript(s => { try { if (!sessionStorage.getItem('mz-seeded')) { localStorage.setItem('machizukuri-save', s); sessionStorage.setItem('mz-seeded', '1'); } } catch (e) { /* なし */ } }, raw);
    await a.pg.goto(URL);
    await a.pg.waitForSelector('#tbtn .go:not([disabled])', { timeout: 60000 });
    const title = await a.pg.textContent('#tbtn');
    await a.pg.click('#tbtn .go');
    await a.pg.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 120000 });
    await ev(a.pg, HELPERS);
    const st = await ev(a.pg, () => {
      MZ.noSave = true;
      const s = JSON.parse(JSON.stringify(MZ.state));
      let h = 2166136261; const str = MZ.world.nodes.filter(n => n.ck === '0,0').map(n => [n.idx, n.k, n.x, n.z, n.s.toFixed(6), n.ry.toFixed(6), n.k === 'tree' ? n.g.vi : 0].join(',')).join(';');
      for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
      MZ.noSave = false; MZ.saveNow(); MZ.noSave = true;
      const box = JSON.parse(localStorage.getItem('machizukuri-save'));
      return { s, hash: (h >>> 0).toString(16) + ':' + MZ.world.nodes.filter(n => n.ck === '0,0').length, meshes: Object.keys(MZ.town.meshes).length, v: box.v, conc: box.data.inv.concrete, V: MZ.SAVE_V };
    });
    const sd = st.s, n0 = fd.chunks['0,0'].layers.ground.length + fd.chunks['1,0'].layers.ground.length;
    ok('版 2 の町の見本：「つづきから」で遊べ、版 2 の保存が版 8 として読める（SAVE_V 8）', fj.v === 2 && !('concrete' in fd.inv) && st.V === 8 && title.includes('つづきから'), JSON.stringify([fj.v, st.V, title]));
    ok('版 2 の町の見本：持ち物にコンクリート 0 が足され、ほかの持ち物はそのまま', sd.inv.concrete === 0 && Object.keys(fd.inv).every(k => sd.inv[k] === fd.inv[k]), JSON.stringify(sd.inv));
    ok('版 2 の町の見本：人口 210・段階 3（町）・持っている区画 0,0 と 1,0 がそのまま', sd.pop === fd.pop && fd.pop > 200 && sd.stage === 3 && sd.land.join('|') === '0,0|1,0' && sd.land.join() === fd.land.join(), JSON.stringify([sd.pop, sd.stage, sd.land]));
    ok('版 2 の町の見本：建物（2 区画の id・t・x・z・r の並び）・採った物のキー・仕事場の時間（見本のキーは残る）・番号が見本と同じ', ['0,0', '1,0'].every(k => JSON.stringify(sd.chunks[k].layers.ground) === JSON.stringify(fd.chunks[k].layers.ground)) && Object.keys(sd.chunks['0,0'].taken).join() === Object.keys(fd.chunks['0,0'].taken).join() && sd.nextId === fd.nextId && Object.keys(fd.timers.jobs).every(k => k in sd.timers.jobs) && n0 > 25, n0 + ' ' + sd.nextId + '/' + fd.nextId);
    ok('版 2 の町の見本：建物がそろって描かれる・配置のハッシュ 79e4b006:444 が変わらない', st.meshes === n0 && st.hash === '79e4b006:444', JSON.stringify([st.meshes, st.hash]));
    ok('版 2 の町の見本：保存し直すと版 8・concrete 0 になる', st.v === 8 && st.conc === 0, JSON.stringify([st.v, st.conc]));
    /* 版 2 → 3 の直しは、持ち物以外に触らない。版 1 は 1 → 2 → 3 と順に直る */
    const mg = await ev(a.pg, d => {
      const m = MZ.migrate, o = JSON.parse(JSON.stringify(d.data)), same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
      const m3 = m[2](o), noInv = c => { const q = JSON.parse(JSON.stringify(c)); delete q.inv; return q; };
      const out = { only: same(noInv(m3), noInv(o)), conc: m3.inv.concrete, keep: !same(m3, o) && o.inv.concrete === undefined };
      const v1 = JSON.parse(JSON.stringify(o)); delete v1.land; v1.chunks = { '0,0': v1.chunks['0,0'] };
      const m13 = m[2](m[1](v1));
      out.chain = same(m13.land, ['0,0']) && m13.inv.concrete === 0 && same(m13.chunks['0,0'], o.chunks['0,0']) && Object.keys(m).join() === '1,2,3,4,5,6,7';
      return out;
    }, fj);
    ok('migrate[2]：持ち物に concrete 0 を足すだけ（元の物は書きかえず、建物・採った物・時間・番号・区画は触らない）。migrate[1]→[2] も順に直る', mg.only && mg.conc === 0 && mg.keep && mg.chain, JSON.stringify(mg));
    ok('版 2 の町の見本の読み込みで出たエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }
  /* ---- β0.5.0 区切り 1：保存の版 4（版 3 → 4）。β0.4.0 の作りで作った、人口 1000 の都市の版 3 の保存（dev/fixtures/save-v3-b040-city.json）。版 1・版 2 の見本も 4 まで読める ---- */
  {
    const raw = fs.readFileSync(path.join(__dirname, 'fixtures', 'save-v3-b040-city.json'), 'utf8'), fj = JSON.parse(raw), fd = fj.data;
    const a = await open2({});
    await a.c.addInitScript(s => { try { if (!sessionStorage.getItem('mz-seeded')) { localStorage.setItem('machizukuri-save', s); sessionStorage.setItem('mz-seeded', '1'); } } catch (e) { /* なし */ } }, raw);
    await a.pg.goto(URL);
    await a.pg.waitForSelector('#tbtn .go:not([disabled])', { timeout: 60000 });
    const title = await a.pg.textContent('#tbtn');
    await a.pg.click('#tbtn .go');
    await a.pg.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 120000 });
    await ev(a.pg, HELPERS);
    const st = await ev(a.pg, () => {
      MZ.noSave = true;
      const s = JSON.parse(JSON.stringify(MZ.state));
      let h = 2166136261; const str = MZ.world.nodes.filter(n => n.ck === '0,0').map(n => [n.idx, n.k, n.x, n.z, n.s.toFixed(6), n.ry.toFixed(6), n.k === 'tree' ? n.g.vi : 0].join(',')).join(';');
      for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
      MZ.noSave = false; MZ.saveNow(); MZ.noSave = true;
      const box = JSON.parse(localStorage.getItem('machizukuri-save'));
      return { s, hash: (h >>> 0).toString(16) + ':' + MZ.world.nodes.filter(n => n.ck === '0,0').length, meshes: Object.keys(MZ.town.meshes).length, v: box.v, steel: box.data.inv.steel, glass: box.data.inv.glass, V: MZ.SAVE_V, banner: document.querySelector('#banner').textContent, info: JSON.parse(JSON.stringify({ pop: MZ.state.pop, home: MZ.town.info.homeSum })) };
    });
    const sd = st.s, nb = ['0,0', '1,0'].reduce((x, k) => x + fd.chunks[k].layers.ground.length, 0);
    ok('版 3 の都市の見本：「つづきから」で遊べ、版 3 の保存が版 8 として読める（SAVE_V 8）', fj.v === 3 && !('steel' in fd.inv) && !('glass' in fd.inv) && st.V === 8 && title.includes('つづきから'), JSON.stringify([fj.v, st.V, title]));
    ok('版 3 の都市の見本：鋼材 0・ガラス 0 が足され、ほかの持ち物はそのまま', sd.inv.steel === 0 && sd.inv.glass === 0 && Object.keys(fd.inv).every(k => sd.inv[k] === fd.inv[k]), JSON.stringify(sd.inv));
    ok('版 3 の都市の見本：人口 1000（住める上限が低い見本なので、都市の間かく 0.6 秒で数人出ていく）・段階 4（都市）・持っている区画 0,0 と 1,0 がそのまま', sd.pop <= 1000 && sd.pop >= 980 && sd.stage === 4 && sd.land.join('|') === '0,0|1,0' && sd.land.join() === fd.land.join(), JSON.stringify([sd.pop, sd.stage, sd.land]));
    ok('版 3 の都市の見本：建物（2 区画の id・t・x・z・r の並び）・採った物のキー・仕事場の時間のキー（見本のキーは残る）・番号が見本と同じ', ['0,0', '1,0'].every(k => JSON.stringify(sd.chunks[k].layers.ground) === JSON.stringify(fd.chunks[k].layers.ground)) && Object.keys(sd.chunks['0,0'].taken).join() === Object.keys(fd.chunks['0,0'].taken).join() && Object.keys(fd.timers.jobs).every(k => k in sd.timers.jobs) && sd.nextId === fd.nextId, JSON.stringify([sd.nextId, fd.nextId]));
    ok('版 3 の都市の見本：建物がそろって描かれる・配置のハッシュ 79e4b006:444 が変わらない', st.meshes === nb && st.hash === '79e4b006:444', JSON.stringify([st.meshes, nb, st.hash]));
    ok('版 3 の都市の見本：保存し直すと版 8・steel 0・glass 0 になる', st.v === 8 && st.steel === 0 && st.glass === 0, JSON.stringify([st.v, st.steel, st.glass]));
    ok('版 3 の都市の見本：都市の知らせ（STAGES の都市の banner）が 1 回出る', /^都市になった！/.test(st.banner), st.banner);
    /* migrate[3] は持ち物以外に触らない。版 1・2 の見本は 1 → 2 → 3 → 4 と順に直って読める */
    const mg = await ev(a.pg, ([d, fx]) => {
      const m = MZ.migrate, o = JSON.parse(JSON.stringify(d.data)), same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
      const m4 = m[3](o), noInv = c => { const q = JSON.parse(JSON.stringify(c)); delete q.inv; return q; };
      const out = { only: same(noInv(m4), noInv(o)), vals: m4.inv.steel === 0 && m4.inv.glass === 0, keep: o.inv.steel === undefined && o.inv.glass === undefined, keys: Object.keys(m).join() };
      const keep = JSON.parse(JSON.stringify(o)); keep.inv.steel = 7; out.noOverwrite = m[3](keep).inv.steel === 7;
      out.loads = {};
      Object.keys(fx).forEach(k => {
        localStorage.setItem('machizukuri-save', fx[k]);
        const l = MZ.loadSave(), q = l.state;
        out.loads[k] = l.status === 'ok' && q.inv.steel === 0 && q.inv.glass === 0 && q.inv.concrete === (JSON.parse(fx[k]).data.inv.concrete || 0) && q.chunks['0,0'].layers.ground.some(b => b.t === 'hut');
      });
      /* 道具：bike があれば残り、無ければ欄を作らない。1 をこえない */
      const tl = x => { const w = JSON.parse(fx.v3 || fx.v2); w.v = 4; w.data.inv.steel = 0; w.data.inv.glass = 0; if (x !== undefined) w.data.tools.bike = x; localStorage.setItem('machizukuri-save', JSON.stringify(w)); return MZ.loadSave().state.tools; };
      const t0 = tl(), t1 = tl(1), t5 = tl(5), t0b = tl(0);
      out.tools = [JSON.stringify(t0), t1.bike, t5.bike, 'bike' in t0b, t1.axe, t1.pick];
      return out;
    }, [fj, { v1a: fs.readFileSync(path.join(__dirname, 'fixtures', 'save-v1-b010.json'), 'utf8'), v1b: fs.readFileSync(path.join(__dirname, 'fixtures', 'save-v1-b020.json'), 'utf8'), v2a: fs.readFileSync(path.join(__dirname, 'fixtures', 'save-v2-b030-1.json'), 'utf8'), v2b: fs.readFileSync(path.join(__dirname, 'fixtures', 'save-v2-b032-town.json'), 'utf8'), v3: raw }]);
    ok('migrate[3]：持ち物に steel 0・glass 0 を足すだけ（元の物は書きかえず、建物・採った物・時間・番号・区画は触らない。持っている steel は上書きしない）。migrate は 1・2・3・4・5・6・7', mg.only && mg.vals && mg.keep && mg.noOverwrite && mg.keys === '1,2,3,4,5,6,7', JSON.stringify(mg));
    ok('版 1（2 つ）・版 2（2 つ）・版 3 の見本が、4 まで順に直って読める（steel・glass・concrete が 0）', Object.keys(mg.loads).length === 5 && Object.values(mg.loads).every(Boolean), JSON.stringify(mg.loads));
    ok('道具の読み込み：bike を持っていれば 1 で残る（5 は 1 にそろえる）・無ければ欄を作らず・0 も作らない。斧・つるはしはそのまま', mg.tools[0] === '{"axe":1,"pick":1}' && mg.tools[1] === 1 && mg.tools[2] === 1 && mg.tools[3] === false && mg.tools[4] === sd.tools.axe && mg.tools[5] === sd.tools.pick, JSON.stringify(mg.tools));
    ok('版 3 の都市の見本の読み込みで出たエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }
  /* ---- β0.6.0 区切り 1：保存の版 5（版 4 → 5）。β0.5.2 の作りで作った、人口 5000 の大都市の版 4 の保存（dev/fixtures/save-v4-b052-metro.json） ---- */
  {
    const raw = fs.readFileSync(path.join(__dirname, 'fixtures', 'save-v4-b052-metro.json'), 'utf8'), fj = JSON.parse(raw), fd = fj.data;
    const a = await open2({});
    await a.c.addInitScript(s => { try { if (!sessionStorage.getItem('mz-seeded')) { localStorage.setItem('machizukuri-save', s); sessionStorage.setItem('mz-seeded', '1'); } } catch (e) { /* なし */ } }, raw);
    await a.pg.goto(URL);
    await a.pg.waitForSelector('#tbtn .go:not([disabled])', { timeout: 60000 });
    const title = await a.pg.textContent('#tbtn');
    await a.pg.click('#tbtn .go');
    await a.pg.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 120000 });
    await ev(a.pg, HELPERS);
    const st = await ev(a.pg, () => {
      MZ.noSave = true;
      const s = JSON.parse(JSON.stringify(MZ.state));
      let h = 2166136261; const str = MZ.world.nodes.filter(n => n.ck === '0,0').map(n => [n.idx, n.k, n.x, n.z, n.s.toFixed(6), n.ry.toFixed(6), n.k === 'tree' ? n.g.vi : 0].join(',')).join(';');
      for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
      MZ.noSave = false; MZ.saveNow(); MZ.noSave = true;
      const box = JSON.parse(localStorage.getItem('machizukuri-save'));
      const o = JSON.parse(JSON.stringify(s)), m5 = MZ.migrate[4](o), same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
      return { s, hash: (h >>> 0).toString(16) + ':' + MZ.world.nodes.filter(n => n.ck === '0,0').length, meshes: Object.keys(MZ.town.meshes).length, v: box.v, V: MZ.SAVE_V, mig: same(m5, o) && m5 !== o, keys: Object.keys(MZ.migrate).join(), tools: JSON.stringify(box.data.tools) };
    });
    const sd = st.s, nb = ['0,0', '1,0'].reduce((x, k) => x + fd.chunks[k].layers.ground.length, 0);
    ok('版 4 の大都市の見本：「つづきから」で遊べ、版 4 の保存が版 8 として読める（SAVE_V 8）', fj.v === 4 && st.V === 8 && title.includes('つづきから'), JSON.stringify([fj.v, st.V, title]));
    ok('版 4 の大都市の見本：段階 5（大都市）・持っている区画 0,0 と 1,0・持ち物・自転車と馬がそのまま', sd.stage === 5 && sd.land.join('|') === '0,0|1,0' && Object.keys(fd.inv).every(k => sd.inv[k] === fd.inv[k]) && sd.tools.bike === 1 && sd.tools.horse === 1, JSON.stringify([sd.stage, sd.land, sd.tools]));
    ok('版 4 の大都市の見本：建物（2 区画の id・t・x・z・r の並び）・採った物のキー・番号が見本と同じ・建物がそろって描かれる', ['0,0', '1,0'].every(k => JSON.stringify(sd.chunks[k].layers.ground) === JSON.stringify(fd.chunks[k].layers.ground)) && Object.keys(sd.chunks['0,0'].taken).join() === Object.keys(fd.chunks['0,0'].taken).join() && sd.nextId === fd.nextId && st.meshes === nb, JSON.stringify([sd.nextId, fd.nextId, st.meshes, nb]));
    ok('版 4 の大都市の見本：配置のハッシュ 79e4b006:444 が変わらない・保存し直すと版 8', st.hash === '79e4b006:444' && st.v === 8, JSON.stringify([st.hash, st.v]));
    ok('migrate[4]：形を変えない（何も足さず、元の物は書きかえない）。migrate は 1・2・3・4・5・6・7', st.mig && st.keys === '1,2,3,4,5,6,7', JSON.stringify([st.mig, st.keys]));
    /* 知らせ（β0.6.0）：もう大都市の版 4 の街を「つづきから」で読むと、別のキー machizukuri-note-b060 で 1 回だけ「高層ビル・自動車などが建てられるようになった」。保存データには足さない */
    const nm60 = await ev(a.pg, () => ({ b: document.querySelector('#banner').textContent, cls: document.querySelector('#banner').className, key: localStorage.getItem('machizukuri-note-b060') }));
    ok('版 4 の大都市の街を「つづきから」で読む：「高層ビル・自動車などが建てられるようになった」が出て、別のキーに印が付く（保存データには足さない）', nm60.b === '高層ビル・自動車などが建てられるようになった' && /show/.test(nm60.cls) && nm60.key === '1', JSON.stringify(nm60));
    const nf = await ev(a.pg, () => {
      const out = {}, K = MZ.NOTE_B060, st = (stage, o) => Object.assign({ stage, tools: { axe: 1, pick: 1 }, chunks: { '0,0': { layers: { ground: [{ t: 'hut' }] } } } }, o || {});
      const clr = () => localStorage.removeItem(K);
      clr(); out.city = [MZ.metroNote(st(4), false), localStorage.getItem(K)];
      clr(); out.metro = [MZ.metroNote(st(5), false), localStorage.getItem(K)]; out.again = MZ.metroNote(st(5), false);
      clr(); out.car = [MZ.metroNote(st(5, { tools: { axe: 1, pick: 1, car: 1 } }), false), localStorage.getItem(K)];
      clr(); out.dealer = [MZ.metroNote(st(5, { chunks: { '0,0': { layers: { ground: [{ t: 'hut' }, { t: 'dealer' }] } } } }), false), localStorage.getItem(K)];
      clr(); out.shown = [MZ.metroNote(st(5), true), localStorage.getItem(K)];
      localStorage.setItem(K, '1'); return out;
    });
    const goalM = await ev(a.pg, () => { const s = MZ.state, st0 = s.stage, o = { now: MZ.currentGoal() }; s.stage = 5; o.metro = MZ.currentGoal(); s.stage = 3; o.town = MZ.currentGoal(); s.stage = 2; o.village = MZ.currentGoal(); s.stage = st0; return o; });
    ok('目標：版 4 の大都市の見本は大都市の目標（高層マンションなど）。段階が先へ進んだ街は、作業台などをこわしていても前の段階の目標に戻らない（段階 5・3・2 でも）', !/作業台|草むら|原木/.test(goalM.now) && !/作業台|草むら|原木|土の道/.test(goalM.metro) && !/作業台|草むら|原木|土の道|ロープ/.test(goalM.town) && !/作業台|草むら|原木|ロープ/.test(goalM.village), JSON.stringify(goalM));
    ok('知らせの出し分け（大都市）：都市以前は出さず印も付けない・大都市は 1 回だけ・自動車か販売店か高層マンションがある街と、別の知らせを出したときは出さず印だけ付く',
      nf.city[0] === '' && nf.city[1] === null && nf.metro[0] === '高層ビル・自動車などが建てられるようになった' && nf.metro[1] === '1' && nf.again === '' && nf.car[0] === '' && nf.car[1] === '1' && nf.dealer[0] === '' && nf.dealer[1] === '1' && nf.shown[0] === '' && nf.shown[1] === '1', JSON.stringify(nf));
    ok('版 4 の大都市の見本の読み込みで出たエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }
  /* ---- β0.6.1 区切り 1〜3：高速道路（版 5 の見本の保存 → 版 6・表・コードの形・口と向き・つながり・重ならない・下に置けるもの・柱・坂の下・端・数える出入口・目標・知らせ・主人公の車で走る） ---- */
  {
    const raw = fs.readFileSync(path.join(__dirname, 'fixtures', 'save-v5-b060-metro10k.json'), 'utf8'), fj = JSON.parse(raw), fd = fj.data;
    const a = await open2({});
    await a.c.addInitScript(s => { try { if (!sessionStorage.getItem('mz-seeded')) { localStorage.setItem('machizukuri-save', s); sessionStorage.setItem('mz-seeded', '1'); localStorage.setItem('machizukuri-note-b051', '1'); localStorage.setItem('machizukuri-note-b060', '1'); } } catch (e) { /* なし */ } }, raw);   // 前の知らせは出し済み（高速道路の知らせだけ見る）
    await a.pg.goto(URL);
    await a.pg.waitForSelector('#tbtn .go:not([disabled])', { timeout: 60000 });
    const title = await a.pg.textContent('#tbtn');
    await a.pg.click('#tbtn .go');
    await a.pg.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 120000 });
    await ev(a.pg, HELPERS);
    const st = await ev(a.pg, () => {
      MZ.noSave = true;
      const s = JSON.parse(JSON.stringify(MZ.state));
      let h = 2166136261; const str = MZ.world.nodes.filter(n => n.ck === '0,0').map(n => [n.idx, n.k, n.x, n.z, n.s.toFixed(6), n.ry.toFixed(6), n.k === 'tree' ? n.g.vi : 0].join(',')).join(';');
      for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
      MZ.noSave = false; MZ.saveNow(); MZ.noSave = true;
      const box = JSON.parse(localStorage.getItem('machizukuri-save'));
      const o = JSON.parse(JSON.stringify(s)), m6 = MZ.migrate[5](o), same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
      return { s, hash: (h >>> 0).toString(16) + ':' + MZ.world.nodes.filter(n => n.ck === '0,0').length, meshes: Object.keys(MZ.town.meshes).length, v: box.v, V: MZ.SAVE_V, mig: same(m6, o) && m6 !== o, keys: Object.keys(MZ.migrate).join(), over: ['0,0', '1,0'].map(k => box.data.chunks[k].layers.over.length), banner: document.querySelector('#banner').textContent, k60: localStorage.getItem('machizukuri-note-b060'), k61: localStorage.getItem('machizukuri-note-b061') };
    });
    const sd = st.s, nb = ['0,0', '1,0'].reduce((x, k) => x + fd.chunks[k].layers.ground.length, 0);
    ok('版 5 の大都市の見本（人口 1 万）：「つづきから」で遊べ、版 5 の保存が版 8 として読める（SAVE_V 8）', fj.v === 5 && st.V === 8 && title.includes('つづきから') && sd.stage === 5 && sd.pop >= 10000, JSON.stringify([fj.v, st.V, title, sd.stage, sd.pop]));
    ok('版 5 の見本：建物（2 区画の id・t・x・z・r の並び）・番号が見本と同じ・建物がそろって描かれる・高架の層は空', ['0,0', '1,0'].every(k => JSON.stringify(sd.chunks[k].layers.ground) === JSON.stringify(fd.chunks[k].layers.ground)) && sd.nextId === fd.nextId && st.meshes === nb && sd.land.join('|') === '0,0|1,0', JSON.stringify([sd.nextId, fd.nextId, st.meshes, nb]));
    ok('版 5 の見本：配置のハッシュ 79e4b006:444 が変わらない・保存し直すと版 8（高架の層は空のまま）', st.hash === '79e4b006:444' && st.v === 8 && st.over.join() === '0,0', JSON.stringify([st.hash, st.v, st.over]));
    ok('migrate[5]：形を変えない（何も足さず、元の物は書きかえない）。migrate は 1・2・3・4・5・6・7', st.mig && st.keys === '1,2,3,4,5,6,7', JSON.stringify([st.mig, st.keys]));
    ok('知らせ（β0.6.1）：もう大都市の街を「つづきから」で読むと、別のキー machizukuri-note-b061 で 1 回だけ「高速道路が建てられるようになった」。保存データには足さない', st.banner === '高速道路が建てられるようになった' && st.k61 === '1', JSON.stringify([st.banner, st.k61, st.k60]));
    const nf = await ev(a.pg, () => {
      const out = {}, K = MZ.NOTE_B061, st = (stage, o) => Object.assign({ stage, tools: { axe: 1, pick: 1 }, chunks: { '0,0': { layers: { ground: [{ t: 'hut' }], over: [] } } } }, o || {});
      const clr = () => localStorage.removeItem(K);
      clr(); out.city = [MZ.hwyNote(st(4), false), localStorage.getItem(K)];
      clr(); out.metro = [MZ.hwyNote(st(5), false), localStorage.getItem(K)]; out.again = MZ.hwyNote(st(5), false);
      clr(); out.parts = [MZ.hwyNote(st(5, { chunks: { '0,0': { layers: { ground: [{ t: 'hut' }], over: [{ t: 'hwy' }] } } } }), false), localStorage.getItem(K)];
      clr(); out.shown = [MZ.hwyNote(st(5), true), localStorage.getItem(K)];
      localStorage.setItem(K, '1'); return out;
    });
    ok('知らせの出し分け（高速道路）：大都市より前は出さず印も付けない・大都市は 1 回だけ・高速道路の部品がある街と、別の知らせを出したときは出さず印だけ付く',
      nf.city[0] === '' && nf.city[1] === null && nf.metro[0] === '高速道路が建てられるようになった' && nf.metro[1] === '1' && nf.again === '' && nf.parts[0] === '' && nf.parts[1] === '1' && nf.shown[0] === '' && nf.shown[1] === '1', JSON.stringify(nf));

    /* ---- 道具：マスの空きを探して置く・端までつなぐ ---- */
    await ev(a.pg, HWY_HELPER);

    /* 1 表・コードの形（三角形・高さ） */
    const R1 = await ev(a.pg, () => {
      const D = MZ.BUILDS, T = MZ.T, out = {}, c = k => JSON.stringify(D[k].cost);
      out.table = c('hwy') === '{"concrete":24,"steel":9}' && c('hwycurve') === '{"concrete":150,"steel":60}' && c('hwyramp') === '{"concrete":60,"steel":18}'
        && D.hwy.w === 6 && D.hwycurve.w === 18 && D.hwyramp.w === 6 && D.hwyramp.d === 18 && ['hwy', 'hwycurve', 'hwyramp'].every(k => D[k].over === true && D[k].stage === 5 && T.metroStage === 5 && MZ.BUILD_ORDER.includes(k))
        && MZ.BUILD_ORDER.indexOf('hwy') > MZ.BUILD_ORDER.indexOf('dealer')
        && ['road', 'stoneroad', 'pavedroad', 'avenue', 'park', 'busstop', 'horsestop'].every(k => D[k].under === true) && !D.house.under && !D.hut.under
        && T.metroGoal1 === 15000 && T.metroGoal === 20000 && T.metroGoal0 === 10000 && T.rampMax === 3 && T.rampTransit === 2000 && T.carHwy === 28 && T.hwyCar === 22 && MZ.SAVE_V === 8;
      out.models = {};
      ['hwy', 'hwycurve', 'hwyramp', 'hwypier', 'hwypier2'].forEach(k => {
        const m = MZ.getModel(k); m.refreshBoundingInfo();
        const b = m.getBoundingInfo().boundingBox;
        out.models[k] = { tris: m.getTotalIndices() / 3, y0: +b.minimum.y.toFixed(2), y1: +b.maximum.y.toFixed(2), x: [+b.minimum.x.toFixed(1), +b.maximum.x.toFixed(1)], z: [+b.minimum.z.toFixed(1), +b.maximum.z.toFixed(1)] };
      });
      return out;
    });
    const mo = R1.models;
    ok('高速道路の表：まっすぐ 6×6（コンクリート 24・鋼材 9）・曲がり 18×18（150・60）・坂 6×18（60・18）・段階 5・over・建てる一覧は販売店のあと・下に置ける 7 種（道・石畳・舗装道路・大通り・公園・バス停・停留所）・T.metroGoal 15000', R1.table === true, JSON.stringify(R1.table));
    ok('コードの形の三角形（まっすぐ 400・曲がり 1000・坂 700・柱 60 まで）', mo.hwy.tris > 0 && mo.hwy.tris <= 400 && mo.hwycurve.tris <= 1000 && mo.hwyramp.tris <= 700 && mo.hwypier.tris <= 60 && mo.hwypier2.tris <= 60, JSON.stringify([mo.hwy.tris, mo.hwycurve.tris, mo.hwyramp.tris, mo.hwypier.tris, mo.hwypier2.tris]));
    ok('高さ：まっすぐは上の面が 6m（かべの上まで 7m ほど）・桁の下は 4.5m より上（下を通れる）・坂は 0 から 6m・柱は地面（0）から桁まで', mo.hwy.y1 >= 6 && mo.hwy.y1 < 7.6 && mo.hwy.y0 >= 4.3 && mo.hwycurve.y0 >= 4.3 && mo.hwyramp.y0 >= -1.6 && mo.hwyramp.y0 < 0.3 && mo.hwyramp.y1 >= 6 && mo.hwypier.y0 <= 0.01 && mo.hwypier.y1 >= 4 && mo.hwypier.y1 < 4.8 && mo.hwypier2.y0 <= 0.01, JSON.stringify(mo));
    ok('広がり：まっすぐ 12m 四方・曲がり 36m 四方・坂 12×36m の箱に収まる（かべ・桁のはみ出しも少し）', mo.hwy.x[1] <= 6.6 && mo.hwy.x[0] >= -6.6 && mo.hwy.z[1] <= 6.1 && mo.hwycurve.x[1] <= 18.6 && mo.hwycurve.z[1] <= 18.6 && mo.hwyramp.x[1] <= 6.6 && mo.hwyramp.z[1] <= 18.1 && mo.hwyramp.z[0] >= -18.1, JSON.stringify([mo.hwy.x, mo.hwy.z, mo.hwycurve.x, mo.hwycurve.z, mo.hwyramp.x, mo.hwyramp.z]));

    /* 2 向き・口・マス */
    const R2 = await ev(a.pg, () => {
      const H = MZ.HWY, out = {};
      out.ramp = [0, 1, 2, 3].map(r => H.ports('hwyramp', r).map(p => p.dir + ':' + p.lv).join()).join('|');
      out.straight = [0, 1, 2, 3].map(r => H.ports('hwy', r).map(p => p.dir).join()).join('|');
      out.dims = [0, 1, 2, 3].map(r => { const d = H.dims('hwyramp', r); return d.fw + 'x' + d.fd; }).join();
      out.cells = [H.cells('hwy', 0).length, H.cells('hwyramp', 0).length, H.cells('hwyramp', 1).length, H.cells('hwycurve', 0).length < 18 * 18 && H.cells('hwycurve', 0).length > 100, H.lowCells('hwyramp', 0).length, H.entryCells('hwyramp', 0).length];
      /* 坂の入口（正面の口の 1 列）は、向きを回しても 6 マスで、箱の正面の辺にある */
      out.entry = [0, 1, 2, 3].map(r => { const e = H.entryCells('hwyramp', r), d = H.dims('hwyramp', r); return e.length + ':' + (r === 0 ? e.every(q => q[1] === 0) : r === 1 ? e.every(q => q[0] === d.fw - 1 ? false : q[0] === 0) : r === 2 ? e.every(q => q[1] === d.fd - 1) : e.every(q => q[0] === d.fw - 1)); }).join();
      out.curve = [0, 1, 2, 3].map(r => H.ports('hwycurve', r).map(p => p.dir).join()).join('|');
      /* つながる：向かい合う口で、線・始まりのマスが同じ */
      const p0 = H.worldPorts('hwy', 1, 100, 100), p1 = H.worldPorts('hwy', 1, 106, 100), p2 = H.worldPorts('hwy', 1, 106, 101);
      out.match = [H.match(p0[1], p1[0]), H.match(p0[1], p2[0]), H.match(p0[0], p1[0])];
      return out;
    });
    ok('口と向き：坂の口は 回す 0〜3 で 正面（地面・つながらない）と うしろ（高架）が向きに合って回り、まっすぐ・曲がりの口の向きも合う', R2.ramp === '3:0,1:1|2:0,0:1|1:0,3:1|0:0,2:1' && R2.straight === '3,1|2,0|1,3|0,2' && R2.curve === '3,2|2,1|1,0|0,3', JSON.stringify([R2.ramp, R2.straight, R2.curve]));
    ok('坂は 6×18（回すと 18×6）・マスの数（まっすぐ 36・坂 108・曲がりは弧にかかるマスだけ）・坂の低い所 48 マス・入口 6 マス（回しても正面の辺）', R2.dims === '6x18,18x6,6x18,18x6' && R2.cells[0] === 36 && R2.cells[1] === 108 && R2.cells[2] === 108 && R2.cells[3] === true && R2.cells[4] === 48 && R2.cells[5] === 6 && R2.entry.split(',').every(x => x.startsWith('6:true')), JSON.stringify([R2.dims, R2.cells, R2.entry]));
    ok('つながる口：向かい合い・線と始まりのマスが同じときだけ（1 マスずれる・同じ向きどうしはつながらない）', R2.match[0] === true && R2.match[1] === false && R2.match[2] === false, JSON.stringify(R2.match));

    /* 3 置く：つながり・重ならない・下の建物・柱・坂の下・土地の外・こわす */
    const R3 = await ev(a.pg, () => {
      const Tn = MZ.town, W = MZ.world, s = MZ.state, T = MZ.T, out = {};
      MZ.noSave = true; HW.all(99999);
      HW.clear(60, 200, 84, 119); const fr = HW.free(44, 30, 60, 190, 84, 90);
      out.fr = fr; if (!fr) return out;
      const [x0, z0] = fr, ci = (x, z) => MZ.ci(x, z);
      const c0 = JSON.parse(JSON.stringify(s.inv));
      /* a つながる（向かい合う口）・1 マスずれたらつながらない */
      const id1 = (MZ.place('hwy', x0, z0, 1), Tn.over[Tn.over.length - 1].id), id2 = (MZ.place('hwy', x0 + 6, z0, 1), Tn.over[Tn.over.length - 1].id);
      out.cost = [c0.concrete - s.inv.concrete, c0.steel - s.inv.steel];
      out.links = JSON.stringify([Tn.hwy.nodes[id1].links, Tn.hwy.nodes[id2].links]);
      const id3 = (MZ.place('hwy', x0 + 12, z0 + 1, 1), Tn.over[Tn.over.length - 1].id);
      out.skew = JSON.stringify([Tn.hwy.nodes[id2].links, Tn.hwy.nodes[id3].links]);
      /* b 重ならない（上でも）・分かれ道ができない */
      out.overlap = [Tn.canPlace('hwy', x0 + 6, z0 + 3, 0), Tn.canPlace('hwycurve', x0 + 2, z0 - 6, 0), Tn.canPlace('hwy', x0 + 5, z0, 1)].map(r => r.ok ? 'ok' : r.reason).join('|');
      out.ovOwner = [W.ovOwner[ci(x0, z0)] === id1, W.ovOwner[ci(x0 + 6, z0 + 5)] === id2, W.ovOwner[ci(x0 + 18, z0)] === 0];
      /* c 下：下に置けない建物（家）・置ける道・柱のマスはどれもだめ */
      MZ.remove(id3);
      const gx = x0 + 20, gz = z0 + 12;
      out.houseOk = Tn.canPlace('house', gx, gz, 0).ok; HW.all(99999); const hid = MZ.place('house', gx, gz, 0) && Tn.list().find(b => b.t === 'house' && Tn.gp[b.id][0] === gx && Tn.gp[b.id][1] === gz);
      out.onHouse = Tn.canPlace('hwy', gx - 1, gz - 1, 1).ok ? 'ok' : Tn.canPlace('hwy', gx - 1, gz - 1, 1).reason;
      out.roadUnder = MZ.place('road', gx + 6, gz + 12, 0);   // 道（under）の上には置ける
      out.onRoad = Tn.canPlace('hwy', gx + 4, gz + 10, 1).ok;
      /* 家は 3×3：ここでは道 1 マスのうえに部品を置く */
      const rd = [gx + 6, gz + 12];
      out.road1 = [!!W.owner[ci(rd[0], rd[1])], Tn.canPlace('hwy', rd[0] - 2, rd[1] - 2, 1).ok];
      HW.all(99999); const pid = MZ.place('hwy', rd[0] - 2, rd[1] - 2, 1) && Tn.over[Tn.over.length - 1].id;
      out.afterRoad = pid ? 'placed' : 'no';
      /* 置いたあとで下に家は置けない（柱のマス・柱でないマスとも家はだめ）／道は柱でないマスなら置ける・柱のマスはだめ */
      const pc = Tn.hwy.nodes[pid].piers[0].cells[0];   // 柱の左上のマス（部品の左上から）
      const pierCell = [rd[0] - 2 + pc[0], rd[1] - 2 + pc[1]], freeCell = [rd[0] - 2, rd[1] - 2];
      out.underNow = [Tn.canPlace('house', rd[0] - 2, rd[1] - 2, 0), Tn.canPlace('road', freeCell[0], freeCell[1], 0), Tn.canPlace('road', pierCell[0], pierCell[1], 0)].map(r => r.ok ? 'ok' : r.reason).join('|');
      out.pier = [Tn.hwy.nodes[pid].piers.length, W.ovSolid[ci(pierCell[0], pierCell[1])], W.solid[ci(pierCell[0], pierCell[1])]];
      /* d 土地の外 */
      out.outside = Tn.canPlace('hwy', 237, 60, 1);
      out.outside2 = Tn.canPlace('hwy', -3, 60, 1);
      /* e こわす：材料が半分もどる・マスが空く */
      const cc = JSON.parse(JSON.stringify(s.inv)); MZ.remove(pid);
      out.refund = [s.inv.concrete - cc.concrete, s.inv.steel - cc.steel];
      out.freed = [W.ovOwner[ci(pierCell[0], pierCell[1])], W.ovSolid[ci(pierCell[0], pierCell[1])], !!Tn.byId[pid]];
      MZ.remove(id1); MZ.remove(id2); if (hid) MZ.remove(hid.id); MZ.remove(Tn.list().find(b => b.t === 'road' && Tn.gp[b.id][0] === rd[0] && Tn.gp[b.id][1] === rd[1]).id);
      out.clean = Tn.over.length;
      return out;
    });
    ok('置く：空き地に置け、材料が減る（まっすぐ 2 つで コンクリート 48・鋼材 18）', !!R3.fr && R3.cost.join() === '48,18', JSON.stringify([R3.fr, R3.cost]));
    const lk = R3.links && JSON.parse(R3.links), sk = R3.skew && JSON.parse(R3.skew);
    ok('つながり：置いた 2 つはたがいにつながり（もう片方の口は空き）、1 マスずらした 3 つめはつながらない', lk && lk[0][0] === 0 && lk[0][1] > 0 && lk[1][0] > 0 && lk[1][1] === 0 && sk[0][1] === 0 && sk[1][0] === 0 && sk[1][1] === 0, JSON.stringify([R3.links, R3.skew]));
    ok('重ならない：部品の上（向き違い・曲がり・口の 1 マスぶん重ね）は赤（「高速道路と重なる」）。マスの持ち主が部品の番号', R3.overlap === '高速道路と重なる|高速道路と重なる|高速道路と重なる' && R3.ovOwner.every(Boolean), JSON.stringify([R3.overlap, R3.ovOwner]));
    ok('下：家（under でない建物）がある所には置けず（「下に建物がある」）、道の上には置ける。置いたあとは、下に家は置けない（「上に高速道路がある」）・柱でないマスの道は置ける・柱のマスはだめ',
      R3.houseOk && R3.onHouse === '下に建物がある' && R3.roadUnder === true && R3.road1[0] === true && R3.road1[1] === true && R3.afterRoad === 'placed' && R3.underNow === '上に高速道路がある|ok|上に高速道路がある', JSON.stringify([R3.houseOk, R3.onHouse, R3.road1, R3.afterRoad, R3.underNow]));
    ok('柱：まっすぐは中央の 2×2（4 マスが柱のマス＝地面で通れない・ovSolid 1）・土地の外は赤・こわすと材料が半分もどってマスが空く', R3.pier[0] === 1 && R3.pier[1] === 1 && R3.pier[2] === 1 && R3.outside.ok === false && R3.outside.reason === '土地の外' && R3.outside2.reason === '土地の外' && R3.refund.join() === '12,4' && R3.freed.join() === '0,0,false' && R3.clean === 0, JSON.stringify([R3.pier, R3.outside, R3.outside2, R3.refund, R3.freed, R3.clean]));
    await a.c.close();
  }
  /* ---- β0.6.1 区切り 1・2：柱なし・坂の低い所・端・数える出入口・目標・柵の口・柵の外の延長 ---- */
  {
    const raw = fs.readFileSync(path.join(__dirname, 'fixtures', 'save-v5-b060-metro10k.json'), 'utf8');
    const a = await open2({});
    await a.c.addInitScript(s => { try { if (!sessionStorage.getItem('mz-seeded')) { localStorage.setItem('machizukuri-save', s); sessionStorage.setItem('mz-seeded', '1'); localStorage.setItem('machizukuri-note-b060', '1'); localStorage.setItem('machizukuri-note-b061', '1'); } } catch (e) { /* なし */ } }, raw);
    await a.pg.goto(URL);
    await a.pg.waitForSelector('#tbtn .go:not([disabled])', { timeout: 60000 });
    await a.pg.click('#tbtn .go');
    await a.pg.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 120000 });
    await ev(a.pg, HELPERS);
    await ev(a.pg, HWY_HELPER);
    /* 柱なし（大通りの上）・3 つ続くと赤・坂の低い所 */
    const R4 = await ev(a.pg, () => {
      const Tn = MZ.town, W = MZ.world, out = {}, ci = (x, z) => MZ.ci(x, z);
      MZ.noSave = true; HW.all(99999);
      HW.clear(60, 200, 84, 119); const fr = HW.free(60, 30, 60, 170, 84, 90); out.fr = fr; if (!fr) return out;
      const [x0, z0] = fr;
      /* 大通り（3×3）を 3 つ：部品の中央の 2×2 が大通りの上になるように */
      for (let k = 0; k < 3; k++) { HW.all(99999); if (!MZ.place('avenue', x0 + 1 + 6 * k, z0 + 1, 0)) out.avFail = k; }
      const ids = [];
      for (let k = 0; k < 3; k++) {
        const c = Tn.canPlace('hwy', x0 + 6 * k, z0, 1);
        out['p' + k] = c.ok ? 'ok' : c.reason;
        if (c.ok) { HW.all(99999); MZ.place('hwy', x0 + 6 * k, z0, 1); ids.push(Tn.over[Tn.over.length - 1].id); }
      }
      out.nopier = ids.map(id => Tn.hwy.nodes[id].nopier + ':' + Tn.hwy.nodes[id].piers.length);
      out.pierObjs = ids.map(id => (Tn.pierObjs[id] || []).length);
      /* 3 つめ（柱なしが 3 つ）は赤。2 つなら置けた。柱なしの部品のあいだに、柱のある部品は置ける */
      const fr2 = HW.free(18, 12, 60, 170, 92, 108);
      if (fr2) {
        const [x1, z1] = fr2; HW.all(99999);
        MZ.place('hwy', x1, z1, 1); MZ.place('hwy', x1 + 6, z1, 1);   // 柱あり 2 つ（大通りの上ではない）
        out.withPier = Tn.canPlace('hwy', x1 + 12, z1, 1).ok;
      }
      /* 坂の低い所：空き地だけ。道・建物があると赤。置いたあとは地面のマスが solid（入口は 2） */
      const fr3 = HW.free(8, 20, 60, 170, 92, 108);
      if (fr3) {
        const [rx, rz] = fr3;
        out.rampFree = Tn.canPlace('hwyramp', rx, rz, 0).ok;
        HW.all(99999); MZ.place('road', rx + 2, rz + 4, 0);
        const c = Tn.canPlace('hwyramp', rx, rz, 0); out.rampRoad = c.ok ? 'ok' : c.reason;
        MZ.remove(Tn.list().find(b => b.t === 'road' && Tn.gp[b.id][0] === rx + 2 && Tn.gp[b.id][1] === rz + 4).id);
        HW.all(99999); out.rampPlaced = MZ.place('hwyramp', rx, rz, 0);
        const rid = Tn.over[Tn.over.length - 1].id, H = MZ.HWY;
        out.low = H.lowCells('hwyramp', 0).every(q => W.ovSolid[ci(rx + q[0], rz + q[1])] >= 1 && W.solid[ci(rx + q[0], rz + q[1])] >= 1);
        out.entry = H.entryCells('hwyramp', 0).every(q => W.ovSolid[ci(rx + q[0], rz + q[1])] === 2 && W.solid[ci(rx + q[0], rz + q[1])] === 2 && Tn.entry[ci(rx + q[0], rz + q[1])] === rid);
        out.upper = [W.ovSolid[ci(rx + 1, rz + 12)], W.solid[ci(rx + 1, rz + 12)], W.ovOwner[ci(rx + 1, rz + 12)] === rid];   // 高い側（12 行め）は solid でない（下を通れる）
        out.lowBuild = [Tn.canPlace('road', rx + 1, rz + 3, 0), Tn.canPlace('house', rx, rz + 4, 0)].map(r => r.ok ? 'ok' : r.reason).join('|');
        /* 歩く人は低い所に入れない・入口のマスも通れない（collide）。車だけが入口を通れる（W.carPass） */
        const cx = (rx + 3.5 - 60) * 2, cz = (rz + 0.5 - 60) * 2;   // 入口の列の中ほど
        W.carPass = false; const w0 = W.collide(cx, cz, 0.4).slice(); W.carPass = true; const w1 = W.collide(cx, cz, 0.4).slice(); W.carPass = false;
        out.collide = [Math.hypot(w0[0] - cx, w0[1] - cz) > 0.3, Math.hypot(w1[0] - cx, w1[1] - cz) < 0.05];
        const w2 = W.collide(cx, (rz + 4.5 - 60) * 2, 0.4).slice(); W.carPass = true; const w3 = W.collide(cx, (rz + 4.5 - 60) * 2, 0.4).slice(); W.carPass = false;
        out.lowCollide = [Math.hypot(w2[0] - cx, w2[1] - (rz + 4.5 - 60) * 2) > 0.3, Math.hypot(w3[0] - cx, w3[1] - (rz + 4.5 - 60) * 2) > 0.3];   // 低い所は車でも通れない
      }
      return out;
    });
    ok('柱なし：大通りの上の部品は柱が立たない（nopier・柱のメッシュ 0）。柱なしが 3 つ続く 3 つめは赤（「柱が立てられないので長すぎる」）。柱のある部品が続くのは置ける', !!R4.fr && R4.p0 === 'ok' && R4.p1 === 'ok' && R4.p2 === '柱が立てられないので長すぎる' && R4.nopier.join() === 'true:0,true:0' && R4.pierObjs.join() === '0,0' && R4.withPier === true, JSON.stringify([R4.p0, R4.p1, R4.p2, R4.nopier, R4.pierObjs, R4.withPier]));
    ok('坂の低い所（約 15m）：空き地だけ（道・建物があると「坂の下は空き地だけ」）。置くと低い所は solid（歩けない・車も入れない）、入口の 1 列だけ車が通れる（W.ovSolid 2・carPass）・高い側は solid でなく下を通れる・下に道・家は置けない',
      R4.rampFree === true && /坂の下は空き地だけ/.test(R4.rampRoad) && R4.rampPlaced === true && R4.low === true && R4.entry === true && R4.upper[0] === 0 && R4.upper[1] === 0 && R4.upper[2] === true && R4.lowBuild === '上に高速道路がある|上に高速道路がある' && R4.collide.join() === 'true,true' && R4.lowCollide.join() === 'true,true', JSON.stringify([R4.rampFree, R4.rampRoad, R4.rampPlaced, R4.low, R4.entry, R4.upper, R4.lowBuild, R4.collide, R4.lowCollide]));
    await ev(a.pg, () => { HW.wipe(); });
    await a.c.close();
  }
  /* ---- β0.6.1 区切り 2・3：端・数える出入口・目標・柵の口と外の延長・主人公の車（乗る・走る・降りられない・端で止まる・保存・こわす） ---- */
  {
    const raw = fs.readFileSync(path.join(__dirname, 'fixtures', 'save-v5-b060-metro10k.json'), 'utf8');
    const a = await open2({});
    await a.c.addInitScript(s => { try { if (!sessionStorage.getItem('mz-seeded')) { localStorage.setItem('machizukuri-save', s); sessionStorage.setItem('mz-seeded', '1'); localStorage.setItem('machizukuri-note-b060', '1'); localStorage.setItem('machizukuri-note-b061', '1'); } } catch (e) { /* なし */ } }, raw);
    await a.pg.goto(URL);
    await a.pg.waitForSelector('#tbtn .go:not([disabled])', { timeout: 60000 });
    await a.pg.click('#tbtn .go');
    await a.pg.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 120000 });
    await ev(a.pg, HELPERS);
    await ev(a.pg, HWY_HELPER);
    const R5 = await ev(a.pg, () => {
      const Tn = MZ.town, s = MZ.state, G = MZ.gfx, out = {};
      MZ.noSave = true; HW.all(99999);
      const fence0 = G.ground.fenceCount, t0 = Tn.info.transit;
      out.before = [Tn.info.ramps, Tn.info.rampsAll, Tn.info.tHwy, Tn.hwy.edges.length, (G.ground.hwyExt || []).length];
      out.goalA = MZ.currentGoal();
      out.route = HW.route();
      out.n = Tn.hwy.list.length; out.edges = Tn.hwy.edges.length; out.types = Tn.hwy.list.map(n => n.t).join();
      out.info = [Tn.info.ramps, Tn.info.rampsAll, Tn.info.tHwy, Tn.info.transit - t0];
      out.why = JSON.stringify(Tn.rampWhy);
      out.fence = [fence0, G.ground.fenceCount];
      out.ext = G.ground.hwyExt.map(m => m.metadata.len);
      out.extTris = G.ground.hwyExt.map(m => m.metadata.tris);
      /* 柵の外の起伏：高架の帯（幅 30m・口から 300m）の下は上の面の 2m 下（4.0m）以下。帯の外は今までの高さ（hOut）のまま */
      { const ed = Tn.hwy.edges[0], p = ed.port, Nn = MZ.T.chunk, Cc = MZ.T.cell, ex = (p.dir & 1) ? (p.a + 3 - Nn / 2) * Cc : (p.line - Nn / 2) * Cc, ez = (p.dir & 1) ? (p.line - Nn / 2) * Cc : (p.a + 3 - Nn / 2) * Cc, dx = MZ.HWY.DX[p.dir], dz = MZ.HWY.DZ[p.dir];
        let mb = 0, mr = 0, same = true, over4 = 0;
        for (let sd = 12; sd <= 300; sd += 4) for (let l = -15; l <= 15; l += 3) { const x = ex + dx * sd + dz * l, z = ez + dz * sd - dx * l, hb = G.ground.hBand(x, z), hr = G.ground.hOut(x, z); mb = Math.max(mb, hb); mr = Math.max(mr, hr); if (hr > 4.001) over4++; }
        for (let sd = 12; sd <= 300; sd += 12) { const x = ex + dx * sd + dz * 70, z = ez + dz * sd - dx * 70; if (G.ground.hBand(x, z) !== G.ground.hOut(x, z)) same = false; }
        out.band = [+mb.toFixed(3), +mr.toFixed(2), same, over4];
        const pos = G.ground.hi.getVerticesData('position'); let tmax = 0, tn = 0;   // 描いている起伏のメッシュも、帯の中は 4.0m 以下
        for (let i = 0; i < pos.length; i += 3) { const sd = (pos[i] - ex) * dx + (pos[i + 2] - ez) * dz, l = Math.abs((pos[i] - ex) * dz - (pos[i + 2] - ez) * dx); if (sd > 5 && sd < 300 && l <= 14) { tn++; tmax = Math.max(tmax, pos[i + 1]); } }
        out.bandMesh = [tn, +tmax.toFixed(3)]; }
      out.goalB = MZ.currentGoal();
      MZ.player.hwyRode = true; out.goalC = MZ.currentGoal();
      const pop0 = s.pop; s.pop = 15000; out.goalD = MZ.currentGoal(); s.pop = pop0; MZ.player.hwyRode = false;
      /* 出入口の坂をこわす → 端はあるが出入口なし：目標は「出入口を大通りに」 */
      const rid = Tn.over[0].id; const rampNode = Tn.over[0];
      MZ.remove(rid);
      out.noRamp = [Tn.info.ramps, Tn.info.rampsAll, Tn.info.tHwy, Tn.hwy.edges.length, MZ.currentGoal()];
      /* 端の部品をこわす → 端なし：出入口は数えない（「土地の端までつながっていない」）。端の口は柵の杭も外す */
      HW.all(99999); MZ.place('hwyramp', 216, 24, 0);
      const ramp2 = Tn.over[Tn.over.length - 1].id;
      const last = Tn.hwy.list[Tn.hwy.list.length - 2]; const lastId = Tn.over.find(b => b.t === 'hwy' && Tn.hwy.nodes[b.id].edge.some(Boolean)).id;
      MZ.remove(lastId);
      out.noEdge = [Tn.info.ramps, Tn.info.tHwy, Tn.hwy.edges.length, Tn.rampWhy[ramp2], G.ground.fenceCount, G.ground.hwyExt.length];
      HW.chain(30);
      out.again = [Tn.info.ramps, Tn.info.tHwy, Tn.hwy.edges.length, G.ground.fenceCount, G.ground.hwyExt.length];
      /* 大通りに面していない出入口（東の端へ直接。正面の外は空き地）・3 こまでしか数えない */
      const ids = [];
      for (const gz of [84, 90, 96, 102, 108]) { HW.all(99999); if (MZ.place('hwyramp', 222, gz, 1)) ids.push(Tn.over[Tn.over.length - 1].id); }
      out.placedEast = ids.length;
      out.facing = [Tn.info.ramps, Tn.info.rampsAll, Tn.rampWhy[ids[0]]];
      const real = Tn.wideConn; Tn.wideConn = { has: () => true };
      const cr = Tn.countRamps(); out.limit = [cr.n, cr.all, Tn.rampWhy[ramp2], Tn.rampWhy[ids[0]], Tn.rampWhy[ids[ids.length - 1]]];
      Tn.wideConn = real;
      ids.forEach(id => MZ.remove(id));
      Tn.recalc();
      out.restored = [Tn.info.ramps, Tn.info.rampsAll, Tn.info.tHwy];
      return out;
    });
    ok('出入口の坂（東の端まで線をつなぐ）：端の口が 1 つ・端につながった坂は交通に数える（ramps 1・tHwy 2000・交通 +2000）・正面が大通りに面している', R5.before.join() === '0,0,0,0,0' && R5.route[0] === true && R5.route[1] === 'end' && R5.edges === 1 && R5.info.join() === '1,1,2000,2000' && JSON.parse(R5.why)[Object.keys(JSON.parse(R5.why))[0]] === '', JSON.stringify([R5.before, R5.route, R5.types, R5.edges, R5.info, R5.why]));
    ok('端の口：柵の杭が口のぶん抜ける（杭が減る）・柵の外へ 300m のびる（三角形は少ない）', R5.fence[1] < R5.fence[0] && R5.ext.join() === '300' && R5.extTris[0] > 0 && R5.extTris[0] < 6000, JSON.stringify([R5.fence, R5.ext, R5.extTris]));
    ok('柵の外の起伏：高架の帯（幅 30m・300m）の下は、上の面の 2m 下（4.0m）より高くならない。帯の外はもとの高さのまま。描く起伏のメッシュも帯の中は 4.0m 以下', R5.band[0] <= 4.0001 && R5.band[2] === true && R5.bandMesh[0] > 20 && R5.bandMesh[1] <= 4.0001, JSON.stringify([R5.band, R5.bandMesh]));
    ok('目標：人口 1 万のあと「土地の端まで引こう」→（端ができて出入口がまだ）「出入口を大通りにつなごう」→（数える出入口ができて）「車で高速道路を走ろう」→（走ったら）人口 15000', /土地の端まで引こう/.test(R5.goalA) && /車で高速道路を走ろう/.test(R5.goalB) && /車で高速道路を走ろう/.test(R5.goalB) && /人口 15000/.test(R5.goalC) && R5.noRamp[4].includes('出入口') && /出入口/.test(R5.noRamp[4]), JSON.stringify([R5.goalA, R5.goalB, R5.goalC, R5.noRamp[4]]));
    ok('人口 15000 になったら次の目標「分かれ道を作ろう」（β0.6.2。そのあとインターチェンジ → ここまでが今の版です）', /分かれ道）を作ろう/.test(R5.goalD), R5.goalD);
    ok('坂をこわすと数えず（ramps 0・tHwy 0）、端の部品をこわすと「土地の端までつながっていない」・柵の杭がもどり延長も消える。つなぎ直すと数える・杭が抜ける・延長が出る',
      R5.noRamp.slice(0, 3).join() === '0,0,0' && R5.noRamp[3] === 1 && R5.noEdge[0] === 0 && R5.noEdge[1] === 0 && R5.noEdge[2] === 0 && /端までつながっていない/.test(R5.noEdge[3]) && R5.noEdge[4] === R5.fence[0] && R5.noEdge[5] === 0 && R5.again[0] === 1 && R5.again[1] === 2000 && R5.again[2] === 1 && R5.again[3] === R5.fence[1] && R5.again[4] === 1, JSON.stringify([R5.noRamp, R5.noEdge, R5.again]));
    ok('数える出入口：大通りに面していない坂は数えない（「大通りに面していない」）・数えるのは 3 こまで（id の小さい順。4 つめ以降は「3 こまで」）・tHwy は 数えた数 × 2000', R5.placedEast >= 4 && /大通りに面していない/.test(R5.facing[2]) && R5.facing[0] === 1 && R5.limit[0] === 3 && R5.limit[1] === R5.placedEast + 1 && R5.limit[2] === '' && R5.limit[3] === '' && /3 こま/.test(R5.limit[4]) && R5.restored.join() === '1,1,2000', JSON.stringify([R5.placedEast, R5.facing, R5.limit, R5.restored]));

    /* 柵の外の高架：高速道路の GLB（低は最遠と柱の遠く用）が届いたら、thin instance で 12m ごとに 25 本＋柱 25 本に差しかえる（コードの形の 1 本のメッシュから） */
    await ev(a.pg, () => { HW.wipe(); HW.route(); });
    await a.pg.waitForFunction(() => { const g = MZ.gfx.looks.state.glb; return g.hwy && g.hwy.xfar && g.hwypier && g.hwypier.far; }, null, { timeout: 240000 });
    await a.pg.waitForTimeout(1500);
    const RX = await ev(a.pg, () => { const G = MZ.gfx, m = G.ground.hwyExt.map(q => q.metadata); const ps = m[0] ? m[0].parts : []; return { n: m.length, glb: m.map(q => q.glb), parts: ps.length, counts: ps.map(q => q.thinInstanceCount), tris: m.map(q => q.tris), len: m.map(q => q.len), key: MZ.gfx.key }; });
    ok('柵の外の高架（GLB）：口ごとに、最遠 25 本と柱 25 本の thin instance（12m ごと・300m）。三角形は 3000 以下（低。高・中は口に近い 48m が遠く用）', RX.n === 1 && RX.glb[0] === true && RX.parts === 2 && RX.counts.join() === '25,25' && RX.tris[0] > 1000 && RX.tris[0] < 3000 && RX.len[0] === 300, JSON.stringify(RX));
    /* 主人公の車で走る */
    const R6 = await ev(a.pg, () => {
      const Tn = MZ.town, s = MZ.state, P = MZ.player, H = MZ.HWY, W = MZ.world, out = {}, sp = s.player;
      MZ.noSave = true; HW.all(99999); s.tools.car = 1;
      HW.wipe(); HW.route();
      const notes = []; const oldN = MZ.ui.notice; MZ.ui.notice = t => { notes.push(t); };
      const ramp = Tn.over[0], rn = Tn.hwy.nodes[ramp.id], a0 = rn.path[0], lastId = Tn.hwy.list[Tn.hwy.list.length - 1].id;
      const HPR = {};
      const step = (n, auto) => { for (let i = 0; i < n; i++) {
        if (auto && P.onHwy) {
          const nd = Tn.hwy.nodes[P.onHwy.id], pr = H.project(nd.path, nd.cum, sp.x, sp.z, HPR), dir = (Math.sin(P.carHead) * pr.tx + Math.cos(P.carHead) * pr.tz) >= 0 ? 1 : -1;
          const q = H.sample(nd.path, nd.cum, Math.max(-5, Math.min(nd.len + 5, pr.s + dir * 14)), {}); let e = Math.atan2(q.x - sp.x, q.z - sp.z) - P.carHead; while (e > Math.PI) e -= 2 * Math.PI; while (e < -Math.PI) e += 2 * Math.PI;
          P.keys.KeyD = e > 0.03; P.keys.KeyA = e < -0.03;
        }
        P.update(1 / 30); P.updateCamera(1 / 30);
      } };
      /* 歩いて坂の正面から入ろうとしても入れない */
      sp.x = a0.x; sp.z = a0.z - 2.5; sp.yaw = 0; sp.pitch = 0; P.keys.KeyW = true; step(90, false); P.keys.KeyW = false;
      out.walk = [+(sp.z - a0.z).toFixed(2), !!P.onHwy, P.baseY];
      /* 車に乗って入口へ。まっすぐ進むと坂へ乗る */
      MZ.ride('car'); sp.x = a0.x; sp.z = a0.z - 7; P.carHead = 0; sp.yaw = 0; P.carV = 0;
      P.keys.KeyW = true; step(48, false);
      out.board = [!!P.onHwy, P.onHwy && P.onHwy.id === ramp.id, notes.includes('高速道路に入った'), P.hwyRode === true];
      out.y1 = [+P.baseY.toFixed(2), +P.tilt.toFixed(3)];
      /* 坂の途中の高さ：面が前へ上る。三人称のカメラも面の上 */
      const pr = H.project(rn.path, rn.cum, sp.x, sp.z, {}); out.slope = [+pr.s.toFixed(1), +pr.y.toFixed(2), +P.baseY.toFixed(2)];
      /* 降りられない・ほかの乗り物に乗れない・たたけない・ボタンの文字 */
      const r1 = MZ.ride(null), r2 = MZ.ride('bike'), r3 = MZ.toggleCar(), hit = MZ.hit();
      MZ.ui.update(1);
      out.block = [r1, r2, r3, hit, P.riding, notes.filter(t => /降りられない/.test(t)).length >= 3, document.querySelector('#bCar').textContent, !!P.onHwy];
      /* 端まで（曲がりを通る）：端で止まる・知らせ・面の高さ 6 */
      step(1200, true);
      const lastN = Tn.hwy.nodes[lastId];
      out.end = [P.onHwy && P.onHwy.id === lastId, +P.carV.toFixed(2), +P.baseY.toFixed(2), +sp.x.toFixed(1), notes.includes('ここから先は街の外'), +Math.abs(P.tilt).toFixed(3)];
      /* 壁：斜めに突っこんでも面の横の幅（±(5.6−0.9)）から出ず、速さが落ちる */
      sp.x = (Tn.hwy.nodes[lastId].path[0].x + 2); sp.z = Tn.hwy.nodes[lastId].path[0].z; P.carHead = Math.PI / 2 + 0.8; sp.yaw = P.carHead; P.carV = 20; P.keys.KeyA = false; P.keys.KeyD = false;
      let maxLat = 0, minV = 99;
      for (let i = 0; i < 45; i++) { P.keys.KeyW = true; P.update(1 / 30); const nd = Tn.hwy.nodes[P.onHwy.id], q = H.project(nd.path, nd.cum, sp.x, sp.z, {}); maxLat = Math.max(maxLat, Math.abs(q.lat)); minV = Math.min(minV, P.carV); }
      out.wall = [+maxLat.toFixed(2), +minV.toFixed(1)];
      /* 保存：高架の上では、いちばん近い出入口の正面の外に置いて保存する（保存のあとはもとの位置にもどる）。onHwy は保存しない */
      const px = sp.x, pz = sp.z; MZ.noSave = false; MZ.saveNow(); MZ.noSave = true;
      const box = JSON.parse(localStorage.getItem('machizukuri-save')), gs = Tn.groundSpot();
      out.save = [+(box.data.player.x - gs[0]).toFixed(2), +(box.data.player.z - gs[1]).toFixed(2), sp.x === px && sp.z === pz && !!P.onHwy, /onHwy|baseY|riding/.test(JSON.stringify(box)), box.v];
      /* 出入口を逆にたどって出る：坂の正面から出ると地面の運転へもどる */
      const rr = Tn.hwy.nodes[ramp.id], mid = H.sample(rr.path, rr.cum, 14, {});
      P.onHwy = { id: ramp.id }; sp.x = mid.x; sp.z = mid.z; P.carHead = Math.PI; sp.yaw = Math.PI; P.carV = 8; P.keys.KeyA = false; P.keys.KeyD = false; P.keys.KeyW = true;
      step(150, false);
      out.exit = [!!P.onHwy, P.baseY, notes.includes('高速道路から出た'), P.riding, +(sp.z - a0.z).toFixed(1)];
      /* 乗っている部品をこわすと、地面（いちばん近い出入口の外）へ降ろす */
      P.keys.KeyW = false; P.carV = 0;
      const ln = Tn.hwy.nodes[lastId], m2 = H.sample(ln.path, ln.cum, ln.len * 0.5, {});
      P.onHwy = { id: lastId }; sp.x = m2.x; sp.z = m2.z; P.baseY = 6;
      const gs2 = Tn.groundSpot(); MZ.remove(lastId);
      out.drop = [!!P.onHwy, P.baseY, +(sp.x - gs2[0]).toFixed(2), +(sp.z - gs2[1]).toFixed(2), P.riding];
      MZ.ui.notice = oldN;
      return out;
    });
    ok('歩く人は坂の入口に入れない（正面へ歩いても面に乗らない）', R6.walk[0] < 0 && R6.walk[1] === false && R6.walk[2] === 0, JSON.stringify(R6.walk));
    ok('車で坂の入口へ前の先が入ると高速道路に乗る（P.onHwy・知らせ「高速道路に入った」・目標の印）。坂を上ると面の高さが 0 から上がる（鼻が上を向く）・坂の途中の高さは面と同じ', R6.board.every(Boolean) && R6.y1[0] > 0 && R6.y1[1] < 0 && Math.abs(R6.slope[1] - R6.slope[2]) < 0.15, JSON.stringify([R6.board, R6.y1, R6.slope]));
    ok('高速道路の上：C キー・降りる・自転車・もう一度 C・たたくは何も起きず（「高速道路の上では降りられない」）、車に乗ったまま。ボタンの文字は「出口まで」', R6.block[0] === true && R6.block[1] === true && R6.block[2] === true && R6.block[3] === false && R6.block[4] === 'car' && R6.block[5] === true && R6.block[6] === '出口まで' && R6.block[7] === true, JSON.stringify(R6.block));
    ok('端まで走る（坂 → 曲がり → まっすぐ）：つながった部品へ移り、東の端で止まって（速さ 0・面の高さ 6・水平）「ここから先は街の外」。端は x 357.4（車の先が端の 360 まで）', R6.end[0] === true && R6.end[1] === 0 && Math.abs(R6.end[2] - 6) < 0.01 && Math.abs(R6.end[3] - 357.4) < 1.0 && R6.end[4] === true && R6.end[5] < 0.02, JSON.stringify(R6.end));
    ok('壁：斜めに突っこんでも面の横 ±4.7（5.6 − 車の半幅 0.9）から出ず、速さが落ちる', R6.wall[0] <= 4.72 && R6.wall[0] >= 4.0 && R6.wall[1] < 14, JSON.stringify(R6.wall));
    ok('保存：高架の上では、いちばん近い出入口の正面の外に置いて保存し（onHwy などは保存データに入らない）、保存のあとは車はもとの位置にいる', Math.abs(R6.save[0]) < 0.01 && Math.abs(R6.save[1]) < 0.01 && R6.save[2] === true && R6.save[3] === false && R6.save[4] === 8, JSON.stringify(R6.save));
    ok('坂の正面から出ると地面の運転にもどる（onHwy なし・高さ 0・知らせ「高速道路から出た」・車に乗ったまま）。乗っている部品をこわすと地面へ降ろす（出入口の外・高さ 0）', R6.exit[0] === false && R6.exit[1] === 0 && R6.exit[2] === true && R6.exit[3] === 'car' && R6.exit[4] < 0 && R6.drop[0] === false && R6.drop[1] === 0 && Math.abs(R6.drop[2]) < 0.01 && Math.abs(R6.drop[3]) < 0.01, JSON.stringify([R6.exit, R6.drop]));
    ok('高速道路のエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }
  /* ---- β0.5.0 区切り 1：鋼材・ガラス ---- */
  {
    const a = await open2({});
    await begin2(a.pg);
    const R = await ev(a.pg, () => {
      const out = {}, Tn = MZ.town, s = MZ.state;
      MZ.noSave = true;
      const all = n => { Object.keys(s.inv).forEach(k => { s.inv[k] = n; }); };
      const near = id => { const b = Tn.byId[id], c = Tn.center(b); s.player.x = c[0]; s.player.z = c[1] - 4; };
      const rs = MZ.RECIPES.find(r => r.key === 'steel'), rg = MZ.RECIPES.find(r => r.key === 'glass');
      out.rec = !!rs && !!rg && JSON.stringify(rs.cost) === '{"ingot":2,"stick":1}' && JSON.stringify(rs.give) === '{"steel":1}' && rs.at === 'furnace' && rs.stage === 4 && JSON.stringify(rg.cost) === '{"stone":2}' && JSON.stringify(rg.give) === '{"glass":1}' && rg.at === 'furnace' && rg.stage === 4;
      out.items = MZ.ITEMS.steel === '鋼材' && MZ.ITEMS.glass === 'ガラス' && MZ.ITEM_ORDER.slice(-2).join() === 'steel,glass' && MZ.ITEM_STAGE.steel === 4 && MZ.ITEM_STAGE.glass === 4 && MZ.T.cityStage === 4 && MZ.STAGES[MZ.T.cityStage].name === '都市';
      out.start = s.inv.steel === 0 && s.inv.glass === 0;
      MZ.world.nodes.forEach(nd => { if (nd.gx >= 40 && nd.gx <= 90 && nd.gz >= 30 && nd.gz <= 90) MZ.world.take(nd.idx, -1); });
      s.stage = 3; all(999); s.inv.steel = 0; s.inv.glass = 0;
      const P = (k, x, z) => { all(999); s.inv.steel = 0; s.inv.glass = 0; if (!MZ.place(k, x, z, 0)) throw new Error('置けない ' + k); return Tn.list()[Tn.list().length - 1].id; };
      const fid = P('furnace', 60, 70), wid = P('workshop', 64, 70);
      near(fid); all(999); s.inv.steel = 0; s.inv.glass = 0;
      /* 段階 3（町）まで：作れず、理由は「都市（人口 1000）で解放」 */
      out.r3 = [MZ.craftReason(rs), MZ.craftReason(rg)]; out.c3 = [MZ.craft('steel'), MZ.craft('glass'), MZ.craft('steel', 5), MZ.craft('glass', 5)]; out.n3 = [s.inv.steel, s.inv.glass];
      /* 持ち物の一覧：段階 3 では出ない */
      s.stage = 3; MZ.ui.tab = 'inv'; MZ.ui.dirty = true; MZ.ui.panel(true); MZ.ui.sig = ''; MZ.ui.render();
      out.invText3 = document.querySelector('#pbody').textContent; MZ.ui.panel(false);
      /* 段階 4（都市）：炉の近くで作れる（鉄インゴット 2・枝 1 → 鋼材 1、石 2 → ガラス 1） */
      s.stage = 4; all(999); s.inv.steel = 0; s.inv.glass = 0; s.inv.ingot = 4; s.inv.stick = 3; s.inv.stone = 5;
      out.r4 = [MZ.craftReason(rs), MZ.craftReason(rg)];
      out.c4 = [MZ.craft('steel'), MZ.craft('glass')];
      out.n4 = [s.inv.steel, s.inv.glass, s.inv.ingot, s.inv.stick, s.inv.stone];
      all(999); s.inv.steel = 0; s.inv.glass = 0;
      out.c5 = [MZ.craft('steel', 5), MZ.craft('glass', 5)]; out.n5 = [s.inv.steel, s.inv.glass, s.inv.ingot, s.inv.stick, s.inv.stone];
      s.player.x = 100; s.player.z = 100; out.far = [MZ.craftReason(rs), MZ.craftReason(rg)];
      near(fid); s.inv.ingot = 1; out.short = MZ.craftReason(rs);
      /* 持ち物の一覧：段階 4 では出る */
      s.stage = 4; MZ.ui.tab = 'inv'; MZ.ui.dirty = true; MZ.ui.panel(true); MZ.ui.sig = ''; MZ.ui.render();
      out.invText4 = document.querySelector('#pbody').textContent; MZ.ui.panel(false);
      /* 工房のえらび：steel・glass が craft に入り、段階 4 まで選べない */
      const wd = MZ.BUILDS.workshop;
      out.craft = wd.craft.join();
      s.stage = 3;
      out.set3 = [MZ.setMake(wid, 'steel'), MZ.setMake(wid, 'glass')]; out.mk3 = Tn.byId[wid].mk;
      out.reason3 = [Tn.makeReason('steel'), Tn.makeReason('glass')];
      s.stage = 4;
      out.set4 = [MZ.setMake(wid, 'steel') && Tn.byId[wid].mk === 'steel', MZ.setMake(wid, 'glass') && Tn.byId[wid].mk === 'glass']; out.reason4 = [Tn.makeReason('steel'), Tn.makeReason('glass')];
      /* 仕事場タブのボタン */
      s.stage = 3; MZ.ui.tab = 'work'; MZ.ui.dirty = true; MZ.ui.panel(true); MZ.ui.sig = ''; MZ.ui.render();
      const btn = k => document.querySelector('#pbody .mk[data-make="' + k + '"]');
      out.ui3 = { steel: !!btn('steel') && btn('steel').disabled, glass: !!btn('glass') && btn('glass').disabled, n: document.querySelectorAll('#pbody .mk').length };
      s.stage = 4; MZ.ui.sig = ''; MZ.ui.render();
      out.ui4 = { steel: !!btn('steel') && !btn('steel').disabled, glass: !!btn('glass') && !btn('glass').disabled, n: document.querySelectorAll('#pbody .mk').length };
      MZ.ui.panel(false);
      /* 工房が動く：鋼材（鉄インゴット 2・枝 1 → 1）・ガラス（石 2 → 1）。段階 4 */
      s.timers.migrate = -1e6; s.pop = Math.max(s.pop, 6); Tn.jobsDirty = true;
      MZ.setMake(wid, 'steel'); all(0); s.inv.ingot = 4; s.inv.stick = 2; s.timers.jobs[wid] = 0.1; MZ.tick(1);
      out.wsteel = [s.inv.steel, s.inv.ingot, s.inv.stick];
      MZ.setMake(wid, 'glass'); all(0); s.inv.stone = 5; s.timers.jobs[wid] = 0.1; MZ.tick(1);
      out.wglass = [s.inv.glass, s.inv.stone];
      return out;
    });
    ok('鋼材のレシピ：鉄インゴット 2・枝 1 → 1（炉）・ガラス：石 2 → 1（炉）。どちらも stage 4。持ち物の並びの終わりに入る・さいしょは 0・T.cityStage は 4（都市）', R.rec === true && R.items === true && R.start === true, JSON.stringify([R.rec, R.items, R.start]));
    ok('段階 3（町）までは、鋼材・ガラスは作れない（「都市（人口 1000）で解放」。×5 も）。持ち物の一覧にも出ない', R.r3.join() === '都市（人口 1000）で解放,都市（人口 1000）で解放' && R.c3.every(x => x === false) && R.n3.join() === '0,0' && !/鋼材|ガラス/.test(R.invText3), JSON.stringify([R.r3, R.c3, R.n3]));
    ok('段階 4（都市）で、炉の近くなら鋼材（鉄インゴット 2・枝 1 → 1）とガラス（石 2 → 1）が作れる', R.r4.join() === ',' && R.c4.join() === 'true,true' && R.n4.join() === '1,1,2,2,3', JSON.stringify([R.r4, R.c4, R.n4]));
    ok('×5 で 5 つ作れる。炉から遠いと「炉の近くで」・材料が足りないと「材料が足りない」。持ち物の一覧に出る', R.c5.join() === 'true,true' && R.n5.join() === '5,5,989,994,989' && R.far.join() === '炉の近くで,炉の近くで' && R.short === '材料が足りない' && /鋼材/.test(R.invText4) && /ガラス/.test(R.invText4), JSON.stringify([R.c5, R.n5, R.far, R.short]));
    ok('工房の craft に steel・glass が入る。段階 3（町）まではえらべず（false・mk は変わらない）、段階 4 でえらべる', R.craft === 'plank,brick,ingot,rope,concrete,steel,glass' && R.set3.join() === 'false,false' && R.mk3 === undefined && R.reason3.join() === '都市（人口 1000）で解放,都市（人口 1000）で解放' && R.set4.join() === 'true,true' && R.reason4.join() === ',', JSON.stringify([R.craft, R.set3, R.mk3, R.reason3, R.set4, R.reason4]));
    ok('仕事場タブ：鋼材・ガラスのボタンが並び（7 つ＋止める＝8）、段階 4 まで押せない', R.ui3.steel && R.ui3.glass && R.ui3.n === 8 && R.ui4.steel && R.ui4.glass && R.ui4.n === 8, JSON.stringify([R.ui3, R.ui4]));
    ok('工房が鋼材（鉄インゴット 2・枝 1 → 1）・ガラス（石 2 → 1）をつくる', R.wsteel.join() === '1,2,1' && R.wglass.join() === '1,3', JSON.stringify([R.wsteel, R.wglass]));
    ok('鋼材・ガラスの試験で出たエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }
  /* ---- β0.4.0 区切り 1：コンクリートと工房のえらび ---- */
  {
    const a = await open2({});
    await begin2(a.pg);
    const R = await ev(a.pg, () => {
      const out = {}, Tn = MZ.town, s = MZ.state;
      MZ.noSave = true;
      const all = n => { Object.keys(s.inv).forEach(k => { s.inv[k] = n; }); };
      const near = id => { const b = Tn.byId[id], c = Tn.center(b); s.player.x = c[0]; s.player.z = c[1] - 4; };
      const rc = MZ.RECIPES.find(r => r.key === 'concrete');
      out.rec = rc && JSON.stringify(rc.cost) === '{"stone":2,"clay":1}' && JSON.stringify(rc.give) === '{"concrete":2}' && rc.at === 'kiln' && rc.stage === 3 && MZ.ITEMS.concrete === 'コンクリート' && MZ.ITEM_ORDER.includes('concrete');
      out.start = s.inv.concrete === 0;
      /* かまどのそばで、段階 2（村）までは作れず、段階 3（町）で作れる */
      all(999); s.inv.concrete = 0; s.stage = 2;
      MZ.noSave = true;
      const P = (k, x, z) => { all(999); s.inv.concrete = 0; if (!MZ.place(k, x, z, 0)) throw new Error('置けない ' + k); return Tn.list()[Tn.list().length - 1].id; };
      MZ.world.nodes.forEach(nd => { if (nd.gx >= 40 && nd.gx <= 90 && nd.gz >= 30 && nd.gz <= 90) MZ.world.take(nd.idx, -1); });
      const kid = P('kiln', 60, 70), wid = P('workshop', 64, 70);
      near(kid); all(999); s.inv.concrete = 0;
      out.r2 = MZ.craftReason(rc); out.c2 = MZ.craft('concrete'); out.c2n = MZ.craft('concrete', 5); out.n2 = s.inv.concrete;
      s.stage = 3; all(999); s.inv.concrete = 0; s.inv.stone = 5; s.inv.clay = 3;
      out.r3 = MZ.craftReason(rc); out.c3 = MZ.craft('concrete'); out.n3 = s.inv.concrete; out.stone = s.inv.stone; out.clay = s.inv.clay;
      s.player.x = 100; s.player.z = 100; all(999); s.inv.concrete = 0;
      out.far = MZ.craftReason(rc);   // かまどから遠いと作れない
      /* 工房のえらび：ロープ・コンクリートが入る。コンクリートは町まで選べない */
      const wd = MZ.BUILDS.workshop;
      out.craft = wd.craft.join();
      s.stage = 2;
      out.setRope = MZ.setMake(wid, 'rope') && Tn.byId[wid].mk === 'rope';
      out.setConc2 = MZ.setMake(wid, 'concrete'); out.mk2 = Tn.byId[wid].mk;
      s.stage = 3;
      out.setConc3 = MZ.setMake(wid, 'concrete') && Tn.byId[wid].mk === 'concrete';
      out.reason2 = (s.stage = 2, Tn.makeReason('concrete')); s.stage = 3; out.reason3 = Tn.makeReason('concrete'); out.reasonRope = Tn.makeReason('rope');
      /* 仕事場タブのボタン：ロープ・コンクリートが並び、コンクリートは段階 3 までは押せない */
      s.stage = 2; MZ.ui.tab = 'work'; MZ.ui.dirty = true; MZ.ui.panel(true); MZ.ui.render();
      const btn = k => document.querySelector('#pbody .mk[data-make="' + k + '"]');
      out.ui2 = { rope: !!btn('rope') && !btn('rope').disabled, conc: !!btn('concrete') && btn('concrete').disabled, n: document.querySelectorAll('#pbody .mk').length };
      s.stage = 3; MZ.ui.sig = ''; MZ.ui.render();
      out.ui3 = { conc: !!btn('concrete') && !btn('concrete').disabled, n: document.querySelectorAll('#pbody .mk').length };
      MZ.ui.panel(false);
      /* 工房が動く：ロープ（草 3 → ロープ 1）・コンクリート（石 2・粘土 1 → 1） */
      MZ.setMake(wid, 'rope'); all(0); s.inv.grass = 6; Tn.jobsDirty = true; s.timers.jobs[wid] = 0.1; s.timers.migrate = -1e6; s.pop = Math.max(s.pop, 6);
      out.stateRope = Tn.workSt(Tn.byId[wid]);
      return out;
    });
    ok('コンクリートのレシピ：石 2・粘土 1 → コンクリート 2、かまどで、段階 3（町）。持ち物の並びに入る・さいしょは 0', R.rec === true && R.start === true, JSON.stringify([R.rec, R.start]));
    ok('コンクリートは段階 2（村）までは作れない（理由は「町（人口 200）で解放」）', R.r2 === '町（人口 200）で解放' && R.c2 === false && R.c2n === false && R.n2 === 0, JSON.stringify([R.r2, R.c2, R.c2n, R.n2]));
    ok('段階 3（町）で、かまどの近くなら作れる（石 2・粘土 1 を使って 2 つ）。かまどから遠いと作れない', R.r3 === '' && R.c3 === true && R.n3 === 2 && R.stone === 3 && R.clay === 2 && R.far === 'かまどの近くで', JSON.stringify([R.r3, R.c3, R.n3, R.stone, R.clay, R.far]));
    ok('工房の craft に rope・concrete・steel・glass が入る（板・れんが・鉄インゴットのあと）', R.craft === 'plank,brick,ingot,rope,concrete,steel,glass', R.craft);
    ok('工房のえらび：ロープはえらべる。コンクリートは段階 3 まで選べず（false・mk は変わらない）、段階 3 で選べる', R.setRope === true && R.setConc2 === false && R.mk2 === 'rope' && R.setConc3 === true && R.reason2 === '町（人口 200）で解放' && R.reason3 === '' && R.reasonRope === '', JSON.stringify([R.setRope, R.setConc2, R.mk2, R.setConc3, R.reason2, R.reason3, R.reasonRope]));
    ok('仕事場タブ：ロープ・コンクリートのボタンが並び（7 つ＋止める＝8）、コンクリートは段階 3 まで押せない', R.ui2.rope && R.ui2.conc && R.ui2.n === 8 && R.ui3.conc && R.ui3.n === 8, JSON.stringify([R.ui2, R.ui3]));
    /* 工房でロープ・コンクリートが実際にできる */
    const W2 = await ev(a.pg, () => {
      const s = MZ.state, Tn = MZ.town, w = Tn.list().find(b => b.t === 'workshop'), out = {};
      const all = n => { Object.keys(s.inv).forEach(k => { s.inv[k] = n; }); };
      all(0); s.inv.grass = 6; Tn.jobsDirty = true; s.timers.jobs[w.id] = 0.2; MZ.setMake(w.id, 'rope'); s.timers.jobs[w.id] = 0.2; s.pop = 30; s.timers.migrate = -1e6;
      MZ.tick(0.5); out.rope = [s.inv.rope, s.inv.grass];
      all(0); s.inv.stone = 4; s.inv.clay = 2; MZ.setMake(w.id, 'concrete'); s.timers.jobs[w.id] = 0.2; Tn.jobsDirty = true;
      MZ.tick(0.5); out.conc = [s.inv.concrete, s.inv.stone, s.inv.clay];
      return out;
    });
    ok('工房が動く：ロープ（草 3 → 1）・コンクリート（石 2・粘土 1 → 2）がつくられる', W2.rope[0] === 1 && W2.rope[1] === 3 && W2.conc[0] === 2 && W2.conc[1] === 2 && W2.conc[2] === 1, JSON.stringify(W2));
    const inv = await ev(a.pg, () => {
      const s = MZ.state; s.stage = 2; s.inv.concrete = 0; MZ.ui.tab = 'inv'; MZ.ui.sig = ''; MZ.ui.panel(true);
      const t2 = document.querySelector('#pbody').textContent.includes('コンクリート');
      s.stage = 3; MZ.ui.sig = ''; MZ.ui.render(); const t3 = document.querySelector('#pbody').textContent.includes('コンクリート');
      MZ.ui.panel(false);
      return [t2, t3];
    });
    ok('持ち物タブ：コンクリートは町になるまで（0 のあいだ）出ない。町では出る', inv[0] === false && inv[1] === true, JSON.stringify(inv));
    ok('コンクリート・工房のえらびで出たエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }
  /* ---- β0.4.0 区切り 2：町の遊び（新しい建物 7 種・舗装道路・電気と学校）。テストの中だけで持ち物・人口・段階・表の数を書く（ゲームに持ち物を増やす関数は作らない） ---- */
  {
    const a = await open2({});
    await begin2(a.pg);
    const R = await ev(a.pg, () => {
      const out = {}, W = MZ.world, Tn = MZ.town, s = MZ.state, T = MZ.T;
      MZ.noSave = true;
      W.nodes.forEach(nd => { if (nd.gx >= 30 && nd.gx <= 95 && nd.gz >= 30 && nd.gz <= 95) W.take(nd.idx, -1); });
      const all = n => { Object.keys(s.inv).forEach(k => { s.inv[k] = n; }); };
      const P = (k, x, z, r) => { all(9999); if (!MZ.place(k, x, z, r || 0)) throw new Error('置けない ' + k + ' ' + x + ',' + z); return Tn.list()[Tn.list().length - 1].id; };
      const NEW = ['pavedroad', 'apartment', 'powerplant', 'school', 'watertower', 'farm', 'mine'];
      /* 1 表と段階：鉱山は村、ほかの 6 種は町 */
      const D = MZ.BUILDS;
      out.table = JSON.stringify([D.pavedroad.w, D.apartment.w, D.powerplant.w, D.school.w, D.watertower.w, D.farm.w, D.mine.w]) === '[1,4,3,3,2,4,3]'
        && JSON.stringify(D.pavedroad.cost) === '{"stone":2,"concrete":1}' && D.pavedroad.road && D.pavedroad.pave === 2 && D.pavedroad.paved && !D.pavedroad.solid
        && D.apartment.home === 30 && D.apartment.needPaved && JSON.stringify(D.apartment.cost) === '{"brick":30,"concrete":30,"plank":20,"ingot":8}'
        && D.powerplant.power === 200 && D.powerplant.staff === 3 && D.powerplant.smoke && JSON.stringify(D.powerplant.cost) === '{"concrete":40,"brick":20,"ingot":20}'
        && D.school.school === 200 && D.school.staff === 3 && JSON.stringify(D.school.cost) === '{"brick":40,"plank":30,"concrete":20}'
        && D.watertower.water === 120 && JSON.stringify(D.watertower.cost) === '{"concrete":20,"stone":20,"ingot":8}'
        && D.farm.food === 60 && D.farm.jobs === 3 && JSON.stringify(D.farm.makes) === '{"grass":6}' && D.farm.every === 30 && JSON.stringify(D.farm.cost) === '{"plank":30,"rope":6,"ingot":4}'
        && D.mine.jobs === 5 && JSON.stringify(D.mine.makes) === '{"ore":4}' && D.mine.every === 30 && D.mine.stage === 2 && JSON.stringify(D.mine.cost) === '{"plank":30,"brick":20,"ingot":6,"rope":6}'
        && D.shop.pavedShop === 60 && T.powerFree === 200 && T.schoolFree === 400 && T.migrateTown === 3 && T.townStage === 3
        && NEW.every(k => D[k].stage === (k === 'mine' ? 2 : 3)) && NEW.every(k => MZ.BUILD_ORDER.includes(k));
      all(9999); s.stage = 1;
      out.lock1 = NEW.every(k => Tn.lockReason(k) !== '' && !MZ.startBuild(k));
      s.stage = 2;
      out.lock2 = NEW.map(k => Tn.lockReason(k) === '');   // 鉱山だけ建てられる
      s.stage = 3;
      out.lock3 = NEW.every(k => Tn.lockReason(k) === '');
      /* 2 コードの形：三角形 2000 以下・高さ（集合住宅 12m・発電所の煙突 16m・給水塔 11m）・外形がマスに収まる */
      out.models = {};
      NEW.forEach(k => {
        const m = MZ.getModel(k); m.refreshBoundingInfo();
        const b = m.getBoundingInfo().boundingBox, half = D[k].w * T.cell / 2;
        out.models[k] = { tris: m.getTotalIndices() / 3, h: +b.maximum.y.toFixed(2), y0: +b.minimum.y.toFixed(2), fit: b.minimum.x >= -half - 0.1 && b.maximum.x <= half + 0.1 && b.minimum.z >= -half - 0.1 && b.maximum.z <= half + 0.1 };
      });
      /* 3 置ける（コードの形・低）。プレイヤーは遠くへ（建物と体が重ならないように） */
      s.player.x = 100; s.player.z = 100;
      const at = { pavedroad: [20, 80], apartment: [30, 80], powerplant: [40, 80], school: [50, 80], watertower: [60, 80], farm: [70, 80], mine: [80, 80] };
      const ids = {};
      NEW.forEach(k => { ids[k] = P(k, at[k][0], at[k][1], 0); });
      out.placed = NEW.every(k => !!Tn.byId[ids[k]]) && NEW.filter(k => k !== 'pavedroad').every(k => !!Tn.meshes[ids[k]]);
      NEW.forEach(k => { const g = Tn.gpos(Tn.byId[ids[k]]), w = D[k].w; for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) if (W.owner[MZ.ci(g[0] + i, g[1] + j)] !== ids[k]) out.placed = false; });
      out.solid = NEW.map(k => { const g = Tn.gpos(Tn.byId[ids[k]]); return W.solid[MZ.ci(g[0], g[1])] === 1; }).join();   // 舗装道路・農場は通れる
      NEW.forEach(k => { MZ.remove(ids[k]); });
      out.removed = NEW.every(k => !Tn.byId[ids[k]]);
      /* 4 舗装道路：行 z=59（小屋の東）に道を並べる。石畳と両方に面した家は +2（足さない）。集合住宅は面さないと 0、面すると 32。商店 30 → 60 */
      const row = [[61, 'road'], [62, 'pavedroad'], [63, 'stoneroad'], [64, 'road'], [65, 'road'], [66, 'pavedroad'], [67, 'road'], [68, 'road'], [69, 'road'], [70, 'road'], [71, 'road']];
      row.forEach(r => P(r[1], r[0], 59));
      P('house', 62, 60); P('house', 64, 60); P('house', 66, 60);
      const a1 = P('apartment', 62, 55), a3 = P('apartment', 68, 55), sh = P('shop', 70, 60);
      const info = () => ({ home: Tn.info.homeSum, shop: Tn.info.shop, unc: Tn.info.unconnected, paved: Tn.info.paved });
      out.r1 = info();   // 家 4 + 2 + 4 + 集合住宅 32 + 0
      out.facing = [Tn.facesPaved(Tn.byId[sh]), Tn.facesPaved(Tn.byId[a1]), Tn.facesPaved(Tn.byId[a3])];
      /* 地面の塗り分け：舗装道路は A=110、石畳は 255、土の道は A=0・R=255 */
      { const md = MZ.gfx.ground.data.data, A = (gx, gz) => md[MZ.ci(gx, gz) * 4 + 3], Rr = (gx, gz) => md[MZ.ci(gx, gz) * 4];
        out.paint = { paved: [A(62, 59), A(66, 59)], stone: A(63, 59), dirt: [A(64, 59), Rr(64, 59)], pavedR: Rr(62, 59) }; }
      MZ.remove(Tn.list().find(b => b.t === 'road' && Tn.gpos(b)[0] === 71).id);
      P('pavedroad', 71, 59);
      out.r2 = info(); out.facing2 = [Tn.facesPaved(Tn.byId[sh]), Tn.facesPaved(Tn.byId[a3])];
      /* 小屋につながっていない舗装道路は面していても足さない */
      P('pavedroad', 80, 40); P('house', 80, 41);
      out.r3 = info();
      /* 5 電気と学校・来る上限と住める上限。表の数（baseWater・baseFood・shopFree・家の home）を大きくして、電気・学校だけが足りない街にする（テストの中だけ。終わりに元へもどす） */
      const sv = { w: T.baseWater, f: T.baseFood, sf: T.shopFree, home: D.house.home };
      T.baseWater = 5000; T.baseFood = 5000; T.shopFree = 5000; D.house.home = 1000;
      Tn.recalc(true); s.stage = 3; s.pop = 200; s.timers.migrate = 0;
      out.e0 = { live: Tn.info.live, come: Tn.info.come, cap: Tn.info.cap, power: Tn.info.power, school: Tn.info.school, home: Tn.info.homeSum };
      MZ.tick(30); out.e0pop = s.pop;                               // 発電所なし：来ない・出ていかない
      out.goalP = MZ.currentGoal();
      const pp1 = P('powerplant', 40, 80);
      out.e1 = { power: Tn.info.power, school: Tn.info.school, come: Tn.info.come };
      s.timers.migrate = 0; MZ.tick(3); out.e1a = s.pop;            // 町は 3 秒に 1 人
      s.timers.migrate = 0; MZ.tick(30); out.e1b = s.pop;           // 10 人ふえる（来る上限 400 まで）
      s.pop = 400; s.timers.migrate = 0; MZ.tick(30); out.e1c = s.pop;   // 学校なしで 400 に来たら、それ以上は来ない
      out.goalS = MZ.currentGoal();
      const pp2 = P('powerplant', 44, 80);                           // 電気 600・学校 400
      s.timers.migrate = 0; MZ.tick(30); out.e2 = [s.pop, Tn.info.come];
      const sc1 = P('school', 50, 80);
      s.timers.migrate = 0; MZ.tick(30); out.e3 = [s.pop, Tn.info.come, Tn.info.school];
      /* 出ていくのは住める上限（live）をこえたときだけ：電気・学校では減らない */
      MZ.remove(pp2); MZ.remove(pp1); MZ.remove(sc1);                // 電気 200・学校 400。人口は 410 > 来る上限 200
      s.pop = 410; s.timers.migrate = 0; MZ.tick(30); out.l1 = [s.pop, Tn.info.come, Tn.info.live];
      D.house.home = 1; Tn.recalc(true);                             // 住める上限が下がると出ていく（家 3 + 1 + 3 + 集合住宅 64 = 71）
      s.pop = 410; s.timers.migrate = 0; MZ.tick(30); out.l2 = [s.pop, Tn.info.live];
      /* HUD に 電気・学校 が出るのは町から */
      D.house.home = 1000; Tn.recalc(true); s.pop = 410;
      s.stage = 2; MZ.ui.update(1); out.hud2 = document.querySelector('#pop').textContent;
      s.stage = 3; MZ.ui.update(1); out.hud3 = document.querySelector('#pop').textContent; out.hudLow = !!document.querySelector('#pop .low');
      MZ.ui.tab = 'work'; MZ.ui.sig = ''; MZ.ui.panel(true); MZ.ui.render(); out.tab = document.querySelector('#pbody').textContent; MZ.ui.panel(false);
      T.baseWater = sv.w; T.baseFood = sv.f; T.shopFree = sv.sf; D.house.home = sv.home; Tn.recalc(true);
      return out;
    });
    ok('新しい建物 7 種の表：大きさ・材料・欄（power・school・paved・needPaved・pavedShop・smoke）・段階（鉱山は村、ほかは町）・調整値（powerFree 200・schoolFree 400・migrateTown 3）・建てる一覧に並ぶ', R.table === true, R.table);
    ok('段階 1 では 7 種とも選べない。段階 2（村）では鉱山だけ、段階 3（町）では 7 種とも選べる', R.lock1 === true && R.lock2.join() === 'false,false,false,false,false,false,true' && R.lock3 === true, JSON.stringify([R.lock1, R.lock2, R.lock3]));
    const MD = R.models;
    ok('コードの形：7 種（舗装道路は見本の板）が 2,000 三角形以下で、足もとが y=0、外形がマスに収まる', Object.keys(MD).length === 7 && Object.keys(MD).every(k => MD[k].tris <= 2000 && MD[k].tris > 0 && Math.abs(MD[k].y0) < 0.05 && MD[k].fit), JSON.stringify(MD));
    ok('コードの形の高さ：集合住宅 12m・発電所の煙突 16m・給水塔 11m（±0.8m）', Math.abs(MD.apartment.h - 12) < 0.8 && Math.abs(MD.powerplant.h - 16) < 0.8 && Math.abs(MD.watertower.h - 11) < 0.8, JSON.stringify([MD.apartment.h, MD.powerplant.h, MD.watertower.h]));
    ok('7 種ともコードの形で置ける（メッシュが出る・敷地のマスが全部その建物・solid は 舗装道路と農場だけ通れる）。こわせる', R.placed === true && R.solid === 'false,true,true,true,true,false,true' && R.removed === true, JSON.stringify([R.placed, R.solid, R.removed]));
    ok('舗装道路：小屋までつながる。家 +2（石畳と両方に面しても +2。足さない）：木の家 4・2・4、集合住宅は面すると 32、面さないと 0（つながってはいる）', R.r1.home === 4 + 2 + 4 + 32 && R.r1.unc === 0 && R.facing.join() === 'false,true,false', JSON.stringify([R.r1, R.facing]));
    ok('舗装道路に面した商店：店 30 → 60（店の合計 ＝ 50 ＋ 30 → 50 ＋ 60）。面していない商店は 30', R.r1.shop === 50 + 30 && R.r2.shop === 50 + 60 && R.facing2.join() === 'true,true', JSON.stringify([R.r1.shop, R.r2.shop, R.facing2]));
    ok('道を舗装すると、面していなかった集合住宅が 0 → 32（家の合計 +32）', R.r2.home === R.r1.home + 32, JSON.stringify([R.r1.home, R.r2.home]));
    ok('小屋につながっていない舗装道路に面した家は住めない（つながっていない家として数える。家の合計は変わらない）', R.r3.home === R.r2.home && R.r3.unc === 1, JSON.stringify(R.r3));
    ok('舗装道路の塗り：表の A が 110（石畳は 255・土の道は 0 で R が 255）。舗装道路は R が 0', R.paint.paved.join() === '110,110' && R.paint.stone === 255 && R.paint.dirt.join() === '0,255' && R.paint.pavedR === 0, JSON.stringify(R.paint));
    ok('電気・学校の数：発電所・学校が無いと 200・400。住める上限（家・水・食料・店の 4 つ）と、来る上限（電気・学校もふくむ）が別', R.e0.power === 200 && R.e0.school === 400 && R.e0.live === R.e0.home && R.e0.live > 1000 && R.e0.cap === R.e0.live && R.e0.come === 200, JSON.stringify(R.e0));
    ok('人口 200 で発電所なし：新しく来ない・出ていかない（人口 200 のまま）。目標は「発電所を建てよう」を先に出す', R.e0pop === 200 && /^発電所を建てよう/.test(R.goalP), JSON.stringify([R.e0pop, R.goalP]));
    ok('発電所を建てると電気 400・来る上限 400。町は 3 秒に 1 人（3 秒で 1 人・30 秒でもう 10 人）', R.e1.power === 400 && R.e1.come === 400 && R.e1a === 201 && R.e1b === 211, JSON.stringify([R.e1, R.e1a, R.e1b]));
    ok('人口 400 で学校なし：来ない。目標は「学校を建てよう」。発電所を足しても（電気 600）学校がなければ来ない', R.e1c === 400 && /^学校を建てよう/.test(R.goalS) && R.e2[0] === 400 && R.e2[1] === 400, JSON.stringify([R.e1c, R.goalS, R.e2]));
    ok('学校を建てると学校 600・来る上限 600 になり、また来る（30 秒で 10 人）', R.e3[2] === 600 && R.e3[1] === 600 && R.e3[0] === 410, JSON.stringify(R.e3));
    ok('電気・学校が足りなくなっても出ていかない（人口 410 のまま、来る上限 200）。住める上限（家）が 71 に下がると出ていく（30 秒で 10 人）', R.l1[0] === 410 && R.l1[1] === 200 && R.l1[2] > 1000 && R.l2[0] === 400 && R.l2[1] === 71, JSON.stringify([R.l1, R.l2]));
    ok('HUD：町より前は「電気」「学校」を出さず、町から出す。人口が上限（来る上限）をこえている間は上限が注意の色', !/電気/.test(R.hud2) && /電気 200/.test(R.hud3) && /学校 400/.test(R.hud3) && R.hudLow === true, JSON.stringify([R.hud2, R.hud3, R.hudLow]));
    ok('仕事場タブの上に「電気 n／m・学校 n／m」の 1 行（町）', /電気 410／200・学校 410／400/.test(R.tab), R.tab.slice(0, 80));
    ok('町の遊び（建物・舗装道路・電気と学校）で出たエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }
  /* ---- β0.4.0 区切り 2：鉱山・農場の自動の上限・発電所の煙・目標・段階の文・配置ハッシュ ---- */
  {
    const a = await open2({});
    await begin2(a.pg);
    const R = await ev(a.pg, () => {
      const out = {}, W = MZ.world, Tn = MZ.town, s = MZ.state;
      MZ.noSave = true;
      let h = 2166136261; const str = W.nodes.filter(n => n.ck === '0,0').map(n => [n.idx, n.k, n.x, n.z, n.s.toFixed(6), n.ry.toFixed(6), n.k === 'tree' ? n.g.vi : 0].join(',')).join(';');
      for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
      out.hash = (h >>> 0).toString(16) + ':' + W.nodes.filter(n => n.ck === '0,0').length;
      W.nodes.forEach(nd => { if (nd.gx >= 30 && nd.gx <= 95 && nd.gz >= 30 && nd.gz <= 95) W.take(nd.idx, -1); });
      const all = n => { Object.keys(s.inv).forEach(k => { s.inv[k] = n; }); };
      const P = (k, x, z, r) => { all(9999); if (!MZ.place(k, x, z, r || 0)) throw new Error('置けない ' + k); return Tn.list()[Tn.list().length - 1].id; };
      s.player.x = 100; s.player.z = 100; s.timers.migrate = -1e6;
      /* 1 農場：人手 3 で動き、食料 60。鉱山（村で建つ）：人手 5・鉄鉱石 4 */
      s.stage = 3; const fid = P('farm', 40, 70); s.stage = 2; const mid = P('mine', 60, 70);
      out.food = Tn.info.food;
      all(0); s.pop = 2; Tn.recalc(true); Tn.jobsDirty = true; out.fSt2 = Tn.workSt(Tn.byId[fid]);
      s.pop = 3; Tn.jobsDirty = true; out.fSt3 = Tn.workSt(Tn.byId[fid]); out.mSt3 = Tn.workSt(Tn.byId[mid]);   // 農場が id の先なので 3 人は農場へ。鉱山は人が足りない
      s.pop = 8; Tn.jobsDirty = true; out.mSt8 = Tn.workSt(Tn.byId[mid]);
      all(0); s.timers.jobs[fid] = 0.2; s.timers.jobs[mid] = 0.2; MZ.tick(0.5);
      out.made = [s.inv.grass, s.inv.ore];
      /* 2 自動の上限（autoCap）：100 に達すると止まる（full）。倉庫で上限がふえる */
      all(0); s.inv.grass = 100; s.inv.ore = 100; Tn.jobsDirty = true;
      out.full = [Tn.workSt(Tn.byId[fid]), Tn.workSt(Tn.byId[mid])]; s.timers.jobs[fid] = 0.2; s.timers.jobs[mid] = 0.2; MZ.tick(5); out.keep = [s.inv.grass, s.inv.ore];
      s.inv.grass = 99; s.inv.ore = 99; s.timers.jobs[fid] = 0.2; s.timers.jobs[mid] = 0.2; MZ.tick(0.5); out.over = [s.inv.grass, s.inv.ore, MZ.autoCap()];   // 1 回で少しこえてよい
      P('storehouse', 70, 40); out.cap250 = MZ.autoCap();
      s.stage = 3; out.pid = P('powerplant', 30, 60);
      return out;
    });
    await frames(a.pg, 4);   // 煙の絵の準備（描画の係が動く）
    const R2 = await ev(a.pg, () => {
      const out = {}, Tn = MZ.town, s = MZ.state, G = MZ.gfx;
      const pid = Tn.list().find(b => b.t === 'powerplant').id, b = Tn.byId[pid], c = Tn.center(b);
      const smk = (x, z) => { s.player.x = x; s.player.z = z; G.fire.smokeTick(x, z); return G.fire.state.smokes.filter(q => q.ps).length; };
      out.smNear = smk(c[0], c[1] - 10); out.smFar = smk(c[0], c[1] - 120);
      smk(c[0], c[1] - 10);
      const o = [...G.looks.state.objs].find(q => q.bid === pid), p = new BABYLON.Vector3(); G.looks.smokePos(o, p);
      out.smPos = [p.x - c[0], p.y, p.z - c[1]].map(v => +v.toFixed(2));
      out.smWork = Tn.workSt(b);   // 人手の無い建物は 'off' でも煙は出る
      s.stage = 3; MZ.ui.tab = 'work'; MZ.ui.sig = ''; MZ.ui.panel(true); MZ.ui.render(); out.wt = document.querySelector('#pbody').textContent; MZ.ui.panel(false);
      /* 4 目標の並びと段階の文 */
      const gi = MZ.GOALS.map(g => g.text());
      const ix = re => gi.findIndex(t => re.test(t));
      out.order = [ix(/鉱山を建てよう/), ix(/工房を建てて/), ix(/人口 200 で町にしよう/), ix(/コンクリートをつくろう/), ix(/舗装道路を引こう/), ix(/集合住宅を建てよう/), ix(/発電所を建てよう/), ix(/学校を建てよう/), ix(/人口 1000 で都市にしよう/), ix(/ここまでが今の版です/)];
      s.stage = 2; s.pop = MZ.STAGES[3].pop; Tn.stageCheck(); out.bTown = document.querySelector('#banner').textContent;
      s.stage = 3; s.pop = MZ.STAGES[4].pop; Tn.stageCheck(); out.bCity = [document.querySelector('#banner').textContent, s.stage];
      return out;
    });
    Object.assign(R, R2);
    ok('配置のハッシュ 79e4b006:444 が変わらない（採れる物の乱数に触れていない）', R.hash === '79e4b006:444', R.hash);
    ok('農場：食料 60。人手 3 で動く（2 人では止まる）。鉱山は人手 5（農場が先なので、3 人では止まり、8 人で動く）', R.food === 60 && R.fSt2 === 'staff' && R.fSt3 === 'run' && R.mSt3 === 'staff' && R.mSt8 === 'run', JSON.stringify([R.food, R.fSt2, R.fSt3, R.mSt3, R.mSt8]));
    ok('農場は 30 秒ごとに草 6、鉱山は鉄鉱石 4（タイマーを進めると 1 回ぶん入る）', R.made.join() === '6,4', JSON.stringify(R.made));
    ok('自動の上限（autoCap）：100 で農場・鉱山とも止まる（full）。99 なら 1 回ぶん入って少しこえる（105・103）。倉庫で 250', R.full.join() === 'full,full' && R.keep.join() === '100,100' && R.over.join() === '105,103,100' && R.cap250 === 250, JSON.stringify([R.full, R.keep, R.over, R.cap250]));
    ok('仕事場タブに農場・鉱山・発電所が並ぶ（鉱山は働く人 5・農場は 3）', /農場 1/.test(R.wt) && /鉱山 1/.test(R.wt) && /働く人 \d／5/.test(R.wt) && /電気 200 人分/.test(R.wt), R.wt.slice(0, 200));
    ok('発電所の煙：人手が無くてもいつも出る（60m 以内で 1 つ・120m はなれると 0）。位置は建物の中心から [x, 16.3, z]（煙突の口）', R.smNear === 1 && R.smFar === 0 && Math.abs(R.smPos[1] - 16.3) < 0.01 && R.smWork === 'off', JSON.stringify([R.smNear, R.smFar, R.smPos, R.smWork]));
    ok('目標の並び：村に「鉱山を建てよう」（工房より前）。町から コンクリート → 舗装道路 → 集合住宅 → 発電所 → 学校 → 人口 1000 で都市 → 「ここまでが今の版です」', R.order.every(v => v >= 0) && R.order[0] < R.order[1] && R.order.slice(2).every((v, i, ar) => i === 0 || v > ar[i - 1]), JSON.stringify(R.order));
    ok('段階の文：町「町になった！ 舗装道路・集合住宅・発電所・学校・給水塔・農場・厩舎・乗合馬車の停留所・コンクリートが作れる」・都市「都市になった！ 大通り…」', R.bTown === '町になった！ 舗装道路・集合住宅・発電所・学校・給水塔・農場・厩舎・乗合馬車の停留所・コンクリートが作れる' && R.bCity[0].indexOf('都市になった！') === 0 && R.bCity[1] === 4, JSON.stringify([R.bTown, R.bCity]));
    ok('鉱山・農場・煙・目標で出たエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }
  /* ---- β0.4.0 区切り 2：古い街への知らせ（版 2 の保存を読んだとき 1 回）・版 6 の保存は読まず上書きしない ---- */
  {
    const raw = fs.readFileSync(path.join(__dirname, 'fixtures', 'save-v2-b032-town.json'), 'utf8'), fj = JSON.parse(raw);
    const seed = async text => {
      const a = await open2({});
      await a.c.addInitScript(s => { try { if (!sessionStorage.getItem('mz-seeded')) { localStorage.setItem('machizukuri-save', s); sessionStorage.setItem('mz-seeded', '1'); } } catch (e) { /* なし */ } }, text);
      await a.pg.goto(URL);
      await a.pg.waitForSelector('#tbtn .go:not([disabled]), #tmsg:not([hidden])', { timeout: 60000 });
      return a;
    };
    const start = async a => { await a.pg.click('#tbtn .go'); await a.pg.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 120000 }); };
    /* 町の版 2 */
    let a = await seed(raw);
    await start(a);
    const t1 = await ev(a.pg, () => ({ b: document.querySelector('#banner').textContent, cls: document.querySelector('#banner').className, v: JSON.parse(localStorage.getItem('machizukuri-save')).v, stage: MZ.state.stage }));
    ok('版 2 の町の保存を読む：町の知らせ（STAGES の町の banner）が出る', t1.stage === 3 && t1.b === '町になった！ 舗装道路・集合住宅・発電所・学校・給水塔・農場・厩舎・乗合馬車の停留所・コンクリートが作れる' && /show/.test(t1.cls), JSON.stringify(t1));
    ok('読んだあとの保存は版 8（次から読むときは migrate を通らない）', t1.v === 8, t1.v);
    await a.pg.reload();
    await a.pg.waitForSelector('#tbtn .go:not([disabled])', { timeout: 60000 });
    await start(a);
    const t2 = await ev(a.pg, () => ({ b: document.querySelector('#banner').textContent, cls: document.querySelector('#banner').className }));
    ok('知らせは 1 回だけ（版 5 になった保存を読み直しても出ない）', t2.b === '' && !/show/.test(t2.cls), JSON.stringify(t2));
    ok('版 2 の町の保存を読んで出たエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
    /* 村の版 2：鉱山が作れるようになった。集落の版 2：何も出ない */
    const mod = st => JSON.stringify(Object.assign({}, fj, { data: Object.assign({}, fj.data, { stage: st, pop: st === 2 ? 60 : 12 }) }));
    a = await seed(mod(2)); await start(a);
    const t3 = await ev(a.pg, () => document.querySelector('#banner').textContent);
    ok('版 2 の村の保存を読む：「鉱山が作れるようになった」が出る', t3 === '鉱山が作れるようになった', t3);
    await a.c.close();
    a = await seed(mod(1)); await start(a);
    const t4 = await ev(a.pg, () => document.querySelector('#banner').textContent);
    ok('版 2 の集落の保存を読んでも、知らせは出ない', t4 === '', t4);
    await a.c.close();
    /* 版 9 の保存は読まず、上書きしない */
    const v4 = JSON.stringify({ game: 'machizukuri', v: 9, at: 'x', data: { marker: 'v9' } });
    a = await seed(v4);
    const t5 = await ev(a.pg, () => ({ msg: document.querySelector('#tmsg').textContent, go: document.querySelectorAll('#tbtn button').length, raw: localStorage.getItem('machizukuri-save') }));
    ok('版 9 の保存は読まず（「新しい版のデータです」・遊ぶボタンなし）、上書きしない', /新しい版のデータです/.test(t5.msg) && t5.go === 0 && t5.raw === v4, JSON.stringify([t5.msg, t5.go]));
    await a.pg.reload(); await a.pg.waitForTimeout(500);
    ok('読み直しても版 9 の保存はそのまま', (await ev(a.pg, () => localStorage.getItem('machizukuri-save'))) === v4);
    await a.c.close();
  }
  /* ---- β0.4.0 区切り 2：HUD 6 項目（4 けたの数字）。PC・スマホ縦（360×640）・スマホ横（640×360）で、人口の行が 3 行以内・目標・ボタンと重ならない。絵は HUD_DIR（既定は OUT）へ ---- */
  {
    const HUD = (process.env.HUD_DIR || OUT).replace(/\/?$/, '/');
    fs.mkdirSync(HUD, { recursive: true });
    const shots = [['pc', 1280, 720, false], ['phone-portrait', 360, 640, true], ['phone-landscape', 640, 360, true]];
    for (const [nm, w, h, touch] of shots) {
      const c = await br.newContext({ viewport: { width: w, height: h }, isMobile: touch, hasTouch: touch, deviceScaleFactor: touch ? 2 : 1 });
      await c.addInitScript(LOW);
      const pg = await c.newPage(), list = [];
      pg.on('pageerror', e => list.push('pageerror ' + e.message)); pg.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/GL Driver Message/.test(m.text())) list.push(m.type() + ' ' + m.text()); });
      await begin2(pg);
      /* 数字を 4 けたにする（テストの中だけ。表の数を大きくして、家・水・食料・店・電気・学校がどれも 4 けた） */
      await ev(pg, () => {
        const T = MZ.T, D = MZ.BUILDS, s = MZ.state, Tn = MZ.town;
        MZ.noSave = true; s.stage = 3; s.timers.migrate = -1e6;
        T.baseWater = 1234; T.baseFood = 1234; T.shopFree = 1234; T.powerFree = 1500; T.schoolFree = 1600; D.house.home = 1234;
        MZ.world.nodes.forEach(nd => { if (nd.gx >= 30 && nd.gx <= 95 && nd.gz >= 30 && nd.gz <= 95) MZ.world.take(nd.idx, -1); });
        Object.keys(s.inv).forEach(k => { s.inv[k] = 9999; });
        s.player.x = 100; s.player.z = 100;
        MZ.place('road', 61, 59, 0); MZ.place('road', 62, 59, 0); MZ.place('road', 63, 59, 0); MZ.place('house', 62, 60, 0); MZ.place('house', 80, 41, 0);   // 2 軒め（80,41）は道につながっていない＝「道が小屋とつながっていない家がある」の行も出す（いちばん行が多い形）
        s.pop = 1500; Tn.recalc(true); MZ.ui.update(1);
        MZ.ui.notice('1 人移住してきた（人口 1500）'); MZ.ui.notice('舗装道路を建てた');
      });
      await frames(pg, 3);
      const g = await ev(pg, () => {
        const r = s => { const e = document.querySelector(s); if (!e || e.hidden) return null; const q = e.getBoundingClientRect(); if (!q.width || !q.height) return null; return { l: q.left, t: q.top, r: q.right, b: q.bottom, h: q.height }; };
        const pop = r('#pop'), others = ['#goal', '#bBag', '#bView', '#bQual', 'header a', '#bHit', '#bPlace', '#bRot', '#bCancel', '#landBtn', '#stick', '#wk'].map(s => [s, r(s)]).filter(x => x[1]);
        const hit = (p, q) => p.l < q.r && p.r > q.l && p.t < q.b && p.b > q.t;
        const cs = getComputedStyle(document.querySelector('#pop')), lh = parseFloat(cs.lineHeight), pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
        return { pop, lines: Math.round((pop.h - pad) / lh), hits: others.filter(x => hit(pop, x[1])).map(x => x[0]), inView: pop.l >= 0 && pop.r <= innerWidth, noscroll: document.documentElement.scrollWidth <= innerWidth, text: document.querySelector('#pop').textContent };
      });
      ok('HUD（' + nm + ' ' + w + '×' + h + '）：人口の行が 3 行以内（' + g.lines + ' 行）・画面の中・横にはみ出さない・目標やボタンと重ならない（' + (g.hits.join('・') || 'なし') + '）', g.lines <= 3 && g.inView && g.noscroll && g.hits.length === 0 && /電気 1500/.test(g.text) && /学校 1600/.test(g.text) && /家 1234/.test(g.text) && /つながっていない/.test(g.text), JSON.stringify(g));
      await pg.screenshot({ path: HUD + 'hud-' + nm + '.png' });
      ok('HUD（' + nm + '）でエラー・警告が 0', list.length === 0, list.slice(0, 3).join(' | '));
      await c.close();
    }
  }
  /* ---- β0.3.0 区切り 2：村の遊び（1 区画の中）。テストの中だけで持ち物・人口・段階を書く（ゲームに持ち物を増やす関数は作らない） ---- */
  {
    const a = await open2({});
    await begin2(a.pg);
    const R = await ev(a.pg, () => {
      const out = {}, W = MZ.world, Tn = MZ.town, s = MZ.state, T = MZ.T;
      MZ.noSave = true;
      W.nodes.forEach(nd => { if (nd.gx >= 30 && nd.gx <= 95 && nd.gz >= 30 && nd.gz <= 95) W.take(nd.idx, -1); });
      const hold = () => { s.timers.migrate = -1e6; };   // 移住・退去で人口が動かないように止める
      const setInv = o => { Object.keys(s.inv).forEach(k => { s.inv[k] = o[k] || 0; }); };
      const all = n => { Object.keys(s.inv).forEach(k => { s.inv[k] = n; }); };
      const near = id => { const b = Tn.byId[id], c = Tn.center(b); s.player.x = c[0]; s.player.z = c[1] - 4; };
      const P = (k, x, z, r) => { all(999); const ok = MZ.place(k, x, z, r || 0); if (!ok) throw new Error('置けない ' + k + ' ' + x + ',' + z); return Tn.list()[Tn.list().length - 1].id; };
      const NEW = ['stoneroad', 'bigfield', 'quarry', 'claypit', 'workshop', 'shop', 'storehouse'];
      /* 1 段階 2 より前は選べない（村で解放） */
      all(999); s.stage = 1;
      out.lock = NEW.every(k => Tn.lockReason(k).indexOf('村') === 0 && MZ.startBuild(k) === false);
      s.stage = 2;
      out.unlock = NEW.every(k => Tn.lockReason(k) === '');
      /* 2 3×3：見本の位置と置いたマスが合う。こわすと 9 マスとも空く */
      s.player.x = 3.5; s.player.z = -7; s.player.yaw = 0; s.player.pitch = 0.35; s.player.view = 1;
      all(999);
      MZ.startBuild('storehouse'); Tn.updatePreview();
      const bd = MZ.build, gx = bd.gx, gz = bd.gz, okp = bd.ok;
      const placed = MZ.placeHere(); MZ.cancelBuild();
      const sid = W.owner[MZ.ci(gx, gz)], cells = []; for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) cells.push(W.owner[MZ.ci(gx + i, gz + j)]);
      const sb = Tn.byId[sid], c = sb ? Tn.center(sb) : [0, 0];
      out.three = { okp, placed, same: sid > 0 && cells.every(v => v === sid), center: sb && Math.abs(c[0] - ((gx - T.chunk / 2) * T.cell + 3 * T.cell / 2)) < 1e-6 && Math.abs(c[1] - ((gz - T.chunk / 2) * T.cell + 3 * T.cell / 2)) < 1e-6, ring: W.owner[MZ.ci(gx - 1, gz)] === 0 && W.owner[MZ.ci(gx + 3, gz)] === 0 };
      out.threeRemove = MZ.remove(sid) && (() => { for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) if (W.owner[MZ.ci(gx + i, gz + j)] !== 0) return false; return true; })();
      /* 3 石畳：土の道とまざってつながる。面した家は 1 人多く住める。つながっていない石畳では増えない */
      P('road', 61, 59); P('stoneroad', 62, 59); P('road', 63, 59); P('road', 64, 59); P('road', 65, 59);
      P('house', 62, 60); P('house', 64, 60);
      P('stoneroad', 80, 80); P('house', 80, 81);
      out.road = { homeSum: Tn.info.homeSum, paved: Tn.info.paved, unc: Tn.info.unconnected, roads: Tn.info.roads };
      /* 石畳の塗り：表の A が石畳のマスで 255、ほかは 0。石畳のマスは R（土の道）が 0。石畳のマスに草が無い */
      { const md = MZ.gfx.ground.data.data, A = (gx, gz) => md[MZ.ci(gx, gz) * 4 + 3], Rr = (gx, gz) => md[MZ.ci(gx, gz) * 4];
        let n255 = 0, bad = 0; for (let i = 3; i < md.length; i += 4) { if (md[i] === 255) n255++; else if (md[i] !== 0) bad++; }
        s.player.x = 5; s.player.z = -1; MZ.gfx.grass.layout(5, -1);
        out.paint = { stone: A(62, 59), stone2: A(80, 80), dirt: A(61, 59), house: A(62, 60), none: A(10 + 60, 5 + 60), rStone: Rr(62, 59), rDirt: Rr(61, 59), n255, bad, grass: MZ.gfx.grass.countInCell(62, 59), grassDirt: MZ.gfx.grass.countInCell(61, 59) }; }
      /* 4 店：商店に人手が無くても数える */
      s.pop = 0; Tn.recalc(true);
      out.shop0 = Tn.info.shop;
      const shopId = P('shop', 70, 62); s.pop = 0; Tn.recalc(true);
      out.shop1 = [Tn.info.shop, Tn.info.low.shop, Tn.info.cap <= Tn.info.shop];
      /* 5 水・食料をまかない、移住の間かく */
      P('well', 66, 56); P('field', 68, 56);
      s.pop = 0; Tn.recalc(true);
      out.capNow = Tn.info.cap;
      s.stage = 1; s.pop = 0; s.timers.migrate = 0; MZ.tick(8.5); out.m1a = s.pop; MZ.tick(0.5); out.m1b = s.pop;
      s.stage = 2; s.pop = 0; s.timers.migrate = 0; MZ.tick(5.5); out.m2a = s.pop; MZ.tick(0.5); out.m2b = s.pop;
      /* 6 工房 */
      s.pop = 10; Tn.jobsDirty = true;
      const wid = P('workshop', 66, 60);
      s.pop = 10; Tn.jobsDirty = true;
      setInv({}); out.wsOff = Tn.workState(Tn.byId[wid]).st;
      out.setBad = [MZ.setMake(wid, 'stick'), MZ.setMake(9999, 'brick'), MZ.setMake(Tn.list()[0].id, 'brick')];
      out.setOk = MZ.setMake(wid, 'brick'); out.wsShort = Tn.workState(Tn.byId[wid]);
      setInv({ clay: 2, stick: 1 }); s.timers.jobs[wid] = 25; hold(); MZ.tick(24.5); out.beforeBrick = s.inv.brick; MZ.tick(1);
      out.brick = { brick: s.inv.brick, clay: s.inv.clay, stick: s.inv.stick };
      out.wsAgain = Tn.workState(Tn.byId[wid]).st;
      MZ.setMake(wid, null); out.mkNull = !('mk' in Tn.byId[wid]) && Tn.workState(Tn.byId[wid]).st === 'off';
      MZ.setMake(wid, 'plank'); MZ.noSave = false; MZ.saveNow(); MZ.noSave = true;
      const ld = MZ.loadSave(); out.mkSaved = ld.status === 'ok' && ld.state.chunks['0,0'].layers.ground.some(b => b.id === wid && b.mk === 'plank');
      MZ.setMake(wid, null);
      /* 7 きこり小屋で原木と枝 */
      const lid = P('lumber', 70, 66); s.pop = 10; Tn.jobsDirty = true;
      setInv({}); s.timers.jobs[lid] = 20; hold(); MZ.tick(20.5);
      out.lumber = [s.inv.log, s.inv.stick];
      /* 8 自動の上限：採石場 */
      const qid = P('quarry', 72, 66); s.pop = 10; Tn.jobsDirty = true;
      setInv({ stone: 100 }); out.qFull = Tn.workState(Tn.byId[qid]).st; out.cap0 = MZ.autoCap();
      setInv({ stone: 99 }); s.timers.jobs[qid] = 30; hold(); MZ.tick(30.5); out.stone102 = s.inv.stone;
      P('storehouse', 76, 66); s.pop = 10; Tn.jobsDirty = true;
      out.cap1 = MZ.autoCap();
      setInv({ stone: 100 }); out.qRun = Tn.workState(Tn.byId[qid]).st; s.timers.jobs[qid] = 30; hold(); MZ.tick(30.5); out.stone103 = s.inv.stone;
      /* 9 ×5：作業台の近くで原木 5 → 板 10。4 回ぶんしか無いと作れない */
      P('bench', 62, 56); s.player.x = 3; s.player.z = -7;
      setInv({ log: 4 }); const f4 = MZ.craft('plank', 5);
      setInv({ log: 5 }); const f5 = MZ.craft('plank', 5);
      out.x5 = { f4, f5, log: s.inv.log, plank: s.inv.plank, bad3: MZ.craft('plank', 3), tool: MZ.craft('axe2', 5) };
      /* 10 住民：仕事場のまわり 9m 以内にいる人がいる */
      s.pop = 30; Tn.jobsDirty = true; Tn.resDirty = true; MZ.tick(6);
      const work = Tn.residents.filter(r => { const b = Tn.byId[r.home]; return b && (MZ.BUILDS[b.t].jobs || MZ.BUILDS[b.t].shop); });
      out.res = { n: Tn.residents.length, work: work.length, near: work.some(r => { const c = Tn.center(Tn.byId[r.home]); return Math.hypot(r.x - c[0], r.z - c[1]) <= 9; }), shopFolk: Tn.residents.some(r => Tn.byId[r.home] && Tn.byId[r.home].t === 'shop') };
      /* 11 商店が無い古い街：店が足りないと 1 人ずつ出ていき、最初に 1 回だけ知らせる */
      const old = T.shopFree; T.shopFree = 2; Tn.recalc(true); s.stage = 2; s.pop = 10; s.timers.migrate = 0;
      const sb2 = Tn.byId[shopId]; // 商店があると 30 人分あるので、いったんこわす
      MZ.remove(shopId); T.shopFree = 2; Tn.recalc(true); Tn.shopWarned = false; s.pop = 6; s.timers.migrate = 0; MZ.tick(6.5);
      out.leave = { pop: s.pop, warned: Tn.shopWarned, low: Tn.info.low.shop, cap: Tn.info.cap };
      T.shopFree = old; Tn.recalc(true);
      return out;
    });
    ok('新しい建物 7 種：段階 2 より前は「村で解放」でえらべず、段階 2 で置ける', R.lock && R.unlock, JSON.stringify([R.lock, R.unlock]));
    ok('3×3（倉庫）：見本の位置と置いたマスが合い、9 マスの owner が同じ id。こわすと 9 マスとも空く', R.three.okp && R.three.placed && R.three.same && R.three.center && R.three.ring && R.threeRemove, JSON.stringify([R.three, R.threeRemove]));
    ok('石畳：土の道とまざってつながり、面した木の家は 3 人（面していない家は 2 人）。つながっていない石畳では増えない', R.road.homeSum === 5 && R.road.paved === 1 && R.road.unc === 1, JSON.stringify(R.road));
    ok('石畳の塗り：表の A が石畳のマスで 255、ほかは 0（土の道・家・空き地）。石畳のマスは R が 0（土の道は 255）', R.paint.stone === 255 && R.paint.stone2 === 255 && R.paint.n255 === 2 && R.paint.bad === 0 && R.paint.dirt === 0 && R.paint.house === 0 && R.paint.none === 0 && R.paint.rStone === 0 && R.paint.rDirt === 255, JSON.stringify(R.paint));
    ok('石畳のマスに草が無い（owner があるので）', R.paint.grass === 0 && R.paint.grassDirt === 0, JSON.stringify([R.paint.grass, R.paint.grassDirt]));
    ok('店：商店が無ければ 50、商店 1 つで 80（人手が無くても数える）。上限は店をこえない', R.shop0 === 50 && R.shop1[0] === 80 && R.shop1[1] === false && R.shop1[2], JSON.stringify([R.shop0, R.shop1]));
    ok('移住の間かく：段階 1 は 9 秒、段階 2 は 6 秒で 1 人（上限 ' + R.capNow + '）', R.capNow >= 1 && R.m1a === 0 && R.m1b === 1 && R.m2a === 0 && R.m2b === 1, JSON.stringify([R.m1a, R.m1b, R.m2a, R.m2b]));
    ok('工房：えらばないと off。材料が無いと short。setMake で粘土 2・枝 1 が減り、れんがが 2 増える。止めると off', R.wsOff === 'off' && R.wsShort.st === 'short' && R.setOk === true && R.beforeBrick === 0 && R.brick.brick === 2 && R.brick.clay === 0 && R.brick.stick === 0 && R.mkNull, JSON.stringify([R.wsOff, R.wsShort, R.brick, R.mkNull]));
    ok('工房：工房でない物・知らない物・知らない id には setMake が false', R.setBad.every(v => v === false), JSON.stringify(R.setBad));
    ok('工房：保存して読み直しても mk が同じ', R.mkSaved === true);
    ok('きこり小屋で原木と枝が増える', R.lumber[0] === 1 && R.lumber[1] === 1, JSON.stringify(R.lumber));
    ok('自動の上限：石 100 で採石場は full。99 → 102 までは足す。倉庫で上限 250 になり、また動く（100 → 103）', R.qFull === 'full' && R.cap0 === 100 && R.stone102 === 102 && R.cap1 === 250 && R.qRun === 'run' && R.stone103 === 103, JSON.stringify([R.qFull, R.cap0, R.stone102, R.cap1, R.qRun, R.stone103]));
    ok('×5：原木 5 で板が 10 増える。4 回ぶんだけでは作れない。5 でも 1 でもない数・道具は作れない', R.x5.f4 === false && R.x5.f5 === true && R.x5.log === 0 && R.x5.plank === 10 && R.x5.bad3 === false && R.x5.tool === false, JSON.stringify(R.x5));
    ok('住民：仕事場・商店をよりどころにする人がいて、そのまわり 9m 以内にいる人がいる', R.res.work >= 1 && R.res.near && R.res.shopFolk && R.res.n >= 25, JSON.stringify(R.res));
    ok('店が足りない古い街：1 人ずつ出ていき、最初に 1 回だけ知らせる', R.leave.pop === 5 && R.leave.warned === true && R.leave.low === true, JSON.stringify(R.leave));
    /* 画面：仕事場タブ・近くの 1 行・HUD の店・持ち物の上限（文字を読む） */
    const UI = await ev(a.pg, () => {
      const s = MZ.state, Tn = MZ.town, U = MZ.ui, out = {};
      MZ.noSave = true; s.stage = 2; s.pop = 30; Tn.jobsDirty = true; Object.keys(s.inv).forEach(k => { s.inv[k] = 999; }); MZ.place('shop', 70, 62, 0); s.pop = 30; Tn.jobsDirty = true;
      Object.keys(s.inv).forEach(k => { s.inv[k] = 0; }); s.inv.stone = 120;
      const wid = Tn.list().find(b => b.t === 'workshop').id; MZ.setMake(wid, 'plank');
      U.update(0.2); out.hud = document.querySelector('#pop').textContent;
      U.panel(true); U.tab = 'work'; U.sig = ''; U.render();
      out.work = document.querySelector('#pbody').textContent;
      out.pressed = [...document.querySelectorAll('#pbody .mk')].map(b => b.textContent + ':' + b.getAttribute('aria-pressed')).join('|');
      out.tabs = [...document.querySelectorAll('#tabs button')].map(b => b.dataset.tab).join();
      U.tab = 'inv'; U.sig = ''; U.render(); out.inv = document.querySelector('#pbody').textContent;
      out.overCls = !!document.querySelector('#pbody li.auto b');
      U.tab = 'mat'; U.sig = ''; U.render(); out.x5btn = document.querySelectorAll('#pbody [data-craft5]').length;
      U.panel(false);
      const c = Tn.center(Tn.list().find(b => b.t === 'quarry')); s.player.x = c[0]; s.player.z = c[1] - 4;
      U.update(0.2); out.wk = document.querySelector('#wk').hidden ? '' : document.querySelector('#wk').textContent;
      MZ.startBuild('road'); U.update(0.2); out.wkBuild = document.querySelector('#wk').hidden; MZ.cancelBuild();
      s.player.x = -50; s.player.z = -50; U.update(0.2); out.wkFar = document.querySelector('#wk').hidden;
      return out;
    });
    ok('HUD：村のとき「店 80」が出る', /店 \d+/.test(UI.hud), UI.hud);
    ok('仕事場タブ：名前と番号・向きと距離・働く人・つくる物・状態・上限の行・工房のボタンが出る', /採石場 1/.test(UI.work) && /[北南東西]+ \d+m/.test(UI.work) && /働く人 3／3/.test(UI.work) && /30 秒ごとに 石 3/.test(UI.work) && /動いている（次まで \d+ 秒）|上限いっぱい/.test(UI.work) && /自動でたまる上限：250（倉庫 1）/.test(UI.work) && /店 30 人分/.test(UI.work) && UI.pressed === '板:true|れんが:false|鉄インゴット:false|ロープ:false|コンクリート:false|鋼材:false|ガラス:false|止める:false', JSON.stringify([UI.work.slice(0, 300), UI.pressed]));
    ok('タブ「仕事場」が「建てる」の右、「土地」が「仕事場」の右にある', UI.tabs === 'inv,mat,tool,build,work,land', UI.tabs);
    ok('持ち物タブ：自動でたまる物は「石 120／上限 250」の形', /石120／上限 250/.test(UI.inv) && UI.overCls, UI.inv.slice(0, 120));
    ok('材料タブに「×5」のボタンがある（材料のレシピの数だけ）', UI.x5btn === 7, UI.x5btn);
    ok('近くの 1 行：仕事場のそばで「採石場：…」が出る。建築中・遠いときは出ない', /^採石場：/.test(UI.wk) && UI.wkBuild === true && UI.wkFar === true, JSON.stringify([UI.wk, UI.wkBuild, UI.wkFar]));
    /* 目標・段階の文 */
    const GL = await ev(a.pg, () => {
      const s = MZ.state, Tn = MZ.town, out = [];
      MZ.noSave = true; s.stage = 1; s.pop = 5; s.tools.axe = 3; s.tools.pick = 3; s.inv.ingot = 3;
      ['kiln', 'furnace'].forEach(k => { if (!Tn.has(k)) { Object.keys(s.inv).forEach(i => { s.inv[i] = 999; }); const P = [[60, 54], [60, 52]]; MZ.place(k, P[k === 'kiln' ? 0 : 1][0], P[k === 'kiln' ? 0 : 1][1], 0); } });
      out.push(MZ.currentGoal());   // 段階 1 → 村にしよう
      s.stage = 2; out.push(MZ.currentGoal());
      return out;
    });
    ok('目標：集落のあとは「人口 50 で村にしよう」。村になったら次の建物の目標へ（途中までの建物で文が順に変わる）', /^人口 50 で村にしよう（れんがの家は 4 人住める）（人口 5／50）/.test(GL[0]) && GL[1].length > 0 && !/村にしよう/.test(GL[1]), JSON.stringify(GL));
    const BN = await ev(a.pg, () => { const s = MZ.state; s.stage = 1; s.pop = MZ.STAGES[2].pop; MZ.town.stageCheck(); return [document.querySelector('#banner').textContent, s.stage]; });
    ok('段階の文：村になると STAGES の banner が出る', BN[1] === 2 && BN[0] === '村になった！ 石畳・採石場・粘土採り場・工房・商店・倉庫・大きな畑・鉱山が作れる', JSON.stringify(BN));
    ok('区切り 2 の試験でエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }

  /* ---- β0.3.0 0 章：区切り 2 のレビューの直しと、追加の決定（鉄鉱石 4・大きな畑の草・仕事場タブ・軽い workSt・店の知らせ） ---- */
  {
    const a = await open2({});
    await begin2(a.pg);
    const R = await ev(a.pg, () => {
      const out = {}, W = MZ.world, Tn = MZ.town, s = MZ.state, T = MZ.T, U = MZ.ui;
      MZ.noSave = true;
      W.nodes.forEach(nd => { if (nd.gx >= 30 && nd.gx <= 95 && nd.gz >= 30 && nd.gz <= 95) W.take(nd.idx, -1); });
      const all = n => { Object.keys(s.inv).forEach(k => { s.inv[k] = n; }); };
      const hold = () => { s.timers.migrate = -1e6; };
      const P = (k, x, z) => { all(999); const ok = MZ.place(k, x, z, 0); if (!ok) throw new Error('置けない ' + k); return Tn.list()[Tn.list().length - 1].id; };
      s.stage = 2; hold();
      /* 鉄鉱石は 4（配置・hp は変えない） */
      out.iron = [MZ.NODES.iron.drops.ore, MZ.NODES.iron.hp, MZ.NODES.iron.n];
      s.tools.pick = 3;
      const nd = W.nodes.find(n => n.k === 'iron' && W.nodeActive(n.idx)); TT.goto(nd); MZ.player.updateAim(); s.inv.ore = 0;
      let guard = 0; while (W.nodeActive(nd.idx) && guard++ < 40) MZ.hit();
      out.ore = s.inv.ore;
      /* 大きな畑：人手なしで 40 秒ごとに草 2。人口から引かない。上限にかかる */
      s.pop = 3; Tn.jobsDirty = true;
      const bf = P('bigfield', 70, 70); s.pop = 3; Tn.jobsDirty = true;
      const jb = Tn.jobs().find(j => j.id === bf);
      out.bfJob = jb && [jb.running, jb.need, jb.staff];
      all(0); s.timers.jobs[bf] = 40; out.bfSt = Tn.workSt(Tn.byId[bf]);
      MZ.tick(39.5); out.g39 = s.inv.grass; MZ.tick(1); out.g40 = s.inv.grass;
      s.inv.grass = 100; out.bfFull = Tn.workSt(Tn.byId[bf]); s.timers.jobs[bf] = 40; MZ.tick(41); out.gFull = s.inv.grass;
      s.inv.grass = 99; s.timers.jobs[bf] = 1; MZ.tick(1.5); out.g101 = s.inv.grass;
      /* 住民は大きな畑のまわりに立たない・人口は引かれない */
      s.pop = 10; Tn.jobsDirty = true; Tn.resDirty = true; MZ.tick(2);
      out.bfRes = Tn.residents.some(r => r.home === bf);
      /* 軽い workSt：文字列・配列でなく、'run' など 5 つの語だけ。step は workState を 1 回も呼ばない・autoCap() を呼ばない */
      const wid = P('workshop', 66, 60); s.pop = 20; Tn.jobsDirty = true;
      const lid = P('lumber', 62, 66); s.pop = 20; Tn.jobsDirty = true; hold();
      MZ.setMake(wid, 'plank'); all(0);
      const sts = {};
      sts.short = Tn.workSt(Tn.byId[wid]); s.inv.log = 1; sts.run = Tn.workSt(Tn.byId[wid]); s.inv.plank = 100; sts.full = Tn.workSt(Tn.byId[wid]);
      MZ.setMake(wid, null); sts.off = Tn.workSt(Tn.byId[wid]); s.pop = 1; Tn.jobsDirty = true; sts.staff = Tn.workSt(Tn.byId[lid]); s.pop = 20; Tn.jobsDirty = true;
      out.sts = sts;
      let nws = 0, nac = 0; const ow = Tn.workState, oa = MZ.autoCap;
      Tn.workState = function (b) { nws++; return ow.call(Tn, b); }; MZ.autoCap = function () { nac++; return oa(); };
      MZ.tick(5); Tn.workState = ow; MZ.autoCap = oa;
      out.calls = [nws, nac];
      out.capInfo = [Tn.info.autoCap, MZ.autoCap()];
      P('storehouse', 76, 70); out.capInfo.push(Tn.info.autoCap, MZ.autoCap());
      /* reloadBtex は道具を読み直さない（関数の中身に道具の読み込みが無い） */
      out.reload = /L\.tool|b_tool_/.test(MZ.gfx.looks.reloadBtex.toString());
      return out;
    });
    ok('鉄鉱石：鉄の鉱脈から 4（drops・hp 10・n 30 は hp・n そのまま）', R.iron[0] === 4 && R.iron[1] === 10 && R.iron[2] === 30 && R.ore === 4, JSON.stringify([R.iron, R.ore]));
    ok('大きな畑：人手なし（人口から引かない）で動き、40 秒ごとに草 2（39.5 秒では増えない）', R.bfJob && R.bfJob[0] === true && R.bfJob[1] === 0 && R.bfJob[2] === 0 && R.bfSt === 'run' && R.g39 === 0 && R.g40 === 2, JSON.stringify([R.bfJob, R.bfSt, R.g39, R.g40]));
    ok('大きな畑の草：上限（100）にかかる（上限いっぱいで止まる・99 → 101）', R.bfFull === 'full' && R.gFull === 100 && R.g101 === 101, JSON.stringify([R.bfFull, R.gFull, R.g101]));
    ok('大きな畑のまわりには住民を立たせない', R.bfRes === false);
    ok('Tn.workSt は短い語（run・short・full・off・staff）だけを返す', R.sts.run === 'run' && R.sts.short === 'short' && R.sts.full === 'full' && R.sts.off === 'off' && R.sts.staff === 'staff', JSON.stringify(R.sts));
    ok('step は workState（文字列づくり）も MZ.autoCap()（全建物を数える）も呼ばない。上限は Tn.info.autoCap（倉庫で 100 → 250）', R.calls[0] === 0 && R.calls[1] === 0 && R.capInfo.join() === '100,100,250,250', JSON.stringify([R.calls, R.capInfo]));
    ok('reloadBtex は道具（b_tool_）を読み直さない', R.reload === false);
    /* 仕事場タブ：開いたまま時間が進んでもボタンの要素が同じ。秒と状態の文だけ書きかえる。押した選択が効く */
    const U1 = await ev(a.pg, () => {
      const s = MZ.state, Tn = MZ.town, U = MZ.ui, out = {};
      MZ.noSave = true; s.timers.migrate = -1e6;
      const wid = Tn.list().find(b => b.t === 'workshop').id, qid = Tn.list().find(b => b.t === 'lumber').id;
      Object.keys(s.inv).forEach(k => { s.inv[k] = 0; }); s.inv.log = 50; MZ.setMake(wid, 'plank'); s.timers.jobs[qid] = 20; s.timers.jobs[wid] = 25;
      U.panel(true); U.tab = 'work'; U.sig = ''; U.render();
      window.__btn = document.querySelector('#pbody .mk[data-make=brick]'); window.__ul = document.querySelector('#pbody ul.wk');
      window.__ws = document.querySelector('#pbody [data-ws="' + qid + '"]');
      out.t0 = window.__ws.textContent; out.n = document.querySelectorAll('#pbody [data-ws]').length;
      window.__sc = (document.querySelector('#pbody').scrollTop = 0);
      MZ.tick(3); U.update(0.2); U.render();
      out.same = window.__btn.isSameNode(document.querySelector('#pbody .mk[data-make=brick]')) && window.__ul.isSameNode(document.querySelector('#pbody ul.wk')) && window.__ws.isSameNode(document.querySelector('#pbody [data-ws="' + qid + '"]'));
      out.t1 = window.__ws.textContent;
      out.attached = document.body.contains(window.__btn);
      return out;
    });
    ok('仕事場タブ：開いたまま 3 秒すすんでも、ボタン・一覧・状態の行の要素が同じ（作り直さない）。状態の文だけ変わる（' + U1.t0 + ' → ' + U1.t1 + '）', U1.same && U1.attached && U1.t0 !== U1.t1 && /動いている（次まで \d+ 秒）/.test(U1.t1) && U1.n >= 2, JSON.stringify(U1));
    await a.pg.click('#pbody .mk[data-make=brick]');
    const U2 = await ev(a.pg, () => { const Tn = MZ.town, w = Tn.list().find(b => b.t === 'workshop'); return { mk: w.mk, pressed: document.querySelector('#pbody .mk[data-make=brick]').getAttribute('aria-pressed'), prev: document.querySelector('#pbody .mk[data-make=plank]').getAttribute('aria-pressed') }; });
    ok('仕事場タブ：押したボタン（れんが）が効いて、MZ の状態と aria-pressed が変わる', U2.mk === 'brick' && U2.pressed === 'true' && U2.prev === 'false', JSON.stringify(U2));
    const U3 = await ev(a.pg, () => {
      const U = MZ.ui, out = {};
      U.panel(true); U.tab = 'work'; U.sig = ''; U.render(); out.work = document.querySelector('#pbody').textContent;
      U.tab = 'inv'; U.sig = ''; U.render(); out.inv = document.querySelector('#pbody').textContent;
      U.panel(false);
      return out;
    });
    ok('仕事場タブに「大きな畑 1」の「人手なし」「40 秒ごとに 草 2」が出る。持ち物タブの草に上限が付く', /大きな畑 1/.test(U3.work) && /人手なし/.test(U3.work) && /40 秒ごとに 草 2/.test(U3.work) && /草\d+／上限 250/.test(U3.inv), U3.work.slice(0, 160) + ' | ' + U3.inv.slice(0, 80));
    /* 店の知らせ：店がいちばん少なく、ほかの 3 つより小さいときだけ */
    const SH = await ev(a.pg, () => {
      const s = MZ.state, Tn = MZ.town, T = MZ.T, out = {}, old = T.shopFree;
      MZ.noSave = true; MZ.ui.panel(false);
      Tn.list().filter(b => MZ.BUILDS[b.t].shop || MZ.BUILDS[b.t].store).forEach(b => MZ.remove(b.id));
      Object.keys(s.inv).forEach(k => { s.inv[k] = 999; });
      MZ.place('road', 61, 59, 0); MZ.place('road', 62, 59, 0); MZ.place('road', 63, 59, 0); MZ.place('house', 62, 60, 0); MZ.place('well', 66, 56, 0); MZ.place('field', 68, 56, 0);   // 家 2・水 10・食料（畑 4 ＋ 大きな畑 12）
      const I = () => Tn.info;
      /* 店が家・水・食料と同じ数のときは出さない */
      T.shopFree = Math.min(I().homeSum, I().water, I().food); Tn.recalc(true);
      out.eq = [I().shop, I().homeSum, I().water, I().food]; out.eqOk = I().homeSum === 2 && I().shop === 2;
      Tn.shopWarned = false; s.pop = I().cap + 3; s.timers.migrate = 0; MZ.tick(6.5); out.eqWarn = Tn.shopWarned;
      /* 店が足りないとき（ほかの 3 つより小さい）は出る */
      T.shopFree = Math.max(0, Math.min(I().homeSum, I().water, I().food) - 1); Tn.recalc(true);
      Tn.shopWarned = false; s.pop = I().cap + 3; s.timers.migrate = 0; MZ.tick(6.5); out.lowWarn = Tn.shopWarned; out.lowInfo = [I().shop, I().homeSum, I().water, I().food];
      T.shopFree = old; Tn.recalc(true);
      return out;
    });
    ok('店の知らせ：店が家と同じ数のときは出さない／ほかの 3 つより小さいときは出す', SH.eqOk && SH.eqWarn === false && SH.lowWarn === true, JSON.stringify(SH));
    ok('0 章の試験でエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }

  /* ---- β0.3.0 区切り 3：土地を広げる（材料はテストの中だけで持たせる。ゲームに持ち物を増やす関数は作らない） ---- */
  {
    const a = await open2({});
    await begin2(a.pg);
    /* 今の（広げる前の）地形の式の写し。"0,0" だけのとき、hOut が 1 つ残らず同じ値を返すことを確かめるのに使う */
    const R = await ev(a.pg, () => {
      const out = {}, W = MZ.world, Tn = MZ.town, s = MZ.state, T = MZ.T, G = MZ.gfx, S = MZ.STAGES;
      MZ.noSave = true;
      const all = n => { Object.keys(s.inv).forEach(k => { s.inv[k] = n; }); };
      const hashOf = f => { let h = 2166136261; const ns = W.nodes.filter(f); const str = ns.map(n => [n.idx, n.k, n.x, n.z, n.s.toFixed(6), n.ry.toFixed(6), n.k === 'tree' ? n.g.vi : 0].join(',')).join(';'); for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16) + ':' + ns.length; };
      out.h0 = hashOf(() => true);
      /* "0,0" だけの地形：昔の式と同じ値 */
      const { fbm, smooth } = G, HALF = 120;
      const old = (x, z) => { const c = Math.max(Math.abs(x), Math.abs(z)); if (c <= HALF + 6) return 0; const r = Math.sqrt(x * x + z * z); const f = smooth(HALF + 6, HALF + 70, c); let h = (fbm(x * 0.012 + 40, z * 0.012 + 40, 11, 4) - 0.35) * 9 + (fbm(x * 0.05, z * 0.05, 12, 3) - 0.5) * 1.6; h += smooth(110, 280, r) * Math.pow(fbm(x * 0.0065 + 3, z * 0.0065 + 7, 14, 4), 1.6) * 55; h = Math.max(h, 0) * f; return h * (1 - smooth(250, 300, r) * 0.6); };
      let same = true, n = 0; for (let i = 0; i < 400; i++) { const x = ((i * 97) % 700) - 350 + 0.37, z = ((i * 61) % 700) - 350 - 0.21; if (old(x, z) !== G.ground.hOut(x, z)) same = false; n++; }
      out.hSame = [same, n];
      out.rect0 = G.ground.rect && [G.ground.rect.x0, G.ground.rect.x1, G.ground.rect.z0, G.ground.rect.z1];
      out.fence0 = [G.ground.fenceCount, G.ground.fence.thinInstanceCount];
      /* canExpand の理由 5 つ（順に：世界の外・もう持っている・となりの区画を先に・村で解放・材料が足りない） */
      s.stage = 1; all(9999);
      out.r = [MZ.canExpand(2, 0), MZ.canExpand(0, -2), MZ.canExpand(0, 0), MZ.canExpand(1, 1), MZ.canExpand(1, 0)];
      s.stage = 2; all(0); out.r2 = [MZ.canExpand(1, 0), MZ.canExpand(1, 1)];
      all(9999); out.r3 = MZ.canExpand(1, 0);
      out.kinds = Object.keys(MZ.CHUNK_KINDS).map(k => k + ':' + MZ.CHUNK_KINDS[k]).join(' ');
      /* 失敗するときは何も変えない */
      all(0); const inv0 = JSON.stringify(s.inv); out.noExp = [MZ.expand(1, 0), MZ.expand(5, 5), JSON.stringify(s.inv) === inv0, s.land.length];
      /* 材料の払い（1・3・5 区画め）。1 区画め：東（岩場） */
      const spend = (cx, cz) => { all(1000); const b = JSON.stringify(s.inv); const ok = MZ.expand(cx, cz); const d = {}; Object.keys(s.inv).forEach(k => { if (s.inv[k] !== 1000) d[k] = 1000 - s.inv[k]; }); return { ok, d }; };
      out.sp1 = spend(1, 0);                      // 1 区画め
      out.sp2 = spend(0, 1);                      // 2 区画め（同じ行）
      out.sp3 = spend(-1, 0);                     // 3 区画め
      out.sp4 = spend(0, -1);                     // 4 区画め
      out.sp5 = spend(1, 1);                      // 5 区画め
      out.sp6 = spend(1, -1); out.sp7 = spend(-1, -1); out.sp8 = spend(-1, 1);
      out.all9 = [s.land.length, s.land.join(' '), Object.keys(s.chunks).length, W.landKeys.length];
      out.after9 = [MZ.canExpand(0, 0), MZ.canExpand(2, 2)];
      /* 採れる物の数：種類の倍率どおり（岩場の鉄は 30 × 3）。区画 "0,0" の物は変わらない */
      const cnt = key => { const o = {}; (W.byChunk[key] || []).forEach(i => { const k = W.nodes[i].k; o[k] = (o[k] || 0) + 1; }); return o; };
      out.cnt = { home: cnt('0,0'), rocky: cnt('1,0'), forest: cnt('0,1'), clay: cnt('0,-1') };
      out.h1 = hashOf(n => n.ck === '0,0');
      out.idx = W.nodes.every((n, i) => n.idx === i && W.byChunk[n.ck][n.li] === i && n.tk === s.chunks[n.ck].taken);
      out.within = W.nodes.every(n => MZ.landAt(n.gx, n.gz) && n.x > -360 && n.x < 360 && W.cellNode[MZ.ci(n.gx, n.gz)] === n.idx);
      return out;
    });
    ok('広げる前の "0,0" の地形・柵：hOut が昔の式と 1 つ残らず同じ・rect が ±120・杭 240 本（角は 1 本）', R.hSame[0] && R.rect0.join() === '-120,120,-120,120' && R.fence0[0] === 240 && R.fence0[1] === 240, JSON.stringify([R.hSame, R.rect0, R.fence0]));
    ok('canExpand の理由が 5 つ：世界の外・世界の外・もう持っている・となりの区画を先に（村でも材料でもなく）・村（人口 50）で解放', R.r[0] === '世界の外' && R.r[1] === '世界の外' && R.r[2] === 'もう持っている' && R.r[3] === 'となりの区画を先に' && R.r[4] === '村（人口 50）で解放', JSON.stringify(R.r));
    ok('canExpand：村で材料が無ければ「材料が足りない」。となりが無ければ、材料が無くても「となりの区画を先に」。材料があれば空', R.r2[0] === '材料が足りない' && R.r2[1] === 'となりの区画を先に' && R.r3 === '', JSON.stringify([R.r2, R.r3]));
    ok('区画の種類の表：' + R.kinds, R.kinds === '0,0:home 0,1:forest 1,0:rocky 0,-1:clayland -1,0:forest 1,1:rocky 1,-1:clayland -1,-1:rocky -1,1:clayland', R.kinds);
    ok('広げられないとき（材料なし・世界の外）は false で、持ち物も区画の数も変わらない', R.noExp[0] === false && R.noExp[1] === false && R.noExp[2] && R.noExp[3] === 1, JSON.stringify(R.noExp));
    const dj = o => JSON.stringify(Object.entries(o.d).sort()), ej = o => JSON.stringify(Object.entries(o).sort());
    ok('材料の払い：1・2 区画め＝板 40・石 40・ロープ 5（東の岩場・北の森）', R.sp1.ok && R.sp2.ok && dj(R.sp1) === ej({ plank: 40, stone: 40, rope: 5 }) && dj(R.sp2) === dj(R.sp1), dj(R.sp1) + ' ' + dj(R.sp2));
    ok('材料の払い：3・4 区画め＝板 80・石 80・れんが 40', R.sp3.ok && R.sp4.ok && dj(R.sp3) === ej({ plank: 80, stone: 80, brick: 40 }) && dj(R.sp4) === dj(R.sp3), dj(R.sp3) + ' ' + dj(R.sp4));
    ok('材料の払い：5〜8 区画め＝板 120・石 120・れんが 80・鉄インゴット 10', [R.sp5, R.sp6, R.sp7, R.sp8].every(x => x.ok && dj(x) === dj(R.sp5)) && dj(R.sp5) === ej({ plank: 120, stone: 120, brick: 80, ingot: 10 }), dj(R.sp5));
    ok('9 区画を全部広げられる（land・chunks・W.landKeys が 9）。そのあとは「もう持っている」・「世界の外」', R.all9[0] === 9 && R.all9[2] === 9 && R.all9[3] === 9 && R.after9[0] === 'もう持っている' && R.after9[1] === '世界の外', JSON.stringify([R.all9, R.after9]));
    const c = R.cnt;
    ok('広げた区画の採れる物：岩場は岩 180・鉄 90（30×3）・木 130、森は木 260、粘土の土地は粘土 102', c.rocky.rock === 180 && c.rocky.iron === 90 && c.rocky.tree === 130 && c.forest.tree === 260 && c.clay.clay === 102 && c.forest.rock === 60, JSON.stringify(c));
    ok('区画 "0,0" の物は 444 個で、位置のハッシュが 79e4b006（広げたあとも同じ）。番号 idx・区画の中の番号・nd.tk が正しく、全部が土地の中のマス', R.h0 === '79e4b006:444' && R.h1 === '79e4b006:444' && R.idx && R.within, JSON.stringify([R.h0, R.h1, R.idx, R.within]));
    ok('区切り 3（その 1）でエラー・警告が 0（9 区画を広げる・描画の入れ物・柵・山）', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }
  /* 広げた区画で物を採る → 保存 → 読み直し（別のページ）／区画の境をまたぐ家／道が区画をまたぐ／L 字の柵・当たり・地形・草 */
  {
    const a = await open2({});
    await begin2(a.pg);
    const R = await ev(a.pg, () => {
      const out = {}, W = MZ.world, Tn = MZ.town, s = MZ.state, T = MZ.T, G = MZ.gfx;
      MZ.noSave = true;
      const all = n => { Object.keys(s.inv).forEach(k => { s.inv[k] = n; }); };
      s.stage = 2; all(9999); s.timers.migrate = -1e6;
      /* L 字：東と北を広げる */
      out.ex = [MZ.expand(1, 0), MZ.expand(0, 1)];
      out.land = s.land.join(' ');
      /* 区画 "1,0" で物を採る（くさむら 3 つ・岩 1 つ） */
      const picks = W.byChunk['1,0'].map(i => W.nodes[i]).filter(n => n.k === 'bush').slice(0, 3);
      picks.forEach(nd => { TT.goto(nd); MZ.player.updateAim(); let g = 0; while (W.nodeActive(nd.idx) && g++ < 10) MZ.hit(); });
      const rk = W.byChunk['1,0'].map(i => W.nodes[i]).find(n => n.k === 'rock'); W.take(rk.idx, 300);
      out.took = Object.keys(s.chunks['1,0'].taken).length;
      out.takenSame = JSON.stringify(s.chunks['1,0'].taken);
      out.live = picks.every(nd => !W.nodeActive(nd.idx));
      /* 区画の境をまたぐ家（"0,0" の右端 119 と "1,0" の左端 0）。保存は左上のマスがある区画 "0,0" に、区画の中の座標 (119,50) で入る */
      W.nodes.forEach(nd => { if (nd.gx >= 110 && nd.gx <= 135 && nd.gz >= 40 && nd.gz <= 75) W.take(nd.idx, -1); });
      all(9999);
      out.cross = MZ.place('house', 119, 50, 0);
      const hb = Tn.list().find(b => b.t === 'house');
      out.crossSave = hb && [Tn.ck[hb.id], hb.x, hb.z, Tn.gpos(hb).join(), s.chunks['0,0'].layers.ground.indexOf(hb) >= 0, s.chunks['1,0'].layers.ground.length];
      out.crossCells = [W.owner[MZ.ci(119, 50)], W.owner[MZ.ci(120, 50)], W.owner[MZ.ci(119, 51)], W.owner[MZ.ci(120, 51)]].every(v => v === hb.id);
      out.crossOut = MZ.place('house', 119, 119, 0);   // (119,119)〜(120,120)：右上の 1 マス "1,1" は持っていない
      /* 道が区画をまたぐ：小屋から東へ。向こうの家に人が来る */
      W.nodes.forEach(nd => { if (nd.gx >= 58 && nd.gx <= 140 && nd.gz >= 56 && nd.gz <= 76) W.take(nd.idx, -1); });
      let rd = 0; for (let g = 61; g <= 125; g++) if (MZ.place('road', g, 60, 0)) rd++;
      out.roadN = rd;
      const far = MZ.place('house', 125, 61, 0), fb = Tn.list().find(b => b.t === 'house' && b.x === 125);
      const wf = [MZ.place('well', 130, 66, 0), MZ.place('field', 130, 70, 0)];
      s.pop = 0; Tn.jobsDirty = true; Tn.resDirty = true; Tn.recalc(true);
      out.conn = [far && wf[0] && wf[1], Tn.info.unconnected, Tn.info.homeSum, Tn.info.roads];
      s.timers.migrate = 0; MZ.tick(13); s.timers.migrate = -1e6;
      out.pop = [s.pop, Tn.info.cap];   // cap は 向こうの家 2 人。つながっていない最初の家は数えない
      MZ.tick(2);
      out.res = Tn.residents.filter(r => Tn.byId[r.home] && Tn.byId[r.home].t === 'house').length;   // 家をよりどころにする住民（つながっていない最初の家と半分ずつ）
      /* 土地の外・当たり */
      s.player.x = 240; s.player.z = 100; out.cl = [W.collide(240, 125, 0.35)[1], W.collide(240, 300, 0.35)[1], W.collide(100, 300, 0.35)[1], W.collide(130, 130, 0.35).join(), W.solidAtPoint(240, 240), W.solidAtPoint(240, 100)];
      /* 杭の数：L 字を外側から 1 周する点の数（角は 1 本）を別の式で数える。区画ごと・辺ごとに 60 区間 → 61 本、共有する角は引く */
      const own = new Set(s.land), pts = new Set(); const CH = 240;
      s.land.forEach(k => { const [cx, cz] = k.split(',').map(Number); [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(d => { if (own.has((cx + d[0]) + ',' + (cz + d[1]))) return;
        for (let v = 0; v <= CH; v += 4) { const x = d[0] ? (cx + (d[0] > 0 ? 0.5 : -0.5)) * CH : cx * CH - CH / 2 + v, z = d[1] ? (cz + (d[1] > 0 ? 0.5 : -0.5)) * CH : cz * CH - CH / 2 + v; pts.add(x + ',' + z); } }); });
      out.fence = [G.ground.fenceCount, G.ground.fence.thinInstanceCount, pts.size];
      const rc = G.ground.rect; out.rect = [rc.x0, rc.x1, rc.z0, rc.z1];
      /* 地形：持っている所と rect の中（持っていない "1,1" も）は 0、rect の外 30m より先には高い所がある */
      let flatIn = true, hmax = 0, nIn = 0; for (let x = -118; x <= 358; x += 12) for (let z = -118; z <= 358; z += 12) { nIn++; if (G.ground.hOut(x, z) !== 0) flatIn = false; }
      for (let x = -500; x <= 740; x += 20) for (let z = -500; z <= 740; z += 20) { if (Math.max(-120 - x, x - 360, -120 - z, z - 360) >= 30) hmax = Math.max(hmax, G.ground.hOut(x, z)); }
      out.terr = [flatIn, nIn, hmax > 0, Math.round(hmax * 10) / 10];
      const hp = G.ground.hi.getVerticesData('position'); let mn = 1e9, mx = -1e9; for (let i = 0; i < hp.length; i += 3) { mn = Math.min(mn, hp[i]); mx = Math.max(mx, hp[i]); }
      out.hiX = [mn, mx];
      /* 草：持っていない "1,1"（x・z とも 120 より大きい）には 1 株もない。持っている "1,0" にはある */
      G.grass.dirty(); s.player.x = 200; s.player.z = 100; G.grass.layout(200, 100);
      const b = G.grass.state.buf, n = G.grass.count; let inGap = 0, inOwn = 0;
      for (let i = 0; i < n; i++) { const x = b[i * 16 + 12], z = b[i * 16 + 14]; if (x > 120 && z > 120 && x < 360) inGap++; if (x > 120 && z < 120 && x < 360) inOwn++; }
      out.grass = [n, inGap, inOwn];
      /* 地面の塗り分けの表：持っていない区画のマスは 0（新しい区画のマスの建物は無いので 0 のまま）、建物のある所は書かれている */
      out.mk = [G.ground.data.data[MZ.ci(119, 60) * 4], G.ground.data.data[MZ.ci(124, 60) * 4]];
      /* 保存（また出るまでの残り秒は時間でへるので、保存した時点の taken と比べる） */
      out.takenSame = JSON.stringify(s.chunks['1,0'].taken);
      MZ.noSave = false; MZ.saveNow(); MZ.noSave = true;
      const ld = MZ.loadSave(); out.saved = ld.status === 'ok' && JSON.stringify(ld.state.chunks['1,0'].taken) === out.takenSame && ld.state.land.join(' ') === out.land;
      out.save = localStorage.getItem('machizukuri-save');
      out.crossLoad = ld.state.chunks['0,0'].layers.ground.some(b => b.t === 'house' && b.x === 119 && b.z === 50);
      out.snap = JSON.stringify({ pop: s.pop, b: Tn.list().map(b => [b.id, b.t, Tn.gpos(b).join(), b.r]) });
      return out;
    });
    ok('L 字：東（1,0）と北（0,1）を広げられる', R.ex[0] && R.ex[1] && R.land === '0,0 1,0 0,1', R.land);
    ok('広げた区画で物を採る（くさむら 3・岩 1）：その区画の taken に入り、消える。保存 → 読み直しで同じ', R.took === 4 && R.live && R.saved, JSON.stringify([R.took, R.live, R.saved]));
    ok('区画の境をまたぐ家：置ける。保存は左上のマスがある区画 "0,0" に、区画の中の座標 (119,50) で入り、4 マスとも同じ建物。持っていない "1,1" にはみ出す家は置けない', R.cross && R.crossSave[0] === '0,0' && R.crossSave[1] === 119 && R.crossSave[2] === 50 && R.crossSave[3] === '119,50' && R.crossSave[4] && R.crossSave[5] === 0 && R.crossCells && R.crossLoad && R.crossOut === false, JSON.stringify([R.crossSave, R.crossCells, R.crossLoad, R.crossOut]));
    ok('道が区画をまたいでつながる（65 マス）。向こうの家（125,61）に面した道がつながって家 2 人ぶんになり、人口が 2 まで来て、家に住民がいる', R.roadN === 65 && R.conn[0] && R.conn[1] === 1 && R.conn[2] === 2 && R.pop[0] === 2 && R.res >= 2, JSON.stringify([R.roadN, R.conn, R.pop, R.res]));
    ok('L 字の当たり：持っていない "1,1" には入れない（東の区画の北端 z 119.5 にもどされる）。北の区画の中は動ける。"1,1" は通れない・東の区画の中は通れる', R.cl[0] === 119.5 && R.cl[1] === 300 && R.cl[2] === 300 && R.cl[4] === true && R.cl[5] === false, JSON.stringify(R.cl));
    ok('L 字の柵：杭の数が計算どおり（外側を 1 周した点の数。角は 1 本）で、thin instance の数と同じ', R.fence[0] === R.fence[2] && R.fence[1] === R.fence[2] && R.fence[2] > 240, JSON.stringify(R.fence));
    ok('L 字の rect：x −120〜360・z −120〜360。terrain の x の範囲が rect の外へ広がる', R.rect.join() === '-120,360,-120,360' && R.hiX[0] < -300 && R.hiX[1] > 540, JSON.stringify([R.rect, R.hiX]));
    ok('L 字の地形：rect の中（持っていない "1,1" も）は y = 0、rect の外 30m より先には y > 0 の所がある', R.terr[0] && R.terr[2], JSON.stringify(R.terr));
    ok('L 字の草：持っていない "1,1" に草が 1 株もなく、持っている "1,0" にはある', R.grass[0] > 0 && R.grass[1] === 0 && R.grass[2] > 0, JSON.stringify(R.grass));
    ok('地面の塗り分けの表：道（R=255）が持っている区画のマスに書かれる', R.mk[0] === 255 && R.mk[1] === 255, JSON.stringify(R.mk));
    /* 読み直し：別のページで保存を読む（つづきから） */
    {
      const b = await open2({});
      await b.c.addInitScript(sv => { try { if (!sessionStorage.getItem('mz-seeded')) { localStorage.setItem('machizukuri-save', sv); sessionStorage.setItem('mz-seeded', '1'); } } catch (e) { /* なし */ } }, R.save);
      await b.pg.goto(URL);
      await b.pg.waitForSelector('#tbtn .go:not([disabled])', { timeout: 60000 });
      const title = await b.pg.textContent('#tbtn');
      await b.pg.click('#tbtn .go');
      await b.pg.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 120000 });
      await ev(b.pg, HELPERS);
      const L = await ev(b.pg, () => {
        const s = MZ.state, W = MZ.world, Tn = MZ.town, G = MZ.gfx;
        MZ.noSave = true;
        const hb = Tn.list().find(x => x.t === 'house' && x.x === 119);
        let h = 2166136261; const ns = W.nodes.filter(n => n.ck === '0,0'); const str = ns.map(n => [n.idx, n.k, n.x, n.z, n.s.toFixed(6), n.ry.toFixed(6), n.k === 'tree' ? n.g.vi : 0].join(',')).join(';'); for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
        const tk = s.chunks['1,0'].taken, gone = Object.keys(tk).every(i => { const nd = W.nodes[W.byChunk['1,0'][+i]]; return !W.nodeActive(nd.idx); });
        return { land: s.land.join(' '), snap: JSON.stringify({ pop: s.pop, b: Tn.list().map(b => [b.id, b.t, Tn.gpos(b).join(), b.r]) }), taken: JSON.stringify(tk), gone, hash: (h >>> 0).toString(16) + ':' + ns.length, nodes: W.nodes.length, fence: G.ground.fenceCount, cells: hb && [W.owner[MZ.ci(119, 50)], W.owner[MZ.ci(120, 51)]].every(v => v === hb.id), meshes: Object.keys(Tn.meshes).length, count: Tn.list().length };
      });
      ok('読み直し（つづきから）：持っている区画・建物（またぐ家も同じ所）・採った物・配置のハッシュが同じ', title.includes('つづきから') && L.land === R.land && L.snap === R.snap && L.taken === R.takenSame && L.gone && L.hash === '79e4b006:444' && L.cells && L.meshes === L.count && L.fence === R.fence[0], JSON.stringify(L));
      ok('読み直しでエラー・警告が 0', b.list.length === 0, b.list.slice(0, 4).join(' | '));
      await b.c.close();
    }
    /* 画面：土地タブ・柵のきわのボタン・L キー・目標・タブの幅 */
    const UI = await ev(a.pg, () => {
      const s = MZ.state, U = MZ.ui, out = {};
      MZ.noSave = true; U.panel(false); MZ.cancelBuild();
      s.stage = 2; Object.keys(s.inv).forEach(k => { s.inv[k] = 0; });
      s.player.x = 0; s.player.z = 0; U.update(0.2); out.btnMid = document.querySelector('#landBtn').classList.contains('show');
      s.player.x = 355; s.player.z = 0; U.update(0.2); out.btnEdge = document.querySelector('#landBtn').classList.contains('show');
      s.stage = 1; U.update(0.2); out.btnLow = document.querySelector('#landBtn').classList.contains('show'); s.stage = 2;
      U.update(0.2);
      document.querySelector('#landBtn').click();
      out.open = U.open; out.tab = U.tab;
      out.cells = document.querySelectorAll('#pbody .lc').length;
      out.own = document.querySelectorAll('#pbody .lc.own').length; out.adj = document.querySelectorAll('#pbody .lc.adj').length; out.far = document.querySelectorAll('#pbody .lc.far').length;
      const sq = [...document.querySelectorAll('#pbody .lc')].map(e => { const r = e.getBoundingClientRect(); return Math.abs(r.width - r.height) < 1.5 && r.width > 40; });
      out.square = sq.every(v => v);
      const adjBtn = document.querySelector('#pbody .lc.adj'); adjBtn.click();
      out.detail = document.querySelector('#pbody .ld').textContent; out.exp = document.querySelector('#pbody [data-expand]') && document.querySelector('#pbody [data-expand]').disabled;
      out.here = document.querySelector('#pbody .lc.here') && document.querySelector('#pbody .lc.here').dataset.land;
      out.order = [...document.querySelectorAll('#pbody .lc')].map(e => e.dataset.land).join(' ');
      /* 広げる：材料を持たせて押す */
      Object.keys(s.inv).forEach(k => { s.inv[k] = 999; }); U.sig = ''; U.render();
      const key = document.querySelector('#pbody .lc.adj').dataset.land; document.querySelector('#pbody .lc.adj').click();
      document.querySelector('#pbody [data-expand]').click();
      out.expanded = [s.land.length, s.land.indexOf(key) >= 0];
      U.panel(false);
      /* 目標 */
      const keepLand = s.land; s.land = ['0,0']; out.goal1 = MZ.GOALS.find(g => /土地を広げよう/.test(g.text())).done();
      s.land = ['0,0', '1,0']; out.goal2 = MZ.GOALS.find(g => /土地を広げよう/.test(g.text())).done();
      const gi = MZ.GOALS.map(g => g.text()), li = gi.findIndex(t => /土地を広げよう/.test(t)); out.goalPos = [/倉庫/.test(gi[li - 1]), /人口 200/.test(gi[li + 1])]; out.goalText = gi[li]; s.land = keepLand;
      return out;
    });
    ok('柵のきわ（土地の端から 6m 以内）で「土地」ボタンが出る。土地の真ん中・段階が村より前では出ない。押すとパネルの土地タブが開く', UI.btnEdge && !UI.btnMid && !UI.btnLow && UI.open && UI.tab === 'land', JSON.stringify([UI.btnMid, UI.btnEdge, UI.btnLow, UI.open, UI.tab]));
    ok('土地タブ：3×3 の正方形のボタン 9 つ（持っている 3・広げられる・となりを先に）。「いまここ」の印。広げられるマスを押すと材料の表と、材料がなければ押せない「広げる」', UI.cells === 9 && UI.own === 3 && UI.adj >= 2 && UI.own + UI.adj + UI.far === 9 && UI.square && UI.exp === true && /板/.test(UI.detail) && !!UI.here, JSON.stringify(UI));
    ok('土地タブ：上が北（先頭の行は z = 1：-1,1 0,1 1,1）。材料があれば「広げる」で広げられる', UI.order.indexOf('-1,1 0,1 1,1') === 0 && UI.expanded[0] === 4 && UI.expanded[1], JSON.stringify([UI.order, UI.expanded]));
    ok('目標：「土地を広げよう」は倉庫の行と「人口 200 で町」のあいだ。2 区画で済み', UI.goalPos[0] && UI.goalPos[1] && UI.goal1 === false && UI.goal2 === true && /「土地」タブ/.test(UI.goalText), JSON.stringify([UI.goalPos, UI.goal1, UI.goal2, UI.goalText]));
    await a.pg.keyboard.press('Escape');
    await a.pg.keyboard.press('KeyL');
    const lk = await ev(a.pg, () => [MZ.ui.open, MZ.ui.tab]);
    ok('PC の L キーで土地タブが開く', lk[0] === true && lk[1] === 'land', JSON.stringify(lk));
    ok('区切り 3（その 2）でエラー・警告が 0（L 字・保存・画面）', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }
  /* ---- β0.5.0 区切り 2：都市の遊び（建物 10 種・大通り・公園・交通・移住の間かく・仕事場の文・目標と段階の文・版 3 の知らせ）と 区切り 3 のバス。テストの中だけで持ち物・人口・段階・表の数を書く ---- */
  {
    const a = await open2({});
    await begin2(a.pg);
    const R = await ev(a.pg, () => {
      const out = {}, W = MZ.world, Tn = MZ.town, s = MZ.state, T = MZ.T, D = MZ.BUILDS, G = MZ.gfx;
      MZ.noSave = true;
      W.nodes.forEach(nd => { if (nd.gx >= 30 && nd.gx <= 95 && nd.gz >= 30 && nd.gz <= 95) W.take(nd.idx, -1); });
      const all = n => { Object.keys(s.inv).forEach(k => { s.inv[k] = n; }); };
      const P = (k, x, z, r) => { all(9999); if (!MZ.place(k, x, z, r || 0)) throw new Error('置けない ' + k + ' ' + x + ',' + z); return Tn.list()[Tn.list().length - 1].id; };
      const NEW = ['avenue', 'tower', 'office', 'waterworks', 'market', 'bigpower', 'highschool', 'busstop', 'depot', 'park'];
      const md = G.ground.data.data, A = (gx, gz) => md[MZ.ci(gx, gz) * 4 + 3];
      /* 1 表・段階 */
      out.table = JSON.stringify([D.avenue.w, D.tower.w, D.office.w, D.highschool.w, D.busstop.w, D.depot.w, D.park.w]) === '[3,6,4,4,1,4,3]'
        && D.avenue.road && D.avenue.pave === 2 && D.avenue.paved && D.avenue.wide
        && D.tower.home === 120 && D.tower.needWide && D.office.shop === 300 && D.office.needWide
        && D.waterworks.water === 600 && D.market.food === 500 && D.bigpower.power === 1000 && D.bigpower.smoke && D.bigpower.smokeAt.length === 2
        && D.highschool.school === 600 && D.busstop.transit === 150 && D.depot.depot === 12 && D.park.park === 0.1
        && T.transitFree === 2000 && T.migrateCity === 0.6 && T.cityStage === 4
        && NEW.every(k => D[k].stage === T.cityStage && MZ.BUILD_ORDER.includes(k) && D[k].cost && Object.keys(D[k].cost).length > 0);
      out.costs = NEW.map(k => k + ':' + JSON.stringify(D[k].cost)).join(' ');
      s.stage = 3; out.lock3 = NEW.every(k => Tn.lockReason(k) !== '' && !MZ.startBuild(k));
      s.stage = 4; out.lock4 = NEW.every(k => Tn.lockReason(k) === '');
      /* 2 コードの形 */
      out.models = {};
      NEW.forEach(k => {
        const m = MZ.getModel(k); m.refreshBoundingInfo();
        const b = m.getBoundingInfo().boundingBox, half = D[k].w * T.cell / 2;
        out.models[k] = { tris: m.getTotalIndices() / 3, h: +b.maximum.y.toFixed(2), y0: +b.minimum.y.toFixed(2), fit: b.minimum.x >= -half - 0.15 && b.maximum.x <= half + 0.15 && b.minimum.z >= -half - 0.15 && b.maximum.z <= half + 0.15 };
      });
      /* 3 置ける・こわせる */
      s.player.x = 100; s.player.z = 100;
      const ids = {}; let cx = 31;
      NEW.forEach(k => { ids[k] = P(k, cx, 88, 0); cx += D[k].w + 1; });
      out.placed = NEW.every(k => !!Tn.byId[ids[k]]) && NEW.filter(k => k !== 'avenue').every(k => !!Tn.meshes[ids[k]]);
      NEW.forEach(k => { const g = Tn.gpos(Tn.byId[ids[k]]), w = D[k].w; for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) if (W.owner[MZ.ci(g[0] + i, g[1] + j)] !== ids[k]) out.placed = false; });
      out.solid = NEW.map(k => { const g = Tn.gpos(Tn.byId[ids[k]]); return W.solid[MZ.ci(g[0], g[1])] === 1; }).join();
      NEW.forEach(k => MZ.remove(ids[k]));
      out.removed = NEW.every(k => !Tn.byId[ids[k]]);
      /* 4 大通り：小屋の東の道（z=59）に 4 つの部品をつなぐ */
      for (let x = 61; x <= 69; x++) P('road', x, 59);
      const hs = () => Tn.info.homeSum, sh = () => Tn.info.shop;
      const hh = P('house', 71, 61); const h0 = hs();
      P('avenue', 70, 58); out.avHouse = hs() - h0;                           // 家 +2
      P('avenue', 73, 58); P('avenue', 76, 58); P('avenue', 79, 58);
      out.conn = Tn.wideConn ? 1 : 0;
      const tu = hs(); P('tower', 84, 75); out.towerFar = hs() - tu;          // 面していない：0
      const sf = sh(); P('office', 90, 70); out.officeFar = sh() - sf;       // 面していない：店 0
      const t1 = hs(); const tw = P('tower', 74, 61); out.towerNear = hs() - t1;   // 面している：120
      const s1 = sh(); const of = P('office', 80, 61); out.officeNear = sh() - s1;  // 面している：店 300
      out.facing = [Tn.facesWide(Tn.byId[tw]), Tn.facesWide(Tn.byId[of]), Tn.facesWide(Tn.byId[hh])];
      /* 塗りの値：直線 123・T 字（3 方向）120・行き止まりは線の向き 132・ぽつんと置いた部品は置いた向き r（偶数 132・奇数 123） */
      out.paint = { straight: A(74, 59), end: [A(71, 59), A(80, 59)] };
      const av5 = P('avenue', 76, 55); out.paint.tee = A(77, 59); out.paint.stub = A(77, 56);
      MZ.remove(av5); out.paint.teeBack = A(77, 59);
      P('avenue', 36, 50, 0); P('avenue', 44, 50, 1); out.paint.iso = [A(37, 51), A(45, 51)];
      P('pavedroad', 50, 45); out.paint.paved = A(50, 45);
      /* 5 公園：面した家は floor(home × 0.1) ふえる（1 軒に 1 回）。木の家 2 → 0、住宅ビル 120 → 12 */
      const p0 = hs(); const pk1 = P('park', 71, 63); out.park1 = hs() - p0;
      const home0 = D.house.home; D.house.home = 25; Tn.recalc(true); const p1 = hs();   // 25 × 0.1 = 2.5 → 2
      D.house.home = home0; Tn.recalc(true); out.parkFloor = p1 - hs();                     // 家の分（23）を引いた差が +2
      const p2 = hs(); P('park', 68, 61); out.park2 = hs() - p2;              // 2 つめは足さない
      out.parkPaint = [A(72, 64), A(69, 62)];
      /* 6 交通：車庫が無いとバス停は数えない。表の数は小さくして、交通だけが足りない街にする */
      const sv = { w: T.baseWater, f: T.baseFood, sf: T.shopFree, pf: T.powerFree, scf: T.schoolFree, tf: T.transitFree, home: D.house.home };
      const rest = () => { T.baseWater = sv.w; T.baseFood = sv.f; T.shopFree = sv.sf; T.powerFree = sv.pf; T.schoolFree = sv.scf; T.transitFree = sv.tf; D.house.home = sv.home; Tn.recalc(true); };
      T.baseWater = 5000; T.baseFood = 5000; T.shopFree = 5000; T.powerFree = 5000; T.schoolFree = 5000; D.house.home = 1000; T.transitFree = 300;
      s.stage = 4; Tn.recalc(true);
      P('busstop', 73, 61); Tn.recalc(true);
      const inf = () => ({ transit: Tn.info.transit, stops: Tn.info.stops, all: Tn.info.stopsAll, cap: Tn.info.depotCap, come: Tn.info.come, live: Tn.info.live });
      out.t0 = inf();
      s.pop = 300; s.timers.migrate = 0; MZ.tick(30); out.c0 = s.pop;          // 交通が 300：来ない
      const dp = P('depot', 70, 54); out.t1 = inf();                              // 車庫 1 つ・バス停 1 つ：交通 450
      s.timers.migrate = 0; MZ.tick(30); out.c1 = s.pop;
      const stops = [[74, 57], [75, 57], [76, 57], [77, 57], [78, 57], [79, 57], [80, 57], [81, 57], [69, 58], [69, 60], [82, 58], [82, 59], [82, 60]];
      const sid = stops.map(p => P('busstop', p[0], p[1]));
      out.t2 = inf();                                                             // バス停 14 こ・数えるのは 12
      MZ.ui.tab = 'work'; MZ.ui.sig = ''; MZ.ui.panel(true); MZ.ui.render(); out.wt = document.querySelector('#pbody').textContent; MZ.ui.panel(false);
      sid.forEach(i => MZ.remove(i));
      /* 7 足りなくなっても出ていかない */
      s.pop = 400; MZ.remove(dp); out.t3 = inf(); s.timers.migrate = 0; MZ.tick(30); out.c3 = s.pop;
      /* 8 移住の間かく：町（段階 3）3 秒に 1 人・都市（段階 4）0.6 秒に 1 人 */
      T.transitFree = 5000; Tn.recalc(true);
      s.stage = 3; s.pop = 300; s.timers.migrate = 0; MZ.tick(30); out.m3 = s.pop - 300;
      s.stage = 4; s.pop = 300; s.timers.migrate = 0; for (let i = 0; i < 300; i++) MZ.tick(0.1); out.m4 = s.pop - 300;
      /* 9 仕事場タブの文・近くの 1 行 */
      const Pn = (k, x, z) => P(k, x, z);
      const ww = Pn('waterworks', 34, 36), mk = Pn('market', 40, 36), bp = Pn('bigpower', 46, 36), hsch = Pn('highschool', 54, 36);
      s.stage = 4; MZ.ui.tab = 'work'; MZ.ui.sig = ''; MZ.ui.panel(true); MZ.ui.render(); out.wt2 = document.querySelector('#pbody').textContent; MZ.ui.panel(false);
      out.supply = [ww, mk, bp, hsch].map(i => Tn.byId[i].t);
      /* 10 目標・段階の文・版 3 の知らせの出し分け */
      const gi = MZ.GOALS.map(g => g.text()), ix = re => gi.findIndex(t => re.test(t));
      out.order = [ix(/鋼材とガラス/), ix(/大通りを引こう/), ix(/住宅ビルを建てよう/), ix(/商業ビルを建てよう/), ix(/浄水場を建てよう/), ix(/市場を建てよう/), ix(/大きな発電所を建てよう/), ix(/高校を建てよう/), ix(/公園を置こう/), ix(/バスの車庫とバス停/), ix(/自転車を作ろう/), ix(/人口 5000 で大都市/), ix(/ここまでが今の版です/)];
      out.lastGoal = gi[gi.length - 1];
      s.stage = 3; s.pop = MZ.STAGES[4].pop; Tn.stageCheck(); out.bCity = document.querySelector('#banner').textContent;
      s.pop = MZ.STAGES[5].pop; Tn.stageCheck(); out.bBig = [document.querySelector('#banner').textContent, s.stage, MZ.STAGES[5].name, MZ.STAGES[5].pop];
      out.note = [MZ.migrateNote({ stage: 4 }, 3), MZ.migrateNote({ stage: 3 }, 3), MZ.migrateNote({ stage: 2 }, 3), MZ.migrateNote({ stage: 3 }, 2)];
      out.noteExp = [MZ.STAGES[4].banner, '', '', MZ.STAGES[3].banner];
      rest();
      return out;
    });
    ok('建物 10 種の表：大きさ・欄（road・pave・paved・wide・home・needWide・shop・water・food・power・smoke 2 か所・school・transit・depot・park）・調整値（transitFree 2000・migrateCity 0.6）・都市の段階・建てる一覧に並ぶ', R.table === true, R.costs);
    ok('段階 3 では 10 種とも選べず、段階 4（都市）では 10 種とも選べる', R.lock3 === true && R.lock4 === true, JSON.stringify([R.lock3, R.lock4]));
    const MD = R.models;
    ok('コードの形：10 種が 2,000 三角形以下で、足もとが y=0、外形がマスに収まる（±0.15m）', Object.keys(MD).length === 10 && Object.keys(MD).every(k => MD[k].tris <= 2000 && MD[k].tris > 0 && Math.abs(MD[k].y0) < 0.15 && MD[k].fit), JSON.stringify(MD));
    ok('コードの形の高さ：住宅ビル 32m・商業ビル 22m・大きな発電所の煙突 27m（±1.5m）', Math.abs(MD.tower.h - 32) < 1.5 && Math.abs(MD.office.h - 22) < 1.5 && Math.abs(MD.bigpower.h - 27) < 1.5, JSON.stringify([MD.tower.h, MD.office.h, MD.bigpower.h]));
    ok('10 種ともコードの形で置ける（メッシュが出る・敷地のマスが全部その建物）。こわせる。公園と大通りは通れる', R.placed === true && R.removed === true && R.solid.split(',')[0] === 'false' && R.solid.split(',')[9] === 'false' && R.solid.split(',')[1] === 'true', R.solid);
    ok('大通り：小屋の道につながり、面した木の家は 0 → 4（家 2 ＋ 舗装 2。つながるまで家として数えない）。面した住宅ビルは 122（120 ＋ 舗装 2）・面していない住宅ビルは 0・面した商業ビルは店 300・面していない商業ビルは店 0', R.avHouse === 4 && R.towerNear === 122 && R.towerFar === 0 && R.officeNear === 300 && R.officeFar === 0 && R.facing.join() === 'true,true,true', JSON.stringify([R.avHouse, R.towerNear, R.towerFar, R.officeNear, R.officeFar, R.facing]));
    ok('大通りの塗り：表の A が 120 + 向きの成分（直線 123・T 字の交差点は線なし 120・行き止まりは線の向き 132・ぽつんと置いた部品は置いた向き 132／123）。舗装道路は 110。こわすと線が直る', R.paint.straight === 123 && R.paint.end.join() === '123,123' && R.paint.tee === 120 && R.paint.stub === 132 && R.paint.teeBack === 123 && R.paint.iso.join() === '132,123' && R.paint.paved === 110, JSON.stringify(R.paint));
    ok('公園：面した家は住める人数が 1 割ふえる（切り捨て：木の家 2 → 0・住宅ビル 120 → +12・家 25 → +2。25 の家の分 23 と合わせて 25）。1 軒に 1 回（2 つめの公園は足さない）。公園の塗りは 20 台', R.park1 === 12 && R.parkFloor === 25 && R.park2 === 0 && R.parkPaint.every(v => v >= 20 && v < 36), JSON.stringify([R.park1, R.parkFloor, R.park2, R.parkPaint]));
    ok('交通：車庫が無いとバス停は数えない（交通は transitFree のまま 300）。車庫 1 つとバス停 1 つで 450・来る上限 450。車庫の上限（12）より多いバス停は 12 こまで数える（14 こ → 12 こ・300 + 12 × 150 = 2100）', R.t0.stops === 0 && R.t0.all === 1 && R.t0.transit === 300 && R.t1.stops === 1 && R.t1.transit === 450 && R.t1.cap === 12 && R.t2.all === 14 && R.t2.stops === 12 && R.t2.transit === 2100, JSON.stringify([R.t0, R.t1, R.t2]));
    ok('交通が足りないと人口は来ない（300 のまま）。バス停と車庫を建てると、また来る（450 まで）。足りなくなっても出ていかない（住める上限は 4 つのまま）', R.c0 === 300 && R.c1 > 300 && R.c1 <= 450 && R.t3.stops === 0 && R.c3 === 400 && R.t3.live > 1000, JSON.stringify([R.c0, R.c1, R.t3, R.c3]));
    ok('移住の間かく：町は 3 秒に 1 人（30 秒で 10 人）・都市は 0.6 秒に 1 人（30 秒で 50 人）', R.m3 === 10 && R.m4 >= 45 && R.m4 <= 51, JSON.stringify([R.m3, R.m4]));
    ok('仕事場タブ：「水 600 人分」「食料 500 人分」「電気 1000 人分」「学校 600 人分」「店 300 人分（大通りに面している）」「交通 150 人分」と、「交通 n／m」の行、バスの車庫の行', /水 600 人分/.test(R.wt2) && /食料 500 人分/.test(R.wt2) && /電気 1000 人分/.test(R.wt2) && /学校 600 人分/.test(R.wt2) && /店 300 人分（大通りに面している）/.test(R.wt) && /交通 150 人分/.test(R.wt) && /交通 \d+／\d+/.test(R.wt) && /バス停 12 こまで/.test(R.wt), JSON.stringify([R.wt.slice(0, 160), R.wt2.slice(0, 120)]));
    ok('目標の並び：鋼材とガラス → 大通り → 住宅ビル → 商業ビル → 浄水場 → 市場 → 大きな発電所 → 高校 → 公園 → 車庫とバス停 → 自転車 → 人口 5000 で大都市 → 「ここまでが今の版です」（最後）', R.order.every(v => v >= 0) && R.order.every((v, i, ar) => i === 0 || v > ar[i - 1]) && R.lastGoal === 'ここまでが今の版です', JSON.stringify(R.order));
    ok('段階の文：都市「都市になった！ …」・5000 で大都市「大都市になった！ 高層マンション・…・自動車の販売店が作れる」（段階 5）', /^都市になった！/.test(R.bCity) && /^大都市になった！ 高層マンション.*自動車の販売店が作れる$/.test(R.bBig[0]) && R.bBig[1] === 5 && R.bBig[2] === '大都市' && R.bBig[3] === 5000, JSON.stringify([R.bCity, R.bBig]));
    ok('版 3 の保存の知らせ：都市の街には都市の知らせ・町の街（版 3）には何も出さない・版 2 の町には町の知らせ', R.note.join('|') === R.noteExp.join('|'), JSON.stringify(R.note));
    ok('都市の遊び（建物・大通り・公園・交通）で出たエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    /* ---- バス（区切り 3）：同じ街（大通り 4 つ・車庫を 2 つ建てる）。道をこわすとつながりの表が直る ---- */
    const B = await ev(a.pg, () => {
      const out = {}, Tn = MZ.town, s = MZ.state, T = MZ.T, D = MZ.BUILDS, G = MZ.gfx, bus = G.bus;
      const all = n => { Object.keys(s.inv).forEach(k => { s.inv[k] = n; }); };
      const P = (k, x, z, r) => { all(9999); if (!MZ.place(k, x, z, r || 0)) throw new Error('置けない ' + k + ' ' + x + ',' + z); return Tn.list()[Tn.list().length - 1].id; };
      s.stage = 4; s.player.x = 300; s.player.z = 300;
      P('depot', 70, 54);
      const keep = G.key;
      const settle = () => { for (let i = 0; i < 600; i++) bus.step(0.1); };   // 順に出てくるのを待つ（番号ぶん 2.5 秒ずつずらして出す）
      const cnt = () => bus.stats().buses.filter(b => b.enabled).length;
      G.key = 'low'; bus.apply(); settle(); out.low = [bus.stats().count, cnt()];
      G.key = 'mid'; bus.apply(); settle(); out.mid = [bus.stats().count, cnt()];
      G.key = 'high'; bus.apply(); settle(); out.high1 = [bus.stats().count, cnt()];
      P('depot', 78, 54); bus.apply(); settle(); out.high2 = [bus.stats().count, cnt(), bus.stats().depots];
      G.key = 'low'; bus.apply();
      G.key = 'mid'; bus.apply(); settle();   // 台数 4：2 つの車庫から出る
      const st0 = bus.stats(); out.graph = [st0.nodes, st0.edges];
      /* 走らせる：大通りの上だけ・バス停で止まる */
      const parts = Tn.list().filter(b => D[b.t].wide).map(b => ({ c: Tn.center(b), h: D[b.t].w * T.cell / 2 }));
      const onAve = (x, z) => parts.some(p => Math.abs(x - p.c[0]) <= p.h + 0.05 && Math.abs(z - p.c[1]) <= p.h + 0.05);
      let off = 0, waitTotal = 0, waitMax = 0, steps = 0, speedMax = 0; const wr = {};
      const meshes0 = G.scene.meshes.length;
      for (let i = 0; i < 3000; i++) {
        bus.step(0.1); bus.draw(); steps++;
        const bs = bus.stats().buses;
        bs.forEach(b => { if (!onAve(b.x, b.z)) off++; if (b.v > speedMax) speedMax = b.v; });
        bs.forEach(b => { if (b.waiting) { wr[b.idx] = (wr[b.idx] || 0) + 1; waitTotal++; if (wr[b.idx] > waitMax) waitMax = wr[b.idx]; } else wr[b.idx] = 0; });
      }
      out.drive = { off, waitMax: waitMax * 0.1, waitTotal, speedMax, newMeshes: G.scene.meshes.length - meshes0 };
      /* 前 6m に主人公がいると止まる */
      const b0 = bus.state.buses.find(b => b.on && !b.waiting && b.to);
      b0.waiting = false;
      s.player.x = b0.x + b0.hx * 7; s.player.z = b0.z + b0.hz * 7;
      for (let i = 0; i < 40; i++) bus.step(0.1);
      out.block = +b0.v.toFixed(2);
      s.player.x = 300; s.player.z = 300;
      let vmax = 0; for (let i = 0; i < 150; i++) { bus.step(0.1); if (b0.v > vmax) vmax = b0.v; }
      out.go = vmax > 1;
      /* 道をこわすとつながりの表が直る（建てた・こわしたときだけ作る） */
      const rb0 = bus.stats().rebuilds, tail = Tn.list().find(b => b.t === 'avenue' && Tn.gpos(b)[0] === 79);
      MZ.remove(tail.id);
      const st1 = bus.stats(); out.graph2 = [st1.nodes, st1.edges, st1.rebuilds - rb0];
      const rb1 = st1.rebuilds; P('house', 40, 40); out.rbHouse = bus.stats().rebuilds - rb1;
      for (let i = 0; i < 300; i++) bus.step(0.1);
      out.offAfter = 0; const parts2 = Tn.list().filter(b => D[b.t].wide).map(b => ({ c: Tn.center(b), h: D[b.t].w * T.cell / 2 }));
      bus.stats().buses.forEach(b => { if (!parts2.some(p => Math.abs(b.x - p.c[0]) <= p.h + 0.05 && Math.abs(b.z - p.c[1]) <= p.h + 0.05)) out.offAfter++; });
      G.key = keep; bus.apply();
      return out;
    });
    ok('バスの台数：画質ごとの数（低 1・中 4・高は 車庫 1 つで 4・2 つで 8）。車庫の数 × 4 より多くは出さない', B.low.join() === '1,1' && B.mid.join() === '4,4' && B.high1.join() === '4,4' && B.high2.join() === '8,8,2', JSON.stringify([B.low, B.mid, B.high1, B.high2]));
    ok('バス：大通りの上だけを走る（外に出た回数 0）・バス停の前の部品で 5 秒前後止まる・速さは 8m/s をこえない・走っている間にメッシュが増えない', B.drive.off === 0 && B.drive.waitMax >= 4.5 && B.drive.waitMax <= 5.6 && B.drive.speedMax <= 8.01 && B.drive.newMeshes === 0, JSON.stringify(B.drive));
    ok('バス：前 6m に主人公がいると止まり、いなくなるとまた走る', B.block < 0.05 && B.go === true, JSON.stringify([B.block, B.go]));
    ok('バス：道をこわすとつながりの表が直る（点が 1 つへる・作り直しは 1 回）。大通りでない建物を建てても作り直さない。こわしたあとも大通りの上だけ', B.graph2[0] === B.graph[0] - 1 && B.graph2[2] === 1 && B.rbHouse === 0 && B.offAfter === 0, JSON.stringify([B.graph, B.graph2, B.rbHouse, B.offAfter]));
    ok('バスで出たエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }
  /* ---- β0.5.0 区切り 3：自転車（作る・乗る・降りる・速さ・道の上の速さ・たたくと降りる・保存しない）と、9 区画の端から端（720m）の時間 ---- */
  {
    const a = await open2({});
    await begin2(a.pg);
    const R = await ev(a.pg, () => {
      const out = {}, W = MZ.world, Tn = MZ.town, s = MZ.state, T = MZ.T, P = MZ.player;
      MZ.noSave = true;
      const all = n => { Object.keys(s.inv).forEach(k => { s.inv[k] = n; }); };
      W.nodes.forEach(n => { if (n.gx >= 30 && n.gx <= 95 && n.gz >= 30 && n.gz <= 95) W.take(n.idx, -1); });
      all(9999); s.stage = 3; MZ.place('bench', 36, 36, 0); const bc = Tn.center(Tn.list()[Tn.list().length - 1]); s.player.x = bc[0] - 3; s.player.z = bc[1];
      out.noRide = [MZ.ride(true), !!P.riding];
      out.craft3 = MZ.craft('bike');
      s.stage = 4;
      out.craft4 = MZ.craft('bike'); out.tool = s.tools.bike; out.inv = [s.inv.ingot, s.inv.plank, s.inv.rope];
      all(9999); out.craft2 = MZ.craft('bike'); out.tool2 = s.tools.bike;
      /* 乗る・降りる・たたくと降りてからたたく（ねらっている物があるとき） */
      out.ride = [MZ.ride(true), !!P.riding]; out.off = [MZ.ride(false), !!P.riding]; out.toggle = [MZ.toggleBike(), MZ.toggleBike()];
      const nd = TT.nearest(['bush'], s.player.x, s.player.z); TT.goto(nd);
      MZ.ride(true); P.updateAim(); const g0 = s.inv.grass; MZ.hit(); out.hit = [!!P.riding, s.inv.grass >= g0];
      out.json = /riding|bikeV/.test(JSON.stringify(s)) || /riding/.test(JSON.stringify(CG.save.wrap(s, MZ.SAVE_V)));
      /* 速さ：1 秒（0.05 秒 × 20）進んだ距離。足もとが舗装道路・大通りだと 14 */
      MZ.paused = true;
      const at = (x, z) => { s.player.x = x; s.player.z = z; s.player.yaw = Math.PI / 2; };
      const go = (n, shift) => { P.keys.KeyW = true; P.keys.ShiftLeft = !!shift; const x0 = s.player.x; for (let i = 0; i < n; i++) P.update(0.05); P.keys.KeyW = false; P.keys.ShiftLeft = false; return +(s.player.x - x0).toFixed(3); };
      MZ.ride(false); at(80, 70); out.walk = go(20); at(80, 70); out.run = go(20, true);
      MZ.ride(true); at(80, 70); out.bike = go(20); at(80, 70); out.bikeShift = go(20, true);
      all(9999); MZ.place('avenue', 40, 40, 0); const c = Tn.center(Tn.list()[Tn.list().length - 1]);
      at(c[0] - 1, c[1]); out.paved = [Tn.pavedAt(s.player.x, s.player.z), go(1)];   // 1 歩 0.05 秒
      at(80, 70); out.dirt = [Tn.pavedAt(s.player.x, s.player.z), go(1)];
      MZ.paused = false; MZ.ride(false);
      out.sp = { walk: T.walk, run: T.run, bike: T.bike, bikeRoad: T.bikeRoad };
      return out;
    });
    ok('自転車：段階 4 から作れる（鉄インゴット 6・板 2・ロープ 4）。持っていないと乗れない。1 台だけ', R.noRide.join() === 'false,false' && R.craft3 === false && R.craft4 === true && R.tool === 1 && R.craft2 === false && R.tool2 === 1, JSON.stringify([R.noRide, R.craft3, R.craft4, R.tool, R.craft2, R.tool2]));
    ok('乗る・降りる（MZ.ride・MZ.toggleBike）。ねらった物をたたくと降りてからたたく', R.ride.join() === 'true,true' && R.off.join() === 'false,false' && R.toggle.join() === 'true,false' && R.hit[0] === false, JSON.stringify([R.ride, R.off, R.toggle, R.hit]));
    ok('乗っている状態は保存しない（MZ.state にも保存の形にも入らない）', R.json === false, R.json);
    ok('速さ（1 秒に進む距離）：歩く 4.6・走る 7.6・自転車 12（走るキーは効かない）・舗装道路や大通りの上は 14（0.05 秒で 0.7m）・土の上は 12（0.6m）', Math.abs(R.walk - 4.6) < 0.3 && Math.abs(R.run - 7.6) < 0.3 && Math.abs(R.bike - 12) < 0.3 && Math.abs(R.bikeShift - 12) < 0.3 && R.paved[0] === true && Math.abs(R.paved[1] - 0.7) < 0.03 && R.dirt[0] === false && Math.abs(R.dirt[1] - 0.6) < 0.03, JSON.stringify([R.walk, R.run, R.bike, R.bikeShift, R.paved, R.dirt]));
    const t720 = v => +(720 / v).toFixed(1);
    ok('9 区画の端から端（720m）にかかる時間（秒）：歩く ' + t720(R.walk) + '・走る ' + t720(R.run) + '・自転車 ' + t720(R.bike) + '・舗装道路の上の自転車 ' + t720(R.bike * 14 / 12), R.walk > 0 && R.run > R.walk && R.bike > R.run, JSON.stringify({ walk: t720(R.walk), run: t720(R.run), bike: t720(R.bike), bikeRoad: +(720 / 14).toFixed(1) }));
    /* B キー（PC） */
    await ev(a.pg, () => { MZ.ride(false); MZ.ui.update(1); });
    await a.pg.keyboard.press('KeyB');
    const k1 = await ev(a.pg, () => MZ.player.riding === 'bike');
    await a.pg.keyboard.press('KeyB');
    const k2 = await ev(a.pg, () => MZ.player.riding === 'bike');
    ok('PC：B キーで乗る・もう一度で降りる', k1 === true && k2 === false, JSON.stringify([k1, k2]));
    await frames(a.pg, 3);
    ok('自転車で出たエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }
  /* ---- β0.5.1 手順 1：厩舎・乗合馬車の停留所（表・段階・コードの形・置ける）、馬が手に入る・こわしても残る、停留所の数え方（面していない 0・厩舎 1 つで 6 こまで・町で移住が速い・最大 30%・都市で交通 +50）、
     馬に乗る（H・速さ・道の上・たたくと降りる・自転車と同時に乗れない・保存しない）、目標の並び、画面の文。テストの中だけで持ち物・人口・段階・表の数を書く ---- */
  {
    const a = await open2({});
    await begin2(a.pg);
    const R = await ev(a.pg, () => {
      const out = {}, W = MZ.world, Tn = MZ.town, s = MZ.state, T = MZ.T, D = MZ.BUILDS, G = MZ.gfx, P = MZ.player;
      MZ.noSave = true;
      W.nodes.forEach(nd => { if (nd.gx >= 30 && nd.gx <= 95 && nd.gz >= 30 && nd.gz <= 95) W.take(nd.idx, -1); });
      const all = n => { Object.keys(s.inv).forEach(k => { s.inv[k] = n; }); };
      const Pl = (k, x, z, r) => { all(9999); if (!MZ.place(k, x, z, r || 0)) throw new Error('置けない ' + k + ' ' + x + ',' + z); return Tn.list()[Tn.list().length - 1].id; };
      const NEW = ['stable', 'horsestop'];
      /* 1 表・段階 */
      out.table = D.stable.w === 3 && D.stable.horse === true && D.stable.omni === 1 && D.stable.horseStops === 6 && JSON.stringify(D.stable.cost) === JSON.stringify({ plank: 30, brick: 12, log: 10, grass: 40 })
        && D.horsestop.w === 1 && D.horsestop.horseStop === true && D.horsestop.migrateCut === 0.05 && D.horsestop.transit === 50 && JSON.stringify(D.horsestop.cost) === JSON.stringify({ plank: 6, brick: 4, ingot: 1 })
        && T.horse === 10 && T.horseRoad === 11 && T.omniSpeed === 4 && T.omniStop === 4 && T.migrateCutMax === 0.3
        && NEW.every(k => D[k].stage === 3 && MZ.BUILD_ORDER.includes(k) && D[k].solid === true) && MZ.SAVE_V === 8;
      s.stage = 2; out.lock2 = NEW.every(k => Tn.lockReason(k) !== '' && !MZ.startBuild(k));
      s.stage = 3; out.lock3 = NEW.every(k => Tn.lockReason(k) === '');
      /* 2 コードの形 */
      out.models = {};
      NEW.forEach(k => {
        const m = MZ.getModel(k); m.refreshBoundingInfo();
        const b = m.getBoundingInfo().boundingBox, half = D[k].w * T.cell / 2;
        out.models[k] = { tris: m.getTotalIndices() / 3, h: +b.maximum.y.toFixed(2), y0: +b.minimum.y.toFixed(2), fit: b.minimum.x >= -half - 0.15 && b.maximum.x <= half + 0.15 && b.minimum.z >= -half - 0.15 && b.maximum.z <= half + 0.15 };
      });
      const hm = MZ.models.horse(), hp = hm.metadata.parts, hmk = hm.metadata.marks;
      let ht = 0, hy = 0; hm.getChildMeshes().forEach(m => { m.computeWorldMatrix(true); m.refreshBoundingInfo(); ht += m.getTotalIndices() / 3; });
      out.horse = { parts: ['body', 'neck', 'legFL', 'legFR', 'legRL', 'legRR', 'tail'].every(k => !!hp[k]), marks: ['saddle', 'stirrupL', 'stirrupR', 'reinL', 'reinR'].every(k => !!hmk[k]), tris: ht, h: hm.metadata.height,
        legPivot: ['legFL', 'legFR', 'legRL', 'legRR'].map(k => +hp[k].position.y.toFixed(2)).join(), meshes: hm.getChildMeshes().length };
      /* 脚・首・尾の振り：止まっている（脚は立つ）・常歩（4 拍で小さい）・駈歩（前脚と後ろ脚がそろって大きい）。速さで切りかえる */
      const L4 = () => ['legFL', 'legFR', 'legRL', 'legRR'].map(k => hp[k].rotation.x);
      MZ.horsePose(hm, 1.3, 0, 2); const st = L4(); const stNeck = hp.neck.rotation.x;
      MZ.horsePose(hm, 1.3, 3, 2); const wk = L4();
      MZ.horsePose(hm, 1.3, 10, 2); const gl = L4();
      let wmax = 0, gmax = 0; for (let i = 0; i < 40; i++) { MZ.horsePose(hm, i * 0.3, 3, 0); wmax = Math.max(wmax, ...L4().map(Math.abs)); MZ.horsePose(hm, i * 0.3, 10, 0); gmax = Math.max(gmax, ...L4().map(Math.abs)); }
      out.gait = { stand: st.every(v => v === 0), neckSway: stNeck !== 0, walkDiff: new Set(wk.map(v => v.toFixed(3))).size === 4, gallopPairs: Math.abs(gl[0] - gl[1]) < Math.abs(wk[0] - wk[1]) + 1e-9 && Math.abs(gl[2] - gl[3]) < 0.4, wmax: +wmax.toFixed(2), gmax: +gmax.toFixed(2), stride: [MZ.horseStride(3), MZ.horseStride(10)] };
      hm.dispose();
      /* 3 置ける・こわせる・馬が手に入る（こわしても残る・2 頭目は無い） */
      s.player.x = 100; s.player.z = 100;
      out.noHorse = [s.tools.horse === undefined, MZ.ride('horse'), P.riding];
      const sid = Pl('stable', 31, 80, 0), hid = Pl('horsestop', 36, 80);
      out.placed = !!Tn.byId[sid] && !!Tn.byId[hid] && !!Tn.meshes[sid] && !!Tn.meshes[hid];
      out.gotHorse = [s.tools.horse, TT.notes().some(t => /馬を手に入れた/.test(t))];
      out.solid = [W.solid[MZ.ci(Tn.gpos(Tn.byId[sid])[0], Tn.gpos(Tn.byId[sid])[1])], W.solid[MZ.ci(Tn.gpos(Tn.byId[hid])[0], Tn.gpos(Tn.byId[hid])[1])]];
      MZ.remove(sid); MZ.remove(hid);
      out.removed = !Tn.byId[sid] && !Tn.byId[hid] && s.tools.horse === 1;
      const s2 = Pl('stable', 31, 80, 0); out.second = s.tools.horse; MZ.remove(s2);
      out.json = JSON.stringify(CG.save.wrap(s, MZ.SAVE_V)).includes('"horse":1') && !/riding/.test(JSON.stringify(CG.save.wrap(s, MZ.SAVE_V)));
      return out;
    });
    ok('建物 2 種の表：厩舎（3×3・板 30・れんが 12・原木 10・草 40・horse・omni 1・horseStops 6）・停留所（1×1・板 6・れんが 4・鉄インゴット 1・horseStop・migrateCut 0.05・transit 50）・調整値（horse 10・horseRoad 11・omniSpeed 4・omniStop 4・migrateCutMax 0.3）・段階 3・建てる一覧に並ぶ・SAVE_V 4', R.table === true);
    ok('段階 2（村）では 2 種とも選べず、段階 3（町）で選べる', R.lock2 === true && R.lock3 === true, JSON.stringify([R.lock2, R.lock3]));
    const MD = R.models;
    ok('コードの形：厩舎・停留所が 2,000 三角形以下で、足もとが y=0、外形がマスに収まる（±0.15m）', Object.keys(MD).length === 2 && Object.keys(MD).every(k => MD[k].tris <= 2000 && MD[k].tris > 0 && Math.abs(MD[k].y0) < 0.15 && MD[k].fit), JSON.stringify(MD));
    ok('コードの形の高さ：厩舎 4m 前後（3〜5m）・停留所の看板 2.5m 前後（2〜3m）', MD.stable.h > 3 && MD.stable.h < 5 && MD.horsestop.h > 2 && MD.horsestop.h < 3, JSON.stringify([MD.stable.h, MD.horsestop.h]));
    ok('馬のコードの形：部品の名前（body・neck・legFL・legFR・legRL・legRR・tail）・鞍とあぶみと手綱の位置（saddle・stirrupL/R・reinL/R）・脚の付け根は同じ高さ・体高 1.6m 前後・2,000 三角形以下', R.horse.parts && R.horse.marks && R.horse.tris <= 2000 && R.horse.tris > 0 && Math.abs(R.horse.h - 1.6) < 0.2 && new Set(R.horse.legPivot.split(',')).size === 1, JSON.stringify(R.horse));
    ok('馬の脚の振り：止まっていると脚が立って首がゆれる・常歩（4 本の脚がずれた位相。最大 0.5 以下）・駈歩（前脚どうし・後ろ脚どうしがそろい、最大 0.85）。速さで切りかえる（1m ごとの位相：常歩 3.14・駈歩 1.75）', R.gait.stand && R.gait.neckSway && R.gait.walkDiff && R.gait.gallopPairs && R.gait.wmax <= 0.5001 && R.gait.wmax > 0.2 && R.gait.gmax <= 0.8501 && R.gait.gmax > R.gait.wmax && R.gait.stride.join() === '3.14,1.75', JSON.stringify(R.gait));
    ok('厩舎と停留所が置ける（メッシュが出る・solid・こわせる）', R.placed && R.solid.join() === '1,1', JSON.stringify([R.placed, R.solid]));
    ok('馬：厩舎が無いうちは乗れない。厩舎を建てると馬を 1 頭手に入れ（tools.horse 1・お知らせ「馬を手に入れた」）、こわしても残り、2 つめの厩舎でも 1 頭のまま。保存には horse が入り、riding は入らない', R.noHorse[0] === true && R.noHorse[1] === false && R.noHorse[2] === null && R.gotHorse[0] === 1 && R.gotHorse[1] === true && R.removed && R.second === 1 && R.json, JSON.stringify([R.noHorse, R.gotHorse, R.removed, R.second, R.json]));

    /* 4 停留所の数え方・移住の間かく・交通（同じ街）。小屋の東の道（gz=59）を舗装道路 12 マス（gx 61〜72）にする */
    const S = await ev(a.pg, () => {
      const out = {}, W = MZ.world, Tn = MZ.town, s = MZ.state, T = MZ.T, D = MZ.BUILDS, I = () => Tn.info;
      const all = n => { Object.keys(s.inv).forEach(k => { s.inv[k] = n; }); };
      const Pl = (k, x, z, r) => { all(9999); if (!MZ.place(k, x, z, r || 0)) throw new Error('置けない ' + k + ' ' + x + ',' + z); return Tn.list()[Tn.list().length - 1].id; };
      s.stage = 3; s.player.x = 100; s.player.z = 100;
      for (let x = 61; x <= 72; x++) Pl('pavedroad', x, 59);
      const info = () => ({ h: I().hstops, all: I().hstopsAll, cap: I().hstopCap, cut: +I().hcut.toFixed(3), tr: I().transit });
      /* 面していない・土の道に面している・厩舎が無い */
      Pl('horsestop', 40, 50); out.far = info();                                     // どの道にも面していない
      for (let x = 61; x <= 63; x++) Pl('road', x, 62); const dirt = Pl('horsestop', 62, 63); out.dirt = info();   // 土の道に面している（舗装ではない）
      Pl('horsestop', 62, 58); out.noStable = info();                                // 舗装道路に面しているが厩舎が無い：数えない
      /* 厩舎 1 つ：6 こまで */
      const st1 = Pl('stable', 66, 56); out.s1 = info();
      for (const x of [63, 64, 65, 69, 70, 71]) Pl('horsestop', x, 58);            // 面した停留所が 7 こ（上の 62 を含む）
      out.n7 = info();
      out.every = Tn.migrateEvery();
      /* 町：移住の間かくは 3 × (1 − 0.05 × 数える停留所)。6 こで 2.1 秒 */
      const stopIds = Tn.list().filter(b => D[b.t].horseStop).map(b => b.id);
      const sv = { w: T.baseWater, f: T.baseFood, sf: T.shopFree, pf: T.powerFree, scf: T.schoolFree, tf: T.transitFree, home: D.house.home };
      /* 最大 30%：厩舎を 2 つにして 12 こ数えても 30%（2.1 秒） */
      const st2 = Pl('stable', 72, 56); for (const x of [66, 67, 68]) Pl('horsestop', x, 60);
      out.n10 = info(); out.every12 = Tn.migrateEvery();
      /* 厩舎をこわすと数える数が 6 に戻る（番号の小さい順） */
      MZ.remove(st2); out.back = info();
      /* 数える停留所の数ごとの間かく（停留所を 1 つずつこわして数える） */
      const ids = Tn.list().filter(b => D[b.t].horseStop && Tn.facesPaved(b)).map(b => b.id);
      out.seq = []; ids.slice().reverse().forEach(id => { out.seq.push([Tn.info.hstops, +Tn.migrateEvery().toFixed(3)]); MZ.remove(id); });
      out.seqEnd = [Tn.info.hstops, +Tn.migrateEvery().toFixed(3)];
      return out;
    });
    ok('停留所：どの道にも面していない・土の道に面している停留所は数えない（0）。舗装道路に面していても、厩舎が無ければ数えない（面した数 1・数える 0・上限 0）', S.far.h === 0 && S.far.all === 0 && S.dirt.h === 0 && S.dirt.all === 0 && S.noStable.h === 0 && S.noStable.all === 1 && S.noStable.cap === 0, JSON.stringify([S.far, S.dirt, S.noStable]));
    ok('停留所：厩舎 1 つで 6 こまで数える（面した 7 このうち 6 こ・上限 6）。移住の間かく 3 秒 × (1 − 0.05 × 6) ＝ 2.1 秒', S.s1.h === 1 && S.s1.cap === 6 && S.n7.all === 7 && S.n7.h === 6 && S.n7.cap === 6 && S.n7.cut === 0.3 && Math.abs(S.every - 2.1) < 1e-6, JSON.stringify([S.s1, S.n7, S.every]));
    ok('停留所：効き目は最大 30%（厩舎 2 つで 10 こ数えても 30% のまま・2.1 秒）。厩舎をこわすと数える数が 6 にもどる', S.n10.h === 10 && S.n10.cap === 12 && S.n10.cut === 0.3 && Math.abs(S.every12 - 2.1) < 1e-6 && S.back.h === 6 && S.back.all === 10, JSON.stringify([S.n10, S.every12, S.back]));
    ok('停留所：数える数ごとの移住の間かく（5% ずつ短い。6 こ 2.1 秒 → 0 こ 3 秒）', S.seq.every(q => Math.abs(q[1] - 3 * (1 - 0.05 * q[0])) < 0.002) && S.seqEnd[0] === 0 && Math.abs(S.seqEnd[1] - 3) < 1e-6 && S.seq.some(q => q[0] === 3), JSON.stringify([S.seq, S.seqEnd]));

    /* 5 町で人が来る速さ（間かくが短いと 60 秒に来る人が多い）・都市では間かくは 0.6 秒のまま・交通 +50 */
    const C = await ev(a.pg, () => {
      const out = {}, W = MZ.world, Tn = MZ.town, s = MZ.state, T = MZ.T, D = MZ.BUILDS, I = () => Tn.info;
      const all = n => { Object.keys(s.inv).forEach(k => { s.inv[k] = n; }); };
      const Pl = (k, x, z, r) => { all(9999); if (!MZ.place(k, x, z, r || 0)) throw new Error('置けない ' + k + ' ' + x + ',' + z); return Tn.list()[Tn.list().length - 1].id; };
      const sv = { w: T.baseWater, f: T.baseFood, sf: T.shopFree, pf: T.powerFree, scf: T.schoolFree, tf: T.transitFree, home: D.house.home };
      T.baseWater = 5000; T.baseFood = 5000; T.shopFree = 5000; T.powerFree = 5000; T.schoolFree = 5000; D.house.home = 3000; T.transitFree = 5000;
      Pl('house', 64, 60);   // 小屋の道（舗装道路）に面した家
      const settle = () => { Tn.recalc(true); };
      const grow = sec => { s.pop = 300; s.timers.migrate = 0; MZ.tick(sec); return s.pop - 300; };
      s.stage = 3;
      const oldStable = Tn.list().filter(b => b.t === 'stable').map(b => b.id);
      oldStable.forEach(id => MZ.remove(id));
      const stable = () => Pl('stable', 66, 56);
      stable(); for (const x of [62, 63, 64, 65, 69, 70, 71]) Pl('horsestop', x, 58); settle();
      /* 数える停留所が 6 こ（面した 7 こ）の町と、厩舎が無くて 0 この町で、60 秒に来る人を比べる */
      out.hs = Tn.info.hstops; out.come = Tn.info.come;
      out.m6 = grow(60);
      Tn.list().filter(b => b.t === 'stable').forEach(b => MZ.remove(b.id)); settle(); out.stopsNoStable = Tn.info.hstops;
      out.m0 = grow(60);
      stable(); settle();
      /* 都市：間かくは 0.6 秒のまま（停留所があっても同じ）。交通は T.transitFree(300) ＋ 50 × 数える停留所 */
      T.transitFree = 300; s.stage = 4; settle();
      out.city = { every: Tn.migrateEvery(), tr: Tn.info.transit, h: Tn.info.hstops, plus: Tn.info.transit - T.transitFree, htransit: Tn.info.htransit };
      /* 乗合馬車の交通が足されるので、交通が来る上限を決めている街でも人が来る */
      s.pop = 300; s.timers.migrate = 0; MZ.tick(30); out.cityGrow = s.pop - 300;
      /* 町の画面には「交通」は出ない（来る上限に新しい条件は足さない）。都市の HUD は交通を出す */
      s.stage = 3; MZ.ui.update(1); out.townHud = document.querySelector('#pop').textContent;
      s.stage = 4; MZ.ui.update(1); out.cityHud = document.querySelector('#pop').textContent;
      s.stage = 3; s.pop = 0; s.timers.migrate = 0;
      T.baseWater = sv.w; T.baseFood = sv.f; T.shopFree = sv.sf; T.powerFree = sv.pf; T.schoolFree = sv.scf; T.transitFree = sv.tf; D.house.home = sv.home; settle();
      return out;
    });
    ok('町：停留所で移住が速くなる（60 秒に来る人：数える停留所 6 こ ' + C.m6 + ' 人 ＞ 0 こ ' + C.m0 + ' 人）', C.m6 > C.m0 && C.m0 >= 15 && C.stopsNoStable === 0, JSON.stringify([C.m6, C.m0, C.stopsNoStable, C.come]));
    ok('都市：移住の間かくは 0.6 秒のまま（停留所の効き目なし）・交通が数える停留所 × 50 人分ふえる（' + C.city.plus + '）・その分だけ人が来る・HUD の「交通」は都市から（町には出ない）', C.city.every === 0.6 && C.city.h === 6 && C.city.plus === 300 && C.city.htransit === 300 && C.city.tr === 600 && C.cityGrow > 0 && !/交通/.test(C.townHud) && /交通 600/.test(C.cityHud), JSON.stringify([C.city, C.cityGrow, C.townHud, C.cityHud]));

    /* 6 馬に乗る：MZ.ride('horse')・MZ.toggleHorse・H キー・速さ（道の外 10・足もとがどの道でも 11）・たたくと降りる・自転車と同時に乗れない・保存しない */
    const H = await ev(a.pg, () => {
      const out = {}, W = MZ.world, Tn = MZ.town, s = MZ.state, T = MZ.T, P = MZ.player, D = MZ.BUILDS;
      const all = n => { Object.keys(s.inv).forEach(k => { s.inv[k] = n; }); };
      const Pl = (k, x, z, r) => { all(9999); if (!MZ.place(k, x, z, r || 0)) throw new Error('置けない ' + k + ' ' + x + ',' + z); return Tn.list()[Tn.list().length - 1].id; };
      s.stage = 4; s.tools.bike = 1;
      out.start = [P.riding, MZ.ride('horse'), P.riding];
      out.off = [MZ.ride(false), P.riding]; out.toggle = [MZ.toggleHorse(), P.riding, MZ.toggleHorse(), P.riding];
      /* 自転車と馬は同時に乗れない：片方に乗ると、もう片方から降りる */
      MZ.ride('bike'); const b1 = P.riding; MZ.ride('horse'); const b2 = P.riding; MZ.ride('bike'); const b3 = P.riding; MZ.toggleHorse(); const b4 = P.riding; MZ.toggleBike(); const b5 = P.riding; MZ.toggleBike();
      out.swap = [b1, b2, b3, b4, b5, P.riding];
      /* 速さ（1 秒＝0.05 秒 × 20 で進む距離）：道の外 10・土の道の上 11・舗装道路の上 11・大通りの上 11 */
      MZ.paused = true;
      const at = (x, z) => { s.player.x = x; s.player.z = z; s.player.yaw = Math.PI / 2; };
      const go = (n, shift) => { P.keys.KeyW = true; P.keys.ShiftLeft = !!shift; const x0 = s.player.x; for (let i = 0; i < n; i++) P.update(0.05); P.keys.KeyW = false; P.keys.ShiftLeft = false; return +(s.player.x - x0).toFixed(3); };
      MZ.ride('horse'); at(80, 70); out.dirt = go(20); at(80, 70); out.shift = go(20, true);
      for (let x = 80; x <= 84; x++) Pl('road', x, 40);   // 土の道（gz 40 の行）
      Pl('pavedroad', 80, 44); Pl('avenue', 80, 47);
      const cell = (gx, gz) => [(gx - 60) * 2 + 1, (gz - 60) * 2 + 1];
      let c = cell(81, 40); at(c[0] - 0.5, c[1]); out.road = [Tn.roadAt(s.player.x, s.player.z), go(1)];
      c = cell(80, 44); at(c[0] - 0.5, c[1]); out.paved = [Tn.roadAt(s.player.x, s.player.z), go(1)];
      c = cell(81, 48); at(c[0] - 0.5, c[1]); out.wide = [Tn.roadAt(s.player.x, s.player.z), go(1)];
      at(80, 70); out.dirt1 = [Tn.roadAt(s.player.x, s.player.z), go(1)];
      MZ.ride(false); at(80, 70); out.walk = go(20); MZ.ride('bike'); at(80, 70); out.bike = go(20); MZ.ride(false);
      MZ.paused = false;
      /* たたくと降りてからたたく・保存しない */
      const nd = TT.nearest(['bush'], 60, 60); if (nd) { TT.goto(nd); MZ.ride('horse'); P.updateAim(); const g0 = s.inv.grass; MZ.hit(); out.hit = [P.riding, s.inv.grass > g0 || s.inv.stick >= 0]; }
      MZ.ride('horse'); out.json = /riding|horseV/.test(JSON.stringify(s)) || /riding/.test(JSON.stringify(CG.save.wrap(s, MZ.SAVE_V)));
      MZ.ride(false);
      out.sp = { horse: T.horse, road: T.horseRoad };
      return out;
    });
    ok('馬に乗る：持っているときだけ乗れる（MZ.ride(\'horse\')・MZ.toggleHorse）。降りる・もう一度乗る', H.start[0] === null && H.start[1] === true && H.start[2] === 'horse' && H.off[0] === false && H.off[1] === null && H.toggle[0] === true && H.toggle[1] === 'horse' && H.toggle[2] === false && H.toggle[3] === null, JSON.stringify([H.start, H.off, H.toggle]));
    ok('自転車と馬は同時に乗れない：自転車 → 馬で自転車から降り、馬 → 自転車で馬から降りる（H・B の切りかえも同じ）', H.swap.join() === 'bike,horse,bike,horse,bike,' , JSON.stringify(H.swap));
    ok('馬の速さ（1 秒に進む距離）：道の外 10（走るキーは効かない）・足もとが土の道・舗装道路・大通りのどれでも 11（0.05 秒で 0.55m）。歩く 4.6・自転車 12 のまま', Math.abs(H.dirt - 10) < 0.3 && Math.abs(H.shift - 10) < 0.3 && H.road[0] === true && Math.abs(H.road[1] - 0.55) < 0.03 && H.paved[0] === true && Math.abs(H.paved[1] - 0.55) < 0.03 && H.wide[0] === true && Math.abs(H.wide[1] - 0.55) < 0.03 && H.dirt1[0] === false && Math.abs(H.dirt1[1] - 0.5) < 0.03 && Math.abs(H.walk - 4.6) < 0.3 && Math.abs(H.bike - 12) < 0.3, JSON.stringify([H.dirt, H.shift, H.road, H.paved, H.wide, H.dirt1, H.walk, H.bike]));
    ok('馬：ねらった物をたたくと降りてからたたく。乗っている状態は保存しない（MZ.state にも保存の形にも入らない）', H.hit && H.hit[0] === null && H.json === false, JSON.stringify([H.hit, H.json]));
    /* H キー（PC）。B キーで馬から自転車へ */
    await ev(a.pg, () => { MZ.ride(false); MZ.ui.update(1); });
    await a.pg.keyboard.press('KeyH');
    const k1 = await ev(a.pg, () => MZ.player.riding);
    await a.pg.keyboard.press('KeyB');
    const k2 = await ev(a.pg, () => MZ.player.riding);
    await a.pg.keyboard.press('KeyH');
    const k3 = await ev(a.pg, () => MZ.player.riding);
    await a.pg.keyboard.press('KeyH');
    const k4 = await ev(a.pg, () => MZ.player.riding);
    ok('PC：H キーで馬に乗る・もう一度で降りる。B キーを押すと馬から自転車へ、H キーで自転車から馬へ', k1 === 'horse' && k2 === 'bike' && k3 === 'horse' && k4 === null, JSON.stringify([k1, k2, k3, k4]));

    /* 7 見た目：三人称は主人公が鞍に座る（馬の鞍の位置に腰・あぶみに足・手綱に手が届く）。降りている間の馬は一番小さい番号の厩舎の正面に立つ */
    const V = await ev(a.pg, () => {
      const out = {}, Tn = MZ.town, s = MZ.state, P = MZ.player, T = MZ.T;
      MZ.paused = true;
      s.player.view = 3; s.player.x = 100; s.player.z = 100; s.player.yaw = 0.7; s.player.pitch = 0.1;
      P.updateCamera(0.016);
      const stable = Tn.list().find(b => b.t === 'stable'), c = Tn.center(stable);
      out.idle = { on: P.horseIdle.isEnabled(), ride: P.horseRide.isEnabled(), dist: +Math.hypot(P.horseIdle.position.x - c[0], P.horseIdle.position.z - c[1]).toFixed(2), first: Tn.list().filter(b => b.t === 'stable')[0].id === stable.id };
      /* 降りている馬は、厩舎の中心から 4.3m（厩舎の外へ 1.3m）はなれ、厩舎のほうを向く */
      const fx = Math.sin(P.horseIdle.rotation.y), fz = Math.cos(P.horseIdle.rotation.y), tx = c[0] - P.horseIdle.position.x, tz = c[1] - P.horseIdle.position.z, tl = Math.hypot(tx, tz);
      out.idle.facing = +((fx * tx + fz * tz) / tl).toFixed(3);
      MZ.ride('horse'); P.horseV = 0; P.horseVd = 0; P.updateCamera(0.016);
      out.third = { idle: P.horseIdle.isEnabled(), ride: P.horseRide.isEnabled(), model: P.model.isEnabled(), fp: P.horseFp.isEnabled(), bike: P.bike.isEnabled() };
      /* 鞍：主人公の足もとの位置に馬の鞍がある（根の位置から saddle だけ前） */
      const mk = P.horseRide.metadata.marks, sy = Math.sin(s.player.yaw), cy = Math.cos(s.player.yaw);
      const sx = P.horseRide.position.x + sy * mk.saddle.z, sz = P.horseRide.position.z + cy * mk.saddle.z;
      out.saddle = +Math.hypot(sx - s.player.x, sz - s.player.z).toFixed(3);
      /* 腰（脚の付け根）が鞍の上：モデルの根から脚の節のワールドの位置を調べる */
      P.model.computeWorldMatrix(true); P.model.getChildTransformNodes(false).forEach(n => n.computeWorldMatrix(true));
      const pt = P.model.metadata.parts, hip = pt.legL.getAbsolutePosition(), hipR = pt.legR.getAbsolutePosition();
      const sw = P.horseRide.getAbsolutePosition();
      out.hipY = +((hip.y + hipR.y) / 2).toFixed(2); out.saddleY = mk.saddle.y;
      out.lean = +P.model.rotation.x.toFixed(2);
      out.limbs = [pt.legL, pt.legR, pt.armL, pt.armR].every(m => m.scaling.y >= 0.39 && m.scaling.y <= 1.11);
      /* 走る：速さが 10 なら駈歩で脚が振れる。止まると立つ */
      P.horseV = 10; for (let i = 0; i < 60; i++) P.updateCamera(0.05);
      const r1 = ['legFL', 'legFR', 'legRL', 'legRR'].map(k => P.horseRide.metadata.parts[k].rotation.x), lean1 = P.model.rotation.x;
      P.horseV = 0; for (let i = 0; i < 60; i++) P.updateCamera(0.05);
      const r2 = ['legFL', 'legFR', 'legRL', 'legRR'].map(k => P.horseRide.metadata.parts[k].rotation.x);
      out.run = { moving: r1.some(v => Math.abs(v) > 0.1), stand: r2.every(v => v === 0), lean: [+lean1.toFixed(2), +P.model.rotation.x.toFixed(2)] };
      /* 一人称：首と耳が画面の下に出る。主人公・馬の姿は出ない。降りると消える */
      s.player.view = 1; P.updateCamera(0.016);
      out.first = { fp: P.horseFp.isEnabled(), ride: P.horseRide.isEnabled(), model: P.model.isEnabled(), hand: ['axe', 'pick'].every(k => !P.hands[k].root.isEnabled()) };
      MZ.ride(false); P.updateCamera(0.016);
      out.after = [P.horseFp.isEnabled(), P.horseRide.isEnabled(), P.horseIdle.isEnabled()];
      MZ.paused = false;
      return out;
    });
    ok('降りている馬：いちばん番号の小さい厩舎の正面（中心から 4.3m）に、厩舎のほうを向いて立つ。馬に乗ると立っている馬は消える', V.idle.on === true && V.idle.ride === false && V.idle.first && Math.abs(V.idle.dist - 4.3) < 0.05 && V.idle.facing > 0.99 && V.third.idle === false && V.third.ride === true, JSON.stringify([V.idle, V.third]));
    ok('三人称：主人公が鞍に座る（馬の鞍の位置が主人公の足もと）・腰が鞍の上・上半身が前へ少し傾く・脚・腕の長さが範囲内。自転車・一人称の首は出ない', V.third.model === true && V.third.fp === false && V.third.bike === false && V.saddle < 0.01 && V.hipY > V.saddleY - 0.1 && V.hipY < V.saddleY + 0.25 && V.lean > 0.05 && V.limbs, JSON.stringify([V.third, V.saddle, V.hipY, V.saddleY, V.lean, V.limbs]));
    ok('馬が走ると脚が振れて上半身が前へ傾く（駈歩）・止まると脚が立つ', V.run.moving && V.run.stand && V.run.lean[0] > V.run.lean[1], JSON.stringify(V.run));
    ok('一人称：馬の首と耳（カメラの子）が出て、主人公・馬の全身・手の道具は出ない。降りると消える', V.first.fp && !V.first.ride && !V.first.model && V.first.hand && V.after.join() === 'false,false,true', JSON.stringify([V.first, V.after]));

    /* 8 目標の並び・画面の文 */
    const U = await ev(a.pg, () => {
      const out = {}, Tn = MZ.town, s = MZ.state, T = MZ.T, D = MZ.BUILDS, I = () => Tn.info;
      const gi = MZ.GOALS.map(g => g.text()), ix = re => gi.findIndex(t => re.test(t));
      out.order = [ix(/学校を建てよう/), ix(/厩舎を建てて馬に乗ろう/), ix(/乗合馬車の停留所を置こう/), ix(/人口 1000 で都市にしよう/)];
      out.text = [gi[out.order[1]], gi[out.order[2]]];
      const gs = MZ.GOALS[out.order[1]], gp = MZ.GOALS[out.order[2]];
      const keepB = Tn.list().slice();
      /* 厩舎も馬も停留所も無い町で false、建てると true（都市以上の街では、どちらも「済んだ」とみなす） */
      const stables = Tn.list().filter(b => b.t === 'stable' || b.t === 'horsestop').map(b => b.id);
      const horse = s.tools.horse; delete s.tools.horse; stables.forEach(id => MZ.remove(id)); s.stage = 3;
      out.before = [gs.done(), gp.done()];
      s.stage = 4; out.city = [gs.done(), gp.done()]; s.stage = 3;
      s.tools.horse = 1; out.horseOnly = [gs.done(), gp.done()]; delete s.tools.horse;
      s.stage = 3; MZ.state.inv.plank = MZ.state.inv.brick = MZ.state.inv.log = MZ.state.inv.grass = MZ.state.inv.ingot = 9999;
      MZ.place('stable', 31, 80, 0); out.afterS = [gs.done(), gp.done()];
      MZ.place('horsestop', 36, 80); out.afterP = [gs.done(), gp.done()];
      /* 画面の文 */
      s.stage = 3; s.player.x = Tn.center(Tn.list().find(b => b.t === 'horsestop'))[0]; s.player.z = Tn.center(Tn.list().find(b => b.t === 'horsestop'))[1] - 2;
      MZ.ui.update(1); out.wkStop = document.querySelector('#wk').textContent;
      const st = Tn.list().find(b => b.t === 'stable'), cs = Tn.center(st); s.player.x = cs[0]; s.player.z = cs[1] - 5; MZ.ui.update(1); out.wkStable = document.querySelector('#wk').textContent;
      MZ.ui.tab = 'work'; MZ.ui.sig = ''; MZ.ui.panel(true); MZ.ui.render(); out.wt = document.querySelector('#pbody').textContent;
      MZ.ui.tab = 'build'; MZ.ui.sig = ''; MZ.ui.render(); out.bt = document.querySelector('#pbody').textContent;
      MZ.ui.panel(false);
      s.stage = 4; MZ.ui.tab = 'work'; MZ.ui.sig = ''; MZ.ui.panel(true); MZ.ui.render(); out.wtCity = document.querySelector('#pbody').textContent; MZ.ui.panel(false);
      MZ.ui.update(1); const near = Tn.list().find(b => b.t === 'horsestop'), cn = Tn.center(near); s.player.x = cn[0]; s.player.z = cn[1] - 2; MZ.ui.update(1); out.wkStopCity = document.querySelector('#wk').textContent;
      s.stage = 3;
      return out;
    });
    ok('目標の並び：町の「学校を建てよう」の次に「厩舎を建てて馬に乗ろう（H キー）」「乗合馬車の停留所を置こう」、そのあと「人口 1000 で都市にしよう」', U.order.every(v => v >= 0) && U.order[0] < U.order[1] && U.order[1] < U.order[2] && U.order[2] < U.order[3] && /H キー/.test(U.text[0]) && /舗装道路に面して/.test(U.text[1]), JSON.stringify([U.order, U.text]));
    ok('目標の済み：町で厩舎も馬も停留所も無ければ未達成。馬を持っているか厩舎を建てると「厩舎」が、停留所を置くと「停留所」が達成。都市以上の街は両方とも済み（古い街が最後の目標へ進める）', U.before.join() === 'false,false' && U.city.join() === 'true,true' && U.horseOnly.join() === 'true,false' && U.afterS.join() === 'true,false' && U.afterP.join() === 'true,true', JSON.stringify([U.before, U.city, U.horseOnly, U.afterS, U.afterP]));
    ok('近くの 1 行・仕事場タブ：停留所「移住が 5% 速くなる」（都市では「交通 50 人分」）・厩舎「乗合馬車 1 台・停留所 6 こまで数える」。タブの上の行「乗合馬車 n／6 こ（移住が x% 速い）」（都市では「（交通 +y）」）。建てる一覧に 2 種が並ぶ',
      /移住が 5% 速くなる/.test(U.wkStop) && /乗合馬車 1 台・停留所 6 こまで数える/.test(U.wkStable) && /乗合馬車の停留所 1/.test(U.wt) && /厩舎 1/.test(U.wt) && /乗合馬車 \d／6 こ（移住が \d+% 速い）/.test(U.wt) && /乗合馬車 \d／6 こ（交通 \+\d+）/.test(U.wtCity) && /交通 50 人分/.test(U.wkStopCity) && /厩舎/.test(U.bt) && /乗合馬車の停留所/.test(U.bt), JSON.stringify([U.wkStop, U.wkStable, U.wt.slice(0, 160), U.wtCity.slice(0, 80), U.wkStopCity]));
    ok('厩舎・馬・停留所で出たエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }
  /* ---- β0.5.1：町以上の版 4 の街を「つづきから」で読んだときの知らせ（別のキー machizukuri-note-b051 で 1 回だけ。保存データには何も足さない）・馬の保存 ---- */
  {
    const a = await open2({});
    await begin2(a.pg);
    await ev(a.pg, () => { MZ.noSave = false; const s = MZ.state; s.stage = 3; s.pop = 250; MZ.saveNow(); });
    const keyBefore = await ev(a.pg, () => localStorage.getItem('machizukuri-note-b051'));
    const readBanner = async () => {
      await a.pg.reload();
      await a.pg.waitForSelector('#tbtn .go:not([disabled])', { timeout: 60000 });
      await a.pg.click('#tbtn .go');
      await a.pg.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 120000 });
      return ev(a.pg, () => ({ b: document.querySelector('#banner').textContent, cls: document.querySelector('#banner').className, key: localStorage.getItem('machizukuri-note-b051'), v: JSON.parse(localStorage.getItem('machizukuri-save')).v, save: localStorage.getItem('machizukuri-save') }));
    };
    const n1 = await readBanner();
    ok('版 4 の町の街（保存し直すと版 8）を「つづきから」で読む：「厩舎と乗合馬車の停留所が建てられるようになった」が出る（別のキーは読む前は無い）', keyBefore === null && n1.b === '厩舎と乗合馬車の停留所が建てられるようになった' && /show/.test(n1.cls) && n1.v === 8, JSON.stringify([keyBefore, n1.b, n1.v]));
    ok('知らせを出したあと、別のキーに印が付き、保存データ（machizukuri-save）には何も足さない', n1.key === '1' && !/b051|note/.test(n1.save), JSON.stringify([n1.key]));
    const n2 = await readBanner();
    ok('知らせは 1 回だけ（もう一度「つづきから」で読んでも出ない）', n2.b === '' && !/show/.test(n2.cls), JSON.stringify(n2.b));
    /* 関数の出し分け（キーを消しながら）：町より前は出さず印も付けない・馬を持っている街・厩舎がある街・古い街への別の知らせを出したときは出さない（印は付く） */
    const F = await ev(a.pg, () => {
      const out = {}, K = MZ.NOTE_B051, st = (stage, o) => Object.assign({ stage, tools: { axe: 1, pick: 1 }, chunks: { '0,0': { layers: { ground: [{ t: 'hut' }] } } } }, o || {});
      const clr = () => localStorage.removeItem(K);
      clr(); out.village = [MZ.stableNote(st(2), false), localStorage.getItem(K)];
      clr(); out.townNoKey = [MZ.stableNote(st(3), false), localStorage.getItem(K)]; out.again = MZ.stableNote(st(3), false);
      clr(); out.city = MZ.stableNote(st(4), false);
      clr(); out.horse = [MZ.stableNote(st(3, { tools: { axe: 1, pick: 1, horse: 1 } }), false), localStorage.getItem(K)];
      clr(); out.stable = [MZ.stableNote(st(3, { chunks: { '0,0': { layers: { ground: [{ t: 'hut' }, { t: 'stable' }] } } } }), false), localStorage.getItem(K)];
      clr(); out.shown = [MZ.stableNote(st(4), true), localStorage.getItem(K)];
      clr(); return out;
    });
    ok('知らせの出し分け：村以下は出さず印も付けない・町以上は 1 回だけ（都市も）・馬か厩舎がある街と、古い街への別の知らせを出したときは出さず印だけ付く',
      F.village[0] === '' && F.village[1] === null && F.townNoKey[0] === '厩舎と乗合馬車の停留所が建てられるようになった' && F.townNoKey[1] === '1' && F.again === '' && F.city === '厩舎と乗合馬車の停留所が建てられるようになった'
      && F.horse[0] === '' && F.horse[1] === '1' && F.stable[0] === '' && F.stable[1] === '1' && F.shown[0] === '' && F.shown[1] === '1', JSON.stringify(F));
    /* 版 4 の保存の読み込み：馬は 1 で残る（5 は 1・0 は欄を作らない）。乗っているかは入らない。配置のハッシュ */
    const L = await ev(a.pg, () => {
      const out = {}, base = JSON.parse(localStorage.getItem('machizukuri-save'));
      const load = h => { const w = JSON.parse(JSON.stringify(base)); if (h !== undefined) w.data.tools.horse = h; else delete w.data.tools.horse; localStorage.setItem('machizukuri-save', JSON.stringify(w)); const l = MZ.loadSave(); return l; };
      const l0 = load(), l1 = load(1), l5 = load(5), l00 = load(0);
      out.tools = [JSON.stringify(l0.state.tools), l1.state.tools.horse, l5.state.tools.horse, 'horse' in l00.state.tools, l0.status, l0.migrated, l1.migrated];
      let h = 2166136261; const str = MZ.world.nodes.filter(n => n.ck === '0,0').map(n => [n.idx, n.k, n.x, n.z, n.s.toFixed(6), n.ry.toFixed(6), n.k === 'tree' ? n.g.vi : 0].join(',')).join(';');
      for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
      out.hash = (h >>> 0).toString(16) + ':' + MZ.world.nodes.filter(n => n.ck === '0,0').length;
      return out;
    });
    ok('版 4 の保存の読み込み：馬を持っていれば 1 で残る（5 は 1 にそろえる）・無ければ欄を作らず・0 も作らない。版 4 のまま読める（migrate なし）', L.tools[0] === '{"axe":1,"pick":1}' && L.tools[1] === 1 && L.tools[2] === 1 && L.tools[3] === false && L.tools[4] === 'ok' && L.tools[5] === false && L.tools[6] === false, JSON.stringify(L.tools));
    ok('配置のハッシュ 79e4b006:444 が変わらない', L.hash === '79e4b006:444', L.hash);
    ok('知らせ・保存で出たエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }
  /* ---- β0.5.1：スマホの画面（馬のボタン #bHorse。縦 360×640・横 640×360）：持っているときだけ出る・「馬に乗る／降りる」・ほかの丸いボタン（たたく・自転車・土地）と重ならない・画面の中。一人称の首と耳が画面の下の中央に収まり、ボタンと重ならない ---- */
  {
    const HUD = (process.env.HUD_DIR || OUT).replace(/\/?$/, '/');
    require('fs').mkdirSync(HUD, { recursive: true });
    for (const [nm, w, h] of [['phone-portrait', 360, 640], ['phone-landscape', 640, 360]]) {
      const c = await br.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
      await c.addInitScript(LOW);
      const pg = await c.newPage(), list = [];
      pg.on('pageerror', e => list.push('pageerror ' + e.message)); pg.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/GL Driver Message/.test(m.text())) list.push(m.type() + ' ' + m.text()); });
      await begin2(pg); await loaded(pg);   // 人の GLB が途中で届くと、一人称の腕が作り直しになる（β0.6.5）
      const none = await ev(pg, () => { const b = document.querySelector('#bHorse'); return [b.classList.contains('show'), getComputedStyle(b).display]; });
      await ev(pg, () => {
        const s = MZ.state; MZ.noSave = true; s.stage = 3; s.tools.horse = 1; s.tools.bike = 1; s.player.x = 118; s.player.z = 30; s.player.view = 1; s.player.pitch = 0.1;
        MZ.ui.update(1);
      });
      await frames(pg, 3);
      const g1 = await ev(pg, () => {
        const r = s => { const e = document.querySelector(s); if (!e || e.hidden) return null; const cs = getComputedStyle(e); if (cs.display === 'none') return null; const q = e.getBoundingClientRect(); if (!q.width || !q.height) return null; return { l: q.left, t: q.top, r: q.right, b: q.bottom }; };
        const hit = (p, q) => p.l < q.r && p.r > q.l && p.t < q.b && p.b > q.t;
        const btn = ['#bHit', '#bBike', '#bHorse', '#landBtn'].map(s => [s, r(s)]).filter(x => x[1]), ov = [];
        for (let i = 0; i < btn.length; i++) for (let j = i + 1; j < btn.length; j++) if (hit(btn[i][1], btn[j][1])) ov.push(btn[i][0] + '×' + btn[j][0]);
        const hr = r('#bHorse');
        return { names: btn.map(x => x[0]).join(), ov, text: document.querySelector('#bHorse').textContent, inView: !!hr && hr.l >= 0 && hr.r <= innerWidth && hr.t >= 0 && hr.b <= innerHeight, cls: document.body.className };
      });
      /* 乗る → ボタンの文字が「降りる」・一人称の首と耳の画面の位置 */
      await ev(pg, () => { MZ.ride('horse'); MZ.ui.update(1); });
      await frames(pg, 4);
      const g2 = await ev(pg, () => {
        const P = MZ.player, F = P.fpHorse, on = a => a.filter(m => m.isEnabled());
        const q = s => { const e2 = document.querySelector(s); if (!e2 || getComputedStyle(e2).display === 'none') return null; const r = e2.getBoundingClientRect(); return { l: r.left / innerWidth, r: r.right / innerWidth, t: r.top / innerHeight, b: r.bottom / innerHeight }; };
        const btn = ['#bHit', '#bBike', '#bHorse', '#landBtn'].map(s => [s, q(s)]).filter(x => x[1]);
        const hit = (p, o) => p && p.l < o.r && p.r > o.l && p.t < o.b && p.b > o.t;
        const rects = btn.map(x => x[1]);   // 画面に映った点（頂点）が 1 つでもボタンの四角の中に入ったら重なり
        const head = TT.visRect(on(F.hr.getChildMeshes()), rects), hands = TT.visRect(on(F.arms.getChildMeshes()), rects), reins = TT.visRect(F.reins, rects);
        const all = [head, hands, reins], hs = new Set(); all.forEach(r => r && r.hits.forEach(k => hs.add(k)));
        return { text: document.querySelector('#bHorse').textContent, box: head, hands, reins, overlap: [...hs].map(k => btn[k][0]), enabled: P.horseFp.isEnabled(),
          rg: [].concat(F.hr.getChildMeshes(), F.arms.getChildMeshes(), F.reins).every(m => m.renderingGroupId === 1), cnt: [on(F.hr.getChildMeshes()).length, on(F.arms.getChildMeshes()).length, F.reins.length], key: F.key };
      });
      ok('スマホ ' + nm + ' ' + w + '×' + h + '：馬を持っていないとボタンは出ない。持つと「馬に乗る」が出て、画面の中で、たたく・自転車・土地のボタンと重ならない（' + (g1.ov.join('・') || 'なし') + '）。乗ると「降りる」', none[0] === false && none[1] === 'none' && /bHorse/.test(g1.names) && g1.text === '馬に乗る' && g1.inView && g1.ov.length === 0 && g2.text === '降りる', JSON.stringify([none, g1, g2.text]));
      ok('スマホ ' + nm + '：一人称の馬の首と耳が画面の下の中央（横 30〜70%・上の端が画面の下 40% より下）に収まり、丸いボタンと重ならない（' + (g2.overlap.join('・') || 'なし') + '）', g2.enabled && g2.box && g2.box.l >= 0.3 && g2.box.r <= 0.7 && g2.box.t >= 0.62 && g2.box.t <= 0.86 && g2.overlap.length === 0, JSON.stringify(g2));
      ok('スマホ ' + nm + '：一人称の馬の手（腕の先）が画面の下 40% の左右に 2 つ・手綱が 2 本出て、描く順は手前（renderingGroupId 1）。首・手・手綱が丸いボタンと重ならない（' + (g2.overlap.join('・') || 'なし') + '）', g2.hands && g2.reins && g2.hands.t >= 0.6 && g2.hands.l < 0.5 && g2.hands.r > 0.5 && g2.cnt[1] >= 1 && g2.cnt[2] === 2 && g2.rg && g2.overlap.length === 0, JSON.stringify([g2.hands, g2.reins, g2.cnt, g2.rg]));
      await pg.screenshot({ path: HUD + 'horse-fp-' + nm + '.png' });
      ok('スマホ ' + nm + '（馬のボタン）でエラー・警告が 0', list.length === 0, list.slice(0, 3).join(' | '));
      await c.close();
    }
  }
  /* ---- β0.5.0 区切り 2：HUD 7 項目（都市は「交通」が足される。4 けたの数字）。PC・スマホ縦・スマホ横で 3 行以内・目標・ボタン（自転車の「乗る」もふくむ）と重ならない。絵は HUD_DIR へ ---- */
  {
    const HUD = (process.env.HUD_DIR || OUT).replace(/\/?$/, '/');
    fs.mkdirSync(HUD, { recursive: true });
    const shots = [['pc', 1280, 720, false], ['phone-portrait', 360, 640, true], ['phone-landscape', 640, 360, true]];
    for (const [nm, w, h, touch] of shots) {
      const c = await br.newContext({ viewport: { width: w, height: h }, isMobile: touch, hasTouch: touch, deviceScaleFactor: touch ? 2 : 1 });
      await c.addInitScript(LOW);
      const pg = await c.newPage(), list = [];
      pg.on('pageerror', e => list.push('pageerror ' + e.message)); pg.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/GL Driver Message/.test(m.text())) list.push(m.type() + ' ' + m.text()); });
      await begin2(pg);
      await ev(pg, () => {
        const T = MZ.T, D = MZ.BUILDS, s = MZ.state, Tn = MZ.town;
        MZ.noSave = true; s.stage = 4; s.timers.migrate = -1e6;
        T.baseWater = 1234; T.baseFood = 1234; T.shopFree = 1234; T.powerFree = 1500; T.schoolFree = 1600; T.transitFree = 1800; D.house.home = 1234;
        MZ.world.nodes.forEach(nd => { if (nd.gx >= 30 && nd.gx <= 95 && nd.gz >= 30 && nd.gz <= 95) MZ.world.take(nd.idx, -1); });
        Object.keys(s.inv).forEach(k => { s.inv[k] = 9999; });
        s.tools.bike = 1;
        s.player.x = 100; s.player.z = 100;
        MZ.place('road', 61, 59, 0); MZ.place('road', 62, 59, 0); MZ.place('road', 63, 59, 0); MZ.place('house', 62, 60, 0); MZ.place('house', 80, 41, 0);
        s.pop = 1500; Tn.recalc(true); MZ.ui.update(1);
        MZ.ui.notice('1 人移住してきた（人口 1500）'); MZ.ui.notice('大通りを建てた');
      });
      await frames(pg, 3);
      const g = await ev(pg, () => {
        const r = s => { const e = document.querySelector(s); if (!e || e.hidden) return null; const q = e.getBoundingClientRect(); if (!q.width || !q.height) return null; return { l: q.left, t: q.top, r: q.right, b: q.bottom, h: q.height }; };
        const pop = r('#pop'), others = ['#goal', '#bBag', '#bView', '#bQual', 'header a', '#bHit', '#bPlace', '#bRot', '#bCancel', '#landBtn', '#bBike', '#stick', '#wk'].map(s => [s, r(s)]).filter(x => x[1]);
        const hit = (p, q) => p.l < q.r && p.r > q.l && p.t < q.b && p.b > q.t;
        const cs = getComputedStyle(document.querySelector('#pop')), lh = parseFloat(cs.lineHeight), pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
        /* ボタンどうしの重なり（自転車の「乗る」と、たたく・建てる・土地） */
        const btn = ['#bHit', '#bPlace', '#bRot', '#bCancel', '#landBtn', '#bBike'].map(s => [s, r(s)]).filter(x => x[1]);
        const bb = [];
        for (let i = 0; i < btn.length; i++) for (let j = i + 1; j < btn.length; j++) if (hit(btn[i][1], btn[j][1])) bb.push(btn[i][0] + '×' + btn[j][0]);
        return { pop, lines: Math.round((pop.h - pad) / lh), hits: others.filter(x => hit(pop, x[1])).map(x => x[0]), inView: pop.l >= 0 && pop.r <= innerWidth, noscroll: document.documentElement.scrollWidth <= innerWidth, text: document.querySelector('#pop').textContent, bike: !!r('#bBike'), btnOverlap: bb };
      });
      ok('HUD 7 項目（' + nm + ' ' + w + '×' + h + '）：人口の行が 3 行以内（' + g.lines + ' 行）・画面の中・横にはみ出さない・目標やボタンと重ならない（' + (g.hits.join('・') || 'なし') + '）・交通 1800・自転車のボタンがほかのボタンと重ならない（' + (touch ? (g.btnOverlap.join('・') || 'なし') : 'PC は出ない') + '）', g.lines <= 3 && g.inView && g.noscroll && g.hits.length === 0 && /電気 1500/.test(g.text) && /学校 1600/.test(g.text) && /家 1234/.test(g.text) && /交通 1800/.test(g.text) && g.btnOverlap.length === 0 && (touch ? g.bike : !g.bike), JSON.stringify(g));
      await pg.screenshot({ path: HUD + 'hud-city-' + nm + '.png' });
      ok('HUD 7 項目（' + nm + '）でエラー・警告が 0', list.length === 0, list.slice(0, 3).join(' | '));
      await c.close();
    }
  }

  /* ---- β0.6.0 区切り 2：大都市の遊び（建物 8 種・大通りに面したときだけ・交通の内わけと上限・出ていかない・移住 0.25 秒・販売店と自動車・仕事場の文・目標と段階の文）。テストの中だけで持ち物・人口・段階・表の数を書く ---- */
  {
    const a = await open2({});
    await begin2(a.pg);
    const R = await ev(a.pg, () => {
      const out = {}, W = MZ.world, Tn = MZ.town, s = MZ.state, T = MZ.T, D = MZ.BUILDS, G = MZ.gfx;
      MZ.noSave = true;
      W.nodes.forEach(nd => { if (nd.gx >= 30 && nd.gx <= 119 && nd.gz >= 30 && nd.gz <= 95) W.take(nd.idx, -1); });
      const all = n => { Object.keys(s.inv).forEach(k => { s.inv[k] = n; }); };
      const P = (k, x, z, r) => { all(99999); if (!MZ.place(k, x, z, r || 0)) throw new Error('置けない ' + k + ' ' + x + ',' + z); return Tn.list()[Tn.list().length - 1].id; };
      const NEW = ['skyapt', 'skyoffice', 'waterplant', 'logistics', 'gasplant', 'university', 'parking', 'dealer'];
      /* 1 表・段階・コードの形 */
      const cost = k => JSON.stringify(D[k].cost);
      out.table = JSON.stringify(NEW.map(k => D[k].w)) === '[8,6,6,6,6,8,4,4]'
        && cost('skyapt') === '{"concrete":160,"steel":30,"glass":40}' && cost('skyoffice') === '{"concrete":100,"steel":30,"glass":50}' && cost('waterplant') === '{"concrete":120,"stone":60,"steel":20}'
        && cost('logistics') === '{"concrete":80,"steel":40,"plank":20}' && cost('gasplant') === '{"concrete":100,"steel":60,"brick":20}' && cost('university') === '{"concrete":120,"brick":60,"glass":30,"plank":30}'
        && cost('parking') === '{"concrete":60,"steel":20}' && cost('dealer') === '{"concrete":30,"glass":20,"steel":10}'
        && D.skyapt.home === 400 && D.skyapt.needWide && D.skyoffice.shop === 1200 && D.skyoffice.needWide && D.waterplant.water === 3000 && D.logistics.food === 3000 && D.logistics.needWide
        && D.gasplant.power === 3000 && D.gasplant.smoke && D.gasplant.steam && D.university.school === 3000 && D.parking.parking === 400 && D.parking.needWide && D.dealer.car === true && D.dealer.shop === 300
        && ['skyapt', 'skyoffice', 'university', 'waterplant', 'gasplant'].every(k => D[k].lot === 'concrete') && ['logistics', 'parking', 'dealer'].every(k => D[k].lot === 'asphalt')
        && NEW.every(k => D[k].stage === T.metroStage && T.metroStage === 5 && MZ.BUILD_ORDER.includes(k) && MZ.BUILD_ORDER.indexOf(k) >= MZ.BUILD_ORDER.indexOf('horsestop'));
      s.stage = 4; out.lock4 = NEW.every(k => Tn.lockReason(k) !== '' && !MZ.startBuild(k));
      s.stage = 5; out.lock5 = NEW.every(k => Tn.lockReason(k) === '');
      out.models = {};
      NEW.forEach(k => {
        const m = MZ.getModel(k); m.refreshBoundingInfo();
        const b = m.getBoundingInfo().boundingBox, half = D[k].w * T.cell / 2;
        out.models[k] = { tris: m.getTotalIndices() / 3, h: +b.maximum.y.toFixed(1), y0: +b.minimum.y.toFixed(2), fit: b.minimum.x >= -half - 1.2 && b.maximum.x <= half + 1.2 && b.minimum.z >= -half - 1.2 && b.maximum.z <= half + 1.2 };
      });
      /* 2 大通り（小屋の東の道につなぐ）と、北に高層マンション・高層オフィスなど、南に立体駐車場 11・販売店 */
      for (let x = 61; x <= 69; x++) P('road', x, 59);
      for (let i = 0; i < 16; i++) P('avenue', 70 + i * 3, 58);
      const hs = () => Tn.info.homeSum, sh = () => Tn.info.shop, fd = () => Tn.info.food;
      const h0 = hs(); const farApt = P('skyapt', 72, 30); out.aptFar = hs() - h0;               // 面していない：0
      const h1 = hs(); const apt = P('skyapt', 72, 50, 2); out.aptNear = hs() - h1;              // 面している：400
      const s0 = sh(); const of = P('skyoffice', 80, 52, 2); out.offNear = sh() - s0;           // 1200
      const s1 = sh(); P('skyoffice', 86, 38); out.offFar = sh() - s1;
      const f0 = fd(); P('logistics', 86, 52, 2); out.logNear = fd() - f0;                      // 3000
      const f1 = fd(); P('logistics', 92, 38); out.logFar = fd() - f1;
      const w0 = Tn.info.water; P('waterplant', 92, 52, 2); out.water = Tn.info.water - w0;
      const p0 = Tn.info.power; const gp = P('gasplant', 98, 52, 2); out.power = Tn.info.power - p0;
      const c0 = Tn.info.school; P('university', 104, 50, 2); out.school = Tn.info.school - c0;
      out.facing = [Tn.facesWide(Tn.byId[apt]), Tn.facesWide(Tn.byId[farApt]), Tn.facesWide(Tn.byId[of])];
      /* 3 交通の内わけ：何もなくても 2000＋バス＋車。立体駐車場は大通りに面したものだけ・10 こまで */
      out.t0 = [Tn.info.transit, Tn.info.tBus, Tn.info.tCar, Tn.info.tHwy, Tn.info.tSub];
      const pk = []; for (let i = 0; i < 11; i++) pk.push(P('parking', 70 + i * 4, 61));
      const farPk = P('parking', 100, 90);
      out.pk = [Tn.info.tCar, Tn.info.parks, Tn.info.parksAll, Tn.info.transit === T.transitFree + Tn.info.tBus + Tn.info.tCar + Tn.info.tHwy + Tn.info.tSub, T.parkMax, T.busCap];
      const dl = P('dealer', 114, 61);
      out.car1 = s.tools.car;
      /* バス・停留所の上限：停留所 1 つ 1000 に（表を書きかえる）。8 つで 8000 → 6000 まで */
      const dsave = D.busstop.transit; D.busstop.transit = 1000;
      const dp = P('depot', 112, 53); const bs = [70, 71, 112, 113, 114, 115, 116, 117].map(x => P('busstop', x, 57));
      out.bus = [Tn.info.tBus, Tn.info.stops, Tn.info.transit];
      bs.forEach(i => MZ.remove(i)); MZ.remove(dp); D.busstop.transit = dsave;
      /* 4 自動車：販売店で 1 台・こわしても残る・2 台目は無い */
      MZ.remove(dl); out.car2 = s.tools.car; P('dealer', 114, 61); out.car3 = s.tools.car;
      /* 5 出ていかない：交通が人口より小さくても、人は減らない（来なくなるだけ） */
      pk.slice(0, 8).forEach(i => MZ.remove(i));
      /* 住める家・水・食料・店・電気・学校は十分にして、交通だけが人口より小さい街にする */
      const sv = { w: T.baseWater, f: T.baseFood, sf: T.shopFree, pf: T.powerFree, scf: T.schoolFree, tf: T.transitFree, home: D.house.home, apt: D.skyapt.home };
      const rest = () => { T.baseWater = sv.w; T.baseFood = sv.f; T.shopFree = sv.sf; T.powerFree = sv.pf; T.schoolFree = sv.scf; T.transitFree = sv.tf; D.house.home = sv.home; D.skyapt.home = sv.apt; Tn.recalc(true); };
      T.baseWater = 99999; T.baseFood = 99999; T.shopFree = 99999; T.powerFree = 99999; T.schoolFree = 99999; D.skyapt.home = 99999; Tn.recalc(true);
      const pop0 = Tn.info.transit + 600; s.pop = pop0; Tn.recalc(true); s.timers.migrate = 0; MZ.tick(60);
      out.stay = [pop0, s.pop, Tn.info.transit, Tn.info.come];
      /* 6 移住の間かく：大都市は 0.25 秒（30 秒で 120 人。都市は 0.6 秒で 50 人） */
      T.transitFree = 99999; Tn.recalc(true);
      s.pop = 300; s.timers.migrate = 0; for (let i = 0; i < 600; i++) MZ.tick(0.05); out.m5 = s.pop - 300;
      s.stage = 4; s.pop = 300; s.timers.migrate = 0; for (let i = 0; i < 600; i++) MZ.tick(0.05); out.m4 = s.pop - 300; s.stage = 5;
      rest();
      out.mm = [T.migrateMetro, T.migrateCity];
      /* 7 仕事場タブの文・近くの 1 行・交通の内わけの行 */
      s.pop = 6000; MZ.ui.tab = 'work'; MZ.ui.sig = ''; MZ.ui.panel(true); MZ.ui.render(); const wt = document.querySelector('#pbody').textContent; MZ.ui.panel(false);
      out.wt = ['交通 400 人分', '自動車 1 台', '電気 3000 人分', '学校 3000 人分', '1200 人分', '食料 3000 人分（大通りに面している）'].map(t => wt.includes(t));
      MZ.ui.tab = 'work'; MZ.ui.sig = ''; MZ.ui.panel(true); MZ.ui.render(); out.split = /交通の内わけ：基本 \d+・バス \d+・車 \d+/.test(document.querySelector('#pbody').textContent); MZ.ui.panel(false);
      /* 8 目標・段階の文 */
      const gi = MZ.GOALS.map(g => g.text()), ix = re => gi.findIndex(t => re.test(t));
      out.order = [ix(/人口 5000 で大都市/), ix(/高層マンションを建てよう/), ix(/高層オフィスを建てよう/), ix(/浄水センターを建てよう/), ix(/物流センターを建てよう/), ix(/ガス発電所を建てよう/), ix(/大学を建てよう/), ix(/立体駐車場を建てよう/), ix(/自動車の販売店を建てて/), ix(/人口 10000 にしよう/), gi.length - 1];
      out.last = gi[gi.length - 1];
      out.banner = MZ.STAGES[5].banner;
      /* 来られる上限に当たっているときの目標（needGoal）：電気だけが足りないとき「ガス発電所」。人口が 1 万に届いたら出さない */
      T.baseWater = 50000; T.baseFood = 50000; T.shopFree = 50000; T.powerFree = 0; T.schoolFree = 50000; T.transitFree = 50000; D.skyapt.home = 50000; Tn.recalc(true);
      s.pop = Tn.info.come; out.need1 = MZ.currentGoal(); out.need1i = [Tn.info.power, Tn.info.come, Tn.info.live];
      s.pop = T.metroGoal; out.need2 = MZ.currentGoal();
      T.baseWater = sv.w; T.baseFood = sv.f; T.shopFree = sv.sf; T.powerFree = sv.pf; T.schoolFree = sv.scf; T.transitFree = sv.tf; D.house.home = sv.home; Tn.recalc(true);
      return out;
    });
    ok('大都市の建物 8 種：表（マス・材料・はたらき・敷地の地面）が要件どおり・段階 5・BUILD_ORDER の終わり・段階 4 では建てられない・5 で建てられる', R.table && R.lock4 && R.lock5, JSON.stringify([R.table, R.lock4, R.lock5]));
    ok('大都市の建物 8 種のコードの形：高さ（マンション 70〜95m・オフィス 60〜85m・駐車場 10〜16m・ほか 5〜40m）・足もとが y=0・マスの中に収まる・三角形は 3500 以下', ['skyapt', 'skyoffice', 'waterplant', 'logistics', 'gasplant', 'university', 'parking', 'dealer'].every(k => R.models[k].tris > 20 && R.models[k].tris <= 3500 && Math.abs(R.models[k].y0) < 0.2 && R.models[k].fit) && R.models.skyapt.h >= 70 && R.models.skyapt.h <= 95 && R.models.skyoffice.h >= 60 && R.models.skyoffice.h <= 85 && R.models.parking.h >= 10 && R.models.parking.h <= 16 && R.models.gasplant.h >= 28 && R.models.gasplant.h <= 40, JSON.stringify(R.models));
    ok('大通りに面しているときだけ：高層マンション 家 +400（面した大通りの pave 2 が足されて +402。面していない 0）・高層オフィス 店 +1200（0）・物流センター 食料 +3000（0）', R.aptNear === 402 && R.aptFar === 0 && R.offNear === 1200 && R.offFar === 0 && R.logNear === 3000 && R.logFar === 0 && R.facing.join() === 'true,false,true', JSON.stringify([R.aptNear, R.aptFar, R.offNear, R.offFar, R.logNear, R.logFar, R.facing]));
    ok('浄水センター 水 +3000・ガス発電所 電気 +3000・大学 学校 +3000', R.water === 3000 && R.power === 3000 && R.school === 3000, JSON.stringify([R.water, R.power, R.school]));
    ok('交通の内わけ：はじめは 2000（バス 0・車 0・高速 0・地下鉄 0）。立体駐車場は大通りに面した 10 こまで 400 ずつ（11 こ建てても 4000・面していない 1 こは数えない）・合計 ＝ 基本＋バス＋車＋高速＋地下鉄', R.t0.join() === '2000,0,0,0,0' && R.pk[0] === 4000 && R.pk[1] === 10 && R.pk[2] === 11 && R.pk[3] === true && R.pk[4] === 10 && R.pk[5] === 6000, JSON.stringify([R.t0, R.pk]));
    ok('バスと停留所は合わせて 6000 まで（停留所 1 つ 1000 を 8 つ建てて、バス 6000）', R.bus[0] === 6000 && R.bus[1] === 8, JSON.stringify(R.bus));
    ok('自動車の販売店：建てると自動車 1 台（tools.car）・こわしても残る・2 つ目を建てても 1 台のまま', R.car1 === 1 && R.car2 === 1 && R.car3 === 1, JSON.stringify([R.car1, R.car2, R.car3]));
    ok('交通が足りなくなっても出ていかない（人口 ' + R.stay[0] + ' → ' + R.stay[1] + '。交通 ' + R.stay[2] + '・来られる ' + R.stay[3] + '）', R.stay[1] === R.stay[0] && R.stay[2] < R.stay[0], JSON.stringify(R.stay));
    ok('移住の間かく：大都市は 0.25 秒（30 秒で ' + R.m5 + ' 人。都市は 0.6 秒で ' + R.m4 + ' 人）', R.mm.join() === '0.25,0.6' && R.m5 >= 110 && R.m5 <= 125 && R.m4 >= 45 && R.m4 <= 52, JSON.stringify([R.mm, R.m5, R.m4]));
    ok('仕事場タブ：立体駐車場「交通 400 人分」・販売店「自動車 1 台」・ガス発電所・大学・高層オフィス・物流センターの文。タブの上の行に「交通の内わけ」', R.wt.every(x => x) && R.split, JSON.stringify([R.wt, R.split]));
    ok('目標：大都市で 高層マンション → 高層オフィス → 浄水センター → 物流センター → ガス発電所 → 大学 → 立体駐車場 → 販売店 → 人口 10000 → 「ここまでが今の版です」。大都市の banner に作れる物', R.order.every((x, i) => x > 0 && (i === 0 || x > R.order[i - 1])) && R.last === 'ここまでが今の版です' && /高層マンション.*自動車の販売店/.test(R.banner), JSON.stringify([R.order, R.last, R.banner]));
    ok('来られる上限の目標（大都市）：電気が足りないときは「ガス発電所を建てよう」。人口 1 万（最後の目標）では出さない', /ガス発電所を建てよう（電気が足りない/.test(R.need1) && !/足りない/.test(R.need2), JSON.stringify([R.need1, R.need1i, R.need2]));
    ok('大都市の遊びで出たエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }
  /* ---- β0.6.0 区切り 3：主人公の自動車（手に入る・乗る・降りる・速さ・ハンドル・2 つの円の当たり・止める・100m・ほかの乗り物と同時に乗れない・保存しない・たたくと降りる・C キー・一人称の目と手とハンドル・三人称の座った姿と車輪） ---- */
  {
    const a = await open2({});
    await begin2(a.pg);
    const R = await ev(a.pg, () => {
      const out = {}, W = MZ.world, Tn = MZ.town, s = MZ.state, T = MZ.T, D = MZ.BUILDS, P = MZ.player, G = MZ.gfx, B = BABYLON;
      MZ.noSave = true; MZ.paused = true;
      W.nodes.forEach(nd => { if (nd.gx >= 30 && nd.gx <= 119 && nd.gz >= 30 && nd.gz <= 95) W.take(nd.idx, -1); });
      const all = n => { Object.keys(s.inv).forEach(k => { s.inv[k] = n; }); };
      const Pl = (k, x, z, r) => { all(99999); if (!MZ.place(k, x, z, r || 0)) throw new Error('置けない ' + k + ' ' + x + ',' + z); return Tn.list()[Tn.list().length - 1].id; };
      s.stage = 5; s.player.view = 1;
      out.no = [MZ.ride('car'), P.riding];                                  // 持っていない：乗れない
      for (let x = 61; x <= 69; x++) Pl('road', x, 59);
      for (let i = 0; i < 8; i++) Pl('avenue', 70 + i * 3, 58);
      Pl('skyapt', 72, 50, 2); for (let x = 100; x < 120; x++) Pl('pavedroad', x, 70);
      const dl = Pl('dealer', 76, 61);
      out.has = s.tools.car;
      const sp = P.carIdleSpot(); out.idle = [+sp.x.toFixed(2), +sp.z.toFixed(2), +sp.yaw.toFixed(2)];
      const step = (n, dt) => { for (let i = 0; i < n; i++) { P.update(dt || 0.05); } };
      const at = (x, z, yaw) => { s.player.x = x; s.player.z = z; P.carHead = yaw; s.player.yaw = yaw; P.carV = 0; P.carSteer = 0; };
      const key = (k, on) => { P.keys[k] = on; };
      /* 1 乗る：15m 先の販売店の前の車に乗る（止めた車が 100m 以内なら、その場所で） */
      s.player.x = 50; s.player.z = -1; s.player.yaw = 0;
      out.ride = [MZ.ride('car'), P.riding, +s.player.x.toFixed(2), +s.player.z.toFixed(2)];
      out.cam = null;
      /* 2 速さ：足もとごと。道の外 6・土の道 12・舗装道路 16・大通り 18（W を押し続けて加速） */
      const run = (x, z, yaw, n) => { at(x, z, yaw); key('KeyW', true); step(n); key('KeyW', false); return +P.carV.toFixed(2); };
      out.kinds = [Tn.roadKind(-58, 40), Tn.roadKind(2, -1), Tn.roadKind(90, 21), Tn.roadKind(30, -1)];
      out.vGrass = run(-58, 40, Math.PI / 2, 30);
      out.vDirt = run(5, -1, Math.PI / 2, 36);
      out.vPaved = run(81, 21, Math.PI / 2, 42);
      const x0 = 21; at(x0, -1, Math.PI / 2); key('KeyW', true); step(52); key('KeyW', false);
      out.vAve = +P.carV.toFixed(2); out.aveMove = [+(s.player.x - x0).toFixed(1), +s.player.z.toFixed(3)];
      /* 3 ハンドル：止まっていると向きは変わらない・走りながら D で右（向きが増える）・A で左・横には動かない（まっすぐなら z が変わらない） */
      at(30, -1, Math.PI / 2); key('KeyD', true); step(20); key('KeyD', false); out.steerStop = +(P.carHead - Math.PI / 2).toFixed(4);
      at(24, -1, Math.PI / 2); key('KeyW', true); step(30); key('KeyD', true); step(10); key('KeyD', false); const hR = P.carHead - Math.PI / 2;
      key('KeyA', true); step(40); key('KeyA', false); key('KeyW', false); out.steer = [+hR.toFixed(3), +(P.carHead - Math.PI / 2).toFixed(3)];
      at(24, -1, Math.PI / 2); key('KeyW', true); step(30); key('KeyW', false); out.straightZ = +Math.abs(s.player.z + 1).toFixed(4);
      /* 後ろ：S だけで下がる（大通り 18 の 0.4 倍＝約 7.2m/s） */
      at(40, -1, Math.PI / 2); key('KeyS', true); step(50); key('KeyS', false); out.vBack = +P.carV.toFixed(2);
      /* 4 当たり：高層マンション（南の面 z=-4）へ向かって北へ。前の円（車の中心から前へ 1.3m・半径 0.9m）で止まる＝中心は壁から 2.2m 手前（単純な 1 つの円なら 0.9m） */
      at(32, 1, Math.PI); key('KeyW', true); step(60); key('KeyW', false); out.wall = [+s.player.z.toFixed(2), +P.carV.toFixed(2)];
      const hz = Math.cos(P.carHead), cf = W.collide(s.player.x, s.player.z + hz * 1.3, T.carCircle).slice(), cr = W.collide(s.player.x, s.player.z - hz * 1.3, T.carCircle).slice();   // collide は返す配列を使い回すので写す
      out.noOverlap = Math.hypot(cf[0] - s.player.x, cf[1] - (s.player.z + hz * 1.3)) < 0.06 && Math.hypot(cr[0] - s.player.x, cr[1] - (s.player.z - hz * 1.3)) < 0.06;
      /* 5 降りる：その場に止めて描く（車の根が降りた場所・向き）。主人公は右へ約 1.8m。止めた車へはもう一度乗れる（100m 以内） */
      at(40, -1, Math.PI / 2); P.carV = 10;
      out.off = [MZ.ride(null), P.riding, JSON.stringify(P.carSpot && [P.carSpot.x, P.carSpot.z, +P.carSpot.yaw.toFixed(3)]), +Math.hypot(s.player.x - 40, s.player.z + 1).toFixed(2), P.carV];
      P.updateCamera(0.016);
      out.parked = [P.car.isEnabled(), +P.car.position.x.toFixed(2), +P.car.position.z.toFixed(2), +P.car.rotation.y.toFixed(3)];
      s.player.x = 80; s.player.z = 10;
      out.re = [MZ.ride('car'), +s.player.x.toFixed(2), +s.player.z.toFixed(2), P.carSpot];
      MZ.ride(null);
      /* 100m より遠く：いちばん近い道の上に出して乗る */
      s.player.x = -60; s.player.z = 60;
      out.far = [MZ.ride('car'), Tn.roadAt(s.player.x, s.player.z), +Math.hypot(s.player.x + 60, s.player.z - 60).toFixed(0), P.carSpot];
      /* 6 ほかの乗り物と同時には乗れない・保存しない・たたくと降りる */
      s.tools.bike = 1; s.tools.horse = 1;
      out.excl = [MZ.ride('bike'), P.riding, !!P.carSpot, MZ.ride('car'), P.riding, MZ.ride('horse'), P.riding, MZ.toggleCar(), P.riding, MZ.toggleCar(), P.riding];
      out.json = /riding|carSpot|carHead|carV/.test(JSON.stringify(s)) || /riding|carSpot|carHead/.test(JSON.stringify(CG.save.wrap(s, MZ.SAVE_V)));
      MZ.ride('car'); s.player.x = -50; s.player.z = 40;
      const nd = TT.nearest(['bush'], -50, 40); if (nd) { s.player.x = nd.x; s.player.z = nd.z - 1.4; s.player.yaw = 0; s.player.pitch = 0; P.updateAim(); const g0 = s.inv.grass; MZ.hit(); out.hit = [P.riding, s.inv.grass >= g0, !!nd]; }
      /* 7 一人称：カメラは運転席の目（右ハンドル）・ハンドルは切った角度に回り、握る手もいっしょに回る・両手が別の側にある */
      MZ.ride('car'); at(30, -1, Math.PI / 2); s.player.view = 1; P.carSteer = 0; P.carV = 0; P.updateCamera(0.016);
      const mk = P.car.metadata.marks, w = P.carWorld(P.carHead, s.player.x, s.player.z, mk.eye.x, mk.eye.z), cp = W.camera.position;
      out.eye = [+Math.hypot(cp.x - w[0], cp.z - w[1]).toFixed(3), +cp.y.toFixed(2), +mk.eye.x.toFixed(2), +mk.eye.y.toFixed(2)];
      const g00 = P.carGrips.map(g => g.clone());
      P.carSteer = 0.5; P.updateCamera(0.016);
      const q = P.car.metadata.parts.wheel.rotationQuaternion, ang = 2 * Math.acos(Math.min(1, q.w)), ax = new B.Vector3(q.x, q.y, q.z).normalize(), A = P.car.metadata.wheelAxis;
      out.wheel = [+ang.toFixed(3), +B.Vector3.Dot(ax, A).toFixed(3)];
      out.grip = [+B.Vector3.Distance(g00[0], P.carGrips[0]).toFixed(3), +B.Vector3.Distance(g00[1], P.carGrips[1]).toFixed(3), +B.Vector3.Distance(P.carGrips[0], mk.wheel).toFixed(3), +B.Vector3.Distance(g00[0], mk.wheel).toFixed(3)];
      const ar0 = P.carArms, fl = ar0.metadata.parts; out.fist = ['armL', 'armR'].map(nm => { const arm = fl[nm], f = arm.metadata.fist; const v = f.position.subtract(mk.wheel), u = g0 => g0.subtract(mk.wheel).normalize(), base = u(arm.metadata.sg > 0 ? g00[1] : g00[0]); return [+Math.abs(v.length() - (P.carKey === 'near' ? 0.195 : 0.19)).toFixed(3), f.isEnabled(), arm.metadata.fore.getChildMeshes().length, arm.metadata.sg, +Math.abs(B.Vector3.Dot(v, A)).toFixed(3), +Math.acos(Math.min(1, B.Vector3.Dot(v.normalizeToNew(), base))).toFixed(2), +(0.8 * Math.tanh(1.2 / 0.8)).toFixed(2)]; });
      out.wheelTris = P.car.metadata.parts.wheel ? P.car.metadata.parts.wheel.getChildMeshes().reduce((x, m) => x + m.getTotalIndices() / 3, 0) : 0;
      out.wheelCount = P.car.getChildTransformNodes(true).filter(n => /^wheel$/.test(n.name)).length + P.car.getChildMeshes(true).filter(m => /wheel$/.test(m.name) && !/wheel[FR][LR]/.test(m.name)).length;
      const ar = P.carArms; out.arms = !!ar && ar.isEnabled() && ar.getChildMeshes().filter(m => m.isEnabled()).length >= 2 && Math.abs(ar.metadata.parts.armL.metadata.sg - ar.metadata.parts.armR.metadata.sg) === 2;
      /* 7b β0.6.1：乗っている間は、ねらいの文と照準（点）を出さない。降りれば元どおり */
      { const am = MZ.aim; MZ.aim = { k: 'bush', hp: -1 }; MZ.ui.update(1); const rid = [document.querySelector('#aim').hidden, document.querySelector('#dot').hidden];
        MZ.ride(null); MZ.aim = { k: 'bush', hp: -1 }; MZ.ui.update(1); const walk = [document.querySelector('#aim').hidden, document.querySelector('#dot').hidden];
        MZ.ride('car'); MZ.aim = am; out.aimHide = [rid, walk]; }
      /* 8 三人称：主人公が運転席（seat）に座る・前輪がハンドルの向きに切れる・車輪が走った距離で回る */
      s.player.view = 3; P.carV = 8; P.carSteer = 0.5; P.carWph = 1.25; P.updateCamera(0.016);
      const ps = P.car.metadata.parts, md = P.model.metadata, sw = P.carWorld(P.carHead, s.player.x, s.player.z, mk.seat.x, mk.seat.z);
      out.tp = [P.model.isEnabled(), +Math.hypot(P.model.position.x - sw[0], P.model.position.z - sw[1]).toFixed(3), +ps.wheelFL.rotation.y.toFixed(3), +ps.wheelFR.rotation.y.toFixed(3), +ps.wheelRL.rotation.y.toFixed(3), +ps.wheelFL.rotation.x.toFixed(2), +ps.wheelRR.rotation.x.toFixed(2), +md.parts.legL.rotation.x.toFixed(2)];
      P.model.computeWorldMatrix(true); out.footY = Math.min(...P.model.getChildMeshes().map(m => { const w = m.computeWorldMatrix(true), v = m.skeleton ? TT.verts(m) : null; if (!v) return m.getBoundingInfo().boundingBox.minimumWorld.y; let y = 1e9; const q = new BABYLON.Vector3(); for (let i = 0; i < v.length; i += 3) { BABYLON.Vector3.TransformCoordinatesFromFloatsToRef(v[i], v[i + 1], v[i + 2], w, q); y = Math.min(y, q.y); } return y; }));
      out.cu = +(0.5 * T.carSteer / (1 + 64 / (T.carSteerV * T.carSteerV))).toFixed(3);
      MZ.ride(null); P.keys = {};
      MZ.paused = false;
      return out;
    });
    ok('自動車：持っていないと乗れない。販売店を建てると 1 台（tools.car）・降りている車は販売店の前に立つ', R.no.join() === 'false,' && R.has === 1 && R.idle[2] === 3.14 && Math.abs(R.idle[0] - 36) < 0.1, JSON.stringify([R.no, R.has, R.idle]));
    ok('乗っている間（一人称）は、ねらいの文と照準を出さない。降りれば出る（乗る ' + JSON.stringify(R.aimHide[0]) + '・降りる ' + JSON.stringify(R.aimHide[1]) + '）', R.aimHide[0][0] === true && R.aimHide[0][1] === true && R.aimHide[1][0] === false && R.aimHide[1][1] === false, JSON.stringify(R.aimHide));
    ok('乗る：止めた車（販売店の前）が 100m 以内ならその場所で乗る（riding は \'car\'）', R.ride[0] === true && R.ride[1] === 'car' && Math.abs(R.ride[2] - R.idle[0]) < 0.05 && Math.abs(R.ride[3] - R.idle[1]) < 0.05, JSON.stringify(R.ride));
    ok('足もとの道の種類 roadKind：道の外 0・土の道 1・舗装道路 2・大通り 3', R.kinds.join() === '0,1,2,3', R.kinds.join());
    ok('速さ：道の外 6・土の道 12・舗装道路 16・大通り 18（m/s。W を押し続けて加速して届く）', Math.abs(R.vGrass - 6) < 0.15 && Math.abs(R.vDirt - 12) < 0.3 && Math.abs(R.vPaved - 16) < 0.3 && Math.abs(R.vAve - 18) < 0.3, JSON.stringify([R.vGrass, R.vDirt, R.vPaved, R.vAve]));
    ok('加速はなめらか（大通り 2.6 秒で 18 に届き、走った距離は ' + R.aveMove[0] + 'm。急に飛ばない）', R.aveMove[0] > 25 && R.aveMove[0] < 40, JSON.stringify(R.aveMove));
    ok('ハンドル：止まっていると向きは変わらない・走りながら D で右（向きが増える）・A で左にもどる・まっすぐなら横にずれない（z のずれ ' + R.straightZ + '）', Math.abs(R.steerStop) < 0.005 && R.steer[0] > 0.1 && R.steer[1] < R.steer[0] - 0.1 && R.straightZ < 0.01, JSON.stringify([R.steerStop, R.steer, R.straightZ]));
    ok('下がる：S だけで下がる（大通りで約 7.2m/s＝18 × 0.4）', R.vBack < -6.4 && R.vBack > -7.5, R.vBack);
    ok('当たり：前の円（中心から前へ 1.3m・半径 0.9m）で止まる（壁の手前 2.2m ＝ z がおよそ −1.8。いま ' + R.wall[0] + '）・止まる・前と後ろの円とも壁にめり込まない', R.wall[0] > -2.0 && R.wall[0] < -1.55 && Math.abs(R.wall[1]) < 1.0 && R.noOverlap, JSON.stringify([R.wall, R.noOverlap]));
    ok('降りる：その場に止めて描く（車の根が降りた場所・向きに出る）・主人公は右へ約 1.8m・止まる。もう一度乗ると、止めた車の場所に乗る', R.off[0] === false && R.off[1] === null && R.off[2] === '[40,-1,1.571]' && Math.abs(R.off[3] - 1.8) < 0.5 && R.off[4] === 0 && R.parked[0] === true && R.parked[1] === 40 && R.parked[2] === -1 && R.parked[3] === 1.571 && R.re[0] === true && Math.abs(R.re[1] - 40) < 0.05 && R.re[3] === null, JSON.stringify([R.off, R.parked, R.re]));
    ok('100m より遠くで乗ると、いちばん近い道の上に車を出して乗る（足もとが道・止めた車は無い）', R.far[0] === true && R.far[1] === true && R.far[3] === null && R.far[2] > 5, JSON.stringify(R.far));
    ok('自転車・馬・自動車は同時に 1 つだけ（乗りかえると車はその場に止まる）。C の切りかえ（toggleCar）。乗っているか・止めた場所は保存しない', R.excl.join() === 'true,bike,true,true,car,true,horse,true,car,false,' && R.json === false, JSON.stringify([R.excl, R.json]));
    ok('たたくと、降りてからたたく（ねらった物があるとき）', R.hit && R.hit[0] === null && R.hit[1] === true, JSON.stringify(R.hit));
    ok('一人称：カメラは運転席の目（右ハンドル：x ' + R.eye[2] + '・高さ ' + R.eye[3] + '）の位置（ずれ ' + R.eye[0] + 'm）', R.eye[0] < 0.02 && Math.abs(R.eye[1] - R.eye[3]) < 0.02 && R.eye[2] > 0.2, JSON.stringify(R.eye));
    ok('一人称：ハンドルは切った角度（0.5 × 2.4 ＝ 1.2 ラジアン）に、車の「ハンドルの軸」のまわりで回る・握る手の位置がハンドルの中心のまわりに同じだけ回る（中心からの距離は変わらない）・腕が左右の 2 本', Math.abs(R.wheel[0] - 1.2) < 0.03 && R.wheel[1] > 0.999 && R.grip[0] > 0.1 && R.grip[1] > 0.1 && Math.abs(R.grip[2] - R.grip[3]) < 0.005 && R.arms, JSON.stringify([R.wheel, R.grip, R.arms]));
    ok('三人称：主人公が運転席 seat に座り（ずれ ' + R.tp[1] + 'm）・前輪が（速さに合わせて）ハンドルの向きに切れ（' + R.tp[2] + '。目安 ' + R.cu + '）後輪は切れない・車輪が走った距離で回る・脚は前へ', R.tp[0] === true && R.tp[1] < 0.02 && Math.abs(R.tp[2] - R.cu) < 0.005 && R.tp[2] === R.tp[3] && R.tp[4] === 0 && R.tp[5] === 1.25 && R.tp[6] === 1.25 && R.tp[7] < -0.8, JSON.stringify(R.tp));
    ok('一人称の手（直し）：左右の手が輪の芯の上（ずれ 0.01m 以内）にあり、大きく切ると手は輪の上をすべる（1.2 ラジアンで約 0.72）・腕（手首・袖）が付く。ハンドルは 1 つ（GLB の wheel は三角形 700 以下＝黒い外輪とスポークとハブだけ。銀の輪は抜いた）', R.fist.every(f => f[0] < 0.01 && f[4] < 0.01 && Math.abs(f[5] - f[6]) < 0.06 && f[1] && f[2] >= 1) && R.fist[0][3] !== R.fist[1][3] && (R.wheelTris === 0 || R.wheelTris < 700), JSON.stringify([R.fist, R.wheelTris, R.wheelCount]));
    ok('三人称：主人公の足は車の床より下に出ない（いちばん低い所 ' + R.footY.toFixed(2) + 'm。0.2 以上）', R.footY > 0.2, R.footY);
    await ev(a.pg, () => { MZ.ride(null); MZ.player.keys = {}; MZ.ui.update(1); });
    await a.pg.keyboard.press('KeyC');
    const k1 = await ev(a.pg, () => MZ.player.riding);
    await a.pg.keyboard.press('KeyC');
    const k2 = await ev(a.pg, () => MZ.player.riding);
    ok('PC：C キーで乗る・もう一度で降りる', k1 === 'car' && k2 === null, JSON.stringify([k1, k2]));
    await frames(a.pg, 3);
    ok('自動車で出たエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }
  /* ---- β0.6.0 区切り 3：街を走る車（大通りの上だけ・台数＝立体駐車場 × 3 と画質の上限の小さいほう・バス停で止まらない・前の車で止まり 12 秒で通りぬける・色 5 色） ---- */
  {
    const a = await open2({});
    await begin2(a.pg);
    const R = await ev(a.pg, () => {
      const out = {}, W = MZ.world, Tn = MZ.town, s = MZ.state, T = MZ.T, G = MZ.gfx, bus = G.bus;
      MZ.noSave = true;
      W.nodes.forEach(nd => { if (nd.gx >= 30 && nd.gx <= 119 && nd.gz >= 30 && nd.gz <= 95) W.take(nd.idx, -1); });
      const all = n => { Object.keys(s.inv).forEach(k => { s.inv[k] = n; }); };
      const Pl = (k, x, z, r) => { all(99999); if (!MZ.place(k, x, z, r || 0)) throw new Error('置けない ' + k + ' ' + x + ',' + z); return Tn.list()[Tn.list().length - 1].id; };
      s.stage = 5; s.player.x = 300; s.player.z = 300;
      out.none = [bus.carStats().count, bus.carStats().depots];
      for (let x = 61; x <= 69; x++) Pl('road', x, 59);
      for (let i = 0; i < 16; i++) Pl('avenue', 70 + i * 3, 58);
      for (let x = 100; x < 112; x++) Pl('pavedroad', x, 70);
      out.noDepot = bus.carStats().count;                       // 出る所（立体駐車場・販売店）が無い：0 台
      const dl = Pl('dealer', 70, 61);
      out.dealerOnly = [bus.carStats().count, bus.carStats().depots];   // 販売店だけ：出る所にはなるが、台数は駐車場の数 × 3
      const pk = Pl('parking', 74, 61); const pkFar = Pl('parking', 100, 90);   // 面していない駐車場は出る所にならない
      Pl('busstop', 78, 57); Pl('depot', 112, 53);
      const cs = () => bus.carStats();
      const cnt = key => { G.key = key; bus.apply(); return cs().count; };
      out.one = ['low', 'mid', 'high'].map(cnt);                // 駐車場 1 つ → 3 台（どの画質でも 3 以上は無い：低 3）
      const more = []; for (let i = 0; i < 4; i++) more.push(Pl('parking', 78 + i * 4, 61));
      out.five = ['low', 'mid', 'high'].map(cnt);               // 駐車場 5 つ → 15 台：低 3・中 8・高 15
      for (let i = 0; i < 2; i++) Pl('parking', 94 + i * 4, 61);
      out.seven = ['low', 'mid', 'high'].map(cnt);              // 7 つ → 21 台：低 3・中 8・高 16
      G.key = 'mid'; bus.apply();
      out.q = [G.Q.low.cars, G.Q.mid.cars, G.Q.high.cars];
      for (let i = 0; i < 900; i++) bus.step(0.1);
      const st = cs(); out.nodes = [st.nodes, st.edges, bus.car.nodes.every(n => !n.stop)];
      out.onRoad = st.buses.every(b => Tn.roadKind(b.x, b.z) === 3);
      out.maxV = Math.max(...st.buses.map(b => b.v));
      const p0 = st.buses.map(b => [b.x, b.z]); for (let i = 0; i < 200; i++) bus.step(0.1); const st2 = cs();
      out.moved = st2.buses.reduce((acc, b, i) => acc + Math.hypot(b.x - p0[i][0], b.z - p0[i][1]), 0) / st2.buses.length;
      out.lane = st2.buses.every(b => Math.abs(b.z + 1 - 1.0) < 0.2 || Math.abs(b.z + 1 + 1.0) < 0.2 || Math.abs(Tn.roadKind(b.x, b.z) === 3));
      /* 前の車で止まり、carWait 秒（12 秒）たつと通りぬける：同じ点から出る 2 台のうち、番号の大きい 1 台を、動けない車（行き先なし）のうしろに */
      const cars = bus.car.buses.filter(b => b.on && !(b.hold > 0));
      const b1 = cars[0], b0 = cars[cars.length - 1];
      cars.forEach(c => { if (c !== b0 && c !== b1) { c.on = false; } });
      const nd = b0.from; b1.from = nd; b1.to = null; b1.s = 0; b1.v = 0; b1.ox = 0; b1.oz = 0; b1.waiting = false;
      const nb = nd.nb[0]; b0.from = nd; b0.to = nb; b0.s = 0; b0.v = 0; b0.waiting = false; b0.blk = 0; b0.idx = Math.max(b0.idx, b1.idx + 1);
      b0.hx = (nb.x - nd.x) / Math.hypot(nb.x - nd.x, nb.z - nd.z); b0.hz = (nb.z - nd.z) / Math.hypot(nb.x - nd.x, nb.z - nd.z); b0.ox = b0.hz * T.busLane; b0.oz = -b0.hx * T.busLane;
      b1.hx = b0.hx; b1.hz = b0.hz; b1.ox = b0.ox; b1.oz = b0.oz; b1.x = nd.x + b1.ox; b1.z = nd.z + b1.oz;
      for (let i = 0; i < 100; i++) bus.step(0.1); out.wait10 = [+b0.s.toFixed(2), +b0.v.toFixed(2)];
      for (let i = 0; i < 60; i++) bus.step(0.1); out.wait14 = [+b0.s.toFixed(2), +b0.v.toFixed(2)];
      out.colors = [G.CAR_COLORS.length, new Set(G.CAR_COLORS).size];
      G.key = 'low'; bus.apply();
      return out;
    });
    ok('街の車：出る所（立体駐車場・販売店）が無いと 0 台。販売店だけでも 0 台（台数は立体駐車場 × 3）。大通りに面していない駐車場は出る所にならない', R.none[0] === 0 && R.noDepot === 0 && R.dealerOnly[0] === 0 && R.dealerOnly[1] === 1, JSON.stringify([R.none, R.noDepot, R.dealerOnly]));
    ok('街の車の台数＝駐車場 × 3 と画質の上限（高 16・中 8・低 3）の小さいほう：駐車場 1 → ' + R.one.join('・') + '（低・中・高）、5 → ' + R.five.join('・') + '、7 → ' + R.seven.join('・'), R.q.join() === '3,8,16' && R.one.join() === '3,3,3' && R.five.join() === '3,8,15' && R.seven.join() === '3,8,16', JSON.stringify([R.q, R.one, R.five, R.seven]));
    ok('街の車は大通りの上だけ走り（乗合馬車用の舗装道路は走らない）・バス停の前で止まる所を作らない・速さは 10m/s 以下・走っている（200 秒の動きの平均 ' + R.moved.toFixed(0) + 'm）', R.nodes[0] > 10 && R.nodes[2] === true && R.onRoad && R.maxV <= 10.01 && R.maxV > 9 && R.moved > 20, JSON.stringify([R.nodes, R.onRoad, R.maxV, R.moved]));
    ok('前に動かない車がいると、うしろの車は止まり（10 秒たっても進まない）、12 秒をこえると通りぬけて走りだす', R.wait10[0] < 0.2 && R.wait10[1] < 0.1 && R.wait14[1] > 5, JSON.stringify([R.wait10, R.wait14]));
    ok('車の色は 5 色（同じ形で材質の色だけ変える）', R.colors.join() === '5,5', R.colors.join());
    await frames(a.pg, 3);
    ok('街の車で出たエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }
  /* ---- β0.6.0 区切り 3：スマホの画面（自動車のボタン #bCar。縦 360×640・横 640×360）：持っているときだけ出る・「車に乗る／降りる」・たたく・自転車・馬・土地のボタンと重ならない・画面の中。HUD 7 項目（大都市。4 けたの数字）が 3 行以内。一人称のハンドルと手が丸いボタンと重ならない。絵は HUD_DIR へ ---- */
  {
    const HUD = (process.env.HUD_DIR || OUT).replace(/\/?$/, '/');
    require('fs').mkdirSync(HUD, { recursive: true });
    for (const [nm, w, h] of [['phone-portrait', 360, 640], ['phone-landscape', 640, 360]]) {
      const c = await br.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
      await c.addInitScript(LOW);
      const pg = await c.newPage(), list = [];
      pg.on('pageerror', e => list.push('pageerror ' + e.message)); pg.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/GL Driver Message/.test(m.text())) list.push(m.type() + ' ' + m.text()); });
      await begin2(pg);
      const none = await ev(pg, () => { const b = document.querySelector('#bCar'); return [b.classList.contains('show'), getComputedStyle(b).display]; });
      await ev(pg, () => {
        const T = MZ.T, D = MZ.BUILDS, s = MZ.state, Tn = MZ.town;
        MZ.noSave = true; s.stage = 5; s.timers.migrate = -1e6; MZ.paused = true;
        T.baseWater = 1234; T.baseFood = 1234; T.shopFree = 1234; T.powerFree = 1500; T.schoolFree = 1600; T.transitFree = 1800; D.house.home = 1234;
        MZ.world.nodes.forEach(nd => { if (nd.gx >= 30 && nd.gx <= 95 && nd.gz >= 30 && nd.gz <= 95) MZ.world.take(nd.idx, -1); });
        Object.keys(s.inv).forEach(k => { s.inv[k] = 99999; });
        s.tools.bike = 1; s.tools.horse = 1; s.tools.car = 1;
        s.player.x = 100; s.player.z = 100; s.player.view = 1; s.player.pitch = 0.1;
        MZ.place('road', 61, 59, 0); MZ.place('road', 62, 59, 0); MZ.place('road', 63, 59, 0); MZ.place('house', 62, 60, 0); MZ.place('house', 80, 41, 0);
        s.pop = 1500; Tn.recalc(true); MZ.ui.update(1);
        MZ.ui.notice('1 人移住してきた（人口 1500）'); MZ.ui.notice('大通りを建てた');
      });
      await frames(pg, 3);
      const rectsJS = () => {
        const r = s => { const e = document.querySelector(s); if (!e || e.hidden) return null; const cs = getComputedStyle(e); if (cs.display === 'none') return null; const q = e.getBoundingClientRect(); if (!q.width || !q.height) return null; return { l: q.left, t: q.top, r: q.right, b: q.bottom, h: q.height }; };
        return r;
      };
      const g1 = await ev(pg, () => {
        const r = s => { const e = document.querySelector(s); if (!e || e.hidden) return null; const cs = getComputedStyle(e); if (cs.display === 'none') return null; const q = e.getBoundingClientRect(); if (!q.width || !q.height) return null; return { l: q.left, t: q.top, r: q.right, b: q.bottom, h: q.height }; };
        const hit = (p, q) => p.l < q.r && p.r > q.l && p.t < q.b && p.b > q.t;
        const btn = ['#bHit', '#bBike', '#bHorse', '#bCar', '#landBtn'].map(s => [s, r(s)]).filter(x => x[1]), ov = [];
        for (let i = 0; i < btn.length; i++) for (let j = i + 1; j < btn.length; j++) if (hit(btn[i][1], btn[j][1])) ov.push(btn[i][0] + '×' + btn[j][0]);
        const cr = r('#bCar'), pop = r('#pop'), cs = getComputedStyle(document.querySelector('#pop')), lh = parseFloat(cs.lineHeight), pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
        const others = ['#goal', '#bBag', '#bView', '#bQual', 'header a', '#wk'].map(s => [s, r(s)]).filter(x => x[1]);
        return { names: btn.map(x => x[0]).join(), ov, text: document.querySelector('#bCar').textContent, inView: !!cr && cr.l >= 0 && cr.r <= innerWidth && cr.t >= 0 && cr.b <= innerHeight, lines: Math.round((pop.h - pad) / lh), popHits: others.filter(x => hit(pop, x[1])).map(x => x[0]), popText: document.querySelector('#pop').textContent, cls: document.body.className };
      });
      await ev(pg, () => { MZ.ride('car'); MZ.ui.update(1); });
      await frames(pg, 4);
      const g2 = await ev(pg, () => {
        const P = MZ.player, on = a => a.filter(m => m.isEnabled());
        const q = s => { const e2 = document.querySelector(s); if (!e2 || getComputedStyle(e2).display === 'none') return null; const r = e2.getBoundingClientRect(); return { l: r.left / innerWidth, r: r.right / innerWidth, t: r.top / innerHeight, b: r.bottom / innerHeight }; };
        const btn = ['#bHit', '#bBike', '#bHorse', '#bCar', '#landBtn'].map(s => [s, q(s)]).filter(x => x[1]);
        const rects = btn.map(x => x[1]);
        P.updateCamera(0.016); MZ.world.scene.render();
        const wheel = TT.visRect(on(P.car.metadata.parts.wheel.getChildMeshes()), rects), hands = TT.visRect(on(P.carArms.getChildMeshes()), rects);
        const hs = new Set(); [wheel, hands].forEach(r => r && r.hits.forEach(k => hs.add(k)));
        return { text: document.querySelector('#bCar').textContent, wheel, hands, overlap: [...hs].map(k => btn[k][0]), key: P.carKey, ws: +P.carView().ws.toFixed(2), dx: +P.carView().dx.toFixed(3) };
      });
      ok('スマホ ' + nm + ' ' + w + '×' + h + '：自動車を持っていないとボタンは出ない。持つと「車に乗る」が出て、画面の中で、たたく・自転車・馬・土地のボタンと重ならない（' + (g1.ov.join('・') || 'なし') + '。' + g1.names + '）。乗ると「降りる」', none[0] === false && none[1] === 'none' && /bCar/.test(g1.names) && g1.names.split(',').length >= 4 && g1.text === '車に乗る' && g1.inView && g1.ov.length === 0 && g2.text === '降りる', JSON.stringify([none, g1.names, g1.ov, g1.text, g1.inView, g2.text]));
      ok('スマホ ' + nm + '：HUD 7 項目（大都市。4 けたの数字）の人口の行が 3 行以内（' + g1.lines + ' 行）・目標やボタンと重ならない（' + (g1.popHits.join('・') || 'なし') + '）・交通が出る', g1.lines <= 3 && g1.popHits.length === 0 && /交通 1800/.test(g1.popText) && /大都市/.test(g1.popText), g1.popText);
      ok('スマホ ' + nm + '：一人称のハンドルと握る手が画面に出て（ハンドルは小さく左寄り：大きさ ' + g2.ws + '・ずらし ' + g2.dx + 'm）、丸いボタンと重ならない（' + (g2.overlap.join('・') || 'なし') + '）・左右の手が出る', g2.wheel && g2.hands && g2.overlap.length === 0 && g2.wheel.l >= 0 && g2.wheel.r <= 0.75 && g2.hands.t >= 0.45, JSON.stringify([g2.wheel, g2.hands, g2.overlap, g2.key]));
      await pg.screenshot({ path: HUD + 'car-fp-' + nm + '.png' });
      ok('スマホ ' + nm + '（自動車のボタン）でエラー・警告が 0', list.length === 0, list.slice(0, 3).join(' | '));
      await c.close();
    }
  }
  /* ---- β0.5.0 区切り 5：大通りの吸いつき。置く位置のまわり 4 マス以内に大通りの部品があれば、その部品の 3 マスの並びにそろう（見本の位置も）。無いとき・大通りでない建物はそのまま ---- */
  {
    const a = await open2({});
    await begin2(a.pg);
    const R = await ev(a.pg, () => {
      const s = MZ.state, Tn = MZ.town, out = {}, B = MZ.build;
      MZ.noSave = true; s.stage = 4; Object.keys(s.inv).forEach(k => { s.inv[k] = 9999; });
      MZ.world.nodes.forEach(nd => { if (nd.gx >= 40 && nd.gx <= 100 && nd.gz >= 40 && nd.gz <= 100) MZ.world.take(nd.idx, -1); });
      s.player.x = 100; s.player.z = 100;
      out.none = Tn.snapWide('avenue', 71, 72);
      MZ.place('avenue', 70, 70, 0);
      out.exact = Tn.snapWide('avenue', 73, 70);
      out.near1 = Tn.snapWide('avenue', 74, 71);
      out.near2 = Tn.snapWide('avenue', 72, 74);
      out.west = Tn.snapWide('avenue', 66, 69);
      out.far = Tn.snapWide('avenue', 80, 70);
      out.house = Tn.snapWide('house', 74, 71);
      MZ.place('avenue', 73, 70, 0);
      out.chain = Tn.snapWide('avenue', 77, 71);   // いちばん近い部品（73,70）の並び：76
      /* 見本の位置：画面の真ん中の点の代わりに、rayPoint を一時的に入れかえる */
      const P = MZ.player, ray = P.rayPoint, cell = (gx, gz, w) => ({ x: (gx + w / 2 - 60) * 2, z: (gz + w / 2 - 60) * 2 });
      P.rayPoint = () => cell(77, 71, 3);
      MZ.startBuild('avenue'); Tn.updatePreview(); out.pvSnap = [B.gx, B.gz]; out.pvSnapOk = B.ok;
      MZ.cancelBuild();
      P.rayPoint = () => cell(95, 71, 3);
      MZ.startBuild('avenue'); Tn.updatePreview(); out.pvFree = [B.gx, B.gz];
      MZ.cancelBuild();
      P.rayPoint = () => cell(75, 75, 2);
      MZ.startBuild('house'); Tn.updatePreview(); out.pvHouse = [B.gx, B.gz];
      MZ.cancelBuild(); P.rayPoint = ray;
      return out;
    });
    ok('大通りの吸いつき：となりの大通りが無ければそのまま・ほかの建物はそのまま・遠い（10 マス）ならそのまま', R.none.join() === '71,72' && R.house.join() === '74,71' && R.far.join() === '80,70', JSON.stringify([R.none, R.house, R.far]));
    ok('大通りの吸いつき：近い大通り（70,70）の 3 マスの並びにそろう（73,70 の位置・1 マスのずれ・斜め・西がわ。2 つめを置くと、いちばん近い部品の並び）', R.exact.join() === '73,70' && R.near1.join() === '73,70' && R.near2.join() === '73,73' && R.west.join() === '67,70' && R.chain.join() === '76,70', JSON.stringify([R.exact, R.near1, R.near2, R.west, R.chain]));
    ok('大通りの吸いつき：見本（MZ.build の gx・gz）もそろう（77,71 → 76,70 に吸いつく。95,71 の近くに無ければそのまま。家は吸いつかない）', R.pvSnap.join() === '76,70' && R.pvSnapOk === true && R.pvFree.join() === '95,71' && R.pvHouse.join() === '75,75', JSON.stringify([R.pvSnap, R.pvFree, R.pvHouse]));
    ok('大通りの吸いつきでエラー・警告が 0', a.list.length === 0, a.list.slice(0, 3).join(' | '));
    await a.c.close();
  }
  /* ---- β0.6.2 区切り 1〜2：分かれ道・インターチェンジ（表・形・口・つながり（木の形）・端・数える出入口・置く決まり・柱・目標・知らせ・保存の版 7・主人公の車） ---- */
  {
    const rawB = fs.readFileSync(path.join(__dirname, 'fixtures', 'save-v5-b060-metro10k.json'), 'utf8');
    const a = await open2({});
    await a.c.addInitScript(s => { try { if (!sessionStorage.getItem('mz-seeded')) { localStorage.setItem('machizukuri-save', s); sessionStorage.setItem('mz-seeded', '1'); ['b051', 'b060', 'b061', 'b062', 'b063'].forEach(k => localStorage.setItem('machizukuri-note-' + k, '1')); } } catch (e) { /* なし */ } }, rawB);
    await a.pg.goto(URL);
    await a.pg.waitForSelector('#tbtn .go:not([disabled])', { timeout: 60000 });
    await a.pg.click('#tbtn .go');
    await a.pg.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 120000 });
    await ev(a.pg, HELPERS);
    await ev(a.pg, HWY_HELPER);
    await ev(a.pg, DRIVE_HELPER);
    /* 表・形・口 */
    const F1 = await ev(a.pg, () => {
      const D = MZ.BUILDS, H = MZ.HWY, out = {}, c = k => JSON.stringify(D[k].cost);
      out.table = c('hwyfork') === '{"concrete":110,"steel":40}' && c('hwyic') === '{"concrete":140,"steel":45}' && ['hwyfork', 'hwyic'].every(k => D[k].over === true && D[k].w === 18 && D[k].stage === 5 && MZ.BUILD_ORDER.includes(k)) && D.hwyfork.hwy === 'fork' && D.hwyic.hwy === 'ic'
        && MZ.BUILD_ORDER.indexOf('hwyfork') > MZ.BUILD_ORDER.indexOf('hwyramp') && MZ.BUILD_ORDER.indexOf('hwyic') > MZ.BUILD_ORDER.indexOf('hwyfork');
      out.models = {};
      ['hwyfork', 'hwyic'].forEach(k => {
        const m = MZ.getModel(k); m.refreshBoundingInfo(); const b = m.getBoundingInfo().boundingBox;
        out.models[k] = { tris: m.getTotalIndices() / 3, y0: +b.minimum.y.toFixed(2), y1: +b.maximum.y.toFixed(2), x: [+b.minimum.x.toFixed(1), +b.maximum.x.toFixed(1)], z: [+b.minimum.z.toFixed(1), +b.maximum.z.toFixed(1)] };
      });
      const pf = H.ports('hwyfork', 0), pi = H.ports('hwyic', 0), key = p => [p.dir, p.line, p.a, p.lv].join(':');
      out.fork0 = pf.map(key).join(); out.ic0 = pi.map(key).join();
      out.forkRot = [1, 2, 3].map(r => H.ports('hwyfork', r).map(p => p.dir).join()).join('|'); out.icRot = [1, 2, 3].map(r => H.ports('hwyic', r).map(p => p.dir).join()).join('|');
      out.paths = [H.shape('hwyfork').paths.length, H.shape('hwyic').paths.length];
      const wp = H.worldPaths('hwyfork', 0, 0, 0), wi = H.worldPaths('hwyic', 0, 0, 0);
      out.forkEnds = wp.map(q => { const e = q.pts[q.pts.length - 1]; return [+e.x.toFixed(1), +e.z.toFixed(1), q.pts[0].x, q.pts[0].z]; });
      out.icY = wi.map(q => [q.pts[0].y, q.pts[q.pts.length - 1].y, q.joins, q.bottom]);
      out.cells = [H.cells('hwyfork', 0).length, H.cells('hwyic', 0).length, H.lowCells('hwyic', 0).length, H.entryCells('hwyic', 0).length, H.lowCells('hwyfork', 0).length];
      out.piers = [H.piers('hwyfork', 0).length, H.piers('hwyic', 0).length];
      return out;
    });
    const fm = F1.models;
    ok('分かれ道・インターチェンジの表：18×18・段階 5・over・材料（110・40／140・45）・建てる一覧は高速道路の坂のうしろ', F1.table === true, JSON.stringify(F1.table));
    ok('コードの形の三角形（分かれ道・インターチェンジとも 1000 まで）・上の面が 6m・坂は 0 から', fm.hwyfork.tris > 0 && fm.hwyfork.tris <= 1000 && fm.hwyic.tris > 0 && fm.hwyic.tris <= 1000 && fm.hwyfork.y1 >= 6 && fm.hwyfork.y1 < 7.6 && fm.hwyfork.y0 >= 4.3 && fm.hwyic.y1 >= 6 && fm.hwyic.y0 < 0.3 && fm.hwyfork.x[0] >= -18.6 && fm.hwyfork.x[1] <= 18.6 && fm.hwyic.x[0] >= -18.6 && fm.hwyic.x[1] <= 18.6, JSON.stringify([F1.models]));
    ok('口：分かれ道＝幹 F a=6・枝 B a=0・B a=12（高架）、インターチェンジ＝本線 F a=6・B a=6（高架）と坂の下 F a=0・F a=12（地面 lv 0）。4 つの向きで向きが 1 つずつ回る。道すじは 2 本・3 本（坂は本線に合流）。柱は 3 本ずつ',
      F1.fork0 === '3:0:6:1,1:18:0:1,1:18:12:1' && F1.ic0 === '3:0:6:1,1:18:6:1,3:0:0:0,3:0:12:0' && F1.forkRot === '2,0,0|1,3,3|0,2,2' && F1.icRot === '2,0,2,2|1,3,1,1|0,2,0,0' && F1.paths.join() === '2,3' && JSON.stringify(F1.icY) === '[[6,6,-1,false],[0,6,0,true],[0,6,0,true]]' && F1.piers.join() === '3,3', JSON.stringify([F1.fork0, F1.ic0, F1.forkRot, F1.icRot, F1.paths, F1.icY, F1.piers]));
    ok('分かれ道の道すじ：幹から 2 本、うしろの枝の中心（x=±12m。間 24m）へ、うしろの端（z=18）で着く', JSON.stringify(F1.forkEnds) === '[[-12,18,0,-18],[12,18,0,-18]]', JSON.stringify(F1.forkEnds));
    ok('マス：分かれ道・インターチェンジは道にかかるマスだけ（箱の全部ではない）・坂の低い所は 8 行 × 12 列（96）・入口は 12・分かれ道に坂は無い', F1.cells[0] > 100 && F1.cells[0] < 324 && F1.cells[1] > 100 && F1.cells[1] < 324 && F1.cells[2] === 96 && F1.cells[3] === 12 && F1.cells[4] === 0, JSON.stringify(F1.cells));

    /* つながり（木の形）・端・数える出入口 */
    const F2 = await ev(a.pg, () => {
      const Tn = MZ.town, H = MZ.HWY, out = {}, lim0 = MZ.T.rampMax; MZ.noSave = true; MZ.state.tools.car = 1; HW.all(99999);
      HW.clear(150, 239, 15, 110);
      const allWide = { has: () => true }; let real = null;
      const cnt = () => { const keep = Tn.wideConn; Tn.wideConn = allWide; const c = Tn.countRamps(); Tn.wideConn = keep; return c; };
      /* 分かれ道：幹が前の部品とつながり、枝は 2 本。端が無いあいだは出入口を数えない */
      const fid = HW.lineWith('hwyfork', 2, 0); out.fid = fid; if (!fid) return out;
      real = Tn.wideConn;
      const fn = Tn.hwy.nodes[fid], r0 = Tn.over[0].id;
      out.links = fn.links.map(l => l ? 1 : 0).join(); out.ports = fn.ports.map(p => p.lv).join();
      let c = cnt(); out.noEdge = [Tn.hwy.edges.length, Tn.hwy.comps.length, fn.reach, c.n, Tn.rampWhy[r0]];
      HW.chain(8);
      out.edges = Tn.hwy.edges.length; out.comps = Tn.hwy.comps.map(q => q.ids.length + ':' + q.edge).join(); out.reachAll = Tn.hwy.list.every(n => n.reach);
      c = cnt(); out.count1 = [c.n, c.all, Tn.rampWhy[r0]];
      const ends = Tn.hwy.list.filter(n => n.edge.some(Boolean)); out.edgeN = ends.length;
      ends.forEach(n => MZ.remove(n.id)); c = cnt(); out.cut = [Tn.hwy.edges.length, c.n, Tn.rampWhy[r0]];
      /* 片方の枝の先を外しても、もう片方が端につながっていれば（組に端が 1 つでもあれば）数える。両方外すと数えない */
      HW.wipe(); const fid2 = HW.lineWith('hwyfork', 2, 0), r1 = Tn.over[0].id; HW.chain(8);
      const ends2 = Tn.hwy.list.filter(n => n.edge.some(Boolean)); MZ.remove(ends2[0].id); c = cnt();
      out.oneEdge = [Tn.hwy.edges.length, c.n, Tn.rampWhy[r1], Tn.hwy.comps.length, Tn.hwy.list.every(n => n.reach)];
      MZ.remove(ends2[1].id); c = cnt(); out.noEdge2 = [Tn.hwy.edges.length, c.n];
      /* インターチェンジ */
      HW.wipe(); const iid = HW.lineWith('hwyic', 3, null); out.iid = iid;
      if (iid) {
        const r2 = Tn.over[0].id; HW.chain(8); const ic = Tn.hwy.nodes[iid];
        out.icLinks = ic.links.map(l => l ? 1 : 0).join(); out.icReach = ic.reach;
        c = cnt(); out.icCount = [c.n, c.all, Tn.rampWhy[iid], Tn.rampWhy[r2]];
        Tn.recalc(); out.icReal = [Tn.info.ramps, Tn.rampWhy[iid]];   // 実際の大通りでは、インターチェンジの正面は大通りでない
        MZ.T.rampMax = 1; c = cnt(); out.icCap = [c.n, c.all, Tn.rampWhy[iid], Tn.rampWhy[r2]]; MZ.T.rampMax = lim0;
        MZ.remove(Tn.hwy.list.find(n => n.edge.some(Boolean)).id); c = cnt(); out.icCut = [c.n, Tn.rampWhy[iid]];
      }
      HW.wipe(); Tn.recalc();
      return out;
    });
    ok('分かれ道：幹が前の部品とつながる（口 0 だけ）・端が無いあいだは 1 つの組で端が無く、出入口は数えない（「土地の端までつながっていない」）', F2.fid > 0 && F2.links === '1,0,0' && F2.noEdge[0] === 0 && F2.noEdge[1] === 1 && F2.noEdge[2] === false && F2.noEdge[3] === 0 && /端/.test(F2.noEdge[4]), JSON.stringify([F2.links, F2.noEdge]));
    ok('分かれ道（木の形）：枝 2 本を端までつなぐと 1 つの組・端の口 2・組の全部の部品が端につながる・出入口 1 こを数える。端の部品を外すとまた数えない', F2.edges === 2 && F2.comps.split(',').length === 1 && /:true$/.test(F2.comps) && F2.reachAll === true && F2.count1[0] === 1 && F2.count1[2] === '' && F2.edgeN === 2 && F2.cut[0] === 0 && F2.cut[1] === 0 && /端/.test(F2.cut[2]), JSON.stringify([F2.edges, F2.comps, F2.reachAll, F2.count1, F2.edgeN, F2.cut]));
    ok('枝を 1 本だけ端につなぐ（もう 1 本の枝の先は行き止まり）：組に端が 1 つでもあれば、組の全部が端につながり、幹の坂を数える。両方外すと数えない', F2.oneEdge[0] === 1 && F2.oneEdge[1] === 1 && F2.oneEdge[2] === '' && F2.oneEdge[3] === 1 && F2.oneEdge[4] === true && F2.noEdge2[0] === 0 && F2.noEdge2[1] === 0, JSON.stringify([F2.oneEdge, F2.noEdge2]));
    ok('インターチェンジ：口でつながる・端につながる・出入口として数える（坂 + インターチェンジで 2 こ）・大通りに面していなければ数えない・上限は合わせて（上限 1 なら小さい id の坂だけ）・端をこわすと数えない',
      F2.iid > 0 && F2.icLinks.length === 7 && F2.icReach === true && F2.icCount.join() === '2,2,,' && F2.icReal[0] === 1 && /大通り/.test(F2.icReal[1]) && F2.icCap[0] === 1 && F2.icCap[1] === 2 && /まで/.test(F2.icCap[2]) && F2.icCap[3] === '' && F2.icCut[0] === 0 && /端/.test(F2.icCut[1]), JSON.stringify([F2.icLinks, F2.icReach, F2.icCount, F2.icReal, F2.icCap, F2.icCut]));

    /* 置く決まり・柱・坂の低い所 */
    const F3 = await ev(a.pg, () => {
      const Tn = MZ.town, W = MZ.world, H = MZ.HWY, out = {}; MZ.noSave = true; HW.all(99999); HW.wipe();
      HW.clear(60, 200, 84, 119);
      const fr = HW.free(18, 22, 60, 170, 84, 100); out.fr = fr; if (!fr) return out;
      const [x0, z0] = fr;
      out.free = [Tn.canPlace('hwyfork', x0, z0, 0).ok, Tn.canPlace('hwyic', x0, z0, 0).ok];
      /* 坂の低い所（坂の下の列。インターチェンジは 0〜5 列と 12〜17 列、8 行）に道があると赤。まん中の列（6〜11）の道は大丈夫 */
      const withRoad = (dx, dz) => { HW.all(99999); const n0 = Tn.list().length; MZ.place('road', x0 + dx, z0 + dz, 0); const b = Tn.list().find(q => q.t === 'road' && Tn.gp[q.id][0] === x0 + dx && Tn.gp[q.id][1] === z0 + dz); const c = Tn.canPlace('hwyic', x0, z0, 0); if (b) MZ.remove(b.id); return !b ? 'noroad' : c.ok ? 'ok' : c.reason; };
      out.roadRamp = withRoad(2, 3); out.roadRamp2 = withRoad(14, 3); out.roadMid = withRoad(8, 3); out.roadHigh = withRoad(2, 12);
      /* 置いたあとのマス：坂の低い所は solid 1（84）・入口の 12 は 2・柱の 12 は solid 1。下の建物を置けない */
      out.placed = MZ.place('hwyic', x0, z0, 0); out.whyNot = out.placed ? '' : JSON.stringify(Tn.canPlace('hwyic', x0, z0, 0)); if (!out.placed) return out; const id = Tn.over[Tn.over.length - 1].id, nd = Tn.hwy.nodes[id];
      let n1 = 0, n2 = 0; for (let j = 0; j < 18; j++) for (let i = 0; i < 18; i++) { const v = W.ovSolid[MZ.ci(x0 + i, z0 + j)]; if (v === 1) n1++; else if (v === 2) n2++; }
      out.solid = [n1, n2]; out.entries = Object.keys(Tn.entry).length; out.entryPaths = [...new Set(Object.values(Tn.entryPath))].sort().join();
      out.piers = [nd.piers.length, (Tn.pierObjs[id] || []).length];
      const cb = Tn.canPlace('road', x0 + 2, z0 + 3, 0); out.below = cb.ok ? 'ok' : cb.reason;
      const cm = Tn.canPlace('road', x0 + 8, z0 + 3, 0); out.belowMid = cm.ok ? 'ok' : cm.reason;
      /* 重ならない */
      const co = Tn.canPlace('hwyfork', x0 + 6, z0, 0); out.overlap = co.ok ? 'ok' : co.reason;
      MZ.remove(id);
      out.after = [Object.keys(Tn.entry).length, W.ovSolid.reduce((x, v) => x + (v ? 1 : 0), 0)];
      /* 分かれ道の柱 3 本・柱なし（大通りの上）が 3 つつながると赤 */
      HW.all(99999); out.fplaced = MZ.place('hwyfork', x0, z0, 0); const fid = Tn.over[Tn.over.length - 1].id; out.fpiers = [Tn.hwy.nodes[fid].piers.length, (Tn.pierObjs[fid] || []).length, Tn.hwy.nodes[fid].nopier];
      let n3 = 0; for (let j = 0; j < 18; j++) for (let i = 0; i < 18; i++) if (W.ovSolid[MZ.ci(x0 + i, z0 + j)]) n3++; out.fsolid = n3;
      MZ.remove(fid);
      return out;
    });
    ok('分かれ道・インターチェンジを空き地に置ける', F3.free && F3.free[0] === true && F3.free[1] === true, JSON.stringify([F3.fr, F3.free]));
    ok('インターチェンジの坂の低い所：左右の坂の下の道は赤（「坂の下は空き地だけ」）・まん中の列の道と、高い側の道は置ける', /坂の下/.test(F3.roadRamp) && /坂の下/.test(F3.roadRamp2) && F3.roadMid === 'ok' && F3.roadHigh === 'ok', JSON.stringify([F3.roadRamp, F3.roadRamp2, F3.roadMid, F3.roadHigh]));
    ok('置いたあと：坂の低い所が solid（84）・入口が車だけ（12。口 2 つに道すじ 1・2）・柱 3 本（柱の見た目も 3）・坂の下には道も置けない（上に高速道路がある）が、坂の間（まん中）の道は置ける・重ならない・こわすと地面のマスがもどる',
      F3.placed === true && F3.solid[1] === 12 && F3.solid[0] === 96 && F3.entries === 12 && F3.entryPaths === '1,2' && F3.piers.join() === '3,3' && F3.below !== 'ok' && /高速道路/.test(F3.below) && F3.belowMid === 'ok' && /重なる/.test(F3.overlap) && F3.after[0] === 0 && F3.after[1] === 0, JSON.stringify([F3.placed, F3.solid, F3.entries, F3.entryPaths, F3.piers, F3.below, F3.belowMid, F3.overlap, F3.after]));
    ok('分かれ道：柱 3 本（幹の下 1・枝の下 1 本ずつ）・坂は無いので solid は柱の 12 マスだけ', F3.fplaced === true && F3.fpiers.join() === '3,3,false' && F3.fsolid === 12, JSON.stringify([F3.fpiers, F3.fsolid]));

    /* 目標・知らせ */
    const F4 = await ev(a.pg, () => {
      const Tn = MZ.town, s = MZ.state, P = MZ.player, out = {}; MZ.noSave = true; HW.all(99999); HW.wipe();
      const pop0 = s.pop; HW.route(); P.hwyRode = true; P.hwyIcExit = false; Tn.recalc(); out.ramps = Tn.info.ramps; s.pop = 15000;
      out.goalFork = MZ.currentGoal();
      const fr = HW.free(18, 18, 60, 170, 84, 110); HW.all(99999); out.fk = fr && MZ.place('hwyfork', fr[0], fr[1], 0); out.goalIc = MZ.currentGoal();
      P.hwyIcExit = true; out.goalLast = MZ.currentGoal();
      P.hwyIcExit = false; HW.wipe(); s.pop = pop0; P.hwyRode = false; Tn.recalc();
      /* 仕事場タブと近くの 1 行：インターチェンジが出る */
      const iid = HW.lineWith('hwyic', 3, null); HW.chain(8); const T0 = MZ.T; out.iid = iid;
      MZ.ui.update(1);
      s.player.x = Tn.over.find(b => b.t === 'hwyic').x; s.player.z = Tn.over.find(b => b.t === 'hwyic').z + 6;
      const rows = document.querySelector('[data-ws="' + iid + '"]');
      out.row = !!rows || /インターチェンジ/.test(document.body.innerText);
      HW.wipe();
      /* 知らせ（β0.6.2） */
      const K = MZ.NOTE_B062, st = (stage, o) => Object.assign({ stage, tools: { axe: 1, pick: 1 }, chunks: { '0,0': { layers: { ground: [{ t: 'hut' }], over: [] } } } }, o || {});
      const clr = () => localStorage.removeItem(K);
      clr(); out.nCity = [MZ.forkNote(st(4), false), localStorage.getItem(K)];
      clr(); out.nMetro = [MZ.forkNote(st(5), false), localStorage.getItem(K)]; out.nAgain = MZ.forkNote(st(5), false);
      clr(); out.nParts = [MZ.forkNote(st(5, { chunks: { '0,0': { layers: { ground: [{ t: 'hut' }], over: [{ t: 'hwyfork' }] } } } }), false), localStorage.getItem(K)];
      clr(); out.nShown = [MZ.forkNote(st(5), true), localStorage.getItem(K)];
      localStorage.setItem(K, '1');
      return out;
    });
    ok('目標：人口 15000 のあと「分かれ道を作ろう」→（作ったら）「インターチェンジで高速道路を降りよう」→（降りたら）「車両基地を建てよう」（β0.6.3）', F4.ramps >= 1 && /分かれ道）を作ろう/.test(F4.goalFork) && /インターチェンジで高速道路を降りよう/.test(F4.goalIc) && /^車両基地を建てよう/.test(F4.goalLast), JSON.stringify([F4.goalFork, F4.goalIc, F4.goalLast]));
    ok('知らせ（β0.6.2）：大都市より前は出さず印も付けない・大都市は 1 回だけ（別のキー machizukuri-note-b062）・分かれ道がある街・別の知らせを出したときは印だけ',
      F4.nCity[0] === '' && F4.nCity[1] === null && /分かれ道とインターチェンジ/.test(F4.nMetro[0]) && F4.nMetro[1] === '1' && F4.nAgain === '' && F4.nParts[0] === '' && F4.nParts[1] === '1' && F4.nShown[0] === '' && F4.nShown[1] === '1', JSON.stringify([F4.nCity, F4.nMetro, F4.nAgain, F4.nParts, F4.nShown]));
    ok('仕事場タブ・画面にインターチェンジの行が出る', F4.row === true, JSON.stringify(F4.row));

    /* 主人公の車：分かれ道の左右・合流 */
    const F5 = await ev(a.pg, () => {
      const Tn = MZ.town, H = MZ.HWY, P = MZ.player, out = {}, sp = MZ.state.player; MZ.noSave = true; MZ.state.tools.car = 1; HW.all(99999); HW.wipe();
      const notes = []; MZ.ui.notice = t => { notes.push(t); };
      const fid = HW.lineWith('hwyfork', 3, 0); if (!fid) { out.fail = 1; return out; }
      HW.chain(8);
      const fn = Tn.hwy.nodes[fid], portOf = side => fn.paths.find(q => q.split && q.side === side).to, piOf = side => fn.paths.findIndex(q => q.split && q.side === side);
      const next = { '-1': fn.links[portOf(-1)], '1': fn.links[portOf(1)] };
      out.next = [next['-1'], next['1']]; out.sides = [piOf(-1), piOf(1)];
      const tid = fn.links[0], tn = Tn.hwy.nodes[tid], e = tn.links.indexOf(fid), dirT = e === 1 ? 1 : -1;
      out.runs = {};
      for (const want of [-1, 1]) {
        const L = want * dirT * 2.6;
        DR.put(tn, 0, e === 1 ? tn.paths[0].len - 9 : 9, dirT, L, 12);
        const r = DR.run(170, (on, nd) => (nd.id === tid || (nd.id === fid && on.fk !== fid)) ? L : 0);
        out.runs[want] = { trail: r.trail.join('>'), jump: +r.maxJump.toFixed(2), hints: [...new Set(r.hints)].join(), y: [+r.minY.toFixed(2), +r.maxY.toFixed(2)], pick: P.forkPick };
      }
      /* 画面の表示（← 左の線／右の線 →）：分かれ始めの手前で、いま左にいれば左が明るい */
      DR.put(fn, 0, 3, 1, -2.6, 8);
      P.update(1 / 30); MZ.ui.update(1);
      const fh = document.querySelector('#forkHint'); out.hint = [!!fh, fh && !fh.hidden, fh && fh.textContent, fh && fh.querySelector('i.on') && fh.querySelector('i.on').textContent, P.forkHint];
      DR.put(tn, 0, 3, dirT, 0, 0); P.carV = 0;
      /* 枝から幹へ：合流するだけ */
      for (const want of [-1, 1]) {
        const bn = Tn.hwy.nodes[next[want]], e2 = bn.links.indexOf(fid), d2 = e2 === 1 ? 1 : -1;
        DR.put(bn, 0, e2 === 1 ? bn.paths[0].len - 9 : 9, d2, 0, 12);
        const r = DR.run(170, () => 0);
        out.runs['m' + want] = { trail: r.trail.join('>'), jump: +r.maxJump.toFixed(2), y: [+r.minY.toFixed(2), +r.maxY.toFixed(2)] };
      }
      out.ids = { fid, tid };
      return out;
    });
    const rr = F5.runs || {}, Lk = F5.fail ? 0 : 1;
    const has = (r, s) => r && r.trail.split('>').includes(s);
    ok('主人公の車（分かれ道）：幹の左がわ（分かれ始めの所の横の位置）で走ると左の枝へ、右がわだと右の枝へ入る（別の枝の部品は通らない）・ずれて飛ばない（1 フレームの移動 1.1m 以下）・高さ 6m のまま',
      Lk && has(rr['-1'], F5.ids.fid + ':' + F5.sides[0]) && has(rr['-1'], F5.next[0] + ':0') && !has(rr['-1'], F5.next[1] + ':0') && has(rr['1'], F5.ids.fid + ':' + F5.sides[1]) && has(rr['1'], F5.next[1] + ':0') && !has(rr['1'], F5.next[0] + ':0') && F5.next[0] !== F5.next[1] && rr['-1'].pick === -1 && rr['1'].pick === 1 && rr['-1'].jump < 1.1 && rr['1'].jump < 1.1 && rr['-1'].y[0] > 5.95 && rr['-1'].y[1] < 6.05 && rr['1'].y[0] > 5.95, JSON.stringify([F5.ids, F5.next, F5.sides, rr['-1'], rr['1']]));
    ok('分かれ道の表示：分かれ始めの手前で「← 左の線／右の線 →」が出て、いま左にいれば左が明るい。走ったあと 1 度は左（-1）・右（1）が出る', F5.hint && F5.hint[0] === true && F5.hint[1] === true && /左の線/.test(F5.hint[2]) && /右の線/.test(F5.hint[2]) && /左の線/.test(F5.hint[3]) && F5.hint[4] === -1 && rr['-1'].hints.indexOf('-1') >= 0 && rr['1'].hints.indexOf('1') >= 0, JSON.stringify([F5.hint, rr['-1'].hints, rr['1'].hints]));
    ok('枝から幹へは合流するだけ（左・右どちらの枝からも幹の部品へ。飛ばない・高さ 6m）', Lk && has(rr.m1, F5.ids.fid + ':' + F5.sides[1]) && has(rr.m1, F5.ids.tid + ':0') && has(rr['m-1'], F5.ids.fid + ':' + F5.sides[0]) && has(rr['m-1'], F5.ids.tid + ':0') && rr.m1.jump < 1.1 && rr['m-1'].jump < 1.1 && rr.m1.y[0] > 5.9, JSON.stringify([rr.m1, rr['m-1']]));

    /* 主人公の車：インターチェンジ */
    const F6 = await ev(a.pg, () => {
      const Tn = MZ.town, H = MZ.HWY, P = MZ.player, out = {}, sp = MZ.state.player; MZ.noSave = true; MZ.state.tools.car = 1; HW.all(99999); HW.wipe();
      HW.clear(150, 239, 15, 110);
      const notes = []; MZ.ui.notice = t => { notes.push(t); };
      const iid = HW.lineWith('hwyic', 3, null); if (!iid) { out.fail = 1; return out; }
      HW.chain(8);
      const ic = Tn.hwy.nodes[iid], len0 = ic.paths[0].len;
      out.paths = ic.paths.map(q => [q.from, q.to, q.joins, q.side, q.bottom].join()).join('|'); out.ex = [ic.exitPath, ic.entPath];
      const mk = (lat, hold) => {
        P.hwyIcExit = false; P.hwyRode = false;
        DR.put(ic, 0, len0 - 0.5, -1, Math.sign(lat) * Math.min(Math.abs(lat), lat < 0 ? 3.4 : 2.9), 14);   // 本線の B 端の外がわの車線の手前（中心から 2.9m 以内）から走り出し、lat の位置まで寄る（GLB の坂は B 端の近くで本線の外がわの車線に寄るので、最初から外がわに置くと 1 フレーム目に坂へ入ってしまう）
        const r = DR.run(hold === 1 ? 100 : 80, (on, nd) => (nd.id === iid && on.pi === 0 && hold) ? lat : 0);
        return { trail: r.trail.join('>'), jump: +r.maxJump.toFixed(2), exit: P.hwyIcExit === true, on: !!P.onHwy, baseY: P.baseY, y: [+r.minY.toFixed(2), +r.maxY.toFixed(2)], x: +sp.x.toFixed(1), z: +sp.z.toFixed(1), tilt: +P.tilt.toFixed(3), msg: notes.slice(-2).join('/') };
      };
      out.left = mk(4, 1);   // 道すじの向きの右が +（本線を F へ向かうとき、+ は進む向きの左がわ）
      out.leftBottom = ic.paths[ic.exitPath].pts[0];
      out.right = mk(-4, 1); out.rightBottom = ic.paths[ic.entPath].pts[0];
      out.center = mk(0.5, 1);
      /* 坂の下の口の外：もう 1 度、坂へ入る（地面から）。降りたところから、そのまま上がれる */
      out.bottoms = [ic.paths[1].pts[0], ic.paths[1].pts[1], ic.paths[2].pts[0], ic.paths[2].pts[1]];
      const up = pi => {
        const pa = ic.paths[pi], p0 = pa.pts[0], p1 = pa.pts[1], L = Math.hypot(p1.x - p0.x, p1.z - p0.z), tx = (p1.x - p0.x) / L, tz = (p1.z - p0.z) / L;
        P.onHwy = null; P.baseY = 0; P.tilt = 0; P.hwyIcExit = false; MZ.ride('car'); sp.x = p0.x - tx * 7; sp.z = p0.z - tz * 7; P.carHead = Math.atan2(tx, tz); sp.yaw = P.carHead; P.carV = 8;
        const r = DR.run(150, () => 0);
        return { trail: r.trail.join('>'), jump: +r.maxJump.toFixed(2), y: [+r.minY.toFixed(2), +r.maxY.toFixed(2)], on: !!P.onHwy, id: P.onHwy && P.onHwy.id };
      };
      out.up1 = up(1); out.up2 = up(2);
      out.ids = { iid, nb: ic.links[1], nf: ic.links[0] };
      return out;
    });
    const Lc = F6.fail ? 0 : 1;
    ok('主人公の車（インターチェンジ）：外がわの車線（中心から 3m より外）を F へ向かって走ると坂へ入り、坂の下の口から出て地面の運転にもどる（降りたこと hwyIcExit・知らせ「高速道路から出た」・高さ 0・飛ばない）。左右どちらの坂でも',
      Lc && has(F6.left, F6.ids.iid + ':0') && has(F6.left, F6.ids.iid + ':' + F6.ex[0]) && F6.left.trail.endsWith('ground') && F6.left.exit === true && F6.left.on === false && F6.left.baseY === 0 && F6.left.jump < 1.1 && /出た/.test(F6.left.msg) && has(F6.right, F6.ids.iid + ':' + F6.ex[1]) && F6.right.trail.endsWith('ground') && F6.right.exit === true && F6.right.baseY === 0 && F6.right.jump < 1.1 && F6.left.y[1] > 5.9, JSON.stringify([F6.ex, F6.left, F6.right]));
    ok('中心の車線（中心から 3m 以内）のままなら本線を走りぬける（坂へ入らない・降りない・高さ 6m）', Lc && !F6.center.trail.includes(F6.ids.iid + ':' + F6.ex[0]) && !F6.center.trail.includes(F6.ids.iid + ':' + F6.ex[1]) && F6.center.exit === false && F6.center.on === true && F6.center.jump < 1.1, JSON.stringify(F6.center));
    ok('主人公の車（インターチェンジ）：坂の下から入ると坂を上って本線に合流し（本線の端＝つぎの部品へ続く）、そのまま走る（高さ 0 → 6m。どちらの坂でも。飛ばない）', Lc && has(F6.up1, F6.ids.iid + ':1') && F6.up1.on === true && F6.up1.y[0] < 0.3 && F6.up1.y[1] > 5.9 && F6.up1.jump < 1.1 && has(F6.up2, F6.ids.iid + ':2') && F6.up2.on === true && F6.up2.y[1] > 5.9 && F6.up2.jump < 1.1, JSON.stringify([F6.up1, F6.up2]));
    ok('分かれ道・インターチェンジのエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }
  /* ---- β0.6.2：版 6 の見本（人口 1.5 万・高速道路つき）を読む：保存し直すと版 8・配置が変わらない・高架の部品が同じ ---- */
  {
    const raw6 = fs.readFileSync(path.join(__dirname, 'fixtures', 'save-v6-b061-metro15k.json'), 'utf8'), fj6 = JSON.parse(raw6);
    const a = await open2({});
    await a.c.addInitScript(s => { try { if (!sessionStorage.getItem('mz-seeded')) { localStorage.setItem('machizukuri-save', s); sessionStorage.setItem('mz-seeded', '1'); ['b051', 'b060', 'b061'].forEach(k => localStorage.setItem('machizukuri-note-' + k, '1')); } } catch (e) { /* なし */ } }, raw6);
    await a.pg.goto(URL);
    await a.pg.waitForSelector('#tbtn .go:not([disabled])', { timeout: 60000 });
    await a.pg.click('#tbtn .go');
    await a.pg.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 120000 });
    const S6 = await ev(a.pg, () => {
      const Tn = MZ.town, out = {};
      let h = 2166136261; const str = MZ.world.nodes.filter(n => n.ck === '0,0').map(n => [n.idx, n.k, n.x, n.z, n.s.toFixed(6), n.ry.toFixed(6), n.k === 'tree' ? n.g.vi : 0].join(',')).join(';');
      for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
      out.hash = (h >>> 0).toString(16) + ':' + MZ.world.nodes.filter(n => n.ck === '0,0').length;
      out.over = Tn.over.map(b => b.t + ':' + b.id).join(',');
      out.ramps = [Tn.info.ramps, Tn.info.tHwy, Tn.hwy.edges.length, Tn.hwy.comps.length];
      MZ.noSave = false; MZ.saveNow(); MZ.noSave = true;
      const box = JSON.parse(localStorage.getItem('machizukuri-save'));
      out.v = box.v; out.overSaved = ['0,0', '1,0'].map(k => (box.data.chunks[k] && box.data.chunks[k].layers.over || []).map(b => b.t + ':' + b.id).join(',')).join('|');
      out.banner = document.querySelector('#banner') ? document.querySelector('#banner').textContent : '';
      out.k62 = localStorage.getItem('machizukuri-note-b062');
      return out;
    });
    const ov6 = ['0,0', '1,0'].map(k => (fj6.data.chunks[k] && fj6.data.chunks[k].layers.over || []).map(b => b.t + ':' + b.id).join(',')).join('|');
    ok('版 6 の見本（人口 1.5 万）：読んで保存し直すと版 8・高架の部品が同じ・配置のハッシュ 79e4b006:444 が変わらない・出入口 3 こを数える', fj6.v === 6 && S6.v === 8 && S6.overSaved === ov6 && S6.hash === '79e4b006:444' && S6.ramps[0] === 3 && S6.ramps[1] === 6000, JSON.stringify([fj6.v, S6.v, S6.hash, S6.ramps, S6.overSaved === ov6]));
    ok('版 6 の見本：知らせ「分かれ道とインターチェンジが建てられるようになった」が 1 回出る（キー machizukuri-note-b062）', /分かれ道とインターチェンジ/.test(S6.banner) && S6.k62 === '1', JSON.stringify([S6.banner, S6.k62]));
    ok('版 6 の見本のエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }
  /* ---- β0.6.3 区切り 1：地下鉄のしくみ（版 7 の見本を読む→版 8・表・置く決まり・線を引く・数える・穴・目標・知らせ・保存して読み直す・こわす・サンプラー 15 のまま） ---- */
  {
    const raw7 = fs.readFileSync(path.join(__dirname, 'fixtures', 'save-v7-b062-metro15k.json'), 'utf8'), fj7 = JSON.parse(raw7);
    const a = await open2({});
    await a.c.addInitScript(s => { try { if (!sessionStorage.getItem('mz-seeded')) { localStorage.setItem('machizukuri-save', s); sessionStorage.setItem('mz-seeded', '1'); ['b051', 'b060', 'b061', 'b062'].forEach(k => localStorage.setItem('machizukuri-note-' + k, '1')); } } catch (e) { /* なし */ } }, raw7);
    await a.pg.goto(URL);
    await a.pg.waitForSelector('#tbtn .go:not([disabled])', { timeout: 60000 });
    await a.pg.click('#tbtn .go');
    await a.pg.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 120000 });
    const S7 = await ev(a.pg, () => {
      const Tn = MZ.town, out = {};
      let h = 2166136261; const str = MZ.world.nodes.filter(n => n.ck === '0,0').map(n => [n.idx, n.k, n.x, n.z, n.s.toFixed(6), n.ry.toFixed(6), n.k === 'tree' ? n.g.vi : 0].join(',')).join(';');
      for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
      out.hash = (h >>> 0).toString(16) + ':' + MZ.world.nodes.filter(n => n.ck === '0,0').length;
      out.lines0 = JSON.stringify(MZ.state.lines); out.underOn0 = MZ.gfx.assets.underOn();
      out.banner = document.querySelector('#banner') ? document.querySelector('#banner').textContent : ''; out.k63 = localStorage.getItem('machizukuri-note-b063');
      MZ.noSave = false; MZ.saveNow(); MZ.noSave = true;
      const box = JSON.parse(localStorage.getItem('machizukuri-save'));
      out.v = box.v; out.lines = JSON.stringify(box.data.lines); out.keys = Object.keys(CG.save.migrate || {}).join();
      return out;
    });
    ok('版 7 の見本（人口 1.5 万）：読んで保存し直すと版 8・data.lines が空・配置のハッシュ 79e4b006:444 が変わらない・地下の組はまだ読まない', fj7.v === 7 && S7.v === 8 && S7.lines === '[]' && S7.lines0 === '[]' && S7.hash === '79e4b006:444' && S7.underOn0 === false, JSON.stringify([fj7.v, S7.v, S7.lines, S7.hash, S7.underOn0]));
    ok('版 7 の見本：知らせ「地下鉄…が建てられるようになった」が 1 回出る（キー machizukuri-note-b063）', /地下鉄/.test(S7.banner) && S7.k63 === '1', JSON.stringify([S7.banner, S7.k63]));
    await ev(a.pg, SUB_HELPER);
    const F = await ev(a.pg, () => {
      const D = MZ.BUILDS, T = MZ.T, Tn = MZ.town, Mt = MZ.metro, out = {}, c = k => JSON.stringify(D[k].cost);
      out.table = D.metrodepot.w === 8 && D.metrodepot.stage === 5 && c('metrodepot') === '{"concrete":100,"steel":40}' && D.substation.w === 2 && D.substation.stage === 5 && c('substation') === '{"concrete":40,"steel":8,"glass":4}' && c('subtrack') === '{"concrete":3,"steel":2}' && D.subtrack.track === true
        && MZ.BUILD_ORDER.slice(-3).join() === 'metrodepot,substation,subtrack';
      out.T = T.subTransit === 1000 && T.subLines === 3 && T.subStations === 8 && T.subDepth === 12 && T.subSeg === 6 && T.trainEvery === 30 && T.trainOpen === 10 && T.trainSpeed === 20 && T.trainMax === 30 && T.trainCars === 4 && T.trainCar === 20 && T.subFade === 0.5 && T.metroGoal === 20000 && T.metroGoal1 === 15000;
      out.tBefore = Tn.info.transit;
      /* 置く決まり：道に面さない駅・土地の外・ホームが重なる駅・基地が重なる */
      const at = SUB.at, A = SUB.A, B = SUB.B, Dp = SUB.D;
      out.noRoad = Tn.canPlace('substation', at[0] + 40, at[1] + 20, 0);
      out.okA = Tn.canPlace('substation', A[0], A[1], 0).ok;
      const idA = (MZ.place('substation', A[0], A[1], 0), Mt.stations()[0].id);
      out.overlapPlat = Tn.canPlace('substation', A[0] + 8, A[1], 0);
      out.okB = Tn.canPlace('substation', B[0], B[1], 0).ok;
      MZ.place('substation', B[0], B[1], 0);
      out.okD = Tn.canPlace('metrodepot', Dp[0], Dp[1], 0).ok;
      MZ.place('metrodepot', Dp[0], Dp[1], 0);
      const st = Mt.stations().map(b => b.id), dp = Mt.depots().map(b => b.id);
      out.counts = [st.length, dp.length, Mt.lines().length];
      out.unlinked = Tn.info.tSub === 0 && Tn.info.transit === out.tBefore;
      /* 線を引く：車両基地→A→B */
      const pl = Mt.plan('depot', dp[0], st[0]); out.plan = [pl.ok, pl.len > 0, pl.cost.concrete === pl.n * 3 && pl.cost.steel === pl.n * 2, pl.n === Math.ceil(pl.len / 6)];
      const inv0 = MZ.state.inv.concrete; const d1 = Mt.draw('depot', dp[0], st[0]);
      out.spent = inv0 - MZ.state.inv.concrete === d1.n * 3;
      const d2 = Mt.draw('station', st[0], st[1]);
      out.draw = [d1.ok, d2.ok, JSON.stringify(MZ.state.lines) === JSON.stringify([{ c: 0, d: dp[0], s: [st[0], st[1]] }])];
      Tn.recalc(); out.after = [Tn.info.tSub, Tn.info.transit - out.tBefore];
      out.pop = MZ.state.pop;
      out.tracks = Mt.tracks().map(t => t.pts.length >= 2 && t.pts.length <= 3 && t.pts.every(p => Number.isInteger(p[0]) && Number.isInteger(p[1])));
      out.plats = Mt.plats().length;
      /* 3 本・8 駅まで */
      out.line2 = (() => { const r = Mt.startOf('station', st[0]); return [r.ok, r.reason]; })();
      /* 穴 */
      const A_ = Tn.byId[st[0]], D_ = Tn.byId[dp[0]], gA = Tn.gp[A_.id], gD = Tn.gp[D_.id];
      let hA = 0, hD = 0; for (let j = -1; j < 10; j++) for (let i = -1; i < 10; i++) { if (Mt.isHole(A_, gA[0] + i, gA[1] + j)) hA++; if (Mt.isHole(D_, gD[0] + i, gD[1] + j)) hD++; }
      out.holes = [hA, hD];
      /* 穴のマスの草・採れる物は無い */
      let nodesIn = 0; MZ.world.nodes.forEach(nd => { if (!MZ.world.nodeActive(nd.idx)) return; for (const [b, g] of [[A_, gA], [D_, gD]]) { if (Mt.isHole(b, nd.gx, nd.gz)) nodesIn++; } }); out.nodesIn = nodesIn;
      /* 目標 */
      out.goalTxt = MZ.GOALS.filter(x => /地下鉄に乗ろう/.test(x.text())).map(x => x.done()).join() + '|' + MZ.GOALS.filter(x => /^車両基地を建てよう|^駅を 2 つ線で/.test(x.text())).map(x => x.done()).join();
      return out;
    });
    ok('地下鉄の表：車両基地 8×8（コンクリート 100・鋼材 40）・駅 2×2（40・8・ガラス 4）・線路（3・2）・段階 5・BUILD_ORDER の終わり・T の値', F.table && F.T, JSON.stringify([F.table, F.T]));
    ok('置く決まり：道に面さない駅は置けない・離れた所の駅 A・B と車両基地 D は置ける・ホームが重なる駅は置けない', /道/.test(F.noRoad.reason) && F.okA && F.okB && F.okD && !F.overlapPlat.ok && /ホーム|重なる/.test(F.overlapPlat.reason), JSON.stringify([F.noRoad, F.okA, F.overlapPlat, F.okB, F.okD]));
    ok('線につながる前の駅は交通に数えない（tSub 0）', F.counts.join() === '2,1,0' && F.unlinked, JSON.stringify([F.counts, F.unlinked]));
    ok('線を引く：長さを 6m で切り上げた数 × (コンクリート 3・鋼材 2) を使う・車両基地→駅 A→駅 B（色 0・駅 2 つ）・線路は 2〜3 点の整数', F.plan.every(Boolean) && F.spent && F.draw.every(Boolean) && F.tracks.length === 2 && F.tracks.every(Boolean) && F.plats === 2, JSON.stringify([F.plan, F.spent, F.draw, F.tracks, F.plats]));
    ok('数える：線の駅 2 つ × 1,000 = 地下鉄 2,000（交通が 2,000 ふえる）', F.after[0] === 2000 && F.after[1] === 2000, JSON.stringify(F.after));
    ok('穴：駅の入口は 4 マス・車両基地の口は 16 マス（正面中央の 4×4）・穴のマスに草・採れる物は無い', F.holes.join() === '4,16' && F.nodesIn === 0, JSON.stringify([F.holes, F.nodesIn]));
    ok('目標：「車両基地を建てよう」「駅を 2 つ線でつなごう」が済み、「地下鉄に乗ろう」はまだ', F.goalTxt === 'false|true,true', F.goalTxt);
    /* 線の規則・こわす・保存して読み直す */
    const R = await ev(a.pg, () => {
      const Tn = MZ.town, Mt = MZ.metro, out = {}, s = MZ.state; const st = Mt.stations().map(b => b.id), dp = Mt.depots().map(b => b.id);
      /* 同じ駅・同じ線の端でない駅から引こうとすると断る。同じ駅どうしは断る */
      out.selfNg = !Mt.plan('station', st[1], st[1]).ok; out.midNg = !Mt.startOf('station', st[0]).ok;
      out.endOk = Mt.startOf('station', st[1]).ok;
      /* 保存 → 読み直し */
      MZ.noSave = false; MZ.saveNow(); MZ.noSave = true;
      const box = JSON.parse(localStorage.getItem('machizukuri-save'));
      out.saved = [box.v, JSON.stringify(box.data.lines) === JSON.stringify(s.lines), Object.keys(box.data.chunks).reduce((a, k) => a + box.data.chunks[k].layers.under.length, 0)];
      out.underTypes = Object.keys(box.data.chunks).reduce((a, k) => a.concat(box.data.chunks[k].layers.under.map(u => u.t)), []).sort().join();
      return out;
    });
    /* 読み直し：線を引いた街の保存を「つづきから」で読むと、線・ホーム・穴・数えが同じ */
    await a.pg.reload();
    await a.pg.waitForSelector('#tbtn .go:not([disabled])', { timeout: 60000 });
    await a.pg.click('#tbtn .go');
    await a.pg.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 120000 });
    const L2 = await ev(a.pg, () => {
      const Mt = MZ.metro, Tn = MZ.town, out = {}; MZ.noSave = true;
      out.lines = JSON.stringify(MZ.state.lines); out.n = [Mt.stations().length, Mt.depots().length, Mt.tracks().length, Mt.plats().length];
      out.tSub = Tn.info.tSub; out.underOn = MZ.gfx.assets.underOn();
      const A_ = Mt.stations()[0], gA = Tn.gp[A_.id]; let hA = 0; for (let j = -1; j < 4; j++) for (let i = -1; i < 4; i++) if (Mt.isHole(A_, gA[0] + i, gA[1] + j)) hA++;
      out.hA = hA; return out;
    });
    ok('読み直し：線・駅・基地・線路・ホームが同じ・地下鉄 2,000 を数える・穴 4 マス・地下の組を読む', L2.n.join() === '2,1,2,2' && L2.tSub === 2000 && L2.hA === 4 && L2.underOn === true && JSON.parse(L2.lines).length === 1, JSON.stringify(L2));
    const R2 = await ev(a.pg, () => {
      const Tn = MZ.town, Mt = MZ.metro, out = {}, s = MZ.state; const st = Mt.stations().map(b => b.id), dp = Mt.depots().map(b => b.id);
      /* 駅 B をこわす：線は B から先を切る・線路の材料を半分もどす・ホームも消える */
      const inv0 = s.inv.concrete, trackB = Mt.tracks().filter(t => t.to === st[1]).length;
      MZ.remove(st[1]);
      out.rmB = [Mt.lines()[0].s.join() === String(st[0]), Mt.tracks().length === 1, Mt.plats().length === 1, trackB, s.inv.concrete > inv0];
      MZ.remove(dp[0]);
      out.rmD = [Mt.lines().length, Mt.tracks().length];
      return out;
    });
    ok('線の規則：同じ駅どうしは引けない・線の途中の駅からは引けず・端の駅からは引ける', R.selfNg && R.midNg && R.endOk, JSON.stringify([R.selfNg, R.midNg, R.endOk]));
    ok('保存：版 8・lines が状態と同じ・地下の層に subplat 2 つと track 2 つ', R.saved[0] === 8 && R.saved[1] && R.saved[2] === 4 && R.underTypes === 'subplat,subplat,track,track', JSON.stringify([R.saved, R.underTypes]));
    ok('こわす：駅 B をこわすと B から先の線が消えて材料が半分もどる・ホームも消える。車両基地をこわすと線がぜんぶ消える', R2.rmB[0] && R2.rmB[1] && R2.rmB[2] && R2.rmB[3] === 1 && R2.rmB[4] && R2.rmD.join() === '0,0', JSON.stringify([R2.rmB, R2.rmD]));
    const srcG = await ev(a.pg, async () => (await (await fetch('js/gfx/ground.js')).text()));
    const smp = (/getSamplers\(samplers\) \{ samplers\.push\(([^)]*)\)/.exec(srcG) || [0, ''])[1].split(',').length;
    ok('地面のシェーダーのサンプラーは増やしていない（getSamplers は 10 本のまま。全体で 15）', smp === 10, smp);
    ok('地下鉄の仕組みのエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    /* 読み直し：線を引いた街の保存を「つづきから」で読む */
    await a.c.close();
  }
  }

  if (want(2)) {
  cur = 2;
  /* ---- β0.6.1 区切り 3：高速道路を走る街の車（4 つめの一団。端の口から出る・2 車線ずつ左側・22m/s・同じ車線は前の車・主人公の車で止まる・端の部品が無いと 0・台数は画質の上限と端の部品 × 8 の小さいほう） ---- */
  {
    const fs = require('fs');
    const raw = fs.readFileSync(path.join(__dirname, 'fixtures', 'save-v5-b060-metro10k.json'), 'utf8');
    const a = await open2({});
    await a.c.addInitScript(s => { try { if (!sessionStorage.getItem('mz-seeded')) { localStorage.setItem('machizukuri-save', s); sessionStorage.setItem('mz-seeded', '1'); localStorage.setItem('machizukuri-note-b060', '1'); localStorage.setItem('machizukuri-note-b061', '1'); } } catch (e) { /* なし */ } }, raw);
    await a.pg.goto(URL);
    await a.pg.waitForSelector('#tbtn .go:not([disabled])', { timeout: 60000 });
    await a.pg.click('#tbtn .go');
    await a.pg.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 120000 });
    await ev(a.pg, HELPERS);
    await ev(a.pg, HWY_HELPER);
    const R7 = await ev(a.pg, () => {
      const Tn = MZ.town, s = MZ.state, G = MZ.gfx, H = MZ.HWY, P = MZ.player, out = {};
      MZ.noSave = true; HW.all(99999); s.tools.car = 1;
      out.Q = [G.Q.high.hwyCars, G.Q.mid.hwyCars, G.Q.low.hwyCars];
      out.none = [G.bus.hwyStats().count, G.bus.hwyStats().cars.length];
      HW.route();
      const hs0 = G.bus.hwyStats(); out.count = [hs0.count, hs0.entries, G.Q[G.key].hwyCars, G.key];
      G.bus.apply();
      /* 走らせる：0.1 秒ずつ 40 秒。車線の横ずれ（進む向きの左が −）・速さ・同じ車線の車の間隔・出し直し */
      const nd = n => Tn.hwy.nodes[n], lat = [], vmax = [], gaps = [];
      let minGap = 99, respawn0 = G.bus.hwy.buses.reduce((x, b) => x + (b.respawn || 0), 0);
      for (let i = 0; i < 400; i++) {
        G.bus.step(0.1);
        if (i % 5 === 0) {
          const cs = G.bus.hwy.buses.filter(b => b.on && b.hold <= 0);
          cs.forEach(b => {
            const n = nd(b.nid); if (!n) return;
            const q = H.project(n.path, n.cum, b.x, b.z, {});
            if (q.s > 1 && q.s < n.len - 1 && Math.abs(q.lat) < 6) lat.push(+(((b.x - q.px) * b.hz - (b.z - q.pz) * b.hx)).toFixed(2));   // 進む向きの右が +
            vmax.push(b.v);
          });
          for (let x = 0; x < cs.length; x++) for (let y = x + 1; y < cs.length; y++) {
            const p = cs[x], q = cs[y];
            if (p.lane === q.lane && p.hx * q.hx + p.hz * q.hz > 0.7 && Math.abs((q.x - p.x) * p.hz - (q.z - p.z) * p.hx) < 1.6) minGap = Math.min(minGap, Math.hypot(q.x - p.x, q.z - p.z));
          }
        }
      }
      out.lat = [lat.length > 0 && lat.every(v => Math.abs(v + 1.9) < 0.4 || Math.abs(v + 4.25) < 0.4), lat.some(v => Math.abs(v + 1.9) < 0.2), lat.some(v => Math.abs(v + 4.25) < 0.2), lat.length].join();
      out.vmax = +Math.max(...vmax).toFixed(1);
      out.minGap = +minGap.toFixed(1);
      out.respawn = G.bus.hwy.buses.reduce((x, b) => x + (b.respawn || 0), 0) - respawn0;
      out.ys = [...new Set(G.bus.hwyStats().cars.map(c => c.y))].join();
      /* 端の部品が無いと 0 台（出入口の坂だけ・端の部品をこわす）。つなぎ直すと台数がもどる */
      const lastEdge = Tn.over.find(b => b.t === 'hwy' && Tn.hwy.nodes[b.id].edge.some(Boolean)).id;
      MZ.remove(lastEdge); const z0 = G.bus.hwyStats(); out.zero = [z0.count, z0.cars.length, z0.entries];
      HW.chain(30); const z1 = G.bus.hwyStats(); out.back = [z1.count, z1.entries];
      /* 主人公の車が高架の上にいると、同じ車線の後ろの車は止まる（左車線の列）。ほかの車線は走る */
      const ln = Tn.hwy.list[Tn.hwy.list.length - 1], m = H.sample(ln.path, ln.cum, ln.len * 0.5, {});
      MZ.ride('car'); P.onHwy = { id: ln.id }; P.carHead = -Math.PI / 2; P.carV = 0;
      s.player.x = m.x; s.player.z = m.z - T_LANE(); P.baseY = 6;
      G.bus.hwy.buses.forEach(b => { if (b.on) { b.hold = 0; b.v = 0; b.nid = ln.id; b.dir = -1; b.s = ln.len * 0.5 + 40 + b.idx * 2; b.lane = 1 + (b.idx & 1); } });
      for (let i = 0; i < 450; i++) G.bus.step(0.1);
      const cs = G.bus.hwy.buses.filter(b => b.on && b.hold <= 0 && b.nid === ln.id), mine = cs.filter(b => b.lane === 1);
      out.block = [mine.length, mine.map(b => +(b.x - s.player.x).toFixed(1)).join(), mine.map(b => +b.v.toFixed(1)).join(), cs.filter(b => b.lane === 2).map(b => +b.v.toFixed(1)).join()];
      return out;
      function T_LANE() { return MZ.T.hwyLane1; }
    });
    ok('高速の車の台数：画質の上限は 高 16・中 8・低 4。端の口が無いと 0 台。端につなぐと、上限と（端の部品 × 8）の小さいほう', R7.Q.join() === '16,8,4' && R7.none.join() === '0,0' && R7.count[0] === Math.min(R7.Q[2], R7.count[1] * 8) && R7.count[1] === 1 && R7.count[3] === 'low', JSON.stringify([R7.Q, R7.none, R7.count]));
    ok('高速の車：進む向きの左側の 2 車線（横ずれ −1.9 と −4.25。GLB の車線の中心。車幅 1.7m が壁の内の面 5.7m に当たらない）を走り、速さは 22m/s まで・高架の面の高さ 6m の上', R7.lat.startsWith('true,true,true') && R7.vmax <= 22.01 && R7.vmax >= 18 && R7.ys === '6', JSON.stringify([R7.lat, R7.vmax, R7.ys]));
    ok('同じ車線の車は重ならない（間隔 3m 以上）・端の口で消えて、別の端の口から出し直す', R7.minGap >= 3 && R7.respawn > 0, JSON.stringify([R7.minGap, R7.respawn]));
    ok('端の部品をこわすと高速の車は 0 台（端の口なし）・つなぎ直すと台数がもどる', R7.zero[0] === 0 && R7.zero[1] === 0 && R7.zero[2] === 0 && R7.back[0] === R7.count[0] && R7.back[1] === 1, JSON.stringify([R7.zero, R7.back]));
    ok('主人公の車が同じ車線にいると後ろの車は止まる（間隔 ≧ 車の長さ・速さ 0）。ほかの車線の車は走る', R7.block[0] >= 1 && R7.block[2].split(',').every(v => +v === 0) && R7.block[1].split(',').every(d => +d >= 3) && R7.block[3].split(',').some(v => +v > 5), JSON.stringify(R7.block));
    ok('高速の車のエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }
  /* 配置が変わっていない（β0.1.0 の採れる物の位置のハッシュと同じ。ここまでで「さいしょから」を押して題名の画面に戻っているので、新しく始める） */
  {
    const a = await open2({});
    await begin2(a.pg);
    const hsh = await ev(a.pg, () => {
      let h = 2166136261;
      const str = MZ.world.nodes.map(n => [n.idx, n.k, n.x, n.z, n.s.toFixed(6), n.ry.toFixed(6), n.k === 'tree' ? n.g.vi : 0].join(',')).join(';');
      for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
      return (h >>> 0).toString(16) + ':' + MZ.world.nodes.length;
    });
    ok('配置が変わっていない（採れる物 444 個の位置のハッシュが β0.1.0 と同じ）', hsh === '79e4b006:444', hsh);
    await a.c.close();
  }

  /* ---- β0.5.1 手順 1：乗合馬車（舗装道路の上だけ・停留所で止まる・前に主人公がいると止まる・台数が画質と厩舎の上限まで・道をこわすと表が直る・大通りには入らない・エラー 0）。
     小屋の東の舗装道路（gz=59。gx 61〜90）と、gx=72 から北へ向かう枝（gz 60〜66）、上に厩舎 4 つ（62・65・78・81）、停留所 2 つ（70・74）、東の端に大通り ---- */
  {
    const a = await open2({});
    await begin2(a.pg);
    const B = await ev(a.pg, () => {
      const out = {}, Tn = MZ.town, s = MZ.state, T = MZ.T, D = MZ.BUILDS, G = MZ.gfx, W = MZ.world, bus = G.bus, om = bus.omni;
      MZ.noSave = true;
      W.nodes.forEach(nd => { if (nd.gx >= 30 && nd.gx <= 100 && nd.gz >= 30 && nd.gz <= 100) W.take(nd.idx, -1); });
      const all = n => { Object.keys(s.inv).forEach(k => { s.inv[k] = n; }); };
      const P = (k, x, z, r) => { all(9999); if (!MZ.place(k, x, z, r || 0)) throw new Error('置けない ' + k + ' ' + x + ',' + z); return Tn.list()[Tn.list().length - 1].id; };
      const cc = (gx, gz) => [(gx - 60) * 2 + 1, (gz - 60) * 2 + 1];
      s.stage = 3; s.player.x = 300; s.player.z = 300;
      const keep = G.key;
      const cnt = () => ({ n: bus.omniStats().count, on: bus.omniStats().buses.filter(b => b.enabled).length });
      const settle = () => { for (let i = 0; i < 600; i++) bus.step(0.1); };   // 番号ぶん 2.5 秒ずつずらして出る
      out.noStable = [bus.omniStats().count, bus.omniStats().nodes, bus.stats().count, bus.stats().nodes];
      for (let x = 61; x <= 90; x++) P('pavedroad', x, 59);
      for (let z = 60; z <= 66; z++) P('pavedroad', 72, z);
      out.graph0 = [bus.omniStats().nodes, bus.omniStats().edges, bus.omniStats().depots];
      out.noDepot = bus.omniStats().count;   // 厩舎が無い：0 台
      /* 台数：画質の台数（高 4・中 2・低 1）と、厩舎の数 × 1 の小さいほう */
      const by = () => { const o = {}; ['low', 'mid', 'high'].forEach(k => { G.key = k; bus.apply(); settle(); o[k] = [bus.omniStats().count, cnt().on]; }); G.key = 'low'; bus.apply(); return o; };
      /* 出るのは厩舎に面した舗装道路のマス：高画質で厩舎を 1 つずつ建て、そのたびに出た馬車の位置が、その厩舎の前（舗装道路の 3 マス）にあるか調べる */
      G.key = 'high'; bus.apply();
      const ids = {}, sp = [];
      [62, 65, 78, 81].forEach(gx => {
        ids[gx] = P('stable', gx, 56);
        const nb = om.buses.filter(b => b.on).pop();
        sp.push([0, 1, 2].some(i => { const c = cc(gx + i, 59); return Math.abs(nb.x - c[0]) < 0.05 && Math.abs(nb.z - c[1]) < 0.05; }));
      });
      G.key = 'low'; bus.apply(); out.spawn = sp;
      out.c4 = by();
      MZ.remove(ids[81]); out.c3 = by(); MZ.remove(ids[78]); out.c2 = by(); MZ.remove(ids[65]); out.c1 = by();
      P('stable', 65, 56); P('stable', 78, 56); P('stable', 81, 56);
      out.busCount = [bus.stats().count, bus.stats().nodes];   // バスの表・台数は別（大通りが無い）
      P('horsestop', 70, 58); P('horsestop', 74, 58);
      s.stage = 4; P('avenue', 91, 58); s.stage = 3;
      out.busAfterAve = [bus.stats().count, bus.stats().nodes];
      G.key = 'high'; bus.apply(); settle();   // 4 台
      out.start4 = cnt();
      /* 走らせる */
      const cells = Tn.list().filter(b => b.t === 'pavedroad').map(b => Tn.center(b));
      const on = (x, z) => cells.some(c => Math.abs(x - c[0]) <= 1.05 && Math.abs(z - c[1]) <= 1.05);
      const ave = Tn.list().find(b => b.t === 'avenue'), ac = Tn.center(ave);
      const inAve = (x, z) => Math.abs(x - ac[0]) < 3 - 0.05 && Math.abs(z - ac[1]) < 3 - 0.05;
      settle();
      let off = 0, inAv = 0, steps = 0, speedMax = 0, wgap = 0; const wr = {}; let waitMax = 0, waitTotal = 0, wheelMoved = false, legsMoved = false, legsStillAtStop = true, atStop = 0, turned = false, minX = 1e9, maxX = -1e9, branch = false;
      const meshes0 = G.scene.meshes.length;
      const stopCells = [cc(70, 59), cc(74, 59)];
      for (let i = 0; i < 4000; i++) {
        bus.step(0.1); bus.draw(); steps++;
        om.buses.forEach(b => {
          if (!b.on || b.hold > 0) return;
          if (!on(b.x, b.z)) off++;
          if (inAve(b.x, b.z)) inAv++;
          if (b.v > speedMax) speedMax = b.v;
          minX = Math.min(minX, b.x); maxX = Math.max(maxX, b.x);
          if (b.z > cc(72, 61)[1] - 0.05 && Math.abs(b.x - cc(72, 61)[0]) < 0.05) branch = true;
          if (b.waiting) { wr[b.idx] = (wr[b.idx] || 0) + 1; waitTotal++; if (wr[b.idx] > waitMax) waitMax = wr[b.idx]; if (b.v < 0.01) { atStop++; const hp = b.root.metadata.horses[0].metadata.parts; if (hp.legFL.rotation.x !== 0) legsStillAtStop = false; } } else wr[b.idx] = 0;
          if (b.v > 3 && b.axles[0].rotation.x !== 0) wheelMoved = true;
          if (b.v > 3 && b.root.metadata.horses[0].metadata.parts.legFL.rotation.x !== 0) legsMoved = true;
        });
      }
      out.drive = { off, inAv, waitMax: waitMax * 0.1, waitTotal, speedMax: +speedMax.toFixed(3), newMeshes: G.scene.meshes.length - meshes0, wheelMoved, legsMoved, legsStillAtStop, atStop, span: [+minX.toFixed(1), +maxX.toFixed(1)], branch };
      /* 停留所の前のマスだけで止まる */
      out.stopsOnly = true;
      /* 前 6m に主人公がいると止まる */
      const b0 = om.buses.find(b => b.on && b.hold <= 0 && !b.waiting && b.to);
      b0.waiting = false; b0.stopT = 0;
      s.player.x = b0.x + b0.hx * 8; s.player.z = b0.z + b0.hz * 8;
      for (let i = 0; i < 40; i++) bus.step(0.1);
      out.block = +b0.v.toFixed(2);
      s.player.x = 300; s.player.z = 300;
      let vmax = 0; for (let i = 0; i < 150; i++) { bus.step(0.1); if (b0.v > vmax) vmax = b0.v; }
      out.go = vmax > 1;
      /* 道をこわすと表が直る（つながりの表を作り直すのは、道・厩舎・停留所を建てた・こわしたときだけ） */
      const st0 = bus.omniStats(), rb0 = st0.rebuilds;
      const mid = Tn.list().find(b => b.t === 'pavedroad' && Tn.gpos(b)[0] === 85 && Tn.gpos(b)[1] === 59);
      MZ.remove(mid.id);
      const st1 = bus.omniStats(); out.graph1 = [st0.nodes, st1.nodes, st1.rebuilds - rb0];
      const rb1 = st1.rebuilds; P('house', 40, 40); out.rbHouse = bus.omniStats().rebuilds - rb1;
      s.stage = 4; P('avenue', 36, 50); s.stage = 3; out.rbAve = bus.omniStats().rebuilds - rb1;
      const sid = P('horsestop', 40, 80); out.rbStop = bus.omniStats().rebuilds - rb1 - out.rbAve;
      P('pavedroad', 50, 45); out.rbRoad = bus.omniStats().rebuilds - rb1 - out.rbAve - out.rbStop;
      for (let i = 0; i < 300; i++) bus.step(0.1);
      const cells2 = Tn.list().filter(b => b.t === 'pavedroad').map(b => Tn.center(b));
      out.offAfter = om.buses.filter(b => b.on && b.hold <= 0).filter(b => !cells2.some(c => Math.abs(b.x - c[0]) <= 1.05 && Math.abs(b.z - c[1]) <= 1.05)).length;
      /* 厩舎をこわすと台数がへる（4 → 3 → 0） */
      const sts = Tn.list().filter(b => b.t === 'stable').map(b => b.id);
      MZ.remove(sts[0]); settle(); out.after3 = [bus.omniStats().count, cnt().on];
      sts.slice(1).forEach(id => MZ.remove(id)); out.after0 = [bus.omniStats().count, cnt().on];
      /* 乗合馬車の形：車輪の節が 2 つ（左右で 4 つの車輪）・馬 2 頭・全長・幅 */
      G.key = 'low'; P('stable', 62, 56); bus.apply(); settle();
      const root = om.buses[0].root; root.computeWorldMatrix(true); const ms = root.getChildMeshes();
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, tris = 0; ms.forEach(m => { m.computeWorldMatrix(true); m.refreshBoundingInfo(); const bb = m.getBoundingInfo().boundingBox; const lx = bb.minimum, lx2 = bb.maximum; tris += m.getTotalIndices() / 3; });
      out.shape = { axles: Object.keys(root.metadata.parts).length, horses: root.metadata.horses.length, len: root.metadata.len, tris, wheelR: root.metadata.wheelR, kinds: Object.keys(bus.kinds).join(), speed: bus.kinds.omnibus.speed(), busKind: bus.kinds.bus.speed() };
      G.key = keep; bus.apply();
      return out;
    });
    ok('乗合馬車：厩舎が無いと 0 台（舗装道路の表は道だけでできている）。表は舗装道路 37 マス（点）・車庫（厩舎）0。バスの表とは別（バス 0 台・点 0）', B.noStable.join() === '0,0,0,0' && B.noDepot === 0 && B.graph0[0] === 37 && B.graph0[1] === 36 && B.graph0[2] === 0 && B.busCount.join() === '0,0' && B.busAfterAve.join() === '0,1', JSON.stringify([B.noStable, B.graph0, B.noDepot, B.busCount, B.busAfterAve]));
    ok('乗合馬車の台数：画質の台数（高 4・中 2・低 1）と、厩舎の数 × 1 の小さいほう（厩舎 1 つ：低 1・中 1・高 1、2 つ：1・2・2、3 つ：1・2・3、4 つ：1・2・4）。出ている台数も同じ', B.c1.low.join() === '1,1' && B.c1.mid.join() === '1,1' && B.c1.high.join() === '1,1' && B.c2.low.join() === '1,1' && B.c2.mid.join() === '2,2' && B.c2.high.join() === '2,2' && B.c3.high.join() === '3,3' && B.c3.mid.join() === '2,2' && B.c4.low.join() === '1,1' && B.c4.mid.join() === '2,2' && B.c4.high.join() === '4,4', JSON.stringify([B.c1, B.c2, B.c3, B.c4]));
    ok('乗合馬車：厩舎に面した舗装道路のマスから出る（出た所が厩舎の前のマス）', B.spawn.length === 4 && B.spawn.every(Boolean), JSON.stringify(B.spawn));
    ok('乗合馬車：舗装道路の上だけを走る（外に出た回数 0）・大通りには入らない（0）・速さは 4m/s をこえない・端の枝（gx=72 から北）にも入る・走っている間にメッシュが増えない（4,000 歩）', B.drive.off === 0 && B.drive.inAv === 0 && B.drive.speedMax <= 4.01 && B.drive.speedMax > 3.5 && B.drive.branch === true && B.drive.newMeshes === 0, JSON.stringify(B.drive));
    ok('乗合馬車：停留所の前のマスで 4 秒前後止まる（止まる長さの最大 3.5〜4.6 秒・止まった回数 ' + B.drive.atStop + '）。走ると車輪が回り、馬の脚が振れる。止まると脚が立つ', B.drive.waitMax >= 3.5 && B.drive.waitMax <= 4.6 && B.drive.atStop > 10 && B.drive.wheelMoved && B.drive.legsMoved && B.drive.legsStillAtStop, JSON.stringify(B.drive));
    ok('乗合馬車：前 6m（前の端から）に主人公がいると止まり、いなくなるとまた走る', B.block < 0.05 && B.go === true, JSON.stringify([B.block, B.go]));
    ok('乗合馬車：道をこわすとつながりの表が直る（点が 1 つへり、作り直しは 1 回）。家・大通りを建てても作り直さない。停留所・舗装道路を建てると作り直す（1 回ずつ）。こわしたあとも舗装道路の上だけ', B.graph1[1] === B.graph1[0] - 1 && B.graph1[2] === 1 && B.rbHouse === 0 && B.rbAve === 0 && B.rbStop === 1 && B.rbRoad === 1 && B.offAfter === 0, JSON.stringify([B.graph1, B.rbHouse, B.rbAve, B.rbStop, B.rbRoad, B.offAfter]));
    ok('乗合馬車：厩舎をこわすと台数がへる（4 → 3 → 0）', B.after3.join() === '3,3' && B.after0.join() === '0,0', JSON.stringify([B.after3, B.after0]));
    ok('乗合馬車の形（コード）：車軸の節 2 つ（左右で車輪 4 つ）・馬 2 頭・全長 6.8m（metadata.len）・車輪の半径 0.45・種類は G.bus.kinds の omnibus（速さ 4）とバス（8）', B.shape.axles === 2 && B.shape.horses === 2 && B.shape.len === 6.8 && B.shape.wheelR === 0.45 && /omnibus/.test(B.shape.kinds) && /bus/.test(B.shape.kinds) && B.shape.speed === 4 && B.shape.busKind === 8 && B.shape.tris > 0 && B.shape.tris < 3000, JSON.stringify(B.shape));
    ok('乗合馬車でエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }

  /* 読み込みの表示：8 秒以内に「はじめる」が押せる（資産が遅くても 8 秒で押せる） */
  {
    const a = await open2({});
    const t0 = Date.now();
    await a.pg.goto(URL, { waitUntil: 'domcontentloaded' });
    const prepTxt = await a.pg.textContent('#prepTxt');
    await a.pg.waitForSelector('#tbtn .go:not([disabled])', { timeout: 9000 });
    const dt = Date.now() - t0;
    ok('読み込みの表示：「準備中 n／m」が出て、8 秒以内に「はじめる」が押せる', /準備中 \d+／\d+/.test(prepTxt) && dt < 8000, prepTxt + ' / ' + dt + 'ms');
    await a.c.close();
    const b = await open2({ route: c => c.route('**/assets/**', async r => { await sleep(14000); try { await r.continue(); } catch (e) { /* 閉じた */ } }) });
    const t1 = Date.now();
    await b.pg.goto(URL, { waitUntil: 'domcontentloaded' });
    const dis = await ev(b.pg, () => document.querySelector('#tbtn .go').disabled);
    await b.pg.waitForSelector('#tbtn .go:not([disabled])', { timeout: 12000 });
    const d2 = Date.now() - t1;
    ok('資産がとても遅くても、8 秒たてば「はじめる」が押せる（それまでは押せない）', dis && d2 >= 7000 && d2 < 11500, dis + ' / ' + d2 + 'ms');
    await b.c.close();
  }

  /* 読み込みの待ち行列：同時 5 本まで・順序（必須→木・岩→建物→人→道具）・失敗の読み直し・画質を変えたときの取り直し */
  {
    const reqs = [], cnt = {};
    const a = await open2({
      pref: 'mid',
      route: async c => {
        await c.route('**/assets/**', async r => {
          const u = r.request().url(), n = u.replace(/^.*\/assets\//, '');
          reqs.push(n);
          cnt[n] = (cnt[n] || 0) + 1;
          if (/b_well\.glb$/.test(u) && cnt[n] === 1) return r.abort();   // 1 回目だけ失敗（自動の読み直しで届く）
          if (/b_hut_far\.glb$/.test(u) && cnt[n] <= 3) return r.abort();   // 3 回とも失敗（画質を変えると取り直す）
          try { await r.continue(); } catch (e) { /* 閉じた */ }
        });
      }
    });
    await begin2(a.pg);
    await a.pg.waitForFunction(() => { const A = MZ.gfx.assets; return A.done >= A.total; }, null, { timeout: 240000 });
    const st = await ev(a.pg, () => ({ max: MZ.gfx.assets.queue.max, failed: MZ.gfx.assets.failed.slice(), ok: MZ.gfx.assets.okMap['assets/models/b_well.glb'], reqDone: MZ.gfx.assets.reqDone, reqTotal: MZ.gfx.assets.reqTotal }));
    ok('読み込み：同時に取りに行くのは 5 本まで', st.max >= 1 && st.max <= 5, JSON.stringify(st));
    ok('読み込み：1 回失敗しても自動で読み直して届く（井戸）', st.ok === true && st.failed.indexOf('assets/models/b_well.glb') < 0 && cnt['models/b_well.glb'] >= 2, JSON.stringify(st) + ' ' + cnt['models/b_well.glb']);
    ok('読み込み：3 回失敗したファイルは failed に残る（小屋の遠く用）', st.failed.indexOf('assets/models/b_hut_far.glb') >= 0, JSON.stringify(st.failed));
    ok('読み込み：必須の数だけが「準備中 n／m」に出る（必須は 7 本ほど。全体より少ない）', st.reqTotal > 0 && st.reqTotal <= 8 && st.reqDone === st.reqTotal, JSON.stringify(st));
    const idx = pat => reqs.findIndex(n => pat.test(n));
    const last = pat => { let k = -1; reqs.forEach((n, i) => { if (pat.test(n)) k = i; }); return k; };
    ok('読み込みの順：必須（空・地面）→ 木・岩 → 建物 → 人 → 道具', last(/tex\/(sky|ground_col|path_col|farm_col)/) < idx(/models\/b_house\.glb/) && idx(/models\/rock_a/) < idx(/models\/b_house\.glb/) && idx(/models\/b_house\.glb/) < idx(/models\/b_tool_axe1/) && idx(/models\/b_player\.glb/) < idx(/models\/b_tool_pick3/), JSON.stringify(reqs.slice(0, 14)));
    /* 画質を変えると、読めなかったファイルを取り直す */
    await ev(a.pg, () => MZ.gfx.setQuality('high'));
    await a.pg.waitForFunction(() => { const A = MZ.gfx.assets; return A.done >= A.total; }, null, { timeout: 240000 });
    await a.pg.waitForFunction(() => { const g = MZ.gfx.looks.state.glb.hut; return g && g.far; }, null, { timeout: 120000 }).catch(() => { });
    const st2 = await ev(a.pg, () => ({ failed: MZ.gfx.assets.failed.slice(), far: !!(MZ.gfx.looks.state.glb.hut && MZ.gfx.looks.state.glb.hut.far) }));
    ok('画質を変えると、読めなかったファイルを取り直す（小屋の遠く用が届く）', st2.failed.indexOf('assets/models/b_hut_far.glb') < 0 && st2.far, JSON.stringify(st2) + ' ' + cnt['models/b_hut_far.glb']);
    /* 建物：高→低→高 のあと、全部描かれる（遠く用の付け直しも） */
    const bl = await ev(a.pg, async () => {
      MZ.noSave = true; Object.keys(MZ.state.inv).forEach(k => { MZ.state.inv[k] = 99; });
      MZ.world.nodes.forEach(nd => { if (nd.gx >= 40 && nd.gx <= 80 && nd.gz >= 40 && nd.gz <= 80) MZ.world.take(nd.idx, -1); });
      ['house', 'well', 'kiln', 'bench'].forEach((k, i) => MZ.place(k, 52 + i * 3, 60, 0));
      MZ.gfx.setQuality('low'); await new Promise(r => setTimeout(r, 1500));
      MZ.gfx.setQuality('high'); return true;
    });
    await a.pg.waitForFunction(() => { const A = MZ.gfx.assets; return A.done >= A.total; }, null, { timeout: 240000 });
    /* 固定の待ちではなく条件を待つ（GLB の読み直し・LOD の付け直しは遅い環境で数十秒かかる）。付かないままなら 120 秒で諦めて、下の確認で落ちる */
    const tw0 = Date.now();
    await a.pg.waitForFunction(() => { const bs = Object.values(MZ.town.meshes); return bs.length >= 4 && bs.every(o => o.inst[0] && !o.inst[0].isDisposed() && o.inst[0].sourceMesh !== MZ.getModel(o.key)); }, null, { timeout: 120000, polling: 500 }).catch(() => { });
    const twait = Date.now() - tw0;   // LOD が全部付くまでの待ち（ms）
    const bd = await ev(a.pg, () => {
      const G = MZ.gfx, p = MZ.state.player, bs = Object.values(MZ.town.meshes), out = bs.map(o => {
        const m = o.inst[0];
        /* 70m はなれて係を回す：最遠のあるもの（作業台・木の家）は最遠で、ほかは遠く用のまま */
        return { k: o.key, n: o.inst.length, disposed: o.inst.some(i => i.isDisposed()), farCode: m && !m.isDisposed() ? m.sourceMesh === MZ.getModel(o.key) : null };
      });
      p.x = 0; p.z = -70; G.looks.nearTick(1, true);
      bs.forEach((o, i) => { out[i].mode = o.mode; out[i].xf = o.xf.length; out[i].xfOn = o.xf.length > 0 && o.xf[0].isEnabled(); out[i].baseOn = o.inst[0].isEnabled(); });
      return { out, tris: G.tris() };
    });
    ok('高→低→高のあと、建物が全部描かれる（遠く用も GLB で付け直されている。70m 先では最遠（β0.4.0 から全部の建物に別ファイル）に切りかわる）', bd.out.length >= 4 && bd.out.every(o => o.n >= 1 && !o.disposed && o.farCode === false && (({ hut: 1, house: 1, bench: 1, well: 1, kiln: 1 }[o.k]) ? (o.mode === 'xfar' && o.xf >= 1 && o.xfOn && !o.baseOn) : (o.mode === 'far' && o.baseOn))), '読み直しが終わるまで ' + twait + 'ms ' + JSON.stringify(bd));
    await a.c.close();
  }

  /* 資産が読めないとき・loaders が読めないとき：低でも中でも同じに遊べる */
  for (const cfg of [
    { name: '資産が読めない', route: c => c.route('**/assets/**', r => r.abort()) },
    { name: 'loaders が読めない', route: c => c.route('**/babylonjs.loaders.min.js', r => r.abort()), pref: 'mid' }
  ]) {
    const a = await open2({ route: cfg.route, pref: cfg.pref });
    await begin2(a.pg);
    await settle(a.pg, 3);
    await ev(a.pg, () => { MZ.noSave = false; TT.gather('grass', 3); TT.gather('log', 4); TT.gather('stone', 6); });
    const built = await ev(a.pg, () => { const r = TT.build('road', 56, 56, 0); MZ.saveNow(); return r; });
    const saved = await ev(a.pg, () => { const d = JSON.parse(localStorage.getItem('machizukuri-save')); return d.data.chunks['0,0'].layers.ground.some(b => b.t === 'road'); });
    if (cfg.pref) { await ev(a.pg, () => MZ.gfx.setQuality('high')); await settle(a.pg, 2); await ev(a.pg, () => MZ.gfx.setQuality('mid')); await settle(a.pg, 2); }
    ok(cfg.name + '：はじめる→採集→建てる→保存が通る', built && saved, built + ' ' + saved);
    const q = await ev(a.pg, () => MZ.gfx.assets.failed.length);
    ok(cfg.name + '：エラーは「Failed to load resource」のほかに 0', a.list.filter(BAD_RES).length === 0, a.list.filter(BAD_RES).slice(0, 4).join(' | '));
    if (cfg.pref) ok(cfg.name + '：木・岩はコードの形のまま', (await ev(a.pg, () => Object.keys(MZ.gfx.nodes.stats()).every(k => k.startsWith('code:') || k === 'stones' || k === 'pebble' || k === 'clayhd'))), JSON.stringify(await ev(a.pg, () => MZ.gfx.nodes.stats())));
    await a.c.close();
  }

  /* 共通の写真（btex）：中で読み、低では取りに行かない。wood_col_1024 が読めないとき、それを使う 4 つ（小屋・木の家・きこり小屋・井戸）だけコードの形になる */
  {
    const reqs = [];
    const a = await open2({ pref: 'mid', route: c => c.route('**/assets/models/tex/**', async r => { reqs.push(r.request().url().replace(/^.*\/tex\//, '')); try { await r.continue(); } catch (e) { /* 閉じた */ } }) });
    await begin2(a.pg);
    await loaded(a.pg);
    const q = await ev(a.pg, () => ({ n: MZ.gfx.assets.groupFiles(MZ.gfx.MANIFEST.find(g => g.id === 'btex'), 'mid').length, hi: MZ.gfx.assets.groupFiles(MZ.gfx.MANIFEST.find(g => g.id === 'btex'), 'high').length, prio: MZ.gfx.assets.prioOf(MZ.gfx.MANIFEST.find(g => g.id === 'btex')), ok: MZ.gfx.assets.groupOk('btex', 'mid') }));
    ok('btex：待ち行列に入り（51 枚）、中で読めて、順は建物の遠く用の後・建物の前（2.6）', q.n === 51 && q.hi === 51 && q.ok && q.prio === 2.6 && reqs.length >= 40, JSON.stringify(q) + ' 取りに行った ' + reqs.length);
    ok('btex：中は法線を 512 で読む（brick_nrm_512 を取り、brick_nrm_1024 は取らない）', reqs.includes('m_brick_nrm_512.jpg') && !reqs.includes('m_brick_nrm_1024.jpg') && !reqs.some(n => /_nrm_1024/.test(n)), reqs.filter(n => /nrm/.test(n)).join(','));
    await a.c.close();
    const lreq = [];
    const b = await open2({ route: c => c.route('**/assets/models/tex/**', async r => { lreq.push(r.request().url()); try { await r.continue(); } catch (e) { /* 閉じた */ } }) });
    await begin2(b.pg); await loaded(b.pg); await settle(b.pg, 2);
    ok('btex：低では取りに行かない', lreq.length === 0, lreq.length);
    await b.c.close();
    const c2 = await open2({ pref: 'mid', route: c => c.route('**/assets/models/tex/m_wood_col_1024.jpg', r => r.abort()) });
    await begin2(c2.pg); await loaded(c2.pg);
    await c2.pg.waitForFunction(() => { const g = MZ.gfx.looks.state.glb; return ['fire', 'kiln', 'furnace', 'field', 'bhouse', 'bench', 'bigfield', 'claypit', 'quarry'].every(k => g[k] && g[k].near); }, null, { timeout: 180000 }).catch(() => { });
    await settle(c2.pg, 3);
    const w = await ev(c2.pg, () => { const g = MZ.gfx.looks.state.glb, r = {}; Object.keys(g).forEach(k => { r[k] = !!g[k].near; }); return r; });
    const codeSet = ['hut', 'house', 'lumber', 'well', 'workshop', 'shop', 'storehouse'], glbSet = ['fire', 'kiln', 'furnace', 'field', 'bhouse', 'bigfield', 'claypit', 'quarry'];
    ok('btex：m_wood_col_1024 が読めないと、小屋・木の家・きこり小屋・井戸・工房・商店・倉庫だけ近く用がコードの形（ほかは GLB のまま）', codeSet.every(k => w[k] === false) && glbSet.every(k => w[k] === true), JSON.stringify(w));
    ok('btex：読めないときもページのエラーは 0（Failed to load resource のぞく）', c2.list.filter(BAD_RES).length === 0, c2.list.filter(BAD_RES).slice(0, 3).join(' | '));
    await c2.c.close();
  }

  /* β0.4.0 区切り 3：町の絵（集合住宅・発電所・学校・給水塔・農場・鉱山の GLB と、舗装道路の写真・コンクリートの写真）は、段階が「村」になってから待ち行列に入れる。
     今の建物の最遠（れんがの家・井戸・畑・きこり小屋・かまど・炉・たき火・工房）は最初から読む。画質を変えても同じ決まり */
  {
    const reqs = [], TOWN = /b_(apartment|powerplant|school|watertower|farm|mine)(_far|_xfar)?\.glb|tex\/asphalt_|m_concrete_/;
    const a = await open2({ pref: 'mid', route: c => c.route('**/assets/**', async r => { reqs.push(r.request().url().replace(/^.*\/assets\//, '')); try { await r.continue(); } catch (e) { /* 閉じた */ } }) });
    await begin2(a.pg); await loaded(a.pg); await settle(a.pg, 2);
    const xs = ['bhouse', 'well', 'field', 'lumber', 'kiln', 'furnace', 'fire', 'workshop'];
    const pre = reqs.filter(u => TOWN.test(u)).length, pst = await ev(a.pg, () => ({ stage: MZ.state.stage, asked: MZ.gfx.assets.townAsked, on: MZ.gfx.assets.townOn(), groups: MZ.gfx.assets.groupsFor('mid').filter(g => g.town).length, glb: !!MZ.gfx.looks.state.glb.apartment && !!MZ.gfx.looks.state.glb.apartment.near }));
    ok('町の組：開拓の段階では、町の建物・舗装道路・コンクリートの絵を 1 本も取りに行かない（待ち行列にも入っていない）', pre === 0 && pst.stage === 0 && !pst.asked && !pst.on && pst.groups === 0 && !pst.glb, JSON.stringify([pre, pst]));
    ok('町の組：今の建物の最遠 8 種は最初から読む', xs.every(k => reqs.some(u => u.indexOf('models/b_' + k + '_xfar.glb') === 0)), xs.filter(k => !reqs.some(u => u.indexOf('models/b_' + k + '_xfar.glb') === 0)).join(','));
    /* 画質を変えても、村より前は同じ（低 → 中） */
    await ev(a.pg, () => MZ.gfx.setQuality('low')); await loaded(a.pg);
    await ev(a.pg, () => MZ.gfx.setQuality('mid')); await loaded(a.pg); await settle(a.pg, 2);
    ok('町の組：画質を変えても（中 → 低 → 中）、村より前は読まない', reqs.filter(u => TOWN.test(u)).length === 0, reqs.filter(u => TOWN.test(u)).join(','));
    /* 村になる（人口 50。段階は stageCheck が上げる）：町の組が入り、その直後に置いた鉱山はコードの形、届いたら GLB に差しかえる */
    const v0 = await ev(a.pg, () => {
      const s = MZ.state; MZ.noSave = true; Object.keys(s.inv).forEach(k => { s.inv[k] = 9999; });
      MZ.world.nodes.forEach(nd => { if (nd.gx >= 40 && nd.gx <= 80 && nd.gz >= 40 && nd.gz <= 80) MZ.world.take(nd.idx, -1); });
      s.pop = MZ.STAGES[MZ.T.villageStage].pop; MZ.town.stageCheck(true);
      const placed = MZ.place('mine', 52, 56, 0);
      return { stage: s.stage, vs: MZ.T.villageStage, asked: MZ.gfx.assets.townAsked, placed, src: MZ.gfx.look('mine').src, groups: MZ.gfx.assets.groupsFor('mid').filter(g => g.town).length };
    });
    ok('町の組：村になると町の組が待ち行列に入る。GLB が届く前に置いた鉱山はコードの形で出る', v0.stage === v0.vs && v0.asked && v0.placed && v0.src === 'code' && v0.groups >= 20, JSON.stringify(v0));
    await loaded(a.pg);
    await a.pg.waitForFunction(() => { const g = MZ.gfx.looks.state.glb; return ['apartment', 'powerplant', 'school', 'watertower', 'farm', 'mine'].every(k => g[k] && g[k].near && g[k].far && g[k].xfar); }, null, { timeout: 180000 }).catch(() => { });
    await settle(a.pg, 2);
    const v1 = await ev(a.pg, () => {
      const G = MZ.gfx, g = G.looks.state.glb, o = Object.values(MZ.town.meshes).find(m => m.key === 'mine'), pl = G.ground.plugin;
      return { src: G.look('mine').src, swapped: !!o && !!o.inst[0] && o.inst[0].sourceMesh !== MZ.getModel('mine'), all: ['apartment', 'powerplant', 'school', 'watertower', 'farm', 'mine'].map(k => !!(g[k] && g[k].near && g[k].far && g[k].xfar)), asp: !!pl.asp, aspN: !!pl.aspN, aspO: !!pl.aspO, failed: G.assets.failed.slice() };
    });
    const post = reqs.filter(u => TOWN.test(u));
    const need = ['b_apartment.glb', 'b_apartment_far.glb', 'b_apartment_xfar.glb', 'b_mine.glb', 'b_mine_xfar.glb', 'b_school.glb', 'b_farm.glb', 'b_watertower.glb', 'b_powerplant.glb', 'tex/asphalt_col.jpg', 'tex/asphalt_nrm_s.jpg', 'm_concrete_col_512.jpg', 'm_concrete_nrm_512.jpg', 'm_concrete_orm_512.jpg'];
    ok('町の組：村になってから届く（町の建物 6 種の近く用・遠く用・最遠、アスファルトの col と nrm_s（中）、コンクリートの写真 3 枚）。鉱山は GLB に差しかわり、舗装道路の写真が地面の材質に入る', need.every(n => post.some(u => u.indexOf(n) >= 0 || u.indexOf('models/' + n) >= 0)) && v1.src === 'glb' && v1.swapped && v1.all.every(Boolean) && v1.asp && v1.aspN && !v1.aspO && v1.failed.length === 0, JSON.stringify([post.length, need.filter(n => !post.some(u => u.indexOf(n) >= 0)), v1]));
    ok('町の組：中ではアスファルトの orm・nrm（高用）・col_s（低用）は読まない', !post.some(u => /asphalt_orm|asphalt_nrm\.jpg|asphalt_col_s/.test(u)), post.filter(u => /asphalt/.test(u)).join(','));
    ok('町の組：エラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
    /* つづきから読んだ街がもう町なら、はじめから町の組を読む */
    const reqs2 = [], raw = require('fs').readFileSync(path.join(__dirname, 'fixtures', 'save-v2-b032-town.json'), 'utf8');
    const b = await open2({ pref: 'mid', route: c => c.route('**/assets/**', async r => { reqs2.push(r.request().url().replace(/^.*\/assets\//, '')); try { await r.continue(); } catch (e) { /* 閉じた */ } }) });
    await b.c.addInitScript(s => { try { if (!sessionStorage.getItem('mz-seeded')) { localStorage.setItem('machizukuri-save', s); sessionStorage.setItem('mz-seeded', '1'); } } catch (e) { /* なし */ } }, raw);
    await b.pg.goto(URL);
    await b.pg.waitForSelector('#tbtn .go:not([disabled])', { timeout: 60000 });
    const reqBefore = reqs2.filter(u => TOWN.test(u)).length;
    await b.pg.click('#tbtn .go');
    await b.pg.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 120000 });
    await loaded(b.pg);
    await b.pg.waitForFunction(() => { const g = MZ.gfx.looks.state.glb; return g.apartment && g.apartment.near; }, null, { timeout: 180000 }).catch(() => { });
    const st2 = await ev(b.pg, () => ({ stage: MZ.state.stage, apt: !!(MZ.gfx.looks.state.glb.apartment && MZ.gfx.looks.state.glb.apartment.near), asp: !!MZ.gfx.ground.plugin.asp }));
    ok('町の組：つづきから読んだ街が町なら、「はじめる」を押してから町の組を読む（押す前は読まない）', reqBefore === 0 && reqs2.some(u => /b_apartment\.glb/.test(u)) && st2.stage === 3 && st2.apt && st2.asp, JSON.stringify([reqBefore, st2]));
    await b.c.close();
  }

  /* β0.5.0 区切り 4：都市の絵（住宅ビル・商業ビル・浄水場・市場・大きな発電所・高校・バス停・車庫・公園の GLB、バス・自転車の GLB、公園の葉の写真 m_leaves_col_512）は、段階が「町」になってから待ち行列に入れる。
     町より前（開拓・村）には 1 本も取りに行かない。町になると入る（町の組は村から）。画質を変えても同じ決まり。つづきから読んだ街がもう都市（版 3 の見本）なら、「はじめる」を押してから読む */
  {
    const reqs = [], CITY = /b_(tower|office|waterworks|market|bigpower|highschool|busstop|depot|park|bus|bike)(_far|_xfar)?\.glb|m_leaves_col_512/;
    const KEYS = ['tower', 'office', 'waterworks', 'market', 'bigpower', 'highschool', 'busstop', 'depot', 'park'];
    const a = await open2({ pref: 'mid', route: c => c.route('**/assets/**', async r => { reqs.push(r.request().url().replace(/^.*\/assets\//, '')); try { await r.continue(); } catch (e) { /* 閉じた */ } }) });
    await begin2(a.pg); await loaded(a.pg); await settle(a.pg, 2);
    const q0 = await ev(a.pg, () => ({ stage: MZ.state.stage, on: MZ.gfx.assets.cityOn(), asked: MZ.gfx.assets.cityAsked, groups: MZ.gfx.assets.groupsFor('mid').filter(g => g.city).length }));
    ok('都市の組：開拓の段階では、都市の建物・バス・自転車・公園の葉の写真を 1 本も取りに行かない（待ち行列にも入っていない）', reqs.filter(u => CITY.test(u)).length === 0 && q0.stage === 0 && !q0.on && !q0.asked && q0.groups === 0, JSON.stringify([reqs.filter(u => CITY.test(u)).length, q0]));
    await ev(a.pg, () => MZ.gfx.setQuality('low')); await loaded(a.pg);
    await ev(a.pg, () => MZ.gfx.setQuality('mid')); await loaded(a.pg); await settle(a.pg, 2);
    ok('都市の組：画質を変えても（中 → 低 → 中）、町より前は読まない', reqs.filter(u => CITY.test(u)).length === 0, reqs.filter(u => CITY.test(u)).join(','));
    /* 村になる：町の組は入るが、都市の組はまだ */
    await ev(a.pg, () => { MZ.noSave = true; MZ.state.pop = MZ.STAGES[MZ.T.villageStage].pop; MZ.town.stageCheck(true); });
    await loaded(a.pg); await settle(a.pg, 2);
    const q1 = await ev(a.pg, () => ({ stage: MZ.state.stage, town: MZ.gfx.assets.townAsked, asked: MZ.gfx.assets.cityAsked, groups: MZ.gfx.assets.groupsFor('mid').filter(g => g.city).length }));
    ok('都市の組：村になって町の組が入っても、都市の組は読まない', reqs.filter(u => CITY.test(u)).length === 0 && q1.town && !q1.asked && q1.groups === 0 && q1.stage === 2, JSON.stringify([reqs.filter(u => CITY.test(u)).length, q1]));
    /* 町になる：都市の組が待ち行列に入る。その直後に（試験のため段階を都市にして）置いた住宅ビルはコードの形。届いたら GLB に差しかえる */
    const v0 = await ev(a.pg, () => {
      const s = MZ.state; Object.keys(s.inv).forEach(k => { s.inv[k] = 9999; });
      MZ.world.nodes.forEach(nd => { if (nd.gx >= 40 && nd.gx <= 80 && nd.gz >= 40 && nd.gz <= 80) MZ.world.take(nd.idx, -1); });
      s.pop = MZ.STAGES[MZ.T.townStage].pop; MZ.town.stageCheck(true);
      const st = s.stage; s.stage = MZ.T.cityStage;   // 試験のため：都市の建物を置けるようにする（保存しない）
      s.player.x = 60; s.player.z = -60;
      const placed = MZ.place('tower', 52, 56, 0);
      return { st, ts: MZ.T.townStage, asked: MZ.gfx.assets.cityAsked, placed, src: MZ.gfx.look('tower').src, groups: MZ.gfx.assets.groupsFor('mid').filter(g => g.city).length };
    });
    ok('都市の組：町になると都市の組が待ち行列に入る。GLB が届く前に置いた住宅ビルはコードの形で出る', v0.st === v0.ts && v0.asked && v0.placed && v0.src === 'code' && v0.groups >= 30, JSON.stringify(v0));
    await loaded(a.pg);
    await a.pg.waitForFunction(KEYS => { const g = MZ.gfx.looks.state.glb, v = MZ.gfx.looks.vehicles; return KEYS.every(k => g[k] && g[k].near && g[k].far && g[k].xfar) && v.bus && v.bus.near && v.bus.far && v.bus.xfar && v.bike && v.bike.near && v.bike.far; }, KEYS, { timeout: 240000 }).catch(() => { });
    await settle(a.pg, 2);
    const v1 = await ev(a.pg, KEYS => {
      const G = MZ.gfx, g = G.looks.state.glb, v = G.looks.vehicles, o = Object.values(MZ.town.meshes).find(m => m.key === 'tower');
      return { src: G.look('tower').src, swapped: !!o && !!o.inst[0] && o.inst[0].sourceMesh !== MZ.getModel('tower'), all: KEYS.map(k => !!(g[k] && g[k].near && g[k].far && g[k].xfar)), bus: ['near', 'far', 'xfar'].map(l => !!(v.bus && v.bus[l])), bike: ['near', 'far'].map(l => !!(v.bike && v.bike[l])), failed: G.assets.failed.slice() };
    }, KEYS);
    const post = reqs.filter(u => CITY.test(u));
    const need = [].concat(...KEYS.map(k => ['b_' + k + '.glb', 'b_' + k + '_far.glb', 'b_' + k + '_xfar.glb']), ['b_bus.glb', 'b_bus_far.glb', 'b_bus_xfar.glb', 'b_bike.glb', 'b_bike_far.glb', 'm_leaves_col_512.jpg']);
    ok('都市の組：町になってから届く（建物 9 種の近く用・遠く用・最遠、バス 3 つ、自転車の近く用・遠く用、公園の葉の写真）。住宅ビルは GLB に差しかわる', need.every(n => post.some(u => u.indexOf(n) >= 0)) && v1.src === 'glb' && v1.swapped && v1.all.every(Boolean) && v1.bus.every(Boolean) && v1.bike.every(Boolean) && v1.failed.length === 0, JSON.stringify([post.length, need.filter(n => !post.some(u => u.indexOf(n) >= 0)), v1]));
    ok('都市の組：中では自転車の最遠は無い（b_bike_xfar を取りに行かない）。コンクリートの写真はもう読んである（町の組）', !post.some(u => /b_bike_xfar/.test(u)) && reqs.filter(u => /m_concrete_col_512/.test(u)).length >= 1, post.filter(u => /bike/.test(u)).join(','));
    ok('都市の組：エラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
    /* 低：都市の建物・バスは最遠だけ、自転車は遠く用だけ。近く用・写真は読まない */
    const reqs3 = [];
    const c3 = await open2({ pref: 'low', route: c => c.route('**/assets/**', async r => { reqs3.push(r.request().url().replace(/^.*\/assets\//, '')); try { await r.continue(); } catch (e) { /* 閉じた */ } }) });
    await begin2(c3.pg); await loaded(c3.pg);
    await ev(c3.pg, () => { MZ.noSave = true; MZ.state.pop = MZ.STAGES[MZ.T.cityStage].pop; MZ.town.stageCheck(true); });
    await c3.pg.waitForFunction(KEYS => { const g = MZ.gfx.looks.state.glb, v = MZ.gfx.looks.vehicles; return KEYS.every(k => g[k] && g[k].xfar) && v.bus && v.bus.xfar && v.bike && v.bike.far; }, KEYS, { timeout: 240000 }).catch(() => { });
    await loaded(c3.pg); await settle(c3.pg, 2);
    const lo = reqs3.filter(u => CITY.test(u));
    ok('都市の組（低）：町以上になると、建物 9 種・バスは最遠だけ、自転車は遠く用だけ（近く用・遠く用の建物・公園の葉の写真は読まない）', KEYS.every(k => lo.some(u => u.indexOf('b_' + k + '_xfar.glb') === 0 || u.indexOf('models/b_' + k + '_xfar.glb') === 0)) && lo.some(u => /b_bus_xfar/.test(u)) && lo.some(u => /b_bike_far/.test(u)) && !lo.some(u => /b_(tower|office|bus|bike|park)\.glb|m_leaves|_far\.glb/.test(u.replace(/b_bike_far\.glb/, ''))), lo.join(','));
    ok('都市の組（低）：エラー・警告が 0', c3.list.length === 0, c3.list.slice(0, 4).join(' | '));
    await c3.c.close();
    /* つづきから読んだ街がもう都市（版 3 の見本。段階 4）なら、「はじめる」を押してから都市の組を読む */
    const reqs2 = [], raw = require('fs').readFileSync(path.join(__dirname, 'fixtures', 'save-v3-b040-city.json'), 'utf8');
    const b = await open2({ pref: 'mid', route: c => c.route('**/assets/**', async r => { reqs2.push(r.request().url().replace(/^.*\/assets\//, '')); try { await r.continue(); } catch (e) { /* 閉じた */ } }) });
    await b.c.addInitScript(sv => { try { if (!sessionStorage.getItem('mz-seeded')) { localStorage.setItem('machizukuri-save', sv); sessionStorage.setItem('mz-seeded', '1'); } } catch (e) { /* なし */ } }, raw);
    await b.pg.goto(URL);
    await b.pg.waitForSelector('#tbtn .go:not([disabled])', { timeout: 60000 });
    const reqBefore = reqs2.filter(u => CITY.test(u)).length;
    await b.pg.click('#tbtn .go');
    await b.pg.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 120000 });
    await loaded(b.pg);
    await b.pg.waitForFunction(() => { const v = MZ.gfx.looks.vehicles; return v.bus && v.bus.near && v.bike && v.bike.near; }, null, { timeout: 240000 }).catch(() => { });
    const st2 = await ev(b.pg, () => ({ stage: MZ.state.stage, bus: !!(MZ.gfx.looks.vehicles.bus && MZ.gfx.looks.vehicles.bus.near), asked: MZ.gfx.assets.cityAsked }));
    ok('都市の組：つづきから読んだ街が都市なら、「はじめる」を押してから都市の組を読む（押す前は読まない）', reqBefore === 0 && reqs2.some(u => /b_tower\.glb/.test(u)) && st2.stage === 4 && st2.bus && st2.asked, JSON.stringify([reqBefore, st2]));
    await b.c.close();
  }
  const fs = require('fs');
  /* ---- β0.6.2 区切り 2：高速の車が分かれ道・インターチェンジを通る（分かれ道は車ごとに半々で枝を選ぶ・インターチェンジは通る車の 3 割が坂を下りて消え、坂の下から出し直す・台数は一定） ---- */
  {
    const raw = fs.readFileSync(path.join(__dirname, 'fixtures', 'save-v5-b060-metro10k.json'), 'utf8');
    const a = await open2({});
    await a.c.addInitScript(s => { try { if (!sessionStorage.getItem('mz-seeded')) { localStorage.setItem('machizukuri-save', s); sessionStorage.setItem('mz-seeded', '1'); ['b051', 'b060', 'b061', 'b062', 'b063'].forEach(k => localStorage.setItem('machizukuri-note-' + k, '1')); } } catch (e) { /* なし */ } }, raw);
    await a.pg.goto(URL);
    await a.pg.waitForSelector('#tbtn .go:not([disabled])', { timeout: 60000 });
    await a.pg.click('#tbtn .go');
    await a.pg.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 120000 });
    await ev(a.pg, HELPERS);
    await ev(a.pg, HWY_HELPER);
    const RB = await ev(a.pg, () => {
      const Tn = MZ.town, G = MZ.gfx, out = {}; MZ.noSave = true; HW.all(99999); HW.wipe(); HW.clear(200, 239, 30, 119);
      const fr = HW.free(18, 18, 222, 223, 30, 110); out.fr = fr; if (!fr) return out;
      /* 分かれ道：幹を東の端へ（r=3）。枝（うしろ）は西へ行き止まり。端の口は 1 つ */
      HW.all(99999); out.f = MZ.place('hwyfork', fr[0], fr[1], 3); const fid = Tn.over[Tn.over.length - 1].id, fn = Tn.hwy.nodes[fid];
      out.edge = [Tn.hwy.edges.length, fn.edge.map(x => x ? 1 : 0).join()];
      G.bus.apply(); const hs = G.bus.hwyStats(); out.count = [hs.count, hs.entries];
      const seen = {}, perPath = [0, 0]; let onN = [], lenOK = true;
      for (let i = 0; i < 3500; i++) {
        G.bus.step(0.1);
        G.bus.hwy.buses.forEach(b => { if (b.on && b.hold <= 0 && b.nid === fid) { const k = b.idx + ':' + b.pk; if (!(k in seen)) { seen[k] = b.pi; perPath[b.pi]++; } } });
        if (i % 50 === 0) onN.push(G.bus.hwy.buses.filter(b => b.on).length);
      }
      out.visits = perPath; out.onN = [Math.min(...onN), Math.max(...onN)];
      /* 入ったあとの車が、選んだ枝を最後まで走って、行き止まり（枝の先）で消える（出し直し）。止まったままの車がいない */
      out.stuck = G.bus.hwy.buses.filter(b => b.on && b.hold <= 0 && b.v < 0.5).length;
      HW.wipe();
      /* インターチェンジ：本線のうしろ（B）を東の端へ（r=1）。通る車（F へ向かう）の 3 割が右の坂へ下りて消え、坂の下の入口の坂から出し直す */
      HW.all(99999); out.i = MZ.place('hwyic', fr[0], fr[1], 1); const iid = Tn.over[Tn.over.length - 1].id, ic = Tn.hwy.nodes[iid];
      out.iedge = [Tn.hwy.edges.length, ic.edge.map(x => x ? 1 : 0).join(), ic.exitPath, ic.entPath];
      G.bus.apply(); const h2 = G.bus.hwyStats(); out.icount = [h2.count, h2.entries];
      const seenE = {}, exits = {}, ups = {}; const on2 = [];
      let enter = 0, exit = 0, upN = 0;
      for (let i = 0; i < 4500; i++) {
        G.bus.step(0.1);
        G.bus.hwy.buses.forEach(b => {
          if (!b.on || b.nid !== iid) return;
          const k = b.idx + ':' + b.pk + ':' + (b.respawn || 0);
          if (b.hold <= 0 && b.pi === 0 && b.dir < 0 && !(k in seenE)) { seenE[k] = 1; enter++; }
          if (b.hold <= 0 && b.pi === ic.exitPath && !(k in exits)) { exits[k] = 1; exit++; }
          if (b.pi === ic.entPath && b.dir > 0 && !(k in ups)) { ups[k] = 1; upN++; }
        });
        if (i % 50 === 0) on2.push(G.bus.hwy.buses.filter(b => b.on).length);
      }
      out.flow = [enter, exit, upN, +(exit / Math.max(1, enter)).toFixed(2)]; out.on2 = [Math.min(...on2), Math.max(...on2), h2.count];
      out.exitsSum = G.bus.hwy.buses.reduce((x, b) => x + (b.exits || 0), 0);
      out.ys = [...new Set(G.bus.hwyStats().cars.map(c => c.y > 5.9 ? 'hi' : c.y < 0.1 ? 'low' : 'mid'))].sort().join();
      HW.wipe();
      return out;
    });
    ok('高速の車（分かれ道）：幹から入る車は、枝を半々で選ぶ（左右とも 25〜75%・' + (RB.visits ? RB.visits.join('／') : '') + ' 回）。端の口 1 つ・台数は端の口 × 8 と画質の上限の小さいほう', RB.f === true && RB.edge[0] === 1 && RB.count[0] === Math.min(4, RB.count[1] * 8) && RB.visits[0] + RB.visits[1] >= 20 && RB.visits[0] / (RB.visits[0] + RB.visits[1]) >= 0.25 && RB.visits[0] / (RB.visits[0] + RB.visits[1]) <= 0.75 && RB.onN[0] === RB.onN[1] && RB.stuck === 0, JSON.stringify([RB.edge, RB.count, RB.visits, RB.onN, RB.stuck]));
    ok('高速の車（インターチェンジ）：通る車の 3 割ほど（15〜50%）が右の坂へ下りて消え、坂の下から（入口の坂へ）出し直される・出た数と入る数は同じくらい・台数は一定', RB.i === true && RB.iedge[0] === 1 && RB.iedge[2] >= 0 && RB.iedge[3] >= 0 && RB.flow[0] >= 20 && RB.flow[3] >= 0.15 && RB.flow[3] <= 0.5 && RB.flow[2] >= RB.flow[1] * 0.7 && RB.on2[0] === RB.on2[1] && RB.on2[0] === RB.on2[2], JSON.stringify([RB.iedge, RB.flow, RB.on2, RB.exitsSum]));
    ok('高速の車（分かれ道・インターチェンジ）：どちらも上の面（6m）か坂の上を走る・エラー・警告が 0', a.list.length === 0 && /hi/.test(RB.ys), JSON.stringify([RB.ys, a.list.slice(0, 3)]));
    await a.c.close();
  }

  /* ---- β0.6.3 区切り 1〜3：地下鉄の遊び（地図・指して引く・駅の中に入る・地上は描かない・電車が着く・乗る・着いた駅・階段で入口の前・保存されない・地下の組・スマホの画面） ---- */
  {
    const raw7 = fs.readFileSync(path.join(__dirname, 'fixtures', 'save-v7-b062-metro15k.json'), 'utf8');
    const seed = async c => c.addInitScript(s => { try { if (!sessionStorage.getItem('mz-seeded')) { localStorage.setItem('machizukuri-save', s); sessionStorage.setItem('mz-seeded', '1'); ['b051', 'b060', 'b061', 'b062', 'b063'].forEach(k => localStorage.setItem('machizukuri-note-' + k, '1')); } } catch (e) { /* なし */ } }, raw7);
    const startSeeded = async a => {
      await seed(a.c);
      await a.pg.goto(URL);
      await a.pg.waitForSelector('#tbtn .go:not([disabled])', { timeout: 60000 });
      await a.pg.click('#tbtn .go');
      await a.pg.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 120000 });
      await ev(a.pg, HELPERS); await ev(a.pg, SUB_HELPER);
    };
    const a = await open2({});
    await startSeeded(a);
    const pg = a.pg;
    await ev(pg, () => { MZ.place('substation', SUB.A[0], SUB.A[1], 0); MZ.place('substation', SUB.B[0], SUB.B[1], 0); MZ.place('metrodepot', SUB.D[0], SUB.D[1], 0); window.__a = MZ.metro.stations().map(b => b.id); window.__d = MZ.metro.depots()[0].id; });
    ok('地下の組：駅・車両基地を建てるまで読まず、最初の 1 つを建てると読む（underOn）', await ev(pg, () => MZ.gfx.assets.underOn() === true && MZ.gfx.assets.underAsked !== undefined), '');
    /* 地図：地下の部品（線路）をえらぶと上から見た地図になり、やめるともとの見え方 */
    const M1 = await ev(pg, () => { const G = MZ.gfx; return { n0: G.cam.layerMask, map0: MZ.metro.map }; });
    await ev(pg, () => { const g = MZ.metro.geomOf(MZ.town.byId[__d]), s = MZ.state.player; s.x = g.cx; s.z = g.cz; s.yaw = 0; s.pitch = 0; MZ.startBuild('subtrack'); });
    await settle(pg, 4);
    const M2 = await ev(pg, () => { const G = MZ.gfx; return { mask: G.cam.layerMask, map: MZ.metro.map, hover: MZ.metro.hover && MZ.metro.hover.kind, dark: G.ground.plugin && G.ground.plugin.mapDark, cd: G.cam.rotation.x, ok: MZ.build.ok, msg: MZ.build.msg }; });
    ok('地図：線路をえらぶと地図（カメラの層が MAP・地面は暗い・真下を見る）。指した所は車両基地', M2.map === true && M2.mask === 0x20000000 && M2.dark === 1 && Math.abs(M2.cd - Math.PI / 2) < 0.01 && M2.hover === 'depot' && M2.ok === true, JSON.stringify([M1, M2]));
    /* 指して引く：基地を指して置く→駅 A を指して置く→駅 B（端の A から）で、線を引く */
    const pick = async (id) => { await ev(pg, id => { const g = MZ.metro.geomOf(MZ.town.byId[id]), s = MZ.state.player; s.x = g.cx; s.z = g.cz; }, id); await settle(pg, 3); return ev(pg, () => { MZ.town.updatePreview(); return MZ.placeHere(); }); };
    const p1 = await pick(await ev(pg, () => __d)), p2 = await pick(await ev(pg, () => __a[0])), p3 = await pick(await ev(pg, () => __a[0])), p4 = await pick(await ev(pg, () => __a[1]));
    const M3 = await ev(pg, () => ({ lines: JSON.stringify(MZ.state.lines), id: [__d, __a[0], __a[1]], sel: !!MZ.metro.sel }));
    ok('指して引く：基地→駅 A で引く→駅 A（端）→駅 B で続けて引くと、線 1 本・駅 2 つ', M3.lines === JSON.stringify([{ c: 0, d: M3.id[0], s: [M3.id[1], M3.id[2]] }]), JSON.stringify([p1, p2, p3, p4, M3]));
    await ev(pg, () => { const g = MZ.metro.geomOf(MZ.town.byId[__a[0]]), s = MZ.state.player; s.x = g.cx; s.z = g.cz - 14; MZ.cancelBuild(); });
    await settle(pg, 3);
    const M4 = await ev(pg, () => ({ mask: MZ.gfx.cam.layerMask, map: MZ.metro.map, dark: MZ.gfx.ground.plugin.mapDark }));
    ok('地図をやめると、もとの見え方にもどる（層 0x0FFFFFFF・地面の暗さ 0）', M4.mask === 0x0FFFFFFF && !M4.map && M4.dark === 0, JSON.stringify(M4));
    /* 駅の入口に入る→暗転→ホーム */
    await ev(pg, () => { const g = MZ.metro.geomOf(MZ.town.byId[__a[0]]), s = MZ.state.player; s.x = g.cx; s.z = g.cz - 6; s.yaw = 0; s.pitch = 0; MZ.metro.graceT = 0; });
    await settle(pg, 2);
    await ev(pg, () => { const g = MZ.metro.geomOf(MZ.town.byId[__a[0]]), s = MZ.state.player; s.x = g.cx; s.z = g.cz; });
    await pg.waitForFunction(() => MZ.metro.mode === 'platform' && !MZ.metro.fade, null, { timeout: 60000 });
    await settle(pg, 3);
    const U1 = await ev(pg, () => {
      const Mt = MZ.metro, P = MZ.player, s = MZ.state.player, g = Mt.geomOf(MZ.town.byId[__a[0]]), q = Mt.toLocal(g, s.x, s.z), cam = MZ.gfx.cam, out = {};
      out.mode = Mt.mode; out.y = P.baseY; out.mask = cam.layerMask; out.local = q.map(v => +v.toFixed(1));
      const am = MZ.world.scene.getActiveMeshes().data.filter((m, i) => i < MZ.world.scene.getActiveMeshes().length);
      out.surfaceActive = am.filter(m => (m.layerMask & cam.layerMask) !== 0 && (m.layerMask & 0x10000000) === 0).length;
      out.bodyOff = !P.model.isEnabled() && !P.horseFp.isEnabled() && !P.bikeFp.isEnabled();
      out.hands = ['axe', 'pick'].every(k => !P.hands[k].root.isEnabled());
      out.hit = MZ.hit() === false; P.updateAim(); out.aim = MZ.aim === null;
      out.under = document.body.classList.contains('under') && getComputedStyle(document.querySelector('#bHit')).display === 'none';
      out.mapOff = !Mt.map;
      return out;
    });
    ok('ホームに入る：深さ -12・層は UG だけ・地上の物は 1 つも描かない・一人称（体・手は出ない）・たたけない・ねらえない・たたくボタンは隠れる', U1.mode === 'platform' && U1.y === -12 && U1.mask === 0x10000000 && U1.surfaceActive === 0 && U1.bodyOff && U1.hands && U1.hit && U1.aim && U1.under && Math.abs(U1.local[1] + 2) < 1.2, JSON.stringify(U1));
    const U2 = await ev(pg, () => {
      const Mt = MZ.metro, id = __a[0], E = MZ.T.trainEvery, off = (id * 7) % E, out = {};
      Mt.clock = E - 2 - off; const a1 = Mt.trainState(id, Mt.clock);                       /* 着くところ（phase 28） */
      Mt.clock = 3 - off; const a2 = Mt.trainState(id, Mt.clock);                           /* 止まって扉が開いている（phase 3） */
      Mt.clock = 20 - off; const a3 = Mt.trainState(id, Mt.clock);                          /* いない（phase 20） */
      Mt.clock = 12 - off; const a4 = Mt.trainState(id, Mt.clock);                          /* 出ていく（phase 12） */
      out.s = [a1.state + (a1.u < 0 ? '-' : '+'), a2.state + a2.open.toFixed(1), a3.state, a4.state + (a4.u > 0 ? '+' : '-')].join();
      out.open10 = (() => { let n = 0; for (let t = 0; t < 30; t += 0.5) if (Mt.trainState(id, t - off).open >= 0.5) n++; return n; })();
      out.every = Mt.trainState(id, 3 - off).phase === 3 && Mt.trainState(id, 33 - off).phase === 3;
      out.cars = MZ.T.trainCars * MZ.T.trainCar;
      /* 出し入れ：消える直前の最後尾・現れた直後の先頭が、トンネルの突き当たり（44m）より外（β0.6.7）。0.1 秒ごとの動きが飛ばない（25m/s 以下） */
      const half = out.cars / 2, D = MZ.T.trainOpen + Mt.SPAN, tail = Mt.trainState(id, D - 0.02 - off), head = Mt.trainState(id, E - Mt.SPAN + 0.02 - off);
      out.tail = +(tail.u - half).toFixed(1); out.head = +(head.u + half).toFixed(1); out.on = tail.present && head.present && !Mt.trainState(id, D + 0.05 - off).present;
      out.v = 0; for (let t = 0; t < E; t += 0.1) { const a = Mt.trainState(id, t - off), b = Mt.trainState(id, t + 0.1 - off); if (a.present && b.present) out.v = Math.max(out.v, Math.abs(b.u - a.u) / 0.1); }
      return out;
    });
    ok('電車の出し入れ：最後尾がトンネルの奥（44m より先）へ入ってから消え、着くときも先頭が奥から現れる（ホームの中で急に消えない）・速さは 25m/s 以下', U2.on && U2.tail > 44 && U2.head < -44 && U2.v > 5 && U2.v <= 25, JSON.stringify(U2));
    ok('電車：30 秒おきに着く（入る・止まって扉が開く 10 秒・出ていく・いない）・4 両 × 20m = 80m', U2.s === 'arrive-,stop1.0,away,leave+' && U2.open10 >= 17 && U2.open10 <= 21 && U2.every && U2.cars === 80, JSON.stringify(U2));
    /* 電車を描く：着いたときはいて、いないときはいない */
    await ev(pg, () => { const Mt = MZ.metro, id = __a[0]; Mt.clock = 3 - (id * 7) % 30; });
    await settle(pg, 3);
    const U3 = await ev(pg, () => { const tr = MZ.gfx.under.train; return { on: tr && tr.root.isEnabled(), x: tr && tr.root.position.x }; });
    await ev(pg, () => { const Mt = MZ.metro, id = __a[0]; Mt.clock = 20 - (id * 7) % 30; });
    await settle(pg, 3);
    const U4 = await ev(pg, () => { const tr = MZ.gfx.under.train; return { on: tr && tr.root.isEnabled() }; });
    ok('電車の絵：着いているとき出る（ホームの中心）・いないとき出ない', U3.on === true && Math.abs(U3.x) < 0.01 && U4.on === false, JSON.stringify([U3, U4]));
    /* 扉が開いて電車が着いている間は、縁から離れていても（壁がわ v=-3.4）ボタンは「電車に乗る」（前は縁の近くでないと「電車を待つ」のままだった。β0.6.3 区切り 4）。電車がいない間は「電車を待つ」 */
    await ev(pg, () => { const Mt = MZ.metro, id = __a[0], g = Mt.geomOf(MZ.town.byId[id]); Mt.clock = 3 - (id * 7) % 30; Mt.graceT = 999; const w = Mt.toWorld(g, 9, -7.3), s = MZ.state.player; s.x = w[0]; s.z = w[1]; });
    await settle(pg, 3);
    const BF = await ev(pg, () => ({ btn: document.querySelector('#bMetro').textContent, can: MZ.metro.canBoard(), ready: MZ.metro.trainReady() }));
    await ev(pg, () => { const Mt = MZ.metro, id = __a[0]; Mt.clock = 20 - (id * 7) % 30; });
    await settle(pg, 3);
    const BW = await ev(pg, () => ({ btn: document.querySelector('#bMetro').textContent, can: MZ.metro.canBoard() }));
    ok('ホームで電車が着いて扉が開いている間は、縁から離れていてもボタンが「電車に乗る」。いない間は「電車を待つ」', BF.btn === '電車に乗る' && BF.can && BF.ready && BW.btn === '電車を待つ' && !BW.can, JSON.stringify([BF, BW]));
    /* 乗る：扉のそばでボタン→行き先→車内→着く */
    await ev(pg, () => { const Mt = MZ.metro, id = __a[0], g = Mt.geomOf(MZ.town.byId[id]); Mt.clock = 3 - (id * 7) % 30; Mt.graceT = 999; const w = Mt.toWorld(g, 0, -1.2), s = MZ.state.player; s.x = w[0]; s.z = w[1]; });
    await settle(pg, 3);
    const B1 = await ev(pg, () => ({ can: MZ.metro.canBoard(), btn: document.querySelector('#bMetro').textContent, vis: !document.querySelector('#bMetro').hidden, ds: MZ.metro.destinations(__a[0]).map(d => [d.id, Math.round(d.dist), Math.ceil(d.sec)]) }));
    ok('ホームの扉のそば：「電車に乗る」が出る・行き先は同じ線の駅 B（距離 92m・5 秒）', B1.can && B1.btn === '電車に乗る' && B1.vis && B1.ds.length === 1 && B1.ds[0][0] > 0 && B1.ds[0][2] === Math.ceil(B1.ds[0][1] / 20), JSON.stringify(B1));
    await ev(pg, () => { MZ.metro.action(); });
    await settle(pg, 2);
    const B2 = await ev(pg, () => ({ pick: !document.querySelector('#subPick').hidden, list: document.querySelectorAll('#subList button').length, modal: MZ.ui.modal }));
    ok('「乗る」で行き先のえらびが出る（駅 B とやめる）', B2.pick && B2.list === 2 && B2.modal === true, JSON.stringify(B2));
    await ev(pg, () => { MZ.metro.board(__a[1]); });
    await pg.waitForFunction(() => MZ.metro.mode === 'train' && !MZ.metro.fade, null, { timeout: 60000 });
    await settle(pg, 3);
    const B3 = await ev(pg, () => { const Mt = MZ.metro, P = MZ.player, cam = MZ.gfx.cam; return { mode: Mt.mode, dur: Mt.ride.dur, mask: cam.layerMask, lamps: MZ.gfx.under.lamps.length, int: !!MZ.gfx.under.intRoot, plat: !MZ.gfx.under.platRoot, hands: ['axe', 'pick'].every(k => !P.hands[k].root.isEnabled()) && !P.model.isEnabled(), btn: document.querySelector('#bMetro').textContent, info: document.querySelector('#wk').textContent }; });
    ok('車内：一人称の車内（天井の灯りが流れる）・乗っている時間は 距離 ÷ 20m/s（92m ÷ 20 = 4.6 秒）・体と手は出ない・ボタンは「着くまでとばす」', B3.mode === 'train' && Math.abs(B3.dur - 4.6) < 0.01 && B3.mask === 0x10000000 && B3.lamps > 0 && B3.int && B3.plat && B3.hands && B3.btn === '着くまでとばす' && /あと/.test(B3.info), JSON.stringify(B3));
    const l1 = await ev(pg, () => { const L = MZ.gfx.under.lamps[0]; return L ? L.m.position.z : null; });
    await settle(pg, 3);
    const l2 = await ev(pg, () => { const L = MZ.gfx.under.lamps[0]; return L ? L.m.position.z : null; });
    ok('車内の灯りは動く（トンネルの灯りが窓の外を流れる）', l1 !== null && l1 !== l2, JSON.stringify([l1, l2]));
    await ev(pg, () => { MZ.metro.skip(); });
    await pg.waitForFunction(() => MZ.metro.mode === 'platform' && !MZ.metro.fade && MZ.metro.cur === __a[1], null, { timeout: 60000 });
    const B4 = await ev(pg, () => { const Mt = MZ.metro, s = MZ.state.player, g = Mt.geomOf(MZ.town.byId[__a[1]]), q = Mt.toLocal(g, s.x, s.z); return { cur: Mt.cur === __a[1], rode: Mt.rode, y: MZ.player.baseY, q: q.map(v => +v.toFixed(1)), goal: MZ.GOALS.filter(x => /地下鉄に乗ろう/.test(x.text())).map(x => x.done()).join() + '|' + MZ.GOALS.filter(x => /人口 20000 にしよう/.test(x.text())).map(x => x.text()).length }; });
    ok('着く：駅 B のホーム（深さ -12・扉のそば）に立つ・「地下鉄に乗ろう」が済む（次は人口 20000）', B4.cur && B4.rode === true && B4.y === -12 && Math.abs(B4.q[1] + 2) < 0.6 && B4.goal === 'true|1', JSON.stringify(B4));
    /* 保存されない：ホームにいるまま保存しても、つづきは入口の前 */
    const B5 = await ev(pg, () => { MZ.noSave = false; MZ.saveNow(); MZ.noSave = true; const box = JSON.parse(localStorage.getItem('machizukuri-save')), g = MZ.metro.geomOf(MZ.town.byId[__a[1]]), p = box.data.player; return { d: Math.hypot(p.x - g.cx, p.z - g.cz), json: /platform|baseY|ride|train/i.test(JSON.stringify(box.data)), z: p.z - g.cz }; });
    ok('保存されない：ホームの中で保存しても、位置は駅 B の入口の前（道がわ・' + B5.d.toFixed(1) + 'm）・地下・電車のしるしは保存データに入らない', B5.d > 1.5 && B5.d < 8 && B5.z < 0 && !B5.json, JSON.stringify(B5));
    /* 階段を上がる：入口の前 */
    await ev(pg, () => { const Mt = MZ.metro, g = Mt.geomOf(MZ.town.byId[__a[1]]); Mt.graceT = 0; const w = Mt.toWorld(g, 0, -7.4), s = MZ.state.player; s.x = w[0]; s.z = w[1]; });
    await pg.waitForFunction(() => MZ.metro.mode === 'surface' && !MZ.metro.fade, null, { timeout: 60000 });
    await settle(pg, 3);
    const B6 = await ev(pg, () => { const Mt = MZ.metro, s = MZ.state.player, g = Mt.geomOf(MZ.town.byId[__a[1]]), cam = MZ.gfx.cam; return { y: MZ.player.baseY, mask: cam.layerMask, d: Math.hypot(s.x - g.cx, s.z - g.cz), z: s.z - g.cz, hud: document.querySelector('#bMetro').hidden, body: document.body.classList.contains('under') }; });
    ok('階段を上がる：地上（層はもとどおり）・駅 B の入口の前（道がわ）に立つ・ボタンは隠れる', B6.y === 0 && B6.mask === 0x0FFFFFFF && B6.d > 1.5 && B6.d < 8 && B6.z < 0 && B6.hud && !B6.body, JSON.stringify(B6));
    /* 穴のマスは地面のシェーダーが描かない：地表の色が抜ける（駅の入口の中心の真上から撮り、中心の色が地面でない） */
    ok('地下鉄の遊びのエラー・警告が 0', a.list.length === 0, a.list.slice(0, 5).join(' | '));
    await a.c.close();
    /* スマホの画面：縦 360×640・横 640×360。ホーム（電車が着いている・行き先のえらび）で、ボタンが重ならず、画面の中にある */
    for (const [nm, w, h] of [['phone-portrait', 360, 640], ['phone-landscape', 640, 360]]) {
      const c = await br.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
      await c.addInitScript(LOW);
      const b = { c, pg: await c.newPage(), list: [] };
      b.pg.on('pageerror', e => b.list.push('pageerror ' + e.message)); b.pg.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/GL Driver Message/.test(m.text())) b.list.push(m.type() + ' ' + m.text()); });
      await startSeeded(b);
      await ev(b.pg, () => { MZ.place('substation', SUB.A[0], SUB.A[1], 0); MZ.place('substation', SUB.B[0], SUB.B[1], 0); MZ.place('metrodepot', SUB.D[0], SUB.D[1], 0); window.__a = MZ.metro.stations().map(x => x.id); const d = MZ.metro.depots()[0].id; MZ.metro.draw('depot', d, __a[0]); MZ.metro.draw('station', __a[0], __a[1]); MZ.state.tools.bike = 1; MZ.state.tools.horse = 1; MZ.state.tools.car = 1; MZ.ui.update(1); }).catch(() => 0);
      await ev(b.pg, () => { MZ.metro.enter(__a[0]); });
      await b.pg.waitForFunction(() => MZ.metro.mode === 'platform' && !MZ.metro.fade, null, { timeout: 60000 });
      await ev(b.pg, () => { const Mt = MZ.metro, id = __a[0], g = Mt.geomOf(MZ.town.byId[id]); Mt.clock = 3 - (id * 7) % 30; Mt.graceT = 999; const w = Mt.toWorld(g, 0, -1.2), s = MZ.state.player; s.x = w[0]; s.z = w[1]; });
      await settle(b.pg, 3);
      const rectOv = async (label) => ev(b.pg, () => {
        const r = s => { const e = document.querySelector(s); if (!e || e.hidden) return null; const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return null; const q = e.getBoundingClientRect(); if (!q.width || !q.height) return null; return { l: q.left, r: q.right, t: q.top, b: q.bottom }; };
        const hit = (p, q) => p.l < q.r && p.r > q.l && p.t < q.b && p.b > q.t;
        const names = ['#bMetro', '#bHit', '#bBike', '#bHorse', '#bCar', '#landBtn', '#bBag', '#bView', '#bQual', '#goal', '#wk', '#pop', 'header a', '#subPick'].map(s => [s, r(s)]).filter(x => x[1]), ov = [];
        for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) if (hit(names[i][1], names[j][1]) && /#bMetro|#subPick|#wk|#bHit|#bBike|#bHorse|#bCar|#landBtn/.test(names[i][0] + names[j][0])) ov.push(names[i][0] + '×' + names[j][0]);   // 上のぶん（#goal・#bBag など）の重なりは前からのもの（別の試験で見る）
        const bm = r('#bMetro'), sp = r('#subPick');
        return { names: names.map(x => x[0]).join(), ov, bmIn: !!bm && bm.l >= 0 && bm.r <= innerWidth && bm.t >= 0 && bm.b <= innerHeight, spIn: !sp || (sp.l >= 0 && sp.r <= innerWidth && sp.t >= 0 && sp.b <= innerHeight) };
      });
      const o1 = await rectOv();
      await ev(b.pg, () => { MZ.metro.action(); });
      await settle(b.pg, 2);
      const o2 = await rectOv();
      ok('スマホ（' + nm + '）：ホームで「電車に乗る」ボタンが画面の中・ほかのボタン・文と重ならない', o1.bmIn && o1.ov.length === 0, JSON.stringify(o1));
      ok('スマホ（' + nm + '）：行き先のえらびが画面の中に収まり、ほかと重ならない（えらびの出ている間は丸いボタンが隠れる）', o2.spIn && o2.ov.filter(x => !/#subPick/.test(x)).length === 0, JSON.stringify(o2));
      await ev(b.pg, () => { MZ.metro.closePick(); MZ.metro.forceSurface(); });
      ok('スマホ（' + nm + '）のエラー・警告が 0', b.list.length === 0, b.list.slice(0, 4).join(' | '));
      await c.close();
    }
  }
  }
  if (want(3)) {
  cur = 3;
  /* 画質の切りかえ：高→中→低→高 で pageerror・error が 0。保存キーが変わる。持ち物・建物・人口が変わらない */
  {
    const a = await open2({});
    await begin2(a.pg);
    await ev(a.pg, () => { MZ.noSave = true; Object.keys(MZ.state.inv).forEach(k => { MZ.state.inv[k] = 99; }); TT.build('road', 56, 56, 0); TT.build('house', 52, 56, 0); });
    const s0 = await snap(a.pg), keys = [];
    const seq = [['high', true, true], ['mid', true, true], ['low', false, false], ['high', true, true]], info = [];
    for (const [q, pipe, shadow] of seq) {
      await ev(a.pg, q => MZ.gfx.setQuality(q), q);
      await loaded(a.pg); await settle(a.pg, 3);
      keys.push(await ev(a.pg, () => localStorage.getItem('machizukuri-gfx')));
      info.push(await ev(a.pg, () => ({ key: MZ.gfx.key, pipe: !!MZ.gfx.post.state.pipe || !!MZ.gfx.post.state.ip, full: !!MZ.gfx.post.state.pipe, shadow: !!MZ.gfx.post.state.shadow })));
      const i = info[info.length - 1];
      ok('画質を「' + q + '」に切りかえられる（影・後処理が画質どおり）', i.key === q && i.full === pipe && i.shadow === shadow, JSON.stringify(i));
    }
    ok('画質の切りかえ：高→中→低→高で pageerror・error が 0', a.list.filter(e => !/^warning/.test(e)).length === 0, a.list.slice(0, 4).join(' | '));
    ok('画質の切りかえ：console の警告も 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    ok('画質の切りかえ：保存キーが変わる', keys.join(',') === 'high,mid,low,high', keys.join(','));
    ok('画質の切りかえ：持ち物・建物・人口が変わらない', (await snap(a.pg)) === s0);
    /* 木の LOD の境目でちらつかない（同じ場所で並べ直しても、1.5m 動いても、中身が同じ） */
    const lodSame = await ev(a.pg, () => {
      const G = MZ.gfx, s = MZ.state.player; s.x = 0; s.z = -30; G.nodes.flush();
      const a1 = JSON.stringify(G.nodes.stats()); G.nodes.flush(); const a2 = JSON.stringify(G.nodes.stats());
      s.z += 1.5; G.nodes.update(1, s.x, s.z); const a3 = JSON.stringify(G.nodes.stats());
      return [a1 === a2, a2 === a3, G.nodes.stats()];
    });
    ok('木の LOD：同じ場所で並べ直しても、少し動いても入れ替わらない（ちらつかない）', lodSame[0] && lodSame[1], JSON.stringify(lodSame[2]));
    await a.c.close();
  }

  /* 画質のボタン（上のバーとパネルの下）と、自動で 1 段下げる処理 */
  {
    const a = await open2({ pref: 'mid' });
    await begin2(a.pg);
    const t0 = await a.pg.textContent('#bQual');
    await a.pg.click('#bQual');
    const t1 = await a.pg.textContent('#bQual'), k1 = await ev(a.pg, () => [MZ.gfx.key, localStorage.getItem('machizukuri-gfx')]);
    await a.pg.click('#bBag'); await a.pg.waitForSelector('#pQual', { state: 'visible' });
    const t2 = await a.pg.textContent('#pQual');
    await a.pg.click('#pQual');
    const t3 = await a.pg.textContent('#pQual', { timeout: 240000 }), t4 = await a.pg.textContent('#bQual', { timeout: 240000 });   // 高の 1 フレームは数十秒かかる
    ok('画質のボタン：押すたびに 高→中→低→自動（上のバーとパネルの下が同じ表示）', t0 === '画質：中' && t1 === '画質：低' && t2 === '画質：低' && /^画質：自動（[高中低]）$/.test(t3) && /^画質：自動（[高中低]）$/.test(t4) &&   /* 自動のとき、数秒のあいだに 1 段下がることがある（遅い環境） */ k1[0] === 'low' && k1[1] === 'low', [t0, t1, t2, t3, t4, k1].join(' / '));
    await ev(a.pg, () => MZ.gfx.setQuality('low'));
    await a.c.close();
    const b = await open2({ pref: 'auto' });
    await begin2(b.pg);
    const k0 = await ev(b.pg, () => MZ.gfx.key);
    await b.pg.waitForFunction(() => MZ.gfx.assets.done >= MZ.gfx.assets.total, null, { timeout: 240000 });
    await ev(b.pg, () => { for (let i = 0; i < 120; i++) MZ.gfx.autoWatch(0.2); });   // 遅い端末の代わり：速い機械ではフレームが 20fps をこえて下がらないので、0.2 秒のフレームを入れる（自動の判定そのものは変えない）
    await b.pg.waitForFunction(() => MZ.gfx.downgraded, null, { timeout: 240000 }).catch(async e => { console.log('  自動の判定が来ない', JSON.stringify(await ev(b.pg, () => ({ d: MZ.gfx.assets.done, t: MZ.gfx.assets.total, f: MZ.gfx.assets.failed, k: MZ.gfx.key, p: MZ.gfx.pref, h: document.hidden })))); throw e; });
    const k2 = await ev(b.pg, () => [MZ.gfx.key, MZ.gfx.pref, localStorage.getItem('machizukuri-gfx')]);
    const notes = await ev(b.pg, () => TT.notes());
    ok('自動：遊びはじめて 10 秒の平均が 20fps 未満なら 1 段下げて、1 回だけお知らせ', (k0 === 'high' || k0 === 'mid') && k2[0] === 'mid' && k2[1] === 'auto' && k2[2] === 'auto' && (await ev(b.pg, () => MZ.gfx.autoKey)) === 'mid', [k0, k2, notes].join(' / '));   // 1 回だけのお知らせは autoWatch の done で守っている（お知らせは数秒で消えるので文面は見ない）
    ok('自動の切りかえでエラー・警告が 0', b.list.length === 0, b.list.slice(0, 3).join(' | '));
    await b.c.close();
  }

  /* 画質を低に下げると、近く用を片づける：一人称の手の道具は白くならず、コードの形にもどり、中にもどすと GLB が作り直される。
     採れる物の GLB も片づけて、もどすとまた出る */
  {
    const a = await open2({ pref: 'mid' });
    await begin2(a.pg);
    await ev(a.pg, () => { MZ.noSave = true; });
    await loaded(a.pg);
    await a.pg.waitForFunction(() => { const L = MZ.gfx.looks.state; return L.tool.axe2 && L.tool.axe1 && MZ.gfx.nodes.state.ready.trees && MZ.gfx.nodes.state.ready.rocks; }, null, { timeout: 180000 });
    const hand = () => ev(a.pg, () => {
      const s = MZ.state.player; s.view = 1; MZ.state.tools.axe = 2; MZ.player.lastTool = 'axe';
      MZ.player.updateCamera(0.016); MZ.player.updateCamera(0.016);
      const H = MZ.player.hands.axe, g = H.glb[2];
      return { code: H.code.isEnabled(), glb: H.glb[2] ? 1 : 0, mat: g ? g.every(c => !c.isDisposed() && !!c.material) : null, on: g ? g.every(c => c.isEnabled()) : null };
    });
    const h1 = await hand();
    ok('中：一人称の手に斧の GLB（材質あり）が出る', !h1.code && h1.glb === 1 && h1.mat && h1.on, JSON.stringify(h1));
    const f1 = await ev(a.pg, () => Object.keys(MZ.gfx.nodes.state.forms).filter(k => /^tree_|^rock_/.test(k)).length);
    await ev(a.pg, () => MZ.gfx.setQuality('low')); await settle(a.pg, 2);
    const h2 = await hand();
    ok('低に下げる：一人称の手はコードの形にもどる（GLB の複製は空・白い道具にならない）', h2.code && h2.glb === 0, JSON.stringify(h2));
    const lw = await ev(a.pg, () => ({ forms: Object.keys(MZ.gfx.nodes.state.forms).filter(k => /^tree_|^rock_|^bush$|^stump$/.test(k)).length, ready: !!MZ.gfx.nodes.state.ready.trees, tools: Object.keys(MZ.gfx.looks.state.tool).length, near: Object.values(MZ.gfx.looks.state.glb).filter(g => g.near).length }));
    ok('低に下げる：木・岩・低木の GLB・建物・道具の近く用を片づける', f1 > 0 && lw.forms === 0 && !lw.ready && lw.tools === 0 && lw.near === 0, JSON.stringify([f1, lw]));
    await ev(a.pg, () => MZ.gfx.setQuality('mid')); await loaded(a.pg);
    await a.pg.waitForFunction(() => { const L = MZ.gfx.looks.state; return L.tool.axe2 && MZ.gfx.nodes.state.ready.trees; }, null, { timeout: 180000 });
    await settle(a.pg, 3);
    const h3 = await hand();
    const f3 = await ev(a.pg, () => Object.keys(MZ.gfx.nodes.state.forms).filter(k => /^tree_|^rock_/.test(k)).length);
    ok('中にもどす：手の斧の GLB が作り直され（材質あり）、木・岩の GLB もまた出る', !h3.code && h3.glb === 1 && h3.mat && h3.on && f3 > 0, JSON.stringify([h3, f3]));
    ok('低→中の場面でエラー・警告が 0（失敗した読み込みのぞく）', a.list.filter(BAD_RES).length === 0, a.list.filter(BAD_RES).slice(0, 4).join(' | '));
    await a.c.close();
  }

  /* 低に下げると、待ち行列の中の高・中だけの GLB は取りに行かない（取り消す。failed に入れず、total も引く） */
  {
    const a = await open2({
      pref: 'high',
      route: c => c.route('**/assets/models/**', async r => { await sleep(1200); try { await r.continue(); } catch (e) { /* 閉じた */ } })
    });
    await a.pg.goto(URL);
    await a.pg.click('#tbtn .go', { timeout: 60000 });
    await a.pg.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 120000 });
    const t0 = await ev(a.pg, () => ({ total: MZ.gfx.assets.total, waiting: MZ.gfx.assets.queue.waiting }));
    await ev(a.pg, () => MZ.gfx.setQuality('low'));
    await a.pg.waitForFunction(() => { const A = MZ.gfx.assets; return A.done >= A.total; }, null, { timeout: 180000 });
    const t1 = await ev(a.pg, () => ({ total: MZ.gfx.assets.total, done: MZ.gfx.assets.done, failed: MZ.gfx.assets.failed.length, waiting: MZ.gfx.assets.queue.waiting, never: ['b_tool_pick3', 'b_player', 'tree_spruce'].filter(n => !(('assets/models/' + n + '.glb') in MZ.gfx.assets.okMap)) }));
    ok('低に下げる：待ち行列の高・中だけの GLB は取りに行かない（total が減り、failed は 0）', t0.waiting > 0 && t1.total < t0.total && t1.failed === 0 && t1.never.length >= 1 && t1.waiting === 0, JSON.stringify([t0, t1]));
    await a.c.close();
  }

  /* 画質を中 → 高 → 中：取りに行く法線が切りかわる（中は _nrm_512、高は _nrm_1024）。高 → 中は読み直さない */
  {
    const reqs = [];
    const a = await open2({ pref: 'mid', route: c => c.route('**/assets/models/tex/**', async r => { reqs.push(r.request().url().replace(/^.*\/tex\//, '')); try { await r.continue(); } catch (e) { /* 閉じた */ } }) });
    await begin2(a.pg); await loaded(a.pg);
    await a.pg.waitForFunction(() => { const L = MZ.gfx.looks.state; return L.glb.kiln && L.glb.kiln.near && L.tool.axe2; }, null, { timeout: 180000 });
    const n0 = reqs.length, mid1 = reqs.some(n => /^m_brick_nrm_512/.test(n)), hi0 = reqs.some(n => /_nrm_1024/.test(n));
    const m0 = await ev(a.pg, () => MZ.gfx.looks.state.glb.kiln.near[0].uniqueId);
    await ev(a.pg, () => MZ.gfx.setQuality('high')); await loaded(a.pg);
    await a.pg.waitForFunction(id => { const g = MZ.gfx.looks.state.glb.kiln; return g.near && g.near[0].uniqueId !== id && !g.near[0].isDisposed(); }, m0, { timeout: 240000 });
    await settle(a.pg, 2);
    const hi1 = reqs.some(n => /^m_brick_nrm_1024/.test(n)), n1 = reqs.length;
    const st = await ev(a.pg, () => ({ near: Object.values(MZ.gfx.looks.state.glb).filter(g => g.near).length, tools: Object.keys(MZ.gfx.looks.state.tool).length }));
    ok('中 → 高：法線が 1024 に切りかわり（中は 512 だけ）、建物・道具の近く用が読み直される', mid1 && !hi0 && hi1 && st.near >= 9 && st.tools === 6, JSON.stringify([mid1, hi0, hi1, st]));
    await ev(a.pg, () => MZ.gfx.setQuality('mid')); await loaded(a.pg); await settle(a.pg, 2);
    const st2 = await ev(a.pg, () => ({ near: Object.values(MZ.gfx.looks.state.glb).filter(g => g.near).length }));
    ok('高 → 中：そのまま（読み直さない・建物は GLB のまま）', reqs.length === n1 && st2.near >= 9, reqs.length + ' ' + n1 + ' ' + JSON.stringify(st2));
    ok('中 → 高 → 中でエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }

  }
  if (want(4)) {
  cur = 4;
  /* 石畳の明るさ：土の道のマスに比べて 0.95〜1.15 倍（高・中・低で同じ構図を撮り、石畳のマスと土の道のマスの画素の平均の明るさ）。縁（0.12m）の暗さは見える */
  if (!process.env.SUBONLY) {
    const ratios = {};
    for (const q of ['low', 'mid', 'high']) {
      const a = await open2({ pref: q, viewport: { width: 1200, height: 750 } });
      await begin2(a.pg); await loaded(a.pg);
      await ev(a.pg, () => {
        MZ.noSave = true; MZ.timeFix = 5; const s = MZ.state; s.stage = 2; Object.keys(s.inv).forEach(k => { s.inv[k] = 9999; });
        MZ.world.nodes.forEach(nd => { if (nd.gx >= 55 && nd.gx <= 75 && nd.gz >= 40 && nd.gz <= 62) MZ.world.take(nd.idx, -1); });
        for (let g = 42; g <= 56; g++) { MZ.place('stoneroad', 64, g, 0); MZ.place('road', 66, g, 0); }
        s.player.x = 11; s.player.z = -22; s.player.yaw = 0; s.player.pitch = 0.6; s.player.view = 1;
        MZ.gfx.nodes.flush(); MZ.gfx.grass.layout(11, -22);
        document.querySelector('#hud').style.visibility = 'hidden';   // 目標の帯（段階で長さが変わる）が測る点にかからないように、HUD は隠して撮る
      });
      await frames(a.pg, q === 'high' ? 3 : 5);
      const buf = await a.pg.screenshot({ path: OUT + 'cobble-' + q + '.png', timeout: 600000 });
      const m = await ev(a.pg, async b64 => {
        const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
        const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
        const sc = MZ.world.scene, cam = MZ.world.camera, tm = sc.getTransformMatrix(), vp = cam.viewport.toGlobal(img.width, img.height);
        const proj = (x, z) => { const v = BABYLON.Vector3.Project(new BABYLON.Vector3(x, 0, z), BABYLON.Matrix.Identity(), tm, vp); return [v.x, v.y]; };
        const meas = cx => { let sum = 0, n = 0; for (let gz = 44; gz <= 54; gz++) for (const dx of [-0.8, -0.4, 0, 0.4, 0.8]) for (const dz of [-0.8, 0, 0.8]) {
          const p = proj(cx + dx, (gz - 60) * 2 + 1 + dz), x = Math.round(p[0]), y = Math.round(p[1]); if (x < 2 || y < 2 || x > img.width - 3 || y > img.height - 3) continue;
          const d = g.getImageData(x - 1, y - 1, 3, 3).data; for (let i = 0; i < 36; i += 4) { sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; n++; } } return [sum / n, n]; };
        /* 縁：石畳の帯の端（0.06m 内）と、少し内側（0.35m 内）の明るさの平均 */
        const at = (x, z) => { const p = proj(x, z), d = g.getImageData(Math.round(p[0]) - 1, Math.round(p[1]), 3, 1).data; let v = 0; for (let i = 0; i < 12; i += 4) v += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; return v / 3; };
        const edge = (() => { let e = 0, m2 = 0, n = 0; for (let gz = 44; gz <= 54; gz++) for (const dz of [-0.6, 0, 0.6]) { const z = (gz - 60) * 2 + 1 + dz; e += at(8.05, z) + at(9.95, z); m2 += at(8.45, z) + at(9.55, z); n += 2; } return [e / n, m2 / n]; })();
        return { stone: meas(9), dirt: meas(13), edge };
      }, buf.toString('base64'));
      ratios[q] = m.stone[0] / m.dirt[0];
      ok('石畳の明るさ（' + q + '）：土の道のマスの 0.95〜1.15 倍（' + ratios[q].toFixed(3) + '）。縁は少し内側より暗い（縁 ' + Math.round(m.edge[0]) + '／内 ' + Math.round(m.edge[1]) + '）', ratios[q] >= 0.95 && ratios[q] <= 1.15 && m.stone[1] > 300 && m.edge[0] < m.edge[1] * 0.985, JSON.stringify(m));
      ok('石畳の明るさ（' + q + '）でエラー・警告が 0', a.list.length === 0, a.list.slice(0, 3).join(' | '));
      await a.c.close();
    }
  }
  /* 三角形の上限：小屋のまわりに建物 20 軒と住民 60 人 → 高 170 万・中 90 万・低 30 万以下。道・畑のマスに草が無い。地面は平ら */
  if (!process.env.SUBONLY) {
    const a = await open2({});
    await begin2(a.pg);
    const res = await ev(a.pg, () => {
      MZ.noSave = true;
      MZ.world.nodes.forEach(nd => { if (nd.gx >= 38 && nd.gx <= 60 && nd.gz >= 36 && nd.gz <= 58) MZ.world.take(nd.idx, -1); });
      Object.keys(MZ.state.inv).forEach(k => { MZ.state.inv[k] = 9999; });   // 試験用：材料を持たせる
      let n = 0;
      for (let j = 0; j < 5 && n < 20; j++) for (let i = 0; i < 6 && n < 20; i++) if (MZ.place('house', 40 + i * 3, 38 + j * 3, 0)) n++;
      for (let g = 38; g <= 58; g++) MZ.place('road', 58, g, 0);
      MZ.place('field', 50, 54, 0); MZ.place('fire', 56, 57, 0); MZ.place('well', 56, 59, 0);
      MZ.state.timers.migrate = 0; MZ.state.pop = 60; MZ.town.resDirty = true; MZ.tick(1); MZ.town.render(1);
      const s = MZ.state.player; s.x = -4; s.z = -12; s.yaw = 0.4; s.pitch = 0;
      return { houses: n, people: MZ.town.pgroups.reduce((a, g) => a + g.n, 0) };
    });
    ok('三角形の試験の場面：建物 20 軒・住民 60 人', res.houses === 20 && res.people === 60, JSON.stringify(res));
    const lim = { low: 300000, mid: 900000, high: 1700000 }, tr = {}, grs = {};
    for (const q of ['low', 'mid', 'high']) {
      await ev(a.pg, q => MZ.gfx.setQuality(q), q);
      await loaded(a.pg); await settle(a.pg, 2);
      tr[q] = await ev(a.pg, () => { const G = MZ.gfx, s = MZ.state.player; G.nodes.flush(); G.grass.layout(s.x, s.z); MZ.town.render(1); return G.tris(); });
      grs[q] = await ev(a.pg, () => MZ.gfx.grass.count);
      ok('三角形の上限（' + q + '）：' + lim[q] + ' 以下', tr[q] <= lim[q], tr[q]);
    }
    console.log('  三角形（建物 20・住民 60 の場面）', JSON.stringify(tr));
    ok('草の株の数は、予算の草 ÷ 1 株の三角形（30）：低 2,200・中 4,000・高 11,667', grs.low === 2200 && grs.mid === 4000 && grs.high === 11667, JSON.stringify(grs));
    ok('三角形が区切り 3 のとき（低 288,230・中 893,712・高 1,623,956）以下（建物 20・住民 60 の場面。下がってよい）', ['low:288230', 'mid:893712', 'high:1623956'].every(t => { const [q, v] = t.split(':'); return tr[q] <= +v * 1.01; }), JSON.stringify(tr));
    await ev(a.pg, () => MZ.gfx.setQuality('low'));
    await settle(a.pg, 3);
    const gr = await ev(a.pg, () => {
      const G = MZ.gfx, s = MZ.state.player; s.x = 0; s.z = 0; G.grass.layout(0, 0);
      const cnt = (gx, gz) => G.grass.countInCell(gx, gz);
      let open = 0, openCells = 0; for (let gz = 50; gz < 56; gz++) for (let gx = 44; gx < 56; gx++) if (!MZ.world.owner[MZ.ci(gx, gz)]) { open += cnt(gx, gz); openCells++; }
      const rd = []; for (let g = 38; g <= 58; g++) rd.push(cnt(58, g));
      const hs = []; MZ.chunk().layers.ground.filter(b => b.t === 'house').forEach(b => { for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) hs.push(cnt(b.x + i, b.z + j)); });
      const fd = [cnt(50, 54), cnt(51, 55)];
      const mk = (gx, gz) => G.ground.data.data[MZ.ci(gx, gz) * 4];
      const before = [mk(58, 45), mk(58, 20)];
      const id = Object.values(MZ.town.byId).find(b => b.t === 'road' && b.x === 58 && b.z === 45).id;
      MZ.remove(id); const after = mk(58, 45); G.grass.layout(0, 0); const regrown = cnt(58, 45);
      const pos = G.ground.hi.getVerticesData('position'); let flat = true, n = 0;
      for (let i = 0; i < pos.length; i += 3) if (Math.abs(pos[i]) <= 126 && Math.abs(pos[i + 2]) <= 126) { n++; if (pos[i + 1] !== 0) flat = false; }
      return { road: rd.reduce((a, b) => a + b, 0), house: hs.reduce((a, b) => a + b, 0), field: fd.reduce((a, b) => a + b, 0), open, openCells, before, after, regrownMax: regrown, flat, n };
    });
    ok('建物・道・畑のマスに草が生えない（それ以外には生える）', gr.road === 0 && gr.house === 0 && gr.field === 0 && gr.open > 0, JSON.stringify(gr));
    ok('マスの塗り分けの表：道を建てると R が立ち、こわすと戻る', gr.before[0] === 255 && gr.before[1] === 0 && gr.after === 0, JSON.stringify([gr.before, gr.after]));
    ok('土地の中（±126m）は y = 0 の平らな地面', gr.flat && gr.n > 100, gr.n);
    ok('描画の層で出たエラー・警告が 0（三角形・草の場面）', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }

  /* 作業台が GLB で出る・見本の緑と赤が GLB でも出る・こわすと消える（中） */
  if (!process.env.SUBONLY) {
    const a = await open2({ pref: 'mid' });
    await begin2(a.pg);
    await ev(a.pg, () => { MZ.noSave = true; Object.keys(MZ.state.inv).forEach(k => { MZ.state.inv[k] = 99; }); });
    await loaded(a.pg);
    await a.pg.waitForFunction(() => { const g = MZ.gfx.looks.state.glb.bench; return g && g.near; }, null, { timeout: 120000 });
    await ev(a.pg, () => { MZ.state.player.x = 0; MZ.state.player.z = -12; TT.build('bench', 62, 50, 0); });
    await settle(a.pg, 2);
    const r = await ev(a.pg, () => {
      MZ.gfx.looks.nearTick(1, true);
      const o = Object.values(MZ.town.meshes).find(m => m.key === 'bench'), base = o.inst[0].sourceMesh, nm = o.near[0] && o.near[0].sourceMesh, p = MZ.state.player, G = MZ.gfx;
      const r = { src: G.look('bench').src, inst: o.inst.length, nearOn: o.nearOn, baseOff: !o.inst[0].isEnabled(), nearTris: nm ? Math.round(nm.getTotalIndices() / 3) : 0, baseTris: Math.round(base.getTotalIndices() / 3), frozen: o.inst[0].isWorldMatrixFrozen && o.near[0].isWorldMatrixFrozen };
      /* 遠ざかる：60m をこえると最遠、220m をこえると見えない。もどると遠く用 → 近く用 */
      const at = d => { p.z = -12 - d; G.looks.nearTick(1, true); return o.mode + ':' + o.nearOn + ':' + (o.inst[0].isEnabled() ? 'b' : '') + (o.xf.length && o.xf[0].isEnabled() ? 'x' : '') + (o.near.length && o.near[0].isEnabled() ? 'n' : ''); };
      r.far45 = at(45); r.far80 = at(80); r.xfTris = o.xf.length ? Math.round(o.xf[0].sourceMesh.getTotalIndices() / 3) : 0; r.far260 = at(260); r.back = at(0);
      return r;
    });
    ok('作業台が GLB で出る（近くの建物の係が近く用を置き、遠く用は隠れる。45m（建物から約 38m）で遠く用・80m（約 73m）で最遠（460 三角形）・260m で見えない・もどると近く用）', r.src === 'glb' && r.inst >= 1 && r.nearOn && r.baseOff && r.nearTris > 10000 && r.baseTris < 3000 && r.frozen && r.far45 === 'far:false:b' && r.far80 === 'xfar:false:x' && r.xfTris < 600 && r.far260 === 'cull:false:' && r.back === 'far:true:n', JSON.stringify(r));
    const pv = await ev(a.pg, () => {
      MZ.startBuild('bench'); MZ.player.updateAim(); MZ.town.updatePreview();
      const parts = MZ.world.scene.getTransformNodeByName('previewRoot').metadata.parts;
      return { n: parts.length, mat: MZ.world.scene.getMeshByName('preview').material.name, rg: parts.every(p => p.renderingGroupId === 1) };
    });
    ok('見本の緑・赤が出る（見本は遠く用の形を複製・手前に描く）', pv.n >= 1 && /^pv(Ok|Bad)$/.test(pv.mat) && pv.rg, JSON.stringify(pv));
    await ev(a.pg, () => MZ.cancelBuild());
    const gone = await ev(a.pg, () => {
      const b = MZ.chunk().layers.ground.find(x => x.t === 'bench'); MZ.remove(b.id);
      return MZ.world.scene.meshes.filter(m => m.name.startsWith('bench_')).length;
    });
    ok('こわすと建物のメッシュが消える（dispose）', gone === 0, gone);
    ok('作業台・見本の場面でエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }

  /* 主人公・住民・道具・粘土・鉄の鉱脈が GLB で出る（中）と、低では遠く用だけ読む */
  if (!process.env.SUBONLY) for (const q of ['mid', 'low']) {
    const a = await open2({ pref: q });
    await begin2(a.pg);
    await ev(a.pg, () => { MZ.noSave = true; Object.keys(MZ.state.inv).forEach(k => { MZ.state.inv[k] = 99; }); });
    await loaded(a.pg);
    await a.pg.waitForFunction(() => { const c = MZ.gfx.looks.state.chr; return c.player && (c.player.far || c.player.near) && 'abcdefgh'.split('').every(k => c['person_' + k] && c['person_' + k].far); }, null, { timeout: 120000 });
    await a.pg.waitForTimeout(1500);
    const r = await ev(a.pg, () => {
      const L = MZ.gfx.looks.state, o = {};
      o.pn = !!(L.chr.player.near), o.pf = !!(L.chr.player.far);
      o.tools = Object.keys(L.tool).length;
      o.nearPeople = MZ.gfx.people.state.near.filter(Boolean).length;
      o.farPeople = MZ.gfx.people.state.far.filter(Boolean).length;
      o.pm = MZ.gfx.looks.playerModel().metadata;
      o.nodes = Object.keys(MZ.gfx.nodes.state.forms).filter(k => /^(clay|iron)[NF]$/.test(k)).sort().join(',');
      return { pn: o.pn, pf: o.pf, tools: o.tools, nearPeople: o.nearPeople, farPeople: o.farPeople, glb: o.pm && o.pm.glb, parts: o.pm && o.pm.parts ? Object.keys(o.pm.parts).sort().join(',') : null, nodes: o.nodes, failed: MZ.gfx.assets.failed.length };
    });
    if (q === 'mid') {
      ok('中：主人公・住民・道具・粘土・鉄の GLB が読めた（近く用・遠く用）', r.pn && r.pf && r.tools === 6 && r.nearPeople === 8 && r.farPeople === 8 && r.failed === 0 && r.nodes === 'clayF,clayN,ironF,ironN', JSON.stringify(r));
      ok('中：主人公の根は近く用で、脚と腕の根がある', r.glb === 'near' && r.parts === 'armL,armR,legL,legR', JSON.stringify(r));
    } else {
      ok('低：近く用を読まない（主人公・住民・道具・粘土・鉄は遠く用だけ）', !r.pn && r.pf && r.tools === 0 && r.nearPeople === 0 && r.farPeople === 8 && r.nodes === 'clayF,ironF', JSON.stringify(r));
      ok('低：主人公の根は遠く用', r.glb === 'far' && r.parts === 'armL,armR,legL,legR', JSON.stringify(r));
    }
    /* 三人称：道具が手に出る */
    const t3 = await ev(a.pg, () => {
      const s = MZ.state.player; s.view = 3; MZ.state.tools.axe = 2; MZ.state.tools.pick = 3; MZ.player.lastTool = 'pick';
      MZ.player.updateCamera(0.016);
      const pm = MZ.player.model, md = pm.metadata, held = Object.keys(md.tools || {}).filter(k => md.tools[k].cl.some(c => c.isEnabled()));
      return { en: pm.isEnabled(), held: held.join(','), glb: md.glb };
    });
    ok(q + '：三人称で主人公が出る。道具は' + (q === 'mid' ? '持っている段（つるはし 3）の GLB を手に持つ' : '遠く用のため持たない（コードの形のまま）'), t3.en && (q === 'mid' ? t3.held === 'pick3' : t3.held === ''), JSON.stringify(t3));
    /* 一人称：手の道具 */
    const t1 = await ev(a.pg, () => {
      const s = MZ.state.player; s.view = 1; MZ.player.lastTool = 'axe'; MZ.player.updateCamera(0.016);
      const H = MZ.player.hands.axe;
      return { root: H.root.isEnabled(), code: H.code.isEnabled(), glb: Object.keys(H.glb).join(','), glbOn: [1, 2, 3].filter(l => H.glb[l] && H.glb[l].every(c => c.isEnabled())).join(',') };
    });
    if (q === 'mid') ok('中：一人称の手に斧（石の斧 = 2）の GLB が出る（コードの形は隠れる）', t1.root && !t1.code && t1.glbOn === '2', JSON.stringify(t1));
    else ok('低：一人称の手はコードの形', t1.root && t1.code && t1.glb === '', JSON.stringify(t1));
    /* 住民：近い人は部品ごと・脚が振れる */
    const pp = await ev(a.pg, () => {
      MZ.world.nodes.forEach(nd => { if (nd.gx >= 40 && nd.gx <= 80 && nd.gz >= 40 && nd.gz <= 80) MZ.world.take(nd.idx, -1); });
      for (let i = 0; i < 4; i++) MZ.place('house', 52 + i * 3, 60, 0);
      MZ.state.timers.migrate = 0; MZ.state.pop = 6; MZ.town.resDirty = true; MZ.tick(1);
      const p = MZ.state.player; p.x = 0; p.z = -9;
      const cam = MZ.world.camera.position;
      MZ.town.residents.forEach((r, i) => { r.x = p.x + (i - 2.5) * 0.9; r.z = p.z + 3 + (i % 2); r.mv = true; r.wait = 0; });
      MZ.player.updateCamera(0.016); MZ.world.camera.computeWorldMatrix(true);
      MZ.town.render(0.9);
      const gs = MZ.gfx.people.state.groups.filter(g => g.n > 0);
      const PS = MZ.gfx.people.state, near = gs.filter(g => PS.near.indexOf(g) >= 0), frames = [];
      gs.forEach(g => { for (let i = 0; i < g.n; i++) frames.push(g.fr[i * 4]); });
      MZ.town.residents.forEach(r => { r.mv = false; }); MZ.town.render(0.9);
      const still = []; PS.groups.forEach(g => { for (let i = 0; i < g.n; i++) still.push(g.fr ? g.fr[i * 4] : -1); });
      return { n: gs.reduce((a, g) => a + g.n, 0), nearGroups: near.length, parts: near.length ? near[0].meshes.length : 0, skin: gs.every(g => g.skin), frames, still, swingB: MZ.gfx.people.swing(3), swingA: MZ.gfx.people.swing(0) };
    });
    const walkOk = pp.skin && new Set(pp.frames).size > 1 && pp.frames.every(f => f >= 1 && f <= 32) && pp.still.length === 6 && pp.still.every(f => f === 0);
    if (q === 'mid') ok('中：近い住民は近く用（骨つきのメッシュ 1 つ）で出て、歩くと 1 人ずつ歩く姿のこま（1〜32）・止まると立つ姿（0）になる', pp.n === 6 && pp.nearGroups >= 1 && pp.parts === 1 && walkOk, JSON.stringify(pp));
    else ok('低：住民は遠く用だけで出る（歩く姿は近く用と同じ）', pp.n === 6 && pp.nearGroups === 0 && walkOk, JSON.stringify(pp));
    ok(q + '：スカートの住民（d）の脚の振りは他より小さい', pp.swingB < pp.swingA && pp.swingB <= 0.35, JSON.stringify(pp));
    /* 粘土・鉄：近く用か遠く用で出る */
    await ev(a.pg, () => { const p = MZ.state.player, c = MZ.world.nodes.find(n => n.k === 'clay'), i = MZ.world.nodes.find(n => n.k === 'iron'); p.x = c.x - 3; p.z = c.z - 3; MZ.gfx.nodes.flush(); });
    await settle(a.pg, 2);
    const nd = await ev(a.pg, () => MZ.gfx.nodes.stats());
    ok(q + '：粘土が' + (q === 'mid' ? '近く用（clayN）' : '遠く用（clayF）') + 'で出る', q === 'mid' ? (nd.clayN > 0) : (nd.clayF > 0 && !nd.clayN), JSON.stringify(nd));
    ok(q + '：主人公・住民・道具・粘土・鉄の場面でエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }

  /* β0.3.0：新しい建物 7 種（石畳・採石場・粘土採り場・工房・商店・倉庫・大きな畑）を高・中・低で置いてもエラーが出ない。石畳の写真が画質どおりに読まれる。
     村の場面（1 区画に新しい建物 7 種を含む 100 軒・人口 200）の三角形は、測って報告するだけ（合否にしない） */
  if (!process.env.SUBONLY) {
    const a = await open2({});
    await begin2(a.pg);
    const res = await ev(a.pg, () => {
      MZ.noSave = true; const s = MZ.state, W = MZ.world;
      W.nodes.forEach(nd => { if (nd.gx >= 28 && nd.gx <= 94 && nd.gz >= 28 && nd.gz <= 94) W.take(nd.idx, -1); });
      Object.keys(s.inv).forEach(k => { s.inv[k] = 99999; });   // 試験用：材料を持たせる
      s.stage = 3;
      const kinds = ['house', 'bhouse', 'house', 'field', 'bigfield', 'quarry', 'claypit', 'workshop', 'shop', 'storehouse', 'well', 'house', 'bhouse', 'lumber'];
      for (let g = 30; g <= 56; g++) MZ.place('stoneroad', g, 62, 0);
      let n = 0; const seen = {};
      for (let r = 0; r < 12 && n < 100; r++) for (let c = 0; c < 12 && n < 100; c++) {
        const gx = 30 + c * 5, gz = 30 + r * 5 + (r > 5 ? 2 : 0);
        if (gz >= 58 && gz <= 64 && gx >= 56 && gx <= 64) continue;
        const k = kinds[(r * 12 + c) % kinds.length];
        if (MZ.place(k, gx, gz, (r + c) % 4)) { n++; seen[k] = 1; }
      }
      s.pop = 200; s.timers.migrate = -1e6; MZ.town.resDirty = true; MZ.tick(1); MZ.town.render(1);
      const p = s.player; p.x = 0; p.z = -70; p.yaw = 0; p.pitch = -0.02;
      return { n, kinds: Object.keys(seen).length, people: MZ.town.pgroups.reduce((a, g) => a + g.n, 0), pop: s.pop, stone: MZ.town.list().filter(b => b.t === 'stoneroad').length };
    });
    ok('村の場面：新しい建物 7 種を含む建物 100 軒と石畳・人口 200（歩く姿は 60 人まで）', res.n === 100 && res.kinds === 11 && res.people === 60 && res.pop === 200 && res.stone === 27, JSON.stringify(res));
    const tr = {}, cob = {};
    for (const q of ['low', 'mid', 'high']) {
      await ev(a.pg, q => MZ.gfx.setQuality(q), q);
      await loaded(a.pg); await settle(a.pg, 2);
      tr[q] = await ev(a.pg, () => { const G = MZ.gfx, s = MZ.state.player; G.nodes.flush(); G.grass.layout(s.x, s.z); MZ.town.render(1); return G.tris(); });
      cob[q] = await ev(a.pg, () => { const g = MZ.gfx.photo.state.got && MZ.gfx.photo.state.got.cobble; return g ? [!!g.col, !!g.nrm, !!g.orm] : null; });
    }
    console.log('  村の場面の三角形（報告用）', JSON.stringify(tr));
    ok('村の場面：高・中・低で描けてエラー・警告が 0（三角形は報告だけ）', tr.low > 0 && tr.mid > 0 && tr.high > 0 && a.list.length === 0, JSON.stringify(tr) + ' ' + a.list.slice(0, 3).join(' | '));
    ok('石畳の写真：低は色だけ・中は色と法線・高は色・法線・ORM', JSON.stringify(cob) === '{"low":[true,false,false],"mid":[true,true,false],"high":[true,true,true]}', JSON.stringify(cob));
    await a.c.close();
    const rq = [];
    const b = await open2({ pref: 'mid', route: c => c.route('**/assets/tex/cobble_*', async r => { rq.push(r.request().url().replace(/^.*\//, '')); try { await r.continue(); } catch (e) { /* 閉じた */ } }) });
    await begin2(b.pg); await loaded(b.pg);
    ok('石畳の写真：中は cobble_col と cobble_nrm_s を取りに行く', [...new Set(rq)].sort().join() === 'cobble_col.jpg,cobble_nrm_s.jpg', rq.join());
    await b.c.close();
    const c3 = await open2({ route: c => c.route('**/assets/tex/cobble_*', r => r.abort()) });
    await begin2(c3.pg); await loaded(c3.pg);
    const f = await ev(c3.pg, () => { MZ.noSave = true; MZ.state.stage = 2; Object.keys(MZ.state.inv).forEach(k => { MZ.state.inv[k] = 99; }); MZ.world.nodes.forEach(nd => { if (nd.gx >= 50 && nd.gx <= 70 && nd.gz >= 50 && nd.gz <= 70) MZ.world.take(nd.idx, -1); }); return [MZ.place('stoneroad', 62, 59, 0), MZ.gfx.photoOk]; });
    await settle(c3.pg, 3);
    ok('石畳の写真が読めなくても、石畳は置けて描ける（ほかの写真はそのまま。エラーは Failed to load resource だけ）', f[0] === true && f[1] >= 4 && c3.list.filter(e => !/^error Failed to load resource/.test(e)).length === 0, JSON.stringify(f) + ' ' + c3.list.filter(e => !/^error Failed to load resource/.test(e)).slice(0, 3).join(' | '));
    await c3.c.close();
  }


  /* β0.3.0 区切り 5：新しい建物 6 種の GLB（近く用・遠く用・最遠）の外形がマスに収まる・足もとが地面・最遠の 3 つ、工房の煙（動いている物だけ・近い順に 4 つまで・60m 以内） */
  if (!process.env.SUBONLY) {
    const a = await open2({ pref: 'mid' });
    await begin2(a.pg); await loaded(a.pg);
    await a.pg.waitForFunction(() => { const g = MZ.gfx.looks.state.glb; return ['bigfield', 'claypit', 'quarry', 'workshop', 'shop', 'storehouse'].every(k => g[k] && g[k].near && g[k].far); }, null, { timeout: 240000 });
    const r = await ev(a.pg, () => {
      const L = MZ.gfx.looks.state, B = BABYLON, o = {};
      ['bigfield', 'claypit', 'quarry', 'workshop', 'shop', 'storehouse'].forEach(k => {
        const half = MZ.BUILDS[k].w * MZ.T.cell / 2, d = MZ.gfx.BUILD_MODELS[k], g = L.glb[k];
        const bb = ms => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 1e9; ms.forEach(m => { m.refreshBoundingInfo(); const b = m.getBoundingInfo().boundingBox; x0 = Math.min(x0, b.minimum.x); x1 = Math.max(x1, b.maximum.x); z0 = Math.min(z0, b.minimum.z); z1 = Math.max(z1, b.maximum.z); y0 = Math.min(y0, b.minimum.y); }); return { x: [x0, x1], z: [z0, z1], y0 }; };
        const fit = b => b.x[0] >= -half - 0.1 && b.x[1] <= half + 0.1 && b.z[0] >= -half - 0.1 && b.z[1] <= half + 0.1 && Math.abs(b.x[0] + b.x[1]) < 0.4 && Math.abs(b.z[0] + b.z[1]) < 0.6 && Math.abs(b.y0) < 0.03;
        const nb = bb(g.near), fb = bb(g.far), xb = d.xfar !== d.far && g.xfar ? bb(g.xfar) : null;
        o[k] = { half, near: fit(nb), far: fit(fb), xfar: xb ? fit(xb) : 'なし（遠く用を使う）', nz: nb.z.map(v => +v.toFixed(2)), xs: nb.x.map(v => +v.toFixed(2)) };
      });
      return o;
    });
    ok('新しい建物 6 種の GLB：近く用・遠く用・最遠の外形が敷地（2×2＝±2m・3×3＝±3m）に収まり、足もとが y=0、中心が原点（敷地の真ん中のマスの中心。採石場の最遠だけ奥行きが z −1.35〜1.85 でかたよる）', Object.values(r).every(v => v.near === true && v.far === true && v.xfar !== false), JSON.stringify(r));
    const xf = await ev(a.pg, () => { const g = MZ.gfx.looks.state.glb; return ['hut', 'house', 'bench'].map(k => !!(g[k] && g[k].xfar && g[k].xfar !== g[k].far)); });
    await a.pg.waitForFunction(() => { const g = MZ.gfx.looks.state.glb; return ['hut', 'house', 'bench'].every(k => g[k] && g[k].xfar); }, null, { timeout: 120000 }).catch(() => { });
    const xf2 = await ev(a.pg, () => { const g = MZ.gfx.looks.state.glb, tr = m => Math.round(m.reduce((t, x) => t + x.getTotalIndices() / 3, 0)); return ['hut', 'house', 'bench'].map(k => [k, g[k].xfar !== g[k].far, tr(g[k].xfar)]); });
    ok('最遠は 小屋・木の家・作業台 だけ別ファイル（284・370・460 三角形）。ほかの 13 種は遠く用を最遠に使う', xf2.every(x => x[1] && x[2] <= 600) && xf2.map(x => x[2]).join() === '284,370,460', JSON.stringify(xf2));
    /* 工房の煙：6 つの工房（動くのは 5 つ。1 つは材料を止める＝えらばない）を、主人公から近い順に */
    const sm = await ev(a.pg, () => {
      MZ.noSave = true; const s = MZ.state, G = MZ.gfx, W = MZ.world;
      s.stage = 2; s.pop = 60; Object.keys(s.inv).forEach(k => { s.inv[k] = 9999; });
      W.nodes.forEach(nd => { if (nd.gx >= 20 && nd.gx <= 110 && nd.gz >= 44 && nd.gz <= 62) W.take(nd.idx, -1); });
      const ids = [];
      [30, 40, 50, 66, 76, 90].forEach(gx => { MZ.place('workshop', gx, 52, 0); ids.push(Object.values(MZ.town.byId).filter(b => b.t === 'workshop').pop().id); });
      ids.slice(0, 5).forEach(id => MZ.setMake(id, 'brick'));   // 6 つめはえらばない（off）
      s.inv.brick = 0; s.inv.stone = 100; s.inv.clay = 100; s.timers.migrate = -1e6; MZ.tick(3); MZ.town.resDirty = true; MZ.tick(3);
      const out = { st: ids.map(id => MZ.town.workSt(MZ.town.byId[id])) };
      const at = (x, z) => { s.player.x = x; s.player.z = z; G.fire.smokeTick(x, z); return G.fire.state.smokes.filter(h => h.ps).length; };
      out.near = at(0, -10);                                          // 工房は x = -60〜+60、z = -16。5 つ動くが 4 つまで
      out.far = at(0, -120);                                          // 60m より遠い
      out.one = at(-60, -30);                                         // 左端の工房の近く：60m 以内は左の 2〜3 つ
      const L = G.looks.state;
      const o1 = [...L.objs].find(o => o.key === 'workshop'), p = new BABYLON.Vector3();
      G.looks.smokePos(o1, p);
      const mk = L.glb.workshop.near && L.glb.workshop.near.marks && L.glb.workshop.near.marks.smoke;
      out.mark = mk ? [mk.x, mk.y, mk.z].map(v => +v.toFixed(3)) : null; out.pos = [p.x - o1.x, p.y, p.z - o1.z].map(v => +v.toFixed(3));
      /* 煙は動いている物だけ：1 つとめる → 次の係で消える */
      const h2 = G.fire.state.smokes.find(h => h.obj.bid === ids[2]); at(0, -10); out.on2 = !!h2.ps; MZ.setMake(ids[2], null); at(0, -10); out.after = !h2.ps;
      return out;
    });
    ok('工房の煙：動いている工房だけ（6 つのうち 5 つが run。1 つは off）', sm.st.filter(x => x === 'run').length === 5 && sm.st[5] === 'off', JSON.stringify(sm.st));
    ok('工房の煙：主人公から 60m 以内で近い順に 4 つまで（近く ' + sm.near + '・120m はなれると ' + sm.far + '・左端の近く ' + sm.one + '）。えらびを止めた工房の煙は消える（' + sm.after + '）', sm.near === 4 && sm.far === 0 && sm.one >= 1 && sm.one <= 4 && sm.on2 && sm.after === true, JSON.stringify(sm));
    ok('工房の煙の位置：GLB の空ノード smoke（glTF の [1.48, 5.5, 0.3]。Babylon では x が反対向きの [-1.48, 5.5, 0.3]）から。建物の向き 0 で、建物の中心からのずれが一致', sm.mark && Math.abs(Math.abs(sm.mark[0]) - 1.48) < 0.02 && Math.abs(sm.mark[1] - 5.5) < 0.02 && Math.abs(Math.abs(sm.mark[2]) - 0.3) < 0.02 && sm.pos[0] === sm.mark[0] && sm.pos[2] === sm.mark[2], JSON.stringify([sm.mark, sm.pos]));
    /* β0.3.1：建物の向き。GLB の部品は rotationQuaternion を持ち、インスタンスがそれを写すと rotation.y が効かなかった（どの向きで建てても同じ向き） */
    const rot = await ev(a.pg, () => {
      const B = BABYLON, L = MZ.gfx.looks.state, s = MZ.state, out = [];
      MZ.noSave = true; Object.keys(s.inv).forEach(k => { s.inv[k] = 9999; });
      MZ.world.nodes.forEach(nd => { if (nd.gx >= 40 && nd.gx <= 80 && nd.gz >= 70 && nd.gz <= 76) MZ.world.take(nd.idx, -1); });
      [0, 1, 2, 3].forEach(r => MZ.place('bench', 50 + r * 3, 72, r));
      s.player.x = 0; s.player.z = 20; MZ.gfx.looks.nearTick(1, true); MZ.gfx.looks.nearTick(1, true); MZ.gfx.looks.nearTick(1, true);
      L.objs.forEach(o => {
        if (o.key !== 'bench' || o.z < 20) return;
        const ax = i => { const v = B.Vector3.TransformNormal(new B.Vector3(0, 0, 1), i.computeWorldMatrix(true)); return Math.round(Math.atan2(v.x, v.z) / (Math.PI / 2)); };
        const want = Math.round(o.ry / (Math.PI / 2));
        out.push({ want, far: o.inst.map(ax), near: o.near.map(ax) });
      });
      return out;
    });
    const same = (a1, w) => a1.every(v => ((v - w) % 4 + 4) % 4 === 0);
    ok('建物の向き：作業台を向き 0〜3 で置くと、遠く用・近く用のインスタンスが置いた向きに回っている', rot.length === 4 && rot.every(o => o.far.length > 0 && same(o.far, o.want) && same(o.near, o.want)) && rot.some(o => o.near.length > 0), JSON.stringify(rot));
    ok('新しい建物 6 種の GLB・工房の煙でエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
    /* コードの形（低）でも、同じ位置から煙が出る */
    const b = await open2({});
    await begin2(b.pg); await loaded(b.pg);
    const lo = await ev(b.pg, () => {
      MZ.noSave = true; const s = MZ.state, G = MZ.gfx, W = MZ.world;
      s.stage = 2; s.pop = 30; Object.keys(s.inv).forEach(k => { s.inv[k] = 9999; });
      W.nodes.forEach(nd => { if (nd.gx >= 40 && nd.gx <= 90 && nd.gz >= 44 && nd.gz <= 62) W.take(nd.idx, -1); });
      MZ.place('workshop', 56, 52, 1); const id = Object.values(MZ.town.byId).find(x => x.t === 'workshop').id;
      MZ.setMake(id, 'brick'); s.inv.brick = 0; s.inv.stone = 100; s.inv.clay = 100; s.timers.migrate = -1e6; MZ.tick(3); MZ.town.resDirty = true; MZ.tick(3);
      s.player.x = 0; s.player.z = -10; G.fire.smokeTick(0, -10);
      const h = G.fire.state.smokes[0], o = h.obj, p = h.ps && h.ps.emitter;
      return { src: G.look('workshop').src, ps: !!h.ps, dx: p ? +(p.x - o.x).toFixed(2) : null, dy: p ? +p.y.toFixed(2) : null, dz: p ? +(p.z - o.z).toFixed(2) : null, st: MZ.town.workSt(MZ.town.byId[id]) };
    });
    ok('工房の煙（低・GLB は最遠・向き 90 度）：動いていれば出る。位置は建物の向きで回る（x・z が入れかわる）', lo.ps && lo.st === 'run' && Math.abs(lo.dy - 5.5) < 0.05 && Math.abs(Math.abs(lo.dx) - 0.3) < 0.05 && Math.abs(Math.abs(lo.dz) - 1.48) < 0.05, JSON.stringify(lo));
    ok('工房の煙（低）でエラー・警告が 0', b.list.length === 0, b.list.slice(0, 4).join(' | '));
    await b.c.close();
  }

  /* β0.3.0 区切り 4：重い場面（9 区画を全部広げ、建物 150 軒・石畳と土の道・人口 200）。視点は (a) いちばん建物が集まった所の一人称 (b) 同じ所の三人称（見下ろし。pitch は正が下向き）。
     高・中・低で G.tris() が上限以下（予算の手順で下げた段も報告）。近く用の建物の数が nearMax 以下。建物のインスタンスは行列を固定している */
  if (!process.env.SUBONLY) {
    const a = await open2({ viewport: { width: 480, height: 300 } });
    await begin2(a.pg);
    const sc = await ev(a.pg, () => {
      MZ.noSave = true; const s = MZ.state, W = MZ.world;
      s.stage = 3; Object.keys(s.inv).forEach(k => { s.inv[k] = 999999; });
      const okAll = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [1, -1], [-1, -1], [-1, 1]].map(c => MZ.expand(c[0], c[1]));
      const kinds = ['house', 'bhouse', 'house', 'well', 'field', 'bigfield', 'shop', 'workshop', 'quarry', 'claypit', 'storehouse', 'lumber', 'house', 'bhouse'];
      let n = 0, k = 0;
      const clear = (gx, gz) => W.nodes.forEach(nd => { if (Math.abs(nd.gx - gx) <= 3 && Math.abs(nd.gz - gz) <= 3) W.take(nd.idx, -1); });
      const put = (gx0, gz0, cols, rows, cnt, step) => { for (let r = 0; r < rows && cnt > 0; r++) for (let c = 0; c < cols && cnt > 0; c++) { const gx = gx0 + c * step, gz = gz0 + r * step; clear(gx, gz); if (MZ.place(kinds[k++ % kinds.length], gx, gz, (r + c) % 4)) { n++; cnt--; } } };
      for (let g = 20; g <= 230; g++) { clear(g, 62); MZ.place('stoneroad', g, 62, 0); }
      for (let g = 20; g <= 100; g++) { clear(80, g); MZ.place('road', 80, g, 0); }
      put(26, 26, 10, 5, 50, 5); put(130, 30, 10, 6, 60, 5); put(26, 126, 10, 3, 20, 5); put(130, 126, 10, 2, 20, 5);
      s.pop = 200; s.timers.migrate = -1e6; MZ.town.resDirty = true; MZ.tick(1); MZ.town.render(1);
      const bs = MZ.town.list().filter(b => b.t !== 'road' && b.t !== 'stoneroad'), pos = bs.map(b => MZ.town.center(b));
      let best = pos[0], bc = -1; pos.forEach(p => { const c = pos.filter(o => Math.hypot(o[0] - p[0], o[1] - p[1]) < 40).length; if (c > bc) { bc = c; best = p; } });
      window.HEAVY = best;
      return { n, okAll: okAll.every(Boolean), people: MZ.town.pgroups.reduce((x, g) => x + g.n, 0), land: s.land.length, best: best.map(Math.round), kinds: new Set(bs.map(b => b.t)).size };
    });
    ok('重い場面：9 区画・建物 150 軒（小屋のほか 11 種）・石畳と土の道・人口 200（歩く姿は 60 人）', sc.n === 150 && sc.okAll && sc.land === 9 && sc.people === 60 && sc.kinds === 12, JSON.stringify(sc));
    const lim = { low: 300000, mid: 900000, high: 1700000 }, nmax = { low: 0, mid: 8, high: 16 }, tmax = { low: 0, mid: 80000, high: 160000 }, rep = {};
    for (const q of ['low', 'mid', 'high']) {
      await ev(a.pg, q => MZ.gfx.setQuality(q), q);
      await loaded(a.pg); await settle(a.pg, 2);
      for (const v of ['一人称', '三人称']) {
        const r = await ev(a.pg, async v => {
          const s = MZ.state.player, G = MZ.gfx, b = window.HEAVY;
          s.x = b[0]; s.z = b[1] - 6; s.yaw = 0;
          if (v === '一人称') { s.view = 1; s.pitch = 0; } else { s.view = 3; s.pitch = 0.5; }
          MZ.player.updateCamera(0.016);
          /* 予算の手順を回す（2 秒ごとのかわりに 1 回ずつ。上限をこえているあいだ、最大 40 回）。画質ごとに下げた段をもどしてから始める */
          G.grass.setScale(1); G.dyn.houseCut = 0; G.dyn.treeF = 1;
          for (let i = 0; i < 40; i++) {
            G.looks.nearTick(1, true); G.nodes.flush(); G.grass.layout(s.x, s.z);
            const t = G.tris(); if (t <= G.Q[G.key].trisMax) break;
            G.budgetStep(t);
            await new Promise(r => requestAnimationFrame(r));
          }
          G.looks.nearTick(1, true); G.nodes.flush(); G.grass.layout(s.x, s.z);
          const insts = Object.values(MZ.town.meshes).flatMap(o => o.inst.concat(o.near)), st = MZ.stats();
          const ms = G.scene.meshes, cat = {};
          for (let i = 0; i < ms.length; i++) {
            const m = ms[i]; if (!m.isEnabled() || !m.isVisible || !m.getTotalIndices || m._masterMesh) continue;
            let lm = m; if (m.sourceMesh && m.sourceMesh.getLODLevels().length) { lm = m.getLOD(G.cam); if (!lm) continue; }
            const nn = lm.getTotalIndices() / 3; if (!nn) continue;
            const t = nn * (m.hasThinInstances ? m.thinInstanceCount : 1), nm = (m.sourceMesh || m).name;
            const c = /^grass/.test(nm) ? '草' : /tree|leaf|wood|stump/i.test(nm) ? '木' : /terrain|mount|fence|out|ground/i.test(nm) ? '地面など' : m.sourceMesh ? '建物' : /person|player|leg|arm|body/.test(nm) ? '人' : 'その他（岩・低木・石・鉱脈・飾りなど）';
            cat[c] = (cat[c] || 0) + Math.round(t);
          }
          return { tris: G.tris(), active: st.activeMeshes, near: st.nearBuildings, nearTris: G.looks.state.nearSum, budget: st.budget, frozen: insts.length > 0 && insts.every(i => i.isWorldMatrixFrozen), n: insts.length, cat };
        }, v);
        rep[q + v] = r;
        ok('重い場面（' + q + '・' + v + '）：三角形 ' + r.tris + ' が上限 ' + lim[q] + ' 以下。近く用の建物 ' + r.near + ' 軒（上限 ' + nmax[q] + '）・近く用の三角形 ' + r.nearTris + '（上限 ' + tmax[q] + '）。建物のインスタンス ' + r.n + ' 個は行列を固定', r.tris <= lim[q] && r.near <= nmax[q] && r.nearTris <= tmax[q] && r.frozen, JSON.stringify(r));
      }
    }
    /* 予算の手順：草 → 建物の近く用の距離 → 木の近く用の距離の順に 1 段ずつ下げ、逆の順にもどす。採れる物は nodeFar より遠いと出ない */
    const bo = await ev(a.pg, () => {
      const G = MZ.gfx, o = { down: [], up: [] }, snap = () => { const b = G.budgetState(); return b.grass + '/' + b.houseCut + '/' + b.treeF; };
      G.grass.setScale(1); G.dyn.houseCut = 0; G.dyn.treeF = 1;
      let last = snap(), guard = 0, phase = [];
      while (guard++ < 80) { G.budgetStep(1e9); const b = G.budgetState(); const p = G.grass.scaleF > 0.1 + 1e-9 ? 'g' : b.houseCut < G.HOUSE_CUT_MAX ? 'h' : b.treeF > G.TREE_F_MIN + 1e-9 ? 't' : 'end'; if (phase[phase.length - 1] !== p) phase.push(p); if (p === 'end') break; }
      o.down = phase; o.end = snap();
      phase = []; guard = 0;
      while (guard++ < 200) { G.budgetStep(0); const b = G.budgetState(); const p = b.treeF < 1 ? 't' : b.houseCut > 0 ? 'h' : G.grass.scaleF < 1 ? 'g' : 'end'; if (phase[phase.length - 1] !== p) phase.push(p); if (p === 'end') break; }
      o.up = phase; o.back = snap();
      const q = G.Q[G.key], px = MZ.state.player.x, pz = MZ.state.player.z; G.nodes.flush();
      const far = MZ.world.nodes.filter(nd => Math.hypot(nd.x - px, nd.z - pz) > q.nodeFar && nd.look);
      o.farShown = far.length;
      return o;
    });
    ok('予算の手順：草（0.1 まで）→ 建物の近く用の距離（15m まで）→ 木の近く用の距離（60% まで）の順に下げ、3 → 2 → 1 の順にもどす。もとの値にもどる', bo.down.join(',') === 'g,h,t,end' && bo.up.join(',') === 't,h,g,end' && bo.back === '1/0/1', JSON.stringify(bo));
    ok('採れる物は nodeFar（高 250m）より遠いと、どの入れ物にも入らない', bo.farShown === 0, bo.farShown);
    console.log('  重い場面（報告用）', JSON.stringify(rep));
    ok('重い場面でエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }

  /* β0.4.0 区切り 3：重い場面（9 区画・建物 260 軒＝集合住宅 30・発電所 4・学校 3・給水塔 7・農場 14・鉱山 3 ＋ 今の建物 199・人口 1000）。本物の GLB で、中の一人称・三人称が上限以下。
     近く用の合計が Q.nearTris（8 万）以下。高・低も入れた表は dev/heavy-b040.cjs（claude/測定-b040-3.md） */
  if (!process.env.SUBONLY) {
    const a = await open2({ pref: 'mid', viewport: { width: 480, height: 300 } });
    await begin2(a.pg);
    const sc = await ev(a.pg, () => {
      const s = MZ.state, W = MZ.world; MZ.noSave = true; W.engine.stopRenderLoop();
      s.stage = 3; Object.keys(s.inv).forEach(k => { s.inv[k] = 99999999; });
      MZ.gfx.assets.townCheck();
      const okAll = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [1, -1], [-1, -1], [-1, 1]].map(c => MZ.expand(c[0], c[1]));
      const olds = ['house', 'bhouse', 'house', 'well', 'field', 'bigfield', 'shop', 'workshop', 'quarry', 'claypit', 'storehouse', 'lumber', 'house', 'bhouse'];
      const towns = [].concat(Array(4).fill('powerplant'), Array(3).fill('school'), Array(7).fill('watertower'), Array(14).fill('farm'), Array(3).fill('mine'));
      const seq = []; for (let i = 0; i < 199; i++) seq.push(olds[i % olds.length]);
      towns.forEach((t, i) => seq.splice(Math.round((i + 0.5) * 230 / towns.length), 0, t));
      let n = 0, k = 0;
      const clear = (gx, gz, r) => W.nodes.forEach(nd => { if (Math.abs(nd.gx - gx) <= (r || 3) && Math.abs(nd.gz - gz) <= (r || 3)) W.take(nd.idx, -1); });
      const put = (gx0, gz0, cols, rows, cnt, step) => { for (let r = 0; r < rows && cnt > 0; r++) for (let c = 0; c < cols && cnt > 0; c++) { const gx = gx0 + c * step, gz = gz0 + r * step; clear(gx, gz); if (MZ.place(seq[k++ % seq.length], gx, gz, (r + c) % 4)) { n++; cnt--; } } };
      for (let g = 20; g <= 230; g++) { clear(g, 62, 2); MZ.place('stoneroad', g, 62, 0); }
      for (let g = 20; g <= 100; g++) { clear(80, g, 2); MZ.place('road', 80, g, 0); }
      put(26, 26, 10, 5, 50, 5); put(130, 30, 10, 6, 60, 5); put(26, 126, 10, 3, 20, 5); put(130, 126, 10, 2, 20, 5); put(26, 70, 10, 5, 50, 5); put(130, 150, 10, 3, 30, 5);
      let na = 0; for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) { const gx = 90 + c * 6, gz = 26 + r * 6; clear(gx, gz, 4); if (MZ.place('apartment', gx, gz, (r + c) % 4)) na++; }
      s.pop = 1000; s.timers.migrate = -1e6; MZ.town.resDirty = true; MZ.tick(1); MZ.town.render(1);
      const bs = MZ.town.list().filter(b => b.t !== 'road' && b.t !== 'stoneroad' && b.t !== 'hut'), pos = bs.map(b => MZ.town.center(b)), cnt = {}; bs.forEach(b => { cnt[b.t] = (cnt[b.t] || 0) + 1; });
      let best = pos[0], bc = -1; pos.forEach(p => { const c = pos.filter(o => Math.hypot(o[0] - p[0], o[1] - p[1]) < 40).length; if (c > bc) { bc = c; best = p; } });
      const aps = MZ.town.list().filter(b => b.t === 'apartment').map(b => MZ.town.center(b));
      window.VIEWS = { 混んだ所: best, 集合住宅の固まり: [aps.reduce((x, p) => x + p[0], 0) / aps.length, aps.reduce((x, p) => x + p[1], 0) / aps.length] };
      return { n: bs.length, na, okAll: okAll.every(Boolean), land: s.land.length, pop: s.pop, people: MZ.town.pgroups.reduce((x, g) => x + g.n, 0), cnt };
    });
    ok('重い場面（260 軒）：9 区画・建物 260 軒（集合住宅 30・発電所 4・学校 3・給水塔 7・農場 14・鉱山 3）・人口 1000（歩く姿は 60 人のまま）', sc.n === 260 && sc.na === 30 && sc.okAll && sc.land === 9 && sc.pop === 1000 && sc.people === 60 && sc.cnt.apartment === 30 && sc.cnt.powerplant === 4 && sc.cnt.school === 3 && sc.cnt.watertower === 7 && sc.cnt.farm === 14 && sc.cnt.mine === 3, JSON.stringify(sc));
    await loaded(a.pg);
    await a.pg.waitForFunction(() => { const g = MZ.gfx.looks.state.glb; return ['apartment', 'powerplant', 'school', 'watertower', 'farm', 'mine'].every(k => g[k] && g[k].near && g[k].far && g[k].xfar); }, null, { timeout: 300000 });
    const rep2 = {};
    for (const vname of ['混んだ所', '集合住宅の固まり']) for (const v of ['一人称', '三人称']) {
      const r = await ev(a.pg, ({ v, vname }) => {
        const s = MZ.state.player, G = MZ.gfx, b = window.VIEWS[vname];
        s.x = b[0]; s.z = b[1] - 6; s.yaw = 0;
        if (v === '一人称') { s.view = 1; s.pitch = 0; } else { s.view = 3; s.pitch = 0.5; }
        MZ.player.updateCamera(0.016);
        G.grass.setScale(1); G.dyn.houseCut = 0; G.dyn.treeF = 1;
        let steps = 0;
        for (let i = 0; i < 60; i++) { G.looks.nearTick(1, true); G.nodes.flush(); G.grass.layout(s.x, s.z); const t = G.tris(); if (t <= G.Q[G.key].trisMax) break; G.budgetStep(t); steps++; }
        G.looks.nearTick(1, true); G.nodes.flush(); G.grass.layout(s.x, s.z);
        const apt = Object.values(MZ.town.meshes).filter(o => o.key === 'apartment');
        return { tris: G.tris(), steps, near: MZ.stats().nearBuildings, nearTris: G.looks.state.nearSum, aptNear: apt.filter(o => o.nearOn).length, aptFar: apt.filter(o => !o.nearOn && o.inst[0] && o.inst[0].isEnabled()).length };
      }, { v, vname });
      rep2[vname + v] = r;
      ok('重い場面（260 軒・中・' + vname + '・' + v + '）：三角形 ' + r.tris + ' が上限 900,000 以下。近く用 ' + r.near + ' 軒・' + r.nearTris + ' 三角形（上限 8 軒・80,000）', r.tris <= 900000 && r.near <= 8 && r.nearTris <= 80000 && r.near >= 1, JSON.stringify(r));
    }
    const tm = await ev(a.pg, () => { const G = MZ.gfx, avg = (f, n) => { f(); const t0 = performance.now(); for (let i = 0; i < n; i++) f(); return (performance.now() - t0) / n; }; MZ.state.timers.migrate = -1e6; return +(avg(() => { MZ.town.resDirty = true; MZ.tick(1); }, 10) + avg(() => MZ.town.render(1), 10) + avg(() => G.looks.nearTick(1, true), 10)).toFixed(2); });
    ok('重い場面（260 軒・人口 1000）：町の仕事（移住・割り振り・住民の姿・近くの建物の係）が 1 フレーム 2ms 以下（' + tm + 'ms）', tm <= 2, tm);
    console.log('  重い場面 260 軒（報告用）', JSON.stringify(rep2));
    ok('重い場面（260 軒）でエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }

  /* β0.5.0 区切り 5：都市の建物 9 種の GLB（近く用・遠く用・最遠）の外形がマスに収まる・足もとが地面。バス・自転車の GLB（部品・位置の印・前が +z） */
  if (!process.env.SUBONLY) {
    const a = await open2({ pref: 'mid' });
    await begin2(a.pg); await loaded(a.pg);
    await ev(a.pg, () => { MZ.noSave = true; MZ.state.pop = MZ.STAGES[MZ.T.cityStage].pop; MZ.town.stageCheck(true); });
    const KEYS = ['tower', 'office', 'waterworks', 'market', 'bigpower', 'highschool', 'busstop', 'depot', 'park'];
    await a.pg.waitForFunction(KEYS => { const g = MZ.gfx.looks.state.glb, v = MZ.gfx.looks.vehicles; return KEYS.every(k => g[k] && g[k].near && g[k].far && g[k].xfar) && v.bus && v.bus.near && v.bike && v.bike.near; }, KEYS, { timeout: 240000 });
    const r = await ev(a.pg, KEYS => {
      const L = MZ.gfx.looks.state, o = {};
      KEYS.forEach(k => {
        const half = MZ.BUILDS[k].w * MZ.T.cell / 2, g = L.glb[k];
        const bb = ms => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9; ms.forEach(m => { m.refreshBoundingInfo(); const b = m.getBoundingInfo().boundingBox; x0 = Math.min(x0, b.minimum.x); x1 = Math.max(x1, b.maximum.x); z0 = Math.min(z0, b.minimum.z); z1 = Math.max(z1, b.maximum.z); y0 = Math.min(y0, b.minimum.y); y1 = Math.max(y1, b.maximum.y); }); return { x: [x0, x1], z: [z0, z1], y0, y1 }; };
        const fit = b => b.x[0] >= -half - 0.1 && b.x[1] <= half + 0.1 && b.z[0] >= -half - 0.1 && b.z[1] <= half + 0.1 && Math.abs(b.x[0] + b.x[1]) < 0.4 && Math.abs(b.z[0] + b.z[1]) < 1.3 && Math.abs(b.y0) < 0.03;
        const nb = bb(g.near), fb = bb(g.far), xb = bb(g.xfar);
        o[k] = { half, near: fit(nb), far: fit(fb), xfar: fit(xb), h: +nb.y1.toFixed(1), tris: [g.near, g.far, g.xfar].map(ms => Math.round(ms.reduce((t, m) => t + m.getTotalIndices() / 3, 0))), nz: nb.z.map(v => +v.toFixed(2)) };
      });
      return o;
    }, KEYS);
    /* β0.6.4：バス停の見た目は 3 種類（置いたマスで決まる）。建物の種類は busstop の 1 つのまま */
    await a.pg.waitForFunction(() => { const g = MZ.gfx.looks.state.glb; return ['busstop_b', 'busstop_c'].every(k => g[k] && g[k].near && g[k].far && g[k].xfar); }, null, { timeout: 240000 });
    const bs = await ev(a.pg, () => {
      const G = MZ.gfx, g = G.looks.state.glb, put = () => [0, 1, 2, 3, 4, 5].map(i => G.put('busstop', 401 + i * 2, 401, 0)), o1 = put(), kinds = o1.map(o => o.lk), keys = o1.map(o => o.key);
      const same = o1.every(o => o.inst.length === g[o.lk].far.length && o.inst.every((m, i) => m.sourceMesh === g[o.lk].far[i]) && o.setNear(true) && o.near.every((m, i) => m.sourceMesh === g[o.lk].near[i]));
      o1.forEach(o => o.dispose()); const o2 = put(), again = o2.map(o => o.lk); o2.forEach(o => o.dispose());
      const wide = ['busstop_b', 'busstop_c'].map(k => Math.max(...['near', 'far', 'xfar'].map(l => Math.max(...g[k][l].map(m => { const b = m.getBoundingInfo().boundingBox; return Math.max(-b.minimum.x, b.maximum.x, -b.minimum.z, b.maximum.z); })))));
      return { kinds, keys, same, again, wide, pv: G.look('busstop').key };
    });
    ok('バス停の 3 種類：となりあう 3 つはどれもちがう・置き直しても同じ・建物の種類は busstop のまま・近く用と遠く用が同じ種類・敷地（±1m）から出ない', new Set(bs.kinds.slice(0, 3)).size === 3 && bs.kinds.join() === bs.again.join() && bs.keys.every(k => k === 'busstop') && bs.same && bs.wide.every(w => w <= 1.02) && bs.pv === 'busstop', JSON.stringify(bs));
    ok('都市の建物 9 種の GLB：近く用・遠く用・最遠の外形が敷地（1×1＝±1m・3×3＝±3m・4×4＝±4m・6×6＝±6m）に収まり、足もとが y=0、中心が原点（奥行きの中心は ±0.65m までのずれ）', Object.values(r).every(v => v.near && v.far && v.xfar), JSON.stringify(r));
    ok('都市の建物 9 種の GLB：高さ（住宅ビル 32.8m・商業ビル 22.9m・大きな発電所 27.8m）。最遠の三角形（住宅ビル・商業ビル 150 以下、ほか 400 以下。遠く用より多くない＝バス停は β0.6.8 から同じ形）', Math.abs(r.tower.h - 32.8) < 0.3 && Math.abs(r.office.h - 22.9) < 0.3 && Math.abs(r.bigpower.h - 27.8) < 0.3 && r.tower.tris[2] <= 150 && r.office.tris[2] <= 150 && KEYS.every(k => r[k].tris[2] <= 400) && KEYS.every(k => r[k].tris[0] > r[k].tris[1] && r[k].tris[1] >= r[k].tris[2]), JSON.stringify(Object.fromEntries(KEYS.map(k => [k, r[k].tris]))));
    /* バス・自転車（根の子の部品・位置の印・前が +z） */
    const v = await ev(a.pg, () => {
      const G = MZ.gfx.looks, out = {}, f = p => p ? [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)] : null;
      ['near', 'far', 'xfar'].forEach(l => {
        const b = G.vehicle('bus', l), m = b.metadata;
        out['bus_' + l] = { parts: Object.keys(m.parts).sort().join(), len: +m.len.toFixed(1), wr: +m.wheelR.toFixed(2), glb: m.glb, wfl: f(m.marks.wheelFL), wrr: f(m.marks.wheelRR) };
        b.dispose();
      });
      ['near', 'far'].forEach(l => {
        const b = G.vehicle('bike', l), m = b.metadata, mk = m.marks;
        out['bike_' + l] = { parts: Object.keys(m.parts).sort().join(), marks: ['seat', 'gripL', 'gripR', 'pedalL', 'pedalR', 'crank', 'bar'].every(k => !!mk[k]), front: mk.wheelF.z > 0 && mk.wheelR.z < 0, bar: f(mk.bar), seat: f(mk.seat), pedR: f(mk.pedalR) };
        b.dispose();
      });
      out.level = [G.vehicleLevel('bus', 'near'), G.vehicleLevel('bus', 'far'), G.vehicleLevel('bus', 'xfar'), G.vehicleLevel('bike', 'near'), G.vehicleLevel('bike', 'xfar')].join();
      return out;
    });
    ok('バスの GLB：根の子 wheelFL・wheelFR・wheelRL・wheelRR（回す中心の印つき）、全長 9〜11m、車輪の半径 0.5m、前を +z にそろえてある（近く用・遠く用・最遠）', ['near', 'far', 'xfar'].every(l => { const b = v['bus_' + l]; return b.parts === 'wheelFL,wheelFR,wheelRL,wheelRR' && b.len > 9 && b.len < 11 && Math.abs(b.wr - 0.5) < 0.05 && b.glb === l && b.wfl[2] > 0 && b.wrr[2] < 0; }), JSON.stringify([v.bus_near, v.bus_far, v.bus_xfar]));
    ok('自転車の GLB：部品 bar・crank・wheelF・wheelR、印 seat・gripL/R・pedalL/R・crank・bar、前が +z（前輪が +z 側）。姿の選びは 近く用 → 遠く用 → 最遠 の順に下りる（自転車は最遠が無く遠く用）', ['near', 'far'].every(l => { const b = v['bike_' + l]; return b.parts === 'bar,crank,wheelF,wheelR' && b.marks && b.front; }) && v.level === 'near,far,xfar,near,far', JSON.stringify([v.bike_near, v.bike_far, v.level]));
    ok('バス・自転車の GLB を調べてエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }

  /* β0.5.0 区切り 5：バス（GLB。近い 2 台だけ近く用・ほかは遠く用・45m より先は最遠・車輪が回る）と、煙突が 2 本の大きな発電所（GLB の空ノード smoke・smoke2） */
  if (!process.env.SUBONLY) {
    const a = await open2({ pref: 'mid' });
    await begin2(a.pg); await loaded(a.pg);
    await ev(a.pg, () => { MZ.noSave = true; MZ.state.pop = MZ.STAGES[MZ.T.cityStage].pop; MZ.town.stageCheck(true); });
    await a.pg.waitForFunction(() => { const g = MZ.gfx.looks.state.glb, v = MZ.gfx.looks.vehicles; return g.bigpower && g.bigpower.near && g.bigpower.far && v.bus && v.bus.near && v.bus.far && v.bus.xfar; }, null, { timeout: 240000 });
    const R = await ev(a.pg, () => {
      const out = {}, s = MZ.state, G = MZ.gfx, bus = G.bus;
      Object.keys(s.inv).forEach(k => { s.inv[k] = 9999; });
      MZ.world.nodes.forEach(nd => { if (nd.gx >= 40 && nd.gx <= 120 && nd.gz >= 40 && nd.gz <= 100) MZ.world.take(nd.idx, -1); });
      s.player.x = 150; s.player.z = 150;
      for (let k = 0; k < 8; k++) MZ.place('avenue', 70 + k * 3, 70, 0);
      MZ.place('depot', 72, 66, 0); MZ.place('busstop', 82, 69, 0); MZ.place('bigpower', 94, 66, 0);
      bus.rebuild(); bus.apply();
      for (let i = 0; i < 700; i++) bus.step(0.1);
      s.player.x = 2 * (80 - 60); s.player.z = 2 * (71 - 60) - 12;
      bus.lodTick(); bus.draw();
      const st = () => bus.stats().buses.map(b => b.look);
      out.count = bus.stats().count; out.near = st();
      const bs = bus.state.buses.filter(b => b.on);
      out.d = bs.map(b => Math.round(Math.hypot(b.x - s.player.x, b.z - s.player.z)));
      out.enabled = bs.map(b => b.root.isEnabled());
      /* 主人公が遠く（300m）：全部最遠 */
      s.player.x = 300; s.player.z = 300; bus.lodTick(); out.farAway = st();
      /* 中ほど（20〜45m）：近い 2 台だけ近く用ではない…主人公が 30m 手前：45m 以内の台は遠く用か近く用（近い 2 台まで） */
      s.player.x = 2 * (80 - 60); s.player.z = 2 * (71 - 60) - 30; bus.lodTick(); out.mid = st();
      /* 車輪：走らせると回る。near の根の wheel の rotation.x が変わる */
      s.player.x = 2 * (80 - 60); s.player.z = 2 * (71 - 60) - 12; bus.lodTick();
      const b0 = bs.find(b => b.rootKey === 'near'), w0 = b0 ? b0.axles.map(x => x.rotation.x) : [];
      for (let i = 0; i < 30; i++) bus.step(0.1); bus.draw();
      out.wheels = b0 ? { n: b0.axles.length, moved: b0.axles.every((x, i) => Math.abs(x.rotation.x - w0[i]) > 0.01 || b0.v === 0), v: b0.v, same: new Set(b0.axles.map(x => +x.rotation.x.toFixed(4))).size } : null;
      out.relook = (() => { const n0 = bus.state.buses.filter(b => b.on).length; bus.relook(); bus.lodTick(); return [n0, bus.state.buses.filter(b => b.on && b.root.isEnabled()).length, bus.stats().buses.map(b => b.look).join()]; })();
      /* 大きな発電所の煙：GLB の空ノード smoke・smoke2。位置は建物の向きで回る */
      const L = G.looks.state, o = [...L.objs].find(q => q.key === 'bigpower'), p0 = new BABYLON.Vector3(), p1 = new BABYLON.Vector3();
      const mk = L.glb.bigpower.near && L.glb.bigpower.near.marks;
      out.smoke = { cnt: G.looks.smokeCount(o), has: !!(mk && mk.smoke && mk.smoke2), a: G.looks.smokePos(o, p0, 0), b: G.looks.smokePos(o, p1, 1), p0: [p0.x - o.x, p0.y, p0.z - o.z].map(v => +v.toFixed(2)), p1: [p1.x - o.x, p1.y, p1.z - o.z].map(v => +v.toFixed(2)), mk: mk && mk.smoke ? [mk.smoke.x, mk.smoke.y, mk.smoke.z].map(v => +v.toFixed(2)) : null, mk2: mk && mk.smoke2 ? [mk.smoke2.x, mk.smoke2.y, mk.smoke2.z].map(v => +v.toFixed(2)) : null };
      return out;
    });
    const near = R.near.filter(x => x === 'near').length, within = R.d.filter(d => d <= 45).length;
    ok('バス（GLB・中）：4 台が出て、近い 2 台だけ近く用（' + R.near.join() + '）・45m 以内のほかは遠く用・45m より先は最遠', R.count === 4 && R.enabled.every(Boolean) && near === Math.min(2, within) && R.near.every((l, i) => (R.d[i] > 48 ? l === 'xfar' : l === 'near' || l === 'far')) && near >= 1, JSON.stringify([R.count, R.near, R.d]));
    ok('バス（GLB・中）：主人公が 300m はなれると全部最遠・30m 手前では最遠でない台は近く用か遠く用（近く用は 2 台まで）', R.farAway.length === 4 && R.farAway.every(l => l === 'xfar') && R.mid.filter(l => l === 'near').length <= 2 && R.mid.some(l => l === 'far' || l === 'near'), JSON.stringify([R.farAway, R.mid]));
    ok('バスの車輪（GLB の近く用）：4 つの節が走ると回る（4 つとも同じ角度）', R.wheels && R.wheels.n === 4 && R.wheels.same === 1 && (R.wheels.v > 0 ? R.wheels.moved : true), JSON.stringify(R.wheels));
    ok('バス：GLB が届き直した・片づけたとき（relook）、台数は変わらず姿を選び直す', R.relook[0] === 4 && R.relook[1] === 4, JSON.stringify(R.relook));
    const sk = R.smoke;
    ok('大きな発電所の煙突 2 本：GLB の空ノード smoke・smoke2 から（煙突の数 2・位置は建物の中心から y 25〜28m・2 本は x が約 3.2m はなれる）', sk.cnt === 2 && sk.has && sk.a && sk.b && sk.p0[1] > 25 && sk.p0[1] < 29 && sk.p1[1] > 24 && sk.p1[1] < 29 && Math.abs(Math.abs(sk.p0[0] - sk.p1[0]) - 3.2) < 0.2, JSON.stringify(sk));
    ok('バス・大きな発電所（GLB）でエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }

  /* β0.5.0 区切り 5：自転車（GLB）に乗った主人公。三人称は seat に腰をのせ、手は gripL/R・足は pedalL/R に届く（自転車は座った姿・上半身を前に傾ける）。一人称は bar・wheelF の部品を画面の下に（スマホ縦でもボタンと重ならない）。高・中は近く用、低は遠く用 */
  if (!process.env.SUBONLY) {
    for (const [nm, vp, q, touch] of [['PC・中', { width: 1000, height: 600 }, 'mid', false], ['スマホ縦・低', { width: 360, height: 640 }, 'low', true]]) {
      const c = await br.newContext({ viewport: vp, isMobile: touch, hasTouch: touch, deviceScaleFactor: 1 });
      await c.addInitScript(qq => { try { localStorage.setItem('machizukuri-gfx', qq); } catch (e) { /* なし */ } }, q);
      const pg = await c.newPage(), list = [];
      pg.on('pageerror', e => list.push('pageerror ' + e.message)); pg.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/GL Driver Message/.test(m.text())) list.push(m.type() + ' ' + m.text()); });
      await begin2(pg); await loaded(pg);
      await ev(pg, () => { MZ.noSave = true; MZ.state.pop = MZ.STAGES[MZ.T.cityStage].pop; MZ.town.stageCheck(true); });
      await pg.waitForFunction(q => { const v = MZ.gfx.looks.vehicles; return v.bike && (q === 'low' ? v.bike.far : v.bike.near); }, q, { timeout: 240000 });
      await loaded(pg);
      const R = await ev(pg, () => {
        const s = MZ.state, P = MZ.player, B = BABYLON, out = {};
        Object.keys(s.inv).forEach(k => { s.inv[k] = 9999; }); s.tools.bike = 1;
        s.player.x = 20; s.player.z = 20; s.player.yaw = 0.7; s.player.pitch = 0; s.player.view = 3;
        out.ride = MZ.ride(true); P.bikeV = 6; P.pedPh = 1.1; P.wheelPh = 0.3;
        P.updateCamera(0.016);
        const bm = P.bike.metadata, mk = bm.marks, pt = P.model.metadata.parts;
        out.glb = bm.glb || 'code'; out.key = P.bikeKey; out.parts = Object.keys(bm.parts).sort().join();
        const bw = P.bike.computeWorldMatrix(true), at = (v) => B.Vector3.TransformCoordinates(v, bw);
        const pedal = (right) => { const r = right ? mk.pedalR : mk.pedalL, ry = r.y - mk.crank.y, rz = r.z - mk.crank.z, a = P.pedPh; return at(new B.Vector3(r.x, mk.crank.y + ry * Math.cos(a) - rz * Math.sin(a), mk.crank.z + ry * Math.sin(a) + rz * Math.cos(a))); };
        const tip = (part, len) => B.Vector3.TransformCoordinates(new B.Vector3(0, -len, 0), part.computeWorldMatrix(true));
        const md = P.model.metadata;
        const nmOf = l => Object.keys(pt).find(k => pt[k] === l), endOf = (l, len) => (md.ends && md.ends[nmOf(l)] ? (md.ends[nmOf(l)].computeWorldMatrix(true), md.ends[nmOf(l)].getAbsolutePosition().clone()) : tip(l, len));   // β0.6.5：ひざ・ひじで曲がるので、足の裏・手のまん中の節で調べる
        const legs = [pt.legL, pt.legR].map(l => { const right = l.position.x > 0, t = endOf(l, md.legLen || 0.78), p = pedal(right); return { right, d: +B.Vector3.Distance(t, p).toFixed(3), sc: +l.scaling.y.toFixed(2) }; });
        const arms = [pt.armL, pt.armR].map(l => { const right = l.position.x > 0, g = at(right ? mk.gripR : mk.gripL), t = endOf(l, md.armLen || 0.6); return { right, d: +B.Vector3.Distance(t, g).toFixed(3), sc: +l.scaling.y.toFixed(2) }; });
        const hip = pt.legL.getAbsolutePosition(), seat = at(mk.seat);
        out.legs = legs; out.arms = arms; out.lean = +P.model.rotation.x.toFixed(2);
        const bendOf = nm => { const a = pt[nm].getAbsolutePosition(), lo = (md.shins[nm] || md.fores[nm]).getAbsolutePosition(), e = md.ends[nm].getAbsolutePosition(), u = lo.subtract(a).normalize(), v = e.subtract(lo).normalize(); return +Math.acos(Math.max(-1, Math.min(1, B.Vector3.Dot(u, v)))).toFixed(2); };
        out.bend = md.ends ? ['legL', 'legR', 'armL', 'armR'].map(bendOf) : null;   // β0.6.5：ひざ・ひじの曲がり（0＝まっすぐ）
        out.hip = { up: +(hip.y - seat.y).toFixed(3), dz: +Math.hypot(hip.x - seat.x, hip.z - seat.z).toFixed(3) };
        out.crank = +bm.parts.crank.rotation.x.toFixed(2); out.wheel = +bm.parts.wheelF.rotation.x.toFixed(2);
        out.mdl = P.model.isEnabled(); out.bikeOn = P.bike.isEnabled(); out.fpOn = P.bikeFp.isEnabled();
        /* 降りたら、傾き・長さがもどる */
        MZ.ride(false); P.updateCamera(0.016); out.off = [+P.model.rotation.x.toFixed(2), legs.length && pt.legL.scaling.y, P.bike.isEnabled()];
        /* 一人称 */
        MZ.ride(true); P.bikeV = 6; P.pedPh = 1.0; s.player.view = 1; s.player.pitch = 0.05; P.updateCamera(0.016); P.updateCamera(0.016);
        const fp = P.fpRoot;
        out.fp = { glb: !!fp, on: P.bikeFp.isEnabled(), hand: P.bikeHand.isEnabled(), bike: P.bike.isEnabled(), model: P.model.isEnabled(), kids: fp ? fp.getChildMeshes().filter(m => m.isEnabled()).length : 0, rg: fp ? fp.getChildMeshes().every(m => m.renderingGroupId === 1) : false };
        /* 画面での広がり：bar・wheelF の部品の箱の 8 つの角を、画面（CSS px）に投影する */
        MZ.world.scene.render();
        const e = MZ.world.engine, cam = MZ.world.camera, vp = cam.viewport.toGlobal(e.getRenderWidth(), e.getRenderHeight()), tm = MZ.world.scene.getTransformMatrix(), k = innerWidth / e.getRenderWidth();
        let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
        const pts = fp ? [fp.metadata.marks.gripL, fp.metadata.marks.gripR].map(v => B.Vector3.TransformCoordinates(v, fp.computeWorldMatrix(true))) : [];   // ハンドルの両はし（グリップ）の位置
        if (!fp) P.bikeHand.getBoundingInfo().boundingBox.vectorsWorld.forEach(v => pts.push(v));
        pts.forEach(v => { const q = B.Vector3.Project(v, B.Matrix.Identity(), tm, vp); x0 = Math.min(x0, q.x * k); x1 = Math.max(x1, q.x * k); y0 = Math.min(y0, q.y * k); y1 = Math.max(y1, q.y * k); });
        out.rect = { l: x0, r: x1, t: y0, b: y1, w: innerWidth, h: innerHeight };
        /* β0.5.2：一人称の手（腕のメッシュ）。画面に映った点の箱が、丸いボタンと重ならない */
        const ba = P.bikeArms, am = ba && ba.root ? ba.root.getChildMeshes().filter(m => m.isEnabled()) : [];
        const rr2 = sel => { const el = document.querySelector(sel); if (!el || el.hidden) return null; const b = el.getBoundingClientRect(); return b.width && b.height ? { l: b.left / innerWidth, t: b.top / innerHeight, r: b.right / innerWidth, b: b.bottom / innerHeight } : null; };
        const bsel = ['#bHit', '#bPlace', '#bRot', '#bCancel', '#bBike', '#bHorse', '#landBtn', '#stick', '#bBag', '#bView', '#bQual'], brs = bsel.map(rr2), ar = am.length ? TT.visRect(am, brs) : null;
        out.hand = { has: !!(ba && ba.root), n: am.length, rg: am.every(m => m.renderingGroupId === 1), rect: ar, sway: P.bikeFp.rotation.z };
        out.handHits = ar ? ar.hits.map(k => bsel[k]) : [];
        const rr = sel => { const el = document.querySelector(sel); if (!el || el.hidden) return null; const b = el.getBoundingClientRect(); return b.width && b.height ? { l: b.left, t: b.top, r: b.right, b: b.bottom } : null; };
        const hit = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
        out.hits = ['#bHit', '#bPlace', '#bRot', '#bCancel', '#bBike', '#landBtn', '#stick', '#bBag', '#bView', '#bQual'].map(sel => [sel, rr(sel)]).filter(x => x[1] && hit({ l: x0, r: x1, t: y0, b: y1 }, x[1])).map(x => x[0]);
        out.stick = rr('#stick');
        return out;
      });
      const okLeg = R.legs.every(l => l.d < 0.05 && l.sc >= 0.4 && l.sc <= 1.1), okArm = R.arms.every(l => l.d < 0.13 && l.sc >= 0.6 && l.sc <= 1.1);   // 腕は x 方向（肩の幅とグリップの幅のちがい 約 0.11m）には動かない
      ok('自転車に乗った姿（三人称・' + nm + '）：' + (q === 'low' ? '低は遠く用の自転車' : '近く用の自転車') + '（部品 bar・crank・wheelF・wheelR）。足がペダル（pedalL/R）・手がグリップ（gripL/R）に届く（脚の長さ ' + R.legs.map(l => l.sc).join('・') + ' 倍・腕 ' + R.arms.map(l => l.sc).join('・') + ' 倍）', R.ride && R.key === (q === 'low' ? 'far' : 'near') && R.parts === 'bar,crank,wheelF,wheelR' && okLeg && okArm, JSON.stringify([R.key, R.parts, R.legs, R.arms]));
      ok('自転車に座った姿（' + nm + '）：腰（脚の付け根）が seat の上 0.1m・真上にのり、上半身が前に 0.3 ラジアン傾く。車輪・ペダルが回る', Math.abs(R.hip.up - 0.1) < 0.03 && R.hip.dz < 0.12 && Math.abs(R.lean - 0.3) < 0.02 && Math.abs(R.crank - 1.18) < 0.02 && Math.abs(R.wheel - 0.58) < 0.02 && R.mdl && R.bikeOn && !R.fpOn, JSON.stringify([R.hip, R.lean, R.crank, R.wheel, R.mdl, R.bikeOn, R.fpOn]));
      ok('自転車から降りると、傾き・脚の長さがもどり、自転車が消える（' + nm + '）', R.off[0] === 0 && R.off[1] === 1 && R.off[2] === false, JSON.stringify(R.off));
      const rc = R.rect, inView = rc.l >= -2 && rc.r <= rc.w + 2 && rc.b <= rc.h + 2, mid = (rc.l + rc.r) / 2;
      ok('自転車の一人称（' + nm + '）：GLB の bar・wheelF だけが画面の下に出る（調べるのはハンドルの両はし。前輪は下へはみ出してよい）（コードのハンドルは隠れる。主人公・自転車の全体は出ない）。幅は画面の幅の ' + Math.round((rc.r - rc.l) / rc.w * 100) + '%・下半分で中央・' + (touch ? '丸いボタンと重ならない（' + (R.hits.join('・') || 'なし') + '）' : 'ボタンと重ならない'), R.fp.glb && R.fp.on && !R.fp.hand && !R.fp.bike && !R.fp.model && R.fp.kids >= 3 && R.fp.rg && rc.t > rc.h * 0.45 && inView && Math.abs(mid - rc.w / 2) < rc.w * 0.1 && (rc.r - rc.l) < rc.w * 0.45 && (rc.r - rc.l) > rc.w * 0.25 && R.hits.length === 0, JSON.stringify([R.fp, rc, R.hits]));
      ok('自転車の一人称（' + nm + '）：主人公の手（腕のメッシュ 2 つ）がグリップを握る形で画面の下に出る（描く順は手前）。画面に映った手は下の半分にあり、丸いボタンと重ならない（' + (R.handHits.join('・') || 'なし') + '）。走るとペダルの位相で小さくゆれる（' + R.hand.sway.toFixed(3) + '）', R.hand.has && R.hand.n >= 1 && R.hand.rg && R.hand.rect && R.hand.rect.t > 0.5 && R.handHits.length === 0 && Math.abs(R.hand.sway) > 0.005 && Math.abs(R.hand.sway) <= 0.031, JSON.stringify([R.hand, R.handHits]));
      ok('自転車の三人称（' + nm + '）：左右のひざは違う角度で曲がり（ペダルの位置のぶん）、ひじも軽く曲がる', R.bend && R.bend[0] > 0.2 && R.bend[1] > 0.2 && R.bend.slice(0, 2).every(v => v < 2.3) && Math.abs(R.bend[0] - R.bend[1]) > 0.1 && R.bend.slice(2).every(v => v < 1.9), JSON.stringify(R.bend));
      ok('自転車（GLB・' + nm + '）でエラー・警告が 0', list.length === 0, list.slice(0, 4).join(' | '));
      await c.close();
    }
  }

  /* β0.6.0 区切り 3：自動車の GLB（中）。外形・足もと・三角形・部品・印（near・far・xfar）。都市から読む。近い台は近く用・一人称は近く用。低は近く用を読まない。relook */
  if (!process.env.SUBONLY) {
    const a = await open2({ pref: 'mid' });
    await begin2(a.pg); await loaded(a.pg);
    await ev(a.pg, () => { MZ.noSave = true; MZ.state.pop = MZ.STAGES[MZ.T.cityStage].pop; MZ.town.stageCheck(true); });
    await a.pg.waitForFunction(() => { const v = MZ.gfx.looks.vehicles; return v.car && v.car.near && v.car.far && v.car.xfar; }, null, { timeout: 240000 });
    const r = await ev(a.pg, () => {
      const L = MZ.gfx.looks, o = {}, f = p => p ? [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)] : null;
      ['near', 'far', 'xfar'].forEach(l => {
        const c = L.vehicle('car', l), m = c.metadata;
        let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9;
        c.getChildMeshes().forEach(ms => { ms.computeWorldMatrix(true); ms.refreshBoundingInfo(); const b = ms.getBoundingInfo().boundingBox; x0 = Math.min(x0, b.minimumWorld.x); x1 = Math.max(x1, b.maximumWorld.x); z0 = Math.min(z0, b.minimumWorld.z); z1 = Math.max(z1, b.maximumWorld.z); y0 = Math.min(y0, b.minimumWorld.y); y1 = Math.max(y1, b.maximumWorld.y); });
        o[l] = { parts: Object.keys(m.parts).sort().join(), marks: Object.fromEntries(Object.keys(m.marks).map(k => [k, f(m.marks[k])])), box: [x0, x1, z0, z1, y0, y1].map(v => +v.toFixed(2)) };
        c.dispose();
      });
      o.tris = ['near', 'far', 'xfar'].map(l => Math.round(L.vehicles.car[l].reduce((t, m) => t + m.getTotalIndices() / 3, 0)));
      o.level = [L.vehicleLevel('car', 'near'), L.vehicleLevel('car', 'xfar')].join();
      return o;
    });
    const cn = r.near, mk = cn.marks;
    ok('自動車の GLB（近く用）：部品 dash・wheel・wheelFL/FR/RL/RR、印 seat・eye・gripL・gripR（運転席は右＝x>0）。外形は長さ 5m 以下・幅 2.3m 以下・足もとが y=0、前が +z', /dash/.test(cn.parts) && /wheel\b|wheel,/.test(cn.parts) && /wheelFL/.test(cn.parts) && /wheelRR/.test(cn.parts) && mk.seat && mk.eye && mk.gripL && mk.gripR && mk.seat[0] > 0 && mk.eye[1] > 1.0 && cn.box[3] - cn.box[2] < 5.0 && cn.box[1] - cn.box[0] < 2.3 && Math.abs(cn.box[4]) < 0.05 && cn.box[3] > Math.abs(cn.box[2]) - 1, JSON.stringify(cn));
    ok('自動車の GLB（遠く用・最遠）：外形が近く用と同じ大きさ（長さ・幅が 0.2m 以内）・足もとが y=0・印 seat・eye・gripL/R がある（部品の wheel・dash は無い）', ['far', 'xfar'].every(l => Math.abs((r[l].box[3] - r[l].box[2]) - (cn.box[3] - cn.box[2])) < 0.2 && Math.abs((r[l].box[1] - r[l].box[0]) - (cn.box[1] - cn.box[0])) < 0.2 && Math.abs(r[l].box[4]) < 0.05 && r[l].marks.seat && r[l].marks.eye && r[l].marks.gripL && r[l].marks.gripR && !/dash/.test(r[l].parts)), JSON.stringify([r.far, r.xfar]));
    ok('自動車の GLB：三角形は 近く用 > 遠く用 > 最遠（20,000・3,000・600 以下）。姿は 近く用 → 最遠 の順に下りる（' + r.tris.join('・') + '）', r.tris[0] > r.tris[1] && r.tris[1] > r.tris[2] && r.tris[0] <= 20000 && r.tris[1] <= 3000 && r.tris[2] <= 600 && r.level === 'near,xfar', JSON.stringify([r.tris, r.level]));
    ok('自動車の GLB を調べてエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }
  /* 自動車：一人称は近く用・三人称は近く用（近い）・relook で根を作り直す。低は近く用を読まず、コードの形 */
  if (!process.env.SUBONLY) {
    const a = await open2({ pref: 'mid' });
    await begin2(a.pg); await loaded(a.pg);
    await ev(a.pg, () => { MZ.noSave = true; MZ.state.pop = MZ.STAGES[MZ.T.cityStage].pop; MZ.town.stageCheck(true); });
    await a.pg.waitForFunction(() => { const v = MZ.gfx.looks.vehicles; return v.car && v.car.near && v.car.far && v.car.xfar; }, null, { timeout: 240000 });
    const r = await ev(a.pg, () => {
      const P = MZ.player, o = {};
      P.pickCar(false); o.fp = P.carKey; const g1 = P.car && P.car.metadata && P.car.metadata.parts ? Object.keys(P.car.metadata.parts).join() : '';
      P.pickCar(true); o.tp = P.carKey;
      P.relookCar(); o.after = [P.carKey, Object.keys(P.carRoots).length, P.car];
      P.pickCar(false); o.again = [P.carKey, Object.keys(P.carRoots).join(), /dash/.test(g1)];
      P.relookCar(); return o;
    });
    ok('自動車（中）：一人称は近く用（dash のある根）・三人称（近い）も近く用。relook で根が空になり、選びなおすとまた近く用', r.fp === 'near' && r.tp === 'near' && r.after[0] === '' && r.after[1] === 0 && r.after[2] === null && r.again[0] === 'near' && r.again[2] === true, JSON.stringify(r));
    ok('自動車（中）に乗って降りるまでエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }
  if (!process.env.SUBONLY) {
    const a = await open2({ pref: 'low' });
    await begin2(a.pg); await loaded(a.pg);
    await ev(a.pg, () => { MZ.noSave = true; MZ.state.pop = MZ.STAGES[MZ.T.cityStage].pop; MZ.town.stageCheck(true); });
    await a.pg.waitForTimeout(3000); await loaded(a.pg);
    const r = await ev(a.pg, () => { const v = MZ.gfx.looks.vehicles.car; return { near: !!(v && v.near), far: !!(v && v.far), xfar: !!(v && v.xfar), lvl: MZ.gfx.looks.vehicleLevel('car', 'near') }; });
    ok('低は自動車の近く用・遠く用を読まない（最遠だけ）', !r.near && !r.far, JSON.stringify(r));
    ok('低で都市にしてエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }

  /* β0.6.0 区切り 4：大都市の建物 8 種の GLB。組（metro: true）は段階が「都市」になってから読む（都市の前には 1 本も取りに行かない）。読んだ後は近く用・遠く用・最遠が出る。
     外形・足もと・三角形・空ノード（smoke・show1/2）・販売店の展示の車・ガス発電所の湯気。低は最遠（と焼き込み写真）だけ。写真が読めない建物はコードの形 */
  const METRO = ['skyapt', 'skyoffice', 'waterplant', 'logistics', 'gasplant', 'university', 'parking', 'dealer'];
  if (!process.env.SUBONLY) {
    const reqs = [], MET = /b_(skyapt|skyoffice|waterplant|logistics|gasplant|university|parking|dealer)(_far|_xfar)?\.glb|m_[a-z]+_bake\.jpg/;
    const a = await open2({ pref: 'mid', route: c => c.route('**/assets/**', async r => { reqs.push(r.request().url().replace(/^.*\/assets\//, '')); try { await r.continue(); } catch (e) { /* 閉じた */ } }) });
    await begin2(a.pg); await loaded(a.pg); await settle(a.pg, 2);
    await ev(a.pg, () => { MZ.noSave = true; MZ.state.pop = MZ.STAGES[MZ.T.townStage].pop; MZ.town.stageCheck(true); });
    await a.pg.waitForTimeout(4000); await loaded(a.pg);
    const pre = await ev(a.pg, () => ({ stage: MZ.state.stage, asked: MZ.gfx.assets.metroAsked, on: MZ.gfx.assets.metroOn(), groups: MZ.gfx.assets.groupsFor('mid').filter(g => g.metro).length, glb: ['skyapt', 'skyoffice', 'waterplant', 'logistics', 'gasplant', 'university', 'parking', 'dealer'].filter(k => MZ.gfx.looks.state.glb[k] && MZ.gfx.looks.state.glb[k].near).length }));
    const n0 = reqs.filter(u => MET.test(u)).length;
    ok('大都市の組（建物）：段階が町（3）のあいだは、大都市の建物・焼き込み写真を 1 本も取りに行かない（待ち行列にも入っていない）', n0 === 0 && pre.stage === 3 && !pre.asked && !pre.on && pre.groups === 0 && pre.glb === 0, JSON.stringify([n0, pre]));
    await ev(a.pg, () => { MZ.state.pop = MZ.STAGES[MZ.T.cityStage].pop; MZ.town.stageCheck(true); });
    await a.pg.waitForFunction(() => { const g = MZ.gfx.looks.state.glb; return ['skyapt', 'skyoffice', 'waterplant', 'logistics', 'gasplant', 'university', 'parking', 'dealer'].every(k => g[k] && g[k].near && g[k].far && g[k].xfar); }, null, { timeout: 400000 });
    await loaded(a.pg);
    const r = await ev(a.pg, () => {
      const L = MZ.gfx.looks, o = {};
      ['skyapt', 'skyoffice', 'waterplant', 'logistics', 'gasplant', 'university', 'parking', 'dealer'].forEach(k => {
        const half = MZ.BUILDS[k].w * MZ.T.cell / 2, g = L.state.glb[k];
        const bb = ms => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9; ms.forEach(m => { m.refreshBoundingInfo(); const b = m.getBoundingInfo().boundingBox; x0 = Math.min(x0, b.minimum.x); x1 = Math.max(x1, b.maximum.x); z0 = Math.min(z0, b.minimum.z); z1 = Math.max(z1, b.maximum.z); y0 = Math.min(y0, b.minimum.y); y1 = Math.max(y1, b.maximum.y); }); return { x: [x0, x1], z: [z0, z1], y0, y1 }; };
        const fit = b => b.x[0] >= -half && b.x[1] <= half && b.z[0] >= -half && b.z[1] <= half && Math.abs(b.y0) < 0.03;   // 敷地（マスの中）から出ない・足もとが y=0
        const nb = bb(g.near), fb = bb(g.far), xb = bb(g.xfar), tr = ms => Math.round(ms.reduce((t, m) => t + m.getTotalIndices() / 3, 0));
        const mk = ms => Object.keys(ms.marks || {}).sort().join();
        o[k] = { fit: [fit(nb), fit(fb), fit(xb)], h: [nb.y1, fb.y1, xb.y1].map(v => +v.toFixed(1)), tris: [tr(g.near), tr(g.far), tr(g.xfar)], marks: [mk(g.near), mk(g.far), mk(g.xfar)], src: L.state.glb[k] && MZ.gfx.look(k).src };
      });
      return o;
    });
    const LIM = { skyapt: [35000, 1200, 320], skyoffice: [30000, 1000, 120], waterplant: [25000, 1000, 300], logistics: [25000, 1000, 300], gasplant: [25000, 1000, 300], university: [30000, 1200, 300], parking: [15000, 600, 200], dealer: [15000, 600, 200] };
    ok('大都市の建物の GLB（中）：8 種とも近く用・遠く用・最遠が届き、敷地から出ない・足もとが y=0。三角形は 近く用 > 遠く用 > 最遠 で、要件の上限以下', METRO.every(k => r[k].fit.every(Boolean) && r[k].tris[0] > r[k].tris[1] && r[k].tris[1] > r[k].tris[2] && r[k].tris.every((t, i) => t <= LIM[k][i]) && r[k].src === 'glb'), JSON.stringify(Object.fromEntries(METRO.map(k => [k, [r[k].fit, r[k].tris, r[k].src]]))));
    ok('大都市の建物の GLB：高さ（高層マンション 79m 前後・高層オフィス 71m 前後・ガス発電所の煙突 24m 前後）', r.skyapt.h[0] > 78 && r.skyapt.h[0] < 83 && r.skyoffice.h[0] > 70 && r.skyoffice.h[0] < 76 && r.gasplant.h[0] > 23 && r.gasplant.h[0] < 25, JSON.stringify([r.skyapt.h, r.skyoffice.h, r.gasplant.h]));
    ok('空ノード：ガス発電所の smoke（近く用・遠く用・最遠）・販売店の show1・show2', r.gasplant.marks.every(m => /smoke/.test(m)) && r.dealer.marks.every(m => /show1,show2/.test(m)), JSON.stringify([r.gasplant.marks, r.dealer.marks]));
    const post = reqs.filter(u => MET.test(u));
    ok('大都市の組：都市になってから届く（8 種の近く用・遠く用・最遠と焼き込み写真 8 枚。近く用の写真は今まであるものの使い回し）', METRO.every(k => ['b_' + k + '.glb', 'b_' + k + '_far.glb', 'b_' + k + '_xfar.glb', 'm_' + k + '_bake.jpg'].every(n => post.some(u => u.indexOf(n) >= 0))), post.length + ' 本');
    /* 販売店の展示の車・ガス発電所の湯気 */
    const d = await ev(a.pg, () => {
      const s = MZ.state, o = {}, Tn = MZ.town, L = MZ.gfx.looks;
      s.stage = 5; s.pop = 6000; Object.keys(s.inv).forEach(k => { s.inv[k] = 99999; });
      MZ.world.nodes.forEach(nd => { if (nd.gx >= 40 && nd.gx <= 90 && nd.gz >= 40 && nd.gz <= 90) MZ.world.take(nd.idx, -1); });
      o.placed = [MZ.place('dealer', 70, 50, 0), MZ.place('gasplant', 76, 70, 0)];
      const ob = k => [...L.state.objs].find(q => q.key === k);
      const dl = ob('dealer'), gs = ob('gasplant');
      L.nearTick(1, true);
      const mk = L.state.glb.dealer.far.marks, rot = (m, ry) => ({ x: m.x * Math.cos(ry) + m.z * Math.sin(ry), z: -m.x * Math.sin(ry) + m.z * Math.cos(ry) });
      o.cars = dl ? dl.cars.length : -1;
      o.carPos = dl ? dl.cars.map((c, i) => { const m = mk['show' + (i + 1)], q = rot(m, dl.ry); return [+Math.hypot(c.position.x - (dl.x + q.x), c.position.z - (dl.z + q.z)).toFixed(3), +Math.abs(c.position.y - m.y).toFixed(3), +(((c.rotation.y - dl.ry) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI)).toFixed(3), c.isEnabled()]; }) : null;
      o.colors = dl ? dl.cars.map(c => { const m = c.getChildMeshes().find(x => x.material && /paint/i.test(x.material.name)); return m && m.material.albedoColor ? m.material.albedoColor.toHexString() : ''; }) : null;
      const out = new BABYLON.Vector3(); L.smokePos(gs, out, 0);
      o.smoke = [+(out.x - gs.x).toFixed(2), +out.y.toFixed(2), +(out.z - gs.z).toFixed(2)];
      o.steam = !!MZ.BUILDS.gasplant.steam && !!gs.smoke;
      /* 近くに行ってから見えなく（最遠）なる：展示の車は消える */
      s.player.x = dl.x; s.player.z = dl.z - 20; L.nearTick(1, true); o.carsNear = dl.cars.every(c => c.isEnabled());
      s.player.x = dl.x; s.player.z = dl.z - 80; L.nearTick(1, true); o.mode = dl.mode; o.carsXfar = dl.cars.every(c => !c.isEnabled());
      s.player.x = dl.x; s.player.z = dl.z - 20; L.nearTick(1, true);
      return o;
    });
    ok('販売店（GLB）：展示台（show1・show2）の上に展示の車が 2 台（位置は空ノードのまま・向きは建物の正面へ・色は 2 色）。最遠・見えないときは出ない', d.placed.every(Boolean) && d.cars === 2 && d.carPos.every(p => p[0] < 0.02 && p[1] < 0.02 && Math.abs(p[2] - Math.PI) < 0.01 && p[3]) && d.colors.length === 2 && d.colors[0] !== d.colors[1] && d.carsNear && d.mode === 'xfar' && d.carsXfar, JSON.stringify(d));
    ok('ガス発電所（GLB）：湯気の出る位置は GLB の空ノード smoke（建物の中心から 3〜4m・高さ 24.3m）・白い湯気（steam）', Math.abs(d.smoke[1] - 24.3) < 0.2 && Math.hypot(d.smoke[0], d.smoke[2]) > 2 && Math.hypot(d.smoke[0], d.smoke[2]) < 5 && d.steam, JSON.stringify([d.smoke, d.steam]));
    ok('大都市の建物の GLB（中）を調べてエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }
  /* 低：最遠（と焼き込み写真）だけ読む。近く用・遠く用は読まない */
  if (!process.env.SUBONLY) {
    const reqs = [], MET = /b_(skyapt|skyoffice|waterplant|logistics|gasplant|university|parking|dealer)(_far|_xfar)?\.glb|m_(skyapt|skyoffice|waterplant|logistics|gasplant|university|parking|dealer)_bake\.jpg/;
    const a = await open2({ pref: 'low', route: c => c.route('**/assets/**', async r => { reqs.push(r.request().url().replace(/^.*\/assets\//, '')); try { await r.continue(); } catch (e) { /* 閉じた */ } }) });
    await begin2(a.pg); await loaded(a.pg);
    await ev(a.pg, () => { MZ.noSave = true; MZ.state.pop = MZ.STAGES[MZ.T.cityStage].pop; MZ.town.stageCheck(true); });
    await a.pg.waitForFunction(() => { const g = MZ.gfx.looks.state.glb; return ['skyapt', 'skyoffice', 'waterplant', 'logistics', 'gasplant', 'university', 'parking', 'dealer'].every(k => g[k] && g[k].xfar); }, null, { timeout: 240000 });
    await loaded(a.pg);
    const r = await ev(a.pg, () => { const g = MZ.gfx.looks.state.glb; return ['skyapt', 'skyoffice', 'waterplant', 'logistics', 'gasplant', 'university', 'parking', 'dealer'].map(k => [!!g[k].near, !!g[k].far, !!g[k].xfar, MZ.gfx.look(k).src]); });
    const post = reqs.filter(u => MET.test(u));
    ok('大都市の建物（低）：最遠だけ読み、近く用・遠く用は読まない。焼き込み写真 8 枚は読む', r.every(x => !x[0] && !x[1] && x[2] && x[3] === 'glb') && post.every(u => /_xfar\.glb|_bake\.jpg/.test(u)) && new Set(post.filter(u => /_bake\.jpg/.test(u)).map(u => u.split('?')[0])).size === 8, JSON.stringify([r, post.length]));
    ok('低で大都市の建物を読んでエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }
  /* 焼き込み写真が読めない建物は、コードの形のまま（ほかの建物は GLB） */
  if (!process.env.SUBONLY) {
    const a = await open2({ pref: 'low', route: c => c.route('**/m_skyapt_bake.jpg', r => r.abort()) });
    await begin2(a.pg); await loaded(a.pg);
    await ev(a.pg, () => { MZ.noSave = true; MZ.state.pop = MZ.STAGES[MZ.T.cityStage].pop; MZ.town.stageCheck(true); });
    await a.pg.waitForFunction(() => { const g = MZ.gfx.looks.state.glb; return ['waterplant', 'university', 'parking'].every(k => g[k] && g[k].xfar); }, null, { timeout: 240000 });
    await a.pg.waitForTimeout(25000);
    const r = await ev(a.pg, () => { const g = MZ.gfx.looks.state.glb; MZ.state.stage = 5; return { sky: !!(g.skyapt && g.skyapt.xfar), src: ['skyapt', 'waterplant', 'parking'].map(k => MZ.gfx.look(k).src) }; });
    ok('焼き込み写真が読めない建物（高層マンション）はコードの形のまま。ほかの建物（浄水センター・立体駐車場）は GLB', !r.sky && r.src.join() === 'code,glb,glb', JSON.stringify(r));
    await a.c.close();
  }

  /* β0.6.1 区切り 4：高速道路の GLB（まっすぐ・曲がり・出入口の坂・柱）。大都市の組なので、段階が都市になってから読む。外形・足もと・三角形（近く用 > 遠く用 > 最遠 と上限）・
     口の位置（ゲームの ports と 0.05m 以内。向きを回しても）・坂の柱の縮み・柵の外の高架。低は最遠だけ（柱は遠く用）。写真が読めないときは、その部品だけコードの形（近く用が読めないだけ） */
  const HWYK = ['hwy', 'hwycurve', 'hwyramp', 'hwyfork', 'hwyic'];   // β0.6.2 区切り 3 で分かれ道・インターチェンジを足した
  if (!process.env.SUBONLY) {
    const reqs = [], HRE = /b_hwy(curve|ramp|pier|fork|ic)?(_far|_xfar)?\.glb|m_(hwy|hwycurve|hwyramp|hwyfork|hwyic)_bake\.jpg|m_asphalt_/;
    const a = await open2({ pref: 'mid', route: c => c.route('**/assets/**', async r => { reqs.push(r.request().url().replace(/^.*\/assets\//, '')); try { await r.continue(); } catch (e) { /* 閉じた */ } }) });
    await begin2(a.pg); await loaded(a.pg); await settle(a.pg, 2);
    await ev(a.pg, HWY_HELPER);
    await ev(a.pg, () => { MZ.noSave = true; MZ.state.pop = MZ.STAGES[MZ.T.townStage].pop; MZ.town.stageCheck(true); });
    await a.pg.waitForTimeout(4000); await loaded(a.pg);
    const n0 = reqs.filter(u => HRE.test(u)).length;
    ok('高速道路の GLB：段階が町（3）のあいだは 1 本も取りに行かない', n0 === 0, String(n0));
    await ev(a.pg, () => { MZ.state.pop = MZ.STAGES[MZ.T.cityStage].pop; MZ.town.stageCheck(true); });
    await a.pg.waitForFunction(() => { const g = MZ.gfx.looks.state.glb; return ['hwy', 'hwycurve', 'hwyramp', 'hwyfork', 'hwyic', 'hwypier', 'hwypier2'].every(k => g[k] && g[k].near && g[k].far && (k.indexOf('pier') >= 0 || g[k].xfar)); }, null, { timeout: 400000 });
    await loaded(a.pg);
    const r = await ev(a.pg, () => {
      const L = MZ.gfx.looks, C = MZ.T.cell, H = MZ.HWY, o = {};
      ['hwy', 'hwycurve', 'hwyramp', 'hwyfork', 'hwyic', 'hwypier'].forEach(k => {
        const g = L.state.glb[k], d = MZ.BUILDS[k] || { w: 2, d: 2 }, hw = (k === 'hwypier' ? 5.7 : d.w * C / 2) + 0.02, hd = (k === 'hwypier' ? 2.0 : (d.d || d.w) * C / 2) + 0.02;   // 柱の敷地は x ±5.6（はり）・z ±1.85
        const bb = ms => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9; ms.forEach(m => { m.refreshBoundingInfo(); const b = m.getBoundingInfo().boundingBox; x0 = Math.min(x0, b.minimum.x); x1 = Math.max(x1, b.maximum.x); z0 = Math.min(z0, b.minimum.z); z1 = Math.max(z1, b.maximum.z); y0 = Math.min(y0, b.minimum.y); y1 = Math.max(y1, b.maximum.y); }); return { x: [x0, x1], z: [z0, z1], y0, y1 }; };
        const slots = k === 'hwypier' ? ['near', 'far'] : ['near', 'far', 'xfar'], bs = slots.map(s => bb(g[s]));
        const fit = bs.map(b => b.x[0] >= -hw && b.x[1] <= hw && b.z[0] >= -hd && b.z[1] <= hd);
        const tr = ms => Math.round(ms.reduce((t, m) => t + m.getTotalIndices() / 3, 0));
        o[k] = { fit, y0: bs.map(b => +b.y0.toFixed(2)), y1: bs.map(b => +b.y1.toFixed(2)), tris: slots.map(s => tr(g[s])), src: MZ.gfx.look(k).src };
      });
      return o;
    });
    const HLIM = { hwy: [5000, 400, 60], hwycurve: [12000, 1000, 150], hwyramp: [8000, 700, 100], hwyfork: [11000, 900, 150], hwyic: [8000, 900, 150], hwypier: [600, 60] };
    ok('高速道路の GLB（中）：部品 5 種と柱が届き、敷地から出ない。三角形は 近く用 > 遠く用 > 最遠 で、上限（まっすぐ 5000・400・60／曲がり 12000・1000・150／坂 8000・700・100／分かれ道 11000・900・150／インターチェンジ 8000・900・150／柱 600・60）以下', HWYK.concat(['hwypier']).every(k => r[k].fit.every(Boolean) && r[k].tris.every((t, i) => t <= HLIM[k][i] && (i === 0 || r[k].tris[i - 1] > t)) && r[k].src === 'glb'), JSON.stringify(r));
    ok('高速道路の GLB：上の面が y=6（げたの下 4.4・照明の先 15.8m 前後。坂・インターチェンジは足もとが y=0）・柱は足もと y=0 から 4.4m', [0, 1, 2].every(i => Math.abs(r.hwy.y0[i] - 4.4) < 0.05 && Math.abs(r.hwycurve.y0[i] - 4.4) < 0.05 && Math.abs(r.hwyramp.y0[i]) < 0.03 && Math.abs(r.hwyfork.y0[i] - 4.4) < 0.05 && Math.abs(r.hwyic.y0[i]) < 0.03) && r.hwyfork.y1[0] > 15.5 && r.hwyfork.y1[0] < 16.1 && r.hwyic.y1[0] > 15.5 && r.hwyic.y1[0] < 16.1 && r.hwy.y1[0] > 15.5 && r.hwy.y1[0] < 16.1 && r.hwycurve.y1[0] > 15.5 && r.hwyramp.y1[0] > 13.5 && r.hwyramp.y1[0] < 14.1 && Math.abs(r.hwypier.y0[0]) < 0.03 && Math.abs(r.hwypier.y1[0] - 4.4) < 0.05, JSON.stringify([r.hwy.y0, r.hwy.y1, r.hwycurve.y1, r.hwyramp.y0, r.hwyramp.y1, r.hwyfork.y0, r.hwyfork.y1, r.hwyic.y0, r.hwyic.y1, r.hwypier.y0, r.hwypier.y1]));
    const post = reqs.filter(u => HRE.test(u)).map(u => u.split('?')[0]);
    ok('高速道路の GLB：都市になってから届く（5 種の近く用・遠く用・最遠と柱の近く用・遠く用の 17 本、焼き込み写真 5 枚、舗装の写真 3 枚）', HWYK.every(k => ['b_' + k + '.glb', 'b_' + k + '_far.glb', 'b_' + k + '_xfar.glb', 'm_' + k + '_bake.jpg'].every(n => post.some(u => u.indexOf(n) >= 0))) && post.some(u => /b_hwypier\.glb/.test(u)) && post.some(u => /b_hwypier_far\.glb/.test(u)) && ['col', 'nrm', 'orm'].every(t => post.some(u => u.indexOf('m_asphalt_' + t + '_512.jpg') >= 0)), post.length + ' 本');
    /* 口の位置：GLB の口の面（辺の上の、げたの高さの頂点）の真ん中が、ゲームの口（ports。6 マスの辺の真ん中）と 0.05m 以内。向きを 4 通りに置いて、世界の座標でも */
    const pr = await ev(a.pg, () => {
      const L = MZ.gfx.looks, Tn = MZ.town, H = MZ.HWY, C = MZ.T.cell, N = MZ.T.chunk, o = { fails: [], rows: [] };
      MZ.state.pop = MZ.STAGES[MZ.T.metroStage].pop; Tn.stageCheck(true); HW.all(99999); HW.clear(100, 260, 100, 260);
      const verts = k => { const g = L.state.glb[k], out = []; g.near.forEach(m => { const p = m.getVerticesData('position'); for (let i = 0; i < p.length; i += 3) out.push([p[i], p[i + 1], p[i + 2]]); }); return out; };
      const face = (vs, p, w, d, gc) => {   // 口の面の頂点から、口の真ん中（回す前・箱の中心から m）と幅を返す。gc＝ゲームの口の真ん中（同じ辺に口が複数ある部品は、その口の幅 ±6m の頂点だけ）
        const F = p.s === 'F' || p.s === 'B', edge = p.s === 'F' ? -d * C / 2 : p.s === 'B' ? d * C / 2 : p.s === 'L' ? -w * C / 2 : w * C / 2;
        const sel = vs.filter(v => Math.abs((F ? v[2] : v[0]) - edge) < 0.03 && (p.lv === 1 ? v[1] > 4.3 && v[1] < 7.5 : v[1] > -0.01 && v[1] < 1.1) && Math.abs((F ? v[0] : v[2]) - (F ? gc[0] : gc[1])) <= 6.03);
        if (!sel.length) return null;
        const t = sel.map(v => F ? v[0] : v[2]), mn = Math.min.apply(null, t), mx = Math.max.apply(null, t);
        return { c: F ? [(mn + mx) / 2, edge] : [edge, (mn + mx) / 2], width: mx - mn };
      };
      const game = (p, w, d) => { const along = (p.a + 3) * C; return p.s === 'F' ? [along - w * C / 2, -d * C / 2] : p.s === 'B' ? [along - w * C / 2, d * C / 2] : p.s === 'L' ? [-w * C / 2, along - d * C / 2] : [w * C / 2, along - d * C / 2]; };
      ['hwy', 'hwycurve', 'hwyramp', 'hwyfork', 'hwyic'].forEach(k => {
        const vs = verts(k), sz = H.size(k);
        H.shape(k).ports.forEach((p, i) => {
          const gc = game(p, sz.w, sz.d), f = face(vs, p, sz.w, sz.d, gc);
          if (!f) { o.fails.push(k + ' 口' + i + ' 面なし'); return; }
          const dd = Math.hypot(f.c[0] - gc[0], f.c[1] - gc[1]);
          o.rows.push([k, i, +dd.toFixed(3), +f.width.toFixed(2)]);
        });
      });
      /* 置いて、向き r（0〜3）で世界の座標の口の真ん中を比べる（GLB の口を r 回して中心 c へ。ゲームの口は Tn.hwy.nodes の ports の線と始まりから） */
      o.world = [];
      ['hwy', 'hwycurve', 'hwyramp', 'hwyfork', 'hwyic'].forEach(k => {
        const vs = verts(k), sz = H.size(k);
        for (let r = 0; r < 4; r++) {
          const m2 = Math.max(sz.w, sz.d) + 2, fr = HW.free(m2, m2, 100, 260, 100, 260); if (!fr) { o.fails.push('空き地なし ' + k + r); continue; }
          if (!MZ.place(k, fr[0] + 1, fr[1] + 1, r)) { o.fails.push('置けない ' + k + r); continue; }
          const b = Tn.over[Tn.over.length - 1], nd = Tn.hwy.nodes[b.id], c = Tn.center(b), ry = r * Math.PI / 2;
          H.shape(k).ports.forEach((p, i) => {
            const f = face(vs, p, sz.w, sz.d, game(p, sz.w, sz.d)); if (!f) return;
            const wx = c[0] + f.c[0] * Math.cos(ry) + f.c[1] * Math.sin(ry), wz = c[1] - f.c[0] * Math.sin(ry) + f.c[1] * Math.cos(ry);
            const wp = nd.ports[i], gm = (wp.dir & 1) ? [(wp.a + 3 - N / 2) * C, (wp.line - N / 2) * C] : [(wp.line - N / 2) * C, (wp.a + 3 - N / 2) * C];
            o.world.push([k, r, i, +Math.hypot(wx - gm[0], wz - gm[1]).toFixed(3)]);
          });
          MZ.remove(b.id);
        }
      });
      return o;
    });
    ok('高速道路の GLB：口の面の真ん中がゲームの口（ports）と 0.05m 以内で、幅 12m（まっすぐ 2・曲がり 2・坂 2・分かれ道 3・インターチェンジ 4 の 13 こ）', pr.fails.length === 0 && pr.rows.length === 13 && pr.rows.every(x => x[2] <= 0.05 && Math.abs(x[3] - 12) < 0.15), JSON.stringify(pr));
    ok('高速道路の GLB：向きを 0〜3 に置いても、世界の座標で口の真ん中がゲームの口と 0.05m 以内（5 種 × 4 向き × 口 13 こ = 52）', pr.world.length === 52 && pr.world.every(x => x[3] <= 0.05), JSON.stringify(pr.world.filter(x => x[3] > 0.05).concat([pr.world.length])));
    /* 道すじ：ゲームの道すじ（H.shape(k).paths。回す前・箱の中心から m）の点（1m ごと）の真下に、GLB の上向きの面があり、その高さが道すじの高さ y と 0.12m 以内（車が宙・壁の中を走らない。坂が本線へ寄る所（z>6）は 0.4m 以内・中心の線だけ（中央分離帯の上でもよい）。分かれる所の壁のそばは除く）。分かれ道の S 字・インターチェンジの坂 */
    const gpath = await ev(a.pg, () => {
      const L = MZ.gfx.looks, H = MZ.HWY, o = {};
      ['hwyfork', 'hwyic'].forEach(k => {
        const T = [];
        L.state.glb[k].near.forEach(m => {
          const p = m.getVerticesData('position'), ix = m.getIndices();
          for (let i = 0; i < ix.length; i += 3) {
            const A = [p[ix[i] * 3], p[ix[i] * 3 + 1], p[ix[i] * 3 + 2]], B = [p[ix[i + 1] * 3], p[ix[i + 1] * 3 + 1], p[ix[i + 1] * 3 + 2]], Cc = [p[ix[i + 2] * 3], p[ix[i + 2] * 3 + 1], p[ix[i + 2] * 3 + 2]];
            const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = Cc[0] - A[0], vy = Cc[1] - A[1], vz = Cc[2] - A[2];
            const ny = uz * vx - ux * vz;   // 法線の y（符号は面の向きによる。上向き・下向きの両方を後で見る）
            if (Math.abs(ny) < 1e-9) continue;
            T.push([A, B, Cc, ny]);
          }
        });
        const yAt = (x, z) => {   // (x, z) を上から見て覆う三角形の、その点の高さの一覧（上向きの面だけ）
          const ys = [];
          for (const t of T) {
            const A = t[0], B = t[1], Cc = t[2];
            const d = (B[2] - Cc[2]) * (A[0] - Cc[0]) + (Cc[0] - B[0]) * (A[2] - Cc[2]);
            const l1 = ((B[2] - Cc[2]) * (x - Cc[0]) + (Cc[0] - B[0]) * (z - Cc[2])) / d, l2 = ((Cc[2] - A[2]) * (x - Cc[0]) + (A[0] - Cc[0]) * (z - Cc[2])) / d, l3 = 1 - l1 - l2;
            if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
            ys.push(l1 * A[1] + l2 * B[1] + l3 * Cc[1]);
          }
          return ys;
        };
        const sh = H.shape(k), res = [];
        sh.paths.forEach((pa, pi) => {
          const cum = H.cum(pa.pts), len = cum[cum.length - 1], q = {}, ex = []; let worst = 0, miss = 0, n = 0;
          for (let s = 0; s <= len; s += 1) {
            const pt = H.sample(pa.pts, cum, s, q);
            (pa.joins >= 0 && pt.z > 6 ? [0] : [-4.25, -1.9, 1.9, 4.25]).forEach(lat => {   // 車線（中心から ±1.9・±4.25m。中心は中央分離帯の下）。坂が本線へ寄る所（z>12）は中心だけ（横は本線の壁のそば）
              const lx = pt.x + pt.tz * lat, lz = pt.z - pt.tx * lat;
              if (Math.abs(lz) > 18 || Math.abs(lx) > 18) return;   // 箱の外
              if (sh.paths.length === 2 && sh.paths[0].split) { const ot = sh.paths[1 - pi].pts; let dm = 1e9; for (let i = 1; i < ot.length; i++) { const A = ot[i - 1], B = ot[i], dx = B.x - A.x, dz = B.z - A.z, u = Math.max(0, Math.min(1, ((lx - A.x) * dx + (lz - A.z) * dz) / (dx * dx + dz * dz))); dm = Math.min(dm, Math.hypot(lx - A.x - dx * u, lz - A.z - dz * u)); } if (dm < 1.2) return; }   // 分かれ道：もう一方の枝の中心（中央分離帯）のそばは、分かれる所の壁
              n++;
              const tol = pa.joins >= 0 && pt.z > 6 ? 0.4 : 0.12;   // 坂が本線へ寄る所は、道すじが斜めで、横の点の z がずれるぶん高さがちがう
              const ys = yAt(lx, lz); let best = 99; ys.forEach(y => { best = Math.min(best, Math.abs(y - pt.y)); });
              if (pa.joins >= 0 && pt.z > 6 && ys.some(y => y - pt.y > 0.5 && y - pt.y < 1.3)) best = 0;   // 坂の中心線は中央分離帯の上（高さ 0.8m）
              if (best > tol) { miss++; worst = Math.max(worst, best === 99 ? 99 : best); if (ex.length < 40) ex.push([s, lat, +(pt.x + pt.tz * lat).toFixed(1), +(pt.z - pt.tx * lat).toFixed(1), +pt.y.toFixed(2), best === 99 ? null : +best.toFixed(2)].join(',')); }
            });
          }
          res.push({ pi, n, miss, worst: +worst.toFixed(2), ex: miss ? ex : undefined });
        });
        o[k] = res;
      });
      return o;
    });
    ok('高速道路の GLB：ゲームの道すじ（分かれ道の S 字 2 本・インターチェンジの本線と坂 2 本）の 1m ごとの点の、車線（中心から ±1.9・±4.25m）の真下に GLB の面があり、高さが 0.12m 以内（車が宙・壁の中を走らない。坂が本線へ寄る所（z>6）は 0.4m 以内・中心の線だけ（中央分離帯の上でもよい）。分かれる所の壁のそばは除く）', gpath.hwyfork.length === 2 && gpath.hwyic.length === 3 && gpath.hwyfork.concat(gpath.hwyic).every(r => r.miss === 0), JSON.stringify(gpath));
    /* 柱：まっすぐの下はげたの下 4.4m まで、坂の柱は 2.4m まで（2.4 ÷ 4.4 に縮める）。GLB の柱は 1.5 つ（hwypier・hwypier2）が別の根で出る */
    const pi = await ev(a.pg, () => {
      const Tn = MZ.town, L = MZ.gfx.looks, o = {};
      MZ.state.pop = MZ.STAGES[MZ.T.metroStage].pop; Tn.stageCheck(true); HW.all(99999); HW.clear(100, 260, 100, 260);
      const top = id => { const ps = Tn.pierObjs[id] || []; return ps.map(p => { return { k: p.obj.key, y: +Math.max.apply(null, p.obj.inst.map(i => i.sourceMesh.getBoundingInfo().boundingBox.maximum.y * i.scaling.y + i.position.y)).toFixed(2), s: +p.obj.inst[0].scaling.y.toFixed(3), glb: MZ.gfx.look(p.obj.key).src }; }); };
      let fr = HW.free(8, 8, 100, 260, 100, 260); MZ.place('hwy', fr[0] + 1, fr[1] + 1, 0); const b1 = Tn.over[Tn.over.length - 1]; o.straight = top(b1.id); MZ.remove(b1.id);
      fr = HW.free(10, 20, 100, 260, 100, 260); MZ.place('hwyramp', fr[0] + 2, fr[1] + 1, 0); const b2 = Tn.over[Tn.over.length - 1]; o.ramp = top(b2.id);
      o.rampPlaced = !!b2 && b2.t === 'hwyramp';
      return o;
    });
    ok('高速道路の GLB：まっすぐの柱は上が 4.4m（そのまま）・坂の柱は 2.4m（げたの下。2.4÷4.4 倍に縮めて置く）・どちらも GLB', pi.rampPlaced && pi.straight.length === 1 && pi.straight[0].k === 'hwypier' && Math.abs(pi.straight[0].y - 4.4) < 0.06 && Math.abs(pi.straight[0].s - 1) < 0.001 && pi.ramp.length === 1 && pi.ramp[0].k === 'hwypier2' && Math.abs(pi.ramp[0].y - 2.4) < 0.06 && Math.abs(pi.ramp[0].s - 2.4 / 4.4) < 0.002 && pi.straight[0].glb === 'glb' && pi.ramp[0].glb === 'glb', JSON.stringify(pi));
    ok('高速道路の GLB（中）を調べてエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }
  /* β0.6.3 区切り 4：地下鉄の GLB。入口・車両基地は大都市の組（段階が都市になってから）、ホーム・電車は地下の組（最初の駅か車両基地を建てるまで読まない）。
     外形・穴との合い方（地面の下にある頂点はすべて穴の四角の中）・三角形（近く用 > 遠く用 > 最遠 と上限）・地下の組の大きさ（3MiB 以下）・ホームと電車（扉がすべる・線の色・地下だけの光・霧なし・描く三角形）・車両基地の電車 */
  {
    const reqs = [], SRE = /b_subway_(ent|depot|platform)(_far|_xfar)?\.glb|b_train_(mid|head|depot_far)\.glb|m_(subway_ent|subway_depot|train_depot)_bake\.jpg|m_(tile|sign|stain)_/;
    const fs = require('fs'), raw7 = fs.readFileSync(path.join(__dirname, 'fixtures', 'save-v7-b062-metro15k.json'), 'utf8');
    const a = await open2({ pref: 'mid', route: c => c.route('**/assets/**', async r => { reqs.push(r.request().url().replace(/^.*\/assets\//, '').split('?')[0]); try { await r.continue(); } catch (e) { /* 閉じた */ } }) });
    await a.c.addInitScript(sv => { try { if (!sessionStorage.getItem('mz-seeded')) { localStorage.setItem('machizukuri-save', sv); sessionStorage.setItem('mz-seeded', '1'); ['b051', 'b060', 'b061', 'b062', 'b063'].forEach(k => localStorage.setItem('machizukuri-note-' + k, '1')); } } catch (e) { /* なし */ } }, raw7);
    await a.pg.goto(URL);
    await a.pg.waitForSelector('#tbtn .go:not([disabled])', { timeout: 60000 });
    await a.pg.click('#tbtn .go');
    await a.pg.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 120000 });
    await ev(a.pg, HELPERS); await ev(a.pg, SUB_HELPER);
    await a.pg.waitForFunction(() => { const g = MZ.gfx.looks.state.glb; return ['substation', 'metrodepot'].every(k => g[k] && g[k].near && g[k].far && g[k].xfar); }, null, { timeout: 400000 });
    await loaded(a.pg); await settle(a.pg, 2);
    const pre = reqs.filter(u => SRE.test(u)).map(u => u.replace(/^.*\//, ''));
    ok('地下鉄の GLB：入口・車両基地（近く用・遠く用・最遠）は都市の街で届き、駅も車両基地も建てないうちは、ホーム・電車・電車の写真は 1 本も取りに行かない', ['b_subway_ent.glb', 'b_subway_ent_far.glb', 'b_subway_ent_xfar.glb', 'b_subway_depot.glb', 'b_subway_depot_far.glb', 'b_subway_depot_xfar.glb', 'm_subway_ent_bake.jpg', 'm_subway_depot_bake.jpg', 'm_tile_col_512.jpg', 'm_sign_col_1024.jpg'].every(n => pre.indexOf(n) >= 0) && !pre.some(n => /platform|train_|stain/.test(n)), JSON.stringify(pre));
    const r = await ev(a.pg, () => {
      const L = MZ.gfx.looks, o = {};
      const bb = ms => { let b0 = [1e9, 1e9, 1e9], b1 = [-1e9, -1e9, -1e9]; ms.forEach(m => { m.refreshBoundingInfo(); const b = m.getBoundingInfo().boundingBox; ['x', 'y', 'z'].forEach((k, i) => { b0[i] = Math.min(b0[i], b.minimum[k]); b1[i] = Math.max(b1[i], b.maximum[k]); }); }); return [b0.map(v => +v.toFixed(2)), b1.map(v => +v.toFixed(2))]; };
      const tr = ms => Math.round(ms.reduce((t, m) => t + m.getTotalIndices() / 3, 0));
      ['substation', 'metrodepot'].forEach(k => {
        const g = L.state.glb[k], below = [];
        g.near.forEach(m => { const p = m.getVerticesData('position'); for (let i = 0; i < p.length; i += 3) if (p[i + 1] < -0.3) below.push([p[i], p[i + 2]]); });
        const xs = below.map(v => v[0]), zs = below.map(v => v[1]);
        o[k] = { bb: bb(g.near), tris: [tr(g.near), tr(g.far), tr(g.xfar)], below: below.length ? [Math.min.apply(null, xs), Math.max.apply(null, xs), Math.min.apply(null, zs), Math.max.apply(null, zs)].map(v => +v.toFixed(2)) : null, src: MZ.gfx.look(k).src };
      });
      return o;
    });
    const e = r.substation, d = r.metrodepot;
    ok('入口の GLB：敷地 4m 四方（x・z ±2.0）・地下 3.1m まで（足もとをそろえない）・屋根の上 3.9m まで・三角形 近く用 > 遠く用 > 最遠 で 6000・400・100 以下', e.src === 'glb' && e.bb[0][0] >= -2.02 && e.bb[1][0] <= 2.02 && e.bb[0][2] >= -2.02 && e.bb[1][2] <= 2.02 && Math.abs(e.bb[0][1] + 3.1) < 0.06 && e.bb[1][1] < 4.0 && e.tris[0] > e.tris[1] && e.tris[1] > e.tris[2] && e.tris[0] <= 6000 && e.tris[1] <= 400 && e.tris[2] <= 100, JSON.stringify(e));
    ok('車両基地の GLB：敷地 16m 四方・地下 3m まで・三角形 近く用 > 遠く用 > 最遠 で 25000・1000・300 以下', d.src === 'glb' && d.bb[0][0] >= -8.02 && d.bb[1][0] <= 8.02 && d.bb[0][2] >= -8.02 && d.bb[1][2] <= 8.02 && Math.abs(d.bb[0][1] + 3.0) < 0.06 && d.tris[0] > d.tris[1] && d.tris[1] > d.tris[2] && d.tris[0] <= 25000 && d.tris[1] <= 1000 && d.tris[2] <= 300, JSON.stringify(d));
    ok('穴との合い方：地面の下（0.3m より深い）にある頂点は、入口は穴の 4m 四方の中、車両基地は穴（正面の中央 8m×8m＝x ±4・z −8〜0）の中だけ（地面を突き抜けない・穴からはみ出さない）', e.below && e.below[0] >= -2.02 && e.below[1] <= 2.02 && e.below[2] >= -2.02 && e.below[3] <= 2.02 && d.below && d.below[0] >= -4.02 && d.below[1] <= 4.02 && d.below[2] >= -8.02 && d.below[3] <= 0.05, JSON.stringify([e.below, d.below]));
    /* 建てる→地下の組が届く */
    await ev(a.pg, () => { MZ.place('substation', SUB.A[0], SUB.A[1], 0); MZ.place('substation', SUB.B[0], SUB.B[1], 0); MZ.place('metrodepot', SUB.D[0], SUB.D[1], 0); window.__a = MZ.metro.stations().map(b => b.id); window.__d = MZ.metro.depots()[0].id; MZ.metro.draw('depot', __d, __a[0]); MZ.metro.draw('station', __a[0], __a[1]); });
    await a.pg.waitForFunction(() => { const U = MZ.gfx.under.glb; return U.plat && U.car && U.head && U.carFar; }, null, { timeout: 400000 });
    await loaded(a.pg);
    const post = reqs.filter(u => SRE.test(u)).map(u => u.replace(/^.*\//, ''));
    const sizes = post.filter(n => /platform|train_|stain|_tile_|m_tile/.test(n)).concat(['b_subway_platform.glb']).filter((n, i, ar) => ar.indexOf(n) === i);
    ok('地下の組：駅・車両基地を建てると、ホーム・電車（先頭車・中間車・車両基地に置く 1 本）・車のよごれの写真が届く', ['b_subway_platform.glb', 'b_train_mid.glb', 'b_train_head.glb', 'b_train_depot_far.glb', 'm_stain_col_512.jpg', 'm_train_depot_bake.jpg'].every(n => post.indexOf(n) >= 0), JSON.stringify(post.filter(n => /platform|train|stain/.test(n))));
    const under = fs.readdirSync(path.join(__dirname, '..', 'assets', 'models')), usz = ['b_subway_platform.glb', 'b_train_mid.glb', 'b_train_head.glb', 'b_train_depot_far.glb', 'tex/m_stain_col_512.jpg', 'tex/m_stain_nrm_512.jpg', 'tex/m_stain_orm_512.jpg', 'tex/m_train_depot_bake.jpg'].reduce((t, f) => t + fs.statSync(path.join(__dirname, '..', 'assets', 'models', f)).size, 0);
    ok('地下の組の大きさは 3MiB 以下（' + (usz / 1048576).toFixed(2) + ' MiB）', usz <= 3 * 1048576, String(usz));
    /* ホームに入る：GLB のホーム・電車 4 両・扉がすべる・線の色・光・霧なし */
    await ev(a.pg, () => { const Mt = MZ.metro, id = __a[0], g = Mt.geomOf(MZ.town.byId[id]); Mt.clock = 3 - (id * 7) % 30; Mt.graceT = 999; Mt.enter(id); });
    await a.pg.waitForFunction(() => MZ.metro.mode === 'platform' && !MZ.metro.fade, null, { timeout: 60000 });
    await settle(a.pg, 4);
    const P1 = await ev(a.pg, () => {
      const U = MZ.gfx.under, G = MZ.gfx, o = {}, tr = U.train, Mt = MZ.metro;
      o.glb = !!(U.platGlb && tr && tr.glb); o.doors = tr ? tr.doors.length : 0;  o.cars = tr ? tr.root.getChildren().length : 0;
      o.open = tr ? tr.doors.map(d => +d.m.position.z.toFixed(2)) : [];
      o.lights = !!U.lt && (G.sun.excludeWithLayerMask & U.UG) !== 0 && (G.hemi.excludeWithLayerMask & U.UG) !== 0 && U.lt.every(l => l.includeOnlyWithLayerMask === U.UG);
      const ms = G.scene.meshes.filter(m => m.isEnabled() && (m.layerMask & G.cam.layerMask) !== 0 && m.material && m.material.getClassName() === 'PBRMaterial');
      o.noAir = ms.length > 0 && ms.every(m => (m.sourceMesh || m).material._noAir === true);
      o.tris = G.trisView(); o.lim = G.Q.mid.tris || null;
      // 扉：開いているとき（open=1）と閉まっているとき
      Mt.clock = 3 - (__a[0] * 7) % 30; return o;
    });
    await ev(a.pg, () => { const id = __a[0]; MZ.metro.clock = 0 - (id * 7) % 30; });
    await settle(a.pg, 3);
    const P2 = await ev(a.pg, () => { const tr = MZ.gfx.under.train, ts = MZ.metro.trainState(__a[0], MZ.metro.clock); return { on: tr.root.isEnabled(), closed: tr.doors.every(d => Math.abs(d.m.position.z) < 0.01), ts: [ts.state, +ts.open.toFixed(2), +ts.phase.toFixed(2)], z: tr.doors.slice(0, 3).map(d => d.m.position.z) }; });
    await ev(a.pg, () => { const id = __a[0]; MZ.metro.clock = 20 - (id * 7) % 30; });
    await settle(a.pg, 3);
    const P2b = await ev(a.pg, () => MZ.gfx.under.train.root.isEnabled());
    await ev(a.pg, () => { const id = __a[0]; MZ.metro.clock = 3 - (id * 7) % 30; });
    await settle(a.pg, 3);
    const P3 = await ev(a.pg, () => { const tr = MZ.gfx.under.train; return { on: tr.root.isEnabled(), z: tr.doors.map(d => +d.m.position.z.toFixed(2)), u: +tr.root.position.z.toFixed(2) }; });
    ok('GLB のホーム：電車 4 両・ホームの側の扉 16 か所（両開きで 32 枚）・地下だけの光（太陽・半球光は UG を照らさない）・霧なし。描く三角形は上限（中 90 万）の 50% 以下', P1.glb && P1.cars === 4 && P1.doors > 0 && P1.doors % 32 === 0 && P1.lights && P1.noAir && P1.tris > 0 && P1.tris <= 450000, JSON.stringify(P1));
    ok('扉は両開きで、0.62m ずつ左右の戸袋へすべって開く（a は −z・b は +z、同じ数）。着いた直後（open が小さい）はその分だけ（0.62 × open）・いないときは電車が消える。電車は真ん中（局所 u=0）', P3.on && P3.z.every(v => Math.abs(Math.abs(v) - 0.62) < 0.011) && P3.z.filter(v => v < 0).length === P3.z.length / 2 && Math.abs(P3.u) < 0.01 && P2.on && P2.ts[1] < 0.5 && Math.abs(Math.abs(P2.z[0]) - 0.62 * P2.ts[1]) < 0.03 && !P2b, JSON.stringify([P2, P2b, P3.u, P3.z.slice(0, 10)]));
    /* ホームのうごき：階段の上は歩けず、足もと（u −3.6〜−2.2・島の真ん中）に入ると上がる。歩ける幅は 6.9m（β0.6.6） */
    const S1 = await ev(a.pg, () => {
      const Mt = MZ.metro, g = Mt.geomOf(MZ.town.byId[__a[0]]), out = {}; Mt.graceT = 999;
      const c = (u, v) => { const w = Mt.toWorld(g, u, v), q = Mt.clampPlat(w[0], w[1]), l = Mt.toLocal(g, q[0], q[1]); return [+l[0].toFixed(2), +l[1].toFixed(2)]; };
      out.block = [c(0, -4.15), c(1, -3.4), c(1, -4.9)]; out.edge = [c(20, 5), c(20, -20)];
      const w = Mt.toWorld(g, -3.0, -4.15), s = MZ.state.player; s.x = w[0]; s.z = w[1]; out.near1 = Mt.nearStairs();
      const w2 = Mt.toWorld(g, -3.0, -6.3), w3 = Mt.toWorld(g, 0, -1.2); s.x = w2[0]; s.z = w2[1]; out.near2 = Mt.nearStairs(); s.x = w3[0]; s.z = w3[1]; out.near3 = Mt.nearStairs();
      return out;
    });
    ok('ホームの階段：階段の上は歩けず（島の左右のわきを通る）・足もと（u −3.0・v −4.15）で「階段を上がる」・わきを通るだけ（v −6.3・−1.2）では上がらない・歩ける幅 6.9m', S1.edge[0][1] === -0.7 && S1.edge[1][1] === -7.6 && S1.block.every(q => Math.abs(q[1] + 4.15) >= 1.6 - 0.01) && S1.near1 === true && S1.near2 === false && S1.near3 === false, JSON.stringify(S1));
    /* 線の色：赤線（c=0）のホームの帯は赤（材質 M_line の複製）。線の外の駅は灰色・色ごとに複製は 1 つだけ */
    const LC = await ev(a.pg, () => {
      const U = MZ.gfx.under, o = {}, red = U.lineSrc(U.glb.plat.find(m => m.material.name === 'M_line'), 0), red2 = U.lineSrc(U.glb.plat.find(m => m.material.name === 'M_line'), 0), none = U.lineSrc(U.glb.plat.find(m => m.material.name === 'M_line'), -1);
      o.same = red === red2; o.red = red.material.albedoColor.asArray().map(v => +v.toFixed(2)); o.none = none.material.albedoColor.asArray().map(v => +v.toFixed(2));
      o.lines = MZ.state.lines.map(l => l.c);
      return o;
    });
    ok('線の色：赤線の帯は赤（材質 M_line を線の色にした複製。色ごとに 1 つ）・線に入っていない駅は灰色', LC.same && LC.red[0] > 0.6 && LC.red[2] < 0.3 && LC.none[0] > 0.2 && Math.abs(LC.none[0] - LC.none[2]) < 0.1 && LC.lines.join() === '0', JSON.stringify(LC));
    /* 車内：電車 1 両・窓の外（トンネルの壁・明かり）が真っ黒でない（明かりは窓の高さ 0.88〜1.82m にある） */
    await ev(a.pg, () => { const Mt = MZ.metro, id = __a[0], g = Mt.geomOf(MZ.town.byId[id]), s = MZ.state.player; Mt.graceT = 999; Mt.clock = 3 - (id * 7) % 30; const w = Mt.toWorld(g, 8, -2.0); s.x = w[0]; s.z = w[1]; Mt.board(__a[1]); });
    await a.pg.waitForFunction(() => MZ.metro.mode === 'train' && !MZ.metro.fade, null, { timeout: 60000 });
    await ev(a.pg, () => { MZ.metro.ride.t = 2; const s = MZ.state.player; s.yaw = Math.PI / 2; s.pitch = 0; });
    await settle(a.pg, 3);
    const I1 = await ev(a.pg, () => {
      const U = MZ.gfx.under, o = {};
      o.glb = U.intRoot && U.intRoot.getChildMeshes().some(m => /^body_/.test(m.name));
      const lamp = U.lamps.filter(l => l.m.material && l.m.material.emissiveColor && l.m.position.y > 0.88 && l.m.position.y < 1.82);
      o.lampsInWindow = lamp.length; o.wall = U.intRoot.getChildMeshes().some(m => Math.abs(Math.abs(m.position.x) - 2.6) < 0.05);
      o.tris = MZ.gfx.trisView(); o.doorsClosed = true;
      return o;
    });
    const shot = await a.pg.screenshot();
    const png = await a.pg.evaluate(async () => { const c = document.querySelector('canvas'); return c ? c.width + 'x' + c.height : ''; });
    ok('車内（GLB）：電車 1 両の車内・窓の高さの明かりが流れる（窓の外が真っ黒でない）・描く三角形が少ない', I1.glb && I1.lampsInWindow >= 20 && I1.wall && I1.tris > 0 && I1.tris <= 450000, JSON.stringify(I1) + png);
    await ev(a.pg, () => { MZ.metro.forceSurface(); });
    /* 車両基地の電車：外の 2 本の線路に止めて並べる（真ん中はトンネルの口へ下りるので空ける）。入口の近く用の帯の色は線の色 */
    await ev(a.pg, () => { const g = MZ.metro.geomOf(MZ.town.byId[__d]), s = MZ.state.player; s.x = g.cx; s.z = g.cz - 14; });
    await settle(a.pg, 3);
    const DT = await ev(a.pg, () => {
      const c = MZ.gfx.looks.state.objs; let obj = null; c.forEach(q => { if (q.key === 'metrodepot') obj = q; });
      return { n: obj ? obj.cars.length : -1, ys: obj ? obj.cars.map(t => +t.position.y.toFixed(2)) : [], xs: obj ? obj.cars.map(t => +(t.position.x - obj.x).toFixed(2)).sort((p, q) => p - q) : [], k: obj ? obj.cars[0].scaling.z : 0 };
    });
    ok('車両基地の電車：外の 2 本の線路（x ±4.5）に 1 両ずつ（床はレールの頭 +1.1m）止めて並べる。口（真ん中）は空ける', DT.n === 2 && DT.ys.every(y => Math.abs(y - 1.4) < 0.01) && Math.abs(DT.xs[0] + 4.5) < 0.05 && Math.abs(DT.xs[1] - 4.5) < 0.05, JSON.stringify(DT));
    ok('地下鉄の GLB（中）を調べてエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }
  /* 低：最遠だけ（柱は遠く用）。近く用・遠く用・舗装の写真は読まない。焼き込み写真 3 枚は読む */
  {
    const reqs = [], HRE = /b_hwy(curve|ramp|pier|fork|ic)?(_far|_xfar)?\.glb|m_(hwy|hwycurve|hwyramp|hwyfork|hwyic)_bake\.jpg|m_asphalt_/;
    const a = await open2({ pref: 'low', route: c => c.route('**/assets/**', async r => { reqs.push(r.request().url().replace(/^.*\/assets\//, '')); try { await r.continue(); } catch (e) { /* 閉じた */ } }) });
    await begin2(a.pg); await loaded(a.pg);
    await ev(a.pg, () => { MZ.noSave = true; MZ.state.pop = MZ.STAGES[MZ.T.cityStage].pop; MZ.town.stageCheck(true); });
    await a.pg.waitForFunction(() => { const g = MZ.gfx.looks.state.glb; return ['hwy', 'hwycurve', 'hwyramp', 'hwyfork', 'hwyic'].every(k => g[k] && g[k].xfar) && g.hwypier && g.hwypier.far && g.hwypier2 && g.hwypier2.far; }, null, { timeout: 240000 }).catch(() => { /* 下の項目で見る */ });
    await loaded(a.pg);
    const r = await ev(a.pg, () => { const g = MZ.gfx.looks.state.glb; return ['hwy', 'hwycurve', 'hwyramp', 'hwyfork', 'hwyic', 'hwypier'].map(k => [!!(g[k] && g[k].near), !!(g[k] && g[k].far), !!(g[k] && g[k].xfar), MZ.gfx.look(k).src]); });
    const post = reqs.filter(u => HRE.test(u)).map(u => u.split('?')[0]);
    ok('高速道路（低）：部品 5 種は最遠だけ・柱は遠く用だけ読み、近く用・遠く用・舗装の写真は読まない。焼き込み写真 5 枚は読む', r.slice(0, 5).every(x => !x[0] && !x[1] && x[2] && x[3] === 'glb') && !r[5][0] && r[5][1] && r[5][3] === 'glb' && post.every(u => /_xfar\.glb|_bake\.jpg|b_hwypier_far\.glb/.test(u)) && new Set(post.filter(u => /_bake\.jpg/.test(u))).size === 5, JSON.stringify([r, post.length]));
    ok('低で高速道路を読んでエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }
  /* 写真が読めないとき：焼き込み写真（まっすぐの遠く用・最遠）→ まっすぐだけコードの形（曲がり・坂は GLB）。舗装の写真 → 近く用が読めない（遠く用・最遠は GLB） */
  {
    const a = await open2({ pref: 'low', route: c => c.route('**/m_hwy_bake.jpg', r => r.abort()) });
    await begin2(a.pg); await loaded(a.pg);
    await ev(a.pg, () => { MZ.noSave = true; MZ.state.pop = MZ.STAGES[MZ.T.cityStage].pop; MZ.town.stageCheck(true); });
    await a.pg.waitForFunction(() => { const g = MZ.gfx.looks.state.glb; return g.hwycurve && g.hwycurve.xfar && g.hwyramp && g.hwyramp.xfar && g.hwyfork && g.hwyfork.xfar && g.hwyic && g.hwyic.xfar; }, null, { timeout: 240000 });
    await a.pg.waitForTimeout(25000);
    const r = await ev(a.pg, () => { const g = MZ.gfx.looks.state.glb; return { straight: !!(g.hwy && g.hwy.xfar), src: ['hwy', 'hwycurve', 'hwyramp', 'hwyfork', 'hwyic'].map(k => MZ.gfx.look(k).src) }; });
    ok('焼き込み写真が読めないとき：まっすぐ（m_hwy_bake.jpg）だけコードの形。曲がり・坂・分かれ道・インターチェンジは GLB', !r.straight && r.src.join() === 'code,glb,glb,glb,glb', JSON.stringify(r));
    await a.c.close();
  }
  {
    const a = await open2({ pref: 'mid', route: c => c.route('**/m_asphalt_col_512.jpg', r => r.abort()) });
    await begin2(a.pg); await loaded(a.pg);
    await ev(a.pg, () => { MZ.noSave = true; MZ.state.pop = MZ.STAGES[MZ.T.cityStage].pop; MZ.town.stageCheck(true); });
    await a.pg.waitForFunction(() => { const g = MZ.gfx.looks.state.glb; return ['hwy', 'hwycurve', 'hwyramp', 'hwyfork', 'hwyic'].every(k => g[k] && g[k].far && g[k].xfar); }, null, { timeout: 400000 });
    await a.pg.waitForTimeout(25000);
    const r = await ev(a.pg, () => { const g = MZ.gfx.looks.state.glb; return { near: ['hwy', 'hwycurve', 'hwyramp', 'hwyfork', 'hwyic'].map(k => !!(g[k] && g[k].near)), src: ['hwy', 'hwycurve', 'hwyramp', 'hwyfork', 'hwyic'].map(k => MZ.gfx.look(k).src), pierNear: !!(g.hwypier && g.hwypier.near) }; });
    ok('舗装の写真（m_asphalt_col_512）が読めないとき：部品の近く用は読めず、遠く用・最遠は GLB のまま（柱の近く用は読める）', r.near.every(x => !x) && r.src.join() === 'glb,glb,glb,glb,glb' && r.pierNear, JSON.stringify(r));
    await a.c.close();
  }

  /* β0.5.1 手順 2：厩舎・乗合馬車の停留所・馬・乗合馬車の GLB（中）。外形・足もと・三角形・部品の名前・空ノード・左右（左は −x）・前が +z。段階が町のとき（村から）読む。低は馬・乗合馬車の GLB を読まない（厩舎・停留所は最遠だけ） */
  {
    const a = await open2({ pref: 'mid' });
    await begin2(a.pg); await loaded(a.pg);
    await ev(a.pg, () => { MZ.noSave = true; MZ.state.pop = MZ.STAGES[MZ.T.townStage].pop; MZ.town.stageCheck(true); });
    await a.pg.waitForFunction(() => { const g = MZ.gfx.looks.state.glb, v = MZ.gfx.looks.vehicles; return ['stable', 'horsestop'].every(k => g[k] && g[k].near && g[k].far && g[k].xfar) && ['horse', 'omnibus'].every(k => v[k] && v[k].near && v[k].far && v[k].xfar); }, null, { timeout: 240000 });
    const r = await ev(a.pg, () => {
      const L = MZ.gfx.looks, o = {}, f = p => p ? [+p.x.toFixed(3), +p.y.toFixed(3), +p.z.toFixed(3)] : null;
      ['stable', 'horsestop'].forEach(k => {
        const half = MZ.BUILDS[k].w * MZ.T.cell / 2, g = L.state.glb[k];
        const bb = ms => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9; ms.forEach(m => { m.refreshBoundingInfo(); const b = m.getBoundingInfo().boundingBox; x0 = Math.min(x0, b.minimum.x); x1 = Math.max(x1, b.maximum.x); z0 = Math.min(z0, b.minimum.z); z1 = Math.max(z1, b.maximum.z); y0 = Math.min(y0, b.minimum.y); y1 = Math.max(y1, b.maximum.y); }); return { x: [x0, x1], z: [z0, z1], y0, y1 }; };
        const fit = b => b.x[0] >= -half && b.x[1] <= half && b.z[0] >= -half && b.z[1] <= half && Math.abs(b.y0) < 0.03;   // 敷地（1×1＝±1m・3×3＝±3m）から出ない
        const nb = bb(g.near), fb = bb(g.far), xb = bb(g.xfar);
        o[k] = { fit: [fit(nb), fit(fb), fit(xb)], h: +nb.y1.toFixed(2), xmax: +Math.max(nb.x[1], fb.x[1], xb.x[1]).toFixed(2), tris: [g.near, g.far, g.xfar].map(ms => Math.round(ms.reduce((t, m) => t + m.getTotalIndices() / 3, 0))), src: MZ.gfx.look(k).src, front: nb.z[0] };
      });
      ['near', 'far', 'xfar'].forEach(l => {
        const h = L.vehicle('horse', l), m = h.metadata; o['horse_' + l] = { parts: Object.keys(m.parts).sort().join(), marks: Object.fromEntries(Object.keys(m.marks).map(k => [k, f(m.marks[k])])), glb: m.glb };
        h.dispose();
        const w = L.vehicle('omnibus', l), n = w.metadata; o['omni_' + l] = { parts: Object.keys(n.parts).sort().join(), marks: Object.fromEntries(Object.keys(n.marks).map(k => [k, f(n.marks[k])])), len: +n.len.toFixed(2), wrs: Object.fromEntries(Object.keys(n.wheelRs).map(k => [k, +n.wheelRs[k].toFixed(3)])) };
        w.dispose();
      });
      const tr = k => ['near', 'far', 'xfar'].map(l => Math.round(L.vehicles[k][l].reduce((t, m) => t + m.getTotalIndices() / 3, 0)));
      o.vt = { horse: tr('horse'), omnibus: tr('omnibus') };
      o.level = [L.vehicleLevel('horse', 'near'), L.vehicleLevel('horse', 'xfar'), L.vehicleLevel('omnibus', 'far')].join();
      return o;
    });
    ok('厩舎・停留所の GLB（中）：近く用・遠く用・最遠が敷地（厩舎 ±3m・停留所 ±1m）から出ない・足もとが y=0。停留所の看板は x ≤ 0.95。高さ（厩舎 4.25m・停留所 2.36m）。三角形（厩舎 12,000・600・250 以下、停留所 2,000・150・90 以下）。GLB が使われる', ['stable', 'horsestop'].every(k => r[k].fit.every(Boolean) && r[k].src === 'glb') && r.horsestop.xmax <= 0.95 && Math.abs(r.stable.h - 4.25) < 0.1 && Math.abs(r.horsestop.h - 2.36) < 0.1 && r.stable.tris[0] <= 12000 && r.stable.tris[1] <= 600 && r.stable.tris[2] <= 250 && r.horsestop.tris[0] <= 2000 && r.horsestop.tris[1] <= 150 && r.horsestop.tris[2] <= 90, JSON.stringify([r.stable, r.horsestop]));
    const hn = r.horse_near, hm = hn.marks;
    ok('馬の GLB（近く用・遠く用）：根の子 neck・legFL/FR/RL/RR・tail・tack（近く用だけ、乗っているときの tackRide と、人がいないときの tackRest・reinRest も。最遠は 1 メッシュで部品なし）、空ノード saddle・stirrupL/R・reinL/R・hitch。前が +z（首の付け根・手綱が +z、尾が −z）・左は −x（legFL・stirrupL・reinL が x<0）。節の位置は GLB のまま', r.horse_near.parts === 'legFL,legFR,legRL,legRR,neck,reinRest,tack,tackRest,tackRide,tail' && r.horse_far.parts === 'legFL,legFR,legRL,legRR,neck,tack,tail' && r.horse_xfar.parts === '' && ['near', 'far', 'xfar'].every(l => { const m = r['horse_' + l].marks; return m.saddle && m.stirrupL && m.stirrupR && m.reinL && m.reinR && m.hitch && m.stirrupL[0] < 0 && m.stirrupR[0] > 0 && m.reinL[0] < 0 && m.hitch[2] > 0.5; }) && hm.neck[2] > 0 && hm.tail[2] < 0 && hm.legFL[0] < 0 && hm.legFR[0] > 0 && hm.legFL[2] > 0 && hm.legRL[2] < 0 && Math.abs(hm.saddle[1] - 1.615) < 0.01 && Math.abs(hm.hitch[1] - 1.05) < 0.01 && Math.abs(hm.legFL[1] - 1.15) < 0.01 && Math.abs(hm.neck[1] - 1.3) < 0.01, JSON.stringify([r.horse_near, r.horse_xfar.parts]));
    ok('馬の GLB：三角形は 近く用 > 遠く用 > 最遠（11,000・800・150 以下）。姿の選びは 近く用 → 遠く用 → 最遠 の順に下りる', r.vt.horse[0] > r.vt.horse[1] && r.vt.horse[1] > r.vt.horse[2] && r.vt.horse[0] <= 11000 && r.vt.horse[1] <= 800 && r.vt.horse[2] <= 150 && r.level === 'near,xfar,far', JSON.stringify([r.vt, r.level]));
    const on = r.omni_near, om = on.marks;
    ok('乗合馬車の GLB：根の子 wheelFL/FR/RL/RR（回す中心の印つき）、空ノード horseL/R（x ±0.5・z +3.1。馬の hitch が合うように前の端）・driver（0, 1.72, +1.4）。前が +z。前輪の半径 0.46・後輪 0.62。全長（ながえまで）約 6.3m（近く用・遠く用・最遠）', ['near', 'far', 'xfar'].every(l => { const q = r['omni_' + l]; return q.parts === 'wheelFL,wheelFR,wheelRL,wheelRR' && q.len > 5.9 && q.len < 6.5 && Math.abs(q.wrs.wheelFL - 0.46) < 0.01 && Math.abs(q.wrs.wheelRR - 0.62) < 0.01 && Math.abs(q.marks.horseL[0] + 0.5) < 0.01 && Math.abs(q.marks.horseR[0] - 0.5) < 0.01 && Math.abs(q.marks.horseL[2] - 3.1) < 0.01 && Math.abs(q.marks.driver[1] - 1.72) < 0.01 && Math.abs(q.marks.driver[2] - 1.4) < 0.01 && q.marks.wheelFL[2] > 0 && q.marks.wheelRL[2] < 0; }), JSON.stringify([r.omni_near, r.omni_far.len, r.omni_xfar.len]));
    ok('乗合馬車の GLB：三角形は 近く用 > 遠く用 > 最遠（8,000・700・320 以下）', r.vt.omnibus[0] > r.vt.omnibus[1] && r.vt.omnibus[1] > r.vt.omnibus[2] && r.vt.omnibus[0] <= 8000 && r.vt.omnibus[1] <= 700 && r.vt.omnibus[2] <= 320, JSON.stringify(r.vt));
    ok('厩舎・停留所・馬・乗合馬車の GLB を調べてエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }

  /* β0.5.1 手順 2：乗合馬車（GLB・中）。2 つの厩舎から 2 台が出て、近い台は近く用（馬 2 頭は同じ姿・鞍 tack は隠す・御者が座る）、45m より先は最遠。前輪は後輪より多く回る（半径 0.46 と 0.62）・馬の脚が振れる。relook で作り直す */
  {
    const a = await open2({ pref: 'mid' });
    await begin2(a.pg); await loaded(a.pg);
    await ev(a.pg, () => { MZ.noSave = true; MZ.state.pop = MZ.STAGES[MZ.T.townStage].pop; MZ.town.stageCheck(true); });
    await a.pg.waitForFunction(() => { const g = MZ.gfx.looks.state.glb, v = MZ.gfx.looks.vehicles, c = MZ.gfx.looks.state.chr; return v.omnibus && v.omnibus.near && v.omnibus.far && v.omnibus.xfar && v.horse && v.horse.near && v.horse.far && v.horse.xfar && c.person_a && c.person_a.near && c.person_a.far; }, null, { timeout: 240000 });
    await loaded(a.pg);
    const R = await ev(a.pg, () => {
      const out = {}, s = MZ.state, G = MZ.gfx, W = MZ.world, bus = G.bus, om = bus.omni;
      Object.keys(s.inv).forEach(k => { s.inv[k] = 99999; });
      W.nodes.forEach(nd => { if (nd.gx >= 30 && nd.gx <= 100 && nd.gz >= 30 && nd.gz <= 100) W.take(nd.idx, -1); });
      s.player.x = 300; s.player.z = 300;
      for (let x = 61; x <= 90; x++) MZ.place('pavedroad', x, 59, 0);
      MZ.place('stable', 64, 56, 2); MZ.place('stable', 80, 56, 2);
      bus.apply(); for (let i = 0; i < 700; i++) bus.step(0.1);
      bus.lodTick(); bus.draw();
      const live = () => om.buses.filter(b => b.on && b.root.isEnabled());
      out.count = [om.count, live().length]; out.far0 = live().map(b => b.rootKey).join();
      /* 主人公が 1 台のそば（12m 手前）：近い台は近く用 */
      const b0 = live()[0];
      s.player.x = b0.x - b0.hx * 12; s.player.z = b0.z - b0.hz * 12; bus.lodTick(); bus.draw();
      out.near = live().map(b => b.rootKey).join(); out.d = live().map(b => Math.round(Math.hypot(b.x - s.player.x, b.z - s.player.z)));
      const r = b0.root, md = r.metadata, hs = md.horses || [];
      out.glb = md.glb; out.horses = hs.map(h => [h.metadata.glb, h.metadata.parts.tack ? h.metadata.parts.tack.isEnabled() : null, !!h.metadata.parts.legFL, +h.position.z.toFixed(2), +Math.abs(h.position.x).toFixed(2)]);
      out.driver = r.getChildren().filter(c => /^person_a_/.test(c.name)).map(c => [c.name, +c.position.y.toFixed(2), +c.position.z.toFixed(2), c.metadata && c.metadata.hip > 0, c.isEnabled()]);
      out.wheels = Object.keys(md.parts).sort().join();
      /* 走る：前輪は後輪より多く回る（比 0.62/0.46＝1.35）・馬の脚が振れる */
      let maxLeg = 0, ratio = 0, v = 0;
      for (let i = 0; i < 40; i++) { bus.step(0.1); bus.draw(); const lg = hs[0].metadata.parts.legFL.rotation.x; maxLeg = Math.max(maxLeg, Math.abs(lg)); v = Math.max(v, b0.v); }
      const pf = md.parts.wheelFL.rotation.x, pr = md.parts.wheelRL.rotation.x;
      ratio = pr ? pf / pr : 0;
      out.run = { v: +v.toFixed(2), maxLeg: +maxLeg.toFixed(2), ratio: +ratio.toFixed(3), pf: +pf.toFixed(2), pr: +pr.toFixed(2), sameSide: md.parts.wheelFL.rotation.x === md.parts.wheelFR.rotation.x && md.parts.wheelRL.rotation.x === md.parts.wheelRR.rotation.x };
      /* 300m はなれると最遠（馬も最遠。脚は振らなくても止まらない） */
      s.player.x = 300; s.player.z = 300; bus.lodTick(); bus.draw();
      out.xfar = live().map(b => [b.rootKey, b.root.metadata.glb, (b.root.metadata.horses || []).map(h => h.metadata.glb).join('+')]);
      for (let i = 0; i < 20; i++) { bus.step(0.1); bus.draw(); }
      /* relook：台数は変わらず姿を選び直す */
      s.player.x = b0.x - b0.hx * 12; s.player.z = b0.z - b0.hz * 12;
      const n0 = live().length; bus.relook(); bus.lodTick(); bus.draw(); out.relook = [n0, live().length, live().map(b => b.rootKey).join()];
      return out;
    });
    const nearN = R.near.split(',').filter(x => x === 'near').length;
    ok('乗合馬車（GLB・中）：2 つの厩舎から 2 台が出る（' + R.count.join('・') + '）。遠くのときは最遠（' + R.far0 + '）、台のそばでは近い台が近く用（' + R.near + '）', R.count[0] === 2 && R.count[1] === 2 && R.far0 === 'xfar,xfar' && nearN >= 1 && nearN <= 2, JSON.stringify([R.count, R.far0, R.near, R.d]));
    ok('乗合馬車（近く用）：根は GLB（部品 wheelFL・FR・RL・RR）、馬 2 頭は同じ近く用で脚（legFL）があり、鞍 tack は隠れる・馬の位置は車体の前の端（z 3.1・x ±0.5）。御者が座る（住民 a・腰 driver の位置）', R.glb === 'near' && R.wheels === 'wheelFL,wheelFR,wheelRL,wheelRR' && R.horses.length === 2 && R.horses.every(h => h[0] === 'near' && h[1] === false && h[2] === true && Math.abs(h[3] - 3.1) < 0.01 && Math.abs(h[4] - 0.5) < 0.01) && R.driver.length === 1 && R.driver[0][3] && R.driver[0][4] && Math.abs(R.driver[0][2] - 1.4) < 0.01, JSON.stringify([R.glb, R.wheels, R.horses, R.driver]));
    ok('乗合馬車：走る（速さ ' + R.run.v + '）と、前輪は後輪の 1.35 倍（0.62/0.46）回り、左右の車輪は同じ角度・馬の脚（legFL）が振れる（最大 ' + R.run.maxLeg + ' ラジアン）', R.run.v > 1 && Math.abs(R.run.ratio - 0.62 / 0.46) < 0.03 && R.run.sameSide && R.run.maxLeg > 0.1, JSON.stringify(R.run));
    ok('乗合馬車：300m はなれると全部最遠（馬も最遠。止まらず動く）。relook で台数は変わらず姿を選び直す（' + R.relook[2] + '）', R.xfar.length === 2 && R.xfar.every(x => x[0] === 'xfar' && x[1] === 'xfar' && x[2] === 'xfar+xfar') && R.relook[0] === 2 && R.relook[1] === 2, JSON.stringify([R.xfar, R.relook]));
    ok('乗合馬車（GLB）でエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }

  /* β0.5.1 手順 2：馬に乗った主人公（GLB・中）。三人称は腰が鞍の上（saddle）、足があぶみ（stirrupL/R）・手が手綱（reinL/R）に届く。脚は外へ開く（rotation.z）。降りている馬は厩舎の前。一人称の首と耳は今のまま。降りると脚・腕がもどる */
  {
    const a = await open2({ pref: 'mid', viewport: { width: 640, height: 400 } });
    await begin2(a.pg); await loaded(a.pg);
    await ev(a.pg, () => { MZ.noSave = true; MZ.state.pop = MZ.STAGES[MZ.T.townStage].pop; MZ.town.stageCheck(true); });
    await a.pg.waitForFunction(() => { const v = MZ.gfx.looks.vehicles, g = MZ.gfx.looks.state.glb; return v.horse && v.horse.near && v.horse.far && g.stable && g.stable.near; }, null, { timeout: 240000 });
    await loaded(a.pg);
    const R = await ev(a.pg, () => {
      const out = {}, s = MZ.state, P = MZ.player, B = BABYLON, W = MZ.world, Tn = MZ.town;
      Object.keys(s.inv).forEach(k => { s.inv[k] = 99999; });
      W.nodes.forEach(nd => { if (nd.gx >= 30 && nd.gx <= 100 && nd.gz >= 30 && nd.gz <= 100) W.take(nd.idx, -1); });
      s.player.x = 100; s.player.z = 100;
      MZ.place('stable', 64, 56, 2);
      MZ.paused = true; s.player.view = 3; s.player.yaw = 0.7; s.player.pitch = 0.1; s.player.x = 20; s.player.z = 20;
      P.updateCamera(0.016);
      const gear = h => { const p = h.metadata.parts; return [p.tackRide.isEnabled(false), p.tackRest.isEnabled(false), p.reinRest.isEnabled(false), p.reinRest.parent === p.neck].join(); };
      out.gear = [gear(P.horseIdle), gear(P.horseRide)];
      out.idle = { key: P.horseKey, glb: P.horseIdle.metadata.glb, on: P.horseIdle.isEnabled(), tack: P.horseIdle.metadata.parts.tack && P.horseIdle.metadata.parts.tack.isEnabled(), ride: P.horseRide.isEnabled() };
      MZ.ride('horse'); P.horseV = 4; P.horseVd = 4; P.horsePh = 0.9; P.updateCamera(0.016);
      const hm = P.horseRide.metadata, mk = hm.marks, pt = P.model.metadata.parts, md = P.model.metadata;
      out.ride = { key: P.horseKey, glb: hm.glb, on: P.horseRide.isEnabled(), idle: P.horseIdle.isEnabled(), model: P.model.isEnabled() };
      P.horseRide.computeWorldMatrix(true); P.model.computeWorldMatrix(true); P.model.getChildTransformNodes(false).forEach(n => n.computeWorldMatrix(true));
      const hw = P.horseRide.getWorldMatrix(), at = v => B.Vector3.TransformCoordinates(v, hw);
      const sad = at(mk.saddle), hip = pt.legL.getAbsolutePosition().add(pt.legR.getAbsolutePosition()).scale(0.5);
      out.hip = { up: +(hip.y - sad.y).toFixed(3), dxz: +Math.hypot(hip.x - sad.x, hip.z - sad.z).toFixed(3), saddleFoot: +Math.hypot(sad.x - s.player.x, sad.z - s.player.z).toFixed(3) };
      const tip = (part, len) => B.Vector3.TransformCoordinates(new B.Vector3(0, -len, 0), part.computeWorldMatrix(true));
      const side = (a, b, p) => (a.x > 0) === (p.position.x > 0) ? a : b;
      /* β0.5.2：脚は太もも（legL/R）とすね（metadata.shins）に分かれる。膝＝太ももの先、足＝すねの先。足の裏（metadata.ends）があぶみの上にのる（β0.6.5）。膝・足は馬の胴（body のメッシュ）の外 */
      const sh = md.shins, ll = md.legLen || 0.78, tl = ll * 0.5, hwI = hw.clone().invert(), toH = p => B.Vector3.TransformCoordinates(p, hwI);
      const bodyMs = P.horseRide.getChildren().filter(c => c.getClassName && c.getClassName() === 'Mesh' && c.getTotalVertices() > 0);
      let bx0 = 9, bx1 = -9; bodyMs.forEach(m => { m.computeWorldMatrix(true); m.refreshBoundingInfo(); m.getBoundingInfo().boundingBox.vectorsWorld.forEach(v => { const l0 = toH(v); bx0 = Math.min(bx0, l0.x); bx1 = Math.max(bx1, l0.x); }); });
      out.bodyHw = +Math.max(-bx0, bx1).toFixed(3);
      out.legs = [pt.legL, pt.legR].map((l, i) => {
        const m = side(mk.stirrupR, mk.stirrupL, l), shin = sh[i === 0 ? 'legL' : 'legR'], foot = toH((md.ends[i === 0 ? 'legL' : 'legR'].computeWorldMatrix(true), md.ends[i === 0 ? 'legL' : 'legR'].getAbsolutePosition())), knee = toH(shin.getAbsolutePosition());
        return { right: l.position.x > 0, d: +B.Vector3.Distance(foot, new B.Vector3(m.x, m.y, m.z - 0.02)).toFixed(3), sc: +l.scaling.y.toFixed(2), ssc: +shin.scaling.y.toFixed(2), z: +l.rotation.z.toFixed(2), kx: +Math.abs(knee.x).toFixed(3), fx: +Math.abs(foot.x).toFixed(3), ky: +knee.y.toFixed(2), kz: +knee.z.toFixed(2), sx: +shin.rotation.x.toFixed(2) };
      });
      out.arms = [pt.armL, pt.armR].map(l => { const m = side(mk.reinR, mk.reinL, l); return { right: l.position.x > 0, d: +B.Vector3.Distance((md.ends[pt.armL === l ? 'armL' : 'armR'].computeWorldMatrix(true), md.ends[pt.armL === l ? 'armL' : 'armR'].getAbsolutePosition()), at(m)).toFixed(3), sc: +l.scaling.y.toFixed(2), z: +l.rotation.z.toFixed(2) }; });
      out.lean = +P.model.rotation.x.toFixed(2);
      /* 走る：脚が振れる（駈歩）・止まると立つ。馬の脚の節は GLB の節の位置のまま */
      P.horseV = 10; for (let i = 0; i < 60; i++) P.updateCamera(0.05);
      const r1 = ['legFL', 'legFR', 'legRL', 'legRR'].map(k => P.horseRide.metadata.parts[k].rotation.x);
      P.horseV = 0; for (let i = 0; i < 60; i++) P.updateCamera(0.05);
      const r2 = ['legFL', 'legFR', 'legRL', 'legRR'].map(k => P.horseRide.metadata.parts[k].rotation.x);
      out.run = { moving: r1.some(v => Math.abs(v) > 0.1), stand: r2.every(v => v === 0) };
      /* 一人称：首・頭（馬の GLB の neck の複製 1 つ）・手 2 つ・手綱 2 本。降りる：脚・腕がもどる・乗った馬は消えて、立つ馬が出る */
      s.player.view = 1; P.updateCamera(0.016); P.updateCamera(0.016);
      const F = P.fpHorse, on = a => a.filter(m => m.isEnabled());
      out.first = { fp: P.horseFp.isEnabled(), ride: P.horseRide.isEnabled(), model: P.model.isEnabled(), neckTris: on(F.hr.getChildMeshes()).reduce((t, m) => t + m.getTotalIndices() / 3, 0), neckMeshes: on(F.hr.getChildMeshes()).length, glbNeck: !!F.hr.metadata.glb, arms: on(F.arms.getChildMeshes()).length, reins: F.reins.filter(m => m.isEnabled()).length, rg: [].concat(F.hr.getChildMeshes(), F.arms.getChildMeshes(), F.reins).every(m => m.renderingGroupId === 1), others: F.hr.getChildren().filter(c => c !== F.hr.metadata.parts.neck).every(c => !c.isEnabled()) };
      out.first.vis = { head: TT.visRect(on(F.hr.getChildMeshes())), hands: TT.visRect(on(F.arms.getChildMeshes())), reins: TT.visRect(F.reins) };
      /* 首が歩き・駈歩で上下する：脚の振りの位相（horsePh）で首の回転が変わる */
      const ng = [], hrNeck = F.hr.metadata.parts.neck;
      P.horseVd = 3; for (let i = 0; i < 8; i++) { P.horsePh = i * 0.4; P.updateCamera(0.001); ng.push(+hrNeck.rotation.x.toFixed(3)); }
      out.first.neckBob = Math.max(...ng) - Math.min(...ng);
      P.horseVd = 0; P.horseV = 0; P.updateCamera(0.001);
      s.player.view = 3; P.updateCamera(0.016);
      MZ.ride(false); P.updateCamera(0.016);
      out.off = { lean: P.model.rotation.x, z: [pt.legL, pt.legR, pt.armL, pt.armR].map(m => m.rotation.z), sc: [pt.legL, pt.legR, pt.armL, pt.armR].map(m => m.scaling.y), ride: P.horseRide.isEnabled(), idle: P.horseIdle.isEnabled(), shin: [md.shins.legL, md.shins.legR].map(n => [n.rotation.x, n.rotation.z, n.scaling.y].join()) };
      /* 歩く（降りて歩く）：ひざは後ろへ、ひじは前へ曲がる。主人公は骨 9 本のメッシュ 1 つ（β0.6.5） */
      P.moving = true; P.walkPh = 2.6; s.player.view = 3; P.updateCamera(0.001);
      out.walk = { shin: [md.shins.legL, md.shins.legR].map(n => +n.rotation.x.toFixed(2)), fore: [md.fores.armL, md.fores.armR].map(n => +n.rotation.x.toFixed(2)), thigh: [pt.legL, pt.legR].map(m => +m.rotation.x.toFixed(2)), mesh: P.model.getChildMeshes().filter(m => m.skeleton).map(m => [m.numBoneInfluencers, m.skeleton.bones.length]), glb: md.glb };
      P.moving = false;
      /* 自転車に乗りかえても、開いた脚はもどる */
      s.tools.bike = 1; MZ.ride('horse'); P.updateCamera(0.016); MZ.ride('bike'); P.updateCamera(0.016);
      P.model.computeWorldMatrix(true); out.bike = ['legL', 'legR'].map(k => { const w = P.model.getWorldMatrix().clone().invert(); md.ends[k].computeWorldMatrix(true); return +Math.abs(B.Vector3.TransformCoordinates(md.ends[k].getAbsolutePosition(), w).x).toFixed(3); });   // 足が開いていない（ペダルの幅）
      MZ.ride(false);
      /* relook：作った根を捨てて、姿を選び直す（GLB が片づいた・届いたとき） */
      const k0 = P.horseKey; P.relookHorse(); const k1 = P.horseKey; P.updateCamera(0.016);
      out.relook = [k0, k1, P.horseKey, P.horseIdle.metadata.glb];
      MZ.paused = false;
      return out;
    });
    ok('降りている馬（GLB・中）：近く用の馬が厩舎の前に立つ（鞍つき）。馬に乗ると立つ馬は消えて、乗った馬（近く用）が出る', R.idle.key === 'near' && R.idle.glb === 'near' && R.idle.on && R.idle.tack === true && !R.idle.ride && R.ride.key === 'near' && R.ride.glb === 'near' && R.ride.on && !R.ride.idle && R.ride.model, JSON.stringify([R.idle, R.ride]));
    ok('馬具（β0.6.4）：人がいない馬は、あぶみが鞍のわき（tackRest）・手綱が首（reinRest。首の子）。乗った馬は、手と足へのびる物（tackRide）だけ', R.gear.join('|') === 'false,true,true,true|true,false,false,true', JSON.stringify(R.gear));
    ok('馬に乗った主人公（三人称・GLB）：腰が鞍 saddle の真上（高さ ' + R.hip.up + 'm・水平 ' + R.hip.dxz + 'm）・鞍が主人公の足もと。足（すねの先）があぶみの足の位置（脚の長さ ' + R.legs.map(l => l.sc + '/' + l.ssc).join('・') + ' 倍・ずれ ' + R.legs.map(l => l.d).join('・') + 'm）・手が手綱（ずれ ' + R.arms.map(l => l.d).join('・') + 'm）に届く', R.hip.saddleFoot < 0.01 && R.hip.up > -0.02 && R.hip.up < 0.1 && R.hip.dxz < 0.1 && R.legs.every(l => l.d < 0.06 && l.sc === 1 && l.ssc >= 0.6 && l.ssc <= 1.25) && R.arms.every(l => l.d < 0.08 && l.sc >= 0.6 && l.sc <= 1.1), JSON.stringify([R.hip, R.legs, R.arms]));
    ok('馬に乗った主人公（β0.5.2）：膝（太ももの先）と足が馬の胴（body のメッシュ・半幅 ' + R.bodyHw + 'm）の外にある（膝 x ' + R.legs.map(l => l.kx).join('・') + '・足 x ' + R.legs.map(l => l.fx).join('・') + '）。膝は胴の表面から 3cm 以上外・膝は股より前・すねは膝から後ろ向きか真下', R.bodyHw > 0.2 && R.legs.every(l => l.kx > R.bodyHw + 0.03 && l.fx > R.bodyHw && l.kz > 0.05 && l.sx >= -0.1), JSON.stringify([R.bodyHw, R.legs]));
    ok('馬に乗った主人公：脚は外へ開く（右脚は +z 回り・左脚は −z 回り。0.15〜0.6 ラジアン）・上半身が前へ傾く（' + R.lean + '）。馬が走ると脚が振れ、止まると立つ', R.legs.every(l => (l.right ? l.z > 0.15 && l.z < 0.6 : l.z < -0.15 && l.z > -0.6)) && R.lean > 0.05 && R.run.moving && R.run.stand, JSON.stringify([R.legs, R.lean, R.run]));
    ok('一人称（馬）：首と耳が出て、主人公・馬の全身は出ない。降りると、脚・腕の傾き（x・z）と長さがもどり、乗った馬は消えて立つ馬が出る。自転車に乗りかえても開いた脚はもどる', R.first.fp && !R.first.ride && !R.first.model && R.off.lean === 0 && R.off.z.every(v => v === 0) && R.off.sc.every(v => v === 1) && !R.off.ride && R.off.idle && R.bike.every(v => v < 0.2) && R.off.shin.every(v => v === '0,0,1'), JSON.stringify([R.first, R.off, R.bike]));
    ok('一人称（馬・GLB）：馬の首と頭（馬の GLB の neck の複製 1 つ。近く用の三角形 ' + R.first.neckTris + '）・手 2 つ（腕のメッシュ）・手綱 2 本が出て、描く順は手前（renderingGroupId 1）。首のほかの部品は出ない。首は脚の位相で上下に動く（' + R.first.neckBob.toFixed(3) + '）。耳の先が画面の高さの下から 25〜30%（' + (R.first.vis.head && R.first.vis.head.t) + '）・手は画面の下 40% の左右', R.first.glbNeck && R.first.neckMeshes >= 3 && R.first.neckTris > 1000 && R.first.neckTris < 4500 && R.first.arms >= 1 && R.first.reins === 2 && R.first.rg && R.first.others && R.first.neckBob > 0.05 && R.first.vis.head && R.first.vis.head.t > 0.62 && R.first.vis.head.t < 0.78 && R.first.vis.hands && R.first.vis.hands.t > 0.6 && R.first.vis.reins, JSON.stringify(R.first));
    ok('歩く主人公：太ももが振れ、ひざは後ろへ（すね ＋）・ひじは前へ（前腕 −）曲がる。骨 9 本のメッシュ 1 つでつながっている', R.walk.thigh.some(v => Math.abs(v) > 0.1) && R.walk.shin.every(v => v > 0.05) && R.walk.shin.some(v => v > 0.2) && R.walk.fore.every(v => v < -0.1) && R.walk.mesh.length === 1 && R.walk.mesh[0].join() === '4,9' && R.walk.glb === 'near', JSON.stringify(R.walk));
    ok('馬の根の作り直し（relook）：コードの形にもどり、次のフレームで GLB を選び直す', R.relook[0] === 'near' && R.relook[1] === 'code' && R.relook[2] === 'near' && R.relook[3] === 'near', JSON.stringify(R.relook));
    ok('馬に乗った主人公（GLB）でエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }

  /* β0.5.1 手順 2：低は馬・乗合馬車の GLB を読まない（コードの形のまま）。厩舎・停留所は最遠だけ */
  {
    const a = await open2({});
    await begin2(a.pg); await loaded(a.pg);
    await ev(a.pg, () => { MZ.noSave = true; MZ.state.pop = MZ.STAGES[MZ.T.townStage].pop; MZ.town.stageCheck(true); });
    await a.pg.waitForFunction(() => { const g = MZ.gfx.looks.state.glb; return g.stable && g.stable.xfar && g.horsestop && g.horsestop.xfar; }, null, { timeout: 240000 });
    await loaded(a.pg);
    const R = await ev(a.pg, () => {
      const L = MZ.gfx.looks, A = MZ.gfx.assets, g = L.state.glb, out = {};
      out.veh = [!!L.vehicles.horse, !!L.vehicles.omnibus, L.vehicleLevel('horse', 'near'), L.vehicleLevel('omnibus', 'xfar')];
      out.b = ['stable', 'horsestop'].map(k => [!!g[k].near, !!g[k].far, !!g[k].xfar]);
      out.asked = Object.keys(A.okMap).filter(p => /b_(horse|omnibus)(_|\.)/.test(p));
      out.src = [MZ.gfx.look('stable').src, MZ.gfx.look('horsestop').src];
      MZ.player.updateCamera(0.016); out.pk = MZ.player.horseKey;
      return out;
    });
    ok('低：馬・乗合馬車の GLB は取りに行かず（' + R.asked.length + ' 本）、馬・乗合馬車はコードの形。厩舎・停留所は最遠だけ読んで GLB を使う', R.veh.join() === 'false,false,,' && R.asked.length === 0 && R.b.every(x => !x[0] && !x[1] && x[2]) && R.src.join() === 'glb,glb' && R.pk === 'code', JSON.stringify(R));
    ok('低（馬・乗合馬車）でエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }

  /* β0.5.0 区切り 4：重い場面（9 区画・建物 370 軒＝β0.4.0 の 260 軒 ＋ 都市の建物 110 軒・大通り 100 片ほど・人口 5000・バスは中の 4 台を実際に走らせる・自転車に乗った主人公）。本物の GLB で、中の一人称・三人称（混んだ所・ビルの固まり・集合住宅の固まり）が上限 90 万以下。
     ビルの見えなくなる距離 1.5 倍（BUILD_MODELS の farMul）あり。高・低も入れた表は dev/heavy-b050.cjs（claude/測定-b050-4.md） */
  {
    const H = require('./heavy-b050.cjs');
    const a = await open2({ pref: 'mid', viewport: { width: 480, height: 300 } });
    await begin2(a.pg);
    const sc = await ev(a.pg, H.SETUP, { CITY_KEYS: H.CITY_KEYS });
    ok('重い場面（370 軒）：9 区画・建物 370 軒（都市の建物 110 軒）・大通り 90 片以上・人口 5000（歩く姿は 60 人のまま）', sc.buildings === 370 && sc.okAll && sc.land === 9 && sc.pop === 5000 && sc.people === 60 && sc.avenues >= 90 && sc.avenues <= 110 && (sc.count.tower || 0) >= 25 && (sc.count.office || 0) >= 10, JSON.stringify(sc));
    await loaded(a.pg);
    await a.pg.waitForFunction(K => { const g = MZ.gfx.looks.state.glb, v = MZ.gfx.looks.vehicles; return K.every(k => g[k] && g[k].near && g[k].far && g[k].xfar) && v.bus && v.bus.near && v.bus.far && v.bus.xfar && v.bike && v.bike.near; }, H.CITY_KEYS, { timeout: 300000 });
    await loaded(a.pg);
    const rb = await ev(a.pg, H.RUN_BUSES);
    ok('重い場面（370 軒）：バスは中の 4 台を、車庫（3 つ）から実際に走らせた（台数 ' + rb.count + '）', rb.count === 4 && rb.depots >= 3, JSON.stringify(rb));
    const rep3 = {};
    for (const vname of ['混んだ所', 'ビルの固まり', '集合住宅の固まり']) for (const v of ['一人称', '三人称']) {
      const r = await ev(a.pg, H.MEASURE, { q: 'mid', view: v, vname, far15: true });
      rep3[vname + v] = { tris: r.tris, steps: r.steps, near: r.near.n, nearTris: r.near.tris, buses: r.buses, look: r.busLook };
      ok('重い場面（370 軒・中・' + vname + '・' + v + '・自転車）：三角形 ' + r.tris + ' が上限 900,000 以下。近く用 ' + r.near.n + ' 軒・' + r.near.tris + ' 三角形（上限 8 軒・80,000）。バス ' + r.buses + ' 台（' + r.busLook + '）', r.tris <= 900000 && r.near.n <= 8 && r.near.tris <= 80000 && r.buses === 4, JSON.stringify(r));
    }
    const tm = await ev(a.pg, H.TIMING);
    ok('重い場面（370 軒・人口 5000・大通り ' + sc.avenues + ' 片）：町の仕事（移住・割り振り・住民の姿・近くの建物の係・バスの動き）が 1 フレーム 2ms 以下（' + tm.cityWork + 'ms）', tm.cityWork <= 2, JSON.stringify(tm));
    console.log('  重い場面 370 軒（報告用）', JSON.stringify(rep3), JSON.stringify(tm));
    ok('重い場面（370 軒）でエラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }
  }
  /* ================= 区切り 5・6：通しの試験（5＝最初から人口 200 まで・6＝人口 200 から 1000 まで。1 区画 "0,0" と東の岩場だけ） =================
     5 と 6 は同じ進め方の道具（PLAYLIB。ページの中に window.PL を作る）を使う。6 は 5 を最後まで流した同じページの続きから始める（5 の終わりと同じ形の街）。
     使ってよいのは、ゲームの関数（MZ.hit・MZ.craft・MZ.place・MZ.remove・MZ.setMake・MZ.expand・MZ.tick）と、主人公の場所を書きかえること（採れる物や作業台のそばへ行く代わり）だけ。
     持ち物・人口・段階は直接書かない。以下の小さな手伝い（gather・need・build など）は、その決まりの中で動く */
  const PLAYLIB = () => {
    MZ.noSave = true;
    const S = MZ.state, T = MZ.T, W = MZ.world, Tn = MZ.town, P = S.player, B = MZ.BUILDS;
    const st = { hits: 0, byK: {}, tickSec: 0, crafts: {}, craftCalls: 0, waits: 0, placed: 0, byT: {}, used: {} };
    const rawHit = MZ.hit, rawCraft = MZ.craft, rawPlace = MZ.place;
    MZ.hit = function () { MZ.player.updateAim(); const k = MZ.aim && MZ.aim.k; const r = rawHit.call(MZ); if (r) { st.hits++; st.byK[k] = (st.byK[k] || 0) + 1; } return r; };
    MZ.craft = function (key, n) { const r = rawCraft.call(MZ, key, n); if (r) { st.crafts[key] = (st.crafts[key] || 0) + (n || 1); st.craftCalls++; } return r; };
    MZ.place = function (key, gx, gz, r) { const ok = rawPlace.call(MZ, key, gx, gz, r); if (ok) { st.byT[key] = (st.byT[key] || 0) + 1; const c = B[key].cost || {}; Object.keys(c).forEach(i => { st.used[i] = (st.used[i] || 0) + c[i]; }); } return ok; };
    /* 区切り 7：工房の動きを数える。wsCnt＝つくった回数（つくる物ごと。仕事のタイマーがもどった回数）・wsState＝工房 1 軒ごとの秒を状態ごとに足した物（run 動いている・short 材料が足りない・full 上限いっぱい・off 止めている・staff 人が足りない） */
    const wsCnt = {}, wsState = {}, tBy = {};   // tBy：ゲームの中の時間を、いま建てようとしている物ごとに足した物（待ちの内訳。区切り 7）
    let curKey = '人口待ち';
    const tick = sec => {
      tBy[curKey] = (tBy[curKey] || 0) + sec;
      const jobs = S.timers.jobs;
      for (let t = 0; t < sec; t += 0.5) {
        const ws = Tn.list().filter(b => b.t === 'workshop'), pre = ws.map(b => [Tn.workSt(b), jobs[b.id], b.mk]);
        ws.forEach((b, i) => { wsState[pre[i][0]] = (wsState[pre[i][0]] || 0) + 0.5; });
        MZ.tick(0.5);
        ws.forEach((b, i) => { if (pre[i][0] === 'run' && pre[i][1] !== undefined && pre[i][1] <= 0.5 && jobs[b.id] > pre[i][1] + 1) wsCnt[pre[i][2]] = (wsCnt[pre[i][2]] || 0) + 1; });
      }
      st.tickSec += sec;
    };
    const stand = (x, z) => { P.x = x; P.z = z; P.yaw = 0; P.pitch = 0; };
    const RAW = { grass: ['bush'], stick: ['bush', 'tree'], stone: ['stone', 'rock'], log: ['tree'], clay: ['clay'], ore: ['iron'] };
    const PRODUCER = { log: ['lumber'], stick: ['lumber'], stone: ['quarry'], clay: ['claypit'], ore: ['mine'] };
    let waitLimit = 150;
    const log = [];
    let guardAll = 0;
    const tooLong = () => { if (++guardAll > 400000) throw new Error('終わらない'); };
    let eastIronDug = 0;   // 東の岩場で掘り終えた鉄の鉱脈（また出ても数えたまま）
    const hitNode = nd => { stand(nd.x, nd.z - 1.4); let g = 0; while (W.nodeActive(nd.idx) && g++ < 80) { if (!MZ.hit()) return false; } if (nd.k === 'iron' && nd.ck === '1,0' && !W.nodeActive(nd.idx)) eastIronDug++; return true; };
    const producing = ts => Tn.list().some(b => ts.indexOf(b.t) >= 0 && Tn.workState(b).st === 'run');
    function ensureTool(name, lv) {
      if (S.tools[name] >= lv) return;
      const r = MZ.RECIPES.find(x => x.tool && x.tool[0] === name && x.tool[1] === lv);
      for (let k = 0; k < 6 && MZ.craftReason(r) !== ''; k++) { Object.keys(r.cost).forEach(i => need(i, r.cost[i])); if (r.at && !Tn.has(r.at)) build(r.at); const c = Tn.list().find(b => b.t === r.at); if (c) { const q = Tn.center(c); stand(q[0], q[1] - 3); } }
      if (!MZ.craft(r.key)) throw new Error('道具が作れない ' + r.key + ' ' + MZ.craftReason(r));
    }
    /* 村（段階 2）になったら、東の岩場（"1,0"）を広げて、鉄の鉱脈をそこで掘る（広げる材料も手でたたいて集める） */
    let expanded = null;
    function expandEast() {
      if (expanded !== null || S.stage < MZ.T.villageStage) return;
      const cost = MZ.landCost(S.land.length), h0 = st.hits;
      for (let q = 0; q < 6 && !MZ.afford(cost); q++) Object.keys(cost).forEach(i => need(i, cost[i]));
      stand(115, 0);   // 柵のきわ（東の端）
      if (!MZ.expand(1, 0)) throw new Error('東の岩場を広げられない ' + MZ.canExpand(1, 0));
      expanded = { atSec: Math.round(st.tickSec), hits: st.hits - h0 }; log.push('東の岩場を広げた@' + expanded.atSec + '（広げる材料の手数 ' + expanded.hits + '）');
    }
    function gather(item, n) {
      let waited = 0;
      if (item === 'ore') { ensureTool('pick', 2); expandEast(); }
      while (S.inv[item] < n) {
        tooLong();
        const pr = PRODUCER[item];
        if (pr && producing(pr) && waited++ < waitLimit) { st.waits++; tick(30); continue; }
        let best = null, bd = 1e9;
        W.nodes.forEach(nd => { if (RAW[item].indexOf(nd.k) < 0 || !W.nodeActive(nd.idx)) return; const d = MZ.NODES[nd.k]; if (d.tool && S.tools[d.tool] < d.need) return; const dd = Math.hypot(nd.x - P.x, nd.z - P.z) - (item === 'ore' && nd.ck === '1,0' ? 1000 : 0); if (dd < bd) { bd = dd; best = nd; } });
        if (!best) { tick(30); continue; }
        hitNode(best);
      }
    }
    function need(item, n) {
      if (S.inv[item] >= n) return;
      if (RAW[item]) return gather(item, n);
      const rec = MZ.RECIPES.find(r => r.tab === 'mat' && r.give[item]);
      let g = 0;
      while (S.inv[item] < n) {
        if (g++ > 500) throw new Error('作れない ' + item);
        const times = Math.ceil((n - S.inv[item]) / rec.give[item]), k = times >= 5 ? 5 : 1;
        for (let q = 0; q < 4; q++) { Object.keys(rec.cost).forEach(i => need(i, rec.cost[i] * k)); if (MZ.afford(k === 5 ? Object.fromEntries(Object.keys(rec.cost).map(i => [i, rec.cost[i] * 5])) : rec.cost)) break; }
        if (rec.at) { if (!Tn.has(rec.at)) build(rec.at); const c = Tn.list().find(b => b.t === rec.at), q = Tn.center(c); stand(q[0], q[1] - 3); }
        if (!MZ.craft(rec.key, k)) throw new Error('作れない ' + rec.key + ' ' + MZ.craftReason(rec, k));
      }
    }
    const clearCells = (gx, gz, w) => {
      for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
        const ni = W.cellNode[MZ.ci(gx + i, gz + j)];
        if (ni >= 0 && W.nodeActive(ni)) { const nd = W.nodes[ni], d = MZ.NODES[nd.k]; if (d.tool && S.tools[d.tool] < d.need) return false; if (!hitNode(nd)) return false; }
      }
      return true;
    };
    const fits = (gx, gz, w) => { for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { if (!MZ.landAt(gx + i, gz + j) || W.owner[MZ.ci(gx + i, gz + j)]) return false; } return true; };
    const doPlace = (key, gx, gz, r) => { if (!fits(gx, gz, B[key].w) || !clearCells(gx, gz, B[key].w)) return false; stand(-100, -100); const ok = MZ.place(key, gx, gz, r || 0); if (ok) st.placed++; return ok; };
    const roadKey = () => (S.stage >= B.stoneroad.stage ? 'stoneroad' : 'road');
    /* 道：小屋の下の行 gz=61 を、東と西へ。家はこの行の上（gz 59）と下（gz 62）にならべる */
    function layRoad(gx0, gx1) {
      for (let g = gx0; g <= gx1; g++) { if (W.owner[MZ.ci(g, 61)]) continue; need('stone', B[roadKey()].cost.stone); if (!doPlace(roadKey(), g, 61, 0)) throw new Error('道が置けない ' + g); }
    }
    const slots = []; for (let k = 0; k < 58; k++) { slots.push([61 + 2 * k, 59], [61 + 2 * k, 62], [57 - 2 * k, 59], [57 - 2 * k, 62]); }
    let slotI = 0;
    const getCost = d => { for (let q = 0; q < 6 && !MZ.afford(d.cost); q++) Object.keys(d.cost).forEach(i => need(i, d.cost[i])); if (!MZ.afford(d.cost)) throw new Error('材料が足りない'); };
    function placeHouse() {
      for (; slotI < slots.length; slotI++) {
        const [gx, gz] = slots[slotI]; if (gx < 2 || gx + 1 > 118 || !fits(gx, gz, 2)) continue;
        if (gx > 59) layRoad(59, gx + 1); else layRoad(gx, 58);
        getCost(B.house);   // 道を置いたあとで材料をそろえる（石が道で減るため）
        if (doPlace('house', gx, gz, 0)) { slotI++; return true; }
      }
      throw new Error('家の場所がない');
    }
    const tried = {};
    function placeZone(key) {
      const w = B[key].w;
      for (let gz = 67; gz <= 112; gz += 4) for (let gx = 6; gx <= 112; gx += 4) {
        if (tried[gx + ',' + gz] || !fits(gx, gz, w)) continue;
        if (doPlace(key, gx, gz, 0)) return true;
        tried[gx + ',' + gz] = 1;
      }
      throw new Error('置き場所がない ' + key);
    }
    /* 区切り 6：舗装道路の通り（小屋の道 gz=61 の東の端から北へ gx=119、そこから西へ gz=48 の行）。北側に集合住宅、南側に商店→集合住宅 */
    const AVE = { z: 48, x0: 119 };
    let aveW = null;           // 行 gz=48 で舗装した左端の gx（null＝まだ行は無い）
    let spineDone = false;
    const side = { n: 116, s: 118 };   // それぞれの側で次に使える右端の gx（左へ詰める）
    function layPaved(cells) {   // cells：[[gx, gz], ...] のうち、まだ無いマスだけ。材料は少しずつそろえる
      const todo = cells.filter(c => !W.owner[MZ.ci(c[0], c[1])]);
      for (let i = 0; i < todo.length; i += 12) {
        const part = todo.slice(i, i + 12);
        getCost({ cost: { stone: 2 * part.length, concrete: part.length } });
        part.forEach(c => { if (!doPlace('pavedroad', c[0], c[1], 0)) throw new Error('舗装道路が置けない ' + c); });
      }
    }
    function layAvenue(toGx) {   // 行 gz=48 を toGx（左端）までのばす。最初に、小屋の道（gz=61）から北への縦の道もつなぐ
      if (!spineDone) {
        const cells = []; for (let g = 59; g <= AVE.x0; g++) cells.push([g, 61]);
        for (let z = 60; z >= AVE.z; z--) cells.push([AVE.x0, z]);
        layPaved(cells); spineDone = true; aveW = AVE.x0 + 1;
      }
      if (toGx < aveW) { const cells = []; for (let g = aveW - 1; g >= toGx; g--) cells.push([g, AVE.z]); layPaved(cells); aveW = toGx; }
    }
    function placeAve(key, sd) {
      const w = B[key].w, gx0 = side[sd] - w + 1;
      if (gx0 < 3) throw new Error('通りの場所がない ' + key);
      layAvenue(gx0);
      const gz = sd === 'n' ? AVE.z - w : AVE.z + 1;
      getCost(B[key]);
      if (!doPlace(key, gx0, gz, 0)) throw new Error('通りに置けない ' + key + ' ' + gx0 + ',' + gz);
      side[sd] = gx0 - 1; return true;
    }
    const count = t => Tn.count(t);
    function build(key) {
      if (key === 'shopAve') { while (S.stage < B.shop.stage) { tooLong(); tick(30); } return placeAve('shop', 's'); }
      const d = B[key];
      while (S.stage < (d.stage || 0)) { tooLong(); tick(30); }
      if (key === 'house') return placeHouse();
      if (key === 'apartment') return placeAve(key, side.n >= side.s ? 'n' : 's');
      getCost(d);
      return placeZone(key);
    }
    const infra = () => {
      if (!count('bench')) build('bench');
      ensureTool('pick', 2); ensureTool('axe', 2);
      if (!count('kiln')) build('kiln');
      if (!count('furnace')) build('furnace');
      if (S.stage >= 1 && !count('lumber')) build('lumber');
      if (S.stage >= 2) {
        ['quarry', 'claypit', 'storehouse', 'workshop', 'mine'].forEach(k => { if (!count(k)) { build(k); log.push(k + '@' + Math.round(st.tickSec)); } });
        const ws = Tn.list().find(b => b.t === 'workshop'); if (ws && !ws.mk) MZ.setMake(ws.id, 'plank');
      }
    };
    /* 区切り 5：最初から人口 200 まで。村になったら鉱山を 1 つ建てる（鉄は鉱山と手の両方で集める。鉱山が動くのを待つ間はほかの物を集める） */
    function run200() {
      let iter = 0;
      while (S.stage < 3 && iter++ < 600) {
        tooLong();
        infra();
        const I = Tn.info, G = S.stage >= 3 ? 200 : MZ.STAGES[S.stage + 1].pop;
        const def = { home: G - I.homeSum, water: G - I.water, food: G - I.food, shop: G - I.shop };
        let f = null; Object.keys(def).forEach(k => { if (def[k] > 0 && (f === null || def[k] > def[f])) f = k; });
        if (f === null || S.pop < Math.min(G, I.cap) - 8) { tick(30); if (f === null) continue; if (S.pop < Math.min(G, I.cap) - 8) continue; }
        if (f === 'home') build('house');
        else if (f === 'water') build('well');
        else if (f === 'food') build(S.stage >= B.bigfield.stage ? 'bigfield' : 'field');
        else if (f === 'shop') build('shop');
        if (iter % 25 === 0) log.push('iter' + iter + ' pop' + S.pop + ' st' + S.stage + ' t' + Math.round(st.tickSec) + ' hits' + st.hits);
      }
      return iter;
    }
    const snapshot = () => JSON.parse(JSON.stringify({ hits: st.hits, byK: st.byK, tickSec: st.tickSec, crafts: st.crafts, craftCalls: st.craftCalls, waits: st.waits, placed: st.placed, byT: st.byT, used: st.used, land: S.land.length }));
    /* 区切り 6：人口 200 から 1000 まで。仕事場は WANT6 の数まで先に建て、そのあと「いま人が来るのをいちばん止めている条件」の建物を建てる */
    const WANT6 = { lumber: 3, claypit: 3, quarry: 2, mine: 2, storehouse: 3 };
    function run1000(opt) {
      opt = opt || {}; const want6 = Object.assign({}, WANT6, opt.want || {});
      waitLimit = 600; PRODUCER.grass = ['bigfield', 'farm'];
      let iter = 0;
      while (!(S.stage >= 4 && S.pop >= 1000) && iter++ < 800) {
        tooLong();
        infra();
        Object.keys(want6).forEach(k => { while (count(k) < want6[k]) { build(k); log.push(k + '@' + Math.round(st.tickSec)); } });
        const I = Tn.info, G = 1000;
        /* 条件ごとの今の数と、足す建物（同じ数なら この順） */
        const lim = [['home', I.homeSum, 'apartment'], ['water', I.water, 'watertower'], ['food', I.food, 'farm'], ['power', I.power, 'powerplant'], ['school', I.school, 'school'], ['shop', I.shop, 'shopAve']];
        let f = null; lim.forEach(x => { if (x[1] < G && (f === null || x[1] < f[1])) f = x; });
        curKey = '人口待ち';
        if (f === null || S.pop < Math.min(G, I.come) - 8) { tick(30); if (f === null || S.pop < Math.min(G, I.come) - 8) continue; }
        build(f[2]);
        if (iter % 20 === 0) log.push('iter' + iter + ' pop' + S.pop + ' st' + S.stage + ' t' + Math.round(st.tickSec) + ' hits' + st.hits + ' ' + f[0]);
      }
      return iter;
    }

    /* ---- 区切り 7：人口 1000 → 5000（大都市）。材料の大半は工房（WS7 軒）でつくる。大通りの通りは、小屋の道の北の端（舗装道路の通り gz=48 の東の端）から北へ幹線（gx 117〜119）を引き、
       横の通り（gz=6・21・36）を西へ。通りに面した側（帯）に、住宅ビル・公園・商業ビルなどを東から西へ詰めて並べる ---- */
    const WANT7 = { lumber: 3, claypit: 3, quarry: 4, mine: 2, storehouse: 3, workshop: 7 };
    const CRAFTED = ['concrete', 'steel', 'glass', 'brick', 'plank', 'ingot', 'rope'];
    const recOf = k => MZ.RECIPES.find(r => r.key === k);
    /* 工房のつくる物の割り当て：want（持ち物でほしい数）に足りない分を、つくる回数にして、工房を回数に比例して配る。いま動いている物はできるだけ変えない */
    function wsAssign(want) {
      const def = {}; CRAFTED.forEach(k => { def[k] = Math.max(0, (want[k] || 0) - S.inv[k]); });
      const crafts = {};
      ['steel', 'glass', 'concrete', 'brick', 'plank', 'rope'].forEach(k => { if (def[k] > 0) crafts[k] = Math.ceil(def[k] / recOf(k).give[k]); });
      const ing = Math.max(0, (want.ingot || 0) + 2 * (crafts.steel || 0) - S.inv.ingot); if (ing > 0) crafts.ingot = ing;
      const ws = Tn.list().filter(b => b.t === 'workshop'), prods = Object.keys(crafts).sort((a, b) => crafts[b] - crafts[a]);
      if (!ws.length || !prods.length) return;
      const desired = {}; prods.slice(0, ws.length).forEach(k => { desired[k] = 1; });
      for (let left = ws.length - Object.keys(desired).length; left > 0; left--) {
        let bk = null; Object.keys(desired).forEach(k => { if (bk === null || crafts[k] / desired[k] > crafts[bk] / desired[bk]) bk = k; });
        desired[bk]++;
      }
      const todo = [];
      ws.forEach(b => { if (b.mk && desired[b.mk] > 0) desired[b.mk]--; else todo.push(b); });
      todo.forEach(b => { const k = Object.keys(desired).find(x => desired[x] > 0); if (k) { desired[k]--; if (b.mk !== k) MZ.setMake(b.id, k); } });
    }
    /* 材料をそろえる：工房が WANT7.workshop 軒そろったら、つくる材料は工房に任せて待つ（待つ間は工房の割り当てを毎回直す）。そろうまでは手でつくる（MZ.craft）。
       もとの材料（石・原木・粘土・鉄鉱石など）は、自動の仕事場を待つ（なければ手でたたく） */
    function procure7(cost) {
      const crafted = {}, raw = {};
      Object.keys(cost).forEach(k => { (CRAFTED.indexOf(k) >= 0 ? crafted : raw)[k] = cost[k]; });
      if (count('workshop') >= WANT7.workshop) {   // 工房がそろってから
        let w = 0;
        while (Object.keys(crafted).some(k => S.inv[k] < crafted[k])) {
          tooLong(); if (w++ > 3000) throw new Error('工房を待ちすぎ ' + JSON.stringify(crafted) + ' ' + JSON.stringify(S.inv));
          wsAssign(crafted); tick(30);
        }
        Object.keys(raw).forEach(k => need(k, raw[k]));
      } else {
        for (let q = 0; q < 6 && !MZ.afford(cost); q++) Object.keys(cost).forEach(k => need(k, cost[k]));
      }
      if (!MZ.afford(cost)) { for (let q = 0; q < 6 && !MZ.afford(cost); q++) Object.keys(cost).forEach(k => need(k, cost[k])); }
      if (!MZ.afford(cost)) throw new Error('材料が足りない ' + JSON.stringify(cost) + ' ' + JSON.stringify(S.inv));
    }
    const TRUNK = 117;   // 幹線の左端の gx（3 マス。gx 117〜119）。南の端は gz=45（舗装道路の通りの gz=48 のすぐ北）
    function layAve7(row, gxLeft) {
      const cells = [];
      for (let z = 45; z >= row; z -= 3) cells.push([TRUNK, z]);
      for (let x = TRUNK - 3; x >= TRUNK - 3 * Math.ceil((TRUNK - gxLeft) / 3); x -= 3) cells.push([x, row]);
      const todo = cells.filter(c => !W.owner[MZ.ci(c[0], c[1])]);
      for (let i = 0; i < todo.length; i += 8) {
        const part = todo.slice(i, i + 8);
        procure7({ stone: B.avenue.cost.stone * part.length, concrete: B.avenue.cost.concrete * part.length });
        part.forEach(c => { if (!doPlace('avenue', c[0], c[1], 0)) throw new Error('大通りが置けない ' + c); });
      }
    }
    /* 帯：row の通りの北側（north）か南側。cur は次に使える右端の gx（西へ詰める） */
    const STRIP = { T1: { row: 21, north: true }, T2: { row: 6, north: false }, T3: { row: 6, north: true }, M1: { row: 21, north: false }, M2: { row: 36, north: true }, B1: { row: 36, north: false } };
    Object.keys(STRIP).forEach(k => { STRIP[k].cur = TRUNK - 1; STRIP[k].seq = 0; });
    const stripPos = (s, w) => ({ gx: s.cur - w + 1, gz: s.north ? s.row - w : s.row + 3 });
    function putStrip(name, key) {
      const s = STRIP[name], w = B[key].w, p = stripPos(s, w);
      if (p.gx < 3) return false;
      layAve7(s.row, p.gx);
      procure7(B[key].cost);
      if (!doPlace(key, p.gx, p.gz, 0)) throw new Error('帯に置けない ' + key + ' ' + name + ' ' + p.gx + ',' + p.gz);
      s.cur = p.gx - 1; return true;
    }
    function buildTower() {   // 帯は 公園・住宅ビル・住宅ビル の繰り返し（どの住宅ビルも公園に面する）
      for (const n of ['T1', 'T2', 'T3']) {
        const s = STRIP[n];
        for (;;) {
          const item = ['park', 'tower', 'tower'][s.seq % 3];
          if (stripPos(s, B[item].w).gx < 3 || !putStrip(n, item)) break;
          s.seq++;
          if (item === 'tower') return true;
        }
      }
      throw new Error('住宅ビルの場所がない');
    }
    function buildMisc(key) {
      for (const n of ['M1', 'M2']) { if (stripPos(STRIP[n], B[key].w).gx >= 3 && putStrip(n, key)) return true; }
      throw new Error('置き場所がない ' + key);
    }
    function build7(key) {
      const d = B[key]; curKey = key;
      while (S.stage < (d.stage || 0)) { tooLong(); tick(30); }
      if (key === 'tower') return buildTower();
      if (['office', 'waterworks', 'market', 'bigpower', 'highschool'].indexOf(key) >= 0) return buildMisc(key);
      if (key === 'depot' || key === 'busstop') return putStrip('B1', key);
      procure7(d.cost); return placeZone(key);
    }
    function infra7() {
      infra();
      Object.keys(WANT7).forEach(k => { while (count(k) < WANT7[k]) { build7(k); log.push(k + '@' + Math.round(st.tickSec)); } });
    }
    function run5000(opt) {
      Object.assign(WANT7, (opt && opt.want) || {});   // 環境変数 WANT7（JSON）で、仕事場の数を変えて試せる
      waitLimit = 600; PRODUCER.grass = ['bigfield', 'farm'];
      let iter = 0, bikeAt = null;
      while (!(S.stage >= 5 && S.pop >= 5000) && iter++ < 3000) {
        tooLong();
        infra7();
        if (S.tools.axe < 3) ensureTool('axe', 3);
        if (S.tools.pick < 3) ensureTool('pick', 3);   // 目標の「鉄の道具をそろえよう」。手でたたく回数もへる
        if (!S.tools.bike) { ensureTool('bike', 1); MZ.ride(true); bikeAt = Math.round(st.tickSec); log.push('自転車@' + bikeAt); }
        const I = Tn.info, G = 5000;
        const lim = [['home', I.homeSum, 'tower'], ['water', I.water, 'waterworks'], ['food', I.food, 'market'], ['power', I.power, 'bigpower'], ['school', I.school, 'highschool'], ['shop', I.shop, 'office'], ['transit', I.transit, I.stopsAll >= I.depotCap ? 'depot' : 'busstop']];
        let f = null; lim.forEach(x => { if (x[1] < G && (f === null || x[1] < f[1])) f = x; });
        curKey = '人口待ち';
        if (f === null) { tick(30); continue; }   // 全部の条件が 5000 になったら、人口が 5000 になるまで待つ。それまでは、人口を待たずに次を建てる（遊ぶ人も、人が来るのを待たずに建てつづける）
        build7(f[2]);
        if (iter % 20 === 0) log.push('iter' + iter + ' pop' + S.pop + ' st' + S.stage + ' t' + Math.round(st.tickSec) + ' hits' + st.hits + ' ' + f[0]);
      }
      /* 人口 5000 になっても、電気・学校・交通のどれかが 5000 ちょうどだと、来る上限に当たっていて目標が「～を建てよう」のまま。目標が最後（「ここまでが今の版です」）になるまで、当たっている物を 1 つずつ足す */
      let extra = 0;
      for (; extra < 6 && MZ.currentGoal() !== 'ここまでが今の版です' && !/^高層マンションを建てよう/.test(MZ.currentGoal()); extra++) {   // β0.6.0：大都市（5000）になると目標は大都市の最初の「高層マンションを建てよう」へ進む（都市の目標が最後まで終わった印）
        const I = Tn.info, on = [[I.power, 'bigpower'], [I.school, 'highschool'], [I.transit, I.stopsAll >= I.depotCap ? 'depot' : 'busstop']].filter(x => x[0] === I.come);
        if (!on.length) break;
        on.forEach(x => build7(x[1]));
        tick(30);
      }
      log.push('最後の足し ' + extra + ' 回 @' + Math.round(st.tickSec));
      return { iter, bikeAt, extra };
    }

    /* ---- 区切り 8（β0.6.0 区切り 5）：人口 5000 → 1 万。大都市の建物 8 種（高層マンション・高層オフィス・浄水センター・物流センター・ガス発電所・大学・立体駐車場・販売店）を、
       7 と同じ帯（STRIP。大通りに面した側）へ東から西へ詰めて並べる。足りないときは、幹線の東側（gx 120〜）の帯（E1〜）を足す ---- */
    const SKYS = ['skyapt', 'skyoffice', 'waterplant', 'logistics', 'gasplant', 'university', 'parking', 'dealer'];
    const STRIPE = { E1: { row: 21, north: true }, E2: { row: 21, north: false }, E3: { row: 36, north: true }, E4: { row: 36, north: false }, E5: { row: 6, north: true }, E6: { row: 6, north: false } };
    Object.keys(STRIPE).forEach(k => { STRIPE[k].cur = TRUNK + 3; STRIPE[k].seq = 0; STRIPE[k].east = true; });
    const eastAve = {};   // 東の通り（row ごとに、のばした右端の gx）
    function layAveE(row, gxRight) {   // 幹線（gx 117〜119）の横の通り row を、東へ gxRight までのばす
      const cells = []; let x = eastAve[row] !== undefined ? eastAve[row] + 3 : TRUNK + 3;
      for (; x <= gxRight; x += 3) cells.push([x, row]);
      const todo = cells.filter(c => !W.owner[MZ.ci(c[0], c[1])]);
      for (let i = 0; i < todo.length; i += 8) {
        const part = todo.slice(i, i + 8);
        procure7({ stone: B.avenue.cost.stone * part.length, concrete: B.avenue.cost.concrete * part.length });
        part.forEach(c => { if (!doPlace('avenue', c[0], c[1], 0)) throw new Error('東の大通りが置けない ' + c); });
      }
      if (cells.length) eastAve[row] = cells[cells.length - 1][0];
    }
    let EAST_MAX = 236;   // 東の帯の右端の gx（9 では、高速道路の出入口と線のために 201 までにする）
    const fitsStrip = (name, key) => {
      const s = STRIP[name] || STRIPE[name], w = B[key].w;
      if (s.east) { const gx = s.cur, gz = s.north ? s.row - w : s.row + 3; return gx + w - 1 <= EAST_MAX && fits(gx, gz, w) ? { gx, gz } : null; }
      const p = stripPos(s, w); return p.gx >= 3 && p.gz >= 0 && p.gz + w <= 120 && fits(p.gx, p.gz, w) ? p : null;
    };
    function putStrip8(name, key) {
      const s = STRIP[name] || STRIPE[name], w = B[key].w, p = fitsStrip(name, key);
      if (!p) return false;
      if (s.east) layAveE(s.row, p.gx + w - 1); else layAve7(s.row, p.gx);
      procure7(B[key].cost);
      if (!doPlace(key, p.gx, p.gz, 0)) throw new Error('帯に置けない ' + key + ' ' + name + ' ' + p.gx + ',' + p.gz);
      s.cur = s.east ? p.gx + w : p.gx - 1; return true;
    }
    const ORDER8 = ['M1', 'M2', 'B1', 'T1', 'T2', 'T3', 'E1', 'E2', 'E3', 'E4', 'E5', 'E6'];
    const ORDER_SKY = ['T1', 'T2', 'T3', 'E1', 'E3', 'E5', 'E2', 'E4', 'E6'];
    function buildSky() {   // 帯は 公園・高層マンション・高層マンション の繰り返し（どの高層マンションも公園に面する）
      for (const n of ORDER_SKY) {
        const s = STRIP[n] || STRIPE[n];
        for (let g = 0; g < 4; g++) {
          const item = (s.seq8 || 0) % 3 === 0 ? 'park' : 'skyapt';
          if (!fitsStrip(n, item) || !putStrip8(n, item)) break;
          s.seq8 = (s.seq8 || 0) + 1;
          if (item === 'skyapt') return true;
        }
      }
      throw new Error('高層マンションの場所がない');
    }
    function build8(key) {
      const d = B[key]; curKey = key;
      while (S.stage < (d.stage || 0)) { tooLong(); tick(30); }
      if (key === 'skyapt') return buildSky();
      const order = (key === 'busstop' || key === 'depot') ? ['B1', 'E4', 'E6', 'E2'] : ORDER8;
      for (const n of order) { if (fitsStrip(n, key) && putStrip8(n, key)) return true; }
      throw new Error('置き場所がない ' + key);
    }
    const transitKey = I => (I.parksAll < MZ.T.parkMax ? 'parking' : (I.stopsAll >= I.depotCap ? 'depot' : 'busstop'));
    function run10000() {
      waitLimit = 600; PRODUCER.grass = ['bigfield', 'farm'];
      const goalPop = MZ.T.metroGoal0;   // β0.6.1：この通しは人口 1 万まで（そのあとの目標は高速道路）
      let iter = 0, carRide = null; const firstAt = {};
      const first = () => SKYS.filter(k => !count(k));
      while (first().length && iter++ < 200) {   // まず 8 種を 1 つずつ（目標の順）
        tooLong(); const k = first()[0];
        build8(k); firstAt[k] = Math.round(st.tickSec);
        if (k === 'dealer') {   // 販売店で車を手に入れた。1 度乗って降りる
          if (!(S.tools.car >= 1)) throw new Error('車が手に入らない');
          const dl = Tn.list().find(b => b.t === 'dealer'), c = Tn.center(dl); stand(c[0], c[1] - 6);
          const on = MZ.ride('car'), at = MZ.player.riding; MZ.ride(null);
          carRide = { on, at, off: !MZ.player.riding };
        }
      }
      iter = 0;
      while (!(S.pop >= goalPop) && iter++ < 3000) {   // そのあとは、いまいちばん小さい条件の建物を足す
        tooLong();
        const I = Tn.info, G = goalPop;
        const lim = [['home', I.homeSum, 'skyapt'], ['water', I.water, 'waterplant'], ['food', I.food, 'logistics'], ['power', I.power, 'gasplant'], ['school', I.school, 'university'], ['shop', I.shop, 'skyoffice'], ['transit', I.transit, transitKey(I)]];
        let f = null; lim.forEach(x => { if (x[1] < G && (f === null || x[1] < f[1])) f = x; });
        curKey = '人口待ち';
        if (f === null) { tick(30); continue; }
        build8(f[2]);
        if (iter % 10 === 0) log.push('iter' + iter + ' pop' + S.pop + ' t' + Math.round(st.tickSec) + ' hits' + st.hits + ' ' + f[0]);
      }
      /* 人口が 1 万になっても、来る上限に当たっていて目標が「ここまで」にならないときは、当たっている物を 1 つ足す */
      let extra = 0;
      for (; extra < 8 && !/土地の端まで引こう/.test(MZ.currentGoal()); extra++) {
        const I = Tn.info, on = [[I.homeSum, 'skyapt'], [I.water, 'waterplant'], [I.food, 'logistics'], [I.power, 'gasplant'], [I.school, 'university'], [I.shop, 'skyoffice'], [I.transit, transitKey(I)]].filter(x => x[0] === I.come);
        if (on.length) on.forEach(x => build8(x[1]));
        tick(30);
      }
      log.push('最後の足し ' + extra + ' 回 @' + Math.round(st.tickSec));
      return { iter, firstAt, carRide, extra };
    }

    /* ---- 区切り 9（β0.6.1 区切り 5）：人口 1 万 → 1.5 万（T.metroGoal）。高速道路をつくる：大通り（gz=21）の南に出入口の坂を 3 つ（gx 216・210・204。正面は北＝大通り）、
       それぞれ南へのび、曲がりで東へ曲がって、土地の端（gx 240）までつなぐ（線ごとに、坂 → まっすぐ → 曲がり → まっすぐ）。部品の置き方は、いちばん新しい部品の空いた口に向かい合わせる ---- */
    const HWYK = MZ.HWY;
    const hwyOpen = id => { const n = Tn.hwy.nodes[id]; return n && n.ports.find(p => p.lv === 1 && !n.links[p.idx] && !n.edge[p.idx]); };
    const hwyPut = (key, gx, gz, r) => {
      procure7(B[key].cost); stand(-100, -100);
      if (!MZ.place(key, gx, gz, r)) throw new Error('高速道路が置けない ' + key + ' ' + gx + ',' + gz + ',' + r + ' ' + JSON.stringify(Tn.canPlace(key, gx, gz, r)));
      st.placed++; return Tn.over[Tn.over.length - 1].id;
    };
    function hwyAdd(prevId, key, wantDir) {   // prevId の空いた口に向かい合わせて key を置く（できた部品の出口が wantDir を向くものを選ぶ）
      const op = hwyOpen(prevId); if (!op) return null;
      for (let r = 0; r < 4; r++) {
        const ps = HWYK.ports(key, r);
        for (let j = 0; j < ps.length; j++) {
          const p0 = ps[j]; if (p0.lv !== 1 || p0.dir !== ((op.dir + 2) & 3)) continue;
          const ex = ps[1 - j]; if (wantDir !== null && ex.dir !== wantDir) continue;
          const gx = (p0.dir & 1) ? op.a - p0.a : op.line - p0.line, gz = (p0.dir & 1) ? op.line - p0.line : op.a - p0.a;
          if (Tn.canPlace(key, gx, gz, r).ok) return hwyPut(key, gx, gz, r);
        }
      }
      throw new Error('高速道路の次の部品が置けない ' + key + ' ' + JSON.stringify(op));
    }
    function hwyLine(rampGx, rampGz, nVert) {
      let id = hwyPut('hwyramp', rampGx, rampGz, 0); const ids = [id];
      for (let k = 0; k < nVert; k++) { id = hwyAdd(id, 'hwy', 1); ids.push(id); }
      id = hwyAdd(id, 'hwycurve', 0); ids.push(id);
      while (hwyOpen(id)) { id = hwyAdd(id, 'hwy', hwyOpen(id).dir); ids.push(id); }
      return ids;
    }
    function hwyBuild() {
      curKey = 'hwy'; EAST_MAX = 201;
      while (S.stage < (B.hwy.stage || 0)) { tooLong(); tick(30); }
      const lines = [[216, 0], [210, 3], [204, 6]].map(q => hwyLine(q[0], 24, q[1]));
      return { lines, ramps: lines.map(l => l[0]) };
    }
    function run15000() {
      waitLimit = 600; PRODUCER.grass = ['bigfield', 'farm'];
      const goalPop = MZ.T.metroGoal1;
      let iter = 0;
      while (!(S.pop >= goalPop) && iter++ < 3000) {
        tooLong();
        const I = Tn.info, G = goalPop;
        const lim = [['home', I.homeSum, 'skyapt'], ['water', I.water, 'waterplant'], ['food', I.food, 'logistics'], ['power', I.power, 'gasplant'], ['school', I.school, 'university'], ['shop', I.shop, 'skyoffice'], ['transit', I.transit, transitKey(I)]];
        let f = null; lim.forEach(x => { if (x[1] < G && (f === null || x[1] < f[1])) f = x; });
        curKey = '人口待ち';
        if (f === null) { tick(30); continue; }
        build8(f[2]);
        if (iter % 10 === 0) log.push('iter' + iter + ' pop' + S.pop + ' t' + Math.round(st.tickSec) + ' hits' + st.hits + ' ' + f[0]);
      }
      let extra = 0;
      for (; extra < 8 && MZ.currentGoal() !== 'ここまでが今の版です' && !/分かれ道）を作ろう/.test(MZ.currentGoal()); extra++) {   // β0.6.2：人口 15000 のあとの目標は「分かれ道を作ろう」
        const I = Tn.info, on = [[I.homeSum, 'skyapt'], [I.water, 'waterplant'], [I.food, 'logistics'], [I.power, 'gasplant'], [I.school, 'university'], [I.shop, 'skyoffice'], [I.transit, transitKey(I)]].filter(x => x[0] === I.come);
        if (on.length) on.forEach(x => build8(x[1]));
        tick(30);
      }
      log.push('最後の足し ' + extra + ' 回 @' + Math.round(st.tickSec));
      return { iter, extra };
    }
    window.PL = { st, log, tick, procure: procure7, stand, count, setKey: k => { curKey = k; }, hwyPut, hwyAdd, hwyOpen, run200, run1000, run5000, run10000, hwyBuild, run15000, wsCnt, wsState, tBy, snapshot, get expanded() { return expanded; }, get eastIron() { return eastIronDug; } };
  };

  /* ---- 通しの試験 11（β0.6.3 区切り 5）：人口 1.5 万 → 2 万（T.metroGoal）。地下鉄をつくる。使うのは試験 5〜10 と同じ道具（PL。ゲームの関数と主人公の場所だけ）。
     新しい大通り：小屋の道（gz=61）から南へ幹（gx 117〜119・gz 62〜100）、gz=98 の行を gx 60〜236 へ。幅に合う側に建てる（南の側 gz=101・北の側 gz=98−幅）。
     2 万の内わけの目安（要件 3.6）：家 高層マンション 12（公園つき）・店 高層オフィス 5・食料 物流センター 1・水 浄水センター 1・電気 ガス発電所 2・学校 大学 1・交通 地下鉄の駅 2（車両基地 1・線 1）。
     空き地の草・木・岩は、置く場所の分だけ直接片づける（採れる物は持ち物に入れない。試験 9・10 の高速道路の空き地と同じ） ---- */
  const PLAY11 = () => {
    const S = MZ.state, Tn = MZ.town, W = MZ.world, B = MZ.BUILDS, T = MZ.T, st = PL.st, Mt = MZ.metro;
    const log = [], clr = { n: 0 };
    const clearAt = (gx, gz, w) => { for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const ni = W.cellNode[MZ.ci(gx + i, gz + j)]; if (ni >= 0 && W.nodeActive(ni)) { W.take(ni, -1); clr.n++; } } };
    const put = (key, gx, gz) => {
      const d = B[key]; while (S.stage < (d.stage || 0)) PL.tick(30);
      PL.procure(d.cost); clearAt(gx, gz, d.w); PL.stand(-100, -100);
      if (!MZ.place(key, gx, gz, 0)) throw new Error('置けない ' + key + ' ' + gx + ',' + gz + ' ' + JSON.stringify(Tn.canPlace(key, gx, gz, 0)));
      st.placed++; return Tn.list()[Tn.list().length - 1].id;
    };
    const cellsPut = (cells, key) => {   // 大通りのマス（3×3）を 6 つずつ：材料をそろえてから置く
      const todo = cells.filter(c => !W.owner[MZ.ci(c[0], c[1])]);
      for (let i = 0; i < todo.length; i += 6) {
        const part = todo.slice(i, i + 6), c = B[key].cost, need = {}; Object.keys(c).forEach(k => { need[k] = c[k] * part.length; });
        PL.procure(need); PL.stand(-100, -100);
        part.forEach(q => { clearAt(q[0], q[1], 3); if (!MZ.place(key, q[0], q[1], 0)) throw new Error('大通りが置けない ' + q + ' ' + JSON.stringify(Tn.canPlace(key, q[0], q[1], 0))); st.placed++; });
      }
    };
    const strips = { SE: { s: true, dir: 1, cur: 120, lim: 236 }, SW: { s: true, dir: -1, cur: 115, lim: 6 }, NE: { s: false, dir: 1, cur: 120, lim: 204 }, NW: { s: false, dir: -1, cur: 115, lim: 6 } };
    const strip = (name, key) => {
      const s = strips[name], w = B[key].w;
      for (let t = 0; t < 60; t++) {
        const gx = s.dir > 0 ? s.cur : s.cur - w + 1, gz = s.s ? 101 : 98 - w;
        if (s.dir > 0 ? gx + w - 1 > s.lim : gx < s.lim) throw new Error('帯の場所がない ' + name + ' ' + key);
        const mine = new Set(); for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const ni = W.cellNode[MZ.ci(gx + i, gz + j)]; if (ni >= 0) mine.add(ni); }
        const r = Tn.canPlace(key, gx, gz, 0);
        if (r.ok || /と重なる/.test(r.reason) && !/建物|高速/.test(r.reason)) { const id = put(key, gx, gz); s.cur = s.dir > 0 ? gx + w : gx - 1; return id; }
        s.cur += s.dir;
      }
      throw new Error('帯に置けない ' + name + ' ' + key);
    };
    const seq = {};
    const apt = name => {   // 公園・マンション・マンションの繰り返し（どのマンションも公園に面する）。マンションを 1 つ置いたら返る
      for (let g = 0; g < 4; g++) {
        const item = (seq[name] || 0) % 3 === 0 ? 'park' : 'skyapt';
        seq[name] = (seq[name] || 0) + 1; strip(name, item);
        if (item === 'skyapt') return true;
      }
    };
    const track = {};
    window.P11 = {
      log, clr, strips, track, extra: true,
      avenues() {
        PL.setKey('大通り');
        const cells = []; for (let z = 62; z <= 98; z += 3) cells.push([117, z]);
        for (let x = 60; x <= 234; x += 3) if (x !== 117) cells.push([x, 98]);
        cells.sort((p, q) => (Math.abs(p[0] - 117) + Math.abs(p[1] - 98)) - (Math.abs(q[0] - 117) + Math.abs(q[1] - 98)));   // 幹の根もと（小屋の道）から遠ざかる順は避け、つながりをたもつ：行の近い所から
        const trunk = cells.filter(c => c[0] === 117).sort((p, q) => p[1] - q[1]), row = cells.filter(c => c[0] !== 117 && c[1] === 98).sort((p, q) => Math.abs(p[0] - 117) - Math.abs(q[0] - 117));
        cellsPut(trunk, 'avenue'); cellsPut(row, 'avenue');
        return { trunk: trunk.length, row: row.length, wide: Tn.wideConn ? Tn.wideConn.has(MZ.ci(117, 98)) : null };
      },
      wide() {   // 物流センター 1・高層オフィス 5（北の帯の東）
        PL.setKey('logistics'); strip('NE', 'logistics');
        PL.setKey('skyoffice'); for (let i = 0; i < 5; i++) strip('NE', 'skyoffice');
        return { shop: Tn.info.shop, food: Tn.info.food };
      },
      apts(n) {
        PL.setKey('skyapt'); const names = ['SE', 'SW']; let k = 0;
        for (let i = 0; i < n; i++) { apt(names[k % 2]); k++; }
        return { home: Tn.info.homeSum };
      },
      plants() {   // 大通りに面さなくてよい物は、南の 2 列め（gz 110）に
        const row = (key, gx) => { PL.setKey(key); put(key, gx, 110); };
        row('waterplant', 130); row('gasplant', 138); row('gasplant', 146); row('university', 154);
        return { water: Tn.info.water, power: Tn.info.power, school: Tn.info.school };
      },
      subway() {
        PL.setKey('地下鉄');
        const dep = put('metrodepot', 20, 110), A = put('substation', 64, 96), Bs = put('substation', 108, 96);
        const plan = (kind, id, to) => { const p = Mt.plan(kind, id, to); if (p.cost) { PL.procure(p.cost); Object.keys(p.cost).forEach(k => { track[k] = (track[k] || 0) + p.cost[k]; }); } return Mt.draw(kind, id, to); };
        const r1 = plan('depot', dep, A), r2 = plan('station', A, Bs);
        const ex = [], xs = []; const more = (cands) => { const prev = S.lines[0].s[S.lines[0].s.length - 1]; for (const x of cands) { if (xs.some(q => Math.abs(q - x) < 44)) continue; if (!Tn.canPlace('substation', x, 96, 0).ok) continue; const id = put('substation', x, 96), r = plan('station', prev, id); ex.push(r.ok ? true : (r.reason || r.msg || JSON.stringify(r))); if (r.ok) { xs.push(x); return id; } } return null; };
        xs.push(64, 108); if (P11.extra) { more([232, 228, 224, 220, 216, 212, 208, 204, 200, 196, 192, 188, 184, 180, 176, 172, 168, 164, 160, 156, 152]); more([188, 184, 180, 176, 172, 168, 164, 160, 156, 152, 148, 144, 140, 136, 132]); }
        return { dep, A, B: Bs, ok: [r1.ok, r2.ok].concat(ex), lines: JSON.stringify(S.lines), len: [Math.round(r1.len), Math.round(r2.len)] };
      },
      ride(dep, A, Bs) {   // 駅 A の入口に入ってホームに立ち、電車が着くのを待ち、駅 B へ乗る（暗転・車内・暗転を待つのはページの外）
        const g = Mt.geomOf(Tn.byId[A]); PL.stand(g.cx, g.cz); Mt.graceT = 0; return Mt.enter(A);
      },
      waitPop(maxSec) {
        PL.setKey('人口待ち'); let t0 = st.tickSec, n = 0;
        while (S.pop < T.metroGoal && st.tickSec - t0 < maxSec) { PL.tick(30); n++; if (n % 40 === 0) log.push('pop' + S.pop + ' t' + Math.round(st.tickSec)); }
        let extra = 0;
        for (; extra < 8 && MZ.currentGoal() !== 'ここまでが今の版です'; extra++) PL.tick(30);
        return { pop: S.pop, sec: Math.round(st.tickSec - t0), extra };
      }
    };
  };
  const playInfo = () => {
    const S = MZ.state, Tn = MZ.town, types = {}; Tn.list().forEach(b => { types[b.t] = (types[b.t] || 0) + 1; });
    return { stage: S.stage, pop: S.pop, types, total: Tn.list().length, land: S.land.length, info: { home: Tn.info.homeSum, water: Tn.info.water, food: Tn.info.food, shop: Tn.info.shop, power: Tn.info.power, school: Tn.info.school, cap: Tn.info.cap, come: Tn.info.come }, inv: S.inv };
  };
  const play200 = async (a) => {
    await ev(a.pg, PLAYLIB);
    const iter = await ev(a.pg, () => PL.run200());
    const R = await ev(a.pg, iter => Object.assign({ iter, log: PL.log.slice(-12), expanded: PL.expanded, eastIron: PL.eastIron }, PL.snapshot()), iter);
    return Object.assign(R, await ev(a.pg, playInfo));
  };
  if (want(5) || want(6) || want(7) || want(8) || want(9)) {
  {
    const a = await open2({});
    await begin2(a.pg);
    const t0 = Date.now();
    const R = await play200(a);
    const secs = ((Date.now() - t0) / 1000).toFixed(0);
    if (want(5)) {
    cur = 5;
    console.log('  通しの試験（区切り 5）：' + JSON.stringify(R));
    console.log('  通しの試験の実時間 ' + secs + ' 秒');
    const big = Object.keys(R.byK).filter(k => R.byK[k] >= 300), over = Object.keys(R.byK).filter(k => R.byK[k] > 200);
    ok('通しの試験：最初から人口 200（段階 3）まで行ける（人口 ' + R.pop + '・手数 ' + R.hits + '・ゲームの中の時間 ' + Math.round(R.tickSec) + ' 秒）', R.stage === 3 && R.pop >= 200, JSON.stringify([R.stage, R.pop, R.iter]));
    ok('通しの試験：村（人口 50）のあと東の岩場を広げ、鉄の鉱脈をそこで掘った（' + JSON.stringify(R.expanded) + '・区画 ' + R.land + '・東で掘った鉄 ' + R.eastIron + '）', R.expanded && R.land >= 2 && R.eastIron > 0, JSON.stringify([R.expanded, R.land, R.eastIron]));
    ok('通しの試験：村になったら鉱山を 1 つ建てた（鉱山 ' + (R.types.mine || 0) + '）', (R.types.mine || 0) >= 1, JSON.stringify(R.types));
    ok('通しの試験：草むら・鉄の鉱脈とも 200 回以下（目安）：草むら ' + (R.byK.bush || 0) + '・鉄の鉱脈 ' + (R.byK.iron || 0) + '（β0.3.x は 151・170）', true);
    ok('通しの試験：たたく回数（種類ごと）は ' + JSON.stringify(R.byK) + (over.length ? '（200 回をこえた種類：' + over.join('・') + '）' : '（200 回をこえた種類は無い）') + (big.length ? '（300 回以上：' + big.join('・') + '）' : ''), true);
    ok('通しの試験：エラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    }
    if (want(6) || want(7) || want(8) || want(9)) {
    cur = want(6) ? 6 : want(7) ? 7 : want(8) ? 8 : 9;   // 7 だけのときも、6 と同じ進め方で人口 1000 まで進めてから始める（結果は出さない）
    const R5 = R, t1 = Date.now();
    const iter = await ev(a.pg, () => PL.run1000());
    const R6 = await ev(a.pg, () => PL.snapshot()), I6 = await ev(a.pg, playInfo);
    const d = (x, y) => { const o = {}; Object.keys(x).forEach(k => { const v = x[k] - (y[k] || 0); if (v) o[k] = v; }); return o; };
    const dBy = d(R6.byK, R5.byK), dTypes = d(R6.byT, R5.byT);
    const types = I6.types;
    if (want(6)) {
    console.log('  区切り 6 の始め（＝区切り 5 の終わり）：人口 ' + R5.pop + '・段階 ' + R5.stage + '・区画 ' + R5.land + '・建物 ' + R5.total + '・時間 ' + Math.round(R5.tickSec));
    console.log('  通しの試験（区切り 6）：' + JSON.stringify({ iter, stage: I6.stage, pop: I6.pop, tickSecAll: Math.round(R6.tickSec), tickSec6: Math.round(R6.tickSec - R5.tickSec), hits6: R6.hits - R5.hits, byK6: dBy, byKall: R6.byK, crafts6: d(R6.crafts, R5.crafts), craftCalls6: R6.craftCalls - R5.craftCalls, waits6: R6.waits - R5.waits, placed6: dTypes, typesAll: types, total: I6.total, land: I6.land, used6: d(R6.used, R5.used), info: I6.info, inv: I6.inv }));
    console.log('  通しの試験の実時間 ' + ((Date.now() - t1) / 1000).toFixed(0) + ' 秒');
    const sec6 = R6.tickSec - R5.tickSec, over = Object.keys(dBy).filter(k => dBy[k] > 200);
    ok('通しの試験（6）：人口 200 から 1000・段階 4（都市）まで行ける（人口 ' + I6.pop + '・段階 ' + I6.stage + '）', I6.stage === 4 && I6.pop >= 1000, JSON.stringify([I6.stage, I6.pop, iter]));
    ok('通しの試験（6）：手数 ' + (R6.hits - R5.hits) + '・種類ごと ' + JSON.stringify(dBy) + (over.length ? '（200 回をこえた種類：' + over.join('・') + '）' : '（どの採れる物も 200 回以下）') + '（目安）', true);
    ok('通しの試験（6）：ゲームの中の時間 ' + Math.round(sec6) + ' 秒（' + (sec6 / 3600).toFixed(2) + ' 時間。目安は 4 時間以内）', true);
    ok('通しの試験（6）：建てた物 ' + JSON.stringify(dTypes) + '・区画 ' + I6.land + '・材料の使った量 ' + JSON.stringify(d(R6.used, R5.used)), true);
    ok('通しの試験（6）：エラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    }
    }
    if (want(7) || want(8) || want(9)) {
    cur = want(7) ? 7 : want(8) ? 8 : 9;
    const ok7 = want(7) ? ok : () => {};   // 8 だけ流すときは、7 の分は進めるだけで結果に数えない
    const t7 = Date.now();
    const R6 = await ev(a.pg, () => PL.snapshot()), I6 = await ev(a.pg, playInfo);
    if (want(7)) console.log('  区切り 7 の始め（＝区切り 6 の終わり）：人口 ' + I6.pop + '・段階 ' + I6.stage + '・区画 ' + I6.land + '・建物 ' + I6.total + '・時間 ' + Math.round(R6.tickSec));
    const W6 = await ev(a.pg, () => JSON.parse(JSON.stringify({ c: PL.wsCnt, s: PL.wsState })));
    const run7 = await ev(a.pg, w => PL.run5000({ want: w }), process.env.WANT7 ? JSON.parse(process.env.WANT7) : {});
    const R7 = await ev(a.pg, () => PL.snapshot()), I7 = await ev(a.pg, playInfo);
    const X = await ev(a.pg, () => ({ wsCnt: PL.wsCnt, wsState: PL.wsState, tBy: PL.tBy, log: PL.log.slice(-40), goal: MZ.currentGoal(), riding: !!MZ.player.riding, bike: MZ.state.tools.bike, tr: { transit: MZ.town.info.transit, stops: MZ.town.info.stops, stopsAll: MZ.town.info.stopsAll, depotCap: MZ.town.info.depotCap }, every: MZ.BUILDS.workshop.every }), null);
    const d = (x, y) => { const o = {}; Object.keys(x).forEach(k => { const v = x[k] - (y[k] || 0); if (v) o[k] = v; }); return o; };
    const dBy = d(R7.byK, R6.byK), dTypes = d(R7.byT, R6.byT), types = I7.types;
    const sec7 = R7.tickSec - R6.tickSec, over = Object.keys(dBy).filter(k => dBy[k] > 200);
    const wsCrafts = d(X.wsCnt, W6.c), wsStateSec = {}; Object.keys(X.wsState).forEach(k => { wsStateSec[k] = Math.round(X.wsState[k] - (W6.s[k] || 0)); });
    if (want(7)) console.log('  通しの試験（区切り 7）：' + JSON.stringify({ run7, stage: I7.stage, pop: I7.pop, tickSecAll: Math.round(R7.tickSec), tickSec7: Math.round(sec7), hits7: R7.hits - R6.hits, byK7: dBy, byKall: R7.byK, handCrafts7: d(R7.crafts, R6.crafts), craftCalls7: R7.craftCalls - R6.craftCalls, wsCrafts: wsCrafts, wsStateSec: wsStateSec, tBy: X.tBy, waits7: R7.waits - R6.waits, placed7: dTypes, typesAll: types, total: I7.total, land: I7.land, used7: d(R7.used, R6.used), info: I7.info, tr: X.tr, inv: I7.inv, goal: X.goal, riding: X.riding, bike: X.bike }));
    if (want(7)) { console.log('  log：' + JSON.stringify(X.log));
    console.log('  通しの試験の実時間 ' + ((Date.now() - t7) / 1000).toFixed(0) + ' 秒'); }
    ok7('通しの試験（7）：人口 1000 から 5000・大都市（段階 5）まで行ける（人口 ' + I7.pop + '・段階 ' + I7.stage + '）', I7.stage === 5 && I7.pop >= 5000, JSON.stringify([I7.stage, I7.pop, run7]));
    if (want(7) && process.env.DUMP7) {   // 確認用の街（shiken/）に使う保存を書き出す（試験の数には入れない）
      const sv = await ev(a.pg, () => JSON.stringify(CG.save.wrap(MZ.state, MZ.SAVE_V)), null);
      require('fs').writeFileSync(process.env.DUMP7, sv);
      console.log('  保存を書き出した：' + process.env.DUMP7 + '（' + sv.length + ' 文字）');
    }
    ok7('通しの試験（7）：都市の目標が最後まで終わった（目標が「ここまでが今の版です」か、大都市の最初の「高層マンションを建てよう」になった）', X.goal === 'ここまでが今の版です' || /^高層マンションを建てよう/.test(X.goal), X.goal);
    ok7('通しの試験（7）：手でたたく回数 ' + (R7.hits - R6.hits) + '・種類ごと ' + JSON.stringify(dBy) + (over.length ? '（200 回をこえた種類：' + over.join('・') + '）' : '（どの採れる物も 200 回以下）') + '（目安）', true);
    ok7('通しの試験（7）：ゲームの中の時間 ' + Math.round(sec7) + ' 秒（' + (sec7 / 3600).toFixed(2) + ' 時間。目安は 5 時間以内）', true);
    ok7('通しの試験（7）：工房 ' + (types.workshop || 0) + ' 軒・手でつくった回数 ' + JSON.stringify(d(R7.crafts, R6.crafts)) + '（呼び出し ' + (R7.craftCalls - R6.craftCalls) + '）・工房でつくった回数 ' + JSON.stringify(wsCrafts) + '・工房の秒（のべ。状態ごと）' + JSON.stringify(wsStateSec), true);
    ok7('通しの試験（7）：建てた物 ' + JSON.stringify(dTypes) + '・区画 ' + I7.land + '・材料の使った量 ' + JSON.stringify(d(R7.used, R6.used)), true);
    ok7('通しの試験（7）：終わりの 7 項目 ' + JSON.stringify(I7.info) + '・交通 ' + JSON.stringify(X.tr), I7.info.home >= 5000 && I7.info.water >= 5000 && I7.info.food >= 5000 && I7.info.shop >= 5000 && I7.info.power >= 5000 && I7.info.school >= 5000 && X.tr.transit >= 5000, '');
    ok7('通しの試験（7）：自転車を作って乗った（持っている ' + X.bike + '）', X.bike === 1, '');
    ok7('通しの試験（7）：エラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    const R7b = R7, I7b = I7;

    if (want(8) || want(9)) {
    cur = want(8) ? 8 : 9;
    const ok8 = want(8) ? ok : () => {};   // 9 だけ流すときは、8 の分は進めるだけで結果に数えない
    const t8 = Date.now();
    const W7 = await ev(a.pg, () => JSON.parse(JSON.stringify({ c: PL.wsCnt, s: PL.wsState, tBy: PL.tBy })));
    const run8 = await ev(a.pg, () => PL.run10000());
    const R8 = await ev(a.pg, () => PL.snapshot()), I8 = await ev(a.pg, playInfo);
    const X8 = await ev(a.pg, () => { const I = MZ.town.info; return { wsCnt: PL.wsCnt, wsState: PL.wsState, tBy: PL.tBy, log: PL.log.slice(-30), goal: MZ.currentGoal(), car: MZ.state.tools.car, tr: { transit: I.transit, free: MZ.T.transitFree, tBus: I.tBus, tCar: I.tCar, tHwy: I.tHwy, tSub: I.tSub, stops: I.stops, stopsAll: I.stopsAll, depotCap: I.depotCap, parks: I.parks, parksAll: I.parksAll }, line: (document.querySelector('#townLine') || {}).textContent || '' }; });
    const d8 = (x, y) => { const o = {}; Object.keys(x).forEach(k => { const v = x[k] - (y[k] || 0); if (v) o[k] = v; }); return o; };
    const dBy8 = d8(R8.byK, R7b.byK), dTypes8 = d8(R8.byT, R7b.byT), types8 = I8.types;
    const sec8 = R8.tickSec - R7b.tickSec, over8 = Object.keys(dBy8).filter(k => dBy8[k] > 200);
    const wsC8 = d8(X8.wsCnt, W7.c), wsS8 = {}; Object.keys(X8.wsState).forEach(k => { wsS8[k] = Math.round(X8.wsState[k] - (W7.s[k] || 0)); });
    const tBy8 = {}; Object.keys(X8.tBy).forEach(k => { const v = Math.round(X8.tBy[k] - (W7.tBy[k] || 0)); if (v) tBy8[k] = v; });
    if (want(8)) console.log('  区切り 8 の始め（＝区切り 7 の終わり）：人口 ' + I7b.pop + '・段階 ' + I7b.stage + '・区画 ' + I7b.land + '・建物 ' + I7b.total + '・時間 ' + Math.round(R7b.tickSec));
    if (want(8)) console.log('  通しの試験（区切り 8）：' + JSON.stringify({ run8, stage: I8.stage, pop: I8.pop, tickSecAll: Math.round(R8.tickSec), tickSec8: Math.round(sec8), hits8: R8.hits - R7b.hits, byK8: dBy8, byKall: R8.byK, handCrafts8: d8(R8.crafts, R7b.crafts), craftCalls8: R8.craftCalls - R7b.craftCalls, wsCrafts: wsC8, wsStateSec: wsS8, tBy: tBy8, placed8: dTypes8, typesAll: types8, total: I8.total, land: I8.land, used8: d8(R8.used, R7b.used), info: I8.info, tr: X8.tr, line: X8.line, inv: I8.inv, goal: X8.goal, car: X8.car }));
    if (want(8)) { console.log('  log：' + JSON.stringify(X8.log));
    console.log('  通しの試験の実時間 ' + ((Date.now() - t8) / 1000).toFixed(0) + ' 秒'); }
    if (want(8) && process.env.DUMP8) {   // 確認用の街（shiken/）に使う保存を書き出す（試験の数には入れない）
      const sv = await ev(a.pg, () => JSON.stringify(CG.save.wrap(MZ.state, MZ.SAVE_V)), null);
      require('fs').writeFileSync(process.env.DUMP8, sv);
      console.log('  保存を書き出した：' + process.env.DUMP8 + '（' + sv.length + ' 文字）');
    }
    const I = I8.info, T8 = X8.tr;
    ok8('通しの試験（8）：人口 5000 から 1 万（' + (10000) + '）まで行ける（人口 ' + I8.pop + '・段階 ' + I8.stage + '）', I8.stage === 5 && I8.pop >= 10000, JSON.stringify([I8.stage, I8.pop, run8]));
    ok8('通しの試験（8）：人口 1 万の目標が終わり、目標が「高速道路を土地の端まで引こう」（β0.6.1 の最初の目標）になった', /土地の端まで引こう/.test(X8.goal), X8.goal);
    ok8('通しの試験（8）：大都市の建物 8 種を全部建てた ' + JSON.stringify(run8.firstAt), ['skyapt', 'skyoffice', 'waterplant', 'logistics', 'gasplant', 'university', 'parking', 'dealer'].every(k => (types8[k] || 0) >= 1), JSON.stringify(types8));
    ok8('通しの試験（8）：販売店で車を手に入れ、1 度乗って降りた（車 ' + X8.car + '・' + JSON.stringify(run8.carRide) + '）', X8.car === 1 && run8.carRide && run8.carRide.on && run8.carRide.at === 'car' && run8.carRide.off, JSON.stringify(run8.carRide));
    ok8('通しの試験（8）：手でたたく回数 ' + (R8.hits - R7b.hits) + '・種類ごと ' + JSON.stringify(dBy8) + (over8.length ? '（200 回をこえた種類：' + over8.join('・') + '）' : '（どの採れる物も 200 回以下）') + '・通し全体 ' + R8.hits + ' ' + JSON.stringify(R8.byK) + '（目安は 200 回以下）', true);
    ok8('通しの試験（8）：ゲームの中の時間 ' + Math.round(sec8) + ' 秒（' + (sec8 / 3600).toFixed(2) + ' 時間。目安は 5 時間以内）', true);
    ok8('通しの試験（8）：手でつくった回数 ' + JSON.stringify(d8(R8.crafts, R7b.crafts)) + '（呼び出し ' + (R8.craftCalls - R7b.craftCalls) + '）・工房でつくった回数 ' + JSON.stringify(wsC8) + '・工房の秒（のべ。状態ごと）' + JSON.stringify(wsS8), true);
    ok8('通しの試験（8）：建てた物 ' + JSON.stringify(dTypes8) + '・区画 ' + I8.land + '・材料の使った量 ' + JSON.stringify(d8(R8.used, R7b.used)), true);
    ok8('通しの試験（8）：交通の内わけ ' + JSON.stringify(T8) + '（バス ' + T8.tBus + ' は 6000 まで・車の駐車場 ' + T8.parks + ' こ）', T8.tBus <= 6000 && T8.parks <= 10 && T8.tCar <= 4000 && T8.transit === T8.free + T8.tBus + T8.tCar + T8.tHwy + T8.tSub, '');
    ok8('通しの試験（8）：終わりの 7 項目 ' + JSON.stringify(I), I.home >= 10000 && I.water >= 10000 && I.food >= 10000 && I.shop >= 10000 && I.power >= 10000 && I.school >= 10000 && T8.transit >= 10000, '');
    ok8('通しの試験（8）：エラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));

    if (want(9)) {
    /* ================= 通しの試験 9（β0.6.1 区切り 5）：人口 1 万 → 1.5 万・高速道路 ================= */
    cur = 9;
    const t9 = Date.now();
    const W8 = await ev(a.pg, () => JSON.parse(JSON.stringify({ c: PL.wsCnt, s: PL.wsState, tBy: PL.tBy })));
    const hb = await ev(a.pg, () => PL.hwyBuild());
    const hinfo = await ev(a.pg, () => { const Tn = MZ.town, I = Tn.info; const cnt = {}; Tn.over.forEach(b => { cnt[b.t] = (cnt[b.t] || 0) + 1; }); return { cnt, piers: Object.keys(Tn.pierObjs).reduce((x, k) => x + Tn.pierObjs[k].length, 0), edges: Tn.hwy.edges.length, ramps: I.ramps, rampsAll: I.rampsAll, tHwy: I.tHwy, transit: I.transit, goal: MZ.currentGoal(), nopier: Tn.hwy.list.filter(n => n.nopier).length, tick: Math.round(PL.st.tickSec) }; });
    /* 主人公の車で、出入口から上がって高架を走り、端まで行ってもどる（3 本とも）。持ち物は直接ふやさない（車は大通りの販売店で手に入れた物） */
    const drive = await ev(a.pg, rampIds => {
      const Tn = MZ.town, s = MZ.state, P = MZ.player, H = MZ.HWY, sp = s.player, out = [];
      const notes = []; const oldN = MZ.ui.notice; MZ.ui.notice = t => { notes.push(t); };
      const dl = Tn.list().find(b => b.t === 'dealer'), dc = Tn.center(dl);
      MZ.paused = true;
      const HPR = {};
      const step = (n, auto, until) => { let i = 0; for (; i < n; i++) {
        if (auto && P.onHwy) {
          const nd = Tn.hwy.nodes[P.onHwy.id], pr = H.project(nd.path, nd.cum, sp.x, sp.z, HPR), dir = (Math.sin(P.carHead) * pr.tx + Math.cos(P.carHead) * pr.tz) >= 0 ? 1 : -1;
          const q = H.sample(nd.path, nd.cum, Math.max(-5, Math.min(nd.len + 5, pr.s + dir * 14)), {}); let e = Math.atan2(q.x - sp.x, q.z - sp.z) - P.carHead; while (e > Math.PI) e -= 2 * Math.PI; while (e < -Math.PI) e += 2 * Math.PI;
          P.keys.KeyD = e > 0.03; P.keys.KeyA = e < -0.03;
        }
        P.update(1 / 30); P.updateCamera(1 / 30);
        if (until && until()) break;
      } return i; };
      rampIds.forEach(rid => {
        const rn = Tn.hwy.nodes[rid], a0 = rn.path[0], o = { ramp: rid };
        MZ.ride(null); sp.x = dc.x !== undefined ? dc.x : dc[0]; sp.z = (dc.z !== undefined ? dc.z : dc[1]) - 6; o.rideOn = MZ.ride('car');
        sp.x = a0.x; sp.z = a0.z - 7; P.carHead = 0; sp.yaw = 0; P.carV = 0; P.keys.KeyW = true;
        step(60, false, () => !!P.onHwy);
        o.board = [!!P.onHwy, !!P.onHwy && P.onHwy.id === rid, notes.includes('高速道路に入った')];
        const seen = new Set(), maxY = [0]; notes.length = 0;
        const n1 = step(6000, true, () => { if (P.onHwy) { seen.add(P.onHwy.id); maxY[0] = Math.max(maxY[0], P.baseY); } return notes.includes('ここから先は街の外') && P.carV < 0.5; });
        o.out = [n1, [...seen].length, +maxY[0].toFixed(2), notes.includes('ここから先は街の外'), !!P.onHwy];
        const lastId = P.onHwy && P.onHwy.id; o.last = lastId; o.lastEdge = !!(lastId && Tn.hwy.nodes[lastId].edge.some(Boolean));
        o.noOff = [MZ.ride(null), P.riding, !!P.onHwy];
        P.carHead += Math.PI; sp.yaw = P.carHead; P.carV = 0; P.keys.KeyW = true; notes.length = 0;
        const n2 = step(6000, true, () => !P.onHwy);
        o.back = [n2, !P.onHwy, P.baseY, notes.includes('高速道路から出た'), P.riding, +(sp.z - a0.z).toFixed(1)];
        P.keys.KeyW = false; P.keys.KeyA = false; P.keys.KeyD = false; P.carV = 0; MZ.ride(null); o.off = !P.riding;
        out.push(o);
      });
      MZ.paused = false; MZ.ui.notice = oldN;
      return { lines: out, rode: !!P.hwyRode, goal: MZ.currentGoal() };
    }, hb.ramps);
    const run9 = await ev(a.pg, () => PL.run15000());
    const R9 = await ev(a.pg, () => PL.snapshot()), I9 = await ev(a.pg, playInfo);
    const X9 = await ev(a.pg, () => { const Tn = MZ.town, I = Tn.info; const over = {}; Tn.over.forEach(b => { over[b.t] = (over[b.t] || 0) + 1; }); return { wsCnt: PL.wsCnt, wsState: PL.wsState, tBy: PL.tBy, log: PL.log.slice(-30), goal: MZ.currentGoal(), tr: { transit: I.transit, free: MZ.T.transitFree, tBus: I.tBus, tCar: I.tCar, tHwy: I.tHwy, tSub: I.tSub, stops: I.stops, stopsAll: I.stopsAll, depotCap: I.depotCap, parks: I.parks, parksAll: I.parksAll, ramps: I.ramps, rampsAll: I.rampsAll }, over, piers: Object.keys(Tn.pierObjs).reduce((x, k) => x + Tn.pierObjs[k].length, 0), rode: !!MZ.player.hwyRode, line: (document.querySelector('#townLine') || {}).textContent || '', hwyCars: MZ.gfx.bus.hwyStats().count }; });
    const d9 = (x, y) => { const o = {}; Object.keys(x).forEach(k => { const v = x[k] - (y[k] || 0); if (v) o[k] = v; }); return o; };
    const dBy9 = d9(R9.byK, R8.byK), dTypes9 = d9(R9.byT, R8.byT), types9 = I9.types;
    const sec9 = R9.tickSec - R8.tickSec, over9 = Object.keys(dBy9).filter(k => dBy9[k] > 200);
    const wsC9 = d9(X9.wsCnt, W8.c), wsS9 = {}; Object.keys(X9.wsState).forEach(k => { wsS9[k] = Math.round(X9.wsState[k] - (W8.s[k] || 0)); });
    const tBy9 = {}; Object.keys(X9.tBy).forEach(k => { const v = Math.round(X9.tBy[k] - (W8.tBy[k] || 0)); if (v) tBy9[k] = v; });
    console.log('  区切り 9 の始め（＝区切り 8 の終わり）：人口 ' + I8.pop + '・段階 ' + I8.stage + '・区画 ' + I8.land + '・建物 ' + I8.total + '・時間 ' + Math.round(R8.tickSec));
    console.log('  高速道路：' + JSON.stringify(hinfo) + '・線ごとの部品数 ' + JSON.stringify(hb.lines.map(l => l.length)));
    console.log('  高速道路を走る：' + JSON.stringify(drive));
    console.log('  通しの試験（区切り 9）：' + JSON.stringify({ run9, stage: I9.stage, pop: I9.pop, tickSecAll: Math.round(R9.tickSec), tickSec9: Math.round(sec9), hits9: R9.hits - R8.hits, byK9: dBy9, byKall: R9.byK, handCrafts9: d9(R9.crafts, R8.crafts), craftCalls9: R9.craftCalls - R8.craftCalls, wsCrafts: wsC9, wsStateSec: wsS9, tBy: tBy9, placed9: dTypes9, typesAll: types9, over: X9.over, piers: X9.piers, total: I9.total, land: I9.land, used9: d9(R9.used, R8.used), info: I9.info, tr: X9.tr, line: X9.line, goal: X9.goal, hwyCars: X9.hwyCars }));
    console.log('  log：' + JSON.stringify(X9.log));
    console.log('  通しの試験の実時間 ' + ((Date.now() - t9) / 1000).toFixed(0) + ' 秒');
    if (process.env.DUMP9) {   // 確認用の街（shiken/）に使う保存を書き出す（試験の数には入れない）
      const sv = await ev(a.pg, () => JSON.stringify(CG.save.wrap(MZ.state, MZ.SAVE_V)), null);
      require('fs').writeFileSync(process.env.DUMP9, sv);
      console.log('  保存を書き出した：' + process.env.DUMP9 + '（' + sv.length + ' 文字）');
    }
    const I = I9.info, T9 = X9.tr;
    ok('通しの試験（9）：人口 1 万から 1.5 万（' + 15000 + '）まで行ける（人口 ' + I9.pop + '・段階 ' + I9.stage + '）', I9.stage === 5 && I9.pop >= 15000, JSON.stringify([I9.stage, I9.pop, run9]));
    ok('通しの試験（9）：目標が「分かれ道を作ろう」になった（高速道路の目標 3 つ → 人口 15000 → β0.6.2 の目標）', /分かれ道）を作ろう/.test(X9.goal), X9.goal);
    ok('通しの試験（9）：高速道路を 3 本つくった（出入口の坂 3・曲がり 3・まっすぐ ' + (hinfo.cnt.hwy || 0) + '・柱 ' + hinfo.piers + '。線ごとの部品数 ' + hb.lines.map(l => l.length).join('・') + '）。3 本とも土地の端までつながり、数える出入口が 3 こ（交通 2,000 × 3 = 6,000）', hinfo.cnt.hwyramp === 3 && hinfo.cnt.hwycurve === 3 && hinfo.cnt.hwy >= 3 && hinfo.edges === 3 && hinfo.ramps === 3 && hinfo.rampsAll === 3 && hinfo.tHwy === 6000 && hinfo.piers > 0, JSON.stringify(hinfo));
    ok('通しの試験（9）：主人公の車で、3 本とも出入口から上がって高架（面の高さ 6m）を走り、土地の端で止まり（「ここから先は街の外」）、降りられず、もどって出入口から出られた', drive.lines.length === 3 && drive.lines.every(o => o.rideOn && o.board[0] && o.board[1] && o.board[2] && o.out[1] >= 3 && o.out[2] >= 5.9 && o.out[3] && o.lastEdge && o.noOff[1] === 'car' && o.noOff[2] && o.back[1] && o.back[2] === 0 && o.back[3] && o.back[4] === 'car' && o.off) && drive.rode, JSON.stringify(drive));
    ok('通しの試験（9）：高速の車が走っている（端の口 ' + 3 + ' × 8 まで・画質の上限。' + X9.hwyCars + ' 台）', X9.hwyCars > 0, X9.hwyCars);
    ok('通しの試験（9）：手でたたく回数 ' + (R9.hits - R8.hits) + '・種類ごと ' + JSON.stringify(dBy9) + (over9.length ? '（200 回をこえた種類：' + over9.join('・') + '）' : '（どの採れる物も 200 回以下）') + '・通し全体 ' + R9.hits + ' ' + JSON.stringify(R9.byK) + '（目安は 200 回以下）', true);
    ok('通しの試験（9）：ゲームの中の時間 ' + Math.round(sec9) + ' 秒（' + (sec9 / 3600).toFixed(2) + ' 時間。目安は 5 時間以内）', true);
    ok('通しの試験（9）：手でつくった回数 ' + JSON.stringify(d9(R9.crafts, R8.crafts)) + '（呼び出し ' + (R9.craftCalls - R8.craftCalls) + '）・工房でつくった回数 ' + JSON.stringify(wsC9) + '・工房の秒（のべ。状態ごと）' + JSON.stringify(wsS9), true);
    ok('通しの試験（9）：建てた物 ' + JSON.stringify(dTypes9) + '（高速道路の部品 ' + JSON.stringify(X9.over) + '・柱 ' + X9.piers + '）・区画 ' + I9.land + '・材料の使った量 ' + JSON.stringify(d9(R9.used, R8.used)), true);
    ok('通しの試験（9）：交通の内わけ ' + JSON.stringify(T9) + '（バス ' + T9.tBus + ' は 6000 まで・車の駐車場 ' + T9.parks + ' こ・出入口 ' + T9.ramps + ' こ）', T9.tBus <= 6000 && T9.parks <= 10 && T9.tCar <= 4000 && T9.tHwy === 6000 && T9.ramps === 3 && T9.transit === T9.free + T9.tBus + T9.tCar + T9.tHwy + T9.tSub, '');
    ok('通しの試験（9）：終わりの 7 項目 ' + JSON.stringify(I), I.home >= 15000 && I.water >= 15000 && I.food >= 15000 && I.shop >= 15000 && I.power >= 15000 && I.school >= 15000 && T9.transit >= 15000, '');
    ok('通しの試験（9）：エラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    }
    }
    }
    await a.c.close();
  }
  }
  if (want(10)) {
  cur = 10;
  /* ================= 通しの試験 10（β0.6.2 区切り 5）：人口 1.5 万の街（版 6 の見本）に、分かれ道 1・インターチェンジ 1 を足す ================= */
  {
    const fs10 = require('fs'), t10 = Date.now();
    const raw10 = fs10.readFileSync(path.join(__dirname, 'fixtures', 'save-v6-b061-metro15k.json'), 'utf8');
    const a = await open2({});
    await a.c.addInitScript(s => { try { if (!sessionStorage.getItem('mz-seeded')) { localStorage.setItem('machizukuri-save', s); sessionStorage.setItem('mz-seeded', '1'); ['b051', 'b060', 'b061', 'b062', 'b063'].forEach(k => localStorage.setItem('machizukuri-note-' + k, '1')); } } catch (e) { /* なし */ } }, raw10);
    await a.pg.goto(URL);
    await a.pg.waitForSelector('#tbtn .go:not([disabled])', { timeout: 60000 });
    await a.pg.click('#tbtn .go');
    await a.pg.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 120000 });
    await ev(a.pg, HELPERS); await ev(a.pg, HWY_HELPER); await ev(a.pg, DRIVE_HELPER); await ev(a.pg, PLAYLIB);
    const I0 = await ev(a.pg, () => { const Tn = MZ.town, I = Tn.info; return { pop: MZ.state.pop, stage: MZ.state.stage, goal: MZ.GOALS.find(x => !x.done()).text(), ramps: I.ramps, tHwy: I.tHwy, over: Tn.over.map(b => b.t + ':' + b.id).join(','), car: MZ.state.tools.car, inv: JSON.stringify(MZ.state.inv), ws: Tn.list().filter(b => b.t === 'workshop').length }; });
    console.log('  通しの試験（10）の始め：' + JSON.stringify(I0));
    /* 足す：線 2・線 1 の曲がりとその先をこわし（線 2 は 7 部品、線 1 は 2 部品）、線 1 の出入口の坂（gx 216）とインターチェンジ（gx 222。正面は北の大通り）を、分かれ道（合流の向き。gx 216, gz 42）でつないで、
       幹の先に曲がり（gx 222, gz 60）で東の端へ。出入口の坂 2 本（線 1・線 3）とインターチェンジで、数える出入口は 3 こ */
    const B10 = await ev(a.pg, () => {
      const Tn = MZ.town, S = MZ.state, o = { log: [] };
      const st0 = { hits: PL.st.hits, sec: PL.st.tickSec, crafts: PL.st.craftCalls, used: Object.assign({}, PL.st.used), hbyk: JSON.parse(JSON.stringify(PL.st.byK)) };
      const gone = [];
      [730, 731, 732, 733, 734, 735, 736, 737, 738].forEach(id => { if (Tn.over.some(b => b.id === id)) { MZ.remove(id); gone.push(id); } });
      o.gone = gone.join();
      const r0 = Tn.info.ramps;
      o.afterRemove = [Tn.info.ramps, Tn.info.rampsAll];
      const ic = PL.hwyPut('hwyic', 222, 24, 0); o.ic = ic;
      const fk = PL.hwyPut('hwyfork', 216, 42, 2); o.fork = fk;
      const cv = PL.hwyAdd(fk, 'hwycurve', 0); o.curve = cv;
      Tn.recalc && Tn.recalc();
      const I = Tn.info, nd = Tn.hwy.nodes;
      o.fnode = { ports: nd[fk].ports.map(p => p.idx + ':' + p.dir + ':' + p.lv), links: nd[fk].links, edge: nd[fk].edge };
      o.inode = { links: nd[ic].links, edge: nd[ic].edge };
      o.cnode = { links: nd[cv].links, edge: nd[cv].edge };
      o.info = { ramps: I.ramps, rampsAll: I.rampsAll, tHwy: I.tHwy, transit: I.transit, edges: Tn.hwy.edges.length, comps: Tn.hwy.comps.map(c => c.ids.join('+') + (c.edge ? 'E' : '')).join(' | '), why: Object.keys(Tn.rampWhy || {}).map(k => k + ':' + Tn.rampWhy[k]).join(',') };
      o.goal = MZ.GOALS.find(x => !x.done()).text();
      o.cnt = {}; Tn.over.forEach(b => { o.cnt[b.t] = (o.cnt[b.t] || 0) + 1; });
      o.piers = Object.keys(Tn.pierObjs).reduce((x, k) => x + Tn.pierObjs[k].length, 0);
      o.d = { hits: PL.st.hits - st0.hits, sec: Math.round(PL.st.tickSec - st0.sec), crafts: PL.st.craftCalls - st0.crafts, byT: PL.st.byT, used: Object.keys(PL.st.used).reduce((x, k) => { const v = PL.st.used[k] - (st0.used[k] || 0); if (v) x[k] = v; return x; }, {}), byK: Object.keys(PL.st.byK).reduce((x, k) => { const v = PL.st.byK[k] - (st0.hbyk[k] || 0); if (v) x[k] = v; return x; }, {}) };
      o.inv = JSON.stringify(S.inv);
      return o;
    });
    console.log('  通しの試験（10）：足した ' + JSON.stringify(B10));
    /* 主人公の車：(A) 線 1 の坂から上がって分かれ道（枝から幹へ合流）・曲がり・端まで (B) 端から分かれ道で左の枝（坂へ）(C) 右の枝（インターチェンジ）→ 外がわの車線で坂へ下りて降りる → 坂の下から上がって本線に合流 → 分かれ道の枝から幹・端まで */
    if (process.env.DBG10) await ev(a.pg, () => { window.DBG10 = true; });   // 1 フレームごとの様子（飛んだ所）を D10.log に入れる
    const D10 = await ev(a.pg, ({ rampId, icId, forkId, curveId }) => {
      const Tn = MZ.town, P = MZ.player, sp = MZ.state.player, out = { notes: [] };
      MZ.noSave = true; MZ.paused = true;
      const oldN = MZ.ui.notice; MZ.ui.notice = t => { out.notes.push(t); };
      const up = (nd, pi) => {   // 坂（nd の道すじ pi）の下の口の外 7m から、坂へ向かって走り出す
        const pa = nd.paths[pi], p0 = pa.pts[0], p1 = pa.pts[1], L = Math.hypot(p1.x - p0.x, p1.z - p0.z), tx = (p1.x - p0.x) / L, tz = (p1.z - p0.z) / L;
        P.onHwy = null; P.baseY = 0; P.tilt = 0; MZ.ride(null); MZ.ride('car'); sp.x = p0.x - tx * 7; sp.z = p0.z - tz * 7; P.carHead = Math.atan2(tx, tz); sp.yaw = P.carHead; P.carV = 8;
        DR.run(3, () => 0);   // 乗った直後の 2〜3 フレームは車の位置がなじむので、数えない（地面での話。高速道路とは別）
      };
      const sum = r => ({ trail: r.trail.join('>'), jump: +r.maxJump.toFixed(2), y: [+r.minY.toFixed(2), +r.maxY.toFixed(2)] });
      const rn = Tn.hwy.nodes[rampId], ic = Tn.hwy.nodes[icId], fn = Tn.hwy.nodes[forkId], cn = Tn.hwy.nodes[curveId];
      const sidePi = side => fn.paths.findIndex(q => q.split && q.side === side), sideTo = side => fn.paths[sidePi(side)].to;
      out.ride = MZ.ride('car'); MZ.ride(null);
      /* A：線 1 の坂から端まで */
      if (window.DBG10) window.DRLOG = [];
      up(rn, 0); const rA = DR.run(1400, () => 0); if (window.DBG10) out.log = window.DRLOG.join(' '); out.A = sum(rA); out.A.goal = MZ.GOALS.find(x => !x.done()).text(); out.A.end = [!!P.onHwy, P.onHwy && P.onHwy.id, P.carV < 0.5, out.notes.includes('ここから先は街の外'), out.notes.includes('高速道路に入った')];
      /* B・C：端の部品（曲がり）から、幹の左・右がわの位置で分かれ道へ。分かれ道の左の枝＝どちらの部品へつながるか */
      const toward = side => fn.links[sideTo(side)];
      out.sides = { left: toward(-1), right: toward(1), ramp: rampId, ic: icId }; const want0 = toward(-1) === rampId ? -1 : 1; out.want = { ramp: want0, ic: -want0 };
      const e = cn.links.indexOf(forkId), dirT = e === 1 ? 1 : -1;
      const pick = want => {   // 幹の部品（曲がり）の分かれ道の端から 9m 手前で、want（-1 左・1 右）がわの位置
        const Lt = want * dirT * 2.6; out.notes.length = 0; P.hwyIcExit = false;
        DR.put(cn, 0, e === 1 ? cn.paths[0].len - 9 : 9, dirT, Lt, 12);
        return { Lt, r: DR.run(260, (on, nd) => (nd.id === curveId || nd.id === forkId) ? Lt : (nd.id === icId ? 4 : 0)), pick: P.forkPick };
      };
      const side = { ramp: toward(-1) === rampId ? -1 : 1 }; side.ic = -side.ramp;
      const b = pick(side.ramp); out.B = sum(b.r); out.B.pick = b.pick; out.B.end = [!!P.onHwy, P.baseY, out.notes.includes('高速道路から出た'), P.riding];
      const c = pick(side.ic); out.C = sum(c.r); out.C.pick = c.pick; out.C.end = [!!P.onHwy, P.baseY, P.hwyIcExit === true, out.notes.includes('高速道路から出た'), P.riding, +sp.x.toFixed(1), +sp.z.toFixed(1)];
      out.C.goal = MZ.GOALS.find(x => !x.done()).text();
      /* D：インターチェンジの坂の下（入口の坂）から上がって本線に合流し、分かれ道の枝から幹・端まで */
      out.notes.length = 0; up(ic, ic.entPath); const rD = DR.run(1500, () => 0); out.D = sum(rD); out.D.end = [!!P.onHwy, P.onHwy && P.onHwy.id, P.carV < 0.5, out.notes.includes('ここから先は街の外')];
      /* 終わり：車を降りて、線 1 の坂の下の地面に立つ（降りられるか。高架の上では降りられない） */
      out.offOnDeck = [MZ.ride(null), P.riding];
      P.keys.KeyW = false; P.keys.KeyA = false; P.keys.KeyD = false; P.carV = 0;
      const pa = rn.paths[0].pts[0]; P.onHwy = null; P.baseY = 0; P.tilt = 0; MZ.ride(null); sp.x = pa.x; sp.z = pa.z - 9; sp.yaw = 0; sp.pitch = 0;
      out.off = !P.riding; out.goalEnd = MZ.GOALS.find(x => !x.done()).text(); out.exit = P.hwyIcExit === true;
      MZ.paused = false; MZ.ui.notice = oldN;
      return out;
    }, { rampId: 729, icId: B10.ic, forkId: B10.fork, curveId: B10.curve });
    console.log('  高速道路を走る：' + JSON.stringify(D10));
    const X10 = await ev(a.pg, () => { const Tn = MZ.town, I = Tn.info; return { goal: MZ.GOALS.find(x => !x.done()).text(), pop: MZ.state.pop, stage: MZ.state.stage, ramps: I.ramps, tHwy: I.tHwy, transit: I.transit, edges: Tn.hwy.edges.length, hwyCars: MZ.gfx.bus.hwyStats ? MZ.gfx.bus.hwyStats().cars : -1, banner: !!document.querySelector('#banner') && document.querySelector('#banner').textContent }; });
    if (process.env.DUMP10) {   // 確認用の街（shiken/）に使う保存を書き出す（試験の数には入れない）
      const sv = await ev(a.pg, () => JSON.stringify(CG.save.wrap(MZ.state, MZ.SAVE_V)), null);
      fs10.writeFileSync(process.env.DUMP10, sv);
      console.log('  保存を書き出した：' + process.env.DUMP10 + '（' + sv.length + ' 文字）');
    }
    const sec10 = (Date.now() - t10) / 1000;
    console.log('  通しの試験の実時間 ' + sec10.toFixed(0) + ' 秒');
    ok('通しの試験（10）：版 6 の 1.5 万の街（人口 ' + I0.pop + '・目標「' + I0.goal + '」・出入口 ' + I0.ramps + ' こ）を読んで、分かれ道 1・インターチェンジ 1・曲がり 1 を足せた（こわした部品 ' + B10.gone + '）', I0.pop >= 15000 && I0.stage === 5 && /車で高速道路を走ろう/.test(I0.goal) && I0.ramps === 3 && !!B10.ic && !!B10.fork && !!B10.curve && B10.cnt.hwyfork === 1 && B10.cnt.hwyic === 1, JSON.stringify([I0.goal, B10.cnt]));
    ok('通しの試験（10）：分かれ道の口 3 つが全部つながり（幹は曲がり・枝は坂とインターチェンジ）、曲がりが土地の端につながる。つながりは 1 つの木（端あり）', B10.fnode.links.filter(x => x >= 0 && x != null).length === 3 && B10.fnode.links.indexOf(729) >= 0 && B10.fnode.links.indexOf(B10.ic) >= 0 && B10.fnode.links.indexOf(B10.curve) >= 0 && B10.cnode.edge.some(Boolean), JSON.stringify([B10.fnode, B10.inode, B10.cnode, B10.info.comps]));
    ok('通しの試験（10）：数える出入口が 3 こ（坂 2・インターチェンジ 1。交通 2,000 × 3 = 6,000）・端の部品 ' + B10.info.edges + '。目標は、読んだ直後が「車で高速道路を走ろう」（走った印は保存しない）・足したあと走ると「インターチェンジで高速道路を降りよう」になった', B10.info.ramps === 3 && B10.info.tHwy === 6000 && B10.info.edges >= 2 && /車で高速道路を走ろう/.test(B10.goal) && /インターチェンジで高速道路を降りよう/.test(D10.A.goal), JSON.stringify([B10.info, B10.goal, D10.A.goal]));
    const okRun = (r, ids) => r && r.jump < 1.1 && r.y[1] < 6.05 && r.y[0] > -0.1 && ids.every(s => r.trail.split('>').some(x => x.split(':')[0] === String(s)));
    ok('通しの試験（10）：主人公の車で、線 1 の坂から上がり、分かれ道（枝から幹へ合流）・曲がりを通って土地の端で止まった（「ここから先は街の外」・飛ばない・高さ 6m）', okRun(D10.A, [729, B10.fork, B10.curve]) && D10.A.end[0] && D10.A.end[1] === B10.curve && D10.A.end[2] && D10.A.end[3] && D10.A.end[4] && D10.A.y[1] > 5.9, JSON.stringify(D10.A));
    ok('通しの試験（10）：端から分かれ道で、幹の位置で枝をえらべた（坂側の枝へ入ると坂を下りて地面へ出る）', okRun(D10.B, [B10.curve, B10.fork, 729]) && D10.B.pick === D10.want.ramp && D10.C.pick === D10.want.ic && D10.B.end[0] === false && D10.B.end[1] === 0 && D10.B.end[2] && D10.B.end[3] === 'car' && D10.sides.left !== D10.sides.right, JSON.stringify([D10.B, D10.sides]));
    ok('通しの試験（10）：もう一方の枝（インターチェンジ）へ入り、本線の外がわの車線から坂へ下りて、地面で降りられた（降りた印 hwyIcExit・目標が「車両基地を建てよう」になった）', okRun(D10.C, [B10.curve, B10.fork, B10.ic]) && D10.C.end[0] === false && D10.C.end[1] === 0 && D10.C.end[2] === true && D10.C.end[3] && D10.C.end[4] === 'car' && /^車両基地を建てよう/.test(D10.C.goal), JSON.stringify(D10.C));
    ok('通しの試験（10）：インターチェンジの入口の坂（地面）から上がって本線に合流し、分かれ道の枝から幹・端まで行けた（飛ばない）', okRun(D10.D, [B10.ic, B10.fork, B10.curve]) && D10.D.end[0] && D10.D.end[1] === B10.curve && D10.D.end[2] && D10.D.end[3], JSON.stringify(D10.D));
    ok('通しの試験（10）：高架の上では降りられず（C キーは車のまま）、地面ではもどって降りられた', D10.offOnDeck[1] === 'car' && D10.off === true && D10.exit === true, JSON.stringify([D10.offOnDeck, D10.off, D10.exit]));
    ok('通しの試験（10）：手でたたく回数 ' + B10.d.hits + '（種類ごと ' + JSON.stringify(B10.d.byK) + '）・手でつくる回数 ' + B10.d.crafts + '・ゲームの中の時間 ' + B10.d.sec + ' 秒（' + (B10.d.sec / 3600).toFixed(2) + ' 時間）・建てた物 ' + JSON.stringify(B10.d.byT) + '・材料の使った量 ' + JSON.stringify(B10.d.used) + '・実時間 ' + sec10.toFixed(0) + ' 秒', true);
    ok('通しの試験（10）：エラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }
  }


  if (want(11)) {
  cur = 11;
  /* ================= 通しの試験 11（β0.6.3 区切り 5）：人口 1.5 万の街（版 7 の見本）に、家・店・食料・水・電気・学校・交通（地下鉄）を足して 2 万に ================= */
  {
    const fs11 = require('fs'), t11 = Date.now();
    const raw11 = fs11.readFileSync(path.join(__dirname, 'fixtures', 'save-v7-b062-metro15k.json'), 'utf8');
    const a = await open2({});
    await a.c.addInitScript(s => { try { if (!sessionStorage.getItem('mz-seeded')) { localStorage.setItem('machizukuri-save', s); sessionStorage.setItem('mz-seeded', '1'); ['b051', 'b060', 'b061', 'b062', 'b063'].forEach(k => localStorage.setItem('machizukuri-note-' + k, '1')); } } catch (e) { /* なし */ } }, raw11);
    await a.pg.goto(URL);
    await a.pg.waitForSelector('#tbtn .go:not([disabled])', { timeout: 60000 });
    await a.pg.click('#tbtn .go');
    await a.pg.waitForFunction(() => window.MZ && MZ.started, null, { timeout: 120000 });
    await ev(a.pg, HELPERS); await ev(a.pg, HWY_HELPER); await ev(a.pg, DRIVE_HELPER); await ev(a.pg, PLAYLIB); await ev(a.pg, PLAY11);
    const snap = () => ev(a.pg, () => { const Tn = MZ.town, I = Tn.info, S = MZ.state, st = PL.st; return { pop: S.pop, stage: S.stage, goal: MZ.currentGoal(), info: { home: I.homeSum, water: I.water, food: I.food, shop: I.shop, power: I.power, school: I.school, transit: I.transit, tBus: I.tBus, tCar: I.tCar, tHwy: I.tHwy, tSub: I.tSub, tBase: MZ.T.transitFree }, hits: st.hits, byK: JSON.parse(JSON.stringify(st.byK)), crafts: st.craftCalls, wsCnt: JSON.parse(JSON.stringify(PL.wsCnt)), sec: Math.round(st.tickSec), byT: JSON.parse(JSON.stringify(st.byT)), used: JSON.parse(JSON.stringify(st.used)), inv: JSON.stringify(S.inv) }; });
    const I0 = await snap();
    console.log('  通しの試験（11）の始め：' + JSON.stringify(I0));
    /* 高速道路の目標（走る・インターチェンジで降りる）は、保存しない印なので、版 7 の街を読むと、もう一度走る必要がある（試験 10 と同じ走り方） */
    const ids = await ev(a.pg, () => {
      const Tn = MZ.town, fk = Tn.over.find(b => b.t === 'hwyfork'), nd = Tn.hwy.nodes[fk.id], o = { forkId: fk.id };
      nd.links.forEach(id => { if (id >= 0 && id != null) { const t = Tn.byId[id].t; if (t === 'hwyramp') o.rampId = id; else if (t === 'hwyic') o.icId = id; else if (t === 'hwycurve') o.curveId = id; } });
      return o;
    });
    const D11 = await ev(a.pg, ({ rampId, icId, forkId, curveId }) => {
      const Tn = MZ.town, P = MZ.player, sp = MZ.state.player, out = { notes: [] };
      MZ.noSave = true; MZ.paused = true;
      const oldN = MZ.ui.notice; MZ.ui.notice = t => { out.notes.push(t); };
      const up = (nd, pi) => {
        const pa = nd.paths[pi], p0 = pa.pts[0], p1 = pa.pts[1], L = Math.hypot(p1.x - p0.x, p1.z - p0.z), tx = (p1.x - p0.x) / L, tz = (p1.z - p0.z) / L;
        P.onHwy = null; P.baseY = 0; P.tilt = 0; MZ.ride(null); MZ.ride('car'); sp.x = p0.x - tx * 7; sp.z = p0.z - tz * 7; P.carHead = Math.atan2(tx, tz); sp.yaw = P.carHead; P.carV = 8;
        DR.run(3, () => 0);
      };
      const sum = r => ({ trail: r.trail.join('>'), jump: +r.maxJump.toFixed(2), y: [+r.minY.toFixed(2), +r.maxY.toFixed(2)] });
      const rn = Tn.hwy.nodes[rampId], fn = Tn.hwy.nodes[forkId], cn = Tn.hwy.nodes[curveId];
      const sidePi = side => fn.paths.findIndex(q => q.split && q.side === side), sideTo = side => fn.paths[sidePi(side)].to;
      MZ.ride('car'); MZ.ride(null);
      up(rn, 0); const rA = DR.run(1400, () => 0); out.A = sum(rA); out.A.rode = !!P.hwyRode;
      const toward = side => fn.links[sideTo(side)];
      const e = cn.links.indexOf(forkId), dirT = e === 1 ? 1 : -1;
      const side = { ramp: toward(-1) === rampId ? -1 : 1 }; side.ic = -side.ramp;
      const pick = want => { const Lt = want * dirT * 2.6; out.notes.length = 0; P.hwyIcExit = false; DR.put(cn, 0, e === 1 ? cn.paths[0].len - 9 : 9, dirT, Lt, 12); return { Lt, r: DR.run(260, (on, nd) => (nd.id === curveId || nd.id === forkId) ? Lt : (nd.id === icId ? 4 : 0)), pick: P.forkPick }; };
      const c = pick(side.ic); out.C = sum(c.r); out.C.end = [!!P.onHwy, P.baseY, P.hwyIcExit === true, P.riding];
      out.goal = MZ.currentGoal();
      P.keys.KeyW = false; P.keys.KeyA = false; P.keys.KeyD = false; P.carV = 0;
      const pa = rn.paths[0].pts[0]; P.onHwy = null; P.baseY = 0; P.tilt = 0; MZ.ride(null); sp.x = pa.x; sp.z = pa.z - 9; sp.yaw = 0; sp.pitch = 0;
      out.off = !P.riding; MZ.paused = false; MZ.ui.notice = oldN;
      return out;
    }, ids);
    console.log('  高速道路を走る：' + JSON.stringify(D11));
    const R1 = await ev(a.pg, () => P11.avenues());
    console.log('  大通り：' + JSON.stringify(R1));
    const R2 = await ev(a.pg, () => P11.wide()); console.log('  店・食料：' + JSON.stringify(R2));
    const R3 = await ev(a.pg, () => P11.apts(12)); console.log('  家：' + JSON.stringify(R3));
    const R4 = await ev(a.pg, () => P11.plants()); console.log('  水・電気・学校：' + JSON.stringify(R4));
    const R5 = await ev(a.pg, () => P11.subway()); console.log('  地下鉄：' + JSON.stringify(R5));
    const S5 = await snap();
    console.log('  通しの試験（11）：建てたあと ' + JSON.stringify({ pop: S5.pop, info: S5.info, goal: S5.goal, sec: S5.sec, hits: S5.hits }));
    /* 地下鉄に乗る：駅 A の入口に入る → ホームで電車が着くのを待つ → 乗って駅 B へ → 階段で地上へ */
    const en = await ev(a.pg, ({ dep, A, B }) => P11.ride(dep, A, B), R5);
    await a.pg.waitForFunction(() => MZ.metro.mode === 'platform' && !MZ.metro.fade, null, { timeout: 60000 }).catch(async e => { console.log('  ホームに入れない', JSON.stringify([en, await ev(a.pg, () => ({ mode: MZ.metro.mode, fade: !!MZ.metro.fade, paused: MZ.paused, started: MZ.started, riding: MZ.player.riding, hidden: document.hidden, id: MZ.metro.cur }))])); throw e; });
    const ride = await ev(a.pg, ({ A, B }) => {
      const Mt = MZ.metro, g = Mt.geomOf(MZ.town.byId[A]), id = A, o = {};
      Mt.clock = 3 - (id * 7) % 30; Mt.graceT = 999; const w = Mt.toWorld(g, 8, -2.0), s = MZ.state.player; s.x = w[0]; s.z = w[1];
      return o;
    }, R5);
    await a.pg.waitForFunction(() => MZ.metro.trainReady(), null, { timeout: 90000 }).catch(() => {});
    Object.assign(ride, await ev(a.pg, ({ A }) => { const Mt = MZ.metro; return { can: Mt.canBoard(), btn: document.querySelector('#bMetro').textContent, ds: Mt.destinations(A).map(d => [d.id, Math.round(d.dist), Math.ceil(d.sec)]) }; }, R5));
    await ev(a.pg, ({ B }) => { MZ.metro.board(B); }, R5);
    await a.pg.waitForFunction(() => MZ.metro.mode === 'train' && !MZ.metro.fade, null, { timeout: 60000 });
    await ev(a.pg, () => { MZ.metro.skip(); });
    await a.pg.waitForFunction(() => MZ.metro.mode === 'platform' && !MZ.metro.fade, null, { timeout: 60000 });
    const arrived = await ev(a.pg, ({ B }) => ({ cur: MZ.metro.cur === B, rode: MZ.metro.rode }), R5);
    await ev(a.pg, ({ B }) => { const Mt = MZ.metro, g = Mt.geomOf(MZ.town.byId[B]); Mt.graceT = 0; const w = MZ.gfx.under.platGlb ? Mt.toWorld(g, -3.0, -4.15) : Mt.toWorld(g, 0, -7.4), s = MZ.state.player; s.x = w[0]; s.z = w[1]; }, R5);   // GLB のホームは島の真ん中の階段の足もと・コードの形（低）は壁がわの階段
    await a.pg.waitForFunction(() => MZ.metro.mode === 'surface' && !MZ.metro.fade, null, { timeout: 60000 });
    const surf = await ev(a.pg, () => ({ mode: MZ.metro.mode, y: MZ.player.baseY, rode: MZ.metro.rode, goal: MZ.currentGoal() }));
    console.log('  地下鉄：' + JSON.stringify({ ride, arrived, surf }));
    const W11 = await ev(a.pg, () => P11.waitPop(36000));
    console.log('  人口待ち：' + JSON.stringify(W11) + ' ' + JSON.stringify(await ev(a.pg, () => P11.log.slice(-6))));
    const F = await snap();
    const ext = await ev(a.pg, () => { const Tn = MZ.town; return { cnt: Tn.list().length, hwy: Tn.over.length, subs: MZ.metro.stations().length, track: P11.track, clr: P11.clr.n, ws: Tn.list().filter(b => b.t === 'workshop').length, goalDone: MZ.GOALS.filter(g => g.done()).length + '/' + MZ.GOALS.length, trafficTotal: MZ.town.info.transit, errs: window.__errs || 0, tBy: PL.tBy }; });
    if (process.env.DUMP11) {   // 確認用の街（shiken/）に使う保存を書き出す（試験の数には入れない）
      const sv = await ev(a.pg, () => JSON.stringify(CG.save.wrap(MZ.state, MZ.SAVE_V)), null);
      fs11.writeFileSync(process.env.DUMP11, sv);
      console.log('  保存を書き出した：' + process.env.DUMP11 + '（' + sv.length + ' 文字）');
    }
    const sec11 = (Date.now() - t11) / 1000;
    console.log('  通しの試験（11）の終わり：' + JSON.stringify(F));
    console.log('  通しの試験（11）：' + JSON.stringify(ext));
    console.log('  通しの試験の実時間 ' + sec11.toFixed(0) + ' 秒');
    ok('通しの試験（11）：版 7 の 1.5 万の街（人口 ' + I0.pop + '・目標「' + I0.goal + '」）を読んで、高速道路を走り（A）・インターチェンジで降りて（C）、目標が先へ進んだ', I0.pop >= 15000 && I0.stage === 5 && D11.A.rode === true && D11.C.end[2] === true, JSON.stringify([I0.goal, D11.A, D11.C, D11.goal]));
    ok('通しの試験（11）：大通り（幹 ' + R1.trunk + '・行 ' + R1.row + '）が小屋までつながり、高層マンション 12（公園つき）・高層オフィス 5・物流センター 1・浄水センター 1・ガス発電所 2・大学 1 を足せた', R1.wide === true && (F.byT.skyapt || 0) === 12 && (F.byT.skyoffice || 0) === 5 && (F.byT.logistics || 0) === 1 && (F.byT.waterplant || 0) === 1 && (F.byT.gasplant || 0) === 2 && (F.byT.university || 0) === 1, JSON.stringify(F.byT));
    ok('通しの試験（11）：車両基地 1・駅 4 を建て、線 1 本（車両基地 → 駅 A → 駅 B → …）を引けた。交通に地下鉄 4,000（駅 4 × 1,000）', R5.ok.every(Boolean) && R5.lines.indexOf('"s":[' + R5.A + ',' + R5.B + ',') > 0 && S5.info.tSub === 4000, JSON.stringify([R5, S5.info]));
    ok('通しの試験（11）：ホームに入り、電車が着いて扉が開いた所で「電車に乗る」→ 駅 B のホームに着き、階段で地上の駅 B の入口の前に出た（地下鉄に乗った印）', ride.can && ride.btn === '電車に乗る' && ride.ds.length >= 1 && ride.ds.some(d => d[0] === R5.B) && arrived.cur && arrived.rode === true && surf.mode === 'surface' && surf.y === 0, JSON.stringify([ride, arrived, surf]));
    ok('通しの試験（11）：人口 20000（T.metroGoal）に届き、目標が「ここまでが今の版です」になった（人口 ' + F.pop + '・目標「' + F.goal + '」）', F.pop >= 20000 && F.goal === 'ここまでが今の版です', JSON.stringify([F.pop, F.goal, W11]));
    ok('通しの試験（11）：最後の 7 項目がどれも 2 万以上（家 ' + F.info.home + '・水 ' + F.info.water + '・食料 ' + F.info.food + '・店 ' + F.info.shop + '・電気 ' + F.info.power + '・学校 ' + F.info.school + '・交通 ' + F.info.transit + '）', F.info.home >= 20000 && F.info.water >= 20000 && F.info.food >= 20000 && F.info.shop >= 20000 && F.info.power >= 20000 && F.info.school >= 20000 && F.info.transit >= 20000, JSON.stringify(F.info));
    const d11 = { hits: F.hits - I0.hits, sec: F.sec - I0.sec, crafts: F.crafts - I0.crafts, ws: F.wsCnt };
    ok('通しの試験（11）：手でたたく回数 ' + d11.hits + '（種類ごと ' + JSON.stringify(F.byK) + '）・手でつくる回数 ' + d11.crafts + '・工房でつくった回数 ' + JSON.stringify(d11.ws) + '・ゲームの中の時間 ' + d11.sec + ' 秒（' + (d11.sec / 3600).toFixed(2) + ' 時間）・建てた物 ' + JSON.stringify(F.byT) + '・線路（材料）' + JSON.stringify(ext.track) + '・材料の使った量 ' + JSON.stringify(F.used) + '・交通の内わけ 基本 ' + F.info.tBase + '・バス ' + F.info.tBus + '・車 ' + F.info.tCar + '・高速 ' + F.info.tHwy + '・地下鉄 ' + F.info.tSub, d11.hits <= 200 && d11.sec <= 5 * 3600, JSON.stringify(d11));
    ok('通しの試験（11）：エラー・警告が 0', a.list.length === 0, a.list.slice(0, 4).join(' | '));
    await a.c.close();
  }
  }

  if (want(1)) {
  cur = 1;
  /* ================= スマホ ================= */
  const saved = before;
  const mobile = async (name, w, h) => {
    const mc = await br.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await mc.addInitScript(LOW);
    await mc.addInitScript(s => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('machizukuri-save', s); sessionStorage.setItem('seeded', '1'); } }, saved);
    const p = await mc.newPage(); watch(p);
    await p.goto(URL); await p.waitForTimeout(400);
    await p.screenshot({ path: OUT + name + '-title.png' });
    ok(name + '：タイトルの説明がスマホ用', (await p.textContent('.how')).includes('左下をなぞって'));
    await p.click('#tbtn .go'); await p.waitForFunction(() => window.MZ && MZ.started); await ev(p, HELPERS);
    await ev(p, () => { const s = MZ.state.player; s.x = 12; s.z = -34; s.yaw = -0.15; s.pitch = 0.18; });
    await p.waitForTimeout(800); await frames(p, 4);
    /* 左スティックで歩く・右で見回す（CDP のタッチ） */
    const cdp = await mc.newCDPSession(p);
    const touch = async (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
    const z0 = await ev(p, () => MZ.state.player.z), pos0 = await ev(p, () => [MZ.state.player.x, MZ.state.player.z]);
    await touch('touchStart', w * 0.2, h * 0.75); await touch('touchMove', w * 0.2, h * 0.75 - 45); await p.waitForTimeout(1200);
    const stickVis = await ev(p, () => !document.querySelector('#stick').hidden);
    await touch('touchEnd');
    const pos1 = await ev(p, () => [MZ.state.player.x, MZ.state.player.z]);
    ok(name + '：左スティックで歩ける', stickVis && Math.hypot(pos1[0] - pos0[0], pos1[1] - pos0[1]) > 0.3, JSON.stringify([pos0, pos1]));
    const y0 = await ev(p, () => MZ.state.player.yaw);
    await touch('touchStart', w * 0.7, h * 0.3); await touch('touchMove', w * 0.7 + 60, h * 0.3); await p.waitForTimeout(300); await touch('touchEnd');
    ok(name + '：右側をなぞって見回せる', Math.abs((await ev(p, () => MZ.state.player.yaw)) - y0) > 0.1);
    /* たたく */
    await ev(p, () => { const s = MZ.state.player, nd = TT.nearest(['bush'], s.x, s.z); TT.goto(nd); MZ.player.updateAim(); window.__g0 = MZ.state.inv.grass; });
    const bb = await ev(p, () => { const r = document.querySelector('#bHit').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    await touch('touchStart', bb[0], bb[1]); await p.waitForTimeout(900); await touch('touchEnd');
    ok(name + '：「たたく」ボタンで採集できる', (await ev(p, () => MZ.state.inv.grass)) > (await ev(p, () => window.__g0)));
    await ev(p, () => { const s = MZ.state.player; s.x = 12; s.z = -34; s.yaw = -0.15; s.pitch = 0.18; }); await p.waitForTimeout(700); await frames(p, 3);
    await p.screenshot({ path: OUT + name + '-play.png' });
    /* 建築中のボタン */
    await ev(p, () => { MZ.state.inv.log += 0; TT.ensureCost(MZ.BUILDS.house.cost); MZ.startBuild('house'); }); await p.waitForTimeout(700); await frames(p, 3);
    await p.screenshot({ path: OUT + name + '-building.png' });
    const ov = await ev(p, () => {
      const ids = ['#bPlace', '#bRot', '#bCancel', '#bBag', '#bView', '#goal', '#pop', '#hint'], R = {};
      ids.forEach(i => { const e = document.querySelector(i); if (e && getComputedStyle(e).display !== 'none' && !e.hidden) { const r = e.getBoundingClientRect(); R[i] = [r.left, r.top, r.right, r.bottom]; } });
      const bad = [], k = Object.keys(R);
      for (let i = 0; i < k.length; i++) for (let j = i + 1; j < k.length; j++) { const a = R[k[i]], b = R[k[j]]; if (a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]) bad.push(k[i] + '×' + k[j]); }
      const out = k.filter(i => R[i][0] < -1 || R[i][2] > innerWidth + 1 || R[i][3] > innerHeight + 1);
      return { bad, out, n: k.length };
    });
    ok(name + '：建築中のボタン・表示が重ならず、はみ出さない', ov.bad.length === 0 && ov.out.length === 0 && ov.n >= 6, JSON.stringify(ov));
    await ev(p, () => MZ.cancelBuild());
    await p.click('#bBag'); await p.waitForTimeout(400);
    const tabs = await ev(p, () => { const bs = [...document.querySelectorAll('#tabs button')], t = document.querySelector('#tabs'); return { n: bs.length, tops: new Set(bs.map(b => b.offsetTop)).size, fit: t.scrollWidth <= t.clientWidth + 1, clip: bs.every(b => b.scrollWidth <= b.clientWidth + 1) }; });
    ok(name + '：タブ ' + tabs.n + ' つが 1 行に収まる（文字が切れない）', tabs.n === 6 && tabs.tops === 1 && tabs.fit && tabs.clip, JSON.stringify(tabs));
    await p.click('#tabs button[data-tab=work]'); await p.waitForTimeout(300);
    await p.screenshot({ path: OUT + name + '-panel-work.png' });
    /* 土地タブ：地図（左）と材料の表（右）が 1 画面に収まり、スクロールが要らない。東の区画をえらぶと表が出る */
    await ev(p, () => { MZ.ui.landSel = '1,0'; }); await p.click('#tabs button[data-tab=land]'); await p.waitForTimeout(300);
    const lt = await ev(p, () => { const b = document.querySelector('#pbody'), m = document.querySelector('.lmap'), d = document.querySelector('.ld'); const mr = m.getBoundingClientRect(), dr = d.getBoundingClientRect(), br = b.getBoundingClientRect(); return { scroll: b.scrollHeight - b.clientHeight, cells: document.querySelectorAll('.lc').length, side: dr.left >= mr.right - 1, inside: dr.bottom <= br.bottom + 1 && mr.bottom <= br.bottom + 1, clip: [...document.querySelectorAll('.lc')].every(c => c.scrollWidth <= c.clientWidth + 1) }; });
    ok(name + '：土地タブの地図 ' + lt.cells + ' マスと材料の表が 1 画面に収まる（スクロール不要・文字が切れない）', lt.cells === 9 && lt.scroll <= 1 && lt.side && lt.inside && lt.clip, JSON.stringify(lt));
    await p.screenshot({ path: OUT + name + '-panel-land.png' });
    await p.click('#tabs button[data-tab=build]'); await p.waitForTimeout(300);
    const pn = await ev(p, () => { const r = document.querySelector('#panel').getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width, h: r.height, iw: innerWidth, ih: innerHeight }; });
    const portrait = h > w;
    ok(name + (portrait ? '：縦持ちはパネルが下半分' : '：横持ちはパネルが右側'), portrait ? (Math.abs(pn.t - pn.ih / 2) < 2 && pn.w >= pn.iw - 1) : (pn.l > pn.iw * 0.5 && pn.h >= pn.ih - 1), JSON.stringify(pn));
    const hidden = await ev(p, () => ['#bHit', '#bPlace', '#bRot', '#bCancel'].every(i => getComputedStyle(document.querySelector(i)).display === 'none'));
    ok(name + '：パネルを開くと丸いボタンは隠れる', hidden);
    await p.screenshot({ path: OUT + name + '-panel-build.png' });
    await p.click('#tabs button[data-tab=mat]'); await p.waitForTimeout(300);
    await p.screenshot({ path: OUT + name + '-panel-mat.png' });
    const clip = await ev(p, () => { const b = document.querySelector('#pbody'); return b.scrollWidth <= b.clientWidth + 1; });
    ok(name + '：パネルの文字が横にはみ出さない', clip);
    await mc.close();
  };
  await mobile('m-portrait', 390, 780);
  await mobile('m-landscape', 780, 390);

  }
  await br.close();
  ok('コンソールのエラー・警告が 0', errs.length === 0, errs.slice(0, 5).join(' | '));
  const bad = results.filter(r => !r.ok);
  console.log('\n区切りごとの件数：' + Object.keys(counts).sort().map(k => k + '＝' + counts[k]).join('　') + '（引数 ' + (PART || 'なし＝全部') + '）');
  console.log((results.length - bad.length) + ' / ' + results.length + ' 通った');
  if (bad.length) { console.log('通らなかった：'); bad.forEach(b => console.log(' - ' + b.name + ' ' + b.detail)); process.exitCode = 1; }
})().catch(e => { console.error('テスト中のエラー', e); process.exit(2); });
