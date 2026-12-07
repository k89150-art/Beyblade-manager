import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import {execFileSync, spawn, spawnSync} from 'node:child_process';
import {createStatisticsStore, CATEGORIES, STATUS, normalizeName, formatValue, formatDate, sourceNumber, sourceRows, resolveBladeDisplayIdentity, resolveOfficialBladeDisplayName, formatCompetitionComboDisplayName, entryName, entryEnglish, entryModel, entryStatus, entryRank, bladeHref, readRoute, makeStatisticsLoader, safeUrl} from '../competition-stats-data.js';
import {categoryMarkup, detailMarkup, detailTableMarkup, searchMarkup, tabsMarkup, sourceInfo, WARNING} from '../competition-stats-view.js';
const read = file => fs.readFileSync(file,'utf8');
const db = JSON.parse(read('beyblade_x_database_v1_zhTW.json'));
// M-6: content assertions are bound to the immutable 2026-10-18 history snapshot
// (D-016 never rewrites it), not to whatever the database holds after the next
// weekly import. The current database is checked separately for specification,
// consistency and its binding to the latest snapshot.
const PINNED_SNAPSHOT = 'competition-statistics/beyblade_x_competition_statistics_2026-10-18.json';
const stats = JSON.parse(read(PINNED_SNAPSHOT)).competitionStatistics;
const store = createStatisticsStore({...db, competitionStatistics: stats});
const wizard = store.blade('wizard-rod');
const baseline = JSON.parse(execFileSync('git',['show','7767eb3:beyblade_x_database_v1_zhTW.json'],{encoding:'utf8',maxBuffer:5e6}));
const DISPLAY_IDENTITY_FIELDS = new Set(['canonicalId','identityMatchStatus','displayNameZh','catalogEnglishName','catalogModels','catalogRecordIds','catalogMatchStatus']);
const withoutIdentityMetadata = value => Array.isArray(value) ? value.map(withoutIdentityMetadata) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).filter(([key]) => !DISPLAY_IDENTITY_FIELDS.has(key)).map(([key,item]) => [key,withoutIdentityMetadata(item)])) : value;
const objectiveStatisticsHash = value => crypto.createHash('sha256').update(JSON.stringify({metaBeys:withoutIdentityMetadata(value.metaBeys),beywatch:withoutIdentityMetadata(value.beywatch)})).digest('hex');
const OBJECTIVE_STATISTICS_HASH = 'a2a52f8837b6972d29309b6ce86528f623b7e6cad49094e184baed1bb879c93a';

