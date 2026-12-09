// 데이터 저장 · 메일 시뮬레이션 · 감사 로그. localStorage에 접근하는 유일한 모듈 (ADR-001).
// 업무 규칙은 core를 호출만 한다 (ADR-002). 이력 · 감사 로그는 append-only (CLAUDE.md 4장 7).
import { buildSeed, DEMO_ORDERS, DEMO_QUOTES } from './seed.js';
import { priceSnapshot, calcAmount, formatMoney } from './core/pricing.js';
import { applyTransition, canTransition, canRequestRevision, stateLabel } from './core/orderState.js';
import { canViewOrder, canManageOrders, actorOf } from './core/access.js';
import { docNo, ymd, addDays, QUOTE_VALID_DAYS, PAYMENT_DUE_DAYS } from './core/numbering.js';
import { contractFields, canonicalText, sha256Hex, SELLER } from './core/contract.js';
import { isValidBizNo, normalizeBizNo, isValidEmail, passwordProblem, isValidLoginId, LOGIN_LOCK_FAILS } from './core/validate.js';
import { applyImport } from './core/excelImport.js';
import { bandLabel } from './core/bands.js';

const KEY = 'loa-demo-v1';
export const TEMPLATE_VERSION = 'CT-2026.12-v1 (임시 양식)';
let S = null;

const nowIso = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${ymd(d)}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};
export const today = () => ymd(new Date());

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(S));
  } catch (e) {
    console.error('저장 실패', e);
    throw new Error('브라우저 저장소에 저장하지 못했습니다. 시크릿 창이면 일반 창에서 열어 주세요.');
  }
}

export async function init() {
  try {
    const rawData = localStorage.getItem(KEY);
    if (rawData) {
      S = JSON.parse(rawData);
      return;
    }
  } catch (e) {
    console.warn('저장 데이터를 읽지 못해 새로 만듭니다', e);
  }
  await reset();
}

export async function reset() {
  const t = today();
  const pwHashes = { demo: await sha256Hex('demo1234'), admin: await sha256Hex('admin1234'), viewer: await sha256Hex('view1234') };
  S = buildSeed(t, pwHashes);
  // 데모 시나리오도 실제 처리 함수로 만든다 → 이력 · 메일 · 감사 로그가 정상 경로와 같다
  for (const q of DEMO_QUOTES) {
    S.session = { kind: 'member', id: q.member };
    createQuote(q.product, q.band, at(q.daysAgo, 9));
  }
  for (const o of DEMO_ORDERS) {
    S.session = { kind: 'member', id: o.member };
    const order = await createOrder({ productId: o.product, band: o.band, orYn: false, agree: true }, at(o.daysAgo, 10));
    S.session = { kind: 'admin', id: 'A1' };
    const steps = ['APPROVED', 'INVOICED', 'PAID', 'ISSUED'];
    const stop = o.upTo === 'REQUESTED' ? 0 : steps.indexOf(o.upTo) + 1;
    let day = o.daysAgo;
    if (o.signed || stop > 0) markSignedReceived(order.id, at((day -= 1), 11));
    for (const to of steps.slice(0, stop)) {
      day = Math.max(0, day - 2);
      if (to === 'INVOICED') markInvoiceListed([order.id], at(day, 13));
      if (to === 'ISSUED') attachLoa(order.id, `LOA_${order.orderNo}.pdf`, at(day, 14));
      transition(order.id, to, '', at(day, 15));
    }
  }
  S.session = null;
  save();
}

function at(daysAgo, hour) {
  return `${addDays(today(), -daysAgo)}T${String(hour).padStart(2, '0')}:00:00`;
}

function nextSeq(k) {
  S.seq[k] = (S.seq[k] || 0) + 1;
  return S.seq[k];
}

// ───────── 세션 · 사용자
export function currentUser() {
  const s = S?.session;
  if (!s) return null;
  if (s.kind === 'member') {
    const m = S.members.find((x) => x.id === s.id);
    if (!m) return null;
    return { kind: 'member', ...m, company: S.companies.find((c) => c.id === m.companyId) };
  }
  const a = S.admins.find((x) => x.id === s.id);
  return a ? { kind: 'admin', ...a } : null;
}

