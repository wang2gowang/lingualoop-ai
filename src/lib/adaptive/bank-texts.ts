/**
 * 阅读 / 听力 / 写作 / 口语本地题库：低级别用参数化模板无限组合，高级别用分级短文。
 */

type Rand = () => number;
const pick = <T,>(arr: T[], r: Rand): T => arr[Math.floor(r() * arr.length)];

export interface TextQuestion {
  q: string;
  options: string[]; // options[0] 为正确答案，出题时再打乱
  explanationZh: string;
  sub: "detail" | "main-idea" | "inference" | "vocab-in-context" | "number-time";
}

export interface TextItem {
  text: string;
  difficulty: number;
  questions: TextQuestion[];
}

export const SUBSKILL_LABELS: Record<string, string> = {
  detail: "细节理解",
  "main-idea": "主旨大意",
  inference: "推理判断",
  "vocab-in-context": "词义猜测",
  "number-time": "数字与时间",
};

const NAMES: [string, "he" | "she"][] = [
  ["Tom", "he"],
  ["Lily", "she"],
  ["David", "he"],
  ["Anna", "she"],
  ["Leo", "he"],
  ["Mia", "she"],
  ["Jack", "he"],
  ["Emma", "she"],
];
const CITIES = ["London", "Sydney", "Toronto", "Beijing", "Chengdu", "Boston", "Dublin"];
const JOBS = ["nurse", "cook", "teacher", "driver", "designer", "farmer", "police officer"];
const TRANSPORT = ["bus", "bike", "train", "car"];
const HOBBIES = ["playing the guitar", "swimming", "reading comics", "painting", "cooking for friends", "hiking"];
const TIMES = ["six", "half past six", "seven", "a quarter past seven", "eight"];

/** A1：人物介绍 */
function personProfile(r: Rand): TextItem {
  const [name, pro] = pick(NAMES, r);
  const His = pro === "he" ? "His" : "Her";
  const He = pro === "he" ? "He" : "She";
  const city = pick(CITIES, r);
  const job = pick(JOBS, r);
  const tr = pick(TRANSPORT, r);
  const hob = pick(HOBBIES, r);
  const time = pick(TIMES, r);
  const age = 22 + Math.floor(r() * 30);
  const others = (arr: string[], v: string, n = 3) => arr.filter((x) => x !== v).slice(0, n);
  return {
    difficulty: 1.2 + r() * 0.6,
    text: `${name} is ${age} years old. ${He} lives in ${city} and works as a ${job}. Every morning, ${pro} gets up at ${time} and goes to work by ${tr}. ${His} favourite hobby is ${hob}.`,
    questions: [
      {
        q: `What is ${name}'s job?`,
        options: [`A ${job}`, ...others(JOBS, job).map((j) => `A ${j}`)],
        explanationZh: `原文：works as a ${job}。`,
        sub: "detail",
      },
      {
        q: `How does ${name} go to work?`,
        options: [`By ${tr}`, ...others(TRANSPORT, tr).map((t) => `By ${t}`)],
        explanationZh: `原文：goes to work by ${tr}。`,
        sub: "detail",
      },
      {
        q: `When does ${name} get up?`,
        options: [`At ${time}`, ...others(TIMES, time).map((t) => `At ${t}`)],
        explanationZh: `原文：gets up at ${time}。`,
        sub: "number-time",
      },
      {
        q: "What is the text mainly about?",
        options: [`${name}'s daily life`, "A trip abroad", "A school exam", "A new film"],
        explanationZh: "全文介绍人物的年龄、住处、工作、作息和爱好，是关于日常生活的。",
        sub: "main-idea",
      },
    ],
  };
}

const EVENTS = ["book fair", "music festival", "food market", "film night", "science show"];
const PLACES = ["the city library", "Green Park", "the community centre", "the old station", "the school hall"];
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const ITEMS = ["your student card", "a water bottle", "a pen", "a warm jacket", "your ticket"];

