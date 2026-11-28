import 'dart:math';
import 'dart:typed_data';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;
import 'package:printing/printing.dart';
import 'core.dart';

Future<void> exportPdf(BuildContext c) async {
  final name = TextEditingController(text: 'Family');
  var single = true;
  final ok = await showDialog<bool>(
      context: c,
      builder: (_) => StatefulBuilder(
          builder: (ctx, set) => AlertDialog(
                title: const Text('Export PDF'),
                content: Column(mainAxisSize: MainAxisSize.min, children: [
                  TextField(controller: name, decoration: const InputDecoration(labelText: 'Family name (heading)')),
                  RadioListTile<bool>(value: true, groupValue: single, onChanged: (v) => set(() => single = v!), title: const Text('Single-page tree')),
                  RadioListTile<bool>(value: false, groupValue: single, onChanged: (v) => set(() => single = v!), title: const Text('Multi-page list')),
                ]),
                actions: [TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')), FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Create'))],
              )));
  if (ok != true || !c.mounted) return;
  ScaffoldMessenger.of(c).showSnackBar(const SnackBar(content: Text('Creating PDF… please wait')));
  final data = await DB.exportData();
  data['title'] = name.text;
  final bytes = await compute(single ? buildSingle : buildMulti, data); // runs in background isolate
  await Printing.sharePdf(bytes: bytes, filename: 'family_tree.pdf');
}

(List<Map>, List<List<int>>, List<List<int>>) _parse(Map a) => (
      (a['people'] as List).cast<Map>(),
      (a['parents'] as List).map((e) => (e as List).cast<int>()).toList(),
      (a['spouses'] as List).map((e) => (e as List).cast<int>()).toList(),
    );

/// Generation of everybody. Capped rounds = safe even if data has a loop.
Map<int, int> _gens(List<int> ids, List<List<int>> parents, List<List<int>> spouses) {
  final g = {for (final i in ids) i: 0};
  for (var r = 0; r < 80; r++) {
    var ch = false;
    for (final l in parents) {
      if (g[l[1]]! <= g[l[0]]!) { g[l[1]] = g[l[0]]! + 1; ch = true; }
    }
    for (final l in spouses) {
      final m = max(g[l[0]]!, g[l[1]]!);
      if (g[l[0]] != m || g[l[1]] != m) { g[l[0]] = m; g[l[1]] = m; ch = true; }
    }
    if (!ch) break;
  }
  return g;
}

