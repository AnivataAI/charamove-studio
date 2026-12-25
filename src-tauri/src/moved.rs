//! What was made under the studio's old name comes along to the new one. The folders the system keeps for an app are
//! called by its identifier, and that changed with the name: the first start under the new one copies them, before
//! any window. Nothing old is changed or taken away, and nothing new is written over. Only on a Mac: the studio was
//! never handed out for anything else under its old name.

use std::fs;
use std::io::{Error, ErrorKind, Result};
use std::path::{Path, PathBuf};
use std::time::SystemTime;

const NOW: &str = "app.anivata.charamove-studio";
const BEFORE: &str = "you.myriad.figure-studio";

/// What this very app was called by before: one built to be tried has an ending of its own, and had it then too.
pub fn before(identifier: &str) -> Option<String> {
    identifier.strip_prefix(NOW).map(|ending| format!("{BEFORE}{ending}"))
}

/// Where an app's things are.
struct Places {
    /// The library in its folder, and beside it what is known of the site and whether AIs are let in.
    data: PathBuf,
    /// What the page has kept: drafts not saved, above all.
    page: PathBuf,
}

const LIBRARY: &str = "library";
const BESIDE: [&str; 2] = ["site.json", "ai-off"];

impl Places {
    #[cfg(target_os = "macos")]
    fn of(identifier: &str) -> Option<Self> {
        Some(Self { data: dirs::data_dir()?.join(identifier), page: dirs::home_dir()?.join("Library/WebKit").join(identifier) })
    }
}

/// `path`, with `ending` after its name.
fn beside(path: &Path, ending: &str) -> PathBuf {
    let mut name = path.file_name().unwrap_or_default().to_owned();
    name.push(ending);
    path.with_file_name(name)
}

/// All that is in the folder `dir`: how long each is, and when it was written.
type Listing = Vec<(PathBuf, Option<(u64, SystemTime)>)>;

fn listing(dir: &Path) -> Result<Listing> {
    fn walk(root: &Path, dir: &Path, all: &mut Listing) -> Result<()> {
        for entry in fs::read_dir(dir)? {
            let path = entry?.path();
            let about = match fs::metadata(&path) {
                // A link to nothing holds nothing.
                Err(error) if error.kind() == ErrorKind::NotFound && path.is_symlink() => continue,
                about => about?,
            };
            let name = path.strip_prefix(root).expect("within it").to_path_buf();
            all.push((name, if about.is_dir() { None } else { Some((about.len(), about.modified()?)) }));
            if about.is_dir() {
                walk(root, &path, all)?;
            }
        }
        Ok(())
    }
    let mut all = Vec::new();
    walk(dir, dir, &mut all)?;
    all.sort();
    Ok(all)
}

/// Copies the folder `from` to `to`, which is not there yet. Where the disk can, it takes no room.
fn copy(from: &Path, to: &Path) -> Result<()> {
    let sizes = |all: &Listing| all.iter().map(|(name, file)| (name.clone(), file.map(|(length, _)| length))).collect::<Vec<_>>();
    // An app that has just been closed may be writing its last: only what stood still meanwhile is whole.
    for _ in 0..5 {
        clear(to)?;
        fs::create_dir_all(to)?;
        let copied = (|| {
            let had = listing(from)?;
            for (name, file) in &had {
                if file.is_some() { fs::copy(from.join(name), to.join(name)).map(drop)? } else { fs::create_dir(to.join(name))? }
            }
            Ok::<_, Error>(listing(from)? == had && sizes(&listing(to)?) == sizes(&had))
        })();
        match copied {
            Ok(true) => return Ok(()),
            // Gone between being seen and being copied.
            Err(error) if error.kind() != ErrorKind::NotFound => return Err(error),
            _ => std::thread::sleep(std::time::Duration::from_millis(500)),
        }
    }
    Err(Error::new(ErrorKind::ResourceBusy, "it is still being written"))
}

fn clear(dir: &Path) -> Result<()> {
    match fs::remove_dir_all(dir) {
        Err(error) if error.kind() != ErrorKind::NotFound => Err(error),
        _ => Ok(()),
    }
}

/// Puts `from` where `to` is. One there already is kept beside it.
fn put(from: &Path, to: &Path) -> Result<()> {
    if fs::symlink_metadata(to).is_ok() {
        let aside = (1..).map(|at| beside(to, &format!(".aside-{at}"))).find(|path| fs::symlink_metadata(path).is_err()).expect("some name is free");
        fs::rename(to, aside)?;
    }
    fs::rename(from, to)
}

