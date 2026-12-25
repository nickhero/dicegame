import 'package:client_flutter/ui/theme/palette.dart';
import 'package:client_flutter/ui/theme/tokens.dart';
import 'package:client_flutter/ui/theme/typography.dart';
import 'package:flutter/widgets.dart';

/// Glass segmented selector track with spring-animated sliding thumb (Ticket 05.1).
class SegmentedPill<T> extends StatelessWidget {
  const SegmentedPill({
    required this.options,
    required this.selected,
    required this.onChanged,
    super.key,
    this.labelBuilder,
  });

  final List<T> options;
  final T selected;
  final ValueChanged<T> onChanged;
  final String Function(T item)? labelBuilder;

  @override
  Widget build(BuildContext context) {
    final int selectedIndex = options.indexOf(selected);

    return Container(
      padding: const EdgeInsets.all(Space.xxs),
      decoration: BoxDecoration(
        color: const Color(0xB3121722), // 70% glass track
        borderRadius: BorderRadius.circular(Radii.chip),
        border: Border.all(color: const Color(0x1FFFFFFF), width: 1.0),
      ),
      child: LayoutBuilder(
        builder: (BuildContext context, BoxConstraints constraints) {
          final double itemWidth = (constraints.maxWidth - Space.xxs * 2) /
              (options.isEmpty ? 1 : options.length);

          return Stack(
            children: <Widget>[
              // Animated sliding thumb
              if (selectedIndex >= 0)
                AnimatedPositioned(
                  duration: AppDurations.medium,
                  curve: AppCurves.settle,
                  left: selectedIndex * itemWidth,
                  top: 0,
                  bottom: 0,
                  width: itemWidth,
                  child: Container(
                    decoration: BoxDecoration(
                      color: Palette.surfaceHigh,
                      borderRadius: BorderRadius.circular(Radii.chip),
                      border: Border.all(
                        color: Palette.accent.withValues(alpha: 0.35),
                        width: 1.0,
                      ),
                      boxShadow: Elevation.e1,
                    ),
                  ),
                ),

              // Segment items row
              Row(
                mainAxisSize: MainAxisSize.max,
                children: options.map((T item) {
                  final bool isSelected = item == selected;
                  final String text = labelBuilder != null
                      ? labelBuilder!(item)
                      : item.toString();

                  return Expanded(
                    child: GestureDetector(
                      behavior: HitTestBehavior.opaque,
                      onTap: () => onChanged(item),
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          vertical: Space.s,
                          horizontal: Space.m,
                        ),
                        alignment: Alignment.center,
                        child: Text(
                          text,
                          style: AppType.label.copyWith(
                            color: isSelected
                                ? Palette.textPrimary
                                : Palette.textTertiary,
                            fontWeight: isSelected
                                ? FontWeight.w700
                                : FontWeight.w500,
                          ),
                        ),
                      ),
                    ),
                  );
                }).toList(),
              ),
            ],
          );
        },
      ),
    );
  }
}
