//! LivLiv's characters (src/livliv/) the user has taken in to be in their films.
//!
//! One is kept as the file it was, by its content, under `characters/<hash>.livliv`, and beside it in
//! `<hash>.json` what the page read of it: its name, who made it, on what terms, and a small picture. The page reads
//! and checks what is in the file; until it has told what that is, the character is not one of those there are.

use std::fs;
use std::io::Read as _;
use std::path::{Path, PathBuf};

use serde_json::Value;

use crate::animations::copy_hashed;
use crate::library::{film_files, hashes, read_if_there, unique, write_synced};
use crate::package_id::is_package_id;

/// As many bytes as the page reads of one: `MOST_BYTES` of src/livliv/read.ts, whose test reads this.
const MOST_BYTES: u64 = 256 * 1024 * 1024;
/// What is told of one, at most, bytes.
const MOST_TOLD: usize = 128 * 1024;
const ENDING: &str = "livliv";

pub struct Characters {
    root: PathBuf,
}

impl Characters {
    /// `root`: the library's folder.
    pub fn open(root: PathBuf) -> Result<Self, String> {
        let characters = Self { root };
        let shelf = characters.shelf();
        fs::create_dir_all(&shelf).map_err(|error| format!("cannot make the library: {error}"))?;
        // Left by a studio that ended in the middle of taking one in.
        for path in fs::read_dir(&shelf)
            .into_iter()
            .flatten()
            .flatten()
            .map(|entry| entry.path())
        {
            let half = path.extension().is_some_and(|ext| {
                ext == "partial" || (ext == ENDING && !path.with_extension("json").exists())
            });
            if half {
                let _ = fs::remove_file(path);
            }
        }
        Ok(characters)
    }

    fn shelf(&self) -> PathBuf {
        self.root.join("characters")
    }

    fn file(&self, hash: &str) -> Result<PathBuf, String> {
        if is_package_id(hash) {
            Ok(self.shelf().join(format!("{hash}.{ENDING}")))
        } else {
            Err("not a character's hash".into())
        }
    }

    /// What was told of each there is, the one taken in last first.
    pub fn all(&self) -> Result<Vec<Value>, String> {
        let mut all = Vec::new();
        for path in fs::read_dir(self.shelf())
            .map_err(|error| error.to_string())?
            .flatten()
            .map(|entry| entry.path())
        {
            if path.extension().is_none_or(|ext| ext != "json")
                || !path.with_extension(ENDING).exists()
            {
                continue;
            }
            let Some(told) = fs::read(&path)
                .ok()
                .and_then(|bytes| serde_json::from_slice::<Value>(&bytes).ok())
            else {
                continue;
            };
            all.push((
                fs::metadata(&path).and_then(|about| about.modified()).ok(),
                told,
            ));
        }
        all.sort_by_key(|(when, _)| std::cmp::Reverse(*when));
        Ok(all.into_iter().map(|(_, told)| told).collect())
    }

    /// Copies the file at `path` in; gives its SHA-256.
    pub fn import(&self, path: &Path) -> Result<String, String> {
        if !path.is_absolute() {
            return Err("media-path".into());
        }
        if !path
            .extension()
            .is_some_and(|ext| ext.eq_ignore_ascii_case(ENDING))
        {
            return Err("livliv-not-one".into());
        }
        let mut file = fs::File::open(path).map_err(|_| "media-missing")?;
        let about = file.metadata().map_err(|_| "media-missing")?;
        if !about.is_file() {
            return Err("media-missing".into());
        }
        if about.len() > MOST_BYTES {
            return Err("livliv-large".into());
        }
        let mut head = [0; 4];
        file.read_exact(&mut head).map_err(|_| "livliv-not-one")?;
        if head != *b"PK\x03\x04" {
            return Err("livliv-not-one".into());
        }
        let partial = self.shelf().join(format!(".{}.partial", unique()));
        let mut copy = || -> Result<String, String> {
            std::io::Seek::rewind(&mut file).map_err(|error| error.to_string())?;
            // It may have grown since.
            let (hash, bytes) = copy_hashed(&mut (&mut file).take(MOST_BYTES + 1), &partial)
                .map_err(|error| error.to_string())?;
            if bytes > MOST_BYTES {
                return Err("livliv-large".into());
            }
            fs::rename(&partial, self.file(&hash)?).map_err(|error| error.to_string())?;
            Ok(hash)
        };
        copy().inspect_err(|_| {
            let _ = fs::remove_file(&partial);
        })
    }

    pub fn bytes(&self, hash: &str) -> Result<Vec<u8>, String> {
        fs::read(self.file(hash)?).map_err(|_| "media-missing".into())
    }

