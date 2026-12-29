//! A film in one file without its figures, `.charafilm`, as studios up to 0.1 wrote it: it is still taken in, and written
//! no more (project_file.rs has them in it). A zip with the film's `animation.json`, deflated, and what is in it, its sounds,
//! pictures and videos, as they are under `media/<hash>.<ext>`. Not the figures: they are someone's, and the film names
//! them. One comes from anyone: nothing in it is taken by the name it has there, only what the film names, by its
//! content, and no more than may be.

use std::collections::BTreeSet;
use std::fs::{self, File};
use std::io::Read;
#[cfg(test)]
use std::io::{BufWriter, Write};
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use serde_json::Value;
use zip::result::ZipError;
#[cfg(test)]
use zip::{ZipWriter, write::SimpleFileOptions};
use zip::{CompressionMethod, ZipArchive};

use crate::animations::{Animations, FILM, MOST_BYTES, VERSION, copy_hashed, version_of};
use crate::library::unique;

pub const ENDING: &str = "charafilm";
pub(crate) const MOST_FILM: u64 = 64 * 1024 * 1024;
/// The most files, and bytes of them, one may bring.
pub(crate) const MOST_FILES: usize = 2000;
pub(crate) const MOST_ALL: u64 = 8 * 1024 * 1024 * 1024;

const NOT_ONE: &str = "film-not-one";
const LARGE: &str = "film-large";
const BROKEN: &str = "film-broken";
const STOPPED: &str = "stopped";

/// So long nothing is said, and from one time to the next.
const QUIET: Duration = if cfg!(test) { Duration::ZERO } else { Duration::from_millis(400) };
const OFTEN: Duration = if cfg!(test) { Duration::ZERO } else { Duration::from_millis(100) };

/// Says how far copying is, as a share, and is told whether to go on. One that is soon done says nothing.
pub(crate) struct Telling<'a> {
    tell: &'a dyn Fn(f64) -> bool,
    done: u64,
    all: u64,
    next: Instant,
}

impl<'a> Telling<'a> {
    pub(crate) fn new(tell: &'a dyn Fn(f64) -> bool, all: u64) -> Self {
        Self { tell, done: 0, all, next: Instant::now() + QUIET }
    }

    fn goes_on(&mut self, bytes: usize) -> bool {
        self.done += bytes as u64;
        let now = Instant::now();
        if now < self.next {
            return true;
        }
        self.next = now + OFTEN;
        (self.tell)((self.done as f64 / self.all.max(1) as f64).min(1.0))
    }
}

/// What is read `from`, told of.
pub(crate) struct Told<'a, 'b, R>(pub(crate) R, pub(crate) &'a mut Telling<'b>);

impl<R: Read> Read for Told<'_, '_, R> {
    fn read(&mut self, into: &mut [u8]) -> std::io::Result<usize> {
        let read = self.0.read(into)?;
        if self.1.goes_on(read) { Ok(read) } else { Err(std::io::Error::other(STOPPED)) }
    }
}

/// Leaves in `film` only what is of use in it: what was taken off the timeline is not anyone else's to have.
pub(crate) fn trim(film: &mut Value) -> Result<(), &'static str> {
    fn names<'a>(value: &'a Value, found: &mut BTreeSet<&'a str>) {
        match value {
            Value::String(text) => {
                found.insert(text);
            }
            Value::Array(all) => all.iter().for_each(|each| names(each, found)),
            Value::Object(all) => all.values().for_each(|each| names(each, found)),
            _ => {}
        }
    }
    let all = film.as_object_mut().ok_or(BROKEN)?;
    // A face that was read out of a video, by the video's name.
    for what in ["recordings", "media"] {
        let Some(mut these) = all.remove(what) else { continue };
        let mut used = BTreeSet::new();
        all.values().for_each(|each| names(each, &mut used));
        // A scene may name a picture of its own in its code.
        let codes: Vec<&str> = [all.get("scenes"), all.get("plan").and_then(|plan| plan.get("scenes"))].into_iter().flatten().filter_map(Value::as_object).flat_map(|scenes| scenes.values()).filter_map(|scene| scene.get("code")?.as_str()).collect();
        let written = |id: &str| ['\'', '"', '`'].iter().any(|mark| codes.iter().any(|code| code.contains(&format!("{mark}{id}{mark}"))));
        these.as_object_mut().ok_or(BROKEN)?.retain(|id, _| used.contains(id.as_str()) || written(id));
        all.insert(what.into(), these);
    }
    Ok(())
}

