//! LivLiv shelves on livliv.ai: the user's own characters, their Market characters, and public curated samples.
//!
//! What is asked with the user's token goes to `account.home()` alone, through `LivLivAccount::signed`. What is public
//! (curated samples, Market preview media, signed Market download URLs) is asked by agents of its own, which never
//! carry the token. None of them follows a redirect or sends a browser's headers (`Origin`, `Referer`, `Cookie`).

use std::collections::BTreeMap;
use std::net::IpAddr;
use std::time::Duration;

use serde::Serialize;
use serde_json::{Value, json};
use ureq::Body;
use ureq::http::{Response, StatusCode, Uri};

use crate::characters::Characters;
use crate::livliv_account::{ANSWER_MAX, LivLivAccount, good, read};
use crate::net;

const MARKET_HOME: &str = "https://market.livliv.ai";
const LIST_TIMEOUT: Duration = Duration::from_secs(15);
const CONNECT_TIMEOUT: Duration = Duration::from_secs(10);
const DOWNLOAD_READ_TIMEOUT: Duration = Duration::from_secs(120);
const LIST_MAX: u64 = 2 * 1024 * 1024;
const PICTURE_MAX: u64 = 16 * 1024 * 1024;
const DEFAULT_LIMIT: u32 = 50;

/// One of the user's own characters as returned by `GET /api/app/characters`.
#[derive(Clone, PartialEq, Debug, Serialize)]
pub struct RemoteCharacter {
    pub id: String,
    pub name: String,
    pub picture: Option<String>,
    pub package: Option<String>,
    pub rev: String,
}

/// One of the user's Market characters as returned by `GET /api/app/market`.
#[derive(Clone, PartialEq, Debug, Serialize)]
pub struct MarketCharacter {
    pub id: String,
    pub name: BTreeMap<String, String>,
    pub picture: Option<String>,
    pub rev: String,
    pub state: String,
}

/// One page of either list.
#[derive(Clone, PartialEq, Debug, Serialize)]
pub struct ShelfPage<T> {
    pub items: Vec<T>,
    /// Verbatim numeric cursor to pass as `before` on the next page.
    pub next: Option<String>,
}

/// One public curated sample from `GET /app-samples/index.json`.
#[derive(Clone, PartialEq, Debug, Serialize)]
pub struct SampleCharacter {
    pub id: String,
    pub name: String,
    pub picture: Option<String>,
    pub package: String,
    pub rev: String,
}

/// Result of downloading a `.livliv` package into `Characters`.
#[derive(Clone, PartialEq, Debug, Serialize)]
pub struct DownloadResult {
    pub hash: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rev: Option<String>,
}

pub struct LivLivShelf {
    agent: ureq::Agent,
    downloader: ureq::Agent,
    /// Separate agents for unauthenticated requests (public samples, Market preview images, signed download URLs).
    public_agent: ureq::Agent,
    public_downloader: ureq::Agent,
}

impl LivLivShelf {
    pub fn new() -> Self {
        let agent = || net::config().timeout_global(Some(LIST_TIMEOUT)).build().new_agent();
        let downloader = || {
            net::config().timeout_connect(Some(CONNECT_TIMEOUT)).timeout_per_read(Some(DOWNLOAD_READ_TIMEOUT)).build().new_agent()
        };
        Self {
            agent: agent(),
            downloader: downloader(),
            public_agent: agent(),
            public_downloader: downloader(),
        }
    }

    /// Lists a page of the user's own LivLiv characters, newest first.
    pub fn list(&self, account: &LivLivAccount, before: Option<&str>, limit: Option<u32>) -> Result<ShelfPage<RemoteCharacter>, String> {
        self.page(account, "/api/app/characters", before, limit, |row| {
            Some(RemoteCharacter {
                id: text(row, "id", valid_from_token)?,
                name: name_of(row),
                picture: text(row, "picture", valid_own_picture_path),
                package: text(row, "package", valid_package_path),
                rev: text(row, "rev", valid_from_token).unwrap_or_default(),
            })
        })
    }

