//! Anivata sign-in and the account shown in Studio.
//!
//! The browser opens the approval page with a public code. Studio polls for a short-lived, read-only grant.
//! Passwords stay in the browser. The system key store holds the access token. `account.json` remembers
//! the name, points, expiry and whether the user shared their avatar. The picture stays in memory.
//! Nothing is asked of the service unless the user signs in, out, or looks at the settings while signed in.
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

use crate::site::Secrets;

mod handoff;
pub use handoff::{Inbox, Selection};

const HOME: &str = "https://anivata.app";
const CLIENT: &str = "charamove-studio";
const OLD_SCOPE: &str = "profile points:read";
const SCOPE: &str = "profile avatar:read points:read";
/// What its token is kept under.
const SLOT: &str = "anivata-account";
const ASKING: Duration = Duration::from_secs(15);
const ANSWER_MAX: u64 = 64 * 1024;
/// The device code and the granted session have separate lifetimes (ED-92).
const CODE_TTL: u64 = 600;
const SESSION_TTL: u64 = 8 * 3600;
/// How much longer to wait between two questions once the service finds them too many.
const SLOWER: u64 = 5;

/// `account.json`.
#[derive(Serialize, Deserialize)]
struct Kept {
    name: String,
    // Sessions saved before the avatar permission was added keep their original scope.
    #[serde(default)]
    avatar_granted: bool,
    points: Option<i64>,
    /// When the sign-in ends, in seconds since 1970; 0 once it is known to have.
    until: u64,
}

