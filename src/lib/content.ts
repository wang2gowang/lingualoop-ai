import { z } from "zod";
import { chatJsonStrict, isAiConfigured } from "./ai";
import type { CefrLevel, ListeningMaterial, ReadingMaterial } from "./types";

const READING_SEEDS: Record<
  string,
  Omit<ReadingMaterial, "id">[]
> = {
  A1: [
    {
      title: "My Morning",
      content:
        "I wake up at seven. I wash my face and eat breakfast. Then I go to school. I like my teachers and my friends.",
      translation:
        "我七点起床。我洗脸并吃早餐。然后我去学校。我喜欢我的老师和朋友。",
      sentences: [
        { en: "I wake up at seven.", zh: "我七点起床。" },
        { en: "I wash my face and eat breakfast.", zh: "我洗脸并吃早餐。" },
        { en: "Then I go to school.", zh: "然后我去学校。" },
        {
          en: "I like my teachers and my friends.",
          zh: "我喜欢我的老师和朋友。",
        },
      ],
      keyVocab: [
        { word: "wake up", meaning: "起床" },
        { word: "breakfast", meaning: "早餐" },
        { word: "teacher", meaning: "老师" },
      ],
      phrases: [{ phrase: "wake up", meaning: "醒来 / 起床" }],
      grammarNotes: ["一般现在时描述日常习惯：I wake up / I go."],
      questions: [
        {
          q: "What time does the writer wake up?",
          options: ["Six", "Seven", "Eight", "Nine"],
          answer: 1,
          explanation: "文中写 I wake up at seven.",
        },
        {
          q: "Where does the writer go?",
          options: ["School", "Hospital", "Airport", "Shop"],
          answer: 0,
          explanation: "Then I go to school.",
        },
        {
          q: "Who does the writer like?",
          options: [
            "Teachers and friends",
            "Only strangers",
            "Nobody",
            "Only animals",
          ],
          answer: 0,
          explanation: "I like my teachers and my friends.",
        },
      ],
      level: "A1",
      topic: "生活",
    },
  ],
  A2: [
    {
      title: "A Trip to the Park",
      content:
        "Last Sunday, Lily went to the park with her family. The weather was sunny and warm. They played games, took photos, and ate sandwiches. Lily felt happy because she could relax outdoors.",
      translation:
        "上周日，莉莉和家人去了公园。天气晴朗温暖。他们玩游戏、拍照、吃三明治。莉莉很开心，因为她可以在户外放松。",
      sentences: [
        {
          en: "Last Sunday, Lily went to the park with her family.",
          zh: "上周日，莉莉和家人去了公园。",
        },
        {
          en: "The weather was sunny and warm.",
          zh: "天气晴朗温暖。",
        },
        {
          en: "They played games, took photos, and ate sandwiches.",
          zh: "他们玩游戏、拍照、吃三明治。",
        },
        {
          en: "Lily felt happy because she could relax outdoors.",
          zh: "莉莉很开心，因为她可以在户外放松。",
        },
      ],
      keyVocab: [
        { word: "weather", meaning: "天气" },
        { word: "sandwich", meaning: "三明治" },
        { word: "outdoors", meaning: "户外" },
      ],
      phrases: [
        { phrase: "take photos", meaning: "拍照" },
        { phrase: "feel happy", meaning: "感到开心" },
      ],
      grammarNotes: ["一般过去时：went / played / felt。"],
      questions: [
        {
          q: "When did Lily go to the park?",
          options: ["Last Sunday", "Yesterday morning", "Next week", "Tonight"],
          answer: 0,
          explanation: "Last Sunday...",
        },
        {
          q: "How was the weather?",
          options: ["Sunny and warm", "Cold and rainy", "Snowy", "Windy and dark"],
          answer: 0,
          explanation: "The weather was sunny and warm.",
        },
        {
          q: "Why was Lily happy?",
          options: [
            "She could relax outdoors",
            "She lost her phone",
            "It rained all day",
            "She stayed home",
          ],
          answer: 0,
          explanation: "because she could relax outdoors.",
        },
      ],
      level: "A2",
      topic: "生活",
    },
  ],
  B1: [
    {
      title: "Why People Learn English",
      content:
        "Many people learn English because it opens doors to study, travel, and work. Online tools make practice easier, but progress still depends on consistent effort. Learners who speak a little every day often improve faster than those who only memorize word lists.",
      translation:
        "许多人学习英语，因为它能为学习、旅行和工作打开大门。在线工具让练习更容易，但进步仍取决于持续努力。每天说一点英语的学习者，往往比只背单词表的人进步更快。",
      sentences: [
        {
          en: "Many people learn English because it opens doors to study, travel, and work.",
          zh: "许多人学习英语，因为它能为学习、旅行和工作打开大门。",
        },
        {
          en: "Online tools make practice easier, but progress still depends on consistent effort.",
          zh: "在线工具让练习更容易，但进步仍取决于持续努力。",
        },
        {
          en: "Learners who speak a little every day often improve faster than those who only memorize word lists.",
          zh: "每天说一点英语的学习者，往往比只背单词表的人进步更快。",
        },
      ],
      keyVocab: [
        { word: "consistent", meaning: "持续的；一贯的" },
        { word: "progress", meaning: "进步" },
        { word: "memorize", meaning: "记忆；背诵" },
      ],
      phrases: [
        { phrase: "open doors to", meaning: "为……打开大门" },
        { phrase: "depend on", meaning: "取决于" },
      ],
      grammarNotes: [
        "比较结构：improve faster than...",
        "定语从句：Learners who speak...",
      ],
      questions: [
        {
          q: "According to the text, what still matters most for progress?",
          options: [
            "Consistent effort",
            "Expensive courses only",
            "Avoiding speaking",
            "Memorizing nothing",
          ],
          answer: 0,
          explanation: "progress still depends on consistent effort.",
        },
        {
          q: "Who often improves faster?",
          options: [
            "People who speak a little every day",
            "People who never practice",
            "People who only buy books",
            "People who avoid English",
          ],
          answer: 0,
          explanation: "Learners who speak a little every day...",
        },
        {
          q: "English can help with:",
          options: [
            "Study, travel, and work",
            "Only cooking",
            "Only sleeping",
            "Nothing useful",
          ],
          answer: 0,
          explanation: "opens doors to study, travel, and work.",
        },
      ],
      level: "B1",
      topic: "科技",
    },
  ],
  B2: [
    {
      title: "Remote Work and Collaboration",
      content:
        "Remote work offers flexibility and reduces commuting time, which many employees appreciate. However, informal collaboration can become harder when teammates rarely meet face to face. Successful teams usually set clear goals, schedule regular check-ins, and use shared documents carefully.",
      translation:
        "远程工作提供灵活性并减少通勤时间，这让许多员工感到满意。然而，当同事很少面对面交流时，非正式协作可能变得更难。成功的团队通常会设定清晰目标、安排定期沟通，并谨慎使用共享文档。",
      sentences: [
        {
          en: "Remote work offers flexibility and reduces commuting time, which many employees appreciate.",
          zh: "远程工作提供灵活性并减少通勤时间，这让许多员工感到满意。",
        },
        {
          en: "However, informal collaboration can become harder when teammates rarely meet face to face.",
          zh: "然而，当同事很少面对面交流时，非正式协作可能变得更难。",
        },
        {
          en: "Successful teams usually set clear goals, schedule regular check-ins, and use shared documents carefully.",
          zh: "成功的团队通常会设定清晰目标、安排定期沟通，并谨慎使用共享文档。",
        },
      ],
      keyVocab: [
        { word: "flexibility", meaning: "灵活性" },
        { word: "collaboration", meaning: "协作" },
        { word: "commuting", meaning: "通勤" },
      ],
      phrases: [
        { phrase: "face to face", meaning: "面对面" },
        { phrase: "set clear goals", meaning: "设定清晰目标" },
      ],
      grammarNotes: ["非限制性定语从句：..., which many employees appreciate."],
      questions: [
        {
          q: "What do many employees appreciate?",
          options: [
            "Flexibility and less commuting",
            "Longer meetings only",
            "No goals",
            "Avoiding documents",
          ],
          answer: 0,
          explanation: "flexibility and reduces commuting time...",
        },
        {
          q: "What can become harder remotely?",
          options: [
            "Informal collaboration",
            "Drinking water",
            "Sleeping",
            "Cooking rice",
          ],
          answer: 0,
          explanation: "informal collaboration can become harder...",
        },
        {
          q: "What helps successful teams?",
          options: [
            "Clear goals and regular check-ins",
            "Never communicating",
            "Hiding documents",
            "Ignoring teammates",
          ],
          answer: 0,
          explanation: "set clear goals, schedule regular check-ins...",
        },
      ],
      level: "B2",
      topic: "商业",
    },
  ],
};

