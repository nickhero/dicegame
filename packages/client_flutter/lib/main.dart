import 'package:client_flutter/ui/game/shaders/shader_registry.dart';
import 'package:client_flutter/ui/navigation/screen_flow.dart';
import 'package:client_flutter/ui/theme/app_theme.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await ShaderRegistry.load();
  runApp(
    const ProviderScope(
      child: DiceWarsApp(),
    ),
  );
}

/// Root widget for DiceWars configuring theme and singleplayer flow navigator.
class DiceWarsApp extends StatelessWidget {
  const DiceWarsApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'DiceWars',
      debugShowCheckedModeBanner: false,
      theme: buildAppTheme(),
      home: const SingleplayerFlowNavigator(),
    );
  }
}
