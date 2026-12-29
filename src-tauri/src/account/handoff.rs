//! A figure explicitly sent from the web to this Studio sign-in. No polling, browser path or shared file URL.

use std::io::{self, Read};

use super::*;
use crate::library::{Figure, Library};

const MAX_PACKAGE: u64 = 256 * 1024 * 1024;
const EXPIRED: &str = "account-transfer-gone";
const INVALID: &str = "account-transfer-invalid";
const INTERRUPTED: &str = "account-transfer-interrupted";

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

    /// Serialise with sign-in and sign-out. A revoked session is cleared even if the user did not refresh settings.
    fn connected<T>(&self, act: impl FnOnce(&str) -> Result<T, String>) -> Result<T, String> {
        let _changing = self.changing.lock().expect("account lock");
        let kept = self.kept().ok_or("account-ended")?;
        let result = if kept.until <= now() {
            Err("account-ended".into())
        } else {
            match self.secrets.get(SLOT).map_err(|_| "account-key-read")? {
                Some(token) if token.starts_with("mat_") => act(&token),
                _ => Err("account-ended".into()),
            }
        };
        if result.as_ref().is_err_and(|why| why == "account-ended") {
            self.clear_offer();
            self.secrets.forget(SLOT);
            let _ = self.keep(&Kept { until: 0, ..kept });
        }
        result
    }

    pub fn handoff(&self) -> Result<Inbox, String> {
        self.connected(|token| {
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

    pub fn receive(&self, library: &Library, selection: Selection) -> Result<Figure, String> {
        self.connected(|token| {
            let item = self.offered.lock().expect("account lock").take_if(|item| item.selection == selection).ok_or(EXPIRED)?;
            if selection.expires_at <= milliseconds() {
                return Err(EXPIRED.into());
            }
            // Create the destination before spending the handoff. The filename comes only from a validated job ID.
            let staging = tempfile::tempdir_in(self.file.parent().ok_or(INTERRUPTED)?).map_err(|_| INTERRUPTED)?;
            let path = staging.path().join(format!("Anivata {}.chara", &item.selection.job_id[..9]));
            let mut file = fs::File::create_new(&path).map_err(|_| INTERRUPTED)?;
            let url = format!("{}/v1/auth/apps/handoff/{}/receive", self.home, item.transfer);
            let mut answer = self.agent.post(url)
                .config().timeout_global(Some(Duration::from_secs(180))).timeout_recv_response(Some(ASKING)).build()
                .header("authorization", format!("Bearer {token}"))
                .header("accept-encoding", "identity")
                .send_empty().map_err(|_| INTERRUPTED)?;
            match answer.status() {
                StatusCode::OK => {}
                StatusCode::NOT_FOUND | StatusCode::GONE => return Err(EXPIRED.into()),
                StatusCode::PAYLOAD_TOO_LARGE => return Err("account-transfer-large".into()),
                status => return Err(refused(status)),
            }
            let bytes = length(answer.headers())?;
            let copied = io::copy(&mut answer.body_mut().as_reader().take(bytes + 1), &mut file).map_err(|_| INTERRUPTED)?;
            if copied != bytes {
                return Err(INTERRUPTED.into());
            }
            drop(file);
            // The same .chara parser, size limits and library deduplication as opening a local file.
            library.import(&path).map_err(|_| INVALID.into())
        })
    }
}
