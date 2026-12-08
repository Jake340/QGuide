# Q-Guide Android App

The optional patient app, which uses geofencing to notify patients on arrival.
See the [main README](../README.md) for the project layout.

```
flutter run                  Run on a connected phone or emulator
flutter analyze              Check the code
```

Set the backend address with
`--dart-define=QGUIDE_API_BASE_URL=http://YOUR_PC_ADDRESS:3000/api`. The Android
emulator uses `http://10.0.2.2:3000/api` by default.
