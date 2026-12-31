//! The LivLiv account against a stand-in listener on loopback.

use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpListener;
use std::sync::Arc;

use super::*;

const TOKEN: &str = "app.charamove.secret_test_token_value";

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

/// What was asked: request line, lowercased headers, and JSON body.
type Heard = (String, String, Value);

struct Service {
    dir: tempfile::TempDir,
    account: LivLivAccount,
    keys: Arc<Memory>,
    heard: Arc<Mutex<Vec<Heard>>>,
    says: Arc<Mutex<HashMap<&'static str, (u16, Value)>>>,
    hold: Arc<Mutex<()>>,
}

impl Service {
    fn say(&self, path: &'static str, status: u16, answer: Value) {
        self.says.lock().unwrap().insert(path, (status, answer));
    }

    fn lines(&self) -> Vec<String> {
        self.heard.lock().unwrap().iter().map(|(line, ..)| line.clone()).collect()
    }

    fn enter(&self) {
        self.account.begin().unwrap();
        self.say("/api/connect/poll", 200, granted());
        assert_eq!(self.account.asked().unwrap(), Asked::In { known: yuki() });
        self.heard.lock().unwrap().clear();
    }
}

fn granted() -> Value {
    json!({ "status": "ok", "token": TOKEN })
}

fn yuki() -> Known {
    Known {
        email: "yuki@example.test".into(),
        name: "Yuki".into(),
        ended: false,
    }
}

fn service() -> Service {
    let dir = tempfile::tempdir().unwrap();
    let keys = Arc::new(Memory::default());
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let mut account = LivLivAccount::new(dir.path().join("livliv-account.json"), Box::new(Arc::clone(&keys)));
    account.home = format!("http://{}", listener.local_addr().unwrap());
    let heard: Arc<Mutex<Vec<Heard>>> = Arc::default();
    let says = Arc::new(Mutex::new(HashMap::from([
        (
            "/api/connect/start",
            (
                200,
                json!({
                    "code": "ABCD-2345",
                    "poll": "poll-secret-1",
                    "url": format!("{}/connect?code=ABCD2345", account.home),
                    "expires_in": 600,
                    "interval": 2
                }),
            ),
        ),
        ("/api/connect/poll", (200, json!({ "status": "pending" }))),
        ("/api/me", (200, json!({ "signed_in": true, "email": " yuki@example.test ", "name": " Yuki " }))),
        ("/api/auth/logout", (200, json!({ "ok": true }))),
    ])));
    let hold: Arc<Mutex<()>> = Arc::default();
    let (hears, answers, holds) = (Arc::clone(&heard), Arc::clone(&says), Arc::clone(&hold));
    std::thread::spawn(move || {
        for mut stream in listener.incoming().flatten() {
            let mut reader = BufReader::new(stream.try_clone().unwrap());
            let mut line = String::new();
            if reader.read_line(&mut line).unwrap_or(0) == 0 {
                continue;
            }
            let mut headers = String::new();
            loop {
                let mut header = String::new();
                if reader.read_line(&mut header).unwrap_or(0) == 0 || header.trim().is_empty() {
                    break;
                }
                headers.push_str(&header);
            }
            let length = headers
                .lines()
                .find_map(|header| header.to_lowercase().strip_prefix("content-length: ").map(str::to_owned))
                .map_or(0, |length| length.trim().parse().unwrap());
            let mut body = vec![0; length];
            reader.read_exact(&mut body).unwrap();
            let line = line.trim().trim_end_matches(" HTTP/1.1").to_owned();
            let path = line.split(' ').nth(1).unwrap().to_owned();
            hears.lock().unwrap().push((line, headers.to_lowercase(), serde_json::from_slice(&body).unwrap_or(Value::Null)));
            if path == "/api/me" {
                drop(holds.lock().unwrap());
            }
            let (status, answer) = answers.lock().unwrap()[path.as_str()].clone();
            let answer = answer.to_string();
            let _ = write!(
                stream,
                "HTTP/1.1 {status} Any\r\nlocation: https://elsewhere.example/steal\r\ncontent-type: application/json\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{answer}",
                answer.len()
            );
        }
    });
    Service { dir, account, keys, heard, says, hold }
}

