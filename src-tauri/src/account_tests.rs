//! The account against a stand-in: a listener on this computer that answers each path as it is told to.

use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpListener;
use std::sync::Arc;

use super::*;

const TOKEN: &str = "mat_secret";

#[derive(Default)]
struct Memory {
    kept: Mutex<HashMap<String, String>>,
    closed: Mutex<bool>,
}

impl Secrets for Arc<Memory> {
    fn get(&self, slot: &str) -> Result<Option<String>, String> {
        Ok(self.kept.lock().unwrap().get(slot).cloned())
    }

    fn set(&self, slot: &str, key: &str) -> Result<(), String> {
        if *self.closed.lock().unwrap() {
            return Err("site-key-store".into());
        }
        self.kept.lock().unwrap().insert(slot.into(), key.into());
        Ok(())
    }

    fn forget(&self, slot: &str) {
        self.kept.lock().unwrap().remove(slot);
    }
}

/// What was asked: its line, whether the token came with it, and the body.
type Heard = (String, bool, Value);

struct Service {
    dir: tempfile::TempDir,
    account: Account,
    keys: Arc<Memory>,
    heard: Arc<Mutex<Vec<Heard>>>,
    says: Arc<Mutex<HashMap<&'static str, (u16, Value)>>>,
    package: Arc<Mutex<Option<Vec<u8>>>>,
    /// While it is held, the name is not answered.
    hold: Arc<Mutex<()>>,
}

impl Service {
    fn say(&self, what: &'static str, status: u16, answer: Value) {
        self.says.lock().unwrap().insert(what, (status, answer));
    }

    fn lines(&self) -> Vec<String> {
        self.heard.lock().unwrap().iter().map(|(line, ..)| line.clone()).collect()
    }

    /// Signed in, as Mira with 12 points.
    fn enter(&self) {
        self.account.begin().unwrap();
        self.say("token", 200, granted());
        assert_eq!(self.account.asked().unwrap(), Asked::In { known: mira() });
        self.heard.lock().unwrap().clear();
    }
}

fn granted() -> Value {
    json!({ "status": "authorized", "access_token": TOKEN, "token_type": "Bearer", "scope": SCOPE, "expires_in": 28_800 })
}

fn mira() -> Known {
    Known { avatar_png: None, name: "Mira".into(), points: Some(12), ended: false }
}

fn service() -> Service {
    let dir = tempfile::tempdir().unwrap();
    let keys = Arc::new(Memory::default());
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let mut account = Account::new(dir.path().join("account.json"), Box::new(Arc::clone(&keys)));
    account.home = format!("http://{}", listener.local_addr().unwrap());
    let heard: Arc<Mutex<Vec<Heard>>> = Arc::default();
    let says = Arc::new(Mutex::new(HashMap::from([
        ("device", (200, json!({ "device_code": "long", "user_code": "ABCD-2345", "verification_uri": format!("{}/connect", account.home), "expires_in": 600, "interval": 5 }))),
        ("token", (200, json!({ "status": "authorization_pending" }))),
        ("profile", (200, json!({ "user_id": "u", "display_name": " Mira ", "client_id": CLIENT, "scope": SCOPE }))),
        ("points", (200, json!({ "points": 12 }))),
        ("logout", (204, Value::Null)),
    ])));
    let hold: Arc<Mutex<()>> = Arc::default();
    let package: Arc<Mutex<Option<Vec<u8>>>> = Arc::default();
    let binary = Arc::clone(&package);
    let (hears, answers, holds) = (Arc::clone(&heard), Arc::clone(&says), Arc::clone(&hold));
    std::thread::spawn(move || {
        for mut stream in listener.incoming().flatten() {
            let mut reader = BufReader::new(stream.try_clone().unwrap());
            let mut line = String::new();
            reader.read_line(&mut line).unwrap();
            let mut headers = String::new();
            loop {
                let mut header = String::new();
                reader.read_line(&mut header).unwrap();
                if header.trim().is_empty() {
                    break;
                }
                headers.push_str(&header);
            }
            let length = headers.lines().find_map(|header| header.to_lowercase().strip_prefix("content-length: ").map(str::to_owned)).map_or(0, |length| length.trim().parse().unwrap());
            let mut body = vec![0; length];
            reader.read_exact(&mut body).unwrap();
            let line = line.trim().trim_end_matches(" HTTP/1.1").replace("/v1/auth/apps/", "");
            let what = line.split(' ').nth(1).unwrap().to_owned();
            hears.lock().unwrap().push((line, headers.contains(&format!("Bearer {TOKEN}")), serde_json::from_slice(&body).unwrap_or(Value::Null)));
            if what == "profile" {
                drop(holds.lock().unwrap());
            }
            if what == RECEIVE && let Some(reply) = binary.lock().unwrap().take() {
                let _ = stream.write_all(&reply);
                continue;
            }
            let (status, answer) = answers.lock().unwrap()[what.as_str()].clone();
            let answer = if status == 204 { String::new() } else { answer.to_string() };
            write!(stream, "HTTP/1.1 {status} Any\r\nlocation: /v1/auth/apps/points\r\ncontent-type: application/json\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{answer}", answer.len()).unwrap();
        }
    });
    Service { dir, account, keys, heard, says, package, hold }
}

