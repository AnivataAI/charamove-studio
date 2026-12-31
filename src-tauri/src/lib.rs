//! Charamove Studio: the desktop shell. The page (src/) draws and edits; this side keeps the
//! figures on disk (library.rs) and saves edits with the one edit program every host uses.

mod account;
mod animations;
mod awake;
mod bridge;
mod chara_file;
mod characters;
mod film_file;
mod kept_scenes;
mod library;
mod livliv_account;
mod livliv_shelf;
mod mcp;
mod moved;
mod net;
mod package_id;
mod painter;
mod project_file;
mod readings;
mod scenes;
mod secrets;
mod updates;

use std::path::PathBuf;
use std::sync::Arc;

use account::{Account, Asked, Begun, Inbox, Known, Page, Selection};
use animations::{Animations, FilmKept, MediaKept};
use bridge::{Bridge, Present, Tell};
use characters::Characters;
use kept_scenes::{Kept, KeptScenes};
use library::{Figure, KeptImage, LayerPut, LayerTaken, Library, Redrawn, Saved, Taken, Tried, read_picture as picture_at};
use livliv_account::{Asked as LivLivAsked, Begun as LivLivBegun, Known as LivLivKnown, LivLivAccount};
use livliv_shelf::{DownloadResult, LivLivShelf, MarketCharacter, RemoteCharacter, SampleCharacter, ShelfPage};
use myriad_figure_edit::EditRecord;
use painter::{Chosen, Painter};
use serde_json::Value;
use secrets::{SystemKeys, leave_site};
use updates::{Updates, update_look, update_open, update_place, update_take};
use tauri::ipc::{Channel, Response};
use tauri::{Emitter, Manager};

type Shared<'a> = tauri::State<'a, Arc<Library>>;
type SharedPainter<'a> = tauri::State<'a, Arc<Painter>>;
type SharedAccount<'a> = tauri::State<'a, Arc<Account>>;
type SharedLivLivAccount<'a> = tauri::State<'a, Arc<LivLivAccount>>;
type SharedLivLivShelf<'a> = tauri::State<'a, Arc<LivLivShelf>>;
type SharedFilms<'a> = tauri::State<'a, Arc<Animations>>;
type SharedCharacters<'a> = tauri::State<'a, Arc<Characters>>;
type SharedBridge<'a> = tauri::State<'a, Arc<Bridge>>;

/// Runs `work` off the async workers: every command touches the disk, and reading, encoding and
/// hashing a large atlas takes a while.
async fn blocking<S: Send + Sync + 'static, T: Send + 'static>(
    shared: &Arc<S>,
    work: impl FnOnce(&S) -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    let shared = Arc::clone(shared);
    tauri::async_runtime::spawn_blocking(move || work(&shared))
        .await
        .map_err(|error| error.to_string())?
}

/// `blocking`, with the image service.
async fn with_painter<T: Send + 'static>(
    library: &Arc<Library>,
    painter: &Arc<Painter>,
    work: impl FnOnce(&Library, &Painter) -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    let painter = Arc::clone(painter);
    blocking(library, move |library| work(library, &painter)).await
}

#[tauri::command]
async fn figures(library: Shared<'_>) -> Result<Vec<Figure>, String> {
    blocking(library.inner(), |library| library.figures()).await
}

#[tauri::command]
async fn import_package(library: Shared<'_>, path: PathBuf) -> Result<Figure, String> {
    blocking(library.inner(), move |library| library.import(&path)).await
}

/// Takes in a package the page made. The body is the manifest's length, four bytes, the least first, then the manifest
/// and the atlas; `x-name` the figure's name, a JSON string in ASCII.
#[tauri::command]
async fn import_made(library: Shared<'_>, request: tauri::ipc::Request<'_>) -> Result<Figure, String> {
    let name: String = request.headers().get("x-name").and_then(|value| serde_json::from_slice(value.as_bytes()).ok()).ok_or("missing x-name header")?;
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected raw package bytes".into());
    };
    let bytes = bytes.clone();
    blocking(library.inner(), move |library| {
        let (length, rest) = bytes.split_first_chunk().ok_or("no package")?;
        let (manifest, atlas) = rest.split_at_checked(u32::from_le_bytes(*length) as usize).ok_or("no package")?;
        library.import_made(&name, manifest, atlas)
    })
    .await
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

