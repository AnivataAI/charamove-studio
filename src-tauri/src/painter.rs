//! The image service the user has: what redraws a layer by words, with a key of the user's own.
//!
//! Which service and model is in `image-service.json`, the key in the system's key store. It goes to that
//! service's own address and nowhere else. Besides the ones known here it may be any that answers as OpenAI does
//! (`Service::Compatible`), at an address of the user's.
//!
//! A layer is sent as it lies on the figure, cut to what is drawn and widened to a shape the services draw in,
//! with her finished picture at the same place beside it to go by. What comes back is brought to the layer's own
//! pixels again (`Frame`), so that it can take the old picture's place.
//!
//! What goes wrong is told by a short code (`image-…`) the page has words for.

use std::fs;
use std::net::IpAddr;
use std::path::PathBuf;
use std::time::Duration;

use base64::Engine;
use base64::engine::general_purpose::STANDARD as BASE64;
use image::{Rgba, RgbaImage, imageops};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use ureq::http::{StatusCode, Uri};
use ureq::tls::{RootCerts, TlsConfig, TlsProvider};

use crate::secrets::Secrets;

/// How long a picture may take: the services say minutes for a large one.
const PAINTING: Duration = Duration::from_secs(300);
const CHECKING: Duration = Duration::from_secs(30);
const ANSWER_MAX: u64 = 96 * 1024 * 1024;
/// The longest a request may be, characters.
const WORDS_MAX: usize = 1000;
const MODEL_MAX: usize = 200;
/// Between the parts of a form.
const BOUNDARY: &str = "figure-editor-6b1f0c94e27d4a58";
/// Below this a see-through picture's alpha is the model's noise.
const CLEAR: u8 = 16;

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Service {
    Google,
    Openai,
    Openrouter,
    /// Any that answers as OpenAI does; its address and model are the user's to say.
    Compatible,
}

impl Service {
    fn address(self) -> &'static str {
        match self {
            Self::Google => "https://generativelanguage.googleapis.com/v1beta",
            Self::Openai => "https://api.openai.com/v1",
            Self::Openrouter => "https://openrouter.ai/api/v1",
            Self::Compatible => "",
        }
    }

    /// The models that give a picture with nothing behind it; the first unless another is chosen.
    fn models(self) -> &'static [&'static str] {
        match self {
            Self::Google => &["gemini-nano-banana-3"],
            Self::Openai => &["gpt-image-2.6-sunburst", "gpt-image-2.6-flare"],
            Self::Openrouter => &["google/gemini-nano-banana-3", "openai/gpt-image-2.6-sunburst", "openai/gpt-image-2.6-flare"],
            Self::Compatible => &[],
        }
    }

    /// What its key is kept under.
    fn slot(self) -> &'static str {
        match self {
            Self::Google => "image-service:google",
            Self::Openai => "image-service:openai",
            Self::Openrouter => "image-service:openrouter",
            Self::Compatible => "image-service:compatible",
        }
    }
}

/// The service in use and its model.
#[derive(Clone, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Chosen {
    pub service: Service,
    pub model: String,
    /// Where a `Compatible` one is, up to what is asked of it; the others' own are known.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub address: Option<String>,
    /// It took no key: none is looked for, so that one left of another's is never sent to it.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub keyless: bool,
}

impl Chosen {
    /// It is on this computer or its network: no proxy stands between.
    fn near(&self) -> bool {
        self.address.as_deref().is_some_and(near)
    }
}

/// What is posted, and its kind.
struct Sent {
    kind: String,
    bytes: Vec<u8>,
}

pub struct Painter {
    file: PathBuf,
    secrets: Box<dyn Secrets>,
    agent: ureq::Agent,
    /// Where all of them are, for a test.
    address: Option<String>,
}

impl Painter {
    pub fn new(file: PathBuf, secrets: Box<dyn Secrets>) -> Self {
        let agent = ureq::Agent::config_builder()
            .http_status_as_error(false)
            // The key goes to the service it is of and nowhere else.
            .max_redirects(0)
            .max_redirects_will_error(false)
            .user_agent("figure-editor")
            .timeout_connect(Some(Duration::from_secs(10)))
            .tls_config(TlsConfig::builder().provider(TlsProvider::NativeTls).root_certs(RootCerts::PlatformVerifier).build())
            .build()
            .new_agent();
        Self { file, secrets, agent, address: None }
    }

