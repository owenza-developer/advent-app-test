/** Proposed membership information only. Never use this to authorize access. */
export const plusPreview = {
  paymentsEnabled: false,
  price: null,
  freeGameQuestionsPerDay: 10,
  freeAiQuestionsPerDay: null,
  plusAiQuestionsPerDay: null,
  plusGameQuestionsPerDay: null,
} as const;

export const plusComparison = [
  { feature: "Posts, photos & Reels", free: "Keep your existing access", plus: "Same community access" },
  { feature: "Chats, groups & events", free: "Keep your existing access", plus: "Same community access" },
  { feature: "Bible & saved resources", free: "Keep your existing access", plus: "Same resource access" },
  { feature: "Bible games", free: `${plusPreview.freeGameQuestionsPerDay} questions / day proposed`, plus: "More daily questions planned" },
  { feature: "Advent AI", free: "Daily allowance to be confirmed", plus: "Higher daily allowance planned" },
  { feature: "AI conversation history", free: "Keep your saved conversations", plus: "Keep your saved conversations" },
  { feature: "Uploads, stories & live video", free: "Existing limits unchanged", plus: "No extra allowance confirmed" },
];