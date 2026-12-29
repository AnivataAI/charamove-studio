//! The studio's figures on this computer.
//!
//! Every package is kept by its id under `packages/<id>/` (`manifest.json`, `atlas.png`) and never
//! changed: a save makes a new one. A figure is a name and the packages it has been, in
//! order (`figures.json`); the last is the one shown. An edited package names the package it was
//! made on (`editBase`, docs/edit-record.md), which is kept with it.
//! A figure taken off the list stays in `figures.json`, marked `aside`, with all its packages. One removed
//! for good goes from it, and with it the packages and images nothing else here names.
//!
//! The images a record names (`add`'s picture, `assign`'s mask) are kept by their SHA-256 under
//! `images/<hash>.png`, as long as the records that name them.
//!
//! A figure of the site the studio is connected to (site.rs) is not in `figures.json`: it is on the site.
//! What is fetched of it is under `site/<id>/`, emptied each time the library opens.
//!
//! A trial (a record tried before saving) is kept under `trials/<id>/`, which is emptied each time
//! the library opens: nothing names it, and saving makes the same package again.

use std::borrow::Cow;
use std::collections::{HashMap, HashSet};
use std::fs;
use std::io::Write as _;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use myriad_figure_edit::{EditError, EditRecord, Images, LayerPicture, Outcome, PartMotion, image_id, layer_picture};
use myriad_figure_export::{ExportError, Frames, Options, PLAYBACK_VERSIONS, Package, bundle, safe_name, write_dir, write_zip_file};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::awake::Awake;
use crate::chara_file;
use crate::package_id::{is_package_id, package_id};
use crate::project_file::Hers;

pub(crate) const MANIFEST: &str = "manifest.json";
pub(crate) const ATLAS: &str = "atlas.png";
const PNG_SIGNATURE: &[u8] = b"\x89PNG\r\n\x1a\n";
/// An edited package's manifest and atlas, and what became of each step.
type Edited = (Vec<u8>, Vec<u8>, Vec<Outcome>);

const EDITED_ELSEWHERE: &str = "this figure was edited elsewhere and the package it was made on is not here";

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Figure {
    /// Stays the same while its packages change: the id of the package it was opened from.
    pub key: String,
    pub name: String,
    /// The packages it has been, oldest first, each once; never empty. None is dropped while the figure is there.
    pub versions: Vec<String>,
    /// Which of them is shown; the last when absent.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub shown: Option<usize>,
    /// Taken off the list, with all it has kept: to be put back.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub aside: bool,
    /// What the site says of it, for a figure of the site's; never written to `figures.json`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub site: Option<OnSite>,
}

/// A figure on the site: which of hers it is, and when each of its versions was made (RFC 3339; empty until
/// it is opened).
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct OnSite {
    pub kind: String,
    pub worn: bool,
    pub made: Vec<String>,
}

impl Figure {
    pub fn current(&self) -> &str {
        self.versions.get(self.shown_index()).expect("a figure has a package")
    }

    fn shown_index(&self) -> usize {
        self.shown.filter(|&index| index < self.versions.len()).unwrap_or(self.versions.len() - 1)
    }

    /// Shows package `id`, adding it as the newest version when it is not one yet.
    fn show(&mut self, id: &str) {
        let index = match self.versions.iter().position(|version| version == id) {
            Some(index) => index,
            None => {
                self.versions.push(id.to_owned());
                self.versions.len() - 1
            }
        };
        self.shown = (index + 1 != self.versions.len()).then_some(index);
    }
}

#[derive(Default, Serialize, Deserialize)]
struct Figures {
    figures: Vec<Figure>,
}

/// A save's result: the package now shown, and what became of each step.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Saved {
    pub figure: Figure,
    pub outcomes: Vec<Outcome>,
}

/// What became of the files of a figure removed.
#[derive(Debug, Serialize)]
pub struct Removed {
    /// Its packages that are gone; the others are named elsewhere.
    pub packages: Vec<String>,
    /// All that was to go is gone.
    pub whole: bool,
}

/// A trial's result: the package to show, not part of any figure, and what became of each step.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Tried {
    pub id: String,
    pub outcomes: Vec<Outcome>,
}

/// An image kept for a record, as the page places it.
#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct KeptImage {
    pub hash: String,
    pub width: u32,
    pub height: u32,
}

/// A piece taken out of a package, ready to be added to another (docs/edit-record.md §4.8).
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Taken {
    pub image: KeptImage,
    pub x: f64,
    pub y: f64,
    pub role: String,
    pub motion: Option<PartMotion>,
    /// The bones the package gives it, each from its root to its tip, on its canvas.
    pub chains: Option<Vec<Vec<[f64; 2]>>>,
    pub mount: Option<String>,
    pub label: Option<String>,
}

/// A layer already drawn over: the kept picture, and the fingerprint of the one it was made from.
#[derive(Debug, Deserialize)]
pub struct Redrawn {
    pub of: String,
    pub image: String,
}

/// A layer's picture written out: where, how large, and the canvas rectangle it is drawn over.
#[derive(Debug, Serialize)]
pub struct LayerTaken {
    pub path: PathBuf,
    pub width: u32,
    pub height: u32,
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
}

/// Where a new picture of a layer goes: the fingerprint and the pixels of the one there, and what the figure's base has.
struct Place {
    of: String,
    had: image::RgbaImage,
    first: Option<image::RgbaImage>,
}

/// A layer's picture brought back (docs/edit-record.md §4.9).
#[derive(Debug, Serialize)]
pub struct LayerPut {
    /// The fingerprint of the picture the package has.
    pub of: String,
    /// None when it is not the size needed, or is the picture the package has.
    pub image: Option<KeptImage>,
    /// What the ground's steps took out of the layer is still in the picture.
    pub again: bool,
    pub size: [u32; 2],
    pub needs: [u32; 2],
}

/// The library's image store, as the edit program reads it.
struct Store<'a>(&'a Path);

impl Images for Store<'_> {
    fn png(&self, hash: &str) -> Option<Cow<'_, [u8]>> {
        if !is_package_id(hash) {
            return None;
        }
        fs::read(self.0.join(format!("{hash}.png"))).ok().map(Cow::Owned)
    }
}

/// How the figures the studio opens are made, as a package's `figureGeneration` says it: `GENERATION` of src/generation.ts,
/// whose test reads this.
const GENERATION: &str = "a1";
/// The longest side an atlas may have (docs/format.md §1.1).
const MOST_ATLAS: u32 = 8192;
/// The most characters a figure's name has.
const MAX_NAME: usize = 64;

/// The largest side an image of a record may have (docs/edit-record.md §1).
const MAX_IMAGE_SIDE: u32 = 8192;
/// The largest file a picture is read from.
pub(crate) const MAX_IMAGE_BYTES: u64 = 256 * 1024 * 1024;

pub struct Library {
    root: PathBuf,
    /// Held while `figures.json` is read and written.
    figures: Mutex<()>,
    /// The figures of the site the studio is connected to, as last heard.
    away: Mutex<Vec<Figure>>,
    /// Packages of the site's that cannot be edited here: a picture their record names is not to be had.
    view_only: Mutex<std::collections::HashSet<String>>,
    /// The frames being drawn, by their session: the window may be covered meanwhile.
    drawing: Mutex<HashMap<String, Awake>>,
}

impl Library {
    pub fn open(root: PathBuf) -> Result<Self, String> {
        fs::create_dir_all(root.join("packages")).map_err(|error| format!("cannot make the library: {error}"))?;
        fs::create_dir_all(root.join("images")).map_err(|error| format!("cannot make the library: {error}"))?;
        for shelf in ["trials", "looks", "grounds", "cuts", "site", "gone"] {
            let _ = fs::remove_dir_all(root.join(shelf));
            fs::create_dir_all(root.join(shelf)).map_err(|error| format!("cannot make the library: {error}"))?;
        }
        let _ = fs::remove_dir_all(root.join("bundle-frames"));
        fs::create_dir_all(root.join("bundle-frames")).map_err(|error| format!("cannot make the library: {error}"))?;
        Ok(Self { root, figures: Mutex::new(()), away: Mutex::default(), view_only: Mutex::default(), drawing: Mutex::default() })
    }

    /// Takes `figures` for those of the site's. One that was fetched stays as it was: what is on the screen is
    /// tried and saved from that until it is fetched again.
    pub fn set_away(&self, figures: Vec<Figure>) {
        let mut away = self.away.lock().expect("library lock");
        let fetched = |figure: &&Figure| figure.site.as_ref().is_some_and(|site| !site.made.is_empty());
        let known: Vec<Figure> = figures.into_iter().map(|figure| away.iter().filter(fetched).find(|known| known.key == figure.key).cloned().unwrap_or(figure)).collect();
        *away = known;
    }

    /// Takes `figure` for what was known of it.
    pub fn set_away_figure(&self, figure: Figure) {
        let mut away = self.away.lock().expect("library lock");
        if let Some(known) = away.iter_mut().find(|known| known.key == figure.key) {
            *known = figure;
        }
    }

    pub fn away(&self, key: &str) -> Option<Figure> {
        self.away.lock().expect("library lock").iter().find(|figure| figure.key == key).cloned()
    }

    /// Whether package `id` is one to look at, not edit.
    pub fn view_only(&self, id: &str, only: bool) {
        let mut kept = self.view_only.lock().expect("library lock");
        if only {
            kept.insert(id.to_owned());
        } else {
            kept.remove(id);
        }
    }

    pub fn has_package(&self, id: &str) -> bool {
        is_package_id(id) && ["packages", "site"].iter().any(|shelf| self.root.join(shelf).join(id).join(MANIFEST).is_file())
    }

    /// Keeps a package the site gave as `id`, which it has to be by its content.
    pub fn keep_from_site(&self, id: &str, manifest_bytes: &[u8], atlas: &[u8]) -> Result<(), String> {
        let manifest = check_package(manifest_bytes, atlas)?;
        if package_id(atlas, &manifest) != id {
            return Err("site-other-package".into());
        }
        self.store("site", manifest_bytes, atlas, &manifest).map(drop)
    }

    /// Keeps package `id`, here only for a figure of the site's, for good.
    pub fn keep_for_good(&self, id: &str) -> Result<(), String> {
        let manifest = self.package_file(id, MANIFEST)?;
        let atlas = self.package_file(id, ATLAS)?;
        let value = check_package(&manifest, &atlas)?;
        self.store("packages", &manifest, &atlas, &value).map(drop)
    }

    /// Whether package `id` is kept here for good.
    pub(crate) fn keeps(&self, id: &str) -> bool {
        is_package_id(id) && self.root.join("packages").join(id).join(MANIFEST).is_file()
    }

    /// Where `file` of package `id` is.
    pub(crate) fn package_path(&self, id: &str, file: &str) -> Result<PathBuf, String> {
        ["packages", "site"].iter().map(|shelf| self.root.join(shelf).join(id).join(file)).find(|path| is_package_id(id) && path.is_file()).ok_or_else(|| format!("package {id} is missing its {file}"))
    }

    pub(crate) fn image_path(&self, hash: &str) -> PathBuf {
        self.root.join("images").join(format!("{hash}.png"))
    }

    /// When package `id` was kept here, ms since 1970, as its folder has it.
    pub(crate) fn kept_at(&self, id: &str) -> Option<u64> {
        let kept = fs::metadata(self.root.join("packages").join(id)).and_then(|folder| folder.modified()).ok()?;
        u64::try_from(kept.duration_since(std::time::UNIX_EPOCH).ok()?.as_millis()).ok()
    }

    /// A folder to lay what is taken in out in, until all of it is found sound; emptied with the library's others.
    pub(crate) fn lay_out(&self) -> Result<PathBuf, String> {
        let laid = self.root.join("gone").join(unique());
        ["packages", "images"].iter().try_for_each(|shelf| fs::create_dir_all(laid.join(shelf))).map_err(|error| error.to_string())?;
        Ok(laid)
    }

    /// Said of what is laid out and is not what it is named as, or is nothing the studio can use.
    pub(crate) const UNSOUND: &str = "unsound";

    /// Lays out a package that has to be `id` by its content.
    pub(crate) fn lay(&self, laid: &Path, id: &str, manifest_bytes: &[u8], atlas: &[u8]) -> Result<(), String> {
        let manifest = check_package(manifest_bytes, atlas).map_err(|error| if error.starts_with("package-") { error } else { Self::UNSOUND.into() })?;
        if package_id(atlas, &manifest) != id {
            return Err(Self::UNSOUND.into());
        }
        let dir = laid.join("packages").join(id);
        fs::create_dir_all(&dir)
            .and_then(|()| write_synced(&dir.join(ATLAS), atlas))
            .and_then(|()| write_synced(&dir.join(MANIFEST), manifest_bytes))
            .map_err(|error| error.to_string())
    }

    /// Lays out a picture that has to be `hash` by its content.
    pub(crate) fn lay_image(&self, laid: &Path, hash: &str, png: &[u8]) -> Result<(), String> {
        if image_id(png) != hash || decoded(png).is_err() {
            return Err(Self::UNSOUND.into());
        }
        write_synced(&laid.join("images").join(format!("{hash}.png")), png).map_err(|error| error.to_string())
    }

    /// Keeps all that was laid out, and `hers` as figures: one that is here already gets the versions it has not, after
    /// its own, and shows theirs when `shown`; the others are figures of their own. Gives each as it is here. `found`:
    /// the packages and the pictures that were not laid out, being kept here then; when one was removed since, nothing is
    /// done (`library-changed`).
    pub(crate) fn take_laid(&self, laid: &Path, hers: &[Hers], shown: bool, found: &[HashSet<String>; 2]) -> Result<Vec<Figure>, String> {
        // Held from here on: what is found kept is not removed before the figures are there.
        let _held = self.figures.lock().expect("library lock");
        let [packages, images] = found;
        if !packages.iter().all(|id| self.keeps(id)) || !images.iter().all(|hash| self.has_image(hash)) {
            return Err("library-changed".into());
        }
        let mut figures = self.read_figures()?;
        // Those that come together stay apart, whatever versions they share.
        let before = figures.figures.len();
        let mut new: HashSet<String> = HashSet::new();
        for shelf in ["packages", "images"] {
            for from in entries(&laid.join(shelf))? {
                let name = from.file_name().and_then(|name| name.to_str()).unwrap_or_default();
                let to = self.root.join(shelf).join(name);
                let whole = if shelf == "packages" { self.keeps(name) } else { to.is_file() };
                if !whole {
                    // Half a package, left when the studio was stopped.
                    if to.is_dir() {
                        fs::remove_dir_all(&to).map_err(|error| error.to_string())?;
                    }
                    fs::rename(&from, &to).map_err(|error| error.to_string())?;
                    new.insert(name.to_owned());
                }
            }
        }
        let mut here = Vec::new();
        for her in hers {
            for (id, made) in her.versions.iter().zip(her.made.iter().chain(std::iter::repeat(&None))) {
                // Those that are new here are as old as they were there.
                if let Some(made) = made
                    && new.contains(id)
                {
                    let when = std::time::UNIX_EPOCH + std::time::Duration::from_millis((*made).min(1 << 42));
                    let _ = fs::File::open(self.root.join("packages").join(id)).and_then(|folder| folder.set_modified(when));
                }
            }
            let mut versions: Vec<String> = Vec::new();
            for id in &her.versions {
                if !self.keeps(id) {
                    return Err(format!("package {id} is missing"));
                }
                if !versions.contains(id) {
                    versions.push(id.clone());
                }
            }
            let index = figures.figures.iter().position(|figure| figure.key == her.key && figure.versions.iter().any(|id| versions.contains(id)))
                .or_else(|| figures.figures[..before].iter().position(|figure| figure.versions.iter().any(|id| versions.contains(id))));
            let wanted = her.shown.as_ref().filter(|id| versions.contains(id)).or(versions.last()).cloned();
            let index = match index {
                Some(index) => index,
                None => {
                    let name: String = her.name.trim().chars().take(MAX_NAME).collect();
                    let name = if name.is_empty() { format!("Figure {}", &versions[0][..8]) } else { name };
                    let key = if versions.contains(&her.key) { her.key.clone() } else { versions[0].clone() };
                    figures.figures.push(Figure { key, name, versions: versions.clone(), shown: None, aside: false, site: None });
                    let index = figures.figures.len() - 1;
                    if let Some(id) = &wanted {
                        figures.figures[index].show(id);
                    }
                    index
                }
            };
            let figure = &mut figures.figures[index];
            figure.aside = false;
            let was = figure.current().to_owned();
            for id in &versions {
                if !figure.versions.contains(id) {
                    figure.versions.push(id.clone());
                }
            }
            figure.show(if shown { wanted.as_ref().unwrap_or(&was) } else { &was });
            here.push(figure.clone());
        }
        self.write_figures(&figures)?;
        Ok(here)
    }