    /// What is in use; nothing is asked of it.
    pub fn chosen(&self) -> Option<Chosen> {
        serde_json::from_slice::<Chosen>(&fs::read(&self.file).ok()?).ok().filter(|chosen| known(chosen).is_ok())
    }

    /// Takes `service` into use, once it has taken the key.
    pub fn connect(&self, mut chosen: Chosen, key: &str) -> Result<Chosen, String> {
        let own = chosen.service == Service::Compatible;
        if own {
            chosen.address = Some(address_of(chosen.address.as_deref().unwrap_or_default()).ok_or("image-address")?);
            chosen.model = chosen.model.trim().into();
        }
        known(&chosen)?;
        let key = key.trim();
        // One on this computer may ask for none.
        chosen.keyless = own && key.is_empty();
        if (key.is_empty() && !own) || !key.bytes().all(|byte| byte.is_ascii_graphic()) {
            return Err("image-key".into());
        }
        let path = match chosen.service {
            Service::Google => format!("/models/{}", chosen.model),
            Service::Openai | Service::Compatible => "/models".into(),
            Service::Openrouter => "/key".into(),
        };
        match self.ask(&chosen, key, &path, None) {
            // A key made for some things only: known, and not let to list the models.
            Err(why) if (own || chosen.service == Service::Openai) && why.contains("Missing scopes") => {}
            // A page, or nothing: not where such a service is.
            Ok(answer) if own && !answer["data"].is_array() => return Err("image-address-wrong".into()),
            Err(why) if own && why == "image-model" => return Err("image-address-wrong".into()),
            answer => drop(answer?),
        }
        let before = self.chosen();
        if chosen.keyless {
            self.secrets.forget(chosen.service.slot());
        } else {
            self.secrets.set(chosen.service.slot(), key).map_err(|_| "image-key-store")?;
        }
        self.keep(&chosen)?;
        if let Some(before) = before.filter(|before| before.service != chosen.service) {
            self.secrets.forget(before.service.slot());
        }
        Ok(chosen)
    }

    /// Draws with another model of the service in use from now on.
    pub fn draw_with(&self, model: String) -> Result<Chosen, String> {
        let chosen = Chosen { model: model.trim().into(), ..self.chosen().ok_or("image-none-connected")? };
        known(&chosen)?;
        self.keep(&chosen)?;
        Ok(chosen)
    }

    pub fn disconnect(&self) -> Result<(), String> {
        if let Some(chosen) = self.chosen() {
            self.secrets.forget(chosen.service.slot());
        }
        match fs::remove_file(&self.file) {
            Err(error) if error.kind() != std::io::ErrorKind::NotFound => Err(error.to_string()),
            _ => Ok(()),
        }
    }

    fn keep(&self, chosen: &Chosen) -> Result<(), String> {
        fs::write(&self.file, serde_json::to_vec_pretty(chosen).map_err(|error| error.to_string())?).map_err(|error| error.to_string())
    }

    /// `layer` drawn anew by `words`: a picture of the same size, to put in its place. `figure` is all of her as
    /// she is painted, and `place` where the layer lies on that, in its pixels.
    pub fn repaint(&self, layer: &RgbaImage, figure: &RgbaImage, place: [f64; 4], words: &str) -> Result<RgbaImage, String> {
        let words = words.trim();
        if words.is_empty() || words.chars().count() > WORDS_MAX {
            return Err("image-words".into());
        }
        let chosen = self.chosen().ok_or("image-none-connected")?;
        let own = chosen.service == Service::Compatible;
        let key = if chosen.keyless { String::new() } else { self.secrets.get(chosen.service.slot()).map_err(|_| "image-key-read")?.ok_or("image-key-read")? };
        let frame = if own { Frame::common(layer) } else { Frame::of(layer, chosen.model.contains("gpt-image")) };
        let frame = frame.ok_or("image-nothing-there")?;
        let [width, height] = [place[2] / f64::from(layer.width()), place[3] / f64::from(layer.height())];
        let [left, top, w, h] = frame.region.map(|side| side as f64);
        let shown = cut(figure, [place[0] + left * width, place[1] + top * height, w * width, h * height], frame.size);
        let (layer_png, shown_jpeg) = (png(&cut(layer, [left, top, w, h], frame.size))?, jpeg(&shown)?);
        let (path, sent) = request(&chosen, &frame, &layer_png, &shown_jpeg, &wish(words))?;
        // Not found: it or the asking itself.
        let answer = self.ask(&chosen, &key, &path, Some(&sent)).map_err(|why| if own && why == "image-model" { "image-no-edits".into() } else { why })?;
        let picture = match answer["data"][0]["url"].as_str() {
            Some(url) if own && !answer["data"][0]["b64_json"].is_string() => self.fetch(&chosen, url)?,
            _ => picture_in(chosen.service, &answer)?,
        };
        frame.back(&picture, layer)
    }

