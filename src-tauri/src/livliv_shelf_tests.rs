//! LivLiv shelf list, avatar fetch, and `.livliv` download tests against a stand-in loopback listener.

use std::collections::HashMap;
use std::fs;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpListener;
use std::sync::{Arc, Mutex};

use serde_json::{Value, json};

use super::*;
use crate::characters::{Characters, MOST_BYTES};
use crate::livliv_account::LivLivAccount;
use crate::secrets::Secrets;

const TOKEN: &str = "app.charamove.shelf_secret_token";

#[derive(Default)]
struct Memory {
    kept: Mutex<HashMap<String, String>>,
}

impl Secrets for Arc<Memory> {
    fn get(&self, slot: &str) -> Result<Option<String>, String> {
        Ok(self.kept.lock().unwrap().get(slot).cloned())
    }

    fn set(&self, slot: &str, key: &str) -> Result<(), String> {
        self.kept.lock().unwrap().insert(slot.into(), key.into());
        Ok(())
    }

    fn forget(&self, slot: &str) {
        self.kept.lock().unwrap().remove(slot);
    }
}

enum Reply {
    Json(u16, Value),
    Bytes(u16, Vec<u8>),
    /// Sends bytes with extra response headers (e.g. `x-livliv-rev`).
    BytesWithHeaders(u16, Vec<u8>, Vec<(String, String)>),
    /// Sends a response with a `Content-Length` larger than the bytes actually written, then closes.
    Truncated { declared: u64, sent: Vec<u8> },
    /// Sends a 302 redirect to another host.
    Redirect(String),
    /// Streams `bytes` chunks without `Content-Length` (chunked) until `total` bytes have been sent.
    StreamOversize { total: u64 },
}

type Heard = (String, String);

struct Rig {
    _dir: tempfile::TempDir,
    account: LivLivAccount,
    shelf: LivLivShelf,
    characters: Characters,
    keys: Arc<Memory>,
    heard: Arc<Mutex<Vec<Heard>>>,
    routes: Arc<Mutex<HashMap<String, Reply>>>,
}

impl Rig {
    fn route(&self, path: &str, reply: Reply) {
        self.routes.lock().unwrap().insert(path.into(), reply);
    }
}

