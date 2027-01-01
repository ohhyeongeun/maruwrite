# MaruWrite (마루라이트)

**100% Local-First 오픈소스 AI 웹 오피스 & 멀티-매체 글쓰기 스튜디오** (Apache License 2.0)

설치 없이 브라우저에서 바로 실행되며, 문서·스프레드시트·프레젠테이션·PDF·마크다운·HTML·마인드맵·한글(HWPX/HWP)·다이어그램을 한 창에서 열고 편집·변환·통합할 수 있습니다.

## 주요 특징

- **올인원 멀티 포맷 (100% 로컬 처리)**
  - 문서: `.md`, `.html`, `.docx`, `.hwpx`, `.hwp`(미리보기 텍스트 추출)
  - 스프레드시트: `.xlsx` (수식 `=SUM`, `=AVERAGE`, 사칙연산 지원), `.csv` (UTF-8 텍스트 모드)
  - 프레젠테이션: `.pptx` (편집 · 발표 모드 · 내보내기)
  - 마인드맵: `.xmind` (편집 · 문서/슬라이드 원클릭 변환)
  - 다이어그램: `.drawio` / Mermaid 문법 (실시간 SVG 렌더링 · `.drawio` 내보내기)
  - PDF: 로컬 브라우저 미리보기 · 발췌 노트 · 편집 문서를 페이지 나눔한 한글 텍스트 PDF로 저장
- **다중 파일 → 단일 문서 / 크로스-미디어 통합**
  - 열려 있는 문서·시트·슬라이드·마인드맵·다이어그램·PDF를 선택해 하나의 통합 문서 또는 프레젠테이션으로 합칠 수 있습니다.
- **4대 글쓰기 모드 & 행안부 공문서 감사기**
  - **행안부 공문서 모드**: 항목 기호(`1. → 가. → 1) → 가)`), 날짜 표기, 끝표시(`끝.`), 행정용어 순화 실시간 점검 및 원클릭 자동 보정
  - **웹소설 · 창작 모드**: Scrivener/Novelcrafter형 캐릭터·세계관·플롯 설정집, 원고지 매수/글자수 카운터
  - **논문 · 학술 모드**: 학술 문체 점검 및 구조화
  - **커뮤니티 · 블로그 모드**: AI 상투 표현 점검 및 가독성 최적화
- **내장 에이전트 스킬 6종 + Markdown 커스텀 스킬**
  - `admin-report`(행안부 행정 보고서), `copy-editing`(윤문·교정), `humanizer`(AI 티 제거), `internal-comms`(사내 공지/협조전), `meeting-minutes`(회의록), `find-skills`(크로스-미디어 변환)
- **다중 AI 연결 (API 키 없이 / 로컬 AI / BYOK)**
  - **OpenRouter OAuth PKCE**: 키 복사 없이 브라우저 로그인으로 무료 모델 사용
  - **로컬 AI**: Ollama (`localhost:11434`), LM Studio (`localhost:1234`) 완전 오프라인 연동
  - **BYOK**: Google Gemini, OpenAI, Anthropic, Custom OpenAI 호환 API
  - **선택형 로컬 브리지 (`bridge/maruwrite-bridge.mjs`)**: 본인 Claude Code / Codex 구독 및 로컬 MCP 연동
- **보안 최우선 (Zero-Backend)**
  - 서버 저장 0건 (브라우저 로컬 저장만 사용)
  - Web Crypto API (AES-256-GCM) 암호화 키 금고
  - AI 전송 전 민감정보(PII: 주민번호·전화번호·이메일·카드번호·API 키) 자동 탐지 및 마스킹
  - DOMPurify XSS 방어 · CSP 헤더 · ZIP 폭탄 방어

## 로컬 개발 실행

```bash
npm install
npm run dev
```

