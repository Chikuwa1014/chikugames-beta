# Blender（bpy）でのモデル作り（サイレント夜の小物・塊）

Claude の環境（Ubuntu・Python 3.13）で、GUI なしで GLB を作る。コンテナは消えるので、毎回入れ直す。

1. `sh dev/blender/setup.sh`（pip の `bpy` 5.3.1 を `/tmp/bl/bvenv` に入れる。約15秒）
2. `/tmp/bl/bvenv/bin/python dev/blender/props.py <出力フォルダ>`：ロッカー・金庫・ヒューズ・鍵 3 本（`locker`・`safe`・`fuse`・`key_*`.glb と確認の絵）
3. `/tmp/bl/bvenv/bin/python dev/blender/gore.py <出力フォルダ>`：赤黒い塊 `blob_a/b/c.glb`
3b. `/tmp/bl/bvenv/bin/python dev/blender/b2.py <出力フォルダ>`（`ONLY=pod_full` などで 1 つだけ）：地下2階の置き物（冷凍ポッド・冷凍コンテナ・箱・端末・サーバーラック・標本槽の台座・拘束台・天井の配管・除染室のノズルと床の排水。使い方は `js/game.js` の「地下2階の置き物」）
3c. `/tmp/bl/bvenv/bin/python dev/blender/b1.py <出力フォルダ>`（`ONLY=ctable` などで 1 つだけ）：地下1階の置き物（白い樹脂・アルミ・青いアクセント＋うすいほこりと小さな血のあと。エレベーター扉・ちくわの模型の台座・会議室の机といす・ホワイトボード・クリーンルームの作業台・ロボットアーム 3 分割・展示ケースの台・操作盤・キャビネット・机と PC・白いロッカー・階段。使い方は `js/game.js` の「地下1階」）
4. できた GLB（必要な物）を `assets/models/` に置く。`key_rust`・`key_lab` は、まだゲームで使っていない。

決まり：単位 m、床が Z=0、正面は Blender の -Y（glTF では +Z）。画像なしの PBR（さび・汚れは画像に焼いて JPEG で GLB に入れる）。ゲームでの置き方は `js/game.js` の `placeGLB` と `js/gore.js`。
質感のテイスト（2026-12-10 の指示）：灰色の塗装＋縦のすじ汚れ＋縁の塗装はがれ＋法線の凹凸。金庫は黒灰色の耐火金庫型で数字パッド。
