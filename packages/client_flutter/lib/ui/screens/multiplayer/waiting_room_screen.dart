import 'dart:async';

import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/network/auth_client.dart';
import 'package:client_flutter/network/game_socket_service.dart';
import 'package:client_flutter/network/lobby_client.dart';
import 'package:client_flutter/ui/screens/menu/living_board_backdrop.dart';
import 'package:client_flutter/ui/theme/palette.dart';
import 'package:client_flutter/ui/theme/tokens.dart';
import 'package:client_flutter/ui/theme/typography.dart';
import 'package:client_flutter/ui/widgets/glass_panel.dart';
import 'package:client_flutter/ui/widgets/player_sigil_avatar.dart';
import 'package:client_flutter/ui/widgets/tactile_button.dart';
import 'package:flutter/material.dart';

/// Representation of a player slot in the waiting room.
class WaitingRoomPlayerSlot {
  WaitingRoomPlayerSlot({
    required this.slotIndex,
    required this.name,
    this.isAI = false,
    this.personality,
    this.ready = false,
    this.connected = true,
    this.userId,
  });

  final int slotIndex;
  String name;
  bool isAI;
  String? personality;
  bool ready;
  bool connected;
  String? userId;
}

/// Multiplayer waiting room screen with slot management and live chat (Ticket 07.5).
class WaitingRoomScreen extends StatefulWidget {
  const WaitingRoomScreen({
    required this.gameId,
    required this.authClient,
    required this.lobbyClient,
    required this.socketService,
    super.key,
    this.initialRoom,
    this.onLeave,
    this.onGameStarted,
  });

  final String gameId;
  final AuthClient authClient;
  final LobbyClient lobbyClient;
  final GameSocketService socketService;
  final GameRoomSummary? initialRoom;
  final VoidCallback? onLeave;
  final ValueChanged<GameState>? onGameStarted;

  @override
  State<WaitingRoomScreen> createState() => _WaitingRoomScreenState();
}

class _WaitingRoomScreenState extends State<WaitingRoomScreen> {
  late final List<WaitingRoomPlayerSlot?> _slots;
  late int _maxPlayers;
  late String _roomName;
  bool _isCreator = false;
  bool _isLocalReady = false;
  bool _isConnecting = true;
  String? _statusMessage;

  final List<ChatMessagePayload> _chatMessages = <ChatMessagePayload>[];
  final TextEditingController _chatController = TextEditingController();
  final ScrollController _chatScrollController = ScrollController();

  final List<StreamSubscription<dynamic>> _subscriptions = <StreamSubscription<dynamic>>[];

  @override
  void initState() {
    super.initState();
    _maxPlayers = widget.initialRoom?.maxPlayers ?? 4;
    _roomName = widget.initialRoom?.name ?? 'Match Room';
    _slots = List<WaitingRoomPlayerSlot?>.filled(_maxPlayers, null);

    final String? currentUserId = widget.authClient.user?.id;
    final String? currentUserName = widget.authClient.user?.name;

    if (widget.initialRoom != null && currentUserName != null) {
      _isCreator = widget.initialRoom!.creatorName == currentUserName;
    }

    // Initialize slot 0 for creator if known
    if (_isCreator && currentUserName != null) {
      _slots[0] = WaitingRoomPlayerSlot(
        slotIndex: 0,
        name: currentUserName,
        userId: currentUserId,
        ready: true,
      );
      _isLocalReady = true;
    }

    _setupSocketListeners();
    _connectAndJoin();
  }

  @override
  void dispose() {
    for (final StreamSubscription<dynamic> sub in _subscriptions) {
      sub.cancel();
    }
    _chatController.dispose();
    _chatScrollController.dispose();
    super.dispose();
  }