test('快照與匯入附件指紋一致；四類完整 123/34/50/14 筆，來源名次與百分比不變', () => {
  assert.equal(objectiveStatisticsHash(stats),OBJECTIVE_STATISTICS_HASH);
  assert.deepEqual(Object.keys(CATEGORIES), ['blades','ratchets','bits','assistBlades']);
  for (const [key,count] of Object.entries({blades:123,ratchets:34,bits:50,assistBlades:14})) {
    assert.equal(store.category(key).length,count);
    assert.deepEqual(store.category(key).map(x=>x.raw),stats.metaBeys.categories[key]);
  }
});
test('獨立競賽統計基準是網站快照的唯一完整來源（主資料綁定目錄中最新的快照）', () => {
  const latestName = fs.readdirSync('competition-statistics').filter(name=>/^beyblade_x_competition_statistics_\d{4}-\d{2}-\d{2}\.json$/.test(name)).sort().at(-1);
  const standalone = JSON.parse(read(`competition-statistics/${latestName}`));
  assert.equal(standalone.metadata.contentScope,'objective-competition-statistics-only');
  assert.deepEqual(db.competitionStatistics,standalone.competitionStatistics);
  assert.equal(db.competitionStatisticsImport.sourceFileName,latestName);
  assert.equal(db.competitionStatisticsImport.baselineFile,`competition-statistics/${latestName}`);
  assert.equal(db.competitionStatisticsImport.sha256,crypto.createHash('sha256').update(JSON.stringify(db.competitionStatistics)).digest('hex'));
  assert.equal(db.competitionStatisticsImport.capturedAt,db.competitionStatistics.capturedAt);
  // D-016: the directory keeps every dated snapshot; the database uses the latest one.
  const snapshots=fs.readdirSync('competition-statistics').sort();
  assert.ok(snapshots.length>=1);
  for(const name of snapshots){
    const match=/^beyblade_x_competition_statistics_(\d{4}-\d{2}-\d{2})\.json$/.exec(name);
    assert.ok(match,`unexpected history file ${name}`);
    const snapshot=JSON.parse(read(`competition-statistics/${name}`));
    assert.equal(snapshot.metadata.contentScope,'objective-competition-statistics-only',name);
    assert.equal(snapshot.metadata.generatedAt,match[1],name);
    assert.ok(snapshot.competitionStatistics&&typeof snapshot.competitionStatistics==='object',name);
  }
  assert.equal(snapshots.at(-1),db.competitionStatisticsImport.sourceFileName);
  // The pinned snapshot stays in history with the content this file asserts.
  assert.ok(snapshots.includes(path.basename(PINNED_SNAPSHOT)));
  assert.equal(objectiveStatisticsHash(stats),OBJECTIVE_STATISTICS_HASH);
});
test('現行主資料：通過匯入器同一套規格與一致性驗證，且顯示層可完整建立（唯讀 --check，不寫任何檔案）', () => {
  const before=Object.fromEntries(['beyblade_x_database_v1_zhTW.json',...fs.readdirSync('competition-statistics').map(name=>`competition-statistics/${name}`)].map(file=>[file,crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')]));
  const topLevel=fs.readdirSync('.').sort();
  const result=spawnSync(process.execPath,['scripts/import-competition-statistics.mjs',db.competitionStatisticsImport.baselineFile,'--check'],{encoding:'utf8'});
  assert.equal(result.status,0,result.stdout+result.stderr);
  const report=JSON.parse(result.stdout);
  assert.equal(report.expectedOutcome,'unchanged');
  assert.equal(report.valid,true);
  assert.deepEqual(report.errors,[]);
  assert.equal(report.baselineSha256,db.competitionStatisticsImport.sha256);
  assert.deepEqual(fs.readdirSync('.').sort(),topLevel,'check mode created no file');
  for(const [file,hash] of Object.entries(before)) assert.equal(crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'),hash,file);
  const current=createStatisticsStore(db);
  for(const key of Object.keys(CATEGORIES)) {
    assert.equal(current.category(key).length,db.competitionStatistics.metaBeys.categories[key].length);
    assert.equal((categoryMarkup(current,key,true).match(/<tr/g)||[]).length,current.category(key).length+1);
  }
  for(const source of db.competitionStatistics.beywatch.blades) assert.equal(current.entries.filter(x=>x.source===source).length,1);
  for(const entry of current.entries) assert.ok(detailMarkup(current,entry).includes('</h1>'));
});
test('每週匯入器使用日期化基準、先完整驗證，保留所有歷史快照且相同內容不建立新日期檔', () => {
  const importer=read('scripts/import-competition-statistics.mjs');
  assert.match(importer,/beyblade_x_competition_statistics_\(\\d\{4\}-\\d\{2\}-\\d\{2\}\)/);
  assert.match(importer,/entry\.sha256 === snapshotSha256/);
  assert.match(importer,/changed: false, retainedBaseline/);
  // R-1: no deletion API except the guarded helper for its own lock/temp file.
  assert.doesNotMatch(importer,/rmSync|rmdirSync|fs\.rm\(|fs\.promises/);
  assert.equal(importer.match(/unlinkSync/g).length,1);
  assert.match(importer,/function removeOwnFile\(file\) \{\r?\n  assert\.ok\(file === lockPath \|\| \(file\.endsWith\('\.tmp'\)/);
  // R-5: snapshots are created exclusively; the database is replaced by rename only.
  assert.match(importer,/fs\.writeFileSync\(baselineTarget, JSON\.stringify\(incoming, null, 2\) \+ '\\n', \{flag: 'wx'\}\)/);
  assert.doesNotMatch(importer,/fs\.writeFileSync\(target/);
  const writePhase=importer.indexOf('// WRITE PHASE');
  assert.ok(writePhase>0);
  for(const check of ['validateInput(incoming);','const corpus = loadComparisonCorpus(history, dbEntry);','compareWithHistory(stats, corpus)','assertNotOlder(db.competitionStatistics?.beywatch?.sourceUpdatedAt','canonicalId regressed','assert.deepEqual(preservedAfter, preservedBefore','Refusing to overwrite a history snapshot','Refusing to roll the database back','is damaged or unreadable','if (options.check) return finishCheck(']) {
    assert.ok(importer.indexOf(check)>0&&importer.indexOf(check)<writePhase,check);
  }
  // M-6: no per-week constants in the importer any more.
  assert.doesNotMatch(importer,/5433|5553|\b123\b|\b136\b|\b998\b|Wolf Hunt|Guard Wheel|0492107e|b0883ef2|745b938e/);
  // The only analysis words allowed are the forbidden-key rules that reject them.
  const withoutForbiddenRules=importer.split(/\r?\n/).filter(line=>!/^const FORBIDDEN_KEY(?:_PART)? = /.test(line)).join('\n');
  assert.doesNotMatch(withoutForbiddenRules,/incoming\.blades|incoming\.aliases|recommended|tier|synergy/i);
  // Same forbidden-key rule as tests/retirement.test.mjs, never a weaker copy.
  const retirementRule=/^const forbidden = (\/.*\/i);$/m.exec(read('tests/retirement.test.mjs'))[1];
  assert.equal(/^const FORBIDDEN_KEY = (\/.*\/i);$/m.exec(importer)[1],retirementRule);
  // No generic bypass exists.
  assert.doesNotMatch(importer,/--force|--skip-validation|--accept-all/);
});
test('Beywatch 全部 136 頁、40 排名、80 未排名、16 無資料與 998/510/535 明細完整', () => {
  assert.equal(stats.beywatch.blades.length,136);
  for(const [key,n] of Object.entries({ranked:40,unranked_or_insufficient_sample:80,no_data:16})) assert.equal(stats.beywatch.blades.filter(x=>x.statisticsStatus===key).length,n);
  for(const [key,n] of Object.entries({combos:998,ratchets:510,bits:535})) assert.equal(stats.beywatch.blades.reduce((sum,x)=>sum+x[key].length,0),n);
  assert.equal(new Set(stats.beywatch.blades.map(x=>x.url)).size,136);
  assert.equal(new Set(stats.beywatch.blades.map(x=>x.name)).size,136);
  for(const blade of stats.beywatch.blades) assert.equal(new Set(blade.combos.map(x=>x.combo)).size,blade.combos.length,blade.name);
  const ranked=stats.beywatch.blades.filter(x=>x.statisticsStatus==='ranked').sort((a,b)=>Number(a.rank)-Number(b.rank));
  assert.deepEqual([ranked[0].rank,ranked[0].name,ranked.at(-1).rank,ranked.at(-1).name],['1','Shark Scale','40','Unicorn Sting']);
  for(const source of stats.beywatch.blades) assert.equal(store.entries.filter(x=>x.source===source).length,1);
});
test('Beywatch canonical 38 筆精確對應、98 筆保持未確認，百分比與缺值不被改寫', () => {
  assert.equal(stats.beywatch.blades.filter(x=>x.canonicalId&&x.identityMatchStatus==='exact').length,38);
  assert.equal(stats.beywatch.blades.filter(x=>!x.canonicalId).length,98);
  const percentageFields=[];
  for(const blade of stats.beywatch.blades){
    percentageFields.push(blade.usage,blade.firstRate);
    for(const row of [...blade.combos,...blade.ratchets,...blade.bits]) percentageFields.push(row.pick,row.firstRate);
  }
  for(const value of percentageFields){
    if(value===undefined||value===null||value==='?') continue;
    const numeric=Number(String(value).replace('%',''));
    assert.ok(Number.isFinite(numeric)&&numeric>=0&&numeric<=100,String(value));
  }
  for(const blade of stats.beywatch.blades.filter(x=>x.statisticsStatus==='no_data')){
    assert.equal(blade.usage,null);assert.equal(blade.firstRate,null);assert.equal(blade.topCuts,null);
  }
});
test('MetaBeys 使用 5,433 筆完整配置口徑，四類完整且連續', () => {
  assert.equal(crypto.createHash('sha256').update(JSON.stringify(stats.metaBeys)).digest('hex'),'8c4fdaabd6f60dc6ce1d8fc0ed7012f1edb1d0dbf1ff33006e1d02940b27818f');
  const expected={blades:['Wizard Rod','Wolf Hunt',5433],ratchets:['1-60','9-90',5433],bits:['Hexa','Yielding',5433],assistBlades:['Wheel','Guard Wheel',317]};
  for(const [key,[first,last,total]] of Object.entries(expected)){
    const rows=stats.metaBeys.categories[key];
    assert.equal(rows[0].sourcePartName,first);assert.equal(rows.at(-1).sourcePartName,last);
    assert.deepEqual(rows.map(row=>Number(row.rank)),Array.from({length:rows.length},(_,index)=>index+1));
    assert.equal(rows.reduce((sum,row)=>sum+Number(row.appearances),0),total);
  }
  assert.deepEqual(stats.metaBeys.sourceTotals,{leaderboardCompleteCombos:5433,homepageTopCutCombos:5553,homepageAssistBladeCombos:318,completedEventsShownOnHomepage:268});
  assert.match(sourceInfo(stats,'metaBeys'),/資料範圍：5,433 筆完整 Top-cut 配置/);
  assert.match(sourceInfo(stats,'metaBeys'),/擷取日期：2026\/10\/14/);
});
test('名稱型錄與上一期相同，沒有改寫主資料名稱', () => {
  assert.equal(crypto.createHash('sha256').update(JSON.stringify(stats.nameCatalog)).digest('hex'),'745b938e3750d8bed555e18d26d56331b020ac00bb59a0f878eeabddfaa2a943');
});
test('附件既有 Beywatch、identityReport 與 nameCatalog 逐位元保留', () => {
  const hash=value=>crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
  assert.equal(hash(stats.beywatch),'0492107eae64da9f7f35a71f69d15021a9e218bdbe1e6d4b7372d11f25d12b20');
  assert.equal(hash(stats.identityReport),'b0883ef2adf28e06c3949bb2f71d93fdc2f21ccc1b4fc972ddd6b26de45ece29');
  assert.equal(hash(stats.nameCatalog),'745b938e3750d8bed555e18d26d56331b020ac00bb59a0f878eeabddfaa2a943');
});
test('2026-10-18 Beywatch 快照保留無資料身分，不虛構中文或數值', () => {
  assert.equal(stats.beywatch.sourceUpdatedAt,'2026-10-18');
  for(const [name,slug] of [['Doctor Doom','doctor-doom'],['Mister Fantastic','mister-fantastic'],['Luster Dragoon','luster-dragoon']]){
    const entry=store.blade(slug),source=entry.source;
    assert.equal(source.name,name);assert.equal(source.canonicalId,null);assert.equal(entry.canonical,null);
    assert.equal(source.statisticsStatus,'no_data');
    for(const key of ['usage','firstRate','topCuts','rank']) assert.equal(source[key],null);
    for(const key of ['combos','ratchets','bits']) assert.deepEqual(source[key],[]);
    assert.deepEqual(resolveBladeDisplayIdentity(entry).primary,name);
    assert.equal(resolveBladeDisplayIdentity(entry).secondary,'官方中文名待確認');
    assert.ok(store.search(name).includes(entry));
    assert.match(detailMarkup(store,entry),/目前無可用競賽統計/);
  }
});
test('Hurricane／Rampart Aegis／Tread 保留客觀 Top Cut；Rage 為第 18 名', () => {
  for(const name of ['Hurricane','Rampart Aegis']){
    const source=stats.beywatch.blades.find(x=>x.name===name);
    assert.equal(source.statisticsStatus,'unranked_or_insufficient_sample');
    assert.equal(source.rank,null);assert.equal(source.topCuts,'1');
    assert.equal(source.combos.length,1);assert.equal(source.combos[0].topCuts,'1');
  }
  const tread=stats.beywatch.blades.find(x=>x.name==='Tread');
  assert.equal(tread.statisticsStatus,'unranked_or_insufficient_sample');
  assert.equal(tread.rank,null);assert.equal(tread.topCuts,'2');
  assert.equal(tread.combos.length,2);
  assert.deepEqual(tread.combos.map(x=>x.topCuts),['1','1']);
  const rage=store.blade('rage');
  assert.equal(rage.source.rank,'18');assert.equal(entryRank(rage),'18');
});
test('10/18 基準保留 Beywatch 名次、Top Cuts 與原始配置', () => {
  const byName=name=>stats.beywatch.blades.find(x=>x.name===name);
  for(const [name,rank] of Object.entries({'Meteor Dragoon':'7','Glory Valkyrie':'8','Phoenix Wing':'14','Dran Strike':'6','Impact Drake':'26','Clock Mirage':'27','Rage':'18','Dran Sword':'34'})) assert.equal(byName(name).rank,rank,name);
  assert.equal(byName('Shark Scale').topCuts,'4,829');
  assert.equal(byName('Wizard Rod').topCuts,'6,527');
  const suppress=byName('Suppress Superion');
  assert.equal(suppress.topCuts,'3');
  assert.equal(suppress.combos.length,3);
  assert.deepEqual([stats.identityReport.exactMatches,stats.identityReport.unresolvedCount],[1169,217]);
});
test('Sieg Superion 保留新增來源統計並維持未確認身分', () => {
  const entry=store.blade('sieg-superion'),source=entry.source;
  assert.equal(source.name,'Sieg Superion');
  assert.equal(source.statisticsStatus,'unranked_or_insufficient_sample');
  assert.equal(source.rank,null);assert.equal(source.topCuts,'16');
  assert.deepEqual([source.combos.length,source.ratchets.length,source.bits.length],[10,5,5]);
  assert.equal(source.canonicalId,null);assert.equal(source.identityMatchStatus,'unmatched');
  assert.equal(entry.canonical,null);
  assert.deepEqual(resolveBladeDisplayIdentity(entry),{primary:'Sieg Superion',secondary:'官方中文名待確認',officialZh:null,english:'Sieg Superion',hasOfficialZh:false});
  assert.ok(store.search('Sieg Superion').includes(entry));
  assert.match(detailMarkup(store,entry),/未排名／樣本不足/);
});
test('來源原名與完整配置原文保留；新快照沒有分析或推薦欄位', () => {
  const hover=stats.beywatch.blades.find(x=>x.name==='Hover Wyvern');
  assert.equal(hover.canonicalId,'HOVER_WYVERN');
  assert.equal(hover.combos[0].combo,'Hover Wyvern 9-60K');
  assert.equal(store.formatCombo(store.blade('hover-wyvern'),hover.combos[0].combo),'飛龍凌空 9-60 K');
  assert.equal(stats.metaBeys.categories.blades.find(x=>x.sourcePartName==='Pegasus Blast').canonicalId,'PEGASUS_BLAST');
  const forbidden=new Set(['tier','independentTier','comboTier','tierScore','score','comboScore','synergy','synergyScore','recommendedCombos','recommendedRatchets','recommendedBits','recommendations','inventoryRecommendations','inventoryRecommendationPolicy','contextualPriority','specializedRoutes']);
  const found=[];
  const walk=(value,path='')=>{if(Array.isArray(value))return value.forEach((item,index)=>walk(item,`${path}[${index}]`));if(value&&typeof value==='object')for(const [key,item] of Object.entries(value)){if(forbidden.has(key))found.push(`${path}.${key}`);walk(item,`${path}.${key}`);}};
  walk(stats);assert.deepEqual(found,[]);
});
test('只新增競賽快照及三個明確 canonical 身分；既有主資料、名稱及原裝完整保留', () => {
  const {competitionStatistics,competitionStatisticsImport,...preserved} = structuredClone(db);
  const newBlades = preserved.blades.splice(-3), newAliases = preserved.aliases.splice(-3);
  preserved.__v18.bladesTop30 = preserved.__v18.bladesTop30.filter(item => !['HOVER_WYVERN','PEGASUS_BLAST'].includes(item.canonicalId));
  assert.deepEqual(newBlades.map(item=>item.canonicalId),['HOVER_WYVERN','PEGASUS_BLAST','GLORY_VALKYRIE']);
  assert.deepEqual(newAliases.map(item=>item.canonicalId),['GLORY_VALKYRIE','HOVER_WYVERN','PEGASUS_BLAST']);
  assert.deepEqual(preserved,baseline);
  assert.equal(newBlades[0].displayNameZh,'飛龍凌空');
  assert.equal(newBlades[1].displayNameZh,'天馬爆擊');
});
test('各分類初始 10 筆、展開後全部；Wheel 只屬於輔助戰刃', () => {
  for(const key of Object.keys(CATEGORIES)) {
    assert.equal((categoryMarkup(store,key).match(/<tr/g)||[]).length,11);
    assert.equal((categoryMarkup(store,key,true).match(/<tr/g)||[]).length,store.category(key).length+1);
  }
  assert.ok(store.category('assistBlades').some(x=>x.raw.sourcePartName==='Wheel'));
  assert.ok(!store.category('blades').some(x=>x.raw.sourcePartName==='Wheel'));
  assert.doesNotMatch(tabsMarkup(CATEGORIES,'blades','category'),/鎖芯|主戰刃|上戰刃/);
});
test('魔導神杖：點排行榜與名稱搜尋解析為同一來源頁，不依陣列位置', () => {
  const row = store.category('blades').find(x=>x.raw.sourcePartName==='Wizard Rod');
  assert.equal(row.entry,wizard);
  for(const query of ['魔導神杖','Wizard Rod','WIZARD_ROD']) assert.ok(store.search(query).includes(wizard),query);
  assert.equal(entryName(wizard),'魔導神杖');
  assert.equal(entryEnglish(wizard),'Wizard Rod');
  assert.equal(entryRank(wizard),'3');
  const reversed = createStatisticsStore({...db,competitionStatistics:{...stats,beywatch:{...stats.beywatch,blades:[...stats.beywatch.blades].reverse()}}});
  assert.deepEqual(reversed.blade('wizard-rod').source,wizard.source);
});
test('共用上蓋解析器讓排行榜、搜尋與詳細頁一致使用官方繁中＋英文副標', () => {
  const identity=resolveBladeDisplayIdentity(wizard);
  assert.deepEqual(identity,{primary:'魔導神杖',secondary:'Wizard Rod',officialZh:'魔導神杖',english:'Wizard Rod',hasOfficialZh:true});
  assert.equal(resolveOfficialBladeDisplayName(wizard),'魔導神杖');
  for(const html of [categoryMarkup(store,'blades'),searchMarkup([wizard]),detailMarkup(store,wizard)]){
    assert.match(html,/魔導神杖/);assert.match(html,/Wizard Rod/);
  }
  assert.match(categoryMarkup(store,'blades'),/魔導神杖<\/span><small lang="en">Wizard Rod/);
});
test('MetaBeys 與 Beywatch 精確 canonical／相容層名稱顯示官方繁中', () => {
  const silver=store.blade('silver-wolf');
  assert.equal(resolveOfficialBladeDisplayName(silver),'霜輝銀狼');
  assert.match(categoryMarkup(store,'blades'),/霜輝銀狼/);
  assert.match(detailMarkup(store,silver),/<h1 tabindex="-1">霜輝銀狼<\/h1><p class="english-name" lang="en">Silver Wolf/);
});
test('未確認中文的上蓋保留來源英文並明確標待確認，不用翻譯或假 canonical', () => {
  for(const slug of ['blast','bumblebee']){
    const entry=store.blade(slug);
    assert.ok(entry,slug);assert.equal(entry.canonical,null,slug);
    const identity=resolveBladeDisplayIdentity(entry);
    assert.equal(identity.primary,entry.source?.name||entry.sourceName);
    assert.equal(identity.secondary,'官方中文名待確認');
    assert.match(searchMarkup([entry]),/官方中文名待確認/);
  }
});
test('Hover Wyvern／飛龍凌空／slug／canonicalId 精確解析為同一身分與路由', () => {
  const hover=store.blade('hover-wyvern');
  assert.equal(hover.canonical.canonicalId,'HOVER_WYVERN');
  assert.deepEqual(resolveBladeDisplayIdentity(hover),{primary:'飛龍凌空',secondary:'Hover Wyvern',officialZh:'飛龍凌空',english:'Hover Wyvern',hasOfficialZh:true});
  for(const query of ['飛龍凌空','Hover Wyvern','hover wyvern','hover-wyvern','HOVER_WYVERN']) assert.ok(store.search(query).includes(hover),query);
  assert.equal(store.blade(readRoute('#/blades/hover-wyvern')),hover);
  assert.doesNotMatch(categoryMarkup(store,'blades'),/Hover Wyvern[\s\S]{0,80}官方中文名待確認/);
});
test('Pegasus Blast／天馬爆擊／slug／canonicalId 精確解析為同一身分與路由', () => {
  const pegasus=store.blade('pegasus-blast');
  assert.ok(pegasus);
  assert.equal(pegasus.canonical.canonicalId,'PEGASUS_BLAST');
  assert.deepEqual(resolveBladeDisplayIdentity(pegasus),{primary:'天馬爆擊',secondary:'Pegasus Blast',officialZh:'天馬爆擊',english:'Pegasus Blast',hasOfficialZh:true});
  for(const query of ['天馬爆擊','Pegasus Blast','pegasus blast','pegasus-blast','PEGASUS_BLAST']) assert.ok(store.search(query).includes(pegasus),query);
  assert.equal(store.blade(readRoute('#/blades/pegasus-blast')),pegasus);
  assert.doesNotMatch(categoryMarkup(store,'blades'),/Pegasus Blast[\s\S]{0,80}官方中文名待確認/);
});
test('Hover Wyvern 與 Pegasus Blast 不會合併相似但不同的既有上蓋', () => {
  const hover=store.blade('hover-wyvern'),pegasus=store.blade('pegasus-blast');
  const wyvernHover=store.blade('wyvern-hover');
  const aeroPegasus=store.blade('aero-pegasus');
  assert.ok(wyvernHover);assert.ok(aeroPegasus);
  assert.notEqual(hover.canonical,wyvernHover.canonical);
  assert.notEqual(pegasus.canonical,aeroPegasus.canonical);
  assert.equal(hover.canonical.referenceNameEn,'Hover Wyvern');
  assert.equal(wyvernHover.canonical.name_en,'Wyvern Hover');
});
test('兩個新 canonical 只改完整配置顯示，不改 Hover 與 Blast 頁來源原文', () => {
  const hover=store.blade('hover-wyvern'),blast=store.blade('blast');
  const hoverRaw=structuredClone(hover.source.combos),blastRaw=structuredClone(blast.source.combos);
  assert.equal(store.formatCombo(hover,'Hover Wyvern 9-60K'),'飛龍凌空 9-60 K');
  assert.equal(store.formatCombo(hover,'Hover Wyvern 1-60LR'),'飛龍凌空 1-60 LR');
  assert.equal(store.formatCombo(blast,'Pegasus Blast Heavy 9-60K'),'天馬爆擊 Heavy 9-60 K');
  assert.deepEqual(hover.source.combos,hoverRaw);
  assert.deepEqual(blast.source.combos,blastRaw);
});
test('MetaBeys 與 Beywatch 保留來源身分，型錄確認狀態負責中文顯示且客觀統計雜湊不變', () => {
  const hoverMeta=stats.metaBeys.categories.blades.find(x=>x.sourcePartName==='Hover Wyvern');
  const pegasusMeta=stats.metaBeys.categories.blades.find(x=>x.sourcePartName==='Pegasus Blast');
  const hoverWatch=stats.beywatch.blades.find(x=>x.name==='Hover Wyvern');
  assert.deepEqual([hoverMeta.canonicalId,hoverMeta.identityMatchStatus,hoverMeta.catalogMatchStatus,hoverMeta.displayNameZh],['HOVER_WYVERN','exact','exact','飛龍凌空']);
  assert.deepEqual([pegasusMeta.canonicalId,pegasusMeta.identityMatchStatus,pegasusMeta.catalogMatchStatus,pegasusMeta.displayNameZh],['PEGASUS_BLAST','exact','exact','天馬爆擊']);
  assert.deepEqual([hoverWatch.canonicalId,hoverWatch.identityMatchStatus,hoverWatch.catalogMatchStatus,hoverWatch.displayNameZh],['HOVER_WYVERN','exact','exact','飛龍凌空']);
  assert.equal(hoverMeta.sourcePartName,'Hover Wyvern');assert.equal(pegasusMeta.sourcePartName,'Pegasus Blast');assert.equal(hoverWatch.name,'Hover Wyvern');
  assert.deepEqual([stats.identityReport.exactMatches,stats.identityReport.unresolvedCount],[1169,217]);
  assert.equal(stats.nameCatalog.matchCounts.user_confirmed,2);
  assert.equal(objectiveStatisticsHash(stats),OBJECTIVE_STATISTICS_HASH);
});
test('名稱型錄 178 筆來源列可顯示中文、78 筆待確認，Flame 維持型號歧義', () => {
  const records=[...stats.metaBeys.categories.blades,...stats.beywatch.blades];
  const confirmed=new Set(['exact','alias_exact','model_verified_alias','user_confirmed','user_confirmed_alias']);
  assert.equal(records.filter(item=>confirmed.has(item.catalogMatchStatus)&&item.displayNameZh).length,178);
  assert.equal(stats.nameCatalog.unresolvedCount,78);
  const flame=store.blade('flame');
  assert.equal(flame.canonical,null);
  assert.deepEqual(resolveBladeDisplayIdentity(flame),{primary:'Flame',secondary:'官方中文名待確認',officialZh:null,english:'Flame',hasOfficialZh:false});
  assert.deepEqual(stats.nameCatalog.unresolved.find(item=>item.sourceName==='Flame').candidateModels,['CX-08-01','CX-08-02','BX-50-05']);
});
test('同英文名稱依每筆型號確認結果顯示，不建立全域一對一名稱表', () => {
  const one={source:{name:'EVA Arc',catalogMatchStatus:'model_verified_alias',displayNameZh:'福音戰士至尊',catalogModels:['BXG-57-01']},canonical:null};
  const two={source:{name:'EVA Arc',catalogMatchStatus:'model_verified_alias',displayNameZh:'EVA至尊',catalogModels:['CX-00-EVA-01']},canonical:null};
  assert.equal(resolveOfficialBladeDisplayName(one),'福音戰士至尊');
  assert.equal(resolveOfficialBladeDisplayName(two),'EVA至尊');
  const ambiguous={source:{name:'EVA Arc',catalogMatchStatus:'ambiguous_requires_model',displayNameZh:'不得採用'},canonical:{displayNameZh:'也不得採用'}};
  assert.equal(resolveOfficialBladeDisplayName(ambiguous),'EVA Arc');
});
test('MetaBeys 軸心排行榜只顯示經驗證縮寫，不顯示中英文雙行名稱', () => {
  const html=categoryMarkup(store,'bits',true);
  for(const code of ['H','LR','R','B','FB','K','L','P','E']) assert.match(html,new RegExp(`<span class="part-name">${code}<\\/span>`));
  assert.doesNotMatch(html,/六角|Hexa|低衝刺|Low Rush|衝刺|Rush/);
});
test('Beywatch 軸心頁籤只顯示縮寫，括號縮寫須由主資料驗證', () => {
  const html=detailTableMarkup(wizard.source.bits,'bits',true,{store,entry:wizard});
  for(const code of ['H','B','FB','LO','L']) assert.match(html,new RegExp(`class="row-name">${code}<\\/td>`));
  assert.doesNotMatch(html,/Hexa|Ball&nbsp;|Low Rush|Free Ball|Low Orb/);
  assert.equal(store.resolveBitAbbreviation({part:'Low Rush (LR)',identityMatchStatus:'exact'}),'LR');
  assert.equal(store.resolveBitAbbreviation({part:'Narrow (Nr)',identityMatchStatus:'exact'}),'Nr');
});
test('未知軸心不取英文首字母，保留來源名稱並發出開發警告', () => {
  const warnings=[], prior=console.warn;console.warn=(...args)=>warnings.push(args.join(' '));
  try{assert.equal(store.resolveBitAbbreviation({part:'Unknown Spinner'}),'Unknown Spinner');}
  finally{console.warn=prior;}
  assert.deepEqual(warnings,['unresolved bit abbreviation Unknown Spinner']);
  assert.notEqual(store.resolveBitAbbreviation({part:'Unknown Spinner'}),'U');
});
test('完整配置只改顯示：多字上蓋、固鎖與多字元軸心正確格式化', () => {
  const before=structuredClone(wizard.source.combos);
  assert.equal(formatCompetitionComboDisplayName('Wizard Rod 1-60H',wizard,store.resolveBitAbbreviation),'魔導神杖 1-60 H');
  assert.equal(store.formatCombo(wizard,'Wizard Rod 1-60FB'),'魔導神杖 1-60 FB');
  assert.match(detailTableMarkup(wizard.source.combos,'combos',true,{store,entry:wizard}),/魔導神杖 1-60 H[\s\S]*魔導神杖 1-60 FB/);
  assert.equal(formatCompetitionComboDisplayName('Many Word Blade Name 1-60H',{source:{name:'Many Word Blade Name'},canonical:null},store.resolveBitAbbreviation),'Many Word Blade Name 1-60 H');
  assert.deepEqual(wizard.source.combos,before);
});
test('顯示格式化不改任何 competitionStatistics 原始欄位或客觀數值', () => {
  const before=JSON.stringify(stats);
  for(const key of Object.keys(CATEGORIES))categoryMarkup(store,key,true);
  for(const entry of store.entries)detailMarkup(store,entry);
  assert.equal(JSON.stringify(stats),before);
  assert.equal(objectiveStatisticsHash(stats),OBJECTIVE_STATISTICS_HASH);
});
test('日文、canonicalId、alias、來源名稱均可搜尋；不虛構中文名稱', () => {
  const glory = store.search('GLORY_VALKYRIE');
  assert.ok(glory.length);
  for(const query of ['Glory Valkyrie','グローリーワルキューレ']) assert.ok(store.search(query).some(x=>glory.includes(x)));
  for(const query of ['TYRANNO_BEAT','Tyranno Beat','暴龍霸擊']) assert.ok(store.search(query).some(x=>x.slug==='tyranno-beat'));
  assert.equal(normalizeName('ＴＹＲＡＮＮＯ＿ＢＥＡＴ'),normalizeName('Tyranno Beat'));
  assert.doesNotMatch(entryName(glory[0]),/待確認/);
});
test('榮耀戰神的型錄、Beywatch 與 MetaBeys 共用唯一搜尋身分和詳細頁路由', () => {
  const glory=store.blade('glory-valkyrie');
  assert.equal(glory.canonical.canonicalId,'GLORY_VALKYRIE');
  assert.equal(glory.source.name,'Glory Valkyrie');
  assert.equal(entryName(glory),'榮耀戰神');
  assert.equal(entryEnglish(glory),'Glory Valkyrie');
  assert.equal(entryModel(glory),'UX-20');
  for(const query of ['榮耀戰神','Glory Valkyrie','glory-valkyrie','GLORY_VALKYRIE','UX-20','光榮女武神','グローリーワルキューレ']){
    assert.deepEqual(store.search(query),[glory],query);
    assert.equal(store.blade(readRoute(bladeHref(store.search(query)[0]).split('.html')[1])),glory,query);
  }
  assert.equal(store.blade('ux-20'),glory);
  assert.equal(store.blade(readRoute('#/blades/glory-valkyrie')),glory);
  assert.match(searchMarkup(store.search('榮耀戰神')),/榮耀戰神<\/strong><small>Glory Valkyrie · UX-20[\s\S]*有排名 · #8<small>Usage 1\.8%/);
  const detail=detailMarkup(store,glory);
  for(const value of ['型號 UX-20','#8 · 有排名','1.8%','35.6%','191','10 筆 · 來源順序']) assert.ok(detail.includes(value),value);
  assert.match(detail,/固鎖統計[\s\S]*目前無固鎖統計/);
  assert.equal(glory.source.ratchets.length,0);
  assert.equal(glory.source.combos.length,10);
  assert.equal(entryStatus(glory),'有排名');
  assert.equal(entryRank(glory),'8');
  assert.equal(glory.source.combos[0].combo,'Glory Valkyrie K');
  const meta=store.category('blades').find(x=>x.raw.sourcePartName==='Glory Valkyrie');
  assert.equal(meta.entry,glory);
  assert.equal(meta.raw.popularity,0.31);
  assert.equal(glory.source.usage,'1.8%');
});
test('MetaBeys 明示拼字變體只依 sourceAliasOf 精確橋接，來源排名與文字保持不變', () => {
  const pairs=[
    ['Glary Valkyrie','Glory Valkyrie'], ['WizardRod','Wizard Rod'], ['SharkScale','Shark Scale'], ['Scale Shark','Shark Scale'],
    ['Scark Scale','Shark Scale'], ['AeroPegasus','Aero Pegasus'], ['Aero Pegaus','Aero Pegasus'], ['Areo Pegasus','Aero Pegasus'],
    ['Hover Wyern','Hover Wyvern'], ['Hovery Wyvern','Hover Wyvern'], ['Supress Superion','Suppress Superion'], ['Bahama Blitz','Bahamut Blitz'],
    ['Ceberus Blast','Cerberus Blast'], ['Goelm Rock','Golem Rock'], ['Meteo Dragoon','Meteor Dragoon'], ['Orochu Cluster','Orochi Cluster'],
    ['Pegaus Blast','Pegasus Blast'], ['Phoeniz Wing','Phoenix Wing'], ['Samurai Sabre','Samurai Saber'], ['SolEclipse','Sol Eclipse'],
    ['Tricerapress','Tricera Press'], ['T Rex','T-Rex']
  ];
  const rows=store.category('blades');
  for(const [sourceName,targetName] of pairs){
    const row=rows.find(item=>item.raw.sourcePartName===sourceName);
    assert.ok(row,sourceName);
    assert.equal(row.raw.identityMatchStatus,'alias_exact',sourceName);
    assert.equal(row.raw.sourceAliasOf,targetName,sourceName);
    assert.ok(Number(row.raw.rank)>0,sourceName);
    assert.equal(store.search(sourceName)[0],store.search(targetName)[0],sourceName);
    assert.equal(row.entry,store.search(targetName)[0],sourceName);
  }
  const glary=rows.find(item=>item.raw.sourcePartName==='Glary Valkyrie');
  assert.equal(glary.raw.canonicalId,'GLORY_VALKYRIE');
  assert.equal(entryName(glary.entry),'榮耀戰神');
  assert.equal(glary.entry,store.blade('glory-valkyrie'));
});
test('統計狀態不依固鎖陣列推測；有排名或任何客觀統計都不是無資料', () => {
  for(const source of [
    {statisticsStatus:'no_data',rank:'8',ratchets:[]},
    {statisticsStatus:'no_data',usage:'1.4%',ratchets:[]},
    {statisticsStatus:'no_data',firstRate:'34.3%',ratchets:[]},
    {statisticsStatus:'no_data',topCuts:'137',ratchets:[]},
    {statisticsStatus:'no_data',combos:[{combo:'Source combo'}],ratchets:[]},
    {statisticsStatus:'no_data',bits:[{part:'Kick (K)'}],ratchets:[]}
  ]) assert.notEqual(entryStatus({source}),STATUS.no_data);
  assert.equal(entryStatus({source:{statisticsStatus:'no_data',ratchets:[],combos:[],bits:[]}}),STATUS.no_data);
});
test('全資料搜尋與來源分類不重複建上蓋；未確認身分不被相似名稱合併', () => {
  const all=store.search('');
  assert.equal(all.length,store.entries.length);
  const names=all.map(entry=>normalizeName(entryName(entry)));
  assert.equal(new Set(names).size,names.length);
  const canonicalIds=all.map(entry=>(entry.source?.identityMatchStatus==='exact' && entry.source.canonicalId) || (entry.catalog?.identityMatchStatus==='exact' && entry.catalog.canonicalId) || entry.canonical?.canonicalId || entry.canonical?.updateId).filter(Boolean).map(normalizeName);
  assert.equal(new Set(canonicalIds).size,canonicalIds.length);
  for(const row of store.category('blades')) if(row.raw.canonicalId && row.raw.identityMatchStatus==='exact' && ['exact','alias_exact','model_verified_alias','user_confirmed','user_confirmed_alias'].includes(row.raw.catalogMatchStatus)){
    assert.equal(store.search(row.raw.canonicalId).filter(entry=>entry===row.entry).length,1,row.raw.sourcePartName);
  }
  assert.deepEqual(store.search('彈丸獅鷲').map(entry=>entry.slug),['bullet-griffon']);
  assert.deepEqual(store.search('蒼龍神劍').map(entry=>entry.slug),['dran-sword']);
  assert.deepEqual(store.search('飛龍凌空').map(entry=>entry.slug),['hover-wyvern']);
  assert.equal(store.category('blades').find(row=>row.raw.sourcePartName==='Pegaus Blast').entry,store.blade('pegasus-blast'));
  assert.notEqual(store.blade('wyvern-hover'),store.blade('hover-wyvern'));
  assert.notEqual(store.blade('aero-pegasus'),store.blade('pegasus-blast'));
  assert.equal(store.blade('doctor-doom').canonical,null);
  assert.equal(store.search('Doctor Doom')[0].source.name,'Doctor Doom');
  assert.match(searchMarkup(store.search('Doctor Doom')),/官方中文名待確認/);
  assert.equal(objectiveStatisticsHash(stats),OBJECTIVE_STATISTICS_HASH);
});
test('相容層明確 ID 橋接合併舊名稱；來源到來源連結不被別名碰撞阻斷', () => {
  const silver=store.blade('silver-wolf');
  for(const query of ['霜輝銀狼','銀狼','SILVER_WOLF','Silver Wolf']) assert.ok(store.search(query).includes(silver));
  assert.equal(store.category('blades').find(x=>x.raw.sourcePartName==='Silver Wolf').entry,silver);
  for(const row of store.category('blades')){
    const sources=store.entries.filter(x=>x.source && normalizeName(x.source.name)===normalizeName(row.raw.sourcePartName));
    if(sources.length===1)assert.equal(row.entry,sources[0],row.raw.sourcePartName);
  }
  const ambiguousDb={...db,blades:[{id:'A',aliases:['Shared']},{id:'B',aliases:['Shared']}],aliases:[],__v18:{},competitionStatistics:{...stats,beywatch:{...stats.beywatch,blades:[{name:'Shared',url:'https://beywatch.gg/blades/shared',canonicalId:'Shared',identityMatchStatus:'exact'}]}}};
  assert.equal(createStatisticsStore(ambiguousDb).blade('shared').canonical,null);
});
test('來源無 canonical 仍可採用型號驗證中文且不改寫來源身分', () => {
  const antler = store.blade('antler');
  assert.equal(antler.canonical,null);
  assert.equal(entryName(antler),'雄鹿鹿角');
  assert.equal(entryEnglish(antler),'Antler');
  assert.equal(entryStatus(antler),'未排名／樣本不足');
  assert.equal(entryRank(antler),'未排名');
  assert.match(detailMarkup(store,antler),/55\.6%/);
  assert.equal(stats.beywatch.blades.find(x=>x.name==='Antler').canonicalId,null);
});
test('ambiguous 不任選 canonical，即使來源附有 canonicalId 或相似名稱', () => {
  const ambiguous = {...wizard.source,identityMatchStatus:'ambiguous',catalogMatchStatus:'ambiguous_requires_model',displayNameZh:null};
  const s = createStatisticsStore({...db,competitionStatistics:{...stats,beywatch:{...stats.beywatch,blades:[ambiguous]}}});
  assert.equal(s.blade('wizard-rod').canonical,null);
  assert.equal(entryName(s.blade('wizard-rod')),'Wizard Rod');
});
test('未排名、无資料及 canonical-only 上蓋可搜尋進入，不以原裝填空', () => {
  const noData = store.blade('captain-america');
  assert.equal(entryStatus(noData),STATUS.no_available_competition_statistics);
  assert.ok(store.search('Captain America').includes(noData));
  assert.match(detailMarkup(store,noData),/目前無可用競賽統計/);
  assert.ok(store.entries.some(x=>x.canonical && !x.source));
  assert.equal(store.search('').length,store.entries.length);
  assert.equal(store.search('not-a-real-blade-zzzz').length,0);
});
test('第二層摘要與每一來源配置/固鎖/軸心明細保持來源順序和原數值', () => {
  const markup = detailMarkup(store,wizard);
  for(const value of ['60.6%','35.3%','6,527','54.4%','53.4%']) assert.ok(markup.includes(value));
  for(const source of stats.beywatch.blades) for(const kind of ['combos','ratchets','bits']) {
    const html = detailTableMarkup(source[kind],kind,true);
    assert.equal((html.match(/<tbody>[\s\S]*<\/tbody>/)?.[0].match(/<tr>/g)||[]).length,source[kind].length);
    assert.deepEqual(sourceRows(source[kind],true),source[kind]);
  }
});
test('超過 10 筆明細能展開全部；缺值不填零；原始配置文字不拆解', () => {
  const rows = Array.from({length:14},(_,i)=>({combo:`Source text ${i} <unchanged>`,firstRate:null,topCuts:null}));
  assert.equal(sourceRows(rows).length,10);
  assert.equal(sourceRows(rows,true).length,14);
  assert.match(detailTableMarkup(rows,'combos'),/顯示全部（14 筆）/);
  assert.match(detailTableMarkup(rows,'combos',true),/Source text 13 &lt;unchanged&gt;/);
  const html = detailTableMarkup([{part:'Low Rush (LR)',pick:'0.02%',firstRate:null}],'bits');
  assert.match(html,/0\.02%/);assert.match(html,/data-label="Top Cuts">—/);assert.doesNotMatch(html,/>0<|NaN/);
});
test('百分比、千位分隔、日期與連結安全處理，不改原始值', () => {
  assert.equal(formatValue('0.02%',true),'0.02%');
  assert.equal(formatValue(.02,true),'0.02%');
  assert.equal(formatValue(null),'—');assert.equal(formatValue(0),'0');
  assert.equal(formatValue('1,922'),'1,922');assert.equal(sourceNumber('1,922'),1922);
  assert.equal(formatDate(null),'來源未公開更新日期');assert.equal(formatDate('bad'),'來源未公開更新日期');
  assert.equal(safeUrl('javascript:alert(1)'),null);
  assert.doesNotMatch(sourceInfo({...stats,metaBeys:{...stats.metaBeys,sourceUrl:null}},'metaBeys'),/href=|Invalid Date/);
  assert.match(searchMarkup([{slug:'safe',source:{name:'<img onerror=alert(1)>',statisticsStatus:'ranked',rank:null},canonical:null}]),/&lt;img/);
});
test('來源 slug / canonical 路由可往返，錯誤編碼安全且不使用索引', () => {
  for(const entry of store.entries) assert.equal(store.blade(readRoute(bladeHref(entry).split('.html')[1])),entry);
  assert.equal(readRoute('#/blades/%'),null);
  assert.match(detailMarkup(store,null),/找不到這個上蓋/);
  assert.equal(new Set(store.entries.map(x=>x.slug)).size,store.entries.length);
});
test('同一 JSON 初始化只 fetch 一次，切分類與搜尋不重抓；失敗可重試', async () => {
  let calls=0;
  const load = makeStatisticsLoader(async(url,options)=>{calls++;assert.equal(options.cache,'no-cache');return{ok:true,json:async()=>db};});
  const [a,b] = await Promise.all([load(),load()]);
  a.category('bits');a.search('Wizard');assert.equal(a,b);assert.equal(calls,1);
  let failures=0;
  const retry=makeStatisticsLoader(async()=>{if(!failures++)throw Error('offline');return{ok:true,json:async()=>db};});
  await assert.rejects(retry(),/offline/);assert.ok(await retry());
  await assert.rejects(makeStatisticsLoader(async()=>({ok:false,status:404}))(),/404/);
  assert.throws(()=>createStatisticsStore({}),/尚未提供/);
});
test('兩層手機頁籤 ARIA、鍵盤處理、四欄/兩欄/單欄規則存在', () => {
  const html = tabsMarkup(CATEGORIES,'bits','category');
  assert.equal((html.match(/aria-selected="true"/g)||[]).length,1);
  assert.match(html,/id="category-tab-bits" role="tab" aria-selected="true"/);
  assert.match(read('competition-stats.css'),/min-width:1400px/);
  assert.match(read('competition-stats.css'),/\.ranking-panel:not\(\.mobile-active\)/);
  assert.match(read('competition-stats.css'),/\.detail-panel:not\(\.mobile-active\)/);
  assert.match(read('competition-stats.js'),/ArrowLeft.*ArrowRight.*Home.*End/);
  for(const id of ['load-state','error-state','retry-load']) assert.ok(read('competition-stats.html').includes(id));
});
test('競賽統計密度樣式保留可讀列高、44px 觸控區與底部安全區', () => {
  const css=read('competition-stats.css'),html=read('competition-stats.html');
  for(const token of ['--stats-control:44px','--stats-panel-head:44px','--stats-table-head:34px','--stats-row:44px','--stats-row-bilingual:50px']) assert.match(css,new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
  assert.match(css,/\.stats-tabs button\{[^}]*min-height:44px/);
  assert.match(css,/\.summary-metrics>div\{[^}]*min-height:70px/);
  assert.match(css,/padding:62px 12px calc\(76px \+ env\(safe-area-inset-bottom\)\)/);
  assert.match(css,/\.detail-table tr\{[^}]*min-height:60px/);
  assert.match(css,/\.detail-table \.number\{[^}]*white-space:nowrap/);
  assert.doesNotMatch(css,/transform\s*:\s*scale|height\s*:\s*100vh|overflow\s*:\s*hidden[^}]*\.stats-main/);
  assert.match(html,/支援中文、英文、日文及零件 ID/);
  assert.match(html,/search-keyboard-help[^>]*class="sr-only"/);
});
test('統計顯示只用客觀來源，不重新引入分數/推薦/勝率解讀；僅保留使用者指定警語', () => {
  const html = Object.keys(CATEGORIES).map(key=>categoryMarkup(store,key,true)).join('') + store.entries.map(x=>detailMarkup(store,x)).join('');
  assert.doesNotMatch(html.replaceAll(WARNING,''),/勝率|Tier|最佳配置|推薦配置|最近上榜紀錄|協同效果|攻擊型|持久型|防守型|平衡型/);
  const code = ['competition-stats-data.js','competition-stats-view.js','competition-stats.js'].map(read).join('');
  assert.doesNotMatch(code,/recommendedBits|comboScore|inventoryRecommendation|independentTier|stockBonus|localStorage|indexedDB|\.sort\(/);
});

// ===== D-016 importer behaviour (R3). Every case runs the real importer in its
// own temporary workspace; the project's snapshots and database are never used
// as a write target. =====
const IMPORTER=path.resolve('scripts/import-competition-statistics.mjs');
const DB_FILE='beyblade_x_database_v1_zhTW.json';
const HISTORY='competition-statistics';
const LOCK='.competition-statistics-import.lock';
const snapshotName=date=>`beyblade_x_competition_statistics_${date}.json`;
// M-6: the newest verified snapshot, derived from the history directory and
// cross-checked against the database binding, never a hard-coded date.
const LATEST=fs.readdirSync(HISTORY).filter(name=>/^beyblade_x_competition_statistics_\d{4}-\d{2}-\d{2}\.json$/.test(name)).sort().at(-1);
assert.equal(`${HISTORY}/${LATEST}`,JSON.parse(read(DB_FILE)).competitionStatisticsImport.baselineFile,'database is bound to the newest snapshot');
const LATEST_DATE=LATEST.slice(34,44);
// Dates relative to the newest snapshot: day(7) is one week later.
const day=offset=>{const date=new Date(`${LATEST_DATE}T00:00:00Z`);date.setUTCDate(date.getUTCDate()+offset);return date.toISOString().slice(0,10);};
const escapeRegExp=text=>text.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&');
// A legitimate content change: one ranked Beywatch page reports another Top Cuts count.
const vary=(doc,tag)=>{const page=doc.competitionStatistics.beywatch.blades.find(item=>item.statisticsStatus==='ranked');page.topCuts=String(100000+[...tag].reduce((sum,char)=>(sum*31+char.charCodeAt(0))%800000,7));};
const bytesHash=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const statsSha=value=>crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
const projectState=()=>Object.fromEntries([DB_FILE,...fs.readdirSync(HISTORY).map(name=>`${HISTORY}/${name}`)].map(file=>[file,bytesHash(file)]));
const PROJECT_STATE_BEFORE=projectState();
const workspaces=[];
function workspace({history=[LATEST],dbEdit}={}) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'beyblade-r3-'));
  workspaces.push(dir);
  fs.mkdirSync(path.join(dir,HISTORY));
  fs.mkdirSync(path.join(dir,'incoming'));
  fs.writeFileSync(path.join(dir,'.competition-import-test-workspace'),'');
  for(const name of history) fs.copyFileSync(path.join(HISTORY,name),path.join(dir,HISTORY,name));
  if(dbEdit){
    const data=JSON.parse(read(DB_FILE));
    dbEdit(data);
    fs.writeFileSync(path.join(dir,DB_FILE),JSON.stringify(data,null,2)+'\n');
  } else fs.copyFileSync(DB_FILE,path.join(dir,DB_FILE));
  return dir;
}
// A newer input derived from the newest snapshot. Only dates (and whatever the
// test edits) change, so every source validation still applies.
function derived(dir,date,{keepCapturedAt=false,edit,name=snapshotName(date)}={}) {
  const doc=JSON.parse(read(path.join(HISTORY,LATEST)));
  doc.metadata.generatedAt=date;
  if(!keepCapturedAt) doc.competitionStatistics.capturedAt=date;
  if(edit) edit(doc);
  const file=path.join(dir,'incoming',name);
  fs.writeFileSync(file,JSON.stringify(doc,null,2)+'\n');
  return file;
}
function runImport(dir,input,env={}) {
  const result=spawnSync(process.execPath,[IMPORTER,input],{cwd:dir,encoding:'utf8',env:{...process.env,...env}});
  return {status:result.status,stdout:result.stdout,stderr:result.stderr,json:result.status===0?JSON.parse(result.stdout):null};
}
function runImportAsync(dir,input) {
  return new Promise(resolve=>{
    const child=spawn(process.execPath,[IMPORTER,input],{cwd:dir});
    let stdout='',stderr='';
    child.stdout.on('data',chunk=>{stdout+=chunk;});
    child.stderr.on('data',chunk=>{stderr+=chunk;});
    child.on('close',status=>resolve({status,stdout,stderr,json:status===0?JSON.parse(stdout):null}));
  });
}
// Byte hashes of everything outside incoming/, including leftover lock or temp files.
function state(dir) {
  const files={};
  for(const name of fs.readdirSync(dir)) if(name!=='incoming'&&name!==HISTORY) files[name]=bytesHash(path.join(dir,name));
  for(const name of fs.readdirSync(path.join(dir,HISTORY))) files[`${HISTORY}/${name}`]=bytesHash(path.join(dir,HISTORY,name));
  return files;
}
const dbIn=dir=>JSON.parse(fs.readFileSync(path.join(dir,DB_FILE),'utf8'));
const historyIn=dir=>fs.readdirSync(path.join(dir,HISTORY)).sort();
const withoutStatistics=data=>{const copy=structuredClone(data);delete copy.competitionStatistics;delete copy.competitionStatisticsImport;return copy;};
const ORIGINAL_DB=JSON.parse(read(DB_FILE));
function assertNoLeftovers(dir) {
  const names=fs.readdirSync(dir);
  assert.ok(!names.includes(LOCK),'lock left behind');
  assert.ok(!names.some(name=>name.endsWith('.tmp')),'temporary database file left behind');
}
function assertConsistent(dir) {
  const data=dbIn(dir);
  const names=historyIn(dir);
  assert.equal(data.competitionStatisticsImport.baselineFile,`${HISTORY}/${names.at(-1)}`,'database points at the latest snapshot');
  assert.equal(data.competitionStatisticsImport.sha256,statsSha(data.competitionStatistics));
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir,data.competitionStatisticsImport.baselineFile),'utf8')).competitionStatistics,data.competitionStatistics);
  assert.deepEqual(withoutStatistics(data),withoutStatistics(ORIGINAL_DB),'non-statistics data changed');
}
function assertRefused(result,pattern) {
  assert.notEqual(result.status,0,`expected refusal, got ${result.stdout}`);
  assert.match(result.stderr,pattern);
}

test('R3-1 首次匯入：沒有歷史快照與匯入紀錄時建立快照並寫入主資料', () => {
  const dir=workspace({history:[],dbEdit:data=>{delete data.competitionStatistics;delete data.competitionStatisticsImport;}});
  const input=path.join(dir,'incoming',LATEST);
  fs.copyFileSync(path.join(HISTORY,LATEST),input);
  // Expected content comes from the test input fixture itself (the newest snapshot), read before the import.
  const expected=JSON.parse(fs.readFileSync(input,'utf8')).competitionStatistics;
  const result=runImport(dir,input);
  assert.equal(result.status,0,result.stderr);
  assert.equal(result.json.outcome,'created');
  assert.deepEqual(historyIn(dir),[LATEST]);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir,HISTORY,LATEST),'utf8')),JSON.parse(read(path.join(HISTORY,LATEST))));
  assert.deepEqual(dbIn(dir).competitionStatistics,expected);
  assert.equal(dbIn(dir).competitionStatisticsImport.sha256,db.competitionStatisticsImport.sha256,'same hash algorithm as the stored record');
  assertConsistent(dir);
  assertNoLeftovers(dir);
});