    /// Keeps what the page read of the one it names, which is one of those there are from then on.
    pub fn keep(&self, told: &Value) -> Result<(), String> {
        let hash = told.get("hash").and_then(Value::as_str).unwrap_or_default();
        let file = self.file(hash)?;
        if !file.exists() {
            return Err("media-missing".into());
        }
        let bytes = serde_json::to_vec(told).map_err(|error| error.to_string())?;
        if bytes.len() > MOST_TOLD {
            return Err("livliv-broken".into());
        }
        let partial = self.shelf().join(format!(".{}.partial", unique()));
        write_synced(&partial, &bytes)
            .and_then(|()| fs::rename(&partial, file.with_extension("json")))
            .map_err(|error| {
                let _ = fs::remove_file(&partial);
                error.to_string()
            })
    }

    /// Takes one away, unless a film has it or had.
    pub fn remove(&self, hash: &str) -> Result<(), String> {
        let file = self.file(hash)?;
        for film in film_files(&self.root)? {
            if read_if_there(&film)?.is_some_and(|film| hashes(&film).any(|named| named == hash)) {
                return Err("livliv-used".into());
            }
        }
        for path in [file.with_extension("json"), file] {
            match fs::remove_file(path) {
                Err(error) if error.kind() != std::io::ErrorKind::NotFound => {
                    return Err(error.to_string());
                }
                _ => {}
            }
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn opened() -> (tempfile::TempDir, Characters) {
        let dir = tempfile::tempdir().unwrap();
        let characters = Characters::open(dir.path().join("library")).unwrap();
        (dir, characters)
    }

    #[test]
    fn a_character_is_there_once_it_is_told_what_it_is() {
        let (dir, characters) = opened();
        let path = dir.path().join("a b.LIVLIV");
        fs::write(&path, b"PK\x03\x04 and more").unwrap();
        let hash = characters.import(&path).unwrap();
        assert_eq!(characters.import(&path).unwrap(), hash);
        assert!(characters.all().unwrap().is_empty());
        let told = json!({ "hash": hash, "about": { "name": "A" } });
        characters.keep(&told).unwrap();
        fs::remove_file(&path).unwrap();
        assert_eq!(
            (characters.all().unwrap(), characters.bytes(&hash).unwrap()),
            (vec![told], b"PK\x03\x04 and more".to_vec())
        );
        assert!(
            characters
                .keep(&json!({ "hash": hash, "portrait": "x".repeat(MOST_TOLD) }))
                .is_err()
        );
        assert!(
            characters.keep(&json!({ "hash": "../a" })).is_err()
                && characters.keep(&json!({ "hash": "0".repeat(64) })).is_err()
        );
        assert!(characters.bytes("../figures").is_err());

        // What was not told of is gone with the next start; what was is not.
        fs::write(&path, b"PK\x03\x04 another").unwrap();
        let other = characters.import(&path).unwrap();
        let characters = Characters::open(characters.root.clone()).unwrap();
        assert!(characters.bytes(&other).is_err() && characters.bytes(&hash).is_ok());
    }

    #[test]
    fn what_is_no_character_is_not_taken() {
        let (dir, characters) = opened();
        let path = |name: &str| dir.path().join(name);
        fs::write(path("a.zip"), b"PK\x03\x04").unwrap();
        fs::write(path("b.livliv"), b"<html>").unwrap();
        fs::write(path("c.livliv"), b"PK").unwrap();
        fs::create_dir(path("d.livliv")).unwrap();
        fs::File::create(path("e.livliv"))
            .unwrap()
            .set_len(MOST_BYTES + 1)
            .unwrap();
        for (name, why) in [
            ("a.zip", "livliv-not-one"),
            ("b.livliv", "livliv-not-one"),
            ("c.livliv", "livliv-not-one"),
            ("d.livliv", "media-missing"),
            ("e.livliv", "livliv-large"),
            ("f.livliv", "media-missing"),
        ] {
            assert_eq!(characters.import(&path(name)).unwrap_err(), why, "{name}");
        }
        assert_eq!(
            characters.import(Path::new("a.livliv")).unwrap_err(),
            "media-path"
        );
        assert_eq!(fs::read_dir(characters.shelf()).unwrap().count(), 0);
    }

    #[test]
    fn one_a_film_has_or_had_stays() {
        let (dir, characters) = opened();
        let path = dir.path().join("a.livliv");
        fs::write(&path, b"PK\x03\x04").unwrap();
        let hash = characters.import(&path).unwrap();
        characters.keep(&json!({ "hash": hash })).unwrap();
        let history = characters.root.join("animations/a1/history");
        fs::create_dir_all(&history).unwrap();
        fs::write(
            history.join("1.json"),
            format!(r#"{{"figure":{{"package":"{hash}"}}}}"#),
        )
        .unwrap();
        assert_eq!(characters.remove(&hash).unwrap_err(), "livliv-used");
        fs::remove_file(history.join("1.json")).unwrap();
        characters.remove(&hash).unwrap();
        assert!(characters.all().unwrap().is_empty() && characters.bytes(&hash).is_err());
        assert!(characters.remove("..").is_err());
    }
}
