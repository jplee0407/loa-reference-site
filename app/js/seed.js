// 가상 데이터 — 협의체 · 가격 · KE 번호 · 회사 · 사람은 모두 가상이다 (INTENT-001 5장).
// 물질명 · CAS · EC 번호는 일반 물질의 공개 식별자를 썼다.
import { addDays } from './core/numbering.js';

const KRW = (won) => won; // 원 단위 그대로
const USD = (dollars) => Math.round(dollars * 100);

function prod(id, cat, nameKo, nameEn, casNo, ecNo, maxBand, costs, adminFee, opt = {}) {
  const bands = ['TON_1_10', 'TON_10_100', 'TON_100_1000', 'TON_1000_PLUS'];
  return {
    id, categoryCode: cat, nameKo, nameEn, casNo, ecNo, keNo: `KE-D${id.slice(1).padStart(4, '0')}`,
    maxBand, regType: opt.regType || '공동등록', simplified: !!opt.simplified, csrIncluded: opt.csr ?? true,
    leadRegistrant: opt.lead || '가상 대표등록사', currency: opt.currency || 'KRW', adminFee,
    status: opt.status || 'ON_SALE', negotiable: !!opt.negotiable, createdAt: opt.createdAt || '2026-11-02',
    consortium: opt.consortium || null,
    prices: opt.negotiable ? [] : costs.map((c, i) => ({ band: bands[i], dataCost: c, validFrom: '2026-01-01' })),
    extraData: opt.extra || [],
  };
}

