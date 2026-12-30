//! The account against a stand-in: a listener on this computer that answers each path as it is told to.

use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpListener;
use std::sync::Arc;

use super::*;

const TOKEN: &str = "mat_abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
const REFRESH: &str = "mrt_abcde_-hijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
const NEXT: &str = "mrt_ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const SECOND: &str = "mat_ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

#[derive(Default)]
struct Memory {
    kept: Mutex<HashMap<String, String>>,
    closed: Mutex<bool>,
    locked: Mutex<bool>,
    /// How often it was to keep one.
    asked: Mutex<usize>,
}

impl Secrets for Arc<Memory> {
    fn get(&self, slot: &str) -> Result<Option<String>, String> {
        if *self.locked.lock().unwrap() {
            return Err("key-read".into());
        }
        Ok(self.kept.lock().unwrap().get(slot).cloned())
    }

    fn set(&self, slot: &str, key: &str) -> Result<(), String> {
        *self.asked.lock().unwrap() += 1;
        if *self.closed.lock().unwrap() {
            return Err("key-store".into());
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
    bearers: Arc<Mutex<Vec<String>>>,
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

    fn stay(&self) -> Known {
        self.account.begin().unwrap();
        self.say("token", 200, lasting(TOKEN, REFRESH));
        let Asked::In { known } = self.account.asked().unwrap() else { panic!() };
        self.heard.lock().unwrap().clear();
        self.bearers.lock().unwrap().clear();
        self.say("refresh", 200, lasting(SECOND, NEXT));
        known
    }

    fn restarted(&self) -> Account {
        let mut account = Account::new(self.account.file.clone(), Box::new(Arc::clone(&self.keys)));
        account.home.clone_from(&self.account.home);
        account
    }

    fn due(&self, until: u64) {
        let mut kept = self.account.kept().unwrap();
        kept.until = until;
        self.account.keep(&kept).unwrap();
    }
}

fn lasting(access: &str, refresh: &str) -> Value {
    json!({ "status":"authorized", "access_token":access, "token_type":"Bearer", "scope":SCOPE, "expires_in":3600,
        "refresh_token":refresh, "refresh_expires_in":7_776_000 })
}

fn granted() -> Value {
    json!({ "status": "authorized", "access_token": TOKEN, "token_type": "Bearer", "scope": SCOPE, "expires_in": 28_800 })
}

fn mira() -> Known {
    Known { job_access:JobAccess::Basic, avatar_png: None, name: "Mira".into(), points: Some(12), ended: false, mode: Mode::Short, renew_at: None }
}

fn service() -> Service {
    let dir = tempfile::tempdir().unwrap();
    let keys = Arc::new(Memory::default());
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let mut account = Account::new(dir.path().join("account.json"), Box::new(Arc::clone(&keys)));
    account.home = format!("http://{}", listener.local_addr().unwrap());
    let heard: Arc<Mutex<Vec<Heard>>> = Arc::default();
    let bearers: Arc<Mutex<Vec<String>>> = Arc::default();
    let auth = Arc::clone(&bearers);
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
            if let Some(key) = headers.lines().find_map(|s| s.split_once("Bearer ").map(|(_, key)| key.to_owned())) {
                auth.lock().unwrap().push(key);
            }
            hears.lock().unwrap().push((line, headers.contains(&format!("Bearer {TOKEN}")), serde_json::from_slice(&body).unwrap_or(Value::Null)));
            if what == "profile" {
                drop(holds.lock().unwrap());
            }
            if matches!(what.as_str(), RECEIVE | "refresh" | "jobs/0123456789abcdef0123456789abcdef/package") && let Some(reply) = binary.lock().unwrap().take() {
                let _ = stream.write_all(&reply);
                continue;
            }
            let (status, answer) = {
                let replies = answers.lock().unwrap();
                if what == "device" && replies.contains_key("old") && !String::from_utf8_lossy(&body).contains("keep_signed_in") {
                    replies["old"].clone()
                } else {
                    replies[what.as_str()].clone()
                }
            };
            let answer = if status == 204 { String::new() } else { answer.to_string() };
            write!(stream, "HTTP/1.1 {status} Any\r\nlocation: /v1/auth/apps/points\r\ncontent-type: application/json\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{answer}", answer.len()).unwrap();
        }
    });
    Service { dir, account, keys, heard, bearers, says, package, hold }
}

