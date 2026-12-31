//! Work in one file, `.charaproj`, to go on with on another computer: a figure with all she has been here and what was
//! not saved of her, or a film with the figures in it. A zip of `project.json`, which says what is in it (`Project`
//! below), and the rest as it is kept here:
//!
//! - `packages/<id>/manifest.json`, deflated, and `atlas.png`: each version of a figure, and what it was made on;
//! - `images/<hash>.png`: the pictures the figures' records and drafts name;
//! - `animation.json` and `media/<hash>.<ext>`: the film, as in a `.charafilm` (film_file.rs);
//! - `characters/<hash>.<ext>`: the files of others' characters in it.
//!
//! One comes from anyone: nothing in it is taken by the name it has there, only what the figures and the film name, by
//! its content, and no more than may be.

use std::collections::{BTreeMap, BTreeSet, HashSet};
use std::fs::{self, File};
use std::io::{BufWriter, Read, Write};
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use serde_json::Value;
use zip::result::ZipError;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

use crate::animations::{Animations, FILM};
use crate::characters::Characters;
use crate::chara_file::{MOST_ATLAS, MOST_MANIFEST};
use crate::film_file::{MOST_ALL, MOST_FILES, MOST_FILM, Telling, Told, entry, film_in, media_of, trim};
use crate::library::{ATLAS, Figure, Library, MANIFEST, MAX_IMAGE_BYTES, edit_base, hashes};
use crate::livliv_shelf::valid_from_token;
use crate::package_id::is_package_id;

pub const ENDING: &str = "charaproj";
const ABOUT: &str = "project.json";
/// This studio's version.
const OWN: &str = env!("CARGO_PKG_VERSION");
const FORMAT: &str = "charamove-project";
/// Version 1: self-contained figures and characters; version 2: carries `elsewhere` references for Market characters.
const VERSION: u64 = 1;
const VERSION_ELSEWHERE: u64 = 2;
const MOST_ABOUT: u64 = 64 * 1024 * 1024;
/// More than a film has; what else there is is left.
const MOST_FIGURES: usize = 100;
/// Two for each version of a figure, and all else.
const MOST_ENTRIES: usize = 20_000;

const NOT_ONE: &str = "project-not-one";
const LARGE: &str = "project-large";
/// Said of what is to be written, where opening it says `LARGE`.
const MUCH: &str = "project-much";
const BROKEN: &str = "project-broken";
const NEWER: &str = "project-newer";

/// What was left unsaved on a figure: the package it is made on, and the draft as the page keeps it.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Unsaved {
    pub base: String,
    pub draft: Value,
}

/// A figure as a project has her.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Hers {
    /// What the film calls her by, and the studio she is from.
    pub key: String,
    pub name: String,
    /// Oldest first.
    pub versions: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub shown: Option<String>,
    /// When each was kept, ms since 1970.
    #[serde(default)]
    pub made: Vec<Option<u64>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub unsaved: Option<Unsaved>,
}

/// Remote provenance for a LivLiv character omitted from `.charaproj` (fetched by the recipient from LivLiv).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct ElsewhereFrom {
    pub shelf: String,
    pub id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rev: Option<String>,
}

/// A LivLiv Market character referenced by the film whose bytes are intentionally omitted from the project zip.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Elsewhere {
    pub hash: String,
    pub name: String,
    pub from: ElsewhereFrom,
}

#[derive(Serialize, Deserialize)]
struct Project {
    format: String,
    version: u64,
    /// The version of the studio that wrote it: one that opens it.
    #[serde(default)]
    studio: String,
    #[serde(default)]
    figures: Vec<Hers>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    elsewhere: Vec<Elsewhere>,
}

/// What the page asks to be written.
#[derive(Debug, Deserialize)]
pub struct Wanted {
    /// The file's.
    pub name: String,
    pub film: Option<String>,
    pub figures: Vec<Hers>,
}

#[derive(Debug, Serialize)]
pub struct Arrived {
    /// What she is called in the film there.
    pub key: String,
    /// The figure she is here.
    pub figure: Figure,
    pub unsaved: Option<Unsaved>,
}

#[derive(Debug, Serialize)]
pub struct Opened {
    pub figures: Vec<Arrived>,
    /// Its text; not kept before the page could read it.
    pub film: Option<String>,
    /// Those of others' characters that came with it: the page reads and keeps what they are.
    pub characters: Vec<String>,
    /// Characters whose files were omitted (e.g. LivLiv Market) and must be fetched by the recipient.
    pub elsewhere: Vec<Elsewhere>,
}

fn parse_from(value: &Value) -> Option<ElsewhereFrom> {
    let shelf = value.get("shelf").and_then(Value::as_str)?;
    if !matches!(shelf, "mine" | "market" | "sample") {
        return None;
    }
    let id = value.get("id").and_then(Value::as_str).filter(|id| valid_from_token(id))?;
    let rev = match value.get("rev") {
        None | Some(Value::Null) => None,
        Some(Value::String(rev)) if valid_from_token(rev) => Some(rev.clone()),
        _ => return None,
    };
    Some(ElsewhereFrom { shelf: shelf.to_owned(), id: id.to_owned(), rev })
}

fn clean_name(raw: &str) -> String {
    raw.chars()
        .map(|ch| if ch.is_control() { ' ' } else { ch })
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .chars()
        .take(120)
        .collect()
}

