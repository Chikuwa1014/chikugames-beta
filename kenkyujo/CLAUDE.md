# サイレント夜（kenkyujo）

ルールは号口の `CLAUDE.md`（全ゲーム共通）。ここにはこのゲームだけのことを書く。

## 1. 概要

一人称の3D脱出ホラー（サバイバルホラー×脱出ゲーム）。クリスマスの夜、キャンプで飲みすぎたがたすと雲紅亭珍光が、山の中の古い研究施設の地下で目をさます。戦わずに逃げる・隠れるだけ（あとで戦う要素を足せる作りにする）。
現在 β0.23.3（2026-12-15）。がたすの腕の入れ直し・ノートPCの向き（β0.23.3）。ソファとこたつの間を .7m あけた（β0.23.2）。こたつの西がわ（ノートPC・原稿）はがたすの席（β0.23.1。tutorial.js の `PX`・`world.pOff`）。チュートリアルを明るいコテージの内装に・2人を Meshy 製モデルに（β0.23.0）。山小屋をリアル寄りに（β0.22.0）。無線の字幕（`#radio`）は右のボタンの手前まで（β0.21.3）。がたすのセリフ直し（β0.21.1〜β0.21.2。がたすは配管屋で、冬コミはサークル側）。チュートリアル（β0.21.0。`js/tutorial.js`、はじめての「はじめから」で自動・タイトルの `#bTut`・とばせる）。前は β0.20.2。クレジットにスペシャルサンクス（β0.20.2）・クレジットの声の担当を直した（β0.20.1）・クレジット（β0.20.0。名前は `story.js` の `SY.CREDITS`、流す画面は index.html の `#credits`・`SY.credits(終わったら, 秒)`。脱出の `endGame` でエンディングの前に流す。タイトルの `#bCred`）。前は β0.19.1（2026-12-14）。持ち物・メモ・音の設定をキーで閉じる（β0.19.1）。前は β0.19.0（2026-12-14）。ちくわ君の骨と動き（β0.19.0）・座る・ちくわ君が置き物をすり抜けない（β0.18.0）・凍った研究員を開発者の Meshy 製モデルに・停電の音を mix4 に（β0.17.1）・培養槽・標本槽のモデル（β0.17.0。`dev/blender/tanks.py`、透ける部分の重ね順は game.js の `glassOrder`）・停電の音に低いドゥーン（β0.16.2）・停電の音を候補 3 つの重ねに（β0.16.1）・効果音の作り直しと 12 種の追加（β0.16.0）・タイトルの RGB にじみとノイズ・g-start-2 を ElevenLabs の声に（β0.15.5）・サブタイトル HOLY KNIGHT（β0.15.4）・タイトルの見た目（β0.15.3）・タイトル決定・サブタイトル（β0.15.2）・無線の声の直し（β0.15.1）・階段室を折り返し階段に・除染室の床のモデル（β0.15.0。`dev/blender/stairwell.py`・`decon_floor.py`）・地下3階の段ボール・第2監禁室のベッドと鎖・倒れたロッカーのモデル（β0.14.1。`dev/blender/cardboard.py`、段ボールは 1 個 .78×.48×.58 を 2 列×3 段で 1 山、`instGLB`。倒れたロッカーは `heavy` の子の `locker.glb`、`heavyPose(かたむき)`）・ちくわ君の見た目を開発者のモデルに（β0.14.0）・声を eleven_v4 で作り直し（β0.13.2）・声の読みの直し（β0.13.1）・無線の声 113 行（β0.13.0）・ハエの羽音をファイルに（β0.12.2）・うなりのはじめの音量 15%（β0.12.1）・効果音のファイル化（β0.12.0）・音の設定（β0.11.1）・BGM（β0.11.0）。コントローラー対応（β0.10.0）。地下3階〜地上1階の4フロア（上へ逃げて、地上1階の非常口から脱出）、敵・隠れる・自動セーブ・装備・懐中電灯の電池、がたす／雲紅亭珍光の 2 モードとマルチエンディングまで。
見た目（Blender 製のモデル）：β0.9.1：地下2階の残りの置き物の GLB（`dev/blender/b2.py`。冷凍ポッド `pod_full`・`pod_empty`、冷凍コンテナ、箱、端末、ラック、標本槽の台座、拘束台、配管、ノズル、除染室の床）。β0.9.2：地下1階の置き物の GLB（`dev/blender/b1.py`。白い樹脂・青い線・うっすらほこりと血。アームは `arm_base`・`arm_j`・`arm_j2` を関節の子にして `armSmash()` の回転が効く）。β0.9.3：地上1階の置き物の GLB（`dev/blender/f1.py`。木目・クリーム色・黒い革・真ちゅう。`lockerAt` の最後の引数で GLB を選ぶ）。β0.9.4：扉・枠・地下3階の非常階段・地下2階のエレベーターの GLB（`dev/blender/doors.py`）。扉は `instGLB()`（1 回読んで複製）で `hinge` の子に置くので、開閉・体当たり・復元で一緒に回る（`DOOR_RY`）。枠は影を落とさない（`shadow: false`）。β0.8.4：除染室の除染ボタンのパネル・カードキーの電子端末（地下2階の扉）・金網つきの蛍光灯の GLB（`dev/blender/decon.py`）。β0.8.3：制御室を原子炉の中央制御室風に（操作卓・警報表示窓の GLB、レンズカバー付きの薄汚れたランプ、オシロスコープ風の測定器、モニターの血しぶき）。β0.8.2：ベッド・事務机・実験台・配電盤・鎖の GLB、壁と床の質感（`js/surfaces.js`・`assets/tex/`、`dev/blender/textures.py`）。β0.8.1：Blender 製の小物（ロッカー・金庫・ヒューズ・鍵）の GLB への差し替えと、赤黒い塊・ハエ・ウジの演出（`js/gore.js`、`assets/models/`、作り方は `dev/blender/README.md`）。