/// Saves the whole record on the figure; gives it and what became of each step.
#[tauri::command]
async fn save_edits(library: Shared<'_>, key: String, record: EditRecord) -> Result<Saved, String> {
    blocking(library.inner(), move |library| library.save(&key, &record)).await
}

/// What saving the record would make, to look at before saving.
#[tauri::command]
async fn try_edits(library: Shared<'_>, key: String, record: EditRecord) -> Result<Tried, String> {
    blocking(library.inner(), move |library| library.try_record(&key, &record)).await
}

/// The same for an AI to look at; the trial on the screen is left alone.
#[tauri::command]
async fn look_edits(library: Shared<'_>, key: String, record: EditRecord) -> Result<Tried, String> {
    blocking(library.inner(), move |library| library.look_record(&key, &record)).await
}

#[tauri::command]
async fn rename_figure(library: Shared<'_>, key: String, name: String) -> Result<(), String> {
    blocking(library.inner(), move |library| library.rename(&key, &name)).await
}

#[tauri::command]
async fn set_aside(library: Shared<'_>, key: String, aside: bool) -> Result<(), String> {
    blocking(library.inner(), move |library| library.set_aside(&key, aside)).await
}

/// Removes a figure for good; `kept` is what the page still has a use for, `own` the pictures only its drafts name.
#[tauri::command]
async fn remove_figure(library: Shared<'_>, key: String, kept: Vec<String>, own: Vec<String>) -> Result<library::Removed, String> {
    blocking(library.inner(), move |library| library.remove(&key, &kept, &own)).await
}

#[tauri::command]
async fn use_version(library: Shared<'_>, key: String, id: String) -> Result<Figure, String> {
    blocking(library.inner(), move |library| library.use_version(&key, &id)).await
}