fn rig() -> Rig {
    let dir = tempfile::tempdir().unwrap();
    let keys = Arc::new(Memory::default());
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let home = format!("http://{}", listener.local_addr().unwrap());
    // Sign in through the same loopback listener so the account is live with `TOKEN`.
    let account_file = dir.path().join("livliv-account.json");
    fs::write(&account_file, r#"{"email":"a@example.test","name":"A","ended":false}"#).unwrap();
    keys.set("livliv-account", TOKEN).unwrap();
    let account = LivLivAccount::with_home_for_test(account_file, Box::new(Arc::clone(&keys)), home);
    let characters = Characters::open(dir.path().join("library")).unwrap();
    let shelf = LivLivShelf::new();
    let heard: Arc<Mutex<Vec<Heard>>> = Arc::default();
    let routes: Arc<Mutex<HashMap<String, Reply>>> = Arc::default();
    let (hears, table) = (Arc::clone(&heard), Arc::clone(&routes));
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
            let _ = reader.read_exact(&mut body);
            let line = line.trim().trim_end_matches(" HTTP/1.1").to_owned();
            let target = line.split(' ').nth(1).unwrap().to_owned();
            hears.lock().unwrap().push((line, headers.to_lowercase()));
            let guard = table.lock().unwrap();
            let reply = guard.get(&target);
            match reply {
                Some(Reply::Json(status, value)) => {
                    let text = value.to_string();
                    let _ = write!(
                        stream,
                        "HTTP/1.1 {status} Any\r\ncontent-type: application/json\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{text}",
                        text.len()
                    );
                }
                Some(Reply::Bytes(status, bytes)) => {
                    let _ = write!(
                        stream,
                        "HTTP/1.1 {status} Any\r\ncontent-type: application/octet-stream\r\ncontent-length: {}\r\nconnection: close\r\n\r\n",
                        bytes.len()
                    );
                    let _ = stream.write_all(bytes);
                }
                Some(Reply::BytesWithHeaders(status, bytes, extra)) => {
                    let mut head = format!(
                        "HTTP/1.1 {status} Any\r\ncontent-type: application/octet-stream\r\ncontent-length: {}\r\n",
                        bytes.len()
                    );
                    for (name, val) in extra {
                        head.push_str(&format!("{name}: {val}\r\n"));
                    }
                    head.push_str("connection: close\r\n\r\n");
                    let _ = stream.write_all(head.as_bytes());
                    let _ = stream.write_all(bytes);
                }
                Some(Reply::Truncated { declared, sent }) => {
                    let _ = write!(
                        stream,
                        "HTTP/1.1 200 OK\r\ncontent-type: application/octet-stream\r\ncontent-length: {declared}\r\nconnection: close\r\n\r\n"
                    );
                    let _ = stream.write_all(sent);
                }
                Some(Reply::Redirect(location)) => {
                    let _ = write!(
                        stream,
                        "HTTP/1.1 302 Found\r\nlocation: {location}\r\ncontent-length: 0\r\nconnection: close\r\n\r\n"
                    );
                }
                Some(Reply::StreamOversize { total }) => {
                    let total = *total;
                    drop(guard);
                    let _ = write!(
                        stream,
                        "HTTP/1.1 200 OK\r\ncontent-type: application/octet-stream\r\ntransfer-encoding: chunked\r\nconnection: close\r\n\r\n"
                    );
                    let mut first = vec![0u8; 1 << 20];
                    first[..4].copy_from_slice(b"PK\x03\x04");
                    let chunk = vec![0u8; 1 << 20];
                    let mut sent = 0u64;
                    while sent < total {
                        let data = if sent == 0 { &first } else { &chunk };
                        let take = (total - sent).min(data.len() as u64) as usize;
                        if write!(stream, "{take:x}\r\n").is_err()
                            || stream.write_all(&data[..take]).is_err()
                            || stream.write_all(b"\r\n").is_err()
                        {
                            break;
                        }
                        sent += take as u64;
                    }
                    let _ = stream.write_all(b"0\r\n\r\n");
                    continue;
                }
                None => {
                    let _ = write!(stream, "HTTP/1.1 404 Not Found\r\ncontent-length: 0\r\nconnection: close\r\n\r\n");
                }
            }
        }
    });
    Rig {
        _dir: dir,
        account,
        shelf,
        characters,
        keys,
        heard,
        routes,
    }
}

#[test]
fn pagination_null_fields_and_avatar_fetch_with_bearer() {
    let rig = rig();
    rig.route(
        "/api/app/characters?limit=2&before=0",
        Reply::Json(
            200,
            json!({
                "items": [
                    {
                        "id": "c1a2",
                        "name": "小雪",
                        "created": 1798500000.12,
                        "fullbody": false,
                        "expressions": 5,
                        "picture": "/models/c1a2/avatar.webp?v=6951a2bc",
                        "package": "/api/models/c1a2/export.livliv"
                    },
                    {
                        "id": "c1a3",
                        "name": "Draft",
                        "created": 1798495000.25,
                        "fullbody": true,
                        "expressions": 0,
                        "picture": null,
                        "package": null
                    }
                ],
                "next": 1798490000.5
            }),
        ),
    );
    rig.route(
        "/api/app/characters?limit=2&before=1798490000.5",
        Reply::Json(
            200,
            json!({
                "items": [
                    {
                        "id": "c1a4",
                        "name": "Older",
                        "picture": null,
                        "package": "/api/models/c1a4/export.livliv"
                    }
                ],
                "next": null
            }),
        ),
    );
    rig.route("/models/c1a2/avatar.webp?v=6951a2bc", Reply::Bytes(200, b"RIFFWEBP".to_vec()));

    let first = rig.shelf.list(&rig.account, None, Some(2)).unwrap();
    assert_eq!(first.items.len(), 2);
    assert_eq!(first.items[0].picture.as_deref(), Some("/models/c1a2/avatar.webp?v=6951a2bc"));
    assert_eq!(first.items[0].package.as_deref(), Some("/api/models/c1a2/export.livliv"));
    assert_eq!(first.items[1].picture, None);
    assert_eq!(first.items[1].package, None);
    assert_eq!(first.next.as_deref(), Some("1798490000.5"));

    let second = rig.shelf.list(&rig.account, first.next.as_deref(), Some(2)).unwrap();
    assert_eq!(second.items.len(), 1);
    assert_eq!(second.items[0].id, "c1a4");
    // The page is given what it reads of a row, whether or not the site sends more.
    let row = json!({ "id": "c1a4", "name": "Older", "picture": null, "package": "/api/models/c1a4/export.livliv", "rev": "" });
    assert_eq!(serde_json::to_value(&second.items[0]).unwrap(), row);
    assert_eq!(serde_json::to_value(&first.items[0]).unwrap().as_object().unwrap().len(), 5);
    assert_eq!(second.next, None);

    let pic = rig.shelf.picture(&rig.account, "/models/c1a2/avatar.webp?v=6951a2bc").unwrap();
    assert_eq!(pic, b"RIFFWEBP");

    // Every request carried Bearer and none sent Origin, Referer, or Cookie.
    for (_, headers) in rig.heard.lock().unwrap().iter() {
        assert!(headers.contains(&format!("authorization: bearer {}", TOKEN.to_lowercase())));
        assert!(!headers.contains("origin:"));
        assert!(!headers.contains("referer:"));
        assert!(!headers.contains("cookie:"));
    }
    // Token never appears in serialized list output.
    assert!(!serde_json::to_string(&first).unwrap().contains(TOKEN));
}

