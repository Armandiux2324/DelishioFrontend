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
let reloads = 0;
let recordPairs = 0;
for (const file of files(path.join(root, 'src')).filter((file) => file.endsWith('.html'))) {
  const source = fs.readFileSync(file, 'utf8');
  const parsed = parseTemplate(source, file, { preserveWhitespaces: true });
  assert.equal(parsed.errors?.length ?? 0, 0, file);
  const visit = (node) => {
    const recordActions = (node.children ?? [])
      .map((child) => child.attributes?.find((attr) => attr.name === 'data-button-action')?.value)
      .filter((action) => action === 'edit' || action === 'delete');
    if (recordActions.includes('edit') && recordActions.includes('delete')) {
      assert.ok(
        node.attributes?.some(
          (attr) => attr.name === 'class' && attr.value.split(/\s+/).includes('d-record-actions'),
        ),
        'Record actions must stay together: ' + file,
      );
      assert.deepEqual(recordActions, ['edit', 'delete'], 'Record action order: ' + file);
      recordPairs++;
    }
    if (node.name === 'button' || node.name === 'a') {
      const attrs = Object.fromEntries(node.attributes.map((attr) => [attr.name, attr.value]));
      const classes = (attrs.class ?? '').split(/\s+/);
      const location = path.relative(root, file) + ':' + (node.sourceSpan.start.line + 1);
      if (classes.includes('d-action')) {
        actions++;
        const body = source.slice(node.startSourceSpan.end.offset, node.endSourceSpan.start.offset);
        if (classes.includes('d-action--primary')) {
          assert.ok(
            !/<svg|aria-hidden=|^[\s+＋]*[+＋]|[↗→]/.test(
              body.replace(/<svg\s+class="d-action__leading"[\s\S]*?<\/svg>/g, ''),
            ),
            'Decorative icon in primary: ' + location,
          );
          assert.ok(body.replace(/@if[^{}]*{|}/g, '').trim(), 'Empty primary: ' + location);
        }
        if (attrs['data-button-action']) {
          if (attrs['data-button-action'] === 'refresh') {
            reloads++;
            assert.ok(
              !classes.includes('d-action--icon'),
              'Reload must include its label: ' + location,
            );
            assert.ok(body.includes('{{'), 'Missing reload text: ' + location);
            assert.ok(body.includes('M20 7v5h-5'), 'Missing reload icon: ' + location);
          } else {
            assert.ok(classes.includes('d-action--icon'), 'Icon action dimensions: ' + location);
          }
          assert.ok(
            attrs.title || node.inputs.some((input) => input.name === 'title'),
            'Missing tooltip: ' + location,
          );
          assert.ok(
            attrs['aria-label'] || node.inputs.some((input) => input.name === 'aria-label'),
            'Missing accessible label: ' + location,
          );
          assert.ok(
            attrs['data-button-action'] === 'refresh' ||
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
assert.equal(reloads, 18, 'Reload coverage');
assert.equal(recordPairs, 11, 'Record action pair coverage');
console.log(
  'PASS: ' +
    actions +
    ' actions; rounded action buttons, accessible edit/delete icons and labeled reload actions.',
);
