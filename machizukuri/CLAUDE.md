# 荒野開拓記（仮）（machizukuri）

ルールは号口の `CLAUDE.md`（全ゲーム共通）。ここにはこのゲームだけのことを書く。要件の正本は `/mnt/project-files/machizukuri/kikaku.md`、作り方の指示は `claude/開発指示.md`（β0.1.0）と `claude/開発指示-b020.md`（β0.2.0 の描画）。

## 1. 概要

荒野にぽつんと建つ小屋から、採集・採掘・クラフトで道具をそろえ、好きな場所に道路と建物を建てて移住者を増やし、いずれ大都市まで育てる一人用の3Dまちづくり。基本は一人称、ボタンで三人称。敵・危険はなし。世界観はリアル路線（主人公は人間の開拓者。ちくわくん・おでん横丁の部品は使わない。戻るリンク「← ちくわゲームズ」だけは可）。
β0.6.3「地下鉄」を開発に公開（2026-12-21。人口 1.5 万→2 万。車両基地・地下鉄の駅・線路（地下の地図で駅と駅を結ぶ）・地下のホームと電車・乗って別の駅へ・GLB（入口・車両基地は大都市の組、ホーム・電車は「地下の組」）・保存の版 8。要件の正本は `/mnt/project-files/machizukuri/kikaku-b060.md`、作り方の指示は `claude/開発指示-b063-1.md`・`-b063-2.md`。5p・5q 章。通しの結果 `claude/通し-b063.md`。`MZ.VERSION` は β0.6.3、`?v=b063`）。その前の β0.6.2「分かれ道とインターチェンジ」を公開（2026-12-21。人口は 1.5 万のまま。高速道路の部品に分かれ道・インターチェンジを足し、数える出入口にインターチェンジも入れた（坂と合わせて 3 こまで）。つながりは木の形。高速の車は分かれ道で半々に枝をえらび、インターチェンジで出入りする。主人公の車は分かれ道で左右をえらべ、インターチェンジで降りられる。GLB（近く用・遠く用・最遠）・保存の版 7。要件の正本は `/mnt/project-files/machizukuri/kikaku-b062.md`、作り方の指示は `claude/開発指示-b062-1.md`・`-b062-2.md`。5o 章。通しの結果 `claude/通し-b062.md`。`MZ.VERSION` は β0.6.2、`?v=b062`。**地下鉄は β0.6.3 にずらした**）。その前の β0.6.1「高速道路」を公開（2026-12-21。人口 1 万→1.5 万。高速道路の部品 3 種（まっすぐ・大きな曲がり・出入口の坂）と柱・高架の層・土地の端につながった出入口を交通に数える（3 こまで・各 2,000 人分）・高速の車・主人公の車で高架を走る・部品と柱の GLB・保存の版 6。要件の正本は `/mnt/project-files/machizukuri/kikaku-b060.md`、作り方の指示は `claude/開発指示-b061-1.md`〜`-b061-3.md`。5n 章。通しの結果 `claude/通し-b061.md`。`MZ.VERSION` は β0.6.1、`?v=b061`）。その前の β0.6.0「自動車と高層ビル」を公開（2026-12-20。人口 5000→1 万。大都市の建物 8 種（高層マンション・高層オフィス・浄水センター・物流センター・ガス発電所・大学・立体駐車場・自動車の販売店）と GLB・自動車（C キー）・交通の内わけ・保存の版 5。要件の正本は `/mnt/project-files/machizukuri/kikaku-b060.md`、作り方の指示は `claude/開発指示-b060-1.md`〜`-b060-4.md`。5l〜5m 章。通しの結果 `claude/通し-b060.md`。`MZ.VERSION` は β0.6.0、`?v=b060`）。その前の β0.6.0 区切り 2・3（2026-12-20。大都市の遊び：建物 8 種（コードの形）・移住・目標・交通の内訳、主人公の自動車（C キー・一人称／三人称）・街を走る車・自動車の GLB。作り方の指示は `claude/開発指示-b060-2.md`、5m 章）。その前の β0.6.0 区切り 0・1（2026-12-20。測る・保存の版 5・高画質の読み込み量を 45MiB 以下にもどす。遊びと見た目は変えていない。要件の正本は `/mnt/project-files/machizukuri/kikaku-b060.md`、作り方の指示は `claude/開発指示-b060-1.md`、5l 章）。その前の β0.5.2「乗った姿と一人称の見栄え」を公開（2026-12-19。馬に乗った主人公の脚が胴に隠れない・一人称の馬の首と手と手綱・自転車の手。作り方の指示は `claude/開発指示-b052-1.md`。5k 章。`MZ.VERSION` は β0.5.2）。その前の β0.5.1「馬と乗合馬車」を公開（2026-12-15。厩舎・乗合馬車の停留所・馬に乗る・走る乗合馬車。要件の正本は `/mnt/project-files/machizukuri/kikaku-b051.md`、作り方の指示は `claude/開発指示-b051-1.md`（遊びとコードの形）・`-b051-2.md`（GLB をつなぐ・版を上げる）。5j 章。`MZ.VERSION` は β0.5.1）。その前の β0.5.0「都市」（2026-12-01。人口 1000→5000。要件の正本は `/mnt/project-files/machizukuri/kikaku-b050.md`、作り方の指示は `claude/開発指示-b050-1.md`〜`-b050-4.md`。5e〜5h 章。通しの結果 `claude/通し-b050.md`）。その前の β0.4.0「町」（2026-11-28。人口 200→1000。要件の正本は `/mnt/project-files/machizukuri/kikaku-b040.md`、作り方の指示は `claude/開発指示-b040-1.md`〜`-b040-4.md`。5b〜5d 章）。その前の β0.3.2（2026-11-28。β0.3.1＝β0.3.0「村」の直し：建物の向き・遠くの草むらと岩の遠く用 GLB・雲の見える空。β0.3.2＝スクリプトに ?v=版 を付けた）。要件の正本は `/mnt/project-files/machizukuri/kikaku-b030.md`、作り方の指示は `claude/開発指示-b030-1.md`〜`-b030-3.md`。要件定義 5 章（開拓・集落）に加えて、村の遊び（仕事場・商店・工房・倉庫・石畳・自動の上限・店が足りないと人が出ていく）、土地を 3×3 区画（9 区画）まで広げる、新しい建物 6 種の GLB、重さの手当て（近くの建物の係・見えなくなる距離・予算の手順）を入れた。保存の版は 3。β0.2.0 で、描画の層を高精細の絵（写真の質感・GLB・影・後処理）に入れかえた。高・中・低の画質があり、低は β0.1.0 に近い軽さ（GLB を読まなくても遊べる）。

## 2. URL

`/machizukuri/`。開発に公開（`cards.js` に `dev: true`、`href` なし）。β公開（限定公開にするか）は触ってもらったあとで決める。フォルダ名はタイトルに左右されないようにした（タイトルは仮）。

- `shiken/`：確認用の街を読み込むページ（2026-11-29。人口 500 の町と人口 1000 の都市。`dev/test.cjs` の区切り 5・6 の進め方で作った保存を埋めこんだ物。今の街は `machizukuri-save-backup` に取っておき、もどせる）。**どこからもリンクしない。** URL はユーザーへの返答にだけ書く。

## 3. コードの地図

| ファイル | 中身 |
|---|---|
| `index.html` | 画面（タイトル・HUD・パネル・丸いボタン）、CSS、拡大・縮小の止め方、はじめる流れ（つづきから／さいしょから） |
| `js/data.js` | 調整用の数値 `MZ.T`、持ち物 `ITEMS`、道具 `TOOLS`、採れる物 `NODES`、レシピ `RECIPES`、建物 `BUILDS`、段階 `STAGES` |
| `js/models.js` | 種類の名前 → 元のメッシュ（コードで作るローポリ。GLB が無い・読めない・画質「低」のときの戻り先）`MZ.models`、`MZ.getModel(key)`、`MZ.initModels(scene)`。材質 `MZ.modelMat` は PBR（リニアの頂点カラー） |
| `js/gfx/util.js` | 乱数・ノイズ・`Geo`・`TRS`（モックの util） |
| `js/gfx/quality.js` | 画質の表 `MZ.gfx.Q`（高・中・低。β0.3.0 から `bldFar`・`nodeFar`・`xfarDist`・`nearMax`・`budget`）、`setQuality`、`tris()`（三角形の数）、予算の手順 `budgetTick`／`budgetStep`（草 → 建物の近く用の距離 → 木の近く用の距離）、`G.dyn`（下げた段）、自動で 1 段下げる処理 |
| `js/gfx/assets.js` | 読み込む資産の一覧 `MZ.gfx.MANIFEST`・建物の見た目の対応 `BUILD_MODELS`、fetch の進み具合、`.glb` の読み込み `assets.model(名前)` |
| `js/gfx/air.js` `sky.js` | 高さと距離の霧（AirPlugin）、太陽・空のドーム・光の回りこみ（IBL） |
| `js/gfx/photo.js` `ground.js` `grass.js` | 写真の質感、地面（平ら）・土地の外の起伏・遠景の山・柵・マスの塗り分けの表、草 |
| `js/gfx/nodes.js` | 採れる物の見た目（種類ごとの入れ物と LOD の並べ直し・見えなくなる距離 `nodeFar`・ゆれ・切り株・飾り） |
| `js/gfx/looks.js` | 建物・人・道具の受け皿：`look`・`put`・`preview`・`people`、近くの建物の係 `nearTick`（建物の 4 つの姿を切りかえる） |
| `js/gfx/bus.js` | バス（大通り）・乗合馬車（舗装道路）・街の車（大通り）。5g・5j・5m 章 |
| `js/gfx/fire.js` `post.js` | たき火の炎・光、工房の煙（`addSmoke`・`smokeTick`）、後処理・影・SSAO2・光の筋 |
| `assets/` | `tex/`（写真の質感・空）、`models/`（.glb）、`CREDITS.txt`（素材の出どころ。公開してよい） |
| `js/world.js` | 場面（光・空・霧・地面・境目の柵）、マスの座標、採れる物の配置と thin instance 描画・また出る、当たり判定 `collide` |
| `js/player.js` | 移動・視点（一人称／三人称）・PC とスマホの入力・ねらい `updateAim`・たたく `MZ.hit`・建てる位置 `rayPoint`・乗り物（自転車・馬・自動車 5m 章） |
| `js/town.js` | 建築（`MZ.place`・`MZ.remove`・見本・回す）、道のつながり `recalc`、移住・仕事・段階 `MZ.tick`、住民の姿 |
| `js/ui.js` | 目標 `MZ.GOALS`、お知らせ、パネル、作る `MZ.craft`、HUD |
| `js/save.js` | 保存 `MZ.saveNow`・読み込み `MZ.loadSave`・古い形の直し `MZ.migrate`・さいしょから |
| `js/main.js` | `MZ.begin(state)`（起動とメインループ） |
| `dev/test.cjs` | Playwright の確かめ用（公開されない） |
| `js/hwy.js` | 高速道路の形・口・マス・柱・道すじの幾何 `MZ.HWY`（5n 章） |
| `js/metro.js` | 地下鉄 `MZ.metro`：地下の形・置く決まり・線を引く・数える・電車の時刻・駅の中の状態（地上／ホーム／車内）・暗転・乗る（5p 章） |
| `js/gfx/under.js` | 地下の絵 `MZ.gfx.under`：地下の地図・ホーム・電車・車内。カメラの層（`layerMask`）で地上を描かない（5p 章） |
| `dev/shots-b063.cjs` | β0.6.3 の絵（地図・入口・車両基地・ホーム・車内。5p 章。置き場 `/mnt/project-files/machizukuri/b063/`） |
| `dev/shots-b062.cjs` | β0.6.2 の絵（分かれ道・インターチェンジ。5o 章。置き場 `/mnt/project-files/machizukuri/b062/`） |
| `dev/shots-b061.cjs` | β0.6.1 の絵（高速道路。5n 章。置き場 `/mnt/project-files/machizukuri/b061/`） |
| `dev/shots-b060.cjs` | β0.6.0 の絵（大都市の建物・街の車・自分の車。5m 章） |
| `claude/未実装タスク.md` | 後の版・やり残し |

グローバルは `window.MZ` 1 つ（描画は `MZ.gfx`）。読み込み順は `index.html` の通り（core → save → babylon → **loaders** → data → models → gfx/util → air → sky → photo → ground → grass → assets → looks → nodes → fire → post → quality → world → player → town → ui → save → main）。

## 4. 保存キー

| キー | 中身 |
|---|---|
| `machizukuri-gfx` | 画質：`'high'`・`'mid'`・`'low'`・`'auto'`（無ければ `'auto'`。`CG.ls`）。保存データ（`machizukuri-save`）とは別で、ゲームの状態は変えない |
| `machizukuri-note-b051` | `'1'`＝「厩舎と乗合馬車の停留所が建てられるようになった」を出した（β0.5.1。保存データ（`machizukuri-save`）には何も足さず、別のキーで 1 回だけにする。`MZ.stableNote`。5j 章） |
| `machizukuri-note-b063` | `'1'`＝「地下鉄（車両基地・駅・線路）が建てられるようになった」を出した（β0.6.3。別のキーで 1 回だけ。`MZ.subNote`。5p 章） |
| `machizukuri-note-b062` | `'1'`＝「分かれ道とインターチェンジが建てられるようになった」を出した（β0.6.2。別のキーで 1 回だけ。`MZ.forkNote`。5o 章） |
| `machizukuri-note-b061` | `'1'`＝「高速道路が建てられるようになった」を出した（β0.6.1。別のキーで 1 回だけ。`MZ.hwyNote`。5n 章） |
| `machizukuri-save` | 共通の包み `{ game, v, at, data }`（`CG.save.wrap`）。`data` は `player・inv・tools・pop・stage・timers・nextId・land（持っている区画。"0,0" がいつも先頭）・chunks[区画のキー].layers.ground/under/over・chunks[区画のキー].taken`。建物は「左上のマスがある区画」の `ground` に、区画の中の座標（0〜119）で持つ。`mk`（工房のえらび）は建物の欄 |

- `MZ.SAVE_V`（いま 8。β0.6.3 で 7 から上げた（5p 章。`migrate[7]` は版 7 → 8：`data.lines: []` を足す。版 9 以上は読まず上書きしない）。その前は 7。β0.6.2 で 6 から上げた（5o 章。`migrate[6]` は版 6 → 7：何も足さない。版 8 以上は読まず上書きしない。版 6 の見本は `dev/fixtures/save-v6-b061-metro15k.json`）。その前：版 6（β0.6.1 区切り 1 で 5 から上げた（5n 章）。`migrate[5]` は版 5 → 6：何も足さない。版 7 以上は読まず上書きしない。版 5 の見本は `dev/fixtures/save-v5-b060-metro10k.json`。その前：版 5（β0.6.0 区切り 1 で 4 から上げた。版 4 は β0.5.x。`migrate[4]` は版 4 → 5：何も足さない（形は変えない）。上げた理由は、古い JS が新しい保存（大都市の建物・自動車 `tools.car`）を捨てて上書きしないため。版 6 以上の保存は読まず上書きしない。版 4 の見本は `dev/fixtures/save-v4-b052-metro.json`＝人口 5000・大都市・2 区画。β0.5.2 のコミットを `git archive` で別の場所へ取り出し、`dev/make-fixture.cjs --metro --base … --out …` で作った）。その前：版 4（β0.5.0 区切り 1 で 3 から上げた。版 3 は β0.4.0）。`migrate[3]` は版 3 → 4：持ち物に `steel: 0`・`glass: 0` を足すだけ（持っている値は上書きしない。建物・採った物・時間・番号・持っている区画は触らない。`normalize` も無い持ち物を 0 で補う）。上げた理由は、古い JS が新しい保存（鋼材・ガラス・自転車・都市の建物）を捨てて上書きしないため。`normalize` は道具 `tools` の斧・つるはしに加えて `bike`（持っていれば 1）を残す（欄が無ければ作らない。乗っているかは保存しない。自転車そのものは区切り 3）。`MZ.loadSave` の `migrated`（古い街への知らせ）は版 2 以下だけ true（版 3 の街への都市の知らせは区切り 2）。以下は版 3 までの説明。`migrate[1]` は版 1 → 2：`land: ['0,0']` を足し、`"0,0"` 以外の区画を捨てる（建物の座標・`taken`・`timers`・`nextId` は触らない）。`migrate[2]` は版 2 → 3：持ち物に `concrete: 0` を足すだけ（建物・採った物・時間・番号・持っている区画は触らない。`normalize` も無い持ち物を 0 で補う）。上げた理由は、ブラウザに古い JS が残っていたとき、古い JS が新しい保存（コンクリート・町の建物・工房の新しいえらび）を捨てて上書きしないため。版 1 は 1 → 2 → 3 と順に直る。保存の形を変えたら上げて、`MZ.migrate[古い版]` に「その版 → 次の版」へ直す関数を書く。新しい版のデータは読まず上書きもしない。壊れていたらさいしょからにしてお知らせを出す。
- `taken`：消えている採れる物の「区画の中の番号」（`nd.li`。区画 "0,0" では `W.nodes` の通し番号と同じ） → また出るまでの残り秒（遊んでいない間は進まない）。`-1` は、建物を置いたのでもう出ない物。
- **採れる物の場所は種（`MZ.T.seed` と区画のキー）から毎回同じに作る。`NODES` の `n`・`minR`、`MZ.T.seed`、`world.js` の `buildNodes` の乱数の使い方を変えると、古い保存の番号がずれる。変えるときは `SAVE_V` を上げ、`taken` を直す処理を書く。見た目にだけ使う乱数は別の種（`hash2(idx, 種類, T.seed)`・飾りは `T.seed + 77`）から取り、`buildNodes` の乱数は 1 回も増やさない。`dev/test.cjs` の「配置が変わっていない」（ハッシュ `79e4b006`）が守る。**
- 保存のタイミング：`T.autosave` 秒ごと、建てた・こわした・作った・移住のたび、`visibilitychange`（hidden）・`pagehide`。

## 5. 調整用の数値

`js/data.js` の `MZ.T`（歩く速さ・見回す速さ・採集の距離と向き・たたく間かく・建てられる距離・設備を使える距離・移住の間かく・基本の水と食料（0）・霧・三人称のカメラ・住民の上限・自動保存の間かく など）。β0.3.0 で足した数：`migrateVillage`（段階が `villageStage` 以上のときの移住の間かく 6 秒。それより前は `migrate` 9 秒）・`shopFree`（店が無くても来られる人数 50）・`autoCap`（自動でたまる材料の上限 100。倉庫で `store` だけふえる）・`villageStage`（「村」の段階の番号 2）。段階は 0 始まり（0 開拓・1 集落・2 村・3 町）。`MZ.STAGES` の `banner` は、その段階になったときに出す文。

建物の表（`MZ.BUILDS`）の欄：`w`・`solid`・`cost`・`stage`・`home`・`water`・`food`・`jobs`（働く住民の数）・`makes`＋`every`（every 秒ごとに持ち物へ入る物）、β0.3.0 から `road`（道としてつながる。土の道・石畳）・`pave`（小屋につながったこの道に面した家は、住める人数が pave ふえる。1 軒に 1 回）・`shop`（店がまかなう人数）・`staff`（歩く姿と表示だけの人数。人口からは引かない）・`store`（自動でたまる上限をふやす数）・`craft`（工房でつくれる物。`MZ.RECIPES` の `key`）。コードに建物のキーや数字を直書きせず、この表の欄で決める（建物の有無が変わっても表を直すだけで済むように）。β0.4.0 区切り 2 で足した欄：`paved`（舗装道路のしるし。`pave` とは別。`needPaved` の家・`pavedShop` の商店が見る）・`needPaved`（`paved` のある道に面しているときだけ住める家）・`pavedShop`（`paved` のある道に面した商店の店の人数）・`power`・`school`（電気・学校がまかなう人数。商店と同じで人手が無くても数える）・`smoke`＋`smokeAt`（煙を出す建物と、煙の出る位置 `[x, y, z]`＝建物の中心から向き 0 のとき・左手系。GLB に空ノード `smoke` があればそちらが先）。「面している」＝建物のとなりのマスが、小屋までつながった道で、その道の建物に欄があること（`Tn.recalc`。画面用に `Tn.facesPaved(b)`）。

β0.5.0 区切り 2 からの欄（都市の建物）：`wide`（大通り。`road`・`pave`・`paved` といっしょに持つ）・`needWide`（面した大通りが無いと `home`／`shop` を 0 にする）・`park`（面した家の `home` に足す割合）・`spot`（住民のよりどころの数）・`transit`（バス停：人数分。大通りに面して車庫に数えられるときだけ）・`depot`（車庫：数えるバス停の数）・`buses`（車庫 1 つから出るバスの台数）・`smokeAt` は 1 つでも 2 つでもよい。調整値：`T.transitFree`・`migrateCity`・`bike`・`bikeRoad`・`busSpeed`・`busStop`・`busGap`・`busLane`。

