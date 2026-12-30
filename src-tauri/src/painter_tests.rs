//! The image services against a stand-in: a listener on this computer that answers one request after another.

use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpListener;
use std::sync::{Arc, Mutex};

use super::*;

#[derive(Default)]
struct Memory(Mutex<HashMap<String, String>>);

impl Secrets for Arc<Memory> {
    fn get(&self, slot: &str) -> Result<Option<String>, String> {
        Ok(self.0.lock().unwrap().get(slot).cloned())
    }

    fn set(&self, slot: &str, key: &str) -> Result<(), String> {
        self.0.lock().unwrap().insert(slot.into(), key.into());
        Ok(())
    }

    fn forget(&self, slot: &str) {
        self.0.lock().unwrap().remove(slot);
    }
}

struct Asked {
    line: String,
    headers: String,
    body: Value,
    raw: Vec<u8>,
}

struct Home {
    dir: tempfile::TempDir,
    painter: Painter,
    keys: Arc<Memory>,
    asked: Arc<Mutex<Vec<Asked>>>,
    answers: Arc<Mutex<(u16, Value)>>,
    /// What lies at `/made.png`.
    made: Arc<Mutex<Vec<u8>>>,
}

fn home() -> Home {
    let dir = tempfile::tempdir().unwrap();
    let keys = Arc::new(Memory::default());
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let mut painter = Painter::new(dir.path().join("image-service.json"), Box::new(Arc::clone(&keys)));
    painter.address = Some(format!("http://{}", listener.local_addr().unwrap()));
    let asked: Arc<Mutex<Vec<Asked>>> = Arc::default();
    let answers = Arc::new(Mutex::new((200, json!({}))));
    let made: Arc<Mutex<Vec<u8>>> = Arc::default();
    let (hears, says, lies) = (Arc::clone(&asked), Arc::clone(&answers), Arc::clone(&made));
    std::thread::spawn(move || {
        for mut stream in listener.incoming().flatten() {
            let mut reader = BufReader::new(stream.try_clone().unwrap());
            let mut line = String::new();
            reader.read_line(&mut line).unwrap();
            let mut headers = String::new();
            loop {
                let mut header = String::new();
                reader.read_line(&mut header).unwrap();
                if header.trim().is_empty() {
                    break;
                }
                headers.push_str(&header.to_lowercase());
            }
            let length = headers.lines().find_map(|header| header.strip_prefix("content-length: ")).map_or(0, |length| length.trim().parse().unwrap());
            let mut body = vec![0; length];
            reader.read_exact(&mut body).unwrap();
            hears.lock().unwrap().push(Asked { line: line.trim().into(), headers, body: serde_json::from_slice(&body).unwrap_or(Value::Null), raw: body });
            if line.contains("/made.png") {
                let picture = lies.lock().unwrap().clone();
                write!(stream, "HTTP/1.1 200 Any\r\ncontent-length: {}\r\nconnection: close\r\n\r\n", picture.len()).unwrap();
                stream.write_all(&picture).unwrap();
                continue;
            }
            let (status, answer) = says.lock().unwrap().clone();
            let answer = answer.to_string();
            write!(stream, "HTTP/1.1 {status} Any\r\ncontent-type: application/json\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{answer}", answer.len()).unwrap();
        }
    });
    Home { dir, painter, keys, asked, answers, made }
}

fn chosen(service: Service) -> Chosen {
    Chosen { service, model: service.models()[0].into(), address: None, keyless: false }
}

/// A layer of 60 by 100 with a red block of 20 by 40 at (30, 50).
fn layer() -> RgbaImage {
    RgbaImage::from_fn(60, 100, |x, y| if (30..50).contains(&x) && (50..90).contains(&y) { Rgba([200, 0, 0, 255]) } else { Rgba([0; 4]) })
}

/// What a service draws: `colour` where `sent`, the picture it was given, has something.
fn redrawn(sent: &str, colour: [u8; 3], behind: Option<[u8; 3]>) -> String {
    let mut picture = image::load_from_memory(&BASE64.decode(sent).unwrap()).unwrap().to_rgba8();
    for pixel in picture.pixels_mut() {
        let [r, g, b] = if pixel[3] > 127 { colour } else { behind.unwrap_or_default() };
        *pixel = Rgba([r, g, b, if pixel[3] > 127 || behind.is_some() { 255 } else { 3 }]);
    }
    BASE64.encode(png(&picture).unwrap())
}

