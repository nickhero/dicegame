import 'package:client_flutter/network/auth_client.dart';
import 'package:client_flutter/ui/screens/menu/living_board_backdrop.dart';
import 'package:client_flutter/ui/theme/palette.dart';
import 'package:client_flutter/ui/theme/tokens.dart';
import 'package:client_flutter/ui/theme/typography.dart';
import 'package:client_flutter/ui/widgets/glass_panel.dart';
import 'package:client_flutter/ui/widgets/segmented_pill.dart';
import 'package:client_flutter/ui/widgets/tactile_button.dart';
import 'package:flutter/material.dart';

/// Authentication modes available on the login screen.
enum AuthMode {
  guest,
  login,
  register,
}

/// User authentication screen for multiplayer matches (Ticket 07.5).
class LoginScreen extends StatefulWidget {
  const LoginScreen({
    required this.authClient,
    super.key,
    this.onAuthenticated,
    this.onBack,
  });

  final AuthClient authClient;
  final ValueChanged<AuthResponse>? onAuthenticated;
  final VoidCallback? onBack;

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  AuthMode _mode = AuthMode.guest;
  bool _isLoading = false;
  String? _errorMessage;

  final TextEditingController _displayNameController = TextEditingController();
  final TextEditingController _usernameController = TextEditingController();
  final TextEditingController _passwordController = TextEditingController();
  final TextEditingController _confirmPasswordController = TextEditingController();

  @override
  void dispose() {
    _displayNameController.dispose();
    _usernameController.dispose();
    _passwordController.dispose();
    _confirmPasswordController.dispose();
    super.dispose();
  }

  void _switchMode(AuthMode mode) {
    if (_mode == mode) return;
    setState(() {
      _mode = mode;
      _errorMessage = null;
    });
  }

  Future<void> _handleSubmit() async {
    setState(() {
      _errorMessage = null;
      _isLoading = true;
    });

    try {
      AuthResponse response;
      switch (_mode) {
        case AuthMode.guest:
          final String name = _displayNameController.text.trim();
          if (name.isEmpty) {
            setState(() {
              _errorMessage = 'Please enter a display name';
              _isLoading = false;
            });
            return;
          }
          response = await widget.authClient.loginAsGuest(name);
          break;

        case AuthMode.login:
          final String username = _usernameController.text.trim();
          final String password = _passwordController.text;
          if (username.isEmpty || password.isEmpty) {
            setState(() {
              _errorMessage = 'Username and password are required';
              _isLoading = false;
            });
            return;
          }
          response = await widget.authClient.login(username, password);
          break;

        case AuthMode.register:
          final String username = _usernameController.text.trim();
          final String password = _passwordController.text;
          final String confirm = _confirmPasswordController.text;
          if (username.isEmpty) {
            setState(() {
              _errorMessage = 'Username is required';
              _isLoading = false;
            });
            return;
          }
          if (password.length < 8) {
            setState(() {
              _errorMessage = 'Password must be at least 8 characters';
              _isLoading = false;
            });
            return;
          }
          if (password != confirm) {
            setState(() {
              _errorMessage = 'Passwords do not match';
              _isLoading = false;
            });
            return;
          }
          response = await widget.authClient.register(username, password);
          break;
      }

      if (mounted) {
        setState(() => _isLoading = false);
        widget.onAuthenticated?.call(response);
      }
    } catch (err) {
      if (mounted) {
        setState(() {
          _errorMessage = err is Exception
              ? err.toString().replaceAll('Exception: ', '')
              : 'Authentication failed. Please check your credentials.';
          _isLoading = false;
        });
      }
    }
  }