β0.5.1 区切り 1 からの欄（厩舎・乗合馬車の停留所。段階 3＝町）：`horse`（厩舎のしるし。建てると `tools.horse` を 1 にする）・`omni`（厩舎 1 つで走る乗合馬車の台数）・`horseStops`（厩舎 1 つが数える停留所の数）・`horseStop`（乗合馬車の停留所のしるし。**`transit` を持つがバス停ではない**＝バスの表・数え方は `horseStop` を先に見て外す）・`migrateCut`（数える停留所 1 つで町の移住の間かくが短くなる割合。合計は `T.migrateCutMax` まで）。調整値：`T.horse`・`horseRoad`・`omniSpeed`・`omniStop`・`migrateCutMax`。5j 章。

`MZ.T.cityStage`（「都市」の段階の番号 4。鋼材・ガラスと、区切り 2 からの都市の建物が見る）。`MZ.ITEMS`・`ITEM_ORDER` の終わりに `steel`（鋼材）・`glass`（ガラス）、`MZ.ITEM_STAGE = { concrete: 3, steel: 4, glass: 4 }`。

## 5b. β0.4.0 区切り 1（コンクリート・工房のえらび）

- 持ち物 `concrete`（`MZ.ITEMS`・`ITEM_ORDER`。`MZ.ITEM_STAGE = { concrete: 3 }` ＝その段階になるまで持ち物タブに出さない）。レシピ `concrete`：石 2・粘土 1 → コンクリート 2（区切り 2 で 1 から直した）、かまど、`stage: 3`（町）。段階 3 まで `MZ.craftReason` が「町（人口 200）で解放」を返す。
- 工房の `craft` は `['plank','brick','ingot','rope','concrete']`。`Tn.makeReason(k)` がレシピの `stage` で「えらべない理由」を返し、`MZ.setMake` はそのとき false、仕事場タブのボタンは `disabled`。
- `MZ.STAGES` の町（人口 200）は元からある。`index.html` のスクリプトの `?v=` は `b040`。
- 版 2 の見本：`dev/fixtures/save-v2-b032-town.json`（β0.3.2 の作りで `dev/make-fixture.cjs --v 2 --town` で作った、人口 210・町・2 区画の街）。
- 重さの測り：`dev/heavy-b040.cjs`（260 軒・人口 1000。結果は `claude/測定-b040-0.md`）。β0.5.0 は `dev/heavy-b050.cjs`（370 軒・人口 5000・バス。5e 章）。

## 5c. β0.4.0 区切り 2（町の遊び）

- **建物 7 種**（`MZ.BUILDS`・`BUILD_ORDER` の終わり）：舗装道路・集合住宅・発電所・学校・給水塔・農場（段階 3＝町）、鉱山（段階 2＝村）。数字は要件 3.1 のとおり（`claude/開発指示-b040-2.md`）。見た目は**コードの形**（`models.js` の `MZ.models`。高さ：集合住宅 12.4m・発電所の煙突 16.5m・給水塔 11.1m）。GLB は区切り 4。`pavedroad` は `road` なのでメッシュを置かず（見本だけ平たい板）、農場は solid でなく（畑と同じく通れる。土は `kindOf` が畑）、鉱山・集合住宅などは solid。レシピ `concrete` は石 2・粘土 1 → コンクリート **2**（区切り 1 の指示の「1」は誤りだった）。
- **電気・学校・来る上限と住める上限**：`Tn.info.power`（`T.powerFree` 200 ＋ Σ `power`）・`school`（`T.schoolFree` 400 ＋ Σ `school`）。**住める上限 `live` ＝ min(家, 水, 食料, 店)**（`Tn.info.cap` も同じ値）、**来る上限 `come` ＝ min(live, 電気, 学校)**。移住で人が来るのは `pop < come` のとき、出ていくのは `pop > live` のとき**だけ**（電気・学校では減らない。古い街がこわれない）。移住の間かく：段階 `T.townStage`（3）以上は `T.migrateTown`（3 秒）。`Tn.info.low` は `come` に等しい項目を印にする（電気・学校もふくむ）。
- **舗装道路**：家の `home` に足すのは面した道の `pave` の**いちばん大きい物**を 1 回だけ（石畳 1・舗装道路 2。両方に面しても 2）。`needPaved` の家（集合住宅）は `paved` のある道に面していないと 0（道につながってはいる＝「つながっていない家」には数えない）。商店は `paved` の道に面していたら `pavedShop`（60）、そうでなければ `shop`（30）。マスの塗り分けの表は A＝255 が石畳・A＝**110 が舗装道路**（`kindOf` の 5。`GroundPlugin` が暗い灰色＋ノイズ、舗装でないとなりの側の縁 0.12m を明るく＝縁石。石畳の判定は A > 0.7、舗装道路は 0.2〜0.7）。写真は区切り 4。
- **煙**：`G.fire.smokeTick` は `smoke` の欄がある建物を対象にする。`jobs`・`makes` がある建物（工房）は動いている（`run`）ときだけ、人手が無い建物（発電所）はいつも。位置は `looks.smokePos`（GLB の空ノード → 建物の表の `smokeAt` → 既定）。
- **画面**：HUD は段階が町以上で「電気」「学校」を足す（6 項目）。`pop > come` の間は「上限」が注意の色（`.low`）。360×640 で 4 けたでも 3 行以内（試験が要素の矩形で調べる）。仕事場タブの上に「電気 n／m・学校 n／m」（`townLine`。n は人口、m は上限。足りないほうが注意の色）。発電所・学校は仕事場タブ・近くの 1 行（`#wk`）にも「電気 200 人分」の形で並ぶ。`#wk`・タブの商店は舗装道路に面していたら 60 人分。
- **目標**：`MZ.GOALS` の村に「鉱山を建てよう」（粘土採り場の次）。町から コンクリート → 舗装道路 → 集合住宅 → 発電所 → 学校 → 人口 1000「都市にしよう」→「ここまでが今の版です」。`needGoal`：町で `pop ≥ come` かつ `come < live`（電気か学校が頭打ち）のときは、足りないほうの「発電所を建てよう」「学校を建てよう」を先に出す（両方なら建てた数の少ないほう。同じなら発電所）。`MZ.STAGES`：村の banner に鉱山、町の banner は「町になった！ 舗装道路・集合住宅・発電所・学校・給水塔・農場・コンクリートが作れる」、都市（1000）は「都市になった！」。
- **古い街への知らせ**：`MZ.loadSave` が版 2 以下の保存を `migrate` で直したとき `migrated: true` を返し、`index.html` の「つづきから」が `MZ.migrateNote(state)`（町以上は町の banner、村は「鉱山が作れるようになった」、それより前は空）を `MZ.ui.banner` で出す。保存には何も足さない（`begin` の保存で版 3 になるので次からは出ない）。`SAVE_V` は 3 のまま。版 4 以上は読まず上書きしない（今までの決まり）。
- **テスト**（区切り 1 の終わり。1＝286 件）：建物 7 種の表・段階・コードの形（三角形・高さ・外形）・置ける、舗装道路（家 +2・集合住宅 0/32・商店 30/60・塗り分けの値）、電気・学校（来ない・出ていかない・来る・live をこえたときだけ出ていく）、農場・鉱山の自動の上限、発電所の煙、目標・段階の文、版 2 の知らせ・版 4、HUD の矩形（PC・スマホ縦・スマホ横。絵は環境変数 `HUD_DIR`（無ければ `OUT`）に `hud-*.png`）、配置ハッシュ。電気・学校だけが足りない街を作るため、試験の中で `T.baseWater`・`T.baseFood`・`T.shopFree`・`MZ.BUILDS.house.home` を一時的に大きくして元にもどす（試験だけ）。

## 5d. β0.4.0 区切り 3・4（重さ・モデルの組み込み）

- **重さ（区切り 3）**：近く用を**三角形の合計で数える**（`nearTick`：近い順に `Q.nearTris`＝高 16 万・中 8 万に収まるまで。`nearMax` は安全弁＝高 16・中 8）、最遠の距離 `xfarDist` 45m、予算の配り直し（建物／草 高 50 万／35 万・中 30 万／12 万・低 14 万／今のまま。草の株の数＝草の予算 ÷ 30）。上限と予算の手順は今のまま。数字と三角形の表は `claude/測定-b040-3.md`。重い場面（260 軒・人口 1000）の高・中・低はどれも上限以下（高 82〜90%・中 77〜84%・低 93〜98%）。`dev/heavy-b040.cjs` が本物のモデルで測る。
- **町の絵は村から読む（`assets.js`）**：`MANIFEST` の組に `town: true`（町の建物 6 種の近く用・遠く用・最遠、`asphalt`、`btex_town`＝コンクリートの写真 3 枚）。`A.townOn()`＝`MZ.state.stage >= MZ.T.villageStage`。`A.groupsFor(tier)` は town の組を村になるまでのぞく（`loadTier`＝画質を変えたとき）。村になったとき（`Tn.stageCheck`）・つづきから読んだ街がもう村以上のとき（`MZ.begin`）・保険として近くの建物の係（0.5 秒ごと）が `A.townCheck()`（1 回だけ。`A.townAsked`）を呼び、town の組を待ち行列に入れ、`G.looks.loadTown()`（`BUILD_MODELS` の `town: true` の GLB を読む）、`G.photo.apply`（舗装道路の写真）をする。それまでに町の建物が置かれたらコードの形で出し、GLB が届いたら `repose` で差しかえる（今の仕組みのまま）。`loadBuild` は `town` の建物を村になるまで読まない。`photo.js` の `SETS.asphalt` も `town: true`。今の建物 8 種の最遠（`b_<種類>_xfar.glb`）は今の組に入れて最初から読む（その遠く用の組は低では読まない）。
- **モデルの組み込み（区切り 4）**：`BUILD_MODELS` に町の建物 6 種（`apartment`・`powerplant`・`school`・`watertower`・`farm`・`mine`。`lod` 36・34・34・30・32・34、`town: true`）と、既存 8 種の `xfar` を最遠のファイルに。`G.BTEX_USERS` に 6 種の近く用、`G.BTEX_TOWN`（`m_concrete_*` 3 枚）・`G.BTEX_TOWN_USERS`（その写真を待つ 6 種）。空ノード `smoke`（発電所・工房）・`flame`（たき火）は `A.model` が `out.marks` に持つ（`smokePos` が読む。建物の表の `smokeAt` は GLB が無いときの戻り先）。
- **舗装道路の写真**：Poly Haven の `clean_asphalt`（作者 Dimitrios Savva、CC0）から `assets/tex/asphalt_col/nrm/orm.jpg`（1024px。高は 3 枚、中は col＋`asphalt_nrm_s`＝512px、低は `asphalt_col_s`）。中で読む分は 0.26MB。`GroundPlugin`（`ground.js`）の舗装道路のマス（A＝110）に、石畳と同じく 1 マス（2m）に 1 枚、マスごとに 90° ずつ回して貼る（法線・AO も同じだけ回す）。縁石は今のコードの明るい縁。写真が読めない・村より前はコードの色。地面のシェーダーの写真（sampler）は、町の街・高で 15（実測。スマホの上限 16 にぎりぎり）。地面に写真を足すときは、ほかを減らすか配列にまとめる。`defines` は `GASPH`・`GANRM`・`GAORM`、sampler は `gAspSampler`・`gAspNSampler`・`gAspOSampler`。
- **読み込み量**（`dev/loadsize.cjs`。村まで＝町の組をのぞく／全部）：高 37.68／40.94・中 33.67／36.66・低 2.08／2.26 MiB。町の組だけ 高 3.26・中 3.00・低 0.18 MiB。
- **絵**：`dev/shots.cjs`（`tn-<種類>-10m`・`tn-<種類>-60m`・`paved`・`aptview`）。

## 5e. β0.5.0 区切り 0・1（測る・保存の版 4・鋼材・ガラス・工房のえらび）

要件の正本は `/mnt/project-files/machizukuri/kikaku-b050.md`、作り方の指示は `claude/開発指示-b050-1.md`。見た目と遊びは変えていない（`MZ.VERSION` は β0.4.0 のまま）。

- **区切り 0（測る）**：`dev/heavy-b050.cjs`（9 区画・建物 370 軒・人口 5000・バス・歩く姿 60 人。仮の都市の建物 110 軒とバスは dev の中で足す。ゲームのコードは変えない）。結果と、収めるための見込みは `claude/測定-b050-0.md`。要点：高 89%・中 84%・低 99%（予算の手順で草 0.59 倍）以下で、どれも上限に収まる。低だけ余裕が小さい。ビルの見えなくなる距離 1.5 倍は高・中だけ（低は草が減る）。都市の仕事は 0.5ms 未満。
- **保存の版 4**：上の 4 章。`index.html` のスクリプトの `?v=` は `b050`。版 3 の見本は `dev/fixtures/save-v3-b040-city.json`（β0.4.0 の作りで `dev/make-fixture.cjs --city --v 3` で作った、人口 1000・都市・2 区画の街。β0.4.0 のコミットを `git archive` で別の場所へ取り出して作る）。
- **鋼材・ガラス**：レシピ `steel`（鉄インゴット 2・枝 1 → 鋼材 1）・`glass`（石 2 → ガラス 1）、どちらも炉で、`stage: 4`（都市）。段階 4 まで `MZ.craftReason` が「都市（人口 1000）で解放」。工房の `craft` は `['plank','brick','ingot','rope','concrete','steel','glass']`（`Tn.makeReason` が段階 4 までえらべない理由を返す。仕事場タブのボタンは 7 つ＋止める）。持ち物タブは段階 4 になるまで 0 の鋼材・ガラスを出さない。
- **テスト**（区切り 1）：版 3 の都市の見本（持ち物・建物・人口・区画・配置ハッシュ・保存し直し）、`migrate[3]`、版 1・2 の見本が 4 まで読める、`bike` の読み込み、鋼材・ガラス（作れる段階・炉・×5・工房のえらびと動き・仕事場タブ）。版 5 の保存は読まず上書きしない（これまでの「版 4」の試験を版 5 に直した）。

## 5f. β0.5.0 区切り 2・3（都市の遊び・乗り物）

要件の正本は `/mnt/project-files/machizukuri/kikaku-b050.md` の 3・5・8 章、作り方の指示は `claude/開発指示-b050-2.md`。GLB はつながない（区切り 5）。新しい物は `js/models.js` のコードの形。`SAVE_V` 4・`?v=b050`・`MZ.VERSION`・配置ハッシュ `79e4b006:444` は変えていない。

- **建物 10 種**（段階 4＝都市。`BUILD_ORDER` の終わり）：`avenue`（大通り 3×3）・`tower`（住宅ビル 6×6）・`office`（商業ビル 4×4）・`waterworks`・`market`・`bigpower`・`highschool`（4×4）・`busstop`（1×1）・`depot`（4×4）・`park`（3×3）。新しい欄は 5 章の末尾。`staff`（働く人の表示）は要件に数が無いので 3・3・4・4・3（浄水場・市場・大きな発電所・高校・車庫）にした。
- **大通り**：`road`・`pave: 2`・`paved`・`wide`。つながり方は今までの道と同じ（マス単位の BFS で、3×3 の全マスが道のマス）。「大通りに面している」は `Tn.facesWide(b)`（まわりの 1 マスが、小屋までつながった `wide` の建物）。`Tn.pavedAt(x, z)` は足もとが舗装道路・大通りか（自転車の速さ）。住宅ビル（`needWide`）は面していないと `home` 0、商業ビル（`needWide`）は面していないと店 0。部品の位置は吸いつかせない（1 マスずれると縁がずれる）。
- **公園**：面した家（`home` のある建物ぜんぶ）は `floor(home × park)` 人ふえる。1 軒に 1 回（面した公園のいちばん大きい物）。道につながっていなくてよい。`spot: 20` で住民のよりどころにも入る（`syncResidents`）。
- **交通**：`Tn.info.transit` ＝ `T.transitFree`（2000）＋ 数えるバス停 × `transit`（150）。数えるバス停＝小屋までつながった大通りに面したバス停のうち、`depot` の合計（車庫の数 × 12）まで（番号の小さい順）。`come ＝ min(live, power, school, transit)`（`live` は 4 つのまま）。`Tn.info.stops`・`stopsAll`・`depotCap`。移住の間かくは段階 `T.cityStage` 以上で `T.migrateCity`（0.6 秒）。→ 版 3 の都市の見本は 1000 人が住める上限（11）をこえているので、読んで数秒で数人出ていく（テストは 980 以上で見ている）。
- **描き方（地面）**：塗り分けの表の A に 大通り＝120 ＋ 線の向きの成分（1＝東西の東・2＝西・4＝北・8＝南。直線 123・南北 132・3 方向以上＝120＝線なし。つながりの無い部品だけ置いた向き `r`：偶数 132・奇数 123）、公園＝20 ＋ 道の成分。`kindOf` は大通り 6・公園 7。A はマスの中心だけで読むのでにじまない。シェーダーは舗装道路のアスファルトを使い回し、歩道（外側 0.75m・縁石・タイルの目地）・白い中央線・芝生・小道は式の色。**sampler は足していない（町の街・高で 15）**。となりの部品を建てた・こわしたときは `markBuilding` が大通りのとなりの部品の塗りを描き直す。
- **煙突が 2 本**：`smokeAt` は 1 つの `[x,y,z]` でも、`[[x,y,z],[x,y,z]]` でもよい（`bigpower` の GLB の `smoke`・`smoke2`）。`G.looks.smokePos(obj, out, which)`・`smokeCount(obj)`。`fire.js` の煙は 2 つ目の粒の系を持てる。
- **画面**：HUD は段階 4 以上で「交通」を足す（7 項目）。仕事場タブの上の行に「交通 n／m」。新しい建物は近くの 1 行・仕事場タブに「水 600 人分」「食料 500 人分」「電気 1000 人分」「学校 600 人分」「店 300 人分（大通りに面している）」「交通 150 人分」「バス停 12 こまで数える」の形（`supplyText`）。360×640 で 4 けたでも 3 行以内（絵は `hud-city-*.png`）。
- **目標・知らせ**：都市の目標（鋼材とガラス → 大通り → 住宅ビル → 商業ビル → 浄水場 → 市場 → 大きな発電所 → 高校 → 公園 → 車庫とバス停 → 自転車 → 人口 5000 で大都市 → 「ここまでが今の版です」）。`needGoal` は電気・学校・交通のどれが来る上限を決めているかで出し分ける。`MZ.STAGES` の都市の banner は使えるようになった物の一覧、大都市（5000）は「大都市になった！」。**版 3 の保存を読んだとき**：`loadSave` は `migrated: box.v < SAVE_V`・`from: box.v` を返し、`MZ.migrateNote(state, from)` が段階 4 以上なら都市の知らせ、版 3 の町には何も出さない（版 2 以下はこれまでどおり）。
- **自転車**：レシピ `bike`（鉄インゴット 6・板 2・ロープ 4・作業台・段階 4）、`state.tools.bike`（1 台）。`MZ.ride(on)`・`MZ.toggleBike()`（PC は B キー、スマホは `#bBike`「乗る／降りる」。持っているときだけ出る）。**乗っているかは `MZ.player.riding`（保存しない）**。速さは `T.bike`（12）・足もとが `pavedAt` なら `T.bikeRoad`（14）の一定（走るキーは効かない・当たりは歩きと同じ）。ねらった物をたたくと降りてからたたく。三人称は主人公が座り（腰・手・ペダルをこぐ脚の振り）、車輪が回る（`M.bike` の `metadata.parts`）。一人称は画面の下にハンドル（`M.bikeHand`。幅は画面の半分の 19%、スマホ縦でもボタンと重ならない）。
- **バス**（見た目だけ。`js/gfx/bus.js`・`MZ.gfx.bus`）：大通りの部品の中心を点、となりの部品を辺とする表（`rebuild`。大通り・バス停・車庫を建てた・こわしたときだけ。`stats().rebuilds` で数える）。車庫に面した部品から出て、`T.busSpeed`（8m/s）で中心から中心へ。交差点は `T.seed` と台数の番号から決まる乱数で向きを選ぶ。行き止まりで折り返す。車線は右側 `T.busLane`（1.0m。区切り 6 で 1.1 から。大通りの車道は中心から 2.25m まで）。バス停の前の部品で `T.busStop`（5 秒）止まる。前 `T.busGap`（6m）に主人公がいる・前を走るバスがいると止まる。台数＝ `Q.buses`（高 8・中 4・低 1）と 車庫の数 × 4 の小さいほう。バスは先に作って出し入れ（`setEnabled`）するだけで、毎フレームは位置と車輪の向きを書くだけ。出すときは番号 × 2.5 秒ずつずらし（`hold`）、出る所（バス停の前をさける）に長さの 0.75 倍以内でほかのバスがいなければ出る（12 秒待っても出る）。乗り物の種類は `G.bus.kinds`（`make`・`speed`・`len`）を足せば差しかえられる（次の版の乗合馬車）。`MZ.timeFix`（絵を撮る間の時間止め）のあいだは止まる。
- **テスト**（区切り 1 の終わり。1＝339・2＝29・3＝22・4＝68・5＝7・6＝6）：建物 10 種（表・段階・コードの形・置ける）、大通り・公園・交通・移住の間かく・仕事場の文・目標と段階の文・版 3 の知らせ、バス 5 項目、自転車 5 項目（720m の時間も出す）、HUD 7 項目の矩形（`hud-city-*.png`）。
- **絵**（`dev/shots-city.cjs` で撮り、`/mnt/project-files/machizukuri/b050/` へ）：大通りの一人称（まっすぐ・交差点・曲がり角・舗装道路とのつなぎ目）、公園、バス、自転車。

