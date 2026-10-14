import 'dart:async';

import 'package:client_flutter/network/auth_client.dart';
import 'package:client_flutter/network/lobby_client.dart';
import 'package:client_flutter/ui/screens/menu/living_board_backdrop.dart';
import 'package:client_flutter/ui/theme/palette.dart';
import 'package:client_flutter/ui/theme/tokens.dart';
import 'package:client_flutter/ui/theme/typography.dart';
import 'package:client_flutter/ui/widgets/glass_panel.dart';
import 'package:client_flutter/ui/widgets/tactile_button.dart';
import 'package:flutter/material.dart';

/// Real-time multiplayer lobby browser (Ticket 07.5).
class LobbyScreen extends StatefulWidget {
  const LobbyScreen({
    required this.authClient,
    required this.lobbyClient,
    super.key,
    this.onJoinRoom,
    this.onLogout,
    this.onBack,
  });

  final AuthClient authClient;
  final LobbyClient lobbyClient;
  final ValueChanged<GameRoomSummary>? onJoinRoom;
  final VoidCallback? onLogout;
  final VoidCallback? onBack;

  @override
  State<LobbyScreen> createState() => _LobbyScreenState();
}

class _LobbyScreenState extends State<LobbyScreen> {
  List<GameRoomSummary> _rooms = <GameRoomSummary>[];
  bool _isLoading = true;
  String? _errorMessage;
  StreamSubscription<List<GameRoomSummary>>? _roomSub;
  Timer? _pollTimer;

  @override
  void initState() {
    super.initState();
    _roomSub = widget.lobbyClient.gameListStream.listen((List<GameRoomSummary> list) {
      if (!mounted) return;
      setState(() {
        _rooms = list;
        _isLoading = false;
        _errorMessage = null;
      });
    });

    _refreshRooms();
    _pollTimer = Timer.periodic(const Duration(seconds: 5), (_) => _refreshRooms());
  }

  @override
  void dispose() {
    _roomSub?.cancel();
    _pollTimer?.cancel();
    super.dispose();
  }

  Future<void> _refreshRooms() async {
    try {
      final List<GameRoomSummary> list = await widget.lobbyClient.getGames();
      if (mounted) {
        setState(() {
          _rooms = list;
          _isLoading = false;
          _errorMessage = null;
        });
      }
    } catch (err) {
      if (!mounted) return;
      if (err is AuthExpiredException) {
        widget.onLogout?.call();
        return;
      }
      setState(() {
        _isLoading = false;
        _errorMessage = 'Failed to load matches: $err';
      });
    }
  }

