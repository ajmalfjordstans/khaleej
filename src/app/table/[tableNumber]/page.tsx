import TableOrderPage from '@/components/order/TableOrderPage';

export default async function TableRoute({
  params,
}: {
  params: Promise<{ tableNumber: string }>;
}) {
  const { tableNumber } = await params;
  return <TableOrderPage tableNumber={tableNumber} />;
}
