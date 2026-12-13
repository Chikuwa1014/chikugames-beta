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
4. できた GLB（必要な物）を `assets/models/` に置く。`key_rust`・`key_lab` は、まだゲームで使っていない。

決まり：単位 m、床が Z=0、正面は Blender の -Y（glTF では +Z）。画像なしの PBR（さび・汚れは画像に焼いて JPEG で GLB に入れる）。ゲームでの置き方は `js/game.js` の `placeGLB` と `js/gore.js`。
質感のテイスト（2026-12-10 の指示）：灰色の塗装＋縦のすじ汚れ＋縁の塗装はがれ＋法線の凹凸。金庫は黒灰色の耐火金庫型で数字パッド。