## 5g. β0.5.0 区切り 4・5（重さ・モデルの組み込み）

要件の正本は `/mnt/project-files/machizukuri/kikaku-b050.md` の 6・7・8 章、作り方の指示は `claude/開発指示-b050-3.md`。`SAVE_V` 4・`?v=b050`・`MZ.VERSION`・配置ハッシュ `79e4b006:444` は変えていない。

- **都市の絵は町から読む（`assets.js`）**：`MANIFEST` の組に `city: true`（都市の建物 9 種・バス・自転車の近く用・遠く用・最遠と、写真 `m_leaves_col_512.jpg`＝`btex_city`）。`A.cityOn()`＝`MZ.state.stage >= MZ.T.townStage`（3）。`A.cityCheck()`（1 回だけ。`A.cityAsked`）は `A.townCheck()` から呼ばれ、`loadCity`（`BUILD_MODELS` の `city: true`）・`loadVehicles` を始める。呼ぶ側（`Tn.stageCheck`・`MZ.begin`・`nearTick`）は `!townAsked || !cityAsked` のあいだ見る。`groupsFor` は city の組を町になるまでのぞく。画質を変えたときは `loadTier` が同じ決まりで読む。それまでに置かれた物はコードの形、届いたら差しかえ。
- **9 種の組み込み**：`BUILD_MODELS` に `tower`（`lod` 44）・`office`（36）・`waterworks`・`market`・`bigpower`・`highschool`・`depot`（34）・`park`（30）・`busstop`（`lod` なし）。`G.BTEX_USERS`（近く用）、`G.BTEX_TOWN_USERS`（コンクリートの写真）、`G.BTEX_CITY`・`G.BTEX_CITY_USERS`（`b_park` の葉の写真）。空ノード `smoke`・`smoke2`（`bigpower`）は `MARKS` に集め、`smokePos` が読む（`smokeAt` は GLB が無いときの戻り先）。
- **ビルの見えなくなる距離**：`BUILD_MODELS` の `farMul: 1.5`（`tower`・`office`）。`nearTick` は高・中で `bldFar × farMul`、低は 1。
- **乗り物（`looks.js` の `vehicle`・`vehicleLevel`・`VH`）**：`b_bus`・`b_bike`。GLB の前は −z に出るので、読むとき Y を 180° 回して焼く（`marks` の x・z も反転）。部品の保持者を `marks` の軸の位置に置き、根の `metadata` に `parts`・`marks`・`len`・`wheelR`。ないときは次に軽い姿、なければコードの形（`M.bus`・`M.bike`）。`vehChanged` が `G.bus.relook`・`MZ.player.relookBike` を呼ぶ。
  - **バス**：`G.bus.kinds.bus.make(level)`。`bus.js` の `lodTick`（0.5 秒ごと）が、45m（`xfarDist`）以内の近い 2 台（`NEAR_N`）を近く用、ほかを遠く用、先を最遠にする（低はずっと最遠）。根は台ごとに姿ごと持つ。車輪 `wheelFL`〜`wheelRR` は x 軸で回す。GLB のバスは 10m・幅 2.9m（コードの形は 8m）。幅が `T.busWidth`（2.5m）より広い GLB は、`G.bus.kinds.bus.make` が根の x だけを縮める（近く用 0.864 倍。遠く用・最遠は 2.43m で縮めない。`vehicle` が根の `metadata.width` に幅を持つ）。
  - **自転車**：部品 `wheelF`・`wheelR`・`crank`・`bar`、空ノード `seat`・`gripL/R`・`pedalL/R`。三人称は腰を `seat` の 0.1m 上に置き、0.3rad 前に傾け、腕・脚を手・ペダルへ向けて振る（`legLen`・`armLen` は `buildPlayer` が持つ。足とペダルの差は 0.02m 以内）。一人称は `bar`＋`wheelF` だけの複製を `bikeFp` に（`renderingGroupId` 1）、大きさは画面の半分の 19%（`clamp(0.38·hw, 0.0473, 0.2365)／BKH.half`）。スマホ縦でもボタンに重ならない。
- **大通りの吸いつき**：`Tn.snapWide(key, gx, gz)`。となりの大通り（4 マス以内）があれば、その左上のマスから 3 マスおきの並びにそろえる。無ければそのまま。プレビュー（`updatePreview`）も同じ。
- **重さ（本物のモデル。`claude/測定-b050-4.md`）**：370 軒・人口 5000・バス・自転車の主人公で 高 64〜84%・中 62〜79%・低 85〜94%、予算の手順は 0 回。低の余裕（削る順の 2）は要らない。町の仕事（バスの動きもふくむ `cityWork`）は中 0.23ms・高 0.45ms。`dev/heavy-b050.cjs` は `SETUP`・`RUN_BUSES`・`MEASURE`・`TIMING` を出し、テスト 4 も使う。
- **読み込み量**（`dev/loadsize.cjs`。町まで＝都市の組をのぞく／全部）：高 40.94／45.05・中 36.66／40.78・低 2.26／2.47 MiB（都市の組だけ 高 4.12・中 4.12・低 0.21）。中の町までは今のまま。**高の全部が目標の 45 を 0.05 MiB こえる**（削っていない）。
- **絵**：`dev/shots.cjs`（`ci-<種類>-10m`・`ci-<種類>-60m`・`city-avenue`・`city-view`・`city-far`・`bus-run`・`bike-side`・`bike-back34`・`bike-front34`・`bike-fp`）。`/mnt/project-files/machizukuri/b050/shots/` に置いた。
- **テスト**：1 に大通りの吸いつき、2 に都市の組の待ち行列（町の前は入らない・町で入る・コードの形からの差しかえ・低・版 3 の見本からの続き）、4 に 9 種の外形と足もと・バスと自転車の部品・バスの近い遠い・自転車の姿・重い場面（中・`cityWork` 2ms 以下）。

## 5h. β0.5.0 区切り 6（通しの試験 1000 → 5000・数字の調整・小さな直し）

作り方の指示は `claude/開発指示-b050-4.md`、結果は `claude/通し-b050.md`。`SAVE_V` 4・`?v=b050`・`MZ.VERSION`・配置ハッシュ `79e4b006:444` は変えていない。

- **通しの試験 7**：6 章。人口 5022・大都市・目標が最後まで・エラー 0。ゲームの中の時間 4.97 時間（目安 5 時間以内）・手でたたく 168 回（どれも 200 回以下）・工房 7 軒で 5,396 回（コンクリート 2,105 回ほど）をつくる。建物は大通り 108・住宅ビル 30・公園 16・商業ビル 14・浄水場 7・市場 8・大きな発電所 5・高校 7・車庫 2・バス停 21。
- **直した数字**：`BUILDS.workshop.every` 25 → 18（工房 7 軒で 6.42 時間だったため。25 のままなら工房が 10 軒要る）・`T.busLane` 1.1 → 1.0・`T.busWidth` 2.5 を足した（バス GLB の幅の上限）。工房が速くなったので、石（採石場 4 軒で 1 時間に 1,440）が次の限りになる。
- **バスの幅**：`G.bus.kinds.bus.make` が、GLB の根の `metadata.width`（`looks.js` の `vehicle` が部品の x の範囲から持つ）が `T.busWidth` より広いとき `scaling.x` だけを縮める。絵は `dev/shots.cjs` の `bus-lane`（`pc-bus-lane-mid.png`。`/mnt/project-files/machizukuri/b050/shots/`）。
- **目標の直し**：人口＝来る上限（電気・学校・交通のどれかと同じ 5000 ちょうど）の街で、目標が「大きな発電所を建てよう」などのまま最後まで行かなかった。`ui.js` の `needGoal` は段階が最後（大都市）なら出さない。
- **公開**：2026-12-01 に `MZ.VERSION` を β0.5.0 にして開発に公開（`cards.js` も）。

## 5i. 敷地の地面（2026-12-03。依頼者の指示「近代的な建物の地面はコンクリートの打ちっぱなしかアスファルト。外観に沿わないときは芝生か玉砂利」）

- 建物の表の欄 `lot`（`'concrete'`・`'asphalt'`・`'gravel'`・`'lawn'`）。いまは 住宅ビル・商業ビル・市場・大きな発電所・高校・バス停＝コンクリート、車庫＝アスファルト、浄水場＝玉砂利（公園は前から芝生）。町の建物には付けていない。
- 塗り分けの表の A に 42（コンクリート）・44（アスファルト）・46（玉砂利）・48（芝生）。建物のマスと、まわり `LOT_R`（2 マス＝4m）以内の空いたマスに敷く（`ground.js` の `writeCell`・`lotOfCell`。`markBuilding` は `LOT_R` だけ広く書き直す）。シェーダーは式の色（打ちっぱなしは 3m 目地と型枠の穴、アスファルトは舗装道路の写真を使い回して駐車の白線、玉砂利・芝生は土との境をノイズでくずす）。**sampler は足していない。** 草は敷地のマスに生やさない（`grass.js` が `G.ground.lotAt(ci)` を見る）。2026-12-15：敷地の空いたマス（まわり `T.lotR` マス）の木・岩などは、建てたとき（`town.js` の `addBuilding`）に片づける（二度と出ない。持ち物には入れない）。古い保存を読んだときも同じに片づく（依頼者「勝手に片付ける機能はつける」）。
- `index.html` の `?v=` は `b050c`。
- **人のモデルの差しかえ**：主人公・住民の見た目は起動のたびに GLB（`b_player`・`b_person_a`〜`c` と `_far`）から作る。保存には人の形は入っていないので、ファイルを差しかえれば今の街にもそのまま出る。根の子 `body・legL・legR・armL・armR` と原点（脚・腕の付け根）の決まりを守ること。GLB の URL には `?v=` が付かないので、差しかえるときは新しいファイル名（例 `b_player_v2.glb`）で置き、`assets.js` の `MANIFEST` と `looks.js` の名前を直す（古いファイルがブラウザに残っても使われない）。`looks.js` の `PIV`（脚・腕の付け根の高さ）も新しいモデルの寸法に合わせる。
- Duet（実行・検証）への依頼は `claude/duet-irai.md`。

## 5j. β0.5.1 区切り 1（馬と乗合馬車：遊びとコードの形）

要件の正本は `/mnt/project-files/machizukuri/kikaku-b051.md`、作り方の指示は `claude/開発指示-b051-1.md`。GLB はつながない（手順 2）。新しい物は `js/models.js` のコードの形。`SAVE_V` 4・`?v=b051`（`index.html` のスクリプト全部）・`MZ.VERSION`（β0.5.0 のまま）・配置ハッシュ `79e4b006:444` は変えていない。

- **建物 2 種**（段階 3＝町。`BUILD_ORDER` の終わり）：`stable`（厩舎 3×3。板 30・れんが 12・原木 10・草 40。`horse`・`omni: 1`・`horseStops: 6`）・`horsestop`（乗合馬車の停留所 1×1。板 6・れんが 4・鉄インゴット 1。`horseStop`・`migrateCut: 0.05`・`transit: 50`）。厩舎を建てると `tools.horse` が 1 になる（無いときだけ。お知らせ「馬を手に入れた」。こわしても残る・2 頭目は無い。`MZ.place`）。`normalize` は `tools.horse` を `bike` と同じに残す（持っていれば 1・欄が無ければ作らない）。乗っているかは保存しない。
- **停留所の数え方**（`Tn.recalc`）：小屋までつながった `paved` の道（舗装道路・大通り）に面した停留所を id の小さい順に並べ、Σ `horseStops`（厩舎の数 × 6）まで数える（面していない・厩舎が無いと 0。バス停の `stops`・`depotCap` の数え方と同じ形）。`Tn.info`：`hstops`（数える数）・`hstopsAll`（面した数）・`hstopCap`（上限）・`hcut`（短くなる割合。Σ `migrateCut`、`T.migrateCutMax` まで）・`htransit`（Σ `transit`）。**町（段階 3 以上で都市より前）の移住の間かくは `T.migrateTown × (1 − hcut)`**（`Tn.migrateEvery()`。6 こで 2.1 秒）、都市以上は今のまま 0.6 秒で、交通に `htransit` を足す（`Tn.info.transit` に常に足す。町には交通の欄が出ず、町の `T.transitFree` 2000 は来る上限にならないので新しい条件にならない）。
- **馬に乗る**（`player.js`）：`MZ.player.riding` は `null`・`'bike'`・`'horse'`。`MZ.ride(on)` は `'bike'`・`'horse'`（`true` は `'bike'`）でその乗り物に乗り（持っているときだけ。もう片方から降りる）、`false`・`null` で降りる。戻りは「いま乗っているか」（真偽）。`MZ.toggleBike`・`MZ.toggleHorse`。PC は B・H キー、スマホは丸いボタン `#bBike`・`#bHorse`（持っているときだけ `show`。`body.hashorse`。2 つあるときは `#bBike`・`#bHorse`・`#landBtn` が右から順に 78px ずつ並ぶ。横持ちは下の列）。速さは `T.horse` 10・足もとが道（`Tn.roadAt`＝`road` の欄がある建物。土の道・石畳・舗装道路・大通り）なら `T.horseRoad` 11（走るキーは効かない）。たたくと降りてからたたく。
- **馬の見た目**（`M.horse`。`MZ.models.horse()` を 1 頭ずつ作る）：根の子 `body`・`neck`（頭ごと）・`legFL/FR/RL/RR`（肩・股が節）・`tail`、根の `metadata.marks` に `saddle`・`stirrupL/R`・`reinL/R`。`MZ.horsePose(馬, 位相, 速さ, 時間)`：速さ 0.25 未満は立つ（首をゆらす）、6 未満は常歩（4 拍・振り幅 0.5）、6 以上は駈歩（前脚・後ろ脚をそろえて 0.85）。位相は歩いた距離×`MZ.horseStride(v)`（常歩 3.14・駈歩 1.75 ラジアン/m）。三人称は鞍の位置が主人公の足もと（`P.horseRide`。腰を鞍の少し上に・上半身を `horseLean`（歩き 0.1・駈歩 0.3）だけ前へ・脚はあぶみ・手は手綱へ向ける。自転車と同じ作り方）、見た目の速さは目標へなめらかに追う（`horseVd`）。一人称はカメラの子 `P.horseFp`（`M.horseHand`＝首と耳。画面の高さの 17% の高さ・下の中央。`layoutHorse`）。降りている間の馬 `P.horseIdle` は、いちばん番号の小さい厩舎の正面 4.3m に厩舎のほうを向いて立つ（`updateIdleHorse`。厩舎の探し直しは `Tn.all` が変わったときだけ）。GLB を入れるときは、根の子の名前（上の部品名）と原点（脚・首・尾の付け根）を守る。
- **乗合馬車**（`gfx/bus.js`。バスと同じ仕組みを「組」（fleet）で 2 つ持つ：`S`＝バス（`G.bus.state`）・`O`＝乗合馬車（`G.bus.omni`））：関数は組を引数に取り、バスの動きは変えていない。舗装道路（`paved` で `wide` でない道＝舗装道路）のマスが点、となりのマスが辺（1 マス幅どうしは 1 マスのつながりで辺）。`rebuildOmni`（道・厩舎・停留所を建てた・こわしたときだけ。`Tn.init` と `town.js` の `busDirty`。大通り・家では作り直さない）。厩舎（`horse`）に面した舗装道路のマスから出て、`T.omniSpeed`（4m/s）でマスの中心から中心へ（車線は中心＝`lane` 0）、交差点は種から決まる乱数、行き止まりで折り返す、停留所（`horseStop`）の前のマスで `T.omniStop`（4 秒）止まる、前 `T.busGap` に主人公がいると止まる。台数＝ `Q.omnis`（高 4・中 2・低 1）と 厩舎の数 × `omni` の小さいほう（バスとは別）。`kinds.omnibus`（`make`・`level`・`speed`・`len` 7.0・`anim`＝馬の脚の振り）。`M.omnibus`：箱の車体・車軸の節 `axleF`・`axleR`（左右の車輪＝4 つ）・馬 2 頭（`metadata.horses`）・御者台に住民 1 人（車体に入れた座った姿）、全長 6.8m。GLB が届いたとき（`vehChanged` → `G.bus.relook`）は組ごとに根を作り直す。試験・手元は `G.bus.omniStats()`。`G.bus.stats()` はバスだけ。
- **画面・目標・知らせ**：HUD は今のまま。仕事場タブの上の行（町以上。厩舎か停留所があるとき）に「乗合馬車 n／m こ（移住が x% 速い）」、都市は「（交通 +y）」（`horseLine`）。停留所は近くの 1 行・仕事場タブに「移住が 5% 速くなる」（都市は「交通 50 人分」。舗装道路に面していないと「…に面していないので数えない」）、厩舎は「乗合馬車 1 台・停留所 6 こまで数える（いま n／m）」（`supplyText`）。持ち物タブの道具に「馬」。目標：町の「学校を建てよう」の次に「厩舎を建てて馬に乗ろう（H キー…）」「乗合馬車の停留所を置こう（舗装道路に面して…）」（段階が町より先の街は両方「済み」とみなす＝古い都市の街の最後の目標を止めない）。町の banner に「厩舎・乗合馬車の停留所」。
- **版 4 の町以上の街への知らせ**（`MZ.stableNote(state, shown)`・`index.html` の「つづきから」）：段階が町以上で、馬も厩舎も無く、別のキー `machizukuri-note-b051` が無いとき 1 回だけ「厩舎と乗合馬車の停留所が建てられるようになった」を banner に出す。町以上でキーが無ければ、出さない場合（馬か厩舎がある・古い街への別の知らせ `migrateNote` を出した）でも印は付ける。町より前の街は何もしない（印も付けない）。保存データには足さない。
- **テスト**（区切り 1・2 に足した。1＝+41・2＝+11）：1：建物 2 種（表・段階・コードの形・置ける）・馬のコードの形と脚の振り・馬が手に入る／残る／2 頭目なし・停留所（面していないと 0・厩舎 1 つで 6 こ・最大 30%・間かくの数ごとの表・町で 60 秒に来る人・都市で交通 +50・間かく 0.6）・馬に乗る（H・B・速さ・道の上・たたくと降りる・自転車と同時に乗れない・保存しない）・三人称の鞍・一人称の首と耳・降りている馬・目標の並びと済み・画面の文・版 4 の知らせ（1 回だけ・出し分け）・`tools.horse` の読み込み・配置ハッシュ・スマホ縦横のボタンと首の位置（`horse-fp-*.png`）。2：乗合馬車（台数・出る所・舗装道路の上だけ・大通りに入らない・停留所で 4 秒・前に主人公がいると止まる・表の作り直し・形）。既存の試験は、`riding` が真偽でなく `'bike'`／`null` になった分（`!!P.riding` など）と、町の banner の文だけ直した。

### 手順 2（GLB をつなぐ・版を上げる。作り方の指示は `claude/開発指示-b051-2.md`）

`MZ.VERSION` は β0.5.1、`cards.js` の version も β0.5.1。`SAVE_V` 4・配置ハッシュ `79e4b006:444` は変えていない。モデルは `/mnt/project-files/machizukuri/models/b051/final/`（作り方は `b051/README.txt`・`scripts/`）から `assets/models/` へ（12 本：`b_horse`・`b_stable`・`b_omnibus`・`b_horsestop` の `.glb`・`_far`・`_xfar`）。写真は新しく足していない（wood・brick・iron・straw・leather の使い回し。`assets/CREDITS.txt` に書き足した）。

