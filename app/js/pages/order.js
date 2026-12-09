// 구매 신청 · 마이페이지 · 문서 출력 — 가이드 4.6, 4.3, 3.4
import * as store from '../store.js';
import { html, render, toast, money, statusBadge, stepper, fmtDateTime, empty } from '../ui.js';
import { allowedBands, bandLabel } from '../core/bands.js';
import { calcAmount } from '../core/pricing.js';
import { nextActions, stateLabel } from '../core/orderState.js';
import { actorOf } from '../core/access.js';
import { contractFields, SELLER } from '../core/contract.js';
import { formatBizNo } from '../core/validate.js';
import { addDays, PAYMENT_DUE_DAYS } from '../core/numbering.js';

function needMember(page, user, next) {
  if (user?.kind === 'member') return false;
  render(page, html`<div class="alert">구매 회원 로그인이 필요합니다. <a href="#/login?next=${encodeURIComponent(next)}">로그인</a> · 또는 상단 "계정 전환"에서 구매자를 고르세요.</div>`);
  return true;
}

export function orderNew({ page, params, query, user }) {
  if (needMember(page, user, `/order/new/${params.productId}?band=${query.band || ''}`)) return;
  const p = store.product(params.productId);
  if (!p) return render(page, html`<h1>물질을 찾을 수 없습니다</h1>`);
  const bands = allowedBands(p.maxBand);
  const band = query.band && bands.some((b) => b.code === query.band) ? query.band : bands[0].code;
  let a;
  try {
    a = calcAmount(p, band, store.today());
  } catch (e) {
    return render(page, html`<div class="alert err">${e.message}</div><a href="#/products/${p.id}">← 상세로</a>`);
  }
  render(page, html`
  <a href="#/products/${p.id}" class="back">← ${p.nameKo} 상세</a>
  <h1>구매 신청</h1>
  <div class="grid2 wide-left">
    <form id="f" class="form card">
      <h2>신청 내용</h2>
      <table class="kv"><tr><th>물질</th><td>${p.nameKo} <span class="mono">${p.casNo}</span></td></tr><tr><th>협의체</th><td>${p.consortium || '-'}</td></tr></table>
      <label>톤수 대역<select name="band">${bands.map((b) => html`<option value="${b.code}" ${b.code === band ? 'selected' : ''}>${b.label}</option>`)}</select></label>
      <label class="chk"><input type="checkbox" name="orYn" id="or"> 국외제조자 선임 대리인(OR)으로 구매합니다</label>
      <label id="fm" hidden>해외 제조사명<input name="foreignManufacturer" placeholder="예: Virtual Chemicals GmbH"></label>
      <h2>계약 당사자</h2>
      <table class="kv">
        <tr><th>업체명</th><td>${user.company?.name}</td><th>사업자등록번호</th><td class="mono">${formatBizNo(user.company?.bizNo)}</td></tr>
        <tr><th>담당자</th><td>${user.name} (${user.dept} ${user.position})</td><th>이메일</th><td>${user.email}</td></tr>
      </table>
      <p class="muted">컨설팅사가 고객사를 대신해 구매하는 경우의 표기는 논의 중입니다 <span class="qtag">Q12</span></p>
      <label class="chk"><input type="checkbox" name="agree"> 참조권 구매 약관 및 계약 조건에 동의합니다 (필수)</label>
      <button class="btn primary block">구매 신청하고 계약서 만들기</button>
    </form>
    <aside class="card summary">
      <h2>금액 확인</h2>
      <table class="kv sum">
        <tr><th>자료비용</th><td class="r">${money(a.dataCost, a.currency)}</td></tr>
        <tr><th>행정비용</th><td class="r">${money(a.adminFee, a.currency)}</td></tr>
        <tr><th>공급가액</th><td class="r">${money(a.supply, a.currency)}</td></tr>
        <tr><th>부가세 (10%)</th><td class="r">${money(a.vat, a.currency)}</td></tr>
        <tr class="total"><th>합계</th><td class="r">${money(a.total, a.currency)}</td></tr>
      </table>
      <p class="muted">신청 시점의 가격이 구매 건에 고정됩니다(가격 스냅샷). 이후 가격이 바뀌어도 이 금액은 변하지 않습니다.</p>
      <ol class="mini-steps"><li>신청하면 계약서가 자동 생성됩니다</li><li>계약서를 내려받아 날인합니다</li><li>날인본 스캔 파일을 <b>${SELLER.email}</b>로 보냅니다</li></ol>
    </aside>
  </div>`);
  const f = page.querySelector('#f');
  f.band.onchange = () => (location.hash = `#/order/new/${p.id}?band=${f.band.value}`);
  f.orYn.onchange = () => (page.querySelector('#fm').hidden = !f.orYn.checked);
  f.onsubmit = async (e) => {
    e.preventDefault();
    try {
      const o = await store.createOrder({ productId: p.id, band: f.band.value, orYn: f.orYn.checked, foreignManufacturer: f.foreignManufacturer.value, agree: f.agree.checked });
      toast(`구매 신청 ${o.orderNo} 접수 · 안내 메일 발송(시뮬레이션)`);
      location.hash = `#/mypage/orders/${o.id}`;
    } catch (err) {
      toast(err.message, 'err');
    }
  };
}

