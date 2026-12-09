//! The studio's name for a package: SHA-256 over the atlas and the canonical manifest, as the
//! player's docs/format.md §1.3 lays out, taken over the manifest as it is in its file.
//!
//! The server takes the same hash over the manifest after reading it into its own typed form,
//! which writes some numbers differently (a 32-bit float read back as 64-bit), so a package the
//! site stored has another id here (checked on a site package: 141c… there, e54a… here). The
//! studio's packages, and the `editBase` an edit here writes, use the studio's id; bringing them to
//! the site is a later step, which names them the site's way there.

use serde_json::{Map, Value};
use sha2::{Digest, Sha256};

/// The manifest's own fields (format.md §8). Any other top-level field is not part of the id.
const MANIFEST_FIELDS: [&str; 17] = [
    "schemaVersion",
    "rigIrVersion",
    "characterAssetContractVersion",
    "profile",
    "sourceMasterAssetId",
    "sourceGenerationFingerprint",
    "quality",
    "canvas",
    "textures",
    "bones",
    "parts",
    "motionProfile",
    "outfitProfile",
    "semanticAnchors",
    "semantics",
    "spatialProfile",
    "anime25dPlayback",
];

/// The studio's id of the package of `atlas` (the PNG file's bytes) and `manifest`.
pub fn package_id(atlas: &[u8], manifest: &Value) -> String {
    let canonical = serde_json::to_vec(&canonical_manifest(manifest)).expect("a JSON value writes");
    let mut hasher = Sha256::new();
    hasher.update(b"myriad-rig-package-v1\0");
    hasher.update((atlas.len() as u64).to_be_bytes());
    hasher.update(atlas);
    hasher.update((canonical.len() as u64).to_be_bytes());
    hasher.update(&canonical);
    hasher.finalize().iter().map(|byte| format!("{byte:02x}")).collect()
}

/// The manifest as the server reads it: its own fields only, absent where the server leaves them
/// out (null; an empty `semanticAnchors`; a bust's `profile`), each texture's `url` replaced by
/// `asset://atlas/<id>`, every object's keys in byte order.
fn canonical_manifest(manifest: &Value) -> Value {
    let mut kept = Map::new();
    for field in MANIFEST_FIELDS {
        let Some(value) = manifest.get(field) else { continue };
        let left_out = value.is_null()
            || (field == "semanticAnchors" && value.as_object().is_some_and(Map::is_empty))
            || (field == "profile" && value.as_str() == Some("bust"));
        if !left_out {
            kept.insert(field.to_owned(), value.clone());
        }
    }
    if let Some(textures) = kept.get_mut("textures").and_then(Value::as_array_mut) {
        for texture in textures {
            let id = texture.get("id").and_then(Value::as_str).map(str::to_owned);
            if let (Some(id), Some(texture)) = (id, texture.as_object_mut()) {
                texture.insert("url".into(), Value::String(format!("asset://atlas/{id}")));
            }
        }
    }
    sorted(Value::Object(kept))
}

/// Keys inserted in byte order, at every depth: the same bytes whether this build's serde_json
/// keeps maps sorted or in insertion order.
fn sorted(value: Value) -> Value {
    match value {
        Value::Object(map) => {
            let mut entries: Vec<(String, Value)> = map.into_iter().collect();
            entries.sort_by(|(a, _), (b, _)| a.as_bytes().cmp(b.as_bytes()));
            Value::Object(entries.into_iter().map(|(key, value)| (key, sorted(value))).collect())
        }
        Value::Array(items) => Value::Array(items.into_iter().map(sorted).collect()),
        other => other,
    }
}

/// Whether `id` has the form of a package id: 64 lowercase hex digits.
pub fn is_package_id(id: &str) -> bool {
    id.len() == 64 && id.bytes().all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn the_id_ignores_key_order_whitespace_urls_and_foreign_fields() {
        let a = json!({ "schemaVersion": 1, "textures": [{ "id": "t", "url": "/x" }], "canvas": { "width": 2.5 } });
        let b: Value = serde_json::from_str(
            r#"{ "canvas": {"width": 2.5}, "mine": true, "semanticAnchors": {}, "profile": "bust",
                 "textures": [{"url": "/elsewhere", "id": "t"}], "schemaVersion": 1 }"#,
        )
        .unwrap();
        assert_eq!(package_id(b"png", &a), package_id(b"png", &b));
        assert_ne!(package_id(b"png", &a), package_id(b"other", &a));
        assert!(is_package_id(&package_id(b"png", &a)));
    }

    #[test]
    fn an_integer_and_a_float_of_one_value_are_not_the_same_manifest() {
        let integer: Value = serde_json::from_str(r#"{ "schemaVersion": 1 }"#).unwrap();
        let float: Value = serde_json::from_str(r#"{ "schemaVersion": 1.0 }"#).unwrap();
        assert_ne!(package_id(b"", &integer), package_id(b"", &float));
    }
}