export function buildSeed(today, pwHashes) {
  const d = (n) => `${addDays(today, -n)}T10:${String(10 + (n % 40)).padStart(2, '0')}:00`;
  const categories = [
    { code: 'C-ORG', name: '유기용제 협의체 (가상)', parent: null },
    { code: 'C-ORG-AR', name: '방향족 탄화수소', parent: 'C-ORG' },
    { code: 'C-ORG-KE', name: '케톤 · 에스터 · 알코올', parent: 'C-ORG' },
    { code: 'C-INO', name: '무기산 · 염기 협의체 (가상)', parent: null },
    { code: 'C-MON', name: '단량체 협의체 (가상)', parent: null },
  ];
  const products = [
    prod('P1', 'C-ORG-AR', '톨루엔', 'Toluene', '108-88-3', '203-625-9', 'TON_1000_PLUS', [KRW(1_200_000), KRW(4_500_000), KRW(9_800_000), KRW(18_500_000)], KRW(330_000), {
      lead: '가상 A화학', consortium: '방향족 협의체 (가상)',
      extra: [{ type: 'OVERSEAS', endpoint: '반복투여 생식독성 (OECD 422)', owner: '해외 자료 소유자 (가상)', note: '협의체 자료 외 별도 구매 — 문의 접수' }],
    }),
    prod('P2', 'C-ORG-AR', '자일렌', 'Xylene', '1330-20-7', '215-535-7', 'TON_100_1000', [KRW(1_100_000), KRW(4_200_000), KRW(9_100_000)], KRW(330_000), { lead: '가상 A화학', consortium: '방향족 협의체 (가상)' }),
    prod('P3', 'C-ORG-AR', '벤젠', 'Benzene', '71-43-2', '200-753-7', 'TON_1000_PLUS', [KRW(1_500_000), KRW(5_200_000), KRW(11_000_000), KRW(21_000_000)], KRW(330_000), { lead: '가상 B정유', consortium: '방향족 협의체 (가상)' }),
    prod('P4', 'C-ORG-KE', '아세톤', 'Acetone', '67-64-1', '200-662-2', 'TON_100_1000', [USD(1150.75), USD(3900.1), USD(8200)], USD(250.5), { currency: 'USD', lead: 'Virtual Chem Ltd.', consortium: '케톤 협의체 (가상, 외화 가격 예시)' }),
    prod('P5', 'C-ORG-KE', '메탄올', 'Methanol', '67-56-1', '200-659-6', 'TON_1000_PLUS', [KRW(900_000), KRW(3_300_000), KRW(7_600_000), KRW(14_000_000)], KRW(300_000), { lead: '가상 C케미칼', consortium: '알코올 협의체 (가상)' }),
    prod('P6', 'C-ORG-KE', '이소프로필 알코올', 'Propan-2-ol', '67-63-0', '200-661-7', 'TON_100_1000', [KRW(950_000), KRW(3_400_000), KRW(7_900_000)], KRW(300_000), { lead: '가상 C케미칼', consortium: '알코올 협의체 (가상)', simplified: true }),
    prod('P7', 'C-ORG-KE', '아세트산 에틸', 'Ethyl acetate', '141-78-6', '205-500-4', 'TON_10_100', [KRW(1_000_000), KRW(3_800_000)], KRW(300_000), { lead: '가상 D산업', consortium: '에스터 협의체 (가상)' }),
    prod('P8', 'C-ORG-KE', '메틸에틸케톤', 'Butanone', '78-93-3', '201-159-0', 'TON_100_1000', [KRW(1_050_000), KRW(3_900_000), KRW(8_400_000)], KRW(300_000), { lead: '가상 D산업', consortium: '케톤 협의체 (가상)' }),
    prod('P9', 'C-ORG-KE', 'N,N-디메틸폼아마이드', 'N,N-Dimethylformamide', '68-12-2', '200-679-5', 'TON_10_100', [], 0, { negotiable: true, lead: '가상 E화학', consortium: '아마이드 협의체 (가상)' }),
    prod('P10', 'C-INO', '수산화나트륨', 'Sodium hydroxide', '1310-73-2', '215-185-5', 'TON_1000_PLUS', [KRW(700_000), KRW(2_600_000), KRW(5_900_000), KRW(11_500_000)], KRW(250_000), { lead: '가상 F소다', consortium: '알칼리 협의체 (가상)', simplified: true }),
    prod('P11', 'C-INO', '염산', 'Hydrochloric acid', '7647-01-0', '231-595-7', 'TON_1000_PLUS', [KRW(750_000), KRW(2_800_000), KRW(6_200_000), KRW(12_000_000)], KRW(250_000), { lead: '가상 F소다', consortium: '무기산 협의체 (가상)' }),
    prod('P12', 'C-INO', '황산', 'Sulphuric acid', '7664-93-9', '231-639-5', 'TON_1000_PLUS', [KRW(720_000), KRW(2_700_000), KRW(6_000_000), KRW(11_800_000)], KRW(250_000), { lead: '가상 G제련', consortium: '무기산 협의체 (가상)' }),
    prod('P13', 'C-MON', '스타이렌', 'Styrene', '100-42-5', '202-851-5', 'TON_1000_PLUS', [KRW(1_300_000), KRW(4_800_000), KRW(10_200_000), KRW(19_500_000)], KRW(330_000), { lead: '가상 H석유화학', consortium: '단량체 협의체 (가상)' }),
    prod('P14', 'C-MON', '폼알데하이드', 'Formaldehyde', '50-00-0', '200-001-8', 'TON_100_1000', [KRW(1_250_000), KRW(4_600_000), KRW(9_700_000)], KRW(330_000), { lead: '가상 I수지', consortium: '단량체 협의체 (가상)', status: 'STOPPED' }),
    prod('P15', 'C-MON', '페놀', 'Phenol', '108-95-2', '203-632-7', 'TON_100_1000', [KRW(1_180_000), KRW(4_300_000), KRW(9_300_000)], KRW(330_000), { lead: '가상 I수지', consortium: '단량체 협의체 (가상)', createdAt: addDays(today, -3) }),
  ];
  const companies = [
    { id: 'C1', bizNo: '9998811001', name: '가나화학㈜ (가상)', ceoName: '홍가나', address: '울산광역시 남구 (가상)', verifiedAt: d(60) },
    { id: 'C2', bizNo: '9998822003', name: '다라케미칼㈜ (가상)', ceoName: '정다라', address: '전라남도 여수시 (가상)', verifiedAt: d(40) },
  ];
  const members = [
    { id: 'M1', loginId: 'buyer1', pwHash: pwHashes.demo, name: '김민지', email: 'minji@ganachem.example', phone: '010-0000-1111', dept: '환경안전팀', position: '과장', companyId: 'C1', status: 'ACTIVE', emailVerifiedAt: d(60), createdAt: d(60), fails: 0 },
    { id: 'M2', loginId: 'buyer2', pwHash: pwHashes.demo, name: '이준호', email: 'junho@darachem.example', phone: '010-0000-2222', dept: 'RA팀', position: '대리', companyId: 'C2', status: 'ACTIVE', emailVerifiedAt: d(40), createdAt: d(40), fails: 0 },
  ];
  const admins = [
    { id: 'A1', loginId: 'admin', pwHash: pwHashes.admin, name: '박운영 (화학규제본부)', role: 'OPERATOR', fails: 0 },
    { id: 'A2', loginId: 'viewer', pwHash: pwHashes.viewer, name: '최조회 (경영지원실)', role: 'VIEWER', fails: 0 },
  ];
  const notices = [
    { id: 'N1', title: '[안내] LOA 참조권 판매 사이트 시범 운영 (데모)', body: '이 사이트는 컨설턴트 논의용 시제품입니다. 모든 데이터는 가상입니다.\n견적서는 물질 상세 화면에서 바로 받을 수 있습니다.', pinned: true, createdAt: d(5), views: 12 },
    { id: 'N2', title: '2027년 참조권 가격 조정 예정 안내 (가상)', body: '일부 물질의 100 ~ 1,000 톤 대역 가격이 2027.1.1부터 조정됩니다(가상 공지).\n이미 신청한 구매 건은 신청 시점 가격이 적용됩니다.', pinned: false, createdAt: d(12), views: 31 },
    { id: 'N3', title: '설 연휴 기간 승인 · 발급 처리 안내 (가상)', body: '연휴 기간에 접수된 날인본은 연휴 이후 순서대로 확인합니다.', pinned: false, createdAt: d(20), views: 8 },
  ];
  const faqs = [
    { q: '참조권(LOA)이 무엇인가요?', a: '협의체가 확보한 등록자료를 귀사의 화평법 등록에 참조해도 된다고 확인해 주는 권리와 그 확인서입니다.' },
    { q: '톤수 대역은 어떻게 고르나요?', a: '귀사의 연간 제조 · 수입 예정량에 맞는 대역을 고릅니다. 물질별 최대 등록톤수를 넘는 대역은 구매할 수 없습니다.' },
    { q: '견적서를 받으려면 전화해야 하나요?', a: '아니요. 회원 로그인 후 물질 상세 화면에서 톤수를 고르면 회사 정보가 채워진 견적서를 바로 내려받을 수 있습니다.' },
    { q: '계약서 날인본은 어떻게 보내나요?', a: '구매 신청 후 자동 생성된 계약서를 내려받아 날인한 뒤, 스캔본을 안내된 담당자 이메일로 보내 주세요. 사이트에 업로드하지 않습니다.' },
    { q: '결제는 카드로 할 수 있나요?', a: '온라인 결제는 하지 않습니다. 승인 후 세금계산서가 발행되면 안내된 계좌로 이체해 주세요.' },
    { q: 'LOA 발급서는 언제 받나요?', a: '입금이 확인되면 담당자가 발급서를 등록하며, 마이페이지에서 내려받을 수 있습니다. 등록 시 메일로 알려 드립니다.' },
    { q: '국외제조자 선임 대리인(OR)도 구매할 수 있나요?', a: '가능합니다. 구매 신청 시 OR 여부와 해외 제조사명을 입력해 주세요.' },
  ];
  return {
    version: 1, today, categories, products, companies, members, admins, notices, faqs,
    quotes: [], orders: [], history: [], inquiries: [], mails: [], audit: [], notes: {},
    seq: { P: 15, M: 2, C: 2, Q: 0, L: 0, I: 0, N: 3, MAIL: 0, F: 0 },
    session: null,
  };
}

// 데모 시나리오용 구매 건 — 상태별로 하나씩 보이도록 store가 정상 경로(API)로 만든다.
export const DEMO_ORDERS = [
  { member: 'M1', product: 'P1', band: 'TON_10_100', daysAgo: 40, upTo: 'ISSUED' },
  { member: 'M1', product: 'P5', band: 'TON_1_10', daysAgo: 18, upTo: 'INVOICED' },
  { member: 'M1', product: 'P13', band: 'TON_100_1000', daysAgo: 35, upTo: 'REQUESTED' }, // 날인본 미수령 30일 초과
  { member: 'M2', product: 'P10', band: 'TON_1000_PLUS', daysAgo: 9, upTo: 'APPROVED' },
  { member: 'M2', product: 'P4', band: 'TON_1_10', daysAgo: 2, upTo: 'REQUESTED', signed: true },
];
export const DEMO_QUOTES = [
  { member: 'M1', product: 'P2', band: 'TON_10_100', daysAgo: 6 },
  { member: 'M2', product: 'P3', band: 'TON_100_1000', daysAgo: 4 },
  { member: 'M2', product: 'P4', band: 'TON_1_10', daysAgo: 3 },
];
