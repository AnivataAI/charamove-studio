//! The characters of others', LivLiv's (src/livliv/) and Catchlight's (src/catchlight/), the user has taken in to be
//! in their films.
//!
//! One is kept as the file it was, by its content, under `characters/<hash>.livliv` or `.clm`, and beside it in
//! `<hash>.json` what the page read of it: its name, who made it, on what terms, and a small picture. The page reads
//! and checks what is in the file; until it has told what that is, the character is not one of those there are.

use std::fs;
use std::io::{ErrorKind, Read};
use std::path::{Path, PathBuf};

use serde_json::Value;

use crate::animations::copy_hashed;
use crate::library::{film_files, hashes, read_if_there, unique, write_synced};
use crate::package_id::is_package_id;

/// As many bytes as the page reads of one: `MOST_BYTES` of src/livliv/read.ts, whose test reads this.
pub(crate) const MOST_BYTES: u64 = 256 * 1024 * 1024;
/// What is told of one, at most, bytes.
const MOST_TOLD: usize = 128 * 1024;

/// What one comes in: how its file ends and begins, and what is said of one that is not such, or too large.
struct Kind {
    ending: &'static str,
    head: &'static [u8],
    not_one: &'static str,
    large: &'static str,
}

/// As in src/characters.ts.
const KINDS: [Kind; 2] = [
    Kind {
        ending: "livliv",
        head: b"PK\x03\x04",
        not_one: "livliv-not-one",
        large: "livliv-large",
    },
    Kind {
        ending: "clm",
        head: b"NYANPASU",
        not_one: "catchlight-not-one",
        large: "catchlight-large",
    },
];

fn kind_of(path: &Path) -> Option<&'static Kind> {
    let ending = path.extension()?;
    KINDS
        .iter()
        .find(|kind| ending.eq_ignore_ascii_case(kind.ending))
}

/// What comes over the network: that it broke off is told by its code, apart from what goes wrong on the disk.
struct Coming<R>(R);

