export const PROJECT_LINKS = {
  repo: 'https://github.com/IPandral/RustyDB',
  releases: 'https://github.com/IPandral/RustyDB/releases',
  downloadLatest: 'https://github.com/IPandral/RustyDB/releases/latest',
  latestReleaseApi: 'https://api.github.com/repos/IPandral/RustyDB/releases/latest',
  releaseV1: 'https://github.com/IPandral/RustyDB/releases/tag/v1.0.0',
  issues: 'https://github.com/IPandral/RustyDB/issues',
  security: 'https://github.com/IPandral/RustyDB/security/advisories/new',
  license: 'https://github.com/IPandral/RustyDB/blob/main/LICENSE',
  dockerWorkflow: 'https://github.com/IPandral/RustyDB/actions/workflows/docker.yml',
  benchmarksCsv: 'https://github.com/IPandral/RustyDB/blob/main/benches/compare/results-0.3.0-beta-2026-06-21.csv',
  readme: 'https://github.com/IPandral/RustyDB#readme',
  author: 'Matthew Revill',
  releaseVersion: 'v1.0.0',
  releaseDate: 'November 21, 2026',
  rustEdition: 'Rust 2024',
  licenseName: 'Apache-2.0',
} as const;

export interface FeatureItem {
  id: string;
  tag: string;
  title: string;
  metric: string;
  description: string;
  highlights: string[];
  accent: 'rust' | 'cyan' | 'emerald' | 'amber';
}

export const FEATURES: FeatureItem[] = [
  {
    id: 'kv-core',
    tag: 'Key-Value Mode',
    title: 'Lock-Free Memory-First KV Core',
    metric: '51.6 ns GET',
    description:
      'Built on DashMap sharded concurrency with Arc<String> zero-copy reads so hot keys stay in RAM without reader-writer lock contention.',
    highlights: [
      'Zero-copy reads via Arc<String> pointer clones',
      'Batch operations: MGET / MSET (get_many, set_many)',
      'Sync crash-safe writes or buffered async flush',
    ],
    accent: 'rust',
  },
  {
    id: 'sql-engine',
    tag: 'SQL Mode',
    title: 'Advanced MySQL-Dialect SQL Engine',
    metric: '10.0× indexed scan',
    description:
      'Full MySQL-syntax parser and rule-based optimizer supporting relational joins, aggregates, subqueries, materialized CTEs, and optimistic serializable transactions.',
    highlights: [
      'Composite B-tree indexes + per-index Bloom filters',
      'Bounded LRU plan cache & reusable scratch buffer pool',
      'PK, UNIQUE, CHECK, RESTRICT FK & atomic ALTER TABLE',
    ],
    accent: 'cyan',
  },
  {
    id: 'mysql-wire',
    tag: 'Port 3307 · TLS',
    title: 'Drop-In MySQL Wire Protocol v10',
    metric: 'Zero custom drivers',
    description:
      'Connect immediately using standard MySQL 8 clients—mysql CLI, Python, Rust, or Node.js—with TLS encryption and caching_sha2_password authentication.',
    highlights: [
      'Binary & text prepared statements with typed params',
      'Per-connection isolated SQL sessions & autocommit control',
      'Reports as 8.0.99-RustyDB for seamless client tooling',
    ],
    accent: 'emerald',
  },
  {
    id: 'rest-api',
    tag: 'Port 8080 · HTTPS',
    title: 'Axum HTTPS REST API',
    metric: '14 JSON endpoints',
    description:
      'Operate both the Key-Value store and SQL engine over clean HTTPS endpoints powered by Tokio and Axum, secured with HTTP Basic Auth and a public /health probe.',
    highlights: [
      'Full KV CRUD, batch MGET/MSET, snapshot & flush endpoints',
      'POST /sql/execute, GET /sql/tables, POST /sql/save',
      'Shared TLS cert chain with the MySQL wire listener',
    ],
    accent: 'cyan',
  },
  {
    id: 'persistence',
    tag: 'Durability & PITR',
    title: 'Crash-Safe WAL & Point-in-Time Recovery',
    metric: 'CRC32 verified',
    description:
      'Every committed transaction and KV mutation is appended to versioned, checksummed write-ahead logs with atomic catalog snapshots and immutable WAL archives.',
    highlights: [
      'Atomic catalog.json snapshots + sql_wal.log & rustydb.wal',
      'Offline advisory-locked backup & composite PITR restore',
      'Dry-run-by-default wal-prune with RFC 3339 timestamps',
    ],
    accent: 'amber',
  },
  {
    id: 'security',
    tag: 'Hardened Deploy',
    title: 'Production Security & Single-Binary Deploy',
    metric: '75/75 tests pass',
    description:
      'Enforces TLS + nonempty credentials on network deployments using tokio-rustls, constant-time subtle comparisons, zeroized secrets, and a non-root Docker image.',
    highlights: [
      'Explicit opt-in loopback mode for unauthenticated local dev',
      'Multi-stage Debian slim Docker image running as UID 1000',
      'Zero external runtime dependencies—embed as a Rust crate',
    ],
    accent: 'rust',
  },
];