#[test]
fn a_key_is_kept_once_the_service_took_it() {
    let home = home();
    *home.answers.lock().unwrap() = (400, json!({ "error": { "code": 400, "message": "API key not valid.", "details": [{ "reason": "API_KEY_INVALID" }] } }));
    assert_eq!(home.painter.connect(chosen(Service::Google), "bad").unwrap_err(), "image-key");
    assert!(home.painter.chosen().is_none() && home.keys.0.lock().unwrap().is_empty());
    assert_eq!(home.painter.connect(chosen(Service::Google), " \n").unwrap_err(), "image-key");
    assert_eq!(home.painter.connect(Chosen { service: Service::Google, model: "../x".into(), address: None, keyless: false }, "k").unwrap_err(), "image-model");

    *home.answers.lock().unwrap() = (200, json!({}));
    home.painter.connect(chosen(Service::Google), " secret-one\n").unwrap();
    assert_eq!(home.painter.chosen(), Some(chosen(Service::Google)));
    {
        let asked = home.asked.lock().unwrap();
        let last = asked.last().unwrap();
        assert_eq!(last.line, "GET /models/gemini-nano-banana-3 HTTP/1.1");
        assert!(last.headers.contains("x-goog-api-key: secret-one") && !last.headers.contains("authorization"));
        assert_eq!(asked.len(), 2, "what cannot be a key is not sent");
    }
    assert!(!fs::read_to_string(home.dir.path().join("image-service.json")).unwrap().contains("secret"));

    // One that may only draw is taken; one that may do nothing is not.
    *home.answers.lock().unwrap() = (403, json!({ "error": { "message": "You have insufficient permissions for this operation. Missing scopes: api.model.read." } }));
    assert!(home.painter.connect(chosen(Service::Openai), "secret-some").is_ok());
    *home.answers.lock().unwrap() = (403, json!({ "error": { "message": "Country not supported" } }));
    assert_eq!(home.painter.connect(chosen(Service::Openai), "secret-none").unwrap_err(), "image-refused Country not supported");
    *home.answers.lock().unwrap() = (200, json!({}));

    // Another service: the key of the one before is forgotten.
    home.painter.connect(chosen(Service::Openrouter), "secret-two").unwrap();
    assert_eq!(home.keys.0.lock().unwrap().keys().collect::<Vec<_>>(), ["image-service:openrouter"]);
    assert_eq!(home.painter.draw_with("openai/gpt-image-2.6-flare".into()).unwrap().model, "openai/gpt-image-2.6-flare");
    assert_eq!(home.painter.draw_with("gpt-image-2.6-flare".into()).unwrap_err(), "image-model");
    home.painter.disconnect().unwrap();
    home.painter.disconnect().unwrap();
    assert!(home.painter.chosen().is_none() && home.keys.0.lock().unwrap().is_empty());
}

