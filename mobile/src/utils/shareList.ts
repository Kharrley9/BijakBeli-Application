import { Share } from 'react-native';
import { tNow } from '../i18n';
import { prettyName, prettyUnit, rm } from './format';
import { BasketComparison } from '../types';

type Item = { productId: string; productName: string; unit?: string; quantity: number };

/**
 * The cart as a plain-text shopping list (WhatsApp, Telegram, SMS…), with the
 * best store and its total when the cart has been priced.
 */
export function shoppingListText(items: Item[], preview?: BasketComparison | null): string {
  const lines: string[] = [`🛒 ${tNow('Shopping list')} (BijakBeli)`, ''];
  items.forEach((it, i) => {
    const unit = it.unit ? ` (${prettyUnit(it.unit)})` : '';
    const qty = it.quantity > 1 ? ` × ${it.quantity}` : '';
    lines.push(`${i + 1}. ${prettyName(it.productName)}${unit}${qty}`);
  });
  const best = preview?.best;
  if (best) {
    const where = [best.store.storeName, best.store.branch || best.store.city].filter(Boolean).join(' ');
    lines.push('', `✅ ${tNow('Cheapest for this list: {store}', { store: where })}`);
    lines.push(`💰 ${tNow('Total: {amount}', { amount: rm(best.subtotal) })}`);
    if (preview?.summary?.savingsVsWorst) {
      lines.push(`📉 ${tNow('Save up to {amount} vs the dearest store', { amount: rm(preview.summary.savingsVsWorst) })}`);
    }
  }
  lines.push('', tNow('Prices: KPDN (data.gov.my)'));
  return lines.join('\n');
}

export async function shareShoppingList(items: Item[], preview?: BasketComparison | null) {
  try {
    await Share.share({ message: shoppingListText(items, preview) });
  } catch {
    /* the buyer closed the share sheet */
  }
}