const LISTENING_SEEDS: Record<string, Omit<ListeningMaterial, "id">[]> = {
  A1: [
    {
      title: "Greeting a Friend",
      script: "Hi! How are you today? I am fine, thank you. Let's go to the cafe.",
      translation: "嗨！你今天好吗？我很好，谢谢。我们去咖啡店吧。",
      keyVocab: [
        { word: "today", meaning: "今天" },
        { word: "cafe", meaning: "咖啡店" },
      ],
      questions: [
        {
          q: "Where do they want to go?",
          options: ["Cafe", "School", "Airport", "Hospital"],
          answer: 0,
          explanation: "Let's go to the cafe.",
        },
        {
          q: "How is the speaker?",
          options: ["Fine", "Sick", "Angry", "Busy"],
          answer: 0,
          explanation: "I am fine, thank you.",
        },
      ],
      level: "A1",
    },
  ],
  A2: [
    {
      title: "Ordering Food",
      script:
        "Good evening. I'd like a bowl of noodles and a glass of water, please. Also, could I have the bill later?",
      translation:
        "晚上好。我想要一碗面条和一杯水。另外，账单可以稍后再结吗？",
      keyVocab: [
        { word: "noodles", meaning: "面条" },
        { word: "bill", meaning: "账单" },
      ],
      questions: [
        {
          q: "What does the customer order?",
          options: [
            "Noodles and water",
            "Pizza and juice",
            "Only coffee",
            "A salad only",
          ],
          answer: 0,
          explanation: "a bowl of noodles and a glass of water",
        },
        {
          q: "When does the customer want the bill?",
          options: ["Later", "Right now", "Tomorrow", "Never"],
          answer: 0,
          explanation: "could I have the bill later?",
        },
      ],
      level: "A2",
    },
  ],
  B1: [
    {
      title: "Weekend Plans",
      script:
        "I'm thinking about visiting a museum this weekend. If the weather is nice, we can walk there and try a new restaurant nearby afterward.",
      translation:
        "我在考虑这个周末去博物馆。如果天气好，我们可以走着去，之后再试试附近一家新餐厅。",
      keyVocab: [
        { word: "museum", meaning: "博物馆" },
        { word: "afterward", meaning: "之后" },
      ],
      questions: [
        {
          q: "What place might they visit?",
          options: ["A museum", "A hospital", "A factory", "A bank"],
          answer: 0,
          explanation: "visiting a museum",
        },
        {
          q: "What depends on the weather?",
          options: [
            "Walking there",
            "Buying a car",
            "Changing jobs",
            "Sleeping all day",
          ],
          answer: 0,
          explanation: "If the weather is nice, we can walk there",
        },
      ],
      level: "B1",
    },
  ],
};