/** A2：活动通知 */
function eventNotice(r: Rand): TextItem {
  const ev = pick(EVENTS, r);
  const pl = pick(PLACES, r);
  const day = pick(DAYS, r);
  const hour = 2 + Math.floor(r() * 7);
  const price = 10 + Math.floor(r() * 9) * 5;
  const disc = pick([10, 20, 30, 50], r);
  const item = pick(ITEMS, r);
  return {
    difficulty: 2.0 + r() * 0.7,
    text: `Notice: The ${ev} will be held at ${pl} on ${day} from ${hour} p.m. to ${hour + 3} p.m. Tickets cost ${price} yuan, and students get ${disc}% off. Please remember to bring ${item}. If it rains, the event will move indoors.`,
    questions: [
      {
        q: `When does the ${ev} start?`,
        options: [`At ${hour} p.m. on ${day}`, `At ${hour + 3} p.m. on ${day}`, `At ${hour} a.m. on ${day}`, `At ${hour} p.m. on ${DAYS[(DAYS.indexOf(day) + 1) % 7]}`],
        explanationZh: `原文：on ${day} from ${hour} p.m.。`,
        sub: "number-time",
      },
      {
        q: "Who can pay less?",
        options: ["Students", "Teachers", "Children under five", "Old people"],
        explanationZh: `原文：students get ${disc}% off（学生打折）。`,
        sub: "detail",
      },
      {
        q: "What should people bring?",
        options: [item.replace(/^your /, "Their ").replace(/^a /, "A "), ...ITEMS.filter((x) => x !== item).slice(0, 3).map((x) => x.replace(/^your /, "Their ").replace(/^a /, "A "))],
        explanationZh: `原文：Please remember to bring ${item}。`,
        sub: "detail",
      },
      {
        q: "What will happen if it rains?",
        options: ["The event will move indoors", "The event will be cancelled", "Tickets will be free", "It will start later"],
        explanationZh: "原文：If it rains, the event will move indoors。",
        sub: "inference",
      },
    ],
  };
}

