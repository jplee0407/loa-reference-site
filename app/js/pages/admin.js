// 관리자 화면 — 가이드 4.1.2 전 메뉴, 3.5 사람/시스템 역할, 3.6 감사 로그
import * as store from '../store.js';
import { html, render, toast, money, statusBadge, stepper, fmtDateTime, empty, downloadXlsx, formData, qs } from '../ui.js';
import { BANDS, bandLabel, allowedBands } from '../core/bands.js';
import { nextActions, stateLabel, canRequestRevision, STATES } from '../core/orderState.js';
import { actorOf, canManageOrders } from '../core/access.js';
import { formatBizNo, isValidBizNo } from '../core/validate.js';
import { toMinor, formatMoney, CURRENCIES } from '../core/pricing.js';
import { COLUMNS, rowsFromSheet, validateRows, summarize } from '../core/excelImport.js';
import { daysBetween, SIGNED_COPY_WAIT_DAYS } from '../core/numbering.js';
import { mailList } from './order.js';
import { INQUIRY_TYPES } from './member.js';

const MENU = [
  ['/admin', '대시보드'], ['/admin/orders', '구매 건'], ['/admin/products', '상품(물질)'], ['/admin/import', '엑셀 일괄 등록'],
  ['/admin/categories', '카테고리'], ['/admin/quotes', '견적 이력'], ['/admin/members', '회원'], ['/admin/inquiries', '문의'],
  ['/admin/notices', '공지'], ['/admin/mails', '발송 메일함'], ['/admin/audit', '감사 로그'],
];

export function adminHeader(user, path) {
  return html`
  <header class="admin-h">
    <a href="#/admin" class="logo"><b>LOA</b> 관리자</a>
    <nav>${MENU.map(([href, label]) => html`<a href="#${href}" class="${path === href || (href !== '/admin' && path.startsWith(href)) ? 'on' : ''}">${label}</a>`)}</nav>
    <div class="who">${user ? html`${user.name} <span class="badge ${user.role === 'OPERATOR' ? 'st-approved' : 'st-canceled'}">${user.role === 'OPERATOR' ? '운영' : '조회'}</span> <a href="#/" data-act="logout">로그아웃</a>` : ''} <a href="#/">사용자 사이트 →</a></div>
  </header>`;
}

function guard(page, user) {
  if (user?.kind === 'admin') return false;
  render(page, html`<div class="alert">관리자 로그인이 필요합니다. <a href="#/login">로그인</a> 또는 상단 "계정 전환"에서 관리자를 고르세요.</div>`);
  return true;
}
const readOnlyNote = (user) => (canManageOrders(user) ? '' : html`<div class="alert warn">조회 권한 계정입니다. 변경 버튼이 보이지 않거나 비활성화됩니다 (가이드 4.1.2 관리자 권한 분리).</div>`);

const orderRow = (o, extra = '') => html`<tr><td><a class="mono" href="#/admin/orders/${o.id}">${o.orderNo}</a></td><td>${o.buyer.companyName}${o.source === 'MANUAL' ? html` <span class="badge">수동</span>` : ''}</td><td>${o.priceSnapshot.nameKo}</td><td>${o.priceSnapshot.bandLabel}</td><td class="r">${money(o.priceSnapshot.total, o.priceSnapshot.currency)}</td><td>${statusBadge(o.status)}</td><td>${o.createdAt.slice(0, 10)}</td>${extra}</tr>`;
const orderHead = (extra = '') => html`<thead><tr><th>문서번호</th><th>구매 업체</th><th>물질</th><th>톤수</th><th class="r">합계</th><th>상태</th><th>신청일</th>${extra}</tr></thead>`;

export function dashboard({ page, user }) {
  if (guard(page, user)) return;
  const d = store.dashboard();
  const queue = (title, list, hint) => html`<section class="card"><div class="card-h"><h2>${title} <span class="count">${list.length}</span></h2></div>
    ${list.length ? html`<ul class="list">${list.slice(0, 5).map((o) => html`<li><a href="#/admin/orders/${o.id}" class="mono">${o.orderNo}</a> ${o.buyer.companyName} · ${o.priceSnapshot.nameKo}<span>${o.createdAt.slice(0, 10)}</span></li>`)}</ul>` : html`<p class="muted">없음</p>`}
    <p class="muted small">${hint}</p></section>`;
  render(page, html`
  <h1>대시보드</h1>
  ${readOnlyNote(user)}
  <div class="stat-row">${['REQUESTED', 'APPROVED', 'INVOICED', 'PAID', 'ISSUED', 'CANCELED'].map((s) => html`<a class="stat" href="#/admin/orders?status=${s}"><span>${stateLabel(s)}</span><b>${d.counts[s]}</b></a>`)}
    <a class="stat alt" href="#/admin/quotes"><span>견적 → 구매 전환</span><b>${d.quotesConverted}/${d.quotes}</b></a></div>
  ${d.overdueSigned.length ? html`<div class="alert warn"><b>날인본 미수령 ${SIGNED_COPY_WAIT_DAYS}일 초과 ${d.overdueSigned.length}건</b> — 자동 취소하지 않습니다. 구매자에게 연락해 주세요 <span class="qtag">Q7</span>
    ${d.overdueSigned.map((o) => html`<div><a href="#/admin/orders/${o.id}" class="mono">${o.orderNo}</a> ${o.buyer.companyName} · 신청 후 ${daysBetween(o.createdAt, store.today())}일</div>`)}</div>` : ''}
  <div class="grid3">
    ${queue('날인본 대기', d.waitingSigned, '구매자가 이메일로 보낸 날인본을 받으면 "수령 확인"')}
    ${queue('승인 대기', d.toApprove, '날인본 수령 확인 완료 → 원본 대조 후 승인')}
    ${queue('발행 목록 전달 대기', d.toInvoiceList, '승인 건을 경영지원실 세금계산서 발행 목록으로 전달')}
    ${queue('청구 전환 대기', d.toInvoice, '경영지원실 발행 확인 후 "청구"로 전환')}
    ${queue('발급 대기', d.toIssue, '입금 확인 완료 → LOA 발급서 등록 후 발급 완료')}
    <section class="card"><div class="card-h"><h2>미답변 문의 <span class="count">${d.openInquiries.length}</span></h2><a href="#/admin/inquiries">전체</a></div>
      ${d.openInquiries.length ? html`<ul class="list">${d.openInquiries.slice(0, 5).map((i) => html`<li>${INQUIRY_TYPES[i.type]} · ${i.companyName || i.email}<span>${i.createdAt.slice(0, 10)}</span></li>`)}</ul>` : html`<p class="muted">없음</p>`}
      <h2 class="mt">최근 가입</h2><ul class="list">${d.recentMembers.map((m) => html`<li>${m.name} · ${store.db().companies.find((c) => c.id === m.companyId)?.name}<span>${m.createdAt.slice(0, 10)}</span></li>`)}</ul>
    </section>
  </div>`);
}

