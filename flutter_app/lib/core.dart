import 'dart:convert';
import 'dart:io';
import 'dart:math';
import 'package:flutter/material.dart';
import 'package:path/path.dart';
import 'package:sqflite/sqflite.dart';

class Person {
  int? id;
  String name, gender;
  String? photo, blood, house, nick, phone, birth, death;
  bool passed, divorced;
  int sortOrder;
  double? manualX, manualY;

  Person({
    this.id,
    required this.name,
    this.gender = 'M',
    this.photo,
    this.blood,
    this.house,
    this.nick,
    this.phone,
    this.birth,
    this.death,
    this.passed = false,
    this.divorced = false,
    this.sortOrder = 0,
    this.manualX,
    this.manualY,
  });

  Map<String, Object?> toMap() => {
        'id': id,
        'name': name,
        'gender': gender,
        'photoPath': photo,
        'blood': blood,
        'house': house,
        'nick': nick,
        'phone': phone,
        'birthDate': birth,
        'deathDate': death,
        'passedAway': passed ? 1 : 0,
        'sortOrder': sortOrder,
        'manualX': manualX,
        'manualY': manualY,
      };

  factory Person.fromMap(Map<String, Object?> m) => Person(
        id: m['id'] as int?,
        name: m['name'] as String,
        gender: (m['gender'] as String?) ?? 'M',
        photo: m['photoPath'] as String?,
        blood: m['blood'] as String?,
        house: m['house'] as String?,
        nick: m['nick'] as String?,
        phone: m['phone'] as String?,
        birth: m['birthDate'] as String?,
        death: m['deathDate'] as String?,
        passed: m['passedAway'] == 1,
        divorced: m['divorced'] == 1,
        sortOrder: (m['sortOrder'] as int?) ?? 0,
        manualX: (m['manualX'] as num?)?.toDouble(),
        manualY: (m['manualY'] as num?)?.toDouble(),
      );
}

class AppThemeConfig {
  final String id, name;
  final MaterialColor primary;
  final Color lineColor, nodeFill, nodeBorder, heartColor;
  const AppThemeConfig({
    required this.id,
    required this.name,
    required this.primary,
    required this.lineColor,
    required this.nodeFill,
    required this.nodeBorder,
    required this.heartColor,
  });
}

const appThemes = {
  'emerald': AppThemeConfig(
    id: 'emerald',
    name: 'Botanical Emerald',
    primary: Colors.green,
    lineColor: Color(0xFF15803D),
    nodeFill: Color(0xFFECFDF5),
    nodeBorder: Color(0xFF059669),
    heartColor: Color(0xFFE11D48),
  ),
  'royal': AppThemeConfig(
    id: 'royal',
    name: 'Royal Heritage',
    primary: Colors.amber,
    lineColor: Color(0xFFB45309),
    nodeFill: Color(0xFFFFFBEB),
    nodeBorder: Color(0xFFD97706),
    heartColor: Color(0xFFBE123C),
  ),
  'ocean': AppThemeConfig(
    id: 'ocean',
    name: 'Ocean Sapphire',
    primary: Colors.blue,
    lineColor: Color(0xFF0369A1),
    nodeFill: Color(0xFFF0F9FF),
    nodeBorder: Color(0xFF0284C7),
    heartColor: Color(0xFFE11D48),
  ),
  'sunset': AppThemeConfig(
    id: 'sunset',
    name: 'Warm Terracotta',
    primary: Colors.deepOrange,
    lineColor: Color(0xFFC2410C),
    nodeFill: Color(0xFFFFF7ED),
    nodeBorder: Color(0xFFEA580C),
    heartColor: Color(0xFFBE123C),
  ),
  'slate': AppThemeConfig(
    id: 'slate',
    name: 'Classic Charcoal',
    primary: Colors.blueGrey,
    lineColor: Color(0xFF334155),
    nodeFill: Color(0xFFF8FAFC),
    nodeBorder: Color(0xFF475569),
    heartColor: Color(0xFFE11D48),
  ),
};

class DB {
  static Database? _d;
  static String currentDbFile = 'human_connect_v2.db';
  static Future<Database> get db async => _d ??= await _open(currentDbFile);