    /// The picture at `url`, where `of` says it put it. The key is not shown there.
    fn fetch(&self, of: &Chosen, url: &str) -> Result<RgbaImage, String> {
        if let Some((_, data)) = url.strip_prefix("data:").and_then(|data| data.split_once(";base64,")) {
            return decoded(data);
        }
        // Without a lock only within the user's own network, from a service that is there too.
        if !url.starts_with("https://") && !(url.starts_with("http://") && of.near() && near(url)) {
            return Err("image-no-picture".into());
        }
        let asked = self.agent.get(url).config().timeout_global(Some(PAINTING));
        let asked = if near(url) { asked.proxy(None) } else { asked };
        let mut answer = asked.build().call().map_err(unreached)?;
        if !answer.status().is_success() {
            return Err("image-no-picture".into());
        }
        picture_of(&answer.body_mut().with_config().limit(ANSWER_MAX).read_to_vec().map_err(unreached)?)
    }

    /// The body of a good answer, as JSON; any other is an error by its code. `sent`: posted.
    fn ask(&self, of: &Chosen, key: &str, path: &str, sent: Option<&Sent>) -> Result<Value, String> {
        let url = format!("{}{path}", self.address.as_deref().or(of.address.as_deref()).unwrap_or(of.service.address()));
        let (header, value) = match of.service {
            Service::Google => ("x-goog-api-key", key.to_owned()),
            _ => ("authorization", format!("Bearer {key}")),
        };
        let answer = match sent {
            None => {
                let asked = self.agent.get(url);
                let asked = if key.is_empty() { asked } else { asked.header(header, value) };
                let asked = asked.config().timeout_global(Some(CHECKING));
                if of.near() { asked.proxy(None) } else { asked }.build().call()
            }
            Some(sent) => {
                let asked = self.agent.post(url).content_type(&sent.kind);
                let asked = if key.is_empty() { asked } else { asked.header(header, value) };
                let asked = asked.config().timeout_global(Some(PAINTING));
                if of.near() { asked.proxy(None) } else { asked }.build().send(&sent.bytes)
            }
        };
        let mut answer = answer.map_err(unreached)?;
        let status = answer.status();
        if of.service == Service::Compatible && status.is_redirection() {
            return Err("image-address-wrong".into());
        }
        let read = answer.body_mut().with_config().limit(ANSWER_MAX).read_to_vec().map_err(unreached)?;
        let read: Value = serde_json::from_slice(&read).unwrap_or(Value::Null);
        if status.is_success() { Ok(read) } else { Err(refused(status, &read, key)) }
    }
}

fn unreached(error: ureq::Error) -> &'static str {
    if matches!(error, ureq::Error::Timeout(_)) { "image-slow" } else { "image-unreachable" }
}

fn known(chosen: &Chosen) -> Result<(), String> {
    let model = &chosen.model;
    let (there, right) = if chosen.service == Service::Compatible {
        (chosen.address.is_some() && chosen.address == chosen.address.as_deref().and_then(address_of), !model.is_empty() && model.chars().count() <= MODEL_MAX && !model.chars().any(char::is_control))
    } else {
        (chosen.address.is_none(), chosen.service.models().contains(&model.as_str()))
    };
    if !there { Err("image-address".into()) } else if !right { Err(if chosen.address.is_some() { "image-no-edits" } else { "image-model" }.into()) } else { Ok(()) }
}