function requireUser() {
  const u = currentUser();
  if (!u) throw new Error('로그인이 필요합니다');
  return u;
}
function requireOperator() {
  const u = requireUser();
  if (!canManageOrders(u)) throw new Error('운영 권한이 필요합니다 (조회 권한으로는 변경할 수 없습니다)');
  return u;
}
function requireAdmin() {
  const u = requireUser();
  if (u.kind !== 'admin') throw new Error('관리자만 접근할 수 있습니다');
  return u;
}

export async function login(loginId, password, kind) {
  const list = kind === 'admin' ? S.admins : S.members;
  const u = list.find((x) => x.loginId === String(loginId).trim());
  if (!u) throw new Error('아이디 또는 비밀번호가 맞지 않습니다');
  if (u.fails >= LOGIN_LOCK_FAILS) throw new Error(`로그인 ${LOGIN_LOCK_FAILS}회 실패로 잠겼습니다. 비밀번호를 재설정하세요 (데모: 초기화로 해제)`);
  if ((await sha256Hex(password)) !== u.pwHash) {
    u.fails += 1;
    save();
    throw new Error(`아이디 또는 비밀번호가 맞지 않습니다 (${u.fails}/${LOGIN_LOCK_FAILS})`);
  }
  u.fails = 0;
  u.lastLoginAt = nowIso();
  S.session = { kind, id: u.id };
  if (kind === 'admin') audit('ADMIN_LOGIN', 'admin', u.id);
  save();
  return currentUser();
}

export function logout() {
  S.session = null;
  save();
}

// 데모 전용: 비밀번호 없이 역할 전환 (상단 데모 바)
export function demoSwitch(ref) {
  if (!ref) S.session = null;
  else {
    const [kind, id] = ref.split(':');
    S.session = { kind, id };
  }
  save();
}

export function demoAccounts() {
  return [
    ...S.members.map((m) => ({ ref: `member:${m.id}`, label: `구매자 · ${m.name} (${S.companies.find((c) => c.id === m.companyId)?.name})` })),
    ...S.admins.map((a) => ({ ref: `admin:${a.id}`, label: `관리자 · ${a.name} [${a.role === 'OPERATOR' ? '운영' : '조회'}]` })),
  ];
}

// 사업자 상태조회 시뮬레이션 (운영: 공공데이터포털 국세청 API — 가이드 4.5)
export function lookupBizNo(bizNo) {
  if (!isValidBizNo(bizNo)) return { ok: false, message: '사업자등록번호 형식이 올바르지 않습니다 (체크섬 오류)' };
  const n = normalizeBizNo(bizNo);
  const known = S.companies.find((c) => c.bizNo === n);
  if (n.endsWith('9')) return { ok: false, message: '휴업 또는 폐업 사업자로 조회됩니다 (데모 규칙: 끝자리 9)' };
  return { ok: true, status: '계속사업자', company: known || null, message: '계속사업자로 확인되었습니다 (시뮬레이션)' };
}

export function isLoginIdTaken(id) {
  return S.members.some((m) => m.loginId === id) || S.admins.some((a) => a.loginId === id);
}

export function sendVerificationCode(email) {
  if (!isValidEmail(email)) throw new Error('이메일 형식이 올바르지 않습니다');
  const code = String(100000 + Math.floor(Math.random() * 900000));
  sendMail(email, '[LOA] 이메일 인증번호', `인증번호: ${code}\n10분 안에 입력해 주세요.`, null);
  return code; // 데모: 화면에 알려 줌
}