#[test]
fn a_layer_comes_back_where_it_was_from_each_service() {
    let figure = RgbaImage::from_pixel(120, 200, Rgba([10, 20, 30, 255]));
    for service in [Service::Google, Service::Openai, Service::Openrouter] {
        let home = home();
        home.painter.connect(chosen(service), "secret").unwrap();
        // First to see what is sent, then with an answer made of that.
        *home.answers.lock().unwrap() = (200, json!({ "data": [], "candidates": [{ "finishReason": "NO_IMAGE" }] }));
        assert_eq!(home.painter.repaint(&layer(), &figure, [0.0, 0.0, 120.0, 200.0], "blue").unwrap_err(), "image-no-picture");
        let (line, body) = { let asked = home.asked.lock().unwrap(); let last = asked.last().unwrap(); (last.line.clone(), last.body.clone()) };
        let url = |value: &Value| value.as_str().unwrap().split_once(";base64,").unwrap().1.to_owned();
        let (path, sent, words) = match service {
            Service::Google => ("/models/gemini-nano-banana-3:generateContent", body["contents"][0]["parts"][0]["inlineData"]["data"].as_str().unwrap().to_owned(), &body["contents"][0]["parts"][2]["text"]),
            Service::Openai => ("/images/edits", url(&body["images"][0]["image_url"]), &body["prompt"]),
            Service::Compatible => unreachable!(),
            Service::Openrouter => ("/images", url(&body["input_references"][0]["image_url"]["url"]), &body["prompt"]),
        };
        assert_eq!(line, format!("POST {path} HTTP/1.1"));
        assert!(words.as_str().unwrap().ends_with("Request: blue"));
        if service == Service::Google {
            assert_eq!(body["generationConfig"]["imageConfig"], json!({ "background": "TRANSPARENT", "imageSize": "1K", "aspectRatio": "9:16" }));
        }
        for behind in [None, Some([255, 255, 255])] {
            let data = redrawn(&sent, [0, 0, 200], behind);
            *home.answers.lock().unwrap() = (200, json!({
                "data": [{ "b64_json": data }],
                "candidates": [{ "content": { "parts": [{ "thought": true, "inlineData": { "data": "AAAA" } }, { "text": "Here." }, { "inlineData": { "mimeType": "image/png", "data": data } }] } }],
            }));
            let made = home.painter.repaint(&layer(), &figure, [0.0, 0.0, 120.0, 200.0], "blue").unwrap();
            assert_eq!(made.dimensions(), (60, 100));
            for (x, y, pixel) in made.enumerate_pixels() {
                // Its edge may be off by a pixel, as it was resized twice.
                let deep = (32..48).contains(&x) && (52..88).contains(&y);
                let far = !(28..52).contains(&x) || !(48..92).contains(&y);
                assert!(!deep || (pixel[3] > 250 && pixel[2] > 180 && pixel[0] < 20), "{service:?} {behind:?} at {x},{y}: {pixel:?}");
                assert!(!far || pixel[3] == 0, "{service:?} {behind:?} at {x},{y}: {pixel:?}");
            }
        }
    }
}

#[test]
fn an_address_of_the_users_is_taken_when_the_key_is_safe_there() {
    let taken = |written| address_of(written).unwrap_or_default();
    assert_eq!(taken(" https://api.example.com/v1/ "), "https://api.example.com/v1");
    assert_eq!(taken("api.example.com/v1"), "https://api.example.com/v1");
    assert_eq!(taken("localhost:8080/v1"), "http://localhost:8080/v1");
    for near in ["http://127.0.0.1:1234/v1", "http://192.168.1.20:8080/v1", "http://[::1]:8080/v1", "http://studio.local/v1", "http://nas:8080"] {
        assert_eq!(taken(near), near);
    }
    for not in ["", "https://", "http://", "http://134744072/v1", "http://0x08080808/v1", "http://api.example.com/v1", "http://8.8.8.8/v1", "ftp://nas/v1", "https://a@b.example/v1", "https://b.example/v1?key=1", "https://b.example/v 1", "https://b.example/v1#x"] {
        assert_eq!(address_of(not), None, "{not}");
    }
}

#[test]
fn one_that_answers_as_openai_does_is_connected_to() {
    let mut home = home();
    let base = format!("{}/v1", home.painter.address.take().unwrap());
    let own = |address: &str, model: &str| Chosen { service: Service::Compatible, model: model.into(), address: Some(address.into()), keyless: false };
    assert_eq!(home.painter.connect(own("http://api.example.com", "m"), "k").unwrap_err(), "image-address");
    assert_eq!(home.painter.connect(own(&base, " "), "k").unwrap_err(), "image-no-edits");
    assert_eq!(home.painter.connect(Chosen { address: Some(base.clone()), ..chosen(Service::Openai) }, "k").unwrap_err(), "image-address");
    assert!(home.asked.lock().unwrap().is_empty());
    // A page is there, or nothing, or the key is another's.
    for (status, answer, code) in [(200, json!("a page"), "image-address-wrong"), (404, json!({}), "image-address-wrong"), (301, json!({}), "image-address-wrong"), (401, json!({ "error": "no" }), "image-key")] {
        *home.answers.lock().unwrap() = (status, answer);
        assert_eq!(home.painter.connect(own(&base, "m"), "k").unwrap_err(), code);
    }
    assert!(home.painter.chosen().is_none() && home.keys.0.lock().unwrap().is_empty());

    *home.answers.lock().unwrap() = (200, json!({ "data": [] }));
    let taken = home.painter.connect(own(&format!("{base}/"), " some/model "), "secret").unwrap();
    assert_eq!((taken.address.as_deref(), taken.model.as_str()), (Some(base.as_str()), "some/model"));
    assert_eq!(home.painter.chosen(), Some(taken));
    assert_eq!(home.painter.draw_with("gpt-image-x".into()).unwrap().address.as_deref(), Some(base.as_str()));
    {
        let asked = home.asked.lock().unwrap();
        assert_eq!(asked.last().unwrap().line, "GET /v1/models HTTP/1.1");
        assert!(asked.last().unwrap().headers.contains("authorization: bearer secret"));
    }
    // Without a key none is sent, and the one before is forgotten; were it still there, it is not looked for.
    home.painter.connect(own(&base, "m"), "").unwrap();
    assert!(home.keys.0.lock().unwrap().is_empty());
    home.keys.0.lock().unwrap().insert(Service::Compatible.slot().into(), "left".into());
    home.painter.repaint(&layer(), &RgbaImage::new(60, 100), [0.0, 0.0, 60.0, 100.0], "blue").unwrap_err();
    assert!(home.asked.lock().unwrap().last().unwrap().line.starts_with("POST"));
    assert!(!home.asked.lock().unwrap().last().unwrap().headers.contains("authorization"));
}

