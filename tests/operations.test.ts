import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { globSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { delimiter, matchesGlob, resolve } from 'node:path';
import { test } from 'node:test';
import { parse } from 'yaml';

const runbook = readFileSync('LAUNCH.md', 'utf8');

test('delivery checks and cleanup use a separate Compose project', () => {
  const rehearsal = runbook.slice(runbook.indexOf('### 4.'), runbook.indexOf('### 5.'));
  assert.match(rehearsal, /docker compose -p "\$\{trial:\?\}"/);
  assert.match(rehearsal, /rehearse up /);
  assert.match(rehearsal, /rehearse exec site/);
  assert.match(rehearsal, /rehearse down --volumes/);
  assert.doesNotMatch(runbook, /rm .*\/enquiries\//);
});

test('backup streams to encryption and recovery uses a fresh directory', () => {
  const commands = [...runbook.matchAll(/```(?:bash|sh)\n([\s\S]*?)```/g)].map((match) => match[1]!);
  for (const input of commands) execFileSync('bash', ['-n'], { input });
  const backup = commands.find((block) => block.includes('tar -C /enquiries'))!;
  assert.match(backup, /umask 077/);
  assert.match(backup, /mktemp -d "\$BACKUP_DIR\//);
  assert.match(backup, /tar -C \/enquiries -cf - .*\|\s*age -r/);
  const restore = commands.find((block) => block.includes('age -d'))!;
  assert.match(restore, /stage=\$\(mktemp -d/);
  assert.match(restore, /\| tar -C "\$stage" -xkf -/);
  assert.doesNotMatch(runbook, /tar -C \/enquiries -x/);
});

test('the documented backup saves every day, not only the first', () => {
  const block = [...runbook.matchAll(/```bash\n([\s\S]*?)```/g)].map((match) => match[1]!).find((text) => text.includes('BACKUP_DIR'))!;
  const folder = resolve(mkdtempSync('node_modules/.backup-'));
  try {
    // Stand-ins. Like the real one, this docker reads whatever input it is given.
    const days = ['2026-01-01.expires-2026-01-31.jsonl', '2026-01-02.expires-2026-02-01.jsonl', '2026-01-03.expires-2026-02-02.jsonl'];
    writeFileSync(`${folder}/docker`, `#!/bin/sh\ncase "$*" in *printf*) printf '%s\\n' ${days.join(' ')} notes.txt ;; *) cat > /dev/null; echo data ;; esac\n`, { mode: 0o700 });
    writeFileSync(`${folder}/age`, '#!/bin/sh\ncat > "$4"\n', { mode: 0o700 });
    execFileSync('bash', { input: block, env: {
      PATH: `${folder}${delimiter}${process.env['PATH']}`, AGE_RECIPIENT: 'test', BACKUP_DIR: folder,
    } });
    assert.deepEqual(globSync('enquiries.*/*', { cwd: folder }).map((path) => path.split('/')[1]).sort(), days.map((day) => `enquiries-${day}.tar.age`));
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test('Git and Docker exclude enquiry files and archives even under source folders', () => {
  for (const file of ['.gitignore', '.dockerignore']) {
    const patterns = readFileSync(file, 'utf8').trim().split('\n');
    for (const name of ['enquiries-2026-01-02.tar', 'src/enquiries-2026-01-02.tar.age', '2026-01-02.expires-2026-02-01.jsonl'])
      assert.ok(patterns.some((pattern) => pattern !== '*' && matchesGlob(name, pattern)), `${file}: ${name}`);
  }
});

test('only the manual release check receives the live repository settings', () => {
  const { jobs } = parse(readFileSync('.github/workflows/ci.yml', 'utf8')) as {
    jobs: Record<string, { env?: Record<string, string>; steps: { run?: string }[] }>;
  };
  const launch = jobs['missing-facts']!;
  assert.deepEqual(launch.env, {
    SITE_URL: '${{ vars.SITE_URL }}', ENQUIRY_RETENTION_DAYS: '${{ vars.ENQUIRY_RETENTION_DAYS }}', SITE_LIVE: 'true',
  });
  assert.deepEqual(launch.steps.map((step) => step.run).slice(-3), ['node scripts/check-launch.ts', 'npm run build', 'npm run slots']);
  assert.equal(jobs['pages']?.env?.['SITE_LIVE'], undefined);
  assert.equal(jobs['proxy']?.steps.at(-1)?.run, 'npm run test:proxy');
});
