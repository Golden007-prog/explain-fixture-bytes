import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const skill = 'explain-fixture-bytes';
const source = join('skills', skill);
const destinations = [
  ['Codex, Gemini CLI and Cursor', '.agents/skills'],
  ['Claude Code', '.claude/skills'],
  ['Antigravity', '.gemini/config/skills']
];

async function filesIn(directory, prefix = '') {
  const paths = [];
  for (const item of await readdir(join(directory, prefix), { withFileTypes: true })) {
    const path = join(prefix, item.name);
    if (item.isDirectory()) paths.push(...await filesIn(directory, path));
    else if (item.isFile()) paths.push(path);
  }
  return paths;
}

const files = await filesIn(source);
const manifest = await readFile(join(source, 'SKILL.md'), 'utf8');
assert.match(manifest, new RegExp('^name: ' + skill + '\\r?$', 'm'));
for (const [agent, folder] of destinations) {
  for (const path of files) {
    const original = await readFile(join(source, path));
    const installed = await readFile(join(homedir(), folder, skill, path));
    assert.deepEqual(installed, original, agent + ' / ' + path);
  }
  console.log(agent + ' verified ' + files.length + ' installed files in ' + folder);
}
