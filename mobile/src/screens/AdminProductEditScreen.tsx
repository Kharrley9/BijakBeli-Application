import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Switch,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import type * as ImagePickerTypes from 'expo-image-picker';
import { colors, commonStyles, fontSize, radius, shadow, spacing } from '../theme/theme';
import AppHeader from '../components/AppHeader';
import ProductImage from '../components/ProductImage';
import { adminService } from '../services/dataService';
import { prettyName, prettyUnit } from '../utils/format';
import { useT } from '../i18n';
import type { AdminProduct } from './AdminProductsScreen';

/**
 * Admin: one product. New photo from the camera or gallery (cropped square on the
 * phone, shrunk on the server), back to the original photo, the brand/size label
 * printed on shared photos, the non-halal tag, and whether the app shows it.
 * Prices cannot be edited: they come from PriceCatcher (KPDN).
 */
export default function AdminProductEditScreen({ route, navigation }: any) {
  const t = useT();
  const initial: AdminProduct = route.params.product;
  const [p, setP] = useState<AdminProduct>(initial);
  const [title, setTitle] = useState(initial.imageLabel?.title || '');
  const [sub, setSub] = useState(initial.imageLabel?.sub || '');
  const [nonHalal, setNonHalal] = useState(initial.nonHalal);
  const [shown, setShown] = useState(!initial.hidden);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const labelChanged = title.trim() !== (p.imageLabel?.title || '') || sub.trim() !== (p.imageLabel?.sub || '');
  const dirty = labelChanged || nonHalal !== p.nonHalal || shown === p.hidden;

  const pick = async (from: 'camera' | 'gallery') => {
    // Loaded only here: an app build without the native module (older APK)
    // would otherwise crash at start-up instead of just this button failing.
    let ImagePicker: typeof ImagePickerTypes;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      ImagePicker = require('expo-image-picker');
      if (!ImagePicker?.launchCameraAsync) throw new Error('missing');
    } catch {
      Alert.alert(t('Update the app'), t('Install the latest BijakBeli APK to take or pick product photos.'));
      return;
    }
    const perm =
      from === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(t('Permission needed'), from === 'camera' ? t('Allow the camera to take a product photo.') : t('Allow access to your photos to pick one.'));
      return;
    }
    const opts: ImagePickerTypes.ImagePickerOptions = {
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.6, // keeps the upload under the 4.5 MB request limit of the Vercel API
      base64: true,
    };
    const r = from === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (r.canceled || !r.assets?.[0]?.base64) return;
    setUploading(true);
    try {
      const res: any = await adminService.setPhoto(p._id, r.assets[0].base64);
      const d = res?.data;
      setP((x) => ({ ...x, image: d.image, imageSource: 'admin', photoStatus: 'admin', imageLabel: d.imageLabel }));
      if (!p.labelByAdmin) {
        setTitle('');
        setSub('');
      }
    } catch (e: any) {
      Alert.alert(t('Upload failed'), e?.message || t('Please try again.'));
    } finally {
      setUploading(false);
    }
  };

  const restore = () =>
    Alert.alert(t('Restore original photo?'), t('The photo you uploaded will be deleted.'), [
      { text: t('Cancel'), style: 'cancel' },
      {
        text: t('Restore'),
        style: 'destructive',
        onPress: async () => {
          setUploading(true);
          try {
            const res: any = await adminService.restorePhoto(p._id);
            setP((x) => ({ ...x, image: res?.data?.image || '', imageSource: 'auto', photoStatus: 'own' }));
          } catch (e: any) {
            Alert.alert(t('Error'), e?.message || t('Please try again.'));
          } finally {
            setUploading(false);
          }
        },
      },
    ]);

  const save = async () => {
    setSaving(true);
    try {
      const body: any = { nonHalal, hidden: !shown };
      if (labelChanged) body.imageLabel = title.trim() ? { title: title.trim(), sub: sub.trim() } : null;
      const res: any = await adminService.update(p._id, body);
      const d = res?.data;
      setP((x) => ({ ...x, imageLabel: d?.imageLabel, labelByAdmin: !!d?.labelByAdmin, nonHalal: !!d?.nonHalal, hidden: !!d?.hiddenByAdmin }));
      Alert.alert(t('Saved'), t('The app shows the change right away.'));
    } catch (e: any) {
      Alert.alert(t('Error'), e?.message || t('Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  // What the label on the photo will look like before saving
  const previewLabel = title.trim() ? { title: title.trim(), sub: sub.trim() || undefined } : undefined;

  return (
    <View style={styles.safe}>
      <AppHeader title={t('Edit product')} />
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.photoWrap}>
          <ProductImage uri={p.image} label={previewLabel} width={260} height={260} radius={radius.lg} icon="image-outline" />
          {uploading && (
            <View style={styles.busy}>
              <ActivityIndicator size="large" color={colors.white} />
              <Text style={styles.busyText}>{t('Uploading…')}</Text>
            </View>
          )}
        </View>
        <Text style={styles.name}>{prettyName(p.productName)}</Text>
        <Text style={styles.meta}>
          #{p.itemCode} · {prettyUnit(p.unit)} · {p.category}
        </Text>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t('Photo')}</Text>
          <Text style={styles.note}>
            {t('Tip: one item on a plain white background, filling the square. It is cropped square and shrunk automatically.')}
          </Text>
          <View style={styles.btnRow}>
            <TouchableOpacity style={[commonStyles.primaryButton, styles.flexBtn]} onPress={() => pick('camera')} disabled={uploading}>
              <Ionicons name="camera" size={18} color={colors.white} />
              <Text style={commonStyles.primaryButtonText}>{t('Take photo')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.ghostBtn, styles.flexBtn]} onPress={() => pick('gallery')} disabled={uploading}>
              <Ionicons name="images" size={18} color={colors.primary} />
              <Text style={styles.ghostText}>{t('Gallery')}</Text>
            </TouchableOpacity>
          </View>
          {p.imageSource === 'admin' && (
            <TouchableOpacity style={styles.restore} onPress={restore} disabled={uploading}>
              <Ionicons name="arrow-undo" size={15} color={colors.discount} />
              <Text style={styles.restoreText}>{t('Restore original photo')}</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t('Label on the photo')}</Text>
          <Text style={styles.note}>
            {t('Shown on photos that several items share, e.g. brand and size. Leave empty to let the app decide.')}
          </Text>
          <TextInput
            style={styles.input}
            value={title}
            onChangeText={setTitle}
            placeholder={t('Brand, e.g. SAJI')}
            placeholderTextColor={colors.textMuted}
            maxLength={30}
            autoCapitalize="characters"
          />
          <TextInput
            style={styles.input}
            value={sub}
            onChangeText={setSub}
            placeholder={t('Size or variant, e.g. 5kg')}
            placeholderTextColor={colors.textMuted}
            maxLength={30}
          />
        </View>

        <View style={styles.card}>
          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.switchLabel}>{t('Non-halal')}</Text>
              <Text style={styles.note}>{t('Shows the Non-halal tag on this item.')}</Text>
            </View>
            <Switch value={nonHalal} onValueChange={setNonHalal} trackColor={{ true: colors.discount }} />
          </View>
          <View style={[styles.switchRow, { borderTopWidth: 1, borderTopColor: colors.divider, paddingTop: spacing.md }]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.switchLabel}>{t('Show in the app')}</Text>
              <Text style={styles.note}>{t('Turn off to hide this item from buyers. Prices still update.')}</Text>
            </View>
            <Switch value={shown} onValueChange={setShown} trackColor={{ true: colors.primary }} />
          </View>
        </View>

        <Text style={styles.priceNote}>
          <Ionicons name="lock-closed" size={11} color={colors.textMuted} /> {t('Prices come from KPDN and cannot be edited.')}
        </Text>
      </ScrollView>

      <View style={styles.bottom}>
        <TouchableOpacity
          style={[commonStyles.primaryButton, (!dirty || saving) && { opacity: 0.5 }]}
          onPress={save}
          disabled={!dirty || saving}
        >
          {saving ? <ActivityIndicator color={colors.white} /> : <Text style={commonStyles.primaryButtonText}>{t('Save changes')}</Text>}
        </TouchableOpacity>
        <TouchableOpacity onPress={() => navigation.goBack()} style={{ alignItems: 'center', marginTop: spacing.sm }}>
          <Text style={styles.doneText}>{t('Done')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.lg, paddingBottom: spacing.xxl },
  photoWrap: { alignSelf: 'center', borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.white, ...shadow.sm },
  busy: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  busyText: { color: colors.white, fontWeight: '700' },
  name: { fontSize: fontSize.lg, fontWeight: '800', color: colors.text, textAlign: 'center', marginTop: spacing.md },
  meta: { fontSize: fontSize.xs, color: colors.textMuted, textAlign: 'center', marginTop: 2 },
  card: { backgroundColor: colors.white, borderRadius: radius.lg, padding: spacing.md, marginTop: spacing.md, ...shadow.sm },
  cardTitle: { fontSize: fontSize.md, fontWeight: '800', color: colors.text },
  note: { fontSize: fontSize.xs, color: colors.textSecondary, marginTop: 2, lineHeight: 16 },
  btnRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  flexBtn: { flex: 1 },
  ghostBtn: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.primary,
    paddingVertical: spacing.md,
  },
  ghostText: { color: colors.primary, fontWeight: '800', fontSize: fontSize.md },
  restore: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center', marginTop: spacing.md },
  restoreText: { color: colors.discount, fontWeight: '700', fontSize: fontSize.sm },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    marginTop: spacing.sm,
    fontSize: fontSize.md,
    color: colors.text,
    backgroundColor: colors.background,
  },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingBottom: spacing.sm },
  switchLabel: { fontSize: fontSize.md, fontWeight: '700', color: colors.text },
  priceNote: { fontSize: fontSize.xs, color: colors.textMuted, textAlign: 'center', marginTop: spacing.lg },
  bottom: { padding: spacing.lg, paddingTop: spacing.sm, backgroundColor: colors.white, borderTopWidth: 1, borderTopColor: colors.divider },
  doneText: { color: colors.textSecondary, fontWeight: '700' },
});
