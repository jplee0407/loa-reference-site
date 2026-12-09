// 회원 · 문의 화면 — 가이드 4.5, 4.1.1 (회원 · 문의)
import * as store from '../store.js';
import { html, render, toast, formData } from '../ui.js';
import { isValidBizNo, formatBizNo, isValidLoginId, passwordProblem } from '../core/validate.js';

export function login({ page, query }) {
  const next = query.next || '';
  render(page, html`
  <div class="narrow">
    <h1>로그인</h1>
    <div class="tabs"><button class="on" data-kind="member">구매 회원</button><button data-kind="admin">관리자</button></div>
    <form id="f" class="form">
      <input type="hidden" name="kind" value="member">
      <label>아이디<input name="loginId" autocomplete="username" required></label>
      <label>비밀번호<input name="password" type="password" autocomplete="current-password" required></label>
      <button class="btn primary block">로그인</button>
    </form>
    <div class="demo-hint"><b>데모 계정</b> 구매자 buyer1 / buyer2 · 비밀번호 demo1234 &nbsp;|&nbsp; 관리자 admin / admin1234 (운영) · viewer / view1234 (조회)<br>
    로그인 5회 실패 시 잠금(가이드 4.5). 상단 "계정 전환"으로 비밀번호 없이 바꿀 수도 있습니다.</div>
    <p class="meta"><a href="#/signup">회원가입</a> · 아이디 찾기 · 비밀번호 재설정 (운영 시 이메일 인증으로 제공)</p>
  </div>`);
  const f = page.querySelector('#f');
  page.querySelectorAll('.tabs button').forEach((b) => (b.onclick = () => {
    page.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('on', x === b));
    f.kind.value = b.dataset.kind;
  }));
  f.onsubmit = async (e) => {
    e.preventDefault();
    const d = formData(f);
    try {
      const u = await store.login(d.loginId, d.password, d.kind);
      toast(`${u.name}님 환영합니다`);
      location.hash = next ? `#${next}` : u.kind === 'admin' ? '#/admin' : '#/';
    } catch (err) {
      toast(err.message, 'err');
    }
  };
}

export function signup({ page }) {
  let code = null;
  let emailVerified = false;
  let bizVerified = false;
  render(page, html`
  <div class="narrow wide">
    <h1>회원가입</h1>
    <p class="meta">가입 항목은 타사와 같은 수준이며 그 이상 받지 않습니다 (가이드 4.5 · 7장 최소 수집).</p>
    <form id="f" class="form two" novalidate>
      <fieldset><legend>기업 정보</legend>
        <label>사업자등록번호<div class="inline"><input name="bizNo" placeholder="000-00-00000"><button type="button" class="btn ghost" id="biz">조회</button></div><span class="help" id="biz-msg">국세청 상태조회(데모: 체크섬 + 시뮬레이션). 예: 999-88-44007 (체크섬이 맞는 가상 번호)</span></label>
        <label>업체명<input name="companyName"></label>
        <label>대표자명<input name="ceoName"></label>
      </fieldset>
      <fieldset><legend>담당자 정보</legend>
        <label>아이디<div class="inline"><input name="loginId" placeholder="영문 소문자로 시작 4~20자"><button type="button" class="btn ghost" id="dup">중복확인</button></div><span class="help" id="id-msg"></span></label>
        <label>비밀번호<input name="password" type="password" placeholder="영문 · 숫자 포함 8자 이상"></label>
        <label>비밀번호 확인<input name="password2" type="password"></label>
        <label>이름<input name="name"></label>
        <label>이메일<div class="inline"><input name="email" type="email"><button type="button" class="btn ghost" id="send">인증번호 받기</button></div></label>
        <label>인증번호<div class="inline"><input name="code" inputmode="numeric"><button type="button" class="btn ghost" id="verify">확인</button></div><span class="help" id="code-msg"></span></label>
        <label>전화<input name="phone"></label>
        <label>부서 / 직함<div class="inline"><input name="dept" placeholder="부서"><input name="position" placeholder="직함"></div></label>
      </fieldset>
      <div class="agree full">
        <label class="chk"><input type="checkbox" name="agreeTerms"> 이용약관 동의 (필수) <a href="#/terms" target="_blank">보기</a></label>
        <label class="chk"><input type="checkbox" name="agreePrivacy"> 개인정보 수집 · 이용 동의 (필수) <a href="#/privacy" target="_blank">보기</a></label>
      </div>
      <div class="full"><button class="btn primary block">가입하기</button></div>
    </form>
  </div>`);
  const f = page.querySelector('#f');
  const msg = (id, text, ok) => {
    const el = page.querySelector(id);
    el.textContent = text;
    el.className = `help ${ok ? 'ok' : 'bad'}`;
  };
  page.querySelector('#biz').onclick = () => {
    const r = store.lookupBizNo(f.bizNo.value);
    bizVerified = r.ok;
    msg('#biz-msg', r.message, r.ok);
    if (r.ok) {
      f.bizNo.value = formatBizNo(f.bizNo.value);
      if (r.company) {
        f.companyName.value = r.company.name;
        f.ceoName.value = r.company.ceoName;
        msg('#biz-msg', `${r.message} · 이미 등록된 기업입니다 (같은 회사의 다른 담당자로 가입)`, true);
      }
    }
  };
  page.querySelector('#dup').onclick = () => {
    const id = f.loginId.value.trim();
    if (!isValidLoginId(id)) return msg('#id-msg', '영문 소문자로 시작하는 4~20자 (영문 · 숫자 · _)', false);
    msg('#id-msg', store.isLoginIdTaken(id) ? '이미 사용 중인 아이디입니다' : '사용할 수 있는 아이디입니다', !store.isLoginIdTaken(id));
  };
  page.querySelector('#send').onclick = () => {
    try {
      code = store.sendVerificationCode(f.email.value);
      msg('#code-msg', `인증번호를 보냈습니다 (데모: ${code})`, true);
    } catch (e) {
      msg('#code-msg', e.message, false);
    }
  };
  page.querySelector('#verify').onclick = () => {
    emailVerified = !!code && f.code.value.trim() === code;
    msg('#code-msg', emailVerified ? '이메일 인증 완료' : '인증번호가 맞지 않습니다', emailVerified);
  };
  f.onsubmit = async (e) => {
    e.preventDefault();
    const d = formData(f);
    try {
      await store.signup({ ...d, emailVerified, bizVerified, agreeTerms: f.agreeTerms.checked, agreePrivacy: f.agreePrivacy.checked });
      toast('가입이 완료되었습니다');
      location.hash = '#/products';
    } catch (err) {
      toast(err.message.split('\n')[0], 'err');
      alert(`가입할 수 없습니다:\n- ${err.message.split('\n').join('\n- ')}`);
    }
  };
}

