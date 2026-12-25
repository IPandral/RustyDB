import { describe, expect, it } from 'vitest';
import { RustyDbSimulator, splitStatements } from './simulator';
import { WIRE_BENCHMARKS, KV_BENCHMARKS, SQL_OPTIMIZATION_BENCHMARKS } from '../data/benchmarks';
import { REST_ENDPOINTS, ENV_VARS, FEATURES, ARCHITECTURE_LAYERS } from '../data/rustydb';
import { formatReleaseDate, parseGitHubRelease } from '../context/ReleaseContext';

describe('RustyDbSimulator — Key-Value Mode', () => {
  it('supports SET, GET, DEL, MSET, MGET, KEYS, and INFO', () => {
    const sim = new RustyDbSimulator();
    const initialCount = sim.getState().kvKeyCount;
    expect(initialCount).toBeGreaterThan(0);

    const setRes = sim.executeKv('SET framework rustydb');
    expect(setRes.status).toBe('ok');
    expect(sim.executeKv('GET framework').output).toContain('rustydb');

    const msetRes = sim.executeKv('MSET k1 v1 k2 v2');
    expect(msetRes.status).toBe('ok');
    expect(sim.kvGet('k1')).toBe('v1');
    expect(sim.kvGet('k2')).toBe('v2');

    const mgetRes = sim.executeKv('MGET k1 k2 missing_key');
    expect(mgetRes.status).toBe('ok');
    expect(mgetRes.output).toContain('v1');
    expect(mgetRes.output).toContain('v2');

    const delRes = sim.executeKv('DEL framework');
    expect(delRes.status).toBe('ok');
    expect(sim.kvGet('framework')).toBeUndefined();

    const infoRes = sim.executeKv('INFO');
    expect(infoRes.status).toBe('ok');
    expect(infoRes.output.toLowerCase()).toContain('keys');
  });
});

describe('RustyDbSimulator — SQL Mode', () => {
  it('executes SELECT with WHERE, ORDER BY, LIMIT, and JOIN + GROUP BY on seeded tables', () => {
    const sim = new RustyDbSimulator();

    const showTables = sim.executeSql('SHOW TABLES');
    expect(showTables.status).toBe('ok');
    expect(showTables.output).toContain('users');
    expect(showTables.output).toContain('orders');

    const filtered = sim.executeSql(
      'SELECT id, name, age FROM users WHERE active = TRUE ORDER BY age DESC LIMIT 2',
    );
    expect(filtered.status).toBe('ok');
    expect(filtered.rowCount).toBe(2);
    expect(filtered.output).toContain('+');

    const joined = sim.executeSql(
      'SELECT users.name, COUNT(*) AS orders, SUM(orders.amount) AS total_spend FROM users INNER JOIN orders ON users.id = orders.user_id GROUP BY users.name ORDER BY total_spend DESC',
    );
    expect(joined.status).toBe('ok');
    expect(joined.rowCount).toBeGreaterThan(0);
    expect(joined.output).toContain('total_spend');
  });

  it('supports CREATE TABLE, INSERT, UPDATE, DELETE, CREATE INDEX, and EXPLAIN', () => {
    const sim = new RustyDbSimulator();

    const createRes = sim.executeSql('CREATE TABLE metrics (id INTEGER PRIMARY KEY, label TEXT NOT NULL, score FLOAT)');
    expect(createRes.status).toBe('ok');

    const insRes = sim.executeSql("INSERT INTO metrics VALUES (1, 'kv_get', 51.6), (2, 'kv_set', 288.3)");
    expect(insRes.status).toBe('ok');

    const idxRes = sim.executeSql('CREATE INDEX idx_metrics_label ON metrics (label)');
    expect(idxRes.status).toBe('ok');
    expect(sim.executeSql('SHOW INDEXES').output).toContain('idx_metrics_label');

    const explainRes = sim.executeSql('EXPLAIN SELECT * FROM metrics WHERE id = 1');
    expect(explainRes.status).toBe('ok');
    expect(explainRes.kind).toBe('plan');

    const updRes = sim.executeSql("UPDATE metrics SET score = 50.0 WHERE id = 1");
    expect(updRes.status).toBe('ok');

    const delRes = sim.executeSql('DELETE FROM metrics WHERE id = 2');
    expect(delRes.status).toBe('ok');
    expect(sim.getTable('metrics')?.rows).toHaveLength(1);
  });

  it('stages transactional writes and cleanly rolls back or commits', () => {
    const sim = new RustyDbSimulator();
    const beforeCount = sim.getTable('users')!.rows.length;

    expect(sim.executeSql('BEGIN').status).toBe('ok');
    expect(sim.inTransaction).toBe(true);

    expect(sim.executeSql("INSERT INTO users VALUES (999, 'StagedUser', 'qa', 27, TRUE)").status).toBe('ok');
    expect(sim.getTable('users')!.rows.length).toBe(beforeCount + 1);

    expect(sim.executeSql('ROLLBACK').status).toBe('ok');
    expect(sim.inTransaction).toBe(false);
    expect(sim.getTable('users')!.rows.length).toBe(beforeCount);

    expect(sim.executeSql('BEGIN').status).toBe('ok');
    expect(sim.executeSql("INSERT INTO users VALUES (1000, 'CommittedUser', 'qa', 29, TRUE)").status).toBe('ok');
    expect(sim.executeSql('COMMIT').status).toBe('ok');
    expect(sim.inTransaction).toBe(false);
    expect(sim.getTable('users')!.rows.length).toBe(beforeCount + 1);

    sim.reset();
    expect(sim.getTable('users')!.rows.length).toBe(beforeCount);
  });

  it('splits multi-statement SQL scripts without breaking string literals', () => {
    const stmts = splitStatements("BEGIN; INSERT INTO users VALUES (1, 'a;b', 'dev', 25, TRUE); COMMIT;");
    expect(stmts).toHaveLength(3);
    expect(stmts[1]).toContain("'a;b'");
  });

  it('executes every Playground quick-demo preset without errors', () => {
    const sim = new RustyDbSimulator();
    const sqlDemos = [
      'SELECT id, name, role, age FROM users WHERE active = TRUE ORDER BY age DESC;',
      'SELECT users.name, COUNT(*) AS orders, SUM(orders.amount) AS total_spend FROM users INNER JOIN orders ON users.id = orders.user_id GROUP BY users.name ORDER BY total_spend DESC;',
      'EXPLAIN SELECT id, name FROM users WHERE id = 2 ORDER BY age DESC LIMIT 5;',
      "BEGIN; INSERT INTO users VALUES (99, 'TempUser', 'guest', 21, TRUE); SELECT id, name FROM users WHERE id = 99; ROLLBACK; SELECT COUNT(*) AS remaining_users FROM users;",
      'CREATE INDEX idx_orders_user_status ON orders (user_id, status); SHOW INDEXES;',
      'DESCRIBE users;',
    ];
    for (const demo of sqlDemos) {
      for (const stmt of splitStatements(demo)) {
        const res = sim.executeSql(stmt);
        expect(res.status, `SQL preset failed: ${stmt} -> ${res.output}`).toBe('ok');
      }
    }

    const kvDemos = [
      'MSET session:99 active region:primary us-east-1 engine:wal crc32',
      'MGET app:name engine:mode user:1 user:2',
      'SET release:latest v1.0.0',
      'GET release:latest',
      'INFO',
      'KEYS',
    ];
    for (const cmd of kvDemos) {
      const res = sim.executeKv(cmd);
      expect(res.status, `KV preset failed: ${cmd} -> ${res.output}`).toBe('ok');
    }
  });
});