export interface ArchLayer {
  id: string;
  label: string;
  subtitle: string;
  portOrDetail: string;
  sourceFile: string;
  sourceUrl: string;
  summary: string;
  details: string[];
}

export const ARCHITECTURE_LAYERS: ArchLayer[] = [
  {
    id: 'clients',
    label: 'Clients & SDKs',
    subtitle: 'mysql CLI · Python · Rust · Node.js · HTTP',
    portOrDetail: 'Embedded or Network',
    sourceFile: 'src/lib.rs',
    sourceUrl: 'https://github.com/IPandral/RustyDB/blob/main/src/lib.rs',
    summary:
      'Use RustyDB embedded in-process via its Rust API (KVStore / SQLDatabase), interactively through the CLI REPL, or over the network from any MySQL 8 client or HTTPS caller.',
    details: [
      'Embedded Rust API with zero network serialization overhead',
      'CLI supports Key-Value REPL (default), SQL REPL (--sql), and Server (--server)',
      'Tested with mysql CLI, mysql-connector-python, PyMySQL, and Rust mysql crate',
    ],
  },
  {
    id: 'wire',
    label: 'MySQL Wire Protocol v10',
    subtitle: 'TCP + tokio-rustls TLS · caching_sha2_password',
    portOrDetail: 'Port 3307',
    sourceFile: 'src/wire/protocol.rs',
    sourceUrl: 'https://github.com/IPandral/RustyDB/blob/main/src/wire/protocol.rs',
    summary:
      'Full MySQL v10 packet framing, TLS upgrade, caching_sha2_password authentication, prepared statement binary encoding, and per-connection transaction state.',
    details: [
      'Handles COM_QUERY, COM_PING, COM_QUIT, COM_INIT_DB, COM_FIELD_LIST',
      'Handles COM_STMT_PREPARE / EXECUTE / RESET / CLOSE / SEND_LONG_DATA',
      'Supports SET @@session.autocommit = OFF with transactional DDL',
    ],
  },
  {
    id: 'http',
    label: 'HTTPS REST API',
    subtitle: 'Axum 0.8 + Tokio + HTTP Basic Auth',
    portOrDetail: 'Port 8080',
    sourceFile: 'src/server.rs',
    sourceUrl: 'https://github.com/IPandral/RustyDB/blob/main/src/server.rs',
    summary:
      'JSON HTTP/HTTPS interface sharing the same TLS identity and credential store as the MySQL wire listener, exposing both KV and SQL engines.',
    details: [
      'Constant-time credential verification with subtle & zeroize',
      'Unauthenticated /health probe for Docker and orchestrator checks',
      'CORS middleware via tower-http and explicit loopback dev opt-in',
    ],
  },
  {
    id: 'planner',
    label: 'SQL Parser, Optimizer & Plan Cache',
    subtitle: 'sqlparser 0.53 · Rule Optimizer · Bounded LRU',
    portOrDetail: '2.5 µs warm lookup',
    sourceFile: 'src/sql/planner.rs',
    sourceUrl: 'https://github.com/IPandral/RustyDB/blob/main/src/sql/planner.rs',
    summary:
      'Parses MySQL-dialect SQL into logical plans, applies algebraic and index optimizations, and caches compiled plans in a bounded LRU cache.',
    details: [
      'Predicate pushdown, projection pruning, and constant folding',
      'Hash-join selection, composite B-tree index selection, and Top-N sorting',
      'Reusable bounded SQL scratch-buffer pool (RUSTYDB_MEMORY_POOL_CAPACITY)',
    ],
  },
  {
    id: 'engines',
    label: 'Dual Storage Engines',
    subtitle: 'DashMap KV Store + Indexed SQL Table Engine',
    portOrDetail: 'Lock-Free RAM',
    sourceFile: 'src/kvstore.rs',
    sourceUrl: 'https://github.com/IPandral/RustyDB/blob/main/src/kvstore.rs',
    summary:
      'Two first-class memory-first engines living side-by-side: a lock-free DashMap KV store and an indexed relational engine with copy-on-write catalog snapshots.',
    details: [
      'Composite B-tree equality-prefix & final-column range scans',
      'Per-index Bloom filters with configurable false-positive rate (default 0.01)',
      'Optimistic serializable transactions with stable row IDs',
    ],
  },
  {
    id: 'persistence',
    label: 'WAL, Atomic Snapshots & PITR',
    subtitle: 'CRC32 Checksums · Advisory Locks · WAL Archives',
    portOrDetail: './rustydb_data',
    sourceFile: 'src/recovery.rs',
    sourceUrl: 'https://github.com/IPandral/RustyDB/blob/main/src/recovery.rs',
    summary:
      'Dual crash-safe persistence combining append-only checksummed WAL files with atomic snapshots and immutable archived segments for point-in-time recovery.',
    details: [
      'KV: rustydb.wal + atomic rustydb.db snapshot',
      'SQL: sql_wal.log + atomic catalog.json snapshot',
      'Offline backup, composite PITR restore (sql:42,kv:108), and dry-run wal-prune',
    ],
  },
];

