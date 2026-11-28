import 'dart:io';
import 'dart:math';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'core.dart';
import 'person_form.dart';

enum TreeDesign { normal, circleDesign, circle, dream, cosmic, silhouette }

class _Unit {
  final Person primary;
  final Person? spouse;
  final bool divorced;
  final int gen;
  final int branchIndex;
  Offset pos;
  _Unit(this.primary, this.spouse, this.divorced, this.gen, this.pos, {this.branchIndex = 0});
}

class _UndoStep {
  final int id;
  final double? prevX, prevY;
  _UndoStep(this.id, this.prevX, this.prevY);
}

class _TreePainter extends CustomPainter {
  final List<List<Offset>> parentLines;
  final List<List<dynamic>> spouseLines;
  final List<Offset> coupleHearts;
  final TreeDesign design;
  final List<double> circleRadii;
  final Offset center;
  final AppThemeConfig theme;

  _TreePainter(this.parentLines, this.spouseLines, this.coupleHearts,
      this.design, this.circleRadii, this.center, this.theme);

  @override
  void paint(Canvas cv, Size s) {
    final isCosmicPalette = design == TreeDesign.cosmic || design == TreeDesign.circle;
    if (design == TreeDesign.circle) {
      final spoke = Paint()
        ..color = const Color(0xFF94A3B8).withValues(alpha: 0.14)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.0;
      final outerR = (circleRadii.isEmpty ? 320.0 : circleRadii.last) + 60;
      for (var i = 0; i < 12; i++) {
        final ang = (i / 12) * 2 * pi;
        cv.drawLine(center, Offset(center.dx + cos(ang) * outerR, center.dy + sin(ang) * outerR), spoke);
      }
      final ring = Paint()
        ..color = const Color(0xFF7DD3FC).withValues(alpha: 0.28)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.4;
      for (final r in circleRadii) {
        cv.drawCircle(center, r, ring);
      }
    } else if (design == TreeDesign.cosmic) {
      final arcPaint = Paint()
        ..color = const Color(0xFF7DD3FC).withValues(alpha: 0.28)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.2;
      final rootCenter = Offset(center.dx, center.dy * 2 - 115);
      for (final r in circleRadii) {
        cv.drawArc(Rect.fromCircle(center: rootCenter, radius: r), -pi * 0.94, pi * 0.88, false, arcPaint);
      }
    } else if (design == TreeDesign.silhouette) {
      final canopyPaint = Paint()..color = const Color(0xFFD6D2C9);
      for (var i = 0; i < 160; i++) {
        final dist = sqrt((i + 0.5) / 160);
        final theta = i * 2.39996323;
        cv.drawCircle(
          Offset(center.dx + cos(theta) * dist * 280, center.dy * 0.85 + sin(theta) * dist * 190),
          2.2,
          canopyPaint,
        );
      }
      final trunk = Paint()
        ..color = const Color(0xFF1C1917)
        ..strokeWidth = 12
        ..strokeCap = StrokeCap.round;
      cv.drawLine(Offset(center.dx, center.dy * 2 - 44), Offset(center.dx, center.dy * 2 - 250), trunk);
    }

    final gp = Paint()
      ..color = isCosmicPalette
          ? const Color(0xFFBAE6FD)
          : (design == TreeDesign.silhouette ? const Color(0xFF1C1917) : theme.lineColor)
      ..style = PaintingStyle.stroke
      ..strokeWidth = design == TreeDesign.silhouette ? 2.8 : 2.0;
    for (final l in parentLines) {
      final path = Path()..moveTo(l[0].dx, l[0].dy);
      if (design == TreeDesign.circle || design == TreeDesign.silhouette || design == TreeDesign.cosmic) {
        path.lineTo(l[1].dx, l[1].dy);
      } else {
        final ym = (l[0].dy + l[1].dy) / 2;
        path.cubicTo(l[0].dx, ym, l[1].dx, ym, l[1].dx, l[1].dy);
      }
      cv.drawPath(path, gp);
    }

    for (final sp in spouseLines) {
      final p = Paint()
        ..color = (sp[2] as bool)
            ? Colors.grey
            : (isCosmicPalette ? const Color(0xFFF472B6) : theme.heartColor)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2.5;
      cv.drawLine(sp[0] as Offset, sp[1] as Offset, p);
    }

    final bgP = Paint()..color = isCosmicPalette ? const Color(0xFF0B1530) : Colors.white;
    final ringP = Paint()
      ..color = isCosmicPalette ? const Color(0xFFF472B6) : theme.heartColor
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.5;
    final heartP = Paint()..color = isCosmicPalette ? const Color(0xFFF472B6) : theme.heartColor;

    for (final h in coupleHearts) {
      cv.drawCircle(h, 11, bgP);
      cv.drawCircle(h, 11, ringP);
      final p = Path()
        ..moveTo(h.dx, h.dy + 5.5)
        ..cubicTo(h.dx - 5.5, h.dy + 2, h.dx - 7, h.dy - 1.5, h.dx - 5, h.dy - 4)
        ..cubicTo(h.dx - 3.5, h.dy - 6, h.dx - 1, h.dy - 5, h.dx, h.dy - 3)
        ..cubicTo(h.dx + 1, h.dy - 5, h.dx + 3.5, h.dy - 6, h.dx + 5, h.dy - 4)
        ..cubicTo(h.dx + 7, h.dy - 1.5, h.dx + 5.5, h.dy + 2, h.dx, h.dy + 5.5)
        ..close();
      cv.drawPath(p, heartP);
    }
  }