  static Future<Database> _open(String fileName) async => openDatabase(
        join(await getDatabasesPath(), fileName),
        version: 2,
        onCreate: (d, _) async {
          await d.execute('CREATE TABLE meta(k TEXT PRIMARY KEY, v TEXT)');
          await d.insert('meta', {'k': 'familyName', 'v': 'My Family'});
          await d.insert('meta', {'k': 'themeId', 'v': 'emerald'});
          await d.insert('meta', {'k': 'bgOpacity', 'v': '0.25'});
          await d.execute(
              'CREATE TABLE people(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL,photoPath TEXT,blood TEXT,house TEXT,nick TEXT,phone TEXT,gender TEXT,passedAway INTEGER DEFAULT 0,birthDate TEXT,deathDate TEXT,sortOrder INTEGER DEFAULT 0,manualX REAL,manualY REAL)');
          await d.execute('CREATE INDEX i_name ON people(name)');
          await d.execute(
              'CREATE TABLE parent_links(parentId INTEGER,childId INTEGER,PRIMARY KEY(parentId,childId))');
          await d.execute('CREATE INDEX i_child ON parent_links(childId)');
          await d.execute(
              'CREATE TABLE spouse_links(personA INTEGER,personB INTEGER,divorced INTEGER DEFAULT 0,PRIMARY KEY(personA,personB))');
          await d.execute('CREATE INDEX i_sb ON spouse_links(personB)');
          await d.execute(
              'CREATE TABLE pending_submissions(id INTEGER PRIMARY KEY AUTOINCREMENT,branchRootId INTEGER,submittedBy TEXT,payloadJson TEXT,createdAt TEXT)');
        },
      );

  static Future<List<String>> listProjects() async {
    final dir = Directory(await getDatabasesPath());
    if (!dir.existsSync()) return [currentDbFile];
    final files = dir
        .listSync()
        .whereType<File>()
        .map((f) => basename(f.path))
        .where((n) => n.endsWith('.db'))
        .toList()
      ..sort();
    return files.isEmpty ? [currentDbFile] : files;
  }

  static Future<void> switchProject(String dbFile) async {
    if (_d != null) {
      await _d!.close();
      _d = null;
    }
    currentDbFile = dbFile;
    await db;
  }

  static Future<String> createProject(String title) async {
    final slug = title.toLowerCase().replaceAll(RegExp(r'[^a-z0-9]+'), '_');
    final fileName = 'hc_${slug}_${DateTime.now().millisecondsSinceEpoch}.db';
    await switchProject(fileName);
    await setFamilyName(title);
    return fileName;
  }

  static Future<void> deleteProject(String dbFile) async {
    final all = await listProjects();
    if (all.length <= 1) return;
    if (currentDbFile == dbFile) {
      final fallback = all.firstWhere((f) => f != dbFile);
      await switchProject(fallback);
    }
    final f = File(join(await getDatabasesPath(), dbFile));
    if (f.existsSync()) f.deleteSync();
  }

  static Future<String?> getMeta(String key) async {
    final r = await (await db).query('meta', where: 'k=?', whereArgs: [key]);
    return r.isEmpty ? null : r.first['v'] as String?;
  }

  static Future<void> setMeta(String key, String? value) async {
    final d = await db;
    if (value == null) {
      await d.delete('meta', where: 'k=?', whereArgs: [key]);
    } else {
      await d.insert('meta', {'k': key, 'v': value},
          conflictAlgorithm: ConflictAlgorithm.replace);
    }
  }

  static Future<String> getFamilyName() async =>
      (await getMeta('familyName')) ?? 'My Family';

  static Future<void> setFamilyName(String name) => setMeta('familyName', name);

  static Future<String> getThemeId() async =>
      (await getMeta('themeId')) ?? 'emerald';

  static Future<void> setThemeId(String id) => setMeta('themeId', id);

  static Future<String> getTreeDesign() async =>
      (await getMeta('treeDesign')) ?? 'normal';

  static Future<void> setTreeDesign(String design) =>
      setMeta('treeDesign', design);

  static Future<int> save(Person p) async {
    final d = await db;
    final m = p.toMap();
    if (p.id == null) {
      m.remove('id');
      if (p.sortOrder == 0) {
        final cnt = Sqflite.firstIntValue(
                await d.rawQuery('SELECT COALESCE(MAX(sortOrder),0)+1 FROM people')) ??
            1;
        m['sortOrder'] = cnt;
      }
      return d.insert('people', m);
    }
    await d.update('people', m, where: 'id=?', whereArgs: [p.id]);
    return p.id!;
  }

