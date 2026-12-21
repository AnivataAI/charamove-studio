//! The studio against a stand-in for the site: a listener on this computer that answers the site's
//! routes and applies records with the same edit program.

use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::Arc;

use super::*;
use crate::package_id::package_id;

#[derive(Default)]
struct Memory(Mutex<HashMap<String, String>>);

impl Secrets for Arc<Memory> {
    fn get(&self, site: &str) -> Result<Option<String>, String> {
        Ok(self.0.lock().unwrap().get(site).cloned())
    }

    fn set(&self, site: &str, key: &str) -> Result<(), String> {
        self.0.lock().unwrap().insert(site.into(), key.into());
        Ok(())
    }

    fn forget(&self, site: &str) {
        self.0.lock().unwrap().remove(site);
    }
}

/// What the stand-in holds: one bust, its packages, and what it was asked.
struct There {
    key: Option<String>,
    packages: HashMap<String, (Vec<u8>, Vec<u8>)>,
    versions: Vec<String>,
    current: String,
    base: String,
    images: HashMap<String, Vec<u8>>,
    asked: Vec<String>,
}

fn answer(there: &mut There, method: &str, path: &str, bearer: Option<&str>, body: &[u8]) -> (u16, Vec<u8>) {
    there.asked.push(format!("{method} {path}"));
    let path = path.strip_prefix(RIG).unwrap_or("?");
    let json = |status: u16, value: Value| (status, value.to_string().into_bytes());
    if there.key.is_none() || bearer != there.key.as_deref() {
        return json(401, json!({ "code": "figure_studio_key_invalid" }));
    }
    if let Some(id) = path.strip_prefix("/studio/packages/").and_then(|rest| rest.strip_suffix("/manifest")) {
        return (200, there.packages[id].0.clone());
    }
    if let Some(id) = path.strip_prefix("/assets/") {
        return (200, there.packages[id].1.clone());
    }
    if let Some(hash) = path.strip_prefix("/edit-images/") {
        if method == "PUT" {
            there.images.insert(hash.into(), body.to_vec());
            return json(200, json!({ "image": hash }));
        }
        return there.images.get(hash).map_or_else(|| json(404, json!({ "code": "edit_image_missing" })), |png| (200, png.clone()));
    }
    let asked: Value = serde_json::from_slice(body).unwrap_or(Value::Null);
    match (method, path) {
        ("GET", "/studio/figures") => json(200, json!({
            "acceptedEdits": ["remove", "replace"],
            "figures": [
                { "kind": "bust", "outfitId": "default", "name": null, "clothingStyle": "和服", "worn": true,
                  "assetId": there.current, "editBase": there.base,
                  "edits": format!("{RIG}/edits"), "versions": format!("{RIG}/versions") },
                { "kind": "fullBody", "outfitId": "b", "name": "没做好的", "clothingStyle": null, "worn": false,
                  "assetId": null, "editBase": null, "edits": format!("{RIG}/full-body/b/edits"),
                  "versions": format!("{RIG}/full-body/b/versions") }
            ]
        })),
        ("GET", "/versions") => {
            let versions: Vec<Value> = there.versions.iter().rev().map(|id| json!({ "assetId": id, "madeAt": "2026-12-21T00:00:00Z", "editSteps": 0 })).collect();
            json(200, json!({ "current": there.current, "versions": versions }))
        }
        ("PATCH", "/edits") | ("POST", "/versions/use") if asked["assetId"] != json!(there.current) => json(409, json!({ "code": "rig_asset_changed" })),
        ("POST", "/versions/use") => {
            there.current = asked["version"].as_str().unwrap().into();
            json(200, json!({ "assetId": there.current }))
        }
        ("PATCH", "/edits") => {
            struct Sent<'a>(&'a HashMap<String, Vec<u8>>);
            impl myriad_figure_edit::Images for Sent<'_> {
                fn png(&self, hash: &str) -> Option<std::borrow::Cow<'_, [u8]>> {
                    self.0.get(hash).map(|png| png.as_slice().into())
                }
            }
            let record: EditRecord = serde_json::from_value(asked["record"].clone()).unwrap();
            let (manifest, atlas) = there.packages[&there.base].clone();
            let made = myriad_figure_edit::apply_with_images(&manifest, &atlas, &record, &there.base, &Sent(&there.images)).unwrap();
            let atlas = made.atlas.unwrap_or(atlas);
            let id = package_id(&atlas, &serde_json::from_slice(&made.manifest).unwrap());
            there.packages.insert(id.clone(), (made.manifest, atlas));
            there.versions.push(id.clone());
            there.current.clone_from(&id);
            json(200, json!({ "assetId": id, "outcomes": made.outcomes }))
        }
        ("DELETE", "/studio/connection") => {
            there.key = None;
            json(200, json!({ "left": true }))
        }
        _ => json(404, json!({ "error": "Not found" })),
    }
}

