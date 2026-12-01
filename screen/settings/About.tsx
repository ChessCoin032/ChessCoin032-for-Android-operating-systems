import React, { useCallback } from 'react';
import { Image, Linking, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { getApplicationName, getBundleId, getVersion, hasGmsSync } from 'react-native-device-info';
import Icon from '@react-native-vector-icons/fontawesome6';

import BlueTextCentered from '../../components/BlueTextCentered';
import { BlueSpacing20 } from '../../components/BlueSpacing';
import Button from '../../components/Button';
import SafeAreaScrollView from '../../components/SafeAreaScrollView';
import { SettingsSection, SettingsListItem } from '../../components/SettingsSection';
import { useTheme } from '../../components/themes';
import loc, { formatStringAddTwoWhiteSpaces } from '../../loc';

const About: React.FC = () => {
  const { colors } = useTheme();

  const handleOnXPress = useCallback(() => {
    Linking.openURL('https://twitter.com/032ChessCoin');
  }, []);

  const handleOnTelegramPress = useCallback(() => {
    Linking.openURL('https://t.me/joinchat/-I8F2uaxZSRkZDcy');
  }, []);

  const handleOnDiscordPress = useCallback(() => {
    Linking.openURL('https://discord.com/invite/APy2TXKDVZ');
  }, []);

  const handleOnWebsitePress = useCallback(() => {
    Linking.openURL('https://chesscoin032.github.io/');
  }, []);

  const handleOnGithubPress = useCallback(() => {
    Linking.openURL('https://github.com/AKKPP/ChessCoin032-for-Android-operating-systems');
  }, []);

  const handleOnRatePress = useCallback(async () => {
    try {
      if (Platform.OS === 'ios') {
        await Linking.openURL('https://apps.apple.com/app/id1477376905');
      } else {
        await Linking.openURL('https://play.google.com/store/apps/details?id=com.electrum.chess032wallet');
      }
    } catch (error: any) {
      console.error('Rate app failed:', error.message);
    }
  }, []);

  return (
    <SafeAreaScrollView testID="AboutScrollView">
      <View style={styles.center}>
        <Image style={styles.logo} source={require('../../img/icon.png')} />
        <Text style={[styles.textFree, { color: colors.foregroundColor }]}>{loc.settings.about_free}</Text>
        <Text style={[styles.textBackup, { color: colors.alternativeTextColor }]}>
          {formatStringAddTwoWhiteSpaces(loc.settings.about_backup)}
        </Text>
        {((Platform.OS === 'android' && hasGmsSync()) || Platform.OS !== 'android') && (
          <View style={styles.headerButton}>
            <Button onPress={handleOnRatePress} title={loc.settings.about_review + ' ⭐🙏'} />
          </View>
        )}
      </View>

      <SettingsSection>
        <SettingsListItem
          title="@032ChessCoin"
          leftAvatar={<Text style={[styles.xIcon, { color: colors.foregroundColor }]}>𝕏</Text>}
          onPress={handleOnXPress}
        />
        <SettingsListItem
          title={loc.settings.about_sm_telegram}
          leftAvatar={<Icon name="telegram" size={24} color={colors.foregroundColor} iconStyle="brand" />}
          onPress={handleOnTelegramPress}
        />
        <SettingsListItem
          title="Discord"
          leftAvatar={<Icon name="discord" size={24} color={colors.foregroundColor} iconStyle="brand" />}
          onPress={handleOnDiscordPress}
        />
        <SettingsListItem
          title="Website"
          leftAvatar={<Icon name="globe" size={24} color={colors.foregroundColor} iconStyle="solid" />}
          onPress={handleOnWebsitePress}
          bottomDivider={false}
        />
      </SettingsSection>

      <SettingsSection>
        <View style={styles.builtWithContent}>
          <BlueTextCentered>{loc.settings.about_awesome} 👍</BlueTextCentered>
          <BlueSpacing20 />
          <BlueTextCentered>React Native, bitcoinjs-lib, Nodejs, Electrum server</BlueTextCentered>
          <BlueSpacing20 />
          <TouchableOpacity accessibilityRole="button" onPress={handleOnGithubPress} style={styles.githubRow}>
            <Icon name="github" size={24} color={colors.foregroundColor} iconStyle="brand" />
            <Text style={[styles.githubText, { color: colors.foregroundColor }]}>GitHub</Text>
          </TouchableOpacity>
        </View>
      </SettingsSection>

      <View style={styles.footerContainer}>
        <Text style={[styles.footerText, { color: colors.alternativeTextColor }]}>
          {getApplicationName()} (Version {getVersion()})
        </Text>
        <Text style={[styles.footerText, { color: colors.alternativeTextColor }]}>{getBundleId()}</Text>
        <BlueSpacing20 />
      </View>
    </SafeAreaScrollView>
  );
};

export default About;

const styles = StyleSheet.create({
  xIcon: {
    fontSize: 24,
    fontWeight: 'bold',
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    marginBottom: 20,
  },
  logo: {
    width: 120,
    height: 120,
    marginBottom: 12,
    resizeMode: 'contain',
  },
  textFree: {
    marginTop: 16,
    fontSize: 16,
    textAlign: 'center',
  },
  textBackup: {
    marginTop: 12,
    fontSize: 14,
    textAlign: 'center',
  },
  headerButton: {
    marginTop: 16,
  },
  builtWithContent: {
    paddingVertical: 16,
    paddingHorizontal: 16,
  },
  githubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  githubText: {
    fontSize: 16,
    fontWeight: '500',
    marginLeft: 8,
  },
  footerContainer: {
    marginTop: 16,
  },
  footerText: {
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 4,
  },
});
