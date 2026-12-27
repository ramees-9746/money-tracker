// Builds my-money-widget.apk. Run: node widget/build.mjs   (raise versionCode in AndroidManifest.xml for each new version)
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';

process.chdir(import.meta.dirname);
const sdk = process.env.ANDROID_BUILD_TOOLS ?? join(homedir(), 'android-build-tools');
const tools = join(sdk, 'build-tools', 'android-16'), androidJar = join(sdk, 'platform', 'android-36', 'android.jar');
const jb = 'C:/Program Files/JetBrains';
const java = [process.env.JAVA_HOME, ...(existsSync(jb) ? readdirSync(jb).sort().reverse().map((d) => join(jb, d, 'jbr')) : [])]
  .find((d) => d && existsSync(join(d, 'bin', 'javac.exe')));
if (!java || !existsSync(androidJar)) throw new Error('Java or the Android build tools were not found.');
const run = (exe, ...args) => execFileSync(exe, args, { stdio: ['ignore', 'inherit', 'inherit'] });
const jdk = (name) => join(java, 'bin', name + '.exe');
const files = (dir, ext) => readdirSync(dir, { recursive: true }).filter((f) => f.endsWith(ext)).map((f) => join(dir, f));

rmSync('out', { recursive: true, force: true });
for (const d of ['gen', 'classes', 'dex']) mkdirSync(join('out', d), { recursive: true });
run(join(tools, 'aapt2.exe'), 'compile', '--dir', 'res', '-o', 'out/res.zip');
run(join(tools, 'aapt2.exe'), 'link', '-o', 'out/base.apk', '-I', androidJar, '--manifest', 'AndroidManifest.xml', '--java', 'out/gen', 'out/res.zip');
run(jdk('javac'), '-nowarn', '-Xlint:-options', '-source', '8', '-target', '8', '-encoding', 'UTF-8', '-bootclasspath', androidJar + ';' + join(tools, 'core-lambda-stubs.jar'),
  '-d', 'out/classes', ...files('src', '.java'), ...files('out/gen', '.java'));
run(jdk('java'), '-cp', join(tools, 'lib', 'd8.jar'), 'com.android.tools.r8.D8', '--release', '--min-api', '26', '--lib', androidJar, '--output', 'out/dex', ...files('out/classes', '.class'));
copyFileSync('out/dex/classes.dex', 'classes.dex'); // aapt stores the path as given
run(join(tools, 'aapt.exe'), 'add', 'out/base.apk', 'classes.dex');
rmSync('classes.dex');
run(join(tools, 'zipalign.exe'), '-f', '4', 'out/base.apk', 'out/aligned.apk');

// Every version needs the same key, or the phone refuses the update. Never upload the signing folder.
if (!existsSync('signing/key.p12')) {
  mkdirSync('signing', { recursive: true });
  writeFileSync('signing/password.txt', randomBytes(18).toString('hex'));
  run(jdk('keytool'), '-genkeypair', '-keystore', 'signing/key.p12', '-storetype', 'PKCS12', '-alias', 'widget', '-keyalg', 'RSA', '-keysize', '3072',
    '-validity', '18000', '-dname', 'CN=My Money Widget', '-storepass:file', 'signing/password.txt');
}
const signer = join(tools, 'lib', 'apksigner.jar');
run(jdk('java'), '-jar', signer, 'sign', '--ks', 'signing/key.p12', '--ks-pass', 'file:signing/password.txt', '--v4-signing-enabled', 'false', '--out', 'my-money-widget.apk', 'out/aligned.apk');
run(jdk('java'), '-jar', signer, 'verify', '--min-sdk-version', '26', 'my-money-widget.apk');
console.log(`Built my-money-widget.apk (${Math.round(statSync('my-money-widget.apk').size / 1024)} KB)`);
