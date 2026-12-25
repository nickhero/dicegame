import 'package:client_flutter/network/game_socket_service.dart';
import 'package:client_flutter/ui/theme/palette.dart';
import 'package:client_flutter/ui/theme/tokens.dart';
import 'package:client_flutter/ui/theme/typography.dart';
import 'package:client_flutter/ui/widgets/glass_panel.dart';
import 'package:client_flutter/ui/widgets/tactile_button.dart';
import 'package:flutter/material.dart';

/// Floating trigger button for the in-game chat sheet with an unread badge (Ticket 07.5).
class InGameChatTrigger extends StatelessWidget {
  const InGameChatTrigger({
    required this.onPressed,
    super.key,
    this.unreadCount = 0,
  });

  final VoidCallback onPressed;
  final int unreadCount;

  @override
  Widget build(BuildContext context) {
    return Stack(
      clipBehavior: Clip.none,
      children: <Widget>[
        GlassPanel(
          padding: const EdgeInsets.symmetric(horizontal: Space.m, vertical: Space.xs),
          radius: Radii.chip,
          child: InkWell(
            onTap: onPressed,
            borderRadius: BorderRadius.circular(Radii.chip),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                const Icon(Icons.chat_bubble_outline, size: 16.0, color: Palette.textPrimary),
                const SizedBox(width: Space.xs),
                Text(
                  'Chat',
                  style: AppType.caption.copyWith(
                    color: Palette.textPrimary,
                    fontWeight: FontWeight.bold,
                  ),
                ),
              ],
            ),
          ),
        ),
        if (unreadCount > 0)
          Positioned(
            top: -4.0,
            right: -4.0,
            child: Container(
              padding: const EdgeInsets.all(4.0),
              decoration: const BoxDecoration(
                color: Palette.defeat,
                shape: BoxShape.circle,
              ),
              constraints: const BoxConstraints(minWidth: 18.0, minHeight: 18.0),
              child: Center(
                child: Text(
                  unreadCount > 9 ? '9+' : '$unreadCount',
                  style: AppType.caption.copyWith(
                    color: Colors.white,
                    fontSize: 10.0,
                    fontWeight: FontWeight.bold,
                  ),
                ),
              ),
            ),
          ),
      ],
    );
  }
}

/// Slide-out or modal in-game chat sheet displaying player messages (Ticket 07.5).
class InGameChatSheet extends StatefulWidget {
  const InGameChatSheet({
    required this.messages,
    required this.onSendMessage,
    super.key,
    this.onClose,
  });

  final List<ChatMessagePayload> messages;
  final ValueChanged<String> onSendMessage;
  final VoidCallback? onClose;

  @override
  State<InGameChatSheet> createState() => _InGameChatSheetState();
}

class _InGameChatSheetState extends State<InGameChatSheet> {
  final TextEditingController _textController = TextEditingController();
  final ScrollController _scrollController = ScrollController();

  @override
  void initState() {
    super.initState();
    _scrollToBottom();
  }

  @override
  void didUpdateWidget(covariant InGameChatSheet oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.messages.length != oldWidget.messages.length) {
      _scrollToBottom();
    }
  }

  @override
  void dispose() {
    _textController.dispose();
    _scrollController.dispose();
    super.dispose();
  }

  void _scrollToBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scrollController.hasClients) {
        _scrollController.animateTo(
          _scrollController.position.maxScrollExtent,
          duration: AppDurations.short,
          curve: AppCurves.settle,
        );
      }
    });
  }

  void _handleSend() {
    final String text = _textController.text.trim();
    if (text.isEmpty) return;
    widget.onSendMessage(text);
    _textController.clear();
  }

  @override
  Widget build(BuildContext context) {
    return ConstrainedBox(
      constraints: const BoxConstraints(maxHeight: 380.0, maxWidth: 500.0),
      child: GlassPanel(
        padding: const EdgeInsets.all(Space.m),
        radius: Radii.l,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            // Header
            Row(
              children: <Widget>[
                const Icon(Icons.chat_bubble_outline, size: 18.0, color: Palette.accent),
                const SizedBox(width: Space.xs),
                Text('Match Chat', style: AppType.titleM.copyWith(color: Palette.accent)),
                const Spacer(),
                IconButton(
                  icon: const Icon(Icons.close, size: 20.0, color: Palette.textSecondary),
                  onPressed: widget.onClose ?? () => Navigator.of(context).pop(),
                  tooltip: 'Close Chat',
                ),
              ],
            ),
            const Divider(color: Color(0x33FFFFFF)),

            // Messages List
            Expanded(
              child: widget.messages.isEmpty
                  ? Center(
                      child: Text(
                        'No match messages yet.',
                        style: AppType.caption.copyWith(color: Palette.textTertiary),
                      ),
                    )
                  : ListView.builder(
                      controller: _scrollController,
                      itemCount: widget.messages.length,
                      itemBuilder: (BuildContext context, int index) {
                        final ChatMessagePayload msg = widget.messages[index];
                        final PlayerRamp ramp = PlayerPalette.forPlayer(msg.playerIndex);

                        return Padding(
                          padding: const EdgeInsets.symmetric(vertical: Space.xxs),
                          child: RichText(
                            text: TextSpan(
                              style: AppType.body,
                              children: <TextSpan>[
                                TextSpan(
                                  text: '${msg.senderName}: ',
                                  style: AppType.body.copyWith(
                                    color: ramp.base,
                                    fontWeight: FontWeight.bold,
                                  ),
                                ),
                                TextSpan(
                                  text: msg.message,
                                  style: AppType.body.copyWith(color: Palette.textPrimary),
                                ),
                              ],
                            ),
                          ),
                        );
                      },
                    ),
            ),
            const SizedBox(height: Space.s),

            // Input Row
            Row(
              children: <Widget>[
                Expanded(
                  child: TextField(
                    key: const Key('in_game_chat_input'),
                    controller: _textController,
                    style: AppType.body.copyWith(color: Palette.textPrimary),
                    decoration: InputDecoration(
                      hintText: 'Type message...',
                      hintStyle: AppType.caption.copyWith(color: Palette.textTertiary),
                      filled: true,
                      fillColor: const Color(0xB3121722),
                      contentPadding: const EdgeInsets.symmetric(horizontal: Space.m, vertical: Space.xs),
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(Radii.chip)),
                    ),
                    onSubmitted: (_) => _handleSend(),
                  ),
                ),
                const SizedBox(width: Space.s),
                TactileButton(
                  key: const Key('in_game_chat_send_btn'),
                  label: 'Send',
                  variant: ButtonVariant.primary,
                  padding: const EdgeInsets.symmetric(horizontal: Space.m, vertical: Space.xs),
                  onPressed: _handleSend,
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