export function orders({ page, user, query }) {
  if (guard(page, user)) return;
  const s = store.db();
  const status = query.status || '';
  const q = (query.q || '').trim();
  const from = query.from || '';
  const to = query.to || '';
  const list = s.orders
    .filter((o) => (!status || o.status === status) && (!q || `${o.orderNo} ${o.buyer.companyName} ${o.priceSnapshot.nameKo} ${o.priceSnapshot.casNo}`.includes(q)))
    .filter((o) => (!from || o.createdAt.slice(0, 10) >= from) && (!to || o.createdAt.slice(0, 10) <= to))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const op = canManageOrders(user);
  render(page, html`
  <div class="title-row"><h1>구매 건 관리</h1>${op ? html`<a class="btn" href="#/admin/orders/new">오프라인 계약 수동 등록</a>` : ''}</div>
  ${readOnlyNote(user)}
  <form class="filters" id="f">
    <select name="status"><option value="">전체 상태</option>${Object.keys(STATES).map((k) => html`<option value="${k}" ${k === status ? 'selected' : ''}>${stateLabel(k)}</option>`)}</select>
    <input name="q" value="${q}" placeholder="문서번호 · 업체 · 물질 · CAS">
    <input type="date" name="from" value="${from}"> ~ <input type="date" name="to" value="${to}">
    <button class="btn">검색</button>
  </form>
  <form id="sel">
  <table class="tbl hover">${orderHead(html`<th>날인본</th><th><input type="checkbox" id="all" aria-label="전체 선택"></th>`)}<tbody>
    ${list.map((o) => orderRow(o, html`<td>${o.status === 'REQUESTED' ? (o.signedReceivedAt ? '수령' : html`<span class="muted">대기</span>`) : '-'}</td><td><input type="checkbox" name="id" value="${o.id}"></td>`))}
  </tbody></table>
  ${list.length ? '' : empty('조건에 맞는 구매 건이 없습니다')}
  <div class="actions">
    <button type="button" class="btn ghost" id="export">선택 항목 엑셀 내보내기</button>
    ${op ? html`<button type="button" class="btn" id="invoice">선택한 승인 건 → 경영지원실 발행 목록 (엑셀)</button>` : ''}
    <span class="muted">발행 목록은 승인 상태 건만 포함됩니다. 경영지원실 발행 확인 후 각 건을 "청구"로 바꾸세요.</span>
  </div>
  </form>`);
  page.querySelector('#f').onsubmit = (e) => {
    e.preventDefault();
    location.hash = `#/admin/orders${qs(formData(e.target))}`;
  };
  const selected = () => [...page.querySelectorAll('input[name=id]:checked')].map((x) => x.value);
  page.querySelector('#all').onchange = (e) => page.querySelectorAll('input[name=id]').forEach((x) => (x.checked = e.target.checked));
  page.querySelector('#export').onclick = () => {
    const ids = selected();
    const rows = s.orders.filter((o) => (ids.length ? ids.includes(o.id) : list.includes(o))).map((o) => ({ ...store.invoiceRow(o), 상태: stateLabel(o.status), 신청일: o.createdAt.slice(0, 10), 계약서해시: o.contractHash }));
    downloadXlsx(`LOA_구매건_${store.today()}.xlsx`, '구매건', rows);
    store.logView('order-export', ids.join(',') || 'filtered');
  };
  page.querySelector('#invoice')?.addEventListener('click', () => {
    const ids = selected();
    const approved = s.orders.filter((o) => ids.includes(o.id) && o.status === 'APPROVED');
    if (!approved.length) return toast('승인 상태인 건을 골라 주세요', 'warn');
    const rows = store.markInvoiceListed(approved.map((o) => o.id));
    downloadXlsx(`세금계산서_발행목록_${store.today()}.xlsx`, '발행목록', rows);
    toast(`${rows.length}건을 발행 목록으로 넘겼습니다`);
    location.hash = `#/admin/orders?status=APPROVED&t=${Date.now()}`;
  });
}

