//! The user's LivLiv account: signing in through its web page, keeping the token in the system's key store, and
//! reading the account's email and name.
//!
//! The password never comes here. The service gives a short code and a page to open in the user's browser; while they
//! allow it there, this side asks whether they have. The token it gets back is kept in the system's key store alone —
//! never written to disk, never sent to the page, never logged — and is only ever sent to `https://livliv.ai` (or a
//! local loopback server in debug builds), without following redirects.
//!
//! What goes wrong is told by a short code (`livliv-…`) the page has words for; `livliv-account-…` are of signing in
//! alone.

use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use ureq::http::{Response, StatusCode, Uri};
use ureq::{Body, RequestBuilder};

use crate::library::{unique, write_synced};
use crate::net;
use crate::secrets::Secrets;

const HOME: &str = "https://livliv.ai";
const APP_NAME: &str = "Charamove Studio";
/// What its token is kept under.
const SLOT: &str = "livliv-account";
const ASKING: Duration = Duration::from_secs(15);
pub(crate) const ANSWER_MAX: u64 = 64 * 1024;
/// The longest a code may be said to hold, in seconds.
const LONGEST: u64 = 86_400;
/// How much longer to wait between two questions when the service is away or busy for a moment.
const SLOWER: u64 = 5;

/// `livliv-account.json`.
#[derive(Serialize, Deserialize)]
struct Kept {
    email: String,
    name: String,
    ended: bool,
}

/// The account as the page shows it.
#[derive(Clone, PartialEq, Debug, Serialize)]
pub struct Known {
    pub email: String,
    pub name: String,
    /// It has to be signed in to again.
    pub ended: bool,
}

/// What the user sees while signing in, and after how many seconds to ask whether they allowed it.
#[derive(Debug, Serialize)]
pub struct Begun {
    pub code: String,
    pub wait: u64,
}

#[derive(PartialEq, Debug, Serialize)]
#[serde(tag = "state", rename_all = "lowercase")]
pub enum Asked {
    /// Not yet: to be asked again after `wait` seconds.
    Waiting { wait: u64 },
    In { known: Known },
}

/// A sign-in that is waited for.
#[derive(Clone)]
struct Trying {
    poll: String,
    url: String,
    wait: u64,
    until: Instant,
}

pub struct LivLivAccount {
    file: PathBuf,
    secrets: Box<dyn Secrets>,
    agent: ureq::Agent,
    home: String,
    slot: String,
    trying: Mutex<Option<Trying>>,
    /// Held while what is kept is changed: a look or 401 does not race with signing in or out.
    changing: Mutex<()>,
}

fn device() -> &'static str {
    if cfg!(target_os = "macos") {
        "Mac"
    } else if cfg!(target_os = "windows") {
        "Windows"
    } else {
        "Linux"
    }
}

/// Only debug builds may point at a loopback server for local testing; release builds are fixed to `HOME`.
fn default_home() -> String {
    #[cfg(debug_assertions)]
    if let Ok(given) = std::env::var("STUDIO_LIVLIV_HOME")
        && let Some(home) = loopback_origin(&given)
    {
        return home;
    }
    HOME.into()
}

fn loopback_origin(raw: &str) -> Option<String> {
    let trimmed = raw.trim().trim_end_matches('/');
    let uri: Uri = trimmed.parse().ok()?;
    let authority = uri.authority()?;
    if uri.scheme_str() != Some("http") || authority.as_str().contains('@') || uri.query().is_some() || !matches!(uri.path(), "" | "/") {
        return None;
    }
    if !matches!(authority.host(), "127.0.0.1" | "localhost") {
        return None;
    }
    Some(trimmed.to_owned())
}

