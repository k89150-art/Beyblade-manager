// Explicit import, never run at startup/build. Only the standalone objective
// competition snapshot may cross this boundary.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';

// D-016: dated snapshots in competition-statistics/ are history. This importer
// never deletes or overwrites one; a new snapshot is created exclusively ('wx').
// Writing the snapshot and the database are two separate file operations, not
// one atomic transaction; every interrupted state is detected on the next run.
const target = 'beyblade_x_database_v1_zhTW.json';
const baselineDirectory = 'competition-statistics';
const lockPath = '.competition-statistics-import.lock';
const SNAPSHOT_NAME = /^beyblade_x_competition_statistics_(\d{4}-\d{2}-\d{2})\.json$/;
// Test-only fault injection. It is honoured only inside a disposable test
// workspace (marker file present, not a Git checkout); anywhere else a set
// variable stops the import before anything is touched.
const FAULTS = new Set(['after-snapshot', 'db-temp-write', 'before-db-rename', 'pause-before-db-rename', 'pause-before-check-verify']);
const TEST_WORKSPACE_MARKER = '.competition-import-test-workspace';
const fault = process.env.COMPETITION_IMPORT_FAULT || '';
if (fault) {
  assert.ok(FAULTS.has(fault), `Unknown COMPETITION_IMPORT_FAULT value: ${fault}`);
  assert.ok(fs.existsSync(TEST_WORKSPACE_MARKER) && !fs.existsSync('.git'), 'COMPETITION_IMPORT_FAULT is set outside a test workspace; unset it. Nothing was imported.');
}
const statsHash = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');

// Only the lock this run created and this run's own temporary file may be
// removed. Snapshot files are never passed here.
function removeOwnFile(file) {
  assert.ok(file === lockPath || (file.endsWith('.tmp') && path.dirname(file) === '.'), `Refusing to remove ${file}`);
  try { fs.unlinkSync(file); } catch (error) { if (error.code !== 'ENOENT') throw error; }
}

// M-6: command line. Usage:
//   node scripts/import-competition-statistics.mjs <snapshot.json>            import
//   node scripts/import-competition-statistics.mjs <snapshot.json> --check    read-only report, writes nothing
//   node scripts/import-competition-statistics.mjs <snapshot.json> --accept-<change> ... \
//     --input-sha256=<from --check> --baseline-sha256=<from --check> --history-sha256=<from --check>
//                                                                             import an acknowledged change
// Every acceptance flag releases exactly one kind of legitimate difference to
// the bound baseline; there is no flag that skips validation. Unknown or
// repeated arguments stop the run before anything is read or locked.
const ACCEPTANCE_FLAGS = Object.freeze({
  '--accept-count-decrease': 'count-decrease',
  '--accept-total-decrease': 'total-decrease',
  '--accept-part-removal': 'part-removal',
  '--accept-source-page-removal': 'source-page-removal',
  '--accept-name-catalog-change': 'name-catalog-change',
  '--accept-coverage-change': 'coverage-change'
});
const ACCEPTANCE_FLAG_FOR = Object.fromEntries(Object.entries(ACCEPTANCE_FLAGS).map(([flag, change]) => [change, flag]));
const SHA256_HEX = /^[0-9a-f]{64}$/;
function parseArguments(argv) {
  const parsed = {input: null, check: false, accept: new Set(), inputSha256: null, baselineSha256: null, historySha256: null};
  const seen = new Set();
  for (const argument of argv) {
    if (!argument.startsWith('-')) {
      assert.equal(parsed.input, null, `Only one input file may be given (extra: ${argument}). Nothing was imported.`);
      parsed.input = argument;
      continue;
    }
    const [name, value] = argument.includes('=') ? [argument.slice(0, argument.indexOf('=')), argument.slice(argument.indexOf('=') + 1)] : [argument, null];
    assert.ok(!seen.has(name), `Argument ${name} was given more than once. Nothing was imported.`);
    seen.add(name);
    if (name === '--check' && value === null) parsed.check = true;
    else if (name in ACCEPTANCE_FLAGS && value === null) parsed.accept.add(ACCEPTANCE_FLAGS[name]);
    else if (name === '--input-sha256' && SHA256_HEX.test(value ?? '')) parsed.inputSha256 = value;
    else if (name === '--baseline-sha256' && SHA256_HEX.test(value ?? '')) parsed.baselineSha256 = value;
    else if (name === '--history-sha256' && SHA256_HEX.test(value ?? '')) parsed.historySha256 = value;
    else throw new Error(`Unknown or malformed argument: ${argument}. Nothing was imported.`);
  }
  assert.ok(parsed.input, 'Pass the latest cumulative JSON path');
  if (parsed.accept.size) {
    assert.ok(parsed.inputSha256 && parsed.baselineSha256 && parsed.historySha256, 'Acceptance flags must be bound with --input-sha256, --baseline-sha256 and --history-sha256 taken from --check. Nothing was imported.');
  } else {
    assert.ok(!parsed.inputSha256 && !parsed.baselineSha256 && !parsed.historySha256, '--input-sha256/--baseline-sha256/--history-sha256 are only used together with an acceptance flag. Nothing was imported.');
  }
  return parsed;
}
// ===== M-6 layer 1: specification and internal consistency =====
// Compatible values are the ones the seven history snapshots and the display
// contract (competition-stats-data.js) actually use; anything else is a source
// specification change that needs its own review, not an acceptance flag.
const SPEC = Object.freeze({
  metadataSchemaVersions: new Set(['competition-statistics-only-v1']),
  statisticsSchemaVersions: new Set(['1.0']),
  displayStatuses: new Set(['latest_successful_snapshot']),
  metaBeysScopes: new Set(['all_time', 'all_time_complete_combos']),
  completeComboScope: 'all_time_complete_combos',
  beywatchScopes: new Set(['all_time_world_all_rulesets_all_formats']),
  statusesWithStatistics: new Set(['ranked', 'unranked_or_insufficient_sample']),
  statusesWithoutStatistics: new Set(['no_data', 'no_statistics', 'no_available_competition_statistics']),
  identityStatuses: new Set(['exact', 'alias_exact', 'unmatched', 'ambiguous']),
  catalogStatuses: new Set(['exact', 'alias_exact', 'model_verified_alias', 'user_confirmed', 'user_confirmed_alias', 'unmatched', 'ambiguous_requires_model']),
  categoryRowValues: {blades: ['blade'], ratchets: ['ratchet'], bits: ['bit'], assistBlades: ['assistBlade', 'assist_blade']},
  definitionKeys: ['partPopularity', 'usage', 'pickPercent', 'firstRate', 'topCuts'],
  sourceSeparation: {metaBeysAndBeywatchCombined: false, percentagesAveragedOrAdded: false, stockComboWeight: 0, japanAndGlobalSeparated: true},
  hosts: {metaBeys: 'www.metabeys.com', beywatch: 'beywatch.gg'}
});
const CONFIRMED_CATALOG_STATUSES = new Set(['exact', 'alias_exact', 'model_verified_alias', 'user_confirmed', 'user_confirmed_alias']);
// Same key rules as tests/retirement.test.mjs; only the source-provided rank of
// the objective snapshot rows may use the name "rank".
const FORBIDDEN_KEY = /^(?:tier|metaTier|independentTier|comboTier|tierScore|score|scores|comboScore|synergy|synergyScore|attack|stamina|defense|balance|role|roleTags|roles|primaryRoles|rank|displayOrder|confidence|metaConfidence|monthlyTier|monthlyWeightedRank|monthlyWeightedScore|recentWeightedRank|recentTwoWeekRank|bestWith|analysisRules|displayRules|priorityRules|independentEvaluation|independentEvaluationCoverage|routes|stockBonus|stock_bonus|stockRelationshipBonus|contextualPriority|roleConsistency|comboDeduplication|userOptInRequired|allowedRecommendationModes|autoFallbackEligible|autoRecommendationEligible|one_hit_specialist|low_height_attack_specialist)$/i;
const FORBIDDEN_KEY_PART = /recommend|synergy|fallback|contextual|speciali[sz]ed|hardExcludedGeneric|genericRecommendation/i;
const ALLOWED_RANK_PATH = /^\.competitionStatistics\.(metaBeys\.categories\.(blades|ratchets|bits|assistBlades)|beywatch\.blades)\[\d+\]\.rank$/;
const PERCENT_TEXT = /^\d{1,3}(?:\.\d+)?%$/;
const COUNT_TEXT = /^(?:\d{1,3}(?:,\d{3})+|\d+)$/;
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY = 86400000;