export function orderAdmin({ page, params, user }) {
  if (guard(page, user)) return;
  const o = store.orderFor(params.id);
  if (!o) return render(page, html`<h1>구매 건을 찾을 수 없습니다</h1>`);
  store.logView('order', o.id);
  const s = o.priceSnapshot;
  const actor = actorOf(user);
  const acts = nextActions(o, actor);
  const op = canManageOrders(user);
  const hist = store.historyOf(o.id);
  const task = {
    REQUESTED: o.signedReceivedAt ? '② 원본(문서번호 · 해시)과 날인본을 대조한 뒤 승인하거나 보완 요청' : '① 구매자가 이메일로 보낸 날인본을 받으면 "날인본 수령 확인"',
    APPROVED: o.invoiceListedAt ? '④ 경영지원실 세금계산서 발행 확인 → "청구"로 전환' : '③ 구매 건 목록에서 경영지원실 발행 목록으로 전달 (또는 아래 버튼)',
    INVOICED: '⑤ 입금 확인 후 "입금 확인"',
    PAID: '⑥ LOA 발급서 PDF 등록 → "발급 완료"',
    ISSUED: '완료',
    CANCELED: '취소됨',
  }[o.status];
  render(page, html`
  <a href="#/admin/orders" class="back">← 구매 건 목록</a>
  <h1>구매 건 <span class="mono sub">${o.orderNo}</span> ${statusBadge(o.status)} ${o.source === 'MANUAL' ? html`<span class="badge">오프라인 수동 등록</span>` : ''}</h1>
  ${stepper(o.status)}
  ${readOnlyNote(user)}
  <div class="alert info"><b>다음 할 일</b> ${task}</div>
  <div class="grid2 wide-left">
    <section class="card">
      <h2>구매자 · 계약 내용 <small>(신청 시점 스냅샷)</small></h2>
      <table class="kv">
        <tr><th>업체</th><td>${o.buyer.companyName}</td><th>사업자등록번호</th><td class="mono">${formatBizNo(o.buyer.bizNo)}</td></tr>
        <tr><th>담당자</th><td>${o.buyer.name}</td><th>이메일 · 전화</th><td>${o.buyer.email} · ${o.buyer.phone || '-'}</td></tr>
        <tr><th>물질</th><td>${s.nameKo} <span class="mono">${s.casNo}</span></td><th>톤수 대역</th><td>${s.bandLabel}</td></tr>
        <tr><th>자료비용 + 행정비용</th><td>${money(s.dataCost, s.currency)} + ${money(s.adminFee, s.currency)}</td><th>합계 (VAT 포함)</th><td><b>${money(s.total, s.currency)}</b></td></tr>
        <tr><th>OR</th><td>${o.orYn ? o.foreignManufacturer : '아니요'}</td><th>양식 버전</th><td>${s.templateVersion}</td></tr>
        <tr><th>계약서 해시</th><td colspan="3" class="mono small">${o.contractHash}</td></tr>
        <tr><th>날인본 수령</th><td>${o.signedReceivedAt ? fmtDateTime(o.signedReceivedAt) : '-'}</td><th>발행 목록 전달</th><td>${o.invoiceListedAt ? fmtDateTime(o.invoiceListedAt) : '-'}</td></tr>
        <tr><th>LOA 발급서</th><td colspan="3">${o.loaFile ? `${o.loaFile.name} (${fmtDateTime(o.loaFile.uploadedAt)})` : '-'}</td></tr>
      </table>
      <div class="actions"><a class="btn ghost" href="#/doc/contract/${o.id}">계약서 원본 보기</a>${o.status === 'ISSUED' ? html`<a class="btn ghost" href="#/doc/loa/${o.id}">발급서 보기</a>` : ''}</div>
    </section>
    <section class="card">
      <h2>처리</h2>
      ${op ? html`
        ${o.status === 'REQUESTED' && !o.signedReceivedAt ? html`<button class="btn block" id="signed">날인본 수령 확인 (이메일로 받음)</button>` : ''}
        ${o.status === 'APPROVED' && !o.invoiceListedAt ? html`<button class="btn block" id="listed">경영지원실 발행 목록으로 전달</button>` : ''}
        ${o.status === 'PAID' ? html`<label class="file">LOA 발급서 PDF 등록<input type="file" id="loa" accept="application/pdf,.pdf"></label>${o.loaFile ? html`<p class="muted">등록됨: ${o.loaFile.name}</p>` : ''}` : ''}
        ${acts.map((a) => html`<div class="act">
          ${a.reasonRequired ? html`<input placeholder="취소 사유 (필수)" data-reason="${a.to}">` : ''}
          <button class="btn block ${a.to === 'CANCELED' ? 'danger ghost' : 'primary'}" data-to="${a.to}" ${a.blockedReason ? 'disabled' : ''}>${a.action}</button>
          ${a.blockedReason ? html`<span class="help bad">${a.blockedReason}</span>` : ''}</div>`)}
        ${canRequestRevision(o, actor) ? html`<details class="mt"><summary>보완 요청 (메일 발송, 상태 유지) <span class="qtag">Q8</span></summary><textarea id="rev" rows="3" placeholder="예: 2쪽 대표자 날인 누락, 톤수 대역 표기 확인 요청"></textarea><button class="btn ghost" id="rev-send">보완 요청 보내기</button></details>` : ''}
        ${!acts.length && o.status !== 'PAID' ? html`<p class="muted">더 처리할 단계가 없습니다.</p>` : ''}
      ` : html`<p class="muted">조회 권한으로는 처리할 수 없습니다.</p>`}
      <h2 class="mt">상태 이력 <small>append-only</small></h2>
      <ul class="timeline">${hist.map((h) => html`<li><span class="mono">${fmtDateTime(h.at)}</span><b>${h.from && h.from !== h.to ? `${stateLabel(h.from)} → ${stateLabel(h.to)}` : stateLabel(h.to)}</b><span>${h.actorType === 'ADMIN' ? '관리자' : '구매자'}${h.reason ? ` · ${h.reason}` : ''}</span></li>`)}</ul>
    </section>
  </div>`);
  const reload = (msg) => {
    toast(msg);
    location.hash = `#/admin/orders/${o.id}?t=${Date.now()}`;
  };
  const run = (fn, msg) => {
    try {
      fn();
      reload(msg);
    } catch (e) {
      toast(e.message, 'err');
    }
  };
  page.querySelector('#signed')?.addEventListener('click', () => run(() => store.markSignedReceived(o.id), '날인본 수령을 기록했습니다'));
  page.querySelector('#listed')?.addEventListener('click', () => run(() => downloadXlsx(`세금계산서_발행목록_${o.orderNo}.xlsx`, '발행목록', store.markInvoiceListed([o.id])), '발행 목록으로 전달했습니다'));
  page.querySelector('#loa')?.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) run(() => store.attachLoa(o.id, file.name), `발급서 ${file.name}을 등록했습니다`);
  });
  page.querySelectorAll('button[data-to]').forEach((b) => (b.onclick = () => {
    const reason = page.querySelector(`[data-reason="${b.dataset.to}"]`)?.value || '';
    run(() => store.transition(o.id, b.dataset.to, reason), `${stateLabel(b.dataset.to)}(으)로 바꾸고 구매자에게 알림 메일을 보냈습니다`);
  }));
  page.querySelector('#rev-send')?.addEventListener('click', () => run(() => store.requestRevision(o.id, page.querySelector('#rev').value), '보완 요청 메일을 보냈습니다'));
}

