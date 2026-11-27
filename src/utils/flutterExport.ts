import JSZip from 'jszip';
import type { DatabaseSnapshot } from '../types';

export function generateFlutterSourceBundle(): string {
  return generateDatabaseHelperDart();
}

export async function exportCompleteFlutterZip(snapshot?: DatabaseSnapshot): Promise<void> {
  const zip = new JSZip();

  zip.file('pubspec.yaml', generatePubspecYaml());
  zip.file('analysis_options.yaml', generateAnalysisOptions());
  zip.file('README.md', generateReadmeMd());

  const assets = zip.folder('assets')!;
  assets.file('carnetpro_seed.json', JSON.stringify(snapshot || {}, null, 2));

  const lib = zip.folder('lib')!;
  lib.file('main.dart', generateMainDart());

  const models = lib.folder('models')!;
  models.file('models.dart', generateModelsDart());

  const db = lib.folder('db')!;
  db.file('database_helper.dart', generateDatabaseHelperDart());

  const utils = lib.folder('utils')!;
  utils.file('grade_calculator.dart', generateGradeCalculatorDart());
  utils.file('pdf_exporter.dart', generatePdfExporterDart());

  const l10n = lib.folder('l10n')!;
  l10n.file('app_strings.dart', generateAppStringsDart());

  const screens = lib.folder('screens')!;
  screens.file('login_screen.dart', generateLoginScreenDart());
  screens.file('dashboard_screen.dart', generateDashboardScreenDart());
  screens.file('grades_screen.dart', generateGradesScreenDart());
  screens.file('attendance_screen.dart', generateAttendanceScreenDart());
  screens.file('schedule_screen.dart', generateScheduleScreenDart());
  screens.file('statistics_screen.dart', generateStatisticsScreenDart());
  screens.file('documents_archive_screen.dart', generateDocumentsArchiveScreenDart());
  screens.file('bulk_screen.dart', generateBulkScreenDart());
  screens.file('settings_sync_screen.dart', generateSettingsSyncScreenDart());

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `carnetpro_flutter_project_${new Date().toISOString().slice(0, 10)}.zip`;
  a.click();
  URL.revokeObjectURL(url);
}

function generatePubspecYaml(): string {
  return `name: carnetpro
description: Application mobile Flutter de gestion scolaire pour enseignants (SQLite local, 4 évaluations, absences élèves/prof, archives datées, emploi du temps 8h-18h, statistiques séparées, PDF FR/AR/EN).
publish_to: 'none'
version: 2.2.0+1

environment:
  sdk: '>=3.3.0 <4.0.0'

dependencies:
  flutter:
    sdk: flutter
  flutter_localizations:
    sdk: flutter
  sqflite: ^2.3.3
  path: ^1.9.0
  path_provider: ^2.1.4
  crypto: ^3.0.5
  intl: ^0.19.0
  pdf: ^3.11.1
  printing: ^5.13.3
  excel: ^4.0.6
  file_picker: ^8.1.2
  share_plus: ^10.0.2
  flutter_local_notifications: ^17.2.3
  shared_preferences: ^2.3.2

dev_dependencies:
  flutter_test:
    sdk: flutter
  flutter_lints: ^4.0.0

flutter:
  uses-material-design: true
  assets:
    - assets/carnetpro_seed.json
`;
}

function generateAnalysisOptions(): string {
  return `include: package:flutter_lints/flutter.yaml

linter:
  rules:
    prefer_const_constructors: true
    avoid_print: false
`;
}

function generateReadmeMd(): string {
  return `# CarnetPro — Projet Flutter Complet (SQLite / sqflite)

Ce projet Flutter est aligné avec la version Preview (hors synchronisation cloud, 100% local SQLite) et inclut vos données actuelles dans \`assets/carnetpro_seed.json\`.

## Démarrage rapide
1. Assurez-vous d'avoir Flutter SDK (>= 3.3.0) installé :
   \`\`\`bash
   flutter pub get
   flutter run
   \`\`\`
2. Compte démonstration intégré dans SQLite :
   - **Email :** \`prof@carnetpro.local\`
   - **Mot de passe :** \`123456\`

## Fonctionnalités & Architecture incluses
- \`lib/main.dart\` : Mode clair/sombre, 6 palettes couleur, langue FR / AR (RTL) / EN, gestion complète des années scolaires (création avec 3 trimestres par défaut modifiables de 1 à 6, modification, suppression confirmée).
- \`lib/db/database_helper.dart\` : Base SQLite locale à 13 tables initialisée automatiquement depuis \`assets/carnetpro_seed.json\`, import/export \`.sqlite\` et \`.json\`, déplacement d'élèves avec conservation des données, opérations en masse.
- \`lib/utils/grade_calculator.dart\` : 4 évaluations initialement vides, compteur \`+/-\` appliqué à l'Éval 3, moyenne \`(Σ cochées + 2 × Éval 4) / coeff\`.
- \`lib/utils/pdf_exporter.dart\` : Bulletins scolaires, relevés de notes, registres d'absences élèves & enseignant, emploi du temps, statistiques personnalisables (avec Éval 1..4 séparées) et index d'archives PDF respectant la langue active (FR / AR RTL / EN).
- \`lib/screens/\` : 9 écrans complets fidèles au Preview (\`login_screen\`, \`dashboard_screen\`, \`grades_screen\`, \`attendance_screen\`, \`schedule_screen\`, \`statistics_screen\`, \`documents_archive_screen\`, \`bulk_screen\`, \`settings_sync_screen\`).
`;
}

function generateMainDart(): string {
  return `import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'db/database_helper.dart';
import 'models/models.dart';
import 'l10n/app_strings.dart';
import 'screens/login_screen.dart';
import 'screens/dashboard_screen.dart';
import 'screens/grades_screen.dart';
import 'screens/attendance_screen.dart';
import 'screens/schedule_screen.dart';
import 'screens/statistics_screen.dart';
import 'screens/documents_archive_screen.dart';
import 'screens/bulk_screen.dart';
import 'screens/settings_sync_screen.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await DatabaseHelper.instance.database;
  runApp(const CarnetProApp());
}

class CarnetProApp extends StatefulWidget {
  const CarnetProApp({super.key});

  @override
  State<CarnetProApp> createState() => _CarnetProAppState();
}

class _CarnetProAppState extends State<CarnetProApp> {
  String _lang = 'fr';
  String _themeId = 'blue';
  bool _darkMode = false;
  TeacherAccount? _teacher;

  static const Map<String, Color> _themeSeeds = {
    'blue': Color(0xFF2563EB),
    'emerald': Color(0xFF059669),
    'indigo': Color(0xFF4F46E5),
    'amber': Color(0xFFD97706),
    'rose': Color(0xFFE11D48),
    'slate': Color(0xFF334155),
  };

  @override
  void initState() {
    super.initState();
    _loadPrefs();
  }

  Future<void> _loadPrefs() async {
    final lang = await DatabaseHelper.instance.getSetting('language') ?? 'fr';
    final theme = await DatabaseHelper.instance.getSetting('theme_color') ?? 'blue';
    final dark = (await DatabaseHelper.instance.getSetting('dark_mode')) == '1';
    if (mounted) {
      setState(() {
        _lang = lang;
        _themeId = theme;
        _darkMode = dark;
      });
    }
  }

  void _onLanguageChanged(String lang) async {
    await DatabaseHelper.instance.setSetting('language', lang);
    setState(() => _lang = lang);
  }

  void _onThemeChanged(String themeId) async {
    await DatabaseHelper.instance.setSetting('theme_color', themeId);
    setState(() => _themeId = themeId);
  }

  void _onDarkModeChanged(bool dark) async {
    await DatabaseHelper.instance.setSetting('dark_mode', dark ? '1' : '0');
    setState(() => _darkMode = dark);
  }

  @override
  Widget build(BuildContext context) {
    final seed = _themeSeeds[_themeId] ?? _themeSeeds['blue']!;
    return MaterialApp(
      title: 'CarnetPro',
      debugShowCheckedModeBanner: false,
      locale: Locale(_lang),
      supportedLocales: const [Locale('fr'), Locale('ar'), Locale('en')],
      localizationsDelegates: const [
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      themeMode: _darkMode ? ThemeMode.dark : ThemeMode.light,
      theme: ThemeData(
        useMaterial3: true,
        colorSchemeSeed: seed,
        brightness: Brightness.light,
      ),
      darkTheme: ThemeData(
        useMaterial3: true,
        colorSchemeSeed: seed,
        brightness: Brightness.dark,
      ),
      home: _teacher == null
          ? LoginScreen(
              lang: _lang,
              onLanguageChanged: _onLanguageChanged,
              onAuthenticated: (t) => setState(() => _teacher = t),
            )
          : MainShell(
              teacher: _teacher!,
              lang: _lang,
              themeId: _themeId,
              darkMode: _darkMode,
              onLanguageChanged: _onLanguageChanged,
              onThemeChanged: _onThemeChanged,
              onDarkModeChanged: _onDarkModeChanged,
              onLogout: () => setState(() => _teacher = null),
            ),
    );
  }
}

class MainShell extends StatefulWidget {
  final TeacherAccount teacher;
  final String lang;
  final String themeId;
  final bool darkMode;
  final ValueChanged<String> onLanguageChanged;
  final ValueChanged<String> onThemeChanged;
  final ValueChanged<bool> onDarkModeChanged;
  final VoidCallback onLogout;

  const MainShell({
    super.key,
    required this.teacher,
    required this.lang,
    required this.themeId,
    required this.darkMode,
    required this.onLanguageChanged,
    required this.onThemeChanged,
    required this.onDarkModeChanged,
    required this.onLogout,
  });

  @override
  State<MainShell> createState() => _MainShellState();
}

class _MainShellState extends State<MainShell> {
  int _tabIndex = 0;
  int _refreshTick = 0;
  String? _targetClassId;
  AcademicYear? _activeYear;
  List<AcademicYear> _years = [];
  List<Period> _periods = [];
  String _teacherName = '';
  String _schoolName = '';

  @override
  void initState() {
    super.initState();
    _reloadAcademicYears();
  }

  Future<void> _reloadAcademicYears() async {
    final yrs = await DatabaseHelper.instance.getAcademicYears();
    AcademicYear? active;
    for (final y in yrs) {
      if (y.isActive) {
        active = y;
        break;
      }
    }
    active ??= yrs.isNotEmpty ? yrs.first : null;
    final per = active != null
        ? await DatabaseHelper.instance.getPeriodsForYear(active.id)
        : <Period>[];
    final tName = await DatabaseHelper.instance.getSetting('teacher_name');
    final sName = await DatabaseHelper.instance.getSetting('school_name');
    if (mounted) {
      setState(() {
        _years = yrs;
        _activeYear = active;
        _periods = per;
        _teacherName = (tName != null && tName.isNotEmpty) ? tName : widget.teacher.fullName;
        _schoolName = (sName != null && sName.isNotEmpty) ? sName : 'Établissement Scolaire';
        _refreshTick++;
      });
    }
  }

  void _navigateTo(int tabIndex, {String? classId}) {
    setState(() {
      if (classId != null) _targetClassId = classId;
      _tabIndex = tabIndex;
    });
  }

  Future<void> _openYearManagerDialog() async {
    final s = AppStrings.of(widget.lang);
    final labelCtrl = TextEditingController(text: '2027-2028');
    int newPeriodCount = 3;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) => Padding(
          padding: EdgeInsets.only(
            left: 16,
            right: 16,
            top: 16,
            bottom: MediaQuery.of(ctx).viewInsets.bottom + 20,
          ),
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  s.academicYearsTitle,
                  style: Theme.of(ctx).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.bold),
                ),
                const SizedBox(height: 12),
                for (final yr in _years)
                  Card(
                    child: ListTile(
                      title: Text(yr.label, style: const TextStyle(fontWeight: FontWeight.bold)),
                      leading: Icon(
                        yr.isActive ? Icons.radio_button_checked : Icons.radio_button_off,
                        color: yr.isActive ? Theme.of(ctx).colorScheme.primary : null,
                      ),
                      onTap: () async {
                        await DatabaseHelper.instance.setActiveAcademicYear(yr.id);
                        await _reloadAcademicYears();
                        if (ctx.mounted) Navigator.pop(ctx);
                      },
                      trailing: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          IconButton(
                            icon: const Icon(Icons.edit_outlined),
                            onPressed: () async {
                              await _showEditYearDialog(ctx, yr);
                              setModalState(() {});
                            },
                          ),
                          IconButton(
                            icon: const Icon(Icons.delete_outline, color: Colors.red),
                            onPressed: () async {
                              if (_years.length <= 1) {
                                ScaffoldMessenger.of(context).showSnackBar(
                                  SnackBar(content: Text(s.cannotDeleteLastYear)),
                                );
                                return;
                              }
                              final confirmed = await showDialog<bool>(
                                context: ctx,
                                builder: (dCtx) => AlertDialog(
                                  title: Text(s.deleteBtn),
                                  content: Text(s.confirmDeleteYear),
                                  actions: [
                                    TextButton(
                                      onPressed: () => Navigator.pop(dCtx, false),
                                      child: Text(s.cancelBtn),
                                    ),
                                    FilledButton(
                                      style: FilledButton.styleFrom(backgroundColor: Colors.red),
                                      onPressed: () => Navigator.pop(dCtx, true),
                                      child: Text(s.confirmDeleteBtn),
                                    ),
                                  ],
                                ),
                              );
                              if (confirmed == true) {
                                await DatabaseHelper.instance.deleteAcademicYear(yr.id);
                                await _reloadAcademicYears();
                                setModalState(() {});
                              }
                            },
                          ),
                        ],
                      ),
                    ),
                  ),
                const Divider(height: 24),
                TextField(
                  controller: labelCtrl,
                  decoration: InputDecoration(
                    labelText: s.yearLabelInput,
                    border: const OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 10),
                DropdownButtonFormField<int>(
                  value: newPeriodCount,
                  decoration: InputDecoration(
                    labelText: s.periodCountLabel,
                    border: const OutlineInputBorder(),
                  ),
                  items: [1, 2, 3, 4, 5, 6]
                      .map((n) => DropdownMenuItem(value: n, child: Text('\$n \${s.trimestersWord}')))
                      .toList(),
                  onChanged: (v) => setModalState(() => newPeriodCount = v ?? 3),
                ),
                const SizedBox(height: 12),
                FilledButton.icon(
                  icon: const Icon(Icons.add),
                  label: Text(s.createYearBtn),
                  onPressed: () async {
                    if (labelCtrl.text.trim().isEmpty) return;
                    await DatabaseHelper.instance.createAcademicYear(
                      labelCtrl.text.trim(),
                      periodCount: newPeriodCount,
                    );
                    await _reloadAcademicYears();
                    if (ctx.mounted) Navigator.pop(ctx);
                  },
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Future<void> _showEditYearDialog(BuildContext context, AcademicYear yr) async {
    final s = AppStrings.of(widget.lang);
    final currentPeriods = await DatabaseHelper.instance.getPeriodsForYear(yr.id);
    if (!context.mounted) return;
    final labelCtrl = TextEditingController(text: yr.label);
    int periodCount = currentPeriods.isEmpty ? 3 : currentPeriods.length.clamp(1, 6);
    final nameCtrls = List.generate(
      6,
      (i) => TextEditingController(
        text: i < currentPeriods.length ? currentPeriods[i].name : 'Trimestre \${i + 1}',
      ),
    );

    await showDialog<void>(
      context: context,
      builder: (dCtx) => StatefulBuilder(
        builder: (dCtx, setStateDialog) => AlertDialog(
          title: Text(s.editYearTitle),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  controller: labelCtrl,
                  decoration: InputDecoration(labelText: s.yearLabelInput),
                ),
                const SizedBox(height: 10),
                DropdownButtonFormField<int>(
                  value: periodCount,
                  decoration: InputDecoration(labelText: s.periodCountLabel),
                  items: [1, 2, 3, 4, 5, 6]
                      .map((n) => DropdownMenuItem(value: n, child: Text('\$n \${s.trimestersWord}')))
                      .toList(),
                  onChanged: (v) => setStateDialog(() => periodCount = v ?? 3),
                ),
                const SizedBox(height: 10),
                for (int i = 0; i < periodCount; i++)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: TextField(controller: nameCtrls[i]),
                  ),
              ],
            ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(dCtx), child: Text(s.cancelBtn)),
            FilledButton(
              onPressed: () async {
                await DatabaseHelper.instance.updateAcademicYear(
                  yr.id,
                  labelCtrl.text.trim(),
                  periodCount,
                  nameCtrls.take(periodCount).map((c) => c.text.trim()).toList(),
                );
                await _reloadAcademicYears();
                if (dCtx.mounted) Navigator.pop(dCtx);
              },
              child: Text(s.saveBtn),
            ),
          ],
        ),
      ),
    );
  }

  void _openMoreSheet() {
    final s = AppStrings.of(widget.lang);
    showModalBottomSheet<void>(
      context: context,
      builder: (ctx) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ListTile(
              title: Text(_teacherName, style: const TextStyle(fontWeight: FontWeight.bold)),
              subtitle: Text(_schoolName),
              trailing: IconButton(
                icon: Icon(widget.darkMode ? Icons.light_mode : Icons.dark_mode),
                onPressed: () {
                  Navigator.pop(ctx);
                  widget.onDarkModeChanged(!widget.darkMode);
                },
              ),
            ),
            const Divider(height: 1),
            ListTile(
              leading: const Icon(Icons.bar_chart_outlined),
              title: Text(s.navStats),
              onTap: () {
                Navigator.pop(ctx);
                _navigateTo(4);
              },
            ),
            ListTile(
              leading: const Icon(Icons.folder_copy_outlined),
              title: Text(s.navDocuments),
              onTap: () {
                Navigator.pop(ctx);
                _navigateTo(5);
              },
            ),
            ListTile(
              leading: const Icon(Icons.layers_outlined),
              title: Text(s.navBulk),
              onTap: () {
                Navigator.pop(ctx);
                _navigateTo(6);
              },
            ),
            ListTile(
              leading: const Icon(Icons.storage_outlined),
              title: Text(s.navSettings),
              onTap: () {
                Navigator.pop(ctx);
                _navigateTo(7);
              },
            ),
            ListTile(
              leading: const Icon(Icons.logout, color: Colors.red),
              title: Text(s.logoutBtn, style: const TextStyle(color: Colors.red)),
              onTap: () {
                Navigator.pop(ctx);
                widget.onLogout();
              },
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(widget.lang);
    final pages = [
      DashboardScreen(
        key: ValueKey('dash_\$_refreshTick'),
        lang: widget.lang,
        teacherName: _teacherName,
        activeYear: _activeYear,
        periods: _periods,
        onNavigate: (tab, {classId}) => _navigateTo(tab, classId: classId),
      ),
      GradesScreen(
        key: ValueKey('grades_\$_refreshTick'),
        lang: widget.lang,
        teacherName: _teacherName,
        schoolName: _schoolName,
        activeYear: _activeYear,
        periods: _periods,
        initialClassId: _targetClassId,
        onDataChanged: _reloadAcademicYears,
      ),
      AttendanceScreen(
        key: ValueKey('att_\$_refreshTick'),
        lang: widget.lang,
        teacher: widget.teacher,
        teacherName: _teacherName,
        activeYear: _activeYear,
        periods: _periods,
        initialClassId: _targetClassId,
        onDataChanged: _reloadAcademicYears,
      ),
      ScheduleScreen(
        key: ValueKey('sch_\$_refreshTick'),
        lang: widget.lang,
        activeYear: _activeYear,
        onDataChanged: _reloadAcademicYears,
      ),
      StatisticsScreen(
        key: ValueKey('stat_\$_refreshTick'),
        lang: widget.lang,
        activeYear: _activeYear,
        periods: _periods,
      ),
      DocumentsArchiveScreen(
        key: ValueKey('docs_\$_refreshTick'),
        lang: widget.lang,
        activeYear: _activeYear,
        years: _years,
        schoolName: _schoolName,
        onDataChanged: _reloadAcademicYears,
      ),
      BulkScreen(
        key: ValueKey('bulk_\$_refreshTick'),
        lang: widget.lang,
        activeYear: _activeYear,
        periods: _periods,
        onDataChanged: _reloadAcademicYears,
      ),
      SettingsSyncScreen(
        key: ValueKey('sync_\$_refreshTick'),
        lang: widget.lang,
        themeId: widget.themeId,
        darkMode: widget.darkMode,
        teacher: widget.teacher,
        teacherName: _teacherName,
        schoolName: _schoolName,
        activeYearLabel: _activeYear?.label ?? '2026-2027',
        onLanguageChanged: widget.onLanguageChanged,
        onThemeChanged: widget.onThemeChanged,
        onDarkModeChanged: widget.onDarkModeChanged,
        onDataChanged: _reloadAcademicYears,
        onLogout: widget.onLogout,
      ),
    ];

    final navIndex = _tabIndex < 4 ? _tabIndex : 4;

    return Scaffold(
      appBar: AppBar(
        title: const Text('CarnetPro', style: TextStyle(fontWeight: FontWeight.bold)),
        actions: [
          TextButton.icon(
            onPressed: _openYearManagerDialog,
            icon: const Icon(Icons.calendar_month_outlined, size: 18),
            label: Text(_activeYear?.label ?? '2026-2027'),
          ),
          IconButton(
            onPressed: () => widget.onDarkModeChanged(!widget.darkMode),
            icon: Icon(widget.darkMode ? Icons.light_mode : Icons.dark_mode),
          ),
        ],
      ),
      body: SafeArea(child: pages[_tabIndex]),
      bottomNavigationBar: NavigationBar(
        selectedIndex: navIndex,
        onDestinationSelected: (i) {
          if (i == 4) {
            _openMoreSheet();
          } else {
            _navigateTo(i);
          }
        },
        destinations: [
          NavigationDestination(icon: const Icon(Icons.dashboard_outlined), label: s.navDashboard),
          NavigationDestination(icon: const Icon(Icons.book_outlined), label: s.navGrades),
          NavigationDestination(icon: const Icon(Icons.fact_check_outlined), label: s.navAttendance),
          NavigationDestination(icon: const Icon(Icons.calendar_today_outlined), label: s.navSchedule),
          NavigationDestination(icon: const Icon(Icons.more_horiz), label: s.navMore),
        ],
      ),
    );
  }
}
`;
}

