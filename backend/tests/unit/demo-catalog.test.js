const test = require('node:test');
const assert = require('node:assert/strict');
const catalog = require('../../scripts/demo-catalog.json');

test('demo catalog contains all 22 original products without duplicate names', () => {
  assert.equal(catalog.length, 22);
  assert.equal(new Set(catalog.map((p) => p.name.trim().toLowerCase())).size, 22);
  const counts = { men: 0, women: 0, kids: 0 };
  for (const { name, description, category, price, sizes, stock, imageUrl } of catalog) {
    assert.ok(name.trim() && typeof description === 'string');
    assert.ok(Object.hasOwn(counts, category));
    counts[category] += 1;
    assert.ok(Number.isFinite(price) && price >= 0);
    assert.ok(Number.isInteger(stock) && stock >= 0);
    assert.ok(sizes.length && sizes.every((size) => ['S', 'M', 'L', 'XL'].includes(size)));
    assert.ok(imageUrl.startsWith('/images/') || new URL(imageUrl).hostname === 'imgs.search.brave.com');
  }
  assert.deepEqual(counts, { men: 15, women: 7, kids: 0 });
});