  static Future<void> remove(int id) async {
    final d = await db;
    await d.transaction((t) async {
      await t.delete('people', where: 'id=?', whereArgs: [id]);
      await t.delete('parent_links',
          where: 'parentId=? OR childId=?', whereArgs: [id, id]);
      await t.delete('spouse_links',
          where: 'personA=? OR personB=?', whereArgs: [id, id]);
    });
  }

  static Future<Person?> get(int id) async {
    final r = await (await db).query('people', where: 'id=?', whereArgs: [id]);
    return r.isEmpty ? null : Person.fromMap(r.first);
  }

  static Future<List<Person>> allPeople() async {
    final r = await (await db).query('people', orderBy: 'sortOrder ASC, id ASC');
    return r.map(Person.fromMap).toList();
  }

  static Future<List<Person>> search(String q) async {
    final d = await db;
    final r = q.trim().isEmpty
        ? await d.query('people', orderBy: 'name COLLATE NOCASE', limit: 400)
        : await d.query('people',
            where: 'name LIKE ? OR nick LIKE ? OR house LIKE ?',
            whereArgs: ['%$q%', '%$q%', '%$q%'],
            orderBy: 'name COLLATE NOCASE',
            limit: 400);
    return r.map(Person.fromMap).toList();
  }

  static Future<List<Person>> _join(String sql, int id) async =>
      (await (await db).rawQuery(sql, [id])).map(Person.fromMap).toList();

  static Future<List<Person>> parents(int id) => _join(
      'SELECT p.* FROM parent_links l JOIN people p ON p.id=l.parentId WHERE l.childId=? ORDER BY p.sortOrder ASC',
      id);
  static Future<List<Person>> children(int id) => _join(
      'SELECT p.* FROM parent_links l JOIN people p ON p.id=l.childId WHERE l.parentId=? ORDER BY p.sortOrder ASC',
      id);
  static Future<List<Person>> spouses(int id) async {
    final r = await (await db).rawQuery(
        'SELECT p.*, s.divorced FROM spouse_links s JOIN people p ON p.id=CASE WHEN s.personA=? THEN s.personB ELSE s.personA END WHERE s.personA=? OR s.personB=?',
        [id, id, id]);
    return r.map(Person.fromMap).toList();
  }

  static Future<void> addParent(int parent, int child) async {
    if (parent == child) return;
    await (await db).insert(
        'parent_links', {'parentId': parent, 'childId': child},
        conflictAlgorithm: ConflictAlgorithm.ignore);
  }

  static Future<void> removeParent(int parent, int child) async => (await db)
      .delete('parent_links',
          where: 'parentId=? AND childId=?', whereArgs: [parent, child])
      .then((_) {});

  static Future<void> addSpouse(int a, int b) async {
    if (a == b) return;
    await (await db).insert(
        'spouse_links', {'personA': a < b ? a : b, 'personB': a < b ? b : a},
        conflictAlgorithm: ConflictAlgorithm.ignore);
  }

  static Future<void> removeSpouse(int a, int b) async => (await db)
      .delete('spouse_links',
          where: 'personA=? AND personB=?',
          whereArgs: [a < b ? a : b, a < b ? b : a])
      .then((_) {});

  static Future<void> setDivorced(int a, int b, bool v) async => (await db)
      .update('spouse_links', {'divorced': v ? 1 : 0},
          where: 'personA=? AND personB=?',
          whereArgs: [a < b ? a : b, a < b ? b : a])
      .then((_) {});

  static Future<void> updateManualPos(int id, double? x, double? y) async {
    await (await db).update('people', {'manualX': x, 'manualY': y},
        where: 'id=?', whereArgs: [id]);
  }

  static Future<void> resetAllManualPos() async {
    await (await db).update('people', {'manualX': null, 'manualY': null});
  }

