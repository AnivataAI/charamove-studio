//! The scenes (src/scenes/) the user keeps to put in other films, and the files they come and go in.
//!
//! One is `scenes/<id>.json`, called by what is in it: the same is kept once. What it is made of is the page's to say
//! and to check (src/scenes/kept.ts). One taken off the list goes to `scenes/removed/`, and nothing removes it there.

use std::fs;
use std::io::Read as _;
use std::path::{Path, PathBuf};

use serde::Serialize;
use serde_json::Value;
use sha2::{Digest, Sha256};

use crate::library::{unique, write_synced};
use crate::package_id::is_package_id;

/// The most one may be, bytes.
const MOST: u64 = 4 * 1024 * 1024;
/// What is read as one: its own file, or the program alone.
const ENDINGS: [&str; 3] = ["charascene", "js", "mjs"];

#[derive(Debug, Serialize, PartialEq)]
pub struct Kept {
    pub id: String,
    pub scene: Value,
}

pub struct KeptScenes {
    shelf: PathBuf,
}

impl KeptScenes {
    /// `root`: the library's folder.
    pub fn open(root: &Path) -> Result<Self, String> {
        let shelf = root.join("scenes");
        fs::create_dir_all(shelf.join("removed")).map_err(|error| format!("cannot make the library: {error}"))?;
        // Left by a studio that ended in the middle of writing one.
        for path in fs::read_dir(&shelf).into_iter().flatten().flatten().map(|entry| entry.path()) {
            if path.extension().is_some_and(|ext| ext == "partial") {
                let _ = fs::remove_file(path);
            }
        }
        Ok(Self { shelf })
    }

    fn file(&self, id: &str) -> Result<PathBuf, String> {
        if !is_package_id(id) {
            return Err("scene-not-one".into());
        }
        Ok(self.shelf.join(format!("{id}.json")))
    }

    /// Those there are, the one kept last first; one that cannot be read is passed over.
    pub fn all(&self) -> Result<Vec<Kept>, String> {
        let mut all = Vec::new();
        for path in fs::read_dir(&self.shelf).map_err(|error| error.to_string())?.flatten().map(|entry| entry.path()) {
            if path.extension().is_none_or(|ext| ext != "json") {
                continue;
            }
            let Some(id) = path.file_stem().and_then(|name| name.to_str()).filter(|id| is_package_id(id)) else { continue };
            let Some(scene) = fs::read(&path).ok().and_then(|bytes| serde_json::from_slice(&bytes).ok()) else { continue };
            all.push((fs::metadata(&path).and_then(|about| about.modified()).ok(), Kept { id: id.to_owned(), scene }));
        }
        all.sort_by_key(|(when, _)| std::cmp::Reverse(*when));
        Ok(all.into_iter().map(|(_, kept)| kept).collect())
    }

    pub fn keep(&self, scene: &Value) -> Result<String, String> {
        let bytes = serde_json::to_vec(scene).map_err(|error| error.to_string())?;
        if bytes.len() as u64 > MOST {
            return Err("scene-large".into());
        }
        let id: String = Sha256::digest(&bytes).iter().map(|byte| format!("{byte:02x}")).collect();
        let partial = self.shelf.join(format!(".{}.partial", unique()));
        write_synced(&partial, &bytes).and_then(|()| fs::rename(&partial, self.shelf.join(format!("{id}.json")))).map_err(|error| {
            let _ = fs::remove_file(&partial);
            error.to_string()
        })?;
        Ok(id)
    }

    pub fn remove(&self, id: &str) -> Result<(), String> {
        let file = self.file(id)?;
        match fs::rename(&file, self.shelf.join("removed").join(format!("{id}.json"))) {
            Err(error) if error.kind() != std::io::ErrorKind::NotFound => Err(error.to_string()),
            _ => Ok(()),
        }
    }
}

/// The text of the file at `path`, one a scene comes in.
pub fn text_of(path: &Path) -> Result<String, String> {
    if !path.is_absolute() {
        return Err("media-path".into());
    }
    if !path.extension().is_some_and(|ext| ENDINGS.contains(&ext.to_string_lossy().to_ascii_lowercase().as_str())) {
        return Err("scene-not-one".into());
    }
    let file = fs::File::open(path).map_err(|_| "media-missing")?;
    if !file.metadata().is_ok_and(|about| about.is_file()) {
        return Err("media-missing".into());
    }
    let mut bytes = Vec::new();
    file.take(MOST + 1).read_to_end(&mut bytes).map_err(|_| "media-missing")?;
    if bytes.len() as u64 > MOST {
        return Err("scene-large".into());
    }
    String::from_utf8(bytes).map_err(|_| "scene-not-one".into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn one_is_kept_once_and_taken_off_without_being_lost() {
        let root = tempfile::tempdir().unwrap();
        let kept = KeptScenes::open(root.path()).unwrap();
        let rain = json!({ "name": "Rain", "code": "export function draw() {}" });
        let id = kept.keep(&rain).unwrap();
        assert_eq!(kept.keep(&rain).unwrap(), id);
        assert_eq!(kept.all().unwrap(), [Kept { id: id.clone(), scene: rain }]);
        fs::write(root.path().join("scenes/notes.json"), "{}").unwrap();
        kept.remove(&id).unwrap();
        kept.remove(&id).unwrap();
        assert!(kept.all().unwrap().is_empty());
        assert!(root.path().join(format!("scenes/removed/{id}.json")).exists());
        assert_eq!(kept.remove("../animation").unwrap_err(), "scene-not-one");
        assert_eq!(kept.keep(&json!("x".repeat(MOST as usize))).unwrap_err(), "scene-large");
    }

    #[test]
    fn a_file_is_read_by_what_it_is() {
        let root = tempfile::tempdir().unwrap();
        let write = |name: &str, bytes: &[u8]| {
            let path = root.path().join(name);
            fs::write(&path, bytes).unwrap();
            path
        };
        assert_eq!(text_of(&write("a.JS", b"export {}")).unwrap(), "export {}");
        assert_eq!(text_of(&write("a.txt", b"export {}")).unwrap_err(), "scene-not-one");
        assert_eq!(text_of(&write("b.charascene", &[0xff, 0xfe])).unwrap_err(), "scene-not-one");
        assert_eq!(text_of(&write("c.js", &vec![b' '; MOST as usize + 1])).unwrap_err(), "scene-large");
        assert_eq!(text_of(&root.path().join("none.js")).unwrap_err(), "media-missing");
        assert_eq!(text_of(Path::new("a.js")).unwrap_err(), "media-path");
        fs::create_dir(root.path().join("d.js")).unwrap();
        assert_eq!(text_of(&root.path().join("d.js")).unwrap_err(), "media-missing");
    }
}
