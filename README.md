# mm-plugin-ai-tracking

make-movie 用の AI Tracking Plugin。

Face / Person / Object Tracking の結果から、動画編集用の keyframe と crop keyframe を生成する。v1 は完全ローカル・オフライン動作を前提にし、OpenAI / Gemini / Claude などの AI API は利用しない。

## 方針

- Plugin repo では Core に依存しない内部実装を先行する。
- make-movie Core 連携は `isksss/make-movie` 側の独立 issue で追従する。
  - https://github.com/isksss/make-movie/issues/333
- 現行 make-movie ABI は `metadata` / `initialize` / `shutdown` のみ維持する。
- OpenCV は二段階構成にする。
  - v1: OpenCV.js/WASM を GUI Worker 側で実行する想定。
  - v1.1 以降: Wasmtime Plugin 内で OpenCV WASM を実行できるか検証する。

## Plugin 内部実装

この repository では次を実装する。

- Rust/WASM Plugin scaffold。
- `plugin.toml` と `wit/plugin.wit`。
- Plugin metadata。
- Tracking result の内部型。
- Tracking result から make-movie 互換の export 形式への変換。
- `smoothing`, `interval`, `auto_crop`, object target validation。
- docs と tests。

生成対象 property:

- `x`
- `y`
- `scale`
- `crop_x`
- `crop_y`
- `crop_width`
- `crop_height`

## Core 連携

Core 側には最小変更で、かつ今後の拡張性を妨げない汎用機能として追従してもらう。

希望内容:

- `ai-tracking` 専用 API にしない。
- 外部解析結果を layer animation / crop に適用する汎用機能として設計する。
- v1 では `plugin-api/plugin.wit` を破壊的変更しない。
- 既存 Project/TOML schema の `animations` と `crop` を再利用する。
- 将来の pose / hand / object / scene analysis に流用できる名前と schema にする。
- Tauri/GUI は最初は「解析結果を適用する command」の追加に留める。

Issue 作成コマンド:

```bash
gh issue create \
  --repo isksss/make-movie \
  --title "feat(plugin): add generic tracking result integration" \
  --body-file /tmp/mm-plugin-ai-tracking-core-issue.md
```

## 開発

```bash
cargo fmt --check
cargo test
cargo build --release --target wasm32-unknown-unknown
```

## Repository 構成

```text
mm-plugin-ai-tracking/
├── src/
├── docs/
├── tests/
├── models/
├── wit/
├── plugin.toml
├── Cargo.toml
└── README.md
```