#[test]
fn signing_in_keeps_token_out_of_disk_and_sends_no_browser_headers() {
    let service = service();
    assert!(service.account.known().is_none());
    let begun = service.account.begin().unwrap();
    assert_eq!((begun.code.as_str(), begun.wait), ("ABCD-2345", 2));
    assert_eq!(service.account.asked().unwrap(), Asked::Waiting { wait: 2 });
    // Transient outage does not cancel sign-in.
    service.say("/api/connect/poll", 503, json!({}));
    assert_eq!(service.account.asked().unwrap(), Asked::Waiting { wait: 7 });
    service.say("/api/connect/poll", 200, granted());
    let asked = service.account.asked().unwrap();
    assert_eq!(asked, Asked::In { known: yuki() });
    assert_eq!(service.account.known(), Some(yuki()));
    // Token is in the key store, never on disk or in serialized page output.
    assert_eq!(service.keys.kept.lock().unwrap().get(SLOT).map(String::as_str), Some(TOKEN));
    let on_disk = fs::read_to_string(service.dir.path().join("livliv-account.json")).unwrap();
    assert!(!on_disk.contains(TOKEN));
    assert!(!serde_json::to_string(&asked).unwrap().contains(TOKEN));
    let heard = service.heard.lock().unwrap();
    assert_eq!(heard[0].0, "POST /api/connect/start");
    assert_eq!(heard[0].2, json!({ "app": APP_NAME, "device": device() }));
    assert_eq!(heard[1].0, "POST /api/connect/poll");
    assert_eq!(heard[1].2, json!({ "poll": "poll-secret-1" }));
    assert_eq!(heard.last().unwrap().0, "GET /api/me");
    assert!(heard.last().unwrap().1.contains(&format!("authorization: bearer {}", TOKEN.to_lowercase())));
    for (_, headers, _) in heard.iter() {
        assert!(!headers.contains("origin:"), "must not send Origin");
        assert!(!headers.contains("referer:"), "must not send Referer");
        assert!(!headers.contains("cookie:"), "must not send Cookie");
    }
    drop(heard);
    assert_eq!(service.account.asked().unwrap_err(), "livliv-account-stopped");
}

#[test]
fn denied_expired_and_closed_are_surfaced_cleanly() {
    for (status, why) in [("denied", "livliv-account-denied"), ("expired", "livliv-account-code-ended"), ("odd", "livliv-answer")] {
        let service = service();
        service.account.begin().unwrap();
        service.say("/api/connect/poll", 200, json!({ "status": status }));
        assert_eq!(service.account.asked().unwrap_err(), why);
        assert_eq!(service.account.asked().unwrap_err(), "livliv-account-stopped");
    }
    // Connecting is switched off there: the page has words for it, and the site's are not told.
    let service = self::service();
    service.say("/api/connect/start", 403, json!({ "detail": "Studio 连接还没开放" }));
    assert_eq!(service.account.begin().unwrap_err(), "livliv-account-closed");
    // Client-side timer expiry stops polling without asking again.
    let service = self::service();
    service.account.begin().unwrap();
    service.account.trying.lock().unwrap().as_mut().unwrap().until = Instant::now();
    assert_eq!(service.account.asked().unwrap_err(), "livliv-account-code-ended");
    assert_eq!(service.lines(), ["POST /api/connect/start"]);
}

#[test]
fn off_host_urls_and_fixed_host_are_enforced() {
    assert_eq!(HOME, "https://livliv.ai");
    assert_eq!(loopback_origin("http://127.0.0.1:8019/"), Some("http://127.0.0.1:8019".into()));
    assert_eq!(loopback_origin("http://localhost:8019"), Some("http://localhost:8019".into()));
    for bad_home in [
        "https://evil.example",
        "http://evil.example",
        "https://127.0.0.1:8019",
        "http://127.0.0.1:8019/api",
        "http://127.0.0.1:8019?a=1",
        "http://user@127.0.0.1:8019",
    ] {
        assert_eq!(loopback_origin(bad_home), None, "{bad_home}");
    }
    assert!(valid_connect_url(HOME, "https://livliv.ai/connect?code=ABCD1234"));
    assert!(!valid_connect_url(HOME, "http://livliv.ai/connect?code=ABCD1234"));
    assert!(!valid_connect_url(HOME, "https://evil.example/connect?code=ABCD1234"));
    assert!(!valid_connect_url(HOME, "https://livliv.ai.evil.example/connect?code=ABCD1234"));
    assert!(!valid_connect_url(HOME, "http://127.0.0.1:5219/connect?code=ABCD1234"));
    assert!(!valid_connect_url(HOME, "https://livliv.ai/other?code=ABCD1234"));
    assert!(!valid_connect_url(HOME, "https://livliv.ai/connect?code=ABCD&next=https://evil"));
    assert!(valid_connect_url("http://127.0.0.1:8019", "http://127.0.0.1:5219/connect?code=ABCD1234"));
    assert!(!valid_connect_url("http://127.0.0.1:8019", "https://evil.example/connect?code=ABCD1234"));

    let service = service();
    let good = service.says.lock().unwrap()["/api/connect/start"].1.clone();
    for (field, wrong) in [
        ("url", json!("https://elsewhere.example/connect?code=ABCD2345")),
        ("code", json!("<b>ABCD")),
        ("poll", json!("a b")),
        ("expires_in", json!(0)),
        ("interval", json!(0)),
    ] {
        let mut answer = good.clone();
        answer[field] = wrong;
        service.say("/api/connect/start", 200, answer);
        assert_eq!(service.account.begin().unwrap_err(), "livliv-answer", "{field}");
        assert_eq!(service.account.asked().unwrap_err(), "livliv-account-stopped");
    }
}