    /// Lists a page of the user's LivLiv Market characters, newest bought first.
    pub fn market_list(&self, account: &LivLivAccount, before: Option<&str>, limit: Option<u32>) -> Result<ShelfPage<MarketCharacter>, String> {
        self.page(account, "/api/app/market", before, limit, |row| {
            let names = row["name"].as_object().into_iter().flatten();
            Some(MarketCharacter {
                id: text(row, "id", valid_from_token)?,
                name: names
                    .filter_map(|(lang, name)| Some((lang.clone(), name.as_str()?.trim().to_owned())))
                    .filter(|(_, name)| !name.is_empty())
                    .collect(),
                picture: text(row, "picture", valid_market_picture_path),
                rev: text(row, "rev", valid_from_token)?,
                state: text(row, "state", |state| matches!(state, "ok" | "plus_expired" | "removed" | "refunded"))?,
            })
        })
    }

    /// The page of the list at `path` that begins at `before`; a row `made` gives nothing for is left out.
    fn page<T>(
        &self,
        account: &LivLivAccount,
        path: &str,
        before: Option<&str>,
        limit: Option<u32>,
        made: impl Fn(&Value) -> Option<T>,
    ) -> Result<ShelfPage<T>, String> {
        let limit = limit.unwrap_or(DEFAULT_LIMIT).clamp(1, 100);
        let before = before.unwrap_or("0");
        if !valid_cursor(before) {
            return Err("livliv-answer".into());
        }
        let answer = good(account.signed(&self.agent, &format!("{path}?limit={limit}&before={before}"), None)?)?;
        let page = json_in(answer, LIST_MAX)?;
        let rows = page["items"].as_array().ok_or("livliv-answer")?;
        Ok(ShelfPage {
            items: rows.iter().filter_map(made).collect(),
            next: parse_next(&page["next"])?,
        })
    }

    /// Lists public curated samples from `/app-samples/index.json` without login.
    /// Non-JSON answers or 404 (e.g. an older site) return an empty list without error.
    pub fn samples_list(&self, account: &LivLivAccount) -> Result<Vec<SampleCharacter>, String> {
        let answer = public(&self.public_agent, &format!("{}/app-samples/index.json", account.home()))?;
        let status = answer.status();
        if status.is_server_error() {
            return Err("livliv-down".into());
        }
        if !status.is_success() {
            return Ok(Vec::new());
        }
        let Ok(Value::Array(rows)) = serde_json::from_slice(&read(answer, LIST_MAX)?) else {
            return Ok(Vec::new());
        };
        let sample = |row: &Value| {
            Some(SampleCharacter {
                id: text(row, "id", valid_from_token)?,
                name: name_of(row),
                picture: text(row, "picture", valid_sample_picture_path),
                package: text(row, "package", valid_sample_package_path)?,
                rev: text(row, "rev", valid_from_token)?,
            })
        };
        Ok(rows.iter().filter_map(sample).collect())
    }

    /// Fetches a character's thumbnail bytes. Private `/models/...` paths send the Bearer token; public
    /// `/api/market/media/...` and `/app-samples/...` paths use the unauthenticated agent.
    pub fn picture(&self, account: &LivLivAccount, path: &str) -> Result<Vec<u8>, String> {
        let answer = if valid_own_picture_path(path) {
            account.signed(&self.agent, path, None)?
        } else if valid_market_picture_path(path) || valid_sample_picture_path(path) {
            public(&self.public_agent, &format!("{}{path}", account.home()))?
        } else {
            return Err("livliv-answer".into());
        };
        read(good(answer)?, PICTURE_MAX)
    }

    /// Downloads `<package>` for one of the user's own characters into `characters` and returns its SHA-256 and `X-LivLiv-Rev`.
    pub fn download(&self, account: &LivLivAccount, characters: &Characters, package: &str) -> Result<DownloadResult, String> {
        if !valid_package_path(package) {
            return Err("livliv-answer".into());
        }
        let answer = good(account.signed(&self.downloader, package, None)?)?;
        let rev = rev_told(&answer);
        take_in(characters, answer, rev)
    }

