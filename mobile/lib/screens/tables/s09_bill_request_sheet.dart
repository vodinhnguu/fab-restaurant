// S09. Bottom sheet "Gửi thanh toán": docs/23-app-nhan-vien-phuc-vu.md mục 2
// API: POST /dine-in/orders/:id/bill-request
//
// Khách ăn xong, phục vụ xem lại bill (món còn tính tiền + tổng) rồi gửi. Thu ngân trên web
// (/admin/cashier) nhận thông báo, in bill và bấm "Đã thu tiền". Phục vụ KHÔNG tự thu tiền trên app.
// Còn món chưa ra bàn thì nhắc (vẫn cho gửi: khách có thể không chờ món đó nữa, hủy sau cũng được).
//
// Đơn đã tách bill: hiện bill từng khách, toggle chọn "In bill riêng" để thu ngân in riêng từng khách.
//
// Mở từ S04: final sent = await showBillRequestSheet(context, order: order, tableCode: 'B05');

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../models/order.dart';
import '../../services/api_exception.dart';
import '../../services/dine_in_service.dart';
import '../../theme/app_colors.dart';
import '../../theme/app_theme.dart';
import '../../utils/format.dart';
import 's04_table_order_screen.dart' show OrderItemRow;

Future<bool> showBillRequestSheet(BuildContext context, {required Order order, required String tableCode}) async {
  final sent = await showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    builder: (_) => DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.7,
      maxChildSize: 0.92,
      builder: (context, scroll) => _BillRequestSheet(order: order, tableCode: tableCode, scroll: scroll),
    ),
  );
  return sent ?? false;
}

class _BillRequestSheet extends ConsumerStatefulWidget {
  const _BillRequestSheet({required this.order, required this.tableCode, required this.scroll});
  final Order order;
  final String tableCode;
  final ScrollController scroll;

  @override
  ConsumerState<_BillRequestSheet> createState() => _BillRequestSheetState();
}

