import 'dart:io';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:path/path.dart';
import 'package:path_provider/path_provider.dart';
import 'core.dart';

class PersonForm extends StatefulWidget {
  final int? id;
  const PersonForm({super.key, this.id});
  @override
  State<PersonForm> createState() => _FS();
}

class _FS extends State<PersonForm> {
  int? id;
  final name = TextEditingController(),
      house = TextEditingController(),
      nick = TextEditingController(),
      phone = TextEditingController();
  String? photo, blood, birth, death;
  String gender = 'M';
  bool passed = false;
  int sortOrder = 0;
  double? manualX, manualY;
  List<Person> par = [], sp = [], kids = [];

  @override
  void initState() {
    super.initState();
    id = widget.id;
    if (id != null) load();
  }

  Future<void> load() async {
    final p = await DB.get(id!);
    if (p == null || !mounted) return;
    name.text = p.name;
    house.text = p.house ?? '';
    nick.text = p.nick ?? '';
    phone.text = p.phone ?? '';
    photo = p.photo;
    blood = p.blood;
    birth = p.birth;
    death = p.death;
    gender = p.gender;
    passed = p.passed;
    sortOrder = p.sortOrder;
    manualX = p.manualX;
    manualY = p.manualY;
    await rel();
  }

  Future<void> rel() async {
    final a = await DB.parents(id!),
        b = await DB.spouses(id!),
        c = await DB.children(id!);
    if (mounted) {
      setState(() {
        par = a;
        sp = b;
        kids = c;
      });
    }
  }