#[tauri::command]
async fn version_times(library: Shared<'_>, key: String) -> Result<Vec<Option<u64>>, String> {
    blocking(library.inner(), move |library| library.version_times(&key)).await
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

/// A picture read for the page to place in a layer's box, not kept (`library::read_picture`).
#[tauri::command]
async fn read_picture(library: Shared<'_>, path: PathBuf) -> Result<Response, String> {
    Ok(Response::new(blocking(library.inner(), move |_| picture_at(&path)).await?))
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

/// Makes the package a figure is changed on while something is split off her.
#[tauri::command]
async fn lay_cut(library: Shared<'_>, key: String, record: EditRecord) -> Result<String, String> {
    blocking(library.inner(), move |library| library.lay_cut(&key, &record)).await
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

/// What `put_layer_picture` is asked, in its `x-layer` header.
#[derive(serde::Deserialize)]
struct Placed {
    base: String,
    id: String,
    layer: String,
}

/// `put_layer` with a picture the page made: a file's fitted to the layer. The body is a PNG; `x-layer` the rest,
/// JSON in ASCII.
#[tauri::command]
async fn put_layer_picture(library: Shared<'_>, request: tauri::ipc::Request<'_>) -> Result<LayerPut, String> {
    let Placed { base, id, layer } =
        request.headers().get("x-layer").and_then(|value| serde_json::from_slice(value.as_bytes()).ok()).ok_or("missing x-layer header")?;
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected raw picture bytes".into());
    };
    let bytes = bytes.clone();
    blocking(library.inner(), move |library| library.put_layer_bytes(&base, &id, &layer, &bytes)).await
}

#[tauri::command]
async fn layers_as_made(library: Shared<'_>, base: String, id: String, look: String, layers: Vec<String>) -> Result<Vec<Option<LayerPut>>, String> {
    blocking(library.inner(), move |library| library.layers_as_made(&base, &id, &look, &layers)).await
}

/// The image service in use and its model, without asking it anything.
#[tauri::command]
async fn image_service(library: Shared<'_>, painter: SharedPainter<'_>) -> Result<Option<Chosen>, String> {
    with_painter(library.inner(), painter.inner(), |_, painter| Ok(painter.chosen())).await
}

#[tauri::command]
async fn image_service_connect(library: Shared<'_>, painter: SharedPainter<'_>, chosen: Chosen, key: String) -> Result<Chosen, String> {
    with_painter(library.inner(), painter.inner(), move |_, painter| painter.connect(chosen, &key)).await
}

#[tauri::command]
async fn image_service_model(library: Shared<'_>, painter: SharedPainter<'_>, model: String) -> Result<Chosen, String> {
    with_painter(library.inner(), painter.inner(), move |_, painter| painter.draw_with(model)).await
}

#[tauri::command]
async fn image_service_disconnect(library: Shared<'_>, painter: SharedPainter<'_>) -> Result<(), String> {
    with_painter(library.inner(), painter.inner(), |_, painter| painter.disconnect()).await
}

/// Runs `work` with the account off the async workers: it asks its service, and waits for the answer.
async fn with_account<T: Send + 'static>(account: &Arc<Account>, work: impl FnOnce(&Account) -> Result<T, String> + Send + 'static) -> Result<T, String> {
    let account = Arc::clone(account);
    tauri::async_runtime::spawn_blocking(move || work(&account)).await.map_err(|error| error.to_string())?
}

/// The account signed in to, as it was last read, without asking its service anything.
#[tauri::command]
async fn account(account: SharedAccount<'_>) -> Result<Option<Known>, String> {
    with_account(account.inner(), |account| Ok(account.known())).await
}

#[tauri::command]
async fn account_begin(account: SharedAccount<'_>, access: Option<account::JobAccess>) -> Result<Begun, String> {
    with_account(account.inner(), move |a|match access {
        None | Some(account::JobAccess::Basic)=>a.begin(),
        Some(mode)=>a.begin_for(mode),
    }).await
}

#[tauri::command]
async fn account_jobs(account: SharedAccount<'_>, request:account::CharacterRequest, workspace:Option<String>) -> Result<account::CharacterResult,String> {
    with_account(account.inner(), move |a| a.workspace_job(request,workspace.as_deref())).await
}

#[tauri::command]
async fn account_import_job(account: SharedAccount<'_>, library: Shared<'_>, id:String, workspace:Option<String>) -> Result<Figure,String> {
    let library=Arc::clone(&library);
    with_account(account.inner(), move |a| a.import_workspace_job(&library,&id,workspace.as_deref())).await
}

#[tauri::command]
async fn account_ask(account: SharedAccount<'_>) -> Result<Asked, String> {
    with_account(account.inner(), Account::asked).await
}

#[tauri::command]
fn account_stop(account: SharedAccount<'_>) {
    account.stop();
}

#[tauri::command]
async fn account_look(account: SharedAccount<'_>) -> Result<Option<Known>, String> {
    with_account(account.inner(), Account::look).await
}

#[tauri::command]
async fn account_leave(account: SharedAccount<'_>) -> Result<bool, String> {
    with_account(account.inner(), Account::leave).await
}

#[tauri::command]
async fn account_page(account: SharedAccount<'_>, page: Page) -> Result<(), String> {
    with_account(account.inner(), move |account| account.open(page)).await
}

#[tauri::command]
async fn account_handoff(account: SharedAccount<'_>) -> Result<Inbox, String> {
    with_account(account.inner(), Account::handoff).await
}

#[tauri::command]
async fn account_receive(account: SharedAccount<'_>, library: Shared<'_>, films: SharedFilms<'_>, selection: Selection, job: String, told: Channel<f64>) -> Result<Figure, String> {
    let (library, films) = (Arc::clone(&library), Arc::clone(&films));
    with_account(account.inner(), move |account| films.told(&job, |share| drop(told.send(share)), |tell| account.receive(&library, selection, tell))).await
}

/// The LivLiv account signed in to, as it was last read, without asking livliv.ai anything.
#[tauri::command]
async fn livliv_account(account: SharedLivLivAccount<'_>) -> Result<Option<LivLivKnown>, String> {
    blocking(account.inner(), |account| Ok(account.known())).await
}

#[tauri::command]
async fn livliv_account_begin(account: SharedLivLivAccount<'_>) -> Result<LivLivBegun, String> {
    blocking(account.inner(), LivLivAccount::begin).await
}

#[tauri::command]
async fn livliv_account_ask(account: SharedLivLivAccount<'_>) -> Result<LivLivAsked, String> {
    blocking(account.inner(), LivLivAccount::asked).await
}

#[tauri::command]
fn livliv_account_stop(account: SharedLivLivAccount<'_>) {
    account.stop();
}

#[tauri::command]
async fn livliv_account_look(account: SharedLivLivAccount<'_>) -> Result<Option<LivLivKnown>, String> {
    blocking(account.inner(), LivLivAccount::look).await
}

#[tauri::command]
async fn livliv_account_leave(account: SharedLivLivAccount<'_>) -> Result<bool, String> {
    blocking(account.inner(), LivLivAccount::leave).await
}

#[tauri::command]
async fn livliv_account_open(account: SharedLivLivAccount<'_>) -> Result<(), String> {
    blocking(account.inner(), LivLivAccount::open_connect).await
}

#[tauri::command]
async fn livliv_characters(account: SharedLivLivAccount<'_>, shelf: SharedLivLivShelf<'_>, before: Option<String>, limit: Option<u32>) -> Result<ShelfPage<RemoteCharacter>, String> {
    let shelf = Arc::clone(shelf.inner());
    blocking(account.inner(), move |account| shelf.list(account, before.as_deref(), limit)).await
}

#[tauri::command]
async fn livliv_picture(account: SharedLivLivAccount<'_>, shelf: SharedLivLivShelf<'_>, path: String) -> Result<Response, String> {
    let shelf = Arc::clone(shelf.inner());
    Ok(Response::new(blocking(account.inner(), move |account| shelf.picture(account, &path)).await?))
}

#[tauri::command]
async fn livliv_download(account: SharedLivLivAccount<'_>, shelf: SharedLivLivShelf<'_>, characters: SharedCharacters<'_>, package: String) -> Result<DownloadResult, String> {
    let (shelf, characters) = (Arc::clone(shelf.inner()), Arc::clone(characters.inner()));
    blocking(account.inner(), move |account| shelf.download(account, &characters, &package)).await
}

#[tauri::command]
async fn livliv_market(account: SharedLivLivAccount<'_>, shelf: SharedLivLivShelf<'_>, before: Option<String>, limit: Option<u32>) -> Result<ShelfPage<MarketCharacter>, String> {
    let shelf = Arc::clone(shelf.inner());
    blocking(account.inner(), move |account| shelf.market_list(account, before.as_deref(), limit)).await
}

#[tauri::command]
async fn livliv_market_download(
    account: SharedLivLivAccount<'_>,
    shelf: SharedLivLivShelf<'_>,
    characters: SharedCharacters<'_>,
    listing: String,
    rev: Option<String>,
) -> Result<DownloadResult, String> {
    let (shelf, characters) = (Arc::clone(shelf.inner()), Arc::clone(characters.inner()));
    blocking(account.inner(), move |account| shelf.market_download(account, &characters, &listing, rev.as_deref())).await
}

#[tauri::command]
async fn livliv_samples(account: SharedLivLivAccount<'_>, shelf: SharedLivLivShelf<'_>) -> Result<Vec<SampleCharacter>, String> {
    let shelf = Arc::clone(shelf.inner());
    blocking(account.inner(), move |account| shelf.samples_list(account)).await
}

#[tauri::command]
async fn livliv_sample_download(
    account: SharedLivLivAccount<'_>,
    shelf: SharedLivLivShelf<'_>,
    characters: SharedCharacters<'_>,
    package: String,
) -> Result<DownloadResult, String> {
    let (shelf, characters) = (Arc::clone(shelf.inner()), Arc::clone(characters.inner()));
    blocking(account.inner(), move |account| shelf.sample_download(account, &characters, &package)).await
}

#[tauri::command]
async fn livliv_open_market(account: SharedLivLivAccount<'_>, slug: String) -> Result<(), String> {
    blocking(account.inner(), move |_| livliv_shelf::open_market(&slug)).await
}

/// What `repaint_layer` is asked, in its `x-layer` header.
#[derive(serde::Deserialize)]
struct Repaint {
    base: String,
    id: String,
    layer: String,
    drawn: Option<Redrawn>,
    words: String,
}

/// Has the image service draw a layer anew by words, and takes that in as `put_layer` does a file. The body is a
/// PNG of all of her on the canvas, drawn by the page; `x-layer` the rest, JSON in ASCII.
#[tauri::command]
async fn repaint_layer(library: Shared<'_>, painter: SharedPainter<'_>, request: tauri::ipc::Request<'_>) -> Result<LayerPut, String> {
    let Repaint { base, id, layer, drawn, words } =
        request.headers().get("x-layer").and_then(|value| serde_json::from_slice(value.as_bytes()).ok()).ok_or("missing x-layer header")?;
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected raw picture bytes".into());
    };
    let bytes = bytes.clone();
    with_painter(library.inner(), painter.inner(), move |library, painter| {
        let figure = image::load_from_memory_with_format(&bytes, image::ImageFormat::Png).map_err(|error| error.to_string())?.to_rgba8();
        let (width, height) = (f64::from(figure.width()), f64::from(figure.height()));
        library.repaint_layer(&base, &id, &layer, drawn.as_ref(), |picture, [x, y, w, h]| painter.repaint(picture, &figure, [x * width, y * height, w * width, h * height], &words))
    })
    .await
}