class _BillRequestSheetState extends ConsumerState<_BillRequestSheet> {
  bool _sending = false;
  bool _splitBilling = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _splitBilling = widget.order.splitBilling;
  }

  Future<void> _send() async {
    setState(() {
      _sending = true;
      _error = null;
    });
    try {
      await ref.read(dineInServiceProvider).requestBill(
            widget.order.id,
            splitBilling: _splitBilling,
          );
      if (mounted) Navigator.pop(context, true);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final order = widget.order;
    final waiting = order.waitingCount;
    final weighing = order.weighingCount;
    final isSplit = order.isSplit;

    return Column(
      children: [
        Expanded(
          child: ListView(
            controller: widget.scroll,
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 12),
            children: [
              Text('Gửi thanh toán bàn ${widget.tableCode}', style: AppText.sectionTitle()),
              const SizedBox(height: 4),
              const Text(
                'Thu ngân sẽ nhận thông báo, in bill và thu tiền.',
                style: TextStyle(color: AppColors.slate500, fontSize: 13),
              ),
              if (weighing > 0) ...[
                const SizedBox(height: 12),
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(color: AppColors.cyan.background, borderRadius: BorderRadius.circular(12)),
                  child: Row(
                    children: [
                      Icon(Icons.scale_rounded, color: AppColors.cyan.foreground),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          'Còn $weighing món bán theo kg chưa cân. Ra hồ cân và nhập số kg xong mới gửi thanh toán được.',
                          style: TextStyle(color: AppColors.cyan.foreground, fontSize: 13, fontWeight: FontWeight.w600),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
              if (waiting > 0) ...[
                const SizedBox(height: 12),
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(color: AppColors.amber.background, borderRadius: BorderRadius.circular(12)),
                  child: Row(
                    children: [
                      Icon(Icons.warning_amber_rounded, color: AppColors.amber.foreground),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          'Còn $waiting món chưa ra bàn. Khách không chờ nữa thì hủy món đó trước khi gửi.',
                          style: TextStyle(color: AppColors.amber.foreground, fontSize: 13),
                        ),
                      ),
                    ],
                  ),
                ),
              ],

              // Toggle "In bill riêng" khi đơn đã tách
              if (isSplit) ...[
                const SizedBox(height: 16),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
                  decoration: BoxDecoration(
                    color: _splitBilling ? AppColors.ocean50 : AppColors.sand100,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: _splitBilling ? AppColors.ocean200 : AppColors.slate200),
                  ),
                  child: SwitchListTile.adaptive(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('In bill riêng từng khách', style: TextStyle(fontWeight: FontWeight.w600, fontSize: 15)),
                    subtitle: Text(
                      _splitBilling
                          ? 'Thu ngân sẽ in bill riêng cho từng khách bên dưới'
                          : 'Thu ngân in 1 bill tổng (gộp tất cả)',
                      style: const TextStyle(fontSize: 13, color: AppColors.slate500),
                    ),
                    secondary: Icon(
                      _splitBilling ? Icons.call_split_rounded : Icons.receipt_long_rounded,
                      color: _splitBilling ? AppColors.ocean700 : AppColors.slate500,
                    ),
                    value: _splitBilling,
                    onChanged: (v) => setState(() => _splitBilling = v),
                  ),
                ),
              ],

              const SizedBox(height: 4),

              // Hiển thị bill: theo khách hoặc gộp
              if (isSplit && _splitBilling) ...[
                for (final label in order.guestLabels)
                  _GuestBillSection(
                    label: label,
                    items: order.liveItems.where((i) => i.guestLabel == label).toList(),
                    total: order.guestTotals[label] ?? 0,
                  ),
              ] else
                for (final item in order.liveItems) OrderItemRow(item: item, showStatus: false),

              const Divider(height: 28),
              Row(
                children: [
                  const Expanded(
                    child: Text('Tổng cộng', style: TextStyle(fontSize: 16, color: AppColors.slate800)),
                  ),
                  Text(
                    formatMoney(order.total),
                    style: const TextStyle(color: AppColors.coral600, fontSize: 24, fontWeight: FontWeight.w800),
                  ),
                ],
              ),
            ],
          ),
        ),
        SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 4, 20, 16),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (_error != null)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: Text(
                      _error!,
                      style: const TextStyle(color: AppColors.danger, fontWeight: FontWeight.w600),
                    ),
                  ),
                FilledButton.icon(
                  onPressed: _sending || widget.order.weighingCount > 0 ? null : _send,
                  icon: _sending
                      ? const SizedBox.square(
                          dimension: 18,
                          child: CircularProgressIndicator(strokeWidth: 2, color: AppColors.white),
                        )
                      : const Icon(Icons.send_rounded),
                  label: Text(_splitBilling && isSplit ? 'Gửi thanh toán · In bill riêng' : 'Gửi thanh toán'),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

/// Nhóm bill của 1 khách: header khách + danh sách món + subtotal
class _GuestBillSection extends StatelessWidget {
  const _GuestBillSection({required this.label, required this.items, required this.total});
  final String? label;
  final List<OrderItem> items;
  final int total;

  @override
  Widget build(BuildContext context) {
    if (items.isEmpty) return const SizedBox.shrink();
    return Container(
      margin: const EdgeInsets.only(top: 12),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: label == null ? AppColors.sand50 : AppColors.ocean50,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: label == null ? AppColors.slate200 : AppColors.ocean200),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(
                label == null ? Icons.group_rounded : Icons.person_rounded,
                size: 20,
                color: label == null ? AppColors.slate500 : AppColors.ocean600,
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  label ?? 'Chung',
                  style: TextStyle(
                    fontWeight: FontWeight.w700,
                    fontSize: 15,
                    color: label == null ? AppColors.slate500 : AppColors.ocean900,
                  ),
                ),
              ),
              Text(
                formatMoney(total),
                style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16, color: AppColors.coral600),
              ),
            ],
          ),
          const Divider(height: 16),
          for (final item in items) OrderItemRow(item: item, showStatus: false),
        ],
      ),
    );
  }
}
