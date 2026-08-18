# wishes — sandweb 가 tirno 에 바란 것, 그리고 그 정산

> 요청 시점 2026-05-07 · 정산 2026-08-18.
>
> sandweb (`~/imwebme/denv/`) 이 자기 라우팅 환경에 격리 Chrome 으로 접근하려 한다.
> **`/etc/hosts` 변경 없음** — 매핑은 도구별 옵션으로만, 시스템 전역 변경 금지.
>
> **A–F 여섯 건 모두 구현됐다.** 이 문서는 더 이상 요청서가 아니라, 무엇을 어떤
> 명령이 받았는지의 정산서다. 열린 항목은 맨 아래 한 절뿐이다.

---

## 사용 시나리오

sandweb 이 `wires.yaml` 에서 호스트 목록을 모아 호출한다:

```bash
tirno new sandweb https://imtest.me/ -- \
  --host-resolver-rules="MAP imtest.me 127.0.0.1, MAP api.mailgun.net 127.0.0.1, ..." \
  --ignore-certificate-errors \
  --disable-features=BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessRespectPreflightResults,PrivateNetworkAccessSendPreflights \
  --no-proxy-server
```

host 목록은 mfe attach/detach 로는 거의 안 바뀌지만(host 는 정적, paths 만 동적)
새 cluster 가 붙으면 늘어난다 → 세션 옵션 갱신이 필요해진다. 그 갱신 경로가 아래
A 와, 나중에 붙은 `tirno drift` 다.

---

## 정산 — 요청과 현행 명령

| # | 요청 | 현행 | 비고 |
|---|---|---|---|
| **A** | 같은 이름 재실행 시 옵션 갱신 | `tirno restart <name> [url] -- <flags>` · `tirno new <name> -f` | 둘 다 소유권을 판정하고 남의 프로세스면 죽이지 않는다 |
| **B** | `new` + `nav` 한 번에 | `tirno new <name> [url]` | chrome 이 부팅 때 직접 연다 — about:blank 깜빡임도 왕복도 없다 |
| **C** | `ls` 가 적용된 chrome flags 노출 | `tirno ls --flags` | 표시는 80자에서 자른다. **온전한 값이 필요하면 `tirno export <name>`** |
| **D** | nav 실패 시 명확한 exit code | `tirno nav` 는 실패 시 **exit 1** | 2026-08-18 실측 확정. `--strict` 같은 별도 플래그는 필요 없었다 |
| **E** | 종료 시 profile 정리 | `tirno kill <name> --clean` · `tirno new <name> --ephemeral` | ephemeral 은 tmpdir 프로필이라 kill 시 항상 정리된다 |
| **F** | 세션 그룹/태그 | `--group` (`new`/`ls`/`kill`/`broadcast` 전부) | `tirno broadcast --group <g> <cmd>` |

`--group` 없는 `broadcast` 는 **모든 세션**에 간다. 그룹 운용 중이면 항상 붙일 것.

---

## 요청 이후 붙은 것 — 이 시나리오에 직접 걸리는 부분

**`tirno drift`** — A 의 뒷면이다. `--host-resolver-rules` 는 chrome 이 launch 때
한 번 읽고 다시 안 읽으므로, `wires.yaml` 이 바뀌어도 실행 중인 브라우저는 조용히
옛 규칙을 쓴다. tirno 는 규칙을 해석하지 않고(무슨 뜻인지 알 필요가 없다) 선언과
실제가 다르다는 것만 보고한다:

```bash
tirno drift sandweb -- --host-resolver-rules="<지금 원하는 값>"   # 다르면 exit 1
```

출력의 restart 제안은 그대로 복붙하면 된다 — headless·ephemeral·시작 URL·group 을
전부 실어 보내므로 세션의 성격이 바뀌지 않는다.

**앵커** — 브라우저 MCP 를 포트가 아니라 프로필 디렉토리에 물린다. 재기동으로
포트가 바뀌어도 MCP 가 따라온다.

```bash
tirno anchor set main sandweb
npx chrome-devtools-mcp --auto-connect --user-data-dir=~/.tirno/anchors/main
```

**소유권 판정** — `tirno ls` 의 OWNER 는 장부가 아니라 관측이다. pid·port·profile
셋이 일치해야 `ours` 이고, 아니면 `foreign(<이름>)`/`ambiguous`/`ghost` 로 표시되며
`kill` 이 거부한다. 포트를 공유하는 머신에서 남의 브라우저를 죽이지 않기 위한 것.

---

## 아직 열린 것

**값에 `" --"` 가 들어간 플래그는 실행 중 프로세스에서 되읽을 수 없다.**
`ps` 출력은 argv 를 공백으로 이어붙인 한 줄이라, `--user-agent="tirno --probe"`
같은 값은 앞토막까지만 읽힌다. `drift` 는 이를 `unreadable` 로 보고하고 drift 로
세지 않는다(거짓 일치도, 풀 수 없는 거짓 drift 도 아니다). 온전한 검증은 argv 를
그대로 주는 소스(Linux `/proc/<pid>/cmdline`, macOS `KERN_PROCARGS2`)가 필요하다.

`--host-resolver-rules` 값은 이 형태가 아니므로 이 시나리오는 영향받지 않는다.

---

## 참고

- sandweb 측 호출 코드: `~/imwebme/denv/sandweb` 의 `cmd_browse()`
- wires 카탈로그: `~/imwebme/denv/wires.yaml`
- sandweb 정책: 모든 호스트 매핑은 도구별 옵션으로만, 시스템 전역 변경 금지.

> 위 세 경로는 2026-05-07 요청 시점의 것이고 이후 확인하지 않았다.