export async function signup(f) {
  const errs = [];
  if (!isValidLoginId(f.loginId)) errs.push('아이디는 영문 소문자로 시작하는 4~20자');
  if (isLoginIdTaken(f.loginId)) errs.push('이미 사용 중인 아이디');
  const pp = passwordProblem(f.password);
  if (pp) errs.push(`비밀번호: ${pp}`);
  if (f.password !== f.password2) errs.push('비밀번호 확인이 다릅니다');
  if (!f.name?.trim()) errs.push('이름 누락');
  if (!isValidEmail(f.email)) errs.push('이메일 형식 오류');
  if (!f.emailVerified) errs.push('이메일 인증 필요');
  if (!isValidBizNo(f.bizNo)) errs.push('사업자등록번호 오류');
  if (!f.companyName?.trim()) errs.push('업체명 누락');
  if (!f.agreeTerms || !f.agreePrivacy) errs.push('약관 · 개인정보 수집 동의 필요');
  if (errs.length) throw new Error(errs.join('\n'));
  const n = normalizeBizNo(f.bizNo);
  let c = S.companies.find((x) => x.bizNo === n);
  if (!c) {
    c = { id: `C${nextSeq('C')}`, bizNo: n, name: f.companyName.trim(), ceoName: f.ceoName?.trim() || '', address: '', verifiedAt: f.bizVerified ? nowIso() : null };
    S.companies.push(c);
  }
  const m = {
    id: `M${nextSeq('M')}`, loginId: f.loginId, pwHash: await sha256Hex(f.password), name: f.name.trim(), email: f.email.trim(),
    phone: f.phone || '', dept: f.dept || '', position: f.position || '', companyId: c.id, status: 'ACTIVE',
    emailVerifiedAt: nowIso(), createdAt: nowIso(), fails: 0,
  };
  S.members.push(m);
  S.session = { kind: 'member', id: m.id };
  sendMail(m.email, '[LOA] 회원가입을 환영합니다', `${m.name}님, 가입이 완료되었습니다.\n물질 상세 화면에서 견적서를 바로 받을 수 있습니다.`, null);
  save();
  return m;
}

export function updateMyInfo(f) {
  const u = requireUser();
  if (u.kind !== 'member') throw new Error('회원만 수정할 수 있습니다');
  const m = S.members.find((x) => x.id === u.id);
  if (f.email && !isValidEmail(f.email)) throw new Error('이메일 형식 오류');
  Object.assign(m, { name: f.name?.trim() || m.name, email: f.email?.trim() || m.email, phone: f.phone ?? m.phone, dept: f.dept ?? m.dept, position: f.position ?? m.position });
  save();
}

// ───────── 상품 · 카테고리 · 공지
export const db = () => S;
export const product = (id) => S.products.find((p) => p.id === id);
export const categoryName = (code) => S.categories.find((c) => c.code === code)?.name || code;
export function categoryPath(code) {
  const c = S.categories.find((x) => x.code === code);
  if (!c) return code;
  return c.parent ? `${categoryName(c.parent)} > ${c.name}` : c.name;
}
export function topCategoryOf(code) {
  const c = S.categories.find((x) => x.code === code);
  return c?.parent || code;
}

export function searchProducts({ q = '', cat = '', band = '', includeStopped = false } = {}) {
  const term = q.trim().toLowerCase();
  return S.products.filter((p) => {
    if (!includeStopped && p.status !== 'ON_SALE') return false;
    if (cat && p.categoryCode !== cat && topCategoryOf(p.categoryCode) !== cat) return false;
    if (band && p.maxBand !== band) return false;
    if (!term) return true;
    return [p.nameKo, p.nameEn, p.casNo, p.ecNo, p.keNo].some((v) => String(v || '').toLowerCase().includes(term));
  });
}

export function viewNotice(id) {
  const n = S.notices.find((x) => x.id === id);
  if (n) {
    n.views += 1;
    save();
  }
  return n;
}

