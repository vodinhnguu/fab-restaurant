import { useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, BarChart3, Minus, PieChart, TrendingUp } from 'lucide-react';
import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart as RechartsPie, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import PageHeader from '../../components/PageHeader';
import { Spinner } from '../../components/ui/Feedback';
import { Select } from '../../components/ui/Form';
import { formatCompactPrice, formatPrice } from '../../lib/format';
import { useDocumentTitle } from '../../lib/hooks';
import { statsApi } from '../../services';

const CHANNEL_COLORS = { DELIVERY: '#0ea5e9', PICKUP: '#8b5cf6', DINE_IN: '#f97316' };
const CHANNEL_LABELS = { DELIVERY: 'Giao hàng', PICKUP: 'Đến lấy', DINE_IN: 'Tại quán' };

function Card({ children, className = '' }) {
  return <div className={`card p-5 ${className}`}>{children}</div>;
}

function TrendIndicator({ current, previous }) {
  if (!previous) return null;
  const pct = Math.round(((current - previous) / previous) * 100);
  if (pct === 0) return <span className="inline-flex items-center gap-1 text-xs text-slate-400"><Minus className="h-3 w-3" /> 0%</span>;
  const up = pct > 0;
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-medium ${up ? 'text-emerald-600' : 'text-red-500'}`}>
      {up ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />}
      {up ? '+' : ''}{pct}%
    </span>
  );
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
      <p className="font-medium text-slate-800">{label}</p>
      {payload.map((p) => (
        <p key={p.dataKey} className="text-slate-600">{p.name}: <b>{formatPrice(p.value)}</b></p>
      ))}
    </div>
  );
}

export default function Reports() {
  useDocumentTitle('Quản trị - Báo cáo');
  const [days, setDays] = useState(30);

  const { data, isLoading } = useQuery({
    queryKey: ['stats', days],
    queryFn: () => statsApi.overview(days),
  });

  const { data: prevData } = useQuery({
    queryKey: ['stats', days * 2],
    queryFn: () => statsApi.overview(days * 2),
  });

  if (isLoading) return <Spinner className="py-32" />;

  const prevRevenue = prevData ? prevData.totalRevenue - data.totalRevenue : null;
  const prevOrders = prevData ? prevData.completedOrders - data.completedOrders : null;
  const avgOrder = data.completedOrders ? Math.round(data.totalRevenue / data.completedOrders) : 0;
  const prevAvg = prevOrders ? Math.round(prevRevenue / prevOrders) : null;

  const channelData = data.revenueByType
    .filter((t) => t.revenue > 0)
    .map((t) => ({ name: CHANNEL_LABELS[t.type] || t.type, value: t.revenue, type: t.type, orders: t.orders }));

  const chartData = data.revenueByDay.map((d) => ({
    label: d.day.slice(8, 10) + '/' + d.day.slice(5, 7),
    revenue: d.revenue,
    orders: d.orders,
  }));

  const statusData = data.ordersByStatus.map((s) => ({
    name: s.status === 'COMPLETED' ? 'Hoàn thành' : s.status === 'CANCELLED' ? 'Đã hủy' : s.status === 'PENDING' ? 'Chờ xác nhận' : s.status === 'CONFIRMED' ? 'Đã xác nhận' : s.status === 'PREPARING' ? 'Đang chuẩn bị' : s.status === 'DELIVERING' ? 'Đang giao' : s.status,
    value: s.count,
    color: s.status === 'COMPLETED' ? '#10b981' : s.status === 'CANCELLED' ? '#ef4444' : s.status === 'PENDING' ? '#f59e0b' : '#6366f1',
  }));

  return (
    <>
      <PageHeader
        title="Báo cáo doanh thu"
        subtitle="Phân tích chi tiết tình hình kinh doanh"
        actions={
          <Select value={days} onChange={(e) => setDays(Number(e.target.value))} className="w-44">
            <option value={7}>7 ngày qua</option>
            <option value={30}>30 ngày qua</option>
            <option value={90}>3 tháng qua</option>
            <option value={365}>1 năm qua</option>
          </Select>
        }
      />

      {/* Tổng quan nhanh */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <p className="text-sm text-slate-500">Tổng doanh thu</p>
          <p className="mt-1 text-2xl font-bold">{formatCompactPrice(data.totalRevenue)}</p>
          <p className="mt-0.5 text-xs text-slate-400">{formatPrice(data.totalRevenue)}</p>
          <div className="mt-2"><TrendIndicator current={data.totalRevenue} previous={prevRevenue} /></div>
        </Card>
        <Card>
          <p className="text-sm text-slate-500">Đơn hoàn thành</p>
          <p className="mt-1 text-2xl font-bold">{data.completedOrders}</p>
          <p className="mt-0.5 text-xs text-slate-400">trong {days} ngày</p>
          <div className="mt-2"><TrendIndicator current={data.completedOrders} previous={prevOrders} /></div>
        </Card>
        <Card>
          <p className="text-sm text-slate-500">Giá trị trung bình / đơn</p>
          <p className="mt-1 text-2xl font-bold">{formatPrice(avgOrder)}</p>
          <div className="mt-2"><TrendIndicator current={avgOrder} previous={prevAvg} /></div>
        </Card>
        <Card>
          <p className="text-sm text-slate-500">Tổng đơn hàng</p>
          <p className="mt-1 text-2xl font-bold">{data.orderCount}</p>
          <p className="mt-0.5 text-xs text-slate-400">bao gồm cả đơn chưa hoàn thành</p>
        </Card>
      </div>

      {/* Biểu đồ doanh thu theo ngày */}
      <Card className="mt-6">
        <div className="mb-4 flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-ocean-600" />
          <h3 className="font-semibold">Doanh thu theo ngày</h3>
        </div>
        <ResponsiveContainer width="100%" height={320}>
          <BarChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="label" tick={{ fontSize: 12 }} interval={Math.max(0, Math.floor(chartData.length / 15))} />
            <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => v >= 1e6 ? `${(v / 1e6).toFixed(0)}tr` : v >= 1e3 ? `${Math.round(v / 1e3)}k` : v} />
            <Tooltip content={<ChartTooltip />} />
            <Bar dataKey="revenue" name="Doanh thu" fill="#1f7aa3" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {/* Doanh thu theo kênh bán */}
        <Card>
          <div className="mb-4 flex items-center gap-2">
            <PieChart className="h-5 w-5 text-ocean-600" />
            <h3 className="font-semibold">Doanh thu theo kênh bán</h3>
          </div>
          {channelData.length > 0 ? (
            <>
              <ResponsiveContainer width="100%" height={240}>
                <RechartsPie>
                  <Pie data={channelData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={90} label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
                    {channelData.map((entry) => (
                      <Cell key={entry.type} fill={CHANNEL_COLORS[entry.type] || '#94a3b8'} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v) => formatPrice(v)} />
                </RechartsPie>
              </ResponsiveContainer>
              <div className="mt-4 space-y-2">
                {channelData.map((c) => (
                  <div key={c.type} className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <span className="h-3 w-3 rounded-full" style={{ backgroundColor: CHANNEL_COLORS[c.type] }} />
                      <span>{c.name}</span>
                    </div>
                    <span className="font-medium">{formatPrice(c.value)} · {c.orders} đơn</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p className="py-10 text-center text-sm text-slate-400">Chưa có dữ liệu</p>
          )}
        </Card>

        {/* Món bán chạy */}
        <Card>
          <div className="mb-4 flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-ocean-600" />
            <h3 className="font-semibold">Top 5 món bán chạy</h3>
          </div>
          {data.topDishes.length > 0 ? (
            <div className="space-y-3">
              {data.topDishes.map((d, i) => {
                const max = data.topDishes[0].quantity;
                return (
                  <div key={d.dishId}>
                    <div className="flex items-center justify-between text-sm">
                      <span className="flex items-center gap-2">
                        <span className="grid h-6 w-6 place-items-center rounded-full bg-ocean-100 text-xs font-bold text-ocean-700">{i + 1}</span>
                        <span className="font-medium">{d.name}</span>
                      </span>
                      <span className="text-slate-500">{d.quantity} phần</span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-coral-500 transition-all" style={{ width: `${(d.quantity / max) * 100}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="py-10 text-center text-sm text-slate-400">Chưa có dữ liệu</p>
          )}
        </Card>
      </div>

      {/* Phân bố trạng thái đơn hàng */}
      <Card className="mt-6">
        <div className="mb-4 flex items-center gap-2">
          <PieChart className="h-5 w-5 text-ocean-600" />
          <h3 className="font-semibold">Phân bố trạng thái đơn hàng</h3>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {statusData.map((s) => (
            <div key={s.name} className="flex items-center gap-3 rounded-xl border border-slate-100 p-4">
              <span className="h-4 w-4 rounded-full" style={{ backgroundColor: s.color }} />
              <div>
                <p className="text-sm text-slate-500">{s.name}</p>
                <p className="text-xl font-bold">{s.value}</p>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}
