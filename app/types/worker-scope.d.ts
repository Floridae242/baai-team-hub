// Functions of the JavaScript worker that TypeScript files use. All worker files share one scope after the
// build joins them. Delete a line when its function moves to TypeScript.
// tests/structure.test.mjs fails if a name here no longer exists in the worker.

interface Statement {
  bind(...values: unknown[]): Statement;
  run(): Promise<unknown>;
}
interface Database {
  prepare(sql: string): Statement;
  transaction<Result>(work: (tx: Database) => Promise<Result>): Promise<Result>;
}
/** The signed-in member, as `currentUser` returns it. */
interface Actor { id: string; team_id: string; role: 'member' | 'lead' | 'admin'; display_name: string }

declare function first<Row>(db: Database, sql: string, ...args: unknown[]): Promise<Row | null>;
declare function all<Row>(db: Database, sql: string, ...args: unknown[]): Promise<Row[]>;
declare function isManager(user: Actor): boolean;
declare function requireActor(db: Database, user: Actor, role?: string): Promise<void>;
declare function forbidden(): never;
declare function notFound(): never;
declare function conflict(): never;
declare function fail(status: number, message: string): never;
declare function textField(value: unknown, label: string, max?: number): string;
declare function choice<Option extends string>(value: unknown, options: readonly Option[], label: string): Option;
declare function auditEvent(db: Database, user: Actor, now: string, action: string, targetId: string, details: object): Promise<void>;
declare function notifyDeadline(db: Database, user: Actor, now: string, siteId: string, periodId: string): Promise<void>;