/// The address the user wrote, as it is asked at; `None` when it is none, or would show the key on the open net.
fn address_of(written: &str) -> Option<String> {
    let written = written.trim().trim_end_matches('/');
    if written.is_empty() || !written.bytes().all(|byte| byte.is_ascii_graphic()) || written.contains(['?', '#', '@']) || written.ends_with(':') {
        return None;
    }
    let url = if written.contains("://") {
        written.to_owned()
    } else {
        format!("{}://{written}", if near(&format!("http://{written}")) { "http" } else { "https" })
    };
    let read = url.parse::<Uri>().ok()?;
    let right = match read.scheme_str()? {
        "https" => read.host().is_some_and(|host| !host.is_empty()),
        "http" => near(&url),
        _ => false,
    };
    right.then_some(url)
}

fn near(url: &str) -> bool {
    url.parse::<Uri>().is_ok_and(|url| url.host().is_some_and(nearby))
}

/// On this computer or the network it is in.
fn nearby(host: &str) -> bool {
    match host.trim_matches(['[', ']']).parse::<IpAddr>() {
        Ok(IpAddr::V4(ip)) => ip.is_loopback() || ip.is_private() || ip.is_link_local(),
        Ok(IpAddr::V6(ip)) => ip.is_loopback() || ip.is_unique_local() || ip.is_unicast_link_local(),
        Err(_) => {
            let host = host.to_ascii_lowercase();
            // A bare number is an address too, and may be anyone's.
            let number = host.starts_with("0x") || host.bytes().all(|byte| byte.is_ascii_digit());
            !number && (!host.contains('.') || [".localhost", ".local", ".lan"].iter().any(|end| host.ends_with(end)))
        }
    }
}

/// What the service's refusal comes to here. Nothing it says is passed on with the key in it.
fn refused(status: StatusCode, body: &Value, key: &str) -> String {
    // One made like OpenAI's may say it more shortly.
    let error = if body["error"].is_null() { body } else { &body["error"] };
    let said = [&error["message"], error, &error["detail"]].into_iter().find_map(Value::as_str).unwrap_or_default();
    let hidden = |said: &str| if key.is_empty() { said.to_owned() } else { said.replace(key, "…") };
    let all = error.to_string().to_lowercase();
    let told = || if said.is_empty() { format!("image-refused {status}") } else { format!("image-refused {}", hidden(said).chars().take(200).collect::<String>()) };
    let has = |words: &[&str]| words.iter().any(|word| all.contains(word));
    match status.as_u16() {
        // A key made for some things only, not a wrong one.
        401 | 403 if has(&["missing scopes"]) => told(),
        401 => "image-key".into(),
        400 | 403 if has(&["api_key_invalid", "api key not valid"]) => "image-key".into(),
        400 | 403 if has(&["moderation_blocked", "content_policy", "\"safety\"", "image_safety", "prohibited_content", "\"refusal\""]) => "image-blocked".into(),
        402 if has(&["in_flight"]) => "image-busy".into(),
        402 => "image-unpaid".into(),
        // Said of a key without money too, and of one that is not paid for, which has no pictures at all.
        429 if has(&["free_tier", "limit: 0", "insufficient_quota", "credit_balance", "spend_limit", "usage_limit"]) => "image-unpaid".into(),
        403 if has(&["key_limit"]) => "image-unpaid".into(),
        404 => "image-model".into(),
        429 | 503 => "image-busy".into(),
        500..=599 => "image-down".into(),
        _ => told(),
    }
}

/// What the model is asked, around the user's own words.
fn wish(words: &str) -> String {
    format!(
        "Image 1 is one separate layer of an illustrated character, on a transparent background. Image 2 shows the same area of the finished character and is only for reference. \
         Redraw the item in image 1 as asked below. Keep its position, size, angle and outline exactly as in image 1 unless the request says otherwise, and keep the drawing style, line weight and shading of image 2. \
         Draw only this item: no body, skin, hair, clothing or anything else that is in image 2 but not in image 1, no text and no frame. Everything around the item stays fully transparent.\n\nRequest: {words}"
    )
}