    pub fn has_image(&self, hash: &str) -> bool {
        is_package_id(hash) && self.root.join("images").join(format!("{hash}.png")).is_file()
    }

    /// Keeps an image the site gave as `hash`, which it has to be by its content.
    pub fn keep_known_image(&self, hash: &str, png: &[u8]) -> Result<(), String> {
        if image_id(png) != hash {
            return Err("site-other-package".into());
        }
        let (width, height) = decoded(png)?.dimensions();
        self.keep_image(png, width, height).map(drop)
    }

    pub fn figures(&self) -> Result<Vec<Figure>, String> {
        let _held = self.figures.lock().expect("library lock");
        Ok(self.read_figures()?.figures)
    }

    /// Takes in the package at `path` (a `.chara` file, its folder, or its `manifest.json` or `atlas.png`) as
    /// a figure; the figure it already is when taken in before. Any other file is `not-a-package`.
    pub fn import(&self, path: &Path) -> Result<Figure, String> {
        let file = path.file_name().and_then(|name| name.to_str());
        let dir = if path.is_dir() {
            path.to_path_buf()
        } else if matches!(file, Some(MANIFEST | ATLAS)) {
            path.parent().unwrap_or(path).to_path_buf()
        } else if chara_file::is_one(path) {
            let (manifest, atlas) = chara_file::read(path)?;
            return self.take_in(path.file_stem().and_then(|name| name.to_str()).unwrap_or_default(), &manifest, &atlas);
        } else {
            return Err("not-a-package".into());
        };
        let manifest_bytes = fs::read(dir.join(MANIFEST)).map_err(|_| format!("no {MANIFEST} in {}", dir.display()))?;
        refuse_newer(&manifest_bytes)?;
        let atlas = fs::read(dir.join(ATLAS)).map_err(|_| format!("no {ATLAS} in {}", dir.display()))?;
        self.take_in(dir.file_name().and_then(|name| name.to_str()).unwrap_or_default(), &manifest_bytes, &atlas)
    }

    /// Takes in a package the page made (of a LivLiv character, src/livliv/figure.ts) as a figure `name`; the figure it
    /// already is when it was made before.
    pub fn import_made(&self, name: &str, manifest: &[u8], atlas: &[u8]) -> Result<Figure, String> {
        let (width, height) = image::ImageReader::with_format(std::io::Cursor::new(atlas), image::ImageFormat::Png)
            .into_dimensions()
            .map_err(|error| error.to_string())?;
        if width.max(height) > MOST_ATLAS {
            return Err("livliv-figure-large".into());
        }
        let name: String = name.trim().chars().take(MAX_NAME).collect();
        self.take_in(&name, manifest, atlas)
    }

    fn take_in(&self, name: &str, manifest_bytes: &[u8], atlas: &[u8]) -> Result<Figure, String> {
        let manifest = check_package(manifest_bytes, atlas)?;
        // Held from here on: a package found kept is not removed before the figure is there.
        let _held = self.figures.lock().expect("library lock");
        let id = self.store("packages", manifest_bytes, atlas, &manifest)?;
        self.keep_base(&manifest)?;
        let mut figures = self.read_figures()?;
        if let Some(found) = figures.figures.iter_mut().find(|figure| figure.versions.contains(&id)) {
            let was_aside = std::mem::take(&mut found.aside);
            let found = found.clone();
            if was_aside {
                self.write_figures(&figures)?;
            }
            return Ok(found);
        }
        let name = if name.is_empty() || is_package_id(name) { format!("Figure {}", &id[..8]) } else { name.to_owned() };
        let figure = Figure { key: id.clone(), name, versions: vec![id], shown: None, aside: false, site: None };
        figures.figures.push(figure.clone());
        self.write_figures(&figures)?;
        Ok(figure)
    }

    pub fn manifest(&self, id: &str) -> Result<Vec<u8>, String> {
        self.package_file(id, MANIFEST)
    }

    pub fn atlas(&self, id: &str) -> Result<Vec<u8>, String> {
        self.package_file(id, ATLAS)
    }

    /// The package a figure's edits are made on, for the package `id` it shows: its `editBase`, or
    /// `id` itself when no record made it. None when it was edited elsewhere and that package is
    /// not here, or a picture its record names is not: it can be looked at and exported, not edited.
    pub fn base_of(&self, id: &str) -> Result<Option<String>, String> {
        if self.view_only.lock().expect("library lock").contains(id) {
            return Ok(None);
        }
        let manifest: Value = serde_json::from_slice(&self.manifest(id)?).map_err(|error| error.to_string())?;
        let playback = manifest.get("anime25dPlayback");
        // A record this studio cannot read is told of when it is saved.
        let record = playback.and_then(|playback| playback.get("editRecord")).and_then(|record| serde_json::from_value::<EditRecord>(record.clone()).ok());
        if record.is_some_and(|record| record.images().iter().any(|hash| !self.has_image(hash))) {
            return Ok(None);
        }
        let edited = playback.is_some_and(|playback| playback.get("editRecord").is_some() || playback.get("editBase").is_some());
        match playback.and_then(|playback| playback.get("editBase")).and_then(Value::as_str) {
            None if !edited => Ok(Some(id.to_owned())),
            Some(base) if self.has_package(base) => Ok(Some(base.to_owned())),
            _ => Ok(None),
        }
    }

    /// Applies the whole `record` to the figure's base, stores the result and shows it. A record
    /// that changes nothing shows the base again.
    pub fn save(&self, key: &str, record: &EditRecord) -> Result<Saved, String> {
        // Saves come one at a time from the page (it waits on each); the figure is read here and
        // its new version added under the lock below.
        let (manifest, atlas, outcomes) = self.edit(key, record)?;
        let value: Value = serde_json::from_slice(&manifest).map_err(|error| error.to_string())?;
        let _held = self.figures.lock().expect("library lock");
        let mut figures = self.read_figures()?;
        let figure = figures.figures.iter_mut().find(|figure| figure.key == key).ok_or("no such figure")?;
        let id = self.store("packages", &manifest, &atlas, &value)?;
        self.keep_base(&value)?;
        figure.show(&id);
        let figure = figure.clone();
        self.write_figures(&figures)?;
        self.clear("trials");
        Ok(Saved { figure, outcomes })
    }

    /// What saving `record` would make, kept as a trial and not added to the figure: so a place
    /// or a motion, which the player does not preview, can be seen before saving.
    pub fn try_record(&self, key: &str, record: &EditRecord) -> Result<Tried, String> {
        self.try_on("trials", key, record)
    }

    /// The same for an AI to look at, on a shelf of its own: the trial the user has on the screen stays.
    pub fn look_record(&self, key: &str, shown: &str, record: &EditRecord) -> Result<Tried, String> {
        // One of this computer's has its versions from here alone.
        if self.away(key).is_some() {
            self.still(key, shown)?;
        }
        self.try_on("looks", key, record)
    }

    /// The figure's package is still `shown`, the one the page has: one of a site's may have been fetched anew since.
    fn still(&self, key: &str, shown: &str) -> Result<(), String> {
        if self.figure(key)?.current() == shown { Ok(()) } else { Err("site-changed".into()) }
    }

    fn try_on(&self, shelf: &str, key: &str, record: &EditRecord) -> Result<Tried, String> {
        let (manifest, atlas, outcomes) = self.edit(key, record)?;
        let value: Value = serde_json::from_slice(&manifest).map_err(|error| error.to_string())?;
        // One at a time: an atlas each would pile up over a session.
        self.clear(shelf);
        let id = self.store(shelf, &manifest, &atlas, &value)?;
        Ok(Tried { id, outcomes })
    }

    /// Saves `record`, made on a figure of the site's, on this computer: as a figure `name` here, or as a version of
    /// the one here that has `shown`, the package shown there. Nothing is told to the site.
    pub fn save_here(&self, key: &str, shown: &str, name: &str, record: &EditRecord) -> Result<Saved, String> {
        self.away(key).ok_or("site-gone")?;
        self.still(key, shown)?;
        let shown = shown.to_owned();
        let (manifest, atlas, outcomes) = self.edit(key, record)?;
        let value: Value = serde_json::from_slice(&manifest).map_err(|error| error.to_string())?;
        // What she was there is her first version here.
        self.keep_for_good(&shown)?;
        let _held = self.figures.lock().expect("library lock");
        let id = self.store("packages", &manifest, &atlas, &value)?;
        self.keep_base(&value)?;
        let mut figures = self.read_figures()?;
        let index = figures.figures.iter().position(|figure| figure.versions.contains(&shown)).unwrap_or_else(|| {
            let name: String = name.trim().chars().take(MAX_NAME).collect();
            let name = if name.is_empty() { format!("Figure {}", &shown[..8]) } else { name };
            figures.figures.push(Figure { key: shown.clone(), name, versions: vec![shown.clone()], shown: None, aside: false, site: None });
            figures.figures.len() - 1
        });
        let figure = &mut figures.figures[index];
        figure.aside = false;
        figure.show(&id);
        let figure = figure.clone();
        self.write_figures(&figures)?;
        Ok(Saved { figure, outcomes })
    }

    /// Shows the figure's version `id` again; every version stays in the list.
    pub fn use_version(&self, key: &str, id: &str) -> Result<Figure, String> {
        let _held = self.figures.lock().expect("library lock");
        let mut figures = self.read_figures()?;
        let figure = figures.figures.iter_mut().find(|figure| figure.key == key).ok_or("no such figure")?;
        if !figure.versions.iter().any(|version| version == id) {
            return Err("not a version of this figure".into());
        }
        figure.show(id);
        let figure = figure.clone();
        self.write_figures(&figures)?;
        Ok(figure)
    }

    /// When each version of figure `key` was kept here, ms since 1970, as its package's folder has it.
    pub fn version_times(&self, key: &str) -> Result<Vec<Option<u64>>, String> {
        Ok(self.figure(key)?.versions.iter().map(|id| self.kept_at(id)).collect())
    }

    /// Calls the figure `name`; a blank one leaves it as it is.
    pub fn rename(&self, key: &str, name: &str) -> Result<(), String> {
        let name: String = name.trim().chars().take(MAX_NAME).collect();
        self.change(key, |figure| {
            if !name.is_empty() {
                figure.name = name;
            }
        })
    }

    /// Takes the figure off the list or puts it back; nothing of it is removed.
    pub fn set_aside(&self, key: &str, aside: bool) -> Result<(), String> {
        self.change(key, |figure| figure.aside = aside)
    }

    /// Removes the figure from this computer for good, and with it the packages it has been and the images their
    /// records name, but for what is named elsewhere: by another figure, one of the site's or a film (what it was
    /// before too), or by the page, which gives in `kept` what its drafts and steps back name. `own`: the images only
    /// drafts of this figure name.
    pub fn remove(&self, key: &str, kept: &[String], own: &[String]) -> Result<Removed, String> {
        let _held = self.figures.lock().expect("library lock");
        let mut figures = self.read_figures()?;
        let index = figures.figures.iter().position(|figure| figure.key == key).ok_or("no such figure")?;
        let gone = figures.figures.remove(index);

        // All that is read is read before anything is removed: what cannot be, may name what would go.
        let away = self.away.lock().expect("library lock").clone();
        let mut others: HashSet<String> = figures.figures.iter().chain(&away).flat_map(|figure| figure.versions.iter().cloned()).collect();
        for id in others.clone() {
            others.extend(self.made_on(&id)?);
        }
        let mut hers: HashSet<String> = gone.versions.iter().cloned().collect();
        for id in &gone.versions {
            // One of its own that cannot be read is no reason to keep it.
            hers.extend(self.made_on(id).unwrap_or_default());
        }
        hers.retain(|id| is_package_id(id) && !others.contains(id));

        let mut named = others;
        named.extend(kept.iter().cloned());
        for file in film_files(&self.root)? {
            named.extend(read_if_there(&file)?.iter().flat_map(|film| hashes(film)));
        }
        for id in named.clone() {
            named.extend(self.made_on(&id)?);
        }
        let packages: Vec<String> = hers.iter().filter(|id| !named.contains(*id)).cloned().collect();

        // What of hers was only tried or looked at goes too.
        let mut images: HashSet<String> = own.iter().cloned().collect();
        let mut folders: Vec<PathBuf> = Vec::new();
        for shelf in ["packages", "site", "trials", "looks", "grounds", "cuts"] {
            for entry in entries(&self.root.join(shelf))? {
                let Some(manifest) = read_if_there(&entry.join(MANIFEST))? else { continue };
                let id = entry.file_name().and_then(|name| name.to_str()).unwrap_or_default();
                let goes = match shelf {
                    "packages" => packages.iter().any(|gone| gone == id),
                    "site" => false,
                    _ => hers.contains(id) || edit_base(&manifest).is_ok_and(|base| base.is_some_and(|base| hers.contains(&base))),
                };
                if goes {
                    images.extend(hashes(&manifest));
                    folders.push(entry);
                } else {
                    named.extend(hashes(&manifest));
                }
            }
        }
        // One that has lost its manifest goes as well.
        folders.extend(packages.iter().map(|id| self.root.join("packages").join(id)).filter(|folder| folder.is_dir()));
        folders.sort();
        folders.dedup();
        images.retain(|hash| self.has_image(hash) && !named.contains(hash));

        self.write_figures(&figures)?;
        let mut whole = true;
        for folder in folders {
            // Taken off its shelf at once: half a package under its name would be taken for the whole.
            let off = self.root.join("gone").join(unique());
            whole &= fs::rename(&folder, &off).and_then(|()| fs::remove_dir_all(&off)).is_ok();
        }
        for hash in images {
            whole &= fs::remove_file(self.root.join("images").join(format!("{hash}.png"))).is_ok();
        }
        Ok(Removed { packages: packages.into_iter().filter(|id| !self.root.join("packages").join(id).exists()).collect(), whole })
    }

    /// The package `id` was made on, when it is here and was made on one.
    fn made_on(&self, id: &str) -> Result<Option<String>, String> {
        if !is_package_id(id) {
            return Ok(None);
        }
        for shelf in ["packages", "site"] {
            if let Some(manifest) = read_if_there(&self.root.join(shelf).join(id).join(MANIFEST))? {
                return edit_base(&manifest).map_err(|error| format!("{id}: {error}"));
            }
        }
        Ok(None)
    }

