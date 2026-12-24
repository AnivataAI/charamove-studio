//! Myriad Figure Studio: the desktop shell. The page (src/) draws and edits; this side keeps the
//! figures on disk (library.rs) and saves edits with the one edit program every host uses.

mod library;
mod package_id;
mod site;

use std::path::PathBuf;
use std::sync::Arc;

use library::{Figure, KeptImage, LayerPut, LayerTaken, Library, Redrawn, Taken, Tried};
use myriad_figure_edit::EditRecord;
use serde_json::{Value, json};
use site::{Shown, Site, SystemKeys};
use tauri::Manager;
use tauri::ipc::Response;

type Shared<'a> = tauri::State<'a, Arc<Library>>;
type SharedSite<'a> = tauri::State<'a, Arc<Site>>;

/// Runs `work` off the async workers: every command touches the disk, and reading, encoding and
/// hashing a large atlas takes a while.
async fn blocking<T: Send + 'static>(
    library: &Arc<Library>,
    work: impl FnOnce(&Library) -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    let library = Arc::clone(library);
    tauri::async_runtime::spawn_blocking(move || work(&library))
        .await
        .map_err(|error| error.to_string())?
}

/// `blocking`, with the site.
async fn with_site<T: Send + 'static>(
    library: &Arc<Library>,
    site: &Arc<Site>,
    work: impl FnOnce(&Library, &Site) -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    let site = Arc::clone(site);
    blocking(library, move |library| work(library, &site)).await
}

/// The address of the site connected to, without asking it anything.
#[tauri::command]
async fn site_address(library: Shared<'_>, site: SharedSite<'_>) -> Result<Option<String>, String> {
    with_site(library.inner(), site.inner(), |_, site| Ok(site.address())).await
}

#[tauri::command]
async fn site_connect(library: Shared<'_>, site: SharedSite<'_>, code: String) -> Result<Shown, String> {
    with_site(library.inner(), site.inner(), move |library, site| site.connect(library, &code)).await
}

#[tauri::command]
async fn site_disconnect(library: Shared<'_>, site: SharedSite<'_>) -> Result<bool, String> {
    with_site(library.inner(), site.inner(), |library, site| site.disconnect(library)).await
}

#[tauri::command]
async fn site_figures(library: Shared<'_>, site: SharedSite<'_>) -> Result<Shown, String> {
    with_site(library.inner(), site.inner(), |library, site| site.figures(library)).await
}

/// Fetches a figure of the site's to show and edit.
#[tauri::command]
async fn site_open(library: Shared<'_>, site: SharedSite<'_>, key: String) -> Result<Figure, String> {
    with_site(library.inner(), site.inner(), move |library, site| site.open(library, &key)).await
}

#[tauri::command]
async fn figures(library: Shared<'_>) -> Result<Vec<Figure>, String> {
    blocking(library.inner(), |library| library.figures()).await
}

#[tauri::command]
async fn import_package(library: Shared<'_>, path: PathBuf) -> Result<Figure, String> {
    blocking(library.inner(), move |library| library.import(&path)).await
}

/// The manifest's JSON text, as stored.
#[tauri::command]
async fn package_manifest(library: Shared<'_>, id: String) -> Result<String, String> {
    let bytes = blocking(library.inner(), move |library| library.manifest(&id)).await?;
    String::from_utf8(bytes).map_err(|_| "the manifest is not UTF-8".into())
}

/// The atlas PNG's bytes, sent as they are.
#[tauri::command]
async fn package_atlas(library: Shared<'_>, id: String) -> Result<Response, String> {
    Ok(Response::new(blocking(library.inner(), move |library| library.atlas(&id)).await?))
}

/// The package a figure's edits are made on; null when it was edited elsewhere and that one is not here.
#[tauri::command]
async fn edit_base(library: Shared<'_>, id: String) -> Result<Option<String>, String> {
    blocking(library.inner(), move |library| library.base_of(&id)).await
}

