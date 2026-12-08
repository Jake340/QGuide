import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';

/// Shows the "Welcome! Complete your check-in" notification when the patient
/// enters the arrival range. Tapping it opens the check-in form.
class ArrivalNotificationService {
  ArrivalNotificationService._();

  static final ArrivalNotificationService instance =
      ArrivalNotificationService._();

  static const String checkInPayload = 'open_check_in';
  static const int _welcomeNotificationId = 1001;

  final FlutterLocalNotificationsPlugin _plugin =
      FlutterLocalNotificationsPlugin();

  /// Notifies listeners each time the patient taps the welcome notification.
  final ValueNotifier<int> checkInRequests = ValueNotifier<int>(0);

  bool _initialized = false;

  bool get _supported =>
      !kIsWeb && defaultTargetPlatform == TargetPlatform.android;

  Future<void> initialize() async {
    if (!_supported || _initialized) return;

    try {
      await _plugin.initialize(
        settings: const InitializationSettings(
          android: AndroidInitializationSettings('ic_notification'),
        ),
        onDidReceiveNotificationResponse: (response) {
          if (response.payload == checkInPayload) checkInRequests.value++;
        },
      );
      _initialized = true;

      final launch = await _plugin.getNotificationAppLaunchDetails();
      if (launch?.didNotificationLaunchApp == true &&
          launch?.notificationResponse?.payload == checkInPayload) {
        checkInRequests.value++;
      }
    } catch (error) {
      debugPrint('Notifications unavailable: $error');
    }
  }

  Future<void> showWelcomeNotification() async {
    if (!_initialized) return;

    try {
      await _plugin.show(
        id: _welcomeNotificationId,
        title: 'Welcome! Complete your check-in',
        body: 'Tap to fill in your details and choose your clinic.',
        notificationDetails: const NotificationDetails(
          android: AndroidNotificationDetails(
            'qguide_arrival',
            'Arrival check-in',
            channelDescription: 'Reminds patients to complete check-in.',
            importance: Importance.high,
            priority: Priority.high,
          ),
        ),
        payload: checkInPayload,
      );
    } catch (error) {
      debugPrint('Could not show welcome notification: $error');
    }
  }
}