function generateModelsDart(): string {
  return `class TeacherAccount {
  final String id;
  final String email;
  final String fullName;
  final String passwordHash;
  final String createdAt;

  TeacherAccount({
    required this.id,
    required this.email,
    required this.fullName,
    required this.passwordHash,
    required this.createdAt,
  });

  factory TeacherAccount.fromMap(Map<String, dynamic> m) => TeacherAccount(
        id: m['id'] as String,
        email: m['email'] as String,
        fullName: m['full_name'] as String,
        passwordHash: m['password_hash'] as String,
        createdAt: m['created_at'] as String,
      );
}

class SchoolHistoryEntry {
  final String id;
  final String schoolName;
  final String periodLabel;
  final String academicYear;
  final String startDate;
  final String endDate;
  final bool isCurrent;
  final String createdAt;

  SchoolHistoryEntry({
    required this.id,
    required this.schoolName,
    required this.periodLabel,
    required this.academicYear,
    required this.startDate,
    required this.endDate,
    required this.isCurrent,
    required this.createdAt,
  });

  factory SchoolHistoryEntry.fromMap(Map<String, dynamic> m) => SchoolHistoryEntry(
        id: m['id'] as String,
        schoolName: m['school_name'] as String,
        periodLabel: m['period_label'] as String,
        academicYear: (m['academic_year'] ?? '') as String,
        startDate: (m['start_date'] ?? '') as String,
        endDate: (m['end_date'] ?? '') as String,
        isCurrent: (m['is_current'] as int) == 1,
        createdAt: m['created_at'] as String,
      );
}

class AcademicYear {
  final String id;
  final String label;
  final bool isActive;
  final String createdAt;

  AcademicYear({
    required this.id,
    required this.label,
    required this.isActive,
    required this.createdAt,
  });

  factory AcademicYear.fromMap(Map<String, dynamic> m) => AcademicYear(
        id: m['id'] as String,
        label: m['label'] as String,
        isActive: (m['is_active'] as int) == 1,
        createdAt: m['created_at'] as String,
      );
}

class Period {
  final String id;
  final String yearId;
  final String name;
  final int orderIndex;

  Period({
    required this.id,
    required this.yearId,
    required this.name,
    required this.orderIndex,
  });

  factory Period.fromMap(Map<String, dynamic> m) => Period(
        id: m['id'] as String,
        yearId: m['year_id'] as String,
        name: m['name'] as String,
        orderIndex: m['order_index'] as int,
      );
}

class EvalConfig {
  final String id;
  final String classId;
  final String periodId;
  final bool includeEval1;
  final bool includeEval2;
  final bool includeEval3;
  final String eval1Label;
  final String eval2Label;
  final String eval3Label;
  final String eval4Label;

  EvalConfig({
    required this.id,
    required this.classId,
    required this.periodId,
    this.includeEval1 = true,
    this.includeEval2 = true,
    this.includeEval3 = true,
    this.eval1Label = 'Éval 1',
    this.eval2Label = 'Éval 2',
    this.eval3Label = 'Éval 3',
    this.eval4Label = 'Éval 4 (×2)',
  });

  factory EvalConfig.fromMap(Map<String, dynamic> m) => EvalConfig(
        id: m['id'] as String,
        classId: m['class_id'] as String,
        periodId: m['period_id'] as String,
        includeEval1: (m['include_eval1'] ?? 1) == 1,
        includeEval2: (m['include_eval2'] ?? 1) == 1,
        includeEval3: (m['include_eval3'] ?? 1) == 1,
        eval1Label: (m['eval1_label'] ?? 'Éval 1') as String,
        eval2Label: (m['eval2_label'] ?? 'Éval 2') as String,
        eval3Label: (m['eval3_label'] ?? 'Éval 3') as String,
        eval4Label: (m['eval4_label'] ?? 'Éval 4 (×2)') as String,
      );
}

class SchoolClass {
  final String id;
  final String yearId;
  final String name;
  final String subject;
  final String room;
  final String color;

  SchoolClass({
    required this.id,
    required this.yearId,
    required this.name,
    required this.subject,
    required this.room,
    required this.color,
  });

  factory SchoolClass.fromMap(Map<String, dynamic> m) => SchoolClass(
        id: m['id'] as String,
        yearId: m['year_id'] as String,
        name: m['name'] as String,
        subject: m['subject'] as String,
        room: (m['room'] ?? '') as String,
        color: (m['color'] ?? '#2563EB') as String,
      );
}

class Student {
  final String id;
  final String classId;
  final String matricule;
  final String firstName;
  final String lastName;
  final String parentContact;
  final String birthDate;
  final String notes;
  final bool isRepeater;

  Student({
    required this.id,
    required this.classId,
    required this.matricule,
    required this.firstName,
    required this.lastName,
    this.parentContact = '',
    this.birthDate = '',
    this.notes = '',
    this.isRepeater = false,
  });

  factory Student.fromMap(Map<String, dynamic> m) => Student(
        id: m['id'] as String,
        classId: m['class_id'] as String,
        matricule: m['matricule'] as String,
        firstName: m['first_name'] as String,
        lastName: m['last_name'] as String,
        parentContact: (m['parent_contact'] ?? '') as String,
        birthDate: (m['birth_date'] ?? '') as String,
        notes: (m['notes'] ?? '') as String,
        isRepeater: (m['is_repeater'] ?? 0) == 1,
      );
}

class GradeRecord {
  final String id;
  final String studentId;
  final String classId;
  final String periodId;
  final double? eval1;
  final double? eval2;
  final double? eval3;
  final double? eval4;
  final double bonusPoints;
  final String appreciation;

  GradeRecord({
    required this.id,
    required this.studentId,
    required this.classId,
    required this.periodId,
    this.eval1,
    this.eval2,
    this.eval3,
    this.eval4,
    this.bonusPoints = 0,
    this.appreciation = '',
  });

  factory GradeRecord.fromMap(Map<String, dynamic> m) => GradeRecord(
        id: m['id'] as String,
        studentId: m['student_id'] as String,
        classId: m['class_id'] as String,
        periodId: m['period_id'] as String,
        eval1: m['eval1'] != null ? (m['eval1'] as num).toDouble() : null,
        eval2: m['eval2'] != null ? (m['eval2'] as num).toDouble() : null,
        eval3: m['eval3'] != null ? (m['eval3'] as num).toDouble() : null,
        eval4: m['eval4'] != null ? (m['eval4'] as num).toDouble() : null,
        bonusPoints: ((m['bonus_points'] ?? 0) as num).toDouble(),
        appreciation: (m['appreciation'] ?? '') as String,
      );
}

class AttendanceRecord {
  final String id;
  final String studentId;
  final String classId;
  final String periodId;
  final String date;
  final String status;
  final bool justified;
  final String reason;

  AttendanceRecord({
    required this.id,
    required this.studentId,
    required this.classId,
    required this.periodId,
    required this.date,
    required this.status,
    required this.justified,
    this.reason = '',
  });

  factory AttendanceRecord.fromMap(Map<String, dynamic> m) => AttendanceRecord(
        id: m['id'] as String,
        studentId: m['student_id'] as String,
        classId: m['class_id'] as String,
        periodId: m['period_id'] as String,
        date: m['date'] as String,
        status: m['status'] as String,
        justified: (m['justified'] ?? 0) == 1,
        reason: (m['reason'] ?? '') as String,
      );
}

class TeacherAbsence {
  final String id;
  final String teacherId;
  final String yearId;
  final String date;
  final String endDate;
  final double hoursMissed;
  final String classId;
  final String reason;
  final bool justified;
  final String replacementNote;

  TeacherAbsence({
    required this.id,
    required this.teacherId,
    required this.yearId,
    required this.date,
    this.endDate = '',
    this.hoursMissed = 2,
    this.classId = '',
    required this.reason,
    this.justified = false,
    this.replacementNote = '',
  });

  factory TeacherAbsence.fromMap(Map<String, dynamic> m) => TeacherAbsence(
        id: m['id'] as String,
        teacherId: m['teacher_id'] as String,
        yearId: m['year_id'] as String,
        date: m['date'] as String,
        endDate: (m['end_date'] ?? '') as String,
        hoursMissed: ((m['hours_missed'] ?? 2) as num).toDouble(),
        classId: (m['class_id'] ?? '') as String,
        reason: (m['reason'] ?? '') as String,
        justified: (m['justified'] ?? 0) == 1,
        replacementNote: (m['replacement_note'] ?? '') as String,
      );
}

class AdminDocument {
  final String id;
  final String yearId;
  final String schoolName;
  final String title;
  final String category;
  final String docDate;
  final String referenceCode;
  final String description;
  final String fileName;
  final String mimeType;
  final String fileDataBase64;

  AdminDocument({
    required this.id,
    required this.yearId,
    this.schoolName = '',
    required this.title,
    this.category = 'circular',
    required this.docDate,
    this.referenceCode = '',
    this.description = '',
    this.fileName = '',
    this.mimeType = '',
    this.fileDataBase64 = '',
  });

  factory AdminDocument.fromMap(Map<String, dynamic> m) => AdminDocument(
        id: m['id'] as String,
        yearId: m['year_id'] as String,
        schoolName: (m['school_name'] ?? '') as String,
        title: m['title'] as String,
        category: (m['category'] ?? 'other') as String,
        docDate: m['doc_date'] as String,
        referenceCode: (m['reference_code'] ?? '') as String,
        description: (m['description'] ?? '') as String,
        fileName: (m['file_name'] ?? '') as String,
        mimeType: (m['mime_type'] ?? '') as String,
        fileDataBase64: (m['file_data_base64'] ?? '') as String,
      );
}

class ScheduleSlot {
  final String id;
  final String yearId;
  final String classId;
  final int dayOfWeek;
  final String startTime;
  final String endTime;
  final String room;
  final int reminderMinutes;
  final bool reminderEnabled;
  final String notes;

  ScheduleSlot({
    required this.id,
    required this.yearId,
    required this.classId,
    required this.dayOfWeek,
    required this.startTime,
    required this.endTime,
    this.room = '',
    this.reminderMinutes = 15,
    this.reminderEnabled = true,
    this.notes = '',
  });

  factory ScheduleSlot.fromMap(Map<String, dynamic> m) => ScheduleSlot(
        id: m['id'] as String,
        yearId: m['year_id'] as String,
        classId: m['class_id'] as String,
        dayOfWeek: m['day_of_week'] as int,
        startTime: m['start_time'] as String,
        endTime: m['end_time'] as String,
        room: (m['room'] ?? '') as String,
        reminderMinutes: (m['reminder_minutes'] ?? 15) as int,
        reminderEnabled: (m['reminder_enabled'] ?? 1) == 1,
        notes: (m['notes'] ?? '') as String,
      );
}

enum StatReportField {
  matricule,
  className,
  isRepeater,
  eval1,
  eval2,
  eval3,
  eval4,
  bonus,
  average,
  rank,
  appreciation,
  absences,
  lates,
}
`;
}

function generateGradeCalculatorDart(): string {
  return `class GradeCalculationResult {
  final double? average;
  final double? effectiveEval3;
  final double weightedSum;
  final int totalCoeff;

  GradeCalculationResult({
    required this.average,
    required this.effectiveEval3,
    required this.weightedSum,
    required this.totalCoeff,
  });
}

class GradeCalculator {
  /// 4 évaluations (vides initialement) + compteur +/- compté avec Évaluation 3.
  /// Moyenne = (Somme des évaluations cochées parmi les 3 premières + 2 * Éval 4) / coeff total.
  static GradeCalculationResult compute({
    double? eval1,
    double? eval2,
    double? eval3,
    double? eval4,
    double bonusPoints = 0,
    bool includeEval1 = true,
    bool includeEval2 = true,
    bool includeEval3 = true,
  }) {
    final double? effectiveEval3 = eval3 != null
        ? (eval3 + bonusPoints).clamp(0.0, 20.0).toDouble()
        : null;

    double sum = 0;
    int coeff = 0;

    if (includeEval1 && eval1 != null) {
      sum += eval1;
      coeff += 1;
    }
    if (includeEval2 && eval2 != null) {
      sum += eval2;
      coeff += 1;
    }
    if (includeEval3 && effectiveEval3 != null) {
      sum += effectiveEval3;
      coeff += 1;
    }
    if (eval4 != null) {
      sum += 2 * eval4;
      coeff += 2;
    }

    return GradeCalculationResult(
      average: coeff > 0 ? double.parse((sum / coeff).toStringAsFixed(2)) : null,
      effectiveEval3: effectiveEval3,
      weightedSum: sum,
      totalCoeff: coeff,
    );
  }
}
`;
}

