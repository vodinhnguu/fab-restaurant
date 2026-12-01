# 30. Tách bill: nhiều khách chung bàn, tính tiền riêng

Nhà hàng hải sản thường có nhóm khách ngồi chung 1 bàn nhưng mỗi người muốn thanh toán phần của mình riêng. Phục vụ dùng app tách bill ngay tại bàn — gán từng món cho từng khách — thu ngân nhìn bill từng phần để in và thu tiền riêng.

| Ai | Làm gì | Ở đâu |
|---|---|---|
| Phục vụ, tổ trưởng | Vào bàn → menu ⋮ → **Tách bill**: gán từng món cho "Khách 1", "Khách 2"..., thêm/bớt khách, lưu | App mobile S04 → S15 |
| Phục vụ | Xem đơn bàn đã tách: mỗi khách hiện thành **1 card riêng** có danh sách món + tạm tính riêng | App mobile S04 |
| Thu ngân | Trang Thanh toán tại bàn: bill hiện thông tin tách (`guestLabel` trên từng món), in riêng từng khách hoặc in chung | Web `/admin/cashier` |

Code: app `mobile/lib/screens/tables/s15_split_bill_sheet.dart` (tách bill), `s04_table_order_screen.dart` (hiển thị), backend `backend/src/modules/dine-in/dine-in.service.js` → `splitBill()`.

---

## 1. Luồng hoạt động

```
 PHỤC VỤ (app)                                           THU NGÂN (web)
 ─────────────                                           ──────────────
 S04 bàn có đơn → menu ⋮ → "Tách bill"
 → S15 Bottom sheet tách bill:
   Danh sách món đang tính tiền (bỏ món đã hủy)
   Hàng nút khách: [Chung] [Khách 1] [Khách 2] [+ Thêm]
   Mỗi món: bấm nút để gán cho khách
   Bảng tổng: Khách 1: 89.000đ, Khách 2: 73.000đ, Chung: 0đ
   "Lưu tách bill" ──────────────────────────────────────► guestLabel cập nhật
                                                            vào từng OrderItem
 S04 sau khi tách:
   Card "Khách 1" (2 món):
     1× Mồng tơi xào tỏi   45.000đ    Bếp xong
     1× Bia Tiger            28.000đ    Bếp xong
     ─────────────────────────────────
     Tạm tính Khách 1        73.000đ

   Card "Khách 2" (2 món):
     1× Rau rừng xào tỏi    69.000đ    Đã ra bàn
     1× 7 Up                 20.000đ    Bếp xong
     ─────────────────────────────────
     Tạm tính Khách 2        89.000đ

   Card "Tổng cộng"         162.000đ

 "Gửi thanh toán" ──────────────────────────────────────► Thu ngân thấy từng
                                                            phần bill của
                                                            từng khách
```

### Quy tắc

- **1 đơn, 1 bảng OrderItem**: tách bill chỉ gán nhãn (`guestLabel`) lên từng dòng món, **không chia đơn thành nhiều đơn**. Tiền đơn, trạng thái đơn, luồng bếp không thay đổi.
- **Gọi thêm sau khi tách**: món mới có `guestLabel = null` (chung). Phục vụ vào lại "Tách bill" để gán cho khách.
- **Hủy tách**: phục vụ vào "Tách bill", bấm **"Gỡ hết"** → tất cả món về "Chung" → lưu. Đơn trở lại hiển thị theo lần gửi bếp như bình thường.
- **Tách lại**: có thể tách lại bất cứ lúc nào khi đơn còn mở (chưa thu tiền, chưa hủy).
- **Món bán theo kg**: tách bill bình thường, tiền tính theo giá 1 kg × số kg đã cân.
- **Món đã hủy**: không hiện trong màn tách bill (không gán được). Trên S04, món đã hủy hiện riêng ở card "Món đã hủy" (gạch ngang).

---

## 2. Màn hình

### S15 — Bottom sheet tách bill (app mobile)

Mở từ: S04 menu ⋮ → "Tách bill". Chỉ hiện khi bàn có đơn đang mở và nhân viên có quyền ORDERS Sửa.

| Phần | Có gì |
|---|---|
| Thanh trên | Icon ✂ + "Tách bill · Bàn T02" + nút **Gỡ hết** (gỡ tất cả về "Chung") |
| Hàng khách | Chip từng khách: `[Khách 1] [Khách 2] [× xóa]` + **[+ Thêm]**. Tối thiểu 2 khách, thêm không giới hạn. Xóa khách: món của khách đó về "Chung" |
| Hướng dẫn | "Bấm vào tên khách bên dưới mỗi món để gán món cho khách đó. Món không gán = chung." |
| Danh sách món | Mỗi món: `2× Tôm sú sốt bơ tỏi  750.000đ` + hàng nút: `[Chung] [Khách 1] [Khách 2]`. Nút đang chọn: nền xanh đậm chữ trắng. Món theo kg hiện thêm "1,25 kg × 690.000đ/kg" |
| Bảng tổng | Từng dòng: `Khách 1  89.000đ`, `Khách 2  73.000đ`, `Chung  0đ` (chỉ hiện khi > 0đ). Dưới cùng: **Tổng cộng  162.000đ** |
| Nút dưới | **[Hủy]** (đóng sheet, không lưu) + **[✓ Lưu tách bill]** (gửi API, đóng sheet, tải lại S04) |