  Future<void> _joinRoom(GameRoomSummary room) async {
    try {
      await widget.lobbyClient.joinGame(room.id);
      if (mounted) {
        widget.onJoinRoom?.call(room);
      }
    } catch (err) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('Failed to join match: $err'),
          backgroundColor: Palette.defeat,
        ),
      );
    }
  }

  void _showCreateRoomModal() {
    final ScaffoldMessengerState messenger = ScaffoldMessenger.of(context);
    final TextEditingController nameCtrl = TextEditingController(text: 'Tactical Room');
    int selectedMaxPlayers = 4;
    String selectedShape = 'rectangle';
    int selectedTerritories = 28;
    bool enablePowerUps = true;
    bool enableFog = false;
    bool enableAlliances = false;

    showDialog<void>(
      context: context,
      barrierColor: const Color(0x990A0D13),
      builder: (BuildContext ctx) {
        return StatefulBuilder(
          builder: (BuildContext context, StateSetter setModalState) {
            return Dialog(
              backgroundColor: Colors.transparent,
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 480.0),
                child: GlassPanel(
                  padding: const EdgeInsets.all(Space.xl),
                  radius: Radii.l,
                  child: SingleChildScrollView(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: <Widget>[
                        Text('Create Match Room', style: AppType.titleM.copyWith(color: Palette.accent)),
                        const SizedBox(height: Space.l),

                        // Room Name
                        Text('Room Name', style: AppType.caption.copyWith(color: Palette.textSecondary)),
                        const SizedBox(height: Space.xs),
                        TextField(
                          key: const Key('create_room_name'),
                          controller: nameCtrl,
                          style: AppType.body.copyWith(color: Palette.textPrimary),
                          decoration: InputDecoration(
                            filled: true,
                            fillColor: const Color(0xB3121722),
                            contentPadding: const EdgeInsets.symmetric(horizontal: Space.m, vertical: Space.s),
                            border: OutlineInputBorder(
                              borderRadius: BorderRadius.circular(Radii.chip),
                              borderSide: const BorderSide(color: Color(0x33FFFFFF)),
                            ),
                          ),
                        ),
                        const SizedBox(height: Space.m),

                        // Max Players & Territories
                        Row(
                          children: <Widget>[
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: <Widget>[
                                  Text('Max Players', style: AppType.caption.copyWith(color: Palette.textSecondary)),
                                  const SizedBox(height: Space.xs),
                                  DropdownButtonFormField<int>(
                                    initialValue: selectedMaxPlayers,
                                    dropdownColor: Palette.surfaceHigh,
                                    decoration: InputDecoration(
                                      filled: true,
                                      fillColor: const Color(0xB3121722),
                                      contentPadding: const EdgeInsets.symmetric(horizontal: Space.m, vertical: Space.xs),
                                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(Radii.chip)),
                                    ),
                                    items: <int>[2, 3, 4, 5, 6, 7, 8].map((int count) {
                                      return DropdownMenuItem<int>(
                                        value: count,
                                        child: Text('$count Players', style: AppType.body),
                                      );
                                    }).toList(),
                                    onChanged: (int? v) {
                                      if (v != null) setModalState(() => selectedMaxPlayers = v);
                                    },
                                  ),
                                ],
                              ),
                            ),
                            const SizedBox(width: Space.m),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: <Widget>[
                                  Text('Territories', style: AppType.caption.copyWith(color: Palette.textSecondary)),
                                  const SizedBox(height: Space.xs),
                                  DropdownButtonFormField<int>(
                                    initialValue: selectedTerritories,
                                    dropdownColor: Palette.surfaceHigh,
                                    decoration: InputDecoration(
                                      filled: true,
                                      fillColor: const Color(0xB3121722),
                                      contentPadding: const EdgeInsets.symmetric(horizontal: Space.m, vertical: Space.xs),
                                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(Radii.chip)),
                                    ),
                                    items: <int>[20, 28, 40, 56].map((int count) {
                                      return DropdownMenuItem<int>(
                                        value: count,
                                        child: Text('$count', style: AppType.body),
                                      );
                                    }).toList(),
                                    onChanged: (int? v) {
                                      if (v != null) setModalState(() => selectedTerritories = v);
                                    },
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: Space.m),

                        // Map Shape
                        Text('Map Shape', style: AppType.caption.copyWith(color: Palette.textSecondary)),
                        const SizedBox(height: Space.xs),
                        DropdownButtonFormField<String>(
                          initialValue: selectedShape,
                          dropdownColor: Palette.surfaceHigh,
                          decoration: InputDecoration(
                            filled: true,
                            fillColor: const Color(0xB3121722),
                            contentPadding: const EdgeInsets.symmetric(horizontal: Space.m, vertical: Space.xs),
                            border: OutlineInputBorder(borderRadius: BorderRadius.circular(Radii.chip)),
                          ),
                          items: const <String>['rectangle', 'island', 'donut', 'ring'].map((String s) {
                            return DropdownMenuItem<String>(
                              value: s,
                              child: Text(s.toUpperCase(), style: AppType.body),
                            );
                          }).toList(),
                          onChanged: (String? v) {
                            if (v != null) setModalState(() => selectedShape = v);
                          },
                        ),
                        const SizedBox(height: Space.m),

                        // Toggles
                        SwitchListTile(
                          title: const Text('Power-Ups', style: AppType.body),
                          value: enablePowerUps,
                          activeThumbColor: Palette.accent,
                          onChanged: (bool v) => setModalState(() => enablePowerUps = v),
                        ),
                        SwitchListTile(
                          title: const Text('Fog of War', style: AppType.body),
                          value: enableFog,
                          activeThumbColor: Palette.accent,
                          onChanged: (bool v) => setModalState(() => enableFog = v),
                        ),
                        SwitchListTile(
                          title: const Text('Diplomatic Alliances', style: AppType.body),
                          value: enableAlliances,
                          activeThumbColor: Palette.accent,
                          onChanged: (bool v) => setModalState(() => enableAlliances = v),
                        ),
                        const SizedBox(height: Space.l),

                        // Action Buttons
                        Row(
                          children: <Widget>[
                            Expanded(
                              child: TactileButton(
                                label: 'Cancel',
                                variant: ButtonVariant.ghost,
                                onPressed: () => Navigator.of(ctx).pop(),
                              ),
                            ),
                            const SizedBox(width: Space.m),
                            Expanded(
                              child: TactileButton(
                                key: const Key('create_room_submit_btn'),
                                label: 'Create',
                                variant: ButtonVariant.primary,
                                onPressed: () async {
                                  Navigator.of(ctx).pop();
                                  try {
                                    final GameRoomSummary room = await widget.lobbyClient.createGame(
                                      CreateGameRequest(
                                        name: nameCtrl.text.trim().isEmpty ? 'Tactical Room' : nameCtrl.text.trim(),
                                        maxPlayers: selectedMaxPlayers,
                                        config: GameSetupSummary(
                                          mapShape: selectedShape,
                                          territoryCount: selectedTerritories,
                                          powerUps: enablePowerUps,
                                          fogOfWar: enableFog,
                                          alliances: enableAlliances,
                                        ),
                                      ),
                                    );
                                    if (mounted) {
                                      widget.onJoinRoom?.call(room);
                                    }
                                  } catch (err) {
                                    if (!mounted) return;
                                    messenger.showSnackBar(
                                      SnackBar(content: Text('Failed to create match: $err'), backgroundColor: Palette.defeat),
                                    );
                                  }
                                },
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            );
          },
        );
      },
    );
  }

  void _showInviteCodeDialog() {
    final ScaffoldMessengerState messenger = ScaffoldMessenger.of(context);
    final TextEditingController codeCtrl = TextEditingController();

    showDialog<void>(
      context: context,
      barrierColor: const Color(0x990A0D13),
      builder: (BuildContext ctx) {
        return Dialog(
          backgroundColor: Colors.transparent,
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 380.0),
            child: GlassPanel(
              padding: const EdgeInsets.all(Space.xl),
              radius: Radii.l,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: <Widget>[
                  Text('Join with Invite Code', style: AppType.titleM.copyWith(color: Palette.accent)),
                  const SizedBox(height: Space.m),
                  TextField(
                    key: const Key('invite_code_input'),
                    controller: codeCtrl,
                    style: AppType.body.copyWith(color: Palette.textPrimary),
                    textCapitalization: TextCapitalization.characters,
                    decoration: InputDecoration(
                      hintText: 'e.g. DW-8921',
                      filled: true,
                      fillColor: const Color(0xB3121722),
                      contentPadding: const EdgeInsets.symmetric(horizontal: Space.m, vertical: Space.s),
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(Radii.chip)),
                    ),
                  ),
                  const SizedBox(height: Space.l),
                  Row(
                    children: <Widget>[
                      Expanded(
                        child: TactileButton(
                          label: 'Cancel',
                          variant: ButtonVariant.ghost,
                          onPressed: () => Navigator.of(ctx).pop(),
                        ),
                      ),
                      const SizedBox(width: Space.m),
                      Expanded(
                        child: TactileButton(
                          key: const Key('invite_code_submit'),
                          label: 'Join',
                          variant: ButtonVariant.primary,
                          onPressed: () async {
                            final String code = codeCtrl.text.trim();
                            if (code.isEmpty) return;
                            Navigator.of(ctx).pop();
                            try {
                              final GameRoomSummary? room = await widget.lobbyClient.resolveInvite(code);
                              if (room != null && mounted) {
                                widget.onJoinRoom?.call(room);
                              }
                            } catch (err) {
                              if (!mounted) return;
                              messenger.showSnackBar(
                                SnackBar(content: Text('Invalid code: $err'), backgroundColor: Palette.defeat),
                              );
                            }
                          },
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }

  Widget _buildRoomItem(GameRoomSummary room) {
    final bool isWaiting = room.status == 'waiting';
    final bool isFull = room.playerCount >= room.maxPlayers;

    return Padding(
      padding: const EdgeInsets.only(bottom: Space.s),
      child: GlassPanel(
        padding: const EdgeInsets.all(Space.m),
        radius: Radii.m,
        child: Row(
          children: <Widget>[
            // Room Name & Host
            Expanded(
              flex: 3,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(
                    room.name,
                    style: AppType.body.copyWith(
                      color: Palette.textPrimary,
                      fontWeight: FontWeight.w700,
                    ),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  const SizedBox(height: Space.xxs),
                  Text(
                    'Host: ${room.creatorName}',
                    style: AppType.caption.copyWith(color: Palette.textSecondary),
                  ),
                ],
              ),
            ),

            // Capacity & Map Spec
            Expanded(
              flex: 2,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Row(
                    children: <Widget>[
                      const Icon(Icons.people_outline, size: 14.0, color: Palette.textSecondary),
                      const SizedBox(width: Space.xxs),
                      Text(
                        '${room.playerCount}/${room.maxPlayers}',
                        style: AppType.caption.copyWith(
                          color: isFull ? Palette.defeat : Palette.victory,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: Space.xxs),
                  Text(
                    '${room.config.mapShape.toUpperCase()} • ${room.config.territoryCount} Terr.',
                    style: AppType.caption.copyWith(color: Palette.textTertiary),
                  ),
                ],
              ),
            ),

            // Status Badge
            Container(
              padding: const EdgeInsets.symmetric(horizontal: Space.s, vertical: Space.xxs),
              decoration: BoxDecoration(
                color: isWaiting
                    ? Palette.victory.withValues(alpha: 0.15)
                    : Palette.warning.withValues(alpha: 0.15),
                borderRadius: BorderRadius.circular(Radii.chip),
                border: Border.all(
                  color: isWaiting ? Palette.victory : Palette.warning,
                  width: 1.0,
                ),
              ),
              child: Text(
                isWaiting ? 'WAITING' : 'IN GAME',
                style: AppType.caption.copyWith(
                  color: isWaiting ? Palette.victory : Palette.warning,
                  fontWeight: FontWeight.bold,
                  fontSize: 10.0,
                ),
              ),
            ),
            const SizedBox(width: Space.m),

            // Join / Spectate Button
            TactileButton(
              key: Key('join_room_${room.id}'),
              label: isWaiting ? (isFull ? 'Full' : 'Join') : 'Spectate',
              variant: isWaiting && !isFull ? ButtonVariant.primary : ButtonVariant.secondary,
              enabled: isWaiting ? !isFull : true,
              padding: const EdgeInsets.symmetric(horizontal: Space.m, vertical: Space.xs),
              onPressed: () => _joinRoom(room),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final AuthUser? user = widget.authClient.user;

    return Scaffold(
      backgroundColor: Palette.board,
      body: Stack(
        fit: StackFit.expand,
        children: <Widget>[
          const Positioned.fill(child: LivingBoardBackdrop()),
          SafeArea(
            child: Padding(
              padding: const EdgeInsets.all(Space.l),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: <Widget>[
                  // Top App Bar / Actions
                  GlassPanel(
                    padding: const EdgeInsets.symmetric(horizontal: Space.l, vertical: Space.m),
                    radius: Radii.l,
                    child: Row(
                      children: <Widget>[
                        IconButton(
                          icon: const Icon(Icons.arrow_back, color: Palette.textPrimary),
                          onPressed: widget.onBack,
                          tooltip: 'Back to Menu',
                        ),
                        const SizedBox(width: Space.s),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: <Widget>[
                              Text(
                                'GAME LOBBY',
                                style: AppType.titleM.copyWith(
                                  color: Palette.accent,
                                  fontWeight: FontWeight.w800,
                                ),
                              ),
                              if (user != null)
                                Text(
                                  '👤 ${user.name} ${user.isGuest ? '(Guest)' : ''}',
                                  style: AppType.caption.copyWith(color: Palette.victory),
                                ),
                            ],
                          ),
                        ),

                        // Action Buttons
                        TactileButton(
                          key: const Key('lobby_create_btn'),
                          label: '+ Create Room',
                          variant: ButtonVariant.primary,
                          onPressed: _showCreateRoomModal,
                        ),
                        const SizedBox(width: Space.s),
                        TactileButton(
                          key: const Key('lobby_invite_code_btn'),
                          label: 'Invite Code',
                          variant: ButtonVariant.secondary,
                          onPressed: _showInviteCodeDialog,
                        ),
                        const SizedBox(width: Space.s),
                        IconButton(
                          icon: const Icon(Icons.refresh, color: Palette.textSecondary),
                          tooltip: 'Refresh',
                          onPressed: _refreshRooms,
                        ),
                        IconButton(
                          icon: const Icon(Icons.logout, color: Palette.textSecondary),
                          tooltip: 'Log Out',
                          onPressed: () {
                            widget.authClient.logout();
                            widget.onLogout?.call();
                          },
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: Space.m),

                  // Room List Content
                  Expanded(
                    child: _isLoading
                        ? const Center(child: CircularProgressIndicator())
                        : _errorMessage != null
                            ? Center(
                                child: Column(
                                  mainAxisSize: MainAxisSize.min,
                                  children: <Widget>[
                                    Text(_errorMessage!, style: AppType.body.copyWith(color: Palette.defeat)),
                                    const SizedBox(height: Space.m),
                                    TactileButton(label: 'Retry', onPressed: _refreshRooms),
                                  ],
                                ),
                              )
                            : _rooms.isEmpty
                                ? Center(
                                    child: GlassPanel(
                                      padding: const EdgeInsets.all(Space.xl),
                                      radius: Radii.l,
                                      child: Column(
                                        mainAxisSize: MainAxisSize.min,
                                        children: <Widget>[
                                          const Icon(Icons.meeting_room_outlined, size: 48.0, color: Palette.textTertiary),
                                          const SizedBox(height: Space.m),
                                          const Text('No matches available — create one!', style: AppType.titleM),
                                          const SizedBox(height: Space.l),
                                          TactileButton(
                                            label: '+ Create Match Room',
                                            variant: ButtonVariant.primary,
                                            onPressed: _showCreateRoomModal,
                                          ),
                                        ],
                                      ),
                                    ),
                                  )
                                : ListView.builder(
                                    itemCount: _rooms.length,
                                    itemBuilder: (BuildContext context, int index) => _buildRoomItem(_rooms[index]),
                                  ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
