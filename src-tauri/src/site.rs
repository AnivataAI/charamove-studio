//! The site the studio is connected to: whose figures it opens and saves back.
//!
//! The owner makes a connection code on the site (`https://site.example#mfs_…`: its address and a key)
//! and pastes it here. The key edits the owner's figures and nothing else; it is kept in the system's
//! key store, the address in `site.json`.
//!
//! A figure of the site's stays on the site. Its packages are fetched to be looked at and edited, under
//! `site/<id>/` in the library, emptied each time it opens. Saving sends the record and the pictures it
//! names, never a package: the site applies the record itself, and what it made is fetched again, so
//! what is shown is what she wears. The site gives a manifest as it hashed it, so a package has one id
//! on both sides.
//!
//! What goes wrong is told by a short code (`site-…`) the page has words for.

use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::Duration;

use myriad_figure_edit::EditRecord;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use ureq::http::{StatusCode, Uri};
use ureq::tls::{RootCerts, TlsConfig, TlsProvider};

use crate::library::{Figure, Library, OnSite};

const RIG: &str = "/api/merope/rig";
/// What the key of a figure of the site's starts with; one kept here has its first package's id.
const FIGURE_PREFIX: &str = "site:";
const KEY_PREFIX: &str = "mfs_";
const KEY_BODY_CHARS: usize = 64;
/// The largest image the site takes (its `EDIT_IMAGE_MAX`).
const IMAGE_MAX: usize = 9 * 1024 * 1024;
/// No answer of the site's is larger: an atlas is tens of megabytes at most.
const ANSWER_MAX: u64 = 256 * 1024 * 1024;

/// Whether `key` is of a figure on the site, not one kept here.
pub fn is_site_key(key: &str) -> bool {
    key.starts_with(FIGURE_PREFIX)
}

/// Where the key is kept, by the site's address.
pub trait Secrets: Send + Sync {
    fn get(&self, site: &str) -> Result<Option<String>, String>;
    fn set(&self, site: &str, key: &str) -> Result<(), String>;
    fn forget(&self, site: &str);
}

/// The system's key store, under the app's own name. One kept there under its old name (moved.rs) is taken over when
/// it is first asked for: the system may ask the user about that, so not before.
pub struct SystemKeys {
    pub name: String,
    pub before: Option<String>,
}

impl SystemKeys {
    fn read(name: &str, site: &str) -> Result<Option<String>, String> {
        match keyring::Entry::new(name, site).and_then(|entry| entry.get_password()) {
            Ok(key) => Ok(Some(key)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(_) => Err("site-key-read".into()),
        }
    }
}

impl Secrets for SystemKeys {
    fn get(&self, site: &str) -> Result<Option<String>, String> {
        if let Some(key) = Self::read(&self.name, site)? {
            return Ok(Some(key));
        }
        let Some(before) = &self.before else { return Ok(None) };
        let key = Self::read(before, site)?;
        if let Some(key) = &key {
            let _ = self.set(site, key);
        }
        Ok(key)
    }

    fn set(&self, site: &str, key: &str) -> Result<(), String> {
        keyring::Entry::new(&self.name, site).and_then(|entry| entry.set_password(key)).map_err(|_| "site-key-store".into())
    }