const isCount = value => Number.isSafeInteger(value) && value >= 0;
const percentValue = value => typeof value === 'string' && PERCENT_TEXT.test(value) && Number(value.slice(0, -1)) <= 100;
const decimals = value => {
  const text = String(value);
  if (!/^\d+(?:\.\d+)?$/.test(text)) return null;
  return text.includes('.') ? text.split('.')[1].length : 0;
};

const options = parseArguments(process.argv.slice(2));
// Filled while validating; printed by --check.
const report = {mode: options.check ? 'check' : 'import', inputFile: options.input, errors: [], requiredAcceptances: []};
const observed = {};

if (options.check) {
  runCheck();
} else {
  let lockFd;
  try {
    lockFd = fs.openSync(lockPath, 'wx');
  } catch (error) {
    if (error.code === 'EEXIST') {
      throw new Error(`Another competition import is running or was interrupted (${lockPath} exists). Confirm no import is running, check ${baselineDirectory}/ and ${target}, then remove the lock manually.`);
    }
    throw error;
  }
  fs.writeSync(lockFd, JSON.stringify({pid: process.pid, startedAt: new Date().toISOString()}));
  fs.closeSync(lockFd);
  try {
    run();
  } finally {
    removeOwnFile(lockPath);
  }
}

function run() {
const input = options.input;
assert.ok(input, 'Pass the latest cumulative JSON path');
const inputBytes = fs.readFileSync(input);
observed.inputBytes = inputBytes;
report.inputSha256 = crypto.createHash('sha256').update(inputBytes).digest('hex');
const incoming = JSON.parse(inputBytes.toString('utf8'));
const dbRawBefore = fs.readFileSync(target, 'utf8');
observed.dbRaw = dbRawBefore;
const db = JSON.parse(dbRawBefore);
const stats = incoming.competitionStatistics;
assert.equal(incoming.metadata?.contentScope, 'objective-competition-statistics-only', 'Input is not the objective-only competition baseline');
assert.ok(stats?.metaBeys?.categories && Array.isArray(stats?.beywatch?.blades), 'Missing competitionStatistics');
const timestamp = value => {
  const parsed = Date.parse(value ?? '');
  return Number.isFinite(parsed) ? parsed : null;
};
const assertNotOlder = (currentValue, incomingValue, label) => {
  const currentTime = timestamp(currentValue);
  const incomingTime = timestamp(incomingValue);
  if (currentTime !== null) {
    assert.notEqual(incomingTime, null, `${label} is missing while the current database has ${currentValue}`);
    assert.ok(incomingTime >= currentTime, `${label} regressed from ${currentValue} to ${incomingValue}`);
  }
};
assertNotOlder(db.competitionStatistics?.capturedAt, stats.capturedAt, 'competition snapshot date');
assertNotOlder(db.competitionStatistics?.metaBeys?.capturedAt, stats.metaBeys.capturedAt, 'MetaBeys capturedAt');
assertNotOlder(db.competitionStatistics?.beywatch?.sourceUpdatedAt, stats.beywatch.sourceUpdatedAt, 'Beywatch sourceUpdatedAt');
report.dates = {
  generatedAt: incoming.metadata?.generatedAt ?? null,
  capturedAt: stats.capturedAt ?? null,
  metaBeysCapturedAt: stats.metaBeys.capturedAt ?? null,
  beywatchSourceUpdatedAt: stats.beywatch.sourceUpdatedAt ?? null,
  baseline: {
    capturedAt: db.competitionStatistics?.capturedAt ?? null,
    metaBeysCapturedAt: db.competitionStatistics?.metaBeys?.capturedAt ?? null,
    beywatchSourceUpdatedAt: db.competitionStatistics?.beywatch?.sourceUpdatedAt ?? null
  }
};
// M-6 layer 1: specification and internal consistency of the input itself.
// None of these failures can be released by an acceptance flag.
validateInput(incoming);
const pages = stats.beywatch.blades;
const pageUrls = pages.map(item => item.url);
assert.equal(new Set(pageUrls).size, pages.length, 'Beywatch page URLs must be unique');
assert.equal(new Set(pages.map(item => item.name)).size, pages.length, 'Beywatch identities must be unique');
const priorPagesByUrl = new Map((db.competitionStatistics?.beywatch?.blades ?? []).map(item => [item.url, item]));
for (const page of pages) {
  const prior = priorPagesByUrl.get(page.url);
  if (prior?.canonicalId && prior.identityMatchStatus === 'exact') {
    assert.equal(page.canonicalId, prior.canonicalId, `canonicalId regressed for ${page.name}`);
    assert.equal(page.identityMatchStatus, 'exact', `identity match regressed for ${page.name}`);
    assert.equal(page.displayNameZh, prior.displayNameZh, `confirmed Chinese name regressed for ${page.name}`);
  }
}
for (const page of pages) {
  const comboNames = page.combos.map(item => item.combo);
  assert.equal(new Set(comboNames).size, comboNames.length, `Duplicate combo in ${page.name}`);
}
const preservedBefore = structuredClone(db);
delete preservedBefore.competitionStatistics;
delete preservedBefore.competitionStatisticsImport;
// R-2: a version is identified by the SHA-256 of JSON.stringify(competitionStatistics),
// the same value stored in competitionStatisticsImport.sha256. Bytes on disk
// (line endings) and filenames do not decide whether two versions are equal.
const snapshotSha256 = statsHash(stats);
// R-3: the filename date is the completion date in metadata.generatedAt.
const sourceFileName = path.basename(input);
const sourceMatch = SNAPSHOT_NAME.exec(sourceFileName);
assert.ok(sourceMatch, 'Baseline filename must use its completion date');
const sourceDate = sourceMatch[1];
assert.equal(incoming.metadata?.generatedAt, sourceDate, 'Baseline filename date must equal metadata.generatedAt');

// Every file in the history directory must be a readable dated snapshot; a
// damaged or unexpected file stops the import before anything is written.
const history = fs.existsSync(baselineDirectory)
  ? fs.readdirSync(baselineDirectory).sort().map(name => {
    const match = SNAPSHOT_NAME.exec(name);
    assert.ok(match, `Unexpected file in ${baselineDirectory}/: ${name}. The history directory may only contain dated snapshots; check it manually.`);
    const file = path.join(baselineDirectory, name);
    let snapshot;
    try {
      snapshot = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (error) {
      throw new Error(`History snapshot ${file} is damaged or unreadable: ${error.message}`);
    }
    assert.equal(snapshot?.metadata?.contentScope, 'objective-competition-statistics-only', `History snapshot ${file} is not an objective competition snapshot`);
    assert.equal(snapshot.metadata.generatedAt, match[1], `History snapshot ${file} filename date does not match metadata.generatedAt`);
    assert.ok(snapshot.competitionStatistics && typeof snapshot.competitionStatistics === 'object', `History snapshot ${file} has no competitionStatistics`);
    return {name, date: match[1], file, sha256: statsHash(snapshot.competitionStatistics), documentSha256: statsHash(snapshot)};
  })
  : [];
const latest = history.at(-1) ?? null;
observed.historyNames = history.map(entry => entry.name);
// Content fingerprints of every snapshot this run read, re-checked before a --check result is reported.
observed.history = history.map(entry => ({file: entry.file, documentSha256: entry.documentSha256}));

// The database must point at a snapshot whose content it still holds.
const recorded = db.competitionStatisticsImport ?? null;
let dbEntry = null;
if (recorded) {
  const dbSha256 = statsHash(db.competitionStatistics);
  assert.equal(dbSha256, recorded.sha256, `${target} competitionStatistics no longer matches competitionStatisticsImport.sha256; check it manually`);
  dbEntry = history.find(entry => `${baselineDirectory}/${entry.name}` === recorded.baselineFile) ?? null;
  assert.ok(dbEntry, `${target} refers to ${recorded.baselineFile}, which is missing from ${baselineDirectory}/`);
  assert.equal(dbEntry.sha256, dbSha256, `${dbEntry.file} does not match the statistics recorded in ${target} (hash mismatch)`);
} else {
  assert.ok(history.length <= 1, `${target} has no competitionStatisticsImport record while ${baselineDirectory}/ already holds ${history.length} snapshots; check it manually`);
}
const dbAtLatest = !latest || dbEntry?.name === latest.name;
// The comparison baseline is the database statistics, trusted only after the
// binding checks above; its SHA-256 is the value acceptances are bound to.
report.baselineSha256 = recorded ? statsHash(db.competitionStatistics) : null;
report.baselineSnapshot = dbEntry ? `${baselineDirectory}/${dbEntry.name}` : null;

// R-4 / R-6: decide what this run does before writing anything.
const equalContent = history.find(entry => entry.sha256 === snapshotSha256) ?? null;
const sameName = history.find(entry => entry.name === sourceFileName) ?? null;
let outcome;
if (equalContent) {
  if (equalContent.name !== latest.name) {
    throw new Error(`Input equals the older snapshot ${equalContent.file}, not the latest ${latest.file}. Refusing to roll the database back; check the source manually.`);
  }
  if (dbAtLatest) {
    // Same content again: nothing is written, not even time fields.
    assert.equal(options.accept.size, 0, 'Acceptance flags were given, but the input equals the current snapshot and nothing needs acceptance. Nothing was imported.');
    if (options.check) return finishCheck('unchanged');
    console.log(JSON.stringify({changed: false, retainedBaseline: path.join(baselineDirectory, latest.name), sha256: snapshotSha256}, null, 2));
    return;
  }
  // R-6: an earlier run created this snapshot and stopped before updating the
  // database. Finish only if the state is exactly that one.
  const previous = history.at(-2) ?? null;
  assert.equal(equalContent.name, sourceFileName, `Recovery requires the same snapshot filename as ${equalContent.name}`);
  assert.equal(equalContent.documentSha256, statsHash(incoming), `Recovery requires ${equalContent.file} to equal the input exactly`);
  assert.ok(previous ? dbEntry?.name === previous.name : !recorded, `${target} is at ${dbEntry?.name ?? 'no snapshot'}, not the snapshot right before ${latest.name}; check it manually`);
  outcome = 'recovered';
} else {
  if (sameName) {
    throw new Error(`${sameName.file} already exists with different content (existing ${sameName.sha256}, input ${snapshotSha256}). Refusing to overwrite a history snapshot.`);
  }
  assert.ok(dbAtLatest, `${target} is at ${dbEntry?.name ?? 'no snapshot'} but the latest snapshot is ${latest?.name}; finish or check that import first`);
  if (latest) assert.ok(sourceDate > latest.date, `Snapshot date ${sourceDate} is not newer than the latest snapshot ${latest.date}`);
  outcome = 'created';
}

// M-6 layer 2: differences to the bound baseline and protection of every
// identity confirmed in the verified history up to that baseline. A recovery
// compares against the same baseline the interrupted run used, so the same
// acceptances (bound to the same hashes) apply again.
const corpus = loadComparisonCorpus(history, dbEntry);
const comparison = compareWithHistory(stats, corpus);
Object.assign(report, comparison.report);
// The verified history the identity comparison actually used (snapshots up to
// the bound baseline; a pending recovery snapshot is never part of it).
report.historySha256 = corpus.length ? statsHash(corpus.map(entry => [entry.name, entry.sha256])) : null;
report.requiredAcceptances = [...comparison.required.keys()].map(change => ({flag: ACCEPTANCE_FLAG_FOR[change], details: comparison.required.get(change)}));
if (comparison.identityErrors.length) {
  throw Object.assign(new Error(`Confirmed identity protection failed; no acceptance flag can release this:\n- ${comparison.identityErrors.join('\n- ')}`), {problems: comparison.identityErrors});
}
if (options.accept.size) {
  // Acceptances are bound to the exact input bytes and the exact baseline that
  // --check reported, re-read here (inside the import lock).
  assert.equal(report.inputSha256, options.inputSha256, `Input file changed since --check (input SHA-256 ${report.inputSha256}); run --check again. Nothing was imported.`);
  assert.equal(report.baselineSha256, options.baselineSha256, `Comparison baseline changed since --check (baseline SHA-256 ${report.baselineSha256}); run --check again. Nothing was imported.`);
  assert.equal(report.historySha256, options.historySha256, `Comparison history changed since --check (history SHA-256 ${report.historySha256}); run --check again. Nothing was imported.`);
  const unneeded = [...options.accept].filter(change => !comparison.required.has(change));
  assert.equal(unneeded.length, 0, `Acceptance not needed for this input: ${unneeded.map(change => ACCEPTANCE_FLAG_FOR[change]).join(', ')}. Pass only the acceptances --check lists. Nothing was imported.`);
}
const missing = [...comparison.required.keys()].filter(change => !options.accept.has(change));
if (missing.length && !options.check) {
  throw new Error(`This input needs an explicit acceptance; run --check and review:\n${missing.map(change => `- ${ACCEPTANCE_FLAG_FOR[change]}: ${comparison.required.get(change).join('; ')}`).join('\n')}\nNothing was imported.`);
}
if (options.check) return finishCheck(missing.length ? 'requires-acceptance' : outcome);

db.competitionStatistics = stats; // Exact source snapshot, not a computed derivative.
db.competitionStatisticsImport = {
  capturedAt: stats.capturedAt,
  sha256: snapshotSha256,
  sourceFileName,
  baselineFile: `${baselineDirectory}/${sourceFileName}`
};
const preservedAfter = structuredClone(db);
delete preservedAfter.competitionStatistics;
delete preservedAfter.competitionStatisticsImport;
assert.deepEqual(preservedAfter, preservedBefore, 'Import changed non-competition data');

// WRITE PHASE. Everything above only reads and validates.
const baselineTarget = path.join(baselineDirectory, sourceFileName);
if (outcome === 'created') {
  fs.mkdirSync(baselineDirectory, {recursive: true});
  // R-5: exclusive create; an existing file is never replaced.
  fs.writeFileSync(baselineTarget, JSON.stringify(incoming, null, 2) + '\n', {flag: 'wx'});
  assert.equal(statsHash(JSON.parse(fs.readFileSync(baselineTarget, 'utf8'))), statsHash(incoming), `${baselineTarget} read-back does not match the input`);
}
if (fault === 'after-snapshot') throw new Error('Injected fault: after-snapshot');
// The temporary database file lives next to the database, never in the history
// directory, and its .tmp name cannot match a snapshot filename.
const tempPath = `${target}.import-${process.pid}.tmp`;
try {
  if (fault === 'db-temp-write') throw new Error('Injected fault: db-temp-write');
  fs.writeFileSync(tempPath, JSON.stringify(db, null, 2) + '\n', {flag: 'wx'});
  if (fault === 'before-db-rename') throw new Error('Injected fault: before-db-rename');
  if (fault === 'pause-before-db-rename') Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 3000);
  assert.equal(fs.readFileSync(target, 'utf8'), dbRawBefore, `${target} was changed by another process during this import; not overwriting it`);
  fs.renameSync(tempPath, target);
} catch (error) {
  removeOwnFile(tempPath);
  error.message += `\n${baselineTarget} is kept; ${target} was not updated. Fix the cause and re-run the same import to finish.`;
  throw error;
}
console.log(JSON.stringify({outcome, changed: true, baselineTarget, metaBeys: stats.metaBeys.collectionTotals, beywatch: stats.beywatch.collectionTotals, ...db.competitionStatisticsImport}, null, 2));
}