/// Whether `url` is a safe browser URL for the sign-in confirmation page of `home`.
fn valid_connect_url(home: &str, url: &str) -> bool {
    if url.len() > 256 || !url.bytes().all(|byte| byte.is_ascii_graphic()) {
        return false;
    }
    let Some((base, query)) = url.split_once('?') else {
        return false;
    };
    let Some(code) = query.strip_prefix("code=") else {
        return false;
    };
    if code.is_empty() || code.len() > 32 || !code.bytes().all(|byte| byte.is_ascii_alphanumeric() || byte == b'-') {
        return false;
    }
    let Some(origin) = base.strip_suffix("/connect") else {
        return false;
    };
    if home == HOME {
        return origin == HOME;
    }
    // While it is worked on, the API and the page to confirm on are two ports of this computer.
    loopback_origin(home).is_some() && loopback_origin(origin).is_some()
}

/// A number of seconds in `value`, when it is one that can be meant.
fn seconds(value: &Value, max: u64) -> Result<u64, String> {
    value.as_u64().filter(|seconds| (1..=max).contains(seconds)).ok_or_else(|| "livliv-answer".into())
}

/// Text that can be sent back in a request.
fn plain(value: &Value) -> Result<&str, String> {
    value
        .as_str()
        .filter(|text| !text.is_empty() && text.len() <= 512 && text.bytes().all(|byte| byte.is_ascii_graphic()))
        .ok_or_else(|| "livliv-answer".into())
}

/// `answer`, when it is a good one. What any other says is not told: the page has words of its own.
pub(crate) fn good(answer: Response<Body>) -> Result<Response<Body>, String> {
    match answer.status().as_u16() {
        200..=299 => Ok(answer),
        429 => Err("livliv-busy".into()),
        500..=599 => Err("livliv-down".into()),
        status => Err(format!("livliv-refused {status}")),
    }
}

/// The body of `answer`, of at most `most` bytes.
pub(crate) fn read(mut answer: Response<Body>, most: u64) -> Result<Vec<u8>, String> {
    answer.body_mut().with_config().limit(most).read_to_vec().map_err(|_| "livliv-unreachable".into())
}

/// `request`, with `token` when there is one to send.
fn bearing<Any>(request: RequestBuilder<Any>, token: Option<&str>) -> RequestBuilder<Any> {
    match token {
        Some(token) => request.header("authorization", format!("Bearer {token}")),
        None => request,
    }
}

/// Scopes keyring slot and persisted account metadata by origin so debug loopback (`STUDIO_LIVLIV_HOME`)
/// never touches or overwrites the production `https://livliv.ai` account state.
fn origin_scope(file: PathBuf, home: &str) -> (PathBuf, String) {
    if home == HOME {
        return (file, SLOT.into());
    }
    let tag: String = home
        .strip_prefix("http://")
        .or_else(|| home.strip_prefix("https://"))
        .unwrap_or(home)
        .chars()
        .map(|ch| if ch.is_ascii_alphanumeric() { ch.to_ascii_lowercase() } else { '-' })
        .collect();
    let scoped_file = file.with_file_name(format!("livliv-account-dev-{tag}.json"));
    (scoped_file, format!("{SLOT}-dev-{tag}"))
}

impl LivLivAccount {
    pub fn new(file: PathBuf, secrets: Box<dyn Secrets>) -> Self {
        let home = default_home();
        let (file, slot) = origin_scope(file, &home);
        Self {
            file,
            secrets,
            agent: net::config().timeout_global(Some(ASKING)).build().new_agent(),
            home,
            slot,
            trying: Mutex::default(),
            changing: Mutex::default(),
        }
    }

    pub(crate) fn home(&self) -> &str {
        &self.home
    }

    #[cfg(test)]
    pub(crate) fn slot(&self) -> &str {
        &self.slot
    }

    #[cfg(test)]
    pub(crate) fn with_home_for_test(file: PathBuf, secrets: Box<dyn Secrets>, home: String) -> Self {
        Self {
            file,
            secrets,
            agent: net::config().timeout_global(Some(ASKING)).build().new_agent(),
            home,
            slot: SLOT.into(),
            trying: Mutex::default(),
            changing: Mutex::default(),
        }
    }