Future<Uint8List> buildSingle(Map a) async {
  final (people, parents, spouses) = _parse(a);
  final ids = people.map((p) => p['id'] as int).toList()..sort();
  final g = _gens(ids, parents, spouses);
  final kids = <int, List<int>>{}, sp = <int, List<int>>{};
  for (final l in parents) { (kids[l[0]] ??= []).add(l[1]); }
  for (final l in spouses) { (sp[l[0]] ??= []).add(l[1]); (sp[l[1]] ??= []).add(l[0]); }
  const bw = 100.0, cw = 110.0, bh = 44.0, rh = 90.0, mg = 80.0, top = 120.0;
  final nextX = <int, double>{}, pos = <int, double>{}, placed = <int>{};

  // Layout: children first, then parents centred over them. Couples sit side by side.
  void unit(int p) {
    if (placed.contains(p)) return;
    placed.add(p);
    final u = [p];
    for (final s in sp[p] ?? <int>[]) { if (placed.add(s)) u.add(s); }
    final ks = <int>{for (final m in u) ...?kids[m]};
    for (final k in ks) { unit(k); }
    final cx = [for (final k in ks) if (pos.containsKey(k)) pos[k]! + bw / 2];
    var x = nextX[g[p]!] ?? 0.0;
    if (cx.isNotEmpty) {
      final mid = (cx.reduce(min) + cx.reduce(max)) / 2;
      x = max(x, mid - (u.length * cw - 10) / 2);
    }
    for (var i = 0; i < u.length; i++) { pos[u[i]] = x + i * cw; }
    nextX[g[p]!] = x + u.length * cw;
  }

  final hasPar = {for (final l in parents) l[1]};
  for (final i in ids.where((i) => !hasPar.contains(i) && g[i] == 0)) { unit(i); }
  for (final i in ids) { unit(i); }

  final rows = (g.values.isEmpty ? 0 : g.values.reduce(max)) + 1;
  final mx = nextX.values.isEmpty ? 400.0 : nextX.values.reduce(max);
  final W = mx + 2 * mg, H = rows * rh + top + mg + 60;
  final s = [1.0, 14400 / W, 14400 / H].reduce(min); // fit inside the 14400 pt PDF limit
  final pdf = PdfDocument();
  final page = PdfPage(pdf, pageFormat: PdfPageFormat(W * s, H * s));
  final c = page.getGraphics();
  final font = PdfFont.helvetica(pdf);
  double fx(double x) => x * s;
  double fy(double y) => (H - y) * s;
  double bx(int id) => mg + pos[id]!;
  double by(int id) => top + g[id]! * rh;

  c.setStrokeColor(PdfColors.green700);
  c.setLineWidth(max(0.5, 1.5 * s));
  for (final l in parents) {
    if (!pos.containsKey(l[0]) || !pos.containsKey(l[1])) continue;
    final x1 = bx(l[0]) + bw / 2, y1 = by(l[0]) + bh, x2 = bx(l[1]) + bw / 2, y2 = by(l[1]), ym = (y1 + y2) / 2;
    c.moveTo(fx(x1), fy(y1));
    c.lineTo(fx(x1), fy(ym));
    c.lineTo(fx(x2), fy(ym));
    c.lineTo(fx(x2), fy(y2));
    c.strokePath();
  }
  c.setStrokeColor(PdfColors.pink400);
  c.setLineWidth(max(0.8, 3 * s));
  for (final l in spouses) {
    if (!pos.containsKey(l[0]) || !pos.containsKey(l[1])) continue;
    c.drawLine(fx(bx(l[0]) + bw / 2), fy(by(l[0]) + bh / 2), fx(bx(l[1]) + bw / 2), fy(by(l[1]) + bh / 2));
    c.strokePath();
  }
  for (final p in people) {
    final id = p['id'] as int;
    if (!pos.containsKey(id)) continue;
    final gone = p['passedAway'] == 1;
    c.setFillColor(gone ? PdfColors.grey300 : PdfColors.green100);
    c.setStrokeColor(gone ? PdfColors.grey600 : PdfColors.green800);
    c.setLineWidth(max(0.3, s));
    c.drawRRect(fx(bx(id)), fy(by(id) + bh), bw * s, bh * s, 6 * s, 6 * s);
    c.fillAndStrokePath();
    c.setFillColor(gone ? PdfColors.grey700 : PdfColors.black);
    var n = p['name'] as String;
    if (n.length > 18) n = '${n.substring(0, 17)}.';
    c.drawString(font, 9 * s, n, fx(bx(id) + 4), fy(by(id) + 18));
    if (gone) c.drawString(font, 7 * s, 'Late', fx(bx(id) + 4), fy(by(id) + 32));
  }
  c.setFillColor(PdfColors.black);
  c.drawString(font, 36 * s, '${a['title']} - Family Tree', fx(mg), fy(70));
  c.setFillColor(PdfColors.green100);
  c.drawRect(fx(mg), 30 * s, 16 * s, 16 * s);
  c.fillPath();
  c.setFillColor(PdfColors.black);
  c.drawString(font, 12 * s, 'Living', fx(mg + 22), 34 * s);
  c.setFillColor(PdfColors.grey300);
  c.drawRect(fx(mg + 100), 30 * s, 16 * s, 16 * s);
  c.fillPath();
  c.setFillColor(PdfColors.black);
  c.drawString(font, 12 * s, 'Late (passed away)', fx(mg + 122), 34 * s);
  return pdf.save();
}

Future<Uint8List> buildMulti(Map a) async {
  final (people, parents, spouses) = _parse(a);
  final g = _gens(people.map((p) => p['id'] as int).toList(), parents, spouses);
  final name = {for (final p in people) p['id'] as int: p['name'] as String};
  final par = <int, List<String>>{}, sp = <int, List<String>>{};
  for (final l in parents) { (par[l[1]] ??= []).add(name[l[0]] ?? ''); }
  for (final l in spouses) { (sp[l[0]] ??= []).add(name[l[1]] ?? ''); (sp[l[1]] ??= []).add(name[l[0]] ?? ''); }
  final by = <int, List<Map>>{};
  for (final p in people) { (by[g[p['id']]!] ??= []).add(p); }
  final gs = by.keys.toList()..sort();
  final doc = pw.Document();
  doc.addPage(pw.MultiPage(maxPages: 5000, build: (_) => [
        pw.Header(level: 0, text: '${a['title']} - Family Tree'),
        for (final n in gs) ...[
          pw.Header(level: 1, text: 'Generation ${n + 1}'),
          for (final p in (by[n]!..sort((x, y) => '${x['name']}'.compareTo('${y['name']}'))))
            pw.Container(
                color: p['passedAway'] == 1 ? PdfColors.grey300 : null,
                padding: const pw.EdgeInsets.all(4),
                child: pw.Text("${p['name']}${p['passedAway'] == 1 ? '  (Late)' : ''}   Parents: ${(par[p['id']] ?? []).join(' & ')}   Spouse: ${(sp[p['id']] ?? []).join(', ')}", style: const pw.TextStyle(fontSize: 10))),
        ],
      ]));
  return doc.save();
}