    fn change(&self, key: &str, how: impl FnOnce(&mut Figure)) -> Result<(), String> {
        let _held = self.figures.lock().expect("library lock");
        let mut figures = self.read_figures()?;
        how(figures.figures.iter_mut().find(|figure| figure.key == key).ok_or("no such figure")?);
        self.write_figures(&figures)
    }

    /// Takes in a picture (PNG, JPEG or WebP) for an `add` step: as 8-bit RGBA, cut to what is not
    /// clear, kept by its hash. Also where it was cut from in the file, so it can be placed as drawn.
    pub fn import_image(&self, path: &Path) -> Result<(KeptImage, u32, u32), String> {
        self.import_image_bytes(&picture_file(path)?)
    }

    /// As `import_image`, for a picture the page made (a mask the brush painted).
    pub fn import_image_bytes(&self, bytes: &[u8]) -> Result<(KeptImage, u32, u32), String> {
        let (cut, left, top) = drawn_part(&decoded(bytes)?)?;
        Ok((self.keep_image(&png_of(&cut)?, cut.width(), cut.height())?, left, top))
    }

    /// Takes `target` out of package `id`, to add it to a figure (docs/edit-record.md §4.8).
    pub fn take(&self, id: &str, target: &str) -> Result<Taken, String> {
        let (manifest, atlas) = (self.manifest(id)?, self.atlas(id)?);
        let taken = myriad_figure_edit::extract(&manifest, &atlas, target).map_err(edit_refused)?.ok_or("no such piece")?;
        // Cut to what is drawn: a piece split off a garment keeps the garment's whole rectangle, and
        // an `add` step would put all of it in the atlas.
        let (image, left, top) = self.import_image_bytes(&taken.png)?;
        Ok(Taken {
            image,
            x: taken.x + f64::from(left),
            y: taken.y + f64::from(top),
            role: taken.role,
            motion: taken.motion,
            chains: taken.chains,
            mount: taken.mount,
            label: taken.label,
        })
    }

    /// The package a layer of the figure is drawn over on: `record`, the steps before the `replace`, applied
    /// (docs/edit-record.md §4.9). One is kept at a time; a trial on the screen is left alone.
    pub fn lay_ground(&self, key: &str, record: &EditRecord) -> Result<String, String> {
        self.try_on("grounds", key, record).map(|laid| laid.id)
    }

    /// The package the figure is changed on while something is split off it: `record`, those `assign` steps alone,
    /// applied. One is kept at a time, beside the ground a layer of it is drawn over on.
    pub fn lay_cut(&self, key: &str, record: &EditRecord) -> Result<String, String> {
        self.try_on("cuts", key, record).map(|laid| laid.id)
    }

    /// Writes the picture of `layer` of package `id` into `dir`, to be drawn over in another program; when `drawn`
    /// was made from it, that one, to be gone on with.
    pub fn take_layer(&self, id: &str, layer: &str, drawn: Option<&Redrawn>, dir: &Path, name: &str) -> Result<LayerTaken, String> {
        if !dir.is_absolute() {
            return Err("the folder's whole path is needed".into());
        }
        let taken = self.layer_picture(id, layer)?;
        let (width, height) = decoded(&taken.png)?.dimensions();
        let path = match drawn.filter(|drawn| drawn.of == taken.of) {
            Some(drawn) => self.export_picture(dir, name, &self.image(&drawn.image)?)?,
            None => self.export_picture(dir, name, &taken.png)?,
        };
        Ok(LayerTaken { path, width, height, x: taken.x, y: taken.y, w: taken.w, h: taken.h })
    }

    /// Takes in the picture at `path` as the new one of that layer, kept whole and as 8-bit RGBA: what a `replace`
    /// step puts pixel for pixel in the old one's place. Package `id` is the ground laid on `base`.
    pub fn put_layer(&self, base: &str, id: &str, layer: &str, path: &Path) -> Result<LayerPut, String> {
        self.put_picture(base, id, layer, decoded(&picture_file(path)?)?)
    }

    /// As `put_layer`, for a picture the page made (a file's fitted to the layer).
    pub fn put_layer_bytes(&self, base: &str, id: &str, layer: &str, bytes: &[u8]) -> Result<LayerPut, String> {
        self.put_picture(base, id, layer, decoded(bytes)?)
    }

    /// `put_layer` with what `paint` makes of the layer's picture (the one `drawn` over it, when that was made from
    /// it) and of where it lies: left, top, width and height, as shares of the canvas.
    pub fn repaint_layer(&self, base: &str, id: &str, layer: &str, drawn: Option<&Redrawn>, paint: impl FnOnce(&image::RgbaImage, [f64; 4]) -> Result<image::RgbaImage, String>) -> Result<LayerPut, String> {
        let now = self.layer_picture(id, layer)?;
        let picture = match drawn.filter(|drawn| drawn.of == now.of) {
            Some(drawn) => decoded(&self.image(&drawn.image)?)?,
            None => decoded(&now.png)?,
        };
        let manifest: Value = serde_json::from_slice(&self.manifest(id)?).map_err(|error| error.to_string())?;
        let side = |name: &str| manifest["anime25dPlayback"]["pixelCanvas"][name].as_f64().filter(|side| *side > 0.0).ok_or("no canvas size");
        let (width, height) = (side("width")?, side("height")?);
        // All of it is read before: painting takes minutes, and this ground may be gone by then, with the picture paid for.
        let place = self.place(base, id, layer)?;
        self.put_in(place, paint(&picture, [now.x / width, now.y / height, now.w / width, now.h / height])?)
    }

    /// The pictures `layers` have in package `look`, made from `base` too, each as `put_layer` takes one in: the way
    /// they look now, their colour and all. `None`: not in it.
    pub fn layers_as_made(&self, base: &str, id: &str, look: &str, layers: &[String]) -> Result<Vec<Option<LayerPut>>, String> {
        let (manifest, atlas) = (self.manifest(look)?, self.atlas(look)?);
        layers.iter().map(|layer| {
            let Some(made) = layer_picture(&manifest, &atlas, layer).map_err(edit_refused)? else { return Ok(None) };
            self.put_picture(base, id, layer, decoded(&made.png)?).map(Some)
        }).collect()
    }

    fn put_picture(&self, base: &str, id: &str, layer: &str, picture: image::RgbaImage) -> Result<LayerPut, String> {
        self.put_in(self.place(base, id, layer)?, picture)
    }

    /// What `layer` holds in package `id`, and in `base` when that is another.
    fn place(&self, base: &str, id: &str, layer: &str) -> Result<Place, String> {
        let now = self.layer_picture(id, layer)?;
        let first = if base == id { None } else { self.layer_picture(base, layer).ok().and_then(|first| decoded(&first.png).ok()) };
        Ok(Place { had: decoded(&now.png)?, of: now.of, first })
    }

    fn put_in(&self, Place { of, had, first }: Place, picture: image::RgbaImage) -> Result<LayerPut, String> {
        let (size, needs) = (picture.dimensions(), had.dimensions());
        let again = size == needs && first.is_some_and(|first| holds_again(&picture, &had, &first));
        let image = if size != needs || picture == had { None } else { Some(self.keep_image(&png_of(&picture)?, size.0, size.1)?) };
        Ok(LayerPut { of, image, again, size: size.into(), needs: needs.into() })
    }

    fn layer_picture(&self, id: &str, layer: &str) -> Result<LayerPicture, String> {
        layer_picture(&self.manifest(id)?, &self.atlas(id)?, layer).map_err(edit_refused)?.ok_or_else(|| "no such layer".into())
    }

    /// An image a record names, by its hash.
    pub fn image(&self, hash: &str) -> Result<Vec<u8>, String> {
        Store(&self.root.join("images")).png(hash).map(Cow::into_owned).ok_or_else(|| format!("image {hash} is not here"))
    }

    /// A kept image decoded, for the page to preview: its width and height (little-endian u32), then
    /// its straight 8-bit RGBA, rows top to bottom — the pixels an `add` step puts on the canvas.
    pub fn image_rgba(&self, hash: &str) -> Result<Vec<u8>, String> {
        let png = self.image(hash)?;
        let decoded = image::load_from_memory_with_format(&png, image::ImageFormat::Png).map_err(|error| error.to_string())?.to_rgba8();
        let mut bytes = Vec::with_capacity(8 + decoded.as_raw().len());
        bytes.extend_from_slice(&decoded.width().to_le_bytes());
        bytes.extend_from_slice(&decoded.height().to_le_bytes());
        bytes.extend_from_slice(decoded.as_raw());
        Ok(bytes)
    }

    fn keep_image(&self, png: &[u8], width: u32, height: u32) -> Result<KeptImage, String> {
        let hash = image_id(png);
        let path = self.root.join("images").join(format!("{hash}.png"));
        // A file already there is kept only when it is this picture: one cut short (a crash while it
        // was written) would leave every record naming it unable to be applied.
        if !fs::read(&path).is_ok_and(|kept| image_id(&kept) == hash) {
            let partial = self.root.join("images").join(format!(".{hash}.{}.partial", unique()));
            write_synced(&partial, png).and_then(|()| fs::rename(&partial, &path)).map_err(|error| {
                let _ = fs::remove_file(&partial);
                error.to_string()
            })?;
        }
        Ok(KeptImage { hash, width, height })
    }

    fn clear(&self, shelf: &str) {
        if let Ok(entries) = fs::read_dir(self.root.join(shelf)) {
            for entry in entries.flatten() {
                let _ = fs::remove_dir_all(entry.path());
            }
        }
    }

    /// The whole `record` applied to the figure's base: the manifest, the atlas and the outcomes.
    fn edit(&self, key: &str, record: &EditRecord) -> Result<Edited, String> {
        let current = self.figure(key)?.current().to_owned();
        let base = self.base_of(&current)?.ok_or(EDITED_ELSEWHERE)?;
        let manifest = self.manifest(&base)?;
        let atlas = self.atlas(&base)?;
        let images = self.root.join("images");
        let edited = myriad_figure_edit::apply_with_images(&manifest, &atlas, record, &base, &Store(&images))
            .map_err(edit_refused)?;
        Ok((edited.manifest, edited.atlas.unwrap_or(atlas), edited.outcomes))
    }

    /// Writes package `id` into a new folder `name` in `dir`, as any host reads a package.
    pub fn export(&self, id: &str, dir: &Path, name: &str) -> Result<PathBuf, String> {
        let (manifest, atlas) = (self.manifest(id)?, self.atlas(id)?);
        let safe: String = name.chars().map(|c| if c.is_alphanumeric() || c == '-' || c == '_' || c == ' ' { c } else { '_' }).collect();
        let safe = match safe.trim() {
            "" => "figure".to_owned(),
            trimmed => trimmed.to_owned(),
        };
        let mut n = 1;
        let target = loop {
            let target = if n == 1 { dir.join(&safe) } else { dir.join(format!("{safe} {n}")) };
            match fs::create_dir(&target) {
                Ok(()) => break target,
                Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists && n < 1000 => n += 1,
                Err(error) => return Err(error.to_string()),
            }
        };
        let written = fs::write(target.join(MANIFEST), manifest).and_then(|()| fs::write(target.join(ATLAS), atlas));
        if let Err(error) = written {
            let _ = fs::remove_dir_all(&target);
            return Err(error.to_string());
        }
        Ok(target)
    }

    /// Writes package `id` into `dir` as one `.chara` file, numbered when one of its name is there already.
    pub fn export_file(&self, id: &str, dir: &Path, name: &str) -> Result<PathBuf, String> {
        let (manifest, atlas) = (self.manifest(id)?, self.atlas(id)?);
        create_numbered(dir, &safe_name(name), chara_file::ENDING, |file| chara_file::write(file, &manifest, &atlas))
    }

    /// Writes a PNG of the figure into `dir`, numbered when one of its name is there already.
    pub fn export_picture(&self, dir: &Path, name: &str, png: &[u8]) -> Result<PathBuf, String> {
        if !png.starts_with(b"\x89PNG\r\n\x1a\n") {
            return Err("the picture is not a PNG".into());
        }
        create_numbered(dir, &safe_name(name), "png", |file| file.write_all(png).map_err(|error| error.to_string()))
    }

    /// Starts a temporary staging directory under `bundle-frames/` for sequence frames recorded before bundling.
    /// `target` is the folder they will go to: that they can is seen now, not once all are drawn.
    pub fn begin_bundle_frames(&self, target: Option<&Path>) -> Result<String, String> {
        let session = unique();
        if let Some(target) = target {
            if !target.is_absolute() {
                return Err("not a whole path".into());
            }
            let tried = target.join(format!(".{session}.partial"));
            fs::create_dir(&tried).and_then(|()| fs::remove_dir(&tried)).map_err(|error| error.to_string())?;
        }
        let dir = self.bundle_frames_dir(&session)?;
        fs::create_dir_all(&dir).map_err(|error| error.to_string())?;
        self.drawing.lock().expect("library lock").insert(session.clone(), Awake::new("Writing frames", true));
        Ok(session)
    }

    /// No more frames are drawn of what was begun: the page that drew them is gone.
    pub fn abandon_bundle_frames(&self) {
        self.drawing.lock().expect("library lock").clear();
    }

    /// The frames of `session` are all drawn; the studio is kept awake until what this gives is dropped.
    fn drawn(&self, session: &str) -> Option<Awake> {
        self.drawing.lock().expect("library lock").remove(session)
    }

    /// Writes one recorded frame file (`index.json`, `<clip>/<n>.png`, or a sheet with what is beside it) into a staging session.
    pub fn write_bundle_frame_file(&self, session: &str, rel_path: &str, bytes: &[u8]) -> Result<(), String> {
        let dir = self.bundle_frames_dir(session)?;
        if !dir.is_dir() {
            return Err("the frame staging session is not open".into());
        }
        let rel = safe_stage_path(rel_path)?;
        let target = dir.join(rel);
        if let Some(parent) = target.parent() {
            fs::create_dir_all(parent).map_err(|error| error.to_string())?;
        }
        fs::write(&target, bytes).map_err(|error| error.to_string())
    }

    /// Removes a temporary frame staging session directory, ignoring one already gone.
    pub fn cleanup_bundle_frames(&self, session: &str) -> Result<(), String> {
        drop(self.drawn(session));
        let dir = self.bundle_frames_dir(session)?;
        match fs::remove_dir_all(&dir) {
            Ok(()) => Ok(()),
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
            Err(error) => Err(error.to_string()),
        }
    }

    /// Puts the sequence frames or sprite sheets of `session`, with their index, into a new folder `name` in `dir`. Never into one there.
    pub fn export_frames(&self, session: &str, dir: &Path, name: &str) -> Result<PathBuf, String> {
        let _awake = self.drawn(session);
        let staged = self.bundle_frames_dir(session)?;
        let _cleanup = RemoveDirOnDrop(Some(staged.clone()));
        if !["index.json", "sprite-frames.tres", "lines.json"].iter().any(|index| staged.join(index).is_file()) {
            return Err("the frames have no index".into());
        }
        let root = safe_name(name);
        let mut n = 1;
        let target = loop {
            let target = dir.join(if n == 1 { root.clone() } else { format!("{root} {n}") });
            // Made here, so that no other can take the name meanwhile.
            match fs::create_dir(&target) {
                Ok(()) => break target,
                Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists && n < 1000 => n += 1,
                Err(error) => return Err(error.to_string()),
            }
        };
        move_into(&staged, &target).map_err(|error| {
            let _ = fs::remove_dir_all(&target);
            error.to_string()
        })?;
        Ok(target)
    }