#[test]
fn earlier_services_and_approvals_keep_their_short_lifetime() {
    for rejection in [400, 422] {
        let service = service();
        let good = service.says.lock().unwrap()["device"].1.clone();
        service.say("device", rejection, Value::Null);
        service.say("old", 200, good);
        service.enter();
        assert!(service.keys.kept.lock().unwrap().is_empty());
        assert_eq!(service.account.known(), Some(mira()));
        assert!(service.restarted().known().unwrap().ended);
        assert!(service.lines().is_empty());
    }
    let service = service();
    service.say("device", 503, Value::Null);
    assert_eq!(service.account.begin().unwrap_err(), "account-down");
    assert_eq!(service.lines(), ["POST device"]);
}

#[test]
fn old_grants_migrate_to_memory_without_renewal_or_more_permissions() {
    let service = service();
    let mut account = service.restarted();
    account.home = HOME.to_owned();
    let until = now() + 120;
    fs::write(&account.file, json!({"name":"Mira", "points":12, "until":until}).to_string()).unwrap();
    service.keys.set(SLOT, TOKEN).unwrap();
    assert_eq!(account.known().unwrap().renew_at, Some(0));
    account.connected(|token, kept| {
        assert_eq!(token, TOKEN);
        assert_eq!(kept.until, until);
        assert!(!kept.avatar_granted);
        Ok(())
    }).unwrap();
    assert!(service.keys.kept.lock().unwrap().is_empty());
    assert_eq!(account.known(), Some(mira()));
    assert!(service.lines().is_empty());
}

#[test]
fn only_a_scoped_refresh_credential_survives_and_the_new_pair_replaces_it_on_startup() {
    let service = service();
    let initial = service.stay();
    assert_eq!(initial.mode, Mode::Saved);
    assert!(initial.renew_at.unwrap() >= now() + 3200);
    let account = service.restarted();
    let mut other = service.restarted();
    other.home.push_str("-other");
    assert_ne!(account.slot(), other.slot());
    assert!(account.slot().contains(CLIENT));
    assert_eq!(service.keys.get(&other.slot()).unwrap(), None);
    assert_eq!(service.keys.get(&account.slot()).unwrap().as_deref(), Some(REFRESH));
    assert_eq!(account.known().unwrap().renew_at, Some(0));
    let latest = account.look().unwrap().unwrap();
    assert_eq!((latest.mode, latest.ended), (Mode::Saved, false));
    assert_eq!(service.lines(), ["POST refresh", "GET profile", "GET points"]);
    assert_eq!(service.heard.lock().unwrap()[0].2, json!({"client_id":CLIENT, "refresh_token":REFRESH}));
    assert_eq!(&*service.bearers.lock().unwrap(), &[SECOND, SECOND]);
    assert_eq!(*service.keys.kept.lock().unwrap(), HashMap::from([(account.slot(), NEXT.to_owned())]));
    for data in [fs::read_to_string(&account.file).unwrap(), serde_json::to_string(&latest).unwrap()] {
        for secret in [TOKEN, REFRESH, SECOND, NEXT] {
            assert!(!data.contains(secret));
        }
    }
    assert!(account.leave().unwrap());
    assert_eq!(service.bearers.lock().unwrap().last().unwrap(), NEXT);
    assert!(account.known().is_none() && service.keys.kept.lock().unwrap().is_empty());
}

#[test]
fn an_unavailable_key_store_allows_renewal_in_memory_only() {
    for saved_at_first in [false, true] {
        let service = service();
        *service.keys.closed.lock().unwrap() = !saved_at_first;
        assert_eq!(service.stay().mode, if saved_at_first { Mode::Saved } else { Mode::Memory });
        *service.keys.closed.lock().unwrap() = true;
        service.due(now() + 60);
        let active = service.account.look().unwrap().unwrap();
        assert_eq!((active.ended, active.mode), (false, Mode::Memory));
        assert!(service.keys.kept.lock().unwrap().is_empty());
        assert!(service.restarted().known().unwrap().ended);
        assert_eq!(service.lines(), ["POST refresh", "GET profile", "GET points"]);
        // Once it did not take one it is left alone, until the next sign-in.
        assert_eq!(*service.keys.asked.lock().unwrap(), if saved_at_first { 2 } else { 1 });
        assert!(service.account.leave().unwrap());
        assert_eq!(service.bearers.lock().unwrap().last().unwrap(), NEXT);
        *service.keys.closed.lock().unwrap() = false;
        assert_eq!(service.stay().mode, Mode::Saved);
    }
}

