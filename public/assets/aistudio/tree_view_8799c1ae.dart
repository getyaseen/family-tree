import 'dart:math';
import 'package:flutter/material.dart';
import 'core.dart';
import 'person_form.dart';

class Ln {
  final Offset a, b;
  final Color c;
  final bool elbow;
  Ln(this.a, this.b, this.c, this.elbow);
}

class _LP extends CustomPainter {
  final List<Ln> l;
  _LP(this.l);
  @override
  void paint(Canvas cv, Size s) {
    for (final x in l) {
      final p = Paint()..color = x.c..style = PaintingStyle.stroke..strokeWidth = 2.5;
      final path = Path()..moveTo(x.a.dx, x.a.dy);
      if (x.elbow) {
        final ym = (x.a.dy + x.b.dy) / 2;
        path..lineTo(x.a.dx, ym)..lineTo(x.b.dx, ym);
      }
      path.lineTo(x.b.dx, x.b.dy);
      cv.drawPath(path, p);
    }
  }

  @override
  bool shouldRepaint(_LP o) => true;
}

class TreeView extends StatefulWidget {
  final int id;
  const TreeView({super.key, required this.id});
  @override
  State<TreeView> createState() => _TS();
}

class _TS extends State<TreeView> {
  static const bw = 120.0, bh = 64.0, gx = 28.0, gy = 70.0;
  final ctrl = TransformationController();
  late int cur;
  Person? me;
  List<Person> par = [], mid = [], kids = [];
  double W = 400;

  @override
  void initState() {
    super.initState();
    cur = widget.id;
    load();
  }

  // Only the person, parents, spouses and children are loaded: always fast.
  Future<void> load() async {
    final m = await DB.get(cur);
    final a = await DB.parents(cur), s = await DB.spouses(cur), k = await DB.children(cur);
    if (!mounted || m == null) return;
    final h = s.length ~/ 2;
    final row = [...s.take(h), m, ...s.skip(h)];
    W = max(400.0, [a.length, row.length, k.length].reduce(max) * (bw + gx) + gx);
    ctrl.value = Matrix4.translationValues(-(W / 2 - MediaQuery.of(context).size.width / 2), 0, 0);
    setState(() { me = m; par = a; mid = row; kids = k; });
  }

  List<Offset> rowPos(int n, int r) {
    final left = (W - (n * bw + (n - 1) * gx)) / 2;
    return [for (var j = 0; j < n; j++) Offset(left + j * (bw + gx), 30 + r * (bh + gy))];
  }

  Future<void> tap(Person p) async {
    if (p.id == cur) {
      await Navigator.push(context, MaterialPageRoute(builder: (_) => PersonForm(id: cur)));
    } else {
      cur = p.id!;
    }
    load();
  }

  Widget box(Person p) {
    final c = p.id == cur;
    return GestureDetector(
        onTap: () => tap(p),
        child: Container(
            width: bw,
            height: bh,
            padding: const EdgeInsets.all(4),
            decoration: BoxDecoration(color: p.passed ? Colors.grey.shade300 : Colors.green.shade100, border: Border.all(color: c ? Colors.green.shade900 : (p.passed ? Colors.grey : Colors.green), width: c ? 3 : 1), borderRadius: BorderRadius.circular(10)),
            child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
              Text(p.name, maxLines: 2, overflow: TextOverflow.ellipsis, textAlign: TextAlign.center, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: p.passed ? Colors.grey.shade700 : Colors.black)),
              if (p.passed) const Text('Late', style: TextStyle(fontSize: 10, color: Colors.grey)),
              if (p.divorced) const Text('divorced', style: TextStyle(fontSize: 10, color: Colors.red)),
            ])));
  }

  @override
  Widget build(BuildContext c) {
    if (me == null) return Scaffold(appBar: AppBar(), body: const Center(child: CircularProgressIndicator()));
    final pp = rowPos(par.length, 0), mp = rowPos(mid.length, 1), kp = rowPos(kids.length, 2);
    final mi = mid.indexWhere((p) => p.id == cur);
    final top = Offset(mp[mi].dx + bw / 2, mp[mi].dy), bot = Offset(mp[mi].dx + bw / 2, mp[mi].dy + bh), ctr = Offset(mp[mi].dx + bw / 2, mp[mi].dy + bh / 2);
    final g = Colors.green.shade700;
    final lines = <Ln>[
      for (var i = 0; i < par.length; i++) Ln(Offset(pp[i].dx + bw / 2, pp[i].dy + bh), top, g, true),
      for (var i = 0; i < kids.length; i++) Ln(bot, Offset(kp[i].dx + bw / 2, kp[i].dy), g, true),
      for (var i = 0; i < mid.length; i++) if (i != mi) Ln(ctr, Offset(mp[i].dx + bw / 2, mp[i].dy + bh / 2), mid[i].divorced ? Colors.grey : Colors.pink, false),
    ];
    final H = 60 + 3 * (bh + gy);
    Widget at(Person p, Offset o) => Positioned(left: o.dx, top: o.dy, child: box(p));
    return Scaffold(
      appBar: AppBar(title: Text(me!.name), actions: [IconButton(icon: const Icon(Icons.edit), onPressed: () => tap(me!))]),
      body: Column(children: [
        Expanded(
            child: InteractiveViewer(
                transformationController: ctrl,
                constrained: false,
                minScale: 0.3,
                maxScale: 3,
                boundaryMargin: const EdgeInsets.all(300),
                child: SizedBox(width: W, height: H, child: Stack(children: [
                  CustomPaint(size: Size(W, H), painter: _LP(lines)),
                  for (var i = 0; i < par.length; i++) at(par[i], pp[i]),
                  for (var i = 0; i < mid.length; i++) at(mid[i], mp[i]),
                  for (var i = 0; i < kids.length; i++) at(kids[i], kp[i]),
                ])))),
        const Padding(padding: EdgeInsets.only(top: 4), child: Text('Tap a person to move the tree to them. Tap the centre person to edit.', style: TextStyle(fontSize: 12))),
        const SafeArea(child: Legend()),
      ]),
    );
  }
}