test('R3-2 相同內容重跑：不新增快照、不更新主資料或任何時間欄位', () => {
  const dir=workspace();
  const before=state(dir);
  const copy=path.join(dir,'incoming',LATEST);
  fs.copyFileSync(path.join(HISTORY,LATEST),copy);
  const relabelled=derived(dir,day(2),{keepCapturedAt:true});
  for(const input of [copy,path.join(dir,HISTORY,LATEST),relabelled]) {
    const result=runImport(dir,input);
    assert.equal(result.status,0,result.stderr);
    assert.equal(result.json.changed,false);
    assert.deepEqual(state(dir),before);
  }
});

test('R3-3 不同內容：新增快照、保留所有舊檔且主資料格式相容；之後重跑不再寫入', () => {
  const dir=workspace();
  const oldHash=bytesHash(path.join(dir,HISTORY,LATEST));
  const input=derived(dir,day(7));
  const result=runImport(dir,input);
  assert.equal(result.status,0,result.stderr);
  assert.equal(result.json.outcome,'created');
  assert.deepEqual(historyIn(dir),[LATEST,snapshotName(day(7))]);
  assert.equal(bytesHash(path.join(dir,HISTORY,LATEST)),oldHash,'older snapshot unchanged');
  const data=dbIn(dir);
  assert.deepEqual(data.competitionStatistics,JSON.parse(read(input)).competitionStatistics);
  assert.deepEqual(Object.keys(data.competitionStatisticsImport),['capturedAt','sha256','sourceFileName','baselineFile']);
  assert.deepEqual(Object.keys(data),Object.keys(ORIGINAL_DB),'top-level field order unchanged');
  assertConsistent(dir);
  assertNoLeftovers(dir);
  const after=state(dir);
  assert.equal(runImport(dir,input).json.changed,false);
  assert.deepEqual(state(dir),after);
});