企画とロードマップの正本は Claude Docs の「3D脱出ホラーゲーム 作り方ロードマップ」（決まったことの表）。

## 2. URL

`/kenkyujo/`。限定公開（鍵付き。2026-12-10〜。`cards.js` の `lock` にパスワードの SHA-256。パスワードは会話の中でだけ共有）。実在の人物モチーフのため。
フォルダ名はタイトルに左右されないように「研究所」にした（タイトルは仮）。

## 3. コードの地図

| ファイル | 中身 |
|---|---|
| `index.html` | 画面（タイトル・プレイする人の選択・プロローグ・HUD）、拡大・縮小の止め方、はじめる流れ |
| `js/tuning.js` | 調整用の数値 `SY.T`、プレイする人 `SY.CHARS`、基本の能力 `SY.BASE`、装備 `SY.EQUIP`、能力の計算 `SY.stats(装備)` |
| `js/story.js` | 2人の話（β0.8.0）：無線のやりとり `SY.RADIO[モード][場面]`（`[話す人, 文]` の並び）、ひとこと `SY.LINES`、分かれ道の文 `SY.CHOICES`、エンディング `SY.ENDINGS`（A〜D と `TRUE`） |
| `js/world.js` | マップ（文字）`SY.MAP`、マスの座標 `SY.cellPos`、部屋 `SY.ROOMS`・`SY.roomAt`、扉 `SY.DOORS`（マップの A〜Z と、開ける鍵）、持ち物 `SY.ITEMS`（鍵・メモの文）、拾える物の場所 `SY.PICKUPS`、調べたときの文 `SY.TEXTS` |
| `js/game.js` | Babylon の場面づくり（床・壁・扉・置いてある物・拾える物・光・影・画面の効果）、操作（キー・マウス固定・スティック）、音 `SY.audio`、調べる `interact()`（扉・拾う・バケツ・ロッカーの分かれ道）、持ち物 `give()`・`openBag()`・`openMemo()`、メインループ、`SY.begin` |
| `js/tutorial.js` | チュートリアル（飲み会の部屋。未公開の変更。版数は上げていない）。部屋の組み立て `build()`・台本 `LN`・操作の説明 `CTL`・ステップ `STEPS`・`SY.tut`（`start`・`interact`・`update`・`padB`・`free`）。game.js の中の道具は `SY.core` で受け取る |
| `js/padplay.js` | コントローラーの操作（β0.10.0）。毎フレーム `SY.padFrame(dt)`（game.js のメインループの先頭から呼ぶ）。`CG.pad`（`common/v1/pad.js`）で読み、`SY.input`（game.js が出す `interact`・`actionDown/Up`・`toggleLight`・`turn`・`openBag`・`closeAll`）を呼ぶ |
| `../common/lib/babylon/7.54.3/babylon.js` | Babylon.js 本体（`common/lib/README.md`） |

