import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

/// User profile representation returned from authentication.
class AuthUser {
  const AuthUser({
    required this.id,
    required this.name,
    required this.isGuest,
  });

  factory AuthUser.fromJson(Map<String, dynamic> json) {
    return AuthUser(
      id: json['id'] as String,
      name: json['name'] as String,
      isGuest: json['isGuest'] as bool? ?? false,
    );
  }

  final String id;
  final String name;
  final bool isGuest;

  Map<String, dynamic> toJson() => <String, dynamic>{
        'id': id,
        'name': name,
        'isGuest': isGuest,
      };

  @override
  bool operator ==(Object other) =>
      identical(this, other) ||
      other is AuthUser &&
          other.id == id &&
          other.name == name &&
          other.isGuest == isGuest;

  @override
  int get hashCode => Object.hash(id, name, isGuest);
}

/// Authentication payload containing JWT token and user profile.
class AuthResponse {
  const AuthResponse({
    required this.token,
    required this.user,
  });

  factory AuthResponse.fromJson(Map<String, dynamic> json) {
    return AuthResponse(
      token: json['token'] as String,
      user: AuthUser.fromJson(json['user'] as Map<String, dynamic>),
    );
  }

  final String token;
  final AuthUser user;
}

/// Thrown when an authentication request fails.
class AuthException implements Exception {
  const AuthException(this.message, {this.code});

  final String message;
  final String? code;

  @override
  String toString() => code != null ? 'AuthException($code: $message)' : 'AuthException($message)';
}

/// Abstract storage contract for persisting authentication tokens and profiles.
abstract class SessionStorage {
  Future<String?> getToken();
  Future<void> setToken(String token);
  Future<void> removeToken();

  Future<AuthUser?> getUser();
  Future<void> setUser(AuthUser user);
  Future<void> removeUser();

  Future<void> clear();
}

/// Default session storage backed by [SharedPreferences].
class PreferencesSessionStorage implements SessionStorage {
  PreferencesSessionStorage([SharedPreferences? preferences])
      : _prefsFuture = preferences != null ? Future<SharedPreferences>.value(preferences) : SharedPreferences.getInstance();

  final Future<SharedPreferences> _prefsFuture;

  static const String tokenKey = 'dicewars_token';
  static const String userKey = 'dicewars_user';

  @override
  Future<String?> getToken() async {
    final SharedPreferences prefs = await _prefsFuture;
    return prefs.getString(tokenKey);
  }

  @override
  Future<void> setToken(String token) async {
    final SharedPreferences prefs = await _prefsFuture;
    await prefs.setString(tokenKey, token);
  }

  @override
  Future<void> removeToken() async {
    final SharedPreferences prefs = await _prefsFuture;
    await prefs.remove(tokenKey);
  }

  @override
  Future<AuthUser?> getUser() async {
    final SharedPreferences prefs = await _prefsFuture;
    final String? userJson = prefs.getString(userKey);
    if (userJson == null) return null;
    try {
      final dynamic decoded = jsonDecode(userJson);
      if (decoded is Map<String, dynamic>) {
        return AuthUser.fromJson(decoded);
      }
    } catch (_) {}
    return null;
  }

  @override
  Future<void> setUser(AuthUser user) async {
    final SharedPreferences prefs = await _prefsFuture;
    await prefs.setString(userKey, jsonEncode(user.toJson()));
  }

  @override
  Future<void> removeUser() async {
    final SharedPreferences prefs = await _prefsFuture;
    await prefs.remove(userKey);
  }

  @override
  Future<void> clear() async {
    final SharedPreferences prefs = await _prefsFuture;
    await prefs.remove(tokenKey);
    await prefs.remove(userKey);
  }
}

/// In-memory session storage for testing and mock environments.
class InMemorySessionStorage implements SessionStorage {
  InMemorySessionStorage({String? initialToken, AuthUser? initialUser})
      : _token = initialToken,
        _user = initialUser;

  String? _token;
  AuthUser? _user;

  @override
  Future<String?> getToken() async => _token;

  @override
  Future<void> setToken(String token) async => _token = token;

  @override
  Future<void> removeToken() async => _token = null;

  @override
  Future<AuthUser?> getUser() async => _user;

  @override
  Future<void> setUser(AuthUser user) async => _user = user;

  @override
  Future<void> removeUser() async => _user = null;

  @override
  Future<void> clear() async {
    _token = null;
    _user = null;
  }
}

/// REST authentication client communicating with `/api/auth` (Ticket 07.1).
class AuthClient {
  AuthClient({
    String? serverUrl,
    http.Client? httpClient,
    SessionStorage? storage,
  })  : serverUrl = serverUrl ?? defaultServerUrl,
        _client = httpClient ?? http.Client(),
        _storage = storage ?? PreferencesSessionStorage();

