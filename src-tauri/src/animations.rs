//! The films made with the figures (src/animate/document.ts), and the sounds, pictures and videos in them.
//!
//! A film is `animations/<id>/animation.json`, written whole beside the one there and then put in its
//! place; what it was is kept under `history/`, a few of them, some minutes apart. What the page does not
//! know of a film it gives back as it read it, so this side only looks at the name and the format's version:
//! one written by a newer studio is neither opened nor written over.
//!
//! What is taken in for a film is kept by its content under `media/<hash>.<ext>`, whatever becomes of the
//! file it was, and never removed: any film may name it, and any step back in one.

use std::collections::{HashMap, HashSet};
use std::fs;
use std::io::{Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use myriad_figure_export::safe_name;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::awake::Awake;
use crate::library::{unique, write_synced};
use crate::package_id::is_package_id;

/// The newest format of a film this studio knows: `VERSION` of src/animate/document.ts, whose test reads this.
pub(crate) const VERSION: u64 = 40;
pub(crate) const FILM: &str = "animation.json";
const HISTORY_KEPT: usize = 12;
const HISTORY_APART: Duration = Duration::from_secs(5 * 60);
pub(crate) const MOST_BYTES: u64 = 1024 * 1024 * 1024;
const SOUNDS: [&str; 8] = ["wav", "mp3", "m4a", "aac", "flac", "ogg", "opus", "aiff"];
const PICTURES: [&str; 4] = ["png", "jpg", "jpeg", "webp"];
const VIDEOS: [&str; 5] = ["mp4", "mov", "m4v", "webm", "mkv"];
/// What the page may write as a file of its own.
const WRITTEN: [&str; 4] = ["mp4", "wav", "png", "charascene"];

#[derive(Debug, Serialize)]
pub struct Looked {
    pub name: String,
    pub bytes: u64,
}

#[derive(Debug, Serialize)]
pub struct FilmKept {
    pub id: String,
    pub name: String,
    /// When it was last changed, ms since 1970.
    pub changed: u64,
    /// It is an action, for a game.
    pub action: bool,
    /// It is lines of dialogue, for a game: an action too.
    pub lines: bool,
}

/// A voice to be a line of dialogue, and what is said in it where a text file of the same name is beside it.
#[derive(Debug, Serialize, PartialEq)]
pub struct Voice {
    pub path: PathBuf,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub text: Option<String>,
    /// The text file as it is, where it is not in UTF-8: the page knows the others.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub letters: Option<Vec<u8>>,
}

/// No one says so much in one line, bytes: it is a text of another kind.
const MOST_SAID: u64 = 20_000;

fn is_sound(path: &Path) -> bool {
    path.extension().is_some_and(|ext| SOUNDS.contains(&ext.to_string_lossy().to_ascii_lowercase().as_str()))
}

/// The sounds among `paths`, and in the folders among them, not in those within.
pub fn voices(paths: &[PathBuf]) -> Result<Vec<Voice>, String> {
    let mut found = Vec::new();
    for path in paths {
        if !path.is_absolute() {
            return Err("media-path".into());
        }
        if path.is_dir() {
            let inside = fs::read_dir(path).map_err(|_| "media-missing")?;
            found.extend(inside.flatten().map(|entry| entry.path()).filter(|path| is_sound(path) && path.is_file() && !path.file_name().is_some_and(|name| name.to_string_lossy().starts_with('.'))));
        } else if is_sound(path) {
            found.push(path.clone());
        }
    }
    found.sort();
    found.dedup();
    let said = |path: &Path| {
        let beside = path.with_extension("txt");
        let few = fs::metadata(&beside).is_ok_and(|about| about.is_file() && about.len() <= MOST_SAID);
        fs::read(&beside).ok().filter(|_| few).map(String::from_utf8)
    };
    let told = |path: PathBuf| match said(&path) {
        Some(Ok(text)) => {
            let text = text.trim_start_matches('\u{feff}').trim().to_owned();
            Voice { path, text: Some(text).filter(|text| !text.is_empty()), letters: None }
        }
        Some(Err(other)) => Voice { path, text: None, letters: Some(other.into_bytes()) },
        None => Voice { path, text: None, letters: None },
    };
    Ok(found.into_iter().map(told).collect())
}

/// What words are read from, and how large such a file is at most, bytes: a larger one is of another kind.
const WORDS: [&str; 6] = ["txt", "lrc", "srt", "vtt", "csv", "tsv"];
const MOST_WORDS: u64 = 1_000_000;

/// The text file at `path`.
pub fn words_in(path: &Path) -> Result<Vec<u8>, String> {
    if !path.is_absolute() {
        return Err("media-path".into());
    }
    if !path.extension().is_some_and(|ext| WORDS.contains(&ext.to_string_lossy().to_ascii_lowercase().as_str())) {
        return Err("words-kind".into());
    }
    let about = fs::metadata(path).map_err(|_| "media-missing")?;
    if !about.is_file() {
        return Err("media-missing".into());
    }
    if about.len() > MOST_WORDS {
        return Err("words-long".into());
    }
    fs::read(path).map_err(|_| "media-missing".into())
}

#[derive(Debug, Serialize, PartialEq)]
pub struct MediaKept {
    pub hash: String,
    pub ext: String,
    pub name: String,
    pub kind: &'static str,
    pub bytes: u64,
}

/// A file being written: in `dir` under a name no one looks for, until it is finished.
struct Begun {
    file: fs::File,
    partial: PathBuf,
    dir: PathBuf,
    name: String,
    ext: String,
    /// It is an export: the window may be covered meanwhile.
    _awake: Awake,
}

pub struct Animations {
    root: PathBuf,
    begun: Mutex<HashMap<String, Begun>>,
    /// Held while a film is written: what is there is looked at first.
    writing: Mutex<()>,
    /// The film files that are to be written or taken in no further, by the page's name for each.
    pub(crate) stopped: Mutex<HashSet<String>>,
}

impl Animations {
    /// `root`: the library's folder.
    pub fn open(root: PathBuf) -> Result<Self, String> {
        for shelf in ["animations", "media"] {
            fs::create_dir_all(root.join(shelf)).map_err(|error| format!("cannot make the library: {error}"))?;
        }
        // Left by a studio that ended in the middle of taking something in.
        let films = fs::read_dir(root.join("animations")).into_iter().flatten().flatten().map(|entry| entry.path());
        for folder in films.chain([root.join("media")]) {
            for entry in fs::read_dir(folder).into_iter().flatten().flatten() {
                let name = entry.file_name().to_string_lossy().into_owned();
                if name.starts_with('.') && name.ends_with(".partial") {
                    let _ = fs::remove_file(entry.path());
                }
            }
        }
        Ok(Self { root, begun: Mutex::default(), writing: Mutex::default(), stopped: Mutex::default() })
    }

    /// Takes away what was begun and not finished: the page that wrote it is gone, or the studio ends.
    pub fn abandon(&self) {
        for (_, Begun { file, partial, .. }) in self.begun.lock().expect("files lock").drain() {
            drop(file);
            let _ = fs::remove_file(partial);
        }
    }

    /// The films there are, the one changed last first.
    pub fn films(&self) -> Result<Vec<FilmKept>, String> {
        #[derive(Deserialize)]
        struct Named {
            #[serde(default)]
            name: String,
            action: Option<Action>,
        }
        #[derive(Deserialize)]
        struct Action {
            lines: Option<serde::de::IgnoredAny>,
        }
        let mut films = Vec::new();
        for entry in fs::read_dir(self.root.join("animations")).map_err(|error| error.to_string())?.flatten() {
            let id = entry.file_name().to_string_lossy().into_owned();
            let path = entry.path().join(FILM);
            let (true, Ok(bytes)) = (is_film_id(&id), fs::read(&path)) else { continue };
            // One that cannot be read is listed all the same: it is there, and opening it says what is wrong.
            let film = serde_json::from_slice::<Named>(&bytes).ok();
            let lines = film.as_ref().and_then(|film| film.action.as_ref()).is_some_and(|action| action.lines.is_some());
            let (name, action) = film.map(|film| (film.name, film.action.is_some())).unwrap_or_default();
            films.push(FilmKept { id, name, changed: changed_at(&path).map_or(0, millis), action, lines });
        }
        films.sort_by_key(|film| std::cmp::Reverse(film.changed));
        Ok(films)
    }

    /// Film `id`'s JSON text, as it was last written.
    pub fn read(&self, id: &str) -> Result<String, String> {
        let text = fs::read_to_string(self.folder(id)?.join(FILM)).map_err(|error| error.to_string())?;
        match version_of(text.as_bytes()) {
            Some(version) if version > VERSION => Err("film-newer".into()),
            _ => Ok(text),
        }
    }

    pub fn write(&self, id: &str, film: &str) -> Result<(), String> {
        if version_of(film.as_bytes()).is_none_or(|version| version > VERSION) {
            return Err("not a film".into());
        }
        let folder = self.folder(id)?;
        let _held = self.writing.lock().expect("films lock");
        fs::create_dir_all(folder.join("history")).map_err(|error| error.to_string())?;
        let path = folder.join(FILM);
        match fs::read(&path) {
            Ok(there) => {
                if version_of(&there).is_some_and(|version| version > VERSION) {
                    return Err("film-newer".into());
                }
                keep_history(&folder.join("history"), &path, &there).map_err(|error| error.to_string())?;
            }
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
            Err(error) => return Err(error.to_string()),
        }
        let partial = folder.join(format!(".{}.partial", unique()));
        write_synced(&partial, film.as_bytes()).and_then(|()| fs::rename(&partial, &path)).map_err(|error| {
            let _ = fs::remove_file(&partial);
            error.to_string()
        })
    }

    /// Takes in the sound, picture or video at `path`. Whether it can be heard or seen is for the page to find out.
    pub fn import(&self, path: &Path) -> Result<MediaKept, String> {
        // The user may take one from a share; an AI may not name one (agent.ts).
        if !path.is_absolute() {
            return Err("media-path".into());
        }
        let ext = path.extension().map(|ext| ext.to_string_lossy().to_ascii_lowercase()).unwrap_or_default();
        let kind = if SOUNDS.contains(&ext.as_str()) {
            "sound"
        } else if PICTURES.contains(&ext.as_str()) {
            "picture"
        } else if VIDEOS.contains(&ext.as_str()) {
            "video"
        } else {
            return Err("media-kind".into());
        };
        let about = fs::metadata(path).map_err(|_| "media-missing")?;
        if !about.is_file() {
            return Err("media-missing".into());
        }
        if about.len() > MOST_BYTES {
            return Err("media-large".into());
        }
        let mut from = fs::File::open(path).map_err(|_| "media-missing")?;
        let partial = self.root.join("media").join(format!(".{}.partial", unique()));
        let taken = copy_hashed(&mut from, &partial).and_then(|(hash, bytes)| {
            let kept = self.root.join("media").join(format!("{hash}.{ext}"));
            if kept.is_file() { fs::remove_file(&partial)? } else { fs::rename(&partial, &kept)? }
            Ok((hash, bytes))
        });
        let (hash, bytes) = taken.map_err(|error| {
            let _ = fs::remove_file(&partial);
            error.to_string()
        })?;
        let name = path.file_name().map(|name| name.to_string_lossy().into_owned()).unwrap_or_default();
        Ok(MediaKept { hash, ext, name, kind, bytes })
    }

    /// What the video at `path` is called and how large it is: one a face is read off (`look_part`), which is not kept.
    pub fn look(path: &Path) -> Result<Looked, String> {
        let bytes = fs::metadata(looked(path)?).ok().filter(fs::Metadata::is_file).ok_or("media-missing")?.len();
        Ok(Looked { name: path.file_name().map(|name| name.to_string_lossy().into_owned()).unwrap_or_default(), bytes })
    }

    /// `length` bytes of it from byte `at` on, fewer where it ends.
    pub fn look_part(path: &Path, at: u64, length: u64) -> Result<Vec<u8>, String> {
        part_of(looked(path)?, at, length)
    }

    pub fn media(&self, hash: &str, ext: &str) -> Result<Vec<u8>, String> {
        fs::read(self.media_path(hash, ext)?).map_err(|error| error.to_string())
    }

    /// `length` bytes of it from byte `at` on, fewer where it ends: a video is not read whole.
    pub fn media_part(&self, hash: &str, ext: &str, at: u64, length: u64) -> Result<Vec<u8>, String> {
        part_of(&self.media_path(hash, ext)?, at, length)
    }

    pub(crate) fn media_path(&self, hash: &str, ext: &str) -> Result<PathBuf, String> {
        if !is_package_id(hash) || !(SOUNDS.contains(&ext) || PICTURES.contains(&ext) || VIDEOS.contains(&ext)) {
            return Err("no such media".into());
        }
        Ok(self.root.join("media").join(format!("{hash}.{ext}")))
    }

    /// Begins a file of the page's in `dir`, to be called `name`.
    pub fn begin(&self, dir: &Path, name: &str, ext: &str) -> Result<String, String> {
        if !WRITTEN.contains(&ext) && ext != crate::project_file::ENDING && !(cfg!(test) && ext == crate::film_file::ENDING) {
            return Err("not a file the studio writes".into());
        }
        if !dir.is_absolute() {
            return Err("not a whole path".into());
        }
        let session = unique();
        let partial = dir.join(format!(".{session}.partial"));
        let file = fs::File::create_new(&partial).map_err(|error| error.to_string())?;
        let begun = Begun { file, partial, dir: dir.to_owned(), name: safe_name(name), ext: ext.to_owned(), _awake: Awake::new("Writing a file", true) };
        self.begun.lock().expect("files lock").insert(session.clone(), begun);
        Ok(session)
    }

    /// The file `session` is written into.
    pub(crate) fn being_written(&self, session: &str) -> Result<fs::File, String> {
        self.begun.lock().expect("files lock").get(session).ok_or("the file is not being written")?.file.try_clone().map_err(|error| error.to_string())
    }

    pub fn write_at(&self, session: &str, at: u64, bytes: &[u8]) -> Result<(), String> {
        let mut begun = self.begun.lock().expect("files lock");
        let file = &mut begun.get_mut(session).ok_or("the file is not being written")?.file;
        file.seek(SeekFrom::Start(at)).and_then(|_| file.write_all(bytes)).map_err(|error| error.to_string())
    }

    /// Finishes the file under its name, numbered when one of that name is there; or takes it away again.
    pub fn end(&self, session: &str, keep: bool) -> Result<Option<PathBuf>, String> {
        let Begun { file, partial, dir, name, ext, _awake } = self.begun.lock().expect("files lock").remove(session).ok_or("the file is not being written")?;
        if !keep {
            drop(file);
            return fs::remove_file(&partial).map(|()| None).map_err(|error| error.to_string());
        }
        let finish = || {
            file.sync_all()?;
            drop(file);
            let mut n = 1;
            loop {
                let target = dir.join(if n == 1 { format!("{name}.{ext}") } else { format!("{name} {n}.{ext}") });
                // The name is taken first, so that nothing of that name can come between.
                match fs::File::create_new(&target) {
                    Ok(_) => return fs::rename(&partial, &target).map(|()| target.clone()).inspect_err(|_| drop(fs::remove_file(&target))),
                    Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists && n < 1000 => n += 1,
                    Err(error) => return Err(error),
                }
            }
        };
        finish().map(Some).map_err(|error| {
            let _ = fs::remove_file(&partial);
            error.to_string()
        })
    }

    fn folder(&self, id: &str) -> Result<PathBuf, String> {
        if is_film_id(id) { Ok(self.root.join("animations").join(id)) } else { Err("not a film's id".into()) }
    }
}

fn part_of(path: &Path, at: u64, length: u64) -> Result<Vec<u8>, String> {
    let mut file = fs::File::open(path).map_err(|error| error.to_string())?;
    let mut bytes = Vec::new();
    file.seek(SeekFrom::Start(at)).and_then(|_| file.take(length).read_to_end(&mut bytes)).map_err(|error| error.to_string())?;
    Ok(bytes)
}

/// `path`, when it is a video's that the page may read where it is.
fn looked(path: &Path) -> Result<&Path, String> {
    if !path.is_absolute() {
        return Err("media-path".into());
    }
    let ext = path.extension().map(|ext| ext.to_string_lossy().to_ascii_lowercase()).unwrap_or_default();
    if VIDEOS.contains(&ext.as_str()) { Ok(path) } else { Err("not-a-video".into()) }
}

/// Copies `from` to `to` a piece at a time, a video may be large; gives its SHA-256 and how long it is.
pub(crate) fn copy_hashed(from: &mut impl Read, to: &Path) -> std::io::Result<(String, u64)> {
    let mut file = fs::File::create(to)?;
    let (mut hasher, mut bytes, mut piece) = (Sha256::new(), 0, vec![0; 1 << 20]);
    loop {
        let read = from.read(&mut piece)?;
        if read == 0 {
            break;
        }
        hasher.update(&piece[..read]);
        file.write_all(&piece[..read])?;
        bytes += read as u64;
    }
    file.sync_all()?;
    Ok((hasher.finalize().iter().map(|byte| format!("{byte:02x}")).collect(), bytes))
}

fn is_film_id(id: &str) -> bool {
    (1..=40).contains(&id.len()) && id.bytes().all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'-')
}

