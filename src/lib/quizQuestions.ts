import { EXTRA_QUESTIONS } from "./quizQuestionsExtra";

export type QuizQuestion = {
  q: string;
  options: string[];
  answer: number;
  reference: string;
  difficulty: "easy" | "medium" | "hard";
};

/**
 * Bible quiz bank. Every answer carries a scripture reference so players can
 * verify it themselves — nothing here is invented doctrine.
 */
export const QUIZ_QUESTIONS: QuizQuestion[] = [
  { q: "Who built an ark to survive the flood?", options: ["Noah", "Moses", "Abraham", "Enoch"], answer: 0, reference: "Genesis 6:14", difficulty: "easy" },
  { q: "On which day did God rest from creation?", options: ["Sixth", "Seventh", "First", "Eighth"], answer: 1, reference: "Genesis 2:2", difficulty: "easy" },
  { q: "Who led Israel out of Egypt?", options: ["Joshua", "Aaron", "Moses", "Samuel"], answer: 2, reference: "Exodus 3:10", difficulty: "easy" },
  { q: "How many commandments were written on the stone tablets?", options: ["Seven", "Ten", "Twelve", "Five"], answer: 1, reference: "Exodus 34:28", difficulty: "easy" },
  { q: "Who was thrown into the lions' den?", options: ["Daniel", "Jeremiah", "Elijah", "Jonah"], answer: 0, reference: "Daniel 6:16", difficulty: "easy" },
  { q: "Which giant did David defeat?", options: ["Og", "Goliath", "Sisera", "Nimrod"], answer: 1, reference: "1 Samuel 17:50", difficulty: "easy" },
  { q: "In which town was Jesus born?", options: ["Nazareth", "Capernaum", "Bethlehem", "Jerusalem"], answer: 2, reference: "Luke 2:4-7", difficulty: "easy" },
  { q: "Who baptised Jesus?", options: ["Peter", "John the Baptist", "Andrew", "James"], answer: 1, reference: "Matthew 3:13-16", difficulty: "easy" },
  { q: "What is the first book of the Bible?", options: ["Exodus", "Job", "Genesis", "Psalms"], answer: 2, reference: "Genesis 1:1", difficulty: "easy" },
  { q: "How many disciples did Jesus choose?", options: ["Ten", "Twelve", "Seven", "Seventy"], answer: 1, reference: "Mark 3:14", difficulty: "easy" },
  { q: "Who denied Jesus three times?", options: ["Peter", "Thomas", "Judas", "John"], answer: 0, reference: "Luke 22:61", difficulty: "easy" },
  { q: "What did God create on the first day?", options: ["Stars", "Light", "Plants", "Animals"], answer: 1, reference: "Genesis 1:3", difficulty: "easy" },

  { q: "Which prophet was taken to heaven in a whirlwind?", options: ["Elisha", "Elijah", "Isaiah", "Ezekiel"], answer: 1, reference: "2 Kings 2:11", difficulty: "medium" },
  { q: "Who wrote most of the Psalms?", options: ["Solomon", "Asaph", "David", "Moses"], answer: 2, reference: "Psalms (titles)", difficulty: "medium" },
  { q: "What was Paul's name before conversion?", options: ["Silas", "Saul", "Simon", "Stephen"], answer: 1, reference: "Acts 13:9", difficulty: "medium" },
  { q: "How many days did Jonah spend inside the great fish?", options: ["One", "Three", "Seven", "Forty"], answer: 1, reference: "Jonah 1:17", difficulty: "medium" },
  { q: "Which queen risked her life to save her people?", options: ["Esther", "Vashti", "Jezebel", "Athaliah"], answer: 0, reference: "Esther 4:16", difficulty: "medium" },
  { q: "Who was the first martyr of the Christian church?", options: ["James", "Stephen", "Philip", "Barnabas"], answer: 1, reference: "Acts 7:59-60", difficulty: "medium" },
  { q: "Which book records the sanctuary vision of 2300 days?", options: ["Daniel", "Revelation", "Ezekiel", "Zechariah"], answer: 0, reference: "Daniel 8:14", difficulty: "medium" },
  { q: "How many books are in the Bible?", options: ["66", "72", "60", "70"], answer: 0, reference: "Protestant canon", difficulty: "medium" },
  { q: "Who succeeded Moses as leader of Israel?", options: ["Caleb", "Joshua", "Gideon", "Eleazar"], answer: 1, reference: "Joshua 1:1-2", difficulty: "medium" },
  { q: "Where did Jesus turn water into wine?", options: ["Cana", "Bethany", "Jericho", "Sychar"], answer: 0, reference: "John 2:1-11", difficulty: "medium" },
  { q: "Which commandment begins 'Remember the sabbath day'?", options: ["Third", "Fourth", "Fifth", "Second"], answer: 1, reference: "Exodus 20:8", difficulty: "medium" },
  { q: "Who was the father of John the Baptist?", options: ["Zacharias", "Simeon", "Eli", "Jairus"], answer: 0, reference: "Luke 1:13", difficulty: "medium" },

  { q: "Which king saw the writing on the wall?", options: ["Nebuchadnezzar", "Darius", "Belshazzar", "Cyrus"], answer: 2, reference: "Daniel 5:5", difficulty: "hard" },
  { q: "How many years did Israel wander in the wilderness?", options: ["Thirty", "Forty", "Fifty", "Seventy"], answer: 1, reference: "Numbers 14:33-34", difficulty: "hard" },
  { q: "Who is described as the priest-king of Salem?", options: ["Melchizedek", "Jethro", "Abimelech", "Aaron"], answer: 0, reference: "Genesis 14:18", difficulty: "hard" },
  { q: "Which island was Paul shipwrecked on?", options: ["Cyprus", "Crete", "Malta", "Patmos"], answer: 2, reference: "Acts 28:1", difficulty: "hard" },
  { q: "Where did John receive the Revelation?", options: ["Patmos", "Ephesus", "Rome", "Smyrna"], answer: 0, reference: "Revelation 1:9", difficulty: "hard" },
  { q: "How many churches are addressed in Revelation?", options: ["Five", "Seven", "Ten", "Twelve"], answer: 1, reference: "Revelation 1:11", difficulty: "hard" },
  { q: "Who was the mother of Samuel?", options: ["Peninnah", "Hannah", "Naomi", "Rachel"], answer: 1, reference: "1 Samuel 1:20", difficulty: "hard" },
  { q: "Which prophet married Gomer?", options: ["Amos", "Hosea", "Micah", "Joel"], answer: 1, reference: "Hosea 1:3", difficulty: "hard" },
  { q: "How long did Solomon's temple take to build?", options: ["Seven years", "Ten years", "Three years", "Twenty years"], answer: 0, reference: "1 Kings 6:38", difficulty: "hard" },
  { q: "Which meal did Jesus institute on the night of betrayal?", options: ["Passover lamb", "The Lord's Supper", "Feast of Booths", "Pentecost meal"], answer: 1, reference: "1 Corinthians 11:23-25", difficulty: "hard" },
  { q: "Who requested the body of Jesus for burial?", options: ["Nicodemus", "Joseph of Arimathaea", "Simon of Cyrene", "Lazarus"], answer: 1, reference: "Mark 15:43", difficulty: "hard" },
  { q: "What does 'Immanuel' mean?", options: ["God saves", "God with us", "Prince of peace", "Mighty God"], answer: 1, reference: "Matthew 1:23", difficulty: "hard" },
];

