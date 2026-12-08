import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../core/geofence/arrival_geofence_service.dart';
import '../core/network/api_client.dart';
import '../core/notifications/arrival_notification_service.dart';
import 'widgets/qguide_ui.dart';

class PatientHomeScreen extends StatefulWidget {
  const PatientHomeScreen({super.key});

  @override
  State<PatientHomeScreen> createState() => _PatientHomeScreenState();
}

class _PatientHomeScreenState extends State<PatientHomeScreen>
    with WidgetsBindingObserver {
  final ApiClient _api = ApiClient();

  final _registerFormKey = GlobalKey<FormState>();
  final _lookupFormKey = GlobalKey<FormState>();

  final _fullNameController = TextEditingController();
  final _registerDobController = TextEditingController();
  final _contactController = TextEditingController();
  final _lookupCodeController = TextEditingController();
  final _lookupDobController = TextEditingController();

  int _selectedTab = 0;
  bool _busy = false;
  bool _loadingClinics = true;
  String? _clinicError;
  List<Map<String, dynamic>> _clinics = <Map<String, dynamic>>[];
  String? _selectedClinicCode;

  Map<String, dynamic>? _patient;
  String? _patientDateOfBirth;
  Map<String, dynamic>? _ticket;
  Map<String, dynamic>? _ticketClinic;
  Map<String, dynamic>? _queueStatusResult;

  // The notification can launch the app before this screen starts listening.
  bool _openedFromArrivalNotification =
      ArrivalNotificationService.instance.checkInRequests.value > 0;
  bool _arrivalAlertsNeedPermission = false;
  bool _syncingArrivalRange = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _loadClinics();
    ArrivalNotificationService.instance.checkInRequests.addListener(
      _openCheckInForm,
    );
    _syncArrivalRange();
  }

  void _openCheckInForm() {
    if (!mounted) return;
    setState(() {
      _selectedTab = 0;
      _openedFromArrivalNotification = true;
    });
  }

  // Picks up a changed permission or a new range when the patient returns.
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _syncArrivalRange();
  }

  Future<void> _syncArrivalRange() async {
    final geofence = ArrivalGeofenceService.instance;
    if (!geofence.supported || _syncingArrivalRange) return;
    _syncingArrivalRange = true;

    try {
      final settings = await _api.getGeofence();
      final allowed = await geofence.hasPermissions();
      if (allowed || settings['enabled'] != true) await geofence.sync(settings);
      if (!mounted) return;
      setState(() {
        _arrivalAlertsNeedPermission = settings['enabled'] == true && !allowed;
      });
    } catch (error) {
      // Keep the existing range. Manual check-in still works without it.
      debugPrint('Could not update the arrival range: $error');
    } finally {
      _syncingArrivalRange = false;
    }
  }

  Future<void> _turnOnArrivalAlerts() async {
    final allowed = await ArrivalGeofenceService.instance.requestPermissions();
    if (!allowed) {
      _showMessage(
        'Arrival alerts need notifications and location set to "Allow all the time".',
      );
    }
    await _syncArrivalRange();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    ArrivalNotificationService.instance.checkInRequests.removeListener(
      _openCheckInForm,
    );
    _api.close();
    _fullNameController.dispose();
    _registerDobController.dispose();
    _contactController.dispose();
    _lookupCodeController.dispose();
    _lookupDobController.dispose();
    super.dispose();
  }

  Future<void> _loadClinics() async {
    setState(() {
      _loadingClinics = true;
      _clinicError = null;
    });

    try {
      final clinics = await _api.getClinics();
      if (!mounted) return;
      setState(() {
        _clinics = clinics;
        if (!_clinics.any((c) => c['clinicCode'] == _selectedClinicCode)) {
          _selectedClinicCode = null;
        }
        _loadingClinics = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _loadingClinics = false;
        _clinicError = error.toString();
      });
    }
  }

  void _showMessage(String message) {
    if (!mounted) return;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(message)));
  }

  String? _validateRequired(String? value, String label) {
    if (value == null || value.trim().isEmpty) return '$label is required.';
    return null;
  }

  String? _validateDate(String? value) {
    final text = value?.trim() ?? '';
    final regex = RegExp(r'^\d{4}-\d{2}-\d{2}$');
    if (!regex.hasMatch(text)) return 'Use YYYY-MM-DD format.';
    final parsed = DateTime.tryParse(text);
    if (parsed == null || parsed.toIso8601String().substring(0, 10) != text) {
      return 'Enter a valid calendar date.';
    }
    return null;
  }

  Future<void> _registerPatient() async {
    if (!_registerFormKey.currentState!.validate()) return;
    setState(() => _busy = true);

    try {
      final data = await _api.registerPatient(
        fullName: _fullNameController.text.trim(),
        dateOfBirth: _registerDobController.text.trim(),
        contactNumber: _contactController.text.trim(),
      );
      final patient = Map<String, dynamic>.from(data['patient'] as Map);
      final dob = _registerDobController.text.trim();

      if (!mounted) return;
      setState(() {
        _patient = patient;
        _patientDateOfBirth = dob;
        _lookupCodeController.text = patient['patientCode']?.toString() ?? '';
        _lookupDobController.text = dob;
      });
      await _submitCheckIn();
    } catch (error) {
      _showMessage(error.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _lookupPatient() async {
    if (!_lookupFormKey.currentState!.validate()) return;
    setState(() => _busy = true);

    try {
      final dob = _lookupDobController.text.trim();
      final data = await _api.lookupPatient(
        patientCode: _lookupCodeController.text.trim(),
        dateOfBirth: dob,
      );
      final patient = Map<String, dynamic>.from(data['patient'] as Map);

      if (!mounted) return;
      setState(() {
        _patient = patient;
        _patientDateOfBirth = dob;
      });
      await _submitCheckIn();
    } catch (error) {
      _showMessage(error.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _checkIn() async {
    setState(() => _busy = true);
    try {
      await _submitCheckIn();
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  // Checks the current patient into the selected clinic, then loads the live
  // queue position and directions. Callers manage the busy flag.
  Future<void> _submitCheckIn() async {
    final patient = _patient;
    final clinicCode = _selectedClinicCode;
    final dob = _patientDateOfBirth;

    if (patient == null || dob == null) {
      _showMessage('Register or verify a patient profile first.');
      return;
    }
    if (clinicCode == null || clinicCode.isEmpty) {
      _showMessage('No active clinic is available. Refresh the clinic list.');
      return;
    }

    try {
      final data = await _api.checkIn(
        patientCode: patient['patientCode'].toString(),
        dateOfBirth: dob,
        clinicCode: clinicCode,
        arrivalMethod: _openedFromArrivalNotification
            ? 'GEOFENCE_PROMPT'
            : 'MANUAL',
      );
      final ticket = Map<String, dynamic>.from(data['ticket'] as Map);
      final clinic = Map<String, dynamic>.from(data['clinic'] as Map);

      if (!mounted) return;
      setState(() {
        _ticket = ticket;
        _ticketClinic = clinic;
        _queueStatusResult = null;
        _openedFromArrivalNotification = false;
        _selectedTab = 1;
      });
      _showMessage('Check-in completed. Your queue ticket is ready.');
      await _refreshQueueStatus(silent: true);
    } catch (error) {
      if (error is ApiException &&
          error.data?['code'] == 'ACTIVE_QUEUE_EXISTS' &&
          error.data?['ticket'] is Map) {
        final existingTicket = Map<String, dynamic>.from(
          error.data!['ticket'] as Map,
        );
        final selectedClinic = _clinics
            .cast<Map<String, dynamic>?>()
            .firstWhere(
              (clinic) => clinic?['clinicCode'] == clinicCode,
              orElse: () => null,
            );
        if (!mounted) return;
        setState(() {
          _ticket = existingTicket;
          _ticketClinic = selectedClinic == null
              ? <String, dynamic>{'clinicName': existingTicket['clinicName']}
              : selectedClinic;
          _queueStatusResult = null;
          _selectedTab = 1;
        });
        _showMessage(error.message);
        await _refreshQueueStatus(silent: true);
      } else {
        _showMessage(error.toString());
      }
    }
  }

  Future<void> _refreshQueueStatus({bool silent = false}) async {
    final code = _patient?['patientCode']?.toString() ?? '';
    final dob = _patientDateOfBirth ?? '';
    final token = _ticket?['tokenNumber']?.toString() ?? '';
    final queueDate = _ticket?['queueDate']?.toString() ?? '';
    if (code.isEmpty || dob.isEmpty || token.isEmpty || queueDate.isEmpty) {
      if (!silent) _showMessage('No queue ticket yet. Check in first.');
      return;
    }

    if (!silent) setState(() => _busy = true);
    try {
      final data = await _api.getPatientQueueStatus(
        patientCode: code,
        dateOfBirth: dob,
        tokenNumber: token,
        queueDate: queueDate,
      );
      final ticket = Map<String, dynamic>.from(data['ticket'] as Map);
      final clinic = Map<String, dynamic>.from(data['clinic'] as Map);

      if (!mounted) return;
      setState(() {
        _ticket = ticket;
        _ticketClinic = clinic;
        _queueStatusResult = data;
      });
      if (!silent) _showMessage('Queue status updated.');
    } catch (error) {
      if (!silent) _showMessage(error.toString());
    } finally {
      if (mounted && !silent) setState(() => _busy = false);
    }
  }

  void _clearPatientSession() {
    setState(() {
      _patient = null;
      _patientDateOfBirth = null;
      _ticket = null;
      _ticketClinic = null;
      _queueStatusResult = null;
      _fullNameController.clear();
      _registerDobController.clear();
      _contactController.clear();
      _lookupCodeController.clear();
      _lookupDobController.clear();
    });
    _showMessage('Patient details cleared from this app session.');
  }

  // ---------------------------------------------------------------------------
  // Presentation. Everything below only lays out the state above; it calls the
  // same handlers (_registerPatient, _lookupPatient, _checkIn,
  // _refreshQueueStatus, _loadClinics, _clearPatientSession) as before.

  /// How far the first card overlaps the bottom of the header.
  static const double _headerOverlap = 64;

  double _headerHeight(BuildContext context) {
    final media = MediaQuery.of(context);
    final body = (media.size.height * 0.30).clamp(240.0, 300.0);
    return body + media.padding.top;
  }

  String get _firstName => (_patient?['fullName']?.toString() ?? '')
      .trim()
      .split(RegExp(r'\s+'))
      .first;

  ({String title, String subtitle}) get _headerText {
    if (_selectedTab == 1) {
      return (
        title: 'Your queue status',
        subtitle: "We'll keep you updated while you wait.",
      );
    }
    if (_patient != null) {
      return (
        title: _firstName.isEmpty ? 'Hello!' : 'Hello, $_firstName!',
        subtitle: 'Choose your clinic and confirm your check-in.',
      );
    }
    return (
      title: 'Welcome to EVMC OPD',
      subtitle: 'Register or verify, then check in to a clinic.',
    );
  }

  Map<String, dynamic>? get _liveTicket {
    final statusResult = _queueStatusResult;
    return statusResult?['ticket'] is Map
        ? Map<String, dynamic>.from(statusResult!['ticket'] as Map)
        : _ticket;
  }

  Map<String, dynamic>? get _liveClinic {
    final statusResult = _queueStatusResult;
    return statusResult?['clinic'] is Map
        ? Map<String, dynamic>.from(statusResult!['clinic'] as Map)
        : _ticketClinic;
  }

  @override
  Widget build(BuildContext context) {
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        body: IndexedStack(
          index: _selectedTab,
          children: <Widget>[_buildCheckInTab(), _buildQueueTab()],
        ),
        bottomNavigationBar: NavigationBar(
          selectedIndex: _selectedTab,
          onDestinationSelected: (index) =>
              setState(() => _selectedTab = index),
          destinations: const <NavigationDestination>[
            NavigationDestination(
              icon: Icon(Icons.how_to_reg_outlined),
              selectedIcon: Icon(Icons.how_to_reg),
              label: 'Check-in',
            ),
            NavigationDestination(
              icon: Icon(Icons.confirmation_number_outlined),
              selectedIcon: Icon(Icons.confirmation_number),
              label: 'My Queue',
            ),
          ],
        ),
      ),
    );
  }

  /// Header photo plus the tab's cards, with the first card overlapping the
  /// header's curved edge.
  Widget _tabPage({required List<Widget> children}) {
    final header = _headerText;
    return ListView(
      padding: EdgeInsets.zero,
      children: <Widget>[
        QGuideHeader(
          title: header.title,
          subtitle: header.subtitle,
          height: _headerHeight(context),
          bottomInset: _headerOverlap,
          onRefresh: _busy ? null : _loadClinics,
          refreshTooltip: 'Refresh clinics',
        ),
        Transform.translate(
          offset: const Offset(0, -_headerOverlap),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: children,
            ),
          ),
        ),
      ],
    );
  }

  Widget _busySpinner() {
    return const SizedBox(
      width: 18,
      height: 18,
      child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
    );
  }

  // ---------------------------------------------------------------- Check-in

  Widget _buildCheckInTab() {
    final alerts = <Widget>[
      if (_arrivalAlertsNeedPermission) ...<Widget>[
        const SizedBox(height: 16),
        _arrivalAlertsCard(),
      ],
      if (_clinicError != null) ...<Widget>[
        const SizedBox(height: 16),
        _errorCard(_clinicError!),
      ],
    ];

    if (_patient == null) {
      return _tabPage(
        children: <Widget>[
          _welcomeCard(),
          ...alerts,
          const SizedBox(height: 16),
          QCard(
            child: Form(
              key: _registerFormKey,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: <Widget>[
                  const CardHeading(
                    icon: Icons.person_add_alt_1_outlined,
                    title: 'New patient',
                    subtitle: 'Enter your details and choose the clinic you are visiting. Your patient code and queue ticket will be generated after you submit.',
                  ),
                  const SizedBox(height: 18),
                  TextFormField(
                    controller: _fullNameController,
                    textCapitalization: TextCapitalization.words,
                    decoration: const InputDecoration(
                      labelText: 'Full name',
                      prefixIcon: Icon(Icons.person_outline),
                    ),
                    validator: (value) {
                      final error = _validateRequired(value, 'Full name');
                      if (error != null) return error;
                      if (value!.trim().length < 2 ||
                          value.trim().length > 150) {
                        return 'Enter a name between 2 and 150 characters.';
                      }
                      return null;
                    },
                  ),
                  const SizedBox(height: 12),
                  TextFormField(
                    controller: _registerDobController,
                    keyboardType: TextInputType.datetime,
                    decoration: const InputDecoration(
                      labelText: 'Date of birth',
                      hintText: 'YYYY-MM-DD',
                      prefixIcon: Icon(Icons.calendar_today_outlined),
                    ),
                    validator: _validateDate,
                  ),
                  const SizedBox(height: 12),
                  TextFormField(
                    controller: _contactController,
                    keyboardType: TextInputType.phone,
                    decoration: const InputDecoration(
                      labelText: 'Contact number (optional)',
                      prefixIcon: Icon(Icons.phone_outlined),
                    ),
                  ),
                  const SizedBox(height: 12),
                  _clinicDropdown(),
                  const SizedBox(height: 18),
                  FilledButton.icon(
                    onPressed: _busy ? null : _registerPatient,
                    icon: _busy
                        ? _busySpinner()
                        : const Icon(Icons.person_add_alt_1),
                    label: const Text('Register and check in'),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 16),
          QCard(
            child: Form(
              key: _lookupFormKey,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: <Widget>[
                  const CardHeading(
                    icon: Icons.badge_outlined,
                    title: 'Returning patient',
                    subtitle: 'Verify your profile with your patient code and date of birth, then choose the clinic you are visiting.',
                  ),
                  const SizedBox(height: 18),
                  TextFormField(
                    controller: _lookupCodeController,
                    textCapitalization: TextCapitalization.characters,
                    decoration: const InputDecoration(
                      labelText: 'Patient code',
                      prefixIcon: Icon(Icons.badge_outlined),
                    ),
                    validator: (value) =>
                        _validateRequired(value, 'Patient code'),
                  ),
                  const SizedBox(height: 12),
                  TextFormField(
                    controller: _lookupDobController,
                    keyboardType: TextInputType.datetime,
                    decoration: const InputDecoration(
                      labelText: 'Date of birth',
                      hintText: 'YYYY-MM-DD',
                      prefixIcon: Icon(Icons.calendar_today_outlined),
                    ),
                    validator: _validateDate,
                  ),
                  const SizedBox(height: 12),
                  _clinicDropdown(),
                  const SizedBox(height: 18),
                  OutlinedButton.icon(
                    onPressed: _busy ? null : _lookupPatient,
                    icon: const Icon(Icons.verified_user_outlined),
                    label: const Text('Verify and check in'),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 8),
        ],
      );
    }

    return _tabPage(
      children: <Widget>[
        _patientCard(),
        ...alerts,
        const SizedBox(height: 16),
        QCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              const CardHeading(
                icon: Icons.local_hospital_outlined,
                title: 'Check in to a clinic',
                subtitle: 'Choose the clinic you are visiting.',
              ),
              const SizedBox(height: 16),
              _clinicSelector(),
              const SizedBox(height: 18),
              FilledButton.icon(
                onPressed: _busy ? null : _checkIn,
                icon: _busy
                    ? _busySpinner()
                    : const Icon(Icons.check_circle_outline),
                label: const Text('Confirm check-in'),
              ),
              const SizedBox(height: 10),
              OutlinedButton.icon(
                onPressed: _busy ? null : _clearPatientSession,
                icon: const Icon(Icons.logout),
                label: const Text('Clear patient details'),
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),
        const InfoBanner(
          icon: Icons.lock_outline_rounded,
          child: Text(
            'You can check in here at any time. Your location stays on this phone and is not sent to Q-Guide.',
          ),
        ),
        const SizedBox(height: 8),
      ],
    );
  }

  Widget _welcomeCard() {
    return const QCard(
      radius: 24,
      padding: EdgeInsets.all(20),
      child: CardHeading(
        icon: Icons.local_hospital_outlined,
        title: 'Welcome to Q-Guide',
        subtitle: 'Outpatient Department (OPD) check-in. Get your queue ticket in a few steps.',
      ),
    );
  }

  Widget _arrivalAlertsCard() {
    return QCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          const CardHeading(
            icon: Icons.notifications_active_outlined,
            title: 'Get notified when you arrive',
            subtitle: 'Q-Guide can notify you to check in when you reach the hospital, even when the app is closed. Allow notifications, then choose "Allow all the time" for location. Your location stays on this phone and is not sent to Q-Guide.',
          ),
          const SizedBox(height: 16),
          FilledButton.icon(
            onPressed: _turnOnArrivalAlerts,
            icon: const Icon(Icons.notifications_active_outlined),
            label: const Text('Turn on arrival alerts'),
          ),
        ],
      ),
    );
  }

  Widget _patientCard() {
    final patient = _patient!;
    return QCard(
      radius: 24,
      padding: const EdgeInsets.all(20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
            decoration: BoxDecoration(
              color: const Color(0xFFE2F6EA),
              borderRadius: BorderRadius.circular(999),
            ),
            child: const Row(
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                Icon(
                  Icons.verified_rounded,
                  color: Color(0xFF1B7F4B),
                  size: 16,
                ),
                SizedBox(width: 5),
                Text(
                  'Profile verified',
                  style: TextStyle(
                    color: Color(0xFF1B7F4B),
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          Text(
            patient['fullName']?.toString() ?? 'Patient',
            style: const TextStyle(
              fontSize: 20,
              fontWeight: FontWeight.w700,
              color: QGuideColors.navy,
            ),
          ),
          const SizedBox(height: 10),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
            decoration: BoxDecoration(
              color: QGuideColors.background,
              borderRadius: BorderRadius.circular(12),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                const Text(
                  'PATIENT CODE',
                  style: TextStyle(
                    fontSize: 10.5,
                    letterSpacing: 1.2,
                    fontWeight: FontWeight.w600,
                    color: QGuideColors.muted,
                  ),
                ),
                SelectableText(
                  '${patient['patientCode'] ?? ''}',
                  style: const TextStyle(
                    fontSize: 17,
                    fontWeight: FontWeight.w700,
                    color: QGuideColors.teal,
                    letterSpacing: 0.5,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 10),
          const Text(
            'Keep this code private. This prototype holds the verified profile in memory only for the current app session.',
            style: TextStyle(fontSize: 12, color: QGuideColors.muted),
          ),
        ],
      ),
    );
  }

  Widget _clinicSelector() {
    if (_loadingClinics) {
      return const Padding(
        padding: EdgeInsets.all(16),
        child: Center(child: CircularProgressIndicator()),
      );
    }
    if (_clinics.isEmpty) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Text(
            _clinicError ?? 'No active clinics were returned by the API.',
            style: const TextStyle(color: QGuideColors.muted),
          ),
          const SizedBox(height: 10),
          OutlinedButton.icon(
            onPressed: _busy ? null : _loadClinics,
            icon: const Icon(Icons.refresh),
            label: const Text('Refresh clinics'),
          ),
        ],
      );
    }
    return _clinicDropdown();
  }

  Widget _clinicDropdown() {
    if (_loadingClinics) {
      return const Padding(
        padding: EdgeInsets.all(12),
        child: Center(child: CircularProgressIndicator()),
      );
    }

    return DropdownButtonFormField<String>(
      value:
          _clinics.any((clinic) => clinic['clinicCode'] == _selectedClinicCode)
          ? _selectedClinicCode
          : null,
      isExpanded: true,
      borderRadius: BorderRadius.circular(14),
      dropdownColor: Colors.white,
      decoration: const InputDecoration(
        labelText: 'Choose OPD clinic',
        prefixIcon: Icon(Icons.local_hospital_outlined),
      ),
      items: _clinics.map((clinic) {
        final code = clinic['clinicCode']?.toString() ?? '';
        final name = clinic['clinicName']?.toString() ?? code;
        return DropdownMenuItem<String>(
          value: code,
          child: Text('$name ($code)', overflow: TextOverflow.ellipsis),
        );
      }).toList(),
      validator: (value) => value == null || value.isEmpty
          ? 'Choose the clinic you are visiting.'
          : null,
      onChanged: _busy
          ? null
          : (value) {
              setState(() => _selectedClinicCode = value);
            },
    );
  }

  Widget _errorCard(String message) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: const Color(0xFFFFF1F0),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: const Color(0xFFF5C9C5)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          const Icon(Icons.error_outline_rounded, color: Color(0xFF9D2525)),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              message,
              style: const TextStyle(color: Color(0xFF9D2525), fontSize: 13),
            ),
          ),
        ],
      ),
    );
  }

  // ---------------------------------------------------------------- My Queue

  Widget _buildQueueTab() {
    final ticket = _liveTicket;

    if (ticket == null) {
      return _tabPage(
        children: <Widget>[
          QCard(
            radius: 24,
            padding: const EdgeInsets.fromLTRB(22, 28, 22, 22),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: <Widget>[
                Center(
                  child: Container(
                    width: 64,
                    height: 64,
                    decoration: const BoxDecoration(
                      color: QGuideColors.infoBackground,
                      shape: BoxShape.circle,
                    ),
                    child: const Icon(
                      Icons.confirmation_number_outlined,
                      color: QGuideColors.teal,
                      size: 30,
                    ),
                  ),
                ),
                const SizedBox(height: 14),
                const Text(
                  'No ticket yet',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 18,
                    fontWeight: FontWeight.w700,
                    color: QGuideColors.navy,
                  ),
                ),
                const SizedBox(height: 6),
                const Text(
                  'After check-in, your queue ticket will appear here.',
                  textAlign: TextAlign.center,
                  style: TextStyle(color: QGuideColors.muted, fontSize: 13),
                ),
                const SizedBox(height: 20),
                FilledButton.icon(
                  onPressed: () => setState(() => _selectedTab = 0),
                  icon: const Icon(Icons.how_to_reg),
                  label: const Text('Go to check-in'),
                ),
              ],
            ),
          ),
        ],
      );
    }

    return _tabPage(
      children: <Widget>[
        _ticketCard(ticket, _liveClinic),
        const SizedBox(height: 22),
        const Padding(
          padding: EdgeInsets.only(left: 4, bottom: 10),
          child: Text(
            'Quick actions',
            style: TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.w700,
              color: QGuideColors.navy,
            ),
          ),
        ),
        Row(
          children: <Widget>[
            Expanded(
              child: QuickActionCard(
                icon: Icons.how_to_reg_outlined,
                label: 'Check-in',
                onTap: () => setState(() => _selectedTab = 0),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: QuickActionCard(
                icon: Icons.refresh_rounded,
                label: 'Refresh',
                onTap: _busy ? null : () => _refreshQueueStatus(),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: QuickActionCard(
                icon: Icons.local_hospital_outlined,
                label: 'Clinics',
                onTap: _busy ? null : _loadClinics,
              ),
            ),
          ],
        ),
        const SizedBox(height: 20),
        const InfoBanner(
          icon: Icons.campaign_outlined,
          title: 'Please stay near the OPD',
          child: Text(
            'Keep this screen open and listen for your number. Tap Refresh to update your status.',
          ),
        ),
        const SizedBox(height: 8),
      ],
    );
  }

  Widget _ticketCard(
    Map<String, dynamic> ticket,
    Map<String, dynamic>? clinic,
  ) {
    final status = ticket['status']?.toString() ?? 'UNKNOWN';
    final token = ticket['tokenNumber']?.toString() ?? 'Ticket pending';
    final clinicName =
        clinic?['clinicName']?.toString() ??
        ticket['clinicName']?.toString() ??
        'OPD clinic';
    final position = int.tryParse('${ticket['position'] ?? ''}');
    final queueDate = _shortDate(ticket['queueDate']?.toString());

    // Only values the API actually returns are shown.
    final stats = <StatTile>[
      if (position != null)
        StatTile(label: 'Your position', value: '#$position'),
      if (position != null)
        StatTile(label: 'Ahead of you', value: '${position - 1}'),
      if (queueDate != null) StatTile(label: 'Queue date', value: queueDate),
    ];

    return QCard(
      radius: 24,
      padding: const EdgeInsets.fromLTRB(20, 20, 20, 20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              const Expanded(
                child: Text(
                  'YOUR QUEUE NUMBER',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 11.5,
                    letterSpacing: 1.6,
                    fontWeight: FontWeight.w600,
                    color: QGuideColors.muted,
                  ),
                ),
              ),
              const SizedBox(width: 8),
              StatusPill(status: status),
            ],
          ),
          const SizedBox(height: 6),
          SizedBox(
            width: double.infinity,
            child: FittedBox(
              fit: BoxFit.scaleDown,
              alignment: Alignment.centerLeft,
              child: Text(
                token,
                style: const TextStyle(
                  fontSize: 56,
                  fontWeight: FontWeight.w800,
                  color: QGuideColors.navy,
                  height: 1.1,
                ),
              ),
            ),
          ),
          const SizedBox(height: 4),
          Text(
            clinicName,
            style: const TextStyle(
              fontSize: 15,
              fontWeight: FontWeight.w600,
              color: QGuideColors.teal,
            ),
          ),
          const SizedBox(height: 18),
          _queueProgress(status),
          if (stats.isNotEmpty) ...<Widget>[
            const SizedBox(height: 16),
            const Divider(height: 1, color: Color(0xFFE2E8F0)),
            const SizedBox(height: 16),
            Row(
              children: <Widget>[
                for (var i = 0; i < stats.length; i++) ...<Widget>[
                  if (i > 0) const SizedBox(width: 8),
                  Expanded(child: stats[i]),
                ],
              ],
            ),
          ],
        ],
      ),
    );
  }

  /// Waiting 25% → Called 50% → In service 75% → Done 100%.
  Widget _queueProgress(String status) {
    const steps = <String>['Waiting', 'Called', 'In service', 'Done'];
    const order = <String>['WAITING', 'CALLED', 'IN_SERVICE', 'COMPLETED'];
    final index = order.indexOf(status);
    final inactive = index < 0;

    return Column(
      children: <Widget>[
        ClipRRect(
          borderRadius: BorderRadius.circular(99),
          child: LinearProgressIndicator(
            value: inactive ? 1 : (index + 1) / steps.length,
            minHeight: 8,
            backgroundColor: const Color(0xFFE2E8F0),
            color: inactive
                ? StatusPill.colorsFor(status).foreground
                      .withValues(alpha: 0.35)
                : QGuideColors.teal,
          ),
        ),
        const SizedBox(height: 8),
        if (inactive)
          const Align(
            alignment: Alignment.centerLeft,
            child: Text(
              'This ticket is no longer active.',
              style: TextStyle(fontSize: 12, color: QGuideColors.muted),
            ),
          )
        else
          Row(
            children: <Widget>[
              for (var i = 0; i < steps.length; i++)
                Expanded(
                  child: Text(
                    steps[i],
                    textAlign: i == 0
                        ? TextAlign.left
                        : i == steps.length - 1
                        ? TextAlign.right
                        : TextAlign.center,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 11,
                      fontWeight: i <= index
                          ? FontWeight.w600
                          : FontWeight.w400,
                      color: i <= index
                          ? QGuideColors.teal
                          : QGuideColors.muted,
                    ),
                  ),
                ),
            ],
          ),
      ],
    );
  }

  String? _shortDate(String? isoDate) {
    final parsed = isoDate == null ? null : DateTime.tryParse(isoDate);
    if (parsed == null) return isoDate;
    const months = <String>[
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ];
    return '${months[parsed.month - 1]} ${parsed.day}';
  }
}
