/**
 * 参数化语法题库：每个语法点按难度分级，由模板 + 参数随机组合出大量不同题目。
 */

type Rand = () => number;
const pick = <T,>(arr: T[], r: Rand): T => arr[Math.floor(r() * arr.length)];

export interface GrammarItem {
  sentence: string; // 含 ___
  answer: string;
  distractors: string[];
  explanationZh: string;
  /** 用于写作翻译题的中文句子（可选） */
  zh?: string;
}

export interface GrammarPoint {
  key: string;
  label: string;
  difficulty: number;
  /** 分级测试 / 薄弱语法里使用的中文名称，用于映射 */
  aliases?: string[];
  gen: (r: Rand) => GrammarItem;
}

const SUBJ3 = [
  ["He", "他"],
  ["She", "她"],
  ["My brother", "我哥哥"],
  ["Tom", "汤姆"],
  ["Our teacher", "我们老师"],
  ["My mother", "我妈妈"],
] as const;
const VERBS3: [string, string, string][] = [
  ["play", "plays", "踢足球"],
  ["watch", "watches", "看电视"],
  ["go", "goes", "去上班"],
  ["study", "studies", "学英语"],
  ["drink", "drinks", "喝咖啡"],
  ["read", "reads", "看报纸"],
  ["wash", "washes", "洗碗"],
];
const OBJ3: Record<string, string> = {
  play: "football",
  watch: "TV",
  go: "to work",
  study: "English",
  drink: "coffee",
  read: "the newspaper",
  wash: "the dishes",
};
const FREQ = [
  ["every day", "每天"],
  ["every morning", "每天早上"],
  ["on Sundays", "每周日"],
  ["after dinner", "晚饭后"],
] as const;

const IRREG: [string, string, string, string][] = [
  // base, past, past participle, 中文
  ["go", "went", "gone", "去"],
  ["see", "saw", "seen", "看见"],
  ["eat", "ate", "eaten", "吃"],
  ["buy", "bought", "bought", "买"],
  ["write", "wrote", "written", "写"],
  ["take", "took", "taken", "拿；乘坐"],
  ["meet", "met", "met", "遇见"],
  ["make", "made", "made", "做"],
  ["drink", "drank", "drunk", "喝"],
  ["give", "gave", "given", "给"],
  ["find", "found", "found", "找到"],
  ["speak", "spoke", "spoken", "说"],
];
const IRREG_OBJ: Record<string, string> = {
  go: "to the cinema",
  see: "a great film",
  eat: "noodles for lunch",
  buy: "a new jacket",
  write: "a letter to my grandma",
  take: "a taxi home",
  meet: "an old friend",
  make: "a cake",
  drink: "a lot of water",
  give: "her a present",
  find: "my lost keys",
  speak: "to the manager",
};
const PAST_TIME = ["yesterday", "last week", "two days ago", "last night", "in 2019"];
const PEOPLE = ["I", "We", "They", "My friends", "Lucy"];

const ADJ: [string, string, string, string][] = [
  // adj, comparative, wrong1, 中文
  ["tall", "taller", "more tall", "高"],
  ["big", "bigger", "biger", "大"],
  ["good", "better", "gooder", "好"],
  ["bad", "worse", "badder", "糟"],
  ["beautiful", "more beautiful", "beautifuler", "漂亮"],
  ["expensive", "more expensive", "expensiver", "贵"],
  ["happy", "happier", "more happy", "开心"],
  ["interesting", "more interesting", "interestinger", "有趣"],
  ["fast", "faster", "more fast", "快"],
];
const PAIRS = [
  ["This city", "that one"],
  ["My new phone", "my old one"],
  ["Today's film", "yesterday's"],
  ["The red car", "the blue one"],
  ["Anna", "her sister"],
];