test('R3-4 同日期不同內容：中止且既有同名快照與主資料逐位元不變', () => {
  const dir=workspace();
  // keepCapturedAt: the date guard alone would not stop the rewrite of the older file below.
  assert.equal(runImport(dir,derived(dir,day(7),{keepCapturedAt:true,edit:doc=>{vary(doc,'first');}})).status,0);
  const before=state(dir);
  const other=derived(dir,day(7),{keepCapturedAt:true,edit:doc=>{vary(doc,'changed-same-day');}});
  assertRefused(runImport(dir,other),/already exists with different content[\s\S]*Refusing to overwrite a history snapshot/);
  assert.deepEqual(state(dir),before);
  // The same rule protects a snapshot that is not the latest one.
  assertRefused(runImport(dir,derived(dir,day(0),{keepCapturedAt:true,edit:doc=>{vary(doc,'rewrite-old');}})),/Refusing to overwrite a history snapshot/);
  assert.deepEqual(state(dir),before);
});

test('R3-5 匯入失敗：來源驗證不通過時快照目錄與主資料完全不變', () => {
  const dir=workspace();
  const before=state(dir);
  const cases=[
    [derived(dir,day(7),{edit:doc=>{doc.metadata.contentScope='analysis';}}),/objective-only/],
    [derived(dir,day(8),{edit:doc=>{doc.competitionStatistics.beywatch.sourceUpdatedAt=day(-17);}}),/regressed/],
    [derived(dir,day(9),{edit:doc=>{doc.competitionStatistics.metaBeys.categories.blades.pop();}}),/blades/],
    [derived(dir,day(10),{edit:doc=>{doc.metadata.generatedAt=day(11);}}),/metadata\.generatedAt/],
    // M-6: a back-dated input whose source dates are newer than its own completion date is refused by the date rules first.
    [derived(dir,day(-1),{keepCapturedAt:true,edit:doc=>{vary(doc,'back-dated');}}),/is after metadata\.generatedAt/]
  ];
  for(const [input,pattern] of cases) {
    assertRefused(runImport(dir,input),pattern);
    assert.deepEqual(state(dir),before);
  }
  // The D-016 date guard itself: a consistent input dated before the latest snapshot.
  const guarded=workspace();
  assert.equal(runImport(guarded,derived(guarded,day(7),{keepCapturedAt:true,edit:doc=>{vary(doc,'week');}})).status,0);
  const beforeGuard=state(guarded);
  assertRefused(runImport(guarded,derived(guarded,day(6),{keepCapturedAt:true,edit:doc=>{vary(doc,'back-dated');}})),/not newer than the latest snapshot/);
  assert.deepEqual(state(guarded),beforeGuard);
});

test('R3-6 內容等於較舊快照：拒絕匯入，不自動回退主資料', () => {
  const dir=workspace();
  // Newer snapshot with the same capturedAt, so only the history check can stop the rollback.
  assert.equal(runImport(dir,derived(dir,day(7),{keepCapturedAt:true,edit:doc=>{vary(doc,'newer');}})).status,0);
  const before=state(dir);
  const rollback=derived(dir,day(8),{keepCapturedAt:true});
  assertRefused(runImport(dir,rollback),/equals the older snapshot[\s\S]*Refusing to roll the database back/);
  assert.deepEqual(state(dir),before);
});

test('R3-7 主資料與最新快照不一致：停止，不覆蓋主資料', () => {
  const tampered=workspace({dbEdit:data=>{data.competitionStatistics.displayStatus='edited elsewhere';}});
  const before=state(tampered);
  assertRefused(runImport(tampered,derived(tampered,day(7))),/no longer matches competitionStatisticsImport\.sha256/);
  assert.deepEqual(state(tampered),before);

  const missing=workspace({history:[]});
  assertRefused(runImport(missing,derived(missing,day(7))),/which is missing from competition-statistics/);
  assert.deepEqual(historyIn(missing),[]);

  const unrecorded=workspace({dbEdit:data=>{delete data.competitionStatisticsImport;}});
  const older=JSON.parse(read(path.join(HISTORY,LATEST)));
  older.metadata.generatedAt=day(-4);
  fs.writeFileSync(path.join(unrecorded,HISTORY,snapshotName(day(-4))),JSON.stringify(older,null,2)+'\n');
  const beforeUnrecorded=state(unrecorded);
  assertRefused(runImport(unrecorded,derived(unrecorded,day(7))),/has no competitionStatisticsImport record/);
  assert.deepEqual(state(unrecorded),beforeUnrecorded);
});

test('R3-8 歷史快照缺損、混入非快照檔或 hash 不符：停止並回報', () => {
  const rewrite=(dir,edit)=>{const doc=JSON.parse(read(path.join(HISTORY,LATEST)));edit(doc);fs.writeFileSync(path.join(dir,HISTORY,LATEST),JSON.stringify(doc,null,2)+'\n');};
  const variants=[
    [dir=>fs.writeFileSync(path.join(dir,HISTORY,LATEST),fs.readFileSync(path.join(HISTORY,LATEST)).subarray(0,5000)),/is damaged or unreadable/],
    [dir=>fs.copyFileSync(path.join(HISTORY,LATEST),path.join(dir,HISTORY,LATEST.replace('.json',' (1).json'))),/Unexpected file/],
    [dir=>fs.writeFileSync(path.join(dir,HISTORY,'.import.tmp'),'{}'),/Unexpected file/],
    [dir=>rewrite(dir,doc=>{doc.competitionStatistics.displayStatus='altered';}),/hash mismatch/],
    [dir=>rewrite(dir,doc=>{doc.metadata.generatedAt=day(1);}),/filename date does not match/]
  ];
  for(const [damage,pattern] of variants) {
    const dir=workspace();
    damage(dir);
    const before=state(dir);
    assertRefused(runImport(dir,derived(dir,day(7))),pattern);
    assert.deepEqual(state(dir),before);
  }
});

test('R3-9 快照建立成功但主資料更新前中斷：保留快照，只在可驗證狀態下恢復', () => {
  const dir=workspace();
  const dbBefore=bytesHash(path.join(dir,DB_FILE));
  const input=derived(dir,day(7));
  const inputText=read(input);
  assertRefused(runImport(dir,input,{COMPETITION_IMPORT_FAULT:'after-snapshot'}),/Injected fault: after-snapshot/);
  assert.deepEqual(historyIn(dir),[LATEST,snapshotName(day(7))]);
  assert.equal(bytesHash(path.join(dir,DB_FILE)),dbBefore,'database not updated');
  assertNoLeftovers(dir);
  const interrupted=state(dir);
  // Anything but the exact same input is refused while the database is behind.
  assertRefused(runImport(dir,derived(dir,day(8))),new RegExp(`latest snapshot is ${escapeRegExp(snapshotName(day(7)))}`));
  assertRefused(runImport(dir,derived(dir,day(7),{edit:doc=>{vary(doc,'other');}})),/Refusing to overwrite a history snapshot/);
  assertRefused(runImport(dir,derived(dir,day(7),{edit:doc=>{doc.metadata.notes=['different metadata'];}})),/Recovery requires .* to equal the input exactly/);
  assert.deepEqual(state(dir),interrupted);
  // The exact same input finishes the database update without touching the snapshot.
  fs.writeFileSync(input,inputText);
  const snapshotHash=bytesHash(path.join(dir,HISTORY,snapshotName(day(7))));
  const recovered=runImport(dir,input);
  assert.equal(recovered.status,0,recovered.stderr);
  assert.equal(recovered.json.outcome,'recovered');
  assert.equal(bytesHash(path.join(dir,HISTORY,snapshotName(day(7)))),snapshotHash);
  assertConsistent(dir);
  assertNoLeftovers(dir);
  assert.equal(runImport(dir,input).json.changed,false);

  // Recovery is refused when the database is more than one snapshot behind.
  const behind=workspace();
  const left=[derived(behind,day(7)),derived(behind,day(8))];
  for(const file of left) fs.copyFileSync(file,path.join(behind,HISTORY,path.basename(file)));
  const beforeBehind=state(behind);
  assertRefused(runImport(behind,left[1]),new RegExp(`not the snapshot right before ${escapeRegExp(snapshotName(day(8)))}`));
  assert.deepEqual(state(behind),beforeBehind);
});

test('R3-9b 主資料在匯入途中被其他程序更新：不覆蓋，保留快照並清除暫存檔', async () => {
  const dir=workspace();
  const input=derived(dir,day(7));
  const dbPath=path.join(dir,DB_FILE);
  const child=spawn(process.execPath,[IMPORTER,input],{cwd:dir,env:{...process.env,COMPETITION_IMPORT_FAULT:'pause-before-db-rename'}});
  let stderr='';
  child.stderr.on('data',chunk=>{stderr+=chunk;});
  const closed=new Promise(resolve=>child.on('close',resolve));
  const deadline=Date.now()+20000;
  while(!fs.readdirSync(dir).some(name=>name.endsWith('.tmp'))) {
    assert.ok(Date.now()<deadline,'importer never reached the database write');
    await new Promise(resolve=>setTimeout(resolve,20));
  }
  fs.appendFileSync(dbPath,'\n');
  const changed=bytesHash(dbPath);
  assert.notEqual(await closed,0);
  assert.match(stderr,/was changed by another process during this import; not overwriting it/);
  assert.equal(bytesHash(dbPath),changed,'the other process\'s write is kept');
  assert.ok(historyIn(dir).includes(snapshotName(day(7))));
  assertNoLeftovers(dir);
});

test('R3-10主資料暫存檔寫入或改名前失敗：主資料不變、暫存檔清除，可重跑恢復', () => {
  for(const point of ['db-temp-write','before-db-rename']) {
    const dir=workspace();
    const dbBefore=bytesHash(path.join(dir,DB_FILE));
    const input=derived(dir,day(7));
    assertRefused(runImport(dir,input,{COMPETITION_IMPORT_FAULT:point}),new RegExp(`Injected fault: ${point}[\\s\\S]*is kept; ${DB_FILE.replaceAll('.','\\.')} was not updated`));
    assert.equal(bytesHash(path.join(dir,DB_FILE)),dbBefore);
    assert.ok(historyIn(dir).includes(snapshotName(day(7))));
    assertNoLeftovers(dir);
    assert.equal(runImport(dir,input).json.outcome,'recovered');
    assertConsistent(dir);
  }
});

test('R3-11 真實檔案系統改名失敗（唯讀主資料）：主資料不變、暫存檔清除', {skip:process.platform!=='win32'&&'rename over a read-only file only fails on Windows'}, () => {
  const dir=workspace();
  const dbPath=path.join(dir,DB_FILE);
  const dbBefore=bytesHash(dbPath);
  const input=derived(dir,day(7));
  fs.chmodSync(dbPath,0o444);
  try {
    assertRefused(runImport(dir,input),/EPERM|EACCES|operation not permitted/i);
    assert.equal(bytesHash(dbPath),dbBefore);
    assertNoLeftovers(dir);
  } finally {
    fs.chmodSync(dbPath,0o644);
  }
  assert.equal(runImport(dir,input).json.outcome,'recovered');
  assertConsistent(dir);
});

