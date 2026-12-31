//! Anivata sign-in and the account shown in Studio.
//!
//! The browser opens the approval page with a public code. Studio polls for the exact permissions requested in the browser.
//! Passwords stay in the browser. Only an approved refresh token can be saved in the system key store.
//! The picture and access token stay in memory. The shell renews an active sign-in before it expires.
//!
//! What goes wrong is told by a short code (`account-…`) the page has words for.

use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use ureq::http::StatusCode;
use ureq::tls::{RootCerts, TlsConfig, TlsProvider};

use crate::secrets::Secrets;

mod handoff;
mod job_data;
mod jobs;
mod character;
pub use character::{CharacterRequest, JobAccess, CharacterResult};
mod session;
pub use handoff::{Inbox, Selection};
use session::{Grant, Session};
pub use session::Mode;

const HOME: &str = "https://anivata.app";
const CLIENT: &str = "charamove-studio";
const OLD_SCOPE: &str = "profile points:read";
const SCOPE: &str = "profile avatar:read points:read";
/// Earlier versions kept an access token here. Read only to migrate an existing grant.
const SLOT: &str = "anivata-account";
const ASKING: Duration = Duration::from_secs(15);
const ANSWER_MAX: u64 = 64 * 1024;
/// The device code and the granted session have separate lifetimes.
const CODE_TTL: u64 = 600;
const SESSION_TTL: u64 = 8 * 3600;
/// How much longer to wait between two questions once the service finds them too many.
const SLOWER: u64 = 5;
/// The grant is not the studio's, or not what was allowed. Told as another code outside this module.
const ANOTHERS: &str = "another's grant";

/// `account.json`.
#[derive(Default, Serialize, Deserialize)]
struct Kept {
    name: String,
    // Sessions saved before the avatar permission was added keep their original scope.
    #[serde(default)]
    avatar_granted: bool,
    #[serde(default)]
    job_access: JobAccess,
    #[serde(default)]
    user_id: Option<String>,
    points: Option<i64>,
    /// Access and refresh deadlines, in seconds since 1970.
    until: u64,
    #[serde(default)]
    refresh_until: u64,
    #[serde(default)]
    mode: Mode,
}

/// The account as the page shows it.
#[derive(Clone, PartialEq, Debug, Serialize)]
pub struct Known {
    /// Empty when it could not be read yet.
    pub name: String,
    /// 64 × 64 PNG, in memory only and only after verifying this session.
    pub avatar_png: Option<String>,
    pub points: Option<i64>,
    pub job_access: JobAccess,
    /// It has to be signed in to again.
    pub ended: bool,
    pub mode: Mode,
    /// Earliest automatic check, in seconds since 1970. No credentials cross the bridge.
    pub renew_at: Option<u64>,
}

/// What the user types into the service's page, and after how many seconds to ask whether they allowed it.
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

/// The service's pages the studio opens.
#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Page {
    Connect,
    Account,
}

/// A sign-in that is waited for.
#[derive(Clone)]
struct Trying {
    access: JobAccess,
    device: String,
    code: String,
    wait: u64,
    until: Instant,
}

pub struct Account {
    file: PathBuf,
    secrets: Box<dyn Secrets>,
    agent: ureq::Agent,
    home: String,
    trying: Mutex<Option<Trying>>,
    upload: Mutex<job_data::Upload>,
    /// Only an explicitly requested preview can be confirmed. Its transfer ID stays here.
    offered: Mutex<Option<handoff::Offer>>,
    /// Held while what is kept is changed: a look does not bring back what was signed out of meanwhile.
    changing: Mutex<Session>,
}

fn now() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |since| since.as_secs())
}

/// A number of seconds in `value`, when it is one that can be meant.
fn seconds(value: &Value, max: u64) -> Result<u64, String> {
    value.as_u64().filter(|seconds| (1..=max).contains(seconds)).ok_or_else(|| "account-answer".into())
}

/// Text that can be sent back in a request.
fn plain(value: &Value) -> Result<&str, String> {
    value.as_str().filter(|text| !text.is_empty() && text.len() <= 512 && text.bytes().all(|byte| byte.is_ascii_graphic())).ok_or_else(|| "account-answer".into())
}

// Only the fixed thumbnail format is displayed. Never fetch an external image URL.
fn avatar(png: &str) -> bool {
    png.len() <= 32768 && png.len().is_multiple_of(4)
        && png.starts_with("iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAY")
        && png.trim_end_matches('=').len() >= png.len().saturating_sub(2)
        && png.trim_end_matches('=').bytes().all(|c| c.is_ascii_alphanumeric() || matches!(c, b'+' | b'/'))
}

