/**
 * 触发一次浏览器下载（M2-5 起就写在 DataTransferPanel 里，M3-5 迁移备份也用得上，
 * 所以提到 lib 一层：两个地方各写一份，迟早有一份忘了 revoke）。
 *
 * 两个必须注意的点：
 *   · 立刻 `revokeObjectURL` 在部分浏览器会把还没开始写的下载掐断 → 给一拍再回收；
 *   · `<a>` 必须真的挂进 DOM 再 `click()`，否则 Firefox 不认。
 */
export function downloadText(text: string, filename: string, type: string): void {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
