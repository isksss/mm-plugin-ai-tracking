# mm-plugin-ai-tracking

make-movie 用の AI Tracking Plugin。

Face / Person / Object Tracking の結果から、動画編集用の keyframe と crop keyframe を生成する。v1 は完全ローカル・オフライン動作を前提にし、OpenAI / Gemini / Claude などの AI API は利用しない。

## 方針

- Plugin repo では Core に依存しない内部実装を先行する。
- make-movie Core 連携は `isksss/make-movie` 側の独立 issue で追従する。
  - https://github.com/isksss/make-movie/issues/333
- 現行 make-movie ABI は `metadata` / `initialize` / `shutdown` のみ維持する。
- OpenCV は二段階構成にする。
  - v1: OpenCV.js/WASM を GUI Worker 側で実行する。
  - v1.1 以降: Wasmtime Plugin 内で OpenCV WASM を実行できるか検証する。

## Plugin 内部実装

この repository では次を実装する。

- Rust/WASM Plugin scaffold。
- `plugin.toml` と `wit/plugin.wit`。
- Plugin metadata。
- Tracking result の内部型。
- Tracking result から make-movie 互換の export 形式への変換。
- OpenCV.js Worker による face / person / object tracking。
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
npm run test:js
bash scripts/build.sh
```

任意の OpenCV.js build で runtime smoke を実行する場合:

```bash
npm run smoke:opencv -- /path/to/opencv.js
npm run smoke:opencv -- /path/to/opencv.js /path/to/haarcascade_frontalface_default.xml
```

## OpenCV.js Worker

`web/opencv-tracker-worker.js` は OpenCV.js と OpenCV.js が読み込む `.wasm` を利用してブラウザ Worker 内で tracking を実行する。

OpenCV.js は repository には同梱しない。make-movie GUI 側で `opencv.js` と `opencv_js.wasm` を配布し、Worker 初期化時に `opencvJsUrl` を渡す。

配布物は `bash scripts/build.sh` で生成する。

```text
dist/
├── ai-tracking.wasm
└── web/
    ├── opencv-tracker-client.js
    ├── opencv-tracker-core.js
    ├── opencv-tracker-worker.js
    └── keyframe-export.js
```

必要な OpenCV.js build module:

- `imgproc`: grayscale conversion, template matching。
- `objdetect`: face/person cascade or HOG。
- `video`: KCF/CSRT を将来使う場合。

Worker message:

```js
worker.postMessage({
  id: 1,
  type: "init",
  opencvJsUrl: "/opencv/opencv.js",
  cascades: {
    face: {
      path: "haarcascade_frontalface_default.xml",
      url: "/opencv/haarcascade_frontalface_default.xml"
    }
  }
});

worker.postMessage({
  id: 2,
  type: "track",
  request: {
    mode: "face",
    fps: 30,
    sourceWidth: 1920,
    sourceHeight: 1080,
    interval: 3,
    faceCascadePath: "haarcascade_frontalface_default.xml",
    frames: [
      { frameIndex: 0, imageData }
    ]
  }
});
```

Object tracking は初期 `target` rectangle を template として OpenCV.js `matchTemplate` で追跡する。Person tracking は OpenCV.js build に `HOGDescriptor` がある場合は HOG を使い、なければ `bodyCascadePath` を指定した cascade tracking に fallback する。

OpenCV 公式 docs では、prebuilt `opencv.js` は `https://docs.opencv.org/{VERSION}/opencv.js` から取得できる。`4.x` は最新 4 系 build を指す。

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