    /// Requests a signed Market download URL with Bearer auth, then fetches the `.livliv` bytes using the separate
    /// unauthenticated downloader so the Bearer token is never sent to object storage or redirected hosts.
    pub fn market_download(
        &self,
        account: &LivLivAccount,
        characters: &Characters,
        listing: &str,
        rev: Option<&str>,
    ) -> Result<DownloadResult, String> {
        let rev = rev.filter(|rev| !rev.is_empty());
        if !valid_from_token(listing) || !rev.is_none_or(valid_from_token) {
            return Err("livliv-answer".into());
        }
        let wanted = rev.map_or_else(|| json!({}), |rev| json!({ "rev": rev }));
        let answer = account.signed(&self.agent, &format!("/api/app/market/{listing}/download"), Some(&wanted))?;
        if answer.status() == StatusCode::NOT_FOUND && rev.is_some() {
            return Err("livliv-rev-missing".into());
        }
        let given = json_in(good(answer)?, ANSWER_MAX)?;
        let url = given["url"].as_str().and_then(|url| resolve_signed_url(account.home(), url)).ok_or("livliv-answer")?;
        let package = good(public(&self.public_downloader, &url)?)?;
        let had = take_in(characters, package, text(&given, "rev", valid_from_token))?;
        // Before anyone else is told it is here.
        let mut from = json!({ "shelf": "market", "id": listing });
        if let Some(rev) = had.rev.as_deref().or(rev) {
            from["rev"] = rev.into();
        }
        characters.had_on_market(&had.hash, &from)?;
        Ok(had)
    }

    /// Downloads a public curated sample `.livliv` package without authentication.
    pub fn sample_download(&self, account: &LivLivAccount, characters: &Characters, package: &str) -> Result<DownloadResult, String> {
        if !valid_sample_package_path(package) {
            return Err("livliv-answer".into());
        }
        let answer = good(public(&self.public_downloader, &format!("{}{package}", account.home()))?)?;
        let rev = rev_told(&answer).or_else(|| rev_named(package));
        take_in(characters, answer, rev)
    }
}

/// Opens a LivLiv Market listing page in the user's browser; `slug` is strictly validated first.
pub fn open_market(slug: &str) -> Result<(), String> {
    if !valid_from_token(slug) {
        return Err("livliv-answer".into());
    }
    net::open_url(&format!("{MARKET_HOME}/a/{slug}"), "livliv-account-page")
}

/// What is at `url`, asked for without the token, by an agent that never carries it.
fn public(agent: &ureq::Agent, url: &str) -> Result<Response<Body>, String> {
    agent.get(url).call().map_err(|_| "livliv-unreachable".into())
}

fn json_in(answer: Response<Body>, most: u64) -> Result<Value, String> {
    serde_json::from_slice(&read(answer, most)?).map_err(|_| "livliv-answer".into())
}

/// Takes the package in `answer` into `characters`.
fn take_in(characters: &Characters, mut answer: Response<Body>, rev: Option<String>) -> Result<DownloadResult, String> {
    let length = answer.body().content_length();
    let hash = characters.import_bytes(answer.body_mut().as_reader(), length)?;
    Ok(DownloadResult { hash, rev })
}

/// The revision an answer says its package is.
fn rev_told(answer: &Response<Body>) -> Option<String> {
    let rev = answer.headers().get("x-livliv-rev")?.to_str().ok()?.trim();
    valid_from_token(rev).then(|| rev.to_owned())
}

/// The revision a sample's package is named by: `<id>-<rev>.livliv`.
fn rev_named(package: &str) -> Option<String> {
    let (_, rev) = package.strip_suffix(".livliv")?.rsplit_once('-')?;
    let is_rev = (8..=16).contains(&rev.len()) && rev.bytes().all(|byte| matches!(byte, b'0'..=b'9' | b'a'..=b'f'));
    is_rev.then(|| rev.to_owned())
}

/// The text `key` of `row`, when it is one that `fits`.
fn text(row: &Value, key: &str, fits: fn(&str) -> bool) -> Option<String> {
    row[key].as_str().filter(|text| fits(text)).map(str::to_owned)
}

fn name_of(row: &Value) -> String {
    row["name"].as_str().unwrap_or_default().trim().to_owned()
}

fn parse_next(value: &Value) -> Result<Option<String>, String> {
    match value {
        Value::Null => Ok(None),
        Value::Number(num) => Ok(Some(num.to_string())),
        Value::String(text) if valid_cursor(text) => Ok(Some(text.clone())),
        _ => Err("livliv-answer".into()),
    }
}

/// Whether all of `text` is `[A-Za-z0-9._-]`.
fn safe_name(text: &str) -> bool {
    text.bytes().all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'.' | b'_' | b'-'))
}

/// Safe identifier / revision token (`1..=128` chars of `[A-Za-z0-9._-]`, never `.` or `..`).
pub(crate) fn valid_from_token(value: &str) -> bool {
    (1..=128).contains(&value.len()) && value != "." && value != ".." && safe_name(value)
}

fn valid_cursor(cursor: &str) -> bool {
    !cursor.is_empty()
        && cursor.len() <= 64
        && cursor.bytes().all(|byte| byte.is_ascii_digit() || matches!(byte, b'.' | b'e' | b'E' | b'+' | b'-'))
        && cursor.parse::<f64>().is_ok_and(|value| value.is_finite() && value >= 0.0)
}