fn request(chosen: &Chosen, frame: &Frame, layer: &[u8], shown: &[u8], wish: &str) -> Result<(String, Sent), String> {
    if chosen.service == Service::Compatible {
        return Ok(("/images/edits".into(), form(chosen, frame, layer, shown, wish)));
    }
    let (layer, shown) = (BASE64.encode(layer), BASE64.encode(shown));
    let (layer_url, shown_url) = (format!("data:image/png;base64,{layer}"), format!("data:image/jpeg;base64,{shown}"));
    let (width, height) = frame.size;
    let model = &chosen.model;
    let (path, body): (String, Value) = match chosen.service {
        Service::Compatible => unreachable!("sent as a form"),
        Service::Google => (
            format!("/models/{model}:generateContent"),
            json!({
                "contents": [{ "parts": [
                    { "inlineData": { "mimeType": "image/png", "data": layer } },
                    { "inlineData": { "mimeType": "image/jpeg", "data": shown } },
                    { "text": wish },
                ] }],
                "generationConfig": {
                    "responseModalities": ["TEXT", "IMAGE"],
                    "imageConfig": { "background": "TRANSPARENT", "imageSize": frame.tier(), "aspectRatio": frame.ratio() },
                },
            }),
        ),
        Service::Openai => (
            "/images/edits".into(),
            json!({
                "model": model, "prompt": wish, "images": [{ "image_url": layer_url }, { "image_url": shown_url }],
                "background": "transparent", "output_format": "png", "size": format!("{width}x{height}"), "quality": "high", "n": 1,
            }),
        ),
        Service::Openrouter => {
            let reference = |url: String| json!({ "type": "image_url", "image_url": { "url": url } });
            let mut body = json!({ "model": model, "prompt": wish, "input_references": [reference(layer_url), reference(shown_url)], "background": "transparent" });
            let how = if model.starts_with("openai/") {
                json!({ "size": format!("{width}x{height}"), "output_format": "png", "quality": "high" })
            } else {
                json!({ "resolution": frame.tier(), "aspect_ratio": frame.ratio() })
            };
            body.as_object_mut().expect("an object").extend(how.as_object().expect("an object").clone());
            ("/images".into(), body)
        }
    };
    Ok((path, Sent { kind: "application/json".into(), bytes: serde_json::to_vec(&body).map_err(|error| error.to_string())? }))
}

/// As a form with files, the way of asking for an edit that all who answer as OpenAI does know. What only its own
/// models take is said to those alone.
fn form(chosen: &Chosen, frame: &Frame, layer: &[u8], shown: &[u8], wish: &str) -> Sent {
    let size = format!("{}x{}", frame.size.0, frame.size.1);
    let mut said = vec![("model", chosen.model.as_str()), ("prompt", wish), ("n", "1"), ("size", &size)];
    if chosen.model.contains("gpt-image") {
        said.extend([("background", "transparent"), ("output_format", "png"), ("quality", "high")]);
    }
    let mut bytes = Vec::new();
    for (name, value) in said {
        bytes.extend(format!("--{BOUNDARY}\r\ncontent-disposition: form-data; name=\"{name}\"\r\n\r\n{value}\r\n").into_bytes());
    }
    for (file, kind, picture) in [("layer.png", "image/png", layer), ("figure.jpg", "image/jpeg", shown)] {
        bytes.extend(format!("--{BOUNDARY}\r\ncontent-disposition: form-data; name=\"image[]\"; filename=\"{file}\"\r\ncontent-type: {kind}\r\n\r\n").into_bytes());
        bytes.extend(picture);
        bytes.extend(b"\r\n");
    }
    bytes.extend(format!("--{BOUNDARY}--\r\n").into_bytes());
    Sent { kind: format!("multipart/form-data; boundary={BOUNDARY}"), bytes }
}