#[tauri::command]
async fn export_package(library: Shared<'_>, id: String, dir: PathBuf, name: String, folder: bool) -> Result<PathBuf, String> {
    blocking(library.inner(), move |library| if folder { library.export(&id, &dir, &name) } else { library.export_file(&id, &dir, &name) }).await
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

/// Writes a `.livliv` ZIP package the page built into a folder under the figure's name. The bytes are the body;
/// `x-livliv` is `[dir, name, of]` as a JSON array in ASCII, `of` being the hash of the character it was made of, or null.
#[tauri::command]
async fn export_livliv(library: Shared<'_>, characters: SharedCharacters<'_>, request: tauri::ipc::Request<'_>) -> Result<PathBuf, String> {
    let (dir, name, of): (PathBuf, String, Option<String>) = request
        .headers()
        .get("x-livliv")
        .and_then(|value| serde_json::from_slice(value.as_bytes()).ok())
        .ok_or("missing x-livliv header")?;
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected raw livliv bytes".into());
    };
    let bytes = bytes.clone();
    let characters = Arc::clone(characters.inner());
    blocking(library.inner(), move |library| characters.unless_market(of.as_deref(), || library.export_livliv(&dir, &name, &bytes))).await
}

#[tauri::command]
async fn begin_bundle_frames(library: Shared<'_>, dir: Option<PathBuf>) -> Result<String, String> {
    blocking(library.inner(), move |library| library.begin_bundle_frames(dir.as_deref())).await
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
    // A name may be in any script: JSON in ASCII, as `x-picture` is.
    let rel_path: String = serde_json::from_str(&header("x-frame-path")?).map_err(|error| error.to_string())?;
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
async fn export_frames(library: Shared<'_>, session: String, dir: PathBuf, name: String) -> Result<PathBuf, String> {
    blocking(library.inner(), move |library| library.export_frames(&session, &dir, &name)).await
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

/// `blocking`, with the films.
async fn with_films<T: Send + 'static>(films: &Arc<Animations>, work: impl FnOnce(&Animations) -> Result<T, String> + Send + 'static) -> Result<T, String> {
    let films = Arc::clone(films);
    tauri::async_runtime::spawn_blocking(move || work(&films)).await.map_err(|error| error.to_string())?
}

/// `blocking`, with the characters of others'.
async fn with_characters<T: Send + 'static>(characters: &Arc<Characters>, work: impl FnOnce(&Characters) -> Result<T, String> + Send + 'static) -> Result<T, String> {
    let characters = Arc::clone(characters);
    tauri::async_runtime::spawn_blocking(move || work(&characters)).await.map_err(|error| error.to_string())?
}