  static Future<void> swapSiblingOrder(int personId, bool moveRight) async {
    final all = await allPeople();
    final d = await db;
    final pLinks = await d.query('parent_links');
    final myParents = pLinks
        .where((l) => l['childId'] == personId)
        .map((l) => l['parentId'] as int)
        .toSet();
    List<Person> peers;
    if (myParents.isNotEmpty) {
      final peerIds = pLinks
          .where((l) => myParents.contains(l['parentId']))
          .map((l) => l['childId'] as int)
          .toSet();
      peers = all.where((p) => peerIds.contains(p.id)).toList();
    } else {
      peers = all;
    }
    final idx = peers.indexWhere((p) => p.id == personId);
    if (idx == -1) return;
    final targetIdx = moveRight ? idx + 1 : idx - 1;
    if (targetIdx < 0 || targetIdx >= peers.length) return;

    await d.transaction((t) async {
      for (var i = 0; i < peers.length; i++) {
        await t.update('people', {'sortOrder': i + 1},
            where: 'id=?', whereArgs: [peers[i].id]);
      }
      await t.update('people', {'sortOrder': targetIdx + 1},
          where: 'id=?', whereArgs: [peers[idx].id]);
      await t.update('people', {'sortOrder': idx + 1},
          where: 'id=?', whereArgs: [peers[targetIdx].id]);
    });
  }

  static Future<List<List<int>>> edges(int id) async {
    final d = await db;
    final out = <List<int>>[];
    for (final r in await d.query('parent_links',
        columns: ['parentId'], where: 'childId=?', whereArgs: [id])) {
      out.add([r['parentId'] as int, 0]);
    }
    for (final r in await d.query('parent_links',
        columns: ['childId'], where: 'parentId=?', whereArgs: [id])) {
      out.add([r['childId'] as int, 1]);
    }
    for (final r in await d.query('spouse_links',
        where: 'personA=? OR personB=?', whereArgs: [id, id])) {
      out.add([(r['personA'] == id ? r['personB'] : r['personA']) as int, 2]);
    }
    return out;
  }

  static Future<Map<String, dynamic>> exportData({bool includePhotosBase64 = false}) async {
    final d = await db;
    final rawPeople =
        (await d.query('people', orderBy: 'sortOrder ASC, id ASC')).map((e) {
      final m = Map<String, Object?>.from(e);
      if (includePhotosBase64 && m['photoPath'] != null) {
        final f = File(m['photoPath'] as String);
        if (f.existsSync()) {
          m['photoBase64'] = base64Encode(f.readAsBytesSync());
        }
      }
      return m;
    }).toList();

    return {
      'familyName': await getFamilyName(),
      'themeId': await getThemeId(),
      'people': rawPeople,
      'parents': (await d.query('parent_links'))
          .map((e) => [e['parentId'] as int, e['childId'] as int])
          .toList(),
      'spouses': (await d.query('spouse_links'))
          .map((e) => [
                e['personA'] as int,
                e['personB'] as int,
                (e['divorced'] as int?) ?? 0
              ])
          .toList(),
    };
  }

  static Future<void> restoreData(
      Map<String, dynamic> data, String photoDirPath) async {
    final d = await db;
    await d.transaction((t) async {
      await t.delete('people');
      await t.delete('parent_links');
      await t.delete('spouse_links');
      if (data['familyName'] is String) {
        await t.insert(
            'meta', {'k': 'familyName', 'v': data['familyName']},
            conflictAlgorithm: ConflictAlgorithm.replace);
      }
      for (final raw in (data['people'] as List)) {
        final m = Map<String, Object?>.from(raw as Map);
        final b64 = m.remove('photoBase64') as String?;
        if (b64 != null && b64.isNotEmpty) {
          final target =
              File(join(photoDirPath, 'restored_${m['id']}_${DateTime.now().millisecondsSinceEpoch}.jpg'));
          target.writeAsBytesSync(base64Decode(b64));
          m['photoPath'] = target.path;
        } else {
          m['photoPath'] = null;
        }
        await t.insert('people', m);
      }
      for (final l in (data['parents'] as List)) {
        final pair = (l as List).cast<int>();
        await t.insert('parent_links', {'parentId': pair[0], 'childId': pair[1]},
            conflictAlgorithm: ConflictAlgorithm.ignore);
      }
      for (final s in (data['spouses'] as List)) {
        final row = (s as List).cast<int>();
        await t.insert(
            'spouse_links',
            {
              'personA': row[0],
              'personB': row[1],
              'divorced': row.length > 2 ? row[2] : 0
            },
            conflictAlgorithm: ConflictAlgorithm.ignore);
      }
    });
  }