/** B1–C2：分级短文（固定内容，配合指纹去重轮换） */
const PASSAGES: TextItem[] = [
  {
    difficulty: 3.0,
    text: "Many people think that working from home makes them more productive. They save time on travel and can organise their day. However, some workers say they feel lonely and find it hard to stop working in the evening. Experts suggest setting clear working hours and taking short breaks outside.",
    questions: [
      { q: "What is one advantage of working from home mentioned in the text?", options: ["Saving time on travel", "Earning more money", "Meeting more people", "Working fewer days"], explanationZh: "原文：They save time on travel。", sub: "detail" },
      { q: "What problem do some home workers have?", options: ["Feeling lonely", "Losing their computer", "Getting lost", "Eating too much"], explanationZh: "原文：some workers say they feel lonely。", sub: "detail" },
      { q: "What do experts recommend?", options: ["Setting clear working hours", "Working at night", "Going back to the office", "Never taking breaks"], explanationZh: "原文：Experts suggest setting clear working hours。", sub: "detail" },
    ],
  },
  {
    difficulty: 3.3,
    text: "Last year, our town opened a small repair café. Once a month, volunteers help people fix broken lamps, bikes and clothes for free. The idea is simple: instead of throwing things away, we give them a second life. Since it opened, the café has saved more than two tonnes of rubbish.",
    questions: [
      { q: "What is the main purpose of the repair café?", options: ["To reduce waste by fixing things", "To sell new bikes", "To train professional workers", "To serve cheap coffee"], explanationZh: "instead of throwing things away, we give them a second life —— 目的是修理物品、减少浪费。", sub: "main-idea" },
      { q: "How often does the café open?", options: ["Once a month", "Every day", "Twice a week", "Once a year"], explanationZh: "原文：Once a month。", sub: "number-time" },
      { q: "In the text, \"a second life\" means things are ___.", options: ["used again", "sold abroad", "kept in a museum", "recycled into paper"], explanationZh: "给物品“第二次生命”，即修好后继续使用。", sub: "vocab-in-context" },
    ],
  },
  {
    difficulty: 3.6,
    text: "When Maria moved to Canada, she could hardly understand her colleagues. Instead of giving up, she started listening to podcasts on her way to work and wrote down useful phrases. After six months, she was confident enough to give a presentation in English. Her manager was so impressed that he asked her to train new staff.",
    questions: [
      { q: "How did Maria improve her English?", options: ["By listening to podcasts and noting phrases", "By taking an expensive course", "By moving back home", "By watching TV all day"], explanationZh: "原文：listening to podcasts... and wrote down useful phrases。", sub: "detail" },
      { q: "What can we infer about Maria?", options: ["She is hard-working and determined", "She dislikes her job", "She is a native English speaker", "She never talks to colleagues"], explanationZh: "她没有放弃并坚持学习，可推断她勤奋、有毅力。", sub: "inference" },
    ],
  },
  {
    difficulty: 4.1,
    text: "Although electric cars produce no exhaust fumes, their environmental impact is not zero. Mining the metals needed for batteries can damage local ecosystems, and if the electricity comes from coal, overall emissions remain significant. Nevertheless, most studies conclude that over their lifetime, electric vehicles are still cleaner than petrol cars.",
    questions: [
      { q: "What is the writer's overall view of electric cars?", options: ["They are cleaner overall, despite some problems", "They are worse than petrol cars", "They have no environmental impact at all", "They should be banned"], explanationZh: "Nevertheless... still cleaner than petrol cars —— 作者认为总体更环保，但也有问题。", sub: "main-idea" },
      { q: "According to the text, when are electric cars less clean?", options: ["When the electricity comes from coal", "When they are driven slowly", "When they are new", "When they carry passengers"], explanationZh: "原文：if the electricity comes from coal, overall emissions remain significant。", sub: "detail" },
      { q: "The word \"Nevertheless\" introduces ___.", options: ["a contrasting conclusion", "an example", "a time sequence", "a cause"], explanationZh: "Nevertheless 表示转折（尽管如此）。", sub: "vocab-in-context" },
    ],
  },
  {
    difficulty: 4.4,
    text: "Some companies have experimented with a four-day working week without reducing pay. In several trials, productivity stayed the same or even rose, while staff reported lower stress levels. Critics argue, however, that the model may not suit industries such as healthcare, where services must be available every day.",
    questions: [
      { q: "What happened to productivity in several trials?", options: ["It stayed the same or increased", "It dropped sharply", "It was not measured", "It depended on the weather"], explanationZh: "原文：productivity stayed the same or even rose。", sub: "detail" },
      { q: "Why do critics doubt the model?", options: ["Some services must run every day", "Workers dislike free time", "It costs too much to try", "Pay would be reduced"], explanationZh: "批评者认为医疗等每天都要提供服务的行业不适用。", sub: "inference" },
    ],
  },
  {
    difficulty: 5.0,
    text: "The notion that multitasking boosts efficiency has been widely challenged. Neuroscientists point out that the brain does not truly perform two demanding tasks at once; rather, it switches rapidly between them, and each switch carries a small cognitive cost. Over a day, these costs accumulate, leaving people feeling busy yet accomplishing less than they would by focusing on one task at a time.",
    questions: [
      { q: "What is the main point of the passage?", options: ["Multitasking is less efficient than it seems", "The brain can easily do two hard tasks at once", "Busy people are always productive", "Neuroscience is a new science"], explanationZh: "全文质疑“多任务提高效率”的说法。", sub: "main-idea" },
      { q: "In this passage, \"accumulate\" is closest in meaning to ___.", options: ["build up", "disappear", "stay hidden", "become cheaper"], explanationZh: "accumulate = 积累、逐渐增加（build up）。", sub: "vocab-in-context" },
      { q: "What does the brain actually do when multitasking?", options: ["It switches quickly between tasks", "It shuts down", "It works twice as fast", "It ignores one task completely"], explanationZh: "原文：it switches rapidly between them。", sub: "detail" },
    ],
  },
  {
    difficulty: 5.5,
    text: "Urban planners increasingly favour 'fifteen-minute cities', in which residents can reach work, shops and green spaces within a short walk or bike ride. Proponents claim such designs curb traffic and strengthen communities. Sceptics counter that, without affordable housing policies, these desirable neighbourhoods risk pricing out the very people they were meant to serve.",
    questions: [
      { q: "What concern do sceptics raise?", options: ["Housing may become too expensive for local people", "People will walk too much", "Shops will close", "Green spaces will be too large"], explanationZh: "pricing out = 因价格上涨而把人挤走。", sub: "inference" },
      { q: "\"Curb\" in the text most likely means ___.", options: ["limit", "increase", "build", "measure"], explanationZh: "curb traffic = 抑制交通。", sub: "vocab-in-context" },
    ],
  },
  {
    difficulty: 6.2,
    text: "Far from being a passive record of events, memory is reconstructive: each time we recall an episode, we reassemble it from fragments, unwittingly filling gaps with plausible detail. This malleability, while adaptive in allowing us to update our understanding, renders eyewitness testimony considerably less reliable than juries tend to assume.",
    questions: [
      { q: "What does the writer imply about eyewitness testimony?", options: ["It is often trusted more than it should be", "It is always accurate", "It is never used in court", "It improves with time"], explanationZh: "less reliable than juries tend to assume —— 陪审团往往高估其可靠性。", sub: "inference" },
      { q: "\"Malleability\" refers to memory's ability to ___.", options: ["be changed or reshaped", "last forever", "be measured precisely", "disappear quickly"], explanationZh: "malleability = 可塑性，可被改变。", sub: "vocab-in-context" },
    ],
  },
];