#[tauri::command]
async fn characters(characters: SharedCharacters<'_>) -> Result<Vec<Value>, String> {
    with_characters(characters.inner(), |characters| characters.all()).await
}

#[tauri::command]
async fn import_character(characters: SharedCharacters<'_>, path: PathBuf) -> Result<String, String> {
    with_characters(characters.inner(), move |characters| characters.import(&path)).await
}

/// Copies a `.livliv` ZIP package produced in memory by the page into the local character shelf; gives its SHA-256.
/// `x-of` is the hash of the character it was made of.
#[tauri::command]
async fn import_character_bytes(characters: SharedCharacters<'_>, request: tauri::ipc::Request<'_>) -> Result<String, String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected raw character bytes".into());
    };
    let of = request.headers().get("x-of").and_then(|value| value.to_str().ok()).ok_or("missing x-of header")?.to_owned();
    let bytes = bytes.clone();
    with_characters(characters.inner(), move |characters| {
        let len = bytes.len() as u64;
        characters.unless_market(Some(&of), || characters.import_bytes(bytes.as_slice(), Some(len)))
    })
    .await
}

#[tauri::command]
async fn had_on_market(characters: SharedCharacters<'_>) -> Result<Vec<String>, String> {
    with_characters(characters.inner(), Characters::all_from_market).await
}

#[tauri::command]
async fn character_bytes(characters: SharedCharacters<'_>, hash: String) -> Result<Response, String> {
    Ok(Response::new(with_characters(characters.inner(), move |characters| characters.bytes(&hash)).await?))
}