export function manualOrder({ page, user }) {
  if (guard(page, user)) return;
  if (!canManageOrders(user)) return render(page, html`<div class="alert warn">운영 권한이 필요합니다.</div>`);
  const s = store.db();
  const sellable = s.products.filter((p) => p.status === 'ON_SALE' && !p.negotiable);
  render(page, html`
  <a href="#/admin/orders" class="back">← 구매 건 목록</a>
  <h1>오프라인 계약 수동 등록</h1>
  <p class="meta">회원가입 없이 오프라인으로 계약한 건, 기존 계약 이력 이관에 씁니다 (켐토피아 방식, 가이드 4.1.2). 구매자 정보는 이 건의 스냅샷에만 저장됩니다.</p>
  <form id="f" class="form two card">
    <label class="full">구매자 입력 방식
      <span class="radios"><label class="chk"><input type="radio" name="mode" value="member" checked> 가입 회원에서 선택</label><label class="chk"><input type="radio" name="mode" value="direct"> 직접 입력 (비회원)</label></span></label>
    <label class="full" data-mode="member">회원<select name="memberId">${s.members.map((m) => html`<option value="${m.id}">${m.name} · ${s.companies.find((c) => c.id === m.companyId)?.name}</option>`)}</select></label>
    <label data-mode="direct" hidden>업체명<input name="companyName"></label>
    <label data-mode="direct" hidden>사업자등록번호<input name="bizNo"></label>
    <label data-mode="direct" hidden>담당자<input name="name"></label>
    <label data-mode="direct" hidden>담당자 이메일<input name="email"></label>
    <label>물질<select name="productId">${sellable.map((p) => html`<option value="${p.id}">${p.nameKo} (${p.casNo})</option>`)}</select></label>
    <label>톤수 대역<select name="band">${BANDS.map((b) => html`<option value="${b.code}">${b.label}</option>`)}</select></label>
    <label>계약일<input type="date" name="contractDate" value="${store.today()}"></label>
    <label>비고<input name="note" placeholder="예: 2025년 오프라인 계약 이관"></label>
    <div class="full"><button class="btn primary">등록</button></div>
  </form>`);
  const f = page.querySelector('#f');
  f.querySelectorAll('input[name=mode]').forEach((r) => (r.onchange = () => {
    f.querySelectorAll('[data-mode]').forEach((el) => (el.hidden = el.dataset.mode !== f.mode.value));
  }));
  f.onsubmit = async (e) => {
    e.preventDefault();
    const d = formData(f);
    if (d.mode === 'member') d.companyName = d.bizNo = d.name = d.email = '';
    else d.memberId = '';
    if (d.mode === 'direct' && !isValidBizNo(d.bizNo)) return toast('사업자등록번호를 확인하세요', 'err');
    try {
      const o = await store.manualOrder(d);
      toast(`${o.orderNo} 등록`);
      location.hash = `#/admin/orders/${o.id}`;
    } catch (err) {
      toast(err.message, 'err');
    }
  };
}

