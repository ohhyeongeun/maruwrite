# Security Policy (보안 정책)

MaruWrite는 **Zero-Backend, 100% Local-First** 원칙으로 설계되고 보안 검수를 마친 정적 웹 오피스 및 글쓰기 스튜디오입니다.

## 핵심 보안 통제 항목
1. **데이터 무전송 (Zero-Backend)**: 모든 문서·스프레드시트·슬라이드·마인드맵·다이어그램·로컬 파일은 브라우저 내부 메모리 및 로컬 저장소에서만 처리되며, 개발자 서버가 존재하지 않습니다.
2. **하드코딩 키 없는 암호화 금고 (Web Crypto AES-256-GCM)**:
   - 기본 모드: 브라우저 IndexedDB에 **추출 불가능(`extractable: false`) AES-256-GCM `CryptoKey`**를 기기별로 무작위 생성해 보관합니다.
   - 마스터 암호 모드: **PBKDF2-SHA256 (210,000회 반복)** + 무작위 16바이트 솔트로 키를 유도합니다.
   - API 키뿐 아니라 로컬 브리지 Bearer 토큰도 암호화 금고에만 저장합니다(평문 `localStorage` 저장 금지).
3. **AI 전송 전 PII & 비밀키 자동 탐지·마스킹**: 주민등록번호, 휴대전화번호, 이메일, 카드번호 및 주요 API 키/토큰(OpenAI, Anthropic, Gemini, OpenRouter, GitHub, AWS, JWT)을 AI 전송 전에 자동 마스킹합니다.
4. **엄격한 XSS / CSP / HTML 내보내기 방어**:
   - `script-src 'self'` (인라인 스크립트 금지), `form-action 'none'`, `object-src 'none'`, `referrer: no-referrer`.
   - 모든 Markdown 미리보기에 `DOMPurify` 엄격 모드 적용, HTML 내보내기 시 제목 이스케이프 + 내보낸 파일에도 CSP 메타 태그 삽입.
5. **ZIP 폭탄 방어**: `.docx`, `.xlsx`, `.pptx`, `.hwpx`, `.xmind` 가져오기 시 압축 전/후 총 용량(50MB), 단일 엔트리 크기(10MB), 엔트리 수(1,000개)를 검증합니다.
6. **SSRF 및 OAuth CSRF 방어**:
   - 로컬 AI(Ollama/LM Studio) 및 로컬 브리지는 `localhost`/`127.0.0.1`만 허용, 원격 Custom API는 HTTPS만 허용합니다.
   - Google Drive OAuth2에 128-bit 암호학적 무작위 `state` 검증을 적용하며, OAuth 콜백 직후 URL에서 코드/토큰을 즉시 제거합니다.
7. **로컬 브리지(`bridge/maruwrite-bridge.mjs`) 다중 격리**:
   - `127.0.0.1` 루프백 전용 바인딩 + `Host` 헤더 검증(DNS Rebinding 차단) + 비허용 `Origin` 즉시 `403 Forbidden`.
   - `crypto.timingSafeEqual` 상수 시간 Bearer 토큰 비교.
   - 요청 본문 2MB / 출력 2MB / 실행 시간 120초 제한(DoS 방어).
   - `shell: false` 고정, 프롬프트 `stdin` 전용 전달, 과금 전환 환경변수 제거, 종료 시 임시 폴더 자동 삭제.

## 취약점 제보
보안 취약점을 발견하신 경우 공개 이슈가 아닌 GitHub Security Advisories를 통해 비공개로 제보해 주세요.