// ───────── 견적 (US-05)
export function createQuote(productId, band, atIso = nowIso()) {
  const u = requireUser();
  if (u.kind !== 'member') throw new Error('회원만 견적서를 발급받을 수 있습니다');
  const p = product(productId);
  const snap = priceSnapshot(p, band, atIso.slice(0, 10), TEMPLATE_VERSION);
  const date = atIso.slice(0, 10);
  const q = {
    id: `Q${nextSeq('Q')}`, quoteNo: docNo('Q', date, S.quotes.filter((x) => x.createdAt.startsWith(date)).length + 1),
    memberId: u.id, companyId: u.companyId, productId, band, priceSnapshot: snap,
    validUntil: addDays(date, QUOTE_VALID_DAYS), createdAt: atIso, convertedOrderId: null,
    buyer: buyerSnapshot(u),
  };
  S.quotes.push(q);
  sendMail(u.email, `[LOA] 견적서 발급 — ${p.nameKo} ${bandLabel(band)}`, `견적번호 ${q.quoteNo}\n합계 ${formatMoney(snap.total, snap.currency)} (부가세 포함)\n유효기간 ${q.validUntil}\n마이페이지 > 견적 이력에서 다시 출력할 수 있습니다.`, null, atIso);
  save();
  return q;
}

export function quoteFor(id) {
  const q = S.quotes.find((x) => x.id === id);
  const u = currentUser();
  if (!q || !u) return null;
  if (u.kind === 'admin' || q.memberId === u.id) return q;
  return null;
}

