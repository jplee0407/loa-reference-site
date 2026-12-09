// 공개 화면 — 가이드 4.1.1 (홈 · 절차 · 검색 · 상세 · 공지 · FAQ), 3.1 공개/회원 2계층
import * as store from '../store.js';
import { html, render, money, pager, empty, qs, toast, formData } from '../ui.js';
import { BANDS, bandLabel, isBandAllowed } from '../core/bands.js';
import { calcAmount } from '../core/pricing.js';
import { canSeePrices } from '../core/access.js';
import { QUOTE_VALID_DAYS } from '../core/numbering.js';

const PAGE_SIZE = 8;

export function home({ page }) {
  const s = store.db();
  const recent = [...s.products].filter((p) => p.status === 'ON_SALE').sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 4);
  const notices = [...s.notices].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt)).slice(0, 3);
  render(page, html`
  <section class="hero">
    <h1>화평법 등록, 참조권(LOA)을<br>전화 없이 확인하고 견적까지</h1>
    <p>CAS No. · 물질명으로 찾고, 톤수를 고르면 견적서가 바로 나옵니다. 계약 이후 진행 단계도 화면에서 확인하세요.</p>
    <form class="search big" id="home-search">
      <input name="q" placeholder="CAS No., EC No., KE No., 물질명 (예: 108-88-3, 톨루엔)" aria-label="물질 검색">
      <button class="btn">검색</button>
    </form>
    <div class="hint">예시: <a href="#/products?q=108-88-3">108-88-3</a> · <a href="#/products?q=아세톤">아세톤</a> · <a href="#/products?q=황산">황산</a></div>
  </section>
  <section class="flow-strip">
    ${['물질 검색', '견적서 즉시 발급', '구매 신청 · 계약서 생성', '날인본 이메일 송부', '승인 · 청구 · 입금', 'LOA 발급서 다운로드'].map(
      (t, i) => html`<div><b>${i + 1}</b>${t}</div>`,
    )}
  </section>
  <div class="grid2">
    <section class="card">
      <div class="card-h"><h2>최근 등록 물질</h2><a href="#/products">전체 보기</a></div>
      <table class="tbl"><thead><tr><th>물질명</th><th>CAS No.</th><th>최대 등록톤수</th></tr></thead><tbody>
      ${recent.map((p) => html`<tr><td><a href="#/products/${p.id}">${p.nameKo}</a></td><td class="mono">${p.casNo}</td><td>${bandLabel(p.maxBand)}</td></tr>`)}
      </tbody></table>
    </section>
    <section class="card">
      <div class="card-h"><h2>공지</h2><a href="#/notices">더보기</a></div>
      <ul class="list">${notices.map((n) => html`<li><a href="#/notices/${n.id}">${n.pinned ? html`<span class="pin">필독</span>` : ''}${n.title}</a><span>${n.createdAt.slice(0, 10)}</span></li>`)}</ul>
      <div class="callout">처음이신가요? <a href="#/process">구매 절차 안내</a>를 먼저 확인하세요.</div>
    </section>
  </div>`);
  page.querySelector('#home-search').onsubmit = (e) => {
    e.preventDefault();
    location.hash = `#/products${qs({ q: formData(e.target).q })}`;
  };
}