    /// Exports package `id` as a game-engine bundle (`myriad-figure-export`), either as a folder or a zip,
    /// optionally including sequence frames from `frames_session`. Never overwrites an existing folder or zip.
    pub fn export_bundle(
        &self,
        id: &str,
        dir: &Path,
        name: &str,
        zip: bool,
        frames_session: Option<&str>,
    ) -> Result<PathBuf, String> {
        let _awake = frames_session.and_then(|session| self.drawn(session));
        let frames_dir = frames_session.map(|session| self.bundle_frames_dir(session)).transpose()?;
        let _cleanup = RemoveDirOnDrop(frames_dir.clone());
        let (manifest, atlas) = (self.manifest(id)?, self.atlas(id)?);
        let frames = frames_dir
            .as_deref()
            .map(|path| Frames::read_dir(path).map_err(|error| error.to_string()))
            .transpose()?;
        let files = bundle(
            Package { manifest: &manifest, atlas: &atlas },
            &Options { name, package_id: Some(id), frames: frames.as_ref() },
        )
        .map_err(|error| error.to_string())?;
        let root = safe_name(name);
        let mut n = 1;
        loop {
            let suffix = if n == 1 { String::new() } else { format!(" {n}") };
            let target = if zip { dir.join(format!("{root}{suffix}.zip")) } else { dir.join(format!("{root}{suffix}")) };
            let written = if zip { write_zip_file(&files, &root, &target) } else { write_dir(&files, &target) };
            match written {
                Ok(out) => return Ok(out),
                Err(ExportError::Exists(_)) if n < 1000 => n += 1,
                Err(error) => return Err(error.to_string()),
            }
        }
    }

    fn bundle_frames_dir(&self, session: &str) -> Result<PathBuf, String> {
        if session.is_empty() || session.len() > 128 || !session.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_')) {
            return Err("invalid frame staging session".into());
        }
        Ok(self.root.join("bundle-frames").join(session))
    }

    fn figure(&self, key: &str) -> Result<Figure, String> {
        if let Some(figure) = self.away(key) {
            return Ok(figure);
        }
        if crate::site::is_site_key(key) {
            return Err("site-gone".into());
        }
        let _held = self.figures.lock().expect("library lock");
        self.read_figures()?.figures.into_iter().find(|figure| figure.key == key).ok_or_else(|| "no such figure".into())
    }

    fn package_file(&self, id: &str, file: &str) -> Result<Vec<u8>, String> {
        if !is_package_id(id) {
            return Err("not a package id".into());
        }
        ["packages", "site", "trials", "looks", "grounds", "cuts"]
            .iter()
            .find_map(|shelf| fs::read(self.root.join(shelf).join(id).join(file)).ok())
            .ok_or_else(|| format!("package {id} is missing its {file}"))
    }

    /// Keeps a package under its id on `shelf` (`packages`, `site`, `trials`, `looks`, `grounds` or `cuts`) unless it is already kept for good.
    fn store(&self, shelf: &str, manifest_bytes: &[u8], atlas: &[u8], manifest: &Value) -> Result<String, String> {
        let id = package_id(atlas, manifest);
        let dir = self.root.join(shelf).join(&id);
        if dir.is_dir() || self.root.join("packages").join(&id).is_dir() {
            return Ok(id);
        }
        let partial = self.root.join(shelf).join(format!(".{id}.{}.partial", unique()));
        fs::create_dir_all(&partial).map_err(|error| error.to_string())?;
        let written = fs::write(partial.join(ATLAS), atlas)
            .and_then(|()| fs::write(partial.join(MANIFEST), manifest_bytes))
            .and_then(|()| fs::rename(&partial, &dir));
        if let Err(error) = written {
            let _ = fs::remove_dir_all(&partial);
            // Another store of the same package got there first: the same bytes are kept.
            if !dir.is_dir() {
                return Err(error.to_string());
            }
        }
        Ok(id)
    }

    /// Keeps for good the package `manifest` was made from, when it is only here for a figure of the site's.
    fn keep_base(&self, manifest: &Value) -> Result<(), String> {
        let Some(base) = manifest.pointer("/anime25dPlayback/editBase").and_then(Value::as_str).filter(|base| is_package_id(base)) else {
            return Ok(());
        };
        let dir = self.root.join("site").join(base);
        let (Ok(manifest), Ok(atlas)) = (fs::read(dir.join(MANIFEST)), fs::read(dir.join(ATLAS))) else { return Ok(()) };
        let value: Value = serde_json::from_slice(&manifest).map_err(|error| error.to_string())?;
        self.store("packages", &manifest, &atlas, &value).map(drop)
    }

    fn read_figures(&self) -> Result<Figures, String> {
        match fs::read(self.root.join("figures.json")) {
            Ok(bytes) => serde_json::from_slice(&bytes).map_err(|error| format!("figures.json: {error}")),
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(Figures::default()),
            Err(error) => Err(format!("figures.json: {error}")),
        }
    }

    fn write_figures(&self, figures: &Figures) -> Result<(), String> {
        let path = self.root.join("figures.json");
        let partial = self.root.join(format!("figures.json.{}.partial", unique()));
        let bytes = serde_json::to_vec_pretty(figures).map_err(|error| error.to_string())?;
        let written = fs::File::create(&partial)
            .and_then(|mut file| std::io::Write::write_all(&mut file, &bytes).and_then(|()| file.sync_all()))
            .and_then(|()| fs::rename(&partial, &path));
        written.map_err(|error| {
            let _ = fs::remove_file(&partial);
            error.to_string()
        })
    }
}

/// Whether a hole left in the layer (what `first` has and `now` has not) is for the most part filled in `picture`
/// with what was there: a picture drawn on the layer before a piece was split off it or taken off it brings that
/// piece back. Each hole is looked at by itself, so that a small one is not lost beside a large one.
fn holds_again(picture: &image::RgbaImage, now: &image::RgbaImage, first: &image::RgbaImage) -> bool {
    /// As much as a drawing program's colour handling moves a pixel.
    const NEAR: u8 = 8;
    /// Holes of fewer pixels are specks of an edge.
    const LEAST: usize = 64;
    let (width, height) = first.dimensions();
    if now.dimensions() != (width, height) || picture.dimensions() != (width, height) {
        return false;
    }
    let mut gone: Vec<bool> = first.pixels().zip(now.pixels()).map(|(first, now)| first[3] > 0 && now[3] == 0).collect();
    let at = |x: u32, y: u32| y as usize * width as usize + x as usize;
    let mut next = Vec::new();
    for start in (0..height).flat_map(|y| (0..width).map(move |x| (x, y))) {
        if !std::mem::take(&mut gone[at(start.0, start.1)]) {
            continue;
        }
        next.push(start);
        let (mut size, mut back) = (0usize, 0usize);
        while let Some((x, y)) = next.pop() {
            size += 1;
            back += usize::from(picture.get_pixel(x, y).0.iter().zip(first.get_pixel(x, y).0).all(|(a, b)| a.abs_diff(b) <= NEAR));
            for (x, y) in [(x.wrapping_sub(1), y), (x + 1, y), (x, y.wrapping_sub(1)), (x, y + 1)] {
                if x < width && y < height && std::mem::take(&mut gone[at(x, y)]) {
                    next.push((x, y));
                }
            }
        }
        if size >= LEAST && back * 2 > size {
            return true;
        }
    }
    false
}

/// What is in a folder; nothing in one that is not there.
fn entries(folder: &Path) -> Result<Vec<PathBuf>, String> {
    match fs::read_dir(folder) {
        Ok(found) => found.map(|entry| entry.map(|entry| entry.path())).collect::<Result<_, _>>().map_err(|error| error.to_string()),
        Err(error) if matches!(error.kind(), std::io::ErrorKind::NotFound | std::io::ErrorKind::NotADirectory) => Ok(Vec::new()),
        Err(error) => Err(error.to_string()),
    }
}

/// Every film as it is and as it was (animations.rs), in the library at `root`.
pub(crate) fn film_files(root: &Path) -> Result<Vec<PathBuf>, String> {
    let mut files = Vec::new();
    for film in entries(&root.join("animations"))? {
        files.push(film.join("animation.json"));
        files.extend(entries(&film.join("history"))?);
    }
    Ok(files)
}

pub(crate) fn read_if_there(file: &Path) -> Result<Option<Vec<u8>>, String> {
    match fs::read(file) {
        Ok(bytes) => Ok(Some(bytes)),
        Err(error) if matches!(error.kind(), std::io::ErrorKind::NotFound | std::io::ErrorKind::NotADirectory) => Ok(None),
        Err(error) => Err(format!("{}: {error}", file.display())),
    }
}

pub(crate) fn edit_base(manifest: &[u8]) -> Result<Option<String>, serde_json::Error> {
    let manifest: Value = serde_json::from_slice(manifest)?;
    Ok(manifest.pointer("/anime25dPlayback/editBase").and_then(Value::as_str).map(str::to_owned))
}

/// The packages and images a file names: every SHA-256 written in it.
pub(crate) fn hashes(bytes: &[u8]) -> impl Iterator<Item = String> + '_ {
    bytes.split(|byte| !byte.is_ascii_hexdigit()).filter(|word| word.len() == 64).filter_map(|word| String::from_utf8(word.to_vec()).ok())
}

/// The bytes of the picture file at `path`: a whole path, of a file no larger than a picture is.
fn picture_file(path: &Path) -> Result<Vec<u8>, String> {
    if !path.is_absolute() {
        return Err("the picture's whole path is needed".into());
    }
    let about = fs::metadata(path).map_err(|error| error.to_string())?;
    if !about.is_file() || about.len() > MAX_IMAGE_BYTES {
        return Err("it is not a file, or too large for a picture".into());
    }
    fs::read(path).map_err(|error| error.to_string())
}

/// A picture file's pixels, 8-bit RGBA.
fn decoded(bytes: &[u8]) -> Result<image::RgbaImage, String> {
    Ok(image::ImageReader::new(std::io::Cursor::new(bytes))
        .with_guessed_format()
        .map_err(|error| error.to_string())?
        .decode()
        .map_err(|error| format!("cannot read the picture: {error}"))?
        .to_rgba8())
}

/// `picture` cut to what is not clear, and where that was in it.
fn drawn_part(picture: &image::RgbaImage) -> Result<(image::RgbaImage, u32, u32), String> {
    let (width, height) = picture.dimensions();
    let opaque = |x: u32, y: u32| picture.get_pixel(x, y)[3] > 0;
    let rows: Vec<u32> = (0..height).filter(|&y| (0..width).any(|x| opaque(x, y))).collect();
    let columns: Vec<u32> = (0..width).filter(|&x| (0..height).any(|y| opaque(x, y))).collect();
    let (Some(&top), Some(&bottom), Some(&left), Some(&right)) = (rows.first(), rows.last(), columns.first(), columns.last())
    else {
        return Err("the picture is clear all over".into());
    };
    let cut = image::imageops::crop_imm(picture, left, top, right - left + 1, bottom - top + 1).to_image();
    if cut.width() > MAX_IMAGE_SIDE || cut.height() > MAX_IMAGE_SIDE {
        return Err(format!("the picture is larger than {MAX_IMAGE_SIDE} pixels on a side"));
    }
    Ok((cut, left, top))
}

/// The picture at `path` for the page to place, not kept: its drawn part's left, top, width and height in it and its
/// own width and height (little-endian u32), then that part as a PNG.
pub fn read_picture(path: &Path) -> Result<Vec<u8>, String> {
    let picture = decoded(&picture_file(path)?)?;
    let (cut, left, top) = drawn_part(&picture)?;
    let mut bytes: Vec<u8> = [left, top, cut.width(), cut.height(), picture.width(), picture.height()].into_iter().flat_map(u32::to_le_bytes).collect();
    bytes.extend(png_of(&cut)?);
    Ok(bytes)
}

fn png_of(picture: &image::RgbaImage) -> Result<Vec<u8>, String> {
    let mut png = Vec::new();
    image::ImageEncoder::write_image(
        image::codecs::png::PngEncoder::new(&mut png),
        picture.as_raw(),
        picture.width(),
        picture.height(),
        image::ExtendedColorType::Rgba8,
    )
    .map_err(|error| error.to_string())?;
    Ok(png)
}

/// A name no other write in flight has: the process, the time and a counter.
pub(crate) fn unique() -> String {
    use std::sync::atomic::{AtomicU64, Ordering};
    static NEXT: AtomicU64 = AtomicU64::new(0);
    let nanos = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(0, |time| time.as_nanos());
    format!("{}-{nanos}-{}", std::process::id(), NEXT.fetch_add(1, Ordering::Relaxed))
}

/// Reads the manifest; a figure made in a way this studio does not know, or written in a later format than it does, is
/// `package-newer`, whatever else is in her package; in one before those, `package-older`.
pub(crate) fn refuse_newer(manifest: &[u8]) -> Result<Value, String> {
    let manifest: Value = serde_json::from_slice(manifest).map_err(|error| format!("{MANIFEST}: {error}"))?;
    // One that says nothing was made before packages said it.
    let known = match manifest.get("figureGeneration") {
        None | Some(Value::Null) => true,
        Some(generation) => generation.as_str() == Some(GENERATION),
    };
    let version = manifest.pointer("/anime25dPlayback/version").and_then(Value::as_f64);
    let is = |test: fn(f64, f64) -> bool| version.is_some_and(|version| PLAYBACK_VERSIONS.iter().all(|known| test(version, *known as f64)));
    if !known || is(|version, known| version > known) {
        return Err("package-newer".into());
    }
    if is(|version, known| version != known) { Err("package-older".into()) } else { Ok(manifest) }
}

/// The manifest, when the two files are a package the player can draw.
fn check_package(manifest: &[u8], atlas: &[u8]) -> Result<Value, String> {
    if !atlas.starts_with(PNG_SIGNATURE) {
        return Err(format!("{ATLAS} is not a PNG image"));
    }
    let manifest = refuse_newer(manifest)?;
    let layers = manifest.pointer("/anime25dPlayback/layers").and_then(Value::as_array);
    if layers.is_none_or(Vec::is_empty) {
        return Err(format!("{MANIFEST} has no figure in it (anime25dPlayback.layers)"));
    }
    Ok(manifest)
}

fn edit_refused(error: EditError) -> String {
    match error {
        EditError::Basis => "the changes were made on another portrait".into(),
        EditError::Edited => "the package was made by edits; its edits are saved on the package it was made on".into(),
        other => other.to_string(),
    }
}

/// Makes a file `<root>.<ending>` in `dir`, numbered when one of its name is there already, and has `write` fill it;
/// it is gone again when that fails.
fn create_numbered(dir: &Path, root: &str, ending: &str, write: impl FnOnce(&mut fs::File) -> Result<(), String>) -> Result<PathBuf, String> {
    let mut n = 1;
    let (target, mut file) = loop {
        let target = if n == 1 { dir.join(format!("{root}.{ending}")) } else { dir.join(format!("{root} {n}.{ending}")) };
        match fs::File::create_new(&target) {
            Ok(file) => break (target, file),
            Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists && n < 1000 => n += 1,
            Err(error) => return Err(error.to_string()),
        }
    };
    if let Err(error) = write(&mut file) {
        drop(file);
        let _ = fs::remove_file(&target);
        return Err(error);
    }
    Ok(target)
}

/// Writes `bytes` to `path` and waits until they are on disk.
pub(crate) fn write_synced(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    let mut file = fs::File::create(path)?;
    std::io::Write::write_all(&mut file, bytes)?;
    file.sync_all()
}

