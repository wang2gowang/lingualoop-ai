import type { PlacementQuestion, Skill } from "./types";

export const PLACEMENT_SKILLS: Skill[] = [
  "vocabulary",
  "grammar",
  "reading",
  "listening",
  "speaking",
  "writing",
];

/** Questions per skill for adaptive test (pick by difficulty). */
export const PLACEMENT_BANK: PlacementQuestion[] = [
  // Vocabulary
  {
    id: "v1",
    skill: "vocabulary",
    difficulty: 1,
    type: "mcq",
    prompt: 'What does "apple" mean?',
    promptZh: "apple 的意思是？",
    options: ["苹果", "香蕉", "桌子", "书"],
    correctIndex: 0,
    word: "apple",
  },
  {
    id: "v2",
    skill: "vocabulary",
    difficulty: 2,
    type: "mcq",
    prompt: 'Choose the best meaning of "airport".',
    promptZh: "airport 的最佳释义是？",
    options: ["火车站", "机场", "医院", "图书馆"],
    correctIndex: 1,
    word: "airport",
  },
  {
    id: "v3",
    skill: "vocabulary",
    difficulty: 3,
    type: "mcq",
    prompt: 'Which sentence uses "appreciate" correctly?',
    options: [
      "I appreciate your help.",
      "I appreciate to the park.",
      "Appreciate is raining.",
      "She appreciate yesterday.",
    ],
    correctIndex: 0,
    word: "appreciate",
  },
  {
    id: "v4",
    skill: "vocabulary",
    difficulty: 4,
    type: "mcq",
    prompt: '"Sustainable development" is closest to:',
    options: [
      "Development that can continue long-term",
      "Very fast growth only",
      "A short vacation plan",
      "A cooking method",
    ],
    correctIndex: 0,
    word: "sustainable",
  },
  {
    id: "v5",
    skill: "vocabulary",
    difficulty: 5,
    type: "mcq",
    prompt: 'A "meticulous" person is someone who:',
    options: [
      "Pays careful attention to details",
      "Always arrives late",
      "Dislikes reading",
      "Speaks very loudly",
    ],
    correctIndex: 0,
    word: "meticulous",
  },
  {
    id: "v6",
    skill: "vocabulary",
    difficulty: 6,
    type: "mcq",
    prompt: 'An "ambiguous" statement is:',
    options: [
      "Unclear and open to more than one interpretation",
      "Always completely false",
      "Written only in poetry",
      "A mathematical formula",
    ],
    correctIndex: 0,
    word: "ambiguous",
  },

  // Grammar
  {
    id: "g1",
    skill: "grammar",
    difficulty: 1,
    type: "mcq",
    prompt: "She ___ a student.",
    options: ["is", "are", "am", "be"],
    correctIndex: 0,
    grammarTopic: "一般现在时 be 动词",
  },
  {
    id: "g2",
    skill: "grammar",
    difficulty: 2,
    type: "mcq",
    prompt: "I ___ to the store yesterday.",
    options: ["go", "goes", "went", "going"],
    correctIndex: 2,
    grammarTopic: "一般过去时",
  },
  {
    id: "g3",
    skill: "grammar",
    difficulty: 3,
    type: "mcq",
    prompt: "He has ___ in London for three years.",
    options: ["live", "lived", "living", "lives"],
    correctIndex: 1,
    grammarTopic: "现在完成时",
  },
  {
    id: "g4",
    skill: "grammar",
    difficulty: 4,
    type: "mcq",
    prompt: "If it rains tomorrow, we ___ stay home.",
    options: ["will", "would", "have", "are"],
    correctIndex: 0,
    grammarTopic: "真实条件句",
  },
  {
    id: "g5",
    skill: "grammar",
    difficulty: 5,
    type: "mcq",
    prompt: "The book ___ by millions of people.",
    options: ["has read", "was reading", "has been read", "reads"],
    correctIndex: 2,
    grammarTopic: "被动语态",
  },
  {
    id: "g6",
    skill: "grammar",
    difficulty: 6,
    type: "mcq",
    prompt: "Had I known earlier, I ___ differently.",
    options: ["would have acted", "will act", "acted", "am acting"],
    correctIndex: 0,
    grammarTopic: "虚拟语气",
  },

  // Reading
  {
    id: "r1",
    skill: "reading",
    difficulty: 1,
    type: "mcq",
    prompt:
      'Read: "Tom has a cat. The cat is black." What color is the cat?',
    options: ["Black", "White", "Brown", "Orange"],
    correctIndex: 0,
  },
  {
    id: "r2",
    skill: "reading",
    difficulty: 2,
    type: "mcq",
    prompt:
      'Read: "Anna usually takes the bus to work, but today she walked because the weather was nice." Why did Anna walk today?',
    options: [
      "The weather was nice",
      "The bus was broken",
      "She lost her ticket",
      "She was late",
    ],
    correctIndex: 0,
  },
  {
    id: "r3",
    skill: "reading",
    difficulty: 3,
    type: "mcq",
    prompt:
      'Read: "Although the museum was crowded, Mia enjoyed the exhibition because she finally saw her favorite paintings." What is the main idea?',
    options: [
      "Mia enjoyed the exhibition despite the crowd",
      "Mia disliked museums",
      "The museum was empty",
      "Mia painted the pictures",
    ],
    correctIndex: 0,
  },
  {
    id: "r4",
    skill: "reading",
    difficulty: 4,
    type: "mcq",
    prompt:
      'Read: "Remote work can increase flexibility, yet some employees miss the informal collaboration that happens in offices." What trade-off is described?',
    options: [
      "Flexibility versus informal collaboration",
      "Salary versus vacation",
      "Speed versus accuracy",
      "Food versus drink",
    ],
    correctIndex: 0,
  },
  {
    id: "r5",
    skill: "reading",
    difficulty: 5,
    type: "mcq",
    prompt:
      'Read: "Critics argue that algorithms amplify existing biases, while proponents claim careful auditing can mitigate harm." The author presents:',
    options: [
      "Two contrasting viewpoints",
      "Only one proven fact",
      "A cooking recipe",
      "A travel itinerary",
    ],
    correctIndex: 0,
  },
  {
    id: "r6",
    skill: "reading",
    difficulty: 6,
    type: "mcq",
    prompt:
      'Read: "The paper\'s contribution lies less in proposing a novel architecture than in rigorously evaluating when simpler baselines suffice." The contribution is mainly:',
    options: [
      "Careful evaluation of when simpler methods work",
      "Inventing a brand-new architecture",
      "Ignoring baselines",
      "Collecting more data only",
    ],
    correctIndex: 0,
  },

  // Listening (browser TTS reads listeningText)
  {
    id: "l1",
    skill: "listening",
    difficulty: 1,
    type: "listening",
    prompt: "Listen and choose what you hear.",
    promptZh: "听音频，选择你听到的内容。",
    listeningText: "Good morning. How are you?",
    options: [
      "Good morning. How are you?",
      "Good night. See you later.",
      "Where is the station?",
      "I like pizza.",
    ],
    correctIndex: 0,
  },
  {
    id: "l2",
    skill: "listening",
    difficulty: 2,
    type: "listening",
    prompt: "What does the speaker want?",
    listeningText: "I'd like a cup of coffee and a sandwich, please.",
    options: [
      "Coffee and a sandwich",
      "Tea and cake",
      "Only water",
      "A train ticket",
    ],
    correctIndex: 0,
  },
  {
    id: "l3",
    skill: "listening",
    difficulty: 3,
    type: "listening",
    prompt: "Where are they going?",
    listeningText:
      "Let's meet at the museum at two o'clock. Don't forget your ticket.",
    options: ["Museum", "Hospital", "Airport", "School"],
    correctIndex: 0,
  },
  {
    id: "l4",
    skill: "listening",
    difficulty: 4,
    type: "listening",
    prompt: "What is the main advice?",
    listeningText:
      "If you want to improve your English, practice speaking every day, even for ten minutes.",
    options: [
      "Practice speaking daily",
      "Only memorize grammar rules",
      "Stop listening to English",
      "Travel less",
    ],
    correctIndex: 0,
  },
  {
    id: "l5",
    skill: "listening",
    difficulty: 5,
    type: "listening",
    prompt: "What concern does the speaker raise?",
    listeningText:
      "While online courses are convenient, learners often struggle to stay motivated without a clear schedule.",
    options: [
      "Motivation without a clear schedule",
      "The price of coffee",
      "Airport delays",
      "Weather forecasts",
    ],
    correctIndex: 0,
  },
  {
    id: "l6",
    skill: "listening",
    difficulty: 6,
    type: "listening",
    prompt: "What is the speaker's conclusion?",
    listeningText:
      "Ultimately, sustainable progress depends less on sudden bursts of effort than on consistent, reflective practice over time.",
    options: [
      "Consistent reflective practice matters most",
      "Only sudden effort works",
      "Practice is unnecessary",
      "Reflection should be avoided",
    ],
    correctIndex: 0,
  },

  // Speaking (open + rule/AI graded)
  {
    id: "s1",
    skill: "speaking",
    difficulty: 1,
    type: "speaking",
    prompt: "Please introduce yourself in one or two short sentences.",
    promptZh: "请用一两句英语简单介绍自己。",
    sampleAnswer: "My name is Alex. I am a student.",
  },
  {
    id: "s2",
    skill: "speaking",
    difficulty: 2,
    type: "speaking",
    prompt: "Talk about your favorite food.",
    promptZh: "谈谈你最喜欢的食物。",
    sampleAnswer: "I like noodles because they are delicious.",
  },
  {
    id: "s3",
    skill: "speaking",
    difficulty: 3,
    type: "speaking",
    prompt: "Describe what you did last weekend.",
    sampleAnswer: "Last weekend I visited a park and met my friends.",
  },
  {
    id: "s4",
    skill: "speaking",
    difficulty: 4,
    type: "speaking",
    prompt: "Explain why learning English is useful for you.",
    sampleAnswer:
      "Learning English helps me communicate with people from other countries and find better jobs.",
  },
  {
    id: "s5",
    skill: "speaking",
    difficulty: 5,
    type: "speaking",
    prompt: "Discuss an advantage and a disadvantage of social media.",
    sampleAnswer:
      "Social media helps people stay connected, but it can also waste time and reduce focus.",
  },
  {
    id: "s6",
    skill: "speaking",
    difficulty: 6,
    type: "speaking",
    prompt:
      "Argue whether remote work improves productivity. Give reasons.",
    sampleAnswer:
      "Remote work can improve productivity by reducing commuting and allowing focused time, though collaboration may suffer without clear processes.",
  },

  // Writing
  {
    id: "w1",
    skill: "writing",
    difficulty: 1,
    type: "open",
    prompt: "Write one sentence about your name and city.",
    promptZh: "写一句关于你名字和城市的句子。",
    sampleAnswer: "My name is Li Hua and I live in Shanghai.",
  },
  {
    id: "w2",
    skill: "writing",
    difficulty: 2,
    type: "open",
    prompt: "Write 2–3 sentences about your daily routine.",
    sampleAnswer:
      "I wake up at seven. Then I go to work. In the evening I watch TV.",
  },
  {
    id: "w3",
    skill: "writing",
    difficulty: 3,
    type: "open",
    prompt: "Write a short paragraph about a memorable trip.",
    sampleAnswer:
      "Last year I visited Hangzhou. The West Lake was beautiful and the food was great. I want to go again.",
  },
  {
    id: "w4",
    skill: "writing",
    difficulty: 4,
    type: "open",
    prompt: "Describe your favorite movie and explain why you like it.",
    sampleAnswer:
      "My favorite movie is a comedy because it makes me laugh and teaches me about friendship.",
  },
  {
    id: "w5",
    skill: "writing",
    difficulty: 5,
    type: "open",
    prompt:
      "Write about the advantages and disadvantages of online learning.",
    sampleAnswer:
      "Online learning is flexible and accessible, but it requires strong self-discipline and may reduce face-to-face interaction.",
  },
  {
    id: "w6",
    skill: "writing",
    difficulty: 6,
    type: "open",
    prompt:
      "Discuss how AI might change education in the next decade. Support your view.",
    sampleAnswer:
      "AI could personalize learning paths and automate feedback, yet teachers remain essential for motivation, ethics, and complex guidance.",
  },
];

export function pickQuestion(
  skill: Skill,
  difficulty: number,
  usedIds: Set<string>
): PlacementQuestion | null {
  const d = Math.max(1, Math.min(6, difficulty));
  const pool = PLACEMENT_BANK.filter(
    (q) => q.skill === skill && !usedIds.has(q.id)
  );
  if (pool.length === 0) return null;

  const exact = pool.filter((q) => q.difficulty === d);
  if (exact.length) return exact[0];

  pool.sort(
    (a, b) => Math.abs(a.difficulty - d) - Math.abs(b.difficulty - d)
  );
  return pool[0];
}