/// The account as the page shows it.
#[derive(Clone, PartialEq, Debug, Serialize)]
pub struct Known {
    /// Empty when it could not be read yet.
    pub name: String,
    /// 64 × 64 PNG, in memory only and only after verifying this session.
    pub avatar_png: Option<String>,
    pub points: Option<i64>,
    /// It has to be signed in to again.
    pub ended: bool,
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
    /// Only an explicitly requested preview can be confirmed. Its transfer ID stays here.
    offered: Mutex<Option<handoff::Offer>>,
    /// Held while what is kept is changed: a look does not bring back what was signed out of meanwhile.
    changing: Mutex<()>,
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
            .timeout_global(Some(ASKING))
            .tls_config(TlsConfig::builder().provider(TlsProvider::NativeTls).root_certs(RootCerts::PlatformVerifier).build())
            .build()
            .new_agent();
        Self { file, secrets, agent, home: HOME.into(), trying: Mutex::default(), offered: Mutex::default(), changing: Mutex::default() }
    }

    fn kept(&self) -> Option<Kept> {
        serde_json::from_slice(&fs::read(&self.file).ok()?).ok()
    }

    fn keep(&self, kept: &Kept) -> Result<Known, String> {
        fs::write(&self.file, serde_json::to_vec_pretty(kept).map_err(|error| error.to_string())?).map_err(|error| error.to_string())?;
        Ok(shown(kept))
    }

    /// The account signed in to, as it was last read; nothing is asked of the service or the key store.
    pub fn known(&self) -> Option<Known> {
        self.kept().as_ref().map(shown)
    }

    /// Begins signing in; one begun before is given up.
    pub fn begin(&self) -> Result<Begun, String> {
        self.stop();
        let started = Instant::now();
        let given = self.ask("device", None, Some(&json!({ "client_id": CLIENT, "scope": SCOPE })))?;
        let code = plain(&given["user_code"])?;
        let bytes = code.as_bytes();
        // The page it is typed into is the one the studio opens, whatever the answer says.
        if bytes.len() != 9 || bytes[4] != b'-' || !bytes.iter().enumerate().all(|(at, byte)| at == 4 || byte.is_ascii_alphanumeric()) || given["verification_uri"] != format!("{}/connect", self.home) {
            return Err("account-answer".into());
        }
        let lasts = seconds(&given["expires_in"], CODE_TTL)?;
        let wait = seconds(&given["interval"], lasts)?;
        *self.trying.lock().expect("account lock") = Some(Trying { device: plain(&given["device_code"])?.into(), code: code.to_ascii_uppercase(), wait, until: started + Duration::from_secs(lasts) });
        Ok(Begun { code: code.into(), wait })
    }

    /// Whether the user has allowed what `begin` began. To be asked no sooner than after the wait it gives.
    pub fn asked(&self) -> Result<Asked, String> {
        let mut trying = self.trying.lock().expect("account lock").clone().ok_or("account-stopped")?;
        if Instant::now() >= trying.until {
            self.stop();
            return Err("account-code-ended".into());
        }
        let answer = self.ask("token", None, Some(&json!({ "client_id": CLIENT, "device_code": trying.device })));
        let state = answer.as_ref().ok().and_then(|answer| answer["status"].as_str()).unwrap_or_default().to_owned();
        let mut pause = 0;
        let ending = match (&answer, state.as_str()) {
            (Ok(answer), "authorized") => return self.enter(&trying, answer),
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
    fn enter(&self, trying: &Trying, given: &Value) -> Result<Asked, String> {
        let token = plain(&given["access_token"]);
        let _changing = self.changing.lock().expect("account lock");
        let wanted = || self.trying.lock().expect("account lock").as_ref().is_some_and(|held| held.device == trying.device);
        let before = self.kept();
        let mut stored = false;
        let kept = (|| {
            if !wanted() {
                return Err("account-stopped".to_owned());
            }
            let token = token.clone()?;
            if !token.starts_with("mat_") || given["token_type"] != "Bearer" || given["scope"] != SCOPE {
                return Err("account-answer".into());
            }
            let until = now() + seconds(&given["expires_in"], SESSION_TTL)?;
            self.clear_offer();
            self.secrets.set(SLOT, token).map_err(|_| "account-key-store")?;
            stored = true;
            let known = self.keep(&Kept { name: String::new(), avatar_granted: true, points: None, until })?;
            // A transient outage can be retried. A revoked or mismatched grant is never a successful sign-in.
            match self.read() {
                Ok(account) if account.ended => Err("account-ended".into()),
                Err(why) if matches!(why.as_str(), "account-unreachable" | "account-down" | "account-busy") => Ok(known),
                result => result,
            }
        })();
        let given_up = self.trying.lock().expect("account lock").take_if(|held| held.device == trying.device).is_none();
        match kept {
            Ok(known) if !given_up => Ok(Asked::In { known }),
            kept => {
                if stored {
                    self.secrets.forget(SLOT);
                    let _ = match before {
                        Some(before) => self.keep(&before).map(drop),
                        None => fs::remove_file(&self.file).map_err(|error| error.to_string()),
                    };
                }
                // Not to be left open there with no one here to use it.
                if let Ok(token) = token {
                    let _ = self.ask("logout", Some(token), None);
                }
                Err(kept.err().unwrap_or_else(|| "account-stopped".into()))
            }
        }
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
        let _changing = self.changing.lock().expect("account lock");
        match self.known() {
            Some(known) if !known.ended => match self.read() {
                Err(why) if why == "account-answer" => {
                    // Do not keep showing a cached identity when its grant no longer matches.
                    if let Ok(Some(token)) = self.secrets.get(SLOT) {
                        let _ = self.ask("logout", Some(&token), None);
                    }
                    self.clear_offer();
                    self.secrets.forget(SLOT);
                    self.keep(&Kept { name: known.name, avatar_granted: false, points: None, until: 0 }).map(Some)
                }
                result => result.map(Some),
            },
            Some(ended) => {
                self.clear_offer();
                self.secrets.forget(SLOT);
                Ok(Some(ended))
            }
            known => Ok(known),
        }
    }

    fn read(&self) -> Result<Known, String> {
        let kept = self.kept().ok_or("account-ended")?;
        let read = (|| {
            let token = self.secrets.get(SLOT).map_err(|_| "account-key-read")?.ok_or("account-ended")?;
            let profile = self.ask("profile", Some(&token), None)?;
            // Never spend a different application's grant on a follow-up points request.
            let scope = if kept.avatar_granted { SCOPE } else { OLD_SCOPE };
            if profile["client_id"] != CLIENT || profile["scope"] != scope || plain(&profile["user_id"]).is_err() {
                return Err("account-answer".to_owned());
            }
            let name = profile["display_name"].as_str().ok_or("account-answer")?.trim().to_owned();
            if name.is_empty() || name.chars().any(char::is_control) {
                return Err("account-answer".to_owned());
            }
            let points = self.ask("points", Some(&token), None)?["points"].as_i64().ok_or("account-answer")?;
            let mut known = self.keep(&Kept { name, points: Some(points), ..kept })?;
            if kept.avatar_granted && !known.ended {
                known.avatar_png = profile["avatar_png"].as_str().filter(|s| avatar(s)).map(str::to_owned);
            }
            Ok(known)
        })();
        match read {
            // Taken back in the account's own settings, or the account is closed.
            Err(why) if why == "account-ended" => {
                self.clear_offer();
                self.secrets.forget(SLOT);
                self.keep(&Kept { until: 0, ..kept })
            }
            read => read,
        }
    }

    /// Signs out; false when the service could not be told, and the sign-in still holds there until it ends.
    pub fn leave(&self) -> Result<bool, String> {
        self.stop();
        let _changing = self.changing.lock().expect("account lock");
        self.clear_offer();
        let holds = self.known().is_some_and(|known| !known.ended);
        let told = !holds
            || match self.secrets.get(SLOT) {
                Ok(Some(token)) => matches!(self.ask("logout", Some(&token), None).as_ref().map_err(String::as_str), Ok(_) | Err("account-ended")),
                Ok(None) => true,
                Err(_) => false,
            };
        self.secrets.forget(SLOT);
        match fs::remove_file(&self.file) {
            Err(error) if error.kind() != std::io::ErrorKind::NotFound => Err(error.to_string()),
            _ => Ok(told),
        }
    }

    /// The body of a good answer, as JSON; any other is an error by its code. `body`: posted.
    fn ask(&self, what: &str, token: Option<&str>, body: Option<&Value>) -> Result<Value, String> {
        let url = format!("{}/v1/auth/apps/{what}", self.home);
        let bearer = token.map(|token| format!("Bearer {token}"));
        let answer = if body.is_some() || what == "logout" {
            let mut request = self.agent.post(url);
            if let Some(bearer) = bearer {
                request = request.header("authorization", bearer);
            }
            match body {
                Some(body) => request.content_type("application/json").send(serde_json::to_vec(body).map_err(|error| error.to_string())?),
                None => request.send_empty(),
            }
        } else {
            let mut request = self.agent.get(url);
            if let Some(bearer) = bearer {
                request = request.header("authorization", bearer);
            }
            request.call()
        };
        let mut answer = answer.map_err(|_| "account-unreachable")?;
        let status = answer.status();
        if !status.is_success() || (what == "handoff" && status != StatusCode::OK) {
            return Err(refused(status));
        }
        let read = answer.body_mut().with_config().limit(ANSWER_MAX).read_to_vec().map_err(|_| "account-unreachable")?;
        Ok(serde_json::from_slice(&read).unwrap_or(Value::Null))
    }
}

fn shown(kept: &Kept) -> Known {
    Known { name: kept.name.clone(), avatar_png: None, points: kept.points, ended: kept.until <= now() }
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
