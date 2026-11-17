import { EXTRA_VOCAB } from "./adaptive/bank-vocab";
import { db } from "./db";
import type { CefrLevel } from "./types";

export interface SeedWord {
  word: string;
  phonetic: string;
  meaningZh: string;
  meaningEn: string;
  example: string;
  collocations: string;
  cefrLevel: CefrLevel;
  topic: string;
}

export const SEED_VOCAB: SeedWord[] = [
  { word: "apple", phonetic: "/ˈæpl/", meaningZh: "苹果", meaningEn: "a round fruit", example: "I eat an apple every morning.", collocations: "fresh apple, apple pie", cefrLevel: "A1", topic: "生活" },
  { word: "hello", phonetic: "/həˈləʊ/", meaningZh: "你好", meaningEn: "a greeting", example: "Hello! Nice to meet you.", collocations: "say hello", cefrLevel: "A1", topic: "生活" },
  { word: "water", phonetic: "/ˈwɔːtə/", meaningZh: "水", meaningEn: "a clear liquid we drink", example: "Please drink more water.", collocations: "cold water, glass of water", cefrLevel: "A1", topic: "生活" },
  { word: "friend", phonetic: "/frend/", meaningZh: "朋友", meaningEn: "a person you like", example: "She is my best friend.", collocations: "close friend, make friends", cefrLevel: "A1", topic: "生活" },
  { word: "school", phonetic: "/skuːl/", meaningZh: "学校", meaningEn: "a place for learning", example: "I go to school by bus.", collocations: "primary school, after school", cefrLevel: "A1", topic: "生活" },
  { word: "family", phonetic: "/ˈfæməli/", meaningZh: "家庭", meaningEn: "parents and children", example: "My family lives in Beijing.", collocations: "family member, family dinner", cefrLevel: "A1", topic: "生活" },
  { word: "happy", phonetic: "/ˈhæpi/", meaningZh: "开心的", meaningEn: "feeling pleasure", example: "I feel happy today.", collocations: "happy birthday, feel happy", cefrLevel: "A1", topic: "生活" },
  { word: "breakfast", phonetic: "/ˈbrekfəst/", meaningZh: "早餐", meaningEn: "the first meal of the day", example: "I had eggs for breakfast.", collocations: "have breakfast, big breakfast", cefrLevel: "A1", topic: "生活" },
  { word: "travel", phonetic: "/ˈtrævl/", meaningZh: "旅行", meaningEn: "to go from place to place", example: "I love to travel in summer.", collocations: "travel abroad, travel light", cefrLevel: "A2", topic: "旅行" },
  { word: "airport", phonetic: "/ˈeəpɔːt/", meaningZh: "机场", meaningEn: "a place where planes take off", example: "We arrived at the airport early.", collocations: "airport security, international airport", cefrLevel: "A2", topic: "旅行" },
  { word: "order", phonetic: "/ˈɔːdə/", meaningZh: "点餐；订单", meaningEn: "to ask for food in a restaurant", example: "I'd like to order a coffee.", collocations: "order food, place an order", cefrLevel: "A2", topic: "生活" },
  { word: "weather", phonetic: "/ˈweðə/", meaningZh: "天气", meaningEn: "conditions outdoors", example: "The weather is nice today.", collocations: "bad weather, weather forecast", cefrLevel: "A2", topic: "生活" },
  { word: "hobby", phonetic: "/ˈhɒbi/", meaningZh: "爱好", meaningEn: "an activity done for pleasure", example: "Reading is my favorite hobby.", collocations: "hobby club, outdoor hobby", cefrLevel: "A2", topic: "生活" },
  { word: "message", phonetic: "/ˈmesɪdʒ/", meaningZh: "消息", meaningEn: "a piece of information sent", example: "I sent you a message.", collocations: "text message, leave a message", cefrLevel: "A2", topic: "科技" },
  { word: "meeting", phonetic: "/ˈmiːtɪŋ/", meaningZh: "会议", meaningEn: "a gathering for discussion", example: "We have a meeting at 3 pm.", collocations: "team meeting, schedule a meeting", cefrLevel: "A2", topic: "商业" },
  { word: "appreciate", phonetic: "/əˈpriːʃieɪt/", meaningZh: "感激；欣赏", meaningEn: "to be thankful for something", example: "I really appreciate your help.", collocations: "deeply appreciate, appreciate the effort", cefrLevel: "B1", topic: "生活" },
  { word: "environment", phonetic: "/ɪnˈvaɪrənmənt/", meaningZh: "环境", meaningEn: "the natural world around us", example: "We must protect the environment.", collocations: "natural environment, work environment", cefrLevel: "B1", topic: "科学" },
  { word: "decision", phonetic: "/dɪˈsɪʒn/", meaningZh: "决定", meaningEn: "a choice you make", example: "It was a difficult decision.", collocations: "make a decision, final decision", cefrLevel: "B1", topic: "商业" },
  { word: "experience", phonetic: "/ɪkˈspɪəriəns/", meaningZh: "经历；经验", meaningEn: "knowledge from doing something", example: "Traveling gave me valuable experience.", collocations: "work experience, share experience", cefrLevel: "B1", topic: "生活" },
  { word: "challenge", phonetic: "/ˈtʃælɪndʒ/", meaningZh: "挑战", meaningEn: "something difficult to do", example: "Learning English is a fun challenge.", collocations: "face a challenge, big challenge", cefrLevel: "B1", topic: "生活" },
  { word: "technology", phonetic: "/tekˈnɒlədʒi/", meaningZh: "科技", meaningEn: "scientific knowledge used in practice", example: "Technology changes our daily life.", collocations: "new technology, information technology", cefrLevel: "B1", topic: "科技" },
  { word: "opportunity", phonetic: "/ˌɒpəˈtjuːnəti/", meaningZh: "机会", meaningEn: "a chance to do something", example: "This job is a great opportunity.", collocations: "seize the opportunity, equal opportunity", cefrLevel: "B1", topic: "商业" },
  { word: "recommend", phonetic: "/ˌrekəˈmend/", meaningZh: "推荐", meaningEn: "to suggest something as good", example: "I recommend this restaurant.", collocations: "highly recommend, recommend to friends", cefrLevel: "B1", topic: "生活" },
  { word: "confidence", phonetic: "/ˈkɒnfɪdəns/", meaningZh: "自信", meaningEn: "belief in your own ability", example: "Speaking practice builds confidence.", collocations: "gain confidence, with confidence", cefrLevel: "B1", topic: "生活" },
  { word: "sustainable", phonetic: "/səˈsteɪnəbl/", meaningZh: "可持续的", meaningEn: "able to continue without harming the future", example: "We need sustainable energy sources.", collocations: "sustainable development, sustainable growth", cefrLevel: "B2", topic: "科学" },
  { word: "perspective", phonetic: "/pəˈspektɪv/", meaningZh: "视角；观点", meaningEn: "a particular way of thinking", example: "Travel gives you a new perspective.", collocations: "from my perspective, different perspective", cefrLevel: "B2", topic: "生活" },
  { word: "innovation", phonetic: "/ˌɪnəˈveɪʃn/", meaningZh: "创新", meaningEn: "a new idea or method", example: "Innovation drives the tech industry.", collocations: "product innovation, encourage innovation", cefrLevel: "B2", topic: "科技" },
  { word: "negotiate", phonetic: "/nɪˈɡəʊʃieɪt/", meaningZh: "谈判；协商", meaningEn: "to discuss to reach agreement", example: "They negotiated a better deal.", collocations: "negotiate a contract, negotiate with", cefrLevel: "B2", topic: "商业" },
  { word: "ambiguous", phonetic: "/æmˈbɪɡjuəs/", meaningZh: "含糊的；模棱两可的", meaningEn: "having more than one meaning", example: "His answer was ambiguous.", collocations: "ambiguous statement, remain ambiguous", cefrLevel: "C1", topic: "生活" },
  { word: "meticulous", phonetic: "/məˈtɪkjələs/", meaningZh: "一丝不苟的", meaningEn: "very careful about details", example: "She is meticulous about her research.", collocations: "meticulous attention, meticulous planning", cefrLevel: "C1", topic: "科学" },
];

export const ALL_SEED_VOCAB: SeedWord[] = [...SEED_VOCAB, ...EXTRA_VOCAB];

let seeding: Promise<void> | null = null;

export function seedVocabulary(): Promise<void> {
  // 单例 Promise：并发调用只会执行一次，避免重复插入
  if (!seeding) {
    seeding = doSeed().catch((err) => {
      seeding = null;
      throw err;
    });
  }
  return seeding;
}

async function doSeed() {
  // 只补缺失的词，已有词（含用户阅读时新增的词）保持不变
  const existing = new Set(
    (await db.vocabulary.toArray()).map((w) => w.word.toLowerCase())
  );
  const missing = ALL_SEED_VOCAB.filter((w) => !existing.has(w.word.toLowerCase()));
  if (!missing.length) return;
  await db.vocabulary.bulkAdd(
    missing.map((w) => ({
      word: w.word,
      phonetic: w.phonetic,
      meaningZh: w.meaningZh,
      meaningEn: w.meaningEn,
      example: w.example,
      collocations: w.collocations,
      cefrLevel: w.cefrLevel,
      topic: w.topic,
    }))
  );
}
