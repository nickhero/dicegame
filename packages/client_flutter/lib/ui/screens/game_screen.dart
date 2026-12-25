import 'dart:async';

import 'package:client_flutter/controllers/game_controller.dart';
import 'package:client_flutter/controllers/online_game_controller.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/player.dart';
import 'package:client_flutter/game/models/territory.dart';
import 'package:client_flutter/game/utils/graph_utils.dart';
import 'package:client_flutter/network/game_socket_service.dart';
import 'package:client_flutter/ui/battle/battle_stage.dart';
import 'package:client_flutter/ui/battle/battle_tier.dart';
import 'package:client_flutter/ui/game/map_widget.dart';
import 'package:client_flutter/ui/screens/hud/end_turn_orb.dart';
import 'package:client_flutter/ui/screens/hud/event_toasts.dart';
import 'package:client_flutter/ui/screens/hud/in_game_chat_sheet.dart';
import 'package:client_flutter/ui/screens/hud/player_ribbon.dart';
import 'package:client_flutter/ui/screens/hud/territory_inspector.dart';
import 'package:client_flutter/ui/theme/palette.dart';
import 'package:client_flutter/ui/theme/tokens.dart';
import 'package:client_flutter/ui/theme/typography.dart';
import 'package:client_flutter/ui/widgets/glass_panel.dart';
import 'package:client_flutter/ui/widgets/tactile_button.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

/// The In-Game Screen with the tactical map and floating glass HUD (Ticket 05.4, DS §1, §4).
class GameScreen extends StatefulWidget {
  const GameScreen({
    required this.controller,
    super.key,
    this.onSurrender,
    this.chatStream,
    this.onSendChatMessage,
  });

  final GameController controller;
  final VoidCallback? onSurrender;
  final Stream<ChatMessagePayload>? chatStream;
  final ValueChanged<String>? onSendChatMessage;

  @override
  State<GameScreen> createState() => _GameScreenState();
}

class _GameScreenState extends State<GameScreen> {
  final List<String> _recentEvents = <String>[];
  final List<ChatMessagePayload> _chatMessages = <ChatMessagePayload>[];
  int _unreadChatCount = 0;
  bool _isChatOpen = false;
  final FocusNode _focusNode = FocusNode();
  StreamSubscription<String>? _toastSub;
  StreamSubscription<BattleEvent>? _battleSub;
  StreamSubscription<ChatMessagePayload>? _chatSub;
  BattleEvent? _currentBattle;
  BattleTier _currentBattleTier = BattleTier.t1Stage;

  @override
  void initState() {
    super.initState();
    _toastSub = widget.controller.toastStream.listen((String msg) {
      if (!mounted) return;
      setState(() {
        _recentEvents.add(msg);
        if (_recentEvents.length > 10) {
          _recentEvents.removeAt(0);
        }
      });
    });

    _battleSub = widget.controller.battleEventStream.listen((BattleEvent event) {
      if (!mounted) return;
      final String outcome = event.conquered ? 'took' : 'attacked';
      final String msg = 'P${event.attackerPlayerIndex} $outcome #${event.defenderId} (${event.attackerTotal}v${event.defenderTotal})';
      final BattleTier tier = BattleTierResolver.resolve(
        event: event,
        localPlayerIndex: widget.controller.localPlayerIndex,
        speed: widget.controller.gameSpeed,
      );

      setState(() {
        _recentEvents.add(msg);
        if (_recentEvents.length > 10) {
          _recentEvents.removeAt(0);
        }
        if (tier != BattleTier.t0Inline) {
          _currentBattle = event;
          _currentBattleTier = tier;
        }
      });
    });

    final Stream<ChatMessagePayload>? chatIn = widget.chatStream ??
        (widget.controller is OnlineGameController
            ? (widget.controller as OnlineGameController).socketService.chatStream
            : null);
    if (chatIn != null) {
      _chatSub = chatIn.listen((ChatMessagePayload chat) {
        if (!mounted) return;
        setState(() {
          _chatMessages.add(chat);
          if (!_isChatOpen) {
            _unreadChatCount++;
          }
        });
      });
    }
  }