export function process({ page }) {
  const steps = [
    ['회원가입', '사업자등록번호로 기업을 확인하고 담당자 이메일을 인증합니다.', '구매자'],
    ['물질 검색 · 견적', 'CAS No.로 물질을 찾고 톤수 대역을 고르면 회사 정보가 채워진 견적서를 바로 내려받습니다.', '구매자'],
    ['구매 신청', '톤수 대역 · OR 여부를 확인하고 신청하면 계약서가 자동으로 만들어집니다.', '구매자 → 시스템'],
    ['날인본 송부', '계약서를 내려받아 날인한 뒤 스캔본을 담당자 이메일로 보냅니다. (사이트 업로드 없음)', '구매자'],
    ['승인', '담당자가 원본(문서번호 · 해시)과 대조해 승인하거나 보완을 요청합니다.', 'TO21 담당자'],
    ['청구', '경영지원실이 세금계산서를 발행하면 입금 계좌 · 기한을 안내합니다.', 'TO21 경영지원실'],
    ['입금 확인', '계좌이체 입금을 확인합니다. 온라인 결제는 하지 않습니다.', 'TO21'],
    ['LOA 발급', '발급서를 등록하면 메일로 알려 드리고 마이페이지에서 내려받습니다.', 'TO21 → 구매자'],
  ];
  render(page, html`
  <h1>구매 절차</h1>
  <p class="lead">참조권은 물질 × 톤수 대역 단위로 구매합니다. 계약 이후 단계도 마이페이지에서 확인할 수 있습니다.</p>
  <ol class="process">${steps.map(([t, d, who], i) => html`<li><b>${i + 1}</b><div><h3>${t} <small>${who}</small></h3><p>${d}</p></div></li>`)}</ol>
  <div class="grid2">
    <section class="card"><h2>필요 서류</h2><ul class="dots"><li>사업자등록번호 (가입 시 조회)</li><li>날인한 참조권 구매 계약서 (이메일 송부)</li><li>OR(국외제조자 선임 대리인)은 해외 제조사명</li></ul></section>
    <section class="card"><h2>별도 구매자료 안내</h2><p>협의체 자료로 부족해 추가로 필요한 시험자료(해외 자료 · 정부 사용승인 자료)는 사이트에서 판매하지 않습니다. 물질 상세의 "별도 구매자료" 항목을 확인하고 <a href="#/inquiry?type=EXTRA">문의</a>해 주세요.</p></section>
  </div>`);
}

