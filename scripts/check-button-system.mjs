import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseTemplate } from '@angular/compiler';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const files = (dir) =>
  fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) =>
      entry.isDirectory() ? files(path.join(dir, entry.name)) : [path.join(dir, entry.name)],
    );
let actions = 0;
for (const file of files(path.join(root, 'src')).filter((file) => file.endsWith('.html'))) {
  const source = fs.readFileSync(file, 'utf8');
  const parsed = parseTemplate(source, file, { preserveWhitespaces: true });
  assert.equal(parsed.errors?.length ?? 0, 0, file);
  const visit = (node) => {
    if (node.name === 'button' || node.name === 'a') {
      const attrs = Object.fromEntries(node.attributes.map((attr) => [attr.name, attr.value]));
      const classes = (attrs.class ?? '').split(/\s+/);
      const location = path.relative(root, file) + ':' + (node.sourceSpan.start.line + 1);
      if (classes.includes('d-action')) {
        actions++;
        const body = source.slice(node.startSourceSpan.end.offset, node.endSourceSpan.start.offset);
        if (classes.includes('d-action--primary')) {
          assert.ok(
            !/<svg|aria-hidden=|^[\s+＋]*[+＋]|[↗→]/.test(body),
            'Decorative icon in primary: ' + location,
          );
          assert.ok(body.replace(/@if[^{}]*{|}/g, '').trim(), 'Empty primary: ' + location);
        }
        if (attrs['data-button-action']) {
          assert.ok(classes.includes('d-action--icon'), 'Icon action dimensions: ' + location);
          assert.ok(
            attrs.title || node.inputs.some((input) => input.name === 'title'),
            'Missing tooltip: ' + location,
          );
          assert.ok(
            attrs['aria-label'] || node.inputs.some((input) => input.name === 'aria-label'),
            'Missing accessible label: ' + location,
          );
          assert.ok(
            !body.replace(/<svg[\s\S]*?<\/svg>/g, '').trim(),
            'Visible text in icon action: ' + location,
          );
        }
      }
    }
    for (const key of ['children', 'branches', 'cases'])
      for (const child of node[key] ?? []) visit(child);
    if (node.empty) visit(node.empty);
  };
  parsed.nodes.forEach(visit);
}
assert.ok(actions > 250, 'Incomplete module coverage');
console.log(
  'PASS: ' +
    actions +
    ' actions; text-only primary actions and accessible edit/delete/refresh icons.',
);
