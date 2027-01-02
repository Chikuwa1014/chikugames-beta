/* 荒野開拓記（仮） — データ（調整用の数値・持ち物・採れる物・レシピ・建物・段階）
   数値やレシピを変えるときは、まずここを見る。 */
(function () {
  const MZ = window.MZ = window.MZ || {};
  MZ.GAME = 'machizukuri';
  MZ.VERSION = 'β0.6.10';
  MZ.SAVE_KEY = 'machizukuri-save';
  MZ.SAVE_V = 8;

  /* 調整用の数値 */
  MZ.T = {
    cell: 2,          // 建築のマスの大きさ（m）
    half: 120,        // 1 区画の半分の長さ（m）。土地の端としては使わない（MZ.landAt・W.inLand・W.clampLand で決める）
    eye: 1.6,         // 目の高さ
    walk: 4.6, run: 7.6,
    sens: 0.0024,     // マウスで見回す速さ
    touchSens: 0.006, // 指で見回す速さ
    reach: 3.4,       // 採集できる距離
    aimCos: 0.72,     // 採集で選べる向きの広さ（cos）
    hitCool: 0.42,    // 1 回たたく間かくし（秒）
    buildMax: 14,     // 建てられる距離
    near: 7,          // 作業台・かまどを使える距離
    migrate: 9,       // 移住者が 1 人来る間かくし（秒）。段階が villageStage より前
    migrateVillage: 6, // 段階が villageStage 以上のときの移住の間かく（秒）
    shopFree: 50,     // 店が無くても来られる人数
    autoCap: 100,     // 自動でたまる材料の上限（倉庫なし。倉庫の store をたす）
    migrateTown: 3,   // 段階が townStage 以上のときの移住の間かく（秒）
    powerFree: 200,   // 発電所が無くても来られる人数（電気。発電所の power をたす）
    schoolFree: 400,  // 学校が無くても来られる人数（学校の school をたす）
    cityStage: 4,     // 「都市」の段階の番号（鋼材・ガラス・都市の建物・HUD の交通・移住の間かく。β0.5.0）
    transitFree: 2000, // バス停が無くても来られる人数（交通。数えるバス停の transit をたす）
    migrateCity: 0.6, // 段階が cityStage 以上のときの移住の間かく（秒）
    metroStage: 5,    // 「大都市」の段階の番号（β0.6.0。大都市の建物・自動車・大都市からの移住の間かく）
    migrateMetro: 0.25, // 段階が metroStage 以上のときの移住の間かく（秒）。1 万 5 千人がそろうのに、ほかの条件を満たしていても約 1 時間
    busCap: 6000,     // 交通：バス停・乗合馬車の停留所の合計で数える上限（バスだけでは道が混んで運べない）
    parkMax: 10,      // 交通：立体駐車場（parking × 数）で数える上限の個数
    metroGoal: 20000, // 最後の目標の人口（そのあとは「ここまでが今の版です」。大都市では needGoal もここまで。β0.6.0 は 10000、β0.6.1 で 15000、β0.6.3 で 20000）
    metroGoal0: 10000, // β0.6.0 の目標の人口（目標の表の前の 1 行として残す）
    metroGoal1: 15000, // β0.6.1 の目標の人口（目標の表の前の 1 行として残す。β0.6.3 で T.metroGoal は 2 万になった）
    subTransit: 1000, // 地下鉄：車両基地とつながった線の上の駅 1 つの交通の人数（上限なし。β0.6.3）
    subLines: 3,      // 線の数の上限（色で分ける）
    subStations: 8,   // 1 本の線の駅の数の上限
    subDepth: 12,     // 地下のホームの深さ（m）
    subSeg: 6,        // 線路の材料は 6m ごと（コンクリート 3・鋼材 2。β0.6.3 の通しの試験で 6・4 から直した）
    trainEvery: 30,   // 電車がホームに着く間かく（秒。仮）
    trainOpen: 10,    // 扉が開いている秒
    trainSpeed: 20,   // 電車の速さ（m/s。乗って運ばれる秒は 距離 ÷ これ・trainMax まで）
    trainMax: 30,     // 乗っている秒の上限
    trainCars: 4, trainCar: 20, // 電車は 4 両・1 両 20m
    subFade: 0.5,     // 階段を下りる・上がる暗転の秒（暗くなる 0.25＋明るくなる 0.25）
    hwyY: 6.0,        // 高速道路の上の面の高さ（m。β0.6.1）
    hwyHalf: 6.0,     // 高速道路の幅の半分（m。壁の外のふちまで）
    hwyWall: 5.6,     // 壁の内がわ（中心から m。主人公の車は、ここから車の半幅 carCircle を引いた所まで走れる）
    hwyLane1: 1.9, hwyLane2: 4.25, // 高速の車の車線（進む向きの左がわ。中心から m。GLB の白線の車線の中心（わだちの真ん中）。車幅 1.7m が壁の内の面 5.7m に当たらない。区切り 3 の仮の値は 1.7・4.1）
    hwyCar: 22,       // 高速を走る街の車の速さ（m/s。見た目だけの乗り物）
    carHwy: 28,       // 主人公の車の目標の速さ（高速道路の上。m/s）
    rampMax: 3,       // 交通に数える出入口の数（上限）
    rampTransit: 2000, // 数える出入口 1 つの交通の人数
    rampLow: 2.5,     // 坂の高さがこれより低い所の下のマスは、空きだけ（solid）
    hwyOut: 300,      // 土地の端から柵の外へのびて見える高架の長さ（m）
    hwySnap: 4,       // 高速道路の部品を、となりの口に吸いつける距離（マス）
    car: 6,           // 自動車の速さ（m/s）：道の外（草地はゆっくり）。土の道・石畳 carDirt・舗装道路 carRoad・大通り carAve
    carDirt: 12, carRoad: 16, carAve: 18,
    carBack: 0.4,     // 下がるときの速さ（その場所の速さに対する割合）
    carAcc: 8, carBrake: 14, // 加速・減速（m/s²）
    carSteer: 0.5,    // ハンドルいっぱいのときの前輪の切れ角（ラジアン）。速いほど切れにくい（carSteerV）
    carSteerV: 9,     // この速さ（m/s）で前輪の切れ角が半分以下になる目安
    carBase: 2.65,    // ホイールベース（m）
    carCircle: 0.9,   // 当たりの円の半径（m）。前と後ろの 2 つ（車の中心から ±carCircleZ）
    carCircleZ: 1.3,
    carFind: 100,     // これより遠くで「乗る」を押すと、いちばん近い道の上に車を出して乗る（m）
    carView3: 6.5,    // 車に乗った三人称のカメラの後ろ（m）
    carCity: 10,      // 街を走る車の速さ（m/s。見た目だけの乗り物）
    carPerPark: 3,    // 立体駐車場 1 つで走る街の車の台数
    carWait: 12,      // 前の車やバスで止まったまま待つ秒（これをこえたら通りぬける）
    bike: 12,         // 自転車の速さ（m/s。足もとが舗装道路・大通りのときは bikeRoad）
    bikeRoad: 14,
    horse: 10,        // 馬の速さ（m/s。足もとがどの道でも horseRoad。β0.5.1）
    horseRoad: 11,
    omniSpeed: 4,     // 乗合馬車の速さ（m/s。見た目だけの乗り物）
    omniStop: 4,      // 乗合馬車の停留所の前で止まる秒
    migrateCutMax: 0.3, // 乗合馬車の停留所で移住の間かくが短くなる割合の上限（町。停留所の migrateCut の合計）
    busSpeed: 8,      // バスの速さ（m/s。見た目だけの乗り物）
    busStop: 5,       // バス停の前で止まる秒
    busGap: 6,        // 前（m）に主人公がいるとバスが止まる距離
    busLane: -1.0,    // 車線（部品の中心からの m。＋は進む向きの右・−は左。β0.6.4 で左側通行にした（車は右ハンドル・バスの扉は左）。バスの端が大通りの歩道の縁（中心から 2.25m）に収まる）
    lotR: 2,          // 敷地の地面（建物の表の lot）を建物のまわりに敷くマスの数。この範囲の木・岩は建てたときに片づける
    busWidth: 2.5,    // バス（GLB）の幅の上限（m。これより広いときは横だけ縮める）
    townStage: 3,     // 「町」の段階の番号（HUD の電気・学校を出す・移住の間かくを変える）
    villageStage: 2,  // 「村」の段階の番号（STAGES の番号。HUD の「店」を出す・移住の間かくを変える）
    baseWater: 0, baseFood: 0, // 井戸・畑がなくてもまかなえる人数（0：井戸も畑もなければ人は来ない）
    radius: 0.35,     // 体の太さ（半径 m）
    height: 1.7,      // 身長
    fogStart: 45, fogEnd: 115, // 霧が始まる・濃くなりきる距離
    view3: { back: 4.5, up: 1.2 }, // 三人称のカメラ（後ろ・上 m）
    maxPeople: 60,    // 歩く姿を描く住民の上限
    autosave: 10,     // 自動保存の間かく（秒）
    regrowCheck: 1,   // 採れる物がまた出るかの判定の間かく（秒）
    chunk: 120,       // 区画のマスの数（240m）
    span: 3,          // 世界の幅（区画の数）。真ん中が "0,0"。全体のマスは 360×360
    seed: 1014
  };

  /* 全体のマス（world.js・gfx が使う。120 や 360 は直接書かない）。区画 "0,0" の中では今までのマスの番号と同じ */
  MZ.GN = MZ.T.chunk * MZ.T.span;                   // 全体のマスの一辺（360）
  MZ.G0 = -MZ.T.chunk * (MZ.T.span - 1) / 2;        // いちばん小さい全体のマスの番号（−120）

  /* 持ち物 */
  MZ.ITEMS = {
    stick: '枝', grass: '草', stone: '石', log: '原木', clay: '粘土', ore: '鉄鉱石',
    rope: 'ロープ', plank: '板', brick: 'れんが', ingot: '鉄インゴット', concrete: 'コンクリート', steel: '鋼材', glass: 'ガラス'
  };
  MZ.ITEM_ORDER = ['stick', 'grass', 'stone', 'log', 'clay', 'ore', 'rope', 'plank', 'brick', 'ingot', 'concrete', 'steel', 'glass'];
  /* 持ち物で、この段階になるまで一覧に出さない物（数が 0 のあいだ。段階の番号）。レシピ側の stage で作れる・えらべるのも同じ段階 */
  MZ.ITEM_STAGE = { concrete: 3, steel: 4, glass: 4 };

  /* 道具（段 1 さびた・2 石・3 鉄。持つ道具は { axe: 1, pick: 1 }。持ちかえはせず、段の高い方を常に使う） */
  MZ.TOOLS = {
    axe: ['', 'さびた斧', '石の斧', '鉄の斧'],
    pick: ['', 'さびたつるはし', '石のつるはし', '鉄のつるはし'],
    horse: ['', '馬'],     // 厩舎を建てると 1 頭（tools に horse の欄ができる。厩舎をこわしても残る）。乗る・降りるは MZ.ride（player.js）
    car: ['', '自動車'],   // 自動車の販売店を建てると 1 台（tools に car の欄ができる。こわしても残る・2 台目は無い）。乗る・降りるは MZ.ride（player.js）
    bike: ['', '自転車']   // 持っているだけ（1 台。tools に bike の欄ができる）。乗る・降りるは MZ.ride（player.js）
  };

  /* 採れる物。tool：必要な道具（なければ素手）、need：必要な道具の段、n：荒野に置く数、
     minR：小屋からの最小の距離、r：ぶつかる半径（0 は通れる）、back：また生えるまでの秒 */
  MZ.NODES = {
    bush:  { name: '草むら',   verb: 'つむ',   hp: 1,  drops: { grass: 2, stick: 1 }, n: 110, minR: 6,  r: 0,   back: 90 },
    stone: { name: '石ころ',   verb: 'ひろう', hp: 1,  drops: { stone: 1 },           n: 80,  minR: 6,  r: 0,   back: 180 },
    tree:  { name: '木',       verb: '切る',   hp: 5,  drops: { log: 3, stick: 1 },   n: 130, minR: 10, r: 0.5, back: 240, tool: 'axe', need: 1 },
    rock:  { name: '岩',       verb: '掘る',   hp: 6,  drops: { stone: 3 },           n: 60,  minR: 14, r: 0.9, back: 300, tool: 'pick', need: 1 },
    clay:  { name: '粘土の土', verb: '掘る',   hp: 3,  drops: { clay: 2 },            n: 34,  minR: 18, r: 0,   back: 200, tool: 'pick', need: 1 },
    iron:  { name: '鉄の鉱脈', verb: '掘る',   hp: 10, drops: { ore: 4 },             n: 30,  minR: 40, r: 0.9, back: 400, tool: 'pick', need: 2 }
  };

  /* 材料レシピ・工作レシピ。at：近くに必要な設備、stage：解放される段階 */
  MZ.RECIPES = [
    { key: 'rope',  tab: 'mat',  name: 'ロープ',       cost: { grass: 3 },            give: { rope: 1 } },
    { key: 'plank', tab: 'mat',  name: '板',           cost: { log: 1 },              give: { plank: 2 }, at: 'bench' },
    { key: 'brick', tab: 'mat',  name: 'れんが',       cost: { clay: 2, stick: 1 },   give: { brick: 2 }, at: 'kiln' },
    { key: 'ingot', tab: 'mat',  name: '鉄インゴット', cost: { ore: 2, log: 1 },      give: { ingot: 1 }, at: 'furnace' },
    { key: 'concrete', tab: 'mat', name: 'コンクリート', cost: { stone: 2, clay: 1 },  give: { concrete: 2 }, at: 'kiln', stage: 3 },
    { key: 'steel', tab: 'mat', name: '鋼材', cost: { ingot: 2, stick: 1 }, give: { steel: 1 }, at: 'furnace', stage: 4 },
    { key: 'glass', tab: 'mat', name: 'ガラス', cost: { stone: 2 }, give: { glass: 1 }, at: 'furnace', stage: 4 },
    { key: 'axe2',  tab: 'tool', name: '石の斧',       cost: { stick: 2, stone: 3, rope: 1 }, tool: ['axe', 2], at: 'bench', note: '木を速く切れる' },
    { key: 'pick2', tab: 'tool', name: '石のつるはし', cost: { stick: 2, stone: 3, rope: 1 }, tool: ['pick', 2], at: 'bench', note: '鉄の鉱脈を掘れる' },
    { key: 'axe3',  tab: 'tool', name: '鉄の斧',       cost: { plank: 2, ingot: 2, rope: 1 }, tool: ['axe', 3], at: 'bench', stage: 1, note: 'もっと速く切れる' },
    { key: 'pick3', tab: 'tool', name: '鉄のつるはし', cost: { plank: 2, ingot: 2, rope: 1 }, tool: ['pick', 3], at: 'bench', stage: 1, note: 'もっと速く掘れる' },
    { key: 'bike', tab: 'tool', name: '自転車', cost: { ingot: 6, plank: 2, rope: 4 }, tool: ['bike', 1], at: 'bench', stage: 4, note: '1 台。道の外は 12m/s、舗装道路・大通りは 14m/s（B キー／「乗る」ボタン）' }
  ];

  /* 建築レシピ。w：マスの数（正方形）、solid：通れない、home：住める人数、
     water・food：まかなえる人数、stage：解放される段階（0 始まり。無ければ段階 0 から）、
     fixed：こわせない、jobs：働く住民の数（makes があって jobs が無い建物は、人手なしでいつも動く）、makes・every：every 秒ごとに持ち物へ入る物、
     road：道としてつながる、pave：小屋までつながったこの道に面した家は、住める人数が pave ふえる（1 軒に 1 回）、
     shop：店がまかなう人数、staff：歩く姿と表示だけの人数（人口からは引かない）、store：自動でたまる上限をふやす数、
     paved：舗装道路のしるし（needPaved の家・pavedShop の商店が見る）、needPaved：paved のある道に面しているときだけ住める家、pavedShop：paved のある道に面した商店の店の人数、
     power・school：電気・学校がまかなう人数（商店と同じで人手が無くても数える）、smoke：煙を出す建物（smokeAt：煙の出る位置。建物の中心から、向き 0 のときの [x, y, z]（左手系）。人手のある建物は動いているときだけ、人手の無い建物はいつも）、
     wide：大通りのしるし（面した建物の needWide・商業ビルの店・バス停が見る。paved も持つ）、needWide：wide のある道に面しているときだけ住める家（home）、
     park：面した家（home のある建物）の home に足す割合（floor(home × park)。1 軒に 1 回、いちばん大きい物）、spot：住民が歩くよりどころの重み（公園）、
     transit：数えるバス停が足す交通の人数、depot：車庫 1 つが数えるバス停の数、buses：車庫 1 つで走るバスの数（描く数は画質の Q.buses まで。見た目だけ）、
     horse：厩舎のしるし（建てると馬を 1 頭持つ）、omni：厩舎 1 つで走る乗合馬車の台数、horseStops：厩舎 1 つが数える停留所の数、
     horseStop：乗合馬車の停留所のしるし（transit とは別。バス停ではない）、migrateCut：数える停留所 1 つで町の移住の間かくが短くなる割合（合計は T.migrateCutMax まで）、transit：（停留所では）都市で交通がふえる人数、
     craft：工房でつくれる物（MZ.RECIPES の key。1 回ぶんは、そのレシピの cost → give）、
     β0.6.0 の欄：car（自動車の販売店のしるし。建てると自動車を 1 台持つ）・parking（立体駐車場のしるし。数字は 1 つで足す交通の人数。大通りに面したものだけ T.parkMax こまで数える）・
     steam（煙が白い湯気）。food・shop・home の needWide は、その欄がまかなう数を「大通りに面しているときだけ」数える */
  MZ.BUILDS = {
    hut:    { name: '小屋',       w: 2, solid: true, fixed: true },
    fire:   { name: 'たき火',     w: 1, solid: true,  cost: { stick: 3, stone: 2 }, note: 'かざり。あたたかい' },
    bench:  { name: '作業台',     w: 1, solid: true,  cost: { log: 4, stone: 2 }, note: '板・道具をつくれる' },
    road:   { under: true, name: '土の道',     w: 1, solid: false, cost: { stone: 1 }, road: true, note: '道に面した家に人が来る' },
    stoneroad: { under: true, name: '石畳の道', w: 1, solid: false, cost: { stone: 2 }, stage: 2, road: true, pave: 1, note: '土の道と同じにつながる。面した家は 1 人多く住める' },
    house:  { name: '木の家',     w: 2, solid: true,  cost: { plank: 8, log: 4, stone: 4, rope: 2 }, home: 2, note: '2人が住める' },
    field:  { name: '畑',         w: 2, solid: false, cost: { stick: 4, grass: 4 }, food: 4, note: '4人分の食料' },
    bigfield: { name: '大きな畑', w: 3, solid: false, cost: { plank: 8, grass: 10 }, stage: 2, food: 12, makes: { grass: 2 }, every: 40, note: '12人分の食料。人手なしで草もできる' },
    well:   { name: '井戸',       w: 1, solid: true,  cost: { stone: 10, rope: 2, plank: 2 }, water: 10, note: '10人分の水' },
    kiln:   { name: 'かまど',     w: 1, solid: true,  cost: { stone: 8, clay: 4 }, note: '粘土を焼いてれんがにする' },
    furnace: { name: '炉',       w: 1, solid: true,  cost: { stone: 10, brick: 6, clay: 4 }, note: '鉄鉱石をとかして鉄インゴットにする' },
    lumber: { name: 'きこり小屋', w: 2, solid: true,  cost: { plank: 10, stone: 6 }, stage: 1, jobs: 2, makes: { log: 1, stick: 1 }, every: 20, note: '住民2人で原木と枝を自動でつくる' },
    bhouse: { name: 'れんがの家', w: 2, solid: true,  cost: { brick: 12, plank: 6, ingot: 2 }, home: 4, stage: 1, note: '4人が住める' },
    quarry: { name: '採石場',     w: 2, solid: true,  cost: { plank: 12, ingot: 4, rope: 4 }, stage: 2, jobs: 3, makes: { stone: 3 }, every: 30, note: '住民3人で石を自動でつくる' },
    claypit: { name: '粘土採り場', w: 2, solid: true, cost: { plank: 10, stone: 8, rope: 2 }, stage: 2, jobs: 2, makes: { clay: 2 }, every: 30, note: '住民2人で粘土を自動でつくる' },
    workshop: { name: '工房',     w: 2, solid: true,  cost: { brick: 16, plank: 12, ingot: 4 }, stage: 2, jobs: 3, every: 18, smoke: true, smokeAt: [-1.48, 5.5, 0.3], craft: ['plank', 'brick', 'ingot', 'rope', 'concrete', 'steel', 'glass'], note: '住民3人で、えらんだ材料を自動でつくる' },
    shop:   { name: '商店',       w: 2, solid: true,  cost: { brick: 20, plank: 16, ingot: 4 }, stage: 2, shop: 30, pavedShop: 60, staff: 2, note: '30人分の店。舗装道路に面すると 60 人分' },
    storehouse: { name: '倉庫',   w: 3, solid: true,  cost: { brick: 24, plank: 24, ingot: 6 }, stage: 2, store: 150, note: '自動でたまる上限が 150 ふえる' },
    /* β0.4.0 区切り 2：町の建物 6 種と鉱山（村）。見た目はコードの形（GLB は区切り 4） */
    pavedroad: { under: true, name: '舗装道路', w: 1, solid: false, cost: { stone: 2, concrete: 1 }, stage: 3, road: true, pave: 2, paved: true, note: '土の道・石畳と同じにつながる。面した家は 2 人多く住める' },
    apartment: { name: '集合住宅', w: 4, solid: true, cost: { brick: 30, concrete: 30, plank: 20, ingot: 8 }, stage: 3, home: 30, needPaved: true, note: '30 人が住める（舗装道路に面すると 32 人）。小屋までつながった舗装道路に面していないと人が来ない' },
    powerplant: { name: '発電所', w: 3, solid: true, cost: { concrete: 40, brick: 20, ingot: 20 }, stage: 3, power: 200, staff: 3, smoke: true, smokeAt: [-1.4, 16.3, -1.4], note: '200 人分の電気（人口が 200 をこえるのに要る）' },
    school: { name: '学校', w: 3, solid: true, cost: { brick: 40, plank: 30, concrete: 20 }, stage: 3, school: 200, staff: 3, note: '200 人分の学校（人口が 400 をこえるのに要る）' },
    watertower: { name: '給水塔', w: 2, solid: true, cost: { concrete: 20, stone: 20, ingot: 8 }, stage: 3, water: 120, note: '120 人分の水' },
    farm: { name: '農場', w: 4, solid: false, cost: { plank: 30, rope: 6, ingot: 4 }, stage: 3, food: 60, jobs: 3, makes: { grass: 6 }, every: 30, note: '住民 3 人で、60 人分の食料と草を自動でつくる' },
    mine: { name: '鉱山', w: 3, solid: true, cost: { plank: 30, brick: 20, ingot: 6, rope: 6 }, stage: 2, jobs: 5, makes: { ore: 4 }, every: 30, note: '住民 5 人で鉄鉱石を自動でつくる' },
    /* β0.5.0 区切り 2：都市の建物 10 種（段階 4＝都市）。見た目はコードの形（GLB は区切り 5）。staff は歩く姿と表示だけ（人口からは引かない） */
    avenue: { under: true, name: '大通り', w: 3, solid: false, cost: { stone: 8, concrete: 6 }, stage: 4, road: true, pave: 2, paved: true, wide: true, note: '幅 6m の広い道。土の道・石畳・舗装道路とつながる。面した家は 2 人多く住める。住宅ビル・商業ビル・バス停はこれに面す' },
    tower: { name: '住宅ビル', w: 6, solid: true, cost: { concrete: 60, brick: 20, glass: 12, steel: 8 }, lot: 'concrete', stage: 4, home: 120, needWide: true, note: '120 人が住める（10 階建て）。小屋までつながった大通りに面していないと人が来ない' },
    office: { name: '商業ビル', w: 4, solid: true, cost: { concrete: 40, glass: 16, steel: 6 }, lot: 'concrete', stage: 4, shop: 300, needWide: true, note: '300 人分の店。大通りに面していないと数えない' },
    waterworks: { name: '浄水場', w: 4, solid: true, cost: { concrete: 50, stone: 30, steel: 6 }, lot: 'gravel', stage: 4, water: 600, staff: 3, note: '600 人分の水' },
    market: { name: '市場', w: 4, solid: true, cost: { plank: 30, concrete: 20, steel: 4 }, lot: 'concrete', stage: 4, food: 500, staff: 3, note: '500 人分の食料' },
    bigpower: { name: '大きな発電所', w: 4, solid: true, cost: { concrete: 60, brick: 30, steel: 20 }, lot: 'concrete', stage: 4, power: 1000, staff: 4, smoke: true, smokeAt: [[-1.8, 27.3, 2.0], [1.8, 27.3, 2.0]], note: '1000 人分の電気。煙突 2 本から煙' },
    highschool: { name: '高校', w: 4, solid: true, cost: { concrete: 40, brick: 30, plank: 20, glass: 12 }, lot: 'concrete', stage: 4, school: 600, staff: 4, note: '600 人分の学校' },
    busstop: { under: true, name: 'バス停', w: 1, solid: true, cost: { steel: 2, glass: 2 }, lot: 'concrete', stage: 4, transit: 150, note: '大通りに面して置く。交通が 150 人分ふえる（バスの車庫 1 つにつき 12 こまで）' },
    depot: { name: 'バスの車庫', w: 4, solid: true, cost: { concrete: 40, steel: 16 }, lot: 'asphalt', stage: 4, depot: 12, buses: 4, staff: 3, note: 'バスが出る所（4 台）。バス停を 12 こまで数える。大通りに面して置く' },
    park: { under: true, name: '公園', w: 3, solid: false, cost: { plank: 6, stone: 12, log: 4 }, stage: 4, park: 0.1, spot: 20, note: '面した家は、住める人数が 1 割（切り捨て）ふえる。道につながっていなくてよい' },
    /* β0.5.1：厩舎と乗合馬車の停留所（段階 3＝町）。見た目はコードの形（GLB は手順 2） */
    stable: { name: '厩舎', w: 3, solid: true, cost: { plank: 30, brick: 12, log: 10, grass: 40 }, stage: 3, horse: true, omni: 1, horseStops: 6, note: '建てると馬を 1 頭手に入れる（H キーで乗る。こわしても馬は残る）。乗合馬車が 1 台走り、停留所を 6 こまで数える' },
    /* β0.6.0 区切り 2：大都市の建物 8 種（段階 5＝大都市）。見た目はコードの形（GLB は区切り 4）。staff は歩く姿と表示だけ */
    skyapt: { name: '高層マンション', w: 8, solid: true, cost: { concrete: 160, steel: 30, glass: 40 }, lot: 'concrete', stage: 5, home: 400, needWide: true, note: '400 人が住める（25 階建て・約 80m）。小屋までつながった大通りに面していないと人が来ない' },
    skyoffice: { name: '高層オフィス', w: 6, solid: true, cost: { concrete: 100, steel: 30, glass: 50 }, lot: 'concrete', stage: 5, shop: 1200, needWide: true, staff: 6, note: '1200 人分の店（下は店、上は事務所。20 階建て・約 70m）。大通りに面していないと数えない' },
    waterplant: { name: '浄水センター', w: 6, solid: true, cost: { concrete: 120, stone: 60, steel: 20 }, lot: 'concrete', stage: 5, water: 3000, staff: 4, note: '3000 人分の水' },
    logistics: { name: '物流センター', w: 6, solid: true, cost: { concrete: 80, steel: 40, plank: 20 }, lot: 'asphalt', stage: 5, food: 3000, needWide: true, staff: 5, note: '3000 人分の食料（トラックの着く大きな倉庫）。大通りに面していないと数えない' },
    gasplant: { name: 'ガス発電所', w: 6, solid: true, cost: { concrete: 100, steel: 60, brick: 20 }, lot: 'concrete', stage: 5, power: 3000, staff: 4, smoke: true, steam: true, smokeAt: [-2.0, 30.5, -2.0], note: '3000 人分の電気。煙突 1 本から白い湯気' },
    university: { name: '大学', w: 8, solid: true, cost: { concrete: 120, brick: 60, glass: 30, plank: 30 }, lot: 'concrete', stage: 5, school: 3000, staff: 6, note: '3000 人分の学校（校舎・時計台・広場）' },
    parking: { name: '立体駐車場', w: 4, solid: true, cost: { concrete: 60, steel: 20 }, lot: 'asphalt', stage: 5, parking: 400, needWide: true, note: '大通りに面して置く。交通が 400 人分ふえる（10 こまで数える）。街を走る車がふえる（1 つにつき 3 台）' },
    dealer: { name: '自動車の販売店', w: 4, solid: true, cost: { concrete: 30, glass: 20, steel: 10 }, lot: 'asphalt', stage: 5, car: true, shop: 300, staff: 2, note: '建てると自動車を 1 台手に入れる（C キーで乗る。こわしても残る）。300 人分の店。大通りに面すると街の車が出る' },
    horsestop: { under: true, name: '乗合馬車の停留所', w: 1, solid: true, cost: { plank: 6, brick: 4, ingot: 1 }, stage: 3, horseStop: true, migrateCut: 0.05, transit: 50, note: '舗装道路に面して置く。町では移住が 5% 速くなる（厩舎 1 つにつき 6 こまで。最大 30%）、都市では交通が 50 人分ふえる' },
    /* β0.6.1 区切り 1：高速道路の部品 3 種（段階 5＝大都市。高架の層 layers.over に置く）。over：高架の部品、d：奥行き（マス。無ければ w）、
       hwy：形（straight・curve・ramp。部品の道すじ・口・柱は town.js の HWY 表が持つ）、under：この建物の上に高速道路があってよい（道・公園・バス停）。見た目はコードの形（GLB は区切り 4） */
    hwy: { name: '高速道路（まっすぐ）', w: 6, solid: false, over: true, hwy: 'straight', cost: { concrete: 24, steel: 9 }, stage: 5, note: '高さ 6m の高架。幅 12m（片側 2 車線）。口どうしを向かい合わせてつなぐ。土地の端までつながると、出入口が交通 2,000 人分' },
    hwycurve: { name: '高速道路（大きな曲がり）', w: 18, solid: false, over: true, hwy: 'curve', cost: { concrete: 150, steel: 60 }, stage: 5, note: '90 度の曲がり（中心の線の半径 30m）。18×18 マス' },
    hwyramp: { name: '高速道路の出入口（坂）', w: 6, d: 18, solid: false, over: true, hwy: 'ramp', cost: { concrete: 60, steel: 18 }, stage: 5, note: '高さ 6m から地面まで下りる坂（長さ 36m）。正面を大通りにつなぐ。下は空き地だけ。土地の端までつながった線の上で、大通りに面していると交通 2,000 人分（3 こまで）' },
    /* β0.6.2：分かれ道（Y 字。1 本が左右 2 本に分かれる）とインターチェンジ（本線の横に、地面まで下りる坂 2 本。出入口として交通に数える） */
    hwyfork: { name: '高速道路（分かれ道）', w: 18, solid: false, over: true, hwy: 'fork', cost: { concrete: 110, steel: 40 }, stage: 5, note: '1 本が左右 2 本に分かれる Y 字（枝は中心どうし 24m）。口は 3 つ。回すと「合流」にもなる。18×18 マス' },
    hwyic: { name: '高速道路のインターチェンジ', w: 18, solid: false, over: true, hwy: 'ic', cost: { concrete: 140, steel: 45 }, stage: 5, note: '本線（高さ 6m）の両横に、地面まで下りる坂（出口と入口）。坂の下の正面を大通りにつなぐ。下は空き地だけ。土地の端までつながった線の上で、大通りに面すると交通が 2000 人分（出入口と合わせて 3 こまで）' },
    /* β0.6.3：地下鉄（段階 5＝大都市）。sub：地下鉄の部品（depot＝車両基地 8×8・station＝駅の入口 2×2（地下のホームは 4×36 マス＝8m×72m。入口を真ん中に、回す向きにのびる）・track＝線路（地下。
       駅と駅を結ぶ。マスには置かず、MZ.metro が 2 つを指して引く。cost は 6m ごと））。hole：地面のシェーダーが描かないマス（駅の入口は全部・車両基地は口の 4×4）。見た目はコードの形（GLB は区切り 4） */
    metrodepot: { name: '車両基地', w: 8, solid: true, sub: 'depot', hole: true, cost: { concrete: 100, steel: 40 }, lot: 'concrete', stage: 5, note: '地下鉄の線の始まり（1 つで線 1 本）。口から地下へ下りる線路が見える。8×8 マス' },
    substation: { name: '地下鉄の駅', w: 2, solid: false, sub: 'station', hole: true, cost: { concrete: 40, steel: 8, glass: 4 }, stage: 5, note: '道に面して置く。入口の階段を下りると地下のホーム（深さ 12m・4×36 マス）。車両基地とつながった線の上にあると、交通が 1,000 人分（数に上限なし）' },
    subtrack: { name: '線路（地下）', w: 1, solid: false, sub: 'track', track: true, cost: { concrete: 3, steel: 2 }, stage: 5, note: '車両基地（または線の端の駅）→ 次の駅、の順に 2 つ指すと、まっすぐ・L 字に自動で引く（6m ごとに材料）。線は 3 本まで・1 本に駅 8 つまで' }
  };
  MZ.BUILD_ORDER = ['bench', 'road', 'stoneroad', 'house', 'field', 'bigfield', 'well', 'fire', 'kiln', 'furnace', 'lumber', 'bhouse', 'quarry', 'claypit', 'workshop', 'shop', 'storehouse', 'mine', 'pavedroad', 'apartment', 'powerplant', 'school', 'watertower', 'farm',
    'avenue', 'tower', 'office', 'waterworks', 'market', 'bigpower', 'highschool', 'busstop', 'depot', 'park',
    'stable', 'horsestop',
    'skyapt', 'skyoffice', 'waterplant', 'logistics', 'gasplant', 'university', 'parking', 'dealer',
    'hwy', 'hwycurve', 'hwyramp', 'hwyfork', 'hwyic',
    'metrodepot', 'substation', 'subtrack'];

  /* 自動でたまる材料の上限（どの物も同じ）。倉庫の store をたす。建物を数える街の側（town.js）が MZ.autoCap を作る */

  /* 区画の種類（β0.3.0）：区画のキー "cx,cz"（北は +z、東は +x）から毎回同じに決まる。"0,0" は「もとの土地」（採れる物は今のまま）。
     種類の mult は、採れる物の数（NODES[k].n）に掛ける倍率（無ければ 1） */
  MZ.CHUNK_KINDS = {
    '0,0': 'home',
    '0,1': 'forest', '1,0': 'rocky', '0,-1': 'clayland', '-1,0': 'forest',
    '1,1': 'rocky', '1,-1': 'clayland', '-1,-1': 'rocky', '-1,1': 'clayland'
  };
  MZ.KINDS = {
    home:     { name: 'もとの土地', mult: {} },
    forest:   { name: '森', mult: { tree: 2 } },
    rocky:    { name: '岩場', mult: { rock: 3, iron: 3 } },
    clayland: { name: '粘土の土地', mult: { clay: 3 } }
  };
  /* 土地を広げる材料。持っている区画の数 n（もとの区画は数えない。広げる 1 回めが 1）に対して、upto が n 以上の最初の行。条件は段階が T.villageStage 以上 */
  MZ.LAND_COST = [
    { upto: 2, cost: { plank: 40, stone: 40, rope: 5 } },
    { upto: 4, cost: { plank: 80, stone: 80, brick: 40 } },
    { upto: 8, cost: { plank: 120, stone: 120, brick: 80, ingot: 10 } }
  ];

  /* 段階（人口で上がる）。banner：その段階になったときに出す文（無ければ「○○になった！」）。町より先は今後の版で中身を足す */
  MZ.STAGES = [
    { name: '開拓', pop: 0 },
    { name: '集落', pop: 10, banner: '集落になった！ きこり小屋・れんがの家・鉄の道具が作れる' },
    { name: '村',   pop: 50, banner: '村になった！ 石畳・採石場・粘土採り場・工房・商店・倉庫・大きな畑・鉱山が作れる' },
    { name: '町',   pop: 200, banner: '町になった！ 舗装道路・集合住宅・発電所・学校・給水塔・農場・厩舎・乗合馬車の停留所・コンクリートが作れる' },
    { name: '都市', pop: 1000, banner: '都市になった！ 大通り・住宅ビル・商業ビル・浄水場・市場・大きな発電所・高校・公園・バス停・バスの車庫・自転車・鋼材・ガラスが作れる' },
    { name: '大都市', pop: 5000, banner: '大都市になった！ 高層マンション・高層オフィス・浄水センター・物流センター・ガス発電所・大学・立体駐車場・自動車の販売店が作れる' }
  ];
})();
