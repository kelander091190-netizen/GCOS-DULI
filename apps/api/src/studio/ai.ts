import { ServiceUnavailableException } from '@nestjs/common';
import { z } from 'zod';
import { check } from './db';
const providers = {
  OPENAI: 'https://api.openai.com/v1/chat/completions',
  DEEPSEEK: 'https://api.deepseek.com/chat/completions',
};
const schema = z.object({
  provider: z.enum(['OPENAI', 'DEEPSEEK']),
  job: z.enum(['站点规划', '脚本创作', '翻译字幕']),
  title: z.string().max(100),
  prompt: z.string().min(1).max(5000),
  language: z.string().max(16),
});
export function enabled() {
  return Object.keys(providers).filter(
    (p) =>
      process.env[p + '_API_KEY'] &&
      process.env[p + '_MODEL'] &&
      process.env.GCOS_AI_ENABLED === '1',
  );
}
export async function generate(body: unknown, request: typeof fetch = fetch) {
  const p = schema.parse(body);
  check(enabled().includes(p.provider), '模型未启用');
  const command = {
    站点规划:
      '给出适合品牌独立站首页的一段简体中文简介，最多180字，不要虚构事实、认证、价格或销量。',
    脚本创作: '给出短片的口播稿，最多350字。不要虚构事实。',
    翻译字幕: '将给定文案翻译成' + p.language + '，保留换行。仅输出翻译。',
  }[p.job];
  try {
    const response = await request(providers[p.provider], {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(40000),
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + process.env[p.provider + '_API_KEY'],
      },
      body: JSON.stringify({
        model: process.env[p.provider + '_MODEL'],
        messages: [
          { role: 'system', content: command + '只返回纯文本。' },
          { role: 'user', content: p.title + '\n' + p.prompt },
        ],
        max_tokens: 1200,
      }),
    });
    if (!response.ok) throw Error();
    const text = z
      .object({
        choices: z.array(z.object({ message: z.object({ content: z.string() }) })).min(1),
      })
      .parse(await response.json()).choices[0].message.content;
    return {
      text: z
        .string()
        .trim()
        .min(1)
        .max(p.job === '站点规划' ? 320 : 5000)
        .parse(text),
    };
  } catch {
    throw new ServiceUnavailableException('模型请求未得到有效结果。未自动重试，请核对服务商记录。');
  }
}
