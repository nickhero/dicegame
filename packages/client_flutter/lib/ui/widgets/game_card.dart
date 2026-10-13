import 'package:client_flutter/ui/theme/materials.dart';
import 'package:client_flutter/ui/theme/tokens.dart';
import 'package:flutter/widgets.dart';

/// Tactile slate card container (DS §4, Ticket 05.1).
class GameCard extends StatelessWidget {
  const GameCard({
    required this.child,
    super.key,
    this.padding = const EdgeInsets.all(Space.l),
    this.radius = Radii.l,
    this.width,
    this.height,
  });

  final Widget child;
  final EdgeInsetsGeometry padding;
  final double radius;
  final double? width;
  final double? height;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: width,
      height: height,
      padding: padding,
      decoration: Materials.card(radius: radius),
      child: child,
    );
  }
}
