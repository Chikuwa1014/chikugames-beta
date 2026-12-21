/* 荒野開拓記（仮） — 画面（HUD・つぎの目標・パネル・お知らせ）と、作る（クラフト） */
(function () {
  const MZ = window.MZ, T = MZ.T;
  const $ = s => document.querySelector(s);
  const U = MZ.ui = { open: false, modal: false, dirty: true, tab: 'inv', acc: 0, sig: '' };
  MZ.paused = false;

  /* ---------- つぎの目標（上から見て、最初に満たしていない 1 行） ---------- */
  const inv = k => MZ.state.inv[k], tl = k => MZ.state.tools[k], has = t => MZ.town.has(t);
  /* done：その目標を満たしているか。先へ進むと減る物（ロープ・原木など）は、
     「使ったあとの姿」も満たしているとみなす（すでに満たしている目標は飛ばす） */
  const CITY_KEYS = ['avenue', 'tower', 'office', 'waterworks', 'market', 'bigpower', 'highschool', 'busstop', 'depot'];
  const roped = () => inv('rope') >= 1 || tl('pick') >= 2 || tl('axe') >= 2 || has('house') || has('well');
  MZ.GOALS = [
    { done: () => inv('grass') >= 3 || roped(), text: () => '草むらをたたいて草を 3 つ集めよう（' + inv('grass') + '／3）' },
    { done: roped, text: () => '草 3 つでロープを作ろう（「持ち物」→「材料」）' },
    { done: () => inv('log') >= 4 || has('bench'), text: () => '木を切って原木を 4 つ集めよう（' + inv('log') + '／4）' },
    { done: () => has('bench'), text: () => '石を 2 つ集めて、作業台を建てよう（「持ち物」→「建てる」→ 作業台。石 ' + inv('stone') + '／2）' },
    { done: () => tl('pick') >= 2, text: () => '作業台の近くで石のつるはしを作ろう（「持ち物」→「道具」）' },
    { done: () => MZ.town.info.roads > 0, text: () => '小屋から土の道をのばそう（「持ち物」→「建てる」→ 土の道）' },
    { done: () => MZ.town.info.homeSum > 0, text: () => '板を作って（「材料」）、道に面した所に木の家を建てよう（「建てる」）' },
    { done: () => has('well'), text: () => '井戸を建てよう（「持ち物」→「建てる」→ 井戸）' },
    { done: () => has('field'), text: () => '畑をつくろう（「持ち物」→「建てる」→ 畑）' },
    { done: () => MZ.town.info.come > 0 && MZ.state.pop >= MZ.town.info.come, text: () => '移住者を待とう（家・水・食料のいちばん少ない数まで来る）' },
    { done: () => has('kiln'), text: () => '粘土を掘ってかまどを建てよう（「建てる」→ かまど）' },
    { done: () => has('furnace'), text: () => 'れんがを作って（「材料」）炉を建てよう（「建てる」→ 炉）' },
    { done: () => inv('ingot') >= 1 || tl('axe') >= 3 || tl('pick') >= 3, text: () => '鉄の鉱脈を掘って、炉の近くで鉄インゴットを作ろう（「材料」）' },
    { done: () => MZ.state.stage >= 1, text: () => '人口 10 で集落にしよう（家・井戸・畑をふやす）（人口 ' + MZ.state.pop + '／10）' },
    { done: () => has('lumber'), text: () => 'きこり小屋を建てよう（「建てる」→ きこり小屋）' },
    { done: () => tl('axe') >= 3 && tl('pick') >= 3, text: () => '鉄の道具をそろえよう（作業台の近くで「道具」）' },
    /* 村（段階 T.villageStage）から先 */
    { st: () => T.villageStage, done: () => MZ.state.stage >= T.villageStage, text: () => '人口 ' + MZ.STAGES[T.villageStage].pop + ' で' + MZ.STAGES[T.villageStage].name + 'にしよう（れんがの家は 4 人住める）（人口 ' + MZ.state.pop + '／' + MZ.STAGES[T.villageStage].pop + '）' },
    { done: () => has('quarry'), text: () => MZ.BUILDS.quarry.name + 'を建てよう（石が自動でたまる）' },
    { done: () => has('claypit'), text: () => MZ.BUILDS.claypit.name + 'を建てよう（粘土が自動でたまる）' },
    { done: () => has('mine'), text: () => MZ.BUILDS.mine.name + 'を建てよう（鉄鉱石が自動でたまる。手でたたく鉄の鉱脈をへらせる）' },
    { done: () => MZ.town.list().some(b => b.t === 'workshop' && b.mk), text: () => MZ.BUILDS.workshop.name + 'を建てて、「仕事場」タブでつくる物をえらぼう' },
    { done: () => has('shop'), text: () => MZ.BUILDS.shop.name + 'を建てよう（' + T.shopFree + ' 人より先は店が要る）' },
    { done: () => MZ.town.info.paved > 0, text: () => '小屋からの道に' + MZ.BUILDS.stoneroad.name + 'をつなごう（面した家は ' + MZ.BUILDS.stoneroad.pave + ' 人多く住める）' },
    { done: () => has('bigfield'), text: () => MZ.BUILDS.bigfield.name + 'をつくろう（' + MZ.BUILDS.bigfield.food + ' 人分の食料）' },
    { done: () => has('storehouse'), text: () => MZ.BUILDS.storehouse.name + 'を建てよう（自動でたまる上限がふえる）' },
    { done: () => MZ.state.land.length >= 2, text: () => '土地を広げよう（「土地」タブ。岩場は鉄の鉱脈が多い）' },
    { st: () => T.villageStage + 1, done: () => MZ.state.stage >= T.villageStage + 1, text: () => '人口 ' + MZ.STAGES[T.villageStage + 1].pop + ' で' + MZ.STAGES[T.villageStage + 1].name + 'にしよう（家・水・食料・店をふやす）（人口 ' + MZ.state.pop + '／' + MZ.STAGES[T.villageStage + 1].pop + '）' },
    /* 町（段階 T.townStage）から先。コンクリートは使ったあとの姿（建物を建てた）も満たしているとみなす */
    { done: () => inv('concrete') >= 1 || has('pavedroad') || has('apartment') || has('powerplant') || has('school') || has('watertower'), text: () => 'コンクリートをつくろう（かまどで石 2・粘土 1。工房でもつくれる）' },
    { done: () => has('pavedroad'), text: () => MZ.BUILDS.pavedroad.name + 'を引こう（小屋からの道につなぐ。面した家は ' + MZ.BUILDS.pavedroad.pave + ' 人多く住める）' },
    { done: () => has('apartment'), text: () => MZ.BUILDS.apartment.name + 'を建てよう（舗装道路に面した所に。' + MZ.BUILDS.apartment.home + ' 人が住める）' },
    { done: () => has('powerplant'), text: () => MZ.BUILDS.powerplant.name + 'を建てよう（人口 ' + T.powerFree + ' より先は電気が要る）' },
    { done: () => has('school'), text: () => MZ.BUILDS.school.name + 'を建てよう（人口 ' + T.schoolFree + ' より先は学校が要る）' },
    { done: () => MZ.state.stage > T.townStage || has('stable') || tl('horse') >= 1, text: () => MZ.BUILDS.stable.name + 'を建てて馬に乗ろう（H キーで乗る・降りる。板 ' + MZ.BUILDS.stable.cost.plank + '・れんが ' + MZ.BUILDS.stable.cost.brick + '・原木 ' + MZ.BUILDS.stable.cost.log + '・草 ' + MZ.BUILDS.stable.cost.grass + '）' },
    { done: () => MZ.state.stage > T.townStage || has('horsestop'), text: () => MZ.BUILDS.horsestop.name + 'を置こう（舗装道路に面して。町では移住が速くなる。厩舎 1 つにつき ' + MZ.BUILDS.stable.horseStops + ' こまで数える）' },
    { st: () => T.townStage + 1, done: () => MZ.state.stage >= T.townStage + 1, text: () => '人口 ' + MZ.STAGES[T.townStage + 1].pop + ' で' + MZ.STAGES[T.townStage + 1].name + 'にしよう（家・水・食料・店・電気・学校をふやす）（人口 ' + MZ.state.pop + '／' + MZ.STAGES[T.townStage + 1].pop + '）' },
    /* 都市（段階 T.cityStage）から先。鋼材・ガラスは使ったあとの姿（都市の建物を建てた）も満たしているとみなす */
    { done: () => (inv('steel') >= 1 && inv('glass') >= 1) || CITY_KEYS.some(has), text: () => '鋼材とガラスをつくろう（炉で。鉄インゴット 2・枝 1 → 鋼材、石 2 → ガラス。工房でもつくれる）' },
    { done: () => has('avenue'), text: () => MZ.BUILDS.avenue.name + 'を引こう（石 ' + MZ.BUILDS.avenue.cost.stone + '・コンクリート ' + MZ.BUILDS.avenue.cost.concrete + '。小屋からの道につなぐ。ビルは大通りに面して建てる）' },
    { done: () => has('tower'), text: () => MZ.BUILDS.tower.name + 'を建てよう（大通りに面した所に。' + MZ.BUILDS.tower.home + ' 人が住める）' },
    { done: () => has('office'), text: () => MZ.BUILDS.office.name + 'を建てよう（大通りに面した所に。' + MZ.BUILDS.office.shop + ' 人分の店）' },
    { done: () => has('waterworks'), text: () => MZ.BUILDS.waterworks.name + 'を建てよう（' + MZ.BUILDS.waterworks.water + ' 人分の水）' },
    { done: () => has('market'), text: () => MZ.BUILDS.market.name + 'を建てよう（' + MZ.BUILDS.market.food + ' 人分の食料）' },
    { done: () => has('bigpower'), text: () => MZ.BUILDS.bigpower.name + 'を建てよう（' + MZ.BUILDS.bigpower.power + ' 人分の電気）' },
    { done: () => has('highschool'), text: () => MZ.BUILDS.highschool.name + 'を建てよう（' + MZ.BUILDS.highschool.school + ' 人分の学校）' },
    { done: () => has('park'), text: () => MZ.BUILDS.park.name + 'を置こう（面した家は住める人数が 1 割ふえる）' },
    { done: () => has('depot') && has('busstop'), text: () => MZ.BUILDS.depot.name + 'と' + MZ.BUILDS.busstop.name + 'を建てよう（人口 ' + T.transitFree + ' より先は交通が要る。バスが走る）' },
    { done: () => tl('bike') >= 1, text: () => '自転車を作ろう（作業台の近くで「道具」。B キーで乗る）' },
    { st: () => T.cityStage + 1, done: () => MZ.state.stage >= T.cityStage + 1, text: () => '人口 ' + MZ.STAGES[T.cityStage + 1].pop + ' で' + MZ.STAGES[T.cityStage + 1].name + 'にしよう（家・水・食料・店・電気・学校・交通をふやす）（人口 ' + MZ.state.pop + '／' + MZ.STAGES[T.cityStage + 1].pop + '）' },
    /* 大都市（段階 T.metroStage）から先（β0.6.0。人口 1 万まで）：高層マンション → 高層オフィス → 設備 4 つ → 立体駐車場 → 販売店と自動車 → 人口 1 万 */
    { done: () => has('skyapt'), text: () => MZ.BUILDS.skyapt.name + 'を建てよう（大通りに面した所に。' + MZ.BUILDS.skyapt.home + ' 人が住める。材料はコンクリート ' + MZ.BUILDS.skyapt.cost.concrete + '・鋼材 ' + MZ.BUILDS.skyapt.cost.steel + '・ガラス ' + MZ.BUILDS.skyapt.cost.glass + '）' },
    { done: () => has('skyoffice'), text: () => MZ.BUILDS.skyoffice.name + 'を建てよう（大通りに面した所に。' + MZ.BUILDS.skyoffice.shop + ' 人分の店）' },
    { done: () => has('waterplant'), text: () => MZ.BUILDS.waterplant.name + 'を建てよう（' + MZ.BUILDS.waterplant.water + ' 人分の水）' },
    { done: () => has('logistics'), text: () => MZ.BUILDS.logistics.name + 'を建てよう（大通りに面した所に。' + MZ.BUILDS.logistics.food + ' 人分の食料）' },
    { done: () => has('gasplant'), text: () => MZ.BUILDS.gasplant.name + 'を建てよう（' + MZ.BUILDS.gasplant.power + ' 人分の電気）' },
    { done: () => has('university'), text: () => MZ.BUILDS.university.name + 'を建てよう（' + MZ.BUILDS.university.school + ' 人分の学校）' },
    { done: () => has('parking'), text: () => MZ.BUILDS.parking.name + 'を建てよう（大通りに面した所に。交通が ' + MZ.BUILDS.parking.parking + ' 人分ふえる。' + T.parkMax + ' こまで）' },
    { done: () => has('dealer') || tl('car') >= 1, text: () => MZ.BUILDS.dealer.name + 'を建てて自動車に乗ろう（C キーで乗る・降りる。大通りに面すると街の車も走る）' },
    { done: () => MZ.state.pop >= T.metroGoal0, text: () => '人口 ' + T.metroGoal0 + ' にしよう（家・水・食料・店・電気・学校・交通をふやす）（人口 ' + MZ.state.pop + '／' + T.metroGoal0 + '）' },
    /* β0.6.1：高速道路 → 端まで → 出入口を大通りに → 車で走る → 人口 1 万 5 千 */
    { done: () => MZ.town.hwy.edges.length > 0, text: () => MZ.BUILDS.hwy.name + 'を土地の端まで引こう（高速道路の部品を 1 つ置いて、つなげて端まで。出入口は ' + MZ.BUILDS.hwyramp.name + '）' },
    { done: () => MZ.town.info.ramps >= 1, text: () => '高速道路の出入口（' + MZ.BUILDS.hwyramp.name + '）を大通りにつなごう（正面を大通りに。端までつながった線の上に）' },
    { done: () => !!MZ.player.hwyRode, text: () => '車で高速道路を走ろう（C キーで車に乗って、出入口から入る）' },
    { done: () => MZ.state.pop >= T.metroGoal1, text: () => '人口 ' + T.metroGoal1 + ' にしよう（家・水・食料・店・電気・学校・交通をふやす。高速の出入口は ' + T.rampMax + ' こまで交通に数える）（人口 ' + MZ.state.pop + '／' + T.metroGoal1 + '）' },
    /* β0.6.2：分かれ道 → インターチェンジで降りる */
    { done: () => MZ.town.has('hwyfork'), text: () => MZ.BUILDS.hwyfork.name + 'を作ろう（高速道路の線に置いて、1 本を左右 2 本に分ける。つながりの組に端の部品があれば、枝の先も端につながる）' },
    { done: () => !!MZ.player.hwyIcExit, text: () => MZ.BUILDS.hwyic.name + 'で高速道路を降りよう（C キーで車に乗って高速道路を走り、本線の外がわの車線から坂へ。' + MZ.BUILDS.hwyic.name + 'も出入口として交通に数える）' },
    /* β0.6.3：車両基地 → 駅 2 つを線でつなぐ → 地下鉄に乗る → 人口 2 万 */
    { done: () => MZ.town.has('metrodepot'), text: () => MZ.BUILDS.metrodepot.name + 'を建てよう（建てるタブの「' + MZ.BUILDS.metrodepot.name + '」。地下の部品をえらぶと、地下の地図になる）' },
    { done: () => MZ.metro.lines().some(l => l.s.length >= 2), text: () => '駅を 2 つ線でつなごう（' + MZ.BUILDS.substation.name + 'を 2 つ建てる。入口は道に面して。「' + MZ.BUILDS.subtrack.name + '」で車両基地→駅→駅の順に指す。駅は交通 ' + T.subTransit + ' 人分）' },
    { done: () => !!MZ.metro.rode, text: () => '地下鉄に乗ろう（駅の入口から階段を下りて、ホームで電車を待ち、「電車に乗る」。保存されない）' },
    { done: () => MZ.state.pop >= T.metroGoal, text: () => '人口 ' + T.metroGoal + ' にしよう（家・水・食料・店・電気・学校・交通をふやす。地下鉄の駅は 1 つ交通 ' + T.subTransit + ' 人分）（人口 ' + MZ.state.pop + '／' + T.metroGoal + '）' },
    { done: () => false, text: () => 'ここまでが今の版です' }
  ];
  /* 町以上で、人口が来られる上限（電気・学校・交通）に当たっているとき（住める上限 live より、そのどれかのほうが小さい）は、その目標を先に出す。
     都市からは大きな発電所・高校・バスの車庫とバス停。足りない物が複数なら、建てた数の少ないほうを先に（同じなら 電気 → 学校 → 交通） */
  const needGoal = () => {
    const I = MZ.town.info, s = MZ.state, Tn = MZ.town;
    /* 大都市（最後の段階）では、人口が最後の目標（T.metroGoal）に届いたら出さない（β0.5.0 区切り 6 で最後の段階では止めた。β0.6.0 で大都市にも目標が続くので、1 万まで出す） */
    if (s.stage < T.townStage || s.pop < I.come || I.come >= I.live || (s.stage >= T.metroStage && s.pop >= T.metroGoal)) return null;
    const city = s.stage >= T.cityStage, metro = s.stage >= T.metroStage;
    const c = [
      { on: I.power === I.come, n: Tn.count('powerplant') + Tn.count('bigpower') + Tn.count('gasplant'), text: () => MZ.BUILDS[metro ? 'gasplant' : city ? 'bigpower' : 'powerplant'].name + 'を建てよう（電気が足りない。電気 ' + I.power + '）' },
      { on: I.school === I.come, n: Tn.count('school') + Tn.count('highschool') + Tn.count('university'), text: () => MZ.BUILDS[metro ? 'university' : city ? 'highschool' : 'school'].name + 'を建てよう（学校が足りない。学校 ' + I.school + '）' },
      { on: city && I.transit === I.come, n: Tn.count('depot') + Tn.count('busstop') + Tn.count('parking'), text: () => metro
        ? MZ.BUILDS.parking.name + 'かバス停（大通りに面して）を建てよう（交通が足りない。交通 ' + I.transit + '。バス停・停留所は ' + T.busCap + ' 人分まで、立体駐車場は ' + T.parkMax + ' こまで数える）'
        : MZ.BUILDS.depot.name + 'とバス停（大通りに面して）を建てよう（交通が足りない。交通 ' + I.transit + '。バス停は車庫 1 つにつき ' + MZ.BUILDS.depot.depot + ' こまで）' }
    ].filter(x => x.on);
    if (!c.length) return null;
    c.sort((x, y) => x.n - y.n);   // 並べ替えは安定（同じ数なら 電気 → 学校 → 交通 の順のまま）
    return { text: c[0].text };
  };
  /* 上から見て、最初に満たしていない 1 行 */
  MZ.currentGoal = function () {
    const n = needGoal(); if (n) return n.text();
    /* 段階が村以上へ進んでいる街は、その段階に着くまでの目標を済みとみなす（作業台などをこわした街・見本の街でも、大都市なら大都市の目標になる。β0.6.0 区切り 3 の直し。集落までは今までどおり、上から順に見る） */
    const sg = MZ.state.stage; let from = 0;
    MZ.GOALS.forEach((x, i) => { if (x.st && x.st() <= sg) from = i + 1; });
    const g = MZ.GOALS.slice(from).find(x => !x.done());
    return g ? g.text() : '';
  };

  /* ---------- お知らせ ---------- */
  U.notice = function (text, kind) {
    const box = $('#notes'); if (!box) return;
    const now = performance.now();
    if (U.lastText === text && now - U.lastAt < 2000) return;   // 同じ文を 2 秒以内にくり返さない
    U.lastText = text; U.lastAt = now;
    const d = document.createElement('div'); d.className = 'note' + (kind ? ' ' + kind : ''); d.textContent = text;
    box.appendChild(d);
    while (box.children.length > 5) box.removeChild(box.firstChild);
    setTimeout(() => d.remove(), 3800);
    U.dirty = true;
  };
  U.banner = function (text) {
    const b = $('#banner'); b.textContent = text; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
  };

  /* ---------- 確認の小さい画面 ---------- */
  U.confirm = function (text, ok) {
    $('#dlgText').textContent = text; $('#dlg').hidden = false; U.modal = true;
    const close = () => { $('#dlg').hidden = true; U.modal = false; };
    $('#dlgOk').onclick = () => { close(); ok(); };
    $('#dlgNo').onclick = close;
  };

  /* ---------- 作る（クラフト） ---------- */
  /* 作れない理由（作れるなら空） */
  const times = (cost, n) => { const o = {}; Object.keys(cost).forEach(k => { o[k] = cost[k] * n; }); return o; };
  MZ.craftReason = function (r, n) {
    const s = MZ.state; n = n || 1;
    if (r.stage && s.stage < r.stage) return MZ.STAGES[r.stage].name + '（人口 ' + MZ.STAGES[r.stage].pop + '）で解放';
    if (r.tool && s.tools[r.tool[0]] >= r.tool[1]) return '作った';
    if (!MZ.afford(n > 1 ? times(r.cost, n) : r.cost)) return '材料が足りない';
    if (r.at && !MZ.nearBuilding(r.at)) return MZ.BUILDS[r.at].name + 'の近くで';
    return '';
  };
  /* 作る。n は 1 か 5（省略は 1）。5 は材料のレシピ（tab: 'mat'）だけ。5 回ぶんの材料があり、設備の近くにいるときだけ作れる */
  MZ.craft = function (key, n) {
    const r = MZ.RECIPES.find(x => x.key === key), s = MZ.state;
    n = n || 1;
    if (!r || (n !== 1 && (n !== 5 || r.tab !== 'mat')) || MZ.craftReason(r, n)) return false;
    Object.keys(r.cost).forEach(k => { s.inv[k] -= r.cost[k] * n; });
    if (r.give) Object.keys(r.give).forEach(k => { s.inv[k] += r.give[k] * n; });
    if (r.tool) s.tools[r.tool[0]] = r.tool[1];
    U.notice(n > 1 ? r.name + 'を ' + n + ' 回作った（' + Object.keys(r.give).map(k => '＋' + r.give[k] * n + ' ' + MZ.ITEMS[k]).join(' ') + '）' : r.name + 'を作った');
    U.dirty = true; MZ.saveNow();
    return true;
  };

  /* ---------- パネル ---------- */
  U.panel = function (open) {
    if (open === U.open) return;
    U.open = open; MZ.paused = open; document.body.classList.toggle('panelopen', open);
    $('#panel').hidden = !open;
    if (open) {
      MZ.player.keys = {}; MZ.player.hitHeld = false;
      if (document.pointerLockElement) document.exitPointerLock();
      U.sig = ''; U.render();
    }
  };
  /* パネルをひらいて、そのタブを出す（柵のきわのボタン・L キー） */
  U.openTab = function (t) {
    U.tab = t; U.sig = '';
    if (U.open) U.render(); else U.panel(true);
  };
  const chips = cost => Object.keys(cost).map(k => { const ok = MZ.state.inv[k] >= cost[k]; return '<span class="chip' + (ok ? '' : ' no') + '">' + MZ.ITEMS[k] + ' ' + MZ.state.inv[k] + '／' + cost[k] + '</span>'; }).join('');
  function recipeRows(tab) {
    return '<ul class="rl">' + MZ.RECIPES.filter(r => r.tab === tab).map(r => {
      const why = MZ.craftReason(r), give = r.give ? Object.keys(r.give).map(k => MZ.ITEMS[k] + '×' + r.give[k]).join(' ') : '';
      return '<li><div class="rt"><b>' + r.name + '</b>' + (give ? '<span> → ' + give + '</span>' : '') + (r.note ? '<span>' + r.note + '</span>' : '') + '</div>'
        + '<div class="cs">' + chips(r.cost) + '</div>'
        + (r.at ? '<div class="at' + (MZ.nearBuilding(r.at) ? '' : ' no') + '">' + MZ.BUILDS[r.at].name + 'の近くで</div>' : '')
        + '<div class="acts"><button class="act" data-craft="' + r.key + '"' + (why ? ' disabled' : '') + '>' + (why === '作った' ? '作った' : '作る') + '</button>'
        + (r.tab === 'mat' ? '<button class="act x5" data-craft5="' + r.key + '"' + (MZ.craftReason(r, 5) ? ' disabled' : '') + ' aria-label="' + r.name + 'を 5 回作る">×5</button>' : '') + '</div>'
        + (why && why !== '作った' && why.indexOf('の近くで') < 0 ? '<div class="why">' + why + '</div>' : '') + '</li>';
    }).join('') + '</ul>';
  }
  function buildRows() {
    let h = '<button class="act wide" data-remove="1">こわす（材料が半分もどる）</button><ul class="rl">';
    MZ.BUILD_ORDER.forEach(k => {
      const d = MZ.BUILDS[k], lock = MZ.town.lockReason(k), ok = !lock && MZ.afford(d.cost);
      h += '<li><div class="rt"><b>' + d.name + '</b><span>' + d.note + '</span></div><div class="cs">' + chips(d.cost) + '</div>'
        + '<button class="act" data-build="' + k + '"' + (ok ? '' : ' disabled') + '>えらぶ</button>'
        + (lock ? '<div class="why">' + lock + '</div>' : '') + '</li>';
    });
    h += '</ul>';
    return h;
  }
  /* 仕事場タブ：仕事場（jobs か makes のある建物）と商店を id の順に。工房には、つくる物のボタン。
     ここが返すのは「一覧の形」だけ（建物の並び・ボタン・えらび）。秒数と状態の文は、各行の <span data-ws="建物 id"> に、
     U.render が textContent だけを書きかえる（形が変わったときだけ innerHTML を作り直す＝押している最中のボタン・スクロールの位置を失わない） */
  const isWork = d => d.jobs || d.shop || d.makes || d.power || d.school || d.staff || d.transit || d.horse || d.horseStop || d.parking || d.car || d.hwy === 'ramp' || d.hwy === 'ic' || d.sub === 'station';
  /* タブの上の 1 行（町以上）：電気 n／m・学校 n／m、都市からは 交通 n／m（n は人口、m は上限。足りないほうは注意の色） */
  function townLine() {
    const s = MZ.state, I = MZ.town.info;
    if (s.stage < T.townStage) return '';
    return horseLine() + '<p class="small townl"><span' + (s.pop > I.power ? ' class="low"' : '') + '>電気 ' + s.pop + '／' + I.power + '</span>・<span' + (s.pop > I.school ? ' class="low"' : '') + '>学校 ' + s.pop + '／' + I.school + '</span>'
      + (s.stage >= T.cityStage ? '・<span' + (s.pop > I.transit ? ' class="low"' : '') + '>交通 ' + s.pop + '／' + I.transit + '</span>' : '')
      + (s.stage >= T.metroStage ? '<br><span class="tsplit">交通の内わけ：基本 ' + T.transitFree + '・バス ' + I.tBus + '・車 ' + I.tCar + (I.tHwy ? '・高速 ' + I.tHwy : '') + (I.tSub ? '・地下鉄 ' + I.tSub : '') + '</span>' : '') + '</p>';
  }
  /* 乗合馬車の行（町以上。厩舎か停留所があるときだけ）：乗合馬車 n／m こ（町は移住が x% 速い、都市は交通 +y）。n は数える停留所、m は数えられる上限（厩舎 1 つにつき horseStops） */
  function horseLine() {
    const s = MZ.state, I = MZ.town.info;
    if (!I.hstopCap && !I.hstopsAll) return '';
    return '<p class="small horsel">乗合馬車 ' + I.hstops + '／' + I.hstopCap + ' こ' + (s.stage >= T.cityStage ? '（交通 +' + I.htransit + '）' : '（移住が ' + Math.round(I.hcut * 100) + '% 速い）') + '</p>';
  }
  /* 店・電気・学校・水・食料・交通・車庫の「何人分」の 1 行（仕事場タブ・近くの 1 行）。人手の仕事場（jobs・makes）には空 */
  function supplyText(b) {
    const d = MZ.BUILDS[b.t], Tn = MZ.town;
    if (d.shop) {
      if (d.needWide) return '店 ' + (Tn.facesWide(b) ? d.shop + ' 人分（大通りに面している）' : '0 人分（大通りに面していない）');
      return '店 ' + (d.pavedShop && Tn.facesPaved(b) ? d.pavedShop + ' 人分（舗装道路に面している）' : d.shop + ' 人分') + (d.car ? '。自動車 1 台（C キー）' + (Tn.facesWide(b) ? '・街の車が出る' : '') : '');
    }
    if (d.parking) {
      const on = Tn.facesWide(b);
      return '交通 ' + d.parking + ' 人分' + (on ? (Tn.info.parks < Tn.info.parksAll ? '（' + T.parkMax + ' こをこえて数えない分がある）' : '') : '（大通りに面していないので数えない）') + '。数えるのは ' + Tn.info.parks + ' こ（' + T.parkMax + ' こまで）';
    }
    if (d.power) return '電気 ' + d.power + ' 人分';
    if (d.school) return '学校 ' + d.school + ' 人分';
    if (d.water) return '水 ' + d.water + ' 人分';
    if (d.food) return '食料 ' + (d.needWide ? (Tn.facesWide(b) ? d.food + ' 人分（大通りに面している）' : '0 人分（大通りに面していない）') : d.food + ' 人分');
    if (d.horse) return '乗合馬車 ' + d.omni + ' 台・停留所 ' + d.horseStops + ' こまで数える（いま ' + Tn.info.hstops + '／' + Tn.info.hstopCap + '）';
    if (d.horseStop) {
      const on = Tn.facesPaved(b), eff = MZ.state.stage >= T.cityStage ? '交通 ' + d.transit + ' 人分' : '移住が ' + Math.round(d.migrateCut * 100) + '% 速くなる';
      return eff + (on ? (Tn.info.hstops < Tn.info.hstopsAll ? '（厩舎が足りず数えない分がある。数えるのは ' + Tn.info.hstops + ' こ）' : '') : '（舗装道路に面していないので数えない）');
    }
    if (d.transit) {
      const on = Tn.facesWide(b);
      return '交通 ' + d.transit + ' 人分' + (on ? (Tn.info.stops < Tn.info.stopsAll ? '（車庫が足りず数えない分がある。数えるのは ' + Tn.info.stops + ' こ）' : '') : '（大通りに面していないので数えない）');
    }
    if (d.sub === 'station') {
      const li = MZ.metro.lineOfStation(b.id);
      return li < 0 ? '交通に数えない（線につながっていない）' : '交通 ' + T.subTransit + ' 人分（数えている。' + MZ.metro.stName(b.id) + '）';
    }
    if (d.sub === 'depot') return '地下鉄の車両基地（線は ' + MZ.metro.lines().filter(l => l.d === b.id).length + ' 本）';
    if (d.hwy === 'ramp' || d.hwy === 'ic') {
      const why = Tn.rampWhy[b.id];
      return why === '' ? '交通 ' + T.rampTransit + ' 人分（数えている。いま ' + Tn.info.ramps + '／' + T.rampMax + ' こ）' : why ? '交通に数えない（' + why + '）' : '';
    }
    if (d.hwy) { const nd = Tn.hwy.nodes[b.id]; return nd && nd.nopier ? '柱なし（下が大通り）' : ''; }
    if (d.depot) return 'バス停 ' + d.depot + ' こまで数える（いま ' + Tn.info.stops + '／' + Tn.info.depotCap + '）。バス ' + d.buses + ' 台';
    return '';
  }
  function workRows() {
    const Tn = MZ.town, list = Tn.list().concat(Tn.over.filter(b => MZ.BUILDS[b.t].hwy === 'ramp' || MZ.BUILDS[b.t].hwy === 'ic')).filter(b => isWork(MZ.BUILDS[b.t])).sort((a, b) => a.id - b.id), nth = {};
    if (!list.length) return townLine() + '<p class="small">仕事場はまだ無い（' + MZ.BUILDS.lumber.name + 'は' + MZ.STAGES[MZ.BUILDS.lumber.stage].name + 'から、' + MZ.BUILDS.quarry.name + '・' + MZ.BUILDS.claypit.name + '・' + MZ.BUILDS.workshop.name + 'は' + MZ.STAGES[MZ.BUILDS.quarry.stage].name + 'から）</p>' + capLine();
    let h = townLine() + '<ul class="rl wk">';
    Tn.jobs();
    list.forEach(b => {
      const d = MZ.BUILDS[b.t], br = Tn.bearing(b);
      nth[b.t] = (nth[b.t] || 0) + 1;
      h += '<li><div class="rt"><b>' + d.name + ' ' + nth[b.t] + '</b><span>' + br.dir + ' ' + br.dist + 'm</span></div>';
      if (!d.jobs && !d.makes) h += '<div class="wl">' + supplyText(b) + '</div>';
      else {
        const j = Tn.jobsById[b.id];
        let mk = '';
        if (d.craft) { const r = b.mk && MZ.RECIPES.find(x => x.key === b.mk); mk = d.every + ' 秒ごとに ' + (r ? r.name + '（' + Object.keys(r.give).map(k => MZ.ITEMS[k] + ' ' + r.give[k]).join('・') + '）' : 'えらんだ物'); }
        else mk = d.every + ' 秒ごとに ' + Object.keys(d.makes).map(k => MZ.ITEMS[k] + ' ' + d.makes[k]).join('・');
        h += '<div class="wl">' + (d.jobs ? '働く人 ' + (j ? (j.running ? j.need : j.staff) : 0) + '／' + d.jobs : '人手なし') + '</div><div class="wl">' + mk + '</div>'
          + '<div class="wl"><span data-ws="' + b.id + '"></span></div>';
        if (d.craft) {
          h += '<div class="mks">' + d.craft.map(k => { const r = MZ.RECIPES.find(x => x.key === k); return '<button class="mk" data-make="' + k + '" data-bid="' + b.id + '" aria-pressed="' + (b.mk === k) + '"' + (MZ.town.makeReason(k) ? ' disabled title="' + MZ.town.makeReason(k) + '"' : '') + '>' + r.name + '</button>'; }).join('')
            + '<button class="mk" data-make="" data-bid="' + b.id + '" aria-pressed="' + (!b.mk) + '">止める</button></div>';
        }
      }
      h += '</li>';
    });
    return h + '</ul>' + capLine();
  }
  /* 仕事場タブの「秒と状態の文」だけを書きかえる（同じ文なら書かない） */
  function updateWs() {
    const Tn = MZ.town;
    document.querySelectorAll('#pbody [data-ws]').forEach(el => {
      const b = Tn.byId[+el.dataset.ws]; if (!b) return;
      const ws = Tn.workState(b), cls = 'st-' + ws.st;
      if (el.textContent !== ws.text) el.textContent = ws.text;
      if (el.className !== cls) el.className = cls;
    });
  }
  /* 土地タブ：3×3 の地図（上が北。東は右）と、えらんだ区画の材料の表・「広げる」ボタン */
  const kindNote = k => { const m = MZ.KINDS[k].mult, ks = Object.keys(m); return ks.length ? ks.map(n => MZ.NODES[n].name + 'が ' + m[n] + ' 倍').join('・') : '今までの土地'; };
  function landRows() {
    const s = MZ.state, T0 = MZ.T, lh = (T0.span - 1) / 2, p = s.player;
    const here = MZ.chunkOfCell(MZ.cellOf(p.x), MZ.cellOf(p.z)).key;
    if (!U.landSel || MZ.landState(...U.landSel.split(',').map(Number)) === 'out') U.landSel = '';
    let h = '<p class="small">広げたい区画をえらぶ（上が北）。となりの区画だけ広げられる。</p><div class="lwrap"><div class="lmap">';
    for (let cz = lh; cz >= -lh; cz--) for (let cx = -lh; cx <= lh; cx++) {
      const key = cx + ',' + cz, st = MZ.landState(cx, cz), kd = MZ.KINDS[MZ.CHUNK_KINDS[key]];
      const lab = st === 'own' ? 'もっている' : st === 'adj' ? '広げられる' : 'となりを先に';
      h += '<button class="lc ' + st + (key === here ? ' here' : '') + (key === U.landSel ? ' sel' : '') + '" data-land="' + key + '" aria-pressed="' + (key === U.landSel) + '"><b>' + kd.name + '</b><span>' + lab + '</span>' + (key === here ? '<i>いまここ</i>' : '') + '</button>';
    }
    h += '</div>';   // .lmap（地図は左、えらんだ区画の材料の表は右。縦持ちでも 1 画面に収める）
    if (U.landSel) {
      const c = U.landSel.split(',').map(Number), key = U.landSel, kd = MZ.KINDS[MZ.CHUNK_KINDS[key]], st = MZ.landState(c[0], c[1]);
      h += '<div class="ld"><div class="rt"><b>' + kd.name + '</b><span>' + kindNote(MZ.CHUNK_KINDS[key]) + '</span></div>';
      if (st === 'own') h += '<div class="why okk">もう持っている</div>';
      else {
        const cost = MZ.landCost(s.land.length), why = MZ.canExpand(c[0], c[1]);
        h += '<div class="cs">' + chips(cost) + '</div>'
          + '<div class="acts"><button class="act" data-expand="' + key + '"' + (why ? ' disabled' : '') + '>広げる</button></div>'
          + (why ? '<div class="why">' + why + '</div>' : '');
      }
      h += '</div>';
    }
    return h + '</div>';
  }
  function capLine() {
    const n = MZ.town.count('storehouse');
    return '<p class="small capl">自動でたまる上限：' + MZ.autoCap() + '（倉庫 ' + n + '）</p>';
  }
  /* 自動でたまる物（建っている仕事場の makes と、工房があれば craft の give）。持ち物タブでは「石 120／上限 250」の形で出す */
  function autoItems() {
    const set = {}, stage = MZ.state.stage;
    MZ.town.list().forEach(b => {
      const d = MZ.BUILDS[b.t];
      if (d.makes) Object.keys(d.makes).forEach(k => { set[k] = 1; });
      if (d.craft) d.craft.forEach(c => { const r = MZ.RECIPES.find(x => x.key === c); if (r) Object.keys(r.give).forEach(k => { set[k] = 1; }); });
    });
    Object.keys(MZ.ITEM_STAGE).forEach(k => { if (MZ.ITEM_STAGE[k] > stage) delete set[k]; });   // 段階がまだの物は上限つきの行にしない
    return set;
  }
  function invRows() {
    const s = MZ.state, au = autoItems(), cap = MZ.autoCap();
    return '<h4>持ち物</h4><ul class="inv">' + MZ.ITEM_ORDER.filter(k => !(MZ.ITEM_STAGE[k] > s.stage && !s.inv[k] && !au[k])).map(k => au[k]
      ? '<li class="auto' + (s.inv[k] >= cap ? ' over' : '') + '"><span>' + MZ.ITEMS[k] + '</span><b>' + s.inv[k] + '／上限 ' + cap + '</b></li>'
      : '<li><span>' + MZ.ITEMS[k] + '</span><b>' + s.inv[k] + '</b></li>').join('') + '</ul>'
      + '<h4>道具</h4><ul class="inv tl"><li><span>斧</span><b>' + (MZ.TOOLS.axe[s.tools.axe] || '素手') + '</b></li><li><span>つるはし</span><b>' + (MZ.TOOLS.pick[s.tools.pick] || '素手') + '</b></li>' + (s.tools.bike >= 1 ? '<li><span>自転車</span><b>' + (MZ.player.riding === 'bike' ? '乗っている' : '持っている') + '</b></li>' : '') + (s.tools.car >= 1 ? '<li><span>自動車</span><b>' + (MZ.player.riding === 'car' ? '乗っている' : '持っている') + '</b></li>' : '') + (s.tools.horse >= 1 ? '<li><span>馬</span><b>' + (MZ.player.riding === 'horse' ? '乗っている' : '持っている') + '</b></li>' : '') + '</ul>'
      + '<h4>街</h4><p class="small">' + MZ.STAGES[s.stage].name + '　人口 ' + s.pop + '／上限 ' + MZ.town.info.come + '</p>';
  }
  U.render = function () {
    const body = $('#pbody'); if (!body) return;
    let h = U.tab === 'inv' ? invRows() : U.tab === 'build' ? buildRows() : U.tab === 'work' ? workRows() : U.tab === 'land' ? landRows() : recipeRows(U.tab);
    if (h !== U.sig) { const sc = body.scrollTop; body.innerHTML = h; body.scrollTop = sc; U.sig = h; }
    if (U.tab === 'work') updateWs();
    document.querySelectorAll('#tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === U.tab ? 'true' : 'false'));
  };

  /* ---------- 建築中の見た目 ---------- */
  U.modeChanged = function () {
    const m = MZ.build.mode;
    document.body.classList.toggle('building', m !== 'none');
    document.body.classList.toggle('removing', m === 'remove');
    $('#bPlace').textContent = m === 'remove' ? 'こわす' : '置く';
  };

  /* ---------- 毎フレーム（0.15 秒ごとに文字を直す） ---------- */
  U.update = function (dt) {
    U.acc += dt;
    if (U.acc < 0.15) return;
    U.acc = 0;
    const s = MZ.state, I = MZ.town.info;
    $('#goal').textContent = MZ.currentGoal();
    const cls = k => I.low[k] ? ' class="low"' : '';
    const town = s.stage >= T.townStage;
    $('#pop').innerHTML = MZ.STAGES[s.stage].name + '｜人口 ' + s.pop + '／<span' + (s.pop > I.come ? ' class="low"' : '') + '>上限 ' + I.come + '</span>　<span' + cls('home') + '>家 ' + I.homeSum + '</span>・<span' + cls('water') + '>水 ' + I.water + '</span>・<span' + cls('food') + '>食料 ' + I.food + '</span>'
      + (s.stage >= T.villageStage ? '・<span' + cls('shop') + '>店 ' + I.shop + '</span>' : '')
      + (town ? '・<span' + cls('power') + '>電気 ' + I.power + '</span>・<span' + cls('school') + '>学校 ' + I.school + '</span>' : '')
      + (s.stage >= T.cityStage ? '・<span' + cls('transit') + '>交通 ' + I.transit + '</span>' : '')
      + (I.unconnected ? '<br><em>道が小屋とつながっていない家がある</em>' : '');
    /* 分かれ道の手前：画面に「← 左の線／右の線 →」を出す（いま中心より左にいる側が明るい） */
    const fh = $('#forkHint'), fk = MZ.player.onHwy ? MZ.player.forkHint || 0 : 0;
    if (fh) {
      if (fk) { const html = '<i class="' + (fk < 0 ? 'on' : '') + '">← 左の線</i>／<i class="' + (fk > 0 ? 'on' : '') + '">右の線 →</i>'; if (fh.innerHTML !== html) fh.innerHTML = html; if (fh.hidden) fh.hidden = false; }
      else if (!fh.hidden) fh.hidden = true;
    }
    /* ねらい */
    const a = MZ.aim, el = $('#aim'), dot = $('#dot');
    const rideNow = !!MZ.player.riding;   // β0.6.1：車・馬・自転車に乗っている間は、ねらいの文と照準（点）を出さない
    if (dot.hidden !== rideNow) dot.hidden = rideNow;
    if (rideNow || MZ.build.mode !== 'none' || U.open || !a) { el.hidden = true; dot.classList.remove('hot'); }
    else {
      const d = MZ.NODES[a.k]; let txt = d.name + 'を' + d.verb, cant = '';
      if (d.tool && s.tools[d.tool] < d.need) cant = MZ.TOOLS[d.tool][d.need] + 'が必要';
      const hp = a.hp < 0 ? d.hp : a.hp;
      el.hidden = false; dot.classList.add('hot');
      el.innerHTML = '<b>' + txt + '</b>' + (cant ? '<div class="cant">' + cant + '</div>' : '<div class="bar"><i style="width:' + Math.round((1 - hp / d.hp) * 100) + '%"></i></div>');
    }
    /* 柵のきわ（土地の端から 6m 以内）のボタン：段階が村以上で、まだ広げられる区画があるとき。パネル・建築中は出さない */
    const lb = $('#landBtn');
    if (lb) {
      const pl = s.player, show = s.stage >= T.villageStage && s.land.length < T.span * T.span && !U.open && MZ.build.mode === 'none' && !MZ.world.inLand(pl.x, pl.z, 6);
      if (lb.classList.contains('show') !== show) lb.classList.toggle('show', show);
    }
    /* 自転車のボタン（スマホ）：持っているときだけ。乗っているときは「降りる」 */
    const onH = !!MZ.player.onHwy, bb = $('#bBike'), hb = s.tools.bike >= 1 && !onH;   // 高速道路の上では自転車・馬のボタンは出さない（β0.6.1）
    if (bb) {
      if (bb.classList.contains('show') !== hb) bb.classList.toggle('show', hb);
      const t = MZ.player.riding === 'bike' ? '降りる' : '乗る'; if (bb.textContent !== t) bb.textContent = t;
      if (document.body.classList.contains('hasbike') !== hb) document.body.classList.toggle('hasbike', hb);
    }
    /* 馬のボタン（スマホ）：馬を持っているときだけ。乗っているときは「降りる」 */
    const bh = $('#bHorse'), hh = s.tools.horse >= 1 && !onH;
    if (bh) {
      if (bh.classList.contains('show') !== hh) bh.classList.toggle('show', hh);
      const t = MZ.player.riding === 'horse' ? '降りる' : '馬に乗る'; if (bh.textContent !== t) bh.textContent = t;
      if (document.body.classList.contains('hashorse') !== hh) document.body.classList.toggle('hashorse', hh);
    }
    /* 自動車のボタン（スマホ）：自動車を持っているときだけ。乗っているときは「降りる」。high な場所（高架の上）で降りられないときは出さない（β0.6.1） */
    const bc = $('#bCar'), hc = s.tools.car >= 1;
    if (bc) {
      if (bc.classList.contains('show') !== hc) bc.classList.toggle('show', hc);
      const t = MZ.player.onHwy ? '出口まで' : MZ.player.riding === 'car' ? '降りる' : '車に乗る'; if (bc.textContent !== t) bc.textContent = t;
      if (document.body.classList.contains('hascar') !== hc) document.body.classList.toggle('hascar', hc);
    }
    /* 近くの仕事場・商店の 1 行（パネルを開いているとき・建築中は出さない） */
    const wk = $('#wk');
    if (wk) {
      const ug = MZ.metro && MZ.metro.mode !== 'surface', it = ug ? MZ.metro.infoText() : '';
      const nb = (U.open || MZ.build.mode !== 'none' || ug) ? null : MZ.town.nearWork();
      if (ug && it) { wk.hidden = false; if (wk.textContent !== it) wk.textContent = it; }
      else if (!nb) wk.hidden = true;
      else {
        const d = MZ.BUILDS[nb.t];
        let txt;
        if (!d.jobs && !d.makes) txt = d.name + '：' + supplyText(nb);
        else { const ws = MZ.town.workState(nb); txt = d.name + '：' + (ws.st === 'run' ? '動いている（' + ws.what + '。' + ws.text.replace(/^動いている（/, '').replace(/）$/, '') + '）' : ws.text); }
        wk.hidden = false; if (wk.textContent !== txt) wk.textContent = txt;
      }
    }
    /* 建築中のひとこと */
    const b = MZ.build, hint = $('#hint');
    if (b.mode === 'none') hint.hidden = true;
    else {
      hint.hidden = false;
      const keys = MZ.touch ? '' : (b.mode === 'place' ? '　R 回す・左クリック／E 置く・Q やめる' : '　左クリック／E こわす・Q やめる');
      if (b.mode === 'place') hint.innerHTML = MZ.BUILDS[b.key].name + (b.ok || !b.reason ? '' : '　<em>置けない（' + b.reason + '）</em>') + (b.msg ? '　' + b.msg : '') + keys;
      else hint.innerHTML = (b.target ? MZ.BUILDS[MZ.town.byId[b.target].t].name + 'をこわす' : 'こわす物をねらう') + keys;
    }
    if (U.open) U.render();
  };

  /* ---------- 準備 ---------- */
  U.init = function () {
    $('#tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { U.tab = b.dataset.tab; U.sig = ''; U.render(); } });
    $('#pbody').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b || b.disabled) return;
      if (b.dataset.craft) { MZ.craft(b.dataset.craft); U.render(); }
      else if (b.dataset.craft5) { MZ.craft(b.dataset.craft5, 5); U.render(); }
      else if (b.dataset.bid) { MZ.setMake(+b.dataset.bid, b.dataset.make || null); U.sig = ''; U.render(); }
      else if (b.dataset.land) { U.landSel = b.dataset.land; U.sig = ''; U.render(); }
      else if (b.dataset.expand) { const c = b.dataset.expand.split(',').map(Number); MZ.expand(c[0], c[1]); U.sig = ''; U.render(); }
      else if (b.dataset.build) MZ.startBuild(b.dataset.build);
      else if (b.dataset.remove) MZ.startRemove();
    });
    $('#pClose').addEventListener('click', () => U.panel(false));
    $('#pReset').addEventListener('click', () => U.confirm('いまの街を消して、さいしょからはじめます。よろしいですか？', MZ.resetAll));
    $('#bBag').addEventListener('click', () => U.panel(!U.open));
    $('#landBtn').addEventListener('click', () => U.openTab('land'));
    $('#bView').addEventListener('click', () => MZ.toggleView());
    U.modeChanged();
  };
})();
