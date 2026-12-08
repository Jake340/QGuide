// Visual building blocks for the patient app. Presentation only: no API
// calls or state live here.
import 'package:flutter/material.dart';

class QGuideColors {
  QGuideColors._();

  static const navy = Color(0xFF16324F);
  static const deepNavy = Color(0xFF061630);
  static const teal = Color(0xFF167D8D);
  static const accent = Color(0xFF00A9B4);
  static const accentHover = Color(0xFF00C2CC);
  static const background = Color(0xFFF4F8FB);
  static const lightTeal = Color(0xFF7FE3E0);
  static const infoBackground = Color(0xFFE8F4F7);
  static const inputFill = Color(0xFFF1F5F9);
  static const muted = Color(0xFF64748B);

  static const cardShadow = <BoxShadow>[
    BoxShadow(color: Color(0x1416324F), blurRadius: 24, offset: Offset(0, 8)),
  ];
}

/// Photo header with a navy tint and a curved bottom edge.
class QGuideHeader extends StatelessWidget {
  const QGuideHeader({
    super.key,
    required this.title,
    required this.subtitle,
    required this.height,
    required this.bottomInset,
    this.onRefresh,
    this.refreshTooltip = 'Refresh',
  });

  final String title;
  final String subtitle;
  final double height;

  /// Space kept clear at the bottom for a card that overlaps the header.
  final double bottomInset;
  final VoidCallback? onRefresh;
  final String refreshTooltip;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: height,
      child: ClipPath(
        clipper: _CurvedBottomClipper(),
        child: Stack(
          fit: StackFit.expand,
          children: <Widget>[
            Image.asset(
              'assets/images/qguide-mobile-header.jpg',
              fit: BoxFit.cover,
              alignment: Alignment.topCenter,
            ),
            DecoratedBox(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: <Color>[
                    QGuideColors.deepNavy.withValues(alpha: 0.55),
                    QGuideColors.navy.withValues(alpha: 0.80),
                  ],
                ),
              ),
            ),
            SafeArea(
              bottom: false,
              child: Padding(
                padding: EdgeInsets.fromLTRB(20, 10, 14, bottomInset + 22),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    _brandRow(),
                    const Spacer(),
                    Text(
                      title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 26,
                        fontWeight: FontWeight.w700,
                        height: 1.2,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      subtitle,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        color: Colors.white.withValues(alpha: 0.85),
                        fontSize: 13.5,
                        height: 1.35,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _brandRow() {
    return Row(
      children: <Widget>[
        Container(
          width: 40,
          height: 40,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(12),
            gradient: const LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: <Color>[QGuideColors.accent, QGuideColors.teal],
            ),
            boxShadow: const <BoxShadow>[
              BoxShadow(
                color: Color(0x40000000),
                blurRadius: 10,
                offset: Offset(0, 4),
              ),
            ],
          ),
          child: const Text(
            'Q',
            style: TextStyle(
              color: Colors.white,
              fontSize: 20,
              fontWeight: FontWeight.w800,
              height: 1,
            ),
          ),
        ),
        const SizedBox(width: 12),
        const Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              Text(
                'Q-Guide',
                style: TextStyle(
                  color: Colors.white,
                  fontSize: 18,
                  fontWeight: FontWeight.w700,
                  height: 1.2,
                ),
              ),
              Text(
                'EVMC · Outpatient Department',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  color: QGuideColors.lightTeal,
                  fontSize: 11.5,
                  fontWeight: FontWeight.w500,
                ),
              ),
            ],
          ),
        ),
        Material(
          color: Colors.white.withValues(alpha: 0.18),
          shape: const CircleBorder(),
          clipBehavior: Clip.antiAlias,
          child: IconButton(
            tooltip: refreshTooltip,
            onPressed: onRefresh,
            icon: const Icon(Icons.refresh_rounded),
            color: Colors.white,
            disabledColor: Colors.white54,
          ),
        ),
      ],
    );
  }
}

class _CurvedBottomClipper extends CustomClipper<Path> {
  @override
  Path getClip(Size size) {
    const curve = 36.0;
    return Path()
      ..lineTo(0, size.height - curve)
      ..quadraticBezierTo(
        size.width * 0.5,
        size.height + curve * 0.6,
        size.width,
        size.height - curve,
      )
      ..lineTo(size.width, 0)
      ..close();
  }

  @override
  bool shouldReclip(covariant CustomClipper<Path> oldClipper) => false;
}

/// White rounded card with a soft shadow.
class QCard extends StatelessWidget {
  const QCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(18),
    this.radius = 20,
    this.color = Colors.white,
  });

  final Widget child;
  final EdgeInsetsGeometry padding;
  final double radius;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: padding,
      decoration: BoxDecoration(
        color: color,
        borderRadius: BorderRadius.circular(radius),
        boxShadow: QGuideColors.cardShadow,
      ),
      child: child,
    );
  }
}

/// Icon bubble + title (+ optional line of help text) at the top of a card.
class CardHeading extends StatelessWidget {
  const CardHeading({
    super.key,
    required this.icon,
    required this.title,
    this.subtitle,
  });

