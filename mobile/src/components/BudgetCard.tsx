import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Modal, TextInput, KeyboardAvoidingView, Platform } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, commonStyles, fontSize, radius, shadow, spacing } from '../theme/theme';
import { setPref, usePref } from '../utils/prefs';
import { rm } from '../utils/format';
import { useT } from '../i18n';

const QUICK = [50, 100, 150, 200, 300];

/**
 * Shopping budget for the cart. `estimate` is what the list costs at the best
 * store (items only); the bar shows how much of the budget it uses.
 */
export default function BudgetCard({
  estimate,
  checking,
  mixed,
}: {
  estimate: number | null;
  checking?: boolean;
  /** No single store sells everything: estimate = each item at its cheapest store */
  mixed?: boolean;
}) {
  const t = useT();
  const budget = usePref('budget');
  const [open, setOpen] = useState(false);

  if (!budget) {
    return (
      <>
        <TouchableOpacity style={[styles.card, styles.setRow]} onPress={() => setOpen(true)} activeOpacity={0.8}>
          <View style={styles.icon}>
            <Ionicons name="wallet" size={18} color={colors.info} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{t('Set a shopping budget')}</Text>
            <Text style={styles.sub}>{t('We warn you when your list goes over it')}</Text>
          </View>
          <Ionicons name="add-circle" size={24} color={colors.info} />
        </TouchableOpacity>
        <BudgetModal visible={open} initial={null} onClose={() => setOpen(false)} />
      </>
    );
  }

  const used = estimate != null ? estimate / budget : 0;
  const over = estimate != null && estimate > budget;
  const left = estimate != null ? budget - estimate : null;
  const barColor = over ? colors.discount : used > 0.85 ? colors.accent : colors.primaryMid;

  return (
    <>
      <TouchableOpacity style={[styles.card, over && styles.cardOver]} onPress={() => setOpen(true)} activeOpacity={0.85}>
        <View style={styles.headRow}>
          <Ionicons name="wallet" size={16} color={over ? colors.discount : colors.info} />
          <Text style={styles.label}>{t('Budget')}</Text>
          <Text style={styles.budget}>{rm(budget)}</Text>
          <View style={{ flex: 1 }} />
          <Text style={styles.edit}>{t('Edit')}</Text>
        </View>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${Math.min(100, Math.round(used * 100))}%`, backgroundColor: barColor }]} />
        </View>
        <Text style={[styles.status, over && { color: colors.discount }]}>
          {checking && estimate == null
            ? t('Checking prices…')
            : estimate == null
              ? t('Add items to see how much of your budget they use.')
              : over
                ? t(mixed ? 'Over budget by {amount}, even at the cheapest prices' : 'Over budget by {amount} at the best store', { amount: rm(-(left as number)) })
                : t(mixed ? 'About {amount} at the cheapest prices · {left} left' : 'About {amount} at the best store · {left} left', { amount: rm(estimate), left: rm(left) })}
        </Text>
      </TouchableOpacity>
      <BudgetModal visible={open} initial={budget} onClose={() => setOpen(false)} />
    </>
  );
}

function BudgetModal({ visible, initial, onClose }: { visible: boolean; initial: number | null; onClose: () => void }) {
  const t = useT();
  const [text, setText] = useState(initial ? String(initial) : '');
  const value = parseFloat(text.replace(',', '.'));
  const valid = Number.isFinite(value) && value > 0 && value <= 100000;

  const save = (v: number | null) => {
    setPref('budget', v);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} onShow={() => setText(initial ? String(initial) : '')}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
        <TouchableOpacity style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t('Cancel')} />
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>{t('Shopping budget')}</Text>
          <View style={styles.inputRow}>
            <Text style={styles.rm}>RM</Text>
            <TextInput
              style={styles.input}
              value={text}
              onChangeText={setText}
              keyboardType="decimal-pad"
              placeholder="150"
              placeholderTextColor={colors.textMuted}
              autoFocus
              maxLength={8}
            />
          </View>
          <View style={styles.quick}>
            {QUICK.map((q) => (
              <TouchableOpacity key={q} style={styles.quickChip} onPress={() => setText(String(q))}>
                <Text style={styles.quickText}>RM{q}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <TouchableOpacity
            style={[commonStyles.primaryButton, !valid && { opacity: 0.5 }]}
            disabled={!valid}
            onPress={() => save(Math.round(value * 100) / 100)}
          >
            <Text style={commonStyles.primaryButtonText}>{t('Save budget')}</Text>
          </TouchableOpacity>
          {initial != null && (
            <TouchableOpacity style={styles.removeBtn} onPress={() => save(null)}>
              <Text style={styles.removeText}>{t('Remove budget')}</Text>
            </TouchableOpacity>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1.5,
    borderColor: 'transparent',
    ...shadow.sm,
  },
  cardOver: { borderColor: colors.discount, backgroundColor: colors.dangerLight },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  icon: {
    width: 38,
    height: 38,
    borderRadius: radius.full,
    backgroundColor: colors.infoLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: fontSize.sm, fontWeight: '800', color: colors.text },
  sub: { fontSize: fontSize.xs, color: colors.textSecondary, marginTop: 1 },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: { fontSize: fontSize.sm, fontWeight: '700', color: colors.textSecondary },
  budget: { fontSize: fontSize.md, fontWeight: '900', color: colors.text },
  edit: { fontSize: fontSize.xs, fontWeight: '800', color: colors.info },
  track: { height: 10, borderRadius: radius.full, backgroundColor: colors.surface, marginTop: spacing.sm, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.full },
  status: { fontSize: fontSize.xs + 1, fontWeight: '700', color: colors.textSecondary, marginTop: 6 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: spacing.xl },
  sheet: { backgroundColor: colors.white, borderRadius: radius.xl, padding: spacing.xl, gap: spacing.md },
  sheetTitle: { fontSize: fontSize.lg, fontWeight: '900', color: colors.text },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 2,
    borderColor: colors.primary,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
  },
  rm: { fontSize: fontSize.xl, fontWeight: '900', color: colors.textSecondary },
  input: { flex: 1, fontSize: fontSize.xxl, fontWeight: '900', color: colors.text, paddingVertical: spacing.sm },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  quickChip: { paddingHorizontal: spacing.md, paddingVertical: 7, borderRadius: radius.full, backgroundColor: colors.primaryLight },
  quickText: { fontSize: fontSize.sm, fontWeight: '800', color: colors.primary },
  removeBtn: { alignSelf: 'center', padding: spacing.sm },
  removeText: { fontSize: fontSize.sm, fontWeight: '700', color: colors.discount },
});