#[test]
fn competing_reads_and_an_explicit_handoff_use_one_rotation() {
    let service = service();
    service.stay();
    service.due(now() + 120);
    service.say("handoff", 200, pending());
    std::thread::scope(|scope| {
        let a = scope.spawn(|| service.account.look().unwrap().unwrap());
        let b = scope.spawn(|| service.account.look().unwrap().unwrap());
        let c = scope.spawn(|| service.account.handoff().unwrap().pending);
        assert!(!a.join().unwrap().ended && !b.join().unwrap().ended);
        assert!(c.join().unwrap().is_some());
    });
    let lines = service.lines();
    assert_eq!(lines[0], "POST refresh");
    assert_eq!(lines.iter().filter(|s| *s == "POST refresh").count(), 1);
    assert_eq!(lines.iter().filter(|s| *s == "GET handoff").count(), 1);
    assert_eq!(&*service.bearers.lock().unwrap(), &[SECOND; 5]);
}

#[test]
fn a_locked_store_or_rate_limit_preserves_the_refresh_and_throttles_retry() {
    let service = service();
    service.stay();
    let account = service.restarted();
    *service.keys.locked.lock().unwrap() = true;
    assert_eq!(account.look().unwrap_err(), "account-key-read");
    assert!(service.lines().is_empty());
    *service.keys.locked.lock().unwrap() = false;
    service.say("refresh", 429, Value::Null);
    for _ in 0..2 {
        assert_eq!(account.look().unwrap_err(), "account-busy");
        assert_eq!(service.keys.get(&account.slot()).unwrap().as_deref(), Some(REFRESH));
    }
    assert_eq!(service.lines(), ["POST refresh"]);
    service.say("refresh", 200, lasting(SECOND, NEXT));
    let active = service.restarted().look().unwrap().unwrap();
    assert!(!active.ended);
    assert_eq!(service.lines(), ["POST refresh", "POST refresh", "GET profile", "GET points"]);
}

#[test]
fn losing_the_connection_before_sending_preserves_the_stored_grant() {
    let service = service();
    service.stay();
    let mut account = service.restarted();
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    account.home = format!("http://{}", listener.local_addr().unwrap());
    drop(listener);
    service.keys.set(&account.slot(), REFRESH).unwrap();
    assert_eq!(account.look().unwrap_err(), "account-unreachable");
    assert_eq!(account.known().unwrap().mode, Mode::Saved);
    assert_eq!(service.keys.get(&account.slot()).unwrap().as_deref(), Some(REFRESH));
}

#[test]
fn a_renewal_is_marked_only_once_there_is_a_connection_and_before_the_credential_goes_out() {
    let (mut done, mut buffer) = (0, [0; 8]);
    let mut before = || {
        done += 1;
        Ok(())
    };
    let mut body = session::Outgoing { bytes: std::io::Cursor::new(b"abc".to_vec()), before: &mut before, begun: false };
    assert!(!body.begun);
    assert_eq!((body.read(&mut buffer).unwrap(), body.read(&mut buffer).unwrap()), (3, 0));
    assert!(body.begun);
    assert_eq!(done, 1);
    // What cannot be marked does not go out.
    let mut before = || Err(std::io::Error::other("full"));
    let mut body = session::Outgoing { bytes: std::io::Cursor::new(b"abc".to_vec()), before: &mut before, begun: false };
    assert!(body.read(&mut buffer).is_err() && !body.begun && body.bytes.position() == 0);
}

#[test]
fn an_answer_that_is_not_understood_does_not_end_a_sign_in() {
    let service = service();
    service.stay();
    let good = service.says.lock().unwrap()["profile"].1.clone();
    for (what, answer) in [("profile", Value::Null), ("profile", json!({ "client_id": CLIENT, "scope": SCOPE, "user_id": "u", "display_name": "" })), ("points", json!({}))] {
        service.say("profile", 200, good.clone());
        service.say(what, 200, answer);
        assert_eq!(service.account.look().unwrap_err(), "account-answer");
        assert!(!service.account.known().unwrap().ended);
        assert_eq!(service.keys.get(&service.account.slot()).unwrap().as_deref(), Some(REFRESH));
    }
    assert!(!service.lines().iter().any(|line| line == "POST logout"));
}

