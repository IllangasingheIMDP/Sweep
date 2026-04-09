use std::path::{Path, PathBuf};

use crate::error::AppResult;

pub fn normalize_path(path: &Path) -> AppResult<PathBuf> {
    let absolute = if path.is_absolute() {
        path.to_path_buf()
    } else {
        std::env::current_dir()?.join(path)
    };

    match absolute.canonicalize() {
        Ok(path) => Ok(path),
        Err(_) => Ok(absolute),
    }
}