export function productList({ page, query }) {
  const s = store.db();
  const q = query.q || '';
  const cat = query.cat || '';
  const band = query.band || '';
  const all = store.searchProducts({ q, cat, band });
  const p = Math.max(1, Number(query.page) || 1);
  const totalPages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
  const items = all.slice((p - 1) * PAGE_SIZE, p * PAGE_SIZE);
  const tops = s.categories.filter((c) => !c.parent);
  render(page, html`
  <h1>물질 검색</h1>
  <form class="filters" id="f">
    <input name="q" value="${q}" placeholder="CAS No. · EC No. · KE No. · 물질명">
    <select name="cat"><option value="">전체 협의체</option>${tops.map((c) => html`<option value="${c.code}" ${c.code === cat ? 'selected' : ''}>${c.name}</option>`)}</select>
    <select name="band"><option value="">최대 등록톤수 전체</option>${BANDS.map((b) => html`<option value="${b.code}" ${b.code === band ? 'selected' : ''}>${b.label}</option>`)}</select>
    <button class="btn">검색</button>
  </form>
  <p class="meta">검색 결과 <b>${all.length}</b>건 · 목록은 누구나 볼 수 있고, 가격과 협의체 등록정보는 로그인 후 상세에서 볼 수 있습니다.</p>
  ${items.length ? html`
  <table class="tbl hover"><thead><tr><th>물질명</th><th>CAS No.</th><th>EC No.</th><th>KE No.</th><th>협의체 · 물질군</th><th>최대 등록톤수</th></tr></thead><tbody>
  ${items.map((x) => html`<tr data-href="#/products/${x.id}"><td><a href="#/products/${x.id}">${x.nameKo}</a><div class="sub">${x.nameEn}</div></td><td class="mono">${x.casNo}</td><td class="mono">${x.ecNo}</td><td class="mono">${x.keNo}</td><td>${store.categoryPath(x.categoryCode)}</td><td>${bandLabel(x.maxBand)}</td></tr>`)}
  </tbody></table>` : empty(html`찾는 물질이 없나요? <a href="#/inquiry?type=UNLISTED&cas=${q}">미등록 물질 문의</a>를 남겨 주세요.`)}
  ${pager(p, totalPages, (i) => `#/products${qs({ q, cat, band, page: i })}`)}`);
  page.querySelector('#f').onsubmit = (e) => {
    e.preventDefault();
    location.hash = `#/products${qs(formData(e.target))}`;
  };
  page.querySelectorAll('tr[data-href]').forEach((tr) => (tr.onclick = (e) => { if (!e.target.closest('a')) location.hash = tr.dataset.href; }));
}

export function productDetail({ page, params, user, query }) {
  const p = store.product(params.id);
  if (!p) return render(page, html`<h1>물질을 찾을 수 없습니다</h1>`);
  const t = store.today();
  const member = user?.kind === 'member';
  const priceVisible = canSeePrices(user);
  const info = html`
  <table class="kv">
    <tr><th>물질명</th><td>${p.nameKo} <span class="sub">${p.nameEn}</span></td><th>CAS No.</th><td class="mono">${p.casNo}</td></tr>
    <tr><th>EC No.</th><td class="mono">${p.ecNo || '-'}</td><th>KE No.</th><td class="mono">${p.keNo || '-'}</td></tr>
    <tr><th>협의체 · 물질군</th><td>${store.categoryPath(p.categoryCode)}</td><th>최대 등록톤수</th><td>${bandLabel(p.maxBand)}</td></tr>
  </table>`;
  if (!priceVisible) {
    render(page, html`<a href="#/products" class="back">← 물질 검색</a><h1>${p.nameKo} <span class="mono sub">${p.casNo}</span></h1>${info}
    <div class="locked"><b>협의체 등록정보 · 톤수별 비용 · 견적서는 회원에게만 제공됩니다.</b><p>협의체 비용은 협의체 내부 합의 사항이라 구매 기업 확인 후 공개합니다. <span class="qtag">논의 Q1</span></p>
    <a class="btn" href="#/login?next=${encodeURIComponent(`/products/${p.id}`)}">로그인</a> <a class="btn ghost" href="#/signup">회원가입</a></div>`);
    return;
  }
  const rows = BANDS.map((b) => {
    const allowed = isBandAllowed(b.code, p.maxBand);
    let a = null;
    let err = '';
    if (allowed && !p.negotiable) {
      try {
        a = calcAmount(p, b.code, t);
      } catch (e) {
        err = e.message;
      }
    }
    return { b, allowed, a, err };
  });
  const sellable = p.status === 'ON_SALE' && !p.negotiable;
  render(page, html`
  <a href="#/products" class="back">← 물질 검색</a>
  <h1>${p.nameKo} <span class="mono sub">${p.casNo}</span> ${p.status !== 'ON_SALE' ? html`<span class="badge st-canceled">판매 중지</span>` : ''}</h1>
  ${info}
  <h2>협의체 등록정보</h2>
  <table class="kv">
    <tr><th>협의체</th><td>${p.consortium || '-'}</td><th>대표등록자</th><td>${p.leadRegistrant}</td></tr>
    <tr><th>등록형태</th><td>${p.regType}</td><th>간소화 / CSR 포함</th><td>${p.simplified ? '간소화' : '일반'} / ${p.csrIncluded ? 'CSR 포함' : 'CSR 미포함'}</td></tr>
  </table>
  <h2>톤수 대역별 비용 <small>통화 ${p.currency} · 행정비용 ${p.negotiable ? '-' : money(p.adminFee, p.currency)} (대역 무관 고정 <span class="qtag">Q6</span>) · 부가세 10% <span class="qtag">Q4</span></small></h2>
  ${p.negotiable ? html`<div class="alert">이 물질은 가격이 <b>별도 협의</b>입니다. 견적서 대신 견적 요청을 남겨 주시면 담당자가 회신합니다. <span class="qtag">Q10</span>
    <div><a class="btn" href="#/inquiry?type=QUOTE&cas=${p.casNo}&product=${p.id}">견적 요청</a></div></div>` : html`
  <form id="buy">
  <table class="tbl price">
    <thead><tr><th></th><th>톤수 대역</th><th class="r">자료비용</th><th class="r">공급가액</th><th class="r">부가세</th><th class="r">합계</th></tr></thead>
    <tbody>${rows.map(({ b, allowed, a, err }) => html`
      <tr class="${allowed ? '' : 'disabled'}">
        <td><input type="radio" name="band" value="${b.code}" ${allowed && a ? '' : 'disabled'} ${query.band === b.code ? 'checked' : ''} aria-label="${b.label}"></td>
        <td>${b.label}</td>
        ${allowed && a ? html`<td class="r">${money(a.dataCost, a.currency)}</td><td class="r">${money(a.supply, a.currency)}</td><td class="r">${money(a.vat, a.currency)}</td><td class="r"><b>${money(a.total, a.currency)}</b></td>`
        : html`<td colspan="4" class="muted">${allowed ? err : '최대 등록톤수 초과 — 판매 불가'}</td>`}
      </tr>`)}
    </tbody>
  </table>
  ${member ? html`
  <div class="actions">
    <button type="button" class="btn" id="btn-quote" ${sellable ? '' : 'disabled'}>견적서 받기</button>
    <button type="button" class="btn primary" id="btn-order" ${sellable ? '' : 'disabled'}>구매 신청</button>
    <span class="muted">견적서는 회사 정보가 채워져 바로 출력되며, 유효기간은 ${QUOTE_VALID_DAYS}일입니다 <span class="qtag">Q5</span></span>
  </div>` : html`<div class="alert">관리자 계정으로 보고 있습니다. 견적 · 구매는 구매자 계정으로 전환해 확인하세요.</div>`}
  </form>`}
  ${p.extraData?.length ? html`<h2>별도 구매자료</h2><table class="tbl"><thead><tr><th>구분</th><th>항목</th><th>자료 소유자</th><th>안내</th></tr></thead><tbody>
    ${p.extraData.map((x) => html`<tr><td>${x.type === 'OVERSEAS' ? '해외 자료' : '정부 사용승인'}</td><td>${x.endpoint}</td><td>${x.owner}</td><td>${x.note} <a href="#/inquiry?type=EXTRA&cas=${p.casNo}&product=${p.id}">문의</a></td></tr>`)}
  </tbody></table>` : ''}`);
  const form = page.querySelector('#buy');
  if (!form || !member) return;
  const pick = () => {
    const b = form.querySelector('input[name=band]:checked')?.value;
    if (!b) toast('톤수 대역을 먼저 고르세요', 'warn');
    return b;
  };
  page.querySelector('#btn-quote').onclick = () => {
    const b = pick();
    if (!b) return;
    try {
      const q = store.createQuote(p.id, b);
      toast(`견적서 ${q.quoteNo} 발급 · 메일 발송(시뮬레이션)`);
      location.hash = `#/doc/quote/${q.id}`;
    } catch (e) {
      toast(e.message, 'err');
    }
  };
  page.querySelector('#btn-order').onclick = () => {
    const b = pick();
    if (b) location.hash = `#/order/new/${p.id}?band=${b}`;
  };
}

export function notices({ page }) {
  const list = [...store.db().notices].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt));
  render(page, html`<h1>공지</h1><table class="tbl hover"><thead><tr><th>제목</th><th>작성일</th><th>조회</th></tr></thead><tbody>
  ${list.map((n) => html`<tr><td><a href="#/notices/${n.id}">${n.pinned ? html`<span class="pin">필독</span>` : ''}${n.title}</a></td><td>${n.createdAt.slice(0, 10)}</td><td>${n.views}</td></tr>`)}
  </tbody></table>`);
}