fn reserved_on_windows(part: &str) -> bool {
    let stem = part.split('.').next().unwrap_or(part).to_ascii_lowercase();
    if matches!(stem.as_str(), "con" | "prn" | "aux" | "nul") {
        return true;
    }
    let mut chars = stem.chars();
    let head: String = chars.by_ref().take(3).collect();
    let rest: Vec<char> = chars.collect();
    (head == "com" || head == "lpt") && matches!(rest.as_slice(), [c] if c.is_ascii_digit() || matches!(c, '¹' | '²' | '³'))
}

fn safe_stage_path(rel: &str) -> Result<&str, String> {
    if rel == "index.json" {
        return Ok(rel);
    }
    let valid = [".png", ".json", ".tres"].iter().any(|ending| rel.ends_with(ending))
        && rel.len() <= 500
        && rel.split('/').all(|part| {
            !part.is_empty()
                && !part.starts_with('.')
                && !part.ends_with(['.', ' '])
                && part.len() <= 250
                && !reserved_on_windows(part)
                && !part.chars().any(|c| c.is_control() || matches!(c, '<' | '>' | ':' | '"' | '\\' | '|' | '?' | '*'))
        });
    if valid { Ok(rel) } else { Err(format!("invalid frame path: {rel}")) }
}

/// Moves what is in `from` into `to`; copied where they are on different disks.
fn move_into(from: &Path, to: &Path) -> std::io::Result<()> {
    for entry in fs::read_dir(from)? {
        let entry = entry?;
        let (path, target) = (entry.path(), to.join(entry.file_name()));
        if fs::rename(&path, &target).is_ok() {
            continue;
        }
        if entry.file_type()?.is_dir() {
            fs::create_dir(&target)?;
            move_into(&path, &target)?;
        } else {
            fs::copy(&path, &target)?;
        }
    }
    Ok(())
}

struct RemoveDirOnDrop(Option<PathBuf>);

impl Drop for RemoveDirOnDrop {
    fn drop(&mut self) {
        if let Some(dir) = self.0.take() {
            let _ = fs::remove_dir_all(dir);
        }
    }
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use serde_json::json;

    /// A tiny package: one 1×1 RGBA pixel and two layers, a worn one and the face.
    pub(crate) fn package(dir: &Path) {
        let atlas = {
            fn chunk(kind: &[u8], data: &[u8]) -> Vec<u8> {
                let mut out = (data.len() as u32).to_be_bytes().to_vec();
                out.extend_from_slice(kind);
                out.extend_from_slice(data);
                let mut crc_input = kind.to_vec();
                crc_input.extend_from_slice(data);
                out.extend_from_slice(&crc32(&crc_input).to_be_bytes());
                out
            }
            fn crc32(bytes: &[u8]) -> u32 {
                let mut crc = 0xffff_ffffu32;
                for byte in bytes {
                    crc ^= u32::from(*byte);
                    for _ in 0..8 {
                        crc = if crc & 1 != 0 { (crc >> 1) ^ 0xedb8_8320 } else { crc >> 1 };
                    }
                }
                !crc
            }
            let raw = [0u8, 200, 30, 40, 255];
            let mut adler = (1u32, 0u32);
            for byte in raw {
                adler.0 = (adler.0 + u32::from(byte)) % 65521;
                adler.1 = (adler.1 + adler.0) % 65521;
            }
            let mut zlib = vec![0x78, 0x01, 0x01, 5, 0, 0xfa, 0xff];
            zlib.extend_from_slice(&raw);
            zlib.extend_from_slice(&((adler.1 << 16) | adler.0).to_be_bytes());
            let mut png = PNG_SIGNATURE.to_vec();
            png.extend(chunk(b"IHDR", &[0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0]));
            png.extend(chunk(b"IDAT", &zlib));
            png.extend(chunk(b"IEND", &[]));
            png
        };
        let manifest = json!({
            "schemaVersion": 1,
            "sourceMasterAssetId": "portrait",
            "textures": [{ "id": "atlas", "url": "/atlas.png", "width": 1, "height": 1 }],
            "anime25dPlayback": { "version": 7, "layers": [
                { "name": "face", "role": "face", "z": 0, "crop": [0, 0, 1, 1] },
                { "name": "earwear", "role": "earwear", "z": 1, "crop": [0, 0, 1, 1] }
            ] }
        });
        fs::create_dir_all(dir).unwrap();
        fs::write(dir.join(MANIFEST), serde_json::to_vec(&manifest).unwrap()).unwrap();
        fs::write(dir.join(ATLAS), atlas).unwrap();
    }

    fn record(steps: Value) -> EditRecord {
        serde_json::from_value(json!({ "recordVersion": 1, "basis": { "sourceMasterAssetId": "portrait" }, "steps": steps }))
            .unwrap()
    }

    #[test]
    fn a_figure_is_taken_in_once_saved_on_its_base_and_gone_back() {
        let home = tempfile::tempdir().unwrap();
        package(&home.path().join("source").join("Mira"));
        let library = Library::open(home.path().join("library")).unwrap();

        let figure = library.import(&home.path().join("source").join("Mira")).unwrap();
        assert_eq!(figure.name, "Mira");
        assert_eq!(library.import(&home.path().join("source").join("Mira").join(MANIFEST)).unwrap(), figure);

        let off = record(json!([{ "op": "remove", "target": "earwear" }]));
        let saved = library.save(&figure.key, &off).unwrap();
        assert_eq!(saved.outcomes, [Outcome::Done]);
        assert_eq!(saved.figure.versions.len(), 2);
        assert_eq!(library.base_of(saved.figure.current()).unwrap(), Some(figure.key.clone()));

        // Saved again from the edited package, the whole record goes on the base: not twice.
        let again = library.save(&figure.key, &off).unwrap();
        assert_eq!(again.figure.versions, saved.figure.versions, "the same record on the same base is the same package");
        let none = library.save(&figure.key, &record(json!([]))).unwrap();
        assert_eq!(none.figure.current(), figure.key, "no change shows the base");

        assert_eq!(none.figure.versions.len(), 2, "showing the base again adds no version");
        library.use_version(&figure.key, saved.figure.current()).unwrap();
        let back = library.use_version(&figure.key, &figure.key).unwrap();
        assert_eq!(back.current(), figure.key);
        assert_eq!(back.versions, none.figure.versions, "going back drops no version");
        assert_eq!(library.figures().unwrap(), std::slice::from_ref(&back));

        let out = library.export(back.current(), home.path(), "Mira / edited").unwrap();
        assert!(out.join(MANIFEST).is_file() && out.join(ATLAS).is_file());
        assert_eq!(library.import(&out).unwrap().key, figure.key, "the exported package is one of the figure's");
        let again = library.export(back.current(), home.path(), "Mira / edited").unwrap();
        assert_ne!(again, out, "a second export goes into a folder of its own");
        assert!(library.export(back.current(), home.path(), "  ").unwrap().ends_with("figure"));
        assert!(library.export("not-an-id", home.path(), "x").is_err());
        assert!(!home.path().join("x").exists(), "nothing is made for a package that is not there");
    }

    #[test]
    fn what_a_package_says_of_bones_and_sleeves_is_there_after_a_save() {
        let home = tempfile::tempdir().unwrap();
        let dir = home.path().join("Mira");
        package(&dir);
        let mut manifest: Value = serde_json::from_slice(&fs::read(dir.join(MANIFEST)).unwrap()).unwrap();
        let playback = &mut manifest["anime25dPlayback"];
        // A pixel each: a colour is only changed where no other layer is cut from.
        let layer = |name: &str, role: &str, x: f64| json!({ "name": name, "role": role, "z": 0, "x": 0, "y": 0, "w": 1, "h": 1, "atlas": { "x": x, "y": 0, "w": 0.25, "h": 1 } });
        let model = json!({ "upper": 50, "fore": 40, "radius": [20, 20], "foreShift": [0, -9.5] });
        let mut arm = layer("arm-variant-wave-left", "arm-variant", 0.5);
        arm["armVariant"] = json!({ "gesture": "wave", "model": model });
        playback["layers"] = json!([layer("face", "face", 0.0), layer("earwear", "earwear", 0.25), arm]);
        image::RgbaImage::from_pixel(4, 1, image::Rgba([200, 30, 40, 255])).save(dir.join(ATLAS)).unwrap();
        let parts = json!([{ "name": "earwear", "layer": "earwear", "separate": true, "box": [0, 0, 1, 1], "anchor": [0.5, 0], "bone": "head",
            "motion": "dangle", "material": "metal", "stiffness": 0.3, "weight": 0.3, "chains": [{ "joints": [[0.5, 0], [0.5, 1]] }] }]);
        playback["partProfile"] = json!({ "version": 1, "source": "none", "parts": parts });
        fs::write(dir.join(MANIFEST), serde_json::to_vec(&manifest).unwrap()).unwrap();

        let library = Library::open(home.path().join("library")).unwrap();
        let figure = library.import(&dir).unwrap();
        let dyed = record(json!([{ "op": "recolor", "target": "earwear", "hue": 40, "saturation": 0, "lightness": 0 }]));
        let saved = library.save(&figure.key, &dyed).unwrap();
        assert_eq!(saved.outcomes, [Outcome::Done]);
        assert_ne!(saved.figure.current(), figure.key);
        let kept: Value = serde_json::from_slice(&library.manifest(saved.figure.current()).unwrap()).unwrap();
        assert_eq!(kept.pointer("/anime25dPlayback/partProfile/parts").unwrap(), &parts);
        assert_eq!(library.take(saved.figure.current(), "earwear").unwrap().chains, Some(vec![vec![[0.5, 0.0], [0.5, 1.0]]]), "it takes its bones along");
        assert_eq!(kept.pointer("/anime25dPlayback/layers/2/armVariant/model").unwrap(), &model);
    }

    #[test]
    fn a_trial_is_shown_not_kept_and_any_version_can_be_shown_again() {
        let home = tempfile::tempdir().unwrap();
        package(&home.path().join("Mira"));
        let library = Library::open(home.path().join("library")).unwrap();
        let figure = library.import(&home.path().join("Mira")).unwrap();
        let steps = record(json!([{ "op": "order", "target": "face", "above": "earwear" }]));
        let tried = library.try_record(&figure.key, &steps).unwrap();
        assert_eq!(library.figures().unwrap()[0].versions, std::slice::from_ref(&figure.key), "a trial is no version");
        assert!(library.manifest(&tried.id).is_ok());
        let saved = library.save(&figure.key, &steps).unwrap();
        assert_eq!(saved.figure.current(), tried.id, "saving makes the package tried");
        let times = library.version_times(&figure.key).unwrap();
        assert!(times.len() == 2 && times.iter().all(Option::is_some), "each was kept some time");
        let again = library.use_version(&figure.key, &figure.key).unwrap();
        assert_eq!(again.versions, [figure.key.clone(), tried.id.clone()]);
        assert_eq!(again.current(), figure.key);
        library.try_record(&figure.key, &record(json!([]))).unwrap();
        assert!(library.root.join("trials").join(&tried.id).metadata().is_err(), "only the latest trial is kept");
        assert!(library.use_version(&figure.key, &"0".repeat(64)).is_err());
        let reopened = Library::open(home.path().join("library")).unwrap();
        assert!(reopened.manifest(&tried.id).is_ok(), "the saved one is kept for good");
    }

    #[test]
    fn what_an_ai_looks_at_leaves_the_trial_there() {
        let home = tempfile::tempdir().unwrap();
        package(&home.path().join("Mira"));
        let library = Library::open(home.path().join("library")).unwrap();
        let figure = library.import(&home.path().join("Mira")).unwrap();
        let tried = library.try_record(&figure.key, &record(json!([{ "op": "order", "target": "face", "above": "earwear" }]))).unwrap();
        let looked = library.look_record(&figure.key, figure.current(), &record(json!([{ "op": "remove", "target": "earwear" }]))).unwrap();
        assert_ne!(tried.id, looked.id);
        assert!(library.manifest(&tried.id).is_ok() && library.manifest(&looked.id).is_ok());
        assert_eq!(library.figures().unwrap()[0].versions.len(), 1);
    }

    #[test]
    fn a_figure_of_the_sites_is_saved_here_and_the_site_is_left() {
        let dir = tempfile::tempdir().unwrap();
        package(&dir.path().join("in"));
        let read = |file: &str| fs::read(dir.path().join("in").join(file)).unwrap();
        let (manifest, atlas) = (read(MANIFEST), read(ATLAS));
        let id = package_id(&atlas, &serde_json::from_slice(&manifest).unwrap());
        let root = dir.path().join("library");
        let library = Library::open(root.clone()).unwrap();
        library.keep_from_site(&id, &manifest, &atlas).unwrap();
        let away = Figure { key: "site:bust".into(), name: String::new(), versions: vec![id.clone()], shown: None, aside: false, site: Some(OnSite { kind: "bust".into(), worn: true, made: vec![] }) };
        library.set_away(vec![away.clone()]);
        let off = record(json!([{ "op": "remove", "target": "earwear" }]));
        let saved = library.save_here("site:bust", &id, " Her ", &off).unwrap().figure;
        assert_eq!((saved.name.as_str(), saved.versions.len(), saved.versions[0].as_str(), saved.site.is_none()), ("Her", 2, id.as_str(), true));
        assert_eq!(library.away("site:bust").unwrap(), away);
        // Not when the site's has been fetched anew since it was opened: what is on it is not what was looked at.
        assert_eq!(library.save_here("site:bust", saved.current(), "x", &off).unwrap_err(), "site-changed");
        // Saved again it is one more of her versions, and brings her back to the list.
        library.set_aside(&saved.key, true).unwrap();
        let again = library.save_here("site:bust", &id, "Other", &record(json!([{ "op": "order", "target": "face", "above": "earwear" }]))).unwrap().figure;
        assert_eq!((again.key.as_str(), again.name.as_str(), again.versions.len(), again.aside), (saved.key.as_str(), "Her", 3, false));
        // What is only there for the site is gone when the studio is opened again; she is edited all the same.
        let reopened = Library::open(root).unwrap();
        assert_eq!(reopened.base_of(again.current()).unwrap(), Some(id.clone()));
        assert!(reopened.save_here("site:bust", &id, "x", &off).is_err());
    }

    #[test]
    fn a_package_of_the_sites_is_kept_for_good() {
        let dir = tempfile::tempdir().unwrap();
        package(&dir.path().join("in"));
        let read = |file: &str| fs::read(dir.path().join("in").join(file)).unwrap();
        let (manifest, atlas) = (read(MANIFEST), read(ATLAS));
        let id = package_id(&atlas, &serde_json::from_slice(&manifest).unwrap());
        let root = dir.path().join("library");
        let library = Library::open(root.clone()).unwrap();
        library.keep_from_site(&id, &manifest, &atlas).unwrap();
        library.keep_for_good(&id).unwrap();
        library.keep_for_good(&id).unwrap();
        // What is only there for the site is gone when the studio is opened again.
        assert_eq!(Library::open(root).unwrap().manifest(&id).unwrap(), manifest);
        assert!(library.keep_for_good(&"0".repeat(64)).is_err());
    }

