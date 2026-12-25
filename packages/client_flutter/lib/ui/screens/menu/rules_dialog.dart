import 'package:client_flutter/game/engine/dice_battle.dart';
import 'package:client_flutter/ui/game/painters/highlight_painter.dart';
import 'package:client_flutter/ui/theme/palette.dart';
import 'package:client_flutter/ui/theme/tokens.dart';
import 'package:client_flutter/ui/theme/typography.dart';
import 'package:client_flutter/ui/widgets/glass_panel.dart';
import 'package:client_flutter/ui/widgets/tactile_button.dart';
import 'package:flutter/material.dart';

/// Interactive multi-card rules dialog with probability mini-table (Ticket 05.2).
class RulesDialog extends StatefulWidget {
  const RulesDialog({super.key});

  @override
  State<RulesDialog> createState() => _RulesDialogState();
}

class _RulesDialogState extends State<RulesDialog> {
  final PageController _pageController = PageController();
  int _currentPage = 0;

  static const List<({String title, String subtitle, String body, IconData icon})> _cards =
      <({String title, String subtitle, String body, IconData icon})>[
    (
      title: 'Board & Conquest',
      subtitle: 'Hexagonal & Square Grids',
      body:
          'DiceWars is fought across a procedural tabletop divided into territories. '
          'Each territory contains between 1 and 8 army dice. Tap one of your territories '
          '(must have at least 2 dice) to select it, then tap an adjacent enemy territory to launch an assault.',
      icon: Icons.hexagon_outlined,
    ),
    (
      title: 'Dice Battles',
      subtitle: 'Attacker vs Defender',
      body:
          'When attacking, all dice on both territories are rolled. The player with the higher total sum wins! '
          'Crucial rule: In case of a tie, the DEFENDER wins. On victory, all attacker dice except 1 advance into the conquered territory.',
      icon: Icons.casino_outlined,
    ),
    (
      title: 'Reinforcements (LCC)',
      subtitle: 'Largest Connected Component',
      body:
          'At the end of your turn, you receive reinforcement dice equal to the size of your '
          'Largest Connected Component (LCC) of territories. Reinforcements are distributed randomly across your lands (up to max 8 dice per territory).',
      icon: Icons.hub_outlined,
    ),
    (
      title: 'Tactical Power-Ups',
      subtitle: 'Shield, Charge, Fortify, Reinforce',
      body:
          'Territories can spawn special tactical tokens:\n'
          '• ⚡ Charge: +2 extra dice rolled when attacking.\n'
          '• 🛡 Shield: +3 defense bonus when under assault.\n'
          '• 🏰 Fortify: Move up to 3 dice to an adjacent owned land.\n'
          '• ➕ Reinforce: Add +2 dice instantly.',
      icon: Icons.bolt,
    ),
    (
      title: 'Diplomatic Alliances',
      subtitle: 'AI Negotiation & Pacts',
      body:
          'In matches with alliances enabled, AI players can propose non-aggression pacts. '
          'Allies will not attack each other. You may betray an alliance at any time by attacking an ally, but all other players will remember!',
      icon: Icons.handshake_outlined,
    ),
  ];

