/* 荒野開拓記（仮） — 描画の層：資産（写真の質感・空の表・.glb）の一覧と読み込み
   - MANIFEST に書いた組だけを読む。モデルを足すときは、assets/models/ にファイルを置き、MANIFEST に 1 行足す（下の「建物」）。
   - まず fetch で取りに行って進み具合を数え（タイトル画面の「準備中 n／m」）、そのあと Babylon が同じ URL を読む（キャッシュが効く）。
   - 同時に読むのは 5 本までの待ち行列（必須 → 木・岩 → 建物 → 人 → 道具・低木の順）。20 秒間ひとつも届かないと打ち切り、失敗は 3 秒後・8 秒後に読み直す。
     それでも読めなかった組は、使う側がコードの形のまま進む。画質を変えたとき（loadTier）に、読めなかったファイルは取りに行き直す。
   - data URI と .txt はやめた（公開先が .glb を配れる）。 */
(function () {
  const MZ = window.MZ, B = BABYLON, G = MZ.gfx;

  const T = 'assets/tex/', M = 'assets/models/';
  /* 組：{ id, tiers（どの画質で読むか）, files（画質ごとの一覧を返す関数、または配列）, required（タイトルの「はじめる」を待たせる） } */
  const photo = (n, colOnly) => tier => {
    if (tier === 'low') return [T + n + '_col_s.jpg'];
    if (colOnly) return [T + n + '_col.jpg'];
    return tier === 'high' ? [T + n + '_col.jpg', T + n + '_nrm.jpg', T + n + '_orm.jpg'] : [T + n + '_col.jpg', T + n + '_nrm_s.jpg'];
  };
  /* 近く用の建物・道具・採れる物の写真（assets/models/tex/m_<材質>_<種類>_<px>.jpg）。GLB は写真を中に持たず、外の画像（uri は tex/m_….jpg。`..` は使えない）として指す。
     BTEX は「高と中で読む」写真の名前（法線の 1024 は高だけ。中は texUrl で 512 に読みかえる）。BTEX_USERS は写真を使う GLB の名前（写真がそろってから読む）。
     足すときは、写真を assets/models/tex/ に置き（APP11 を抜いてから）、ここへ足す */
  G.BTEX = ['m_bark_col_1024.jpg', 'm_bark_col_512.jpg', 'm_bark_nrm_1024.jpg', 'm_bark_nrm_512.jpg', 'm_bark_orm_512.jpg', 'm_brick_col_1024.jpg', 'm_brick_nrm_1024.jpg', 'm_brick_orm_512.jpg', 'm_clay_col_1024.jpg', 'm_clay_nrm_1024.jpg', 'm_clay_orm_512.jpg', 'm_hwood_col_512.jpg', 'm_hwood_nrm_512.jpg', 'm_hwood_orm_512.jpg', 'm_iron_col_256.jpg', 'm_iron_nrm_256.jpg', 'm_iron_orm_256.jpg', 'm_leather_col_512.jpg', 'm_leather_nrm_512.jpg', 'm_leather_orm_512.jpg', 'm_linen_col_512.jpg', 'm_linen_nrm_512.jpg', 'm_linen_orm_512.jpg', 'm_mud_col_1024.jpg', 'm_mud_nrm_1024.jpg', 'm_mud_orm_512.jpg', 'm_rust_col_512.jpg', 'm_rust_nrm_512.jpg', 'm_rust_orm_512.jpg', 'm_soil_col_1024.jpg', 'm_soil_nrm_1024.jpg', 'm_soil_orm_512.jpg', 'm_steel_col_512.jpg', 'm_steel_nrm_512.jpg', 'm_steel_orm_512.jpg', 'm_stone_col_1024.jpg', 'm_stone_col_256.jpg', 'm_stone_col_512.jpg', 'm_stone_nrm_1024.jpg', 'm_stone_nrm_256.jpg', 'm_stone_nrm_512.jpg', 'm_stone_orm_256.jpg', 'm_stone_orm_512.jpg', 'm_straw_col_512.jpg', 'm_straw_nrm_512.jpg', 'm_straw_orm_512.jpg', 'm_wood_col_1024.jpg', 'm_wood_col_512.jpg', 'm_wood_nrm_1024.jpg', 'm_wood_nrm_512.jpg', 'm_wood_orm_512.jpg'];
  G.BTEX_USERS = ['b_hut', 'b_house', 'b_bhouse', 'b_well', 'b_fire', 'b_kiln', 'b_furnace', 'b_field', 'b_lumber', 'b_n_clay', 'b_n_iron', 'b_tool_axe1', 'b_tool_axe2', 'b_tool_axe3', 'b_tool_pick1', 'b_tool_pick2', 'b_tool_pick3', 'b_bigfield', 'b_claypit', 'b_quarry', 'b_workshop', 'b_shop', 'b_storehouse', 'b_apartment', 'b_powerplant', 'b_school', 'b_watertower', 'b_farm', 'b_mine', 'b_tower', 'b_office', 'b_waterworks', 'b_market', 'b_bigpower', 'b_highschool', 'b_busstop', 'b_busstop_b', 'b_busstop_c', 'b_depot', 'b_park', 'b_bus', 'b_bike', 'b_stable', 'b_horsestop', 'b_horse_v3', 'b_omnibus', 'b_skyapt', 'b_skyoffice', 'b_waterplant', 'b_logistics', 'b_gasplant', 'b_university', 'b_parking', 'b_dealer', 'b_hwy', 'b_hwycurve', 'b_hwyramp', 'b_hwypier', 'b_hwyfork', 'b_hwyic', 'b_subway_ent', 'b_subway_depot', 'b_subway_platform'];
  /* 町の建物（β0.4.0）の写真：コンクリート（集合住宅・発電所・学校）と馬の毛並み（coat）。町の組なので、村になってから読む（BTEX と同じ決まり：BTEX_TOWN_USERS の GLB は、これも決着してから読む） */
  G.BTEX_TOWN = ['m_coat_col_512.jpg', 'm_coat_nrm_512.jpg', 'm_coat_orm_512.jpg', 'm_concrete_col_512.jpg', 'm_concrete_nrm_512.jpg', 'm_concrete_orm_512.jpg'];
  G.BTEX_TOWN_USERS = ['b_horse_v3', 'b_apartment', 'b_powerplant', 'b_school', 'b_watertower', 'b_farm', 'b_mine', 'b_tower', 'b_office', 'b_waterworks', 'b_market', 'b_bigpower', 'b_highschool', 'b_busstop', 'b_busstop_b', 'b_busstop_c', 'b_depot', 'b_park', 'b_skyapt', 'b_waterplant', 'b_logistics', 'b_gasplant', 'b_parking', 'b_dealer', 'b_hwy', 'b_hwycurve', 'b_hwyramp', 'b_hwypier', 'b_hwyfork', 'b_hwyic', 'b_subway_ent', 'b_subway_depot', 'b_subway_platform'];   // 都市・大都市の建物（コンクリート）もここ
  /* 都市の建物（β0.5.0）の写真：公園の葉（m_leaves_col_512）。都市の組（city: true）なので、段階が町になってから読む。BTEX_CITY_USERS の GLB は、これも決着してから読む */
  G.BTEX_CITY = ['m_leaves_col_512.jpg'];
  G.BTEX_CITY_USERS = ['b_park', 'b_university', 'b_dealer'];   // 大学・販売店の植木も同じ葉（β0.6.8）
  /* 大都市の建物（β0.6.0 区切り 4）の遠く用・最遠が共有する、焼き込み写真 1 枚（m_<種類>_bake.jpg。GLB の外の画像）。大都市の組（metro: true。段階が都市になってから）。
     低も最遠を読むので、低も読む。BTEX_METRO_USERS の GLB（遠く用・最遠）は、この写真が決着してから読む。写真が読めなければ、その GLB は読めず、コードの形のまま */
  G.BTEX_METRO = ['skyapt', 'skyoffice', 'waterplant', 'logistics', 'gasplant', 'university', 'parking', 'dealer', 'hwy', 'hwycurve', 'hwyramp', 'hwyfork', 'hwyic', 'subway_ent', 'subway_depot'].map(k => 'm_' + k + '_bake.jpg');   // 高速道路の 3 種（β0.6.1 区切り 4）も同じ焼き込み写真
  G.BTEX_METRO_USERS = [].concat.apply([], ['skyapt', 'skyoffice', 'waterplant', 'logistics', 'gasplant', 'university', 'parking', 'dealer', 'hwy', 'hwycurve', 'hwyramp', 'hwyfork', 'hwyic', 'subway_ent', 'subway_depot'].map(k => ['b_' + k + '_far', 'b_' + k + '_xfar']));
  /* 高速道路の部品（β0.6.1 区切り 4）の近く用の写真：舗装道路の写真を 512px にした m_asphalt_*（上の面）。げた・壁・柱のコンクリートは BTEX_TOWN。高・中だけ（低は最遠だけ読む）。
     BTEX_HWY_USERS の GLB（近く用）は、これも決着してから読む。柱の遠く用（b_hwypier_far）は色だけで写真なし */
  G.BTEX_HWY = ['m_asphalt_col_512.jpg', 'm_asphalt_nrm_512.jpg', 'm_asphalt_orm_512.jpg'];
  G.BTEX_HWY_USERS = ['b_hwy', 'b_hwycurve', 'b_hwyramp', 'b_hwyfork', 'b_hwyic'];
  /* 地下鉄（β0.6.3 区切り 4）の近く用の新しい写真：タイル・看板（btex_sub。入口とホームが使う。大都市の組）と、電車のステンレスのよごれ（btex_under。地下の組）。コンクリート・鋼材・石・木は今ある写真。
     写真の元は APP11 の無い物。看板の法線は _nrm_1024 の名前（高は _1024b・中は _512 に読みかえる） */
  G.BTEX_SUB = ['m_tile_col_512.jpg', 'm_tile_nrm_512.jpg', 'm_tile_orm_512.jpg', 'm_sign_col_1024.jpg', 'm_sign_nrm_1024.jpg', 'm_sign_orm_512.jpg'];
  G.BTEX_SUB_USERS = ['b_subway_ent', 'b_subway_platform'];
  G.BTEX_UNDER = ['m_stain_col_512.jpg', 'm_stain_nrm_512.jpg', 'm_stain_orm_512.jpg', 'm_train_depot_bake.jpg'];   // 最後の 1 枚は、電車の遠く用（車両基地に止めた電車）の焼き込み写真
  G.BTEX_UNDER_USERS = ['b_train_mid', 'b_train_head', 'b_train_depot_far'];
  /* 中画質だけ法線を 512 に読みかえる（高は何もしない）。Babylon が外の画像を取りに行く URL にも同じ関数を通す */
  /* 高は法線の 1024 を、質を下げて作り直した _nrm_1024b.jpg に読みかえる（β0.6.0。7 枚で 0.9 MiB 減る。URL に ?v= が付かないので、古い物がブラウザに残らないよう名前を変えた。GLB・BTEX の名前は _nrm_1024.jpg のまま） */
  G.texUrl = (u, tier) => /\/tex\/m_[a-z]+_nrm_1024\.jpg$/.test(u) ? (tier === 'mid' ? u.replace('_nrm_1024.jpg', '_nrm_512.jpg') : tier === 'high' ? u.replace('_nrm_1024.jpg', '_nrm_1024b.jpg') : u) : u;
  if (B.SceneLoader && B.SceneLoader.OnPluginActivatedObservable) {
    B.SceneLoader.OnPluginActivatedObservable.add(p => { if (p.name === 'gltf') p.preprocessUrlAsync = u => Promise.resolve(G.texUrl(u, G.key)); });
  }
  G.MANIFEST = [
    /* 必須：空の表・空のドーム・地面の写真（土・道・畑） */
    { id: 'sky', required: true, tiers: ['high', 'mid', 'low'], files: [T + 'sky_ibl.png', T + 'sky.jpg'] },
    { id: 'ground', required: true, tiers: ['high', 'mid', 'low'], files: photo('ground') },
    { id: 'path', required: true, tiers: ['high', 'mid', 'low'], files: photo('path', true) },
    { id: 'farm', required: true, tiers: ['high', 'mid', 'low'], files: photo('farm') },
    { id: 'stone', required: false, tiers: ['high', 'mid', 'low'], files: photo('stone') },
    { id: 'cobble', required: false, tiers: ['high', 'mid', 'low'], files: photo('cobble') },   // 石畳の道（高は col・nrm・orm、中は col・nrm_s、低は col_s）
    /* 採れる物（木・岩・切り株・倒木・低木・枯れ枝）。低は読まない */
    { id: 'treetex', required: false, tiers: ['high', 'mid'], files: [T + 'tree_leaves.webp', T + 'bark_col.jpg', T + 'bark_nrm_s.jpg', T + 'bark2_col.jpg', T + 'bark2_nrm_s.jpg', T + 'log_col_s.jpg', T + 'log_nrm_s.jpg'] },
    { id: 'rocks', required: false, tiers: ['high', 'mid'], models: ['rock_a', 'rock_b', 'rock_c'] },
    { id: 'wood', required: false, tiers: ['high', 'mid'], models: ['stump', 'deadlog'] },
    { id: 'trees', required: false, tiers: ['high', 'mid'], models: ['tree_pine', 'tree_spruce', 'tree_cottonwood', 'tree_poplar', 'tree_dead'] },
    { id: 'plants', required: false, tiers: ['high', 'mid'], models: ['bush', 'twigs'] },
    /* 建物・人・道具（Blender のモデルが届いたら、ここに 1 行ずつ足す。近く用 b_<種類>.glb と遠く用 b_<種類>_far.glb）。
       作業台・小屋・木の家・井戸・たき火・かまど・炉・畑・きこり小屋・れんがの家が届いている（人・道具はまだ） */
    { id: 'btex', required: false, tiers: ['high', 'mid'], files: tier => G.BTEX.map(f => G.texUrl(M + 'tex/' + f, tier)) },
    { id: 'b_bench', required: false, tiers: ['high', 'mid'], models: ['b_bench'] },
    { id: 'b_bench_far', required: false, tiers: ['high', 'mid'], models: ['b_bench_far'] },
    { id: 'b_bench_xfar', required: false, tiers: ['high', 'mid', 'low'], models: ['b_bench_xfar'] },
    { id: 'b_hut', required: false, tiers: ['high', 'mid'], models: ['b_hut'] },
    { id: 'b_hut_far', required: false, tiers: ['high', 'mid'], models: ['b_hut_far'] },
    { id: 'b_hut_xfar', required: false, tiers: ['high', 'mid', 'low'], models: ['b_hut_xfar'] },
    { id: 'b_house', required: false, tiers: ['high', 'mid'], models: ['b_house'] },
    { id: 'b_house_far', required: false, tiers: ['high', 'mid'], models: ['b_house_far'] },
    { id: 'b_house_xfar', required: false, tiers: ['high', 'mid', 'low'], models: ['b_house_xfar'] },
    { id: 'b_well', required: false, tiers: ['high', 'mid'], models: ['b_well'] },
    { id: 'b_well_far', required: false, tiers: ['high', 'mid'], models: ['b_well_far'] },
    { id: 'b_well_xfar', required: false, tiers: ['high', 'mid', 'low'], models: ['b_well_xfar'] },
    { id: 'b_fire', required: false, tiers: ['high', 'mid'], models: ['b_fire'] },
    { id: 'b_fire_far', required: false, tiers: ['high', 'mid'], models: ['b_fire_far'] },
    { id: 'b_fire_xfar', required: false, tiers: ['high', 'mid', 'low'], models: ['b_fire_xfar'] },
    { id: 'b_kiln', required: false, tiers: ['high', 'mid'], models: ['b_kiln'] },
    { id: 'b_kiln_far', required: false, tiers: ['high', 'mid'], models: ['b_kiln_far'] },
    { id: 'b_kiln_xfar', required: false, tiers: ['high', 'mid', 'low'], models: ['b_kiln_xfar'] },
    { id: 'b_furnace', required: false, tiers: ['high', 'mid'], models: ['b_furnace'] },
    { id: 'b_furnace_far', required: false, tiers: ['high', 'mid'], models: ['b_furnace_far'] },
    { id: 'b_furnace_xfar', required: false, tiers: ['high', 'mid', 'low'], models: ['b_furnace_xfar'] },
    { id: 'b_field', required: false, tiers: ['high', 'mid'], models: ['b_field'] },
    { id: 'b_field_far', required: false, tiers: ['high', 'mid'], models: ['b_field_far'] },
    { id: 'b_field_xfar', required: false, tiers: ['high', 'mid', 'low'], models: ['b_field_xfar'] },
    { id: 'b_lumber', required: false, tiers: ['high', 'mid'], models: ['b_lumber'] },
    { id: 'b_lumber_far', required: false, tiers: ['high', 'mid'], models: ['b_lumber_far'] },
    { id: 'b_lumber_xfar', required: false, tiers: ['high', 'mid', 'low'], models: ['b_lumber_xfar'] },
    { id: 'b_bhouse', required: false, tiers: ['high', 'mid'], models: ['b_bhouse'] },
    { id: 'b_bhouse_far', required: false, tiers: ['high', 'mid'], models: ['b_bhouse_far'] },
    { id: 'b_bhouse_xfar', required: false, tiers: ['high', 'mid', 'low'], models: ['b_bhouse_xfar'] },
    /* 村の建物 6 種（β0.3.0）。近く用・遠く用は高・中、最遠は全部（低は最遠だけを使う）。工房は最遠のファイルが無く、遠く用を最遠に使う（遠く用は全部で読む） */
    { id: 'b_bigfield', required: false, tiers: ['high', 'mid'], models: ['b_bigfield'] },
    { id: 'b_bigfield_far', required: false, tiers: ['high', 'mid'], models: ['b_bigfield_far'] },
    { id: 'b_bigfield_xfar', required: false, tiers: ['high', 'mid', 'low'], models: ['b_bigfield_xfar'] },
    { id: 'b_claypit', required: false, tiers: ['high', 'mid'], models: ['b_claypit'] },
    { id: 'b_claypit_far', required: false, tiers: ['high', 'mid'], models: ['b_claypit_far'] },
    { id: 'b_claypit_xfar', required: false, tiers: ['high', 'mid', 'low'], models: ['b_claypit_xfar'] },
    { id: 'b_quarry', required: false, tiers: ['high', 'mid'], models: ['b_quarry'] },
    { id: 'b_quarry_far', required: false, tiers: ['high', 'mid'], models: ['b_quarry_far'] },
    { id: 'b_quarry_xfar', required: false, tiers: ['high', 'mid', 'low'], models: ['b_quarry_xfar'] },
    { id: 'b_shop', required: false, tiers: ['high', 'mid'], models: ['b_shop'] },
    { id: 'b_shop_far', required: false, tiers: ['high', 'mid'], models: ['b_shop_far'] },
    { id: 'b_shop_xfar', required: false, tiers: ['high', 'mid', 'low'], models: ['b_shop_xfar'] },
    { id: 'b_storehouse', required: false, tiers: ['high', 'mid'], models: ['b_storehouse'] },
    { id: 'b_storehouse_far', required: false, tiers: ['high', 'mid'], models: ['b_storehouse_far'] },
    { id: 'b_storehouse_xfar', required: false, tiers: ['high', 'mid', 'low'], models: ['b_storehouse_xfar'] },
    { id: 'b_workshop', required: false, tiers: ['high', 'mid'], models: ['b_workshop'] },
    { id: 'b_workshop_far', required: false, tiers: ['high', 'mid'], models: ['b_workshop_far'] },
    { id: 'b_workshop_xfar', required: false, tiers: ['high', 'mid', 'low'], models: ['b_workshop_xfar'] },
    /* 町の建物 6 種（β0.4.0。集合住宅・発電所・学校・給水塔・農場・鉱山）と、舗装道路の写真・コンクリートの写真。town: true の組は、段階が「村」になってから待ち行列に入れる（loadTier・townCheck） */
    { id: 'asphalt', town: true, required: false, tiers: ['high', 'mid', 'low'], files: photo('asphalt') },   // 舗装道路（高は col・nrm・orm、中は col・nrm_s、低は col_s）
    { id: 'btex_town', town: true, required: false, tiers: ['high', 'mid'], files: tier => G.BTEX_TOWN.map(f => G.texUrl(M + 'tex/' + f, tier)) },
    { id: 'b_apartment', town: true, required: false, tiers: ['high', 'mid'], models: ['b_apartment'] },
    { id: 'b_apartment_far', town: true, required: false, tiers: ['high', 'mid'], models: ['b_apartment_far'] },
    { id: 'b_apartment_xfar', town: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_apartment_xfar'] },
    { id: 'b_powerplant', town: true, required: false, tiers: ['high', 'mid'], models: ['b_powerplant'] },
    { id: 'b_powerplant_far', town: true, required: false, tiers: ['high', 'mid'], models: ['b_powerplant_far'] },
    { id: 'b_powerplant_xfar', town: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_powerplant_xfar'] },
    { id: 'b_school', town: true, required: false, tiers: ['high', 'mid'], models: ['b_school'] },
    { id: 'b_school_far', town: true, required: false, tiers: ['high', 'mid'], models: ['b_school_far'] },
    { id: 'b_school_xfar', town: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_school_xfar'] },
    { id: 'b_watertower', town: true, required: false, tiers: ['high', 'mid'], models: ['b_watertower'] },
    { id: 'b_watertower_far', town: true, required: false, tiers: ['high', 'mid'], models: ['b_watertower_far'] },
    { id: 'b_watertower_xfar', town: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_watertower_xfar'] },
    { id: 'b_farm', town: true, required: false, tiers: ['high', 'mid'], models: ['b_farm'] },
    { id: 'b_farm_far', town: true, required: false, tiers: ['high', 'mid'], models: ['b_farm_far'] },
    { id: 'b_farm_xfar', town: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_farm_xfar'] },
    { id: 'b_mine', town: true, required: false, tiers: ['high', 'mid'], models: ['b_mine'] },
    { id: 'b_mine_far', town: true, required: false, tiers: ['high', 'mid'], models: ['b_mine_far'] },
    { id: 'b_mine_xfar', town: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_mine_xfar'] },
    /* 都市の建物 9 種（β0.5.0。住宅ビル・商業ビル・浄水場・市場・大きな発電所・高校・バス停・車庫・公園）・バス・自転車と、公園の葉の写真。city: true の組は、段階が「町」になってから待ち行列に入れる（loadTier・cityCheck）。
       バスは近く用・遠く用・最遠、自転車は近く用・遠く用だけ（低は自転車の遠く用を使う） */
    { id: 'btex_city', city: true, required: false, tiers: ['high', 'mid'], files: tier => G.BTEX_CITY.map(f => G.texUrl(M + 'tex/' + f, tier)) },
    { id: 'b_tower', city: true, required: false, tiers: ['high', 'mid'], models: ['b_tower'] },
    { id: 'b_tower_far', city: true, required: false, tiers: ['high', 'mid'], models: ['b_tower_far'] },
    { id: 'b_tower_xfar', city: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_tower_xfar'] },
    { id: 'b_office', city: true, required: false, tiers: ['high', 'mid'], models: ['b_office'] },
    { id: 'b_office_far', city: true, required: false, tiers: ['high', 'mid'], models: ['b_office_far'] },
    { id: 'b_office_xfar', city: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_office_xfar'] },
    { id: 'b_waterworks', city: true, required: false, tiers: ['high', 'mid'], models: ['b_waterworks'] },
    { id: 'b_waterworks_far', city: true, required: false, tiers: ['high', 'mid'], models: ['b_waterworks_far'] },
    { id: 'b_waterworks_xfar', city: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_waterworks_xfar'] },
    { id: 'b_market', city: true, required: false, tiers: ['high', 'mid'], models: ['b_market'] },
    { id: 'b_market_far', city: true, required: false, tiers: ['high', 'mid'], models: ['b_market_far'] },
    { id: 'b_market_xfar', city: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_market_xfar'] },
    { id: 'b_bigpower', city: true, required: false, tiers: ['high', 'mid'], models: ['b_bigpower'] },
    { id: 'b_bigpower_far', city: true, required: false, tiers: ['high', 'mid'], models: ['b_bigpower_far'] },
    { id: 'b_bigpower_xfar', city: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_bigpower_xfar'] },
    { id: 'b_highschool', city: true, required: false, tiers: ['high', 'mid'], models: ['b_highschool'] },
    { id: 'b_highschool_far', city: true, required: false, tiers: ['high', 'mid'], models: ['b_highschool_far'] },
    { id: 'b_highschool_xfar', city: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_highschool_xfar'] },
    { id: 'b_busstop', city: true, required: false, tiers: ['high', 'mid'], models: ['b_busstop'] },
    { id: 'b_busstop_far', city: true, required: false, tiers: ['high', 'mid'], models: ['b_busstop_far'] },
    { id: 'b_busstop_xfar', city: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_busstop_xfar'] },
    { id: 'b_busstop_b', city: true, required: false, tiers: ['high', 'mid'], models: ['b_busstop_b'] },
    { id: 'b_busstop_b_far', city: true, required: false, tiers: ['high', 'mid'], models: ['b_busstop_b_far'] },
    { id: 'b_busstop_b_xfar', city: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_busstop_b_xfar'] },
    { id: 'b_busstop_c', city: true, required: false, tiers: ['high', 'mid'], models: ['b_busstop_c'] },
    { id: 'b_busstop_c_far', city: true, required: false, tiers: ['high', 'mid'], models: ['b_busstop_c_far'] },
    { id: 'b_busstop_c_xfar', city: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_busstop_c_xfar'] },
    { id: 'b_depot', city: true, required: false, tiers: ['high', 'mid'], models: ['b_depot'] },
    { id: 'b_depot_far', city: true, required: false, tiers: ['high', 'mid'], models: ['b_depot_far'] },
    { id: 'b_depot_xfar', city: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_depot_xfar'] },
    { id: 'b_park', city: true, required: false, tiers: ['high', 'mid'], models: ['b_park'] },
    { id: 'b_park_far', city: true, required: false, tiers: ['high', 'mid'], models: ['b_park_far'] },
    { id: 'b_park_xfar', city: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_park_xfar'] },
    { id: 'b_bus', city: true, required: false, tiers: ['high', 'mid'], models: ['b_bus'] },
    { id: 'b_bus_far', city: true, required: false, tiers: ['high', 'mid'], models: ['b_bus_far'] },
    { id: 'b_bus_xfar', city: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_bus_xfar'] },
    /* 大都市の組（β0.6.0。metro: true。段階が「都市」になってから裏で読む）：自動車（近く用・遠く用・最遠。写真は無い）。建物の組は上（btex_metro のあと） */
    { id: 'b_car', metro: true, required: false, tiers: ['high', 'mid'], models: ['b_car'] },
    { id: 'b_car_far', metro: true, required: false, tiers: ['high', 'mid'], models: ['b_car_far'] },
    { id: 'b_car_xfar', metro: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_car_xfar'] },
    /* 大都市の建物 8 種（β0.6.0 区切り 4。高層マンション・高層オフィス・浄水センター・物流センター・ガス発電所・大学・立体駐車場・販売店）と、遠く用・最遠の焼き込み写真。metro: true の組は、段階が都市になってから待ち行列に入れる（自動車と同じ）。近く用・遠く用は高・中、最遠は全部（低は最遠だけ） */
    { id: 'btex_metro', metro: true, required: false, tiers: ['high', 'mid', 'low'], files: () => G.BTEX_METRO.map(f => M + 'tex/' + f) },
    { id: 'b_skyapt', metro: true, required: false, tiers: ['high', 'mid'], models: ['b_skyapt'] },
    { id: 'b_skyapt_far', metro: true, required: false, tiers: ['high', 'mid'], models: ['b_skyapt_far'] },
    { id: 'b_skyapt_xfar', metro: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_skyapt_xfar'] },
    { id: 'b_skyoffice', metro: true, required: false, tiers: ['high', 'mid'], models: ['b_skyoffice'] },
    { id: 'b_skyoffice_far', metro: true, required: false, tiers: ['high', 'mid'], models: ['b_skyoffice_far'] },
    { id: 'b_skyoffice_xfar', metro: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_skyoffice_xfar'] },
    { id: 'b_waterplant', metro: true, required: false, tiers: ['high', 'mid'], models: ['b_waterplant'] },
    { id: 'b_waterplant_far', metro: true, required: false, tiers: ['high', 'mid'], models: ['b_waterplant_far'] },
    { id: 'b_waterplant_xfar', metro: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_waterplant_xfar'] },
    { id: 'b_logistics', metro: true, required: false, tiers: ['high', 'mid'], models: ['b_logistics'] },
    { id: 'b_logistics_far', metro: true, required: false, tiers: ['high', 'mid'], models: ['b_logistics_far'] },
    { id: 'b_logistics_xfar', metro: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_logistics_xfar'] },
    { id: 'b_gasplant', metro: true, required: false, tiers: ['high', 'mid'], models: ['b_gasplant'] },
    { id: 'b_gasplant_far', metro: true, required: false, tiers: ['high', 'mid'], models: ['b_gasplant_far'] },
    { id: 'b_gasplant_xfar', metro: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_gasplant_xfar'] },
    { id: 'b_university', metro: true, required: false, tiers: ['high', 'mid'], models: ['b_university'] },
    { id: 'b_university_far', metro: true, required: false, tiers: ['high', 'mid'], models: ['b_university_far'] },
    { id: 'b_university_xfar', metro: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_university_xfar'] },
    { id: 'b_parking', metro: true, required: false, tiers: ['high', 'mid'], models: ['b_parking'] },
    { id: 'b_parking_far', metro: true, required: false, tiers: ['high', 'mid'], models: ['b_parking_far'] },
    { id: 'b_parking_xfar', metro: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_parking_xfar'] },
    { id: 'b_dealer', metro: true, required: false, tiers: ['high', 'mid'], models: ['b_dealer'] },
    { id: 'b_dealer_far', metro: true, required: false, tiers: ['high', 'mid'], models: ['b_dealer_far'] },
    { id: 'b_dealer_xfar', metro: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_dealer_xfar'] },
    /* 高速道路の部品（β0.6.1 区切り 4。まっすぐ・曲がり・出入口の坂・柱）。近く用・遠く用は高・中、最遠は全部（低は最遠だけ）。柱は近く用・遠く用だけで、低は遠く用（色だけ）。
       近く用の写真 m_asphalt_*（btex_hwy。高・中）と、遠く用・最遠の焼き込み写真（btex_metro）。段階が都市になってから読む */
    { id: 'btex_hwy', metro: true, required: false, tiers: ['high', 'mid'], files: () => G.BTEX_HWY.map(f => M + 'tex/' + f) },
    { id: 'b_hwy', metro: true, required: false, tiers: ['high', 'mid'], models: ['b_hwy'] },
    { id: 'b_hwy_far', metro: true, required: false, tiers: ['high', 'mid'], models: ['b_hwy_far'] },
    { id: 'b_hwy_xfar', metro: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_hwy_xfar'] },
    { id: 'b_hwycurve', metro: true, required: false, tiers: ['high', 'mid'], models: ['b_hwycurve'] },
    { id: 'b_hwycurve_far', metro: true, required: false, tiers: ['high', 'mid'], models: ['b_hwycurve_far'] },
    { id: 'b_hwycurve_xfar', metro: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_hwycurve_xfar'] },
    { id: 'b_hwyramp', metro: true, required: false, tiers: ['high', 'mid'], models: ['b_hwyramp'] },
    { id: 'b_hwyramp_far', metro: true, required: false, tiers: ['high', 'mid'], models: ['b_hwyramp_far'] },
    { id: 'b_hwyramp_xfar', metro: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_hwyramp_xfar'] },
    { id: 'b_hwyfork', metro: true, required: false, tiers: ['high', 'mid'], models: ['b_hwyfork'] },
    { id: 'b_hwyfork_far', metro: true, required: false, tiers: ['high', 'mid'], models: ['b_hwyfork_far'] },
    { id: 'b_hwyfork_xfar', metro: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_hwyfork_xfar'] },
    { id: 'b_hwyic', metro: true, required: false, tiers: ['high', 'mid'], models: ['b_hwyic'] },
    { id: 'b_hwyic_far', metro: true, required: false, tiers: ['high', 'mid'], models: ['b_hwyic_far'] },
    { id: 'b_hwyic_xfar', metro: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_hwyic_xfar'] },
    /* 地下鉄（β0.6.3 区切り 4）：入口・車両基地は地上の建物（大都市の組）。近く用・遠く用は高・中、最遠は全部（低は最遠だけ）。写真は btex_sub（高・中）と btex_metro の焼き込み。
       ホーム・電車は「地下の組」（under: true。最初の駅か車両基地を建てたときに読む。高・中だけ。低はコードの形）。写真は btex_under */
    { id: 'btex_sub', metro: true, required: false, tiers: ['high', 'mid'], files: tier => G.BTEX_SUB.map(f => G.texUrl(M + 'tex/' + f, tier)) },
    { id: 'b_subway_ent', metro: true, required: false, tiers: ['high', 'mid'], models: ['b_subway_ent'] },
    { id: 'b_subway_ent_far', metro: true, required: false, tiers: ['high', 'mid'], models: ['b_subway_ent_far'] },
    { id: 'b_subway_ent_xfar', metro: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_subway_ent_xfar'] },
    { id: 'b_subway_depot', metro: true, required: false, tiers: ['high', 'mid'], models: ['b_subway_depot'] },
    { id: 'b_subway_depot_far', metro: true, required: false, tiers: ['high', 'mid'], models: ['b_subway_depot_far'] },
    { id: 'b_subway_depot_xfar', metro: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_subway_depot_xfar'] },
    { id: 'btex_under', under: true, required: false, tiers: ['high', 'mid'], files: () => G.BTEX_UNDER.map(f => M + 'tex/' + f) },
    { id: 'b_subway_platform', under: true, required: false, tiers: ['high', 'mid'], models: ['b_subway_platform'] },
    { id: 'b_train', under: true, required: false, tiers: ['high', 'mid'], models: ['b_train_mid', 'b_train_head'] },   // 中間車・先頭車（β0.6.5。名古屋市営地下鉄 N3000 形を参考）
    { id: 'b_train_depot_far', under: true, required: false, tiers: ['high', 'mid'], models: ['b_train_depot_far'] },
    { id: 'b_hwypier', metro: true, required: false, tiers: ['high', 'mid'], models: ['b_hwypier'] },
    { id: 'b_hwypier_far', metro: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_hwypier_far'] },
    { id: 'b_bike', city: true, required: false, tiers: ['high', 'mid'], models: ['b_bike'] },
    { id: 'b_bike_far', city: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_bike_far'] },
    /* 厩舎・乗合馬車の停留所・馬・乗合馬車（β0.5.1。段階は町。ほかの町の組と同じく村から読む）。厩舎・停留所は近く用・遠く用が高・中、最遠は全部（低は最遠だけ）。
       馬・乗合馬車は高・中だけ（低はコードの形のまま、GLB を読まない） */
    { id: 'b_stable', town: true, required: false, tiers: ['high', 'mid'], models: ['b_stable'] },
    { id: 'b_stable_far', town: true, required: false, tiers: ['high', 'mid'], models: ['b_stable_far'] },
    { id: 'b_stable_xfar', town: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_stable_xfar'] },
    { id: 'b_horsestop', town: true, required: false, tiers: ['high', 'mid'], models: ['b_horsestop'] },
    { id: 'b_horsestop_far', town: true, required: false, tiers: ['high', 'mid'], models: ['b_horsestop_far'] },
    { id: 'b_horsestop_xfar', town: true, required: false, tiers: ['high', 'mid', 'low'], models: ['b_horsestop_xfar'] },
    { id: 'b_horse_v3', town: true, required: false, tiers: ['high', 'mid'], models: ['b_horse_v3'] },
    { id: 'b_horse_v3_far', town: true, required: false, tiers: ['high', 'mid'], models: ['b_horse_v3_far'] },
    { id: 'b_horse_v3_xfar', town: true, required: false, tiers: ['high', 'mid'], models: ['b_horse_v3_xfar'] },
    { id: 'b_omnibus', town: true, required: false, tiers: ['high', 'mid'], models: ['b_omnibus'] },
    { id: 'b_omnibus_far', town: true, required: false, tiers: ['high', 'mid'], models: ['b_omnibus_far'] },
    { id: 'b_omnibus_xfar', town: true, required: false, tiers: ['high', 'mid'], models: ['b_omnibus_xfar'] },
    /* 主人公・住民・道具・採れる物（第 3 弾）。人と採れる物は近く用（高・中）と遠く用（全部）、道具は近く用だけ（低はコードの形） */
    { id: 'b_player_v2', required: false, tiers: ['high', 'mid'], models: ['b_player_v2'] },
    { id: 'b_player_v2_far', required: false, tiers: ['high', 'mid', 'low'], models: ['b_player_v2_far'] },
    { id: 'b_person_v2', required: false, tiers: ['high', 'mid'], models: ['b_person_a_v2', 'b_person_b_v2', 'b_person_c_v2', 'b_person_d_v2', 'b_person_e_v2', 'b_person_f_v2', 'b_person_g_v2', 'b_person_h_v2'] },
    { id: 'b_person_v2_far', required: false, tiers: ['high', 'mid', 'low'], models: ['b_person_a_v2_far', 'b_person_b_v2_far', 'b_person_c_v2_far', 'b_person_d_v2_far', 'b_person_e_v2_far', 'b_person_f_v2_far', 'b_person_g_v2_far', 'b_person_h_v2_far'] },
    { id: 'b_tools', required: false, tiers: ['high', 'mid'], models: ['b_tool_axe1', 'b_tool_axe2', 'b_tool_axe3', 'b_tool_pick1', 'b_tool_pick2', 'b_tool_pick3'] },
    { id: 'b_nodes', required: false, tiers: ['high', 'mid'], models: ['b_n_clay', 'b_n_iron'] },
    { id: 'b_nodes_far', required: false, tiers: ['high', 'mid', 'low'], models: ['b_n_clay_far', 'b_n_iron_far'] },
    { id: 'nodes_far', required: false, tiers: ['high', 'mid', 'low'], models: ['bush_far', 'rock_a_far', 'rock_b_far', 'rock_c_far'] }   // 草むら・岩の遠く用（β0.3.1。丸いコードの形の代わり）
  ];
  /* 建物の見た目の対応：種類 → { near, far, xfar, fix }。xfar は最遠（60m から。遠く用と同じ名前なら、遠く用を最遠にも使う）。fix はモデルの向き・大きさの直し（yaw はラジアン）。lod は近く用→遠く用の切りかえ距離（省略すると画質の houseNear。遠く用が箱に近い建物は遠めにする）。
     ファイルを置いたら、上の MANIFEST に組を足し、ここに 1 行足す。足りない物はコードの形（models.js）になる */
  G.BUILD_MODELS = {
    bench: { near: 'b_bench', far: 'b_bench_far', xfar: 'b_bench_xfar', fix: {} },
    hut: { near: 'b_hut', far: 'b_hut_far', xfar: 'b_hut_xfar', fix: {} },
    house: { near: 'b_house', far: 'b_house_far', xfar: 'b_house_xfar', fix: {}, lod: 32 },
    well: { near: 'b_well', far: 'b_well_far', xfar: 'b_well_xfar', fix: {} },
    fire: { near: 'b_fire', far: 'b_fire_far', xfar: 'b_fire_xfar', fix: {} },
    kiln: { near: 'b_kiln', far: 'b_kiln_far', xfar: 'b_kiln_xfar', fix: {} },
    furnace: { near: 'b_furnace', far: 'b_furnace_far', xfar: 'b_furnace_xfar', fix: {} },
    field: { near: 'b_field', far: 'b_field_far', xfar: 'b_field_xfar', fix: {} },
    lumber: { near: 'b_lumber', far: 'b_lumber_far', xfar: 'b_lumber_xfar', fix: {} },
    bhouse: { near: 'b_bhouse', far: 'b_bhouse_far', xfar: 'b_bhouse_xfar', fix: {}, lod: 36 },
    bigfield: { near: 'b_bigfield', far: 'b_bigfield_far', xfar: 'b_bigfield_xfar', fix: {} },
    claypit: { near: 'b_claypit', far: 'b_claypit_far', xfar: 'b_claypit_xfar', fix: {} },
    quarry: { near: 'b_quarry', far: 'b_quarry_far', xfar: 'b_quarry_xfar', fix: {} },
    workshop: { near: 'b_workshop', far: 'b_workshop_far', xfar: 'b_workshop_xfar', fix: {} },
    shop: { near: 'b_shop', far: 'b_shop_far', xfar: 'b_shop_xfar', fix: {} },
    storehouse: { near: 'b_storehouse', far: 'b_storehouse_far', xfar: 'b_storehouse_xfar', fix: {}, lod: 34 },
    /* 町の建物（β0.4.0）。town: true は、村になってから GLB を取りに行く（それまでに置かれたらコードの形。届いたら差しかえる） */
    apartment: { near: 'b_apartment', far: 'b_apartment_far', xfar: 'b_apartment_xfar', fix: {}, lod: 36, town: true },
    powerplant: { near: 'b_powerplant', far: 'b_powerplant_far', xfar: 'b_powerplant_xfar', fix: {}, lod: 34, town: true },
    school: { near: 'b_school', far: 'b_school_far', xfar: 'b_school_xfar', fix: {}, lod: 34, town: true },
    watertower: { near: 'b_watertower', far: 'b_watertower_far', xfar: 'b_watertower_xfar', fix: {}, lod: 30, town: true },
    farm: { near: 'b_farm', far: 'b_farm_far', xfar: 'b_farm_xfar', fix: {}, lod: 32, town: true },
    mine: { near: 'b_mine', far: 'b_mine_far', xfar: 'b_mine_xfar', fix: {}, lod: 34, town: true },
    /* 都市の建物（β0.5.0）。city: true は、町になってから GLB を取りに行く（それまでに置かれたらコードの形。届いたら差しかえる）。farMul は、見えなくなる距離（Q.bldFar）の倍率（高・中だけ。最遠が 150 三角形以下の高いビル） */
    tower: { near: 'b_tower', far: 'b_tower_far', xfar: 'b_tower_xfar', fix: {}, lod: 44, city: true, farMul: 1.5 },
    office: { near: 'b_office', far: 'b_office_far', xfar: 'b_office_xfar', fix: {}, lod: 36, city: true, farMul: 1.5 },
    waterworks: { near: 'b_waterworks', far: 'b_waterworks_far', xfar: 'b_waterworks_xfar', fix: {}, lod: 34, city: true },
    market: { near: 'b_market', far: 'b_market_far', xfar: 'b_market_xfar', fix: {}, lod: 34, city: true },
    bigpower: { near: 'b_bigpower', far: 'b_bigpower_far', xfar: 'b_bigpower_xfar', fix: {}, lod: 34, city: true },
    highschool: { near: 'b_highschool', far: 'b_highschool_far', xfar: 'b_highschool_xfar', fix: {}, lod: 34, city: true },
    /* バス停は 3 種類（β0.6.4）：屋根つき・照明つきの標識・四角い照明の標識。置いた場所で決まる（looks.js の variant）。建物の表・保存の種類は busstop の 1 つだけ */
    busstop: { near: 'b_busstop', far: 'b_busstop_far', xfar: 'b_busstop_xfar', fix: {}, city: true, variants: ['busstop_b', 'busstop_c'] },
    busstop_b: { near: 'b_busstop_b', far: 'b_busstop_b_far', xfar: 'b_busstop_b_xfar', fix: {}, city: true, variantOf: 'busstop' },
    busstop_c: { near: 'b_busstop_c', far: 'b_busstop_c_far', xfar: 'b_busstop_c_xfar', fix: {}, city: true, variantOf: 'busstop' },
    depot: { near: 'b_depot', far: 'b_depot_far', xfar: 'b_depot_xfar', fix: {}, lod: 34, city: true },
    park: { near: 'b_park', far: 'b_park_far', xfar: 'b_park_xfar', fix: {}, lod: 30, city: true },
    /* 大都市の建物（β0.6.0 区切り 4）。metro: true は、段階が都市になってから GLB を取りに行く（それまでに置かれたらコードの形。届いたら差しかえる）。farMul は高層 2 種（最遠が 60・40 三角形）だけ */
    skyapt: { near: 'b_skyapt', far: 'b_skyapt_far', xfar: 'b_skyapt_xfar', fix: {}, lod: 48, metro: true, farMul: 2 },
    skyoffice: { near: 'b_skyoffice', far: 'b_skyoffice_far', xfar: 'b_skyoffice_xfar', fix: {}, lod: 44, metro: true, farMul: 2 },
    waterplant: { near: 'b_waterplant', far: 'b_waterplant_far', xfar: 'b_waterplant_xfar', fix: {}, lod: 36, metro: true },
    logistics: { near: 'b_logistics', far: 'b_logistics_far', xfar: 'b_logistics_xfar', fix: {}, lod: 36, metro: true },
    gasplant: { near: 'b_gasplant', far: 'b_gasplant_far', xfar: 'b_gasplant_xfar', fix: {}, lod: 36, metro: true },
    university: { near: 'b_university', far: 'b_university_far', xfar: 'b_university_xfar', fix: {}, lod: 40, metro: true },
    parking: { near: 'b_parking', far: 'b_parking_far', xfar: 'b_parking_xfar', fix: {}, lod: 30, metro: true },
    dealer: { near: 'b_dealer', far: 'b_dealer_far', xfar: 'b_dealer_xfar', fix: {}, lod: 30, metro: true },
    /* 高速道路の部品（β0.6.1 区切り 4）。GLB の座標は上の面が y=6（足もとではない）なので、足もとの調べ（fixFoot）はしない（hwy: true）。曲がりの向きは GLB とゲームの口が同じ（fix は回さない）。
       hwypier2（坂の柱）は同じ GLB を、げたの下（面 4.0m − 1.6m ＝ 2.4m）÷ 4.4m 倍に縮めて置く（yk） */
    hwy: { near: 'b_hwy', far: 'b_hwy_far', xfar: 'b_hwy_xfar', fix: {}, lod: 30, metro: true, hwy: true },
    hwycurve: { near: 'b_hwycurve', far: 'b_hwycurve_far', xfar: 'b_hwycurve_xfar', fix: { yaw: Math.PI / 2 }, lod: 40, metro: true, hwy: true },
    hwyramp: { near: 'b_hwyramp', far: 'b_hwyramp_far', xfar: 'b_hwyramp_xfar', fix: {}, lod: 36, metro: true, hwy: true },
    /* 分かれ道・インターチェンジ（β0.6.2 区切り 3）。上の面が y=6 の GLB（hwy: true）。口はゲームの口と同じ向きで作ってある（fix は回さない） */
    hwyfork: { near: 'b_hwyfork', far: 'b_hwyfork_far', xfar: 'b_hwyfork_xfar', fix: {}, lod: 40, metro: true, hwy: true },
    hwyic: { near: 'b_hwyic', far: 'b_hwyic_far', xfar: 'b_hwyic_xfar', fix: {}, lod: 40, metro: true, hwy: true },
    /* 地下鉄（β0.6.3 区切り 4）。入口は地下 3m まで持つ（y の最小が −3.1）ので足もとはそろえない（keepY: true）。車両基地は GLB の坂がうしろ（+z）にあるので、ゲームの穴（正面 −z）に合わせて 180° 回す */
    substation: { near: 'b_subway_ent', far: 'b_subway_ent_far', xfar: 'b_subway_ent_xfar', fix: {}, lod: 26, metro: true, keepY: true },
    metrodepot: { near: 'b_subway_depot', far: 'b_subway_depot_far', xfar: 'b_subway_depot_xfar', fix: { yaw: Math.PI }, lod: 32, metro: true, keepY: true },
    hwypier: { near: 'b_hwypier', far: 'b_hwypier_far', xfar: 'b_hwypier_far', fix: {}, lod: 24, metro: true, hwy: true },
    hwypier2: { near: 'b_hwypier', far: 'b_hwypier_far', xfar: 'b_hwypier_far', fix: {}, lod: 24, metro: true, hwy: true, yk: 2.4 / 4.4 },
    /* 厩舎・乗合馬車の停留所（β0.5.1。段階は町。町の組と同じく村から読む） */
    stable: { near: 'b_stable', far: 'b_stable_far', xfar: 'b_stable_xfar', fix: {}, town: true },
    horsestop: { near: 'b_horsestop', far: 'b_horsestop_far', xfar: 'b_horsestop_xfar', fix: {}, town: true }
  };
  /* 乗り物の見た目（β0.5.0）：種類 → { near, far, xfar, parts（根の子の部品の名前）, marks（空ノードの名前） }。city: true の組。GLB の前は −z に出るので、読むときに Y を 180° 回して焼く（`A.model` の乗り物の分。回したあとは前が +z。`front` の欄は無い）。GLB は looks.js の vehicle が使う（バス・自転車） */
  G.VEHICLE_MODELS = {
    bus: { near: 'b_bus', far: 'b_bus_far', xfar: 'b_bus_xfar', parts: ['wheelFL', 'wheelFR', 'wheelRL', 'wheelRR'], marks: [] },
    bike: { near: 'b_bike', far: 'b_bike_far', xfar: null, parts: ['wheelF', 'wheelR', 'crank', 'bar'], marks: ['seat', 'gripL', 'gripR', 'pedalL', 'pedalR'] },
    /* β0.5.1。town: true は町の組（村から読む）、noLow は低で GLB を読まず使わない（コードの形のまま）。馬の根の子：body・neck・legFL/FR/RL/RR・tail・tack（最遠は body だけ）と、近く用だけの tackRide（人が乗っているときのあぶみと手綱）・tackRest（鞍のわきに下げたあぶみ）・reinRest（首にかけた手綱。player.js の horseTack が首の子にする）と空ノード saddle・stirrupL/R・reinL/R・hitch。
       乗合馬車の根の子：body・wheelFL/FR/RL/RR と空ノード horseL/R（馬を置く）・driver（御者の腰） */
    horse: { near: 'b_horse_v3', far: 'b_horse_v3_far', xfar: 'b_horse_v3_xfar', parts: ['neck', 'legFL', 'legFR', 'legRL', 'legRR', 'tail', 'tack', 'tackRide', 'tackRest', 'reinRest'], marks: ['saddle', 'stirrupL', 'stirrupR', 'reinL', 'reinR', 'hitch'], town: true, noLow: true },
    /* β0.6.0。自動車（metro: true の組）。根の子 body・wheelFL/FR/RL/RR・wheel（ハンドル。近く用だけ）・dash（計器盤。近く用だけ）と空ノード seat・gripL/R・eye（読むとき Y を 180° 回すので、前は +z・右ハンドルの運転席は +x） */
    car: { near: 'b_car', far: 'b_car_far', xfar: 'b_car_xfar', parts: ['wheelFL', 'wheelFR', 'wheelRL', 'wheelRR', 'wheel', 'dash'], marks: ['seat', 'gripL', 'gripR', 'eye'], metro: true },
    omnibus: { near: 'b_omnibus', far: 'b_omnibus_far', xfar: 'b_omnibus_xfar', parts: ['wheelFL', 'wheelFR', 'wheelRL', 'wheelRR'], marks: ['horseL', 'horseR', 'driver'], town: true, noLow: true }
  };

  const MARKS = ['wrist', 'stair_top', 'stair_bottom', 'rail_L', 'rail_C', 'rail_R', 'tunnel_mouth', 'track_L', 'track_R', 'eye', 'smoke', 'smoke2', 'flame', 'seat', 'gripL', 'gripR', 'pedalL', 'pedalR', 'wheelFL', 'wheelFR', 'wheelRL', 'wheelRR', 'wheelF', 'wheelR', 'crank', 'bar', 'neck', 'legFL', 'legFR', 'legRL', 'legRR', 'tail', 'tack', 'tackRide', 'tackRest', 'reinRest', 'saddle', 'stirrupL', 'stirrupR', 'reinL', 'reinR', 'hitch', 'horseL', 'horseR', 'driver', 'eye', 'wheel', 'dash', 'show1', 'show2'];
  const MP = {};   // 名前 → 読んで作り直したメッシュの Promise（A.model）
  const A = G.assets = { reqKeys: {}, done: 0, total: 0, reqDone: 0, reqTotal: 0, failed: [], okMap: {}, started: {}, onProgress: null, onBg: null, tierAsked: {}, conc: 5, idle: 20000, retryWait: [3000, 8000] };
  const P = {};   // path → Promise<boolean>
  const QU = [];  // 待ち行列：{ path, prio, seq, tries, res, req }
  let active = 0, seq = 0;
  A.queue = { get waiting() { return QU.length; }, get active() { return active; }, max: 0 };

  function progress() { if (A.onProgress) A.onProgress(A.reqDone, A.reqTotal); if (A.onBg) A.onBg(A.done, A.total); }
  /* 読みこみの順（小さいほど先）。必須（空・地面）→ 近く用の木・岩 → 建物 → 人 → 道具・低木 */
  const PRIO = { sky: 0, ground: 0, path: 0, farm: 0, stone: 1, cobble: 1, treetex: 2, rocks: 2, wood: 2, trees: 2, btex: 2.6, b_nodes_far: 2.5, nodes_far: 2.5, b_hut_xfar: 2.4, b_house_xfar: 2.4, b_bench_xfar: 2.4, b_bigfield_xfar: 2.4, b_claypit_xfar: 2.4, b_quarry_xfar: 2.4, b_shop_xfar: 2.4, b_storehouse_xfar: 2.4, b_bigfield_far: 2.5, b_claypit_far: 2.5, b_quarry_far: 2.5, b_shop_far: 2.5, b_storehouse_far: 2.5, b_workshop_far: 2.5, b_bench_far: 2.5, b_hut_far: 2.5, b_house_far: 2.5, b_well_far: 2.5, b_fire_far: 2.5, b_kiln_far: 2.5, b_furnace_far: 2.5, b_field_far: 2.5, b_lumber_far: 2.5, b_bhouse_far: 2.5, b_player_v2_far: 3.5, b_person_v2_far: 3.5, b_player_v2: 4, b_person_v2: 4, plants: 5, b_tools: 5, b_nodes: 5 };
  ['bhouse', 'well', 'field', 'lumber', 'kiln', 'furnace', 'fire', 'workshop', 'apartment', 'powerplant', 'school', 'watertower', 'farm', 'mine', 'tower', 'office', 'waterworks', 'market', 'bigpower', 'highschool', 'busstop', 'busstop_b', 'busstop_c', 'depot', 'park', 'bus', 'bike', 'stable', 'horsestop', 'horse_v3', 'omnibus', 'skyapt', 'skyoffice', 'waterplant', 'logistics', 'gasplant', 'university', 'parking', 'dealer', 'hwy', 'hwycurve', 'hwyramp', 'hwypier', 'hwyfork', 'hwyic', 'subway_ent', 'subway_depot'].forEach(n => { PRIO['b_' + n + '_xfar'] = 2.4; PRIO['b_' + n + '_far'] = 2.5; });   // 最遠・遠く用は近く用より先
  PRIO.asphalt = 2.3; PRIO.btex_town = 2.6; PRIO.btex_city = 2.6; PRIO.btex_metro = 2.6; PRIO.btex_hwy = 2.6; PRIO.btex_sub = 2.6; PRIO.btex_under = 2.6; PRIO.b_subway_platform = 3; PRIO.b_train = 3; PRIO.b_train_depot_far = 2.5;
  A.prioOf = g => (g.id in PRIO ? PRIO[g.id] : g.id.indexOf('b_') === 0 ? 3 : 5);

  /* 1 回取りに行く。届いた量を見て、20 秒間ひとつも届かなければ打ち切る（全体の時間では打ち切らない）。結果 true／false */
  function fetchOnce(path) {
    return new Promise(res => {
      let fin = false, to = null;
      const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const end = ok => { if (fin) return; fin = true; clearTimeout(to); res(ok); };
      const kick = () => { clearTimeout(to); to = setTimeout(() => { if (ac) ac.abort(); end(false); }, A.idle); };
      kick();
      try {
        /* no-cache：ブラウザに残った物は、変わっていないかを毎回たずねてから使う（同じ名前のまま中身を直したモデルが、古いまま残らないように。変わっていなければ中身は送られない） */
        fetch(path, ac ? { cache: 'no-cache', signal: ac.signal } : { cache: 'no-cache' }).then(r => {
          if (!r.ok) throw new Error(path + ' ' + r.status);
          kick();
          if (r.body && r.body.getReader) {
            const rd = r.body.getReader();
            const pump = () => rd.read().then(c => { if (c.done) return end(true); kick(); return pump(); });
            return pump();
          }
          return r.arrayBuffer().then(() => end(true));
        }).catch(() => end(false));
      } catch (e) { end(false); }
    });
  }
  function finish(it, ok) {
    A.done++; A.okMap[it.path] = ok; if (!ok) A.failed.push(it.path);
    if (it.req) { A.reqDone++; A.reqKeys[it.path] = true; }
    progress(); it.res(ok);
  }
  function pump() {
    while (active < A.conc && QU.length) {
      QU.sort((x, y) => x.prio - y.prio || x.seq - y.seq);
      const it = QU.shift(); active++;
      A.queue.max = Math.max(A.queue.max, active);
      fetchOnce(it.path).then(ok => {
        active--;
        if (!ok && it.tries < A.retryWait.length) {
          /* 失敗：時間をおいて読み直す（列の最後に回す） */
          const w = A.retryWait[it.tries++]; it.prio += 0.01;
          setTimeout(() => { QU.push(it); pump(); }, w);
        } else finish(it, ok);
        pump();
      });
    }
  }
  /* 1 ファイルを取りに行く。届いたら true、読めない（読み直しても）なら false。prio が小さい物から、同時に A.conc 本まで */
  function need(path, prio) {
    prio = prio == null ? 5 : prio;
    if (P[path]) {
      const w = QU.find(x => x.path === path);
      if (w && prio < w.prio) { w.prio = prio; if (prio === 0 && !w.req) { w.req = true; A.reqTotal++; progress(); } }
      return P[path];
    }
    A.total++;
    const it = { path, prio, seq: seq++, tries: 0, res: null, req: prio === 0 };
    if (it.req) A.reqTotal++;
    progress();
    P[path] = new Promise(res => { it.res = res; });
    QU.push(it); pump();
    return P[path];
  }
  /* 使わなくなった GLB の覚えを消す（画質を下げたあと。上げたときにまた読める。ファイル自体はキャッシュにある） */
  A.forget2 = function (name) { delete MP[name]; delete MP[name + ':raw']; };
  /* 読めなかったファイルを、もう一度取りに行けるようにする（画質を変えたとき・読み直し） */
  A.forget = function (path) {
    if (A.okMap[path] !== false) return false;
    delete P[path]; delete A.okMap[path];
    const i = A.failed.indexOf(path); if (i >= 0) A.failed.splice(i, 1);
    A.done--; A.total--;
    if (A.reqKeys[path]) { A.reqDone--; A.reqTotal--; delete A.reqKeys[path]; }
    const n = path.replace(/^.*\//, '').replace(/\.glb$/, '');
    delete MP[n]; delete MP[n + ':raw'];
    return true;
  };
  A.need = need;
  A.has = path => A.okMap[path] === true;

  const filesOf = (g, tier) => {
    let f = typeof g.files === 'function' ? g.files(tier) : (g.files || []);
    f = f.slice();
    (g.models || []).forEach(n => f.push(M + n + '.glb'));
    return f;
  };
  A.groupFiles = filesOf;
  /* 町の組（town: true）は、段階が「村」（MZ.T.villageStage）以上になってから待ち行列に入れる。段階が上がったとき（town.js）・つづきから読んだとき（main.js）・画質を変えたとき（loadTier）、どれも同じ決まり */
  A.townOn = () => !!(MZ.state && MZ.T && MZ.state.stage >= MZ.T.villageStage);
  A.townAsked = false;
  /* 都市の組（city: true）は、段階が「町」（MZ.T.townStage）以上になってから待ち行列に入れる（町の組と同じ決まり）。 */
  A.cityOn = () => !!(MZ.state && MZ.T && MZ.state.stage >= MZ.T.townStage);
  A.cityAsked = false;
  /* 大都市の組（metro: true。β0.6.0）は、段階が「都市」（MZ.T.cityStage）以上になってから（大都市に着く前に裏で）待ち行列に入れる */
  A.metroOn = () => !!(MZ.state && MZ.T && MZ.state.stage >= MZ.T.cityStage);
  A.metroAsked = false;
  /* 地下の組（under: true。β0.6.3。ホーム・電車・車両基地の近く用。3MiB 以下の見込み）は、最初の駅か車両基地を建てたとき（つづきから読んだ街にもうあるときは起動のとき）に待ち行列に入れる。
     地下に入らない人は読まない。高・中はホーム・電車の GLB（b_subway_platform・b_train_mid・b_train_head・b_train_depot_far）と写真 btex_under。低はコードの形なので組は空（MANIFEST に under: true） */
  A.underOn = () => !!(MZ.town && MZ.town.all && MZ.town.all.some(b => b.t === 'metrodepot' || b.t === 'substation'));
  A.underAsked = false;
  A.groupsFor = tier => G.MANIFEST.filter(g => g.tiers.indexOf(tier) >= 0 && (!g.town || A.townOn()) && (!g.city || A.cityOn()) && (!g.metro || A.metroOn()) && (!g.under || A.underOn()));
  A.underCheck = function () {
    if (A.underAsked || !A.underOn() || !G.key) return false;
    A.underAsked = true;
    G.MANIFEST.forEach(g => { if (g.under && g.tiers.indexOf(G.key) >= 0) { const pr = A.prioOf(g); filesOf(g, G.key).forEach(f => { A.forget(f); need(f, pr); }); } });
    if (G.under && G.under.loadGlb) G.under.loadGlb();   // ホーム・電車の GLB（β0.6.3 区切り 4）
    return true;
  };
  /* 画質に必要な組を取りに行く（足りない分だけ）。必須がそろったら解決する Promise を返す */
  A.loadTier = function (tier) {
    const gs = A.groupsFor(tier), req = [];
    if (A.townOn()) A.townAsked = true;   // 画質を変えたときも、町の組は村からだけ（下の groupsFor が決める）
    if (A.cityOn()) A.cityAsked = true;   // 都市の組は町から
    if (A.metroOn()) A.metroAsked = true;   // 大都市の組は都市から
    /* 新しい画質の一覧に無くて、まだ取りに行っていない物は、待ち行列から外す（低に下げたとき、高・中の GLB を取り続けない）。
       failed には入れず、total も引く。待っている Promise は false で解く */
    const want = new Set(); gs.forEach(g => filesOf(g, tier).forEach(f => want.add(f)));
    for (let i = QU.length - 1; i >= 0; i--) {
      const it = QU[i];
      if (want.has(it.path) || it.tries > 0) continue;
      QU.splice(i, 1); delete P[it.path]; A.total--; if (it.req) A.reqTotal--;
      A.forget2(it.path.replace(/^.*\//, '').replace(/\.glb$/, ''));
      it.res(false);
    }
    progress();
    gs.forEach(g => {
      const pr = g.required ? 0 : A.prioOf(g);
      filesOf(g, tier).forEach(f => { A.forget(f); const p = need(f, pr); if (g.required) req.push(p); });
    });
    return Promise.all(req);
  };
  /* 村になっていたら、町の組を取りに行き（1 回だけ）、町の建物と舗装道路の写真を入れかえる準備をする */
  A.townCheck = function () {
    A.cityCheck();   // 町になっていたら、都市の組も（同じ呼び出しの場所で）
    A.metroCheck();  // 都市になっていたら、大都市の組も
    if (A.townAsked || !A.townOn() || !G.key) return false;
    A.townAsked = true;
    G.MANIFEST.forEach(g => { if (g.town && g.tiers.indexOf(G.key) >= 0) { const pr = A.prioOf(g); filesOf(g, G.key).forEach(f => { A.forget(f); need(f, pr); }); } });
    if (G.looks && G.looks.loadTown) G.looks.loadTown();
    if (G.photo && G.photo.state.tier) G.photo.apply(G.key);   // 舗装道路の写真
    return true;
  };
  /* 町になっていたら、都市の組を取りに行き（1 回だけ）、都市の建物・バス・自転車を入れかえる準備をする */
  A.cityCheck = function () {
    if (A.cityAsked || !A.cityOn() || !G.key) return false;
    A.cityAsked = true;
    G.MANIFEST.forEach(g => { if (g.city && g.tiers.indexOf(G.key) >= 0) { const pr = A.prioOf(g); filesOf(g, G.key).forEach(f => { A.forget(f); need(f, pr); }); } });
    if (G.looks && G.looks.loadCity) G.looks.loadCity();
    return true;
  };
  /* 都市になっていたら、大都市の組（自動車。建物は区切り 4）を取りに行き（1 回だけ）、GLB を入れかえる準備をする */
  A.metroCheck = function () {
    if (A.metroAsked || !A.metroOn() || !G.key) return false;
    A.metroAsked = true;
    G.MANIFEST.forEach(g => { if (g.metro && g.tiers.indexOf(G.key) >= 0) { const pr = A.prioOf(g); filesOf(g, G.key).forEach(f => { A.forget(f); need(f, pr); }); } });
    if (G.looks && G.looks.loadMetro) G.looks.loadMetro();
    return true;
  };
  A.requiredDone = function (tier) {
    return A.groupsFor(tier).every(g => !g.required || filesOf(g, tier).every(p => p in A.okMap));
  };
  /* ある組がそろって読めたか（1 つでも読めなかったら false） */
  A.groupOk = (g, tier) => filesOf(typeof g === 'string' ? G.MANIFEST.find(x => x.id === g) : g, tier).every(A.has);

  /* ---------- .glb の読み込み ---------- */
  const loaderOk = () => !!(B.SceneLoader && B.SceneLoader.ImportMeshAsync && B.SceneLoader.IsPluginForExtensionAvailable && B.SceneLoader.IsPluginForExtensionAvailable('.glb'));
  A.loaderOk = loaderOk;
  /* 名前 → 作り直して元にしたメッシュの配列（非表示）。読めなければ reject。opt.raw が true なら、焼きこまずに結果をそのまま返す */
  /* 水面の材質（浄水場・浄水センター・井戸・水おけなど。β0.6.8）：空の絵の映りこみ（環境の絵）と太陽の光のきらめきに、ゆっくり流れる小さな波（法線の絵 1 枚を計算で作って全部の水で共有。読み込みは無い）を足す */
  let ripple = null;
  G.waterMat = mt => {
    if (!ripple) {
      const N = 128, d = new Uint8Array(N * N * 4), W = [[1, 2, 0.9, 0.3], [-2, 3, 0.7, 1.9], [4, 1, 0.5, 4.1], [3, -5, 0.4, 2.6], [-6, -4, 0.28, 0.8], [7, 6, 0.2, 5.2], [-3, 9, 0.16, 3.3]], P2 = Math.PI * 2;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        let gx = 0, gy = 0;
        W.forEach(w => { const c = Math.cos(P2 * (w[0] * x + w[1] * y) / N + w[3]) * w[2]; gx += c * w[0]; gy += c * w[1]; });   // 波の高さの和のかたむき（たて・よこにつながる）
        const nx = -gx * 0.07, ny = -gy * 0.07, l = Math.hypot(nx, ny, 1), i = (y * N + x) * 4;
        d[i] = 127.5 + 127.5 * nx / l; d[i + 1] = 127.5 + 127.5 * ny / l; d[i + 2] = 127.5 + 127.5 / l; d[i + 3] = 255;
      }
      ripple = B.RawTexture.CreateRGBATexture(d, N, N, G.scene, true, false, B.Texture.TRILINEAR_SAMPLINGMODE);
      ripple.wrapU = ripple.wrapV = B.Texture.WRAP_ADDRESSMODE; ripple.gammaSpace = false; ripple.anisotropicFilteringLevel = 4; ripple.uScale = ripple.vScale = 0.55;
      G.scene.onBeforeRenderObservable.add(() => { const t = performance.now() / 1000; ripple.uOffset = (t * 0.021) % 1; ripple.vOffset = (t * 0.013) % 1; });
    }
    mt.bumpTexture = ripple; ripple.level = 0.42;
    mt.metallic = 0.5; mt.roughness = 0.06; mt.albedoColor = new B.Color3(0.045, 0.13, 0.135); mt.environmentIntensity = 1.5; mt.directIntensity = 2.2; mt.backFaceCulling = false;
  };
  A.model = function (name, opt) {
    const raw = !!(opt && opt.raw), k = name + (raw ? ':raw' : '');
    if (MP[k]) return MP[k];
    /* 外の画像（共通の写真）を使う GLB は、写真が待ち行列で全部決着（届いた・読めない）してから読む（Babylon の取りに行きは待ち行列を通らないので、先に取ってキャッシュから読ませる）。
       読めない写真があっても、ここでは reject しない：その写真を使う GLB だけ、Babylon が読めずに reject する（使わない GLB は読める） */
    const btexOf = id => filesOf(G.MANIFEST.find(g => g.id === id), G.key).map(f => need(f, 2.6));
    const tx = G.BTEX_USERS.indexOf(name) >= 0 ? Promise.all(btexOf('btex').concat(G.BTEX_TOWN_USERS.indexOf(name) >= 0 ? btexOf('btex_town') : [], G.BTEX_CITY_USERS.indexOf(name) >= 0 ? btexOf('btex_city') : [], G.BTEX_HWY_USERS.indexOf(name) >= 0 ? btexOf('btex_hwy') : [], G.BTEX_SUB_USERS.indexOf(name) >= 0 ? btexOf('btex_sub') : [], G.BTEX_UNDER_USERS.indexOf(name) >= 0 ? btexOf('btex_under') : [])) : G.BTEX_METRO_USERS.indexOf(name) >= 0 ? Promise.all(btexOf('btex_metro')) : Promise.resolve([]);
    MP[k] = tx.then(() => need(M + name + '.glb', 5)).then(ok => {
      if (!ok) throw new Error('読めない ' + name);
      if (!loaderOk()) throw new Error('loaders がない');
      return B.SceneLoader.ImportMeshAsync('', M, name + '.glb', G.scene);
    }).then(res => {
      if (raw) return res;
      /* 空ノード（工房の煙 smoke・大きな発電所の smoke2・自転車の seat・gripL/R・pedalL/R など）と、動く部品（車輪 wheel…・crank・bar）の回す中心の位置：左手系に直したあとの、足もとの根からの位置。out.marks に持つ */
      const marks = {};
      (res.transformNodes || []).concat(res.meshes || []).forEach(n => { if (MARKS.indexOf(n.name) >= 0 && !marks[n.name]) { n.computeWorldMatrix(true); marks[n.name] = n.getAbsolutePosition().clone(); } });
      const out = [];
      /* 頂点の並びが同じ部品（左右の車輪・馬の脚など）は、GLB の中で面の表（indices）を 1 つ共有する。下の焼きこみは面の向きを表の上で裏返すので、
         共有したままだと 2 つめで元にもどり、裏向き（近くで見えない面）になる。先に部品ごとの写しに分ける（β0.6.4） */
      res.meshes.forEach(m => { const ix = m.getTotalIndices && m.getTotalIndices() ? m.getIndices() : null; if (ix) m.setIndices(ix.slice()); });
      res.meshes.forEach(m => {
        if (!m.getTotalIndices || !m.getTotalIndices()) return;
        m.setParent(null);
        m.bakeCurrentTransformIntoVertices();   // glTF の右手系→左手系の変換ごと頂点に焼く（thin instance の行列＝そのまま世界の位置）
        m.isPickable = false; m.receiveShadows = true;
        m.setEnabled(false);
        const mt = m.material;
        if (mt && mt.getClassName && mt.getClassName() === 'PBRMaterial') mt.maxSimultaneousLights = 4;
        if (mt && /^M_water2?$/.test(mt.name) && mt.getClassName() === 'PBRMaterial') G.waterMat(mt);
        out.push(m);
      });
      res.meshes.forEach(m => { if (out.indexOf(m) < 0) m.dispose(); });
      out.forEach(m => m.refreshBoundingInfo());
      out.marks = marks;
      return out;
    });
    MP[k].catch(() => {});
    return MP[k];
  };
})();
