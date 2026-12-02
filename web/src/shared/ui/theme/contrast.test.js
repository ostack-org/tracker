import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { failures } from './contrast.js';

const dir = new URL('./themes/', import.meta.url);
for (const file of readdirSync(dir).filter((f) => f.endsWith('.css'))) {
  test(`theme ${file} meets WCAG 2.2 AA contrast`, () => {
    assert.deepEqual(failures(readFileSync(new URL(file, dir), 'utf8')), []);
  });
}
