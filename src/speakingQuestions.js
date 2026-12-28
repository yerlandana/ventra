// Speaking question bank for the current IELTS seasons (Speaking World, tabs Part 1-3).
// Topic list, Part 2 cards and Part 3 questions come from @ielts_speaking_questions_real,
// as sent by the author. Part 1 had topic names only: the questions under each
// Part 1 topic were written for IELTS8. Tips and strategies are IELTS8's own.
// A new season: add it to SEASONS, then add topics with that season key.

export const SEASONS = {
  always: { icon: "♾️", label: "Always in use" },
  "2026-may": { icon: "⌛", label: "May – December 2026", from: "2026-05-01", until: "2026-12-31" },
  "2026-sep": { icon: "🆕", label: "September 2026 – April 2027", from: "2026-09-01", until: "2027-04-30" },
};
export const SEASON_ORDER = ["always", "2026-may", "2026-sep"];

const DAY = 24 * 60 * 60 * 1000;
const at = (iso) => new Date(iso + "T00:00:00");

// "always" | "upcoming" | "new" | "ending" | "current" | "past"
export function seasonStatus(key, today = new Date()) {
  const s = SEASONS[key];
  if (!s || !s.until) return "always";
  const from = at(s.from), until = at(s.until).getTime() + DAY;
  const now = today.getTime();
  if (now < from.getTime()) return "upcoming";
  if (now >= until) return "past";
  if (until - now <= 31 * DAY) return "ending";
  // The season that started last is the new one.
  const started = Object.values(SEASONS).filter(x => x.from && at(x.from).getTime() <= now);
  const latest = Math.max(...started.map(x => at(x.from).getTime()));
  return from.getTime() === latest ? "new" : "current";
}

// Seasons that have items, in exam order, with past seasons moved to the end.
export function groupBySeason(items, today = new Date()) {
  const keys = SEASON_ORDER.filter(k => items.some(i => i.season === k));
  const live = keys.filter(k => seasonStatus(k, today) !== "past");
  const past = keys.filter(k => seasonStatus(k, today) === "past");
  return [...live, ...past].map(k => ({ season: k, items: items.filter(i => i.season === k) }));
}