  void _setupSocketListeners() {
    // 1. Player joined
    _subscriptions.add(
      widget.socketService.playerJoinedStream.listen((PlayerJoinedPayload payload) {
        if (!mounted) return;
        setState(() {
          if (payload.playerIndex >= 0 && payload.playerIndex < _maxPlayers) {
            _slots[payload.playerIndex] = WaitingRoomPlayerSlot(
              slotIndex: payload.playerIndex,
              name: payload.name,
              isAI: payload.isAI,
              personality: payload.personality,
              ready: payload.isAI,
              userId: payload.userId,
            );
          }
        });
      }),
    );

    // 2. Player left
    _subscriptions.add(
      widget.socketService.playerLeftStream.listen((PlayerLeftPayload payload) {
        if (!mounted) return;
        setState(() {
          if (payload.playerIndex >= 0 && payload.playerIndex < _maxPlayers) {
            _slots[payload.playerIndex] = null;
          }
        });
      }),
    );

    // 3. Ready state changes
    _subscriptions.add(
      widget.socketService.readyStateStream.listen((ReadyStatePayload payload) {
        if (!mounted) return;
        setState(() {
          for (final WaitingRoomPlayerSlot? slot in _slots) {
            if (slot != null && slot.userId == payload.userId) {
              slot.ready = payload.ready;
            }
          }
          if (payload.userId == widget.authClient.user?.id) {
            _isLocalReady = payload.ready;
          }
        });
      }),
    );

    // 4. Pre-match room chat
    _subscriptions.add(
      widget.socketService.chatStream.listen((ChatMessagePayload chat) {
        if (!mounted) return;
        setState(() {
          _chatMessages.add(chat);
        });
        _scrollChatToBottom();
      }),
    );

    // 5. Match started -> Initial GameState
    _subscriptions.add(
      widget.socketService.stateStream.listen((GameState state) {
        if (!mounted) return;
        widget.onGameStarted?.call(state);
      }),
    );

    // 6. Errors
    _subscriptions.add(
      widget.socketService.errorStream.listen((String error) {
        if (!mounted) return;
        setState(() => _statusMessage = error);
      }),
    );
  }

  Future<void> _connectAndJoin() async {
    setState(() => _isConnecting = true);

    widget.socketService.connect();
    final SocketAckResult ack = await widget.socketService.joinGame(widget.gameId);

    if (!mounted) return;
    setState(() => _isConnecting = false);

    if (ack.success && ack.data is Map<String, dynamic>) {
      final Map<String, dynamic> data = ack.data as Map<String, dynamic>;
      final int? serverMax = (data['maxPlayers'] as num?)?.toInt();
      if (serverMax != null && serverMax != _maxPlayers) {
        setState(() {
          _maxPlayers = serverMax;
          while (_slots.length < _maxPlayers) {
            _slots.add(null);
          }
        });
      }

      final List<dynamic>? players = data['players'] as List<dynamic>?;
      if (players != null) {
        setState(() {
          for (final dynamic raw in players) {
            if (raw is Map<String, dynamic>) {
              final int idx = (raw['index'] as num?)?.toInt() ?? 0;
              if (idx >= 0 && idx < _slots.length) {
                final String? uid = raw['userId'] as String?;
                final bool isReady = raw['ready'] as bool? ?? false;
                _slots[idx] = WaitingRoomPlayerSlot(
                  slotIndex: idx,
                  name: raw['name'] as String? ?? 'Player ${idx + 1}',
                  isAI: raw['isAI'] as bool? ?? false,
                  personality: raw['personality'] as String?,
                  ready: isReady,
                  userId: uid,
                );
                if (uid == widget.authClient.user?.id) {
                  _isLocalReady = isReady;
                }
              }
            }
          }
        });
      }
    } else if (!ack.success) {
      setState(() => _statusMessage = ack.errorMessage ?? 'Failed to join game room');
    }
  }