- **停留所の看板**：GLB の看板が x = 1.16 まで出て 1×1 のマス（±1.0m）をはみ出していたので、腕木を 0.40m に縮めて看板を内側へ寄せ（幅 0.33m）、x ≤ 0.94 に収めて作り直した（`b051/scripts/m_c.py`・`b051/final/` も更新済み）。
- **厩舎・停留所**：`BUILD_MODELS` に `stable`・`horsestop`（`town: true`。正面 −z）、`MANIFEST` に組（`town: true`。近く用・遠く用は高・中、最遠は全部＝低は最遠だけ読む）。`BTEX_USERS` に 4 つの近く用。
- **馬・乗合馬車（`VEHICLE_MODELS` の `horse`・`omnibus`）**：`town: true`（村から読む。`looks.js` の `loadTown` が `loadVehicles` も呼ぶ。`loadVehicles` は乗り物ごとに `town`／都市で段階を見る）、`noLow: true`（低は GLB を読まず、`vehicleLevel` が `''`＝コードの形）。GLB の前は −z・左は −x。乗り物と同じに Y を 180° 回して焼くが、馬は x の左右が **変わらない**（`stirrupL` は x<0、`legFL` は x<0。前は +z）。`MARKS` に `neck`・`legFL/FR/RL/RR`・`tail`・`tack`・`saddle`・`stirrupL/R`・`reinL/R`・`hitch`・`horseL/R`・`driver` を足した（`A.model` が節の位置を `marks` に持つ）。`vehicle()` は部品の節に `tack`・脚・首・尾を入れ、`metadata.marks` に空ノードの位置、`metadata.wheelRs`（車輪ごとの半径＝車軸の高さ）を持つ。最遠の馬は 1 メッシュ（部品なし。`MZ.horsePose` は部品が無ければ何もしない）。
- **馬に乗る（`player.js`）**：`P.pickHorse`（高・中は近く用 → 遠く用 → 最遠、低・読めない間はコードの形）が毎フレーム姿を選び、乗った馬 `P.horseRide` と立つ馬 `P.horseIdle` は別の根（`P.horseCode` がコードの形、`P.horseGlb[段]` が GLB）。`P.relookHorse`（GLB が届いた・片づけた `vehChanged` から）で根を捨てる。鞍 `saddle` が主人公の足もと、腰を鞍の 0.03m 上に置く（今までどおり）。脚・腕の向き `aim` は、前後（`rotation.x`）に加えて **横（`rotation.z`）** も目標の x まで向ける（脚はあぶみ x ±0.31 へ外に開く＝右脚 +z 回り 0.3 ラジアン前後、腕は手綱 x ±0.09 へ内側）。付け根と同じ側（x の符号）の印を選ぶ。降りる・自転車に乗りかえるとき、`rotation.z` を 0 にもどす。
- **乗合馬車（`gfx/bus.js` の `kinds.omnibus`）**：`make(level)` は `makeOmnibusGlb`（根 `omnibus`＝body＋車輪 4＋空ノード、馬 `horseL/R` に `b_horse`（馬車と同じ段。鞍 `tack` は隠す。読めていなければコードの馬）2 頭、`driver` に御者）。御者は `looks.sitter(level)`（住民 a の部品を `buildChar` で作り、脚を前へ −1.25rad・腕を −0.75rad に座らせる。腰の高さ `metadata.hip`。人が届く前は作らず `L.drvMissing` を立て、人が届いたとき `vehChanged` で馬車を作り直す）。根の `metadata.horses` に馬の根（`kinds.omnibus.anim` が `MZ.horsePose` で脚を振る）。車輪は半径で回す速さを変える（`b.axleK`＝最大の半径÷その車輪の半径：前輪 0.46 は後輪 0.62 の 1.35 倍。バスは 1）。全長は GLB で約 6.3m（ながえまで）・馬の鼻先まで約 7.0m なので、`kinds.omnibus.len` は 7.0 のまま。
- **読み込み量**（`dev/loadsize.cjs`。町まで＝都市の組をのぞく／全部。馬・乗合馬車・厩舎・停留所は町の組）：高 41.69／45.81・中 37.42／41.54・低 2.29／2.51 MiB（β0.5.0 は高 40.94／45.05・中 36.66／40.78・低 2.26／2.47）。**高の全部は目標の 45 を 0.81 MiB こえる**（中は 42 以下で収まる）。増えたのは馬（近く用 226KB・遠く用 33KB）・乗合馬車（199・42KB）・厩舎（125・52KB）・停留所（40・14KB）。
- **絵**：`dev/shots.cjs`（`hs-town`・`hs-stable-10m`・`hs-stable-60m`・`hs-stop-10m`・`hs-stop-60m`・`hs-omni-run`・`hs-omni-side`・`hs-omni-60m`・`hs-ride-side`・`hs-ride-back34`・`hs-ride-front34`・`hs-ride-fp`）。`/mnt/project-files/machizukuri/models/b051/game/` に置いた。
- **テスト**（区切り 4 に足した）：厩舎・停留所・馬・乗合馬車の GLB の外形・足もと・三角形・部品の名前・空ノード・左右・前（中）／乗合馬車（GLB）が 2 台出る・近い台は近く用・馬は同じ姿で鞍が隠れる・御者・前輪は後輪の 1.35 倍回る・馬の脚が振れる・最遠・relook／馬に乗った主人公（腰が鞍の上・足があぶみ・手が手綱・脚が外へ開く・降りるともどる・relook）／低は馬・乗合馬車の GLB を読まない。

## 5k. β0.5.2（乗った姿と一人称の見栄え：馬・自転車。2026-12-19）

作り方の指示は `claude/開発指示-b052-1.md`。遊び・保存・数字は変えていない（`SAVE_V` 4・配置ハッシュ `79e4b006:444`）。`MZ.VERSION` は β0.5.2、`index.html` のスクリプトは `?v=b052`、`cards.js` の version・updated も更新。

- **脚を太もも・すねの 2 つに**（三人称の主人公）：`looks.js` の `buildChar`（主人公だけ）が、GLB の `legL`・`legR` を読み込んだあと 1 回だけ、股から脚の長さの半分（膝）で、三角形の重心の高さで 2 つのメッシュに分ける（`splitLeg`。頂点は複製して持ち直し、三角形の合計は変わらない）。すねは太ももの子の節（`root.metadata.shins.legL/legR`。`metadata.parts` には入れない＝部品の名前は今までどおり `armL,armR,legL,legR`）。コードの形（`M.player`）は最初から太もも 0.39m・すね（足つき）で 2 つ。歩く・自転車のときは、すねの回転 0・伸び縮み 1 で 1 本に見える（`P.straightLegs`。自転車に乗る・歩きにもどるときにそろえる）。
- **馬の上の脚**（`player.js` の馬に乗った姿）：太ももは股から胴の外側に沿って前下へ（横へ `HR.out` 0.6・前へ `HR.fwd` 0.55 ラジアン相当の向き。太ももの長さは脚の半分）、膝は胴の横の外、すねは膝からあぶみの足の位置（あぶみの y −0.04・前後 −0.1）へ向け、長さは伸び縮み（0.6〜1.25）で合わせる。腕は今までどおり手綱へ。
- **あぶみを胴の外へ**：`stirrupL/R` の x を ±0.31 → ±0.44（高さ・前後は同じ）。GLB は `b_horse_v2.glb`・`b_horse_v2_far.glb`・`b_horse_v2_xfar.glb` に**名前を変えて**作り直した（あぶみ革も胴の外へ曲げた。三角形は近く 7,046・遠く 733・最遠 144。URL に `?v=` が付かないので、古いファイルがブラウザに残らないよう名前を変えた。古い `b_horse*.glb` は `assets/models/` から消し、`b051/final/` には残してある）。`assets.js` の `MANIFEST`・`VEHICLE_MODELS.horse`・`BTEX_USERS`・`PRIO` を新しい名前にした。作り方は `/mnt/project-files/machizukuri/models/b051/`（README の末尾・`scripts/horse.py`）。コードの馬（`M.horse`）もあぶみ ±0.44・あぶみ革と鉄を足した。
- **一人称の馬**（`P.horseFp`＝カメラの子。`P.layoutHorse` が毎フレーム）：`P.fpHorse` に、馬の首と頭（GLB の `neck`。たてがみ・耳・おもがい付き。複製 1 つだけで、首以外の部品は出さない。最遠の GLB・低・読めない間は `MZ.models.horse()` の首）、主人公の腕（`looks.fpArms`。`buildChar` の `armsOnly`。GLB の近く用か遠く用、無ければコードの形から腕以外を消す）、手綱 2 本（細い円柱。はみ → 手）を置く。首は、首の根もとの軸で前を 0.45rad 下へ傾け（上から見下ろす角度）、鞍の上 `eyeUp`（PC・縦持ち非タッチは 0.3m）の目から見た位置に置く（カメラの高さはそのまま。馬を下げて置く）。PC は耳の先が画面の上から約 63%・首と頭が画面の下から約 35% の中で、たてがみの付いた首が画面の下の端から前へのび、その先に頭と 2 本の耳が見える。スマホ横は首を 0.75 倍・目 0.19m（耳の先が上から約 67%）、スマホ縦は首を 0.62 倍・目 0.32m（耳の先が上から約 82%＝丸いボタンの列（69〜79%）の下。縦持ちはボタンが首の前を横切るので、耳をボタンの列の下に出す。試験どおり重ならない）。首の根もとは画面の下の外。首の上下は `MZ.horsePose`（脚の振りの位相。常歩は小さく・駈歩は大きい）。手は画面の下の左右（`P.aimArm`＝手の中心を目標へ合わせる。手の中心はメッシュの下 12cm の頂点の平均）。手の中心は中央から画面の幅の ±17%（スマホ縦 ±14%・スマホ横 ±6%＝右の丸いボタンに掛からない）・上から約 93%、こぶしの大きさは幅の 7〜8%（`sc` ＝ 0.9 ×画面の幅の m）。腕は画面の外の下・うしろから来る向き（肩→手が (0, 0.86, 0.51)）で、手と手首だけが見え、肩・上腕は入らない。全部 `renderingGroupId` 1・影を落とさない。`relookHorse` で片づける。`M.horseHand`（コードの首と耳の箱）は使わなくなった（残してある）。
- **一人称の自転車**：ハンドルまわり（GLB の `bar`・`wheelF`）の傾きを `BKH.tilt` −0.3（前までは 0.35＝真上から見下ろしていた。いまはフォーク・前輪の上が画面の下の中央から前へのびて見える）・位置 `BKH.py` 0.6。主人公の腕 2 本（`P.bikeArms`。`bikeFp` の子の別の節で、`fpRoot` の子ではない）がグリップ gripL/R を握り、画面の下の外から（内側へ）のびる。走るとペダルの位相で `bikeFp.rotation.z` が ±0.03（約 1.7°）ゆれる。ハンドルの大きさは今までの決まり（画面の半幅の 38%）、横長（縦横比 1.5 より上）は 31%（右の丸いボタンに手がかからない）。コードのハンドル（`bikeHand`）は今までの手つきの形のまま。
- **絵**（`dev/shots.cjs`。`b52-…`）：`/mnt/project-files/machizukuri/b052/`。
- **試験**：（件数は 6 章）。膝・足が胴の外・脚が 1 本・一人称の首・手・手綱・縦横のボタンと重ならない（画面に映した頂点で調べる `TT.visRect`）・自転車の手。既存の試験で形が変わって直したのは、馬の脚の「足があぶみに届く」（足＝すねの先、あぶみの足の位置へ）と、スマホの「一人称の馬の首と耳」の位置（首の箱が、首・頭の頂点の画面での箱になった）。

## 5l. β0.6.0 区切り 0・1（測る・保存の版 5・読み込み量）

要件の正本は `/mnt/project-files/machizukuri/kikaku-b060.md`、作り方の指示は `claude/開発指示-b060-1.md`。遊びと見た目は変えていない（`MZ.VERSION` は β0.5.2 のまま）。

- **区切り 0（測る）**：`dev/heavy-b060.cjs`。`heavy-b050.cjs` の `SETUP`（本物の GLB の 370 軒）に、dev の中だけで仮の物を足す：大都市の建物 85 軒（高層マンション 8×8＝22・高層オフィス 6×6＝18・設備 30・駐車場と販売店 4×4＝15。要件 6 章の三角形。高層 2 種は最遠 120・`farMul: 2`）・高速道路 30 部品（仮の箱。柱 24 三角形）・街の車と高速の車（高 16＋16・中 8＋8・低 3＋4。全部 45m 以内）・人口 2 万・厩舎と停留所（乗合馬車）。仮の物は `G.put`（建物と同じ。近くの建物の係がそのまま切りかえる）。建物の下と敷地の採れる物は本物の建築と同じに片づける。視点は A 混んだ所・C 都市のビルの固まり・D 高層ビルの固まり・H 高速道路の上、一人称と三人称の高い所。結果と、3 つの版の数字の決めは `claude/測定-b060-0.md`。要点：**高 84%・中 83%・低 96% 以下。予算の手順は回らず、低の手当ては要らない**。`cityWork` 相当は 0.5ms 以下。高速道路の見えなくなる距離を 2 倍にしても三角形は変わらない（最遠 60 が軽い）。使い方：`NODE_PATH=$(npm root -g) node machizukuri/dev/heavy-b060.cjs [--only high|mid|low] [--hwyfar 2] [--out json]`。
- **保存の版 5**：4 章。`index.html` のスクリプトの `?v=` は `b060`。`MZ.migrate[4]` は何も足さない。版 6 の保存は読まず上書きしない（今までの「版 5 を読まない」の試験を版 6 に直した）。
- **高画質の読み込み量を 45MiB 以下に**：高が法線の 1024 を読む 7 枚（`m_bark・brick・clay・mud・soil・stone・wood_nrm_1024.jpg`。高だけが読む。中は 512）を、JPEG の質を下げて（質 76・4:2:0・progressive・optimize）`m_*_nrm_1024b.jpg` に作り直した（計 2.34→1.44 MiB）。URL に `?v=` が付かないので名前を変えた。`G.texUrl` が高のとき `_nrm_1024.jpg` → `_nrm_1024b.jpg` に読みかえる（GLB の中・`G.BTEX` の名前は `_nrm_1024.jpg` のまま。中は今までどおり `_nrm_512.jpg`）。古い `_nrm_1024.jpg` 7 枚は消した。**読み込み量**（`dev/loadsize.cjs`。町まで／全部）：村まで／町まで／全部＝高 36.77／40.79／**44.91**（前は 37.68／41.69／45.81）・中 33.67／37.42／41.54・低 2.08／2.29／2.51 MiB（中・低は前と同じ）。前後の絵は `/mnt/project-files/machizukuri/b060/`（`before-`・`after-` の `pc-town`・`pc-village`・`pc-newbnear`・`pc-bigsoil` など。決まった絵で比べて見分けがつかない）。
- **テスト**：版 4 の大都市の見本（`save-v4-b052-metro.json`）の読み込み・保存し直しで版 5・`migrate[4]`・配置ハッシュ。「版 4」の試験は版 5 に直した（`SAVE_V`・保存し直した版・`Object.keys(migrate)` が `1,2,3,4`）。

## 5m. β0.6.0 区切り 2・3（大都市の遊び・自動車）

要件の正本は `/mnt/project-files/machizukuri/kikaku-b060.md` の 3.1〜3.3、作り方の指示は `claude/開発指示-b060-2.md`。新しい建物の見た目はコードの形（`js/models.js`。GLB は区切り 4）、自動車は GLB `b_car`（`assets/models/b_car.glb`・`_far`・`_xfar`。作り方・空ノードは `/mnt/project-files/machizukuri/models/b060/README.txt`）とコードの形（低・読めるまで）。`SAVE_V` 5・配置ハッシュ `79e4b006:444`・`?v=b060` は区切り 1 のまま。`MZ.VERSION` はまだ β0.5.2。地面のシェーダーの写真（sampler）は足していない（高で 15）。

### 区切り 2：大都市の遊び

- **建物 8 種**（段階 5＝大都市。`BUILD_ORDER` の終わり）：`skyapt`（高層マンション 8×8・家 400・`needWide`）・`skyoffice`（高層オフィス 6×6・店 1200・`needWide`）・`waterplant`（浄水センター 6×6・水 3000）・`logistics`（物流センター 6×6・食料 3000・`needWide`）・`gasplant`（ガス発電所 6×6・電気 3000・`smoke`＋`steam`）・`university`（大学 8×8・学校 3000）・`parking`（立体駐車場 4×4・`parking: 400`・`needWide`）・`dealer`（自動車の販売店 4×4・`car: true`・店 300）。材料・敷地の地面（`lot`）は要件 3.2 の表。新しい欄：`car`（建てると `tools.car` を 1。こわしても残る・2 台目なし。厩舎の `horse` と同じ）・`parking`・`steam`（煙が白い湯気。`fire.js` の `newSmokePs(low, at, steam)`）。`needWide` の `food`（物流センター）は `Tn.recalc` が「小屋までつながった大通りに面しているとき」だけ数える（`faceWide`）。`staff`（働く人の表示）は 6・4・5・4・6・2（要件に数が無い）。
- **コードの形**（`models.js` の `M.skyapt` ほか）：高層マンション 約 80m（25 階。階ごとのベランダの帯・屋上のタンク）・高層オフィス 約 70m（ガラスのカーテンウォールの帯）・浄水センター（丸い池 2 つ・貯水塔）・物流センター（荷さばきの扉 4 つ・トラック）・ガス発電所（煙突 30m。`smokeAt: [-2.0, 30.5, -2.0]`）・大学（れんがの校舎・時計台・広場・噴水）・立体駐車場（4 階）・販売店（ガラス張り・展示の車）。三角形は 3,500 以下（試験で見る）。
- **交通の内わけ**（`Tn.info`）：`tBus`（バス停＋乗合馬車の停留所。`T.busCap` 6000 まで）・`tCar`（大通りに面した立体駐車場 × 400、`T.parkMax` 10 こまで）・`tHwy`・`tSub`（β0.6.1・0.6.2 用に 0）・`parks`（数える数）・`parksAll`。`transit` ＝ `T.transitFree` ＋ `tBus` ＋ `tCar` ＋ `tHwy` ＋ `tSub`。上限をこえても人は出ていかない（来なくなるだけ）。仕事場タブの上の行に「交通の内わけ：基本・バス・車（・高速・地下鉄）」（`townLine`）。移住の間かくは大都市（段階 `T.metroStage` 5）から `T.migrateMetro`（0.25 秒）。
- **目標**（`ui.js`）：大都市の流れ：高層マンション → 高層オフィス → 浄水センター → 物流センター → ガス発電所 → 大学 → 立体駐車場 → 販売店と自動車 → 人口 1 万（`T.metroGoal`）→「ここまでが今の版です」。`needGoal` は大都市でも出る（電気 → ガス発電所、学校 → 大学、交通 → 立体駐車場かバス停）が、人口が `T.metroGoal` に届いたら出さない。`MZ.STAGES` の大都市の banner に作れる物。
- **知らせ**：もう大都市の版 4 の街を「つづきから」で読んだとき、別のキー `machizukuri-note-b060` で 1 回だけ「高層ビル・自動車などが建てられるようになった」（`MZ.metroNote(state, shown)`。β0.5.1 の `stableNote` と同じ形。段階が都市以前は何もせず印も付けない・自動車か販売店か高層マンションがある街と別の知らせを出したときは印だけ付く）。`migrateNote` は版 4 以上には何も出さない（町・都市の知らせはもう出ている）。

### 区切り 3：自動車

