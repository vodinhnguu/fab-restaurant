// S15. Tách bill: gán từng món cho từng khách (guestLabel) để tính tiền riêng.
// API: POST /dine-in/orders/:id/split

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../models/order.dart';
import '../../services/api_exception.dart';
import '../../services/dine_in_service.dart';
import '../../theme/app_colors.dart';
import '../../utils/format.dart';
import '../../widgets/app_snackbar.dart';

/// Mở bottom sheet tách bill. Trả true nếu đã tách thành công.
Future<bool> showSplitBillSheet(
  BuildContext context, {
  required Order order,
  required String tableCode,
}) async {
  final result = await showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (_) => _SplitBillSheet(order: order, tableCode: tableCode),
  );
  return result ?? false;
}

class _SplitBillSheet extends ConsumerStatefulWidget {
  const _SplitBillSheet({required this.order, required this.tableCode});
  final Order order;
  final String tableCode;

  @override
  ConsumerState<_SplitBillSheet> createState() => _SplitBillSheetState();
}

class _SplitBillSheetState extends ConsumerState<_SplitBillSheet> {
  // itemId → guestLabel (null = chung)
  late final Map<int, String?> _assignments;
  late List<String> _guests; // ["Khách 1", "Khách 2", ...]
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    final items = widget.order.liveItems;
    _assignments = {for (final i in items) i.id: i.guestLabel};