- 当たり判定：見えない箱 `player` に `ellipsoid` を付けて `moveWithCollisions` で動かす。**動かす前に `player.computeWorldMatrix(true)` を呼ぶ**（呼ばないと、同じフレームの中でぶつからないことがある）。
- 壁は `#` のマスの箱を `MergeMeshes` で 1 つにまとめている。机などは見えない `solid()` の箱で当たり判定を取る。
- 調べられる物は `metadata.kind` を持ち、`SY.TEXTS[kind]` の文が出る。特別な動き（扉・拾う・2 回目で鍵が出るなど）は `interact()` に書く。
- 謎の流れ（β0.2.0）：バケツを 2 回調べる → さびた鍵 → 監禁部屋の扉。廊下のメモ「走り書き」→ 倉庫のいちばん奥のロッカー → 研究室の鍵 → 研究室の扉。
- 「調べる」の選び方（`findAim()`）：まず画面の真ん中の物（目からの距離 `reach`＋0.6m まで）。なければ、横の距離が `T.reach` 以内で、真ん中から `T.aimAngle` 以内のいちばん真ん中に近い物（間に壁があればはずす）。床の小さい物は `hitbox()` で見えない当たりを大きく付ける。ボタンの名前は `SY.NAMES`。
- PC の調べる：E・F・マウス固定中の左クリック。
- **アクション**（PC は Space、スマホは右の丸いボタン `#bAct`）：入り口は `doAction()`（`actionDown()` から呼ぶ）。止まっているときに押すと乗る・降りる、歩いているときは押している間 走る（`G.run`。`T.run` 倍）。**あとで「走ったまま視線を向けるだけでアクション」にする場合がある（開発者の話、【保留】）ので、アクションを呼ぶ条件は `actionDown()` と `findMount()` に集めてある。**
- 乗れる物：`platform(key, x, z, 幅, 奥行, 上面の高さ, 当たりの mesh[])` で登録（いまはベッド・机。名前は `SY.CLIMB`）。乗っている間は `G.on`・`G.footY`、その物の当たりを切る（`softOff`）。端から出たら落ちる。降りるときは正面→左右→後ろの順に、マップの壁でない場所へ（`freeAt`）。物の中に入りこんでいたら外へ押し出す（はまって動けなくなる不具合の対策）。乗れない低い物（高さ 1m 未満の当たり。ソファ・低い机・鉢など）も、当たりの丸みで上へすべってめりこむので、メインループの `lowSolids` で外へ押し出す（β0.9.6）。
- 謎の流れ（β0.4.0）：金庫（研究室、`SY.SAFE_CODE`＝1225。倉庫のメモ「金庫のメモ」と監禁部屋のカレンダー・メモ「搬入の記録」が手がかり）→ 培養室の鍵。倉庫の床のヒューズ → 廊下の配電盤 → `G.flags.power`。非常階段の扉 C（`SY.DOORS.C`、`power:true`）は鍵と電気の両方で開き、奥の非常階段（マップの `s`）に入ると `moveFloor(2)` で地下2階へ（β0.6.0〜。前は出口だった）。
- 目的とヒント：`SY.OBJECTIVES`（world.js）の上から、終わっていない最初のものが「いまの目的」。終わりの判定は game.js の `doneOf`。持ち物の画面の「ヒントを見る」で 1→3 の順に出る。「あきらめる」は 2 回押す（`endGame('giveup')`）。
- 敵（β0.5.0、game.js の「敵」の節）：`E`。`spawnEnemy()` は研究室の鍵を取った `T.enemy.spawnDelay` 秒後。状態は patrol（`WPS` を順に歩く）→ chase（姿が見える＝`sight` 以内で間に壁・閉じた扉なし、または足音が `hearRun/hearWalk/hearStill` 以内の道のり）→ 見失って `loseTime` 秒で search（最後に見た場所で `searchTime` 秒）→ patrol。道は `bfs()`（置き物のマス `BLOCK` と閉じた扉は通れない）。`catch` 以内で捕まる（`caught()` → `endGame('caught')`）。数値は `SY.T.enemy`。
- ちくわ君の見た目（β0.14.0）：開発者が Meshy で作ったモデル（元は約 25MB・41 万三角形）を `dev/blender/chikuwa_kun.py` で 3 万三角形・1024 の JPEG にして `assets/models/chikuwa_kun.glb`（約 1.8MB。足もとが原点、正面＝口が +Z）。`buildEnemy()` が `E.body`（倍率 1.25、背の高さ約 2.4m）の子に読み、読めたら前の仮の形（円柱）を隠す。β0.19.0 から骨入りの `chikuwa_kun_rig.glb`（`dev/blender/chikuwa_rig.py`。骨 25 本、動き `idle`・`walk`・`chase`・`catch`）を読み、`enemyAnim()` が状態（止まっている／巡回・探す／追う）で重みを 0.25 秒で入れかえ、速さを移動の速さに合わせる。捕まえたとき `enemyCatch()` で `catch` を 1 回。一瞬見える姿 `ghost` は骨のない `chikuwa_kun.glb` を `makeGhost()` で別に読む（骨つきの複製は本体の場所に描かれるため）。
- 座る（β0.18.0）：`toggleSit()`（C・`#bSit`・コントローラーの L3/R3/セレクト。アクションでも立つ。隠れる・乗っているときは座れない）。`G.sit` のあいだ、目の高さ・速さ・見つかる距離・足音は `SY.T.sit` の倍率、走れない。`behindCover()`：座っていて、ちくわ君との間に高さ .5m 以上の当たりの箱があれば見えない。
- ちくわ君の当たり（β0.18.0）：`enemySolids()`（当たりの箱。扉の板と大きい物はのぞく）の中に入ったら外へ押し返す（半径 .45m）。押し返されて道の点に着けないと 1.2 秒で次の点へ。まっすぐ追うのは `clearE()`（間に `BLOCK` のマスが無い）のときだけ。
- 隠れる：ロッカー（5 つ。`lockers`）を調べると `hide()`、E／Space／ボタンで `unhide()`。中では見つからないが、敵が 2.2m 以内に `hideFind` 秒いると見つかる。
- こわさの演出は `updateHorror()` と `audio` の追加分（`thump`・`sting`・`growl`・`bang`・`scrape`・`whisper`・`drone`）。`G.danger`（敵との近さ 0〜1）で心音・うなり・赤い画面・色のにじみ・霧・ゆれが強まる。ふいの物音・停電・明滅は `AMB`（14〜30 秒おき）。壁の文字・血のあとは `decal()`、はじめて入った部屋の一言は `SY.ROOM_MSG`。
- 地下2階（β0.6.0）：マップは同じ `SY.MAP` の `SY.B2_ROW`（13 行目）から下。地下1階とは壁でへだてて、階段は `descend()` で暗転して `T` の場所へ移す（`G.floor`、`toFloor()` で電灯と霧を切りかえる。光の数をおさえるため、いない階の電灯は消す）。壁・床・扉の見た目は `wallM2`・`floor2`・`doorM2`。扉 D〜G は `flag`（`G.flags` の名前）か `key` で開き、`locked`・`use` の文を持つ。カードリーダーのランプは `doors[ch].led`。
- 地下2階の謎：除染ボタン（`decon`、9 秒の霧 → `flags.decon` → 扉 D が開く）→ 低温保管室の凍った研究員のポッド（`pod`、2 回で研究員のIDカード `card-1`）→ 扉 E → サーバー室のラック 1〜4（`rack`。点滅しない赤いランプの数 `SY.RACK_RED`、調べると数が出る）→ 制御室の端末（`terminal`、`SY.TERM_CODE`＝3142）→ `flags.unlock` → 扉 F → 隔離区画の机の起動キー `key-elev`（取ると `alarm()`：赤い点滅・サイレン・敵が 9 秒間まっすぐ追う）→ 扉 G → エレベーター（`e`）で地下1階へ（β0.9.0〜。前は `endGame('clear')`）。4 桁の画面は `openKeypad(題, 答え, 正解のとき, まちがいの文)`。
- 敵は階をまたぐ：ちがう階にいるあいだ `E.arriveT` 秒（降りてから 40 秒・警報で 3 秒）数えて `arrive()` で `T` に現れる。プレイヤーが `T` の近く（5m）にいるあいだは出ない。地下2階の巡回は `WPS2`。
- 隠れ場所は `hides`（地下1階のロッカー 5・地下2階の空のポッド 3・ロッカー 2）。`hide()` はいちばん近い所に入り、`ex/ez` から出る。
- セーブ（β0.6.0）：`saveGame()` が `kenkyujo-save-v1` に、持ち物・旗・開いた扉・拾った物（`G.picked`）・時間・場所・敵の階を書く。部屋に入ったとき（追われている最中は除く）、物を手に入れたとき、扉が開いたとき、謎を解いたとき、階段を降りたとき。`restore()` が読み直して世界を合わせ、敵はいまの階のいちばん遠い巡回地点に置く。タイトルの「つづきから」（`SY.begin(true)`）。脱出・あきらめるでセーブを消す。捕まったときは残して「保存した所からやり直す」（`sessionStorage` の `kenkyujo-retry` を立てて読み直す）。**広告での復活は、広告を出すと決まったら `#endRetry` の前に `CG.ad.reward` を入れる。**
- 装備（β0.7.0）：`SY.EQUIP`（tuning.js）。置き場所は `SY.GEAR_AT`（world.js。`gear`＝装備の key、`bat`＝電池）。game.js の `gears`（見た目と当たり）、調べると `interact()` の gear／battery。拾った装備は `G.owned`、付けているのは `G.equip`、能力は `G.stats = SY.stats(G.equip)`（`setEquip()`）。空いている枠なら拾ったときに自動で付ける。付けかえは持ち物の画面の「装備」（`equipHtml()`）。効き目：`speedMul`（速さ）・`hearMul`（歩く・走る音が聞こえる距離）・`sightMul`（見つかる距離）・`batMul`（電池の減り）・`guard`（お守り：捕まったとき 1 度だけ `charmSave()` で身代わり。敵はいちばん遠い巡回地点へ。`G.flags.charmUsed`）。
- 懐中電灯（β0.7.0）：`G.bat`（0〜100）は、ついている間 `T.battery.drain` ずつ減る（`updateBattery()`）。少ないと `batK()` で暗く・ちらつく。電池を拾うと `T.battery.pick` 足す。🔦（`#bLight`）と L で `toggleLight()`。消している（または電池切れ）と、見つかる距離が `T.battery.offSight` 倍。HUD の `#bat` が残り。
- ちくわ君が一瞬見える：`AMB` の 1 つ `glimpse()`。敵が 16m より遠いか別の階のとき、正面 6〜10m の見える所に敵の複製（`ghost`）を 0.38 秒だけ出す。
- 2人のモード（β0.8.0、game.js の「2人の話」の節）：`G.char`（`gatasu`・`chinko`）。能力は `SY.CHARS` の `add`（`SY.stats(装備, モード)` に入る）と `hintStart`・`power`。モードで変わる準備は `applyChar()`（`SY.begin` と `restore` の前）：ほかのモードの物（`SY.PICKUPS` の `char`）を消す、珍光の始まりの場所（第2監禁室、マップ右の 15〜17 列・扉 H は縦の壁の扉）、倉庫の倒れた棚 `heavy`（珍光だけ。押すと `moveShelf()` でヒューズが出る）。
- 珍光の力：`bash(扉)`（`T.bash` 回で開く。毎回 `makeNoise()` で敵が探しに来る）。H（第2監禁室）・B（研究室。開くと敵が現れる）・C（ヒューズをがたすに回したときだけ。鍵はいる）。捕まると 1 度だけ `shakeOff()`（`G.flags.shook`）。がたすの部屋の扉 A は開けられない。
- 無線の声（β0.11.0〜）：`js/voices.js` の `SY.VOICES` にある番号（台本の番号 `<g|c>-<場面>-<何行目>`、雑談は `chat1`…）だけ、`assets/voice/<番号>.mp3` を流す（`audio.vload`・`audio.voice`。こもった音・ひずみ・雑音・プツッで無線らしくする）。字幕は声の長さに合わせる。受け取った声は `sh dev/voice.sh <フォルダ>` で切りそろえて入れ、一覧も作り直す。台本は `/mnt/project-files/kenkyujo/voice/daihon.md`。β0.13.0：開発者が ElevenLabs で作った声のキャラクター「ガタス」（voice_id `5TJaE4qpWEHIrgFxYgJI`）・「ちんこう」（`iovOMuofX0YCZJ1QHIep`）で、`eleven_multilingual_v2` の読み上げで作った（開発者の本人の吹き込みがある行は上書きしない。ただし g-start-2 は β0.15.5 で開発者の指示により ElevenLabs の声に差し替えた。心の声（ ）の 3 行は声なし）。本人の吹き込みが届いた行は、その mp3 で入れかえる。β0.13.1：開発者が漢字の読みを指定（`/mnt/project-files/kenkyujo/voice/yomigana.xlsx` を開発者が記入）。読み上げには漢字をひらがなにした文を送る（字幕は漢字のまま）。送った文は `/mnt/project-files/kenkyujo/voice/yomi-applied.tsv`。β0.13.2：開発者が聞き比べて「ひらがな＋`eleven_v4`（`language_code: ja`）」を選んだ（漢字・v2／ひらがな・v2／漢字・v4 より自然）。これからの声もこの作り方で作る。
- アフレコアプリ（2026-12-12 に収録が終わり、公開を止めて `afureko/` を削除した。コードは git 履歴の 940ec9a にある）：台本を 1 行ずつ録音し（端末の IndexedDB に保存）、zip（`meta.json` 付き）で書き出す。台本は `dev/afureko-lines.py` で `afureko/lines.js` に作る。録った zip は `sh dev/afureko.sh <zip> [raw] [番号…]` で、ElevenLabs の Speech-to-Speech（`eleven_multilingual_sts_v2`）でがたす・珍光の声に変え（声の ID は `dev/afureko-voices.txt`）、`voice.sh` に渡して入れる。`raw` は声を変えず本人の声のまま入れる。キーは環境側（ブラウザには入れない）。他人の声をまねるのは本人の同意があるときだけ。
- 抑揚を直すページ（2026-12-12〜13。`yokuyo/`。2026-12-13 に開発者の「ok、閉じて」で公開を止めて削除した。ページは git 履歴の af1fa79 にある。また使うときは `dev/yokuyo-data.py` でデータを作り直し、履歴から `yokuyo/index.html` を戻す）：無線の声の高さを文字ごとに半音ずつ上げ下げして、調整（`よくよう {"番号":{"s":[半音…],"b":[[始め,終わり]…]}}`）を書き出す。ページの試聴は遅延線 2 本の簡易な音程変え。データは `python3 dev/yokuyo-data.py [--api]`（声のもと `dev/voice-base/` から、WORLD の高さと文字の位置。`--api` は ElevenLabs の文字合わせ、無いときは音量と句読点から見当）で `yokuyo/data.json`・`yokuyo/base/` を作る。書き出しは `python3 dev/yokuyo-apply.py <ファイル>` で WORLD（pyworld）で高さを変えて `assets/voice/` に書く（いつも声のもとから。調整は `dev/yokuyo-settings.json` にたまる）。声のもとを作り直したら `dev/voice-base/` も入れかえて data を作り直す。
- BGM（β0.11.0）：開発者が作った曲 `assets/bgm/shadowed-dread.mp3`（90 秒、72BPM で 13.333 秒ごとに区切れる。中盤まで落ち着いて、後半で盛り上がって終わる）。`audio.bgm(mode)`：`calm`＝はじめは 0 秒から流して `SY.T.bgm.calm` の間をくり返す／`chase`＝見つかった（いまの階の敵が chase・search のあいだ。`updateHorror()` で毎フレーム判定）は盛り上がりの `chase` の間をくり返す、巡回にもどったら 3 秒で calm へ／`over`＝捕まったら 80 秒からの終わりを 1 回／`off`＝脱出・あきらめる。切りかえは重ねて入れかえる。無線の声のあいだは `bgmDuck()` で少し下げる。
- 音の設定（β0.11.1）：🔊（上のボタン）とタイトルの「音の設定」で `#snd` を開く（遊んでいる最中は止まる。`SY.sndPause`）。消す・全体・BGM・効果音・無線の声・うなり（ブーン）を－／＋で 10% ずつ。音の流れは 効果音 `audio.out`・`audio.bus.bgm`・`bus.voice`・`bus.hum`（施設の低いうなりと敵が近いときの `drone`）→ `audio.master`。はじめの値は `SY.T.vol`、変えたら `kenkyujo-vol`。
- 効果音（β0.12.0）：ElevenLabs の効果音生成で作った `assets/se/<名前>.mp3`（33 種。一覧と英語の説明は `dev/se-list.txt`、作り直しは `sh dev/se.sh [名前…]`。api.elevenlabs.io につながる環境だけ）。`audio.se(名前, 大きさ, 左右, 速さ, くり返し)` で鳴らし、基本の大きさは game.js の `SE_VOL`。`audio.start()` で全部読みこむ。読めていない間は `se()` が null を返し、呼ぶ側が前からの合成の音で鳴らす。足音は step1〜3 をばらばらに・速さを少し変えて鳴らす。ハエの羽音 `flies` は `js/gore.js` が赤黒い塊から 7m 以内でくり返し鳴らす（β0.12.2。前の合成の羽音は震えを音量に直接足していたので、遠くでもずっと「ブーン」と鳴っていた）。施設のうなり・無線のプツッ・暗証番号のピッは合成のまま。 β0.16.0：開発者の指示で、初期の暫定版を作り直した（説明は「現実の録音らしく・音楽なし」で場面を具体的に）。合成で鳴らしていた所も `tap`・`keybeep`・`keyok`・`keyng`・`button`・`equip`・`radio`・`choice`・`batwarn`・`clear`・`fail`・`waitend` の 12 種にした（読めないときは前の合成に戻る）。`flies` は β0.12.2 のつなぎ目をならしたものをそのまま使う。`blackout` は候補 3 つ（`/mnt/project-files/kenkyujo/se/blackout/`）を重ねた `blackout-mix.mp3`（β0.16.1。開発者「まぜてみたら」）→ β0.16.2 で開発者が `blackout-mix2.mp3`（b を強め）を選び、切れる瞬間（1.3 秒）に低いドゥーン（`doon-raw.mp3`、ElevenLabs、220Hz 以下だけ）を重ねた `blackout-mix3.mp3`。さらに開発者の選択で、ドゥーンを最初から鳴らす `blackout-mix4.mp3` にした。
- 無線：トランシーバー（`radio`）を拾うと `G.flags.radio`。`talk(場面)` が `#radio` の字幕に 1 行ずつ出す（`updateRadio`）。1 回だけの場面は `G.flags.t_場面`。出来事への返事（bash・gave・key など）は前の話に割りこむ。雑談 `chat` は `AMB` からときどき。
- 分かれ道 `choose(場面, cb)`（`#choice`。b＝相棒を助ける）：①配電盤でヒューズ（`gaveFuse`：相棒の部屋の扉 H／A が開く。がたすは配電盤に電池 `T.batBypass`% を直結して `bypass`、珍光は扉 C に体当たり）②起動キー `takeElevKey()`（`decoy`＝警報／`silent`）③非常口の外 `exitChoice()`（β0.9.0〜。前はエレベーター。`waited`＝`T.waitSec` 秒待つ。中にいる間だけ数える。敵は追ってくる／`went`）。
- エンディング `finish()`：助けた数 h＝gaveFuse＋decoy。待った：h＝2 で A、それ以外 B。先に行った：h≧1 で C、0 で D。`kenkyujo-ends` に見たものと最後の選択を残す。両方のモードで A を見ると、A のあとに真エンド（`SY.ENDINGS.TRUE`）。相棒のモードの最後の選択が、はじめからのときに効く：gaveFuse→電池の減り ×0.8（`bonusBat`）、decoy→地下2階に敵が来るまで 60 秒（`bonusDecoy`）。
- 4 フロア（β0.9.0）：`G.floor` は 1＝地下3階（はじめの階）・2＝地下2階・3＝地下1階・4＝地上1階（`SY.FLOORS`）。マップは同じ `SY.MAP` を行で分ける（`SY.B2_ROW`・`SY.B1_ROW`・`SY.F1_ROW`、`SY.floorOf(行)`）。上の階へは `moveFloor(n)`（暗転して `SY.ARRIVE` の文字 T・U・V の場所へ。`FLOOR_IN` に着いたときの部屋・文・無線）：非常階段 `s`→2、エレベーター `e`→3、地上への階段 `u`→4。戻れない。敵は同じ `arriveT` で後から上がってくる（`arriveAt()`）。巡回は `WPSF[階]`。
- 見た目：地下1階は `wallTex3`・`floorTex3`（白・青い線）、地上1階は `wallTex4`・`floorTex4`（クリーム色と木目）。`floorPlane()` で床と天井を重ねる。ガラスの壁は `g`（ちくわ君からは見える）。上の階は `hemi`（部屋全体の明かり。`G.hemiK`、停電で消える）と霧のうすさ `G.fogK`。電灯の明るさは `SY.ROOMS` の `pw`。置き物は「地下1階・地上1階の置き物」の節（敵がよけるマスは `EXTRA_BLOCK`、隠れ場所は `lockerAt()`）。
- 地下1階の謎：展示パネル（`exhibit`、③が 2019）とホワイトボード → 扉 J（`code: 'clean'`、`SY.CLEAN_CODE`）→ クリーンルームの `armkey` → 工房の操作盤 `armCtl`（`armSmash()`：アームがケースを割る、`flags.armDone`）→ 入館証 `pass` → ゲート K → 階段 `u`。
- 階段室（未公開の変更。版数は上げていない）：地上1階の階段室（マップ 1〜3 列・39〜41 行）は折り返し階段。西＝下りの階段（床に穴 `HOLE_F1`・踊り場・戻りの段。穴の底は暗い）、東＝上りの階段（2階側の踊り場に机・いすの山とテープ。`barricade`。前は受付ロビーの `z`）、南の入り口は防火扉（開いて壁にそっている）。着く場所 `V` は入り口の内がわ（行 41）。穴・階段の中へは入れない（見えない `solid`）。地下1階の「地上への階段」（`u`）は上りの 2 つの階段と踊り場（`HOLLOW` のマスは壁をくりぬき、天井は `HOLE_B1` で吹き抜け）。GLB は `stairwell_1f`・`stairwell_b1`・`lamp_stair`・`exit_light`・`extinguisher`（`dev/blender/stairwell.py`）。
- 地上1階の謎：受付 `reception`（`key-desk`）→ 総務の机 `gdesk`（`card-sec`）→ 扉 R → 制御盤 `secpanel`（`flags.exitOpen`、扉 Q が開く。停電 `G.black` と、ちくわ君がすぐ来る）→ 外 `x` に出ると `exitChoice()`（相棒を待つか。前はエレベーター）。扉 I・O・P は `open: true`（はじめから開いている）。
- 終わりの画面 `#end`：時間（`G.t`、止まっている間は進まない）、ベスト（`kenkyujo-best`）、共有（`CG.share.open`、タグ「サイレント夜」）。脱出・あきらめる・捕まった（`caught`）の 3 種。
- チュートリアル（飲み会の部屋。未公開の変更。版数は上げていない）：さらわれる前、クリスマスの夜の山小屋（モダンな貸しコテージの 1 室、6m×5m）で、相棒とこたつで飲んでいる設定。選んだ人（`G.char`）を動かし、相棒（もう 1 人）は座ったままの NPC。敵・保存・`AMB`・無線・目的ヒントは無し。`js/tutorial.js`。
  - 入り方：**この端末ではじめての「はじめから」で自動で始まる**（保存キー `kenkyujo-tut`＝`'1'`。開始時に立てる）。2 回目からの「はじめから」は本編へ直行。タイトルの「チュートリアル」（`#bTut`）からはいつでも（終わりに `#tutEnd`：本編をはじめる／タイトルへ）。「つづきから」には出ない。始めても本編のセーブ（`kenkyujo-save-v1`）は消さない（本編を始めたとき、はじめからの決まりどおり消える）。
  - 流れ（`STEPS`、11 個）：見回す → 歩く（冷蔵庫へ）→ 調べる（冷蔵庫・缶ビール `tut-beer`）→ 持ち物（開く・閉じる）→ 停電（`blackout()`。`G.tutDark`）で懐中電灯 → ブレーカー（`powerOn()`）→ 走る（`T.runD`）→ ベッドに乗る・降りる（`platform('tutBed')`）→ かくれんぼ（クローゼット＝`hides` に足した隠れ場所。隠れて `HIDE_AT` の秒数だけ待つと、相棒が「降参」して出られる）→ こたつに座る（`G.sit`）→ 乾杯・酔い（`finale()`：`G.wob` で画面がゆれ、`#cv` にぼかし）→ 暗転。上のカード `#tut`（ステップ・目的・PC／スマホ／コントローラーの操作。つながっていれば `CG.pad`、タッチなら スマホ、そうでなければ PC。操作の行をタップすると切りかえ）と、相棒の字幕 `#tutSub`。声なし。
  - 「とばす」：右上のボタン（2 回押し）・Esc（マウス固定を外したあとの 2 回目）・コントローラーの B の 1.5 秒長押し。
  - 終わり・とばす：自動のときは `sessionStorage` の `kenkyujo-tutgo` を立ててページを読み直し、`index.html` が `startMain()`（プロローグ → `SY.begin()`）を始める（本編にチュートリアルの状態を残さないため）。タイトルから来たときは、とばす＝タイトルへ（読み直し）、おしまい＝`#tutEnd`。
  - 部屋は地図のはるか外（`OX=400, OZ=400`。`G.floor = 0`）に、はじめて使うときに作る。壁・床・天井・戸は箱（当たりもこの箱）に `assets/tex/tut_wall`・`tut_floor`・`tut_ceiling`・`tut_door`（それぞれ `_n` の法線マップつき。無ければ canvas の白い壁・明るい木）を貼り、見た目は参考写真のようなモダンで明るい貸しコテージ（作り方は `dev/blender/README.md` の 3j-2）：`tut_room_shell.glb`（はば木・ダウンライト・エアコン・テレビ台・飾りの階段・ソファなど。階段・テレビ台・ソファには透明な当たりを置く）・`tut_clutter.glb`（敷物・こたつの上の小物・みかん・ブーツ・時計・ツリーなど。非インタラクティブ）。光は天井ちかくの 1 つの光（`tutLamp`）に影（`ShadowGenerator`）と、ダウンライト・あかりの光る材質（停電で消える）、ストーブのほのお。置き物は `placeGLB('tut_*.glb')`（`tut_window`・`tut_stove`・`tut_fridge`（子 `door`＝ちょうつがい。開く向きは前へ動く向きを試して決める）・`tut_can`・`tut_breaker`・`tut_bed`・`tut_closet`・`tut_kotatsu`・`tut_gatasu`／`tut_chinko`）で、読めないあいだ・無いときは箱の仮の形のまま遊べる。壁にかける小物（窓・ブレーカー）の GLB が床から始まる形なら高さを合わせる（`liftTo`）。
  - game.js 側は `G.tut` のときだけ分岐（`interact` の先頭で `SY.tut.interact`・`openBag`・`saveGame`・部屋名の判定・`AMB`・BGM・`freeAt`・カメラのゆれ `G.wob`）。メインループの最後に `SY.tut.update(dt)`。