export function products({ page, user, query }) {
  if (guard(page, user)) return;
  const q = query.q || '';
  const list = store.searchProducts({ q, includeStopped: true });
  render(page, html`
  <div class="title-row"><h1>상품(물질) 관리</h1><a class="btn" href="#/admin/import">엑셀 일괄 등록</a></div>
  ${readOnlyNote(user)}
  <form class="filters" id="f"><input name="q" value="${q}" placeholder="물질명 · CAS"><button class="btn">검색</button></form>
  <table class="tbl hover"><thead><tr><th>ID</th><th>물질명</th><th>CAS No.</th><th>카테고리</th><th>최대톤수</th><th>통화</th><th>상태</th><th></th></tr></thead><tbody>
  ${list.map((p) => html`<tr><td class="mono">${p.id}</td><td>${p.nameKo}</td><td class="mono">${p.casNo}</td><td>${store.categoryPath(p.categoryCode)}</td><td>${bandLabel(p.maxBand)}</td><td>${p.negotiable ? '별도 협의' : p.currency}</td>
    <td>${p.status === 'ON_SALE' ? '판매중' : html`<span class="badge st-canceled">판매중지</span>`}</td><td><a href="#/admin/products/${p.id}">상세 · 수정</a></td></tr>`)}
  </tbody></table>`);
  page.querySelector('#f').onsubmit = (e) => {
    e.preventDefault();
    location.hash = `#/admin/products${qs(formData(e.target))}`;
  };
}

export function productEdit({ page, user, params }) {
  if (guard(page, user)) return;
  const p = store.product(params.id);
  if (!p) return render(page, html`<h1>상품을 찾을 수 없습니다</h1>`);
  const op = canManageOrders(user);
  const cur = CURRENCIES[p.currency];
  const toInput = (minor) => (cur.digits ? (minor / cur.minor).toFixed(cur.digits) : String(minor));
  const t = store.today();
  const current = (band) => p.prices.find((r) => r.band === band && (!r.validTo || r.validTo >= t) && (!r.validFrom || r.validFrom <= t));
  render(page, html`
  <a href="#/admin/products" class="back">← 상품 목록</a>
  <h1>${p.nameKo} <span class="mono sub">${p.casNo}</span></h1>
  ${readOnlyNote(user)}
  <div class="grid2">
    <section class="card"><h2>기본 정보</h2>
      <table class="kv"><tr><th>카테고리</th><td>${store.categoryPath(p.categoryCode)}</td></tr><tr><th>EC / KE</th><td>${p.ecNo} / ${p.keNo}</td></tr><tr><th>최대 등록톤수</th><td>${bandLabel(p.maxBand)}</td></tr>
      <tr><th>협의체 · 대표등록자</th><td>${p.consortium || '-'} · ${p.leadRegistrant}</td></tr><tr><th>등록형태</th><td>${p.regType} · ${p.simplified ? '간소화' : '일반'} · CSR ${p.csrIncluded ? '포함' : '미포함'}</td></tr></table>
      ${op ? html`<div class="actions"><button class="btn ${p.status === 'ON_SALE' ? 'danger ghost' : ''}" id="toggle">${p.status === 'ON_SALE' ? '판매 중지' : '판매 재개'}</button></div>` : ''}
      <p class="muted">개별 수정도 가능하지만 원본은 화학규제본부 원장(엑셀)입니다. 큰 변경은 엑셀 일괄 등록을 쓰세요 (가이드 3.3).</p>
    </section>
    <section class="card"><h2>가격 (${p.currency}) <small>변경 시 오늘부터 적용 · 이전 가격은 어제로 종료 · 기존 구매 건 금액은 불변</small></h2>
      ${p.negotiable ? html`<p>별도 협의 상품입니다.</p>` : html`
      <form id="price" class="form">
        <table class="tbl"><thead><tr><th>대역</th><th>자료비용</th><th>적용 시작</th></tr></thead><tbody>
        ${allowedBands(p.maxBand).map((b) => html`<tr><td>${b.label}</td><td><input name="${b.code}" value="${current(b.code) ? toInput(current(b.code).dataCost) : ''}" ${op ? '' : 'disabled'}></td><td>${current(b.code)?.validFrom || '-'}</td></tr>`)}
        <tr><td>행정비용</td><td><input name="adminFee" value="${toInput(p.adminFee)}" ${op ? '' : 'disabled'}></td><td></td></tr>
        </tbody></table>
        ${op ? html`<button class="btn primary">가격 저장</button>` : ''}
      </form>
      <details><summary>가격 이력 ${p.prices.length}건</summary><table class="tbl small"><tbody>${p.prices.map((r) => html`<tr><td>${bandLabel(r.band)}</td><td class="r">${formatMoney(r.dataCost, p.currency)}</td><td>${r.validFrom || '-'} ~ ${r.validTo || ''}</td></tr>`)}</tbody></table></details>`}
    </section>
  </div>`);
  page.querySelector('#toggle')?.addEventListener('click', () => {
    store.updateProduct(p.id, { status: p.status === 'ON_SALE' ? 'STOPPED' : 'ON_SALE' });
    toast('판매 상태를 바꿨습니다 (감사 로그 기록)');
    location.hash = `#/admin/products/${p.id}?t=${Date.now()}`;
  });
  page.querySelector('#price')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const d = formData(e.target);
    try {
      const fee = toMinor(d.adminFee, p.currency);
      let changed = 0;
      for (const b of allowedBands(p.maxBand)) {
        const v = toMinor(d[b.code], p.currency);
        if (current(b.code)?.dataCost !== v || fee !== p.adminFee) {
          store.setPrice(p.id, b.code, v, fee);
          changed++;
        }
      }
      toast(changed ? `${changed}개 대역 가격을 저장했습니다` : '바뀐 가격이 없습니다');
      location.hash = `#/admin/products/${p.id}?t=${Date.now()}`;
    } catch (err) {
      toast(err.message, 'err');
    }
  });
}

