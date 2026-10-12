# Ticket 00.5: Verification & Headless CI Smoke Test

- **Status**: pending
- **Priority**: 🔴 Critical
- **Depends on**: `04-package-json-scripts.md`
- **Target Path**: `packages/client_flutter/test/smoke_test.dart`

## Description
Create an initial headless smoke test to verify the Flutter test runner, Riverpod container initialization, and basic headless test infrastructure in the terminal.

## Tasks
- [ ] Create `packages/client_flutter/test/smoke_test.dart`.
- [ ] Assert that `ProviderContainer` initializes cleanly and basic unit tests execute.
- [ ] Run `flutter test` headlessly in terminal.
- [ ] Verify execution time and zero failures.

## Acceptance Criteria
- [ ] `flutter test test/smoke_test.dart` passes cleanly.
- [ ] Setup phase 00 is fully complete and verified.
