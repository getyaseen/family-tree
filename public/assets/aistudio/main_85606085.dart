import 'package:flutter/material.dart';
import 'core.dart';
import 'person_form.dart';
import 'tree_view.dart';
import 'relation.dart';
import 'pdf_export.dart';

void main() => runApp(const App());

class App extends StatelessWidget {
  const App({super.key});
  @override
  Widget build(BuildContext c) => MaterialApp(title: 'Human Connect', debugShowCheckedModeBanner: false, theme: ThemeData(useMaterial3: true, colorSchemeSeed: Colors.green), home: const Home());
}

class Home extends StatefulWidget {
  const Home({super.key});
  @override
  State<Home> createState() => _HS();
}

class _HS extends State<Home> {
  List<Person> list = [];
  String q = '';
  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    final r = await DB.search(q);
    if (mounted) setState(() => list = r);
  }

  Future<void> go(Widget w) async {
    await Navigator.push(context, MaterialPageRoute(builder: (_) => w));
    load();
  }

  @override
  Widget build(BuildContext c) => Scaffold(
        appBar: AppBar(title: const Text('Human Connect'), actions: [
          IconButton(icon: const Icon(Icons.compare_arrows), tooltip: 'How are two people related?', onPressed: () => go(const RelationPage())),
          IconButton(icon: const Icon(Icons.picture_as_pdf), tooltip: 'Export PDF', onPressed: () => exportPdf(c)),
        ]),
        body: Column(children: [
          Padding(
              padding: const EdgeInsets.all(8),
              child: TextField(
                  decoration: const InputDecoration(prefixIcon: Icon(Icons.search), hintText: 'Search name or nick name', border: OutlineInputBorder()),
                  onChanged: (v) {
                    q = v;
                    load();
                  })),
          Expanded(
              child: list.isEmpty
                  ? const Center(child: Text('No people yet. Tap "Add person".'))
                  : ListView.builder(
                      itemCount: list.length,
                      itemBuilder: (_, i) {
                        final p = list[i];
                        return ListTile(
                          tileColor: p.passed ? Colors.grey.shade200 : null,
                          leading: avatar(p),
                          title: Text(p.name, style: TextStyle(color: p.passed ? Colors.grey.shade700 : null)),
                          subtitle: Text([if (p.passed) 'Late', if ((p.house ?? '').isNotEmpty) p.house!, if ((p.nick ?? '').isNotEmpty) '"${p.nick}"'].join(' • ')),
                          trailing: IconButton(icon: const Icon(Icons.edit), onPressed: () => go(PersonForm(id: p.id))),
                          onTap: () => go(TreeView(id: p.id!)),
                        );
                      })),
          const SafeArea(child: Legend()),
        ]),
        floatingActionButton: FloatingActionButton.extended(icon: const Icon(Icons.person_add), label: const Text('Add person'), onPressed: () => go(const PersonForm())),
      );
}