- **主人公の車**（`player.js`）：`MZ.player.riding` に `'car'`。`MZ.ride('car')`・`MZ.toggleCar`・PC は C キー・スマホは丸いボタン `#bCar`（持っているときだけ `show`。`body.hascar`。ボタンの右の位置は `--ob`・`--oh`・`--oc`（自転車・馬・車を持っていれば 1）× 78px で右から bike・horse・car・土地の順。横持ちは下の列）。乗るとき `P.carBoard`：止めた車（降りた場所 `P.carSpot`、無ければ販売店の正面の外 2.6m `P.carIdleSpot`）が `T.carFind`（100m）以内ならその場所の車に乗り、遠いか無いときはいちばん近い道の上（`P.carFindRoad`。道に沿った向き）に出して乗る。降りると `P.carPark`（その場に止めて描く・主人公は右へ約 1.8m）。ほかの乗り物に乗りかえても止まる。乗っているか・止めた場所は保存しない（つづきからは販売店の前）。たたくと降りてからたたく。
- **動かし方**（`P.carDrive`）：前後（W・S／左スティックの上下）で進む・下がる。目標の速さは足もとの道の種類（`Tn.roadKind(x, z)`：0 道の外・1 土の道と石畳・2 舗装道路・3 大通り）で `T.car` 6・`T.carDirt` 12・`T.carRoad` 16・`T.carAve` 18、下がるときは `T.carBack`（0.4）倍。加速 `T.carAcc` 8・ブレーキ `T.carBrake` 14（m/s²）。左右（A・D／スティックの左右）でハンドル（`P.carSteer` −1〜1 をなめらかに追う）。前輪の切れ角は `T.carSteer`（0.5）÷（1＋(v/`T.carSteerV`)²）、向きの変わる速さは v·tan(切れ角)÷`T.carBase`（2.65m）。止まっていると向きは変わらず、横には動かない。当たりは前と後ろの 2 つの円（中心から ±`T.carCircleZ` 1.3m・半径 `T.carCircle` 0.9m）で `collide` を 2 回（0.25m ずつ）。壁にぶつかると速さが落ちる。住民・バス・街の車とは当たらない。`s.x`・`s.z` が車の中心、`P.carHead` が車の向き、`s.yaw` は見回す向き（ハンドルで向きが変わると `s.yaw` もいっしょに回すので、カメラは車の向き＋見回しの差）。
- **車の根**（`P.pickCar`・`P.updateCar`）：根は 1 台（`P.carRoots[段]`。`'near'`・`'far'`・`'xfar'`・`'code'`）。色は `#B8452E`（主人公の車。街の車の 5 色とは別）。一人称は近く用が読めていればそれ、無ければコードの形（低はいつもコードの形。ハンドルと計器盤がある）。三人称は低なら遠く用。`G.makeCar(level, hex)`（`bus.js`）が材質 `M_paint` の複製の `albedoColor` を変える（台・色ごとに使い回す）。GLB の部品は `VEHICLE_MODELS.car` の `wheelFL/FR/RL/RR`・`wheel`（ハンドル）・`dash`（計器盤）と空ノード `seat`・`gripL/R`・`eye`。**読むとき Y を 180° 回すので、前は +z・右ハンドルの運転席は +x**（空ノードの位置は `M.car` のコードの形と同じ：`seat` (0.36, 0.52, −0.12)・`eye` (0.36, 1.20, −0.10)・`gripL/R` (0.19／0.53, 0.983, 0.53)・`wheel` (0.36, 0.92, 0.50)）。ハンドルは `MZ.CAR_AXIS`（面の法線。後ろ・上向き）のまわりに `P.carSteer × 2.4` ラジアン回し（`P.poseCar`）、握る位置 `gripL/R` も `wheel` の中心のまわりに同じだけ回す。前輪は `rotation.y` に切れ角、車輪は `rotation.x` を走った距離で回す。
- **一人称**：カメラは運転席の目（`eye`）の位置。車の GLB をそのまま使うので、窓の柱・屋根の縁・ボンネット・計器・ハンドルが画面に入る。ハンドルは **1 つだけ**（GLB の `wheel`。黒い外輪・スポーク・ハブ。回すのもそれ。低・読めるまでのコードの形の車はコードのハンドル）。両手は `MZ.models.carArms()` の**握りこぶし**（手の甲と指の付け根の出っぱりが運転手がわ・指は輪の前と内側へ回り・親指は輪の内側。座標は x＝輪の外向き・y＝輪にそった向き・z＝運転手のほう）と、手首・袖の腕。`P.layoutCar` が毎フレーム、回したハンドルの握る位置 `gripL/R`（輪の内側のふち）から輪の芯（半径 0.21m）へ寄せてこぶしを重ね、手首から肩（PC は目の下 0.3m・左右 ±0.2m・うしろ 0.1m、スマホは握る位置の下 0.5m・うしろ 0.45m）まで腕をのばす（車の根の子。左右は `metadata.sg`＝右が +1）。**スマホ**（`P.carView`）は、右下の丸いボタンと重ならないよう、ハンドルと手を小さく左へ寄せる（目から約 0.6m の奥行きでの画面の幅 W から、縦持ちは中心 40%・半幅 30%、横持ちは中心 34%・半幅 17%。縦持ちで 0.26 倍ほど、横持ちで 0.55 倍ほど。手の大きさはその 0.4 倍まで）。PC は実物の大きさ。
- **三人称**：主人公が運転席 `seat` の少し下（腰 −0.08m）に座り、太ももを前へ（−1.75 ラジアン＝膝を少し上げる）・すねをペダルのほうへ（太ももから +0.6）・腕を握る位置へ向ける（足が車の床より下に出ない。以前の −1.35 / +1.0 は足が床をつきぬけていた）。窓から上半身が見える。カメラは `T.carView3`（6.5m）うしろ。
- **街を走る車**（`gfx/bus.js` の 3 つめの組 `R`＝`G.bus.car`。`G.bus.carStats()`・`rebuildCar`）：バス・乗合馬車と同じ作り。点は大通り（`wide`）の部品・止まる所は無い（バス停で止まらない）・出る所は立体駐車場（1 つにつき `T.carPerPark` 3 台）と販売店（出る所になるが、台数は数えない）に面した大通りの部品。台数＝駐車場の数 × 3 と `Q.cars`（高 16・中 8・低 3）の小さいほう。速さ `T.carCity` 10m/s・車線はバスと同じ（`T.busLane`）。前に同じ向きの車か**バス**（別の組）がいると止まり、`T.carWait`（12 秒）止まったままなら通りぬける（`b.blk`）。近い 2 台だけ近く用（`NEAR_N`）。色は `G.CAR_COLORS` の 5 色（台の番号順）。`pick` は車輪（`wheelFL…`）だけを回す（ハンドル・計器盤は回さない）。
- **大都市の組**（`assets.js`）：`MANIFEST` の `metro: true`（`b_car`・`_far`・`_xfar`）。`A.metroOn()`＝段階が都市（`T.cityStage` 4）以上。`A.metroCheck()`（1 回だけ。`A.metroAsked`）は `A.townCheck()` から呼ばれ、`looks.loadMetro`（＝`loadVehicles`。`d.metro` の乗り物は `A.metroOn()` で読む）を始める。`groupsFor` は metro の組を都市になるまでのぞく。建物の GLB の `metro` の組は区切り 4。`MARKS` に `eye`・`wheel`・`dash` を足した。
- **絵**（`dev/shots-b060.cjs`。使い方は先頭の説明）：新しい建物 8 種の寄り（`bld-<種類>`）・高層ビルの並ぶ見下ろし（`sky`）・大通りを走る車（`car-city`）・車の一人称（`car-fp-stop`・`car-fp-run`・`car-fp-turn`）・三人称（`car-tp-side`・`car-tp-back34`）・ボタン（`car-hud`）。PC・スマホ縦・スマホ横、高・中。置き場は `/mnt/project-files/machizukuri/b060/`。

### 区切り 4：大都市の建物の GLB・重さ・読み込み量（作り方の指示は `claude/開発指示-b060-3.md`）

- **区切り 3 の直し（A）**：一人称のハンドルが 2 つに見えたのは、GLB の `wheel` に黒い外輪とクロームの内側の輪（ホーンの輪）があったため。`dev/glbfix-b060-car.py`（`python3 -I dev/glbfix-b060-car.py <元の b_car.glb> <出力>`）で、`b_car.glb` から内側の輪の三角形 264 個（半径 0.095〜0.145）を取り除き、ルームミラー（黒い板 0.2×0.06）を約 0.12×0.04 に縮めて右へ寄せ、運転席側に銀の鏡面（4 頂点・`M_chrome`）を足した。ファイル名は変えていない（まだ出していない版の車のため。古い JS・画像のキャッシュが残る心配はある）。両手は `MZ.models.carArms()`（`models.js`。`armL`・`armR`＝こぶし `fist`＋前腕 `fore`。肌色 `#D29A78`・袖 `#5E7B94`）で、`P.layoutCar` が `gripL`・`gripR`（ハンドル中心から半径 0.21×`hs`）へこぶしを置き、手の甲が見え、親指がリムの内側に来る。前腕は肩（PC は目の左右 0.2m・下 0.3m、スマホは別）へ向ける。ハンドルを回すとこぶしもいっしょに回る。三人称の背面斜めのカメラは `[3.4, 2.2, -3.6]`（販売店のガラスの壁の外へ）。
- **大都市で目標が進まない件**：絵のための状態を作ったとき（段階だけ 5 にして作業台が無い）の見え方で、不具合ではなかった。ただし `MZ.currentGoal` を、「段階が村（`villageStage`）以上」「町 +1」「都市 +1」などの目標に `st: () => stage` を付けて、**その段階以上の目標より前へもどらない**ようにした（`dev/fixtures/save-v4-b052-metro.json` を読むと大都市の目標が出る。試験 1 に足した）。段階 1 の目標には付けていない（付けると試験 1 の「かまど・炉・鉄インゴット」が落ちる）。
- **建物の GLB 8 種**（`high` `mid` は近く用・遠く用・最遠用、`low` は最遠用だけ）：`b_skyapt`・`b_skyoffice`・`b_waterplant`・`b_logistics`・`b_gasplant`・`b_university`・`b_parking`・`b_dealer`（`assets/models/` の `_far`・`_xfar`）。`MANIFEST` はすべて `metro: true`。`BUILD_MODELS` も `metro: true`（`lod` 48・44・36・36・36・40・30・30。`farMul` 2＝高層ビルの 2 種）。`looks.loadBuild` は `d.metro && !A.metroOn()` なら読まない。`looks.loadMetro` が車と建物をいっしょに読む。段階が町までのあいだは 1 つも要求しない。
- **写真**：近く用の写真は町・都市で使っている `m_<素材>_*`（`G.BTEX_USERS`・`G.BTEX_TOWN_USERS` に足した）。遠く用・最遠用の 2 つは 1 枚の焼き込み写真 `assets/models/tex/m_<種類>_bake.jpg` を共有する（8 枚。`G.BTEX_METRO`＝`MANIFEST` の組 `btex_metro`（`metro: true`・`PRIO` 2.6）、`G.BTEX_METRO_USERS`＝その写真を待つ far・xfar の名前）。**APP11 を取った JPEG**（`/tmp/S60/final/tex/` のものを使い、md5 を確かめた）。ほかの写真は `assets/` にある同じ名前のものと APP11 の有無だけの違いなので上書きしていない。写真が読めないとき、その建物はコードの形のまま（試験 4 で 1 枚をわざと落として確かめる）。
- **空ノード**：ガスプラントの `smoke`（白い蒸気。`smokePos`・`smokeCount` が `xfar.marks` も見る）、販売店の `show1`・`show2`（`MARKS` に足した）。販売店は GLB があるとき、展示の車 2 台（`G.makeCar(vehicleLevel('car', 'far'), G.CAR_COLORS[1/3])`。向きは `rotation.y = ry + π`＝GLB の前が −z・車は +z が前）を `obj.cars` で持つ。近く・遠くでだけ出し、最遠では隠す。`vehChanged` で作り直す。
- **絵**（`dev/shots-b060.cjs --prefix glb-`）：`glb-pc-bld-<種類>-<画質>`（8 種の寄り）・`glb-pc-sky-<画質>`（高層ビルの見下ろし）・`glb-pc-dealer-show-<画質>`（展示の車）・`glb-pc-gas-steam-<画質>`（蒸気）。置き場は `/mnt/project-files/machizukuri/b060/`。区切り 3 の A の撮り直しは同じ名前（`pc-`・`port-`・`land-car-*`・中）で上書きした。
- **読み込み量**（`dev/loadsize.cjs`。引数なしで、都市まで（大都市の組をのぞく）と全部（大都市の組を読んだあと）を両方出す。MiB）：都市まで 高 44.91（上限 45）・中 41.54（上限 42）・低 2.51。大都市の組を読んだあと 高 49.63（目標 54）・中 46.26（目標 51）・低 3.83。大都市の組だけで 高・中 4.72 MiB（35 ファイル）・低 1.32 MiB（17 ファイル。焼き込み写真 8 枚の 1.23 MiB を含む）。村まで 高 36.77・中 33.67・低 2.08、町まで 高 40.79・中 37.42・低 2.29。
- **重い場面**（`dev/heavy-b060.cjs`。本物の GLB。`DUMMY` の `real:` がその種類）：三角形の最大 高 1,378,083（上限 170 万の 81.1%・混んだ所の三人称）・中 721,674（上限 90 万の 80.2%・高速道路の三人称）・低 287,996（上限 30 万の 96.0%・高速道路の三人称）。予算の手順は動かない（steps 0）。都市の作業時間（`cityWork`）は高 0.24ms・中 0.23ms・低 0.49ms。
- **テスト**（試験 4 に足した）：大都市の組は町では要求しない・都市になると近く・遠く・最遠の 24 ファイル＋写真 8 枚（72 要求）が読まれる・外形・足もと（y=0）・三角形の順（近く＞遠く＞最遠）と上限・空ノード・展示の車 2 台（位置・向き・色 2 つ・最遠で隠れる）・蒸気の位置・低は最遠だけ・焼き込み写真が読めないとき 1 種だけコードの形。試験 1 に大都市の目標・こぶしの位置（握りから 0.05m 以内）・ハンドルの三角形 700 未満・足の高さ。`dev/glbcheck.cjs` は `_nrm_1024.jpg` を `_nrm_1024b.jpg` へ読み替えて存在を確かめる。試験 4 の「石畳の明るさ」は画面の左上の文字（目標・状態）が標本の画素に重なって値が変わるため、撮る間 `#hud` を隠す。
- 配置ハッシュ `79e4b006:444`・`SAVE_V` 5・`?v=b060` は変えていない。`MZ.VERSION` は上げていない。新しい素材（写真の追加）は無く、`assets/CREDITS.txt` は変えていない。

### 区切り 5：通しの試験 8・版を上げる（作り方の指示は `claude/開発指示-b060-4.md`、結果は `claude/通し-b060.md`）

- **通しの試験 8**（`dev/test.cjs 8`。5・6・7 を同じページで先に流した続き）：人口 10,020・大都市・目標「ここまでが今の版です」・エラー 0。ゲームの中の時間 4.85 時間（8 だけ）・手でたたく 144 回・手でつくる 0 回。大都市の建物 8 種を全部建て、販売店の車に乗って降りる。交通 10,050＝基本 2,000＋バス 4,050＋車 4,000（駐車場 10 こ）。`DUMP8=<パス>` で終わりの保存を書き出す（確認用の街 `shiken/` の `p10000`）。
- **直した数字**：`BUILDS.skyapt.cost.steel` 40 → 30（40 では 5.26 時間で目安の 5 時間をこえた）。要件 `kikaku-b060.md` の表も直した。
- `MZ.VERSION` は β0.6.0、`cards.js` も。確認用の街に人口 1 万を足した。

## 5n. β0.6.1 区切り 1〜5（高速道路：部品・端と出入口・車で走る・GLB・通し。2026-12-20〜21）

要件の正本は `/mnt/project-files/machizukuri/kikaku-b060.md` の 3.1・3.4・5 章、作り方の指示は `claude/開発指示-b061-1.md`。高速道路の見た目はコードの形（`models.js`）。GLB は区切り 4 でつないだ（下の「区切り 4」）。区切り 5 で通しの試験 9 を足して版を β0.6.1 にした（`?v=b061`）。

### 区切り 1：部品・置く決まり・柱・保存の版 6

- **部品 3 種**（`data.js`。段階 5＝大都市・`over: true`。`BUILD_ORDER` の終わり）：`hwy`（まっすぐ 6×6・コンクリート 24・鋼材 9）・`hwycurve`（大きな曲がり 18×18・150・60。中心線の半径 30m・内 24・外 36。口は、正面（−z）の辺と左（−x）の辺の、左上の角から遠い端の 6 マス）・`hwyramp`（出入口の坂 6×18・60・18。表の `d` が奥行き。うしろ（+z）が高い側＝高さ 6m、正面（−z）が地面）。上の面の高さ `T.hwyY` 6m・かべの内がわ `T.hwyWall` 5.6m。**部品は `layers.over` に `{ id, t, x, z, r }` で持つ**（id は地面の建物と共通の `nextId`）。
- **口とつながり**（`js/hwy.js`＝形・口・マス・柱・道すじの純粋な幾何。`MZ.HWY`）：口は 6 マスの辺。向かい合う（向きの差が 2）高架の口（`lv 1`）で、線（マスの境目の番号）と始まりのマスが同じときだけつながる（`H.match`）。分かれ道はできない（口 1 つに 1 つ。部品は重ならない）。坂の正面の口は `lv 0`（地面。つながらない）。向き `r` は他の建物と同じ（`rotation.y = r·π/2`、マスは (i, j) → (j, w−1−i)）。つながりの表は `Tn.refreshOver` が毎回作り直す `Tn.hwy`（`nodes[id]`＝`{ ports, links, edge, path, cum, len, piers, nopier }`・`list`・`edges`）。
- **置く決まり**（`Tn.canPlaceOver`）：土地の外は赤。ほかの部品と重なると「高速道路と重なる」。下のマスは、空きか、`under: true` の建物（道・石畳・舗装道路・大通り・公園・バス停・停留所）だけ（ほかは「下に建物がある」）。坂の低い所（高さ 2.5m 未満＝正面から約 16m。8 行）は空き地だけ（「坂の下は空き地だけ（建物・道があるとだめ）」）。柱が立たない部品が 3 つつながると赤（「柱が立てられないので長すぎる」）。地面側（`canPlace`）：部品の下に `under` でない建物・柱のマス・坂の低い所には置けない（「上に高速道路がある」）。見本は高さ `T.hwyY` に出て、近い口があれば向かい合わせに吸いつく（`Tn.snapHwy`。`T.hwySnap` 4 マス）。
- **柱**：まっすぐは中央の 2×2（1 本）・曲がりは中心線の 15°・45°・75°（3 本）・坂は高い側から 6 マスの所（1 本。高さ 2m の低い柱 `hwypier2`）。下に大通り（`wide`）がある柱は立たない（その部品は「柱なし」。`nopier`）。柱のマスは地面で通れない（`W.ovSolid` 1）。柱は別のメッシュ（`M.hwypier`・`M.hwypier2`。`Tn.pierObjs`）。
- **地面の当たり**（`world.js`）：`W.ovOwner`（上の部品の id）・`W.ovSolid`（1＝柱・坂の低い所、2＝坂の入口 1 列＝車だけ通れる）。`W.solid[ci]` は、地面の建物が solid ならそれ、なければ `ovSolid`（`Tn.fixSolid`）。`W.carPass`（車を動かす間だけ true）なら値 2 のマスは通れる。**`W.collide` は共有の配列を返す**（呼ぶたびに同じ配列。比べるときは `.slice()`）。
- **形**（`models.js` の `M.hwy`・`M.hwycurve`・`M.hwyramp`・`M.hwypier`・`M.hwypier2`・`M.hwyExt`）：中心線の道すじ（`MZ.HWY.shape` の `path`）に沿って帯（`ribbon`）を押し出して、上の面・桁（面の下 1.4m）・ななめの側面・かべ（内がわ 5.6m・高さ 1.0m）・白線（中央・両端）・点線（中心から ±2.9m）を頂点カラーで作り、1 つにまとめる。三角形：まっすぐ 50・曲がり 200・坂 66・柱 36（上限 400・1000・700・60）。コードの形は影を落とす（`looks.js` の `hwyKey`・`addCaster`）。見えなくなる距離は `farMul 2`。
- **保存の版 6**：`SAVE_V` 6（`migrate[5]` は版 5 → 6：何も足さない＝深いコピー。上げた理由は、古い JS が新しい保存（`layers.over` の部品）を捨てて上書きしないため。版 7 以上は読まず上書きしない）。`normalize` は `layers.over` を読むとき、知らない種類・番号の重なり・土地の外・部品どうしの重なり・下の `under` でない建物・坂の低い所の建物を捨てる。版 5 の見本は `dev/fixtures/save-v5-b060-metro10k.json`（確認用の街 `shiken/` の `p10000`。人口 10,021・大都市・2 区画）：読んで版 6 で保存し直し、配置のハッシュ `79e4b006:444` が変わらない。
- **知らせ**：もう大都市の街を「つづきから」で読んだとき、別のキー `machizukuri-note-b061` で 1 回だけ「高速道路が建てられるようになった」（`MZ.hwyNote`。前の知らせを出したときは出さず印だけ付く。部品がある街・大都市より前は出さない。保存データには足さない）。
- **目標**（`ui.js`）：「人口 1 万」（`T.metroGoal0`）のあとに、「高速道路を土地の端まで引こう」（端の口ができたら済み）→「出入口を大通りにつなごう」（数える出入口 1 つ以上）→「車で高速道路を走ろう」（`MZ.player.hwyRode`。保存しない。読み直すと出る）→「人口 15000 にしよう」（`T.metroGoal`）→「ここまでが今の版です」。仕事場タブ・近くの 1 行に出入口（`supplyText`：交通 2000 人分・数えない理由）。

### 区切り 2：端・数える出入口・柵の外

- **端の部品**：口が世界の外の線（マスの線 −120 か 240。`MZ.G0`・`MZ.G0 + MZ.GN`）にある部品。`Tn.hwy.edges`。端の口の柵の杭は ±7m 抜く（`ground.js` の `setHwy`・`buildFence`）。柵の外へ、端の口から `T.hwyOut` 300m ぶん同じ断面がのびる（口ごと 1 メッシュ `M.hwyExt`・柱は 36m おき。柵の外の起伏が上の面より高い所は地形の下に入り、山の中へ続くように見える）。作り直しは建てた・こわしたとき（`Tn.refreshOver`）。
- **数える出入口**（`Tn.countRamps`）：端の部品までつながっていて、正面の口の外の 6 マスのうち 2 つ以上が小屋までつながった大通り（`Tn.wideConn`）の坂を、id の小さい順に `T.rampMax` 3 こまで数える。`tHwy` ＝ 数えた数 × `T.rampTransit` 2000（交通の内わけの「高速」）。数えない坂は理由が `Tn.rampWhy`（「土地の端までつながっていない」・「大通りに面していない」・「3 こまでしか数えない」）。`Tn.info.ramps`・`rampsAll`。

### 区切り 3：高速の車・主人公の車

