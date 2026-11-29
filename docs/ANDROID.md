# Android development

Hyperforest bundles the shared React UI and Rust WebAssembly domain in a Tauri
Android app. Tauri's native Rust shell stores the workspace in Android's
app-private files. The app opens directly into the workspace on first launch.

## Build and install a debug APK

Install the repository's [usual development tools](DEVELOPMENT.md) plus
[Tauri's Android prerequisites](https://v2.tauri.app/start/prerequisites/#android),
including the Android SDK, a side-by-side NDK, and the Rust Android targets.
Point `ANDROID_HOME` at the SDK and `NDK_HOME` at the installed NDK.
Set `JAVA_HOME` to a JDK with `javac`. Android Studio's bundled `jbr`
directory works when it includes the compiler.

```sh
npm ci
npm run android:init
npm run android:build -- --debug --apk --target aarch64
```

Use `--target x86_64` for an x86-64 emulator. To build for both, pass
`--target aarch64 --target x86_64`. Start an emulator in Android Studio's
Device Manager, then drag the APK from
`src-tauri/gen/android/app/build/outputs/apk/` onto the emulator, or install it
with `adb install -r <path-to-apk>`.

The generated Gradle project is local to the checkout. For live reload, run
`npm run android:dev -- --open` to start Vite and open the project in Android
Studio.

For a smoke test, launch the installed APK in airplane mode, create a hypertree
and a thought, then force-stop Hyperforest and relaunch it. Both should still
be present. Android ZIP transfer and the touch-specific graph controls belong
to the next development milestones.
