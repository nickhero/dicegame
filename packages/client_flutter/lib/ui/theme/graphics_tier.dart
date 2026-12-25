import 'package:flutter/widgets.dart';

/// Performance tiers for graphics rendering (DS §5.2).
///
/// - [full]: Full shader effects, BackdropFilter frosted acrylic (sigma 18),
///   contact shadow gaussian blurs, and specular highlights.
/// - [lite]: Opaque high-alpha fills without BackdropFilter, crisp shadows,
///   and disabled per-pixel specular passes. Auto-triggered on low-end
///   devices or when raster frame times exceed 12 ms.
enum GraphicsTier {
  full,
  lite;

  bool get isLite => this == GraphicsTier.lite;
  bool get isFull => this == GraphicsTier.full;
}

/// Helper monitoring frame raster timings to suggest graphics tier downgrade.
class FrameBudgetMonitor {
  FrameBudgetMonitor({this.onSuggestLiteTier});

  final VoidCallback? onSuggestLiteTier;
  final List<double> _recentRasterTimesMs = <double>[];
  bool _downgradeSuggested = false;

  void reportFrameRasterTime(double rasterMs) {
    if (_downgradeSuggested) return;

    _recentRasterTimesMs.add(rasterMs);
    if (_recentRasterTimesMs.length > 120) {
      _recentRasterTimesMs.removeAt(0);

      // Check p90 raster time
      final List<double> sorted = List<double>.of(_recentRasterTimesMs)..sort();
      final int p90Index = (sorted.length * 0.9).floor();
      final double p90Ms = sorted[p90Index];

      if (p90Ms > 12.0) {
        _downgradeSuggested = true;
        onSuggestLiteTier?.call();
      }
    }
  }

  void reset() {
    _recentRasterTimesMs.clear();
    _downgradeSuggested = false;
  }
}