- 持ち物とメモの画面を開いているあいだは `G.paused`（動かない・調べられない）。マウスの固定も外す。

- コントローラー（β0.10.0）：左スティック＝歩く、右スティック＝見回す（`LOOK` ラジアン/秒、倒した量の 1.6 乗）、A＝調べる、B＝アクション（`actionDown/Up`）、X＝懐中電灯、Y か ＋＝持ち物（開いているときは閉じる）、R1・R2・L1・L2 を押しながら歩く＝走る（`G.padRun`）。画面のボタン（持ち物・メモ・分かれ道・金庫・終わり・タイトル）は十字キー／左スティックでえらび A で押す、B でとじる（`CG.pad.nav`）。プロローグは A か B で進む。ボタンの番号は刻印の順（iPhone の Safari の Pro Controller で実測。`padcheck/` で確かめられる）。振動なし。

## 4. 保存キー

| キー | 中身 |
|---|---|
| `kenkyujo-char` | 最後にえらんだプレイする人（`gatasu`・`chinko`） |
| `kenkyujo-mute` | 音を消しているか（`'1'`） |
| `kenkyujo-vol` | 音の大きさ（β0.11.1）：`{ all, bgm, sfx, voice, hum, v }`（0〜1。`v:2` が無い古いものは hum だけ `SY.T.vol.hum` にもどす） |
| `kenkyujo-best` | 脱出のベストタイム（秒） |
| `kenkyujo-ends` | 見たエンディング（β0.8.0）：`{ gatasu: { seen: ['A',…], last: { gaveFuse, decoy, end } }, chinko: {…} }` |
| `kenkyujo-tut` | チュートリアルをはじめて始めた印（`'1'`。これがあると「はじめから」で自動では始まらない。消すともう一度自動で始まる） |
| `kenkyujo-save-v1` | 進み具合（`v:1`。中身は 3 章の「セーブ」。β0.7.0 で `equip`・`owned`・`bat`・`light` を足した。無いときは初期値）。形を変えたらキーの版を上げる |