const TRANSFER: &str = "xfr_abcdefghijklmnopqrstuvwxyz";
const RECEIVE: &str = "handoff/xfr_abcdefghijklmnopqrstuvwxyz/receive";
const JOB: &str = "0123456789abcdef0123456789abcdef";

fn pending() -> Value {
    let expires = chrono::DateTime::from_timestamp((now() + 240) as i64, 0).unwrap().to_rfc3339();
    json!({"pending":{"transfer_id":TRANSFER,"job_id":JOB,"expires_at":expires}})
}

fn raw(headers: &str, data: &[u8]) -> Vec<u8> {
    let mut reply = format!("HTTP/1.1 200 OK\r\n{headers}\r\nconnection: close\r\n\r\n").into_bytes();
    reply.extend_from_slice(data);
    reply
}

#[test]
fn a_handoff_needs_a_current_sign_in_and_an_explicit_matching_confirmation() {
    let service = service();
    let account = &service.account;
    let library = crate::library::Library::open(service.dir.path().join("library")).unwrap();
    assert_eq!(account.handoff().unwrap_err(), "account-ended");
    assert!(service.lines().is_empty());
    service.enter();
    service.say("handoff", 200, json!({"pending":null, "session_hint":"a1b2c3"}));
    let inbox = account.handoff().unwrap();
    assert!(inbox.pending.is_none());
    assert_eq!(inbox.session_hint.as_deref(), Some("a1b2c3"));
    service.say("handoff", 200, pending());
    let inbox = account.handoff().unwrap();
    assert!(inbox.session_hint.is_none());
    let selection = inbox.pending.unwrap();
    assert!(!serde_json::to_string(&selection).unwrap().contains(TRANSFER));
    let mut different = serde_json::to_value(&selection).unwrap();
    different["job_id"] = json!("0".repeat(32));
    let other = serde_json::from_value(different).unwrap();
    assert_eq!(account.receive(&library, other).unwrap_err(), "account-transfer-gone");
    assert_eq!(service.lines(), ["GET handoff", "GET handoff"]);
    account.leave().unwrap();
    service.enter();
    assert_eq!(account.receive(&library, selection).unwrap_err(), "account-transfer-gone");
    assert!(service.lines().is_empty());
}