Mặc định lần đầu mở: 2 khách ("Khách 1", "Khách 2"), tất cả món ở "Chung". Mở lại khi đã tách: giữ nguyên nhãn đã gán.

### S04 — Hiển thị đơn của bàn khi đã tách

Thay đổi so với khi chưa tách:

| Chưa tách | Đã tách |
|---|---|
| 1 card "Món đã gọi" gom theo lần gửi bếp (Lần 1 · 19:05, Lần 2 · 19:40) | **Nhiều card**, mỗi khách 1 card: icon 👤 + "Khách 1" + "2 món", danh sách món + nhãn trạng thái, dòng "Tạm tính Khách 1  73.000đ" |
| Dòng "Tạm tính" ở cuối | Card **"Tổng cộng"** riêng ở cuối |
| — | Card "Món đã hủy" riêng (nếu có), gạch ngang |

Món có `guestLabel = null` gom vào card "Chung" (icon 👥).

---

## 3. Cơ sở dữ liệu

### Thay đổi schema

```prisma
model OrderItem {
  // ... (các field hiện có)
  guestLabel   String?   // "Khách 1", "Khách 2"... null = chung
  // ...
}
```

Migration: `backend/prisma/migrations/20261130130417_tach_bill_guest_label/migration.sql`

```sql
ALTER TABLE "OrderItem" ADD COLUMN "guestLabel" TEXT;
```

### Thiết kế

- **Không tạo bảng mới**, không tạo nhiều đơn. Tách bill = gán nhãn `guestLabel` lên từng `OrderItem`.
- Ưu điểm: đơn giản, không ảnh hưởng luồng bếp / thu ngân / trạng thái đơn hiện tại. Bếp vẫn thấy phiếu bình thường (không cần biết tách bill). Thu ngân thấy thêm thông tin nhãn khách.
- `guestLabel` là chuỗi tự do, mặc định "Khách 1", "Khách 2"... Nhân viên có thể đặt tên khách nếu muốn (phát triển sau).

---

## 4. API

### POST /api/v1/dine-in/orders/:id/split

Gán `guestLabel` cho từng món trong đơn. Gọi nhiều lần được (tách lại, gỡ tách).

**Quyền**: ORDERS Sửa (giống check món, hủy món, gửi thanh toán).

**Request**:
```http
POST /api/v1/dine-in/orders/164/split
Authorization: Bearer <token>
Content-Type: application/json

{
  "splits": [
    { "itemId": 401, "guestLabel": "Khách 1" },
    { "itemId": 402, "guestLabel": "Khách 1" },
    { "itemId": 404, "guestLabel": "Khách 2" },
    { "itemId": 405, "guestLabel": "Khách 2" }
  ]
}
```

| Field | Kiểu | Bắt buộc | Mô tả |
|---|---|---|---|
| `splits` | Array | ✓ | Danh sách gán, ít nhất 1 phần tử |
| `splits[].itemId` | int | ✓ | ID món (`OrderItem.id`), phải thuộc đơn này và chưa hủy |
| `splits[].guestLabel` | string \| null | ✓ | Nhãn khách. `null` = gỡ tách (về "Chung"). Tối đa 50 ký tự |

**Response** (200):
```json
{
  "success": true,
  "data": {
    "table": { "id": 25, "code": "T02", "area": "Trong nhà", "seats": 2 },
    "order": {
      "id": 164,
      "code": "FAB261130364043",
      "status": "PREPARING",
      "total": 162000,
      "items": [
        { "id": 401, "name": "Rau rừng xào tỏi", "price": 69000, "quantity": 1, "guestLabel": "Khách 1", "status": "SERVED", "..." : "..." },
        { "id": 402, "name": "7 Up", "price": 20000, "quantity": 1, "guestLabel": "Khách 1", "status": "READY", "..." : "..." },
        { "id": 404, "name": "Mồng tơi xào tỏi", "price": 45000, "quantity": 1, "guestLabel": "Khách 2", "status": "READY", "..." : "..." },
        { "id": 405, "name": "Bia Tiger", "price": 28000, "quantity": 1, "guestLabel": "Khách 2", "status": "READY", "..." : "..." }
      ],
      "...": "..."
    }
  },
  "message": "Đã tách bill"
}
```

**Lỗi**:
| HTTP | Trường hợp |
|---|---|
| 400 | Đơn đã thu tiền hoặc đã hủy ("Đơn của bàn này đã thanh toán hoặc đã hủy") |
| 400 | itemId không thuộc đơn này hoặc món đã hủy ("Có món không thuộc đơn này hoặc đã hủy") |
| 403 | Không có quyền ORDERS Sửa |
| 404 | Đơn không tồn tại |