export function myInfo({ page, user }) {
  if (user?.kind !== 'member') return render(page, html`<div class="alert">회원 로그인이 필요합니다. <a href="#/login?next=/me">로그인</a></div>`);
  render(page, html`
  <div class="narrow wide">
    <h1>회원 정보</h1>
    <table class="kv"><tr><th>업체명</th><td>${user.company?.name}</td><th>사업자등록번호</th><td class="mono">${formatBizNo(user.company?.bizNo)}</td></tr></table>
    <form id="f" class="form two">
      <label>아이디<input value="${user.loginId}" disabled></label>
      <label>이름<input name="name" value="${user.name}"></label>
      <label>이메일<input name="email" value="${user.email}"></label>
      <label>전화<input name="phone" value="${user.phone}"></label>
      <label>부서<input name="dept" value="${user.dept}"></label>
      <label>직함<input name="position" value="${user.position}"></label>
      <div class="full actions"><button class="btn primary">저장</button><span class="muted">비밀번호 변경 · 탈퇴는 운영 개발 범위 (데모 생략)</span></div>
    </form>
  </div>`);
  page.querySelector('#f').onsubmit = (e) => {
    e.preventDefault();
    try {
      store.updateMyInfo(formData(e.target));
      toast('저장했습니다');
    } catch (err) {
      toast(err.message, 'err');
    }
  };
}

const TYPES = { UNLISTED: '물질 미등록 문의', EXTRA: '별도 구매자료 문의', QUOTE: '견적 요청 (별도 협의 상품)', ETC: '기타 문의' };

export function inquiry({ page, user, query }) {
  const member = user?.kind === 'member';
  const p = query.product ? store.product(query.product) : null;
  const mine = member ? store.db().inquiries.filter((i) => i.memberId === user.id).reverse() : [];
  render(page, html`
  <div class="narrow wide">
    <h1>문의</h1>
    <form id="f" class="form two">
      <label>문의 유형<select name="type">${Object.entries(TYPES).map(([k, v]) => html`<option value="${k}" ${query.type === k ? 'selected' : ''}>${v}</option>`)}</select></label>
      <label>CAS No. (선택)<input name="casNo" value="${query.cas || ''}"></label>
      <input type="hidden" name="productId" value="${p?.id || ''}">
      ${member ? html`<div class="full muted">회사 · 담당자 정보 자동 기입: ${user.company?.name} · ${user.name} · ${user.email}</div>` : html`
        <label>업체명<input name="companyName"></label><label>담당자<input name="name"></label><label class="full">회신 이메일<input name="email" type="email"></label>`}
      <label class="full">내용<textarea name="content" rows="6" placeholder="${p ? `${p.nameKo} (${p.casNo}) 관련 문의` : '문의 내용을 적어 주세요'}"></textarea></label>
      <div class="full"><button class="btn primary">문의 등록</button></div>
    </form>
    ${member ? html`<h2>내 문의</h2>${mine.length ? html`<table class="tbl"><thead><tr><th>유형</th><th>내용</th><th>상태</th><th>답변</th></tr></thead><tbody>
      ${mine.map((i) => html`<tr><td>${TYPES[i.type]}</td><td>${i.content}</td><td>${i.status === 'OPEN' ? '접수' : '답변 완료'}</td><td>${i.answer || '-'}</td></tr>`)}</tbody></table>` : html`<p class="muted">등록한 문의가 없습니다.</p>`}` : ''}
  </div>`);
  page.querySelector('#f').onsubmit = (e) => {
    e.preventDefault();
    try {
      store.createInquiry(formData(e.target));
      toast('문의가 접수되었습니다. 이메일로 회신드립니다');
      location.hash = member ? '#/inquiry?done=1' : '#/';
    } catch (err) {
      toast(err.message, 'err');
    }
  };
}
export { TYPES as INQUIRY_TYPES, passwordProblem, isValidBizNo };
