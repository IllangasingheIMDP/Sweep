use std::path::Path;

use crate::error::{AppError, AppResult};

#[cfg(target_os = "linux")]
pub mod linux;
#[cfg(target_os = "windows")]
pub mod windows;

pub trait PlatformFileOps: Send + Sync {
    fn move_file(&self, source: &Path, destination: &Path) -> AppResult<()>;
    fn copy_file(&self, source: &Path, destination: &Path) -> AppResult<()>;
    fn delete_file(&self, path: &Path) -> AppResult<()>;
}

#[cfg(target_os = "linux")]
pub fn current() -> Box<dyn PlatformFileOps> {
    Box::new(linux::LinuxFileOps)
}

#[cfg(target_os = "windows")]
pub fn current() -> Box<dyn PlatformFileOps> {
    Box::new(windows::WindowsFileOps)
}

pub fn unsupported(action: &str) -> AppError {
    AppError::Unsupported(format!("{action} is not available in Sweep v1"))
}
