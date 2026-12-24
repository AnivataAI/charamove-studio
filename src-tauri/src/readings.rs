//! How Japanese is said, in kana: the dictionary is built into the studio, nothing is asked of anyone.

use std::sync::OnceLock;

use jpreprocess::{DefaultTokenizer, JPreprocess, SystemDictionaryConfig, kind::JPreprocessDictionaryKind};

/// Written after a vowel that is only breathed (まぶしくて): sung, and for the lips, it is one like any other.
const BREATHED: &str = "’";

/// Loaded once, the first time it is needed.
static READER: OnceLock<Result<JPreprocess<DefaultTokenizer>, String>> = OnceLock::new();

/// Each of `lines` in katakana, as it is said (は as ワ where it is); what is not read, a mark, stays as it is.
pub fn readings(lines: &[String]) -> Result<Vec<String>, String> {
    let reader = READER.get_or_init(|| {
        let dictionary = SystemDictionaryConfig::Bundled(JPreprocessDictionaryKind::NaistJdic).load().map_err(|error| error.to_string())?;
        Ok(JPreprocess::with_dictionaries(dictionary, None))
    });
    let reader = reader.as_ref().map_err(Clone::clone)?;
    lines
        .iter()
        .map(|line| {
            let mut said = reader.text_to_njd(line).map_err(|error| error.to_string())?;
            said.preprocess();
            Ok(said.nodes.iter().map(|node| if node.get_pron().is_empty() { node.get_string().to_owned() } else { node.get_pron().to_pure_string().replace(BREATHED, "") }).collect())
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn kanji_are_read_as_they_are_said() {
        let said = readings(&["今日の空が眩しくて".into(), "僕らは、海へ行く".into(), "".into()]).unwrap();
        assert_eq!(said, ["キョーノソラガマブシクテ", "ボクラワ、ウミエイク", ""]);
    }
}