    #[test]
    fn a_figure_is_removed_with_what_nothing_else_names() {
        let home = tempfile::tempdir().unwrap();
        let root = home.path().join("library");
        for (name, master) in [("Mira", "portrait"), ("Nana", "another")] {
            let dir = home.path().join(name);
            package(&dir);
            let mut manifest: Value = serde_json::from_slice(&fs::read(dir.join(MANIFEST)).unwrap()).unwrap();
            manifest["sourceMasterAssetId"] = json!(master);
            manifest["anime25dPlayback"]["layers"] = json!([{ "name": "face", "role": "face", "z": 0, "x": 0, "y": 0, "w": 1, "h": 1, "atlas": { "x": 0, "y": 0, "w": 0.25, "h": 1 } }]);
            fs::write(dir.join(MANIFEST), serde_json::to_vec(&manifest).unwrap()).unwrap();
            image::RgbaImage::from_pixel(4, 1, image::Rgba([200, 30, 40, 255])).save(dir.join(ATLAS)).unwrap();
        }
        let library = Library::open(root.clone()).unwrap();
        let picture = |shade: u8| {
            let picture = image::RgbaImage::from_pixel(2, 2, image::Rgba([shade, 0, 0, 255]));
            library.import_image_bytes(&png_of(&picture).unwrap()).unwrap().0.hash
        };
        let (own, shared, drafted, undone, stray, tried) = (picture(1), picture(2), picture(3), picture(4), picture(5), picture(6));
        let only_tried = tried.clone();
        let add = |target: &str, image: &str| json!({ "op": "add", "target": target, "label": "pin", "image": image, "x": 0, "y": 0, "mount": "face", "above": "face" });
        let mira = library.import(&home.path().join("Mira")).unwrap();
        let first = library.save(&mira.key, &record(json!([add("objects:added-a", &own)]))).unwrap();
        assert_eq!(first.outcomes, [Outcome::Done]);
        let saved = library.save(&mira.key, &record(json!([add("objects:added-a", &shared)]))).unwrap().figure;
        let nana = library.import(&home.path().join("Nana")).unwrap();
        let mut worn = record(json!([add("objects:added-a", &shared)]));
        worn.basis.source_master_asset_id = "another".into();
        let nana = library.save(&nana.key, &worn).unwrap().figure;
        let [base, edited, last] = saved.versions.clone().try_into().unwrap();

        // A film had the second of them once: it was made on the first, which stays with it.
        let film = root.join("animations").join("0123456789abcdef");
        fs::create_dir_all(film.join("history")).unwrap();
        fs::write(film.join("animation.json"), "{}").unwrap();
        fs::write(film.join("history").join("1.json"), json!({ "figure": { "package": edited } }).to_string()).unwrap();

        assert!(library.remove("nobody", &[], &[]).is_err());
        let tried = library.try_record(&mira.key, &record(json!([add("objects:added-a", &tried)]))).unwrap().id;
        let removed = library.remove(&mira.key, std::slice::from_ref(&undone), &[drafted.clone(), undone.clone()]).unwrap();
        assert!(removed.whole);
        assert_eq!(removed.packages, std::slice::from_ref(&last));
        assert!(!root.join("trials").join(tried).exists());
        assert_eq!(library.figures().unwrap(), std::slice::from_ref(&nana));
        assert_eq!([&base, &edited, &last].map(|id| library.has_package(id)), [true, true, false]);
        assert_eq!([&own, &shared, &drafted, &undone, &stray, &only_tried].map(|hash| library.has_image(hash)), [true, true, false, true, true, false], "what is worn in the film, on another, or a step back goes to stays; so does what no one has said is hers");
        assert!(nana.versions.iter().all(|id| library.has_package(id)));

        // With the film gone too, all of a figure opened again goes.
        fs::remove_dir_all(film).unwrap();
        let mira = library.import(&home.path().join("Mira")).unwrap();
        assert_eq!(mira.versions, std::slice::from_ref(&base), "it is opened as one never seen");
        library.save(&mira.key, &record(json!([add("objects:added-a", &own)]))).unwrap();
        // One of its own that cannot be read is no reason to keep it.
        fs::write(root.join("packages").join(&edited).join(MANIFEST), format!("{{\"image\": \"{own}\"")).unwrap();
        assert_eq!(library.remove(&mira.key, &[], &[]).unwrap().packages.len(), 2);
        assert_eq!([&base, &edited].map(|id| library.has_package(id)), [false, false]);
        assert!(!library.has_image(&own) && library.has_image(&shared));

        // One of the site's here, made on a package only this computer has.
        let mira = library.import(&home.path().join("Mira")).unwrap();
        library.set_away(vec![Figure { key: "site:bust".into(), name: String::new(), versions: vec![mira.key.clone()], shown: None, aside: false, site: Some(OnSite { kind: "bust".into(), worn: true, made: vec![String::new()] }) }]);
        assert!(library.remove(&mira.key, &[], &[]).unwrap().packages.is_empty() && library.has_package(&mira.key));
        // What cannot be read may name anything: nothing is removed.
        fs::create_dir_all(root.join("animations").join("broken").join("animation.json")).unwrap();
        let nanas = library.figures().unwrap();
        assert!(library.remove(&nana.key, &[], &[]).is_err());
        assert_eq!(library.figures().unwrap(), nanas);
    }

    #[test]
    fn a_figure_is_renamed_and_put_aside_with_nothing_lost() {
        let home = tempfile::tempdir().unwrap();
        package(&home.path().join("Mira"));
        let library = Library::open(home.path().join("library")).unwrap();
        let figure = library.import(&home.path().join("Mira")).unwrap();
        let saved = library.save(&figure.key, &record(json!([{ "op": "remove", "target": "earwear" }]))).unwrap().figure;

        library.rename(&figure.key, "  Mira, evening ").unwrap();
        library.rename(&figure.key, "   ").unwrap();
        assert_eq!(library.figures().unwrap()[0].name, "Mira, evening", "a blank name is not taken");
        library.rename(&figure.key, &"名".repeat(80)).unwrap();
        assert_eq!(library.figures().unwrap()[0].name.chars().count(), MAX_NAME);
        library.rename(&figure.key, "Mira, evening").unwrap();
        assert!(library.rename("nobody", "x").is_err());

        library.set_aside(&figure.key, true).unwrap();
        let reopened = Library::open(home.path().join("library")).unwrap();
        let aside = Figure { name: "Mira, evening".into(), aside: true, ..saved.clone() };
        assert_eq!(reopened.figures().unwrap(), std::slice::from_ref(&aside));
        assert!(saved.versions.iter().all(|id| reopened.manifest(id).is_ok()), "its packages stay");
        reopened.set_aside(&figure.key, false).unwrap();
        assert_eq!(reopened.figures().unwrap(), [Figure { aside: false, ..aside.clone() }]);

        reopened.set_aside(&figure.key, true).unwrap();
        let back = reopened.import(&home.path().join("Mira")).unwrap();
        assert_eq!(back, Figure { aside: false, ..aside }, "opened again, it is back with its versions");
        assert_eq!(reopened.figures().unwrap(), [back]);
    }

    #[test]
    fn a_package_is_taken_in_by_its_folder_manifest_or_atlas_and_nothing_else() {
        let home = tempfile::tempdir().unwrap();
        let source = home.path().join("Mira");
        package(&source);
        fs::write(source.join("notes.zip"), b"x").unwrap();
        let library = Library::open(home.path().join("library")).unwrap();
        let figure = library.import(&source).unwrap();
        assert_eq!(library.import(&source.join(MANIFEST)).unwrap(), figure);
        assert_eq!(library.import(&source.join(ATLAS)).unwrap(), figure);
        assert_eq!(library.import(&source.join("notes.zip")).unwrap_err(), "not-a-package");
    }

    #[test]
    fn a_figure_goes_out_as_one_file_and_comes_back_the_same() {
        let home = tempfile::tempdir().unwrap();
        let source = home.path().join("Mira");
        package(&source);
        let library = Library::open(home.path().join("library")).unwrap();
        let figure = library.import(&source).unwrap();
        let out = library.export_file(figure.current(), home.path(), "Mira / evening").unwrap();
        assert_eq!(out, home.path().join("Mira _ evening.chara"));
        assert_eq!(library.export_file(figure.current(), home.path(), "Mira / evening").unwrap(), home.path().join("Mira _ evening 2.chara"));
        assert_eq!(library.import(&out).unwrap(), figure, "the figure it is here already");

        let elsewhere = Library::open(home.path().join("elsewhere")).unwrap();
        let there = elsewhere.import(&out).unwrap();
        assert_eq!((there.name.as_str(), there.current()), ("Mira _ evening", figure.current()));
        assert_eq!(elsewhere.manifest(there.current()).unwrap(), fs::read(source.join(MANIFEST)).unwrap());
        assert_eq!(elsewhere.atlas(there.current()).unwrap(), fs::read(source.join(ATLAS)).unwrap());

        fs::write(home.path().join("game.chara"), b"{}").unwrap();
        assert_eq!(library.import(&home.path().join("game.chara")).unwrap_err(), "chara-not-one");
        assert!(library.export_file("not-an-id", home.path(), "x").is_err());
        assert!(!home.path().join("x.chara").exists());
    }

    #[test]
    fn a_figure_made_in_a_newer_way_is_told_of_and_what_she_is_stays_said() {
        let home = tempfile::tempdir().unwrap();
        let library = Library::open(home.path().join("library")).unwrap();
        let from = home.path().join("Mira");
        package(&from);
        let written = fs::read(from.join(MANIFEST)).unwrap();
        let say = |change: &dyn Fn(&mut Value)| {
            let mut manifest: Value = serde_json::from_slice(&written).unwrap();
            change(&mut manifest);
            fs::write(from.join(MANIFEST), serde_json::to_vec(&manifest).unwrap()).unwrap();
        };
        // Neither its layers nor its atlas are asked for first.
        say(&|manifest| *manifest = json!({ "figureGeneration": "z9" }));
        fs::rename(from.join(ATLAS), home.path().join("atlas.png")).unwrap();
        assert_eq!(library.import(&from).unwrap_err(), "package-newer");
        fs::rename(home.path().join("atlas.png"), from.join(ATLAS)).unwrap();
        say(&|manifest| manifest["anime25dPlayback"]["version"] = json!(99));
        assert_eq!(library.import(&from).unwrap_err(), "package-newer");
        // One before those it reads is no newer.
        say(&|manifest| manifest["anime25dPlayback"]["version"] = json!(6));
        assert_eq!(library.import(&from).unwrap_err(), "package-older");
        assert!(library.figures().unwrap().is_empty());

        // One that says how it is made says so after a save, and in what is given away.
        say(&|manifest| manifest["figureGeneration"] = json!(GENERATION));
        let figure = library.import(&from).unwrap();
        let steps = json!([{ "op": "remove", "target": "earwear" }]);
        let saved = library.save(&figure.key, &record(steps)).unwrap().figure;
        let out = library.export(saved.current(), home.path(), "Mira").unwrap();
        for manifest in [library.manifest(saved.current()).unwrap(), fs::read(out.join(MANIFEST)).unwrap()] {
            assert_eq!(serde_json::from_slice::<Value>(&manifest).unwrap()["figureGeneration"], GENERATION);
        }
    }

    #[test]
    fn a_package_the_page_made_is_taken_in_once_and_can_be_changed() {
        let home = tempfile::tempdir().unwrap();
        let source = home.path().join("Mira");
        package(&source);
        let (manifest, atlas) = (fs::read(source.join(MANIFEST)).unwrap(), fs::read(source.join(ATLAS)).unwrap());
        let library = Library::open(home.path().join("library")).unwrap();
        let figure = library.import_made(&format!(" {} ", "名".repeat(80)), &manifest, &atlas).unwrap();
        assert_eq!(figure.name, "名".repeat(MAX_NAME));
        assert_eq!(library.import_made("Again", &manifest, &atlas).unwrap(), figure, "it is the figure it was");
        assert_eq!(library.figures().unwrap().len(), 1);
        assert!(library.save(&figure.key, &record(json!([{ "op": "remove", "target": "earwear" }]))).is_ok());
        for (manifest, atlas) in [(&b"{}"[..], &atlas[..]), (&b"x"[..], &atlas[..]), (&manifest[..], &b"x"[..])] {
            assert!(library.import_made("Bad", manifest, atlas).is_err());
        }
        assert_eq!(library.figures().unwrap().len(), 1);
    }

    #[test]
    fn a_package_edited_elsewhere_is_shown_not_edited() {
        let home = tempfile::tempdir().unwrap();
        let source = home.path().join("source").join("Elsewhere");
        package(&source);
        let mut manifest: Value = serde_json::from_slice(&fs::read(source.join(MANIFEST)).unwrap()).unwrap();
        manifest["anime25dPlayback"]["editBase"] = json!("0".repeat(64));
        manifest["anime25dPlayback"]["editRecord"] = json!({ "recordVersion": 1, "basis": { "sourceMasterAssetId": "portrait" }, "steps": [] });
        fs::write(source.join(MANIFEST), serde_json::to_vec(&manifest).unwrap()).unwrap();
        let library = Library::open(home.path().join("library")).unwrap();
        let figure = library.import(&source).unwrap();
        assert_eq!(library.base_of(figure.current()).unwrap(), None);
        assert!(library.save(&figure.key, &record(json!([{ "op": "remove", "target": "earwear" }]))).is_err());
    }

    #[test]
    fn an_unreadable_figure_list_is_not_taken_for_an_empty_one() {
        let home = tempfile::tempdir().unwrap();
        let library = Library::open(home.path().to_path_buf()).unwrap();
        fs::write(home.path().join("figures.json"), b"{ not json").unwrap();
        assert!(library.figures().is_err());
        package(&home.path().join("Mira"));
        assert!(library.import(&home.path().join("Mira")).is_err(), "the list is not written over");
        assert_eq!(fs::read(home.path().join("figures.json")).unwrap(), b"{ not json");
    }

