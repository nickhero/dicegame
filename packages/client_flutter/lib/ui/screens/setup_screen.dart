import 'package:client_flutter/game/constants.dart';
import 'package:client_flutter/game/engine/map_generator.dart';
import 'package:client_flutter/game/engine/seeded_random.dart';
import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/game_config.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/player.dart';
import 'package:client_flutter/ui/screens/setup/map_preview_3d.dart';
import 'package:client_flutter/ui/screens/setup/player_slot_card.dart';
import 'package:client_flutter/ui/theme/palette.dart';
import 'package:client_flutter/ui/theme/tokens.dart';
import 'package:client_flutter/ui/theme/typography.dart';
import 'package:client_flutter/ui/widgets/game_card.dart';
import 'package:client_flutter/ui/widgets/segmented_pill.dart';
import 'package:client_flutter/ui/widgets/tactile_button.dart';
import 'package:flutter/material.dart';

class _SlotConfig {
  _SlotConfig({
    required this.name,
    required this.isHuman,
    required this.personality,
    required this.colorIndex,
  });

  String name;
  bool isHuman;
  AIPersonalityType personality;
  int colorIndex;
}

/// Match Setup Screen with interactive 3D map preview and configuration console (Ticket 05.3).
class SetupScreen extends StatefulWidget {
  const SetupScreen({
    super.key,
    this.initialConfig,
    this.initialSeed,
    this.onStartMatch,
    this.onBack,
  });

  final GameConfig? initialConfig;
  final int? initialSeed;
  final void Function(GameConfig config, int seed)? onStartMatch;
  final VoidCallback? onBack;

  @override
  State<SetupScreen> createState() => _SetupScreenState();
}

class _SetupScreenState extends State<SetupScreen> {
  late int _seed;
  late GridType _gridType;
  late int _territoryCount;
  late MapShape _shape;
  late bool _powerUps;
  late bool _fogOfWar;
  late bool _alliances;
  late bool _undoEnabled;

  final List<_SlotConfig> _slots = <_SlotConfig>[
    _SlotConfig(
      name: 'Player 1',
      isHuman: true,
      personality: AIPersonalityType.balanced,
      colorIndex: 0,
    ),
    _SlotConfig(
      name: 'Player 2',
      isHuman: false,
      personality: AIPersonalityType.aggressive,
      colorIndex: 1,
    ),
    _SlotConfig(
      name: 'Player 3',
      isHuman: false,
      personality: AIPersonalityType.turtle,
      colorIndex: 2,
    ),
    _SlotConfig(
      name: 'Player 4',
      isHuman: false,
      personality: AIPersonalityType.expansionist,
      colorIndex: 3,
    ),
  ];

  late GameState _previewState;

  @override
  void initState() {
    super.initState();
    final GameConfig cfg = widget.initialConfig ?? const GameConfig();
    _seed = widget.initialSeed ?? 42;
    _gridType = cfg.gridType;
    _territoryCount = cfg.territoryCount;
    _shape = cfg.mapShape;
    _powerUps = cfg.powerUps;
    _fogOfWar = cfg.fogOfWar;
    _alliances = cfg.alliances;
    _undoEnabled = cfg.undoEnabled;

    _regeneratePreview();
  }

  void _regeneratePreview() {
    final SeededRandom rng = SeededRandom(_seed);
    final GeneratedMap map = generateMap(
      _territoryCount,
      rng,
      gridType: _gridType,
      shape: _shape,
    );
    assignTerritories(map.territories, _slots.length, rng);

    final List<Player> players = <Player>[];
    for (int i = 0; i < _slots.length; i++) {
      players.add(
        Player.create(
          id: i,
          name: _slots[i].name,
          isHuman: _slots[i].isHuman,
          color: playerColors[_slots[i].colorIndex % playerColors.length],
        ),
      );
    }

    setState(() {
      _previewState = GameState.initial(
        territories: map.territories,
        players: players,
        seed: _seed,
        config: _currentConfig(),
      );
    });
  }

  GameConfig _currentConfig() {
    return GameConfig(
      playerCount: _slots.length,
      territoryCount: _territoryCount,
      gridType: _gridType,
      mapShape: _shape,
      powerUps: _powerUps,
      fogOfWar: _fogOfWar,
      alliances: _alliances,
      undoEnabled: _undoEnabled,
    );
  }