    fn forget(&self, site: &str) {
        // Under the old name too: forgotten is forgotten.
        for name in [Some(&self.name), self.before.as_ref()].into_iter().flatten() {
            let _ = keyring::Entry::new(name, site).and_then(|entry| entry.delete_credential());
        }
    }
}

#[derive(Clone, PartialEq)]
struct Link {
    url: String,
    key: String,
}

/// `site.json`.
#[derive(Serialize, Deserialize)]
struct Kept {
    url: String,
}

/// Where a figure of the site's is saved and its versions are, and the package its edits are made on.
#[derive(Clone)]
struct Slot {
    key: String,
    edits: String,
    versions: String,
    base: Option<String>,
}

/// The site as the page shows it.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Shown {
    pub url: String,
    /// The kinds of change the site's own edit program takes.
    pub accepted: Vec<String>,
    pub figures: Vec<Figure>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Listed {
    figures: Vec<ListedFigure>,
    #[serde(default)]
    accepted_edits: Vec<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ListedFigure {
    kind: String,
    outfit_id: String,
    name: Option<String>,
    clothing_style: Option<String>,
    worn: bool,
    asset_id: Option<String>,
    edit_base: Option<String>,
    edits: String,
    versions: String,
}

#[derive(Deserialize)]
struct Versions {
    versions: Vec<Version>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Version {
    asset_id: String,
    made_at: String,
}

pub struct Site {
    file: PathBuf,
    secrets: Box<dyn Secrets>,
    agent: ureq::Agent,
    link: Mutex<Option<Link>>,
    slots: Mutex<Vec<Slot>>,
}

impl Site {
    pub fn new(file: PathBuf, secrets: Box<dyn Secrets>) -> Self {
        let agent = ureq::Agent::config_builder()
            .http_status_as_error(false)
            // The key goes to the address it was made for and nowhere else.
            .max_redirects(0)
            .max_redirects_will_error(false)
            .user_agent("charamove-studio")
            .timeout_connect(Some(Duration::from_secs(10)))
            // The site makes the package before it answers a save.
            .timeout_per_read(Some(Duration::from_secs(120)))
            .timeout_per_write(Some(Duration::from_secs(120)))
            .tls_config(TlsConfig::builder().provider(TlsProvider::NativeTls).root_certs(RootCerts::PlatformVerifier).build())
            .build()
            .new_agent();
        Self { file, secrets, agent, link: Mutex::default(), slots: Mutex::default() }
    }

    /// The address of the site connected to; nothing is asked of it.
    pub fn address(&self) -> Option<String> {
        serde_json::from_slice::<Kept>(&fs::read(&self.file).ok()?).ok().map(|kept| kept.url)
    }

    /// Connects by the code the site gave, once the site has taken its key.
    pub fn connect(&self, library: &Library, code: &str) -> Result<Shown, String> {
        let link = parse(code).ok_or("site-code")?;
        let (shown, slots) = self.list(&link)?;
        let before = self.address();
        self.secrets.set(&link.url, &link.key)?;
        let kept = serde_json::to_vec_pretty(&Kept { url: link.url.clone() }).map_err(|error| error.to_string())?;
        fs::write(&self.file, kept).map_err(|error| error.to_string())?;
        if let Some(before) = before.filter(|before| *before != link.url) {
            self.secrets.forget(&before);
        }
        *self.link.lock().expect("site lock") = Some(link);
        self.hear(library, &shown, slots);
        Ok(shown)
    }

    /// Gives the key back to the site and forgets the site here, whether or not it could be told: `false`
    /// when not, and the key still opens it.
    pub fn disconnect(&self, library: &Library) -> Result<bool, String> {
        let told = match self.link() {
            Ok(link) => match self.ask(&link, Ask::Delete, &format!("{RIG}/studio/connection")) {
                Ok(_) => true,
                Err(error) => error == "site-removed",
            },
            Err(_) => false,
        };
        if let Some(url) = self.address() {
            self.secrets.forget(&url);
        }
        match fs::remove_file(&self.file) {
            Err(error) if error.kind() != std::io::ErrorKind::NotFound => return Err(error.to_string()),
            _ => {}
        }
        *self.link.lock().expect("site lock") = None;
        self.slots.lock().expect("site lock").clear();
        library.set_away(Vec::new());
        Ok(told)
    }

    /// The site's figures as they are now.
    pub fn figures(&self, library: &Library) -> Result<Shown, String> {
        self.listed(library, &self.link()?)
    }

    /// Fetches what is needed to show and edit figure `key`: the package it plays, the one its edits are
    /// made on, the pictures its record names, and the list of its versions. Without the one its edits are
    /// made on, or a picture, it can still be looked at.
    pub fn open(&self, library: &Library, key: &str) -> Result<Figure, String> {
        let link = self.link()?;
        let shown = self.listed(library, &link)?;
        let mut figure = shown.figures.into_iter().find(|figure| figure.key == key).ok_or("site-gone")?;
        let slot = self.slot(key)?;
        let current = figure.current().to_owned();
        self.fetch(library, &link, &current)?;
        if let Some(base) = &slot.base {
            there(self.fetch(library, &link, base))?;
        }
        let lacks = !self.pictures(library, &link, &current)?;
        // Asked anew each time: a picture that was not to be had once may be there now.
        library.view_only(&current, lacks);
        let listed: Versions = self.json(&link, &slot.versions)?;
        // Oldest first, as the studio's own; the one she wears is always among the site's.
        let mut versions = listed.versions;
        versions.reverse();
        if let Some(index) = versions.iter().position(|version| version.asset_id == current) {
            figure.shown = Some(index);
            figure.versions = versions.iter().map(|version| version.asset_id.clone()).collect();
            if let Some(site) = &mut figure.site {
                site.made = versions.into_iter().map(|version| version.made_at).collect();
            }
        }
        library.set_away_figure(figure.clone());
        Ok(figure)
    }

    /// Saves the whole `record` on the site: the pictures it lacks, then the record. The figure plays what comes
    /// of it from then on. `shown` is the package the record was made looking at: when it plays another by now,
    /// nothing is saved (`site-changed`).
    pub fn save(&self, library: &Library, key: &str, shown: &str, record: &EditRecord) -> Result<(Figure, Value), String> {
        let link = self.link()?;
        let slot = self.slot(key)?;
        for hash in record.images() {
            let path = format!("{RIG}/edit-images/{hash}");
            if self.has(&link, &path)? {
                continue;
            }
            let png = library.image(hash)?;
            if png.len() > IMAGE_MAX {
                return Err("site-image-large".into());
            }
            self.ask(&link, Ask::Put(&png), &path)?;
        }
        let body = json!({ "assetId": shown, "record": record }).to_string();
        let made: Value = read(&self.ask(&link, Ask::Patch(body.as_bytes()), &slot.edits)?)?;
        // Saved, whatever becomes of fetching it.
        let figure = self.open(library, key).map_err(|_| "site-saved-not-shown")?;
        Ok((figure, made.get("outcomes").cloned().unwrap_or_else(|| json!([]))))
    }

    /// Fetches the pictures the record of package `id` names; whether all of them are here then.
    fn pictures(&self, library: &Library, link: &Link, id: &str) -> Result<bool, String> {
        let manifest: Value = serde_json::from_slice(&library.manifest(id)?).map_err(|error| error.to_string())?;
        let record = manifest.pointer("/anime25dPlayback/editRecord").cloned();
        let mut all = true;
        // A record this studio cannot read is one it cannot save either; she can still be looked at.
        if let Some(record) = record.and_then(|record| serde_json::from_value::<EditRecord>(record).ok()) {
            for hash in record.images() {
                if library.has_image(hash) {
                    continue;
                }
                match there(self.ask(link, Ask::Get, &format!("{RIG}/edit-images/{hash}")))? {
                    Some(png) => library.keep_known_image(hash, &png)?,
                    // The site could not make it again either.
                    None => all = false,
                }
            }
        }
        Ok(all)
    }

    /// Fetches version `id` of figure `key`, as last listed, with the pictures it was made with, to be looked at; she goes on wearing the one she wears.
    pub fn fetch_version(&self, library: &Library, key: &str, id: &str) -> Result<(), String> {
        if !library.away(key).ok_or("site-gone")?.versions.iter().any(|version| version == id) {
            return Err("not a version of this figure".into());
        }
        let link = self.link()?;
        self.fetch(library, &link, id)?;
        self.pictures(library, &link, id).map(drop)
    }

    /// Has her wear version `id` of figure `key` again, in place of `shown`.
    pub fn use_version(&self, library: &Library, key: &str, shown: &str, id: &str) -> Result<Figure, String> {
        let link = self.link()?;
        let slot = self.slot(key)?;
        let body = json!({ "assetId": shown, "version": id }).to_string();
        self.ask(&link, Ask::Post(body.as_bytes()), &format!("{}/use", slot.versions))?;
        self.open(library, key).map_err(|_| "site-saved-not-shown".into())
    }

    fn link(&self) -> Result<Link, String> {
        let mut link = self.link.lock().expect("site lock");
        if link.is_none() {
            let url = self.address().ok_or("site-none")?;
            let key = self.secrets.get(&url)?.ok_or("site-removed")?;
            *link = Some(Link { url, key });
        }
        Ok(link.clone().expect("just read"))
    }

    fn slot(&self, key: &str) -> Result<Slot, String> {
        self.slots.lock().expect("site lock").iter().find(|slot| slot.key == key).cloned().ok_or_else(|| "site-gone".into())
    }

    /// Asks `link` for its figures, and takes them for the site's, if that is still the site connected to.
    fn listed(&self, library: &Library, link: &Link) -> Result<Shown, String> {
        let (shown, slots) = self.list(link)?;
        // Held until it is written, so a disconnect meanwhile is not undone.
        let now = self.link.lock().expect("site lock");
        if now.as_ref() != Some(link) {
            return Err("site-none".into());
        }
        self.hear(library, &shown, slots);
        drop(now);
        Ok(shown)
    }

    fn hear(&self, library: &Library, shown: &Shown, slots: Vec<Slot>) {
        *self.slots.lock().expect("site lock") = slots;
        library.set_away(shown.figures.clone());
    }

    fn list(&self, link: &Link) -> Result<(Shown, Vec<Slot>), String> {
        let listed: Listed = self.json(link, &format!("{RIG}/studio/figures"))?;
        let mut slots = Vec::new();
        let mut figures = Vec::new();
        for found in listed.figures {
            // One not made into a figure yet has nothing to open.
            let Some(asset_id) = found.asset_id else { continue };
            if !found.edits.starts_with(RIG) || !found.versions.starts_with(RIG) {
                return Err("site-not-one".into());
            }
            let key = format!("{FIGURE_PREFIX}{}:{}:{}", link.url, found.kind, found.outfit_id);
            let named = |name: Option<String>| name.filter(|name| !name.trim().is_empty());
            figures.push(Figure {
                key: key.clone(),
                name: named(found.name).or_else(|| named(found.clothing_style)).unwrap_or_default(),
                versions: vec![asset_id],
                shown: None,
                aside: false,
                site: Some(OnSite { kind: found.kind, worn: found.worn, made: Vec::new() }),
            });
            slots.push(Slot { key, edits: found.edits, versions: found.versions, base: found.edit_base });
        }
        Ok((Shown { url: link.url.clone(), accepted: listed.accepted_edits, figures }, slots))
    }

    /// Fetches package `id`, unless it is here.
    fn fetch(&self, library: &Library, link: &Link, id: &str) -> Result<(), String> {
        if library.has_package(id) {
            return Ok(());
        }
        let manifest = self.ask(link, Ask::Get, &format!("{RIG}/studio/packages/{id}/manifest"))?;
        let atlas = self.ask(link, Ask::Get, &format!("{RIG}/assets/{id}"))?;
        library.keep_from_site(id, &manifest, &atlas)
    }

    fn has(&self, link: &Link, path: &str) -> Result<bool, String> {
        let answer = self
            .agent
            .head(format!("{}{path}", link.url))
            .header("authorization", format!("Bearer {}", link.key))
            .call()
            .map_err(unreached)?;
        Ok(answer.status() == StatusCode::OK)
    }

    fn json<T: serde::de::DeserializeOwned>(&self, link: &Link, path: &str) -> Result<T, String> {
        read(&self.ask(link, Ask::Get, path)?)
    }

    /// The body of a good answer; any other is an error by its code.
    fn ask(&self, link: &Link, ask: Ask<'_>, path: &str) -> Result<Vec<u8>, String> {
        let url = format!("{}{path}", link.url);
        let bearer = format!("Bearer {}", link.key);
        const JSON: &str = "application/json";
        let answer = match ask {
            Ask::Get => self.agent.get(url).header("authorization", bearer).call(),
            Ask::Delete => self.agent.delete(url).header("authorization", bearer).call(),
            Ask::Put(body) => self.agent.put(url).header("authorization", bearer).content_type("image/png").send(body),
            Ask::Patch(body) => self.agent.patch(url).header("authorization", bearer).content_type(JSON).send(body),
            Ask::Post(body) => self.agent.post(url).header("authorization", bearer).content_type(JSON).send(body),
        };
        let mut answer = answer.map_err(unreached)?;
        let status = answer.status();
        let body = answer.body_mut().with_config().limit(ANSWER_MAX).read_to_vec().map_err(unreached)?;
        if status.is_success() {
            return Ok(body);
        }
        Err(refused(status, &body))
    }
}

enum Ask<'a> {
    Get,
    Delete,
    Put(&'a [u8]),
    Patch(&'a [u8]),
    Post(&'a [u8]),
}

fn read<T: serde::de::DeserializeOwned>(body: &[u8]) -> Result<T, String> {
    serde_json::from_slice(body).map_err(|_| "site-not-one".into())
}

/// `None` for what the site answered it does not have.
fn there<T>(answer: Result<T, String>) -> Result<Option<T>, String> {
    match answer {
        Ok(found) => Ok(Some(found)),
        Err(error) if matches!(error.as_str(), "site-gone" | "site-not-one") => Ok(None),
        Err(error) => Err(error),
    }
}

fn unreached(_: ureq::Error) -> String {
    "site-unreachable".into()
}

/// What the site's refusal comes to here.
fn refused(status: StatusCode, body: &[u8]) -> String {
    let body: Value = serde_json::from_slice(body).unwrap_or(Value::Null);
    let text = |key: &str| body.get(key).and_then(Value::as_str);
    match (status.as_u16(), text("code")) {
        (401, _) => "site-removed".into(),
        (_, Some("rig_asset_changed" | "rig_version_unavailable" | "edit_record_basis_changed")) => "site-changed".into(),
        (_, Some("host_moved")) => "site-moved".into(),
        (_, Some("merope_disabled")) => "site-off".into(),
        (_, Some("edit_image_too_large")) => "site-image-large".into(),
        (_, Some("edit_base_missing")) => "site-no-base".into(),
        (404, Some(_)) => "site-gone".into(),
        (429, _) => "site-busy".into(),
        // What stands before the site answers for it while it is not up.
        (502..=504, _) => "site-unreachable".into(),
        // A page, or a site without these routes.
        (300..=399, _) | (404, None) => "site-not-one".into(),
        _ => format!("site-refused {}", text("error").map_or_else(|| status.to_string(), str::to_owned)),
    }
}

/// `https://site.example#mfs_…`, as the site gives it.
fn parse(code: &str) -> Option<Link> {
    let (url, key) = code.trim().rsplit_once('#')?;
    let url = url.trim_end_matches('/');
    let address: Uri = url.parse().ok()?;
    let known = matches!(address.scheme_str(), Some("http" | "https")) && address.host().is_some_and(|host| !host.is_empty());
    // Nothing but a place: no name or word to sign in with, no question.
    let plain = address.query().is_none() && !address.authority()?.as_str().contains('@');
    let body = key.strip_prefix(KEY_PREFIX)?;
    let whole = body.len() == KEY_BODY_CHARS && body.bytes().all(|byte| matches!(byte, b'0'..=b'9' | b'a'..=b'f'));
    (known && plain && whole).then(|| Link { url: url.to_owned(), key: key.to_owned() })
}

#[cfg(test)]
#[path = "site_tests.rs"]
mod tests;