test('R3-11b 中斷注入只在測試工作區生效：正式目錄設定變數時直接停止、不寫入', () => {
  assert.ok(!fs.existsSync('.competition-import-test-workspace'),'the project must never contain the test marker');
  const dir=workspace();
  fs.rmSync(path.join(dir,'.competition-import-test-workspace'));
  const before=state(dir);
  assertRefused(runImport(dir,derived(dir,day(7)),{COMPETITION_IMPORT_FAULT:'after-snapshot'}),/outside a test workspace; unset it\. Nothing was imported/);
  assert.deepEqual(state(dir),before);
  fs.writeFileSync(path.join(dir,'.competition-import-test-workspace'),'');
  fs.mkdirSync(path.join(dir,'.git'));
  assertRefused(runImport(dir,derived(dir,day(7)),{COMPETITION_IMPORT_FAULT:'after-snapshot'}),/outside a test workspace/);
  fs.rmSync(path.join(dir,'.git'),{recursive:true});
  assertRefused(runImport(dir,derived(dir,day(7)),{COMPETITION_IMPORT_FAULT:'typo'}),/Unknown COMPETITION_IMPORT_FAULT/);
  assert.deepEqual(historyIn(dir),[LATEST]);
});

test('R3-12 匯入鎖：另一個匯入進行中時拒絕，不動快照、主資料或他人的鎖', () => {
  const dir=workspace();
  fs.writeFileSync(path.join(dir,LOCK),'{"pid":1}');
  const before=state(dir);
  assertRefused(runImport(dir,derived(dir,day(7))),/Another competition import is running/);
  assert.deepEqual(state(dir),before);
});

test('R3-13 兩個匯入程序同時執行：不覆寫快照、不遺失更新，結束狀態一致', async () => {
  for(let round=0;round<3;round+=1) {
    const same=workspace();
    const input=derived(same,day(7));
    const results=await Promise.all([runImportAsync(same,input),runImportAsync(same,input)]);
    assert.equal(results.filter(result=>result.json?.outcome==='created').length,1,JSON.stringify(results));
    for(const result of results) if(result.json?.outcome!=='created') assert.ok(result.json?.changed===false||/Another competition import is running/.test(result.stderr),result.stderr);
    assert.equal(fs.readFileSync(path.join(same,HISTORY,snapshotName(day(7))),'utf8'),read(input));
    assertConsistent(same);
    assertNoLeftovers(same);

    const different=workspace();
    const inputs=[derived(different,day(7)),derived(different,day(8))];
    const outcomes=await Promise.all(inputs.map(file=>runImportAsync(different,file)));
    for(const [index,result] of outcomes.entries()) {
      if(result.status===0) assert.equal(fs.readFileSync(path.join(different,HISTORY,path.basename(inputs[index])),'utf8'),read(inputs[index]),'created snapshot equals its own input');
      else assert.match(result.stderr,/Another competition import is running|not newer than the latest snapshot/);
    }
    assert.ok(outcomes.some(result=>result.status===0));
    assert.equal(bytesHash(path.join(different,HISTORY,LATEST)),bytesHash(path.join(HISTORY,LATEST)));
    assertConsistent(different);
    assertNoLeftovers(different);
  }
});

// ===== M-6B: dynamic validation, acknowledged changes and history replay.
// Every case runs the real importer in its own temporary workspace. =====
const ALL_ACCEPTANCES=['--accept-count-decrease','--accept-total-decrease','--accept-part-removal','--accept-source-page-removal','--accept-name-catalog-change','--accept-coverage-change'];
function runCli(dir,args,env={}) {
  const result=spawnSync(process.execPath,[IMPORTER,...args],{cwd:dir,encoding:'utf8',env:{...process.env,...env}});
  let json=null;
  try { json=JSON.parse(result.stdout); } catch {}
  return {status:result.status,stdout:result.stdout,stderr:result.stderr,json};
}
const checkReport=(dir,input,extra=[])=>runCli(dir,[input,'--check',...extra]);
const bound=(report,flags)=>[...flags,`--input-sha256=${report.inputSha256}`,`--baseline-sha256=${report.baselineSha256}`,`--history-sha256=${report.historySha256}`];
// The verified history the comparison uses: snapshots up to the database's bound snapshot.
const historyCorpusSha=dir=>{const bound=path.basename(dbIn(dir).competitionStatisticsImport.baselineFile);return statsSha(historyIn(dir).filter(name=>name<=bound).map(name=>[name,statsSha(JSON.parse(fs.readFileSync(path.join(dir,HISTORY,name),'utf8')).competitionStatistics)]));};
// Bindings for a forced attempt even when --check rejects the input early.
const forcedBinding=(dir,input)=>[`--input-sha256=${bytesHash(input)}`,`--baseline-sha256=${dbIn(dir).competitionStatisticsImport.sha256}`,`--history-sha256=${historyCorpusSha(dir)}`];
const latestDoc=()=>JSON.parse(read(path.join(HISTORY,LATEST)));
function writeWeek(dir,base,date,edit) {
  const doc=structuredClone(base);
  doc.metadata.generatedAt=date;
  doc.competitionStatistics.capturedAt=date;
  if(edit) edit(doc);
  const file=path.join(dir,'incoming',snapshotName(date));
  fs.writeFileSync(file,JSON.stringify(doc,null,2)+'\n');
  return {file,doc};
}
const shownDecimals=value=>String(value).includes('.')?String(value).split('.')[1].length:0;
// Re-derive Part Popularity at each row's own published precision.
function recomputePopularity(doc) {
  for(const rows of Object.values(doc.competitionStatistics.metaBeys.categories)) {
    const total=rows.reduce((sum,row)=>sum+row.appearances,0);
    for(const row of rows) row.popularity=Number((row.appearances/total*100).toFixed(shownDecimals(row.popularity)));
  }
}
function resort(rows) {
  rows.sort((a,b)=>b.appearances-a.appearances);
  rows.forEach((row,index)=>{row.rank=index+1;});
}
// More complete combos: one more blade, ratchet and bit each, as the source counts them.
function grow(doc,delta) {
  const mb=doc.competitionStatistics.metaBeys;
  for(const category of ['blades','ratchets','bits']) mb.categories[category][0].appearances+=delta;
  mb.sourceTotals.leaderboardCompleteCombos+=delta;
  mb.sourceTotals.homepageTopCutCombos+=delta;
  recomputePopularity(doc);
}
// The second ratchet overtakes the first.
function rankChange(doc) {
  const mb=doc.competitionStatistics.metaBeys,ratchets=mb.categories.ratchets;
  const lead=ratchets[0].sourcePartName,delta=ratchets[0].appearances-ratchets[1].appearances+5;
  ratchets[1].appearances+=delta;
  mb.categories.blades[0].appearances+=delta;mb.categories.bits[0].appearances+=delta;
  mb.sourceTotals.leaderboardCompleteCombos+=delta;mb.sourceTotals.homepageTopCutCombos+=delta;
  resort(ratchets);recomputePopularity(doc);
  return lead;
}
function addBeywatchPage(doc,slug) {
  const bw=doc.competitionStatistics.beywatch;
  const template=bw.blades.find(page=>page.statisticsStatus==='no_data');
  bw.blades.push({...structuredClone(template),name:`M6 ${slug}`,url:`https://beywatch.gg/blades/${slug}`,canonicalId:null,identityMatchStatus:'unmatched',catalogMatchStatus:'unmatched',displayNameZh:null,catalogEnglishName:null,catalogModels:[],catalogRecordIds:[]});
  bw.collectionTotals.sourceBladePages+=1;bw.collectionTotals.pagesWithoutStatistics+=1;
}
function addAssistBlade(doc,name) {
  const mb=doc.competitionStatistics.metaBeys,rows=mb.categories.assistBlades;
  const row={...structuredClone(rows.at(-1)),rank:rows.length+1,sourcePartName:name,appearances:0,popularity:0,uniqueEvents:0,uniquePlayers:0,canonicalId:null,identityMatchStatus:'unmatched'};
  for(const key of ['sourceAliasOf','catalogMatchStatus','displayNameZh','catalogEnglishName','catalogModels','catalogRecordIds']) delete row[key];
  rows.push(row);
  mb.collectionTotals.assistBlades+=1;
  recomputePopularity(doc);
}
// The source stops listing one blade; the other complete-combo categories lose the same appearances.
function removeBlade(doc,name) {
  const mb=doc.competitionStatistics.metaBeys,blades=mb.categories.blades;
  const [row]=blades.splice(blades.findIndex(item=>item.sourcePartName===name),1);
  for(const category of ['ratchets','bits']) mb.categories[category][0].appearances-=row.appearances;
  mb.sourceTotals.leaderboardCompleteCombos-=row.appearances;mb.sourceTotals.homepageTopCutCombos-=row.appearances;
  mb.collectionTotals.blades-=1;
  for(const category of ['blades','ratchets','bits']) resort(mb.categories[category]);
  recomputePopularity(doc);
  return row;
}
const metaRow=(doc,category,name)=>doc.competitionStatistics.metaBeys.categories[category].find(row=>row.sourcePartName===name);

test('M6-1 多期合法自然變化：數值、排名、新零件與新來源頁連續三週匯入，不需修改匯入器或測試', () => {
  const importerBefore=bytesHash(IMPORTER);
  const dir=workspace();
  let base=latestDoc(),overtaken=null;
  const weeks=[
    [day(7),doc=>{grow(doc,25);addBeywatchPage(doc,'m6-new-blade');}],
    [day(14),doc=>{grow(doc,40);overtaken=rankChange(doc);addAssistBlade(doc,'M6 New Assist');}],
    [day(21),doc=>{grow(doc,10);vary(doc,'week-3');}]
  ];
  for(const [date,edit] of weeks) {
    const {file,doc}=writeWeek(dir,base,date,edit);
    const check=checkReport(dir,file);
    assert.equal(check.status,0,check.stdout+check.stderr);
    assert.equal(check.json.expectedOutcome,'created');
    assert.deepEqual(check.json.requiredAcceptances,[]);
    const result=runImport(dir,file);
    assert.equal(result.status,0,result.stderr);
    assert.equal(result.json.outcome,'created');
    assertConsistent(dir);
    assertNoLeftovers(dir);
    base=doc;
  }
  const data=dbIn(dir).competitionStatistics;
  assert.ok(data.metaBeys.sourceTotals.leaderboardCompleteCombos>stats.metaBeys.sourceTotals.leaderboardCompleteCombos+75,'totals grew every week');
  assert.notEqual(data.metaBeys.categories.ratchets[0].sourcePartName,overtaken,'rank 1 changed');
  assert.ok(data.beywatch.blades.some(page=>page.url==='https://beywatch.gg/blades/m6-new-blade'));
  assert.ok(data.metaBeys.categories.assistBlades.some(row=>row.sourcePartName==='M6 New Assist'));
  assert.deepEqual(historyIn(dir),[LATEST,snapshotName(day(7)),snapshotName(day(14)),snapshotName(day(21))]);
  assert.equal(bytesHash(path.join(dir,HISTORY,LATEST)),bytesHash(path.join(HISTORY,LATEST)));
  const grown=createStatisticsStore(dbIn(dir));
  for(const key of Object.keys(CATEGORIES)) assert.equal(grown.category(key).length,data.metaBeys.categories[key].length);
  assert.equal(bytesHash(IMPORTER),importerBefore,'the importer was not edited');
});

test('M6-2 第一層結構與語意錯誤：拒絕寫入，任何確認參數都不能放行', () => {
  const dir=workspace();
  const before=state(dir);
  const firstExact=doc=>doc.competitionStatistics.metaBeys.categories.blades.find(row=>row.identityMatchStatus==='exact');
  const cases=[
    ['metadata.name',doc=>{delete doc.metadata.name;},/metadata\.name is required/],
    ['contentScope',doc=>{doc.metadata.contentScope='analysis';},/objective-only/],
    ['statistics schemaVersion',doc=>{doc.competitionStatistics.schemaVersion='2.0';},/Unsupported competitionStatistics\.schemaVersion/],
    ['metadata schemaVersion',doc=>{doc.metadata.schemaVersion='competition-statistics-only-v2';},/Unsupported metadata\.schemaVersion/],
    ['displayStatus',doc=>{doc.competitionStatistics.displayStatus='draft';},/Unknown competitionStatistics\.displayStatus/],
    ['Beywatch status',doc=>{doc.competitionStatistics.beywatch.blades[0].statisticsStatus='trending';},/unknown statisticsStatus trending/],
    ['identity status',doc=>{firstExact(doc).identityMatchStatus='probable';},/unknown identityMatchStatus probable/],
    ['catalog status',doc=>{firstExact(doc).catalogMatchStatus='guessed';},/unknown catalogMatchStatus guessed/],
    ['invalid row date',doc=>{doc.competitionStatistics.metaBeys.categories.bits[0].capturedAt='not-a-date';},/capturedAt must be a valid date/],
    ['date after completion',doc=>{doc.competitionStatistics.capturedAt=day(9);},/is after metadata\.generatedAt/],
    ['filename date',doc=>{doc.metadata.generatedAt=day(6);},/metadata\.generatedAt/],
    ['missing category',doc=>{delete doc.competitionStatistics.metaBeys.categories.assistBlades;},/MetaBeys categories must be exactly/],
    ['duplicate part',doc=>{const rows=doc.competitionStatistics.metaBeys.categories.bits;rows[1].sourcePartName=rows[0].sourcePartName;},/duplicate part in bits/],
    ['duplicate page',doc=>{const pages=doc.competitionStatistics.beywatch.blades;pages[1].url=pages[0].url;},/Beywatch page URLs must be unique/],
    ['rank order',doc=>{doc.competitionStatistics.metaBeys.categories.blades[2].rank=2;},/rank 2, expected 3/],
    ['negative count',doc=>{doc.competitionStatistics.metaBeys.categories.assistBlades.at(-1).appearances=-1;},/appearances must be a non-negative integer/],
    ['fractional count',doc=>{doc.competitionStatistics.metaBeys.categories.assistBlades.at(-1).uniquePlayers=0.5;},/uniquePlayers must be a non-negative integer/],
    ['numeric text',doc=>{doc.competitionStatistics.metaBeys.categories.ratchets[0].appearances=String(doc.competitionStatistics.metaBeys.categories.ratchets[0].appearances);},/appearances must be a non-negative integer/],
    ['popularity range',doc=>{doc.competitionStatistics.metaBeys.categories.blades[0].popularity=101;},/popularity must be a percentage between 0 and 100/],
    ['Beywatch percentage range',doc=>{doc.competitionStatistics.beywatch.blades.find(page=>page.statisticsStatus==='ranked').usage='100.1%';},/usage 100\.1% is not a percentage/],
    ['Beywatch count text',doc=>{doc.competitionStatistics.beywatch.blades.find(page=>page.statisticsStatus==='ranked').topCuts='12,34';},/topCuts 12,34 is not a count/],
    ['declared category total',doc=>{doc.competitionStatistics.metaBeys.collectionTotals.blades+=1;},/blades: \d+ rows but collectionTotals declares/],
    ['declared Beywatch total',doc=>{doc.competitionStatistics.beywatch.collectionTotals.comboRows+=1;},/collectionTotals\.comboRows/],
    ['complete-combo totals',doc=>{doc.competitionStatistics.metaBeys.categories.bits[0].appearances+=1;recomputePopularity(doc);},/bits: \d+ appearances, but the complete-combo total is/],
    ['popularity relation',doc=>{doc.competitionStatistics.metaBeys.categories.blades[0].popularity+=3;},/popularity .* does not match/],
    ['ranked page order',doc=>{const ranked=doc.competitionStatistics.beywatch.blades.filter(page=>page.statisticsStatus==='ranked');ranked[0].rank=ranked[1].rank;},/ranks 1\.\.\d+ once each/],
    ['page without statistics',doc=>{doc.competitionStatistics.beywatch.blades.find(page=>page.statisticsStatus==='no_data').usage='1.0%';},/without statistics must have null values/],
    ['source name',doc=>{doc.competitionStatistics.metaBeys.categories.blades[0].source='Beywatch';},/source Beywatch is not MetaBeys/],
    ['http source',doc=>{doc.competitionStatistics.metaBeys.sourceUrl='http://www.metabeys.com/leaderboard';},/not an allowed MetaBeys address/],
    ['look-alike suffix',doc=>{doc.competitionStatistics.metaBeys.sourceUrl='https://www.metabeys.com.evil.test/leaderboard';},/not an allowed MetaBeys address/],
    ['look-alike prefix',doc=>{doc.competitionStatistics.metaBeys.categories.blades[0].sourceUrl='https://evilwww.metabeys.com/leaderboard';},/not an allowed MetaBeys address/],
    ['user-info trick',doc=>{doc.competitionStatistics.metaBeys.categories.blades[0].sourceUrl='https://www.metabeys.com@evil.test/leaderboard';},/not an allowed MetaBeys address/],
    ['look-alike Beywatch page',doc=>{doc.competitionStatistics.beywatch.blades[0].url='https://beywatch.gg.evil.test/blades/x';},/not an allowed Beywatch blade page/],
    ['other Beywatch host',doc=>{doc.competitionStatistics.beywatch.sourceUrl='https://notbeywatch.gg/';},/not an allowed Beywatch address/],
    ['forbidden tier',doc=>{doc.competitionStatistics.metaBeys.categories.blades[0].tier='S';},/Forbidden field \.competitionStatistics\.metaBeys\.categories\.blades\[0\]\.tier/],
    ['forbidden recommendation',doc=>{doc.competitionStatistics.beywatch.blades[0].recommendedCombos=[];},/Forbidden field .*recommendedCombos/],
    ['forbidden rank elsewhere',doc=>{doc.competitionStatistics.beywatch.blades[0].combos.push({combo:'X 1-60F',firstRate:'1.0%',topCuts:'1',rank:1});},/Forbidden field .*combos\[\d+\]\.rank/],
    ['Wheel category',doc=>{doc.competitionStatistics.metaBeys.categories.blades.at(-1).sourcePartName='Wheel';},/Wheel is an assist blade/],
    ['category value',doc=>{doc.competitionStatistics.metaBeys.categories.bits[0].category='ratchet';},/category ratchet does not belong to bits/],
    ['combined sources',doc=>{doc.competitionStatistics.sourceSeparation.percentagesAveragedOrAdded=true;},/sourceSeparation/],
    ['alias target',doc=>{metaRow(doc,'blades','Glary Valkyrie').sourceAliasOf='Nobody';},/alias_exact must name another part/],
    ['extra top-level data',doc=>{doc.analysis={};},/may only contain metadata and competitionStatistics/]
  ];
  for(const [label,edit,pattern] of cases) {
    const input=derived(dir,day(7),{edit});
    const check=checkReport(dir,input);
    assert.equal(check.status,1,label);
    assert.equal(check.json.expectedOutcome,'rejected',label);
    assert.ok(check.json.errors.some(error=>pattern.test(error)),`${label}: ${JSON.stringify(check.json.errors)}`);
    assertRefused(runImport(dir,input),pattern);
    assertRefused(runCli(dir,[input,...ALL_ACCEPTANCES,...forcedBinding(dir,input)]),pattern);
    assert.deepEqual(state(dir),before,label);
  }
  // A non-finite number cannot even be written as JSON by a generator; it arrives as 1e400.
  const infinite=derived(dir,day(7));
  fs.writeFileSync(infinite,read(infinite).replace(/"popularity": [0-9.]+/,'"popularity": 1e400'));
  assertRefused(runImport(dir,infinite),/popularity must be a percentage/);
  assert.deepEqual(state(dir),before);
});

