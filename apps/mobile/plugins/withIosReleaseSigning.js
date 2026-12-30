// Expo config plugin: signs iOS release builds with our App Store identity.
//
// The iOS counterpart of withReleaseSigning.js. `expo prebuild` generates an
// Xcode project with automatic signing, which needs a signed-in Xcode. When
// .github/workflows/mobile-release-ios.yml sets IOS_TEAM_ID and
// IOS_PROFILE_NAME (both read from the provisioning profile itself), the app
// target's Release configuration switches to manual signing with the
// "Apple Distribution" certificate and that profile. Only the app target is
// touched: passing the same settings to `xcodebuild` would apply them to every
// CocoaPods target, and those reject provisioning profiles. Without the
// variables the project stays as generated, so a local `expo run:ios` works
// with a personal team.
const { IOSConfig, withXcodeProject } = require('expo/config-plugins');

const { findFirstNativeTarget } = IOSConfig.Target;
const { getBuildConfigurationsForListId, getProjectSection, isNotComment, unquote } = IOSConfig.XcodeUtils;

function withIosReleaseSigning(config) {
  const teamId = process.env.IOS_TEAM_ID;
  const profileName = process.env.IOS_PROFILE_NAME;
  if (!teamId && !profileName) return config;
  if (!teamId || !profileName) {
    throw new Error('withIosReleaseSigning: set both IOS_TEAM_ID and IOS_PROFILE_NAME, or neither');
  }

  return withXcodeProject(config, (mod) => {
    const project = mod.modResults;
    const [targetId, target] = findFirstNativeTarget(project);

    const release = getBuildConfigurationsForListId(project, target.buildConfigurationList).filter(
      ([, item]) => unquote(item.name) === 'Release',
    );
    if (release.length !== 1) {
      throw new Error('withIosReleaseSigning: the app target has no single Release configuration');
    }
    Object.assign(release[0][1].buildSettings, {
      CODE_SIGN_STYLE: 'Manual',
      CODE_SIGN_IDENTITY: '"Apple Distribution"',
      DEVELOPMENT_TEAM: `"${teamId}"`,
      PROVISIONING_PROFILE_SPECIFIER: `"${profileName}"`,
    });
    // A leftover SDK-conditional identity would win over the plain one.
    delete release[0][1].buildSettings['"CODE_SIGN_IDENTITY[sdk=iphoneos*]"'];

    for (const [, item] of Object.entries(getProjectSection(project)).filter(isNotComment)) {
      const attributes = (item.attributes.TargetAttributes ??= {});
      attributes[targetId] = {
        ...attributes[targetId],
        DevelopmentTeam: `"${teamId}"`,
        ProvisioningStyle: 'Manual',
      };
    }
    return mod;
  });
}

module.exports = withIosReleaseSigning;