fn safe_relative(path: &str, max: usize) -> bool {
    let base = path.split_once('?').map_or(path, |(head, _)| head);
    path.len() <= max
        && path.bytes().all(|byte| byte.is_ascii_graphic())
        && !base.contains('%')
        && !path.contains("..")
        && !path.contains("//")
        && !path.contains('\\')
        && !path.contains('#')
}

/// A relative `/models/...` avatar path (may carry a `?v=` cache query); never another host or traversal.
fn valid_own_picture_path(path: &str) -> bool {
    let cached = |query: &str| query.strip_prefix("v=").is_some_and(|v| (1..=64).contains(&v.len()) && safe_name(v));
    path.starts_with("/models/") && safe_relative(path, 512) && path.split_once('?').is_none_or(|(_, query)| cached(query))
}

/// A relative `/api/market/media/...` preview path on LivLiv.
fn valid_market_picture_path(path: &str) -> bool {
    path.starts_with("/api/market/media/") && safe_relative(path, 512)
}

/// A single-segment file under `/app-samples/` ending with `suffix`.
fn valid_sample_path(path: &str, suffix: &str) -> bool {
    path.strip_prefix("/app-samples/")
        .is_some_and(|name| name.len() <= 160 && name.ends_with(suffix) && !name.contains("..") && safe_name(name))
}

fn valid_sample_picture_path(path: &str) -> bool {
    valid_sample_path(path, ".webp")
}

fn valid_sample_package_path(path: &str) -> bool {
    valid_sample_path(path, ".livliv")
}

/// Strictly `/api/models/<id>/export.livliv` with no query string (never sends `?source=1`).
fn valid_package_path(path: &str) -> bool {
    let id = path.strip_prefix("/api/models/").and_then(|rest| rest.strip_suffix("/export.livliv"));
    path.len() <= 256
        && id.is_some_and(|id| !id.is_empty() && id.bytes().all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_')))
}

/// Approved external HTTPS hosts for signed LivLiv Market object-storage downloads.
const ALLOWED_SIGNED_HOST_SUFFIXES: [&str; 2] = [".livliv.ai", ".r2.cloudflarestorage.com"];

fn is_approved_signed_host(home: &str, host: &str) -> bool {
    if host == "livliv.ai" || ALLOWED_SIGNED_HOST_SUFFIXES.iter().any(|suffix| host.ends_with(suffix)) {
        return true;
    }
    home.parse::<Uri>()
        .ok()
        .and_then(|uri| uri.authority().map(|auth| auth.host().trim_matches(['[', ']']).to_ascii_lowercase()))
        .is_some_and(|home_host| home_host == host)
}

fn is_local_dev_host(host: &str) -> bool {
    cfg!(any(debug_assertions, test)) && matches!(host, "127.0.0.1" | "::1" | "localhost")
}

/// Resolves a signed Market download URL: either a relative `/api/market/dl/...` path on `home` (local dev without R2)
/// or an absolute HTTPS URL on an approved LivLiv/R2 distribution host (plus loopback in debug/test builds).
/// Never allows credentials, IP literals, or arbitrary external domains.
fn resolve_signed_url(home: &str, raw: &str) -> Option<String> {
    if raw.len() > 4096 || !raw.bytes().all(|byte| byte.is_ascii_graphic()) {
        return None;
    }
    if raw.starts_with("/api/market/dl/") {
        return (safe_relative(raw, 1024) && !raw.contains('?')).then(|| format!("{home}{raw}"));
    }
    let uri: Uri = raw.parse().ok()?;
    let authority = uri.authority()?;
    if authority.as_str().contains('@') {
        return None;
    }
    let host = authority.host().trim_matches(['[', ']']).to_ascii_lowercase();
    let local = is_local_dev_host(&host);
    let outside = host.contains('.')
        && host.parse::<IpAddr>().is_err()
        && ![".localhost", ".local", ".internal"].iter().any(|ending| host.ends_with(ending))
        && is_approved_signed_host(home, &host);
    let allowed = match uri.scheme_str()? {
        "https" => outside || local,
        "http" => local && host != "::1",
        _ => false,
    };
    allowed.then(|| raw.to_owned())
}

#[cfg(test)]
#[path = "livliv_shelf_tests.rs"]
mod tests;
