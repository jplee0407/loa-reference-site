// E2E 시나리오 — 가이드 8장 검증 기준 1(전 구간) · 4(권한) + 엑셀 일괄 등록 · 조회 권한
// 실행: npm run e2e  (app/을 임시 서버로 띄우고 headless Chromium으로 확인)
// 필요: npm i -D playwright && npx playwright install chromium
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../app');
const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'out');
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  const f = fs.existsSync(p) && fs.statSync(p).isDirectory() ? path.join(p, 'index.html') : p;
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': `${TYPES[path.extname(f)] || 'application/octet-stream'}; charset=utf-8` }).end(fs.readFileSync(f));
}).listen(0);
const BASE = `http://localhost:${server.address().port}/`;

const results = [];
async function step(id, name, fn) {
  try {
    await fn();
    results.push({ id, name, ok: true });
    console.log(`  ✔ ${id} ${name}`);
  } catch (e) {
    results.push({ id, name, ok: false, err: e.message });
    console.log(`  ✘ ${id} ${name}\n    ${e.message}`);
  }
}
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('dialog', (d) => d.accept());
const go = async (hash) => { await page.evaluate((h) => (location.hash = h), hash); await page.waitForTimeout(300); };
const text = () => page.innerText('#page');
const as = async (ref) => { await page.selectOption('#demo-switch', ref); await page.waitForTimeout(300); };
const shot = (n) => page.screenshot({ path: path.join(OUT, `${n}.png`), fullPage: true });

await page.goto(BASE);
await page.waitForSelector('#demo-switch');
await page.click('#demo-reset');
await page.waitForTimeout(800);

console.log('S-01 공개 화면');
await step('S-01a', '비회원은 CAS로 검색되고 가격은 보이지 않음', async () => {
  await go('#/products?q=108-88-3');
  expect((await text()).includes('톨루엔'), '검색 결과에 톨루엔 없음');
  await go('#/products/P1');
  const t = await text();
  expect(t.includes('회원에게만') && !t.includes('₩ 1,683,000'), '비회원에게 가격 노출');
});

console.log('S-02 회원가입');
await step('S-02', '사업자번호 조회 · 이메일 인증 · 가입', async () => {
  await go('#/signup');
  await page.fill('input[name=bizNo]', '9998844007');
  await page.click('#biz');
  expect((await page.innerText('#biz-msg')).includes('계속사업자'), '사업자 조회 실패');
  await page.fill('input[name=companyName]', '마바화학㈜ (가상)');
  await page.fill('input[name=loginId]', 'newbuyer');
  await page.fill('input[name=password]', 'test1234');
  await page.fill('input[name=password2]', 'test1234');
  await page.fill('input[name=name]', '오신규');
  await page.fill('input[name=email]', 'new@mabachem.example');
  await page.click('#send');
  const code = (await page.innerText('#code-msg')).match(/(\d{6})/)[1];
  await page.fill('input[name=code]', code);
  await page.click('#verify');
  await page.check('input[name=agreeTerms]');
  await page.check('input[name=agreePrivacy]');
  await page.click('#f button.primary');
  await page.waitForTimeout(500);
  expect((await page.innerText('header.site')).includes('오신규'), '가입 후 로그인 안 됨');
});

console.log('S-03 견적서');
let quoteNo;
await step('S-03', '톤수 선택 → 견적서 즉시 발급 · 금액 정확', async () => {
  await go('#/products/P1');
  await page.check('input[value=TON_10_100]');
  await page.click('#btn-quote');
  await page.waitForTimeout(500);
  const t = await text();
  expect(t.includes('견 적 서') && t.includes('마바화학') && t.includes('₩ 5,313,000'), '견적서 내용 오류');
  quoteNo = t.match(/Q-\d{8}-\d{3}/)[0];
  await shot('S-03_quote');
});

