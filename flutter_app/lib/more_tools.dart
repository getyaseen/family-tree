import 'dart:convert';
import 'dart:io';
import 'dart:math';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';
import 'core.dart';

class MoreToolsPage extends StatefulWidget {
  const MoreToolsPage({super.key});
  @override
  State<MoreToolsPage> createState() => _MS();
}

class _MS extends State<MoreToolsPage> {
  int total = 0, living = 0, lateCount = 0, gens = 0, male = 0, female = 0;
  List<Map<String, Object?>> pending = [];
  List<String> projects = [];

  @override
  void initState() {
    super.initState();
    loadFacts();
  }

  Future<void> loadFacts() async {
    final data = await DB.exportData();
    final people = (data['people'] as List).cast<Map>().map((e) => Person.fromMap(e.cast())).toList();
    final parents = (data['parents'] as List).map((e) => (e as List).cast<int>()).toList();
    final spouses = (data['spouses'] as List).map((e) => (e as List).cast<int>()).toList();
    final gMap = computeGenerations([for (final x in people) x.id!], parents, spouses);
    final pend = await DB.pendingSubmissions();
    final projs = await DB.listProjects();
    if (!mounted) return;
    setState(() {
      total = people.length;
      living = people.where((x) => !x.passed).length;
      lateCount = people.where((x) => x.passed).length;
      gens = gMap.values.isEmpty ? 0 : gMap.values.reduce(max) + 1;
      male = people.where((x) => x.gender == 'M').length;
      female = people.where((x) => x.gender == 'F').length;
      pending = pend;
      projects = projs;
    });
  }

