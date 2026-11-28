use base64::{engine::general_purpose::STANDARD, Engine as _};
use serde_json::{json, Value};
use std::{path::Path, time::Duration};

pub const GITHUB_API: &str = "https://api.github.com";
const MAX_TRIES: u32 = 5;

/// بيرفع ملف من الديسك كـ blob على GitHub ويرجّع الـ sha.
/// الملف بيتقرأ لحظة الرفع بس (مش بيتخزن في الذاكرة قبلها)، وبيعيد المحاولة
/// لو النت قطع أو GitHub رجّع 5xx أو حد الطلبات (429 / 403 secondary).
pub async fn upload_blob(
    client: &reqwest::Client,
    api_base: &str,
    token: &str,
    repo: &str, // owner/name
    abs_path: &Path,
) -> Result<String, String> {
    let bytes = tokio::fs::read(abs_path)
        .await
        .map_err(|e| format!("مقدرتش أقرأ {}: {e}", abs_path.display()))?;
    let body = json!({ "content": STANDARD.encode(&bytes), "encoding": "base64" });
    drop(bytes);
    let url = format!("{api_base}/repos/{repo}/git/blobs");

    let mut last = String::new();
    for attempt in 0..MAX_TRIES {
        let sent = client
            .post(&url)
            .bearer_auth(token)
            .header("Accept", "application/vnd.github+json")
            .header("X-GitHub-Api-Version", "2022-11-28")
            .header("User-Agent", "Masar")
            .json(&body)
            .send()
            .await;
        match sent {
            Ok(resp) => {
                let status = resp.status();
                let retry_after = resp
                    .headers()
                    .get("retry-after")
                    .and_then(|v| v.to_str().ok())
                    .and_then(|v| v.parse::<u64>().ok());
                let text = resp.text().await.unwrap_or_default();
                if status.is_success() {
                    let v: Value = serde_json::from_str(&text).map_err(|e| e.to_string())?;
                    return v["sha"].as_str().map(str::to_owned).ok_or_else(|| "رد GitHub من غير sha".into());
                }
                last = format!("GitHub {status}: {}", message_of(&text));
                if !is_retryable(status.as_u16(), &text) {
                    return Err(last);
                }
                tokio::time::sleep(backoff(attempt, retry_after)).await;
            }
            Err(e) => {
                last = format!("مشكلة اتصال: {e}");
                tokio::time::sleep(backoff(attempt, None)).await;
            }
        }
    }
    Err(format!("فشل بعد {MAX_TRIES} محاولات — {last}"))
}

fn message_of(text: &str) -> String {
    serde_json::from_str::<Value>(text)
        .ok()
        .and_then(|v| v["message"].as_str().map(str::to_owned))
        .unwrap_or_else(|| text.chars().take(160).collect())
}

pub fn is_retryable(status: u16, body: &str) -> bool {
    match status {
        429 | 500..=599 => true,
        403 => {
            let b = body.to_lowercase();
            b.contains("secondary rate limit") || b.contains("abuse")
        }
        _ => false,
    }
}

pub fn backoff(attempt: u32, retry_after: Option<u64>) -> Duration {
    if let Some(s) = retry_after {
        return Duration::from_secs(s.min(60));
    }
    Duration::from_millis(500u64 << attempt.min(5))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{Read, Write};
    use std::net::TcpListener;
    use std::sync::{atomic::{AtomicUsize, Ordering}, Arc};

    /// سيرفر وهمي بيرد بالترتيب على كل طلب
    fn mock(replies: Vec<(u16, &'static str)>) -> (String, Arc<AtomicUsize>) {
        let l = TcpListener::bind("127.0.0.1:0").unwrap();
        let addr = l.local_addr().unwrap();
        let hits = Arc::new(AtomicUsize::new(0));
        let h = hits.clone();
        std::thread::spawn(move || {
            for (i, s) in l.incoming().enumerate() {
                let mut s = s.unwrap();
                let mut buf = [0u8; 65536];
                let _ = s.read(&mut buf);
                h.fetch_add(1, Ordering::SeqCst);
                let (code, body) = replies[i.min(replies.len() - 1)];
                let _ = write!(
                    s,
                    "HTTP/1.1 {code} X\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
                    body.len()
                );
            }
        });
        (format!("http://{addr}"), hits)
    }

    fn tmpfile() -> (tempfile::TempDir, std::path::PathBuf) {
        let d = tempfile::tempdir().unwrap();
        let p = d.path().join("a.txt");
        std::fs::write(&p, "hello").unwrap();
        (d, p)
    }

    #[tokio::test]
    async fn returns_sha_on_success() {
        let (base, hits) = mock(vec![(201, r#"{"sha":"abc123"}"#)]);
        let (_d, p) = tmpfile();
        let sha = upload_blob(&reqwest::Client::new(), &base, "t", "o/r", &p).await.unwrap();
        assert_eq!(sha, "abc123");
        assert_eq!(hits.load(Ordering::SeqCst), 1);
    }

    #[tokio::test]
    async fn retries_on_5xx_then_succeeds() {
        let (base, hits) = mock(vec![(502, "{}"), (201, r#"{"sha":"ok"}"#)]);
        let (_d, p) = tmpfile();
        let sha = upload_blob(&reqwest::Client::new(), &base, "t", "o/r", &p).await.unwrap();
        assert_eq!(sha, "ok");
        assert_eq!(hits.load(Ordering::SeqCst), 2);
    }

    #[tokio::test]
    async fn does_not_retry_on_401() {
        let (base, hits) = mock(vec![(401, r#"{"message":"Bad credentials"}"#)]);
        let (_d, p) = tmpfile();
        let e = upload_blob(&reqwest::Client::new(), &base, "t", "o/r", &p).await.unwrap_err();
        assert!(e.contains("Bad credentials"));
        assert_eq!(hits.load(Ordering::SeqCst), 1);
    }

    #[test]
    fn retry_rules() {
        assert!(is_retryable(429, ""));
        assert!(is_retryable(403, "You have exceeded a secondary rate limit"));
        assert!(!is_retryable(403, "Resource not accessible"));
        assert!(!is_retryable(422, ""));
    }
}