  @override
  void dispose() {
    _pageController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Dialog(
      backgroundColor: Colors.transparent,
      insetPadding: const EdgeInsets.symmetric(horizontal: 24.0, vertical: 32.0),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 640.0, maxHeight: 600.0),
        child: GlassPanel(
          padding: const EdgeInsets.all(Space.l),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              // Header
              Row(
                children: <Widget>[
                  const Icon(Icons.menu_book, color: Palette.accent, size: 24.0),
                  const SizedBox(width: Space.s),
                  const Text('How to Play', style: AppType.titleM),
                  const Spacer(),
                  IconButton(
                    icon: const Icon(Icons.close, color: Palette.textSecondary),
                    onPressed: () => Navigator.of(context).pop(),
                  ),
                ],
              ),
              const Divider(color: Color(0x1FFFFFFF), height: Space.l),

              // Page Content
              Expanded(
                child: PageView.builder(
                  controller: _pageController,
                  itemCount: _cards.length + 1, // +1 for battle probability table
                  onPageChanged: (int page) {
                    setState(() => _currentPage = page);
                  },
                  itemBuilder: (BuildContext context, int index) {
                    if (index < _cards.length) {
                      final ({String body, IconData icon, String subtitle, String title}) card = _cards[index];
                      return SingleChildScrollView(
                        child: Padding(
                          padding: const EdgeInsets.all(Space.m),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: <Widget>[
                              Row(
                                children: <Widget>[
                                  Container(
                                    padding: const EdgeInsets.all(Space.s),
                                    decoration: BoxDecoration(
                                      color: Palette.accent.withValues(alpha: 0.15),
                                      borderRadius: BorderRadius.circular(Radii.m),
                                      border: Border.all(
                                        color: Palette.accent.withValues(alpha: 0.35),
                                      ),
                                    ),
                                    child: Icon(card.icon, color: Palette.accent, size: 28.0),
                                  ),
                                  const SizedBox(width: Space.m),
                                  Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: <Widget>[
                                      Text(card.title, style: AppType.titleM),
                                      Text(card.subtitle, style: AppType.caption),
                                    ],
                                  ),
                                ],
                              ),
                              const SizedBox(height: Space.l),
                              Text(card.body, style: AppType.body),
                            ],
                          ),
                        ),
                      );
                    } else {
                      // Battle Probability Heatmap Page
                      return SingleChildScrollView(
                        child: Padding(
                          padding: const EdgeInsets.all(Space.m),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: <Widget>[
                              const Text('Battle Win Probability Matrix', style: AppType.titleM),
                              const Text('Attacker Dice (Rows) vs Defender Dice (Columns)', style: AppType.caption),
                              const SizedBox(height: Space.m),
                              _buildProbabilityMatrix(),
                            ],
                          ),
                        ),
                      );
                    }
                  },
                ),
              ),

              const SizedBox(height: Space.m),

              // Footer: Dot Indicators + Nav
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: <Widget>[
                  // Dot indicator
                  Row(
                    children: List<Widget>.generate(_cards.length + 1, (int i) {
                      final bool active = i == _currentPage;
                      return Container(
                        margin: const EdgeInsets.symmetric(horizontal: 3.0),
                        width: active ? 18.0 : 6.0,
                        height: 6.0,
                        decoration: BoxDecoration(
                          color: active ? Palette.accent : Palette.surfaceRaised,
                          borderRadius: BorderRadius.circular(3.0),
                        ),
                      );
                    }),
                  ),

                  // Close button
                  TactileButton(
                    label: 'Got it',
                    variant: ButtonVariant.primary,
                    padding: const EdgeInsets.symmetric(horizontal: Space.l, vertical: Space.s),
                    onPressed: () => Navigator.of(context).pop(),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildProbabilityMatrix() {
    return Table(
      defaultVerticalAlignment: TableCellVerticalAlignment.middle,
      children: <TableRow>[
        // Header row
        TableRow(
          children: <Widget>[
            const SizedBox(),
            ...List<Widget>.generate(8, (int def) {
              return Center(
                child: Text('D${def + 1}', style: AppType.caption.copyWith(fontWeight: FontWeight.w700)),
              );
            }),
          ],
        ),
        // Data rows
        ...List<TableRow>.generate(8, (int atk) {
          final int attackerDice = atk + 1;
          return TableRow(
            children: <Widget>[
              Center(
                child: Text('A$attackerDice', style: AppType.caption.copyWith(fontWeight: FontWeight.w700)),
              ),
              ...List<Widget>.generate(8, (int def) {
                final int defenderDice = def + 1;
                final double prob = estimateWinProbability(attackerDice, defenderDice);
                final Color cellColor = oddsColor(prob);
                final int pct = (prob * 100).round();

                return Container(
                  margin: const EdgeInsets.all(2.0),
                  padding: const EdgeInsets.symmetric(vertical: 4.0),
                  decoration: BoxDecoration(
                    color: cellColor.withValues(alpha: 0.25),
                    borderRadius: BorderRadius.circular(4.0),
                    border: Border.all(color: cellColor.withValues(alpha: 0.50), width: 0.5),
                  ),
                  child: Center(
                    child: Text(
                      '$pct%',
                      style: AppType.caption.copyWith(
                        fontSize: 10.0,
                        fontWeight: FontWeight.w700,
                        color: cellColor,
                      ),
                    ),
                  ),
                );
              }),
            ],
          );
        }),
      ],
    );
  }
}
