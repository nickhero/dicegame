import 'dart:convert';
import 'package:client_flutter/network/auth_client.dart';
import 'package:client_flutter/ui/screens/multiplayer/login_screen.dart';
import 'package:client_flutter/ui/theme/app_theme.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:mocktail/mocktail.dart';

class MockHttpClient extends Mock implements http.Client {}

void main() {
  setUpAll(() {
    registerFallbackValue(Uri());
  });

  group('Ticket 07.5: LoginScreen Widget Tests', () {
    late MockHttpClient mockHttp;
    late InMemorySessionStorage storage;
    late AuthClient authClient;

    setUp(() {
      mockHttp = MockHttpClient();
      storage = InMemorySessionStorage();
      authClient = AuthClient(
        serverUrl: 'http://localhost:3001',
        httpClient: mockHttp,
        storage: storage,
      );
    });

    Widget buildScreen({
      ValueChanged<AuthResponse>? onAuthenticated,
      VoidCallback? onBack,
    }) {
      return MaterialApp(
        theme: buildAppTheme(),
        home: LoginScreen(
          authClient: authClient,
          onAuthenticated: onAuthenticated,
          onBack: onBack,
        ),
      );
    }

    testWidgets('renders title and default Guest mode', (WidgetTester tester) async {
      await tester.pumpWidget(buildScreen());
      await tester.pump(const Duration(milliseconds: 100));

      expect(find.text('DICEWARS ONLINE'), findsOneWidget);
      expect(find.text('Guest'), findsOneWidget);
      expect(find.text('Sign In'), findsOneWidget);
      expect(find.text('Register'), findsOneWidget);
      expect(find.byKey(const Key('login_guest_name')), findsOneWidget);
      expect(find.text('▶ Play as Guest'), findsOneWidget);
    });

    testWidgets('shows validation error when guest display name is empty', (WidgetTester tester) async {
      await tester.pumpWidget(buildScreen());
      await tester.pump(const Duration(milliseconds: 100));

      await tester.tap(find.text('▶ Play as Guest'));
      await tester.pump();

      expect(find.text('Please enter a display name'), findsOneWidget);
    });

    testWidgets('logs in as guest and calls onAuthenticated callback', (WidgetTester tester) async {
      final Map<String, dynamic> mockResponse = <String, dynamic>{
        'token': 'guest-token-abc',
        'user': <String, dynamic>{
          'id': 'u1',
          'name': 'Captain Dice',
          'isGuest': true,
        },
      };

      when(() => mockHttp.post(
            Uri.parse('http://localhost:3001/api/auth/guest'),
            headers: any(named: 'headers'),
            body: any(named: 'body'),
          )).thenAnswer((_) async => http.Response(jsonEncode(mockResponse), 200));

      AuthResponse? authed;
      await tester.pumpWidget(buildScreen(onAuthenticated: (AuthResponse res) => authed = res));
      await tester.pump(const Duration(milliseconds: 100));

      await tester.enterText(find.byKey(const Key('login_guest_name')), 'Captain Dice');
      await tester.tap(find.text('▶ Play as Guest'));
      await tester.pump(const Duration(milliseconds: 300));

      expect(authed, isNotNull);
      expect(authed!.token, 'guest-token-abc');
      expect(authed!.user.name, 'Captain Dice');
      expect(authClient.isAuthenticated, isTrue);
    });

    testWidgets('switches to Sign In mode and shows validation error on empty fields', (WidgetTester tester) async {
      await tester.pumpWidget(buildScreen());
      await tester.pump(const Duration(milliseconds: 100));

      await tester.tap(find.text('Sign In'));
      await tester.pump();

      expect(find.byKey(const Key('login_username')), findsOneWidget);
      expect(find.byKey(const Key('login_password')), findsOneWidget);
      expect(find.text('Sign In'), findsWidgets);

      await tester.tap(find.byKey(const Key('login_submit_btn')));
      await tester.pump();

      expect(find.text('Username and password are required'), findsOneWidget);
    });

    testWidgets('switches to Register mode and validates password length and match', (WidgetTester tester) async {
      await tester.pumpWidget(buildScreen());
      await tester.pump(const Duration(milliseconds: 100));

      await tester.tap(find.text('Register'));
      await tester.pump();

      expect(find.byKey(const Key('login_confirm_password')), findsOneWidget);

      await tester.enterText(find.byKey(const Key('login_username')), 'novaplayer');
      await tester.enterText(find.byKey(const Key('login_password')), 'short');
      await tester.enterText(find.byKey(const Key('login_confirm_password')), 'short');
      await tester.tap(find.byKey(const Key('login_submit_btn')));
      await tester.pump();

      expect(find.text('Password must be at least 8 characters'), findsOneWidget);

      await tester.enterText(find.byKey(const Key('login_password')), 'longpassword1');
      await tester.enterText(find.byKey(const Key('login_confirm_password')), 'mismatchpass');
      await tester.tap(find.byKey(const Key('login_submit_btn')));
      await tester.pump();

      expect(find.text('Passwords do not match'), findsOneWidget);
    });

    testWidgets('triggers onBack callback when back button tapped', (WidgetTester tester) async {
      bool backCalled = false;
      await tester.pumpWidget(buildScreen(onBack: () => backCalled = true));
      await tester.pump(const Duration(milliseconds: 100));

      await tester.tap(find.byKey(const Key('login_back_btn')));
      await tester.pump();

      expect(backCalled, isTrue);
    });
  });
}
