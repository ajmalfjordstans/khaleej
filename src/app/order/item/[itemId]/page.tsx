import ItemPage from '@/components/order/ItemPage';

export default async function OrderItemPage({ params }: { params: Promise<{ itemId: string }> }) {
  const { itemId } = await params;
  return <ItemPage itemId={itemId} />;
}
