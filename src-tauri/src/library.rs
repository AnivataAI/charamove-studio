//! The studio's figures on this computer.
//!
//! Every package is kept by its id under `packages/<id>/` (`manifest.json`, `atlas.png`) and never
//! changed or removed: a save makes a new one. A figure is a name and the packages it has been, in
//! order (`figures.json`); the last is the one shown. An edited package names the package it was
//! made on (`editBase`, docs/edit-record.md), which is kept with it.

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use myriad_figure_edit::{EditError, EditRecord, Outcome};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::package_id::{is_package_id, package_id};

const MANIFEST: &str = "manifest.json";
const ATLAS: &str = "atlas.png";
const PNG_SIGNATURE: &[u8] = b"\x89PNG\r\n\x1a\n";

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Figure {
    /// Stays the same while its packages change: the id of the package it was opened from.
    pub key: String,
    pub name: String,
    /// The packages it has been, oldest first; never empty.
    pub versions: Vec<String>,
}

impl Figure {
    pub fn current(&self) -> &str {
        self.versions.last().expect("a figure has a package")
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

pub struct Library {
    root: PathBuf,
    /// Held while `figures.json` is read and written.
    figures: Mutex<()>,
}

impl Library {
    pub fn open(root: PathBuf) -> Result<Self, String> {
        fs::create_dir_all(root.join("packages")).map_err(|error| format!("cannot make the library: {error}"))?;
        Ok(Self { root, figures: Mutex::new(()) })
    }

    pub fn figures(&self) -> Result<Vec<Figure>, String> {
        let _held = self.figures.lock().expect("library lock");
        Ok(self.read_figures()?.figures)
    }

    /// Takes in the package at `path` (its folder, or its `manifest.json` with `atlas.png` beside
    /// it) as a figure; the figure it already is when taken in before.
    pub fn import(&self, path: &Path) -> Result<Figure, String> {
        let dir = if path.is_dir() { path.to_path_buf() } else { path.parent().unwrap_or(path).to_path_buf() };
        let manifest_bytes = fs::read(dir.join(MANIFEST)).map_err(|_| format!("no {MANIFEST} in {}", dir.display()))?;
        let atlas = fs::read(dir.join(ATLAS)).map_err(|_| format!("no {ATLAS} in {}", dir.display()))?;
        let manifest = check_package(&manifest_bytes, &atlas)?;
        let id = self.store(&manifest_bytes, &atlas, &manifest)?;
        let name = dir.file_name().and_then(|name| name.to_str()).map(str::to_owned).unwrap_or_else(|| id[..8].to_owned());
        let _held = self.figures.lock().expect("library lock");
        let mut figures = self.read_figures()?;
        if let Some(found) = figures.figures.iter().find(|figure| figure.versions.contains(&id)) {
            return Ok(found.clone());
        }
        let name = if is_package_id(&name) { format!("Figure {}", &id[..8]) } else { name };
        let figure = Figure { key: id.clone(), name, versions: vec![id] };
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

    /// The package a figure's edits are made on: its current package's `editBase`, or the current
    /// package itself when no record made it.
    pub fn base_of(&self, id: &str) -> Result<String, String> {
        let manifest: Value = serde_json::from_slice(&self.manifest(id)?).map_err(|error| error.to_string())?;
        match manifest.pointer("/anime25dPlayback/editBase").and_then(Value::as_str) {
            None => Ok(id.to_owned()),
            Some(base) if is_package_id(base) && self.root.join("packages").join(base).is_dir() => Ok(base.to_owned()),
            Some(_) => Err("this figure was edited elsewhere and the package it was made on is not here".into()),
        }
    }

    /// Applies the whole `record` to the figure's base, stores the result and shows it. A record
    /// that changes nothing shows the base again.
    pub fn save(&self, key: &str, record: &EditRecord) -> Result<Saved, String> {
        let current = self.figure(key)?.current().to_owned();
        let base = self.base_of(&current)?;
        let manifest = self.manifest(&base)?;
        let atlas = self.atlas(&base)?;
        let edited = myriad_figure_edit::apply(&manifest, &atlas, record, &base).map_err(edit_refused)?;
        let atlas = edited.atlas.unwrap_or(atlas);
        let value: Value = serde_json::from_slice(&edited.manifest).map_err(|error| error.to_string())?;
        let id = self.store(&edited.manifest, &atlas, &value)?;
        let _held = self.figures.lock().expect("library lock");
        let mut figures = self.read_figures()?;
        let figure = figures.figures.iter_mut().find(|figure| figure.key == key).ok_or("no such figure")?;
        if figure.current() != id {
            figure.versions.push(id);
        }
        let figure = figure.clone();
        self.write_figures(&figures)?;
        Ok(Saved { figure, outcomes: edited.outcomes })
    }

    /// Shows the package the figure was before its last save; that one is kept.
    pub fn step_back(&self, key: &str) -> Result<Figure, String> {
        let _held = self.figures.lock().expect("library lock");
        let mut figures = self.read_figures()?;
        let figure = figures.figures.iter_mut().find(|figure| figure.key == key).ok_or("no such figure")?;
        if figure.versions.len() > 1 {
            figure.versions.pop();
        }
        let figure = figure.clone();
        self.write_figures(&figures)?;
        Ok(figure)
    }

    pub fn rename(&self, key: &str, name: &str) -> Result<Figure, String> {
        let name = name.trim();
        if name.is_empty() || name.chars().count() > 80 {
            return Err("a name is 1 to 80 characters".into());
        }
        let _held = self.figures.lock().expect("library lock");
        let mut figures = self.read_figures()?;
        let figure = figures.figures.iter_mut().find(|figure| figure.key == key).ok_or("no such figure")?;
        figure.name = name.to_owned();
        let figure = figure.clone();
        self.write_figures(&figures)?;
        Ok(figure)
    }

    /// Writes package `id` into a new folder `name` in `dir`, as any host reads a package.
    pub fn export(&self, id: &str, dir: &Path, name: &str) -> Result<PathBuf, String> {
        let safe: String = name.chars().map(|c| if c.is_alphanumeric() || c == '-' || c == '_' || c == ' ' { c } else { '_' }).collect();
        let mut target = dir.join(safe.trim());
        let mut n = 2;
        while target.exists() {
            target = dir.join(format!("{} {n}", safe.trim()));
            n += 1;
        }
        fs::create_dir_all(&target).map_err(|error| error.to_string())?;
        fs::write(target.join(MANIFEST), self.manifest(id)?).map_err(|error| error.to_string())?;
        fs::write(target.join(ATLAS), self.atlas(id)?).map_err(|error| error.to_string())?;
        Ok(target)
    }

    fn figure(&self, key: &str) -> Result<Figure, String> {
        let _held = self.figures.lock().expect("library lock");
        self.read_figures()?.figures.into_iter().find(|figure| figure.key == key).ok_or_else(|| "no such figure".into())
    }

    fn package_file(&self, id: &str, file: &str) -> Result<Vec<u8>, String> {
        if !is_package_id(id) {
            return Err("not a package id".into());
        }
        fs::read(self.root.join("packages").join(id).join(file)).map_err(|_| format!("package {id} is missing its {file}"))
    }

    /// Keeps the package under its id; one already kept is left as it is.
    fn store(&self, manifest_bytes: &[u8], atlas: &[u8], manifest: &Value) -> Result<String, String> {
        let id = package_id(atlas, manifest);
        let dir = self.root.join("packages").join(&id);
        if dir.is_dir() {
            return Ok(id);
        }
        let partial = self.root.join("packages").join(format!(".{id}.partial"));
        let _ = fs::remove_dir_all(&partial);
        fs::create_dir_all(&partial).map_err(|error| error.to_string())?;
        fs::write(partial.join(ATLAS), atlas).map_err(|error| error.to_string())?;
        fs::write(partial.join(MANIFEST), manifest_bytes).map_err(|error| error.to_string())?;
        fs::rename(&partial, &dir).map_err(|error| error.to_string())?;
        Ok(id)
    }

    fn read_figures(&self) -> Result<Figures, String> {
        match fs::read(self.root.join("figures.json")) {
            Ok(bytes) => serde_json::from_slice(&bytes).map_err(|error| format!("figures.json: {error}")),
            Err(_) => Ok(Figures::default()),
        }
    }

    fn write_figures(&self, figures: &Figures) -> Result<(), String> {
        let path = self.root.join("figures.json");
        let partial = self.root.join("figures.json.partial");
        let bytes = serde_json::to_vec_pretty(figures).map_err(|error| error.to_string())?;
        fs::write(&partial, bytes).map_err(|error| error.to_string())?;
        fs::rename(&partial, &path).map_err(|error| error.to_string())
    }
}

/// The manifest, when the two files are a package the player can draw.
fn check_package(manifest: &[u8], atlas: &[u8]) -> Result<Value, String> {
    if !atlas.starts_with(PNG_SIGNATURE) {
        return Err(format!("{ATLAS} is not a PNG image"));
    }
    let manifest: Value = serde_json::from_slice(manifest).map_err(|error| format!("{MANIFEST}: {error}"))?;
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

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    /// A tiny package: one 1×1 RGBA pixel and two layers, a worn one and the face.
    fn package(dir: &Path) {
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
    fn a_figure_is_taken_in_once_saved_on_its_base_and_stepped_back() {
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
        assert_eq!(library.base_of(saved.figure.current()).unwrap(), figure.key);

        // Saved again from the edited package, the whole record goes on the base: not twice.
        let again = library.save(&figure.key, &off).unwrap();
        assert_eq!(again.figure.versions, saved.figure.versions, "the same record on the same base is the same package");
        let none = library.save(&figure.key, &record(json!([]))).unwrap();
        assert_eq!(none.figure.current(), figure.key, "no change shows the base");

        let back = library.step_back(&figure.key).unwrap();
        assert_eq!(back.current(), saved.figure.current());
        assert_eq!(library.figures().unwrap(), std::slice::from_ref(&back));

        let out = library.export(back.current(), home.path(), "Mira / edited").unwrap();
        assert!(out.join(MANIFEST).is_file() && out.join(ATLAS).is_file());
        assert_eq!(library.import(&out).unwrap().key, figure.key, "the exported package is one of the figure's");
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