function generateDatabaseHelperDart(): string {
  return `import 'dart:convert';
import 'dart:io';
import 'package:crypto/crypto.dart';
import 'package:flutter/services.dart' show rootBundle;
import 'package:path/path.dart';
import 'package:sqflite/sqflite.dart';
import '../models/models.dart';

class DatabaseHelper {
  static final DatabaseHelper instance = DatabaseHelper._init();
  static Database? _database;
  DatabaseHelper._init();

  Future<Database> get database async {
    if (_database != null) return _database!;
    final dbPath = await getDatabasesPath();
    final path = join(dbPath, 'carnetpro.db');
    _database = await openDatabase(
      path,
      version: 3,
      onCreate: _createDB,
      onUpgrade: _upgradeDB,
    );
    return _database!;
  }

  String _hashPassword(String password, String salt) {
    final digest = sha256.convert(utf8.encode('\$salt:\$password'));
    return '\$salt:\$digest';
  }

  String _genId(String prefix) =>
      '\${prefix}_\${DateTime.now().microsecondsSinceEpoch}';

  Future<void> _upgradeDB(Database db, int oldVersion, int newVersion) async {
    if (oldVersion < 3) {
      final stuCols = await db.rawQuery('PRAGMA table_info(students)');
      final hasRepeater = stuCols.any((c) => c['name'] == 'is_repeater');
      if (!hasRepeater) {
        await db.execute('ALTER TABLE students ADD COLUMN is_repeater INTEGER NOT NULL DEFAULT 0');
      }
      await db.execute('''
        CREATE TABLE IF NOT EXISTS teacher_absences (
          id TEXT PRIMARY KEY,
          teacher_id TEXT NOT NULL,
          year_id TEXT NOT NULL,
          date TEXT NOT NULL,
          end_date TEXT DEFAULT '',
          hours_missed REAL NOT NULL DEFAULT 2,
          class_id TEXT DEFAULT '',
          reason TEXT DEFAULT '',
          justified INTEGER NOT NULL DEFAULT 0,
          replacement_note TEXT DEFAULT '',
          created_at TEXT NOT NULL
        );
      ''');
      await db.execute('''
        CREATE TABLE IF NOT EXISTS admin_documents (
          id TEXT PRIMARY KEY,
          year_id TEXT NOT NULL,
          school_name TEXT DEFAULT '',
          title TEXT NOT NULL,
          category TEXT NOT NULL DEFAULT 'circular',
          doc_date TEXT NOT NULL,
          reference_code TEXT DEFAULT '',
          description TEXT DEFAULT '',
          file_name TEXT DEFAULT '',
          mime_type TEXT DEFAULT '',
          file_data_base64 TEXT DEFAULT '',
          created_at TEXT NOT NULL
        );
      ''');
    }
  }

  Future _createDB(Database db, int version) async {
    await db.execute('''
      CREATE TABLE academic_years (
        id TEXT PRIMARY KEY,
        label TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
    ''');
    await db.execute('''
      CREATE TABLE classes (
        id TEXT PRIMARY KEY,
        year_id TEXT NOT NULL,
        name TEXT NOT NULL,
        subject TEXT NOT NULL,
        room TEXT DEFAULT '',
        color TEXT DEFAULT '#2563EB',
        created_at TEXT NOT NULL
      );
    ''');
    await db.execute('''
      CREATE TABLE periods (
        id TEXT PRIMARY KEY,
        year_id TEXT NOT NULL,
        name TEXT NOT NULL,
        order_index INTEGER NOT NULL
      );
    ''');
    await db.execute('''
      CREATE TABLE eval_configs (
        id TEXT PRIMARY KEY,
        class_id TEXT NOT NULL,
        period_id TEXT NOT NULL,
        include_eval1 INTEGER NOT NULL DEFAULT 1,
        include_eval2 INTEGER NOT NULL DEFAULT 1,
        include_eval3 INTEGER NOT NULL DEFAULT 1,
        eval1_label TEXT DEFAULT 'Éval 1',
        eval2_label TEXT DEFAULT 'Éval 2',
        eval3_label TEXT DEFAULT 'Éval 3',
        eval4_label TEXT DEFAULT 'Éval 4 (×2)'
      );
    ''');
    await db.execute('''
      CREATE TABLE students (
        id TEXT PRIMARY KEY,
        class_id TEXT NOT NULL,
        matricule TEXT NOT NULL,
        first_name TEXT NOT NULL,
        last_name TEXT NOT NULL,
        parent_contact TEXT DEFAULT '',
        birth_date TEXT DEFAULT '',
        notes TEXT DEFAULT '',
        is_repeater INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
    ''');
    await db.execute('''
      CREATE TABLE grades (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL,
        class_id TEXT NOT NULL,
        period_id TEXT NOT NULL,
        eval1 REAL,
        eval2 REAL,
        eval3 REAL,
        eval4 REAL,
        bonus_points REAL NOT NULL DEFAULT 0,
        appreciation TEXT DEFAULT '',
        updated_at TEXT NOT NULL
      );
    ''');
    await db.execute('''
      CREATE TABLE attendance (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL,
        class_id TEXT NOT NULL,
        period_id TEXT NOT NULL,
        date TEXT NOT NULL,
        status TEXT NOT NULL,
        justified INTEGER NOT NULL DEFAULT 0,
        reason TEXT DEFAULT '',
        created_at TEXT NOT NULL
      );
    ''');
    await db.execute('''
      CREATE TABLE teacher_absences (
        id TEXT PRIMARY KEY,
        teacher_id TEXT NOT NULL,
        year_id TEXT NOT NULL,
        date TEXT NOT NULL,
        end_date TEXT DEFAULT '',
        hours_missed REAL NOT NULL DEFAULT 2,
        class_id TEXT DEFAULT '',
        reason TEXT DEFAULT '',
        justified INTEGER NOT NULL DEFAULT 0,
        replacement_note TEXT DEFAULT '',
        created_at TEXT NOT NULL
      );
    ''');
    await db.execute('''
      CREATE TABLE admin_documents (
        id TEXT PRIMARY KEY,
        year_id TEXT NOT NULL,
        school_name TEXT DEFAULT '',
        title TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'circular',
        doc_date TEXT NOT NULL,
        reference_code TEXT DEFAULT '',
        description TEXT DEFAULT '',
        file_name TEXT DEFAULT '',
        mime_type TEXT DEFAULT '',
        file_data_base64 TEXT DEFAULT '',
        created_at TEXT NOT NULL
      );
    ''');
    await db.execute('''
      CREATE TABLE schedules (
        id TEXT PRIMARY KEY,
        year_id TEXT NOT NULL,
        class_id TEXT NOT NULL,
        day_of_week INTEGER NOT NULL,
        start_time TEXT NOT NULL,
        end_time TEXT NOT NULL,
        room TEXT DEFAULT '',
        reminder_minutes INTEGER NOT NULL DEFAULT 15,
        reminder_enabled INTEGER NOT NULL DEFAULT 1,
        notes TEXT DEFAULT ''
      );
    ''');
    await db.execute('''
      CREATE TABLE app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    ''');
    await db.execute('''
      CREATE TABLE teachers (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        full_name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
    ''');
    await db.execute('''
      CREATE TABLE school_history (
        id TEXT PRIMARY KEY,
        school_name TEXT NOT NULL,
        period_label TEXT NOT NULL,
        academic_year TEXT DEFAULT '',
        start_date TEXT DEFAULT '',
        end_date TEXT DEFAULT '',
        is_current INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
    ''');

    final seeded = await _trySeedFromAsset(db);
    if (!seeded) {
      await _seedDemoInto(db);
    }
  }

  Future<bool> _trySeedFromAsset(Database db) async {
    try {
      final raw = await rootBundle.loadString('assets/carnetpro_seed.json');
      final map = jsonDecode(raw) as Map<String, dynamic>;
      final years = map['academicYears'] as List?;
      if (years == null || years.isEmpty) return false;
      await _restoreSnapshotOnDb(db, map);
      return true;
    } catch (_) {
      return false;
    }
  }

  Future<void> _seedDemoInto(Database db) async {
    final now = DateTime.now().toIso8601String();
    await db.insert('teachers', {
      'id': 'tch_demo_1',
      'email': 'prof@carnetpro.local',
      'full_name': 'Prof. Karim Mansour',
      'password_hash': _hashPassword('123456', 'carnetpro26'),
      'created_at': now,
    });
    await db.insert('school_history', {
      'id': 'sch_hist_1',
      'school_name': 'Lycée Jean Moulin',
      'period_label': 'Année complète',
      'academic_year': '2026-2027',
      'start_date': '2026-09-01',
      'end_date': '2027-06-30',
      'is_current': 1,
      'created_at': now,
    });
    await db.insert('app_settings', {'key': 'school_name', 'value': 'Lycée Jean Moulin'});
    await db.insert('app_settings', {'key': 'teacher_name', 'value': 'Prof. Karim Mansour'});
    await db.insert('academic_years', {
      'id': 'yr_2026_2027',
      'label': '2026-2027',
      'is_active': 1,
      'created_at': now,
    });
    for (int i = 1; i <= 3; i++) {
      await db.insert('periods', {
        'id': 'per_26_\$i',
        'year_id': 'yr_2026_2027',
        'name': 'Trimestre \$i',
        'order_index': i,
      });
    }
    await db.insert('classes', {
      'id': 'cls_ts1',
      'year_id': 'yr_2026_2027',
      'name': 'Terminale S1',
      'subject': 'Mathématiques',
      'room': 'B204',
      'color': '#2563EB',
      'created_at': now,
    });
    await db.insert('classes', {
      'id': 'cls_1s2',
      'year_id': 'yr_2026_2027',
      'name': '1ère S2',
      'subject': 'Physique-Chimie',
      'room': 'Labo 3',
      'color': '#059669',
      'created_at': now,
    });
    await db.insert('students', {
      'id': 'stu_1',
      'class_id': 'cls_ts1',
      'matricule': '2026-001',
      'first_name': 'Youssef',
      'last_name': 'Alami',
      'parent_contact': '0612345678',
      'is_repeater': 0,
      'created_at': now,
    });
    await db.insert('students', {
      'id': 'stu_2',
      'class_id': 'cls_ts1',
      'matricule': '2026-002',
      'first_name': 'Salma',
      'last_name': 'Benali',
      'parent_contact': '0698765432',
      'is_repeater': 1,
      'created_at': now,
    });
    await db.insert('students', {
      'id': 'stu_3',
      'class_id': 'cls_1s2',
      'matricule': '2026-003',
      'first_name': 'Omar',
      'last_name': 'El Idrissi',
      'parent_contact': '0655443322',
      'is_repeater': 0,
      'created_at': now,
    });
    await db.insert('grades', {
      'id': 'gr_1',
      'student_id': 'stu_1',
      'class_id': 'cls_ts1',
      'period_id': 'per_26_1',
      'eval1': 15.5,
      'eval2': 14.0,
      'eval3': 16.0,
      'eval4': 15.0,
      'bonus_points': 1.0,
      'appreciation': 'Très bon travail',
      'updated_at': now,
    });
    await db.insert('schedules', {
      'id': 'schd_1',
      'year_id': 'yr_2026_2027',
      'class_id': 'cls_ts1',
      'day_of_week': 1,
      'start_time': '08:00',
      'end_time': '10:00',
      'room': 'B204',
      'reminder_minutes': 15,
      'reminder_enabled': 1,
      'notes': 'Analyse',
    });
  }

  Future<void> _restoreSnapshotOnDb(Database db, Map<String, dynamic> snap) async {
    await db.transaction((txn) async {
      for (final tbl in [
        'academic_years',
        'classes',
        'periods',
        'eval_configs',
        'students',
        'grades',
        'attendance',
        'teacher_absences',
        'admin_documents',
        'schedules',
        'teachers',
        'school_history',
        'app_settings',
      ]) {
        await txn.delete(tbl);
      }
      for (final y in (snap['academicYears'] as List? ?? [])) {
        await txn.insert('academic_years', {
          'id': y['id'],
          'label': y['label'],
          'is_active': (y['isActive'] == true || y['isActive'] == 1) ? 1 : 0,
          'created_at': y['createdAt'] ?? DateTime.now().toIso8601String(),
        });
      }
      for (final c in (snap['classes'] as List? ?? [])) {
        await txn.insert('classes', {
          'id': c['id'],
          'year_id': c['yearId'],
          'name': c['name'],
          'subject': c['subject'],
          'room': c['room'] ?? '',
          'color': c['color'] ?? '#2563EB',
          'created_at': c['createdAt'] ?? DateTime.now().toIso8601String(),
        });
      }
      for (final p in (snap['periods'] as List? ?? [])) {
        await txn.insert('periods', {
          'id': p['id'],
          'year_id': p['yearId'],
          'name': p['name'],
          'order_index': p['orderIndex'] ?? 1,
        });
      }
      for (final ec in (snap['evalConfigs'] as List? ?? [])) {
        await txn.insert('eval_configs', {
          'id': ec['id'],
          'class_id': ec['classId'],
          'period_id': ec['periodId'],
          'include_eval1': ec['includeEval1'] == true ? 1 : 0,
          'include_eval2': ec['includeEval2'] == true ? 1 : 0,
          'include_eval3': ec['includeEval3'] == true ? 1 : 0,
          'eval1_label': ec['eval1Label'] ?? 'Éval 1',
          'eval2_label': ec['eval2Label'] ?? 'Éval 2',
          'eval3_label': ec['eval3Label'] ?? 'Éval 3',
          'eval4_label': ec['eval4Label'] ?? 'Éval 4 (×2)',
        });
      }
      for (final s in (snap['students'] as List? ?? [])) {
        await txn.insert('students', {
          'id': s['id'],
          'class_id': s['classId'],
          'matricule': s['matricule'] ?? '',
          'first_name': s['firstName'] ?? '',
          'last_name': s['lastName'] ?? '',
          'parent_contact': s['parentContact'] ?? '',
          'birth_date': s['birthDate'] ?? '',
          'notes': s['notes'] ?? '',
          'is_repeater': s['isRepeater'] == true ? 1 : 0,
          'created_at': s['createdAt'] ?? DateTime.now().toIso8601String(),
        });
      }
      for (final g in (snap['grades'] as List? ?? [])) {
        await txn.insert('grades', {
          'id': g['id'],
          'student_id': g['studentId'],
          'class_id': g['classId'],
          'period_id': g['periodId'],
          'eval1': g['eval1'],
          'eval2': g['eval2'],
          'eval3': g['eval3'],
          'eval4': g['eval4'],
          'bonus_points': g['bonusPoints'] ?? 0,
          'appreciation': g['appreciation'] ?? '',
          'updated_at': g['updatedAt'] ?? DateTime.now().toIso8601String(),
        });
      }
      for (final a in (snap['attendance'] as List? ?? [])) {
        await txn.insert('attendance', {
          'id': a['id'],
          'student_id': a['studentId'],
          'class_id': a['classId'],
          'period_id': a['periodId'],
          'date': a['date'],
          'status': a['status'],
          'justified': a['justified'] == true ? 1 : 0,
          'reason': a['reason'] ?? '',
          'created_at': a['createdAt'] ?? DateTime.now().toIso8601String(),
        });
      }
      for (final ta in (snap['teacherAbsences'] as List? ?? [])) {
        await txn.insert('teacher_absences', {
          'id': ta['id'],
          'teacher_id': ta['teacherId'],
          'year_id': ta['yearId'],
          'date': ta['date'],
          'end_date': ta['endDate'] ?? '',
          'hours_missed': ta['hoursMissed'] ?? 2,
          'class_id': ta['classId'] ?? '',
          'reason': ta['reason'] ?? '',
          'justified': ta['justified'] == true ? 1 : 0,
          'replacement_note': ta['replacementNote'] ?? '',
          'created_at': ta['createdAt'] ?? DateTime.now().toIso8601String(),
        });
      }
      for (final d in (snap['adminDocuments'] as List? ?? [])) {
        await txn.insert('admin_documents', {
          'id': d['id'],
          'year_id': d['yearId'],
          'school_name': d['schoolName'] ?? '',
          'title': d['title'],
          'category': d['category'] ?? 'other',
          'doc_date': d['docDate'],
          'reference_code': d['referenceCode'] ?? '',
          'description': d['description'] ?? '',
          'file_name': d['fileName'] ?? '',
          'mime_type': d['mimeType'] ?? '',
          'file_data_base64': d['fileDataBase64'] ?? '',
          'created_at': d['createdAt'] ?? DateTime.now().toIso8601String(),
        });
      }
      for (final sc in (snap['schedules'] as List? ?? [])) {
        await txn.insert('schedules', {
          'id': sc['id'],
          'year_id': sc['yearId'],
          'class_id': sc['classId'],
          'day_of_week': sc['dayOfWeek'],
          'start_time': sc['startTime'],
          'end_time': sc['endTime'],
          'room': sc['room'] ?? '',
          'reminder_minutes': sc['reminderMinutes'] ?? 15,
          'reminder_enabled': sc['reminderEnabled'] == true ? 1 : 0,
          'notes': sc['notes'] ?? '',
        });
      }
      for (final t in (snap['teachers'] as List? ?? [])) {
        await txn.insert('teachers', {
          'id': t['id'],
          'email': t['email'],
          'full_name': t['fullName'],
          'password_hash': t['passwordHash'] ?? _hashPassword('123456', 'carnetpro26'),
          'created_at': t['createdAt'] ?? DateTime.now().toIso8601String(),
        });
      }
      for (final sh in (snap['schoolHistory'] as List? ?? [])) {
        await txn.insert('school_history', {
          'id': sh['id'],
          'school_name': sh['schoolName'],
          'period_label': sh['periodLabel'] ?? '',
          'academic_year': sh['academicYear'] ?? '',
          'start_date': sh['startDate'] ?? '',
          'end_date': sh['endDate'] ?? '',
          'is_current': sh['isCurrent'] == true ? 1 : 0,
          'created_at': sh['createdAt'] ?? DateTime.now().toIso8601String(),
        });
      }
      final settings = snap['settings'] as Map<String, dynamic>? ?? {};
      for (final e in settings.entries) {
        await txn.insert('app_settings', {'key': e.key, 'value': e.value.toString()});
      }
    });
  }

  Future<void> resetToDemoData() async {
    final db = await database;
    await db.transaction((txn) async {
      for (final tbl in [
        'academic_years',
        'classes',
        'periods',
        'eval_configs',
        'students',
        'grades',
        'attendance',
        'teacher_absences',
        'admin_documents',
        'schedules',
        'teachers',
        'school_history',
        'app_settings',
      ]) {
        await txn.delete(tbl);
      }
    });
    await _seedDemoInto(db);
  }

  Future<void> clearAllData() async {
    final db = await database;
    await db.transaction((txn) async {
      for (final tbl in [
        'classes',
        'eval_configs',
        'students',
        'grades',
        'attendance',
        'teacher_absences',
        'admin_documents',
        'schedules',
      ]) {
        await txn.delete(tbl);
      }
    });
  }

  // ---- Auth ----
  Future<TeacherAccount?> authenticateTeacher(String email, String password) async {
    final db = await database;
    final res = await db.query(
      'teachers',
      where: 'lower(email) = ?',
      whereArgs: [email.trim().toLowerCase()],
      limit: 1,
    );
    if (res.isEmpty) return null;
    final t = TeacherAccount.fromMap(res.first);
    final parts = t.passwordHash.split(':');
    if (parts.length != 2) return null;
    if (_hashPassword(password, parts[0]) == t.passwordHash) return t;
    return null;
  }

  Future<TeacherAccount> registerTeacher(
    String email,
    String fullName,
    String password, {
    String schoolName = '',
  }) async {
    final db = await database;
    final now = DateTime.now().toIso8601String();
    final id = _genId('tch');
    final hash = _hashPassword(password, 'carnetpro26');
    await db.insert('teachers', {
      'id': id,
      'email': email.trim().toLowerCase(),
      'full_name': fullName.trim(),
      'password_hash': hash,
      'created_at': now,
    });
    await setSetting('teacher_name', fullName.trim());
    if (schoolName.trim().isNotEmpty) {
      await changeSchool(schoolName.trim(), 'Année complète', '2026-2027');
    }
    return TeacherAccount(
      id: id,
      email: email.trim().toLowerCase(),
      fullName: fullName.trim(),
      passwordHash: hash,
      createdAt: now,
    );
  }

  // ---- Academic Years ----
  Future<List<AcademicYear>> getAcademicYears() async {
    final db = await database;
    final res = await db.query('academic_years', orderBy: 'created_at DESC');
    return res.map(AcademicYear.fromMap).toList();
  }

  Future<List<Period>> getPeriodsForYear(String yearId) async {
    final db = await database;
    final res = await db.query(
      'periods',
      where: 'year_id = ?',
      whereArgs: [yearId],
      orderBy: 'order_index ASC',
    );
    return res.map(Period.fromMap).toList();
  }

  Future<void> setActiveAcademicYear(String yearId) async {
    final db = await database;
    await db.transaction((txn) async {
      await txn.update('academic_years', {'is_active': 0});
      await txn.update('academic_years', {'is_active': 1}, where: 'id = ?', whereArgs: [yearId]);
    });
  }

  Future<String> createAcademicYear(String label, {int periodCount = 3, bool setActive = true}) async {
    final db = await database;
    final safeCount = periodCount.clamp(1, 6);
    final id = _genId('yr');
    final now = DateTime.now().toIso8601String();
    await db.transaction((txn) async {
      if (setActive) {
        await txn.update('academic_years', {'is_active': 0});
      }
      await txn.insert('academic_years', {
        'id': id,
        'label': label.trim(),
        'is_active': setActive ? 1 : 0,
        'created_at': now,
      });
      for (int i = 0; i < safeCount; i++) {
        final name = safeCount == 2 ? 'Semestre \${i + 1}' : 'Trimestre \${i + 1}';
        await txn.insert('periods', {
          'id': '\${_genId("per")}_\$i',
          'year_id': id,
          'name': name,
          'order_index': i + 1,
        });
      }
    });
    return id;
  }

  Future<void> updateAcademicYear(
    String yearId,
    String label,
    int periodCount,
    List<String> customNames,
  ) async {
    final db = await database;
    final safeCount = periodCount.clamp(1, 6);
    await db.transaction((txn) async {
      await txn.update('academic_years', {'label': label.trim()}, where: 'id = ?', whereArgs: [yearId]);
      final existing = await txn.query(
        'periods',
        where: 'year_id = ?',
        whereArgs: [yearId],
        orderBy: 'order_index ASC',
      );
      for (int i = 0; i < existing.length && i < safeCount; i++) {
        final nextName = i < customNames.length && customNames[i].trim().isNotEmpty
            ? customNames[i].trim()
            : existing[i]['name'] as String;
        await txn.update(
          'periods',
          {'name': nextName, 'order_index': i + 1},
          where: 'id = ?',
          whereArgs: [existing[i]['id']],
        );
      }
      for (int i = existing.length; i < safeCount; i++) {
        final nextName = i < customNames.length && customNames[i].trim().isNotEmpty
            ? customNames[i].trim()
            : (safeCount == 2 ? 'Semestre \${i + 1}' : 'Trimestre \${i + 1}');
        await txn.insert('periods', {
          'id': '\${_genId("per")}_\$i',
          'year_id': yearId,
          'name': nextName,
          'order_index': i + 1,
        });
      }
      for (int i = safeCount; i < existing.length; i++) {
        final pid = existing[i]['id'] as String;
        await txn.delete('eval_configs', where: 'period_id = ?', whereArgs: [pid]);
        await txn.delete('grades', where: 'period_id = ?', whereArgs: [pid]);
        await txn.delete('attendance', where: 'period_id = ?', whereArgs: [pid]);
        await txn.delete('periods', where: 'id = ?', whereArgs: [pid]);
      }
    });
  }

  Future<void> deleteAcademicYear(String yearId) async {
    final db = await database;
    final all = await getAcademicYears();
    if (all.length <= 1) {
      throw Exception('LAST_YEAR_CANNOT_DELETE');
    }
    await db.transaction((txn) async {
      final clsRows = await txn.query('classes', columns: ['id'], where: 'year_id = ?', whereArgs: [yearId]);
      for (final c in clsRows) {
        final cid = c['id'] as String;
        await txn.delete('students', where: 'class_id = ?', whereArgs: [cid]);
        await txn.delete('grades', where: 'class_id = ?', whereArgs: [cid]);
        await txn.delete('attendance', where: 'class_id = ?', whereArgs: [cid]);
        await txn.delete('eval_configs', where: 'class_id = ?', whereArgs: [cid]);
      }
      await txn.delete('classes', where: 'year_id = ?', whereArgs: [yearId]);
      await txn.delete('periods', where: 'year_id = ?', whereArgs: [yearId]);
      await txn.delete('schedules', where: 'year_id = ?', whereArgs: [yearId]);
      await txn.delete('teacher_absences', where: 'year_id = ?', whereArgs: [yearId]);
      await txn.delete('admin_documents', where: 'year_id = ?', whereArgs: [yearId]);
      await txn.delete('academic_years', where: 'id = ?', whereArgs: [yearId]);
      final remaining = await txn.query('academic_years', orderBy: 'created_at DESC');
      if (remaining.isNotEmpty && remaining.every((r) => (r['is_active'] as int) == 0)) {
        await txn.update('academic_years', {'is_active': 1}, where: 'id = ?', whereArgs: [remaining.first['id']]);
      }
    });
  }

  // ---- Classes & Students ----
  Future<List<SchoolClass>> getClassesForYear(String yearId) async {
    final db = await database;
    final res = await db.query('classes', where: 'year_id = ?', whereArgs: [yearId], orderBy: 'name ASC');
    return res.map(SchoolClass.fromMap).toList();
  }

  Future<List<SchoolClass>> getAllClasses() async {
    final db = await database;
    final res = await db.query('classes', orderBy: 'name ASC');
    return res.map(SchoolClass.fromMap).toList();
  }

  Future<void> upsertClass(SchoolClass cls) async {
    final db = await database;
    await db.insert(
      'classes',
      {
        'id': cls.id.isEmpty ? _genId('cls') : cls.id,
        'year_id': cls.yearId,
        'name': cls.name,
        'subject': cls.subject,
        'room': cls.room,
        'color': cls.color,
        'created_at': DateTime.now().toIso8601String(),
      },
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  Future<void> deleteClass(String classId) async {
    final db = await database;
    await db.transaction((txn) async {
      await txn.delete('students', where: 'class_id = ?', whereArgs: [classId]);
      await txn.delete('grades', where: 'class_id = ?', whereArgs: [classId]);
      await txn.delete('attendance', where: 'class_id = ?', whereArgs: [classId]);
      await txn.delete('eval_configs', where: 'class_id = ?', whereArgs: [classId]);
      await txn.delete('schedules', where: 'class_id = ?', whereArgs: [classId]);
      await txn.delete('classes', where: 'id = ?', whereArgs: [classId]);
    });
  }

  Future<List<Student>> getStudentsForClass(String classId) async {
    final db = await database;
    final res = await db.query(
      'students',
      where: 'class_id = ?',
      whereArgs: [classId],
      orderBy: 'last_name ASC, first_name ASC',
    );
    return res.map(Student.fromMap).toList();
  }

  Future<void> upsertStudent(Student stu) async {
    final db = await database;
    await db.insert(
      'students',
      {
        'id': stu.id.isEmpty ? _genId('stu') : stu.id,
        'class_id': stu.classId,
        'matricule': stu.matricule,
        'first_name': stu.firstName,
        'last_name': stu.lastName,
        'parent_contact': stu.parentContact,
        'birth_date': stu.birthDate,
        'notes': stu.notes,
        'is_repeater': stu.isRepeater ? 1 : 0,
        'created_at': DateTime.now().toIso8601String(),
      },
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  Future<void> toggleStudentRepeater(String studentId, bool isRepeater) async {
    final db = await database;
    await db.update('students', {'is_repeater': isRepeater ? 1 : 0}, where: 'id = ?', whereArgs: [studentId]);
  }

  Future<void> deleteStudent(String studentId) async {
    final db = await database;
    await db.transaction((txn) async {
      await txn.delete('grades', where: 'student_id = ?', whereArgs: [studentId]);
      await txn.delete('attendance', where: 'student_id = ?', whereArgs: [studentId]);
      await txn.delete('students', where: 'id = ?', whereArgs: [studentId]);
    });
  }

  Future<void> moveStudentToClass(String studentId, String targetClassId, {bool preserveData = true}) async {
    final db = await database;
    await db.transaction((txn) async {
      await txn.update('students', {'class_id': targetClassId}, where: 'id = ?', whereArgs: [studentId]);
      if (preserveData) {
        await txn.update('grades', {'class_id': targetClassId}, where: 'student_id = ?', whereArgs: [studentId]);
        await txn.update('attendance', {'class_id': targetClassId}, where: 'student_id = ?', whereArgs: [studentId]);
      } else {
        await txn.delete('grades', where: 'student_id = ?', whereArgs: [studentId]);
        await txn.delete('attendance', where: 'student_id = ?', whereArgs: [studentId]);
      }
    });
  }

  // ---- Grades & EvalConfig ----
  Future<EvalConfig> getEvalConfig(String classId, String periodId) async {
    final db = await database;
    final res = await db.query(
      'eval_configs',
      where: 'class_id = ? AND period_id = ?',
      whereArgs: [classId, periodId],
      limit: 1,
    );
    if (res.isNotEmpty) return EvalConfig.fromMap(res.first);
    return EvalConfig(id: '', classId: classId, periodId: periodId);
  }

  Future<void> saveEvalConfig(EvalConfig cfg) async {
    final db = await database;
    await db.insert(
      'eval_configs',
      {
        'id': cfg.id.isEmpty ? 'ec_\${cfg.classId}_\${cfg.periodId}' : cfg.id,
        'class_id': cfg.classId,
        'period_id': cfg.periodId,
        'include_eval1': cfg.includeEval1 ? 1 : 0,
        'include_eval2': cfg.includeEval2 ? 1 : 0,
        'include_eval3': cfg.includeEval3 ? 1 : 0,
        'eval1_label': cfg.eval1Label,
        'eval2_label': cfg.eval2Label,
        'eval3_label': cfg.eval3Label,
        'eval4_label': cfg.eval4Label,
      },
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  Future<List<GradeRecord>> getGradesForClassPeriod(String classId, String periodId) async {
    final db = await database;
    final res = await db.query(
      'grades',
      where: 'class_id = ? AND period_id = ?',
      whereArgs: [classId, periodId],
    );
    return res.map(GradeRecord.fromMap).toList();
  }

  Future<void> upsertGrade(GradeRecord g) async {
    final db = await database;
    await db.insert(
      'grades',
      {
        'id': g.id.isEmpty ? 'gr_\${g.studentId}_\${g.periodId}' : g.id,
        'student_id': g.studentId,
        'class_id': g.classId,
        'period_id': g.periodId,
        'eval1': g.eval1,
        'eval2': g.eval2,
        'eval3': g.eval3,
        'eval4': g.eval4,
        'bonus_points': g.bonusPoints,
        'appreciation': g.appreciation,
        'updated_at': DateTime.now().toIso8601String(),
      },
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  // ---- Student Attendance ----
  Future<List<AttendanceRecord>> getAttendanceForClassPeriod(String classId, String periodId) async {
    final db = await database;
    final res = await db.query(
      'attendance',
      where: 'class_id = ? AND period_id = ?',
      whereArgs: [classId, periodId],
      orderBy: 'date DESC',
    );
    return res.map(AttendanceRecord.fromMap).toList();
  }

  Future<List<AttendanceRecord>> getAttendanceForYear(String yearId) async {
    final db = await database;
    final clsRows = await db.query('classes', columns: ['id'], where: 'year_id = ?', whereArgs: [yearId]);
    if (clsRows.isEmpty) return [];
    final ids = clsRows.map((c) => c['id'] as String).toList();
    final placeholders = List.filled(ids.length, '?').join(',');
    final res = await db.query(
      'attendance',
      where: 'class_id IN (\$placeholders)',
      whereArgs: ids,
      orderBy: 'date DESC',
    );
    return res.map(AttendanceRecord.fromMap).toList();
  }

  Future<void> upsertAttendance(AttendanceRecord r) async {
    final db = await database;
    await db.insert(
      'attendance',
      {
        'id': r.id.isEmpty ? 'att_\${r.studentId}_\${r.date}' : r.id,
        'student_id': r.studentId,
        'class_id': r.classId,
        'period_id': r.periodId,
        'date': r.date,
        'status': r.status,
        'justified': r.justified ? 1 : 0,
        'reason': r.reason,
        'created_at': DateTime.now().toIso8601String(),
      },
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  Future<void> deleteAttendance(String id) async {
    final db = await database;
    await db.delete('attendance', where: 'id = ?', whereArgs: [id]);
  }

  Future<void> clearAttendanceForStudents(List<String> studentIds) async {
    if (studentIds.isEmpty) return;
    final db = await database;
    final placeholders = List.filled(studentIds.length, '?').join(',');
    await db.delete('attendance', where: 'student_id IN (\$placeholders)', whereArgs: studentIds);
  }

  // ---- Teacher Absences ----
  Future<List<TeacherAbsence>> getTeacherAbsences(String yearId) async {
    final db = await database;
    final res = await db.query(
      'teacher_absences',
      where: 'year_id = ?',
      whereArgs: [yearId],
      orderBy: 'date DESC',
    );
    return res.map(TeacherAbsence.fromMap).toList();
  }

  Future<void> upsertTeacherAbsence(TeacherAbsence ta) async {
    final db = await database;
    await db.insert(
      'teacher_absences',
      {
        'id': ta.id.isEmpty ? _genId('tabs') : ta.id,
        'teacher_id': ta.teacherId,
        'year_id': ta.yearId,
        'date': ta.date,
        'end_date': ta.endDate,
        'hours_missed': ta.hoursMissed,
        'class_id': ta.classId,
        'reason': ta.reason,
        'justified': ta.justified ? 1 : 0,
        'replacement_note': ta.replacementNote,
        'created_at': DateTime.now().toIso8601String(),
      },
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  Future<void> deleteTeacherAbsence(String id) async {
    final db = await database;
    await db.delete('teacher_absences', where: 'id = ?', whereArgs: [id]);
  }

  // ---- Admin Documents Archive ----
  Future<List<AdminDocument>> getAdminDocuments({String? yearId}) async {
    final db = await database;
    final res = yearId != null && yearId.isNotEmpty
        ? await db.query('admin_documents', where: 'year_id = ?', whereArgs: [yearId], orderBy: 'doc_date DESC')
        : await db.query('admin_documents', orderBy: 'doc_date DESC');
    return res.map(AdminDocument.fromMap).toList();
  }

  Future<void> upsertAdminDocument(AdminDocument doc) async {
    final db = await database;
    await db.insert(
      'admin_documents',
      {
        'id': doc.id.isEmpty ? _genId('doc') : doc.id,
        'year_id': doc.yearId,
        'school_name': doc.schoolName,
        'title': doc.title,
        'category': doc.category,
        'doc_date': doc.docDate,
        'reference_code': doc.referenceCode,
        'description': doc.description,
        'file_name': doc.fileName,
        'mime_type': doc.mimeType,
        'file_data_base64': doc.fileDataBase64,
        'created_at': DateTime.now().toIso8601String(),
      },
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  Future<void> deleteAdminDocument(String id) async {
    final db = await database;
    await db.delete('admin_documents', where: 'id = ?', whereArgs: [id]);
  }

  // ---- Schedules ----
  Future<List<ScheduleSlot>> getSchedulesForYear(String yearId) async {
    final db = await database;
    final res = await db.query(
      'schedules',
      where: 'year_id = ?',
      whereArgs: [yearId],
      orderBy: 'day_of_week ASC, start_time ASC',
    );
    return res.map(ScheduleSlot.fromMap).toList();
  }

  Future<void> upsertScheduleSlot(ScheduleSlot s) async {
    final db = await database;
    await db.insert(
      'schedules',
      {
        'id': s.id.isEmpty ? _genId('schd') : s.id,
        'year_id': s.yearId,
        'class_id': s.classId,
        'day_of_week': s.dayOfWeek,
        'start_time': s.startTime,
        'end_time': s.endTime,
        'room': s.room,
        'reminder_minutes': s.reminderMinutes,
        'reminder_enabled': s.reminderEnabled ? 1 : 0,
        'notes': s.notes,
      },
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  Future<void> deleteScheduleSlot(String id) async {
    final db = await database;
    await db.delete('schedules', where: 'id = ?', whereArgs: [id]);
  }

  // ---- Settings & School History ----
  Future<String?> getSetting(String key) async {
    final db = await database;
    final res = await db.query('app_settings', where: 'key = ?', whereArgs: [key], limit: 1);
    return res.isEmpty ? null : res.first['value'] as String;
  }

  Future<void> setSetting(String key, String value) async {
    final db = await database;
    await db.insert(
      'app_settings',
      {'key': key, 'value': value},
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  Future<List<SchoolHistoryEntry>> getSchoolHistory() async {
    final db = await database;
    final res = await db.query('school_history', orderBy: 'is_current DESC, created_at DESC');
    return res.map(SchoolHistoryEntry.fromMap).toList();
  }

  Future<void> changeSchool(
    String name,
    String periodLabel,
    String academicYear, {
    String startDate = '',
    String endDate = '',
  }) async {
    final db = await database;
    final now = DateTime.now().toIso8601String();
    await db.update('school_history', {'is_current': 0});
    await db.insert('school_history', {
      'id': _genId('sch'),
      'school_name': name,
      'period_label': periodLabel,
      'academic_year': academicYear,
      'start_date': startDate.isEmpty ? now.substring(0, 10) : startDate,
      'end_date': endDate,
      'is_current': 1,
      'created_at': now,
    });
    await setSetting('school_name', name);
  }

  Future<void> activateSchoolHistoryEntry(String id) async {
    final db = await database;
    final res = await db.query('school_history', where: 'id = ?', whereArgs: [id], limit: 1);
    if (res.isEmpty) return;
    await db.update('school_history', {'is_current': 0});
    await db.update('school_history', {'is_current': 1}, where: 'id = ?', whereArgs: [id]);
    await setSetting('school_name', res.first['school_name'] as String);
  }

  Future<void> deleteSchoolHistoryEntry(String id) async {
    final db = await database;
    await db.delete('school_history', where: 'id = ?', whereArgs: [id]);
  }

  // ---- SQLite & JSON Import / Export ----
  Future<String> getDatabaseFilePath() async {
    final dbPath = await getDatabasesPath();
    return join(dbPath, 'carnetpro.db');
  }

  Future<void> importDatabaseFromPath(String sourcePath) async {
    final targetPath = await getDatabaseFilePath();
    if (_database != null) {
      await _database!.close();
      _database = null;
    }
    await File(sourcePath).copy(targetPath);
    await database;
  }

  Future<String> exportJsonSnapshot() async {
    final db = await database;
    final years = await db.query('academic_years');
    final classes = await db.query('classes');
    final periods = await db.query('periods');
    final configs = await db.query('eval_configs');
    final students = await db.query('students');
    final grades = await db.query('grades');
    final attendance = await db.query('attendance');
    final tAbs = await db.query('teacher_absences');
    final docs = await db.query('admin_documents');
    final schedules = await db.query('schedules');
    final history = await db.query('school_history');
    final settingsRows = await db.query('app_settings');
    final settings = <String, String>{};
    for (final r in settingsRows) {
      settings[r['key'] as String] = r['value'] as String;
    }
    return const JsonEncoder.withIndent('  ').convert({
      'version': 3,
      'exportedAt': DateTime.now().toIso8601String(),
      'academicYears': years
          .map((y) => {
                'id': y['id'],
                'label': y['label'],
                'isActive': (y['is_active'] as int) == 1,
                'createdAt': y['created_at'],
              })
          .toList(),
      'classes': classes
          .map((c) => {
                'id': c['id'],
                'yearId': c['year_id'],
                'name': c['name'],
                'subject': c['subject'],
                'room': c['room'],
                'color': c['color'],
                'createdAt': c['created_at'],
              })
          .toList(),
      'periods': periods
          .map((p) => {
                'id': p['id'],
                'yearId': p['year_id'],
                'name': p['name'],
                'orderIndex': p['order_index'],
              })
          .toList(),
      'evalConfigs': configs
          .map((ec) => {
                'id': ec['id'],
                'classId': ec['class_id'],
                'periodId': ec['period_id'],
                'includeEval1': (ec['include_eval1'] as int) == 1,
                'includeEval2': (ec['include_eval2'] as int) == 1,
                'includeEval3': (ec['include_eval3'] as int) == 1,
              })
          .toList(),
      'students': students
          .map((s) => {
                'id': s['id'],
                'classId': s['class_id'],
                'matricule': s['matricule'],
                'firstName': s['first_name'],
                'lastName': s['last_name'],
                'parentContact': s['parent_contact'],
                'birthDate': s['birth_date'],
                'notes': s['notes'],
                'isRepeater': (s['is_repeater'] as int) == 1,
                'createdAt': s['created_at'],
              })
          .toList(),
      'grades': grades
          .map((g) => {
                'id': g['id'],
                'studentId': g['student_id'],
                'classId': g['class_id'],
                'periodId': g['period_id'],
                'eval1': g['eval1'],
                'eval2': g['eval2'],
                'eval3': g['eval3'],
                'eval4': g['eval4'],
                'bonusPoints': g['bonus_points'],
                'appreciation': g['appreciation'],
                'updatedAt': g['updated_at'],
              })
          .toList(),
      'attendance': attendance
          .map((a) => {
                'id': a['id'],
                'studentId': a['student_id'],
                'classId': a['class_id'],
                'periodId': a['period_id'],
                'date': a['date'],
                'status': a['status'],
                'justified': (a['justified'] as int) == 1,
                'reason': a['reason'],
                'createdAt': a['created_at'],
              })
          .toList(),
      'teacherAbsences': tAbs,
      'adminDocuments': docs,
      'schedules': schedules,
      'schoolHistory': history,
      'settings': settings,
    });
  }

  Future<void> importJsonSnapshot(String rawJson) async {
    final db = await database;
    final map = jsonDecode(rawJson) as Map<String, dynamic>;
    await _restoreSnapshotOnDb(db, map);
  }
}
`;
}

