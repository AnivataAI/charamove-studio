//! What the parts that ask something of the network share: how their agents are set up, and opening a page in the
//! user's browser.

use std::process::{Command, Stdio};

use ureq::Proxy;
use ureq::config::ConfigBuilder;
use ureq::tls::{RootCerts, TlsConfig, TlsProvider};
use ureq::typestate::AgentScope;

/// An agent's set-up, but for how long it waits, which each adds. It follows no redirect: a key or a token goes to the
/// address it is of and nowhere else.
pub(crate) fn config() -> ConfigBuilder<AgentScope> {
    let config = ureq::Agent::config_builder()
        .http_status_as_error(false)
        .max_redirects(0)
        .max_redirects_will_error(false)
        .user_agent("charamove-studio")
        .tls_config(TlsConfig::builder().provider(TlsProvider::NativeTls).root_certs(RootCerts::PlatformVerifier).build());
    match http_proxy(|name| std::env::var(name).ok()) {
        Some(proxy) => config.proxy(Some(proxy)),
        None => config,
    }
}

/// The HTTP proxy to use where `ALL_PROXY` names a SOCKS one and `HTTPS_PROXY` or `HTTP_PROXY` names another beside it, as
/// Clash and Surge set them. An agent looks at `ALL_PROXY` first and, with no way to use a SOCKS proxy, would connect past
/// both. Nothing anywhere else: the agent then reads the environment itself.
fn http_proxy(env: impl Fn(&str) -> Option<String>) -> Option<Proxy> {
    let said = |name: &str| env(name).or_else(|| env(&name.to_ascii_lowercase())).filter(|value| !value.is_empty());
    let is_socks = |proxy: &str| proxy.to_ascii_lowercase().starts_with("socks");
    said("ALL_PROXY").filter(|all| is_socks(all))?;
    let named = ["HTTPS_PROXY", "HTTP_PROXY"].iter().filter_map(|name| said(name)).find(|proxy| !is_socks(proxy))?;
    let proxy = Proxy::new(&named).ok()?;
    let mut built = Proxy::builder(proxy.protocol()).host(proxy.host()).port(proxy.port());
    if let Some(name) = proxy.username() {
        built = built.username(name);
    }
    if let Some(password) = proxy.password() {
        built = built.password(password);
    }
    for host in said("NO_PROXY").unwrap_or_default().split(',') {
        built = built.no_proxy(host.trim());
    }
    built.build().ok()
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

#[cfg(test)]
mod tests {
    use super::*;

    fn with(vars: &[(&str, &str)]) -> Option<Proxy> {
        http_proxy(|name| vars.iter().find(|(each, _)| *each == name).map(|(_, value)| (*value).to_owned()))
    }

    #[test]
    fn an_http_proxy_beside_a_socks_one_is_used() {
        let both = [("ALL_PROXY", "socks5://127.0.0.1:7891"), ("HTTPS_PROXY", "http://127.0.0.1:7890"), ("NO_PROXY", "localhost, .example.org")];
        let proxy = with(&both).unwrap();
        assert_eq!((proxy.host(), proxy.port(), proxy.protocol()), ("127.0.0.1", 7890, ureq::ProxyProtocol::Http));
        assert!(proxy.is_no_proxy(&"https://localhost/".parse().unwrap()) && proxy.is_no_proxy(&"https://a.example.org/".parse().unwrap()));
        assert!(!proxy.is_no_proxy(&"https://livliv.ai/".parse().unwrap()));
        assert_eq!(with(&[("all_proxy", "SOCKS5H://127.0.0.1:7891"), ("https_proxy", "socks5://127.0.0.1:7891"), ("http_proxy", "http://me:secret@127.0.0.1:7890")]).unwrap().username(), Some("me"));
    }

    #[test]
    fn otherwise_the_agent_reads_the_environment() {
        assert!(with(&[]).is_none());
        assert!(with(&[("HTTPS_PROXY", "http://127.0.0.1:7890")]).is_none());
        assert!(with(&[("ALL_PROXY", "http://127.0.0.1:7890"), ("HTTPS_PROXY", "http://127.0.0.1:7892")]).is_none());
        assert!(with(&[("ALL_PROXY", "socks5://127.0.0.1:7891")]).is_none());
    }
}
