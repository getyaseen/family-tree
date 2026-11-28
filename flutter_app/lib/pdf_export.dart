import 'dart:math';
import 'dart:typed_data';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;
import 'package:printing/printing.dart';
import 'core.dart';

Future<void> exportPdf(BuildContext c) async {
  final familyNameCtrl = TextEditingController(text: await DB.getFamilyName());
  final activeThemeId = await DB.getThemeId();
  final design = await DB.getTreeDesign();
  var single = true;
  var bisected = false;
  var quality = 'High';
  var oneBranch = false;
  Person? branchRoot;
  var hideLadiesPhotos = false;
  var hideName = false,
      hideHouse = false,
      hideBlood = false,
      hidePhone = false,
      hideNick = false,
      hidePassed = false;

  if (!c.mounted) return;
  final ok = await showDialog<bool>(
      context: c,
      builder: (_) => StatefulBuilder(
          builder: (ctx, set) => AlertDialog(
                title: const Text('Export PDF Options'),
                content: SingleChildScrollView(
                    child: Column(mainAxisSize: MainAxisSize.min, children: [
                  TextField(
                      controller: familyNameCtrl,
                      decoration: const InputDecoration(
                          labelText: 'Family name (for heading)')),
                  const SizedBox(height: 8),
                  DropdownButtonFormField<String>(
                    value: quality,
                    decoration: const InputDecoration(labelText: 'PDF Quality'),
                    items: const [
                      DropdownMenuItem(value: 'Medium', child: Text('Medium')),
                      DropdownMenuItem(value: 'High', child: Text('High')),
                      DropdownMenuItem(
                          value: 'Premium Large', child: Text('Premium Large')),
                    ],
                    onChanged: (v) => set(() => quality = v!),
                  ),
                  if (single && design != 'dream')
                    CheckboxListTile(
                        title: const Text('Bisected couple circles'),
                        value: bisected,
                        onChanged: (v) => set(() => bisected = v!)),
                  RadioListTile<bool>(
                      value: true,
                      groupValue: single,
                      onChanged: (v) => set(() => single = v!),
                      title: const Text('Single-page tree chart')),
                  RadioListTile<bool>(
                      value: false,
                      groupValue: single,
                      onChanged: (v) => set(() => single = v!),
                      title: const Text('Multi-page tree chart')),
                  SwitchListTile(
                      title: const Text('One branch only (sub-family)'),
                      value: oneBranch,
                      onChanged: (v) async {
                        if (v && branchRoot == null) {
                          final p = await pickPerson(ctx,
                              title: 'Branch starts from');
                          set(() {
                            oneBranch = p != null;
                            branchRoot = p;
                          });
                        } else {
                          set(() => oneBranch = v);
                        }
                      }),
                  if (oneBranch && branchRoot != null)
                    Text('Branch starts from: ${branchRoot!.name}',
                        style: const TextStyle(fontSize: 12)),
                  CheckboxListTile(
                      title: const Text('Hide photos of ladies'),
                      value: hideLadiesPhotos,
                      onChanged: (v) => set(() => hideLadiesPhotos = v!)),
                  CheckboxListTile(
                      title: const Text('Hide Name'),
                      value: hideName,
                      onChanged: (v) => set(() => hideName = v!)),
                  CheckboxListTile(
                      title: const Text('Hide House name'),
                      value: hideHouse,
                      onChanged: (v) => set(() => hideHouse = v!)),
                  CheckboxListTile(
                      title: const Text('Hide Blood group'),
                      value: hideBlood,
                      onChanged: (v) => set(() => hideBlood = v!)),
                  CheckboxListTile(
                      title: const Text('Hide Phone number'),
                      value: hidePhone,
                      onChanged: (v) => set(() => hidePhone = v!)),
                  CheckboxListTile(
                      title: const Text('Hide Nick name'),
                      value: hideNick,
                      onChanged: (v) => set(() => hideNick = v!)),
                  CheckboxListTile(
                      title: const Text('Hide Passed Away'),
                      value: hidePassed,
                      onChanged: (v) => set(() => hidePassed = v!)),
                ])),
                actions: [
                  TextButton(
                      onPressed: () => Navigator.pop(ctx, false),
                      child: const Text('Cancel')),
                  FilledButton(
                      onPressed: () => Navigator.pop(ctx, true),
                      child: const Text('Create PDF'))
                ],
              )));

  if (ok != true || !c.mounted) return;
  ScaffoldMessenger.of(c).showSnackBar(
      const SnackBar(content: Text('Creating PDF in background...')));

  final data = await DB.exportData();
  data['title'] = familyNameCtrl.text.trim();
  data['quality'] = quality;
  data['design'] = design;
  data['bisected'] = bisected || design == 'dream';
  data['themeId'] = activeThemeId;
  data['branchRootId'] = oneBranch ? branchRoot?.id : null;
  data['hideLadiesPhotos'] = hideLadiesPhotos;
  data['hideName'] = hideName;
  data['hideHouse'] = hideHouse;
  data['hideBlood'] = hideBlood;
  data['hidePhone'] = hidePhone;
  data['hideNick'] = hideNick;
  data['hidePassed'] = hidePassed;

  final bytes = await compute(single ? buildSingle : buildMulti, data);
  await Printing.sharePdf(bytes: bytes, filename: 'human_connect_tree.pdf');
}

