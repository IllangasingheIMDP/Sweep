use std::path::Path;

use crate::error::{AppError, AppResult};

use super::PlatformFileOps;

#[derive(Debug, Default)]
pub struct WindowsFileOps;

impl PlatformFileOps for WindowsFileOps {
    fn move_file(&self, _source: &Path, _destination: &Path) -> AppResult<()> {
        Err(AppError::Unsupported(
            "windows file operations are not implemented in Sweep v1".into(),
        ))
    }

    fn copy_file(&self, _source: &Path, _destination: &Path) -> AppResult<()> {
        Err(AppError::Unsupported(
            "windows file operations are not implemented in Sweep v1".into(),
        ))
    }

    fn delete_file(&self, _path: &Path) -> AppResult<()> {
        Err(AppError::Unsupported(
            "windows file operations are not implemented in Sweep v1".into(),
        ))
    }
}