  final IconData icon;
  final String title;
  final String? subtitle;

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Container(
          width: 42,
          height: 42,
          decoration: BoxDecoration(
            color: QGuideColors.infoBackground,
            borderRadius: BorderRadius.circular(12),
          ),
          child: Icon(icon, color: QGuideColors.teal, size: 22),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Text(
                title,
                style: const TextStyle(
                  fontSize: 17,
                  fontWeight: FontWeight.w700,
                  color: QGuideColors.navy,
                ),
              ),
              if (subtitle != null) ...<Widget>[
                const SizedBox(height: 3),
                Text(
                  subtitle!,
                  style: const TextStyle(
                    fontSize: 12.5,
                    height: 1.45,
                    color: QGuideColors.muted,
                  ),
                ),
              ],
            ],
          ),
        ),
      ],
    );
  }
}

/// Coloured pill for a queue status (WAITING, CALLED, ...).
class StatusPill extends StatelessWidget {
  const StatusPill({super.key, required this.status});

  final String status;

  static ({Color background, Color foreground}) colorsFor(String status) {
    switch (status) {
      case 'WAITING':
        return (
          background: const Color(0xFFFFF4DB),
          foreground: const Color(0xFF9A6200),
        );
      case 'CALLED':
        return (
          background: const Color(0xFFEFE9FF),
          foreground: const Color(0xFF6B3FD4),
        );
      case 'IN_SERVICE':
        return (
          background: const Color(0xFFDDF4F5),
          foreground: QGuideColors.teal,
        );
      case 'COMPLETED':
        return (
          background: const Color(0xFFE2F6EA),
          foreground: const Color(0xFF1B7F4B),
        );
      case 'CANCELLED':
      case 'NO_SHOW':
        return (
          background: const Color(0xFFFDECEC),
          foreground: const Color(0xFFB42318),
        );
      default:
        return (
          background: const Color(0xFFEDF1F5),
          foreground: QGuideColors.muted,
        );
    }
  }

  @override
  Widget build(BuildContext context) {
    final colors = colorsFor(status);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
      decoration: BoxDecoration(
        color: colors.background,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          Container(
            width: 7,
            height: 7,
            decoration: BoxDecoration(
              color: colors.foreground,
              shape: BoxShape.circle,
            ),
          ),
          const SizedBox(width: 6),
          Text(
            status.replaceAll('_', ' '),
            style: TextStyle(
              color: colors.foreground,
              fontSize: 11.5,
              fontWeight: FontWeight.w700,
              letterSpacing: 0.6,
            ),
          ),
        ],
      ),
    );
  }
}

/// Small label/value block used in the ticket card's stats row.
class StatTile extends StatelessWidget {
  const StatTile({super.key, required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 10),
      decoration: BoxDecoration(
        color: QGuideColors.background,
        borderRadius: BorderRadius.circular(14),
      ),
      child: Column(
        children: <Widget>[
          FittedBox(
            fit: BoxFit.scaleDown,
            child: Text(
              value,
              style: const TextStyle(
                fontSize: 18,
                fontWeight: FontWeight.w700,
                color: QGuideColors.navy,
              ),
            ),
          ),
          const SizedBox(height: 2),
          FittedBox(
            fit: BoxFit.scaleDown,
            child: Text(
              label,
              maxLines: 1,
              style: const TextStyle(fontSize: 11, color: QGuideColors.muted),
            ),
          ),
        ],
      ),
    );
  }
}

/// Square-ish tappable card in the "Quick actions" row.
class QuickActionCard extends StatelessWidget {
  const QuickActionCard({
    super.key,
    required this.icon,
    required this.label,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final enabled = onTap != null;
    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
        boxShadow: QGuideColors.cardShadow,
      ),
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          borderRadius: BorderRadius.circular(18),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 6),
            child: Column(
              children: <Widget>[
                Container(
                  width: 40,
                  height: 40,
                  decoration: BoxDecoration(
                    color: QGuideColors.infoBackground,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Icon(
                    icon,
                    color: enabled ? QGuideColors.teal : Colors.black26,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w600,
                    color: enabled ? QGuideColors.navy : Colors.black38,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Light teal banner with a teal left edge and a round icon, for guidance
/// messages.
class InfoBanner extends StatelessWidget {
  const InfoBanner({
    super.key,
    required this.child,
    this.icon = Icons.info_outline_rounded,
    this.title,
  });

  final Widget child;
  final IconData icon;
  final String? title;

  @override
  Widget build(BuildContext context) {
    return ClipRRect(
      borderRadius: BorderRadius.circular(16),
      child: Container(
        width: double.infinity,
        decoration: const BoxDecoration(
          color: QGuideColors.infoBackground,
          border: Border(left: BorderSide(color: QGuideColors.teal, width: 5)),
        ),
        padding: const EdgeInsets.fromLTRB(14, 14, 16, 14),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Container(
              width: 36,
              height: 36,
              decoration: const BoxDecoration(
                color: QGuideColors.teal,
                shape: BoxShape.circle,
              ),
              child: Icon(icon, color: Colors.white, size: 20),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  if (title != null) ...<Widget>[
                    Text(
                      title!,
                      style: const TextStyle(
                        fontWeight: FontWeight.w700,
                        color: QGuideColors.navy,
                      ),
                    ),
                    const SizedBox(height: 3),
                  ],
                  DefaultTextStyle.merge(
                    style: const TextStyle(
                      fontSize: 13,
                      height: 1.5,
                      color: Color(0xFF334155),
                    ),
                    child: child,
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
