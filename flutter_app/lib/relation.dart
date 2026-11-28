import 'package:flutter/material.dart';
import 'core.dart';

class Step {
  final Person p;
  final int t; // 0 up to parent, 1 down to child, 2 spouse
  Step(this.p, this.t);
}

Future<List<List<Step>>> findPaths(int a, int b) async {
  if (a == b) return [[]];
  final dist = {a: 0};
  final preds = <int, List<List<int>>>{};
  var fr = [a];
  while (fr.isNotEmpty && !dist.containsKey(b) && dist[fr.first]! < 14) {
    final nx = <int>[];
    for (final n in fr) {
      for (final e in await DB.edges(n)) {
        final m = e[0];
        if (!dist.containsKey(m)) {
          dist[m] = dist[n]! + 1;
          nx.add(m);
          (preds[m] ??= []).add([n, e[1]]);
        } else if (dist[m] == dist[n]! + 1) {
          (preds[m] ??= []).add([n, e[1]]);
        }
      }
    }
    fr = nx;
  }
  if (!dist.containsKey(b)) return [];
  final res = <List<List<int>>>[];
  void walk(int n, List<List<int>> acc) {
    if (res.length >= 6) return;
    if (n == a) {
      res.add(acc.reversed.toList());
      return;
    }
    for (final p in preds[n] ?? <List<int>>[]) {
      walk(p[0], [...acc, [n, p[1]]]);
    }
  }
  walk(b, []);
  final cache = <int, Person>{};
  final out = <List<Step>>[];
  for (final r in res) {
    final steps = <Step>[];
    for (final x in r) {
      steps.add(Step(cache[x[0]] ??= (await DB.get(x[0]))!, x[1]));
    }
    out.add(steps);
  }
  return out;
}

String _g(Person p, String m, String f) => p.gender == 'F' ? f : m;

String describe(List<Step> s) {
  final n = s.length;
  if (n >= 4 &&
      n.isEven &&
      s.take(n ~/ 2).every((x) => x.t == 0) &&
      s.skip(n ~/ 2).every((x) => x.t == 1)) {
    final k = n ~/ 2 - 1;
    const ord = ['', 'first', 'second', 'third', 'fourth'];
    return '${k < 5 ? ord[k] : '${k}th'} cousin';
  }
  final parts = <String>[];
  for (var i = 0; i < n; i++) {
    final x = s[i];
    if (x.t == 0 && i + 1 < n && s[i + 1].t == 1) {
      parts.add(_g(s[i + 1].p, 'brother', 'sister'));
      i++;
    } else if (x.t == 0) {
      parts.add(_g(x.p, 'father', 'mother'));
    } else if (x.t == 1) {
      parts.add(_g(x.p, 'son', 'daughter'));
    } else {
      parts.add(_g(x.p, 'husband', 'wife'));
    }
  }
  return parts.join("'s ");
}

class RelationPage extends StatefulWidget {
  const RelationPage({super.key});
  @override
  State<RelationPage> createState() => _RS();
}

class _RS extends State<RelationPage> {
  Person? a, b;
  List<String> out = [];
  bool busy = false;

  Widget btn(String label, Person? p, void Function(Person) set) => Card(
      child: ListTile(
          leading: p == null ? const Icon(Icons.person_search) : avatar(p, r: 18),
          title: Text(p?.name ?? label),
          onTap: () async {
            final r = await pickPerson(context, title: label);
            if (r != null) setState(() => set(r));
          }));

  Future<void> find() async {
    setState(() {
      busy = true;
      out = [];
    });
    final ps = await findPaths(a!.id!, b!.id!);
    final res = <String>[];
    if (ps.isEmpty) {
      res.add('No connection found yet. Add parent or spouse links to connect them.');
    }
    for (final s in ps) {
      res.add(s.isEmpty
          ? 'Same person'
          : "${b!.name} is ${a!.name}'s ${describe(s)}\n(${[a!.name, ...s.map((x) => x.p.name)].join(' → ')})");
    }
    setState(() {
      busy = false;
      out = res;
    });
  }

  @override
  Widget build(BuildContext c) => Scaffold(
        appBar: AppBar(title: const Text('How are they related?')),
        body: ListView(padding: const EdgeInsets.all(12), children: [
          btn('Choose first person', a, (p) => a = p),
          btn('Choose second person', b, (p) => b = p),
          FilledButton(
              onPressed: a == null || b == null || busy ? null : find,
              child: Text(busy ? 'Searching…' : 'Find relationship')),
          if (out.length > 1)
            const Padding(
                padding: EdgeInsets.only(top: 12),
                child: Text('They are connected in more than one way:',
                    style: TextStyle(fontWeight: FontWeight.bold))),
          for (final t in out)
            Card(child: Padding(padding: const EdgeInsets.all(12), child: Text(t))),
        ]),
      );
}
