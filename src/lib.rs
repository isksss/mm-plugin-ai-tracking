pub mod export;
pub mod tracking;

use std::sync::atomic::{AtomicBool, Ordering};

static INITIALIZED: AtomicBool = AtomicBool::new(false);

pub struct AiTrackingPlugin;

impl AiTrackingPlugin {
    pub fn metadata() -> String {
        r#"{"name":"ai-tracking","version":"1.0.0","type":"utility","api_version":"1","category":"utility","capabilities":["face_tracking","person_tracking","object_tracking","auto_crop","auto_wipe","keyframe_export","offline"]}"#.to_string()
    }

    pub fn initialize() {
        INITIALIZED.store(true, Ordering::SeqCst);
    }

    pub fn shutdown() {
        INITIALIZED.store(false, Ordering::SeqCst);
    }

    pub fn is_initialized() -> bool {
        INITIALIZED.load(Ordering::SeqCst)
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn initialize() {
    AiTrackingPlugin::initialize();
}

#[unsafe(no_mangle)]
pub extern "C" fn shutdown() {
    AiTrackingPlugin::shutdown();
}

#[cfg(test)]
mod tests {
    use super::AiTrackingPlugin;

    #[test]
    fn metadata_contains_plugin_identity() {
        let metadata = AiTrackingPlugin::metadata();

        assert!(metadata.contains(r#""name":"ai-tracking""#));
        assert!(metadata.contains(r#""version":"1.0.0""#));
        assert!(metadata.contains(r#""category":"utility""#));
        assert!(metadata.contains("face_tracking"));
        assert!(metadata.contains("offline"));
    }

    #[test]
    fn lifecycle_updates_initialized_state() {
        AiTrackingPlugin::shutdown();
        assert!(!AiTrackingPlugin::is_initialized());

        AiTrackingPlugin::initialize();
        assert!(AiTrackingPlugin::is_initialized());

        AiTrackingPlugin::shutdown();
        assert!(!AiTrackingPlugin::is_initialized());
    }
}