// Part 1: numbered as in the source list. deck = a lesson in Topics on the same theme.
export const P1 = [
  { n: 1, topic: "Work", season: "always", qs: ["Do you work or are you a student?", "What do you like most about your job or your studies?", "Is there anything you would like to change about it?", "Do you plan to do the same thing in the future?"] },
  { n: 2, topic: "Hometown", season: "always", qs: ["Where is your hometown?", "What do you like most about it?", "Has it changed much since you were a child?", "Would you like to live there in the future?"] },
  { n: 3, topic: "Home", season: "always", qs: ["Do you live in a house or a flat?", "Which room do you like most, and why?", "What would you like to change about your home?", "Do you plan to live there for a long time?"] },
  { n: 4, topic: "Teachers", season: "2026-may", qs: ["Do you remember your favourite teacher?", "What makes a good teacher?", "Would you like to be a teacher?", "Do you still keep in touch with any of your teachers?"] },
  { n: 5, topic: "Social Media", season: "2026-may", qs: ["Which social media apps do you use?", "How much time do you spend on social media every day?", "What do you usually post?", "Do you think people spend too much time on social media?"] },
  { n: 6, topic: "Ambitions", season: "2026-may", qs: ["What did you want to be when you were a child?", "What are your ambitions now?", "Do you think you will achieve them?", "Is it important to have ambitions?"] },
  { n: 7, topic: "Mirrors", season: "2026-may", qs: ["Do you often look at yourself in the mirror?", "Do you usually carry a mirror with you?", "Have you ever bought a mirror?", "Would you use mirrors to decorate your home?"] },
  { n: 8, topic: "Music", season: "2026-may", qs: ["What kind of music do you like?", "Do you play any musical instruments?", "When do you usually listen to music?", "Has your taste in music changed since you were a child?"] },
  { n: 9, topic: "Tidiness", season: "2026-may", qs: ["Are you a tidy person?", "How do you keep your room tidy?", "Were you tidy when you were a child?", "Is it important to be tidy at work?"] },
  { n: 10, topic: "Websites", season: "2026-may", qs: ["Which websites do you visit most often?", "What kind of websites do you find useful?", "Have you ever visited a website that disappointed you?", "Would you like to create your own website?"] },
  { n: 11, topic: "Watches", season: "2026-may", qs: ["Do you wear a watch?", "Have you ever received a watch as a gift?", "Why do some people wear expensive watches?", "Are watches still useful now that we have phones?"] },
  { n: 12, topic: "Shopping", season: "2026-may", qs: ["Do you like shopping?", "Do you prefer shopping online or in shops?", "How often do you go shopping?", "Who do you usually go shopping with?"] },
  { n: 13, topic: "Cars", season: "2026-may", qs: ["Do you have a car?", "Do you like travelling by car?", "What kind of car would you like to have?", "Do many people in your city drive?"] },
  { n: 14, topic: "Parks", season: "2026-may", qs: ["Do you often go to parks?", "What do you usually do in a park?", "Is there a park near your home?", "Did you go to parks when you were a child?"] },
  { n: 15, topic: "Science", season: "2026-may", qs: ["Did you like science lessons at school?", "Which science subject was your favourite?", "Are you interested in science now?", "Do you watch science programmes on TV or online?"] },
  { n: 16, topic: "Space", season: "2026-may", qs: ["Are you interested in space?", "Do you like looking at the stars at night?", "Would you like to travel into space?", "Do you enjoy films about space?"] },
  { n: 17, topic: "Headphones", season: "2026-may", qs: ["Do you use headphones?", "What kind of headphones do you prefer?", "When do you usually use them?", "Can using headphones for a long time be bad for you?"] },
  { n: 18, topic: "Singing", season: "2026-may", qs: ["Do you like singing?", "Did you sing a lot when you were a child?", "Have you ever sung in front of other people?", "Is singing a useful skill to learn?"] },
  { n: 19, topic: "Art", season: "2026-may", qs: ["Do you like art?", "Did you have art lessons at school?", "Have you ever been to an art gallery?", "Do you have any paintings or pictures at home?"] },
  { n: 20, topic: "Clothes", season: "2026-may", deck: "clothes-wardrobe", qs: ["What kind of clothes do you usually wear?", "Do you wear different clothes at the weekend?", "Where do you usually buy your clothes?", "Do you ever wear traditional clothes?"] },
  { n: 21, topic: "Jokes", season: "2026-may", qs: ["Do you like telling jokes?", "Do your friends often tell jokes?", "Do you enjoy watching comedy?", "Is it important to have a sense of humour?"] },
  { n: 22, topic: "Mornings", season: "2026-may", qs: ["Do you like mornings?", "What do you usually do in the morning?", "Are your weekend mornings different from weekday mornings?", "Has your morning routine changed since you were a child?"] },
  { n: 23, topic: "Evenings", season: "2026-may", qs: ["What do you usually do in the evening?", "Do you prefer to spend your evenings at home or out?", "What did you do in the evenings when you were a child?", "Are your evenings different at the weekend?"] },
  { n: 24, topic: "History", season: "2026-may", qs: ["Did you like history at school?", "Are you interested in history now?", "How do you usually learn about history?", "Which period of history would you like to know more about?"] },
  { n: 25, topic: "Old Buildings", season: "2026-may", qs: ["Are there many old buildings in your city?", "Do you like visiting old buildings?", "Would you like to live in an old building?", "Should old buildings be protected?"] },
  { n: 26, topic: "Films", season: "2026-may", qs: ["What kind of films do you like?", "Do you prefer watching films at home or at the cinema?", "Who do you usually watch films with?", "Did you watch many films when you were a child?"] },
  { n: 27, topic: "Sports Programs", season: "2026-may", qs: ["Do you like watching sports programmes?", "Which sports programmes are popular in your country?", "Do you watch sport with friends or alone?", "Would you like to be a sports commentator?"] },
  { n: 28, topic: "Markets", season: "2026-sep", qs: ["Is there a market near your home?", "How often do you go to a market?", "What do people usually buy at markets in your country?", "Do you prefer markets or supermarkets?"] },
  { n: 29, topic: "Travelling", season: "2026-sep", deck: "travelling", qs: ["Do you like travelling?", "Where did you go on your last trip?", "Do you prefer travelling alone or with other people?", "Where would you like to travel in the future?"] },
  { n: 30, topic: "Collecting", season: "2026-sep", qs: ["Do you collect anything?", "Did you collect anything as a child?", "Why do people like collecting things?", "What do people in your country like to collect?"] },
  { n: 31, topic: "Computers", season: "2026-sep", qs: ["How often do you use a computer?", "What do you usually use it for?", "When did you first start using a computer?", "How would your life be different without computers?"] },
  { n: 32, topic: "Shoes", season: "2026-sep", deck: "shoes", qs: ["Do you like buying shoes?", "How many pairs of shoes do you have?", "Do you prefer comfortable shoes or fashionable ones?", "Have you ever bought shoes online?"] },
  { n: 33, topic: "Recycling", season: "2026-sep", qs: ["Do you recycle at home?", "What kinds of things do you recycle?", "Is recycling common in your country?", "Did you learn about recycling at school?"] },
  { n: 34, topic: "Politeness", season: "2026-sep", qs: ["Are people in your country polite?", "How do you show politeness to others?", "Who taught you to be polite?", "Is it important to be polite online?"] },
  { n: 35, topic: "Names", season: "2026-sep", qs: ["Does your name have a special meaning?", "Who chose your name?", "Would you like to change your name?", "Which names are popular in your country?"] },
  { n: 36, topic: "Being Bored", season: "2026-sep", qs: ["Do you often feel bored?", "What do you do when you feel bored?", "Did you feel bored often as a child?", "Can being bored ever be useful?"] },
];