export function mypage({ page, user, query }) {
  if (needMember(page, user, '/mypage')) return;
  const tab = query.tab || 'orders';
  const orders = store.myOrders();
  const quotes = store.myQuotes();
  const mails = store.mailsFor(user.email);
  const tabs = [['orders', `구매 내역 ${orders.length}`], ['quotes', `견적 이력 ${quotes.length}`], ['mails', `받은 메일 (데모) ${mails.length}`]];
  render(page, html`
  <h1>마이페이지</h1>
  <p class="meta">${user.company?.name} · ${user.name} — 본인이 신청한 건만 보입니다 <span class="qtag">Q2</span> · <a href="#/me">회원 정보</a></p>
  <nav class="tabs links">${tabs.map(([k, l]) => html`<a href="#/mypage?tab=${k}" class="${k === tab ? 'on' : ''}">${l}</a>`)}</nav>
  ${tab === 'orders' ? (orders.length ? html`
    <table class="tbl hover"><thead><tr><th>문서번호</th><th>물질</th><th>톤수 대역</th><th class="r">합계</th><th>진행 상태</th><th>신청일</th></tr></thead><tbody>
    ${orders.map((o) => html`<tr><td><a href="#/mypage/orders/${o.id}" class="mono">${o.orderNo}</a></td><td>${o.priceSnapshot.nameKo}</td><td>${o.priceSnapshot.bandLabel}</td><td class="r">${money(o.priceSnapshot.total, o.priceSnapshot.currency)}</td>
      <td>${statusBadge(o.status)} ${o.status === 'REQUESTED' && !o.signedReceivedAt ? html`<span class="muted">날인본 대기</span>` : ''}</td><td>${o.createdAt.slice(0, 10)}</td></tr>`)}
    </tbody></table>` : empty(html`구매 내역이 없습니다. <a href="#/products">물질 검색</a>`)) : ''}
  ${tab === 'quotes' ? (quotes.length ? html`
    <table class="tbl"><thead><tr><th>견적번호</th><th>물질</th><th>톤수 대역</th><th class="r">합계</th><th>유효기간</th><th>구매 전환</th><th></th></tr></thead><tbody>
    ${quotes.map((q) => html`<tr><td class="mono">${q.quoteNo}</td><td>${q.priceSnapshot.nameKo}</td><td>${q.priceSnapshot.bandLabel}</td><td class="r">${money(q.priceSnapshot.total, q.priceSnapshot.currency)}</td>
      <td>${q.validUntil} ${q.validUntil < store.today() ? html`<span class="badge st-canceled">만료</span>` : ''}</td><td>${q.convertedOrderId ? '전환됨' : '-'}</td>
      <td><a href="#/doc/quote/${q.id}">견적서 출력</a>${!q.convertedOrderId && q.validUntil >= store.today() ? html` · <a href="#/order/new/${q.productId}?band=${q.band}">구매 신청</a>` : ''}</td></tr>`)}
    </tbody></table>` : empty('견적 이력이 없습니다.')) : ''}
  ${tab === 'mails' ? html`<p class="muted">운영에서는 실제 메일로 발송됩니다. 시제품에서는 여기서 내용을 확인합니다.</p>${mailList(mails)}` : ''}`);
}