### Validation (Zod)

```js
export const splitBillSchema = z.object({
  splits: z.array(
    z.object({
      itemId: z.coerce.number().int().positive(),
      guestLabel: z.string().trim().max(50).nullable(),
    }),
  ).min(1, 'Chưa chọn món nào'),
});
```

---

## 5. App mobile (Flutter)

### Model

**`mobile/lib/models/order.dart`**:

| Thêm / sửa | Mô tả |
|---|---|
| `OrderItem.guestLabel` (`String?`) | Nhãn khách, parse từ `json['guestLabel']` |
| `Order.isSplit` (`bool`) | `true` nếu có ít nhất 1 món có `guestLabel != null` |
| `Order.guestLabels` (`List<String?>`) | Danh sách nhãn không trùng (kèm `null` nếu có món chung) |
| `Order.guestTotals` (`Map<String?, int>`) | Tổng tiền theo từng nhãn khách |

### Service

**`mobile/lib/services/dine_in_service.dart`**:

```dart
/// POST /dine-in/orders/:id/split
Future<TableDetail> splitBill(int orderId, List<Map<String, dynamic>> splits)
```

### Màn hình

| File | Widget / Function | Vai trò |
|---|---|---|
| `s15_split_bill_sheet.dart` | `showSplitBillSheet()` → `_SplitBillSheet` | Bottom sheet tách bill: danh sách món, hàng nút khách, bảng tổng, lưu |
| `s04_table_order_screen.dart` | `PopupMenuButton` | Menu ⋮ thêm mục "Tách bill" (icon `call_split`) |
| `s04_table_order_screen.dart` | `_splitBill()` | Mở S15, tải lại S04 khi lưu xong |
| `s04_table_order_screen.dart` | `_ItemsCard` | Chưa tách: gom theo lần gửi bếp. Đã tách: gom theo khách, mỗi khách 1 `_GuestBillCard` |
| `s04_table_order_screen.dart` | `_GuestBillCard` | 1 card bill của 1 khách: icon + tên + số món, danh sách `OrderItemRow`, tạm tính |

---

## 6. Quyền

Dùng chung quyền **ORDERS Sửa** (nhóm "Đơn hàng & gọi món" trong ma trận phân quyền):

| Vai trò | Tách bill được? | Ghi chú |
|---|---|---|
| Phục vụ | ✓ | Người tách chính tại bàn |
| Tổ trưởng | ✓ | Có quyền sửa đơn |
| Quản lý | ✓ | Có quyền sửa đơn |
| Chủ nhà hàng | ✓ | Toàn quyền |
| Admin | ✓ | Toàn quyền |
| Lễ tân | ✗ | Chỉ xem đơn, không sửa |
| Bếp | ✗ | Không cần biết tách bill |
| Thu ngân | ✗ (xem được) | Xem bill đã tách trên web, không tách trên app |

---

## 7. File liên quan

| Lớp | File | Thay đổi |
|---|---|---|
| Database | `backend/prisma/schema.prisma` | Thêm `OrderItem.guestLabel String?` |
| Migration | `backend/prisma/migrations/20261130130417_tach_bill_guest_label/` | `ALTER TABLE "OrderItem" ADD COLUMN "guestLabel" TEXT` |
| Backend service | `backend/src/modules/dine-in/dine-in.service.js` | Thêm hàm `splitBill()` |
| Backend validation | `backend/src/modules/dine-in/dine-in.validation.js` | Thêm `splitBillSchema` |
| Backend controller | `backend/src/modules/dine-in/dine-in.controller.js` | Thêm `splitBill()` |
| Backend route | `backend/src/modules/dine-in/dine-in.routes.js` | Thêm `POST /orders/:id/split` |
| App model | `mobile/lib/models/order.dart` | Thêm `guestLabel`, `isSplit`, `guestLabels`, `guestTotals` |
| App service | `mobile/lib/services/dine_in_service.dart` | Thêm `splitBill()` |
| App màn hình | `mobile/lib/screens/tables/s15_split_bill_sheet.dart` | **Mới**: bottom sheet tách bill |
| App màn hình | `mobile/lib/screens/tables/s04_table_order_screen.dart` | Thêm menu ⋮ "Tách bill", hiển thị card theo khách khi đã tách |

---

## 8. Hạn chế và hướng phát triển

| Hạn chế hiện tại | Hướng phát triển |
|---|---|
| Thu ngân web chưa hiện giao diện tách riêng (chỉ thấy `guestLabel` trên từng món) | Trang thu ngân hiện card từng khách, nút "In bill Khách 1", "In bill Khách 2" |
| Nhãn khách mặc định "Khách 1", "Khách 2" | Cho phép đặt tên khách (vd "Anh Minh", "Chị Lan") |
| Thanh toán vẫn 1 lần cho cả đơn | Thanh toán từng phần (Khách 1 trả xong, Khách 2 chưa trả) |
| Chưa có thông báo cho thu ngân khi phục vụ tách bill | Thêm realtime notification |