// Part 2 cue cards. n is the topic number in the source; Part 3 with the same n follows the card.
export const P2 = [
  { n: 22, icon: "🎯", title: "Long-term goal", season: "2026-may", deck: "your-future",
    prompt: "Describe a long-term goal you would like to achieve.",
    bullets: ["what it is", "how long you have had it", "how you will achieve it", "why you set this goal"],
    tip: "Mix tenses: 'I've wanted to… since…' for how long, 'I'm going to…' for the plan, 'because…' for the reason." },
  { n: 32, icon: "👨‍⚕️", title: "Person who wants to work in medicine", season: "2026-may",
    prompt: "Describe a person you know who would like to work in the medical field.",
    bullets: ["how you know them", "what they would like to do", "when they started to think about that", "why they would like to choose this career"],
    tip: "Give the moment they decided: 'It all started when…'. Useful words: surgeon, paediatrician, to save lives, a demanding career." },
  { n: 33, icon: "💼", title: "Person who works in a successful company", season: "2026-may",
    prompt: "Describe a person who works in a successful company.",
    bullets: ["who this person is", "what this person does in this company", "what this business does", "why you think it's successful"],
    tip: "Two halves: the person (role, daily tasks) and the business (what it sells, why customers like it). Use 'in charge of', 'responsible for', 'a market leader'." },
  { n: 34, icon: "📰", title: "Local news", season: "2026-may",
    prompt: "Describe local news that people were interested in.",
    bullets: ["what the news was", "where you saw or heard it", "who was involved", "why people were interested in it"],
    tip: "Tell it as a story in the past, then the reaction: 'it went viral', 'everyone was talking about it', 'it made the headlines'." },
  { n: 35, icon: "🌐", title: "Person who is good at languages", season: "2026-may",
    prompt: "Describe a person who is good at learning and speaking new languages.",
    bullets: ["how you know this person", "how this person learns new languages", "how many languages this person can speak", "how you feel about this person"],
    tip: "Describe the method, not only the number: 'she learns by…', 'he picks up words from…'. Finish with your feeling: 'I really admire…'." },
  { n: 36, icon: "📍", title: "City you want to visit again", season: "2026-sep",
    prompt: "Describe a city you've been to and want to visit again.",
    bullets: ["what city it was", "when you went there", "what you did there", "why you liked it"],
    tip: "Past simple for the trip, the senses for one vivid memory, then 'Next time, I'd love to…' for the return visit." },
  { n: 37, icon: "🎁", title: "Gift you want to buy", season: "2026-sep",
    prompt: "Describe a gift you'd like to buy for your friend.",
    bullets: ["what gift you want to buy", "who you'd like to give it to", "why you'd like to buy this gift", "why you've chosen that gift"],
    tip: "Future and conditionals: 'I'm thinking of getting…', 'If I give her this, she'll…'. Explain why it suits this person." },
  { n: 38, icon: "👋", title: "Person you met only once", season: "2026-sep",
    prompt: "Describe a person you met only once and you want to know more about.",
    bullets: ["who this person is", "how you met this person", "when you met this person", "why you want to know more about this person"],
    tip: "Past simple for the meeting, then regret and curiosity: 'I wish I had asked…', 'I'd love to find out…'." },
];