#[test]
fn unauthorized_clears_token_and_prompts_reconnect() {
    let rig = rig();
    rig.route("/api/app/characters?limit=50&before=0", Reply::Json(401, json!({ "detail": "expired" })));
    assert_eq!(rig.shelf.list(&rig.account, None, None).unwrap_err(), "livliv-account-ended");
    assert!(rig.keys.kept.lock().unwrap().is_empty());
    assert!(rig.account.known().unwrap().ended);
    // Subsequent calls fail locally without hitting the network again.
    rig.heard.lock().unwrap().clear();
    assert_eq!(rig.shelf.download(&rig.account, &rig.characters, "/api/models/c1/export.livliv").unwrap_err(), "livliv-account-ended");
    assert!(rig.heard.lock().unwrap().is_empty());
}

#[test]
fn download_validates_zip_size_truncation_errors_and_redirects() {
    let rig = rig();
    let valid_zip = b"PK\x03\x04valid-package-bytes".to_vec();
    rig.route("/api/models/ok1/export.livliv", Reply::Bytes(200, valid_zip.clone()));
    rig.route("/api/models/badzip/export.livliv", Reply::Bytes(200, b"<html>not a zip</html>".to_vec()));
    rig.route(
        "/api/models/cut/export.livliv",
        Reply::Truncated {
            declared: 4096,
            sent: b"PK\x03\x04halfway".to_vec(),
        },
    );
    rig.route(
        "/api/models/bigheader/export.livliv",
        Reply::Truncated {
            declared: MOST_BYTES + 1,
            sent: b"PK\x03\x04".to_vec(),
        },
    );
    rig.route(
        "/api/models/bigstream/export.livliv",
        Reply::StreamOversize {
            total: MOST_BYTES + 1024,
        },
    );
    rig.route("/api/models/redir/export.livliv", Reply::Redirect("https://evil.example/grab".into()));
    rig.route("/api/models/denied/export.livliv", Reply::Json(403, json!({ "detail": "该副本不支持导出" })));
    rig.route("/api/models/missing/export.livliv", Reply::Json(404, json!({ "detail": "Character not found." })));
    rig.route("/api/models/busy/export.livliv", Reply::Json(409, json!({ "detail": "Character is still exporting." })));

    // Good download lands in `Characters` cleanly and reads `X-LivLiv-Rev`.
    rig.route(
        "/api/models/ok1/export.livliv",
        Reply::BytesWithHeaders(200, valid_zip.clone(), vec![("X-LivLiv-Rev".into(), "a1b2c3d4e5f60708".into())]),
    );
    let dl = rig.shelf.download(&rig.account, &rig.characters, "/api/models/ok1/export.livliv").unwrap();
    let hash = dl.hash;
    assert_eq!(dl.rev.as_deref(), Some("a1b2c3d4e5f60708"));
    assert_eq!(rig.characters.bytes(&hash).unwrap(), valid_zip);

    // Non-zip, interrupted download, oversize header, oversize stream, redirect, and 403/404/409, of which the site's own words are not told.
    assert_eq!(rig.shelf.download(&rig.account, &rig.characters, "/api/models/badzip/export.livliv").unwrap_err(), "livliv-not-one");
    assert_eq!(rig.shelf.download(&rig.account, &rig.characters, "/api/models/cut/export.livliv").unwrap_err(), "livliv-download");
    assert_eq!(rig.shelf.download(&rig.account, &rig.characters, "/api/models/bigheader/export.livliv").unwrap_err(), "livliv-large");
    assert_eq!(rig.shelf.download(&rig.account, &rig.characters, "/api/models/bigstream/export.livliv").unwrap_err(), "livliv-large");
    assert_eq!(rig.shelf.download(&rig.account, &rig.characters, "/api/models/redir/export.livliv").unwrap_err(), "livliv-refused 302");
    assert_eq!(
        rig.shelf.download(&rig.account, &rig.characters, "/api/models/denied/export.livliv").unwrap_err(),
        "livliv-refused 403"
    );
    assert_eq!(
        rig.shelf.download(&rig.account, &rig.characters, "/api/models/missing/export.livliv").unwrap_err(),
        "livliv-refused 404"
    );
    assert_eq!(
        rig.shelf.download(&rig.account, &rig.characters, "/api/models/busy/export.livliv").unwrap_err(),
        "livliv-refused 409"
    );

    // Forbidden paths (including `?source=1`, traversal, off-host URLs) never leave this machine.
    rig.heard.lock().unwrap().clear();
    for bad in [
        "/api/models/ok1/export.livliv?source=1",
        "https://evil.example/api/models/ok1/export.livliv",
        "/api/models/../other/export.livliv",
        "/models/ok1/source.png",
    ] {
        assert_eq!(rig.shelf.download(&rig.account, &rig.characters, bad).unwrap_err(), "livliv-answer", "{bad}");
    }
    for bad_pic in [
        "https://evil.example/models/a/avatar.webp",
        "/models/../etc/passwd",
        "/models/%2e%2e/etc/passwd",
        "/models/a/avatar.webp?source=1",
        "//evil.example/models/a/avatar.webp",
        "/api/models/a/export.livliv",
    ] {
        assert_eq!(rig.shelf.picture(&rig.account, bad_pic).unwrap_err(), "livliv-answer", "{bad_pic}");
    }
    // A signed download is LivLiv's own, or at the storage it uses: no bare address, no other site, no name and password.
    assert!(resolve_signed_url("https://livliv.ai", "https://169.254.169.254/latest/meta-data").is_none());
    assert!(resolve_signed_url("https://livliv.ai", "https://10.0.0.1/pkg.livliv").is_none());
    assert!(resolve_signed_url("https://livliv.ai", "https://user:pass@cdn.r2.cloudflarestorage.com/pkg.livliv").is_none());
    assert!(resolve_signed_url("https://livliv.ai", "https://internal.local/pkg.livliv").is_none());
    assert!(resolve_signed_url("https://livliv.ai", "https://evil.example/pkg.livliv").is_none());
    assert!(resolve_signed_url("https://livliv.ai", "https://not-livliv.ai/pkg.livliv").is_none());
    assert!(resolve_signed_url("https://livliv.ai", "https://cdn.r2.cloudflarestorage.com/pkg.livliv?sig=abc").is_some());
    assert!(resolve_signed_url("https://livliv.ai", "https://media.livliv.ai/pkg.livliv?sig=abc").is_some());
    assert_eq!(
        resolve_signed_url("https://livliv.ai", "/api/market/dl/tok123").as_deref(),
        Some("https://livliv.ai/api/market/dl/tok123")
    );
    assert!(rig.heard.lock().unwrap().is_empty());

    // No `.partial` temp files left behind in the characters directory.
    let files: Vec<_> = fs::read_dir(rig._dir.path().join("library/characters"))
        .unwrap()
        .flatten()
        .map(|entry| entry.file_name().to_string_lossy().into_owned())
        .collect();
    assert_eq!(files, vec![format!("{hash}.livliv")]);
}