  static Future<void> addPendingSubmission(
      int? branchRootId, String submittedBy, String payloadJson) async {
    await (await db).insert('pending_submissions', {
      'branchRootId': branchRootId,
      'submittedBy': submittedBy,
      'payloadJson': payloadJson,
      'createdAt': DateTime.now().toIso8601String(),
    });
  }

  static Future<List<Map<String, Object?>>> pendingSubmissions() async =>
      (await db).query('pending_submissions', orderBy: 'id DESC');

  static Future<void> removePendingSubmission(int id) async =>
      (await db).delete('pending_submissions', where: 'id=?', whereArgs: [id]).then((_) {});
}

Map<int, int> computeGenerations(
    List<int> ids, List<List<int>> parents, List<List<int>> spouses) {
  final g = {for (final i in ids) i: 0};
  for (var r = 0; r < 80; r++) {
    var ch = false;
    for (final l in parents) {
      if ((g[l[1]] ?? 0) <= (g[l[0]] ?? 0)) {
        g[l[1]] = (g[l[0]] ?? 0) + 1;
        ch = true;
      }
    }
    for (final l in spouses) {
      final m = max(g[l[0]] ?? 0, g[l[1]] ?? 0);
      if (g[l[0]] != m || g[l[1]] != m) {
        g[l[0]] = m;
        g[l[1]] = m;
        ch = true;
      }
    }
    if (!ch) break;
  }
  return g;
}

Set<int> computeInLawIds(
    List<Person> people, List<List<int>> parents, List<List<int>> spouses) {
  final hasParents = {for (final l in parents) l[1]};
  final hasChildren = {for (final l in parents) l[0]};
  final gens = computeGenerations(
      [for (final p in people) if (p.id != null) p.id!], parents, spouses);
  final spMap = <int, List<int>>{};
  for (final s in spouses) {
    (spMap[s[0]] ??= []).add(s[1]);
    (spMap[s[1]] ??= []).add(s[0]);
  }
  final out = <int>{};
  for (final p in people) {
    final id = p.id;
    if (id == null) continue;
    if ((gens[id] ?? 0) == 0) continue;
    if (!hasParents.contains(id)) {
      final sp = spMap[id] ?? [];
      if (sp.any(hasParents.contains) ||
          (sp.isNotEmpty && !hasChildren.contains(id))) {
        out.add(id);
      }
    }
  }
  return out;
}

Widget avatar(Person p, {double r = 22}) {
  final has = p.photo != null && File(p.photo!).existsSync();
  return CircleAvatar(
    radius: r,
    backgroundColor: p.passed ? Colors.grey.shade400 : Colors.green.shade200,
    backgroundImage: has ? FileImage(File(p.photo!)) : null,
    child: has
        ? null
        : Text(p.name.isEmpty ? '?' : p.name[0].toUpperCase(),
            style: TextStyle(color: p.passed ? Colors.grey.shade800 : Colors.green.shade900)),
  );
}

class Legend extends StatelessWidget {
  const Legend({super.key});
  static Widget _dot(Color k) =>
      Container(width: 12, height: 12, decoration: BoxDecoration(color: k, shape: BoxShape.circle));
  @override
  Widget build(BuildContext c) => Padding(
      padding: const EdgeInsets.all(6),
      child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
        _dot(Colors.green.shade200),
        const Text(' Living      '),
        _dot(Colors.grey.shade400),
        const Text(' Late (passed away)')
      ]));
}

Future<Person?> pickPerson(BuildContext c, {String title = 'Choose person'}) =>
    showDialog<Person>(context: c, builder: (_) => _Picker(title));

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
              TextField(
                  autofocus: true,
                  decoration: const InputDecoration(
                      prefixIcon: Icon(Icons.search), hintText: 'Search name'),
                  onChanged: find),
              Expanded(
                  child: ListView.builder(
                      itemCount: list.length,
                      itemBuilder: (_, i) {
                        final p = list[i];
                        return ListTile(
                            leading: avatar(p, r: 16),
                            title: Text(p.name,
                                style: TextStyle(
                                    color: p.passed ? Colors.grey.shade700 : null)),
                            subtitle: Text([
                              if (p.passed) 'Late',
                              if ((p.house ?? '').isNotEmpty) p.house!
                            ].join(' • ')),
                            onTap: () => Navigator.pop(c, p));
                      }))
            ])),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(c), child: const Text('Cancel'))
        ],
      );
}