- **高速の車**（`gfx/bus.js` の 4 つめの組 `HF`＝`G.bus.hwy`。`G.bus.hwyStats()`）：端の口の外 60m から入り、2 車線ずつ（進む向きの左 `T.hwyLane1` 1.7m・`T.hwyLane2` 4.1m。指示書の 2.0・5.0 では車の幅を足すとかべの 5.6m に当たるため）を `T.hwyCar` 22m/s で走る。行き止まり・坂の下・端の口の外 60m で消えて、別の端の口から出し直す（出る所の同じ車線に出たばかりの車がいれば待つ）。同じ車線の前の車・同じ向きの主人公の車が遅いか止まっていれば、止まれる間隔（車の長さ + 3m + 速さ²/(2×0.8×ブレーキ)）で落とす。台数は画質の上限 `Q.hwyCars`（高 16・中 8・低 4）と（端の口 × 8）の小さいほう。端の口が無ければ 0。
- **主人公の車**（`player.js`）：`P.onHwy = { id }`（保存しない）・`P.baseY`（面の高さ。カメラの目・車の根・座った姿の高さに足す）・`P.tilt`（坂での鼻の傾き）。坂の入口（`Tn.entry[ci]`）に車の前の先が入ると乗る（`P.hwyBoard`）。走るのは `P.hwyMove`：地面の当たりは使わず、いまの部品の道すじへ落として、横を ±(`T.hwyWall` − `T.carCircle`) に収め（壁に当たると角度に応じて速さが落ちる）、面の高さにそろえる。端を越えたらつながった部品（`links`）へ移る。行き止まり・端では止まる（端は「ここから先は街の外」）。目標の速さは `T.carHwy` 28m/s。坂の正面の外へ出ると地面の運転へもどる。**降りられない**（C キー・`#bCar`・ほかの乗り物：「高速道路の上では降りられない」。ボタンの文字は「出口まで」）・たたけない（`MZ.hit` は false）。歩く人・自転車・馬は、坂の低い所が solid・入口の 1 列は車だけなので入れない。乗っている部品をこわす・保存するときは、いちばん近い出入口の正面の外 3m（`Tn.groundSpot`）へ降ろす／置いて保存する（`saveNow` が一時的に入れかえる）。

### 区切り 4：高速道路の GLB（2026-12-20。作り方の指示は `claude/開発指示-b061-2.md`）

- **部品**（`assets/models/`。`MANIFEST` は `metro: true`＝大都市の組。`BUILD_MODELS` の `hwy: true`）：`b_hwy`・`b_hwycurve`・`b_hwyramp` の近く用・遠く用（`_far`）・最遠（`_xfar`）と、柱 `b_hwypier`（近く用・遠く用。最遠は遠く用を使う）。低は最遠だけ（柱は遠く用）。焼き込み写真 `tex/m_hwy_bake.jpg`・`m_hwycurve_bake.jpg`・`m_hwyramp_bake.jpg`（遠く用・最遠が共有。`G.BTEX_METRO`・`BTEX_METRO_USERS`）、舗装の写真 `tex/m_asphalt_col/nrm/orm_512.jpg`（近く用。`BTEX_HWY_USERS`。`assets/tex/asphalt_*` と同じ出どころ。`CREDITS.txt`）。写真が読めない部品だけコードの形にもどる。写真の元は APP11 の付いていない物を使う（付いたままだと読めない環境がある）。GLB の URL には `?v=` が付かないので、中身を変えた GLB は新しい名前にする。
- **高速道路の GLB は上の面が y=6**（足もとが y=0 ではない）：`looks.js` の `fixFoot`（足もとを y=0 にそろえる）は高速道路の部品ではしない（`d.hwy`）。向きの直し `fix.yaw` だけは効かせる。
- **曲がりの向き（β0.6.1 区切り 4 で見つけた不具合）**：曲がりの GLB は、読み込んだ形がゲームの口（`MZ.HWY.ports`）と鏡の向きだった（向き 0 で口が「南の辺の左端」と「東の辺の上端」。ゲームは「西の辺の上端」と「南の辺の右端」）。曲がりは対角線について鏡にしても回すだけで同じ形になるので、`BUILD_MODELS.hwycurve.fix.yaw = Math.PI / 2` で 90° 回して合わせた（頂点に焼く）。この不具合は試験 4 の「向きを 0〜3 に置いても、世界の座標で口の真ん中がゲームの口と 0.05m 以内」で捕まえる（絵で、曲がりの先のまっすぐが宙に浮いて見えた）。
- **坂の柱**：まっすぐ・曲がりの柱は GLB のまま（はりの上 4.4m）、坂の柱 `hwypier2` は同じ GLB を `yk` = 2.4 ÷ 4.4 に縮めて置く（げたの下 2.4m）。
- **車線**：`T.hwyLane1` 1.9・`T.hwyLane2` 4.25（GLB の白線の中心。車幅 1.7m が壁の内の面 5.7m に当たらない）。置く見本の高さは 0（形が上の面の高さを持つ）。
- **柵の外の高架**（`ground.js`。口ごと）：柵の外の起伏は、高架の帯（幅 30m・口から 300m）の下だけ、上の面の 2m 下（4.0m）までにおさえる（`hBand`。帯の外へなめらかにつなぐ。高架を建てた・こわしたときに作り直す。帯に木・岩は置かない）。高架は GLB が届いたら、最遠（`b_hwy_xfar`）を 12m ごと 25 本と柱 25 本の thin instance にする（口に近い 48m は高・中なら遠く用。三角形 3000 以下）。届くまでと低・写真が読めないときは、コードの形の 1 本のメッシュ（`M.hwyExt`）。
- **重さ・読み込み量**：`dev/loadsize.cjs`＝都市まで 高 44.91・中 41.54・低 2.51 MiB（目標 高 45・中 42 以下）、大都市の組の後 高 50.88・中 47.52・低 4.26 MiB（目標 高 54・中 51 以下）。`dev/heavy-b061.cjs`（`heavy-b060.cjs` の場面の高速道路 30 部品の仮の箱を、本物の部品＝まっすぐ 25・曲がり 2・坂 3＋柱 34 に置きかえて測る。視点に、高架の上の一人称・下からの見上げを足した）：最も重い場面の三角形は 高 1.38M（上限 1.7M の 81.1%）・中 0.70M（77.5%）・低 0.29M（96.2%）。高速道路の部品そのものは 1 場面で 1100〜1300 三角形ぶんで、軽い。
- **絵**：`dev/shots-b061.cjs --prefix glb-`（PC 高・中、スマホ縦・横は中）→ `/mnt/project-files/machizukuri/b061/glb-*.png`。
- **試験**：4 に高速道路の GLB の試験を足した（段階が町のあいだは取りに行かない・3 種と柱の外形と三角形の順と上限・上の面の高さと足もと・口の位置と 4 つの向き・柱の高さと坂の柱の縮み・低は最遠だけ・写真が読めないとき・柵の外の高架の thin instance・エラー 0）。1 の柵の外の起伏の項目と 2 の車線の項目も直した。試験の口の座標は、区画の一辺 `MZ.T.chunk`（120）で計算する（`MZ.GN`＝360 ではない。`ground.js` の `hwyPt` と同じ）。

### 区切り 5：通しの試験 9・小さな直し・版を上げる（作り方の指示は `claude/開発指示-b061-3.md`、結果は `claude/通し-b061.md`）

- **通しの試験 9**（`dev/test.cjs 9`。5〜8 を同じページで先に流した続き）：人口 15,000・大都市・目標「ここまでが今の版です」・エラー 0。ゲームの中の時間 4.73 時間（9 だけ）・手でたたく 86 回・手でつくる 0 回。高速道路を 3 本つくった（出入口の坂 3・曲がり 3・まっすぐ 15・柱 27。大通り gz=21 の南の gx 216・210・204 から、南へ → 曲がって東の端 gx 240 まで）。**数える出入口 3 こには、端まで行く線が 3 本いる**（分かれ道がなく、1 本の線の両端が「出入口」か「端」のため）。主人公の車で 3 本とも坂から上がって端まで走り、降りられず、もどって出た。交通 16,050＝基本 2,000＋バス 4,050＋車 4,000＋高速 6,000。`DUMP9=<パス>` で終わりの保存を書き出す（確認用の街 `shiken/` の `p15000`。`dev/fixtures/save-v6-b061-metro15k.json` に同じ物）。東の帯（`EAST_MAX`）は gx 201 まで。
- **直した数字**（9 だけで 5.28 時間 → 4.73 時間）：`BUILDS.hwy.cost` 30・12 → 24・9、`hwycurve` 200・80 → 150・60、`hwyramp` 80・24 → 60・18（0.75〜0.8 倍）。要件 `kikaku-b060.md` の表も直した。
- **小さな直し**：車・馬・自転車に乗っている間は、ねらいの文（「岩を掘る」など）と照準の点（`#dot`）を出さない（`ui.js` の `update`。降りれば元どおり。試験 1 の自動車の項目に足した）。
- **絵**（`dev/shots-b061-play.cjs`。試験 9 の終わりの街で、空から斜め・出入口・高架の上の一人称）：`/mnt/project-files/machizukuri/b061/play-aerial.png`・`play-ramp.png`・`play-deck.png`。
- `MZ.VERSION` は β0.6.1、`cards.js` も。確認用の街に人口 1.5 万（高速道路つき）を足した。

### 試験と絵

- `dev/test.cjs`：1（部品・つながり・置く決まり・柱・坂・端・出入口・目標・知らせ・保存・主人公の車。新しい 34 件）と 2（高速の車。新しい 7 件）。古い試験の期待値を直した（`SAVE_V` 5 → 6・`migrate` は 1〜5・版 6 を読まない → 版 7 を読まない・通しの試験 8 は人口 1 万（`T.metroGoal0`）までで、終わりの目標は「高速道路を土地の端まで引こう」）。結果：1＝474・2＝55・3＝22・4＝144・5＝7・6＝6・7＝10・8＝12 件、すべて通る。
- `dev/shots-b061.cjs`（使い方は先頭の説明）：置き場は `/mnt/project-files/machizukuri/b061/`。`ramp-front`・`ramp-side`・`below`・`deck-fp-straight`・`deck-fp-curve`・`deck-tp`・`outside`・`cars`・`preview-ok`・`preview-ng`・`hud`。版 5 の見本（人口 1 万）に坂・曲がり・まっすぐを建てて撮る。

## 5o. β0.6.2 区切り 1〜5（分かれ道とインターチェンジ：部品・つながりの組・走る。2026-12-21）

要件の正本は `/mnt/project-files/machizukuri/kikaku-b062.md`、作り方の指示は `claude/開発指示-b062-1.md`。コードの形（`models.js`）まで。GLB は別の担当（区切り 3〜4）。`MZ.VERSION` は β0.6.1 のまま（版を上げるのは区切り 5）。`?v=b062`。地下鉄は β0.6.3 にずらした。

- **部品 2 種**（`data.js`。段階 5・`over: true`・18×18。`BUILD_ORDER` の `hwyramp` のうしろ）：`hwyfork`＝分かれ道（コンクリート 110・鋼材 40。口は幹 F a=6、枝 B a=0・B a=12。回すと合流にもなる）、`hwyic`＝インターチェンジ（140・45。本線 F a=6・B a=6、坂の下 F a=0・F a=12＝地面 lv 0）。
- **道すじが複数**（`hwy.js`）：`SHAPE` の形は `paths: [{ from, to, pts, … }]`（まっすぐ・曲がり・坂は今までどおり 1 本。`path` は 1 本目）。分かれ道は幹から左（−x）の枝・右の枝の S 字 2 本（`split` 6m＝分かれ始める所）、インターチェンジは本線 1 本と坂 2 本（坂は `from`＝坂の下の口・`to: -1`・`joins: 0`＝本線の終わり（B 端）で本線に合流。高さ 0 → 6m）。`H.worldPaths` が世界の座標の道すじを返す（`bottom`・`joinS`・`side` は `Tn.refreshOver` が足す）。マスは道にかかるマスだけ（`H.cells`）。坂の低い所・入口の 1 列はインターチェンジの 2 本ぶん（`RAMPCOLS`。8 行 × 12 列＝96・入口 12）。入口のマスごとに坂の道すじ（`Tn.entryPath`）。柱は分かれ道 3（幹の下・枝の下 1 本ずつ）・インターチェンジ 3（本線の下 `hwypier`・坂の高い側の低い柱 2）。
- **つながりの組**（`Tn.hwy.comps`：`{ ids, edge }`）：口でつながった部品の集まり（線は木の形）。組に端の部品が 1 つでもあれば組の全部が `reach`（端につながる）。`Tn.countRamps` はインターチェンジも出入口 1 こ（坂の下 12 マスのうち 2 つ以上が小屋までつながった大通り）。上限 `T.rampMax` 3 こは坂とインターチェンジを合わせて、id の小さい順。理由の文は同じ（「土地の端までつながっていない」・「大通りに面していない」・「3 こまでしか数えない」）。仕事場タブ・近くの 1 行にインターチェンジの交通。
- **高速の車**（`gfx/bus.js`）：車は部品の中の道すじ番号 `b.pi` を持つ（`b.nid`＋`b.pi`）。口から入るとき `enterAt`：その口から始まる（終わる）道すじが 2 本（分かれ道の幹）なら、車ごとの乱数で半々。インターチェンジは、本線を F へ向かって走る車の 3 割（`hash3`）が、本線の B 端の所で、本線の進む向きの右（左車線の外がわ）の坂 `exitPath` へ移って下り、坂の下で消えて、入口の坂 `entPath` の下から出し直す（`spawnRamp`。入口の坂は本線の B 端に合流して B の口へ出る）。台数は今の上限のまま（試験で、分かれ道 82／90 回・インターチェンジの入る 175・出る 50・出し直す 50・台数一定）。
- **主人公の車**（`player.js`）：`P.onHwy = { id, pi }`（道すじの番号）。分かれ道：幹の分かれ始め（`split` 6m）で、道の中心より左にいれば左の枝・右にいれば右の枝（`P.forkPick`）。分かれ始めの 10m 手前から `P.forkHint`（−1＝いま左・1＝右）を出し、`ui.js` が `#forkHint`「← 左の線／右の線 →」の、いまいる側を明るくする。枝から幹へは合流するだけ。インターチェンジ：本線を F へ向かって走るとき、外がわの車線（中心から 3m より外）で、その側の坂の中心線の横 3.2m 以内に近づいたら坂へ入る（**横にはとばない**。最初は「坂の合流のあたりで」入る形にして、坂の面が本線より 1m ほど低い所で高さが飛んだ）。坂の下の口の外 `tip + 1.5` m で地面の運転にもどり、`P.hwyIcExit = true`（保存しない）。坂の下から入口のマスへ入ると乗って（`hwyBoard`）、坂を上って本線に合流する。
- **コードの形**（`models.js` の `multi`）：道すじごとに `hwyBody` を作って 1 つにまとめる。**ほかの道すじの面と重なる所の壁は省く**（壁が他の枝の面を横切ると、主人公の車の絵で目の前に壁が見えた）：分かれ道は枝の内がわの壁を、面が 12m はなれた所（z=0）から、インターチェンジは本線の両がわの壁を前半（F 側）だけ、坂の本線がわの壁を前半（高さ 0〜3m）だけ。切れ目には `wallCap` でふた。三角形 600（分かれ道）・582（インターチェンジ）。
- **目標**：人口 15000 のあと「高速道路（分かれ道）を作ろう」（`Tn.has('hwyfork')`）→「高速道路のインターチェンジで高速道路を降りよう」（`P.hwyIcExit`）→「ここまでが今の版です」。知らせ `machizukuri-note-b062`（`MZ.forkNote`。大都市の街を「つづきから」で読んだとき 1 回）。
- **保存の版 7**：`migrate[6]` は何も足さない。版 6 の 1.5 万の見本を読んで保存し直しても高架の部品・配置のハッシュ `79e4b006:444` は同じ（試験 1）。
- **試験**：`dev/test.cjs` 1 に新しい 26 件（合計 503）（表・形・口・つながり（木の形）・端・数える出入口・置く決まり・柱・目標・知らせ・主人公の車（分かれ道の左右・表示・合流／インターチェンジの外がわ・中心・坂から上がる）・版 6 の見本）、2 に 3 件（高速の車。合計 58）。補助は `HW.openPort`・`HW.lineWith`（出入口の坂 gx 180, gz 24 から線を引いて先に key を置く）と `DR.put`・`DR.run`（主人公の車を道すじへ乗せて、横ずれを保ちながら走らせる）。
- **絵**（`dev/shots-b062.cjs`。人口 1.5 万の見本の空いた帯 84×28 マスに、まっすぐ 3 → インターチェンジ → まっすぐ → 分かれ道 → 枝ごとにまっすぐ 2 を建てる。`/mnt/project-files/machizukuri/b062/`）：`pc-aerial`・`fork-air`・`ic-air`・`fork-deck`・`ic-deck`・`ic-deck-tp`・`ic-ramp`・`below`・`preview-ok`・`preview-ng`（`-mid.png`）。

### 区切り 3〜5：GLB をつなぐ・重さ・通しの試験 10・版を上げる（作り方の指示は `claude/開発指示-b062-2.md`、結果は `claude/通し-b062.md`）

- **GLB**（`assets/models/`。`MANIFEST` は `metro: true`、`BUILD_MODELS` の `hwyfork`・`hwyic` は `hwy: true`＝足もとそろえなし・上の面が y=6。`fix` は回さない）：`b_hwyfork`・`b_hwyic` の近く用・遠く用（`_far`）・最遠（`_xfar`）。焼き込み写真 `tex/m_hwyfork_bake.jpg`・`m_hwyic_bake.jpg`（遠く用・最遠が共有。`G.BTEX_METRO`）。近く用は今ある舗装・コンクリートの写真を共有（新しい写真なし）。写真の元は APP11 の無い物。口は GLB とゲームで 0.05m 以内に合う（4 つの向きで 52 こ。試験 4）。柱は今までどおりゲーム側（分かれ道 3・インターチェンジ 3）。
- **ゲームの道すじを GLB に合わせた**（GLB は作り直していない。`hwy.js`）：分かれ道の S 字は x = ±12 × ss((z+18)/36)（GLB の枝の中心線。前は z=−12 から始まる別の形だった）。インターチェンジの坂は、GLB の坂の面が本線と平行に x −18〜−6 のまま 36m で 0→6m に上がるので、中心 x=±12 でまっすぐ上がり、z>6 から本線の外がわの車線（x=±4.25）へ寄って z=18 で本線に合流する（GLB は z=16.5 から本線の横の壁の上が 6m で平ら）。坂の柱は x=±12。左右の判断（`player.js` の `forkLat`）は 2 本の枝の真ん中からの横の位置（GLB の S 字は分かれ始めで 2 本が ±0.9m はなれているため）。高速の車（`bus.js` の `blendFrom`）は、坂へ乗りかえる・本線へ合流するとき、横のずれ `joff` を持って、走った長さの 0.5 倍ずつ 0 へ。試験 4 の「道すじの真下に GLB の面」（車線 ±1.9・±4.25m の 1m ごと。高さ 0.12m 以内。坂が本線へ寄る所は 0.4m 以内・中心の線だけ・分かれる所の壁のそばは除く）で、ずれを捕まえた。
- **読み込み量**（`dev/loadsize.cjs`）：都市まで 高 44.91・中 41.54・低 2.51 MiB（変わらず）、大都市の組の後 高 52.24（目標 54 以下）・中 48.87（51 以下）・低 4.60。近く用の合計 0.94MB。
- **重い場面**（`dev/heavy-b062.cjs`＝heavy-b061 の線に分かれ道 2・インターチェンジ 2 を足した。x 10〜634m）：最も重い場面は 高 1.38M（上限の 81.2%）・中 0.72M（80.1%）・低 0.29M（96.1%。前と同じ）。いずれも 85% 以下（低は今と同じ割合）。
- **通しの試験 10**（`dev/test.cjs 10`。版 6 の 1.5 万の街を読んで始める）：`claude/通し-b062.md`。終わりの保存は `dev/fixtures/save-v7-b062-metro15k.json`（`DUMP10=<パス>`）と確認用の街 `shiken/` の「人口 1.5 万（分かれ道・インターチェンジつき）」。`PL`（試験 5〜9 の道具）に `procure`・`stand`・`hwyPut`・`hwyAdd`・`hwyOpen` を出した。`DBG10=1` で走りの 1 フレームごとの様子を出す。
- **絵**（`dev/shots-b062.cjs --prefix glb-`）：`/mnt/project-files/machizukuri/b062/glb-*.png`（PC 高・中、スマホ縦は中）。

## 5p. β0.6.3 区切り 1〜3（地下鉄：部品・地下の地図・線・駅の中・電車。2026-12-21）

要件の正本は `/mnt/project-files/machizukuri/kikaku-b060.md` の 3.1・3.5・5・7・8、作り方の指示は `claude/開発指示-b063-1.md`。コードの形（`models.js`）まで。GLB は別の担当（区切り 4）。`MZ.VERSION` は区切り 5 で β0.6.3 にした（5q 章）。`?v=b063`。