export function importPage({ page, user }) {
  if (guard(page, user)) return;
  const op = canManageOrders(user);
  render(page, html`
  <h1>엑셀 일괄 등록</h1>
  ${readOnlyNote(user)}
  <ol class="process compact">
    <li><b>1</b><div><h3>양식 다운로드</h3><p>컬럼: ${COLUMNS.map((c) => c.header).join(', ')}</p><button class="btn ghost" id="tpl">양식(.xlsx) 다운로드</button> <button class="btn ghost" id="sample">검증 체험용 샘플 다운로드</button></div></li>
    <li><b>2</b><div><h3>업로드 · 검증</h3><p>행마다 형식(CAS 체크디지트) · 필수값 · 코드값을 검사해 <b>정상 / 중복 / 오류</b>로 나눕니다. 중복 기준: CAS No. + 카테고리 코드 <span class="qtag">Q3</span></p>
      <label class="file">엑셀 파일 선택<input type="file" id="file" accept=".xlsx,.xls,.csv" ${op ? '' : 'disabled'}></label></div></li>
    <li><b>3</b><div><h3>확인 후 등록</h3><p>정상 · 중복 건만 반영합니다. 중복은 기존 상품을 갱신하고 이전 가격은 어제 날짜로 종료합니다.</p></div></li>
  </ol>
  <div id="result"></div>`);
  const cats = store.db().categories.map((c) => c.code);
  page.querySelector('#tpl').onclick = () => downloadXlsx('LOA_상품원장_양식.xlsx', '원장', [Object.fromEntries(COLUMNS.map((c) => [c.header, '']))]);
  page.querySelector('#sample').onclick = () => {
    const row = (o) => Object.fromEntries(COLUMNS.map((c) => [c.header, o[c.key] ?? '']));
    const base = { categoryCode: 'C-ORG-AR', regType: '공동등록', simplified: 'N', csrIncluded: 'Y', leadRegistrant: '가상 A화학', currency: 'KRW', adminFee: '330000' };
    downloadXlsx('LOA_원장_검증샘플.xlsx', '원장', [
      row({ ...base, nameKo: '에틸벤젠', nameEn: 'Ethylbenzene', casNo: '100-41-4', ecNo: '202-849-4', maxBand: 'TON_10_100', cost_TON_1_10: '1100000', cost_TON_10_100: '4100000' }),
      row({ ...base, nameKo: '톨루엔', nameEn: 'Toluene', casNo: '108-88-3', ecNo: '203-625-9', maxBand: 'TON_1000_PLUS', cost_TON_1_10: '1250000', cost_TON_10_100: '4600000', cost_TON_100_1000: '9900000', cost_TON_1000_PLUS: '18800000' }),
      row({ ...base, nameKo: '오타 물질', nameEn: 'Typo', casNo: '108-88-4', maxBand: 'TON_1_10', cost_TON_1_10: '900000' }),
      row({ ...base, categoryCode: 'C-NONE', nameKo: '없는 카테고리', nameEn: 'Bad category', casNo: '64-17-5', maxBand: 'TON_1_10', cost_TON_1_10: '800000' }),
      row({ ...base, nameKo: '대역 초과 가격', nameEn: 'Over band', casNo: '7732-18-5', maxBand: 'TON_1_10', cost_TON_1_10: '500000', cost_TON_10_100: '900000' }),
    ]);
  };
  page.querySelector('#file').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const wb = window.XLSX.read(await file.arrayBuffer(), { type: 'array' });
    const objs = window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: false });
    const results = validateRows(rowsFromSheet(objs), store.productContext());
    const sum = summarize(results);
    const box = page.querySelector('#result');
    render(box, html`
      <h2>검증 결과 — ${file.name}</h2>
      <div class="stat-row small"><div class="stat"><span>전체</span><b>${sum.total}</b></div><div class="stat ok"><span>정상(신규)</span><b>${sum.ok}</b></div><div class="stat"><span>중복(갱신)</span><b>${sum.dup}</b></div><div class="stat bad"><span>오류</span><b>${sum.error}</b></div></div>
      <table class="tbl"><thead><tr><th>행</th><th>판정</th><th>물질명</th><th>CAS No.</th><th>카테고리</th><th>내용</th></tr></thead><tbody>
      ${results.map((r) => html`<tr class="${r.status.toLowerCase()}"><td>${r.rowNo}</td><td><span class="badge ${r.status === 'OK' ? 'st-issued' : r.status === 'DUP' ? 'st-invoiced' : 'st-canceled'}">${{ OK: '정상', DUP: '중복 → 갱신', ERROR: '오류' }[r.status]}</span></td>
        <td>${r.data.nameKo}</td><td class="mono">${r.data.casNo}</td><td>${r.data.categoryCode}</td><td>${r.errors.join(' / ') || (r.targetId ? `기존 ${r.targetId} 갱신` : '신규 등록')}</td></tr>`)}
      </tbody></table>
      <div class="actions"><button class="btn primary" id="apply" ${sum.applicable ? '' : 'disabled'}>정상 · 중복 ${sum.applicable}건 등록</button>
      ${sum.error ? html`<button class="btn ghost" id="errx">오류 목록 엑셀</button>` : ''}<span class="muted">카테고리 코드: ${cats.join(', ')}</span></div>`);
    box.querySelector('#apply')?.addEventListener('click', () => {
      const out = store.importProducts(results);
      toast(`${sum.total}건 중 ${out.created + out.updated}건 등록 (신규 ${out.created} · 갱신 ${out.updated})`);
      location.hash = '#/admin/products';
    });
    box.querySelector('#errx')?.addEventListener('click', () => downloadXlsx('LOA_등록오류.xlsx', '오류', results.filter((r) => r.status === 'ERROR').map((r) => ({ 행: r.rowNo, CAS: r.data.casNo, 물질명: r.data.nameKo, 오류: r.errors.join(' / ') }))));
  };
}

