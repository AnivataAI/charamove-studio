//! Only this module reads credentials. Never serialize a grant or a session, even for error reporting.

use super::*;

pub(super) const EARLY: u64 = 5 * 60;
const IDLE: u64 = 90 * 24 * 3600;
const RETRY: Duration = Duration::from_secs(60);

#[derive(Clone, Copy, Debug, Default, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Mode {
    #[default]
    Legacy,
    Short,
    Memory,
    Saved,
    /// A refresh might already have been consumed. Do not send it to the refresh endpoint again.
    Uncertain,
}

#[derive(Default)]
pub(super) struct Session {
    pub(super) access: Option<String>,
    refresh: Option<String>,
    retry: Option<(Instant, String)>,
    /// The key store did not take this sign-in's credential: it is not asked to again, as it may ask the user each time.
    pub(super) unkept: bool,
}

impl Session {
    pub(super) fn token(&self) -> Option<String> {
        self.refresh.clone().or_else(|| self.access.clone())
    }
}

pub(super) struct Grant {
    pub(super) access: String,
    refresh: Option<String>,
    until: u64,
    refresh_until: u64,
}

/// A body that has `before` done right before its first byte is taken.
pub(super) struct Outgoing<'a> {
    pub(super) bytes: std::io::Cursor<Vec<u8>>,
    pub(super) before: &'a mut dyn FnMut() -> std::io::Result<()>,
    pub(super) begun: bool,
}

impl std::io::Read for Outgoing<'_> {
    fn read(&mut self, buffer: &mut [u8]) -> std::io::Result<usize> {
        if !self.begun {
            (self.before)()?;
            self.begun = true;
        }
        self.bytes.read(buffer)
    }
}

fn token(value: &str, prefix: &str) -> bool {
    value.strip_prefix(prefix).is_some_and(|s| s.len() == 52 && s.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'_' | b'-')))
}

impl Grant {
    pub(super) fn parse(answer: &Value, access_scope: JobAccess) -> Result<Self, String> {
        let access = plain(&answer["access_token"])?;
        if !token(access, "mat_") || answer["status"] != "authorized" || answer["token_type"] != "Bearer"
            || answer["scope"] != access_scope.scope(SCOPE) || answer.get("client_id").is_some_and(|client| client != CLIENT) {
            return Err("account-answer".into());
        }
        let at = now();
        let (refresh, refresh_until) = match (answer.get("refresh_token"), answer.get("refresh_expires_in")) {
            (None, None) => (None, 0),
            (Some(Value::String(key)), Some(ttl)) if token(key, "mrt_") => (Some(key.clone()), at + seconds(ttl, IDLE)?),
            _ => return Err("account-answer".into()),
        };
        let until = at + seconds(&answer["expires_in"], if refresh.is_some() { 3600 } else { SESSION_TTL })?;
        Ok(Self { access: access.into(), refresh, until, refresh_until })
    }
}

impl Account {
    pub(super) fn slot(&self) -> String {
        format!("{CLIENT}:refresh:{}", self.home)
    }

    fn forget(&self) {
        self.secrets.forget(&self.slot());
        if self.home == HOME {
            self.secrets.forget(SLOT);
        }
    }

    fn revoke(&self, token: &str) -> bool {
        matches!(self.ask("logout", Some(token), None).as_ref().map_err(String::as_str), Ok(_) | Err("account-ended"))
    }

    pub(super) fn revoke_answer(&self, given: &Value) {
        if let Some(access) = given["access_token"].as_str().filter(|s| token(s, "mat_")) {
            self.revoke(access);
        }
    }

    /// Only metadata goes to the file. A locked or unavailable keychain leaves the session in this process.
    pub(super) fn save(&self, session: &mut Session, kept: &mut Kept, grant: Grant) -> Result<Known, String> {
        kept.until = grant.until;
        kept.refresh_until = grant.refresh_until;
        let unkept = session.unkept;
        kept.mode = match grant.refresh.as_deref() {
            None => Mode::Short,
            Some(key) if !unkept && self.secrets.set(&self.slot(), key).is_ok() => Mode::Saved,
            Some(_) => Mode::Memory,
        };
        if kept.mode != Mode::Saved && !unkept {
            self.secrets.forget(&self.slot());
        }
        if self.home == HOME {
            self.secrets.forget(SLOT);
        }
        let known = self.keep(kept).inspect_err(|_| self.forget())?;
        *session = Session { access: Some(grant.access), refresh: grant.refresh, retry: None, unkept: kept.mode == Mode::Memory };
        Ok(known)
    }

    fn restore(&self, session: &mut Session, kept: &mut Kept) -> Result<(), String> {
        if session.access.is_some() || session.refresh.is_some() {
            return Ok(());
        }
        let (slot, prefix) = match kept.mode {
            Mode::Saved => (self.slot(), "mrt_"),
            Mode::Legacy if self.home == HOME => (SLOT.to_owned(), "mat_"),
            _ => return Err("account-ended".into()),
        };
        let key = self.secrets.get(&slot).map_err(|_| "account-key-read")?.filter(|key| token(key, prefix)).ok_or("account-ended")?;
        if kept.mode == Mode::Legacy {
            kept.mode = Mode::Short;
            self.keep(kept)?;
            self.secrets.forget(SLOT);
            session.access = Some(key);
        } else {
            session.refresh = Some(key);
        }
        Ok(())
    }