  void _addSlot() {
    if (_slots.length >= 6) return;
    setState(() {
      final int idx = _slots.length;
      _slots.add(
        _SlotConfig(
          name: 'Player ${idx + 1}',
          isHuman: false,
          personality: AIPersonalityType.cautious,
          colorIndex: idx,
        ),
      );
      _regeneratePreview();
    });
  }

  void _removeSlot(int index) {
    if (_slots.length <= 2) return;
    setState(() {
      _slots.removeAt(index);
      _regeneratePreview();
    });
  }

  void _rerollSeed() {
    setState(() {
      _seed = DateTime.now().millisecondsSinceEpoch % 1000000;
      _regeneratePreview();
    });
  }

  void _startMatch() {
    final GameConfig config = _currentConfig();
    widget.onStartMatch?.call(config, _seed);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Palette.board,
      body: SafeArea(
        child: LayoutBuilder(
          builder: (BuildContext context, BoxConstraints constraints) {
            final bool isLandscape = constraints.maxWidth > 800;

            return Column(
              children: <Widget>[
                // Top App Bar
                Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: Space.l,
                    vertical: Space.s,
                  ),
                  child: Row(
                    children: <Widget>[
                      IconButton(
                        icon: const Icon(Icons.arrow_back, color: Palette.textSecondary),
                        onPressed: widget.onBack ?? () => Navigator.of(context).maybePop(),
                      ),
                      const SizedBox(width: Space.s),
                      const Text('Match Setup', style: AppType.titleM),
                      const Spacer(),
                    ],
                  ),
                ),

                // Main Content
                Expanded(
                  child: isLandscape
                      ? Row(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: <Widget>[
                            // Left 55%: Live 3D Map Preview
                            Expanded(
                              flex: 55,
                              child: MapPreview3D(
                                state: _previewState,
                                seed: _seed,
                                onReroll: _rerollSeed,
                              ),
                            ),
                            // Right 45%: Configuration Console
                            Expanded(
                              flex: 45,
                              child: _buildSettingsConsole(),
                            ),
                          ],
                        )
                      : Column(
                          children: <Widget>[
                            SizedBox(
                              height: 240.0,
                              child: MapPreview3D(
                                state: _previewState,
                                seed: _seed,
                                onReroll: _rerollSeed,
                              ),
                            ),
                            Expanded(
                              child: _buildSettingsConsole(),
                            ),
                          ],
                        ),
                ),

                // Sticky Bottom Bar
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: Space.l,
                    vertical: Space.m,
                  ),
                  decoration: const BoxDecoration(
                    color: Color(0xE6121722),
                    border: Border(
                      top: BorderSide(color: Color(0x26FFFFFF), width: 1.0),
                    ),
                  ),
                  child: Row(
                    children: <Widget>[
                      Expanded(
                        child: Text(
                          '${_slots.length} Players • ${_gridType.name.toUpperCase()} • $_territoryCount lands • ${_shape.name.toUpperCase()}',
                          style: AppType.caption.copyWith(color: Palette.textSecondary),
                        ),
                      ),
                      TactileButton(
                        label: 'Start Match',
                        variant: ButtonVariant.primary,
                        onPressed: _startMatch,
                      ),
                    ],
                  ),
                ),
              ],
            );
          },
        ),
      ),
    );
  }

  Widget _buildSettingsConsole() {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(Space.l),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          // 1. Players Section
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: <Widget>[
              Text('PLAYERS (${_slots.length}/6)', style: AppType.label),
              if (_slots.length < 6)
                TactileButton(
                  label: '+ Add Player',
                  variant: ButtonVariant.ghost,
                  padding: const EdgeInsets.symmetric(horizontal: Space.s, vertical: Space.xxs),
                  onPressed: _addSlot,
                ),
            ],
          ),
          const SizedBox(height: Space.s),
          ...List<Widget>.generate(_slots.length, (int i) {
            final _SlotConfig slot = _slots[i];
            return Padding(
              padding: const EdgeInsets.only(bottom: Space.xs),
              child: PlayerSlotCard(
                slotIndex: i,
                name: slot.name,
                isHuman: slot.isHuman,
                personality: slot.personality,
                colorIndex: slot.colorIndex,
                canRemove: _slots.length > 2,
                onHumanChanged: (bool h) {
                  setState(() {
                    slot.isHuman = h;
                    _regeneratePreview();
                  });
                },
                onPersonalityChanged: (AIPersonalityType p) {
                  setState(() {
                    slot.personality = p;
                  });
                },
                onRemove: () => _removeSlot(i),
              ),
            );
          }),

          const SizedBox(height: Space.l),

          // 2. Map Configuration Section
          const Text('MAP GEOMETRY', style: AppType.label),
          const SizedBox(height: Space.s),
          GameCard(
            padding: const EdgeInsets.all(Space.m),
            radius: Radii.m,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                const Text('Grid Type', style: AppType.caption),
                const SizedBox(height: Space.xs),
                SegmentedPill<GridType>(
                  options: const <GridType>[GridType.hex, GridType.square],
                  selected: _gridType,
                  labelBuilder: (GridType g) => g == GridType.hex ? 'Hexagonal' : 'Square',
                  onChanged: (GridType g) {
                    setState(() {
                      _gridType = g;
                      _regeneratePreview();
                    });
                  },
                ),
                const SizedBox(height: Space.m),

                const Text('Territory Count', style: AppType.caption),
                const SizedBox(height: Space.xs),
                SegmentedPill<int>(
                  options: const <int>[20, 32, 44, 60],
                  selected: _territoryCount,
                  labelBuilder: (int c) {
                    switch (c) {
                      case 20:
                        return 'S (20)';
                      case 32:
                        return 'M (32)';
                      case 44:
                        return 'L (44)';
                      case 60:
                        return 'XL (60)';
                      default:
                        return '$c';
                    }
                  },
                  onChanged: (int c) {
                    setState(() {
                      _territoryCount = c;
                      _regeneratePreview();
                    });
                  },
                ),
                const SizedBox(height: Space.m),

                const Text('Map Shape', style: AppType.caption),
                const SizedBox(height: Space.xs),
                SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: MapShape.values.map((MapShape shape) {
                      final bool isSelected = shape == _shape;
                      return Padding(
                        padding: const EdgeInsets.only(right: Space.xs),
                        child: ChoiceChip(
                          label: Text(
                            shape.name.toUpperCase(),
                            style: AppType.caption.copyWith(
                              fontSize: 10.0,
                              fontWeight: FontWeight.w700,
                              color: isSelected ? Palette.ink : Palette.textSecondary,
                            ),
                          ),
                          selected: isSelected,
                          selectedColor: Palette.accent,
                          backgroundColor: Palette.surfaceHigh,
                          onSelected: (_) {
                            setState(() {
                              _shape = shape;
                              _regeneratePreview();
                            });
                          },
                        ),
                      );
                    }).toList(),
                  ),
                ),
              ],
            ),
          ),

          const SizedBox(height: Space.l),

          // 3. Modifiers Section
          const Text('RULES & MODIFIERS', style: AppType.label),
          const SizedBox(height: Space.s),
          GameCard(
            padding: const EdgeInsets.all(Space.m),
            radius: Radii.m,
            child: Material(
              color: Colors.transparent,
              child: Column(
                children: <Widget>[
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Tactical Power-Ups', style: AppType.body),
                    subtitle: const Text('Shield, Charge, Fortify & Reinforce tokens', style: AppType.caption),
                    value: _powerUps,
                    activeThumbColor: Palette.accent,
                    onChanged: (bool val) => setState(() => _powerUps = val),
                  ),
                  const Divider(color: Color(0x1AFFFFFF)),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Diplomatic Alliances', style: AppType.body),
                    subtitle: const Text('Non-aggression pacts with AI players', style: AppType.caption),
                    value: _alliances,
                    activeThumbColor: Palette.accent,
                    onChanged: (bool val) => setState(() => _alliances = val),
                  ),
                  const Divider(color: Color(0x1AFFFFFF)),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Fog of War', style: AppType.body),
                    subtitle: const Text('Hide enemy dice outside adjacent sight', style: AppType.caption),
                    value: _fogOfWar,
                    activeThumbColor: Palette.accent,
                    onChanged: (bool val) => setState(() => _fogOfWar = val),
                  ),
                  const Divider(color: Color(0x1AFFFFFF)),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Undo Enabled', style: AppType.body),
                    subtitle: const Text('Revert combat moves during human turn', style: AppType.caption),
                    value: _undoEnabled,
                    activeThumbColor: Palette.accent,
                    onChanged: (bool val) => setState(() => _undoEnabled = val),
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