/// Walks a film JSON tree (including `figure`, `others`, and `plan`) for LivLiv figures, collecting their names and
/// any `market` provenance so Market packages are omitted even when their bytes are not on this computer.
fn collect_livliv_refs(value: &Value, names: &mut BTreeMap<String, String>, market: &mut BTreeMap<String, ElsewhereFrom>) {
    match value {
        Value::Object(map) => {
            if map.get("kind").and_then(Value::as_str) == Some("livliv")
                && let Some(hash) = map.get("package").and_then(Value::as_str).filter(|hash| is_package_id(hash))
            {
                if let Some(name) = map.get("name").and_then(Value::as_str) {
                    let clean = clean_name(name);
                    if !clean.is_empty() {
                        names.entry(hash.to_owned()).or_insert(clean);
                    }
                }
                if let Some(from) = map.get("from").and_then(parse_from)
                    && from.shelf == "market"
                {
                    market
                        .entry(hash.to_owned())
                        .and_modify(|existing| {
                            if existing.rev.is_none() && from.rev.is_some() {
                                *existing = from.clone();
                            }
                        })
                        .or_insert(from);
                }
            }
            for child in map.values() {
                collect_livliv_refs(child, names, market);
            }
        }
        Value::Array(items) => {
            for child in items {
                collect_livliv_refs(child, names, market);
            }
        }
        _ => {}
    }
}

/// Whether what was told of a character has one of the Market's licences (as `isMarket` in src/livliv/rights.ts).
fn is_market_licence(told: &Value) -> bool {
    const MARKET: &str = "licenseref-livliv-market";
    let id = told.pointer("/about/license/id").and_then(Value::as_str).unwrap_or_default().to_ascii_lowercase();
    id.strip_prefix(MARKET).is_some_and(|rest| !rest.starts_with(|next: char| next.is_ascii_alphanumeric() || next == '_'))
}

fn valid_elsewhere(entry: &Elsewhere) -> bool {
    is_package_id(&entry.hash)
        && matches!(entry.from.shelf.as_str(), "mine" | "market" | "sample")
        && valid_from_token(&entry.from.id)
        && entry.from.rev.as_deref().is_none_or(valid_from_token)
}

/// What `text` names that is one of `there`.
fn named<'a>(text: &'a [u8], there: impl Fn(&str) -> bool + 'a) -> impl Iterator<Item = String> + 'a {
    hashes(text).filter(move |hash| there(hash))
}

fn package_entry(id: &str, file: &str) -> String {
    format!("packages/{id}/{file}")
}

fn image_entry(hash: &str) -> String {
    format!("images/{hash}.png")
}

/// Writes what is `wanted` as a file in `dir`; gives where. `tell` has how far it is, and says whether to go on.
pub fn save(library: &Library, films: &Animations, characters: &Characters, wanted: Wanted, dir: &Path, tell: &dyn Fn(f64) -> bool) -> Result<PathBuf, String> {
    // Files of theirs go into it: none comes to be the Market's until it is written.
    let _telling = characters.telling();
    let mut texts: Vec<(String, Vec<u8>)> = Vec::new();
    let mut files: Vec<(String, PathBuf)> = Vec::new();
    let mut elsewhere: Vec<Elsewhere> = Vec::new();
    if let Some(id) = &wanted.film {
        let mut film: Value = serde_json::from_str(&films.read(id)?).map_err(|_| "not-a-film")?;
        trim(&mut film)?;
        let media = media_of(&film)?;
        if media.len() > MOST_FILES {
            return Err(MUCH.into());
        }
        for (hash, ext) in media {
            files.push((entry(&hash, &ext), films.media_path(&hash, &ext)?));
        }
        let mut film_names = BTreeMap::new();
        let mut market_refs = BTreeMap::new();
        collect_livliv_refs(&film, &mut film_names, &mut market_refs);
        let text = film.to_string().into_bytes();
        if text.len() as u64 > MOST_FILM {
            return Err(MUCH.into());
        }
        let mut referenced: BTreeSet<String> = hashes(&text).collect();
        referenced.extend(market_refs.keys().cloned());
        for hash in referenced {
            let local_told = characters.told_value(&hash);
            let of_market = characters.market_of(&hash);
            let local_market = of_market.as_ref().and_then(parse_from);
            let resolved = match (market_refs.get(&hash), local_market) {
                (Some(from), Some(local)) if from.rev.is_none() && local.id == from.id => Some(ElsewhereFrom {
                    shelf: from.shelf.clone(),
                    id: from.id.clone(),
                    rev: local.rev,
                }),
                (Some(from), _) => Some(from.clone()),
                (None, Some(local)) => Some(local),
                (None, None) => None,
            };
            if let Some(from) = resolved {
                let name = film_names
                    .get(&hash)
                    .cloned()
                    .or_else(|| {
                        local_told
                            .as_ref()
                            .and_then(|told| told.pointer("/about/name"))
                            .and_then(Value::as_str)
                            .map(clean_name)
                    })
                    .unwrap_or_default();
                elsewhere.push(Elsewhere { hash, name, from });
                continue;
            }
            // Where one of the Market is from may not be known, as when it was opened from its file: its licence says what it is.
            if of_market.is_some() || local_told.as_ref().is_some_and(is_market_licence) {
                continue;
            }
            if let Some((file, ext)) = characters.kept(&hash) {
                files.push((format!("characters/{hash}.{ext}"), file));
            }
        }
        texts.push((FILM.into(), text));
    }

    let mut figures = Vec::new();
    let mut packages: BTreeSet<String> = BTreeSet::new();
    let mut images: BTreeSet<String> = BTreeSet::new();
    for mut her in wanted.figures {
        her.versions.retain(|id| library.has_package(id));
        if her.versions.is_empty() {
            continue;
        }
        her.shown = her.shown.filter(|id| her.versions.contains(id));
        her.made = her.versions.iter().map(|id| library.kept_at(id)).collect();
        her.unsaved = her.unsaved.filter(|unsaved| library.has_package(&unsaved.base));
        packages.extend(her.versions.iter().cloned());
        if let Some(Unsaved { base, draft }) = &her.unsaved {
            packages.insert(base.clone());
            images.extend(named(draft.to_string().as_bytes(), |hash| library.has_image(hash)));
        }
        figures.push(her);
    }
    let mut ahead: Vec<String> = packages.iter().cloned().collect();
    while let Some(id) = ahead.pop() {
        let manifest = library.manifest(&id)?;
        if manifest.len() as u64 > MOST_MANIFEST {
            return Err(MUCH.into());
        }
        images.extend(named(&manifest, |hash| library.has_image(hash)));
        // What she was made on, to be changed further, where she can be here.
        if let Some(base) = library.base_of(&id)? && packages.insert(base.clone()) {
            ahead.push(base);
        }
        texts.push((package_entry(&id, MANIFEST), manifest));
        files.push((package_entry(&id, ATLAS), library.package_path(&id, ATLAS)?));
    }
    files.extend(images.iter().map(|hash| (image_entry(hash), library.image_path(hash))));
    if figures.is_empty() && wanted.film.is_none() {
        return Err("no such figure".into());
    }
    let many = figures.len() > MOST_FIGURES || elsewhere.len() > MOST_FIGURES;
    let version = if elsewhere.is_empty() { VERSION } else { VERSION_ELSEWHERE };
    let about = Project { format: FORMAT.into(), version, studio: OWN.into(), figures, elsewhere };
    let about = serde_json::to_vec(&about).map_err(|error| error.to_string())?;
    let about_bytes = about.len() as u64;
    // First, so that what it is is read at once.
    texts.insert(0, (ABOUT.into(), about));

    let mut open = Vec::new();
    let mut all: u64 = texts.iter().map(|(_, text)| text.len() as u64).sum();
    for (name, path) in files {
        let file = File::open(path).map_err(|_| "media-lost")?;
        let bytes = file.metadata().map_err(|error| error.to_string())?.len();
        // No more than is taken in again, here and below. The film's own files were no larger when they were taken in.
        if (name.starts_with("packages/") && bytes > MOST_ATLAS) || (name.starts_with("images/") && bytes > MAX_IMAGE_BYTES) {
            return Err(MUCH.into());
        }
        all += bytes;
        open.push((name, file));
    }
    if all > MOST_ALL || open.len() + texts.len() > MOST_ENTRIES || about_bytes > MOST_ABOUT || many {
        return Err(MUCH.into());
    }

    let session = films.begin(dir, &wanted.name, ENDING)?;
    let mut telling = Telling::new(tell, all);
    let written = films.being_written(&session).and_then(|out| {
        let mut zip = ZipWriter::new(BufWriter::with_capacity(1 << 20, out));
        (|| {
            for (name, text) in texts {
                zip.start_file(name, SimpleFileOptions::default().compression_method(CompressionMethod::Deflated))?;
                std::io::copy(&mut Told(text.as_slice(), &mut telling), &mut zip)?;
            }
            for (name, file) in open {
                // A picture, a sound or a video is pressed already.
                zip.start_file(name, SimpleFileOptions::default().compression_method(CompressionMethod::Stored).large_file(true))?;
                std::io::copy(&mut Told(file, &mut telling), &mut zip)?;
            }
            zip.finish()?.flush()?;
            Ok(())
        })()
        .map_err(|error: ZipError| match error {
            ZipError::Io(error) => error.to_string(),
            error => error.to_string(),
        })
    });
    let kept = films.end(&session, written.is_ok());
    written?;
    kept?.ok_or_else(|| "the file is not there".into())
}

