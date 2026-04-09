use std::fs;
use std::io::ErrorKind;
use std::path::Path;

use crate::error::AppResult;

use super::PlatformFileOps;

#[derive(Debug, Default)]
pub struct LinuxFileOps;

impl PlatformFileOps for LinuxFileOps {
    fn move_file(&self, source: &Path, destination: &Path) -> AppResult<()> {
        if let Some(parent) = destination.parent() {
            fs::create_dir_all(parent)?;
        }

        match fs::rename(source, destination) {
            Ok(()) => Ok(()),
            Err(error) if error.raw_os_error() == Some(18) => {
                fs::copy(source, destination)?;
                fs::remove_file(source)?;
                Ok(())
            }
            Err(error) if error.kind() == ErrorKind::AlreadyExists => Ok(()),
            Err(error) => Err(error.into()),
        }
    }

    fn copy_file(&self, source: &Path, destination: &Path) -> AppResult<()> {
        if let Some(parent) = destination.parent() {
            fs::create_dir_all(parent)?;
        }

        fs::copy(source, destination)?;
        Ok(())
    }

    fn delete_file(&self, path: &Path) -> AppResult<()> {
        fs::remove_file(path)?;
        Ok(())
    }
}
