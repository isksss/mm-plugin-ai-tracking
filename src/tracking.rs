#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TrackingMode {
    Face,
    Person,
    Object,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TrackingBind {
    None,
    Wipe,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct TargetRect {
    pub x: f32,
    pub y: f32,
    pub width: f32,
    pub height: f32,
}

impl TargetRect {
    pub fn center_x(self) -> f32 {
        self.x + self.width / 2.0
    }

    pub fn center_y(self) -> f32 {
        self.y + self.height / 2.0
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct TrackingSettings {
    pub mode: TrackingMode,
    pub smoothing: f32,
    pub interval: u32,
    pub auto_crop: bool,
    pub bind: TrackingBind,
    pub target: Option<TargetRect>,
}

impl Default for TrackingSettings {
    fn default() -> Self {
        Self {
            mode: TrackingMode::Face,
            smoothing: 0.7,
            interval: 1,
            auto_crop: false,
            bind: TrackingBind::None,
            target: None,
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct TrackingFrame {
    pub frame_index: u64,
    pub time: f64,
    pub bbox: TargetRect,
    pub confidence: f32,
}

#[derive(Debug, Clone, PartialEq)]
pub struct TrackingResult {
    pub mode: TrackingMode,
    pub source_width: u32,
    pub source_height: u32,
    pub fps: f32,
    pub frames: Vec<TrackingFrame>,
}
