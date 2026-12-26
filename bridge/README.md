# MaruWrite Local Bridge (선택형 로컬 브리지)

브라우저 정적 웹 앱(GitHub Pages)은 보안상 PC의 로컬 프로그램(`claude`, `codex`)을 직접 실행할 수 없습니다.
이미 구독 중인 **Claude Code** 또는 **OpenAI Codex**를 API 키 없이 MaruWrite 웹 앱과 연결하고 싶을 때만 이 브리지를 실행하세요.

## 실행 방법
```bash
node bridge/maruwrite-bridge.mjs
```

실행 시 터미널에 출력되는 **64자리 일회용 토큰**을 MaruWrite 웹 앱의 `설정 → 로컬 브리지`에 붙여넣으면 연결됩니다.

## 보안 원칙
- `127.0.0.1` 로컬 루프백에만 바인딩됩니다.
- 매 실행마다 새로운 256-bit 무작위 Bearer 토큰이 발급됩니다.
- 허용된 Origin(`MARUWRITE_ALLOWED_ORIGINS`) 외의 요청은 차단됩니다.
- `shell: false`로 실행되며 프롬프트는 `stdin`으로만 전달되고, 빈 임시 폴더에서 외부 도구 없이 모델 추론만 수행합니다.
