import type { TestCheckoutView } from './test-checkout.service';

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

const escapeHtml = (value: string): string => value.replace(/[&<>"']/g, (c) => ESCAPES[c]);

/**
 * The fake hosted checkout. Deliberately plain and loudly labelled as a test so
 * nobody mistakes it for a real payment page. The form posts to a path relative
 * to this page so it keeps working behind a path prefix (nginx `/api/`).
 */
export function renderTestCheckoutPage(
  view: TestCheckoutView,
  paymentId: string,
  signature: string,
): string {
  const purpose = view.purpose === 'DEPOSIT' ? 'Предоплата / Deposit' : 'Доплата / Balance';
  const actions =
    view.status === 'PENDING'
      ? `<form method="post" action="${escapeHtml(encodeURIComponent(paymentId))}/complete">
      <input type="hidden" name="sig" value="${escapeHtml(signature)}">
      <button name="outcome" value="pay" class="pay">Оплатить / Pay</button>
      <button name="outcome" value="decline" class="decline">Отклонить / Decline</button>
    </form>`
      : `<p class="done">Платёж уже обработан: ${escapeHtml(view.status)} / Already processed.</p>`;

  return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <title>Тестовая оплата — Naas-Zarify</title>
  <style>
    body { font: 16px/1.5 system-ui, sans-serif; margin: 0; padding: 24px 16px; background: #0a0a0a; color: #f2e8d5; }
    main { max-width: 420px; margin: 0 auto; }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 6px; background: #b8860b; color: #0a0a0a; font-weight: 700; }
    dl { display: grid; grid-template-columns: auto 1fr; gap: 6px 16px; margin: 24px 0; }
    dt { color: #a89f8c; } dd { margin: 0; font-weight: 600; }
    form { display: grid; gap: 12px; }
    button { font: inherit; padding: 14px; border-radius: 10px; border: 0; cursor: pointer; }
    .pay { background: #d4af37; color: #0a0a0a; font-weight: 700; }
    .decline { background: transparent; color: #f2e8d5; border: 1px solid #5c5444; }
  </style>
</head>
<body>
  <main>
    <span class="badge">ТЕСТ / TEST — деньги не списываются</span>
    <dl>
      <dt>Заказ</dt><dd>${escapeHtml(view.orderNumber)}</dd>
      <dt>Назначение</dt><dd>${escapeHtml(purpose)}</dd>
      <dt>Сумма</dt><dd>${escapeHtml(view.amount)} ${escapeHtml(view.currency)}</dd>
    </dl>
    ${actions}
  </main>
</body>
</html>`;
}