export interface QuickstartTab {
  id: string;
  label: string;
  language: string;
  filename: string;
  note: string;
  code: string;
}

export const QUICKSTART_TABS: QuickstartTab[] = [
  {
    id: 'source',
    label: 'Build & Run',
    language: 'bash',
    filename: 'terminal',
    note: 'Requires Rust (Edition 2024). Add --features server to enable the HTTPS REST API and MySQL wire protocol.',
    code: `# Clone and build with server + MySQL wire protocol
git clone https://github.com/IPandral/RustyDB.git
cd RustyDB
cargo build --release --features server

# Interactive SQL REPL
cargo run --release -- --sql

# Interactive Key-Value REPL (default)
cargo run --release

# Local loopback server (HTTP :8080 + MySQL :3307)
RUSTYDB_HOST=127.0.0.1 RUSTYDB_ALLOW_UNAUTHENTICATED_LOCAL=1 \\
  cargo run --release --features server -- --server`,
  },
  {
    id: 'docker',
    label: 'Docker',
    language: 'bash',
    filename: 'docker-compose',
    note: 'Mount server.crt and server.key readable by UID 1000 via RUSTYDB_TLS_DIR. Published ports bind to 127.0.0.1 by default.',
    code: `# Configure credentials & TLS directory
export RUSTYDB_USERNAME=admin
export RUSTYDB_PASSWORD="your-strong-secret"
export RUSTYDB_TLS_DIR=./tls

# Build and start RustyDB (HTTPS :8080 + MySQL TLS :3307)
docker compose up -d --build

# Check container health
curl --cacert ./tls/ca.crt https://localhost:8080/health`,
  },
  {
    id: 'mysql-cli',
    label: 'MySQL CLI',
    language: 'bash',
    filename: 'mysql-client.sh',
    note: 'Connect with any MySQL 8 client supporting caching_sha2_password and TLS hostname verification.',
    code: `# Connect over verified TLS on port 3307
mysql -h localhost -P 3307 --protocol=TCP \\
  --ssl-mode=VERIFY_IDENTITY \\
  --ssl-ca=/path/to/ca.crt \\
  -u admin -p

# Run standard MySQL-dialect SQL
mysql> CREATE TABLE users (id INT PRIMARY KEY, name TEXT, age INT);
mysql> INSERT INTO users VALUES (1, 'Alice', 30), (2, 'Bob', 28);
mysql> SELECT id, name FROM users WHERE age >= 28 ORDER BY name;`,
  },
  {
    id: 'python',
    label: 'Python',
    language: 'python',
    filename: 'connect.py',
    note: 'Drop-in compatibility with mysql-connector-python and PyMySQL over port 3307.',
    code: `import os
import mysql.connector

conn = mysql.connector.connect(
    host="localhost",
    port=3307,
    user="admin",
    password=os.environ["RUSTYDB_PASSWORD"],
    ssl_ca="/path/to/ca.crt",
    ssl_verify_cert=True,
    ssl_verify_identity=True,
    use_pure=True,
)
cursor = conn.cursor()
cursor.execute("CREATE TABLE users (id INT PRIMARY KEY, name TEXT, age INT)")
cursor.execute("INSERT INTO users VALUES (1, 'Alice', 30)")
cursor.execute("SELECT id, name, age FROM users")
for row in cursor.fetchall():
    print(row)
conn.close()`,
  },
  {
    id: 'rust-embedded',
    label: 'Rust (Embedded)',
    language: 'rust',
    filename: 'main.rs',
    note: 'Embed KVStore or SQLDatabase directly in-process for sub-microsecond latency.',
    code: `use rustydb::{KVStore, SQLDatabase, ExecutionResult};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    // 1. Lock-free Key-Value Store (51.6 ns median GET)
    let store = KVStore::open("./data")?;
    store.set("session:42".to_string(), "active".to_string())?;
    let val = store.get("session:42")?; // Zero-copy Arc<String>

    // 2. Embedded SQL Engine with crash-safe WAL
    let db = SQLDatabase::open("./sql_data")?;
    db.execute("CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT)");
    db.execute("INSERT INTO users VALUES (1, 'Alice'), (2, 'Bob')");

    if let ExecutionResult::Select(rs) = db.execute("SELECT * FROM users ORDER BY id") {
        println!("{}", rs.to_table_string());
    }
    Ok(())
}`,
  },
  {
    id: 'rest',
    label: 'REST API',
    language: 'bash',
    filename: 'rest-api.sh',
    note: 'Both KV and SQL workloads are available over HTTPS on port 8080 with HTTP Basic Auth.',
    code: `# Store a key (PUT = crash-safe sync, POST = buffered async)
curl -u admin:"$RUSTYDB_PASSWORD" -X PUT https://localhost:8080/kv/greeting \\
  -H "Content-Type: application/json" \\
  -d '{"value": "Hello from RustyDB"}'

# Batch MGET
curl -u admin:"$RUSTYDB_PASSWORD" -X POST https://localhost:8080/kv/mget \\
  -H "Content-Type: application/json" \\
  -d '{"keys": ["greeting", "user:1"]}'

# Execute SQL over REST
curl -u admin:"$RUSTYDB_PASSWORD" -X POST https://localhost:8080/sql/execute \\
  -H "Content-Type: application/json" \\
  -d '{"query": "SELECT * FROM users LIMIT 10"}'`,
  },
  {
    id: 'pitr',
    label: 'Backup & PITR',
    language: 'bash',
    filename: 'admin-ops.sh',
    note: 'Offline advisory-locked administration commands ensure consistent composite recovery across KV and SQL.',
    code: `# Create a combined checksummed backup (data dir must not be active)
cargo run --release -- backup \\
  --data=./rustydb_data \\
  --output=./backups/backup-1

# Point-in-time restore to an exact composite SQL + KV recovery point
cargo run --release -- restore \\
  --backup=./backups/backup-1 \\
  --wal-archive=./rustydb_data/wal_archive \\
  --output=./restored \\
  --target-point=sql:42,kv:108

# Preview WAL archive pruning (dry run by default; add --yes to apply)
cargo run --release -- wal-prune \\
  --data=./rustydb_data \\
  --before=2026-07-01T00:00:00Z`,
  },
];

