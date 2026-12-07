// Run through the Browser skill's Node session with its documented browser/tab
// handles. No standalone Playwright, hidden app state, or cloud writes.
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const output = path.resolve('artifacts/competition-stats');

// M-6B-R1: expected values come from the statistics data the page itself loads
// (the database JSON whose competitionStatistics D-016 binds to the newest
// history snapshot), never from the rendered DOM, so a new weekly snapshot needs
// no edits here. The labels below are the page's fixed display specification.
export const STATUS_LABELS = Object.freeze({ranked:'有排名',unranked_or_insufficient_sample:'未排名／樣本不足',no_data:'目前無可用競賽統計',no_statistics:'目前無可用競賽統計',no_available_competition_statistics:'目前無可用競賽統計'});
const CONFIRMED = new Set(['exact','alias_exact','model_verified_alias','user_confirmed','user_confirmed_alias']);
// Display pairs checked whenever the part is in the data's Top 10.
const KNOWN_BLADES = [['魔導神杖','Wizard Rod'],['飛龍凌空','Hover Wyvern'],['天馬爆擊','Pegasus Blast'],['霜輝銀狼','Silver Wolf']];
const KNOWN_BITS = [['Hexa','H'],['Low Rush','LR'],['Rush','R']];
const slugOf = page => new URL(page.url).pathname.split('/').filter(Boolean).at(-1);
const shown = value => value === null || value === undefined || value === '' ? '—' : String(value);
const percent = value => { const text = shown(value); return text === '—' || text.includes('%') ? text : `${text}%`; };
export function expectedFromData(db) {
  const stats = db?.competitionStatistics;
  assert.ok(stats?.metaBeys?.categories && Array.isArray(stats?.beywatch?.blades), 'database has no competitionStatistics');
  assert.equal(typeof db.competitionStatisticsImport?.sha256, 'string', 'database has no D-016 import binding');
  const categories = Object.fromEntries(Object.entries(stats.metaBeys.categories).map(([key, rows]) => [key, {count: rows.length, top: rows.slice(0, 10).map(row => ({rank: shown(row.rank), name: row.sourcePartName, popularity: percent(row.popularity)}))}]));
  const pages = stats.beywatch.blades;
  const identity = page => { const zh = CONFIRMED.has(page.catalogMatchStatus) && page.displayNameZh ? page.displayNameZh : null; return {heading: zh ?? page.name, english: zh ? page.name : '官方中文名待確認'}; };
  const wizard = pages.find(page => slugOf(page) === 'wizard-rod');
  assert.ok(wizard, 'Beywatch wizard-rod page');
  const firstCombos = wizard.combos.slice(0, 10).map(row => row.combo);
  const withStatistics = ['ranked', 'unranked_or_insufficient_sample'];
  const searchCases = [
    pages.find(page => page.statisticsStatus === 'ranked' && page.identityMatchStatus === 'exact' && CONFIRMED.has(page.catalogMatchStatus) && slugOf(page) !== 'wizard-rod'),
    pages.find(page => page.statisticsStatus === 'unranked_or_insufficient_sample'),
    pages.find(page => !withStatistics.includes(page.statisticsStatus)),
    pages.find(page => withStatistics.includes(page.statisticsStatus) && !(CONFIRMED.has(page.catalogMatchStatus) && page.displayNameZh))
  ].filter(Boolean).map(page => ({query: page.name, ...identity(page), status: STATUS_LABELS[page.statisticsStatus], slug: slugOf(page)}));
  // The same ranked identity found by its canonical ID.
  if (searchCases[0] && pages[0]) { const page = pages.find(item => slugOf(item) === searchCases[0].slug); if (page.canonicalId) searchCases.push({...searchCases[0], query: page.canonicalId}); }
  return {
    categories,
    wizard: {inTopBlades: categories.blades.top.some(row => row.name === 'Wizard Rod'), values: [percent(wizard.usage), percent(wizard.firstRate), shown(wizard.topCuts)], combo1060H: firstCombos.includes('Wizard Rod 1-60H'), combo1060FB: firstCombos.includes('Wizard Rod 1-60FB')},
    knownBlades: KNOWN_BLADES.filter(([, english]) => categories.blades.top.some(row => row.name === english)),
    knownBits: KNOWN_BITS.filter(([name]) => categories.bits.top.some(row => row.name === name)),
    searchCases,
    // Every Beywatch blade identity (canonical or page) is reachable from the empty search.
    minimumSearchResults: new Set(pages.map(page => page.canonicalId || slugOf(page))).size
  };
}
export async function loadExpected(base = 'http://127.0.0.1:4328') {
  const response = await fetch(`${base}/beyblade_x_database_v1_zhTW.json`, {cache: 'no-store'});
  assert.equal(response.ok, true, `cannot load the statistics data from ${base}`);
  return expectedFromData(await response.json());
}
// Rank and Part Popularity cells of every visible ranking panel, compared with the data.
const assertRankingCells = (panels, expected) => {
  for (const panel of panels) {
    const category = expected.categories[panel.id.replace('category-panel-', '')];
    assert.deepEqual(panel.cells, category.top.map(row => [row.rank, row.popularity]), `${panel.id} rank / Part Popularity`);
  }
};

