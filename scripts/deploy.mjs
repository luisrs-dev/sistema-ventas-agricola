import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import {
  existsSync,
  lstatSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('../', import.meta.url));
const defaultTarget = 'root@31.97.9.216';
const target = process.env.AGRICULTURAL_SSH_TARGET ?? defaultTarget;
const root = '/opt/sistema-ventas-agricola';
const sshOptions = [
  '-o',
  'StrictHostKeyChecking=yes',
  '-o',
  'ConnectTimeout=10',
];
const identity = process.env.AGRICULTURAL_SSH_IDENTITY;
if (target === defaultTarget) {
  sshOptions.push('-o', 'UserKnownHostsFile=deploy/known_hosts');
  const dedicatedIdentity = join(homedir(), '.ssh', 'agricultural_vps_ed25519');
  if (!identity && existsSync(dedicatedIdentity)) {
    sshOptions.push('-i', dedicatedIdentity);
  }
}
if (identity) sshOptions.push('-i', identity);

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
    ...options,
  });
  if (result.error) throw result.error;
  if (result.status !== 0)
    throw new Error(`${command} failed (${result.status ?? result.signal})`);
  return result.stdout;
}

if (!/^[\w.][\w.-]*@[a-z\d][a-z\d.-]*$/i.test(target)) {
  throw new Error('AGRICULTURAL_SSH_TARGET must be user@host');
}

const args = process.argv.slice(2);
const packOnly = args[0] === '--pack-only' && args.length === 2;
if (args.length && !packOnly)
  throw new Error('Usage: pnpm deploy [--pack-only FILE]');

const release = `${Date.now()}-${randomUUID()}`;
const remote = `${root}/releases/${release}`;
const temporary = mkdtempSync(join(tmpdir(), 'agricultural-deploy-'));

try {
  const files = run(
    'git',
    [
      'ls-files',
      '-z',
      '--cached',
      '--others',
      '--exclude-standard',
      '--',
      'package.json',
      'pnpm-lock.yaml',
      'pnpm-workspace.yaml',
      'apps',
      'deploy',
    ],
    { stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8' },
  )
    .split('\0')
    .filter(Boolean);
  const manifest = [...new Set(files)].filter((file) => {
    if (file.split('/').some((part) => part.startsWith('.'))) return false;
    if (/[\r\n]/.test(file)) throw new Error('Invalid filename in release');
    return lstatSync(join(cwd, file), { throwIfNoEntry: false })?.isFile();
  });
  const list = join(temporary, 'files.txt');
  const archive = packOnly
    ? resolve(cwd, args[1])
    : join(temporary, 'release.tar.gz');
  writeFileSync(list, manifest.join('\n') + '\n');
  run('tar', ['-czf', archive, '-T', list]);

  if (!packOnly) {
    run('ssh', [
      ...sshOptions,
      target,
      `if ! test -r ${root}/.env; then echo "Missing or unreadable ${root}/.env" >&2; exit 1; fi; docker compose version && umask 077 && mkdir -p ${remote}`,
    ]);
    run('scp', [...sshOptions, archive, `${target}:${remote}/release.tar.gz`]);
    const script = readFileSync(join(cwd, 'deploy/release.sh'), 'utf8').replace(
      /\r\n/g,
      '\n',
    );
    run('ssh', [...sshOptions, target, 'bash', '-s', '--', release], {
      input: script,
      stdio: ['pipe', 'inherit', 'inherit'],
    });
  }
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
