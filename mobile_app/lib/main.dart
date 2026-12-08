import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import 'core/geofence/arrival_geofence_service.dart';
import 'core/notifications/arrival_notification_service.dart';
import 'features/patient_home_screen.dart';
import 'features/widgets/qguide_ui.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  // Poppins is bundled in assets/google_fonts/, so the app never needs the
  // internet for fonts (the hospital Wi-Fi has no internet).
  GoogleFonts.config.allowRuntimeFetching = false;
  await ArrivalNotificationService.instance.initialize();
  await ArrivalGeofenceService.instance.initialize();
  runApp(const QGuideApp());
}

class QGuideApp extends StatelessWidget {
  const QGuideApp({super.key});

  @override
  Widget build(BuildContext context) {
    const navy = QGuideColors.navy;
    const teal = QGuideColors.teal;
    const accent = QGuideColors.accent;

    final base = ThemeData(useMaterial3: true);
    final textTheme = GoogleFonts.poppinsTextTheme(base.textTheme)
        .apply(bodyColor: const Color(0xFF1E293B), displayColor: navy);

    final fieldBorder = OutlineInputBorder(
      borderRadius: BorderRadius.circular(14),
      borderSide: BorderSide.none,
    );

    return MaterialApp(
      title: 'Q-Guide',
      debugShowCheckedModeBanner: false,
      theme: base.copyWith(
        colorScheme: ColorScheme.fromSeed(
          seedColor: teal,
          primary: accent,
          secondary: teal,
          tertiary: navy,
          surface: Colors.white,
        ),
        textTheme: textTheme,
        scaffoldBackgroundColor: QGuideColors.background,
        inputDecorationTheme: InputDecorationTheme(
          filled: true,
          fillColor: QGuideColors.inputFill,
          border: fieldBorder,
          enabledBorder: fieldBorder,
          focusedBorder: fieldBorder.copyWith(
            borderSide: const BorderSide(color: accent, width: 2),
          ),
          errorBorder: fieldBorder.copyWith(
            borderSide: const BorderSide(color: Color(0xFFD14343)),
          ),
          focusedErrorBorder: fieldBorder.copyWith(
            borderSide: const BorderSide(color: Color(0xFFD14343), width: 1.6),
          ),
          prefixIconColor: teal,
          labelStyle: const TextStyle(fontSize: 14.5),
          hintStyle: const TextStyle(fontSize: 14.5),
          floatingLabelStyle: const TextStyle(color: teal),
          contentPadding: const EdgeInsets.symmetric(
            horizontal: 16,
            vertical: 16,
          ),
        ),
        cardTheme: CardThemeData(
          elevation: 0,
          color: Colors.white,
          margin: EdgeInsets.zero,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(20),
          ),
        ),
        filledButtonTheme: FilledButtonThemeData(
          style:
              FilledButton.styleFrom(
                backgroundColor: accent,
                foregroundColor: Colors.white,
                disabledBackgroundColor: accent.withValues(alpha: 0.45),
                disabledForegroundColor: Colors.white,
                minimumSize: const Size.fromHeight(52),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(14),
                ),
                textStyle: GoogleFonts.poppins(
                  fontSize: 15,
                  fontWeight: FontWeight.w600,
                ),
              ).copyWith(
                overlayColor: WidgetStatePropertyAll(
                  QGuideColors.accentHover.withValues(alpha: 0.35),
                ),
              ),
        ),
        outlinedButtonTheme: OutlinedButtonThemeData(
          style: OutlinedButton.styleFrom(
            foregroundColor: teal,
            minimumSize: const Size.fromHeight(52),
            side: const BorderSide(color: teal, width: 1.4),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(14),
            ),
            textStyle: GoogleFonts.poppins(
              fontSize: 15,
              fontWeight: FontWeight.w600,
            ),
          ),
        ),
        progressIndicatorTheme: const ProgressIndicatorThemeData(color: teal),
        snackBarTheme: SnackBarThemeData(
          behavior: SnackBarBehavior.floating,
          backgroundColor: navy,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
        ),
        navigationBarTheme: NavigationBarThemeData(
          backgroundColor: Colors.white,
          surfaceTintColor: Colors.transparent,
          elevation: 8,
          shadowColor: const Color(0x2216324F),
          indicatorColor: accent.withValues(alpha: 0.15),
          indicatorShape: const StadiumBorder(),
          iconTheme: WidgetStateProperty.resolveWith(
            (states) => IconThemeData(
              color: states.contains(WidgetState.selected)
                  ? teal
                  : QGuideColors.muted,
            ),
          ),
          labelTextStyle: WidgetStateProperty.resolveWith(
            (states) => GoogleFonts.poppins(
              fontSize: 12,
              fontWeight: states.contains(WidgetState.selected)
                  ? FontWeight.w700
                  : FontWeight.w500,
              color: states.contains(WidgetState.selected)
                  ? teal
                  : QGuideColors.muted,
            ),
          ),
        ),
      ),
      home: const PatientHomeScreen(),
    );
  }
}
