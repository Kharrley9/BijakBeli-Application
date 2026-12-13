/**
 * Signs Android release builds with the BijakBeli release key instead of the
 * debug key. The key and its passwords live in mobile/credentials/ (git-ignored):
 *   credentials/bijakbeli-release.jks
 *   credentials/keystore.properties  (storeFile, storePassword, keyAlias, keyPassword)
 * Without that file, release builds fall back to the debug key, as before.
 * Kept as a config plugin so `expo prebuild` does not wipe it.
 */
const { withAppBuildGradle } = require('expo/config-plugins');

const MARK = '// bijakbeli-release-signing';

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    let g = cfg.modResults.contents;
    if (g.includes(MARK)) return cfg;

    g = g.replace(
      /signingConfigs \{\n(\s*)debug \{/,
      `signingConfigs {
        ${MARK}
        def bbProps = new Properties()
        def bbFile = rootProject.file('../credentials/keystore.properties')
        if (bbFile.exists()) bbFile.withInputStream { bbProps.load(it) }
        release {
            if (bbFile.exists()) {
                storeFile rootProject.file('../credentials/' + bbProps['storeFile'])
                storePassword bbProps['storePassword']
                keyAlias bbProps['keyAlias']
                keyPassword bbProps['keyPassword']
            }
        }
$1debug {`
    );
    g = g.replace(
      /(release \{\n(?:\s*\/\/.*\n)*\s*)signingConfig signingConfigs\.debug/,
      `$1signingConfig rootProject.file('../credentials/keystore.properties').exists() ? signingConfigs.release : signingConfigs.debug`
    );
    cfg.modResults.contents = g;
    return cfg;
  });
};