#[test]
fn a_layer_comes_back_from_one_that_answers_as_openai_does() {
    let figure = RgbaImage::from_pixel(120, 200, Rgba([10, 20, 30, 255]));
    let mut home = home();
    let at = home.painter.address.take().unwrap();
    *home.answers.lock().unwrap() = (200, json!({ "data": [] }));
    let own = |model: &str| Chosen { service: Service::Compatible, model: model.into(), address: Some(format!("{at}/v1")), keyless: false };
    let repaint = |home: &Home| home.painter.repaint(&layer(), &figure, [0.0, 0.0, 120.0, 200.0], "blue");
    let has = |raw: &[u8], part: &str| raw.windows(part.len()).any(|window| window == part.as_bytes());
    for (model, openais) in [("gpt-image-x", true), ("other-edit", false)] {
        home.painter.connect(own(model), "secret").unwrap();
        assert_eq!(repaint(&home).unwrap_err(), "image-no-picture");
        let asked = home.asked.lock().unwrap();
        let Asked { line, headers, raw, .. } = asked.last().unwrap();
        assert_eq!(line, "POST /v1/images/edits HTTP/1.1");
        assert!(headers.contains(&format!("content-type: multipart/form-data; boundary={BOUNDARY}")));
        assert!(has(raw, &format!("name=\"model\"\r\n\r\n{model}\r\n")) && has(raw, "Request: blue\r\n") && has(raw, "name=\"image[]\"; filename=\"figure.jpg\""));
        assert_eq!(has(raw, "name=\"background\""), openais);
        assert!(raw.ends_with(format!("\r\n--{BOUNDARY}--\r\n").as_bytes()));
    }
    // The first file is the layer, whole.
    let sent = {
        let asked = home.asked.lock().unwrap();
        let raw = &asked.last().unwrap().raw;
        let find = |part: &[u8], from: usize| from + raw[from..].windows(part.len()).position(|window| window == part).unwrap();
        let from = find(b"content-type: image/png\r\n\r\n", 0) + 27;
        raw[from..find(format!("\r\n--{BOUNDARY}").as_bytes(), from)].to_vec()
    };
    let data = redrawn(&BASE64.encode(sent), [0, 0, 200], None);
    *home.made.lock().unwrap() = BASE64.decode(&data).unwrap();
    // In the answer, or where it says; not on the open net without a lock.
    for picture in [json!({ "b64_json": data, "url": "" }), json!({ "url": format!("{at}/made.png") }), json!({ "b64_json": null, "url": format!("data:image/png;base64,{data}") })] {
        *home.answers.lock().unwrap() = (200, json!({ "data": [picture] }));
        let made = repaint(&home).unwrap();
        assert!(made.get_pixel(40, 70)[2] > 180 && made.get_pixel(5, 5)[3] == 0);
    }
    let asked = home.asked.lock().unwrap().iter().filter(|asked| asked.line.contains("made.png")).map(|asked| asked.headers.contains("secret")).collect::<Vec<_>>();
    assert_eq!(asked, [false], "the key is not shown where the picture lies");
    *home.answers.lock().unwrap() = (200, json!({ "data": [{ "url": "http://pictures.example/made.png" }] }));
    assert_eq!(repaint(&home).unwrap_err(), "image-no-picture");
    *home.answers.lock().unwrap() = (404, json!({}));
    assert_eq!(repaint(&home).unwrap_err(), "image-no-edits");
}

