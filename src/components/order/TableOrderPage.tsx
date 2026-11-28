'use client';
import { useEffect, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  AlertCircle, Loader2, UtensilsCrossed, ShoppingBag,
  Plus, Minus, Trash2, ArrowLeft, X, CheckCircle2, ChevronDown,
} from 'lucide-react';
import { getPublicTableApi, getPublicTablesApi, createTableOrderApi } from '@/lib/order/api';
import { STORE_SLUG } from '@/lib/order/config';
import { OrderCartProvider, useCart } from '@/context/OrderCartContext';
import { useAuth } from '@/context/OrderAuthContext';
import { toInternationalPhone, isValidPhone } from '@/lib/order/phone';
import type { Category, MenuItem, ModifierGroup, Modifier, SelectedModifier, CartItem, TableOrderResult, PublicActiveTable } from '@/types/order';

const ACCENT_COLORS = [
  '#89182E', '#B8860B', '#6B4423', '#2F6B4F', '#8B3A3A',
  '#4A6B7C', '#7A4A6B', '#A67C3D',
];

export default function TableOrderPage({ tableNumber }: { tableNumber: string }) {
  return (
    <OrderCartProvider storeId={`${STORE_SLUG}__table-${tableNumber}`}>
      <TableOrderContent tableNumber={tableNumber} />
    </OrderCartProvider>
  );
}

