use tauri::{Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

#[tauri::command]
pub async fn open_transfer(
    window: WebviewWindow,
    id: String,
    session: String,
) -> Result<(), String> {
    let valid = |s: &str| {
        !s.is_empty() && s.len() <= 64 && s.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'-')
    };
    if window.label() != "main" || !valid(&id) || !valid(&session) {
        return Err("Invalid transfer window".into());
    }
    let app = window.app_handle();
    let label = format!("transfer-{id}");
    if let Some(view) = app.get_webview_window(&label) {
        view.unminimize().map_err(|e| e.to_string())?;
        return view.set_focus().map_err(|e| e.to_string());
    }
    let url = format!("index.html?transfer={id}&session={session}");
    WebviewWindowBuilder::new(app, label, WebviewUrl::App(url.into()))
        .title("Download status · drain")
        .inner_size(610.0, 546.0)
        .min_inner_size(470.0, 360.0)
        .center()
        .build()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn close_transfer(window: WebviewWindow) -> Result<(), String> {
    if window.label().starts_with("transfer-") {
        window.close().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn downloads_directory(window: WebviewWindow) -> Result<String, String> {
    window
        .path()
        .download_dir()
        .map(|p| p.to_string_lossy().into_owned())
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn choose_directory(window: WebviewWindow) -> Result<Option<String>, String> {
    #[cfg(windows)]
    {
        let owner = window.hwnd().map_err(|e| e.to_string())?.0 as isize;
        tauri::async_runtime::spawn_blocking(move || pick_folder(owner))
            .await
            .map_err(|e| e.to_string())?
    }
    #[cfg(not(windows))]
    {
        let _ = window;
        Err("Enter the destination path directly.".into())
    }
}

#[cfg(windows)]
fn pick_folder(owner: isize) -> Result<Option<String>, String> {
    use ::windows::Win32::{
        Foundation::{ERROR_CANCELLED, HWND},
        System::Com::{
            CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize, CLSCTX_INPROC_SERVER,
            COINIT_APARTMENTTHREADED,
        },
        UI::Shell::{
            FileOpenDialog, IFileOpenDialog, FOS_FORCEFILESYSTEM, FOS_PICKFOLDERS,
            SIGDN_FILESYSPATH,
        },
    };
    // The file dialog needs an STA. Balance COM lifetime on this worker,
    // including dismissal and failure, and release the shell-owned string.
    unsafe {
        CoInitializeEx(None, COINIT_APARTMENTTHREADED)
            .ok()
            .map_err(|e| e.to_string())?;
        let result = (|| -> ::windows::core::Result<Option<String>> {
            let dialog: IFileOpenDialog =
                CoCreateInstance(&FileOpenDialog, None, CLSCTX_INPROC_SERVER)?;
            dialog.SetOptions(dialog.GetOptions()? | FOS_PICKFOLDERS | FOS_FORCEFILESYSTEM)?;
            if let Err(e) = dialog.Show(Some(HWND(owner as _))) {
                if e.code() == ERROR_CANCELLED.to_hresult() {
                    return Ok(None);
                }
                return Err(e);
            }
            let name = dialog.GetResult()?.GetDisplayName(SIGDN_FILESYSPATH)?;
            let path = name.to_string();
            CoTaskMemFree(Some(name.0.cast()));
            Ok(Some(path?))
        })();
        CoUninitialize();
        result.map_err(|e| e.to_string())
    }
}