  void msg(String t) =>
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(t)));

  Future<void> pick(ImageSource s) async {
    final x = await ImagePicker()
        .pickImage(source: s, maxWidth: 400, maxHeight: 400, imageQuality: 80);
    if (x == null) return;
    final dir = await getApplicationDocumentsDirectory();
    final f = await File(x.path)
        .copy(join(dir.path, 'p${DateTime.now().millisecondsSinceEpoch}.jpg'));
    setState(() => photo = f.path);
  }

  Future<void> save() async {
    if (name.text.trim().isEmpty) {
      msg('Please type a name');
      return;
    }
    id = await DB.save(Person(
      id: id,
      name: name.text.trim(),
      gender: gender,
      photo: photo,
      blood: blood,
      house: house.text.trim(),
      nick: nick.text.trim(),
      phone: phone.text.trim(),
      birth: birth,
      death: passed ? death : null,
      passed: passed,
      sortOrder: sortOrder,
      manualX: manualX,
      manualY: manualY,
    ));
    await rel();
    msg('Saved. You can now edit relationships below.');
  }

  Future<void> del() async {
    final ok = await showDialog<bool>(
        context: context,
        builder: (c) => AlertDialog(
                title: const Text('Delete this person?'),
                content: const Text('Their links to relatives are removed too.'),
                actions: [
                  TextButton(
                      onPressed: () => Navigator.pop(c, false),
                      child: const Text('No')),
                  FilledButton(
                      onPressed: () => Navigator.pop(c, true),
                      child: const Text('Delete'))
                ]));
    if (ok == true) {
      await DB.remove(id!);
      if (mounted) Navigator.pop(context);
    }
  }

  Widget dateField(String label, String? v, void Function(String?) set) =>
      ListTile(
        contentPadding: EdgeInsets.zero,
        title: Text(v == null ? label : '$label: $v'),
        trailing: Row(mainAxisSize: MainAxisSize.min, children: [
          if (v != null)
            IconButton(
                icon: const Icon(Icons.clear),
                onPressed: () => setState(() => set(null))),
          const Icon(Icons.calendar_today)
        ]),
        onTap: () async {
          final d = await showDatePicker(
              context: context,
              initialDate: DateTime(1980),
              firstDate: DateTime(1700),
              lastDate: DateTime.now());
          if (d != null) setState(() => set(d.toIso8601String().substring(0, 10)));
        },
      );

  Widget relBox(String t, List<Person> l, Future<void> Function(int me, int o) add,
          Future<void> Function(int me, int o) rm,
          {bool spouse = false}) =>
      Card(
          child: Padding(
        padding: const EdgeInsets.all(8),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(
                child: Text(t, style: const TextStyle(fontWeight: FontWeight.bold))),
            TextButton.icon(
                icon: const Icon(Icons.add),
                label: const Text('Add'),
                onPressed: () async {
                  final p = await pickPerson(context, title: t);
                  if (p != null && p.id != id) {
                    await add(id!, p.id!);
                    await rel();
                  }
                })
          ]),
          for (final p in l)
            ListTile(
                dense: true,
                leading: avatar(p, r: 16),
                title: Text(p.name),
                subtitle: p.passed ? const Text('Late') : null,
                trailing: Row(mainAxisSize: MainAxisSize.min, children: [
                  if (spouse) ...[
                    const Text('Divorced'),
                    Switch(
                        value: p.divorced,
                        onChanged: (v) async {
                          await DB.setDivorced(id!, p.id!, v);
                          await rel();
                        })
                  ],
                  IconButton(
                      icon: const Icon(Icons.close),
                      onPressed: () async {
                        await rm(id!, p.id!);
                        await rel();
                      })
                ])),
        ]),
      ));

  @override
  Widget build(BuildContext c) {
    const groups = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];
    final cur = Person(name: name.text, photo: photo, passed: passed);
    return Scaffold(
      appBar: AppBar(
          title: Text(widget.id == null ? 'Add person' : 'Edit person'),
          actions: [
            if (id != null)
              IconButton(icon: const Icon(Icons.delete), onPressed: del)
          ]),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        Center(child: avatar(cur, r: 50)),
        Row(mainAxisAlignment: MainAxisAlignment.center, children: [
          TextButton.icon(
              icon: const Icon(Icons.photo),
              label: const Text('Gallery'),
              onPressed: () => pick(ImageSource.gallery)),
          TextButton.icon(
              icon: const Icon(Icons.camera_alt),
              label: const Text('Camera'),
              onPressed: () => pick(ImageSource.camera)),
        ]),
        TextField(
            controller: name,
            decoration: const InputDecoration(labelText: 'Full name *'),
            onChanged: (_) => setState(() {})),
        TextField(
            controller: nick,
            decoration: const InputDecoration(labelText: 'Nick name')),
        TextField(
            controller: house,
            decoration: const InputDecoration(labelText: 'House name')),
        TextField(
            controller: phone,
            keyboardType: TextInputType.phone,
            decoration: const InputDecoration(labelText: 'Phone (optional)')),
        const SizedBox(height: 8),
        DropdownButtonFormField<String>(
            value: blood,
            decoration: const InputDecoration(labelText: 'Blood group'),
            items: [
              for (final g in groups) DropdownMenuItem(value: g, child: Text(g))
            ],
            onChanged: (v) => setState(() => blood = v)),
        const SizedBox(height: 8),
        SegmentedButton<String>(
            segments: const [
              ButtonSegment(value: 'M', label: Text('Male')),
              ButtonSegment(value: 'F', label: Text('Female'))
            ],
            selected: {gender},
            onSelectionChanged: (s) => setState(() => gender = s.first)),
        dateField('Birth date (optional)', birth, (v) => birth = v),
        SwitchListTile(
            contentPadding: EdgeInsets.zero,
            title: const Text('Passed away'),
            value: passed,
            onChanged: (v) => setState(() => passed = v)),
        if (passed)
          dateField('Date of passing (optional)', death, (v) => death = v),
        FilledButton.icon(
            icon: const Icon(Icons.save),
            label: const Text('Save'),
            onPressed: save),
        const SizedBox(height: 16),
        if (id == null)
          const Text(
              'Save this person first, then you can add parents, spouses and children.')
        else ...[
          relBox('Parents', par, (m, o) => DB.addParent(o, m),
              (m, o) => DB.removeParent(o, m)),
          relBox('Spouses (Multiple & Divorced)', sp, DB.addSpouse,
              DB.removeSpouse,
              spouse: true),
          relBox('Children', kids, (m, o) => DB.addParent(m, o),
              (m, o) => DB.removeParent(m, o)),
        ],
        const SizedBox(height: 40),
      ]),
    );
  }
}
