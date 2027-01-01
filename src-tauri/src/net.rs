//! What the parts that ask something of the network share: how their agents are set up, and opening a page in the
//! user's browser.

use std::process::{Command, Stdio};

use ureq::{Proxy, ProxyProtocol};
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
    config.proxy(proxy(|name| std::env::var(name).ok()))
}

/// The proxy the environment names, by the names an agent looks at itself and in their order. An agent takes the first one,
/// and has no way to use a SOCKS proxy: it would connect past it and past any other. So one for HTTP goes before one for
/// SOCKS (Clash and Surge name both); and where there is none but for SOCKS, that is asked as one for HTTP, which many
/// answer at the same port. Where it does not, or where none that is named can be read, LivLiv is not reached, rather
/// than reached past the proxy.
fn proxy(env: impl Fn(&str) -> Option<String>) -> Option<Proxy> {
    let said = |names: &[&str]| -> Vec<String> { names.iter().flat_map(|name| [env(name), env(&name.to_ascii_lowercase())]).flatten().filter(|value| !value.trim().is_empty()).collect() };
    let named = said(&["ALL_PROXY", "HTTPS_PROXY", "HTTP_PROXY"]);
    if named.is_empty() {
        return None;
    }
    let read: Vec<Proxy> = named.iter().filter_map(|each| Proxy::new(each.trim()).ok()).collect();
    let is_http = |proxy: &&Proxy| matches!(proxy.protocol(), ProxyProtocol::Http | ProxyProtocol::Https);
    // Nothing answers there.
    let nowhere = Proxy::new("http://127.0.0.1:1").ok();
    let proxy = read.iter().find(is_http).or(read.first()).or(nowhere.as_ref())?;
    let mut built = Proxy::builder(if is_http(&proxy) { proxy.protocol() } else { ProxyProtocol::Http }).host(proxy.host()).port(proxy.port());
    if let Some(name) = proxy.username() {
        built = built.username(name);
    }
    if let Some(password) = proxy.password() {
        built = built.password(password);
    }
    for host in said(&["NO_PROXY"]).first().map_or("", String::as_str).split(',') {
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

    fn with(vars: &[(&str, &str)]) -> Option<(String, u16)> {
        let proxy = proxy(|name| vars.iter().find(|(each, _)| *each == name).map(|(_, value)| (*value).to_owned()))?;
        assert!(matches!(proxy.protocol(), ProxyProtocol::Http | ProxyProtocol::Https), "nothing else can be used");
        Some((proxy.host().to_owned(), proxy.port()))
    }
    const HTTP: &str = "http://127.0.0.1:7890";
    const SOCKS: &str = "socks5://127.0.0.1:7891";

    #[test]
    fn an_http_proxy_goes_before_a_socks_one() {
        let http = Some(("127.0.0.1".to_owned(), 7890));
        assert_eq!(with(&[("ALL_PROXY", SOCKS), ("HTTPS_PROXY", HTTP)]), http);
        assert_eq!(with(&[("all_proxy", "SOCKS5H://127.0.0.1:7891"), ("https_proxy", SOCKS), ("http_proxy", HTTP)]), http);
        assert_eq!(with(&[("ALL_PROXY", HTTP), ("HTTPS_PROXY", "http://127.0.0.1:1")]), http, "in an agent's own order");
        assert_eq!(with(&[("ALL_PROXY", SOCKS), ("HTTPS_PROXY", "ftp://bad"), ("HTTP_PROXY", HTTP)]), http, "one that is none is passed over");
        assert_eq!(with(&[("HTTPS_PROXY", " "), ("https_proxy", HTTP)]), http, "one that is empty is not said");
        assert_eq!(with(&[("HTTPS_PROXY", "ftp://bad"), ("https_proxy", HTTP)]), http, "nor does it hide the other of its name");
        assert_eq!(with(&[("ALL_PROXY", " ")]), None);
        assert_eq!(with(&[]), None);
    }

    #[test]
    fn a_socks_proxy_alone_is_not_gone_past() {
        for name in ["ALL_PROXY", "HTTPS_PROXY", "http_proxy"] {
            assert_eq!(with(&[(name, SOCKS)]), Some(("127.0.0.1".to_owned(), 7891)), "{name}");
        }
        assert_eq!(with(&[("HTTPS_PROXY", "ftp://bad"), ("https_proxy", SOCKS)]), Some(("127.0.0.1".to_owned(), 7891)));
    }

    #[test]
    fn one_that_cannot_be_read_is_not_gone_past_either() {
        assert_eq!(with(&[("HTTPS_PROXY", "ftp://bad"), ("all_proxy", "http://")]), Some(("127.0.0.1".to_owned(), 1)));
    }

    #[test]
    fn what_needs_no_proxy_and_who_asks_are_kept() {
        let vars = [("ALL_PROXY", SOCKS), ("HTTPS_PROXY", "http://me:secret@127.0.0.1:7890"), ("NO_PROXY", "localhost, .example.org")];
        let proxy = proxy(|name| vars.iter().find(|(each, _)| *each == name).map(|(_, value)| (*value).to_owned())).unwrap();
        assert_eq!((proxy.username(), proxy.password()), (Some("me"), Some("secret")));
        assert!(proxy.is_no_proxy(&"https://localhost/".parse().unwrap()) && proxy.is_no_proxy(&"https://a.example.org/".parse().unwrap()));
        assert!(!proxy.is_no_proxy(&"https://livliv.ai/".parse().unwrap()));
    }
}