    /// `STUDIO_REAL_PACKAGE=<folder>`: a real figure taken in, an earring off and the top recoloured, saved.
    #[test]
    fn a_real_package_is_edited_and_saved() {
        let Ok(dir) = std::env::var("STUDIO_REAL_PACKAGE") else { return };
        let home = tempfile::tempdir().unwrap();
        let library = Library::open(home.path().to_path_buf()).unwrap();
        let figure = library.import(Path::new(&dir)).unwrap();
        let manifest: Value = serde_json::from_slice(&library.manifest(&figure.key).unwrap()).unwrap();
        let master = manifest["sourceMasterAssetId"].as_str().unwrap();
        let record: EditRecord = serde_json::from_value(json!({ "recordVersion": 1, "basis": { "sourceMasterAssetId": master }, "steps": [
            { "op": "recolor", "target": "recovered-earwear", "hue": 120, "saturation": 30, "lightness": 0 },
            { "op": "remove", "target": "recovered-earwear-2" }
        ] })).unwrap();
        let started = std::time::Instant::now();
        let saved = library.save(&figure.key, &record).unwrap();
        eprintln!("saved in {:?}: {:?}", started.elapsed(), saved.outcomes);
        assert_eq!(saved.outcomes, [Outcome::Done, Outcome::Done]);
        let edited: Value = serde_json::from_slice(&library.manifest(saved.figure.current()).unwrap()).unwrap();
        assert_eq!(edited["anime25dPlayback"]["editBase"], json!(figure.key));
        assert_ne!(library.atlas(saved.figure.current()).unwrap(), library.atlas(&figure.key).unwrap());

        // An earring taken out of the package and worn again as a new piece.
        let taken = library.take(&figure.key, "recovered-earwear").unwrap();
        assert_eq!(taken.role, "earwear");
        assert!(!library.image(&taken.image.hash).unwrap().is_empty());
        let add: EditRecord = serde_json::from_value(json!({ "recordVersion": 1, "basis": { "sourceMasterAssetId": master }, "steps": [
            { "op": "add", "target": "earwear:birdcage-b@l", "label": "耳饰副本", "image": taken.image.hash,
              "x": taken.x - 60.0, "y": taken.y, "mount": "earwear", "above": "recovered-earwear", "motion": taken.motion }
        ] })).unwrap();
        let started = std::time::Instant::now();
        let added = library.save(&figure.key, &add).unwrap();
        eprintln!("added in {:?}: {:?}", started.elapsed(), added.outcomes);
        assert_eq!(added.outcomes, [Outcome::Done]);
        let with: Value = serde_json::from_slice(&library.manifest(added.figure.current()).unwrap()).unwrap();
        assert!(with["anime25dPlayback"]["layers"].as_array().unwrap().iter().any(|layer| layer["name"] == "earwear:birdcage-b@l"));

        // The brush: the star brooch on the bow, painted roughly, split off the blouse as a piece of its own.
        let mut mask = image::RgbaImage::new(1134, 1511);
        for y in 1050..1140 {
            for x in 555..645 {
                mask.put_pixel(x, y, image::Rgba([255, 64, 112, 255]));
            }
        }
        let mut png = Vec::new();
        mask.write_to(&mut std::io::Cursor::new(&mut png), image::ImageFormat::Png).unwrap();
        let (kept, left, top) = library.import_image_bytes(&png).unwrap();
        assert_eq!((left, top, kept.width, kept.height), (555, 1050, 90, 90));
        let assign: EditRecord = serde_json::from_value(json!({ "recordVersion": 1, "basis": { "sourceMasterAssetId": master }, "steps": [
            { "op": "assign", "target": "objects:split-a", "label": "星星胸针", "from": "topwear", "mask": kept.hash, "x": left, "y": top, "mount": "torso" },
        ] }))
        .unwrap();
        let started = std::time::Instant::now();
        let split = library.save(&figure.key, &assign).unwrap();
        eprintln!("split off in {:?}: {:?}", started.elapsed(), split.outcomes);
        assert_eq!(split.outcomes, [Outcome::Done]);
        let with: Value = serde_json::from_slice(&library.manifest(split.figure.current()).unwrap()).unwrap();
        let brooch = with["anime25dPlayback"]["layers"].as_array().unwrap().iter().find(|layer| layer["name"] == "objects:split-a").cloned().unwrap();
        eprintln!("brooch layer: {brooch}");
        assert!(brooch["w"].as_f64().unwrap() > 10.0 && brooch["w"].as_f64().unwrap() <= 90.0);

        // A joint put right, and one the portrait was cut off before.
        let joints: EditRecord = serde_json::from_value(json!({ "recordVersion": 1, "basis": { "sourceMasterAssetId": master }, "steps": [
            { "op": "joint", "target": "elbowL", "x": 259, "y": 1317.5 },
            { "op": "joint", "target": "wristR", "x": 984, "y": 1500 },
        ] }))
        .unwrap();
        let put = library.save(&figure.key, &joints).unwrap();
        assert_eq!(put.outcomes, [Outcome::Done, Outcome::Done]);
        let with: Value = serde_json::from_slice(&library.manifest(put.figure.current()).unwrap()).unwrap();
        let skeleton = &with["anime25dPlayback"]["anchors"]["skeleton"]["joints"];
        assert_eq!((&skeleton["elbowL"]["x"], &skeleton["elbowL"]["y"]), (&json!(259.0), &json!(1317.5)));
        assert_eq!(skeleton["wristR"]["score"].as_f64(), Some(1.0));
    }

    #[test]
    fn a_picture_is_taken_in_cut_to_what_is_drawn() {
        let home = tempfile::tempdir().unwrap();
        let library = Library::open(home.path().join("library")).unwrap();
        let mut picture = image::RgbaImage::new(10, 8);
        picture.put_pixel(3, 2, image::Rgba([255, 0, 0, 255]));
        picture.put_pixel(5, 4, image::Rgba([0, 255, 0, 128]));
        let path = home.path().join("pin.png");
        picture.save(&path).unwrap();
        let (kept, left, top) = library.import_image(&path).unwrap();
        assert_eq!((kept.width, kept.height, left, top), (3, 3, 3, 2));
        assert_eq!(image_id(&library.image(&kept.hash).unwrap()), kept.hash);
        let rgba = library.image_rgba(&kept.hash).unwrap();
        assert_eq!((&rgba[..8], rgba.len()), (&[3, 0, 0, 0, 3, 0, 0, 0][..], 8 + 3 * 3 * 4));
        assert_eq!(&rgba[8..12], &[255, 0, 0, 255], "straight RGBA, the drawn part's top-left first");
        assert_eq!(&rgba[8 + (2 * 3 + 2) * 4..], &[0, 255, 0, 128], "half clear, not premultiplied");
        assert_eq!(library.import_image(&path).unwrap().0, kept, "the same picture is the same image");
        assert_eq!(library.import_image_bytes(&fs::read(&path).unwrap()).unwrap(), (kept.clone(), 3, 2), "from bytes as from a file");
        // Only read: the same part, told where it is, and nothing more in the library.
        let read = read_picture(&path).unwrap();
        assert_eq!(read[..24].chunks(4).map(|word| u32::from_le_bytes(word.try_into().unwrap())).collect::<Vec<_>>(), [3, 2, 3, 3, 10, 8]);
        assert_eq!(&read[24..], &library.image(&kept.hash).unwrap()[..]);
        let other = home.path().join("other.png");
        image::RgbaImage::from_pixel(2, 2, image::Rgba([1, 2, 3, 255])).save(&other).unwrap();
        read_picture(&other).unwrap();
        assert_eq!(fs::read_dir(home.path().join("library").join("images")).unwrap().count(), 1);
        let stored = home.path().join("library").join("images").join(format!("{}.png", kept.hash));
        let whole = fs::read(&stored).unwrap();
        fs::write(&stored, &whole[..whole.len() / 2]).unwrap();
        library.import_image(&path).unwrap();
        assert_eq!(fs::read(&stored).unwrap(), whole, "a picture cut short is written again");
        image::RgbaImage::new(4, 4).save(&path).unwrap();
        assert!(library.import_image(&path).is_err(), "a clear picture is refused");
        assert!(read_picture(&path).is_err());
        assert!(library.import_image(path.parent().unwrap()).is_err(), "a folder is no picture");
        assert!(library.import_image(Path::new("Cargo.toml")).unwrap_err().contains("whole path"), "not from where the app happens to run");
    }

    #[test]
    fn a_piece_is_taken_cut_to_what_is_drawn() {
        let home = tempfile::tempdir().unwrap();
        let source = home.path().join("Mira");
        package(&source);
        // A charm split off a blouse, in a layer the blouse's size: only two of its pixels are drawn.
        let mut atlas = image::RgbaImage::new(8, 6);
        atlas.put_pixel(5, 3, image::Rgba([255, 200, 0, 255]));
        atlas.put_pixel(6, 4, image::Rgba([255, 200, 0, 255]));
        atlas.save(source.join(ATLAS)).unwrap();
        let mut manifest: Value = serde_json::from_slice(&fs::read(source.join(MANIFEST)).unwrap()).unwrap();
        manifest["textures"][0]["width"] = json!(8);
        manifest["textures"][0]["height"] = json!(6);
        manifest["anime25dPlayback"] = json!({ "version": 9, "layers": [
            { "name": "topwear:charm", "piece": "topwear:charm", "role": "topwear", "side": null, "z": 0,
              "x": 100, "y": 200, "w": 8, "h": 6, "atlas": { "x": 0, "y": 0, "w": 1, "h": 1 } }
        ], "pieces": { "version": 1, "pieces": [{ "id": "topwear:charm", "label": "charm", "kind": "accessory", "source": "ai-vision" }] } });
        fs::write(source.join(MANIFEST), serde_json::to_vec(&manifest).unwrap()).unwrap();
        let library = Library::open(home.path().join("library")).unwrap();
        let figure = library.import(&source).unwrap();
        let taken = library.take(&figure.key, "topwear:charm").unwrap();
        assert_eq!((taken.image.width, taken.image.height), (2, 2));
        assert_eq!((taken.x, taken.y), (105.0, 203.0), "where it was drawn, not the layer's corner");
        assert_eq!(taken.label.as_deref(), Some("charm"));
    }

    #[test]
    fn what_is_split_off_is_cut_out_to_be_changed_on_and_then_like_any_piece() {
        let home = tempfile::tempdir().unwrap();
        // A coat of two pixels, the right one its brooch.
        let source = home.path().join("Mira");
        package(&source);
        let mut manifest: Value = serde_json::from_slice(&fs::read(source.join(MANIFEST)).unwrap()).unwrap();
        manifest["textures"][0]["width"] = json!(2);
        manifest["textures"][0]["height"] = json!(1);
        manifest["anime25dPlayback"]["layers"] = json!([{ "name": "topwear", "role": "topwear", "z": 0, "x": 0, "y": 0, "w": 2, "h": 1, "atlas": { "x": 0, "y": 0, "w": 1, "h": 1 } }]);
        manifest["anime25dPlayback"]["pixelCanvas"] = json!({ "width": 8, "height": 16 });
        fs::write(source.join(MANIFEST), serde_json::to_vec(&manifest).unwrap()).unwrap();
        image::RgbaImage::from_pixel(2, 1, image::Rgba([200, 30, 40, 255])).save(source.join(ATLAS)).unwrap();
        let library = Library::open(home.path().join("library")).unwrap();
        let figure = library.import(&source).unwrap();
        let mut png = Vec::new();
        image::RgbaImage::from_pixel(1, 1, image::Rgba([255; 4])).write_to(&mut std::io::Cursor::new(&mut png), image::ImageFormat::Png).unwrap();
        let mask = library.import_image_bytes(&png).unwrap().0.hash;
        let assign = json!({ "op": "assign", "target": "objects:split-a", "label": "pin", "from": "topwear", "mask": mask, "x": 1, "y": 0, "mount": "torso" });
        let record = |steps: Value| -> EditRecord { serde_json::from_value(json!({ "recordVersion": 1, "basis": { "sourceMasterAssetId": manifest["sourceMasterAssetId"] }, "steps": steps })).unwrap() };
        let layers = |id: &str| -> Vec<Value> { serde_json::from_slice::<Value>(&library.manifest(id).unwrap()).unwrap()["anime25dPlayback"]["layers"].as_array().unwrap().clone() };
        let cut = library.lay_cut(&figure.key, &record(json!([assign]))).unwrap();
        assert!(layers(&cut).iter().any(|layer| layer["name"] == "objects:split-a"));
        // A ground laid beside it leaves it there; the next cut takes its place.
        library.lay_ground(&figure.key, &record(json!([assign, { "op": "remove", "target": "objects:split-a" }]))).unwrap();
        assert!(library.atlas(&cut).is_ok());
        // What is changed of it is a record on the base itself.
        let recolor = json!({ "op": "recolor", "target": "objects:split-a", "hue": 120, "saturation": 0, "lightness": 0 });
        let coloured = library.save(&figure.key, &record(json!([assign, recolor]))).unwrap();
        assert_eq!(coloured.outcomes, [Outcome::Done, Outcome::Done]);
        assert_ne!(library.atlas(coloured.figure.current()).unwrap(), library.atlas(&cut).unwrap());
        let off = library.save(&figure.key, &record(json!([assign, { "op": "remove", "target": "objects:split-a" }]))).unwrap();
        assert_eq!(off.outcomes, [Outcome::Done, Outcome::Done]);
        let left = layers(off.figure.current());
        assert_eq!((left.len(), &left[0]["name"]), (1, &json!("topwear")));
        assert!(library.lay_cut(&figure.key, &record(json!([{ "op": "joint", "target": "nose", "x": 1, "y": 1 }]))).is_ok() && library.atlas(&cut).is_err());
    }

    #[test]
    fn a_layer_is_taken_out_drawn_over_and_put_back() {
        let home = tempfile::tempdir().unwrap();
        // A face and a bow, a pixel each.
        let source = home.path().join("Mira");
        package(&source);
        let mut manifest: Value = serde_json::from_slice(&fs::read(source.join(MANIFEST)).unwrap()).unwrap();
        let layer = |name: &str, role: &str, x: f64| json!({ "name": name, "role": role, "z": 0, "x": x * 8.0, "y": 0, "w": 4, "h": 4, "atlas": { "x": x, "y": 0, "w": 0.5, "h": 1 } });
        manifest["anime25dPlayback"]["layers"] = json!([layer("face", "face", 0.0), layer("bow", "neckwear", 0.5)]);
        manifest["anime25dPlayback"]["pixelCanvas"] = json!({ "width": 8, "height": 16 });
        fs::write(source.join(MANIFEST), serde_json::to_vec(&manifest).unwrap()).unwrap();
        image::RgbaImage::from_pixel(2, 1, image::Rgba([200, 30, 40, 255])).save(source.join(ATLAS)).unwrap();
        let library = Library::open(home.path().join("library")).unwrap();
        let figure = library.import(&source).unwrap();
        let id = figure.current();
        let taken = library.take_layer(id, "bow", None, home.path(), "bow").unwrap();
        assert_eq!((taken.width, taken.height, &taken.path), (1, 1, &home.path().join("bow.png")));
        assert_eq!((taken.x, taken.y, taken.w, taken.h), (4.0, 0.0, 4.0, 4.0));
        // Put back as it was: nothing to change.
        let same = library.put_layer(id, id, "bow", &taken.path).unwrap();
        assert!(same.image.is_none() && same.size == same.needs);
        // Of another size: said, not kept.
        image::RgbaImage::from_pixel(2, 1, image::Rgba([1, 2, 3, 255])).save(&taken.path).unwrap();
        let large = library.put_layer(id, id, "bow", &taken.path).unwrap();
        assert!(library.put_layer(id, id, "bow", home.path()).is_err() && library.put_layer(id, id, "bow", Path::new("bow.png")).is_err());
        assert!(library.take_layer(id, "bow", None, Path::new("here"), "bow").is_err());
        assert!(large.image.is_none() && large.size == [2, 1] && large.needs == [1, 1]);
        // Drawn over, in a file without alpha: kept as RGBA, and what the step puts in the atlas.
        image::RgbImage::from_pixel(1, 1, image::Rgb([9, 8, 7])).save(&taken.path).unwrap();
        let put = library.put_layer(id, id, "bow", &taken.path).unwrap();
        assert_eq!(library.put_layer_bytes(id, id, "bow", &fs::read(&taken.path).unwrap()).unwrap().image, put.image);
        let drawn = Redrawn { of: put.of, image: put.image.unwrap().hash };
        // Taken out again: the one drawn over, to go on with; the package's own, once it is not made from that.
        let pixel = |path: &Path| decoded(&fs::read(path).unwrap()).unwrap().get_pixel(0, 0).0;
        assert_eq!(pixel(&library.take_layer(id, "bow", Some(&drawn), home.path(), "again").unwrap().path), [9, 8, 7, 255]);
        let other = Redrawn { of: "0".repeat(64), image: drawn.image.clone() };
        assert_eq!(pixel(&library.take_layer(id, "bow", Some(&other), home.path(), "other").unwrap().path), [200, 30, 40, 255]);
        // Painted by words: from the one drawn over, told where it lies, and kept as a file put back is.
        let blue = image::RgbaImage::from_pixel(1, 1, image::Rgba([0, 0, 250, 255]));
        let painted = library.repaint_layer(id, id, "bow", Some(&drawn), |picture, place| {
            assert_eq!((picture.get_pixel(0, 0).0, place), ([9, 8, 7, 255], [0.5, 0.0, 0.5, 0.25]));
            Ok(blue.clone())
        }).unwrap();
        assert_eq!(painted.of, drawn.of);
        assert_eq!(decoded(&library.image(&painted.image.unwrap().hash).unwrap()).unwrap(), blue);
        assert_eq!(library.repaint_layer(id, id, "bow", None, |_, _| Err("image-busy".into())).err().unwrap(), "image-busy");
        // Another ground is laid while it is painted: what was paid for is kept all the same.
        let hue = |hue: i32| library.lay_ground(&figure.key, &record(json!([{ "op": "recolor", "target": "bow", "hue": hue, "saturation": 0, "lightness": 0 }]))).unwrap();
        let ground = hue(60);
        let late = library.repaint_layer(id, &ground, "bow", None, |_, _| {
            hue(100);
            assert!(library.manifest(&ground).is_err());
            Ok(blue.clone())
        }).unwrap();
        assert_eq!(decoded(&library.image(&late.image.unwrap().hash).unwrap()).unwrap(), blue);
        // As another package has it: taken in as one drawn over this one's.
        let tinted = library.lay_ground(&figure.key, &record(json!([{ "op": "recolor", "target": "bow", "hue": 120, "saturation": 0, "lightness": 0 }]))).unwrap();
        let made = library.layers_as_made(id, id, &tinted, &["bow".into(), "gone".into(), "face".into()]).unwrap();
        let [Some(bow), None, Some(face)] = &made[..] else { panic!("{}", made.len()) };
        assert!(bow.of == drawn.of && face.image.is_none(), "her face is as it was");
        let [r, g, _, _] = decoded(&library.image(&bow.image.as_ref().unwrap().hash).unwrap()).unwrap().get_pixel(0, 0).0;
        assert!(g > r, "the red one is green");
        // On the ground of a colour the layer holds other pixels, and the trial on the screen is still there.
        let steps = json!([{ "op": "replace", "target": "bow", "of": drawn.of, "image": drawn.image }]);
        let shown = library.try_record(&figure.key, &record(steps.clone())).unwrap().id;
        let ground = library.lay_ground(&figure.key, &record(json!([{ "op": "recolor", "target": "bow", "hue": 120, "saturation": 0, "lightness": 0 }]))).unwrap();
        assert_ne!(library.put_layer(id, &ground, "bow", &taken.path).unwrap().of, drawn.of);
        assert!(library.atlas(&shown).is_ok());
        let tried = library.try_record(&figure.key, &record(steps)).unwrap();
        assert!(matches!(tried.outcomes[..], [Outcome::Done]));
        let atlas = library.atlas(&tried.id).unwrap();
        assert_eq!(decoded(&atlas).unwrap().get_pixel(1, 0).0, [9, 8, 7, 255]);
        assert_eq!(decoded(&atlas).unwrap().get_pixel(0, 0).0, [200, 30, 40, 255]);
        assert!(library.take_layer(id, "gone", None, home.path(), "gone").is_err());
    }

