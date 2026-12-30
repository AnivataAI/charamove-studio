// Data visible to Studio. The account and its credentials stay in the native host.
export type CharacterRequest =
  | { action: "workspaces" }
  | { action: "library"; after?: string | null }
  | {
      action: "models";
    }
  | {
      action: "upload";
      batch: string;
      chunk: string;
      last: boolean;
      offset: number;
    }
  | {
      action: "discard";
      batch: string;
    }
  | {
      action: "check";
      picture: string;
    }
  | {
      action: "create";
      key: string;
      make: string;
      max_points: number;
      model: string;
      picture: string;
      rights_statement: string;
    }
  | {
      action: "list";
      after?: string | null;
    }
  | {
      action: "get";
      id: string;
    }
  | {
      action: "cancel";
      id: string;
    }
  | {
      action: "import";
      id: string;
    };
export type CharacterResult =
  | { kind: "workspaces"; workspaces: { id:string; name:string; personal:boolean }[] }
  | { kind: "library"; characters: { id:string; make:string; model:string; created_at:string }[]; next?:string|null }
  | {
      default: string;
      kind: "models";
      models: CharacterModel[];
    }
  | {
      kind: "received";
    }
  | {
      kind: "picture";
      picture: string;
    }
  | {
      checked: boolean;
      kind: "check";
      problems: string[];
      suitable: boolean;
    }
  | {
      job: CharacterJob;
      kind: "job";
    }
  | {
      jobs: CharacterJob[];
      kind: "list";
      next?: string | null;
    }
  | {
      kind: "imported";
    }
  | {
      code: JobProblem;
      kind: "problem";
    };
export interface CharacterModel {
  available: boolean;
  makes: string[];
  version: string;
}
export interface CharacterJob {
  cancel_requested: boolean;
  created_at: string;
  id: string;
  make?: string | null;
  model: string;
  package_available: boolean;
  progress?: GenerationProgress | null;
  refunded: boolean;
  refunded_half: boolean;
  source: string;
  stage?: string | null;
  status: string;
}
export interface GenerationProgress {
  done?: number | null;
  total?: number | null;
}
export type JobAccess = "basic" | "generate" | "history" | "both" | "sync";
export type JobProblem =
  | "offline"
  | "expired"
  | "forbidden"
  | "invalid"
  | "not_found"
  | "conflict"
  | "limit"
  | "points"
  | "busy"
  | "package"
  | "rejected";