export const GRAMMAR_POINTS: GrammarPoint[] = [
  {
    key: "be-verb",
    label: "be 动词 am/is/are",
    difficulty: 1.1,
    aliases: ["一般现在时 be 动词", "be 动词"],
    gen: (r) => {
      const opts: [string, string, string][] = [
        ["I", "am", "我"],
        ["She", "is", "她"],
        ["They", "are", "他们"],
        ["My parents", "are", "我父母"],
        ["The weather", "is", "天气"],
        ["We", "are", "我们"],
        ["Tom", "is", "汤姆"],
      ];
      const [s, be] = pick(opts, r);
      const tail = pick(["very happy today", "at home now", "from China", "tired after work", "good at math"], r);
      const all = ["am", "is", "are", "be"];
      return {
        sentence: `${s} ___ ${tail}.`,
        answer: be,
        distractors: all.filter((x) => x !== be),
        explanationZh: `主语是 ${s}，be 动词用 ${be}：I 用 am，第三人称单数用 is，复数和 you 用 are。`,
      };
    },
  },
  {
    key: "articles",
    label: "冠词 a/an/the",
    difficulty: 1.4,
    gen: (r) => {
      const items: [string, string][] = [
        ["apple", "an"],
        ["umbrella", "an"],
        ["hour", "an"],
        ["egg", "an"],
        ["orange", "an"],
        ["book", "a"],
        ["university", "a"],
        ["cat", "a"],
        ["European city", "a"],
        ["idea", "an"],
      ];
      const [n, a] = pick(items, r);
      const lead = pick(["I have", "She wants", "There is", "He bought"], r);
      return {
        sentence: `${lead} ___ ${n}.`,
        answer: a,
        distractors: ["a", "an", "the", "/"].filter((x) => x !== a).slice(0, 3),
        explanationZh: `${n} 的发音以${a === "an" ? "元音" : "辅音"}音素开头，所以用 ${a}（看发音，不看字母）。`,
      };
    },
  },
  {
    key: "third-person-s",
    label: "一般现在时第三人称单数",
    difficulty: 1.6,
    aliases: ["一般现在时", "主谓一致"],
    gen: (r) => {
      const [s, sZh] = pick([...SUBJ3], r);
      const [base, third, vZh] = pick(VERBS3, r);
      const [f, fZh] = pick([...FREQ], r);
      return {
        sentence: `${s} ___ ${OBJ3[base]} ${f}.`,
        answer: third,
        distractors: [base, `is ${base}ing`, base === "go" ? "went" : `${base}ed`],
        explanationZh: `一般现在时，主语 ${s} 是第三人称单数，动词要加 -s/-es：${base} → ${third}。`,
        zh: `${sZh}${fZh}${vZh}。`,
      };
    },
  },
  {
    key: "past-simple",
    label: "一般过去时（不规则动词）",
    difficulty: 2.1,
    aliases: ["一般过去时"],
    gen: (r) => {
      const [base, past, pp, zh] = pick(IRREG, r);
      const who = pick(PEOPLE, r);
      const t = pick(PAST_TIME, r);
      return {
        sentence: `${who} ___ ${IRREG_OBJ[base]} ${t}.`,
        answer: past,
        distractors: [base, pp === past ? `${base}ed` : pp, `have ${pp}`].filter((x, i, a) => x !== past && a.indexOf(x) === i),
        explanationZh: `${t} 表示过去的时间，用一般过去时；${base}（${zh}）的过去式是不规则的 ${past}。`,
      };
    },
  },
  {
    key: "present-continuous",
    label: "现在进行时",
    difficulty: 2.3,
    gen: (r) => {
      const subj: [string, string][] = [
        ["I", "am"],
        ["She", "is"],
        ["They", "are"],
        ["The children", "are"],
        ["My dad", "is"],
      ];
      const [s, be] = pick(subj, r);
      const v = pick([
        ["cook", "cooking", "dinner"],
        ["read", "reading", "a magazine"],
        ["play", "playing", "games"],
        ["write", "writing", "an email"],
        ["swim", "swimming", "in the pool"],
      ], r);
      const cue = pick(["Look!", "Listen!", "Right now,", "At the moment,"], r);
      return {
        sentence: `${cue} ${s} ___ ${v[2]}.`,
        answer: `${be} ${v[1]}`,
        distractors: [v[0] === "write" ? "writes" : `${v[0]}s`, `${be} ${v[0]}`, v[0] === "write" ? "wrote" : `${v[0]}ed`],
        explanationZh: `${cue.replace(/[!,]/g, "")} 提示动作正在发生，用现在进行时 be + doing：${be} ${v[1]}。`,
      };
    },
  },
  {
    key: "comparatives",
    label: "形容词比较级",
    difficulty: 2.5,
    gen: (r) => {
      const [adj, comp, wrong, zh] = pick(ADJ, r);
      const [a, b] = pick(PAIRS, r);
      return {
        sentence: `${a} is ___ than ${b}. (${adj})`,
        answer: comp,
        distractors: [wrong, adj, adj === "good" ? "best" : `the most ${adj}`],
        explanationZh: `than 前用比较级。${adj}（${zh}）的比较级是 ${comp}。`,
      };
    },
  },
  {
    key: "prepositions-time",
    label: "时间介词 in/on/at",
    difficulty: 2.6,
    gen: (r) => {
      const items: [string, string, string][] = [
        ["7 o'clock", "at", "具体时刻用 at"],
        ["Monday", "on", "星期几用 on"],
        ["July", "in", "月份用 in"],
        ["2020", "in", "年份用 in"],
        ["my birthday", "on", "具体某一天用 on"],
        ["the morning", "in", "上午/下午/晚上用 in"],
        ["night", "at", "at night 是固定搭配"],
        ["the weekend", "at", "英式英语 at the weekend"],
        ["May 1st", "on", "具体日期用 on"],
      ];
      const [t, p, why] = pick(items, r);
      const lead = pick(["The meeting starts", "We met", "I usually go running", "The shop opens"], r);
      return {
        sentence: `${lead} ___ ${t}.`,
        answer: p,
        distractors: ["in", "on", "at", "by"].filter((x) => x !== p).slice(0, 3),
        explanationZh: `${why}，所以填 ${p}。`,
      };
    },
  },
  {
    key: "present-perfect",
    label: "现在完成时",
    difficulty: 3.1,
    aliases: ["现在完成时"],
    gen: (r) => {
      const [base, past, pp, zh] = pick(IRREG, r);
      const who: [string, string][] = [
        ["I", "have"],
        ["She", "has"],
        ["We", "have"],
        ["My boss", "has"],
      ];
      const [s, have] = pick(who, r);
      const cue = pick(["already", "just", "never"], r);
      return {
        sentence: `${s} ${have} ${cue} ___ ${IRREG_OBJ[base]}.`,
        answer: pp,
        distractors: [past === pp ? `${base}ed` : past, base, `${base}ing`].filter((x, i, a) => x !== pp && a.indexOf(x) === i),
        explanationZh: `have/has + ${cue} 构成现在完成时，后接过去分词：${base}（${zh}）→ ${pp}。`,
      };
    },
  },
  {
    key: "for-since",
    label: "for 与 since",
    difficulty: 3.3,
    gen: (r) => {
      const items: [string, string][] = [
        ["three years", "for"],
        ["2018", "since"],
        ["last summer", "since"],
        ["a long time", "for"],
        ["two hours", "for"],
        ["I was a child", "since"],
        ["Monday", "since"],
        ["ten minutes", "for"],
      ];
      const [t, p] = pick(items, r);
      const lead = pick(["I have lived here", "She has worked at this company", "We have known each other", "He has been ill"], r);
      return {
        sentence: `${lead} ___ ${t}.`,
        answer: p,
        distractors: ["for", "since", "from", "during"].filter((x) => x !== p).slice(0, 3),
        explanationZh: p === "for" ? `${t} 是一段时间，用 for。` : `${t} 是过去的一个起点，用 since。`,
      };
    },
  },
  {
    key: "first-conditional",
    label: "真实条件句（if + 一般现在时）",
    difficulty: 3.4,
    aliases: ["真实条件句", "条件句"],
    gen: (r) => {
      const items: [string, string, string, string][] = [
        ["it rains", "stay", "we", "at home"],
        ["you study hard", "pass", "you", "the exam"],
        ["she leaves now", "catch", "she", "the train"],
        ["they invite me", "go", "I", "to the party"],
        ["the price drops", "buy", "I", "the laptop"],
      ];
      const [cond, v, s, rest] = pick(items, r);
      return {
        sentence: `If ${cond}, ${s} ___ ${rest}.`,
        answer: `will ${v}`,
        distractors: [`would ${v}`, `${v}ed`.replace("eed", "ed"), `will ${v}ing`],
        explanationZh: "真实条件句：if 从句用一般现在时，主句用 will + 动词原形。",
      };
    },
  },
  {
    key: "passive-present",
    label: "被动语态",
    difficulty: 3.6,
    aliases: ["被动语态"],
    gen: (r) => {
      const items: [string, string, string, string][] = [
        ["English", "is", "spoken", "in many countries"],
        ["These phones", "are", "made", "in Shenzhen"],
        ["The office", "is", "cleaned", "every evening"],
        ["Rice", "is", "grown", "in the south"],
        ["The letters", "are", "delivered", "at 9 a.m."],
      ];
      const [s, be, pp, rest] = pick(items, r);
      const base = { spoken: "speak", made: "make", cleaned: "clean", grown: "grow", delivered: "deliver" }[pp] || pp;
      return {
        sentence: `${s} ___ ${rest}. (${base})`,
        answer: `${be} ${pp}`,
        distractors: [base + (be === "is" ? "s" : ""), `${be} ${base}ing`, `has ${pp}`],
        explanationZh: `主语 ${s} 是动作的承受者，用被动语态 be + 过去分词：${be} ${pp}。`,
      };
    },
  },
  {
    key: "gerund-infinitive",
    label: "动名词与不定式",
    difficulty: 3.7,
    gen: (r) => {
      const items: [string, "ing" | "to"][] = [
        ["enjoy", "ing"],
        ["avoid", "ing"],
        ["finish", "ing"],
        ["want", "to"],
        ["decide", "to"],
        ["hope", "to"],
        ["mind", "ing"],
        ["plan", "to"],
      ];
      const [v, kind] = pick(items, r);
      const act = pick([["swim", "swimming"], ["travel", "travelling"], ["read", "reading"], ["cook", "cooking"]], r);
      const s = pick(["I", "They", "We"], r);
      const ans = kind === "ing" ? act[1] : `to ${act[0]}`;
      return {
        sentence: `${s} ${v} ___ at weekends.`,
        answer: ans,
        distractors: [kind === "ing" ? `to ${act[0]}` : act[1], act[0], `${act[0]}s`],
        explanationZh: kind === "ing" ? `${v} 后接动名词（doing）。` : `${v} 后接不定式（to do）。`,
      };
    },
  },
  {
    key: "second-conditional",
    label: "虚拟条件句（与现在相反）",
    difficulty: 4.2,
    aliases: ["虚拟语气"],
    gen: (r) => {
      const items: [string, string, string, string][] = [
        ["have", "had", "more time", "I would travel more"],
        ["be", "were", "you", "I would accept the offer"],
        ["know", "knew", "her number", "I would call her"],
        ["live", "lived", "near the sea", "I would swim every day"],
        ["win", "won", "the lottery", "we would buy a house"],
      ];
      const [base, past, obj, main] = pick(items, r);
      const subj = base === "be" ? "I" : "I";
      return {
        sentence: `If ${subj} ___ ${obj}, ${main}.`,
        answer: past,
        distractors: [base === "be" ? "am" : base, `will ${base}`, `had ${base === "be" ? "been" : past}`],
        explanationZh: "与现在事实相反的虚拟条件句：if 从句用一般过去时（be 一律用 were），主句用 would + 动词原形。",
      };
    },
  },
  {
    key: "relative-clauses",
    label: "定语从句关系词",
    difficulty: 4.4,
    gen: (r) => {
      const items: [string, string, string][] = [
        ["The woman ___ lives next door is a doctor.", "who", "先行词是人，作主语用 who。"],
        ["This is the book ___ changed my life.", "which", "先行词是物，用 which（或 that）。"],
        ["That's the man ___ car was stolen.", "whose", "表示所属关系（他的车）用 whose。"],
        ["This is the town ___ I grew up.", "where", "先行词是地点，且从句缺地点状语，用 where。"],
        ["I remember the day ___ we first met.", "when", "先行词是时间，从句缺时间状语，用 when。"],
        ["The student ___ won the prize is my cousin.", "who", "先行词是人，作主语用 who。"],
        ["The phone ___ I bought last week is broken.", "which", "先行词是物，在从句中作宾语用 which。"],
      ];
      const [s, a, why] = pick(items, r);
      return {
        sentence: s,
        answer: a,
        distractors: ["who", "which", "whose", "where", "when"].filter((x) => x !== a).slice(0, 3),
        explanationZh: why,
      };
    },
  },
  {
    key: "reported-speech",
    label: "间接引语时态后移",
    difficulty: 4.6,
    gen: (r) => {
      const items: [string, string, string, string][] = [
        ['"I am tired,"', "she said that she ___ tired.", "was", "am → was"],
        ['"I will call you,"', "he said that he ___ call me.", "would", "will → would"],
        ['"We are leaving,"', "they said that they ___ leaving.", "were", "are → were"],
        ['"I can swim,"', "Tom said that he ___ swim.", "could", "can → could"],
        ['"I have finished,"', "she said that she ___ finished.", "had", "have → had"],
      ];
      const [q, s, a, why] = pick(items, r);
      const dist: Record<string, string[]> = {
        was: ["is", "were", "has been"],
        would: ["will", "should", "is"],
        were: ["are", "was", "be"],
        could: ["can", "may", "would"],
        had: ["has", "have", "was"],
      };
      return {
        sentence: `${q} → ${s.charAt(0).toUpperCase()}${s.slice(1)}`,
        answer: a,
        distractors: dist[a],
        explanationZh: `主句是过去时（said），间接引语时态要后移：${why}。`,
      };
    },
  },
  {
    key: "third-conditional",
    label: "虚拟条件句（与过去相反）",
    difficulty: 5.1,
    gen: (r) => {
      const items: [string, string][] = [
        ["If she had studied harder, she ___ the exam.", "passed"],
        ["If we had left earlier, we ___ the train.", "caught"],
        ["If I had known, I ___ you.", "told"],
        ["If they had listened, they ___ the mistake.", "avoided"],
      ];
      const [s, pp] = pick(items, r);
      return {
        sentence: s,
        answer: `would have ${pp}`,
        distractors: [`would ${pp.replace(/ed$/, "")}`, `will have ${pp}`, `had ${pp}`],
        explanationZh: "与过去事实相反：if 从句用 had done，主句用 would have done。",
      };
    },
  },
  {
    key: "inversion",
    label: "否定副词倒装",
    difficulty: 5.4,
    gen: (r) => {
      const items: [string, string, string[]][] = [
        ["Never ___ such a beautiful view.", "have I seen", ["I have seen", "I saw", "seen I have"]],
        ["Rarely ___ late for work.", "is he", ["he is", "he was being", "does he is"]],
        ["Not only ___ the exam, but she also got the top score.", "did she pass", ["she passed", "passed she", "she did pass"]],
        ["Hardly ___ home when it started to rain.", "had we got", ["we had got", "we got", "did we got"]],
        ["Seldom ___ such kindness.", "do we see", ["we see", "we do see", "see we"]],
      ];
      const [s, a, d] = pick(items, r);
      return {
        sentence: s,
        answer: a,
        distractors: d,
        explanationZh: "Never / Rarely / Not only / Hardly / Seldom 等否定副词放句首时，句子要部分倒装（助动词提到主语前）。",
      };
    },
  },
  {
    key: "subjunctive-mandative",
    label: "建议/要求类虚拟语气",
    difficulty: 6.1,
    gen: (r) => {
      const items: [string, string, string[]][] = [
        ["The committee insisted that he ___ present at the meeting.", "be", ["is", "was", "will be"]],
        ["It is essential that every student ___ the form.", "complete", ["completes", "completed", "will complete"]],
        ["She recommended that the plan ___ postponed.", "be", ["is", "was", "has been"]],
        ["The doctor suggested that he ___ smoking.", "stop", ["stops", "stopped", "will stop"]],
      ];
      const [s, a, d] = pick(items, r);
      return {
        sentence: s,
        answer: a,
        distractors: d,
        explanationZh: "insist / recommend / suggest / essential 等表示要求、建议时，that 从句用 (should) + 动词原形。",
      };
    },
  },
];

export function grammarPointByKey(key: string) {
  return GRAMMAR_POINTS.find((g) => g.key === key);
}

/** 把分级测试里的中文薄弱语法名映射到语法点 key */
export function grammarKeyFromAlias(name: string): string | undefined {
  const g = GRAMMAR_POINTS.find((p) => p.label === name || (p.aliases || []).includes(name));
  return g?.key;
}
