use ignore::WalkBuilder;
use serde::Serialize;
use std::path::Path;

#[derive(Debug, Clone)]
pub struct ScanOptions {
    /// احترم ملفات .gitignore (حتى لو الفولدر مش repo)
    pub respect_gitignore: bool,
    pub exclude_node_modules: bool,
    /// الملفات الأكبر من كده بتتخطّى (GitHub بيرفض > 100MB، ومسار بيحدّد 50MB)
    pub max_file_bytes: u64,
}

impl Default for ScanOptions {
    fn default() -> Self {
        Self { respect_gitignore: true, exclude_node_modules: true, max_file_bytes: 50 * 1024 * 1024 }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct ScannedFile {
    /// مسار نسبي بـ "/" ويبدأ باسم الفولدر المختار (زي webkitRelativePath)
    pub path: String,
    pub abs: String,
    pub size: u64,
}

#[derive(Debug, Clone, Serialize, Default)]
pub struct ScanResult {
    pub root_name: String,
    pub files: Vec<ScannedFile>,
    pub too_large: Vec<String>,
    pub total_bytes: u64,
}

const JUNK: [&str; 3] = [".DS_Store", "Thumbs.db", "desktop.ini"];

pub fn scan_folder(root: &Path, opts: &ScanOptions) -> Result<ScanResult, String> {
    if !root.is_dir() {
        return Err(format!("مش فولدر: {}", root.display()));
    }
    let root_name = root
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| "folder".into());
    let no_nm = opts.exclude_node_modules;

    let walker = WalkBuilder::new(root)
        .hidden(false) // نفضّل نرفع .github وغيره
        .git_ignore(opts.respect_gitignore)
        .git_global(false)
        .git_exclude(false)
        .require_git(false)
        .follow_links(false)
        .filter_entry(move |e| {
            let name = e.file_name().to_string_lossy();
            if name == ".git" {
                return false;
            }
            !(no_nm && name == "node_modules")
        })
        .build();

    let mut res = ScanResult { root_name: root_name.clone(), ..Default::default() };
    for entry in walker {
        let entry = entry.map_err(|e| e.to_string())?;
        if !entry.file_type().map_or(false, |t| t.is_file()) {
            continue;
        }
        let name = entry.file_name().to_string_lossy();
        if JUNK.contains(&name.as_ref()) {
            continue;
        }
        let rel = entry.path().strip_prefix(root).map_err(|e| e.to_string())?;
        let rel = rel.components().map(|c| c.as_os_str().to_string_lossy()).collect::<Vec<_>>().join("/");
        let path = format!("{root_name}/{rel}");
        let size = entry.metadata().map_err(|e| e.to_string())?.len();
        if size > opts.max_file_bytes {
            res.too_large.push(path);
            continue;
        }
        res.total_bytes += size;
        res.files.push(ScannedFile { path, abs: entry.path().to_string_lossy().into_owned(), size });
    }
    res.files.sort_by(|a, b| a.path.cmp(&b.path));
    Ok(res)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn w(root: &Path, p: &str, body: &str) {
        let f = root.join(p);
        fs::create_dir_all(f.parent().unwrap()).unwrap();
        fs::write(f, body).unwrap();
    }

    #[test]
    fn scans_hidden_respects_ignore_and_skips_junk() {
        let t = tempfile::tempdir().unwrap();
        let r = t.path().join("proj");
        w(&r, "src/main.rs", "fn main(){}");
        w(&r, ".github/workflows/ci.yml", "on: push");
        w(&r, ".gitignore", "target/\n*.log\n");
        w(&r, "target/debug/x", "bin");
        w(&r, "run.log", "log");
        w(&r, "node_modules/a/index.js", "x");
        w(&r, ".git/HEAD", "ref");
        w(&r, "Thumbs.db", "junk");
        w(&r, "docs/ملف عربي.md", "مرحبا");
        let s = scan_folder(&r, &ScanOptions::default()).unwrap();
        let paths: Vec<_> = s.files.iter().map(|f| f.path.as_str()).collect();
        assert_eq!(
            paths,
            vec!["proj/.github/workflows/ci.yml", "proj/.gitignore", "proj/docs/ملف عربي.md", "proj/src/main.rs"]
        );
    }

    #[test]
    fn large_files_are_reported_not_included() {
        let t = tempfile::tempdir().unwrap();
        let r = t.path().join("p");
        w(&r, "big.bin", "0123456789");
        let o = ScanOptions { max_file_bytes: 5, ..Default::default() };
        let s = scan_folder(&r, &o).unwrap();
        assert!(s.files.is_empty());
        assert_eq!(s.too_large, vec!["p/big.bin"]);
    }

    #[test]
    fn can_disable_gitignore_and_nm_filter() {
        let t = tempfile::tempdir().unwrap();
        let r = t.path().join("p");
        w(&r, ".gitignore", "a.txt\n");
        w(&r, "a.txt", "1");
        w(&r, "node_modules/x.js", "2");
        let o = ScanOptions { respect_gitignore: false, exclude_node_modules: false, ..Default::default() };
        assert_eq!(scan_folder(&r, &o).unwrap().files.len(), 3);
    }
}