fn serve(stream: TcpStream, there: &Mutex<There>) -> Option<()> {
    let mut reader = BufReader::new(stream.try_clone().ok()?);
    let mut writer = stream;
    loop {
        let mut line = String::new();
        if reader.read_line(&mut line).ok()? == 0 {
            return None;
        }
        let mut words = line.split_whitespace().map(str::to_owned);
        let (method, path) = (words.next()?, words.next()?);
        let (mut length, mut bearer) = (0usize, None);
        loop {
            let mut header = String::new();
            reader.read_line(&mut header).ok()?;
            let Some((name, value)) = header.trim_end().split_once(": ") else { break };
            match name.to_ascii_lowercase().as_str() {
                "content-length" => length = value.parse().ok()?,
                "authorization" => bearer = value.strip_prefix("Bearer ").map(str::to_owned),
                _ => {}
            }
        }
        let mut body = vec![0; length];
        reader.read_exact(&mut body).ok()?;
        let asked = if method == "HEAD" { "GET" } else { &method };
        let (status, body) = answer(&mut there.lock().unwrap(), asked, &path, bearer.as_deref(), &body);
        write!(writer, "HTTP/1.1 {status} Said\r\ncontent-length: {}\r\n\r\n", body.len()).ok()?;
        if method != "HEAD" {
            writer.write_all(&body).ok()?;
        }
    }
}

struct Home {
    dir: tempfile::TempDir,
    library: Library,
    site: Site,
    keys: Arc<Memory>,
    there: Arc<Mutex<There>>,
    code: String,
}

fn home() -> Home {
    let dir = tempfile::tempdir().unwrap();
    let source = dir.path().join("source");
    crate::library::tests::package(&source);
    // A face and a pair of earrings, a pixel each.
    let mut manifest: Value = serde_json::from_slice(&fs::read(source.join("manifest.json")).unwrap()).unwrap();
    let layer = |name: &str, x: f64| json!({ "name": name, "role": name, "z": 0, "x": x * 8.0, "y": 0, "w": 4, "h": 4, "atlas": { "x": x, "y": 0, "w": 0.5, "h": 1 } });
    manifest["anime25dPlayback"]["layers"] = json!([layer("face", 0.0), layer("earwear", 0.5)]);
    fs::write(source.join("manifest.json"), serde_json::to_vec(&manifest).unwrap()).unwrap();
    image::RgbaImage::from_pixel(2, 1, image::Rgba([200, 30, 40, 255])).save(source.join("atlas.png")).unwrap();
    let (manifest, atlas) = (fs::read(source.join("manifest.json")).unwrap(), fs::read(source.join("atlas.png")).unwrap());
    let id = package_id(&atlas, &serde_json::from_slice(&manifest).unwrap());
    let key = format!("mfs_{}", "0a".repeat(32));
    let there = Arc::new(Mutex::new(There {
        key: Some(key.clone()),
        packages: HashMap::from([(id.clone(), (manifest, atlas))]),
        versions: vec![id.clone()],
        current: id.clone(),
        base: id,
        images: HashMap::new(),
        asked: Vec::new(),
    }));
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let code = format!("  http://{}/#{key}\n", listener.local_addr().unwrap());
    let serving = Arc::clone(&there);
    std::thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            let there = Arc::clone(&serving);
            std::thread::spawn(move || serve(stream, &there));
        }
    });
    let keys = Arc::new(Memory::default());
    let library = Library::open(dir.path().join("library")).unwrap();
    let site = Site::new(dir.path().join("site.json"), Box::new(Arc::clone(&keys)));
    Home { dir, library, site, keys, there, code }
}

fn record(steps: Value) -> EditRecord {
    serde_json::from_value(json!({ "recordVersion": 1, "basis": { "sourceMasterAssetId": "portrait" }, "steps": steps })).unwrap()
}

#[test]
fn only_a_whole_code_is_taken() {
    let key = format!("mfs_{}", "0a".repeat(32));
    let link = parse(&format!(" https://site.example/her/#{key} ")).unwrap();
    assert_eq!((link.url.as_str(), link.key.as_str()), ("https://site.example/her", key.as_str()));
    for bad in [
        key.clone(),
        "https://site.example".into(),
        "https://site.example#mfs_12".into(),
        format!("https://site.example#mys_{}", "0a".repeat(32)),
        format!("ftp://site.example#{key}"),
        format!("https://me@site.example#{key}"),
        format!("https://site.example?a=b#{key}"),
    ] {
        assert!(parse(&bad).is_none(), "{bad}");
    }
}