test('M6-3 合法格式不被誤判：來源網址 query 改變、備註文字、顯示精度邊界', () => {
  const dir=workspace();
  const queryChange=derived(dir,day(7),{edit:doc=>{for(const rows of Object.values(doc.competitionStatistics.metaBeys.categories)) for(const row of rows) row.sourceUrl='https://www.metabeys.com/leaderboard?kind=part&tf=all&page=1';doc.metadata.notes=[...doc.metadata.notes,'Tier、recommend、synergy 只是備註文字，不是欄位。'];}});
  const result=runImport(dir,queryChange);
  assert.equal(result.status,0,result.stderr);
  // Part Popularity tolerance follows the decimals the source shows: within half
  // a unit of the last shown digit passes, the neighbouring value fails.
  const base=JSON.parse(read(queryChange));
  const pick=(predicate)=>{
    for(const [category,rows] of Object.entries(base.competitionStatistics.metaBeys.categories)) {
      const total=rows.reduce((sum,row)=>sum+row.appearances,0);
      for(const [index,row] of rows.entries()) {
        const share=row.appearances/total*100,shown=shownDecimals(row.popularity);
        if(predicate(shown,share)) return {category,index,share,shown};
      }
    }
  };
  for(const shown of [0,2]) {
    const candidates=share=>{const scaled=Math.round(share*10**shown),next=share*10**shown>scaled?scaled+1:scaled-1;return [scaled/10**shown,next/10**shown].map(value=>Number(value.toFixed(shown)));};
    const target=pick((decimals,share)=>decimals===shown&&Math.abs(share*10**shown-Math.round(share*10**shown))<0.3&&candidates(share).every(value=>value>=0&&shownDecimals(value)===shown));
    assert.ok(target,`a row shown with ${shown} decimals`);
    const [rounded,other]=candidates(target.share);
    for(const [value,accepted] of [[rounded,true],[other,false]]) {
      const input=writeWeek(dir,base,day(14),doc=>{doc.competitionStatistics.metaBeys.categories[target.category][target.index].popularity=value;}).file;
      const check=checkReport(dir,input);
      assert.equal(check.json.expectedOutcome,accepted?'created':'rejected',`${value} for share ${target.share} (${shown} decimals): ${JSON.stringify(check.json.errors)}`);
    }
  }
});

test('M6-4 第二層身分保護：已確認身分退步一律拒絕，總數增加或確認參數都不能放行', () => {
  const dir=workspace();
  const before=state(dir);
  const cases=[
    ['canonical replaced',doc=>{metaRow(doc,'blades','Shark Scale').canonicalId='SOMETHING_ELSE';},/Shark Scale: exact SHARK_SCALE became exact SOMETHING_ELSE/],
    ['exact downgraded',doc=>{const row=metaRow(doc,'blades','Phoenix Wing');row.identityMatchStatus='unmatched';row.canonicalId=null;},/Phoenix Wing: exact PHOENIX_WING became unmatched/],
    ['same count, swapped identities',doc=>{const a=metaRow(doc,'blades','Shark Scale'),b=metaRow(doc,'blades','Phoenix Wing');[a.canonicalId,b.canonicalId]=[b.canonicalId,a.canonicalId];},/^(?=[\s\S]*Shark Scale: exact SHARK_SCALE became exact PHOENIX_WING)(?=[\s\S]*Phoenix Wing: exact PHOENIX_WING became exact SHARK_SCALE)/],
    ['exactMatches up, one identity down',doc=>{doc.competitionStatistics.identityReport.exactMatches+=10;const row=metaRow(doc,'blades','Phoenix Wing');row.identityMatchStatus='unmatched';row.canonicalId=null;},/Phoenix Wing: exact PHOENIX_WING became unmatched/],
    ['alias_exact lost',doc=>{const row=metaRow(doc,'blades','Glary Valkyrie');row.identityMatchStatus='unmatched';delete row.sourceAliasOf;},/Glary Valkyrie: alias_exact of Glory Valkyrie \(GLORY_VALKYRIE\) became unmatched/],
    ['alias_exact retargeted',doc=>{metaRow(doc,'blades','Glary Valkyrie').sourceAliasOf='Wizard Rod';},/Glary Valkyrie: alias_exact of Glory Valkyrie/],
    ['confirmed name rewritten',doc=>{metaRow(doc,'blades','Shark Scale').displayNameZh='改寫名稱';},/Shark Scale: confirmed Chinese name 鮫鯊狂鱗 \(exact\) became 改寫名稱/],
    ['confirmed name unconfirmed',doc=>{metaRow(doc,'blades','Rock Golem').catalogMatchStatus='unmatched';},/Rock Golem: confirmed Chinese name 魔像奇岩 \(model_verified_alias\) became 魔像奇岩 \(unmatched\)/],
    ['Beywatch page name rewritten',doc=>{doc.competitionStatistics.beywatch.blades.find(page=>page.name==='Antler').displayNameZh='別的名字';},/https:\/\/beywatch\.gg\/blades\/antler: confirmed Chinese name 雄鹿鹿角/]
  ];
  for(const [label,edit,pattern] of cases) {
    const input=derived(dir,day(7),{edit});
    const check=checkReport(dir,input);
    assert.equal(check.json.expectedOutcome,'rejected',label);
    assert.ok(pattern.test(check.json.errors.join('\n')),`${label}: ${JSON.stringify(check.json.errors)}`);
    assertRefused(runImport(dir,input),pattern);
    assertRefused(runCli(dir,[input,...ALL_ACCEPTANCES,...forcedBinding(dir,input)]),pattern);
    assert.deepEqual(state(dir),before,label);
  }
  // The same part may carry different legitimate source names per source; each
  // record is protected on its own (MetaBeys WizardRod alias, Beywatch Wizard Rod page).
  const wizardPage=derived(dir,day(7),{edit:doc=>{const page=doc.competitionStatistics.beywatch.blades.find(item=>item.name==='Wizard Rod');page.canonicalId='OTHER';}});
  assertRefused(runImport(dir,wizardPage),/canonicalId regressed for Wizard Rod/);
  // An exact identity may become an explicit alias of the same canonical identity.
  const explicitAlias=derived(dir,day(7),{edit:doc=>{const row=metaRow(doc,'blades','Shark Scale');row.identityMatchStatus='alias_exact';row.sourceAliasOf='Wizard Rod';}});
  assert.equal(runImport(dir,explicitAlias).status,0);
});

test('M6-5 身分消失後重新出現：仍依驗證過的歷史保護；消失需分項確認並綁定雜湊', () => {
  const dir=workspace();
  const removed=writeWeek(dir,latestDoc(),day(7),doc=>{removeBlade(doc,'Glary Valkyrie');});
  const check=checkReport(dir,removed.file);
  assert.equal(check.json.expectedOutcome,'requires-acceptance');
  assert.deepEqual(check.json.requiredAcceptances.map(item=>item.flag).sort(),['--accept-count-decrease','--accept-part-removal','--accept-total-decrease']);
  assert.ok(check.json.identities.removed.includes('MetaBeys blades: Glary Valkyrie'));
  const before=state(dir);
  assertRefused(runImport(dir,removed.file),/needs an explicit acceptance[\s\S]*--accept-part-removal: MetaBeys blades no longer lists Glary Valkyrie/);
  assert.deepEqual(state(dir),before);
  const accepted=runCli(dir,[removed.file,...bound(check.json,['--accept-count-decrease','--accept-part-removal','--accept-total-decrease'])]);
  assert.equal(accepted.status,0,accepted.stderr);
  assertConsistent(dir);
  // It returns, but no longer as the confirmed alias: refused although the latest snapshot does not list it.
  const regressed=writeWeek(dir,latestDoc(),day(14),doc=>{const row=metaRow(doc,'blades','Glary Valkyrie');row.identityMatchStatus='unmatched';delete row.sourceAliasOf;});
  const regressedCheck=checkReport(dir,regressed.file);
  assert.equal(regressedCheck.json.expectedOutcome,'rejected');
  assert.ok(regressedCheck.json.identities.reappeared.includes('MetaBeys blades: Glary Valkyrie'));
  assert.match(regressedCheck.json.errors.join('\n'),/Glary Valkyrie: alias_exact of Glory Valkyrie/);
  const afterRemoval=state(dir);
  assertRefused(runImport(dir,regressed.file),/Glary Valkyrie: alias_exact of Glory Valkyrie/);
  assert.deepEqual(state(dir),afterRemoval);
  // It returns with the same confirmed identity: a normal import.
  const restored=writeWeek(dir,latestDoc(),day(15));
  assert.equal(runImport(dir,restored.file).status,0);
  assert.ok(metaRow({competitionStatistics:dbIn(dir).competitionStatistics},'blades','Glary Valkyrie'));
});

test('M6-6 nameCatalog：合法變更需 --accept-name-catalog-change；確認參數不能覆蓋已確認名稱', () => {
  const dir=workspace();
  const addition=doc=>{const catalog=doc.competitionStatistics.nameCatalog;catalog.unresolved.push({...catalog.unresolved[0],sourceName:'M6 New Source Name'});catalog.unresolvedCount+=1;};
  const legit=writeWeek(dir,latestDoc(),day(7),addition);
  const check=checkReport(dir,legit.file);
  assert.equal(check.json.expectedOutcome,'requires-acceptance');
  assert.deepEqual(check.json.requiredAcceptances.map(item=>item.flag),['--accept-name-catalog-change']);
  assert.deepEqual(check.json.nameCatalog,{changed:true,fields:['unresolvedCount','unresolved']});
  assertRefused(runImport(dir,legit.file),/--accept-name-catalog-change/);
  const rewrite=writeWeek(dir,latestDoc(),day(8),doc=>{addition(doc);metaRow(doc,'blades','Shark Scale').displayNameZh='改寫名稱';});
  const before=state(dir);
  const rewriteCheck=checkReport(dir,rewrite.file);
  assertRefused(runCli(dir,[rewrite.file,...bound(rewriteCheck.json,['--accept-name-catalog-change'])]),/confirmed Chinese name 鮫鯊狂鱗/);
  assert.deepEqual(state(dir),before);
  const accepted=runCli(dir,[legit.file,...bound(check.json,['--accept-name-catalog-change'])]);
  assert.equal(accepted.status,0,accepted.stderr);
  assertConsistent(dir);
});

test('M6-7 分項確認參數：錯誤、部分、未知、未綁定或過期的確認一律拒絕', () => {
  const dir=workspace();
  const before=state(dir);
  // Two kinds of difference at once: a part removal (with its count and total decrease) and a coverage change.
  const input=writeWeek(dir,latestDoc(),day(14),doc=>{removeBlade(doc,'Glary Valkyrie');doc.competitionStatistics.beywatch.sourceUrl='https://beywatch.gg/?region=all';}).file;
  const check=checkReport(dir,input);
  const needed=check.json.requiredAcceptances.map(item=>item.flag).sort();
  assert.deepEqual(needed,['--accept-count-decrease','--accept-coverage-change','--accept-part-removal','--accept-total-decrease']);
  const attempts=[
    [[input],/needs an explicit acceptance/],
    [[input,...bound(check.json,['--accept-name-catalog-change'])],/Acceptance not needed for this input: --accept-name-catalog-change/],
    [[input,...bound(check.json,['--accept-count-decrease'])],/needs an explicit acceptance[\s\S]*--accept-total-decrease/],
    [[input,...bound(check.json,needed.filter(flag=>flag!=='--accept-coverage-change'))],/--accept-coverage-change: Beywatch sourceUrl/],
    [[input,...bound(check.json,[...needed,'--accept-source-page-removal'])],/Acceptance not needed for this input: --accept-source-page-removal/],
    [[input,...needed],/must be bound with --input-sha256, --baseline-sha256 and --history-sha256/],
    [[input,`--input-sha256=${check.json.inputSha256}`,`--baseline-sha256=${check.json.baselineSha256}`],/only used together with an acceptance flag/],
    [[input,'--force'],/Unknown or malformed argument: --force/],
    [[input,'--skip-validation'],/Unknown or malformed argument: --skip-validation/],
    [[input,'--accept-all'],/Unknown or malformed argument: --accept-all/],
    [[input,'--accept-count-decrease=yes'],/Unknown or malformed argument/],
    [[input,'--check','--check'],/more than once/],
    [[input,input],/Only one input file/],
    [[input,...bound(check.json,needed).map(arg=>arg.startsWith('--input-sha256=')?`--input-sha256=${'0'.repeat(64)}`:arg)],/Input file changed since --check/]
  ];
  for(const [args,pattern] of attempts) {
    assertRefused(runCli(dir,args),pattern);
    assert.deepEqual(state(dir),before,args.join(' '));
  }
  // The input bytes change after --check (same JSON, one more newline): refused.
  const original=read(input);
  fs.appendFileSync(input,'\n');
  assertRefused(runCli(dir,[input,...bound(check.json,needed)]),/Input file changed since --check/);
  fs.writeFileSync(input,original);
  // The baseline changes after --check (another week was imported first): refused.
  assert.equal(runImport(dir,derived(dir,day(7),{edit:doc=>{vary(doc,'between');}})).status,0);
  const afterOther=state(dir);
  assertRefused(runCli(dir,[input,...bound(check.json,needed)]),/Comparison baseline changed since --check/);
  assert.deepEqual(state(dir),afterOther);
  // A fresh check against the new baseline, with exactly the listed acceptances, imports.
  const fresh=checkReport(dir,input);
  const result=runCli(dir,[input,...bound(fresh.json,fresh.json.requiredAcceptances.map(item=>item.flag))]);
  assert.equal(result.status,0,result.stderr);
  assertConsistent(dir);
  // The same content again needs no acceptance; giving one is refused.
  assertRefused(runCli(dir,[input,...bound(fresh.json,['--accept-count-decrease'])]),/nothing needs acceptance/);
});

test('M6-8 --check 唯讀：不建立鎖或暫存檔、不寫入；鎖存在或讀取中基準改變時結果無效', async () => {
  const dir=workspace();
  const before=state(dir);
  const names=()=>fs.readdirSync(dir).sort();
  const topLevel=names();
  const inputs={created:derived(dir,day(7),{edit:doc=>{vary(doc,'check');}}),acceptance:writeWeek(dir,latestDoc(),day(8),doc=>{removeBlade(doc,'Glary Valkyrie');}).file,rejected:derived(dir,day(9),{edit:doc=>{doc.competitionStatistics.schemaVersion='9';}}),unchanged:path.join(dir,HISTORY,LATEST)};
  for(const [expected,input] of Object.entries({created:inputs.created,'requires-acceptance':inputs.acceptance,rejected:inputs.rejected,unchanged:inputs.unchanged})) {
    const check=checkReport(dir,input);
    assert.equal(check.json.expectedOutcome,expected);
    for(const key of ['mode','inputFile','inputSha256','errors','requiredAcceptances','expectedOutcome','valid','dates']) assert.ok(key in check.json,`${expected}: ${key}`);
    if(expected!=='rejected') for(const key of ['baselineSha256','baselineSnapshot']) assert.ok(check.json[key],`${expected}: ${key}`);
    if(expected==='created'||expected==='requires-acceptance') for(const key of ['differences','identities','nameCatalog']) assert.ok(check.json[key],`${expected}: ${key}`);
    assert.equal(check.json.inputSha256,bytesHash(input));
    assert.deepEqual(names(),topLevel);
    assert.deepEqual(state(dir),before);
  }
  // Acceptance flags may be previewed with --check.
  const preview=checkReport(dir,inputs.acceptance);
  assert.equal(runCli(dir,[inputs.acceptance,'--check',...bound(preview.json,preview.json.requiredAcceptances.map(item=>item.flag))]).json.expectedOutcome,'created');
  // An import lock makes the check invalid, and the check never removes it.
  fs.writeFileSync(path.join(dir,LOCK),'{"pid":1}');
  const locked=checkReport(dir,inputs.created);
  assert.equal(locked.status,1);
  assert.equal(locked.json.valid,false);
  assert.match(locked.json.errors.join('\n'),/import is running or was interrupted/);
  assert.ok(fs.existsSync(path.join(dir,LOCK)));
  fs.rmSync(path.join(dir,LOCK));
  // The database changes while the check is reading: the result is marked unstable.
  const child=spawn(process.execPath,[IMPORTER,inputs.created,'--check'],{cwd:dir,env:{...process.env,COMPETITION_IMPORT_FAULT:'pause-before-check-verify'}});
  let stdout='';
  child.stdout.on('data',chunk=>{stdout+=chunk;});
  const closed=new Promise(resolve=>child.on('close',resolve));
  await new Promise(resolve=>setTimeout(resolve,2000));
  fs.appendFileSync(path.join(dir,DB_FILE),'\n');
  assert.equal(await closed,1);
  const unstable=JSON.parse(stdout);
  assert.equal(unstable.expectedOutcome,'unstable');
  assert.equal(unstable.valid,false);
  assert.match(unstable.errors.join('\n'),/Baseline not stable: beyblade_x_database_v1_zhTW\.json changed during the check/);
});

