import 'package:client_flutter/main.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

final Provider<String> _appNameProvider = Provider<String>((Ref ref) {
  return 'DiceWars';
});

final StateProvider<int> _turnCountProvider = StateProvider<int>((Ref ref) {
  return 1;
});

void main() {
  group('Phase 00 Headless Smoke Tests', () {
    test('ProviderContainer initializes, reads, updates, and disposes cleanly', () {
      final ProviderContainer container = ProviderContainer();
      addTearDown(container.dispose);

      expect(container.read(_appNameProvider), equals('DiceWars'));
      expect(container.read(_turnCountProvider), equals(1));

      container.read(_turnCountProvider.notifier).state = 2;
      expect(container.read(_turnCountProvider), equals(2));
    });

    testWidgets('DiceWarsApp renders cleanly inside ProviderScope', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        const ProviderScope(
          child: DiceWarsApp(),
        ),
      );

      expect(find.byType(DiceWarsApp), findsOneWidget);
    });
  });
}