describe('Published RustyDB Datasets', () => {
  it('contains all 22 MySQL wire benchmarks with valid positive timings', () => {
    expect(WIRE_BENCHMARKS).toHaveLength(22);
    for (const row of WIRE_BENCHMARKS) {
      expect(row.rustydbMedianMs).toBeGreaterThan(0);
      expect(row.mysqlMedianMs).toBeGreaterThan(0);
      expect(row.ratio).toBeGreaterThan(0);
    }
    expect(KV_BENCHMARKS).toHaveLength(4);
    expect(SQL_OPTIMIZATION_BENCHMARKS.length).toBeGreaterThanOrEqual(12);
  });

  it('contains verified reference metadata counts', () => {
    expect(FEATURES).toHaveLength(6);
    expect(ARCHITECTURE_LAYERS).toHaveLength(6);
    expect(REST_ENDPOINTS).toHaveLength(14);
    expect(ENV_VARS).toHaveLength(13);
  });

  it('parses GitHub release API responses and rejects untrusted URLs', () => {
    const parsed = parseGitHubRelease({
      tag_name: 'v1.2.0',
      name: 'RustyDB 1.2.0',
      published_at: '2027-01-15T12:00:00Z',
      html_url: 'https://github.com/IPandral/RustyDB/releases/tag/v1.2.0',
    });
    expect(parsed).not.toBeNull();
    expect(parsed?.version).toBe('v1.2.0');
    expect(parsed?.name).toBe('RustyDB 1.2.0');
    expect(parsed?.publishedDate).toBe('January 15, 2027');
    expect(parsed?.releaseUrl).toBe('https://github.com/IPandral/RustyDB/releases/tag/v1.2.0');
    expect(parsed?.downloadUrl).toBe('https://github.com/IPandral/RustyDB/releases/latest');
    expect(parsed?.releasesUrl).toBe('https://github.com/IPandral/RustyDB/releases');

    expect(
      parseGitHubRelease({
        tag_name: 'v9.9.9',
        html_url: 'https://evil.example/releases/tag/v9.9.9',
      }),
    ).toBeNull();

    expect(formatReleaseDate('invalid-date', 'Fallback Date')).toBe('Fallback Date');
  });
});