fn refused(status: StatusCode) -> String {
    match status.as_u16() {
        401 => "account-ended".into(),
        429 => "account-busy".into(),
        500..=599 => "account-down".into(),
        _ => format!("account-refused {}", status.as_u16()),
    }
}

impl Account {
    pub fn new(file: PathBuf, secrets: Box<dyn Secrets>) -> Self {
        let agent = ureq::Agent::config_builder()
            .http_status_as_error(false)
            // The token goes to the service and nowhere else.
            .max_redirects(0)
            .max_redirects_will_error(false)
            .user_agent("charamove-studio")
            .timeout_resolve(Some(Duration::from_secs(5)))
            .timeout_connect(Some(Duration::from_secs(8)))
            .timeout_global(Some(ASKING))
            .tls_config(TlsConfig::builder().provider(TlsProvider::NativeTls).root_certs(RootCerts::PlatformVerifier).build())
            .build()
            .new_agent();
        Self { file, secrets, agent, upload:Mutex::default(), home: HOME.into(), trying: Mutex::default(), offered: Mutex::default(), changing: Mutex::default() }
    }

    fn kept(&self) -> Option<Kept> {
        serde_json::from_slice(&fs::read(&self.file).ok()?).ok()
    }

    fn keep(&self, kept: &Kept) -> Result<Known, String> {
        use std::io::Write;
        let mut file = tempfile::NamedTempFile::new_in(self.file.parent().ok_or("account-save")?).map_err(|_| "account-save")?;
        file.write_all(&serde_json::to_vec_pretty(kept).map_err(|_| "account-save")?).map_err(|_| "account-save")?;
        file.as_file().sync_all().map_err(|_| "account-save")?;
        file.persist(&self.file).map_err(|_| "account-save")?;
        Ok(shown(kept))
    }

    /// The account signed in to, as it was last read; nothing is asked of the service or the key store.
    pub fn known(&self) -> Option<Known> {
        let session = self.changing.lock().expect("account lock");
        let mut known = shown(&self.kept()?);
        if !known.ended && session.access.is_none() {
            match known.mode {
                Mode::Saved | Mode::Legacy => known.renew_at = Some(0),
                _ => known.ended = true,
            }
        }
        Some(known)
    }

    /// Begins signing in; one begun before is given up.
    pub fn begin(&self) -> Result<Begun, String> {
        self.begin_for(JobAccess::Basic)
    }
    pub fn begin_for(&self, access: JobAccess) -> Result<Begun, String> {
        self.stop();
        // Pre-upgrade profiles may have no user ID. Establish who owns the old session
        // before allowing an additional grant to replace it.
        if access != JobAccess::Basic && self.kept().is_some_and(|old| !shown(&old).ended && old.user_id.is_none()) {
            self.look()?;
        }
        let _changing = self.changing.lock().expect("account lock");
        let started = Instant::now();
        let request = json!({ "client_id": CLIENT, "scope": access.scope(SCOPE), "keep_signed_in": true });
        let given = match self.ask("device", None, Some(&request)) {
            // Older services reject unknown fields. Never ask for broader permissions.
            Err(why) if access == JobAccess::Basic && matches!(why.as_str(), "account-refused 400" | "account-refused 422") =>
                self.ask("device", None, Some(&json!({ "client_id": CLIENT, "scope": SCOPE })))?,
            result => result?,
        };
        let code = plain(&given["user_code"])?;
        let bytes = code.as_bytes();
        // The page it is typed into is the one the studio opens, whatever the answer says.
        if bytes.len() != 9 || bytes[4] != b'-' || !bytes.iter().enumerate().all(|(at, byte)| at == 4 || byte.is_ascii_alphanumeric()) || given["verification_uri"] != format!("{}/connect", self.home) {
            return Err("account-answer".into());
        }
        let lasts = seconds(&given["expires_in"], CODE_TTL)?;
        let wait = seconds(&given["interval"], lasts)?;
        *self.trying.lock().expect("account lock") = Some(Trying { access, device: plain(&given["device_code"])?.into(), code: code.to_ascii_uppercase(), wait, until: started + Duration::from_secs(lasts) });
        Ok(Begun { code: code.into(), wait })
    }