export function categories({ page, user }) {
  if (guard(page, user)) return;
  const s = store.db();
  const count = (code) => s.products.filter((p) => p.categoryCode === code || store.topCategoryOf(p.categoryCode) === code).length;
  render(page, html`
  <h1>카테고리 관리</h1>
  <p class="meta">대 · 중 · 소 3단계까지 (협의체 · 물질군). 시제품은 2단계까지 표시합니다.</p>
  <table class="tbl"><thead><tr><th>코드</th><th>이름</th><th>상위</th><th>연결 상품 수</th></tr></thead><tbody>
  ${s.categories.map((c) => html`<tr><td class="mono">${c.code}</td><td>${c.parent ? '└ ' : ''}${c.name}</td><td>${c.parent ? store.categoryName(c.parent) : '-'}</td><td>${count(c.code)}</td></tr>`)}
  </tbody></table>
  ${canManageOrders(user) ? html`<form id="f" class="filters"><input name="code" placeholder="코드 (예: C-ORG-HC)"><input name="name" placeholder="이름"><select name="parent"><option value="">(최상위)</option>${s.categories.filter((c) => !c.parent).map((c) => html`<option value="${c.code}">${c.name}</option>`)}</select><button class="btn">추가</button></form>` : ''}`);
  page.querySelector('#f')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const d = formData(e.target);
    try {
      store.addCategory(d.code.trim(), d.name, d.parent);
      toast('추가했습니다');
      location.hash = `#/admin/categories?t=${Date.now()}`;
    } catch (err) {
      toast(err.message, 'err');
    }
  });
}

export function quotes({ page, user }) {
  if (guard(page, user)) return;
  const s = store.db();
  const list = [...s.quotes].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  render(page, html`
  <h1>견적 발급 이력</h1>
  <p class="meta">견적 후 구매하지 않은 업체는 영업 후속 대상입니다 (가이드 4.6.1).</p>
  <table class="tbl"><thead><tr><th>견적번호</th><th>업체 · 담당자</th><th>물질</th><th>톤수</th><th class="r">합계</th><th>발행</th><th>유효기간</th><th>구매 전환</th><th></th></tr></thead><tbody>
  ${list.map((q) => html`<tr><td class="mono">${q.quoteNo}</td><td>${q.buyer.companyName} · ${q.buyer.name}</td><td>${q.priceSnapshot.nameKo}</td><td>${q.priceSnapshot.bandLabel}</td><td class="r">${money(q.priceSnapshot.total, q.priceSnapshot.currency)}</td><td>${q.createdAt.slice(0, 10)}</td><td>${q.validUntil}</td>
    <td>${q.convertedOrderId ? html`<a href="#/admin/orders/${q.convertedOrderId}">전환됨</a>` : html`<span class="badge st-requested">후속 대상</span>`}</td><td><a href="#/doc/quote/${q.id}">출력</a></td></tr>`)}
  </tbody></table>`);
}

export function members({ page, user }) {
  if (guard(page, user)) return;
  const s = store.db();
  store.logView('member-list', '-');
  render(page, html`
  <h1>회원 관리</h1>
  <p class="meta">관리자의 회원 정보 열람은 감사 로그에 남습니다 (개인정보 접속기록, 가이드 7장).</p>
  <table class="tbl"><thead><tr><th>아이디</th><th>이름</th><th>업체</th><th>사업자번호</th><th>이메일</th><th>가입일</th><th>최근 로그인</th><th>상태</th><th></th></tr></thead><tbody>
  ${s.members.map((m) => {
    const c = s.companies.find((x) => x.id === m.companyId);
    return html`<tr><td>${m.loginId}</td><td>${m.name}</td><td>${c?.name}</td><td class="mono">${formatBizNo(c?.bizNo)}</td><td>${m.email}</td><td>${m.createdAt.slice(0, 10)}</td><td>${fmtDateTime(m.lastLoginAt)}</td><td>${m.status === 'ACTIVE' ? '정상' : '비활성'}</td>
    <td>${canManageOrders(user) ? html`<button class="btn sm ghost" data-id="${m.id}" data-st="${m.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'}">${m.status === 'ACTIVE' ? '비활성화' : '활성화'}</button>` : ''}</td></tr>`;
  })}
  </tbody></table>`);
  page.querySelectorAll('button[data-id]').forEach((b) => (b.onclick = () => {
    store.setMemberStatus(b.dataset.id, b.dataset.st);
    toast('변경했습니다');
    location.hash = `#/admin/members?t=${Date.now()}`;
  }));
}