/// The picture in a good answer.
fn picture_in(service: Service, answer: &Value) -> Result<RgbaImage, String> {
    let data = if service == Service::Google {
        let first = &answer["candidates"][0];
        let parts = first["content"]["parts"].as_array().map(Vec::as_slice).unwrap_or_default();
        // What it drew while thinking is not the answer.
        let drawn = parts.iter().filter(|part| part["thought"] != true).filter_map(|part| part["inlineData"]["data"].as_str()).next_back();
        if drawn.is_none() {
            let why = first["finishReason"].as_str().unwrap_or_default();
            let blocked = answer["promptFeedback"]["blockReason"].is_string() || ["SAFETY", "PROHIBITED", "RECITATION", "BLOCKLIST"].iter().any(|word| why.contains(word));
            return Err(if blocked { "image-blocked" } else { "image-no-picture" }.into());
        }
        drawn
    } else {
        answer["data"][0]["b64_json"].as_str()
    };
    decoded(data.ok_or("image-no-picture")?)
}

fn decoded(data: &str) -> Result<RgbaImage, String> {
    picture_of(&BASE64.decode(data).map_err(|_| "image-no-picture")?)
}

fn picture_of(bytes: &[u8]) -> Result<RgbaImage, String> {
    Ok(image::load_from_memory(bytes).map_err(|_| "image-no-picture")?.to_rgba8())
}

/// The shapes all the services draw in, width to height.
const RATIOS: [(u32, u32); 9] = [(1, 1), (2, 3), (3, 2), (3, 4), (4, 3), (4, 5), (5, 4), (9, 16), (16, 9)];

/// What of a layer is sent, and how large.
#[derive(Debug)]
struct Frame {
    /// In the layer's pixels, and beyond its edges where its shape needs that: left, top, width, height.
    region: [i64; 4],
    ratio: (u32, u32),
    large: bool,
    size: (u32, u32),
}

impl Frame {
    /// The one of the three sizes every service that answers as OpenAI does takes that wastes least.
    fn common(layer: &RgbaImage) -> Option<Self> {
        Self::within(layer, &[(1, 1), (2, 3), (3, 2)], true).map(|frame| {
            let size = match frame.ratio { (2, 3) => (1024, 1536), (3, 2) => (1536, 1024), _ => (1024, 1024) };
            Self { size, ..frame }
        })
    }

    /// Around all that is drawn in `layer`; `None` when nothing is. `exact`: the model draws at any size, in sixteens.
    fn of(layer: &RgbaImage, exact: bool) -> Option<Self> {
        Self::within(layer, &RATIOS, exact)
    }

    fn within(layer: &RgbaImage, ratios: &[(u32, u32)], exact: bool) -> Option<Self> {
        let drawn = || layer.enumerate_pixels().filter(|(_, _, pixel)| pixel[3] > 0);
        let (left, right) = (drawn().map(|(x, ..)| x).min()?, drawn().map(|(x, ..)| x).max()? + 1);
        let (top, bottom) = (drawn().map(|(_, y, _)| y).min()?, drawn().map(|(_, y, _)| y).max()? + 1);
        // Room to draw a little beyond the old outline.
        let room = (f64::from((right - left).max(bottom - top)) / 12.0).max(4.0);
        let (wide, high) = (f64::from(right - left) + 2.0 * room, f64::from(bottom - top) + 2.0 * room);
        let around = |(across, down): (u32, u32)| {
            let ratio = f64::from(across) / f64::from(down);
            let width = wide.max(high * ratio);
            (width, width / ratio)
        };
        let ratio = ratios.iter().copied().min_by(|one, other| {
            let area = |ratio| { let (width, height) = around(ratio); width * height };
            area(*one).total_cmp(&area(*other))
        })?;
        let (width, height) = around(ratio);
        let (width, height) = (width.ceil() as i64, height.ceil() as i64);
        let region = [i64::from(left + right) / 2 - width / 2, i64::from(top + bottom) / 2 - height / 2, width, height];
        let large = width.max(height) > 1200;
        // As many pixels as a square of this side has.
        let side: f64 = if !large { 1024.0 } else if exact { 1536.0 } else { 2048.0 };
        let across = side * (f64::from(ratio.0) / f64::from(ratio.1)).sqrt();
        let sixteens = |length: f64| (length / 16.0).round() as u32 * 16;
        Some(Self { region, ratio, large, size: (sixteens(across), sixteens(side * side / across)) })
    }

