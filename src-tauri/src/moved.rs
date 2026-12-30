//! What was made under the studio's old name comes along to the new one. The folders the system keeps for an app are
//! called by its identifier, and that changed with the name: the first start under the new one copies them, before
//! any window. Nothing old is changed or taken away, and nothing new is written over. Only on a Mac: the studio was
//! never handed out for anything else under its old name.

use std::fs;
use std::io::{Error, ErrorKind, Result};
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

const NOW: &str = "app.anivata.charamove-studio";
const BEFORE: &str = "you.myriad.figure-studio";

/// What this very app was called by before: one built to be tried has an ending of its own, and had it then too.
pub fn before(identifier: &str) -> Option<String> {
    identifier.strip_prefix(NOW).map(|ending| format!("{BEFORE}{ending}"))
}

/// Where an app's things are.
struct Places {
    /// The library in its folder, and beside it whether AIs are let in.
    data: PathBuf,
    /// What the page has kept: drafts not saved, above all.
    page: PathBuf,
}

const LIBRARY: &str = "library";
const BESIDE: [&str; 1] = ["ai-off"];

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

/// Of the library, what is emptied at every start (library.rs).
const EMPTIED: [&str; 6] = ["trials", "looks", "grounds", "cuts", "site", "bundle-frames"];

/// How long what is copied has to stand still: an app that was just closed may be writing its last.
const STILL: Duration = Duration::from_secs(1);

/// `error`, saying where: the user can do something about that one file.
fn at(path: &Path) -> impl FnOnce(Error) -> Error + '_ {
    move |error| Error::new(error.kind(), format!("{}: {error}", path.display()))
}

/// Whether there is something at `path`. That it cannot be told is not a no.
fn is_there(path: &Path) -> Result<bool> {
    match fs::symlink_metadata(path) {
        Ok(_) => Ok(true),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(false),
        Err(error) => Err(at(path)(error)),
    }
}

/// All that is in the folder `dir`: how long each is, and when it was written.
type Listing = Vec<(PathBuf, Option<(u64, SystemTime)>)>;