// ===== M-6 --check: the same run() up to the write phase, without the lock. =====
function finishCheck(outcome) {
  report.expectedOutcome = outcome;
}
function runCheck() {
  // A running or interrupted import makes every reading unreliable.
  const lockedAtStart = fs.existsSync(lockPath);
  try {
    if (lockedAtStart) throw new Error(`${lockPath} exists: an import is running or was interrupted. This check is not valid.`);
    run();
  } catch (error) {
    report.expectedOutcome = 'rejected';
    report.errors = error.problems ?? [error.message];
  }
  // The result is only valid if nothing it read changed while it was read.
  if (fault === 'pause-before-check-verify') Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 3000);
  const unstable = [];
  if (!lockedAtStart && fs.existsSync(lockPath)) unstable.push(`${lockPath} appeared during the check`);
  if (observed.inputBytes && !safeRead(options.input)?.equals(observed.inputBytes)) unstable.push('the input file changed during the check');
  if (observed.dbRaw !== undefined && safeRead(target)?.toString('utf8') !== observed.dbRaw) unstable.push(`${target} changed during the check`);
  if (observed.historyNames && JSON.stringify(fs.existsSync(baselineDirectory) ? fs.readdirSync(baselineDirectory).sort() : []) !== JSON.stringify(observed.historyNames)) unstable.push(`${baselineDirectory}/ changed during the check`);
  for (const {file, documentSha256} of observed.history ?? []) {
    let now = null;
    try { now = statsHash(JSON.parse(fs.readFileSync(file, 'utf8'))); } catch {}
    if (now !== documentSha256) unstable.push(`${file} changed, disappeared or became unreadable during the check`);
  }
  if (unstable.length) {
    report.expectedOutcome = 'unstable';
    report.errors.push(...unstable.map(item => `Baseline not stable: ${item}; this check result is not valid, run it again.`));
  }
  report.valid = report.expectedOutcome !== 'rejected' && report.expectedOutcome !== 'unstable';
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = ['created', 'recovered', 'unchanged'].includes(report.expectedOutcome) ? 0 : 1;
}
function safeRead(file) {
  try { return fs.readFileSync(file); } catch { return null; }
}