  void _scrollChatToBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_chatScrollController.hasClients) {
        _chatScrollController.animateTo(
          _chatScrollController.position.maxScrollExtent,
          duration: AppDurations.short,
          curve: AppCurves.settle,
        );
      }
    });
  }

  Future<void> _toggleReady() async {
    final SocketAckResult ack = await widget.socketService.ready();
    if (ack.success) {
      setState(() {
        _isLocalReady = !_isLocalReady;
        for (final WaitingRoomPlayerSlot? slot in _slots) {
          if (slot != null && slot.userId == widget.authClient.user?.id) {
            slot.ready = _isLocalReady;
          }
        }
      });
    }
  }

  Future<void> _startMatch() async {
    final SocketAckResult ack = await widget.socketService.startGame(widget.gameId);
    if (!ack.success && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(ack.errorMessage ?? 'Cannot start match yet'),
          backgroundColor: Palette.defeat,
        ),
      );
    }
  }

  Future<void> _addAI(int slotIndex) async {
    final SocketAckResult ack = await widget.socketService.addAI(widget.gameId, slotIndex);
    if (!ack.success && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(ack.errorMessage ?? 'Failed to add AI'), backgroundColor: Palette.defeat),
      );
    }
  }

  Future<void> _removeAI(int slotIndex) async {
    final SocketAckResult ack = await widget.socketService.removeAI(widget.gameId, slotIndex);
    if (!ack.success && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(ack.errorMessage ?? 'Failed to remove AI'), backgroundColor: Palette.defeat),
      );
    }
  }

  Future<void> _swapSlot(int targetSlotIndex) async {
    final SocketAckResult ack = await widget.socketService.swapSlot(widget.gameId, targetSlotIndex);
    if (!ack.success && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(ack.errorMessage ?? 'Failed to swap slot'), backgroundColor: Palette.defeat),
      );
    }
  }

  void _sendChatMessage() {
    final String text = _chatController.text.trim();
    if (text.isEmpty) return;
    widget.socketService.sendChat(text);
    _chatController.clear();
  }

  Future<void> _leaveRoom() async {
    try {
      await widget.socketService.leaveGame();
    } catch (_) {}
    try {
      await widget.lobbyClient.leaveGame(widget.gameId);
    } catch (_) {}
    widget.onLeave?.call();
  }

  bool get _canStartMatch {
    final List<WaitingRoomPlayerSlot> active = _slots.whereType<WaitingRoomPlayerSlot>().toList();
    if (active.length < 2) return false;
    return active.every((WaitingRoomPlayerSlot slot) => slot.ready);
  }

  Widget _buildSlotCard(int index) {
    final WaitingRoomPlayerSlot? slot = index < _slots.length ? _slots[index] : null;
    final String? myUserId = widget.authClient.user?.id;
    final bool isMe = slot != null && slot.userId == myUserId;
    final PlayerRamp ramp = PlayerPalette.forPlayer(index);

    if (slot == null) {
      // Empty slot
      return GlassPanel(
        padding: const EdgeInsets.symmetric(horizontal: Space.m, vertical: Space.s),
        radius: Radii.m,
        child: Row(
          children: <Widget>[
            Container(
              width: 36.0,
              height: 36.0,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                border: Border.all(color: Palette.textTertiary.withValues(alpha: 0.4), width: 1.5),
              ),
              child: Center(
                child: Text(
                  '${index + 1}',
                  style: AppType.caption.copyWith(color: Palette.textTertiary),
                ),
              ),
            ),
            const SizedBox(width: Space.m),
            Expanded(
              child: Text(
                'Open Slot',
                style: AppType.body.copyWith(color: Palette.textTertiary, fontStyle: FontStyle.italic),
              ),
            ),
            if (_isCreator)
              TactileButton(
                key: Key('add_ai_btn_$index'),
                label: '+ Add AI',
                variant: ButtonVariant.secondary,
                padding: const EdgeInsets.symmetric(horizontal: Space.s, vertical: Space.xxs),
                onPressed: () => _addAI(index),
              )
            else
              TactileButton(
                key: Key('swap_slot_btn_$index'),
                label: 'Move Here',
                variant: ButtonVariant.ghost,
                padding: const EdgeInsets.symmetric(horizontal: Space.s, vertical: Space.xxs),
                onPressed: () => _swapSlot(index),
              ),
          ],
        ),
      );
    }

    // Occupied Slot
    return GlassPanel(
      padding: const EdgeInsets.symmetric(horizontal: Space.m, vertical: Space.s),
      radius: Radii.m,
      child: Row(
        children: <Widget>[
          PlayerSigilAvatar(
            playerIndex: index,
            size: 36.0,
          ),
          const SizedBox(width: Space.m),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Row(
                  children: <Widget>[
                    Flexible(
                      child: Text(
                        slot.name,
                        style: AppType.body.copyWith(
                          color: isMe ? ramp.base : Palette.textPrimary,
                          fontWeight: FontWeight.bold,
                        ),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    if (isMe)
                      Text(
                        ' (You)',
                        style: AppType.caption.copyWith(color: ramp.base),
                      ),
                    if (slot.isAI)
                      Container(
                        margin: const EdgeInsets.only(left: Space.xs),
                        padding: const EdgeInsets.symmetric(horizontal: Space.xs, vertical: 2.0),
                        decoration: BoxDecoration(
                          color: Palette.surfaceHigh,
                          borderRadius: BorderRadius.circular(Radii.chip),
                        ),
                        child: Text(
                          slot.personality?.toUpperCase() ?? 'AI',
                          style: AppType.caption.copyWith(color: Palette.textSecondary, fontSize: 9.0),
                        ),
                      ),
                  ],
                ),
                Text(
                  slot.isAI ? 'Computer Opponent' : 'Human Player',
                  style: AppType.caption.copyWith(color: Palette.textTertiary),
                ),
              ],
            ),
          ),

          // Ready Status Badge
          Container(
            padding: const EdgeInsets.symmetric(horizontal: Space.s, vertical: Space.xxs),
            decoration: BoxDecoration(
              color: slot.ready
                  ? Palette.victory.withValues(alpha: 0.15)
                  : Palette.warning.withValues(alpha: 0.15),
              borderRadius: BorderRadius.circular(Radii.chip),
              border: Border.all(
                color: slot.ready ? Palette.victory : Palette.warning,
                width: 1.0,
              ),
            ),
            child: Text(
              slot.ready ? 'READY' : 'NOT READY',
              style: AppType.caption.copyWith(
                color: slot.ready ? Palette.victory : Palette.warning,
                fontWeight: FontWeight.bold,
                fontSize: 10.0,
              ),
            ),
          ),

          // Remove AI Button if Host
          if (_isCreator && slot.isAI) ...<Widget>[
            const SizedBox(width: Space.s),
            IconButton(
              key: Key('remove_ai_btn_$index'),
              icon: const Icon(Icons.close, size: 18.0, color: Palette.defeat),
              tooltip: 'Remove AI',
              onPressed: () => _removeAI(index),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildChatPane() {
    return GlassPanel(
      padding: const EdgeInsets.all(Space.m),
      radius: Radii.l,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Text(
            'Room Chat',
            style: AppType.titleM.copyWith(color: Palette.textSecondary),
          ),
          const SizedBox(height: Space.s),

          // Message stream
          Expanded(
            child: _chatMessages.isEmpty
                ? Center(
                    child: Text(
                      'No messages yet. Say hello!',
                      style: AppType.caption.copyWith(color: Palette.textTertiary),
                    ),
                  )
                : ListView.builder(
                    controller: _chatScrollController,
                    itemCount: _chatMessages.length,
                    itemBuilder: (BuildContext context, int index) {
                      final ChatMessagePayload chat = _chatMessages[index];
                      final PlayerRamp senderRamp = PlayerPalette.forPlayer(chat.playerIndex);

                      return Padding(
                        padding: const EdgeInsets.only(bottom: Space.xs),
                        child: RichText(
                          text: TextSpan(
                            style: AppType.caption,
                            children: <TextSpan>[
                              TextSpan(
                                text: '${chat.senderName}: ',
                                style: AppType.caption.copyWith(
                                  color: senderRamp.base,
                                  fontWeight: FontWeight.bold,
                                ),
                              ),
                              TextSpan(
                                text: chat.message,
                                style: AppType.caption.copyWith(color: Palette.textPrimary),
                              ),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
          ),
          const SizedBox(height: Space.s),

          // Chat Input Row
          Row(
            children: <Widget>[
              Expanded(
                child: TextField(
                  key: const Key('waiting_room_chat_input'),
                  controller: _chatController,
                  style: AppType.body.copyWith(color: Palette.textPrimary),
                  decoration: InputDecoration(
                    hintText: 'Type a message...',
                    hintStyle: AppType.caption.copyWith(color: Palette.textTertiary),
                    filled: true,
                    fillColor: const Color(0xB3121722),
                    contentPadding: const EdgeInsets.symmetric(horizontal: Space.m, vertical: Space.xs),
                    border: OutlineInputBorder(borderRadius: BorderRadius.circular(Radii.chip)),
                  ),
                  onSubmitted: (_) => _sendChatMessage(),
                ),
              ),
              const SizedBox(width: Space.s),
              TactileButton(
                key: const Key('waiting_room_chat_send'),
                label: 'Send',
                variant: ButtonVariant.primary,
                padding: const EdgeInsets.symmetric(horizontal: Space.m, vertical: Space.xs),
                onPressed: _sendChatMessage,
              ),
            ],
          ),
        ],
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
            child: Padding(
              padding: const EdgeInsets.all(Space.l),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: <Widget>[
                  // Header Bar
                  GlassPanel(
                    padding: const EdgeInsets.symmetric(horizontal: Space.l, vertical: Space.m),
                    radius: Radii.l,
                    child: Row(
                      children: <Widget>[
                        TactileButton(
                          key: const Key('waiting_room_leave_btn'),
                          label: '← Leave',
                          variant: ButtonVariant.ghost,
                          padding: const EdgeInsets.symmetric(horizontal: Space.m, vertical: Space.xs),
                          onPressed: _leaveRoom,
                        ),
                        const SizedBox(width: Space.m),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: <Widget>[
                              Text(
                                _roomName,
                                style: AppType.titleM.copyWith(color: Palette.accent, fontWeight: FontWeight.bold),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                              ),
                              Text(
                                _isConnecting ? 'Connecting to match...' : 'Match Waiting Room',
                                style: AppType.caption.copyWith(color: Palette.textSecondary),
                              ),
                            ],
                          ),
                        ),
                        if (_statusMessage != null)
                          Text(
                            _statusMessage!,
                            style: AppType.caption.copyWith(color: Palette.defeat),
                          ),
                      ],
                    ),
                  ),
                  const SizedBox(height: Space.m),

                  // Main 2-column or flex content
                  Expanded(
                    child: LayoutBuilder(
                      builder: (BuildContext context, BoxConstraints constraints) {
                        final bool isWide = constraints.maxWidth > 700;

                        final Widget slotsColumn = Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: <Widget>[
                            Text('Player Slots', style: AppType.titleM.copyWith(color: Palette.textSecondary)),
                            const SizedBox(height: Space.s),
                            Expanded(
                              child: ListView.separated(
                                itemCount: _maxPlayers,
                                separatorBuilder: (_, __) => const SizedBox(height: Space.s),
                                itemBuilder: (BuildContext context, int index) => _buildSlotCard(index),
                              ),
                            ),
                            const SizedBox(height: Space.m),

                            // Bottom Buttons: Ready toggle & Start Game
                            Row(
                              children: <Widget>[
                                Expanded(
                                  child: TactileButton(
                                    key: const Key('ready_toggle_btn'),
                                    label: _isLocalReady ? 'Not Ready' : 'Ready',
                                    variant: _isLocalReady ? ButtonVariant.secondary : ButtonVariant.primary,
                                    onPressed: _toggleReady,
                                  ),
                                ),
                                if (_isCreator) ...<Widget>[
                                  const SizedBox(width: Space.m),
                                  Expanded(
                                    child: TactileButton(
                                      key: const Key('start_match_btn'),
                                      label: '▶ Start Match',
                                      variant: ButtonVariant.primary,
                                      enabled: _canStartMatch,
                                      playerColor: Palette.victory,
                                      onPressed: _canStartMatch ? _startMatch : null,
                                    ),
                                  ),
                                ],
                              ],
                            ),
                          ],
                        );

                        if (isWide) {
                          return Row(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: <Widget>[
                              Expanded(flex: 3, child: slotsColumn),
                              const SizedBox(width: Space.l),
                              Expanded(flex: 2, child: _buildChatPane()),
                            ],
                          );
                        } else {
                          return Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: <Widget>[
                              Expanded(flex: 3, child: slotsColumn),
                              const SizedBox(height: Space.m),
                              Expanded(flex: 2, child: _buildChatPane()),
                            ],
                          );
                        }
                      },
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
