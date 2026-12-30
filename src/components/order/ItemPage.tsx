'use client';
import { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Plus, Minus, Check, Loader2, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { useCart } from '@/context/OrderCartContext';
import { getStoreBySlugApi, getPublicMenuApi } from '@/lib/order/api';
import { STORE_SLUG } from '@/lib/order/config';
import { useOrderingPaused } from '@/lib/order/useOrderingPaused';
import { getMinItemPrice, hasRequiredModifiers } from '@/lib/order/pricing';
import { trackViewItem } from '@/lib/order/orderAnalytics';
import { wasOpenedFromMenu } from '@/lib/order/itemNavigation';
import type { Category, MenuItem, ModifierGroup, Modifier, SelectedModifier } from '@/types/order';

type SelectionMap = Record<string, Set<string>>;

// Full-page view of a single menu item — reached via ItemModal's "View full details" link, or
// directly (shareable URL). Mirrors ItemModal.tsx's modifier/pricing logic, just laid out as a
// page. No engagement section — this site doesn't have customerEngagementEnabled wired up yet.
export default function ItemPage({ itemId }: { itemId: string }) {
  const { data: storeData, isLoading: storeLoading } = useQuery({
    queryKey: ['order-store'],
    queryFn: () => getStoreBySlugApi(STORE_SLUG),
    retry: false,
  });
  const storeId = storeData?.data?.id;

  const { data: menuData, isLoading: menuLoading, error } = useQuery({
    queryKey: ['order-menu', storeId],
    queryFn: () => getPublicMenuApi(storeId!),
    enabled: !!storeId,
  });

  let found: { item: MenuItem; categoryName: string } | null = null;
  for (const cat of (menuData?.data as Category[] | undefined) ?? []) {
    const item = cat.subcategories.flatMap(s => s.menuItems).find(i => i.id === itemId);
    if (item) { found = { item, categoryName: cat.name }; break; }
  }

  if (storeLoading || (!!storeId && menuLoading)) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="animate-spin text-accent" size={32} />
      </div>
    );
  }

  if (error || !storeId) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-3 text-primary/60 px-4">
        <AlertCircle size={36} className="text-red-400" />
        <p className="text-center text-sm">
          {!storeId ? 'This store could not be found.' : 'Failed to load this item. Please try again.'}
        </p>
      </div>
    );
  }

  if (!found) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-4 text-primary/60 px-4">
        <p className="text-center text-sm">We couldn&apos;t find that item. It may no longer be on the menu.</p>
        <Link href="/order" className="text-sm font-bold text-white bg-accent hover:bg-accent-dark px-5 py-2.5 rounded-full transition-colors">
          Back to menu
        </Link>
      </div>
    );
  }

  return <ItemDetail key={found.item.id} item={found.item} categoryName={found.categoryName} />;
}

