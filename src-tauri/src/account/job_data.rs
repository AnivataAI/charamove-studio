//! Fixed operations only. No filesystem paths, raw URLs or access credentials cross IPC.
use super::character::{CharacterRequest as Req, CharacterResult as Out, JobAccess, JobProblem as Fail};
use base64::{Engine, engine::general_purpose::STANDARD};
use serde_json::{Value, json};
use std::sync::Mutex;
use std::time::{Duration, Instant};

#[derive(Default)]
pub(super) struct Upload {
    batch: String,
    bytes: Vec<u8>,
    touched: Option<Instant>,
}
impl Upload {
    pub(super) fn clear(&mut self) {
        *self = Self::default();
    }
    fn append(&mut self, batch: String, offset: u32, chunk: String, last: bool) -> Result<Call, Fail> {
        if !hex(&batch, 32) || chunk.len() > 49152 || chunk.is_empty() {
            return Err(Fail::Invalid);
        }
        if offset == 0 || self.touched.is_some_and(|t| t.elapsed() > Duration::from_secs(60)) {
            self.clear();
            self.batch = batch.clone();
        }
        if self.batch != batch || self.bytes.len() != offset as usize {
            return Err(Fail::Conflict);
        }
        let bytes = STANDARD.decode(chunk).map_err(|_| Fail::Invalid)?;
        if self.bytes.len() + bytes.len() > 10 * 1024 * 1024 {
            self.clear();
            return Err(Fail::Limit);
        }
        self.touched = Some(Instant::now());
        self.bytes.extend(bytes);
        if !last {
            return Ok(Call::Local(Out::Received));
        }
        let data = std::mem::take(self).bytes;
        let media = if data.starts_with(b"\x89PNG\r\n\x1a\n") {
            "image/png"
        } else if data.starts_with(b"\xff\xd8\xff") {
            "image/jpeg"
        } else if data.starts_with(b"RIFF") && data.get(8..12) == Some(b"WEBP") {
            "image/webp"
        } else {
            return Err(Fail::Invalid);
        };
        Ok(Call::Http(Http {
            body: data,
            mime: media,
            ..Http::new("pictures".into(), Kind::Picture, true)
        }))
    }
}
pub(super) enum Call {
    Local(Out),
    Http(Http),
    Import(String),
}
pub(super) enum Kind {
    Workspaces,
    Library,
    Models,
    Picture,
    Check,
    Job,
    List,
}
pub(super) struct Http {
    pub path: String,
    pub kind: Kind,
    pub post: bool,
    pub mime: &'static str,
    pub body: Vec<u8>,
    pub key: Option<String>,
}
impl Http {
    fn new(path: String, kind: Kind, post: bool) -> Self {
        Self {
            path,
            kind,
            post,
            mime: "application/json",
            body: vec![],
            key: None,
        }
    }
}
pub(super) fn hex(s: &str, size: usize) -> bool {
    s.len() == size && s.bytes().all(|b| b.is_ascii_hexdigit() && !b.is_ascii_uppercase())
}
pub(super) fn valid_workspace(id: &str) -> bool {
    id.starts_with("org_") && (5..=80).contains(&id.len())
        && id.bytes().all(|c| c.is_ascii_alphanumeric() || matches!(c, b'_'|b'-'))
}
pub(super) fn prepare(access: JobAccess, request: Req, buffer: &Mutex<Upload>) -> Result<Call, Fail> {
    if access == JobAccess::Basic
        || (!access.generate() && !matches!(request, Req::List { .. } | Req::Get { .. } | Req::Import { .. }))
    {
        return Err(Fail::Forbidden);
    }
    let library = matches!(request, Req::Library { .. });
    if (library || matches!(request, Req::Workspaces)) && access != JobAccess::Sync {
        return Err(Fail::Forbidden);
    }
    let http = match request {
        Req::Workspaces => Http::new("workspaces".into(),Kind::Workspaces,false),
        Req::Models => Http::new("models".into(), Kind::Models, false),
        Req::Upload {
            batch,
            offset,
            chunk,
            last,
        } => {
            return buffer
                .lock()
                .map_err(|_| Fail::Busy)?
                .append(batch, offset, chunk, last);
        }
        Req::Discard { batch } => {
            let mut file = buffer.lock().map_err(|_| Fail::Busy)?;
            if file.batch == batch {
                file.clear();
            }
            return Ok(Call::Local(Out::Received));
        }
        Req::Check { picture } if hex(&picture, 64) => {
            Http::new(format!("pictures/{picture}/check"), Kind::Check, true)
        }
        Req::Create {
            picture,
            make,
            model,
            max_points,
            rights_statement,
            key,
        } if hex(&picture, 64)
            && hex(&key, 32)
            && matches!(make.as_str(), "bust" | "figure")
            && !model.trim().is_empty()
            && model.len() <= 64
            && !model.chars().any(char::is_control)
            && rights_statement == "2026-12-28" =>
        {
            let body = json!({"picture":picture,"make":make,"model":model,"max_points":max_points,"rights_statement":rights_statement});
            Http {
                body: body.to_string().into_bytes(),
                key: Some(key),
                ..Http::new("jobs".into(), Kind::Job, true)
            }
        }
        Req::List { after } | Req::Library { after } => {
            let mut path = String::from(if library {"characters?limit=20"} else {"jobs?limit=20"});
            if let Some(cursor) = after {
                if cursor.is_empty()
                    || cursor.len() > 256
                    || !cursor
                        .bytes()
                        .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'_' | b'-'))
                {
                    return Err(Fail::Invalid);
                }
                path.push_str("&after=");
                path.push_str(&cursor);
            }
            Http::new(path, if library {Kind::Library} else {Kind::List}, false)
        }
        Req::Get { id } if hex(&id, 32) => Http::new(format!("jobs/{id}"), Kind::Job, false),
        Req::Cancel { id } if hex(&id, 32) => Http::new(format!("jobs/{id}/cancel"), Kind::Job, true),
        Req::Import { id } if hex(&id, 32) => return Ok(Call::Import(id)),
        _ => return Err(Fail::Invalid),
    };
    Ok(Call::Http(http))
}
pub(super) fn response(status: u16, kind: Kind, bytes: &[u8]) -> Result<Out, Fail> {
    match status {
        200..=202 => (),
        401 => return Err(Fail::Expired),
        403 => return Err(Fail::Forbidden),
        404 | 410 => return Err(Fail::NotFound),
        402 => return Err(Fail::Points),
        409 => return Err(Fail::Conflict),
        429 => return Err(Fail::Busy),
        413 => return Err(Fail::Limit),
        400 | 422 => return Err(Fail::Rejected),
        _ => return Err(Fail::Offline),
    }
    let mut body: Value = serde_json::from_slice(bytes).map_err(|_| Fail::Invalid)?;
    match kind {
        Kind::Picture => Ok(Out::Picture {
            picture: body["picture"]["id"]
                .as_str()
                .filter(|s| hex(s, 64))
                .ok_or(Fail::Invalid)?
                .into(),
        }),
        Kind::Check => {
            let check = &body["check"];
            Ok(Out::Check {
                checked: check["checked"].as_bool().ok_or(Fail::Invalid)?,
                suitable: check["suitable"].as_bool().ok_or(Fail::Invalid)?,
                problems: serde_json::from_value(check["problems"].clone()).map_err(|_| Fail::Invalid)?,
            })
        }
        Kind::Job => Ok(Out::Job {
            job: serde_json::from_value(body).map_err(|_| Fail::Invalid)?,
        }),
        Kind::Models => Ok(Out::Models {
            default: body["default"].as_str().ok_or(Fail::Invalid)?.into(),
            models: serde_json::from_value(body["models"].take()).map_err(|_| Fail::Invalid)?,
        }),
        Kind::Workspaces => Ok(Out::Workspaces {
            workspaces: serde_json::from_value(body["workspaces"].take()).map_err(|_| Fail::Invalid)?,
        }),
        Kind::Library => Ok(Out::Library {
            characters: serde_json::from_value(body["characters"].take()).map_err(|_| Fail::Invalid)?,
            next: serde_json::from_value(body["next"].take()).map_err(|_| Fail::Invalid)?,
        }),
        Kind::List => Ok(Out::List {
            jobs: serde_json::from_value(body["jobs"].take()).map_err(|_| Fail::Invalid)?,
            next: serde_json::from_value(body["next"].take()).map_err(|_| Fail::Invalid)?,
        }),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn jobs_validate_scope_paths_and_chunk_order() {
        let buffer = Mutex::default();
        assert!(matches!(
            prepare(JobAccess::Basic, Req::List { after: None }, &buffer),
            Err(Fail::Forbidden)
        ));
        assert!(matches!(
            prepare(JobAccess::History, Req::Cancel { id: "a".repeat(32) }, &buffer),
            Err(Fail::Forbidden)
        ));
        assert!(matches!(
            prepare(
                JobAccess::Both,
                Req::Get {
                    id: "../balance".into()
                },
                &buffer
            ),
            Err(Fail::Invalid)
        ));
        assert!(matches!(
            prepare(
                JobAccess::Both,
                Req::List {
                    after: Some("x&limit=100".into())
                },
                &buffer
            ),
            Err(Fail::Invalid)
        ));
        let send = |offset, last| {
            prepare(
                JobAccess::Generate,
                Req::Upload {
                    batch: "b".repeat(32),
                    offset,
                    chunk: "iVBORw0KGgo=".into(),
                    last,
                },
                &buffer,
            )
        };
        assert!(matches!(send(0, false), Ok(Call::Local(Out::Received))));
        assert!(matches!(send(7, true), Err(Fail::Conflict)));
        assert!(matches!(send(8, true), Ok(Call::Http(Http { mime: "image/png", .. }))));
        assert!(matches!(send(8, true), Err(Fail::Conflict)));
        assert!(matches!(response(402, Kind::Job, b""), Err(Fail::Points)));
    }
}