// Part 3 discussions. n matches the Part 2 card of the same topic.
export const P3 = [
  { n: 31, icon: "🦁", theme: "Animals", season: "2026-may",
    qs: ["Why do stories and movies for children always feature animals?", "Why do people like to keep pets?", "What are the advantages of keeping a pet?", "Do you think children love animals more than old people do?", "Do you like to take care of animals?", "How are pets now different from those in the past?", "What problems will keeping pets bring?", "Is it safe for animals to live in cities?", "Should schools teach children about animals?"],
    strategy: "Give a general reason, then an example: 'Children relate to animals because… For instance, …'." },
  { n: 32, icon: "🩺", theme: "Doctors & medical research", season: "2026-may",
    qs: ["Do you think it is necessary to learn first aid skills?", "What are the differences between the work of a doctor and that of a nurse?", "Do you think being a doctor is easy or difficult?", "Why do some children want to become doctors?", "Do you think learning biology is interesting for children?", "Do you think governments should put a large amount of money into medical research?"],
    strategy: "Compare roles with 'whereas': 'Doctors diagnose, whereas nurses…'. For the money question, weigh both sides before your view." },
  { n: 33, icon: "🏬", theme: "Companies & customer satisfaction", season: "2026-may",
    qs: ["Is having happy workers important for the success of a company?", "What are the good things about working for a big company?", "What are the benefits and disadvantages of working at an international company?"],
    strategy: "Answer from two sides: 'For the staff… For the company…'." },
  { n: 34, icon: "📰", theme: "News & national identity", season: "2026-may",
    qs: ["Do you think it's important to have a national identity?", "How can people develop their national identity?", "Why do local people like to read local news?", "Why do people like local news more than international news?", "How often do people in your country buy newspapers?", "Do you think visual media (film, photography) is important in how news is presented?", "What do you think of news on social media?", "How do people in your country get news?"],
    strategy: "Contrast local and international: 'Local news affects people directly, whereas…'. Speculate with 'It could be argued that…'." },
  { n: 35, icon: "🌍", theme: "Foreign languages", season: "2026-may",
    qs: ["What can people do to learn a foreign language?", "What's the best way to learn a language?", "Why do people learn foreign languages?", "Do you think learning a foreign language is important?", "Is it more important to learn foreign languages now than before?", "Do you think that children adapt to new things more easily than adults?", "How can people learn new things?"],
    strategy: "Move from personal to general: 'In my experience… More broadly…'. For 'now than before', compare the two times directly." },
  { n: 36, icon: "🏙", theme: "Cities", season: "2026-sep",
    qs: ["What is the difference between living in the countryside and the city?", "Do you prefer to live in the city or in the countryside?", "Do you think modern cities are suitable for young people or old people?", "Is it good for elderly people to live in large cities?", "Is it possible that the whole population will move to cities?", "Will people live in the countryside in the future?", "Do you think people in the countryside are friendlier than in cities?", "What should the government do to improve citizens' safety?", "What changes usually take place in cities and towns?", "Are there any changes in your city?"],
    strategy: "Comparatives and predictions: 'Cities are far more convenient, but…', 'In the future, I expect…'." },
  { n: 37, icon: "🎁", theme: "Gifts", season: "2026-sep",
    qs: ["Why is it sometimes difficult to buy or choose a gift for someone?", "Is the price of a gift important?", "Will people feel happy when receiving an expensive gift?", "Do you like giving gifts?", "Why do people give gifts?", "When do people normally send gifts to others?", "What gifts are popular in your country?", "What factors do parents consider when choosing a gift for children?", "Are there any unlucky things that people should not buy as gifts in your country?", "What do people usually consider when buying gifts?", "Which do people give on traditional festivals, money or other kinds of gifts?"],
    strategy: "Bring in your culture: 'In my country, people usually give…'. Hedge opinion questions: 'It depends on the occasion'." },
];