  @override
  void dispose() {
    _toastSub?.cancel();
    _battleSub?.cancel();
    _chatSub?.cancel();
    _focusNode.dispose();
    super.dispose();
  }

  void _showChatModal() {
    setState(() {
      _isChatOpen = true;
      _unreadChatCount = 0;
    });

    final ValueChanged<String> sendCallback = widget.onSendChatMessage ??
        (widget.controller is OnlineGameController
            ? (widget.controller as OnlineGameController).socketService.sendChat
            : (_) {});

    showDialog<void>(
      context: context,
      barrierColor: const Color(0x990A0D13),
      builder: (BuildContext ctx) {
        return Dialog(
          backgroundColor: Colors.transparent,
          child: InGameChatSheet(
            messages: _chatMessages,
            onSendMessage: sendCallback,
            onClose: () => Navigator.of(ctx).pop(),
          ),
        );
      },
    ).then((_) {
      if (mounted) {
        setState(() => _isChatOpen = false);
      }
    });
  }

  int _calculateLCC(GameState state, int playerIndex) {
    final List<int> owned = state.territories
        .where((Territory t) => t.ownerIndex == playerIndex)
        .map((Territory t) => t.id)
        .toList();
    return largestContiguousGroup(owned, state.adjacency);
  }

  void _handleKeyEvent(KeyEvent event) {
    if (event is! KeyDownEvent) return;

    if (event.logicalKey == LogicalKeyboardKey.space ||
        event.logicalKey == LogicalKeyboardKey.enter) {
      if (widget.controller.isHumanTurn) {
        widget.controller.endTurn();
      }
    } else if (event.logicalKey == LogicalKeyboardKey.keyZ) {
      if (widget.controller.canUndo()) {
        widget.controller.undo();
      }
    } else if (event.logicalKey == LogicalKeyboardKey.escape) {
      if (widget.controller.state.selectedTerritoryId != null) {
        widget.controller.selectTerritory(widget.controller.state.selectedTerritoryId!);
      }
    } else if (event.logicalKey == LogicalKeyboardKey.digit1) {
      widget.controller.setSpeed(GameSpeed.normal);
      setState(() {});
    } else if (event.logicalKey == LogicalKeyboardKey.digit2) {
      widget.controller.setSpeed(GameSpeed.fast);
      setState(() {});
    } else if (event.logicalKey == LogicalKeyboardKey.digit3) {
      widget.controller.setSpeed(GameSpeed.instant);
      setState(() {});
    }
  }

