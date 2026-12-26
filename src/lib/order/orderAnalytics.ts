// Ordering steps for Google Analytics, in its own names (view_item, add_to_cart, begin_checkout, purchase).
// Sent only when the visitor allows analytics. Never add a name, phone number, email, address or note.
// The restaurants' own ordering websites have a copy (lib/order/orderAnalytics.ts): keep them in step.
import { trackEvent } from '@/components/cookie-consent';

export interface AnalyticsItem { item_id: string; item_name: string; price: number; quantity: number }

interface BasketItem { menuItemId: string; name: string; basePrice: number; quantity: number; selectedModifiers: { price: number }[] }

const pounds = (n: number) => Math.round(n * 100) / 100;
const worth = (items: AnalyticsItem[]) => pounds(items.reduce((sum, i) => sum + i.price * i.quantity, 0));

export const analyticsItems = (items: BasketItem[]): AnalyticsItem[] => items.map(i => ({
  item_id: i.menuItemId, item_name: i.name, quantity: i.quantity,
  price: pounds(i.basePrice + i.selectedModifiers.reduce((sum, m) => sum + m.price, 0)),
}));

export function trackViewItem(id: string, name: string, price: number) {
  const items = [{ item_id: id, item_name: name, price: pounds(price), quantity: 1 }];
  trackEvent('view_item', { currency: 'GBP', value: worth(items), items });
}

export function trackAddToCart(item: BasketItem) {
  const items = analyticsItems([item]);
  trackEvent('add_to_cart', { currency: 'GBP', value: worth(items), items });
}

export function trackBeginCheckout(basket: BasketItem[]) {
  const items = analyticsItems(basket);
  trackEvent('begin_checkout', { currency: 'GBP', value: worth(items), items });
}

/** Once an order exists. Google counts a transaction_id once, so a repeat does no harm. */
export function trackPurchase(orderId: string, total: number, items: AnalyticsItem[] = []) {
  trackEvent('purchase', { transaction_id: orderId, currency: 'GBP', value: pounds(Number(total) || 0), items });
}
