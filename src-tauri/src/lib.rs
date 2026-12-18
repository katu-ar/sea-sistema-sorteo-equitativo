use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

/// Abre un diálogo nativo "Guardar como..." en segundo plano y escribe los bytes elegidos.
/// Devuelve `true` si el archivo se guardó, o `false` si el usuario canceló.
#[tauri::command]
async fn guardar_archivo(
    app: tauri::AppHandle,
    nombre_sugerido: String,
    filtro_nombre: String,
    extension: String,
    datos: Vec<u8>,
) -> Result<bool, String> {
    let app_handle = app.clone();
    let ruta = tauri::async_runtime::spawn_blocking(move || {
        let mut dialogo = app_handle.dialog().file().set_file_name(&nombre_sugerido);
        if !extension.trim().is_empty() {
            dialogo = dialogo.add_filter(&filtro_nombre, &[extension.as_str()]);
        }
        dialogo.blocking_save_file()
    })
    .await
    .map_err(|e| format!("Error interno al abrir el diálogo: {e}"))?;

    let Some(file_path) = ruta else {
        return Ok(false);
    };

    let path = file_path
        .into_path()
        .map_err(|e| format!("Ruta de guardado inválida: {e}"))?;

    std::fs::write(&path, datos)
        .map_err(|e| format!("No se pudo escribir el archivo en disco: {e}"))?;

    Ok(true)
}

/// Abre enlaces externos (`https://` o `mailto:`) en el navegador/cliente predeterminado del sistema.
#[tauri::command]
fn abrir_externo(app: tauri::AppHandle, url: String) -> Result<(), String> {
    if !url.starts_with("https://") && !url.starts_with("mailto:") {
        return Err("Solo se permiten enlaces externos https:// o mailto:".to_string());
    }

    app.opener()
        .open_url(url, None::<&str>)
        .map_err(|e| format!("No se pudo abrir el enlace externo: {e}"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![guardar_archivo, abrir_externo])
        .run(tauri::generate_context!())
        .expect("Error al iniciar SEA - Sistema Equitativo de Aulas");
}