test('M6-9 D-016：確認後的匯入中斷時，以同一指令恢復；確認參數不改變恢復條件', () => {
  const dir=workspace();
  const input=writeWeek(dir,latestDoc(),day(7),doc=>{removeBlade(doc,'Glary Valkyrie');}).file;
  const check=checkReport(dir,input);
  const args=[input,...bound(check.json,check.json.requiredAcceptances.map(item=>item.flag))];
  const dbBefore=bytesHash(path.join(dir,DB_FILE));
  assertRefused(runCli(dir,args,{COMPETITION_IMPORT_FAULT:'after-snapshot'}),/Injected fault: after-snapshot/);
  assert.equal(bytesHash(path.join(dir,DB_FILE)),dbBefore);
  const snapshotHash=bytesHash(path.join(dir,HISTORY,snapshotName(day(7))));
  const interrupted=state(dir);
  // Recovery compares against the same baseline, so the same acceptances are needed again.
  assertRefused(runImport(dir,input),/needs an explicit acceptance/);
  assert.deepEqual(state(dir),interrupted);
  const recovered=runCli(dir,args);
  assert.equal(recovered.status,0,recovered.stderr);
  assert.equal(recovered.json.outcome,'recovered');
  assert.equal(bytesHash(path.join(dir,HISTORY,snapshotName(day(7)))),snapshotHash,'the snapshot is not rewritten');
  assert.equal(bytesHash(path.join(dir,HISTORY,LATEST)),bytesHash(path.join(HISTORY,LATEST)));
  assertConsistent(dir);
  assertNoLeftovers(dir);
  assert.equal(runImport(dir,input).json.changed,false,'same content again writes nothing');
});

test('M6-10 七份歷史快照依序回放：一般週次不需確認；10-14 口徑變更需分項確認，且因已確認名稱更正被拒絕', () => {
  const originals=fs.readdirSync(HISTORY).filter(name=>/^beyblade_x_competition_statistics_\d{4}-\d{2}-\d{2}\.json$/.test(name)).sort().filter(name=>name<='beyblade_x_competition_statistics_2026-10-18.json');
  assert.deepEqual(originals.map(name=>name.slice(34,44)),['2026-08-29','2026-09-06','2026-09-13','2026-09-20','2026-09-27','2026-10-14','2026-10-18']);
  // Same text as the committed snapshot; the checkout may use CRLF (core.autocrlf), the importer writes LF.
  const asCommitted=name=>read(path.join(HISTORY,name)).replace(/\r\n/g,'\n');
  const replayInput=(dir,name)=>{const file=path.join(dir,'incoming',name);fs.copyFileSync(path.join(HISTORY,name),file);return file;};
  // From an empty history up to 2026-09-27: every week imports without acceptance, byte-identical to the original snapshot.
  const dir=workspace({history:[],dbEdit:data=>{delete data.competitionStatistics;delete data.competitionStatisticsImport;}});
  for(const name of originals.slice(0,5)) {
    const input=replayInput(dir,name);
    assert.deepEqual(checkReport(dir,input).json.requiredAcceptances,[],name);
    const result=runImport(dir,input);
    assert.equal(result.status,0,`${name}: ${result.stderr}`);
    assert.equal(read(path.join(dir,HISTORY,name)),asCommitted(name),name);
    assert.equal(dbIn(dir).competitionStatisticsImport.sha256,statsSha(JSON.parse(read(path.join(HISTORY,name))).competitionStatistics),name);
  }
  // 2026-10-14 changed the MetaBeys scope: four acceptances are listed, and the
  // confirmed-name correction of Samurai Sabre is refused whatever is accepted.
  const scopeChange=replayInput(dir,originals[5]);
  const check=checkReport(dir,scopeChange);
  assert.equal(check.json.expectedOutcome,'rejected');
  assert.deepEqual(check.json.errors,['MetaBeys blades: Samurai Sabre: confirmed Chinese name 武士魂斬 (model_verified_alias) became 武士星劍 (exact)']);
  const flags=check.json.requiredAcceptances.map(item=>item.flag).sort();
  assert.deepEqual(flags,['--accept-count-decrease','--accept-coverage-change','--accept-part-removal','--accept-total-decrease']);
  const before=state(dir);
  assertRefused(runCli(dir,[scopeChange,...bound(check.json,flags)]),/Samurai Sabre: confirmed Chinese name 武士魂斬/);
  assert.deepEqual(state(dir),before);
  // From the 2026-10-14 baseline, 2026-10-18 imports without acceptance and reproduces the database snapshot exactly.
  const next=workspace({history:originals.slice(0,6),dbEdit:data=>{const snapshot=JSON.parse(read(path.join(HISTORY,originals[5]))).competitionStatistics;data.competitionStatistics=snapshot;data.competitionStatisticsImport={capturedAt:snapshot.capturedAt,sha256:statsSha(snapshot),sourceFileName:originals[5],baselineFile:`${HISTORY}/${originals[5]}`};}});
  const input=replayInput(next,originals[6]);
  assert.deepEqual(checkReport(next,input).json.requiredAcceptances,[]);
  const result=runImport(next,input);
  assert.equal(result.status,0,result.stderr);
  assert.equal(read(path.join(next,HISTORY,originals[6])),asCommitted(originals[6]));
  assert.equal(dbIn(next).competitionStatisticsImport.sha256,'15e3250ebaa6404a6758bb8adcbf6fc9fa5932e3b0ce6d657a6d38e1c75e641c');
});

// ===== M-6B-R1: the complete committed history as the comparison corpus. =====
const ALL_SNAPSHOTS=fs.readdirSync(HISTORY).filter(name=>/^beyblade_x_competition_statistics_\d{4}-\d{2}-\d{2}\.json$/.test(name)).sort();
const historyDoc=name=>JSON.parse(read(path.join(HISTORY,name)));
// The verified history an import compares against: every snapshot up to the
// database-bound baseline (a pending recovery snapshot is never part of it).
const BOUND_BASELINE=path.basename(ORIGINAL_DB.competitionStatisticsImport.baselineFile);
const TRUSTED_HISTORY=ALL_SNAPSHOTS.filter(name=>name<=BOUND_BASELINE);
const IMMUTABLE_HISTORY_DATES=['2026-08-29','2026-09-06','2026-09-13','2026-09-20','2026-09-27','2026-10-14','2026-10-18'];
// A part that the source listed in an earlier snapshot comes back with no appearances yet.
function relist(doc,category,row) {
  const mb=doc.competitionStatistics.metaBeys,rows=mb.categories[category],template=rows.at(-1);
  rows.push({...structuredClone(row),rank:rows.length+1,appearances:0,popularity:0,uniqueEvents:0,uniquePlayers:0,category:template.category,sourceUrl:template.sourceUrl,sourceScope:template.sourceScope,capturedAt:template.capturedAt,sourceUpdatedAt:template.sourceUpdatedAt});
  mb.collectionTotals[category]+=1;
  return rows.at(-1);
}

test('M6-11 完整七份歷史基準：現行主資料綁定有效；新一期合成資料不因武士魂斬／武士星劍歷史差異被誤拒，身分退步仍被拒絕', () => {
  // The seven immutable snapshots are always the start of the history, and the
  // database is bound to its newest snapshot, so every snapshot is trusted.
  assert.deepEqual(ALL_SNAPSHOTS.slice(0,IMMUTABLE_HISTORY_DATES.length).map(name=>name.slice(34,44)),IMMUTABLE_HISTORY_DATES);
  assert.equal(BOUND_BASELINE,LATEST);
  assert.deepEqual(TRUSTED_HISTORY,ALL_SNAPSHOTS);
  const dir=workspace({history:ALL_SNAPSHOTS});
  const before=state(dir);
  // The production database and its 2026-10-18 binding, checked against all seven snapshots.
  const current=checkReport(dir,path.join(dir,HISTORY,LATEST));
  assert.equal(current.status,0,current.stdout);
  assert.equal(current.json.expectedOutcome,'unchanged');
  assert.equal(current.json.baselineSnapshot,`${HISTORY}/${LATEST}`);
  assert.equal(current.json.baselineSha256,ORIGINAL_DB.competitionStatisticsImport.sha256);
  assert.equal(current.json.baselineSha256,statsSha(historyDoc(LATEST).competitionStatistics));
  // Samurai Sabre was confirmed as 武士魂斬 up to 2026-09-27 and as 武士星劍 since 2026-10-14.
  const sabre=name=>metaRow(historyDoc(name),'blades','Samurai Sabre');
  assert.equal(sabre('beyblade_x_competition_statistics_2026-09-27.json').displayNameZh,'武士魂斬');
  assert.equal(sabre(LATEST).displayNameZh,'武士星劍');
  // A legitimate new week keeping every confirmed identity: no false refusal.
  const legit=writeWeek(dir,latestDoc(),day(7),doc=>{grow(doc,12);vary(doc,'r1');});
  const check=checkReport(dir,legit.file);
  assert.equal(check.status,0,check.stdout);
  assert.equal(check.json.expectedOutcome,'created');
  assert.deepEqual(check.json.errors,[]);
  assert.deepEqual(check.json.requiredAcceptances,[]);
  assert.match(check.json.comparison,new RegExp(`identities from ${TRUSTED_HISTORY.length} verified snapshot\\(s\\)`));
  assert.deepEqual(state(dir),before,'--check wrote nothing');
  const refusals=[
    // The identity's current confirmed name is replaced, here by the older historical name.
    ['older confirmed name',doc=>{metaRow(doc,'blades','Samurai Sabre').displayNameZh='武士魂斬';},/MetaBeys blades: Samurai Sabre: confirmed Chinese name 武士星劍 \(exact\) became 武士魂斬 \(exact\)/],
    ['other name',doc=>{metaRow(doc,'blades','Samurai Sabre').displayNameZh='武士';},/Samurai Sabre: confirmed Chinese name 武士星劍 \(exact\) became 武士 \(exact\)/],
    ['alias lost',doc=>{const row=metaRow(doc,'blades','Samurai Sabre');row.identityMatchStatus='unmatched';row.canonicalId=null;delete row.sourceAliasOf;},/Samurai Sabre: alias_exact of Samurai Saber \(SAMURAI_SABER\) became unmatched/],
    // More exact matches elsewhere do not offset one regressed identity.
    ['exactMatches up, one down',doc=>{doc.competitionStatistics.identityReport.exactMatches+=25;const row=metaRow(doc,'blades','Shark Scale');row.identityMatchStatus='unmatched';row.canonicalId=null;},/Shark Scale: exact SHARK_SCALE became unmatched/],
    // Parts the source dropped in 2026-10-14 stay protected by their last confirmed state.
    ['reappeared with another name',doc=>{relist(doc,'blades',metaRow(historyDoc('beyblade_x_competition_statistics_2026-09-27.json'),'blades','Leon Claw')).displayNameZh='獅子';},/MetaBeys blades: Leon Claw: confirmed Chinese name 雄獅獵爪 \(exact\) became 獅子 \(exact\)/],
    ['reappeared without its canonical',doc=>{const row=relist(doc,'bits',metaRow(historyDoc('beyblade_x_competition_statistics_2026-09-27.json'),'bits','Dot'));row.identityMatchStatus='unmatched';row.canonicalId=null;},/MetaBeys bits: Dot: exact D became unmatched without canonicalId/]
  ];
  for(const [label,edit,pattern] of refusals) {
    const input=writeWeek(dir,latestDoc(),day(8),doc=>{grow(doc,12);edit(doc);recomputePopularity(doc);}).file;
    const refused=checkReport(dir,input);
    assert.equal(refused.json.expectedOutcome,'rejected',label);
    assert.match(refused.json.errors.join('\n'),pattern,label);
    assertRefused(runCli(dir,[input,...ALL_ACCEPTANCES,...forcedBinding(dir,input)]),pattern);
    assert.deepEqual(state(dir),before,label);
  }
  // The same parts may come back with their confirmed identity unchanged.
  const returning=writeWeek(dir,latestDoc(),day(9),doc=>{grow(doc,12);const old=historyDoc('beyblade_x_competition_statistics_2026-09-27.json');relist(doc,'blades',metaRow(old,'blades','Leon Claw'));relist(doc,'bits',metaRow(old,'bits','Dot'));recomputePopularity(doc);}).file;
  const returnCheck=checkReport(dir,returning);
  assert.equal(returnCheck.json.expectedOutcome,'created',JSON.stringify(returnCheck.json.errors));
  assert.deepEqual(returnCheck.json.identities.reappeared.sort(),['MetaBeys bits: Dot','MetaBeys blades: Leon Claw']);
  assert.deepEqual(returnCheck.json.identities.added,[],'both parts are known from the verified history');
  // The legitimate week imports normally on top of the full history.
  const result=runImport(dir,legit.file);
  assert.equal(result.status,0,result.stderr);
  assert.equal(result.json.outcome,'created');
  assertConsistent(dir);
  for(const name of ALL_SNAPSHOTS) assert.equal(bytesHash(path.join(dir,HISTORY,name)),bytesHash(path.join(HISTORY,name)),name);
});

test('M6-12 確認後中斷再恢復：--check 識別待恢復狀態，待恢復快照不進入身分比對、不消除原需確認', () => {
  const dir=workspace({history:ALL_SNAPSHOTS});
  const input=writeWeek(dir,latestDoc(),day(7),doc=>{removeBlade(doc,'Glary Valkyrie');}).file;
  const first=checkReport(dir,input);
  assert.equal(first.json.expectedOutcome,'requires-acceptance');
  const flags=first.json.requiredAcceptances.map(item=>item.flag).sort();
  assert.deepEqual(flags,['--accept-count-decrease','--accept-part-removal','--accept-total-decrease']);
  const args=[input,...bound(first.json,flags)];
  // 1-3: the acknowledged import starts, creates its snapshot and stops before the database.
  assertRefused(runCli(dir,args,{COMPETITION_IMPORT_FAULT:'after-snapshot'}),/Injected fault: after-snapshot/);
  const pending=path.join(dir,HISTORY,snapshotName(day(7)));
  const pendingHash=bytesHash(pending);
  assert.equal(dbIn(dir).competitionStatisticsImport.baselineFile,`${HISTORY}/${LATEST}`,'database still at the previous snapshot');
  assertNoLeftovers(dir);
  const interrupted=state(dir);
  // 4-5, 7: --check sees the pending recovery, compares with the trusted database
  // baseline (not the pending snapshot) and still lists the same acceptances.
  const pendingCheck=checkReport(dir,input);
  assert.equal(pendingCheck.json.expectedOutcome,'requires-acceptance');
  assert.equal(pendingCheck.json.baselineSnapshot,`${HISTORY}/${LATEST}`);
  assert.equal(pendingCheck.json.baselineSha256,first.json.baselineSha256);
  assert.equal(pendingCheck.json.inputSha256,first.json.inputSha256);
  assert.equal(pendingCheck.json.historySha256,first.json.historySha256,'the pending snapshot is not part of the accepted history');
  // The pending snapshot is in the directory but not in the accepted history:
  // the count comes from the database-bound baseline, not from the directory.
  assert.equal(historyIn(dir).length,TRUSTED_HISTORY.length+1);
  assert.match(pendingCheck.json.comparison,new RegExp(`against ${escapeRegExp(LATEST)}, identities from ${TRUSTED_HISTORY.length} verified snapshot`));
  assert.deepEqual(pendingCheck.json.requiredAcceptances.map(item=>item.flag).sort(),flags);
  assert.ok(pendingCheck.json.identities.removed.includes('MetaBeys blades: Glary Valkyrie'));
  assert.equal(runCli(dir,[input,'--check',...bound(first.json,flags)]).json.expectedOutcome,'recovered');
  assert.deepEqual(state(dir),interrupted,'--check wrote nothing');
  // 8: wrong input, missing or extra acceptance, stale bindings: refused, nothing changes.
  const attempts=[
    [[input],/needs an explicit acceptance/],
    [[input,...bound(first.json,flags.filter(flag=>flag!=='--accept-part-removal'))],/--accept-part-removal: MetaBeys blades no longer lists Glary Valkyrie/],
    [[input,...bound(first.json,[...flags,'--accept-coverage-change'])],/Acceptance not needed for this input: --accept-coverage-change/],
    [[input,...flags,`--input-sha256=${first.json.inputSha256}`,`--baseline-sha256=${'0'.repeat(64)}`,`--history-sha256=${first.json.historySha256}`],/Comparison baseline changed since --check/]
  ];
  for(const [attempt,pattern] of attempts) {
    assertRefused(runCli(dir,attempt),pattern);
    assert.deepEqual(state(dir),interrupted);
  }
  const changed=writeWeek(dir,latestDoc(),day(7),doc=>{removeBlade(doc,'Glary Valkyrie');vary(doc,'other');}).file;
  assertRefused(runCli(dir,[changed,...flags,`--input-sha256=${bytesHash(changed)}`,`--baseline-sha256=${first.json.baselineSha256}`,`--history-sha256=${first.json.historySha256}`]),/already exists with different content/);
  assert.deepEqual(state(dir),interrupted);
  fs.writeFileSync(input,JSON.stringify(JSON.parse(read(pending)),null,2)+'\n');
  // 6, 9: recovery under the original R-6 conditions, the pending snapshot untouched.
  const recovered=runCli(dir,args);
  assert.equal(recovered.status,0,recovered.stderr);
  assert.equal(recovered.json.outcome,'recovered');
  assert.equal(bytesHash(pending),pendingHash);
  for(const name of ALL_SNAPSHOTS) assert.equal(bytesHash(path.join(dir,HISTORY,name)),bytesHash(path.join(HISTORY,name)),name);
  assertConsistent(dir);
  assertNoLeftovers(dir);
  // 10: the same data again writes nothing.
  const settled=state(dir);
  assert.equal(runImport(dir,input).json.changed,false);
  assert.equal(checkReport(dir,input).json.expectedOutcome,'unchanged');
  assert.deepEqual(state(dir),settled);
});