#[test]
fn an_ambiguous_reply_never_replays_the_previous_credential_even_after_restart() {
    for status in [302, 503] {
        let service = service();
        service.stay();
        service.due(now() + 120);
        service.say("refresh", status, Value::Null);
        let current = service.account.look().unwrap().unwrap();
        assert_eq!((current.mode, current.ended), (Mode::Uncertain, false));
        assert!(service.account.look().unwrap().unwrap().renew_at.is_none());
        let restarted = service.restarted();
        assert!(restarted.look().unwrap().unwrap().ended);
        assert_eq!(service.lines(), ["POST refresh", "GET profile", "GET points", "GET profile", "GET points"]);
        assert!(restarted.leave().unwrap());
        assert_eq!(service.bearers.lock().unwrap().last().unwrap(), REFRESH);
    }
}

#[test]
fn a_revoked_or_expired_refresh_is_cleared_without_retrying_the_operation() {
    for expired in [false, true] {
        let service = service();
        service.stay();
        let account = service.restarted();
        if expired {
            let mut kept = account.kept().unwrap();
            kept.refresh_until = now();
            account.keep(&kept).unwrap();
        }
        service.say("refresh", 401, Value::Null);
        assert!(account.look().unwrap().unwrap().ended);
        assert!(account.look().unwrap().unwrap().ended);
        assert!(service.keys.kept.lock().unwrap().is_empty());
        if expired {
            assert!(service.lines().is_empty());
        } else {
            assert_eq!(service.lines(), ["POST refresh", "POST logout"]);
            assert_eq!(&*service.bearers.lock().unwrap(), &[REFRESH]);
        }
    }
}

#[test]
fn sign_out_before_restoration_uses_the_saved_credential_and_forgets_it_even_offline() {
    let service = service();
    service.stay();
    service.due(now() - 1);
    let account = service.restarted();
    service.say("logout", 503, Value::Null);
    assert!(!account.leave().unwrap());
    assert!(service.keys.kept.lock().unwrap().is_empty() && account.known().is_none());
    assert_eq!(service.lines(), ["POST logout"]);
    assert_eq!(&*service.bearers.lock().unwrap(), &[REFRESH]);
}

#[test]
fn malformed_or_non_rotated_grants_cannot_replace_a_session() {
    for (field, wrong) in [
        ("refresh_token", json!(REFRESH)),
        ("refresh_token", json!(TOKEN)),
        ("refresh_token", json!("mrt_invalid")),
        ("refresh_expires_in", json!(7_776_001)),
        ("refresh_expires_in", Value::Null),
        ("access_token", json!(REFRESH)),
        ("status", json!("waiting")),
        ("client_id", json!("myriad-desktop")),
        ("scope", json!(OLD_SCOPE)),
        ("scope", json!(format!("{SCOPE} jobs:generate"))),
        ("scope", json!(format!("{SCOPE} jobs:history"))),
        ("expires_in", json!(3601)),
    ] {
        let service = service();
        service.stay();
        let account = service.restarted();
        let mut grant = lasting(SECOND, NEXT);
        grant[field] = wrong;
        service.say("refresh", 200, grant);
        assert!(account.look().unwrap().unwrap().ended);
        assert!(service.keys.kept.lock().unwrap().is_empty());
        assert!(!service.lines().iter().any(|s| s.starts_with("GET")));
    }
}

#[test]
fn simultaneous_device_polls_can_commit_only_one_approval() {
    let service = service();
    service.account.begin().unwrap();
    service.say("token", 200, lasting(TOKEN, REFRESH));
    std::thread::scope(|scope| {
        let a = scope.spawn(|| service.account.asked());
        let b = scope.spawn(|| service.account.asked());
        let results = [a.join().unwrap(), b.join().unwrap()];
        assert_eq!(results.iter().filter(|result| matches!(result, Ok(Asked::In { .. }))).count(), 1);
        assert_eq!(results.iter().filter(|result| matches!(result, Err(why) if why == "account-stopped")).count(), 1);
    });
    assert_eq!(service.lines(), ["POST device", "POST token", "GET profile", "GET points"]);
}