export async function checkSize({tab,viewport,width,height,base='http://127.0.0.1:4328',expected}) {
  expected ??= await loadExpected(base);
  const prefix=`${width}x${height}`;
  await viewport.set({width,height});
  const url=`${base}/competition-stats.html`;
  if(await tab.url()===url) await tab.reload(); else await tab.goto(url);
  await tab.playwright.getByRole('heading',{name:'競賽統計',exact:true}).waitFor({state:'visible'});
  await tab.dom_cua.scroll({x:0,y:-10000});
  // Read only rendered DOM/layout. All locators are tied to the inspected UI.
  const layout=await tab.playwright.evaluate(()=>({
    width:innerWidth,overflow:document.documentElement.scrollWidth>document.documentElement.clientWidth,
    panels:[...document.querySelectorAll('.ranking-panel')].filter(x=>getComputedStyle(x).display!=='none').map(x=>({id:x.id,rows:x.querySelectorAll('tbody tr').length,cells:[...x.querySelectorAll('tbody tr')].map(tr=>[tr.cells[0].textContent.trim(),tr.cells[2].textContent.trim()]),x:x.getBoundingClientRect().x,y:x.getBoundingClientRect().y})),
    selected:[...document.querySelectorAll('#category-tabs [aria-selected=true]')].map(x=>x.textContent)
  }));
  assert.equal(layout.width,width);
  assert.equal(layout.overflow,false,`${prefix}: horizontal overflow`);
  assert.equal(layout.panels.length,width<768?1:4);
  assert.ok(layout.panels.every(x=>x.rows===Math.min(10,expected.categories[x.id.replace('category-panel-','')].count)));
  assertRankingCells(layout.panels,expected);
  assert.equal(JSON.stringify(layout.selected),JSON.stringify(['上蓋']));
  const blades=await tab.playwright.locator('#category-panel-blades').innerText();
  for(const [zh,english] of expected.knownBlades){
    assert.match(blades,new RegExp(`${zh}[\\s\\S]*${english}`));
    // A confirmed blade shows its English name as the subtitle, never as the name with a pending note.
    assert.doesNotMatch(blades,new RegExp(`${english}\\s*官方中文名待確認`));
  }
  if(width>=1400)assert.equal(new Set(layout.panels.map(x=>x.y)).size,1);
  else if(width>=768)assert.equal(new Set(layout.panels.map(x=>x.y)).size,2);
  await fs.mkdir(output,{recursive:true});
  await fs.writeFile(path.join(output,`rankings-${prefix}.png`),await tab.screenshot({fullPage:false}));
  if(width<768){
    for(const label of ['固鎖','軸心','輔助戰刃','上蓋']){
      await tab.playwright.getByRole('tab',{name:label,exact:true}).click();
      assert.equal(await tab.playwright.getByRole('tab',{name:label,exact:true}).getAttribute('aria-selected'),'true');
      assert.equal(await tab.playwright.getByRole('tabpanel',{name:label,exact:true}).isVisible(),true);
      assertRankingCells(await tab.playwright.evaluate(()=>[...document.querySelectorAll('.ranking-panel')].filter(x=>getComputedStyle(x).display!=='none').map(x=>({id:x.id,cells:[...x.querySelectorAll('tbody tr')].map(tr=>[tr.cells[0].textContent.trim(),tr.cells[2].textContent.trim()])}))),expected);
      if(label==='軸心'){
        const bitText=await tab.playwright.getByRole('tabpanel',{name:label,exact:true}).innerText();
        // Verified abbreviations only, in the data's order.
        if(expected.knownBits.length)assert.match(bitText,new RegExp(expected.knownBits.map(([,abbreviation])=>`\\b${abbreviation}\\b`).join('[\\s\\S]*')));
        assert.doesNotMatch(bitText,/六角|Hexa|低衝刺|Low Rush/);
      }
    }
    await tab.playwright.getByRole('tab',{name:'上蓋',exact:true}).press('ArrowRight');
    assert.equal(await tab.playwright.getByRole('tab',{name:'固鎖',exact:true}).getAttribute('aria-selected'),'true');
    await tab.playwright.getByRole('tab',{name:'固鎖',exact:true}).press('Home');
    assert.equal(await tab.playwright.getByRole('tab',{name:'上蓋',exact:true}).getAttribute('aria-selected'),'true');
  }
  if(expected.wizard.inTopBlades)await tab.playwright.getByRole('link',{name:'魔導神杖 Wizard Rod',exact:true}).click();
  else await tab.goto(`${url}#/blades/wizard-rod`);
  await tab.playwright.getByRole('heading',{name:'魔導神杖',exact:true}).waitFor({state:'visible'});
  await tab.dom_cua.scroll({x:0,y:-10000});
  const detail=await tab.playwright.evaluate(()=>({
    values:[...document.querySelectorAll('.summary-metrics dd')].map(x=>x.textContent),
    panels:[...document.querySelectorAll('.detail-panel')].filter(x=>getComputedStyle(x).display!=='none').map(x=>x.id),
    overflow:document.documentElement.scrollWidth>document.documentElement.clientWidth
  }));
  // Usage, 1st Rate and Top Cuts exactly as the source published them.
  assert.equal(JSON.stringify(detail.values),JSON.stringify(expected.wizard.values));
  assert.equal(detail.overflow,false);
  assert.equal(detail.panels.length,width<768?1:3);
  const combos=await tab.playwright.locator('#detail-panel-combos').innerText();
  if(expected.wizard.combo1060H)assert.match(combos,/魔導神杖 1-60 H/);
  if(expected.wizard.combo1060FB)assert.match(combos,/魔導神杖 1-60 FB/);
  assert.doesNotMatch(combos,/Wizard Rod 1-60H/);
  await fs.writeFile(path.join(output,`wizard-${prefix}.png`),await tab.screenshot({fullPage:false}));
  if(width<768){
    for(const label of ['固鎖','軸心','完整配置']){
      await tab.playwright.getByRole('tab',{name:label,exact:true}).click();
      assert.equal(await tab.playwright.getByRole('tabpanel',{name:label,exact:true}).isVisible(),true);
      assert.equal(await tab.playwright.getByRole('tab',{name:label,exact:true}).getAttribute('aria-selected'),'true');
      if(label!=='完整配置')assert.match(await tab.playwright.getByRole('tabpanel',{name:label,exact:true}).innerText(),/—/);
      if(label==='軸心')assert.doesNotMatch(await tab.playwright.getByRole('tabpanel',{name:label,exact:true}).innerText(),/Hexa|Free Ball|Low Orb/);
    }
  }
  await tab.reload();
  await tab.playwright.getByRole('heading',{name:'魔導神杖',exact:true}).waitFor({state:'visible'});
  assert.ok((await tab.url()).endsWith('#/blades/wizard-rod'));
  await tab.back();
  await tab.playwright.getByRole('heading',{name:'競賽統計',exact:true}).waitFor({state:'visible'});
  const errors=await tab.dev.logs({levels:['error'],limit:20});
  assert.equal(errors.length,0,JSON.stringify(errors));
  const result={size:prefix,layout,detail,reload:'PASS',back:'PASS',errors:0,result:'PASS'};
  await fs.writeFile(path.join(output,`check-${prefix}.json`),JSON.stringify(result,null,2));
  return result;
}