export function mailList(mails) {
  if (!mails.length) return empty('메일이 없습니다');
  return html`<div class="mails">${mails.map((m) => html`<details><summary><span class="mono">${fmtDateTime(m.at)}</span> <b>${m.subject}</b> <span class="muted">→ ${m.to}</span></summary><pre>${m.body}</pre></details>`)}</div>`;
}

export function orderDetail({ page, params, user }) {
  if (needMember(page, user, `/mypage/orders/${params.id}`)) return;
  const o = store.orderFor(params.id);
  if (!o) {
    // 다른 회원의 건이면 존재 여부도 드러내지 않는다 (IDOR, 가이드 4.4)
    return render(page, html`<div class="alert err"><b>구매 건을 찾을 수 없습니다.</b> 본인이 신청한 건만 볼 수 있습니다.</div><a href="#/mypage">← 마이페이지</a>`);
  }
  const s = o.priceSnapshot;
  const hist = store.historyOf(o.id);
  const canCancel = nextActions(o, actorOf(user)).some((a) => a.to === 'CANCELED');
  const guide = {
    REQUESTED: o.signedReceivedAt ? '날인본을 받았습니다. 담당자가 확인 후 승인합니다.' : html`계약서를 내려받아 날인한 뒤, 스캔본을 <b>${SELLER.email}</b>로 보내 주세요. 메일 제목에 문서번호 <b class="mono">${o.orderNo}</b>를 적어 주세요.`,
    APPROVED: '계약이 승인되었습니다. 경영지원실이 세금계산서를 발행하면 입금 안내를 드립니다.',
    INVOICED: html`세금계산서가 발행되었습니다. 안내 메일의 계좌로 입금해 주세요 (기한: 청구 후 ${PAYMENT_DUE_DAYS}일 <span class="qtag">Q9</span>).`,
    PAID: '입금이 확인되었습니다. LOA 발급서를 준비하고 있습니다.',
    ISSUED: 'LOA 발급이 완료되었습니다. 아래에서 발급서를 내려받으세요.',
    CANCELED: '취소된 구매 건입니다.',
  }[o.status];
  render(page, html`
  <a href="#/mypage" class="back">← 마이페이지</a>
  <h1>구매 상세 <span class="mono sub">${o.orderNo}</span> ${statusBadge(o.status)}</h1>
  ${stepper(o.status)}
  <div class="alert info">${guide}</div>
  <div class="grid2 wide-left">
    <section class="card">
      <h2>계약 내용</h2>
      <table class="kv">
        <tr><th>물질</th><td>${s.nameKo} <span class="mono">${s.casNo}</span></td><th>톤수 대역</th><td>${s.bandLabel}</td></tr>
        <tr><th>공급가액</th><td>${money(s.supply, s.currency)}</td><th>합계 (부가세 포함)</th><td><b>${money(s.total, s.currency)}</b></td></tr>
        <tr><th>OR 여부</th><td>${o.orYn ? `예 — ${o.foreignManufacturer}` : '아니요'}</td><th>신청일</th><td>${fmtDateTime(o.createdAt)}</td></tr>
        <tr><th>계약서 원본 해시</th><td colspan="3" class="mono small">${o.contractHash}</td></tr>
      </table>
      <div class="actions">
        <a class="btn" href="#/doc/contract/${o.id}">계약서 내려받기</a>
        ${o.status === 'ISSUED' && o.loaFile ? html`<a class="btn primary" href="#/doc/loa/${o.id}">LOA 발급서 내려받기</a>` : html`<button class="btn" disabled title="발급 완료 후 열립니다">LOA 발급서</button>`}
        ${canCancel ? html`<button class="btn danger ghost" id="cancel">신청 취소</button>` : ''}
      </div>
      ${o.revisions?.length ? html`<div class="alert warn"><b>보완 요청</b>${o.revisions.map((r) => html`<div>${fmtDateTime(r.at)} — ${r.message}</div>`)}</div>` : ''}
    </section>
    <section class="card">
      <h2>진행 이력</h2>
      <ul class="timeline">${hist.map((h) => html`<li><span class="mono">${fmtDateTime(h.at)}</span><b>${h.from && h.from !== h.to ? `${stateLabel(h.from)} → ${stateLabel(h.to)}` : stateLabel(h.to)}</b><span>${h.reason}</span></li>`)}</ul>
    </section>
  </div>`);
  page.querySelector('#cancel')?.addEventListener('click', () => {
    if (!confirm('구매 신청을 취소할까요?')) return;
    try {
      store.transition(o.id, 'CANCELED', '구매자 신청 취소');
      toast('취소했습니다');
      location.reload();
    } catch (e) {
      toast(e.message, 'err');
    }
  });
}

