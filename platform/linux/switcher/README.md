# Space Switcher — 인브라우저 작업공간 전환기

ego(lite) 원본 앱의 "우상단 원형 버튼 + 스페이스 카드 그리드" UX를 리눅스 포트에서 재현한다.

## 구성

| 파일 | 역할 |
|---|---|
| `extension/` | MV3 확장자 — 모든 페이지에 원형 FAB + 카드 그리드 오버레이 주입 (shadow DOM) |
| `ego-bridge` | 로컬 브릿지 HTTP 서버 (127.0.0.1:7799) — CDP 웹소켓 + task-spaces.json 조합, 썸네일 캡처·스페이스 생성·탭 전환 |
| `ego-bridge.service` | systemd 유저 유닛 (상주) |

```
브라우저 확장자 ──fetch──▶ ego-bridge(127.0.0.1:7799) ──CDP WS──▶ Chrome
                                   │
                                   └── task-spaces.json (스페이스 상태)
```

## 설치 (branded Chrome 전용 절차 포함)

### 1) 확장자 CRX 패킹 + 외부 등록

Chrome 136+ branded 빌드는 `--load-extension` 플래그를 **완전히 무시**한다
(개발자 모드·`--disable-features=DisableLoadExtensionCommandLineSwitch` 모두 무효 — 159 실측).
외부 CRX 설치로 우회한다:

```bash
# 서명 키 생성 (최초 1회 — 키가 고정되므로 확장자 ID도 고정)
openssl genrsa -out ~/.ego-browser/switcher-key.pem 2048

# CRX 패킹 (출력되는 Extension ID를 기록)
google-chrome --pack-extension="$PWD/extension" \
  --pack-extension-key=~/.ego-browser/switcher-key.pem

# 확장자 ID 계산 (공개키 DER SHA256 → 16바이트 → a-p 치환)
PUB=$(openssl rsa -in ~/.ego-browser/switcher-key.pem -pubout -outform DER 2>/dev/null | sha256sum | cut -c1-32)
EXT_ID=$(python3 -c "print(''.join(chr(ord('a')+int(c,16)) for c in '$PUB'))")

# 외부 등록 JSON — ★파일명이 반드시 확장자 ID여야 한다
sudo mkdir -p /usr/share/google-chrome/extensions
cat <<EOF | sudo tee /usr/share/google-chrome/extensions/$EXT_ID.json
{"external_crx": "$PWD/switcher-extension.crx", "external_version": "1.0.0"}
EOF
```

- 경로 주의: branded Chrome이 스캔하는 디렉터리는 **`/usr/share/google-chrome/extensions`** (바이너리 문자열 실측).
  `/etc/opt/chrome/extensions`는 무시됨.
- 업데이트: 소스 수정 → manifest `version` bump → 같은 키로 재패킹 → 브라우저 재시작.

### 2) 브릿지 상주

```bash
mkdir -p ~/.config/systemd/user
cp ego-bridge.service ~/.config/systemd/user/
cp ego-bridge ~/.local/bin/ && chmod +x ~/.local/bin/ego-bridge
systemctl --user daemon-reload && systemctl --user enable --now ego-bridge
```

### 3) 런처 (선택 — CRX 방식이면 불필요)

`ego-browser.mjs`에는 `EGO_LITE_EXTENSION_DIR` 환경변수로 `--load-extension`을 주입하는
폴백 패치가 포함돼 있다 (Chromium 등 플래그가 살아있는 빌드에서만 효과 있음).

## 확장자 ↔ 브릿지 API

| 엔드포인트 | 기능 |
|---|---|
| `GET /spaces` | 스페이스 목록 (탭 있는 스페이스 우선 정렬, 스페이스별 탭 목록 포함) |
| `GET /thumb/<targetId>` | 탭 스크린샷 PNG (CDP `Page.captureScreenshot`, 폭 640으로 축소) |
| `POST /activate` | `{"targetId": ...}` — 탭/창 앞으로 |
| `POST /create` | `{"name": ...}` — 새 브라우저 컨텍스트 생성 + task-spaces.json 등록 |

## 알려진 함정 (실측)

- **`--load-extension` 무시**: 위 CRX 절차 필수. 개발자 모드를 켜도 소용없음.
- **외부 등록 JSON 파일명 = 확장자 ID**: 임의 파일명이면 로더가 무시한다.
- **DevToolsActivePort 2행**: 선행 슬래시 포함(`​/devtools/browser/<id>`) — URL 조합 시 더블슬래시 주의.
- **stale 컨텍스트**: 과거 세션 스페이스의 contextId는 재시작 후 유효하지 않음 → 탭 0개로 표시(정상).
- 확장자 소스 수정 후 재배포는 CRX 재패킹 + version bump 필요.