export function inquiries({ page, user }) {
  if (guard(page, user)) return;
  const list = [...store.db().inquiries].reverse();
  const op = canManageOrders(user);
  render(page, html`
  <h1>문의 관리</h1>
  ${list.length ? list.map((i) => html`<section class="card inq">
    <div class="card-h"><h2>${INQUIRY_TYPES[i.type]} ${i.casNo ? html`<span class="mono">${i.casNo}</span>` : ''}</h2><span class="badge ${i.status === 'OPEN' ? 'st-requested' : 'st-issued'}">${i.status === 'OPEN' ? '미답변' : '답변 완료'}</span></div>
    <p class="meta">${i.companyName} · ${i.name} · ${i.email} · ${fmtDateTime(i.createdAt)}</p><p>${i.content}</p>
    ${i.answer ? html`<div class="answer"><b>답변</b> (${i.answeredBy}) ${i.answer}</div>` : op ? html`<div class="inline"><textarea data-id="${i.id}" rows="2" placeholder="답변 (메일로 발송)"></textarea><button class="btn" data-ans="${i.id}">답변</button></div>` : ''}
  </section>`) : empty('문의가 없습니다. 사용자 사이트 > 문의에서 등록해 보세요.')}`);
  page.querySelectorAll('button[data-ans]').forEach((b) => (b.onclick = () => {
    try {
      store.answerInquiry(b.dataset.ans, page.querySelector(`textarea[data-id="${b.dataset.ans}"]`).value);
      toast('답변을 보냈습니다');
      location.hash = `#/admin/inquiries?t=${Date.now()}`;
    } catch (e) {
      toast(e.message, 'err');
    }
  }));
}

export function noticesAdmin({ page, user, query }) {
  if (guard(page, user)) return;
  const s = store.db();
  const edit = query.edit ? s.notices.find((n) => n.id === query.edit) : null;
  const op = canManageOrders(user);
  render(page, html`
  <h1>공지 · FAQ 관리</h1>
  <table class="tbl"><thead><tr><th>제목</th><th>필독</th><th>작성일</th><th>조회</th><th></th></tr></thead><tbody>
  ${s.notices.map((n) => html`<tr><td>${n.title}</td><td>${n.pinned ? '예' : ''}</td><td>${n.createdAt.slice(0, 10)}</td><td>${n.views}</td><td>${op ? html`<a href="#/admin/notices?edit=${n.id}">수정</a> · <a href="#" data-del="${n.id}">삭제</a>` : ''}</td></tr>`)}
  </tbody></table>
  ${op ? html`<h2>${edit ? '공지 수정' : '새 공지'}</h2>
  <form id="f" class="form card"><input type="hidden" name="id" value="${edit?.id || ''}">
    <label>제목<input name="title" value="${edit?.title || ''}"></label>
    <label>본문 <small class="muted">텍스트만 (운영: HTML 화이트리스트 에디터, 가이드 7장)</small><textarea name="body" rows="5">${edit?.body || ''}</textarea></label>
    <label class="chk"><input type="checkbox" name="pinned" ${edit?.pinned ? 'checked' : ''}> 필독 고정</label>
    <button class="btn primary">저장</button></form>` : ''}
  <h2>FAQ</h2><div class="faq">${s.faqs.map((f) => html`<details><summary>${f.q}</summary><p>${f.a}</p></details>`)}</div>`);
  page.querySelector('#f')?.addEventListener('submit', (e) => {
    e.preventDefault();
    try {
      store.saveNotice({ ...formData(e.target), pinned: e.target.pinned.checked });
      toast('저장했습니다');
      location.hash = `#/admin/notices?t=${Date.now()}`;
    } catch (err) {
      toast(err.message, 'err');
    }
  });
  page.querySelectorAll('[data-del]').forEach((a) => (a.onclick = (e) => {
    e.preventDefault();
    if (!confirm('삭제할까요?')) return;
    store.deleteNotice(a.dataset.del);
    location.hash = `#/admin/notices?t=${Date.now()}`;
  }));
}

export function mails({ page, user }) {
  if (guard(page, user)) return;
  render(page, html`<h1>발송 메일함 <small>(시뮬레이션)</small></h1><p class="meta">운영에서는 SMTP로 발송합니다 (가이드 5.1.1 SPF · DKIM). 미발송 문의 처리: <code>.claude/skills/incident-mail-not-sent</code></p>${mailList(store.mailsFor())}`);
}

export function audit({ page, user }) {
  if (guard(page, user)) return;
  const list = store.auditLog();
  render(page, html`
  <h1>감사 로그 <small>append-only · 수정 · 삭제 기능 없음</small></h1>
  <p class="meta">관리자의 상품 가격 변경, 구매 건 상태 변경, 회원 정보 · 계약서 열람, 엑셀 내보내기를 기록합니다 (가이드 3.6 · 7장).</p>
  <div class="actions"><button class="btn ghost" id="x">엑셀 내보내기</button></div>
  <table class="tbl small"><thead><tr><th>시각</th><th>관리자</th><th>행위</th><th>대상</th><th>내용</th><th>IP</th></tr></thead><tbody>
  ${list.map((a) => html`<tr><td class="mono">${fmtDateTime(a.at)}</td><td>${a.actorName}</td><td><code>${a.action}</code></td><td>${a.targetType}:${a.targetId}</td><td class="wrap">${a.detail}</td><td>${a.ip}</td></tr>`)}
  </tbody></table>`);
  page.querySelector('#x').onclick = () => downloadXlsx(`LOA_감사로그_${store.today()}.xlsx`, '감사로그', list);
}