    fn renew(&self, session: &mut Session, kept: &mut Kept) -> Result<(), String> {
        if let Some((after, why)) = &session.retry && Instant::now() < *after {
            return Err(why.clone());
        }
        let key = session.refresh.as_deref().ok_or("account-ended")?;
        let before = kept.mode;
        // A crash or a lost reply between consumption and replacement must not replay an old token at startup.
        // Until the token is about to go out nothing is uncertain: closing the studio while it connects costs nothing.
        let mut unsaved = false;
        let answer = self.ask_after("refresh", None, Some(&json!({ "client_id": CLIENT, "refresh_token": key })), &mut || {
            kept.mode = Mode::Uncertain;
            self.keep(kept).map(drop).map_err(|why| {
                kept.mode = before;
                unsaved = true;
                std::io::Error::other(why)
            })
        });
        if unsaved {
            return Err("account-save".into());
        }
        match answer {
            Ok(answer) => {
                let grant = Grant::parse(&answer,kept.job_access).ok().filter(|g| {
                    g.refresh.as_deref().is_some_and(|next| next != key) && session.access.as_ref() != Some(&g.access)
                });
                if let Some(grant) = grant && self.save(session, kept, grant).is_ok() {
                    return Ok(());
                }
                self.revoke_answer(&answer);
                Err("account-ended".into())
            }
            Err(why) if matches!(why.as_str(), "account-busy" | "account-unreachable") => {
                if kept.mode != before {
                    kept.mode = before;
                    self.keep(kept)?;
                }
                session.retry = Some((Instant::now() + RETRY, why.clone()));
                Err(why)
            }
            Err(why) if why == "account-ended" => Err(why),
            Err(_) => Err("account-uncertain".into()),
        }
    }

    /// Serialize restoration, rotation and every authenticated operation including the two manual handoff steps.
    /// A failed operation is never replayed, even if the access token expired in flight.
    pub(super) fn connected<T>(&self, act: impl FnOnce(&str, &mut Kept) -> Result<T, String>) -> Result<T, String> {
        let mut session = self.changing.lock().expect("account lock");
        let mut kept = self.kept().ok_or("account-ended")?;
        let expired = shown(&kept).ended;
        if kept.mode == Mode::Uncertain && (expired || session.access.is_none()) {
            // Only explicit sign-out may use an uncertain credential. Never try to rotate it a second time.
            self.clear_offer();
            return Err("account-ended".into());
        }
        let result = (|| {
            if expired {
                return Err("account-ended".into());
            }
            self.restore(&mut session, &mut kept)?;
            if matches!(kept.mode, Mode::Saved | Mode::Memory) && (session.access.is_none() || kept.until <= now() + EARLY)
                && let Err(why) = self.renew(&mut session, &mut kept)
                && (why == "account-ended" || session.access.is_none() || kept.until <= now()) {
                return Err(why);
            }
            act(session.access.as_deref().ok_or("account-ended")?, &mut kept)
        })();
        if result.as_ref().is_err_and(|why| why == "account-ended") {
            self.clear_offer();
            let old = std::mem::take(&mut *session);
            self.forget();
            if kept.until != 0 || kept.refresh_until != 0 {
                kept.until = 0;
                kept.refresh_until = 0;
                kept.mode = Mode::Short;
                self.keep(&kept)?;
            }
            if !expired && let Some(token) = old.refresh.or(old.access) {
                self.revoke(&token);
            }
        }
        result
    }

    /// Never refresh just to sign out. Revoke the whole family even when the access token expired.
    pub fn leave(&self) -> Result<bool, String> {
        self.upload.lock().expect("upload").clear();
        self.stop();
        let mut session = self.changing.lock().expect("account lock");
        self.stop();
        self.clear_offer();
        let old = std::mem::take(&mut *session);
        let kept = self.kept();
        let key = match old.refresh.or(old.access) {
            Some(key) => Ok(Some(key)),
            None => match kept.as_ref().map(|kept| kept.mode) {
                Some(Mode::Saved | Mode::Uncertain) => self.secrets.get(&self.slot()).map(|value| value.filter(|s| token(s, "mrt_"))),
                Some(Mode::Legacy) if self.home == HOME => self.secrets.get(SLOT).map(|value| value.filter(|s| token(s, "mat_"))),
                _ => Ok(None),
            }
        };
        self.forget();
        let removed = fs::remove_file(&self.file);
        let told = match key {
            Ok(Some(token)) => self.revoke(&token),
            Ok(None) => kept.is_none_or(|kept| kept.until.max(kept.refresh_until) <= now()),
            Err(_) => false,
        };
        match removed {
            Err(error) if error.kind() != std::io::ErrorKind::NotFound => Err("account-save".into()),
            _ => Ok(told),
        }
    }
}
