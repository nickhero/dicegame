import 'dart:math' as math;
import 'package:flutter/material.dart';
import '../theme/graphics_tier.dart';

enum ParticlePreset {
  sparks,
  dust,
  confetti,
  shieldShards,
}

class Particle {
  double x = 0.0;
  double y = 0.0;
  double vx = 0.0;
  double vy = 0.0;
  double life = 0.0;
  double maxLife = 1.0;
  double size = 4.0;
  Color color = Colors.white;
  ParticlePreset preset = ParticlePreset.sparks;
  bool active = false;

  void reset() {
    active = false;
  }
}

/// High-performance pooled particle system for impact, dust, and confetti effects.
class ParticleSystem {
  ParticleSystem({
    this.tier = GraphicsTier.full,
    this.reduceMotion = false,
  }) {
    final int maxCapacity = reduceMotion ? 24 : (tier == GraphicsTier.full ? 240 : 60);
    _pool = List.generate(maxCapacity, (_) => Particle());
  }

  final GraphicsTier tier;
  final bool reduceMotion;
  late final List<Particle> _pool;
  final math.Random _random = math.Random();

  int get maxParticles => _pool.length;
  int get activeCount => _pool.where((p) => p.active).length;

  /// Spawns an explosion of particles at [origin] according to [preset].
  void spawn({
    required Offset origin,
    required ParticlePreset preset,
    required Color color,
    int count = 16,
  }) {
    if (reduceMotion) {
      count = math.min(count, 8);
    } else if (tier == GraphicsTier.lite) {
      count = math.min(count, 12);
    }

    int spawned = 0;
    for (final p in _pool) {
      if (spawned >= count) break;
      if (p.active) continue;

      p.active = true;
      p.x = origin.dx;
      p.y = origin.dy;
      p.preset = preset;
      p.color = color;

      final angle = _random.nextDouble() * 2 * math.pi;
      final speed = switch (preset) {
        ParticlePreset.sparks => 60.0 + _random.nextDouble() * 140.0,
        ParticlePreset.dust => 20.0 + _random.nextDouble() * 40.0,
        ParticlePreset.confetti => 40.0 + _random.nextDouble() * 100.0,
        ParticlePreset.shieldShards => 100.0 + _random.nextDouble() * 180.0,
      };

      p.vx = math.cos(angle) * speed;
      p.vy = math.sin(angle) * speed;
      p.life = 0.0;
      p.maxLife = switch (preset) {
        ParticlePreset.sparks => 0.35 + _random.nextDouble() * 0.25,
        ParticlePreset.dust => 0.40 + _random.nextDouble() * 0.30,
        ParticlePreset.confetti => 0.80 + _random.nextDouble() * 0.50,
        ParticlePreset.shieldShards => 0.30 + _random.nextDouble() * 0.20,
      };
      p.size = switch (preset) {
        ParticlePreset.sparks => 2.5 + _random.nextDouble() * 2.0,
        ParticlePreset.dust => 6.0 + _random.nextDouble() * 6.0,
        ParticlePreset.confetti => 5.0 + _random.nextDouble() * 4.0,
        ParticlePreset.shieldShards => 3.5 + _random.nextDouble() * 3.0,
      };
      spawned++;
    }
  }

  /// Updates physics and lifespans for all active particles.
  void update(double deltaSeconds) {
    for (final p in _pool) {
      if (!p.active) continue;

      p.life += deltaSeconds;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }

      // Physics integration
      p.x += p.vx * deltaSeconds;
      p.y += p.vy * deltaSeconds;

      // Friction / gravity
      if (p.preset == ParticlePreset.confetti) {
        p.vy += 80.0 * deltaSeconds; // Gravity
        p.vx *= 0.98;
      } else {
        p.vx *= 0.92;
        p.vy *= 0.92;
      }
    }
  }

  /// Renders all active particles on [canvas].
  void paint(Canvas canvas) {
    final paint = Paint()..isAntiAlias = true;

    for (final p in _pool) {
      if (!p.active) continue;

      final normalizedLife = (p.life / p.maxLife).clamp(0.0, 1.0);
      final alpha = (1.0 - normalizedLife).clamp(0.0, 1.0);

      paint.color = p.color.withValues(alpha: alpha);

      switch (p.preset) {
        case ParticlePreset.sparks:
          canvas.drawCircle(Offset(p.x, p.y), p.size * (1.0 - normalizedLife * 0.5), paint);
        case ParticlePreset.dust:
          paint.style = PaintingStyle.stroke;
          paint.strokeWidth = 1.5;
          final radius = p.size * (0.5 + normalizedLife * 1.5);
          canvas.drawCircle(Offset(p.x, p.y), radius, paint);
          paint.style = PaintingStyle.fill;
        case ParticlePreset.confetti:
          // 2D flip tumble via cos(t)
          final flip = math.cos(normalizedLife * math.pi * 6.0);
          canvas.save();
          canvas.translate(p.x, p.y);
          canvas.scale(flip, 1.0);
          canvas.drawRect(
            Rect.fromCenter(center: Offset.zero, width: p.size, height: p.size * 0.6),
            paint,
          );
          canvas.restore();
        case ParticlePreset.shieldShards:
          canvas.save();
          canvas.translate(p.x, p.y);
          canvas.rotate(normalizedLife * math.pi * 4.0);
          final path = Path()
            ..moveTo(0, -p.size)
            ..lineTo(p.size * 0.6, p.size * 0.6)
            ..lineTo(-p.size * 0.6, p.size * 0.6)
            ..close();
          canvas.drawPath(path, paint);
          canvas.restore();
      }
    }
  }

  void clear() {
    for (final p in _pool) {
      p.reset();
    }
  }
}