function generateAppStringsDart(): string {
  return `class AppStrings {
  final String navDashboard;
  final String navGrades;
  final String navAttendance;
  final String navSchedule;
  final String navMore;
  final String navStats;
  final String navDocuments;
  final String navBulk;
  final String navSettings;
  final String loginTitle;
  final String registerTitle;
  final String demoLoginBtn;
  final String signIn;
  final String registerBtn;
  final String email;
  final String password;
  final String fullName;
  final String schoolName;
  final String logoutBtn;
  final String academicYearsTitle;
  final String yearLabelInput;
  final String periodCountLabel;
  final String trimestersWord;
  final String createYearBtn;
  final String editYearTitle;
  final String confirmDeleteYear;
  final String cannotDeleteLastYear;
  final String saveBtn;
  final String cancelBtn;
  final String deleteBtn;
  final String confirmDeleteBtn;
  final String addBtn;
  final String editBtn;
  final String repeaterLabel;
  final String teacherAbsencesTab;
  final String rollCallTab;
  final String historyTab;
  final String addAbsenceBtn;
  final String archiveDocumentBtn;
  final String fieldMatricule;
  final String fieldClass;
  final String fieldRepeater;
  final String fieldEval1;
  final String fieldEval2;
  final String fieldEval3;
  final String fieldEval4;
  final String fieldBonus;
  final String fieldAverage;
  final String fieldRank;
  final String fieldAppreciation;
  final String fieldAbsences;
  final String fieldLates;
  final String bulletinTitle;
  final String averageLabel;
  final String statsPdfTitle;
  final String teacherAbsPdfTitle;
  final String docsArchivePdfTitle;
  final String schedulePdfTitle;
  final String attendancePdfTitle;

  const AppStrings({
    required this.navDashboard,
    required this.navGrades,
    required this.navAttendance,
    required this.navSchedule,
    required this.navMore,
    required this.navStats,
    required this.navDocuments,
    required this.navBulk,
    required this.navSettings,
    required this.loginTitle,
    required this.registerTitle,
    required this.demoLoginBtn,
    required this.signIn,
    required this.registerBtn,
    required this.email,
    required this.password,
    required this.fullName,
    required this.schoolName,
    required this.logoutBtn,
    required this.academicYearsTitle,
    required this.yearLabelInput,
    required this.periodCountLabel,
    required this.trimestersWord,
    required this.createYearBtn,
    required this.editYearTitle,
    required this.confirmDeleteYear,
    required this.cannotDeleteLastYear,
    required this.saveBtn,
    required this.cancelBtn,
    required this.deleteBtn,
    required this.confirmDeleteBtn,
    required this.addBtn,
    required this.editBtn,
    required this.repeaterLabel,
    required this.teacherAbsencesTab,
    required this.rollCallTab,
    required this.historyTab,
    required this.addAbsenceBtn,
    required this.archiveDocumentBtn,
    required this.fieldMatricule,
    required this.fieldClass,
    required this.fieldRepeater,
    required this.fieldEval1,
    required this.fieldEval2,
    required this.fieldEval3,
    required this.fieldEval4,
    required this.fieldBonus,
    required this.fieldAverage,
    required this.fieldRank,
    required this.fieldAppreciation,
    required this.fieldAbsences,
    required this.fieldLates,
    required this.bulletinTitle,
    required this.averageLabel,
    required this.statsPdfTitle,
    required this.teacherAbsPdfTitle,
    required this.docsArchivePdfTitle,
    required this.schedulePdfTitle,
    required this.attendancePdfTitle,
  });

  static AppStrings of(String lang) {
    switch (lang) {
      case 'ar':
        return const AppStrings(
          navDashboard: 'لوحة القيادة',
          navGrades: 'الأقسام والنقط',
          navAttendance: 'الغياب',
          navSchedule: 'جدول الحصص',
          navMore: 'المزيد',
          navStats: 'الإحصائيات',
          navDocuments: 'الأرشيف الإداري',
          navBulk: 'تعديلات جماعية',
          navSettings: 'الإعدادات و SQLite',
          loginTitle: 'تسجيل دخول الأستاذ',
          registerTitle: 'إنشاء حساب أستاذ',
          demoLoginBtn: 'دخول سريع (حساب تجريبي)',
          signIn: 'دخول',
          registerBtn: 'إنشاء الحساب',
          email: 'البريد الإلكتروني',
          password: 'كلمة المرور',
          fullName: 'الاسم الكامل للأستاذ',
          schoolName: 'المؤسسة التعليمية',
          logoutBtn: 'تسجيل الخروج',
          academicYearsTitle: 'السنوات الدراسية',
          yearLabelInput: 'تسمية السنة الدراسية',
          periodCountLabel: 'عدد الدورات / الفصول',
          trimestersWord: 'فترات / فصول',
          createYearBtn: 'إنشاء السنة',
          editYearTitle: 'تعديل السنة الدراسية',
          confirmDeleteYear: 'هل تؤكد حذف هذه السنة الدراسية؟',
          cannotDeleteLastYear: 'لا يمكن حذف آخر سنة دراسية.',
          saveBtn: 'حفظ',
          cancelBtn: 'إلغاء',
          deleteBtn: 'حذف',
          confirmDeleteBtn: 'تأكيد الحذف',
          addBtn: 'إضافة',
          editBtn: 'تعديل',
          repeaterLabel: 'مكرر',
          teacherAbsencesTab: 'غيابات الأستاذ',
          rollCallTab: 'حضور التلاميذ',
          historyTab: 'سجل التلاميذ',
          addAbsenceBtn: 'تسجيل غياب',
          archiveDocumentBtn: 'أرشفة وثيقة',
          fieldMatricule: 'الرقم التربوي',
          fieldClass: 'القسم',
          fieldRepeater: 'مكرر',
          fieldEval1: 'الفرض 1',
          fieldEval2: 'الفرض 2',
          fieldEval3: 'الفرض 3',
          fieldEval4: 'الفرض 4',
          fieldBonus: 'نقط +/-',
          fieldAverage: 'المعدل العام',
          fieldRank: 'الترتيب',
          fieldAppreciation: 'التقدير',
          fieldAbsences: 'الغيابات',
          fieldLates: 'التأخرات',
          bulletinTitle: 'بيان النقط المدرسي',
          averageLabel: 'المعدل العام',
          statsPdfTitle: 'تقرير الإحصائيات',
          teacherAbsPdfTitle: 'سجل غيابات الأستاذ',
          docsArchivePdfTitle: 'فهرس الأرشيف الإداري',
          schedulePdfTitle: 'جدول الحصص الأسبوعي',
          attendancePdfTitle: 'سجل غيابات التلاميذ',
        );
      case 'en':
        return const AppStrings(
          navDashboard: 'Dashboard',
          navGrades: 'Classes & Grades',
          navAttendance: 'Attendance',
          navSchedule: 'Schedule',
          navMore: 'More',
          navStats: 'Statistics',
          navDocuments: 'Admin Archive',
          navBulk: 'Bulk Actions',
          navSettings: 'Settings & SQLite',
          loginTitle: 'Teacher Sign In',
          registerTitle: 'Create Teacher Account',
          demoLoginBtn: 'Quick Access (Demo)',
          signIn: 'Sign In',
          registerBtn: 'Create Account',
          email: 'Email',
          password: 'Password',
          fullName: 'Full Name',
          schoolName: 'School',
          logoutBtn: 'Sign Out',
          academicYearsTitle: 'Academic Years',
          yearLabelInput: 'Academic year label',
          periodCountLabel: 'Number of terms',
          trimestersWord: 'term(s)',
          createYearBtn: 'Create Year',
          editYearTitle: 'Edit Academic Year',
          confirmDeleteYear: 'Confirm deleting this academic year?',
          cannotDeleteLastYear: 'Cannot delete the last academic year.',
          saveBtn: 'Save',
          cancelBtn: 'Cancel',
          deleteBtn: 'Delete',
          confirmDeleteBtn: 'Confirm Delete',
          addBtn: 'Add',
          editBtn: 'Edit',
          repeaterLabel: 'Repeater',
          teacherAbsencesTab: 'Teacher Absences',
          rollCallTab: 'Roll Call',
          historyTab: 'Student Log',
          addAbsenceBtn: 'Record Absence',
          archiveDocumentBtn: 'Archive Document',
          fieldMatricule: 'Student ID',
          fieldClass: 'Class',
          fieldRepeater: 'Repeater',
          fieldEval1: 'Eval 1',
          fieldEval2: 'Eval 2',
          fieldEval3: 'Eval 3',
          fieldEval4: 'Eval 4',
          fieldBonus: '+/- Pts',
          fieldAverage: 'Average',
          fieldRank: 'Rank',
          fieldAppreciation: 'Standing',
          fieldAbsences: 'Absences',
          fieldLates: 'Lates',
          bulletinTitle: 'STUDENT REPORT CARD',
          averageLabel: 'General Average',
          statsPdfTitle: 'Statistical Report',
          teacherAbsPdfTitle: 'Teacher Absences Report',
          docsArchivePdfTitle: 'Administrative Documents Archive',
          schedulePdfTitle: 'Weekly Timetable',
          attendancePdfTitle: 'Student Attendance Report',
        );
      default:
        return const AppStrings(
          navDashboard: 'Tableau',
          navGrades: 'Classes & Notes',
          navAttendance: 'Absences',
          navSchedule: 'Emploi',
          navMore: 'Plus',
          navStats: 'Statistiques',
          navDocuments: 'Archives Admin.',
          navBulk: 'Actions en masse',
          navSettings: 'Paramètres & SQLite',
          loginTitle: 'Connexion Enseignant',
          registerTitle: 'Créer un compte enseignant',
          demoLoginBtn: 'Accès rapide (Démo)',
          signIn: 'Se connecter',
          registerBtn: 'Créer mon compte',
          email: 'E-mail',
          password: 'Mot de passe',
          fullName: 'Nom complet',
          schoolName: 'Établissement scolaire',
          logoutBtn: 'Déconnexion',
          academicYearsTitle: 'Années scolaires',
          yearLabelInput: 'Libellé (ex: 2027-2028)',
          periodCountLabel: 'Nombre de trimestres',
          trimestersWord: 'trimestre(s)',
          createYearBtn: 'Créer l’année',
          editYearTitle: 'Modifier l’année',
          confirmDeleteYear: 'Confirmer la suppression de cette année scolaire ?',
          cannotDeleteLastYear: 'Impossible de supprimer la dernière année scolaire.',
          saveBtn: 'Enregistrer',
          cancelBtn: 'Annuler',
          deleteBtn: 'Supprimer',
          confirmDeleteBtn: 'Confirmer',
          addBtn: 'Ajouter',
          editBtn: 'Modifier',
          repeaterLabel: 'Redoublant',
          teacherAbsencesTab: 'Absences Prof',
          rollCallTab: 'Appel Élèves',
          historyTab: 'Historique',
          addAbsenceBtn: 'Nouvelle absence',
          archiveDocumentBtn: 'Archiver un document',
          fieldMatricule: 'Matricule',
          fieldClass: 'Classe',
          fieldRepeater: 'Redoublant',
          fieldEval1: 'Éval 1',
          fieldEval2: 'Éval 2',
          fieldEval3: 'Éval 3',
          fieldEval4: 'Éval 4',
          fieldBonus: 'Pts +/-',
          fieldAverage: 'Moyenne',
          fieldRank: 'Rang',
          fieldAppreciation: 'Mention',
          fieldAbsences: 'Absences',
          fieldLates: 'Retards',
          bulletinTitle: 'BULLETIN SCOLAIRE',
          averageLabel: 'Moyenne Générale',
          statsPdfTitle: 'Rapport Statistique',
          teacherAbsPdfTitle: 'Absences de l’enseignant',
          docsArchivePdfTitle: 'Archives Administratives',
          schedulePdfTitle: 'Emploi du temps hebdomadaire',
          attendancePdfTitle: 'Registre des absences',
        );
    }
  }
}
`;
}

function generatePdfExporterDart(): string {
  return `import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;
import 'package:printing/printing.dart';
import '../l10n/app_strings.dart';
import '../models/models.dart';
import 'grade_calculator.dart';

class PdfExporter {
  static Future<void> printStudentBulletin({
    required String lang,
    required String schoolName,
    required String teacherName,
    required Student student,
    required SchoolClass cls,
    required GradeRecord? grade,
    EvalConfig? config,
  }) async {
    final s = AppStrings.of(lang);
    final isRtl = lang == 'ar';
    final avg = GradeCalculator.compute(
      eval1: grade?.eval1,
      eval2: grade?.eval2,
      eval3: grade?.eval3,
      eval4: grade?.eval4,
      bonusPoints: grade?.bonusPoints ?? 0,
      includeEval1: config?.includeEval1 ?? true,
      includeEval2: config?.includeEval2 ?? true,
      includeEval3: config?.includeEval3 ?? true,
    );

    final repeaterTag = student.isRepeater ? ' (\${s.repeaterLabel})' : '';
    final doc = pw.Document();
    doc.addPage(
      pw.Page(
        pageFormat: PdfPageFormat.a4,
        textDirection: isRtl ? pw.TextDirection.rtl : pw.TextDirection.ltr,
        build: (ctx) => pw.Column(
          crossAxisAlignment: pw.CrossAxisAlignment.start,
          children: [
            pw.Container(
              width: double.infinity,
              padding: const pw.EdgeInsets.all(16),
              color: PdfColors.blue900,
              child: pw.Column(
                crossAxisAlignment: pw.CrossAxisAlignment.start,
                children: [
                  pw.Text(schoolName, style: pw.TextStyle(color: PdfColors.white, fontSize: 18, fontWeight: pw.FontWeight.bold)),
                  pw.Text(s.bulletinTitle, style: const pw.TextStyle(color: PdfColors.white, fontSize: 12)),
                  pw.Text(teacherName, style: const pw.TextStyle(color: PdfColors.blue100, fontSize: 10)),
                ],
              ),
            ),
            pw.SizedBox(height: 16),
            pw.Text('\${student.lastName} \${student.firstName}\$repeaterTag (\${student.matricule})', style: pw.TextStyle(fontSize: 14, fontWeight: pw.FontWeight.bold)),
            pw.Text('\${cls.name} - \${cls.subject}'),
            pw.SizedBox(height: 16),
            pw.TableHelper.fromTextArray(
              headers: [s.fieldEval1, s.fieldEval2, s.fieldEval3, s.fieldBonus, s.fieldEval4],
              data: [
                [
                  grade?.eval1?.toStringAsFixed(2) ?? '-',
                  grade?.eval2?.toStringAsFixed(2) ?? '-',
                  avg.effectiveEval3?.toStringAsFixed(2) ?? '-',
                  '\${(grade?.bonusPoints ?? 0) >= 0 ? "+" : ""}\${grade?.bonusPoints ?? 0}',
                  grade?.eval4?.toStringAsFixed(2) ?? '-',
                ],
              ],
            ),
            pw.SizedBox(height: 16),
            pw.Text('\${s.averageLabel}: \${avg.average?.toStringAsFixed(2) ?? "-"} / 20', style: pw.TextStyle(fontSize: 15, fontWeight: pw.FontWeight.bold)),
            if (grade != null && grade.appreciation.isNotEmpty) ...[
              pw.SizedBox(height: 10),
              pw.Text(grade.appreciation),
            ],
          ],
        ),
      ),
    );
    await Printing.layoutPdf(onLayout: (format) async => doc.save());
  }

  static Future<void> printClassBulletins({
    required String lang,
    required String schoolName,
    required String teacherName,
    required SchoolClass cls,
    required List<Student> students,
    required Map<String, GradeRecord> gradesByStudent,
    required EvalConfig config,
  }) async {
    final s = AppStrings.of(lang);
    final isRtl = lang == 'ar';
    final doc = pw.Document();
    for (final student in students) {
      final grade = gradesByStudent[student.id];
      final avg = GradeCalculator.compute(
        eval1: grade?.eval1,
        eval2: grade?.eval2,
        eval3: grade?.eval3,
        eval4: grade?.eval4,
        bonusPoints: grade?.bonusPoints ?? 0,
        includeEval1: config.includeEval1,
        includeEval2: config.includeEval2,
        includeEval3: config.includeEval3,
      );
      final repeaterTag = student.isRepeater ? ' (\${s.repeaterLabel})' : '';
      doc.addPage(
        pw.Page(
          pageFormat: PdfPageFormat.a4,
          textDirection: isRtl ? pw.TextDirection.rtl : pw.TextDirection.ltr,
          build: (ctx) => pw.Column(
            crossAxisAlignment: pw.CrossAxisAlignment.start,
            children: [
              pw.Text('\$schoolName — \${s.bulletinTitle}', style: pw.TextStyle(fontSize: 15, fontWeight: pw.FontWeight.bold)),
              pw.Text('\${student.lastName} \${student.firstName}\$repeaterTag (\${student.matricule})'),
              pw.Text('\${cls.name} · \$teacherName'),
              pw.SizedBox(height: 12),
              pw.TableHelper.fromTextArray(
                headers: [s.fieldEval1, s.fieldEval2, s.fieldEval3, s.fieldBonus, s.fieldEval4, s.averageLabel],
                data: [
                  [
                    grade?.eval1?.toStringAsFixed(2) ?? '-',
                    grade?.eval2?.toStringAsFixed(2) ?? '-',
                    avg.effectiveEval3?.toStringAsFixed(2) ?? '-',
                    '\${grade?.bonusPoints ?? 0}',
                    grade?.eval4?.toStringAsFixed(2) ?? '-',
                    avg.average?.toStringAsFixed(2) ?? '-',
                  ],
                ],
              ),
            ],
          ),
        ),
      );
    }
    await Printing.layoutPdf(onLayout: (format) async => doc.save());
  }

  static Future<void> printClassGradesList({
    required String lang,
    required SchoolClass cls,
    required String periodName,
    required List<List<String>> rows,
  }) async {
    final s = AppStrings.of(lang);
    final isRtl = lang == 'ar';
    final doc = pw.Document();
    doc.addPage(
      pw.MultiPage(
        pageFormat: PdfPageFormat.a4.landscape,
        textDirection: isRtl ? pw.TextDirection.rtl : pw.TextDirection.ltr,
        build: (ctx) => [
          pw.Text('\${cls.name} (\${cls.subject}) — \$periodName', style: pw.TextStyle(fontSize: 15, fontWeight: pw.FontWeight.bold)),
          pw.SizedBox(height: 10),
          pw.TableHelper.fromTextArray(
            headers: [s.fieldMatricule, 'Élève', s.fieldRepeater, s.fieldEval1, s.fieldEval2, s.fieldEval3, s.fieldBonus, s.fieldEval4, s.fieldAverage],
            data: rows,
          ),
        ],
      ),
    );
    await Printing.layoutPdf(onLayout: (format) async => doc.save());
  }

  static Future<void> printAttendanceReport({
    required String lang,
    required String title,
    required List<List<String>> rows,
  }) async {
    final s = AppStrings.of(lang);
    final isRtl = lang == 'ar';
    final doc = pw.Document();
    doc.addPage(
      pw.MultiPage(
        pageFormat: PdfPageFormat.a4,
        textDirection: isRtl ? pw.TextDirection.rtl : pw.TextDirection.ltr,
        build: (ctx) => [
          pw.Text('\${s.attendancePdfTitle} — \$title', style: pw.TextStyle(fontSize: 15, fontWeight: pw.FontWeight.bold)),
          pw.SizedBox(height: 10),
          pw.TableHelper.fromTextArray(
            headers: const ['Date', 'Élève', 'Statut', 'Justifié', 'Motif'],
            data: rows,
          ),
        ],
      ),
    );
    await Printing.layoutPdf(onLayout: (format) async => doc.save());
  }

  static Future<void> printStatisticsReport({
    required String lang,
    required String scopeLabel,
    required bool includeKpis,
    required List<List<String>> kpiRows,
    required List<String> headers,
    required List<List<String>> rows,
  }) async {
    final s = AppStrings.of(lang);
    final isRtl = lang == 'ar';
    final doc = pw.Document();
    doc.addPage(
      pw.MultiPage(
        pageFormat: headers.length > 7 ? PdfPageFormat.a4.landscape : PdfPageFormat.a4,
        textDirection: isRtl ? pw.TextDirection.rtl : pw.TextDirection.ltr,
        build: (ctx) => [
          pw.Text(s.statsPdfTitle, style: pw.TextStyle(fontSize: 16, fontWeight: pw.FontWeight.bold)),
          pw.Text(scopeLabel, style: const pw.TextStyle(fontSize: 10, color: PdfColors.grey700)),
          pw.SizedBox(height: 10),
          if (includeKpis && kpiRows.isNotEmpty) ...[
            pw.TableHelper.fromTextArray(headers: const ['KPI', 'Valeur'], data: kpiRows),
            pw.SizedBox(height: 12),
          ],
          pw.TableHelper.fromTextArray(headers: headers, data: rows),
        ],
      ),
    );
    await Printing.layoutPdf(onLayout: (format) async => doc.save());
  }

  static Future<void> printTeacherAbsences({
    required String lang,
    required String teacherName,
    required List<TeacherAbsence> absences,
  }) async {
    final s = AppStrings.of(lang);
    final isRtl = lang == 'ar';
    final doc = pw.Document();
    doc.addPage(
      pw.MultiPage(
        pageFormat: PdfPageFormat.a4,
        textDirection: isRtl ? pw.TextDirection.rtl : pw.TextDirection.ltr,
        build: (ctx) => [
          pw.Text('\${s.teacherAbsPdfTitle} - \$teacherName', style: pw.TextStyle(fontSize: 15, fontWeight: pw.FontWeight.bold)),
          pw.SizedBox(height: 12),
          pw.TableHelper.fromTextArray(
            headers: const ['Date', 'Heures', 'Motif', 'Justifié', 'Rattrapage'],
            data: absences
                .map((a) => [
                      a.endDate.isNotEmpty ? '\${a.date} -> \${a.endDate}' : a.date,
                      '\${a.hoursMissed}h',
                      a.reason,
                      a.justified ? 'Oui' : 'Non',
                      a.replacementNote,
                    ])
                .toList(),
          ),
        ],
      ),
    );
    await Printing.layoutPdf(onLayout: (format) async => doc.save());
  }

  static Future<void> printAdminDocuments({
    required String lang,
    required List<AdminDocument> documents,
  }) async {
    final s = AppStrings.of(lang);
    final isRtl = lang == 'ar';
    final doc = pw.Document();
    doc.addPage(
      pw.MultiPage(
        pageFormat: PdfPageFormat.a4.landscape,
        textDirection: isRtl ? pw.TextDirection.rtl : pw.TextDirection.ltr,
        build: (ctx) => [
          pw.Text(s.docsArchivePdfTitle, style: pw.TextStyle(fontSize: 15, fontWeight: pw.FontWeight.bold)),
          pw.SizedBox(height: 12),
          pw.TableHelper.fromTextArray(
            headers: const ['Date', 'Réf.', 'Catégorie', 'Intitulé', 'Établissement', 'Notes'],
            data: documents
                .map((d) => [d.docDate, d.referenceCode, d.category, d.title, d.schoolName, d.description])
                .toList(),
          ),
        ],
      ),
    );
    await Printing.layoutPdf(onLayout: (format) async => doc.save());
  }

  static Future<void> printSchedule({
    required String lang,
    required String yearLabel,
    required List<ScheduleSlot> slots,
    required List<SchoolClass> classes,
  }) async {
    final s = AppStrings.of(lang);
    final isRtl = lang == 'ar';
    const dayNames = ['', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
    final doc = pw.Document();
    doc.addPage(
      pw.MultiPage(
        pageFormat: PdfPageFormat.a4.landscape,
        textDirection: isRtl ? pw.TextDirection.rtl : pw.TextDirection.ltr,
        build: (ctx) => [
          pw.Text('\${s.schedulePdfTitle} — \$yearLabel', style: pw.TextStyle(fontSize: 15, fontWeight: pw.FontWeight.bold)),
          pw.SizedBox(height: 12),
          pw.TableHelper.fromTextArray(
            headers: const ['Jour', 'Horaire', 'Classe', 'Salle', 'Rappel', 'Notes'],
            data: slots.map((sl) {
              final clsMatches = classes.where((c) => c.id == sl.classId).toList();
              final cls = clsMatches.isEmpty ? null : clsMatches.first;
              return [
                dayNames[sl.dayOfWeek.clamp(1, 6)],
                '\${sl.startTime} - \${sl.endTime}',
                cls?.name ?? '-',
                sl.room,
                sl.reminderEnabled ? '\${sl.reminderMinutes} min' : '-',
                sl.notes,
              ];
            }).toList(),
          ),
        ],
      ),
    );
    await Printing.layoutPdf(onLayout: (format) async => doc.save());
  }
}
`;
}