function TableOrderContent({ tableNumber }: { tableNumber: string }) {
  const router = useRouter();
  const { cart, itemCount, subtotal, tax, total, setOrderType, setTableNumber, updateQuantity, removeItem, clearCart } = useCart();
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const [showCart, setShowCart] = useState(false);
  const [showCheckout, setShowCheckout] = useState(false);
  const [showTablePicker, setShowTablePicker] = useState(false);
  const [placedOrder, setPlacedOrder] = useState<TableOrderResult | null>(null);

  const tableNum = Number(tableNumber);
  const validTableNumber = Number.isInteger(tableNum) && tableNum > 0;

  const { data, isLoading, error } = useQuery({
    queryKey: ['public-table', STORE_SLUG, tableNum],
    queryFn: () => getPublicTableApi(STORE_SLUG, tableNum),
    enabled: validTableNumber,
    retry: false,
  });

  const { data: tablesData } = useQuery({
    queryKey: ['public-tables', STORE_SLUG],
    queryFn: () => getPublicTablesApi(STORE_SLUG),
    enabled: showTablePicker,
  });

  // Always order EAT_IN, tied to this table.
  useEffect(() => {
    if (cart.orderType !== 'EAT_IN') setOrderType('EAT_IN');
    if (cart.tableNumber !== tableNumber) setTableNumber(tableNumber);
  }, [cart.orderType, cart.tableNumber, setOrderType, setTableNumber, tableNumber]);

  if (!validTableNumber) {
    return <FullScreenMessage icon={AlertCircle} message="This QR code link looks invalid. Please ask a member of staff for help." />;
  }

  if (isLoading) {
    return (
      <div className="fixed inset-0 z-50 bg-white flex items-center justify-center">
        <Loader2 className="animate-spin text-accent" size={32} />
      </div>
    );
  }

  if (error || !data?.data) {
    const apiError = error as { response?: { data?: { message?: string } } } | undefined;
    const message = apiError?.response?.data?.message ?? 'This table is not available right now. Please ask a member of staff for help.';
    return <FullScreenMessage icon={AlertCircle} message={message} />;
  }

  const { store, table, menu: categories } = data.data;
  const storeName = store?.name ?? 'Khaleej Mandi House';
  const tableLabel = table.label || `Table ${table.tableNumber}`;

  if (placedOrder) {
    return (
      <ConfirmationScreen
        storeName={storeName}
        tableLabel={tableLabel}
        order={placedOrder}
        onPlaceAnother={() => setPlacedOrder(null)}
      />
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-off-white flex flex-col">
      {/* Header */}
      <header className="flex-shrink-0 bg-white border-b border-tan" style={{ boxShadow: '0 1px 6px rgba(0,0,0,0.06)' }}>
        <div className="px-4 h-16 flex items-center gap-3">
          {store?.logoUrl && (
            <Image
              src={store.logoUrl}
              alt={storeName}
              width={36}
              height={36}
              className="h-9 w-9 rounded-lg object-contain flex-shrink-0 border border-tan bg-off-white"
            />
          )}
          <div className="flex-1 min-w-0">
            <h1 className="font-bold text-primary text-lg leading-tight truncate">
              {storeName}
            </h1>
            <button
              onClick={() => setShowTablePicker(true)}
              className="flex items-center gap-1 text-xs text-primary/50 font-semibold mt-0.5 hover:text-accent transition-colors"
            >
              {tableLabel} · Dine-in order
              <ChevronDown size={12} />
            </button>
          </div>
        </div>
      </header>

      {/* Menu */}
      <div className="flex-1 overflow-y-auto">
        <div className="p-4 space-y-8 pb-24">
          {categories.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-64 text-primary/40 text-sm gap-2">
              <UtensilsCrossed size={28} className="opacity-40" />
              No menu items available right now.
            </div>
          ) : (
            categories.map((cat: Category, catIdx: number) => {
              const accent = cat.colorCode ?? ACCENT_COLORS[catIdx % ACCENT_COLORS.length];
              const visibleSubs = cat.subcategories
                .map(sub => ({ ...sub, menuItems: sub.menuItems.filter(item => item.isAvailable) }))
                .filter(sub => sub.menuItems.length > 0);

              if (visibleSubs.length === 0) return null;

              return (
                <section key={cat.id}>
                  <div className="flex items-center gap-2 mb-4">
                    <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: accent }} />
                    <h2 className="text-sm font-bold tracking-wide" style={{ color: accent }}>{cat.name}</h2>
                  </div>

                  {visibleSubs.map(sub => (
                    <div key={sub.id ?? 'uncat'} className="mb-5">
                      {sub.name !== 'Uncategorized' && (
                        <p className="text-xs font-semibold text-primary/50 uppercase tracking-widest mb-3 pl-1">
                          {sub.name}
                        </p>
                      )}
                      <div className="space-y-1.5">
                        {sub.menuItems.map(item => (
                          <MenuItemRow
                            key={item.id}
                            item={item}
                            accent={accent}
                            onClick={() => setSelectedItem(item)}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </section>
              );
            })
          )}
        </div>
      </div>

      {/* Sticky "view order" bar */}
      {itemCount > 0 && (
        <button
          onClick={() => setShowCart(true)}
          className="flex-shrink-0 mx-4 mb-4 flex items-center justify-between text-white font-bold py-3.5 px-5 rounded-full bg-accent hover:bg-accent-dark transition-colors"
          style={{ paddingBottom: 'calc(0.875rem + env(safe-area-inset-bottom))' }}
        >
          <span className="flex items-center gap-2">
            <span className="bg-white/20 text-xs font-black w-6 h-6 rounded-full flex items-center justify-center">
              {itemCount}
            </span>
            View order
          </span>
          <span>£{total.toFixed(2)}</span>
        </button>
      )}

      {showTablePicker && (
        <TablePickerModal
          currentTableNumber={table.tableNumber}
          tables={tablesData?.data ?? []}
          onClose={() => setShowTablePicker(false)}
          onSelect={(newTableNumber) => {
            setShowTablePicker(false);
            router.push(`/table/${newTableNumber}`);
          }}
        />
      )}

      {selectedItem && (
        <TableItemModal item={selectedItem} onClose={() => setSelectedItem(null)} />
      )}

      {showCart && (
        <CartDrawer
          items={cart.items}
          subtotal={subtotal}
          tax={tax}
          total={total}
          onUpdateQty={updateQuantity}
          onRemove={removeItem}
          onClose={() => setShowCart(false)}
          onCheckout={() => { setShowCart(false); setShowCheckout(true); }}
        />
      )}

      {showCheckout && (
        <CheckoutDrawer
          storeId={store.id}
          tableId={table.id}
          cart={cart}
          subtotal={subtotal}
          tax={tax}
          total={total}
          onClose={() => setShowCheckout(false)}
          onPlaced={(order) => {
            clearCart();
            setShowCheckout(false);
            setPlacedOrder(order);
          }}
        />
      )}
    </div>
  );
}

/* ── Sub-components ──────────────────────────────────────── */

function TablePickerModal({
  currentTableNumber, tables, onClose, onSelect,
}: {
  currentTableNumber: number;
  tables: PublicActiveTable[];
  onClose: () => void;
  onSelect: (tableNumber: number) => void;
}) {
  return (
    <div className="fixed inset-0 z-[60] bg-black/40 flex items-end sm:items-center sm:justify-center" onClick={onClose}>
      <div
        className="bg-white w-full sm:w-96 sm:rounded-2xl rounded-t-2xl max-h-[70vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-tan sticky top-0 bg-white">
          <h2 className="font-bold text-primary">Choose your table</h2>
          <button onClick={onClose} className="text-primary/40 hover:text-primary">
            <X size={20} />
          </button>
        </div>
        <div className="p-3">
          {tables.length === 0 ? (
            <div className="flex items-center justify-center py-10 text-primary/40">
              <Loader2 className="animate-spin" size={20} />
            </div>
          ) : (
            tables.map((t) => {
              const label = t.label || `Table ${t.tableNumber}`;
              const isCurrent = t.tableNumber === currentTableNumber;
              return (
                <button
                  key={t.id}
                  onClick={() => !isCurrent && onSelect(t.tableNumber)}
                  className={`w-full flex items-center justify-between px-4 py-3.5 rounded-xl text-left mb-1 transition-colors ${
                    isCurrent ? 'bg-accent/10 text-accent-dark font-bold' : 'hover:bg-off-white text-primary font-semibold'
                  }`}
                >
                  {label}
                  {isCurrent && <CheckCircle2 size={18} className="text-accent" />}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

function FullScreenMessage({ icon: Icon, message }: { icon: React.ElementType; message: string }) {
  return (
    <div className="fixed inset-0 z-50 bg-white flex flex-col items-center justify-center gap-3 text-primary/60 px-6 text-center">
      <Icon size={36} className="text-red-400" />
      <p className="text-sm max-w-xs">{message}</p>
    </div>
  );
}

function MenuItemRow({ item, accent, onClick }: { item: MenuItem; accent: string; onClick: () => void }) {
  const hasModifiers = item.modifierGroups.length > 0;
  const basePrice = item.price ?? item.eatInPrice;

  return (
    <button
      onClick={onClick}
      className="w-full text-left bg-white rounded-2xl border border-tan/80 flex items-stretch overflow-hidden hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 group"
      style={{ boxShadow: '0 1px 3px rgba(0,0,0,0.06)' }}
    >
      <div className="w-1 self-stretch flex-shrink-0" style={{ backgroundColor: accent }} />

      <div className="flex-1 flex items-center gap-3 pl-3 pr-4 py-4 min-w-0">
        {item.imageUrl ? (
          <Image
            src={item.imageUrl}
            alt={item.name}
            width={56}
            height={56}
            className="w-14 h-14 rounded-xl object-cover flex-shrink-0"
          />
        ) : (
          <div
            className="w-14 h-14 rounded-xl flex-shrink-0 flex items-center justify-center"
            style={{ backgroundColor: `${accent}15` }}
          >
            <UtensilsCrossed size={20} style={{ color: accent, opacity: 0.65 }} />
          </div>
        )}

        <div className="flex-1 min-w-0">
          <p className="font-bold text-primary text-sm leading-snug">{item.name}</p>
          {item.description && (
            <p className="text-xs text-primary/50 mt-1 line-clamp-2 leading-relaxed">{item.description}</p>
          )}
          {hasModifiers && (
            <span
              className="inline-block text-[10px] font-black mt-1.5 px-2 py-0.5 rounded-full tracking-wide"
              style={{ color: accent, backgroundColor: `${accent}18` }}
            >
              CUSTOMISABLE
            </span>
          )}
        </div>

        <div className="flex flex-col items-end justify-between gap-2 self-stretch py-0.5 flex-shrink-0">
          <span className="font-black text-primary text-base tabular-nums">£{basePrice.toFixed(2)}</span>
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center text-white flex-shrink-0 group-hover:scale-110 transition-all duration-200"
            style={{ backgroundColor: accent, boxShadow: `0 4px 12px ${accent}50` }}
          >
            <Plus size={16} strokeWidth={2.5} />
          </div>
        </div>
      </div>
    </button>
  );
}

/**
 * A table-ordering variant of ItemModal: the site-wide `useOrderingPaused()` gate (which checks
 * ORDERING_PAUSED_OVERRIDE / onlineOrderingEnabled for the regular TAKEAWAY/DELIVERY flow) does
 * not apply here — a QR table order is a dine-in customer already seated in the restaurant, a
 * separate concern from whether online collection/delivery ordering is paused.
 */
function TableItemModal({ item, onClose }: { item: MenuItem; onClose: () => void }) {
  const { addItem } = useCart();
  const basePrice = item.price ?? item.eatInPrice;
  const [quantity, setQuantity] = useState(1);
  const [selections, setSelections] = useState<Record<string, Set<string>>>({});
  const [specialInstructions, setSpecialInstructions] = useState('');
  const [justAdded, setJustAdded] = useState(false);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  function toggleModifier(group: ModifierGroup, mod: Modifier) {
    setSelections(prev => {
      const current = new Set(prev[group.id] ?? []);
      if (current.has(mod.id)) {
        current.delete(mod.id);
      } else {
        if (!group.isMultiple) current.clear();
        current.add(mod.id);
      }
      return { ...prev, [group.id]: current };
    });
  }

  function isValid(): boolean {
    return item.modifierGroups
      .filter(g => g.isRequired)
      .every(g => (selections[g.id]?.size ?? 0) > 0);
  }

  function buildSelectedModifiers(): SelectedModifier[] {
    const result: SelectedModifier[] = [];
    for (const group of item.modifierGroups) {
      for (const mod of group.modifiers) {
        if (selections[group.id]?.has(mod.id)) {
          result.push({
            modifierId: mod.id,
            modifierName: mod.name,
            modifierGroupId: group.id,
            modifierGroupName: group.name,
            price: mod.price,
          });
        }
      }
    }
    return result;
  }

  function handleAdd() {
    if (!isValid() || justAdded) {
      if (!isValid()) toast.error('Please complete all required options.');
      return;
    }
    addItem({
      menuItemId: item.id,
      name: item.name,
      imageUrl: item.imageUrl,
      basePrice,
      taxRate: item.taxRate,
      quantity,
      selectedModifiers: buildSelectedModifiers(),
      specialInstructions: specialInstructions.trim() || undefined,
    });
    toast.success(`${item.name} added to order`);
    setJustAdded(true);
    setTimeout(onClose, 380);
  }

  const modifierTotal = buildSelectedModifiers().reduce((s, m) => s + m.price, 0);
  const lineTotal = (basePrice + modifierTotal) * quantity;

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />

      <div className="relative w-full sm:max-w-lg bg-off-white rounded-t-2xl sm:rounded-2xl max-h-[90vh] flex flex-col shadow-2xl">
        {item.imageUrl && (
          <div className="relative h-48 w-full overflow-hidden rounded-t-2xl flex-shrink-0">
            <Image src={item.imageUrl} alt={item.name} fill className="object-cover" />
          </div>
        )}

        <div className="flex items-start justify-between p-5 flex-shrink-0">
          <div className="flex-1 min-w-0 pr-4">
            <h2 className="text-xl font-bold text-primary">{item.name}</h2>
            {item.description && (
              <p className="text-gray-700 text-sm mt-1">{item.description}</p>
            )}
            <p className="font-semibold text-primary mt-1">£{basePrice.toFixed(2)}</p>
          </div>
          <button onClick={onClose} className="p-1 rounded-full hover:bg-white/60 transition-colors flex-shrink-0 text-primary">
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 pb-2 space-y-6">
          {item.allergens.length > 0 && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-primary/50 mb-2">Allergens</p>
              <div className="flex flex-wrap gap-2">
                {item.allergens.map(a => (
                  <span key={a.id} className="text-xs bg-amber-50 text-amber-700 border border-amber-200 px-2 py-0.5 rounded-full">
                    {a.icon} {a.name}
                  </span>
                ))}
              </div>
            </div>
          )}

          {item.modifierGroups.map(group => (
            <div key={group.id}>
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm font-semibold text-primary">{group.name}</p>
                <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                  group.isRequired ? 'bg-red-50 text-red-600' : 'bg-off-white text-primary/50'
                }`}>
                  {group.isRequired ? 'Required' : 'Optional'}
                </span>
              </div>
              <div className="space-y-2">
                {group.modifiers.map(mod => {
                  const selected = selections[group.id]?.has(mod.id) ?? false;
                  return (
                    <button
                      key={mod.id}
                      onClick={() => toggleModifier(group, mod)}
                      className={`w-full flex items-center justify-between text-sm px-3 py-2.5 rounded-lg border transition-colors ${
                        selected
                          ? 'border-accent bg-accent/10 text-accent-dark'
                          : 'border-tan bg-white text-primary hover:border-primary/30'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <div className={`w-4 h-4 rounded-full border-2 flex-shrink-0 flex items-center justify-center ${
                          selected ? 'border-accent bg-accent' : 'border-tan'
                        }`}>
                          {selected && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                        </div>
                        <span>{mod.name}</span>
                      </div>
                      {mod.price > 0 && (
                        <span className="text-primary/60">+£{mod.price.toFixed(2)}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          <div>
            <label className="text-xs font-semibold uppercase tracking-wide text-primary/50 block mb-2">
              Special Instructions
            </label>
            <textarea
              value={specialInstructions}
              onChange={e => setSpecialInstructions(e.target.value)}
              placeholder="Allergies, preferences…"
              rows={2}
              maxLength={200}
              className="w-full border border-tan rounded-lg px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-accent/40 bg-white text-primary"
            />
          </div>
        </div>

        <div className="p-5 border-t border-tan flex-shrink-0 flex items-center gap-3">
          <div className="flex items-center gap-2 border border-tan rounded-full px-2 py-1 bg-white">
            <button
              onClick={() => setQuantity(q => Math.max(1, q - 1))}
              className="p-1 rounded-full hover:bg-off-white disabled:opacity-40 text-primary"
              disabled={quantity <= 1}
            >
              <Minus size={16} />
            </button>
            <span className="w-5 text-center font-semibold text-sm text-primary">{quantity}</span>
            <button
              onClick={() => setQuantity(q => q + 1)}
              className="p-1 rounded-full hover:bg-off-white text-primary"
            >
              <Plus size={16} />
            </button>
          </div>

          <button
            onClick={handleAdd}
            className={`flex-1 text-white font-semibold py-3 rounded-full transition-colors duration-200 flex items-center px-4 ${
              justAdded ? 'bg-green-500 justify-center gap-2' : 'bg-accent hover:bg-accent-dark justify-between'
            }`}
          >
            {justAdded ? (
              <>
                <CheckCircle2 size={18} />
                <span>Added to order</span>
              </>
            ) : (
              <>
                <span>Add to order</span>
                <span>£{lineTotal.toFixed(2)}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

function CartDrawer({
  items, subtotal, tax, total, onUpdateQty, onRemove, onClose, onCheckout,
}: {
  items: CartItem[];
  subtotal: number;
  tax: number;
  total: number;
  onUpdateQty: (cartItemId: string, quantity: number) => void;
  onRemove: (cartItemId: string) => void;
  onClose: () => void;
  onCheckout: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />

      <div className="relative w-full sm:max-w-lg bg-white rounded-t-2xl max-h-[85vh] flex flex-col shadow-2xl">
        <div className="flex items-center justify-between p-5 border-b border-tan flex-shrink-0">
          <h2 className="text-lg font-bold text-primary">Your Order</h2>
          <button onClick={onClose} className="p-1 rounded-full hover:bg-off-white transition-colors">
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {items.map(item => (
            <div key={item.cartItemId} className="bg-off-white rounded-xl p-3">
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-primary leading-snug">{item.name}</p>
                  {item.selectedModifiers.length > 0 && (
                    <p className="text-xs text-primary/50 mt-0.5 line-clamp-1">
                      {item.selectedModifiers.map(m => m.modifierName).join(', ')}
                    </p>
                  )}
                  {item.specialInstructions && (
                    <p className="text-xs text-primary/50 mt-0.5 italic line-clamp-1">
                      &ldquo;{item.specialInstructions}&rdquo;
                    </p>
                  )}
                </div>
                <p className="text-sm font-bold text-primary flex-shrink-0 tabular-nums">
                  £{item.totalPrice.toFixed(2)}
                </p>
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1 bg-white border border-tan rounded-full px-1.5 py-0.5">
                  <button
                    onClick={() => onUpdateQty(item.cartItemId, item.quantity - 1)}
                    className="w-6 h-6 flex items-center justify-center rounded-full hover:bg-off-white transition-colors"
                  >
                    <Minus size={12} />
                  </button>
                  <span className="text-xs font-bold w-4 text-center tabular-nums">{item.quantity}</span>
                  <button
                    onClick={() => onUpdateQty(item.cartItemId, item.quantity + 1)}
                    className="w-6 h-6 flex items-center justify-center rounded-full hover:bg-off-white transition-colors"
                  >
                    <Plus size={12} />
                  </button>
                </div>
                <button
                  onClick={() => onRemove(item.cartItemId)}
                  aria-label="Remove"
                  className="p-1 text-primary/30 hover:text-red-400 transition-colors"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="border-t border-tan p-4 flex-shrink-0" style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))' }}>
          <div className="space-y-1.5 mb-4">
            <div className="flex justify-between text-sm text-primary/50">
              <span>Subtotal</span>
              <span className="font-medium text-primary">£{subtotal.toFixed(2)}</span>
            </div>
            {tax > 0 && (
              <div className="flex justify-between text-sm text-primary/50">
                <span>Tax</span>
                <span className="font-medium text-primary">£{tax.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between font-bold text-primary pt-2 border-t border-tan">
              <span>Total</span>
              <span>£{total.toFixed(2)}</span>
            </div>
          </div>
          <button
            onClick={onCheckout}
            disabled={items.length === 0}
            className="w-full text-white font-bold py-3.5 rounded-full bg-accent hover:bg-accent-dark transition-colors disabled:opacity-50"
          >
            Place Order
          </button>
        </div>
      </div>
    </div>
  );
}

function CheckoutDrawer({
  storeId, tableId, cart, subtotal, tax, total, onClose, onPlaced,
}: {
  storeId: string;
  tableId: string;
  cart: { items: CartItem[]; tableNumber?: string };
  subtotal: number;
  tax: number;
  total: number;
  onClose: () => void;
  onPlaced: (order: TableOrderResult) => void;
}) {
  const { session } = useAuth();
  const [name, setName] = useState(session?.user.name ?? '');
  const [phone, setPhone] = useState(session?.user.phone ?? '');
  const [guestCount, setGuestCount] = useState('');
  const [notes, setNotes] = useState('');
  const [placing, setPlacing] = useState(false);

  // Session loads asynchronously after mount — fill in once available.
  useEffect(() => {
    if (!session) return;
    setName(prev => prev || session.user.name);
    if (session.user.phone) setPhone(prev => prev || session.user.phone!);
  }, [session]);

  async function handlePlaceOrder() {
    if (placing) return;
    if (phone.trim() && !isValidPhone(phone)) {
      toast.error('Please enter a valid phone number, e.g. 07700 900000.');
      return;
    }
    setPlacing(true);
    try {
      const res = await createTableOrderApi({
        storeId,
        tableId,
        items: cart.items.map(item => ({
          menuItemId: item.menuItemId,
          quantity: item.quantity,
          notes: item.specialInstructions,
          modifiers: item.selectedModifiers.map(m => ({ modifierId: m.modifierId })),
        })),
        guestCount: guestCount ? parseInt(guestCount, 10) : undefined,
        customer: (name.trim() || phone.trim()) ? {
          name: name.trim() || undefined,
          phone: phone.trim() ? toInternationalPhone(phone) : undefined,
        } : undefined,
        notes: notes.trim() || undefined,
      });

      const order = res.data;
      toast.success('Order sent to the kitchen!');
      onPlaced(order);
    } catch (err) {
      const apiError = err as { response?: { data?: { message?: string } } };
      toast.error(apiError?.response?.data?.message ?? 'Could not place your order. Please try again.');
    } finally {
      setPlacing(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />

      <div className="relative w-full sm:max-w-lg bg-white rounded-t-2xl max-h-[90vh] flex flex-col shadow-2xl">
        <div className="flex items-center gap-2 p-5 border-b border-tan flex-shrink-0">
          <button onClick={onClose} className="p-1 rounded-full hover:bg-off-white transition-colors">
            <ArrowLeft size={20} />
          </button>
          <h2 className="text-lg font-bold text-primary">Almost there</h2>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          <div>
            <label className="text-xs font-semibold uppercase tracking-wide text-primary/50 block mb-2">
              Number of guests
            </label>
            <input
              type="number"
              min={1}
              placeholder="e.g. 2"
              value={guestCount}
              onChange={e => setGuestCount(e.target.value)}
              className="w-full border border-tan rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-accent/40"
            />
          </div>

          <div>
            <label className="text-xs font-semibold uppercase tracking-wide text-primary/50 block mb-2">
              Your name <span className="text-primary/30 font-normal">(optional)</span>
            </label>
            <input
              type="text"
              name="name"
              autoComplete="name"
              placeholder="e.g. John"
              value={name}
              onChange={e => setName(e.target.value)}
              className="w-full border border-tan rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-accent/40"
            />
          </div>

          <div>
            <label className="text-xs font-semibold uppercase tracking-wide text-primary/50 block mb-2">
              Phone number <span className="text-primary/30 font-normal">(optional — to track your order)</span>
            </label>
            <input
              type="tel"
              name="phone"
              autoComplete="tel"
              placeholder="Phone number"
              value={phone}
              onChange={e => setPhone(e.target.value)}
              className="w-full border border-tan rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-accent/40"
            />
          </div>

          <div>
            <label className="text-xs font-semibold uppercase tracking-wide text-primary/50 block mb-2">
              Notes for the kitchen <span className="text-primary/30 font-normal">(optional)</span>
            </label>
            <textarea
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Allergies, special requests…"
              rows={2}
              maxLength={200}
              className="w-full border border-tan rounded-lg px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-accent/40"
            />
          </div>

          <div className="space-y-1.5 pt-2 border-t border-tan">
            <div className="flex justify-between text-sm text-primary/50">
              <span>Subtotal</span>
              <span className="font-medium text-primary">£{subtotal.toFixed(2)}</span>
            </div>
            {tax > 0 && (
              <div className="flex justify-between text-sm text-primary/50">
                <span>Tax</span>
                <span className="font-medium text-primary">£{tax.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between font-bold text-primary pt-2 border-t border-tan">
              <span>Total</span>
              <span>£{total.toFixed(2)}</span>
            </div>
          </div>
        </div>

        <div className="border-t border-tan p-4 flex-shrink-0" style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))' }}>
          <button
            onClick={handlePlaceOrder}
            disabled={placing || cart.items.length === 0}
            className="w-full flex items-center justify-center gap-2 text-white font-bold py-3.5 rounded-full bg-accent hover:bg-accent-dark transition-colors disabled:opacity-50"
          >
            {placing && <Loader2 size={16} className="animate-spin" />}
            Send order to kitchen
          </button>
        </div>
      </div>
    </div>
  );
}

function ConfirmationScreen({
  storeName, tableLabel, order, onPlaceAnother,
}: {
  storeName: string;
  tableLabel: string;
  order: TableOrderResult;
  onPlaceAnother: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 bg-off-white flex flex-col">
      <div className="flex-1 overflow-y-auto flex flex-col items-center px-6 py-12 text-center">
        <div className="w-20 h-20 rounded-full bg-green-50 flex items-center justify-center mb-4">
          <CheckCircle2 size={40} className="text-green-500" />
        </div>
        <h1 className="text-xl font-bold text-primary mb-1">Order sent!</h1>
        <p className="text-sm text-primary/50 mb-6">
          {storeName} has received your order for {tableLabel}.
        </p>

        <div className="w-full max-w-sm bg-white rounded-2xl border border-tan p-4 text-left" style={{ boxShadow: '0 1px 3px rgba(0,0,0,0.06)' }}>
          <div className="space-y-2 mb-3">
            {order.items.map(item => (
              <div key={item.id} className="flex justify-between text-sm">
                <span className="text-primary">
                  {item.quantity} × {item.menuItem?.name ?? 'Item'}
                  {item.selectedModifiers && item.selectedModifiers.length > 0 && (
                    <span className="text-primary/50"> ({item.selectedModifiers.map(m => m.modifierName).join(', ')})</span>
                  )}
                </span>
                <span className="font-semibold text-primary tabular-nums">
                  £{Number(item.priceAtTime).toFixed(2)}
                </span>
              </div>
            ))}
          </div>
          <div className="flex justify-between font-bold text-primary pt-3 border-t border-tan">
            <span>Total</span>
            <span>£{order.total.toFixed(2)}</span>
          </div>
        </div>

        <p className="text-xs text-primary/40 mt-4">
          A member of staff will bring your order to your table shortly.
        </p>
      </div>

      <div className="border-t border-tan p-4 flex-shrink-0" style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))' }}>
        <button
          onClick={onPlaceAnother}
          className="w-full flex items-center justify-center gap-2 text-white font-bold py-3.5 rounded-full bg-accent hover:bg-accent-dark transition-colors"
        >
          <ShoppingBag size={16} />
          Order something else
        </button>
      </div>
    </div>
  );
}
