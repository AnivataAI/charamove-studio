//! A figure in one file, `.chara`: a zip with the package's two files at its root, `manifest.json` deflated and
//! `atlas.png` as it is. One comes from anyone, and other programs end files of their own the same: here it is seen
//! to that it is one, and that it is no larger unpacked than it may be. What is in the two is the library's to check.

use std::fs::File;
use std::io::{Read, Seek, Write};
use std::path::Path;

use zip::result::ZipError;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

use crate::library::{ATLAS, MANIFEST, refuse_newer};

pub const ENDING: &str = "chara";
/// The most either may be, unpacked.
pub(crate) const MOST_MANIFEST: u64 = 64 * 1024 * 1024;
pub(crate) const MOST_ATLAS: u64 = 256 * 1024 * 1024;

const NOT_ONE: &str = "chara-not-one";
const LARGE: &str = "chara-large";
const BROKEN: &str = "chara-broken";

pub fn is_one(path: &Path) -> bool {
    path.extension().and_then(|ending| ending.to_str()).is_some_and(|ending| ending.eq_ignore_ascii_case(ENDING))
}

/// The manifest and the atlas in the file at `path`.
pub fn read(path: &Path) -> Result<(Vec<u8>, Vec<u8>), String> {
    let mut file = File::open(path).map_err(|error| error.to_string())?;
    let mut start = Vec::new();
    Read::by_ref(&mut file).take(4).read_to_end(&mut start).map_err(|error| error.to_string())?;
    if start != b"PK\x03\x04" {
        return Err(NOT_ONE.into());
    }
    let mut zip = ZipArchive::new(file).map_err(|_| BROKEN)?;
    let manifest = entry(&mut zip, MANIFEST, MOST_MANIFEST)?;
    // A newer one may have no such atlas: it is told what it is, not that it is none.
    if refuse_newer(&manifest).is_err_and(|error| error == "package-newer") {
        return Err("package-newer".into());
    }
    let atlas = entry(&mut zip, ATLAS, MOST_ATLAS)?;
    Ok((manifest, atlas))
}

fn entry(zip: &mut ZipArchive<impl Read + Seek>, name: &str, most: u64) -> Result<Vec<u8>, &'static str> {
    let entry = zip.by_name(name).map_err(|error| if matches!(error, ZipError::FileNotFound) { NOT_ONE } else { BROKEN })?;
    let mut bytes = Vec::new();
    // By what comes out, whatever the file says it is.
    entry.take(most + 1).read_to_end(&mut bytes).map_err(|_| BROKEN)?;
    if bytes.len() as u64 > most { Err(LARGE) } else { Ok(bytes) }
}

pub fn write(out: impl Write + Seek, manifest: &[u8], atlas: &[u8]) -> Result<(), String> {
    let mut zip = ZipWriter::new(out);
    let written = (|| {
        for (name, bytes, method) in [(MANIFEST, manifest, CompressionMethod::Deflated), (ATLAS, atlas, CompressionMethod::Stored)] {
            zip.start_file(name, SimpleFileOptions::default().compression_method(method))?;
            zip.write_all(bytes)?;
        }
        zip.finish().map(drop)
    })();
    written.map_err(|error: ZipError| error.to_string())
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::io::Cursor;

    use super::*;

    fn zipped(entries: &[(&str, &[u8])]) -> Vec<u8> {
        let mut zip = ZipWriter::new(Cursor::new(Vec::new()));
        for (name, bytes) in entries {
            zip.start_file(*name, SimpleFileOptions::default().compression_method(CompressionMethod::Deflated)).unwrap();
            zip.write_all(bytes).unwrap();
        }
        zip.finish().unwrap().into_inner()
    }

    #[test]
    fn what_is_written_is_read_back_and_the_same_each_time() {
        let home = tempfile::tempdir().unwrap();
        let path = home.path().join("Mira.chara");
        let (manifest, atlas) = (b"{\"a\":1}".repeat(500), b"not looked into here".to_vec());
        let mut out = Cursor::new(Vec::new());
        write(&mut out, &manifest, &atlas).unwrap();
        let mut again = Cursor::new(Vec::new());
        write(&mut again, &manifest, &atlas).unwrap();
        assert_eq!(out.get_ref(), again.get_ref());
        assert!(out.get_ref().len() < manifest.len());
        fs::write(&path, out.into_inner()).unwrap();
        assert_eq!(read(&path).unwrap(), (manifest, atlas));
    }

    #[test]
    fn what_is_none_is_broken_or_is_too_large_is_told_apart() {
        let home = tempfile::tempdir().unwrap();
        let path = home.path().join("x.chara");
        let said = |bytes: &[u8]| {
            fs::write(&path, bytes).unwrap();
            read(&path).unwrap_err()
        };
        // What another program ends the same: a character's looks in a game, as JSON.
        assert_eq!(said(b"{\"ObjectKind\":1,\"Race\":\"Hyur\"}"), NOT_ONE);
        assert_eq!(said(b""), NOT_ONE);
        assert_eq!(said(&zipped(&[("notes.txt", b"x")])), NOT_ONE);
        assert_eq!(said(&zipped(&[(MANIFEST, b"{}")])), NOT_ONE);
        let whole = zipped(&[(MANIFEST, b"{}"), (ATLAS, b"x")]);
        assert_eq!(said(&whole[..whole.len() / 2]), BROKEN);
        let mut zip = ZipArchive::new(Cursor::new(zipped(&[(MANIFEST, &[b' '; 101])]))).unwrap();
        assert_eq!(entry(&mut zip, MANIFEST, 100).unwrap_err(), LARGE);
        assert_eq!(entry(&mut zip, MANIFEST, 101).unwrap().len(), 101);
    }

    #[test]
    fn it_is_known_by_its_ending() {
        assert!(is_one(Path::new("/a/Mira.chara")) && is_one(Path::new("Mira.CHARA")));
        assert!(!is_one(Path::new("/a/chara")) && !is_one(Path::new("/a.chara/manifest.json")));
    }
}
