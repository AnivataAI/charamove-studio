use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, Default, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum JobAccess {
    #[default]
    Basic,
    Generate,
    History,
    Both,
    Sync,
}
impl JobAccess {
    pub fn scope(self, base: &str) -> String {
        format!(
            "{}{}",
            base,
            match self {
                Self::Basic => "",
                Self::Generate => " jobs:generate",
                Self::History => " jobs:history",
                Self::Both => " jobs:generate jobs:history",
                Self::Sync => " jobs:generate jobs:history characters:read",
            }
        )
    }
    pub fn generate(self) -> bool {
        matches!(self, Self::Generate | Self::Both | Self::Sync)
    }
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(tag = "action", rename_all = "snake_case", deny_unknown_fields)]
pub enum CharacterRequest {
    Workspaces,
    Library { after: Option<String> },
    Models,
    Upload {
        batch: String,
        offset: u32,
        chunk: String,
        last: bool,
    },
    Discard {
        batch: String,
    },
    Check {
        picture: String,
    },
    Create {
        picture: String,
        make: String,
        model: String,
        max_points: u32,
        rights_statement: String,
        key: String,
    },
    List {
        after: Option<String>,
    },
    Get {
        id: String,
    },
    Cancel {
        id: String,
    },
    Import {
        id: String,
    },
}
#[derive(Debug, Serialize, Deserialize)]
pub struct CharacterWorkspace {
    pub id: String,
    pub name: String,
    pub personal: bool,
}
#[derive(Debug, Serialize, Deserialize)]
pub struct LibraryCharacter {
    pub id: String,
    pub make: String,
    pub model: String,
    pub created_at: String,
}
#[derive(Debug, Serialize, Deserialize)]
pub struct CharacterModel {
    pub version: String,
    pub available: bool,
    pub makes: Vec<String>,
}
#[derive(Debug, Serialize, Deserialize)]
pub struct GenerationProgress {
    pub done: Option<u32>,
    pub total: Option<u32>,
}
#[derive(Debug, Serialize, Deserialize)]
pub struct CharacterJob {
    pub id: String,
    pub source: String,
    pub status: String,
    pub model: String,
    pub make: Option<String>,
    pub progress: Option<GenerationProgress>,
    pub stage: Option<String>,
    pub created_at: String,
    pub cancel_requested: bool,
    pub package_available: bool,
    pub refunded: bool,
    pub refunded_half: bool,
}
#[derive(Debug, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
pub enum CharacterResult {
    Workspaces { workspaces: Vec<CharacterWorkspace> },
    Library { characters: Vec<LibraryCharacter>, next: Option<String> },
    Models {
        default: String,
        models: Vec<CharacterModel>,
    },
    Received,
    Picture {
        picture: String,
    },
    Check {
        checked: bool,
        suitable: bool,
        problems: Vec<String>,
    },
    Job {
        job: CharacterJob,
    },
    List {
        jobs: Vec<CharacterJob>,
        next: Option<String>,
    },
    Imported,
    Problem {
        code: JobProblem,
    },
}
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum JobProblem {
    Offline,
    Expired,
    Forbidden,
    Invalid,
    NotFound,
    Conflict,
    Limit,
    Points,
    Busy,
    Package,
    Rejected,
}