  @override
  bool shouldRepaint(_TreePainter oldDelegate) => true;
}

class TreeView extends StatefulWidget {
  final int id;
  final TreeDesign? initialDesign;
  const TreeView({super.key, required this.id, this.initialDesign});
  @override
  State<TreeView> createState() => _TS();
}

class _TS extends State<TreeView> {
  final ctrl = TransformationController();
  late int cur;
  TreeDesign design = TreeDesign.normal;
  bool bisectedCouples = false;
  bool showLines = true;
  bool hideInLaws = false;
  bool manualDrag = false;
  String themeId = 'emerald';
  String? bgImagePath;
  double bgOpacity = 0.25;

  List<_Unit> units = [];
  List<List<Offset>> parentLines = [];
  List<List<dynamic>> spouseLines = [];
  List<Offset> coupleHearts = [];
  List<double> circleRadii = [];
  final List<_UndoStep> undoStack = [];
  double canvasW = 1200, canvasH = 900;

  @override
  void initState() {
    super.initState();
    cur = widget.id;
    if (widget.initialDesign != null) {
      design = widget.initialDesign!;
    }
    load();
  }

  static const _dreamLabels = [
    'Root (1st Gen)',
    'Bole / Trunk (2nd Gen)',
    'Limb (3rd Gen)',
    'Branches (4th Gen)',
    'Sub-branches (5th Gen)',
    'Twig (6th Gen)',
    'Sub-twig (7th Gen)'
  ];