function clampLevel(level: CefrLevel): CefrLevel {
  if (level === "C1" || level === "C2") return "B2";
  return level;
}

const QSchema = z
  .object({
    q: z.string().min(3).max(300),
    options: z.array(z.string().min(1).max(200)).min(3).max(4),
    answer: z.number().int().min(0).max(3),
    explanation: z.string().min(1).max(300),
  })
  .refine((q) => q.answer < q.options.length, { message: "答案越界" });

const ReadingSchema = z.object({
  title: z.string().min(1).max(120),
  content: z.string().min(40).max(3000),
  translation: z.string().min(1).max(3000),
  sentences: z.array(z.object({ en: z.string(), zh: z.string() })).max(40).default([]),
  keyVocab: z.array(z.object({ word: z.string(), meaning: z.string() })).max(20).default([]),
  phrases: z.array(z.object({ phrase: z.string(), meaning: z.string() })).max(20).default([]),
  grammarNotes: z.array(z.string()).max(10).default([]),
  questions: z.array(QSchema).min(1).max(8),
});

const ListeningSchema = z.object({
  title: z.string().min(1).max(120),
  script: z.string().min(20).max(2000),
  translation: z.string().min(1).max(2000),
  keyVocab: z.array(z.object({ word: z.string(), meaning: z.string() })).max(20).default([]),
  questions: z.array(QSchema).min(1).max(8),
});

