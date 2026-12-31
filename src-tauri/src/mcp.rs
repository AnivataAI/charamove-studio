//! `--mcp`: what an AI's program (Claude, Codex, Cursor) starts to use the studio, speaking the Model Context
//! Protocol over its standard input and output. It has no window and does nothing itself: it lists the tools
//! (tools.json) and hands each call to the studio that is open (bridge.rs), opening it when it is not.
//! Only a call opens it, not being started: an AI's program starts all its tools whenever it runs.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use rmcp::model::{
    CallToolRequestParams, CallToolResponse, CallToolResult, ContentBlock, Implementation, ListToolsResult, PaginatedRequestParams, ServerCapabilities, ServerConfig, Tool,
};
use rmcp::service::{RequestContext, RoleServer};
use rmcp::{ErrorData, ServerHandler, ServiceExt};
use serde_json::Value;
use tokio::io::{AsyncBufReadExt, AsyncRead, AsyncWrite, AsyncWriteExt, BufReader};
use tokio::sync::{mpsc, oneshot};

use crate::bridge::{Answered, Asked, Hello, LINK, line_of, place, refused};

/// The tools and what an AI is told of them all; the page answers to the same names (src/animate/agent.ts).
const TOOLS: &str = include_str!("tools.json");
/// How long a studio just opened is waited for.
const OPEN_WITHIN: Duration = Duration::from_secs(25);

#[derive(serde::Deserialize)]
struct Offered {
    instructions: String,
    tools: Vec<Tool>,
}

fn offered() -> Offered {
    serde_json::from_str(TOOLS).expect("tools.json is part of the program")
}

/// Those who wait for an answer, by what they asked; None once nobody is there to answer.
type Waiting = Arc<Mutex<Option<HashMap<u64, oneshot::Sender<Value>>>>>;

/// The open studio, as long as it is there.
#[derive(Clone)]
struct Link {
    asks: mpsc::UnboundedSender<Asked>,
    waiting: Waiting,
}

impl Link {
    fn over(stream: impl AsyncRead + AsyncWrite + Send + 'static, client: &str) -> Self {
        let (read, mut write) = tokio::io::split(stream);
        let (asks, mut asked) = mpsc::unbounded_channel::<Asked>();
        let waiting: Waiting = Arc::new(Mutex::new(Some(HashMap::new())));
        // A Windows pipe has no half-close. When the last sender goes away, the reader
        // must also drop its half, otherwise Studio keeps the disconnected client forever.
        let (writer, mut closed) = oneshot::channel::<()>();
        let hello = line_of(&Hello { link: LINK, client: client.to_owned() });
        tokio::spawn(async move {
            let _lifetime = writer;
            if write.write_all(&hello).await.is_err() {
                return;
            }
            while let Some(ask) = asked.recv().await {
                if write.write_all(&line_of(&ask)).await.is_err() {
                    break;
                }
            }
            // The half that reads is still held: without this the studio would not hear that nobody is there any more.
            let _ = write.shutdown().await;
        });
        let held = Arc::clone(&waiting);
        tokio::spawn(async move {
            let mut lines = BufReader::new(read).lines();
            while let Ok(Some(line)) = tokio::select! {
                line = lines.next_line() => line,
                _ = &mut closed => Ok(None),
            } {
                let Ok(Answered { id, answer }) = serde_json::from_str(&line) else { break };
                let waits = held.lock().expect("link lock").as_mut().and_then(|waiting| waiting.remove(&id));
                if let Some(waits) = waits {
                    let _ = waits.send(answer);
                }
            }
            // Gone: those who wait hear it by their sender being dropped, those who come find none.
            held.lock().expect("link lock").take();
        });
        Self { asks, waiting }
    }

    /// The answer; None when the studio went away before it was there.
    async fn ask(&self, ask: Asked) -> Option<Value> {
        let (send, answer) = oneshot::channel();
        self.waiting.lock().expect("link lock").as_mut()?.insert(ask.id, send);
        self.asks.send(ask).ok()?;
        answer.await.ok()
    }