export function noticeDetail({ page, params }) {
  const n = store.viewNotice(params.id);
  if (!n) return render(page, html`<h1>공지를 찾을 수 없습니다</h1>`);
  render(page, html`<a href="#/notices" class="back">← 공지</a><h1>${n.title}</h1><p class="meta">${n.createdAt.slice(0, 10)} · 조회 ${n.views}</p><div class="article">${n.body.split('\n').map((l) => html`<p>${l}</p>`)}</div>`);
}

export function faq({ page }) {
  render(page, html`<h1>자주 묻는 질문</h1><div class="faq">${store.db().faqs.map((f) => html`<details><summary>${f.q}</summary><p>${f.a}</p></details>`)}</div>
  <p class="meta">원하는 답이 없으면 <a href="#/inquiry">문의</a>를 남겨 주세요.</p>`);
}

// 컨설턴트 논의 포인트 — docs/inception/open-questions.md와 같은 내용
export const QUESTIONS = [
  ['Q1', '가격을 비회원에게도 공개할까?', '회원에게만 공개', '#/products/P1', '로그아웃 상태에서 톨루엔 상세'],
  ['Q2', '같은 회사 다른 담당자의 구매 내역을 공유할까?', '본인 건만', '#/mypage', '마이페이지'],
  ['Q3', '엑셀 일괄 등록 시 "중복"의 기준은?', 'CAS No. + 카테고리 코드가 같으면 중복 → 기존 상품 갱신', '#/admin/import', '관리자 > 엑셀 일괄 등록'],
  ['Q4', '외화(USD · EUR) 상품의 부가세 처리는?', '통화와 관계없이 공급가의 10%', '#/products/P4', '아세톤(USD) 상세'],
  ['Q5', '견적서 유효기간은?', '발행일로부터 30일', '#/mypage?tab=quotes', '견적 이력'],
  ['Q6', '행정비용은 톤수 대역과 무관한 고정액인가?', '상품별 고정액 1건', '#/products/P1', '톨루엔 가격표'],
  ['Q7', '날인본 미수령 표시 기준일은?', '신청 후 30일 (자동 취소 없음)', '#/admin', '관리자 대시보드'],
  ['Q8', '승인 후에도 보완 요청이 가능해야 하나?', '보완 요청은 신청 단계에서만', '#/admin/orders', '관리자 > 구매 건'],
  ['Q9', '입금 기한 · 안내 문구는?', '청구 후 14일', '#/admin/mails', '발송 메일함'],
  ['Q10', '"별도 협의" 상품은 어떻게 보일까?', '견적 요청 버튼 → 문의로 접수', '#/products/P9', 'DMF 상세'],
  ['Q11', '견적서 · 계약서 · 발급서 양식 필드와 문구는?', '가이드 4.6.2 필드로 만든 임시 양식', '#/mypage', '마이페이지 > 문서 출력'],
  ['Q12', '컨설팅사 대행 구매 시 계약 당사자 표기는?', '회원 회사가 계약 당사자 (대행 미지원)', '#/order/new/P2?band=TON_1_10', '구매 신청'],
];

