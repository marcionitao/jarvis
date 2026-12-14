// src/app/settings.tsx
// Ecrã de Definições: tema, idioma, sobre.
// Acesso via header de "Hoje".

import { useState } from 'react';
import { Alert, ScrollView, View, Pressable, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import { SettingRow } from '@/components/settings/SettingRow';
import { useTheme } from '@/state/theme.store';
import { useI18n } from '@/state/i18n.context';
import { useNotifications } from '@/hooks/use-notifications';
import { useCalendarConnection } from '@/hooks/use-calendar-connection';
import { useActiveTimezone } from '@/hooks/use-active-timezone';
import { useGoogleCalendars, useSetCalendarEnabled } from '@/hooks/use-google-calendars';
import type { ActiveTimezone } from '@/repositories/users.repo';
import { exportBackup, importBackup } from '@/services/backup.service';
import { Text } from '@/components/ui/text';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';

export default function SettingsScreen() {
  const { colors, mode, setMode } = useTheme();
  const { t, locale, setLocale } = useI18n();
  const { enabled, toggleEnabled } = useNotifications();
  const [showLanguageModal, setShowLanguageModal] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const google = useCalendarConnection();
  const { timezone, setTimezone } = useActiveTimezone();
  const { data: googleCalendars } = useGoogleCalendars();
  const setCalendarEnabled = useSetCalendarEnabled();
  const [connectBusy, setConnectBusy] = useState(false);

  const themeOptions = [
    { value: 'light', label: t('theme.light') },
    { value: 'dark', label: t('theme.dark') },
    { value: 'system', label: t('theme.system') },
  ];

  const languageOptions = [
    { value: 'pt', label: t('language.pt') },
    { value: 'en', label: t('language.en') },
  ];

  const selectedLanguage = languageOptions.find((o) => o.value === locale);

  const appVersion = Constants.expoConfig?.version ?? '1.0.0';

  const handleExport = async () => {
    if (backupBusy) return;
    setBackupBusy(true);
    try {
      const result = await exportBackup();
      if (!result.shared) {
        Alert.alert(
          t('backup.export.title'),
          t('backup.export.unavailable', { name: result.fileName }),
        );
      }
    } catch {
      Alert.alert(t('backup.export.title'), t('backup.export.error'));
    } finally {
      setBackupBusy(false);
    }
  };

  const handleImport = async () => {
    if (backupBusy) return;
    setBackupBusy(true);
    try {
      const result = await importBackup();
      if (result.status === 'success') {
        Alert.alert(t('backup.import.title'), t('backup.import.success'));
      } else if (result.status === 'invalid') {
        Alert.alert(t('backup.import.title'), t('backup.import.invalid'));
      }
    } catch {
      Alert.alert(t('backup.import.title'), t('backup.import.error'));
    } finally {
      setBackupBusy(false);
    }
  };

  const confirmImport = () => {
    if (backupBusy) return;
    Alert.alert(t('backup.import.title'), t('backup.import.message'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('backup.import.confirm'), style: 'destructive', onPress: () => void handleImport() },
    ]);
  };

  const handleConnect = async () => {
    if (connectBusy) return;
    setConnectBusy(true);
    try {
      await google.connect();
    } finally {
      setConnectBusy(false);
    }
  };

  const timezoneOptions = [
    { value: 'Europe/Lisbon', label: t('timezone.lisbon') },
    { value: 'Europe/Berlin', label: t('timezone.berlin') },
  ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <View className="flex-1">
        {/* Header */}
        <View className="px-5 pt-3 pb-4 flex-row items-center justify-between">
          <Pressable onPress={() => router.back()} className="p-2 -ml-2">
            <Icon name="chevron-back-outline" size={24} color={colors.foreground} />
          </Pressable>
          <Text variant="h2">{t('settings.title')}</Text>
          <View className="w-10" />
        </View>

        <ScrollView className="flex-1">
          {/* Aparência */}
          <View className="mb-4">
            <Text variant="caption" className="px-5 py-2 text-muted-foreground uppercase tracking-wider">
              {t('settings.appearance')}
            </Text>
            <View className="bg-card border-y border-border">
              <SettingRow
                label={t('settings.appearance')}
                type="segmented"
                options={themeOptions}
                value={mode}
                onChange={(val) => setMode(val as 'light' | 'dark' | 'system')}
              />
            </View>
          </View>

          {/* Idioma */}
          <View className="mb-4">
            <Text variant="caption" className="px-5 py-2 text-muted-foreground uppercase tracking-wider">
              {t('settings.language')}
            </Text>
            <View className="bg-card border-y border-border">
              <SettingRow
                label={t('settings.language')}
                type="select"
                options={languageOptions}
                value={locale}
                onPress={() => setShowLanguageModal(true)}
              />
            </View>
          </View>

          {/* Notificações */}
          <View className="mb-4">
            <Text variant="caption" className="px-5 py-2 text-muted-foreground uppercase tracking-wider">
              {t('settings.notifications')}
            </Text>
            <View className="bg-card border-y border-border">
              <SettingRow
                label={t('settings.notifications')}
                type="button"
                value={enabled ? t('notifications.active') : t('notifications.inactive')}
                onPress={toggleEnabled}
              />
            </View>
          </View>

          {/* Calendário Google */}
          <View className="mb-4">
            <Text variant="caption" className="px-5 py-2 text-muted-foreground uppercase tracking-wider">
              {t('settings.calendar')}
            </Text>
            <View className="bg-card border-y border-border">
              {google.loading || connectBusy ? (
                <SettingRow
                  label={t('settings.calendar')}
                  type="button"
                  value={t('calendar.connecting')}
                  onPress={() => {}}
                />
              ) : google.connected ? (
                <>
                  <SettingRow
                    label={t('calendar.connectedAs', { email: google.email ?? '' })}
                    type="button"
                    value=""
                    onPress={() => {}}
                  />
                  <SettingRow
                    label={t('calendar.syncNow')}
                    type="button"
                    value=""
                    onPress={() => void google.syncNow()}
                    accessory={<Icon name="sync-outline" size={16} color={colors.mutedForeground} />}
                  />
                  <SettingRow
                    label={t('calendar.disconnect')}
                    type="button"
                    value=""
                    onPress={() => void google.disconnect()}
                    accessory={<Icon name="log-out-outline" size={16} color={colors.mutedForeground} />}
                  />
                </>
              ) : (
                <SettingRow
                  label={t('calendar.connect')}
                  type="button"
                  value=""
                  onPress={() => void handleConnect()}
                  accessory={<Icon name="logo-google" size={16} color={colors.mutedForeground} />}
                />
              )}
              {google.error ? (
                <SettingRow
                  label={google.error}
                  type="button"
                  value=""
                  onPress={() => {}}
                />
              ) : null}
            </View>

            {google.connected && googleCalendars && googleCalendars.length > 0 ? (
              <View className="mt-3">
                <Text variant="caption" className="px-5 py-2 text-muted-foreground uppercase tracking-wider">
                  {t('calendar.calendars')}
                </Text>
                <View className="bg-card border-y border-border">
                  {googleCalendars.map((calendar) => (
                    <SettingRow
                      key={calendar.calendarId}
                      label={calendar.summary ?? calendar.calendarId}
                      type="button"
                      value={calendar.enabled ? t('calendar.enabled') : t('calendar.disabled')}
                      onPress={() =>
                        void setCalendarEnabled.mutate(calendar.calendarId, !calendar.enabled)
                      }
                      accessory={
                        <Icon
                          name={calendar.enabled ? 'checkmark-circle-outline' : 'ellipse-outline'}
                          size={16}
                          color={calendar.enabled ? colors.primary : colors.mutedForeground}
                        />
                      }
                    />
                  ))}
                </View>
              </View>
            ) : null}
          </View>

          {/* Fuso horário */}
          <View className="mb-4">
            <Text variant="caption" className="px-5 py-2 text-muted-foreground uppercase tracking-wider">
              {t('settings.timezone')}
            </Text>
            <View className="bg-card border-y border-border">
              <SettingRow
                label={t('settings.timezone')}
                type="segmented"
                options={timezoneOptions}
                value={timezone}
                onChange={(value) => void setTimezone(value as ActiveTimezone)}
              />
            </View>
          </View>

          {/* Dados */}
          <View className="mb-4">
            <Text variant="caption" className="px-5 py-2 text-muted-foreground uppercase tracking-wider">
              {t('settings.data')}
            </Text>
            <View className="bg-card border-y border-border">
              <SettingRow
                label={t('settings.data.export')}
                type="button"
                value={backupBusy ? t('common.loading') : ''}
                onPress={() => void handleExport()}
                accessory={<Icon name="share-outline" size={16} color={colors.mutedForeground} />}
              />
              <SettingRow
                label={t('settings.data.import')}
                type="button"
                value=""
                onPress={confirmImport}
                accessory={<Icon name="download-outline" size={16} color={colors.mutedForeground} />}
              />
            </View>
          </View>

          {/* Sobre */}
          <View className="mb-4">
            <Text variant="caption" className="px-5 py-2 text-muted-foreground uppercase tracking-wider">
              {t('settings.about')}
            </Text>
            <View className="bg-card border-y border-border">
              <SettingRow
                label={t('about.version')}
                type="button"
                value={appVersion}
                onPress={() => {}}
              />
              <SettingRow
                label={t('about.licenses')}
                type="button"
                value=""
                onPress={() => {}}
                accessory={<Icon name="chevron-forward-outline" size={16} color={colors.mutedForeground} />}
              />
              <SettingRow
                label={t('about.privacy')}
                type="button"
                value=""
                onPress={() => {}}
                accessory={<Icon name="chevron-forward-outline" size={16} color={colors.mutedForeground} />}
              />
            </View>
          </View>
        </ScrollView>
      </View>

      {/* Language Picker Modal */}
      <Modal
        visible={showLanguageModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowLanguageModal(false)}
      >
        <Pressable
          className="flex-1 bg-black/50 justify-center items-center"
          onPress={() => setShowLanguageModal(false)}
        >
          <View
            className="w-72 rounded-xl border border-border bg-card shadow-xl"
            onStartShouldSetResponder={() => true}
          >
            <Text variant="h3" className="text-center py-4 border-b border-border">
              {t('settings.language')}
            </Text>
            {languageOptions.map((opt) => {
              const isSelected = opt.value === locale;
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => {
                    setLocale(opt.value as 'pt' | 'en');
                    setShowLanguageModal(false);
                  }}
                  className="flex-row items-center justify-between px-5 py-4 border-b border-border last:border-b-0 active:bg-muted"
                >
                  <Text variant="body" className={isSelected ? 'font-semibold' : ''}>
                    {opt.label}
                  </Text>
                  {isSelected && (
                    <Icon name="checkmark-outline" size={20} color={colors.primary} />
                  )}
                </Pressable>
              );
            })}
            <View className="p-3 border-t border-border">
              <Button
                title={t('common.cancel')}
                variant="ghost"
                onPress={() => setShowLanguageModal(false)}
              />
            </View>
          </View>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}