/// What the film has in it: each one's hash and ending.
pub(crate) fn media_of(film: &Value) -> Result<BTreeSet<(String, String)>, &'static str> {
    let Some(media) = film.get("media") else { return Ok(BTreeSet::new()) };
    media.as_object().ok_or(BROKEN)?.values().map(|one| Some((one.get("hash")?.as_str()?.to_owned(), one.get("ext")?.as_str()?.to_owned()))).collect::<Option<_>>().ok_or(BROKEN)
}

pub(crate) fn entry(hash: &str, ext: &str) -> String {
    format!("media/{hash}.{ext}")
}

impl Animations {
    /// Does `work`, which `say`s how far it is, until `stop_file` is asked for `job`.
    pub fn told<T>(&self, job: &str, say: impl Fn(f64), work: impl FnOnce(&dyn Fn(f64) -> bool) -> Result<T, String>) -> Result<T, String> {
        let done = work(&|share| {
            say(share);
            !self.stopped.lock().expect("stopped lock").contains(job)
        });
        self.stopped.lock().expect("stopped lock").remove(job);
        done
    }

    pub fn stop_file(&self, job: &str) {
        self.stopped.lock().expect("stopped lock").insert(job.to_owned());
    }

    /// Writes film `id` as those studios did, to be taken in: with all that is in it as a file in `dir`; gives where.
    /// `tell` has how far it is, and says whether to go on.
    #[cfg(test)]
    pub fn save_file(&self, id: &str, dir: &Path, tell: &dyn Fn(f64) -> bool) -> Result<PathBuf, String> {
        let mut film: Value = serde_json::from_str(&self.read(id)?).map_err(|_| "not-a-film")?;
        trim(&mut film)?;
        let text = film.to_string();
        let media = media_of(&film)?;
        // No more than is taken in again.
        if text.len() as u64 > MOST_FILM || media.len() > MOST_FILES {
            return Err(LARGE.into());
        }
        let (mut from, mut all) = (Vec::new(), 0);
        for (hash, ext) in media {
            let file = File::open(self.media_path(&hash, &ext)?).map_err(|_| "media-lost")?;
            all += file.metadata().map_err(|error| error.to_string())?.len();
            if all > MOST_ALL {
                return Err(LARGE.into());
            }
            from.push((entry(&hash, &ext), file));
        }
        let name = film.get("name").and_then(Value::as_str).unwrap_or_default();
        let session = self.begin(dir, name, ENDING)?;
        let mut telling = Telling::new(tell, all);
        let written = self.being_written(&session).and_then(|out| {
            let mut zip = ZipWriter::new(BufWriter::with_capacity(1 << 20, out));
            (|| {
                zip.start_file(FILM, SimpleFileOptions::default().compression_method(CompressionMethod::Deflated))?;
                zip.write_all(text.as_bytes())?;
                for (name, file) in from {
                    // A sound or a video is pressed already.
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
        let kept = self.end(&session, written.is_ok());
        written?;
        kept?.ok_or_else(|| "the file is not there".into())
    }

    /// Takes in what is in the film in the file at `path`; gives the film, which is not kept before the page could read it. `tell` as above.
    pub fn take_file(&self, path: &Path, tell: &dyn Fn(f64) -> bool) -> Result<String, String> {
        if !path.is_absolute() || !path.extension().is_some_and(|ending| ending.eq_ignore_ascii_case(ENDING)) {
            return Err(NOT_ONE.into());
        }
        let mut zip = ZipArchive::new(File::open(path).map_err(|_| "media-missing")?).map_err(|_| NOT_ONE)?;
        let film = film_in(&mut zip)?.ok_or(NOT_ONE)?;
        let media = media_of(&film)?;
        // As large as the file says they are: only to tell how far it is.
        let mut large = 0_u64;
        for (hash, ext) in &media {
            if !self.media_path(hash, ext)?.is_file() {
                large = large.saturating_add(zip.by_name(&entry(hash, ext)).map_or(0, |file| file.size()));
            }
        }
        self.take_media(&mut zip, &media, &mut Telling::new(tell, large))?;
        Ok(film.to_string())
    }

    /// Takes in those of `media` that are not here from `zip`: all of them or none.
    pub(crate) fn take_media(&self, zip: &mut ZipArchive<File>, media: &BTreeSet<(String, String)>, telling: &mut Telling) -> Result<(), String> {
        let mut taken: Vec<(PathBuf, PathBuf)> = Vec::new();
        let done = (|| {
            let mut all = 0;
            for (hash, ext) in media {
                let kept = self.media_path(hash, ext)?;
                if kept.is_file() {
                    continue;
                }
                let partial = kept.with_file_name(format!(".{}.partial", unique()));
                taken.push((partial.clone(), kept));
                let file = zip.by_name(&entry(hash, ext)).map_err(|_| BROKEN)?;
                // As it was written: nothing small becomes large.
                if file.compression() != CompressionMethod::Stored {
                    return Err(BROKEN.into());
                }
                // By what comes out, whatever the file says it is.
                let (found, bytes) = copy_hashed(&mut Told(file.take(MOST_BYTES + 1), telling), &partial).map_err(|error| match error.to_string() {
                    text if error.kind() == std::io::ErrorKind::StorageFull || text == STOPPED => text,
                    _ => BROKEN.into(),
                })?;
                all += bytes;
                if bytes > MOST_BYTES || all > MOST_ALL {
                    return Err(LARGE.to_owned());
                }
                if found != *hash {
                    return Err(BROKEN.into());
                }
            }
            for (partial, kept) in &taken {
                fs::rename(partial, kept).map_err(|error| error.to_string())?;
            }
            Ok(())
        })();
        for (partial, _) in taken {
            let _ = fs::remove_file(partial);
        }
        done
    }
}

/// The film in `zip`, only what is of use in it; none when there is no file of a film's name.
pub(crate) fn film_in(zip: &mut ZipArchive<File>) -> Result<Option<Value>, String> {
    let file = match zip.by_name(FILM) {
        Ok(file) => file,
        Err(ZipError::FileNotFound) => return Ok(None),
        Err(_) => return Err(BROKEN.into()),
    };
    let mut text = Vec::new();
    file.take(MOST_FILM + 1).read_to_end(&mut text).map_err(|_| BROKEN)?;
    if text.len() as u64 > MOST_FILM {
        return Err(LARGE.into());
    }
    match version_of(&text) {
        None => return Err(NOT_ONE.into()),
        Some(version) if version > VERSION => return Err("film-newer".into()),
        Some(_) => {}
    }
    let mut film: Value = serde_json::from_slice(&text).map_err(|_| BROKEN)?;
    trim(&mut film)?;
    if media_of(&film)?.len() > MOST_FILES {
        return Err(LARGE.into());
    }
    Ok(Some(film))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn studio(dir: &Path) -> Animations {
        Animations::open(dir.to_owned()).unwrap()
    }

    fn zipped(path: &Path, entries: &[(&str, &[u8])]) {
        let mut zip = ZipWriter::new(File::create(path).unwrap());
        for (name, bytes) in entries {
            zip.start_file(*name, SimpleFileOptions::default().compression_method(CompressionMethod::Stored)).unwrap();
            zip.write_all(bytes).unwrap();
        }
        zip.finish().unwrap();
    }

    #[test]
    fn a_film_goes_to_another_studio_with_what_is_in_it() {
        let dir = tempfile::tempdir().unwrap();
        let (one, other) = (studio(&dir.path().join("one")), studio(&dir.path().join("other")));
        let song = dir.path().join("song.wav");
        fs::write(&song, b"a song").unwrap();
        let kept = one.import(&song).unwrap();
        let photo = dir.path().join("photo.png");
        fs::write(&photo, b"a photo").unwrap();
        let taken_out = one.import(&photo).unwrap();
        let film = format!(
            r#"{{"format":"myriad-animation","version":1,"id":"a1","name":"雨の日/1","later":[1.5],"segments":[{{"media":"m1"}},{{"values":{{"cover":"m2"}}}}],"scenes":{{"x1":{{"code":"value: 'm4'"}}}},"recordings":{{"r1":{{"name":"me.mov"}}}},"media":{{"m1":{{"hash":"{0}","ext":"wav"}},"m2":{{"hash":"{0}","ext":"wav"}},"m4":{{"hash":"{0}","ext":"wav"}},"m3":{{"hash":"{1}","ext":"png"}}}}}}"#,
            kept.hash, taken_out.hash
        );
        one.write("a1", &film).unwrap();
        let file = one.save_file("a1", dir.path(), &|_| true).unwrap();
        assert!(file.file_name().unwrap().to_string_lossy().ends_with(".charafilm"));
        // Another of the same name goes beside it.
        assert_ne!(one.save_file("a1", dir.path(), &|_| true).unwrap(), file);
        // What was taken off the timeline stays at home, and so does its name.
        assert_eq!(ZipArchive::new(File::open(&file).unwrap()).unwrap().len(), 2);
        let there: Value = serde_json::from_str(&other.take_file(&file, &|_| true).unwrap()).unwrap();
        let mut as_it_was: Value = serde_json::from_str(&film).unwrap();
        as_it_was["media"].as_object_mut().unwrap().remove("m3");
        as_it_was["recordings"] = serde_json::json!({});
        assert_eq!(there, as_it_was);
        assert_eq!(other.media(&kept.hash, "wav").unwrap(), b"a song");
        // It is the page's to keep, and may be taken in once more.
        assert_eq!(other.films().unwrap().len(), 0);
        other.take_file(&file, &|_| true).unwrap();
        // What is in it is gone: it is not written without.
        fs::remove_file(dir.path().join("one/media").join(format!("{}.wav", kept.hash))).unwrap();
        let before = fs::read_dir(dir.path()).unwrap().count();
        assert_eq!(one.save_file("a1", dir.path(), &|_| true).unwrap_err(), "media-lost");
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), before);
    }

    #[test]
    fn a_large_one_is_told_of_and_can_be_stopped() {
        let said = std::cell::RefCell::new(Vec::new());
        let tell = |share: f64| {
            said.borrow_mut().push(share);
            share < 0.5
        };
        let mut telling = Telling::new(&tell, 100);
        let mut out = Vec::new();
        assert_eq!(std::io::copy(&mut Told([0_u8; 30].as_slice(), &mut telling), &mut out).unwrap(), 30);
        assert_eq!(std::io::copy(&mut Told([0_u8; 30].as_slice(), &mut telling), &mut out).unwrap_err().to_string(), STOPPED);
        assert_eq!(*said.borrow(), [0.3, 0.3, 0.6]);

        // Nothing of one that is stopped stays, neither there nor here.
        let dir = tempfile::tempdir().unwrap();
        let (one, other) = (studio(&dir.path().join("one")), studio(&dir.path().join("other")));
        let song = dir.path().join("song.wav");
        fs::write(&song, vec![7; 3 << 20]).unwrap();
        let kept = one.import(&song).unwrap();
        one.write("a1", &format!(r#"{{"format":"myriad-animation","version":1,"id":"a1","name":"x","segments":[{{"media":"m1"}}],"media":{{"m1":{{"hash":"{}","ext":"wav"}}}}}}"#, kept.hash)).unwrap();
        let file = one.save_file("a1", dir.path(), &|_| true).unwrap();
        let there = || fs::read_dir(dir.path()).unwrap().count();
        let before = there();
        assert_eq!(one.save_file("a1", dir.path(), &|_| false).unwrap_err(), STOPPED);
        assert_eq!(there(), before);
        assert_eq!(other.take_file(&file, &|_| false).unwrap_err(), STOPPED);
        assert_eq!(fs::read_dir(dir.path().join("other/media")).unwrap().count(), 0);

        // By its name, also before it has begun; the next one of that name is not.
        let copy = || one.told("j1", |_| {}, |tell| one.save_file("a1", dir.path(), tell));
        one.stop_file("j1");
        assert_eq!(copy().unwrap_err(), STOPPED);
        assert!(copy().is_ok());
    }

    #[test]
    fn what_is_no_film_or_is_not_what_it_says_is_not_taken_in() {
        let dir = tempfile::tempdir().unwrap();
        let studio = studio(&dir.path().join("library"));
        let film = |version: u64, media: &str| format!(r#"{{"format":"myriad-animation","version":{version},"id":"a1","name":"x","uses":"m1","media":{media}}}"#).into_bytes();
        let hash = "a".repeat(64);
        let named = format!("media/{hash}.wav");
        let wants = format!(r#"{{"m1":{{"hash":"{hash}","ext":"wav"}}}}"#);
        let up = r#"{"m1":{"hash":"../../../x","ext":"wav"}}"#;
        let path = dir.path().join("x.charafilm");
        for (entries, wrong) in [
            (vec![("other.json", b"{}".to_vec())], NOT_ONE),
            (vec![(FILM, b"{}".to_vec())], NOT_ONE),
            (vec![(FILM, film(VERSION + 1, "{}"))], "film-newer"),
            (vec![(FILM, film(1, "[]"))], BROKEN),
            (vec![(FILM, br#"["myriad-animation",1]"#.to_vec())], BROKEN),
            (vec![(FILM, film(1, &wants))], BROKEN),
            (vec![(FILM, film(1, &wants)), (named.as_str(), b"another".to_vec())], BROKEN),
            (vec![(FILM, film(1, up)), ("media/../../../x.wav", b"out".to_vec())], "no such media"),
        ] {
            zipped(&path, &entries.iter().map(|(name, bytes)| (*name, bytes.as_slice())).collect::<Vec<_>>());
            assert_eq!(studio.take_file(&path, &|_| true).unwrap_err(), wrong);
        }
        // One that is pressed may be far more than it looks.
        let mut zip = ZipWriter::new(File::create(&path).unwrap());
        for (name, bytes) in [(FILM, film(1, &wants)), (named.as_str(), vec![0; 1000])] {
            zip.start_file(name, SimpleFileOptions::default().compression_method(CompressionMethod::Deflated)).unwrap();
            zip.write_all(&bytes).unwrap();
        }
        zip.finish().unwrap();
        assert_eq!(studio.take_file(&path, &|_| true).unwrap_err(), BROKEN);
        fs::write(&path, b"no zip").unwrap();
        assert_eq!(studio.take_file(&path, &|_| true).unwrap_err(), NOT_ONE);
        assert_eq!(studio.take_file(&dir.path().join("x.zip"), &|_| true).unwrap_err(), NOT_ONE);
        // Nothing of them stays.
        assert_eq!(studio.films().unwrap().len(), 0);
        assert_eq!(fs::read_dir(dir.path().join("library/media")).unwrap().count(), 0);
    }
}
