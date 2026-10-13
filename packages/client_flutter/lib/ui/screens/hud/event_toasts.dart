import 'package:client_flutter/ui/theme/palette.dart';
import 'package:client_flutter/ui/theme/tokens.dart';
import 'package:client_flutter/ui/theme/typography.dart';
import 'package:client_flutter/ui/widgets/glass_panel.dart';
import 'package:flutter/material.dart';

/// Bottom-left floating stack of recent combat event toasts (Ticket 05.4, DS §4).
class EventToasts extends StatelessWidget {
  const EventToasts({
    required this.events,
    super.key,
  });

  final List<String> events;

  @override
  Widget build(BuildContext context) {
    if (events.isEmpty) return const SizedBox.shrink();

    // Show up to 3 most recent events
    final List<String> visible = events.length > 3
        ? events.sublist(events.length - 3)
        : events;

    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.start,
      children: visible.map((String msg) {
        return Padding(
          padding: const EdgeInsets.only(bottom: Space.xs),
          child: GlassPanel(
            padding: const EdgeInsets.symmetric(
              horizontal: Space.m,
              vertical: Space.xs,
            ),
            radius: Radii.s,
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                const Text('▸ ', style: TextStyle(color: Palette.accent)),
                Flexible(
                  child: Text(
                    msg,
                    style: AppType.caption.copyWith(color: Palette.textPrimary),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
              ],
            ),
          ),
        );
      }).toList(),
    );
  }
}