function validDate(value) {
  if (typeof value !== 'string') return false;
  const match = DATE_ONLY.exec(value);
  if (match) {
    const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    return date.toISOString().slice(0, 10) === value;
  }
  return /^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value));
}
// https only, exact host (no suffix or substring matching); query strings are free.
function allowedSourceUrl(value, host, pathPrefix = '/') {
  if (typeof value !== 'string') return false;
  let url;
  try { url = new URL(value); } catch { return false; }
  return url.protocol === 'https:' && url.hostname === host && url.port === '' && url.username === '' && url.password === '' && url.pathname.startsWith(pathPrefix);
}
function validateInput(incoming) {
  const problems = [];
  const check = (condition, message) => { if (!condition) problems.push(message); };
  const meta = incoming.metadata;
  const stats = incoming.competitionStatistics;
  check(incoming && typeof incoming === 'object' && Object.keys(incoming).every(key => ['metadata', 'competitionStatistics'].includes(key)), 'Input may only contain metadata and competitionStatistics');

  // Forbidden analysis fields, anywhere in the document (keys only, so notes and
  // names are never matched as text).
  const walk = (value, location) => {
    if (Array.isArray(value)) return value.forEach((item, index) => walk(item, `${location}[${index}]`));
    if (value && typeof value === 'object') for (const [key, item] of Object.entries(value)) {
      const keyPath = `${location}.${key}`;
      if (!(key === 'rank' && ALLOWED_RANK_PATH.test(keyPath)) && (FORBIDDEN_KEY.test(key) || FORBIDDEN_KEY_PART.test(key))) problems.push(`Forbidden field ${keyPath}`);
      walk(item, keyPath);
    }
  };
  walk(incoming, '');

  // Metadata.
  check(typeof meta?.name === 'string' && meta.name.trim(), 'metadata.name is required');
  check(typeof meta?.language === 'string' && meta.language.trim(), 'metadata.language is required');
  check(SPEC.metadataSchemaVersions.has(meta?.schemaVersion), `Unsupported metadata.schemaVersion ${meta?.schemaVersion}`);
  check(DATE_ONLY.test(meta?.generatedAt ?? '') && validDate(meta.generatedAt), `metadata.generatedAt must be a valid YYYY-MM-DD date (got ${meta?.generatedAt})`);
  check(meta?.notes === undefined || (Array.isArray(meta.notes) && meta.notes.every(note => typeof note === 'string')), 'metadata.notes must be a list of strings');
  const generatedAt = validDate(meta?.generatedAt) ? Date.parse(meta.generatedAt) : null;
  const notAfterGeneration = (value, label) => {
    check(validDate(value), `${label} must be a valid date (got ${value})`);
    if (generatedAt !== null && validDate(value)) check(Date.parse(value) < generatedAt + DAY, `${label} ${value} is after metadata.generatedAt ${meta.generatedAt}`);
  };

  // Snapshot-level contract.
  check(SPEC.statisticsSchemaVersions.has(stats.schemaVersion), `Unsupported competitionStatistics.schemaVersion ${stats.schemaVersion}`);
  check(SPEC.displayStatuses.has(stats.displayStatus), `Unknown competitionStatistics.displayStatus ${stats.displayStatus}`);
  notAfterGeneration(stats.capturedAt, 'competitionStatistics.capturedAt');
  check(stats.definitions && SPEC.definitionKeys.every(key => typeof stats.definitions[key] === 'string' && stats.definitions[key].trim()), 'competitionStatistics.definitions must keep the source definitions');
  check(JSON.stringify(stats.sourceSeparation) === JSON.stringify(SPEC.sourceSeparation), 'competitionStatistics.sourceSeparation must keep MetaBeys and Beywatch separate (no combined or averaged percentages)');
  check(Array.isArray(stats.sourceLimits) && stats.sourceLimits.every(item => typeof item === 'string'), 'competitionStatistics.sourceLimits must be a list of strings');
  const identityReport = stats.identityReport;
  check(isCount(identityReport?.exactMatches) && isCount(identityReport?.unresolvedCount) && Array.isArray(identityReport?.unresolved) && identityReport.unresolvedCount === identityReport.unresolved.length, 'identityReport must have counts and unresolvedCount equal to its unresolved list');
  const catalog = stats.nameCatalog;
  check(catalog && typeof catalog === 'object' && isCount(catalog.unresolvedCount) && Array.isArray(catalog.unresolved) && catalog.unresolvedCount === catalog.unresolved.length, 'nameCatalog must have unresolvedCount equal to its unresolved list');
  check(catalog?.matchCounts && Object.values(catalog.matchCounts).every(isCount), 'nameCatalog.matchCounts must be counts');

  // Identity fields shared by MetaBeys rows and Beywatch pages.
  const identity = (row, label) => {
    check(SPEC.identityStatuses.has(row.identityMatchStatus), `${label}: unknown identityMatchStatus ${row.identityMatchStatus}`);
    check(row.catalogMatchStatus === undefined || SPEC.catalogStatuses.has(row.catalogMatchStatus), `${label}: unknown catalogMatchStatus ${row.catalogMatchStatus}`);
    if (row.identityMatchStatus === 'exact') check(typeof row.canonicalId === 'string' && row.canonicalId.trim(), `${label}: exact identity without canonicalId`);
    check(row.canonicalId === undefined || row.canonicalId === null || typeof row.canonicalId === 'string', `${label}: canonicalId must be a string or null`);
    check(row.displayNameZh === undefined || row.displayNameZh === null || typeof row.displayNameZh === 'string', `${label}: displayNameZh must be a string or null`);
    for (const key of ['catalogModels', 'catalogRecordIds']) check(row[key] === undefined || (Array.isArray(row[key]) && row[key].every(item => typeof item === 'string')), `${label}: ${key} must be a list of strings`);
  };

  // MetaBeys: the four Part Popularity categories.
  const metaBeys = stats.metaBeys;
  check(SPEC.metaBeysScopes.has(metaBeys.scope), `Unknown MetaBeys scope ${metaBeys.scope}`);
  check(allowedSourceUrl(metaBeys.sourceUrl, SPEC.hosts.metaBeys), `MetaBeys sourceUrl ${metaBeys.sourceUrl} is not an allowed MetaBeys address`);
  if (metaBeys.capturedAt !== undefined) notAfterGeneration(metaBeys.capturedAt, 'MetaBeys capturedAt');
  check(metaBeys.sourceUpdatedAt === undefined || metaBeys.sourceUpdatedAt === null || validDate(metaBeys.sourceUpdatedAt), 'MetaBeys sourceUpdatedAt must be null or a date');
  check(JSON.stringify(Object.keys(metaBeys.categories)) === JSON.stringify(Object.keys(SPEC.categoryRowValues)), `MetaBeys categories must be exactly ${Object.keys(SPEC.categoryRowValues).join(', ')}`);
  const sums = {};
  for (const category of Object.keys(SPEC.categoryRowValues)) {
    const rows = metaBeys.categories[category];
    if (!Array.isArray(rows) || !rows.length) { problems.push(`MetaBeys ${category} is missing or empty`); continue; }
    check(metaBeys.collectionTotals?.[category] === rows.length, `MetaBeys ${category}: ${rows.length} rows but collectionTotals declares ${metaBeys.collectionTotals?.[category]}`);
    const names = new Set();
    let total = 0;
    rows.forEach((row, index) => {
      const label = `MetaBeys ${category}[${index}] ${row?.sourcePartName}`;
      check(row.rank === index + 1, `${label}: rank ${row.rank}, expected ${index + 1} (ranks are 1..n in order)`);
      check(typeof row.sourcePartName === 'string' && row.sourcePartName.trim(), `${label}: sourcePartName is required`);
      check(!names.has(row.sourcePartName), `${label}: duplicate part in ${category}`);
      names.add(row.sourcePartName);
      check(SPEC.categoryRowValues[category].includes(row.category), `${label}: category ${row.category} does not belong to ${category}`);
      check(row.source === 'MetaBeys', `${label}: source ${row.source} is not MetaBeys`);
      check(allowedSourceUrl(row.sourceUrl, SPEC.hosts.metaBeys), `${label}: sourceUrl ${row.sourceUrl} is not an allowed MetaBeys address`);
      check(row.sourceScope === metaBeys.scope, `${label}: sourceScope ${row.sourceScope} differs from MetaBeys scope ${metaBeys.scope}`);
      notAfterGeneration(row.capturedAt, `${label}: capturedAt`);
      check(row.sourceUpdatedAt === null || row.sourceUpdatedAt === undefined || validDate(row.sourceUpdatedAt), `${label}: sourceUpdatedAt must be null or a date`);
      for (const key of ['appearances', 'uniqueEvents', 'uniquePlayers']) check(isCount(row[key]), `${label}: ${key} must be a non-negative integer`);
      check(!(row.uniqueEvents > row.appearances) && !(row.uniquePlayers > row.appearances), `${label}: unique events/players exceed appearances`);
      check(typeof row.popularity === 'number' && Number.isFinite(row.popularity) && row.popularity >= 0 && row.popularity <= 100 && decimals(row.popularity) !== null, `${label}: popularity must be a percentage between 0 and 100`);
      if (index > 0 && isCount(row.appearances) && isCount(rows[index - 1].appearances)) check(row.appearances <= rows[index - 1].appearances, `${label}: appearances increase after a lower rank`);
      if (row.identityMatchStatus === 'alias_exact') check(typeof row.sourceAliasOf === 'string' && row.sourceAliasOf !== row.sourcePartName && rows.some(other => other.sourcePartName === row.sourceAliasOf), `${label}: alias_exact must name another part of ${category} in sourceAliasOf`);
      else check(row.sourceAliasOf === undefined, `${label}: sourceAliasOf is only allowed for alias_exact`);
      identity(row, label);
      if (isCount(row.appearances)) total += row.appearances;
    });
    sums[category] = total;
    check(total > 0, `MetaBeys ${category}: total appearances must be positive`);
    // Part Popularity is the share of the category's appearances, shown by the
    // source with 0-2 decimals. Allow the rounding of the shown precision only.
    if (total > 0) rows.forEach((row, index) => {
      const shown = decimals(row.popularity);
      if (shown === null || !isCount(row.appearances)) return;
      const share = row.appearances / total * 100;
      check(Math.abs(row.popularity - share) <= 0.5 * 10 ** -shown + 1e-9, `MetaBeys ${category}[${index}] ${row.sourcePartName}: popularity ${row.popularity} does not match ${row.appearances}/${total} (${share.toFixed(4)}%)`);
    });
  }
  check(!['blades', 'ratchets', 'bits'].some(category => (metaBeys.categories[category] ?? []).some(row => row.sourcePartName === 'Wheel')), 'Wheel is an assist blade and may only appear in assistBlades');
  if (metaBeys.scope === SPEC.completeComboScope) {
    const totals = metaBeys.sourceTotals;
    check(totals && ['leaderboardCompleteCombos', 'homepageTopCutCombos', 'homepageAssistBladeCombos', 'completedEventsShownOnHomepage'].every(key => isCount(totals[key])), 'MetaBeys sourceTotals must be counts for the complete-combo scope');
    // Every complete combo has exactly one blade, ratchet and bit.
    for (const category of ['blades', 'ratchets', 'bits']) check(sums[category] === totals?.leaderboardCompleteCombos, `MetaBeys ${category}: ${sums[category]} appearances, but the complete-combo total is ${totals?.leaderboardCompleteCombos}`);
  }

  // Beywatch: blade pages with Usage, 1st Rate and Top Cuts as published.
  const beywatch = stats.beywatch;
  check(SPEC.beywatchScopes.has(beywatch.scope), `Unknown Beywatch scope ${beywatch.scope}`);
  check(allowedSourceUrl(beywatch.sourceUrl, SPEC.hosts.beywatch), `Beywatch sourceUrl ${beywatch.sourceUrl} is not an allowed Beywatch address`);
  notAfterGeneration(beywatch.sourceUpdatedAt, 'Beywatch sourceUpdatedAt');
  const pages = beywatch.blades;
  check(pages.length > 0, 'Beywatch has no blade pages');
  const ranks = [];
  const counts = {ranked: 0, unranked: 0, without: 0, combos: 0, ratchets: 0, bits: 0};
  pages.forEach((page, index) => {
    const label = `Beywatch blades[${index}] ${page?.name}`;
    check(typeof page.name === 'string' && page.name.trim(), `${label}: name is required`);
    check(allowedSourceUrl(page.url, SPEC.hosts.beywatch, '/blades/') && new URL(page.url).pathname.length > '/blades/'.length, `${label}: url ${page.url} is not an allowed Beywatch blade page`);
    identity(page, label);
    for (const key of ['combos', 'ratchets', 'bits']) check(Array.isArray(page[key]), `${label}: ${key} must be a list`);
    if (!['combos', 'ratchets', 'bits'].every(key => Array.isArray(page[key]))) return;
    counts.combos += page.combos.length; counts.ratchets += page.ratchets.length; counts.bits += page.bits.length;
    if (SPEC.statusesWithStatistics.has(page.statisticsStatus)) {
      check(percentValue(page.usage), `${label}: usage ${page.usage} is not a percentage`);
      check(percentValue(page.firstRate), `${label}: firstRate ${page.firstRate} is not a percentage`);
      check(typeof page.topCuts === 'string' && COUNT_TEXT.test(page.topCuts), `${label}: topCuts ${page.topCuts} is not a count`);
      if (page.statisticsStatus === 'ranked') {
        counts.ranked += 1;
        check(typeof page.rank === 'string' && /^[1-9]\d*$/.test(page.rank), `${label}: ranked page needs a positive rank`);
        ranks.push(Number(page.rank));
      } else {
        counts.unranked += 1;
        check(page.rank === null, `${label}: unranked page must not have a rank`);
      }
    } else if (SPEC.statusesWithoutStatistics.has(page.statisticsStatus)) {
      counts.without += 1;
      check(page.rank === null && page.usage === null && page.firstRate === null && page.topCuts === null && !page.combos.length && !page.ratchets.length && !page.bits.length, `${label}: a page without statistics must have null values and empty lists`);
    } else {
      problems.push(`${label}: unknown statisticsStatus ${page.statisticsStatus}`);
    }
    page.combos.forEach((row, rowIndex) => {
      check(typeof row.combo === 'string' && row.combo.trim(), `${label} combos[${rowIndex}]: combo text is required`);
      check(percentValue(row.firstRate) && (row.pick === undefined || percentValue(row.pick)) && typeof row.topCuts === 'string' && COUNT_TEXT.test(row.topCuts), `${label} combos[${rowIndex}]: invalid firstRate/pick/topCuts`);
    });
    for (const key of ['ratchets', 'bits']) page[key].forEach((row, rowIndex) => {
      check(typeof row.part === 'string' && row.part.trim(), `${label} ${key}[${rowIndex}]: part is required`);
      check(percentValue(row.pick) && percentValue(row.firstRate) && (row.topCuts === undefined || (typeof row.topCuts === 'string' && COUNT_TEXT.test(row.topCuts))), `${label} ${key}[${rowIndex}]: invalid pick/firstRate/topCuts`);
    });
  });
  ranks.sort((a, b) => a - b);
  check(ranks.every((rank, index) => rank === index + 1), `Beywatch ranked pages must hold ranks 1..${ranks.length} once each`);
  const declared = beywatch.collectionTotals ?? {};
  const actual = {sourceBladePages: pages.length, pagesWithStatistics: counts.ranked + counts.unranked, rankedBlades: counts.ranked, unrankedOrInsufficientSampleBlades: counts.unranked, pagesWithoutStatistics: counts.without, comboRows: counts.combos, ratchetRows: counts.ratchets, bitRows: counts.bits};
  for (const [key, value] of Object.entries(actual)) check(declared[key] === value, `Beywatch collectionTotals.${key} declares ${declared[key]} but the pages hold ${value}`);

  if (problems.length) throw Object.assign(new Error(`Input failed validation (nothing was imported):\n- ${problems.join('\n- ')}`), {problems});
}