#[test]
fn a_figure_of_the_sites_is_opened_saved_there_and_gone_back() {
    let Home { dir, library, site, there, code, keys } = &home();
    let shown = site.connect(library, code).unwrap();
    assert_eq!(shown.accepted, ["remove", "replace"]);
    let [figure] = shown.figures.as_slice() else { panic!("one not made yet is left out") };
    assert_eq!(figure.name, "和服");
    assert!(library.figures().unwrap().is_empty(), "it stays on the site");
    let kept = fs::read_to_string(site.file.clone()).unwrap();
    assert!(!kept.contains("mfs_"), "the key is not in a file");
    assert_eq!(site.address().as_deref(), Some(shown.url.as_str()));

    let opened = site.open(library, &figure.key).unwrap();
    let first = opened.current().to_owned();
    assert_eq!(library.base_of(&first).unwrap(), Some(first.clone()));
    assert_eq!(opened.site.unwrap().made.len(), 1);

    // A trial is made here, as of any figure, and is the package the site makes.
    let changes = record(json!([{ "op": "remove", "target": "earwear" }]));
    let tried = library.try_record(&figure.key, &changes).unwrap();
    let (saved, outcomes) = site.save(library, &figure.key, &first, &changes).unwrap();
    assert_eq!(saved.current(), tried.id);
    assert_eq!(saved.versions, [first.clone(), tried.id.clone()]);
    assert_eq!(outcomes, json!([{ "status": "done" }]));
    assert_eq!(library.base_of(saved.current()).unwrap(), Some(first.clone()), "still edited on what it was made from");

    // Changed on the site since: not saved over, and there to be opened as it is now.
    assert_eq!(site.save(library, &figure.key, &first, &changes).unwrap_err(), "site-changed");
    assert_eq!(site.use_version(library, &figure.key, &first, &first).unwrap_err(), "site-changed");
    let back = site.use_version(library, &figure.key, &tried.id, &first).unwrap();
    assert_eq!(back.current(), first);
    assert_eq!(back.versions.len(), 2);
    assert_eq!(there.lock().unwrap().current, first);

    // A picture is sent once, before the record that names it.
    let drawn = dir.path().join("drawn.png");
    image::RgbaImage::from_pixel(1, 1, image::Rgba([9, 8, 7, 255])).save(&drawn).unwrap();
    let put = library.put_layer(&first, &first, "earwear", &drawn).unwrap();
    let hash = put.image.unwrap().hash;
    let redrawn = record(json!([{ "op": "replace", "target": "earwear", "of": put.of, "image": hash }]));
    there.lock().unwrap().asked.clear();
    let (with, _) = site.save(library, &figure.key, &first, &redrawn).unwrap();
    assert_eq!(there.lock().unwrap().images[&hash], library.image(&hash).unwrap());
    site.save(library, &figure.key, with.current(), &redrawn).unwrap();
    let puts = there.lock().unwrap().asked.iter().filter(|asked| asked.starts_with("PUT")).count();
    assert_eq!(puts, 1);

    // Another computer has the picture from the site.
    let other = home();
    let elsewhere = Site::new(other.dir.path().join("other.json"), Box::new(Arc::clone(keys)));
    elsewhere.connect(&other.library, code).unwrap();
    assert!(!other.library.has_image(&hash));
    elsewhere.open(&other.library, &figure.key).unwrap();
    assert!(other.library.has_image(&hash));

    site.disconnect(library).unwrap();
    assert_eq!(site.address(), None);
    assert!(keys.0.lock().unwrap().is_empty());
    assert_eq!(there.lock().unwrap().key, None, "the site has it back");
    assert!(library.away(&figure.key).is_none());
}

#[test]
fn a_connection_that_ended_or_never_was_is_told_apart() {
    let Home { library, site, there, code, .. } = &home();
    assert_eq!(site.figures(library).unwrap_err(), "site-none");
    assert_eq!(site.connect(library, "hello").unwrap_err(), "site-code");
    site.connect(library, code).unwrap();
    there.lock().unwrap().key = None;
    assert_eq!(site.figures(library).unwrap_err(), "site-removed");
    assert_eq!(site.connect(library, code).unwrap_err(), "site-removed");
    // Nobody listens there any more.
    let closed = TcpListener::bind("127.0.0.1:0").unwrap().local_addr().unwrap();
    assert_eq!(site.connect(library, &format!("http://{closed}#mfs_{}", "0".repeat(64))).unwrap_err(), "site-unreachable");
    assert!(site.address().is_some(), "a code that failed leaves the one there");
}

/// What the real site answers, when there is one to ask: `STUDIO_SITE_CODE`, a connection code of a site
/// whose figures may be looked at. Nothing is changed on it.
#[test]
#[ignore = "asks a real site"]
fn a_real_sites_figures_are_opened() {
    let code = std::env::var("STUDIO_SITE_CODE").expect("STUDIO_SITE_CODE");
    let dir = tempfile::tempdir().unwrap();
    let library = Library::open(dir.path().join("library")).unwrap();
    let site = Site::new(dir.path().join("site.json"), Box::new(Arc::new(Memory::default())));
    let shown = site.connect(&library, &code).unwrap();
    println!("accepts {:?}", shown.accepted);
    for figure in shown.figures {
        let opened = site.open(&library, &figure.key).unwrap();
        println!("{} {:?}: {} versions, editable {}", figure.name, figure.site, opened.versions.len(), library.base_of(opened.current()).unwrap().is_some());
    }
}