function generateLoginScreenDart(): string {
  return `import 'package:flutter/material.dart';
import '../db/database_helper.dart';
import '../l10n/app_strings.dart';
import '../models/models.dart';

class LoginScreen extends StatefulWidget {
  final String lang;
  final ValueChanged<String> onLanguageChanged;
  final ValueChanged<TeacherAccount> onAuthenticated;

  const LoginScreen({
    super.key,
    required this.lang,
    required this.onLanguageChanged,
    required this.onAuthenticated,
  });

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _emailCtrl = TextEditingController(text: 'prof@carnetpro.local');
  final _passCtrl = TextEditingController(text: '123456');
  final _nameCtrl = TextEditingController();
  final _schoolCtrl = TextEditingController(text: 'Lycée Jean Moulin');
  bool _registerMode = false;
  String? _error;

  Future<void> _submit() async {
    setState(() => _error = null);
    if (_registerMode) {
      if (_nameCtrl.text.trim().isEmpty || _emailCtrl.text.trim().isEmpty || _passCtrl.text.length < 4) {
        setState(() => _error = 'Veuillez remplir tous les champs');
        return;
      }
      try {
        final t = await DatabaseHelper.instance.registerTeacher(
          _emailCtrl.text,
          _nameCtrl.text,
          _passCtrl.text,
          schoolName: _schoolCtrl.text,
        );
        widget.onAuthenticated(t);
      } catch (e) {
        setState(() => _error = e.toString());
      }
      return;
    }

    final teacher = await DatabaseHelper.instance.authenticateTeacher(_emailCtrl.text, _passCtrl.text);
    if (teacher == null) {
      setState(() => _error = 'Identifiants invalides');
      return;
    }
    widget.onAuthenticated(teacher);
  }

  Future<void> _quickDemo() async {
    final teacher = await DatabaseHelper.instance.authenticateTeacher('prof@carnetpro.local', '123456');
    if (teacher != null) {
      widget.onAuthenticated(teacher);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(widget.lang);
    return Scaffold(
      body: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 420),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text('CarnetPro', style: Theme.of(context).textTheme.headlineMedium?.copyWith(fontWeight: FontWeight.bold)),
                const SizedBox(height: 6),
                Text(_registerMode ? s.registerTitle : s.loginTitle),
                const SizedBox(height: 14),
                SegmentedButton<String>(
                  segments: const [
                    ButtonSegment(value: 'fr', label: Text('FR')),
                    ButtonSegment(value: 'ar', label: Text('العربية')),
                    ButtonSegment(value: 'en', label: Text('EN')),
                  ],
                  selected: {widget.lang},
                  onSelectionChanged: (sel) => widget.onLanguageChanged(sel.first),
                ),
                const SizedBox(height: 16),
                if (_registerMode) ...[
                  TextField(controller: _nameCtrl, decoration: InputDecoration(labelText: s.fullName, border: const OutlineInputBorder())),
                  const SizedBox(height: 10),
                  TextField(controller: _schoolCtrl, decoration: InputDecoration(labelText: s.schoolName, border: const OutlineInputBorder())),
                  const SizedBox(height: 10),
                ],
                TextField(controller: _emailCtrl, decoration: InputDecoration(labelText: s.email, border: const OutlineInputBorder())),
                const SizedBox(height: 10),
                TextField(controller: _passCtrl, obscureText: true, decoration: InputDecoration(labelText: s.password, border: const OutlineInputBorder())),
                if (_error != null) ...[
                  const SizedBox(height: 8),
                  Text(_error!, style: const TextStyle(color: Colors.red)),
                ],
                const SizedBox(height: 16),
                FilledButton(
                  onPressed: _submit,
                  child: Text(_registerMode ? s.registerBtn : s.signIn),
                ),
                const SizedBox(height: 8),
                OutlinedButton(
                  onPressed: _quickDemo,
                  child: Text(s.demoLoginBtn),
                ),
                TextButton(
                  onPressed: () => setState(() => _registerMode = !_registerMode),
                  child: Text(_registerMode ? s.loginTitle : s.registerTitle),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
`;
}

function generateDashboardScreenDart(): string {
  return `import 'package:flutter/material.dart';
import '../db/database_helper.dart';
import '../l10n/app_strings.dart';
import '../models/models.dart';
import '../utils/grade_calculator.dart';

class DashboardScreen extends StatefulWidget {
  final String lang;
  final String teacherName;
  final AcademicYear? activeYear;
  final List<Period> periods;
  final void Function(int tabIndex, {String? classId}) onNavigate;

  const DashboardScreen({
    super.key,
    required this.lang,
    required this.teacherName,
    required this.activeYear,
    required this.periods,
    required this.onNavigate,
  });

  @override
  State<DashboardScreen> createState() => _DashboardScreenState();
}

class _DashboardScreenState extends State<DashboardScreen> {
  String _periodId = '';
  List<SchoolClass> _classes = [];
  Map<String, List<Student>> _studentsByClass = {};
  Map<String, double?> _avgByClass = {};
  List<String> _alerts = [];
  List<ScheduleSlot> _slots = [];
  int _totalStudents = 0;
  double? _globalAvg;
  int _attendanceRate = 100;

  @override
  void initState() {
    super.initState();
    _periodId = widget.periods.isNotEmpty ? widget.periods.first.id : '';
    _load();
  }

  @override
  void didUpdateWidget(covariant DashboardScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.activeYear?.id != widget.activeYear?.id ||
        oldWidget.periods.length != widget.periods.length) {
      if (!widget.periods.any((p) => p.id == _periodId)) {
        _periodId = widget.periods.isNotEmpty ? widget.periods.first.id : '';
      }
      _load();
    }
  }

  Future<void> _load() async {
    if (widget.activeYear == null) return;
    final clsList = await DatabaseHelper.instance.getClassesForYear(widget.activeYear!.id);
    final slots = await DatabaseHelper.instance.getSchedulesForYear(widget.activeYear!.id);
    final allAtt = await DatabaseHelper.instance.getAttendanceForYear(widget.activeYear!.id);

    final stuMap = <String, List<Student>>{};
    final clsAvgMap = <String, double?>{};
    final allAvgs = <double>[];
    final alertList = <String>[];
    int totalStu = 0;

    for (final c in clsList) {
      final stus = await DatabaseHelper.instance.getStudentsForClass(c.id);
      stuMap[c.id] = stus;
      totalStu += stus.length;

      if (_periodId.isNotEmpty) {
        final grs = await DatabaseHelper.instance.getGradesForClassPeriod(c.id, _periodId);
        final cfg = await DatabaseHelper.instance.getEvalConfig(c.id, _periodId);
        final cAvgs = <double>[];
        for (final s in stus) {
          final matches = grs.where((g) => g.studentId == s.id).toList();
          final g = matches.isEmpty ? null : matches.first;
          final calc = GradeCalculator.compute(
            eval1: g?.eval1,
            eval2: g?.eval2,
            eval3: g?.eval3,
            eval4: g?.eval4,
            bonusPoints: g?.bonusPoints ?? 0,
            includeEval1: cfg.includeEval1,
            includeEval2: cfg.includeEval2,
            includeEval3: cfg.includeEval3,
          );
          if (calc.average != null) {
            cAvgs.add(calc.average!);
            allAvgs.add(calc.average!);
            if (calc.average! < 10) {
              alertList.add('\${s.lastName} \${s.firstName} (\${c.name}) · \${calc.average!.toStringAsFixed(2)}/20');
            }
          }
        }
        clsAvgMap[c.id] = cAvgs.isNotEmpty
            ? double.parse((cAvgs.reduce((a, b) => a + b) / cAvgs.length).toStringAsFixed(2))
            : null;
      }
    }

    final periodAtt = _periodId.isEmpty ? allAtt : allAtt.where((a) => a.periodId == _periodId).toList();
    final absCount = periodAtt.where((a) => a.status == 'absent').length;
    final attRate = periodAtt.isEmpty ? 100 : (((periodAtt.length - absCount) / periodAtt.length) * 100).round();

    if (mounted) {
      setState(() {
        _classes = clsList;
        _studentsByClass = stuMap;
        _avgByClass = clsAvgMap;
        _alerts = alertList;
        _slots = slots;
        _totalStudents = totalStu;
        _globalAvg = allAvgs.isNotEmpty
            ? double.parse((allAvgs.reduce((a, b) => a + b) / allAvgs.length).toStringAsFixed(2))
            : null;
        _attendanceRate = attRate;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(widget.lang);
    return ListView(
      padding: const EdgeInsets.all(14),
      children: [
        Text(s.navDashboard, style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.bold)),
        Text('\${widget.teacherName} · \${widget.activeYear?.label ?? ""}'),
        const SizedBox(height: 10),
        if (widget.periods.isNotEmpty)
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: widget.periods.map((p) {
                return Padding(
                  padding: const EdgeInsets.only(right: 6),
                  child: ChoiceChip(
                    label: Text(p.name),
                    selected: _periodId == p.id,
                    onSelected: (_) {
                      _periodId = p.id;
                      _load();
                    },
                  ),
                );
              }).toList(),
            ),
          ),
        const SizedBox(height: 12),
        GridView.count(
          crossAxisCount: 2,
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          childAspectRatio: 1.9,
          mainAxisSpacing: 8,
          crossAxisSpacing: 8,
          children: [
            _kpiCard('Élèves actifs', '\$_totalStudents'),
            _kpiCard(s.fieldAverage, _globalAvg != null ? '\${_globalAvg!.toStringAsFixed(2)}/20' : '—'),
            _kpiCard('Assiduité', '\$_attendanceRate%'),
            _kpiCard(s.navSchedule, '\${_slots.length} cours'),
          ],
        ),
        const SizedBox(height: 14),
        Text(s.navGrades, style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.bold)),
        const SizedBox(height: 6),
        for (final c in _classes)
          Card(
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text('\${c.name} · \${c.subject}', style: const TextStyle(fontWeight: FontWeight.bold)),
                      Text(_avgByClass[c.id] != null ? '\${_avgByClass[c.id]!.toStringAsFixed(2)}/20' : '—'),
                    ],
                  ),
                  Text('\${(_studentsByClass[c.id] ?? []).length} élèves · \${c.room}'),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      OutlinedButton.icon(
                        icon: const Icon(Icons.fact_check_outlined, size: 16),
                        label: Text(s.rollCallTab),
                        onPressed: () => widget.onNavigate(2, classId: c.id),
                      ),
                      const SizedBox(width: 8),
                      FilledButton.tonalIcon(
                        icon: const Icon(Icons.edit_note, size: 16),
                        label: Text(s.navGrades),
                        onPressed: () => widget.onNavigate(1, classId: c.id),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        if (_alerts.isNotEmpty) ...[
          const SizedBox(height: 12),
          Text('Points de vigilance', style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.bold)),
          for (final a in _alerts.take(6))
            ListTile(
              dense: true,
              leading: const Icon(Icons.warning_amber_rounded, color: Colors.orange),
              title: Text(a),
            ),
        ],
      ],
    );
  }

  Widget _kpiCard(String label, String value) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Text(label, style: const TextStyle(fontSize: 12, color: Colors.grey)),
            const SizedBox(height: 4),
            Text(value, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
          ],
        ),
      ),
    );
  }
}
`;
}

