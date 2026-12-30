//! Where an AI of the user's reaches the studio that is open: a channel only this user's programs can open
//! (a socket in the studio's folder; on Windows a named pipe), a JSON object a line each way. No port is
//! opened, so no web page can reach it. The other end is this same program started with `--mcp` (mcp.rs).
//!
//! What is asked for is done by the page (src/animate/agent.ts), which has the film and draws her; this side
//! hands it over, takes the answer back, and knows who is there. Once the user has cut it off it stays so,
//! over restarts too, until they let it in again.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use tokio::io::{AsyncBufReadExt, AsyncRead, AsyncWrite, AsyncWriteExt, BufReader};
use tokio::sync::{mpsc, oneshot, watch};

use crate::awake::Awake;

/// What both ends of the channel have to agree on: raised when what goes over it changes.
pub const LINK: u32 = 1;
/// How long the page, started just now, is waited for.
const PAGE_WITHIN: Duration = Duration::from_secs(20);
/// Longer than anything asked of the page takes: what takes longer it does as a job.
const ANSWER_WITHIN: Duration = Duration::from_secs(300);
/// How long after a connection that failed the next one is waited for.
const AGAIN_AFTER: Duration = Duration::from_secs(1);
/// A line longer than this is no request.
const LONGEST_LINE: u64 = 4 * 1024 * 1024;

/// What the other end says first.
#[derive(Debug, Serialize, Deserialize)]
pub struct Hello {
    pub link: u32,
    /// What the AI's program calls itself.
    pub client: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct Asked {
    pub id: u64,
    pub tool: String,
    #[serde(default)]
    pub args: Value,
}

/// `answer`: what the page made of it (`{ok, data, image?}` or `{ok: false, code, how}`).
#[derive(Debug, Serialize, Deserialize)]
pub struct Answered {
    pub id: u64,
    pub answer: Value,
}

/// What the page is handed: `call` is what it answers by.
#[derive(Clone, Debug, Serialize)]
pub struct Call {
    pub call: u64,
    pub client: String,
    /// Which of those connected it is.
    pub from: u64,
    pub tool: String,
    pub args: Value,
}

/// Who is there, for the page to show.
#[derive(Clone, Debug, Default, Serialize, PartialEq)]
pub struct Present {
    /// The names of the AIs' programs that are connected.
    pub clients: Vec<String>,
    /// Cut off by the user.
    pub cut: bool,
}

/// What the bridge tells the page.
pub enum Tell {
    Call(Call),
    Present(Present),
}

type ToPage = Box<dyn Fn(Tell) + Send + Sync>;

pub struct Bridge {
    to_page: ToPage,
    /// Is there while the user has cut the AIs off.
    cut_file: PathBuf,
    clients: Mutex<HashMap<u64, String>>,
    waiting: Mutex<HashMap<u64, oneshot::Sender<Value>>>,
    ready: watch::Sender<bool>,
    next: AtomicU64,
}

/// Why something was not done, in the shape the page says it in.
pub fn refused(code: &str, how: &str) -> Value {
    json!({ "ok": false, "code": code, "how": how })
}

impl Bridge {
    pub fn new(cut_file: PathBuf, to_page: ToPage) -> Self {
        Self { to_page, cut_file, clients: Mutex::default(), waiting: Mutex::default(), ready: watch::Sender::new(false), next: AtomicU64::new(1) }
    }

    pub fn present(&self) -> Present {
        let cut = self.cut_file.exists();
        let mut clients: Vec<String> = if cut { Vec::new() } else { self.clients.lock().expect("bridge lock").values().cloned().collect() };
        clients.sort();
        clients.dedup();
        Present { clients, cut }
    }

    /// Cuts the AIs off, or lets them in again.
    pub fn cut(&self, cut: bool) -> Result<Present, String> {
        let done = if cut { std::fs::write(&self.cut_file, "") } else { std::fs::remove_file(&self.cut_file) };
        match done {
            Err(error) if cut || error.kind() != std::io::ErrorKind::NotFound => return Err(error.to_string()),
            _ => {}
        }
        if cut {
            self.drop_waiting("off", OFF);
        }
        Ok(self.present())
    }

    /// The page is there to be asked. What was asked of the page before it, now gone, is not answered any more.
    pub fn page_ready(&self) {
        self.drop_waiting("busy", "The studio's window was loaded again. Read the project and try once more.");
        self.ready.send_replace(true);
    }

    /// The page's answer to `call`.
    pub fn answer(&self, call: u64, answer: Value) {
        if let Some(waits) = self.waiting.lock().expect("bridge lock").remove(&call) {
            let _ = waits.send(answer);
        }
    }

    fn drop_waiting(&self, code: &str, how: &str) {
        for (_, waits) in self.waiting.lock().expect("bridge lock").drain() {
            let _ = waits.send(refused(code, how));
        }
    }

    async fn ask(&self, client: &str, from: u64, tool: String, args: Value) -> Value {
        if self.cut_file.exists() {
            return refused("off", OFF);
        }
        let mut ready = self.ready.subscribe();
        if tokio::time::timeout(PAGE_WITHIN, ready.wait_for(|ready| *ready)).await.is_err() {
            return refused("starting", "The studio is still starting. Try again in a few seconds.");
        }
        // Whoever asks is in front of the studio's window more often than not.
        let _awake = Awake::new("Working for an AI", false);
        let call = self.next.fetch_add(1, Ordering::Relaxed);
        let (send, answer) = oneshot::channel();
        self.waiting.lock().expect("bridge lock").insert(call, send);
        // Cut off while the page was waited for: nothing asked before that is done after it.
        if self.cut_file.exists() {
            self.waiting.lock().expect("bridge lock").remove(&call);
            return refused("off", OFF);
        }
        (self.to_page)(Tell::Call(Call { call, client: client.to_owned(), from, tool, args }));
        let answer = tokio::time::timeout(ANSWER_WITHIN, answer).await;
        self.waiting.lock().expect("bridge lock").remove(&call);
        match answer {
            Ok(Ok(answer)) => answer,
            _ => refused("busy", "The studio did not answer. It may be waiting for the user; read the project before you try again."),
        }
    }

