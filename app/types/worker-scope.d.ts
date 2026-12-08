// Functions of the JavaScript worker that TypeScript files use. All worker files share one scope after the
// build joins them. Delete a line when its function moves to TypeScript.
// tests/structure.test.mjs fails if a name here no longer exists in the worker.

/** One database row. Column types are not described yet, so reading a column gives `any`. */
type Row = Record<string, any>;
/** What a write returns: how many rows it changed. */
interface WriteResult { success: true; meta: { changes: number } }
/** A statement with its values bound; `sql` and `args` stay readable so statements can be replayed. */
interface BoundStatement {
  sql: string;
  args: unknown[];
  first<Result = Row>(): Promise<Result | null>;
  all<Result = Row>(): Promise<{ results: Result[] }>;
  run(): Promise<WriteResult>;
}
interface Statement { bind(...values: unknown[]): BoundStatement }
/** Inside a transaction: no `batch` and no nested `transaction`. */
interface Transaction {
  prepare(sql: string): Statement;
  exec(sql: string): Promise<void>;
}
interface Database extends Transaction {
  transaction<Result>(work: (tx: Transaction) => Promise<Result>): Promise<Result>;
  batch(statements: BoundStatement[]): Promise<[WriteResult, ...WriteResult[]]>;
  close(): Promise<void>;
}
/** A JSON request body that has passed the size and shape checks of `jsonBody`; its values are still untrusted. */
type JsonBody = Record<string, unknown>;
/** The signed-in member, as `currentUser` returns it. */
interface Actor {
  id: string; team_id: string; role: 'member' | 'lead' | 'admin'; display_name: string;
  team_name?: string; team_slug?: string; team_open?: number; can_propose?: number; subject?: string;
  noticeFailed?: boolean; notices?: Set<string>; swept?: number;
}


// Libraries the build imports for the whole worker (scripts/build.mjs).
declare const EncryptJWT: typeof import('jose').EncryptJWT;
declare const base64url: typeof import('jose').base64url;
declare const createRemoteJWKSet: typeof import('jose').createRemoteJWKSet;
declare const jwtDecrypt: typeof import('jose').jwtDecrypt;
declare const jwtVerify: typeof import('jose').jwtVerify;

/** Settings and services a request runs with. The server fills these from its environment; tests fill what they need. */
interface Env {
  DB: Database;
  requestId: string;
  logOutput?: (line: string) => void;
  ENTRA_TENANT_ID?: string; ENTRA_CLIENT_ID?: string; ENTRA_CLIENT_SECRET?: string;
  BAAI_PUBLIC_ORIGIN?: string; BAAI_SESSION_SECRET?: string; BAAI_AUTH_MODE?: string;
  ZG_HUB_API_KEY?: string; ZG_HUB_ORIGIN?: string; ZG_HUB_CM_ENABLED?: string;
  [setting: string]: unknown;
}
/** Who is calling, as `requestIdentity` works it out. */
interface Identity {
  mode: string; subject: string | null; signInPath: string;
  employee?: Employee | null; employmentDenied?: boolean;
}
/** A person from the employee directory. */
interface Employee {
  employeeId: string; name: string | null; employeeGroup: string | null; employeeGroupName: string | null; positionDescription: string | null;
}
interface SignInProvider { config: { origin: string }; begin(next: string | null): Promise<Response>; finish(request: Request): Promise<Response> }
declare const BUILD_ID: string;
declare const MIGRATIONS: string[];
declare function listTasks(db: Transaction, user: Actor): Promise<any[]>;
declare function tasksArePartial(db: Transaction, user: Actor): Promise<boolean>;
declare function listMonthTasks(db: Transaction, user: Actor, params: URLSearchParams, now: string): Promise<unknown>;
declare const MEDIA: Record<string, string>;
declare const HTML: string;
declare const JS: string;
declare const REACT_JS: string;
declare const CSS: string;
declare const DEMO_AAR: string;
declare function supportContact(env: Env): string | undefined;
declare function uploadsOn(env: Env): boolean;
declare const securityHeaders: Record<string, string>;
declare function shiftDeadlines(db: Database, user: Actor, now: string, body: JsonBody): Promise<unknown>;
declare function asset(body: string, type: string, url?: URL): Response;