/** 选一篇最近没读过的种子材料（同级别轮换，没有就用相邻级别） */
function pickSeed<T extends { title: string }>(
  table: Record<string, T[]>,
  lv: CefrLevel,
  avoid: string[]
): T {
  const order: CefrLevel[] = ["A1", "A2", "B1", "B2"];
  const idx = Math.max(0, order.indexOf(lv));
  const near = [lv, order[idx - 1], order[idx + 1]].filter(Boolean) as CefrLevel[];
  for (const l of near) {
    const fresh = (table[l] || []).find((m) => !avoid.includes(m.title));
    if (fresh) return fresh;
  }
  const pool = table[lv] || table.A2;
  return pool[avoid.length % pool.length];
}

export async function generateReading(
  level: CefrLevel,
  topic: string,
  avoidTitles: string[] = []
): Promise<{ material: Omit<ReadingMaterial, "id">; source: "ai" | "fallback"; notice?: string }> {
  const lv = clampLevel(level);
  const base = { ...pickSeed(READING_SEEDS, lv, avoidTitles), level: lv };
  if (!isAiConfigured()) return { material: base, source: "fallback" };
  const r = await chatJsonStrict(
    `Generate an English reading passage for CEFR ${lv} about ${topic}. Keep vocabulary appropriate to ${lv}. Return JSON with title, content, translation (Chinese), sentences ([{en,zh}]), keyVocab ([{word,meaning}]), phrases ([{phrase,meaning}]), grammarNotes (string[], Chinese), questions ([{q,options (4),answer (0-based index),explanation (Chinese)}]).`,
    `Level: ${lv}. Topic: ${topic}. About 120-220 words for B1+, shorter for A1-A2. 3-4 questions.${
      avoidTitles.length ? ` Do not reuse these titles/topics: ${avoidTitles.join("; ")}.` : ""
    }`,
    { temperature: 0.8 }
  );
  if (!r.ok) return { material: base, source: "fallback", notice: r.error };
  const p = ReadingSchema.safeParse(r.data);
  if (!p.success) return { material: base, source: "fallback", notice: "AI 返回的阅读材料格式不正确，已使用本地材料。" };
  return { material: { ...p.data, level: lv, topic }, source: "ai" };
}

export async function generateListening(
  level: CefrLevel,
  avoidTitles: string[] = []
): Promise<{
  material: Omit<ListeningMaterial, "id">;
  source: "ai" | "fallback";
  notice?: string;
}> {
  const lv = clampLevel(level);
  const base = { ...pickSeed(LISTENING_SEEDS, lv, avoidTitles), level: lv };
  if (!isAiConfigured()) return { material: base, source: "fallback" };
  const r = await chatJsonStrict(
    `Generate a short English listening script for CEFR ${lv}. Return JSON with title, script, translation (Chinese), keyVocab ([{word,meaning}]), questions ([{q,options (4),answer (0-based index),explanation (Chinese)}]).`,
    `Level: ${lv}. Script should be 2-5 sentences. 2-3 questions.${
      avoidTitles.length ? ` Do not reuse these titles/topics: ${avoidTitles.join("; ")}.` : ""
    }`,
    { temperature: 0.8 }
  );
  if (!r.ok) return { material: base, source: "fallback", notice: r.error };
  const p = ListeningSchema.safeParse(r.data);
  if (!p.success) return { material: base, source: "fallback", notice: "AI 返回的听力材料格式不正确，已使用本地材料。" };
  return { material: { ...p.data, level: lv }, source: "ai" };
}