function generateGradesScreenDart(): string {
  return `import 'dart:convert';
import 'dart:io';
import 'package:excel/excel.dart' as xl;
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import '../db/database_helper.dart';
import '../l10n/app_strings.dart';
import '../models/models.dart';
import '../utils/grade_calculator.dart';
import '../utils/pdf_exporter.dart';

class GradesScreen extends StatefulWidget {
  final String lang;
  final String teacherName;
  final String schoolName;
  final AcademicYear? activeYear;
  final List<Period> periods;
  final String? initialClassId;
  final VoidCallback onDataChanged;

  const GradesScreen({
    super.key,
    required this.lang,
    required this.teacherName,
    required this.schoolName,
    required this.activeYear,
    required this.periods,
    this.initialClassId,
    required this.onDataChanged,
  });

  @override
  State<GradesScreen> createState() => _GradesScreenState();
}

class _GradesScreenState extends State<GradesScreen> {
  List<SchoolClass> _classes = [];
  List<SchoolClass> _allClasses = [];
  String _selectedClassId = '';
  String _selectedPeriodId = '';
  String _selectedEval = 'eval1';
  bool _verticalView = true;
  String _search = '';
  String _filterMode = 'all'; // all, passing, failing, repeaters
  String _sortMode = 'name_asc'; // name_asc, avg_desc, bonus_desc, matricule
  List<Student> _students = [];
  Map<String, GradeRecord> _gradeByStudent = {};
  EvalConfig _config = EvalConfig(id: '', classId: '', periodId: '');

  @override
  void initState() {
    super.initState();
    if (widget.initialClassId != null) _selectedClassId = widget.initialClassId!;
    _loadClasses();
  }

  @override
  void didUpdateWidget(covariant GradesScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.initialClassId != null && widget.initialClassId != oldWidget.initialClassId) {
      _selectedClassId = widget.initialClassId!;
    }
    if (oldWidget.activeYear?.id != widget.activeYear?.id ||
        oldWidget.periods.length != widget.periods.length) {
      _loadClasses();
    }
  }

  Future<void> _loadClasses() async {
    if (widget.activeYear == null) return;
    final clsList = await DatabaseHelper.instance.getClassesForYear(widget.activeYear!.id);
    final allCls = await DatabaseHelper.instance.getAllClasses();
    final cid = clsList.any((c) => c.id == _selectedClassId)
        ? _selectedClassId
        : (clsList.isNotEmpty ? clsList.first.id : '');
    final pid = widget.periods.any((p) => p.id == _selectedPeriodId)
        ? _selectedPeriodId
        : (widget.periods.isNotEmpty ? widget.periods.first.id : '');
    if (mounted) {
      setState(() {
        _classes = clsList;
        _allClasses = allCls;
        _selectedClassId = cid;
        _selectedPeriodId = pid;
      });
    }
    await _loadRosterAndGrades();
  }

  Future<void> _loadRosterAndGrades() async {
    if (_selectedClassId.isEmpty || _selectedPeriodId.isEmpty) {
      if (mounted) setState(() => _students = []);
      return;
    }
    final stu = await DatabaseHelper.instance.getStudentsForClass(_selectedClassId);
    final grs = await DatabaseHelper.instance.getGradesForClassPeriod(_selectedClassId, _selectedPeriodId);
    final cfg = await DatabaseHelper.instance.getEvalConfig(_selectedClassId, _selectedPeriodId);
    if (mounted) {
      setState(() {
        _students = stu;
        _gradeByStudent = {for (final g in grs) g.studentId: g};
        _config = cfg;
      });
    }
  }

  double? _calcAvg(Student stu) {
    final gr = _gradeByStudent[stu.id];
    return GradeCalculator.compute(
      eval1: gr?.eval1,
      eval2: gr?.eval2,
      eval3: gr?.eval3,
      eval4: gr?.eval4,
      bonusPoints: gr?.bonusPoints ?? 0,
      includeEval1: _config.includeEval1,
      includeEval2: _config.includeEval2,
      includeEval3: _config.includeEval3,
    ).average;
  }

  List<Student> get _visibleStudents {
    final q = _search.trim().toLowerCase();
    final filtered = _students.where((stu) {
      if (q.isNotEmpty &&
          !'\${stu.lastName} \${stu.firstName} \${stu.matricule}'.toLowerCase().contains(q)) {
        return false;
      }
      final avg = _calcAvg(stu);
      if (_filterMode == 'passing') return avg != null && avg >= 10;
      if (_filterMode == 'failing') return avg != null && avg < 10;
      if (_filterMode == 'repeaters') return stu.isRepeater;
      return true;
    }).toList();

    filtered.sort((a, b) {
      if (_sortMode == 'avg_desc') return (_calcAvg(b) ?? -1).compareTo(_calcAvg(a) ?? -1);
      if (_sortMode == 'bonus_desc') {
        return (_gradeByStudent[b.id]?.bonusPoints ?? 0).compareTo(_gradeByStudent[a.id]?.bonusPoints ?? 0);
      }
      if (_sortMode == 'matricule') return a.matricule.compareTo(b.matricule);
      return '\${a.lastName} \${a.firstName}'.compareTo('\${b.lastName} \${b.firstName}');
    });
    return filtered;
  }

  Future<void> _saveGradeValue(Student stu, String evalField, String raw) async {
    final prev = _gradeByStudent[stu.id] ??
        GradeRecord(id: '', studentId: stu.id, classId: _selectedClassId, periodId: _selectedPeriodId);
    final val = raw.trim().isEmpty ? null : double.tryParse(raw.replaceAll(',', '.'));
    final next = GradeRecord(
      id: prev.id,
      studentId: stu.id,
      classId: _selectedClassId,
      periodId: _selectedPeriodId,
      eval1: evalField == 'eval1' ? val : prev.eval1,
      eval2: evalField == 'eval2' ? val : prev.eval2,
      eval3: evalField == 'eval3' ? val : prev.eval3,
      eval4: evalField == 'eval4' ? val : prev.eval4,
      bonusPoints: evalField == 'bonus' ? (val ?? 0) : prev.bonusPoints,
      appreciation: prev.appreciation,
    );
    await DatabaseHelper.instance.upsertGrade(next);
    await _loadRosterAndGrades();
  }

  Future<void> _adjustBonus(Student stu, double delta) async {
    final prev = _gradeByStudent[stu.id] ??
        GradeRecord(id: '', studentId: stu.id, classId: _selectedClassId, periodId: _selectedPeriodId);
    await DatabaseHelper.instance.upsertGrade(
      GradeRecord(
        id: prev.id,
        studentId: stu.id,
        classId: _selectedClassId,
        periodId: _selectedPeriodId,
        eval1: prev.eval1,
        eval2: prev.eval2,
        eval3: prev.eval3,
        eval4: prev.eval4,
        bonusPoints: prev.bonusPoints + delta,
        appreciation: prev.appreciation,
      ),
    );
    await _loadRosterAndGrades();
  }

  Future<void> _openClassDialog({SchoolClass? editing}) async {
    if (widget.activeYear == null) return;
    final s = AppStrings.of(widget.lang);
    final nameCtrl = TextEditingController(text: editing?.name ?? '');
    final subCtrl = TextEditingController(text: editing?.subject ?? '');
    final roomCtrl = TextEditingController(text: editing?.room ?? '');

    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(editing == null ? 'Nouvelle classe' : 'Modifier classe'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(controller: nameCtrl, decoration: const InputDecoration(labelText: 'Nom *')),
            TextField(controller: subCtrl, decoration: const InputDecoration(labelText: 'Matière *')),
            TextField(controller: roomCtrl, decoration: const InputDecoration(labelText: 'Salle')),
          ],
        ),
        actions: [
          if (editing != null)
            TextButton(
              style: TextButton.styleFrom(foregroundColor: Colors.red),
              onPressed: () async {
                await DatabaseHelper.instance.deleteClass(editing.id);
                if (ctx.mounted) Navigator.pop(ctx);
                widget.onDataChanged();
                await _loadClasses();
              },
              child: Text(s.deleteBtn),
            ),
          TextButton(onPressed: () => Navigator.pop(ctx), child: Text(s.cancelBtn)),
          FilledButton(
            onPressed: () async {
              if (nameCtrl.text.trim().isEmpty || subCtrl.text.trim().isEmpty) return;
              await DatabaseHelper.instance.upsertClass(
                SchoolClass(
                  id: editing?.id ?? '',
                  yearId: widget.activeYear!.id,
                  name: nameCtrl.text.trim(),
                  subject: subCtrl.text.trim(),
                  room: roomCtrl.text.trim(),
                  color: editing?.color ?? '#2563EB',
                ),
              );
              if (ctx.mounted) Navigator.pop(ctx);
              widget.onDataChanged();
              await _loadClasses();
            },
            child: Text(s.saveBtn),
          ),
        ],
      ),
    );
  }

  Future<void> _openStudentDialog({Student? editing}) async {
    if (_selectedClassId.isEmpty) return;
    final s = AppStrings.of(widget.lang);
    final lastCtrl = TextEditingController(text: editing?.lastName ?? '');
    final firstCtrl = TextEditingController(text: editing?.firstName ?? '');
    final matCtrl = TextEditingController(text: editing?.matricule ?? '');
    final contactCtrl = TextEditingController(text: editing?.parentContact ?? '');
    bool isRep = editing?.isRepeater ?? false;

    await showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDState) => AlertDialog(
          title: Text(editing == null ? 'Ajouter élève' : 'Fiche élève'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(controller: lastCtrl, decoration: const InputDecoration(labelText: 'Nom *')),
                TextField(controller: firstCtrl, decoration: const InputDecoration(labelText: 'Prénom *')),
                CheckboxListTile(
                  value: isRep,
                  title: Text(s.repeaterLabel),
                  contentPadding: EdgeInsets.zero,
                  onChanged: (v) => setDState(() => isRep = v ?? false),
                ),
                TextField(controller: matCtrl, decoration: InputDecoration(labelText: s.fieldMatricule)),
                TextField(controller: contactCtrl, decoration: const InputDecoration(labelText: 'Contact parent')),
              ],
            ),
          ),
          actions: [
            if (editing != null)
              TextButton(
                style: TextButton.styleFrom(foregroundColor: Colors.red),
                onPressed: () async {
                  await DatabaseHelper.instance.deleteStudent(editing.id);
                  if (ctx.mounted) Navigator.pop(ctx);
                  await _loadRosterAndGrades();
                },
                child: Text(s.deleteBtn),
              ),
            TextButton(onPressed: () => Navigator.pop(ctx), child: Text(s.cancelBtn)),
            FilledButton(
              onPressed: () async {
                if (lastCtrl.text.trim().isEmpty || firstCtrl.text.trim().isEmpty) return;
                final mat = matCtrl.text.trim().isEmpty
                    ? '2026-\${(_students.length + 1).toString().padLeft(3, "0")}'
                    : matCtrl.text.trim();
                await DatabaseHelper.instance.upsertStudent(
                  Student(
                    id: editing?.id ?? '',
                    classId: _selectedClassId,
                    matricule: mat,
                    firstName: firstCtrl.text.trim(),
                    lastName: lastCtrl.text.trim(),
                    parentContact: contactCtrl.text.trim(),
                    isRepeater: isRep,
                  ),
                );
                if (ctx.mounted) Navigator.pop(ctx);
                await _loadRosterAndGrades();
              },
              child: Text(s.saveBtn),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _moveStudentDialog(Student stu) async {
    final s = AppStrings.of(widget.lang);
    final targets = _allClasses.where((c) => c.id != stu.classId).toList();
    if (targets.isEmpty) return;
    String targetId = targets.first.id;
    bool preserve = true;

    await showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDState) => AlertDialog(
          title: Text('Déplacer \${stu.lastName} \${stu.firstName}'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              DropdownButtonFormField<String>(
                value: targetId,
                items: targets.map((c) => DropdownMenuItem(value: c.id, child: Text(c.name))).toList(),
                onChanged: (v) => setDState(() => targetId = v ?? targetId),
              ),
              CheckboxListTile(
                value: preserve,
                contentPadding: EdgeInsets.zero,
                title: const Text('Conserver notes & absences'),
                onChanged: (v) => setDState(() => preserve = v ?? true),
              ),
            ],
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: Text(s.cancelBtn)),
            FilledButton(
              onPressed: () async {
                await DatabaseHelper.instance.moveStudentToClass(stu.id, targetId, preserveData: preserve);
                if (ctx.mounted) Navigator.pop(ctx);
                await _loadRosterAndGrades();
              },
              child: const Text('Déplacer'),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _importExcelOrCsv() async {
    if (_selectedClassId.isEmpty) return;
    final res = await FilePicker.platform.pickFiles(
      type: FileType.custom,
      allowedExtensions: ['xlsx', 'csv'],
    );
    final path = res?.files.single.path;
    if (path == null) return;
    int imported = 0;
    if (path.toLowerCase().endsWith('.csv')) {
      final lines = const LineSplitter().convert(await File(path).readAsString());
      for (int i = 1; i < lines.length; i++) {
        final cols = lines[i].split(RegExp(r'[;,]'));
        if (cols.length >= 2 && cols[0].trim().isNotEmpty) {
          await DatabaseHelper.instance.upsertStudent(
            Student(
              id: '',
              classId: _selectedClassId,
              matricule: cols.length > 2 ? cols[2].trim() : 'IMP-\$i',
              lastName: cols[0].trim(),
              firstName: cols[1].trim(),
            ),
          );
          imported++;
        }
      }
    } else {
      final bytes = await File(path).readAsBytes();
      final book = xl.Excel.decodeBytes(bytes);
      for (final table in book.tables.values) {
        for (int i = 1; i < table.rows.length; i++) {
          final r = table.rows[i];
          final last = r.isNotEmpty ? (r[0]?.value?.toString().trim() ?? '') : '';
          final first = r.length > 1 ? (r[1]?.value?.toString().trim() ?? '') : '';
          if (last.isNotEmpty && first.isNotEmpty) {
            await DatabaseHelper.instance.upsertStudent(
              Student(
                id: '',
                classId: _selectedClassId,
                matricule: r.length > 2 ? (r[2]?.value?.toString().trim() ?? 'IMP-\$i') : 'IMP-\$i',
                lastName: last,
                firstName: first,
              ),
            );
            imported++;
          }
        }
        break;
      }
    }
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('\$imported élève(s) importé(s)')));
      await _loadRosterAndGrades();
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(widget.lang);
    SchoolClass? currentClass;
    for (final c in _classes) {
      if (c.id == _selectedClassId) {
        currentClass = c;
        break;
      }
    }
    final list = _visibleStudents;

    return Padding(
      padding: const EdgeInsets.all(12),
      child: Column(
        children: [
          Row(
            children: [
              Expanded(
                child: DropdownButtonFormField<String>(
                  value: _selectedClassId.isEmpty ? null : _selectedClassId,
                  decoration: InputDecoration(labelText: s.fieldClass, isDense: true),
                  items: _classes.map((c) => DropdownMenuItem(value: c.id, child: Text(c.name))).toList(),
                  onChanged: (v) async {
                    setState(() => _selectedClassId = v ?? '');
                    await _loadRosterAndGrades();
                  },
                ),
              ),
              IconButton(
                icon: const Icon(Icons.add_box_outlined),
                onPressed: () => _openClassDialog(),
              ),
              if (currentClass != null)
                IconButton(
                  icon: const Icon(Icons.edit_outlined),
                  onPressed: () => _openClassDialog(editing: currentClass),
                ),
              Expanded(
                child: DropdownButtonFormField<String>(
                  value: _selectedPeriodId.isEmpty ? null : _selectedPeriodId,
                  decoration: const InputDecoration(labelText: 'Période', isDense: true),
                  items: widget.periods.map((p) => DropdownMenuItem(value: p.id, child: Text(p.name))).toList(),
                  onChanged: (v) async {
                    setState(() => _selectedPeriodId = v ?? '');
                    await _loadRosterAndGrades();
                  },
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                FilledButton.tonalIcon(
                  onPressed: () => _openStudentDialog(),
                  icon: const Icon(Icons.person_add_alt_1, size: 16),
                  label: Text(s.addBtn),
                ),
                const SizedBox(width: 6),
                OutlinedButton.icon(
                  onPressed: _importExcelOrCsv,
                  icon: const Icon(Icons.upload_file, size: 16),
                  label: const Text('Excel/CSV'),
                ),
                const SizedBox(width: 6),
                SegmentedButton<bool>(
                  segments: const [
                    ButtonSegment(value: true, label: Text('Liste')),
                    ButtonSegment(value: false, label: Text('4 Évals')),
                  ],
                  selected: {_verticalView},
                  onSelectionChanged: (sel) => setState(() => _verticalView = sel.first),
                ),
                const SizedBox(width: 6),
                if (currentClass != null)
                  OutlinedButton.icon(
                    icon: const Icon(Icons.picture_as_pdf_outlined, size: 16),
                    label: const Text('PDF'),
                    onPressed: () {
                      final pName = widget.periods.where((p) => p.id == _selectedPeriodId).map((p) => p.name).join();
                      final rows = list.map((stu) {
                        final gr = _gradeByStudent[stu.id];
                        final avg = _calcAvg(stu);
                        return [
                          stu.matricule,
                          '\${stu.lastName} \${stu.firstName}',
                          stu.isRepeater ? 'Oui' : 'Non',
                          gr?.eval1?.toStringAsFixed(2) ?? '-',
                          gr?.eval2?.toStringAsFixed(2) ?? '-',
                          gr?.eval3?.toStringAsFixed(2) ?? '-',
                          '\${gr?.bonusPoints ?? 0}',
                          gr?.eval4?.toStringAsFixed(2) ?? '-',
                          avg?.toStringAsFixed(2) ?? '-',
                        ];
                      }).toList();
                      PdfExporter.printClassGradesList(
                        lang: widget.lang,
                        cls: currentClass!,
                        periodName: pName,
                        rows: rows,
                      );
                    },
                  ),
              ],
            ),
          ),
          const SizedBox(height: 6),
          Row(
            children: [
              Expanded(
                child: TextField(
                  decoration: const InputDecoration(
                    prefixIcon: Icon(Icons.search, size: 18),
                    hintText: 'Rechercher...',
                    isDense: true,
                    border: OutlineInputBorder(),
                  ),
                  onChanged: (v) => setState(() => _search = v),
                ),
              ),
              const SizedBox(width: 6),
              DropdownButton<String>(
                value: _filterMode,
                items: const [
                  DropdownMenuItem(value: 'all', child: Text('Tous')),
                  DropdownMenuItem(value: 'passing', child: Text('≥ 10')),
                  DropdownMenuItem(value: 'failing', child: Text('< 10')),
                  DropdownMenuItem(value: 'repeaters', child: Text('Redoublants')),
                ],
                onChanged: (v) => setState(() => _filterMode = v ?? 'all'),
              ),
              const SizedBox(width: 4),
              DropdownButton<String>(
                value: _sortMode,
                items: const [
                  DropdownMenuItem(value: 'name_asc', child: Text('A→Z')),
                  DropdownMenuItem(value: 'avg_desc', child: Text('Moy ↓')),
                  DropdownMenuItem(value: 'bonus_desc', child: Text('+/- ↓')),
                  DropdownMenuItem(value: 'matricule', child: Text('ID')),
                ],
                onChanged: (v) => setState(() => _sortMode = v ?? 'name_asc'),
              ),
            ],
          ),
          const SizedBox(height: 6),
          Wrap(
            spacing: 6,
            children: [
              FilterChip(
                label: Text(s.fieldEval1),
                selected: _config.includeEval1,
                onSelected: (v) async {
                  await DatabaseHelper.instance.saveEvalConfig(
                    EvalConfig(
                      id: _config.id,
                      classId: _selectedClassId,
                      periodId: _selectedPeriodId,
                      includeEval1: v,
                      includeEval2: _config.includeEval2,
                      includeEval3: _config.includeEval3,
                    ),
                  );
                  await _loadRosterAndGrades();
                },
              ),
              FilterChip(
                label: Text(s.fieldEval2),
                selected: _config.includeEval2,
                onSelected: (v) async {
                  await DatabaseHelper.instance.saveEvalConfig(
                    EvalConfig(
                      id: _config.id,
                      classId: _selectedClassId,
                      periodId: _selectedPeriodId,
                      includeEval1: _config.includeEval1,
                      includeEval2: v,
                      includeEval3: _config.includeEval3,
                    ),
                  );
                  await _loadRosterAndGrades();
                },
              ),
              FilterChip(
                label: Text(s.fieldEval3),
                selected: _config.includeEval3,
                onSelected: (v) async {
                  await DatabaseHelper.instance.saveEvalConfig(
                    EvalConfig(
                      id: _config.id,
                      classId: _selectedClassId,
                      periodId: _selectedPeriodId,
                      includeEval1: _config.includeEval1,
                      includeEval2: _config.includeEval2,
                      includeEval3: v,
                    ),
                  );
                  await _loadRosterAndGrades();
                },
              ),
            ],
          ),
          if (_verticalView) ...[
            const SizedBox(height: 6),
            DropdownButtonFormField<String>(
              value: _selectedEval,
              decoration: const InputDecoration(labelText: 'Choix éval (toute la liste)', isDense: true),
              items: [
                DropdownMenuItem(value: 'eval1', child: Text(s.fieldEval1)),
                DropdownMenuItem(value: 'eval2', child: Text(s.fieldEval2)),
                DropdownMenuItem(value: 'eval3', child: Text(s.fieldEval3)),
                DropdownMenuItem(value: 'eval4', child: Text('\${s.fieldEval4} (×2)')),
                DropdownMenuItem(value: 'bonus', child: Text(s.fieldBonus)),
              ],
              onChanged: (v) => setState(() => _selectedEval = v ?? 'eval1'),
            ),
          ],
          const SizedBox(height: 6),
          Expanded(
            child: ListView.separated(
              itemCount: list.length,
              separatorBuilder: (_, __) => const Divider(height: 1),
              itemBuilder: (ctx, idx) {
                final stu = list[idx];
                final gr = _gradeByStudent[stu.id];
                final avg = _calcAvg(stu);

                if (!_verticalView) {
                  return Card(
                    child: Padding(
                      padding: const EdgeInsets.all(10),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Checkbox(
                                value: stu.isRepeater,
                                onChanged: (v) async {
                                  await DatabaseHelper.instance.toggleStudentRepeater(stu.id, v ?? false);
                                  await _loadRosterAndGrades();
                                },
                              ),
                              Expanded(
                                child: Text(
                                  '\${stu.lastName} \${stu.firstName}\${stu.isRepeater ? " (\${s.repeaterLabel})" : ""}',
                                  style: const TextStyle(fontWeight: FontWeight.bold),
                                ),
                              ),
                              Text(avg != null ? '\${avg.toStringAsFixed(2)}/20' : '—',
                                  style: const TextStyle(fontWeight: FontWeight.bold)),
                            ],
                          ),
                          const SizedBox(height: 6),
                          Row(
                            children: [
                              _miniGradeField(stu, 'eval1', 'É1', gr?.eval1),
                              const SizedBox(width: 6),
                              _miniGradeField(stu, 'eval2', 'É2', gr?.eval2),
                              const SizedBox(width: 6),
                              _miniGradeField(stu, 'eval3', 'É3', gr?.eval3),
                              const SizedBox(width: 6),
                              _miniGradeField(stu, 'eval4', 'É4', gr?.eval4),
                            ],
                          ),
                          const SizedBox(height: 6),
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Row(
                                children: [
                                  IconButton(onPressed: () => _adjustBonus(stu, -0.5), icon: const Icon(Icons.remove_circle_outline, size: 18)),
                                  Text('\${(gr?.bonusPoints ?? 0) >= 0 ? "+" : ""}\${gr?.bonusPoints ?? 0}'),
                                  IconButton(onPressed: () => _adjustBonus(stu, 0.5), icon: const Icon(Icons.add_circle_outline, size: 18)),
                                ],
                              ),
                              Row(
                                children: [
                                  IconButton(icon: const Icon(Icons.swap_horiz, size: 18), onPressed: () => _moveStudentDialog(stu)),
                                  IconButton(icon: const Icon(Icons.edit_outlined, size: 18), onPressed: () => _openStudentDialog(editing: stu)),
                                  if (currentClass != null)
                                    IconButton(
                                      icon: const Icon(Icons.picture_as_pdf_outlined, size: 18),
                                      onPressed: () => PdfExporter.printStudentBulletin(
                                        lang: widget.lang,
                                        schoolName: widget.schoolName,
                                        teacherName: widget.teacherName,
                                        student: stu,
                                        cls: currentClass!,
                                        grade: gr,
                                        config: _config,
                                      ),
                                    ),
                                ],
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  );
                }

                final currentVal = switch (_selectedEval) {
                  'eval1' => gr?.eval1?.toString() ?? '',
                  'eval2' => gr?.eval2?.toString() ?? '',
                  'eval3' => gr?.eval3?.toString() ?? '',
                  'eval4' => gr?.eval4?.toString() ?? '',
                  _ => gr?.bonusPoints.toString() ?? '0',
                };
                return ListTile(
                  leading: Checkbox(
                    value: stu.isRepeater,
                    onChanged: (v) async {
                      await DatabaseHelper.instance.toggleStudentRepeater(stu.id, v ?? false);
                      await _loadRosterAndGrades();
                    },
                  ),
                  title: Text(
                    '\${stu.lastName} \${stu.firstName}\${stu.isRepeater ? " · \${s.repeaterLabel}" : ""}',
                    style: const TextStyle(fontWeight: FontWeight.w600),
                  ),
                  subtitle: Text('\${s.averageLabel}: \${avg?.toStringAsFixed(2) ?? "—"}'),
                  trailing: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      SizedBox(
                        width: 68,
                        child: TextFormField(
                          key: ValueKey('\${stu.id}_\${_selectedEval}_\${currentVal}'),
                          initialValue: currentVal,
                          keyboardType: const TextInputType.numberWithOptions(decimal: true, signed: true),
                          textAlign: TextAlign.center,
                          decoration: const InputDecoration(isDense: true, border: OutlineInputBorder()),
                          onFieldSubmitted: (v) => _saveGradeValue(stu, _selectedEval, v),
                        ),
                      ),
                      IconButton(
                        icon: const Icon(Icons.edit_outlined, size: 18),
                        onPressed: () => _openStudentDialog(editing: stu),
                      ),
                    ],
                  ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }

  Widget _miniGradeField(Student stu, String field, String label, double? val) {
    final txt = val?.toString() ?? '';
    return Expanded(
      child: TextFormField(
        key: ValueKey('\${stu.id}_\${field}_\${txt}'),
        initialValue: txt,
        keyboardType: const TextInputType.numberWithOptions(decimal: true),
        decoration: InputDecoration(labelText: label, isDense: true, border: const OutlineInputBorder()),
        onFieldSubmitted: (v) => _saveGradeValue(stu, field, v),
      ),
    );
  }
}
`;
}

