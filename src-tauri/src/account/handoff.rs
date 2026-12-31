//! Download a selected workspace character or complete a legacy transfer without exposing package URLs.

use std::io::{self, Read, Write};
use std::sync::mpsc::{sync_channel, RecvTimeoutError};

use super::*;
use crate::library::{Figure, Library};

const MAX_PACKAGE: u64 = 256 * 1024 * 1024;
const EXPIRED: &str = "account-transfer-gone";
const INVALID: &str = "account-transfer-invalid";
const INTERRUPTED: &str = "account-transfer-interrupted";
/// What the user stopped, as with the other large files.
const STOPPED: &str = "stopped";
/// A figure may take long to come, but not this long with nothing of it coming.
const STALLED: Duration = Duration::from_secs(30);
const LONGEST: Duration = Duration::from_secs(3600);
/// How often it is told how far it is, and asked whether to go on.
const TELLING: Duration = Duration::from_millis(100);
/// What a figure is kept in until it is all here.
const STAGING: &str = ".receiving-";

/// All the page needs to confirm the selection. The expiry is in milliseconds since 1970.
#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Selection {
    job_id: String,
    expires_at: i64,
}

/// A hint for matching this sign-in to its row on the website, even if nothing is waiting.
#[derive(Debug, Serialize)]
pub struct Inbox {
    pub pending: Option<Selection>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub session_hint: Option<String>,
}

pub(super) struct Offer {
    selection: Selection,
    transfer: String,
}

fn milliseconds() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_millis() as i64)
}

fn offer(value: &Value) -> Result<Offer, String> {
    let transfer = plain(&value["transfer_id"])?;
    let job = plain(&value["job_id"])?;
    if !transfer.strip_prefix("xfr_").is_some_and(|s| s.len() == 26 && s.bytes().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit()))
        || job.len() != 32 || !job.bytes().all(|c| c.is_ascii_hexdigit()) {
        return Err("account-answer".into());
    }
    let expires_at = chrono::DateTime::parse_from_rfc3339(plain(&value["expires_at"])?).map_err(|_| "account-answer")?.timestamp_millis();
    let left = expires_at - milliseconds();
    if left <= 0 {
        return Err(EXPIRED.into());
    }
    // Allow a little skew between the two clocks. The server enforces the exact five-minute deadline.
    if left > 330_000 {
        return Err("account-answer".into());
    }
    Ok(Offer { selection: Selection { job_id: job.into(), expires_at }, transfer: transfer.into() })
}

fn length(headers: &ureq::http::HeaderMap) -> Result<u64, String> {
    let header = |name: &str| headers.get(name).and_then(|v| v.to_str().ok());
    if !header("content-type").is_some_and(|kind| kind.eq_ignore_ascii_case("application/octet-stream"))
        || headers.contains_key("transfer-encoding") || headers.contains_key("content-encoding")
        || headers.get_all("content-length").iter().count() != 1 {
        return Err(INVALID.into());
    }
    let bytes = header("content-length").filter(|s| s.bytes().all(|c| c.is_ascii_digit()))
        .and_then(|s| s.parse::<u64>().ok()).ok_or(INVALID)?;
    match bytes {
        0 => Err(INVALID.into()),
        1..=MAX_PACKAGE => Ok(bytes),
        _ => Err("account-transfer-large".into()),
    }
}

impl Account {
    pub(super) fn clear_offer(&self) {
        self.offered.lock().expect("account lock").take();
    }