    fn kept(&self) -> Option<Kept> {
        serde_json::from_slice(&fs::read(&self.file).ok()?).ok()
    }

    fn keep(&self, kept: &Kept) -> Result<Known, String> {
        let bytes = serde_json::to_vec_pretty(kept).map_err(|error| error.to_string())?;
        let partial = self.file.with_file_name(format!(".livliv-account.{}.partial", unique()));
        write_synced(&partial, &bytes)
            .and_then(|()| fs::rename(&partial, &self.file))
            .map_err(|error| {
                let _ = fs::remove_file(&partial);
                error.to_string()
            })?;
        Ok(shown(kept))
    }

    /// The account signed in to, as it was last read; nothing is asked of the service or the key store.
    pub fn known(&self) -> Option<Known> {
        self.kept().as_ref().map(shown)
    }

    /// The bearer token for `signed`; marks the sign-in ended if it is gone from the key store.
    fn token(&self) -> Result<String, String> {
        let kept = self.kept().ok_or("livliv-account-ended")?;
        if kept.ended {
            return Err("livliv-account-ended".into());
        }
        match self.secrets.get(&self.slot).map_err(|_| "livliv-account-key-read")? {
            Some(token) => Ok(token),
            None => {
                let _changing = self.changing.lock().expect("livliv account lock");
                // Re-check under the lock so a concurrent `enter()` that just stored a fresh token is never clobbered.
                if let Ok(Some(token)) = self.secrets.get(&self.slot) {
                    return Ok(token);
                }
                if let Some(current) = self.kept()
                    && !current.ended
                {
                    let _ = self.keep(&Kept { ended: true, ..current });
                }
                Err("livliv-account-ended".into())
            }
        }
    }

    /// Forgets the token and marks the account as needing reconnect, unless a newer token has since been stored.
    fn mark_ended_if(&self, used_token: &str) {
        let _changing = self.changing.lock().expect("livliv account lock");
        let still_same = match self.secrets.get(&self.slot) {
            Ok(Some(current)) => current == used_token,
            Ok(None) => true,
            // Transient keychain read failure: do not destroy a potentially newer/valid sign-in.
            Err(_) => false,
        };
        if !still_same {
            return;
        }
        self.secrets.forget(&self.slot);
        if let Some(kept) = self.kept()
            && !kept.ended
        {
            let _ = self.keep(&Kept { ended: true, ..kept });
        }
    }

    /// Begins signing in; one begun before is given up.
    pub fn begin(&self) -> Result<Begun, String> {
        self.stop();
        let started = Instant::now();
        let given = self.ask("/api/connect/start", None, Some(&json!({ "app": APP_NAME, "device": device() })))?;
        let code = plain(&given["code"])?;
        if code.len() > 32 || !code.bytes().all(|byte| byte.is_ascii_alphanumeric() || byte == b'-') {
            return Err("livliv-answer".into());
        }
        let poll = plain(&given["poll"])?;
        let url = given["url"].as_str().ok_or("livliv-answer")?;
        if !valid_connect_url(&self.home, url) {
            return Err("livliv-answer".into());
        }
        let lasts = seconds(&given["expires_in"], LONGEST)?;
        let wait = seconds(&given["interval"], 60)?;
        *self.trying.lock().expect("livliv account lock") = Some(Trying {
            poll: poll.into(),
            url: url.into(),
            wait,
            until: started + Duration::from_secs(lasts),
        });
        Ok(Begun { code: code.into(), wait })
    }

    /// Opens the browser on the validated confirmation page for the sign-in in progress.
    pub fn open_connect(&self) -> Result<(), String> {
        let url = self
            .trying
            .lock()
            .expect("livliv account lock")
            .as_ref()
            .map(|trying| trying.url.clone())
            .ok_or("livliv-account-stopped")?;
        if !valid_connect_url(&self.home, &url) {
            return Err("livliv-answer".into());
        }
        net::open_url(&url, "livliv-account-page")
    }