export interface RestEndpoint {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  path: string;
  group: 'Key-Value' | 'SQL' | 'System';
  auth: boolean;
  description: string;
}

export const REST_ENDPOINTS: RestEndpoint[] = [
  { method: 'GET', path: '/kv/:key', group: 'Key-Value', auth: true, description: 'Get a single value by key' },
  { method: 'PUT', path: '/kv/:key', group: 'Key-Value', auth: true, description: 'Set a value synchronously (crash-safe WAL)' },
  { method: 'POST', path: '/kv/:key', group: 'Key-Value', auth: true, description: 'Set a value asynchronously (buffered, faster)' },
  { method: 'DELETE', path: '/kv/:key', group: 'Key-Value', auth: true, description: 'Delete a key from the store' },
  { method: 'POST', path: '/kv/mget', group: 'Key-Value', auth: true, description: 'Fetch multiple keys in a single batch' },
  { method: 'POST', path: '/kv/mset', group: 'Key-Value', auth: true, description: 'Write multiple key-value pairs in one batch' },
  { method: 'GET', path: '/kv/info', group: 'Key-Value', auth: true, description: 'Return key count and store statistics' },
  { method: 'POST', path: '/kv/clear', group: 'Key-Value', auth: true, description: 'Clear all keys in the KV store' },
  { method: 'POST', path: '/kv/snapshot', group: 'Key-Value', auth: true, description: 'Trigger an atomic KV snapshot to disk' },
  { method: 'POST', path: '/kv/flush', group: 'Key-Value', auth: true, description: 'Flush pending buffered WAL writes' },
  { method: 'POST', path: '/sql/execute', group: 'SQL', auth: true, description: 'Execute a SQL statement and return JSON rows/status' },
  { method: 'GET', path: '/sql/tables', group: 'SQL', auth: true, description: 'List all tables in the SQL catalog' },
  { method: 'POST', path: '/sql/save', group: 'SQL', auth: true, description: 'Checkpoint and persist the SQL catalog to disk' },
  { method: 'GET', path: '/health', group: 'System', auth: false, description: 'Unauthenticated liveness / health check endpoint' },
];