/// Whether there is something to bring along. Once the new app has a library, never again: it is made at its first
/// start, and brought along last of all.
fn is_due(from: &Places, to: &Places) -> bool {
    !to.data.join(LIBRARY).exists() && from.data.join(LIBRARY).is_dir()
}

/// Brings all along, or nothing: what is not whole stays aside, and the next start begins anew.
fn bring(from: &Places, to: &Places) -> Result<()> {
    let (data, page) = (beside(&to.data, ".coming"), beside(&to.page, ".coming"));
    let brought = (|| {
        clear(&data)?;
        copy(&from.data.join(LIBRARY), &data.join(LIBRARY))?;
        for name in BESIDE {
            if from.data.join(name).exists() {
                fs::copy(from.data.join(name), data.join(name))?;
            }
        }
        let paged = from.page.is_dir();
        if paged {
            copy(&from.page, &page)?;
        }
        fs::create_dir_all(&to.data)?;
        if paged {
            put(&page, &to.page)?;
        }
        for name in BESIDE {
            if data.join(name).exists() {
                put(&data.join(name), &to.data.join(name))?;
            }
        }
        // With this it is done.
        put(&data.join(LIBRARY), &to.data.join(LIBRARY))
    })();
    let _ = clear(&data);
    let _ = clear(&page);
    brought
}

/// Brings along what there is under the old name, asking the user where it takes them. False: they would rather quit.
#[cfg(target_os = "macos")]
pub fn at_start(identifier: &str) -> bool {
    use asking::{ask, words};

    let Some(old) = before(identifier) else { return true };
    let (Some(from), Some(to)) = (Places::of(&old), Places::of(identifier)) else { return true };
    if !is_due(&from, &to) {
        return true;
    }
    let words = words();
    // Started twice at once, the second waits, and finds it done.
    let lock = fs::File::create(std::env::temp_dir().join(format!("{identifier}.coming")));
    if let Ok(lock) = &lock {
        let _ = lock.lock();
    }
    loop {
        if !is_due(&from, &to) {
            return true;
        }
        let go_on = if is_open(&old) {
            ask(words.open, words.open_how, words.go_on, words.quit)
        } else {
            match bring(&from, &to) {
                Ok(()) => return true,
                Err(error) if matches!(error.kind(), ErrorKind::StorageFull | ErrorKind::QuotaExceeded) => ask(words.full, words.full_how, words.again, words.quit),
                Err(error) => ask(words.failed, &format!("{}\n\n{error}", words.failed_how), words.again, words.quit),
            }
        };
        if !go_on {
            return false;
        }
    }
}

/// Whether the app called `identifier` is open: where it waits for a second start of its own
/// (tauri-plugin-single-instance). It comes to the front by this.
#[cfg(target_os = "macos")]
fn is_open(identifier: &str) -> bool {
    std::os::unix::net::UnixStream::connect(format!("/tmp/{}_si.sock", identifier.replace(['.', '-'], "_"))).is_ok()
}

/// Asking before there is an app to ask with: a window of the system's own.
#[cfg(target_os = "macos")]
mod asking {
    use objc2_core_foundation::{CFLocale, CFOptionFlags, CFString, CFUserNotification};

    pub struct Words {
        pub open: &'static str,
        pub open_how: &'static str,
        pub full: &'static str,
        pub full_how: &'static str,
        pub failed: &'static str,
        pub failed_how: &'static str,
        pub go_on: &'static str,
        pub again: &'static str,
        pub quit: &'static str,
    }

