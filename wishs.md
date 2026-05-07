# wishes — sandweb 가 tirno 에 바라는 것

> sandweb (`~/imwebme/denv/`) 의 라우팅 환경에 격리 Chrome 으로 접근하려고 한다.
> **`/etc/hosts` 변경 없음** — 도구별 옵션으로만 매번 격리 매핑하는 정책.
> tirno 가 이미 잘 처리하는 부분과, sandweb 입장에서 추가로 원하는 / 의문점 정리.

---

## 사용 시나리오

sandweb 이 `wires.yaml` 에서 호스트 목록을 모아 다음과 같이 호출:

```bash
# wires.yaml 변경 시마다 갱신되는 host-resolver-rules
tirno new sandweb -- \
  --host-resolver-rules="MAP imtest.me 127.0.0.1, MAP api.mailgun.net 127.0.0.1, ..." \
  --ignore-certificate-errors \
  --disable-features=BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessRespectPreflightResults,PrivateNetworkAccessSendPreflights \
  --no-proxy-server \
  --no-first-run

tirno nav https://imtest.me/
```

mfe attach/detach 마다 wires.yaml 의 host 목록은 거의 안 바뀌지만 (host 는 정적, paths 만 동적), 새 cluster 추가 시엔 host 도 늘어난다 → **세션 옵션 갱신**이 필요해진다.

---

## tirno 가 이미 제공해서 OK

| 기능 | 평가 |
|---|---|
| `new <name> -- <flags>` 로 임의 chrome flag 전달 | ✅ host-resolver-rules / ignore-certificate-errors / disable-features 등 모두 그대로 전달 가능 |
| 세션별 격리 user-data-dir (`~/.tirno/profiles/<name>/`) | ✅ 정확히 sandweb 정책과 정합 |
| `kill`, `ls`, `rename` | ✅ |
| DevTools port 자동 할당 | ✅ |
| viewport 1920x1080 default | ✅ |
| broadcast / emulate | ✅ (현재 sandweb 시나리오엔 부수적이나 추후 mfe 다중 attach 시 reload 등에 쓸 수 있음) |

→ **tirno 의 기존 surface 만으로 sandweb browse 가 거의 완성됨.** 아래 항목은 정합성/편의성을 위한 wish.

---

## 부족하거나 의문인 것

### A. 같은 이름 재실행 시 옵션 갱신 — 필수

wires.yaml 의 host 목록이 바뀌면 `host-resolver-rules` 도 바뀐다. `tirno new sandweb -- <new-flags>` 를 두 번째로 호출하면 어떻게 되는가?

기대: **기존 세션을 종료하고 새 옵션으로 재기동.** 또는 명시적 명령:
```bash
tirno restart sandweb -- <new-flags>
```

워크어라운드: 호출 측에서 `tirno kill sandweb 2>/dev/null; tirno new sandweb -- ...`. sandweb 쪽에서 충분히 처리 가능하지만, "옵션 갱신"이 first-class 명령이면 깔끔.

### B. `new` + `nav` 한 번에

```bash
tirno new sandweb --url https://imtest.me/ -- <chrome-flags>
```

또는 `tirno open <url> -- <flags>` 같은 단축. 자주 쓰는 워크플로우라 한 줄이 의미 있음.

### C. `ls` 출력에 적용된 chrome flags 노출

현재 ls 는 port/status/proxy/emulation/last-access 보여주는 듯. 아래도 보면 디버깅 편리:

- `host-resolver-rules` (앞 80자 정도 truncated)
- 그 외 사용자가 `--` 로 준 flags

"이 sandweb 세션이 wires.yaml 의 어떤 시점 hosts 를 매핑하고 있나" 즉시 확인 가능.

### D. nav 실패 시 명확한 exit code

```bash
tirno nav https://imtest.me/ --strict
# 200 OK 못 받으면 exit 1
```

호출 측이 bash `&&` / `||` 로 후속 동작 분기 가능. 현재도 nav 실패 시 non-zero 가 나오는지 확인 안 됨.

### E. 종료 시 profile 정리 옵션 (nice-to-have)

기본은 보존 (쿠키/세션 유지) — OK. sandweb 입장에서 자주 클린 슬레이트로 시작하고 싶을 때:
```bash
tirno kill sandweb --clean
# 또는
tirno new sandweb --ephemeral -- ...
```

### F. 세션 그룹/태그 (nice-to-have)

sandweb 이 도메인별로 여러 세션을 띄울 가능성:
```bash
tirno new sandweb-imtest --group sandweb -- ...
tirno new sandweb-imops  --group sandweb -- ...
tirno ls --group sandweb
tirno kill --group sandweb        # group 단위 일괄 종료
tirno broadcast --group sandweb reload
```

지금은 없어도 충분하지만 sandweb 카탈로그가 늘면 의미 생김.

---

## 우선순위

| # | 기능 | 우선순위 | 비고 |
|---|---|---|---|
| A | 같은 이름 재실행 시 갱신 | 높음 | 명령 추가가 부담스럽다면 `new` 의 동작 명확화로도 OK |
| D | nav strict / 명확한 exit code | 중간 | sandweb 검증 자동화에 필요 |
| B | new + nav 한 번에 | 중간 | DX |
| C | ls 가 chrome flags 노출 | 중간 | 디버깅 |
| E | profile 정리 옵션 | 낮음 | 워크어라운드 가능 |
| F | 세션 그룹 | 낮음 | 후속 시나리오 |

---

## 참고

- sandweb 측 호출 코드: `~/imwebme/denv/sandweb` 의 `cmd_browse()`
- wires 카탈로그: `~/imwebme/denv/wires.yaml`
- sandweb 정책: 모든 호스트 매핑은 도구별 옵션으로만, 시스템 전역 변경 금지.