    /// All her hair drawn over in a real package, layer by layer: STUDIO_HAIR_PACKAGE its folder, STUDIO_HAIR_OUT where the one made goes.
    #[test]
    fn a_real_packages_hair_is_drawn_over() {
        let Ok(dir) = std::env::var("STUDIO_HAIR_PACKAGE") else { return };
        let home = tempfile::tempdir().unwrap();
        let library = Library::open(home.path().join("library")).unwrap();
        let figure = library.import(Path::new(&dir)).unwrap();
        let id = figure.current();
        let manifest: Value = serde_json::from_slice(&library.manifest(id).unwrap()).unwrap();
        let hair = |layer: &&Value| matches!(layer["role"].as_str(), Some("front-hair" | "back-hair"));
        let layers = manifest["anime25dPlayback"]["layers"].as_array().unwrap().iter().filter(hair);
        let steps: Vec<Value> = layers
            .map(|layer| {
                let name = layer["name"].as_str().unwrap();
                let taken = library.take_layer(id, name, None, home.path(), name).unwrap();
                let mut picture = decoded(&fs::read(&taken.path).unwrap()).unwrap();
                picture.pixels_mut().for_each(|pixel| pixel.0.swap(0, 2));
                picture.save(&taken.path).unwrap();
                let put = library.put_layer(id, id, name, &taken.path).unwrap();
                assert_eq!(put.size, put.needs);
                json!({ "op": "replace", "target": name, "of": put.of, "image": put.image.unwrap().hash })
            })
            .collect();
        assert!(!steps.is_empty());
        let record = serde_json::from_value(json!({ "recordVersion": 1, "basis": { "sourceMasterAssetId": manifest["sourceMasterAssetId"] }, "steps": steps })).unwrap();
        let saved = library.save(&figure.key, &record).unwrap();
        assert!(saved.outcomes.iter().all(|outcome| *outcome == Outcome::Done), "{:?}", saved.outcomes);
        eprintln!("{} layers drawn over", steps.len());
        if let Ok(out) = std::env::var("STUDIO_HAIR_OUT") {
            library.export(saved.figure.current(), Path::new(&out), "hair").unwrap();
        }
    }

    #[test]
    fn a_picture_that_brings_back_what_was_split_off_is_told() {
        let (cloth, pin, clear, paint) = ([200, 90, 90, 255], [250, 180, 40, 255], [0; 4], [120, 60, 200, 255]);
        // Cloth with a large piece at the left and a small one at the right.
        let drawn = |large: [u8; 4], small: [u8; 4]| {
            image::RgbaImage::from_fn(60, 20, |x, _| image::Rgba(if x < 40 { large } else if (45..55).contains(&x) { small } else { cloth }))
        };
        let (first, now) = (drawn(pin, pin), drawn(clear, clear));
        assert!(holds_again(&drawn([247, 183, 45, 255], paint), &now, &first));
        assert!(holds_again(&drawn(paint, pin), &now, &first), "a small one beside a large one painted in");
        assert!(!holds_again(&drawn(paint, paint), &now, &first));
        assert!(!holds_again(&now, &now, &first));
        // Nothing was taken out; another size.
        assert!(!holds_again(&first, &first, &first));
        assert!(!holds_again(&image::RgbaImage::new(1, 1), &now, &first));
    }

    #[test]
    fn a_picture_is_written_beside_the_ones_there() {
        let home = tempfile::tempdir().unwrap();
        let library = Library::open(home.path().join("library")).unwrap();
        let png = b"\x89PNG\r\n\x1a\nrest";
        let first = library.export_picture(home.path(), "Mira / game", png).unwrap();
        assert_eq!(first, home.path().join("Mira _ game.png"));
        assert_eq!(library.export_picture(home.path(), "Mira / game", png).unwrap(), home.path().join("Mira _ game 2.png"));
        assert_eq!(fs::read(first).unwrap(), png);
        assert!(library.export_picture(home.path(), "Mira", b"<svg/>").is_err());
        assert!(library.export_picture(&home.path().join("gone"), "Mira", png).is_err());
    }

    #[test]
    fn a_bundle_is_exported_as_folder_or_zip_with_optional_frames_and_v9() {
        let home = tempfile::tempdir().unwrap();
        package(&home.path().join("source").join("Mira"));
        let library = Library::open(home.path().join("library")).unwrap();
        let figure = library.import(&home.path().join("source").join("Mira")).unwrap();

        let dest = home.path().join("out");
        fs::create_dir_all(&dest).unwrap();

        // Folder export & collision suffixing.
        let dir1 = library.export_bundle(figure.current(), &dest, "Mira / game", false, None).unwrap();
        assert_eq!(dir1, dest.join("Mira _ game"));
        assert!(dir1.join("bundle.json").is_file() && dir1.join("parameters.json").is_file());
        assert!(dir1.join("figure/manifest.json").is_file() && dir1.join("figure/atlas.png").is_file());
        let bundle_json: Value = serde_json::from_slice(&fs::read(dir1.join("bundle.json")).unwrap()).unwrap();
        assert_eq!(bundle_json["packageId"], figure.current());
        assert_eq!(bundle_json["figure"]["playbackVersion"], 7);
        assert_eq!(bundle_json["frames"], Value::Null);

        let dir2 = library.export_bundle(figure.current(), &dest, "Mira / game", false, None).unwrap();
        assert_eq!(dir2, dest.join("Mira _ game 2"));

        // Zip export & collision suffixing.
        let zip1 = library.export_bundle(figure.current(), &dest, "Mira / game", true, None).unwrap();
        assert_eq!(zip1, dest.join("Mira _ game.zip"));
        assert!(zip1.is_file());
        let zip_bytes = fs::read(&zip1).unwrap();
        assert!(zip_bytes.starts_with(b"PK\x03\x04"));
        assert!(zip_bytes.windows(b"Mira _ game/bundle.json".len()).any(|w| w == b"Mira _ game/bundle.json"));
        let zip2 = library.export_bundle(figure.current(), &dest, "Mira / game", true, None).unwrap();
        assert_eq!(zip2, dest.join("Mira _ game 2.zip"));

        // Staged sequence frames export & cleanup.
        let session = library.begin_bundle_frames(None).unwrap();
        let frame_png = fs::read(dir1.join("figure/atlas.png")).unwrap();
        library.write_bundle_frame_file(&session, "idle/0000.png", &frame_png).unwrap();
        let index = serde_json::to_vec(&json!({
            "framesVersion": 1, "fps": 30, "width": 1, "height": 1,
            "clips": [{ "name": "idle", "loop": true, "frames": ["idle/0000.png"] }]
        })).unwrap();
        library.write_bundle_frame_file(&session, "index.json", &index).unwrap();
        let dir3 = library.export_bundle(figure.current(), &dest, "Mira / with frames", false, Some(&session)).unwrap();
        assert!(dir3.join("frames/index.json").is_file() && dir3.join("frames/idle/0000.png").is_file());
        assert!(!library.bundle_frames_dir(&session).unwrap().exists(), "staging dir is cleaned up");
        assert!(library.drawing.lock().unwrap().is_empty());

        // By themselves: a folder of them, never one that is there.
        assert!(library.begin_bundle_frames(Some(&home.path().join("nowhere"))).is_err());
        assert!(library.begin_bundle_frames(Some(Path::new("here"))).is_err());
        let there = fs::read_dir(&dest).unwrap().count();
        let session = library.begin_bundle_frames(Some(&dest)).unwrap();
        library.cleanup_bundle_frames(&session).unwrap();
        assert_eq!(fs::read_dir(&dest).unwrap().count(), there);
        for expected in ["Talk", "Talk 2"] {
            let session = library.begin_bundle_frames(None).unwrap();
            library.write_bundle_frame_file(&session, "idle/0000.png", &frame_png).unwrap();
            assert!(library.export_frames(&session, &home.path().join("nowhere"), "Talk").is_err());
            let session = library.begin_bundle_frames(None).unwrap();
            library.write_bundle_frame_file(&session, "idle/0000.png", &frame_png).unwrap();
            library.write_bundle_frame_file(&session, "index.json", &index).unwrap();
            let out = library.export_frames(&session, &dest, "Talk").unwrap();
            assert_eq!(out, dest.join(expected));
            assert_eq!(Frames::read_dir(&out).unwrap().files.len(), 1);
            assert!(!library.bundle_frames_dir(&session).unwrap().exists());
        }

        // Sprite sheets, of which one may be called as anything.
        let session = library.begin_bundle_frames(None).unwrap();
        for (path, bytes) in [("index.png", &frame_png[..]), ("index.json", b"{}"), ("talk.png", &frame_png), ("talk.json", b"{}")] {
            library.write_bundle_frame_file(&session, path, bytes).unwrap();
        }
        library.write_bundle_frame_file(&session, "sprite-frames.tres", b"[gd_resource]").unwrap();
        assert!(library.write_bundle_frame_file(&session, "talk.gd", b"x").is_err());
        let out = library.export_frames(&session, &dest, "Talk").unwrap();
        assert_eq!((out.clone(), fs::read_dir(&out).unwrap().count()), (dest.join("Talk 3"), 5));

        // Error with active staging session still removes staging dir and leaves destination clean.
        let failing_session = library.begin_bundle_frames(None).unwrap();
        library.write_bundle_frame_file(&failing_session, "index.json", b"{}").unwrap();
        let empty_dest = home.path().join("empty_after_fail");
        fs::create_dir_all(&empty_dest).unwrap();
        assert!(library.export_bundle(figure.current(), &empty_dest, "fail", false, Some(&failing_session)).is_err());
        assert!(!library.bundle_frames_dir(&failing_session).unwrap().exists());
        assert_eq!(fs::read_dir(&empty_dest).unwrap().count(), 0);

        // Path traversal, Windows reserved names, closed sessions & idempotent cleanup.
        let bad_session = library.begin_bundle_frames(None).unwrap();
        assert!(library.write_bundle_frame_file(&bad_session, "../escape.png", &frame_png).is_err());
        for path in ["/etc/x.png", "a/../b.png", "a\\b.png", "a:b.png", "a /0000.png", "a\n.png", ".a/0000.png", "NUL.png"] {
            assert!(library.write_bundle_frame_file(&bad_session, path, &frame_png).is_err(), "{path}");
        }
        // Called as the voice of a line is.
        library.write_bundle_frame_file(&bad_session, "cues/第1句 「おはよう」.json", b"{}").unwrap();
        assert!(library.write_bundle_frame_file(&bad_session, "con/0000.png", &frame_png).is_err());
        assert!(library.write_bundle_frame_file("../bad", "index.json", &index).is_err());
        library.cleanup_bundle_frames(&bad_session).unwrap();
        library.cleanup_bundle_frames(&bad_session).unwrap();
        assert!(library.write_bundle_frame_file(&bad_session, "index.json", &index).is_err());
        assert!(!library.bundle_frames_dir(&bad_session).unwrap().exists());

        // Invalid package id leaves destination untouched.
        let missing_dest = home.path().join("untouched");
        fs::create_dir_all(&missing_dest).unwrap();
        assert!(library.export_bundle("not-an-id", &missing_dest, "x", false, None).is_err());
        assert_eq!(fs::read_dir(&missing_dest).unwrap().count(), 0);

        // Version 9 playback package bundles cleanly.
        let v9_dir = home.path().join("source").join("V9");
        package(&v9_dir);
        let mut v9_manifest: Value = serde_json::from_slice(&fs::read(v9_dir.join(MANIFEST)).unwrap()).unwrap();
        v9_manifest["anime25dPlayback"]["version"] = json!(9);
        fs::write(v9_dir.join(MANIFEST), serde_json::to_vec(&v9_manifest).unwrap()).unwrap();
        let v9_fig = library.import(&v9_dir).unwrap();
        let v9_out = library.export_bundle(v9_fig.current(), &dest, "V9", false, None).unwrap();
        let v9_bundle: Value = serde_json::from_slice(&fs::read(v9_out.join("bundle.json")).unwrap()).unwrap();
        assert_eq!(v9_bundle["figure"]["playbackVersion"], 9);
    }

    #[test]
    fn what_is_not_a_package_is_refused() {
        let home = tempfile::tempdir().unwrap();
        let library = Library::open(home.path().join("library")).unwrap();
        let dir = home.path().join("bad");
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join(MANIFEST), b"{}").unwrap();
        fs::write(dir.join(ATLAS), b"not a png").unwrap();
        assert!(library.import(&dir).is_err());
        assert!(library.import(&home.path().join("nowhere")).is_err());
    }
}