    const ZH: Words = Words {
        open: "先退出旧版 Figure Studio",
        open_how: "Charamove Studio 是它的新名字。要把你的作品和没存的改动带过来，得先退出旧版，免得漏掉最后几步。旧版里的东西会原样留着。",
        full: "磁盘空间不够，作品还没带过来",
        full_how: "腾出一些空间，再试一次。旧版 Figure Studio 里的作品都原样留着。",
        failed: "作品还没带过来",
        failed_how: "从旧版 Figure Studio 带作品过来时出错了。旧版里的作品都原样留着。",
        go_on: "已退出，继续",
        again: "再试一次",
        quit: "以后再说",
    };
    const JA: Words = Words {
        open: "先に旧版の Figure Studio を終了してください",
        open_how: "Charamove Studio は Figure Studio の新しい名前です。作品と保存していない変更を引き継ぐ前に、最後の操作が抜けないよう旧版を終了してください。旧版の中身はそのまま残ります。",
        full: "ディスクの空きが足りず、作品をまだ引き継げていません",
        full_how: "空きを増やしてから、もう一度試してください。旧版の Figure Studio にある作品はそのまま残っています。",
        failed: "作品をまだ引き継げていません",
        failed_how: "旧版の Figure Studio から作品を引き継ぐときにエラーが起きました。旧版にある作品はそのまま残っています。",
        go_on: "終了したので続ける",
        again: "もう一度試す",
        quit: "あとで",
    };
    const EN: Words = Words {
        open: "Quit the old Figure Studio first",
        open_how: "Charamove Studio is its new name. Before your figures, films and unsaved changes are brought over, quit the old one, so that nothing you did last is missed. Everything in it stays as it is.",
        full: "There is not enough room on the disk to bring your work over",
        full_how: "Make some room and try again. Everything in the old Figure Studio is still as it was.",
        failed: "Your work has not been brought over yet",
        failed_how: "Something went wrong while bringing it over from the old Figure Studio. Everything there is still as it was.",
        go_on: "I Quit It, Go On",
        again: "Try Again",
        quit: "Later",
    };