    fn is_there(&self) -> bool {
        self.waiting.lock().expect("link lock").is_some()
    }
}

pub struct Relay {
    at: PathBuf,
    open_studio: fn() -> std::io::Result<()>,
    link: tokio::sync::Mutex<Option<Link>>,
    next: AtomicU64,
}

impl Relay {
    pub fn new(data: &Path, open_studio: fn() -> std::io::Result<()>) -> Self {
        Self { at: place(data), open_studio, link: tokio::sync::Mutex::default(), next: AtomicU64::new(1) }
    }

    async fn linked(&self, client: &str) -> Result<Link, String> {
        // Held while it opens: a second call waits for the same studio.
        let mut link = self.link.lock().await;
        if let Some(link) = link.as_ref().filter(|link| link.is_there()) {
            return Ok(link.clone());
        }
        let made = match reach(&self.at, client).await {
            Ok(made) => made,
            Err(_) => {
                (self.open_studio)().map_err(|error| format!("The studio could not be opened ({error}). Ask the user to open it."))?;
                let until = tokio::time::Instant::now() + OPEN_WITHIN;
                loop {
                    tokio::time::sleep(Duration::from_millis(250)).await;
                    match reach(&self.at, client).await {
                        Ok(made) => break made,
                        Err(_) if tokio::time::Instant::now() < until => {}
                        Err(_) => return Err("The studio is opening. Try again in a few seconds.".into()),
                    }
                }
            }
        };
        *link = Some(made.clone());
        Ok(made)
    }

    pub async fn call(&self, client: &str, tool: &str, args: Value) -> Value {
        let link = match self.linked(client).await {
            Ok(link) => link,
            Err(how) => return refused("starting", &how),
        };
        let id = self.next.fetch_add(1, Ordering::Relaxed);
        link.ask(Asked { id, tool: tool.to_owned(), args }).await.unwrap_or_else(|| refused("closed", "The studio was closed. What was kept is there when it is opened again; calling a tool opens it."))
    }
}

#[cfg(unix)]
async fn reach(at: &Path, client: &str) -> std::io::Result<Link> {
    Ok(Link::over(tokio::net::UnixStream::connect(at).await?, client))
}

#[cfg(windows)]
async fn reach(at: &Path, client: &str) -> std::io::Result<Link> {
    use tokio::net::windows::named_pipe::ClientOptions;
    /// All of the pipe's ends are taken just now (ERROR_PIPE_BUSY).
    const BUSY: i32 = 231;
    for _ in 0..20 {
        match ClientOptions::new().open(at) {
            Err(error) if error.raw_os_error() == Some(BUSY) => tokio::time::sleep(Duration::from_millis(50)).await,
            opened => return Ok(Link::over(opened?, client)),
        }
    }
    Err(std::io::Error::from_raw_os_error(BUSY))
}

/// What the page made of a call, as the protocol has it.
fn told(mut answer: Value) -> CallToolResult {
    let image = answer.get_mut("image").map(Value::take).filter(|image| !image.is_null());
    let ok = answer.get("ok").and_then(Value::as_bool).unwrap_or(false);
    let said = match answer {
        Value::Object(mut answer) if ok => answer.remove("data").unwrap_or_default(),
        Value::Object(mut answer) => {
            answer.remove("ok");
            answer.remove("image");
            Value::Object(answer)
        }
        other => other,
    };
    let mut content = vec![ContentBlock::text(said.to_string())];
    if let Some((data, kind)) = image.as_ref().and_then(|image| Some((image.get("data")?.as_str()?, image.get("type")?.as_str()?))) {
        content.insert(0, ContentBlock::image(data, kind));
    }
    if ok { CallToolResult::success(content) } else { CallToolResult::error(content) }
}

impl ServerHandler for Relay {
    fn get_info(&self) -> ServerConfig {
        ServerConfig::new(ServerCapabilities::builder().enable_tools().build())
            .with_server_info(Implementation::new("charamove-studio", env!("CARGO_PKG_VERSION")).with_title("Charamove Studio"))
            .with_instructions(offered().instructions)
    }

