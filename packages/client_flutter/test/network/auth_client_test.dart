import 'dart:convert';
import 'package:client_flutter/network/auth_client.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:mocktail/mocktail.dart';

class MockHttpClient extends Mock implements http.Client {}

void main() {
  setUpAll(() {
    registerFallbackValue(Uri());
  });

  group('Ticket 07.1: AuthClient & SessionStorage', () {
    late MockHttpClient mockHttp;
    late InMemorySessionStorage storage;
    late AuthClient client;

    setUp(() {
      mockHttp = MockHttpClient();
      storage = InMemorySessionStorage();
      client = AuthClient(
        serverUrl: 'http://localhost:3001',
        httpClient: mockHttp,
        storage: storage,
      );
    });

    test('starts unauthenticated when storage is empty', () {
      expect(client.isAuthenticated, isFalse);
      expect(client.token, isNull);
      expect(client.user, isNull);
    });

    test('successfully logs in as guest and saves credentials', () async {
      final Map<String, dynamic> mockResponse = <String, dynamic>{
        'token': 'guest-jwt-token-123',
        'user': <String, dynamic>{
          'id': 'usr_guest_1',
          'name': 'Player 1',
          'isGuest': true,
        },
      };

      when(() => mockHttp.post(
            Uri.parse('http://localhost:3001/api/auth/guest'),
            headers: any(named: 'headers'),
            body: any(named: 'body'),
          )).thenAnswer(
        (_) async => http.Response(jsonEncode(mockResponse), 200),
      );

      final AuthResponse result = await client.loginAsGuest('Player 1');

      expect(result.token, 'guest-jwt-token-123');
      expect(result.user.name, 'Player 1');
      expect(result.user.isGuest, isTrue);

      expect(client.isAuthenticated, isTrue);
      expect(client.token, 'guest-jwt-token-123');
      expect(client.user?.name, 'Player 1');

      // Check persistent storage
      expect(await storage.getToken(), 'guest-jwt-token-123');
      final AuthUser? storedUser = await storage.getUser();
      expect(storedUser?.id, 'usr_guest_1');
      expect(storedUser?.name, 'Player 1');
      expect(storedUser?.isGuest, isTrue);
    });

    test('throws AuthException with code and message on guest login failure', () async {
      when(() => mockHttp.post(
            Uri.parse('http://localhost:3001/api/auth/guest'),
            headers: any(named: 'headers'),
            body: any(named: 'body'),
          )).thenAnswer(
        (_) async => http.Response(
          jsonEncode(<String, dynamic>{
            'error': <String, dynamic>{
              'code': 'AUTH_INVALID_NAME',
              'message': 'Display name must be 2-20 characters',
            },
          }),
          400,
        ),
      );

      expect(
        () => client.loginAsGuest('A'),
        throwsA(
          isA<AuthException>()
              .having((AuthException e) => e.message, 'message', 'Display name must be 2-20 characters')
              .having((AuthException e) => e.code, 'code', 'AUTH_INVALID_NAME'),
        ),
      );

      expect(client.isAuthenticated, isFalse);
    });

    test('successfully registers account and saves credentials', () async {
      final Map<String, dynamic> mockResponse = <String, dynamic>{
        'token': 'reg-jwt-token-456',
        'user': <String, dynamic>{
          'id': 'user_reg_1',
          'name': 'CommanderAlice',
          'isGuest': false,
        },
      };

      when(() => mockHttp.post(
            Uri.parse('http://localhost:3001/api/auth/register'),
            headers: any(named: 'headers'),
            body: any(named: 'body'),
          )).thenAnswer(
        (_) async => http.Response(jsonEncode(mockResponse), 200),
      );

      final AuthResponse result = await client.register('CommanderAlice', 'secretpass123');

      expect(result.token, 'reg-jwt-token-456');
      expect(result.user.name, 'CommanderAlice');
      expect(result.user.isGuest, isFalse);
      expect(client.isAuthenticated, isTrue);
      expect(await storage.getToken(), 'reg-jwt-token-456');
    });

    test('throws on registration conflict (username taken)', () async {
      when(() => mockHttp.post(
            Uri.parse('http://localhost:3001/api/auth/register'),
            headers: any(named: 'headers'),
            body: any(named: 'body'),
          )).thenAnswer(
        (_) async => http.Response(
          jsonEncode(<String, dynamic>{
            'error': <String, dynamic>{
              'code': 'AUTH_USER_EXISTS',
              'message': 'A user with that username already exists',
            },
          }),
          409,
        ),
      );

      expect(
        () => client.register('Alice', 'password123'),
        throwsA(
          isA<AuthException>()
              .having((AuthException e) => e.code, 'code', 'AUTH_USER_EXISTS')
              .having((AuthException e) => e.message, 'message', 'A user with that username already exists'),
        ),
      );
    });

    test('successfully logs in existing user', () async {
      final Map<String, dynamic> mockResponse = <String, dynamic>{
        'token': 'login-jwt-token-789',
        'user': <String, dynamic>{
          'id': 'user_reg_1',
          'name': 'CommanderAlice',
          'isGuest': false,
        },
      };

      when(() => mockHttp.post(
            Uri.parse('http://localhost:3001/api/auth/login'),
            headers: any(named: 'headers'),
            body: any(named: 'body'),
          )).thenAnswer(
        (_) async => http.Response(jsonEncode(mockResponse), 200),
      );

      final AuthResponse result = await client.login('CommanderAlice', 'secretpass123');

      expect(result.token, 'login-jwt-token-789');
      expect(client.isAuthenticated, isTrue);
      expect(client.user?.name, 'CommanderAlice');
    });

    test('throws on invalid login credentials', () async {
      when(() => mockHttp.post(
            Uri.parse('http://localhost:3001/api/auth/login'),
            headers: any(named: 'headers'),
            body: any(named: 'body'),
          )).thenAnswer(
        (_) async => http.Response(
          jsonEncode(<String, dynamic>{
            'error': <String, dynamic>{
              'code': 'AUTH_INVALID_CREDENTIALS',
              'message': 'Invalid username or password',
            },
          }),
          401,
        ),
      );

      expect(
        () => client.login('CommanderAlice', 'wrongpass'),
        throwsA(
          isA<AuthException>()
              .having((AuthException e) => e.code, 'code', 'AUTH_INVALID_CREDENTIALS'),
        ),
      );
    });

    test('successfully refreshes token', () async {
      await storage.setToken('old-token');
      await client.restoreSession();

      when(() => mockHttp.post(
            Uri.parse('http://localhost:3001/api/auth/refresh'),
            headers: any(named: 'headers'),
          )).thenAnswer(
        (_) async => http.Response(
          jsonEncode(<String, dynamic>{'token': 'refreshed-token-999'}),
          200,
        ),
      );

      final String newToken = await client.refreshToken();

      expect(newToken, 'refreshed-token-999');
      expect(client.token, 'refreshed-token-999');
      expect(await storage.getToken(), 'refreshed-token-999');
    });

    test('refreshToken throws when no token is present', () async {
      expect(
        () => client.refreshToken(),
        throwsA(isA<AuthException>().having((AuthException e) => e.code, 'code', 'NO_TOKEN')),
      );
    });

    test('restoreSession restores token and user from storage', () async {
      await storage.setToken('restored-token-321');
      await storage.setUser(const AuthUser(id: 'restored-id', name: 'RestoredUser', isGuest: false));

      final AuthClient newClient = AuthClient(
        serverUrl: 'http://localhost:3001',
        httpClient: mockHttp,
        storage: storage,
      );

      expect(newClient.isAuthenticated, isFalse); // Before restore

      await newClient.restoreSession();

      expect(newClient.isAuthenticated, isTrue);
      expect(newClient.token, 'restored-token-321');
      expect(newClient.user?.id, 'restored-id');
      expect(newClient.user?.name, 'RestoredUser');
    });

    test('logout clears memory state and persistent storage', () async {
      await storage.setToken('sample-token');
      await storage.setUser(const AuthUser(id: 'u1', name: 'User', isGuest: true));
      await client.restoreSession();

      expect(client.isAuthenticated, isTrue);

      await client.logout();

      expect(client.isAuthenticated, isFalse);
      expect(client.token, isNull);
      expect(client.user, isNull);
      expect(await storage.getToken(), isNull);
      expect(await storage.getUser(), isNull);
    });
  });
}
