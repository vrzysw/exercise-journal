import { describe, expect, it } from "vitest";
import {
  encodeSessionCookie,
  minutesLeft,
  parseSessionCookie,
  readSessionPayload,
  type CookieLike,
} from "@/lib/session-cookie";

const REF = "tjjlisbiqlfgiaxchsqn";
const SESSION_NAME = `sb-${REF}-auth-token`;

function encode(payload: unknown): string {
  return "base64-" + Buffer.from(JSON.stringify(payload), "utf8").toString("base64");
}

function cookie(name: string, value: string): CookieLike {
  return { name, value };
}

const SAMPLE = {
  access_token: "access-abc",
  refresh_token: "refresh-xyz",
  expires_at: 1796054571,
  user: { email: "1502673072@qq.com" },
};

describe("parseSessionCookie", () => {
  it("认出 base64- 前缀的单条 cookie，并解出四个字段", () => {
    const session = parseSessionCookie([cookie(SESSION_NAME, encode(SAMPLE))]);

    expect(session).not.toBeNull();
    expect(session?.projectRef).toBe(REF);
    expect(session?.accessToken).toBe("access-abc");
    expect(session?.refreshToken).toBe("refresh-xyz");
    expect(session?.email).toBe("1502673072@qq.com");
    // cookie 里是秒，出去必须是毫秒
    expect(session?.expiresAtMs).toBe(1796054571 * 1000);
  });

  it("没有 base64- 前缀的纯 JSON 也认（手工造的 state.json 常是这样）", () => {
    const session = parseSessionCookie([
      cookie(SESSION_NAME, JSON.stringify({ refresh_token: "r1", expires_at: 1_800_000_000 })),
    ]);

    expect(session?.refreshToken).toBe("r1");
    expect(session?.accessToken).toBeNull();
    expect(session?.email).toBeNull();
  });

  it("cookie 里装的是数组时取第一个元素", () => {
    const session = parseSessionCookie([
      cookie(SESSION_NAME, encode([{ refresh_token: "from-array", expires_at: 1_800_000_000 }])),
    ]);

    expect(session?.refreshToken).toBe("from-array");
  });

  it("分片 cookie（.0 / .1）按序拼回再解", () => {
    const whole = encode(SAMPLE);
    const cut = Math.floor(whole.length / 2);
    const session = parseSessionCookie([
      cookie(`${SESSION_NAME}.1`, whole.slice(cut)),
      cookie(`${SESSION_NAME}.0`, whole.slice(0, cut)),
    ]);

    expect(session?.refreshToken).toBe("refresh-xyz");
    expect(session?.email).toBe("1502673072@qq.com");
  });

  it("坏 JSON 返回 null（不抛）", () => {
    expect(parseSessionCookie([cookie(SESSION_NAME, "base64-bm90LWpzb24=")])).toBeNull();
  });

  it("缺 refresh_token 返回 null（只有 access token 等于没有钥匙）", () => {
    expect(
      parseSessionCookie([cookie(SESSION_NAME, encode({ access_token: "a", expires_at: 1 }))]),
    ).toBeNull();
  });

  it("只有 code-verifier 那类 cookie 时返回 null（别把流程 cookie 当会话）", () => {
    const session = parseSessionCookie([
      cookie(`sb-${REF}-auth-token-flow-f8628815-code-verifier`, encode(SAMPLE)),
      cookie("pt_oauth_token", "ja*xx"),
    ]);

    expect(session).toBeNull();
  });

  it("顺手兼容毫秒级的 expires_at（13 位），不乘 1000", () => {
    const session = parseSessionCookie([
      cookie(SESSION_NAME, encode({ refresh_token: "r", expires_at: 1_796_054_571_000 })),
    ]);

    expect(session?.expiresAtMs).toBe(1_796_054_571_000);
  });
});

describe("minutesLeft", () => {
  it("算出还剩几分钟", () => {
    expect(minutesLeft(1_000_000 + 5 * 60_000, 1_000_000)).toBe(5);
  });

  it("已过期是负数", () => {
    expect(minutesLeft(1_000_000 - 3 * 60_000, 1_000_000)).toBe(-3);
  });

  it("没有到期时间就返回 null（别假装知道）", () => {
    expect(minutesLeft(null, 1_000_000)).toBeNull();
  });
});

/**
 * 「换完写回」这一对（2026-12-01 的真事故）：
 * refresh token 是一次一换的，自检为了判断能不能用必须真换一次，
 * 换完不写回，state.json 当场变废票，下一次只会得到 `refresh_token_already_used`。
 */
describe("readSessionPayload / encodeSessionCookie（换完要能写回）", () => {
  it("把原始 JSON 取出来，字段一个不少", () => {
    const found = readSessionPayload([cookie(SESSION_NAME, encode(SAMPLE))]);

    expect(found?.projectRef).toBe(REF);
    expect(found?.payload.access_token).toBe("access-abc");
    expect(found?.payload.refresh_token).toBe("refresh-xyz");
  });

  it("encode 出来的值能被 parse 读回来（往返不丢字段）", () => {
    const encoded = encodeSessionCookie({ ...SAMPLE, refresh_token: "refresh-new" });
    const session = parseSessionCookie([cookie(SESSION_NAME, encoded)]);

    expect(session?.refreshToken).toBe("refresh-new");
    expect(session?.email).toBe("1502673072@qq.com");
  });

  it("换新 token 后，只改 token 三件套，user 等字段原样保留", () => {
    const found = readSessionPayload([cookie(SESSION_NAME, encode(SAMPLE))]);
    const merged = { ...found!.payload, access_token: "a2", refresh_token: "r2" };
    const session = parseSessionCookie([cookie(SESSION_NAME, encodeSessionCookie(merged))]);

    expect(session?.accessToken).toBe("a2");
    expect(session?.refreshToken).toBe("r2");
    expect(session?.email).toBe("1502673072@qq.com");
  });

  it("认不出结构就返回 null（不抛）", () => {
    expect(readSessionPayload([cookie(SESSION_NAME, "base64-不是JSON")])).toBeNull();
    expect(readSessionPayload([])).toBeNull();
  });

  it("只有 code-verifier 那种 flow cookie 时不算会话", () => {
    expect(readSessionPayload([cookie(`${SESSION_NAME}-code-verifier`, "x")])).toBeNull();
  });
});