    /// Whether the user has allowed what `begin` began. To be asked no sooner than after the wait it gives.
    pub fn asked(&self) -> Result<Asked, String> {
        let trying = self.trying.lock().expect("livliv account lock").clone().ok_or("livliv-account-stopped")?;
        if Instant::now() >= trying.until {
            self.stop();
            return Err("livliv-account-code-ended".into());
        }
        let answer = self.ask("/api/connect/poll", None, Some(&json!({ "poll": trying.poll })));
        let state = answer.as_ref().ok().and_then(|answer| answer["status"].as_str()).unwrap_or_default().to_owned();
        let mut pause = 0;
        let ending = match (&answer, state.as_str()) {
            (Ok(answer), "ok") => return self.enter(&trying, answer),
            (Ok(_), "pending") => None,
            (Ok(_), "denied") => Some("livliv-account-denied".to_owned()),
            (Ok(_), "expired") => Some("livliv-account-code-ended".into()),
            (Ok(_), _) => Some("livliv-answer".into()),
            (Err(why), _) if ["livliv-unreachable", "livliv-busy", "livliv-down"].contains(&why.as_str()) => {
                pause = SLOWER;
                None
            }
            (Err(why), _) => Some(why.clone()),
        };
        let mut held = self.trying.lock().expect("livliv account lock");
        if held.as_ref().is_none_or(|held| held.poll != trying.poll) {
            return Err("livliv-account-stopped".into());
        }
        if let Some(why) = ending {
            *held = None;
            return Err(why);
        }
        let left = trying.until.saturating_duration_since(Instant::now()).as_secs() + 1;
        let wait = (trying.wait + pause).min(left);
        *held = Some(trying);
        Ok(Asked::Waiting { wait })
    }

    /// Keeps the token once the user allowed it, unless it was given up meanwhile.
    fn enter(&self, trying: &Trying, given: &Value) -> Result<Asked, String> {
        let token = plain(&given["token"]);
        let _changing = self.changing.lock().expect("livliv account lock");
        let wanted = || self.trying.lock().expect("livliv account lock").as_ref().is_some_and(|held| held.poll == trying.poll);
        let before = self.kept();
        let kept = (|| {
            if !wanted() {
                return Err("livliv-account-stopped".to_owned());
            }
            let token = token.clone()?;
            self.secrets.set(&self.slot, token).map_err(|_| "livliv-account-key-store")?;
            let known = self.keep(&Kept { email: String::new(), name: String::new(), ended: false }).inspect_err(|_| self.secrets.forget(&self.slot))?;
            // Signed in, even when `/api/me` cannot be read just now.
            Ok(self.read().unwrap_or(known))
        })();
        let given_up = self.trying.lock().expect("livliv account lock").take_if(|held| held.poll == trying.poll).is_none();
        match kept {
            Ok(known) if !given_up => Ok(Asked::In { known }),
            kept => {
                if kept.is_ok() {
                    self.secrets.forget(&self.slot);
                    let _ = match before {
                        Some(before) => self.keep(&before).map(drop),
                        None => fs::remove_file(&self.file).map_err(|error| error.to_string()),
                    };
                }
                if let Ok(token) = token {
                    let _ = self.ask("/api/auth/logout", Some(token), Some(&json!({})));
                }
                Err(kept.err().unwrap_or_else(|| "livliv-account-stopped".into()))
            }
        }
    }

    /// Gives up signing in.
    pub fn stop(&self) {
        *self.trying.lock().expect("livliv account lock") = None;
    }

    /// Reads the email and name anew; `None` when no one is signed in.
    pub fn look(&self) -> Result<Option<Known>, String> {
        let _changing = self.changing.lock().expect("livliv account lock");
        match self.known() {
            Some(known) if !known.ended => self.read().map(Some),
            known => Ok(known),
        }
    }