console.log('S-04 구매 신청 → 발급 전 구간');
let orderId;
await step('S-04a', '구매 신청 → 계약서 생성 · 해시 · 신청 상태', async () => {
  await go('#/order/new/P1?band=TON_10_100');
  await page.check('input[name=agree]');
  await page.click('#f button.primary');
  await page.waitForTimeout(700);
  orderId = (await page.evaluate(() => location.hash)).split('/').pop();
  const t = await text();
  expect(t.includes('신청') && /[0-9a-f]{64}/.test(t), '신청 · 해시 표시 없음');
  const s = await page.evaluate(() => JSON.parse(localStorage.getItem('loa-demo-v1')));
  expect(s.quotes.find((q) => q.quoteNo === quoteNo).convertedOrderId === orderId, '견적 → 구매 전환 미기록');
});
await step('S-04b', '날인본 수령 전 승인 버튼 비활성', async () => {
  await as('admin:A1');
  await go(`#/admin/orders/${orderId}`);
  expect(await page.isDisabled('button[data-to=APPROVED]'), '승인 버튼이 활성화됨');
});
await step('S-04c', '수령 확인 → 승인 → 발행 목록 → 청구 → 입금 → 발급서 → 발급', async () => {
  await page.click('#signed');
  await page.waitForTimeout(400);
  await page.click('button[data-to=APPROVED]');
  await page.waitForTimeout(400);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#listed')]);
  // headless Chromium은 한글 파일명을 'download'로 바꾼다 → 파일 내용으로 확인 (CLAUDE.md 배운 점)
  const listFile = path.join(OUT, 'invoice-list.xlsx');
  await dl.saveAs(listFile);
  expect(fs.readFileSync(listFile).subarray(0, 2).toString() === 'PK', '발행 목록 엑셀이 아님');
  await page.waitForTimeout(400);
  await page.click('button[data-to=INVOICED]');
  await page.waitForTimeout(400);
  await page.click('button[data-to=PAID]');
  await page.waitForTimeout(400);
  expect(await page.isDisabled('button[data-to=ISSUED]'), '발급서 없이 발급 가능');
  await page.setInputFiles('#loa', { name: 'LOA_발급서.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 demo') });
  await page.waitForTimeout(400);
  await page.click('button[data-to=ISSUED]');
  await page.waitForTimeout(400);
  expect((await text()).includes('발급 완료'), '발급 완료 아님');
  await shot('S-04_admin_issued');
});
await step('S-04d', '구매자: 5단계 완료 · 발급서 다운로드 · 알림 메일 6통', async () => {
  await as('member:M3');
  await go(`#/mypage/orders/${orderId}`);
  expect((await text()).includes('LOA 발급서 내려받기'), '발급서 버튼 없음');
  await go(`#/doc/loa/${orderId}`);
  expect((await text()).includes('LETTER OF ACCESS'), '발급서 화면 없음');
  await go('#/mypage?tab=mails');
  const t = await text();
  for (const k of ['구매 신청 접수', '계약 승인', '세금계산서 발행', '입금 확인', 'LOA 발급 완료']) expect(t.includes(k), `메일 누락: ${k}`);
});

console.log('S-05 보완 요청 · 취소');
await step('S-05', '보완 요청은 상태 유지 + 메일, 관리자 취소는 사유 필수', async () => {
  await as('admin:A1');
  await go('#/admin/orders/L3');
  await page.click('summary:has-text("보완 요청")');
  await page.fill('#rev', '대표자 날인 누락');
  await page.click('#rev-send');
  await page.waitForTimeout(400);
  expect((await text()).includes('보완 요청: 대표자 날인 누락'), '보완 이력 없음');
  await page.click('button[data-to=CANCELED]');
  await page.waitForTimeout(300);
  expect((await text()).includes('신청'), '사유 없이 취소됨');
  await page.fill('[data-reason=CANCELED]', '구매자 요청으로 취소');
  await page.click('button[data-to=CANCELED]');
  await page.waitForTimeout(400);
  expect((await text()).includes('취소된 구매 건'), '취소 실패');
});

console.log('S-06 권한');
await step('S-06a', '다른 회원 구매 건 · 계약서 · 발급서 접근 차단 (IDOR)', async () => {
  await as('member:M2');
  for (const h of ['#/mypage/orders/L1', '#/doc/contract/L1', '#/doc/loa/L1']) {
    await go(h);
    const t = await text();
    expect(t.includes('찾을 수 없습니다') && !t.includes('가나화학'), `차단 실패: ${h}`);
  }
});
await step('S-06b', '조회 권한 관리자는 처리 버튼이 없음', async () => {
  await as('admin:A2');
  await go('#/admin/orders/L4');
  expect((await page.$$('button[data-to]')).length === 0, '조회 권한에 처리 버튼 노출');
});

console.log('S-07 엑셀 일괄 등록');
await step('S-07', '샘플 업로드 → 정상 1 · 중복 1 · 오류 3 → 등록', async () => {
  await as('admin:A1');
  await go('#/admin/import');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#sample')]);
  const f = path.join(OUT, 'sample.xlsx');
  await dl.saveAs(f);
  await page.setInputFiles('#file', f);
  await page.waitForTimeout(800);
  const t = await text();
  expect(/정상\(신규\)\s*1/.test(t) && /중복\(갱신\)\s*1/.test(t) && /오류\s*3/.test(t), `분류 오류: ${t.slice(0, 300)}`);
  await shot('S-07_import');
  await page.click('#apply');
  await page.waitForTimeout(500);
  await go('#/products?q=100-41-4');
  expect((await text()).includes('에틸벤젠'), '신규 상품 미등록');
});

console.log(`\n결과: ${results.filter((r) => r.ok).length}/${results.length} 통과, 페이지 오류 ${errors.length}건`);
if (errors.length) console.log(errors);
fs.writeFileSync(path.join(OUT, 'result.json'), JSON.stringify({ at: new Date().toISOString(), results, errors }, null, 2));
await browser.close();
server.close();
process.exit(results.every((r) => r.ok) && !errors.length ? 0 : 1);