function shuffle<T>(arr: T[]) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const SEEN_KEY = "adventnet-quiz-seen";

/**
 * Picks a fresh set for this player: questions they saw recently go to the back
 * of the queue, order is random and answer options are reshuffled each game.
 */
export function pickQuestions(difficulty: "easy" | "medium" | "hard", count = 10) {
  let seen: string[] = [];
  if (typeof window !== "undefined") {
    try { seen = JSON.parse(localStorage.getItem(SEEN_KEY) || "[]"); } catch { seen = []; }
  }
  const pool = [...QUIZ_QUESTIONS, ...EXTRA_QUESTIONS].filter((q) => q.difficulty === difficulty);
  const fresh = shuffle(pool.filter((q) => !seen.includes(q.q)));
  const old = shuffle(pool.filter((q) => seen.includes(q.q)));
  const chosen = [...fresh, ...old].slice(0, Math.min(count, pool.length));
  if (typeof window !== "undefined") {
    const next = [...chosen.map((q) => q.q), ...seen].slice(0, 60);
    localStorage.setItem(SEEN_KEY, JSON.stringify(next));
  }
  return chosen.map((q) => {
    const order = shuffle(q.options.map((_, i) => i));
    return { ...q, options: order.map((i) => q.options[i]), answer: order.indexOf(q.answer) };
  });
}