export function readingTexts(target: number, r: Rand): TextItem[] {
  const out: TextItem[] = [];
  if (target < 2.0) out.push(personProfile(r), personProfile(r));
  if (target >= 1.6 && target < 3.0) out.push(eventNotice(r), eventNotice(r));
  for (const p of PASSAGES) if (Math.abs(p.difficulty - target) <= 1.2) out.push(p);
  if (!out.length) out.push(personProfile(r), eventNotice(r));
  return out;
}

// ---------------------------------------------------------------- 听力

/** 听力对话模板（数字、时间、地点等参数随机） */
function trainDialog(r: Rand): TextItem {
  const city = pick(CITIES, r);
  const h = 7 + Math.floor(r() * 12);
  const m = pick(["00", "15", "30", "45"], r);
  const plat = 2 + Math.floor(r() * 9);
  const fmt = (hh: number, mm: string) => `${hh > 12 ? hh - 12 : hh}:${mm}`;
  return {
    difficulty: 1.6 + r() * 0.8,
    text: `A: Excuse me, when is the next train to ${city}? B: It leaves at ${fmt(h, m)} from platform ${plat}. A: Thank you. Is it a direct train? B: Yes, you don't need to change.`,
    questions: [
      { q: "What time does the train leave?", options: [fmt(h, m), fmt(h + 1, m), fmt(h, m === "00" ? "30" : "00"), fmt(h - 1, m)], explanationZh: `对话中说 It leaves at ${fmt(h, m)}。`, sub: "number-time" },
      { q: "Which platform does the train leave from?", options: [`Platform ${plat}`, `Platform ${plat + 1}`, `Platform ${plat - 1}`, `Platform ${plat + 3}`], explanationZh: `from platform ${plat}。`, sub: "number-time" },
      { q: "Does the woman need to change trains?", options: ["No, it is a direct train", "Yes, once", "Yes, twice", "The speaker doesn't know"], explanationZh: "B 说 you don't need to change。", sub: "detail" },
    ],
  };
}

function shopDialog(r: Rand): TextItem {
  const item = pick(["T-shirt", "umbrella", "backpack", "coffee mug", "pair of shoes"], r);
  const price = 20 + Math.floor(r() * 16) * 5;
  const colour = pick(["blue", "black", "green", "white"], r);
  return {
    difficulty: 1.8 + r() * 0.8,
    text: `A: How much is this ${item}? B: It's ${price} yuan. We also have it in ${colour}. A: Great, I'll take the ${colour} one. Can I pay by phone? B: Of course.`,
    questions: [
      { q: `How much is the ${item}?`, options: [`${price} yuan`, `${price + 10} yuan`, `${price - 5} yuan`, `${price * 2} yuan`], explanationZh: `It's ${price} yuan。`, sub: "number-time" },
      { q: "Which colour does the customer choose?", options: [colour, ...["blue", "black", "green", "white", "red"].filter((c) => c !== colour).slice(0, 3)], explanationZh: `I'll take the ${colour} one。`, sub: "detail" },
      { q: "How will the customer pay?", options: ["By phone", "In cash", "By cheque", "With a gift card"], explanationZh: "Can I pay by phone? — Of course。", sub: "detail" },
    ],
  };
}