#[test]
fn a_frame_holds_all_that_is_drawn_in_a_size_the_services_take() {
    for (width, height) in [(40, 40), (30, 400), (900, 60), (2600, 1800), (1, 1)] {
        for exact in [false, true] {
            let frame = Frame::of(&RgbaImage::from_pixel(width, height, Rgba([1, 1, 1, 255])), exact).unwrap();
            let [left, top, w, h] = frame.region;
            assert!(left <= 0 && top <= 0 && left + w >= i64::from(width) && top + h >= i64::from(height), "{frame:?}");
            let (across, down) = frame.size;
            assert!(across % 16 == 0 && down % 16 == 0 && across.max(down) <= 3840, "{frame:?}");
            assert!((655_360..=8_294_400).contains(&(across * down)), "{frame:?}");
            assert!((f64::from(across) / f64::from(down) - w as f64 / h as f64).abs() < 0.03, "{frame:?}");
        }
    }
    assert!(Frame::of(&RgbaImage::new(5, 5), false).is_none());
    for (width, height, size) in [(40, 40, (1024, 1024)), (30, 400, (1024, 1536)), (900, 60, (1536, 1024))] {
        let frame = Frame::common(&RgbaImage::from_pixel(width, height, Rgba([1, 1, 1, 255]))).unwrap();
        let [left, top, w, h] = frame.region;
        assert!(frame.size == size && left <= 0 && top <= 0 && left + w >= i64::from(width) && top + h >= i64::from(height), "{frame:?}");
    }
}

#[test]
fn what_goes_wrong_is_told_and_the_key_is_not() {
    let said = |status: u16, error: Value| refused(StatusCode::from_u16(status).unwrap(), &json!({ "error": error }), "secret");
    assert_eq!(said(401, json!({ "message": "Incorrect API key provided: secret" })), "image-key");
    assert_eq!(said(401, json!({ "message": "Missing scopes: api.model.images.request" })), "image-refused Missing scopes: api.model.images.request");
    assert_eq!(said(402, json!({})), "image-unpaid");
    assert_eq!(said(429, json!({ "code": "credit_balance_exhausted" })), "image-unpaid");
    assert_eq!(said(429, json!({ "status": "RESOURCE_EXHAUSTED", "message": "Quota exceeded for metric: generate_content_free_tier_requests, limit: 0" })), "image-unpaid");
    assert_eq!(said(429, json!({ "code": "slow_down" })), "image-busy");
    assert_eq!(said(402, json!({ "metadata": { "error_type": "openrouter_in_flight_budget" } })), "image-busy");
    assert_eq!(said(400, json!({ "code": "moderation_blocked" })), "image-blocked");
    assert_eq!(said(404, json!({ "code": "model_not_found" })), "image-model");
    assert_eq!(said(502, json!({})), "image-down");
    assert_eq!(said(400, json!({ "message": "odd: secret" })), "image-refused odd: …");
    let short = |body: Value, key: &str| refused(StatusCode::BAD_REQUEST, &body, key);
    assert_eq!(short(json!({ "error": "odd: secret" }), "secret"), "image-refused odd: …");
    assert_eq!(short(json!({ "detail": "odd" }), ""), "image-refused odd");
    let blocked = json!({ "promptFeedback": { "blockReason": "IMAGE_SAFETY" } });
    assert_eq!(picture_in(Service::Google, &blocked).unwrap_err(), "image-blocked");
}

#[test]
fn nothing_is_sent_without_a_service_or_words() {
    let home = home();
    let figure = RgbaImage::new(10, 10);
    assert_eq!(home.painter.repaint(&layer(), &figure, [0.0, 0.0, 10.0, 10.0], "blue").unwrap_err(), "image-none-connected");
    home.painter.connect(chosen(Service::Openai), "secret").unwrap();
    assert_eq!(home.painter.repaint(&layer(), &figure, [0.0, 0.0, 10.0, 10.0], "  ").unwrap_err(), "image-words");
    assert_eq!(home.painter.repaint(&RgbaImage::new(4, 4), &figure, [0.0, 0.0, 10.0, 10.0], "blue").unwrap_err(), "image-nothing-there");
    assert_eq!(home.asked.lock().unwrap().len(), 1);
}
