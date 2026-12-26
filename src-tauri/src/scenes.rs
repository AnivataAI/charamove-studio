//! The room that the scenes of a film run in (src/scenes/room.html): a page of its own under `scene:`, whose policy lets
//! it load nothing and which belongs to no site. What a scene's code may do is seen to by that, not by the code: a film
//! may come from anyone.

use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use sha2::{Digest, Sha256};
use tauri::http::{Request, Response, StatusCode};

pub const SCHEME: &str = "scene";
const ROOM: &str = include_str!("../../src/scenes/room.html");
/// The same as the page is served with while it is worked on (vite.config.ts); the room's own script is let run by its hash.
const POLICY: &str = include_str!("../../src/scenes/policy.txt");
/// Put on the page's address when it was opened again after it broke down: what was drawn then is not begun by itself.
#[cfg(target_os = "macos")]
const CAME_BACK: &str = "back=1";

fn policy() -> String {
    let script = ROOM.split_once("<script>").and_then(|(_, rest)| rest.split_once("</script>")).expect("the room has a script").0;
    POLICY.trim().replace("HASH", &STANDARD.encode(Sha256::digest(script)))
}

/// The room, and nothing else, whatever is asked for.
pub fn answer(request: &Request<Vec<u8>>) -> Response<&'static [u8]> {
    let found = request.uri().path() == "/";
    Response::builder()
        .status(if found { StatusCode::OK } else { StatusCode::NOT_FOUND })
        .header("Content-Type", "text/html; charset=utf-8")
        .header("Content-Security-Policy", policy())
        .header("X-Content-Type-Options", "nosniff")
        .body(if found { ROOM.as_bytes() } else { b"" })
        .expect("a response that is sound")
}

/// A scene may take so much of the computer that the system ends what shows the page: it is opened again, and told so.
#[cfg(target_os = "macos")]
pub fn open_again(page: &tauri::Webview) {
    let opened = page.url().map(|mut url| {
        url.set_query(Some(CAME_BACK));
        page.navigate(url)
    });
    if !matches!(opened, Ok(Ok(()))) {
        let _ = page.reload();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_room_may_load_nothing_and_is_all_there_is() {
        let ask = |path: &str| answer(&Request::builder().uri(format!("scene://localhost{path}")).body(Vec::new()).unwrap());
        let room = ask("/");
        let policy = room.headers()["Content-Security-Policy"].to_str().unwrap().to_owned();
        assert!(policy.starts_with("default-src 'none'; script-src 'sha256-") && policy.ends_with("sandbox allow-scripts") && !policy.contains("HASH"), "{policy}");
        for open in ["connect-src", "allow-same-origin", "unsafe", "http", "*", "ipc", "tauri", "'self'"] {
            assert!(!policy.contains(open), "{open} in {policy}");
        }
        assert!(room.body().starts_with(b"<!doctype html>"));
        for other in ["/index.html", "/../lib.rs", "/%2e%2e/"] {
            assert_eq!((ask(other).status(), ask(other).body().len()), (StatusCode::NOT_FOUND, 0));
        }
    }

    #[test]
    fn the_page_lets_the_room_in_and_is_no_more_open_for_it() {
        let config: serde_json::Value = serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        for name in ["csp", "devCsp"] {
            let page = config["app"]["security"][name].as_str().unwrap();
            assert!(page.ends_with("; frame-src scene: http://scene.localhost"), "{page}");
            assert!(!page.contains("'unsafe-eval'"), "{page}");
        }
    }
}
