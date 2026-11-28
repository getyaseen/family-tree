import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'core.dart';
import 'person_form.dart';
import 'tree_view.dart';
import 'relation.dart';
import 'pdf_export.dart';
import 'more_tools.dart';

void main() => runApp(const App());

class App extends StatelessWidget {
  const App({super.key});
  @override
  Widget build(BuildContext c) => MaterialApp(
        title: 'Human Connect',
        debugShowCheckedModeBanner: false,
        theme: ThemeData(useMaterial3: true, colorSchemeSeed: Colors.green),
        home: const Home(),
      );
}

class Home extends StatefulWidget {
  const Home({super.key});
  @override
  State<Home> createState() => _HS();
}

class _HS extends State<Home> {
  List<Person> list = [];
  String q = '';
  String familyName = 'Human Connect';

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    final r = await DB.search(q);
    final fn = await DB.getFamilyName();
    if (mounted) {
      setState(() {
        list = r;
        familyName = fn;
      });
    }
  }

  Future<void> go(Widget w) async {
    await Navigator.push(context, MaterialPageRoute(builder: (_) => w));
    load();
  }

  void _openToolboxSheet(BuildContext c) {
    showModalBottomSheet<void>(
      context: c,
      showDragHandle: true,
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 4, 16, 16),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            const ListTile(
              dense: true,
              leading: Icon(Icons.build_outlined),
              title: Text('Family Toolbox', style: TextStyle(fontWeight: FontWeight.bold)),
            ),
            ListTile(
              leading: const Icon(Icons.compare_arrows),
              title: const Text('Relate (Relationship Finder)'),
              onTap: () {
                Navigator.pop(ctx);
                go(const RelationPage());
              },
            ),
            ListTile(
              leading: const Icon(Icons.bar_chart_outlined),
              title: const Text('Facts, Backup & Viewer'),
              onTap: () {
                Navigator.pop(ctx);
                go(const MoreToolsPage());
              },
            ),
            ListTile(
              leading: const Icon(Icons.picture_as_pdf_outlined),
              title: const Text('Export PDF'),
              onTap: () {
                Navigator.pop(ctx);
                exportPdf(c);
              },
            ),
          ]),
        ),
      ),
    );
  }

  Future<void> _openMoreMenuSheet(BuildContext c) async {
    final currentThemeId = await DB.getThemeId();
    final currentBg = await DB.getMeta('bgImage');
    if (!c.mounted) return;
    await showModalBottomSheet<void>(
      context: c,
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
                onPressed: () async {
                  final xf = await ImagePicker().pickImage(source: ImageSource.gallery);
                  if (xf != null) {
                    await DB.setMeta('bgImage', xf.path);
                  }
                  if (ctx.mounted) Navigator.pop(ctx);
                },
              ),
              if (currentBg != null)
                TextButton.icon(
                  icon: const Icon(Icons.layers_clear, size: 18),
                  label: const Text('Clear BG'),
                  onPressed: () async {
                    await DB.setMeta('bgImage', null);
                    if (ctx.mounted) Navigator.pop(ctx);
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
                ActionChip(
                  label: Text(entry[1] as String),
                  onPressed: () async {
                    final next = entry[0] as TreeDesign;
                    await DB.setTreeDesign(next.name);
                    if (ctx.mounted) Navigator.pop(ctx);
                    if (list.isNotEmpty) {
                      go(TreeView(id: list.first.id!, initialDesign: next));
                    }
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
                  selected: currentThemeId == t.id,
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
  Widget build(BuildContext c) => Scaffold(
        appBar: AppBar(title: Text(familyName), actions: [
          IconButton(
            icon: const Icon(Icons.more_vert),
            tooltip: 'Theme & Tree Options',
            onPressed: () => _openMoreMenuSheet(c),
          ),
        ]),
        body: Column(children: [
          Padding(
              padding: const EdgeInsets.fromLTRB(8, 8, 8, 4),
              child: Row(children: [
                Expanded(
                  child: TextField(
                      decoration: const InputDecoration(
                          prefixIcon: Icon(Icons.search),
                          hintText: 'Search name, nick name, or house',
                          border: OutlineInputBorder()),
                      onChanged: (v) {
                        q = v;
                        load();
                      }),
                ),
              ])),
          Padding(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
              child: Row(children: [
                Expanded(
                  child: OutlinedButton.icon(
                    icon: const Icon(Icons.layers_outlined, size: 18),
                    label: const Text('Projects'),
                    onPressed: () => go(const MoreToolsPage()),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: FilledButton.icon(
                    icon: const Icon(Icons.person_add, size: 18),
                    label: const Text('Add a person'),
                    onPressed: () => go(const PersonForm()),
                  ),
                ),
              ])),
          Expanded(
              child: list.isEmpty
                  ? const Center(child: Text('No people yet. Tap "Add a person".'))
                  : ListView.builder(
                      itemCount: list.length,
                      itemBuilder: (_, i) {
                        final p = list[i];
                        return ListTile(
                          tileColor: p.passed ? Colors.grey.shade200 : null,
                          leading: avatar(p),
                          title: Text(p.name,
                              style: TextStyle(
                                  color: p.passed ? Colors.grey.shade700 : null)),
                          subtitle: Text([
                            if (p.passed) 'Late',
                            if ((p.house ?? '').isNotEmpty) p.house!,
                            if ((p.nick ?? '').isNotEmpty) '"${p.nick}"',
                            if ((p.blood ?? '').isNotEmpty) p.blood!,
                          ].join(' • ')),
                          trailing: IconButton(
                              icon: const Icon(Icons.edit),
                              onPressed: () => go(PersonForm(id: p.id))),
                          onTap: () => go(TreeView(id: p.id!)),
                        );
                      })),
          const Legend(),
        ]),
        bottomNavigationBar: BottomAppBar(
          height: 60,
          padding: const EdgeInsets.symmetric(horizontal: 12),
          child: Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
            const Text('People', style: TextStyle(fontWeight: FontWeight.w600)),
            FilledButton.tonalIcon(
              icon: const Icon(Icons.build_outlined, size: 18),
              label: const Text('Toolbox (Relate · Facts · PDF)'),
              onPressed: () => _openToolboxSheet(c),
            ),
          ]),
        ),
      );
}