    async fn list_tools(&self, _: Option<PaginatedRequestParams>, _: RequestContext<RoleServer>) -> Result<ListToolsResult, ErrorData> {
        Ok(ListToolsResult::with_all_items(offered().tools))
    }

    async fn call_tool(&self, request: CallToolRequestParams, context: RequestContext<RoleServer>) -> Result<CallToolResponse, ErrorData> {
        if !offered().tools.iter().any(|tool| tool.name == request.name) {
            return Err(ErrorData::invalid_params(format!("there is no tool {}", request.name), None));
        }
        let client = context.client_info().map(|client| client.title.unwrap_or(client.name)).unwrap_or_else(|| "AI".into());
        let answer = self.call(&client, &request.name, Value::Object(request.arguments.unwrap_or_default())).await;
        Ok(told(answer).into())
    }
}

/// The studio's own program, as one starts it: on Linux the AppImage it came in, whose inside is elsewhere each time.
pub fn program() -> std::io::Result<PathBuf> {
    match std::env::var_os("APPIMAGE") {
        Some(image) if cfg!(target_os = "linux") => Ok(image.into()),
        _ => std::env::current_exe(),
    }
}

/// Opens the studio, to go on by itself when the AI's program ends.
fn open_studio() -> std::io::Result<()> {
    use std::process::{Command, Stdio};
    let program = program()?;
    #[cfg(target_os = "macos")]
    if let Some(app) = program.ancestors().find(|path| path.extension().is_some_and(|ext| ext == "app")) {
        return Command::new("open").arg(app).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).status().and_then(|status| {
            if status.success() { Ok(()) } else { Err(std::io::Error::other("it is not where it was")) }
        });
    }
    let mut command = Command::new(program);
    command.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
    #[cfg(unix)]
    std::os::unix::process::CommandExt::process_group(&mut command, 0);
    command.spawn().map(drop)
}