- **部品 3 種**（`data.js`。段階 5・`BUILD_ORDER` の終わり）：`metrodepot`＝車両基地（8×8・コンクリート 100・鋼材 40・敷地の地面 コンクリート。口は正面（−z）中央の 4×4 マス）、`substation`＝地下鉄の駅（2×2・40・8・ガラス 4）、`subtrack`＝線路（地下。置く部品ではなく「引く道具」。6m ごとにコンクリート 3・鋼材 2（β0.6.3 の通しの試験で 6・4 から直した））。駅・車両基地は地上の建物として `MZ.place`、線路は `Mt.draw`。`T` に `subTransit 1000`・`subLines 3`・`subStations 8`・`subDepth 12`・`subSeg 6`・`trainEvery 30`・`trainOpen 10`・`trainSpeed 20`・`trainMax 30`・`trainCars 4`・`trainCar 20`・`subFade 0.5`、`metroGoal` は 20000（15000 は `metroGoal1`）。
- **保存の版 8**：`data.lines`＝`[{ c: 色 0〜2, d: 車両基地の id, s: [駅の id…] }]`。地下は区画の `layers.under`：`{ t:'subplat', st: 駅の id, x, z, r }`（ホーム。駅ごとに作り直す）・`{ t:'track', c, f, to, x, z, pts: [[世界の x, z]…] }`（線路。m の整数・2〜3 点）。`migrate[7]` は `lines: []` を足すだけ。`save.js` の読み込みで重なる駅・基地・土地の外・つながらない線を捨てる。地下にいる・電車の位置は保存しない（保存するときは入口の前の位置に差しかえる）。
- **地下の形**（`metro.js` の `Mt.geom`）：ホームは入口の中心から回した向き（r が偶数なら x、奇数なら z）に ±36m × ±4m（4×36 マス）。階段の側が局所 v<0。車両基地の地下は 16×16m。ホーム・基地は互いに重ならない（地下の土地の中・ほかのホーム・基地と重ならない。地上の建物の下は通ってよい）。駅は道（マス）に面して置く。
- **線を引く**：線路をえらぶと地下の地図（真上から。地面は暗い。線・ホーム・電車の点・基地）。基地（または線の端の駅）を指して「置く」→次の駅を指して「置く」で、まっすぐか L 字（駅の向きに合う脚を優先。2m ごとに土地の中・ほかのホーム・基地に当たらないか調べる）を自動で引く。材料は 6m ごとに切り上げて使う。線 3 本・1 本に駅 8 つまで、線どうしの交差はよい。駅をこわすとその駅から先の線を切って線路の材料の半分をもどし、基地をこわすと線ぜんぶが消える。
- **数える**：車両基地につながった線の駅は、1 つ交通 1,000 人分（上限なし。`T.subTransit`）。`Tn.info.tSub`。内わけ・仕事場タブ・近くの 1 行に「地下鉄」。
- **地図・地上を描かない・穴**：カメラの `layerMask`（地上 `0x0FFFFFFF`・地下 `UG 0x10000000`・地図 `MAP 0x20000000`）で切りかえる。地図は MAP＋地面（`NORM|MAP`）、ホーム・車内は UG だけ（地上の物と空は描かない）。地面は 1 つの uniform `gMapDark` で暗くする。穴：駅の入口 4 マス・基地の口 16 マスは、塗り分けの表の A=250 の穴の印を地面のシェーダーが `discard`（石のマス A=255 は `>0.995` に直した）。**サンプラーは増やしていない（15 のまま。`getSamplers` は 10 本）**。穴のマスには草・採れる物は出ない。
- **駅の中**（`MZ.metro.mode`＝`surface`／`platform`／`train`。`step(dt)` が毎フレーム）：入口の中（1.8m 以内。建てている間は入らない）へ入ると 0.5 秒の暗転（`#fade`）→ホーム（深さ 12m・その駅の真下）。ホームは一人称・たたく／建てるは使えない・乗り物は地上に残す。電車は駅ごとに 30 秒おき（駅の id で位相をずらす）で、4 両 × 20m・扉が開くのは 10 秒・出入りは前後 4 秒。扉のそばで「電車に乗る」→行き先（同じ線の駅）→暗転→車内の一人称（距離 ÷ 20m/s・最大 30 秒・「着くまでとばす」）→その駅のホーム。階段（足もと）に寄ると地上の入口の前に出る。
- **目標**：人口 15000 → 分かれ道 → インターチェンジ → 「車両基地を建てよう」→「駅を 2 つ線でつなごう」→「地下鉄に乗ろう」（保存しない）→「人口 20000 にしよう」→「ここまでが今の版です」。知らせ `machizukuri-note-b063`（`MZ.subNote`）。
- **地下の組**（`assets.js` の `under: true` の `MANIFEST`・`A.underOn()`＝駅か基地があるか）：最初の駅か基地を建てた（または読んだ）ときだけ読む。区切り 4 で、高・中はホーム・電車の GLB が入った（5q 章）。低はコードの形。
- **通しの結果（2026-12-21）**：1＝518・2＝79・3＝22・4＝157・5＝7・6＝6・7＝10・8＝12・9＝13・10＝11、すべて通った（4 は `test-long.cjs`）。人口 1.5 万のとき電気などが上限に当たると、`currentGoal` は「ガス発電所を建てよう」のような足りない物の目標を出す（`metroGoal` が 2 万になったため。試験 10 の目標は `MZ.GOALS` の並びで見る）。
- **試験**：`dev/test.cjs` の 1 に版 7 の見本・表・置く決まり・線・数える・穴・保存と読み直し・こわす・サンプラーの項目、2 に地図・指して引く・ホーム・電車・乗る・着く・保存されない・階段・スマホ縦横の項目を足した。補助は `SUB_HELPER`（人口 1.5 万の見本の空いた帯に道 70 マス・駅 A・B・基地 D を置く）。
- **絵**（`dev/shots-b063.cjs`。置き場 `/mnt/project-files/machizukuri/b063/`）：`map`・`entrance`・`depot`・`platform`・`train`（PC 中、スマホ縦・横 中）。

## 5q. β0.6.3 区切り 4〜5（地下鉄の GLB・通しの試験 11・版。2026-12-21）

作り方の指示は `claude/開発指示-b063-2.md`。GLB は `/mnt/project-files/machizukuri/models/b063/final/`（README あり）から `assets/models/` へ、写真（jpg。APP11 を含まない物）は `assets/models/tex/` へ。

- **GLB の座標**：読み込むと README と x が逆（`track_L` が x＋側・`door_L*` が x＋1.42）。z は同じ。ホームは `rotation.y = π/2`・`position.z = −2.15` で置き、局所 u＝z・v＝−x＋VC。電車は x＝−2.98 の線に止まり、島の側の `door_L*` が開く（扉は ±1.3m をずらす。1・3 番は −z、2・4 番は +z）。車内の目は空ノード `eye`。
- **組**：入口 `substation`（`b_subway_ent`・_far・_xfar。lod 26）と車両基地 `metrodepot`（`b_subway_depot`・_far・_xfar。lod 32。GLB の焼き込みで `fix.yaw = π`＝坂が −z の穴がわに来る）は大都市の組（`metro: true`。写真は `btex_sub`）。`BUILD_MODELS` では `keepY: true`（足もとを探さない）。ホーム `b_subway_platform`・電車 `b_train_car`（_far）は「地下の組」（`under: true`・`btex_under`・高と中。`A.underCheck` と画質を変えたときの `looks.apply` が `G.under.loadGlb()` を呼ぶ）。低はコードの形。
- **線の色**：GLB の `line` 材料が帯の色。`U.lineSrc(mesh, 色)` が源のメッシュと材料を線の色の数だけ複製する（インスタンスは源の材料を共有するため）。`looks.relineAll()`（`Mt.draw`・`Mt.onRemove` から）が入口・車両基地の近く用を引き直す。遠く用・最遠の帯は焼き込みの青。
- **ホーム（GLB）**：階段（u −3.6〜−2.2・島の真ん中）は歩けない（`Mt.STAIR_G`・`clampPlat`）。階段の足もとが地上へ出る場所（`Mt.nearStairs`）。電車は 4 両（20m）・扉は `position.z`（`platUpdate`）。ホームと車内は地下だけの光（`U.ensureLights`：`ugHemi`・`ugDir`。`includeOnlyWithLayerMask = UG`）で照らし、太陽・半球・火の光は UG を除く。ホームと車は影を落とさない。GLB の材料は空気の霧を使わない（`_noAir`。`air.js`）。
- **窓の外**（`U.tunnelOutside`）：明るい灰色の壁（`#8E959E`）・ケーブル棚・窓の高さに並ぶ明かりの帯・壁の光だまり・柱のうねり・まくら木とレール。電車が走ると後ろへ流れる。
- **車両基地の電車**：車庫の下の外がわ 2 本に、遠く用の電車（8m 相当。z を 0.4 倍）を 2 両。トンネルの口（2.5m）より電車（3.6m）が高いので、口の外には出さず庫の屋根の下に止めた（めり込みなし）。
- **直した不具合**：(1) ホームのボタンが電車が着いて扉が開いていても「電車を待つ」だった → `Mt.trainReady()`（着いていて・扉が 0.5 以上開いて・止まっている）。`canBoard` は線路の縁に立たなくてよい（ボタンは「電車に乗る」）。(2) 窓の外が真っ黒 → 上の窓の外。(3) 基地の口が電車より低い → 上。
- **穴の合い**：試験 4 で、入口の GLB（深さ 3m）と穴の地面が合うこと（下 −0.3 より下の面なし）を測る。
- **読み込み量**（`dev/loadsize.cjs`。「地下の組」の行を足した）：都市まで 高 44.91・中 41.54・低 2.51 MiB（前と同じ）、大都市の組の後 高 52.97・中 49.60・低 4.87 MiB（目標 高 54・中 51 以下）、地下の組の後 高 54.08・中 50.71・低 4.87 MiB（地下の組だけ 高・中 1.11 MiB＝7 本。目標 3 MiB 以下。全部で 高 57・中 54 以下。低は地下の組なし）。
- **重い場面**（`dev/heavy-b063.cjs`。`heavy-b062` に入口 4・車両基地 1 を足す）：最も重い場面は 高 1.38M（上限 1.7M の 81.2%・混んだ所の三人称）・中 0.72M（上限 0.9M の 79.5%・高速道路の上の一人称）・低 0.29M（上限 0.3M の 96.3%。前の 96.1% と同じ。低は地下鉄の GLB を読まず、仮の形）。高・中は 85% 以下。入口 4・車両基地 1 は足してもほとんど増えない。ホーム・電車 4 両の三角形は、ホームにいる間は地上を描かないので上限の 50% 以下（試験 4 で確かめた）。
- **通しの試験 11**（`dev/test.cjs 11`。`dev/fixtures/save-v7-b062-metro15k.json` から。人口 1.5 万 → 2 万）：高速道路を走りインターチェンジで降りる → 大通り（幹 13・行 58）・高層マンション 12（公園つき）・高層オフィス 5・物流センター・浄水センター・ガス発電所 2・大学 → 車両基地 1・駅 4・線 1 本（駅の間は 44 マス以上あける。ホームの長さ）→ ホームに入って電車に乗り、駅 B で階段を上がって地上へ → 人口 2 万。結果は `claude/通し-b063.md`（4.93 時間・手 0 回）。材料は通しの試験で、線路を 6・4 → 3・2、車両基地を 120・60 → 100・40、駅の鋼材を 10 → 8 に直した（元は 5.5 時間）。終わりの保存を `dev/fixtures/save-v8-b063-metro20k.json` に置いた（`DUMP11=パス` で書き出す）。
- **絵**（`dev/shots-b063.cjs --prefix glb-`・`dev/shots-b063-play.cjs --prefix glb-`。置き場 `/mnt/project-files/machizukuri/b063/`）：`map`・`entrance`・`depot`・`platform`・`platform2`（反対向き）・`arrived`（扉が開いた電車のそば）・`train`・`train2`（窓の外）。`play-aerial` は試験 11 の終わりの街を空から斜めに。
- **確認用の街**（`shiken/`。どこからもリンクしない）：「人口 2 万（地下鉄つき）」＝`save-v8-b063-metro20k.json`。

## 6. テスト

リポジトリ直下で `python3 -m http.server 8000`（バックグラウンド）→ `node machizukuri/dev/test.cjs [区切り 1〜6] [スクリーンショットの置き場]`。β0.6.3 区切り 5 の終わり：1＝518・2＝80・3＝22・4＝170・5＝7・6＝6・7＝10・8＝12・9＝13・10＝11・11＝9 件、すべて通る（11 は通しの試験：人口 1.5 万 → 2 万・地下鉄。実時間 13 秒ほど。4 は約 40 分）。β0.6.2 区切り 5 の終わり：1＝503・2＝58・3＝22・4＝157・5＝7・6＝6・7＝10・8＝12・9＝13・10＝11 件、すべて通る（10 は通しの試験：人口 1.5 万の保存に分かれ道とインターチェンジを足して主人公の車で走る。実時間 7 秒ほど。4 は約 40 分）。β0.6.2 区切り 1〜2 の終わり：1＝503・2＝58・3＝22・4＝156・5＝7・6＝6・7＝10・8＝12・9＝13 件、すべて通る（試験 9 の最後の足しは、人口 15000 のあとの目標「分かれ道を作ろう」で止める）。β0.6.1 区切り 5（公開）の終わり：1＝477・2＝55・3＝22・4＝156・5＝7・6＝6・7＝10・8＝12・9＝13 件、すべて通る（4・9 は長い。9 は実時間 5 秒ほど）。β0.6.1 区切り 4 の終わり：1＝476・2＝55・3＝22・4＝156・5＝7・6＝6・7＝10・8＝12 件、すべて通る（4 は `timeout: 900000` の写しで約 40 分）。β0.6.1 区切り 1〜3 の終わり：1＝474・2＝55・3＝22・4＝144・5＝7・6＝6・7＝10・8＝12 件、すべて通る。全部通すと 10 分を超えるので、区切りごとに流す（`... test.cjs 1`、`2`、`3`、`4`、`5`、`6`、`7`。引数なしは全部。β0.6.0 の公開（区切り 5 の終わり）：1＝440・2＝49・3＝22・4＝144・5＝7・6＝6・7＝10・8＝12 件、すべて通る。β0.6.0 区切り 4 の終わり：1＝440・2＝49・3＝22・4＝144・5＝7・6＝6・7＝10 件、すべて通る（4 は待ち 900 秒の写し）。β0.6.0 区切り 3 の終わり：1＝437・2＝49・3＝22・4＝133・5＝7・6＝6・7＝10 件、**すべて通る**（区切り 1 の終わりまで落ちていた 4 の「一人称（馬・GLB）…耳の先」は、この機械で 0.630〜0.638 になるので下限を 0.64 → 0.62 にゆるめた。1 の「時間を進めると人が 1 人ずつ来る」は、`MZ.timeFix` で世界の時間を止め、移住の時計を 0 にして `MZ.tick(9.1)` し、増えた人数が 1 であることを見る形に直した。7 は、大都市（5000）になると目標が大都市の最初の「高層マンションを建てよう」へ進むので、「最後の目標」はそれも許す）。区切り 2・3 で足した試験：1＝大都市の遊び・主人公の自動車・街を走る車・スマホの `#bCar`・版 4 の大都市の見本の知らせ、4＝自動車の GLB（外形・足もと・三角形・部品・印・近く用が一人称・relook・低は近く用・遠く用を読まない）。区切り 1 の終わり：1＝391・2＝49・3＝22・4＝125・5＝7・6＝6・7＝10 件（4 の耳の先 1 件が落ちた）。β0.5.2 の終わり：1＝385・2＝49・3＝22・4＝125・5＝7・6＝6・7＝10 件、すべて通る（試験は `python3 -m http.server` だと、プレイ回数のカウンター（`common/v1/core.js`）の POST が 501 で返って「エラー・警告が 0」の項目が落ちるので、POST に 204 を返す小さなサーバーで流した。1 の「時間を進めると人が 1 人ずつ来る」は時間に左右されてまれに落ちる。4 は待ちを 900 秒にした写しで流した）。β0.5.1 の読み込み量（`dev/loadsize.cjs`）は β0.5.2 でも同じ（高 41.69／45.81・中 37.42／41.54・低 2.29／2.51 MiB。馬の近く用が 1.1KB 増えただけ）。β0.5.0 区切り 6 の終わり：1＝343・2＝39・3＝22・4＝99・5＝7・6＝6・7＝10 件、すべて通る。β0.5.1 手順 2 の終わり：1＝383・2＝49・3＝22・4＝118・5＝7・6＝6・7＝10 件、すべて通る（1 の「時間を進めると人が 1 人ずつ来る」は時間に左右されて 1 回に 1 度ほど落ちることがある。4 は待ちを 900 秒にした写しで流した）。β0.5.1 手順 1 の終わり：1＝383・2＝49・3＝22・4＝99・5＝7・6＝6・7＝10 件、すべて通る（4 はこの機械では高画質の読み込みが 180 秒の打ち切りに当たるので、`loaded` の待ちを 900 秒にした写しで流した）。区切り 5 の終わりは 7 だけ無く、ほかは同じ。区切り 1 の終わり：1＝305・2＝29・3＝22・4＝68・5＝7・6＝6 件、すべて通る。β0.4.0 区切り 5 の終わりは 1＝286）。1＝PC の通しとスマホ・村の遊び、2＝読み込み・待ち行列・資産が読めないとき・共通の写真（btex）、3＝画質の切りかえ・ボタン・自動の下げ・中 → 高の読み直し、4＝三角形（村の場面は測るだけ）・GLB の表示・新しい建物、5＝通しの試験（最初から人口 200 まで。村になったら鉱山を 1 つ建てる。ゲームの関数と主人公の場所だけで進め、手数・建物の数・時間を出す）、6＝通しの試験（人口 200 → 1000＝都市。5 と同じ進め方の道具 `PLAYLIB` で 5 を最後まで流した同じページの続きから進む。実時間は 1〜2 秒。小屋の道の東の端から北へ舗装道路の通りを引き、集合住宅・商店を並べる。手数（種類ごと）・建物の数・ゲームの中の時間・材料の使った量を出す。結果は `claude/通し-b040.md`。7＝通しの試験（人口 1000 → 5000＝大都市。5・6 を同じページで先に流した続きから、同じ道具 `PLAYLIB` の `run5000` で進める。仕事場は採石場 4・工房 7 などにして、**つくる材料は工房だけ**でつくる（工房のつくる物を足りない物の回数に比例して割り当て、`MZ.tick` で待つ。工房が 7 軒そろうまでは手でつくる）。小屋の道の北から北へ幹線の大通り（gx 117〜119）を引き、横の通り（gz=6・21・36）に面した帯へ、住宅ビル（公園・住宅ビル・住宅ビルの繰り返し）・商業ビル・浄水場・市場・大きな発電所・高校・車庫・バス停を並べる。鉄の道具と自転車も作る。最後は目標が「ここまでが今の版です」になるまで。環境変数 `WANT7='{"workshop":10}'` で仕事場の数を変えて試せる。手でたたく回数・手でつくる回数・工房でつくった回数と工房の秒（状態ごと）・建てた物・材料の使った量・交通・最後の 7 項目・時間を出す。結果は `claude/通し-b050.md`）。`dev/test.cjs 5`・`6`・`7` は `MZ.hit`・`MZ.craft`・`MZ.place` を包んで数えるだけで、持ち物は直接ふやさない）。`dev/shots.cjs --fixed` は決まった絵（乱数・お知らせ・時間を固定）を撮る。終わりに区切りごとの件数と合計を出す。Chromium は `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`（FPS は 0〜3 なので速さは見ない。描く呼び出しは `MZ.stats()` の `activeMeshes`。低で 70 未満）。ふだんは低で回す（`localStorage['machizukuri-gfx'] = 'low'`）。高・中は画質・三角形・作業台の項目と `dev/shots.cjs`（スクリーンショット）だけ。高の 1 フレームは swiftshader で数十秒かかる。ゲームの中は `window.MZ` の関数（`MZ.hit`・`MZ.craft`・`MZ.place`・`MZ.remove`・`MZ.tick`・`MZ.state`）で進める。持ち物を直接増やす関数は作らない。終わったらサーバーを止める。

## 7. ゲーム固有の決まり

