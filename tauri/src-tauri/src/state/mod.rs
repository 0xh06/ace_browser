// ============================================================================
// ACE Browser - Application State
// Manages browser state, window management, and global settings
// ============================================================================

pub mod models;

use crate::contracts::*;
use std::sync::{Arc, RwLock};
use std::collections::HashMap;

/// Global application state
#[derive(Debug, Clone)]
pub struct AppState {
    pub settings: Arc<RwLock<HashMap<String, String>>>,
    pub profiles: Arc<RwLock<HashMap<String, WindowType>>>, // window_id -> window_type (normal/private)
}

impl Default for AppState {
    fn default() -> Self {
        Self {
            settings: Arc::new(RwLock::new(HashMap::new())),
            profiles: Arc::new(RwLock::new(HashMap::new())),
        }
    }
}

impl AppState {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn get_setting(&self, key: &str) -> Option<String> {
        self.settings.read().unwrap().get(key).cloned()
    }

    pub fn set_setting(&self, key: String, value: String) {
        self.settings.write().unwrap().insert(key, value);
    }

    pub fn get_profile(&self, window_id: &str) -> Option<WindowType> {
        self.profiles.read().unwrap().get(window_id).cloned()
    }

    pub fn set_profile(&self, window_id: String, profile: WindowType) {
        self.profiles.write().unwrap().insert(window_id, profile);
    }
}