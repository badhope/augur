import { toast } from 'vue-sonner'

/** 全站统一轻提示：Sonner 队列、滑动手势、关闭按钮与无障碍语义 */
export function useAppToast() {
  return {
    success(text: string) {
      toast.success(text)
    },
    error(text: string) {
      toast.error(text)
    },
    info(text: string) {
      toast.info(text)
    },
  }
}