function appointmentDialog(r: Rand): TextItem {
  const day = pick(DAYS.slice(0, 5), r);
  const alt = pick(DAYS.slice(0, 5).filter((d) => d !== day), r);
  const h = 9 + Math.floor(r() * 7);
  return {
    difficulty: 2.6 + r() * 0.9,
    text: `A: Hello, I'd like to make an appointment with Dr Lee. B: I'm afraid she's fully booked on ${day}. How about ${alt} at ${h > 12 ? h - 12 : h} o'clock? A: That works for me. Should I bring anything? B: Please bring your ID card and arrive ten minutes early.`,
    questions: [
      { q: "When is the appointment?", options: [`${alt} at ${h > 12 ? h - 12 : h}`, `${day} at ${h > 12 ? h - 12 : h}`, `${alt} at ${h > 12 ? h - 11 : h + 1}`, `${day} at ten`], explanationZh: `${day} 约满了，最后定在 ${alt}。`, sub: "number-time" },
      { q: "Why can't the caller see the doctor on the first day?", options: ["The doctor is fully booked", "The doctor is on holiday", "The clinic is closed", "The caller is busy"], explanationZh: "she's fully booked = 已约满。", sub: "inference" },
      { q: "What should the caller do?", options: ["Bring an ID card and arrive early", "Pay in advance", "Call again tomorrow", "Bring a friend"], explanationZh: "Please bring your ID card and arrive ten minutes early。", sub: "detail" },
    ],
  };
}

export function listeningTexts(target: number, r: Rand): TextItem[] {
  const out: TextItem[] = [];
  if (target < 3.0) out.push(trainDialog(r), shopDialog(r));
  if (target >= 2.2 && target < 4.0) out.push(appointmentDialog(r), appointmentDialog(r));
  for (const p of PASSAGES) if (p.difficulty >= 3 && Math.abs(p.difficulty - target) <= 1.0) out.push({ ...p, difficulty: p.difficulty + 0.2 });
  if (!out.length) out.push(trainDialog(r), shopDialog(r));
  return out;
}

// ---------------------------------------------------------------- 写作

export interface WritingPrompt {
  type: "translate" | "short-answer";
  difficulty: number;
  promptZh: string;
  prompt: string;
  sample: string;
  keywords: string[];
}

const TRANSLATE: [number, string, string, string[]][] = [
  [1.2, "我每天早上七点起床。", "I get up at seven every morning.", ["get up", "seven", "morning"]],
  [1.3, "她是我最好的朋友。", "She is my best friend.", ["best", "friend"]],
  [1.5, "我的哥哥在一家医院工作。", "My brother works in a hospital.", ["brother", "works", "hospital"]],
  [2.0, "昨天我们去看了一场电影。", "We went to see a film yesterday.", ["went", "film", "yesterday"]],
  [2.2, "这个包比那个便宜。", "This bag is cheaper than that one.", ["cheaper", "than"]],
  [2.5, "你周末通常做什么？", "What do you usually do at the weekend?", ["usually", "weekend"]],
  [2.8, "如果明天下雨，我们就待在家里。", "If it rains tomorrow, we will stay at home.", ["if", "rains", "will stay"]],
  [3.0, "我已经完成了我的作业。", "I have already finished my homework.", ["have", "already", "finished"]],
  [3.3, "我在这里住了五年了。", "I have lived here for five years.", ["have lived", "for", "five years"]],
  [3.5, "这座桥是在 2010 年建成的。", "The bridge was built in 2010.", ["was built", "2010"]],
  [3.8, "我建议你多读英文书。", "I suggest that you read more English books.", ["suggest", "read", "books"]],
  [4.2, "如果我有更多时间，我会学一门新语言。", "If I had more time, I would learn a new language.", ["had", "would learn", "language"]],
  [4.5, "那个帮助过我的女人是一名护士。", "The woman who helped me is a nurse.", ["who", "helped", "nurse"]],
  [4.8, "尽管很累，他还是完成了报告。", "Although he was tired, he finished the report.", ["although", "tired", "finished", "report"]],
  [5.2, "要是你早点告诉我，我就能帮你了。", "If you had told me earlier, I could have helped you.", ["had told", "could have helped"]],
  [5.6, "我从未见过如此美丽的风景。", "Never have I seen such beautiful scenery.", ["never", "have i seen", "scenery"]],
  [6.2, "委员会坚持要求项目推迟。", "The committee insisted that the project be postponed.", ["insisted", "be postponed"]],
];

