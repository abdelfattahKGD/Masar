//! طبقة الربط: كل command هنا بيستدعي منطق من masar-core بس.
//! لإضافة ميزة جديدة: اكتبها في masar-core، وسجّل command صغير هنا.
use base64::{engine::general_purpose::STANDARD, Engine as _};
use masar_core::{hash, scan, upload};
use std::path::PathBuf;
use tauri::State;
#[cfg(desktop)]
use tauri_plugin_dialog::DialogExt;

struct Http(reqwest::Client);

#[derive(serde::Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
struct ScanArgs {
    respect_gitignore: Option<bool>,
    exclude_node_modules: Option<bool>,
}

/// بيفتح ديالوج اختيار فولدر حقيقي ويمسحه. بيرجّع null لو المستخدم لغى.
/// (ديسكتوب بس. على الأندرويد الدالة دي مش موجودة في Tauri، فبنرجّع UNSUPPORTED والواجهة بتكمّل بالطريقة العادية)
#[cfg(mobile)]
#[tauri::command]
async fn pick_and_scan_folder(_args: Option<ScanArgs>) -> Result<Option<scan::ScanResult>, String> {
    Err("UNSUPPORTED".into())
}

#[cfg(desktop)]
#[tauri::command]
async fn pick_and_scan_folder(app: tauri::AppHandle, args: Option<ScanArgs>) -> Result<Option<scan::ScanResult>, String> {
    let picked = tauri::async_runtime::spawn_blocking(move || app.dialog().file().blocking_pick_folder())
        .await
        .map_err(|e| e.to_string())?;
    let Some(fp) = picked else { return Ok(None) };
    let path = fp.into_path().map_err(|e| e.to_string())?;
    let a = args.unwrap_or_default();
    let opts = scan::ScanOptions {
        respect_gitignore: a.respect_gitignore.unwrap_or(true),
        exclude_node_modules: a.exclude_node_modules.unwrap_or(true),
        ..Default::default()
    };
    tauri::async_runtime::spawn_blocking(move || scan::scan_folder(&path, &opts))
        .await
        .map_err(|e| e.to_string())?
        .map(Some)
}

/// رفع ملف من الديسك كـ blob (بيتنده من الـ Commit لكل ملف، بالتوازي من الواجهة).
#[tauri::command]
async fn upload_local_blob(http: State<'_, Http>, token: String, repo: String, abs: String) -> Result<String, String> {
    upload::upload_blob(&http.0, upload::GITHUB_API, &token, &repo, &PathBuf::from(abs)).await
}

/// هاش Git لمجموعة ملفات محلية (علشان نعرف إيه اللي اتغيّر فعلًا قبل الرفع).
#[tauri::command]
async fn hash_local_files(abs: Vec<String>) -> Result<Vec<Option<String>>, String> {
    tauri::async_runtime::spawn_blocking(move || hash::hash_many(&abs)).await.map_err(|e| e.to_string())
}

/// قراءة ملف محلي (لمعاينة ملف لسه متجهّز ومتبعتش) — بيرجّع base64.
#[tauri::command]
async fn read_local_file(abs: String) -> Result<String, String> {
    tokio::fs::read(&abs).await.map(|b| STANDARD.encode(b)).map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(Http(reqwest::Client::new()))
        .invoke_handler(tauri::generate_handler![pick_and_scan_folder, upload_local_blob, read_local_file, hash_local_files])
        .run(tauri::generate_context!())
        .expect("error while running Masar");
}
