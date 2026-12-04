/**
 * 登录验证码的纯逻辑（M7-1）。
 *
 * 为什么单独拆出来：验证码的坑几乎都不在界面上——
 * 用户粘贴进来的是「123 456」、邮件里是六位但多贴了一个空格、
 * 错误原文是英文 "Token has expired" 而界面上得说人话。
 * 这些都能用纯函数测，不必起浏览器。
 */

/** 只留数字，最多 6 位：粘贴「123 456」也能用。 */
/**
 * Supabase 的 Email OTP 长度是项目级设置，**可以是 6–10 位**。
 *
 * 早先这里写死 6 位，项目实际发 8 位时，输入框会把验证码截成前 6 位，
 * 然后 `verifyOtp` 永远报「验证码不对」——不是用户看错，是我们截错了。
 * 所以只约束「至少 6 位、最多 10 位」，具体几位交给邮件。
 */
export const MIN_CODE_LENGTH = 6;
export const MAX_CODE_LENGTH = 10;

export function normalizeCode(input: string): string {
  return input.replace(/\D/g, "").slice(0, MAX_CODE_LENGTH);
}

export function isCodeComplete(code: string): boolean {
  return normalizeCode(code).length >= MIN_CODE_LENGTH;
}

/**
 * 把 Supabase 的英文错误翻成一句能照着做的话。
 *
 * `status` 用来区分「验证码错」与「试太勤被限流」——
 * 两者界面上的下一步完全不同：前者改数字，后者等一分钟。
 */
export function describeVerifyError(message: string, status?: number): string {
  const text = message.trim();
  if (status === 429 || /rate limit|too many requests/i.test(text)) {
    return "试得有点勤，被限流了。等一分钟再试，别连着点。";
  }
  if (/expired/i.test(text)) {
    return "验证码过期了。重新发一封，旧的立刻作废。";
  }
  if (/invalid|incorrect|not valid/i.test(text)) {
    return "验证码不对。看一眼邮件里最新的那封——更早的都已经作废。";
  }
  return text ? `验证码没通过：${text}` : "验证码没通过，重试一次。";
}

export const MIN_PASSWORD_LENGTH = 8;

/**
 * 设置密码前的本地校验（M7-2）。
 *
 * 服务端也会拒（Supabase 默认 6 位起），但本地先说清楚：
 * 「两次不一致」「太短」这类错误根本不该发请求。
 */
export function validatePasswordPair(password: string, confirm: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `密码至少 ${MIN_PASSWORD_LENGTH} 位。短密码在撞库面前等于没有。`;
  }
  if (password !== confirm) return "两次输入不一致，重新输一遍。";
  return null;
}

/** 把 Supabase 的密码错误翻成人话。 */
export function describePasswordError(message: string, status?: number): string {
  const text = message.trim();
  if (status === 429 || /rate limit|too many requests/i.test(text)) {
    return "试得有点勤，被限流了。等一分钟再试。";
  }
  if (/password/i.test(text) && /(weak|short|at least)/i.test(text)) {
    return `密码太短或太弱：至少 ${MIN_PASSWORD_LENGTH} 位。`;
  }
  if (/invalid.*(credentials|login)|email or password|wrong password/i.test(text)) {
    return "邮箱或密码不对。忘了密码就用验证码登录，再在账号里重设。";
  }
  if (/email not confirmed/i.test(text)) {
    return "这个邮箱还没验证过。先用验证码登录一次，再回来设密码。";
  }
  return text ? `登录没成功：${text}` : "登录没成功，重试一次。";
}