### 텍스트 PDF 저장
- 문서의 제목과 Markdown 원문 텍스트를 A4 페이지에 줄바꿈하여 저장합니다. 원본 PDF 페이지, OCR, Markdown 렌더링 레이아웃 재현이 아닙니다.
- Pretendard Regular TTF를 전체 임베딩합니다. 줄바꿈은 폭을 측정하고, 탭은 공백 4개로 표시합니다. 글꼴 미지원 문자나 20만 UTF-16 코드 단위 초과 시 PDF 저장을 중단하고 원본은 유지합니다. Markdown/DOCX로 저장할 수 있습니다.
- 글꼴과 PDF 엔진을 첫 내보내기 때 같은 사이트에서 로드하며 문서 원문은 전송하지 않습니다. 첫 내보내기는 네트워크 연결이 필요할 수 있습니다.
- 검증: Node 22 이상 및 Poppler `pdftotext` 설치 후 `npm run test:pdf`.

## 선택형 로컬 브리지 실행 (Claude Code / Codex 구독 연동)

```bash
node bridge/maruwrite-bridge.mjs
```

## 라이선스 및 출처

- **License**: Apache License 2.0 ([LICENSE](LICENSE))
- **PDF font**: [Pretendard Regular v1.3.9 (공식 TTF)](https://github.com/orioncactus/pretendard/blob/v1.3.9/packages/pretendard/dist/public/static/alternative/Pretendard-Regular.ttf), SIL OFL 1.1 ([원문 고지](public/licenses/Pretendard-OFL.txt)). 글꼴은 별도 라이선스이며 수정하지 않았습니다.
- **Acknowledgements**: [GenOffice](https://github.com/genspark-ai/genoffice) 및 [이음오피스(IeumOffice)](https://github.com/pblsketch/ieumoffice)의 오픈소스 철학에서 영감을 받아 브라우저 네이티브로 구현했습니다.


### CSV 데이터 보존
- UTF-8(BOM 선택), 쉼표 구분, 인용된 셀의 줄바꿈(CRLF/LF/CR)과 이중 따옴표를 보존합니다. 부족한 열은 오른쪽에 빈 셀로 채우며 최소 12행 × 6열 편집 영역이 CSV에도 포함됩니다.
- 가져온 CSV는 텍스트 모드입니다. 선행 0, 공백, 수식처럼 보이는 문자열을 임의로 변환하지 않습니다. XLSX 내보내기도 텍스트 셀로 저장합니다. CSV 자체는 셀 유형을 표현하지 못하므로 외부 프로그램에서는 텍스트 가져오기를 사용하세요.
- 이 브라우저 편집기는 UTF-8 CSV 1MB, 1,000행, 100열, 패딩 후 10,000셀까지 지원합니다. 초과·잘못된 따옴표·잘못된 UTF-8은 파일 열기 오류로 표시하며 문서를 생성하지 않습니다.
- 회귀 검증: `npm run test:csv`.

### XLSX 텍스트 셀 왕복 보존
- XLSX의 인라인·공유·문자열 셀은 셀별 텍스트 유형을 유지합니다. 선행 0·긴 식별자·공백·수식처럼 보이는 문자열을 다시 열거나 XLSX로 저장해도 텍스트로 보존합니다. 실제 수식 요소는 텍스트 캐시와 구분합니다.
- 텍스트 셀을 편집해도 유형은 유지됩니다. 선택한 셀의 '텍스트 / 값·수식' 버튼으로 명시적으로 변경할 수 있습니다. CSV 텍스트 모드는 전체 시트에 적용되어 이 버튼으로 변경되지 않습니다.
- 간이 계산기는 텍스트 셀을 수식으로 실행하지 않습니다. 산술 참조에서는 0, 범위 집계에서는 제외 대상으로 처리합니다. 범위 수식은 10만 셀을 초과하면 #REF!로 표시합니다. Excel과 완전히 동일한 수식 엔진은 아닙니다. XLSX 내보내기는 기존과 같이 첫 시트만 지원하며, 본문 없는 공유 수식·잘못된 공유 문자열은 오류로 알립니다. 복잡한 수식, 서식, 원본 시트 이름, 매크로 및 전체 통합 문서 보존은 보장하지 않습니다.
- 회귀 검증: `npm run test:sheet`, [브라우저 검증 방법 및 범위](tests/XLSX-VALIDATION.md).
