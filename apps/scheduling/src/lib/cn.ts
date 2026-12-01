// 组件统一走“封闭 variant/tone enum 决定视觉,className 只追加不冲突的布局/间距类”的约束,
// 从源头规避 className 覆盖冲突,所以不需要 clsx/tailwind-merge。
export function cn(...inputs: Array<string | false | null | undefined>): string {
  return inputs.filter(Boolean).join(' ')
}
