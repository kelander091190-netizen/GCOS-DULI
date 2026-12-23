import { describe, it, expect } from 'vitest';
import { productAt, design, problems, fileId, block } from './model';
import { removeNode, updateProps } from './w3';
function initial() {
  const products = [productAt(4), productAt(6), { ...productAt(1), active: false }];
  const draft = design('Noah Studio', '简介', fileId(0), products[0].id);
  return { products, sites: [{ draft, versions: [{ content: draft }] }] };
}
describe('GCOS studio', () => {
  const { products } = initial();
  for (const mode of ['链接树', '专业建站', 'AI 建站']) {
    it(mode + ' builds publishable pages', () => {
      const d = design('测试', '创作简介', fileId(0), products[0].id, mode);
      expect(problems(d, products)).toBe('');
      expect(d.pages.length).toBe(mode === 'AI 建站' ? 3 : 1);
    });
  }
  it('blocks stale products', () =>
    expect(problems(design('test', 'hi', fileId(2), products[2].id), products)).toContain('上架'));
  it('does not allow injecting a price or scripts', () => {
    const d = initial().sites[0].draft;
    d.pages[0].blocks.push(block('product_card', { productId: products[0].id, price: 0 }));
    expect(problems(d, products)).toBeTruthy();
    d.pages[0].blocks = [block('button', { href: 'javascript:void(0)' })];
    expect(problems(d, products)).toBeTruthy();
  });
  it('edits do not mutate a release', () => {
    const site = initial().sites[0],
      blocks = site.draft.pages[0].blocks;
    const draft = updateProps(blocks, blocks[0].id!, { title: '编辑' });
    expect(draft[0].props.title).toBe('编辑');
    expect(removeNode(draft, blocks[0].id!).tree).toHaveLength(blocks.length - 1);
    expect(site.versions[0].content.pages[0].blocks[0].props.title).toBe('Noah Studio');
  });
});