export interface EnvVarItem {
  name: string;
  defaultVal: string;
  category: 'Network' | 'Security' | 'Storage' | 'Tuning';
  description: string;
}

export const ENV_VARS: EnvVarItem[] = [
  { name: 'RUSTYDB_HOST', defaultVal: '0.0.0.0', category: 'Network', description: 'Bind address for HTTP and MySQL listeners' },
  { name: 'RUSTYDB_PORT', defaultVal: '8080', category: 'Network', description: 'HTTP / HTTPS REST API listening port' },
  { name: 'RUSTYDB_WIRE_PORT', defaultVal: '3307', category: 'Network', description: 'MySQL wire protocol v10 TCP port' },
  { name: 'RUSTYDB_USERNAME', defaultVal: '(none)', category: 'Security', description: 'Auth username shared by HTTPS Basic Auth and MySQL wire' },
  { name: 'RUSTYDB_PASSWORD', defaultVal: '(none)', category: 'Security', description: 'Auth password shared by HTTPS Basic Auth and MySQL wire' },
  { name: 'RUSTYDB_TLS_CERT', defaultVal: '(none)', category: 'Security', description: 'PEM certificate chain required for authenticated server mode' },
  { name: 'RUSTYDB_TLS_KEY', defaultVal: '(none)', category: 'Security', description: 'PEM private key paired with RUSTYDB_TLS_CERT' },
  { name: 'RUSTYDB_ALLOW_UNAUTHENTICATED_LOCAL', defaultVal: 'false', category: 'Security', description: 'Explicit opt-in for plain local development on 127.0.0.1 / ::1' },
  { name: 'RUSTYDB_DATA_DIR', defaultVal: './rustydb_data', category: 'Storage', description: 'Directory for WAL files, snapshots, and wal_archive/' },
  { name: 'RUSTYDB_MEMORY_ONLY', defaultVal: 'false', category: 'Storage', description: 'Run purely in RAM without disk writes' },
  { name: 'RUSTYDB_PLAN_CACHE_CAPACITY', defaultVal: '256', category: 'Tuning', description: 'Bounded LRU cache size for parsed & optimized SQL plans' },
  { name: 'RUSTYDB_MEMORY_POOL_CAPACITY', defaultVal: '32', category: 'Tuning', description: 'Reusable SQL scratch buffer pool capacity' },
  { name: 'RUSTYDB_BLOOM_FALSE_POSITIVE_RATE', defaultVal: '0.01', category: 'Tuning', description: 'Target false-positive probability for per-index Bloom filters' },
];