タイトルの「💾 セーブの引っ越し」（`move.js`）で `kenkyujo-save-v1`・`kenkyujo-best`・`kenkyujo-char`・`kenkyujo-ends`・`kenkyujo-tut` を運べる。

## 5. 調整用の数値

`js/tuning.js` の `SY.T`（目の高さ・見回す速さ・霧・懐中電灯）と `SY.BASE`（移動速度・体力・防御・残機・各倍率）、`SY.T.battery`（電池）。装備は `SY.EQUIP` に足すだけで `SY.stats` が計算する（速さは `speedMul` の倍率）。

## 6. テスト

チュートリアルのテスト：`dev/` ではなく作業用の Playwright（`SY.G.tut` が状態。`G.tut.i`＝いまのステップ、`G.tut.fin`＝乾杯のあと）。ブラウザのテストでは、本編を始めるテストは先に `localStorage.setItem('kenkyujo-tut','1')` を立てておく（立てないと「はじめから」でチュートリアルが始まる）。

手元で `python3 -m http.server` をリポジトリ直下で動かし、`/kenkyujo/` を開く。ヘッドレスの Chromium では `--use-gl=angle --use-angle=swiftshader` を付けると WebGL が動く（FPS は 2〜3 しか出ないので、動きの速さは本物の端末で見る）。