test('M6-13 待恢復快照不能證明自己的身分：舊流程留下的退步快照在恢復時仍被已驗證歷史拒絕', () => {
  const dir=workspace({history:ALL_SNAPSHOTS});
  // A snapshot left by an interrupted run of a regressed input (as an importer
  // without identity protection could have written it), with the database still
  // bound to the previous snapshot.
  const regressed=historyDoc(LATEST);
  regressed.metadata.generatedAt=day(7);
  regressed.competitionStatistics.capturedAt=day(7);
  const row=metaRow(regressed,'blades','Glary Valkyrie');
  row.identityMatchStatus='unmatched';row.canonicalId=null;delete row.sourceAliasOf;
  const text=JSON.stringify(regressed,null,2)+'\n';
  fs.writeFileSync(path.join(dir,HISTORY,snapshotName(day(7))),text);
  const input=path.join(dir,'incoming',snapshotName(day(7)));
  fs.writeFileSync(input,text);
  const before=state(dir);
  const check=checkReport(dir,input);
  assert.equal(check.json.expectedOutcome,'rejected');
  assert.equal(check.json.baselineSnapshot,`${HISTORY}/${LATEST}`);
  assert.match(check.json.errors.join('\n'),/Glary Valkyrie: alias_exact of Glory Valkyrie \(GLORY_VALKYRIE\) became unmatched/);
  assertRefused(runImport(dir,input),/Glary Valkyrie: alias_exact of Glory Valkyrie/);
  assertRefused(runCli(dir,[input,...ALL_ACCEPTANCES,...forcedBinding(dir,input)]),/Glary Valkyrie: alias_exact of Glory Valkyrie/);
  assert.deepEqual(state(dir),before,'the pending snapshot is kept, the database is not updated');
});

test('M6-14 瀏覽器驗證工具的預期值由受驗證資料推導，當期數值自然變化不需修改工具', async () => {
  const {expectedFromData,STATUS_LABELS}=await import('../scripts/verify-statistics-browser.mjs');
  const source=read('scripts/verify-statistics-browser.mjs');
  // No period values left: category counts, the old Wizard Rod figures or search totals.
  assert.doesNotMatch(source,/\b(120|132)\b|\[120,33,51,16\]|62\.0%|35\.5%|5,987|'輔助戰刃',16/);
  for(const [status,label] of Object.entries(STATUS_LABELS)) assert.equal(STATUS[status],label,`${status} label is the page's display specification`);
  const current=expectedFromData(ORIGINAL_DB);
  assert.deepEqual(Object.fromEntries(Object.entries(current.categories).map(([key,value])=>[key,value.count])),Object.fromEntries(Object.entries(ORIGINAL_DB.competitionStatistics.metaBeys.categories).map(([key,rows])=>[key,rows.length])));
  const wizardPage=ORIGINAL_DB.competitionStatistics.beywatch.blades.find(page=>page.url==='https://beywatch.gg/blades/wizard-rod');
  assert.deepEqual(current.wizard.values,[wizardPage.usage,wizardPage.firstRate,wizardPage.topCuts]);
  assert.deepEqual(current.categories.blades.top[0],{rank:'1',name:'Wizard Rod',popularity:`${ORIGINAL_DB.competitionStatistics.metaBeys.categories.blades[0].popularity}%`});
  const kinds=current.searchCases.map(item=>item.status);
  for(const label of ['有排名','未排名／樣本不足','目前無可用競賽統計']) assert.ok(kinds.includes(label),label);
  assert.ok(current.searchCases.some(item=>item.english==='官方中文名待確認'),'an unconfirmed-name page is covered');
  // A later week with other counts and figures: the expectations follow the data.
  const later=structuredClone(ORIGINAL_DB);
  const week=structuredClone(latestDoc());
  grow(week,40);addAssistBlade(week,'M6 New Assist');
  const page=week.competitionStatistics.beywatch.blades.find(item=>item.url==='https://beywatch.gg/blades/wizard-rod');
  page.usage='61.2%';page.topCuts='7,001';
  later.competitionStatistics=week.competitionStatistics;
  const next=expectedFromData(later);
  assert.equal(next.categories.assistBlades.count,current.categories.assistBlades.count+1);
  assert.deepEqual(next.wizard.values,['61.2%',wizardPage.firstRate,'7,001']);
  assert.deepEqual(next.categories.blades.top.map(row=>row.popularity),week.competitionStatistics.metaBeys.categories.blades.slice(0,10).map(row=>`${row.popularity}%`));
  // Missing data or a missing D-016 binding stops the check instead of passing it.
  assert.throws(()=>expectedFromData({}),/no competitionStatistics/);
  assert.throws(()=>expectedFromData({competitionStatistics:ORIGINAL_DB.competitionStatistics}),/no D-016 import binding/);
});

// ===== M-6B-FINAL: history content stability, history binding, Beywatch coverage. =====
const SNAPSHOT_0927='beyblade_x_competition_statistics_2026-09-27.json';
// Rewrites one earlier snapshot in a workspace, keeping its filename (Leon Claw's last confirmed name).
function tamperEarlierSnapshot(dir) {
  const file=path.join(dir,HISTORY,SNAPSHOT_0927);
  const doc=JSON.parse(read(file));
  metaRow(doc,'blades','Leon Claw').displayNameZh='竄改名稱';
  fs.writeFileSync(file,JSON.stringify(doc,null,2)+'\n');
}

test('M6-15 --check 期間較早快照內容改變（檔名不變）：結果無效；確認綁定實際比較的歷史語料，在鎖內重驗', async () => {
  // A: an earlier snapshot changes while --check is running.
  const dir=workspace({history:ALL_SNAPSHOTS});
  const input=writeWeek(dir,latestDoc(),day(7),doc=>{removeBlade(doc,'Glary Valkyrie');}).file;
  const child=spawn(process.execPath,[IMPORTER,input,'--check'],{cwd:dir,env:{...process.env,COMPETITION_IMPORT_FAULT:'pause-before-check-verify'}});
  let stdout='';
  child.stdout.on('data',chunk=>{stdout+=chunk;});
  const closed=new Promise(resolve=>child.on('close',resolve));
  await new Promise(resolve=>setTimeout(resolve,2000));
  tamperEarlierSnapshot(dir);
  assert.equal(await closed,1);
  const unstable=JSON.parse(stdout);
  assert.equal(unstable.expectedOutcome,'unstable');
  assert.equal(unstable.valid,false);
  assert.match(unstable.errors.join('\n'),new RegExp(`${escapeRegExp(SNAPSHOT_0927)} changed, disappeared or became unreadable during the check`));
  assert.deepEqual(historyIn(dir),ALL_SNAPSHOTS,'--check created nothing');

  // A (disappeared): an earlier snapshot is removed while --check is running.
  const gone=workspace({history:ALL_SNAPSHOTS});
  const goneInput=writeWeek(gone,latestDoc(),day(7)).file;
  const goneChild=spawn(process.execPath,[IMPORTER,goneInput,'--check'],{cwd:gone,env:{...process.env,COMPETITION_IMPORT_FAULT:'pause-before-check-verify'}});
  let goneOut='';
  goneChild.stdout.on('data',chunk=>{goneOut+=chunk;});
  const goneClosed=new Promise(resolve=>goneChild.on('close',resolve));
  await new Promise(resolve=>setTimeout(resolve,2000));
  fs.renameSync(path.join(gone,HISTORY,SNAPSHOT_0927),path.join(gone,'incoming','moved.json'));
  assert.equal(await goneClosed,1);
  assert.equal(JSON.parse(goneOut).expectedOutcome,'unstable');

  // B: --check is valid, then an earlier snapshot changes (database and input unchanged):
  // the earlier acceptance is not reused.
  const bind=workspace({history:ALL_SNAPSHOTS});
  const bindInput=writeWeek(bind,latestDoc(),day(7),doc=>{removeBlade(doc,'Glary Valkyrie');}).file;
  const check=checkReport(bind,bindInput);
  assert.equal(check.json.expectedOutcome,'requires-acceptance');
  assert.match(check.json.historySha256,/^[0-9a-f]{64}$/);
  assert.equal(check.json.historySha256,historyCorpusSha(bind));
  const args=[bindInput,...bound(check.json,check.json.requiredAcceptances.map(item=>item.flag))];
  tamperEarlierSnapshot(bind);
  const tampered=state(bind);
  const refused=runCli(bind,args);
  assertRefused(refused,/Comparison history changed since --check/);
  assert.deepEqual(state(bind),tampered,'E: nothing created or overwritten');
  assert.equal(bytesHash(path.join(bind,DB_FILE)),bytesHash(DB_FILE));
  const recheck=checkReport(bind,bindInput);
  assert.equal(recheck.json.baselineSha256,check.json.baselineSha256,'baselineSha256 keeps its meaning (database statistics)');
  assert.notEqual(recheck.json.historySha256,check.json.historySha256);
  assert.equal(recheck.json.inputSha256,check.json.inputSha256);

  // C: the same acceptance against an unmodified history imports.
  const ok=workspace({history:ALL_SNAPSHOTS});
  const okInput=writeWeek(ok,latestDoc(),day(7),doc=>{removeBlade(doc,'Glary Valkyrie');}).file;
  const okCheck=checkReport(ok,okInput);
  const result=runCli(ok,[okInput,...bound(okCheck.json,okCheck.json.requiredAcceptances.map(item=>item.flag))]);
  assert.equal(result.status,0,result.stderr);
  assert.equal(result.json.outcome,'created');
  assertConsistent(ok);
  for(const name of ALL_SNAPSHOTS) assert.equal(bytesHash(path.join(ok,HISTORY,name)),bytesHash(path.join(HISTORY,name)),name);
  // History binding is required with every acceptance.
  assertRefused(runCli(ok,[okInput,'--accept-part-removal',`--input-sha256=${okCheck.json.inputSha256}`,`--baseline-sha256=${okCheck.json.baselineSha256}`]),/must be bound with --input-sha256, --baseline-sha256 and --history-sha256/);
  assertRefused(runCli(ok,[okInput,`--history-sha256=${okCheck.json.historySha256}`]),/only used together with an acceptance flag/);
});

// The page keeps its identity; only its statistics become a legitimate no-data status.
function toNoData(doc,slug,label='no_data') {
  const bw=doc.competitionStatistics.beywatch,totals=bw.collectionTotals;
  const page=bw.blades.find(item=>item.url===`https://beywatch.gg/blades/${slug}`);
  assert.equal(page.statisticsStatus,'unranked_or_insufficient_sample');
  totals.pagesWithStatistics-=1;totals.unrankedOrInsufficientSampleBlades-=1;totals.pagesWithoutStatistics+=1;
  totals.comboRows-=page.combos.length;totals.ratchetRows-=page.ratchets.length;totals.bitRows-=page.bits.length;
  Object.assign(page,{statisticsStatus:label,rank:null,usage:null,firstRate:null,topCuts:null,combos:[],ratchets:[],bits:[]});
  return page;
}

test('M6-16 Beywatch 覆蓋下降：明細自然縮減不需確認；有統計變無資料需 --accept-coverage-change；頁面消失需 --accept-source-page-removal', () => {
  const dir=workspace();
  const before=state(dir);
  // Top List rows shrink on one page: reported only.
  const shrink=writeWeek(dir,latestDoc(),day(7),doc=>{const page=doc.competitionStatistics.beywatch.blades.find(item=>item.combos.length>3);page.combos.pop();doc.competitionStatistics.beywatch.collectionTotals.comboRows-=1;}).file;
  const shrinkCheck=checkReport(dir,shrink);
  assert.equal(shrinkCheck.json.expectedOutcome,'created',JSON.stringify(shrinkCheck.json.errors));
  assert.deepEqual(shrinkCheck.json.requiredAcceptances,[]);
  assert.equal(shrinkCheck.json.differences.beywatch.combos[1],shrinkCheck.json.differences.beywatch.combos[0]-1);
  // A page without statistics stays without statistics, even under another historical label: nothing to accept.
  const relabel=writeWeek(dir,latestDoc(),day(7),doc=>{doc.competitionStatistics.beywatch.blades.find(item=>item.url==='https://beywatch.gg/blades/captain-america').statisticsStatus='no_statistics';}).file;
  const relabelCheck=checkReport(dir,relabel);
  assert.equal(relabelCheck.json.expectedOutcome,'created',JSON.stringify(relabelCheck.json.errors));
  assert.deepEqual(relabelCheck.json.requiredAcceptances,[]);
  // A page with statistics becomes no-data (each historical no-data label): coverage-change.
  for(const label of ['no_data','no_statistics','no_available_competition_statistics']) {
    const input=writeWeek(dir,latestDoc(),day(7),doc=>{toNoData(doc,'antler',label);}).file;
    const check=checkReport(dir,input);
    assert.equal(check.json.expectedOutcome,'requires-acceptance',label);
    assert.deepEqual(check.json.requiredAcceptances.map(item=>item.flag),['--accept-coverage-change'],label);
    assert.match(check.json.requiredAcceptances[0].details.join(' '),new RegExp(`https://beywatch\\.gg/blades/antler \\(unranked_or_insufficient_sample -> ${label}\\)`));
    assert.deepEqual(check.json.differences.beywatch.pagesLosingStatistics,['https://beywatch.gg/blades/antler']);
    assertRefused(runImport(dir,input),/--accept-coverage-change: Beywatch pages no longer have statistics/);
    assertRefused(runCli(dir,[input,...bound(check.json,['--accept-source-page-removal'])]),/Acceptance not needed for this input: --accept-source-page-removal/);
    assert.deepEqual(state(dir),before,label);
  }
  // An unknown status stays refused whatever is accepted.
  const unknown=writeWeek(dir,latestDoc(),day(7),doc=>{toNoData(doc,'antler','retired');}).file;
  assertRefused(runCli(dir,[unknown,...ALL_ACCEPTANCES,...forcedBinding(dir,unknown)]),/unknown statisticsStatus retired/);
  // A confirmed identity regression stays refused with the coverage acceptance.
  const renamed=writeWeek(dir,latestDoc(),day(7),doc=>{toNoData(doc,'antler').displayNameZh='別的名字';}).file;
  const renamedCheck=checkReport(dir,renamed);
  assert.equal(renamedCheck.json.expectedOutcome,'rejected');
  assertRefused(runCli(dir,[renamed,'--accept-coverage-change',...forcedBinding(dir,renamed)]),/antler: confirmed Chinese name 雄鹿鹿角/);
  // A removed page (and the lower page total) needs --accept-source-page-removal.
  const removed=writeWeek(dir,latestDoc(),day(7),doc=>{const bw=doc.competitionStatistics.beywatch;bw.blades=bw.blades.filter(item=>item.url!=='https://beywatch.gg/blades/captain-america');bw.collectionTotals.sourceBladePages-=1;bw.collectionTotals.pagesWithoutStatistics-=1;}).file;
  const removedCheck=checkReport(dir,removed);
  assert.deepEqual(removedCheck.json.requiredAcceptances.map(item=>item.flag),['--accept-source-page-removal']);
  const pageCount=latestDoc().competitionStatistics.beywatch.blades.length;
  assert.deepEqual(removedCheck.json.differences.beywatch.pages.count,[pageCount,pageCount-1]);
  assert.deepEqual(state(dir),before);
  // The correctly bound coverage acceptance imports.
  const accepted=writeWeek(dir,latestDoc(),day(7),doc=>{toNoData(doc,'antler');}).file;
  const acceptedCheck=checkReport(dir,accepted);
  const result=runCli(dir,[accepted,...bound(acceptedCheck.json,['--accept-coverage-change'])]);
  assert.equal(result.status,0,result.stderr);
  assertConsistent(dir);
  assert.equal(dbIn(dir).competitionStatistics.beywatch.blades.find(item=>item.url==='https://beywatch.gg/blades/antler').statisticsStatus,'no_data');
});

// Removes only the workspaces this file created, also when a failed test left a
// read-only file behind (Windows refuses to delete those).
function removeWorkspaces() {
  for(const dir of workspaces.splice(0)) {
    try { fs.rmSync(dir,{recursive:true,force:true}); }
    catch {
      const writable=target=>{fs.chmodSync(target,0o777);if(fs.statSync(target).isDirectory()) for(const name of fs.readdirSync(target)) writable(path.join(target,name));};
      writable(dir);
      fs.rmSync(dir,{recursive:true,force:true});
    }
  }
}

test('R3 測試只使用暫存目錄：正式快照與主資料逐位元不變', () => {
  try {
    assert.deepEqual(projectState(),PROJECT_STATE_BEFORE);
  } finally {
    removeWorkspaces();
  }
});
