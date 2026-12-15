import { NextResponse } from "next/server";

import { ingestAnalyticsEvent } from "@/lib/analytics-server";

/**
 * 匿名访问统计的接收端（M15-1）。
 *
 * 为什么要有这一跳、而不是客户端直接写 Supabase：
 * - 客户端只与同源通信，省掉跨域预检、也不把「埋点接收器」暴露成公开写接口之外的东西；
 * - 服务端重新校验字段（见 `src/lib/analytics-server.ts`），表只开 INSERT 策略；
 * - 接口永远不返回 5xx：统计写失败（没配 Supabase / 网络抖）也回 204，别让客户端把它当业务错误。
 *
 * 响应约定：
 * - 204：合法事件，已接收（写没写进去不告诉客户端，避免探测数据库状态）；
 * - 400：JSON 读不出来，或字段不合法（event / anonId / path / utm / meta）。
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "bad_json" }, { status: 400 });
  }

  const result = await ingestAnalyticsEvent(raw);
  if (result.status === 400) {
    return NextResponse.json({ ok: false, error: "invalid_event", reason: result.reason }, { status: 400 });
  }
  return new NextResponse(null, { status: 204 });
}
