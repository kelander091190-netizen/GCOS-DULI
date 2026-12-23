import { it, expect, vi, afterEach } from 'vitest';
vi.mock('./db', () => ({
  check: (ok: boolean, msg: string) => {
    if (!ok) throw Error(msg);
  },
}));
import { generate } from './ai';
const job = {
  provider: 'OPENAI',
  job: '脚本创作',
  prompt: '简介',
  title: '标题',
  language: '中文',
};
afterEach(() => vi.unstubAllEnvs());
it('makes no calls when disabled', async () => {
  vi.stubEnv('GCOS_AI_ENABLED', '0');
  const call = vi.fn();
  await expect(generate(job, call)).rejects.toThrow('模型未启用');
  expect(call).not.toHaveBeenCalled();
});
for (const provider of ['OPENAI', 'DEEPSEEK']) {
  it('validates ' + provider + ' results and does not retry billable calls', async () => {
    vi.stubEnv('GCOS_AI_ENABLED', '1');
    vi.stubEnv(provider + '_API_KEY', 'test');
    vi.stubEnv(provider + '_MODEL', 'unit');
    const call = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ choices: [{ message: { content: '  你好  ' } }] }))
      .mockResolvedValueOnce(Response.json({ choices: [] }));
    expect(await generate({ ...job, provider }, call)).toEqual({
      text: '你好',
    });
    expect(JSON.parse(call.mock.calls[0][1].body).model).toBe('unit');
    await expect(generate({ ...job, provider }, call)).rejects.toThrow('未自动重试');
    expect(call).toHaveBeenCalledTimes(2);
  });
}