#[test]
fn a_handoff_is_imported_as_a_real_local_figure_once() {
    let service = service();
    let account = &service.account;
    let library = crate::library::Library::open(service.dir.path().join("library")).unwrap();
    let source = service.dir.path().join("source");
    crate::library::tests::package(&source);
    let manifest = fs::read(source.join("manifest.json")).unwrap();
    let atlas = fs::read(source.join("atlas.png")).unwrap();
    let mut bytes = std::io::Cursor::new(Vec::new());
    crate::chara_file::write(&mut bytes, &manifest, &atlas).unwrap();
    let bytes = bytes.into_inner();
    service.enter();
    let mut answer = pending();
    answer["session_hint"] = json!("a1b2c3");
    service.say("handoff", 200, answer);
    let inbox = account.handoff().unwrap();
    assert_eq!(inbox.session_hint.as_deref(), Some("a1b2c3"));
    let selection = inbox.pending.unwrap();
    *service.package.lock().unwrap() = Some(raw(&format!("content-type: application/octet-stream\r\ncontent-length: {}", bytes.len()), &bytes));
    let figure = account.receive(&library, selection.clone()).unwrap();
    assert_eq!(figure.name, "Anivata 012345678");
    assert_eq!(library.figures().unwrap(), std::slice::from_ref(&figure));
    assert_eq!(library.manifest(figure.current()).unwrap(), manifest);
    assert_eq!(library.atlas(figure.current()).unwrap(), atlas);
    assert_eq!(account.receive(&library, selection).unwrap_err(), "account-transfer-gone");
    assert_eq!(service.heard.lock().unwrap()[..], [("GET handoff".into(), true, Value::Null), (format!("POST {RECEIVE}"), true, Value::Null)]);
    assert_eq!(fs::read_dir(service.dir.path()).unwrap().count(), 3, "only source, account and library remain");
}

#[test]
fn a_handoff_rejects_bad_identifiers_deadlines_and_replies_without_following_redirects() {
    let service = service();
    let account = &service.account;
    let library = crate::library::Library::open(service.dir.path().join("library")).unwrap();
    service.enter();
    for (field, value) in [
        ("transfer_id", "../profile"),
        ("transfer_id", "xfr_abcdefghijklmnopqrstuvwxy/"),
        ("job_id", "not a job"),
        ("expires_at", "now"),
        ("expires_at", "2100-10-01T12:00:00Z"),
    ] {
        let mut answer = pending();
        answer["pending"][field] = json!(value);
        service.say("handoff", 200, answer);
        assert_eq!(account.handoff().unwrap_err(), "account-answer");
    }
    let mut past = pending();
    past["pending"]["expires_at"] = json!("2020-01-01T00:00:00Z");
    service.say("handoff", 200, past);
    assert_eq!(account.handoff().unwrap_err(), "account-transfer-gone");
    service.say("handoff", 404, Value::Null);
    assert_eq!(account.handoff().unwrap_err(), "account-transfer-unavailable");
    service.say("handoff", 200, json!({"pending":null,"session_hint":"ses_full_session"}));
    assert!(account.handoff().unwrap().session_hint.is_none());
    service.say("handoff", 302, Value::Null);
    assert_eq!(account.handoff().unwrap_err(), "account-refused 302");
    service.say("handoff", 200, pending());
    for (status, why) in [(302, "account-refused 302"), (404, "account-transfer-gone"), (401, "account-ended")] {
        service.say(RECEIVE, status, Value::Null);
        let show = account.handoff().unwrap().pending.unwrap();
        assert_eq!(account.receive(&library, show).unwrap_err(), why);
    }
    assert!(service.keys.kept.lock().unwrap().is_empty());
    assert!(account.known().unwrap().ended);
    assert!(service.lines().iter().all(|line| line.contains("handoff")));
    assert!(library.figures().unwrap().is_empty());
}

#[test]
fn a_handoff_needs_a_bounded_complete_package_before_import() {
    let service = service();
    let account = &service.account;
    let library = crate::library::Library::open(service.dir.path().join("library")).unwrap();
    service.enter();
    service.say("handoff", 200, pending());
    for headers in [
        "content-type: application/octet-stream",
        "content-type: application/json\r\ncontent-length: 3",
        "content-type: application/octet-stream\r\ncontent-length: 0",
        "content-type: application/octet-stream\r\ncontent-length: 268435457",
        "content-type: application/octet-stream\r\ncontent-length: 10",
        "content-type: application/octet-stream\r\ncontent-length: 3",
    ] {
        *service.package.lock().unwrap() = Some(raw(headers, b"bad"));
        let show = account.handoff().unwrap().pending.unwrap();
        let why = account.receive(&library, show).unwrap_err();
        assert!(why.starts_with("account-transfer-"), "{why}");
    }
    assert!(library.figures().unwrap().is_empty());
    service.say("handoff", 401, Value::Null);
    assert_eq!(account.handoff().unwrap_err(), "account-ended");
    assert!(account.known().unwrap().ended);
    assert!(service.keys.kept.lock().unwrap().is_empty());
}

