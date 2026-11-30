/**
 * 把「云端拒收」的原始错误翻成人话（M4-8，docs/23 的追加一节）。
 *
 * 为什么要在数据层做这件事：失败箱里那一行原本直接显示云端原话，
 * `违反检查约束 workouts_duration_range` 对写代码的人是线索，对记训练的人是噪音。
 * 但原话又不能删——真出问题时它是唯一能拿去搜的东西。所以这里只负责「人话」，
 * 原话由界面放进 `<details>` 里，默认收起。
 *
 * 判据只用**存下来的错误文本**：重放发生在客户端，错误对象早就变成字符串了
 * （`outbox.ts` 里只有 `lastError: string | null`）。所以按关键词匹配，
 * 不解析结构——结构在 `transport-error.ts` 里当场判断，这里只做归档。
 */

export interface QueuedFailureCopy {
  /** 一句话说明发生了什么（给用户看）。 */
  readonly human: string;
  /** 他接下来能做什么。 */
  readonly hint: string;
  /** 需要他先做点什么才能好（目前只有「重新登录」一种）。 */
  readonly action: "sign-in" | null;
}

/**
 * 常见 PostgREST / PostgreSQL 错误码 → 人话。
 * 只列真会遇到的几个，剩下的走兜底；宁可说「云端拒收」也不假装懂。
 */
const RULES: readonly {
  readonly pattern: RegExp;
  readonly copy: QueuedFailureCopy;
}[] = [
  {
    // 42501: permission denied / RLS 策略拒绝
    pattern: /42501|permission denied|insufficient privilege|row-level security/i,
    copy: {
      human: "云端说这条记录不属于你",
      hint: "多半是换了账号、或者登录过期了。重新登录之后再点「重试这条」。",
      action: "sign-in",
    },
  },
  {
    // 23514: check constraint violation
    pattern: /23514|check constraint|违反检查约束/i,
    copy: {
      human: "这条的数据不符合云端规则",
      hint: "常见是数值超出允许范围（比如时长只能 1–600 分钟）。在本机改一下再存，会自动重新排队。",
      action: null,
    },
  },
  {
    // 23505: duplicate key
    pattern: /23505|duplicate key|already exists/i,
    copy: {
      human: "云端已经有同号记录",
      hint: "先点「重试这条」；还不成说明本机这条和云端那条内容不一致，丢弃后重新编辑一次。",
      action: null,
    },
  },
  {
    // 23503: foreign key
    pattern: /23503|foreign key/i,
    copy: {
      human: "这条引用了一条云端没有的记录",
      hint: "多半是父记录（比如某次训练）没同步上去。先把父记录同步好，再点「重试这条」。",
      action: null,
    },
  },
  {
    // 22P02: invalid input syntax
    pattern: /22P02|invalid input syntax/i,
    copy: {
      human: "某个字段的类型不对",
      hint: "把这条在本机重新保存一次（数字框里别留空格或中文），会自动重新排队。",
      action: null,
    },
  },
  {
    // 队列层自己的拒绝：单条太大
    pattern: /太大|too large|payload/i,
    copy: {
      human: "这一条太大，送不出去",
      hint: "少见但真会发生（比如备注里粘了几千行）。把内容拆小或删掉一部分再存。",
      action: null,
    },
  },
];

/** 兜底：什么也没认出来时说的话。不猜，也不装作知道。 */
const FALLBACK: QueuedFailureCopy = {
  human: "云端拒收，但没说清原因",
  hint: "展开下面的原文看一眼；也可以点「重试这条」再试一次。",
  action: null,
};

/**
 * @param lastError 队列里存下来的错误文本（可能为 null：老数据或被清过）
 */
export function describeQueuedFailure(lastError: string | null): QueuedFailureCopy {
  if (!lastError || lastError.trim() === "") return FALLBACK;
  for (const rule of RULES) {
    if (rule.pattern.test(lastError)) return rule.copy;
  }
  return FALLBACK;
}
