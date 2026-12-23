import { MockSandboxAdapter } from '../providers/adapters/mock-sandbox.adapter';
import { check, found, DB } from './db';
type Amount = { minor: number; currency: string };
// Only the local simulator may create a test ledger receipt. Pending provider
// snapshots must never be accepted as proof of a live payment or refund.
export async function sandboxEntry(
  db: DB,
  kind: 'payment' | 'refund',
  owner: string,
  id: string,
  item: Amount,
) {
  check(process.env.GCOS_SANDBOX === '1', '未启用沙箱');
  const adapter = new MockSandboxAdapter();
  const input = {
    bindingId: 'studio-test-' + owner,
    tenantId: owner,
    amountMinor: item.minor,
    currency: item.currency,
    idempotencyKey: kind + ':' + id,
  };
  const result =
    kind === 'payment'
      ? await adapter.createPayment({ ...input, paymentIntentId: id })
      : await adapter.requestRefund({
          ...input,
          refundId: id,
          paymentReference: found(
            (
              await db.query(
                "SELECT reference FROM sandbox_entries WHERE purchase=$1 AND kind='payment' AND reference LIKE 'mockpay_%'",
                [id],
              )
            ).rows[0],
          ).reference,
        });
  check(
    result.ok &&
      result.value.mode === 'MOCK' &&
      result.value.environment === 'SANDBOX' &&
      result.value.authoritative === false &&
      result.value.amountMinor === item.minor &&
      result.value.currency === item.currency,
    '测试渠道未受理',
  );
  const reference =
    'paymentReference' in result.value
      ? result.value.paymentReference
      : result.value.refundReference;
  await db.query(
    'INSERT INTO sandbox_entries(purchase,kind,currency,minor,reference) VALUES ($1,$2,$3,$4,$5)',
    [id, kind, item.currency, kind === 'payment' ? item.minor : -item.minor, reference],
  );
}