#[test]
fn leaving_during_renewal_revokes_the_latest_pair_and_wins_over_the_in_flight_read() {
    let service = service();
    service.stay();
    service.due(now());
    let holding = service.hold.lock().unwrap();
    std::thread::scope(|scope| {
        let looking = scope.spawn(|| service.account.look());
        let started = Instant::now();
        while service.lines().last().is_none_or(|line| line != "GET profile") {
            assert!(started.elapsed() < Duration::from_secs(10));
            std::thread::sleep(Duration::from_millis(5));
        }
        let leaving = scope.spawn(|| service.account.leave());
        drop(holding);
        assert!(looking.join().unwrap().unwrap().is_some());
        assert!(leaving.join().unwrap().unwrap());
    });
    assert_eq!(service.lines(), ["POST refresh", "GET profile", "GET points", "POST logout"]);
    assert_eq!(&*service.bearers.lock().unwrap(), &[SECOND, SECOND, NEXT]);
    assert!(service.account.known().is_none() && service.keys.kept.lock().unwrap().is_empty());
}

#[test]
fn a_truncated_refresh_reply_after_startup_never_causes_another_rotation() {
    let service = service();
    service.stay();
    let account = service.restarted();
    *service.package.lock().unwrap() = Some(raw("content-type: application/json\r\ncontent-length: 700", b"{"));
    let known = account.look().unwrap().unwrap();
    assert_eq!((known.mode, known.ended, known.renew_at), (Mode::Uncertain, true, None));
    assert!(account.look().unwrap().unwrap().ended);
    assert!(service.restarted().look().unwrap().unwrap().ended);
    assert_eq!(service.lines(), ["POST refresh"]);
    assert!(account.leave().unwrap());
    assert_eq!(service.lines(), ["POST refresh", "POST logout"]);
}

#[test]
fn a_refresh_does_not_replace_the_explicit_handoff_confirmation() {
    let service = service();
    service.stay();
    let account = &service.account;
    let library = crate::library::Library::open(service.dir.path().join("library")).unwrap();
    service.say("handoff", 200, pending());
    let selection = account.handoff().unwrap().pending.unwrap();
    service.due(now() + 30);
    account.look().unwrap();
    assert_eq!(service.lines(), ["GET handoff", "POST refresh", "GET profile", "GET points"]);
    service.say(RECEIVE, 404, Value::Null);
    assert_eq!(account.receive(&library, selection.clone(), &|_| true).unwrap_err(), "account-transfer-gone");
    assert_eq!(account.receive(&library, selection, &|_| true).unwrap_err(), "account-transfer-gone");
    assert_eq!(service.lines().iter().filter(|s| s.contains("/receive")).count(), 1);
    assert_eq!(&*service.bearers.lock().unwrap(), &[TOKEN, SECOND, SECOND, SECOND]);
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
    assert_eq!(account.receive(&library, other, &|_| true).unwrap_err(), "account-transfer-gone");
    assert_eq!(service.lines(), ["GET handoff", "GET handoff"]);
    account.leave().unwrap();
    service.enter();
    assert_eq!(account.receive(&library, selection, &|_| true).unwrap_err(), "account-transfer-gone");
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
    let figure = account.receive(&library, selection.clone(), &|_| true).unwrap();
    assert_eq!(figure.name, "Anivata 012345678");
    assert_eq!(library.figures().unwrap(), std::slice::from_ref(&figure));
    assert_eq!(library.manifest(figure.current()).unwrap(), manifest);
    assert_eq!(library.atlas(figure.current()).unwrap(), atlas);
    assert_eq!(account.receive(&library, selection, &|_| true).unwrap_err(), "account-transfer-gone");
    assert_eq!(service.heard.lock().unwrap()[..], [("GET handoff".into(), true, Value::Null), (format!("POST {RECEIVE}"), true, Value::Null)]);
    assert_eq!(fs::read_dir(service.dir.path()).unwrap().count(), 3, "only source, account and library remain");
}