impl<R: Read> Read for Coming<R> {
    fn read(&mut self, piece: &mut [u8]) -> std::io::Result<usize> {
        loop {
            match self.0.read(piece) {
                Err(error) if error.kind() == ErrorKind::Interrupted => {}
                read => return read.map_err(|_| std::io::Error::other("livliv-download")),
            }
        }
    }
}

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
                ext == "partial"
                    || (kind_of(&path).is_some() && !path.with_extension("json").exists())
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

    /// Where one is told of, by its hash.
    fn told(&self, hash: &str) -> Result<PathBuf, String> {
        if is_package_id(hash) {
            Ok(self.shelf().join(format!("{hash}.json")))
        } else {
            Err("not a character's hash".into())
        }
    }

    /// Its file, whichever kind it is.
    fn file(&self, hash: &str) -> Result<PathBuf, String> {
        file_of(&self.told(hash)?).ok_or_else(|| "media-missing".into())
    }

    /// The file of the one that is `hash`, once it is told of, and how it ends.
    pub(crate) fn kept(&self, hash: &str) -> Option<(PathBuf, String)> {
        let told = self.told(hash).ok().filter(|told| told.is_file())?;
        let file = file_of(&told)?;
        let ext = file.extension()?.to_str()?.to_owned();
        Some((file, ext))
    }

    /// What was kept in `<hash>.json` for `hash`, if present and valid JSON.
    pub(crate) fn told_value(&self, hash: &str) -> Option<Value> {
        let told = self.told(hash).ok()?;
        serde_json::from_slice(&fs::read(told).ok()?).ok()
    }

    /// What was told of each there is, the one taken in last first.
    pub fn all(&self) -> Result<Vec<Value>, String> {
        let mut all = Vec::new();
        for path in fs::read_dir(self.shelf())
            .map_err(|error| error.to_string())?
            .flatten()
            .map(|entry| entry.path())
        {
            if path.extension().is_none_or(|ext| ext != "json") || file_of(&path).is_none() {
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
        let kind = kind_of(path).ok_or("livliv-not-one")?;
        let mut file = fs::File::open(path).map_err(|_| "media-missing")?;
        let about = file.metadata().map_err(|_| "media-missing")?;
        if !about.is_file() {
            return Err("media-missing".into());
        }
        if about.len() > MOST_BYTES {
            return Err(kind.large.into());
        }
        let mut head = vec![0; kind.head.len()];
        file.read_exact(&mut head).map_err(|_| kind.not_one)?;
        if head != kind.head {
            return Err(kind.not_one.into());
        }
        self.copy_in(kind, file, None)
    }

    /// Copies in what comes over the network, which has to be one of LivLiv's, `length` long when that was said; gives
    /// its SHA-256.
    pub fn import_bytes(&self, reader: impl Read, length: Option<u64>) -> Result<String, String> {
        let kind = &KINDS[0];
        if length.is_some_and(|length| length > MOST_BYTES) {
            return Err(kind.large.into());
        }
        let mut coming = Coming(reader);
        let mut head = vec![0; kind.head.len()];
        coming.read_exact(&mut head).map_err(|error| match error.kind() {
            ErrorKind::UnexpectedEof => kind.not_one.to_owned(),
            _ => error.to_string(),
        })?;
        if head != kind.head {
            return Err(kind.not_one.into());
        }
        self.copy_in(kind, coming, length)
    }

    /// Copies one of `kind` in, `rest` being what comes after its head and `length` all of it, when that is known; gives
    /// its SHA-256.
    fn copy_in(&self, kind: &Kind, rest: impl Read, length: Option<u64>) -> Result<String, String> {
        let partial = self.shelf().join(format!(".{}.partial", unique()));
        let copy = || -> Result<String, String> {
            // It may be more than was said.
            let (hash, bytes) = copy_hashed(&mut kind.head.chain(rest).take(MOST_BYTES + 1), &partial)
                .map_err(|error| error.to_string())?;
            if bytes > MOST_BYTES {
                return Err(kind.large.into());
            }
            if length.is_some_and(|length| length != bytes) {
                return Err("livliv-download".into());
            }
            fs::rename(&partial, self.told(&hash)?.with_extension(kind.ending))
                .map_err(|error| error.to_string())?;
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
        let mut told = told.clone();
        // One had on the Market stays told so, wherever its file is taken in from again: a project does not take it along.
        let had = self.told_value(hash).and_then(|mut had| had.get_mut("from").map(Value::take));
        if let Some(from) = had.filter(|from| from["shelf"] == "market" && told["from"]["shelf"] != "market") {
            told["from"] = from;
        }
        let bytes = serde_json::to_vec(&told).map_err(|error| error.to_string())?;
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
        let told = self.told(hash)?;
        for film in film_files(&self.root)? {
            if read_if_there(&film)?.is_some_and(|film| hashes(&film).any(|named| named == hash)) {
                return Err("livliv-used".into());
            }
        }
        let files = KINDS.iter().map(|kind| told.with_extension(kind.ending));
        for path in std::iter::once(told.clone()).chain(files) {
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

/// The file of the one that is told of in `told`.
fn file_of(told: &Path) -> Option<PathBuf> {
    KINDS
        .iter()
        .map(|kind| told.with_extension(kind.ending))
        .find(|file| file.exists())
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
    fn one_of_catchlights_is_kept_as_one_of_livlivs_is() {
        let (dir, characters) = opened();
        let path = dir.path().join("a.clm");
        fs::write(&path, b"NYANPASU and more").unwrap();
        let hash = characters.import(&path).unwrap();
        let told = json!({ "hash": hash, "kind": "catchlight" });
        characters.keep(&told).unwrap();
        let characters = Characters::open(characters.root.clone()).unwrap();
        assert_eq!(
            (characters.all().unwrap(), characters.bytes(&hash).unwrap()),
            (vec![told], b"NYANPASU and more".to_vec())
        );
        characters.remove(&hash).unwrap();
        assert!(characters.all().unwrap().is_empty() && characters.bytes(&hash).is_err());
        assert_eq!(fs::read_dir(characters.shelf()).unwrap().count(), 0);
    }

    #[test]
    fn what_is_no_character_is_not_taken() {
        let (dir, characters) = opened();
        let path = |name: &str| dir.path().join(name);
        fs::write(path("a.zip"), b"PK\x03\x04").unwrap();
        fs::write(path("b.livliv"), b"<html>").unwrap();
        fs::write(path("c.livliv"), b"PK").unwrap();
        fs::write(path("a.clm"), b"PK\x03\x04").unwrap();
        fs::write(path("b.clm"), b"NYANPAS").unwrap();
        fs::write(path("c"), b"NYANPASU").unwrap();
        fs::File::create(path("d.clm"))
            .unwrap()
            .set_len(MOST_BYTES + 1)
            .unwrap();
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
            ("a.clm", "catchlight-not-one"),
            ("b.clm", "catchlight-not-one"),
            ("c", "livliv-not-one"),
            ("d.clm", "catchlight-large"),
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

    #[test]
    fn bytes_are_imported_with_the_same_checks_as_a_file() {
        let (_dir, characters) = opened();
        let data = b"PK\x03\x04 from livliv";
        let hash = characters.import_bytes(&data[..], Some(data.len() as u64)).unwrap();
        assert_eq!(characters.import_bytes(&data[..], None).unwrap(), hash);
        assert_eq!(characters.bytes(&hash).unwrap(), data);
        assert_eq!(characters.import_bytes(&b"<html>"[..], None).unwrap_err(), "livliv-not-one");
        assert_eq!(characters.import_bytes(&b"PK"[..], None).unwrap_err(), "livliv-not-one");
        assert_eq!(characters.import_bytes(&data[..], Some(MOST_BYTES + 1)).unwrap_err(), "livliv-large");
        assert_eq!(characters.import_bytes(&data[..], Some(data.len() as u64 + 10)).unwrap_err(), "livliv-download");
        // Broken off, in its head or after it.
        struct Broken;
        impl Read for Broken {
            fn read(&mut self, _: &mut [u8]) -> std::io::Result<usize> {
                Err(ErrorKind::UnexpectedEof.into())
            }
        }
        for sent in [&b"PK"[..], &data[..]] {
            assert_eq!(characters.import_bytes(sent.chain(Broken), None).unwrap_err(), "livliv-download");
        }
        // Only the valid file stays; no .partial left behind.
        assert_eq!(fs::read_dir(characters.shelf()).unwrap().count(), 1);
    }

    #[test]
    fn one_from_the_market_stays_told_so() {
        let (_dir, characters) = opened();
        let hash = characters.import_bytes(&b"PK\x03\x04 maple"[..], None).unwrap();
        let told = |from: Value| json!({ "hash": hash, "about": { "name": "Maple" }, "from": from });
        let market = json!({ "shelf": "market", "id": "maple-2d", "rev": "r1" });
        characters.keep(&told(market.clone())).unwrap();
        characters.keep(&json!({ "hash": hash, "about": { "name": "Maple" } })).unwrap();
        assert_eq!(characters.told_value(&hash).unwrap()["from"], market);
        characters.keep(&told(json!({ "shelf": "mine", "id": "c1", "rev": "r2" }))).unwrap();
        assert_eq!(characters.told_value(&hash).unwrap()["from"], market);
        let newer = json!({ "shelf": "market", "id": "maple-2d", "rev": "r2" });
        characters.keep(&told(newer.clone())).unwrap();
        assert_eq!(characters.told_value(&hash).unwrap()["from"], newer);
    }
}