/// What the project in the file at `path` says it is, and its zip.
fn looked(path: &Path) -> Result<(Value, ZipArchive<File>), String> {
    if !path.is_absolute() || !path.extension().is_some_and(|ending| ending.eq_ignore_ascii_case(ENDING)) {
        return Err(NOT_ONE.into());
    }
    let mut zip = ZipArchive::new(File::open(path).map_err(|_| "media-missing")?).map_err(|_| NOT_ONE)?;
    let mut about = Vec::new();
    zip.by_name(ABOUT).map_err(|_| NOT_ONE)?.take(MOST_ABOUT + 1).read_to_end(&mut about).map_err(|_| BROKEN)?;
    if about.len() as u64 > MOST_ABOUT {
        return Err(LARGE.into());
    }
    let about: Value = serde_json::from_slice(&about).map_err(|_| BROKEN)?;
    if about.get("format").and_then(Value::as_str) != Some(FORMAT) {
        return Err(NOT_ONE.into());
    }
    match about.get("version").and_then(Value::as_u64) {
        None => Err(BROKEN.into()),
        Some(version) if version > VERSION_ELSEWHERE => Err(newer(&about)),
        Some(_) => Ok((about, zip)),
    }
}

/// The numbers of a version, none when it has not three.
fn numbers(version: &str) -> Option<Vec<u64>> {
    let numbers: Vec<u64> = version.split('-').next()?.split('.').map(str::parse).collect::<Result<_, _>>().ok()?;
    (numbers.len() == 3).then_some(numbers)
}

/// `NEWER`, with the version of the studio that wrote it when it says one that is newer than this.
fn newer(about: &Value) -> String {
    let studio = about.get("studio").and_then(Value::as_str).unwrap_or_default();
    let sound = studio.len() <= 32 && studio.chars().all(|each| each.is_ascii_alphanumeric() || ".-".contains(each)) && numbers(studio) > numbers(OWN);
    if sound { format!("{NEWER}:{studio}") } else { NEWER.to_owned() }
}

/// Whether the project in the file at `path` is a film's; a figure's own otherwise.
pub fn has_film(path: &Path) -> Result<bool, String> {
    looked(path).map(|(_, zip)| zip.index_for_name(FILM).is_some())
}

/// Takes in what is in the project in the file at `path`. The figures there are here as well get the versions they have
/// not; nothing here is taken from them, and which one is shown changes only where the project is the figure's own.
pub fn open(library: &Library, films: &Animations, characters: &Characters, path: &Path, tell: &dyn Fn(f64) -> bool) -> Result<Opened, String> {
    let (about, mut zip) = looked(path)?;
    let project: Project = serde_json::from_value(about.clone()).map_err(|_| BROKEN)?;
    let laid = library.lay_out()?;
    let done = take(library, films, characters, &mut zip, project, &laid, tell);
    let _ = fs::remove_dir_all(&laid);
    done.map_err(|error| if matches!(error.as_str(), "package-newer" | "film-newer") { newer(&about) } else { error })
}

