# Ticket 00.3: Strict Linter Rules & Analysis Options

- **Status**: pending
- **Priority**: 🔴 Critical
- **Depends on**: `02-pubspec-dependencies.md`
- **Target Path**: `packages/client_flutter/analysis_options.yaml`

## Description
Set up strict static analysis rules in `analysis_options.yaml` to enforce idiomatic, null-safe Dart code and consistent styling across the codebase.

## Tasks
- [ ] Configure `analysis_options.yaml` extending `package:flutter_lints/flutter.yaml`.
- [ ] Enable strict analyzer settings:
  ```yaml
  analyzer:
    language:
      strict-casts: true
      strict-inference: true
      strict-raw-types: true
    errors:
      missing_required_param: error
      missing_return: error
      todo: ignore
  ```
- [ ] Enable key pedantic linter rules:
  - `avoid_empty_else`: true
  - `avoid_relative_lib_imports`: true
  - `prefer_const_constructors`: true
  - `prefer_const_declarations`: true
  - `prefer_final_locals`: true
  - `unnecessary_nullable_for_final_variable_declarations`: true
  - `always_declare_return_types`: true
- [ ] Run `flutter analyze` and verify 0 issues are found.

## Acceptance Criteria
- [ ] `analysis_options.yaml` is configured with strict analysis rules.
- [ ] `flutter analyze` reports 0 warnings and 0 errors.