    /// Serves one AI's program for as long as it is connected.
    async fn serve(self: &std::sync::Arc<Self>, stream: impl AsyncRead + AsyncWrite + Send + 'static) {
        let (read, mut write) = tokio::io::split(stream);
        let mut lines = BufReader::new(tokio::io::AsyncReadExt::take(read, LONGEST_LINE));
        let mut line = String::new();
        if !matches!(lines.read_line(&mut line).await, Ok(1..)) {
            return;
        }
        let Ok(hello) = serde_json::from_str::<Hello>(&line) else { return };
        let client: String = hello.client.chars().filter(|c| !c.is_control()).take(60).collect();
        let here = self.next.fetch_add(1, Ordering::Relaxed);
        self.clients.lock().expect("bridge lock").insert(here, client.clone());
        (self.to_page)(Tell::Present(self.present()));
        let (send, mut answers) = mpsc::unbounded_channel::<Answered>();
        let writing = tokio::spawn(async move {
            while let Some(answer) = answers.recv().await {
                if write.write_all(&line_of(&answer)).await.is_err() {
                    break;
                }
            }
        });
        loop {
            line.clear();
            lines.get_mut().set_limit(LONGEST_LINE);
            if !matches!(lines.read_line(&mut line).await, Ok(1..)) || !line.ends_with('\n') {
                break;
            }
            let Ok(Asked { id, tool, args }) = serde_json::from_str(&line) else { break };
            let (bridge, client, send) = (std::sync::Arc::clone(self), client.clone(), send.clone());
            tokio::spawn(async move {
                let answer = if hello.link == LINK {
                    bridge.ask(&client, here, tool, args).await
                } else {
                    refused("needs_update", "The studio was updated since this connection began. Ask the user to reconnect this tool, or to restart you.")
                };
                let _ = send.send(Answered { id, answer });
            });
        }
        drop(send);
        self.clients.lock().expect("bridge lock").remove(&here);
        (self.to_page)(Tell::Present(self.present()));
        let _ = writing.await;
    }

    /// Lets AIs' programs in at `at` until the studio ends.
    #[cfg(unix)]
    pub async fn listen(self: std::sync::Arc<Self>, at: PathBuf) -> std::io::Result<()> {
        use std::os::unix::fs::PermissionsExt;
        // Only one studio runs on a folder, so one that is there was left by a studio that is gone.
        let _ = std::fs::remove_file(&at);
        let listener = tokio::net::UnixListener::bind(&at)?;
        std::fs::set_permissions(&at, std::fs::Permissions::from_mode(0o600))?;
        loop {
            let stream = match listener.accept().await {
                Ok((stream, _)) => stream,
                // Too many files open, say: it passes.
                Err(error) => {
                    eprintln!("an AI could not be let in: {error}");
                    tokio::time::sleep(AGAIN_AFTER).await;
                    continue;
                }
            };
            let bridge = std::sync::Arc::clone(&self);
            tokio::spawn(async move { bridge.serve(stream).await });
        }
    }

    #[cfg(windows)]
    pub async fn listen(self: std::sync::Arc<Self>, at: PathBuf) -> std::io::Result<()> {
        use tokio::net::windows::named_pipe::ServerOptions;
        // The first of its name: one another program made in its place is not taken for ours.
        let mut server = ServerOptions::new().first_pipe_instance(true).reject_remote_clients(true).create(&at)?;
        loop {
            let connected = server.connect().await;
            let next = loop {
                match ServerOptions::new().reject_remote_clients(true).create(&at) {
                    Ok(next) => break next,
                    Err(error) => {
                        eprintln!("an AI could not be let in: {error}");
                        tokio::time::sleep(AGAIN_AFTER).await;
                    }
                }
            };
            let stream = std::mem::replace(&mut server, next);
            if let Err(error) = connected {
                eprintln!("an AI could not be let in: {error}");
                tokio::time::sleep(AGAIN_AFTER).await;
                continue;
            }
            let bridge = std::sync::Arc::clone(&self);
            tokio::spawn(async move { bridge.serve(stream).await });
        }
    }
}

const OFF: &str = "The user has disconnected AIs in the studio. Do not go on; tell them they can let you in again from “AI access” (“AI 协作”, “AI 連携”, “AI 연결”) there.";

/// Where the studio whose data is in `data` is reached.
pub fn place(data: &Path) -> PathBuf {
    if cfg!(windows) {
        // Pipes have one flat space of names for all users: told apart by the folder.
        let name: String = data.to_string_lossy().chars().map(|c| if c.is_alphanumeric() { c } else { '-' }).collect();
        PathBuf::from(format!(r"\\.\pipe\{name}"))
    } else {
        data.join("ai.sock")
    }
}

pub fn line_of(value: &impl Serialize) -> Vec<u8> {
    let mut line = serde_json::to_vec(value).expect("plain data");
    line.push(b'\n');
    line
}