#[test]
fn signing_in_waits_for_the_user_and_keeps_the_token_out_of_the_file() {
    let service = service();
    assert!(service.account.known().is_none());
    let begun = service.account.begin().unwrap();
    assert_eq!((begun.code.as_str(), begun.wait), ("ABCD-2345", 5));
    assert_eq!(service.account.asked().unwrap(), Asked::Waiting { wait: 5 });
    service.say("token", 200, json!({ "status": "slow_down" }));
    assert_eq!(service.account.asked().unwrap(), Asked::Waiting { wait: 10 });
    // The network or the service being away for a moment does not end it, nor slow it down for good.
    for _ in 0..2 {
        service.say("token", 503, json!({}));
        assert_eq!(service.account.asked().unwrap(), Asked::Waiting { wait: 15 });
    }
    service.say("token", 200, json!({ "status": "authorization_pending" }));
    assert_eq!(service.account.asked().unwrap(), Asked::Waiting { wait: 10 });
    service.say("token", 200, granted());
    assert_eq!(service.account.asked().unwrap(), Asked::In { known: mira() });
    assert_eq!(service.account.known(), Some(mira()));
    assert_eq!(service.keys.kept.lock().unwrap().get(SLOT).map(String::as_str), Some(TOKEN));
    assert!(!fs::read_to_string(service.dir.path().join("account.json")).unwrap().contains(TOKEN));
    let heard = service.heard.lock().unwrap();
    assert_eq!(heard[0], ("POST device".into(), false, json!({ "client_id": CLIENT, "scope": SCOPE })));
    assert_eq!(heard[1], ("POST token".into(), false, json!({ "client_id": CLIENT, "device_code": "long" })));
    assert_eq!(heard[heard.len() - 2..], [("GET profile".into(), true, Value::Null), ("GET points".into(), true, Value::Null)]);
    drop(heard);
    // It is used up.
    assert_eq!(service.account.asked().unwrap_err(), "account-stopped");
}

#[test]
fn a_code_refused_or_run_out_ends_the_wait() {
    for (status, why) in [("access_denied", "account-denied"), ("expired_token", "account-code-ended"), ("odd", "account-answer")] {
        let service = service();
        service.account.begin().unwrap();
        service.say("token", 200, json!({ "status": status }));
        assert_eq!(service.account.asked().unwrap_err(), why);
        assert_eq!(service.account.asked().unwrap_err(), "account-stopped");
    }
    let service = service();
    service.account.begin().unwrap();
    // Asked again as it runs out, not long after.
    service.account.trying.lock().unwrap().as_mut().unwrap().until = Instant::now() + Duration::from_millis(1500);
    assert!(matches!(service.account.asked().unwrap(), Asked::Waiting { wait: 1 | 2 }));
    service.account.trying.lock().unwrap().as_mut().unwrap().until = Instant::now();
    assert_eq!(service.account.asked().unwrap_err(), "account-code-ended");
    assert_eq!(service.lines(), ["POST device", "POST token"]);
}

#[test]
fn a_page_elsewhere_or_a_strange_code_is_not_shown() {
    let service = service();
    let good = service.says.lock().unwrap()["device"].1.clone();
    for (field, wrong) in [("verification_uri", json!("https://elsewhere.example/connect")), ("user_code", json!("<b>ABCD")), ("device_code", json!("a b")), ("expires_in", json!(0)), ("interval", json!(-1))] {
        let mut answer = good.clone();
        answer[field] = wrong;
        service.say("device", 200, answer);
        assert_eq!(service.account.begin().unwrap_err(), "account-answer", "{field}");
        assert_eq!(service.account.asked().unwrap_err(), "account-stopped");
    }
}

#[test]
fn what_cannot_be_kept_is_signed_out_of_at_once() {
    let service = service();
    service.account.begin().unwrap();
    service.say("token", 200, granted());
    *service.keys.closed.lock().unwrap() = true;
    assert_eq!(service.account.asked().unwrap_err(), "account-key-store");
    assert!(service.account.known().is_none());
    assert_eq!(service.heard.lock().unwrap().last().unwrap(), &("POST logout".into(), true, Value::Null));

    // Nor when the file cannot be written.
    let mut service = self::service();
    service.account.file = service.dir.path().into();
    service.account.begin().unwrap();
    service.say("token", 200, granted());
    service.account.asked().unwrap_err();
    assert!(service.keys.kept.lock().unwrap().is_empty());
    assert_eq!(service.lines().last().unwrap(), "POST logout");
}