(List<Map>, List<List<int>>, List<List<int>>) _parseAndScope(Map a) {
  var people = (a['people'] as List).cast<Map>();
  var parents = (a['parents'] as List).map((e) => (e as List).cast<int>()).toList();
  var spouses = (a['spouses'] as List).map((e) => (e as List).cast<int>()).toList();

  final rootId = a['branchRootId'] as int?;
  if (rootId != null) {
    final kids = <int, List<int>>{};
    for (final l in parents) {
      (kids[l[0]] ??= []).add(l[1]);
    }
    final sp = <int, List<int>>{};
    for (final s in spouses) {
      (sp[s[0]] ??= []).add(s[1]);
      (sp[s[1]] ??= []).add(s[0]);
    }
    final keep = <int>{};
    final q = [rootId];
    var head = 0;
    while (head < q.length) {
      final cur = q[head++];
      if (!keep.add(cur)) continue;
      for (final s in sp[cur] ?? <int>[]) keep.add(s);
      for (final k in kids[cur] ?? <int>[]) {
        if (!keep.contains(k)) q.add(k);
      }
    }
    people = people.where((p) => keep.contains(p['id'])).toList();
    parents = parents.where((l) => keep.contains(l[0]) && keep.contains(l[1])).toList();
    spouses = spouses.where((s) => keep.contains(s[0]) && keep.contains(s[1])).toList();
  }
  return (people, parents, spouses);
}

String _displayLabel(Map p, Map a) {
  if (a['hideName'] == true) return 'Member';
  final n = p['name'] as String;
  final nick = p['nick'] as String?;
  if (a['hideNick'] != true && nick != null && nick.isNotEmpty) {
    return '$n ("$nick")';
  }
  return n;
}

(PdfColor, PdfColor, PdfColor) _pdfThemeColors(String? themeId) {
  switch (themeId) {
    case 'royal':
      return (PdfColors.amber100, PdfColors.amber800, PdfColors.amber700);
    case 'ocean':
      return (PdfColors.lightBlue100, PdfColors.lightBlue800, PdfColors.lightBlue700);
    case 'sunset':
      return (PdfColors.deepOrange100, PdfColors.deepOrange800, PdfColors.deepOrange700);
    case 'slate':
      return (PdfColors.blueGrey100, PdfColors.blueGrey800, PdfColors.blueGrey700);
    default:
      return (PdfColors.green100, PdfColors.green800, PdfColors.green700);
  }
}

void _drawPdfHeart(PdfGraphics c, double cx, double cy, double r) {
  c.setFillColor(PdfColors.white);
  c.drawEllipse(cx, cy, r * 1.4, r * 1.4);
  c.fillPath();
  c.setFillColor(PdfColors.pink500);
  c.drawEllipse(cx - r * 0.42, cy + r * 0.18, r * 0.55, r * 0.55);
  c.fillPath();
  c.drawEllipse(cx + r * 0.42, cy + r * 0.18, r * 0.55, r * 0.55);
  c.fillPath();
  c.moveTo(cx - r * 0.94, cy + r * 0.04);
  c.lineTo(cx + r * 0.94, cy + r * 0.04);
  c.lineTo(cx, cy - r * 1.0);
  c.closePath();
  c.fillPath();
}

