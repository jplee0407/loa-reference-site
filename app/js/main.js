// 앱 진입점: 해시 라우터 · 레이아웃 · 데모 바
import * as store from './store.js';
import { html, render, toast } from './ui.js';
import * as pub from './pages/public.js';
import * as mem from './pages/member.js';
import * as ord from './pages/order.js';
import * as adm from './pages/admin.js';

const routes = [
  ['/', pub.home],
  ['/process', pub.process],
  ['/products', pub.productList],
  ['/products/:id', pub.productDetail],
  ['/notices', pub.notices],
  ['/notices/:id', pub.noticeDetail],
  ['/faq', pub.faq],
  ['/discuss', pub.discuss],
  ['/terms', pub.terms],
  ['/privacy', pub.privacy],
  ['/login', mem.login],
  ['/signup', mem.signup],
  ['/me', mem.myInfo],
  ['/inquiry', mem.inquiry],
  ['/order/new/:productId', ord.orderNew],
  ['/mypage', ord.mypage],
  ['/mypage/orders/:id', ord.orderDetail],
  ['/doc/quote/:id', ord.quoteDoc],
  ['/doc/contract/:id', ord.contractDoc],
  ['/doc/loa/:id', ord.loaDoc],
  ['/admin', adm.dashboard],
  ['/admin/products', adm.products],
  ['/admin/products/:id', adm.productEdit],
  ['/admin/import', adm.importPage],
  ['/admin/categories', adm.categories],
  ['/admin/orders', adm.orders],
  ['/admin/orders/new', adm.manualOrder],
  ['/admin/orders/:id', adm.orderAdmin],
  ['/admin/quotes', adm.quotes],
  ['/admin/members', adm.members],
  ['/admin/inquiries', adm.inquiries],
  ['/admin/notices', adm.noticesAdmin],
  ['/admin/mails', adm.mails],
  ['/admin/audit', adm.audit],
];

function match(path) {
  for (const [pattern, fn] of routes) {
    const pp = pattern.split('/');
    const ap = path.split('/');
    if (pp.length !== ap.length) continue;
    const params = {};
    let ok = true;
    for (let i = 0; i < pp.length; i++) {
      if (pp[i].startsWith(':')) params[pp[i].slice(1)] = decodeURIComponent(ap[i]);
      else if (pp[i] !== ap[i]) ok = false;
    }
    if (ok) return { fn, params };
  }
  return null;
}

function parseHash() {
  const h = location.hash.slice(1) || '/';
  const qi = h.indexOf('?'); // CLAUDE.md 배운 점: ? 앞까지만 경로로 비교
  const path = (qi >= 0 ? h.slice(0, qi) : h).replace(/\/$/, '') || '/';
  const query = Object.fromEntries(new URLSearchParams(qi >= 0 ? h.slice(qi + 1) : ''));
  return { path, query };
}

function layout(user, path) {
  const isAdminArea = path.startsWith('/admin');
  const accounts = store.demoAccounts();
  const cur = user ? `${user.kind}:${user.id}` : '';
  const userNav = user
    ? user.kind === 'admin'
      ? html`<a href="#/admin">관리자 화면</a><span class="who">${user.name}</span><a href="#/" data-act="logout">로그아웃</a>`
      : html`<a href="#/mypage">마이페이지</a><span class="who">${user.name} · ${user.company?.name}</span><a href="#/" data-act="logout">로그아웃</a>`
    : html`<a href="#/login">로그인</a><a href="#/signup" class="btn sm">회원가입</a>`;
  return html`
  <div class="demobar">
    <span class="tag">시제품</span>
    <span class="hide-sm">컨설턴트 논의용 · 모든 데이터는 가상 · 이 브라우저에만 저장됩니다</span>
    <label>계정 전환
      <select id="demo-switch">
        <option value="" ${!cur ? 'selected' : ''}>비회원 (로그아웃)</option>
        ${accounts.map((a) => html`<option value="${a.ref}" ${a.ref === cur ? 'selected' : ''}>${a.label}</option>`)}
      </select>
    </label>
    <a href="#/discuss" class="discuss">논의 포인트</a>
    <button id="demo-reset" class="link">데이터 초기화</button>
  </div>
  ${isAdminArea ? adm.adminHeader(user, path) : html`
  <header class="site">
    <div class="wrap">
      <a href="#/" class="logo"><b>LOA</b> 참조권 센터<small>㈜티오이십일</small></a>
      <nav class="main">
        <a href="#/process" class="${path === '/process' ? 'on' : ''}">구매 절차</a>
        <a href="#/products" class="${path.startsWith('/products') ? 'on' : ''}">물질 검색</a>
        <a href="#/notices" class="${path.startsWith('/notices') ? 'on' : ''}">공지</a>
        <a href="#/faq" class="${path === '/faq' ? 'on' : ''}">FAQ</a>
        <a href="#/inquiry" class="${path === '/inquiry' ? 'on' : ''}">문의</a>
      </nav>
      <nav class="user">${userNav}</nav>
    </div>
  </header>`}
  <main id="page" class="${isAdminArea ? 'admin' : 'wrap'}"></main>
  ${isAdminArea ? '' : html`
  <footer class="site"><div class="wrap">
    <div><b>㈜티오이십일</b> (데모 정보) · 사업자등록번호 000-00-00000 · 통신판매업 신고 확인 필요(가이드 R4)</div>
    <div><a href="#/terms">이용약관</a> · <a href="#/privacy"><b>개인정보처리방침</b></a> · <a href="#/discuss">논의 포인트</a></div>
  </div></footer>`}`;
}

let renderSeq = 0;
async function route() {
  const seq = ++renderSeq;
  const { path, query } = parseHash();
  const user = store.currentUser();
  const app = document.getElementById('app');
  render(app, layout(user, path));
  const page = document.getElementById('page');
  const m = match(path);
  try {
    if (!m) {
      render(page, html`<h1>페이지를 찾을 수 없습니다</h1><p><a href="#/">홈으로</a></p>`);
    } else {
      const out = await m.fn({ params: m.params, query, user, page, rerender: route });
      if (seq !== renderSeq) return;
      if (out) render(page, out);
      m.fn.after?.({ params: m.params, query, user, page, rerender: route });
    }
  } catch (e) {
    console.error(e);
    render(page, html`<div class="alert err"><b>오류</b><pre>${e.message}</pre></div>`);
  }
  window.scrollTo(0, 0);
}

document.addEventListener('change', (e) => {
  if (e.target.id === 'demo-switch') {
    store.demoSwitch(e.target.value);
    const v = e.target.value;
    location.hash = v.startsWith('admin') ? '#/admin' : v ? '#/mypage' : '#/';
    route();
  }
});
document.addEventListener('click', async (e) => {
  const t = e.target.closest('[data-act]');
  if (t?.dataset.act === 'logout') {
    e.preventDefault();
    store.logout();
    location.hash = '#/';
    route();
  }
  if (e.target.id === 'demo-reset') {
    if (!confirm('데모 데이터를 처음 상태로 되돌릴까요? 만든 구매 건 · 메모가 지워집니다.')) return;
    await store.reset();
    toast('데모 데이터를 초기화했습니다');
    location.hash = '#/';
    route();
  }
});
window.addEventListener('hashchange', route);

(async () => {
  await store.init();
  route();
})();