function generateAttendanceScreenDart(): string {
  return `import 'package:flutter/material.dart';
import '../db/database_helper.dart';
import '../l10n/app_strings.dart';
import '../models/models.dart';
import '../utils/pdf_exporter.dart';

class AttendanceScreen extends StatefulWidget {
  final String lang;
  final TeacherAccount teacher;
  final String teacherName;
  final AcademicYear? activeYear;
  final List<Period> periods;
  final String? initialClassId;
  final VoidCallback onDataChanged;

  const AttendanceScreen({
    super.key,
    required this.lang,
    required this.teacher,
    required this.teacherName,
    required this.activeYear,
    required this.periods,
    this.initialClassId,
    required this.onDataChanged,
  });

  @override
  State<AttendanceScreen> createState() => _AttendanceScreenState();
}

class _AttendanceScreenState extends State<AttendanceScreen> with SingleTickerProviderStateMixin {
  late TabController _tabCtrl;
  List<SchoolClass> _classes = [];
  String _selectedClassId = '';
  String _selectedPeriodId = '';
  String _selectedDate = DateTime.now().toIso8601String().substring(0, 10);
  List<Student> _students = [];
  List<AttendanceRecord> _allAttendance = [];
  Map<String, String> _statusByStudent = {};
  List<TeacherAbsence> _teacherAbsences = [];
  String _historyStatusFilter = 'all';

  @override
  void initState() {
    super.initState();
    _tabCtrl = TabController(length: 3, vsync: this);
    if (widget.initialClassId != null) _selectedClassId = widget.initialClassId!;
    _loadData();
  }

  @override
  void didUpdateWidget(covariant AttendanceScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.initialClassId != null && widget.initialClassId != oldWidget.initialClassId) {
      _selectedClassId = widget.initialClassId!;
    }
    if (oldWidget.activeYear?.id != widget.activeYear?.id) _loadData();
  }

  Future<void> _loadData() async {
    if (widget.activeYear == null) return;
    final clsList = await DatabaseHelper.instance.getClassesForYear(widget.activeYear!.id);
    final cid = clsList.any((c) => c.id == _selectedClassId)
        ? _selectedClassId
        : (clsList.isNotEmpty ? clsList.first.id : '');
    final pid = widget.periods.any((p) => p.id == _selectedPeriodId)
        ? _selectedPeriodId
        : (widget.periods.isNotEmpty ? widget.periods.first.id : '');
    final tAbs = await DatabaseHelper.instance.getTeacherAbsences(widget.activeYear!.id);
    setState(() {
      _classes = clsList;
      _selectedClassId = cid;
      _selectedPeriodId = pid;
      _teacherAbsences = tAbs;
    });
    await _loadStudentsAttendance();
  }

  Future<void> _loadStudentsAttendance() async {
    if (_selectedClassId.isEmpty || _selectedPeriodId.isEmpty) return;
    final stu = await DatabaseHelper.instance.getStudentsForClass(_selectedClassId);
    final recs = await DatabaseHelper.instance.getAttendanceForClassPeriod(_selectedClassId, _selectedPeriodId);
    final map = <String, String>{};
    for (final r in recs) {
      if (r.date == _selectedDate) map[r.studentId] = r.status;
    }
    if (mounted) {
      setState(() {
        _students = stu;
        _allAttendance = recs;
        _statusByStudent = map;
      });
    }
  }

  Future<void> _mark(Student stu, String status) async {
    if (_selectedPeriodId.isEmpty) return;
    await DatabaseHelper.instance.upsertAttendance(
      AttendanceRecord(
        id: 'att_\${stu.id}_\${_selectedDate}',
        studentId: stu.id,
        classId: _selectedClassId,
        periodId: _selectedPeriodId,
        date: _selectedDate,
        status: status,
        justified: false,
      ),
    );
    await _loadStudentsAttendance();
  }

  Future<void> _markAllPresent() async {
    for (final stu in _students) {
      await _mark(stu, 'present');
    }
  }

  Future<void> _openTeacherAbsenceDialog({TeacherAbsence? editing}) async {
    if (widget.activeYear == null) return;
    final s = AppStrings.of(widget.lang);
    final dateCtrl = TextEditingController(text: editing?.date ?? DateTime.now().toIso8601String().substring(0, 10));
    final endCtrl = TextEditingController(text: editing?.endDate ?? '');
    final hoursCtrl = TextEditingController(text: (editing?.hoursMissed ?? 2).toString());
    final reasonCtrl = TextEditingController(text: editing?.reason ?? '');
    final replaceCtrl = TextEditingController(text: editing?.replacementNote ?? '');
    String clsId = editing?.classId ?? '';
    bool justified = editing?.justified ?? false;

    await showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDState) => AlertDialog(
          title: Text(editing == null ? s.addAbsenceBtn : s.editBtn),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(controller: dateCtrl, decoration: const InputDecoration(labelText: 'Date début *')),
                TextField(controller: endCtrl, decoration: const InputDecoration(labelText: 'Date fin')),
                TextField(controller: hoursCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Heures')),
                DropdownButtonFormField<String>(
                  value: clsId,
                  items: [
                    const DropdownMenuItem(value: '', child: Text('Toutes les classes')),
                    ..._classes.map((c) => DropdownMenuItem(value: c.id, child: Text(c.name))),
                  ],
                  onChanged: (v) => setDState(() => clsId = v ?? ''),
                ),
                TextField(controller: reasonCtrl, decoration: const InputDecoration(labelText: 'Motif *')),
                TextField(controller: replaceCtrl, decoration: const InputDecoration(labelText: 'Rattrapage')),
                SwitchListTile(
                  value: justified,
                  title: const Text('Justifié'),
                  contentPadding: EdgeInsets.zero,
                  onChanged: (v) => setDState(() => justified = v),
                ),
              ],
            ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: Text(s.cancelBtn)),
            FilledButton(
              onPressed: () async {
                if (reasonCtrl.text.trim().isEmpty) return;
                await DatabaseHelper.instance.upsertTeacherAbsence(
                  TeacherAbsence(
                    id: editing?.id ?? '',
                    teacherId: widget.teacher.id,
                    yearId: widget.activeYear!.id,
                    date: dateCtrl.text.trim(),
                    endDate: endCtrl.text.trim(),
                    hoursMissed: double.tryParse(hoursCtrl.text) ?? 2,
                    classId: clsId,
                    reason: reasonCtrl.text.trim(),
                    justified: justified,
                    replacementNote: replaceCtrl.text.trim(),
                  ),
                );
                await _loadData();
                if (ctx.mounted) Navigator.pop(ctx);
              },
              child: Text(s.saveBtn),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(widget.lang);
    final stuMap = {for (final st in _students) st.id: st};
    final filteredHistory = _allAttendance.where((a) {
      if (_historyStatusFilter == 'all') return true;
      return a.status == _historyStatusFilter;
    }).toList();

    return Column(
      children: [
        TabBar(
          controller: _tabCtrl,
          tabs: [
            Tab(text: s.rollCallTab),
            Tab(text: s.historyTab),
            Tab(text: s.teacherAbsencesTab),
          ],
        ),
        Expanded(
          child: TabBarView(
            controller: _tabCtrl,
            children: [
              // Tab 1: Roll call with ONLY green ✓ and red ✗ icons in front of student names
              Column(
                children: [
                  Padding(
                    padding: const EdgeInsets.all(10),
                    child: Column(
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: DropdownButtonFormField<String>(
                                value: _selectedClassId.isEmpty ? null : _selectedClassId,
                                decoration: InputDecoration(labelText: s.fieldClass, isDense: true),
                                items: _classes.map((c) => DropdownMenuItem(value: c.id, child: Text(c.name))).toList(),
                                onChanged: (v) async {
                                  setState(() => _selectedClassId = v ?? '');
                                  await _loadStudentsAttendance();
                                },
                              ),
                            ),
                            const SizedBox(width: 8),
                            OutlinedButton.icon(
                              icon: const Icon(Icons.calendar_today, size: 16),
                              label: Text(_selectedDate),
                              onPressed: () async {
                                final picked = await showDatePicker(
                                  context: context,
                                  initialDate: DateTime.tryParse(_selectedDate) ?? DateTime.now(),
                                  firstDate: DateTime(2020),
                                  lastDate: DateTime(2035),
                                );
                                if (picked != null) {
                                  setState(() => _selectedDate = picked.toIso8601String().substring(0, 10));
                                  await _loadStudentsAttendance();
                                }
                              },
                            ),
                          ],
                        ),
                        const SizedBox(height: 6),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.end,
                          children: [
                            FilledButton.tonalIcon(
                              onPressed: _markAllPresent,
                              icon: const Icon(Icons.done_all, size: 16),
                              label: const Text('Tout marquer (✓)'),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                  Expanded(
                    child: ListView.separated(
                      itemCount: _students.length,
                      separatorBuilder: (_, __) => const Divider(height: 1),
                      itemBuilder: (ctx, idx) {
                        final stu = _students[idx];
                        final st = _statusByStudent[stu.id];
                        return ListTile(
                          leading: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              IconButton(
                                icon: Icon(Icons.check, color: st == 'present' ? Colors.white : Colors.green),
                                style: IconButton.styleFrom(
                                  backgroundColor: st == 'present' ? Colors.green : Colors.green.shade50,
                                ),
                                onPressed: () => _mark(stu, 'present'),
                              ),
                              const SizedBox(width: 6),
                              IconButton(
                                icon: Icon(Icons.close, color: st == 'absent' ? Colors.white : Colors.red),
                                style: IconButton.styleFrom(
                                  backgroundColor: st == 'absent' ? Colors.red : Colors.red.shade50,
                                ),
                                onPressed: () => _mark(stu, 'absent'),
                              ),
                            ],
                          ),
                          title: Text('\${stu.lastName} \${stu.firstName}\${stu.isRepeater ? " · \${s.repeaterLabel}" : ""}'),
                          subtitle: Text(stu.matricule),
                        );
                      },
                    ),
                  ),
                ],
              ),
              // Tab 2: Student Attendance History + PDF
              Column(
                children: [
                  Padding(
                    padding: const EdgeInsets.all(10),
                    child: Row(
                      children: [
                        Expanded(
                          child: DropdownButtonFormField<String>(
                            value: _historyStatusFilter,
                            isDense: true,
                            items: const [
                              DropdownMenuItem(value: 'all', child: Text('Tous statuts')),
                              DropdownMenuItem(value: 'absent', child: Text('Absents')),
                              DropdownMenuItem(value: 'present', child: Text('Présents')),
                              DropdownMenuItem(value: 'late', child: Text('Retards')),
                              DropdownMenuItem(value: 'excused', child: Text('Excusés')),
                            ],
                            onChanged: (v) => setState(() => _historyStatusFilter = v ?? 'all'),
                          ),
                        ),
                        const SizedBox(width: 8),
                        OutlinedButton.icon(
                          icon: const Icon(Icons.picture_as_pdf_outlined, size: 16),
                          label: const Text('PDF'),
                          onPressed: () {
                            final rows = filteredHistory.map((r) {
                              final st = stuMap[r.studentId];
                              return [
                                r.date,
                                st != null ? '\${st.lastName} \${st.firstName}' : r.studentId,
                                r.status,
                                r.justified ? 'Oui' : 'Non',
                                r.reason,
                              ];
                            }).toList();
                            PdfExporter.printAttendanceReport(lang: widget.lang, title: _selectedDate, rows: rows);
                          },
                        ),
                      ],
                    ),
                  ),
                  Expanded(
                    child: ListView.builder(
                      itemCount: filteredHistory.length,
                      itemBuilder: (ctx, idx) {
                        final r = filteredHistory[idx];
                        final st = stuMap[r.studentId];
                        return ListTile(
                          title: Text(st != null ? '\${st.lastName} \${st.firstName}' : r.studentId),
                          subtitle: Text('\${r.date} · \${r.status}\${r.reason.isNotEmpty ? " · \${r.reason}" : ""}'),
                          trailing: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Checkbox(
                                value: r.justified,
                                onChanged: (v) async {
                                  await DatabaseHelper.instance.upsertAttendance(
                                    AttendanceRecord(
                                      id: r.id,
                                      studentId: r.studentId,
                                      classId: r.classId,
                                      periodId: r.periodId,
                                      date: r.date,
                                      status: r.status,
                                      justified: v ?? false,
                                      reason: r.reason,
                                    ),
                                  );
                                  await _loadStudentsAttendance();
                                },
                              ),
                              IconButton(
                                icon: const Icon(Icons.delete_outline, color: Colors.red),
                                onPressed: () async {
                                  await DatabaseHelper.instance.deleteAttendance(r.id);
                                  await _loadStudentsAttendance();
                                },
                              ),
                            ],
                          ),
                        );
                      },
                    ),
                  ),
                ],
              ),
              // Tab 3: Teacher Absences
              Column(
                children: [
                  Padding(
                    padding: const EdgeInsets.all(10),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        FilledButton.icon(
                          onPressed: () => _openTeacherAbsenceDialog(),
                          icon: const Icon(Icons.add),
                          label: Text(s.addAbsenceBtn),
                        ),
                        OutlinedButton.icon(
                          onPressed: () => PdfExporter.printTeacherAbsences(
                            lang: widget.lang,
                            teacherName: widget.teacherName,
                            absences: _teacherAbsences,
                          ),
                          icon: const Icon(Icons.picture_as_pdf_outlined),
                          label: const Text('PDF'),
                        ),
                      ],
                    ),
                  ),
                  Expanded(
                    child: ListView.builder(
                      itemCount: _teacherAbsences.length,
                      itemBuilder: (ctx, idx) {
                        final ta = _teacherAbsences[idx];
                        return Card(
                          margin: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                          child: ListTile(
                            title: Text('\${ta.date} · \${ta.hoursMissed}h (\${ta.justified ? "Justifié" : "Non justifié"})'),
                            subtitle: Text('\${ta.reason}\${ta.replacementNote.isNotEmpty ? "\\n\${ta.replacementNote}" : ""}'),
                            trailing: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                IconButton(
                                  icon: const Icon(Icons.edit_outlined),
                                  onPressed: () => _openTeacherAbsenceDialog(editing: ta),
                                ),
                                IconButton(
                                  icon: const Icon(Icons.delete_outline, color: Colors.red),
                                  onPressed: () async {
                                    final ok = await showDialog<bool>(
                                      context: ctx,
                                      builder: (dCtx) => AlertDialog(
                                        title: Text(s.deleteBtn),
                                        content: Text('Supprimer cette absence ?'),
                                        actions: [
                                          TextButton(onPressed: () => Navigator.pop(dCtx, false), child: Text(s.cancelBtn)),
                                          FilledButton(
                                            style: FilledButton.styleFrom(backgroundColor: Colors.red),
                                            onPressed: () => Navigator.pop(dCtx, true),
                                            child: Text(s.confirmDeleteBtn),
                                          ),
                                        ],
                                      ),
                                    );
                                    if (ok == true) {
                                      await DatabaseHelper.instance.deleteTeacherAbsence(ta.id);
                                      await _loadData();
                                    }
                                  },
                                ),
                              ],
                            ),
                          ),
                        );
                      },
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ],
    );
  }
}
`;
}

function generateScheduleScreenDart(): string {
  return `import 'package:flutter/material.dart';
import '../db/database_helper.dart';
import '../l10n/app_strings.dart';
import '../models/models.dart';
import '../utils/pdf_exporter.dart';

class ScheduleScreen extends StatefulWidget {
  final String lang;
  final AcademicYear? activeYear;
  final VoidCallback onDataChanged;

  const ScheduleScreen({
    super.key,
    required this.lang,
    required this.activeYear,
    required this.onDataChanged,
  });

  @override
  State<ScheduleScreen> createState() => _ScheduleScreenState();
}

class _ScheduleScreenState extends State<ScheduleScreen> {
  List<ScheduleSlot> _slots = [];
  List<SchoolClass> _classes = [];
  bool _gridMode = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void didUpdateWidget(covariant ScheduleScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.activeYear?.id != widget.activeYear?.id) _load();
  }

  Future<void> _load() async {
    if (widget.activeYear == null) return;
    final slots = await DatabaseHelper.instance.getSchedulesForYear(widget.activeYear!.id);
    final cls = await DatabaseHelper.instance.getClassesForYear(widget.activeYear!.id);
    if (mounted) {
      setState(() {
        _slots = slots;
        _classes = cls;
      });
    }
  }

  Future<void> _openSlotDialog({ScheduleSlot? editing, int day = 1, int hour = 8}) async {
    if (widget.activeYear == null || _classes.isEmpty) return;
    final s = AppStrings.of(widget.lang);
    String clsId = editing?.classId ?? _classes.first.id;
    int selectedDay = editing?.dayOfWeek ?? day;
    final startCtrl = TextEditingController(text: editing?.startTime ?? '\${hour.toString().padLeft(2, "0")}:00');
    final endCtrl = TextEditingController(text: editing?.endTime ?? '\${(hour + 1).clamp(9, 19).toString().padLeft(2, "0")}:00');
    final roomCtrl = TextEditingController(text: editing?.room ?? '');
    bool reminder = editing?.reminderEnabled ?? true;

    await showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDState) => AlertDialog(
          title: Text(editing == null ? 'Planifier un cours' : 'Modifier le cours'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                DropdownButtonFormField<String>(
                  value: clsId,
                  items: _classes.map((c) => DropdownMenuItem(value: c.id, child: Text(c.name))).toList(),
                  onChanged: (v) => setDState(() => clsId = v ?? clsId),
                ),
                DropdownButtonFormField<int>(
                  value: selectedDay,
                  items: const [
                    DropdownMenuItem(value: 1, child: Text('Lundi')),
                    DropdownMenuItem(value: 2, child: Text('Mardi')),
                    DropdownMenuItem(value: 3, child: Text('Mercredi')),
                    DropdownMenuItem(value: 4, child: Text('Jeudi')),
                    DropdownMenuItem(value: 5, child: Text('Vendredi')),
                    DropdownMenuItem(value: 6, child: Text('Samedi')),
                  ],
                  onChanged: (v) => setDState(() => selectedDay = v ?? 1),
                ),
                TextField(controller: startCtrl, decoration: const InputDecoration(labelText: 'Début (HH:MM)')),
                TextField(controller: endCtrl, decoration: const InputDecoration(labelText: 'Fin (HH:MM)')),
                TextField(controller: roomCtrl, decoration: const InputDecoration(labelText: 'Salle')),
                SwitchListTile(
                  value: reminder,
                  contentPadding: EdgeInsets.zero,
                  title: const Text('Rappel automatique (15 min)'),
                  onChanged: (v) => setDState(() => reminder = v),
                ),
              ],
            ),
          ),
          actions: [
            if (editing != null)
              TextButton(
                style: TextButton.styleFrom(foregroundColor: Colors.red),
                onPressed: () async {
                  await DatabaseHelper.instance.deleteScheduleSlot(editing.id);
                  if (ctx.mounted) Navigator.pop(ctx);
                  await _load();
                },
                child: Text(s.deleteBtn),
              ),
            TextButton(onPressed: () => Navigator.pop(ctx), child: Text(s.cancelBtn)),
            FilledButton(
              onPressed: () async {
                await DatabaseHelper.instance.upsertScheduleSlot(
                  ScheduleSlot(
                    id: editing?.id ?? '',
                    yearId: widget.activeYear!.id,
                    classId: clsId,
                    dayOfWeek: selectedDay,
                    startTime: startCtrl.text.trim(),
                    endTime: endCtrl.text.trim(),
                    room: roomCtrl.text.trim(),
                    reminderEnabled: reminder,
                  ),
                );
                if (ctx.mounted) Navigator.pop(ctx);
                await _load();
              },
              child: Text(s.saveBtn),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(widget.lang);
    const days = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.all(10),
          child: Row(
            children: [
              FilledButton.icon(
                onPressed: () => _openSlotDialog(),
                icon: const Icon(Icons.add, size: 16),
                label: Text(s.addBtn),
              ),
              const SizedBox(width: 8),
              SegmentedButton<bool>(
                segments: const [
                  ButtonSegment(value: true, label: Text('Grille 8–18')),
                  ButtonSegment(value: false, label: Text('Liste')),
                ],
                selected: {_gridMode},
                onSelectionChanged: (sel) => setState(() => _gridMode = sel.first),
              ),
              const Spacer(),
              OutlinedButton.icon(
                icon: const Icon(Icons.picture_as_pdf_outlined, size: 16),
                label: const Text('PDF'),
                onPressed: () => PdfExporter.printSchedule(
                  lang: widget.lang,
                  yearLabel: widget.activeYear?.label ?? '',
                  slots: _slots,
                  classes: _classes,
                ),
              ),
            ],
          ),
        ),
        Expanded(
          child: _gridMode
              ? SingleChildScrollView(
                  padding: const EdgeInsets.all(8),
                  child: SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    child: DataTable(
                      columns: [
                        const DataColumn(label: Text('Heure')),
                        for (final d in days) DataColumn(label: Text(d)),
                      ],
                      rows: [
                        for (int hour = 8; hour <= 18; hour++)
                          DataRow(
                            cells: [
                              DataCell(Text('\${hour.toString().padLeft(2, "0")}:00', style: const TextStyle(fontWeight: FontWeight.bold))),
                              for (int day = 1; day <= 6; day++)
                                DataCell(
                                  () {
                                    final hh = '\${hour.toString().padLeft(2, "0")}:';
                                    final match = _slots.where((sl) => sl.dayOfWeek == day && sl.startTime.startsWith(hh)).toList();
                                    if (match.isEmpty) return const Text('—');
                                    final slot = match.first;
                                    final clsMatches = _classes.where((c) => c.id == slot.classId).toList();
                                    final cls = clsMatches.isEmpty ? null : clsMatches.first;
                                    return Text('\${cls?.name ?? ""}\\n\${slot.room}', style: const TextStyle(fontSize: 11));
                                  }(),
                                  onTap: () {
                                    final hh = '\${hour.toString().padLeft(2, "0")}:';
                                    final match = _slots.where((sl) => sl.dayOfWeek == day && sl.startTime.startsWith(hh)).toList();
                                    _openSlotDialog(editing: match.isEmpty ? null : match.first, day: day, hour: hour);
                                  },
                                ),
                            ],
                          ),
                      ],
                    ),
                  ),
                )
              : ListView.builder(
                  itemCount: _slots.length,
                  itemBuilder: (ctx, idx) {
                    final sl = _slots[idx];
                    final clsMatches = _classes.where((c) => c.id == sl.classId).toList();
                    final cls = clsMatches.isEmpty ? null : clsMatches.first;
                    return ListTile(
                      title: Text('\${days[(sl.dayOfWeek - 1).clamp(0, 5)]} · \${sl.startTime} - \${sl.endTime}'),
                      subtitle: Text('\${cls?.name ?? ""} · \${sl.room}'),
                      onTap: () => _openSlotDialog(editing: sl),
                    );
                  },
                ),
        ),
      ],
    );
  }
}
`;
}

function generateStatisticsScreenDart(): string {
  return `import 'package:flutter/material.dart';
import '../db/database_helper.dart';
import '../l10n/app_strings.dart';
import '../models/models.dart';
import '../utils/grade_calculator.dart';
import '../utils/pdf_exporter.dart';

class StatisticsScreen extends StatefulWidget {
  final String lang;
  final AcademicYear? activeYear;
  final List<Period> periods;

  const StatisticsScreen({
    super.key,
    required this.lang,
    required this.activeYear,
    required this.periods,
  });

  @override
  State<StatisticsScreen> createState() => _StatisticsScreenState();
}

class _StatisticsScreenState extends State<StatisticsScreen> {
  final Set<StatReportField> _selectedFields = {
    StatReportField.matricule,
    StatReportField.className,
    StatReportField.isRepeater,
    StatReportField.eval1,
    StatReportField.eval2,
    StatReportField.eval3,
    StatReportField.eval4,
    StatReportField.average,
    StatReportField.rank,
  };
  bool _includeKpis = true;

  String _classId = 'all';
  String _studentId = 'all';
  String _periodId = 'all';
  String _sortBy = 'avg_desc';
  List<SchoolClass> _classes = [];
  List<Student> _availableStudents = [];
  List<Map<String, String>> _rows = [];
  double? _mean;
  int? _passRate;
  int _totalAbs = 0;
  int _totalLates = 0;

  @override
  void initState() {
    super.initState();
    _loadStats();
  }

  Future<void> _loadStats() async {
    if (widget.activeYear == null) return;
    final clsList = await DatabaseHelper.instance.getClassesForYear(widget.activeYear!.id);
    final allAtt = await DatabaseHelper.instance.getAttendanceForYear(widget.activeYear!.id);
    final targetCls = _classId == 'all' ? clsList : clsList.where((c) => c.id == _classId).toList();
    final targetPeriods = _periodId == 'all' ? widget.periods : widget.periods.where((p) => p.id == _periodId).toList();
    final periodIds = targetPeriods.map((p) => p.id).toSet();

    final availStus = <Student>[];
    for (final c in targetCls) {
      availStus.addAll(await DatabaseHelper.instance.getStudentsForClass(c.id));
    }
    final targetStus = _studentId == 'all' ? availStus : availStus.where((s) => s.id == _studentId).toList();

    final collected = <Map<String, String>>[];
    final rawAvgs = <double>[];
    int sumAbs = 0;
    int sumLates = 0;

    for (final stu in targetStus) {
      final clsMatches = clsList.where((c) => c.id == stu.classId).toList();
      final cName = clsMatches.isEmpty ? '-' : clsMatches.first.name;
      double? e1;
      double? e2;
      double? e3;
      double? e4;
      double bonus = 0;
      double avgSum = 0;
      int avgCount = 0;

      for (final p in targetPeriods) {
        final grs = await DatabaseHelper.instance.getGradesForClassPeriod(stu.classId, p.id);
        final grMatches = grs.where((g) => g.studentId == stu.id).toList();
        final gr = grMatches.isEmpty ? null : grMatches.first;
        final cfg = await DatabaseHelper.instance.getEvalConfig(stu.classId, p.id);
        final calc = GradeCalculator.compute(
          eval1: gr?.eval1,
          eval2: gr?.eval2,
          eval3: gr?.eval3,
          eval4: gr?.eval4,
          bonusPoints: gr?.bonusPoints ?? 0,
          includeEval1: cfg.includeEval1,
          includeEval2: cfg.includeEval2,
          includeEval3: cfg.includeEval3,
        );
        e1 ??= gr?.eval1;
        e2 ??= gr?.eval2;
        e3 ??= calc.effectiveEval3;
        e4 ??= gr?.eval4;
        bonus += gr?.bonusPoints ?? 0;
        if (calc.average != null) {
          avgSum += calc.average!;
          avgCount++;
        }
      }

      final stuAtt = allAtt.where((a) => a.studentId == stu.id && periodIds.contains(a.periodId)).toList();
      final abs = stuAtt.where((a) => a.status == 'absent').length;
      final lates = stuAtt.where((a) => a.status == 'late').length;
      sumAbs += abs;
      sumLates += lates;

      final meanVal = avgCount > 0 ? avgSum / avgCount : null;
      if (meanVal != null) rawAvgs.add(meanVal);
      final app = meanVal == null
          ? '-'
          : meanVal >= 16
              ? 'Très bien'
              : meanVal >= 14
                  ? 'Bien'
                  : meanVal >= 12
                      ? 'Assez bien'
                      : meanVal >= 10
                          ? 'Passable'
                          : 'Insuffisant';

      collected.add({
        'name': '\${stu.lastName} \${stu.firstName}',
        'matricule': stu.matricule,
        'className': cName,
        'isRepeater': stu.isRepeater ? 'Oui' : 'Non',
        'eval1': e1?.toStringAsFixed(2) ?? '-',
        'eval2': e2?.toStringAsFixed(2) ?? '-',
        'eval3': e3?.toStringAsFixed(2) ?? '-',
        'eval4': e4?.toStringAsFixed(2) ?? '-',
        'bonus': bonus.toStringAsFixed(1),
        'average': meanVal?.toStringAsFixed(2) ?? '-',
        'rawAvg': (meanVal ?? -1).toString(),
        'appreciation': app,
        'absences': '\$abs',
        'lates': '\$lates',
      });
    }

    collected.sort((a, b) {
      if (_sortBy == 'name') return (a['name'] ?? '').compareTo(b['name'] ?? '');
      if (_sortBy == 'avg_asc') return double.parse(a['rawAvg']!).compareTo(double.parse(b['rawAvg']!));
      return double.parse(b['rawAvg']!).compareTo(double.parse(a['rawAvg']!));
    });

    if (mounted) {
      setState(() {
        _classes = clsList;
        _availableStudents = availStus;
        _rows = collected;
        _mean = rawAvgs.isNotEmpty ? rawAvgs.reduce((a, b) => a + b) / rawAvgs.length : null;
        _passRate = rawAvgs.isNotEmpty ? ((rawAvgs.where((v) => v >= 10).length / rawAvgs.length) * 100).round() : null;
        _totalAbs = sumAbs;
        _totalLates = sumLates;
      });
    }
  }

  String _fieldLabel(AppStrings s, StatReportField f) {
    return switch (f) {
      StatReportField.matricule => s.fieldMatricule,
      StatReportField.className => s.fieldClass,
      StatReportField.isRepeater => s.fieldRepeater,
      StatReportField.eval1 => s.fieldEval1,
      StatReportField.eval2 => s.fieldEval2,
      StatReportField.eval3 => s.fieldEval3,
      StatReportField.eval4 => s.fieldEval4,
      StatReportField.bonus => s.fieldBonus,
      StatReportField.average => s.fieldAverage,
      StatReportField.rank => s.fieldRank,
      StatReportField.appreciation => s.fieldAppreciation,
      StatReportField.absences => s.fieldAbsences,
      StatReportField.lates => s.fieldLates,
    };
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(widget.lang);
    return ListView(
      padding: const EdgeInsets.all(14),
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(s.navStats, style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.bold)),
            FilledButton.icon(
              icon: const Icon(Icons.picture_as_pdf_outlined),
              label: const Text('PDF'),
              onPressed: () {
                final ordered = StatReportField.values.where(_selectedFields.contains).toList();
                final headers = ['Élève', ...ordered.map((f) => _fieldLabel(s, f))];
                final pdfRows = _rows.asMap().entries.map((entry) {
                  final r = entry.value;
                  return [
                    r['name'] ?? '',
                    for (final f in ordered)
                      f == StatReportField.rank ? '\${entry.key + 1}' : (r[f.name] ?? '-'),
                  ];
                }).toList();
                PdfExporter.printStatisticsReport(
                  lang: widget.lang,
                  scopeLabel: widget.activeYear?.label ?? '',
                  includeKpis: _includeKpis,
                  kpiRows: [
                    [s.fieldAverage, _mean != null ? '\${_mean!.toStringAsFixed(2)}/20' : '-'],
                    ['Réussite (>=10)', _passRate != null ? '\$_passRate%' : '-'],
                    ['Absences / Retards', '\$_totalAbs / \$_totalLates'],
                  ],
                  headers: headers,
                  rows: pdfRows,
                );
              },
            ),
          ],
        ),
        const SizedBox(height: 10),
        DropdownButtonFormField<String>(
          value: _classId,
          isDense: true,
          decoration: const InputDecoration(labelText: '1. Fixer la Classe'),
          items: [
            const DropdownMenuItem(value: 'all', child: Text('Toutes les classes')),
            ..._classes.map((c) => DropdownMenuItem(value: c.id, child: Text(c.name))),
          ],
          onChanged: (v) {
            _classId = v ?? 'all';
            _studentId = 'all';
            _loadStats();
          },
        ),
        const SizedBox(height: 8),
        Row(
          children: [
            Expanded(
              child: DropdownButtonFormField<String>(
                value: _studentId,
                isDense: true,
                decoration: const InputDecoration(labelText: '2. Fixer l’Étudiant'),
                items: [
                  const DropdownMenuItem(value: 'all', child: Text('Tous')),
                  ..._availableStudents.map((st) => DropdownMenuItem(value: st.id, child: Text('\${st.lastName} \${st.firstName}'))),
                ],
                onChanged: (v) {
                  _studentId = v ?? 'all';
                  _loadStats();
                },
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: DropdownButtonFormField<String>(
                value: _periodId,
                isDense: true,
                decoration: const InputDecoration(labelText: '3. Fixer la Période'),
                items: [
                  const DropdownMenuItem(value: 'all', child: Text('Toutes')),
                  ...widget.periods.map((p) => DropdownMenuItem(value: p.id, child: Text(p.name))),
                ],
                onChanged: (v) {
                  _periodId = v ?? 'all';
                  _loadStats();
                },
              ),
            ),
          ],
        ),
        const SizedBox(height: 10),
        Wrap(
          spacing: 6,
          runSpacing: 6,
          children: [
            ...StatReportField.values.map((f) {
              final checked = _selectedFields.contains(f);
              return FilterChip(
                label: Text(_fieldLabel(s, f)),
                selected: checked,
                onSelected: (v) {
                  setState(() {
                    if (v) {
                      _selectedFields.add(f);
                    } else {
                      _selectedFields.remove(f);
                    }
                  });
                },
              );
            }),
            FilterChip(
              label: const Text('KPIs PDF'),
              selected: _includeKpis,
              onSelected: (v) => setState(() => _includeKpis = v),
            ),
          ],
        ),
        const SizedBox(height: 10),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceAround,
              children: [
                Column(children: [const Text('Moyenne'), Text(_mean != null ? '\${_mean!.toStringAsFixed(2)}/20' : '—', style: const TextStyle(fontWeight: FontWeight.bold))]),
                Column(children: [const Text('Réussite'), Text(_passRate != null ? '\$_passRate%' : '—', style: const TextStyle(fontWeight: FontWeight.bold))]),
                Column(children: [const Text('Abs/Ret'), Text('\$_totalAbs / \$_totalLates', style: const TextStyle(fontWeight: FontWeight.bold))]),
              ],
            ),
          ),
        ),
        const SizedBox(height: 8),
        for (final r in _rows)
          Card(
            child: ListTile(
              title: Text(r['name'] ?? ''),
              subtitle: Text(
                [
                  if (_selectedFields.contains(StatReportField.eval1)) '\${s.fieldEval1}: \${r["eval1"]}',
                  if (_selectedFields.contains(StatReportField.eval2)) '\${s.fieldEval2}: \${r["eval2"]}',
                  if (_selectedFields.contains(StatReportField.eval3)) '\${s.fieldEval3}: \${r["eval3"]}',
                  if (_selectedFields.contains(StatReportField.eval4)) '\${s.fieldEval4}: \${r["eval4"]}',
                  if (_selectedFields.contains(StatReportField.absences)) '\${s.fieldAbsences}: \${r["absences"]}',
                ].join(' · '),
              ),
              trailing: Text(r['average'] ?? '-', style: const TextStyle(fontWeight: FontWeight.bold)),
            ),
          ),
      ],
    );
  }
}
`;
}

