use sha1::{Digest, Sha1};
use std::{fs::File, io::Read, path::Path};

/// نفس هاش Git للملف (blob): sha1("blob <size>\0" + المحتوى).
/// لو هاش الملف المحلي = sha الملف على GitHub يبقى الاتنين متطابقين بالبايت.
pub fn git_blob_sha1(path: &Path) -> Result<String, String> {
    let mut f = File::open(path).map_err(|e| format!("{}: {e}", path.display()))?;
    let len = f.metadata().map_err(|e| e.to_string())?.len();
    let mut h = Sha1::new();
    h.update(format!("blob {len}\0").as_bytes());
    let mut buf = vec![0u8; 64 * 1024];
    loop {
        let n = f.read(&mut buf).map_err(|e| e.to_string())?;
        if n == 0 {
            break;
        }
        h.update(&buf[..n]);
    }
    Ok(format!("{:x}", h.finalize()))
}

/// هاش لمجموعة ملفات بالتوازي. الناتج بنفس الترتيب، و None لو ملف فشل يتقري.
pub fn hash_many(paths: &[String]) -> Vec<Option<String>> {
    let threads = std::thread::available_parallelism().map_or(4, |n| n.get()).min(8);
    let chunk = paths.len().div_ceil(threads).max(1);
    let mut out: Vec<Option<String>> = vec![None; paths.len()];
    std::thread::scope(|s| {
        for (ps, os) in paths.chunks(chunk).zip(out.chunks_mut(chunk)) {
            s.spawn(move || {
                for (p, o) in ps.iter().zip(os.iter_mut()) {
                    *o = git_blob_sha1(Path::new(p)).ok();
                }
            });
        }
    });
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn matches_git_hash_object() {
        let d = tempfile::tempdir().unwrap();
        let a = d.path().join("a");
        std::fs::write(&a, "hello\n").unwrap();
        assert_eq!(git_blob_sha1(&a).unwrap(), "ce013625030ba8dba906f756967f9e9ca394464a");
        let e = d.path().join("e");
        std::fs::write(&e, "").unwrap();
        assert_eq!(git_blob_sha1(&e).unwrap(), "e69de29bb2d1d6434b8b29ae775ad8c2e48c5391");
    }

    #[test]
    fn hash_many_keeps_order_and_reports_missing() {
        let d = tempfile::tempdir().unwrap();
        let mut paths = vec![];
        for i in 0..20 {
            let p = d.path().join(format!("f{i}"));
            std::fs::write(&p, format!("{i}\n")).unwrap();
            paths.push(p.to_string_lossy().into_owned());
        }
        paths.push(d.path().join("missing").to_string_lossy().into_owned());
        let r = hash_many(&paths);
        assert_eq!(r.len(), 21);
        assert_eq!(r[20], None);
        for i in 0..20 {
            assert_eq!(r[i].as_deref(), git_blob_sha1(Path::new(&paths[i])).ok().as_deref());
        }
    }
}