export async function checkInteractions({tab,base='http://127.0.0.1:4328',expected}) {
  expected ??= await loadExpected(base);
  const url=`${base}/competition-stats.html`;
  if(await tab.url()===url)await tab.reload();else await tab.goto(url);
  await tab.playwright.getByRole('heading',{name:'競賽統計',exact:true}).waitFor({state:'visible'});
  const mobile=await tab.playwright.getByRole('tab',{name:'上蓋',exact:true}).isVisible();
  const expansion=[['blades','上蓋'],['ratchets','固鎖'],['bits','軸心'],['assistBlades','輔助戰刃']].map(([key,label])=>[key,label,expected.categories[key].count]);
  for(const [key,label,count] of expansion){
    if(mobile)await tab.playwright.getByRole('tab',{name:label,exact:true}).click();
    const expand=tab.playwright.getByRole('button',{name:`查看完整排行（${count} 筆）`,exact:true});
    if(await expand.isVisible())await expand.click();
    assert.equal(await tab.playwright.locator(`#category-panel-${key} tbody tr`).count(),count);
  }
  await tab.playwright.getByRole('searchbox',{name:'搜尋上蓋',exact:true}).fill('魔導神杖');
  assert.match(await tab.playwright.getByRole('list',{name:'上蓋搜尋結果'}).innerText(),/Wizard Rod/);
  await tab.playwright.getByRole('searchbox',{name:'搜尋上蓋',exact:true}).press('ArrowDown');
  const active=await tab.playwright.evaluate(()=>({tag:document.activeElement.tagName,text:document.activeElement.textContent}));
  assert.equal(active.tag,'A');assert.match(active.text,/魔導神杖/);
  await tab.playwright.getByRole('list',{name:'上蓋搜尋結果'}).getByRole('link').press('Enter');
  await tab.playwright.getByRole('heading',{name:'魔導神杖',exact:true}).waitFor({state:'visible'});
  await tab.playwright.getByRole('link',{name:'← 返回排行榜',exact:true}).click();
  await tab.playwright.getByRole('heading',{name:'競賽統計',exact:true}).waitFor({state:'visible'});
  assert.equal(await tab.playwright.locator('#category-panel-assistBlades tbody tr').count(),expected.categories.assistBlades.count);
  assert.equal(await tab.playwright.getByRole('searchbox',{name:'搜尋上蓋',exact:true}).getAttribute('id'),'blade-search');
  assert.equal(await tab.playwright.getByRole('searchbox',{name:'搜尋上蓋',exact:true}).evaluate(el=>el.value),'魔導神杖');
  if(mobile)assert.equal(await tab.playwright.getByRole('tab',{name:'輔助戰刃',exact:true}).getAttribute('aria-selected'),'true');
  for(const query of ['Wizard Rod','WIZARD_ROD','TYRANNO_BEAT','Tyranno Beat','暴龍霸擊','グローリーワルキューレ','GLORY_VALKYRIE','Antler','Captain America','Hover Wyvern','飛龍凌空','HOVER_WYVERN','Pegasus Blast','天馬爆擊','PEGASUS_BLAST','霜輝銀狼','Silver Wolf','SILVER_WOLF']){
    await tab.playwright.getByRole('searchbox',{name:'搜尋上蓋',exact:true}).fill(query);
    assert.ok(await tab.playwright.getByRole('list',{name:'上蓋搜尋結果'}).getByRole('link').count(),query);
  }
  // Ranked, unranked, no-data and unconfirmed-name pages picked from the data.
  for(const {query,heading,english,status,slug} of expected.searchCases){
    await tab.playwright.getByRole('searchbox',{name:'搜尋上蓋',exact:true}).fill(query);
    await tab.playwright.getByRole('searchbox',{name:'搜尋上蓋',exact:true}).press('Enter');
    await tab.playwright.getByRole('heading',{name:heading,exact:true}).waitFor({state:'visible'});
    assert.match(await tab.playwright.locator('.status-pill').innerText(),new RegExp(status));
    assert.equal(await tab.playwright.locator('.english-name').innerText(),english);
    assert.ok((await tab.url()).endsWith(`#\/blades\/${slug}`));
    await tab.reload();
    await tab.playwright.getByRole('heading',{name:heading,exact:true}).waitFor({state:'visible'});
    await tab.playwright.getByRole('link',{name:'← 返回排行榜',exact:true}).click();
    await tab.playwright.getByRole('heading',{name:'競賽統計',exact:true}).waitFor({state:'visible'});
  }
  await tab.playwright.getByRole('button',{name:'清除',exact:true}).click();
  const allResults=await tab.playwright.getByRole('list',{name:'上蓋搜尋結果'}).getByRole('link').count();
  assert.ok(allResults>=expected.minimumSearchResults,`${allResults} search results, expected at least ${expected.minimumSearchResults}`);
  await tab.playwright.getByRole('searchbox',{name:'搜尋上蓋',exact:true}).fill('no-such-blade-zzzz');
  assert.match(await tab.playwright.getByRole('status').innerText(),/找不到符合/);
  assert.equal(await tab.playwright.getByRole('list',{name:'上蓋搜尋結果'}).getByRole('link').count(),0);
  return {expansion:expansion.map(([,,count])=>count),search:'PASS',keyboard:'PASS',returnState:'PASS',unranked:'PASS',noData:'PASS',unmatched:'PASS',allResults,result:'PASS'};
}