#[test]
fn token_never_follows_redirects_and_never_leaks_in_errors() {
    let service = service();
    service.enter();
    service.say("/api/me", 302, json!({}));
    let err = service.account.look().unwrap_err();
    assert_eq!(err, "livliv-refused 302");
    assert!(!err.contains(TOKEN));
    assert_eq!(service.lines(), ["GET /api/me"]);

    // Nothing an answer says is told, were it the token itself.
    service.say("/api/me", 403, json!({ "detail": format!("bad {TOKEN}") }));
    let err = service.account.look().unwrap_err();
    assert_eq!(err, "livliv-account-closed");
    assert!(!err.contains(TOKEN));
}

#[test]
fn ended_by_401_or_signed_in_false_clears_token_and_asks_reconnect() {
    for (status, body) in [(401, json!({})), (200, json!({ "signed_in": false }))] {
        let service = service();
        service.enter();
        service.say("/api/me", status, body);
        let ended = Some(Known { ended: true, ..yuki() });
        assert_eq!(service.account.look().unwrap(), ended);
        assert!(service.keys.kept.lock().unwrap().is_empty());
        assert_eq!(service.account.token().unwrap_err(), "livliv-account-ended");
        service.heard.lock().unwrap().clear();
        // Once ended, no more requests are made until reconnected.
        assert_eq!(service.account.look().unwrap(), ended);
        assert!(service.lines().is_empty());
    }
}

#[test]
fn key_store_failure_or_concurrent_stop_logs_out_token() {
    let service = service();
    service.account.begin().unwrap();
    service.say("/api/connect/poll", 200, granted());
    *service.keys.closed.lock().unwrap() = true;
    assert_eq!(service.account.asked().unwrap_err(), "livliv-account-key-store");
    assert!(service.account.known().is_none());
    assert_eq!(service.lines().last().unwrap(), "POST /api/auth/logout");

    let service = self::service();
    service.account.begin().unwrap();
    service.say("/api/connect/poll", 200, granted());
    let holding = service.hold.lock().unwrap();
    std::thread::scope(|scope| {
        let asking = scope.spawn(|| service.account.asked());
        let started = Instant::now();
        while service.lines().last().map(String::as_str) != Some("GET /api/me") {
            assert!(started.elapsed() < Duration::from_secs(10));
            std::thread::sleep(Duration::from_millis(5));
        }
        service.account.stop();
        drop(holding);
        assert_eq!(asking.join().unwrap().unwrap_err(), "livliv-account-stopped");
    });
    assert!(service.account.known().is_none());
    assert!(service.keys.kept.lock().unwrap().is_empty());
    assert_eq!(service.lines().last().unwrap(), "POST /api/auth/logout");
}

#[test]
fn signing_out_forgets_token_even_when_offline() {
    for (status, told) in [(200, true), (401, true), (503, false)] {
        let service = service();
        service.enter();
        service.say("/api/auth/logout", status, json!({}));
        assert_eq!(service.account.leave().unwrap(), told, "{status}");
        assert!(service.account.known().is_none() && service.keys.kept.lock().unwrap().is_empty());
        assert_eq!(service.lines(), ["POST /api/auth/logout"]);
    }
}

#[test]
fn signed_rejects_non_origin_paths_and_atomic_keep_never_races_token_reads() {
    let service = service();
    service.enter();
    for bad in ["https://evil.example/api/me", "//evil.example/api/me", "@evil.example/api/me", "api/me"] {
        assert_eq!(service.account.signed(&service.account.agent, bad, None).unwrap_err(), "livliv-answer", "{bad}");
    }
    assert!(service.lines().is_empty(), "bad paths must never send the token");

    std::thread::scope(|scope| {
        let writer = scope.spawn(|| {
            for i in 0..40 {
                service
                    .account
                    .keep(&Kept { email: "yuki@example.com".into(), name: format!("Yuki {i}"), ended: false })
                    .unwrap();
            }
        });
        for _ in 0..80 {
            assert_eq!(service.account.token().unwrap(), TOKEN);
        }
        writer.join().unwrap();
    });

    // Debug loopback origin uses an isolated account file and keyring slot, never touching production state.
    let base = PathBuf::from("/tmp/livliv-account.json");
    assert_eq!(origin_scope(base.clone(), HOME), (base.clone(), SLOT.to_owned()));
    let (dev_file, dev_slot) = origin_scope(base.clone(), "http://127.0.0.1:8019");
    assert_ne!(dev_file, base);
    assert_ne!(dev_slot, SLOT);
    assert!(dev_slot.starts_with("livliv-account-dev-"));
}
