# make-movie Core Integration

Core integration is tracked in the `isksss/make-movie` repository.

- Issue: https://github.com/isksss/make-movie/issues/333

## Issue Command

```bash
gh issue create \
  --repo isksss/make-movie \
  --title "feat(plugin): add generic tracking result integration" \
  --body-file /tmp/mm-plugin-ai-tracking-core-issue.md
```

## Requested Direction

- Do not add an `ai-tracking` specific Core API.
- Add a generic path for applying external analysis results to layer animation and crop.
- Keep `plugin-api/plugin.wit` unchanged for v1.
- Reuse existing Project/TOML `animations` and `crop`.
- Choose names and data shapes that can later support pose, hand, object, and scene analysis.
- Start with a small Tauri command that applies an already produced analysis result.
- Keep OpenCV.js/WASM execution in GUI Worker for v1.
- Treat OpenCV inside Wasmtime Plugin as a separate follow-up investigation.

## Acceptance Criteria

- External analysis result can generate `x` and `y` keyframes.
- Crop keyframes can be generated.
- The result schema is reusable beyond face/person/object tracking.
- Existing load/save/render/plugin install behavior remains unchanged.
- TOML round trip preserves generated animations.