  InputDecoration _inputDecoration(String hint, {Widget? prefixIcon}) {
    return InputDecoration(
      hintText: hint,
      hintStyle: AppType.body.copyWith(color: Palette.textTertiary),
      prefixIcon: prefixIcon,
      filled: true,
      fillColor: const Color(0xB3121722),
      contentPadding: const EdgeInsets.symmetric(horizontal: Space.m, vertical: Space.s),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(Radii.chip),
        borderSide: const BorderSide(color: Color(0x33FFFFFF)),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(Radii.chip),
        borderSide: const BorderSide(color: Color(0x33FFFFFF)),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(Radii.chip),
        borderSide: const BorderSide(color: Palette.accent, width: 1.5),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Palette.board,
      body: Stack(
        fit: StackFit.expand,
        children: <Widget>[
          const Positioned.fill(child: LivingBoardBackdrop()),
          SafeArea(
            child: Center(
              child: SingleChildScrollView(
                padding: const EdgeInsets.all(Space.l),
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 440.0),
                  child: GlassPanel(
                    padding: const EdgeInsets.all(Space.xl),
                    radius: Radii.xl,
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: <Widget>[
                        // Title header
                        Text(
                          'DICEWARS ONLINE',
                          style: AppType.displayM.copyWith(
                            color: Palette.accent,
                            letterSpacing: 1.5,
                          ),
                          textAlign: TextAlign.center,
                        ),
                        const SizedBox(height: Space.xxs),
                        Text(
                          'Multiplayer Tactical Conquest',
                          style: AppType.caption.copyWith(color: Palette.textSecondary),
                          textAlign: TextAlign.center,
                        ),
                        const SizedBox(height: Space.l),

                        // Mode selector
                        SegmentedPill<AuthMode>(
                          options: const <AuthMode>[
                            AuthMode.guest,
                            AuthMode.login,
                            AuthMode.register,
                          ],
                          selected: _mode,
                          onChanged: _switchMode,
                          labelBuilder: (AuthMode mode) {
                            switch (mode) {
                              case AuthMode.guest:
                                return 'Guest';
                              case AuthMode.login:
                                return 'Sign In';
                              case AuthMode.register:
                                return 'Register';
                            }
                          },
                        ),
                        const SizedBox(height: Space.l),

                        // Error message
                        if (_errorMessage != null) ...<Widget>[
                          Container(
                            padding: const EdgeInsets.all(Space.s),
                            decoration: BoxDecoration(
                              color: Palette.defeat.withValues(alpha: 0.15),
                              borderRadius: BorderRadius.circular(Radii.s),
                              border: Border.all(
                                color: Palette.defeat.withValues(alpha: 0.4),
                                width: 1.0,
                              ),
                            ),
                            child: Row(
                              children: <Widget>[
                                const Icon(Icons.error_outline, color: Palette.defeat, size: 18.0),
                                const SizedBox(width: Space.xs),
                                Expanded(
                                  child: Text(
                                    _errorMessage!,
                                    style: AppType.caption.copyWith(color: Palette.defeat),
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: Space.m),
                        ],

                        // Form fields
                        if (_mode == AuthMode.guest) ...<Widget>[
                          Text('Display Name', style: AppType.caption.copyWith(color: Palette.textSecondary)),
                          const SizedBox(height: Space.xs),
                          TextField(
                            key: const Key('login_guest_name'),
                            controller: _displayNameController,
                            style: AppType.body.copyWith(color: Palette.textPrimary),
                            decoration: _inputDecoration('e.g. Commander Nova', prefixIcon: const Icon(Icons.person_outline, size: 18.0, color: Palette.textSecondary)),
                            onSubmitted: (_) => _handleSubmit(),
                          ),
                        ] else ...<Widget>[
                          Text('Username', style: AppType.caption.copyWith(color: Palette.textSecondary)),
                          const SizedBox(height: Space.xs),
                          TextField(
                            key: const Key('login_username'),
                            controller: _usernameController,
                            style: AppType.body.copyWith(color: Palette.textPrimary),
                            decoration: _inputDecoration('Enter username', prefixIcon: const Icon(Icons.account_circle_outlined, size: 18.0, color: Palette.textSecondary)),
                          ),
                          const SizedBox(height: Space.m),
                          Text('Password', style: AppType.caption.copyWith(color: Palette.textSecondary)),
                          const SizedBox(height: Space.xs),
                          TextField(
                            key: const Key('login_password'),
                            controller: _passwordController,
                            obscureText: true,
                            style: AppType.body.copyWith(color: Palette.textPrimary),
                            decoration: _inputDecoration(
                              _mode == AuthMode.register ? 'Min 8 characters' : 'Enter password',
                              prefixIcon: const Icon(Icons.lock_outline, size: 18.0, color: Palette.textSecondary),
                            ),
                            onSubmitted: (_) {
                              if (_mode == AuthMode.login) _handleSubmit();
                            },
                          ),
                          if (_mode == AuthMode.register) ...<Widget>[
                            const SizedBox(height: Space.m),
                            Text('Confirm Password', style: AppType.caption.copyWith(color: Palette.textSecondary)),
                            const SizedBox(height: Space.xs),
                            TextField(
                              key: const Key('login_confirm_password'),
                              controller: _confirmPasswordController,
                              obscureText: true,
                              style: AppType.body.copyWith(color: Palette.textPrimary),
                              decoration: _inputDecoration('Re-enter password', prefixIcon: const Icon(Icons.lock_reset, size: 18.0, color: Palette.textSecondary)),
                              onSubmitted: (_) => _handleSubmit(),
                            ),
                          ],
                        ],
                        const SizedBox(height: Space.xl),

                        // Action button
                        TactileButton(
                          key: const Key('login_submit_btn'),
                          label: _isLoading
                              ? 'Connecting...'
                              : _mode == AuthMode.guest
                                  ? '▶ Play as Guest'
                                  : _mode == AuthMode.login
                                      ? 'Sign In'
                                      : 'Create Account',
                          variant: ButtonVariant.primary,
                          enabled: !_isLoading,
                          onPressed: _handleSubmit,
                        ),
                        const SizedBox(height: Space.m),

                        // Back button
                        TactileButton(
                          key: const Key('login_back_btn'),
                          label: '← Back to Main Menu',
                          variant: ButtonVariant.ghost,
                          onPressed: widget.onBack,
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