  void _showPauseMenu() {
    showDialog<void>(
      context: context,
      barrierColor: const Color(0x990A0D13),
      builder: (BuildContext context) {
        return Dialog(
          backgroundColor: Colors.transparent,
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 360.0),
            child: GlassPanel(
              padding: const EdgeInsets.all(Space.xl),
              radius: Radii.l,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: <Widget>[
                  const Text('Match Paused', style: AppType.titleM),
                  const SizedBox(height: Space.l),
                  TactileButton(
                    label: 'Resume Match',
                    variant: ButtonVariant.primary,
                    onPressed: () => Navigator.of(context).pop(),
                  ),
                  const SizedBox(height: Space.m),
                  TactileButton(
                    label: 'Surrender / Exit',
                    variant: ButtonVariant.danger,
                    onPressed: () {
                      Navigator.of(context).pop();
                      widget.controller.surrender();
                      widget.onSurrender?.call();
                    },
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    return KeyboardListener(
      focusNode: _focusNode,
      autofocus: true,
      onKeyEvent: _handleKeyEvent,
      child: Scaffold(
        backgroundColor: Palette.board,
        body: ValueListenableBuilder<GameState>(
          valueListenable: widget.controller.stateListenable,
          builder: (BuildContext context, GameState state, _) {
            final Player currentPlayer = state.players[state.currentPlayerIndex];
            final PlayerRamp ramp = PlayerPalette.forPlayer(currentPlayer.id);
            final bool isHuman = widget.controller.isHumanTurn;
            final int lcc = _calculateLCC(state, currentPlayer.id);

            final int? selectedId = state.selectedTerritoryId;
            final Territory? selectedTerritory = selectedId != null
                ? state.territories.where((Territory t) => t.id == selectedId).firstOrNull
                : null;

            return Stack(
              fit: StackFit.expand,
              children: <Widget>[
                // 1. Full-screen Tactical Map
                Positioned.fill(
                  child: MapWidget(
                    state: state,
                    controller: widget.controller,
                    occlusion: const EdgeInsets.only(
                      top: 72.0,
                      bottom: 84.0,
                    ),
                  ),
                ),

                // 2. Top-Left: Player Ribbon
                Positioned(
                  top: Space.m,
                  left: Space.m,
                  child: SafeArea(
                    child: PlayerRibbon(
                      state: state,
                      activePlayerIndex: currentPlayer.id,
                    ),
                  ),
                ),

                // 3. Top-Right: Chat trigger + Pause / Options Menu Button
                Positioned(
                  top: Space.m,
                  right: Space.m,
                  child: SafeArea(
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: <Widget>[
                        if (widget.chatStream != null ||
                            widget.onSendChatMessage != null ||
                            widget.controller is OnlineGameController) ...<Widget>[
                          InGameChatTrigger(
                            onPressed: _showChatModal,
                            unreadCount: _unreadChatCount,
                          ),
                          const SizedBox(width: Space.s),
                        ],
                        GlassPanel(
                          padding: const EdgeInsets.all(Space.xs),
                          radius: Radii.chip,
                          child: IconButton(
                            icon: const Icon(Icons.pause, size: 20.0),
                            color: Palette.textPrimary,
                            tooltip: 'Pause Menu',
                            onPressed: _showPauseMenu,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),

                // 4. Bottom-Left: Recent Event Toasts
                Positioned(
                  bottom: Space.m,
                  left: Space.m,
                  child: SafeArea(
                    child: EventToasts(events: _recentEvents),
                  ),
                ),

                // 5. Contextual Territory Inspector (when territory is selected)
                if (selectedTerritory != null)
                  Positioned(
                    bottom: 96.0,
                    left: 0,
                    right: 0,
                    child: Center(
                      child: TerritoryInspector(
                        territory: selectedTerritory,
                        isOwnedByHuman: selectedTerritory.ownerIndex == widget.controller.localPlayerIndex,
                        onUsePowerUp: () {
                          // Trigger power-up activation if supported
                        },
                        onDeselect: () {
                          widget.controller.selectTerritory(selectedTerritory.id);
                        },
                      ),
                    ),
                  ),

                // 6. Bottom-Right: End Turn Orb Cluster
                Positioned(
                  bottom: Space.m,
                  right: Space.m,
                  child: SafeArea(
                    child: EndTurnOrb(
                      isHumanTurn: isHuman,
                      activePlayerName: currentPlayer.name,
                      activePlayerColor: ramp.base,
                      projectedReinforcements: lcc,
                      canUndo: widget.controller.canUndo(),
                      speed: widget.controller.gameSpeed,
                      onEndTurn: widget.controller.endTurn,
                      onUndo: widget.controller.undo,
                      onSpeedChanged: (GameSpeed s) {
                        widget.controller.setSpeed(s);
                        setState(() {});
                      },
                    ),
                  ),
                ),

                // 7. Tactical Battle Stage Overlay (Ticket 05.5)
                if (_currentBattle != null)
                  Positioned.fill(
                    child: BattleStage(
                      event: _currentBattle!,
                      attackerName:
                          state.players[_currentBattle!.attackerPlayerIndex].name,
                      defenderName:
                          state.players[_currentBattle!.defenderPlayerIndex].name,
                      tier: _currentBattleTier,
                      onDismiss: () => setState(() => _currentBattle = null),
                    ),
                  ),
              ],
            );
          },
        ),
      ),
    );
  }
}