#[tauri::command]
async fn keep_character(characters: SharedCharacters<'_>, character: Value) -> Result<(), String> {
    with_characters(characters.inner(), move |characters| characters.keep(&character)).await
}

#[tauri::command]
async fn remove_character(characters: SharedCharacters<'_>, hash: String) -> Result<(), String> {
    with_characters(characters.inner(), move |characters| characters.remove(&hash)).await
}

#[tauri::command(async)]
fn kept_scenes(scenes: tauri::State<'_, KeptScenes>) -> Result<Vec<Kept>, String> {
    scenes.all()
}

#[tauri::command(async)]
fn keep_scene(scenes: tauri::State<'_, KeptScenes>, scene: Value) -> Result<String, String> {
    scenes.keep(&scene)
}

#[tauri::command(async)]
fn remove_scene(scenes: tauri::State<'_, KeptScenes>, id: String) -> Result<(), String> {
    scenes.remove(&id)
}

#[tauri::command(async)]
fn scene_text(path: PathBuf) -> Result<String, String> {
    kept_scenes::text_of(&path)
}

#[tauri::command]
async fn films(films: SharedFilms<'_>) -> Result<Vec<FilmKept>, String> {
    with_films(films.inner(), |films| films.films()).await
}

/// The film's JSON text, as stored.
#[tauri::command]
async fn read_film(films: SharedFilms<'_>, id: String) -> Result<String, String> {
    with_films(films.inner(), move |films| films.read(&id)).await
}

#[tauri::command]
async fn write_film(films: SharedFilms<'_>, id: String, film: String) -> Result<(), String> {
    with_films(films.inner(), move |films| films.write(&id, &film)).await
}

/// Writes what is `wanted`, a figure or a film with its figures, as one project file in `dir`; gives where.
#[tauri::command]
async fn save_project(library: Shared<'_>, films: SharedFilms<'_>, characters: SharedCharacters<'_>, wanted: project_file::Wanted, dir: PathBuf, job: String, told: Channel<f64>) -> Result<PathBuf, String> {
    let (library, films, characters) = (Arc::clone(&library), Arc::clone(&films), Arc::clone(&characters));
    with_films(&films, move |films| films.told(&job, |share| drop(told.send(share)), |tell| project_file::save(&library, films, &characters, wanted, &dir, tell))).await
}

/// Whether the project in the file at `path` is a film's, not a figure's own.
#[tauri::command]
async fn project_has_film(library: Shared<'_>, path: PathBuf) -> Result<bool, String> {
    blocking(library.inner(), move |_| project_file::has_film(&path)).await
}

/// Takes in what is in the project in the file at `path`; gives its figures as they are here, and its film.
#[tauri::command]
async fn open_project_file(library: Shared<'_>, films: SharedFilms<'_>, characters: SharedCharacters<'_>, path: PathBuf, job: String, told: Channel<f64>) -> Result<project_file::Opened, String> {
    let (library, films, characters) = (Arc::clone(&library), Arc::clone(&films), Arc::clone(&characters));
    with_films(&films, move |films| films.told(&job, |share| drop(told.send(share)), |tell| project_file::open(&library, films, &characters, &path, tell))).await
}

/// Takes in what is in the film in the file at `path`; gives the film.
#[tauri::command]
async fn take_film(films: SharedFilms<'_>, path: PathBuf, job: String, told: Channel<f64>) -> Result<String, String> {
    with_films(films.inner(), move |films| films.told(&job, |share| drop(told.send(share)), |tell| films.take_file(&path, tell))).await
}

/// Stops writing or taking in the file of `job`: a film's, a project's or a figure that was sent.
#[tauri::command]
fn stop_film_file(films: SharedFilms<'_>, job: String) {
    films.stop_file(&job);
}

#[tauri::command]
async fn import_media(films: SharedFilms<'_>, path: PathBuf) -> Result<MediaKept, String> {
    with_films(films.inner(), move |films| films.import(&path)).await
}

/// The sounds among `paths` and in the folders among them, and what is said in each where that is written beside it.
#[tauri::command]
async fn voices(films: SharedFilms<'_>, paths: Vec<PathBuf>) -> Result<Vec<animations::Voice>, String> {
    with_films(films.inner(), move |_| animations::voices(&paths)).await
}

