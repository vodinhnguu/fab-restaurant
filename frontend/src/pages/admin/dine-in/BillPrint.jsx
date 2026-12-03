import { useQuery } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { Printer, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { groupByGuest, mergeBillItems } from '../../../components/dine-in/bill';
import Button from '../../../components/ui/Button';
import { ErrorState, Spinner } from '../../../components/ui/Feedback';
import { formatKg, formatPrice } from '../../../lib/format';
import { useDocumentTitle, useInfo } from '../../../lib/hooks';
import { dineInApi } from '../../../services';

const PRINT_CSS = '@media print { @page { size: 80mm auto; margin: 3mm; } body { background: #fff !important; } .page-break { page-break-before: always; } }';

const Line = () => <div className="my-2 border-t border-dashed border-black" />;
const Row = ({ label, value, bold }) => (
  <div className={`flex justify-between gap-2 ${bold ? 'font-bold' : ''}`}><span>{label}</span><span className="text-right">{value}</span></div>
);

export default function BillPrint() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const guestFilter = searchParams.get('guest');
  const { data: info } = useInfo();
  const { data: order, isLoading, error, refetch } = useQuery({ queryKey: ['dine-in', 'bill', id], queryFn: () => dineInApi.bill(id) });
  useDocumentTitle(order ? `Bill bàn ${order.table?.code}` : 'In bill');

  const printed = useRef(false);
  useEffect(() => {
    if (!order || !info || printed.current) return;
    printed.current = true;
    dineInApi.markPrinted(order.id).catch(() => {});
    setTimeout(() => window.print(), 300);
  }, [order, info]);

  if (isLoading) return <Spinner className="py-32" />;
  if (error) return <ErrorState error={error} onRetry={refetch} />;

  const isSplit = order.splitBilling && order.items.some((i) => i.guestLabel);
  const guests = isSplit ? groupByGuest(order.items) : null;

  // In bill riêng 1 khách (qua query ?guest=...)
  if (guestFilter != null) {
    const group = guests?.find((g) => g.label === guestFilter) ?? {
      label: guestFilter,
      items: order.items.filter((i) => i.status !== 'CANCELLED' && (i.guestLabel ?? null) === (guestFilter || null)),
      total: 0,
    };
    if (group.items.length === 0) {
      return <ErrorState error={{ message: `Không tìm thấy bill của "${guestFilter}"` }} onRetry={refetch} />;
    }
    if (!group.total) group.total = group.items.reduce((s, i) => s + (i.weight != null ? Math.round(i.price * i.weight) : i.price * i.quantity), 0);
    return (
      <div className="min-h-screen bg-slate-100 py-6 print:py-0">
        <style>{PRINT_CSS}</style>
        <div className="mx-auto mb-4 flex w-[80mm] gap-2 print:hidden">
          <Button className="flex-1" onClick={() => window.print()}><Printer className="h-4 w-4" /> In lại</Button>
          <Button variant="outline" onClick={() => window.close()}><X className="h-4 w-4" /> Đóng</Button>
        </div>
        <OneBill order={order} info={info} items={group.items} total={group.total} guestLabel={group.label} />
      </div>
    );
  }

  // In tất cả bill riêng (mỗi khách 1 tờ, page-break)
  if (isSplit && guests) {
    return (
      <div className="min-h-screen bg-slate-100 py-6 print:py-0">
        <style>{PRINT_CSS}</style>
        <div className="mx-auto mb-4 flex w-[80mm] gap-2 print:hidden">
          <Button className="flex-1" onClick={() => window.print()}><Printer className="h-4 w-4" /> In tất cả ({guests.length} bill)</Button>
          <Button variant="outline" onClick={() => window.close()}><X className="h-4 w-4" /> Đóng</Button>
        </div>
        {guests.map((g, idx) => (
          <div key={g.label ?? '_shared'} className={idx > 0 ? 'page-break' : ''}>
            <OneBill order={order} info={info} items={g.items} total={g.total} guestLabel={g.label} billIndex={idx + 1} billCount={guests.length} />
          </div>
        ))}
      </div>
    );
  }

  // Bill tổng (mặc định)
  const lines = mergeBillItems(order.items);
  const paid = order.paymentStatus === 'PAID';
  return (
    <div className="min-h-screen bg-slate-100 py-6 print:py-0">
      <style>{PRINT_CSS}</style>
      <div className="mx-auto mb-4 flex w-[80mm] gap-2 print:hidden">
        <Button className="flex-1" onClick={() => window.print()}><Printer className="h-4 w-4" /> In lại</Button>
        <Button variant="outline" onClick={() => window.close()}><X className="h-4 w-4" /> Đóng</Button>
      </div>
      <div className="mx-auto w-[80mm] bg-white p-4 font-mono text-[12px] leading-snug text-black shadow print:w-full print:p-0 print:shadow-none">
        <BillHeader info={info} />
        <Line />
        <p className="text-center text-sm font-bold">{paid ? 'HÓA ĐƠN (ĐÃ THANH TOÁN)' : 'PHIẾU THANH TOÁN'}</p>
        <BillMeta order={order} />
        <Line />
        <ItemsTable lines={lines} />
        <Line />
        <BillTotals order={order} total={order.total} />
        <QrSection info={info} order={order} amount={order.total} />
        <Line />
        <p className="text-center">Cảm ơn quý khách! Hẹn gặp lại.</p>
      </div>
    </div>
  );
}