    /// In the user's language, as the page's are (copy.ts).
    pub fn words() -> &'static Words {
        let first = CFLocale::preferred_languages().and_then(|all| {
            // SAFETY: it is documented to be an array of strings.
            let all = unsafe { all.cast_unchecked::<CFString>() };
            all.get(0).map(|language| language.to_string().to_lowercase())
        });
        match first.as_deref() {
            Some(language) if language.starts_with("ja") => &JA,
            Some(language) if language.starts_with("en") => &EN,
            _ => &ZH,
        }
    }

    /// Whether the user goes on, and does not leave it.
    pub fn ask(title: &str, text: &str, go_on: &str, leave: &str) -> bool {
        let [title, text, go_on, leave] = [title, text, go_on, leave].map(CFString::from_str);
        let mut answer: CFOptionFlags = 0;
        // SAFETY: `answer` outlives the call, which waits for the user.
        let failed = unsafe { CFUserNotification::display_alert(0.0, 1, None, None, None, Some(&title), Some(&text), Some(&go_on), Some(&leave), None, &mut answer) };
        // Its lowest two bits say which button; the first is 0. That none could be asked is no yes.
        failed == 0 && answer & 3 == 0
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn write(path: PathBuf, text: &str) {
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, text).unwrap();
    }

    fn read(path: PathBuf) -> String {
        fs::read_to_string(&path).unwrap_or_else(|_| format!("no {}", path.display()))
    }

    /// The old app's things, and where the new one's go.
    fn homes(root: &Path) -> (Places, Places) {
        let at = |name: &str| Places { data: root.join("data").join(name), page: root.join("page").join(name) };
        let (from, to) = (at("old"), at("new"));
        write(from.data.join("library/figures.json"), "her");
        write(from.data.join("library/packages/a1/atlas.png"), "atlas");
        write(from.data.join("site.json"), "site");
        fs::create_dir_all(from.data.join("library/trials")).unwrap();
        write(from.page.join("Default/salt"), "salt");
        write(from.page.join("Default/x/localstorage.sqlite3-wal"), "a draft");
        (from, to)
    }

    fn names(dir: &Path) -> Vec<String> {
        let mut all: Vec<_> = fs::read_dir(dir).unwrap().map(|entry| entry.unwrap().file_name().into_string().unwrap()).collect();
        all.sort();
        all
    }

    #[test]
    fn an_app_knows_what_it_was_called() {
        assert_eq!(before("app.anivata.charamove-studio").as_deref(), Some("you.myriad.figure-studio"));
        assert_eq!(before("app.anivata.charamove-studio.packtest").as_deref(), Some("you.myriad.figure-studio.packtest"));
        assert_eq!(before("you.myriad.figure-studio"), None);
        // The one the app is built with is the one this knows.
        let config: serde_json::Value = serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        assert_eq!(config["identifier"], NOW);
    }

    #[test]
    fn all_comes_along_and_the_old_stays() {
        let home = tempfile::tempdir().unwrap();
        let (from, to) = homes(home.path());
        let had = (listing(&from.data).unwrap(), listing(&from.page).unwrap());
        assert!(is_due(&from, &to));
        bring(&from, &to).unwrap();
        assert_eq!(read(to.data.join("library/packages/a1/atlas.png")), "atlas");
        assert_eq!(read(to.data.join("site.json")), "site");
        assert!(to.data.join("library/trials").is_dir() && !to.data.join("ai-off").exists());
        assert_eq!(read(to.page.join("Default/x/localstorage.sqlite3-wal")), "a draft");
        assert_eq!((listing(&from.data).unwrap(), listing(&from.page).unwrap()), had, "nothing old is touched");
        assert_eq!((names(&home.path().join("data")), names(&home.path().join("page"))), (vec!["new".into(), "old".into()], vec!["new".into(), "old".into()]), "nothing is left lying");
        assert!(!is_due(&from, &to), "once");
    }

    #[test]
    fn a_library_there_already_is_left_alone() {
        let home = tempfile::tempdir().unwrap();
        let (from, to) = homes(home.path());
        write(to.data.join("library/figures.json"), "new work");
        assert!(!is_due(&from, &to));
        // And with nothing old there is nothing to do.
        fs::remove_dir_all(&from.data).unwrap();
        fs::remove_dir_all(&to.data).unwrap();
        assert!(!is_due(&from, &to));
    }

    #[test]
    fn one_that_was_cut_off_begins_anew() {
        let home = tempfile::tempdir().unwrap();
        let (from, to) = homes(home.path());
        // Stopped while copying, and stopped just before the last step: half a copy aside, the page's there already.
        write(home.path().join("data/new.coming/library/figures.json"), "ha");
        write(home.path().join("data/new.coming/library/gone.json"), "of another time");
        write(to.page.join("Default/salt"), "earlier");
        write(to.data.join("site.json"), "earlier");
        assert!(is_due(&from, &to));
        bring(&from, &to).unwrap();
        assert_eq!(read(to.data.join("library/figures.json")), "her");
        assert!(!to.data.join("library/gone.json").exists());
        assert_eq!((read(to.page.join("Default/salt")), read(to.data.join("site.json"))), ("salt".into(), "site".into()));
        // What was there is not thrown away either.
        assert_eq!((read(home.path().join("page/new.aside-1/Default/salt")), read(to.data.join("site.json.aside-1"))), ("earlier".into(), "earlier".into()));
    }

    #[cfg(unix)]
    #[test]
    fn what_cannot_all_be_copied_is_not_begun() {
        use std::os::unix::fs::PermissionsExt;
        let home = tempfile::tempdir().unwrap();
        let (from, to) = homes(home.path());
        let shut = from.page.join("Default/x/localstorage.sqlite3-wal");
        fs::set_permissions(&shut, fs::Permissions::from_mode(0o000)).unwrap();
        assert!(bring(&from, &to).is_err());
        assert!(!to.data.exists() && !to.page.exists() && is_due(&from, &to), "as if never tried");
        assert_eq!((names(&home.path().join("data")), names(&home.path().join("page"))), (vec!["old".to_string()], vec!["old".to_string()]));
        fs::set_permissions(&shut, fs::Permissions::from_mode(0o600)).unwrap();
        bring(&from, &to).unwrap();
        assert_eq!(read(to.page.join("Default/x/localstorage.sqlite3-wal")), "a draft");
    }

    #[test]
    fn what_is_being_written_is_waited_for() {
        let home = tempfile::tempdir().unwrap();
        let (from, to) = homes(home.path());
        let draft = from.page.join("Default/x/localstorage.sqlite3-wal");
        let writing = std::thread::spawn({
            let draft = draft.clone();
            move || {
                for at in 0..60 {
                    fs::write(&draft, format!("{}{at}", "a draft ".repeat(at))).unwrap();
                    std::thread::sleep(std::time::Duration::from_millis(10));
                }
            }
        });
        bring(&from, &to).unwrap();
        writing.join().unwrap();
        // Whole, as it was at one time or another.
        let copied = read(to.page.join("Default/x/localstorage.sqlite3-wal"));
        assert!(copied == "a draft" || (0..60).any(|at| copied == format!("{}{at}", "a draft ".repeat(at))), "{copied}");
    }
}
