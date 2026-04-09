use std::{
    fs,
    path::Path,
    time::{Duration, SystemTime},
};

use regex::Regex;

use crate::{
    error::AppResult,
    models::{Condition, Rule},
};

#[derive(Debug, Clone)]
pub struct FileContext {
    pub file_name: String,
    pub stem: String,
    pub extension: String,
    pub size_bytes: u64,
    pub modified_at: SystemTime,
}

impl FileContext {
    pub fn from_path(path: &Path) -> AppResult<Self> {
        let metadata = fs::metadata(path)?;
        let file_name = path
            .file_name()
            .map(|name| name.to_string_lossy().into_owned())
            .unwrap_or_default();
        let stem = path
            .file_stem()
            .map(|name| name.to_string_lossy().into_owned())
            .unwrap_or_default();
        let extension = path
            .extension()
            .map(|name| name.to_string_lossy().into_owned())
            .unwrap_or_default();

        Ok(Self {
            file_name,
            stem,
            extension,
            size_bytes: metadata.len(),
            modified_at: metadata.modified()?,
        })
    }
}

pub fn matches_rule(path: &Path, rule: &Rule) -> AppResult<bool> {
    let context = FileContext::from_path(path)?;
    rule.conditions
        .iter()
        .try_fold(true, |acc, condition| Ok(acc && matches_condition(&context, condition)?))
}

pub fn matches_condition(context: &FileContext, condition: &Condition) -> AppResult<bool> {
    let result = match condition {
        Condition::ExtensionEquals(value) => {
            normalize_extension(&context.extension) == normalize_extension(value)
        }
        Condition::NameContains(value) => context
            .file_name
            .to_lowercase()
            .contains(&value.to_lowercase()),
        Condition::NameStartsWith(value) => context
            .file_name
            .to_lowercase()
            .starts_with(&value.to_lowercase()),
        Condition::RegexMatch(pattern) => Regex::new(pattern)?.is_match(&context.file_name),
        Condition::SizeGreaterThanBytes(value) => context.size_bytes > *value,
        Condition::SizeLessThanBytes(value) => context.size_bytes < *value,
        Condition::ModifiedBeforeDays(days) => {
            let age = SystemTime::now()
                .duration_since(context.modified_at)
                .unwrap_or(Duration::ZERO);
            age >= Duration::from_secs(u64::from(*days) * 24 * 60 * 60)
        }
    };

    Ok(result)
}

pub fn normalize_extension(value: &str) -> String {
    value.trim().trim_start_matches('.').to_lowercase()
}

#[cfg(test)]
mod tests {
    use std::{fs, thread, time::Duration};

    use tempfile::tempdir;

    use crate::models::{Action, Condition, Rule};

    use super::matches_rule;

    fn sample_rule(conditions: Vec<Condition>) -> Rule {
        Rule {
            id: 1,
            name: "Movies".into(),
            is_active: true,
            source_directory: ".".into(),
            priority: 1,
            require_delete_confirmation: false,
            conditions,
            actions: vec![Action::Delete],
            created_at: "2026-01-01T00:00:00Z".into(),
            updated_at: "2026-01-01T00:00:00Z".into(),
        }
    }

    #[test]
    fn matches_extension_and_prefix() {
        let temp = tempdir().unwrap();
        let path = temp.path().join("Sandman.S01E01.mp4");
        fs::write(&path, b"episode").unwrap();

        let rule = sample_rule(vec![
            Condition::ExtensionEquals("mp4".into()),
            Condition::NameStartsWith("Sandman.S01".into()),
        ]);

        assert!(matches_rule(&path, &rule).unwrap());
    }

    #[test]
    fn matches_modified_before_days() {
        let temp = tempdir().unwrap();
        let path = temp.path().join("archive.log");
        fs::write(&path, b"log").unwrap();

        thread::sleep(Duration::from_millis(15));

        let rule = sample_rule(vec![Condition::ModifiedBeforeDays(0)]);
        assert!(matches_rule(&path, &rule).unwrap());
    }
}