/// The text file at `path`, as it is: the page knows what letters it is in.
#[tauri::command]
async fn words_in(films: SharedFilms<'_>, path: PathBuf) -> Result<Response, String> {
    Ok(Response::new(with_films(films.inner(), move |_| animations::words_in(&path)).await?))
}

#[tauri::command]
async fn media_bytes(films: SharedFilms<'_>, hash: String, ext: String) -> Result<Response, String> {
    Ok(Response::new(with_films(films.inner(), move |films| films.media(&hash, &ext)).await?))
}

#[tauri::command]
async fn media_part(films: SharedFilms<'_>, hash: String, ext: String, at: u64, length: u64) -> Result<Response, String> {
    Ok(Response::new(with_films(films.inner(), move |films| films.media_part(&hash, &ext, at, length)).await?))
}

/// What a video the user gave is, for a face to be read off it where it is: it is not taken in.
#[tauri::command]
async fn look_at_video(films: SharedFilms<'_>, path: PathBuf) -> Result<animations::Looked, String> {
    with_films(films.inner(), move |_| animations::Animations::look(&path)).await
}

#[tauri::command]
async fn video_part(films: SharedFilms<'_>, path: PathBuf, at: u64, length: u64) -> Result<Response, String> {
    Ok(Response::new(with_films(films.inner(), move |_| animations::Animations::look_part(&path, at, length)).await?))
}

#[tauri::command]
async fn begin_file(films: SharedFilms<'_>, dir: PathBuf, name: String, ext: String) -> Result<String, String> {
    with_films(films.inner(), move |films| films.begin(&dir, &name, &ext)).await
}

/// Writes the body into the file `x-file` begins, from byte `x-at` on.
#[tauri::command]
async fn write_file(films: SharedFilms<'_>, request: tauri::ipc::Request<'_>) -> Result<(), String> {
    let header = |name: &str| request.headers().get(name).and_then(|value| value.to_str().ok()).map(str::to_owned).ok_or_else(|| format!("missing {name} header"));
    let session = header("x-file")?;
    let at = header("x-at")?.parse().map_err(|_| "bad x-at header")?;
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected raw file bytes".into());
    };
    let bytes = bytes.clone();
    with_films(films.inner(), move |films| films.write_at(&session, at, &bytes)).await
}

#[tauri::command]
async fn end_file(films: SharedFilms<'_>, session: String, keep: bool) -> Result<Option<PathBuf>, String> {
    with_films(films.inner(), move |films| films.end(&session, keep)).await
}

/// How Japanese lines are said, in kana.
#[tauri::command]
async fn readings(lines: Vec<String>) -> Result<Vec<String>, String> {
    tauri::async_runtime::spawn_blocking(move || readings::readings(&lines)).await.map_err(|error| error.to_string())?
}

/// Where files go when nobody chose: the user's folder of films, else of downloads.
#[tauri::command]
fn films_folder(app: tauri::AppHandle) -> Result<PathBuf, String> {
    let paths = app.path();
    paths.video_dir().or_else(|_| paths.download_dir()).map_err(|error| error.to_string())
}

/// The page is there and does what AIs ask from now on.
#[tauri::command]
fn ai_ready(bridge: SharedBridge<'_>, animations: SharedFilms<'_>, library: Shared<'_>) -> Present {
    // What the page before this one was writing no one goes on with.
    animations.abandon();
    library.abandon_bundle_frames();
    bridge.page_ready();
    bridge.present()
}

#[tauri::command]
fn ai_answer(bridge: SharedBridge<'_>, call: u64, answer: Value) {
    bridge.answer(call, answer);
}

#[tauri::command]
fn ai_cut(bridge: SharedBridge<'_>, cut: bool) -> Result<Present, String> {
    bridge.cut(cut)
}

/// What an AI's program starts to reach the studio: this program, with `--mcp`.
#[tauri::command]
fn ai_program() -> Result<PathBuf, String> {
    mcp::program().map_err(|error| error.to_string())
}

/// Generated once: with the page in it, twice would be twice the program.
fn context() -> tauri::Context {
    tauri::generate_context!()
}

/// `--mcp`: speaks for the studio to the AI's program that started this, without a window (mcp.rs).
pub fn run_mcp() -> Result<(), String> {
    // Where Tauri has the app's data (`app_data_dir`), found without starting it.
    let data = dirs::data_dir().ok_or("there is no folder for the studio's data")?.join(&context().config().identifier);
    mcp::run(&data)
}

