import 'package:flutter/foundation.dart';
import 'package:native_geofence/native_geofence.dart';
import 'package:permission_handler/permission_handler.dart';

import '../notifications/arrival_notification_service.dart';

const String _geofenceId = 'evmc_opd';

/// Runs in a background isolate, even when the app is closed.
@pragma('vm:entry-point')
Future<void> onArrivalGeofenceTriggered(GeofenceCallbackParams params) async {
  if (params.event != GeofenceEvent.enter) return;
  await ArrivalNotificationService.instance.initialize();
  await ArrivalNotificationService.instance.showWelcomeNotification();
}

/// Asks Android to watch the arrival range set by the administrator. Android
/// compares the location on the phone, so it is never sent to the API.
class ArrivalGeofenceService {
  ArrivalGeofenceService._();

  static final ArrivalGeofenceService instance = ArrivalGeofenceService._();

  bool _rearmed = false;

  bool get supported =>
      !kIsWeb && defaultTargetPlatform == TargetPlatform.android;

  Future<void> initialize() async {
    if (!supported) return;
    try {
      await NativeGeofenceManager.instance.initialize();
    } catch (error) {
      debugPrint('Geofencing unavailable: $error');
    }
  }

  Future<bool> hasPermissions() async {
    if (!supported) return false;
    return await Permission.locationAlways.isGranted &&
        await Permission.notification.isGranted;
  }

  /// Android only offers "Allow all the time" after location is first allowed
  /// while the app is in use, so the two requests have to run in this order.
  Future<bool> requestPermissions() async {
    if (!supported) return false;

    final notification = await Permission.notification.request();
    final location = await Permission.locationWhenInUse.request();
    if (notification.isPermanentlyDenied || location.isPermanentlyDenied) {
      await openAppSettings();
      return false;
    }
    if (!notification.isGranted || !location.isGranted) return false;

    final always = await Permission.locationAlways.request();
    if (always.isPermanentlyDenied) await openAppSettings();
    return always.isGranted;
  }

  /// Matches the geofence on this phone to the API [settings].
  Future<void> sync(Map<String, dynamic> settings) async {
    if (!supported) return;

    final manager = NativeGeofenceManager.instance;
    final registered = await manager.getRegisteredGeofences();
    final current = registered
        .where((geofence) => geofence.id == _geofenceId)
        .firstOrNull;

    final latitude = (settings['latitude'] as num?)?.toDouble();
    final longitude = (settings['longitude'] as num?)?.toDouble();
    final radius = (settings['radiusMeters'] as num?)?.toDouble();

    if (settings['enabled'] != true ||
        latitude == null ||
        longitude == null ||
        radius == null) {
      if (current != null) await manager.removeGeofenceById(_geofenceId);
      return;
    }

    if (current != null &&
        (current.location.latitude - latitude).abs() < 0.0000001 &&
        (current.location.longitude - longitude).abs() < 0.0000001 &&
        current.radiusMeters == radius) {
      // Android drops geofences when an app is force-stopped, which some phones
      // do on swipe-away, while the saved list above still shows them.
      if (!_rearmed) await manager.reCreateAfterReboot();
      _rearmed = true;
      return;
    }

    _rearmed = true;

    await manager.createGeofence(
      Geofence(
        id: _geofenceId,
        location: Location(latitude: latitude, longitude: longitude),
        radiusMeters: radius,
        triggers: const <GeofenceEvent>{GeofenceEvent.enter},
        iosSettings: const IosGeofenceSettings(),
        // Empty so that re-adding the geofence never repeats the notification
        // for a patient who is already inside the range.
        androidSettings: const AndroidGeofenceSettings(
          initialTriggers: <GeofenceEvent>{},
        ),
      ),
      onArrivalGeofenceTriggered,
    );
  }
}
