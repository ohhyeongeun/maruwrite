# Security Policy (보안 정책)

MaruWrite는 **Zero-Backend, 100% Local-First** 원칙으로 설계된 정적 웹 오피스 및 글쓰기 스튜디오입니다.

## 핵심 보안 원칙
1. **데이터 무전송 (Zero-Backend)**: 모든 문서·스프레드시트·슬라이드·마인드맵·다이어그램·로컬 파일은 브라우저 내부 메모리 및 IndexedDB에서만 처리되며, 개발자 서버로 전송되지 않습니다.
2. **암호화된 키 금고 (Web Crypto AES-256-GCM)**: 사용자가 입력한 API 키나 토큰은 브라우저 내 Web Crypto API(AES-256-GCM + PBKDF2)로 암호화되어 로컬에만 보관됩니다.
3. **AI 전송 전 PII 자동 탐지 및 마스킹**: 주민등록번호, 전화번호, 이메일, 계좌/카드번호 패턴을 AI 요청 전에 자동 탐지·마스킹(`[PHONE_1]` 등)하고 응답 수신 시 로컬에서 복원하는 보호 옵션을 기본 제공합니다.
4. **XSS 및 HTML 인젝션 방어**: 모든 HTML/Markdown 렌더링은 `DOMPurify`로 정화하며, 엄격한 Content-Security-Policy(CSP) 헤더를 적용합니다.
5. **ZIP 폭탄 방어**: `.docx`, `.xlsx`, `.pptx`, `.hwpx`, `.xmind` 가져오기 시 압축 해제 총 용량(최대 50MB)과 엔트리 수(최대 1,000개)를 검증합니다.
6. **로컬 브리지(`bridge/`) 격리**:
   - `127.0.0.1` 루프백에만 바인딩되며 매 실행마다 256-bit 일회용 Bearer 토큰을 요구합니다.
   - `Origin` 화이트리스트 검증으로 외부 웹사이트의 무단 접근을 차단합니다.
   - 쉘(`sh`/`cmd`)을 거치지 않고(`shell: false`) 지정된 CLI 바이너리만 직접 실행하며, 프롬프트는 `stdin`으로만 전달합니다.
   - 사용자의 구독 인증 파일(`~/.codex/auth.json` 등)을 절대 읽거나 복사하지 않습니다.

## 취약점 제보
보안 취약점을 발견하신 경우 공개 이슈가 아닌 GitHub Security Advisories를 통해 비공개로 제보해 주세요.