    fn read(&self) -> Result<Known, String> {
        let kept = self.kept().ok_or("livliv-account-ended")?;
        let read = (|| {
            let token = self.secrets.get(&self.slot).map_err(|_| "livliv-account-key-read")?.ok_or("livliv-account-ended")?;
            let me = self.ask("/api/me", Some(&token), None)?;
            match me.get("signed_in").and_then(Value::as_bool) {
                Some(true) => {}
                Some(false) => return Err("livliv-account-ended".into()),
                None => return Err("livliv-answer".into()),
            }
            let email = me.get("email").and_then(Value::as_str).unwrap_or_default().trim().to_owned();
            let name = me.get("name").and_then(Value::as_str).unwrap_or_default().trim().to_owned();
            self.keep(&Kept { email, name, ended: false })
        })();
        match read {
            Err(why) if why == "livliv-account-ended" => {
                self.secrets.forget(&self.slot);
                self.keep(&Kept { ended: true, ..kept })
            }
            read => read,
        }
    }

    /// Signs out; false when the service could not be told. Already-imported characters stay untouched.
    pub fn leave(&self) -> Result<bool, String> {
        self.stop();
        let _changing = self.changing.lock().expect("livliv account lock");
        let holds = self.known().is_some_and(|known| !known.ended);
        let told = !holds
            || match self.secrets.get(&self.slot) {
                Ok(Some(token)) => matches!(
                    self.ask("/api/auth/logout", Some(&token), Some(&json!({}))).as_ref().map_err(String::as_str),
                    Ok(_) | Err("livliv-account-ended")
                ),
                Ok(None) => true,
                Err(_) => false,
            };
        self.secrets.forget(&self.slot);
        match fs::remove_file(&self.file) {
            Err(error) if error.kind() != std::io::ErrorKind::NotFound => Err(error.to_string()),
            _ => Ok(told),
        }
    }

    /// The body of a good answer, as JSON; any other is an error by its code. `body`: posted.
    fn ask(&self, path: &str, token: Option<&str>, body: Option<&Value>) -> Result<Value, String> {
        let answer = self.send(&self.agent, path, token, body)?;
        match answer.status() {
            StatusCode::UNAUTHORIZED => return Err("livliv-account-ended".into()),
            StatusCode::FORBIDDEN => return Err("livliv-account-closed".into()),
            _ => {}
        }
        Ok(serde_json::from_slice(&read(good(answer)?, ANSWER_MAX)?).unwrap_or(Value::Null))
    }

    /// The answer to asking for `path` with the user's token; a 401 ends the sign-in. `body`: posted.
    pub(crate) fn signed(&self, agent: &ureq::Agent, path: &str, body: Option<&Value>) -> Result<Response<Body>, String> {
        let token = self.token()?;
        let answer = self.send(agent, path, Some(&token), body)?;
        if answer.status() == StatusCode::UNAUTHORIZED {
            self.mark_ended_if(&token);
            return Err("livliv-account-ended".into());
        }
        Ok(answer)
    }

    fn send(&self, agent: &ureq::Agent, path: &str, token: Option<&str>, body: Option<&Value>) -> Result<Response<Body>, String> {
        if !path.starts_with('/') || path.starts_with("//") {
            return Err("livliv-answer".into());
        }
        let url = format!("{}{path}", self.home);
        let answer = match body {
            Some(body) => {
                let body = serde_json::to_vec(body).map_err(|error| error.to_string())?;
                bearing(agent.post(url), token).content_type("application/json").send(body)
            }
            None => bearing(agent.get(url), token).call(),
        };
        answer.map_err(|_| "livliv-unreachable".into())
    }
}

fn shown(kept: &Kept) -> Known {
    Known {
        email: kept.email.clone(),
        name: kept.name.clone(),
        ended: kept.ended,
    }
}

#[cfg(test)]
#[path = "livliv_account_tests.rs"]
mod tests;
