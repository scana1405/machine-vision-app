import { Alert, Platform } from 'react-native';

interface ConfirmOptions {
  titleTr: string;
  messageTr: string;
  confirmLabelTr: string;
  cancelLabelTr?: string;
  destructive?: boolean;
  onConfirm: () => void;
}

/** Platformlar arası onay penceresi: web'de window.confirm, yerelde Alert.alert. */
export function confirmAction(opts: ConfirmOptions): void {
  if (Platform.OS === 'web') {
    const w = globalThis as { confirm?: (message?: string) => boolean };
    if (typeof w.confirm === 'function' && w.confirm(`${opts.titleTr}\n\n${opts.messageTr}`)) {
      opts.onConfirm();
    }
    return;
  }
  Alert.alert(opts.titleTr, opts.messageTr, [
    { text: opts.cancelLabelTr ?? 'Vazgeç', style: 'cancel' },
    { text: opts.confirmLabelTr, style: opts.destructive ? 'destructive' : 'default', onPress: opts.onConfirm },
  ]);
}

/** Bilgi amaçlı tek düğmeli uyarı (web'de window.alert). */
export function notifyUser(titleTr: string, messageTr: string): void {
  if (Platform.OS === 'web') {
    const w = globalThis as { alert?: (message?: string) => void };
    w.alert?.(`${titleTr}\n\n${messageTr}`);
    return;
  }
  Alert.alert(titleTr, messageTr);
}