const SHORT: [number, string, string, string][] = [
  [1.3, "用 2–3 句英文介绍你自己。", "Introduce yourself in 2–3 sentences.", "My name is Li Ming. I am a student. I like music."],
  [1.8, "用 2–3 句英文描述你的家人。", "Describe your family in 2–3 sentences.", "There are three people in my family. My father is a doctor and my mother is a teacher."],
  [2.3, "用 3 句英文写你上个周末做了什么。", "Write 3 sentences about what you did last weekend.", "Last weekend I visited my grandparents. We cooked dinner together. On Sunday I watched a film."],
  [2.8, "写一条短信，邀请朋友周六一起吃饭（3 句左右）。", "Write a short message inviting a friend to dinner on Saturday.", "Hi Sam, are you free on Saturday evening? Let's have dinner at the new noodle restaurant. See you at 7!"],
  [3.4, "你认为学生应该在学校使用手机吗？用 3–4 句说明理由。", "Should students use phones at school? Give reasons in 3–4 sentences.", "I think students should be allowed to use phones only in breaks. Phones can help them look up information. However, they may be distracting in class."],
  [4.0, "描述一次你克服困难的经历（4 句左右）。", "Describe a time when you overcame a difficulty.", "Last year I had to give a speech in English. I was very nervous, so I practised every evening. In the end, the speech went well and I felt proud."],
  [4.6, "城市应该限制私家车吗？写 4–5 句表达你的观点。", "Should cities limit private cars? Express your opinion in 4–5 sentences.", "In my view, cities should limit private cars in the centre. This would reduce pollution and traffic jams. However, public transport must be improved first, otherwise people will suffer."],
  [5.3, "评价远程办公对社会的长期影响（5 句左右）。", "Evaluate the long-term social impact of remote work.", "Remote work is likely to reshape cities. While it offers flexibility and reduces commuting, it may weaken workplace relationships. Governments and companies will need to rethink how communities are built."],
  [6.0, "就“人工智能是否会削弱人的创造力”写一段有论证的短文（5–6 句）。", "Write a short argued paragraph: will AI undermine human creativity?", "Although AI can generate text and images, it is unlikely to undermine human creativity. Rather, it may shift creativity towards curation and judgement. The real risk lies in passive over-reliance, not in the technology itself."],
];

export function writingPrompts(): WritingPrompt[] {
  return [
    ...TRANSLATE.map(([d, zh, en, kw]) => ({
      type: "translate" as const,
      difficulty: d,
      promptZh: `把下面的句子翻译成英文：${zh}`,
      prompt: zh,
      sample: en,
      keywords: kw,
    })),
    ...SHORT.map(([d, zh, en, sample]) => ({
      type: "short-answer" as const,
      difficulty: d,
      promptZh: zh,
      prompt: en,
      sample,
      keywords: [],
    })),
  ];
}

// ---------------------------------------------------------------- 口语

export const SPEAKING_QUESTIONS: [number, string, string][] = [
  [1.2, "What is your name and where are you from?", "My name is Wang Fang. I am from Hangzhou."],
  [1.5, "What do you usually eat for breakfast?", "I usually eat eggs and bread for breakfast."],
  [2.0, "What did you do yesterday evening?", "Yesterday evening I watched TV and called my friend."],
  [2.4, "Describe your favourite place in your city.", "My favourite place is the park near my home. It is quiet and green."],
  [3.0, "What are the advantages of learning English?", "Learning English helps me find better jobs and talk to people from other countries."],
  [3.5, "Tell me about a book or film that you enjoyed recently.", "I recently watched a film about space. The story was exciting and the music was beautiful."],
  [4.1, "How has technology changed the way people communicate?", "Technology has made communication faster. However, some people talk face to face less often."],
  [4.7, "Do you think working from home is better than working in an office? Why?", "I think it depends on the job. Working from home saves time, but offices are better for teamwork."],
  [5.3, "What can governments do to encourage people to live more sustainably?", "Governments could invest in public transport and offer incentives for renewable energy."],
  [6.0, "To what extent should individuals be responsible for tackling climate change?", "While individual choices matter, the scale of the problem requires systemic change led by governments and industry."],
];
