import 'dart:io';
import 'package:flutter/material.dart';
import 'package:path/path.dart';
import 'package:sqflite/sqflite.dart';

class Person {
  int? id;
  String name, gender;
  String? photo, blood, house, nick, phone, birth, death;
  bool passed, divorced;
  Person({this.id, required this.name, this.gender = 'M', this.photo, this.blood, this.house, this.nick, this.phone, this.birth, this.death, this.passed = false, this.divorced = false});
  Map<String, Object?> toMap() => {'id': id, 'name': name, 'gender': gender, 'photoPath': photo, 'blood': blood, 'house': house, 'nick': nick, 'phone': phone, 'birthDate': birth, 'deathDate': death, 'passedAway': passed ? 1 : 0};
  factory Person.fromMap(Map<String, Object?> m) => Person(id: m['id'] as int?, name: m['name'] as String, gender: (m['gender'] as String?) ?? 'M', photo: m['photoPath'] as String?, blood: m['blood'] as String?, house: m['house'] as String?, nick: m['nick'] as String?, phone: m['phone'] as String?, birth: m['birthDate'] as String?, death: m['deathDate'] as String?, passed: m['passedAway'] == 1, divorced: m['divorced'] == 1);
}

class DB {
  static Database? _d;
  static Future<Database> get db async => _d ??= await _open();
  static Future<Database> _open() async => openDatabase(join(await getDatabasesPath(), 'human_connect.db'), version: 1, onCreate: (d, _) async {
        await d.execute('CREATE TABLE people(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL,photoPath TEXT,blood TEXT,house TEXT,nick TEXT,phone TEXT,gender TEXT,passedAway INTEGER DEFAULT 0,birthDate TEXT,deathDate TEXT)');
        await d.execute('CREATE INDEX i_name ON people(name)');
        await d.execute('CREATE TABLE parent_links(parentId INTEGER,childId INTEGER,PRIMARY KEY(parentId,childId))');
        await d.execute('CREATE INDEX i_child ON parent_links(childId)');
        await d.execute('CREATE TABLE spouse_links(personA INTEGER,personB INTEGER,divorced INTEGER DEFAULT 0,PRIMARY KEY(personA,personB))');
        await d.execute('CREATE INDEX i_sb ON spouse_links(personB)');
      });

  static Future<int> save(Person p) async {
    final d = await db;
    final m = p.toMap();
    if (p.id == null) {
      m.remove('id');
      return d.insert('people', m);
    }
    await d.update('people', m, where: 'id=?', whereArgs: [p.id]);
    return p.id!;
  }

  static Future<void> remove(int id) async {
    final d = await db;
    await d.transaction((t) async {
      await t.delete('people', where: 'id=?', whereArgs: [id]);
      await t.delete('parent_links', where: 'parentId=? OR childId=?', whereArgs: [id, id]);
      await t.delete('spouse_links', where: 'personA=? OR personB=?', whereArgs: [id, id]);
    });
  }

  static Future<Person?> get(int id) async {
    final r = await (await db).query('people', where: 'id=?', whereArgs: [id]);
    return r.isEmpty ? null : Person.fromMap(r.first);
  }

  static Future<List<Person>> search(String q) async {
    final d = await db;
    final r = q.trim().isEmpty
        ? await d.query('people', orderBy: 'name COLLATE NOCASE')
        : await d.query('people', where: 'name LIKE ? OR nick LIKE ?', whereArgs: ['%$q%', '%$q%'], orderBy: 'name COLLATE NOCASE', limit: 300);
    return r.map(Person.fromMap).toList();
  }

  static Future<List<Person>> _join(String sql, int id) async => (await (await db).rawQuery(sql, [id])).map(Person.fromMap).toList();
  static Future<List<Person>> parents(int id) => _join('SELECT p.* FROM parent_links l JOIN people p ON p.id=l.parentId WHERE l.childId=?', id);
  static Future<List<Person>> children(int id) => _join('SELECT p.* FROM parent_links l JOIN people p ON p.id=l.childId WHERE l.parentId=?', id);
  static Future<List<Person>> spouses(int id) async {
    final r = await (await db).rawQuery('SELECT p.*, s.divorced FROM spouse_links s JOIN people p ON p.id=CASE WHEN s.personA=? THEN s.personB ELSE s.personA END WHERE s.personA=? OR s.personB=?', [id, id, id]);
    return r.map(Person.fromMap).toList();
  }

  static Future<void> addParent(int parent, int child) async {
    if (parent == child) return;
    await (await db).insert('parent_links', {'parentId': parent, 'childId': child}, conflictAlgorithm: ConflictAlgorithm.ignore);
  }