/// Saves where the figure is: here, or on the site (`shown`: the package it was changed from). Gives the figure and what became of each step.
#[tauri::command]
async fn save_edits(library: Shared<'_>, site: SharedSite<'_>, key: String, shown: String, record: EditRecord) -> Result<Value, String> {
    with_site(library.inner(), site.inner(), move |library, site| {
        if site::is_site_key(&key) {
            let (figure, outcomes) = site.save(library, &key, &shown, &record)?;
            return Ok(json!({ "figure": figure, "outcomes": outcomes }));
        }
        serde_json::to_value(library.save(&key, &record)?).map_err(|error| error.to_string())
    })
    .await
}

/// What saving the record would make, to look at before saving.
#[tauri::command]
async fn try_edits(library: Shared<'_>, key: String, record: EditRecord) -> Result<Tried, String> {
    blocking(library.inner(), move |library| library.try_record(&key, &record)).await
}

#[tauri::command]
async fn rename_figure(library: Shared<'_>, key: String, name: String) -> Result<(), String> {
    blocking(library.inner(), move |library| library.rename(&key, &name)).await
}

#[tauri::command]
async fn set_aside(library: Shared<'_>, key: String, aside: bool) -> Result<(), String> {
    blocking(library.inner(), move |library| library.set_aside(&key, aside)).await
}

#[tauri::command]
async fn use_version(library: Shared<'_>, site: SharedSite<'_>, key: String, shown: String, id: String) -> Result<Figure, String> {
    with_site(library.inner(), site.inner(), move |library, site| {
        if site::is_site_key(&key) { site.use_version(library, &key, &shown, &id) } else { library.use_version(&key, &id) }
    })
    .await
}

/// A picture taken in for an `add` step, and where its kept part sat in the file.
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct Imported {
    image: KeptImage,
    left: u32,
    top: u32,
}

#[tauri::command]
async fn import_image(library: Shared<'_>, path: PathBuf) -> Result<Imported, String> {
    let (image, left, top) = blocking(library.inner(), move |library| library.import_image(&path)).await?;
    Ok(Imported { image, left, top })
}

/// Keeps a picture the page made (a mask the brush painted), cut to what is drawn.
#[tauri::command]
async fn keep_picture(library: Shared<'_>, bytes: Vec<u8>) -> Result<Imported, String> {
    let (image, left, top) = blocking(library.inner(), move |library| library.import_image_bytes(&bytes)).await?;
    Ok(Imported { image, left, top })
}

/// An image a record names, its PNG bytes.
#[tauri::command]
async fn image_bytes(library: Shared<'_>, hash: String) -> Result<Response, String> {
    Ok(Response::new(blocking(library.inner(), move |library| library.image(&hash)).await?))
}

/// An image a record names, decoded: width and height (u32 LE), then straight RGBA.
#[tauri::command]
async fn image_rgba(library: Shared<'_>, hash: String) -> Result<Response, String> {
    Ok(Response::new(blocking(library.inner(), move |library| library.image_rgba(&hash)).await?))
}

/// A piece of package `id`, taken out to be added to a figure.
#[tauri::command]
async fn take_piece(library: Shared<'_>, id: String, target: String) -> Result<Taken, String> {
    blocking(library.inner(), move |library| library.take(&id, &target)).await
}

/// Makes the package a layer's picture is taken from: the record's steps before the one that puts it back, done.
#[tauri::command]
async fn lay_ground(library: Shared<'_>, key: String, record: EditRecord) -> Result<String, String> {
    blocking(library.inner(), move |library| library.lay_ground(&key, &record)).await
}

/// Writes a layer's picture out, to be drawn over in another program.
#[tauri::command]
async fn take_layer(library: Shared<'_>, id: String, layer: String, drawn: Option<Redrawn>, dir: PathBuf, name: String) -> Result<LayerTaken, String> {
    blocking(library.inner(), move |library| library.take_layer(&id, &layer, drawn.as_ref(), &dir, &name)).await
}

