/**
 * RustyDB in-browser simulator.
 *
 * A pure, dependency-free TypeScript model of RustyDB's two interactive REPL
 * modes (Key-Value `kv>` and SQL `sql>`). It has no DOM or React dependency
 * so it can be unit tested directly.
 *
 * Simulated latencies are deterministic and calibrated against the published
 * RustyDB benchmark medians (e.g. 51.6 ns KV GET, 288.3 ns KV SET,
 * 0.288 ms CREATE TABLE). They are illustrative labels, not measurements of
 * your browser.
 */

/* ------------------------------------------------------------------------ */
/* Public types                                                             */
/* ------------------------------------------------------------------------ */

export type SimulatorMode = 'sql' | 'kv';

export type SqlValue = string | number | boolean | null;

export type SqlRow = Record<string, SqlValue>;

export type SqlColumnType = 'INTEGER' | 'FLOAT' | 'TEXT' | 'BOOLEAN';

export interface SqlColumn {
  name: string;
  type: SqlColumnType;
  /** Type as written by the user, e.g. `VARCHAR(64)`. */
  rawType: string;
  primaryKey: boolean;
  notNull: boolean;
  unique: boolean;
  autoIncrement: boolean;
  defaultValue: SqlValue;
}

export interface SqlTable {
  name: string;
  columns: SqlColumn[];
  rows: SqlRow[];
}

export interface SqlIndex {
  name: string;
  table: string;
  columns: string[];
  unique: boolean;
  /** `true` for the implicit PRIMARY KEY index. */
  primary: boolean;
}

export interface SqlCatalog {
  tables: Record<string, SqlTable>;
  indexes: SqlIndex[];
}

export type CommandStatus = 'ok' | 'error' | 'info';

export type CommandKind =
  | 'rows'
  | 'mutation'
  | 'ddl'
  | 'txn'
  | 'plan'
  | 'meta'
  | 'kv'
  | 'help'
  | 'empty'
  | 'error';

export interface CommandResult {
  mode: SimulatorMode;
  command: string;
  /** Authentic CLI text output (may contain ASCII box tables). */
  output: string;
  status: CommandStatus;
  kind: CommandKind;
  /** Human-readable simulated latency, e.g. `52 ns` or `0.184 ms`. */
  latency: string | null;
  latencyNs: number | null;
  /** Rows returned (SELECT) or affected (INSERT / UPDATE / DELETE). */
  rowCount?: number;
}

export interface TableSummary {
  name: string;
  columns: SqlColumn[];
  rowCount: number;
}

export interface KvEntry {
  key: string;
  value: string;
}

export interface SimulatorState {
  inTransaction: boolean;
  /** Mutating statements staged in the open transaction. */
  pendingStatements: number;
  tables: TableSummary[];
  /** All indexes, including implicit PRIMARY indexes. */
  indexes: SqlIndex[];
  kvKeyCount: number;
  kvEntries: KvEntry[];
  planCacheSize: number;
  planCacheCapacity: number;
  stats: {
    kvReads: number;
    kvWrites: number;
    sqlStatements: number;
  };
}

/* ------------------------------------------------------------------------ */
/* Errors & small helpers                                                   */
/* ------------------------------------------------------------------------ */

export class SqlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SqlError';
  }
}

const PLAN_CACHE_CAPACITY = 256;

const lower = (s: string): string => s.toLowerCase();

function cloneRow(row: SqlRow): SqlRow {
  return { ...row };
}

function cloneTable(table: SqlTable): SqlTable {
  return {
    name: table.name,
    columns: table.columns.map((c) => ({ ...c })),
    rows: table.rows.map(cloneRow),
  };
}

function cloneCatalog(catalog: SqlCatalog): SqlCatalog {
  const tables: Record<string, SqlTable> = {};
  for (const [key, table] of Object.entries(catalog.tables)) {
    tables[key] = cloneTable(table);
  }
  return {
    tables,
    indexes: catalog.indexes.map((i) => ({ ...i, columns: [...i.columns] })),
  };
}

/** Format a value the way the RustyDB REPL prints it. */
export function formatValue(value: SqlValue): string {
  if (value === null) return 'NULL';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return String(value);
    if (Number.isInteger(value)) return String(value);
    return String(Number(value.toFixed(4)));
  }
  return value;
}

/** Render an ASCII box table (`+----+-------+`) like the RustyDB REPL. */
export function renderTable(headers: string[], rows: string[][]): string {
  const widths = headers.map((h, i) =>
    Math.max(h.length, ...rows.map((r) => (r[i] ?? '').length)),
  );
  const sep = '+' + widths.map((w) => '-'.repeat(w + 2)).join('+') + '+';
  const line = (cells: string[]): string =>
    '|' + cells.map((c, i) => ' ' + (c ?? '').padEnd(widths[i]) + ' ').join('|') + '|';
  const out = [sep, line(headers), sep];
  for (const r of rows) out.push(line(r));
  out.push(sep);
  return out.join('\n');
}

function rowsFooter(n: number): string {
  if (n === 0) return 'Empty set';
  return `${n} row${n === 1 ? '' : 's'} in set`;
}

/** Format a simulated latency in nanoseconds. */
export function formatLatency(ns: number): string {
  if (ns < 1_000) return `${Math.round(ns)} ns`;
  if (ns < 100_000) return `${(ns / 1_000).toFixed(1)} µs`;
  return `${(ns / 1_000_000).toFixed(3)} ms`;
}

/**
 * Split SQL text into individual statements on `;`, ignoring semicolons
 * inside string literals and backtick identifiers.
 */
export function splitStatements(input: string): string[] {
  const out: string[] = [];
  let current = '';
  let quote: string | null = null;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quote) {
      current += ch;
      if (ch === quote) {
        if (input[i + 1] === quote) {
          current += input[++i];
        } else {
          quote = null;
        }
      }
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === ';') {
      if (current.trim()) out.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  if (current.trim()) out.push(current.trim());
  return out;
}

/* ------------------------------------------------------------------------ */
/* SQL tokenizer                                                            */
/* ------------------------------------------------------------------------ */

type TokenType = 'word' | 'qident' | 'number' | 'string' | 'symbol';

interface Token {
  type: TokenType;
  value: string;
}

const SYMBOLS = ['!=', '<>', '>=', '<=', '(', ')', ',', '*', '.', ';', '=', '>', '<', '+', '-', '/', '%'];

function tokenize(sql: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < sql.length) {
    const ch = sql[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    // Line comments
    if (ch === '-' && sql[i + 1] === '-') {
      while (i < sql.length && sql[i] !== '\n') i++;
      continue;
    }
    if (ch === "'" || ch === '"') {
      const quote = ch;
      let value = '';
      i++;
      let closed = false;
      while (i < sql.length) {
        if (sql[i] === quote) {
          if (sql[i + 1] === quote) {
            value += quote;
            i += 2;
            continue;
          }
          closed = true;
          i++;
          break;
        }
        if (sql[i] === '\\' && i + 1 < sql.length) {
          value += sql[i + 1];
          i += 2;
          continue;
        }
        value += sql[i++];
      }
      if (!closed) throw new SqlError('Syntax error: unterminated string literal');
      tokens.push({ type: 'string', value });
      continue;
    }
    if (ch === '`') {
      const end = sql.indexOf('`', i + 1);
      if (end === -1) throw new SqlError('Syntax error: unterminated quoted identifier');
      tokens.push({ type: 'qident', value: sql.slice(i + 1, end) });
      i = end + 1;
      continue;
    }
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(sql[i + 1] ?? ''))) {
      let j = i;
      while (j < sql.length && /[0-9.]/.test(sql[j])) j++;
      tokens.push({ type: 'number', value: sql.slice(i, j) });
      i = j;
      continue;
    }
    if (/[A-Za-z_@]/.test(ch)) {
      let j = i;
      while (j < sql.length && /[A-Za-z0-9_$@]/.test(sql[j])) j++;
      tokens.push({ type: 'word', value: sql.slice(i, j) });
      i = j;
      continue;
    }
    const sym = SYMBOLS.find((s) => sql.startsWith(s, i));
    if (sym) {
      tokens.push({ type: 'symbol', value: sym });
      i += sym.length;
      continue;
    }
    throw new SqlError(`Syntax error: unexpected character '${ch}'`);
  }
  return tokens;
}

/* ------------------------------------------------------------------------ */
/* SQL AST                                                                  */
/* ------------------------------------------------------------------------ */

type CompareOp = '=' | '!=' | '<' | '<=' | '>' | '>=';
type ArithOp = '+' | '-' | '*' | '/' | '%';
type AggregateFn = 'COUNT' | 'SUM' | 'AVG' | 'MIN' | 'MAX';

type Expr =
  | { kind: 'literal'; value: SqlValue }
  | { kind: 'column'; table: string | null; name: string }
  | { kind: 'arith'; op: ArithOp; left: Expr; right: Expr }
  | { kind: 'neg'; expr: Expr }
  | { kind: 'compare'; op: CompareOp; left: Expr; right: Expr }
  | { kind: 'like'; expr: Expr; pattern: Expr; negated: boolean }
  | { kind: 'isNull'; expr: Expr; negated: boolean }
  | { kind: 'in'; expr: Expr; list: Expr[]; negated: boolean }
  | { kind: 'between'; expr: Expr; low: Expr; high: Expr; negated: boolean }
  | { kind: 'and'; left: Expr; right: Expr }
  | { kind: 'or'; left: Expr; right: Expr }
  | { kind: 'not'; expr: Expr }
  | { kind: 'aggregate'; fn: AggregateFn; arg: Expr | null; distinct: boolean };

type SelectItem =
  | { kind: 'star'; table: string | null }
  | { kind: 'expr'; expr: Expr; alias: string | null };

interface TableRef {
  table: string;
  alias: string;
}

interface JoinClause {
  type: 'INNER' | 'LEFT';
  ref: TableRef;
  on: Expr;
}

interface OrderItem {
  expr: Expr;
  desc: boolean;
}

interface SelectStmt {
  type: 'select';
  distinct: boolean;
  items: SelectItem[];
  from: TableRef | null;
  joins: JoinClause[];
  where: Expr | null;
  groupBy: Expr[];
  having: Expr | null;
  orderBy: OrderItem[];
  limit: number | null;
  offset: number;
}

interface ColumnDefAst {
  name: string;
  rawType: string;
  type: SqlColumnType;
  primaryKey: boolean;
  notNull: boolean;
  unique: boolean;
  autoIncrement: boolean;
  defaultValue: SqlValue;
}

type Statement =
  | { type: 'help' }
  | { type: 'showTables' }
  | { type: 'showIndexes'; table: string | null }
  | { type: 'describe'; table: string }
  | { type: 'createTable'; name: string; ifNotExists: boolean; columns: ColumnDefAst[] }
  | { type: 'createIndex'; name: string; table: string; columns: string[]; unique: boolean; ifNotExists: boolean }
  | { type: 'dropTable'; name: string; ifExists: boolean }
  | { type: 'dropIndex'; name: string }
  | { type: 'insert'; table: string; columns: string[] | null; rows: Expr[][] }
  | SelectStmt
  | { type: 'update'; table: string; assignments: Array<{ column: string; expr: Expr }>; where: Expr | null }
  | { type: 'delete'; table: string; where: Expr | null }
  | { type: 'explain'; select: SelectStmt; sql: string }
  | { type: 'begin' }
  | { type: 'commit' }
  | { type: 'rollback' };

/* ------------------------------------------------------------------------ */
/* SQL parser                                                               */
/* ------------------------------------------------------------------------ */

