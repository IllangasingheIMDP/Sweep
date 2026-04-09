use std::path::{Path, PathBuf};

use walkdir::WalkDir;

use crate::{
    error::AppResult,
    models::{ManualScanPreview, PreviewPlanItem, Rule},
    router::select_matching_rule,
    util::normalize_path,
};

pub fn build_preview(folder_path: &Path, rules: &[Rule]) -> AppResult<ManualScanPreview> {
    let folder_path = normalize_path(folder_path)?;
    let mut total_files = 0usize;
    let mut matched_files = 0usize;
    let mut items = Vec::new();

    for entry in WalkDir::new(&folder_path).follow_links(false) {
        let entry = match entry {
            Ok(entry) => entry,
            Err(_) => continue,
        };

        if entry.file_type().is_symlink() || !entry.file_type().is_file() {
            continue;
        }

        total_files += 1;
        let path: PathBuf = entry.path().to_path_buf();

        if let Some(rule) = select_matching_rule(&path, rules)? {
            matched_files += 1;
            items.push(PreviewPlanItem {
                path,
                rule_id: rule.id,
                rule_name: rule.name,
                actions: rule.actions,
            });
        }
    }

    Ok(ManualScanPreview {
        folder_path,
        total_files,
        matched_files,
        unmatched_files: total_files.saturating_sub(matched_files),
        items,
    })
}

#[cfg(test)]
mod tests {
    use tempfile::tempdir;

    use crate::models::{Action, Condition, Rule};

    use super::build_preview;

    #[test]
    fn previews_matching_files() {
        let temp = tempdir().unwrap();
        let source = temp.path().join("Downloads");
        let videos = temp.path().join("Videos");
        std::fs::create_dir_all(&source).unwrap();
        std::fs::write(source.join("movie.mp4"), b"video").unwrap();
        std::fs::write(source.join("notes.txt"), b"text").unwrap();

        let rule = Rule {
            id: 1,
            name: "Videos".into(),
            is_active: true,
            source_directory: source.clone(),
            priority: 1,
            require_delete_confirmation: false,
            conditions: vec![Condition::ExtensionEquals("mp4".into())],
            actions: vec![Action::MoveTo(videos)],
            created_at: "2026-01-01T00:00:00Z".into(),
            updated_at: "2026-01-01T00:00:00Z".into(),
        };

        let preview = build_preview(&source, &[rule]).unwrap();
        assert_eq!(preview.total_files, 2);
        assert_eq!(preview.matched_files, 1);
    }
}