#[test]
fn a_figure_may_take_long_but_not_stand_still_and_can_be_stopped() {
    /// Gives a byte every so often, and after `gives` of them nothing for long.
    struct Slow { gives: usize, rest: Duration }
    impl Read for Slow {
        fn read(&mut self, buffer: &mut [u8]) -> std::io::Result<usize> {
            if self.gives == 0 {
                std::thread::sleep(Duration::from_secs(20));
                return Ok(0);
            }
            self.gives -= 1;
            std::thread::sleep(self.rest);
            buffer[0] = b'a';
            Ok(1)
        }
    }
    let slow = |gives| Slow { gives, rest: Duration::from_millis(60) };
    let stalled = Duration::from_millis(400);
    let begun = Instant::now();
    // Longer in all than it may stand still.
    let shares = Mutex::new(Vec::new());
    let mut all = Vec::new();
    handoff::take_all(slow(12).chain(std::io::empty()).take(12), &mut all, 12, stalled, &|share| {
        shares.lock().unwrap().push(share);
        true
    }).unwrap();
    assert_eq!(all, b"aaaaaaaaaaaa");
    let shares = shares.into_inner().unwrap();
    assert!(shares.len() > 2 && shares.is_sorted() && shares.iter().all(|share| (0.0..=1.0).contains(share)), "{shares:?}");
    // Nothing more comes; the user stops it meanwhile; too much or too little comes.
    assert_eq!(handoff::take_all(slow(2), &mut Vec::new(), 12, stalled, &|_| true).unwrap_err(), "account-transfer-interrupted");
    let first = Mutex::new(true);
    assert_eq!(handoff::take_all(slow(0), &mut Vec::new(), 12, Duration::from_secs(9), &|_| std::mem::take(&mut *first.lock().unwrap())).unwrap_err(), "stopped");
    // However fast it comes, it is not taken once it was stopped: not before the first of it, nor after the last.
    for asked in [0, 1] {
        let left = Mutex::new(asked);
        let tell = |_| {
            let mut left = left.lock().unwrap();
            *left -= 1;
            *left >= 0
        };
        assert_eq!(handoff::take_all(&b"abc"[..], &mut Vec::new(), 3, stalled, &tell).unwrap_err(), "stopped");
    }
    for bytes in [2, 4] {
        assert_eq!(handoff::take_all(&b"abc"[..], &mut Vec::new(), bytes, stalled, &|_| true).unwrap_err(), "account-transfer-interrupted");
    }
    assert!(begun.elapsed() < Duration::from_secs(6));
}

#[test]
fn one_stopped_before_it_is_asked_for_is_still_there() {
    let service = service();
    let library = crate::library::Library::open(service.dir.path().join("library")).unwrap();
    service.enter();
    service.say("handoff", 200, pending());
    // Left by a studio that was closed in the middle of one.
    let left = service.dir.path().join(".receiving-old");
    fs::create_dir(&left).unwrap();
    fs::write(left.join("half.chara"), b"half").unwrap();
    let selection = service.account.handoff().unwrap().pending.unwrap();
    assert_eq!(service.account.receive(&library, selection, &|_| false).unwrap_err(), "stopped");
    assert_eq!(service.lines(), ["GET handoff"]);
    assert!(!left.exists());
    assert_eq!(fs::read_dir(service.dir.path()).unwrap().count(), 2, "only account and library remain");
}

#[test]
fn why_a_figure_that_was_sent_is_refused_is_said() {
    let service = service();
    let library = crate::library::Library::open(service.dir.path().join("library")).unwrap();
    let source = service.dir.path().join("source");
    crate::library::tests::package(&source);
    let mut manifest: Value = serde_json::from_slice(&fs::read(source.join("manifest.json")).unwrap()).unwrap();
    manifest["figureGeneration"] = json!("z9");
    let mut bytes = std::io::Cursor::new(Vec::new());
    crate::chara_file::write(&mut bytes, &serde_json::to_vec(&manifest).unwrap(), &fs::read(source.join("atlas.png")).unwrap()).unwrap();
    let bytes = bytes.into_inner();
    service.enter();
    service.say("handoff", 200, pending());
    let selection = service.account.handoff().unwrap().pending.unwrap();
    *service.package.lock().unwrap() = Some(raw(&format!("content-type: application/octet-stream\r\ncontent-length: {}", bytes.len()), &bytes));
    assert_eq!(service.account.receive(&library, selection, &|_| true).unwrap_err(), "package-newer");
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
        assert_eq!(account.receive(&library, show, &|_| true).unwrap_err(), why);
    }
    assert!(service.keys.kept.lock().unwrap().is_empty());
    assert!(account.known().unwrap().ended);
    assert!(service.lines().iter().all(|line| line.contains("handoff") || line == "POST logout"));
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
        let why = account.receive(&library, show, &|_| true).unwrap_err();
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
    assert!(service.keys.kept.lock().unwrap().is_empty());
    assert!(!fs::read_to_string(service.dir.path().join("account.json")).unwrap().contains(TOKEN));
    let heard = service.heard.lock().unwrap();
    assert_eq!(heard[0], ("POST device".into(), false, json!({ "client_id": CLIENT, "scope": SCOPE, "keep_signed_in": true })));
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
fn if_metadata_cannot_be_saved_the_new_grant_is_revoked() {
    let mut service = service();
    service.account.file = service.dir.path().into();
    service.account.begin().unwrap();
    service.say("token", 200, granted());
    service.account.asked().unwrap_err();
    assert!(service.keys.kept.lock().unwrap().is_empty());
    assert_eq!(service.lines().last().unwrap(), "POST logout");
}