const RESERVED = new Set([
  'SELECT', 'FROM', 'WHERE', 'JOIN', 'INNER', 'LEFT', 'RIGHT', 'OUTER', 'CROSS', 'ON',
  'GROUP', 'ORDER', 'BY', 'LIMIT', 'OFFSET', 'HAVING', 'AS', 'AND', 'OR', 'NOT', 'UNION',
  'SET', 'VALUES', 'INTO', 'ASC', 'DESC', 'LIKE', 'IN', 'IS', 'NULL', 'BETWEEN', 'DISTINCT',
]);

const AGGREGATES = new Set<AggregateFn>(['COUNT', 'SUM', 'AVG', 'MIN', 'MAX']);

class Parser {
  private pos = 0;

  constructor(private readonly tokens: Token[]) {}

  private peek(offset = 0): Token | undefined {
    return this.tokens[this.pos + offset];
  }

  private next(): Token {
    const t = this.tokens[this.pos];
    if (!t) throw new SqlError('Syntax error: unexpected end of statement');
    this.pos++;
    return t;
  }

  private isKw(kw: string, offset = 0): boolean {
    const t = this.peek(offset);
    return !!t && t.type === 'word' && t.value.toUpperCase() === kw;
  }

  private acceptKw(...kws: string[]): boolean {
    for (let i = 0; i < kws.length; i++) {
      if (!this.isKw(kws[i], i)) return false;
    }
    this.pos += kws.length;
    return true;
  }

  private expectKw(kw: string): void {
    if (!this.acceptKw(kw)) {
      const t = this.peek();
      throw new SqlError(
        `Syntax error: expected ${kw}${t ? ` near '${t.value}'` : ' but statement ended'}`,
      );
    }
  }

  private isSym(sym: string): boolean {
    const t = this.peek();
    return !!t && t.type === 'symbol' && t.value === sym;
  }

  private acceptSym(sym: string): boolean {
    if (this.isSym(sym)) {
      this.pos++;
      return true;
    }
    return false;
  }

  private expectSym(sym: string): void {
    if (!this.acceptSym(sym)) {
      const t = this.peek();
      throw new SqlError(
        `Syntax error: expected '${sym}'${t ? ` near '${t.value}'` : ' but statement ended'}`,
      );
    }
  }

  private identifier(what = 'identifier'): string {
    const t = this.peek();
    if (!t || (t.type !== 'word' && t.type !== 'qident')) {
      throw new SqlError(`Syntax error: expected ${what}${t ? ` near '${t.value}'` : ''}`);
    }
    this.pos++;
    return t.value;
  }

  private done(): boolean {
    while (this.acceptSym(';')) {
      /* trailing semicolons */
    }
    return this.pos >= this.tokens.length;
  }

  private expectEnd(): void {
    if (!this.done()) {
      throw new SqlError(`Syntax error near '${this.peek()?.value ?? ''}'`);
    }
  }

  parseStatement(sql: string): Statement {
    let stmt: Statement;
    if (this.acceptKw('HELP') || this.isSym('?')) {
      stmt = { type: 'help' };
    } else if (this.acceptKw('SHOW', 'TABLES')) {
      stmt = { type: 'showTables' };
    } else if (this.acceptKw('SHOW', 'INDEXES') || this.acceptKw('SHOW', 'INDEX') || this.acceptKw('SHOW', 'KEYS')) {
      let table: string | null = null;
      if (this.acceptKw('FROM') || this.acceptKw('IN') || this.acceptKw('ON')) table = this.identifier('table name');
      stmt = { type: 'showIndexes', table };
    } else if (this.acceptKw('DESCRIBE') || this.acceptKw('DESC') || this.acceptKw('EXPLAIN', 'TABLE')) {
      stmt = { type: 'describe', table: this.identifier('table name') };
    } else if (this.isKw('CREATE')) {
      stmt = this.parseCreate();
    } else if (this.acceptKw('DROP', 'TABLE')) {
      const ifExists = this.acceptKw('IF', 'EXISTS');
      stmt = { type: 'dropTable', name: this.identifier('table name'), ifExists };
    } else if (this.acceptKw('DROP', 'INDEX')) {
      const name = this.identifier('index name');
      if (this.acceptKw('ON')) this.identifier('table name');
      stmt = { type: 'dropIndex', name };
    } else if (this.isKw('INSERT')) {
      stmt = this.parseInsert();
    } else if (this.isKw('SELECT')) {
      stmt = this.parseSelect();
    } else if (this.isKw('UPDATE')) {
      stmt = this.parseUpdate();
    } else if (this.isKw('DELETE')) {
      stmt = this.parseDelete();
    } else if (this.acceptKw('EXPLAIN')) {
      this.acceptKw('ANALYZE');
      if (!this.isKw('SELECT')) throw new SqlError('EXPLAIN currently supports SELECT statements');
      const select = this.parseSelect();
      const inner = sql.replace(/^\s*explain\s+(analyze\s+)?/i, '');
      return { type: 'explain', select, sql: inner };
    } else if (this.acceptKw('BEGIN') || this.acceptKw('START', 'TRANSACTION')) {
      this.acceptKw('TRANSACTION') || this.acceptKw('WORK');
      stmt = { type: 'begin' };
    } else if (this.acceptKw('COMMIT')) {
      this.acceptKw('WORK');
      stmt = { type: 'commit' };
    } else if (this.acceptKw('ROLLBACK')) {
      this.acceptKw('WORK');
      stmt = { type: 'rollback' };
    } else {
      const t = this.peek();
      throw new SqlError(`Syntax error: unsupported statement near '${t?.value ?? ''}'. Type HELP for commands.`);
    }
    if (stmt.type !== 'select') this.expectEnd();
    return stmt;
  }

  /* ---------------- CREATE ---------------- */

  private parseCreate(): Statement {
    this.expectKw('CREATE');
    if (this.acceptKw('TABLE')) return this.parseCreateTable();
    const unique = this.acceptKw('UNIQUE');
    if (this.acceptKw('INDEX')) {
      const ifNotExists = this.acceptKw('IF', 'NOT', 'EXISTS');
      const name = this.identifier('index name');
      this.expectKw('ON');
      const table = this.identifier('table name');
      this.expectSym('(');
      const columns: string[] = [];
      do {
        columns.push(this.identifier('column name'));
        this.acceptKw('ASC') || this.acceptKw('DESC');
      } while (this.acceptSym(','));
      this.expectSym(')');
      return { type: 'createIndex', name, table, columns, unique, ifNotExists };
    }
    throw new SqlError('Syntax error: expected TABLE or INDEX after CREATE');
  }

  private skipBalanced(): void {
    // Skip tokens until a top-level ',' or ')' (exclusive).
    let depth = 0;
    while (this.peek()) {
      if (this.isSym('(')) depth++;
      else if (this.isSym(')')) {
        if (depth === 0) return;
        depth--;
      } else if (this.isSym(',') && depth === 0) return;
      this.pos++;
    }
  }

  private parseCreateTable(): Statement {
    const ifNotExists = this.acceptKw('IF', 'NOT', 'EXISTS');
    const name = this.identifier('table name');
    this.expectSym('(');
    const columns: ColumnDefAst[] = [];
    const tablePk: string[] = [];
    const tableUnique: string[] = [];
    do {
      if (this.acceptKw('PRIMARY', 'KEY')) {
        this.expectSym('(');
        do tablePk.push(this.identifier('column name'));
        while (this.acceptSym(','));
        this.expectSym(')');
        continue;
      }
      if (this.isKw('UNIQUE') && this.peek(1)?.value === '(') {
        this.pos++;
        this.expectSym('(');
        const cols: string[] = [];
        do cols.push(this.identifier('column name'));
        while (this.acceptSym(','));
        this.expectSym(')');
        if (cols.length === 1) tableUnique.push(cols[0]);
        continue;
      }
      if (this.isKw('CONSTRAINT') || this.isKw('FOREIGN') || this.isKw('CHECK') || this.isKw('KEY') || this.isKw('INDEX')) {
        this.skipBalanced();
        continue;
      }
      columns.push(this.parseColumnDef());
    } while (this.acceptSym(','));
    this.expectSym(')');
    for (const pk of tablePk) {
      const col = columns.find((c) => lower(c.name) === lower(pk));
      if (!col) throw new SqlError(`Key column '${pk}' doesn't exist in table`);
      col.primaryKey = true;
      col.notNull = true;
    }
    for (const u of tableUnique) {
      const col = columns.find((c) => lower(c.name) === lower(u));
      if (col) col.unique = true;
    }
    return { type: 'createTable', name, ifNotExists, columns };
  }

  private parseColumnDef(): ColumnDefAst {
    const name = this.identifier('column name');
    const typeWord = this.identifier('column type').toUpperCase();
    let rawType = typeWord;
    if (this.acceptSym('(')) {
      const parts: string[] = [];
      while (!this.isSym(')')) parts.push(this.next().value);
      this.expectSym(')');
      rawType += `(${parts.join('')})`;
    }
    if (this.isKw('UNSIGNED')) {
      this.pos++;
      rawType += ' UNSIGNED';
    }
    const type = mapColumnType(typeWord);
    const col: ColumnDefAst = {
      name,
      rawType,
      type,
      primaryKey: false,
      notNull: false,
      unique: false,
      autoIncrement: false,
      defaultValue: null,
    };
    for (;;) {
      if (this.acceptKw('PRIMARY', 'KEY')) {
        col.primaryKey = true;
        col.notNull = true;
      } else if (this.acceptKw('NOT', 'NULL')) col.notNull = true;
      else if (this.acceptKw('NULL')) col.notNull = false;
      else if (this.acceptKw('UNIQUE')) {
        this.acceptKw('KEY');
        col.unique = true;
      } else if (this.acceptKw('AUTO_INCREMENT') || this.acceptKw('AUTOINCREMENT')) col.autoIncrement = true;
      else if (this.acceptKw('DEFAULT')) {
        const expr = this.parsePrimary();
        col.defaultValue = evaluateConstant(expr);
      } else if (this.isKw('CHECK') || this.isKw('REFERENCES') || this.isKw('COMMENT')) {
        this.pos++;
        this.skipBalanced();
      } else break;
    }
    return col;
  }

  /* ---------------- INSERT / UPDATE / DELETE ---------------- */

  private parseInsert(): Statement {
    this.expectKw('INSERT');
    this.expectKw('INTO');
    const table = this.identifier('table name');
    let columns: string[] | null = null;
    if (this.acceptSym('(')) {
      columns = [];
      do columns.push(this.identifier('column name'));
      while (this.acceptSym(','));
      this.expectSym(')');
    }
    if (!this.acceptKw('VALUES')) this.expectKw('VALUE');
    const rows: Expr[][] = [];
    do {
      this.expectSym('(');
      const row: Expr[] = [];
      if (!this.isSym(')')) {
        do row.push(this.parseExpr());
        while (this.acceptSym(','));
      }
      this.expectSym(')');
      rows.push(row);
    } while (this.acceptSym(','));
    return { type: 'insert', table, columns, rows };
  }

  private parseUpdate(): Statement {
    this.expectKw('UPDATE');
    const table = this.identifier('table name');
    this.expectKw('SET');
    const assignments: Array<{ column: string; expr: Expr }> = [];
    do {
      let column = this.identifier('column name');
      if (this.acceptSym('.')) column = this.identifier('column name');
      this.expectSym('=');
      assignments.push({ column, expr: this.parseExpr() });
    } while (this.acceptSym(','));
    const where = this.acceptKw('WHERE') ? this.parseExpr() : null;
    return { type: 'update', table, assignments, where };
  }

  private parseDelete(): Statement {
    this.expectKw('DELETE');
    this.expectKw('FROM');
    const table = this.identifier('table name');
    const where = this.acceptKw('WHERE') ? this.parseExpr() : null;
    return { type: 'delete', table, where };
  }

  /* ---------------- SELECT ---------------- */