    // Lấy danh sách khách đã có, hoặc tạo 2 khách mặc định
    final existing = items.map((i) => i.guestLabel).whereType<String>().toSet().toList()..sort();
    _guests = existing.isNotEmpty ? existing : ['Khách 1', 'Khách 2'];
  }

  void _addGuest() {
    setState(() {
      _guests.add('Khách ${_guests.length + 1}');
    });
  }

  void _removeGuest(String label) {
    setState(() {
      _guests.remove(label);
      for (final key in _assignments.keys.toList()) {
        if (_assignments[key] == label) _assignments[key] = null;
      }
    });
  }

  Future<void> _save() async {
    setState(() => _busy = true);
    try {
      final splits = _assignments.entries
          .map((e) => {'itemId': e.key, 'guestLabel': e.value})
          .toList();
      await ref.read(dineInServiceProvider).splitBill(widget.order.id, splits);
      if (!mounted) return;
      Navigator.pop(context, true);
    } on ApiException catch (e) {
      showAppSnack(e.message, error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _resetAll() {
    setState(() {
      for (final key in _assignments.keys.toList()) {
        _assignments[key] = null;
      }
    });
  }

  int _guestTotal(String? label) {
    final items = widget.order.liveItems;
    var total = 0;
    for (final item in items) {
      if (_assignments[item.id] == label) total += item.lineTotal;
    }
    return total;
  }

  @override
  Widget build(BuildContext context) {
    final items = widget.order.liveItems;
    final hasChanges = _assignments.entries.any((e) {
      final original = items.firstWhere((i) => i.id == e.key).guestLabel;
      return e.value != original;
    });

    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.85,
      minChildSize: 0.5,
      maxChildSize: 0.95,
      builder: (context, scrollController) => Column(
        children: [
          // Handle
          Container(
            margin: const EdgeInsets.only(top: 12, bottom: 4),
            width: 40,
            height: 4,
            decoration: BoxDecoration(color: AppColors.slate300, borderRadius: BorderRadius.circular(2)),
          ),
          // Header
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
            child: Row(
              children: [
                const Icon(Icons.call_split_rounded, color: AppColors.ocean700),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    'Tách bill · Bàn ${widget.tableCode}',
                    style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: AppColors.ocean900),
                  ),
                ),
                TextButton(onPressed: _resetAll, child: const Text('Gỡ hết')),
              ],
            ),
          ),
          const Divider(height: 1),

          // Guest chips
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
            child: Row(
              children: [
                const Text('Khách:', style: TextStyle(fontWeight: FontWeight.w600)),
                const SizedBox(width: 8),
                Expanded(
                  child: SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    child: Row(
                      children: [
                        for (final g in _guests) ...[
                          Chip(
                            label: Text(g),
                            deleteIcon: const Icon(Icons.close, size: 16),
                            onDeleted: _guests.length > 2 ? () => _removeGuest(g) : null,
                            backgroundColor: AppColors.ocean50,
                            side: const BorderSide(color: AppColors.ocean200),
                          ),
                          const SizedBox(width: 6),
                        ],
                        ActionChip(
                          avatar: const Icon(Icons.add, size: 18),
                          label: const Text('Thêm'),
                          onPressed: _addGuest,
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),

          // Hướng dẫn
          const Padding(
            padding: EdgeInsets.symmetric(horizontal: 16, vertical: 4),
            child: Text(
              'Bấm vào tên khách bên dưới mỗi món để gán món cho khách đó. Món không gán = chung.',
              style: TextStyle(color: AppColors.slate500, fontSize: 13),
            ),
          ),

          // Item list
          Expanded(
            child: ListView.separated(
              controller: scrollController,
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
              itemCount: items.length,
              separatorBuilder: (_, i) => const Divider(height: 1),
              itemBuilder: (context, index) {
                final item = items[index];
                final assigned = _assignments[item.id];
                return Padding(
                  padding: const EdgeInsets.symmetric(vertical: 10),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      // Tên món + tiền
                      Row(
                        children: [
                          SizedBox(
                            width: 34,
                            child: Text('${item.quantity}×',
                                style: const TextStyle(fontWeight: FontWeight.w800, color: AppColors.ocean900)),
                          ),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(item.name, style: const TextStyle(fontWeight: FontWeight.w600)),
                                if (item.isByWeight && item.weight != null)
                                  Text('${formatKg(item.weight!)} × ${formatMoney(item.price)}/kg',
                                      style: const TextStyle(fontSize: 13, color: AppColors.slate500)),
                              ],
                            ),
                          ),
                          Text(formatMoney(item.lineTotal),
                              style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.slate800)),
                        ],
                      ),
                      const SizedBox(height: 8),
                      // Guest buttons
                      Wrap(
                        spacing: 6,
                        runSpacing: 4,
                        children: [
                          _GuestButton(
                            label: 'Chung',
                            selected: assigned == null,
                            onTap: () => setState(() => _assignments[item.id] = null),
                          ),
                          for (final g in _guests)
                            _GuestButton(
                              label: g,
                              selected: assigned == g,
                              onTap: () => setState(() => _assignments[item.id] = g),
                            ),
                        ],
                      ),
                    ],
                  ),
                );
              },
            ),
          ),

          // Tổng từng khách
          Container(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 4),
            decoration: const BoxDecoration(
              border: Border(top: BorderSide(color: AppColors.slate200)),
            ),
            child: Column(
              children: [
                for (final label in [null, ..._guests])
                  if (_guestTotal(label) > 0)
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 2),
                      child: Row(
                        children: [
                          Expanded(
                            child: Text(
                              label ?? 'Chung',
                              style: TextStyle(
                                fontWeight: FontWeight.w600,
                                color: label == null ? AppColors.slate500 : AppColors.ocean700,
                              ),
                            ),
                          ),
                          Text(
                            formatMoney(_guestTotal(label)),
                            style: const TextStyle(fontWeight: FontWeight.w700, color: AppColors.coral600),
                          ),
                        ],
                      ),
                    ),
                const Divider(height: 12),
                Row(
                  children: [
                    const Expanded(
                        child: Text('Tổng cộng', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 16))),
                    Text(formatMoney(widget.order.total),
                        style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 18, color: AppColors.coral600)),
                  ],
                ),
              ],
            ),
          ),

          // Buttons
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
            child: Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed: _busy ? null : () => Navigator.pop(context),
                    child: const Text('Hủy'),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  flex: 2,
                  child: FilledButton.icon(
                    onPressed: _busy || !hasChanges ? null : _save,
                    icon: _busy
                        ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                        : const Icon(Icons.check_rounded),
                    label: const Text('Lưu tách bill'),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _GuestButton extends StatelessWidget {
  const _GuestButton({required this.label, required this.selected, required this.onTap});
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(20),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
        decoration: BoxDecoration(
          color: selected ? AppColors.ocean900 : AppColors.ocean50,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(color: selected ? AppColors.ocean900 : AppColors.ocean200),
        ),
        child: Text(
          label,
          style: TextStyle(
            fontSize: 13,
            fontWeight: FontWeight.w600,
            color: selected ? Colors.white : AppColors.ocean700,
          ),
        ),
      ),
    );
  }
}