export function discuss({ page }) {
  const notes = store.db().notes || {};
  render(page, html`
  <h1>논의 포인트</h1>
  <p class="lead">시제품은 아래 항목을 <b>가정값</b>으로 만들었습니다. 화면을 직접 확인하고 의견을 메모해 주세요. 메모는 이 브라우저에만 저장되며 엑셀로 내보낼 수 있습니다.</p>
  <div class="callout">
    <b>체험 순서 제안</b> — ① 비회원으로 물질 검색 → ② 상단 "계정 전환"으로 구매자(김민지) → 톨루엔 견적서 받기 · 구매 신청 → ③ 관리자(박운영)로 전환 → 날인본 수령 확인 · 승인 · 발행 목록 · 청구 · 입금 · 발급서 등록 → ④ 다시 구매자로 전환해 진행 단계 · 발급서 확인.
  </div>
  <table class="tbl discuss">
    <thead><tr><th>ID</th><th>질문</th><th>시제품의 가정</th><th>확인할 화면</th><th>의견 메모</th></tr></thead>
    <tbody>${QUESTIONS.map(([id, q, a, href, where]) => html`<tr>
      <td><b>${id}</b></td><td>${q}</td><td>${a}</td><td><a href="${href}">${where}</a></td>
      <td><textarea data-q="${id}" rows="2" placeholder="결정 · 의견">${notes[id]?.text || ''}</textarea></td></tr>`)}
    </tbody>
  </table>
  <div class="actions"><button class="btn" id="save-notes">메모 저장</button><button class="btn ghost" id="export-notes">메모 엑셀로 내보내기</button></div>`);
  page.querySelector('#save-notes').onclick = () => {
    page.querySelectorAll('textarea[data-q]').forEach((t) => store.saveNote(t.dataset.q, t.value));
    toast('메모를 저장했습니다 (이 브라우저)');
  };
  page.querySelector('#export-notes').onclick = async () => {
    page.querySelectorAll('textarea[data-q]').forEach((t) => store.saveNote(t.dataset.q, t.value));
    const { downloadXlsx } = await import('../ui.js');
    const n = store.db().notes;
    downloadXlsx(`LOA_논의메모_${store.today()}.xlsx`, '논의메모', QUESTIONS.map(([id, q, a]) => ({ ID: id, 질문: q, 시제품가정: a, 의견: n[id]?.text || '', 작성: n[id]?.at || '' })));
  };
}

export function terms({ page }) {
  render(page, html`<h1>이용약관 (데모)</h1><div class="article"><p>실제 약관은 경영지원실 검토 후 게시합니다(가이드 5.1.3 Day 0 체크리스트 5번).</p><p>제1조 (목적) 이 약관은 ㈜티오이십일이 운영하는 LOA 참조권 판매 사이트의 이용 조건을 정합니다. …</p></div>`);
}

export function privacy({ page }) {
  render(page, html`<h1>개인정보처리방침 (데모)</h1><div class="article"><p>수집 항목: 아이디, 비밀번호(단방향 해시), 이름, 이메일, 전화, 부서, 직함, 사업자등록번호, 업체명 — 가이드 4.5 최소 수집.</p><p>보유 기간 · 파기 · 위탁 등 실제 내용은 경영지원실 검토 후 게시합니다.</p></div>`);
}