  parseSelect(): SelectStmt {
    this.expectKw('SELECT');
    const distinct = this.acceptKw('DISTINCT');
    if (!distinct) this.acceptKw('ALL');
    const items: SelectItem[] = [];
    do {
      if (this.acceptSym('*')) {
        items.push({ kind: 'star', table: null });
        continue;
      }
      const t0 = this.peek();
      if (
        t0 && (t0.type === 'word' || t0.type === 'qident') &&
        this.peek(1)?.value === '.' && this.peek(2)?.value === '*'
      ) {
        this.pos += 3;
        items.push({ kind: 'star', table: t0.value });
        continue;
      }
      const expr = this.parseExpr();
      let alias: string | null = null;
      if (this.acceptKw('AS')) {
        const t = this.next();
        alias = t.value;
      } else {
        const t = this.peek();
        if (t && ((t.type === 'word' && !RESERVED.has(t.value.toUpperCase())) || t.type === 'qident' || t.type === 'string')) {
          alias = t.value;
          this.pos++;
        }
      }
      items.push({ kind: 'expr', expr, alias });
    } while (this.acceptSym(','));

    let from: TableRef | null = null;
    const joins: JoinClause[] = [];
    if (this.acceptKw('FROM')) {
      from = this.parseTableRef();
      for (;;) {
        let type: JoinClause['type'] | null = null;
        if (this.acceptKw('JOIN') || this.acceptKw('INNER', 'JOIN')) type = 'INNER';
        else if (this.acceptKw('LEFT', 'OUTER', 'JOIN') || this.acceptKw('LEFT', 'JOIN')) type = 'LEFT';
        else if (this.isKw('RIGHT') || this.isKw('CROSS') || this.isKw('FULL')) {
          throw new SqlError('This browser simulation supports INNER and LEFT JOIN');
        }
        if (!type) break;
        const ref = this.parseTableRef();
        this.expectKw('ON');
        joins.push({ type, ref, on: this.parseExpr() });
      }
    }
    const where = this.acceptKw('WHERE') ? this.parseExpr() : null;
    const groupBy: Expr[] = [];
    if (this.acceptKw('GROUP', 'BY')) {
      do groupBy.push(this.parseExpr());
      while (this.acceptSym(','));
    }
    const having = this.acceptKw('HAVING') ? this.parseExpr() : null;
    const orderBy: OrderItem[] = [];
    if (this.acceptKw('ORDER', 'BY')) {
      do {
        const expr = this.parseExpr();
        let desc = false;
        if (this.acceptKw('DESC')) desc = true;
        else this.acceptKw('ASC');
        orderBy.push({ expr, desc });
      } while (this.acceptSym(','));
    }
    let limit: number | null = null;
    let offset = 0;
    if (this.acceptKw('LIMIT')) {
      const first = this.parseIntToken('LIMIT');
      if (this.acceptSym(',')) {
        offset = first;
        limit = this.parseIntToken('LIMIT');
      } else {
        limit = first;
      }
      if (this.acceptKw('OFFSET')) offset = this.parseIntToken('OFFSET');
    }
    this.expectEnd();
    return { type: 'select', distinct, items, from, joins, where, groupBy, having, orderBy, limit, offset };
  }

  private parseIntToken(clause: string): number {
    const t = this.next();
    const n = Number(t.value);
    if (t.type !== 'number' || !Number.isInteger(n) || n < 0) {
      throw new SqlError(`Syntax error: ${clause} expects a non-negative integer`);
    }
    return n;
  }

  private parseTableRef(): TableRef {
    const table = this.identifier('table name');
    let alias = table;
    if (this.acceptKw('AS')) alias = this.identifier('alias');
    else {
      const t = this.peek();
      if (t && ((t.type === 'word' && !RESERVED.has(t.value.toUpperCase())) || t.type === 'qident')) {
        alias = t.value;
        this.pos++;
      }
    }
    return { table, alias };
  }

  /* ---------------- Expressions ---------------- */

  parseExpr(): Expr {
    return this.parseOr();
  }

  private parseOr(): Expr {
    let left = this.parseAnd();
    while (this.acceptKw('OR') || this.acceptSym('||')) {
      left = { kind: 'or', left, right: this.parseAnd() };
    }
    return left;
  }

  private parseAnd(): Expr {
    let left = this.parseNot();
    while (this.acceptKw('AND')) {
      left = { kind: 'and', left, right: this.parseNot() };
    }
    return left;
  }

  private parseNot(): Expr {
    if (this.acceptKw('NOT')) return { kind: 'not', expr: this.parseNot() };
    return this.parseComparison();
  }

  private parseComparison(): Expr {
    const left = this.parseAdditive();
    const t = this.peek();
    if (t && t.type === 'symbol' && ['=', '!=', '<>', '<', '<=', '>', '>='].includes(t.value)) {
      this.pos++;
      const op = (t.value === '<>' ? '!=' : t.value) as CompareOp;
      return { kind: 'compare', op, left, right: this.parseAdditive() };
    }
    if (this.acceptKw('IS')) {
      const negated = this.acceptKw('NOT');
      this.expectKw('NULL');
      return { kind: 'isNull', expr: left, negated };
    }
    const negated = this.acceptKw('NOT');
    if (this.acceptKw('LIKE')) return { kind: 'like', expr: left, pattern: this.parseAdditive(), negated };
    if (this.acceptKw('IN')) {
      this.expectSym('(');
      const list: Expr[] = [];
      do list.push(this.parseExpr());
      while (this.acceptSym(','));
      this.expectSym(')');
      return { kind: 'in', expr: left, list, negated };
    }
    if (this.acceptKw('BETWEEN')) {
      const low = this.parseAdditive();
      this.expectKw('AND');
      const high = this.parseAdditive();
      return { kind: 'between', expr: left, low, high, negated };
    }
    if (negated) throw new SqlError('Syntax error: expected LIKE, IN or BETWEEN after NOT');
    return left;
  }

  private parseAdditive(): Expr {
    let left = this.parseMultiplicative();
    for (;;) {
      if (this.acceptSym('+')) left = { kind: 'arith', op: '+', left, right: this.parseMultiplicative() };
      else if (this.acceptSym('-')) left = { kind: 'arith', op: '-', left, right: this.parseMultiplicative() };
      else return left;
    }
  }

  private parseMultiplicative(): Expr {
    let left = this.parseUnary();
    for (;;) {
      if (this.acceptSym('*')) left = { kind: 'arith', op: '*', left, right: this.parseUnary() };
      else if (this.acceptSym('/')) left = { kind: 'arith', op: '/', left, right: this.parseUnary() };
      else if (this.acceptSym('%')) left = { kind: 'arith', op: '%', left, right: this.parseUnary() };
      else return left;
    }
  }

  private parseUnary(): Expr {
    if (this.acceptSym('-')) return { kind: 'neg', expr: this.parseUnary() };
    if (this.acceptSym('+')) return this.parseUnary();
    return this.parsePrimary();
  }

  private parsePrimary(): Expr {
    const t = this.next();
    if (t.type === 'number') return { kind: 'literal', value: Number(t.value) };
    if (t.type === 'string') return { kind: 'literal', value: t.value };
    if (t.type === 'symbol') {
      if (t.value === '(') {
        const e = this.parseExpr();
        this.expectSym(')');
        return e;
      }
      throw new SqlError(`Syntax error near '${t.value}'`);
    }
    const upper = t.value.toUpperCase();
    if (t.type === 'word') {
      if (upper === 'NULL') return { kind: 'literal', value: null };
      if (upper === 'TRUE') return { kind: 'literal', value: true };
      if (upper === 'FALSE') return { kind: 'literal', value: false };
      if (AGGREGATES.has(upper as AggregateFn) && this.isSym('(')) {
        this.pos++;
        const distinct = this.acceptKw('DISTINCT');
        let arg: Expr | null = null;
        if (this.acceptSym('*')) {
          if (upper !== 'COUNT') throw new SqlError(`Syntax error: ${upper}(*) is not valid`);
        } else {
          arg = this.parseExpr();
        }
        this.expectSym(')');
        return { kind: 'aggregate', fn: upper as AggregateFn, arg, distinct };
      }
      if (this.isSym('(')) throw new SqlError(`FUNCTION ${t.value} does not exist in this simulation`);
      if (RESERVED.has(upper) && upper !== 'KEY') throw new SqlError(`Syntax error near '${t.value}'`);
    }
    if (this.acceptSym('.')) {
      const name = this.identifier('column name');
      return { kind: 'column', table: t.value, name };
    }
    return { kind: 'column', table: null, name: t.value };
  }
}

function mapColumnType(word: string): SqlColumnType {
  switch (word) {
    case 'INT':
    case 'INTEGER':
    case 'BIGINT':
    case 'SMALLINT':
    case 'TINYINT':
    case 'MEDIUMINT':
    case 'SERIAL':
      return 'INTEGER';
    case 'FLOAT':
    case 'DOUBLE':
    case 'REAL':
    case 'DECIMAL':
    case 'NUMERIC':
      return 'FLOAT';
    case 'TEXT':
    case 'VARCHAR':
    case 'CHAR':
    case 'STRING':
    case 'LONGTEXT':
    case 'MEDIUMTEXT':
    case 'DATE':
    case 'DATETIME':
    case 'TIMESTAMP':
      return 'TEXT';
    case 'BOOL':
    case 'BOOLEAN':
      return 'BOOLEAN';
    default:
      throw new SqlError(`Unsupported column type '${word}'`);
  }
}

function exprToString(e: Expr): string {
  switch (e.kind) {
    case 'literal':
      return typeof e.value === 'string' ? `'${e.value}'` : formatValue(e.value);
    case 'column':
      return e.table ? `${e.table}.${e.name}` : e.name;
    case 'arith':
      return `${exprToString(e.left)} ${e.op} ${exprToString(e.right)}`;
    case 'neg':
      return `-${exprToString(e.expr)}`;
    case 'compare':
      return `${exprToString(e.left)} ${e.op} ${exprToString(e.right)}`;
    case 'like':
      return `${exprToString(e.expr)}${e.negated ? ' NOT' : ''} LIKE ${exprToString(e.pattern)}`;
    case 'isNull':
      return `${exprToString(e.expr)} IS ${e.negated ? 'NOT ' : ''}NULL`;
    case 'in':
      return `${exprToString(e.expr)}${e.negated ? ' NOT' : ''} IN (${e.list.map(exprToString).join(', ')})`;
    case 'between':
      return `${exprToString(e.expr)}${e.negated ? ' NOT' : ''} BETWEEN ${exprToString(e.low)} AND ${exprToString(e.high)}`;
    case 'and':
      return `${exprToString(e.left)} AND ${exprToString(e.right)}`;
    case 'or':
      return `(${exprToString(e.left)} OR ${exprToString(e.right)})`;
    case 'not':
      return `NOT ${exprToString(e.expr)}`;
    case 'aggregate':
      return `${e.fn}(${e.distinct ? 'DISTINCT ' : ''}${e.arg ? exprToString(e.arg) : '*'})`;
  }
}

function containsAggregate(e: Expr | null): boolean {
  if (!e) return false;
  switch (e.kind) {
    case 'aggregate':
      return true;
    case 'literal':
    case 'column':
      return false;
    case 'neg':
    case 'not':
    case 'isNull':
      return containsAggregate(e.expr);
    case 'like':
      return containsAggregate(e.expr) || containsAggregate(e.pattern);
    case 'in':
      return containsAggregate(e.expr) || e.list.some(containsAggregate);
    case 'between':
      return containsAggregate(e.expr) || containsAggregate(e.low) || containsAggregate(e.high);
    case 'arith':
    case 'compare':
    case 'and':
    case 'or':
      return containsAggregate(e.left) || containsAggregate(e.right);
  }
}