    /// Whether the user has allowed what `begin` began. To be asked no sooner than after the wait it gives.
    pub fn asked(&self) -> Result<Asked, String> {
        let mut session = self.changing.lock().expect("account lock");
        let mut trying = self.trying.lock().expect("account lock").clone().ok_or("account-stopped")?;
        if Instant::now() >= trying.until {
            self.stop();
            return Err("account-code-ended".into());
        }
        let answer = self.ask("token", None, Some(&json!({ "client_id": CLIENT, "device_code": trying.device })));
        let state = answer.as_ref().ok().and_then(|answer| answer["status"].as_str()).unwrap_or_default().to_owned();
        let mut pause = 0;
        let ending = match (&answer, state.as_str()) {
            (Ok(answer), "authorized") => return self.enter(&mut session, &trying, answer),
            (Ok(_), "authorization_pending") => None,
            (Ok(_), "slow_down") => {
                trying.wait += SLOWER;
                None
            }
            (Ok(_), "access_denied") => Some("account-denied".to_owned()),
            (Ok(_), "expired_token") => Some("account-code-ended".into()),
            (Ok(_), _) => Some("account-answer".into()),
            // It may still be allowed: the network or the service is only away for a moment.
            (Err(why), _) if ["account-unreachable", "account-busy", "account-down"].contains(&why.as_str()) => {
                pause = SLOWER;
                None
            }
            (Err(why), _) => Some(why.clone()),
        };
        let mut held = self.trying.lock().expect("account lock");
        if held.as_ref().is_none_or(|held| held.device != trying.device) {
            return Err("account-stopped".into());
        }
        if let Some(why) = ending {
            *held = None;
            return Err(why);
        }
        // No longer than the code holds: that it ran out is said then.
        let left = trying.until.saturating_duration_since(Instant::now()).as_secs() + 1;
        let wait = (trying.wait + pause).min(left);
        *held = Some(trying);
        Ok(Asked::Waiting { wait })
    }

    /// Keeps what the service gave once the user allowed it, unless it was given up before the end of that.
    fn enter(&self, session: &mut Session, trying: &Trying, given: &Value) -> Result<Asked, String> {
        let matches = |held: &Trying| held.device == trying.device;
        let finish = || self.trying.lock().expect("account lock").take_if(|held| matches(held)).is_some();
        let result = (|| {
            if !self.trying.lock().expect("account lock").as_ref().is_some_and(matches) {
                return Err("account-stopped".into());
            }
            let grant = Grant::parse(given, trying.access)?;
            let mut kept = Kept { avatar_granted: true, job_access:trying.access, ..Kept::default() };
            // Check the grant before replacing any local state. A brief outage can be retried later.
            let picture = match self.read(&mut kept, &grant.access) {
                Err(why) if why == ANOTHERS => return Err("account-answer".into()),
                Err(why) if trying.access == JobAccess::Basic && matches!(why.as_str(), "account-unreachable" | "account-down" | "account-busy") => None,
                other => other?,
            };
            if trying.access!=JobAccess::Basic && let Some(old)=self.kept()
                && !shown(&old).ended && kept.user_id!=old.user_id {
                return Err("account-answer".into());
            }
            if !finish() {
                return Err("account-stopped".into());
            }
            self.clear_offer();
            session.unkept = false;
            self.upload.lock().expect("upload").clear();
            let previous = session.token();
            let mut known = self.save(session, &mut kept, grant)?;
            if trying.access != JobAccess::Basic && let Some(old) = previous && session.token().as_ref() != Some(&old) {
                let _ = self.ask("logout", Some(&old), None);
            }
            known.avatar_png = picture;
            Ok(Asked::In { known })
        })();
        if result.is_err() {
            finish();
            self.revoke_answer(given);
        }
        result
    }

    /// Only the public comparison code goes in the fragment. The webview cannot supply the URL.
    fn page_url(&self, page: Page) -> Result<String, String> {
        match page {
            Page::Account => Ok(format!("{HOME}/account")),
            Page::Connect => {
                let trying = self.trying.lock().expect("account lock");
                let code = &trying.as_ref().filter(|attempt| attempt.until > Instant::now()).ok_or("account-stopped")?.code;
                Ok(format!("{HOME}/connect#app/{CLIENT}/{code}"))
            }
        }
    }

    pub fn open(&self, page: Page) -> Result<(), String> {
        open_browser(self.page_url(page)?)
    }

    /// Gives up signing in.
    pub fn stop(&self) {
        *self.trying.lock().expect("account lock") = None;
    }

    /// Reads the name and the points anew; `None` when no one is signed in.
    pub fn look(&self) -> Result<Option<Known>, String> {
        match self.connected(|token, kept| {
            let picture = self.read(kept, token).map_err(|why| {
                // Do not keep displaying a cached identity if the grant is another's. An answer that is not understood ends nothing.
                if why == ANOTHERS { "account-ended".to_owned() } else { why }
            })?;
            let mut known = self.keep(kept)?;
            if !known.ended {
                known.avatar_png = picture;
            }
            Ok(known)
        }) {
            Ok(known) => Ok(Some(known)),
            Err(why) if matches!(why.as_str(), "account-ended" | "account-uncertain") => Ok(self.known()),
            Err(why) => Err(why),
        }
    }

