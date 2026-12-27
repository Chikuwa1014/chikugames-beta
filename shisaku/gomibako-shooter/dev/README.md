# 作るための道具（公開されない）

- `test.cjs`：遊びのテスト。`python3 -m http.server 8770`（リポジトリ直下）→ `node shisaku/gomibako-shooter/dev/test.cjs`。組の番号（1〜4）を付けると 1 組だけ。
- `blender/`：モデルを作るスクリプト（Blender の Python `bpy` 5.3.1）。
  - `sh build.sh`：全部作る（4 コアで約 8 分）。`sh build.sh 3 5`：街 3 と 5 だけ。Blender の Python は環境変数 `BLENDER_PY`、同時に動かす数は `JOBS`。
  - `kit.py` 形・材質・焼き込み（1 ファイル＝絵 1 組）、`cans.py` ゴミ箱とアイテム、`hero.py` ちくわくん・障害物、`city.py` 街 10 種類、`signs.py` 看板の絵、`roads.py` 道の絵（`python roads.py ../../assets/road`）。
  - 看板の文字は OFL の書体（Dela Gothic One・Reggae One・Yuji Syuku・RocknRoll One・Potta One）を絵に焼いたもの。書体のファイルは入れていない。作り直すときは npm の `@fontsource/*` から取り、日本語と英数字を 1 つにまとめた ttf を `GOMI_FONTS` のフォルダに置く。
  - 向き：Blender の +Y が進む向き（glTF の −Z）。建物の正面は −Y。街のノード名は `b_` 建物、`p_` 道ばたの小物、`f_` 遠くの大きな物、`g_arch` 道をまたぐ門、`s_` 宇宙に浮く物。
