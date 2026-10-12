# Ticket 05.1: App Theme & Design System

- **Status**: pending
- **Priority**: 🟡 High
- **Depends on**: none
- **Target Path**: `packages/client_flutter/lib/ui/theme/` and `packages/client_flutter/lib/ui/widgets/`

## Description
Establish a cohesive dark tactical board game design system: custom color palettes, typography, tactile button components with press states, cards, and section headers.

## Tasks
- [ ] Create `game_colors.dart`:
  - Dark slate surface colors (`#0F172A`, `#1E293B`, `#334155`).
  - High-contrast player colors with matching translucent surface accents.
  - Accent colors for status (Victory green `#22C55E`, Defeat red `#EF4444`, Warning amber `#F59E0B`).
- [ ] Create `app_theme.dart`:
  - Configure `ThemeData` with crisp typography, card themes, and dialogue styles.
- [ ] Implement reusable components:
  - `GameButton`: Tactile button with 3D bevel or press animation.
  - `GameCard`: Elevated card container with subtle border.
  - `GameBadge`: Compact chip for counts, status, and turn indicators.

## Acceptance Criteria
- [ ] Theme applies consistently across all screens.
- [ ] Button widgets have tactile visual feedback on press/tap.