/// The version of the format a film is written in; None when it is not a film.
pub(crate) fn version_of(film: &[u8]) -> Option<u64> {
    #[derive(Deserialize)]
    struct Head {
        format: String,
        version: u64,
    }
    serde_json::from_slice::<Head>(film).ok().filter(|head| head.format == "myriad-animation").map(|head| head.version)
}

fn changed_at(path: &Path) -> Option<SystemTime> {
    fs::metadata(path).and_then(|about| about.modified()).ok()
}

fn millis(time: SystemTime) -> u64 {
    time.duration_since(UNIX_EPOCH).map_or(0, |since| since.as_millis() as u64)
}

/// Keeps `film`, there at `path` until now, by when it was written, unless one was kept only just before.
fn keep_history(history: &Path, path: &Path, film: &[u8]) -> std::io::Result<()> {
    let written = changed_at(path).map_or(0, millis);
    let mut kept: Vec<u64> = fs::read_dir(history)?.flatten().filter_map(|entry| entry.file_name().to_str()?.strip_suffix(".json")?.parse().ok()).collect();
    kept.sort_unstable();
    if kept.last().is_some_and(|last| written < last + HISTORY_APART.as_millis() as u64) {
        return Ok(());
    }
    write_synced(&history.join(format!("{written}.json")), film)?;
    let over = (kept.len() + 1).saturating_sub(HISTORY_KEPT);
    for old in &kept[..over] {
        let _ = fs::remove_file(history.join(format!("{old}.json")));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn opened() -> (tempfile::TempDir, Animations) {
        let dir = tempfile::tempdir().unwrap();
        let animations = Animations::open(dir.path().join("library")).unwrap();
        (dir, animations)
    }

    #[test]
    fn a_film_is_written_whole_with_what_it_was_kept_beside_it() {
        let (_dir, animations) = opened();
        let film = |name: &str, more: &str| format!(r#"{{"format":"myriad-animation","version":1,"id":"a1","name":"{name}"{more}}}"#);
        animations.write("a1", &film("one", "")).unwrap();
        animations.write("a1", &film("two", r#","later":{"kept":[1]}"#)).unwrap();
        animations.write("a1", &film("three", "")).unwrap();
        assert_eq!(animations.read("a1").unwrap(), film("three", ""));
        let films = animations.films().unwrap();
        assert_eq!((films.len(), films[0].name.as_str(), films[0].action), (1, "three", false));
        animations.write("b1", &film("idle", r#","action":{"clip":"idle","loop":true}"#)).unwrap();
        assert!(animations.films().unwrap().iter().any(|film| film.id == "b1" && film.action));
        fs::remove_dir_all(animations.root.join("animations/b1")).unwrap();
        // Only the first of those written at once.
        let history: Vec<_> = fs::read_dir(animations.root.join("animations/a1/history")).unwrap().flatten().collect();
        assert_eq!(history.len(), 1);
        assert_eq!(fs::read_to_string(history[0].path()).unwrap(), film("one", ""));
        for id in ["", "../a1", "A1", "a/b", ".."] {
            assert!(animations.write(id, &film("x", "")).is_err(), "{id}");
        }
        assert!(animations.write("a2", "{}").is_err() && animations.write("a2", "not json").is_err());
    }

    #[test]
    fn a_film_of_a_newer_studio_is_neither_opened_nor_written_over() {
        let (_dir, animations) = opened();
        let newer = format!(r#"{{"format":"myriad-animation","version":{},"id":"a1","name":"new"}}"#, VERSION + 1);
        fs::create_dir_all(animations.root.join("animations/a1")).unwrap();
        fs::write(animations.root.join("animations/a1").join(FILM), &newer).unwrap();
        assert_eq!(animations.read("a1").unwrap_err(), "film-newer");
        assert_eq!(animations.write("a1", r#"{"format":"myriad-animation","version":1}"#).unwrap_err(), "film-newer");
        assert_eq!(fs::read_to_string(animations.root.join("animations/a1").join(FILM)).unwrap(), newer);
        assert_eq!(animations.films().unwrap()[0].name, "new");
    }

    #[test]
    fn no_more_than_a_few_pasts_of_a_film_are_kept_the_newest() {
        let dir = tempfile::tempdir().unwrap();
        for at in 1..=20u64 {
            fs::write(dir.path().join(format!("{at}.json")), "{}").unwrap();
        }
        let film = dir.path().join("film");
        fs::write(&film, "now").unwrap();
        keep_history(dir.path(), &film, b"now").unwrap();
        let mut kept: Vec<u64> = fs::read_dir(dir.path()).unwrap().flatten().filter_map(|entry| entry.file_name().to_str()?.strip_suffix(".json")?.parse().ok()).collect();
        kept.sort_unstable();
        assert_eq!((kept.len(), kept[0]), (HISTORY_KEPT, 10));
    }

    #[test]
    fn words_are_read_from_a_text_file_and_no_other() {
        let folder = std::env::temp_dir().join(format!("studio-words-{}", std::process::id()));
        fs::create_dir_all(&folder).unwrap();
        fs::write(folder.join("a.LRC"), "[00:01.00]空").unwrap();
        fs::write(folder.join("key.pem"), "x").unwrap();
        fs::write(folder.join("long.txt"), vec![b'a'; MOST_WORDS as usize + 1]).unwrap();
        assert_eq!(words_in(&folder.join("a.LRC")).unwrap(), "[00:01.00]空".as_bytes());
        for (name, why) in [("key.pem", "words-kind"), ("long.txt", "words-long"), ("b.txt", "media-missing")] {
            assert_eq!(words_in(&folder.join(name)).unwrap_err(), why);
        }
        assert_eq!(words_in(Path::new("a.txt")).unwrap_err(), "media-path");
        fs::remove_dir_all(&folder).unwrap();
    }

    #[test]
    fn a_folder_of_voices_is_listed_with_what_is_said_beside_them() {
        let dir = tempfile::tempdir().unwrap();
        let folder = dir.path().join("声");
        fs::create_dir_all(folder.join("within")).unwrap();
        for name in ["b 2.WAV", "あ.mp3", "a.wav", ".hidden.wav", "notes.txt", "cover.png", "within/deep.wav"] {
            fs::write(folder.join(name), "x").unwrap();
        }
        fs::write(folder.join("a.txt"), "\u{feff}おはよう。\n").unwrap();
        fs::write(folder.join("b 2.txt"), vec![b'x'; MOST_SAID as usize + 1]).unwrap();
        // Shift_JIS.
        fs::write(folder.join("あ.txt"), [0x82, 0xa0]).unwrap();
        let found = voices(std::slice::from_ref(&folder)).unwrap();
        let told: Vec<_> = found.iter().map(|voice| (voice.path.strip_prefix(&folder).unwrap().to_str().unwrap(), voice.text.as_deref())).collect();
        assert_eq!(told, [("a.wav", Some("おはよう。")), ("b 2.WAV", None), ("あ.mp3", None)]);
        assert_eq!(found[2].letters.as_deref(), Some(&[0x82, 0xa0][..]));
        // One named and in its folder is there once; what is no sound is passed over.
        assert_eq!(voices(&[folder.join("a.wav"), folder.clone(), folder.join("cover.png")]).unwrap().len(), 3);
        assert!(voices(&["a.wav".into()]).is_err());
    }

    #[test]
    fn sounds_and_pictures_are_kept_by_their_content_and_nothing_else_is() {
        let (dir, animations) = opened();
        let song = dir.path().join("歌 1.WAV");
        fs::write(&song, b"RIFF").unwrap();
        let kept = animations.import(&song).unwrap();
        assert_eq!((kept.ext.as_str(), kept.name.as_str(), kept.kind, kept.bytes), ("wav", "歌 1.WAV", "sound", 4));
        assert_eq!(animations.import(&song).unwrap(), kept);
        fs::remove_file(&song).unwrap();
        assert_eq!(animations.media(&kept.hash, "wav").unwrap(), b"RIFF");
        assert_eq!(fs::read_dir(animations.root.join("media")).unwrap().count(), 1);
        let sea = dir.path().join("sea.MP4");
        fs::write(&sea, vec![7; (1 << 20) + 3]).unwrap();
        let video = animations.import(&sea).unwrap();
        assert_eq!((video.kind, video.bytes), ("video", (1 << 20) + 3));
        assert_eq!(animations.media_part(&video.hash, "mp4", 1 << 20, 100).unwrap(), [7; 3]);
        assert_eq!(animations.media_part(&video.hash, "mp4", 5, 2).unwrap(), [7; 2]);
        assert!(animations.media_part("../../figures", "json", 0, 9).is_err());
        // One a face is read off is read where it is, and only a video is.
        let there = dir.path().join("me.MOV");
        fs::write(&there, [1, 2, 3, 4]).unwrap();
        let looked = Animations::look(&there).unwrap();
        assert_eq!((looked.name.as_str(), looked.bytes), ("me.MOV", 4));
        assert_eq!(Animations::look_part(&there, 1, 2).unwrap(), [2, 3]);
        let other = dir.path().join("secret.txt");
        fs::write(&other, "no").unwrap();
        for path in [other.as_path(), Path::new("me.mov"), &dir.path().join("none.mov"), dir.path()] {
            assert!(Animations::look(path).is_err(), "{}", path.display());
        }
        assert!(Animations::look_part(&other, 0, 2).is_err());
        assert!(animations.media("../../figures", "json").is_err() && animations.media(&kept.hash, "json").is_err());
        let secret = dir.path().join("notes.txt");
        fs::write(&secret, "x").unwrap();
        assert_eq!(animations.import(&secret).unwrap_err(), "media-kind");
        assert_eq!(animations.import(&song).unwrap_err(), "media-missing");
        assert_eq!(animations.import(Path::new("a.wav")).unwrap_err(), "media-path");
    }

    #[test]
    fn a_file_is_there_once_it_is_finished_beside_those_of_its_name() {
        let (dir, animations) = opened();
        let out = dir.path().join("out");
        fs::create_dir(&out).unwrap();
        let there = |out: &Path| fs::read_dir(out).unwrap().count();
        fs::write(out.join("a.mp4"), "old").unwrap();
        let session = animations.begin(&out, "a", "mp4").unwrap();
        animations.write_at(&session, 4, b"5678").unwrap();
        animations.write_at(&session, 0, b"1234").unwrap();
        let made = animations.end(&session, true).unwrap().unwrap();
        assert_eq!((made.clone(), fs::read(&made).unwrap()), (out.join("a 2.mp4"), b"12345678".to_vec()));
        assert_eq!(fs::read(out.join("a.mp4")).unwrap(), b"old");
        let session = animations.begin(&out, "../up", "mp4").unwrap();
        assert_eq!(there(&out), 3);
        assert_eq!(animations.end(&session, false).unwrap(), None);
        assert_eq!(there(&out), 2);
        assert!(animations.write_at(&session, 0, b"x").is_err() && animations.end(&session, true).is_err());
        assert!(animations.begin(&out, "a", "sh").is_err());
        animations.begin(&out, "a", "mp4").unwrap();
        animations.abandon();
        assert_eq!(there(&out), 2, "one never finished is taken away");
        assert!(animations.begin(Path::new("out"), "a", "mp4").is_err(), "a folder is named whole");
        let left = animations.root.join("media/.x.partial");
        fs::write(&left, "half").unwrap();
        Animations::open(animations.root.clone()).unwrap();
        assert!(!left.exists(), "nor is one left by a studio that ended in the middle of it");
    }
}