// ───────── 문서 출력 (인쇄 → PDF 저장). 운영에서는 Word 템플릿 → PDF (가이드 4.6.2)
function docShell(title, docNoText, body, backHref) {
  return html`
  <div class="doc-tools no-print"><a href="${backHref}" class="back">← 돌아가기</a><button class="btn primary" onclick="window.print()">인쇄 / PDF 저장</button><span class="muted">임시 양식 — 필드 · 문구는 화학규제본부 양식으로 교체 예정 <span class="qtag">Q11</span></span></div>
  <article class="doc">
    <header><div class="doc-title">${title}</div><div class="doc-no">문서번호 <span class="mono">${docNoText}</span></div></header>
    ${body}
    <footer><div><b>${SELLER.name}</b> · ${SELLER.address} · ${SELLER.email}</div><div class="stamp">직인<br>(데모)</div></footer>
    <div class="watermark">DEMO</div>
  </article>`;
}

export function quoteDoc({ page, params, user }) {
  const q = store.quoteFor(params.id);
  if (!q) return render(page, html`<div class="alert err">견적서를 찾을 수 없습니다 (본인 견적만 출력 가능)</div>`);
  const s = q.priceSnapshot;
  const b = q.buyer;
  render(page, docShell('견 적 서', q.quoteNo, html`
    <table class="doc-kv">
      <tr><th>수신</th><td>${b.companyName} 귀중<br>${b.name} ${b.dept ? `(${b.dept})` : ''} · ${b.email}</td><th>발행일</th><td>${q.createdAt.slice(0, 10)}</td></tr>
      <tr><th>사업자등록번호</th><td>${formatBizNo(b.bizNo)}</td><th>유효기간</th><td>${q.validUntil} 까지</td></tr>
    </table>
    <p>아래와 같이 화평법 등록자료 참조권(LOA) 비용을 견적합니다.</p>
    <table class="doc-tbl">
      <thead><tr><th>물질명</th><th>CAS No.</th><th>톤수 대역</th><th>항목</th><th class="r">금액 (${s.currency})</th></tr></thead>
      <tbody>
        <tr><td rowspan="2">${s.nameKo}</td><td rowspan="2" class="mono">${s.casNo}</td><td rowspan="2">${s.bandLabel}</td><td>자료비용</td><td class="r">${money(s.dataCost, s.currency)}</td></tr>
        <tr><td>행정비용</td><td class="r">${money(s.adminFee, s.currency)}</td></tr>
        <tr><td colspan="4" class="r">공급가액</td><td class="r">${money(s.supply, s.currency)}</td></tr>
        <tr><td colspan="4" class="r">부가세 (10%)</td><td class="r">${money(s.vat, s.currency)}</td></tr>
        <tr class="total"><td colspan="4" class="r">합계</td><td class="r">${money(s.total, s.currency)}</td></tr>
      </tbody>
    </table>
    <ul class="doc-notes"><li>본 견적은 발행일 기준 가격이며 유효기간 내 구매 신청 시 적용됩니다.</li><li>대금은 세금계산서 발행 후 계좌이체로 받습니다 (온라인 결제 없음).</li><li>협의체 자료 외 별도 구매자료는 포함되지 않습니다.</li></ul>`,
  user?.kind === 'admin' ? '#/admin/quotes' : '#/mypage?tab=quotes'));
}