function collectColumns(e: Expr | null, out: Array<{ table: string | null; name: string }> = []): Array<{ table: string | null; name: string }> {
  if (!e) return out;
  switch (e.kind) {
    case 'column':
      out.push({ table: e.table, name: e.name });
      break;
    case 'literal':
      break;
    case 'aggregate':
      collectColumns(e.arg, out);
      break;
    case 'neg':
    case 'not':
    case 'isNull':
      collectColumns(e.expr, out);
      break;
    case 'like':
      collectColumns(e.expr, out);
      collectColumns(e.pattern, out);
      break;
    case 'in':
      collectColumns(e.expr, out);
      e.list.forEach((x) => collectColumns(x, out));
      break;
    case 'between':
      collectColumns(e.expr, out);
      collectColumns(e.low, out);
      collectColumns(e.high, out);
      break;
    case 'arith':
    case 'compare':
    case 'and':
    case 'or':
      collectColumns(e.left, out);
      collectColumns(e.right, out);
      break;
  }
  return out;
}

function splitConjuncts(e: Expr | null): Expr[] {
  if (!e) return [];
  if (e.kind === 'and') return [...splitConjuncts(e.left), ...splitConjuncts(e.right)];
  return [e];
}

/* ------------------------------------------------------------------------ */
/* Evaluation                                                               */
/* ------------------------------------------------------------------------ */

interface Source {
  alias: string;
  table: SqlTable;
}

/** A row bound to its sources: keys are `alias.col`, `table.col` and `col`. */
interface BoundRow {
  values: Map<string, SqlValue>;
  ambiguous: Set<string>;
  /** Raw per-source rows (null for LEFT JOIN misses). */
  parts: Array<SqlRow | null>;
}

function bindRow(sources: Source[], parts: Array<SqlRow | null>): BoundRow {
  const values = new Map<string, SqlValue>();
  const ambiguous = new Set<string>();
  sources.forEach((src, idx) => {
    const row = parts[idx];
    for (const col of src.table.columns) {
      const v = row ? (row[col.name] ?? null) : null;
      const c = lower(col.name);
      values.set(`${lower(src.alias)}.${c}`, v);
      if (lower(src.alias) !== lower(src.table.name)) values.set(`${lower(src.table.name)}.${c}`, v);
      if (values.has(c) && !ambiguous.has(c) && idx > 0 && sources.slice(0, idx).some((s) => s.table.columns.some((cc) => lower(cc.name) === c))) {
        ambiguous.add(c);
      }
      if (!ambiguous.has(c)) values.set(c, v);
    }
  });
  return { values, ambiguous, parts };
}

function resolveColumn(row: BoundRow, table: string | null, name: string): SqlValue {
  if (table) {
    const key = `${lower(table)}.${lower(name)}`;
    if (!row.values.has(key)) throw new SqlError(`Unknown column '${table}.${name}' in 'field list'`);
    return row.values.get(key) ?? null;
  }
  const key = lower(name);
  if (row.ambiguous.has(key)) throw new SqlError(`Column '${name}' in field list is ambiguous`);
  if (!row.values.has(key)) throw new SqlError(`Unknown column '${name}' in 'field list'`);
  return row.values.get(key) ?? null;
}

function toNumber(v: SqlValue): number | null {
  if (v === null) return null;
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  const n = Number(v);
  return Number.isNaN(n) ? null : n;
}

function compareValues(a: SqlValue, b: SqlValue): number | null {
  if (a === null || b === null) return null;
  if (typeof a === 'string' && typeof b === 'string') return a < b ? -1 : a > b ? 1 : 0;
  const na = toNumber(a);
  const nb = toNumber(b);
  if (na !== null && nb !== null) return na < nb ? -1 : na > nb ? 1 : 0;
  const sa = formatValue(a);
  const sb = formatValue(b);
  return sa < sb ? -1 : sa > sb ? 1 : 0;
}

/** Sort comparator: NULLs first ascending (MySQL semantics). */
function sortCompare(a: SqlValue, b: SqlValue): number {
  if (a === null && b === null) return 0;
  if (a === null) return -1;
  if (b === null) return 1;
  return compareValues(a, b) ?? 0;
}

function truthy(v: SqlValue): boolean {
  if (v === null) return false;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  const n = Number(v);
  return !Number.isNaN(n) && n !== 0;
}

