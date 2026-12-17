import { once } from 'node:events';
import { test } from 'node:test';
import { spawnChrome } from '../src/cdp/launch.js';

test('Chrome은 호출자와 별도의 프로세스 그룹을 이끈다', async () => {
  const chrome = spawnChrome(process.execPath, ['-e', 'setTimeout(() => {}, 10000)']);
  const closed = once(chrome.process, 'close');
  try {
    // POSIX에서 음수 PID와 신호 0은 해당 그룹의 존재만 확인한다.
    process.kill(-chrome.pid, 0);
  } finally {
    chrome.process.kill();
    await closed;
  }
});