#[test]
fn one_given_up_while_it_is_being_kept_is_undone() {
    for before in [None, Some(Kept { avatar_granted: true, name: "Old".into(), ..Kept::default() })] {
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
    let mut session = service.account.changing.lock().unwrap();
    assert_eq!(service.account.enter(&mut session, &trying, &granted()).unwrap_err(), "account-stopped");
    drop(session);
    assert!(service.account.known().is_none() && service.keys.kept.lock().unwrap().is_empty());
    assert_eq!(service.lines().last().unwrap(), "POST logout");
}

#[test]
fn a_name_that_cannot_be_read_yet_is_read_later() {
    let service = service();
    service.account.begin().unwrap();
    service.say("token", 200, granted());
    service.say("profile", 500, json!({}));
    assert_eq!(service.account.asked().unwrap(), Asked::In { known: Known { name: String::new(), points: None, ..mira() } });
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
    service.account.keep(&Kept { avatar_granted: true, name: "Mira".into(), points: Some(12), until: now(), mode: Mode::Short, ..Kept::default() }).unwrap();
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
    assert_eq!(service.account.look().unwrap(), Some(Known { mode: Mode::Legacy, ..mira() }));
}

#[test]
#[ignore = "requires the isolated local platform with synthetic grants and credits"]
fn local_platform_job_flow() {
    let port: u16 = std::env::var("APP_FIXTURE_PORT").unwrap().parse().unwrap();
    let token = std::env::var("APP_FIXTURE_GRANT").unwrap();
    let dir = tempfile::tempdir().unwrap();
    let mut account = Account::new(dir.path().join("local.json"), Box::new(Arc::new(Memory::default())));
    account.home = format!("http://127.0.0.1:{port}");
    let record=json!({"access_token":token,"status":"authorized","scope":JobAccess::Sync.scope(SCOPE),"expires_in":1800,"token_type":"Bearer"});
    use super::character::{CharacterRequest as Req, CharacterResult as Out, JobProblem as Fail};
    let grant=Grant::parse(&record,JobAccess::Sync).unwrap();
    let mut kept=Kept{avatar_granted:true,job_access:JobAccess::Sync,..Kept::default()};
    account.read(&mut kept,&grant.access).unwrap();
    account.save(&mut account.changing.lock().unwrap(),&mut kept,grant).unwrap();
    let Out::Workspaces{workspaces}=account.workspace_job(Req::Workspaces,None).unwrap() else {panic!("workspaces")};
    let space=workspaces.iter().find(|s|s.personal).unwrap().id.clone();
    macro_rules! call {($cmd:expr)=>{account.workspace_job($cmd,Some(&space)).unwrap()}}
    assert!(matches!(call!(Req::Models),Out::Models{..}));
    let Out::Picture{picture}=call!(Req::Upload{batch:"a".repeat(32),offset:0,chunk:"iVBORw0KGgo=".into(),last:true}) else {panic!("upload")};
    assert!(matches!(call!(Req::Check{picture:picture.clone()}),Out::Check{suitable:true,..}));
    let create=||Req::Create{picture:picture.clone(),make:"bust".into(),model:"1.0".into(),max_points:100,rights_statement:"2026-12-28".into(),key:"a".repeat(32)};
    let Out::Job{job}=call!(create()) else{panic!("create")};
    assert_eq!(job.source,"app");
    assert!(matches!(call!(create()),Out::Job{job:again} if again.id==job.id));
    let Out::List{jobs,next}=call!(Req::List{after:None}) else{panic!("list")};
    assert_eq!(jobs.len(),2);
    assert!(next.is_some());
    let web=jobs.iter().find(|j|j.source=="web").unwrap();
    assert!(matches!(call!(Req::Cancel{id:web.id.clone()}),Out::Problem{code:Fail::NotFound}));
    assert!(matches!(call!(Req::Get{id:job.id.clone()}),Out::Job{..}));
    let Out::Library{characters,..}=call!(Req::Library{after:None}) else {panic!("library")};
    assert_eq!(characters.len(),2);
    let fixture=std::env::var("APP_FIXTURE_PACKAGE").unwrap();
    let (manifest,atlas)=crate::chara_file::read(std::path::Path::new(&fixture)).unwrap();
    let library=crate::library::Library::open(dir.path().join("library")).unwrap();
    let figure=account.import_workspace_job(&library,&web.id,Some(&space)).unwrap();
    assert_eq!(library.manifest(figure.current()).unwrap(),manifest);
    assert_eq!(library.atlas(figure.current()).unwrap(),atlas);
    assert!(matches!(call!(Req::Cancel{id:job.id}),Out::Job{..}));
    account.leave().unwrap();
    assert!(account.job(Req::Models).is_err());
}

#[test]
fn job_permissions_survive_restart_and_import_a_web_package() {
    let service = service();
    let account = &service.account;
    let library = crate::library::Library::open(service.dir.path().join("library")).unwrap();
    service.enter();
    assert!(account.import_job(&library, JOB).is_err());
    let scope = JobAccess::History.scope(SCOPE);
    account.begin_for(JobAccess::History).unwrap();
    assert_eq!(service.heard.lock().unwrap().last().unwrap().2["scope"], scope);
    let mut body = lasting(SECOND, REFRESH);
    body["scope"] = json!(scope);
    service.say("token", 200, body);
    service.say("profile", 200, json!({"user_id":"u","display_name":"Mira","client_id":CLIENT,"scope":scope}));
    let Asked::In { known } = account.asked().unwrap() else { panic!() };
    assert_eq!(known.job_access, JobAccess::History);
    let next = service.restarted();
    let mut renewed = lasting(TOKEN, NEXT);
    renewed["scope"] = json!(scope);
    service.say("refresh", 200, renewed);
    assert_eq!(next.look().unwrap().unwrap().job_access, JobAccess::History);
    assert!(matches!(next.job(CharacterRequest::Cancel{id:JOB.into()}).unwrap(), CharacterResult::Problem{code:character::JobProblem::Forbidden}));
    let source = service.dir.path().join("source");
    crate::library::tests::package(&source);
    let manifest = fs::read(source.join("manifest.json")).unwrap();
    let atlas = fs::read(source.join("atlas.png")).unwrap();
    let mut bytes = std::io::Cursor::new(Vec::new());
    crate::chara_file::write(&mut bytes, &manifest, &atlas).unwrap();
    let bytes = bytes.into_inner();
    *service.package.lock().unwrap() = Some(raw(&format!("content-type: application/octet-stream\r\ncontent-length: {}", bytes.len()), &bytes));
    let figure = next.import_job(&library, JOB).unwrap();
    assert_eq!(library.manifest(figure.current()).unwrap(), manifest);
    assert_eq!(library.atlas(figure.current()).unwrap(), atlas);
    assert_eq!(service.lines().last().unwrap(), &format!("GET jobs/{JOB}/package"));
}

#[test]
fn refusing_a_different_user_does_not_replace_the_current_account() {
    let service = service();
    service.enter();
    service.account.begin_for(JobAccess::Generate).unwrap();
    let scope = JobAccess::Generate.scope(SCOPE);
    let mut body = lasting(SECOND, REFRESH);
    body["scope"] = json!(scope);
    service.say("token", 200, body);
    service.say("profile", 200, json!({"user_id":"someone_else","display_name":"Jane","client_id":CLIENT,"scope":scope}));
    assert!(service.account.asked().is_err());
    assert_eq!(service.account.known(), Some(mira()));
}