/// Serves the AI's program this was started by until it ends the conversation.
pub fn run(data: &Path) -> Result<(), String> {
    let runtime = tokio::runtime::Builder::new_multi_thread().worker_threads(2).enable_all().build().map_err(|error| error.to_string())?;
    let served = runtime.block_on(async {
        let service = Relay::new(data, open_studio).serve(rmcp::transport::stdio()).await.map_err(|error| error.to_string())?;
        service.waiting().await.map(drop).map_err(|error| error.to_string())
    });
    // Its reading of the standard input cannot be stopped, only left.
    runtime.shutdown_background();
    served
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::bridge::{Bridge, Call, Present, Tell};
    use serde_json::json;

    fn never() -> std::io::Result<()> {
        Err(std::io::Error::other("there is none"))
    }

    /// A studio whose page answers by `page`, and what it was told of who is there.
    fn studio(dir: &Path, page: impl Fn(&Bridge, Call) + Send + Sync + 'static) -> (Arc<Bridge>, Arc<Mutex<Vec<Present>>>) {
        let seen = Arc::new(Mutex::new(Vec::new()));
        let bridge = Arc::new_cyclic(|bridge: &std::sync::Weak<Bridge>| {
            let (bridge, seen) = (bridge.clone(), Arc::clone(&seen));
            Bridge::new(
                dir.join("cut"),
                Box::new(move |tell| match tell {
                    Tell::Call(call) => page(&bridge.upgrade().unwrap(), call),
                    Tell::Present(present) => seen.lock().unwrap().push(present),
                }),
            )
        });
        let _ = std::fs::remove_file(place(dir));
        tokio::spawn(Arc::clone(&bridge).listen(place(dir)));
        (bridge, seen)
    }

    async fn until(what: impl Fn() -> bool) {
        for _ in 0..500 {
            if what() {
                return;
            }
            tokio::time::sleep(Duration::from_millis(10)).await;
        }
        panic!("it did not come to be");
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn a_call_goes_to_the_page_and_its_answer_back() {
        let dir = tempfile::tempdir().unwrap();
        let (bridge, seen) = studio(dir.path(), |bridge, call| bridge.answer(call.call, json!({ "ok": true, "data": [call.client, call.tool, call.args] })));
        until(|| place(dir.path()).exists()).await;
        let relay = Arc::new(Relay::new(dir.path(), never));
        let first = tokio::spawn({
            let relay = Arc::clone(&relay);
            async move { relay.call("Some AI", "look", json!({ "at": [1] })).await }
        });
        tokio::time::sleep(Duration::from_millis(50)).await;
        assert!(!first.is_finished(), "it waits for the page");
        bridge.page_ready();
        assert_eq!(first.await.unwrap(), json!({ "ok": true, "data": ["Some AI", "look", { "at": [1] }] }));
        assert_eq!(bridge.present(), Present { clients: vec!["Some AI".into()], cut: false });

        assert_eq!(bridge.cut(true).unwrap(), Present { clients: vec![], cut: true });
        assert_eq!(relay.call("Some AI", "look", json!({})).await["code"], "off");
        bridge.cut(false).unwrap();
        assert_eq!(relay.call("Some AI", "look", json!({})).await["ok"], true);
        drop(relay);
        until(|| seen.lock().unwrap().last() == Some(&Present::default())).await;
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn what_a_page_left_unanswered_is_told_when_it_is_gone() {
        let dir = tempfile::tempdir().unwrap();
        let come = Arc::new(std::sync::atomic::AtomicUsize::new(0));
        let (bridge, _) = studio(dir.path(), {
            let come = Arc::clone(&come);
            move |_, _| _ = come.fetch_add(1, std::sync::atomic::Ordering::SeqCst)
        });
        bridge.page_ready();
        until(|| place(dir.path()).exists()).await;
        let relay = Arc::new(Relay::new(dir.path(), never));
        for (nth, (gone, code)) in [("page", "busy"), ("cut", "off")].into_iter().enumerate() {
            let asked = tokio::spawn({
                let relay = Arc::clone(&relay);
                async move { relay.call("AI", "look", json!({})).await }
            });
            // The page has it, however slow this computer is just now.
            until(|| come.load(std::sync::atomic::Ordering::SeqCst) > nth).await;
            if gone == "page" { bridge.page_ready() } else { drop(bridge.cut(true)) }
            assert_eq!(asked.await.unwrap()["code"], code);
        }
    }

    #[tokio::test]
    async fn a_studio_that_cannot_be_opened_is_said_so() {
        let dir = tempfile::tempdir().unwrap();
        let answer = Relay::new(dir.path(), never).call("AI", "look", json!({})).await;
        assert_eq!((answer["ok"].as_bool(), answer["code"].as_str()), (Some(false), Some("starting")));
    }

    #[test]
    fn the_tools_are_whole_and_say_what_they_do() {
        let Offered { instructions, tools } = offered();
        assert!(instructions.len() < 4000);
        assert_eq!(tools.len(), 23);
        for tool in &tools {
            let hints = tool.annotations.as_ref().unwrap();
            // Left out, each of these is taken for the worst.
            assert!(hints.read_only_hint.is_some() && hints.destructive_hint.is_some(), "{}", tool.name);
            // Only this one reaches out: to the image service.
            assert_eq!(hints.open_world_hint, Some(tool.name == "ask_user"), "{}", tool.name);
            assert_eq!(tool.input_schema["type"], "object");
            assert_eq!(tool.input_schema["additionalProperties"], false, "{}", tool.name);
        }
    }

    #[test]
    fn an_answer_is_told_as_text_and_picture() {
        let good = serde_json::to_value(told(json!({ "ok": true, "data": { "rev": 2 }, "image": { "type": "image/jpeg", "data": "AAAA" } }))).unwrap();
        assert_eq!((&good["content"][0]["type"], &good["content"][0]["mimeType"], &good["content"][1]["text"]), (&json!("image"), &json!("image/jpeg"), &json!(r#"{"rev":2}"#)));
        let bad = serde_json::to_value(told(refused("busy", "wait"))).unwrap();
        assert_eq!((&bad["isError"], &bad["content"][0]["text"]), (&json!(true), &json!(r#"{"code":"busy","how":"wait"}"#)));
    }
}