    fn read(&self, kept: &mut Kept, token: &str) -> Result<Option<String>, String> {
        let profile = self.ask("profile", Some(token), None)?;
        // Never spend a different application's grant on a follow-up points request.
        let scope = if kept.avatar_granted { kept.job_access.scope(SCOPE) } else { OLD_SCOPE.to_owned() };
        let told = [&profile["client_id"], &profile["scope"]];
        if told != [CLIENT, scope.as_str()] {
            return Err(if told.iter().all(|value| value.is_string()) { ANOTHERS } else { "account-answer" }.into());
        }
        let id = plain(&profile["user_id"])?;
        if kept.user_id.as_deref().is_some_and(|old| old != id) {
            return Err(ANOTHERS.into());
        }
        kept.user_id = Some(id.into());
        let name = profile["display_name"].as_str().ok_or("account-answer")?.trim().to_owned();
        if name.is_empty() || name.chars().any(char::is_control) {
            return Err("account-answer".into());
        }
        let points = self.ask("points", Some(token), None)?["points"].as_i64().ok_or("account-answer")?;
        kept.name = name;
        kept.points = Some(points);
        Ok(profile["avatar_png"].as_str().filter(|s| kept.avatar_granted && avatar(s)).map(str::to_owned))
    }

    /// The body of a good answer, as JSON; any other is an error by its code. `body`: posted.
    fn ask(&self, what: &str, token: Option<&str>, body: Option<&Value>) -> Result<Value, String> {
        self.ask_after(what, token, body, &mut || Ok(()))
    }

    /// As `ask`; `before` is done once there is a connection, right before the body goes out, which it does not if that fails.
    fn ask_after(&self, what: &str, token: Option<&str>, body: Option<&Value>, before: &mut dyn FnMut() -> std::io::Result<()>) -> Result<Value, String> {
        let url = format!("{}/v1/auth/apps/{what}", self.home);
        let bearer = token.map(|token| format!("Bearer {token}"));
        let mut sent = false;
        let answer = if body.is_some() || what == "logout" {
            let mut request = self.agent.post(url);
            if let Some(bearer) = bearer {
                request = request.header("authorization", bearer);
            }
            match body {
                Some(body) => {
                    // DNS, connect and TLS failures before reading the body leave a rotating credential safe to retry.
                    let bytes = serde_json::to_vec(body).map_err(|_| "account-answer")?;
                    let request = request.content_type("application/json").header("content-length", bytes.len().to_string());
                    let mut body = session::Outgoing { bytes: std::io::Cursor::new(bytes), before, begun: false };
                    let answer = request.send(ureq::SendBody::from_reader(&mut body));
                    sent = body.begun;
                    answer
                }
                None => request.send_empty(),
            }
        } else {
            let mut request = self.agent.get(url);
            if let Some(bearer) = bearer {
                request = request.header("authorization", bearer);
            }
            request.call()
        };
        let mut answer = answer.map_err(|_| {
            if what == "refresh" && sent { "account-uncertain" } else { "account-unreachable" }
        })?;
        let status = answer.status();
        if !status.is_success() || (what == "handoff" && status != StatusCode::OK) {
            return Err(refused(status));
        }
        let read = answer.body_mut().with_config().limit(ANSWER_MAX).read_to_vec().map_err(|_| {
            if what == "refresh" { "account-uncertain" } else { "account-unreachable" }
        })?;
        Ok(serde_json::from_slice(&read).unwrap_or(Value::Null))
    }
}

fn shown(kept: &Kept) -> Known {
    let renew = matches!(kept.mode, Mode::Saved | Mode::Memory);
    let ended = (if renew { kept.refresh_until } else { kept.until }) <= now();
    let renew_at = (renew && !ended).then(|| kept.until.saturating_sub(session::EARLY));
    Known { name: kept.name.clone(), job_access:kept.job_access, avatar_png: None, points: kept.points, ended, mode: kept.mode, renew_at }
}

/// Opens one of the service's pages in the user's browser.
fn open_browser(url: String) -> Result<(), String> {
    use std::process::{Command, Stdio};
    let mut command = if cfg!(target_os = "macos") {
        Command::new("/usr/bin/open")
    } else if cfg!(target_os = "windows") {
        let mut command = Command::new("rundll32");
        command.arg("url.dll,FileProtocolHandler");
        command
    } else {
        Command::new("xdg-open")
    };
    command.arg(url).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
    let opened = if cfg!(target_os = "linux") {
        // It may stay until the browser ends.
        command.spawn().map(|mut opening| std::thread::spawn(move || opening.wait())).is_ok()
    } else {
        command.status().is_ok_and(|status| status.success())
    };
    if opened { Ok(()) } else { Err("account-page".into()) }
}

#[cfg(test)]
#[path = "account_tests.rs"]
mod tests;
