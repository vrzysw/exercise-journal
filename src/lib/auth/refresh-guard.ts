/**
 * 会话刷新的纯逻辑（M7-3）。
 *
 * 为什么需要它：access token 默认 1 小时过期。到点时 supabase-js 会自己刷新，
 * 但「刷新失败」有两种完全不同的原因，界面上不能混：
 *
 * - **网络断了**：会话大概率还活着，继续用远端 + 离线队列，等联网再刷；
 * - **refresh token 被拒**（撤销/换设备/被别的标签页换过）：必须重新登录。
 *   这时**不能静默切回本机模式**——用户会以为「我的云端记录全没了」，
 *   而实际上云端还在，只是这台设备没权限了。
 *
 * 纯函数放这里，是为了不联网也能测边界；页面/store 只负责调用。
 */

export interface SessionLike {
  expires_at?: number | null;
}

/**
 * 会话是否已过期（或将在 `skewSec` 秒内过期）。
 *
 * 留 30 秒余量：正好卡在过期前一秒发出请求，飞到服务器时已经过期，
 * 等于白跑一次还附赠一个 401。
 */
export function isSessionExpired(
  session: SessionLike | null | undefined,
  nowMs: number = Date.now(),
  skewSec = 30,
): boolean {
  if (!session?.expires_at) return false;
  return session.expires_at <= Math.floor(nowMs / 1000) + skewSec;
}

export type RefreshOutcome = "ok" | "expired" | "offline" | "unknown";

export interface RefreshErrorLike {
  message?: string;
  name?: string;
  status?: number;
}

/**
 * 把刷新失败拆成「要重新登录」与「等会儿就好」。
 *
 * 判据刻意保守：**只有明确的网络类错误才当 offline**。
 * 认不出来的一律 unknown → 按「可能过期」处理（提示重新登录），
 * 因为「提示一下」比「悄悄换成本机、让用户以为数据丢了」便宜得多。
 */
export function classifyRefreshFailure(error: RefreshErrorLike | null | undefined): RefreshOutcome {
  if (!error) return "ok";
  const text = `${error.name ?? ""} ${error.message ?? ""}`.toLowerCase();
  if (error.status === 0 || /network|failed to fetch|fetch failed|abort|timeout|timed out|connection/.test(text)) {
    return "offline";
  }
  if (
    error.status === 400 ||
    error.status === 401 ||
    error.status === 403 ||
    /expired|invalid|revoked|refresh.?token|not found|session.*missing/.test(text)
  ) {
    return "expired";
  }
  return "unknown";
}

/**
 * 把任意异步函数包成单飞：并发调用共用同一个 Promise，结束后才允许下一次。
 *
 * 用途：一个页面里可能同时有几处触发「检查会话」，各自调一次 refreshSession()
 * 就是几次网络往返，而且 refresh token 是一次一换的——并发刷新里后到的那个
 * 会拿着已经作废的旧 token 去换，直接把会话刷没。
 */
export function createSingleFlight<T>(fn: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | null = null;
  return () => {
    if (!pending) {
      const started = fn();
      pending = started;
      const settle = () => {
        if (pending === started) pending = null;
      };
      started.then(settle, settle);
    }
    return pending;
  };
}