Future<Uint8List> buildSingle(Map a) async {
  final (people, parents, spouses) = _parseAndScope(a);
  final design = (a['design'] as String?) ?? 'normal';
  final useBisected = a['bisected'] == true || design == 'dream';
  final (fillCol, borderCol, lineCol) = _pdfThemeColors(a['themeId'] as String?);

  final ids = people.map((p) => p['id'] as int).toList();
  final pMap = {for (final p in people) p['id'] as int: p};
  final g = computeGenerations(ids, parents, spouses);
  final parentsByChild = <int, List<int>>{};
  for (final l in parents) {
    final arr = (parentsByChild[l[1]] ??= []);
    if (!arr.contains(l[0])) arr.add(l[0]);
  }
  final activeSpouseByPerson = <int, List<int>>{};
  final spAdj = <int, List<List<int>>>{};
  for (final l in spouses) {
    final div = l.length > 2 ? l[2] : 0;
    (spAdj[l[0]] ??= []).add([l[1], div]);
    (spAdj[l[1]] ??= []).add([l[0], div]);
    if (div == 0) {
      activeSpouseByPerson.putIfAbsent(l[0], () => l);
      activeSpouseByPerson.putIfAbsent(l[1], () => l);
    }
  }

  // Group into units keeping active spouses side-by-side or merged if bisected
  final placed = <int>{};
  final units = <List<int>>[];
  final unitGen = <int>[];
  final unitOf = <int, int>{};

  for (final id in ids) {
    if (placed.contains(id)) continue;
    placed.add(id);
    final list = spAdj[id] ?? <List<int>>[];
    if (useBisected) {
      final match = list.where((x) => !placed.contains(x[0])).toList();
      if (match.isNotEmpty) {
        final spId = match.first[0];
        placed.add(spId);
        unitOf[id] = units.length;
        unitOf[spId] = units.length;
        units.add([id, spId]);
        unitGen.add(g[id] ?? 0);
        continue;
      }
    }
    unitOf[id] = units.length;
    units.add([id]);
    unitGen.add(g[id] ?? 0);
    if (!useBisected) {
      for (final m in list) {
        if (m[1] == 0 && !placed.contains(m[0]) && pMap.containsKey(m[0])) {
          placed.add(m[0]);
          unitOf[m[0]] = units.length;
          units.add([m[0]]);
          unitGen.add(g[m[0]] ?? 0);
          break;
        }
      }
    }
  }

  final maxG = unitGen.isEmpty ? 0 : unitGen.reduce(max);
  final byGen = <int, List<int>>{};
  for (var uIdx = 0; uIdx < units.length; uIdx++) {
    (byGen[unitGen[uIdx]] ??= []).add(uIdx);
  }

  final qScale = a['quality'] == 'Premium Large'
      ? 1.4
      : (a['quality'] == 'High' ? 1.15 : 1.0);
  final unitCenters = List<Point<double>>.filled(units.length, const Point(0, 0));
  double W = 1000, H = 760;

  final radByGen = <int, double>{};
  if (design == 'circle') {
    final step = 220.0 * qScale;
    final minArc = 138.0 * qScale;
    final coupleSpacing = 142.0 * qScale;
    final orderedByGen = <int, List<int>>{};
    final unitAng = <int, double>{};
    final g0 = byGen[0] ?? [];
    orderedByGen[0] = g0;
    for (var i = 0; i < g0.length; i++) {
      final frac = g0.length <= 1 ? 0.0 : i / (g0.length - 1) - 0.5;
      unitAng[g0[i]] = -pi / 2 + frac * pi * 0.4;
    }

    bool isActiveCoupleUnits(int ua, int ub) {
      final aIds = units[ua], bIds = units[ub];
      for (final aId in aIds) {
        for (final bId in bIds) {
          for (final s in spAdj[aId] ?? const <List<int>>[]) {
            if (s[0] == bId && s[1] == 0) return true;
          }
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

    double? unitParentAng(int uIdx, int gen) {
      var bestGen = 1 << 30;
      var sinSum = 0.0;
      var cosSum = 0.0;
      var cnt = 0;
      for (final id in units[uIdx]) {
        for (final pid in parentsByChild[id] ?? const <int>[]) {
          final pu = unitOf[pid];
          if (pu == null || unitGen[pu] >= gen) continue;
          final pAng = unitAng[pu];
          if (pAng == null) continue;
          if (unitGen[pu] < bestGen) {
            bestGen = unitGen[pu];
            sinSum = sin(pAng);
            cosSum = cos(pAng);
            cnt = 1;
          } else if (unitGen[pu] == bestGen) {
            sinSum += sin(pAng);
            cosSum += cos(pAng);
            cnt++;
          }
        }
      }
      return cnt > 0 ? normClockwise(atan2(sinSum, cosSum)) : null;
    }

    var maxR = 280.0 * qScale;
    for (var gen = 1; gen <= maxG; gen++) {
      final raw = byGen[gen] ?? [];
      final blocks = <List<int>>[];
      final blockOfU = <int, int>{};
      for (var i = 0; i < raw.length; i++) {
        final uIdx = raw[i];
        final nextU = i + 1 < raw.length ? raw[i + 1] : null;
        List<int> bUnits;
        if (!useBisected && nextU != null && isActiveCoupleUnits(uIdx, nextU)) {
          bUnits = [uIdx, nextU];
          i++;
        } else {
          bUnits = [uIdx];
        }
        final bIdx = blocks.length;
        blocks.add(bUnits);
        for (final bu in bUnits) {
          blockOfU[bu] = bIdx;
        }
      }

      final attached = <int>{};
      for (var bi = 0; bi < blocks.length; bi++) {
        if (blocks[bi].length != 1) continue;
        final soloU = blocks[bi][0];
        final soloId = units[soloU][0];
        if ((parentsByChild[soloId] ?? const []).isNotEmpty) continue;
        for (final s in spAdj[soloId] ?? const <List<int>>[]) {
          final su = unitOf[s[0]];
          if (su == null || unitGen[su] != gen) continue;
          final cand = blockOfU[su];
          if (cand != null && cand != bi && !attached.contains(cand)) {
            final partnerHasParents = blocks[cand].any(
                (bu) => (parentsByChild[units[bu][0]] ?? const []).isNotEmpty);
            if (partnerHasParents || bi > cand) {
              blocks[cand].add(soloU);
              blockOfU[soloU] = cand;
              attached.add(bi);
              break;
            }
          }
        }
      }

      final activeBlocks = <List<int>>[
        for (var bi = 0; bi < blocks.length; bi++)
          if (!attached.contains(bi)) blocks[bi]
      ];

      final blkParentAngles = <List<int>, double>{};
      for (final blk in activeBlocks) {
        double? pAng;
        for (final uIdx in blk) {
          pAng = unitParentAng(uIdx, gen);
          if (pAng != null) break;
        }
        blkParentAngles[blk] = pAng ?? -pi / 2;
      }

      activeBlocks.sort((a, b) =>
          (blkParentAngles[a] ?? -pi / 2).compareTo(blkParentAngles[b] ?? -pi / 2));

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
      final r = max(gen * step, max(minCircR, minWedgeR));
      radByGen[gen] = r;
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
          final p0 = unitParentAng(blk[0], gen);
          final p1 = unitParentAng(blk[1], gen);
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
          unitAng[blk[mi]] = centerAng + (mi - (m - 1) / 2) * stepDelta;
        }
      }
      orderedByGen[gen] = [for (final b in activeBlocks) ...b];
    }

    W = maxR * 2 + 220 * qScale;
    H = maxR * 2 + 240 * qScale;
    final cx = W / 2, cy = H / 2 + 30 * qScale;
    for (var gen = 0; gen <= maxG; gen++) {
      final row = orderedByGen[gen] ?? [];
      if (gen == 0) {
        for (var i = 0; i < row.length; i++) {
          final dx = row.length == 1 ? cx : cx + (i - (row.length - 1) / 2) * 165 * qScale;
          unitCenters[row[i]] = Point(dx, cy);
        }
      } else {
        final r = radByGen[gen] ?? (gen * step);
        for (final uIdx in row) {
          final ang = unitAng[uIdx] ?? -pi / 2;
          unitCenters[uIdx] = Point(cx + cos(ang) * r, cy + sin(ang) * r);
        }
      }
    }
  } else {
    final slotW = 190.0 * qScale, subGap = 28.0 * qScale, rowGap = 160.0 * qScale;
    final childrenOf = <int, List<int>>{};
    final hasParentU = <int>{};
    for (var uIdx = 0; uIdx < units.length; uIdx++) {
      int? bestP;
      for (final id in units[uIdx]) {
        for (final pid in parentsByChild[id] ?? const <int>[]) {
          final pu = unitOf[pid];
          if (pu != null && pu != uIdx && unitGen[pu] < unitGen[uIdx]) {
            bestP = pu;
            break;
          }
        }
        if (bestP != null) break;
      }
      if (bestP != null) {
        (childrenOf[bestP] ??= []).add(uIdx);
        hasParentU.add(uIdx);
      }
    }
    final roots = [for (var i = 0; i < units.length; i++) if (!hasParentU.contains(i)) i];
    final subW = <int, double>{};
    double calcW(int u) {
      final ch = childrenOf[u] ?? [];
      if (ch.isEmpty) return subW[u] = slotW;
      final cw = ch.fold(0.0, (s, c) => s + calcW(c)) + (ch.length - 1) * subGap;
      return subW[u] = max(slotW, cw);
    }
    for (final r in roots) { calcW(r); }

    final rawX = List<double>.filled(units.length, 0);
    void assignX(int u, double leftX) {
      final ch = childrenOf[u] ?? [];
      if (ch.isEmpty) {
        rawX[u] = leftX + slotW / 2;
      } else {
        var cx = leftX;
        for (final c in ch) { assignX(c, cx); cx += subW[c]! + subGap; }
        rawX[u] = (rawX[ch.first] + rawX[ch.last]) / 2;
      }
    }
    var curLeft = 0.0;
    for (final r in roots) { assignX(r, curLeft); curLeft += subW[r]! + subGap * 2; }
    for (var gen = 0; gen <= maxG; gen++) {
      final row = List<int>.from(byGen[gen] ?? [])..sort((a, b) => rawX[a].compareTo(rawX[b]));
      for (var i = 1; i < row.length; i++) {
        if (rawX[row[i]] - rawX[row[i - 1]] < slotW - 10 * qScale) {
          rawX[row[i]] = rawX[row[i - 1]] + slotW - 10 * qScale;
        }
      }
    }
    final minX = rawX.isEmpty ? 0.0 : rawX.reduce(min);
    final maxX = rawX.isEmpty ? 0.0 : rawX.reduce(max);
    final g0 = byGen[0] ?? [];
    final g0Mid = g0.isEmpty ? (minX + maxX) / 2 : g0.fold(0.0, (s, u) => s + rawX[u]) / g0.length;
    W = max(980.0 * qScale, max(g0Mid - minX, maxX - g0Mid) * 2 + 300 * qScale);
    H = max(680.0 * qScale, (maxG + 1) * rowGap + 200 * qScale);
    final shiftX = W / 2 - g0Mid;
    for (var gen = 0; gen <= maxG; gen++) {
      final row = byGen[gen] ?? [];
      final y = design == 'dream' ? H - 120 * qScale - gen * rowGap : 120 * qScale + gen * rowGap;
      for (final uIdx in row) {
        unitCenters[uIdx] = Point(rawX[uIdx] + shiftX, y);
      }
    }
  }

  final prelimS = [1.0, 14400 / W, 14400 / H].reduce(min);
  final headerPt = max(36.0, 56.0 * qScale * prelimS);
  final s = [1.0, 14400 / W, (14400 - headerPt) / H].reduce(min);
  final pageW = max(480.0, W * s);
  final pageH = min(14400.0, H * s + headerPt);
  final pdf = PdfDocument();
  final page = PdfPage(pdf, pageFormat: PdfPageFormat(pageW, pageH));
  final c = page.getGraphics();
  final font = PdfFont.helvetica(pdf);
  double fx(double x) => x * s;
  double fy(double y) => (H - y) * s;

  if (design == 'circle') {
    c.setStrokeColor(PdfColors.grey300);
    c.setLineWidth(max(0.5, 1.0 * s));
    final cx = W / 2, cy = H / 2 + 30 * qScale;
    for (var gen = 0; gen <= maxG; gen++) {
      final r = gen == 0 ? 105.0 * qScale : (radByGen[gen] ?? gen * 220.0 * qScale);
      c.drawEllipse(fx(cx), fy(cy), r * s, r * s);
      c.strokePath();
    }
  }

  // Spouse lines & active love hearts
  final heartPts = <String, Point<double>>{};
  final seenS = <String>{};
  for (final l in spouses) {
    final ua = unitOf[l[0]], ub = unitOf[l[1]];
    if (ua == null || ub == null || ua == ub) continue;
    final k = ua < ub ? '$ua-$ub' : '$ub-$ua';
    if (!seenS.add(k)) continue;
    final p1 = unitCenters[ua], p2 = unitCenters[ub];
    final div = l.length > 2 && l[2] == 1;
    c.setStrokeColor(div ? PdfColors.grey500 : PdfColors.pink400);
    c.setLineWidth(max(0.8, 2.2 * s));
    c.drawLine(fx(p1.x), fy(p1.y), fx(p2.x), fy(p2.y));
    c.strokePath();
    if (!div) {
      final mid = Point((p1.x + p2.x) / 2, (p1.y + p2.y) / 2);
      heartPts['${min(l[0], l[1])}-${max(l[0], l[1])}'] = mid;
    }
  }

  // Single parent-to-child line from love heart or bisected couple
  c.setStrokeColor(lineCol);
  c.setLineWidth(max(0.15, 1.5 * qScale * s));
  for (final e in parentsByChild.entries) {
    final cu = unitOf[e.key];
    if (cu == null) continue;
    final cPos = unitCenters[cu];
    final pIds = e.value;
    final consumed = <int>{};
    for (var i = 0; i < pIds.length; i++) {
      if (consumed.contains(pIds[i])) continue;
      for (var j = i + 1; j < pIds.length; j++) {
        if (consumed.contains(pIds[j])) continue;
        final ua = unitOf[pIds[i]], ub = unitOf[pIds[j]];
        Point<double>? from;
        if (ua != null && ub != null && ua == ub) {
          from = unitCenters[ua];
        } else {
          from = heartPts['${min(pIds[i], pIds[j])}-${max(pIds[i], pIds[j])}'];
        }
        if (from != null) {
          if (design == 'circle') {
            c.drawLine(fx(from.x), fy(from.y), fx(cPos.x), fy(cPos.y));
          } else {
            final ym = (from.y + cPos.y) / 2;
            c.moveTo(fx(from.x), fy(from.y));
            c.lineTo(fx(from.x), fy(ym));
            c.lineTo(fx(cPos.x), fy(ym));
            c.lineTo(fx(cPos.x), fy(cPos.y));
          }
          c.strokePath();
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
      var from = unitCenters[pu];
      final sp = activeSpouseByPerson[pid];
      if (sp != null) {
        final h = heartPts['${min(sp[0], sp[1])}-${max(sp[0], sp[1])}'];
        if (h != null) from = h;
      }
      if (design == 'circle') {
        c.drawLine(fx(from.x), fy(from.y), fx(cPos.x), fy(cPos.y));
      } else {
        final ym = (from.y + cPos.y) / 2;
        c.moveTo(fx(from.x), fy(from.y));
        c.lineTo(fx(from.x), fy(ym));
        c.lineTo(fx(cPos.x), fy(ym));
        c.lineTo(fx(cPos.x), fy(cPos.y));
      }
      c.strokePath();
    }
  }

  // Nodes
  for (var uIdx = 0; uIdx < units.length; uIdx++) {
    final members = units[uIdx];
    final center = unitCenters[uIdx];
    if (members.length == 2) {
      final p1 = pMap[members[0]]!, p2 = pMap[members[1]]!;
      final r = 52.0 * qScale * s;
      c.setFillColor(fillCol);
      c.setStrokeColor(borderCol);
      c.setLineWidth(max(0.5, 1.2 * s));
      c.drawEllipse(fx(center.x), fy(center.y), r, r);
      c.fillAndStrokePath();
      c.drawLine(fx(center.x), fy(center.y) - r, fx(center.x), fy(center.y) + r);
      c.strokePath();
      c.setFillColor(PdfColors.black);
      c.drawString(font, 7 * qScale * s, _displayLabel(p1, a),
          fx(center.x) - r * 0.85, fy(center.y));
      c.drawString(font, 7 * qScale * s, _displayLabel(p2, a),
          fx(center.x) + r * 0.1, fy(center.y));
      continue;
    }

    final p = pMap[members[0]]!;
    final gone = a['hidePassed'] != true && p['passedAway'] == 1;
    c.setFillColor(gone ? PdfColors.grey300 : fillCol);
    c.setStrokeColor(gone ? PdfColors.grey600 : borderCol);
    c.setLineWidth(max(0.4, s));

    var n = _displayLabel(p, a);
    if (n.length > 16) n = '${n.substring(0, 15)}.';
    if (design == 'circle' || design == 'circleDesign') {
      final r = 46.0 * qScale * s;
      c.drawEllipse(fx(center.x), fy(center.y), r, r);
      c.fillAndStrokePath();
      c.setFillColor(gone ? PdfColors.grey700 : PdfColors.black);
      c.drawString(font, 7.5 * qScale * s, n, fx(center.x) - r * 0.72, fy(center.y));
    } else {
      final bw = 132.0 * qScale, bh = 54.0 * qScale;
      c.drawRRect(fx(center.x - bw / 2), fy(center.y + bh / 2), bw * s, bh * s, 6 * s, 6 * s);
      c.fillAndStrokePath();
      c.setFillColor(gone ? PdfColors.grey700 : PdfColors.black);
      c.drawString(font, 8.5 * qScale * s, n, fx(center.x - bw / 2 + 6), fy(center.y - 6));
      final sub = [
        if (gone) 'Late',
        if (a['hideHouse'] != true && (p['house'] ?? '').toString().isNotEmpty) p['house'],
        if (a['hideBlood'] != true && (p['blood'] ?? '').toString().isNotEmpty) p['blood'],
      ].join(' • ');
      if (sub.isNotEmpty) {
        c.drawString(font, 6.8 * qScale * s, sub, fx(center.x - bw / 2 + 6), fy(center.y + 10));
      }
    }
  }

  for (final h in heartPts.values) {
    _drawPdfHeart(c, fx(h.x), fy(h.y), 8.0 * qScale * s);
  }

  c.setFillColor(PdfColors.black);
  final titleFontPt = min(26.0 * qScale, max(10.0, headerPt * 0.45));
  c.drawString(font, titleFontPt, '${a['title']} - Family Tree (${design.toUpperCase()})',
      max(18.0, fx(40)), pageH - headerPt * 0.62);
  return pdf.save();
}

Future<Uint8List> buildMulti(Map a) async {
  final (people, parents, spouses) = _parseAndScope(a);
  final g = computeGenerations(people.map((p) => p['id'] as int).toList(), parents, spouses);
  final name = {for (final p in people) p['id'] as int: _displayLabel(p, a)};
  final par = <int, List<String>>{}, sp = <int, List<String>>{};
  for (final l in parents) { (par[l[1]] ??= []).add(name[l[0]] ?? ''); }
  for (final l in spouses) { (sp[l[0]] ??= []).add(name[l[1]] ?? ''); (sp[l[1]] ??= []).add(name[l[0]] ?? ''); }
  final by = <int, List<Map>>{};
  for (final p in people) { (by[g[p['id']]!] ??= []).add(p); }
  final gs = by.keys.toList()..sort();
  final doc = pw.Document();
  doc.addPage(pw.MultiPage(
      maxPages: max(5000, people.length),
      build: (_) => [
            pw.Header(level: 0, text: '${a['title']} - Family Tree (${a['quality']})'),
            for (final n in gs) ...[
              pw.Header(level: 1, text: 'Generation ${n + 1}'),
              for (final p in by[n]!)
                pw.Container(
                    color: (a['hidePassed'] != true && p['passedAway'] == 1)
                        ? PdfColors.grey300
                        : null,
                    padding: const pw.EdgeInsets.all(4),
                    child: pw.Text(
                        "${_displayLabel(p, a)}"
                        "${a['hidePassed'] != true && p['passedAway'] == 1 ? ' (Late)' : ''}"
                        "${a['hideHouse'] != true && (p['house'] ?? '').toString().isNotEmpty ? ' • ${p['house']}' : ''}"
                        "${a['hideBlood'] != true && (p['blood'] ?? '').toString().isNotEmpty ? ' • ${p['blood']}' : ''}"
                        "${a['hidePhone'] != true && (p['phone'] ?? '').toString().isNotEmpty ? ' • ${p['phone']}' : ''}"
                        "   Parents: ${(par[p['id']] ?? []).join(' & ')}   Spouse: ${(sp[p['id']] ?? []).join(', ')}",
                        style: const pw.TextStyle(fontSize: 10))),
            ],
          ]));
  return doc.save();
}
