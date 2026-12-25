import 'dart:ui' as ui;
import 'package:flutter/foundation.dart';

/// Loads and registers runtime fragment shaders for fog of war and board textures (Ticket 06.7).
///
/// If shader compilation or asset loading fails (such as in headless test environments
/// or unsupported GPU targets), shaders remain null and painters gracefully fall back
/// to procedural canvas gradients.
abstract final class ShaderRegistry {
  static ui.FragmentProgram? fogProgram;
  static ui.FragmentProgram? boardProgram;
  static bool _isLoaded = false;

  static bool get isSupported => fogProgram != null && boardProgram != null;

  /// Loads shader assets from bundle.
  static Future<void> load() async {
    if (_isLoaded) return;
    try {
      fogProgram = await ui.FragmentProgram.fromAsset('shaders/fog.frag');
      boardProgram = await ui.FragmentProgram.fromAsset('shaders/board.frag');
      _isLoaded = true;
    } catch (e) {
      // Headless environments or platforms lacking fragment program support
      debugPrint('ShaderRegistry: Fallback to canvas gradients ($e)');
      fogProgram = null;
      boardProgram = null;
    }
  }

  /// Reset for tests.
  @visibleForTesting
  static void reset() {
    fogProgram = null;
    boardProgram = null;
    _isLoaded = false;
  }
}