    fn ratio(&self) -> String {
        format!("{}:{}", self.ratio.0, self.ratio.1)
    }

    fn tier(&self) -> &'static str {
        if self.large { "2K" } else { "1K" }
    }

    /// `picture`, drawn of this frame, as the layer `was` lies: of its size, clear where nothing was sent.
    fn back(&self, picture: &RgbaImage, was: &RgbaImage) -> Result<RgbaImage, String> {
        let [left, top, width, height] = self.region;
        let mut drawn = resized(picture, width as u32, height as u32);
        let mut whole = RgbaImage::new(was.width(), was.height());
        // Given something behind it after all, it is cut out as the old one was.
        let opaque = drawn.pixels().all(|pixel| pixel[3] > 250);
        if !opaque {
            drawn.pixels_mut().filter(|pixel| pixel[3] < CLEAR).for_each(|pixel| *pixel = Rgba([0; 4]));
        }
        imageops::replace(&mut whole, &drawn, left, top);
        if opaque {
            whole.pixels_mut().zip(was.pixels()).for_each(|(pixel, was)| *pixel = if was[3] == 0 { Rgba([0; 4]) } else { Rgba([pixel[0], pixel[1], pixel[2], was[3]]) });
        }
        if whole.pixels().all(|pixel| pixel[3] == 0) { Err("image-no-picture".into()) } else { Ok(whole) }
    }
}

/// `place` of `picture` (left, top, width, height; clear beyond its edges), at `size`.
fn cut(picture: &RgbaImage, place: [f64; 4], size: (u32, u32)) -> RgbaImage {
    let [left, top, width, height] = place.map(|side| side.round() as i64);
    let mut part = RgbaImage::new(width.max(1) as u32, height.max(1) as u32);
    imageops::replace(&mut part, picture, -left, -top);
    resized(&part, size.0, size.1)
}

/// Resized with its colours weighed by how much of them is there: no dark rim where it ends.
fn resized(picture: &RgbaImage, width: u32, height: u32) -> RgbaImage {
    if picture.dimensions() == (width, height) {
        return picture.clone();
    }
    let weighed = image::Rgba32FImage::from_fn(picture.width(), picture.height(), |x, y| {
        let [r, g, b, a] = picture.get_pixel(x, y).0.map(|value| f32::from(value) / 255.0);
        Rgba([r * a, g * a, b * a, a])
    });
    let weighed = imageops::resize(&weighed, width, height, imageops::FilterType::CatmullRom);
    RgbaImage::from_fn(width, height, |x, y| {
        let [r, g, b, a] = weighed.get_pixel(x, y).0;
        let byte = |value: f32| (value * 255.0).round().clamp(0.0, 255.0) as u8;
        if byte(a) == 0 { Rgba([0; 4]) } else { Rgba([byte(r / a), byte(g / a), byte(b / a), byte(a)]) }
    })
}

fn png(picture: &RgbaImage) -> Result<Vec<u8>, String> {
    written(|to| picture.write_to(to, image::ImageFormat::Png))
}

/// On a light grey: a JPEG has nothing see-through.
fn jpeg(picture: &RgbaImage) -> Result<Vec<u8>, String> {
    const BEHIND: f32 = 230.0;
    let flat = image::RgbImage::from_fn(picture.width(), picture.height(), |x, y| {
        let [r, g, b, a] = picture.get_pixel(x, y).0;
        let share = f32::from(a) / 255.0;
        image::Rgb([r, g, b].map(|value| (f32::from(value) * share + BEHIND * (1.0 - share)).round() as u8))
    });
    written(|to| flat.write_with_encoder(image::codecs::jpeg::JpegEncoder::new_with_quality(to, 90)))
}

fn written(write: impl FnOnce(&mut std::io::Cursor<Vec<u8>>) -> image::ImageResult<()>) -> Result<Vec<u8>, String> {
    let mut to = std::io::Cursor::new(Vec::new());
    write(&mut to).map_err(|error| error.to_string())?;
    Ok(to.into_inner())
}

#[cfg(test)]
#[path = "painter_tests.rs"]
mod tests;