function ItemDetail({ item, categoryName }: { item: MenuItem; categoryName: string }) {
  const router = useRouter();
  const { addItem } = useCart();
  const orderingPaused = useOrderingPaused();
  const basePrice = item.price ?? item.eatInPrice;
  const showFromPrice = basePrice === 0 && hasRequiredModifiers(item);
  const startingPrice = showFromPrice ? getMinItemPrice(item, 'TAKEAWAY') : basePrice;
  const [quantity, setQuantity] = useState(1);
  const [selections, setSelections] = useState<SelectionMap>({});
  const [specialInstructions, setSpecialInstructions] = useState('');
  const [justAdded, setJustAdded] = useState(false);

  // Once per opening, at the price first shown.
  const viewed = useRef('');
  useEffect(() => {
    if (viewed.current === item.id) return;
    viewed.current = item.id;
    trackViewItem(item.id, item.name, startingPrice);
  }, [item.id, item.name, startingPrice]);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (leaveTimer.current) clearTimeout(leaveTimer.current); }, []);

  function backToMenu() {
    if (wasOpenedFromMenu()) router.back();
    else router.push('/order');
  }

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
    if (orderingPaused) return;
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
    leaveTimer.current = setTimeout(backToMenu, 600);
  }

  const modifierTotal = buildSelectedModifiers().reduce((s, m) => s + m.price, 0);
  const lineTotal = (basePrice + modifierTotal) * quantity;

  return (
    <div className="max-w-4xl mx-auto px-4 py-6">
      <button
        onClick={backToMenu}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary/60 hover:text-primary transition-colors mb-4"
      >
        <ArrowLeft size={16} /> Back to menu
      </button>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-10 items-start">
        <div className="md:sticky md:top-6">
          {item.imageUrl ? (
            <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-off-white">
              <Image src={item.imageUrl} alt={item.name} fill className="object-cover" />
            </div>
          ) : (
            <div className="aspect-square w-full rounded-2xl bg-off-white" />
          )}
        </div>

        <div className="min-w-0 space-y-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-primary/50 mb-1">{categoryName}</p>
            <h1 className="text-2xl font-bold text-primary">{item.name}</h1>
            <p className="font-semibold text-lg text-primary mt-2">
              {showFromPrice && <span className="font-medium text-primary/50 text-sm mr-1">From</span>}
              £{startingPrice.toFixed(2)}
            </p>
          </div>

          {item.description && (
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wide text-primary/50 mb-2">About this dish</h2>
              <p className="text-gray-700 text-sm leading-relaxed whitespace-pre-line">{item.description}</p>
            </div>
          )}

          {item.allergens.length > 0 && (
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wide text-primary/50 mb-2">Allergens</h2>
              <div className="flex flex-wrap gap-2">
                {item.allergens.map(a => (
                  <span key={a.id} className="text-xs bg-amber-50 text-amber-700 border border-amber-200 px-2 py-0.5 rounded-full">
                    {a.icon} {a.name}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="bg-white border border-tan rounded-2xl p-4 space-y-5">
            <h2 className="text-base font-bold text-primary">
              {item.modifierGroups.length > 0 ? 'Customize your order' : 'Anything we should know?'}
            </h2>

            {item.modifierGroups.map(group => (
              <ModifierGroupSection
                key={group.id}
                group={group}
                selectedIds={selections[group.id] ?? new Set()}
                onToggle={(mod) => toggleModifier(group, mod)}
              />
            ))}

            <div>
              <label htmlFor="item-page-special-instructions" className="text-xs font-semibold uppercase tracking-wide text-primary/50 block mb-2">
                Special Instructions
              </label>
              <textarea
                id="item-page-special-instructions"
                value={specialInstructions}
                onChange={e => setSpecialInstructions(e.target.value)}
                placeholder="Allergies, preferences…"
                rows={2}
                maxLength={200}
                className="w-full border border-tan rounded-lg px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-accent/40 bg-white text-primary"
              />
            </div>
          </div>

          <div className="sticky bottom-20 md:bottom-4 z-20 bg-off-white border border-tan rounded-2xl p-3 flex items-center gap-3 shadow-lg">
            <div className="flex items-center gap-2 border border-tan rounded-full px-2 py-1 bg-white">
              <button
                onClick={() => setQuantity(q => Math.max(1, q - 1))}
                aria-label="Decrease quantity"
                className="p-1 rounded-full hover:bg-off-white disabled:opacity-40 text-primary"
                disabled={quantity <= 1}
              >
                <Minus size={16} />
              </button>
              <span className="w-5 text-center font-semibold text-sm text-primary">{quantity}</span>
              <button
                onClick={() => setQuantity(q => q + 1)}
                aria-label="Increase quantity"
                className="p-1 rounded-full hover:bg-off-white text-primary"
              >
                <Plus size={16} />
              </button>
            </div>

            <button
              onClick={handleAdd}
              disabled={orderingPaused}
              className={`flex-1 text-white font-semibold py-3 rounded-full transition-colors duration-200 flex items-center px-4 ${
                orderingPaused ? 'bg-primary/30 cursor-not-allowed justify-center' :
                justAdded ? 'bg-green-500 justify-center gap-2' : 'bg-accent hover:bg-accent-dark justify-between'
              }`}
            >
              {orderingPaused ? (
                <span>Ordering unavailable right now</span>
              ) : justAdded ? (
                <>
                  <Check size={18} className="animate-bump" />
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
    </div>
  );
}

function ModifierGroupSection({ group, selectedIds, onToggle }: {
  group: ModifierGroup;
  selectedIds: Set<string>;
  onToggle: (mod: Modifier) => void;
}) {
  return (
    <div>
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
          const selected = selectedIds.has(mod.id);
          return (
            <button
              key={mod.id}
              onClick={() => onToggle(mod)}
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
  );
}