  Future<void> load() async {
    final data = await DB.exportData();
    final savedTheme = await DB.getThemeId();
    final savedDesign = widget.initialDesign == null ? await DB.getTreeDesign() : null;
    final savedBg = await DB.getMeta('bgImage');
    final savedOp = double.tryParse((await DB.getMeta('bgOpacity')) ?? '0.25') ?? 0.25;
    if (savedDesign != null) {
      final parsed = TreeDesign.values.where((e) => e.name == savedDesign).firstOrNull;
      if (parsed != null) design = parsed;
    }

    final rawPeople = (data['people'] as List).cast<Map<String, Object?>>();
    final people = rawPeople.map(Person.fromMap).toList();
    final parents = (data['parents'] as List).map((e) => (e as List).cast<int>()).toList();
    final spouses = (data['spouses'] as List).map((e) => (e as List).cast<int>()).toList();

    final inLaws = hideInLaws ? computeInLawIds(people, parents, spouses) : <int>{};
    final visible = people.where((p) => !inLaws.contains(p.id)).toList();
    final visIds = {for (final p in visible) p.id!};
    final visP = parents.where((l) => visIds.contains(l[0]) && visIds.contains(l[1])).toList();
    final visS = spouses.where((s) => visIds.contains(s[0]) && visIds.contains(s[1])).toList();

    final gens = computeGenerations(visIds.toList(), visP, visS);
    final byId = {for (final p in visible) p.id!: p};
    final spAdj = <int, List<List<int>>>{};
    for (final s in visS) {
      (spAdj[s[0]] ??= []).add([s[1], s.length > 2 ? s[2] : 0]);
      (spAdj[s[1]] ??= []).add([s[0], s.length > 2 ? s[2] : 0]);
    }

    final useBisected = bisectedCouples || design == TreeDesign.dream;
    final placed = <int>{};
    final builtUnits = <_Unit>[];
    final unitOf = <int, _Unit>{};

    for (final p in visible) {
      if (placed.contains(p.id)) continue;
      placed.add(p.id!);
      Person? sp;
      bool div = false;
      final list = spAdj[p.id!] ?? <List<int>>[];
      if (useBisected) {
        for (final s in list) {
          if (!placed.contains(s[0]) && byId.containsKey(s[0])) {
            placed.add(s[0]);
            sp = byId[s[0]];
            div = s[1] == 1;
            break;
          }
        }
      }
      final branchIdx = ((gens[p.id!] ?? 0) == 0 ? (p.gender == 'F' ? 0 : 1) : p.sortOrder) % 4;
      final u = _Unit(p, sp, div, gens[p.id!] ?? 0, Offset.zero, branchIndex: branchIdx);
      builtUnits.add(u);
      unitOf[p.id!] = u;
      if (sp != null) unitOf[sp.id!] = u;

      // Keep active spouse adjacent for love symbol + single child line
      if (!useBisected) {
        for (final s in list) {
          if (s[1] == 0 && !placed.contains(s[0]) && byId.containsKey(s[0])) {
            placed.add(s[0]);
            final spPerson = byId[s[0]]!;
            final su = _Unit(spPerson, null, false, gens[spPerson.id!] ?? 0, Offset.zero,
                branchIndex: branchIdx);
            builtUnits.add(su);
            unitOf[spPerson.id!] = su;
            break;
          }
        }
      }
    }

    final maxGen = gens.values.isEmpty ? 0 : gens.values.reduce(max);
    final byGen = <int, List<_Unit>>{};
    for (final u in builtUnits) {
      (byGen[u.gen] ??= []).add(u);
    }

    final radii = <double>[];
    if (design == TreeDesign.circle) {
      const step = 225.0;
      const minArc = 138.0;
      const coupleSpacing = 142.0;
      final orderedByGen = <int, List<_Unit>>{};
      final unitAngle = <_Unit, double>{};
      final gen0 = byGen[0] ?? [];
      orderedByGen[0] = gen0;
      for (var i = 0; i < gen0.length; i++) {
        final frac = gen0.length <= 1 ? 0.0 : i / (gen0.length - 1) - 0.5;
        unitAngle[gen0[i]] = -pi / 2 + frac * pi * 0.4;
      }

      final parentsByChild = <int, List<int>>{};
      for (final l in visP) {
        (parentsByChild[l[1]] ??= []).add(l[0]);
      }

      bool isActiveCouple(_Unit a, _Unit b) {
        for (final s in visS) {
          if (s.length > 2 && s[2] == 1) continue;
          if ((s[0] == a.primary.id && s[1] == b.primary.id) ||
              (s[1] == a.primary.id && s[0] == b.primary.id)) {
            return true;
          }
        }
        return false;
      }

      double normClockwise(double ang) {
        var a = (ang + pi / 2) % (2 * pi);
        if (a < 0) a += 2 * pi;
        return a - pi / 2;
      }

      double circDiff(double a, double b) {
        var d = (a - b) % (2 * pi);
        if (d > pi) d -= 2 * pi;
        if (d < -pi) d += 2 * pi;
        return d;
      }

      double? unitParentAng(_Unit u, int g) {
        var bestGen = 1 << 30;
        var sinSum = 0.0;
        var cosSum = 0.0;
        var cnt = 0;
        for (final pid in parentsByChild[u.primary.id] ?? const <int>[]) {
          final pu = unitOf[pid];
          if (pu == null || pu.gen >= g) continue;
          final pAng = unitAngle[pu];
          if (pAng == null) continue;
          if (pu.gen < bestGen) {
            bestGen = pu.gen;
            sinSum = sin(pAng);
            cosSum = cos(pAng);
            cnt = 1;
          } else if (pu.gen == bestGen) {
            sinSum += sin(pAng);
            cosSum += cos(pAng);
            cnt++;
          }
        }
        return cnt > 0 ? normClockwise(atan2(sinSum, cosSum)) : null;
      }

      final radiusByGen = <int, double>{};
      var maxR = 280.0;
      for (var g = 1; g <= maxGen; g++) {
        final raw = byGen[g] ?? [];
        final blocks = <List<_Unit>>[];
        final blockIdxOf = <_Unit, int>{};
        for (var i = 0; i < raw.length; i++) {
          final u = raw[i];
          final nextU = i + 1 < raw.length ? raw[i + 1] : null;
          List<_Unit> bUnits;
          if (!useBisected && nextU != null && isActiveCouple(u, nextU)) {
            bUnits = [u, nextU];
            i++;
          } else {
            bUnits = [u];
          }
          final idx = blocks.length;
          blocks.add(bUnits);
          for (final bu in bUnits) {
            blockIdxOf[bu] = idx;
          }
        }

        final attached = <int>{};
        for (var bi = 0; bi < blocks.length; bi++) {
          if (blocks[bi].length != 1) continue;
          final solo = blocks[bi][0];
          if ((parentsByChild[solo.primary.id] ?? const []).isNotEmpty) continue;
          for (final s in spAdj[solo.primary.id!] ?? const <List<int>>[]) {
            final su = unitOf[s[0]];
            if (su == null || su.gen != g) continue;
            final cand = blockIdxOf[su];
            if (cand != null && cand != bi && !attached.contains(cand)) {
              final partnerHasParents = blocks[cand].any(
                  (bu) => (parentsByChild[bu.primary.id] ?? const []).isNotEmpty);
              if (partnerHasParents || bi > cand) {
                blocks[cand].add(solo);
                blockIdxOf[solo] = cand;
                attached.add(bi);
                break;
              }
            }
          }
        }

        final activeBlocks = <List<_Unit>>[
          for (var bi = 0; bi < blocks.length; bi++)
            if (!attached.contains(bi)) blocks[bi]
        ];

        final blkParentAngles = <List<_Unit>, double>{};
        for (final blk in activeBlocks) {
          double? pAng;
          for (final bu in blk) {
            pAng = unitParentAng(bu, g);
            if (pAng != null) break;
          }
          blkParentAngles[blk] = pAng ?? -pi / 2;
        }

        activeBlocks.sort((a, b) {
          final c = (blkParentAngles[a] ?? -pi / 2)
              .compareTo(blkParentAngles[b] ?? -pi / 2);
          return c != 0 ? c : a[0].primary.sortOrder.compareTo(b[0].primary.sortOrder);
        });

        final angleCount = activeBlocks.length;
        final totalCnt = activeBlocks.fold<int>(0, (s, b) => s + b.length);
        var maxBlockLen = 1;
        for (final b in activeBlocks) {
          if (b.length > maxBlockLen) maxBlockLen = b.length;
        }
        final angleStep = angleCount == 0 ? 0.0 : (2 * pi) / angleCount;
        final minCircR = totalCnt <= 1 ? 0.0 : (totalCnt * minArc) / (2 * pi);
        final minWedgeR = angleCount <= 1
            ? (maxBlockLen > 1 ? maxBlockLen * minArc * 0.5 : 0.0)
            : (maxBlockLen * minArc) / angleStep;
        final r = max(g * step, max(minCircR, minWedgeR));
        radiusByGen[g] = r;
        if (r > maxR) maxR = r;

        var bestStartAng = -pi / 2;
        if (angleCount == 1) {
          bestStartAng = blkParentAngles[activeBlocks[0]] ?? -pi / 2;
        } else if (angleCount > 1) {
          var bestScore = double.infinity;
          final cands = angleCount <= 120
              ? List<double>.generate(72, (k) => -pi / 2 + (k / 72) * 2 * pi)
              : List<double>.generate(
                  12,
                  (k) =>
                      (blkParentAngles[activeBlocks[0]] ?? -pi / 2) +
                      (k / 12 - 0.5) * angleStep);
          for (final candStart in cands) {
            var score = 0.0;
            for (var bi = 0; bi < angleCount; bi++) {
              final pAng = blkParentAngles[activeBlocks[bi]] ?? -pi / 2;
              final d = circDiff(candStart + bi * angleStep, pAng);
              score += d * d;
            }
            if (score < bestScore) {
              bestScore = score;
              bestStartAng = candStart;
            }
          }
        }

        final pairDelta = r > 0 ? 2 * asin(min(0.45, coupleSpacing / (2 * r))) : 0.0;
        final maxSpan = angleCount <= 1 ? pi : angleStep * 0.82;
        for (var bIdx = 0; bIdx < activeBlocks.length; bIdx++) {
          var blk = activeBlocks[bIdx];
          final centerAng = bestStartAng + bIdx * angleStep;
          if (blk.length == 2) {
            final p0 = unitParentAng(blk[0], g);
            final p1 = unitParentAng(blk[1], g);
            if (p0 != null &&
                p1 != null &&
                circDiff(p0, centerAng) > circDiff(p1, centerAng)) {
              blk = [blk[1], blk[0]];
              activeBlocks[bIdx] = blk;
            }
          }
          final m = blk.length;
          final stepDelta = m <= 1 ? 0.0 : min(pairDelta, maxSpan / (m - 1));
          for (var mi = 0; mi < m; mi++) {
            unitAngle[blk[mi]] = centerAng + (mi - (m - 1) / 2) * stepDelta;
          }
        }
        orderedByGen[g] = [for (final b in activeBlocks) ...b];
      }

      canvasW = maxR * 2 + 220;
      canvasH = maxR * 2 + 220;
      final cx = canvasW / 2, cy = canvasH / 2;
      for (var g = 0; g <= maxGen; g++) {
        final row = orderedByGen[g] ?? [];
        if (g == 0) {
          radii.add(105);
          for (var i = 0; i < row.length; i++) {
            final dx = row.length == 1 ? cx : cx + (i - (row.length - 1) / 2) * 165;
            final u = row[i];
            u.pos = Offset(u.primary.manualX ?? dx, u.primary.manualY ?? cy);
          }
        } else {
          final r = radiusByGen[g] ?? (g * step);
          radii.add(r);
          for (final u in row) {
            final ang = unitAngle[u] ?? -pi / 2;
            u.pos = Offset(
              u.primary.manualX ?? (cx + cos(ang) * r),
              u.primary.manualY ?? (cy + sin(ang) * r),
            );
          }
        }
      }
    } else if (design == TreeDesign.cosmic) {
      const startAng = -pi * 0.90;
      const endAng = -pi * 0.10;
      const span = endAng - startAng;
      const step = 160.0;
      final radiusByGen = <int, double>{};
      var maxR = 260.0;
      for (var g = 1; g <= maxGen; g++) {
        final row = byGen[g] ?? [];
        final r = max(g * step, row.length <= 1 ? step : (row.length * 104.0) / span);
        radiusByGen[g] = r;
        radii.add(r);
        if (r > maxR) maxR = r;
      }
      canvasW = max(1200.0, maxR * 2 + 240);
      canvasH = max(760.0, maxR + 290);
      final cx = canvasW / 2, rootY = canvasH - 115;
      final g0 = byGen[0] ?? [];
      for (var i = 0; i < g0.length; i++) {
        final dx = g0.length <= 1 ? cx : cx + (i - (g0.length - 1) / 2) * 118;
        g0[i].pos = Offset(g0[i].primary.manualX ?? dx, g0[i].primary.manualY ?? rootY);
      }
      for (var g = 1; g <= maxGen; g++) {
        final row = byGen[g] ?? [];
        final r = radiusByGen[g] ?? g * step;
        for (var i = 0; i < row.length; i++) {
          final ang = row.length == 1 ? -pi / 2 : startAng + (i / (row.length - 1)) * span;
          row[i].pos = Offset(
            row[i].primary.manualX ?? (cx + cos(ang) * r),
            row[i].primary.manualY ?? (rootY + sin(ang) * r),
          );
        }
      }
    } else {
      // Normal, Dream, and Silhouette: recursive subtree width so 1st gen centers and children sit directly under parents
      const slotW = 190.0, subGap = 28.0, rowGap = 165.0;
      final childrenOf = <_Unit, List<_Unit>>{};
      final hasParentUnit = <_Unit>{};
      for (final u in builtUnits) {
        _Unit? bestP;
        for (final l in visP) {
          if (l[1] == u.primary.id) {
            final pu = unitOf[l[0]];
            if (pu != null && pu != u && pu.gen < u.gen) {
              bestP = pu;
              break;
            }
          }
        }
        if (bestP != null) {
          (childrenOf[bestP] ??= []).add(u);
          hasParentUnit.add(u);
        }
      }

      final roots = builtUnits.where((u) => !hasParentUnit.contains(u)).toList();
      final subW = <_Unit, double>{};
      double calcW(_Unit u) {
        final ch = childrenOf[u] ?? [];
        if (ch.isEmpty) return subW[u] = slotW;
        final cw = ch.fold(0.0, (s, c) => s + calcW(c)) + (ch.length - 1) * subGap;
        return subW[u] = max(slotW, cw);
      }

      for (final r in roots) {
        calcW(r);
      }

      final rawX = <_Unit, double>{};
      void assignX(_Unit u, double leftX) {
        final ch = childrenOf[u] ?? [];
        if (ch.isEmpty) {
          rawX[u] = leftX + slotW / 2;
        } else {
          var cx = leftX;
          for (final c in ch) {
            assignX(c, cx);
            cx += subW[c]! + subGap;
          }
          rawX[u] = (rawX[ch.first]! + rawX[ch.last]!) / 2;
        }
      }

      var curLeft = 0.0;
      for (final r in roots) {
        assignX(r, curLeft);
        curLeft += subW[r]! + subGap * 2;
      }

      for (var g = 0; g <= maxGen; g++) {
        final row = List<_Unit>.from(byGen[g] ?? [])
          ..sort((a, b) => (rawX[a] ?? 0).compareTo(rawX[b] ?? 0));
        for (var i = 1; i < row.length; i++) {
          if (rawX[row[i]]! - rawX[row[i - 1]]! < slotW - 10) {
            rawX[row[i]] = rawX[row[i - 1]]! + slotW - 10;
          }
        }
      }

      final allX = rawX.values.toList();
      final minX = allX.isEmpty ? 0.0 : allX.reduce(min);
      final maxX = allX.isEmpty ? 0.0 : allX.reduce(max);
      final g0 = byGen[0] ?? [];
      final g0Mid = g0.isEmpty
          ? (minX + maxX) / 2
          : g0.fold(0.0, (s, u) => s + (rawX[u] ?? 0)) / g0.length;
      final half = max(g0Mid - minX, maxX - g0Mid) + 160;

      canvasW = max(1060.0, half * 2);
      canvasH = max(720.0, (maxGen + 1) * rowGap + 210);
      final shiftX = canvasW / 2 - g0Mid;
      for (var g = 0; g <= maxGen; g++) {
        final y = (design == TreeDesign.dream || design == TreeDesign.silhouette)
            ? canvasH - 135 - g * rowGap
            : 105 + g * rowGap;
        for (final u in (byGen[g] ?? [])) {
          u.pos = Offset(
              u.primary.manualX ?? ((rawX[u] ?? g0Mid) + shiftX), u.primary.manualY ?? y);
        }
      }
    }

    final sLines = <List<dynamic>>[];
    final hearts = <Offset>[];
    final heartByPair = <String, Offset>{};
    final seenS = <String>{};
    for (final s in visS) {
      final au = unitOf[s[0]], bu = unitOf[s[1]];
      if (au == null || bu == null || au == bu) continue;
      final aId = au.primary.id!, bId = bu.primary.id!;
      final k = aId < bId ? '$aId-$bId' : '$bId-$aId';
      final isDiv = s.length > 2 && s[2] == 1;
      if (seenS.add(k)) {
        sLines.add([au.pos, bu.pos, isDiv]);
        if (!isDiv) {
          final mid = Offset((au.pos.dx + bu.pos.dx) / 2, (au.pos.dy + bu.pos.dy) / 2);
          hearts.add(mid);
          final pA = min(s[0], s[1]), pB = max(s[0], s[1]);
          heartByPair['$pA-$pB'] = mid;
        }
      }
    }

    // Single parent-to-child line stemming from couple love symbol or bisected couple circle
    final pLines = <List<Offset>>[];
    if (showLines) {
      final byChild = <int, List<int>>{};
      for (final l in visP) {
        (byChild[l[1]] ??= []).add(l[0]);
      }
      for (final e in byChild.entries) {
        final cu = unitOf[e.key];
        if (cu == null) continue;
        final pIds = e.value;
        final consumed = <int>{};

        for (var i = 0; i < pIds.length; i++) {
          if (consumed.contains(pIds[i])) continue;
          for (var j = i + 1; j < pIds.length; j++) {
            if (consumed.contains(pIds[j])) continue;
            final ua = unitOf[pIds[i]], ub = unitOf[pIds[j]];
            if (ua != null && ub != null && ua == ub) {
              pLines.add([ua.pos, cu.pos]);
              consumed.add(pIds[i]);
              consumed.add(pIds[j]);
              break;
            }
            final key = '${min(pIds[i], pIds[j])}-${max(pIds[i], pIds[j])}';
            if (heartByPair.containsKey(key)) {
              pLines.add([heartByPair[key]!, cu.pos]);
              consumed.add(pIds[i]);
              consumed.add(pIds[j]);
              break;
            }
          }
        }

        for (final pid in pIds) {
          if (consumed.contains(pid)) continue;
          final pu = unitOf[pid];
          if (pu == null || pu == cu) continue;
          Offset? from;
          for (final s in visS) {
            if ((s.length <= 2 || s[2] == 0) && (s[0] == pid || s[1] == pid)) {
              final key = '${min(s[0], s[1])}-${max(s[0], s[1])}';
              if (heartByPair.containsKey(key)) {
                from = heartByPair[key];
                break;
              }
            }
          }
          pLines.add([from ?? pu.pos, cu.pos]);
        }
      }
    }

    if (mounted) {
      setState(() {
        themeId = savedTheme;
        bgImagePath = savedBg;
        bgOpacity = savedOp;
        units = builtUnits;
        parentLines = pLines;
        spouseLines = sLines;
        coupleHearts = hearts;
        circleRadii = radii;
      });
    }
  }

