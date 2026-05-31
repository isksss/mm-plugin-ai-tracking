use mm_plugin_ai_tracking::export::{AnimatedProperty, ExportError, export_keyframes};
use mm_plugin_ai_tracking::tracking::{
    TargetRect, TrackingFrame, TrackingMode, TrackingResult, TrackingSettings,
};

fn frame(frame_index: u64, x: f32, y: f32, width: f32, height: f32) -> TrackingFrame {
    TrackingFrame {
        frame_index,
        time: 0.0,
        bbox: TargetRect {
            x,
            y,
            width,
            height,
        },
        confidence: 1.0,
    }
}

fn result(mode: TrackingMode, frames: Vec<TrackingFrame>) -> TrackingResult {
    TrackingResult {
        mode,
        source_width: 1920,
        source_height: 1080,
        fps: 30.0,
        frames,
    }
}

#[test]
fn face_result_exports_x_and_y_keyframes() {
    let settings = TrackingSettings {
        mode: TrackingMode::Face,
        smoothing: 0.0,
        ..TrackingSettings::default()
    };
    let export = export_keyframes(
        &result(
            TrackingMode::Face,
            vec![
                frame(0, 10.0, 20.0, 100.0, 80.0),
                frame(1, 20.0, 40.0, 100.0, 80.0),
            ],
        ),
        &settings,
    )
    .expect("face keyframes are exported");

    assert_eq!(export.animations[0].property, AnimatedProperty::X);
    assert_eq!(export.animations[0].keyframes[0].value, 60.0);
    assert_eq!(export.animations[0].keyframes[1].value, 70.0);
    assert_eq!(export.animations[1].property, AnimatedProperty::Y);
    assert_eq!(export.animations[1].keyframes[0].value, 60.0);
    assert_eq!(export.animations[1].keyframes[1].value, 80.0);
}

#[test]
fn interval_samples_every_n_frames() {
    let settings = TrackingSettings {
        mode: TrackingMode::Face,
        interval: 3,
        smoothing: 0.0,
        ..TrackingSettings::default()
    };
    let export = export_keyframes(
        &result(
            TrackingMode::Face,
            vec![
                frame(0, 0.0, 0.0, 10.0, 10.0),
                frame(1, 10.0, 0.0, 10.0, 10.0),
                frame(2, 20.0, 0.0, 10.0, 10.0),
                frame(3, 30.0, 0.0, 10.0, 10.0),
            ],
        ),
        &settings,
    )
    .expect("sampled keyframes are exported");

    assert_eq!(export.animations[0].keyframes.len(), 2);
    assert_eq!(export.animations[0].keyframes[0].value, 5.0);
    assert_eq!(export.animations[0].keyframes[1].value, 35.0);
}

#[test]
fn smoothing_changes_following_keyframes() {
    let unsmoothed = TrackingSettings {
        mode: TrackingMode::Face,
        smoothing: 0.0,
        ..TrackingSettings::default()
    };
    let smoothed = TrackingSettings {
        mode: TrackingMode::Face,
        smoothing: 0.5,
        ..TrackingSettings::default()
    };
    let tracking_result = result(
        TrackingMode::Face,
        vec![
            frame(0, 0.0, 0.0, 10.0, 10.0),
            frame(1, 100.0, 0.0, 10.0, 10.0),
        ],
    );

    let unsmoothed_export =
        export_keyframes(&tracking_result, &unsmoothed).expect("unsmoothed export");
    let smoothed_export = export_keyframes(&tracking_result, &smoothed).expect("smoothed export");

    assert_eq!(unsmoothed_export.animations[0].keyframes[1].value, 105.0);
    assert_eq!(smoothed_export.animations[0].keyframes[1].value, 55.0);
}

#[test]
fn auto_crop_exports_crop_properties() {
    let settings = TrackingSettings {
        mode: TrackingMode::Person,
        smoothing: 0.0,
        auto_crop: true,
        ..TrackingSettings::default()
    };
    let export = export_keyframes(
        &result(
            TrackingMode::Person,
            vec![frame(0, 760.0, 240.0, 400.0, 600.0)],
        ),
        &settings,
    )
    .expect("crop keyframes are exported");

    let properties: Vec<AnimatedProperty> = export
        .animations
        .iter()
        .map(|animation| animation.property)
        .collect();

    assert!(properties.contains(&AnimatedProperty::CropX));
    assert!(properties.contains(&AnimatedProperty::CropY));
    assert!(properties.contains(&AnimatedProperty::CropWidth));
    assert!(properties.contains(&AnimatedProperty::CropHeight));
}

#[test]
fn object_mode_requires_target() {
    let settings = TrackingSettings {
        mode: TrackingMode::Object,
        smoothing: 0.0,
        target: None,
        ..TrackingSettings::default()
    };
    let error = export_keyframes(
        &result(TrackingMode::Object, vec![frame(0, 10.0, 20.0, 30.0, 40.0)]),
        &settings,
    )
    .expect_err("object target is required");

    assert_eq!(error, ExportError::MissingObjectTarget);
}

#[test]
fn empty_frames_return_error() {
    let settings = TrackingSettings::default();
    let error = export_keyframes(&result(TrackingMode::Face, vec![]), &settings)
        .expect_err("empty frames are rejected");

    assert_eq!(error, ExportError::EmptyFrames);
}
