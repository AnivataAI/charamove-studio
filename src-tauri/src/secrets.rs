//! Where the studio keeps the keys it was given: the system's key store, by the address each is for.

use std::fs;
use std::path::Path;

use serde_json::Value;

pub trait Secrets: Send + Sync {
    fn get(&self, address: &str) -> Result<Option<String>, String>;
    fn set(&self, address: &str, key: &str) -> Result<(), String>;
    fn forget(&self, address: &str);
}

/// The system's key store, under the app's own name. One kept there under its old name (moved.rs) is taken over when
/// it is first asked for: the system may ask the user about that, so not before.
pub struct SystemKeys {
    pub name: String,
    pub before: Option<String>,
}

impl SystemKeys {
    fn read(name: &str, address: &str) -> Result<Option<String>, String> {
        match keyring::Entry::new(name, address).and_then(|entry| entry.get_password()) {
            Ok(key) => Ok(Some(key)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(_) => Err("key-read".into()),
        }
    }
}

impl Secrets for SystemKeys {
    fn get(&self, address: &str) -> Result<Option<String>, String> {
        if let Some(key) = Self::read(&self.name, address)? {
            return Ok(Some(key));
        }
        let Some(before) = &self.before else { return Ok(None) };
        let key = Self::read(before, address)?;
        if let Some(key) = &key {
            let _ = self.set(address, key);
        }
        Ok(key)
    }

    fn set(&self, address: &str, key: &str) -> Result<(), String> {
        keyring::Entry::new(&self.name, address).and_then(|entry| entry.set_password(key)).map_err(|_| "key-store".into())
    }

    fn forget(&self, address: &str) {
        // Under the old name too: forgotten is forgotten.
        for name in [Some(&self.name), self.before.as_ref()].into_iter().flatten() {
            let _ = keyring::Entry::new(name, address).and_then(|entry| entry.delete_credential());
        }
    }
}

/// Up to 0.1.1 the studio could be connected to a site: its address in `file`, its key in `keys`. Nothing uses them any
/// more, so they are not left lying. The system may ask the user about the key; this is tried once, whatever they answer.
pub fn leave_site(file: &Path, keys: &dyn Secrets) {
    let Ok(kept) = fs::read(file) else { return };
    if let Some(url) = serde_json::from_slice::<Value>(&kept).ok().as_ref().and_then(|kept| kept["url"].as_str()) {
        keys.forget(url);
    }
    let _ = fs::remove_file(file);
}

#[cfg(test)]
mod tests {
    use std::sync::Mutex;

    use super::*;

    #[test]
    fn a_site_once_connected_to_is_forgotten() {
        struct Forgot(Mutex<Vec<String>>);
        impl Secrets for Forgot {
            fn get(&self, _: &str) -> Result<Option<String>, String> {
                unreachable!("the system may ask the user about that")
            }
            fn set(&self, _: &str, _: &str) -> Result<(), String> {
                unreachable!()
            }
            fn forget(&self, address: &str) {
                self.0.lock().unwrap().push(address.to_owned());
            }
        }
        let keys = Forgot(Mutex::default());
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("site.json");
        leave_site(&file, &keys);
        fs::write(&file, r#"{ "url": "https://site.example" }"#).unwrap();
        leave_site(&file, &keys);
        leave_site(&file, &keys);
        assert_eq!(*keys.0.lock().unwrap(), ["https://site.example"]);
        // One that cannot be read goes too.
        fs::write(&file, "{").unwrap();
        leave_site(&file, &keys);
        assert!(!file.exists());
    }
}