#[test]
fn one_given_up_while_it_is_being_kept_is_undone() {
    for before in [None, Some(Kept { avatar_granted: true, name: "Old".into(), points: None, until: 0 })] {
        let service = service();
        let was = before.map(|before| service.account.keep(&before).unwrap());
        service.account.begin().unwrap();
        service.say("token", 200, granted());
        let holding = service.hold.lock().unwrap();
        std::thread::scope(|scope| {
            let asking = scope.spawn(|| service.account.asked());
            let started = Instant::now();
            while service.lines().last().unwrap() != "GET profile" {
                assert!(started.elapsed() < Duration::from_secs(10));
                std::thread::sleep(Duration::from_millis(5));
            }
            service.account.stop();
            drop(holding);
            assert_eq!(asking.join().unwrap().unwrap_err(), "account-stopped");
        });
        assert_eq!(service.account.known(), was);
        assert!(service.keys.kept.lock().unwrap().is_empty());
        assert_eq!(service.heard.lock().unwrap().last().unwrap(), &("POST logout".into(), true, Value::Null));
    }
}

#[test]
fn the_token_does_not_follow_to_another_address() {
    let service = service();
    service.enter();
    service.say("profile", 302, json!({}));
    assert_eq!(service.account.look().unwrap_err(), "account-refused 302");
    assert_eq!(service.lines(), ["GET profile"]);
}

#[test]
fn one_allowed_after_it_was_given_up_is_not_taken() {
    let service = service();
    service.account.begin().unwrap();
    let trying = service.account.trying.lock().unwrap().clone().unwrap();
    service.account.stop();
    assert_eq!(service.account.enter(&trying, &granted()).unwrap_err(), "account-stopped");
    assert!(service.account.known().is_none() && service.keys.kept.lock().unwrap().is_empty());
    assert_eq!(service.lines().last().unwrap(), "POST logout");
}

#[test]
fn a_name_that_cannot_be_read_yet_is_read_later() {
    let service = service();
    service.account.begin().unwrap();
    service.say("token", 200, granted());
    service.say("profile", 500, json!({}));
    assert_eq!(service.account.asked().unwrap(), Asked::In { known: Known { avatar_png: None, name: String::new(), points: None, ended: false } });
    assert_eq!(service.account.look().unwrap_err(), "account-down");
    service.say("profile", 200, json!({ "user_id":"u", "display_name": "Mira", "client_id":CLIENT, "scope":SCOPE }));
    assert_eq!(service.account.look().unwrap(), Some(mira()));
}

#[test]
fn a_sign_in_that_ended_is_said_and_no_longer_asked_with() {
    let service = service();
    service.enter();
    service.say("profile", 401, json!({}));
    let ended = Some(Known { ended: true, ..mira() });
    assert_eq!(service.account.look().unwrap(), ended);
    assert!(service.keys.kept.lock().unwrap().is_empty());
    service.heard.lock().unwrap().clear();
    assert_eq!(service.account.look().unwrap(), ended);
    assert!(service.account.leave().unwrap());
    assert!(service.lines().is_empty() && service.account.known().is_none());

    // By the time alone.
    service.say("profile", 200, json!({ "user_id":"u", "display_name": "Mira", "client_id":CLIENT, "scope":SCOPE }));
    service.enter();
    service.account.keep(&Kept { avatar_granted: true, name: "Mira".into(), points: Some(12), until: now() }).unwrap();
    assert_eq!(service.account.look().unwrap(), ended);
    assert!(service.lines().is_empty());
}