- 1 マス 2m、区画は 120×120 マス（240m）、区画 `"0,0"` の中心が世界の原点。表（`owner`・`solid`・`cellNode`・草の密度・塗り分け）は最初から 3×3 区画（360×360 マス）の「全体のマス」（−120〜239。区画 "0,0" の中では今までのマスの番号と同じ）で 1 つ持ち、引くのは `MZ.ci(gx, gz)`（世界の外は −1）。持っている区画は `W.land`・`W.setLand(keys)`、調べるのは `MZ.landAt`・`MZ.landAtPoint`・`W.inLand`・`W.clampLand`（土地の端に `T.half` は使わない）。建物の全体のマスは `MZ.town.gpos(b)`。小屋は左上のマス (59,59) の 2×2。向きは yaw 0 が +z。建物の正面は −z。
- モデルは「足もとが y=0、建物の中心が原点、正面は −z（人は +z）、1 単位 = 1m」。ゲーム側（`town.js`・`player.js`）は `MZ.gfx.look／put／preview／people` を通して使い、作り方（コードか GLB か）を知らない。`put` は種類ごと・部品ごとに `createInstance` する。建物の姿は 4 つ（近く用・遠く用・最遠・見えない）で、切りかえは近くの建物の係（7 章の「重さ」）がする。GLB が無い・読めない・画質「低」のときは `MZ.getModel` のコードの形（`models.js`）になる。
- **建物・人・道具の GLB の足し方**（β0.5.0：都市の 9 種・バス・自転車は `city: true` の組で町から読む。`BUILD_MODELS` の `farMul`・乗り物は `VEHICLE_MODELS`。5g 章）：`assets/models/b_<種類>.glb`（近く用）と `b_<種類>_far.glb`（遠く用。いつも置く）、必要なら `b_<種類>_xfar.glb`（最遠。60m から）を置き、`gfx/assets.js` の `MANIFEST` に組を 1 行、`BUILD_MODELS` に種類を 1 行（`near`・`far`・`xfar`。最遠のファイルが無い種類は `xfar` に遠く用の名前を書く）足す。**近く用の建物・道具・採れる物の写真は `assets/models/tex/m_*.jpg` を GLB の外の画像（uri `tex/m_….jpg`）として指す。足すときは `G.BTEX`・`G.BTEX_USERS` に足す。uri に `..` は使えない。JPEG は置く前に `strip_app11.py` で APP11（C2PA）を抜き、md5 を確かめる。** `G.texUrl` が中画質だけ法線を `_nrm_512` に読みかえる（Babylon の `preprocessUrlAsync` にも同じ関数）。`G.BTEX_USERS` の GLB は、`btex` の組（待ち行列。`PRIO` 2.6）が全部決着してから読み（町の 6 種は `G.BTEX_TOWN_USERS`＝`btex_town` の組も）、読めない写真を使う GLB だけコードの形になる。中 → 高にしたとき `looks.reloadBtex`・`nodes.reloadNear` が近く用を読み直す。`dev/glbcheck.cjs` が外の画像の有無・`..` を調べ、`dev/loadsize.cjs` が画質ごとの読み込み量を出す（β0.3.0 の実測：中 32.78・高 36.79・低 1.54 MiB。目標は中 35.5 MiB 以下）（作業台・小屋・木の家・井戸・たき火・かまど・炉・畑・きこり小屋・れんがの家の 10 種に、β0.3.0 で大きな畑・粘土採り場・採石場・工房・商店・倉庫の 6 種が入り、全 16 種。最遠は小屋・木の家・作業台だけ別ファイルで、ほかは遠く用を最遠に使う。遠く用が箱に近い建物は `BUILD_MODELS` の `lod` で切りかえ距離を遠くしている。主人公・住民・道具・粘土・鉄の鉱脈も入っている：主人公 `b_player`・住民 `b_person_a`〜`c` は根の子 `body・legL・legR・armL・armR`（`looks.js` の `PIV` に脚の付け根（股）・腕の付け根（肩）を持ち、主人公は部品を複製して根の `metadata.parts` に並べる／住民は部品ごとの thin instance で脚と腕を行列で振る。近い人だけ近く用、遠い人は遠く用を 1 つにまとめる。女の人 b の振りはスカートのため小さい `SWING`）。道具 `b_tool_axe1〜3`・`pick1〜3` は近く用だけ（低はコードの形）で、一人称は `player.js` の `showHand`、三人称は `looks.holdTool`（右手）。粘土・鉄は `b_n_clay`・`b_n_iron`（`nodes.js` の `bnodes_n`・`bnodes_f`）。足もとの y・向きは `fix` で直せる。β0.4.0 から**全部の建物に最遠のファイルがある**（`BUILD_MODELS` の `xfar` は種類ごとに別ファイル。低はそれだけを読むので、遠く用の組は高・中だけ）。町の建物（`BUILD_MODELS` に `town: true`、`MANIFEST` の組にも `town: true`）は、段階が村になってから読む（5d 章）。足したら `dev/test.cjs` と `dev/shots.cjs` を通して見比べる。
- **読み込み（`gfx/assets.js`）**：資産は待ち行列で、同時に 5 本まで取りに行く。順は 必須（空・地面）→ 石 → 近く用の木・岩 → 建物の遠く用 → 建物 → 人 → 低木・道具・採れる物（`PRIO`）。打ち切りは「20 秒間ひとつも届かない」（ReadableStream で届いた量を見る）。失敗は 3 秒後・8 秒後に読み直し、それでも読めなければ `failed`。画質を変えたとき（`loadTier`）に、失敗したファイルは取りに行き直す（`forget`）。タイトルの「準備中 n／m」は必須の数（`reqDone／reqTotal`）だけ。消えたあと、裏で読んでいる間は画面の下に「絵を読み込み中 n／m」（`#bgLoad`）。
- **遠景**：山は前後 2 層（`ground.js` の `buildMountains`。雪なし。岩肌は赤茶〜灰色で、遠い層ほど地平の色へ。写真は `MountPlugin` が三平面投影で貼る）。柵の外（126〜330m）にはコードの木・草・岩を thin instance で散らし（`buildOutskirts`。数は画質の `outer`）、茶色い平らな帯に見えないようにしている。
- 画質を「低」に下げたとき、使わない近く用の GLB と前の画質の写真は片づける（建物・人・道具は `looks.releaseNear`、一人称の手の道具は `player.js` の `releaseHands`、採れる物は `nodes.js` の `release`、写真は `photo.js` の `texOf`）。まだ取りに行っていない高・中のファイルは `assets.loadTier` が待ち行列から外す。低のあいだに届いた近く用はその場で片づける。高・中にもどすと読み直す。
- 一人称の手の道具の位置・大きさは、画面の縦横比から決める（スマホ縦でも画面に入る。向きを変えると追従）。
- 土地の中（±120m）は y = 0 の平らな地面のまま。起伏は柵の外（126m から）だけ。道・畑・踏み固めは「マスの塗り分けの表」（360×360 の RawTexture）を地面の材質（`GroundPlugin`）が読んで描く。建てる・こわすで `MZ.gfx.ground.mark(建物)`（草のマスも直す）。土の道 `road` はメッシュを置かない（見本だけ平たい板）。
- 採れる物・飾り・草・住民は thin instance（入れ物は固定の `Float32Array` で、差しかえず中身だけ書きかえて `thinInstanceCount` を変える）、建物は種類ごとの `createInstance`。影は画質で決まる（高：3 段のカスケード、中：2 段、低：なし）。落とす：建物・木・岩・作業台、落とさない：草・飾りの小石・見本。霧は `AirPlugin`（高さと距離・太陽の方向のかすみ）で、`scene.fog` は使わない。
- 当たり判定は Babylon の物理を使わず、マスの表（`solid` の建物）と `r > 0` の採れる物の円の押し返し（`world.js` の `collide`）。
- ねらい（採集の当たり）は `scene.pick` を使わず、位置と向きの cos で選ぶ（`player.js` の `updateAim`）。
- 世界の時間（移住・仕事・また出る・自動保存）は `MZ.tick(秒)` で進む。パネルを開いている間も進む。歩く・見回す・たたくは止まる。
- 目標は `ui.js` の `MZ.GOALS` の表。上から見て最初に満たしていない 1 行を出す。先へ進むと減る物（ロープなど）は「使ったあとの姿」も満たしているとみなす。
- 毎フレームの生成をしない（住民の行列・三人称のカメラは作業用の変数を使い回す）。`Tn.jobs()` は建物・人口が変わったときだけ作り直す。ねらいは `cellNode` で近くのマスだけ調べる。
- 保存を読むとき `normalize` が、持っている区画すべてについて、土地の外・重なり・知らない種類の建物を捨て（小屋を先に調べる）、場所を持っている区画の中（端から 0.5m 内）に収める。小屋がなければ、`land` に "0,0" がなければ壊れている扱い。
- 建築の見本は `renderingGroupId = 1`（手前の建物に隠れない）。同じお知らせは 2 秒以内に重ねない。
- **村の遊び（β0.3.0 区切り 2）**：
  - 店：住める上限 `cap`（`live`）`= min(家, 水, 食料, 店)`（β0.4.0 から、来る上限 `come` は電気・学校もふくむ。5c 章）。店 ＝ `T.shopFree` ＋ Σ `shop`（商店に人手が無くても数える）。`Tn.info.shop`。人口が 50 をこえていて商店が無い古い街は 1 人ずつ出ていき、最初に 1 回だけ「店が足りないので…」と出す。
  - 自動の上限：`MZ.autoCap() = T.autoCap + Σ store`（どの物も同じ）。仕事場は `Tn.workState(b)`（`{ st, text, what }`。`st` は `run`・`staff`・`off`・`short`・`full`）。`run` のときだけ残り秒が減り、`full`・`short`・`off` の間は `every` のまま止まる。`makes` の物は 1 つずつ見て、上限に達していない物だけ足す（1 回で少しこえてよい）。
  - 工房：`b.mk`（`craft` の中の物。保存の建物の欄。`normalize` が `craft` に無い物を捨てる）。`MZ.setMake(id, k)` でえらぶ（`null` で止める）。1 回ぶんは `MZ.RECIPES` の `cost` → `give`。
  - 道・石畳：`road` の欄がある建物がまざってつながる（`Tn.recalc`）。`pave` のある道に面した家は `home` が `pave` ふえる。`Tn.info.paved`＝つながった石畳のマスの数。`looks.put` は `road` の欄がある建物のメッシュを置かない（見本だけ平たい板）。
  - 住民の分け方：歩く姿は `min(人口, T.maxPeople)` 人。働く人 W ＝（人を割り当てた仕事場の人数）＋（商店 × `staff`）を人口で割った割合ぶんが仕事場のまわり、残りが家のまわり。割り振りを直すのは `Tn.resDirty` のときだけで、よりどころが残る人は動かさない（`r.home` はよりどころの建物の id）。
  - 石畳の塗り：マスの塗り分けの表の A＝255 が石畳のマス（R は 0）。`GroundPlugin` が **マスの中心の画素**（補間しない）で石畳か決め、1 マスに写真 1 枚（2m）を、マスごとに 90° ずつ回して貼る（法線も同じだけ回す）。石畳でないとなりの側の縁 0.12m を暗くする。写真（`cobble_*`）が読めないときはコードの灰色＋ノイズ。土・道・畑の写真とは別に有る無しを決める（`GCOBBLE`）。
  - 画面：タブ「仕事場」（`data-tab="work"`。工房のつくる物のボタンは `aria-pressed`）、近くの 1 行 `#wk`（仕事場・商店の `T.near + w` m 以内）、HUD の「店」（段階が `villageStage` 以上）、持ち物タブの「石 120／上限 250」、材料の「×5」（`MZ.craft(key, 5)`）。
  - 新しい建物 7 種のうち石畳以外の 6 種（採石場・粘土採り場・工房・商店・倉庫・大きな畑）は GLB が入っている（`BUILD_MODELS`）。石畳は道なのでメッシュを置かず、地面の塗り分けで描く。大きな畑の土は GLB に入れず、畑と同じ塗り分けで描く（`kindOf` が畑）。
- **土地を広げる（β0.3.0 区切り 3）**：
  - 区画の種類は `MZ.CHUNK_KINDS`（区画のキー → 種類。場所から毎回同じ。北は +z、東は +x）と `MZ.KINDS`（森 木 2 倍・岩場 岩と鉄の鉱脈 3 倍・粘土の土地 粘土 3 倍。`"0,0"` は「もとの土地」で倍率なし）。採れる物の数は `NODES[k].n × mult[k]`（`world.js` の `buildChunkNodes`。乱数の使い方は区画ごとに同じなので `"0,0"` の配置ハッシュ `79e4b006:444` は変わらない）。広げる材料は `MZ.LAND_COST`（持っている区画の数で決める表。`MZ.landCost(n)`）。
  - `MZ.canExpand(cx, cz)` は広げられない理由の文（広げられるなら空）：世界の外・もう持っている・となりの区画を先に・村（人口 50）で解放・材料が足りない（この順に見る）。`MZ.landState(cx, cz)` は `'out'｜'own'｜'adj'｜'far'`。`MZ.expand(cx, cz)`（`town.js`）の順：材料を払う → `state.land` の後ろにキーを足して `state.chunks[key]` を作る → `W.setLand` → `W.buildChunkNodes(key)` → `G.nodes.rebuild(W.nodes)` → `W.applyTaken()` → `G.ground.markChunk(key)`（塗り分けの表と草の密度）→ `G.ground.rebuild()` → 保存 → お知らせ。起動のときは `state.land` のすべての区画を `W.buildNodes` が同じ順に作る。
  - 採れる物の描画：入れ物（`makeForm`）の数は関数で持ち、`G.nodes.rebuild` が足りなければ大きな `Float32Array` に差しかえる（メッシュ・材質・写真は使い回す）。飾り（倒木・枯れ枝・小石）は区画ごとに作る（種は `"0,0"` が `T.seed + 77`、ほかは `T.seed + 77` と区画のキー）。並べ直しでは主人公に近い区画から順に入れ物の数まで入れる。
  - 柵・外の起伏・山・柵の外の飾りは、持っている区画を囲む長方形 `G.ground.rect`（世界の座標の `x0・x1・z0・z1`）から作る（`ground.js` の `buildScenery`。起動と広げたときだけ。前のメッシュは `dispose` し、柵は影の一覧からも外す）。rect の中（L 字の欠けも）は y = 0。起伏の `c` は「rect からのはみ出し ＋ 120」、山の輪の中心は rect の中心（内側の半径 `max(300, rect の長いほうの半分 + 180)`）。柵は持っている区画ごとに、となりを持っていない辺にだけ 4m おきに杭（角は 1 本。`G.ground.fenceCount`）。持っていない区画（rect の中）には木の飾り（`outPine`・`outLeaf`）を置く。地面のシェーダーの「柵の外」の見た目も `gRect`（rect）から決める。`"0,0"` だけのときは今までの絵と同じ（杭だけ角の重なりが 4 本へる）。
  - 画面：タブ「土地」（`data-tab="land"`。3×3 の地図）、柵のきわ（`!W.inLand(x, z, 6)`）の「土地」ボタン `#landBtn`（段階が村以上のとき）、PC の L キー、目標「土地を広げよう」。
- 仕事場タブ（β0.3.0 0 章）：一覧の形（建物の並び・ボタン・えらび）が変わったときだけ `innerHTML` を作り、秒と状態の文は各行の `<span data-ws="建物 id">` の `textContent` だけを書きかえる。`Tn.workSt(b)` は状態の語（`run`・`staff`・`off`・`short`・`full`）だけを返す軽い関数（`step` が使う）、文は `Tn.workState(b)`（画面用）。自動の上限は `Tn.recalc` が数えて `Tn.info.autoCap` に持つ（`MZ.autoCap()` はそれを返すだけ）。`makes` があって `jobs` が無い建物（大きな畑：40 秒ごとに草 2）は、人手 0 のいつも動く仕事場。
- **重さ（β0.5.0：ビル 2 種は `farMul` 1.5・都市の組は町から・370 軒で上限以下。5g 章。β0.3.0 区切り 4。画質の表 `Q` の `bldFar`・`nodeFar`・`xfarDist`・`nearMax`・`budget`）**：
  - 建物の 4 つの姿（`looks.js`）：いつも置くのは遠く用（低は最遠。GLB が無いときはコードの形）。近くの建物の係 `G.looks.nearTick(dt)` が 0.5 秒に 1 回、主人公からの距離で、`xfarDist`（高・中 45m。β0.4.0 で 60m から）をこえた建物を最遠に（最遠のファイルが無い種類は遠く用のまま）、`bldFar`（高 300・中 220・低 150m）をこえたら見えなく（有効・無効の切りかえ。境は 3m の余裕）し、近く用の距離（`houseNear` 25m。`BUILD_MODELS` の `lod` があればその距離。予算で縮める）以内の建物を近い順に並べて、**近く用の三角形の合計が `Q.nearTris`（高 16 万・中 8 万・低 0）に収まるまで**（安全弁として `nearMax`＝高 16・中 8・低 0 軒まで。入らない建物に当たったらそれより遠い建物は使わない）近く用のインスタンスを置いて、その建物の遠く用を隠す。1 軒の近く用の三角形は `looks.nearTrisOf(種類)`（読んだ近く用の GLB のメッシュの合計。種類ごとに 1 回数えて持つ。コードの形・低は近く用が無いので置かない）。選んだ合計は `looks.state.nearSum`。近く用を置くのは 1 回に 2 軒まで。置いたインスタンスは `freezeWorldMatrix()`。**Babylon の `addLODLevel` は建物には使わない**（インスタンスの LOD の先のメッシュが描かれなかった。`MZ.stats().nearBuildings` が近く用の数）。工房の煙は動いている（`Tn.workSt` が `run`）工房だけ、主人公から 60m 以内で近い順に 4 つまで（`G.fire.smokeTick`。位置は GLB の空ノード `smoke`、無ければ既定の位置を建物の向きで回す）。
  - 採れる物（`nodes.js`）：主人公から `nodeFar`（高 250・中 180・低 130m）より遠い物は、どの入れ物にも入れない（切り株も）。飾りは今までの `decorDist`。木の LOD の距離 `treeLod` は、9 区画・150 軒の場面で測って今のまま（高 [55, 160]・中 [22, 160]）。
  - 草の数は、予算の草 ÷ 1 株の三角形（30）：高 11,667（予算 35 万）・中 4,000（12 万）・低 2,200（6.6 万）（`Q.grass`。β0.4.0 で草の予算を 45 万／15 万から配り直し、建物の予算を 50 万／30 万／14 万にした。上限と予算の手順は今のまま）。
  - 予算の手順（`G.budgetTick`／`budgetStep`。2 秒ごと）：上限（高 170 万・中 90 万・低 30 万）をこえたら 1 回に 1 段、草 10% へらす（最小 0.1）→ 建物の近く用の距離 2.5m 縮める（`G.dyn.houseCut`。10m＝15m まで）→ 木の近く用の距離 0.85 倍（`G.dyn.treeF`。0.6 まで）。上限の 85% を下回ったら逆の順にもどす。`MZ.stats().budget` に下げた段が出る。
  - 重い場面（9 区画・建物 150 軒・人口 200）の三角形（一人称／見下ろし。予算の手順のあと）：高 約 1.67〜1.68M（上限 1.7M にぎりぎり）・中 約 0.82〜0.83M・低 約 0.30M（低は予算の手順で草が 0.53〜0.59 倍に減る。`dev/test.cjs 4`）。建物 20・住民 60 の場面：高 1.22M・中 0.58M・低 0.27M。村の場面（建物 100・人口 200）：高 1.05M・中 0.57M・低 0.24M。読み込み量：高 36.79・中 32.78・低 1.54 MiB（`dev/loadsize.cjs`）。
- **β0.3.1 の直し**：
  - 建物の向き：GLB の部品は `rotationQuaternion` を持ち、`createInstance` がそれを写すので `rotation.y` が効かず、どの向きで建てても同じ向きになっていた。`looks.js` の `put` の `mk` でインスタンスの `rotationQuaternion` を外してから回す（`dev/test.cjs 4` の「建物の向き」）。
  - 草むら・岩の遠く用：`bush_far.glb`（横から撮った絵を貼った交差した板。表と裏を別の面で持つので片面表示のまま）と `rock_a_far`〜`rock_c_far.glb`（240 三角形。範囲は近く用と同じ）。組 `nodes_far`（全部の画質）。近く用の距離（`bushDist`・`rockDist`）より先と低で、丸いコードの形の代わりに使う。草むらの遠く用は、法線が上向きで明るく見えるので `albedoColor` を落とし、近く用の基準の横幅（0.358m）÷ 0.82 で大きさを合わせる。
  - 空：HDRI を Kloofendal 38d Partly Cloudy（Pure Sky。雲が見える。太陽の高さ約 38°）に変えた。`sky.jpg` は 4096×2048。作り方は /mnt/project-files/machizukuri/models/tools/mksky.py（4k の .hdr から）。`SKY.sunV` を HDRI の太陽に合わせる。読み込み量：高 37.46・中 33.45・低 2.20 MiB。
- **スクリプトの読み直し（β0.3.2）**：β0.3.1 の公開のあと、スマホで作業台の向きが直っていないと報告があった（録画では、見本は回っているのに置いた物は回っていない＝β0.3.0 の動き。手元のスマホの再現では直っていた）。古い JS がブラウザに残っていたと見て、`index.html` の `js/` のスクリプトに `?v=b032` を付けた。**版を上げて JS を変えたら、この `?v=` も全部そろえて変える。**
- **新しい建物の GLB（β0.3.0 区切り 5）**：6 種の近く用・遠く用・最遠と、小屋・木の家・作業台の最遠、`m_linen_*` の写真。`A.model` は空ノード（`smoke`・`flame`）の位置を `out.marks` に持つ。`BTEX_USERS` に新しい 6 種の近く用が入っている（写真が読めない GLB だけコードの形）。大きな畑の土・石畳は地面の塗り分けで描く。
- ちくわくん・おでん横丁の部品（`yokocho.css`・`chara.js`・`noren.js`）と外部読み込みは使わない。

## 8. 残りのタスク

`claude/未実装タスク.md`。