  Future<void> pickBackgroundFromGallery() async {
    final xf = await ImagePicker().pickImage(source: ImageSource.gallery);
    if (xf == null) return;
    await DB.setMeta('bgImage', xf.path);
    load();
  }

  Future<void> chooseThemeDialog() async {
    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Choose Tree Theme'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          for (final t in appThemes.values)
            ListTile(
              leading: CircleAvatar(backgroundColor: t.primary, radius: 12),
              title: Text(t.name),
              trailing: themeId == t.id ? const Icon(Icons.check) : null,
              onTap: () async {
                await DB.setThemeId(t.id);
                if (ctx.mounted) Navigator.pop(ctx);
                load();
              },
            ),
        ]),
      ),
    );
  }

  static const _cosmicBorders = [
    Color(0xFF22D3EE), // Cyan
    Color(0xFFF472B6), // Pink
    Color(0xFFFACC15), // Yellow
    Color(0xFFC084FC), // Purple
  ];

  Widget _nodeWidget(_Unit u, AppThemeConfig theme) {
    final isFocused = u.primary.id == cur || u.spouse?.id == cur;
    final isCosmicStyle = design == TreeDesign.circle || design == TreeDesign.cosmic;
    final cosmicBorder = _cosmicBorders[u.branchIndex % _cosmicBorders.length];

    if (u.spouse != null && (bisectedCouples || design == TreeDesign.dream)) {
      return Container(
        width: 118,
        height: 118,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          border: Border.all(
              color: isFocused
                  ? (isCosmicStyle ? Colors.white : Colors.black)
                  : (isCosmicStyle ? cosmicBorder : theme.nodeBorder),
              width: isFocused ? 3 : 2.2),
          color: isCosmicStyle ? const Color(0xFF0B1530) : Colors.white,
        ),
        child: ClipOval(
          child: Row(children: [
            Expanded(
                child: Container(
              color: u.primary.passed
                  ? (isCosmicStyle ? const Color(0xFF1E293B) : Colors.grey.shade300)
                  : (isCosmicStyle ? const Color(0xFF0D1B3E) : theme.nodeFill),
              padding: const EdgeInsets.all(4),
              child: Center(
                  child: Text(
                      '${u.primary.name}${u.primary.passed ? "\n(Late)" : ""}',
                      textAlign: TextAlign.center,
                      maxLines: 3,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.bold,
                          color: isCosmicStyle ? Colors.white : Colors.black87))),
            )),
            Container(
                width: 1,
                color: isCosmicStyle ? const Color(0xFF38BDF8).withValues(alpha: 0.3) : Colors.grey.shade400),
            Expanded(
                child: Container(
              color: u.spouse!.passed
                  ? (isCosmicStyle ? const Color(0xFF1E293B) : Colors.grey.shade300)
                  : (isCosmicStyle ? const Color(0xFF17163B) : theme.nodeFill.withValues(alpha: 0.7)),
              padding: const EdgeInsets.all(4),
              child: Center(
                  child: Text(
                      '${u.spouse!.name}${u.spouse!.passed ? "\n(Late)" : ""}',
                      textAlign: TextAlign.center,
                      maxLines: 3,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.bold,
                          color: isCosmicStyle ? Colors.white : Colors.black87))),
            )),
          ]),
        ),
      );
    }

    final p = u.primary;
    if (design == TreeDesign.circle || design == TreeDesign.cosmic) {
      final borderCol = p.passed ? const Color(0xFF94A3B8) : cosmicBorder;
      return Container(
        width: 110,
        height: 110,
        padding: const EdgeInsets.all(8),
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          color: p.passed ? const Color(0xFF162038) : const Color(0xFF0B1530),
          border: Border.all(
              color: isFocused ? Colors.white : borderCol,
              width: isFocused ? 3 : 2.2),
          boxShadow: [
            BoxShadow(
              color: borderCol.withValues(alpha: p.passed ? 0.25 : 0.48),
              blurRadius: 14,
              spreadRadius: 1,
            ),
          ],
        ),
        child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
          Text(p.name,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              textAlign: TextAlign.center,
              style: TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w700,
                  color: p.passed ? Colors.white70 : Colors.white)),
          if (p.passed)
            const Text('Late', style: TextStyle(fontSize: 9, color: Colors.white54)),
        ]),
      );
    }

    if (design == TreeDesign.circleDesign) {
      return Container(
        width: 110,
        height: 110,
        padding: const EdgeInsets.all(8),
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          color: p.passed ? Colors.grey.shade300 : theme.nodeFill,
          border: Border.all(
              color: isFocused ? Colors.black : (p.passed ? Colors.grey : theme.nodeBorder),
              width: isFocused ? 3 : 1.8),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.10),
              blurRadius: 10,
              offset: const Offset(0, 3),
            ),
          ],
        ),
        child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
          Text(p.name,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700)),
          if (p.passed)
            const Text('Late', style: TextStyle(fontSize: 9, color: Colors.black54)),
        ]),
      );
    }

    return Container(
      width: 142,
      height: 68,
      padding: const EdgeInsets.all(6),
      decoration: BoxDecoration(
        color: p.passed ? Colors.grey.shade300 : theme.nodeFill,
        border: Border.all(
            color: isFocused ? Colors.black : (p.passed ? Colors.grey : theme.nodeBorder),
            width: isFocused ? 3 : 1.5),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
        Text(p.name,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700)),
        if (p.passed)
          const Text('Late', style: TextStyle(fontSize: 9.5, color: Colors.black54)),
      ]),
    );
  }

  Future<void> _openMoreMenuSheet() async {
    await showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 4, 16, 16),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text('1. Theme & Background', style: TextStyle(fontWeight: FontWeight.bold)),
            const SizedBox(height: 6),
            Wrap(spacing: 8, children: [
              OutlinedButton.icon(
                icon: const Icon(Icons.image_outlined, size: 18),
                label: const Text('Background from Gallery'),
                onPressed: () {
                  Navigator.pop(ctx);
                  pickBackgroundFromGallery();
                },
              ),
              if (bgImagePath != null)
                TextButton.icon(
                  icon: const Icon(Icons.layers_clear, size: 18),
                  label: const Text('Clear BG'),
                  onPressed: () async {
                    Navigator.pop(ctx);
                    await DB.setMeta('bgImage', null);
                    load();
                  },
                ),
            ]),
            const Divider(height: 24),
            const Text('2. Quick Tree Design', style: TextStyle(fontWeight: FontWeight.bold)),
            const SizedBox(height: 6),
            Wrap(spacing: 8, runSpacing: 6, children: [
              for (final entry in const [
                [TreeDesign.normal, 'Normal Type'],
                [TreeDesign.circleDesign, 'Circle Design'],
                [TreeDesign.circle, 'Circle Orbit'],
                [TreeDesign.dream, 'Dream Tree'],
                [TreeDesign.cosmic, 'Radial Fan'],
                [TreeDesign.silhouette, 'Tree Silhouette'],
              ])
                ChoiceChip(
                  label: Text(entry[1] as String),
                  selected: design == entry[0],
                  onSelected: (_) async {
                    final next = entry[0] as TreeDesign;
                    await DB.setTreeDesign(next.name);
                    if (ctx.mounted) Navigator.pop(ctx);
                    setState(() => design = next);
                    load();
                  },
                ),
            ]),
            const Divider(height: 24),
            const Text('3. App Theme', style: TextStyle(fontWeight: FontWeight.bold)),
            const SizedBox(height: 6),
            Wrap(spacing: 8, runSpacing: 6, children: [
              for (final t in appThemes.values)
                ChoiceChip(
                  label: Text(t.name),
                  avatar: CircleAvatar(backgroundColor: t.primary, radius: 8),
                  selected: themeId == t.id,
                  onSelected: (_) async {
                    await DB.setThemeId(t.id);
                    if (ctx.mounted) Navigator.pop(ctx);
                    load();
                  },
                ),
            ]),
          ]),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext c) {
    final theme = appThemes[themeId] ?? appThemes['emerald']!;
    return Scaffold(
      appBar: AppBar(title: const Text('Family Tree'), actions: [
        IconButton(
          icon: const Icon(Icons.more_vert),
          tooltip: 'Theme & Tree Options',
          onPressed: _openMoreMenuSheet,
        ),
      ]),
      body: Column(children: [
        Expanded(
            child: Container(
          decoration: (design == TreeDesign.cosmic || design == TreeDesign.circle)
              ? BoxDecoration(
                  gradient: RadialGradient(
                    center: design == TreeDesign.cosmic
                        ? const Alignment(0, 0.68)
                        : Alignment.center,
                    radius: 1.0,
                    colors: const [
                      Color(0xFF132554),
                      Color(0xFF070D1F),
                      Color(0xFF040814),
                    ],
                  ),
                )
              : design == TreeDesign.circleDesign
              ? const BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                    colors: [
                      Color(0xFFCCFBF1),
                      Color(0xFFDBEAFE),
                      Color(0xFFEDE9FE),
                    ],
                  ),
                )
              : null,
          child: Stack(fit: StackFit.expand, children: [
            if (bgImagePath != null && File(bgImagePath!).existsSync())
              Opacity(
                opacity: bgOpacity,
                child: Image.file(File(bgImagePath!), fit: BoxFit.cover),
              ),
          InteractiveViewer(
              transformationController: ctrl,
              constrained: false,
              minScale: 0.25,
              maxScale: 3.0,
              boundaryMargin: const EdgeInsets.all(400),
              child: SizedBox(
                  width: canvasW,
                  height: canvasH,
                  child: Stack(children: [
                    CustomPaint(
                        size: Size(canvasW, canvasH),
                        painter: _TreePainter(
                            parentLines,
                            spouseLines,
                            coupleHearts,
                            design,
                            circleRadii,
                            Offset(canvasW / 2, canvasH / 2),
                            theme)),
                    for (final u in units)
                      Positioned(
                          left: u.pos.dx -
                              ((u.spouse != null &&
                                      (bisectedCouples || design == TreeDesign.dream))
                                  ? 59
                                  : ((design == TreeDesign.circle ||
                                          design == TreeDesign.cosmic ||
                                          design == TreeDesign.circleDesign)
                                      ? 55
                                      : 71)),
                          top: u.pos.dy -
                              ((u.spouse != null &&
                                      (bisectedCouples || design == TreeDesign.dream))
                                  ? 59
                                  : ((design == TreeDesign.circle ||
                                          design == TreeDesign.cosmic ||
                                          design == TreeDesign.circleDesign)
                                      ? 55
                                      : 34)),
                          child: GestureDetector(
                            onTap: () async {
                              if (u.primary.id == cur) {
                                await Navigator.push(
                                    context,
                                    MaterialPageRoute(
                                        builder: (_) => PersonForm(id: cur)));
                                load();
                              } else {
                                setState(() => cur = u.primary.id!);
                              }
                            },
                            onPanStart: (_) {
                              if (manualDrag || design == TreeDesign.dream) {
                                undoStack.add(_UndoStep(
                                    u.primary.id!, u.primary.manualX, u.primary.manualY));
                              }
                            },
                            onPanUpdate: (d) {
                              if (!manualDrag && design != TreeDesign.dream) return;
                              setState(() => u.pos += d.delta);
                            },
                            onPanEnd: (_) async {
                              if (!manualDrag && design != TreeDesign.dream) return;
                              await DB.updateManualPos(
                                  u.primary.id!, u.pos.dx, u.pos.dy);
                            },
                            child: _nodeWidget(u, theme),
                          )),
                  ]))),
          ]),
        )),
        SafeArea(
          top: false,
          child: Container(
            decoration: BoxDecoration(
              color: Colors.white,
              border: Border(top: BorderSide(color: Colors.grey.shade300)),
            ),
            padding: const EdgeInsets.only(top: 6, bottom: 4),
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                child: Row(children: [
                  FilterChip(
                    label: const Text('Parent Lines'),
                    selected: showLines,
                    onSelected: (v) {
                      setState(() => showLines = v);
                      load();
                    },
                  ),
                  const SizedBox(width: 6),
                  FilterChip(
                    label: const Text('Bisected Couples'),
                    selected: bisectedCouples || design == TreeDesign.dream,
                    onSelected: design == TreeDesign.dream
                        ? null
                        : (v) {
                            setState(() => bisectedCouples = v);
                            load();
                          },
                  ),
                  const SizedBox(width: 6),
                  FilterChip(
                    label: const Text('Hide In-Laws'),
                    selected: hideInLaws,
                    onSelected: (v) {
                      setState(() => hideInLaws = v);
                      load();
                    },
                  ),
                  const SizedBox(width: 6),
                  FilterChip(
                    label: const Text('Manual Drag'),
                    selected: manualDrag || design == TreeDesign.dream,
                    onSelected: (v) => setState(() => manualDrag = v),
                  ),
                ]),
              ),
              if (design == TreeDesign.dream)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 2),
                  child: Text(
                    'Dream Tree Tiers: ${_dreamLabels.take(4).join(" → ")}',
                    style: const TextStyle(fontSize: 11, color: Colors.black54),
                  ),
                ),
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: 8),
                child: Row(children: [
                  IconButton(
                      icon: const Icon(Icons.undo),
                      tooltip: 'Undo move',
                      onPressed: undoStack.isEmpty
                          ? null
                          : () async {
                              final last = undoStack.removeLast();
                              await DB.updateManualPos(last.id, last.prevX, last.prevY);
                              load();
                            }),
                  IconButton(
                      icon: const Icon(Icons.refresh),
                      tooltip: 'Reset positions',
                      onPressed: () async {
                        undoStack.clear();
                        await DB.resetAllManualPos();
                        load();
                      }),
                  IconButton(
                      icon: const Icon(Icons.edit),
                      tooltip: 'Edit selected person',
                      onPressed: () async {
                        await Navigator.push(context,
                            MaterialPageRoute(builder: (_) => PersonForm(id: cur)));
                        load();
                      }),
                  TextButton.icon(
                      icon: const Icon(Icons.arrow_back, size: 16),
                      label: const Text('Elder'),
                      onPressed: () async {
                        await DB.swapSiblingOrder(cur, false);
                        load();
                      }),
                  TextButton.icon(
                      icon: const Icon(Icons.arrow_forward, size: 16),
                      label: const Text('Younger'),
                      onPressed: () async {
                        await DB.swapSiblingOrder(cur, true);
                        load();
                      }),
                ]),
              ),
              const Legend(),
            ]),
          ),
        ),
      ]),
    );
  }
}