  Future<void> manageProjectsDialog() async {
    final ctrl = TextEditingController();
    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Multiple Family Projects'),
        content: SizedBox(
          width: double.maxFinite,
          child: SingleChildScrollView(
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              for (final dbFile in projects)
                ListTile(
                  dense: true,
                  leading: Icon(
                    dbFile == DB.currentDbFile ? Icons.check_circle : Icons.folder_outlined,
                    color: dbFile == DB.currentDbFile ? Colors.green : null,
                  ),
                  title: Text(dbFile, maxLines: 1, overflow: TextOverflow.ellipsis),
                  trailing: projects.length > 1
                      ? IconButton(
                          icon: const Icon(Icons.delete_outline, color: Colors.red),
                          onPressed: () async {
                            await DB.deleteProject(dbFile);
                            if (ctx.mounted) Navigator.pop(ctx);
                            loadFacts();
                          },
                        )
                      : null,
                  onTap: () async {
                    await DB.switchProject(dbFile);
                    if (ctx.mounted) Navigator.pop(ctx);
                    loadFacts();
                  },
                ),
              const Divider(),
              TextField(
                controller: ctrl,
                decoration: const InputDecoration(labelText: 'New project name'),
              ),
            ]),
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Close')),
          FilledButton(
            onPressed: () async {
              final name = ctrl.text.trim();
              if (name.isEmpty) return;
              await DB.createProject(name);
              if (ctx.mounted) Navigator.pop(ctx);
              loadFacts();
            },
            child: const Text('Create'),
          ),
        ],
      ),
    );
  }

  Future<void> backupCopy() async {
    final data = await DB.exportData(includePhotosBase64: true);
    final dir = await getTemporaryDirectory();
    final file = File(p.join(dir.path, 'human_connect_backup.hcbackup.json'));
    await file.writeAsString(jsonEncode(data));
    await Share.shareXFiles([XFile(file.path)], text: 'Human Connect Family Backup');
  }

  Future<void> restoreBackup() async {
    final res = await FilePicker.platform.pickFiles(type: FileType.any);
    if (res == null || res.files.single.path == null) return;
    final raw = await File(res.files.single.path!).readAsString();
    final data = jsonDecode(raw) as Map<String, dynamic>;
    final dir = await getApplicationDocumentsDirectory();
    await DB.restoreData(data, dir.path);
    await loadFacts();
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Backup restored')));
    }
  }

  Future<void> sendWhatsAppBranchLink() async {
    final root = await pickPerson(context, title: 'Branch starts from');
    if (root == null) return;
    final fn = await DB.getFamilyName();
    final msg = Uri.encodeComponent(
        'Human Connect — Please fill in your family branch details starting from ${root.name} ($fn) and send back the completed JSON/form for approval.');
    await launchUrl(Uri.parse('https://wa.me/?text=$msg'), mode: LaunchMode.externalApplication);
  }

  Future<void> importRelativeSubmission() async {
    final res = await FilePicker.platform.pickFiles(type: FileType.any);
    if (res == null || res.files.single.path == null) return;
    final raw = await File(res.files.single.path!).readAsString();
    await DB.addPendingSubmission(null, 'Relative Form', raw);
    await loadFacts();
  }

  Future<void> exportFamilyViewerHtml() async {
    var hideName = false, hideHouse = false, hideBlood = false, hidePhone = false, hideNick = false, hidePassed = false;
    final ok = await showDialog<bool>(
        context: context,
        builder: (ctx) => StatefulBuilder(
            builder: (c, set) => AlertDialog(
                  title: const Text('Family Viewer Privacy Options'),
                  content: SingleChildScrollView(
                      child: Column(mainAxisSize: MainAxisSize.min, children: [
                    CheckboxListTile(title: const Text('Hide Name'), value: hideName, onChanged: (v) => set(() => hideName = v!)),
                    CheckboxListTile(title: const Text('Hide House name'), value: hideHouse, onChanged: (v) => set(() => hideHouse = v!)),
                    CheckboxListTile(title: const Text('Hide Blood group'), value: hideBlood, onChanged: (v) => set(() => hideBlood = v!)),
                    CheckboxListTile(title: const Text('Hide Phone number'), value: hidePhone, onChanged: (v) => set(() => hidePhone = v!)),
                    CheckboxListTile(title: const Text('Hide Nick name'), value: hideNick, onChanged: (v) => set(() => hideNick = v!)),
                    CheckboxListTile(title: const Text('Hide Passed Away'), value: hidePassed, onChanged: (v) => set(() => hidePassed = v!)),
                  ])),
                  actions: [
                    TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Cancel')),
                    FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Create HTML')),
                  ],
                )));
    if (ok != true) return;
    final data = await DB.exportData();
    final people = (data['people'] as List).cast<Map>().map((m) => {
          'id': m['id'],
          'name': hideName ? 'Member' : m['name'],
          'house': hideHouse ? null : m['house'],
          'blood': hideBlood ? null : m['blood'],
          'phone': hidePhone ? null : m['phone'],
          'nick': hideNick ? null : m['nick'],
          'passedAway': hidePassed ? 0 : m['passedAway'],
        }).toList();
    final famName = (data['familyName'] ?? 'Family').toString()
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;');
    final safeJson = jsonEncode(people).replaceAll('</', r'<\/');
    final html = '''<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>$famName Viewer</title></head><body style="font-family:sans-serif;padding:16px"><h2>$famName — Family Viewer</h2><input id="q" placeholder="Search name, house or blood..." style="width:100%;padding:8px" oninput="draw()"><div id="cnt" style="font-size:12px;color:#555;margin:6px 0"></div><div id="out"></div><script>const P=$safeJson;const MAX=300;function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}function draw(){const q=document.getElementById('q').value.toLowerCase();const m=P.filter(x=>!q||(x.name||'').toLowerCase().includes(q)||(x.house||'').toLowerCase().includes(q)||(x.blood||'').toLowerCase().includes(q));document.getElementById('cnt').textContent=m.length>MAX?'Showing first '+MAX+' of '+m.length+' members (type to search)':m.length+' members';document.getElementById('out').innerHTML=m.slice(0,MAX).map(x=>'<div style="padding:8px;border-bottom:1px solid #ddd"><b>'+esc(x.name)+'</b> '+(x.passedAway?'(Late)':'')+'<br>'+esc(x.house||'')+' '+esc(x.blood||'')+' '+esc(x.phone||'')+'</div>').join('');}draw();</script></body></html>''';
    final dir = await getTemporaryDirectory();
    final file = File(p.join(dir.path, 'family_viewer.html'));
    await file.writeAsString(html);
    await Share.shareXFiles([XFile(file.path)], text: 'Family Viewer (Open in Browser)');
  }

  @override
  Widget build(BuildContext c) => Scaffold(
        appBar: AppBar(title: const Text('Tools, Facts & Backup')),
        body: ListView(padding: const EdgeInsets.all(14), children: [
          Card(
              child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Text('Family Facts', style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
              const SizedBox(height: 8),
              Wrap(spacing: 16, runSpacing: 8, children: [
                Text('People: $total'),
                Text('Living: $living'),
                Text('Passed away: $lateCount'),
                Text('Generations: $gens'),
                Text('Male: $male'),
                Text('Female: $female'),
              ]),
            ]),
          )),
          const SizedBox(height: 10),
          ListTile(leading: const Icon(Icons.layers), title: Text('Multiple Family Projects (${projects.length})'), subtitle: Text('Active: ${DB.currentDbFile}'), onTap: manageProjectsDialog),
          ListTile(leading: const Icon(Icons.share), title: const Text('Send Branch Collection Link in WhatsApp'), onTap: sendWhatsAppBranchLink),
          ListTile(leading: const Icon(Icons.inbox), title: const Text('Import Relative Form Submission for Approval'), onTap: importRelativeSubmission),
          ListTile(leading: const Icon(Icons.language), title: const Text('Export Family Viewer (No app needed)'), onTap: exportFamilyViewerHtml),
          ListTile(leading: const Icon(Icons.backup), title: const Text('Need a Backup Copy (Photos + Links + Order)'), onTap: backupCopy),
          ListTile(leading: const Icon(Icons.restore), title: const Text('Restore a Backup'), onTap: restoreBackup),
          if (pending.isNotEmpty) ...[
            const Divider(),
            Text('Pending Approval (${pending.length})', style: const TextStyle(fontWeight: FontWeight.bold)),
            for (final s in pending)
              ListTile(
                title: Text(s['submittedBy'] as String? ?? 'Relative'),
                subtitle: Text(s['createdAt'] as String? ?? ''),
                trailing: IconButton(
                    icon: const Icon(Icons.delete),
                    onPressed: () async {
                      await DB.removePendingSubmission(s['id'] as int);
                      loadFacts();
                    }),
              ),
          ],
        ]),
      );
}