#[test]
fn signing_out_forgets_it_here_even_when_the_service_is_away() {
    for (status, told) in [(204, true), (401, true), (503, false)] {
        let service = service();
        service.enter();
        service.say("logout", status, json!({}));
        assert_eq!(service.account.leave().unwrap(), told, "{status}");
        assert!(service.account.known().is_none() && service.keys.kept.lock().unwrap().is_empty());
        assert_eq!(service.heard.lock().unwrap()[..], [("POST logout".into(), true, Value::Null)]);
    }
    let service = service();
    assert!(service.account.leave().unwrap() && service.account.look().unwrap().is_none());
    assert!(service.lines().is_empty());
}

#[test]
fn only_the_active_public_code_can_open_the_fixed_browser_page() {
    let service = service();
    let account = &service.account;
    assert_eq!(account.page_url(Page::Account).unwrap(), "https://anivata.app/account");
    assert!(account.page_url(Page::Connect).is_err());
    account.begin().unwrap();
    assert_eq!(account.page_url(Page::Connect).unwrap(), "https://anivata.app/connect#app/charamove-studio/ABCD-2345");
    account.stop();
    assert!(account.page_url(Page::Connect).is_err());
}

#[test]
fn the_grant_and_profile_must_belong_to_the_studio_before_points_are_read() {
    for (what, field, wrong) in [
        ("token", "expires_in", json!(SESSION_TTL + 1)),
        ("token", "scope", json!("profile")),
        ("profile", "scope", json!("profile")),
        ("profile", "client_id", json!("myriad-desktop")),
        ("profile", "user_id", Value::Null),
    ] {
        let service = service();
        service.account.begin().unwrap();
        service.say("token", 200, granted());
        let mut body = service.says.lock().unwrap()[what].1.clone();
        body[field] = wrong;
        service.say(what, 200, body);
        assert_eq!(service.account.asked().unwrap_err(), "account-answer", "{what}.{field}");
        assert!(service.account.known().is_none() && service.keys.kept.lock().unwrap().is_empty());
        assert!(!service.lines().iter().any(|line| line == "GET points"));
        assert_eq!(service.lines().last().unwrap(), "POST logout");
    }
}

#[test]
fn a_revoked_grant_cannot_finish_sign_in_or_restore_a_cached_identity() {
    let service = service();
    service.account.begin().unwrap();
    service.say("token", 200, granted());
    service.say("profile", 401, json!({}));
    assert_eq!(service.account.asked().unwrap_err(), "account-ended");
    assert!(service.account.known().is_none() && service.keys.kept.lock().unwrap().is_empty());
    service.say("profile", 200, json!({"user_id": "u", "display_name": "Mira", "client_id": CLIENT, "scope": SCOPE}));
    service.enter();
    service.say("profile", 200, json!({"user_id": "u", "display_name": "Mira", "client_id": CLIENT, "scope": "profile"}));
    assert!(service.account.look().unwrap().unwrap().ended);
    assert!(service.keys.kept.lock().unwrap().is_empty());
    assert_eq!(service.lines(), ["GET profile", "POST logout"]);
}

#[test]
fn avatars_follow_grants_and_do_not_persist_or_load_external_urls() {
    let service = service();
    service.enter();
    let image = "iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAAZklEQVR42u3QQREAAAQAMClkFURaLzmcPVZgkV3zWQgQIECAAAECBAgQIECAAAECBAgQIECAAAECBAgQIECAAAECBAgQIECAAAECBAgQIECAAAECBAgQIECAAAECBAgQIECAAAH3LUoNwfAImaUsAAAAAElFTkSuQmCC";
    let profile = |scope: &str, avatar: &str| json!({"user_id":"u", "display_name":"Mira", "client_id":CLIENT, "scope":scope, "avatar_png":avatar});
    service.say("profile", 200, profile(SCOPE, image));
    let fresh = service.account.look().unwrap().unwrap();
    assert_eq!(fresh.avatar_png.as_deref(), Some(image));
    assert_eq!(service.account.known().unwrap().avatar_png, None);
    service.say("profile", 200, profile(SCOPE, "https://example.invalid/picture"));
    assert_eq!(service.account.look().unwrap(), Some(mira()));
    let old = json!({"name":"Mira", "points":12, "until":now()+120});
    fs::write(&service.account.file, old.to_string()).unwrap();
    service.say("profile", 200, profile(OLD_SCOPE, image));
    assert_eq!(service.account.look().unwrap(), Some(mira()));
}
