import { useNavigation } from '@react-navigation/native';
import React, { useLayoutEffect } from 'react';
import loc from '../../loc';
import { SettingsSection, SettingsListItem, SettingsScrollView } from '../../components/SettingsSection';
import { useSettings } from '../../hooks/context/useSettings';

const Settings = () => {
  const { navigate, setOptions } = useNavigation();
  const { language } = useSettings(); // Subscribe to language changes to trigger re-render
  useLayoutEffect(() => {
    setOptions({ title: loc.settings.header });
  }, [setOptions, language]);

  return (
    <SettingsScrollView testID="SettingsRoot">
      <SettingsSection>
        <SettingsListItem title={loc.settings.general} onPress={() => navigate('GeneralSettings')} testID="GeneralSettings" chevron />
        <SettingsListItem title={loc.settings.currency} onPress={() => navigate('Currency')} testID="Currency" chevron />
        <SettingsListItem title={loc.settings.language} onPress={() => navigate('Language')} testID="Language" chevron />
        <SettingsListItem title={loc.settings.encrypt_title} onPress={() => navigate('EncryptStorage')} testID="SecurityButton" chevron />
        <SettingsListItem title={loc.settings.network} onPress={() => navigate('NetworkSettings')} testID="NetworkSettings" chevron />
        <SettingsListItem title={loc.settings.tools} onPress={() => navigate('SettingsTools')} testID="Tools" chevron />
        <SettingsListItem title={loc.settings.about} onPress={() => navigate('About')} testID="AboutButton" chevron bottomDivider={false} />
      </SettingsSection>
    </SettingsScrollView>
  );
};

export default Settings;
