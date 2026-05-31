use crate::tracking::{TargetRect, TrackingMode, TrackingResult, TrackingSettings};

pub const MIN_CONFIDENCE: f32 = 0.0;

#[derive(Debug, Clone, PartialEq)]
pub struct KeyframeExport {
    pub animations: Vec<ExportAnimation>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct ExportAnimation {
    pub property: AnimatedProperty,
    pub easing: Easing,
    pub keyframes: Vec<ExportKeyframe>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AnimatedProperty {
    X,
    Y,
    Scale,
    CropX,
    CropY,
    CropWidth,
    CropHeight,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Easing {
    Linear,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct ExportKeyframe {
    pub time: f64,
    pub value: f32,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ExportError {
    EmptyFrames,
    InvalidInterval,
    InvalidSmoothing,
    InvalidSourceSize,
    ModeMismatch,
    MissingObjectTarget,
}

pub fn export_keyframes(
    result: &TrackingResult,
    settings: &TrackingSettings,
) -> Result<KeyframeExport, ExportError> {
    validate(result, settings)?;

    let sampled = sampled_boxes(result, settings);
    if sampled.is_empty() {
        return Err(ExportError::EmptyFrames);
    }

    let smoothed = smooth_boxes(&sampled, settings.smoothing);
    let mut animations = vec![
        animation(
            AnimatedProperty::X,
            smoothed
                .iter()
                .map(|(time, bbox)| ExportKeyframe {
                    time: *time,
                    value: bbox.center_x(),
                })
                .collect(),
        ),
        animation(
            AnimatedProperty::Y,
            smoothed
                .iter()
                .map(|(time, bbox)| ExportKeyframe {
                    time: *time,
                    value: bbox.center_y(),
                })
                .collect(),
        ),
    ];

    if matches!(settings.mode, TrackingMode::Person | TrackingMode::Object) {
        animations.push(animation(
            AnimatedProperty::Scale,
            smoothed
                .iter()
                .map(|(time, bbox)| ExportKeyframe {
                    time: *time,
                    value: scale_for_bbox(*bbox, result.source_width, result.source_height),
                })
                .collect(),
        ));
    }

    if settings.auto_crop {
        animations.extend(crop_animations(
            &smoothed,
            result.source_width,
            result.source_height,
        ));
    }

    Ok(KeyframeExport { animations })
}

fn validate(result: &TrackingResult, settings: &TrackingSettings) -> Result<(), ExportError> {
    if result.frames.is_empty() {
        return Err(ExportError::EmptyFrames);
    }
    if settings.interval == 0 {
        return Err(ExportError::InvalidInterval);
    }
    if !(0.0..=1.0).contains(&settings.smoothing) {
        return Err(ExportError::InvalidSmoothing);
    }
    if result.source_width == 0 || result.source_height == 0 || result.fps <= 0.0 {
        return Err(ExportError::InvalidSourceSize);
    }
    if result.mode != settings.mode {
        return Err(ExportError::ModeMismatch);
    }
    if settings.mode == TrackingMode::Object && settings.target.is_none() {
        return Err(ExportError::MissingObjectTarget);
    }
    Ok(())
}

fn sampled_boxes(result: &TrackingResult, settings: &TrackingSettings) -> Vec<(f64, TargetRect)> {
    result
        .frames
        .iter()
        .filter(|frame| frame.frame_index % u64::from(settings.interval) == 0)
        .filter(|frame| frame.confidence >= MIN_CONFIDENCE)
        .map(|frame| {
            let time = if frame.time > 0.0 {
                frame.time
            } else {
                frame.frame_index as f64 / f64::from(result.fps)
            };
            (time, frame.bbox)
        })
        .collect()
}

fn smooth_boxes(frames: &[(f64, TargetRect)], smoothing: f32) -> Vec<(f64, TargetRect)> {
    let mut smoothed = Vec::with_capacity(frames.len());
    let mut previous: Option<TargetRect> = None;

    for (time, bbox) in frames {
        let next = match previous {
            Some(previous) => TargetRect {
                x: exponential_average(previous.x, bbox.x, smoothing),
                y: exponential_average(previous.y, bbox.y, smoothing),
                width: exponential_average(previous.width, bbox.width, smoothing),
                height: exponential_average(previous.height, bbox.height, smoothing),
            },
            None => *bbox,
        };
        previous = Some(next);
        smoothed.push((*time, next));
    }

    smoothed
}

fn exponential_average(previous: f32, current: f32, smoothing: f32) -> f32 {
    previous * smoothing + current * (1.0 - smoothing)
}

fn animation(property: AnimatedProperty, keyframes: Vec<ExportKeyframe>) -> ExportAnimation {
    ExportAnimation {
        property,
        easing: Easing::Linear,
        keyframes,
    }
}

fn scale_for_bbox(bbox: TargetRect, source_width: u32, source_height: u32) -> f32 {
    let source_area = source_width as f32 * source_height as f32;
    let bbox_area = (bbox.width * bbox.height).max(1.0);
    (source_area / bbox_area).sqrt().max(1.0)
}

fn crop_animations(
    frames: &[(f64, TargetRect)],
    source_width: u32,
    source_height: u32,
) -> Vec<ExportAnimation> {
    let crops: Vec<(f64, TargetRect)> = frames
        .iter()
        .map(|(time, bbox)| (*time, crop_for_bbox(*bbox, source_width, source_height)))
        .collect();

    vec![
        animation(
            AnimatedProperty::CropX,
            crops
                .iter()
                .map(|(time, crop)| ExportKeyframe {
                    time: *time,
                    value: crop.x,
                })
                .collect(),
        ),
        animation(
            AnimatedProperty::CropY,
            crops
                .iter()
                .map(|(time, crop)| ExportKeyframe {
                    time: *time,
                    value: crop.y,
                })
                .collect(),
        ),
        animation(
            AnimatedProperty::CropWidth,
            crops
                .iter()
                .map(|(time, crop)| ExportKeyframe {
                    time: *time,
                    value: crop.width,
                })
                .collect(),
        ),
        animation(
            AnimatedProperty::CropHeight,
            crops
                .iter()
                .map(|(time, crop)| ExportKeyframe {
                    time: *time,
                    value: crop.height,
                })
                .collect(),
        ),
    ]
}

fn crop_for_bbox(bbox: TargetRect, source_width: u32, source_height: u32) -> TargetRect {
    let source_width = source_width as f32;
    let source_height = source_height as f32;
    let target_aspect = 9.0 / 16.0;
    let mut crop_height = source_height;
    let mut crop_width = crop_height * target_aspect;

    if crop_width > source_width {
        crop_width = source_width;
        crop_height = crop_width / target_aspect;
    }

    let center_x = bbox.center_x();
    let center_y = bbox.center_y();
    let max_x = (source_width - crop_width).max(0.0);
    let max_y = (source_height - crop_height).max(0.0);

    TargetRect {
        x: (center_x - crop_width / 2.0).clamp(0.0, max_x),
        y: (center_y - crop_height / 2.0).clamp(0.0, max_y),
        width: crop_width,
        height: crop_height,
    }
}