    pub fn handoff(&self) -> Result<Inbox, String> {
        self.connected(|token, _| {
            self.clear_offer();
            let answer = self.ask("handoff", Some(token), None).map_err(|why| {
                if why == "account-refused 404" { "account-transfer-unavailable".to_owned() } else { why }
            })?;
            let session_hint = answer["session_hint"].as_str()
                .filter(|hint| hint.len() == 6 && hint.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit()))
                .map(str::to_owned);
            let pending = match answer.get("pending").ok_or("account-answer")? {
                Value::Null => None,
                value => {
                    let item = offer(value)?;
                    let shown = item.selection.clone();
                    *self.offered.lock().expect("account lock") = Some(item);
                    Some(shown)
                }
            };
            Ok(Inbox { pending, session_hint })
        })
    }

    /// Takes the figure that was offered. `tell` has how much of it is here (0–1), and says whether to go on.
    pub fn receive(&self, library: &Library, selection: Selection, tell: &dyn Fn(f64) -> bool) -> Result<Figure, String> {
        self.download(library, &selection.job_id, Some(&selection), None, tell)
    }

    #[cfg(test)]
    pub fn import_job(&self, library: &Library, id: &str) -> Result<Figure, String> {
        self.import_workspace_job(library, id, None)
    }

    pub fn import_workspace_job(&self, library: &Library, id: &str, workspace: Option<&str>) -> Result<Figure, String> {
        if workspace.is_some_and(|id| !job_data::valid_workspace(id)) || !job_data::hex(id, 32) {
            return Err(INVALID.into());
        }
        self.download(library, id, None, workspace, &|_| true)
    }

    fn download(&self, library: &Library, id: &str, selection: Option<&Selection>, workspace: Option<&str>, tell: &dyn Fn(f64) -> bool) -> Result<Figure, String> {
        let home = self.file.parent().ok_or(INTERRUPTED)?;
        let (staging, bytes, from) = self.connected(|token, kept| {
            let transfer = if let Some(selection) = selection {
                let item = self.offered.lock().expect("account lock").take_if(|item| &item.selection == selection).ok_or(EXPIRED)?;
                if selection.expires_at <= milliseconds() {
                    return Err(EXPIRED.into());
                }
                Some(item.transfer)
            } else {
                if kept.job_access == JobAccess::Basic || (kept.job_access == JobAccess::Sync) != workspace.is_some() {
                    return Err("account-refused 403".into());
                }
                None
            };
            // Only sweep legacy transfers. A library download can still be streaming in another window.
            let staging = if transfer.is_some() {
                sweep(home);
                tempfile::Builder::new().prefix(STAGING).tempdir_in(home)
            } else {
                tempfile::tempdir_in(home)
            }.map_err(|_| INTERRUPTED)?;
            if !tell(0.0) {
                return Err(STOPPED.into());
            }
            let answer = if let Some(transfer) = transfer {
                self.agent.post(format!("{}/v1/auth/apps/handoff/{transfer}/receive", self.home))
                    .config().timeout_global(Some(LONGEST)).timeout_recv_response(Some(ASKING)).timeout_per_read(Some(STALLED)).build()
                    .header("authorization", format!("Bearer {token}"))
                    .header("accept-encoding", "identity")
                    .send_empty()
            } else {
                let mut request = self.agent.get(format!("{}/v1/auth/apps/jobs/{id}/package", self.home))
                    .config().timeout_global(Some(LONGEST)).timeout_recv_response(Some(ASKING)).timeout_per_read(Some(STALLED)).build()
                    .header("authorization", format!("Bearer {token}"))
                    .header("accept-encoding", "identity");
                if let Some(space) = workspace {
                    request = request.header("x-anivata-workspace", space);
                }
                request.call()
            }.map_err(|_| INTERRUPTED)?;
            match answer.status() {
                StatusCode::OK => {}
                StatusCode::NOT_FOUND | StatusCode::GONE => return Err(EXPIRED.into()),
                StatusCode::PAYLOAD_TOO_LARGE => return Err("account-transfer-large".into()),
                status => return Err(refused(status)),
            }
            Ok((staging, length(answer.headers())?, answer.into_body().into_reader()))
        })?;
        // The account is free again while the figure comes. The file's name comes only from a validated job ID.
        let path = staging.path().join(format!("Anivata {}.chara", &id[..9]));
        let mut file = fs::File::create_new(&path).map_err(|_| INTERRUPTED)?;
        take_all(from, &mut file, bytes, STALLED, tell)?;
        drop(file);
        // The same .chara parser, size limits and library deduplication as opening a local file.
        // Why it is refused is told as for one; anything else may name a place on this computer.
        library.import(&path).map_err(|why| if matches!(why.as_str(), "package-newer" | "package-older" | "chara-large" | "chara-broken" | "library-changed") { why } else { INVALID.into() })
    }
}

/// Removes what a studio that was closed in the middle of it left. Only one studio is open at a time, and takes one figure.
fn sweep(home: &std::path::Path) {
    for left in fs::read_dir(home).into_iter().flatten().flatten() {
        if left.file_name().to_str().is_some_and(|name| name.starts_with(STAGING)) {
            let _ = fs::remove_dir_all(left.path());
        }
    }
}

/// Writes the `bytes` bytes of `from` into `into`. They are read on a thread of their own, which is left to itself when
/// they stop coming or the user has had enough: a read cannot be broken off. `tell` is asked before the first and after the last.
pub(super) fn take_all(mut from: impl Read + Send + 'static, into: &mut impl Write, bytes: u64, stalled: Duration, tell: &dyn Fn(f64) -> bool) -> Result<(), String> {
    if !tell(0.0) {
        return Err(STOPPED.into());
    }
    let (give, taken) = sync_channel::<io::Result<Vec<u8>>>(4);
    std::thread::spawn(move || loop {
        let mut part = vec![0; 64 * 1024];
        let read = from.read(&mut part).map(|length| {
            part.truncate(length);
            part
        });
        let last = read.as_ref().map_or(true, Vec::is_empty);
        if give.send(read).is_err() || last {
            break;
        }
    });
    let (mut here, mut heard, mut told) = (0, Instant::now(), Instant::now());
    loop {
        match taken.recv_timeout(TELLING) {
            Ok(Ok(part)) if part.is_empty() => break,
            Ok(Ok(part)) => {
                here += part.len() as u64;
                if here > bytes {
                    return Err(INTERRUPTED.into());
                }
                into.write_all(&part).map_err(|_| INTERRUPTED)?;
                heard = Instant::now();
            }
            Err(RecvTimeoutError::Timeout) if heard.elapsed() < stalled => {}
            _ => return Err(INTERRUPTED.into()),
        }
        if told.elapsed() >= TELLING {
            told = Instant::now();
            if !tell(here as f64 / bytes as f64) {
                return Err(STOPPED.into());
            }
        }
    }
    if here != bytes {
        return Err(INTERRUPTED.into());
    }
    if tell(1.0) { Ok(()) } else { Err(STOPPED.into()) }
}