function likeToRegex(pattern: string): RegExp {
  let re = '';
  for (const ch of pattern) {
    if (ch === '%') re += '.*';
    else if (ch === '_') re += '.';
    else re += ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`, 'is');
}

function evaluateConstant(e: Expr): SqlValue {
  return evaluate(e, { values: new Map(), ambiguous: new Set(), parts: [] }, null);
}

function evaluate(e: Expr, row: BoundRow, group: BoundRow[] | null): SqlValue {
  switch (e.kind) {
    case 'literal':
      return e.value;
    case 'column':
      return resolveColumn(row, e.table, e.name);
    case 'neg': {
      const n = toNumber(evaluate(e.expr, row, group));
      return n === null ? null : -n;
    }
    case 'arith': {
      const a = toNumber(evaluate(e.left, row, group));
      const b = toNumber(evaluate(e.right, row, group));
      if (a === null || b === null) return null;
      switch (e.op) {
        case '+':
          return a + b;
        case '-':
          return a - b;
        case '*':
          return a * b;
        case '/':
          return b === 0 ? null : a / b;
        case '%':
          return b === 0 ? null : a % b;
      }
      return null;
    }
    case 'compare': {
      const c = compareValues(evaluate(e.left, row, group), evaluate(e.right, row, group));
      if (c === null) return null;
      switch (e.op) {
        case '=':
          return c === 0;
        case '!=':
          return c !== 0;
        case '<':
          return c < 0;
        case '<=':
          return c <= 0;
        case '>':
          return c > 0;
        case '>=':
          return c >= 0;
      }
      return null;
    }
    case 'like': {
      const v = evaluate(e.expr, row, group);
      const p = evaluate(e.pattern, row, group);
      if (v === null || p === null) return null;
      const m = likeToRegex(formatValue(p)).test(formatValue(v));
      return e.negated ? !m : m;
    }
    case 'isNull': {
      const isNull = evaluate(e.expr, row, group) === null;
      return e.negated ? !isNull : isNull;
    }
    case 'in': {
      const v = evaluate(e.expr, row, group);
      if (v === null) return null;
      let sawNull = false;
      for (const item of e.list) {
        const iv = evaluate(item, row, group);
        if (iv === null) {
          sawNull = true;
          continue;
        }
        if (compareValues(v, iv) === 0) return !e.negated;
      }
      return sawNull ? null : e.negated;
    }
    case 'between': {
      const v = evaluate(e.expr, row, group);
      const lo = compareValues(v, evaluate(e.low, row, group));
      const hi = compareValues(v, evaluate(e.high, row, group));
      if (lo === null || hi === null) return null;
      const inside = lo >= 0 && hi <= 0;
      return e.negated ? !inside : inside;
    }
    case 'and': {
      const a = evaluate(e.left, row, group);
      if (a !== null && !truthy(a)) return false;
      const b = evaluate(e.right, row, group);
      if (b !== null && !truthy(b)) return false;
      if (a === null || b === null) return null;
      return true;
    }
    case 'or': {
      const a = evaluate(e.left, row, group);
      if (a !== null && truthy(a)) return true;
      const b = evaluate(e.right, row, group);
      if (b !== null && truthy(b)) return true;
      if (a === null || b === null) return null;
      return false;
    }
    case 'not': {
      const v = evaluate(e.expr, row, group);
      return v === null ? null : !truthy(v);
    }
    case 'aggregate': {
      if (!group) throw new SqlError(`Invalid use of aggregate function ${e.fn}()`);
      if (e.fn === 'COUNT' && !e.arg) return group.length;
      let vals: SqlValue[] = group
        .map((g) => evaluate(e.arg as Expr, g, null))
        .filter((v) => v !== null);
      if (e.distinct) {
        const seen = new Set<string>();
        vals = vals.filter((v) => {
          const k = JSON.stringify(v);
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        });
      }
      switch (e.fn) {
        case 'COUNT':
          return vals.length;
        case 'SUM': {
          if (!vals.length) return null;
          return vals.reduce<number>((acc, v) => acc + (toNumber(v) ?? 0), 0);
        }
        case 'AVG': {
          if (!vals.length) return null;
          return vals.reduce<number>((acc, v) => acc + (toNumber(v) ?? 0), 0) / vals.length;
        }
        case 'MIN':
          return vals.length ? vals.reduce((m, v) => (sortCompare(v, m) < 0 ? v : m)) : null;
        case 'MAX':
          return vals.length ? vals.reduce((m, v) => (sortCompare(v, m) > 0 ? v : m)) : null;
      }
      return null;
    }
  }
}

function coerce(value: SqlValue, col: SqlColumn): SqlValue {
  if (value === null) return null;
  switch (col.type) {
    case 'INTEGER': {
      const n = toNumber(value);
      if (n === null) throw new SqlError(`Incorrect integer value: '${formatValue(value)}' for column '${col.name}'`);
      return Math.trunc(n);
    }
    case 'FLOAT': {
      const n = toNumber(value);
      if (n === null) throw new SqlError(`Incorrect float value: '${formatValue(value)}' for column '${col.name}'`);
      return n;
    }
    case 'BOOLEAN': {
      if (typeof value === 'boolean') return value;
      if (typeof value === 'number') return value !== 0;
      const s = value.toLowerCase();
      if (s === 'true' || s === '1' || s === 't' || s === 'yes') return true;
      if (s === 'false' || s === '0' || s === 'f' || s === 'no') return false;
      throw new SqlError(`Incorrect boolean value: '${value}' for column '${col.name}'`);
    }
    case 'TEXT':
      return typeof value === 'string' ? value : formatValue(value);
  }
}

/* ------------------------------------------------------------------------ */
/* Seed data                                                                */
/* ------------------------------------------------------------------------ */

function column(
  name: string,
  type: SqlColumnType,
  opts: Partial<Omit<SqlColumn, 'name' | 'type'>> = {},
): SqlColumn {
  return {
    name,
    type,
    rawType: opts.rawType ?? type,
    primaryKey: opts.primaryKey ?? false,
    notNull: opts.notNull ?? opts.primaryKey ?? false,
    unique: opts.unique ?? false,
    autoIncrement: opts.autoIncrement ?? false,
    defaultValue: opts.defaultValue ?? null,
  };
}

function seedCatalog(): SqlCatalog {
  const users: SqlTable = {
    name: 'users',
    columns: [
      column('id', 'INTEGER', { primaryKey: true }),
      column('name', 'TEXT', { notNull: true }),
      column('role', 'TEXT'),
      column('age', 'INTEGER'),
      column('active', 'BOOLEAN'),
    ],
    rows: [
      { id: 1, name: 'Alice', role: 'admin', age: 34, active: true },
      { id: 2, name: 'Bob', role: 'engineer', age: 28, active: true },
      { id: 3, name: 'Charlie', role: 'analyst', age: 41, active: false },
      { id: 4, name: 'Diana', role: 'engineer', age: 25, active: true },
      { id: 5, name: 'Evan', role: 'designer', age: 37, active: true },
    ],
  };
  const orders: SqlTable = {
    name: 'orders',
    columns: [
      column('id', 'INTEGER', { primaryKey: true }),
      column('user_id', 'INTEGER'),
      column('amount', 'FLOAT'),
      column('status', 'TEXT'),
    ],
    rows: [
      { id: 101, user_id: 1, amount: 249.99, status: 'shipped' },
      { id: 102, user_id: 2, amount: 89.5, status: 'pending' },
      { id: 103, user_id: 1, amount: 120.25, status: 'shipped' },
      { id: 104, user_id: 3, amount: 560.75, status: 'cancelled' },
      { id: 105, user_id: 4, amount: 45.8, status: 'shipped' },
      { id: 106, user_id: 2, amount: 310.4, status: 'shipped' },
    ],
  };
  return {
    tables: { users, orders },
    indexes: [
      { name: 'PRIMARY', table: 'users', columns: ['id'], unique: true, primary: true },
      { name: 'PRIMARY', table: 'orders', columns: ['id'], unique: true, primary: true },
    ],
  };
}

const SEED_KV: Array<[string, string]> = [
  ['app:name', 'RustyDB'],
  ['engine:mode', 'dual'],
  ['cache:ttl', '300'],
  ['user:1', 'alice'],
  ['user:2', 'bob'],
];

/* ------------------------------------------------------------------------ */
/* Help text                                                                */
/* ------------------------------------------------------------------------ */

const SQL_HELP = `RustyDB SQL mode — supported commands (browser simulation)

  SHOW TABLES                     List tables and row counts
  SHOW INDEXES [FROM <table>]     List B-tree indexes (incl. PRIMARY)
  DESCRIBE <table> | DESC <table> Show table schema
  CREATE TABLE t (col TYPE [PRIMARY KEY] [NOT NULL] [UNIQUE], ...)
  CREATE [UNIQUE] INDEX idx ON t (col, ...)
  DROP TABLE t | DROP INDEX idx
  INSERT INTO t [(cols)] VALUES (...), (...)
  SELECT cols|*|aggregates FROM t [[LEFT] JOIN t2 ON ...]
         [WHERE ...] [GROUP BY ...] [HAVING ...]
         [ORDER BY col [ASC|DESC]] [LIMIT n [OFFSET m]]
  UPDATE t SET col = expr [, ...] [WHERE ...]
  DELETE FROM t [WHERE ...]
  EXPLAIN SELECT ...              Show the physical execution plan
  BEGIN | COMMIT | ROLLBACK       Optimistic serializable transactions

  Operators: = != <> > >= < <= LIKE IN BETWEEN IS NULL AND OR NOT + - * /
  Aggregates: COUNT(*) COUNT(col) SUM AVG MIN MAX [AS alias]
  Types: INTEGER, FLOAT, TEXT/VARCHAR(n), BOOLEAN`;

const KV_HELP = `RustyDB Key-Value mode — supported commands (browser simulation)

  SET <key> <value>          Store a value (quotes allowed for spaces)
  GET <key>                  Fetch a value (zero-copy Arc<String> read)
  DEL <key> | DELETE <key>   Remove a key
  MSET k1 v1 [k2 v2 ...]     Batch write (set_many)
  MGET k1 [k2 ...]           Batch read (get_many)
  EXISTS <key>               1 if the key exists, else 0
  KEYS [pattern]             List keys (glob: * and ?)
  INFO                       Store statistics
  CLEAR                      Remove every key
  HELP                       Show this help`;

/* ------------------------------------------------------------------------ */
/* Simulator                                                                */
/* ------------------------------------------------------------------------ */

interface ExecOutcome {
  output: string;
  kind: CommandKind;
  status?: CommandStatus;
  latencyNs: number;
  rowCount?: number;
}

interface SelectResult {
  headers: string[];
  rows: SqlValue[][];
  scanned: number;
  joinPairs: number;
}

export class RustyDbSimulator {
  private kv = new Map<string, string>();
  private committed: SqlCatalog = seedCatalog();
  private working: SqlCatalog | null = null;
  private pendingStatements = 0;
  private planCache = new Map<string, true>();
  private kvReads = 0;
  private kvWrites = 0;
  private sqlStatements = 0;

  constructor() {
    this.reset();
  }

  /** Restore the pre-seeded KV store and SQL catalog, discarding everything. */
  reset(): void {
    this.kv = new Map(SEED_KV);
    this.committed = seedCatalog();
    this.working = null;
    this.pendingStatements = 0;
    this.planCache = new Map();
    this.kvReads = 0;
    this.kvWrites = 0;
    this.sqlStatements = 0;
  }

  get inTransaction(): boolean {
    return this.working !== null;
  }

  /** Execute a command in the given mode. */
  execute(mode: SimulatorMode, input: string): CommandResult {
    return mode === 'sql' ? this.executeSql(input) : this.executeKv(input);
  }

  /* ======================= Introspection ======================= */

  getState(): SimulatorState {
    const catalog = this.catalog;
    const tables = Object.values(catalog.tables)
      .map((t) => ({ name: t.name, columns: t.columns.map((c) => ({ ...c })), rowCount: t.rows.length }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return {
      inTransaction: this.inTransaction,
      pendingStatements: this.pendingStatements,
      tables,
      indexes: catalog.indexes.map((i) => ({ ...i, columns: [...i.columns] })),
      kvKeyCount: this.kv.size,
      kvEntries: [...this.kv.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, value]) => ({ key, value })),
      planCacheSize: this.planCache.size,
      planCacheCapacity: PLAN_CACHE_CAPACITY,
      stats: { kvReads: this.kvReads, kvWrites: this.kvWrites, sqlStatements: this.sqlStatements },
    };
  }

  /** Deep copy of a table as visible to the current session (or undefined). */
  getTable(name: string): SqlTable | undefined {
    const t = this.catalog.tables[lower(name)];
    return t ? cloneTable(t) : undefined;
  }

  /** Direct KV read for tests (does not count toward stats). */
  kvGet(key: string): string | undefined {
    return this.kv.get(key);
  }

  private get catalog(): SqlCatalog {
    return this.working ?? this.committed;
  }

  /* ======================= Key-Value mode ======================= */

  executeKv(input: string): CommandResult {
    const command = input.trim();
    const done = (o: ExecOutcome): CommandResult => ({
      mode: 'kv',
      command,
      output: o.output,
      status: o.status ?? 'ok',
      kind: o.kind,
      latency: o.latencyNs > 0 ? formatLatency(o.latencyNs) : null,
      latencyNs: o.latencyNs > 0 ? o.latencyNs : null,
      rowCount: o.rowCount,
    });
    if (!command) return done({ output: '', kind: 'empty', latencyNs: 0 });

    let args: string[];
    try {
      args = splitKvArgs(command);
    } catch (err) {
      return done({ output: `ERR ${(err as Error).message}`, kind: 'error', status: 'error', latencyNs: 0 });
    }
    const op = args[0].toUpperCase();
    const rest = args.slice(1);
    const err = (msg: string): CommandResult =>
      done({ output: `ERR ${msg}`, kind: 'error', status: 'error', latencyNs: 0 });

    switch (op) {
      case 'HELP':
      case '?':
        return done({ output: KV_HELP, kind: 'help', status: 'info', latencyNs: 0 });
      case 'SET': {
        if (rest.length < 2) return err("wrong number of arguments for 'SET' (usage: SET <key> <value>)");
        const [key, ...valueParts] = rest;
        this.kv.set(key, valueParts.join(' '));
        this.kvWrites++;
        return done({ output: 'OK', kind: 'kv', latencyNs: 284 });
      }
      case 'GET': {
        if (rest.length !== 1) return err("wrong number of arguments for 'GET' (usage: GET <key>)");
        this.kvReads++;
        const v = this.kv.get(rest[0]);
        return done({ output: v === undefined ? '(nil)' : `"${v}"`, kind: 'kv', latencyNs: 52 });
      }
      case 'DEL':
      case 'DELETE': {
        if (rest.length < 1) return err(`wrong number of arguments for '${op}' (usage: DEL <key>)`);
        let removed = 0;
        for (const k of rest) if (this.kv.delete(k)) removed++;
        this.kvWrites += rest.length;
        return done({ output: `(integer) ${removed}`, kind: 'kv', latencyNs: 196 + (rest.length - 1) * 150 });
      }
      case 'EXISTS': {
        if (rest.length !== 1) return err("wrong number of arguments for 'EXISTS'");
        this.kvReads++;
        return done({ output: `(integer) ${this.kv.has(rest[0]) ? 1 : 0}`, kind: 'kv', latencyNs: 48 });
      }
      case 'MSET': {
        if (rest.length < 2 || rest.length % 2 !== 0) {
          return err("wrong number of arguments for 'MSET' (usage: MSET k1 v1 [k2 v2 ...])");
        }
        const n = rest.length / 2;
        for (let i = 0; i < rest.length; i += 2) this.kv.set(rest[i], rest[i + 1]);
        this.kvWrites += n;
        return done({ output: `OK (${n} key${n === 1 ? '' : 's'} written)`, kind: 'kv', latencyNs: Math.round(120 + n * 262) });
      }
      case 'MGET': {
        if (rest.length < 1) return err("wrong number of arguments for 'MGET' (usage: MGET k1 [k2 ...])");
        this.kvReads += rest.length;
        const lines = rest.map((k, i) => {
          const v = this.kv.get(k);
          return `${i + 1}) ${v === undefined ? '(nil)' : `"${v}"`}`;
        });
        return done({ output: lines.join('\n'), kind: 'kv', latencyNs: Math.round(30 + rest.length * 49), rowCount: rest.length });
      }
      case 'KEYS': {
        const pattern = rest[0] ?? '*';
        const re = globToRegex(pattern);
        const keys = [...this.kv.keys()].filter((k) => re.test(k)).sort();
        this.kvReads++;
        const output = keys.length ? keys.map((k, i) => `${i + 1}) "${k}"`).join('\n') : '(empty list)';
        return done({ output, kind: 'kv', latencyNs: Math.round(40 + this.kv.size * 14), rowCount: keys.length });
      }
      case 'INFO': {
        const bytes = [...this.kv.entries()].reduce((acc, [k, v]) => acc + k.length + v.length + 48, 0);
        const lines = [
          '# RustyDB Key-Value Store',
          'version:          1.0.0',
          'engine:           DashMap (lock-free sharded)',
          'read_path:        zero-copy Arc<String>',
          'persistence:      memory-only (browser simulation)',
          `keys:             ${this.kv.size}`,
          `approx_memory:    ${bytes} bytes`,
          `total_reads:      ${this.kvReads}`,
          `total_writes:     ${this.kvWrites}`,
          'bench_get_p50:    51.6 ns',
          'bench_set_p50:    288.3 ns',
        ];
        return done({ output: lines.join('\n'), kind: 'kv', status: 'ok', latencyNs: 35 });
      }
      case 'CLEAR':
      case 'FLUSHALL': {
        const n = this.kv.size;
        this.kv.clear();
        this.kvWrites++;
        return done({ output: `OK (${n} key${n === 1 ? '' : 's'} cleared)`, kind: 'kv', latencyNs: Math.round(90 + n * 22) });
      }
      default:
        return err(`unknown command '${args[0]}'. Type HELP for available commands.`);
    }
  }

  /* ======================= SQL mode ======================= */

  /**
   * Execute one SQL statement (or several separated by `;`; their outputs are
   * concatenated and the last statement's status/kind is reported).
   */
  executeSql(input: string): CommandResult {
    const command = input.trim();
    const statements = splitStatements(command);
    if (statements.length === 0) {
      return { mode: 'sql', command, output: '', status: 'ok', kind: 'empty', latency: null, latencyNs: null };
    }
    if (statements.length > 1) {
      const results = statements.map((s) => this.executeSingleSql(s));
      const last = results[results.length - 1];
      const totalNs = results.reduce((acc, r) => acc + (r.latencyNs ?? 0), 0);
      return {
        mode: 'sql',
        command,
        output: results.map((r) => `sql> ${r.command}\n${r.output}`).join('\n\n'),
        status: results.some((r) => r.status === 'error') ? 'error' : last.status,
        kind: last.kind,
        latency: totalNs ? formatLatency(totalNs) : null,
        latencyNs: totalNs || null,
        rowCount: last.rowCount,
      };
    }
    return this.executeSingleSql(statements[0]);
  }

  private executeSingleSql(sql: string): CommandResult {
    const base = { mode: 'sql' as const, command: sql };
    try {
      const stmt = new Parser(tokenize(sql)).parseStatement(sql);
      this.sqlStatements++;
      const o = this.run(stmt, sql);
      return {
        ...base,
        output: o.output,
        status: o.status ?? 'ok',
        kind: o.kind,
        latency: o.latencyNs > 0 ? formatLatency(o.latencyNs) : null,
        latencyNs: o.latencyNs > 0 ? o.latencyNs : null,
        rowCount: o.rowCount,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { ...base, output: `ERROR: ${message}`, status: 'error', kind: 'error', latency: null, latencyNs: null };
    }
  }

  /** Run a mutation atomically: apply to a clone, publish on success. */
  private mutate<T>(fn: (catalog: SqlCatalog) => T): T {
    const draft = cloneCatalog(this.catalog);
    const result = fn(draft);
    if (this.working) {
      this.working = draft;
      this.pendingStatements++;
    } else {
      this.committed = draft;
    }
    return result;
  }

  private requireTable(catalog: SqlCatalog, name: string): SqlTable {
    const t = catalog.tables[lower(name)];
    if (!t) throw new SqlError(`Table 'rustydb.${name}' doesn't exist`);
    return t;
  }

  private run(stmt: Statement, sql: string): ExecOutcome {
    switch (stmt.type) {
      case 'help':
        return { output: SQL_HELP, kind: 'help', status: 'info', latencyNs: 0 };

      case 'showTables': {
        const tables = Object.values(this.catalog.tables).sort((a, b) => a.name.localeCompare(b.name));
        if (!tables.length) return { output: 'Empty set', kind: 'meta', latencyNs: 21_000 };
        const out = renderTable(
          ['Tables_in_rustydb', 'rows'],
          tables.map((t) => [t.name, String(t.rows.length)]),
        );
        return { output: `${out}\n${rowsFooter(tables.length)}`, kind: 'meta', latencyNs: 24_000, rowCount: tables.length };
      }

      case 'showIndexes': {
        let indexes = this.catalog.indexes;
        if (stmt.table) {
          this.requireTable(this.catalog, stmt.table);
          indexes = indexes.filter((i) => lower(i.table) === lower(stmt.table as string));
        }
        if (!indexes.length) return { output: 'Empty set', kind: 'meta', latencyNs: 22_000 };
        const sorted = [...indexes].sort((a, b) => a.table.localeCompare(b.table) || Number(b.primary) - Number(a.primary) || a.name.localeCompare(b.name));
        const out = renderTable(
          ['Table', 'Key_name', 'Columns', 'Non_unique', 'Index_type'],
          sorted.map((i) => [
            i.table,
            i.name,
            i.columns.join(', '),
            i.unique ? '0' : '1',
            i.primary ? 'BTREE' : 'BTREE + BLOOM',
          ]),
        );
        return { output: `${out}\n${rowsFooter(sorted.length)}`, kind: 'meta', latencyNs: 26_000, rowCount: sorted.length };
      }

      case 'describe': {
        const t = this.requireTable(this.catalog, stmt.table);
        const indexed = new Set(
          this.catalog.indexes.filter((i) => lower(i.table) === lower(t.name) && !i.primary).map((i) => lower(i.columns[0])),
        );
        const out = renderTable(
          ['Field', 'Type', 'Null', 'Key', 'Default', 'Extra'],
          t.columns.map((c) => [
            c.name,
            c.rawType,
            c.notNull ? 'NO' : 'YES',
            c.primaryKey ? 'PRI' : c.unique ? 'UNI' : indexed.has(lower(c.name)) ? 'MUL' : '',
            formatValue(c.defaultValue),
            c.autoIncrement ? 'auto_increment' : '',
          ]),
        );
        return { output: `${out}\n${rowsFooter(t.columns.length)}`, kind: 'meta', latencyNs: 19_000, rowCount: t.columns.length };
      }

      case 'createTable': {
        const key = lower(stmt.name);
        if (this.catalog.tables[key]) {
          if (stmt.ifNotExists) {
            return { output: `Query OK, 0 rows affected, 1 warning (table '${stmt.name}' already exists)`, kind: 'ddl', status: 'info', latencyNs: 95_000 };
          }
          throw new SqlError(`Table '${stmt.name}' already exists`);
        }
        if (!stmt.columns.length) throw new SqlError('A table must have at least one column');
        const seen = new Set<string>();
        for (const c of stmt.columns) {
          if (seen.has(lower(c.name))) throw new SqlError(`Duplicate column name '${c.name}'`);
          seen.add(lower(c.name));
        }
        const pkCols = stmt.columns.filter((c) => c.primaryKey);
        this.mutate((cat) => {
          cat.tables[key] = { name: stmt.name, columns: stmt.columns.map((c) => ({ ...c })), rows: [] };
          if (pkCols.length) {
            cat.indexes.push({ name: 'PRIMARY', table: stmt.name, columns: pkCols.map((c) => c.name), unique: true, primary: true });
          }
          for (const c of stmt.columns.filter((col) => col.unique && !col.primaryKey)) {
            cat.indexes.push({ name: c.name, table: stmt.name, columns: [c.name], unique: true, primary: false });
          }
        });
        this.planCache.clear();
        return { output: 'Query OK, 0 rows affected', kind: 'ddl', latencyNs: 287_800 + stmt.columns.length * 6_000 };
      }

      case 'createIndex': {
        const t = this.requireTable(this.catalog, stmt.table);
        const existing = this.catalog.indexes.find((i) => lower(i.name) === lower(stmt.name) && lower(i.table) === lower(t.name));
        if (existing || lower(stmt.name) === 'primary') {
          if (stmt.ifNotExists && existing) {
            return { output: 'Query OK, 0 rows affected, 1 warning (index already exists)', kind: 'ddl', status: 'info', latencyNs: 60_000 };
          }
          throw new SqlError(`Duplicate key name '${stmt.name}'`);
        }
        const cols = stmt.columns.map((c) => {
          const col = t.columns.find((tc) => lower(tc.name) === lower(c));
          if (!col) throw new SqlError(`Key column '${c}' doesn't exist in table`);
          return col.name;
        });
        if (stmt.unique) {
          const seen = new Set<string>();
          for (const r of t.rows) {
            const k = JSON.stringify(cols.map((c) => r[c]));
            if (cols.some((c) => r[c] === null)) continue;
            if (seen.has(k)) throw new SqlError(`Duplicate entry for key '${stmt.name}'`);
            seen.add(k);
          }
        }
        this.mutate((cat) => {
          cat.indexes.push({ name: stmt.name, table: t.name, columns: cols, unique: stmt.unique, primary: false });
        });
        this.planCache.clear();
        return {
          output: `Query OK, ${t.rows.length} rows indexed\nRecords: ${t.rows.length}  B-tree: (${cols.join(', ')})  Bloom filter: fpr=0.01`,
          kind: 'ddl',
          latencyNs: 140_000 + t.rows.length * 1_800,
        };
      }

      case 'dropTable': {
        const key = lower(stmt.name);
        if (!this.catalog.tables[key]) {
          if (stmt.ifExists) return { output: 'Query OK, 0 rows affected, 1 warning', kind: 'ddl', status: 'info', latencyNs: 40_000 };
          throw new SqlError(`Unknown table 'rustydb.${stmt.name}'`);
        }
        this.mutate((cat) => {
          const name = cat.tables[key].name;
          delete cat.tables[key];
          cat.indexes = cat.indexes.filter((i) => lower(i.table) !== lower(name));
        });
        this.planCache.clear();
        return { output: 'Query OK, 0 rows affected', kind: 'ddl', latencyNs: 180_000 };
      }

      case 'dropIndex': {
        const idx = this.catalog.indexes.find((i) => !i.primary && lower(i.name) === lower(stmt.name));
        if (!idx) throw new SqlError(`Can't DROP '${stmt.name}'; check that index exists`);
        this.mutate((cat) => {
          cat.indexes = cat.indexes.filter((i) => !(lower(i.name) === lower(idx.name) && lower(i.table) === lower(idx.table)));
        });
        this.planCache.clear();
        return { output: 'Query OK, 0 rows affected', kind: 'ddl', latencyNs: 90_000 };
      }

      case 'insert':
        return this.runInsert(stmt);

      case 'select': {
        const hit = this.touchPlanCache(sql);
        const r = this.runSelect(stmt, this.catalog);
        const out = r.headers.length ? renderTable(r.headers, r.rows.map((row) => row.map(formatValue))) : '';
        const footer = rowsFooter(r.rows.length);
        const latencyNs =
          (hit ? 2_500 : 10_900) + 95_000 + r.scanned * 3_600 + r.joinPairs * 700 + r.rows.length * 1_900;
        return {
          output: r.rows.length ? `${out}\n${footer}` : footer,
          kind: 'rows',
          latencyNs,
          rowCount: r.rows.length,
        };
      }

      case 'update':
        return this.runUpdate(stmt);

      case 'delete':
        return this.runDelete(stmt);

      case 'explain':
        return this.runExplain(stmt.select, stmt.sql);

      case 'begin': {
        if (this.working) throw new SqlError('A transaction is already active; COMMIT or ROLLBACK first');
        this.working = cloneCatalog(this.committed);
        this.pendingStatements = 0;
        return {
          output: 'Query OK, transaction started (optimistic serializable snapshot)',
          kind: 'txn',
          latencyNs: 4_200,
        };
      }

      case 'commit': {
        if (!this.working) {
          return { output: 'Query OK, 0 rows affected (no active transaction; autocommit is on)', kind: 'txn', status: 'info', latencyNs: 1_800 };
        }
        const n = this.pendingStatements;
        this.committed = this.working;
        this.working = null;
        this.pendingStatements = 0;
        return {
          output: `Query OK, transaction committed atomically (${n} staged statement${n === 1 ? '' : 's'} published)`,
          kind: 'txn',
          latencyNs: 180_000 + n * 120_000,
        };
      }

      case 'rollback': {
        if (!this.working) {
          return { output: 'Query OK, 0 rows affected (no active transaction; autocommit is on)', kind: 'txn', status: 'info', latencyNs: 1_800 };
        }
        const n = this.pendingStatements;
        this.working = null;
        this.pendingStatements = 0;
        this.planCache.clear();
        return {
          output: `Query OK, transaction rolled back (${n} staged statement${n === 1 ? '' : 's'} discarded)`,
          kind: 'txn',
          latencyNs: 6_500,
        };
      }
    }
  }

  /* ---------------- plan cache ---------------- */

  private normalizeSql(sql: string): string {
    return sql.replace(/;+\s*$/, '').replace(/\s+/g, ' ').trim().toLowerCase();
  }

  /** Look up / insert a plan; returns true on a warm hit. */
  private touchPlanCache(sql: string): boolean {
    const key = this.normalizeSql(sql);
    const hit = this.planCache.has(key);
    if (hit) this.planCache.delete(key);
    this.planCache.set(key, true);
    while (this.planCache.size > PLAN_CACHE_CAPACITY) {
      const oldest = this.planCache.keys().next().value;
      if (oldest === undefined) break;
      this.planCache.delete(oldest);
    }
    return hit;
  }

  /* ---------------- constraints ---------------- */

  private checkConstraints(catalog: SqlCatalog, table: SqlTable): void {
    for (const col of table.columns) {
      if (col.notNull) {
        for (const r of table.rows) {
          if (r[col.name] === null || r[col.name] === undefined) {
            throw new SqlError(`Column '${col.name}' cannot be null`);
          }
        }
      }
    }
    const uniqueSets = catalog.indexes.filter((i) => lower(i.table) === lower(table.name) && i.unique);
    for (const idx of uniqueSets) {
      const seen = new Set<string>();
      for (const r of table.rows) {
        if (idx.columns.some((c) => r[c] === null)) continue;
        const key = JSON.stringify(idx.columns.map((c) => r[c]));
        if (seen.has(key)) {
          const display = idx.columns.map((c) => formatValue(r[c])).join('-');
          throw new SqlError(`Duplicate entry '${display}' for key '${table.name}.${idx.name}'`);
        }
        seen.add(key);
      }
    }
  }

  /* ---------------- INSERT ---------------- */

  private runInsert(stmt: Extract<Statement, { type: 'insert' }>): ExecOutcome {
    const affected = this.mutate((cat) => {
      const t = this.requireTable(cat, stmt.table);
      const targetCols = stmt.columns
        ? stmt.columns.map((c) => {
            const col = t.columns.find((tc) => lower(tc.name) === lower(c));
            if (!col) throw new SqlError(`Unknown column '${c}' in 'field list'`);
            return col;
          })
        : t.columns;
      for (const exprs of stmt.rows) {
        if (exprs.length !== targetCols.length) {
          throw new SqlError("Column count doesn't match value count at row " + (stmt.rows.indexOf(exprs) + 1));
        }
        const row: SqlRow = {};
        for (const col of t.columns) row[col.name] = col.defaultValue;
        exprs.forEach((e, i) => {
          row[targetCols[i].name] = coerce(evaluateConstant(e), targetCols[i]);
        });
        for (const col of t.columns) {
          if (col.autoIncrement && row[col.name] === null) {
            const max = t.rows.reduce((m, r) => Math.max(m, toNumber(r[col.name]) ?? 0), 0);
            row[col.name] = max + 1;
          }
        }
        t.rows.push(row);
      }
      this.checkConstraints(cat, t);
      return stmt.rows.length;
    });
    return {
      output: `Query OK, ${affected} row${affected === 1 ? '' : 's'} affected${this.working ? ' (staged in transaction)' : ''}`,
      kind: 'mutation',
      latencyNs: 362_200 + (affected - 1) * 41_000,
      rowCount: affected,
    };
  }

  /* ---------------- UPDATE ---------------- */

  private runUpdate(stmt: Extract<Statement, { type: 'update' }>): ExecOutcome {
    let matched = 0;
    let scanned = 0;
    const changed = this.mutate((cat) => {
      const t = this.requireTable(cat, stmt.table);
      const sources: Source[] = [{ alias: t.name, table: t }];
      const cols = stmt.assignments.map((a) => {
        const col = t.columns.find((c) => lower(c.name) === lower(a.column));
        if (!col) throw new SqlError(`Unknown column '${a.column}' in 'field list'`);
        return col;
      });
      validateColumns(stmt.where, sources);
      stmt.assignments.forEach((a) => validateColumns(a.expr, sources));
      let changedRows = 0;
      scanned = t.rows.length;
      t.rows = t.rows.map((row) => {
        const bound = bindRow(sources, [row]);
        if (stmt.where && !truthy(evaluate(stmt.where, bound, null))) return row;
        matched++;
        const next = { ...row };
        stmt.assignments.forEach((a, i) => {
          next[cols[i].name] = coerce(evaluate(a.expr, bound, null), cols[i]);
        });
        if (t.columns.some((c) => next[c.name] !== row[c.name])) changedRows++;
        return next;
      });
      this.checkConstraints(cat, t);
      return changedRows;
    });
    return {
      output: `Query OK, ${changed} row${changed === 1 ? '' : 's'} affected${this.working ? ' (staged in transaction)' : ''}\nRows matched: ${matched}  Changed: ${changed}  Warnings: 0`,
      kind: 'mutation',
      latencyNs: 610_000 + scanned * 4_000 + changed * 38_000,
      rowCount: changed,
    };
  }

  /* ---------------- DELETE ---------------- */

  private runDelete(stmt: Extract<Statement, { type: 'delete' }>): ExecOutcome {
    let scanned = 0;
    const removed = this.mutate((cat) => {
      const t = this.requireTable(cat, stmt.table);
      const sources: Source[] = [{ alias: t.name, table: t }];
      validateColumns(stmt.where, sources);
      scanned = t.rows.length;
      const before = t.rows.length;
      t.rows = t.rows.filter((row) => stmt.where && !truthy(evaluate(stmt.where, bindRow(sources, [row]), null)));
      return before - t.rows.length;
    });
    return {
      output: `Query OK, ${removed} row${removed === 1 ? '' : 's'} affected${this.working ? ' (staged in transaction)' : ''}`,
      kind: 'mutation',
      latencyNs: 420_000 + scanned * 5_200 + removed * 30_000,
      rowCount: removed,
    };
  }

  /* ---------------- SELECT ---------------- */

  private resolveSources(stmt: SelectStmt, catalog: SqlCatalog): Source[] {
    if (!stmt.from) return [];
    const sources: Source[] = [{ alias: stmt.from.alias, table: this.requireTable(catalog, stmt.from.table) }];
    for (const j of stmt.joins) {
      if (sources.some((s) => lower(s.alias) === lower(j.ref.alias))) {
        throw new SqlError(`Not unique table/alias: '${j.ref.alias}'`);
      }
      sources.push({ alias: j.ref.alias, table: this.requireTable(catalog, j.ref.table) });
    }
    return sources;
  }

  private runSelect(stmt: SelectStmt, catalog: SqlCatalog): SelectResult {
    const sources = this.resolveSources(stmt, catalog);
    let scanned = 0;
    let joinPairs = 0;

    // 1. FROM + JOINs
    let rows: BoundRow[];
    if (!sources.length) {
      rows = [bindRow([], [])];
    } else {
      let partials: Array<Array<SqlRow | null>> = sources[0].table.rows.map((r) => [r]);
      scanned += sources[0].table.rows.length;
      stmt.joins.forEach((join, ji) => {
        const sub = sources.slice(0, ji + 2);
        validateColumns(join.on, sub);
        const right = sources[ji + 1].table.rows;
        scanned += right.length;
        const next: Array<Array<SqlRow | null>> = [];
        for (const p of partials) {
          let matched = false;
          for (const r of right) {
            joinPairs++;
            const candidate = [...p, r];
            if (truthy(evaluate(join.on, bindRow(sub, candidate), null))) {
              next.push(candidate);
              matched = true;
            }
          }
          if (!matched && join.type === 'LEFT') next.push([...p, null]);
        }
        partials = next;
      });
      rows = partials.map((p) => bindRow(sources, p));
    }
    const nullRow = bindRow(sources, sources.map(() => null));

    // Validate column references up-front (so errors surface on empty tables).
    validateColumns(stmt.where, sources);
    stmt.groupBy.forEach((g) => validateColumns(g, sources));
    for (const item of stmt.items) {
      if (item.kind === 'expr') validateColumns(item.expr, sources);
      else if (item.table && !sources.some((s) => lower(s.alias) === lower(item.table as string))) {
        throw new SqlError(`Unknown table '${item.table}'`);
      } else if (!sources.length) {
        throw new SqlError('No tables used');
      }
    }
    if (stmt.where && containsAggregate(stmt.where)) throw new SqlError('Invalid use of group function in WHERE');

    // 2. WHERE
    if (stmt.where) rows = rows.filter((r) => truthy(evaluate(stmt.where as Expr, r, null)));

    // 3. Projection headers
    const headers: string[] = [];
    const projectors: Array<(row: BoundRow, group: BoundRow[] | null) => SqlValue> = [];
    const aliasIndex = new Map<string, number>();
    for (const item of stmt.items) {
      if (item.kind === 'star') {
        const targets = item.table ? sources.filter((s) => lower(s.alias) === lower(item.table as string)) : sources;
        for (const src of targets) {
          for (const col of src.table.columns) {
            headers.push(col.name);
            const key = `${lower(src.alias)}.${lower(col.name)}`;
            projectors.push((row) => row.values.get(key) ?? null);
          }
        }
      } else {
        const header = item.alias ?? (item.expr.kind === 'column' ? item.expr.name : exprToString(item.expr));
        aliasIndex.set(lower(header), headers.length);
        headers.push(header);
        const expr = item.expr;
        projectors.push((row, group) => evaluate(expr, row, group));
      }
    }

    // 4. GROUP BY / aggregates
    const grouped =
      stmt.groupBy.length > 0 ||
      stmt.items.some((i) => i.kind === 'expr' && containsAggregate(i.expr)) ||
      containsAggregate(stmt.having) ||
      stmt.orderBy.some((o) => containsAggregate(o.expr));

    interface Produced {
      values: SqlValue[];
      rep: BoundRow;
      group: BoundRow[] | null;
    }
    let produced: Produced[] = [];
    if (grouped) {
      if (stmt.items.some((i) => i.kind === 'star') && stmt.groupBy.length === 0) {
        throw new SqlError('SELECT * cannot be combined with aggregates without GROUP BY');
      }
      const groups = new Map<string, BoundRow[]>();
      if (stmt.groupBy.length === 0) {
        groups.set('__all__', rows);
      } else {
        for (const r of rows) {
          const key = JSON.stringify(stmt.groupBy.map((g) => evaluate(g, r, null)));
          const list = groups.get(key);
          if (list) list.push(r);
          else groups.set(key, [r]);
        }
      }
      for (const g of groups.values()) {
        const rep = g[0] ?? nullRow;
        if (stmt.having && !truthy(this.evalWithAliases(stmt.having, rep, g, headers, aliasIndex, projectors))) continue;
        produced.push({ values: projectors.map((p) => p(rep, g)), rep, group: g });
      }
    } else {
      if (stmt.having) throw new SqlError('HAVING requires GROUP BY or an aggregate');
      produced = rows.map((r) => ({ values: projectors.map((p) => p(r, null)), rep: r, group: null }));
    }

    // 5. ORDER BY
    if (stmt.orderBy.length) {
      const keyFns = stmt.orderBy.map((o) => {
        if (o.expr.kind === 'literal' && typeof o.expr.value === 'number') {
          const idx = o.expr.value - 1;
          if (idx < 0 || idx >= headers.length) throw new SqlError(`Unknown column '${o.expr.value}' in 'order clause'`);
          return (p: Produced) => p.values[idx];
        }
        if (o.expr.kind === 'column' && !o.expr.table && aliasIndex.has(lower(o.expr.name))) {
          const idx = aliasIndex.get(lower(o.expr.name)) as number;
          return (p: Produced) => p.values[idx];
        }
        validateColumns(o.expr, sources);
        const expr = o.expr;
        return (p: Produced) => evaluate(expr, p.rep, p.group);
      });
      const keyed = produced.map((p, i) => ({ p, i, keys: keyFns.map((f) => f(p)) }));
      keyed.sort((a, b) => {
        for (let k = 0; k < keyFns.length; k++) {
          const c = sortCompare(a.keys[k], b.keys[k]);
          if (c !== 0) return stmt.orderBy[k].desc ? -c : c;
        }
        return a.i - b.i;
      });
      produced = keyed.map((k) => k.p);
    }

    // 6. DISTINCT
    let out = produced.map((p) => p.values);
    if (stmt.distinct) {
      const seen = new Set<string>();
      out = out.filter((v) => {
        const k = JSON.stringify(v);
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
    }

    // 7. LIMIT / OFFSET
    if (stmt.offset) out = out.slice(stmt.offset);
    if (stmt.limit !== null) out = out.slice(0, stmt.limit);

    return { headers, rows: out, scanned, joinPairs };
  }

  /** Evaluate HAVING, letting bare identifiers refer to select aliases. */
  private evalWithAliases(
    expr: Expr,
    rep: BoundRow,
    group: BoundRow[],
    headers: string[],
    aliasIndex: Map<string, number>,
    projectors: Array<(row: BoundRow, group: BoundRow[] | null) => SqlValue>,
  ): SqlValue {
    const values = new Map(rep.values);
    const ambiguous = new Set(rep.ambiguous);
    for (const [alias, idx] of aliasIndex) {
      if (!values.has(alias) || ambiguous.has(alias)) {
        values.set(alias, projectors[idx](rep, group));
        ambiguous.delete(alias);
      }
    }
    void headers;
    return evaluate(expr, { values, ambiguous, parts: rep.parts }, group);
  }

  /* ---------------- EXPLAIN ---------------- */

  private runExplain(stmt: SelectStmt, sql: string): ExecOutcome {
    const catalog = this.catalog;
    const sources = this.resolveSources(stmt, catalog);
    // Validate the query fully (also gives accurate row estimates).
    const result = this.runSelect(stmt, catalog);
    const hit = this.touchPlanCache(sql);

    const lines: string[] = [];
    lines.push(
      hit
        ? `Plan Cache: HIT — reused optimized plan (warm lookup ≈ 2.5 µs, ${this.planCache.size}/${PLAN_CACHE_CAPACITY})`
        : `Plan Cache: MISS — parsed + optimized (≈ 10.9 µs), cached in LRU (${this.planCache.size}/${PLAN_CACHE_CAPACITY})`,
    );

    const nodes: string[] = [];
    if (stmt.limit !== null || stmt.offset) {
      nodes.push(`Limit (n=${stmt.limit ?? '∞'}${stmt.offset ? `, offset=${stmt.offset}` : ''})`);
    }
    if (stmt.distinct) nodes.push('Distinct (hash)');
    if (stmt.orderBy.length) {
      const keys = stmt.orderBy.map((o) => `${exprToString(o.expr)} ${o.desc ? 'DESC' : 'ASC'}`).join(', ');
      if (stmt.limit !== null) nodes.push(`Top-N Sort (heap, n=${stmt.limit + stmt.offset}; key: ${keys})`);
      else nodes.push(`Sort (key: ${keys})`);
    }
    const projection = stmt.items
      .map((i) => (i.kind === 'star' ? (i.table ? `${i.table}.*` : '*') : i.alias ? `${exprToString(i.expr)} AS ${i.alias}` : exprToString(i.expr)))
      .join(', ');
    nodes.push(`Projection (${projection})`);
    const aggItems = stmt.items.filter((i) => i.kind === 'expr' && containsAggregate(i.expr));
    if (stmt.having) nodes.push(`Filter (HAVING ${exprToString(stmt.having)})`);
    if (stmt.groupBy.length || aggItems.length) {
      const aggs = aggItems.map((i) => (i.kind === 'expr' ? exprToString(i.expr) : '')).join(', ');
      nodes.push(
        stmt.groupBy.length
          ? `Hash Aggregate (group by: ${stmt.groupBy.map(exprToString).join(', ')}${aggs ? `; ${aggs}` : ''})`
          : `Aggregate (${aggs})`,
      );
    }

    const conjuncts = splitConjuncts(stmt.where);
    const lines2: string[] = [];
    if (!sources.length) {
      nodes.push('Values (1 row, no table access)');
    } else {
      // Assign each WHERE conjunct to the single source it references (pushdown).
      const perSource = new Map<number, Expr[]>();
      const residual: Expr[] = [];
      for (const c of conjuncts) {
        const owners = new Set(collectColumns(c).map((ref) => sourceIndexFor(ref, sources)));
        if (owners.size === 1) {
          const idx = [...owners][0];
          if (idx >= 0) {
            const list = perSource.get(idx) ?? [];
            list.push(c);
            perSource.set(idx, list);
            continue;
          }
        }
        residual.push(c);
      }
      if (residual.length) nodes.push(`Filter (${residual.map(exprToString).join(' AND ')})`);

      const scanLines = (idx: number): string[] => {
        const src = sources[idx];
        const preds = perSource.get(idx) ?? [];
        const access = chooseAccessPath(src, preds, catalog.indexes);
        const label = src.alias !== src.table.name ? `${src.table.name} AS ${src.alias}` : src.table.name;
        const out: string[] = [];
        if (access) {
          out.push(
            `Index Scan on ${label} using ${access.index.name} (${access.index.columns.join(', ')}) — ${access.keyDesc}`,
          );
          if (access.bloom) out.push(`   Bloom filter probe on ${access.index.name} (fpr 0.01) skips absent keys`);
          if (access.remaining.length) {
            out.push(`   Filter Pushdown: ${access.remaining.map(exprToString).join(' AND ')}`);
          }
          out.push(`   est. rows ≈ ${Math.max(1, Math.round(src.table.rows.length * access.selectivity))} of ${src.table.rows.length}`);
        } else {
          out.push(`Seq Scan on ${label} (rows=${src.table.rows.length})`);
          if (preds.length) out.push(`   Filter Pushdown: ${preds.map(exprToString).join(' AND ')}`);
        }
        return out;
      };

      if (!stmt.joins.length) {
        lines2.push(...scanLines(0));
      } else {
        // Left-deep join tree: render the last join at top.
        const renderJoin = (level: number): string[] => {
          if (level < 0) return scanLines(0);
          const join = stmt.joins[level];
          const eq = equiJoinKeys(join.on);
          const header = eq
            ? `${join.type === 'LEFT' ? 'Hash Left Join' : 'Hash Join'} (${exprToString(join.on)})`
            : `${join.type === 'LEFT' ? 'Nested Loop Left Join' : 'Nested Loop Join'} (${exprToString(join.on)})`;
          const buildSide = scanLines(level + 1);
          const probeSide = renderJoin(level - 1);
          const child = (prefix: string, body: string[]): string[] =>
            body.map((l, i) => (i === 0 ? `${prefix}${l}` : `   ${l}`));
          return [
            header,
            ...child(eq ? '├─ probe: ' : '├─ outer: ', probeSide),
            ...child(eq ? '└─ build: ' : '└─ inner: ', buildSide),
          ];
        };
        lines2.push(...renderJoin(stmt.joins.length - 1));
      }
    }

    // Render nodes as an indented tree.
    const tree: string[] = [];
    const all = [...nodes];
    all.forEach((n, depth) => {
      tree.push(`${'   '.repeat(depth)}${depth === 0 ? '→ ' : '└─ '}${n}`);
    });
    const leafDepth = all.length;
    lines2.forEach((l, i) => {
      tree.push(`${'   '.repeat(leafDepth)}${i === 0 ? (leafDepth === 0 ? '→ ' : '└─ ') : '   '}${l}`);
    });
    lines.push(...tree);
    lines.push(`Estimated output: ${result.rows.length} row${result.rows.length === 1 ? '' : 's'} · rows scanned: ${result.scanned}`);

    const out = renderTable(['RustyDB physical plan'], lines.map((l) => [l]));
    return { output: out, kind: 'plan', latencyNs: hit ? 2_500 + 18_000 : 10_900 + 18_000 };
  }
}

/* ------------------------------------------------------------------------ */
/* Planner helpers                                                          */
/* ------------------------------------------------------------------------ */

function validateColumns(e: Expr | null, sources: Source[]): void {
  if (!e) return;
  const probe = bindRow(sources, sources.map(() => null));
  for (const ref of collectColumns(e)) resolveColumn(probe, ref.table, ref.name);
}

function sourceIndexFor(ref: { table: string | null; name: string }, sources: Source[]): number {
  if (ref.table) {
    return sources.findIndex(
      (s) => lower(s.alias) === lower(ref.table as string) || lower(s.table.name) === lower(ref.table as string),
    );
  }
  const matches = sources
    .map((s, i) => (s.table.columns.some((c) => lower(c.name) === lower(ref.name)) ? i : -1))
    .filter((i) => i >= 0);
  return matches.length === 1 ? matches[0] : -1;
}

function equiJoinKeys(on: Expr): boolean {
  return splitConjuncts(on).some(
    (c) => c.kind === 'compare' && c.op === '=' && c.left.kind === 'column' && c.right.kind === 'column',
  );
}

interface AccessPath {
  index: SqlIndex;
  keyDesc: string;
  bloom: boolean;
  remaining: Expr[];
  selectivity: number;
}

/** Pick the best index for a set of single-table predicates (equality prefix + final range). */
function chooseAccessPath(src: Source, preds: Expr[], indexes: SqlIndex[]): AccessPath | null {
  const candidates = indexes.filter((i) => lower(i.table) === lower(src.table.name));
  const simple = preds.map((p) => {
    if (p.kind === 'compare' && p.op !== '!=') {
      if (p.left.kind === 'column' && isConstant(p.right)) return { pred: p, col: lower(p.left.name), op: p.op };
      if (p.right.kind === 'column' && isConstant(p.left)) return { pred: p, col: lower(p.right.name), op: flipOp(p.op) };
    }
    if (p.kind === 'between' && !p.negated && p.expr.kind === 'column') return { pred: p, col: lower(p.expr.name), op: 'between' as const };
    if (p.kind === 'in' && !p.negated && p.expr.kind === 'column') return { pred: p, col: lower(p.expr.name), op: 'in' as const };
    if (p.kind === 'like' && !p.negated && p.expr.kind === 'column' && p.pattern.kind === 'literal' && typeof p.pattern.value === 'string') {
      const prefix = p.pattern.value.split(/[%_]/)[0];
      if (prefix.length && p.pattern.value.startsWith(prefix) && p.pattern.value !== prefix) {
        return { pred: p, col: lower(p.expr.name), op: 'prefix' as const };
      }
    }
    return null;
  });

  let best: AccessPath | null = null;
  let bestScore = 0;
  for (const idx of candidates) {
    const used: Expr[] = [];
    const descs: string[] = [];
    let score = 0;
    let bloom = false;
    let selectivity = 1;
    for (const colName of idx.columns.map(lower)) {
      const eq = simple.find((s) => s && s.col === colName && (s.op === '=' || s.op === 'in'));
      if (eq) {
        used.push(eq.pred);
        descs.push(exprToString(eq.pred));
        score += 10;
        bloom = true;
        selectivity *= eq.op === '=' ? (idx.unique && idx.columns.length === 1 ? 0 : 0.2) : 0.4;
        continue;
      }
      const range = simple.find((s) => s && s.col === colName && s.op !== '=' && s.op !== 'in');
      if (range) {
        used.push(range.pred);
        descs.push(exprToString(range.pred));
        score += 5;
        selectivity *= 0.35;
      }
      break; // equality prefix ends at first non-equality column
    }
    if (score > bestScore) {
      bestScore = score;
      const isPointLookup = idx.unique && used.length === idx.columns.length && descs.every((d) => d.includes(' = '));
      best = {
        index: idx,
        keyDesc: isPointLookup ? `point lookup: ${descs.join(' AND ')}` : `range: ${descs.join(' AND ')}`,
        bloom,
        remaining: preds.filter((p) => !used.includes(p)),
        selectivity: isPointLookup ? 1 / Math.max(1, src.table.rows.length) : Math.max(selectivity, 0.05),
      };
    }
  }
  return best;
}

function isConstant(e: Expr): boolean {
  return collectColumns(e).length === 0 && !containsAggregate(e);
}

function flipOp(op: CompareOp): CompareOp {
  switch (op) {
    case '<':
      return '>';
    case '<=':
      return '>=';
    case '>':
      return '<';
    case '>=':
      return '<=';
    default:
      return op;
  }
}

/* ------------------------------------------------------------------------ */
/* KV helpers                                                               */
/* ------------------------------------------------------------------------ */

function splitKvArgs(input: string): string[] {
  const args: string[] = [];
  let i = 0;
  while (i < input.length) {
    while (i < input.length && /\s/.test(input[i])) i++;
    if (i >= input.length) break;
    const ch = input[i];
    if (ch === '"' || ch === "'") {
      const end = input.indexOf(ch, i + 1);
      if (end === -1) throw new Error('unbalanced quotes in request');
      args.push(input.slice(i + 1, end));
      i = end + 1;
    } else {
      let j = i;
      while (j < input.length && !/\s/.test(input[j])) j++;
      args.push(input.slice(i, j));
      i = j;
    }
  }
  return args;
}

function globToRegex(pattern: string): RegExp {
  let re = '';
  for (const ch of pattern) {
    if (ch === '*') re += '.*';
    else if (ch === '?') re += '.';
    else re += ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`);
}