## 7. ゲーム固有の決まり

- プレイモードは「がたす」（基本）と「雲紅亭珍光」の 2 種。2 人は途中で別れて別行動になり、それぞれの行動が相手の展開を変えるマルチエンディング。
- 能力は装備で変わる（靴・服・アクセサリー・お守り。移動速度・防御・体力・残機）。初期装備はノーマル。
- 敵は研究施設で極秘に研究されていた「サイレントキメラ ちくわ君」（おでん横丁とつながりのある施設）。
- 1 回のプレイは 45〜70 分。PC とスマホの両方。
- 2人の人物像（2026-12-10 開発者の指定。やりとりにクスッと笑える要素を入れる）：がたす＝さえない眼鏡の男性・ひょろっとして猫背（持病のため）・賢い・物音をあまり立てない・オタク。雲紅亭珍光（ちんこう）＝恰幅の良い男性（格闘技経験者）・なぜかふんどし姿（性的ないやらしさはない）・パワー系・物音を立てやすい・寮に 1 人はいるだるい先輩系。2人とも親友・異常独身者・女性耐性なし・童貞。
- タイトルは「サイレント夜」に決定（2026-12-13 開発者。（仮）をはずした）。サブタイトルは「HOLY KNIGHT」（2026-12-13。最初は SAKENOMI TARINIGHT だった）（タイトル画面の `h1 .sub`、`<title>`・`og:title` にも付ける）。

## 8. 残りのタスク

`claude/未実装タスク.md`。いちばん優先：開発者の感想しだい（4 フロアの手ごたえ・地上の階の明るさ）。広告での復活は、広告を出すと決まってから。
