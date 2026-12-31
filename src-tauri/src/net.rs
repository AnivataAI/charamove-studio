//! What the parts that ask something of the network share: how their agents are set up, and opening a page in the
//! user's browser.

use std::process::{Command, Stdio};

use ureq::config::ConfigBuilder;
use ureq::tls::{RootCerts, TlsConfig, TlsProvider};
use ureq::typestate::AgentScope;

/// An agent's set-up, but for how long it waits, which each adds. It follows no redirect: a key or a token goes to the
/// address it is of and nowhere else.
pub(crate) fn config() -> ConfigBuilder<AgentScope> {
    ureq::Agent::config_builder()
        .http_status_as_error(false)
        .max_redirects(0)
        .max_redirects_will_error(false)
        .user_agent("charamove-studio")
        .tls_config(TlsConfig::builder().provider(TlsProvider::NativeTls).root_certs(RootCerts::PlatformVerifier).build())
}

/// Opens `url` in the user's browser; `failed` when it cannot be.
pub(crate) fn open_url(url: &str, failed: &str) -> Result<(), String> {
    let mut command = if cfg!(target_os = "macos") {
        Command::new("/usr/bin/open")
    } else if cfg!(target_os = "windows") {
        let mut command = Command::new("rundll32");
        command.arg("url.dll,FileProtocolHandler");
        command
    } else {
        Command::new("xdg-open")
    };
    command.arg(url).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
    let opened = if cfg!(target_os = "linux") {
        // It may stay until the browser ends.
        command.spawn().map(|mut opening| std::thread::spawn(move || opening.wait())).is_ok()
    } else {
        command.status().is_ok_and(|status| status.success())
    };
    if opened { Ok(()) } else { Err(failed.into()) }
}
