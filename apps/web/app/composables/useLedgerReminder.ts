interface LedgerReminderState {
  dueSoon: number
  overdue: number
  loaded: boolean
}

/** 全站共享的应验提醒状态：登录前后或匿名访客都由 /api/ledger/summary 按当前身份计算 */
export function useLedgerReminder() {
  const state = useState<LedgerReminderState>('ledger-reminder', () => ({ dueSoon: 0, overdue: 0, loaded: false }))
  const reminderCount = computed(() => state.value.dueSoon + state.value.overdue)

  async function refreshLedgerReminder() {
    if (!import.meta.client) return
    try {
      const res = await $fetch<{ ok: boolean; data: { dueSoon: number; overdue: number } }>('/api/ledger/summary')
      state.value = { dueSoon: res.data.dueSoon, overdue: res.data.overdue, loaded: true }
    } catch {
      /* 提醒角标失败不影响页面 */
    }
  }

  return { reminder: state, reminderCount, refreshLedgerReminder }
}