function OneBill({ order, info, items, total, guestLabel, billIndex, billCount }) {
  const lines = mergeBillItems(items);
  const paid = order.paymentStatus === 'PAID';
  return (
    <div className="mx-auto w-[80mm] bg-white p-4 font-mono text-[12px] leading-snug text-black shadow print:w-full print:p-0 print:shadow-none mb-6 print:mb-0">
      <BillHeader info={info} />
      <Line />
      <p className="text-center text-sm font-bold">{paid ? 'HÓA ĐƠN (ĐÃ THANH TOÁN)' : 'PHIẾU THANH TOÁN'}</p>
      {guestLabel != null && (
        <p className="text-center font-bold mt-1">
          {guestLabel || 'Chung'}{billCount ? ` (${billIndex}/${billCount})` : ''}
        </p>
      )}
      <BillMeta order={order} />
      <Line />
      <ItemsTable lines={lines} />
      <Line />
      <BillTotals order={order} total={total} label={guestLabel != null ? `Tổng ${guestLabel || 'chung'}` : undefined} />
      <QrSection info={info} order={order} amount={total} />
      <Line />
      <p className="text-center">Cảm ơn quý khách! Hẹn gặp lại.</p>
    </div>
  );
}

function BillHeader({ info }) {
  return (
    <div className="text-center">
      <p className="text-base font-bold uppercase">{info?.name ?? 'Ngưu Quán'}</p>
      {info?.address && <p>{info.address}</p>}
      {info?.phone && <p>ĐT: {info.phone}</p>}
    </div>
  );
}

function BillMeta({ order }) {
  return (
    <div className="mt-2 space-y-0.5">
      <Row label="Bàn:" value={`${order.table?.code} (${order.table?.area})`} />
      <Row label="Mã đơn:" value={order.code} />
      <Row label="Giờ vào:" value={dayjs(order.createdAt).format('HH:mm DD/MM/YYYY')} />
      <Row label="Giờ in:" value={dayjs().format('HH:mm DD/MM/YYYY')} />
      {order.staff && <Row label="Phục vụ:" value={order.staff.name} />}
    </div>
  );
}

function ItemsTable({ lines }) {
  return (
    <>
      <div className="flex justify-between font-bold"><span>Món</span><span>Thành tiền</span></div>
      <div className="mt-1 space-y-1.5">
        {lines.map((l) => (
          <div key={l.key}>
            <p>{l.name}</p>
            <div className="flex justify-between pl-3">
              <span>
                {l.byWeight
                  ? l.weight != null
                    ? `${formatKg(l.weight)} x ${l.price.toLocaleString('vi-VN')}/kg${l.weighing ? ' (tạm, chưa cân)' : ''}`
                    : 'Chưa cân'
                  : `${l.quantity} x ${l.price.toLocaleString('vi-VN')}`}
              </span>
              <span>{l.byWeight && l.weight == null ? '—' : l.amount.toLocaleString('vi-VN')}</span>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function BillTotals({ order, total, label }) {
  return (
    <div className="space-y-0.5">
      {!label && order.subtotal !== total && <Row label="Tạm tính:" value={formatPrice(order.subtotal)} />}
      {!label && order.discount > 0 && <Row label="Giảm giá:" value={`-${formatPrice(order.discount)}`} />}
      <div className="text-sm"><Row label={`${label ?? 'TỔNG CỘNG'}:`} value={formatPrice(total)} bold /></div>
    </div>
  );
}

function QrSection({ info, order, amount }) {
  if (!info?.banking?.bankId || !info?.banking?.accountNo) return null;
  return (
    <>
      <Line />
      <p className="text-center font-bold">Chuyển khoản ngân hàng</p>
      <div className="mt-1 flex justify-center">
        <img
          src={`https://img.vietqr.io/image/${info.banking.bankId}-${info.banking.accountNo}-compact.png?amount=${amount}&addInfo=${encodeURIComponent(order.code)}`}
          alt="QR chuyển khoản"
          className="h-40 w-40"
        />
      </div>
      <div className="mt-1 space-y-0.5 text-center text-[11px]">
        <p>{info.banking.accountName}</p>
        <p>{info.banking.accountNo} · {info.banking.bankId}</p>
        <p>Nội dung: {order.code}</p>
      </div>
    </>
  );
}