pub fn run() {
    let context = context();
    #[cfg(target_os = "macos")]
    if !moved::at_start(&context.config().identifier) {
        return;
    }
    let studio = tauri::Builder::default();
    #[cfg(target_os = "macos")]
    let studio = studio.on_web_content_process_terminate(scenes::open_again);
    studio
        .register_uri_scheme_protocol(scenes::SCHEME, |_, request| scenes::answer(&request))
        // One window on one library: a second start would empty the first one's trials and race
        // it over figures.json. It brings the open window forward instead.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(Updates::default())
        .setup(|app| {
            let data = app.path().app_data_dir()?;
            app.manage(Arc::new(Animations::open(data.join("library"))?));
            app.manage(Arc::new(Characters::open(data.join("library"))?));
            app.manage(KeptScenes::open(&data.join("library"))?);
            let handle = app.handle().clone();
            let bridge = Arc::new(Bridge::new(
                data.join("ai-off"),
                Box::new(move |tell| {
                    let _ = match tell {
                        Tell::Call(call) => handle.emit("ai-call", call),
                        Tell::Present(present) => handle.emit("ai-present", present),
                    };
                }),
            ));
            app.manage(Arc::clone(&bridge));
            let at = bridge::place(&data);
            tauri::async_runtime::spawn(async move {
                if let Err(error) = bridge.listen(at).await {
                    eprintln!("AIs cannot reach the studio: {error}");
                }
            });
            app.manage(Arc::new(Library::open(data.join("library"))?));
            let keys = || Box::new(SystemKeys { before: moved::before(&app.config().identifier), name: app.config().identifier.clone() });
            // Under the app's own name only: one left under its old name would have the system ask once more.
            let (site, its) = (data.join("site.json"), SystemKeys { before: None, name: app.config().identifier.clone() });
            tauri::async_runtime::spawn_blocking(move || leave_site(&site, &its));
            app.manage(Arc::new(Painter::new(data.join("image-service.json"), keys())));
            app.manage(Arc::new(Account::new(data.join("account.json"), keys())));
            app.manage(Arc::new(LivLivAccount::new(data.join("livliv-account.json"), keys())));
            app.manage(Arc::new(LivLivShelf::new()));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            figures,
            import_package,
            import_made,
            package_manifest,
            package_atlas,
            edit_base,
            save_edits,
            try_edits,
            look_edits,
            use_version,
            version_times,
            rename_figure,
            set_aside,
            remove_figure,
            import_image,
            read_picture,
            keep_picture,
            image_bytes,
            image_rgba,
            take_piece,
            lay_ground,
            lay_cut,
            take_layer,
            put_layer,
            put_layer_picture,
            layers_as_made,
            image_service,
            image_service_connect,
            image_service_model,
            image_service_disconnect,
            account,
            account_begin,
            account_ask,
            account_stop,
            account_look,
            account_leave,
            account_page,
            account_handoff,
            account_receive,
            account_jobs,
            account_import_job,
            livliv_account,
            livliv_account_begin,
            livliv_account_ask,
            livliv_account_stop,
            livliv_account_look,
            livliv_account_leave,
            livliv_account_open,
            livliv_characters,
            livliv_picture,
            livliv_download,
            livliv_market,
            livliv_market_download,
            livliv_samples,
            livliv_sample_download,
            livliv_open_market,
            repaint_layer,
            export_package,
            export_picture,
            export_livliv,
            begin_bundle_frames,
            write_bundle_frame_file,
            cleanup_bundle_frames,
            export_frames,
            export_engine_bundle,
            characters,
            import_character,
            import_character_bytes,
            character_bytes,
            keep_character,
            remove_character,
            had_on_market,
            kept_scenes,
            keep_scene,
            remove_scene,
            scene_text,
            films,
            read_film,
            write_film,
            save_project,
            project_has_film,
            open_project_file,
            take_film,
            stop_film_file,
            import_media,
            voices,
            words_in,
            media_bytes,
            media_part,
            look_at_video,
            video_part,
            begin_file,
            write_file,
            end_file,
            readings,
            films_folder,
            ai_ready,
            ai_answer,
            ai_cut,
            ai_program,
            update_look,
            update_take,
            update_place,
            update_open,
        ])
        .build(context)
        .expect("the studio could not start")
        .run(|app, event| {
            // The program ends without dropping anything.
            if let tauri::RunEvent::Exit = event {
                app.state::<Arc<Animations>>().abandon();
            }
        });
}