export function contractDoc({ page, params, user }) {
  const o = store.orderFor(params.id);
  if (!o) return render(page, html`<div class="alert err">계약서를 찾을 수 없습니다 (본인 건만 내려받을 수 있습니다)</div>`);
  const f = contractFields(o);
  if (user?.kind === 'admin') store.logView('contract', o.id);
  render(page, docShell('화평법 등록자료 참조권 구매 계약서', o.orderNo, html`
    <p>${f.판매자}(이하 "판매자")와 ${f.구매업체명}(이하 "구매자")는 아래 물질의 등록자료 참조권(LOA) 구매에 관하여 다음과 같이 계약한다.</p>
    <table class="doc-kv">${Object.entries(f).filter(([k]) => !['문서번호', '판매자'].includes(k)).map(([k, v]) => html`<tr><th>${k}</th><td>${v}</td></tr>`)}</table>
    <ol class="doc-notes">
      <li>판매자는 대금 입금 확인 후 구매자에게 LOA 발급서를 발급한다.</li>
      <li>구매자는 본 계약서에 날인하여 스캔본을 판매자 담당 이메일(${SELLER.email})로 송부한다.</li>
      <li>대금은 판매자가 세금계산서를 발행한 후 안내한 계좌로 지급한다.</li>
      <li>(이하 조항은 화학규제본부 계약서 양식으로 교체)</li>
    </ol>
    <div class="sign"><div>판매자 ${SELLER.name}<br>(인)</div><div>구매자 ${f.구매업체명}<br>대표자 ${f.대표자 || '__________'} (인)</div></div>
    <p class="hash">원본 해시(SHA-256): <span class="mono">${o.contractHash}</span><br>담당자는 이메일로 받은 날인본을 이 문서번호 · 해시의 원본과 대조합니다.</p>`,
  user?.kind === 'admin' ? `#/admin/orders/${o.id}` : `#/mypage/orders/${o.id}`));
}

export function loaDoc({ page, params, user }) {
  const o = store.orderFor(params.id);
  if (!o || o.status !== 'ISSUED') return render(page, html`<div class="alert err">발급서를 찾을 수 없습니다 (본인 건 · 발급 완료 건만)</div>`);
  const s = o.priceSnapshot;
  const p = store.product(o.productId);
  if (user?.kind === 'admin') store.logView('loa', o.id);
  render(page, docShell(html`LETTER OF ACCESS<br><small>등록자료 참조 확인서</small>`, o.orderNo, html`
    <p>아래 구매자가 화학물질의 등록 및 평가 등에 관한 법률에 따른 등록 시 아래 물질의 등록자료를 참조할 수 있음을 확인합니다.</p>
    <table class="doc-kv">
      <tr><th>구매자</th><td>${o.buyer.companyName} (${formatBizNo(o.buyer.bizNo)})</td></tr>
      ${o.orYn ? html`<tr><th>해외 제조사 (OR)</th><td>${o.foreignManufacturer}</td></tr>` : ''}
      <tr><th>물질명 / CAS No.</th><td>${s.nameKo} / <span class="mono">${s.casNo}</span> / ${p?.ecNo || ''}</td></tr>
      <tr><th>참조 허용 톤수</th><td>${s.bandLabel}</td></tr>
      <tr><th>협의체 · 대표등록자</th><td>${p?.consortium || '-'} · ${p?.leadRegistrant || '-'}</td></tr>
      <tr><th>발급일</th><td>${o.updatedAt.slice(0, 10)}</td></tr>
      <tr><th>등록 파일</th><td>${o.loaFile.name}</td></tr>
    </table>
    <p class="muted">이 화면은 데모입니다. 운영에서는 담당자가 등록한 발급서 PDF를 권한 확인 후 내려받습니다(가이드 7장 파일).</p>`,
  user?.kind === 'admin' ? `#/admin/orders/${o.id}` : `#/mypage/orders/${o.id}`));
}

export { bandLabel, addDays };