/// Takes that picture in again.
#[tauri::command]
async fn put_layer(library: Shared<'_>, base: String, id: String, layer: String, path: PathBuf) -> Result<LayerPut, String> {
    blocking(library.inner(), move |library| library.put_layer(&base, &id, &layer, &path)).await
}

#[tauri::command]
async fn export_package(library: Shared<'_>, id: String, dir: PathBuf, name: String) -> Result<PathBuf, String> {
    blocking(library.inner(), move |library| library.export(&id, &dir, &name)).await
}

/// Writes a picture of the figure, a PNG the page drew, into a folder under the figure's name. The bytes
/// are the body; `x-picture` is the folder and the name, a JSON array in ASCII.
#[tauri::command]
async fn export_picture(library: Shared<'_>, request: tauri::ipc::Request<'_>) -> Result<PathBuf, String> {
    let (dir, name): (PathBuf, String) = request
        .headers()
        .get("x-picture")
        .and_then(|value| serde_json::from_slice(value.as_bytes()).ok())
        .ok_or("missing x-picture header")?;
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected raw picture bytes".into());
    };
    let bytes = bytes.clone();
    blocking(library.inner(), move |library| library.export_picture(&dir, &name, &bytes)).await
}

#[tauri::command]
async fn begin_bundle_frames(library: Shared<'_>) -> Result<String, String> {
    blocking(library.inner(), |library| library.begin_bundle_frames()).await
}

#[tauri::command]
async fn write_bundle_frame_file(library: Shared<'_>, request: tauri::ipc::Request<'_>) -> Result<(), String> {
    let header = |name: &str| {
        request
            .headers()
            .get(name)
            .and_then(|value| value.to_str().ok())
            .map(str::to_owned)
            .ok_or_else(|| format!("missing {name} header"))
    };
    let session = header("x-frame-session")?;
    let rel_path = header("x-frame-path")?;
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected raw frame bytes".into());
    };
    let bytes = bytes.clone();
    blocking(library.inner(), move |library| library.write_bundle_frame_file(&session, &rel_path, &bytes)).await
}

#[tauri::command]
async fn cleanup_bundle_frames(library: Shared<'_>, session: String) -> Result<(), String> {
    blocking(library.inner(), move |library| library.cleanup_bundle_frames(&session)).await
}

#[tauri::command]
async fn export_engine_bundle(
    library: Shared<'_>,
    id: String,
    dir: PathBuf,
    name: String,
    zip: bool,
    frames_session: Option<String>,
) -> Result<PathBuf, String> {
    blocking(library.inner(), move |library| {
        library.export_bundle(&id, &dir, &name, zip, frames_session.as_deref())
    })
    .await
}

pub fn run() {
    tauri::Builder::default()
        // One window on one library: a second start would empty the first one's trials and race
        // it over figures.json. It brings the open window forward instead.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let data = app.path().app_data_dir()?;
            app.manage(Arc::new(Library::open(data.join("library"))?));
            app.manage(Arc::new(Site::new(data.join("site.json"), Box::new(SystemKeys(app.config().identifier.clone())))));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            site_address,
            site_connect,
            site_disconnect,
            site_figures,
            site_open,
            figures,
            import_package,
            package_manifest,
            package_atlas,
            edit_base,
            save_edits,
            try_edits,
            use_version,
            rename_figure,
            set_aside,
            import_image,
            keep_picture,
            image_bytes,
            image_rgba,
            take_piece,
            lay_ground,
            take_layer,
            put_layer,
            export_package,
            export_picture,
            begin_bundle_frames,
            write_bundle_frame_file,
            cleanup_bundle_frames,
            export_engine_bundle,
        ])
        .run(tauri::generate_context!())
        .expect("the studio could not start");
}
