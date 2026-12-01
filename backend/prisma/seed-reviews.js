// Tạo lại đánh giá mẫu với tên khách đa dạng. Không xóa dữ liệu khác.
// Chạy: npm --prefix backend run db:seed-reviews
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const reviewComments = [
  'Rất tươi và ngon, sẽ quay lại!',
  'Phục vụ nhanh, món vừa miệng.',
  'Giá hơi cao nhưng chất lượng xứng đáng.',
  'Hải sản tươi, nêm nếm vừa phải.',
  'Không gian đẹp, món ăn trình bày bắt mắt.',
];

const EXTRA_CUSTOMERS = [
  ['Phạm Hoàng Dũng', 'dung@fab.vn', '0934567890'],
  ['Võ Thị Mai Lan', 'lan@fab.vn', '0945678901'],
  ['Huỳnh Đức Thắng', 'thang@fab.vn', '0956789012'],
  ['Đặng Ngọc Hà', 'ha@fab.vn', '0967890123'],
  ['Bùi Thanh Tùng', 'tung@fab.vn', '0978901234'],
];

const random = (arr) => arr[Math.floor(Math.random() * arr.length)];
const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

async function main() {
  // 1. Tạo tài khoản khách mới nếu chưa có
  const hash = await bcrypt.hash('123456', 10);
  for (const [name, email, phone] of EXTRA_CUSTOMERS) {
    const exists = await prisma.user.findUnique({ where: { email } });
    if (!exists) {
      await prisma.user.create({
        data: { name, email, phone, passwordHash: hash, address: '45 Bạch Đằng, Hải Châu, Đà Nẵng' },
      });
      console.log(`  ✔ Tạo khách: ${name}`);
    }
  }

  // 2. Lấy danh sách khách (trừ khach@fab.vn dùng để test)
  const allEmails = ['binh@fab.vn', 'chau@fab.vn', ...EXTRA_CUSTOMERS.map((c) => c[1])];
  const reviewers = await prisma.user.findMany({ where: { email: { in: allEmails } } });
  if (reviewers.length === 0) {
    console.log('❌ Không tìm thấy tài khoản khách nào');
    return;
  }

  // 3. Xóa đánh giá cũ
  const deleted = await prisma.review.deleteMany();
  console.log(`🗑️  Xóa ${deleted.count} đánh giá cũ`);

  // 4. Lấy món nổi bật để tạo đánh giá
  const dishes = await prisma.dish.findMany({ where: { isFeatured: true } });
  console.log(`⭐ Tạo đánh giá cho ${dishes.length} món nổi bật...`);

  for (const dish of dishes) {
    const picked = reviewers.sort(() => Math.random() - 0.5).slice(0, randInt(2, 4));
    for (const u of picked) {
      await prisma.review.create({
        data: { userId: u.id, dishId: dish.id, rating: randInt(4, 5), comment: random(reviewComments) },
      });
    }
    const agg = await prisma.review.aggregate({ where: { dishId: dish.id }, _avg: { rating: true }, _count: true });
    await prisma.dish.update({
      where: { id: dish.id },
      data: { ratingAvg: Math.round(agg._avg.rating * 10) / 10, ratingCount: agg._count },
    });
  }

  const total = await prisma.review.count();
  console.log(`✅ Đã tạo ${total} đánh giá với ${reviewers.length} khách hàng khác nhau`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