fn listing(dir: &Path) -> Result<Listing> {
    fn walk(root: &Path, dir: &Path, all: &mut Listing) -> Result<()> {
        for entry in fs::read_dir(dir).map_err(at(dir))? {
            let path = entry.map_err(at(dir))?.path();
            let name = path.strip_prefix(root).expect("within it").to_path_buf();
            if EMPTIED.iter().any(|emptied| name == Path::new(emptied)) {
                continue;
            }
            let about = match fs::metadata(&path) {
                // A link to nothing holds nothing.
                Err(error) if error.kind() == ErrorKind::NotFound && path.is_symlink() => continue,
                about => about.map_err(at(&path))?,
            };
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

/// Copies the folder `from`, where there is `all`, to `to`. Where the disk can, it takes no room.
fn copy(from: &Path, all: &Listing, to: &Path) -> Result<()> {
    clear(to)?;
    fs::create_dir_all(to).map_err(at(to))?;
    for (name, file) in all {
        let (from, to) = (from.join(name), to.join(name));
        if file.is_some() { fs::copy(&from, &to).map(drop).map_err(at(&from))? } else { fs::create_dir(&to).map_err(at(&to))? }
    }
    let sizes = |all: &Listing| all.iter().map(|(name, file)| (name.clone(), file.map(|(length, _)| length))).collect::<Vec<_>>();
    if sizes(&listing(to)?) == sizes(all) { Ok(()) } else { Err(Error::new(ErrorKind::ResourceBusy, "it is still being written")) }
}

fn clear(dir: &Path) -> Result<()> {
    match fs::remove_dir_all(dir) {
        Err(error) if error.kind() != ErrorKind::NotFound => Err(at(dir)(error)),
        _ => Ok(()),
    }
}

/// Puts `from` where `to` is. One there already is kept beside it.
fn put(from: &Path, to: &Path) -> Result<()> {
    if is_there(to)? {
        let mut aside = 1;
        while is_there(&beside(to, &format!(".aside-{aside}")))? {
            aside += 1;
        }
        fs::rename(to, beside(to, &format!(".aside-{aside}"))).map_err(at(to))?;
    }
    fs::rename(from, to).map_err(at(to))
}

/// Whether there is something to bring along. Once the new app has a library, never again: it is made at its first
/// start, and brought along last of all.
fn is_due(from: &Places, to: &Places) -> Result<bool> {
    Ok(!is_there(&to.data.join(LIBRARY))? && is_there(&from.data.join(LIBRARY))?)
}

/// Brings all along, or nothing: what is not whole stays aside, and the next time begins anew. False, and nothing
/// is brought: the old app `is_open`, or something was changed in it meanwhile.
fn bring(from: &Places, to: &Places, still: Duration, is_open: impl Fn() -> bool) -> Result<bool> {
    let (data, page) = (beside(&to.data, ".coming"), beside(&to.page, ".coming"));
    let brought = (|| {
        clear(&data)?;
        let library = from.data.join(LIBRARY);
        let paged = is_there(&from.page)?;
        // The page's own and the library's go together: a draft is saved out of the one into the other.
        let all = || Ok::<_, Error>((listing(&library)?, if paged { listing(&from.page)? } else { Listing::new() }));
        let had = all()?;
        // Gone or grown since it was listed: not to be told of, but begun again.
        let copied = |copied: Result<()>| match copied {
            Err(error) if matches!(error.kind(), ErrorKind::NotFound | ErrorKind::ResourceBusy) => Ok(false),
            copied => copied.map(|()| true),
        };
        if !copied(copy(&library, &had.0, &data.join(LIBRARY)))? {
            return Ok(false);
        }
        for name in BESIDE {
            let kept = from.data.join(name);
            if is_there(&kept)? {
                fs::copy(&kept, data.join(name)).map_err(at(&kept))?;
            }
        }
        if paged && !copied(copy(&from.page, &had.1, &page))? {
            return Ok(false);
        }
        std::thread::sleep(still);
        if is_open() || all()? != had {
            return Ok(false);
        }
        fs::create_dir_all(&to.data).map_err(at(&to.data))?;
        if paged {
            put(&page, &to.page)?;
        }
        for name in BESIDE {
            if is_there(&data.join(name))? {
                put(&data.join(name), &to.data.join(name))?;
            }
        }
        // With this it is done.
        put(&data.join(LIBRARY), &to.data.join(LIBRARY)).map(|()| true)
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
    if matches!(is_due(&from, &to), Ok(false)) {
        return true;
    }
    let words = words();
    // Started twice at once, the second waits, and finds it done.
    let lock = fs::File::create(std::env::temp_dir().join(format!("{identifier}.coming")));
    if let Ok(lock) = &lock {
        let _ = lock.lock();
    }
    // Changed while it was copied, without being open: seen a few times over, that is something else.
    let mut again = 0;
    loop {
        let brought = is_due(&from, &to).and_then(|due| if !due { Ok(true) } else if is_open(&old) { Ok(false) } else { bring(&from, &to, STILL, || is_open(&old)) });
        let go_on = match brought {
            Ok(true) => return true,
            Ok(false) if is_open(&old) => ask(words.open, words.open_how, words.go_on, words.quit, || !waits_at(&old).exists()),
            Ok(false) if again < 5 => {
                again += 1;
                std::thread::sleep(STILL);
                true
            }
            Ok(false) => ask(words.failed, words.failed_how, words.again, words.quit, || false),
            Err(error) if matches!(error.kind(), ErrorKind::StorageFull | ErrorKind::QuotaExceeded) => ask(words.full, words.full_how, words.again, words.quit, || false),
            Err(error) => ask(words.failed, &format!("{}\n\n{error}", words.failed_how), words.again, words.quit, || false),
        };
        if !go_on {
            return false;
        }
    }
}

/// Where the app called `identifier` waits for a second start of its own (tauri-plugin-single-instance): there while
/// it is open, and after it was killed.
#[cfg(target_os = "macos")]
fn waits_at(identifier: &str) -> PathBuf {
    PathBuf::from(format!("/tmp/{}_si.sock", identifier.replace(['.', '-'], "_")))
}

/// Whether it is open. It comes to the front by this.
#[cfg(target_os = "macos")]
fn is_open(identifier: &str) -> bool {
    std::os::unix::net::UnixStream::connect(waits_at(identifier)).is_ok()
}

/// Asking before there is an app to ask with: a window of the system's own.
#[cfg(target_os = "macos")]
mod asking {
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::time::Duration;

    use objc2_core_foundation::{
        CFDictionary, CFLocale, CFOptionFlags, CFRetained, CFString, CFUserNotification, kCFUserNotificationAlertHeaderKey, kCFUserNotificationAlertMessageKey,
        kCFUserNotificationAlternateButtonTitleKey, kCFUserNotificationDefaultButtonTitleKey,
    };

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
        open_how: "Charamove Studio 是它的新名字。要把你的作品和没存的改动带过来，得先退出旧版，免得漏掉最后几步。退出以后这里会自己继续，旧版里的东西也原样留着。",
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
        open_how: "Charamove Studio は Figure Studio の新しい名前です。作品と保存していない変更を引き継ぐ前に、最後の操作が抜けないよう旧版を終了してください。終了すると自動で続きます。旧版の中身はそのまま残ります。",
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
        open_how: "Charamove Studio is its new name. Before your figures, films and unsaved changes are brought over, quit the old one, so that nothing you did last is missed. This goes on by itself once you have. Everything in the old one stays as it is.",
        full: "There is not enough room on the disk to bring your work over",
        full_how: "Make some room and try again. Everything in the old Figure Studio is still as it was.",
        failed: "Your work has not been brought over yet",
        failed_how: "Something went wrong while bringing it over from the old Figure Studio. Everything there is still as it was.",
        go_on: "I Quit It, Go On",
        again: "Try Again",
        quit: "Later",
    };
    const KO: Words = Words {
        open: "먼저 이전 버전의 Figure Studio를 종료하세요",
        open_how: "Charamove Studio는 Figure Studio의 새 이름입니다. 작품과 저장하지 않은 변경 사항을 가져오기 전에, 마지막 작업이 빠지지 않도록 이전 버전을 종료하세요. 종료하면 자동으로 계속됩니다. 이전 버전의 내용은 그대로 남습니다.",
        full: "디스크 공간이 부족하여 작품을 아직 가져오지 못했습니다",
        full_how: "공간을 확보한 뒤 다시 시도하세요. 이전 버전의 Figure Studio에 있는 작품은 그대로 남아 있습니다.",
        failed: "작품을 아직 가져오지 못했습니다",
        failed_how: "이전 버전의 Figure Studio에서 작품을 가져오는 중 오류가 발생했습니다. 이전 버전의 작품은 그대로 남아 있습니다.",
        go_on: "종료했습니다, 계속",
        again: "다시 시도",
        quit: "나중에",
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
            Some(language) if language.split('-').next() == Some("ko") => &KO,
            _ => &ZH,
        }
    }

    /// A window of the system's, to be closed by another thread than the one that waits for its answer.
    struct Window(CFRetained<CFUserNotification>);

    // SAFETY: closing it sends a message to the system, with what was set when it was made.
    unsafe impl Sync for Window {}

    impl Window {
        fn close(&self) {
            self.0.cancel();
        }
    }

    /// Whether the user goes on, and does not leave it. It is as good as said once `settled`, looked at twice a second.
    pub fn ask(title: &str, text: &str, go_on: &str, leave: &str, settled: impl Fn() -> bool + Sync) -> bool {
        // SAFETY: these are the system's own, there as long as the program is.
        let keys = unsafe { [kCFUserNotificationAlertHeaderKey, kCFUserNotificationAlertMessageKey, kCFUserNotificationDefaultButtonTitleKey, kCFUserNotificationAlternateButtonTitleKey] };
        let [Some(a), Some(b), Some(c), Some(d)] = keys else { return false };
        let says = [title, text, go_on, leave].map(CFString::from_str);
        let says = CFDictionary::<CFString, CFString>::from_slices(&[a, b, c, d], &[&says[0], &says[1], &says[2], &says[3]]);
        let mut error = 0;
        // SAFETY: the keys and what they hold are of the kinds it asks for, and `error` outlives the call. 1 is a caution.
        let window = unsafe { CFUserNotification::new(None, 0.0, 1, &mut error, Some(says.as_opaque())) };
        let Some(window) = window.filter(|_| error == 0).map(Window) else { return false };
        let (answered, gone) = (AtomicBool::new(false), AtomicBool::new(false));
        std::thread::scope(|scope| {
            scope.spawn(|| {
                while !answered.load(Ordering::SeqCst) {
                    std::thread::sleep(Duration::from_millis(500));
                    if settled() {
                        gone.store(true, Ordering::SeqCst);
                        window.close();
                        return;
                    }
                }
            });
            let mut answer: CFOptionFlags = 0;
            // Asked for once only, without end: one that ran out of time gives no answer afterwards.
            // SAFETY: `answer` outlives the call.
            let failed = unsafe { window.0.receive_response(0.0, &mut answer) } != 0;
            answered.store(true, Ordering::SeqCst);
            // Its lowest two bits say which button: 0 goes on, 1 leaves it, though the old one was closed that moment.
            let said = if failed { 3 } else { answer & 3 };
            said == 0 || (said != 1 && gone.load(Ordering::SeqCst))
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SOON: Duration = Duration::from_millis(5);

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
        write(from.data.join("ai-off"), "off");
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
        assert!(is_due(&from, &to).unwrap());
        assert!(bring(&from, &to, SOON, || false).unwrap());
        assert_eq!(read(to.data.join("library/packages/a1/atlas.png")), "atlas");
        assert_eq!(read(to.data.join("ai-off")), "off");
        assert!(!to.data.join("library/trials").exists());
        assert_eq!(read(to.page.join("Default/x/localstorage.sqlite3-wal")), "a draft");
        assert_eq!((listing(&from.data).unwrap(), listing(&from.page).unwrap()), had, "nothing old is touched");
        assert_eq!((names(&home.path().join("data")), names(&home.path().join("page"))), (vec!["new".into(), "old".into()], vec!["new".into(), "old".into()]), "nothing is left lying");
        assert!(!is_due(&from, &to).unwrap(), "once");
    }

    #[test]
    fn a_library_there_already_is_left_alone() {
        let home = tempfile::tempdir().unwrap();
        let (from, to) = homes(home.path());
        write(to.data.join("library/figures.json"), "new work");
        assert!(!is_due(&from, &to).unwrap());
        // And with nothing old there is nothing to do.
        fs::remove_dir_all(&from.data).unwrap();
        fs::remove_dir_all(&to.data).unwrap();
        assert!(!is_due(&from, &to).unwrap());
    }

    #[test]
    fn one_that_was_cut_off_begins_anew() {
        let home = tempfile::tempdir().unwrap();
        let (from, to) = homes(home.path());
        // Stopped while copying, and stopped just before the last step: half a copy aside, the page's there already.
        write(home.path().join("data/new.coming/library/figures.json"), "ha");
        write(home.path().join("data/new.coming/library/gone.json"), "of another time");
        write(to.page.join("Default/salt"), "earlier");
        write(to.data.join("ai-off"), "earlier");
        assert!(is_due(&from, &to).unwrap());
        assert!(bring(&from, &to, SOON, || false).unwrap());
        assert_eq!(read(to.data.join("library/figures.json")), "her");
        assert!(!to.data.join("library/gone.json").exists());
        assert_eq!((read(to.page.join("Default/salt")), read(to.data.join("ai-off"))), ("salt".into(), "off".into()));
        // What was there is not thrown away either.
        assert_eq!((read(home.path().join("page/new.aside-1/Default/salt")), read(to.data.join("ai-off.aside-1"))), ("earlier".into(), "earlier".into()));
    }

    #[cfg(unix)]
    #[test]
    fn what_cannot_all_be_copied_is_not_begun() {
        use std::os::unix::fs::PermissionsExt;
        let home = tempfile::tempdir().unwrap();
        let (from, to) = homes(home.path());
        let shut = from.page.join("Default/x/localstorage.sqlite3-wal");
        fs::set_permissions(&shut, fs::Permissions::from_mode(0o000)).unwrap();
        let told = bring(&from, &to, SOON, || false).unwrap_err().to_string();
        assert!(told.contains("localstorage.sqlite3-wal"), "{told}");
        assert!(!to.data.exists() && !to.page.exists() && is_due(&from, &to).unwrap(), "as if never tried");
        assert_eq!((names(&home.path().join("data")), names(&home.path().join("page"))), (vec!["old".to_string()], vec!["old".to_string()]));
        fs::set_permissions(&shut, fs::Permissions::from_mode(0o600)).unwrap();
        assert!(bring(&from, &to, SOON, || false).unwrap());
        assert_eq!(read(to.page.join("Default/x/localstorage.sqlite3-wal")), "a draft");
    }

    #[cfg(unix)]
    #[test]
    fn what_cannot_be_looked_at_is_not_taken_for_nothing() {
        use std::os::unix::fs::PermissionsExt;
        let home = tempfile::tempdir().unwrap();
        let (from, to) = homes(home.path());
        fs::set_permissions(&from.data, fs::Permissions::from_mode(0o000)).unwrap();
        assert!(is_due(&from, &to).is_err());
        fs::set_permissions(&from.data, fs::Permissions::from_mode(0o700)).unwrap();
        // The library on a disk that is not there just now.
        fs::rename(from.data.join(LIBRARY), home.path().join("away")).unwrap();
        std::os::unix::fs::symlink(home.path().join("disk/library"), from.data.join(LIBRARY)).unwrap();
        assert!(is_due(&from, &to).unwrap() && bring(&from, &to, SOON, || false).is_err() && !to.data.exists());
        fs::create_dir(home.path().join("disk")).unwrap();
        fs::rename(home.path().join("away"), home.path().join("disk/library")).unwrap();
        assert!(bring(&from, &to, SOON, || false).unwrap());
        assert_eq!(read(to.data.join("library/figures.json")), "her");
    }

    #[test]
    fn what_changes_meanwhile_is_not_half_taken() {
        let home = tempfile::tempdir().unwrap();
        let (from, to) = homes(home.path());
        // The old app opened while it goes on.
        assert!(!bring(&from, &to, SOON, || true).unwrap());
        // Or opened and closed again: a draft saved in it is out of the page's own and in the library.
        let saving = || {
            write(from.data.join("library/figures.json"), "her, saved");
            fs::remove_file(from.page.join("Default/x/localstorage.sqlite3-wal")).unwrap();
            false
        };
        assert!(!bring(&from, &to, SOON, saving).unwrap());
        assert!(!to.data.exists() && !to.page.exists() && is_due(&from, &to).unwrap());
        assert!(bring(&from, &to, SOON, || false).unwrap());
        assert_eq!(read(to.data.join("library/figures.json")), "her, saved");
    }
}