/// End-to-end check against a local LivLiv server when `STUDIO_LIVLIV_HOME`, `STUDIO_LIVLIV_ALLOW_COOKIE`,
/// and `STUDIO_LIVLIV_ALLOW_ORIGIN` are set.
#[test]
#[ignore = "asks a real local site"]
fn a_real_livliv_site_walks_through() {
    let home = std::env::var("STUDIO_LIVLIV_HOME").expect("STUDIO_LIVLIV_HOME");
    let cookie = std::env::var("STUDIO_LIVLIV_ALLOW_COOKIE").expect("STUDIO_LIVLIV_ALLOW_COOKIE");
    let origin = std::env::var("STUDIO_LIVLIV_ALLOW_ORIGIN").expect("STUDIO_LIVLIV_ALLOW_ORIGIN");
    let dir = tempfile::tempdir().unwrap();
    let keys = Arc::new(Memory::default());
    let account = LivLivAccount::new(dir.path().join("livliv-account.json"), Box::new(Arc::clone(&keys)));
    assert_eq!(account.home(), home.trim_end_matches('/'));
    let shelf = LivLivShelf::new();
    let characters = Characters::open(dir.path().join("library")).unwrap();

    // 1. Begin sign-in and verify pending before user approval.
    let begun = account.begin().unwrap();
    assert!(matches!(account.asked().unwrap(), crate::livliv_account::Asked::Waiting { .. }));

    // 2. Simulate the browser confirmation click on the local site.
    let agent = crate::net::config().timeout_global(Some(std::time::Duration::from_secs(15))).build().new_agent();
    let allow = agent
        .post(format!("{}/api/connect/{}/allow", account.home(), begun.code))
        .header("cookie", &cookie)
        .header("origin", &origin)
        .content_type("application/json")
        .send(b"{}")
        .unwrap();
    assert!(allow.status().is_success(), "allow status {}", allow.status());

    // 3. Poll receives token once, reads /api/me, and never writes token to disk.
    let crate::livliv_account::Asked::In { known } = account.asked().unwrap() else {
        panic!("expected authorized sign-in");
    };
    assert!(!known.ended && !known.email.is_empty());
    let stored_token = keys.kept.lock().unwrap().get(account.slot()).cloned().unwrap();
    let disk_json = fs::read_to_string(dir.path().join("livliv-account.json")).unwrap_or_default();
    assert!(!disk_json.contains(&stored_token));

    // 4. List my characters, fetch private avatar with Bearer, download twice (re-import).
    let page = shelf.list(&account, None, Some(50)).unwrap();
    let first = page.items.first().expect("at least one test character");
    let pic_path = first.picture.as_deref().expect("character has picture");
    let pic = shelf.picture(&account, pic_path).unwrap();
    assert!(pic.len() > 16, "avatar bytes {}", pic.len());
    let pkg_path = first.package.as_deref().expect("character has package");
    let dl1 = shelf.download(&account, &characters, pkg_path).unwrap();
    let hash1 = dl1.hash;
    let bytes1 = characters.bytes(&hash1).unwrap();
    assert!(bytes1.starts_with(b"PK\x03\x04"));
    // Export embeds timestamp, so re-downloading produces a second file without deleting the first.
    std::thread::sleep(std::time::Duration::from_millis(1100));
    let hash2 = shelf.download(&account, &characters, pkg_path).unwrap().hash;
    assert_ne!(hash1, hash2);
    assert!(characters.bytes(&hash1).is_ok() && characters.bytes(&hash2).is_ok());
    if let Ok(out) = std::env::var("STUDIO_LIVLIV_SAVE_SAMPLE") {
        fs::write(out, &bytes1).unwrap();
    }

    // 5. Logout revokes token on server while keeping imported local characters intact.
    assert!(account.leave().unwrap());
    assert!(account.known().is_none() && keys.kept.lock().unwrap().is_empty());
    assert!(characters.bytes(&hash1).is_ok() && characters.bytes(&hash2).is_ok());

    // 6. Using the logged-out token triggers /api/me signed_in:false -> ended and 401 on list.
    fs::write(dir.path().join("livliv-account.json"), r#"{"email":"a@example.test","name":"","ended":false}"#).unwrap();
    keys.set("livliv-account", &stored_token).unwrap();
    assert!(account.look().unwrap().unwrap().ended);
    assert!(keys.kept.lock().unwrap().is_empty());
    fs::write(dir.path().join("livliv-account.json"), r#"{"email":"a@example.test","name":"","ended":false}"#).unwrap();
    keys.set("livliv-account", &stored_token).unwrap();
    assert_eq!(shelf.list(&account, None, None).unwrap_err(), "livliv-account-ended");
    assert!(account.known().unwrap().ended && keys.kept.lock().unwrap().is_empty());
    println!("walked ok: id={} hash1={} hash2={} pic={}B pkg={}B", first.id, &hash1[..8], &hash2[..8], pic.len(), bytes1.len());
}

#[test]
fn market_download_uses_unauthenticated_agent_for_signed_url_and_handles_missing_rev() {
    let rig = rig();
    // Separate stand-in "object storage" server to verify the Bearer token is NEVER sent to the signed URL host.
    let r2 = TcpListener::bind("127.0.0.1:0").unwrap();
    let r2_addr = r2.local_addr().unwrap();
    let r2_heard: Arc<Mutex<Vec<String>>> = Arc::default();
    let r2_heard_clone = Arc::clone(&r2_heard);
    let pkg_bytes = b"PK\x03\x04market-character-zip".to_vec();
    let pkg_clone = pkg_bytes.clone();
    std::thread::spawn(move || {
        for mut stream in r2.incoming().flatten() {
            let mut reader = BufReader::new(stream.try_clone().unwrap());
            let mut headers = String::new();
            loop {
                let mut line = String::new();
                if reader.read_line(&mut line).unwrap_or(0) == 0 || line.trim().is_empty() {
                    break;
                }
                headers.push_str(&line);
            }
            r2_heard_clone.lock().unwrap().push(headers.to_lowercase());
            let _ = write!(
                stream,
                "HTTP/1.1 200 OK\r\ncontent-type: application/octet-stream\r\ncontent-length: {}\r\nconnection: close\r\n\r\n",
                pkg_clone.len()
            );
            let _ = stream.write_all(&pkg_clone);
        }
    });

    rig.route(
        "/api/app/market?limit=50&before=0",
        Reply::Json(
            200,
            json!({
                "items": [
                    {
                        "id": "maple-2d",
                        "name": { "zh": "巫女", "en": "Maple" },
                        "picture": "/api/market/media/public/m1/avatar.webp",
                        "rev": "rel_v2",
                        "state": "ok",
                        "bought": 1798500000.5
                    },
                    {
                        "id": "plus-only",
                        "name": { "en": "Plus" },
                        "picture": null,
                        "rev": "rel_p1",
                        "state": "plus_expired",
                        "bought": 1798400000.0
                    }
                ],
                "next": null
            }),
        ),
    );
    rig.route("/api/market/media/public/m1/avatar.webp", Reply::Bytes(200, b"MKTWEBP".to_vec()));
    rig.route(
        "/api/app/market/maple-2d/download",
        Reply::Json(
            200,
            json!({
                "url": format!("http://{r2_addr}/signed/maple.livliv?sig=abc"),
                "expires_in": 300,
                "filename": "maple.livliv",
                "rev": "rel_v2"
            }),
        ),
    );
    rig.route("/api/app/market/old-only/download", Reply::Json(404, json!({ "detail": "not found" })));

    let page = rig.shelf.market_list(&rig.account, None, None).unwrap();
    assert_eq!(page.items.len(), 2);
    assert_eq!((page.items[0].id.as_str(), page.items[0].state.as_str(), page.items[0].rev.as_str()), ("maple-2d", "ok", "rel_v2"));
    assert_eq!(page.items[1].state, "plus_expired");
    let row = json!({ "id": "plus-only", "name": { "en": "Plus" }, "picture": null, "rev": "rel_p1", "state": "plus_expired" });
    assert_eq!(serde_json::to_value(&page.items[1]).unwrap(), row);

    // Market preview fetch uses NO Bearer header.
    rig.heard.lock().unwrap().clear();
    assert_eq!(rig.shelf.picture(&rig.account, "/api/market/media/public/m1/avatar.webp").unwrap(), b"MKTWEBP");
    assert!(!rig.heard.lock().unwrap()[0].1.contains("authorization:"));

    // Market download POSTs with Bearer, then fetches signed URL with NO Bearer header.
    rig.heard.lock().unwrap().clear();
    let dl = rig.shelf.market_download(&rig.account, &rig.characters, "maple-2d", Some("rel_v2")).unwrap();
    assert_eq!(dl.rev.as_deref(), Some("rel_v2"));
    assert_eq!(rig.characters.bytes(&dl.hash).unwrap(), pkg_bytes);
    assert_eq!(rig.characters.all_from_market().unwrap(), std::slice::from_ref(&dl.hash), "known before the page says what it is");
    assert!(rig.heard.lock().unwrap()[0].1.contains(&format!("authorization: bearer {}", TOKEN.to_lowercase())));
    let r2_reqs = r2_heard.lock().unwrap();
    assert_eq!(r2_reqs.len(), 1);
    assert!(!r2_reqs[0].contains("authorization:"), "Bearer token must NEVER go to signed download URL");
    assert!(!r2_reqs[0].contains(&TOKEN.to_lowercase()));

    // Missing specific rev returns `livliv-rev-missing`.
    assert_eq!(
        rig.shelf.market_download(&rig.account, &rig.characters, "old-only", Some("rel_gone")).unwrap_err(),
        "livliv-rev-missing"
    );
    // Malformed slug rejected locally.
    assert_eq!(rig.shelf.market_download(&rig.account, &rig.characters, "../etc", None).unwrap_err(), "livliv-answer");
}

#[test]
fn curated_samples_work_without_login_and_tolerate_non_json() {
    let rig = rig();
    // Sign out completely: samples require no login and send no Authorization header.
    rig.keys.kept.lock().unwrap().clear();
    rig.route(
        "/app-samples/index.json",
        Reply::Json(
            200,
            json!([
                {
                    "id": "d03ft",
                    "name": "Nana",
                    "picture": "/app-samples/d03ft-11ebc1e2d9f0.webp",
                    "package": "/app-samples/d03ft-84a30f29fdea.livliv",
                    "rev": "84a30f29fdea"
                }
            ]),
        ),
    );
    rig.route("/app-samples/d03ft-11ebc1e2d9f0.webp", Reply::Bytes(200, b"SMPWEBP".to_vec()));
    rig.route("/app-samples/d03ft-84a30f29fdea.livliv", Reply::Bytes(200, b"PK\x03\x04sample-nana".to_vec()));

    let samples = rig.shelf.samples_list(&rig.account).unwrap();
    assert_eq!(samples.len(), 1);
    assert_eq!((samples[0].id.as_str(), samples[0].rev.as_str()), ("d03ft", "84a30f29fdea"));
    assert_eq!(rig.shelf.picture(&rig.account, "/app-samples/d03ft-11ebc1e2d9f0.webp").unwrap(), b"SMPWEBP");
    let dl = rig.shelf.sample_download(&rig.account, &rig.characters, "/app-samples/d03ft-84a30f29fdea.livliv").unwrap();
    assert_eq!(dl.rev.as_deref(), Some("84a30f29fdea"));
    assert_eq!(rig.characters.bytes(&dl.hash).unwrap(), b"PK\x03\x04sample-nana");
    for (_, headers) in rig.heard.lock().unwrap().iter() {
        assert!(!headers.contains("authorization:"));
    }

    // HTML SPA fallback from an older site is treated as "no samples" without error.
    rig.route("/app-samples/index.json", Reply::Bytes(200, b"<!doctype html><html></html>".to_vec()));
    assert!(rig.shelf.samples_list(&rig.account).unwrap().is_empty());
}