export function myQuotes() {
  const u = requireUser();
  return S.quotes.filter((q) => q.memberId === u.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function buyerSnapshot(u) {
  return { companyName: u.company?.name, bizNo: u.company?.bizNo, ceoName: u.company?.ceoName, name: u.name, email: u.email, phone: u.phone, dept: u.dept };
}

// ───────── 구매 (US-07 ~ US-10)
export async function createOrder({ productId, band, orYn, foreignManufacturer, agree, quoteId }, atIso = nowIso()) {
  const u = requireUser();
  if (u.kind !== 'member') throw new Error('회원만 구매 신청할 수 있습니다');
  if (!agree) throw new Error('구매 약관에 동의해야 합니다');
  if (orYn && !String(foreignManufacturer || '').trim()) throw new Error('OR(국외제조자 선임 대리인)이면 해외 제조사명을 입력해야 합니다');
  const p = product(productId);
  const snap = priceSnapshot(p, band, atIso.slice(0, 10), TEMPLATE_VERSION);
  const date = atIso.slice(0, 10);
  const order = {
    id: `L${nextSeq('L')}`, orderNo: docNo('L', date, S.orders.filter((x) => x.createdAt.startsWith(date)).length + 1),
    memberId: u.id, companyId: u.companyId, buyer: buyerSnapshot(u), productId, band, orYn: !!orYn,
    foreignManufacturer: orYn ? String(foreignManufacturer).trim() : '', priceSnapshot: snap, status: 'REQUESTED',
    createdAt: atIso, updatedAt: atIso, signedReceivedAt: null, invoiceListedAt: null, loaFile: null, revisions: [], source: 'WEB',
  };
  order.contractHash = await sha256Hex(canonicalText(contractFields(order)));
  S.orders.push(order);
  S.history.push({ orderId: order.id, from: null, to: 'REQUESTED', actorType: 'BUYER', actorId: u.id, reason: '구매 신청 · 계약서 생성', at: atIso });
  if (quoteId) {
    const q = S.quotes.find((x) => x.id === quoteId && x.memberId === u.id);
    if (q) q.convertedOrderId = order.id;
  } else {
    const q = [...S.quotes].reverse().find((x) => x.memberId === u.id && x.productId === productId && x.band === band && !x.convertedOrderId);
    if (q) q.convertedOrderId = order.id;
  }
  sendMail(u.email, `[LOA] 구매 신청 접수 — ${order.orderNo}`,
    `${p.nameKo} ${bandLabel(band)} 구매 신청이 접수되었습니다.\n\n1) 마이페이지에서 계약서를 내려받아 날인해 주세요.\n2) 날인본 스캔 파일을 ${SELLER.email} 로 보내 주세요 (사이트 업로드 없음).\n3) 담당자가 날인본을 확인하면 승인 안내를 드립니다.\n\n계약서 문서번호: ${order.orderNo}\n원본 해시(SHA-256): ${order.contractHash.slice(0, 16)}…`, order.id, atIso);
  save();
  return order;
}

export function orderFor(id) {
  const o = S.orders.find((x) => x.id === id);
  return o && canViewOrder(currentUser(), o) ? o : null; // IDOR 방지 (가이드 4.4)
}

export function orderExists(id) {
  return S.orders.some((x) => x.id === id);
}

export function myOrders() {
  const u = requireUser();
  return S.orders.filter((o) => canViewOrder(u, o)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function historyOf(orderId) {
  return S.history.filter((h) => h.orderId === orderId);
}

const STATUS_MAIL = {
  APPROVED: (o) => [`[LOA] 계약 승인 — ${o.orderNo}`, '날인본이 확인되어 계약이 승인되었습니다.\n경영지원실에서 세금계산서를 발행하면 청구 안내를 드립니다.'],
  INVOICED: (o) => [`[LOA] 세금계산서 발행 · 입금 안내 — ${o.orderNo}`, `세금계산서가 발행되었습니다.\n금액: ${formatMoney(o.priceSnapshot.total, o.priceSnapshot.currency)}\n입금 계좌: 데모은행 000-000000-00 ㈜티오이십일\n입금 기한: ${addDays(today(), PAYMENT_DUE_DAYS)}`],
  PAID: (o) => [`[LOA] 입금 확인 — ${o.orderNo}`, '입금이 확인되었습니다. LOA 발급서를 준비하고 있습니다.'],
  ISSUED: (o) => [`[LOA] LOA 발급 완료 — ${o.orderNo}`, '참조권(LOA) 발급서가 등록되었습니다.\n마이페이지 > 구매 상세에서 내려받으세요.'],
  CANCELED: (o, reason) => [`[LOA] 구매 건 취소 — ${o.orderNo}`, `구매 건이 취소되었습니다.${reason ? `\n사유: ${reason}` : ''}`],
};

export function transition(orderId, to, reason = '', atIso = nowIso()) {
  const u = requireUser();
  const idx = S.orders.findIndex((o) => o.id === orderId);
  if (idx < 0 || !canViewOrder(u, S.orders[idx])) throw new Error('구매 건을 찾을 수 없습니다');
  const { order, history } = applyTransition(S.orders[idx], to, actorOf(u), atIso, reason);
  S.orders[idx] = order;
  S.history.push({ orderId, ...history });
  if (u.kind === 'admin') audit(`ORDER_${to}`, 'order', orderId, reason);
  const tpl = STATUS_MAIL[to];
  if (tpl && order.buyer?.email) {
    const [subject, body] = tpl(order, history.reason);
    sendMail(order.buyer.email, subject, body, orderId, atIso);
  }
  save();
  return order;
}

export function check(orderId, to, reason) {
  const o = S.orders.find((x) => x.id === orderId);
  return canTransition(o, to, actorOf(currentUser()), reason);
}

export function markSignedReceived(orderId, atIso = nowIso()) {
  const u = requireOperator();
  const o = S.orders.find((x) => x.id === orderId);
  if (o.status !== 'REQUESTED') throw new Error('신청 단계에서만 날인본 수령을 확인합니다');
  o.signedReceivedAt = atIso;
  S.history.push({ orderId, from: 'REQUESTED', to: 'REQUESTED', actorType: 'ADMIN', actorId: u.id, reason: '날인본 이메일 수령 확인 (원본 해시와 대조)', at: atIso });
  audit('ORDER_SIGNED_RECEIVED', 'order', orderId);
  save();
}

export function requestRevision(orderId, message, atIso = nowIso()) {
  const u = requireOperator();
  const o = S.orders.find((x) => x.id === orderId);
  if (!canRequestRevision(o, actorOf(u))) throw new Error('보완 요청은 신청 단계에서만 할 수 있습니다');
  if (!String(message).trim()) throw new Error('보완 요청 내용을 입력하세요');
  o.signedReceivedAt = null;
  o.revisions.push({ message: message.trim(), at: atIso });
  S.history.push({ orderId, from: 'REQUESTED', to: 'REQUESTED', actorType: 'ADMIN', actorId: u.id, reason: `보완 요청: ${message.trim()}`, at: atIso });
  sendMail(o.buyer.email, `[LOA] 계약서 보완 요청 — ${o.orderNo}`, `보내 주신 날인본에 보완이 필요합니다.\n\n${message.trim()}\n\n보완한 날인본을 ${SELLER.email} 로 다시 보내 주세요.`, orderId, atIso);
  audit('ORDER_REVISION_REQUEST', 'order', orderId, message);
  save();
}

// 승인 건 → 경영지원실 세금계산서 발행 목록 (가이드 v0.7 결정: 승인 → 발행 목록 전달 → 발행 확인 → 청구)
export function markInvoiceListed(orderIds, atIso = nowIso()) {
  const u = requireOperator();
  const rows = [];
  for (const id of orderIds) {
    const o = S.orders.find((x) => x.id === id);
    if (!o || o.status !== 'APPROVED') continue;
    o.invoiceListedAt = atIso;
    S.history.push({ orderId: id, from: 'APPROVED', to: 'APPROVED', actorType: 'ADMIN', actorId: u.id, reason: '경영지원실 세금계산서 발행 목록 전달', at: atIso });
    rows.push(invoiceRow(o));
  }
  audit('INVOICE_LIST_EXPORT', 'order', orderIds.join(','), `${rows.length}건`);
  save();
  return rows;
}

export function invoiceRow(o) {
  const s = o.priceSnapshot;
  const dec = s.currency === 'KRW' ? 1 : 100;
  return {
    문서번호: o.orderNo, 사업자등록번호: o.buyer.bizNo, 상호: o.buyer.companyName, 대표자: o.buyer.ceoName || '', 담당자: o.buyer.name,
    담당자메일: o.buyer.email, 품목: `참조권 ${s.nameKo} (${s.casNo}) ${s.bandLabel}`, 통화: s.currency,
    공급가액: s.supply / dec, 부가세: s.vat / dec, 합계: s.total / dec,
  };
}

export function attachLoa(orderId, fileName, atIso = nowIso()) {
  const u = requireOperator();
  const o = S.orders.find((x) => x.id === orderId);
  if (o.status !== 'PAID') throw new Error('입금 완료 건에만 발급서를 등록합니다');
  if (!/\.pdf$/i.test(fileName)) throw new Error('PDF 파일만 등록할 수 있습니다 (가이드 7장 파일 검사)');
  o.loaFile = { name: fileName, uploadedAt: atIso, uploadedBy: u.id };
  S.history.push({ orderId, from: 'PAID', to: 'PAID', actorType: 'ADMIN', actorId: u.id, reason: `LOA 발급서 등록: ${fileName}`, at: atIso });
  audit('LOA_UPLOAD', 'order', orderId, fileName);
  save();
}

// 오프라인 계약 수동 등록 (UA-07, 비회원 포함)
export async function manualOrder(f) {
  const u = requireOperator();
  const p = product(f.productId);
  const date = today();
  let buyer;
  let memberId = null;
  let companyId = null;
  if (f.memberId) {
    const m = S.members.find((x) => x.id === f.memberId);
    const c = S.companies.find((x) => x.id === m.companyId);
    buyer = { companyName: c.name, bizNo: c.bizNo, ceoName: c.ceoName, name: m.name, email: m.email, phone: m.phone };
    memberId = m.id;
    companyId = c.id;
  } else {
    if (!f.companyName?.trim() || !isValidBizNo(f.bizNo) || !isValidEmail(f.email)) throw new Error('업체명 · 사업자번호 · 담당자 이메일을 확인하세요');
    buyer = { companyName: f.companyName.trim(), bizNo: normalizeBizNo(f.bizNo), ceoName: f.ceoName || '', name: f.name || '', email: f.email.trim(), phone: f.phone || '' };
  }
  const snap = priceSnapshot(p, f.band, f.contractDate || date, TEMPLATE_VERSION);
  const atIso = `${f.contractDate || date}T09:00:00`;
  const order = {
    id: `L${nextSeq('L')}`, orderNo: docNo('L', date, S.orders.filter((x) => x.createdAt.startsWith(date)).length + 1), memberId, companyId,
    buyer, productId: p.id, band: f.band, orYn: !!f.orYn, foreignManufacturer: f.foreignManufacturer || '', priceSnapshot: snap,
    status: 'REQUESTED', createdAt: atIso, updatedAt: atIso, signedReceivedAt: null, invoiceListedAt: null, loaFile: null, revisions: [], source: 'MANUAL',
  };
  order.contractHash = await sha256Hex(canonicalText(contractFields(order)));
  S.orders.push(order);
  S.history.push({ orderId: order.id, from: null, to: 'REQUESTED', actorType: 'ADMIN', actorId: u.id, reason: `오프라인 계약 수동 등록${f.note ? `: ${f.note}` : ''}`, at: atIso });
  audit('ORDER_MANUAL_CREATE', 'order', order.id);
  save();
  return order;
}

// ───────── 관리자: 상품
export function updateProduct(id, patch) {
  requireOperator();
  const p = product(id);
  const before = JSON.stringify({ adminFee: p.adminFee, prices: p.prices, status: p.status });
  Object.assign(p, patch);
  audit('PRODUCT_UPDATE', 'product', id, `${before} → ${JSON.stringify({ adminFee: p.adminFee, prices: p.prices, status: p.status })}`);
  save();
}

export function setPrice(id, band, dataCost, adminFee) {
  requireOperator();
  const p = product(id);
  const t = today();
  p.prices = p.prices.map((r) => (r.band === band && !r.validTo ? { ...r, validTo: addDays(t, -1) } : r)).filter((r) => !(r.validTo && r.validFrom && r.validTo < r.validFrom));
  p.prices.push({ band, dataCost, validFrom: t });
  p.adminFee = adminFee;
  audit('PRODUCT_PRICE_CHANGE', 'product', id, `${band} → ${formatMoney(dataCost, p.currency)}, 행정비용 ${formatMoney(adminFee, p.currency)}`);
  save();
}

export function importProducts(results) {
  requireOperator();
  const out = applyImport(S.products, results, { newId: () => `P${nextSeq('P')}`, today: today() });
  S.products = out.products.map((p) => ({ keNo: '', createdAt: today(), extraData: [], ...p }));
  audit('PRODUCT_IMPORT', 'product', '-', `신규 ${out.created}건 · 갱신 ${out.updated}건`);
  save();
  return out;
}

export function productContext() {
  return { products: S.products.map((p) => ({ id: p.id, casNo: p.casNo, categoryCode: p.categoryCode })), categoryCodes: new Set(S.categories.map((c) => c.code)) };
}

export function addCategory(code, name, parent) {
  requireOperator();
  if (!/^C-[A-Z0-9-]{2,20}$/.test(code)) throw new Error('코드는 C- 로 시작하는 영문 대문자 · 숫자');
  if (S.categories.some((c) => c.code === code)) throw new Error('이미 있는 코드');
  S.categories.push({ code, name: name.trim(), parent: parent || null });
  audit('CATEGORY_CREATE', 'category', code);
  save();
}

// ───────── 문의 · 공지
export function createInquiry(f) {
  const u = currentUser();
  if (!f.content?.trim()) throw new Error('문의 내용을 입력하세요');
  const email = u?.kind === 'member' ? u.email : f.email;
  if (!isValidEmail(email)) throw new Error('회신받을 이메일을 확인하세요');
  const i = {
    id: `I${nextSeq('I')}`, memberId: u?.kind === 'member' ? u.id : null, type: f.type, casNo: f.casNo || '', productId: f.productId || '',
    content: f.content.trim(), email, companyName: u?.company?.name || f.companyName || '', name: u?.name || f.name || '',
    status: 'OPEN', answer: '', createdAt: nowIso(),
  };
  S.inquiries.push(i);
  save();
  return i;
}

export function answerInquiry(id, answer) {
  const u = requireOperator();
  const i = S.inquiries.find((x) => x.id === id);
  if (!answer.trim()) throw new Error('답변을 입력하세요');
  Object.assign(i, { answer: answer.trim(), status: 'ANSWERED', answeredBy: u.name, answeredAt: nowIso() });
  sendMail(i.email, '[LOA] 문의 답변', `문의하신 내용에 답변드립니다.\n\n${answer.trim()}`, null);
  audit('INQUIRY_ANSWER', 'inquiry', id);
  save();
}

export function saveNotice(f) {
  requireOperator();
  if (!f.title?.trim()) throw new Error('제목을 입력하세요');
  if (f.id) Object.assign(S.notices.find((n) => n.id === f.id), { title: f.title.trim(), body: f.body, pinned: !!f.pinned });
  else S.notices.push({ id: `N${nextSeq('N')}`, title: f.title.trim(), body: f.body || '', pinned: !!f.pinned, createdAt: nowIso(), views: 0 });
  audit(f.id ? 'NOTICE_UPDATE' : 'NOTICE_CREATE', 'notice', f.id || '-');
  save();
}

export function deleteNotice(id) {
  requireOperator();
  S.notices = S.notices.filter((n) => n.id !== id);
  audit('NOTICE_DELETE', 'notice', id);
  save();
}

export function setMemberStatus(id, status) {
  requireOperator();
  S.members.find((m) => m.id === id).status = status;
  audit('MEMBER_STATUS', 'member', id, status);
  save();
}

// 관리자의 개인정보 열람 기록 (가이드 3.6, 7장 접속기록)
export function logView(targetType, targetId) {
  const u = currentUser();
  if (u?.kind === 'admin') {
    audit('PII_VIEW', targetType, targetId);
    save();
  }
}

// ───────── 메일 · 감사 로그 (append-only)
export function sendMail(to, subject, body, orderId, atIso = nowIso()) {
  S.mails.push({ id: `MAIL${nextSeq('MAIL')}`, to, subject, body, orderId, at: atIso });
}

function audit(action, targetType, targetId, detail = '') {
  const u = currentUser();
  S.audit.push({ at: nowIso(), actorId: u?.id || '-', actorName: u?.name || '-', action, targetType, targetId, detail, ip: '데모(브라우저)' });
}

export function auditLog() {
  requireAdmin();
  return [...S.audit].reverse();
}

export function mailsFor(email) {
  return S.mails.filter((m) => !email || m.to === email).sort((a, b) => b.at.localeCompare(a.at));
}

// ───────── 대시보드 (UA-08)
export function dashboard() {
  requireAdmin();
  const by = (s) => S.orders.filter((o) => o.status === s).length;
  const t = today();
  return {
    counts: { REQUESTED: by('REQUESTED'), APPROVED: by('APPROVED'), INVOICED: by('INVOICED'), PAID: by('PAID'), ISSUED: by('ISSUED'), CANCELED: by('CANCELED') },
    waitingSigned: S.orders.filter((o) => o.status === 'REQUESTED' && !o.signedReceivedAt),
    overdueSigned: S.orders.filter((o) => o.status === 'REQUESTED' && !o.signedReceivedAt && addDays(o.createdAt.slice(0, 10), 30) < t),
    toApprove: S.orders.filter((o) => o.status === 'REQUESTED' && o.signedReceivedAt),
    toInvoiceList: S.orders.filter((o) => o.status === 'APPROVED' && !o.invoiceListedAt),
    toInvoice: S.orders.filter((o) => o.status === 'APPROVED' && o.invoiceListedAt),
    toIssue: S.orders.filter((o) => o.status === 'PAID'),
    quotes: S.quotes.length,
    quotesConverted: S.quotes.filter((q) => q.convertedOrderId).length,
    recentMembers: [...S.members].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5),
    openInquiries: S.inquiries.filter((i) => i.status === 'OPEN'),
  };
}

// ───────── 논의 메모 (컨설턴트 의견 — 브라우저에만 저장)
export function saveNote(qid, text) {
  S.notes[qid] = { text, at: nowIso() };
  save();
}

export { stateLabel, calcAmount, SELLER };