export const SQL_CAPABILITIES = {
  supported: [
    { group: 'DDL & Introspection', items: ['CREATE / DROP TABLE', 'Atomic ALTER TABLE (columns, types, defaults, nullability, constraints)', 'CREATE / DROP INDEX (composite B-tree)', 'DESCRIBE, SHOW TABLES, SHOW INDEXES, EXPLAIN'] },
    { group: 'DML & Upserts', items: ['INSERT, multi-row INSERT, INSERT ... SELECT', 'ON DUPLICATE KEY UPDATE upserts', 'SELECT, UPDATE, DELETE', 'Prepared statements (SET @var, PREPARE, EXECUTE USING, DEALLOCATE)'] },
    { group: 'Queries & Analytics', items: ['INNER, LEFT, and RIGHT JOIN (hash join for equality)', 'COUNT, SUM, AVG, MIN, MAX, GROUP BY, HAVING', 'Scalar, IN, EXISTS & derived-table subqueries', 'Materialized non-recursive CTEs (WITH ...)'] },
    { group: 'Types, Constraints & Txns', items: ['INTEGER/INT, FLOAT/DOUBLE, TEXT/VARCHAR(n), BOOLEAN/BOOL, NULL', 'PRIMARY KEY, NOT NULL, UNIQUE, CHECK, composite FOREIGN KEY ... RESTRICT', 'Three-valued NULL logic, LIKE (% and _), ORDER BY, LIMIT', 'Connection-local optimistic serializable BEGIN, COMMIT, ROLLBACK'] },
  ],
  unsupported: [
    'Correlated and recursive subqueries',
    'Recursive CTEs (WITH RECURSIVE)',
    'Window functions (OVER / PARTITION BY)',
    'LATERAL and FULL OUTER joins',
    'FOREIGN KEY CASCADE actions & constraint renaming',
    'Lossy ALTER TABLE type conversions',
  ],
};

export const ROADMAP_PHASES = [
  {
    phase: 'Phase 1',
    title: 'Core KV Store',
    status: 'Complete' as const,
    items: ['In-memory DashMap concurrent store', 'Thread-safe zero-copy operations', 'Interactive KV CLI REPL', 'Unit & concurrency tests'],
  },
  {
    phase: 'Phase 2',
    title: 'Persistence & Recovery',
    status: 'Complete' as const,
    items: ['Append-only CRC32 write-ahead log (WAL)', 'Background flush & configurable intervals', 'Automatic crash recovery', 'Snapshot compaction & PITR archives'],
  },
  {
    phase: 'Phase 3',
    title: 'SQL Engine',
    status: 'Complete' as const,
    items: ['MySQL-dialect parser & executor', 'Full CRUD, WHERE, LIKE, ORDER BY, LIMIT', 'Schema introspection (SHOW TABLES, DESCRIBE)', 'SQL WAL persistence & --sql CLI mode'],
  },
  {
    phase: 'Phase 4',
    title: 'Server & Networking',
    status: 'Complete' as const,
    items: ['Axum HTTPS REST API (:8080)', 'MySQL wire protocol v10 over TLS (:3307)', 'Basic Auth + caching_sha2_password', 'Docker, Compose & CI/CD pipeline'],
  },
  {
    phase: 'Phase 5',
    title: 'Query & Engine Optimization',
    status: 'Complete' as const,
    items: ['Composite B-tree indexes & range scans', 'Per-index Bloom filters', 'Bounded LRU plan cache & scratch buffer pool', 'Rule-based query optimizer'],
  },
  {
    phase: 'Phase 6',
    title: 'Advanced SQL & v1.0.0',
    status: 'Complete' as const,
    items: ['INNER/LEFT/RIGHT JOIN, CTEs & subqueries', 'Aggregates (COUNT/SUM/AVG/MIN/MAX), GROUP BY, HAVING', 'Serializable transactions & session autocommit', 'PK, UNIQUE, CHECK, RESTRICT FK & Rustls security hardening'],
  },
];