// ===== M-6 layer 2: history differences and identity protection =====
// The corpus is every verified history snapshot up to the bound baseline (the
// database's snapshot). Files are re-read and must still match the hash taken
// during the history check.
function loadComparisonCorpus(history, baselineEntry) {
  if (!baselineEntry) return [];
  return history.filter(entry => entry.name <= baselineEntry.name).map(entry => {
    const snapshot = JSON.parse(fs.readFileSync(entry.file, 'utf8'));
    assert.equal(statsHash(snapshot.competitionStatistics), entry.sha256, `${entry.file} changed while it was being compared; check it manually`);
    return {name: entry.name, sha256: entry.sha256, stats: snapshot.competitionStatistics};
  });
}
function identityRecords(stats) {
  const records = new Map();
  for (const [category, rows] of Object.entries(stats?.metaBeys?.categories ?? {})) for (const row of rows) records.set(`MetaBeys ${category}: ${row.sourcePartName}`, row);
  for (const page of stats?.beywatch?.blades ?? []) records.set(`Beywatch ${page.url}`, page);
  return records;
}
function compareWithHistory(stats, corpus) {
  const required = new Map();
  const need = (change, detail) => { if (!required.has(change)) required.set(change, []); required.get(change).push(detail); };
  const identityErrors = [];
  if (!corpus.length) return {required, identityErrors, report: {comparison: 'no baseline (first import)'}};
  const base = corpus.at(-1).stats;
  const sum = rows => rows.reduce((total, row) => total + row.appearances, 0);
  const differences = {metaBeys: {}, beywatch: {}};
  for (const category of Object.keys(SPEC.categoryRowValues)) {
    const before = base.metaBeys?.categories?.[category] ?? [];
    const after = stats.metaBeys.categories[category];
    const beforeNames = new Set(before.map(row => row.sourcePartName));
    const afterNames = new Set(after.map(row => row.sourcePartName));
    const removed = [...beforeNames].filter(name => !afterNames.has(name));
    differences.metaBeys[category] = {rows: [before.length, after.length], appearances: [sum(before), sum(after)], added: [...afterNames].filter(name => !beforeNames.has(name)), removed};
    if (after.length < before.length) need('count-decrease', `MetaBeys ${category} rows ${before.length} -> ${after.length}`);
    if (sum(after) < sum(before)) need('total-decrease', `MetaBeys ${category} appearances ${sum(before)} -> ${sum(after)}`);
    if (removed.length) need('part-removal', `MetaBeys ${category} no longer lists ${removed.join(', ')}`);
  }
  for (const [key, value] of Object.entries(stats.metaBeys.sourceTotals ?? {})) {
    const before = base.metaBeys?.sourceTotals?.[key];
    if (isCount(before) && value < before) need('total-decrease', `MetaBeys sourceTotals.${key} ${before} -> ${value}`);
  }
  const beforePages = new Set((base.beywatch?.blades ?? []).map(page => page.url));
  const afterPages = new Set(stats.beywatch.blades.map(page => page.url));
  const removedPages = [...beforePages].filter(url => !afterPages.has(url));
  differences.beywatch.pages = {count: [beforePages.size, afterPages.size], added: [...afterPages].filter(url => !beforePages.has(url)), removed: removedPages};
  if (removedPages.length) need('source-page-removal', `Beywatch no longer lists ${removedPages.join(', ')}`);
  // A page that had statistics and now reports a (legitimate) no-data status is
  // a coverage loss, not a natural Top List change.
  const currentPages = new Map(stats.beywatch.blades.map(page => [page.url, page]));
  const lostStatistics = (base.beywatch?.blades ?? []).filter(page => SPEC.statusesWithStatistics.has(page.statisticsStatus) && SPEC.statusesWithoutStatistics.has(currentPages.get(page.url)?.statisticsStatus));
  differences.beywatch.pagesLosingStatistics = lostStatistics.map(page => page.url);
  if (lostStatistics.length) need('coverage-change', `Beywatch pages no longer have statistics: ${lostStatistics.map(page => `${page.url} (${page.statisticsStatus} -> ${currentPages.get(page.url).statisticsStatus})`).join(', ')}`);
  for (const key of ['combos', 'ratchets', 'bits']) {
    const before = (base.beywatch?.blades ?? []).reduce((total, page) => total + (page[key]?.length ?? 0), 0);
    const after = stats.beywatch.blades.reduce((total, page) => total + page[key].length, 0);
    // Reported, not gated: per-page lists are the source's own top lists and
    // shrink legitimately (2026-09-20: ratchet rows 498 -> 497).
    differences.beywatch[key] = [before, after];
  }
  for (const [label, before, after] of [
    ['competitionStatistics.schemaVersion', base.schemaVersion, stats.schemaVersion],
    ['MetaBeys scope', base.metaBeys?.scope, stats.metaBeys.scope],
    ['MetaBeys sourceUrl', base.metaBeys?.sourceUrl, stats.metaBeys.sourceUrl],
    ['Beywatch scope', base.beywatch?.scope, stats.beywatch.scope],
    ['Beywatch sourceUrl', base.beywatch?.sourceUrl, stats.beywatch.sourceUrl],
    ['definitions', JSON.stringify(base.definitions), JSON.stringify(stats.definitions)]
  ]) if (before !== after) need('coverage-change', `${label} ${before} -> ${after}`);
  const catalogChanged = JSON.stringify(base.nameCatalog) !== JSON.stringify(stats.nameCatalog);
  const changedCatalogKeys = [...new Set([...Object.keys(base.nameCatalog ?? {}), ...Object.keys(stats.nameCatalog ?? {})])].filter(key => JSON.stringify(base.nameCatalog?.[key]) !== JSON.stringify(stats.nameCatalog?.[key]));
  if (catalogChanged) need('name-catalog-change', `nameCatalog fields changed: ${changedCatalogKeys.join(', ')}`);

  // Identity protection. The latest occurrence of every record in the verified
  // history is the reference, so a confirmed identity stays protected while the
  // source temporarily drops the row. Records are keyed per source; the same
  // part may legitimately carry different source names in MetaBeys and Beywatch.
  const reference = new Map();
  for (const snapshot of corpus) for (const [key, record] of identityRecords(snapshot.stats)) reference.set(key, record);
  const current = identityRecords(stats);
  const reappeared = [];
  const baseKeys = identityRecords(base);
  for (const [key, record] of current) {
    const prior = reference.get(key);
    if (!prior) continue;
    if (!baseKeys.has(key)) reappeared.push(key);
    if (prior.identityMatchStatus === 'exact' && prior.canonicalId) {
      // exact may only stay exact, or become an explicit alias of the same canonical identity.
      const same = record.canonicalId === prior.canonicalId && (record.identityMatchStatus === 'exact' || record.identityMatchStatus === 'alias_exact');
      if (!same) identityErrors.push(`${key}: exact ${prior.canonicalId} became ${record.identityMatchStatus} ${record.canonicalId ?? 'without canonicalId'}`);
    }
    if (prior.identityMatchStatus === 'alias_exact') {
      if (record.identityMatchStatus !== 'alias_exact' || record.sourceAliasOf !== prior.sourceAliasOf || (record.canonicalId ?? null) !== (prior.canonicalId ?? null)) {
        identityErrors.push(`${key}: alias_exact of ${prior.sourceAliasOf} (${prior.canonicalId}) became ${record.identityMatchStatus} ${record.sourceAliasOf ?? ''} (${record.canonicalId ?? 'no canonicalId'})`);
      }
    }
    if (CONFIRMED_CATALOG_STATUSES.has(prior.catalogMatchStatus) && prior.displayNameZh) {
      if (!CONFIRMED_CATALOG_STATUSES.has(record.catalogMatchStatus) || record.displayNameZh !== prior.displayNameZh) {
        identityErrors.push(`${key}: confirmed Chinese name ${prior.displayNameZh} (${prior.catalogMatchStatus}) became ${record.displayNameZh ?? 'none'} (${record.catalogMatchStatus ?? 'no status'})`);
      }
    }
  }
  return {
    required,
    identityErrors,
    report: {
      comparison: `against ${corpus.at(-1).name}, identities from ${corpus.length} verified snapshot(s)`,
      differences,
      identities: {
        added: [...current.keys()].filter(key => !reference.has(key)),
        removed: [...baseKeys.keys()].filter(key => !current.has(key)),
        reappeared
      },
      nameCatalog: {changed: catalogChanged, fields: changedCatalogKeys}
    }
  };
}