  static const String defaultServerUrl = 'http://localhost:3001';

  final String serverUrl;
  final http.Client _client;
  final SessionStorage _storage;

  String? _token;
  AuthUser? _user;

  String? get token => _token;
  AuthUser? get user => _user;
  bool get isAuthenticated => _token != null;

  /// Restores session from persistent storage on startup.
  Future<void> restoreSession() async {
    _token = await _storage.getToken();
    _user = await _storage.getUser();
  }

  /// Ephemeral guest login (`POST /api/auth/guest`).
  Future<AuthResponse> loginAsGuest(String displayName) async {
    final Uri uri = Uri.parse('$serverUrl/api/auth/guest');
    final http.Response res = await _client.post(
      uri,
      headers: <String, String>{'Content-Type': 'application/json'},
      body: jsonEncode(<String, dynamic>{'displayName': displayName}),
    );

    return _handleAuthResponse(res, fallbackMessage: 'Guest login failed');
  }

  /// Account registration (`POST /api/auth/register`).
  Future<AuthResponse> register(String username, String password) async {
    final Uri uri = Uri.parse('$serverUrl/api/auth/register');
    final http.Response res = await _client.post(
      uri,
      headers: <String, String>{'Content-Type': 'application/json'},
      body: jsonEncode(<String, dynamic>{
        'username': username,
        'password': password,
      }),
    );

    return _handleAuthResponse(res, fallbackMessage: 'Registration failed');
  }

  /// Account login (`POST /api/auth/login`).
  Future<AuthResponse> login(String username, String password) async {
    final Uri uri = Uri.parse('$serverUrl/api/auth/login');
    final http.Response res = await _client.post(
      uri,
      headers: <String, String>{'Content-Type': 'application/json'},
      body: jsonEncode(<String, dynamic>{
        'username': username,
        'password': password,
      }),
    );

    return _handleAuthResponse(res, fallbackMessage: 'Login failed');
  }

  /// Renews an expiring JWT token (`POST /api/auth/refresh`).
  Future<String> refreshToken() async {
    if (_token == null) {
      throw const AuthException('No token to refresh', code: 'NO_TOKEN');
    }

    final Uri uri = Uri.parse('$serverUrl/api/auth/refresh');
    final http.Response res = await _client.post(
      uri,
      headers: <String, String>{
        'Content-Type': 'application/json',
        'Authorization': 'Bearer $_token',
      },
    );

    if (res.statusCode != 200) {
      final String message = _extractErrorMessage(res, fallback: 'Token refresh failed');
      throw AuthException(message, code: _extractErrorCode(res));
    }

    final dynamic data = jsonDecode(res.body);
    if (data is Map<String, dynamic> && data['token'] is String) {
      final String newToken = data['token'] as String;
      _token = newToken;
      await _storage.setToken(newToken);
      return newToken;
    }

    throw const AuthException('Invalid refresh response', code: 'INVALID_PAYLOAD');
  }

  /// Clears stored credentials and memory state.
  Future<void> logout() async {
    _token = null;
    _user = null;
    await _storage.clear();
  }

  Future<AuthResponse> _handleAuthResponse(http.Response res, {required String fallbackMessage}) async {
    if (res.statusCode >= 200 && res.statusCode < 300) {
      final dynamic body = jsonDecode(res.body);
      if (body is Map<String, dynamic>) {
        final AuthResponse auth = AuthResponse.fromJson(body);
        _token = auth.token;
        _user = auth.user;
        await _storage.setToken(auth.token);
        await _storage.setUser(auth.user);
        return auth;
      }
      throw const AuthException('Malformed auth payload', code: 'INVALID_PAYLOAD');
    }

    final String message = _extractErrorMessage(res, fallback: fallbackMessage);
    final String? code = _extractErrorCode(res);
    throw AuthException(message, code: code);
  }

  String _extractErrorMessage(http.Response res, {required String fallback}) {
    try {
      final dynamic decoded = jsonDecode(res.body);
      if (decoded is Map<String, dynamic>) {
        if (decoded['error'] is Map<String, dynamic>) {
          final dynamic msg = (decoded['error'] as Map<String, dynamic>)['message'];
          if (msg is String && msg.isNotEmpty) return msg;
        }
        if (decoded['message'] is String && (decoded['message'] as String).isNotEmpty) {
          return decoded['message'] as String;
        }
      }
    } catch (_) {}
    return fallback;
  }

  String? _extractErrorCode(http.Response res) {
    try {
      final dynamic decoded = jsonDecode(res.body);
      if (decoded is Map<String, dynamic> && decoded['error'] is Map<String, dynamic>) {
        final dynamic code = (decoded['error'] as Map<String, dynamic>)['code'];
        if (code is String) return code;
      }
    } catch (_) {}
    return null;
  }
}