/// As `open`; `laid`: a folder of the library's own, to put things in until all of them are found sound.
fn take(library: &Library, films: &Animations, characters: &Characters, zip: &mut ZipArchive<File>, project: Project, laid: &Path, tell: &dyn Fn(f64) -> bool) -> Result<Opened, String> {
    let Project { figures, elsewhere, .. } = project;
    if zip.len() > MOST_ENTRIES || figures.len() > MOST_FIGURES || elsewhere.len() > MOST_FIGURES {
        return Err(LARGE.into());
    }
    if !elsewhere.iter().all(valid_elsewhere) {
        return Err(BROKEN.into());
    }
    let elsewhere: Vec<Elsewhere> = elsewhere
        .into_iter()
        .map(|entry| Elsewhere { name: clean_name(&entry.name), ..entry })
        .collect();
    let elsewhere_hashes: HashSet<&str> = elsewhere.iter().map(|entry| entry.hash.as_str()).collect();
    let film = film_in(zip).map_err(|error| match error.as_str() {
        "film-newer" => error,
        "film-large" => LARGE.into(),
        _ => BROKEN.into(),
    })?;
    // What of the library's is no such thing, and not that it could not be written.
    let unsound = |error: String| if error == Library::UNSOUND { BROKEN.into() } else { error };
    let mut found = [HashSet::new(), HashSet::new()];
    if figures.is_empty() && film.is_none() {
        return Err(BROKEN.into());
    }
    // As large as the file says they are: only to tell how far it is.
    let large = (0..zip.len()).filter_map(|index| Some(zip.by_index_raw(index).ok()?.size())).fold(0, u64::saturating_add);
    let mut telling = Telling::new(tell, large);
    let mut all = 0;
    // What is read of one entry; none when it is not there.
    let mut read = |zip: &mut ZipArchive<File>, name: &str, most: u64, telling: &mut Telling| -> Result<Option<Vec<u8>>, String> {
        let file = match zip.by_name(name) {
            Ok(file) => file,
            Err(ZipError::FileNotFound) => return Ok(None),
            Err(_) => return Err(BROKEN.into()),
        };
        let mut bytes = Vec::new();
        // By what comes out, whatever the file says it is.
        Told(file.take(most + 1), telling).read_to_end(&mut bytes).map_err(|error| if error.to_string() == "stopped" { "stopped" } else { BROKEN })?;
        all += bytes.len() as u64;
        if bytes.len() as u64 > most || all > MOST_ALL { Err(LARGE.into()) } else { Ok(Some(bytes)) }
    };

    let mut packages: BTreeSet<String> = BTreeSet::new();
    let mut images: BTreeSet<String> = BTreeSet::new();
    for her in &figures {
        if her.versions.is_empty() || !her.versions.iter().chain(her.unsaved.iter().map(|unsaved| &unsaved.base)).all(|id| is_package_id(id)) {
            return Err(BROKEN.into());
        }
        packages.extend(her.versions.iter().cloned());
        if let Some(Unsaved { base, draft }) = &her.unsaved {
            packages.insert(base.clone());
            images.extend(hashes(draft.to_string().as_bytes()));
        }
    }
    let mut ahead: Vec<String> = packages.iter().cloned().collect();
    while let Some(id) = ahead.pop() {
        let manifest = if library.has_package(&id) {
            found[0].insert(id.clone());
            library.manifest(&id)?
        } else {
            // One she was made on may never have been where this was written: then she is only looked at here too.
            let manifest = read(zip, &package_entry(&id, MANIFEST), MOST_MANIFEST, &mut telling)?.ok_or(BROKEN)?;
            let atlas = read(zip, &package_entry(&id, ATLAS), MOST_ATLAS, &mut telling)?.ok_or(BROKEN)?;
            library.lay(laid, &id, &manifest, &atlas).map_err(unsound)?;
            manifest
        };
        images.extend(hashes(&manifest));
        if let Ok(Some(base)) = edit_base(&manifest)
            && !packages.contains(&base)
            && (library.has_package(&base) || zip.index_for_name(&package_entry(&base, MANIFEST)).is_some())
        {
            packages.insert(base.clone());
            ahead.push(base);
        }
    }
    for hash in images {
        if library.has_image(&hash) {
            found[1].insert(hash);
            continue;
        }
        // Not every hash is a picture's.
        if let Some(png) = read(zip, &image_entry(&hash), MAX_IMAGE_BYTES, &mut telling)? {
            library.lay_image(laid, &hash, &png).map_err(unsound)?;
        }
    }

    let mut brought = Vec::new();
    if let Some(film) = &film {
        films.take_media(zip, &media_of(film)?, &mut telling).map_err(|error| match error.as_str() {
            "film-large" => LARGE.into(),
            "film-broken" => BROKEN.into(),
            _ => error,
        })?;
        let text = film.to_string();
        let theirs: BTreeMap<String, String> = zip.file_names().filter_map(|name| {
            let name = name.ok()?.into_owned();
            let hash = name.strip_prefix("characters/")?.split_once('.')?.0.to_owned();
            Some((hash, name))
        }).collect();
        for hash in hashes(text.as_bytes()).collect::<BTreeSet<_>>() {
            if elsewhere_hashes.contains(hash.as_str()) {
                continue;
            }
            let Some(name) = theirs.get(&hash).filter(|_| characters.kept(&hash).is_none()) else { continue };
            let bytes = read(zip, name, crate::characters::MOST_BYTES, &mut telling)?.ok_or(BROKEN)?;
            let file = laid.join(name.strip_prefix("characters/").filter(|name| !name.contains(['/', '\\'])).ok_or(BROKEN)?);
            fs::write(&file, bytes).map_err(|error| error.to_string())?;
            if characters.import(&file).map_err(|error| if error.starts_with("livliv-") || error.starts_with("catchlight-") { BROKEN.into() } else { error })? != hash {
                return Err(BROKEN.into());
            }
            brought.push(hash);
        }
    }
    let here = library.take_laid(laid, &figures, film.is_none(), &found)?;
    let figures = figures.into_iter().zip(here).map(|(her, figure)| Arrived { key: her.key, figure, unsaved: her.unsaved }).collect();
    Ok(Opened { figures, film: film.map(|film| film.to_string()), characters: brought, elsewhere })
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::library::tests::package;

    struct Studio {
        root: PathBuf,
        library: Library,
        films: Animations,
        characters: Characters,
    }

    impl Studio {
        fn at(root: PathBuf) -> Self {
            Self { library: Library::open(root.clone()).unwrap(), films: Animations::open(root.clone()).unwrap(), characters: Characters::open(root.clone()).unwrap(), root }
        }

        fn save(&self, film: Option<&str>, figures: Vec<Hers>, dir: &Path) -> Result<PathBuf, String> {
            save(&self.library, &self.films, &self.characters, Wanted { name: "Mira/1".into(), film: film.map(str::to_owned), figures }, dir, &|_| true)
        }

        fn open(&self, path: &Path) -> Result<Opened, String> {
            open(&self.library, &self.films, &self.characters, path, &|_| true)
        }

        fn recoloured(&self, key: &str, hue: i32) -> Figure {
            let steps = json!([{ "op": "recolor", "target": "earwear", "hue": hue, "saturation": 1, "lightness": 0 }]);
            let record = serde_json::from_value(json!({ "recordVersion": 1, "basis": { "sourceMasterAssetId": "portrait" }, "steps": steps })).unwrap();
            self.library.save(key, &record).unwrap().figure
        }

        fn files(&self) -> Vec<String> {
            let mut all: Vec<String> = ["packages", "images", "media", "characters", "gone"]
                .iter()
                .flat_map(|shelf| fs::read_dir(self.root.join(shelf)).unwrap().map(move |entry| format!("{shelf}/{}", entry.unwrap().file_name().to_string_lossy())))
                .collect();
            all.sort();
            all
        }
    }

    /// Mira, made of the tiny package with an earring to be coloured, on a studio of her own.
    fn studio(dir: &Path, name: &str) -> (Studio, Figure) {
        let from = dir.join("Mira");
        package(&from);
        let mut manifest: Value = serde_json::from_slice(&fs::read(from.join(MANIFEST)).unwrap()).unwrap();
        let layer = |name: &str, x: f64| json!({ "name": name, "role": name, "z": 0, "x": 0, "y": 0, "w": 1, "h": 1, "atlas": { "x": x, "y": 0, "w": 0.25, "h": 1 } });
        manifest["anime25dPlayback"]["layers"] = json!([layer("face", 0.0), layer("earwear", 0.25)]);
        image::RgbaImage::from_pixel(4, 1, image::Rgba([200, 30, 40, 255])).save(from.join(ATLAS)).unwrap();
        fs::write(from.join(MANIFEST), serde_json::to_vec(&manifest).unwrap()).unwrap();
        let studio = Studio::at(dir.join(name));
        let figure = studio.library.import(&from).unwrap();
        (studio, figure)
    }

    fn hers(figure: &Figure) -> Hers {
        Hers { key: figure.key.clone(), name: figure.name.clone(), versions: figure.versions.clone(), shown: Some(figure.current().to_owned()), made: Vec::new(), unsaved: None }
    }

    /// The project at `path` with each entry as `change` makes it; none: left out.
    fn changed(path: &Path, change: impl Fn(&str, Vec<u8>) -> Option<Vec<u8>>) -> PathBuf {
        let mut from = ZipArchive::new(File::open(path).unwrap()).unwrap();
        let to = path.with_file_name("changed.charaproj");
        let mut zip = ZipWriter::new(File::create(&to).unwrap());
        for index in 0..from.len() {
            let mut entry = from.by_index(index).unwrap();
            let (name, method) = (entry.name().unwrap().into_owned(), entry.compression());
            let mut bytes = Vec::new();
            entry.read_to_end(&mut bytes).unwrap();
            if let Some(bytes) = change(&name, bytes) {
                zip.start_file(name, SimpleFileOptions::default().compression_method(method)).unwrap();
                zip.write_all(&bytes).unwrap();
            }
        }
        zip.finish().unwrap();
        to
    }

    #[test]
    fn a_figure_goes_to_another_studio_with_all_she_has_been_and_is_changed_there() {
        let dir = tempfile::tempdir().unwrap();
        let (one, mira) = studio(dir.path(), "one");
        one.recoloured(&mira.key, 10);
        let blue = one.recoloured(&mira.key, 120);
        let red = one.library.use_version(&mira.key, &blue.versions[1]).unwrap();
        let picture = dir.path().join("hat.png");
        image::RgbaImage::from_pixel(2, 2, image::Rgba([9, 9, 9, 255])).save(&picture).unwrap();
        let hat = one.library.import_image(&picture).unwrap().0.hash;
        let draft = json!({ "changes": {}, "added": [{ "image": hat }], "unmatched": [] });
        let unsaved = Some(Unsaved { base: mira.key.clone(), draft: draft.clone() });
        let file = one.save(None, vec![Hers { unsaved, ..hers(&red) }], dir.path()).unwrap();
        assert_eq!(file.extension().unwrap(), ENDING);

        let other = Studio::at(dir.path().join("other"));
        let opened = other.open(&file).unwrap();
        let there = &opened.figures[0];
        assert_eq!((there.figure.key.as_str(), there.figure.name.as_str()), (mira.key.as_str(), "Mira"));
        assert_eq!((&there.figure.versions, there.figure.shown), (&red.versions, Some(1)));
        assert_eq!(there.unsaved.as_ref().unwrap().draft, draft);
        assert!(other.library.has_image(&hat) && opened.film.is_none());
        assert_eq!(other.library.version_times(&mira.key).unwrap(), one.library.version_times(&mira.key).unwrap());
        // She is changed there as here: what she was made on came too.
        assert_eq!(other.library.base_of(&blue.versions[2]).unwrap().as_ref(), Some(&mira.key));
        let green = other.recoloured(&mira.key, 60);
        assert_eq!(green.versions.len(), 4);
        // Nothing half taken in stays.
        assert!(!other.files().iter().any(|file| file.starts_with("gone/")));

        // Back home she has that one as well, and what was only here stays.
        let pink = one.recoloured(&mira.key, 170);
        let back = one.open(&other.save(None, vec![hers(&green)], dir.path()).unwrap()).unwrap();
        let mut all = pink.versions.clone();
        all.push(green.versions[3].clone());
        assert_eq!(back.figures[0].figure.versions, all);
        assert_eq!(back.figures[0].figure.current(), green.current());
        assert_eq!(one.library.figures().unwrap().len(), 1);
    }

    #[test]
    fn a_figure_changed_elsewhere_can_be_changed_once_her_project_is_opened() {
        let dir = tempfile::tempdir().unwrap();
        let (one, mira) = studio(dir.path(), "one");
        let red = one.recoloured(&mira.key, 10);
        let other = Studio::at(dir.path().join("other"));
        // Her package alone, as it is given away: she is only looked at.
        let alone = other.library.import(&one.library.export_file(red.current(), dir.path(), "Mira").unwrap()).unwrap();
        assert_eq!(other.library.base_of(alone.current()).unwrap(), None);
        let opened = other.open(&one.save(None, vec![hers(&red)], dir.path()).unwrap()).unwrap();
        assert_eq!((opened.figures[0].figure.key.as_str(), other.library.figures().unwrap().len()), (red.current(), 1));
        assert_eq!(other.library.base_of(red.current()).unwrap(), Some(mira.key));
    }

    #[test]
    fn figures_that_share_a_version_come_as_the_figures_they_were() {
        let dir = tempfile::tempdir().unwrap();
        let (one, mira) = studio(dir.path(), "one");
        let red = one.recoloured(&mira.key, 10);
        let nana = Hers { key: red.versions[1].clone(), name: "Nana".into(), versions: vec![red.versions[1].clone(), mira.key.clone()], ..hers(&red) };
        let file = one.save(None, vec![Hers { versions: vec![mira.key.clone()], shown: None, ..hers(&red) }, nana], dir.path()).unwrap();
        let other = Studio::at(dir.path().join("other"));
        // Half of one of them is there, from a studio that was stopped.
        fs::create_dir_all(other.root.join("packages").join(&mira.key)).unwrap();
        let names: Vec<String> = other.open(&file).unwrap().figures.into_iter().map(|her| her.figure.name).collect();
        assert_eq!(names, ["Mira", "Nana"]);
        assert!(other.library.atlas(&mira.key).is_ok());
        let keys = |studio: &Studio| studio.library.figures().unwrap().into_iter().map(|figure| figure.key).collect::<BTreeSet<_>>();
        assert_eq!(keys(&other).len(), 2);
        // Both by the same version, as a film may have them: never two by one key.
        let third = Studio::at(dir.path().join("third"));
        let alike = |key: &String| Hers { key: key.clone(), versions: vec![mira.key.clone()], shown: None, ..hers(&red) };
        third.open(&one.save(None, vec![alike(&mira.key), alike(&red.versions[1])], dir.path()).unwrap()).unwrap();
        assert_eq!(keys(&third).len(), third.library.figures().unwrap().len());
        // Again: they are those that are there.
        other.open(&file).unwrap();
        assert_eq!(other.library.figures().unwrap().len(), 2);
    }

    #[test]
    fn what_was_here_and_was_removed_meanwhile_is_not_counted_on() {
        let dir = tempfile::tempdir().unwrap();
        let (one, mira) = studio(dir.path(), "one");
        let other = Studio::at(dir.path().join("other"));
        let laid = other.library.lay_out().unwrap();
        other.library.lay(&laid, &mira.key, &one.library.manifest(&mira.key).unwrap(), &one.library.atlas(&mira.key).unwrap()).unwrap();
        let found = [HashSet::from(["0".repeat(64)]), HashSet::new()];
        assert_eq!(other.library.take_laid(&laid, &[hers(&mira)], true, &found).unwrap_err(), "library-changed");
        assert!(!other.library.has_package(&mira.key) && other.library.figures().unwrap().is_empty());
    }

    #[test]
    fn more_than_is_taken_in_is_not_written() {
        let dir = tempfile::tempdir().unwrap();
        let (one, mira) = studio(dir.path(), "one");
        let many = vec![hers(&mira); MOST_FIGURES + 1];
        assert_eq!(one.save(None, many, dir.path()).unwrap_err(), MUCH);
        File::options().write(true).open(one.library.package_path(&mira.key, ATLAS).unwrap()).unwrap().set_len(MOST_ATLAS + 1).unwrap();
        assert_eq!(one.save(None, vec![hers(&mira)], dir.path()).unwrap_err(), MUCH);
    }

    #[test]
    fn a_film_goes_with_its_figures_its_media_and_others_characters() {
        let dir = tempfile::tempdir().unwrap();
        let (one, mira) = studio(dir.path(), "one");
        let song = dir.path().join("song.wav");
        fs::write(&song, b"a song").unwrap();
        let song = one.films.import(&song).unwrap().hash;
        let theirs = dir.path().join("theirs.clm");
        fs::write(&theirs, b"NYANPASU and so on").unwrap();
        let theirs = one.characters.import(&theirs).unwrap();
        one.characters.keep(&json!({ "hash": theirs, "name": "X" })).unwrap();
        let film = json!({
            "format": "myriad-animation", "version": 1, "id": "a1", "name": "x",
            "figure": { "key": mira.key, "package": mira.key, "name": "Mira" },
            "others": [{ "figure": { "key": format!("catchlight:{theirs}"), "package": theirs } }],
            "segments": [{ "media": "m1" }], "media": { "m1": { "hash": song, "ext": "wav" } },
        });
        one.films.write("a1", &film.to_string()).unwrap();
        let blue = one.recoloured(&mira.key, 120);
        let file = one.save(Some("a1"), vec![Hers { versions: vec![mira.key.clone()], shown: None, ..hers(&blue) }], dir.path()).unwrap();

        let other = Studio::at(dir.path().join("other"));
        assert_eq!(has_film(&file), Ok(true));
        let opened = other.open(&file).unwrap();
        assert_eq!(serde_json::from_str::<Value>(&opened.film.unwrap()).unwrap(), film);
        assert_eq!((opened.characters.as_slice(), other.characters.bytes(&theirs).unwrap()), ([theirs].as_slice(), b"NYANPASU and so on".to_vec()));
        assert_eq!(other.films.media(&song, "wav").unwrap(), b"a song");
        assert_eq!(opened.figures[0].figure.versions, std::slice::from_ref(&mira.key));
        // The page keeps the film once it could read it.
        assert_eq!(other.films.films().unwrap().len(), 0);
        // Where she is already, a film changes nothing of how she is shown.
        assert_eq!(one.open(&file).unwrap().figures[0].figure, blue);
    }

    #[test]
    fn what_is_no_project_is_newer_or_is_not_what_it_says_is_not_taken_in() {
        let dir = tempfile::tempdir().unwrap();
        let (one, mira) = studio(dir.path(), "one");
        let red = one.recoloured(&mira.key, 10);
        let file = one.save(None, vec![hers(&red)], dir.path()).unwrap();
        let other = Studio::at(dir.path().join("other"));
        let about = |change: &dyn Fn(&mut Value)| {
            changed(&file, |name, bytes| {
                let mut about: Value = if name == ABOUT { serde_json::from_slice(&bytes).unwrap() } else { return Some(bytes) };
                change(&mut about);
                Some(serde_json::to_vec(&about).unwrap())
            })
        };
        let manifests = |change: &dyn Fn(&mut Value)| {
            changed(&file, |name, bytes| {
                let mut manifest: Value = if name.ends_with(MANIFEST) { serde_json::from_slice(&bytes).unwrap() } else { return Some(bytes) };
                change(&mut manifest);
                Some(serde_json::to_vec(&manifest).unwrap())
            })
        };
        let said = |path: PathBuf| other.open(&path).unwrap_err();
        assert_eq!(said(about(&|about| about["format"] = json!("x"))), NOT_ONE);
        assert_eq!(said(about(&|about| (about["version"], about["studio"]) = (json!(VERSION_ELSEWHERE + 1), json!("9.1.0")))), "project-newer:9.1.0");
        assert_eq!(said(about(&|about| (about["version"], about["studio"]) = (json!(VERSION_ELSEWHERE + 1), json!("<b>")))), NEWER);
        assert_eq!(said(about(&|about| about["figures"][0]["versions"] = json!(["../../x"]))), BROKEN);
        assert_eq!(said(about(&|about| about["figures"] = json!([]))), BROKEN);
        // A figure of a kind this studio does not know; the studio it says wrote it is no newer, and is not named.
        assert_eq!(said(manifests(&|manifest| manifest["figureGeneration"] = json!("z9"))), NEWER);
        assert_eq!(said(manifests(&|manifest| manifest["anime25dPlayback"]["version"] = json!(6))), "package-older");
        // By its content, whatever name it is there under.
        assert_eq!(said(manifests(&|manifest| manifest["sourceMasterAssetId"] = json!("another"))), BROKEN);
        assert_eq!(said(changed(&file, |name, bytes| (!name.ends_with(ATLAS)).then_some(bytes))), BROKEN);
        fs::write(dir.path().join("x.charaproj"), b"no zip").unwrap();
        assert_eq!(said(dir.path().join("x.charaproj")), NOT_ONE);
        assert_eq!(said(dir.path().join("x.zip")), NOT_ONE);
        assert_eq!((has_film(&file), has_film(&dir.path().join("x.charaproj"))), (Ok(false), Err(NOT_ONE.into())));
        assert_eq!(open(&other.library, &other.films, &other.characters, &file, &|_| false).unwrap_err(), "stopped");
        // Nothing of them stays.
        assert!(other.files().is_empty() && other.library.figures().unwrap().is_empty());
        assert!(other.open(&file).is_ok());
    }

    #[test]
    fn market_characters_are_omitted_from_project_zip_and_preserved_across_relays() {
        let dir = tempfile::tempdir().unwrap();
        let (studio_a, mira) = studio(dir.path(), "a");

        // 1. A LivLiv file the user brought (no `from`) is packed, in version 1.
        let manual_file = dir.path().join("manual.livliv");
        fs::write(&manual_file, b"PK\x03\x04 manual-character").unwrap();
        let manual_hash = studio_a.characters.import(&manual_file).unwrap();
        studio_a.characters.keep(&json!({ "hash": manual_hash, "about": { "name": "Manual" } })).unwrap();
        let plain_film = json!({
            "format": "myriad-animation", "version": 7, "id": "plain", "name": "Plain",
            "figure": { "key": format!("livliv:{manual_hash}"), "package": manual_hash, "name": "Manual", "kind": "livliv" },
            "segments": [], "media": {}
        });
        studio_a.films.write("plain", &plain_film.to_string()).unwrap();
        let plain_proj = studio_a.save(Some("plain"), vec![], dir.path()).unwrap();
        let mut plain_zip = ZipArchive::new(File::open(&plain_proj).unwrap()).unwrap();
        let plain_about: Value = serde_json::from_reader(plain_zip.by_name(ABOUT).unwrap()).unwrap();
        assert_eq!(plain_about["version"], 1);
        assert!(plain_about.get("elsewhere").is_none());
        assert!(plain_zip.index_for_name(&format!("characters/{manual_hash}.livliv")).is_some());
        // The same one with a licence of the Market's stays out, though nothing says where it is from.
        for (licence, packed) in [("LicenseRef-LivLiv-Market-Commercial", false), ("licenseref-livliv-market", false), ("LicenseRef-LivLiv-Marketing", true), ("CC-BY-4.0", true)] {
            studio_a.characters.keep(&json!({ "hash": manual_hash, "about": { "name": "Manual", "license": { "id": licence } } })).unwrap();
            let saved = studio_a.save(Some("plain"), vec![], dir.path()).unwrap();
            let zip = ZipArchive::new(File::open(&saved).unwrap()).unwrap();
            assert_eq!(zip.index_for_name(&format!("characters/{manual_hash}.livliv")).is_some(), packed, "{licence}");
        }

        // 2. A Market character (told only by its `<hash>.json` here, the film itself having no `figure.from`)
        //    is omitted from the zip, recorded in `elsewhere`, and sets project version to 2.
        let market_file = dir.path().join("maple.livliv");
        fs::write(&market_file, b"PK\x03\x04 secret-market-bytes").unwrap();
        let market_hash = studio_a.characters.import(&market_file).unwrap();
        studio_a.characters.keep(&json!({
            "hash": market_hash,
            "about": { "name": "Maple" },
            "from": { "shelf": "market", "id": "maple-2d", "rev": "rel_v1" }
        })).unwrap();
        let old_film = json!({
            "format": "myriad-animation", "version": 7, "id": "mkt1", "name": "WithMarket",
            "figure": { "key": format!("livliv:{market_hash}"), "package": market_hash, "name": "Maple", "kind": "livliv" },
            "others": [{ "id": "c2", "figure": { "key": mira.key, "package": mira.key, "name": "Mira" }, "stand": { "x": 0.5, "y": 1.0, "size": 0.9 }, "seed": 1 }],
            "segments": [], "media": {}
        });
        studio_a.films.write("mkt1", &old_film.to_string()).unwrap();
        let proj_ab = studio_a.save(Some("mkt1"), vec![hers(&mira)], dir.path()).unwrap();
        let mut zip_ab = ZipArchive::new(File::open(&proj_ab).unwrap()).unwrap();
        assert!(zip_ab.index_for_name(&format!("characters/{market_hash}.livliv")).is_none(), "Market bytes must never enter .charaproj");
        let about_ab: Value = serde_json::from_reader(zip_ab.by_name(ABOUT).unwrap()).unwrap();
        assert_eq!(about_ab["version"], 2);
        assert_eq!(about_ab["elsewhere"].as_array().unwrap().len(), 1);
        assert_eq!(about_ab["elsewhere"][0]["hash"], market_hash);
        assert_eq!(about_ab["elsewhere"][0]["from"], json!({ "shelf": "market", "id": "maple-2d", "rev": "rel_v1" }));

        // 2b. So is one that was here before it was had on the Market, whatever is told of it still.
        studio_a.characters.keep(&json!({ "hash": manual_hash, "about": { "name": "Manual" } })).unwrap();
        for (from, elsewhere) in [(json!({ "shelf": "market", "id": "manual" }), 1), (json!({ "shelf": "market" }), 0)] {
            studio_a.characters.had_on_market(&manual_hash, &from).unwrap();
            let mut zip = ZipArchive::new(File::open(studio_a.save(Some("plain"), vec![], dir.path()).unwrap()).unwrap()).unwrap();
            assert!(zip.index_for_name(&format!("characters/{manual_hash}.livliv")).is_none());
            let about: Value = serde_json::from_reader(zip.by_name(ABOUT).unwrap()).unwrap();
            assert_eq!(about["elsewhere"].as_array().map_or(0, Vec::len), elsewhere);
        }

        // 3. Relay A -> B (B opens, stamps `elsewhere` `from` back into film, does NOT download Market file,
        //    restarts Studio, and re-saves for C) -> C still sees `elsewhere` with zero bytes in zip!
        let studio_b = Studio::at(dir.path().join("b"));
        let opened_b = studio_b.open(&proj_ab).unwrap();
        assert_eq!(opened_b.elsewhere.len(), 1);
        assert!(studio_b.characters.bytes(&market_hash).is_err());
        let mut film_b: Value = serde_json::from_str(&opened_b.film.unwrap()).unwrap();
        // Simulates `bench.takeFile` writing `elsewhere` `from` back onto the film before `writeFilm`.
        film_b["figure"]["from"] = serde_json::to_value(&opened_b.elsewhere[0].from).unwrap();
        studio_b.films.write("mkt-b", &film_b.to_string()).unwrap();
        drop(studio_b);
        let studio_b_restarted = Studio::at(dir.path().join("b"));
        let proj_bc = studio_b_restarted.save(Some("mkt-b"), vec![hers(&mira)], dir.path()).unwrap();

        let studio_c = Studio::at(dir.path().join("c"));
        let opened_c = studio_c.open(&proj_bc).unwrap();
        assert_eq!(opened_c.elsewhere, opened_b.elsewhere);
        let zip_bc = ZipArchive::new(File::open(&proj_bc).unwrap()).unwrap();
        assert!(zip_bc.index_for_name(&format!("characters/{market_hash}.livliv")).is_none());

        // 4. Tampered `elsewhere` (path traversal in hash or id, invalid shelf) is rejected with BROKEN.
        for bad in [
            json!([{ "hash": "../../etc/passwd", "name": "Bad", "from": { "shelf": "market", "id": "x", "rev": "1" } }]),
            json!([{ "hash": market_hash, "name": "Bad", "from": { "shelf": "market", "id": "../x", "rev": "1" } }]),
            json!([{ "hash": market_hash, "name": "Bad", "from": { "shelf": "evil", "id": "x", "rev": "1" } }]),
            json!([{ "hash": market_hash, "name": "Bad", "from": { "shelf": "market", "id": "x", "rev": ".." } }]),
        ] {
            let tampered = changed(&proj_ab, |name, bytes| {
                if name != ABOUT { return Some(bytes); }
                let mut v: Value = serde_json::from_slice(&bytes).unwrap();
                v["elsewhere"] = bad.clone();
                Some(serde_json::to_vec(&v).unwrap())
            });
            assert_eq!(studio_c.open(&tampered).unwrap_err(), BROKEN, "{bad}");
        }
    }
}