function generateDocumentsArchiveScreenDart(): string {
  return `import 'dart:convert';
import 'dart:io';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';
import '../db/database_helper.dart';
import '../l10n/app_strings.dart';
import '../models/models.dart';
import '../utils/pdf_exporter.dart';

class DocumentsArchiveScreen extends StatefulWidget {
  final String lang;
  final AcademicYear? activeYear;
  final List<AcademicYear> years;
  final String schoolName;
  final VoidCallback onDataChanged;

  const DocumentsArchiveScreen({
    super.key,
    required this.lang,
    required this.activeYear,
    required this.years,
    required this.schoolName,
    required this.onDataChanged,
  });

  @override
  State<DocumentsArchiveScreen> createState() => _DocumentsArchiveScreenState();
}

class _DocumentsArchiveScreenState extends State<DocumentsArchiveScreen> {
  List<AdminDocument> _docs = [];
  String _category = 'all';
  String _search = '';

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final list = await DatabaseHelper.instance.getAdminDocuments(yearId: widget.activeYear?.id);
    if (mounted) setState(() => _docs = list);
  }

  Future<void> _openDocDialog({AdminDocument? editing}) async {
    if (widget.activeYear == null) return;
    final s = AppStrings.of(widget.lang);
    final titleCtrl = TextEditingController(text: editing?.title ?? '');
    final refCtrl = TextEditingController(text: editing?.referenceCode ?? '');
    final dateCtrl = TextEditingController(text: editing?.docDate ?? DateTime.now().toIso8601String().substring(0, 10));
    final descCtrl = TextEditingController(text: editing?.description ?? '');
    String category = editing?.category ?? 'circular';
    String fileName = editing?.fileName ?? '';
    String fileBase64 = editing?.fileDataBase64 ?? '';

    await showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDState) => AlertDialog(
          title: Text(editing == null ? s.archiveDocumentBtn : s.editBtn),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(controller: titleCtrl, decoration: const InputDecoration(labelText: 'Intitulé *')),
                TextField(controller: dateCtrl, decoration: const InputDecoration(labelText: 'Date (AAAA-MM-JJ) *')),
                TextField(controller: refCtrl, decoration: const InputDecoration(labelText: 'Référence')),
                DropdownButtonFormField<String>(
                  value: category,
                  items: const [
                    DropdownMenuItem(value: 'circular', child: Text('Circulaires')),
                    DropdownMenuItem(value: 'report', child: Text('Rapports')),
                    DropdownMenuItem(value: 'attestation', child: Text('Attestations')),
                    DropdownMenuItem(value: 'schedule', child: Text('Emplois du temps')),
                    DropdownMenuItem(value: 'pedagogical', child: Text('Pédagogie')),
                    DropdownMenuItem(value: 'meeting', child: Text('PV & Réunions')),
                    DropdownMenuItem(value: 'other', child: Text('Autres')),
                  ],
                  onChanged: (v) => setDState(() => category = v ?? 'circular'),
                ),
                TextField(controller: descCtrl, decoration: const InputDecoration(labelText: 'Observations')),
                const SizedBox(height: 8),
                OutlinedButton.icon(
                  icon: const Icon(Icons.attach_file, size: 16),
                  label: Text(fileName.isEmpty ? 'Joindre un fichier' : fileName),
                  onPressed: () async {
                    final res = await FilePicker.platform.pickFiles();
                    final f = res?.files.single;
                    if (f?.path != null) {
                      final bytes = await File(f!.path!).readAsBytes();
                      setDState(() {
                        fileName = f.name;
                        fileBase64 = base64Encode(bytes);
                      });
                    }
                  },
                ),
              ],
            ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: Text(s.cancelBtn)),
            FilledButton(
              onPressed: () async {
                if (titleCtrl.text.trim().isEmpty) return;
                await DatabaseHelper.instance.upsertAdminDocument(
                  AdminDocument(
                    id: editing?.id ?? '',
                    yearId: widget.activeYear!.id,
                    schoolName: widget.schoolName,
                    title: titleCtrl.text.trim(),
                    category: category,
                    docDate: dateCtrl.text.trim(),
                    referenceCode: refCtrl.text.trim(),
                    description: descCtrl.text.trim(),
                    fileName: fileName,
                    fileDataBase64: fileBase64,
                  ),
                );
                await _load();
                if (ctx.mounted) Navigator.pop(ctx);
              },
              child: Text(s.saveBtn),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(widget.lang);
    final q = _search.trim().toLowerCase();
    final filtered = _docs.where((d) {
      if (_category != 'all' && d.category != _category) return false;
      if (q.isNotEmpty && !'\${d.title} \${d.referenceCode} \${d.description}'.toLowerCase().contains(q)) {
        return false;
      }
      return true;
    }).toList();

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.all(10),
          child: Column(
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  FilledButton.icon(
                    onPressed: () => _openDocDialog(),
                    icon: const Icon(Icons.add),
                    label: Text(s.archiveDocumentBtn),
                  ),
                  OutlinedButton.icon(
                    onPressed: () => PdfExporter.printAdminDocuments(lang: widget.lang, documents: filtered),
                    icon: const Icon(Icons.picture_as_pdf_outlined),
                    label: const Text('PDF'),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      decoration: const InputDecoration(
                        prefixIcon: Icon(Icons.search, size: 18),
                        hintText: 'Rechercher...',
                        isDense: true,
                        border: OutlineInputBorder(),
                      ),
                      onChanged: (v) => setState(() => _search = v),
                    ),
                  ),
                  const SizedBox(width: 8),
                  DropdownButton<String>(
                    value: _category,
                    items: const [
                      DropdownMenuItem(value: 'all', child: Text('Toutes')),
                      DropdownMenuItem(value: 'circular', child: Text('Circulaires')),
                      DropdownMenuItem(value: 'report', child: Text('Rapports')),
                      DropdownMenuItem(value: 'attestation', child: Text('Attestations')),
                      DropdownMenuItem(value: 'meeting', child: Text('PV')),
                      DropdownMenuItem(value: 'other', child: Text('Autres')),
                    ],
                    onChanged: (v) => setState(() => _category = v ?? 'all'),
                  ),
                ],
              ),
            ],
          ),
        ),
        Expanded(
          child: ListView.builder(
            itemCount: filtered.length,
            itemBuilder: (ctx, idx) {
              final d = filtered[idx];
              return Card(
                margin: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                child: ListTile(
                  title: Text(d.title, style: const TextStyle(fontWeight: FontWeight.bold)),
                  subtitle: Text('\${d.docDate} · \${d.category} · \${d.referenceCode}'),
                  trailing: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      if (d.fileDataBase64.isNotEmpty)
                        IconButton(
                          icon: const Icon(Icons.download_outlined),
                          onPressed: () async {
                            final dir = await getTemporaryDirectory();
                            final file = File('\${dir.path}/\${d.fileName.isEmpty ? "doc.bin" : d.fileName}');
                            await file.writeAsBytes(base64Decode(d.fileDataBase64));
                            await Share.shareXFiles([XFile(file.path)]);
                          },
                        ),
                      IconButton(icon: const Icon(Icons.edit_outlined), onPressed: () => _openDocDialog(editing: d)),
                      IconButton(
                        icon: const Icon(Icons.delete_outline, color: Colors.red),
                        onPressed: () async {
                          await DatabaseHelper.instance.deleteAdminDocument(d.id);
                          await _load();
                        },
                      ),
                    ],
                  ),
                ),
              );
            },
          ),
        ),
      ],
    );
  }
}
`;
}

function generateBulkScreenDart(): string {
  return `import 'package:flutter/material.dart';
import '../db/database_helper.dart';
import '../l10n/app_strings.dart';
import '../models/models.dart';

class BulkScreen extends StatefulWidget {
  final String lang;
  final AcademicYear? activeYear;
  final List<Period> periods;
  final VoidCallback onDataChanged;

  const BulkScreen({
    super.key,
    required this.lang,
    required this.activeYear,
    required this.periods,
    required this.onDataChanged,
  });

  @override
  State<BulkScreen> createState() => _BulkScreenState();
}

class _BulkScreenState extends State<BulkScreen> {
  List<SchoolClass> _classes = [];
  String _classId = '';
  List<Student> _students = [];
  final Set<String> _selectedIds = {};
  final _gradeCtrl = TextEditingController();
  String _evalField = 'eval1';
  String _targetMoveClassId = '';

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    if (widget.activeYear == null) return;
    final cls = await DatabaseHelper.instance.getClassesForYear(widget.activeYear!.id);
    final cid = cls.any((c) => c.id == _classId) ? _classId : (cls.isNotEmpty ? cls.first.id : '');
    final stus = cid.isNotEmpty ? await DatabaseHelper.instance.getStudentsForClass(cid) : <Student>[];
    final other = cls.where((c) => c.id != cid).toList();
    if (mounted) {
      setState(() {
        _classes = cls;
        _classId = cid;
        _students = stus;
        _selectedIds.clear();
        _targetMoveClassId = other.isNotEmpty ? other.first.id : '';
      });
    }
  }

  Future<void> _applyBulkGrade() async {
    if (_selectedIds.isEmpty || widget.periods.isEmpty) return;
    final val = double.tryParse(_gradeCtrl.text.replaceAll(',', '.'));
    if (val == null) return;
    final pid = widget.periods.first.id;
    final existing = await DatabaseHelper.instance.getGradesForClassPeriod(_classId, pid);
    final byStu = {for (final g in existing) g.studentId: g};

    for (final sid in _selectedIds) {
      final prev = byStu[sid] ?? GradeRecord(id: '', studentId: sid, classId: _classId, periodId: pid);
      await DatabaseHelper.instance.upsertGrade(
        GradeRecord(
          id: prev.id,
          studentId: sid,
          classId: _classId,
          periodId: pid,
          eval1: _evalField == 'eval1' ? val : prev.eval1,
          eval2: _evalField == 'eval2' ? val : prev.eval2,
          eval3: _evalField == 'eval3' ? val : prev.eval3,
          eval4: _evalField == 'eval4' ? val : prev.eval4,
          bonusPoints: prev.bonusPoints,
          appreciation: prev.appreciation,
        ),
      );
    }
    widget.onDataChanged();
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(widget.lang);
    final others = _classes.where((c) => c.id != _classId).toList();
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.all(10),
          child: Column(
            children: [
              Row(
                children: [
                  Expanded(
                    child: DropdownButtonFormField<String>(
                      value: _classId.isEmpty ? null : _classId,
                      isDense: true,
                      items: _classes.map((c) => DropdownMenuItem(value: c.id, child: Text(c.name))).toList(),
                      onChanged: (v) {
                        _classId = v ?? '';
                        _load();
                      },
                    ),
                  ),
                  const SizedBox(width: 8),
                  TextButton(
                    onPressed: () => setState(() {
                      if (_selectedIds.length == _students.length) {
                        _selectedIds.clear();
                      } else {
                        _selectedIds.addAll(_students.map((st) => st.id));
                      }
                    }),
                    child: Text(_selectedIds.length == _students.length ? 'Décocher' : 'Tout cocher'),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  DropdownButton<String>(
                    value: _evalField,
                    items: const [
                      DropdownMenuItem(value: 'eval1', child: Text('Éval 1')),
                      DropdownMenuItem(value: 'eval2', child: Text('Éval 2')),
                      DropdownMenuItem(value: 'eval3', child: Text('Éval 3')),
                      DropdownMenuItem(value: 'eval4', child: Text('Éval 4')),
                    ],
                    onChanged: (v) => setState(() => _evalField = v ?? 'eval1'),
                  ),
                  const SizedBox(width: 6),
                  Expanded(
                    child: TextField(
                      controller: _gradeCtrl,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(hintText: 'Note /20', isDense: true, border: OutlineInputBorder()),
                    ),
                  ),
                  const SizedBox(width: 6),
                  FilledButton(onPressed: _selectedIds.isEmpty ? null : _applyBulkGrade, child: const Text('Appliquer')),
                ],
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  if (others.isNotEmpty) ...[
                    Expanded(
                      child: DropdownButtonFormField<String>(
                        value: _targetMoveClassId.isEmpty ? null : _targetMoveClassId,
                        isDense: true,
                        items: others.map((c) => DropdownMenuItem(value: c.id, child: Text(c.name))).toList(),
                        onChanged: (v) => setState(() => _targetMoveClassId = v ?? ''),
                      ),
                    ),
                    const SizedBox(width: 6),
                    OutlinedButton(
                      onPressed: _selectedIds.isEmpty || _targetMoveClassId.isEmpty
                          ? null
                          : () async {
                              for (final sid in _selectedIds) {
                                await DatabaseHelper.instance.moveStudentToClass(sid, _targetMoveClassId);
                              }
                              await _load();
                            },
                      child: const Text('Déplacer'),
                    ),
                    const SizedBox(width: 6),
                  ],
                  FilledButton(
                    style: FilledButton.styleFrom(backgroundColor: Colors.red),
                    onPressed: _selectedIds.isEmpty
                        ? null
                        : () async {
                            for (final id in _selectedIds) {
                              await DatabaseHelper.instance.deleteStudent(id);
                            }
                            await _load();
                          },
                    child: Text('\${s.deleteBtn} (\${_selectedIds.length})'),
                  ),
                ],
              ),
            ],
          ),
        ),
        Expanded(
          child: ListView.builder(
            itemCount: _students.length,
            itemBuilder: (ctx, idx) {
              final stu = _students[idx];
              return CheckboxListTile(
                value: _selectedIds.contains(stu.id),
                title: Text('\${stu.lastName} \${stu.firstName}'),
                subtitle: Text(stu.matricule),
                onChanged: (v) {
                  setState(() {
                    if (v == true) {
                      _selectedIds.add(stu.id);
                    } else {
                      _selectedIds.remove(stu.id);
                    }
                  });
                },
              );
            },
          ),
        ),
      ],
    );
  }
}
`;
}

function generateSettingsSyncScreenDart(): string {
  return `import 'dart:io';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';
import '../db/database_helper.dart';
import '../l10n/app_strings.dart';
import '../models/models.dart';

class SettingsSyncScreen extends StatefulWidget {
  final String lang;
  final String themeId;
  final bool darkMode;
  final TeacherAccount teacher;
  final String teacherName;
  final String schoolName;
  final String activeYearLabel;
  final ValueChanged<String> onLanguageChanged;
  final ValueChanged<String> onThemeChanged;
  final ValueChanged<bool> onDarkModeChanged;
  final VoidCallback onDataChanged;
  final VoidCallback onLogout;

  const SettingsSyncScreen({
    super.key,
    required this.lang,
    required this.themeId,
    required this.darkMode,
    required this.teacher,
    required this.teacherName,
    required this.schoolName,
    required this.activeYearLabel,
    required this.onLanguageChanged,
    required this.onThemeChanged,
    required this.onDarkModeChanged,
    required this.onDataChanged,
    required this.onLogout,
  });

  @override
  State<SettingsSyncScreen> createState() => _SettingsSyncScreenState();
}

class _SettingsSyncScreenState extends State<SettingsSyncScreen> {
  List<SchoolHistoryEntry> _history = [];
  late final TextEditingController _tNameCtrl;
  final _newSchoolCtrl = TextEditingController();
  final _periodLabelCtrl = TextEditingController(text: 'Semestre 1');

  @override
  void initState() {
    super.initState();
    _tNameCtrl = TextEditingController(text: widget.teacherName);
    _loadHistory();
  }

  Future<void> _loadHistory() async {
    final list = await DatabaseHelper.instance.getSchoolHistory();
    if (mounted) setState(() => _history = list);
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(widget.lang);
    return ListView(
      padding: const EdgeInsets.all(14),
      children: [
        Text(s.navSettings, style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.bold)),
        const SizedBox(height: 12),
        SegmentedButton<String>(
          segments: const [
            ButtonSegment(value: 'fr', label: Text('FR')),
            ButtonSegment(value: 'ar', label: Text('العربية')),
            ButtonSegment(value: 'en', label: Text('EN')),
          ],
          selected: {widget.lang},
          onSelectionChanged: (set) => widget.onLanguageChanged(set.first),
        ),
        const SizedBox(height: 12),
        Wrap(
          spacing: 8,
          children: ['blue', 'emerald', 'indigo', 'amber', 'rose', 'slate'].map((id) {
            return ChoiceChip(
              label: Text(id),
              selected: widget.themeId == id,
              onSelected: (_) => widget.onThemeChanged(id),
            );
          }).toList(),
        ),
        SwitchListTile(
          title: const Text('Mode sombre'),
          value: widget.darkMode,
          contentPadding: EdgeInsets.zero,
          onChanged: widget.onDarkModeChanged,
        ),
        const Divider(),
        Row(
          children: [
            Expanded(
              child: TextField(
                controller: _tNameCtrl,
                decoration: InputDecoration(labelText: s.fullName, isDense: true, border: const OutlineInputBorder()),
              ),
            ),
            const SizedBox(width: 8),
            FilledButton(
              onPressed: () async {
                await DatabaseHelper.instance.setSetting('teacher_name', _tNameCtrl.text.trim());
                widget.onDataChanged();
              },
              child: const Text('OK'),
            ),
          ],
        ),
        const SizedBox(height: 14),
        Text('\${s.schoolName}: \${widget.schoolName}', style: const TextStyle(fontWeight: FontWeight.bold)),
        const SizedBox(height: 6),
        TextField(controller: _newSchoolCtrl, decoration: const InputDecoration(labelText: 'Nouvel établissement', isDense: true, border: OutlineInputBorder())),
        const SizedBox(height: 6),
        Row(
          children: [
            Expanded(child: TextField(controller: _periodLabelCtrl, decoration: const InputDecoration(labelText: 'Période', isDense: true, border: OutlineInputBorder()))),
            const SizedBox(width: 8),
            FilledButton.tonal(
              onPressed: () async {
                if (_newSchoolCtrl.text.trim().isEmpty) return;
                await DatabaseHelper.instance.changeSchool(
                  _newSchoolCtrl.text.trim(),
                  _periodLabelCtrl.text.trim(),
                  widget.activeYearLabel,
                );
                _newSchoolCtrl.clear();
                await _loadHistory();
                widget.onDataChanged();
              },
              child: const Text('Changer'),
            ),
          ],
        ),
        const SizedBox(height: 10),
        for (final entry in _history)
          ListTile(
            dense: true,
            title: Text(entry.schoolName),
            subtitle: Text('\${entry.periodLabel} · \${entry.academicYear}'),
            trailing: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (!entry.isCurrent)
                  TextButton(
                    onPressed: () async {
                      await DatabaseHelper.instance.activateSchoolHistoryEntry(entry.id);
                      await _loadHistory();
                      widget.onDataChanged();
                    },
                    child: const Text('Activer'),
                  )
                else
                  const Icon(Icons.check_circle, color: Colors.green),
                if (_history.length > 1)
                  IconButton(
                    icon: const Icon(Icons.delete_outline, color: Colors.red, size: 18),
                    onPressed: () async {
                      await DatabaseHelper.instance.deleteSchoolHistoryEntry(entry.id);
                      await _loadHistory();
                    },
                  ),
              ],
            ),
          ),
        const Divider(height: 24),
        Row(
          children: [
            Expanded(
              child: FilledButton.icon(
                icon: const Icon(Icons.download, size: 16),
                label: const Text('Export .sqlite'),
                onPressed: () async {
                  final path = await DatabaseHelper.instance.getDatabaseFilePath();
                  await Share.shareXFiles([XFile(path)], text: 'CarnetPro SQLite Backup');
                },
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: OutlinedButton.icon(
                icon: const Icon(Icons.upload, size: 16),
                label: const Text('Import .sqlite'),
                onPressed: () async {
                  final res = await FilePicker.platform.pickFiles();
                  final p = res?.files.single.path;
                  if (p != null) {
                    await DatabaseHelper.instance.importDatabaseFromPath(p);
                    await _loadHistory();
                    widget.onDataChanged();
                  }
                },
              ),
            ),
          ],
        ),
        const SizedBox(height: 8),
        Row(
          children: [
            Expanded(
              child: OutlinedButton.icon(
                icon: const Icon(Icons.code, size: 16),
                label: const Text('Export JSON'),
                onPressed: () async {
                  final jsonStr = await DatabaseHelper.instance.exportJsonSnapshot();
                  final dir = await getTemporaryDirectory();
                  final f = File('\${dir.path}/carnetpro_backup.json');
                  await f.writeAsString(jsonStr);
                  await Share.shareXFiles([XFile(f.path)]);
                },
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: OutlinedButton.icon(
                icon: const Icon(Icons.file_open_outlined, size: 16),
                label: const Text('Import JSON'),
                onPressed: () async {
                  final res = await FilePicker.platform.pickFiles(type: FileType.custom, allowedExtensions: ['json']);
                  final p = res?.files.single.path;
                  if (p != null) {
                    await DatabaseHelper.instance.importJsonSnapshot(await File(p).readAsString());
                    await _loadHistory();
                    widget.onDataChanged();
                  }
                },
              ),
            ),
          ],
        ),
        const SizedBox(height: 8),
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            TextButton(
              onPressed: () async {
                await DatabaseHelper.instance.resetToDemoData();
                await _loadHistory();
                widget.onDataChanged();
              },
              child: const Text('Charger démo'),
            ),
            TextButton(
              style: TextButton.styleFrom(foregroundColor: Colors.red),
              onPressed: () async {
                await DatabaseHelper.instance.clearAllData();
                widget.onDataChanged();
              },
              child: const Text('Vider la base'),
            ),
          ],
        ),
        const SizedBox(height: 12),
        OutlinedButton.icon(
          onPressed: widget.onLogout,
          icon: const Icon(Icons.logout),
          label: Text(s.logoutBtn),
        ),
      ],
    );
  }
}
`;
}
