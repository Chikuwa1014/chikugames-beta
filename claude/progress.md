
## プレイ回数カウンター（2026-12-17）
- 許可：β で実装・開発に公開まで（数え方は「開くたびに 1 回。同じタブの再読み込みは数えない」）
- D1 `chikuwa-debug` に `play_counts`（env・game・day（日本時間）・n）を作成。β は `env='beta'`
- `worker/index.js` に `/<フォルダ>/play`（POST のみ・`<フォルダ>/index.html` があるゲームだけ）、`wrangler.jsonc` に D1 と `PLAY_ENV`
- `common/v1/core.js` の `CG.init()` から 1 回送る（`CG.countPlay`）
- 確かめた：worker のモック（204/405/404）、SQLite で UPSERT、Playwright で「開く 1 回・再読み込み 0・新しいタブ 1」、ページのエラーなし
- 残り：push 後の本番で D1 に記録されるか確認 → OK なら号口へ（指示待ち）