export async function checkDensity({tab,viewport,width,height,base='http://127.0.0.1:4328'}) {
  const size=`${width}x${height}`,url=`${base}/competition-stats.html?density=${size}`;
  await viewport.set({width,height});
  await tab.goto(url);
  await tab.playwright.getByRole('heading',{name:'競賽統計',exact:true}).waitFor({state:'visible'});
  const home=await tab.playwright.evaluate(()=>{
    const panels=[...document.querySelectorAll('.ranking-panel')].filter(node=>getComputedStyle(node).display!=='none');
    const nav=document.querySelector('.bottom-nav'),navHeight=nav&&getComputedStyle(nav).display!=='none'?nav.getBoundingClientRect().height:0;
    const safeBottom=innerHeight-navHeight,rows=panels[0]?[...panels[0].querySelectorAll('tbody tr')]:[];
    return {width:innerWidth,height:innerHeight,overflow:document.documentElement.scrollWidth>document.documentElement.clientWidth,panelCount:panels.length,visibleFirstPanelRows:rows.filter(row=>row.getBoundingClientRect().bottom<=safeBottom).length,navHeight,mainPaddingBottom:Number.parseFloat(getComputedStyle(document.querySelector('.stats-main')).paddingBottom),categoryTabHeights:[...document.querySelectorAll('#category-tabs [role=tab]')].filter(node=>getComputedStyle(node).display!=='none').map(node=>node.getBoundingClientRect().height)};
  });
  assert.deepEqual([home.width,home.height],[width,height]);
  assert.equal(home.overflow,false);
  assert.equal(home.panelCount,width<768?1:4);
  if(width<768)assert.ok(home.categoryTabHeights.every(value=>value>=44));
  await fs.mkdir(output,{recursive:true});
  await fs.writeFile(path.join(output,`density-after-${size}.png`),await tab.screenshot({fullPage:false}));
  let detail=null,bottomSafety=null;
  if(width<768){
    await tab.goto(`${url}#/blades/wizard-rod`);
    await tab.playwright.getByRole('heading',{name:'魔導神杖',exact:true}).waitFor({state:'visible'});
    detail=await tab.playwright.evaluate(()=>{
      const cards=[...document.querySelectorAll('.summary-metrics>div')],tabs=[...document.querySelectorAll('#detail-tab-combos,#detail-tab-ratchets,#detail-tab-bits')],numbers=[...document.querySelectorAll('#detail-panel-combos .number')];
      return {overflow:document.documentElement.scrollWidth>document.documentElement.clientWidth,cardsSameRow:new Set(cards.map(node=>node.getBoundingClientRect().top)).size===1,cardHeights:cards.map(node=>node.getBoundingClientRect().height),tabHeights:tabs.map(node=>node.getBoundingClientRect().height),topCutsNoWrap:getComputedStyle(cards[2].querySelector('dd')).whiteSpace==='nowrap'&&cards[2].querySelector('dd').scrollWidth<=cards[2].querySelector('dd').clientWidth,numbersUnclipped:numbers.every(node=>node.scrollWidth<=node.clientWidth+1)};
    });
    assert.equal(detail.overflow,false);assert.equal(detail.cardsSameRow,true);assert.equal(detail.topCutsNoWrap,true);assert.equal(detail.numbersUnclipped,true);assert.ok(detail.tabHeights.every(value=>value>=44));
    await fs.writeFile(path.join(output,`density-wizard-combos-${size}.png`),await tab.screenshot({fullPage:false}));
    await tab.playwright.getByRole('tab',{name:'軸心',exact:true}).click();
    await fs.writeFile(path.join(output,`density-wizard-bits-${size}.png`),await tab.screenshot({fullPage:false}));
    await tab.goto(url);await tab.playwright.getByRole('heading',{name:'競賽統計',exact:true}).waitFor({state:'visible'});
    await tab.playwright.getByRole('button',{name:/查看完整排行/}).click();
    await tab.playwright.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight));
    bottomSafety=await tab.playwright.evaluate(()=>{const nav=document.querySelector('.bottom-nav').getBoundingClientRect(),last=document.querySelector('#category-panel-blades tbody tr:last-child').getBoundingClientRect();return {clear:last.bottom<=nav.top,lastBottom:last.bottom,navTop:nav.top};});
    assert.equal(bottomSafety.clear,true);
  }
  return {size,home,detail,bottomSafety,result:'PASS'};
}
