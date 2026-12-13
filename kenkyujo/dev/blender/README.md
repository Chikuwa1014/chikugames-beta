# Blender（bpy）でのモデル作り（サイレント夜の小物・塊）

Claude の環境（Ubuntu・Python 3.13）で、GUI なしで GLB を作る。コンテナは消えるので、毎回入れ直す。

1. `sh dev/blender/setup.sh`（pip の `bpy` 5.3.1 を `/tmp/bl/bvenv` に入れる。約15秒）
2. `/tmp/bl/bvenv/bin/python dev/blender/props.py <出力フォルダ>`：ロッカー・金庫・ヒューズ・鍵 3 本（`locker`・`safe`・`fuse`・`key_*`.glb と確認の絵）
3. `/tmp/bl/bvenv/bin/python dev/blender/gore.py <出力フォルダ>`：赤黒い塊 `blob_a/b/c.glb`
3b. `/tmp/bl/bvenv/bin/python dev/blender/b2.py <出力フォルダ>`（`ONLY=pod_full` などで 1 つだけ）：地下2階の置き物（冷凍ポッド・冷凍コンテナ・箱・端末・サーバーラック・標本槽の台座・拘束台・天井の配管・除染室のノズルと床の排水。使い方は `js/game.js` の「地下2階の置き物」）
3c. `/tmp/bl/bvenv/bin/python dev/blender/b1.py <出力フォルダ>`（`ONLY=ctable` などで 1 つだけ）：地下1階の置き物（白い樹脂・アルミ・青いアクセント＋うすいほこりと小さな血のあと。エレベーター扉・ちくわの模型の台座・会議室の机といす・ホワイトボード・クリーンルームの作業台・ロボットアーム 3 分割・展示ケースの台・操作盤・キャビネット・机と PC・白いロッカー・階段。使い方は `js/game.js` の「地下1階」）
3d. `/tmp/bl/bvenv/bin/python dev/blender/f1.py <出力フォルダ>`（`ONLY=reception` などで 1 つだけ。約 2.5 分。確認の絵は `f1_sheet0/1.png`）：地上1階の置き物（明るい木目・クリーム色の大理石風・黒い革・真ちゅう色＋うっすらほこりと少しの血。受付・観葉植物 2 種・ソファ・ローテーブル・額縁・事務机・総務の机・クリーム色のロッカー・2階への階段・バリケード・下り階段の穴・監視台・制御盤・警備室の机・非常口の枠）。木目・大理石の下地は `b1.clean_bake` の `colfn`。使い方は `js/game.js` の「地上1階」
3e. `/tmp/bl/bvenv/bin/python dev/blender/doors.py <出力フォルダ>`（`ONLY=door_b3` などで 1 つだけ。確認の絵は `doors_sheet0/1.png`）：全フロアの扉（`door_b3` さびた鉄・`door_b2` 灰色の鉄扉・`door_b2_cargo` 搬出用エレベーターの扉・`door_b1` 白い樹脂・`door_b1_glass` 会議室のガラス扉の枠と取っ手・`door_f1` 木目・`door_f1_exit` 非常口）・扉の枠 `frame_b3/b2/b1/f1`・地下3階の非常階段 `stairs_b3`・地下2階のエレベーターの中 `elev_b2`。扉はちょうつがい側の端が原点（Blender の +X は Babylon で −X なので、ゲームでは `DOOR_RY = π` で hinge の子にする。使い方は `js/game.js` の `instGLB`）
3f. `/tmp/bl/bvenv/bin/python dev/blender/cardboard.py <出力フォルダ>`（`ONLY=cardboard_a` などで 1 つだけ）：倉庫の段ボール箱 2 種（`cardboard_a` ガムテープ・マーク・ラベルつきのふつうの箱／`cardboard_b` 湿って黒ずみ、角がへこみ、ふたが浮いた箱。幅.78×奥行.48×高さ.58。クラフト紙の質感を画像に焼く）。使い方は `js/game.js` の「倉庫：ロッカー・棚」（横 2 × 3 段 = 6 個で 1 山、3 山で 18 個）
3g. `/tmp/bl/bvenv/bin/python dev/blender/stairwell.py <出力フォルダ>`（`ONLY=stairwell_1f` などで 1 つだけ。確認の絵は `preview_stairwell_*_p.png`）：階段室（折り返し階段。コンクリートの壁・段のふちの滑り止め・丸いパイプの手すり）。`stairwell_1f`（地上1階。下りの穴・踊り場・戻りの段と、上りの階段（2階側の踊り場）、防火扉の枠と壁にそって開いた扉、非常灯。原点＝部屋の中心）・`stairwell_b1`（地下1階の「地上への階段」。上りの 2 つの階段と踊り場。原点＝(28, -72)）・`lamp_stair`（蛍光灯。管は mat_tube_glow）・`exit_light`（緑の誘導灯。走る人の絵は PIL で自作）・`extinguisher`（消火器）。部品は「ゲーム座標のずれ」（`G(dx, dz, y)`。Blender の (x, y) ＝ (-dx, -dz)）で書く。コンクリートは numpy の画像を `cube_project` で貼る。使い方は `js/game.js` の「階段室」「地上への階段」
3h. `/tmp/bl/bvenv/bin/python dev/blender/decon_floor.py <出力フォルダ>`（約 30 秒。確認の絵は `preview_decon_floor_near/far/edge.png`）：除染室の床（5.6 角。原点＝部屋の中心）。ステンレスの排水グレーチング 3×3 枚（縦の板と横の棒に厚みがある実形状。隙間から暗い濡れた排水槽 z=.005 が見える）＋中央の丸い排水口（同心円とスポーク）＋外周の溝＋樹脂のふち（角に黄黒の警告しま）。ぬれ・薬品の黄緑のこびりつき・棒の交点のさび・排水口のそばの乾いた血は numpy で作った画像（色・法線・粗さ）に焼く（5 枚、約 440KB・3.6k 三角形）。上面は z=.014〜.023（ふちだけ .03）で、当たり判定は付けない。ゲームでは `placeGLB('decon_floor.glb', …, [grate])`（古い平らな板 `grate` は読めたら隠れる）。b2.py の一括には入れていない（古い `decon_floor` はやめた）。
3i. `/tmp/bl/bvenv/bin/python dev/blender/tanks.py <出力フォルダ>`（`ONLY=culture_tank_broken` または `ONLY=specimen_jar` で 1 つだけ。約 1 分。確認の絵は `preview_tank*.png`・`preview_jar*.png`）：培養液の緑の筒。`culture_tank_broken`（地下3階の培養室。鋼の台・上ぶた・配管・ホース・ゲージ・制御箱・タイロッド、うしろ半分が残って前の右がわが大きく割れたガラス、下がった緑の液、内がわの緑のすじとひび（画像）、床にこぼれた液とガラスの破片。原点＝槽の中心の床。割れた穴は Blender の −60° 向き）と `specimen_jar`（地下2階の標本槽。`tank_frame.glb` の台座の中に入るガラス・緑の液・メニスカス・泡の柱・何かわからない標本）。半透明の物は GLB に BLEND で入れ、描く順番と影は `js/game.js` の `glassOrder()` が決める（`alphaIndex`。液のうしろ → 泡 → 前の液 → 膜 → ガラス）。`mat_liquid`・`mat_spill` は緑に光り、ゲームが脈打たせる。
4. できた GLB（必要な物）を `assets/models/` に置く。`key_rust`・`key_lab` は、まだゲームで使っていない。

決まり：単位 m、床が Z=0、正面は Blender の -Y（glTF では +Z）。画像なしの PBR（さび・汚れは画像に焼いて JPEG で GLB に入れる）。ゲームでの置き方は `js/game.js` の `placeGLB` と `js/gore.js`。
質感のテイスト（2026-12-10 の指示）：灰色の塗装＋縦のすじ汚れ＋縁の塗装はがれ＋法線の凹凸。金庫は黒灰色の耐火金庫型で数字パッド。

3g. `/tmp/bl/bvenv/bin/python dev/blender/chikuwa_rig.py assets/models/chikuwa_kun.glb assets/models/chikuwa_kun_rig.glb <確認の絵のフォルダ>`（約 1 分。`NOPIC=1` で絵を省く、`VIDEO=<フォルダ>` で動画用のコマも書く）：ちくわ君に骨 25 本（背骨 5・あご 2・足 6×2・大きな管 6）と動き 4 つ（idle・walk・chase・catch）を付ける。重みは骨までの距離で自分で配る。β0.19.0 でゲームに組みこんだ（game.js の `enemyAnim`）。
