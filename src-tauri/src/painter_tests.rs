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
}

struct Home {
    dir: tempfile::TempDir,
    painter: Painter,
    keys: Arc<Memory>,
    asked: Arc<Mutex<Vec<Asked>>>,
    answers: Arc<Mutex<(u16, Value)>>,
}

fn home() -> Home {
    let dir = tempfile::tempdir().unwrap();
    let keys = Arc::new(Memory::default());
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let mut painter = Painter::new(dir.path().join("image-service.json"), Box::new(Arc::clone(&keys)));
    painter.address = Some(format!("http://{}", listener.local_addr().unwrap()));
    let asked: Arc<Mutex<Vec<Asked>>> = Arc::default();
    let answers = Arc::new(Mutex::new((200, json!({}))));
    let (hears, says) = (Arc::clone(&asked), Arc::clone(&answers));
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
            hears.lock().unwrap().push(Asked { line: line.trim().into(), headers, body: serde_json::from_slice(&body).unwrap_or(Value::Null) });
            let (status, answer) = says.lock().unwrap().clone();
            let answer = answer.to_string();
            write!(stream, "HTTP/1.1 {status} Any\r\ncontent-type: application/json\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{answer}", answer.len()).unwrap();
        }
    });
    Home { dir, painter, keys, asked, answers }
}

fn chosen(service: Service) -> Chosen {
    Chosen { service, model: service.models()[0].into() }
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
    assert_eq!(home.painter.connect(Chosen { service: Service::Google, model: "../x".into() }, "k").unwrap_err(), "image-model");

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