  static Future<void> removeParent(int parent, int child) async => (await db).delete('parent_links', where: 'parentId=? AND childId=?', whereArgs: [parent, child]).then((_) {});

  static Future<void> addSpouse(int a, int b) async {
    if (a == b) return;
    await (await db).insert('spouse_links', {'personA': a < b ? a : b, 'personB': a < b ? b : a}, conflictAlgorithm: ConflictAlgorithm.ignore);
  }

  static Future<void> removeSpouse(int a, int b) async => (await db).delete('spouse_links', where: 'personA=? AND personB=?', whereArgs: [a < b ? a : b, a < b ? b : a]).then((_) {});
  static Future<void> setDivorced(int a, int b, bool v) async => (await db).update('spouse_links', {'divorced': v ? 1 : 0}, where: 'personA=? AND personB=?', whereArgs: [a < b ? a : b, a < b ? b : a]).then((_) {});

  /// type: 0 = to a parent, 1 = to a child, 2 = to a spouse
  static Future<List<List<int>>> edges(int id) async {
    final d = await db;
    final out = <List<int>>[];
    for (final r in await d.query('parent_links', columns: ['parentId'], where: 'childId=?', whereArgs: [id])) out.add([r['parentId'] as int, 0]);
    for (final r in await d.query('parent_links', columns: ['childId'], where: 'parentId=?', whereArgs: [id])) out.add([r['childId'] as int, 1]);
    for (final r in await d.query('spouse_links', where: 'personA=? OR personB=?', whereArgs: [id, id])) out.add([(r['personA'] == id ? r['personB'] : r['personA']) as int, 2]);
    return out;
  }

  static Future<Map<String, dynamic>> exportData() async {
    final d = await db;
    return {
      'people': (await d.query('people')).map((e) => Map<String, Object?>.from(e)).toList(),
      'parents': (await d.query('parent_links')).map((e) => [e['parentId'] as int, e['childId'] as int]).toList(),
      'spouses': (await d.query('spouse_links')).map((e) => [e['personA'] as int, e['personB'] as int]).toList(),
    };
  }
}

Widget avatar(Person p, {double r = 22}) {
  final has = p.photo != null && File(p.photo!).existsSync();
  return CircleAvatar(
    radius: r,
    backgroundColor: p.passed ? Colors.grey.shade400 : Colors.green.shade200,
    backgroundImage: has ? FileImage(File(p.photo!)) : null,
    child: has ? null : Text(p.name.isEmpty ? '?' : p.name[0].toUpperCase()),
  );
}

class Legend extends StatelessWidget {
  const Legend({super.key});
  static Widget _dot(Color k) => Container(width: 14, height: 14, decoration: BoxDecoration(color: k, shape: BoxShape.circle));
  @override
  Widget build(BuildContext c) => Padding(
      padding: const EdgeInsets.all(6),
      child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [_dot(Colors.green.shade200), const Text(' Living      '), _dot(Colors.grey.shade400), const Text(' Late (passed away)')]));
}

Future<Person?> pickPerson(BuildContext c, {String title = 'Choose person'}) => showDialog<Person>(context: c, builder: (_) => _Picker(title));

class _Picker extends StatefulWidget {
  final String title;
  const _Picker(this.title);
  @override
  State<_Picker> createState() => _PS();
}

class _PS extends State<_Picker> {
  List<Person> list = [];
  @override
  void initState() {
    super.initState();
    find('');
  }

  Future<void> find(String q) async {
    final r = await DB.search(q);
    if (mounted) setState(() => list = r);
  }

  @override
  Widget build(BuildContext c) => AlertDialog(
        title: Text(widget.title),
        content: SizedBox(
            width: double.maxFinite,
            height: 420,
            child: Column(children: [
              TextField(autofocus: true, decoration: const InputDecoration(prefixIcon: Icon(Icons.search), hintText: 'Search name'), onChanged: find),
              Expanded(
                  child: ListView.builder(
                      itemCount: list.length,
                      itemBuilder: (_, i) {
                        final p = list[i];
                        return ListTile(leading: avatar(p, r: 16), title: Text(p.name, style: TextStyle(color: p.passed ? Colors.grey.shade700 : null)), subtitle: Text([if (p.passed) 'Late', if ((p.house ?? '').isNotEmpty) p.house!].join(' • ')), onTap: () => Navigator.pop(c, p));
                      }))
            ])),
        actions: [TextButton(onPressed: () => Navigator.pop(c), child: const Text('Cancel'))],
      );
}
