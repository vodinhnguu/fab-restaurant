// Dời đơn hàng mẫu về gần ngày hiện tại để trang Tổng quan luôn có số liệu.
// Không xóa, không tạo đơn mới — chỉ cập nhật createdAt / updatedAt.
// Chạy: npm --prefix backend run db:refresh-orders
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const DAY = 24 * 3600 * 1000;

async function main() {
  const orders = await prisma.order.findMany({
    orderBy: { createdAt: 'asc' },
    select: { id: true, createdAt: true, status: true },
  });

  if (!orders.length) {
    console.log('Không có đơn nào.');
    return;
  }

  const now = Date.now();
  const totalDays = 30;

  // Rải đều đơn trong 30 ngày gần nhất, đảm bảo hôm nay cũng có đơn
  for (let i = 0; i < orders.length; i++) {
    const daysAgo = Math.floor((i / orders.length) * totalDays);
    const newDate = new Date(now - daysAgo * DAY + Math.random() * DAY * 0.8);
    const updateData = { createdAt: newDate, updatedAt: newDate };

    await prisma.order.update({ where: { id: orders[i].id }, data: updateData });

    // Cập nhật items theo
    await prisma.orderItem.updateMany({
      where: { orderId: orders[i].id },
      data: updateData,
    });
  }

  console.log(`✅ Đã dời ${orders.length} đơn hàng về 30 ngày gần nhất (đến hôm nay).`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
