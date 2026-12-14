import fs from "node:fs";
import path from "node:path";

const manifestPath = path.resolve("android/app/src/main/AndroidManifest.xml");
if (fs.existsSync(manifestPath)) {
  let xml = fs.readFileSync(manifestPath, "utf8");
  const perms = [
    '<uses-permission android:name="android.permission.INTERNET" />',
    '<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />',
    '<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />',
    '<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />',
    '<uses-permission android:name="android.permission.VIBRATE" />',
    '<uses-permission android:name="android.permission.CAMERA" />',
  ];
  for (const p of perms) {
    if (!xml.includes(p)) {
      xml = xml.replace("<application", `${p}\n    <application`);
    }
  }
  if (!xml.includes("android:usesCleartextTraffic")) {
    xml = xml.replace("<application", '<application android:usesCleartextTraffic="true"');
  }
  fs.writeFileSync(manifestPath, xml, "utf8");
  console.log("Updated AndroidManifest.xml with GPS, Network, Vibrate & Camera permissions.");
}

const stylesPath = path.resolve("android/app/src/main/res/values/styles.xml");
if (fs.existsSync(stylesPath)) {
  const styles = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="AppTheme" parent="Theme.AppCompat.Light.DarkActionBar">
        <item name="colorPrimary">#0b0e14</item>
        <item name="colorPrimaryDark">#0b0e14</item>
        <item name="colorAccent">#e5a93c</item>
        <item name="android:statusBarColor">#0b0e14</item>
        <item name="android:navigationBarColor">#0b0e14</item>
    </style>

    <style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">
        <item name="windowActionBar">false</item>
        <item name="windowNoTitle">true</item>
        <item name="android:background">@null</item>
        <item name="android:statusBarColor">#0b0e14</item>
        <item name="android:navigationBarColor">#0b0e14</item>
    </style>

    <style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">
        <item name="android:background">#0b0e14</item>
        <item name="android:statusBarColor">#0b0e14</item>
    </style>
</resources>
`;
  fs.writeFileSync(stylesPath, styles, "utf8");
  console.log("Updated styles.xml with Shinwari dark theme.");
}

const gradlePath = path.resolve("android/app/build.gradle");
if (fs.existsSync(gradlePath)) {
  let gradle = fs.readFileSync(gradlePath, "utf8");
  if (!gradle.includes("signingConfigs")) {
    const signingBlock = `
    signingConfigs {
        release {
            if (System.getenv("KEYSTORE_FILE")) {
                storeFile file(System.getenv("KEYSTORE_FILE"))
                storePassword System.getenv("KEYSTORE_PASSWORD")
                keyAlias System.getenv("KEY_ALIAS")
                keyPassword System.getenv("KEY_PASSWORD")
            }
        }
    }
`;
    gradle = gradle.replace("buildTypes {", `${signingBlock}\n    buildTypes {`);
    gradle = gradle.replace(
      "minifyEnabled false",
      "minifyEnabled false\n            signingConfig signingConfigs.release"
    );
    fs.writeFileSync(gradlePath, gradle, "utf8");
    console.log("Configured release signing in android/app/build.gradle.");
  }
}
